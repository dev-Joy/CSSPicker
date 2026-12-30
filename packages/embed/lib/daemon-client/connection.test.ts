import { describe, expect, it, vi } from 'vitest';
import { PAIRING_STORAGE_KEY } from '../constants';
import { createDaemonConnection, type WsLike } from './connection';
import type { FetchLike } from './daemon-fetch';
import { createMemoryStorage } from '../testing/memory-storage';

type FakeWs = WsLike & { url: string; protocols: string[]; closed: boolean };
type Route = { status: number; body: unknown };

const HEALTH_BODY = {
  ok: true as const,
  service: 'csspicker-daemon' as const,
  version: '0.1.0',
  pendingCount: 0,
  claimedCount: 0,
};
const HEALTH_OK: Route = { status: 200, body: HEALTH_BODY };

const setup = (
  options: {
    routes?: Record<string, Route>;
    pairing?: unknown;
    localIds?: string[];
  } = {},
) => {
  const sockets: FakeWs[] = [];
  const timers: Array<{ callback: () => void; ms: number; cleared: boolean }> = [];
  const { storage, data } = createMemoryStorage(
    options.pairing === null
      ? {}
      : { [PAIRING_STORAGE_KEY]: options.pairing ?? { port: 49154, token: 'tok' } },
  );
  const routes = options.routes ?? {};
  const fetchFn = vi.fn<FetchLike>(async (url) => {
    const match = /^http:\/\/127\.0\.0\.1:(\d+)(\/.*)$/.exec(url);
    const port = match === null ? 0 : Number(match[1]);
    const path = match === null ? url : (match[2] ?? '');
    // 포트별 라우트(`49155/health`) 우선, 없으면 경로 전역 라우트, /health 기본은 성공.
    const route = routes[`${port}${path}`] ??
      routes[path] ??
      (path === '/health' ? HEALTH_OK : undefined) ?? {
        status: 500,
        body: {},
      };
    return { ok: route.status < 300, status: route.status, json: async () => route.body };
  });
  const onEvent = vi.fn();
  const onSyncResolved = vi.fn();
  const onPairingChange = vi.fn();
  const connection = createDaemonConnection({
    wsFactory: (url, protocols) => {
      const ws: FakeWs = {
        url,
        protocols,
        closed: false,
        onopen: null,
        onclose: null,
        onerror: null,
        onmessage: null,
        close() {
          this.closed = true;
        },
      };
      sockets.push(ws);
      return ws;
    },
    fetchFn,
    storage,
    timers: {
      setTimeout: (callback, ms) => {
        const timer = { callback, ms, cleared: false };
        timers.push(timer);
        return timer;
      },
      clearTimeout: (handle) => {
        (handle as { cleared: boolean }).cleared = true;
      },
    },
    getLocalUnresolvedIds: () => options.localIds ?? [],
    onEvent,
    onSyncResolved,
    onPairingChange,
    random: () => 0.5,
  });
  const fire = (ws: FakeWs | undefined, handler: 'onopen' | 'onclose', event: unknown = {}) =>
    (ws?.[handler] as ((e: unknown) => void) | null)?.(event);
  const message = (ws: FakeWs | undefined, data: unknown) =>
    (ws?.onmessage as ((e: unknown) => void) | null)?.({ data });
  return {
    connection,
    sockets,
    timers,
    fetchFn,
    routes,
    storage,
    data,
    onEvent,
    onSyncResolved,
    onPairingChange,
    fire,
    message,
  };
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createDaemonConnection', () => {
  it('connects with csspicker subprotocol + token protocol on 127.0.0.1', async () => {
    const t = setup();
    await t.connection.start();
    expect(t.sockets[0]?.url).toBe('ws://127.0.0.1:49154/ws');
    expect(t.sockets[0]?.protocols).toEqual(['csspicker', 'csspicker.token.tok']);
    expect(t.connection.state()).toEqual({ ws: 'connecting', pairing: 'ok' });
  });

  it('probes the last port first, skips other services and saves the found port (AC-11)', async () => {
    const t = setup({
      pairing: { port: 49156, token: 'tok' },
      routes: {
        '49156/health': { status: 200, body: { ...HEALTH_BODY, service: 'other-service' } },
        '49152/health': { status: 200, body: { ...HEALTH_BODY, service: 'other-service' } },
        '49153/health': HEALTH_OK,
      },
    });
    await t.connection.start();
    expect(t.fetchFn.mock.calls.map(([url]) => url)).toEqual([
      'http://127.0.0.1:49156/health',
      'http://127.0.0.1:49152/health',
      'http://127.0.0.1:49153/health',
    ]);
    expect(t.fetchFn.mock.calls[0]?.[1].headers).toMatchObject({ 'x-csspicker-token': 'tok' });
    expect(t.sockets[0]?.url).toBe('ws://127.0.0.1:49153/ws');
    expect(t.data.get(PAIRING_STORAGE_KEY)).toEqual({ port: 49153, token: 'tok' });
  });

  it('stops probing and requires pairing when the probe gets 401 (E-19)', async () => {
    const t = setup({
      pairing: { port: 49156, token: 'tok' },
      routes: {
        '49156/health': { status: 401, body: { error: 'unauthorized', repairRequired: true } },
      },
    });
    await t.connection.start();
    expect(t.fetchFn).toHaveBeenCalledTimes(1);
    expect(t.sockets).toHaveLength(0);
    expect(t.connection.state()).toEqual({ ws: 'closed', pairing: 'required' });
  });

  it('re-probes with exponential backoff after an established socket drops', async () => {
    const t = setup({
      routes: { '/changes/pending?includeClaimed=true&acceptKinds=text_change': { status: 200, body: { changes: [] } } },
    });
    await t.connection.start();
    t.fire(t.sockets[0], 'onopen');
    expect(t.connection.state().ws).toBe('open');
    t.routes['/health'] = { status: 500, body: {} }; // 데몬 소실 → 모든 포트 프로브 실패
    t.fire(t.sockets[0], 'onclose');
    const delays: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      const timer = t.timers.at(-1);
      delays.push(timer?.ms ?? -1);
      timer?.callback();
      await flush(); // reprobe(전 포트 실패) → 다음 백오프 예약
    }
    expect(delays).toEqual([500, 1000, 2000, 4000]);
    expect(t.sockets).toHaveLength(1); // 프로브 실패 중에는 WS 재연결을 시도하지 않는다
  });

  it('resyncs on open and emits sync:resolved', async () => {
    const t = setup({
      localIds: ['open', 'done', 'gone'],
      routes: {
        '/changes/pending?includeClaimed=true&acceptKinds=text_change': { status: 200, body: { changes: [] } },
        '/changes?ids=open,done,gone': {
          status: 200,
          body: { changes: [], notFoundIds: ['open', 'done', 'gone'] },
        },
      },
    });
    await t.connection.start();
    t.fire(t.sockets[0], 'onopen');
    await flush();
    expect(t.fetchFn).toHaveBeenCalledWith(
      'http://127.0.0.1:49154/changes/pending?includeClaimed=true&acceptKinds=text_change',
      expect.anything(),
    );
    expect(t.onSyncResolved).toHaveBeenCalledWith({
      appliedIds: [],
      skipped: [],
      unknownIds: ['open', 'done', 'gone'],
    });
  });

  it('switches to pairing required when upgrade fails and /health returns 401 (E-19)', async () => {
    const t = setup();
    await t.connection.start(); // 프로브 성공 후 WS 업그레이드가 실패하는 상황
    t.routes['/health'] = { status: 401, body: { error: 'unauthorized', repairRequired: true } };
    t.fire(t.sockets[0], 'onclose');
    await flush();
    expect(t.connection.state()).toEqual({ ws: 'closed', pairing: 'required' });
    expect(t.onPairingChange).toHaveBeenCalledWith('required');
    expect(t.timers).toHaveLength(0); // 재페어링 전까지 재연결하지 않음
  });

  it('reports pairing required without connecting when nothing is stored', async () => {
    const t = setup({ pairing: null });
    await t.connection.start();
    expect(t.sockets).toHaveLength(0);
    expect(t.connection.state().pairing).toBe('required');
  });

  it('reports pairing required when storage access throws (no false ok)', async () => {
    const onPairingChange = vi.fn();
    const failing = () => {
      throw new TypeError("Cannot read properties of undefined (reading 'local')");
    };
    const connection = createDaemonConnection({
      wsFactory: vi.fn(),
      fetchFn: vi.fn<FetchLike>(),
      storage: { get: failing, set: failing, remove: failing },
      timers: { setTimeout: vi.fn(), clearTimeout: vi.fn() },
      getLocalUnresolvedIds: () => [],
      onEvent: vi.fn(),
      onSyncResolved: vi.fn(),
      onPairingChange,
    });
    await expect(connection.start()).resolves.toBeUndefined();
    expect(connection.state()).toEqual({ ws: 'closed', pairing: 'required' });
    expect(onPairingChange).toHaveBeenCalledWith('required');
  });

  it('dispatches only schema-valid WS events', async () => {
    const t = setup({
      routes: { '/changes/pending?includeClaimed=true&acceptKinds=text_change': { status: 200, body: { changes: [] } } },
    });
    await t.connection.start();
    t.fire(t.sockets[0], 'onopen');
    t.message(
      t.sockets[0],
      JSON.stringify({ type: 'change:applied', payload: { ids: ['a'], tabId: 101 } }),
    );
    t.message(t.sockets[0], JSON.stringify({ type: 'bogus', payload: {} }));
    t.message(t.sockets[0], '{not json');
    expect(t.onEvent).toHaveBeenCalledTimes(1);
    expect(t.onEvent).toHaveBeenCalledWith({
      type: 'change:applied',
      payload: { ids: ['a'], tabId: 101 },
    });
  });

  it('stop() closes the socket and cancels pending reconnects', async () => {
    const t = setup({
      routes: { '/changes/pending?includeClaimed=true&acceptKinds=text_change': { status: 200, body: { changes: [] } } },
    });
    await t.connection.start();
    t.fire(t.sockets[0], 'onopen');
    t.fire(t.sockets[0], 'onclose');
    t.connection.stop();
    expect(t.timers[0]?.cleared).toBe(true);
    expect(t.connection.state().ws).toBe('closed');
  });
});
