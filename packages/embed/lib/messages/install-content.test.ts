import {
  BRIDGE_NS,
  PREVIEW_STYLE_ID,
  type ReactTarget,
  type StyleContext,
} from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BridgeMessageEventLike } from '../bridge/envelope';
import {
  DOM_MOVE_DETACHED_WARNING,
  DOM_MOVE_RESET_PARTIAL_WARNING,
} from '../overlay/dom-move-history';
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
    const box =
      overlay?.shadowRoot?.querySelector<HTMLElement>('[data-cp-highlight="selected"]') ?? null;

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

  it('applies AGENT_PREVIEW_SET, reports AGENT_PREVIEW_RESULT, and isolates PREVIEW_CLEAR (FR-03)', () => {
    const win = createBridgeWindow();
    const target = document.createElement('div');
    target.className = 'hero-card';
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

    features.handleMessage({
      type: 'PREVIEW_SET',
      payload: {
        tabId: 1,
        changeId: 'user-1',
        cssRule: buildPreviewRule({
          changeId: 'user-1',
          changes: [{ property: 'color', after: 'red' }],
        }),
        targets: { scope: 'instance', mountTokens: ['i-a'] },
      },
    });

    features.handleMessage({
      type: 'AGENT_PREVIEW_SET',
      payload: {
        tabId: 1,
        previewId: 'prev-1',
        variantId: 'v1',
        patches: [
          {
            target: { kind: 'selector', cssSelector: '.hero-card' },
            declarations: [{ property: 'box-shadow', value: '0 2px 8px rgba(0,0,0,0.08)' }],
          },
        ],
      },
    });

    expect(sendRuntime).toHaveBeenCalledWith({
      type: 'AGENT_PREVIEW_RESULT',
      payload: {
        previewId: 'prev-1',
        variantId: 'v1',
        matchedCount: 1,
        unmatchedTargets: [],
      },
    });
    expect(target.getAttribute('data-cp-preview')).toContain('__agent-preview__:prev-1:0');

    // PREVIEW_CLEAR 는 사용자 마크만 지우고 에이전트 프리뷰 마크는 보존한다.
    features.handleMessage({ type: 'PREVIEW_CLEAR', payload: { tabId: 1 } });
    expect(target.getAttribute('data-cp-preview')).toBe('__agent-preview__:prev-1:0');

    // AGENT_PREVIEW_CLEAR 는 에이전트 프리뷰 마크를 제거한다.
    features.handleMessage({
      type: 'AGENT_PREVIEW_CLEAR',
      payload: { tabId: 1, previewId: 'prev-1' },
    });
    expect(target.hasAttribute('data-cp-preview')).toBe(false);

    features.destroy();
  });

  it('omits reappliedMoveId and reports warning when DOM_MOVE_REDO fails on a detached element', () => {
    const win = createBridgeWindow();
    const list = document.createElement('div');
    list.id = 'dom-move-list';
    const a = document.createElement('div');
    a.id = 'dom-move-a';
    const b = document.createElement('div');
    b.id = 'dom-move-b';
    const c = document.createElement('div');
    c.id = 'dom-move-c';
    list.append(a, b, c);
    document.body.append(list);

    const mockRect = (el: Element, top: number) => {
      vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top,
        right: 200,
        bottom: top + 40,
        width: 200,
        height: 40,
        x: 0,
        y: top,
        toJSON: () => ({}),
      });
    };
    mockRect(a, 0);
    mockRect(b, 40);
    mockRect(c, 80);

    const previousElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = (_x, y) => (y < 40 ? a : y < 80 ? b : c);

    const sendRuntime = vi.fn();
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime,
      isTopFrame: true,
    });

    try {
      features.handleMessage({
        type: 'DOM_MOVE_MODE_SET',
        payload: { tabId: 1, enabled: true },
      });

      const dispatchPointer = (type: string, x: number, y: number) => {
        document.dispatchEvent(
          new MouseEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            button: 0,
          }),
        );
      };

      dispatchPointer('pointerdown', 50, 20);
      dispatchPointer('pointermove', 50, 110);
      dispatchPointer('pointerup', 50, 110);
      expect(Array.from(list.children).map((el) => el.id)).toEqual([
        'dom-move-b',
        'dom-move-c',
        'dom-move-a',
      ]);

      features.handleMessage({ type: 'DOM_MOVE_UNDO', payload: { tabId: 1 } });
      expect(Array.from(list.children).map((el) => el.id)).toEqual([
        'dom-move-a',
        'dom-move-b',
        'dom-move-c',
      ]);

      a.remove();
      sendRuntime.mockClear();

      features.handleMessage({ type: 'DOM_MOVE_REDO', payload: { tabId: 1 } });

      expect(sendRuntime).toHaveBeenCalledWith({
        type: 'DOM_MOVE_HISTORY_UPDATED',
        payload: {
          undoCount: 0,
          redoCount: 0,
          warning: DOM_MOVE_DETACHED_WARNING,
        },
      });
      const historyUpdate = sendRuntime.mock.calls.find(
        (call) => (call[0] as { type?: string }).type === 'DOM_MOVE_HISTORY_UPDATED',
      )?.[0] as { payload?: Record<string, unknown> } | undefined;
      expect(historyUpdate?.payload).not.toHaveProperty('reappliedMoveId');
    } finally {
      features.destroy();
      document.elementFromPoint = previousElementFromPoint;
      vi.restoreAllMocks();
    }
  });
});

describe('installContentFeatures selection highlight (INT-20261224-125447)', () => {
  const setup = (pickOk = true) => {
    const button = document.createElement('button');
    button.getBoundingClientRect = () => new DOMRect(10, 40, 100, 30);
    document.body.append(button);
    const panel = document.createElement('div');
    panel.setAttribute('data-cp-overlay', '');
    document.body.append(panel);
    const previousElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => button;
    const features = installContentFeatures({
      win: createBridgeWindow(),
      doc: document,
      nonce: NONCE,
      requestPick({ requestId }) {
        features.onPickResult(
          pickOk
            ? { requestId, ok: true, reactTarget, styleContext, warnings: [] }
            : { requestId, ok: false, error: 'element-not-found' },
        );
      },
      sendRuntime: vi.fn(),
      isTopFrame: true,
    });
    const shadow = document.getElementById(OVERLAY_HOST_ID)?.shadowRoot;
    const display = (variant: 'hover' | 'selected'): string | undefined =>
      shadow?.querySelector<HTMLElement>(`[data-cp-highlight="${variant}"]`)?.style.display;
    const startPick = (): void => {
      features.handleMessage({ type: 'OVERLAY_PICK_MODE', payload: { tabId: 1, enabled: true } });
    };
    const hover = async (target: EventTarget = document): Promise<void> => {
      target.dispatchEvent(
        asTrusted(new MouseEvent('pointermove', { clientX: 20, clientY: 50, bubbles: true })),
      );
      await new Promise((resolve) => setTimeout(resolve, 30));
    };
    const click = (): void => {
      document.dispatchEvent(
        asTrusted(
          new MouseEvent('click', { clientX: 20, clientY: 50, bubbles: true, cancelable: true }),
        ),
      );
    };
    return {
      button,
      panel,
      features,
      display,
      startPick,
      hover,
      click,
      cleanup() {
        features.destroy();
        document.elementFromPoint = previousElementFromPoint;
      },
    };
  };

  it('keeps the selected box after a pick, through a new hover, panel entry and Escape', async () => {
    const ctx = setup();
    ctx.startPick();
    await ctx.hover();
    expect(ctx.display('hover')).toBe('block');
    expect(ctx.display('selected')).toBe('none');
    ctx.click();
    expect(ctx.display('hover')).toBe('none');
    expect(ctx.display('selected')).toBe('block');

    ctx.startPick();
    await ctx.hover();
    expect(ctx.display('hover')).toBe('block');
    expect(ctx.display('selected')).toBe('block');
    await ctx.hover(ctx.panel);
    expect(ctx.display('hover')).toBe('none');
    expect(ctx.display('selected')).toBe('block');

    document.dispatchEvent(
      asTrusted(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
    );
    expect(ctx.display('selected')).toBe('block');
    ctx.cleanup();
  });

  it('hides the selected box when the pick fails', () => {
    const ctx = setup(false);
    ctx.startPick();
    ctx.click();
    expect(ctx.display('selected')).toBe('none');
    ctx.cleanup();
  });

  it('hides the selected box after element removal and on PREVIEW_CLEAR', async () => {
    const ctx = setup();
    ctx.startPick();
    ctx.click();
    ctx.features.handleMessage({ type: 'PREVIEW_CLEAR', payload: { tabId: 1 } });
    expect(ctx.display('selected')).toBe('none');

    ctx.startPick();
    ctx.click();
    expect(ctx.display('selected')).toBe('block');
    ctx.button.remove();
    ctx.features.handleMessage({
      type: 'OVERLAY_PICK_MODE',
      payload: { tabId: 1, enabled: false },
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(ctx.display('selected')).toBe('none');
    ctx.cleanup();
  });

  it('removes the overlay and stops tracking on destroy', async () => {
    const ctx = setup();
    ctx.startPick();
    ctx.click();
    const measure = vi.spyOn(ctx.button, 'getBoundingClientRect');
    ctx.cleanup();
    expect(document.getElementById(OVERLAY_HOST_ID)).toBeNull();
    document.dispatchEvent(new Event('scroll'));
    // 재측정은 다음 프레임에 일어난다.
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(measure).not.toHaveBeenCalled();
  });
});

describe('installContentFeatures dom_move boundaries (FR-09)', () => {
  const setupDomMove = () => {
    vi.useFakeTimers();
    const win = createBridgeWindow();
    const list = document.createElement('div');
    list.id = 'fr09-list';
    const items = ['a', 'b', 'c'].map((id) => {
      const el = document.createElement('div');
      el.id = `fr09-${id}`;
      return el;
    });
    list.append(...items);
    document.body.append(list);
    items.forEach((el, index) => {
      vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: index * 40,
        right: 200,
        bottom: index * 40 + 40,
        width: 200,
        height: 40,
        x: 0,
        y: index * 40,
        toJSON: () => ({}),
      });
    });
    const previousElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = (_x, y) => items[Math.min(2, Math.floor(y / 40))] ?? null;

    const sendRuntime = vi.fn();
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime,
      isTopFrame: true,
    });
    features.handleMessage({ type: 'DOM_MOVE_MODE_SET', payload: { tabId: 1, enabled: true } });

    const drag = (startY = 20, endY = 110): void => {
      for (const [type, y] of [
        ['pointerdown', startY],
        ['pointermove', endY],
        ['pointerup', endY],
      ] as const) {
        document.dispatchEvent(
          new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 50, clientY: y }),
        );
      }
    };
    const order = (): string[] => Array.from(list.children).map((el) => el.id);
    const sentOf = (type: string): Array<Record<string, unknown>> =>
      sendRuntime.mock.calls
        .map((call) => call[0] as { type?: string; payload?: Record<string, unknown> })
        .filter((message) => message.type === type)
        .map((message) => message.payload ?? {});
    const cleanup = (): void => {
      features.destroy();
      document.elementFromPoint = previousElementFromPoint;
      vi.restoreAllMocks();
    };
    return { features, sendRuntime, drag, order, sentOf, cleanup };
  };

  it('reports a pre-commit undone move with undone: true and latest counts', async () => {
    const ctx = setupDomMove();
    try {
      ctx.drag();
      ctx.features.handleMessage({ type: 'DOM_MOVE_UNDO', payload: { tabId: 1 } });
      await vi.advanceTimersByTimeAsync(300);

      const committed = ctx.sentOf('DOM_MOVE_COMMITTED');
      expect(committed).toHaveLength(1);
      expect(committed[0]?.['undone']).toBe(true);
      expect(committed[0]?.['historyCounts']).toEqual({ undoCount: 0, redoCount: 1 });
    } finally {
      ctx.cleanup();
    }
  });

  it('omits undone for a normally committed move', async () => {
    const ctx = setupDomMove();
    try {
      ctx.drag();
      await vi.advanceTimersByTimeAsync(300);
      const committed = ctx.sentOf('DOM_MOVE_COMMITTED');
      expect(committed).toHaveLength(1);
      expect(committed[0]).not.toHaveProperty('undone');
    } finally {
      ctx.cleanup();
    }
  });

  it('reverts DOM order on CLEAR_HISTORY with revert: true (Reset)', async () => {
    const ctx = setupDomMove();
    try {
      ctx.drag();
      await vi.advanceTimersByTimeAsync(300);
      const moveId = ctx.sentOf('DOM_MOVE_COMMITTED')[0]?.['moveId'];
      expect(ctx.order()).toEqual(['fr09-b', 'fr09-c', 'fr09-a']);
      ctx.sendRuntime.mockClear();

      ctx.features.handleMessage({
        type: 'DOM_MOVE_CLEAR_HISTORY',
        payload: { tabId: 1, revert: true, expectedMoveIds: [moveId] },
      });

      expect(ctx.order()).toEqual(['fr09-a', 'fr09-b', 'fr09-c']);
      expect(ctx.sentOf('DOM_MOVE_HISTORY_UPDATED')).toEqual([{ undoCount: 0, redoCount: 0 }]);
    } finally {
      ctx.cleanup();
    }
  });

  it('warns with refresh guidance when an expected move cannot be reverted', async () => {
    const ctx = setupDomMove();
    try {
      ctx.drag();
      await vi.advanceTimersByTimeAsync(300);
      ctx.sendRuntime.mockClear();

      ctx.features.handleMessage({
        type: 'DOM_MOVE_CLEAR_HISTORY',
        payload: { tabId: 1, revert: true, expectedMoveIds: ['ghost-move'] },
      });

      expect(ctx.sentOf('DOM_MOVE_HISTORY_UPDATED')).toEqual([
        { undoCount: 0, redoCount: 0, warning: DOM_MOVE_RESET_PARTIAL_WARNING },
      ]);
    } finally {
      ctx.cleanup();
    }
  });

  it('keeps DOM on plain CLEAR_HISTORY and preserves moves still pending resolve', async () => {
    const ctx = setupDomMove();
    try {
      ctx.drag();
      // 소스 해석 대기 중(커밋 전) 전송 성공 → plain clear
      ctx.features.handleMessage({ type: 'DOM_MOVE_CLEAR_HISTORY', payload: { tabId: 1 } });
      expect(ctx.order()).toEqual(['fr09-b', 'fr09-c', 'fr09-a']);
      expect(ctx.sentOf('DOM_MOVE_HISTORY_UPDATED')).toEqual([{ undoCount: 1, redoCount: 0 }]);

      await vi.advanceTimersByTimeAsync(300);
      expect(ctx.sentOf('DOM_MOVE_COMMITTED')).toHaveLength(1);

      ctx.sendRuntime.mockClear();
      ctx.features.handleMessage({ type: 'DOM_MOVE_CLEAR_HISTORY', payload: { tabId: 1 } });
      expect(ctx.order()).toEqual(['fr09-b', 'fr09-c', 'fr09-a']);
      expect(ctx.sentOf('DOM_MOVE_HISTORY_UPDATED')).toEqual([{ undoCount: 0, redoCount: 0 }]);
    } finally {
      ctx.cleanup();
    }
  });

  it('preserves keepMoveIds on plain CLEAR_HISTORY and allows revisiting them (AC-2·E-5)', async () => {
    const ctx = setupDomMove();
    try {
      ctx.drag();
      await vi.advanceTimersByTimeAsync(300);
      const moveId = ctx.sentOf('DOM_MOVE_COMMITTED')[0]?.['moveId'];
      expect(typeof moveId).toBe('string');
      ctx.sendRuntime.mockClear();

      ctx.features.handleMessage({
        type: 'DOM_MOVE_CLEAR_HISTORY',
        payload: { tabId: 1, keepMoveIds: [moveId] },
      });

      expect(ctx.sentOf('DOM_MOVE_HISTORY_UPDATED')).toEqual([{ undoCount: 1, redoCount: 0 }]);
      expect(ctx.order()).toEqual(['fr09-b', 'fr09-c', 'fr09-a']);

      ctx.sendRuntime.mockClear();
      ctx.features.handleMessage({
        type: 'DOM_MOVE_REVERT_ITEM',
        payload: { tabId: 1, moveId },
      });

      expect(ctx.sentOf('DOM_MOVE_HISTORY_UPDATED')).toEqual([
        { undoCount: 0, redoCount: 0, revertedMoveId: moveId },
      ]);
      expect(ctx.order()).toEqual(['fr09-a', 'fr09-b', 'fr09-c']);
    } finally {
      ctx.cleanup();
    }
  });

  it('keeps the union of pending resolve moves and keepMoveIds on CLEAR_HISTORY (E-5)', async () => {
    const ctx = setupDomMove();
    try {
      ctx.drag();
      await vi.advanceTimersByTimeAsync(300);
      const firstMoveId = ctx.sentOf('DOM_MOVE_COMMITTED')[0]?.['moveId'];
      expect(typeof firstMoveId).toBe('string');
      ctx.sendRuntime.mockClear();

      // 두 번째 이동은 소스 해석 대기 중(커밋 전)이라 pendingMoveResolves 키로 보존돼야 한다.
      ctx.drag(60, 110);
      expect(ctx.sentOf('DOM_MOVE_COMMITTED')).toHaveLength(0);

      ctx.features.handleMessage({
        type: 'DOM_MOVE_CLEAR_HISTORY',
        payload: { tabId: 1, keepMoveIds: [firstMoveId] },
      });

      expect(ctx.sentOf('DOM_MOVE_HISTORY_UPDATED')).toEqual([{ undoCount: 2, redoCount: 0 }]);

      await vi.advanceTimersByTimeAsync(300);
      expect(ctx.sentOf('DOM_MOVE_COMMITTED')).toHaveLength(1);
      expect(ctx.order()).toEqual(['fr09-c', 'fr09-b', 'fr09-a']);
    } finally {
      ctx.cleanup();
    }
  });

  describe('inline style preview content handlers (INT-20261218-123839 AC-07·AC-10)', () => {
    const setup = (isTopFrame = true) => {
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
        isTopFrame,
      });
      return { win, target, sendRuntime, features };
    };

    const setPayload = (changeId: string, declarations: { property: string; value: string }[]) => ({
      tabId: 1,
      changeId,
      declarations,
      targets: { scope: 'instance', mountTokens: ['i-a'] },
    });

    it('applies SET on the top frame, replies with RESULT and clears via CLEAR (AC-10)', () => {
      const { target, sendRuntime, features } = setup();
      expect(
        features.handleMessage({
          type: 'INLINE_STYLE_PREVIEW_SET',
          payload: setPayload('change-1', [{ property: 'background-color', value: 'tomato' }]),
        }),
      ).toBe(true);
      expect(target.style.getPropertyValue('background-color')).toBe('tomato');
      expect(sendRuntime).toHaveBeenCalledWith({
        type: 'INLINE_STYLE_PREVIEW_RESULT',
        payload: { changeId: 'change-1', applied: true, appliedCount: 1 },
      });

      features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_CLEAR',
        payload: { tabId: 1, changeId: 'change-1' },
      });
      expect(target.hasAttribute('style')).toBe(false);

      // 중복 CLEAR·다른 changeId CLEAR 는 무해한 no-op.
      expect(() =>
        features.handleMessage({
          type: 'INLINE_STYLE_PREVIEW_CLEAR',
          payload: { tabId: 1, changeId: 'change-1' },
        }),
      ).not.toThrow();
      features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_SET',
        payload: setPayload('change-2', [{ property: 'color', value: 'red' }]),
      });
      features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_CLEAR',
        payload: { tabId: 1, changeId: 'other' },
      });
      expect(target.style.getPropertyValue('color')).toBe('red');
      features.destroy();
    });

    it('forwards skipped border declarations in RESULT (INT-20261225-011027)', () => {
      const { sendRuntime, features } = setup();
      features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_SET',
        payload: setPayload('change-1', [{ property: 'border-color', value: 'red' }]),
      });
      expect(sendRuntime).toHaveBeenCalledWith({
        type: 'INLINE_STYLE_PREVIEW_RESULT',
        payload: {
          changeId: 'change-1',
          applied: false,
          appliedCount: 0,
          reason: 'nothing-applied',
          skippedProperties: ['border-color'],
        },
      });
      features.destroy();
    });

    it('ignores SET/CLEAR on non-top frames without RESULT (FR-04·FR-10)', () => {
      const { target, sendRuntime, features } = setup(false);
      features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_SET',
        payload: setPayload('change-1', [{ property: 'color', value: 'red' }]),
      });
      expect(target.hasAttribute('style')).toBe(false);
      expect(sendRuntime).not.toHaveBeenCalled();
      features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_CLEAR',
        payload: { tabId: 1 },
      });
      features.destroy();
    });

    it('uses lastContext mount tokens as fallback when targets omit them', () => {
      const { win, target, features } = setup();
      win.emit({
        ns: BRIDGE_NS,
        nonce: NONCE,
        type: 'EDIT_CONTEXT_RESULT',
        payload: { ...editContext, targetKeySet: ['i-a'] },
      });
      features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_SET',
        payload: {
          tabId: 1,
          changeId: 'change-1',
          declarations: [{ property: 'border-radius', value: '8px' }],
          targets: { scope: 'instance' },
        },
      });
      expect(target.style.getPropertyValue('border-radius')).toBe('8px');
      features.destroy();
    });

    it('rejects unsafe declarations and reports detached targets', () => {
      const { target, sendRuntime, features } = setup();
      features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_SET',
        payload: setPayload('bad', [{ property: 'position', value: 'absolute' }]),
      });
      expect(target.hasAttribute('style')).toBe(false);
      expect(sendRuntime).toHaveBeenCalledWith({
        type: 'INLINE_STYLE_PREVIEW_RESULT',
        payload: {
          changeId: 'bad',
          applied: false,
          appliedCount: 0,
          reason: 'safety-rejected',
        },
      });
      sendRuntime.mockClear();
      features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_SET',
        payload: {
          tabId: 1,
          changeId: 'missing',
          declarations: [{ property: 'color', value: 'red' }],
          targets: { scope: 'instance', mountTokens: ['i-missing'] },
        },
      });
      expect(sendRuntime).toHaveBeenCalledWith({
        type: 'INLINE_STYLE_PREVIEW_RESULT',
        payload: {
          changeId: 'missing',
          applied: false,
          appliedCount: 0,
          reason: 'detached',
        },
      });
      features.destroy();
    });

    it('does not clear inline preview on PREVIEW_REMOVE_ITEM (regression guard)', () => {
      const { target, features } = setup();
      features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_SET',
        payload: setPayload('change-1', [{ property: 'color', value: 'red' }]),
      });
      features.handleMessage({
        type: 'PREVIEW_REMOVE_ITEM',
        payload: { tabId: 1, changeId: 'change-1' },
      });
      expect(target.style.getPropertyValue('color')).toBe('red');
      features.destroy();
    });

    it('clears inline preview on PREVIEW_CLEAR, PREVIEW_RESET_TAB and destroy (AC-07)', () => {
      const clear = setup();
      clear.features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_SET',
        payload: setPayload('change-1', [{ property: 'color', value: 'red' }]),
      });
      clear.features.handleMessage({ type: 'PREVIEW_CLEAR', payload: { tabId: 1 } });
      expect(clear.target.hasAttribute('style')).toBe(false);
      clear.features.destroy();

      const reset = setup();
      reset.features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_SET',
        payload: setPayload('change-1', [{ property: 'color', value: 'red' }]),
      });
      reset.features.handleMessage({
        type: 'PREVIEW_RESET_TAB',
        payload: { tabId: 1, changeIds: ['change-1'] },
      });
      expect(reset.target.hasAttribute('style')).toBe(false);
      reset.features.destroy();

      const destroyed = setup();
      destroyed.features.handleMessage({
        type: 'INLINE_STYLE_PREVIEW_SET',
        payload: setPayload('change-1', [{ property: 'color', value: 'red' }]),
      });
      destroyed.features.destroy();
      expect(destroyed.target.hasAttribute('style')).toBe(false);
    });
  });
  it('reads a style reference without changing the selection (INT-20261225-011037)', () => {
    vi.useFakeTimers();
    document.body.innerHTML =
      '<button data-cp-mount="i-1" style="color: black">a</button><button id="ref" style="color: red">b</button>';
    const reference = document.getElementById('ref') as HTMLElement;
    const previousElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => reference;
    const requestPick = vi.fn();
    const sendRuntime = vi.fn();
    const features = installContentFeatures({
      win: createBridgeWindow(),
      doc: document,
      nonce: NONCE,
      requestPick,
      sendRuntime,
      isTopFrame: true,
    });
    const typesOf = (): string[] => sendRuntime.mock.calls.map(([message]) => message.type);
    const startReference = (): boolean =>
      features.handleMessage({
        type: 'OVERLAY_PICK_MODE',
        payload: {
          tabId: 1,
          enabled: true,
          purpose: 'reference',
          changeId: 'c1',
          targets: { scope: 'instance', mountTokens: ['i-1'] },
        },
      });
    const click = (): boolean =>
      document.dispatchEvent(
        asTrusted(new MouseEvent('click', { clientX: 4, clientY: 6, cancelable: true })),
      );
    try {
      startReference();
      click();
      vi.advanceTimersByTime(100);
      expect(requestPick).not.toHaveBeenCalled();
      expect(typesOf()).toEqual(['STYLE_REFERENCE_RESULT']);
      expect(sendRuntime.mock.calls[0]?.[0].payload).toMatchObject({
        ok: true,
        changeId: 'c1',
        groups: { color: { color: 'red' } },
        differentKind: false,
      });

      // Escape 는 취소를 알리고, 다음 일반 Pick 은 일반 선택이다.
      sendRuntime.mockClear();
      startReference();
      document.dispatchEvent(asTrusted(new KeyboardEvent('keydown', { key: 'Escape' })));
      expect(typesOf()).toEqual(['PICK_STATE']);
      sendRuntime.mockClear();
      startReference();
      click();
      document.dispatchEvent(asTrusted(new KeyboardEvent('keydown', { key: 'Escape' })));
      vi.advanceTimersByTime(10_000);
      expect(sendRuntime.mock.calls).toEqual([
        [{ type: 'PICK_STATE', payload: { enabled: false } }],
      ]);
      startReference();
      features.handleMessage({ type: 'OVERLAY_PICK_MODE', payload: { tabId: 1, enabled: true } });
      click();
      expect(requestPick).toHaveBeenCalledTimes(1);

      // 읽기를 기다리는 동안 이동 모드·PREVIEW_CLEAR·해제가 오면 버린다.
      for (const stop of [
        () =>
          features.handleMessage({
            type: 'DOM_MOVE_MODE_SET',
            payload: { tabId: 1, enabled: true },
          }),
        () => features.handleMessage({ type: 'PREVIEW_CLEAR', payload: { tabId: 1 } }),
        () => features.destroy(),
      ]) {
        startReference();
        click();
        sendRuntime.mockClear();
        stop();
        vi.advanceTimersByTime(10_000);
        expect(typesOf()).not.toContain('STYLE_REFERENCE_RESULT');
      }
    } finally {
      document.elementFromPoint = previousElementFromPoint;
    }
  });
});
