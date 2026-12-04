import type { CameraPreset } from '@csspicker/shared';

// FR-13·§6.7 — 3D Scene 카메라·깊이·Portal 밴드·Billboard·Spotlight 계산(순수 로직).
// 원본 페이지 DOM 에 perspective/transform 을 주입하지 않는다 — Scene 컨테이너 전용 값이다.

export type CameraAngles = {
  readonly rotateX: number;
  readonly rotateZ: number;
};

export const CAMERA_PRESETS: Record<CameraPreset, CameraAngles> = {
  'isometric-45': { rotateX: 55, rotateZ: -45 },
  'top-down-2d': { rotateX: 0, rotateZ: 0 },
  'side-explode': { rotateX: 75, rotateZ: -15 },
};

export const EXPLODE_GAP_RANGE = [0, 60] as const;

export type PanOffset = {
  readonly x: number;
  readonly y: number;
};

export const translateZOf = (depth: number, explodeGap: number): number => depth * explodeGap;

export const portalBandZOf = (maxBaseDepth: number, portalIndex: number, gap: number): number =>
  (maxBaseDepth + 2 + portalIndex) * gap;

export const cameraAnglesOf = (preset: CameraPreset): CameraAngles => CAMERA_PRESETS[preset];

export const clampExplodeGap = (value: number): number => {
  const safe = Number.isFinite(value) ? value : 0;
  return Math.min(EXPLODE_GAP_RANGE[1], Math.max(EXPLODE_GAP_RANGE[0], safe));
};

/** Scene 컨테이너 transform. 카메라 회전 → 팬 → 줌 순으로 합성한다. */
export const sceneTransformOf = (
  preset: CameraPreset,
  zoom: number,
  pan: PanOffset,
): string => {
  const { rotateX, rotateZ } = CAMERA_PRESETS[preset];
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  return [
    `rotateX(${rotateX}deg)`,
    `rotateZ(${rotateZ}deg)`,
    `translate3d(${pan.x}px, ${pan.y}px, 0)`,
    `scale(${safeZoom})`,
  ].join(' ');
};

const anglesOf = (camera: CameraPreset | CameraAngles): CameraAngles =>
  typeof camera === 'string' ? CAMERA_PRESETS[camera] : camera;

/** Billboard 라벨 역회전(정면 지향). rotateZ(-rz) rotateX(-rx) 순서를 유지한다(E-19). */
export const billboardTransformOf = (camera: CameraPreset | CameraAngles): string => {
  const { rotateX, rotateZ } = anglesOf(camera);
  return `rotateZ(${-rotateZ}deg) rotateX(${-rotateX}deg)`;
};

/** 선택 층 Spotlight: 포커스 1, 비관련 층 0.2(§6.7 0.15~0.25). */
export const spotlightOpacityOf = (focused: boolean): number => (focused ? 1 : 0.2);

export const inDepthRange = (
  depth: number,
  range: readonly [number, number],
): boolean => depth >= range[0] && depth <= range[1];
