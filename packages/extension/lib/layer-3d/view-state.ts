import type { Layer3DViewState } from '@csspicker/shared';
import { clampExplodeGap } from './scene-math';

// FR-14 — 3D 뷰 상태 기본값·병합. SidePanel → 별도 창 초기 상태 전달의 기준 상태다.
// explodeGap 은 §6.7 범위(0~60)로 항상 클램프한다.

export { clampExplodeGap } from './scene-math';

export const DEFAULT_3D_VIEW_STATE: Layer3DViewState = {
  containerMode: 'sidepanel',
  cameraPreset: 'isometric-45',
  selectedNodeId: null,
  explodeGap: 40,
  depthRange: [0, 40],
  wrapperFilter: 'collapsed',
  autoRecaptureOnEdit: true,
  showOffscreenNodes: false,
};

const clampDepth = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;

export const mergeViewState = (
  base: Layer3DViewState,
  patch: Partial<Layer3DViewState>,
): Layer3DViewState => {
  const next: Layer3DViewState = {
    ...base,
    ...patch,
    explodeGap: clampExplodeGap(patch.explodeGap ?? base.explodeGap),
    depthRange: ((): [number, number] => {
      const range = patch.depthRange ?? base.depthRange;
      const min = clampDepth(range[0]);
      const max = clampDepth(range[1]);
      return min <= max ? [min, max] : [max, min];
    })(),
  };
  return next;
};
