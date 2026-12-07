import { afterEach, describe, expect, it } from 'vitest';
import {
  LAYER_SELECTION_SOURCES,
  MAX_LAYER_SELECTION_INDEX,
  isLayerSelection,
  parseLayerSelection,
  resolveLayerTarget,
  type LayerSelection,
} from './layer-selection';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('isLayerSelection', () => {
  it('validates source and index boundary values', () => {
    expect(isLayerSelection({ source: 'chain', index: 0 })).toBe(true);
    expect(isLayerSelection({ source: 'chain', index: MAX_LAYER_SELECTION_INDEX - 1 })).toBe(true);
    expect(isLayerSelection({ source: 'stack', index: 0 })).toBe(true);
    expect(isLayerSelection({ source: 'stack', index: 63 })).toBe(true);

    expect(isLayerSelection({ source: 'chain', index: -1 })).toBe(false);
    expect(isLayerSelection({ source: 'chain', index: MAX_LAYER_SELECTION_INDEX })).toBe(false);
    expect(isLayerSelection({ source: 'stack', index: 1.5 })).toBe(false);
    expect(isLayerSelection({ source: 'stack', index: '0' })).toBe(false);
    expect(isLayerSelection({ source: 'stack', index: Number.NaN })).toBe(false);
    expect(isLayerSelection({ source: 'unknown', index: 0 })).toBe(false);
    expect(isLayerSelection(null)).toBe(false);
    expect(isLayerSelection(undefined)).toBe(false);
  });

  it('validates and parses snapshot-node selections (INT-20261206-005146)', () => {
    expect(LAYER_SELECTION_SOURCES).toContain('snapshot-node');
    const valid = { source: 'snapshot-node', snapshotId: 'snap-1', nodeId: 'n-0' };
    expect(isLayerSelection(valid)).toBe(true);
    expect(parseLayerSelection(valid)).toEqual(valid);

    expect(isLayerSelection({ source: 'snapshot-node', snapshotId: '', nodeId: 'n-0' })).toBe(
      false,
    );
    expect(isLayerSelection({ source: 'snapshot-node', snapshotId: 'snap-1', nodeId: '' })).toBe(
      false,
    );
    expect(isLayerSelection({ source: 'snapshot-node', snapshotId: 'snap-1' })).toBe(false);
    expect(parseLayerSelection({ source: 'snapshot-node', nodeId: 'n-0' })).toBeNull();
  });
});

describe('resolveLayerTarget', () => {
  it('resolves chain ancestors including pointer-events:none and overflow ancestors (D-06)', () => {
    const outer = document.createElement('section');
    outer.style.overflow = 'hidden';
    const middle = document.createElement('div');
    middle.style.pointerEvents = 'none';
    const leaf = document.createElement('button');
    middle.append(leaf);
    outer.append(middle);
    document.body.append(outer);

    // elementsFromPoint omits pointer-events:none / clipped ancestors, returning only leaf.
    const elementsAt = () => [leaf];

    expect(
      resolveLayerTarget(
        { selection: { source: 'chain', index: 0 }, point: { x: 10, y: 10 } },
        { doc: document, elementsAt },
      ),
    ).toEqual({ ok: true, element: leaf });

    expect(
      resolveLayerTarget(
        { selection: { source: 'chain', index: 1 }, point: { x: 10, y: 10 } },
        { doc: document, elementsAt },
      ),
    ).toEqual({ ok: true, element: middle });

    expect(
      resolveLayerTarget(
        { selection: { source: 'chain', index: 2 }, point: { x: 10, y: 10 } },
        { doc: document, elementsAt },
      ),
    ).toEqual({ ok: true, element: outer });
  });

  it('falls back to elementAt for chain when elementsAt returns empty', () => {
    const parent = document.createElement('div');
    const child = document.createElement('span');
    parent.append(child);
    document.body.append(parent);

    const resolved = resolveLayerTarget(
      { selection: { source: 'chain', index: 1 }, point: { x: 5, y: 5 } },
      { doc: document, elementsAt: () => [], elementAt: () => child },
    );
    expect(resolved).toEqual({ ok: true, element: parent });
  });

  it('excludes own elements and rejects out-of-range chain indices', () => {
    const overlay = document.createElement('div');
    overlay.setAttribute('data-cp-overlay', '');
    const leaf = document.createElement('button');
    document.body.append(overlay, leaf);

    const isExcluded = (el: Element) => el.hasAttribute('data-cp-overlay');

    expect(
      resolveLayerTarget(
        { selection: { source: 'chain', index: 0 }, point: { x: 1, y: 1 } },
        { doc: document, elementsAt: () => [overlay, leaf], isExcluded },
      ),
    ).toEqual({ ok: true, element: leaf });

    // Exceeding document root returns out-of-range
    expect(
      resolveLayerTarget(
        { selection: { source: 'chain', index: 10 }, point: { x: 1, y: 1 } },
        { doc: document, elementsAt: () => [leaf], isExcluded },
      ),
    ).toEqual({ ok: false, reason: 'out-of-range' });

    // Excluded ancestor along parentElement returns out-of-range
    const excludedParent = document.createElement('div');
    excludedParent.setAttribute('data-cp-overlay', '');
    const inner = document.createElement('span');
    excludedParent.append(inner);
    document.body.append(excludedParent);
    expect(
      resolveLayerTarget(
        { selection: { source: 'chain', index: 1 }, point: { x: 1, y: 1 } },
        { doc: document, elementsAt: () => [inner], isExcluded },
      ),
    ).toEqual({ ok: false, reason: 'out-of-range' });
  });

  it('resolves stack candidates excluding own elements and rejects out-of-range / empty', () => {
    const overlay = document.createElement('div');
    overlay.setAttribute('data-cp-overlay', '');
    const top = document.createElement('button');
    const under = document.createElement('div');
    document.body.append(overlay, top, under);

    const isExcluded = (el: Element) => el.hasAttribute('data-cp-overlay');

    expect(
      resolveLayerTarget(
        { selection: { source: 'stack', index: 1 }, point: { x: 8, y: 8 } },
        { doc: document, elementsAt: () => [overlay, top, under], isExcluded },
      ),
    ).toEqual({ ok: true, element: under });

    expect(
      resolveLayerTarget(
        { selection: { source: 'stack', index: 2 }, point: { x: 8, y: 8 } },
        { doc: document, elementsAt: () => [overlay, top, under], isExcluded },
      ),
    ).toEqual({ ok: false, reason: 'out-of-range' });

    expect(
      resolveLayerTarget(
        { selection: { source: 'stack', index: 0 }, point: { x: 8, y: 8 } },
        { doc: document, elementsAt: () => [overlay], isExcluded },
      ),
    ).toEqual({ ok: false, reason: 'target-not-found' });
  });

  it('returns invalid-index and missing-point for malformed inputs', () => {
    expect(
      resolveLayerTarget(
        {
          selection: { source: 'chain', index: -1 } as LayerSelection,
          point: { x: 1, y: 1 },
        },
        { doc: document },
      ),
    ).toEqual({ ok: false, reason: 'invalid-index' });

    expect(
      resolveLayerTarget({ selection: { source: 'chain', index: 0 } }, { doc: document }),
    ).toEqual({ ok: false, reason: 'missing-point' });
  });

  it('resolves snapshot-node without coordinates and rejects disconnected elements', () => {
    const el = document.createElement('div');
    document.body.append(el);
    let elementsAtCalled = false;

    expect(
      resolveLayerTarget(
        {
          selection: { source: 'snapshot-node', snapshotId: 'snap-1', nodeId: 'n-1' },
        },
        {
          doc: document,
          elementsAt: () => {
            elementsAtCalled = true;
            return [];
          },
          resolveSnapshotNode: (snapshotId, nodeId) =>
            snapshotId === 'snap-1' && nodeId === 'n-1' ? el : null,
        },
      ),
    ).toEqual({ ok: true, element: el });
    expect(elementsAtCalled).toBe(false);

    el.remove();
    expect(
      resolveLayerTarget(
        {
          selection: { source: 'snapshot-node', snapshotId: 'snap-1', nodeId: 'n-1' },
        },
        {
          doc: document,
          resolveSnapshotNode: () => el,
        },
      ),
    ).toEqual({ ok: false, reason: 'target-not-found' });
  });
});
