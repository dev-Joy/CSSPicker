import { describe, expect, it } from 'vitest';
import { computeBackoffDelay } from './backoff';

describe('computeBackoffDelay (§6.4.6)', () => {
  it('follows 500ms × 2^n capped at 30000ms with neutral jitter', () => {
    const delays = Array.from({ length: 9 }, (_, attempt) =>
      computeBackoffDelay(attempt, () => 0.5),
    );
    expect(delays).toEqual([500, 1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000]);
  });

  it('applies ±20% jitter bounds', () => {
    expect(computeBackoffDelay(0, () => 0)).toBe(400);
    expect(computeBackoffDelay(0, () => 0.999999)).toBe(600);
    expect(computeBackoffDelay(10, () => 0.999999)).toBe(36000);
  });

  it('treats invalid attempts as 0', () => {
    expect(computeBackoffDelay(-3, () => 0.5)).toBe(500);
    expect(computeBackoffDelay(Number.NaN, () => 0.5)).toBe(500);
  });
});
