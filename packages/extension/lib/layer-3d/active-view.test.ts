import { describe, expect, it } from 'vitest';
import { shouldConsumeSnapshot } from './active-view';

describe('shouldConsumeSnapshot (FR-05)', () => {
  it.each([
    ['sidepanel', 'sidepanel', 1, 1, true],
    ['sidepanel', 'overlay', 1, 1, true],
    ['sidepanel', 'window', 1, 1, false],
    ['sidepanel', 'sidepanel', 2, 1, false],
    ['window', 'window', 1, 1, true],
    ['window', 'sidepanel', 1, 1, true],
    ['window', 'window', 2, 1, false],
    ['window', 'window', null, 1, false],
    ['sidepanel', 'sidepanel', 1, null, false],
  ] as const)('%s view in %s mode (msg %s, bound %s) → %s', (view, mode, msg, bound, expected) => {
    expect(shouldConsumeSnapshot(view, mode, msg, bound)).toBe(expected);
  });
});
