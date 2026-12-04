import { afterEach, describe, expect, it } from 'vitest';
import { createMountTree, detachMountTree } from '../testing/synthetic-mount-tree';
import { collectMountedInstances } from './fiber-tree';
import { sourceKeyOfFiber, typeKeyOf } from './source-key';
import { MOUNT_ATTRIBUTE, clearMountStamps, stampTargetKeys } from './stamp';

const trees: Array<ReturnType<typeof createMountTree>> = [];

afterEach(() => {
  for (const tree of trees) {
    detachMountTree(tree);
    for (const element of tree.elements) {
      element.remove();
    }
  }
  trees.length = 0;
  document.body.innerHTML = '';
});

describe('stamp', () => {
  it('stamps every instance token and one component token (AC-05 target set)', () => {
    const tree = createMountTree(document, { rows: 20 });
    trees.push(tree);
    const { instances } = collectMountedInstances(tree.hostRoot);
    const sourceKey = sourceKeyOfFiber(tree.targetRow);
    const typeKey = typeKeyOf(tree.targetRow.type);

    const result = stampTargetKeys({
      instances,
      sourceKey,
      typeKey,
    });

    expect(result.instanceTokens).toHaveLength(20);
    expect(result.componentToken).toMatch(/^c-/);
    expect(result.targetKeySet).toHaveLength(21);
    for (const [index, element] of tree.elements.entries()) {
      const token = result.instanceTokens[index];
      expect(token).toBeDefined();
      expect(element.getAttribute(MOUNT_ATTRIBUTE)).toContain(token ?? '');
    }

    clearMountStamps(document);
    for (const element of tree.elements) {
      expect(element.getAttribute(MOUNT_ATTRIBUTE)).toBeNull();
    }
  });

  it('does nothing when the source key is unresolved', () => {
    const tree = createMountTree(document, { rows: 1 });
    trees.push(tree);
    const { instances } = collectMountedInstances(tree.hostRoot);
    const result = stampTargetKeys({ instances, sourceKey: null, typeKey: null });
    expect(result.targetKeySet).toHaveLength(0);
    expect(result.stampedElements).toBe(0);
  });
});
