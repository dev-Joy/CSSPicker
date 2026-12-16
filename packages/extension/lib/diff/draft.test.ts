import { STYLE_REQUEST_MAX_LENGTH, isDomMovePendingChangeDraftInput } from '@csspicker/shared';
import type { ReactTarget, StyleContext, StylePendingChangeDraftInput } from '@csspicker/shared';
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
      result.ok && !isDomMovePendingChangeDraftInput(result.value) && result.value.styleProps,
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
      expect(EMPTY_DRAFT_MESSAGE).toBe('속성 변경, Raw CSS 또는 스타일 요청이 1개 이상 필요');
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
      expect(result.issues.some((issue) => issue.includes('pseudoState'))).toBe(true);
    }
  });

  it('blocks at-rule-only rawCss with zero parsed declarations (E-08)', () => {
    const result = buildDraft(draft({ changes: [], rawCss: '@import url("x.css");' }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toContain(
        '전송 가능한 CSS 선언이 없습니다 — at-rule 단독 입력은 프리뷰/전송할 수 없습니다',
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
      expect(result.issues.some((issue) => issue.includes('changes[0]'))).toBe(true);
    }

    expect(buildDraft(draft()).ok).toBe(true);
  });
});
