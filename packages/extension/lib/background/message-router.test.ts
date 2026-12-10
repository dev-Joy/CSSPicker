import { TOKEN_HEADER } from '@csspicker/shared';
import { describe, expect, it, vi } from 'vitest';
import { PAIRING_STORAGE_KEY, RUNTIME_MESSAGE_TYPES } from '../constants';
import { createMemoryStorage } from '../testing/memory-storage';
import {
  createTabSessionRegistry,
  handleRuntimeMessage,
  handleTabRemoved,
  summarizeCaptureError,
  type BackgroundDeps,
} from './message-router';

const createDeps = (overrides: Partial<BackgroundDeps> = {}): BackgroundDeps => ({
  storage: createMemoryStorage({ [PAIRING_STORAGE_KEY]: { port: 19523, token: 'tok' } }).storage,
  fetchFn: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) })),
  captureVisibleTab: vi.fn(async () => 'data:image/png;base64,AAA'),
  broadcast: vi.fn(async () => undefined),
  sessions: createTabSessionRegistry(),
  ...overrides,
});

describe('background message router', () => {
  it('routes single-shot daemon HTTP with the stored token', async () => {
    const deps = createDeps();
    const result = await handleRuntimeMessage(
      { type: RUNTIME_MESSAGE_TYPES.DAEMON_REQUEST, path: '/health' },
      {},
      deps,
    );
    expect(result).toEqual({ kind: 'ok', status: 200, data: { ok: true } });
    expect(deps.fetchFn).toHaveBeenCalledWith('http://127.0.0.1:19523/health', expect.anything());
  });

  it('rejects invalid daemon request shapes', async () => {
    const deps = createDeps();
    expect(
      await handleRuntimeMessage(
        { type: RUNTIME_MESSAGE_TYPES.DAEMON_REQUEST, path: '/x', method: 'PATCH' },
        {},
        deps,
      ),
    ).toEqual({ kind: 'error', status: 0 });
    expect(deps.fetchFn).not.toHaveBeenCalled();
  });

  it('routes captureVisibleTab using the sender window', async () => {
    const deps = createDeps();
    const result = await handleRuntimeMessage(
      { type: RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB },
      { tab: { id: 7, windowId: 3 } },
      deps,
    );
    expect(result).toEqual({ kind: 'ok', dataUrl: 'data:image/png;base64,AAA' });
    expect(deps.captureVisibleTab).toHaveBeenCalledWith(3);
  });

  it('refuses to capture when the target tab is not active (E-02)', async () => {
    const deps = createDeps({ getTab: vi.fn(async () => ({ active: false, windowId: 3 })) });
    const result = await handleRuntimeMessage(
      { type: RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB },
      { tab: { id: 7, windowId: 3 } },
      deps,
    );
    expect(result).toEqual({ kind: 'error', code: 'TARGET_TAB_NOT_ACTIVE' });
    expect(deps.getTab).toHaveBeenCalledWith(7);
    expect(deps.captureVisibleTab).not.toHaveBeenCalled();
  });

  it('captures the latest window of a moved target tab and ignores record.windowId (E-01)', async () => {
    const deps = createDeps({ getTab: vi.fn(async () => ({ active: true, windowId: 9 })) });
    await handleRuntimeMessage(
      { type: RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB, windowId: 99 },
      { tab: { id: 7, windowId: 3 } },
      deps,
    );
    expect(deps.captureVisibleTab).toHaveBeenCalledWith(9);
  });

  it('classifies activeTab permission errors and keeps other failures code-less with detail (D-05·FR-01)', async () => {
    const permissionDeps = createDeps({
      getTab: vi.fn(async () => ({ active: true, windowId: 3 })),
      captureVisibleTab: vi.fn(async () => {
        throw new Error("Either the '<all_urls>' or 'activeTab' permission is required.");
      }),
    });
    expect(
      await handleRuntimeMessage(
        { type: RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB },
        { tab: { id: 7, windowId: 3 } },
        permissionDeps,
      ),
    ).toEqual({
      kind: 'error',
      code: 'ACTIVE_TAB_PERMISSION_EXPIRED',
      detail: "Either the '<all_urls>' or 'activeTab' permission is required.",
    });

    const otherDeps = createDeps({
      captureVisibleTab: vi.fn(async () => {
        throw new Error('Tabs cannot be edited right now');
      }),
    });
    expect(
      await handleRuntimeMessage(
        { type: RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB },
        { tab: { id: 7, windowId: 3 } },
        otherDeps,
      ),
    ).toEqual({ kind: 'error', detail: 'Tabs cannot be edited right now' });
  });

  it('returns a tab-lookup-failed error when the target tab lookup fails', async () => {
    const deps = createDeps({
      getTab: vi.fn(async () => {
        throw new Error('No tab with id');
      }),
    });
    expect(
      await handleRuntimeMessage(
        { type: RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB },
        { tab: { id: 7, windowId: 3 } },
        deps,
      ),
    ).toEqual({ kind: 'error', detail: 'tab-lookup-failed' });
    expect(deps.captureVisibleTab).not.toHaveBeenCalled();
  });

  it('propagates a quota failure message as detail without a code (FR-01)', async () => {
    const deps = createDeps({
      captureVisibleTab: vi.fn(async () => {
        throw new Error('This request exceeds the MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND quota.');
      }),
    });
    expect(
      await handleRuntimeMessage(
        { type: RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB },
        { tab: { id: 7, windowId: 3 } },
        deps,
      ),
    ).toEqual({
      kind: 'error',
      detail: 'This request exceeds the MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND quota.',
    });
  });

  it('summarizeCaptureError strips control characters, trims and truncates to 160 chars', () => {
    expect(summarizeCaptureError(new Error('  line1\nline2\t\u0000end\u007f  '))).toBe(
      'line1line2end',
    );
    expect(summarizeCaptureError('a'.repeat(200))).toBe('a'.repeat(160));
    expect(summarizeCaptureError('  \n\t ')).toBeUndefined();
    expect(summarizeCaptureError(new Error(''))).toBeUndefined();
    expect(summarizeCaptureError({ message: 'not an error' })).toBeUndefined();
    expect(summarizeCaptureError(undefined)).toBeUndefined();
  });

  it('returns null for messages it does not own', () => {
    expect(
      handleRuntimeMessage({ type: RUNTIME_MESSAGE_TYPES.PICK_RESULT }, {}, createDeps()),
    ).toBeNull();
    expect(handleRuntimeMessage('x', {}, createDeps())).toBeNull();
  });

  it('tab removal cleans the session and emits tab:removed', async () => {
    const deps = createDeps();
    await handleRuntimeMessage(
      { type: RUNTIME_MESSAGE_TYPES.BRIDGE_SESSION, nonce: 'n'.repeat(32) },
      { tab: { id: 101 }, frameId: 0 },
      deps,
    );
    expect(deps.sessions.has(101)).toBe(true);
    await handleTabRemoved(101, deps);
    expect(deps.sessions.has(101)).toBe(false);
    expect(deps.broadcast).toHaveBeenCalledWith({ type: 'tab:removed', tabId: 101 });
  });

  it('swallows broadcast failures when no extension page is listening', async () => {
    const deps = createDeps({
      broadcast: vi.fn(async () => {
        throw new Error('Receiving end does not exist');
      }),
    });
    await expect(handleTabRemoved(5, deps)).resolves.toBeUndefined();
  });
});

// spec §6.4.3-3 (D-23) — `/pair` 토큰 수령: 출처 검증 + 같은 포트 `/health` 1회 검증 후에만 저장.
const HEALTH_BODY = {
  ok: true,
  service: 'csspicker-daemon',
  version: '0.1.0',
  pendingCount: 0,
  claimedCount: 0,
};
const PAIR_URL = 'http://127.0.0.1:19520/pair?code=one-time';
const SYNTHETIC_TOKEN = 'synthetic-pair-token';
const pairMessage = (overrides: Record<string, unknown> = {}) => ({
  type: RUNTIME_MESSAGE_TYPES.PAIR_TOKEN,
  port: 19_520,
  token: SYNTHETIC_TOKEN,
  ...overrides,
});
const createFetch = (status: number, body: unknown) =>
  vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }));

describe('background /pair token routing (D-23)', () => {
  it('verifies the token against the same port /health, then saves and broadcasts', async () => {
    const { storage, data } = createMemoryStorage();
    const fetchFn = createFetch(200, HEALTH_BODY);
    const broadcast = vi.fn(async () => undefined);
    const deps = createDeps({ storage, fetchFn, broadcast });

    const result = await handleRuntimeMessage(pairMessage(), { url: PAIR_URL }, deps);

    expect(result).toEqual({ kind: 'ok' });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith(
      'http://127.0.0.1:19520/health',
      expect.objectContaining({ method: 'GET', headers: { [TOKEN_HEADER]: SYNTHETIC_TOKEN } }),
    );
    expect(data.get(PAIRING_STORAGE_KEY)).toEqual({ port: 19_520, token: SYNTHETIC_TOKEN });
    expect(broadcast).toHaveBeenCalledWith({
      type: RUNTIME_MESSAGE_TYPES.PAIRING_UPDATED,
      pairing: 'ok',
      port: 19_520,
    });
  });

  it('rejects forged sender.url (other host, path, or port) without saving', async () => {
    const { storage, data } = createMemoryStorage({
      [PAIRING_STORAGE_KEY]: { port: 19_523, token: 'existing-token' },
    });
    const fetchFn = createFetch(200, HEALTH_BODY);
    const deps = createDeps({ storage, fetchFn });

    for (const url of [
      'http://localhost:19520/pair?code=one-time',
      'http://example.com/pair?code=one-time',
      'http://127.0.0.1:19520/other?code=one-time',
      'http://127.0.0.1:19521/pair?code=one-time',
      'https://127.0.0.1:19520/pair?code=one-time',
      'not-a-url',
      undefined,
    ]) {
      const result = await handleRuntimeMessage(
        pairMessage(),
        url === undefined ? {} : { url },
        deps,
      );
      expect(result).toEqual({ kind: 'error' });
    }
    expect(fetchFn).not.toHaveBeenCalled();
    expect(data.get(PAIRING_STORAGE_KEY)).toEqual({ port: 19_523, token: 'existing-token' });
  });

  it('rejects malformed messages without saving', async () => {
    const { storage, data } = createMemoryStorage();
    const fetchFn = createFetch(200, HEALTH_BODY);
    const deps = createDeps({ storage, fetchFn });

    for (const message of [
      pairMessage({ port: 0 }),
      pairMessage({ port: 65_536 }),
      pairMessage({ port: 19_520.5 }),
      pairMessage({ port: '19520' }),
      pairMessage({ token: '' }),
      pairMessage({ token: 42 }),
    ]) {
      expect(await handleRuntimeMessage(message, { url: PAIR_URL }, deps)).toEqual({
        kind: 'error',
      });
    }
    expect(fetchFn).not.toHaveBeenCalled();
    expect(data.get(PAIRING_STORAGE_KEY)).toBeUndefined();
  });

  it('does not save when /health responds 401', async () => {
    const { storage, data } = createMemoryStorage({
      [PAIRING_STORAGE_KEY]: { port: 19_523, token: 'existing-token' },
    });
    const deps = createDeps({
      storage,
      fetchFn: createFetch(401, { error: 'unauthorized', repairRequired: true }),
    });

    expect(await handleRuntimeMessage(pairMessage(), { url: PAIR_URL }, deps)).toEqual({
      kind: 'error',
    });
    expect(data.get(PAIRING_STORAGE_KEY)).toEqual({ port: 19_523, token: 'existing-token' });
  });

  it('does not save when /health identifies another service or fails the schema', async () => {
    for (const body of [
      { ...HEALTH_BODY, service: 'other-daemon' },
      { ok: true, service: 'csspicker-daemon' },
      null,
    ]) {
      const { storage, data } = createMemoryStorage();
      const deps = createDeps({ storage, fetchFn: createFetch(200, body) });
      expect(await handleRuntimeMessage(pairMessage(), { url: PAIR_URL }, deps)).toEqual({
        kind: 'error',
      });
      expect(data.get(PAIRING_STORAGE_KEY)).toBeUndefined();
    }
  });

  it('does not save on network errors and keeps the previous pairing', async () => {
    const { storage, data } = createMemoryStorage({
      [PAIRING_STORAGE_KEY]: { port: 19_523, token: 'existing-token' },
    });
    const deps = createDeps({
      storage,
      fetchFn: vi.fn(async () => {
        throw new Error('network down');
      }),
    });

    expect(await handleRuntimeMessage(pairMessage(), { url: PAIR_URL }, deps)).toEqual({
      kind: 'error',
    });
    expect(data.get(PAIRING_STORAGE_KEY)).toEqual({ port: 19_523, token: 'existing-token' });
  });

  it('never exposes the token in results, broadcasts, or logs', async () => {
    const { storage } = createMemoryStorage();
    const broadcast = vi.fn(async () => undefined);
    const deps = createDeps({ storage, fetchFn: createFetch(200, HEALTH_BODY), broadcast });
    const spies = [
      vi.spyOn(console, 'log').mockImplementation(() => undefined),
      vi.spyOn(console, 'warn').mockImplementation(() => undefined),
      vi.spyOn(console, 'error').mockImplementation(() => undefined),
    ];

    try {
      const result = await handleRuntimeMessage(pairMessage(), { url: PAIR_URL }, deps);
      expect(JSON.stringify(result)).not.toContain(SYNTHETIC_TOKEN);
      expect(JSON.stringify(broadcast.mock.calls)).not.toContain(SYNTHETIC_TOKEN);
      for (const spy of spies) {
        expect(JSON.stringify(spy.mock.calls)).not.toContain(SYNTHETIC_TOKEN);
      }
    } finally {
      for (const spy of spies) {
        spy.mockRestore();
      }
    }
  });
});
