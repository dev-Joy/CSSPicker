import { describe, expect, it } from 'vitest';
import {
  parseCapture3DSnapshot,
  parseEditContextBridgeRequest,
  parseEditContextRequest,
  parseEditContextResult,
  parseHighlight2DNode,
  parseOverlayPickMode,
  parsePickState,
  parsePreviewClear,
  parsePreviewSet,
  parsePreviewSetResult,
  parseSetHoverPin,
  parseSetHoverPinResult,
  parseSnapshot3DResult,
  parseTabNavigated,
  parseToggleOverlayMode,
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
    expect(parseEditContextRequest({ pickId: 'p1', layerIndex: -1 }).ok).toBe(false);
    expect(parseEditContextRequest({ pickId: 'p1', layerIndex: 1.5 }).ok).toBe(false);
    const withPoint = parseEditContextRequest({ pickId: '3d-1', point: { x: 4, y: 6 } });
    expect(withPoint.ok ? withPoint.value.point : null).toEqual({ x: 4, y: 6 });
    expect(parseEditContextRequest({ pickId: '3d-1', point: { x: '4', y: 6 } }).ok).toBe(false);
    const bridge = parseEditContextBridgeRequest({
      pickId: 'p1',
      point: { x: 1, y: 2 },
      layerIndex: 3,
    });
    expect(bridge.ok ? bridge.value.layerIndex : null).toBe(3);
    expect(
      parseEditContextBridgeRequest({ pickId: 'p1', point: { x: 1, y: 2 }, layerIndex: '3' }).ok,
    ).toBe(false);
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
    expect(parseSnapshot3DResult({ snapshot: { mode: 'full-page' } }).ok).toBe(false);
    expect(
      parseToggleOverlayMode({
        tabId: 1,
        open: true,
        syncedState: {
          containerMode: 'sidepanel',
          cameraPreset: 'isometric-45',
          selectedNodeId: null,
          explodeGap: 20,
          depthRange: [0, 10],
          wrapperFilter: 'collapsed',
          autoRecaptureOnEdit: true,
          showOffscreenNodes: false,
        },
        snapshot: {},
      }).ok,
    ).toBe(false);
  });
});
