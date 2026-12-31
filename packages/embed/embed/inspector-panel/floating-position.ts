export const FLOATING_POSITION_STORAGE_KEY = 'csspicker.floatingPanelPosition';
export const FLOATING_VIEWPORT_MARGIN_PX = 8;
export const FLOATING_DRAG_THRESHOLD_PX = 4;

export type FloatingPanelPosition = {
  readonly x: number;
  readonly y: number;
};

export type ViewportSize = {
  readonly width: number;
  readonly height: number;
};

export type FloatingPositionStorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const readDefaultStorage = (): FloatingPositionStorageLike | null => {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
};

export function clampFloatingPosition(
  position: FloatingPanelPosition,
  panelSize: ViewportSize,
  viewportSize: ViewportSize,
  margin: number = FLOATING_VIEWPORT_MARGIN_PX,
): FloatingPanelPosition {
  const maxX = Math.max(margin, viewportSize.width - panelSize.width - margin);
  const maxY = Math.max(margin, viewportSize.height - panelSize.height - margin);
  return {
    x: Math.min(Math.max(position.x, margin), maxX),
    y: Math.min(Math.max(position.y, margin), maxY),
  };
}

export function loadFloatingPosition(
  storage?: FloatingPositionStorageLike | null,
): FloatingPanelPosition | null {
  const target = storage === undefined ? readDefaultStorage() : storage;
  if (target === null) {
    return null;
  }
  try {
    const raw = target.getItem(FLOATING_POSITION_STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    const x = record['x'];
    const y = record['y'];
    if (
      typeof x !== 'number' ||
      !Number.isFinite(x) ||
      typeof y !== 'number' ||
      !Number.isFinite(y)
    ) {
      return null;
    }
    return { x, y };
  } catch {
    return null;
  }
}

export function saveFloatingPosition(
  position: FloatingPanelPosition,
  storage?: FloatingPositionStorageLike | null,
): void {
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
    return;
  }
  const target = storage === undefined ? readDefaultStorage() : storage;
  if (target === null) {
    return;
  }
  try {
    target.setItem(
      FLOATING_POSITION_STORAGE_KEY,
      JSON.stringify({ x: Math.round(position.x), y: Math.round(position.y) }),
    );
  } catch {
    // 사설 모드·샌드박스 iframe 등 storage 예외는 무시하고 메모리 상태만 유지한다.
  }
}

export function clearFloatingPosition(storage?: FloatingPositionStorageLike | null): void {
  const target = storage === undefined ? readDefaultStorage() : storage;
  if (target === null) {
    return;
  }
  try {
    target.removeItem(FLOATING_POSITION_STORAGE_KEY);
  } catch {
    // 사설 모드·샌드박스 iframe 등 storage 예외는 무시한다.
  }
}
