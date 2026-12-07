import { Layer3DSnapshotSchema } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import {
  FULL_PAGE_MAX_DEPTH,
  FULL_PAGE_MAX_NODES,
  SUBTREE_MAX_DEPTH,
  SUBTREE_MIN_DEPTH,
  buildLayer3DSnapshot,
  markOffscreen,
  normalizeDraftRects,
  truncateDrafts,
  type NodeDraft,
} from './snapshot';

const draft = (overrides: Partial<NodeDraft> & Pick<NodeDraft, 'nodeId'>): NodeDraft => ({
  componentName: overrides.nodeId,
  depth: 0,
  rect: { x: 0, y: 0, width: 10, height: 10 },
  isLibrary: false,
  isLibrarySource: 'heuristic',
  isHost: false,
  parentId: null,
  ...overrides,
});

describe('layer-3d snapshot constants', () => {
  it('matches the spec depth/node caps', () => {
    expect(SUBTREE_MIN_DEPTH).toBe(10);
    expect(SUBTREE_MAX_DEPTH).toBe(40);
    expect(FULL_PAGE_MAX_NODES).toBe(250);
    expect(FULL_PAGE_MAX_DEPTH).toBe(40);
  });
});

describe('normalizeDraftRects', () => {
  it('unions child rects for 0×0/display:contents/Fragment drafts (E-17)', () => {
    const parent = draft({
      nodeId: 'parent',
      rect: null,
      displayContents: true,
    });
    const left = draft({
      nodeId: 'left',
      parentId: 'parent',
      rect: { x: 0, y: 0, width: 10, height: 10 },
    });
    const right = draft({
      nodeId: 'right',
      parentId: 'parent',
      rect: { x: 20, y: 5, width: 10, height: 10 },
    });

    const result = normalizeDraftRects([parent, left, right]);
    const normalized = result.drafts.find((item) => item.nodeId === 'parent');
    expect(normalized?.rect).toEqual({ x: 0, y: 0, width: 30, height: 15 });
    expect(result.excludedIds).toEqual([]);
  });

  it('unions descendants through an intermediate zero-size node', () => {
    const root = draft({ nodeId: 'root', rect: null });
    const middle = draft({
      nodeId: 'middle',
      parentId: 'root',
      rect: { x: 0, y: 0, width: 0, height: 0 },
    });
    const leaf = draft({
      nodeId: 'leaf',
      parentId: 'middle',
      rect: { x: 4, y: 6, width: 2, height: 3 },
    });

    const result = normalizeDraftRects([root, middle, leaf]);
    expect(result.drafts.map((item) => item.nodeId)).toEqual(['root', 'middle', 'leaf']);
    expect(result.drafts[0]?.rect).toEqual({ x: 4, y: 6, width: 2, height: 3 });
  });

  it('excludes rect-less Provider/Context nodes without children (E-17)', () => {
    const provider = draft({ nodeId: 'provider', rect: null });
    const visible = draft({ nodeId: 'visible' });
    const result = normalizeDraftRects([provider, visible]);
    expect(result.excludedIds).toEqual(['provider']);
    expect(result.drafts.map((item) => item.nodeId)).toEqual(['visible']);
  });
});

describe('truncateDrafts / markOffscreen', () => {
  it('cuts by depth and node count and reports truncated', () => {
    const drafts = [
      draft({ nodeId: 'a', depth: 0 }),
      draft({ nodeId: 'b', depth: 1 }),
      draft({ nodeId: 'c', depth: 2 }),
      draft({ nodeId: 'd', depth: 3 }),
    ];
    const byDepth = truncateDrafts(drafts, { maxNodes: 10, maxDepth: 2 });
    expect(byDepth.drafts.map((item) => item.nodeId)).toEqual(['a', 'b', 'c']);
    expect(byDepth.truncated).toBe(true);

    const byNodes = truncateDrafts(drafts, { maxNodes: 2, maxDepth: 10 });
    expect(byNodes.drafts.map((item) => item.nodeId)).toEqual(['a', 'b']);
    expect(byNodes.truncated).toBe(true);
  });

  it('marks nodes outside the viewport', () => {
    const inside = draft({ nodeId: 'in', rect: { x: 10, y: 10, width: 20, height: 20 } });
    const below = draft({ nodeId: 'below', rect: { x: 10, y: 900, width: 20, height: 20 } });
    const marked = markOffscreen([inside, below], { width: 800, height: 600 });
    expect(marked[0]?.isOffscreen).toBe(false);
    expect(marked[1]?.isOffscreen).toBe(true);
  });
});

describe('buildLayer3DSnapshot', () => {
  it('builds a schema-valid snapshot with consistent parent/child links and no base screenshot', () => {
    const root = draft({ nodeId: 'root', componentName: 'App' });
    const child = draft({ nodeId: 'child', componentName: 'Button', parentId: 'root', depth: 1 });
    const snapshot = buildLayer3DSnapshot({
      mode: 'subtree-focus',
      drafts: [root, child],
      viewport: { width: 1280, height: 720, devicePixelRatio: 2 },
      portalGroupIds: ['portal-1', 'portal-1'],
      wrapperClusters: [
        {
          clusterId: 'c1',
          nodeIds: ['root', 'child'],
          rect: { x: 0, y: 0, width: 10, height: 10 },
          expanded: false,
        },
      ],
    });

    expect(Layer3DSnapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(snapshot.baseScreenshotDataUrl).toBeUndefined();
    expect(snapshot.viewportOnlyBase).toBe(true);
    expect(snapshot.snapshotDirty).toBe(false);
    expect(snapshot.portalGroupIds).toEqual(['portal-1']);
    const rootNode = snapshot.nodes.find((node) => node.nodeId === 'root');
    const childNode = snapshot.nodes.find((node) => node.nodeId === 'child');
    expect(rootNode?.childIds).toEqual(['child']);
    expect(childNode?.parentId).toBe('root');
    expect(snapshot.nodes.find((node) => node.nodeId === 'root')?.depth).toBe(0);
  });

  it('drops clusters that reference missing nodes instead of failing validation', () => {
    const root = draft({ nodeId: 'root' });
    const snapshot = buildLayer3DSnapshot({
      mode: 'full-page',
      drafts: [root],
      viewport: { width: 800, height: 600, devicePixelRatio: 1 },
      wrapperClusters: [
        {
          clusterId: 'missing',
          nodeIds: ['ghost', 'root'],
          rect: { x: 0, y: 0, width: 1, height: 1 },
          expanded: true,
        },
      ],
      truncated: true,
    });
    expect(snapshot.wrapperClusters).toEqual([]);
    expect(snapshot.truncated).toBe(true);
  });
});
