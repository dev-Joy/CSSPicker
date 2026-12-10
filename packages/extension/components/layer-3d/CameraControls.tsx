import {
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import type { CameraPreset, Layer3DViewState } from '@csspicker/shared';
import {
  EXPLODE_GAP_RANGE,
  clampExplodeGap,
  isEditableKeyboardTarget,
} from '../../lib/layer-3d/scene-math';

// FR-13·FR-14·§6.7 — 카메라 프리셋 3종·Explode Gap(0~60)·Depth Range·래퍼 필터·Spotlight·
// autoRecaptureOnEdit·전체 페이지 3D·스냅샷 갱신.
// 파노라마 회전/휠 줌/Shift+드래그 팬은 콜백으로 노출해 단위 테스트가 가능하다.

export type CameraDelta = {
  readonly dx: number;
  readonly dy: number;
};

export type CameraControlsProps = {
  readonly viewState: Layer3DViewState;
  readonly onChangeView: (patch: Partial<Layer3DViewState>) => void;
  readonly spotlight: boolean;
  readonly onToggleSpotlight: () => void;
  /** INT-20261210-003123 FR-04 — 층 이름/Billboard 라벨 표시 토글. */
  readonly showLabels: boolean;
  readonly onToggleLabels: () => void;
  /** 현재 배율(1 = 100%) — 하단 바의 줌 % 표시용. */
  readonly zoomLabel?: number;
  readonly onRotate?: (delta: CameraDelta) => void;
  readonly onZoom?: (delta: number) => void;
  readonly onPan?: (delta: CameraDelta) => void;
  readonly onDragStateChange?: (dragging: boolean) => void;
  readonly onResetView?: () => void;
  readonly onFrontView?: () => void;
  readonly onFocusSelected?: () => void;
  readonly onRefresh: () => void;
  readonly onToggleFullPage: () => void;
  readonly fullPage?: boolean;
};

const PRESETS: ReadonlyArray<{ readonly preset: CameraPreset; readonly label: string }> = [
  { preset: 'isometric-45', label: 'Isometric 45°' },
  { preset: 'top-down-2d', label: 'Top-Down 2D' },
  { preset: 'side-explode', label: 'Side Explode' },
];

const buttonClass = (active: boolean): string =>
  active
    ? 'rounded bg-slate-800 px-2 py-1 text-[11px] font-medium text-white'
    : 'rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50';

export function CameraControls({
  viewState,
  onChangeView,
  spotlight,
  onToggleSpotlight,
  showLabels,
  onToggleLabels,
  zoomLabel = 1,
  onRotate,
  onZoom,
  onPan,
  onDragStateChange,
  onResetView,
  onFrontView,
  onFocusSelected,
  onRefresh,
  onToggleFullPage,
  fullPage = false,
}: CameraControlsProps) {
  const dragRef = useRef<{ x: number; y: number; shiftKey: boolean } | null>(null);

  useEffect(() => {
    if (onFocusSelected === undefined && onResetView === undefined) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (isEditableKeyboardTarget(event.target)) {
        return;
      }
      if (event.key === 'f' || event.key === 'F') {
        if (onFocusSelected !== undefined) {
          event.preventDefault();
          onFocusSelected();
        }
        return;
      }
      if (event.key === '0') {
        if (onResetView !== undefined) {
          event.preventDefault();
          onResetView();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onFocusSelected, onResetView]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    dragRef.current = { x: event.clientX, y: event.clientY, shiftKey: event.shiftKey };
    onDragStateChange?.(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const start = dragRef.current;
    if (start === null) {
      return;
    }
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (dx === 0 && dy === 0) {
      return;
    }
    dragRef.current = { x: event.clientX, y: event.clientY, shiftKey: event.shiftKey };
    if (start.shiftKey || event.shiftKey) {
      onPan?.({ dx, dy });
      return;
    }
    onRotate?.({ dx, dy });
  };

  const handlePointerUp = (): void => {
    if (dragRef.current !== null) {
      dragRef.current = null;
      onDragStateChange?.(false);
    }
  };

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>): void => {
    onZoom?.(event.deltaY);
  };

  const clampDepth = (value: number): number =>
    Number.isFinite(value) ? Math.min(40, Math.max(0, Math.trunc(value))) : 0;

  const [minDepth, maxDepth] = viewState.depthRange;
  const zoomPercent = Math.round((Number.isFinite(zoomLabel) ? zoomLabel : 1) * 100);

  return (
    <section
      data-camera-controls=""
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs"
      aria-label="3D 카메라 제어"
    >
      <div className="flex flex-wrap gap-1">
        {PRESETS.map((entry) => (
          <button
            key={entry.preset}
            type="button"
            data-camera-preset={entry.preset}
            aria-pressed={viewState.cameraPreset === entry.preset}
            className={buttonClass(viewState.cameraPreset === entry.preset)}
            onClick={() => onChangeView({ cameraPreset: entry.preset })}
          >
            {entry.label}
          </button>
        ))}
        <button
          type="button"
          data-camera-front=""
          className={buttonClass(false)}
          onClick={() => {
            if (onFrontView !== undefined) {
              onFrontView();
              return;
            }
            onChangeView({ cameraPreset: 'top-down-2d' });
          }}
        >
          Front
        </button>
      </div>

      <label className="flex items-center gap-1">
        <span className="text-slate-600">Separation</span>
        <input
          type="range"
          data-explode-gap=""
          aria-label="Separation"
          min={EXPLODE_GAP_RANGE[0]}
          max={EXPLODE_GAP_RANGE[1]}
          step={1}
          value={viewState.explodeGap}
          onChange={(event) =>
            onChangeView({ explodeGap: clampExplodeGap(Number(event.target.value)) })
          }
          className="w-24"
        />
        <span className="tabular-nums text-slate-500">{viewState.explodeGap}px</span>
      </label>

      <div className="flex items-center gap-1">
        <span className="text-slate-600">Layer depth</span>
        <input
          type="range"
          data-depth-min=""
          aria-label="Layer depth 최소"
          min={0}
          max={40}
          step={1}
          value={minDepth}
          onChange={(event) =>
            onChangeView({ depthRange: [clampDepth(Number(event.target.value)), maxDepth] })
          }
          className="w-16"
        />
        <span className="tabular-nums text-slate-500">
          {minDepth}–{maxDepth}
        </span>
        <input
          type="range"
          data-depth-max=""
          aria-label="Layer depth 최대"
          min={0}
          max={40}
          step={1}
          value={maxDepth}
          onChange={(event) =>
            onChangeView({ depthRange: [minDepth, clampDepth(Number(event.target.value))] })
          }
          className="w-16"
        />
      </div>

      <label className="flex items-center gap-1 text-slate-600">
        <input
          type="checkbox"
          data-toggle-labels=""
          checked={showLabels}
          onChange={onToggleLabels}
        />
        Labels
      </label>

      <span data-zoom-label="" className="tabular-nums text-slate-500">
        {zoomPercent}%
      </span>

      <div className="ml-auto flex flex-wrap gap-1">
        <button
          type="button"
          data-wrapper-filter="collapsed"
          aria-pressed={viewState.wrapperFilter === 'collapsed'}
          className={buttonClass(viewState.wrapperFilter === 'collapsed')}
          onClick={() => onChangeView({ wrapperFilter: 'collapsed' })}
        >
          래퍼 접기
        </button>
        <button
          type="button"
          data-wrapper-filter="expanded"
          aria-pressed={viewState.wrapperFilter === 'expanded'}
          className={buttonClass(viewState.wrapperFilter === 'expanded')}
          onClick={() => onChangeView({ wrapperFilter: 'expanded' })}
        >
          래퍼 펼치기
        </button>
        <button
          type="button"
          data-spotlight-toggle=""
          aria-pressed={spotlight}
          className={buttonClass(spotlight)}
          onClick={onToggleSpotlight}
        >
          Spotlight
        </button>
      </div>

      <label className="flex items-center gap-2 text-slate-600">
        <input
          type="checkbox"
          data-offscreen-nodes=""
          checked={viewState.showOffscreenNodes}
          onChange={(event) => onChangeView({ showOffscreenNodes: event.target.checked })}
        />
        뷰포트 밖 노드 표시
      </label>

      <label className="flex items-center gap-2 text-slate-600">
        <input
          type="checkbox"
          data-auto-recapture=""
          checked={viewState.autoRecaptureOnEdit}
          onChange={(event) => onChangeView({ autoRecaptureOnEdit: event.target.checked })}
        />
        편집 시 자동 재캡처 (500ms)
      </label>

      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          data-full-page=""
          aria-pressed={fullPage}
          className={buttonClass(fullPage)}
          onClick={onToggleFullPage}
        >
          전체 페이지 3D
        </button>
        <button type="button" data-refresh="" className={buttonClass(false)} onClick={onRefresh}>
          스냅샷 갱신
        </button>
      </div>

      <div
        data-camera-surface=""
        role="presentation"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
        title="드래그 회전 · 휠 줌 · Shift+드래그 팬 · F 포커스 · 0 리셋"
        className="cursor-grab select-none rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-500"
      >
        <span data-camera-hint="">Drag to rotate · Scroll to zoom · Double-click to focus</span>
      </div>
    </section>
  );
}
