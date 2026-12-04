import { BRIDGE_NS, CORE_BRIDGE_MESSAGE_TYPES } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNonReactScenario } from '../testing/synthetic-fiber';
import { runPick } from '../pick/run-pick';
import { createIsolatedBridge } from './isolated-bridge';
import { createMainWorldBridge, type MainWorldWindow } from './main-world-bridge';
import type { BridgeMessageEventLike } from './envelope';

// MAIN/ISOLATED 브리지 통합: 실제 window.postMessage 대신 동기 버스로 source·origin 을 제어한다.
type Listener = (event: never) => void;

const createBus = (origin = 'http://localhost:5173') => {
  const listeners = new Map<string, Set<Listener>>();
  const win = {
    location: { origin },
    postMessage(message: unknown, targetOrigin: string) {
      expect(targetOrigin).toBe(origin);
      bus.deliver({ source: win, origin, data: structuredClone(message) });
    },
    addEventListener(type: string, listener: Listener) {
      const set = listeners.get(type) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener(type: string, listener: Listener) {
      listeners.get(type)?.delete(listener);
    },
    dispatchEvent(event: Event) {
      for (const listener of listeners.get(event.type) ?? []) {
        (listener as (e: Event) => void)(event);
      }
      return true;
    },
  };
  const bus = {
    deliver(event: BridgeMessageEventLike) {
      for (const listener of listeners.get('message') ?? []) {
        (listener as (e: BridgeMessageEventLike) => void)(event);
      }
    },
  };
  return { win: win as typeof win & MainWorldWindow, bus };
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('MAIN ↔ ISOLATED bridge', () => {
  it('latches the handshake nonce even when MAIN starts after ISOLATED (ready re-post)', () => {
    const { win } = createBus();
    const { target } = createNonReactScenario(document);
    const onPickResult = vi.fn();
    const isolated = createIsolatedBridge({ win, nonce: 'n'.repeat(32), onPickResult });
    isolated.install(); // MAIN 미기동 — 첫 핸드셰이크 유실
    const main = createMainWorldBridge(win, {
      onPickRequest: () =>
        runPick(
          { requestId: 'r1', x: 0, y: 0 },
          { doc: document, elementAt: () => target, sheets: [], devtoolsHook: undefined },
        ),
    });
    main.install(); // ready 이벤트 → ISOLATED 재전송
    expect(main.nonce()).toBe('n'.repeat(32));

    isolated.requestPick({ requestId: 'r1', x: 0, y: 0 });
    expect(onPickResult).toHaveBeenCalledTimes(1);
    expect(onPickResult.mock.calls[0]?.[0]).toMatchObject({ requestId: 'r1', ok: true });
  });

  it('ignores later handshakes after the first latch', () => {
    const { win, bus } = createBus();
    const main = createMainWorldBridge(win, { onPickRequest: () => null });
    main.install();
    const handshake = (nonce: string) => ({
      source: win,
      origin: win.location.origin,
      data: {
        ns: BRIDGE_NS,
        nonce,
        type: CORE_BRIDGE_MESSAGE_TYPES.NONCE_HANDSHAKE,
        payload: null,
      },
    });
    bus.deliver(handshake('1'.repeat(32)));
    bus.deliver(handshake('2'.repeat(32)));
    expect(main.nonce()).toBe('1'.repeat(32));
  });

  it('ISOLATED discards PICK_RESULT with wrong nonce, foreign source/origin or invalid payload', () => {
    const { win, bus } = createBus();
    const onPickResult = vi.fn();
    createIsolatedBridge({ win, nonce: 'n'.repeat(32), onPickResult }).install();
    const result = (
      overrides: Partial<BridgeMessageEventLike>,
      nonce = 'n'.repeat(32),
      payload: unknown = { requestId: 'r', ok: false, error: 'element-not-found' },
    ) => ({
      source: win,
      origin: win.location.origin,
      data: { ns: BRIDGE_NS, nonce, type: CORE_BRIDGE_MESSAGE_TYPES.PICK_RESULT, payload },
      ...overrides,
    });
    bus.deliver(result({}, 'x'.repeat(32)));
    bus.deliver(result({ source: {} }));
    bus.deliver(result({ origin: 'http://evil.test' }));
    bus.deliver(result({}, 'n'.repeat(32), { requestId: 'r', ok: true, reactTarget: {} }));
    expect(onPickResult).not.toHaveBeenCalled();
    bus.deliver(result({}));
    expect(onPickResult).toHaveBeenCalledTimes(1);
  });

  it('MAIN ignores PICK_REQUEST without a trusted nonce', () => {
    const { win, bus } = createBus();
    const onPickRequest = vi.fn(() => null);
    createMainWorldBridge(win, { onPickRequest }).install();
    bus.deliver({
      source: win,
      origin: win.location.origin,
      data: {
        ns: BRIDGE_NS,
        nonce: 'n'.repeat(32),
        type: CORE_BRIDGE_MESSAGE_TYPES.PICK_REQUEST,
        payload: {},
      },
    });
    expect(onPickRequest).not.toHaveBeenCalled();
  });
});
