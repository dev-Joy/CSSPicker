import { describe, expect, it } from 'vitest';
import { RECT_TOLERANCE_PX, groupWrapperClusters, rectsClose } from './wrapper-grouper';
import type { NodeDraft } from './snapshot';

const rect = (x: number, y = 0, width = 100, height = 40) => ({ x, y, width, height });

const draft = (id: string, isLibrary: boolean, x: number): NodeDraft => ({
  nodeId: id,
  componentName: id,
  depth: 0,
  rect: rect(x),
  isLibrary,
  isLibrarySource: 'heuristic',
  isHost: false,
  parentId: null,
});

describe('rectsClose', () => {
  it('uses ±2px tolerance', () => {
    expect(RECT_TOLERANCE_PX).toBe(2);
    expect(rectsClose(rect(0), rect(2), 2)).toBe(true);
    expect(rectsClose(rect(0), rect(3), 2)).toBe(false);
    expect(rectsClose(null, rect(0))).toBe(false);
  });
});

describe('groupWrapperClusters', () => {
  it('merges consecutive library layers with the same rect (FR-13)', () => {
    const clusters = groupWrapperClusters([
      draft('a', true, 0),
      draft('b', true, 1),
      draft('c', true, 2),
    ]);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.nodeIds).toEqual(['a', 'b', 'c']);
    expect(clusters[0]?.expanded).toBe(false);
  });

  it('splits runs around a user layer instead of collapsing it (E-18)', () => {
    const clusters = groupWrapperClusters([
      draft('a', true, 0),
      draft('b', true, 0),
      draft('user', false, 0),
      draft('c', true, 0),
      draft('d', true, 0),
    ]);
    expect(clusters).toHaveLength(2);
    expect(clusters[0]?.nodeIds).toEqual(['a', 'b']);
    expect(clusters[1]?.nodeIds).toEqual(['c', 'd']);
  });

  it('orders layers by depth before grouping', () => {
    const late = { ...draft('c', true, 0), depth: 2 };
    const early = { ...draft('a', true, 0), depth: 0 };
    const middle = { ...draft('b', true, 0), depth: 1 };
    const clusters = groupWrapperClusters([late, early, middle]);
    expect(clusters[0]?.nodeIds).toEqual(['a', 'b', 'c']);
  });

  it('breaks a run when rect or depth order diverges and ignores singletons', () => {
    const clusters = groupWrapperClusters([
      draft('a', true, 0),
      draft('b', true, 10),
      draft('c', true, 10),
    ]);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.nodeIds).toEqual(['b', 'c']);
  });
});
