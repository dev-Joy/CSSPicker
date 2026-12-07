import { describe, expect, it } from 'vitest';
import { DEFAULT_PICK_LRU_LIMIT, createLruMap } from './lru-map';

describe('createLruMap', () => {
  it('maintains the default limit of 20 and evicts the oldest entry on the 21st insert', () => {
    const cache = createLruMap<string, number>();
    for (let index = 0; index < DEFAULT_PICK_LRU_LIMIT; index += 1) {
      cache.set(`k-${index}`, index);
    }
    expect(cache.size).toBe(20);
    expect(cache.has('k-0')).toBe(true);

    cache.set('k-20', 20);
    expect(cache.size).toBe(20);
    expect(cache.has('k-0')).toBe(false);
    expect(cache.has('k-1')).toBe(true);
    expect(cache.get('k-20')).toBe(20);
  });

  it('refreshes recency on get() so the accessed key survives eviction', () => {
    const cache = createLruMap<string, number>(3);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);

    expect(cache.get('a')).toBe(1);

    cache.set('d', 4);
    expect(cache.size).toBe(3);
    expect(cache.has('a')).toBe(true);
    expect(cache.has('b')).toBe(false);
    expect(cache.has('c')).toBe(true);
    expect(cache.has('d')).toBe(true);
  });

  it('updates existing keys in place without growing size and supports delete/clear', () => {
    const cache = createLruMap<string, number>(2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('a', 10);
    expect(cache.size).toBe(2);
    expect(cache.get('a')).toBe(10);

    cache.set('c', 3);
    expect(cache.has('b')).toBe(false);
    expect(cache.delete('a')).toBe(true);
    expect(cache.size).toBe(1);
    cache.clear();
    expect(cache.size).toBe(0);
  });
});
