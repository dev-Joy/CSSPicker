import { describe, expect, it } from 'vitest';
import type { SourceAnchorVerification } from '@csspicker/shared';
import {
  ANCHOR_CACHE_MAX_ENTRIES,
  buildAnchorCacheKey,
  buildAnchorLocationKey,
  createAnchorResultCache,
} from './anchor-result-cache.js';

const verification = (line: number): SourceAnchorVerification => ({
  confidence: 'exact',
  rootResolutionSource: 'manual-binding',
  projectRoot: '/p',
  originalLine: line,
  originalColumn: 1,
  resolvedFile: '/p/a.ts',
  resolvedRelativeFile: 'a.ts',
  resolvedLine: line,
  resolvedColumn: 1,
  lineDelta: 0,
  matchCount: 1,
});

describe('anchor result cache (FR-03 · AC-03)', () => {
  it('returns a cached verification and records hits/misses', () => {
    const cache = createAnchorResultCache();
    const key = buildAnchorCacheKey({
      candidateKeys: ['/p/a.ts\0 1\0 10\0 7'],
      locationKey: buildAnchorLocationKey({ line: 3, column: 5 }),
      projectRoot: '/p',
      rootSource: 'manual-binding',
    });
    expect(cache.get(key)).toBeUndefined();
    cache.set(key, verification(3));
    expect(cache.get(key)).toEqual(verification(3));
    expect(cache.stats()).toEqual({ entries: 1, hits: 1, misses: 1 });
  });

  it('invalidates when the file metadata part of the key changes', () => {
    const cache = createAnchorResultCache();
    const base = {
      locationKey: buildAnchorLocationKey({ line: 3, column: 5 }),
      projectRoot: '/p',
      rootSource: 'manual-binding',
    };
    const before = buildAnchorCacheKey({
      ...base,
      candidateKeys: ['/p/a.ts\0 1\0 10\0 7'],
    });
    const after = buildAnchorCacheKey({
      ...base,
      candidateKeys: ['/p/a.ts\0 1\0 10\0 8'],
    });
    expect(before).not.toBe(after);
    cache.set(before, verification(3));
    expect(cache.get(after)).toBeUndefined();
  });

  it('keys are order-independent for candidate files and include reason/fingerprint', () => {
    const a = buildAnchorCacheKey({
      candidateKeys: ['/p/a.ts\0 1', '/p/b.ts\0 2'],
      locationKey: buildAnchorLocationKey({ line: 1, column: 1 }),
      rootSource: 'unresolved',
    });
    const b = buildAnchorCacheKey({
      candidateKeys: ['/p/b.ts\0 2', '/p/a.ts\0 1'],
      locationKey: buildAnchorLocationKey({ line: 1, column: 1 }),
      rootSource: 'unresolved',
    });
    expect(a).toBe(b);

    const weak = buildAnchorLocationKey({ line: 1, column: 1, fingerprint: { textSnippet: 'x' } });
    const strong = buildAnchorLocationKey({
      line: 1,
      column: 1,
      fingerprint: { textSnippet: 'x', staticClassTokens: ['btn'] },
    });
    expect(weak).not.toBe(strong);
  });

  it('separates cache keys by reason (INT-20261217-182318 AC-08)', () => {
    const base = {
      candidateKeys: ['/p/a.ts\0 1'],
      locationKey: buildAnchorLocationKey({ line: 1, column: 1 }),
      projectRoot: '/p',
      rootSource: 'manual-binding',
    };
    const withoutReason = buildAnchorCacheKey(base);
    const withReason = buildAnchorCacheKey({ ...base, reason: 'no-fingerprint-match' });
    const otherReason = buildAnchorCacheKey({ ...base, reason: 'file-not-found' });
    expect(withoutReason).not.toBe(withReason);
    expect(withReason).not.toBe(otherReason);
  });

  it('evicts the least recently used entry beyond the entry cap', () => {
    const cache = createAnchorResultCache({ maxEntries: 2 });
    cache.set('a', verification(1));
    cache.set('b', verification(2));
    cache.get('a');
    cache.set('c', verification(3));
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toEqual(verification(1));
    expect(cache.get('c')).toEqual(verification(3));
  });

  it('pins the default entry cap (1024) and clears stats', () => {
    expect(ANCHOR_CACHE_MAX_ENTRIES).toBe(1_024);
    const cache = createAnchorResultCache();
    cache.set('a', verification(1));
    cache.clear();
    expect(cache.stats()).toEqual({ entries: 0, hits: 0, misses: 0 });
  });
});
