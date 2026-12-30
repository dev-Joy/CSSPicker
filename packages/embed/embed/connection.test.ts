import type { PendingResponse } from '@csspicker/shared';
import { describe, expect, it, vi } from 'vitest';
import type { EmbedDaemonClient } from './auth-client';
import { createEmbedConnection } from './connection';
import type { WsLike } from '../lib/daemon-client/connection';

type FakeWs = WsLike & {
  readonly url: string;
  readonly protocols: string[];
  closed: boolean;
};

type Timer = {
  readonly callback: () => void;
  readonly ms: number;
  cleared: boolean;
};

const UUID = '0f8fad5b-d9cb-469f-a165-70867728950e';

const pendingChange = (status: 'pending' | 'applied') => ({
  id: 'srv-1',
  clientChangeId: UUID,
  createdAt: '2026-12-15T00:00:00.000Z',
  origin: 'http://127.0.0.1:49152',
  pageUrl: 'http://localhost:5173/',
  status,
  reactTarget: {
    fiberKey: 'unknown',
    location: { file: '/repo/src/App.tsx', line: 1, column: 1, source: 'debugSource' },
    componentChain: [],
    slotSelector: '',
    scope: 'instance',
  },
  styleContext: {
    detectedSystem: 'plain-css',
    cssLayers: [],
    hasUnlayeredConflict: false,
    recommendedEdit: 'plain-css-file',
  },
  changes: [{ property: 'color', before: null, beforeComputed: 'rgb(0, 0, 0)', after: 'red' }],
});

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
};

const setup = (
  options: {
    readonly localIds?: readonly string[];
    readonly pending?: unknown;
    readonly changes?: unknown;
    readonly pendingResult?: Awaited<ReturnType<EmbedDaemonClient['requestJson']>>;
  } = {},
) => {
  const sockets: FakeWs[] = [];
  const timers: Timer[] = [];
  const requestJson = vi.fn(async (path: string) => {
    if (options.pendingResult !== undefined && path.startsWith('/changes/pending')) {
      return options.pendingResult;
    }
    if (path.startsWith('/changes/pending')) {
      return {
        kind: 'ok' as const,
        status: 200,
        data: options.pending ?? { changes: [] },
      };
    }
    if (path.startsWith('/changes?ids=')) {
      return {
        kind: 'ok' as const,
        status: 200,
        data: options.changes ?? { changes: [] },
      };
    }
    return { kind: 'ok' as const, status: 200, data: {} };
  });
  const client: EmbedDaemonClient = {
    handleDaemonRequest: vi.fn(async () => ({ kind: 'ok' as const, status: 200, data: {} })),
    requestJson,
    wsConnectInfo: vi.fn(async () => ({
      url: 'ws://127.0.0.1:49152/ws',
      protocols: ['csspicker', 'csspicker.token.tok'],
    })),
    refreshBootstrapToken: vi.fn(async () => true),
  };
  const onEvent = vi.fn();
  const onSyncResolved = vi.fn();
  const onStateChange = vi.fn();
  const onReachabilityChange = vi.fn();
  const connection = createEmbedConnection({
    client,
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
    timers: {
      setTimeout: (callback, ms) => {
        const timer: Timer = { callback, ms, cleared: false };
        timers.push(timer);
        return timer;
      },
      clearTimeout: (handle) => {
        (handle as Timer).cleared = true;
      },
    },
    random: () => 0.5,
    getLocalUnresolvedIds: () => options.localIds ?? [],
    onEvent,
    onSyncResolved,
    onStateChange,
    onReachabilityChange,
  });
  const fire = (ws: FakeWs | undefined, handler: 'onopen' | 'onclose', event: unknown = {}) =>
    (ws?.[handler] as ((value: unknown) => void) | null)?.(event);
  const message = (ws: FakeWs | undefined, data: unknown) =>
    (ws?.onmessage as ((value: { data: unknown }) => void) | null)?.({ data });
  return {
    connection,
    client,
    sockets,
    timers,
    requestJson,
    onEvent,
    onSyncResolved,
    onStateChange,
    onReachabilityChange,
    fire,
    message,
  };
};

describe('createEmbedConnection', () => {
  it('notifies reachability false once while unreachable and true after open', async () => {
    const t = setup();
    await t.connection.start();
    await flush();
    t.fire(t.sockets[0], 'onclose');
    await flush();
    expect(t.onReachabilityChange).toHaveBeenCalledTimes(1);
    expect(t.onReachabilityChange).toHaveBeenLastCalledWith(false);

    t.timers.at(-1)?.callback();
    await flush();
    t.fire(t.sockets[1], 'onclose');
    await flush();
    expect(t.onReachabilityChange).toHaveBeenCalledTimes(1);

    t.timers.at(-1)?.callback();
    await flush();
    t.fire(t.sockets[2], 'onopen');
    await flush();
    expect(t.onReachabilityChange).toHaveBeenCalledTimes(2);
    expect(t.onReachabilityChange).toHaveBeenLastCalledWith(true);
    t.connection.stop();
  });

  it('connects with wsConnectInfo and resyncs pending changes on open', async () => {
    const t = setup();
    await t.connection.start();
    await flush();
    expect(t.sockets).toHaveLength(1);
    expect(t.sockets[0]?.url).toBe('ws://127.0.0.1:49152/ws');
    expect(t.sockets[0]?.protocols).toEqual(['csspicker', 'csspicker.token.tok']);
    expect(t.connection.state()).toEqual({ ws: 'connecting', pairing: 'ok' });

    t.fire(t.sockets[0], 'onopen');
    await flush();
    expect(t.connection.state()).toEqual({ ws: 'open', pairing: 'ok' });
    expect(t.requestJson).toHaveBeenCalledWith(
      '/changes/pending?includeClaimed=true&acceptKinds=text_change',
    );

    t.message(t.sockets[0], JSON.stringify({ type: 'change:pending', payload: { ids: ['a'] } }));
    expect(t.onEvent).toHaveBeenCalledWith({ type: 'change:pending', payload: { ids: ['a'] } });

    t.message(t.sockets[0], 'not-json');
    t.message(t.sockets[0], JSON.stringify({ type: 'unknown' }));
    expect(t.onEvent).toHaveBeenCalledTimes(1);
  });

  it('fetches missing ids and delivers SyncResolved on open', async () => {
    const pending: PendingResponse = { changes: [] };
    const t = setup({
      localIds: ['srv-1'],
      pending,
      changes: { changes: [pendingChange('applied')], notFoundIds: [] },
    });
    await t.connection.start();
    await flush();
    t.fire(t.sockets[0], 'onopen');
    await flush();

    expect(t.requestJson).toHaveBeenCalledWith(
      '/changes/pending?includeClaimed=true&acceptKinds=text_change',
    );
    expect(t.requestJson).toHaveBeenCalledWith('/changes?ids=srv-1');
    expect(t.onSyncResolved).toHaveBeenCalledWith({
      appliedIds: ['srv-1'],
      skipped: [],
      unknownIds: [],
    });
  });

  it('marks pairing required when resync returns pairing-required', async () => {
    const t = setup({ pendingResult: { kind: 'pairing-required' } });
    await t.connection.start();
    await flush();
    t.fire(t.sockets[0], 'onopen');
    await flush();
    expect(t.connection.state()).toEqual({ ws: 'open', pairing: 'required' });
    expect(t.onStateChange).toHaveBeenCalledWith({ ws: 'open', pairing: 'required' });
  });

  it('refreshes the bootstrap token once on close and reconnects with backoff', async () => {
    const t = setup();
    await t.connection.start();
    await flush();
    const first = t.sockets[0];
    t.fire(first, 'onopen');
    await flush();

    t.fire(first, 'onclose');
    await flush();
    expect(t.connection.state()).toEqual({ ws: 'closed', pairing: 'ok' });
    expect(t.client.refreshBootstrapToken).toHaveBeenCalledTimes(1);
    expect(t.timers).toHaveLength(1);
    expect(t.timers[0]?.ms).toBe(500);

    (t.timers[0] as Timer).callback();
    await flush();
    expect(t.sockets).toHaveLength(2);

    // 성공적으로 열린 뒤에는 attempt 가 다시 0으로 리셋된다.
    t.fire(t.sockets[1], 'onopen');
    await flush();
    t.fire(t.sockets[1], 'onclose');
    await flush();
    expect(t.client.refreshBootstrapToken).toHaveBeenCalledTimes(2);
    expect(t.timers[1]?.ms).toBe(500);

    // 열린 적 없는 소켓 종료는 attempt 를 증가시켜 지연이 커진다.
    (t.timers[1] as Timer).callback();
    await flush();
    t.fire(t.sockets[2], 'onclose');
    await flush();
    expect(t.timers[2]?.ms).toBe(1000);
  });

  it('stops timers, sockets and listeners so no reconnect occurs after stop', async () => {
    const t = setup();
    await t.connection.start();
    await flush();
    const first = t.sockets[0];
    t.fire(first, 'onopen');
    await flush();
    t.fire(first, 'onclose');
    await flush();
    expect(t.timers).toHaveLength(1);

    t.connection.stop();
    expect(t.connection.state()).toEqual({ ws: 'closed', pairing: 'ok' });
    expect(t.timers[0]?.cleared).toBe(true);
    (t.timers[0] as Timer).callback();
    await flush();
    expect(t.sockets).toHaveLength(1);

    const before = t.requestJson.mock.calls.length;
    t.fire(first, 'onclose');
    await flush();
    expect(t.requestJson.mock.calls.length).toBe(before);
  });

  it('schedules backoff when wsConnectInfo or wsFactory throws', async () => {
    const t = setup();
    (t.client.wsConnectInfo as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('down'));
    await t.connection.start();
    await flush();
    expect(t.connection.state()).toEqual({ ws: 'connecting', pairing: 'ok' });
    expect(t.timers).toHaveLength(1);
    expect(t.timers[0]?.ms).toBe(500);

    const failing = setup();
    const connection = createEmbedConnection({
      client: failing.client,
      wsFactory: () => {
        throw new Error('ws blocked');
      },
      timers: {
        setTimeout: (callback, ms) => {
          const timer: Timer = { callback, ms, cleared: false };
          failing.timers.push(timer);
          return timer;
        },
        clearTimeout: (handle) => {
          (handle as Timer).cleared = true;
        },
      },
      random: () => 0.5,
      getLocalUnresolvedIds: () => [],
      onEvent: failing.onEvent,
      onSyncResolved: failing.onSyncResolved,
      onStateChange: failing.onStateChange,
    });
    await connection.start();
    await flush();
    expect(failing.timers).toHaveLength(1);
    connection.stop();
  });
});
