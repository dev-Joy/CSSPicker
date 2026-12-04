import {
  BRIDGE_NS,
  PREVIEW_STYLE_ID,
  type ReactTarget,
  type StyleContext,
} from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BridgeMessageEventLike } from '../bridge/envelope';
import type { BridgeWindowWithEvents } from './bridge';
import { installContentFeatures } from './install-content';
import type { EditContextResult } from './types';

const NONCE = 'n'.repeat(32);

const reactTarget: ReactTarget = {
  fiberKey: 'unknown',
  location: { file: '/repo/src/App.tsx', line: 10, column: 5, source: 'debugSource' },
  componentChain: [{ name: 'App', isUserCode: true }],
  slotSelector: ':scope > .outline',
  scope: 'instance',
};

const styleContext: StyleContext = {
  detectedSystem: 'plain-css',
  cssLayers: [],
  hasUnlayeredConflict: false,
  recommendedEdit: 'plain-css-file',
};

const editContext: EditContextResult = {
  pickId: 'pick-1',
  viewportWidth: 1280,
  colorScheme: 'light',
  cssVariables: [],
  instanceCount: 3,
  instanceCountTruncated: false,
  authored: [],
  portalBoundaryIndexes: [],
  targetKeySet: ['i-1'],
};

type BridgeWindowDouble = BridgeWindowWithEvents & {
  readonly posted: unknown[];
  emit(data: unknown): void;
};

const createBridgeWindow = (): BridgeWindowDouble => {
  const listeners = new Set<(event: BridgeMessageEventLike) => void>();
  const posted: unknown[] = [];
  const win = {
    location: { origin: 'http://localhost:5173' },
    innerWidth: 1280,
    postMessage(message: unknown) {
      posted.push(message);
    },
    addEventListener(type: 'message', listener: (event: BridgeMessageEventLike) => void) {
      if (type === 'message') {
        listeners.add(listener);
      }
    },
    removeEventListener(type: 'message', listener: (event: BridgeMessageEventLike) => void) {
      if (type === 'message') {
        listeners.delete(listener);
      }
    },
    emit(data: unknown) {
      for (const listener of listeners) {
        listener({ source: win, origin: win.location.origin, data });
      }
    },
    posted,
  };
  return win as unknown as BridgeWindowDouble;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('installContentFeatures', () => {
  it('mounts the overlay only on the top frame and runs the pick flow', () => {
    const win = createBridgeWindow();
    const button = document.createElement('button');
    document.body.append(button);
    const previousElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => button;

    const requestPick = vi.fn();
    const sendRuntime = vi.fn();
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick,
      sendRuntime,
      isTopFrame: true,
    });

    expect(document.getElementById('__csspicker_overlay_host__')).not.toBeNull();
    expect(
      features.handleMessage({
        type: 'OVERLAY_PICK_MODE',
        payload: { tabId: 1, enabled: true },
      }),
    ).toBe(true);

    const click = new MouseEvent('click', {
      clientX: 4,
      clientY: 6,
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(requestPick).toHaveBeenCalledTimes(1);
    const request = requestPick.mock.calls[0]?.[0] as { requestId: string; x: number; y: number };
    expect(request.x).toBe(4);
    expect(request.y).toBe(6);

    features.onPickResult({
      requestId: request.requestId,
      ok: true,
      reactTarget,
      styleContext,
      warnings: [],
    });
    features.handleMessage({
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: request.requestId },
    });

    const forwarded = win.posted.find(
      (message) => (message as { type?: string }).type === 'EDIT_CONTEXT_REQUEST',
    ) as { payload?: { point?: { x: number; y: number } } } | undefined;
    expect(forwarded?.payload?.point).toEqual({ x: 4, y: 6 });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_RESULT',
      payload: editContext,
    });
    expect(sendRuntime).toHaveBeenCalledWith({
      type: 'EDIT_CONTEXT_RESULT',
      payload: editContext,
    });

    features.destroy();
    document.elementFromPoint = previousElementFromPoint;
  });

  it('applies preview messages using the cached mount tokens (AC-02)', () => {
    const win = createBridgeWindow();
    const target = document.createElement('div');
    target.setAttribute('data-cp-mount', 'i-a c-x');
    document.body.append(target);

    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime: vi.fn(),
      isTopFrame: true,
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_RESULT',
      payload: { ...editContext, targetKeySet: ['i-a', 'c-x'] },
    });

    expect(
      features.handleMessage({
        type: 'PREVIEW_SET',
        payload: {
          tabId: 1,
          changeId: 'c1',
          cssRule: 'rule-c1',
          targets: { scope: 'instance' },
        },
      }),
    ).toBe(true);
    const style = Array.from(document.querySelectorAll('style')).find(
      (element) => element.id === PREVIEW_STYLE_ID,
    );
    expect(style?.textContent).toBe('rule-c1');
    expect(target.getAttribute('data-cp-preview')).toBe('c1');

    features.handleMessage({
      type: 'PREVIEW_REKEY',
      payload: { tabId: 1, fromId: 'c1', toId: 'server-1' },
    });
    expect(target.getAttribute('data-cp-preview')).toBe('server-1');

    features.handleMessage({
      type: 'PREVIEW_TOGGLE_ITEM',
      payload: { tabId: 1, changeId: 'server-1', enabled: false },
    });
    expect(style?.textContent).toBe('');

    features.handleMessage({
      type: 'PREVIEW_REMOVE_ITEM',
      payload: { tabId: 1, changeId: 'server-1' },
    });
    expect(target.hasAttribute('data-cp-preview')).toBe(false);

    features.destroy();
  });

  it('applies and clears force hover via SET_HOVER_PIN (FR-09)', () => {
    const win = createBridgeWindow();
    const target = document.createElement('div');
    target.setAttribute('data-cp-mount', 'i-a');
    document.body.append(target);
    const sendRuntime = vi.fn();
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime,
      isTopFrame: true,
    });

    expect(
      features.handleMessage({
        type: 'SET_HOVER_PIN',
        payload: {
          tabId: 1,
          enabled: true,
          mode: 'stylesheet-clone',
          mountTokens: ['i-a'],
        },
      }),
    ).toBe(true);
    expect(target.getAttribute('data-cp-force-hover')).toBe('true');
    expect(sendRuntime).toHaveBeenCalledWith({
      type: 'SET_HOVER_PIN_RESULT',
      payload: { appliedMode: 'stylesheet-clone' },
    });

    features.handleMessage({
      type: 'SET_HOVER_PIN',
      payload: { tabId: 1, enabled: false, mode: 'stylesheet-clone' },
    });
    expect(target.hasAttribute('data-cp-force-hover')).toBe(false);

    features.destroy();
  });

  it('falls back to the last edit-context mount tokens for hover pin', () => {
    const win = createBridgeWindow();
    const target = document.createElement('div');
    target.setAttribute('data-cp-mount', 'i-b');
    document.body.append(target);
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime: vi.fn(),
      isTopFrame: true,
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_RESULT',
      payload: { ...editContext, targetKeySet: ['i-b'] },
    });
    features.handleMessage({
      type: 'SET_HOVER_PIN',
      payload: { tabId: 1, enabled: true, mode: 'stylesheet-clone' },
    });

    expect(target.getAttribute('data-cp-force-hover')).toBe('true');
    features.destroy();
  });

  it('drops invalid edit context results and requests without a cached pick point', () => {
    const win = createBridgeWindow();
    const requestPick = vi.fn();
    const sendRuntime = vi.fn();
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick,
      sendRuntime,
      isTopFrame: false,
    });

    expect(document.getElementById('__csspicker_overlay_host__')).toBeNull();
    features.handleMessage({ type: 'EDIT_CONTEXT_REQUEST', payload: { pickId: 'unknown' } });
    expect(win.posted).toHaveLength(0);

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_RESULT',
      payload: { pickId: 'x' },
    });
    expect(sendRuntime).not.toHaveBeenCalled();

    features.destroy();
  });
});
