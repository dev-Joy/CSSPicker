import { describe, expect, it } from 'vitest';
import { CssDeclarationDiffSchema } from './css-declaration-diff.js';

describe('CssDeclarationDiffSchema.afterTokenValue (INT-20261225-011039)', () => {
  const diff = {
    property: 'background-color',
    before: null,
    beforeComputed: 'rgb(0, 0, 0)',
    after: 'var(--primary)',
  };

  it('keeps the computed color and accepts data without it (AC-14)', () => {
    const withValue = { ...diff, afterTokenValue: 'rgb(8, 145, 178)' };
    expect(CssDeclarationDiffSchema.parse(withValue)).toEqual(withValue);
    expect(CssDeclarationDiffSchema.parse(diff)).toEqual(diff);
    expect(CssDeclarationDiffSchema.safeParse({ ...diff, afterTokenValue: 1 }).success).toBe(false);
  });
});
