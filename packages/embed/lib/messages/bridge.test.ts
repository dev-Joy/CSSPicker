import { BRIDGE_NS } from '@csspicker/shared';
import { describe, expect, it, vi } from 'vitest';
import type { BridgeMessageEventLike } from '../bridge/envelope';
import { createBridgeChannel, type BridgeWindowWithEvents } from './bridge';

const NONCE = 'n'.repeat(32);

type WindowDouble = BridgeWindowWithEvents & {
  readonly posted: unknown[];
  emit(event: Partial<BridgeMessageEventLike>): void;
};

const createWindow = (): WindowDouble => {
  const listeners = new Set<(event: BridgeMessageEventLike) => void>();
  const posted: unknown[] = [];
  const win = {
    location: { origin: 'http://localhost:5173' },
    postMessage(message: unknown) {
      posted.push(message);
    },
    addEventListener(_type: 'message', listener: (event: BridgeMessageEventLike) => void) {
      listeners.add(listener);
    },
    removeEventListener(_type: 'message', listener: (event: BridgeMessageEventLike) => void) {
      listeners.delete(listener);
    },
    emit(event: Partial<BridgeMessageEventLike>) {
      for (const listener of listeners) {
        listener({
          source: win,
          origin: win.location.origin,
          data: null,
          ...event,
        } as BridgeMessageEventLike);
      }
    },
    posted,
  };
  return win as unknown as WindowDouble;
};

describe('bridge channel', () => {
  it('drops posts until the nonce is latched, then uses the shared envelope', () => {
    const win = createWindow();
    let nonce: string | null = null;
    const channel = createBridgeChannel({ win, nonce: () => nonce, onMessage: vi.fn() });

    expect(channel.post('EDIT_CONTEXT_REQUEST', { pickId: 'p1' })).toBe(false);
    expect(win.posted).toHaveLength(0);

    nonce = NONCE;
    expect(channel.post('EDIT_CONTEXT_REQUEST', { pickId: 'p1' })).toBe(true);
    expect(win.posted[0]).toEqual({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'p1' },
    });
  });

  it('accepts only same-window, same-origin, nonce-matching messages', () => {
    const win = createWindow();
    const onMessage = vi.fn();
    const channel = createBridgeChannel({ win, nonce: () => NONCE, onMessage });
    const dispose = channel.install();
    const envelope = {
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_RESULT',
      payload: { ok: 1 },
    };

    win.emit({ data: envelope });
    expect(onMessage).toHaveBeenCalledWith('EDIT_CONTEXT_RESULT', { ok: 1 });

    win.emit({ data: envelope, origin: 'http://evil.test' });
    win.emit({ data: { ...envelope, nonce: 'x'.repeat(32) } });
    win.emit({ data: envelope, source: {} });
    expect(onMessage).toHaveBeenCalledTimes(1);

    dispose();
    win.emit({ data: envelope });
    expect(onMessage).toHaveBeenCalledTimes(1);
  });

  it('drops messages while the nonce is still unknown', () => {
    const win = createWindow();
    const onMessage = vi.fn();
    const channel = createBridgeChannel({ win, nonce: () => null, onMessage });
    channel.install();
    win.emit({ data: { ns: BRIDGE_NS, nonce: NONCE, type: 'X', payload: null } });
    expect(onMessage).not.toHaveBeenCalled();
  });
});
