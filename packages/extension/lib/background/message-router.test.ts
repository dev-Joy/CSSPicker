import { describe, expect, it, vi } from 'vitest';
import { PAIRING_STORAGE_KEY, RUNTIME_MESSAGE_TYPES } from '../constants';
import { createMemoryStorage } from '../testing/memory-storage';
import {
  createTabSessionRegistry,
  handleRuntimeMessage,
  handleTabRemoved,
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
