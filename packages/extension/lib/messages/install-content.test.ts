import {
  BRIDGE_NS,
  PREVIEW_STYLE_ID,
  type Layer3DSnapshot,
  type ReactTarget,
  type StyleContext,
} from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BridgeMessageEventLike } from '../bridge/envelope';
import { RUNTIME_MESSAGE_TYPES } from '../constants';
import {
  DIRECT_CLONE_MESSAGE_TYPE,
  DIRECT_CLONE_PORT_NAME,
  PORT_TARGET_INVALIDATED,
  type PortLike,
} from '../layer-3d/direct-transport';
import {
  DIRECT_NODE_PROPS_MESSAGE_TYPE,
  NODE_PROPS_TIMEOUT_MS,
} from '../layer-3d/node-props-transport';
import type { Layer3DCloneBundle } from '../layer-3d/dom-clone-types';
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

const snapshot3dOf = (slotSelector?: string): Layer3DSnapshot => ({
  mode: 'subtree-focus',
  nodes: [
    {
      nodeId: 'layer-1',
      componentName: 'App',
      depth: 0,
      rect: { x: 0, y: 0, width: 100, height: 50 },
      isOffscreen: false,
      isLibrary: false,
      isLibrarySource: 'heuristic',
      isHost: false,
      parentId: null,
      childIds: [],
      ...(slotSelector === undefined ? {} : { slotSelector }),
    },
  ],
  wrapperClusters: [],
  portalGroupIds: [],
  viewport: { width: 1280, height: 720, devicePixelRatio: 1 },
  viewportOnlyBase: true,
  truncated: false,
  snapshotDirty: false,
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
});

describe('installContentFeatures — 3D capture & dirty (FR-12·FR-14)', () => {
  it('forwards CAPTURE_3D_SNAPSHOT to MAIN over the nonce bridge', () => {
    const win = createBridgeWindow();
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime: vi.fn(),
      isTopFrame: true,
    });

    expect(
      features.handleMessage({
        type: 'CAPTURE_3D_SNAPSHOT',
        payload: { mode: 'subtree-focus', maxDepth: 40 },
      }),
    ).toBe(true);
    const posted = win.posted.find(
      (message) => (message as { type?: string }).type === 'CAPTURE_3D_SNAPSHOT',
    ) as { payload?: { mode?: string } } | undefined;
    expect(posted?.payload?.mode).toBe('subtree-focus');

    features.destroy();
  });

  it('hides preview/overlay before capture and restores afterwards, idempotently (E-16)', () => {
    const win = createBridgeWindow();
    const style = document.createElement('style');
    style.id = PREVIEW_STYLE_ID;
    style.textContent = 'rule';
    document.head.append(style);

    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime: vi.fn(),
      isTopFrame: true,
    });
    const overlay = document.getElementById(OVERLAY_HOST_ID);
    expect(overlay).not.toBeNull();
    const box = overlay?.shadowRoot?.querySelector<HTMLElement>('[data-cp-highlight]') ?? null;

    features.handleMessage({
      type: 'HIGHLIGHT_2D_NODE',
      payload: { tabId: 1, nodeId: 'layer-1', rect: { x: 4, y: 6, width: 20, height: 10 } },
    });
    expect(box?.style.display).toBe('block');

    features.handleMessage({ type: 'PREPARE_CAPTURE_HIDE', payload: { tabId: 1 } });
    expect(overlay?.style.visibility).toBe('hidden');
    expect(style.style.display).toBe('none');
    expect(box?.style.display).toBe('none');
    features.handleMessage({ type: 'PREPARE_CAPTURE_HIDE', payload: { tabId: 1 } });
    expect(overlay?.style.visibility).toBe('hidden');

    features.handleMessage({ type: 'RESTORE_AFTER_CAPTURE', payload: { tabId: 1 } });
    expect(overlay?.style.visibility).toBe('');
    expect(style.style.display).toBe('');
    // F-09 — 캡처 전에 보이던 하이라이트 박스를 복원한다.
    expect(box?.style.display).toBe('block');
    features.handleMessage({ type: 'RESTORE_AFTER_CAPTURE', payload: { tabId: 1 } });

    features.destroy();
  });

  it('runs hide → capture → restore and injects baseScreenshotDataUrl (AC-09)', async () => {
    const win = createBridgeWindow();
    let visibilityDuringCapture: string | null = null;
    const sendRuntime = vi.fn((message: unknown) => {
      const record = message as { type?: string };
      if (record.type === 'csspicker:capture-visible-tab') {
        visibilityDuringCapture =
          document.getElementById(OVERLAY_HOST_ID)?.style.visibility ?? null;
        return Promise.resolve({ kind: 'ok', dataUrl: 'data:image/png;base64,ZZZ' });
      }
      return undefined;
    });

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
      type: 'SNAPSHOT_3D_RESULT',
      payload: { snapshot: snapshot3dOf() },
    });
    await features.whenIdle();

    expect(visibilityDuringCapture).toBe('hidden');
    expect(document.getElementById(OVERLAY_HOST_ID)?.style.visibility).toBe('');
    const result = sendRuntime.mock.calls.find(
      ([message]) => (message as { type?: string }).type === 'SNAPSHOT_3D_RESULT',
    )?.[0] as { payload?: { snapshot?: Layer3DSnapshot } } | undefined;
    expect(result?.payload?.snapshot?.baseScreenshotDataUrl).toBe('data:image/png;base64,ZZZ');
    expect(result?.payload?.snapshot?.nodes).toHaveLength(1);

    features.destroy();
  });

  it('reports baseScreenshotError and no data URL when capture fails (E-16)', async () => {
    const win = createBridgeWindow();
    const sendRuntime = vi.fn((message: unknown) => {
      const record = message as { type?: string };
      if (record.type === 'csspicker:capture-visible-tab') {
        return Promise.resolve({ kind: 'error' });
      }
      return undefined;
    });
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
      type: 'SNAPSHOT_3D_RESULT',
      payload: { snapshot: snapshot3dOf() },
    });
    await features.whenIdle();

    const result = sendRuntime.mock.calls.find(
      ([message]) => (message as { type?: string }).type === 'SNAPSHOT_3D_RESULT',
    )?.[0] as
      | { payload?: { snapshot?: Layer3DSnapshot; baseScreenshotError?: string } }
      | undefined;
    expect(result?.payload?.snapshot?.baseScreenshotDataUrl).toBeUndefined();
    expect(result?.payload?.baseScreenshotError).toBe('capture-failed');

    features.destroy();
  });

  it.each([
    ['TARGET_TAB_NOT_ACTIVE', 'target-tab-not-active'],
    ['ACTIVE_TAB_PERMISSION_EXPIRED', 'permission-expired'],
  ])(
    'propagates the SW capture code %s as baseScreenshotError %s (INT-20261206-005147)',
    async (code, expected) => {
      const win = createBridgeWindow();
      const sendRuntime = vi.fn((message: unknown) => {
        const record = message as { type?: string };
        if (record.type === 'csspicker:capture-visible-tab') {
          return Promise.resolve({ kind: 'error', code });
        }
        return undefined;
      });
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
        type: 'SNAPSHOT_3D_RESULT',
        payload: { snapshot: snapshot3dOf() },
      });
      await features.whenIdle();

      const result = sendRuntime.mock.calls.find(
        ([message]) => (message as { type?: string }).type === 'SNAPSHOT_3D_RESULT',
      )?.[0] as { payload?: { baseScreenshotError?: string } } | undefined;
      expect(result?.payload?.baseScreenshotError).toBe(expected);

      features.destroy();
    },
  );

  it('classifies a code-less SW failure by its detail and forwards the detail (INT-20261209-165953 FR-01)', async () => {
    const win = createBridgeWindow();
    const detail = 'This request exceeds the MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND quota.';
    const sendRuntime = vi.fn((message: unknown) => {
      const record = message as { type?: string };
      if (record.type === RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB) {
        return Promise.resolve({ kind: 'error', detail });
      }
      return undefined;
    });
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
      type: 'SNAPSHOT_3D_RESULT',
      payload: { snapshot: snapshot3dOf() },
    });
    await features.whenIdle();

    const result = sendRuntime.mock.calls.find(
      ([message]) => (message as { type?: string }).type === 'SNAPSHOT_3D_RESULT',
    )?.[0] as
      | { payload?: { baseScreenshotError?: string; baseScreenshotErrorDetail?: string } }
      | undefined;
    expect(result?.payload?.baseScreenshotError).toBe('quota');
    expect(result?.payload?.baseScreenshotErrorDetail).toBe(detail);

    features.destroy();
  });

  it('serializes visible-tab captures at least 600ms apart (INT-20261209-165953)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const win = createBridgeWindow();
    const captureTimes: number[] = [];
    const sendRuntime = vi.fn((message: unknown) => {
      const record = message as { type?: string };
      if (record.type === RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB) {
        captureTimes.push(Date.now());
        return Promise.resolve({ kind: 'ok', dataUrl: 'data:image/png;base64,AAA' });
      }
      return undefined;
    });
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime,
      isTopFrame: true,
    });

    for (let index = 0; index < 2; index += 1) {
      win.emit({
        ns: BRIDGE_NS,
        nonce: NONCE,
        type: 'SNAPSHOT_3D_RESULT',
        payload: { snapshot: snapshot3dOf() },
      });
    }
    for (let step = 0; step < 20 && captureTimes.length < 2; step += 1) {
      await vi.advanceTimersByTimeAsync(100);
    }
    await features.whenIdle();

    expect(captureTimes).toHaveLength(2);
    expect((captureTimes[1] ?? 0) - (captureTimes[0] ?? 0)).toBeGreaterThanOrEqual(600);

    features.destroy();
  });

  it('times out a silent capture response so the next capture proceeds (INT-20261209-165953)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const win = createBridgeWindow();
    let captureCalls = 0;
    const sendRuntime = vi.fn((message: unknown) => {
      const record = message as { type?: string };
      if (record.type === RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB) {
        captureCalls += 1;
        // 첫 호출은 SW 가 응답하지 않는다.
        return captureCalls === 1
          ? new Promise<never>(() => undefined)
          : Promise.resolve({ kind: 'ok', dataUrl: 'data:image/png;base64,BBB' });
      }
      return undefined;
    });
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime,
      isTopFrame: true,
    });

    for (let index = 0; index < 2; index += 1) {
      win.emit({
        ns: BRIDGE_NS,
        nonce: NONCE,
        type: 'SNAPSHOT_3D_RESULT',
        payload: { snapshot: snapshot3dOf() },
      });
    }
    for (let step = 0; step < 80 && captureCalls < 2; step += 1) {
      await vi.advanceTimersByTimeAsync(100);
    }
    await vi.advanceTimersByTimeAsync(100);
    await features.whenIdle();

    expect(captureCalls).toBe(2);
    const results = sendRuntime.mock.calls
      .map(([message]) => message as { type?: string; payload?: Record<string, unknown> })
      .filter((message) => message.type === 'SNAPSHOT_3D_RESULT');
    expect(results).toHaveLength(2);
    expect(results[0]?.payload?.['baseScreenshotError']).toBe('capture-failed');
    const second = results[1]?.payload?.['snapshot'] as { baseScreenshotDataUrl?: string };
    expect(second.baseScreenshotDataUrl).toBe('data:image/png;base64,BBB');
    // 무응답 이후에도 오버레이는 복원된다.
    expect(document.getElementById(OVERLAY_HOST_ID)?.style.visibility).toBe('');

    features.destroy();
  });

  it('waits the capture interval before hiding the overlay (INT-20261209-165953)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const win = createBridgeWindow();
    const visibilityAtCapture: string[] = [];
    const captureTimes: number[] = [];
    const sendRuntime = vi.fn((message: unknown) => {
      const record = message as { type?: string };
      if (record.type === RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB) {
        captureTimes.push(Date.now());
        visibilityAtCapture.push(document.getElementById(OVERLAY_HOST_ID)?.style.visibility ?? '');
        return Promise.resolve({ kind: 'ok', dataUrl: 'data:image/png;base64,AAA' });
      }
      return undefined;
    });
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime,
      isTopFrame: true,
    });

    for (let index = 0; index < 2; index += 1) {
      win.emit({
        ns: BRIDGE_NS,
        nonce: NONCE,
        type: 'SNAPSHOT_3D_RESULT',
        payload: { snapshot: snapshot3dOf() },
      });
    }
    // 첫 캡처 완료 후 두 번째 캡처 전 간격 대기 동안 오버레이는 숨겨지지 않는다.
    const visibilityDuringWait: string[] = [];
    for (let step = 0; step < 20 && visibilityAtCapture.length < 2; step += 1) {
      await vi.advanceTimersByTimeAsync(100);
      // 첫 캡처 이후 600ms 간격 대기 구간 안에서만 표본을 수집한다.
      if (visibilityAtCapture.length === 1 && Date.now() < (captureTimes[0] ?? 0) + 600) {
        visibilityDuringWait.push(document.getElementById(OVERLAY_HOST_ID)?.style.visibility ?? '');
      }
    }
    await features.whenIdle();

    expect(visibilityAtCapture).toEqual(['hidden', 'hidden']);
    expect(visibilityDuringWait.length).toBeGreaterThan(0);
    expect(visibilityDuringWait.every((value) => value === '')).toBe(true);

    features.destroy();
  });

  it('clears the pending capture interval timer on destroy without capturing again (INT-20261209-165953)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const win = createBridgeWindow();
    let captureCalls = 0;
    const sendRuntime = vi.fn((message: unknown) => {
      const record = message as { type?: string };
      if (record.type === RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB) {
        captureCalls += 1;
        return Promise.resolve({ kind: 'ok', dataUrl: 'data:image/png;base64,AAA' });
      }
      return undefined;
    });
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime,
      isTopFrame: true,
    });

    for (let index = 0; index < 2; index += 1) {
      win.emit({
        ns: BRIDGE_NS,
        nonce: NONCE,
        type: 'SNAPSHOT_3D_RESULT',
        payload: { snapshot: snapshot3dOf() },
      });
    }
    for (let step = 0; step < 10 && captureCalls < 1; step += 1) {
      await vi.advanceTimersByTimeAsync(10);
    }
    await vi.advanceTimersByTimeAsync(50);
    expect(captureCalls).toBe(1);

    features.destroy();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(captureCalls).toBe(1);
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

  it('emits SNAPSHOT_DIRTY on scroll only when a tracked rect moves more than 2px (AC-09)', async () => {
    const win = createBridgeWindow();
    const target = document.createElement('div');
    target.className = 'outline';
    document.body.append(target);
    let width = 100;
    target.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        width,
        height: 50,
        right: width,
        bottom: 50,
        toJSON: () => ({}),
      }) as DOMRect;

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
      type: 'SNAPSHOT_3D_RESULT',
      payload: { snapshot: snapshot3dOf('.outline') },
    });
    await features.whenIdle();

    vi.useFakeTimers();
    const dirtyCalls = () =>
      sendRuntime.mock.calls.filter(
        ([message]) => (message as { type?: string }).type === 'SNAPSHOT_DIRTY',
      );

    // 1px 변화는 무시한다.
    width = 101;
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(500);
    expect(dirtyCalls()).toHaveLength(0);

    // 3px 초과 변화만 dirty 로 전송한다.
    width = 104;
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(500);
    const calls = dirtyCalls();
    expect(calls).toHaveLength(1);
    const dirtyMessage = calls[0]?.[0] as { payload?: { reason?: string } } | undefined;
    expect(dirtyMessage?.payload?.reason).toBe('scroll');

    features.destroy();
  });

  it('detects ±2px rect changes after a preview edit with debounce (AC-09)', async () => {
    const win = createBridgeWindow();
    const target = document.createElement('div');
    target.className = 'box';
    target.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        width: 10,
        height: 10,
        right: 10,
        bottom: 10,
        toJSON: () => ({}),
      }) as DOMRect;
    document.body.append(target);

    const sendRuntime = vi.fn((message: unknown) => {
      const record = message as { type?: string };
      if (record.type === 'csspicker:capture-visible-tab') {
        return Promise.resolve({ kind: 'error' });
      }
      return undefined;
    });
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
      type: 'SNAPSHOT_3D_RESULT',
      payload: { snapshot: snapshot3dOf('.box') },
    });
    await features.whenIdle();

    vi.useFakeTimers();
    sendRuntime.mockClear();
    target.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        width: 30,
        height: 10,
        right: 30,
        bottom: 10,
        toJSON: () => ({}),
      }) as DOMRect;
    features.handleMessage({
      type: 'PREVIEW_SET',
      payload: {
        tabId: 1,
        changeId: 'c1',
        cssRule: 'rule-c1',
        targets: { scope: 'instance' },
      },
    });
    vi.advanceTimersByTime(500);
    const dirty = sendRuntime.mock.calls.find(
      ([message]) => (message as { type?: string }).type === 'SNAPSHOT_DIRTY',
    );
    expect((dirty?.[0] as { payload?: { reason?: string } })?.payload?.reason).toBe(
      'css-edit-rect-changed',
    );

    features.destroy();
  });

  it('forwards CAPTURE_3D_SNAPSHOT with the last pick point as the subtree focus target', () => {
    const win = createBridgeWindow();
    const button = document.createElement('button');
    document.body.append(button);
    const previousElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => button;

    const requestPick = vi.fn();
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick,
      sendRuntime: vi.fn(),
      isTopFrame: true,
    });

    features.handleMessage({
      type: 'OVERLAY_PICK_MODE',
      payload: { tabId: 1, enabled: true },
    });
    document.dispatchEvent(
      asTrusted(
        new MouseEvent('click', { clientX: 12, clientY: 34, bubbles: true, cancelable: true }),
      ),
    );

    features.handleMessage({
      type: 'CAPTURE_3D_SNAPSHOT',
      payload: { mode: 'subtree-focus' },
    });
    const forwarded = win.posted.find(
      (message) => (message as { type?: string }).type === 'CAPTURE_3D_SNAPSHOT',
    ) as { payload?: { mode?: string; targetPoint?: { x: number; y: number } } } | undefined;
    expect(forwarded?.payload?.mode).toBe('subtree-focus');
    expect(forwarded?.payload?.targetPoint).toEqual({ x: 12, y: 34 });

    features.destroy();
    document.elementFromPoint = previousElementFromPoint;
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

  it('skips captureVisibleTab when cloneBundle succeeds and responds via DIRECT_CAPTURE_3D_CLONE (FR-05, FR-07)', async () => {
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

    const directPromise = features.handleDirectMessage({
      type: DIRECT_CLONE_MESSAGE_TYPE,
      payload: { mode: 'subtree-focus' },
    });
    expect(directPromise).toBeDefined();

    const cloneBundle: Layer3DCloneBundle = {
      schemaVersion: 1,
      targetOrigin: 'http://localhost:5173',
      styleTable: ['background-color:rgb(255, 255, 255)'],
      planes: [
        {
          nodeId: 'layer-1',
          width: 100,
          height: 50,
          root: {
            kind: 'element',
            tag: 'div',
            styleIdx: 0,
            children: [{ kind: 'text', text: 'Real Plane' }],
          },
        },
      ],
      byteLength: 140,
      captureMs: 7,
    };

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'SNAPSHOT_3D_RESULT',
      payload: {
        snapshot: snapshot3dOf(),
        snapshotId: 'snap-direct-1',
        cloneBundle,
        // INT-20261209-165953 FR-01 — MAIN world 가 보낸 원 오류 요약은 신뢰하지 않고 제거한다.
        baseScreenshotErrorDetail: 'forged by MAIN world',
      },
    });

    const response = await directPromise;
    expect(response?.kind).toBe('ok');
    if (response?.kind === 'ok' && 'snapshot' in response.result) {
      expect(response.result.snapshotId).toBe('snap-direct-1');
      expect(response.result.cloneBundle?.planes).toHaveLength(1);
      expect('baseScreenshotErrorDetail' in response.result).toBe(false);
    }
    // 복제 성공 시 captureVisibleTab 및 SW 중계 모두 호출하지 않는다.
    expect(sendRuntime).not.toHaveBeenCalled();

    features.destroy();
  });

  it('falls back to captureVisibleTab when cloneBundle has fallbackReason (E-07)', async () => {
    const win = createBridgeWindow();
    const sendRuntime = vi.fn((message: unknown) => {
      if ((message as { type?: string }).type === RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB) {
        return Promise.resolve({ kind: 'ok', dataUrl: 'data:image/png;base64,FALLBACK' });
      }
      return Promise.resolve(undefined);
    });
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime,
      isTopFrame: true,
    });

    features.handleMessage({
      type: 'CAPTURE_3D_SNAPSHOT',
      payload: { mode: 'subtree-focus' },
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'SNAPSHOT_3D_RESULT',
      payload: {
        snapshot: snapshot3dOf(),
        cloneBundle: {
          schemaVersion: 1,
          targetOrigin: 'http://localhost:5173',
          styleTable: [],
          planes: [],
          byteLength: 80,
          captureMs: 1,
          fallbackReason: 'react-version-below-18.2',
        },
      },
    });

    await features.whenIdle();
    expect(sendRuntime).toHaveBeenCalledWith({ type: RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB });
    const resultCall = sendRuntime.mock.calls.find(
      ([msg]) => (msg as { type?: string }).type === 'SNAPSHOT_3D_RESULT',
    );
    expect(resultCall).toBeDefined();
    const sentPayload = (
      resultCall?.[0] as { payload?: { snapshot?: Layer3DSnapshot } } | undefined
    )?.payload;
    expect(sentPayload?.snapshot?.baseScreenshotDataUrl).toBe('data:image/png;base64,FALLBACK');

    features.destroy();
  });

  it('streams >1MB direct snapshot over Port and deletes the temporary entry after transfer', async () => {
    const win = createBridgeWindow();
    const features = installContentFeatures({
      win,
      doc: document,
      nonce: NONCE,
      requestPick: vi.fn(),
      sendRuntime: vi.fn(),
      isTopFrame: true,
    });

    const directPromise = features.handleDirectMessage({
      type: DIRECT_CLONE_MESSAGE_TYPE,
      payload: { mode: 'full-page' },
    });

    // > 1MB 스타일 테이블(1000개 × ~1200자)로 Port 청킹 분기를 유도한다.
    const bigStyles = Array.from(
      { length: 1000 },
      (_, i) => `padding-top:${i}px;color:${'rgb(1,2,3)'.repeat(120)}`,
    );
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'SNAPSHOT_3D_RESULT',
      payload: {
        snapshot: snapshot3dOf(),
        snapshotId: 'snap-port-large',
        cloneBundle: {
          schemaVersion: 1,
          targetOrigin: 'http://localhost:5173',
          styleTable: bigStyles,
          planes: [
            {
              nodeId: 'layer-1',
              width: 100,
              height: 50,
              root: { kind: 'element', tag: 'div', styleIdx: 0 },
            },
          ],
          byteLength: 1_200_000,
          captureMs: 15,
        },
      },
    });

    const response = await directPromise;
    expect(response?.kind).toBe('use-port');
    if (response?.kind !== 'use-port') {
      features.destroy();
      return;
    }

    const received: unknown[] = [];
    let portDisconnected = false;
    const listeners = new Set<(message: unknown) => void>();
    const mockPort: PortLike = {
      name: DIRECT_CLONE_PORT_NAME,
      postMessage(msg) {
        received.push(msg);
      },
      disconnect() {
        portDisconnected = true;
      },
      onMessage: {
        addListener(listener) {
          listeners.add(listener);
        },
        removeListener(listener) {
          listeners.delete(listener);
        },
      },
      onDisconnect: {
        addListener() {},
        removeListener() {},
      },
    };

    expect(features.handleDirectPort(mockPort)).toBe(true);
    for (const listener of [...listeners]) {
      listener({ kind: 'fetch', requestId: response.requestId });
    }

    expect(portDisconnected).toBe(true);
    expect(received.length).toBeGreaterThan(1);
    const assembled = received.map((chunk) => (chunk as { data: string }).data).join('');
    const parsed = JSON.parse(assembled) as { snapshotId?: string };
    expect(parsed.snapshotId).toBe('snap-port-large');

    features.destroy();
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

  describe('layer3d window lifecycle port (INT-20261206-005147)', () => {
    const createPort = (name: string) => {
      const posted: unknown[] = [];
      const disconnectListeners = new Set<() => void>();
      let disconnected = false;
      const port: PortLike = {
        name,
        postMessage(message) {
          posted.push(message);
        },
        disconnect() {
          disconnected = true;
        },
        onMessage: { addListener() {}, removeListener() {} },
        onDisconnect: {
          addListener(listener) {
            disconnectListeners.add(listener);
          },
          removeListener(listener) {
            disconnectListeners.delete(listener);
          },
        },
      };
      return {
        port,
        posted,
        isDisconnected: () => disconnected,
        fireDisconnect: () => {
          for (const listener of [...disconnectListeners]) {
            listener();
          }
        },
      };
    };
    const install = (isTopFrame: boolean) =>
      installContentFeatures({
        win: createBridgeWindow(),
        doc: document,
        nonce: NONCE,
        requestPick: vi.fn(),
        sendRuntime: vi.fn(),
        isTopFrame,
      });

    it('accepts the lifecycle port in the top frame and invalidates it on destroy', () => {
      const features = install(true);
      const lifecycle = createPort('csspicker-layer3d:12');
      expect(features.handleDirectPort(lifecycle.port)).toBe(true);
      expect(lifecycle.posted).toEqual([]);

      features.destroy();
      expect(lifecycle.posted).toEqual([{ kind: PORT_TARGET_INVALIDATED }]);
      expect(lifecycle.isDisconnected()).toBe(true);
    });

    it('rejects lifecycle ports in sub frames and malformed names', () => {
      const subFrame = install(false);
      expect(subFrame.handleDirectPort(createPort('csspicker-layer3d:12').port)).toBe(false);
      subFrame.destroy();

      const top = install(true);
      expect(top.handleDirectPort(createPort('csspicker-layer3d:abc').port)).toBe(false);
      expect(top.handleDirectPort(createPort('csspicker-layer3d:0').port)).toBe(false);
      top.destroy();
    });

    it('forgets ports disconnected by the window before destroy', () => {
      const features = install(true);
      const lifecycle = createPort('csspicker-layer3d:12');
      features.handleDirectPort(lifecycle.port);
      lifecycle.fireDisconnect();
      features.destroy();
      expect(lifecycle.posted).toEqual([]);
    });

    it('still accepts the clone port', () => {
      const features = install(true);
      expect(features.handleDirectPort(createPort(DIRECT_CLONE_PORT_NAME).port)).toBe(true);
      features.destroy();
    });
  });

  describe('node props direct request (INT-20261210-003123)', () => {
    const nodePropsPayload = {
      type: 'node-props-request' as const,
      snapshotId: 'snap-1',
      nodeId: 'layer-1',
      include: 'props+style' as const,
    };

    const install = (isTopFrame: boolean, win: BridgeWindowDouble) =>
      installContentFeatures({
        win,
        doc: document,
        nonce: NONCE,
        requestPick: vi.fn(),
        sendRuntime: vi.fn(),
        isTopFrame,
      });

    it('relays the request to MAIN world and resolves the node-props result', async () => {
      const win = createBridgeWindow();
      const features = install(true, win);

      const pending = features.handleDirectMessage({
        type: DIRECT_NODE_PROPS_MESSAGE_TYPE,
        requestId: 'np-1',
        payload: nodePropsPayload,
      });
      expect(pending).toBeDefined();

      const forwarded = win.posted.find(
        (message) => (message as { type?: string }).type === 'NODE_PROPS_REQUEST',
      ) as { payload?: { requestId?: string; snapshotId?: string } } | undefined;
      expect(forwarded?.payload?.requestId).toBe('np-1');
      expect(forwarded?.payload?.snapshotId).toBe('snap-1');

      win.emit({
        ns: BRIDGE_NS,
        nonce: NONCE,
        type: 'NODE_PROPS_RESULT',
        payload: {
          requestId: 'np-1',
          result: {
            type: 'node-props-result',
            snapshotId: 'snap-1',
            nodeId: 'layer-1',
            props: [{ name: 'label', kind: 'string', preview: 'Save', truncated: false }],
            computedStyle: { display: 'flex' },
            truncated: false,
          },
        },
      });

      const response = await pending;
      expect(response?.kind).toBe('ok');
      if (response?.kind === 'ok' && 'props' in response.result) {
        expect(response.result.props?.[0]?.preview).toBe('Save');
        expect(response.result.computedStyle).toEqual({ display: 'flex' });
      }
      features.destroy();
    });

    it('relays MAIN world error responses as error results', async () => {
      const win = createBridgeWindow();
      const features = install(true, win);

      const pending = features.handleDirectMessage({
        type: DIRECT_NODE_PROPS_MESSAGE_TYPE,
        requestId: 'np-2',
        payload: nodePropsPayload,
      });
      win.emit({
        ns: BRIDGE_NS,
        nonce: NONCE,
        type: 'NODE_PROPS_RESULT',
        payload: { requestId: 'np-2', error: 'stale-snapshot' },
      });

      expect(await pending).toEqual({ kind: 'error', reason: 'stale-snapshot' });
      features.destroy();
    });

    it('times out after 3s and errors on non-top frames or invalid payloads', async () => {
      vi.useFakeTimers();
      const win = createBridgeWindow();
      const features = install(true, win);

      const pending = features.handleDirectMessage({
        type: DIRECT_NODE_PROPS_MESSAGE_TYPE,
        requestId: 'np-3',
        payload: nodePropsPayload,
      });
      vi.advanceTimersByTime(NODE_PROPS_TIMEOUT_MS);
      expect(await pending).toEqual({ kind: 'error', reason: 'timeout' });
      features.destroy();

      const subFrame = install(false, createBridgeWindow());
      expect(
        await subFrame.handleDirectMessage({
          type: DIRECT_NODE_PROPS_MESSAGE_TYPE,
          requestId: 'np-4',
          payload: nodePropsPayload,
        }),
      ).toEqual({ kind: 'error', reason: 'not-top-frame' });
      subFrame.destroy();

      const invalid = install(true, createBridgeWindow());
      expect(
        await invalid.handleDirectMessage({
          type: DIRECT_NODE_PROPS_MESSAGE_TYPE,
          requestId: 'np-5',
          payload: { ...nodePropsPayload, include: 'unknown' },
        }),
      ).toEqual({ kind: 'error', reason: 'invalid-request' });
      invalid.destroy();
    });
  });
});
