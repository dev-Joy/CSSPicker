import { describe, expect, it } from 'vitest';
import {
  CONCURRENCY_RETRY_AFTER_MS,
  MAX_GLOBAL_INFLIGHT_REQUESTS,
  PIPELINE_ITEM_CONCURRENCY,
  createInFlightLimiter,
  mapWithConcurrency,
} from './in-flight-limiter.js';

describe('createInFlightLimiter (FR-06 · AC-06)', () => {
  it('rejects the 17th slot and frees it on release', () => {
    const limiter = createInFlightLimiter();
    for (let index = 0; index < MAX_GLOBAL_INFLIGHT_REQUESTS; index += 1) {
      expect(limiter.tryAcquire()).toBe(true);
    }
    expect(limiter.current()).toBe(16);
    expect(limiter.tryAcquire()).toBe(false);
    limiter.release();
    expect(limiter.tryAcquire()).toBe(true);
    expect(limiter.current()).toBe(16);
  });

  it('never drops below zero on duplicate release', () => {
    const limiter = createInFlightLimiter(1);
    limiter.release();
    limiter.release();
    expect(limiter.current()).toBe(0);
    expect(limiter.tryAcquire()).toBe(true);
  });

  it('releases the slot even when the guarded work throws (try/finally)', async () => {
    const limiter = createInFlightLimiter(1);
    expect(limiter.tryAcquire()).toBe(true);
    try {
      await Promise.reject(new Error('boom'));
    } catch {
      // handler 오류 경로
    } finally {
      limiter.release();
    }
    expect(limiter.current()).toBe(0);
  });

  it('pins the spec defaults', () => {
    expect(MAX_GLOBAL_INFLIGHT_REQUESTS).toBe(16);
    expect(PIPELINE_ITEM_CONCURRENCY).toBe(8);
    expect(CONCURRENCY_RETRY_AFTER_MS).toBe(1_000);
  });
});

describe('mapWithConcurrency (FR-06 · AC-06)', () => {
  it('limits active workers to 8 by default and preserves input order', async () => {
    const items = Array.from({ length: 20 }, (_, index) => index);
    let active = 0;
    let maxActive = 0;
    const results = await mapWithConcurrency(items, PIPELINE_ITEM_CONCURRENCY, async (item) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active -= 1;
      return item * 2;
    });
    expect(maxActive).toBeLessThanOrEqual(8);
    expect(results).toEqual(items.map((item) => item * 2));
  });

  it('returns [] for an empty list and runs everything with concurrency 1', async () => {
    expect(await mapWithConcurrency([], 8, async (item: number) => item)).toEqual([]);
    let active = 0;
    let maxActive = 0;
    await mapWithConcurrency([1, 2, 3], 1, async (item) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await Promise.resolve();
      active -= 1;
      return item;
    });
    expect(maxActive).toBe(1);
  });
});
