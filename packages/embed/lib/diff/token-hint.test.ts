import { describe, expect, it } from 'vitest';
import type { CssDeclarationDiff, CssVariableEntry } from '@csspicker/shared';
import { tokenHintOf } from './token-hint';

const variables: CssVariableEntry[] = [
  { name: '--primary', value: '#2563eb', scope: 'root' },
  { name: '--radius', value: '8px', scope: 'root' },
];

const change = (after: string): CssDeclarationDiff => ({
  property: 'color',
  before: null,
  beforeComputed: 'rgb(0, 0, 0)',
  after,
});

describe('tokenHintOf (FR-11)', () => {
  it('returns a hint only when the after value matches an existing token value', () => {
    expect(tokenHintOf([change('#2563eb')], variables)).toEqual(['var(--primary)']);
    expect(tokenHintOf([change('#ff0000')], variables)).toEqual([]);
    expect(tokenHintOf([], variables)).toEqual([]);
  });
});
