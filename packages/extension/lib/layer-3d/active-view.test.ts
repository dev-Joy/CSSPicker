import { describe, expect, it } from 'vitest';
import { shouldConsumeSnapshot } from './active-view';

describe('shouldConsumeSnapshot (FR-13)', () => {
  it.each([
    [1, 1, true],
    [2, 1, false],
    [null, 1, false],
    [undefined, 1, false],
  ] as const)('msg %s, bound %s → %s', (msg, bound, expected) => {
    expect(shouldConsumeSnapshot(msg, bound)).toBe(expected);
  });
});
