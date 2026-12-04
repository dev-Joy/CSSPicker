import { request, type IncomingHttpHeaders } from 'node:http';
import { DAEMON_HOST } from '@csspicker/shared';

// 테스트 전용: fetch 는 Host 헤더를 바꿀 수 없으므로 node:http.request(setHost: false)로 Host·Origin 을 직접 제어한다.
export type RawRequestOptions = {
  readonly port: number;
  readonly method?: string;
  readonly path: string;
  /** 기본 `127.0.0.1:<port>`. null 이면 Host 헤더를 보내지 않는다. */
  readonly host?: string | null;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string | Buffer;
};

export type RawResponse = {
  readonly status: number;
  readonly headers: IncomingHttpHeaders;
  readonly body: Buffer;
  readonly text: string;
  json(): unknown;
};

export const rawRequest = (options: RawRequestOptions): Promise<RawResponse> =>
  new Promise((resolve, reject) => {
    const host = options.host === undefined ? `${DAEMON_HOST}:${options.port}` : options.host;
    const headers: Record<string, string> = { ...options.headers };
    if (host !== null) {
      headers.host = host;
    }
    if (options.body !== undefined) {
      headers['content-type'] ??= 'application/json';
      headers['content-length'] = String(Buffer.byteLength(options.body));
    }
    const req = request(
      {
        host: DAEMON_HOST,
        port: options.port,
        method: options.method ?? 'GET',
        path: options.path,
        headers,
        setHost: false,
        agent: false,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('error', reject);
        res.on('end', () => {
          const body = Buffer.concat(chunks);
          const text = body.toString('utf8');
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body,
            text,
            json: () => JSON.parse(text) as unknown,
          });
        });
      },
    );
    req.on('error', reject);
    if (options.body !== undefined) {
      req.write(options.body);
    }
    req.end();
  });
