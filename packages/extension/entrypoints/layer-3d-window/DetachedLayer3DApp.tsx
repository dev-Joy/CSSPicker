import { useEffect, useRef, useState } from 'react';
import { Layer3DViewStateSchema, type Layer3DNode } from '@csspicker/shared';
import { CameraControls } from '../../components/layer-3d/CameraControls';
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
import { isPickResultPayload } from '../../lib/pick/run-pick';
import {
  parseDetached3DWindowStatus,
  parseSnapshot3DResult,
  parseSnapshotDirty,
} from '../../lib/messages/schemas';
import { FEATURE_MESSAGE_TYPES } from '../../lib/messages/types';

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
        if (invalidated() || !shouldConsumeSnapshot('window', 'window', msgTabId, tabId)) {
          return;
        }
        const parsed = parseSnapshot3DResult(message['payload']);
        if (parsed.ok) {
          controller.applySnapshot(parsed.value);
        }
        return;
      }
      if (type === RUNTIME_MESSAGE_TYPES.PICK_RESULT) {
        // D2 — window 모드에서는 SidePanel 이 Pick 후 재캡처를 건너뛰므로 이 창이 직접 재캡처한다.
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

  return (
    <main className="space-y-3 p-3 text-sm" data-detached-window="" data-target-tab={tabId}>
      <header className="flex items-center justify-between">
        <h1 className="font-semibold">CSSPicker 3D 레이어 뷰</h1>
        <span className="text-xs text-slate-400">대상 탭 #{tabId}</span>
      </header>

      {shownBanner === null ? null : (
        <p
          data-detached-banner={shownBanner.invalidates ? 'invalidated' : 'warning'}
          className={
            shownBanner.invalidates
              ? 'rounded bg-rose-50 p-2 text-xs text-rose-800'
              : 'rounded bg-amber-50 p-2 text-xs text-amber-800'
          }
          role="status"
        >
          {shownBanner.message}
        </p>
      )}

      {invalidated || layer3d === null || layer3d.snapshot === null ? (
        <p className="text-xs text-slate-400" data-detached-empty="">
          {invalidated
            ? '스냅샷이 무효화되었습니다.'
            : layer3d?.capturePending === true
              ? '3D 스냅샷을 수집하는 중입니다…'
              : '3D 스냅샷이 없습니다 — [스냅샷 갱신]으로 다시 수집하세요.'}
        </p>
      ) : (
        <Scene3DStage
          snapshot={layer3d.snapshot}
          viewState={layer3d.viewState}
          cloneBundle={layer3d.cloneBundle}
          isDragging={isDragging}
          spotlight={spotlight}
          zoom={zoom}
          pan={pan}
          extraRotation={rotation}
          onSelectNode={selectNode}
          onFocusNode={focusNode}
          {...(layer3d.baseScreenshotError === null || layer3d.baseScreenshotError === undefined
            ? {}
            : { baseScreenshotError: layer3d.baseScreenshotError })}
        />
      )}

      {!invalidated && layer3d?.snapshotDirty === true ? (
        <p data-dirty-banner="" className="rounded bg-amber-50 p-2 text-xs text-amber-800">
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

      {invalidated ? null : (
        <CameraControls
          viewState={layer3d?.viewState ?? DEFAULT_3D_VIEW_STATE}
          onChangeView={(patch) => controllerRef.current?.updateView(patch)}
          spotlight={spotlight}
          onToggleSpotlight={() => setSpotlight((value) => !value)}
          onRotate={(delta) =>
            setRotation((current) => ({
              rotateX: current.rotateX + delta.dy * 0.3,
              rotateZ: current.rotateZ + delta.dx * 0.3,
            }))
          }
          onZoom={(delta) =>
            setZoom((current) => Math.min(2.5, Math.max(0.4, current - delta * 0.001)))
          }
          onPan={(delta) =>
            setPan((current) => ({ x: current.x + delta.dx, y: current.y + delta.dy }))
          }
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
                controller.getState().lastMode === 'full-page' ? 'subtree-focus' : 'full-page',
              );
            }
          }}
          fullPage={fullPage}
        />
      )}

      {invalidated || layer3d === null ? null : (
        <LayerInspectorPanel
          node={selectedNode}
          snapshot={layer3d.snapshot}
          truncated={layer3d.truncated}
          onHighlight={(node) => selectNode(node.nodeId)}
          onEdit={editNode}
        />
      )}

      {notice === null ? null : (
        <p className="rounded bg-slate-100 p-2 text-xs text-slate-600" role="status">
          {notice}
        </p>
      )}
    </main>
  );
}
