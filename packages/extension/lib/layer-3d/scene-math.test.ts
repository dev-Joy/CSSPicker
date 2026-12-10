import { describe, expect, it } from 'vitest';
import { DEFAULT_3D_VIEW_STATE } from './view-state';
import { create3DNode, create3DSnapshot } from '../testing/layer-3d';
import {
  CAMERA_PRESETS,
  EXPLODE_GAP_RANGE,
  billboardTransformOf,
  clampExplodeGap,
  composeSceneTransform,
  filterVisibleLayerNodes,
  fitScaleOf,
  inDepthRange,
  portalBandZOf,
  sceneTransformOf,
  spotlightOpacityOf,
  translateZOf,
} from './scene-math';

describe('camera presets (§6.7)', () => {
  it('exposes the three fixed presets', () => {
    expect(CAMERA_PRESETS['isometric-45']).toEqual({ rotateX: 55, rotateZ: -45 });
    expect(CAMERA_PRESETS['top-down-2d']).toEqual({ rotateX: 0, rotateZ: 0 });
    expect(CAMERA_PRESETS['side-explode']).toEqual({ rotateX: 75, rotateZ: -15 });
  });

  it('composes scene transform with camera, pan and zoom', () => {
    const transform = sceneTransformOf('isometric-45', 1.5, { x: 12, y: -8 });
    expect(transform).toContain('rotateX(55deg) rotateZ(-45deg)');
    expect(transform).toContain('translate3d(12px, -8px, 0)');
    expect(transform).toContain('scale(1.5)');
  });

  it('composes scene transform with optional extraRotation', () => {
    expect(composeSceneTransform('isometric-45', 1.25, { x: 10, y: -5 })).toBe(
      sceneTransformOf('isometric-45', 1.25, { x: 10, y: -5 }),
    );
    const rotated = composeSceneTransform(
      'isometric-45',
      1.25,
      { x: 10, y: -5 },
      { rotateX: 12, rotateZ: -18 },
    );
    expect(rotated).toBe(
      'rotateX(55deg) rotateZ(-45deg) translate3d(10px, -5px, 0) scale(1.25) rotateX(12deg) rotateZ(-18deg)',
    );
  });

  it('inverts camera rotation for billboard labels (E-19)', () => {
    expect(billboardTransformOf('isometric-45')).toBe('rotateZ(45deg) rotateX(-55deg)');
    expect(billboardTransformOf({ rotateX: 75, rotateZ: -15 })).toBe(
      'rotateZ(15deg) rotateX(-75deg)',
    );
  });
});

describe('depth math', () => {
  it('translates by depth * explodeGap', () => {
    expect(translateZOf(5, 24)).toBe(120);
    expect(translateZOf(0, 60)).toBe(0);
  });

  it('places portal groups above the max base depth', () => {
    expect(portalBandZOf(10, 1, 24)).toBe(312);
    expect(portalBandZOf(0, 0, 24)).toBe(48);
  });

  it('clamps explode gap into 0~60', () => {
    expect(EXPLODE_GAP_RANGE).toEqual([0, 60]);
    expect(clampExplodeGap(-5)).toBe(0);
    expect(clampExplodeGap(65)).toBe(60);
    expect(clampExplodeGap(Number.NaN)).toBe(0);
    expect(clampExplodeGap(24)).toBe(24);
  });

  it('computes spotlight opacity and depth range membership', () => {
    expect(spotlightOpacityOf(true)).toBe(1);
    expect(spotlightOpacityOf(false)).toBe(0.55);
    expect(inDepthRange(10, [0, 40])).toBe(true);
    expect(inDepthRange(41, [0, 40])).toBe(false);
    expect(inDepthRange(2, [5, 10])).toBe(false);
  });
});

describe('filterVisibleLayerNodes', () => {
  const sampleSnapshot = create3DSnapshot({
    nodes: [
      create3DNode({ nodeId: 'n0', depth: 0 }),
      create3DNode({ nodeId: 'w1', depth: 1, isLibrary: true }),
      create3DNode({ nodeId: 'w2', depth: 2, isLibrary: true }),
      create3DNode({ nodeId: 'n3', depth: 3 }),
      create3DNode({ nodeId: 'p1', depth: 8, portalGroupId: 'portal-1' }),
      create3DNode({ nodeId: 'off', depth: 2, isOffscreen: true }),
    ],
    wrapperClusters: [
      {
        clusterId: 'c1',
        nodeIds: ['w1', 'w2'],
        rect: { x: 0, y: 0, width: 100, height: 100 },
        expanded: false,
      },
    ],
    portalGroupIds: ['portal-1'],
  });

  it('filters collapsed wrappers, offscreen nodes, and computes maxBaseDepth excluding portals', () => {
    const result = filterVisibleLayerNodes(sampleSnapshot, {
      ...DEFAULT_3D_VIEW_STATE,
      depthRange: [0, 40],
      wrapperFilter: 'collapsed',
      showOffscreenNodes: false,
    });
    expect(result.visibleNodes.map((n) => n.nodeId)).toEqual(['n0', 'w1', 'n3', 'p1']);
    expect(result.clusterCounts.get('w1')).toBe(2);
    expect(result.maxBaseDepth).toBe(3);
  });

  it('keeps all wrapper nodes when expanded and filters by depthRange', () => {
    const result = filterVisibleLayerNodes(sampleSnapshot, {
      ...DEFAULT_3D_VIEW_STATE,
      depthRange: [1, 2],
      wrapperFilter: 'expanded',
      showOffscreenNodes: true,
    });
    expect(result.visibleNodes.map((n) => n.nodeId)).toEqual(['w1', 'w2', 'off']);
    expect(result.clusterCounts.size).toBe(0);
    expect(result.maxBaseDepth).toBe(2);
  });
});

describe('fitScaleOf (INT-20261209-165953 FR-07)', () => {
  it('fits the viewport into the stage with a margin and caps at 1', () => {
    expect(fitScaleOf({ width: 640, height: 450 }, { width: 1280, height: 900 })).toBeCloseTo(0.45);
    expect(fitScaleOf({ width: 640, height: 900 }, { width: 1280, height: 900 }, 1)).toBe(0.5);
    expect(fitScaleOf({ width: 4000, height: 4000 }, { width: 1280, height: 900 })).toBe(1);
  });

  it('clamps to 0.1 and returns 1 for non-finite or non-positive inputs', () => {
    expect(fitScaleOf({ width: 10, height: 10 }, { width: 1280, height: 900 })).toBe(0.1);
    expect(fitScaleOf({ width: 0, height: 400 }, { width: 1280, height: 900 })).toBe(1);
    expect(fitScaleOf({ width: 400, height: 400 }, { width: Number.NaN, height: 900 })).toBe(1);
    expect(fitScaleOf({ width: 400, height: 400 }, { width: 1280, height: -1 })).toBe(1);
    expect(
      fitScaleOf({ width: Number.POSITIVE_INFINITY, height: 400 }, { width: 1280, height: 900 }),
    ).toBe(1);
  });
});
