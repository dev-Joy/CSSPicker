import { describe, expect, it } from 'vitest';
import {
  McpListPendingResultSchema,
  USER_DESIRED_VISUAL_RESULT_LABEL,
  isDomMovePendingChange,
  isTextChangePendingChange,
  type DomMovePendingChange,
  type StylePendingChange,
  type TextChangePendingChange,
} from '@csspicker/shared';
import {
  CLIENT_CHANGE_ID_B,
  samplePendingChange,
  sampleReactTarget,
} from '../../shared/src/testing/fixtures.js';
import { toMcpListPendingResult, toMcpPendingChange } from './pending-view.js';

const change = (overrides: Partial<StylePendingChange> = {}): StylePendingChange =>
  samplePendingChange({ changes: [], ...overrides });

const domMoveChange = (overrides: Partial<DomMovePendingChange> = {}): DomMovePendingChange => ({
  id: 'd4b8e1f5-6c7a-4d2e-9f0a-1b2c3d4e5f60',
  clientChangeId: CLIENT_CHANGE_ID_B,
  createdAt: '2026-12-15T05:10:00.000Z',
  origin: 'http://127.0.0.1:5173',
  pageUrl: 'http://localhost:5173/list',
  tabId: 7,
  status: 'pending',
  reactTarget: sampleReactTarget(),
  kind: 'dom_move',
  mutation: {
    kind: 'dom_move',
    action: 'reorder',
    movedElementSource: {
      file: 'src/components/List.tsx',
      line: 18,
      column: 7,
      source: 'debugSource',
    },
    referenceElementSource: {
      file: 'src/components/List.tsx',
      line: 12,
      column: 7,
      source: 'debugSource',
    },
    newPosition: 'before',
    parentSelector: 'ul.todo-list',
    movedSelector: 'li:nth-of-type(3)',
    referenceSelector: 'li:nth-of-type(1)',
    fromIndex: 2,
    toIndex: 0,
    listKeyHint: 'item-3',
  },
  ...overrides,
});

const textChange = (overrides: Partial<TextChangePendingChange> = {}): TextChangePendingChange => ({
  id: 'e5c9f2a6-7d8b-4e3f-8a1b-2c3d4e5f6a71',
  clientChangeId: CLIENT_CHANGE_ID_B,
  createdAt: '2026-12-29T00:00:00.000Z',
  origin: 'http://127.0.0.1:5173',
  pageUrl: 'http://localhost:5173/login',
  tabId: 7,
  status: 'pending',
  reactTarget: sampleReactTarget(),
  kind: 'text_change',
  textChange: { before: '로그인', after: '시작하기', origin: 'unknown' },
  ...overrides,
});

describe('toMcpPendingChange (D-S6)', () => {
  it('moves styleRequest into the labeled userDesiredVisualResult field', () => {
    const view = toMcpPendingChange(change({ styleRequest: '배경색 토마토로', note: '메모' }));
    expect(isDomMovePendingChange(view)).toBe(false);
    expect(isTextChangePendingChange(view)).toBe(false);
    if (isDomMovePendingChange(view) || isTextChangePendingChange(view)) {
      throw new Error('expected style change');
    }
    expect('styleRequest' in view).toBe(false);
    expect(view.userDesiredVisualResult).toEqual({
      label: USER_DESIRED_VISUAL_RESULT_LABEL,
      text: '배경색 토마토로',
    });
    expect(view.note).toBe('메모');
  });

  it('omits userDesiredVisualResult when styleRequest is absent', () => {
    const view = toMcpPendingChange(change({ rawCss: 'color: red' }));
    expect(isDomMovePendingChange(view)).toBe(false);
    expect(isTextChangePendingChange(view)).toBe(false);
    if (isDomMovePendingChange(view) || isTextChangePendingChange(view)) {
      throw new Error('expected style change');
    }
    expect('styleRequest' in view).toBe(false);
    expect('userDesiredVisualResult' in view).toBe(false);
    expect(view.rawCss).toBe('color: red');
  });
});

describe('toMcpPendingChange — documentTarget (INT-20261211-140648)', () => {
  it('keeps documentTarget as-is and omits the key when absent', () => {
    const documentTarget = {
      kind: 'single-html' as const,
      documentPath: '/',
      selector: '#cta',
      selectorUnique: true,
      matchCount: 1,
      classTokens: ['btn'],
      styleRules: [{ styleIndex: 0, selectorText: '.btn', declarations: ['color: red'] }],
    };
    const view = toMcpPendingChange(change({ rawCss: 'color: red', documentTarget }));
    expect(view.documentTarget).toEqual(documentTarget);
    expect('documentTarget' in toMcpPendingChange(change({ rawCss: 'color: red' }))).toBe(false);
  });
});

describe('toMcpPendingChange — styleProps (INT-20261211-140650 AC-10)', () => {
  it('keeps styleProps as-is independently of userDesiredVisualResult and omits the key when absent', () => {
    const styleProps = { componentName: 'Button', variant: 'outlined', sx: { p: 2 } };
    const view = toMcpPendingChange(change({ styleRequest: '배경색 토마토로', styleProps }));
    expect(isDomMovePendingChange(view)).toBe(false);
    expect(isTextChangePendingChange(view)).toBe(false);
    if (isDomMovePendingChange(view) || isTextChangePendingChange(view)) {
      throw new Error('expected style change');
    }
    expect(view.styleProps).toEqual(styleProps);
    expect(view.userDesiredVisualResult).toEqual({
      label: USER_DESIRED_VISUAL_RESULT_LABEL,
      text: '배경색 토마토로',
    });
    expect('styleRequest' in view).toBe(false);
    expect('styleProps' in toMcpPendingChange(change({ rawCss: 'color: red' }))).toBe(false);
  });
});

describe('toMcpPendingChange — dom_move (INT-20261215-140844 AC-06)', () => {
  it('returns dom_move items intact without styleRequest, outerHTML, or innerHTML', () => {
    const input = domMoveChange();
    const view = toMcpPendingChange(input);
    expect(view).toEqual(input);
    expect(isDomMovePendingChange(view)).toBe(true);
    if (!isDomMovePendingChange(view)) {
      throw new Error('expected dom_move change');
    }
    expect(view.kind).toBe('dom_move');
    expect(view.mutation).toMatchObject({
      kind: 'dom_move',
      action: 'reorder',
      movedElementSource: input.mutation.movedElementSource,
      referenceElementSource: input.mutation.referenceElementSource,
      newPosition: 'before',
      fromIndex: 2,
      toIndex: 0,
      listKeyHint: 'item-3',
    });
    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain('"outerHTML"');
    expect(serialized).not.toContain('"innerHTML"');
    expect(serialized).not.toContain('"styleRequest"');
    expect(serialized).not.toContain('"userDesiredVisualResult"');
  });
});

describe('toMcpPendingChange — text_change (INT-20261225-011038)', () => {
  it('returns text_change items intact without style fields', () => {
    const input = textChange();
    const view = toMcpPendingChange(input);
    expect(view).toEqual(input);
    expect(isTextChangePendingChange(view)).toBe(true);
    expect(isDomMovePendingChange(view)).toBe(false);
    if (!isTextChangePendingChange(view)) {
      throw new Error('expected text_change');
    }
    expect(view.textChange).toEqual({ before: '로그인', after: '시작하기', origin: 'unknown' });
    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain('"styleRequest"');
    expect(serialized).not.toContain('"userDesiredVisualResult"');
  });
});

describe('toMcpListPendingResult', () => {
  it('maps mixed style, dom_move, and text_change items and keeps warnings', () => {
    const warnings = [{ code: 'workspace-root-not-provided', message: 'x' }];
    const result = toMcpListPendingResult({
      changes: [
        change({ styleRequest: '배경색 토마토로' }),
        domMoveChange(),
        textChange(),
        change({ rawCss: 'a: b' }),
      ],
      warnings,
    });
    expect(McpListPendingResultSchema.parse(result)).toEqual(result);
    expect(result.changes).toHaveLength(4);
    expect(isDomMovePendingChange(result.changes[1]!)).toBe(true);
    expect(isTextChangePendingChange(result.changes[2]!)).toBe(true);
    expect(result.warnings).toEqual(warnings);
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain('"styleRequest"');
    expect(serialized).not.toContain('"outerHTML"');
    expect(serialized).not.toContain('"innerHTML"');
  });

  it('omits warnings when absent', () => {
    expect('warnings' in toMcpListPendingResult({ changes: [] })).toBe(false);
  });

  it('includes workflowHint when provided and omits the key when absent (INT-20261231-155156)', () => {
    const workflowHint = {
      confirmBeforeApply: true as const,
      detectedWorkflow: 'zloom' as const,
      suggestedSkill: 'z-intent-create',
      skipReasonPrefix: 'intent:',
    };
    const withHint = toMcpListPendingResult(
      { changes: [change({ rawCss: 'a: b' })] },
      workflowHint,
    );
    expect(McpListPendingResultSchema.parse(withHint)).toEqual(withHint);
    expect(withHint.workflowHint).toEqual(workflowHint);

    const withoutHint = toMcpListPendingResult({ changes: [change({ rawCss: 'a: b' })] });
    expect('workflowHint' in withoutHint).toBe(false);
  });
});
