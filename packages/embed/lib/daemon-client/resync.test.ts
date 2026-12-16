import type { PendingChange } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { computeSyncResolved, missingFromPending } from './resync';

const change = (id: string, status: PendingChange['status'], skipReason?: string) =>
  ({ id, status, ...(skipReason === undefined ? {} : { skipReason }) }) as PendingChange;

describe('computeSyncResolved (§6.4.6 sync:resolved)', () => {
  it('classifies missing local ids into applied / skipped / unknown', () => {
    const pending = { changes: [change('open', 'pending'), change('mine', 'claimed')] };
    const byIds = {
      changes: [
        change('a', 'applied'),
        change('s', 'skipped', 'not-applicable'),
        change('race', 'pending'),
      ],
    };
    expect(missingFromPending(['open', 'mine', 'a', 's', 'gone', 'race', 'a'], pending)).toEqual([
      'a',
      's',
      'gone',
      'race',
    ]);
    expect(computeSyncResolved(['open', 'mine', 'a', 's', 'gone', 'race'], pending, byIds)).toEqual(
      {
        appliedIds: ['a'],
        skipped: [{ id: 's', reason: 'not-applicable' }],
        unknownIds: ['gone'],
      },
    );
  });

  it('treats all missing ids as unknown when the daemon queue was lost (E-22)', () => {
    expect(computeSyncResolved(['x', 'y'], { changes: [] }, null)).toEqual({
      appliedIds: [],
      skipped: [],
      unknownIds: ['x', 'y'],
    });
  });
});
