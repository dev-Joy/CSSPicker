import type { Layer3DNode } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  attachFiber,
  createComponentFiber,
  createHostFiber,
  type MutableFiber,
} from '../testing/synthetic-fiber';
import { FULL_PAGE_MAX_NODES } from '../layer-3d/snapshot';
import { nearestComponentOf } from './fiber-tree';
import { collectLayer3DSnapshot } from './snapshot-3d';

const USER_SOURCE = (name: string) => ({
  fileName: `/repo/src/${name}.tsx`,
  lineNumber: 10,
  columnNumber: 3,
});

const LIBRARY_SOURCE = {
  fileName: '/repo/node_modules/@mui/material/Box/Box.js',
  lineNumber: 120,
  columnNumber: 5,
};

const rect = (x: number, y: number, width: number, height: number): DOMRect =>
  ({
    x,
    y,
    left: x,
    top: y,
    width,
    height,
    right: x + width,
    bottom: y + height,
    toJSON: () => ({}),
  }) as DOMRect;

const setRect = (element: Element, x: number, y: number, width: number, height: number): void => {
  element.getBoundingClientRect = () => rect(x, y, width, height);
};

type AncestorChain = {
  readonly fibers: MutableFiber[];
  readonly focus: MutableFiber;
};

const createAncestorChain = (count: number): AncestorChain => {
  const fibers: MutableFiber[] = [];
  for (let index = 0; index < count; index += 1) {
    const fiber = createComponentFiber(`Ancestor${index}`, {
      source: USER_SOURCE(`Ancestor${index}`),
    });
    fibers.push(fiber);
  }
  for (let index = 1; index < fibers.length; index += 1) {
    const child = fibers[index];
    const parent = fibers[index - 1];
    if (child !== undefined && parent !== undefined) {
      child.return = parent;
    }
  }
  const focus = fibers[fibers.length - 1];
  if (focus === undefined) {
    throw new Error('ancestor chain requires at least one fiber');
  }
  return { fibers, focus };
};

const mountTree = (): {
  readonly chain: AncestorChain;
  readonly button: HTMLButtonElement;
  readonly buttonHost: MutableFiber;
  readonly leaf: MutableFiber;
  readonly leafElement: HTMLDivElement;
} => {
  const chain = createAncestorChain(12);
  const button = document.createElement('button');
  button.className = 'root';
  document.body.append(button);
  setRect(button, 5, 6, 100, 40);

  const buttonHost = createHostFiber(button, { source: USER_SOURCE('Button') });
  buttonHost.return = chain.focus;
  buttonHost._debugOwner = chain.focus;
  chain.focus.child = buttonHost;
  attachFiber(button, buttonHost, '__reactFiber$');

  const leafElement = document.createElement('div');
  leafElement.className = 'outline';
  button.append(leafElement);
  setRect(leafElement, 10, 12, 20, 8);

  const leaf = createComponentFiber('Leaf', { source: USER_SOURCE('Leaf') });
  leaf.return = buttonHost;
  leaf._debugOwner = buttonHost;
  buttonHost.child = leaf;

  const leafHost = createHostFiber(leafElement, { source: USER_SOURCE('Leaf') });
  leafHost.return = leaf;
  leafHost._debugOwner = leaf;
  leaf.child = leafHost;
  attachFiber(leafElement, leafHost, '__reactFiber$');

  const slotElement = document.createElement('span');
  slotElement.className = 'slot';
  leafElement.append(slotElement);
  setRect(slotElement, 12, 14, 6, 4);
  const slotHost = createHostFiber(slotElement);
  slotHost.return = leafHost;
  slotHost._debugOwner = leafHost;
  leafHost.child = slotHost;
  attachFiber(slotElement, slotHost, '__reactFiber$');

  return { chain, button, buttonHost, leaf, leafElement };
};

const nodeById = (nodes: readonly Layer3DNode[], id: string): Layer3DNode | undefined =>
  nodes.find((node) => node.nodeId === id);

afterEach(() => {
  document.body.innerHTML = '';
});

describe('collectLayer3DSnapshot — subtree focus (FR-12)', () => {
  it('collects ancestors 10~40 deep without mutating the page DOM', () => {
    const { chain, button } = mountTree();
    const htmlBefore = document.body.innerHTML;

    const snapshot = collectLayer3DSnapshot({
      doc: document,
      win: { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 2 },
      fiber: chain.focus,
      mode: 'subtree-focus',
    });

    expect(document.body.innerHTML).toBe(htmlBefore);
    expect(snapshot.mode).toBe('subtree-focus');
    expect(snapshot.viewport).toEqual({ width: 1280, height: 720, devicePixelRatio: 2 });
    expect(snapshot.viewportOnlyBase).toBe(true);
    expect(snapshot.snapshotDirty).toBe(false);
    expect(snapshot.baseScreenshotDataUrl).toBeUndefined();

    const focusNode = snapshot.nodes.find(
      (node) => node.reactTarget !== undefined && node.componentName === 'Ancestor11',
    );
    expect(focusNode).toBeDefined();
    expect(focusNode?.depth).toBeGreaterThanOrEqual(10);
    expect(focusNode?.depth).toBeLessThanOrEqual(40);
    expect(focusNode?.reactTarget?.slotSelector).toBe(':scope');
    expect(Math.max(...snapshot.nodes.map((node) => node.depth))).toBeLessThanOrEqual(40);
    expect(button.isConnected).toBe(true);
  });

  it('keeps parent/child links consistent and a file:line:column source hint', () => {
    const { chain } = mountTree();
    const snapshot = collectLayer3DSnapshot({
      doc: document,
      win: { innerWidth: 800, innerHeight: 600 },
      fiber: chain.focus,
      mode: 'subtree-focus',
    });

    for (const node of snapshot.nodes) {
      if (node.parentId !== null) {
        expect(nodeById(snapshot.nodes, node.parentId)?.childIds).toContain(node.nodeId);
      }
      for (const childId of node.childIds) {
        expect(nodeById(snapshot.nodes, childId)?.parentId).toBe(node.nodeId);
      }
    }
    const withHint = snapshot.nodes.find((node) => node.sourceHint !== undefined);
    expect(withHint?.sourceHint).toMatch(/:\d+:\d+$/);
  });

  it('marks node_modules layers as library heuristics (FR-12)', () => {
    const { chain } = mountTree();
    const libraryFiber = chain.fibers[2];
    if (libraryFiber !== undefined) {
      libraryFiber._debugSource = LIBRARY_SOURCE;
    }
    const snapshot = collectLayer3DSnapshot({
      doc: document,
      win: { innerWidth: 800, innerHeight: 600 },
      fiber: chain.focus,
      mode: 'subtree-focus',
    });
    const libraryNode = snapshot.nodes.find((node) => node.componentName === 'Ancestor2');
    expect(libraryNode?.isLibrary).toBe(true);
    expect(libraryNode?.isLibrarySource).toBe('heuristic');
  });

  it('honors an isLibrarySourceOf override', () => {
    const { chain } = mountTree();
    const snapshot = collectLayer3DSnapshot({
      doc: document,
      win: { innerWidth: 800, innerHeight: 600 },
      fiber: chain.focus,
      mode: 'subtree-focus',
      isLibrarySourceOf: (hint) => hint?.includes('Ancestor') === true,
    });
    expect(snapshot.nodes.some((node) => node.isLibrary)).toBe(true);
  });

  it('attaches a non-scope slotSelector to host slots', () => {
    const { chain } = mountTree();
    const snapshot = collectLayer3DSnapshot({
      doc: document,
      win: { innerWidth: 800, innerHeight: 600 },
      fiber: chain.focus,
      mode: 'subtree-focus',
    });
    const slotHost = snapshot.nodes.find((node) => node.componentName === 'span');
    expect(slotHost?.slotSelector).toBe(':scope > span.slot');
  });

  it('caps the ancestor branch at 40 layers', () => {
    const chain = createAncestorChain(45);
    const button = document.createElement('button');
    document.body.append(button);
    setRect(button, 0, 0, 10, 10);
    const host = createHostFiber(button);
    host.return = chain.focus;
    host._debugOwner = chain.focus;
    chain.focus.child = host;
    attachFiber(button, host, '__reactFiber$');

    const snapshot = collectLayer3DSnapshot({
      doc: document,
      win: { innerWidth: 800, innerHeight: 600 },
      fiber: chain.focus,
      mode: 'subtree-focus',
    });
    expect(Math.max(...snapshot.nodes.map((node) => node.depth))).toBe(40);
    expect(snapshot.truncated).toBe(true);
    expect(nearestComponentOf(host)).toBe(chain.focus);
  });
});

describe('collectLayer3DSnapshot — rect normalization & portal (E-17)', () => {
  it('repairs display:contents/0×0 nodes with the union of child rects', () => {
    const row = createComponentFiber('Row', { source: USER_SOURCE('Row') });
    const contents = document.createElement('div');
    contents.className = 'contents';
    contents.style.display = 'contents';
    document.body.append(contents);
    setRect(contents, 0, 0, 0, 0);

    const contentsHost = createHostFiber(contents, { source: USER_SOURCE('Row') });
    contentsHost.return = row;
    contentsHost._debugOwner = row;
    row.child = contentsHost;
    attachFiber(contents, contentsHost, '__reactFiber$');

    const left = document.createElement('span');
    left.className = 'left';
    document.body.append(left);
    setRect(left, 0, 0, 10, 10);
    const right = document.createElement('span');
    right.className = 'right';
    document.body.append(right);
    setRect(right, 20, 5, 10, 10);

    const leftHost = createHostFiber(left);
    leftHost.return = contentsHost;
    leftHost._debugOwner = contentsHost;
    const rightHost = createHostFiber(right);
    rightHost.return = contentsHost;
    rightHost._debugOwner = contentsHost;
    contentsHost.child = leftHost;
    leftHost.sibling = rightHost;
    attachFiber(left, leftHost, '__reactFiber$');
    attachFiber(right, rightHost, '__reactFiber$');

    const snapshot = collectLayer3DSnapshot({
      doc: document,
      win: { innerWidth: 800, innerHeight: 600 },
      fiber: row,
      mode: 'subtree-focus',
    });
    const contentsNode = snapshot.nodes.find((node) => node.componentName === 'div');
    expect(contentsNode?.rect).toEqual({ x: 0, y: 0, width: 30, height: 15 });
    expect(snapshot.nodes.filter((node) => node.componentName === 'span')).toHaveLength(2);
  });

  it('assigns a portal Z-band group id and marks the portal root (A3)', () => {
    const row = createComponentFiber('Row', { source: USER_SOURCE('Row') });
    const rootElement = document.createElement('div');
    document.body.append(rootElement);
    setRect(rootElement, 0, 0, 40, 20);
    const rootHost = createHostFiber(rootElement);
    rootHost.return = row;
    rootHost._debugOwner = row;
    row.child = rootHost;
    attachFiber(rootElement, rootHost, '__reactFiber$');

    const portal = createComponentFiber('Portal');
    portal.tag = 4;
    portal.return = rootHost;
    rootHost.child = portal;

    const portalTarget = document.createElement('div');
    portalTarget.className = 'dialog';
    document.body.append(portalTarget);
    setRect(portalTarget, 100, 100, 200, 100);
    const portalHost = createHostFiber(portalTarget);
    portalHost.return = portal;
    portal.child = portalHost;
    attachFiber(portalTarget, portalHost, '__reactFiber$');

    const snapshot = collectLayer3DSnapshot({
      doc: document,
      win: { innerWidth: 800, innerHeight: 600 },
      fiber: row,
      mode: 'subtree-focus',
    });
    const portalNode = snapshot.nodes.find((node) => node.componentName === 'Portal');
    expect(portalNode?.isPortalRoot).toBe(true);
    expect(portalNode?.portalGroupId).toBeDefined();
    expect(snapshot.portalGroupIds).toContain(portalNode?.portalGroupId);
    const dialogNode = snapshot.nodes.find(
      (node) => node.componentName === 'div' && node.rect.x === 100,
    );
    expect(dialogNode?.portalGroupId).toBe(portalNode?.portalGroupId);
  });
});

describe('collectLayer3DSnapshot — full page (FR-12)', () => {
  it('truncates at 250 nodes and keeps the DOM unchanged', () => {
    const hostRoot = createComponentFiber('HostRoot');
    hostRoot.tag = 3;
    let first: MutableFiber | null = null;
    let previous: MutableFiber | null = null;
    for (let index = 0; index < 300; index += 1) {
      const element = document.createElement('div');
      element.className = `row-${index}`;
      document.body.append(element);
      setRect(element, index, 0, 10, 10);
      const host = createHostFiber(element);
      host.return = hostRoot;
      attachFiber(element, host, '__reactFiber$');
      if (first === null) {
        first = host;
      }
      if (previous !== null) {
        previous.sibling = host;
      }
      previous = host;
    }
    if (first !== null) {
      hostRoot.child = first;
    }
    const htmlBefore = document.body.innerHTML;

    const snapshot = collectLayer3DSnapshot({
      doc: document,
      win: { innerWidth: 1024, innerHeight: 768 },
      fiber: first,
      mode: 'full-page',
    });

    expect(document.body.innerHTML).toBe(htmlBefore);
    expect(snapshot.nodes).toHaveLength(250);
    expect(snapshot.truncated).toBe(true);
  });

  it('caps full-page depth at 40', () => {
    const hostRoot = createComponentFiber('HostRoot');
    hostRoot.tag = 3;
    let parent = hostRoot;
    for (let depth = 0; depth < 45; depth += 1) {
      const element = document.createElement('div');
      document.body.append(element);
      setRect(element, 0, 0, 10, 10);
      const host = createHostFiber(element);
      host.return = parent;
      parent.child = host;
      attachFiber(element, host, '__reactFiber$');
      parent = host;
    }

    const snapshot = collectLayer3DSnapshot({
      doc: document,
      win: { innerWidth: 800, innerHeight: 600 },
      fiber: hostRoot.child ?? null,
      mode: 'full-page',
    });
    expect(Math.max(...snapshot.nodes.map((node) => node.depth))).toBeLessThanOrEqual(40);
    expect(snapshot.truncated).toBe(true);
  });

  it('returns an empty snapshot instead of crashing for non-React pages (E-15)', () => {
    const snapshot = collectLayer3DSnapshot({
      doc: document,
      win: { innerWidth: 800, innerHeight: 600 },
      fiber: null,
      mode: 'subtree-focus',
    });
    expect(snapshot.nodes).toEqual([]);
    expect(snapshot.mode).toBe('subtree-focus');
  });

  it('clamps full-page maxNodes to FULL_PAGE_MAX_NODES (NEW-04)', () => {
    const hostRoot = createHostFiber(document.body, { source: USER_SOURCE('Root') });
    const rootFiber = {
      tag: 3,
      type: null,
      elementType: null,
      child: hostRoot,
      sibling: null,
      return: null,
      stateNode: null,
    } as unknown as MutableFiber;
    hostRoot.return = rootFiber;
    attachFiber(document.body, hostRoot, '__reactFiber$');

    let previous = hostRoot;
    for (let index = 0; index < FULL_PAGE_MAX_NODES + 50; index += 1) {
      const element = document.createElement('div');
      document.body.append(element);
      setRect(element, index, index, 10, 10);
      const host = createHostFiber(element);
      host.return = hostRoot;
      previous.sibling = host;
      previous = host;
    }

    const snapshot = collectLayer3DSnapshot({
      doc: document,
      win: { innerWidth: 800, innerHeight: 600 },
      fiber: hostRoot,
      mode: 'full-page',
      maxNodes: FULL_PAGE_MAX_NODES * 10,
    });
    expect(snapshot.nodes.length).toBeLessThanOrEqual(FULL_PAGE_MAX_NODES);
    expect(snapshot.nodes.length).toBeGreaterThan(FULL_PAGE_MAX_NODES - 5);
    expect(snapshot.nodes.length).toBeLessThan(FULL_PAGE_MAX_NODES + 50);
  });
});
