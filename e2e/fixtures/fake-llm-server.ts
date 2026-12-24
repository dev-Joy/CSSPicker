import { createServer, type IncomingHttpHeaders, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { LlmProviderId, StylePreviewPatch } from '@csspicker/shared';

// INT-20261224-123630 — 세 회사의 요청 경로·응답 형식만 흉내 내는 루프백 LLM 서버(실제 외부 호출 0건).

export type FakeLlmReply =
  | { readonly kind: 'patches'; readonly patches: readonly StylePreviewPatch[] }
  | { readonly kind: 'status'; readonly status: number; readonly body: string }
  /** 응답하지 않는다(중단·시간 초과 확인용). */
  | { readonly kind: 'hang' };

export type FakeLlmRequest = {
  readonly provider: LlmProviderId;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
  /** 응답을 끝내기 전에 데몬이 연결을 끊었는지. */
  readonly aborted: () => boolean;
};

export type FakeLlmServer = {
  readonly baseUrl: string;
  readonly requests: readonly FakeLlmRequest[];
  /** 정의되지 않은 경로·메서드 호출. */
  readonly unexpected: readonly string[];
  reply(next: FakeLlmReply): void;
  close(): Promise<void>;
};

const PROVIDER_BY_PATH: Readonly<Record<string, LlmProviderId>> = {
  '/v1/messages': 'anthropic',
  '/v1beta/interactions': 'google',
  '/v1/responses': 'openai',
};

const envelopeOf = (provider: LlmProviderId, text: string): unknown => {
  switch (provider) {
    case 'anthropic':
      return { stop_reason: 'end_turn', content: [{ type: 'text', text }] };
    case 'google':
      return {
        status: 'completed',
        steps: [{ type: 'model_output', content: [{ type: 'text', text }] }],
      };
    case 'openai':
      return {
        status: 'completed',
        output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
      };
  }
};

export const startFakeLlmServer = async (): Promise<FakeLlmServer> => {
  const requests: FakeLlmRequest[] = [];
  const unexpected: string[] = [];
  let current: FakeLlmReply = { kind: 'patches', patches: [] };

  const send = (res: ServerResponse, status: number, body: string): void => {
    res.writeHead(status, { 'content-type': 'application/json' }).end(body);
  };

  const server = createServer((req, res) => {
    const provider = PROVIDER_BY_PATH[req.url ?? ''];
    if (req.method !== 'POST' || provider === undefined) {
      unexpected.push(`${req.method} ${req.url}`);
      req.resume();
      send(res, 404, '{}');
      return;
    }
    let aborted = false;
    res.once('close', () => {
      aborted = !res.writableFinished;
    });
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const reply = current;
      requests.push({
        provider,
        headers: req.headers,
        body: Buffer.concat(chunks).toString('utf8'),
        aborted: () => aborted,
      });
      if (reply.kind === 'patches') {
        const text = JSON.stringify({ patches: reply.patches });
        send(res, 200, JSON.stringify(envelopeOf(provider, text)));
      } else if (reply.kind === 'status') {
        send(res, reply.status, reply.body);
      }
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    unexpected,
    reply: (next) => {
      current = next;
    },
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
};
