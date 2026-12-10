import type { StorageLike } from '../daemon-client/pairing-store';
import { isRecord } from '../is-record';

// INT-20261206-005147 FR-07 — 별도 3D 창 위치·크기(left/top/width/height)만 browser.storage.local 에 저장한다.
// 복제 DOM·스냅샷·스크린샷은 절대 저장하지 않는다(NFR-02). SW 에는 window.screen 이 없으므로
// workArea 는 SidePanel 이 screen.avail* 로 전달하거나 SW 가 마지막 포커스 창 bounds 로 대체한다.

export const DETACHED_3D_WINDOW_BOUNDS_KEY = 'csspicker.layer3d.windowBounds' as const;
export const DEFAULT_WINDOW_SIZE = { width: 1120, height: 760 } as const;
export const MIN_WINDOW_SIZE = { width: 480, height: 360 } as const;

/** 좌표 이상치 상한(px) — 가상 데스크탑 범위를 크게 넘는 값은 무효로 취급한다. */
const MAX_ABS_COORDINATE = 100_000;

export type DetachedWindowBounds = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};

export type DisplayWorkArea = DetachedWindowBounds;

const isSaneInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && Math.abs(value) <= MAX_ABS_COORDINATE;

const isSaneSize = (value: unknown): value is number => isSaneInteger(value) && value > 0;

/** 유한 정수 4필드만 허용하고 그 외 키는 폐기한다. */
export const parseWindowBounds = (value: unknown): DetachedWindowBounds | null => {
  if (!isRecord(value)) {
    return null;
  }
  const { left, top, width, height } = value;
  if (!isSaneInteger(left) || !isSaneInteger(top) || !isSaneSize(width) || !isSaneSize(height)) {
    return null;
  }
  return { left, top, width, height };
};

const FALLBACK_WORK_AREA: DisplayWorkArea = {
  left: 0,
  top: 0,
  width: DEFAULT_WINDOW_SIZE.width,
  height: DEFAULT_WINDOW_SIZE.height,
};

/** workArea 가 유효하면 그대로, 아니면 null(호출자 폴백 판단용). */
export const parseWorkArea = (value: unknown): DisplayWorkArea | null => parseWindowBounds(value);

const clampRange = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), Math.max(min, max));

const fitSize = (size: number, min: number, available: number): number =>
  Math.min(Math.max(size, min), Math.max(available, min));

/**
 * 저장된 bounds 를 현재 가용 화면(workArea) 안으로 보정한다(E-06).
 * 크기가 무효(음수·NaN·이상치)면 기본 크기·중앙 배치로 폴백하고, 최소 480×360 을 보장하며
 * workArea 보다 크면 축소한다. 좌표가 무효면 중앙 배치, 화면 밖이면 경계 안으로 당긴다.
 */
export const clampWindowBounds = (
  saved: Partial<DetachedWindowBounds> | null | undefined,
  workArea: DisplayWorkArea,
): DetachedWindowBounds => {
  const area = parseWorkArea(workArea) ?? FALLBACK_WORK_AREA;
  const savedWidth = saved?.width;
  const savedHeight = saved?.height;
  const sizeValid = isSaneSize(savedWidth) && isSaneSize(savedHeight);
  const width = fitSize(
    sizeValid ? savedWidth : DEFAULT_WINDOW_SIZE.width,
    MIN_WINDOW_SIZE.width,
    area.width,
  );
  const height = fitSize(
    sizeValid ? savedHeight : DEFAULT_WINDOW_SIZE.height,
    MIN_WINDOW_SIZE.height,
    area.height,
  );
  const savedLeft = saved?.left;
  const savedTop = saved?.top;
  const positionValid = sizeValid && isSaneInteger(savedLeft) && isSaneInteger(savedTop);
  const left = positionValid ? savedLeft : area.left + Math.round((area.width - width) / 2);
  const top = positionValid ? savedTop : area.top + Math.round((area.height - height) / 2);
  return {
    left: clampRange(left, area.left, area.left + area.width - width),
    top: clampRange(top, area.top, area.top + area.height - height),
    width,
    height,
  };
};

export const loadWindowBounds = async (
  storage: StorageLike,
): Promise<DetachedWindowBounds | null> => {
  const items = await storage.get(DETACHED_3D_WINDOW_BOUNDS_KEY);
  return parseWindowBounds(items[DETACHED_3D_WINDOW_BOUNDS_KEY]);
};

/** 4필드만 저장한다(호출자가 다른 키를 섞어 넘겨도 폐기 — NFR-02). 무효 값은 저장하지 않는다. */
export const saveWindowBounds = async (
  storage: StorageLike,
  bounds: DetachedWindowBounds,
): Promise<void> => {
  const parsed = parseWindowBounds(bounds);
  if (parsed === null) {
    return;
  }
  await storage.set({ [DETACHED_3D_WINDOW_BOUNDS_KEY]: parsed });
};

/**
 * 저장된 bounds 를 복원용으로 해석한다(FR-01·FR-03). 좌표가 유효하고 최소 크기 이상이면
 * 현재 화면(workArea)과 교차하지 않아도 그대로 채택해 다중 모니터 위치를 보존하고,
 * 그 외에는 clampWindowBounds 로 폴백한다.
 */
export const restoreWindowBounds = (
  saved: DetachedWindowBounds | null | undefined,
  workArea: DisplayWorkArea,
): DetachedWindowBounds => {
  const parsed = parseWindowBounds(saved);
  if (
    parsed !== null &&
    parsed.width >= MIN_WINDOW_SIZE.width &&
    parsed.height >= MIN_WINDOW_SIZE.height
  ) {
    return parsed;
  }
  return clampWindowBounds(parsed ?? saved, workArea);
};
