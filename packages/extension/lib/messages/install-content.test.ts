import {
  BRIDGE_NS,
  PREVIEW_STYLE_ID,
  type ReactTarget,
  type StyleContext,
} from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BridgeMessageEventLike } from '../bridge/envelope';
import { OVERLAY_HOST_ID } from '../overlay/host';
import { PREVIEW_ATTR, buildPreviewRule } from '../preview/rule';
import { asTrusted } from '../testing/trusted-event';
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
  rootFontSizePx: 16,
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
  vi.useRealTimers();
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

    const click = asTrusted(
      new MouseEvent('click', {
        clientX: 4,
        clientY: 6,
        bubbles: true,
        cancelable: true,
      }),
    );
    document.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(requestPick).toHaveBeenCalledTimes(1);
    const request = requestPick.mock.calls[0]?.[0] as { requestId: string; x: number; y: number };
    expect(request.x).toBe(4);
    expect(request.y).toBe(6);
    // NEW-07 — Pick 종료/취소를 PICK_STATE 로 SidePanel 에 알린다.
    expect(sendRuntime).toHaveBeenCalledWith({
      type: 'PICK_STATE',
      payload: { enabled: false },
    });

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

    // NEW-03 — point 가 있으면 Pick 캐시 없이 그 좌표로 재수집하고 reactTarget 포함을 지시한다.
    features.handleMessage({
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: '3d-1', point: { x: 12, y: 34 } },
    });
    const direct = win.posted
      .filter((message) => (message as { type?: string }).type === 'EDIT_CONTEXT_REQUEST')
      .at(-1) as { payload?: { point?: { x: number; y: number }; includeTarget?: boolean } };
    expect(direct?.payload?.point).toEqual({ x: 12, y: 34 });
    expect(direct?.payload?.includeTarget).toBe(true);

    // Escape 취소도 PICK_STATE {enabled:false} 를 한 번 더 올린다.
    features.handleMessage({
      type: 'OVERLAY_PICK_MODE',
      payload: { tabId: 1, enabled: true },
    });
    document.dispatchEvent(
      asTrusted(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
    );
    const pickStates = sendRuntime.mock.calls.filter(
      (call) => (call[0] as { type?: string }).type === 'PICK_STATE',
    );
    expect(pickStates).toHaveLength(2);

    // FR-03 — Breadcrumb 층 재선택 layerIndex 를 MAIN 으로 그대로 전달한다.
    features.handleMessage({
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: request.requestId, layerIndex: 2 },
    });
    const layered = win.posted
      .filter((message) => (message as { type?: string }).type === 'EDIT_CONTEXT_REQUEST')
      .at(-1) as { payload?: { layerIndex?: number } } | undefined;
    expect(layered?.payload?.layerIndex).toBe(2);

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
    const sendRuntime = vi.fn();

    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime,
      isTopFrame: true,
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_RESULT',
      payload: { ...editContext, targetKeySet: ['i-a', 'c-x'] },
    });

    const ruleC1 = buildPreviewRule({
      changeId: 'c1',
      changes: [{ property: 'color', after: 'red' }],
    });
    expect(
      features.handleMessage({
        type: 'PREVIEW_SET',
        payload: {
          tabId: 1,
          changeId: 'c1',
          cssRule: ruleC1,
          targets: { scope: 'instance' },
        },
      }),
    ).toBe(true);
    const style = Array.from(document.querySelectorAll('style')).find(
      (element) => element.id === PREVIEW_STYLE_ID,
    );
    expect(style?.textContent).toBe(ruleC1);
    expect(target.getAttribute('data-cp-preview')).toBe('c1');
    // E-14 — PREVIEW_SET 결과(마킹 수·타깃 분리)를 SidePanel 로 돌려준다.
    expect(sendRuntime).toHaveBeenCalledWith({
      type: 'PREVIEW_SET_RESULT',
      payload: { changeId: 'c1', marked: 1, detached: false },
    });

    features.handleMessage({
      type: 'PREVIEW_REKEY',
      payload: { tabId: 1, fromId: 'c1', toId: 'server-1' },
    });
    expect(target.getAttribute('data-cp-preview')).toBe('server-1');
    // 실제 규칙 셀렉터도 재키잉되어 DOM 마크와 일치한다(FR-06).
    const rekeyedStyle = Array.from(document.querySelectorAll('style')).find(
      (element) => element.id === PREVIEW_STYLE_ID,
    );
    expect(rekeyedStyle?.textContent).toContain(`[${PREVIEW_ATTR}~="server-1"]`);
    expect(rekeyedStyle?.textContent).not.toContain(`[${PREVIEW_ATTR}~="c1"]`);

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

  it('clears every preview rule, mark and force-hover on PREVIEW_CLEAR (NFR-05)', () => {
    const win = createBridgeWindow();
    const target = document.createElement('div');
    target.setAttribute('data-cp-mount', 'i-a');
    target.setAttribute('data-cp-force-hover', 'true');
    document.body.append(target);
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime: vi.fn(),
      isTopFrame: true,
    });

    features.handleMessage({
      type: 'PREVIEW_SET',
      payload: {
        tabId: 1,
        changeId: 'c1',
        cssRule: buildPreviewRule({
          changeId: 'c1',
          changes: [{ property: 'color', after: 'red' }],
        }),
        targets: { scope: 'instance' },
      },
    });
    expect(target.getAttribute('data-cp-preview')).toBe('c1');

    features.handleMessage({ type: 'PREVIEW_CLEAR', payload: { tabId: 1 } });

    const style = Array.from(document.querySelectorAll('style')).find(
      (element) => element.id === PREVIEW_STYLE_ID,
    );
    expect(style?.textContent).toBe('');
    expect(target.hasAttribute('data-cp-preview')).toBe(false);
    expect(target.hasAttribute('data-cp-force-hover')).toBe(false);

    features.destroy();
  });

  it('keeps other drafts preview rules when one item is removed (F2)', () => {
    const win = createBridgeWindow();
    const first = document.createElement('div');
    first.setAttribute('data-cp-mount', 'i-a');
    document.body.append(first);
    const second = document.createElement('div');
    second.setAttribute('data-cp-mount', 'i-b');
    document.body.append(second);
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
      payload: { ...editContext, pickId: 'p1', targetKeySet: ['i-a'] },
    });
    features.handleMessage({
      type: 'PREVIEW_SET',
      payload: {
        tabId: 1,
        changeId: 'c1',
        cssRule: buildPreviewRule({
          changeId: 'c1',
          changes: [{ property: 'color', after: 'red' }],
        }),
        targets: { scope: 'instance' },
      },
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_RESULT',
      payload: { ...editContext, pickId: 'p2', targetKeySet: ['i-b'] },
    });
    features.handleMessage({
      type: 'PREVIEW_SET',
      payload: {
        tabId: 1,
        changeId: 'c2',
        cssRule: buildPreviewRule({
          changeId: 'c2',
          changes: [{ property: 'color', after: 'blue' }],
        }),
        targets: { scope: 'instance' },
      },
    });

    features.handleMessage({
      type: 'PREVIEW_REMOVE_ITEM',
      payload: { tabId: 1, changeId: 'c2' },
    });

    const style = Array.from(document.querySelectorAll('style')).find(
      (element) => element.id === PREVIEW_STYLE_ID,
    );
    expect(style?.textContent).toContain(`[${PREVIEW_ATTR}~="c1"]`);
    expect(style?.textContent).not.toContain(`[${PREVIEW_ATTR}~="c2"]`);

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
      payload: { appliedMode: 'stylesheet-clone', blockedCount: 0 },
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

  it('reports PICK_EXPIRED for uncached pick requests and drops invalid edit context results', () => {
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
    expect(sendRuntime).toHaveBeenCalledWith({
      type: 'EDIT_CONTEXT_RESULT',
      payload: { pickId: 'unknown', ok: false, error: 'PICK_EXPIRED' },
    });

    sendRuntime.mockClear();
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_RESULT',
      payload: { pickId: 'x' },
    });
    expect(sendRuntime).not.toHaveBeenCalled();

    features.destroy();
  });

  it('cleans overlay host, preview style/marks and force-hover on destroy (NFR-04)', () => {
    const win = createBridgeWindow();
    const target = document.createElement('div');
    target.setAttribute('data-cp-mount', 'i-a');
    target.setAttribute('data-cp-force-hover', 'true');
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
      payload: { ...editContext, targetKeySet: ['i-a'] },
    });
    features.handleMessage({
      type: 'PREVIEW_SET',
      payload: {
        tabId: 1,
        changeId: 'c1',
        cssRule: 'rule-c1',
        targets: { scope: 'instance', mountTokens: ['i-a'] },
      },
    });
    expect(target.getAttribute('data-cp-preview')).toBe('c1');
    expect(document.getElementById(OVERLAY_HOST_ID)).not.toBeNull();
    expect(document.getElementById(PREVIEW_STYLE_ID)).not.toBeNull();

    features.destroy();

    expect(document.getElementById(OVERLAY_HOST_ID)).toBeNull();
    expect(document.getElementById(PREVIEW_STYLE_ID)).toBeNull();
    expect(target.hasAttribute('data-cp-preview')).toBe(false);
    expect(target.hasAttribute('data-cp-force-hover')).toBe(false);
    expect(target.hasAttribute('data-cp-mount')).toBe(false);
    expect(document.querySelectorAll('[data-cp-mount]')).toHaveLength(0);
  });

  it('shows and clears the 2D highlight for HIGHLIGHT_2D_NODE (FR-15)', () => {
    const win = createBridgeWindow();
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime: vi.fn(),
      isTopFrame: true,
    });
    const overlay = document.getElementById(OVERLAY_HOST_ID);
    const box = overlay?.shadowRoot?.querySelector<HTMLElement>('[data-cp-highlight]') ?? null;

    features.handleMessage({
      type: 'HIGHLIGHT_2D_NODE',
      payload: {
        tabId: 1,
        nodeId: 'layer-1',
        rect: { x: 4, y: 6, width: 20, height: 10 },
      },
    });
    expect(box?.style.display).toBe('block');

    features.handleMessage({
      type: 'HIGHLIGHT_2D_NODE',
      payload: { tabId: 1, nodeId: null },
    });
    expect(box?.style.display).toBe('none');

    features.destroy();
  });

  it('caps the ISOLATED picks cache at LRU 20 and evicts the oldest pick on the 21st (AC-9)', () => {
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

    const requestIds: string[] = [];
    for (let i = 0; i < 21; i += 1) {
      features.handleMessage({
        type: 'OVERLAY_PICK_MODE',
        payload: { tabId: 1, enabled: true },
      });
      document.dispatchEvent(
        asTrusted(
          new MouseEvent('click', {
            clientX: i + 1,
            clientY: 10,
            bubbles: true,
            cancelable: true,
          }),
        ),
      );
      const call = requestPick.mock.calls.at(-1)?.[0] as { requestId: string };
      requestIds.push(call.requestId);
    }

    // Oldest pick (index 0) was evicted so EDIT_CONTEXT_REQUEST without point is not forwarded
    // and immediately replies with PICK_EXPIRED (FR-3·AC-7).
    sendRuntime.mockClear();
    const postedBefore = win.posted.length;
    features.handleMessage({
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: requestIds[0] },
    });
    expect(win.posted).toHaveLength(postedBefore);
    expect(sendRuntime).toHaveBeenCalledWith({
      type: 'EDIT_CONTEXT_RESULT',
      payload: { pickId: requestIds[0], ok: false, error: 'PICK_EXPIRED' },
    });

    // 2nd and 21st picks remain in the LRU 20 cache and are forwarded.
    features.handleMessage({
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: requestIds[1] },
    });
    features.handleMessage({
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: requestIds[20] },
    });
    expect(win.posted).toHaveLength(postedBefore + 2);

    // PICK_EXPIRED error results from MAIN are forwarded to runtime without failing validation.
    sendRuntime.mockClear();
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_RESULT',
      payload: { pickId: requestIds[0], ok: false, error: 'PICK_EXPIRED' },
    });
    expect(sendRuntime).toHaveBeenCalledWith({
      type: 'EDIT_CONTEXT_RESULT',
      payload: { pickId: requestIds[0], ok: false, error: 'PICK_EXPIRED' },
    });

    features.destroy();
    document.elementFromPoint = previousElementFromPoint;
  });

  it('bridges LAYER_STACK_REQUEST/RESULT between controller and MAIN (AC-2)', () => {
    const win = createBridgeWindow();
    const button = document.createElement('button');
    button.id = 'cta';
    document.body.append(button);
    const previousElementsFromPoint = document.elementsFromPoint;
    document.elementsFromPoint = () => [button, document.body];

    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime: vi.fn(),
      isTopFrame: true,
    });

    features.handleMessage({
      type: 'OVERLAY_PICK_MODE',
      payload: { tabId: 1, enabled: true },
    });

    document.dispatchEvent(
      asTrusted(
        new MouseEvent('contextmenu', {
          clientX: 15,
          clientY: 25,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );

    const requestMsg = win.posted.find(
      (message) => (message as { type?: string }).type === 'LAYER_STACK_REQUEST',
    ) as { payload?: { requestId?: string; x?: number; y?: number } } | undefined;
    expect(requestMsg?.payload?.x).toBe(15);
    expect(requestMsg?.payload?.y).toBe(25);
    expect(typeof requestMsg?.payload?.requestId).toBe('string');

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'LAYER_STACK_RESULT',
      payload: {
        requestId: requestMsg?.payload?.requestId,
        items: [{ index: 0, componentName: 'UpgradeButton' }],
      },
    });

    const shadow = document.getElementById(OVERLAY_HOST_ID)?.shadowRoot;
    const firstItem = shadow?.querySelector('[data-cp-layer-item][data-layer-index="0"]');
    expect(firstItem?.textContent).toBe('UpgradeButton · button#cta 0×0');

    features.destroy();
    document.elementsFromPoint = previousElementsFromPoint;
  });

  it('relays snapshotNode EDIT_CONTEXT_REQUEST without point and forwards eviction/unmount errors (AC-05)', () => {
    const win = createBridgeWindow();
    const sendRuntime = vi.fn();
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime,
      isTopFrame: true,
    });

    features.handleMessage({
      type: 'EDIT_CONTEXT_REQUEST',
      payload: {
        pickId: '3d-edit-1',
        snapshotNode: { snapshotId: 'snap-42', nodeId: 'node-3' },
      },
    });

    const forwarded = win.posted
      .filter((message) => (message as { type?: string }).type === 'EDIT_CONTEXT_REQUEST')
      .at(-1) as { payload?: Record<string, unknown> } | undefined;
    expect(forwarded?.payload).toEqual({
      pickId: '3d-edit-1',
      snapshotNode: { snapshotId: 'snap-42', nodeId: 'node-3' },
      includeTarget: true,
    });
    expect(forwarded?.payload?.['point']).toBeUndefined();

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_RESULT',
      payload: { pickId: '3d-edit-1', ok: false, error: 'SNAPSHOT_NODE_EVICTED' },
    });
    expect(sendRuntime).toHaveBeenCalledWith({
      type: 'EDIT_CONTEXT_RESULT',
      payload: { pickId: '3d-edit-1', ok: false, error: 'SNAPSHOT_NODE_EVICTED' },
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_RESULT',
      payload: { pickId: '3d-edit-2', ok: false, error: 'SNAPSHOT_NODE_UNMOUNTED' },
    });
    expect(sendRuntime).toHaveBeenCalledWith({
      type: 'EDIT_CONTEXT_RESULT',
      payload: { pickId: '3d-edit-2', ok: false, error: 'SNAPSHOT_NODE_UNMOUNTED' },
    });

    features.destroy();
  });
});
