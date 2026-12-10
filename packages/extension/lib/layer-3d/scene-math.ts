import type {
  CameraPreset,
  Layer3DNode,
  Layer3DSnapshot,
  Layer3DViewState,
} from '@csspicker/shared';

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

export type VisibleLayerResult = {
  readonly visibleNodes: readonly Layer3DNode[];
  readonly clusterCounts: ReadonlyMap<string, number>;
  readonly maxBaseDepth: number;
};

/** Scene 컨테이너 transform. 카메라 회전 → 팬 → 줌 순으로 합성한다. */
export const sceneTransformOf = (preset: CameraPreset, zoom: number, pan: PanOffset): string => {
  const { rotateX, rotateZ } = CAMERA_PRESETS[preset];
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  return [
    `rotateX(${rotateX}deg)`,
    `rotateZ(${rotateZ}deg)`,
    `translate3d(${pan.x}px, ${pan.y}px, 0)`,
    `scale(${safeZoom})`,
  ].join(' ');
};

/** Scene 컨테이너 transform에 추가 드래그 회전(extraRotation)을 합성한다. */
export const composeSceneTransform = (
  preset: CameraPreset,
  zoom: number,
  pan: PanOffset,
  extraRotation?: CameraAngles,
): string => {
  const base = sceneTransformOf(preset, zoom, pan);
  if (extraRotation === undefined) {
    return base;
  }
  const rx = Number.isFinite(extraRotation.rotateX) ? extraRotation.rotateX : 0;
  const rz = Number.isFinite(extraRotation.rotateZ) ? extraRotation.rotateZ : 0;
  return `${base} rotateX(${rx}deg) rotateZ(${rz}deg)`;
};

export type SceneSize = {
  readonly width: number;
  readonly height: number;
};

const isPositiveFinite = (value: number): boolean => Number.isFinite(value) && value > 0;

/**
 * INT-20261209-165953 FR-07 — 원본 뷰포트를 스테이지 안에 맞추는 배율(최대 1, 최소 0.1).
 * 입력이 유한하지 않거나 0 이하이면 1을 반환한다.
 */
export const fitScaleOf = (stage: SceneSize, viewport: SceneSize, margin = 0.9): number => {
  if (
    !isPositiveFinite(stage.width) ||
    !isPositiveFinite(stage.height) ||
    !isPositiveFinite(viewport.width) ||
    !isPositiveFinite(viewport.height) ||
    !isPositiveFinite(margin)
  ) {
    return 1;
  }
  const raw = Math.min(stage.width / viewport.width, stage.height / viewport.height) * margin;
  return Math.min(1, Math.max(0.1, raw));
};

/** 래퍼 클러스터 접기 · 깊이 범위 · 뷰포트 밖 필터링 및 Portal 제외 최대 기본 깊이 계산. */
export const filterVisibleLayerNodes = (
  snapshot: Layer3DSnapshot,
  viewState: Layer3DViewState,
): VisibleLayerResult => {
  const hiddenIds = new Set<string>();
  const clusterCounts = new Map<string, number>();
  if (viewState.wrapperFilter === 'collapsed') {
    for (const cluster of snapshot.wrapperClusters) {
      if (cluster.expanded) {
        continue;
      }
      const [first, ...rest] = cluster.nodeIds;
      if (first === undefined) {
        continue;
      }
      for (const nodeId of rest) {
        hiddenIds.add(nodeId);
      }
      clusterCounts.set(first, cluster.nodeIds.length);
    }
  }

  const visibleNodes = snapshot.nodes.filter((node) => {
    if (hiddenIds.has(node.nodeId) || !inDepthRange(node.depth, viewState.depthRange)) {
      return false;
    }
    return viewState.showOffscreenNodes || !node.isOffscreen;
  });

  const maxBaseDepth = visibleNodes.reduce(
    (max, node) => (node.portalGroupId === undefined ? Math.max(max, node.depth) : max),
    0,
  );

  return { visibleNodes, clusterCounts, maxBaseDepth };
};

const anglesOf = (camera: CameraPreset | CameraAngles): CameraAngles =>
  typeof camera === 'string' ? CAMERA_PRESETS[camera] : camera;

/** Billboard 라벨 역회전(정면 지향). rotateZ(-rz) rotateX(-rx) 순서를 유지한다(E-19). */
export const billboardTransformOf = (camera: CameraPreset | CameraAngles): string => {
  const { rotateX, rotateZ } = anglesOf(camera);
  return `rotateZ(${-rotateZ}deg) rotateX(${-rotateX}deg)`;
};

/** 선택 층 Spotlight: 포커스 1, 비관련 층 0.55(INT-20261210-003123 — 라이트 배경 판독성 확보). */
export const spotlightOpacityOf = (focused: boolean): number => (focused ? 1 : 0.55);

export const inDepthRange = (depth: number, range: readonly [number, number]): boolean =>
  depth >= range[0] && depth <= range[1];

const EDITABLE_TAG_NAMES = new Set<string>(['INPUT', 'TEXTAREA', 'SELECT']);

/** FR-06·E-08 — 입력 필드/contenteditable 포커스 중에는 카메라 단축키를 비활성화한다. */
export const isEditableKeyboardTarget = (target: EventTarget | null): boolean => {
  if (target === null || typeof target !== 'object') {
    return false;
  }
  const el = target as Partial<HTMLElement>;
  if (typeof el.tagName === 'string' && EDITABLE_TAG_NAMES.has(el.tagName.toUpperCase())) {
    return true;
  }
  if (el.isContentEditable === true) {
    return true;
  }
  if (typeof el.getAttribute === 'function') {
    const ce = el.getAttribute('contenteditable');
    if (ce !== null) {
      const normalized = ce.trim().toLowerCase();
      if (normalized === '' || normalized === 'true' || normalized === 'plaintext-only') {
        return true;
      }
    }
  }
  return false;
};
