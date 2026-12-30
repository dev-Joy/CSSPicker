import { afterEach, describe, expect, it } from 'vitest';
import { createMountTree, detachMountTree } from '../testing/synthetic-mount-tree';
import { sourceKeyOfFiber, typeKeyOf } from './source-key';
import {
  ascendHostRoot,
  collectMountedInstances,
  collectMountedInstancesFromRoots,
  countInstancesBySourceKey,
  firstHostElementOf,
  hostRootsOf,
  instancesOfType,
  nearestComponentOf,
} from './fiber-tree';

const trees: Array<ReturnType<typeof createMountTree>> = [];

afterEach(() => {
  for (const tree of trees) {
    detachMountTree(tree);
    for (const element of tree.elements) {
      element.remove();
    }
  }
  trees.length = 0;
});

describe('fiber tree', () => {
  it('collects mounted instances from the HostRoot (read-only traversal)', () => {
    const tree = createMountTree(document, { rows: 20 });
    trees.push(tree);
    const scan = collectMountedInstances(tree.hostRoot);
    expect(scan.truncated).toBe(false);
    expect(scan.instances).toHaveLength(22); // App + List + Row x20
    expect(countInstancesBySourceKey(scan.instances, sourceKeyOfFiber(tree.targetRow) ?? '')).toBe(
      20,
    );
  });

  it('counts exactly 20 .map() rows sharing one source key (AC-05)', () => {
    const tree = createMountTree(document, { rows: 20 });
    trees.push(tree);
    const scan = collectMountedInstances(tree.hostRoot);
    const sourceKey = sourceKeyOfFiber(tree.targetRow);
    expect(sourceKey).not.toBeNull();
    expect(countInstancesBySourceKey(scan.instances, sourceKey ?? '')).toBe(20);
    expect(scan.instances.filter((instance) => instance.name === 'Row')).toHaveLength(20);
  });

  it('traverses without writing to the DOM or Fiber nodes (NFR-02·AC-05)', () => {
    const tree = createMountTree(document, { rows: 20 });
    trees.push(tree);
    const htmlBefore = document.body.innerHTML;
    const attributesBefore = tree.elements.map((element) => element.getAttributeNames());
    const childBefore = tree.targetRow.child;
    const siblingBefore = tree.targetRow.sibling;
    const keysBefore = Object.keys(tree.targetRow);

    collectMountedInstances(tree.hostRoot);

    expect(document.body.innerHTML).toBe(htmlBefore);
    expect(tree.elements.map((element) => element.getAttributeNames())).toEqual(attributesBefore);
    expect(tree.targetRow.child).toBe(childBefore);
    expect(tree.targetRow.sibling).toBe(siblingBefore);
    expect(Object.keys(tree.targetRow)).toEqual(keysBefore);
  });

  it('marks the scan truncated when the traversal cap is exceeded', () => {
    const tree = createMountTree(document, { rows: 20 });
    trees.push(tree);
    expect(collectMountedInstances(tree.hostRoot, 5).truncated).toBe(true);
  });

  it('groups instances by Fiber type', () => {
    const tree = createMountTree(document, { rows: 20 });
    trees.push(tree);
    const scan = collectMountedInstances(tree.hostRoot);
    expect(instancesOfType(scan.instances, typeKeyOf(tree.targetRow.type) ?? '')).toHaveLength(20);
  });

  it('finds React roots from DOM fiber keys and ascends to the HostRoot', () => {
    const tree = createMountTree(document, { rows: 3 });
    trees.push(tree);
    expect(hostRootsOf(document)).toContain(tree.hostRoot);
    expect(ascendHostRoot(tree.targetHostFiber)).toBe(tree.hostRoot);
  });

  it('deduplicates alternate and current HostRoots sharing one FiberRootNode to current only', () => {
    const alternateTree = createMountTree(document, { rows: 3 });
    const currentTree = createMountTree(document, { rows: 3 });
    trees.push(alternateTree, currentTree);

    const fiberRootNode = { current: currentTree.hostRoot };
    alternateTree.hostRoot.stateNode = fiberRootNode;
    currentTree.hostRoot.stateNode = fiberRootNode;

    const roots = hostRootsOf(document);
    expect(roots).toEqual([currentTree.hostRoot]);

    const scan = collectMountedInstancesFromRoots(roots);
    const sourceKey = sourceKeyOfFiber(currentTree.targetRow);
    expect(sourceKey).not.toBeNull();
    expect(countInstancesBySourceKey(scan.instances, sourceKey ?? '')).toBe(3);
  });

  it('preserves mock HostRoots whose stateNode lacks a valid current HostRoot', () => {
    const treeWithoutCurrent = createMountTree(document, { rows: 2 });
    treeWithoutCurrent.hostRoot.stateNode = { current: null };
    trees.push(treeWithoutCurrent);

    expect(hostRootsOf(document)).toEqual([treeWithoutCurrent.hostRoot]);
  });

  it('resolves the nearest component and its first host element', () => {
    const tree = createMountTree(document, { rows: 2 });
    trees.push(tree);
    expect(nearestComponentOf(tree.targetHostFiber)).toBe(tree.targetRow);
    expect(firstHostElementOf(tree.targetRow)).toBe(tree.targetElement);
  });
});
