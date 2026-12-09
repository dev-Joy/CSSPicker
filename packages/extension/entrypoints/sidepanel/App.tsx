import { useEffect, useRef, useState } from 'react';
import { PAIR_CODE_TTL_MS } from '@csspicker/shared';
import type {
  ChangeScope,
  ChangeWarning,
  HoverPinMode,
  Layer3DNode,
  Layer3DSnapshot,
  LayerRect,
  ReactTarget,
  StyleContext,
} from '@csspicker/shared';
import {
  createDaemonConnection,
  type DaemonConnection,
  type DaemonConnectionState,
} from '../../lib/daemon-client/connection';
import type { FetchLike } from '../../lib/daemon-client/daemon-fetch';
import { RUNTIME_MESSAGE_TYPES } from '../../lib/constants';
import { activeTabIdOf } from '../../lib/chrome/tabs-activity';
import type { HoverPinFallbackReason } from '../../lib/hover-pin/chrome-debugger';
import { isPickResultPayload } from '../../lib/pick/run-pick';
import { FEATURE_MESSAGE_TYPES, type EditContextResult } from '../../lib/messages/types';
import { fireAndForget, type TimerApi } from '../../lib/messages/runtime';
import {
  parseDetached3DWindowStatus,
  parseEditContextErrorResult,
  parseEditContextResult,
  parseLayer3DOverlayClosed,
  parseLayer3DOverlaySelected,
  parseLayer3DWindowSelected,
  parsePickState,
  parsePreviewSetResult,
  parseSetHoverPinResult,
  parseSnapshot3DResult,
  parseSnapshotDirty,
  parseTabNavigated,
} from '../../lib/messages/schemas';
import { createPairingAutoWatch, type PairingAutoWatch } from '../../lib/chrome/pairing-auto';
import {
  DIRTY_BANNER_TEXT,
  createLayer3DController,
  type Layer3DController,
  type Layer3DControllerState,
} from '../../lib/layer-3d/controller';
import {
  requestDirect3DSnapshot,
  type DirectTabsTransport,
} from '../../lib/layer-3d/direct-transport';
import { hasSidePanel } from '../../lib/chrome/sidepanel-api';
import { shouldConsumeSnapshot } from '../../lib/layer-3d/active-view';
import { isRecord } from '../../lib/is-record';
import { DEFAULT_3D_VIEW_STATE } from '../../lib/layer-3d/view-state';
import { overlaySyncSignatureOf } from '../../lib/layer-3d/overlay-sync';
import { Scene3DStage } from '../../components/layer-3d/Scene3DStage';
import { CameraControls } from '../../components/layer-3d/CameraControls';
import { LayerInspectorPanel } from '../../components/layer-3d/LayerInspectorPanel';
import { createBaseline } from '../../lib/diff/baseline';
import { draftFrom3DNode } from '../../lib/edit-store/layer-3d-select';
import { newChangeId } from '../../lib/ids/uuid';
import { draftInputOf, type EditItem } from '../../lib/edit-store/types';
import type { SendDraftsResult } from '../../lib/edit-store/batch';
import { EditStoreProvider } from '../../lib/edit-store/provider';
import { useEditStore } from '../../lib/edit-store/use-edit-store';
import { createEditStoreProviderBridges } from './provider-bridges';
import { ConnectionStatus } from '../../components/ConnectionStatus';
import { PairingBanner, type PairingAutoStatus } from '../../components/PairingBanner';
import { PickToolbar } from '../../components/PickToolbar';
import { Breadcrumb } from '../../components/Breadcrumb';
import { ScopeSelector } from '../../components/ScopeSelector';
import { EditPanel } from '../../components/EditPanel';
import { BatchQueue } from '../../components/BatchQueue';
import { PlaygroundPanel } from '../../components/PlaygroundPanel';

// T-02~T-05 화면 통합 — 연결 상태·페어링·Pick·Breadcrumb·scope·편집 패널·배치 큐.
// 편집 상태는 EditStoreProvider(lib/edit-store)가 소유하고, 이 파일은 브라우저·데몬 어댑터만 연결한다.
// 보안: 페어링 토큰 원문은 화면·console 어디에도 노출하지 않는다(NFR-05).

/** INT-20261209-152451 — SidePanel 상단 모드 전환(기본 "편집"). */
const PANEL_MODES = ['edit', 'playground'] as const;
type PanelMode = (typeof PANEL_MODES)[number];

type Selection = {
  readonly pickId: string;
  readonly tabId: number;
  readonly frameId: number;
  readonly pageUrl: string;
  readonly reactTarget: ReactTarget;
  readonly styleContext: StyleContext;
  readonly warnings: readonly ChangeWarning[];
};

/** FR-15 — 3D '이 층 편집'이 rect 중심 컨텍스트 결과를 기다리는 동안 보관하는 요청 상태. */
type Pending3DEdit = {
  readonly pickId: string;
  readonly node: Layer3DNode;
  readonly snapshot: Layer3DSnapshot;
  readonly tabId: number;
  readonly frameId: number;
  readonly pageUrl: string;
  readonly styleContext?: StyleContext;
};

type ActiveTab = {
  readonly id: number;
  readonly url: string;
};

type HoverPinState = {
  readonly active: boolean;
  readonly mode: HoverPinMode;
  readonly tabId: number | null;
  readonly fallbackReason?: HoverPinFallbackReason;
};

const windowTimers: TimerApi = {
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (handle) => window.clearTimeout(handle as number),
};

const sendSetHoverPin = (
  tabId: number,
  enabled: boolean,
  mode: HoverPinMode,
  mountTokens?: readonly string[],
): void => {
  // 확장 컨텍스트 종료 등 — hover 고정 실패가 편집 흐름을 막지 않는다.
  fireAndForget(() =>
    browser.runtime.sendMessage({
      type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN,
      tabId,
      payload: {
        tabId,
        enabled,
        mode,
        ...(mountTokens === undefined ? {} : { mountTokens }),
      },
    }),
  );
};

const newPending3DId = (): string => `3d-${newChangeId()}`;

const originOf = (url: string): string => {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
};

/** INT-20261206-005147 FR-07 — SW 에는 window.screen 이 없으므로 SidePanel 의 가용 화면 영역을 전달한다. */
const screenWorkArea = ():
  | { readonly left: number; readonly top: number; readonly width: number; readonly height: number }
  | undefined => {
  const screen = (
    globalThis as {
      screen?: { availLeft?: number; availTop?: number; availWidth?: number; availHeight?: number };
    }
  ).screen;
  const width = screen?.availWidth;
  const height = screen?.availHeight;
  if (
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return undefined;
  }
  const left = Number.isInteger(screen?.availLeft) ? (screen?.availLeft as number) : 0;
  const top = Number.isInteger(screen?.availTop) ? (screen?.availTop as number) : 0;
  return { left, top, width, height };
};

/** B5 — Overlay 동기화 재전송 여부 판단용 초안 서명(changes·rawCss 변화 감지). */
const draftSignatureOf = (item: EditItem | null): string =>
  item === null
    ? ''
    : [
        item.changeId,
        item.changes.map((change) => `${change.property}:${change.after}`).join('|'),
        item.rawCss ?? '',
      ].join('\u0001');

const resolveActiveTab = async (): Promise<ActiveTab | null> => {
  try {
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    const id = activeTabIdOf(tabs);
    if (id === null) {
      return null;
    }
    const url = tabs.find((tab) => tab.id === id)?.url ?? '';
    return { id, url };
  } catch {
    return null;
  }
};

const resolveTabUrl = async (tabId: number): Promise<string> => {
  try {
    const tabs = await browser.tabs.query({ currentWindow: true });
    return tabs.find((tab) => tab.id === tabId)?.url ?? '';
  } catch {
    return '';
  }
};

/** FR-03 — 최초 Pick 또는 Breadcrumb 층 재선택(layerIndex) 편집 컨텍스트를 요청한다. */
const requestEditContext = async (selection: Selection, layerIndex?: number): Promise<boolean> => {
  try {
    await browser.runtime.sendMessage({
      type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST,
      tabId: selection.tabId,
      frameId: selection.frameId,
      payload: {
        pickId: selection.pickId,
        ...(layerIndex === undefined ? {} : { layerIndex }),
      },
    });
    return true;
  } catch {
    return false;
  }
};

const chainIndexOf = (
  chain: ReactTarget['componentChain'],
  target: ReactTarget['componentChain'][number],
): number =>
  chain.findIndex(
    (node) =>
      node.name === target.name &&
      node.location?.file === target.location?.file &&
      node.location?.line === target.location?.line &&
      node.location?.column === target.location?.column,
  );

const draftFromContext = (
  selection: Selection,
  context: EditContextResult,
  tabId: number,
  frameId: number,
  scope: ChangeScope,
): EditItem => {
  const baseline = createBaseline(context.authored, []);
  const styleContext: StyleContext = {
    ...selection.styleContext,
    viewportWidth: context.viewportWidth,
    colorScheme: context.colorScheme,
    cssVariables: context.cssVariables,
    pseudoState: 'default',
  };
  const reactTarget = context.reactTarget ?? selection.reactTarget;
  const slotSelector = reactTarget.slotSelector.trim();
  return {
    changeId: newChangeId(),
    tabId,
    frameId,
    origin: originOf(selection.pageUrl),
    pageUrl: selection.pageUrl,
    status: 'draft',
    reactTarget: { ...reactTarget, scope },
    styleContext,
    baseline,
    edits: {},
    units: {},
    changes: [],
    instanceCount: context.instanceCount,
    instanceCountTruncated: context.instanceCountTruncated,
    rootFontSizePx: context.rootFontSizePx,
    instanceConfirmed: false,
    previewEnabled: true,
    previewTargets: {
      scope,
      ...(slotSelector.length === 0 ? {} : { slotSelector }),
      mountTokens: context.targetKeySet,
    },
    ...(selection.warnings.length === 0 ? {} : { warnings: selection.warnings }),
  };
};

const isVisibleInViewport = (
  rect: LayerRect,
  viewportWidth: number,
  viewportHeight?: number,
): boolean =>
  rect.width > 0 &&
  rect.height > 0 &&
  rect.x + rect.width > 0 &&
  rect.y + rect.height > 0 &&
  rect.x < viewportWidth &&
  (viewportHeight === undefined || rect.y < viewportHeight);

const sidePanelAvailable = (): boolean => {
  try {
    return hasSidePanel((globalThis as { chrome?: { sidePanel?: unknown } }).chrome);
  } catch {
    return false;
  }
};

const noticeOfSend = (result: SendDraftsResult): string => {
  switch (result.kind) {
    case 'ok':
      return result.pairs.length === 0
        ? '전송할 초안이 없습니다.'
        : `${result.pairs.length}건을 전송했습니다.`;
    case 'partial':
      return `${result.pairs.length}건 전송, ${result.missingIds.length}건은 응답에서 확인되지 않았습니다.`;
    case 'pairing-required':
      return '재페어링이 필요합니다. csspicker-daemon pair 로 다시 연결하세요.';
    case 'invalid':
      return `전송 형식 오류: ${result.issues.length === 0 ? '요청을 확인하세요' : result.issues.join(' / ')}`;
    case 'rate_limited':
      return result.reason === 'queue-full'
        ? '대기 큐가 가득 찼습니다(1000건). 기존 변경을 처리한 뒤 다시 시도하세요.'
        : '데몬이 바쁩니다. 잠시 후 다시 시도하세요.';
    default:
      return '데몬에 연결할 수 없어 전송하지 못했습니다. 연결 상태를 확인하세요.';
  }
};

export function App() {
  // B1 — WXT auto-import `browser` 를 명시 주입한다(globalThis.browser 미설정 대응).
  // INT-20261206-005147 — 호스트 창 조회(windows.getCurrent)를 1회만 하도록 브리지를 고정한다.
  const [bridges] = useState(() => createEditStoreProviderBridges(browser));
  return (
    <EditStoreProvider {...bridges}>
      <SidePanel />
    </EditStoreProvider>
  );
}

function SidePanel() {
  const store = useEditStore();
  const [daemon, setDaemon] = useState<DaemonConnectionState>({ ws: 'closed', pairing: 'ok' });
  const [pickActive, setPickActive] = useState(false);
  const [mode, setMode] = useState<PanelMode>('edit');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [scope, setScope] = useState<ChangeScope>('instance');
  const [activeChainIndex, setActiveChainIndex] = useState<number | null>(null);
  const [catalogComputed, setCatalogComputed] = useState<Readonly<Record<string, string>> | null>(
    null,
  );
  const [portalBoundaryIndexes, setPortalBoundaryIndexes] = useState<readonly number[]>([]);
  const [pairingAuto, setPairingAuto] = useState<PairingAutoStatus>('waiting');
  const [repairRequired, setRepairRequired] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverPin, setHoverPin] = useState<HoverPinState>({
    active: false,
    mode: 'stylesheet-clone',
    tabId: null,
  });
  const [layer3d, setLayer3d] = useState<Layer3DControllerState | null>(null);
  const [spotlight, setSpotlight] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState({ rotateX: 0, rotateZ: 0 });
  const [isDragging3D, setIsDragging3D] = useState(false);
  const connectionRef = useRef<DaemonConnection | null>(null);
  const layer3dRef = useRef<Layer3DController | null>(null);
  const overlaySyncedSignatureRef = useRef<string | null>(null);
  /** INT-20261206-005147 — 별도 3D 창이 열린 대상 탭(탭별 'window' 모드 기준). */
  const [windowTabs, setWindowTabs] = useState<ReadonlySet<number>>(() => new Set());
  const windowTabsRef = useRef<ReadonlySet<number>>(windowTabs);
  /** 메시지 리스너(마운트 1회 등록)에서 최신 3D 편집 핸들러를 호출하기 위한 참조. */
  const handle3DEditRef = useRef<(node: Layer3DNode) => void>(() => undefined);

  const storeRef = useRef(store);
  const selectionRef = useRef<Selection | null>(selection);
  const scopeRef = useRef<ChangeScope>(scope);
  const contextPickRef = useRef<string | null>(null);
  const layerRequestRef = useRef<number | null>(null);
  const selectedIdRef = useRef<string | null>(selectedId);
  const hoverPinRef = useRef<HoverPinState>(hoverPin);
  const pairingAutoRef = useRef<PairingAutoWatch | null>(null);
  const pending3DEditRef = useRef<Pending3DEdit | null>(null);
  /** F-4 — 탭 네비게이션 직후 늦은 PICK_RESULT 로 이전 라우트 선택이 되살아나는 것을 막는다. */
  const blockedPickTabRef = useRef<number | null>(null);
  /** FR-09 — 마지막 SET_HOVER_PIN 요청(해제 결과를 active=false 로 수렴시키는 기준). */
  const lastHoverRequestRef = useRef<{ readonly enabled: boolean; readonly mode: HoverPinMode }>({
    enabled: false,
    mode: 'stylesheet-clone',
  });

  const applyHoverPin = (next: HoverPinState): void => {
    hoverPinRef.current = next;
    setHoverPin(next);
  };

  /** FR-09 — 실제 전송과 마지막 요청을 함께 기록해 결과 active 를 요청 기준으로 수렴시킨다. */
  const sendHoverPin = (
    tabId: number,
    enabled: boolean,
    mode: HoverPinMode,
    mountTokens?: readonly string[],
  ): void => {
    lastHoverRequestRef.current = { enabled, mode };
    sendSetHoverPin(tabId, enabled, mode, mountTokens);
  };

  const releaseHoverPin = (clearItemId: string | null = selectedIdRef.current): void => {
    const previous = hoverPinRef.current;
    if (!previous.active) {
      return;
    }
    if (previous.tabId !== null) {
      sendHoverPin(previous.tabId, false, previous.mode);
    }
    applyHoverPin({ active: false, mode: previous.mode, tabId: previous.tabId });
    if (clearItemId !== null) {
      storeRef.current.dispatch({
        type: 'item/updateMeta',
        changeId: clearItemId,
        patch: { hoverPinFallbackReason: null },
      });
    }
  };

  /** 선택 대상 탭(Pick 선택 우선, 없으면 활성 탭). */
  const currentTabId = (): number | null =>
    selectionRef.current?.tabId ?? storeRef.current.state.activeTabId;

  /** INT-20261206-005147 FR-05 — 탭별 별도 창 여부를 기록하고 현재 탭이면 컨테이너 모드를 맞춘다. */
  const markWindowTab = (tabId: number, open: boolean): void => {
    const current = windowTabsRef.current;
    if (current.has(tabId) !== open) {
      const next = new Set(current);
      if (open) {
        next.add(tabId);
      } else {
        next.delete(tabId);
      }
      windowTabsRef.current = next;
      setWindowTabs(next);
    }
    const controller = layer3dRef.current;
    if (controller === null || tabId !== currentTabId()) {
      return;
    }
    if (open) {
      controller.setContainerMode('window');
    } else if (controller.getState().viewState.containerMode === 'window') {
      controller.setContainerMode('sidepanel');
    }
  };

  /**
   * F1·F-4 — 탭 전환·네비게이션 시 인플라이트 요청 상태를 폐기하고 전역 선택 UI 를 초기화한다.
   * `clearHoverMeta` 가 true 면 선택 항목의 hover 폴백 메타도 지운다.
   */
  const resetSelection = (blockedTabId: number, clearHoverMeta: boolean): void => {
    blockedPickTabRef.current = blockedTabId;
    selectionRef.current = null;
    contextPickRef.current = null;
    layerRequestRef.current = null;
    pending3DEditRef.current = null;
    setSelection(null);
    setSelectedId(null);
    setActiveChainIndex(null);
    setPortalBoundaryIndexes([]);
    releaseHoverPin(clearHoverMeta ? selectedIdRef.current : null);
  };

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const previousSelectedRef = useRef<string | null>(null);

  useEffect(() => {
    const previous = previousSelectedRef.current;
    previousSelectedRef.current = selectedId;
    if (previous !== null && previous !== selectedId) {
      releaseHoverPin(previous);
    }
  }, [selectedId]);

  const previousActiveTabRef = useRef<number | null>(store.state.activeTabId);

  useEffect(() => {
    const previous = previousActiveTabRef.current;
    previousActiveTabRef.current = store.state.activeTabId;
    if (previous !== null && previous !== store.state.activeTabId) {
      // F1 — 탭 전환 시 이전 탭의 인플라이트 결과를 폐기하고 전역 선택 UI 를 초기화한다.
      resetSelection(previous, true);
      layer3dRef.current?.reset();
      // INT-20261206-005147 — reset 은 'window' 모드를 보존하므로 새 탭 기준으로 다시 맞춘다.
      const nextTabId = store.state.activeTabId;
      if (nextTabId !== null) {
        layer3dRef.current?.setContainerMode(
          windowTabsRef.current.has(nextTabId) ? 'window' : 'sidepanel',
        );
      }
    }
  }, [store.state.activeTabId]);

  useEffect(() => {
    // E-10 — SidePanel 재오픈·탭 전환 시 별도 창 열림 상태를 SW 에 조회해 중복 구독을 막는다.
    const tabId = store.state.activeTabId;
    if (tabId === null) {
      return;
    }
    let cancelled = false;
    const query = (): void => {
      void Promise.resolve()
        .then(() =>
          browser.runtime.sendMessage({
            type: FEATURE_MESSAGE_TYPES.QUERY_DETACHED_3D_WINDOW,
            payload: { tabId },
          }),
        )
        .then(
          (response) => {
            if (!cancelled && isRecord(response) && response['kind'] === 'ok') {
              markWindowTab(tabId, response['open'] === true);
            }
          },
          () => undefined,
        );
    };
    query();
    // D1 — SW 유휴 중 별도 창이 닫히면 'closed' 통지가 유실되므로, window 모드인 동안
    // SidePanel 이 다시 보이거나 포커스될 때 열림 상태를 재확인해 sidepanel 모드로 복귀한다.
    const recheck = (): void => {
      if (windowTabsRef.current.has(tabId) && document.visibilityState !== 'hidden') {
        query();
      }
    };
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', recheck);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, [store.state.activeTabId]);

  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);

  useEffect(() => {
    scopeRef.current = scope;
  }, [scope]);

  useEffect(() => {
    // FR-13~FR-15·INT-20261206-005146 — 3D 뷰 상태 컨트롤러.
    // 직접 통신(browser.tabs.sendMessage/connect)을 우선 시도하고 실패 시 SW 중계로 폴백한다.
    const controller = createLayer3DController({
      requestDirectSnapshot: async (request) => {
        const tabId = currentTabId();
        if (tabId === null) {
          return null;
        }
        const tabsApi = (browser as { tabs?: DirectTabsTransport }).tabs;
        if (tabsApi === undefined || typeof tabsApi.sendMessage !== 'function') {
          return null;
        }
        const pageUrl = selectionRef.current?.pageUrl ?? '';
        const expectedOrigin = pageUrl.length > 0 ? originOf(pageUrl) : '';
        return await requestDirect3DSnapshot(
          tabsApi,
          tabId,
          request,
          expectedOrigin.length > 0 ? expectedOrigin : undefined,
        );
      },
      requestCapture: (request) => {
        const tabId = currentTabId();
        if (tabId === null) {
          return;
        }
        // 확장 컨텍스트 종료 등 — 3D 캡처 실패가 편집 흐름을 막지 않는다.
        fireAndForget(() =>
          browser.runtime.sendMessage({
            type: FEATURE_MESSAGE_TYPES.CAPTURE_3D_SNAPSHOT,
            tabId,
            payload: {
              mode: request.mode,
              ...(request.targetPoint === undefined ? {} : { targetPoint: request.targetPoint }),
            },
          }),
        );
      },
      createDraftInput: () => {
        const current = selectionRef.current;
        return {
          tabId: current?.tabId ?? storeRef.current.state.activeTabId ?? 0,
          frameId: current?.frameId ?? 0,
          origin: current === null ? '' : originOf(current.pageUrl),
          pageUrl: current?.pageUrl ?? '',
          ...(current === null ? {} : { styleContext: current.styleContext }),
        };
      },
      onStateChange: (state) => {
        setLayer3d(state);
      },
    });
    layer3dRef.current = controller;
    setLayer3d(controller.getState());
    return () => {
      controller.dispose();
      layer3dRef.current = null;
    };
  }, []);

  useEffect(() => {
    // 외부 시스템(데몬 WS) 동기화 — SidePanel 이 장수명 WS 호스트다(§6.4.1).
    const connection = createDaemonConnection({
      wsFactory: (url, protocols) => new WebSocket(url, protocols),
      fetchFn: ((url, init) => fetch(url, init)) as FetchLike,
      storage: {
        get: (key) => browser.storage.session.get(key),
        set: (items) => browser.storage.session.set(items),
        remove: (key) => browser.storage.session.remove(key),
      },
      timers: windowTimers,
      getLocalUnresolvedIds: () => storeRef.current.getLocalUnresolvedIds(),
      onEvent: (event) => storeRef.current.onDaemonEvent(event),
      onSyncResolved: (resolved) => storeRef.current.onSyncResolved(resolved),
      onStateChange: setDaemon,
    });
    connectionRef.current = connection;
    void connection.start();
    return () => {
      connectionRef.current = null;
      connection.stop();
    };
  }, []);

  useEffect(() => {
    // E-23 — 자동 페어링 대기(60초) → 실패 시에만 복사 폴백을 노출한다.
    const watch = createPairingAutoWatch({
      timeoutMs: PAIR_CODE_TTL_MS,
      onStatus: setPairingAuto,
      timers: windowTimers,
    });
    pairingAutoRef.current = watch;
    if (daemon.pairing === 'required') {
      watch.start();
    }
    return () => {
      watch.dispose();
      if (pairingAutoRef.current === watch) {
        pairingAutoRef.current = null;
      }
    };
  }, [daemon.pairing]);

  useEffect(() => {
    void resolveActiveTab().then((tab) => {
      if (tab !== null) {
        storeRef.current.setActiveTab(tab.id);
      }
    });
  }, []);

  const sendHighlight2D = (
    node: { readonly nodeId: string; readonly rect: LayerRect } | null,
  ): void => {
    const tabId = currentTabId();
    if (tabId === null) {
      return;
    }
    // 확장 컨텍스트 종료 등 — 하이라이트 실패는 무시한다.
    fireAndForget(() =>
      browser.runtime.sendMessage({
        type: FEATURE_MESSAGE_TYPES.HIGHLIGHT_2D_NODE,
        tabId,
        payload:
          node === null ? { tabId, nodeId: null } : { tabId, nodeId: node.nodeId, rect: node.rect },
      }),
    );
  };

  const select3DNodeById = (nodeId: string): void => {
    layer3dRef.current?.selectNode(nodeId);
    const node =
      layer3dRef.current
        ?.getState()
        .snapshot?.nodes.find((candidate) => candidate.nodeId === nodeId) ?? null;
    sendHighlight2D(node);
  };

  useEffect(() => {
    const acceptPick = async (
      payload: {
        readonly requestId: string;
        readonly reactTarget: ReactTarget;
        readonly styleContext: StyleContext;
        readonly warnings: readonly ChangeWarning[];
      },
      tabId: number | null,
      frameId: number,
    ): Promise<void> => {
      const tab =
        tabId === null ? await resolveActiveTab() : { id: tabId, url: await resolveTabUrl(tabId) };
      if (tab === null) {
        setNotice('활성 탭을 찾지 못했습니다.');
        return;
      }
      const next: Selection = {
        pickId: payload.requestId,
        tabId: tab.id,
        frameId,
        pageUrl: tab.url,
        reactTarget: payload.reactTarget,
        styleContext: payload.styleContext,
        warnings: payload.warnings,
      };
      const fiberMissing = payload.warnings.some(
        (warning) => warning.code === 'react-fiber-not-found',
      );
      selectionRef.current = next;
      setSelection(next);
      setSelectedId(null);
      // E-15 — Fiber 미탐지 시 활성 체인 없이 instance·Raw CSS 로 제한한다.
      setActiveChainIndex(fiberMissing ? null : 0);
      setCatalogComputed(null);
      setPortalBoundaryIndexes([]);
      scopeRef.current = 'instance';
      setScope('instance');
      contextPickRef.current = null;
      layerRequestRef.current = null;
      storeRef.current.setActiveTab(tab.id);
      if (!(await requestEditContext(next))) {
        setNotice('편집 컨텍스트를 요청하지 못했습니다.');
      }
    };

    const listener = (
      message: unknown,
      _sender?: unknown,
      sendResponse?: (response: unknown) => void,
    ): boolean => {
      if (typeof message !== 'object' || message === null) {
        return false;
      }
      const record = message as {
        readonly type?: unknown;
        readonly payload?: unknown;
        readonly tabId?: unknown;
        readonly frameId?: unknown;
      };
      const tabId = typeof record.tabId === 'number' ? record.tabId : null;
      const frameId = typeof record.frameId === 'number' ? record.frameId : 0;
      // F1 — activeTabId 단일 기준(전환 직후 이전 탭 selection 보다 우선).
      const expectedTabId = storeRef.current.state.activeTabId ?? selectionRef.current?.tabId;
      const fromOtherTab = tabId !== null && expectedTabId !== null && tabId !== expectedTabId;

      if (record.type === RUNTIME_MESSAGE_TYPES.PICK_RESULT) {
        if (tabId !== null && blockedPickTabRef.current === tabId) {
          return false;
        }
        if (fromOtherTab) {
          return false;
        }
        if (!isPickResultPayload(record.payload) || !record.payload.ok) {
          return false;
        }
        const payload = record.payload;
        void acceptPick(payload, tabId, frameId);
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT) {
        const parsedError = parseEditContextErrorResult(record.payload);
        if (parsedError.ok) {
          const pending3D = pending3DEditRef.current;
          if (
            pending3D !== null &&
            pending3D.pickId === parsedError.value.pickId &&
            (parsedError.value.error === 'SNAPSHOT_NODE_EVICTED' ||
              parsedError.value.error === 'SNAPSHOT_NODE_UNMOUNTED')
          ) {
            pending3DEditRef.current = null;
            setNotice('3D 스냅샷이 만료되었거나 요소가 변경되어 다시 수집합니다.');
            layer3dRef.current?.refresh();
            return false;
          }
          if (selectionRef.current?.pickId === parsedError.value.pickId) {
            layerRequestRef.current = null;
            setNotice('선택한 요소 정보가 만료되었습니다. 다시 Pick하세요.');
          }
          return false;
        }
        const parsed = parseEditContextResult(record.payload);
        if (!parsed.ok) {
          return false;
        }
        setCatalogComputed(parsed.value.catalogComputed ?? null);
        const pending3D = pending3DEditRef.current;
        if (pending3D !== null && parsed.value.pickId === pending3D.pickId) {
          pending3DEditRef.current = null;
          const item = draftFrom3DNode({
            node: pending3D.node,
            snapshot: pending3D.snapshot,
            tabId: pending3D.tabId,
            frameId: pending3D.frameId,
            origin: originOf(pending3D.pageUrl),
            pageUrl: pending3D.pageUrl,
            context: parsed.value,
            ...(pending3D.styleContext === undefined
              ? {}
              : { styleContext: pending3D.styleContext }),
          });
          if (item === null) {
            setNotice(
              '이 층에는 편집할 React 타깃이 없습니다 — 인스펙터의 상위 폴백 안내를 확인하세요.',
            );
            return false;
          }
          storeRef.current.dispatch({ type: 'draft/add', item });
          setSelectedId(item.changeId);
          setPortalBoundaryIndexes(parsed.value.portalBoundaryIndexes);
          setNotice(`3D 선택을 편집 초안으로 추가했습니다 (${pending3D.node.componentName}).`);
          return false;
        }
        const current = selectionRef.current;
        if (current === null || parsed.value.pickId !== current.pickId) {
          return false;
        }
        // MAIN 은 층 재선택 결과에만 reactTarget 을 채운다(FR-03).
        const isLayerResult = parsed.value.reactTarget !== undefined;
        let nextSelection = current;
        if (isLayerResult) {
          const layerIndex = layerRequestRef.current;
          if (layerIndex === null) {
            return false; // 중복 층 재선택 응답
          }
          layerRequestRef.current = null;
          nextSelection = {
            ...current,
            reactTarget: parsed.value.reactTarget ?? current.reactTarget,
          };
          const clicked = current.reactTarget.componentChain[layerIndex];
          if (clicked !== undefined) {
            const matched = chainIndexOf(nextSelection.reactTarget.componentChain, clicked);
            setActiveChainIndex(matched >= 0 ? matched : 0);
          }
          selectionRef.current = nextSelection;
          setSelection(nextSelection);
          // FR-11·E-14 — Breadcrumb 층 재선택 시 가시 영역 내 유효 rect 면 2D 하이라이트를 이동한다.
          if (
            parsed.value.rect !== undefined &&
            isVisibleInViewport(
              parsed.value.rect,
              parsed.value.viewportWidth,
              parsed.value.viewportHeight,
            )
          ) {
            const highlightLabel =
              clicked?.name ?? nextSelection.reactTarget.componentChain[0]?.name ?? 'layer';
            sendHighlight2D({ nodeId: highlightLabel, rect: parsed.value.rect });
          }
          // 기존 draft 가 있으면 새 changeId 로 교체한다(편집 이력은 새 층 기준으로 초기화).
          const previousId = selectedIdRef.current;
          const previous =
            previousId === null
              ? undefined
              : storeRef.current.state.items.find(
                  (entry) =>
                    entry.changeId === previousId &&
                    entry.status === 'draft' &&
                    entry.tabId === nextSelection.tabId,
                );
          if (previous !== undefined) {
            storeRef.current.dispatch({ type: 'item/remove', changeId: previous.changeId });
          }
        } else {
          if (contextPickRef.current === parsed.value.pickId) {
            return false;
          }
          contextPickRef.current = parsed.value.pickId;
        }
        setPortalBoundaryIndexes(parsed.value.portalBoundaryIndexes);
        const item = draftFromContext(
          nextSelection,
          parsed.value,
          tabId ?? nextSelection.tabId,
          frameId || nextSelection.frameId,
          scopeRef.current,
        );
        storeRef.current.dispatch({ type: 'draft/add', item });
        setSelectedId(item.changeId);
        if (
          !nextSelection.warnings.some((warning) => warning.code === 'react-fiber-not-found') &&
          layer3dRef.current?.getState().viewState.containerMode !== 'window'
        ) {
          layer3dRef.current?.requestCapture('subtree-focus');
        }
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.PICK_STATE) {
        const parsed = parsePickState(record.payload);
        if (!parsed.ok || fromOtherTab) {
          return false;
        }
        setPickActive(parsed.value.enabled);
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.PREVIEW_SET_RESULT) {
        const parsed = parsePreviewSetResult(record.payload);
        if (!parsed.ok || fromOtherTab) {
          return false;
        }
        const item = storeRef.current.state.items.find(
          (entry) => entry.changeId === parsed.value.changeId,
        );
        if (item !== undefined) {
          storeRef.current.dispatch({
            type: 'item/updateMeta',
            changeId: item.changeId,
            patch: { detachedTarget: parsed.value.marked > 0 ? false : parsed.value.detached },
          });
        }
        return false;
      }

      // INT-20261206-005147 FR-05 — 현재 탭이 별도 창에 표시 중이면 SidePanel 은 구독하지 않는다.
      const boundTabId = expectedTabId ?? tabId;
      const consumes3D = shouldConsumeSnapshot(
        'sidepanel',
        layer3dRef.current?.getState().viewState.containerMode ?? 'sidepanel',
        tabId ?? boundTabId,
        boundTabId,
      );

      if (record.type === FEATURE_MESSAGE_TYPES.SNAPSHOT_3D_RESULT) {
        const parsed = parseSnapshot3DResult(record.payload);
        if (!parsed.ok || fromOtherTab || !consumes3D) {
          return false;
        }
        layer3dRef.current?.applySnapshot(parsed.value);
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.SNAPSHOT_DIRTY) {
        const parsed = parseSnapshotDirty(record.payload);
        if (!parsed.ok || fromOtherTab || !consumes3D) {
          return false;
        }
        layer3dRef.current?.applyDirty(parsed.value.reason);
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.LAYER3D_OVERLAY_CLOSED) {
        if (!parseLayer3DOverlayClosed(record.payload).ok || fromOtherTab) {
          return false;
        }
        layer3dRef.current?.toggleOverlay(false);
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.LAYER3D_OVERLAY_SELECTED) {
        const parsed = parseLayer3DOverlaySelected(record.payload);
        if (!parsed.ok || fromOtherTab) {
          return false;
        }
        select3DNodeById(parsed.value.nodeId);
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.DETACHED_3D_WINDOW_STATUS) {
        const parsed = parseDetached3DWindowStatus(record.payload);
        if (!parsed.ok) {
          return false;
        }
        if (parsed.value.status === 'open') {
          markWindowTab(parsed.value.tabId, true);
        } else if (parsed.value.status === 'closed' || parsed.value.status === 'target-closed') {
          markWindowTab(parsed.value.tabId, false);
        }
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.LAYER3D_WINDOW_SELECTED) {
        // 별도 창(popup) 직접 발신 — envelope tabId 가 없으므로 payload.tabId 로 탭 일치를 검사한다.
        const parsed = parseLayer3DWindowSelected(record.payload);
        if (!parsed.ok) {
          return false;
        }
        const windowTabId = parsed.value.tabId;
        if (
          expectedTabId !== null &&
          expectedTabId !== undefined &&
          windowTabId !== expectedTabId
        ) {
          sendResponse?.({ kind: 'error' });
          return false;
        }
        const controller = layer3dRef.current;
        if (parsed.value.snapshot !== undefined) {
          // D-12 — 편집 큐는 SidePanel 단일 소유이므로 창의 층 구조·바인딩을 받아 초안을 만든다.
          controller?.applySnapshot({
            snapshot: parsed.value.snapshot,
            ...(parsed.value.snapshotId === undefined
              ? {}
              : { snapshotId: parsed.value.snapshotId }),
          });
        }
        controller?.selectNode(parsed.value.nodeId);
        if (parsed.value.edit === true) {
          const node = controller
            ?.getState()
            .snapshot?.nodes.find((candidate) => candidate.nodeId === parsed.value.nodeId);
          if (node === undefined) {
            sendResponse?.({ kind: 'error' });
            return false;
          }
          handle3DEditRef.current(node);
        }
        sendResponse?.({ kind: 'ok' });
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT) {
        const parsed = parseSetHoverPinResult(record.payload);
        if (!parsed.ok) {
          return false;
        }
        const current = hoverPinRef.current;
        const resultTab = parsed.value.tabId ?? tabId;
        if (resultTab !== null && current.tabId !== null && resultTab !== current.tabId) {
          return false;
        }
        // FR-09 — 결과 active 는 마지막 요청의 enabled 를 따른다(해제 결과를 ON 으로 되돌리지 않음).
        const requestedActive = lastHoverRequestRef.current.enabled;
        // content 결과에는 fallbackReason 이 없으므로 SW 폴백 배지를 유지한다(E-05).
        const fallback = requestedActive
          ? (parsed.value.fallbackReason ??
            (parsed.value.appliedMode === 'stylesheet-clone' ? current.fallbackReason : undefined))
          : undefined;
        applyHoverPin({
          active: requestedActive,
          mode: parsed.value.appliedMode,
          tabId: resultTab ?? current.tabId,
          ...(fallback === undefined ? {} : { fallbackReason: fallback }),
        });
        if (selectedIdRef.current !== null) {
          storeRef.current.dispatch({
            type: 'item/updateMeta',
            changeId: selectedIdRef.current,
            patch: {
              hoverPinMode: parsed.value.appliedMode,
              hoverPinFallbackReason: requestedActive ? (fallback ?? null) : null,
              hoverPinBlockedCount: requestedActive ? (parsed.value.blockedCount ?? 0) : 0,
            },
          });
        }
        return false;
      }

      if (record.type === RUNTIME_MESSAGE_TYPES.TAB_REMOVED) {
        if (tabId !== null) {
          storeRef.current.handleTabRemoved(tabId);
        }
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.TAB_NAVIGATED) {
        const parsed = parseTabNavigated(record.payload);
        if (!parsed.ok) {
          return false;
        }
        const navTabId = parsed.value.tabId;
        // E-07 — 배경 탭 네비게이션은 목록(draft)만 정리하고 활성 탭 UI/hover 는 유지한다.
        const activeTabId = storeRef.current.state.activeTabId ?? selectionRef.current?.tabId;
        if (navTabId === activeTabId) {
          // F-4 — 이전 라우트의 인플라이트 응답이 새 draft 를 추가하지 못하도록 요청 상태를 폐기한다.
          resetSelection(navTabId, false);
        }
        storeRef.current.dispatch({ type: 'tab/navigated', tabId: navTabId });
        return false;
      }

      if (record.type === RUNTIME_MESSAGE_TYPES.PAIRING_UPDATED) {
        pairingAutoRef.current?.succeed();
        setPairingAuto('success');
        setRepairRequired(false);
        void connectionRef.current?.start();
        return false;
      }
      return false;
    };

    browser.runtime.onMessage.addListener(listener);
    return () => browser.runtime.onMessage.removeListener(listener);
  }, []);

  const togglePick = async (): Promise<void> => {
    const tab = await resolveActiveTab();
    if (tab === null) {
      setNotice('활성 탭을 찾지 못했습니다.');
      return;
    }
    storeRef.current.setActiveTab(tab.id);
    const next = !pickActive;
    if (next) {
      // F-4 — 사용자가 새 Pick 을 시작하면 이전 네비게이션 차단을 해제한다.
      blockedPickTabRef.current = null;
    }
    setPickActive(next);
    setNotice(null);
    try {
      await browser.runtime.sendMessage({
        type: FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE,
        tabId: tab.id,
        payload: { tabId: tab.id, enabled: next },
      });
    } catch {
      setPickActive(!next);
      setNotice('Pick 모드를 전환하지 못했습니다.');
    }
  };

  const selectedDraft =
    store.state.items.find(
      (item) =>
        item.changeId === selectedId &&
        item.status === 'draft' &&
        (store.state.activeTabId === null || item.tabId === store.state.activeTabId),
    ) ?? null;
  const overlayDraftSignature = overlaySyncSignatureOf(
    draftSignatureOf(selectedDraft),
    layer3d?.viewState ?? DEFAULT_3D_VIEW_STATE,
  );

  /** FR-03 — Breadcrumb 층 클릭 시 그 층의 호스트 요소로 컨텍스트를 재수집한다. */
  const handleChainSelect = (index: number): void => {
    const current = selectionRef.current;
    if (current === null) {
      return;
    }
    const node = current.reactTarget.componentChain[index];
    if (node === undefined || node.location === undefined) {
      return; // location 없는 층은 기존대로 비활성(툴팁 사유).
    }
    layerRequestRef.current = index;
    setActiveChainIndex(index);
    void requestEditContext(current, index).then((sent) => {
      if (!sent) {
        layerRequestRef.current = null;
        setNotice('편집 컨텍스트를 요청하지 못했습니다.');
      }
    });
  };

  const handleScopeChange = (next: ChangeScope): void => {
    scopeRef.current = next;
    setScope(next);
    if (selectedDraft !== null) {
      store.updateDraft(selectedDraft.changeId, { scope: next });
    }
  };

  const handleHoverPinToggle = (enabled: boolean, mode: HoverPinMode): void => {
    const tabId = currentTabId();
    if (tabId === null) {
      setNotice('활성 탭을 찾지 못했습니다.');
      return;
    }
    const item = storeRef.current.state.items.find(
      (entry) => entry.changeId === selectedIdRef.current && entry.tabId === tabId,
    );
    const mountTokens = item?.previewTargets.mountTokens;
    applyHoverPin({
      active: enabled,
      mode,
      tabId,
      ...(enabled || hoverPinRef.current.fallbackReason === undefined
        ? {}
        : { fallbackReason: hoverPinRef.current.fallbackReason }),
    });
    sendHoverPin(tabId, enabled, mode, mountTokens);
    if (!enabled && item !== undefined) {
      storeRef.current.dispatch({
        type: 'item/updateMeta',
        changeId: item.changeId,
        patch: { hoverPinFallbackReason: null },
      });
    }
  };

  const handleSend = async (): Promise<void> => {
    const currentSelected = selectedId;
    const result = await store.sendPending();
    setNotice(noticeOfSend(result));
    if (result.kind === 'pairing-required') {
      setRepairRequired(true);
    }
    if (result.kind === 'ok' || result.kind === 'partial') {
      const pair = result.pairs.find((entry) => entry.fromId === currentSelected);
      if (pair !== undefined) {
        setSelectedId(pair.toId);
      }
    }
  };

  const handle3DEdit = (node: Layer3DNode): void => {
    const controller = layer3dRef.current;
    const state = controller?.getState();
    const snapshot = state?.snapshot ?? null;
    if (controller === null || snapshot === null) {
      setNotice('3D 스냅샷이 없습니다. Pick 후 3D 스테이지를 먼저 캡처하세요.');
      return;
    }
    const snapshotId = state?.snapshotId ?? null;
    if (snapshotId === null) {
      setNotice('3D 스냅샷 바인딩이 없어 다시 수집합니다.');
      controller.refresh();
      return;
    }
    controller.selectNode(node.nodeId);
    const tabId = currentTabId();
    if (tabId === null) {
      setNotice('활성 탭을 찾지 못했습니다.');
      return;
    }
    const frameId = selectionRef.current?.frameId ?? 0;
    const pageUrl = selectionRef.current?.pageUrl ?? '';
    const styleContext = selectionRef.current?.styleContext;
    const pickId = newPending3DId();
    // INT-20261206-005146 — 좌표 재 hit-test 대신 snapshot-node 비좌표 바인딩으로 편집 대상을 전달한다.
    pending3DEditRef.current = {
      pickId,
      node,
      snapshot,
      tabId,
      frameId,
      pageUrl,
      ...(styleContext === undefined ? {} : { styleContext }),
    };
    try {
      void Promise.resolve(
        browser.runtime.sendMessage({
          type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST,
          tabId,
          frameId,
          payload: {
            pickId,
            snapshotNode: { snapshotId, nodeId: node.nodeId },
          },
        }),
      ).catch(() => {
        pending3DEditRef.current = null;
        setNotice('편집 컨텍스트를 요청하지 못했습니다.');
      });
    } catch {
      pending3DEditRef.current = null;
      setNotice('편집 컨텍스트를 요청하지 못했습니다.');
    }
  };

  useEffect(() => {
    handle3DEditRef.current = handle3DEdit;
  });

  const handleOpenOverlay = (): void => {
    const current = layer3d;
    if (current === null || current.snapshot === null) {
      setNotice('3D 스냅샷이 없습니다. Pick 후 3D 스테이지를 먼저 캡처하세요.');
      return;
    }
    const tabId = currentTabId();
    if (tabId === null) {
      setNotice('활성 탭을 찾지 못했습니다.');
      return;
    }
    const open = !current.overlayOpen;
    // FR-14 — Overlay 에도 현재 편집 초안을 넘겨 SidePanel ↔ Overlay 동기화를 유지한다(읽기 전용 표시).
    const items = storeRef.current.state.items;
    const draftItem = open
      ? (items.find(
          (item) =>
            item.changeId === selectedIdRef.current &&
            item.status === 'draft' &&
            item.tabId === tabId,
        ) ?? items.find((item) => item.status === 'draft' && item.tabId === tabId))
      : undefined;
    try {
      void Promise.resolve(
        browser.runtime.sendMessage({
          type: FEATURE_MESSAGE_TYPES.TOGGLE_OVERLAY_MODE,
          tabId,
          payload: {
            tabId,
            open,
            syncedState: current.viewState,
            snapshot: current.snapshot,
            ...(current.cloneBundle === null ? {} : { cloneBundle: current.cloneBundle }),
            ...(draftItem === undefined ? {} : { editDraft: draftInputOf(draftItem) }),
          },
        }),
      ).catch(() => undefined);
    } catch {
      setNotice('Overlay 모드를 요청하지 못했습니다.');
      return;
    }
    overlaySyncedSignatureRef.current = open
      ? overlaySyncSignatureOf(draftSignatureOf(draftItem ?? null), current.viewState)
      : null;
    layer3dRef.current?.toggleOverlay(open);
    if (open && !sidePanelAvailable()) {
      setNotice(
        '[안내] chrome.sidePanel을 사용할 수 없어 Overlay로 표시합니다 — Escape로 복귀합니다.',
      );
    }
  };

  /** INT-20261206-005147 FR-01·E-11 — Overlay 를 먼저 닫고 별도 3D 창을 연다(기존 창이면 포커스). */
  const handleOpenWindow = (): void => {
    const tabId = currentTabId();
    if (tabId === null) {
      setNotice('활성 탭을 찾지 못했습니다.');
      return;
    }
    if (windowTabsRef.current.has(tabId)) {
      handleFocusWindow();
      return;
    }
    if (layer3d?.overlayOpen === true) {
      handleOpenOverlay();
    }
    const viewState = layer3dRef.current?.getState().viewState ?? DEFAULT_3D_VIEW_STATE;
    const workArea = screenWorkArea();
    void Promise.resolve()
      .then(() =>
        browser.runtime.sendMessage({
          type: FEATURE_MESSAGE_TYPES.OPEN_DETACHED_3D_WINDOW,
          payload: {
            tabId,
            ...(workArea === undefined ? {} : { workArea }),
            initialViewState: { ...viewState, containerMode: 'window' },
          },
        }),
      )
      .then(
        (response) => {
          if (isRecord(response) && response['kind'] === 'ok') {
            markWindowTab(tabId, true);
            return;
          }
          setNotice('별도 3D 창을 열지 못했습니다 — 로컬 개발 페이지 탭에서 다시 시도하세요.');
        },
        () => setNotice('별도 3D 창을 열지 못했습니다.'),
      );
  };

  const handleFocusWindow = (): void => {
    const tabId = currentTabId();
    if (tabId === null) {
      return;
    }
    void Promise.resolve()
      .then(() =>
        browser.runtime.sendMessage({
          type: FEATURE_MESSAGE_TYPES.FOCUS_DETACHED_3D_WINDOW,
          payload: { tabId },
        }),
      )
      .then(
        (response) => {
          if (!isRecord(response) || response['kind'] !== 'ok') {
            markWindowTab(tabId, false);
            setNotice('별도 3D 창을 찾지 못해 SidePanel로 복귀했습니다.');
          }
        },
        () => undefined,
      );
  };

  const handleCloseWindow = (): void => {
    const tabId = currentTabId();
    if (tabId === null) {
      return;
    }
    markWindowTab(tabId, false);
    fireAndForget(() =>
      browser.runtime.sendMessage({
        type: FEATURE_MESSAGE_TYPES.CLOSE_DETACHED_3D_WINDOW,
        payload: { tabId },
      }),
    );
  };

  useEffect(() => {
    // B5 — Overlay 가 열린 동안 선택 draft 의 changes/rawCss 변화를 200ms 디바운스로 재동기화한다.
    if (layer3d?.overlayOpen !== true || selectedDraft === null) {
      overlaySyncedSignatureRef.current = null;
      return;
    }
    if (overlaySyncedSignatureRef.current === overlayDraftSignature) {
      return;
    }
    const current = layer3dRef.current?.getState();
    const snapshot = current?.snapshot ?? null;
    if (current === null || current === undefined || snapshot === null) {
      return;
    }
    const tabId = selectedDraft.tabId;
    const syncedState = current.viewState;
    const editDraft = draftInputOf(selectedDraft);
    const signature = overlayDraftSignature;
    const handle = window.setTimeout(() => {
      overlaySyncedSignatureRef.current = signature;
      // 확장 컨텍스트 종료 등 — Overlay 동기화 실패가 편집 흐름을 막지 않는다.
      fireAndForget(() =>
        browser.runtime.sendMessage({
          type: FEATURE_MESSAGE_TYPES.TOGGLE_OVERLAY_MODE,
          tabId,
          payload: {
            tabId,
            open: true,
            syncedState,
            snapshot,
            ...(current.cloneBundle === null ? {} : { cloneBundle: current.cloneBundle }),
            editDraft,
          },
        }),
      );
    }, 200);
    return () => window.clearTimeout(handle);
  }, [layer3d?.overlayOpen, overlayDraftSignature, selectedDraft]);

  const handle3DFullPageToggle = (): void => {
    const controller = layer3dRef.current;
    if (controller === null) {
      return;
    }
    const currentMode = controller.getState().lastMode;
    controller.requestCapture(currentMode === 'full-page' ? 'subtree-focus' : 'full-page');
  };

  const handle3DRefresh = (): void => {
    layer3dRef.current?.refresh();
  };

  const handle3DFocusNode = (nodeId: string): void => {
    const controller = layer3dRef.current;
    const snapshot = controller?.getState().snapshot ?? null;
    if (controller === null || snapshot === null) {
      return;
    }
    const node = snapshot.nodes.find((candidate) => candidate.nodeId === nodeId);
    if (node === undefined) {
      return;
    }
    select3DNodeById(nodeId);
    controller.requestCapture('subtree-focus', {
      x: node.rect.x + node.rect.width / 2,
      y: node.rect.y + node.rect.height / 2,
    });
  };

  const handle3DFocusSelected = (): void => {
    const selectedNodeId = layer3dRef.current?.getState().selectedNodeId ?? null;
    if (selectedNodeId !== null) {
      handle3DFocusNode(selectedNodeId);
    }
  };

  const handle3DResetView = (): void => {
    setRotation({ rotateX: 0, rotateZ: 0 });
    setPan({ x: 0, y: 0 });
    setZoom(1);
    layer3dRef.current?.updateView({
      cameraPreset: DEFAULT_3D_VIEW_STATE.cameraPreset,
      explodeGap: DEFAULT_3D_VIEW_STATE.explodeGap,
    });
  };

  const handle3DFrontView = (): void => {
    setRotation({ rotateX: 0, rotateZ: 0 });
    setPan({ x: 0, y: 0 });
    setZoom(1);
    layer3dRef.current?.updateView({ cameraPreset: 'top-down-2d' });
  };

  const activeLayer =
    selection !== null && activeChainIndex !== null
      ? selection.reactTarget.componentChain[activeChainIndex]
      : undefined;

  const selected3DNode =
    layer3d?.selectedNodeId === undefined || layer3d.selectedNodeId === null
      ? null
      : (layer3d.snapshot?.nodes.find((node) => node.nodeId === layer3d.selectedNodeId) ?? null);
  const reactFiberMissing =
    selection?.warnings.some((warning) => warning.code === 'react-fiber-not-found') ?? false;
  const fullPage3D = (layer3d?.snapshot?.mode ?? layer3d?.lastMode) === 'full-page';
  const windowMode3D = layer3d?.viewState.containerMode === 'window';
  const windowTabId = selection?.tabId ?? store.state.activeTabId;
  const windowOpen3D = windowTabId !== null && windowTabs.has(windowTabId);

  return (
    <main className="space-y-3 p-3 text-sm" data-mode={mode}>
      <header className="flex items-center justify-between">
        <h1 className="font-semibold">CSSPicker</h1>
        <ConnectionStatus state={daemon} />
      </header>

      <div role="group" aria-label="모드 전환" className="flex items-center gap-1">
        {PANEL_MODES.map((panelMode) => (
          <button
            key={panelMode}
            type="button"
            aria-pressed={mode === panelMode}
            onClick={() => setMode(panelMode)}
            className={
              mode === panelMode
                ? 'bg-slate-900 px-2 py-0.5 text-xs text-white'
                : 'border border-slate-300 px-2 py-0.5 text-xs text-slate-700'
            }
          >
            {panelMode === 'edit' ? '편집' : 'Playground'}
          </button>
        ))}
      </div>

      {daemon.pairing === 'required' || repairRequired ? (
        <PairingBanner
          autoStatus={pairingAuto}
          onCopyFallback={() =>
            setNotice(
              '자동 연결이 지연되고 있습니다 — 페이지의 /pair 안내를 다시 열거나 csspicker-daemon pair를 다시 실행하세요.',
            )
          }
        />
      ) : null}

      <PickToolbar active={pickActive} onToggle={() => void togglePick()} />

      {mode === 'playground' ? (
        <PlaygroundPanel
          selection={selection}
          activeChainIndex={activeChainIndex}
          catalogComputed={catalogComputed}
          onNotice={setNotice}
        />
      ) : (
        <>
          {selection === null ? (
            <p className="text-xs text-slate-400">
              Pick을 시작해 페이지에서 수정할 요소를 선택하세요.
            </p>
          ) : (
            <section className="space-y-2" aria-label="선택한 요소">
              {reactFiberMissing ? (
                <p
                  data-fiber-missing=""
                  className="rounded bg-amber-50 p-2 text-xs text-amber-800"
                  role="status"
                >
                  React Fiber를 찾지 못했습니다 — 컴포넌트 편집을 사용할 수 없습니다. Raw CSS만
                  사용할 수 있습니다.
                </p>
              ) : null}
              <Breadcrumb
                chain={selection.reactTarget.componentChain}
                portalBoundaryIndexes={portalBoundaryIndexes}
                activeIndex={activeChainIndex}
                onSelect={handleChainSelect}
              />
              <ScopeSelector
                value={scope}
                onChange={handleScopeChange}
                slotSelector={selection.reactTarget.slotSelector}
                instanceCount={selectedDraft?.instanceCount ?? null}
                instanceCountTruncated={selectedDraft?.instanceCountTruncated ?? false}
                fiberMissing={reactFiberMissing}
              />
              {selectedDraft === null ? (
                <p className="text-xs text-slate-400">편집할 초안을 선택하세요.</p>
              ) : (
                <EditPanel
                  item={selectedDraft}
                  {...(activeLayer === undefined ? {} : { selectionLabel: activeLayer.name })}
                  onChange={(patch) => store.updateDraft(selectedDraft.changeId, patch)}
                  onPreviewToggle={(enabled) =>
                    store.togglePreview(selectedDraft.changeId, enabled)
                  }
                  onConfirmInstance={() => store.confirmInstance(selectedDraft.changeId)}
                  onSend={() => void handleSend()}
                  hoverPinActive={hoverPin.active}
                  hoverPinMode={hoverPin.mode}
                  {...((selectedDraft.hoverPinFallbackReason ?? hoverPin.fallbackReason) ===
                  undefined
                    ? {}
                    : {
                        hoverPinFallback:
                          selectedDraft.hoverPinFallbackReason ?? hoverPin.fallbackReason,
                      })}
                  onHoverPinToggle={handleHoverPinToggle}
                  hoverPinBlockedCount={selectedDraft.hoverPinBlockedCount ?? 0}
                />
              )}
            </section>
          )}

          <BatchQueue
            items={store.state.items}
            activeTabId={store.state.activeTabId}
            showAllTabs={store.state.showAllTabs}
            onToggleAllTabs={store.toggleAllTabs}
            onSend={() => void handleSend()}
            onReset={() => store.resetTab()}
            onTogglePreview={store.togglePreview}
            onConfirmInstance={store.confirmInstance}
            onUndo={(item) => void store.undo(item)}
            onRemove={(item) => store.removeItem(item.changeId)}
            onForceRelease={(item) => void store.forceReleaseClaimed(item)}
            onResendUnknown={store.resendUnknown}
          />

          <section
            aria-label="3D 레이어 뷰"
            className="space-y-2 border-t border-slate-200 pt-3"
            data-layer3d-section=""
          >
            <h2 className="text-xs font-semibold text-slate-600">3D 레이어 뷰</h2>

            {reactFiberMissing ? (
              <p
                data-no-react-fiber=""
                className="rounded bg-amber-50 p-2 text-xs text-amber-800"
                role="status"
              >
                React 16.8+ 앱이 감지되지 않았습니다 — 3D 뷰를 사용할 수 없습니다.
              </p>
            ) : null}

            {windowMode3D ? (
              <div
                data-layer3d-window-placeholder=""
                className="space-y-2 rounded bg-slate-50 p-2 text-xs text-slate-600"
                role="status"
              >
                <p>별도 창에서 표시 중</p>
                <div className="flex gap-1">
                  <button
                    type="button"
                    data-focus-window=""
                    className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                    onClick={handleFocusWindow}
                  >
                    창으로 이동
                  </button>
                  <button
                    type="button"
                    data-close-window=""
                    className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                    onClick={handleCloseWindow}
                  >
                    SidePanel로 복귀
                  </button>
                </div>
              </div>
            ) : layer3d === null || layer3d.snapshot === null ? (
              <p className="text-xs text-slate-400">
                {reactFiberMissing
                  ? 'React 앱에서 3D 레이어를 수집할 수 없습니다.'
                  : 'Pick 후 3D 스냅샷을 수집하면 이 영역에서 층을 확인할 수 있습니다.'}
              </p>
            ) : (
              <Scene3DStage
                snapshot={layer3d.snapshot}
                viewState={layer3d.viewState}
                cloneBundle={layer3d.cloneBundle}
                isDragging={isDragging3D}
                spotlight={spotlight}
                zoom={zoom}
                pan={pan}
                extraRotation={rotation}
                onSelectNode={(nodeId) => select3DNodeById(nodeId)}
                onFocusNode={handle3DFocusNode}
                {...(layer3d.baseScreenshotError === null ||
                layer3d.baseScreenshotError === undefined
                  ? {}
                  : { baseScreenshotError: layer3d.baseScreenshotError })}
              />
            )}

            {!windowMode3D && layer3d?.snapshotDirty === true ? (
              <p
                data-dirty-banner=""
                className="rounded bg-amber-50 p-2 text-xs text-amber-800"
                role="status"
              >
                {DIRTY_BANNER_TEXT}{' '}
                <button type="button" className="underline" onClick={handle3DRefresh}>
                  [스냅샷 갱신]
                </button>
              </p>
            ) : null}

            {windowMode3D ? null : (
              <CameraControls
                viewState={layer3d?.viewState ?? DEFAULT_3D_VIEW_STATE}
                onChangeView={(patch) => layer3dRef.current?.updateView(patch)}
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
                onDragStateChange={setIsDragging3D}
                onResetView={handle3DResetView}
                onFrontView={handle3DFrontView}
                onFocusSelected={handle3DFocusSelected}
                onRefresh={handle3DRefresh}
                onToggleFullPage={handle3DFullPageToggle}
                fullPage={fullPage3D}
                onOpenOverlay={handleOpenOverlay}
                overlayOpen={layer3d?.overlayOpen ?? false}
                overlayFallback={!sidePanelAvailable()}
                onOpenWindow={handleOpenWindow}
                windowOpen={windowOpen3D}
              />
            )}

            {windowMode3D || layer3d === null ? null : (
              <LayerInspectorPanel
                node={selected3DNode}
                snapshot={layer3d.snapshot}
                truncated={layer3d.truncated}
                onHighlight={(node) => select3DNodeById(node.nodeId)}
                onEdit={handle3DEdit}
              />
            )}
          </section>
        </>
      )}

      {notice === null ? null : (
        <p className="rounded bg-slate-100 p-2 text-xs text-slate-600" role="status">
          {notice}
        </p>
      )}
    </main>
  );
}
