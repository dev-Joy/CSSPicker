import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { Layer3DViewStateSchema, type Layer3DNode } from '@csspicker/shared';
import { CameraControls } from '../../components/layer-3d/CameraControls';
import { ComponentTreePanel } from '../../components/layer-3d/ComponentTreePanel';
import { LayerInspectorPanel } from '../../components/layer-3d/LayerInspectorPanel';
import { Scene3DStage } from '../../components/layer-3d/Scene3DStage';
import { parseDetachedWindowSearch } from '../../lib/background/detached-window-registry';
import { RUNTIME_MESSAGE_TYPES } from '../../lib/constants';
import { isRecord } from '../../lib/is-record';
import { shouldConsumeSnapshot } from '../../lib/layer-3d/active-view';
import {
  DIRTY_BANNER_TEXT,
  createLayer3DController,
  type Layer3DController,
  type Layer3DControllerState,
} from '../../lib/layer-3d/controller';
import {
  PORT_TARGET_INVALIDATED,
  layer3DWindowPortNameOf,
  requestDirect3DSnapshot,
  type DirectTabsTransport,
  type PortLike,
} from '../../lib/layer-3d/direct-transport';
import {
  TARGET_CLOSED_TEXT,
  bannerOf,
  type DetachedWindowBanner,
  type DetachedWindowBannerSource,
} from '../../lib/layer-3d/detached-window-status';
import { DEFAULT_3D_VIEW_STATE } from '../../lib/layer-3d/view-state';
import { filterVisibleLayerNodes } from '../../lib/layer-3d/scene-math';
import { requestNodePropsDirect } from '../../lib/layer-3d/node-props-transport';
import { useNodeProps } from '../../lib/layer-3d/use-node-props';
import {
  applyPaneBand,
  paneBandOf,
  type PaneBand,
  type PanePrefs,
} from '../../lib/layer-3d/pane-layout';
import { useWindowWidth } from '../../lib/layer-3d/use-window-width';
import { isPickResultPayload } from '../../lib/pick/run-pick';
import {
  parseDetached3DWindowStatus,
  parseSnapshot3DResult,
  parseSnapshotDirty,
} from '../../lib/messages/schemas';
import { FEATURE_MESSAGE_TYPES } from '../../lib/messages/types';
import type { NodePropsRequestPayload } from '../../lib/messages/types';

// INT-20261206-005147 FR-01·FR-05·FR-06 — 별도 3D 창(popup) 뷰.
// 대상 탭은 URL 쿼리로 고정 바인딩되며, 스냅샷은 대상 탭 top frame 과 직접 통신(requestDirect3DSnapshot)으로
// 받는다. 편집 큐는 SidePanel 단일 소유(D-12)이므로 이 창은 큐에 직접 기록하지 않고 SidePanel 로 위임한다.
// browser 의존은 main.tsx 가 bridges 로 주입한다(provider-bridges.ts 패턴).

export const EDIT_IN_SIDEPANEL_TEXT =
  '편집은 SidePanel에서 진행됩니다 — 원본 탭에서 SidePanel을 열고 같은 탭을 활성화해 주세요.' as const;
export const INVALID_WINDOW_TEXT =
  '잘못된 창 주소입니다 — SidePanel에서 별도 창을 다시 열어 주세요.' as const;

type MessageListener = (message: unknown) => void;

export type DetachedWindowBridges = {
  readonly runtime: {
    sendMessage(message: unknown): Promise<unknown>;
    readonly onMessage: {
      addListener(listener: MessageListener): void;
      removeListener(listener: MessageListener): void;
    };
  };
  readonly tabs: DirectTabsTransport & {
    connect(
      tabId: number,
      connectInfo: { readonly name: string; readonly frameId?: number },
    ): PortLike;
  };
};

export type DetachedLayer3DAppProps = {
  /** `window.location.search` — `?tabId=&windowId=`. */
  readonly search: string;
  readonly bridges: DetachedWindowBridges;
};

const toggleClass = (open: boolean): string =>
  open
    ? 'rounded border border-slate-300 bg-slate-800 px-2 py-0.5 text-xs text-white'
    : 'rounded border border-slate-300 bg-white px-2 py-0.5 text-xs text-slate-600';

/** 스테이지 직접 조작 시 클릭(노드 선택)과 드래그를 구분하는 이동 임계값(px). */
const STAGE_DRAG_THRESHOLD_PX = 3;

type StageDrag = {
  readonly startX: number;
  readonly startY: number;
  readonly x: number;
  readonly y: number;
  readonly shiftKey: boolean;
  readonly moved: boolean;
};

const swallow = (task: () => Promise<unknown> | unknown): void => {
  try {
    void Promise.resolve(task()).catch(() => undefined);
  } catch {
    // 확장 컨텍스트 종료 등 — 무시한다.
  }
};

export function DetachedLayer3DApp({ search, bridges }: DetachedLayer3DAppProps) {
  const binding = parseDetachedWindowSearch(search);
  if (binding === null) {
    return (
      <main className="p-4 text-sm" data-detached-error="">
        <p className="rounded bg-rose-50 p-2 text-rose-800" role="alert">
          {INVALID_WINDOW_TEXT}
        </p>
      </main>
    );
  }
  return <DetachedLayer3DView tabId={binding.tabId} bridges={bridges} />;
}

type DetachedLayer3DViewProps = {
  readonly tabId: number;
  readonly bridges: DetachedWindowBridges;
};

function DetachedLayer3DView({ tabId, bridges }: DetachedLayer3DViewProps) {
  const controllerRef = useRef<Layer3DController | null>(null);
  const bannerRef = useRef<DetachedWindowBanner | null>(null);
  const [layer3d, setLayer3d] = useState<Layer3DControllerState | null>(null);
  const [banner, setBanner] = useState<DetachedWindowBanner | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [spotlight, setSpotlight] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState({ rotateX: 0, rotateZ: 0 });
  // INT-20261209-165953 FR-07 — 패널 접기 상태는 창 수명 동안 메모리에만 둔다(storage 미사용).
  const [controlsOpen, setControlsOpen] = useState(true);
  // INT-20261210-003123 FR-09 — 3영역(트리·스테이지·인스펙터) 접힘 상태. 밴드 변경 시에만 자동 적용한다.
  const [panePrefs, setPanePrefs] = useState<PanePrefs>({ treeOpen: true, inspectorOpen: true });
  // INT-20261210-003123 FR-04 — 층 라벨 표시 토글(메모리 전용).
  const [showLabels, setShowLabels] = useState(true);
  // INT-20261209-165953 FR-08 — 컨트롤 패널이 접혀도 스테이지 위 드래그 회전·Shift 팬·휠 줌을 유지한다.
  const stageDragRef = useRef<StageDrag | null>(null);
  const suppressStageClickRef = useRef(false);

  // FR-09 — 밴드는 창 폭(window.innerWidth) 기준이다. body content 폭(−16px)을 쓰면 1180/900/720 경계가 밀린다.
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const fallbackWidth = typeof window === 'undefined' ? 0 : window.innerWidth;
  const windowWidth = useWindowWidth(fallbackWidth);
  const paneBand = paneBandOf(windowWidth);
  // AC-04 — narrow·tiny 는 세로 여유가 없어 스테이지 기본 minHeight(240px)가 아래 컨트롤 바를 덮는다.
  // 두 밴드에서는 가용 높이를 그대로 받도록 0 을 넘긴다(겹침 0 우선, 스테이지 폭·높이>0 은 AC-09 로 유지).
  const stageMinHeight = paneBand === 'narrow' || paneBand === 'tiny' ? 0 : undefined;
  const appliedBandRef = useRef<PaneBand | null>(null);
  useEffect(() => {
    // 사용자가 수동 토글한 상태를 같은 밴드에서 덮어쓰지 않도록 밴드 값이 바뀔 때만 적용한다.
    if (appliedBandRef.current === paneBand) {
      return;
    }
    appliedBandRef.current = paneBand;
    setPanePrefs((current) => applyPaneBand(paneBand, current));
  }, [paneBand]);

  const toggleTree = (): void =>
    setPanePrefs((current) => ({ ...current, treeOpen: !current.treeOpen }));
  const toggleInspector = (): void =>
    setPanePrefs((current) => ({ ...current, inspectorOpen: !current.inspectorOpen }));

  const rotateBy = (delta: { readonly dx: number; readonly dy: number }): void =>
    setRotation((current) => ({
      rotateX: current.rotateX + delta.dy * 0.3,
      rotateZ: current.rotateZ + delta.dx * 0.3,
    }));
  const zoomBy = (delta: number): void =>
    setZoom((current) => Math.min(2.5, Math.max(0.4, current - delta * 0.001)));
  const panBy = (delta: { readonly dx: number; readonly dy: number }): void =>
    setPan((current) => ({ x: current.x + delta.dx, y: current.y + delta.dy }));

  const handleStagePointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) {
      return;
    }
    suppressStageClickRef.current = false;
    stageDragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      shiftKey: event.shiftKey,
      moved: false,
    };
  };

  const handleStagePointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = stageDragRef.current;
    if (drag === null) {
      return;
    }
    if (!drag.moved) {
      const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
      if (distance < STAGE_DRAG_THRESHOLD_PX) {
        return;
      }
      setIsDragging(true);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // 포인터 캡처 미지원·무효 pointerId — 캡처 없이 계속한다.
      }
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    stageDragRef.current = {
      ...drag,
      x: event.clientX,
      y: event.clientY,
      shiftKey: drag.shiftKey || event.shiftKey,
      moved: true,
    };
    if (dx === 0 && dy === 0) {
      return;
    }
    if (drag.shiftKey || event.shiftKey) {
      panBy({ dx, dy });
      return;
    }
    rotateBy({ dx, dy });
  };

  const handleStagePointerEnd = (): void => {
    const drag = stageDragRef.current;
    stageDragRef.current = null;
    if (drag?.moved === true) {
      // 드래그로 끝난 포인터의 후속 click 은 노드 선택으로 처리하지 않는다.
      suppressStageClickRef.current = true;
      setIsDragging(false);
    }
  };

  const handleStageClickCapture = (event: ReactMouseEvent<HTMLDivElement>): void => {
    if (suppressStageClickRef.current) {
      suppressStageClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const handleStageWheel = (event: ReactWheelEvent<HTMLDivElement>): void => {
    zoomBy(event.deltaY);
  };

  useEffect(() => {
    let disposed = false;
    const { runtime, tabs } = bridges;

    const applyBanner = (source: DetachedWindowBannerSource): void => {
      const next = bannerOf(source);
      const current = bannerRef.current;
      if (next === null || disposed) {
        return;
      }
      // 대상 탭 닫힘은 최종 상태, 무효화 배너는 비무효화 배너보다 우선한다.
      if (current?.message === TARGET_CLOSED_TEXT || (current?.invalidates && !next.invalidates)) {
        return;
      }
      bannerRef.current = next;
      setBanner(next);
      if (next.invalidates) {
        // FR-06 — 스냅샷·복제 DOM 참조를 즉시 폐기한다(별도 창 모드는 보존).
        controllerRef.current?.reset();
      }
    };
    const invalidated = (): boolean => bannerRef.current?.invalidates === true;

    const controller = createLayer3DController({
      requestDirectSnapshot: (request) => requestDirect3DSnapshot(tabs, tabId, request),
      requestCapture: (request) => {
        // 직접 통신 실패 시 SW 중계 폴백(SW 가 URL 바인딩 tabId 와 일치할 때만 포워딩).
        swallow(() =>
          runtime.sendMessage({
            type: FEATURE_MESSAGE_TYPES.CAPTURE_3D_SNAPSHOT,
            tabId,
            payload: {
              mode: request.mode,
              ...(request.targetPoint === undefined ? {} : { targetPoint: request.targetPoint }),
            },
          }),
        );
      },
      // 편집 초안은 SidePanel 이 만든다(D-12) — 이 컨텍스트는 사용되지 않는다.
      createDraftInput: () => ({ tabId, frameId: 0, origin: '', pageUrl: '' }),
      onStateChange: (state) => {
        if (!disposed) {
          setLayer3d(state);
        }
      },
    });
    controllerRef.current = controller;
    // onStateChange 로 초기 상태가 반영된다.
    controller.setContainerMode('window');

    // 수명 감지 Port — 대상 탭 top frame 의 페이지 이탈·파괴를 즉시 감지한다(§6.4).
    let port: PortLike | null = null;
    const onPortMessage = (message: unknown): void => {
      if (isRecord(message) && message['kind'] === PORT_TARGET_INVALIDATED) {
        applyBanner('port-disconnected');
      }
    };
    const onPortDisconnect = (): void => {
      port = null;
      applyBanner('port-disconnected');
    };
    try {
      port = tabs.connect(tabId, { name: layer3DWindowPortNameOf(tabId), frameId: 0 });
      port.onMessage.addListener(onPortMessage);
      port.onDisconnect.addListener(onPortDisconnect);
    } catch {
      applyBanner('port-disconnected');
    }

    const listener: MessageListener = (message) => {
      if (!isRecord(message)) {
        return;
      }
      const type = message['type'];
      const msgTabId = typeof message['tabId'] === 'number' ? message['tabId'] : null;
      if (type === FEATURE_MESSAGE_TYPES.DETACHED_3D_WINDOW_STATUS) {
        const parsed = parseDetached3DWindowStatus(message['payload']);
        if (parsed.ok && parsed.value.tabId === tabId) {
          applyBanner(parsed.value.status);
        }
        return;
      }
      if (type === FEATURE_MESSAGE_TYPES.SNAPSHOT_3D_RESULT) {
        if (invalidated() || !shouldConsumeSnapshot(msgTabId, tabId)) {
          return;
        }
        const parsed = parseSnapshot3DResult(message['payload']);
        if (parsed.ok) {
          controller.applySnapshot(parsed.value);
        }
        return;
      }
      if (type === RUNTIME_MESSAGE_TYPES.PICK_RESULT) {
        // D2 — SidePanel 은 3D 캡처를 하지 않으므로 이 창이 Pick 후 재캡처한다.
        // SW 중계본(top-level tabId = sender.tab.id 보강)만 수용하고, tabId 가 없는 content 직송본은 무시한다.
        const payload = message['payload'];
        if (
          msgTabId !== tabId ||
          invalidated() ||
          !isPickResultPayload(payload) ||
          !payload.ok ||
          payload.warnings.some((warning) => warning.code === 'react-fiber-not-found')
        ) {
          return;
        }
        controller.requestCapture('subtree-focus');
        return;
      }
      if (type === FEATURE_MESSAGE_TYPES.SNAPSHOT_DIRTY) {
        const parsed = parseSnapshotDirty(message['payload']);
        if (!invalidated() && parsed.ok && parsed.value.tabId === tabId) {
          controller.applyDirty(parsed.value.reason);
        }
      }
    };
    runtime.onMessage.addListener(listener);

    // E-10 — SidePanel 이 넘긴 초기 뷰 상태를 조회한 뒤 첫 캡처를 요청한다.
    void Promise.resolve()
      .then(() =>
        runtime.sendMessage({
          type: FEATURE_MESSAGE_TYPES.QUERY_DETACHED_3D_WINDOW,
          payload: { tabId },
        }),
      )
      .then(
        (response) => {
          const viewState = isRecord(response)
            ? Layer3DViewStateSchema.safeParse(response['initialViewState'])
            : null;
          if (viewState?.success === true) {
            controller.updateView({ ...viewState.data, containerMode: 'window' });
          }
        },
        () => undefined,
      )
      .then(() => {
        if (!disposed && !invalidated()) {
          controller.requestCapture('subtree-focus');
        }
      });

    const cleanup = (): void => {
      if (disposed) {
        return;
      }
      disposed = true;
      runtime.onMessage.removeListener(listener);
      if (port !== null) {
        try {
          port.onMessage.removeListener(onPortMessage);
          port.onDisconnect.removeListener(onPortDisconnect);
          port.disconnect();
        } catch {
          // 포트 이미 종료됨
        }
        port = null;
      }
      controller.dispose();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
      bannerRef.current = null;
    };
    const view = globalThis as {
      addEventListener?: (type: string, listener: () => void) => void;
      removeEventListener?: (type: string, listener: () => void) => void;
    };
    view.addEventListener?.('pagehide', cleanup);
    return () => {
      view.removeEventListener?.('pagehide', cleanup);
      cleanup();
      // StrictMode 재마운트 시 이전 배너가 남지 않게 초기화한다.
      setBanner(null);
    };
  }, [tabId, bridges]);

  const invalidated = banner?.invalidates === true;

  const sendHighlight = (node: Layer3DNode | null): void => {
    swallow(() =>
      bridges.tabs.sendMessage(
        tabId,
        {
          type: FEATURE_MESSAGE_TYPES.HIGHLIGHT_2D_NODE,
          payload:
            node === null
              ? { tabId, nodeId: null }
              : { tabId, nodeId: node.nodeId, rect: node.rect },
        },
        { frameId: 0 },
      ),
    );
  };

  const selectNode = (nodeId: string): void => {
    const controller = controllerRef.current;
    if (controller === null || invalidated) {
      return;
    }
    controller.selectNode(nodeId);
    const node = controller.getState().snapshot?.nodes.find((entry) => entry.nodeId === nodeId);
    sendHighlight(node ?? null);
    swallow(() =>
      bridges.runtime.sendMessage({
        type: FEATURE_MESSAGE_TYPES.LAYER3D_WINDOW_SELECTED,
        payload: { tabId, nodeId },
      }),
    );
  };

  const focusNode = (nodeId: string): void => {
    const controller = controllerRef.current;
    const node = controller?.getState().snapshot?.nodes.find((entry) => entry.nodeId === nodeId);
    if (controller === null || controller === undefined || node === undefined || invalidated) {
      return;
    }
    selectNode(nodeId);
    controller.requestCapture('subtree-focus', {
      x: node.rect.x + node.rect.width / 2,
      y: node.rect.y + node.rect.height / 2,
    });
  };

  const editNode = (node: Layer3DNode): void => {
    const state = controllerRef.current?.getState();
    if (state === undefined || state.snapshot === null || invalidated) {
      return;
    }
    // 스크린샷·복제 DOM 은 넘기지 않는다(층 구조와 스냅샷 바인딩만 — NFR-02).
    const { baseScreenshotDataUrl: _dropped, ...layers } = state.snapshot;
    void Promise.resolve()
      .then(() =>
        bridges.runtime.sendMessage({
          type: FEATURE_MESSAGE_TYPES.LAYER3D_WINDOW_SELECTED,
          payload: {
            tabId,
            nodeId: node.nodeId,
            edit: true,
            ...(state.snapshotId === null ? {} : { snapshotId: state.snapshotId }),
            snapshot: layers,
          },
        }),
      )
      .then(
        (response) => {
          const accepted = isRecord(response) && response['kind'] === 'ok';
          setNotice(accepted ? 'SidePanel에 편집 초안을 만들었습니다.' : EDIT_IN_SIDEPANEL_TEXT);
        },
        () => setNotice(EDIT_IN_SIDEPANEL_TEXT),
      );
  };

  const captureBanner =
    layer3d?.baseScreenshotError === null || layer3d?.baseScreenshotError === undefined
      ? null
      : bannerOf(layer3d.baseScreenshotError);
  const shownBanner = banner ?? captureBanner;
  const selectedNode =
    layer3d?.selectedNodeId === undefined || layer3d.selectedNodeId === null
      ? null
      : (layer3d.snapshot?.nodes.find((node) => node.nodeId === layer3d.selectedNodeId) ?? null);
  const fullPage = (layer3d?.snapshot?.mode ?? layer3d?.lastMode) === 'full-page';

  // AC-08 — 트리 행 집합 = 스테이지 가시 집합. 스테이지(Scene3DStage)와 같은 filterVisibleLayerNodes 를
  // 같은 snapshot·viewState 로 통과시켜 래퍼 접힘·뷰포트 밖 노드가 양쪽에서 동일하게 빠진다.
  const visibleNodeIds = useMemo<ReadonlySet<string> | undefined>(() => {
    if (layer3d?.snapshot == null) {
      return undefined;
    }
    const { visibleNodes } = filterVisibleLayerNodes(layer3d.snapshot, layer3d.viewState);
    return new Set(visibleNodes.map((node) => node.nodeId));
  }, [layer3d?.snapshot, layer3d?.viewState]);

  // INT-20261210-003123 FR-06 — 선택 노드 1건 props/computed style 온디맨드 조회.
  // 훅은 이 창에서 1개만 두고(트리/인스펙터/드로어 공용), 재캡처로 snapshotId 가 바뀌면 자동 1회 재조회한다.
  const requestNodeProps = useCallback(
    (payload: NodePropsRequestPayload) => requestNodePropsDirect(bridges.tabs, tabId, payload),
    [bridges.tabs, tabId],
  );
  const nodeProps = useNodeProps({
    snapshotId: layer3d?.snapshotId ?? null,
    node: selectedNode,
    request: requestNodeProps,
  });

  return (
    <main
      className="flex h-screen flex-col gap-2 overflow-hidden p-2 text-sm"
      data-detached-window=""
      data-target-tab={tabId}
    >
      <header className="flex shrink-0 items-center justify-between gap-2">
        <h1 className="font-semibold">CSSPicker 3D 레이어 뷰</h1>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">대상 탭 #{tabId}</span>
          <button
            type="button"
            data-toggle-tree=""
            aria-expanded={panePrefs.treeOpen}
            aria-pressed={panePrefs.treeOpen}
            className={toggleClass(panePrefs.treeOpen)}
            onClick={toggleTree}
          >
            트리
          </button>
          <button
            type="button"
            data-toggle-controls=""
            aria-expanded={controlsOpen}
            className={toggleClass(controlsOpen)}
            onClick={() => setControlsOpen((value) => !value)}
          >
            컨트롤
          </button>
          <button
            type="button"
            data-toggle-inspector=""
            aria-expanded={panePrefs.inspectorOpen}
            aria-pressed={panePrefs.inspectorOpen}
            className={toggleClass(panePrefs.inspectorOpen)}
            onClick={toggleInspector}
          >
            인스펙터
          </button>
        </div>
      </header>

      {shownBanner === null ? null : (
        <p
          data-detached-banner={shownBanner.invalidates ? 'invalidated' : 'warning'}
          className={
            shownBanner.invalidates
              ? 'shrink-0 rounded bg-rose-50 p-2 text-xs text-rose-800'
              : 'shrink-0 rounded bg-amber-50 p-2 text-xs text-amber-800'
          }
          role="status"
        >
          {shownBanner.message}
        </p>
      )}

      {/* INT-20261210-003123 FR-09 — 트리 240px · 스테이지 flex-1 · 인스펙터 288px 3영역, <720px 는 오버레이 드로어. */}
      <div ref={bodyRef} data-detached-body="" className="relative flex min-h-0 flex-1 gap-2">
        {panePrefs.treeOpen ? (
          <aside
            data-tree-panel=""
            aria-label="컴포넌트 트리"
            className={
              paneBand === 'tiny'
                ? 'absolute inset-y-0 left-0 z-20 w-60 overflow-auto border border-slate-200 bg-white shadow-lg'
                : 'w-60 shrink-0 overflow-auto border-r border-slate-200'
            }
          >
            {paneBand === 'tiny' ? (
              <div className="flex justify-end p-1">
                <button
                  type="button"
                  data-drawer-close="tree"
                  className="rounded border border-slate-300 px-2 py-0.5 text-[11px] text-slate-600"
                  onClick={toggleTree}
                >
                  닫기
                </button>
              </div>
            ) : null}
            {invalidated ? null : (
              <ComponentTreePanel
                snapshot={layer3d?.snapshot ?? null}
                selectedNodeId={layer3d?.selectedNodeId ?? null}
                truncated={layer3d?.truncated === true}
                {...(visibleNodeIds === undefined ? {} : { visibleNodeIds })}
                onSelectNode={selectNode}
              />
            )}
          </aside>
        ) : null}

        <div data-stage-area="" className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-1">
          {invalidated || layer3d === null || layer3d.snapshot === null ? (
            <p className="text-xs text-slate-400" data-detached-empty="">
              {invalidated
                ? '스냅샷이 무효화되었습니다.'
                : layer3d?.capturePending === true
                  ? '3D 스냅샷을 수집하는 중입니다…'
                  : '3D 스냅샷이 없습니다 — [스냅샷 갱신]으로 다시 수집하세요.'}
            </p>
          ) : (
            <div
              data-stage-gesture=""
              className="min-h-0 flex-1"
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerEnd}
              onPointerCancel={handleStagePointerEnd}
              onLostPointerCapture={handleStagePointerEnd}
              onClickCapture={handleStageClickCapture}
              onWheel={handleStageWheel}
            >
              <Scene3DStage
                snapshot={layer3d.snapshot}
                viewState={layer3d.viewState}
                cloneBundle={layer3d.cloneBundle}
                isDragging={isDragging}
                spotlight={spotlight}
                zoom={zoom}
                pan={pan}
                extraRotation={rotation}
                showLabels={showLabels}
                minHeight={stageMinHeight}
                onSelectNode={selectNode}
                onFocusNode={focusNode}
                {...(layer3d.baseScreenshotError === null ||
                layer3d.baseScreenshotError === undefined
                  ? {}
                  : { baseScreenshotError: layer3d.baseScreenshotError })}
                {...(layer3d.baseScreenshotErrorDetail === null
                  ? {}
                  : { baseScreenshotErrorDetail: layer3d.baseScreenshotErrorDetail })}
              />
            </div>
          )}

          {/* CameraControls 는 스테이지 아래 형제 바에 두고, 접혀도 상시 마운트한다(F/0 단축키·data-camera-surface 유지). */}
          <div
            data-camera-panel=""
            hidden={!controlsOpen || invalidated}
            className="shrink-0 overflow-auto rounded border border-slate-200 bg-white/95 p-1 shadow"
          >
            {invalidated ? null : (
              <CameraControls
                viewState={layer3d?.viewState ?? DEFAULT_3D_VIEW_STATE}
                onChangeView={(patch) => controllerRef.current?.updateView(patch)}
                spotlight={spotlight}
                onToggleSpotlight={() => setSpotlight((value) => !value)}
                showLabels={showLabels}
                onToggleLabels={() => setShowLabels((value) => !value)}
                zoomLabel={zoom}
                onRotate={rotateBy}
                onZoom={zoomBy}
                onPan={panBy}
                onDragStateChange={setIsDragging}
                onResetView={() => {
                  setRotation({ rotateX: 0, rotateZ: 0 });
                  setPan({ x: 0, y: 0 });
                  setZoom(1);
                  controllerRef.current?.updateView({
                    cameraPreset: DEFAULT_3D_VIEW_STATE.cameraPreset,
                    explodeGap: DEFAULT_3D_VIEW_STATE.explodeGap,
                  });
                }}
                onFrontView={() => {
                  setRotation({ rotateX: 0, rotateZ: 0 });
                  setPan({ x: 0, y: 0 });
                  setZoom(1);
                  controllerRef.current?.updateView({ cameraPreset: 'top-down-2d' });
                }}
                onFocusSelected={() => {
                  const nodeId = controllerRef.current?.getState().selectedNodeId ?? null;
                  if (nodeId !== null) {
                    focusNode(nodeId);
                  }
                }}
                onRefresh={() => controllerRef.current?.refresh()}
                onToggleFullPage={() => {
                  const controller = controllerRef.current;
                  if (controller !== null) {
                    controller.requestCapture(
                      controller.getState().lastMode === 'full-page'
                        ? 'subtree-focus'
                        : 'full-page',
                    );
                  }
                }}
                fullPage={fullPage}
              />
            )}
          </div>
        </div>

        <aside
          data-inspector-dock=""
          aria-label="레이어 인스펙터"
          hidden={!panePrefs.inspectorOpen}
          className={
            paneBand === 'tiny'
              ? 'absolute inset-y-0 right-0 z-20 w-72 overflow-auto border border-slate-200 bg-white shadow-lg'
              : 'w-72 shrink-0 overflow-auto'
          }
        >
          {paneBand === 'tiny' ? (
            <div className="flex justify-end p-1">
              <button
                type="button"
                data-drawer-close="inspector"
                className="rounded border border-slate-300 px-2 py-0.5 text-[11px] text-slate-600"
                onClick={toggleInspector}
              >
                닫기
              </button>
            </div>
          ) : null}
          {invalidated || layer3d === null ? null : (
            <LayerInspectorPanel
              node={selectedNode}
              snapshot={layer3d.snapshot}
              truncated={layer3d.truncated}
              nodePropsState={nodeProps.state}
              onReloadProps={nodeProps.reload}
              onHighlight={(node) => selectNode(node.nodeId)}
              onEdit={editNode}
            />
          )}
        </aside>
      </div>

      {!invalidated && layer3d?.snapshotDirty === true ? (
        <p data-dirty-banner="" className="shrink-0 rounded bg-amber-50 p-2 text-xs text-amber-800">
          {DIRTY_BANNER_TEXT}{' '}
          <button
            type="button"
            className="underline"
            onClick={() => controllerRef.current?.refresh()}
          >
            [스냅샷 갱신]
          </button>
        </p>
      ) : null}

      {notice === null ? null : (
        <p className="shrink-0 rounded bg-slate-100 p-2 text-xs text-slate-600" role="status">
          {notice}
        </p>
      )}
    </main>
  );
}
