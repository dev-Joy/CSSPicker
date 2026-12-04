import { describe, expect, it } from 'vitest';
import {
  parseCapture3DSnapshot,
  parseEditContextResult,
  parseHighlight2DNode,
  parseOverlayPickMode,
  parsePreviewSet,
  parseSetHoverPin,
  parseSetHoverPinResult,
  parseSnapshot3DResult,
  parseToggleOverlayMode,
} from './schemas';

const validEditContext = {
  pickId: 'p1',
  viewportWidth: 1280,
  colorScheme: 'dark',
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

  it('validates overlay pick mode', () => {
    expect(parseOverlayPickMode({ tabId: 1, enabled: true }).ok).toBe(true);
    expect(parseOverlayPickMode({ tabId: 1, enabled: 'yes' }).ok).toBe(false);
    expect(parseOverlayPickMode({ tabId: '1', enabled: true }).ok).toBe(false);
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
