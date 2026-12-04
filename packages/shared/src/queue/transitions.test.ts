import { describe, expect, it } from 'vitest';
import { ChangeStatusSchema, type ChangeStatus } from '../schemas/source-location.js';
import { canDelete, canTransition, isTerminal, TERMINAL_STATUSES } from './transitions.js';

const ALLOWED = new Set([
  'draft>pending',
  'pending>claimed',
  'claimed>pending',
  'pending>applied',
  'claimed>applied',
  'pending>skipped',
  'claimed>skipped',
]);

describe('canTransition (5×5)', () => {
  const statuses: readonly ChangeStatus[] = ChangeStatusSchema.options;

  for (const from of statuses) {
    for (const to of statuses) {
      const expected = ALLOWED.has(`${from}>${to}`);
      it(`${from} -> ${to} is ${expected ? 'allowed' : 'rejected'}`, () => {
        expect(canTransition(from, to)).toBe(expected);
      });
    }
  }
});

describe('terminal and delete rules', () => {
  it('marks applied/skipped as terminal', () => {
    expect(TERMINAL_STATUSES).toEqual(['applied', 'skipped']);
    expect(isTerminal('applied')).toBe(true);
    expect(isTerminal('skipped')).toBe(true);
    expect(isTerminal('claimed')).toBe(false);
  });

  it('allows DELETE only for pending', () => {
    expect(canDelete('pending')).toBe(true);
    expect(canDelete('claimed')).toBe(false);
    expect(canDelete('applied')).toBe(false);
    expect(canDelete('draft')).toBe(false);
  });
});
