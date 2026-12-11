import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_TARGET_LIMITS,
  DocumentStyleRuleSchema,
  DocumentTargetSchema,
  type DocumentTarget,
} from './document-target.js';

const sampleDocumentTarget = (overrides: Partial<DocumentTarget> = {}): DocumentTarget => ({
  kind: 'single-html',
  documentPath: '/',
  selector: '#cta',
  selectorUnique: true,
  matchCount: 1,
  classTokens: ['btn', 'btn-primary'],
  styleRules: [{ styleIndex: 0, selectorText: '.btn', declarations: ['color: red'] }],
  ...overrides,
});

describe('DocumentTargetSchema (spec §6.1.11)', () => {
  it('accepts a valid single-html target', () => {
    expect(DocumentTargetSchema.safeParse(sampleDocumentTarget()).success).toBe(true);
  });

  it('accepts values exactly at each limit', () => {
    const atLimit = sampleDocumentTarget({
      selector: 'a'.repeat(DOCUMENT_TARGET_LIMITS.selector),
      classTokens: Array.from({ length: DOCUMENT_TARGET_LIMITS.classTokens }, () =>
        'c'.repeat(DOCUMENT_TARGET_LIMITS.classToken),
      ),
      styleRules: Array.from({ length: DOCUMENT_TARGET_LIMITS.styleRules }, (_, i) => ({
        styleIndex: i,
        selectorText: 's'.repeat(DOCUMENT_TARGET_LIMITS.selectorText),
        declarations: Array.from({ length: DOCUMENT_TARGET_LIMITS.declarations }, () =>
          'd'.repeat(DOCUMENT_TARGET_LIMITS.declaration),
        ),
      })),
    });
    expect(DocumentTargetSchema.safeParse(atLimit).success).toBe(true);
  });

  it('rejects each limit + 1', () => {
    const rule = sampleDocumentTarget().styleRules[0]!;
    const overs: DocumentTarget[] = [
      sampleDocumentTarget({ selector: 'a'.repeat(DOCUMENT_TARGET_LIMITS.selector + 1) }),
      sampleDocumentTarget({
        classTokens: Array.from({ length: DOCUMENT_TARGET_LIMITS.classTokens + 1 }, () => 'c'),
      }),
      sampleDocumentTarget({ classTokens: ['c'.repeat(DOCUMENT_TARGET_LIMITS.classToken + 1)] }),
      sampleDocumentTarget({
        styleRules: Array.from({ length: DOCUMENT_TARGET_LIMITS.styleRules + 1 }, () => rule),
      }),
      sampleDocumentTarget({
        styleRules: [
          { ...rule, selectorText: 's'.repeat(DOCUMENT_TARGET_LIMITS.selectorText + 1) },
        ],
      }),
      sampleDocumentTarget({
        styleRules: [
          {
            ...rule,
            declarations: Array.from(
              { length: DOCUMENT_TARGET_LIMITS.declarations + 1 },
              () => 'd',
            ),
          },
        ],
      }),
      sampleDocumentTarget({
        styleRules: [
          { ...rule, declarations: ['d'.repeat(DOCUMENT_TARGET_LIMITS.declaration + 1)] },
        ],
      }),
    ];
    for (const value of overs) {
      expect(DocumentTargetSchema.safeParse(value).success).toBe(false);
    }
  });

  it('rejects an unknown kind, empty selector and negative indices', () => {
    expect(DocumentTargetSchema.safeParse({ ...sampleDocumentTarget(), kind: 'vue' }).success).toBe(
      false,
    );
    expect(DocumentTargetSchema.safeParse(sampleDocumentTarget({ selector: '' })).success).toBe(
      false,
    );
    expect(DocumentTargetSchema.safeParse(sampleDocumentTarget({ matchCount: -1 })).success).toBe(
      false,
    );
    expect(
      DocumentStyleRuleSchema.safeParse({ styleIndex: -1, selectorText: '.a', declarations: [] })
        .success,
    ).toBe(false);
    expect(
      DocumentStyleRuleSchema.safeParse({ styleIndex: 0, selectorText: '', declarations: [] })
        .success,
    ).toBe(false);
  });
});
