import {
  STYLE_REQUEST_MAX_LENGTH,
  isDomMovePendingChangeDraftInput,
  isTextChangePendingChangeDraftInput,
} from '@csspicker/shared';
import type {
  PendingChangeDraftInput,
  ReactTarget,
  StyleContext,
  StylePendingChangeDraftInput,
} from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { EMPTY_DRAFT_MESSAGE, STYLE_REQUEST_TOO_LONG_MESSAGE, buildDraft } from './draft';

const reactTarget: ReactTarget = {
  fiberKey: 'unknown',
  location: { file: '/repo/src/App.tsx', line: 1, column: 1, source: 'unresolved' },
  componentChain: [],
  slotSelector: '',
  scope: 'instance',
};

const styleContext: StyleContext = {
  detectedSystem: 'plain-css',
  cssLayers: [],
  hasUnlayeredConflict: false,
  recommendedEdit: 'plain-css-file',
};

const draft = (
  overrides: Partial<StylePendingChangeDraftInput> = {},
): StylePendingChangeDraftInput => ({
  clientChangeId: '0f8fad5b-d9cb-469f-a165-70867728950e',
  origin: 'http://localhost:5173',
  pageUrl: 'http://localhost:5173/',
  tabId: 101,
  reactTarget,
  styleContext,
  changes: [
    {
      property: 'color',
      before: null,
      beforeComputed: 'rgb(0, 0, 0)',
      after: 'red',
    },
  ],
  ...overrides,
});

describe('buildDraft — E-09 refine pre-validation', () => {
  it('keeps styleProps after schema validation (INT-20261211-140650 AC-7)', () => {
    const styleProps = { componentName: 'Paper', sx: { p: 2 } };
    const result = buildDraft(draft({ styleProps }));
    expect(
      result.ok &&
        !isDomMovePendingChangeDraftInput(result.value) &&
        !isTextChangePendingChangeDraftInput(result.value) &&
        result.value.styleProps,
    ).toEqual(styleProps);
  });

  it('accepts a draft with at least one change', () => {
    expect(buildDraft(draft()).ok).toBe(true);
  });

  it('accepts rawCss without changes', () => {
    const result = buildDraft(draft({ changes: [], rawCss: 'padding: 4px;' }));
    expect(result.ok).toBe(true);
  });

  it('blocks note-only drafts', () => {
    const result = buildDraft(draft({ changes: [], note: '모바일에서만 세로 배치' }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues[0]).toBe(EMPTY_DRAFT_MESSAGE);
      expect(EMPTY_DRAFT_MESSAGE).toBe(
        '속성 변경, 직접 CSS 입력, 스타일 요청 중 하나를 입력하세요',
      );
    }
  });

  it('accepts styleRequest-only drafts (INT-20261206-005538)', () => {
    expect(buildDraft(draft({ changes: [], styleRequest: '배경색 토마토로' })).ok).toBe(true);
  });

  it('blocks blank or control-only styleRequest drafts', () => {
    for (const styleRequest of ['   ', '\u0007', '\u3164', '\uFE0F', '\uFFF9']) {
      const result = buildDraft(draft({ changes: [], styleRequest }));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.issues[0]).toBe(EMPTY_DRAFT_MESSAGE);
      }
    }
  });

  it('blocks styleRequest over the length limit', () => {
    const result = buildDraft(
      draft({ changes: [], styleRequest: 'a'.repeat(STYLE_REQUEST_MAX_LENGTH + 1) }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues[0]).toBe(STYLE_REQUEST_TOO_LONG_MESSAGE);
    }
  });

  it('blocks rawCss that escapes the preview rule body', () => {
    const result = buildDraft(draft({ changes: [], rawCss: '&:hover { color: red; }' }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((issue) => issue.includes('요소 상태'))).toBe(true);
    }
  });

  it('blocks at-rule-only rawCss with zero parsed declarations (E-08)', () => {
    const result = buildDraft(draft({ changes: [], rawCss: '@import url("x.css");' }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toContain(
        "전송할 수 있는 CSS가 없습니다 — '속성: 값;' 형식으로 입력하세요. @로 시작하는 규칙만으로는 전송할 수 없습니다",
      );
    }
  });

  it('allows at-rule rawCss when at least one change exists', () => {
    expect(buildDraft(draft({ rawCss: '@import url("x.css");' })).ok).toBe(true);
  });

  it('blocks after values that escape the preview rule body (N-1)', () => {
    const result = buildDraft(
      draft({
        changes: [
          {
            property: 'color',
            before: null,
            beforeComputed: 'rgb(0, 0, 0)',
            after: 'red } body { display:none',
          },
        ],
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues[0]).toContain('color 값을 고치세요');
      expect(result.issues.join()).not.toContain('changes[');
    }

    expect(buildDraft(draft()).ok).toBe(true);
  });

  const moveTo = (toIndex: number): PendingChangeDraftInput => ({
    clientChangeId: draft().clientChangeId,
    origin: 'http://localhost:5173',
    pageUrl: 'http://localhost:5173/',
    tabId: 101,
    reactTarget,
    kind: 'dom_move',
    mutation: {
      kind: 'dom_move',
      action: 'reorder',
      movedElementSource: null,
      referenceElementSource: null,
      newPosition: 'after',
      parentSelector: '#root',
      movedSelector: '#a',
      referenceSelector: '#b',
      fromIndex: 1,
      toIndex,
    },
  });

  it('accepts a DOM move to another index', () => {
    expect(buildDraft(moveTo(2)).ok).toBe(true);
  });

  it.each([
    ['an over-long note', draft({ note: 'a'.repeat(65_537) })],
    ['a DOM move to the same index', moveTo(1)],
  ])('shows a Korean reason first and keeps the schema text behind it for %s', (_name, input) => {
    const result = buildDraft(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues[0]).toBe(
        '전송할 수 없는 초안입니다 — 긴 메모나 CSS를 줄이세요. 그래도 같으면 되돌린 뒤 요소를 다시 선택하세요',
      );
      expect(result.issues.length).toBeGreaterThan(1);
      expect(result.issues[1]).toMatch(/[a-z]{3}/i);
    }
  });
});

describe('buildDraft — 부모 변경 (INT-20261225-011031)', () => {
  const parentOf = (after: string) => ({
    reactTarget,
    affectedCount: 2,
    changes: [{ property: 'gap', before: null, beforeComputed: 'normal', after }],
  });

  it('accepts a parent-only draft and rejects unsafe parent values', () => {
    expect(buildDraft(draft({ changes: [], parentChange: parentOf('10px') })).ok).toBe(true);
    expect(buildDraft(draft({ changes: [], parentChange: parentOf('1px } body { x') }))).toEqual({
      ok: false,
      issues: [expect.stringContaining('gap 값을 고치세요')],
    });
  });

  it('validates text_change drafts via TextChangePendingChangeDraftInputSchema (INT-20261225-011038)', () => {
    const valid = {
      clientChangeId: draft().clientChangeId,
      origin: 'http://localhost:5173',
      pageUrl: 'http://localhost:5173/',
      tabId: 101,
      reactTarget,
      kind: 'text_change' as const,
      textChange: { before: '로그인', after: '시작하기', origin: 'unknown' as const },
    } satisfies PendingChangeDraftInput;
    expect(buildDraft(valid).ok).toBe(true);

    const sameText: PendingChangeDraftInput = {
      ...valid,
      textChange: { before: '로그인', after: '로그인', origin: 'unknown' as const },
    };
    expect(buildDraft(sameText).ok).toBe(false);
  });
});
