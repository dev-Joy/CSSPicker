import { afterEach, describe, expect, it } from 'vitest';
import { createPortalTree } from '../testing/synthetic-portal';
import { collectPortalBoundaries } from './portal';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('portal boundaries (A3)', () => {
  it('marks the component chain index that crosses a HostPortal', () => {
    const tree = createPortalTree(document);
    const scan = collectPortalBoundaries(tree.targetFiber);
    expect(tree.componentNames.slice(0, 3)).toEqual(['MuiButtonBase', 'DeleteModal', 'OrdersPage']);
    expect(scan.boundaryIndexes).toEqual([2]);
    expect(scan.boundaries).toHaveLength(1);
    expect(scan.boundaries[0]?.portalGroupId).toMatch(/^portal-/);
  });

  it('assigns a unique portalGroupId to each nested portal boundary', () => {
    const tree = createPortalTree(document, { nested: true });
    const scan = collectPortalBoundaries(tree.targetFiber);
    expect(scan.boundaryIndexes).toEqual([2, 3]);
    expect(scan.boundaries).toHaveLength(2);
    const ids = new Set(scan.boundaries.map((boundary) => boundary.portalGroupId));
    expect(ids.size).toBe(2);
  });

  it('returns empty scan for non-React / missing fibers', () => {
    expect(collectPortalBoundaries(null)).toEqual({ boundaryIndexes: [], boundaries: [] });
  });
});
