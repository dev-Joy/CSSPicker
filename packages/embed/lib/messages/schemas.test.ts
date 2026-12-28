import { describe, expect, it } from 'vitest';
import {
  parseAgentPreviewClear,
  parseAgentPreviewResult,
  parseAgentPreviewSet,
  parseDomMoveClearHistory,
  parseDomMoveCommitted,
  parseEditContextBridgeRequest,
  parseEditContextErrorResult,
  parseEditContextRequest,
  parseEditContextResult,
  parseHighlight2DNode,
  parseInlineStylePreviewClear,
  parseInlineStylePreviewResult,
  parseInlineStylePreviewSet,
  parseStylePreviewContextRequest,
  parseStylePreviewContextResult,
  parseLayerStackRequest,
  parseLayerStackResult,
  parseOverlayPickMode,
  parsePickState,
  parsePreviewClear,
  parsePreviewSet,
  parsePreviewSetResult,
  parseSetHoverPin,
  parseSetHoverPinResult,
  parseSetPreviewEmulation,
  parseStyleReferenceResult,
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

  it('keeps valid styleProps and drops only invalid styleProps (INT-20261211-140650 AC-6)', () => {
    const styleProps = { componentName: 'Button', variant: 'outlined', sx: { p: 2 } };
    const valid = parseEditContextResult({ ...validEditContext, styleProps });
    expect(valid.ok && valid.value.styleProps).toEqual(styleProps);

    const absent = parseEditContextResult(validEditContext);
    expect(absent.ok && 'styleProps' in absent.value).toBe(false);

    const circular: Record<string, unknown> = { p: 2 };
    circular['self'] = circular;
    let deepSx: unknown = 1;
    for (let level = 0; level < 10_000; level += 1) deepSx = { k: deepSx };
    for (const invalid of [
      { componentName: 'Button', sx: { a: 'x'.repeat(4_096) } },
      { componentName: 'Button', variant: 1 },
      { componentName: 'Button', sx: circular },
      { componentName: 'Button', sx: deepSx },
      'not-an-object',
    ]) {
      expect(() =>
        parseEditContextResult({ ...validEditContext, styleProps: invalid }),
      ).not.toThrow();
      const parsed = parseEditContextResult({ ...validEditContext, styleProps: invalid });
      expect(parsed.ok).toBe(true);
      expect(parsed.ok && 'styleProps' in parsed.value).toBe(false);
      expect(parsed.ok && parsed.value.pickId).toBe(validEditContext.pickId);
    }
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
    expect(parseEditContextRequest({ pickId: 'p1', layerIndex: 63 }).ok).toBe(true);
    expect(parseEditContextRequest({ pickId: 'p1', layerIndex: 64 }).ok).toBe(false);
    expect(parseEditContextRequest({ pickId: 'p1', layerIndex: -1 }).ok).toBe(false);
    expect(parseEditContextRequest({ pickId: 'p1', layerIndex: 1.5 }).ok).toBe(false);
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

  it('keeps the reference request of overlay pick mode (INT-20261225-011037)', () => {
    const value = {
      tabId: 1,
      enabled: true,
      purpose: 'reference',
      changeId: 'c1',
      targets: { scope: 'instance', mountTokens: ['i-1'] },
    };
    expect(parseOverlayPickMode(value)).toEqual({ ok: true, value });
    expect(parseOverlayPickMode({ ...value, purpose: 'select' })).toEqual({
      ok: true,
      value: { tabId: 1, enabled: true },
    });
    expect(parseOverlayPickMode({ ...value, targets: undefined }).ok).toBe(false);
    const edited = { ...value, edited: ['color'] };
    expect(parseOverlayPickMode(edited)).toEqual({ ok: true, value: edited });
    expect(parseOverlayPickMode({ ...value, edited: [1] }).ok).toBe(false);
  });

  it('validates style reference results (INT-20261225-011037)', () => {
    const success = {
      ok: true,
      changeId: 'c1',
      groups: { color: { color: 'red' } },
      reference: { location: null, classTokens: [], tokens: [], previewed: false },
      differentKind: false,
    };
    expect(parseStyleReferenceResult(success)).toEqual({ ok: true, value: success });
    const failure = { ok: false, changeId: 'c1', reason: 'hover-wait' };
    expect(parseStyleReferenceResult(failure)).toEqual({ ok: true, value: failure });
    for (const invalid of [
      { ...success, groups: 1 },
      { ...failure, reason: 'other' },
      { ...failure, changeId: '' },
    ]) {
      expect(parseStyleReferenceResult(invalid).ok).toBe(false);
    }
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

  it('accepts only the known pick state reasons', () => {
    expect(parsePickState({ enabled: false, reason: 'content-unavailable' })).toEqual({
      ok: true,
      value: { enabled: false, reason: 'content-unavailable' },
    });
    expect(parsePickState({ tabId: 9, enabled: false, reason: 'content-unavailable' })).toEqual({
      ok: true,
      value: { tabId: 9, enabled: false, reason: 'content-unavailable' },
    });
    expect(parsePickState({ enabled: false, reason: 'other' }).ok).toBe(false);
    expect(parsePickState({ enabled: false, reason: 1 }).ok).toBe(false);
    expect(parsePickState({ enabled: false, reason: null }).ok).toBe(false);
  });

  it('validates preview clear messages', () => {
    expect(parsePreviewClear({ tabId: 9 })).toEqual({ ok: true, value: { tabId: 9 } });
    expect(parsePreviewClear({ tabId: '9' }).ok).toBe(false);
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

  it('validates hover pin and 2D highlight payloads', () => {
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
    expect(parseHighlight2DNode({ tabId: 1, nodeId: null }).ok).toBe(true);
    expect(
      parseHighlight2DNode({ tabId: 1, nodeId: 'n1', rect: { x: 0, y: 0, width: 10, height: 10 } })
        .ok,
    ).toBe(true);
    expect(parseHighlight2DNode({ tabId: 1, nodeId: 'n1', rect: { x: 0 } }).ok).toBe(false);
  });

  it('validates preview emulation payloads (INT-20261210-222227)', () => {
    for (const colorScheme of [null, 'light', 'dark'] as const) {
      for (const viewport of ['desktop', 'mobile-390'] as const) {
        const parsed = parseSetPreviewEmulation({ tabId: 1, colorScheme, viewport });
        expect(parsed.ok).toBe(true);
        expect(parsed.ok ? parsed.value : null).toEqual({ tabId: 1, colorScheme, viewport });
      }
    }
    expect(
      parseSetPreviewEmulation({ tabId: 1, colorScheme: null, viewport: 'mobile-400' }).ok,
    ).toBe(false);
    expect(
      parseSetPreviewEmulation({ tabId: 1.5, colorScheme: 'dark', viewport: 'desktop' }).ok,
    ).toBe(false);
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

  it('validates AGENT_PREVIEW_SET, AGENT_PREVIEW_CLEAR and AGENT_PREVIEW_RESULT', () => {
    const validSet = parseAgentPreviewSet({
      tabId: 7,
      previewId: 'prev-1',
      variantId: 'v1',
      patches: [
        {
          target: { kind: 'selector', cssSelector: '.card' },
          declarations: [{ property: 'box-shadow', value: '0 2px 6px rgba(0,0,0,0.1)' }],
        },
        {
          target: { kind: 'change', changeId: 'chg-1' },
          declarations: [{ property: 'color', value: 'red' }],
          resolvedTargets: { scope: 'instance', mountTokens: ['i-a'] },
        },
      ],
    });
    expect(validSet.ok).toBe(true);
    if (validSet.ok) {
      expect(validSet.value.patches).toHaveLength(2);
      expect(validSet.value.patches[1]?.resolvedTargets).toEqual({
        scope: 'instance',
        mountTokens: ['i-a'],
      });
    }
    expect(parseAgentPreviewSet({ previewId: '', variantId: 'v1', patches: [] }).ok).toBe(false);
    expect(
      parseAgentPreviewSet({
        previewId: 'prev-1',
        variantId: 'v1',
        patches: [{ target: { kind: 'selector', cssSelector: '.a' }, declarations: [] }],
      }).ok,
    ).toBe(false);

    expect(parseAgentPreviewClear({ tabId: 7, previewId: 'prev-1' })).toEqual({
      ok: true,
      value: { tabId: 7, previewId: 'prev-1' },
    });
    expect(parseAgentPreviewClear({})).toEqual({ ok: true, value: {} });
    expect(parseAgentPreviewClear({ previewId: '' }).ok).toBe(false);

    expect(
      parseAgentPreviewResult({
        tabId: 7,
        previewId: 'prev-1',
        variantId: 'v1',
        matchedCount: 2,
        unmatchedTargets: ['.missing'],
        truncatedCount: 3,
      }),
    ).toEqual({
      ok: true,
      value: {
        tabId: 7,
        previewId: 'prev-1',
        variantId: 'v1',
        matchedCount: 2,
        unmatchedTargets: ['.missing'],
        truncatedCount: 3,
      },
    });
    expect(
      parseAgentPreviewResult({
        previewId: 'prev-1',
        variantId: 'v1',
        matchedCount: -1,
        unmatchedTargets: [],
      }).ok,
    ).toBe(false);
  });
});

describe('dom_move FR-09 payload guards', () => {
  it('parses DOM_MOVE_CLEAR_HISTORY with optional revert and expectedMoveIds', () => {
    expect(parseDomMoveClearHistory({ tabId: 1 })).toEqual({ ok: true, value: { tabId: 1 } });
    expect(
      parseDomMoveClearHistory({ tabId: 1, revert: true, expectedMoveIds: ['m1', 'm2'] }),
    ).toEqual({ ok: true, value: { tabId: 1, revert: true, expectedMoveIds: ['m1', 'm2'] } });
    expect(parseDomMoveClearHistory({ tabId: 1, revert: false, expectedMoveIds: [] }).ok).toBe(
      true,
    );
    expect(parseDomMoveClearHistory({ tabId: 1, keepMoveIds: ['m1', 'm2'] })).toEqual({
      ok: true,
      value: { tabId: 1, keepMoveIds: ['m1', 'm2'] },
    });
  });

  it('rejects malformed DOM_MOVE_CLEAR_HISTORY payloads', () => {
    expect(parseDomMoveClearHistory({ tabId: 1.5 }).ok).toBe(false);
    expect(parseDomMoveClearHistory({ tabId: 1, revert: 'yes' }).ok).toBe(false);
    expect(parseDomMoveClearHistory({ tabId: 1, expectedMoveIds: 'm1' }).ok).toBe(false);
    expect(parseDomMoveClearHistory({ tabId: 1, expectedMoveIds: [''] }).ok).toBe(false);
    expect(parseDomMoveClearHistory({ tabId: 1, expectedMoveIds: [1] }).ok).toBe(false);
    expect(
      parseDomMoveClearHistory({
        tabId: 1,
        expectedMoveIds: Array.from({ length: 1_001 }, (_, i) => `m${i}`),
      }).ok,
    ).toBe(false);
    expect(parseDomMoveClearHistory({ tabId: 1, keepMoveIds: 'm1' }).ok).toBe(false);
    expect(parseDomMoveClearHistory({ tabId: 1, keepMoveIds: [''] }).ok).toBe(false);
    expect(parseDomMoveClearHistory({ tabId: 1, keepMoveIds: [1] }).ok).toBe(false);
    expect(
      parseDomMoveClearHistory({
        tabId: 1,
        keepMoveIds: Array.from({ length: 1_001 }, (_, i) => `m${i}`),
      }).ok,
    ).toBe(false);
  });

  it('accepts an optional boolean undone on DOM_MOVE_COMMITTED', () => {
    const base = {
      moveId: 'm1',
      mutation: {
        kind: 'dom_move',
        action: 'reorder',
        movedElementSource: null,
        referenceElementSource: null,
        newPosition: 'after',
        parentSelector: '#list',
        movedSelector: '#a',
        referenceSelector: '#b',
        fromIndex: 0,
        toIndex: 1,
      },
      pageUrl: 'http://localhost:5173/',
      title: 'App',
      historyCounts: { undoCount: 0, redoCount: 1 },
    };
    const plain = parseDomMoveCommitted(base);
    expect(plain.ok && !('undone' in plain.value)).toBe(true);
    const undone = parseDomMoveCommitted({ ...base, undone: true });
    expect(undone.ok && undone.value.undone).toBe(true);
    expect(parseDomMoveCommitted({ ...base, undone: 'true' }).ok).toBe(false);
  });

  describe('inline style preview payloads (INT-20261218-123839)', () => {
    const documentTarget = {
      kind: 'single-html',
      documentPath: '/index.html',
      selector: '#target',
      selectorUnique: true,
      matchCount: 1,
      classTokens: ['card'],
      styleRules: [],
    };

    it('parses INLINE_STYLE_PREVIEW_SET', () => {
      const parsed = parseInlineStylePreviewSet({
        tabId: 7,
        changeId: 'c1',
        declarations: [{ property: 'background-color', value: 'tomato' }],
        targets: { scope: 'instance', mountTokens: ['i-1'], slotSelector: ':scope > .slot' },
        documentTarget,
      });
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.value.changeId).toBe('c1');
        expect(parsed.value.declarations).toEqual([
          { property: 'background-color', value: 'tomato' },
        ]);
        expect(parsed.value.targets.scope).toBe('instance');
        expect(parsed.value.documentTarget?.selector).toBe('#target');
      }
      const minimal = parseInlineStylePreviewSet({
        tabId: 7,
        changeId: 'c1',
        declarations: [],
        targets: { scope: 'component' },
      });
      expect(minimal.ok && !('documentTarget' in minimal.value)).toBe(true);
      expect(
        parseInlineStylePreviewSet({
          tabId: 7,
          changeId: 'c1',
          declarations: [{ property: 'color', value: 1 }],
          targets: { scope: 'component' },
        }).ok,
      ).toBe(false);
      expect(
        parseInlineStylePreviewSet({
          tabId: 7,
          changeId: 'c1',
          declarations: [],
          targets: { scope: 'component' },
          documentTarget: { ...documentTarget, selector: '' },
        }).ok,
      ).toBe(false);
      expect(
        parseInlineStylePreviewSet({
          tabId: 7,
          changeId: '',
          declarations: [],
          targets: { scope: 'component' },
        }).ok,
      ).toBe(false);
    });

    it('조건부 배치와 함께 볼 저장 배치의 형태를 확인한다 (INT-20261225-011034 AC-22)', () => {
      const base = { tabId: 7, changeId: 'c1', declarations: [], targets: { scope: 'instance' } };
      const saved = { self: [], parent: [], placed: {} };
      const intents = [{ kind: 'direction', value: 'row', source: '가로' }];
      const layer = { self: [{ property: 'display', value: 'flex' }], parent: [] };
      const layers = { saved: [layer], savedUnder: [layer, layer] };
      const conditional = [
        { intents, under: [], saved: [], savedUnder: [] },
        { intents, under: [0], ...layers },
      ];
      expect(parseInlineStylePreviewSet({ ...base, conditional, saved })).toMatchObject({
        ok: true,
        value: { conditional, saved },
      });
      for (const bad of [
        { conditional: {} },
        { conditional: [intents] },
        { conditional: [{ ...layers, under: [] }] },
        { conditional: [{ ...layers, intents: [null], under: [] }] },
        { conditional: [{ ...layers, intents }] },
        { conditional: [{ ...layers, intents, under: ['0'] }] },
        { conditional: [{ ...layers, intents, under: [0.5] }] },
        ...['saved', 'savedUnder'].flatMap((name) =>
          [
            undefined,
            {},
            [null],
            [{ self: [] }],
            [{ self: [], parent: {} }],
            [{ self: [{ property: 'display' }], parent: [] }],
          ].map((bad) => ({ conditional: [{ intents, under: [], ...layers, [name]: bad }] })),
        ),
        { saved: { ...saved, self: {} } },
        { saved: { ...saved, parent: [{ property: 'display' }] } },
      ]) {
        expect(parseInlineStylePreviewSet({ ...base, ...bad }).ok, JSON.stringify(bad)).toBe(false);
      }
    });

    it('passes layout intents, answers and results (INT-20261225-011031)', () => {
      const base = { tabId: 7, changeId: 'c1', declarations: [], targets: { scope: 'instance' } };
      const intents = [{ kind: 'direction', value: 'row', source: '가로' }];
      const answers = { target: 'parent' };
      expect(parseInlineStylePreviewSet({ ...base, intents, answers })).toMatchObject({
        ok: true,
        value: { intents, answers },
      });
      expect(parseInlineStylePreviewSet({ ...base, intents: ['x'] }).ok).toBe(false);
      expect(parseInlineStylePreviewSet({ ...base, answers: 'parent' }).ok).toBe(false);

      const result = { changeId: 'c1', applied: true, appliedCount: 1 };
      const layout = {
        target: 'parent',
        declarations: [],
        parentDeclarations: [],
        affectedCount: 2,
        notes: [],
        failures: [],
        choices: [],
      };
      expect(parseInlineStylePreviewResult({ ...result, layout, parentChildCount: 2 })).toEqual({
        ok: true,
        value: { ...result, layout, parentChildCount: 2 },
      });
      expect(parseInlineStylePreviewResult({ ...result, layout: { target: null } }).ok).toBe(false);
      expect(parseInlineStylePreviewResult({ ...result, parentChildCount: '2' }).ok).toBe(false);
    });

    it('passes the image fit question and the overflow answer (INT-20261225-011032)', () => {
      const base = { tabId: 7, changeId: 'c1', declarations: [], targets: { scope: 'instance' } };
      expect(parseInlineStylePreviewSet({ ...base, asksFit: true })).toMatchObject({
        value: { asksFit: true },
      });
      const result = { changeId: 'c1', applied: true, appliedCount: 1, overflows: false };
      expect(parseInlineStylePreviewResult(result)).toEqual({ ok: true, value: result });
    });

    it('parses INLINE_STYLE_PREVIEW_CLEAR with optional changeId', () => {
      expect(parseInlineStylePreviewClear({ tabId: 7 })).toEqual({
        ok: true,
        value: { tabId: 7 },
      });
      expect(parseInlineStylePreviewClear({ tabId: 7, changeId: 'c1' })).toEqual({
        ok: true,
        value: { tabId: 7, changeId: 'c1' },
      });
      expect(parseInlineStylePreviewClear({ tabId: 7, changeId: '' }).ok).toBe(false);
      expect(parseInlineStylePreviewClear({ tabId: '7' }).ok).toBe(false);
    });

    it('parses INLINE_STYLE_PREVIEW_RESULT with optional tabId and reason validation', () => {
      expect(
        parseInlineStylePreviewResult({ changeId: 'c1', applied: true, appliedCount: 2 }),
      ).toEqual({
        ok: true,
        value: { changeId: 'c1', applied: true, appliedCount: 2 },
      });
      expect(
        parseInlineStylePreviewResult({
          tabId: 7,
          changeId: 'c1',
          applied: false,
          appliedCount: 0,
          reason: 'detached',
        }),
      ).toEqual({
        ok: true,
        value: {
          tabId: 7,
          changeId: 'c1',
          applied: false,
          appliedCount: 0,
          reason: 'detached',
        },
      });
      expect(
        parseInlineStylePreviewResult({
          changeId: 'c1',
          applied: false,
          appliedCount: 0,
          reason: 'unknown',
        }).ok,
      ).toBe(false);
      expect(
        parseInlineStylePreviewResult({ changeId: 'c1', applied: true, appliedCount: -1 }).ok,
      ).toBe(false);
      expect(
        parseInlineStylePreviewResult({ changeId: 'c1', applied: 'true', appliedCount: 0 }).ok,
      ).toBe(false);
    });
  });
});

describe('style preview LLM messages (INT-20261224-123630)', () => {
  const targets = { scope: 'instance' };
  const llm = {
    self: 0,
    parent: 1,
    children: 0,
    droppedCount: 0,
    truncatedChildren: 0,
    parentRejected: false,
  };

  it('parses optional llmPatches/requestSeq/llm fields and rejects malformed ones', () => {
    const set = { tabId: 1, changeId: 'c1', declarations: [], targets };
    const llmPatches = [{ target: 'parent', declarations: [{ property: 'gap', value: '1px' }] }];
    expect(parseInlineStylePreviewSet({ ...set, llmPatches, requestSeq: 2 })).toEqual({
      ok: true,
      value: { ...set, llmPatches, requestSeq: 2 },
    });
    expect(
      parseInlineStylePreviewSet({ ...set, llmPatches: [{ target: 'page', declarations: [] }] }).ok,
    ).toBe(false);
    expect(parseInlineStylePreviewSet({ ...set, requestSeq: '2' }).ok).toBe(false);

    const result = { changeId: 'c1', applied: true, appliedCount: 0, requestSeq: 2, llm };
    expect(parseInlineStylePreviewResult(result)).toEqual({ ok: true, value: result });
    expect(parseInlineStylePreviewResult({ ...result, llm: { self: 1 } }).ok).toBe(false);
  });

  it('parses optional skippedProperties and rejects malformed ones (INT-20261225-011027)', () => {
    const result = {
      changeId: 'c1',
      applied: true,
      appliedCount: 1,
      skippedProperties: ['border-color'],
    };
    expect(parseInlineStylePreviewResult(result)).toEqual({ ok: true, value: result });
    for (const skippedProperties of ['border-color', [1], null]) {
      expect(parseInlineStylePreviewResult({ ...result, skippedProperties }).ok).toBe(false);
    }
  });

  it('parses context request and result', () => {
    const request = { tabId: 1, changeId: 'c1', requestSeq: 2, targets };
    expect(parseStylePreviewContextRequest(request)).toEqual({ ok: true, value: request });
    expect(parseStylePreviewContextRequest({ ...request, requestSeq: undefined }).ok).toBe(false);
    const failed = { changeId: 'c1', requestSeq: 2, ok: false, reason: 'ambiguous' };
    expect(parseStylePreviewContextResult(failed)).toEqual({ ok: true, value: failed });
    expect(parseStylePreviewContextResult({ ...failed, reason: 'other' }).ok).toBe(false);
    expect(parseStylePreviewContextResult({ ...failed, ok: true }).ok).toBe(false);
  });
});
