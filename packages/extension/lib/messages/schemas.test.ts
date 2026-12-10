import { describe, expect, it } from 'vitest';
import { DEFAULT_3D_VIEW_STATE } from '../layer-3d/view-state';
import {
  MAX_CATALOG_COMPUTED_KEYS,
  parseCapture3DSnapshot,
  parseDetached3DWindowStatus,
  parseDetached3DWindowTarget,
  parseEditContextBridgeRequest,
  parseEditContextErrorResult,
  parseEditContextRequest,
  parseEditContextResult,
  parseHighlight2DNode,
  parseLayer3DWindowSelected,
  parseLayerStackRequest,
  parseLayerStackResult,
  parseNodePropsRequest,
  parseNodePropsResult,
  parseOpenDetached3DWindow,
  parseOverlayPickMode,
  parsePickState,
  parsePreviewClear,
  parsePreviewEmulationResult,
  parsePreviewSet,
  parsePreviewSetResult,
  parseSetHoverPin,
  parseSetHoverPinResult,
  parseSetPreviewEmulation,
  parseSnapshot3DResult,
  parseTabNavigated,
} from './schemas';

const validEditContext = {
  pickId: 'p1',
  viewportWidth: 1280,
  colorScheme: 'dark',
  rootFontSizePx: 16,
  cssVariables: [{ name: '--primary', value: '#3b82f6', scope: 'root' }],
  instanceCount: 20,
  instanceCountTruncated: false,
  authored: [
    { property: 'color', before: 'rgb(59, 130, 246)', beforeComputed: 'rgb(59, 130, 246)' },
    {
      property: 'background',
      before: 'var(--primary)',
      beforeComputed: 'rgb(59, 130, 246)',
      matchedToken: 'var(--primary)',
      resolvedTokenValue: '#3b82f6',
    },
  ],
  portalBoundaryIndexes: [2],
  targetKeySet: ['i-abc', 'c-def'],
};

describe('feature payload guards', () => {
  it('accepts a well-formed edit context result', () => {
    const parsed = parseEditContextResult(validEditContext);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.colorScheme).toBe('dark');
      expect(parsed.value.instanceCount).toBe(20);
    }
  });

  it('rejects invalid edit context payloads', () => {
    expect(parseEditContextResult({ ...validEditContext, colorScheme: 'system' }).ok).toBe(false);
    expect(parseEditContextResult({ ...validEditContext, viewportWidth: 0 }).ok).toBe(false);
    expect(parseEditContextResult({ ...validEditContext, instanceCount: '20' }).ok).toBe(false);
    expect(parseEditContextResult({ ...validEditContext, authored: [{ property: 'x' }] }).ok).toBe(
      false,
    );
    expect(parseEditContextResult(null).ok).toBe(false);
  });

  it('accepts null instanceCount (unresolved source key)', () => {
    expect(parseEditContextResult({ ...validEditContext, instanceCount: null }).ok).toBe(true);
  });

  it('validates the optional catalogComputed map (INT-20261209-152451)', () => {
    const withCatalog = parseEditContextResult({
      ...validEditContext,
      catalogComputed: { width: '430px', 'box-shadow': 'none' },
    });
    expect(withCatalog.ok).toBe(true);
    expect(withCatalog.ok ? withCatalog.value.catalogComputed : null).toEqual({
      width: '430px',
      'box-shadow': 'none',
    });
    // 미포함(undefined)은 허용, 빈 객체도 허용.
    expect(parseEditContextResult(validEditContext).ok).toBe(true);
    const withoutField = parseEditContextResult(validEditContext);
    expect(withoutField.ok ? withoutField.value.catalogComputed : null).toBeUndefined();
    expect(parseEditContextResult({ ...validEditContext, catalogComputed: {} }).ok).toBe(true);
    // 정의 시 record + 모든 값 string + 키 수 ≤16.
    expect(
      parseEditContextResult({ ...validEditContext, catalogComputed: { width: 430 } }).ok,
    ).toBe(false);
    expect(parseEditContextResult({ ...validEditContext, catalogComputed: null }).ok).toBe(false);
    expect(
      parseEditContextResult({ ...validEditContext, catalogComputed: 'width: 430px' }).ok,
    ).toBe(false);
    const tooManyKeys = Object.fromEntries(
      Array.from({ length: MAX_CATALOG_COMPUTED_KEYS + 1 }, (_, index) => [`p${index}`, '1px']),
    );
    expect(parseEditContextResult({ ...validEditContext, catalogComputed: tooManyKeys }).ok).toBe(
      false,
    );
  });

  it('requires rootFontSizePx and accepts an optional reactTarget (E-12·FR-03)', () => {
    expect(parseEditContextResult({ ...validEditContext, rootFontSizePx: undefined }).ok).toBe(
      false,
    );
    expect(parseEditContextResult({ ...validEditContext, rootFontSizePx: 0 }).ok).toBe(false);
    const reactTarget = {
      fiberKey: 'unknown',
      location: { file: '/repo/src/App.tsx', line: 1, column: 1, source: 'debugSource' },
      componentChain: [{ name: 'App', isUserCode: true }],
      slotSelector: '',
      scope: 'instance',
    };
    const withTarget = parseEditContextResult({ ...validEditContext, reactTarget });
    expect(withTarget.ok).toBe(true);
    expect(withTarget.ok ? withTarget.value.reactTarget?.componentChain[0]?.name : null).toBe(
      'App',
    );
    expect(parseEditContextResult({ ...validEditContext, reactTarget: { scope: 'x' } }).ok).toBe(
      false,
    );
  });

  it('validates the optional layerIndex on edit-context requests (FR-03)', () => {
    expect(parseEditContextRequest({ pickId: 'p1' }).ok).toBe(true);
    const withLayer = parseEditContextRequest({ pickId: 'p1', layerIndex: 2 });
    expect(withLayer.ok ? withLayer.value.layerIndex : null).toBe(2);
    expect(parseEditContextRequest({ pickId: 'p1', layerIndex: 63 }).ok).toBe(true);
    expect(parseEditContextRequest({ pickId: 'p1', layerIndex: 64 }).ok).toBe(false);
    expect(parseEditContextRequest({ pickId: 'p1', layerIndex: -1 }).ok).toBe(false);
    expect(parseEditContextRequest({ pickId: 'p1', layerIndex: 1.5 }).ok).toBe(false);
    const withPoint = parseEditContextRequest({ pickId: '3d-1', point: { x: 4, y: 6 } });
    expect(withPoint.ok ? withPoint.value.point : null).toEqual({ x: 4, y: 6 });
    expect(parseEditContextRequest({ pickId: '3d-1', point: { x: '4', y: 6 } }).ok).toBe(false);
    const bridge = parseEditContextBridgeRequest({
      pickId: 'p1',
      point: { x: 1, y: 2 },
      layerIndex: 3,
      fromLayerSelection: true,
    });
    expect(bridge.ok ? bridge.value.layerIndex : null).toBe(3);
    expect(bridge.ok ? bridge.value.fromLayerSelection : null).toBe(true);
    expect(
      parseEditContextBridgeRequest({
        pickId: 'p1',
        point: { x: 1, y: 2 },
        fromLayerSelection: 'yes',
      }).ok,
    ).toBe(false);
    expect(
      parseEditContextBridgeRequest({ pickId: 'p1', point: { x: 1, y: 2 }, layerIndex: 64 }).ok,
    ).toBe(false);
    expect(
      parseEditContextBridgeRequest({ pickId: 'p1', point: { x: 1, y: 2 }, layerIndex: '3' }).ok,
    ).toBe(false);
  });

  it('validates optional rect, viewportHeight and PICK_EXPIRED error results (AC-4·AC-7)', () => {
    const withRect = parseEditContextResult({
      ...validEditContext,
      viewportHeight: 800,
      rect: { x: 10, y: 20, width: 100, height: 50 },
    });
    expect(withRect.ok).toBe(true);
    expect(withRect.ok ? withRect.value.rect : null).toEqual({
      x: 10,
      y: 20,
      width: 100,
      height: 50,
    });
    expect(withRect.ok ? withRect.value.viewportHeight : null).toBe(800);

    expect(parseEditContextResult({ ...validEditContext, rect: { x: 10, y: 20 } }).ok).toBe(false);
    expect(
      parseEditContextResult({
        ...validEditContext,
        rect: { x: '10', y: 20, width: 100, height: 50 },
      }).ok,
    ).toBe(false);
    expect(parseEditContextResult({ ...validEditContext, viewportHeight: 0 }).ok).toBe(false);
    expect(parseEditContextResult({ ...validEditContext, viewportHeight: 12.5 }).ok).toBe(false);

    expect(parseEditContextErrorResult({ pickId: 'p1', ok: false, error: 'PICK_EXPIRED' })).toEqual(
      {
        ok: true,
        value: { pickId: 'p1', ok: false, error: 'PICK_EXPIRED' },
      },
    );
    expect(parseEditContextErrorResult({ pickId: 'p1', ok: false, error: 'OTHER' }).ok).toBe(false);
    expect(parseEditContextErrorResult({ pickId: '', ok: false, error: 'PICK_EXPIRED' }).ok).toBe(
      false,
    );
  });

  it('validates overlay pick mode', () => {
    expect(parseOverlayPickMode({ tabId: 1, enabled: true }).ok).toBe(true);
    expect(parseOverlayPickMode({ tabId: 1, enabled: 'yes' }).ok).toBe(false);
    expect(parseOverlayPickMode({ tabId: '1', enabled: true }).ok).toBe(false);
  });

  it('validates pick state messages (NEW-07)', () => {
    expect(parsePickState({ enabled: false })).toEqual({ ok: true, value: { enabled: false } });
    expect(parsePickState({ tabId: 9, enabled: true })).toEqual({
      ok: true,
      value: { tabId: 9, enabled: true },
    });
    expect(parsePickState({ enabled: 'no' }).ok).toBe(false);
    expect(parsePickState({ tabId: '9', enabled: false }).ok).toBe(false);
  });

  it('validates preview clear and tab navigated messages', () => {
    expect(parsePreviewClear({ tabId: 9 })).toEqual({ ok: true, value: { tabId: 9 } });
    expect(parsePreviewClear({ tabId: '9' }).ok).toBe(false);
    expect(parseTabNavigated({ tabId: 9 })).toEqual({ ok: true, value: { tabId: 9 } });
    expect(parseTabNavigated({}).ok).toBe(false);
  });

  it('validates preview payloads', () => {
    expect(
      parsePreviewSet({
        tabId: 1,
        changeId: 'c1',
        cssRule: '[data-cp-preview~="c1"]{color:red !important;}',
        targets: {
          scope: 'slot',
          slotSelector: ':scope > .outline',
          mountTokens: ['i-abc', 'c-def'],
        },
      }).ok,
    ).toBe(true);
    expect(
      parsePreviewSet({
        tabId: 1,
        changeId: 'c1',
        cssRule: 'rule',
        targets: { scope: 'instance', mountTokens: ['i-abc', 1] },
      }).ok,
    ).toBe(false);
    expect(
      parsePreviewSet({ tabId: 1, changeId: 'c1', cssRule: '', targets: { scope: 'x' } }).ok,
    ).toBe(false);
    const detached = parsePreviewSetResult({
      tabId: 1,
      changeId: 'c1',
      marked: 0,
      detached: true,
    });
    expect(detached.ok).toBe(true);
    expect(detached.ok ? detached.value.detached : null).toBe(true);
    expect(parsePreviewSetResult({ changeId: 'c1', marked: 1, detached: false }).ok).toBe(true);
    expect(parsePreviewSetResult({ changeId: 'c1', marked: -1, detached: true }).ok).toBe(false);
    expect(parsePreviewSetResult({ changeId: 'c1', marked: 1 }).ok).toBe(false);
  });

  it('validates hover pin and 3D payloads', () => {
    expect(parseSetHoverPin({ tabId: 1, enabled: true, mode: 'chrome-debugger' }).ok).toBe(true);
    expect(
      parseSetHoverPin({
        tabId: 1,
        enabled: true,
        mode: 'chrome-debugger',
        mountTokens: ['i-a'],
      }).ok,
    ).toBe(true);
    expect(
      parseSetHoverPin({ tabId: 1, enabled: true, mode: 'chrome-debugger', mountTokens: [1] }).ok,
    ).toBe(false);
    expect(parseSetHoverPin({ tabId: 1, enabled: true, mode: 'permissions' }).ok).toBe(false);
    expect(
      parseSetHoverPinResult({ appliedMode: 'stylesheet-clone', fallbackReason: 'cdp-conflict' })
        .ok,
    ).toBe(true);
    expect(
      parseSetHoverPinResult({ appliedMode: 'stylesheet-clone', fallbackReason: 'x' }).ok,
    ).toBe(false);
    const blocked = parseSetHoverPinResult({ appliedMode: 'stylesheet-clone', blockedCount: 2 });
    expect(blocked.ok ? blocked.value.blockedCount : null).toBe(2);
    expect(parseSetHoverPinResult({ appliedMode: 'stylesheet-clone', blockedCount: -1 }).ok).toBe(
      false,
    );
    expect(parseCapture3DSnapshot({ mode: 'subtree-focus', maxNodes: 250 }).ok).toBe(true);
    expect(parseCapture3DSnapshot({ mode: 'full-page', targetPoint: { x: 1 } }).ok).toBe(false);
    expect(parseHighlight2DNode({ tabId: 1, nodeId: null }).ok).toBe(true);
    expect(
      parseHighlight2DNode({ tabId: 1, nodeId: 'n1', rect: { x: 0, y: 0, width: 10, height: 10 } })
        .ok,
    ).toBe(true);
    expect(parseHighlight2DNode({ tabId: 1, nodeId: 'n1', rect: { x: 0 } }).ok).toBe(false);
  });

  it('validates preview emulation payloads and results (INT-20261210-222227)', () => {
    for (const colorScheme of [null, 'light', 'dark'] as const) {
      for (const viewport of ['desktop', 'mobile-390'] as const) {
        const parsed = parseSetPreviewEmulation({ tabId: 1, colorScheme, viewport });
        expect(parsed.ok).toBe(true);
        expect(parsed.ok ? parsed.value : null).toEqual({ tabId: 1, colorScheme, viewport });
        expect(parsePreviewEmulationResult({ tabId: 1, colorScheme, viewport }).ok).toBe(true);
      }
    }
    expect(
      parseSetPreviewEmulation({ tabId: 1, colorScheme: null, viewport: 'mobile-400' }).ok,
    ).toBe(false);
    expect(
      parsePreviewEmulationResult({
        tabId: 1,
        colorScheme: 'dark',
        viewport: 'desktop',
        error: 'boom',
      }).ok,
    ).toBe(false);
    expect(
      parseSetPreviewEmulation({ tabId: 1.5, colorScheme: 'dark', viewport: 'desktop' }).ok,
    ).toBe(false);
    const withError = parsePreviewEmulationResult({
      tabId: 1,
      colorScheme: null,
      viewport: 'desktop',
      error: 'cdp-conflict',
    });
    expect(withError.ok ? withError.value.error : null).toBe('cdp-conflict');
    const withoutError = parsePreviewEmulationResult({
      tabId: 1,
      colorScheme: 'light',
      viewport: 'mobile-390',
    });
    expect(withoutError.ok ? withoutError.value : null).toEqual({
      tabId: 1,
      colorScheme: 'light',
      viewport: 'mobile-390',
    });
  });

  it('rejects snapshot payloads that do not match the shared schema', () => {
    const snapshot = {
      mode: 'full-page',
      nodes: [],
      wrapperClusters: [],
      portalGroupIds: [],
      viewport: { width: 1, height: 1, devicePixelRatio: 1 },
      viewportOnlyBase: true,
      truncated: false,
      snapshotDirty: false,
    };
    const captureError = parseSnapshot3DResult({ snapshot, baseScreenshotError: 'quota' });
    expect(captureError.ok).toBe(true);
    expect(captureError.ok ? captureError.value.baseScreenshotError : null).toBe('quota');
    expect(parseSnapshot3DResult({ snapshot, baseScreenshotError: 'boom' }).ok).toBe(false);
    for (const code of ['target-tab-not-active', 'permission-expired'] as const) {
      const parsed = parseSnapshot3DResult({ snapshot, baseScreenshotError: code });
      expect(parsed.ok ? parsed.value.baseScreenshotError : null).toBe(code);
    }
    expect(parseSnapshot3DResult({ snapshot: { mode: 'full-page' } }).ok).toBe(false);
  });

  it('accepts baseScreenshotErrorDetail only as a 1..160 char string (INT-20261209-165953 FR-01)', () => {
    const snapshot = {
      mode: 'full-page',
      nodes: [],
      wrapperClusters: [],
      portalGroupIds: [],
      viewport: { width: 1, height: 1, devicePixelRatio: 1 },
      viewportOnlyBase: true,
      truncated: false,
      snapshotDirty: false,
    };
    const detail = "Either the '<all_urls>' or 'activeTab' permission is required.";
    const accepted = parseSnapshot3DResult({
      snapshot,
      baseScreenshotError: 'capture-failed',
      baseScreenshotErrorDetail: detail,
    });
    expect(accepted.ok ? accepted.value.baseScreenshotErrorDetail : null).toBe(detail);

    const tooLong = parseSnapshot3DResult({ snapshot, baseScreenshotErrorDetail: 'x'.repeat(161) });
    expect(tooLong.ok).toBe(true);
    expect(tooLong.ok ? 'baseScreenshotErrorDetail' in tooLong.value : true).toBe(false);

    for (const invalid of [42, null, '', { message: 'boom' }]) {
      const parsed = parseSnapshot3DResult({ snapshot, baseScreenshotErrorDetail: invalid });
      expect(parsed.ok).toBe(true);
      expect(parsed.ok ? 'baseScreenshotErrorDetail' in parsed.value : true).toBe(false);
    }
  });

  it('validates and truncates LAYER_STACK_REQUEST/RESULT payloads (AC-8)', () => {
    expect(parseLayerStackRequest({ requestId: 'req-1', x: 10, y: 20 })).toEqual({
      ok: true,
      value: { requestId: 'req-1', x: 10, y: 20 },
    });
    expect(parseLayerStackRequest({ requestId: '', x: 10, y: 20 }).ok).toBe(false);
    expect(parseLayerStackRequest({ requestId: 'req-1', x: Number.NaN, y: 20 }).ok).toBe(false);

    // 65개 이상 항목은 앞에서 64개로 절단된다.
    const oversizedItems = Array.from({ length: 70 }, (_, index) => ({
      index,
      componentName: `Comp${index}`,
    }));
    const truncated = parseLayerStackResult({ requestId: 'req-1', items: oversizedItems });
    expect(truncated.ok).toBe(true);
    if (truncated.ok) {
      expect(truncated.value.items).toHaveLength(64);
      expect(truncated.value.items[0]).toEqual({ index: 0, componentName: 'Comp0' });
      expect(truncated.value.items[63]).toEqual({ index: 63, componentName: 'Comp63' });
    }

    // 129자 이상 componentName은 128자로 절단되고, 잘못된 index/비문자열은 필터링된다.
    const longName = 'A'.repeat(150);
    const filtered = parseLayerStackResult({
      requestId: 'req-2',
      items: [
        { index: 0, componentName: longName },
        { index: 1, componentName: '' },
        { index: 2, componentName: 12345 },
        { index: -1, componentName: 'Neg' },
        { index: 64, componentName: 'OutOfBounds' },
        { index: 1.5, componentName: 'Float' },
        null,
      ],
    });
    expect(filtered.ok).toBe(true);
    if (filtered.ok) {
      expect(filtered.value.items).toEqual([
        { index: 0, componentName: 'A'.repeat(128) },
        { index: 1 },
        { index: 2 },
      ]);
    }
    expect(parseLayerStackResult({ requestId: '', items: [] }).ok).toBe(false);
    expect(parseLayerStackResult({ requestId: 'req-3', items: 'bad' }).ok).toBe(false);
  });

  it('validates node-props request/result payloads (INT-20261210-003123)', () => {
    expect(
      parseNodePropsRequest({
        type: 'node-props-request',
        snapshotId: 'snap-1',
        nodeId: 'layer-1',
        include: 'props+style',
      }),
    ).toEqual({
      type: 'node-props-request',
      snapshotId: 'snap-1',
      nodeId: 'layer-1',
      include: 'props+style',
    });
    expect(
      parseNodePropsRequest({
        type: 'node-props-request',
        snapshotId: 'snap-1',
        nodeId: 'layer-1',
        include: 'style+props',
      }),
    ).toBeNull();
    expect(
      parseNodePropsRequest({
        type: 'node-props-request',
        snapshotId: '',
        nodeId: 'layer-1',
        include: 'props',
      }),
    ).toBeNull();
    expect(
      parseNodePropsRequest({
        type: 'node-props-result',
        snapshotId: 'snap-1',
        nodeId: 'layer-1',
        include: 'props',
      }),
    ).toBeNull();

    expect(
      parseNodePropsResult({
        type: 'node-props-result',
        snapshotId: 'snap-1',
        nodeId: 'layer-1',
        props: [{ name: 'label', kind: 'string', preview: 'Save', truncated: false }],
        computedStyle: { display: 'flex' },
        truncated: false,
      }),
    ).toEqual({
      type: 'node-props-result',
      snapshotId: 'snap-1',
      nodeId: 'layer-1',
      props: [{ name: 'label', kind: 'string', preview: 'Save', truncated: false }],
      computedStyle: { display: 'flex' },
      truncated: false,
    });
    expect(
      parseNodePropsResult({
        type: 'node-props-result',
        snapshotId: 'snap-1',
        nodeId: 'layer-1',
        props: [{ name: 'a', kind: 'promise', preview: 'x', truncated: false }],
        truncated: false,
      }),
    ).toBeNull();
    expect(
      parseNodePropsResult({
        type: 'node-props-result',
        snapshotId: 'snap-1',
        nodeId: 'layer-1',
        computedStyle: { display: 1 },
        truncated: false,
      }),
    ).toBeNull();
    expect(
      parseNodePropsResult({
        type: 'node-props-result',
        snapshotId: 'snap-1',
        nodeId: 'layer-1',
        truncated: 'no',
      }),
    ).toBeNull();
  });

  describe('detached 3D window messages (INT-20261206-005147)', () => {
    it('parses OPEN with a positive tabId, optional workArea and view state', () => {
      const viewState = { ...DEFAULT_3D_VIEW_STATE, containerMode: 'window' };
      expect(
        parseOpenDetached3DWindow({
          tabId: 7,
          workArea: { left: -1280, top: 0, width: 1280, height: 800 },
          initialViewState: viewState,
        }),
      ).toEqual({
        ok: true,
        value: {
          tabId: 7,
          workArea: { left: -1280, top: 0, width: 1280, height: 800 },
          initialViewState: viewState,
        },
      });
      expect(parseOpenDetached3DWindow({ tabId: 7, workArea: { left: 'x' } })).toEqual({
        ok: true,
        value: { tabId: 7 },
      });
      expect(parseOpenDetached3DWindow({ tabId: 0 }).ok).toBe(false);
      expect(parseOpenDetached3DWindow({ tabId: 1.5 }).ok).toBe(false);
      expect(
        parseOpenDetached3DWindow({ tabId: 7, initialViewState: { containerMode: 'popup' } }).ok,
      ).toBe(false);
    });

    it('parses target, status and window selection payloads', () => {
      expect(parseDetached3DWindowTarget({ tabId: 3 })).toEqual({ ok: true, value: { tabId: 3 } });
      expect(parseDetached3DWindowTarget({ tabId: -3 }).ok).toBe(false);

      expect(
        parseDetached3DWindowStatus({ tabId: 3, status: 'target-closed', popupWindowId: 9 }),
      ).toEqual({ ok: true, value: { tabId: 3, status: 'target-closed', popupWindowId: 9 } });
      expect(parseDetached3DWindowStatus({ tabId: 3, status: 'gone' }).ok).toBe(false);

      expect(parseLayer3DWindowSelected({ tabId: 3, nodeId: 'n1', edit: true })).toEqual({
        ok: true,
        value: { tabId: 3, nodeId: 'n1', edit: true },
      });
      expect(parseLayer3DWindowSelected({ tabId: 3, nodeId: 'n1' })).toEqual({
        ok: true,
        value: { tabId: 3, nodeId: 'n1' },
      });
      expect(parseLayer3DWindowSelected({ tabId: 3, nodeId: '' }).ok).toBe(false);
      expect(parseLayer3DWindowSelected({ tabId: 3, nodeId: 'n1', edit: 'yes' }).ok).toBe(false);

      const snapshot = {
        mode: 'full-page',
        nodes: [],
        wrapperClusters: [],
        portalGroupIds: [],
        viewport: { width: 1, height: 1, devicePixelRatio: 1 },
        baseScreenshotDataUrl: 'data:image/png;base64,AAAA',
        viewportOnlyBase: true,
        truncated: false,
        snapshotDirty: false,
      };
      const withSnapshot = parseLayer3DWindowSelected({
        tabId: 3,
        nodeId: 'n1',
        edit: true,
        snapshotId: 'snap-1',
        snapshot,
      });
      expect(withSnapshot.ok).toBe(true);
      if (withSnapshot.ok) {
        expect(withSnapshot.value.snapshotId).toBe('snap-1');
        expect(withSnapshot.value.snapshot?.mode).toBe('full-page');
        expect(withSnapshot.value.snapshot).not.toHaveProperty('baseScreenshotDataUrl');
      }
      expect(
        parseLayer3DWindowSelected({ tabId: 3, nodeId: 'n1', snapshot: { mode: 'x' } }).ok,
      ).toBe(false);
    });
  });
});
