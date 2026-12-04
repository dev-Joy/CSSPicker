import type { Layer3DMode, Layer3DSnapshot, Layer3DViewState } from '@csspicker/shared';
import type { Draft3DNodeInput } from '../edit-store/layer-3d-select';
import { draftFrom3DNode } from '../edit-store/layer-3d-select';
import type { EditItem } from '../edit-store/types';
import type { Snapshot3DResultPayload, SnapshotDirtyReason } from '../messages/types';
import { DEFAULT_3D_VIEW_STATE, mergeViewState } from './view-state';

// FR-13~FR-15 — 3D 레이어 뷰 상태 컨트롤러(순수 DI, 렌더 라이브러리 미의존).
// SidePanel·Overlay 가 같은 상태를 소비하고, 캡처 요청·dirty 재캡처·선택→편집 초안만 담당한다.
// 3D 선택 편집은 2D 와 동일한 EditItem/큐로 적재한다(별도 3D 큐 금지 — D-12).

export const TRUNCATED_BANNER_TEXT = '일부 노드 생략됨 — Subtree Focus 사용 권장' as const;
export const DIRTY_BANNER_TEXT = '레이아웃 변경됨' as const;
export const AUTO_RECAPTURE_DELAY_MS = 500 as const;

export type Layer3DCaptureRequest = {
  readonly mode: Layer3DMode;
  readonly targetPoint?: { readonly x: number; readonly y: number };
  readonly maxDepth?: number;
  readonly maxNodes?: number;
};

/** draftFrom3DNode 입력 중 노드·스냅샷을 제외한 SidePanel 컨텍스트. */
export type Layer3DDraftContext = Omit<Draft3DNodeInput, 'node' | 'snapshot'>;

export type Layer3DControllerState = {
  readonly snapshot: Layer3DSnapshot | null;
  readonly viewState: Layer3DViewState;
  readonly selectedNodeId: string | null;
  readonly overlayOpen: boolean;
  readonly snapshotDirty: boolean;
  readonly dirtyReason: SnapshotDirtyReason | null;
  readonly truncated: boolean;
  readonly baseScreenshotError: Snapshot3DResultPayload['baseScreenshotError'] | null;
  readonly lastMode: Layer3DMode;
  readonly capturePending: boolean;
};

export type Layer3DControllerDeps = {
  /** SidePanel → CAPTURE_3D_SNAPSHOT 전송. */
  readonly requestCapture: (request: Layer3DCaptureRequest) => void;
  /** editSelected() 시점의 탭·프레임·스타일 컨텍스트. */
  readonly createDraftInput: () => Layer3DDraftContext;
  readonly onStateChange?: (state: Layer3DControllerState) => void;
  readonly schedule?: (callback: () => void, delayMs: number) => unknown;
  readonly cancel?: (handle: unknown) => void;
  readonly autoRecaptureDelayMs?: number;
};

export type Layer3DController = {
  getState(): Layer3DControllerState;
  subscribe(listener: (state: Layer3DControllerState) => void): () => void;
  requestCapture(mode: Layer3DMode, targetPoint?: { readonly x: number; readonly y: number }): void;
  applySnapshot(result: Snapshot3DResultPayload): void;
  applyDirty(reason: SnapshotDirtyReason): void;
  selectNode(nodeId: string | null): void;
  editSelected(): EditItem | null;
  toggleOverlay(open: boolean): void;
  updateView(patch: Partial<Layer3DViewState>): void;
  refresh(): void;
  dispose(): void;
};

const DEFAULT_MODE: Layer3DMode = 'subtree-focus';

const initialViewState = (): Layer3DViewState => ({
  ...DEFAULT_3D_VIEW_STATE,
  depthRange: [...DEFAULT_3D_VIEW_STATE.depthRange] as [number, number],
});

export const createLayer3DController = (deps: Layer3DControllerDeps): Layer3DController => {
  const listeners = new Set<(state: Layer3DControllerState) => void>();

  let state: Layer3DControllerState = {
    snapshot: null,
    viewState: initialViewState(),
    selectedNodeId: null,
    overlayOpen: false,
    snapshotDirty: false,
    dirtyReason: null,
    truncated: false,
    baseScreenshotError: null,
    lastMode: DEFAULT_MODE,
    capturePending: false,
  };

  let recaptureHandle: unknown = null;
  let recapturePending = false;

  const emit = (): void => {
    for (const listener of listeners) {
      listener(state);
    }
    deps.onStateChange?.(state);
  };

  const patchState = (patch: Partial<Layer3DControllerState>): void => {
    state = { ...state, ...patch };
    emit();
  };

  const scheduleRecapture = (): void => {
    if (recapturePending) {
      return;
    }
    const schedule =
      deps.schedule ??
      ((callback: () => void, delayMs: number) =>
        (globalThis as { setTimeout: (cb: () => void, ms: number) => unknown }).setTimeout(
          callback,
          delayMs,
        ));
    recapturePending = true;
    recaptureHandle = schedule(() => {
      recapturePending = false;
      recaptureHandle = null;
      controller.refresh();
    }, deps.autoRecaptureDelayMs ?? AUTO_RECAPTURE_DELAY_MS);
  };

  const cancelRecapture = (): void => {
    if (!recapturePending) {
      return;
    }
    const cancel =
      deps.cancel ??
      ((handle: unknown) =>
        (globalThis as { clearTimeout: (value: unknown) => void }).clearTimeout(handle));
    if (recaptureHandle !== null) {
      cancel(recaptureHandle);
    }
    recaptureHandle = null;
    recapturePending = false;
  };

  const findNode = (nodeId: string) =>
    state.snapshot?.nodes.find((node) => node.nodeId === nodeId) ?? null;

  const controller: Layer3DController = {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    requestCapture(mode, targetPoint) {
      patchState({ lastMode: mode, capturePending: true });
      deps.requestCapture({ mode, ...(targetPoint === undefined ? {} : { targetPoint }) });
    },

    applySnapshot(result) {
      const snapshot = result.snapshot;
      const candidate = state.selectedNodeId ?? state.viewState.selectedNodeId;
      const selectedNodeId =
        candidate !== null && snapshot.nodes.some((node) => node.nodeId === candidate)
          ? candidate
          : null;
      patchState({
        snapshot,
        selectedNodeId,
        viewState: mergeViewState(state.viewState, { selectedNodeId }),
        snapshotDirty: snapshot.snapshotDirty,
        dirtyReason: snapshot.dirtyReason ?? null,
        truncated: snapshot.truncated,
        lastMode: snapshot.mode,
        capturePending: false,
        // 캡처 실패 사유는 스냅샷에 없으므로 마지막 값을 보존한다(E-16 배지).
        baseScreenshotError: result.baseScreenshotError ?? state.baseScreenshotError,
      });
    },

    applyDirty(reason) {
      patchState({ snapshotDirty: true, dirtyReason: reason });
      if (state.viewState.autoRecaptureOnEdit) {
        scheduleRecapture();
      }
    },

    selectNode(nodeId) {
      patchState({
        selectedNodeId: nodeId,
        viewState: mergeViewState(state.viewState, { selectedNodeId: nodeId }),
      });
    },

    editSelected() {
      const nodeId = state.selectedNodeId;
      const snapshot = state.snapshot;
      if (nodeId === null || snapshot === null) {
        return null;
      }
      const node = findNode(nodeId);
      if (node === null) {
        return null;
      }
      return draftFrom3DNode({ ...deps.createDraftInput(), node, snapshot });
    },

    toggleOverlay(open) {
      patchState({
        overlayOpen: open,
        viewState: mergeViewState(state.viewState, {
          containerMode: open ? 'overlay' : 'sidepanel',
        }),
      });
    },

    updateView(patch) {
      const next = mergeViewState(state.viewState, patch);
      patchState({
        viewState: next,
        selectedNodeId: next.selectedNodeId,
      });
    },

    refresh() {
      controller.requestCapture(state.lastMode);
    },

    dispose() {
      cancelRecapture();
      listeners.clear();
    },
  };

  return controller;
};
