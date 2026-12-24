import {
  AUTH_BOOTSTRAP_PATH,
  TOKEN_HEADER,
  WS_PROTOCOL,
  WS_TOKEN_PROTOCOL_PREFIX,
} from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createEmbedDaemonClient,
  type CreateEmbedDaemonClientOptions,
  type DaemonEnvelope,
} from './auth-client';
import type { InspectorEmbedConfig } from './config';
import { EmbedAuthMode } from './config';

const BOOTSTRAP_CONFIG: InspectorEmbedConfig = {
  authMode: EmbedAuthMode.BOOTSTRAP,
  apiBase: 'http://127.0.0.1:49152',
  wsUrl: 'ws://127.0.0.1:49152/ws',
};

const PROXY_CONFIG: InspectorEmbedConfig = {
  authMode: EmbedAuthMode.PROXY,
  apiBase: '/__csspicker/api',
  wsUrl: 'ws://localhost:5173/__csspicker/ws',
};

const NOW = 1_700_000_000_000;
const TOKEN_1 = 'tok-1-aaaaaaaaaaaaaaaaaaaaaaaa';
const TOKEN_2 = 'tok-2-bbbbbbbbbbbbbbbbbbbbbbbb';
const TOKEN_3 = 'tok-3-cccccccccccccccccccccccc';

type FetchCall = {
  readonly url: string;
  readonly init: {
    readonly method: string;
    readonly headers: Record<string, string>;
    readonly body?: string;
    readonly cache?: string;
    readonly credentials?: string;
  };
};

type FakeReply = { readonly status: number; readonly body: unknown };

const bootstrapBody = (token: string, nowMs: number, ttlMs = 15 * 60_000) => ({
  token,
  originKey: 'http://127.0.0.1:49152',
  expiresAt: new Date(nowMs + ttlMs).toISOString(),
});

const replyOf = (reply: FakeReply) => ({
  ok: reply.status >= 200 && reply.status < 300,
  status: reply.status,
  json: async () => reply.body,
});

const setupFetch = (
  handler: (
    url: string,
    init: FetchCall['init'],
    callIndex: number,
  ) => FakeReply | Promise<FakeReply>,
) => {
  const calls: FetchCall[] = [];
  const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const callIndex = calls.length;
    const typedInit = init as unknown as FetchCall['init'];
    calls.push({ url, init: typedInit });
    return replyOf(await handler(url, typedInit, callIndex));
  });
  return { fetchFn: fetchFn as unknown as typeof fetch, calls, fetchMock: fetchFn };
};

const createClient = (
  fetchFn: typeof fetch,
  overrides: Partial<CreateEmbedDaemonClientOptions> = {},
) =>
  createEmbedDaemonClient({
    config: BOOTSTRAP_CONFIG,
    fetchFn,
    now: () => NOW,
    ...overrides,
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createEmbedDaemonClient (bootstrap mode)', () => {
  it('fetches a bootstrap token, caches it and sends it via header', async () => {
    const { fetchFn, calls } = setupFetch((url) => {
      if (url.endsWith(AUTH_BOOTSTRAP_PATH)) {
        return { status: 200, body: bootstrapBody(TOKEN_1, NOW) };
      }
      return { status: 200, body: { ok: true } };
    });
    const client = createClient(fetchFn);

    const first = await client.requestJson('/health');
    const second = await client.requestJson('/changes?ids=a');
    expect(first).toEqual({ kind: 'ok', status: 200, data: { ok: true } });
    expect(second.kind).toBe('ok');

    const bootstrapCalls = calls.filter((call) => call.url.endsWith(AUTH_BOOTSTRAP_PATH));
    expect(bootstrapCalls).toHaveLength(1);
    expect(bootstrapCalls[0]?.init).toMatchObject({
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
    });
    expect(calls[1]?.init.headers[TOKEN_HEADER]).toBe(TOKEN_1);
    expect(calls[2]?.init.headers[TOKEN_HEADER]).toBe(TOKEN_1);
  });

  it('refreshes the token near expiry before sending the next request', async () => {
    let now = NOW;
    let issued = 0;
    const { fetchFn, calls } = setupFetch((url) => {
      if (url.endsWith(AUTH_BOOTSTRAP_PATH)) {
        issued += 1;
        return {
          status: 200,
          body: bootstrapBody(issued === 1 ? TOKEN_1 : TOKEN_2, NOW),
        };
      }
      return { status: 200, body: { ok: true } };
    });
    const client = createClient(fetchFn, { now: () => now });

    await client.requestJson('/health');
    now = NOW + 15 * 60_000 - 30_000; // 60초 skew 이내 만료 임박.
    await client.requestJson('/health');
    expect(issued).toBe(2);
    const dataCalls = calls.filter((call) => !call.url.endsWith(AUTH_BOOTSTRAP_PATH));
    expect(dataCalls.map((call) => call.init.headers[TOKEN_HEADER])).toEqual([TOKEN_1, TOKEN_2]);
  });

  it('deduplicates concurrent bootstrap refreshes with a single-flight request', async () => {
    let resolveBootstrap: (reply: FakeReply) => void = () => undefined;
    const bootstrapGate = new Promise<FakeReply>((resolve) => {
      resolveBootstrap = resolve;
    });
    const { fetchFn, calls } = setupFetch(async (url) => {
      if (url.endsWith(AUTH_BOOTSTRAP_PATH)) {
        return bootstrapGate;
      }
      return { status: 200, body: { ok: true } };
    });
    const client = createClient(fetchFn);

    const pending = Promise.all([
      client.requestJson('/health'),
      client.requestJson('/changes'),
      client.refreshBootstrapToken(),
    ]);
    await Promise.resolve();
    resolveBootstrap({ status: 200, body: bootstrapBody(TOKEN_1, NOW) });
    const [a, b, refreshed] = await pending;
    expect(a.kind).toBe('ok');
    expect(b.kind).toBe('ok');
    expect(refreshed).toBe(true);
    expect(calls.filter((call) => call.url.endsWith(AUTH_BOOTSTRAP_PATH))).toHaveLength(1);
  });

  it('retries once after 401 using a refreshed bootstrap token', async () => {
    let dataCalls = 0;
    let issued = 0;
    const { fetchFn, calls } = setupFetch((url) => {
      if (url.endsWith(AUTH_BOOTSTRAP_PATH)) {
        issued += 1;
        return { status: 200, body: bootstrapBody(issued === 1 ? TOKEN_1 : TOKEN_2, NOW) };
      }
      dataCalls += 1;
      if (dataCalls === 1) {
        return { status: 401, body: { error: 'unauthorized' } };
      }
      return { status: 200, body: { recovered: true } };
    });
    const client = createClient(fetchFn);
    const onUnauthorized = vi.fn();
    client.onUnauthorized = onUnauthorized;

    const result = await client.requestJson('/changes');
    expect(result).toEqual({ kind: 'ok', status: 200, data: { recovered: true } });
    expect(issued).toBe(2);
    expect(dataCalls).toBe(2);
    const dataHeaders = calls
      .filter((call) => !call.url.endsWith(AUTH_BOOTSTRAP_PATH))
      .map((call) => call.init.headers[TOKEN_HEADER]);
    expect(dataHeaders).toEqual([TOKEN_1, TOKEN_2]);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('returns pairing-required when the single retry is still 401', async () => {
    let issued = 0;
    const { fetchFn, calls } = setupFetch((url) => {
      if (url.endsWith(AUTH_BOOTSTRAP_PATH)) {
        issued += 1;
        const token = issued === 1 ? TOKEN_1 : issued === 2 ? TOKEN_2 : TOKEN_3;
        return { status: 200, body: bootstrapBody(token, NOW) };
      }
      return { status: 401, body: { error: 'unauthorized' } };
    });
    const client = createClient(fetchFn);
    const onUnauthorized = vi.fn();
    client.onUnauthorized = onUnauthorized;

    await expect(client.requestJson('/changes')).resolves.toEqual({ kind: 'pairing-required' });
    expect(issued).toBe(2);
    expect(calls.filter((call) => !call.url.endsWith(AUTH_BOOTSTRAP_PATH))).toHaveLength(2);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('recovers after a daemon restart with one re-bootstrap and one retry (T-07)', async () => {
    let restarted = false;
    let issued = 0;
    const { fetchFn, calls } = setupFetch((url, init) => {
      if (url.endsWith(AUTH_BOOTSTRAP_PATH)) {
        issued += 1;
        return { status: 200, body: bootstrapBody(issued === 1 ? TOKEN_1 : TOKEN_2, NOW) };
      }
      // 재시작된 데몬은 이전 토큰(TOKEN_1)을 모른다.
      if (restarted && init.headers[TOKEN_HEADER] === TOKEN_1) {
        return { status: 401, body: { error: 'unauthorized' } };
      }
      return { status: 200, body: { ok: true } };
    });
    const client = createClient(fetchFn);
    await expect(client.requestJson('/health')).resolves.toMatchObject({ kind: 'ok' });

    restarted = true;
    const before = calls.length;
    await expect(client.requestJson('/health')).resolves.toEqual({
      kind: 'ok',
      status: 200,
      data: { ok: true },
    });
    const restartCalls = calls.slice(before);
    expect(restartCalls).toHaveLength(3);
    expect(restartCalls[1]?.url.endsWith(AUTH_BOOTSTRAP_PATH)).toBe(true);
    expect(restartCalls[2]?.init.headers[TOKEN_HEADER]).toBe(TOKEN_2);
  });

  it('maps network failures to error status 0', async () => {
    const { fetchFn } = setupFetch((url) => {
      if (url.endsWith(AUTH_BOOTSTRAP_PATH)) {
        return { status: 200, body: bootstrapBody(TOKEN_1, NOW) };
      }
      throw new TypeError('Failed to fetch');
    });
    const client = createClient(fetchFn);
    await expect(client.requestJson('/health')).resolves.toEqual({ kind: 'error', status: 0 });

    const failingFetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const offlineClient = createClient(failingFetch as unknown as typeof fetch);
    await expect(offlineClient.requestJson('/health')).resolves.toEqual({
      kind: 'error',
      status: 0,
    });
  });

  it('rejects invalid or already-expired bootstrap token responses', async () => {
    for (const body of [
      { token: 'short', originKey: 'x', expiresAt: new Date(NOW + 60_000).toISOString() },
      { token: TOKEN_1, originKey: 'x', expiresAt: new Date(NOW - 1).toISOString() },
      { nope: true },
    ]) {
      const { fetchFn } = setupFetch((url) =>
        url.endsWith(AUTH_BOOTSTRAP_PATH)
          ? { status: 200, body }
          : { status: 200, body: { ok: true } },
      );
      const client = createClient(fetchFn);
      await expect(client.refreshBootstrapToken()).resolves.toBe(false);
      await expect(client.requestJson('/health')).resolves.toEqual({ kind: 'error', status: 0 });
    }
  });

  it('keeps token state out of storage, window globals and error/envelope strings', async () => {
    const { fetchFn } = setupFetch((url) => {
      if (url.endsWith(AUTH_BOOTSTRAP_PATH)) {
        return { status: 200, body: bootstrapBody(TOKEN_1, NOW) };
      }
      return { status: 400, body: { error: 'bad request', detail: 'no token' } };
    });
    const client = createClient(fetchFn);
    const envelope = await client.requestJson('/changes', { method: 'POST', body: { a: 1 } });
    const serialized = JSON.stringify(envelope);
    expect(serialized).not.toContain(TOKEN_1);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    for (const key of Object.keys(window)) {
      if (key.startsWith('__csspicker')) {
        continue;
      }
      const value = (window as unknown as Record<string, unknown>)[key];
      if (typeof value === 'string') {
        expect(value).not.toContain(TOKEN_1);
      }
    }
    // 에러 상태여도 구조화 JSON 본문을 data 로 전달한다.
    expect(envelope).toEqual({
      kind: 'error',
      status: 400,
      data: { error: 'bad request', detail: 'no token' },
    });
  });

  it('uses bootstrap subprotocols for WS connect info', async () => {
    let issued = 0;
    const { fetchFn } = setupFetch((url) => {
      if (url.endsWith(AUTH_BOOTSTRAP_PATH)) {
        issued += 1;
        return { status: 200, body: bootstrapBody(issued === 1 ? TOKEN_1 : TOKEN_2, NOW) };
      }
      return { status: 200, body: {} };
    });
    const client = createClient(fetchFn);
    const info = await client.wsConnectInfo();
    expect(info).toEqual({
      url: BOOTSTRAP_CONFIG.wsUrl,
      protocols: [WS_PROTOCOL, `${WS_TOKEN_PROTOCOL_PREFIX}${TOKEN_1}`],
    });
  });
});

describe('createEmbedDaemonClient (proxy mode)', () => {
  it('never attaches a token header and treats 401 as pairing-required', async () => {
    const { fetchFn, calls } = setupFetch((_url, _init, index) =>
      index === 0
        ? { status: 200, body: { ok: true } }
        : { status: 401, body: { error: 'unauthorized' } },
    );
    const client = createEmbedDaemonClient({ config: PROXY_CONFIG, fetchFn });
    await expect(client.refreshBootstrapToken()).resolves.toBe(true);
    await expect(client.requestJson('/health')).resolves.toEqual({
      kind: 'ok',
      status: 200,
      data: { ok: true },
    });
    await expect(client.requestJson('/changes')).resolves.toEqual({ kind: 'pairing-required' });
    await expect(client.wsConnectInfo()).resolves.toEqual({
      url: PROXY_CONFIG.wsUrl,
      protocols: [WS_PROTOCOL],
    });
    expect(calls).toHaveLength(2);
    expect(calls[0]?.url).toBe('/__csspicker/api/health');
    for (const call of calls) {
      expect(call.init.headers[TOKEN_HEADER]).toBeUndefined();
    }
    // proxy 모드에서는 bootstrap 요청을 만들지 않는다.
    expect(calls.some((call) => call.url.includes(AUTH_BOOTSTRAP_PATH))).toBe(false);
  });
});

describe('createEmbedDaemonClient request validation', () => {
  it('rejects path traversal and absolute external URLs without calling fetch', async () => {
    const { fetchFn, fetchMock } = setupFetch(() => ({ status: 200, body: {} }));
    const client = createClient(fetchFn);
    for (const path of [
      '/../secret',
      '//evil.example/x',
      'http://evil.example/x',
      '/a/../../b',
      '/project-roots?origin=a@evil.example',
    ]) {
      await expect(client.requestJson(path)).resolves.toEqual({ kind: 'error', status: 0 });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('allows encoded project-root candidate/bind/delete paths through requestJson', async () => {
    const { fetchFn, calls } = setupFetch((url) =>
      url.endsWith(AUTH_BOOTSTRAP_PATH)
        ? { status: 200, body: bootstrapBody(TOKEN_1, NOW) }
        : { status: 200, body: { ok: true } },
    );
    const client = createClient(fetchFn);
    const encoded = encodeURIComponent('http://127.0.0.1:5173');
    for (const [path, method] of [
      [`/project-roots/candidates?origin=${encoded}`, 'GET'],
      ['/project-roots/bind', 'POST'],
      [`/project-roots?origin=${encoded}`, 'DELETE'],
    ] as const) {
      const outcome = await client.requestJson(path, { method });
      expect(outcome).toEqual({ kind: 'ok', status: 200, data: { ok: true } });
    }
    const dataUrls = calls
      .filter((call) => !call.url.endsWith(AUTH_BOOTSTRAP_PATH))
      .map((call) => call.url);
    expect(dataUrls[0]).toContain(`/project-roots/candidates?origin=${encoded}`);
    expect(dataUrls).toHaveLength(3);
  });

  it('routes handleDaemonRequest only for valid path/method records and preserves body', async () => {
    const { fetchFn, calls } = setupFetch((url) =>
      url.endsWith(AUTH_BOOTSTRAP_PATH)
        ? { status: 200, body: bootstrapBody(TOKEN_1, NOW) }
        : { status: 200, body: { ok: true } },
    );
    const client = createClient(fetchFn);

    await expect(
      client.handleDaemonRequest({ path: '//evil.example/x', method: 'GET' }),
    ).resolves.toEqual({ kind: 'error', status: 0 });
    await expect(
      client.handleDaemonRequest({ path: '/changes', method: 'PATCH' }),
    ).resolves.toEqual({ kind: 'error', status: 0 });
    await expect(client.handleDaemonRequest({ method: 'GET' })).resolves.toEqual({
      kind: 'error',
      status: 0,
    });

    const envelope = await client.handleDaemonRequest({
      path: '/changes',
      method: 'POST',
      body: { items: [] },
    });
    expect(envelope.kind).toBe('ok');
    const dataCall = calls.find((call) => call.url.endsWith('/changes'));
    expect(dataCall?.init.method).toBe('POST');
    expect(dataCall?.init.headers['content-type']).toBe('application/json');
    expect(dataCall?.init.body).toBe(JSON.stringify({ items: [] }));
    expect(dataCall?.init.cache).toBe('no-store');
  });

  it('returns error for non-JSON ok responses and keeps error status', async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith(AUTH_BOOTSTRAP_PATH)) {
        return { ok: true, status: 200, json: async () => bootstrapBody(TOKEN_1, NOW) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('Unexpected token');
        },
      };
    }) as unknown as typeof fetch;
    const client = createClient(fetchFn);
    const result: DaemonEnvelope = await client.requestJson('/health');
    expect(result).toEqual({ kind: 'error', status: 200 });
  });
});

describe('createEmbedDaemonClient abort (INT-20261224-123630 FR-14)', () => {
  it('passes the signal to daemon requests only and never to the bootstrap request', async () => {
    const { fetchFn, calls } = setupFetch((url) =>
      url.endsWith(AUTH_BOOTSTRAP_PATH)
        ? { status: 200, body: bootstrapBody(TOKEN_1, NOW) }
        : { status: 200, body: {} },
    );
    const client = createClient(fetchFn);
    const { signal } = new AbortController();
    await client.handleDaemonRequest({ path: '/style-previews/config', signal });
    await client.handleDaemonRequest({ path: '/health', signal: 'not-a-signal' });
    const inits = calls.map(({ init }) => init as { readonly signal?: AbortSignal });
    expect(inits).toHaveLength(3);
    expect('signal' in (inits[0] as object)).toBe(false);
    expect(inits[1]?.signal).toBe(signal);
    expect('signal' in (inits[2] as object)).toBe(false);
  });

  it('refreshes the shared token but skips the 401 retry once aborted (AC-5)', async () => {
    const controller = new AbortController();
    const { fetchFn, calls } = setupFetch((url) => {
      if (url.endsWith(AUTH_BOOTSTRAP_PATH)) {
        return { status: 200, body: bootstrapBody(TOKEN_1, NOW) };
      }
      controller.abort();
      return { status: 401, body: { error: 'unauthorized' } };
    });
    const client = createClient(fetchFn);
    const onUnauthorized = vi.fn();
    client.onUnauthorized = onUnauthorized;
    await expect(
      client.requestJson('/style-previews/generate', {
        method: 'POST',
        body: {},
        signal: controller.signal,
      }),
    ).resolves.toEqual({ kind: 'error', status: 0 });
    expect(calls.filter((call) => call.url.endsWith('/generate'))).toHaveLength(1);
    expect(calls.filter((call) => call.url.endsWith(AUTH_BOOTSTRAP_PATH))).toHaveLength(2);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe('createEmbedDaemonClient upstream errors (INT-20261224-123630 AC-16)', () => {
  it('does not treat a 502 upstream auth failure as an expired pairing token', async () => {
    const { fetchFn, calls } = setupFetch((url) =>
      url.endsWith(AUTH_BOOTSTRAP_PATH)
        ? { status: 200, body: bootstrapBody(TOKEN_1, NOW) }
        : { status: 502, body: { error: 'upstream-auth-failed' } },
    );
    const client = createClient(fetchFn);
    const onUnauthorized = vi.fn();
    client.onUnauthorized = onUnauthorized;
    await expect(
      client.requestJson('/style-previews/generate', { method: 'POST', body: {} }),
    ).resolves.toEqual({ kind: 'error', status: 502, data: { error: 'upstream-auth-failed' } });
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(calls).toHaveLength(2);
  });
});
