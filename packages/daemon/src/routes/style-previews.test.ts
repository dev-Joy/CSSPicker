import { request as httpRequest, type ClientRequest } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DAEMON_HOST,
  GetStylePreviewConfigResponseSchema,
  LLM_PROVIDER_IDS,
  PostStylePreviewGenerateResponseSchema,
  StylePreviewErrorSchema,
  TOKEN_HEADER,
  TooManyRequestsErrorSchema,
  UnparsedRequestsStateSchema,
} from '@csspicker/shared';
import { nodeFsDeps } from '../fs-deps.js';
import { createLogger } from '../logger.js';
import { createLlmConfigStore, type LlmConfigStore } from '../style-preview/llm-config-store.js';
import type { LlmFetchFn } from '../style-preview/service.js';
import { startTestDaemon, type TestDaemon } from '../testing/daemon-harness.js';
import {
  FAKE_LLM_KEYS,
  GRID_PATCHES,
  jsonResponse,
  providerPayload,
  stylePreviewRequest,
} from '../testing/style-preview.js';

const ORIGIN = { Origin: 'http://localhost:3000' };
const GENERATE = '/style-previews/generate';
const CONFIG = '/style-previews/config';
const UNPARSED = '/style-previews/unparsed';

const daemons: TestDaemon[] = [];
afterEach(async () => {
  await Promise.all(daemons.splice(0).map((daemon) => daemon.stop()));
});

const start = async (fetchFn: LlmFetchFn, llmBaseUrl?: string) => {
  const llmFetch = vi.fn(fetchFn);
  const daemon = await startTestDaemon({
    deps: { llmFetch },
    ...(llmBaseUrl === undefined ? {} : { llmBaseUrl }),
  });
  daemons.push(daemon);
  // 별도 프로세스인 CLI 처럼 데몬과 다른 저장소 인스턴스로 등록한다.
  const cli: LlmConfigStore = createLlmConfigStore({
    homeDir: daemon.homeDir,
    fs: nodeFsDeps,
    logger: createLogger({ sink: () => undefined }),
    restrictAcl: () => undefined,
  });
  const generate = (headers: Record<string, string> = ORIGIN) =>
    daemon.json('POST', GENERATE, stylePreviewRequest(), headers);
  return { daemon, llmFetch, cli, generate };
};

const okFetch: LlmFetchFn = async (url) => {
  const provider = url.includes('anthropic')
    ? 'anthropic'
    : url.includes('google')
      ? 'google'
      : 'openai';
  return jsonResponse(providerPayload(provider, JSON.stringify(GRID_PATCHES)));
};

const hangingFetch: LlmFetchFn = (_url, { signal }) =>
  new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  });

/** 본문을 모두 보낸 뒤 응답을 기다리는 요청(중간에 연결을 끊기 위함). */
const openRequest = (daemon: TestDaemon): ClientRequest => {
  const req = httpRequest({
    host: DAEMON_HOST,
    port: daemon.handle.port,
    method: 'POST',
    path: GENERATE,
    headers: { ...ORIGIN, [TOKEN_HEADER]: daemon.handle.token, 'content-type': 'application/json' },
    agent: false,
  });
  req.on('error', () => undefined);
  req.end(JSON.stringify(stylePreviewRequest()));
  return req;
};

describe('/style-previews routes', () => {
  it('rejects MCP clients with 403 and allows loopback origins on both routes (AC-15)', async () => {
    const { daemon, cli, generate, llmFetch } = await start(okFetch);
    await cli.setKey('anthropic', FAKE_LLM_KEYS.anthropic);
    expect((await generate({})).status).toBe(403);
    expect((await daemon.json('GET', CONFIG)).status).toBe(403);
    expect(llmFetch).not.toHaveBeenCalled();

    const generated = await generate();
    expect(generated.status).toBe(200);
    expect(PostStylePreviewGenerateResponseSchema.parse(generated.json())).toEqual({
      ...GRID_PATCHES,
      droppedCount: 0,
    });
    expect((await daemon.json('GET', CONFIG, undefined, ORIGIN)).status).toBe(200);
  });

  it('applies registration, switch and clear without restart (AC-24)', async () => {
    const { daemon, cli, generate, llmFetch } = await start(okFetch);
    const config = async () =>
      GetStylePreviewConfigResponseSchema.parse(
        (await daemon.json('GET', CONFIG, undefined, ORIGIN)).json(),
      );
    expect(await config()).toEqual({ configured: false, provider: null, model: null });
    const missing = await generate();
    expect(missing.status).toBe(409);
    expect(missing.json()).toEqual({ error: 'llm-not-configured' });

    await cli.setKey('anthropic', FAKE_LLM_KEYS.anthropic);
    await cli.setKey('google', FAKE_LLM_KEYS.google);
    expect(await config()).toEqual({
      configured: true,
      provider: 'google',
      model: 'gemini-3.5-flash-lite',
    });
    await generate();
    await cli.use('anthropic');
    await generate();
    expect(llmFetch.mock.calls.map(([url]) => new URL(url).hostname)).toEqual([
      'generativelanguage.googleapis.com',
      'api.anthropic.com',
    ]);
    await cli.clear('anthropic');
    expect((await generate()).status).toBe(409);
    expect(llmFetch).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid, unknown-field and oversized bodies with 400', async () => {
    const { daemon, llmFetch } = await start(okFetch);
    for (const body of [
      {},
      { ...stylePreviewRequest(), pageText: 'MARKER' },
      { ...stylePreviewRequest(), request: 'x'.repeat(33 * 1024) },
    ]) {
      const response = await daemon.json('POST', GENERATE, body, ORIGIN);
      expect(response.status).toBe(400);
      expect(response.json()).toMatchObject({ error: 'invalid-request' });
    }
    expect(llmFetch).not.toHaveBeenCalled();
  });

  it.each(LLM_PROVIDER_IDS)(
    'sends only the request, structure and styles to %s (AC-14)',
    async (provider) => {
      const { cli, generate, llmFetch } = await start(okFetch);
      await cli.setKey(provider, FAKE_LLM_KEYS[provider]);
      expect((await generate()).status).toBe(200);
      const body = JSON.parse(llmFetch.mock.calls[0]![1].body) as Record<string, unknown>;
      const input = (body.messages ?? body.input) as string | Array<{ content: string }>;
      const user = typeof input === 'string' ? input : input.at(-1)!.content;
      expect(JSON.parse(user)).toEqual(stylePreviewRequest());
    },
  );

  it.each(LLM_PROVIDER_IDS)(
    'never exposes the %s key in responses or logs (AC-13, AC-23)',
    async (provider) => {
      const key = FAKE_LLM_KEYS[provider];
      const { daemon, cli, generate, llmFetch } = await start(okFetch);
      await cli.setKey(provider, key);
      const bodies = [(await daemon.json('GET', CONFIG, undefined, ORIGIN)).text];
      bodies.push((await generate()).text);

      llmFetch.mockImplementation(async () => jsonResponse({ error: `bad key ${key}` }, 401));
      const rejected = await generate();
      expect(rejected.status).toBe(502);
      expect(StylePreviewErrorSchema.parse(rejected.json())).toEqual({
        error: 'upstream-auth-failed',
      });
      bodies.push(rejected.text);

      await nodeFsDeps.writeFile(`${daemon.homeDir}/.csspicker/llm-config.json`, `{"k": ${key}`, {
        encoding: 'utf8',
      });
      const corrupted = await generate();
      expect(corrupted.status).toBe(409);
      bodies.push(corrupted.text);

      expect(daemon.logs.join('\n')).toContain('llm-config.json');
      expect([...bodies, ...daemon.logs].join('\n')).not.toContain(key.slice(0, 10));
    },
  );

  it.each([
    ['refused', 422, 'model-refused'],
    ['truncated', 502, 'invalid-model-output'],
  ] as const)('maps a %s answer to %i', async (outcome, status, error) => {
    const { cli, generate } = await start(async () =>
      jsonResponse(providerPayload('openai', '{}', outcome)),
    );
    await cli.setKey('openai', FAKE_LLM_KEYS.openai);
    const response = await generate();
    expect(response.status).toBe(status);
    expect(response.json()).toEqual({ error });
  });

  it('returns 422 when every declaration is unsafe (AC-9)', async () => {
    const { cli, generate } = await start(async () =>
      jsonResponse(
        providerPayload(
          'openai',
          JSON.stringify({
            patches: [{ target: 'self', declarations: [{ property: 'position', value: 'fixed' }] }],
          }),
        ),
      ),
    );
    await cli.setKey('openai', FAKE_LLM_KEYS.openai);
    const response = await generate();
    expect(response.status).toBe(422);
    expect(response.json()).toEqual({ error: 'no-applicable-declarations' });
  });

  it('returns 504 upstream-timeout after 8 seconds with one call (AC-7)', async () => {
    const { cli, generate, llmFetch } = await start(hangingFetch);
    await cli.setKey('openai', FAKE_LLM_KEYS.openai);
    const startedAt = performance.now();
    const response = await generate();
    expect(response.status).toBe(504);
    expect(response.json()).toEqual({ error: 'upstream-timeout' });
    expect(performance.now() - startedAt).toBeGreaterThan(7_900);
    expect(llmFetch).toHaveBeenCalledTimes(1);
  }, 15_000);

  it('aborts the provider call and frees the slot when the client disconnects (AC-6, AC-8)', async () => {
    const { daemon, cli, generate, llmFetch } = await start(hangingFetch);
    await cli.setKey('anthropic', FAKE_LLM_KEYS.anthropic);
    const first = openRequest(daemon);
    const second = openRequest(daemon);
    await vi.waitFor(() => expect(llmFetch).toHaveBeenCalledTimes(2));

    const limited = await generate();
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBe('1');
    expect(TooManyRequestsErrorSchema.parse(limited.json()).reason).toBe('concurrency-limit');
    expect(llmFetch).toHaveBeenCalledTimes(2);

    first.destroy();
    second.destroy();
    await vi.waitFor(() =>
      expect(llmFetch.mock.calls.every(([, init]) => init.signal.aborted)).toBe(true),
    );
    llmFetch.mockImplementation(okFetch);
    await vi.waitFor(async () => expect((await generate()).status).toBe(200));
    expect(daemon.logs.join('\n')).not.toContain('request failed');
  });

  it('returns 429 rate-limit with Retry-After on the 21st call (AC-8)', async () => {
    const { cli, generate, llmFetch } = await start(okFetch);
    await cli.setKey('anthropic', FAKE_LLM_KEYS.anthropic);
    for (let index = 0; index < 20; index += 1) {
      expect((await generate()).status).toBe(200);
    }
    const limited = await generate();
    expect(limited.status).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(TooManyRequestsErrorSchema.parse(limited.json()).reason).toBe('rate-limit');
    expect(llmFetch).toHaveBeenCalledTimes(20);
  });

  it('uses llmBaseUrl for the provider call (AC-18)', async () => {
    const { cli, generate, llmFetch } = await start(
      async () => jsonResponse(providerPayload('openai', JSON.stringify(GRID_PATCHES))),
      'http://127.0.0.1:4010',
    );
    await cli.setKey('openai', FAKE_LLM_KEYS.openai);
    expect((await generate()).status).toBe(200);
    expect(llmFetch.mock.calls[0]![0]).toBe('http://127.0.0.1:4010/v1/responses');
  });
});

describe('/style-previews/unparsed (INT-20261225-011036)', () => {
  const PHRASE = '비밀구절 예쁘게';
  const ENTRY = { text: PHRASE, reason: 'relative-or-ambiguous' };
  const OTHER_ORIGIN = { Origin: 'http://localhost:4000' };

  it('rejects MCP clients on every method without changing the state (AC-7)', async () => {
    const { daemon } = await start(okFetch);
    for (const [method, body] of [
      ['GET', undefined],
      ['PUT', { enabled: true }],
      ['POST', { entries: [ENTRY] }],
      ['DELETE', undefined],
    ] as const) {
      expect((await daemon.json(method, UNPARSED, body)).status).toBe(403);
    }
    const state = await daemon.json('GET', UNPARSED, undefined, ORIGIN);
    expect(state.json()).toEqual({ enabled: false, entries: [] });
  });

  it('records only while enabled and shares one list across origins (AC-1, AC-9, AC-13)', async () => {
    const { daemon } = await start(okFetch);
    const post = async (headers = ORIGIN) =>
      (await daemon.json('POST', UNPARSED, { entries: [ENTRY] }, headers)).json();
    expect(await post()).toEqual({ recorded: 0 });

    const enabled = await daemon.json('PUT', UNPARSED, { enabled: true }, ORIGIN);
    expect(enabled.status).toBe(200);
    expect(enabled.json()).toEqual({ enabled: true, entries: [] });
    expect(await post()).toEqual({ recorded: 1 });
    expect(await post(OTHER_ORIGIN)).toEqual({ recorded: 1 });
    const read = await daemon.json('GET', UNPARSED, undefined, ORIGIN);
    expect(UnparsedRequestsStateSchema.parse(read.json())).toEqual({
      enabled: true,
      entries: [{ ...ENTRY, count: 2 }],
    });

    await daemon.json('PUT', UNPARSED, { enabled: false }, ORIGIN);
    expect(await post()).toEqual({ recorded: 0 });
    const cleared = await daemon.json('DELETE', UNPARSED, undefined, ORIGIN);
    expect(cleared.status).toBe(200);
    expect(cleared.json()).toEqual({ enabled: false, entries: [] });
    expect(daemon.logs.join('\n')).not.toContain(PHRASE);
  });

  it('rejects unsafe reasons, unknown keys and oversized bodies with 400 (AC-6)', async () => {
    const { daemon } = await start(okFetch);
    await daemon.json('PUT', UNPARSED, { enabled: true }, ORIGIN);
    for (const body of [
      { entries: [{ ...ENTRY, reason: 'safety-rejected' }] },
      { entries: [] },
      { entries: [{ ...ENTRY, url: 'http://localhost:3000' }] },
      { entries: [{ ...ENTRY, text: 'x'.repeat(33 * 1024) }] },
    ]) {
      const response = await daemon.json('POST', UNPARSED, body, ORIGIN);
      expect(response.status).toBe(400);
      expect(response.text).not.toContain(PHRASE);
    }
    expect((await daemon.json('PUT', UNPARSED, { enabled: 'yes' }, ORIGIN)).status).toBe(400);
    const state = await daemon.json('GET', UNPARSED, undefined, ORIGIN);
    expect(state.json()).toEqual({ enabled: true, entries: [] });
  });

  it('does not log the phrase when saving fails (AC-12)', async () => {
    const daemon = await startTestDaemon({
      deps: {
        fs: {
          ...nodeFsDeps,
          writeFile: (path, data, options) =>
            data.includes(PHRASE)
              ? Promise.reject(new Error(`ENOSPC ${data}`))
              : nodeFsDeps.writeFile(path, data, options),
        },
      },
    });
    daemons.push(daemon);
    await daemon.json('PUT', UNPARSED, { enabled: true }, ORIGIN);
    const failed = await daemon.json('POST', UNPARSED, { entries: [ENTRY] }, ORIGIN);
    expect(failed.status).toBe(500);
    expect([failed.text, ...daemon.logs].join('\n')).not.toContain(PHRASE);
    expect(daemon.logs.join('\n')).toContain('unparsed-requests.json');
  });
});
