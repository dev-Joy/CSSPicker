import { Layer3DViewStateSchema } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_3D_VIEW_STATE, clampExplodeGap, mergeViewState } from './view-state';

describe('DEFAULT_3D_VIEW_STATE', () => {
  it('matches the shared schema and spec defaults', () => {
    expect(Layer3DViewStateSchema.safeParse(DEFAULT_3D_VIEW_STATE).success).toBe(true);
    expect(DEFAULT_3D_VIEW_STATE).toEqual({
      containerMode: 'sidepanel',
      cameraPreset: 'isometric-45',
      selectedNodeId: null,
      explodeGap: 24,
      depthRange: [0, 40],
      wrapperFilter: 'collapsed',
      autoRecaptureOnEdit: true,
      showOffscreenNodes: false,
    });
  });
});

describe('mergeViewState', () => {
  it('merges patches and clamps explodeGap/depthRange', () => {
    const merged = mergeViewState(DEFAULT_3D_VIEW_STATE, {
      cameraPreset: 'side-explode',
      selectedNodeId: 'node-1',
      explodeGap: 120,
      depthRange: [50, 5],
    });
    expect(merged.cameraPreset).toBe('side-explode');
    expect(merged.selectedNodeId).toBe('node-1');
    expect(merged.explodeGap).toBe(60);
    expect(merged.depthRange).toEqual([5, 50]);
    expect(merged.containerMode).toBe('sidepanel');
  });

  it('keeps the base value when a patch omits explodeGap', () => {
    const merged = mergeViewState(
      { ...DEFAULT_3D_VIEW_STATE, explodeGap: 40 },
      { wrapperFilter: 'expanded' },
    );
    expect(merged.explodeGap).toBe(40);
    expect(merged.wrapperFilter).toBe('expanded');
  });

  it('re-exports clampExplodeGap', () => {
    expect(clampExplodeGap(100)).toBe(60);
  });
});
