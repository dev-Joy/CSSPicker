import { describe, expect, it } from 'vitest';
import {
  Layer3DNodeSchema,
  Layer3DSnapshotSchema,
  Layer3DViewStateSchema,
  ViewerContainerModeSchema,
  WrapperClusterSchema,
} from './layer-3d.js';

const rect = { x: 0, y: 0, width: 100, height: 20 };

const node = {
  nodeId: 'n1',
  componentName: 'Button',
  depth: 0,
  rect,
  isOffscreen: false,
  isLibrary: false,
  isLibrarySource: 'heuristic',
  isHost: false,
  parentId: null,
  childIds: [],
};

describe('Layer3D schemas', () => {
  it('accepts a valid snapshot', () => {
    const result = Layer3DSnapshotSchema.safeParse({
      mode: 'subtree-focus',
      nodes: [node],
      wrapperClusters: [{ clusterId: 'c1', nodeIds: ['n1', 'n2'], rect, expanded: false }],
      portalGroupIds: [],
      viewport: { width: 1280, height: 720, devicePixelRatio: 2 },
      viewportOnlyBase: true,
      truncated: false,
      snapshotDirty: false,
    });
    expect(result.success).toBe(true);
  });

  it('rejects viewportOnlyBase false, negative depth and single-node clusters', () => {
    expect(Layer3DNodeSchema.safeParse({ ...node, depth: -1 }).success).toBe(false);
    expect(
      WrapperClusterSchema.safeParse({ clusterId: 'c', nodeIds: ['n1'], rect, expanded: true })
        .success,
    ).toBe(false);
    expect(
      Layer3DSnapshotSchema.safeParse({
        mode: 'full-page',
        nodes: [],
        wrapperClusters: [],
        portalGroupIds: [],
        viewport: { width: 1, height: 1, devicePixelRatio: 1 },
        viewportOnlyBase: false,
        truncated: false,
        snapshotDirty: false,
      }).success,
    ).toBe(false);
  });

  it('validates view state explodeGap range and depthRange tuple', () => {
    const viewState = {
      containerMode: 'sidepanel',
      cameraPreset: 'isometric-45',
      selectedNodeId: null,
      explodeGap: 24,
      depthRange: [0, 40],
      wrapperFilter: 'collapsed',
      autoRecaptureOnEdit: true,
      showOffscreenNodes: false,
    };
    expect(Layer3DViewStateSchema.safeParse(viewState).success).toBe(true);
    expect(Layer3DViewStateSchema.safeParse({ ...viewState, explodeGap: 61 }).success).toBe(false);
    expect(Layer3DViewStateSchema.safeParse({ ...viewState, depthRange: [0] }).success).toBe(false);
  });

  it('accepts sidepanel/window container modes and rejects overlay/unknown modes', () => {
    const viewState = {
      containerMode: 'window',
      cameraPreset: 'isometric-45',
      selectedNodeId: null,
      explodeGap: 24,
      depthRange: [0, 40],
      wrapperFilter: 'collapsed',
      autoRecaptureOnEdit: true,
      showOffscreenNodes: false,
    };
    expect(ViewerContainerModeSchema.safeParse('sidepanel').success).toBe(true);
    expect(ViewerContainerModeSchema.safeParse('window').success).toBe(true);
    expect(ViewerContainerModeSchema.safeParse('overlay').success).toBe(false);
    expect(ViewerContainerModeSchema.safeParse('popup').success).toBe(false);
    expect(Layer3DViewStateSchema.safeParse(viewState).success).toBe(true);
    expect(
      Layer3DViewStateSchema.safeParse({ ...viewState, containerMode: 'overlay' }).success,
    ).toBe(false);
  });
});
