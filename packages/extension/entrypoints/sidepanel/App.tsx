import { useEffect, useMemo, useRef, useState } from 'react';
import { PAIR_CODE_TTL_MS } from '@csspicker/shared';
import type {
  ChangeScope,
  ChangeWarning,
  ColorScheme,
  DocumentTarget,
  HoverPinMode,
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
import {
  FEATURE_MESSAGE_TYPES,
  type PreviewEmulationError,
  type PreviewViewport,
} from '../../lib/messages/types';
import { DEFAULT_PREVIEW_EMULATION_STATE } from '../../lib/debugger/preview-emulation';
import { fireAndForget, type TimerApi } from '../../lib/messages/runtime';
import {
  parseAgentPreviewResult,
  parseDomMoveCommitted,
  parseDomMoveHistoryUpdated,
  parseDomMoveModeState,
  parseEditContextErrorResult,
  parseEditContextResult,
  parsePickState,
  parsePreviewEmulationResult,
  parsePreviewSetResult,
  parseSetHoverPinResult,
  parseTabNavigated,
} from '../../lib/messages/schemas';
import { domMoveEditItemOf, domMoveShortcutOf, originOfUrl } from '../../lib/edit-store/dom-move';
import { selectMoveEditLocked, selectMoveHistory } from '../../lib/edit-store/selectors';
import { createDaemonAdapter } from '../../lib/edit-store/daemon-adapter';
import { useAgentPreviews } from '../../lib/agent-preview/use-agent-previews';
import { useAgentRun } from '../../lib/agent-run/use-agent-run';
import { isRunActive } from '../../lib/agent-run/agent-run-state';
import {
  createPairingAutoWatch,
  type PairingAutoStatus,
  type PairingAutoWatch,
} from '../../lib/chrome/pairing-auto';
import type { SendDraftsResult } from '../../lib/edit-store/batch';
import { EditStoreProvider } from '../../lib/edit-store/provider';
import { useEditStore } from '../../lib/edit-store/use-edit-store';
import { createEditStoreProviderBridges } from './provider-bridges';
import { draftFromContext, type Selection } from '../../lib/edit-store/draft-from-context';
import { ConnectionStatus } from '../../components/ConnectionStatus';
import { PairingBanner } from '../../components/PairingBanner';
import { PickToolbar } from '../../components/PickToolbar';
import { AgentPreviewPanel } from '../../components/AgentPreviewPanel';
import { AgentRunStatus } from '../../components/AgentRunStatus';
import { Breadcrumb } from '../../components/Breadcrumb';
import { ScopeSelector } from '../../components/ScopeSelector';
import { EditPanel } from '../../components/EditPanel';
import { BatchQueue } from '../../components/BatchQueue';
import { PreviewEmulationToggle } from '../../components/PreviewEmulationToggle';
import { Banner } from '../../components/ui';

// T-02~T-05 화면 통합 — 연결 상태·페어링·Pick·Breadcrumb·scope·편집 패널·배치 큐.
// 편집 상태는 EditStoreProvider(lib/edit-store)가 소유하고, 이 파일은 브라우저·데몬 어댑터만 연결한다.
// 보안: 페어링 토큰 원문은 화면·console 어디에도 노출하지 않는다(NFR-05).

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

/** INT-20261210-222227 — 활성 탭별 미리보기 에뮬레이션 표시 상태(낙관적 반영 후 결과로 확정). */
type PreviewEmulationView = {
  readonly tabId: number | null;
  readonly colorScheme: ColorScheme | null;
  readonly viewport: PreviewViewport;
  readonly error?: PreviewEmulationError;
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

/** INT-20261210-222227 — 미리보기 에뮬레이션 설정 요청(SW 가 직접 분기). */
const sendPreviewEmulation = (
  tabId: number,
  next: { readonly colorScheme: ColorScheme | null; readonly viewport: PreviewViewport },
): void => {
  // 확장 컨텍스트 종료 등 — 에뮬레이션 실패가 편집 흐름을 막지 않는다.
  fireAndForget(() =>
    browser.runtime.sendMessage({
      type: FEATURE_MESSAGE_TYPES.SET_PREVIEW_EMULATION,
      tabId,
      payload: { tabId, colorScheme: next.colorScheme, viewport: next.viewport },
    }),
  );
};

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

const isEditableFocusTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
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

const noticeOfSend = (result: SendDraftsResult): string => {
  switch (result.kind) {
    case 'ok':
      return result.pairs.length === 0
        ? '전송할 초안이 없습니다.'
        : `${result.pairs.length}건을 전송했습니다.`;
    case 'partial':
      return `${result.pairs.length}건 전송, ${result.missingIds.length}건은 응답에서 확인되지 않았습니다.`;
    case 'pairing-required':
      return '재페어링이 필요합니다. pnpm --filter @csspicker/daemon pair 로 다시 연결하세요.';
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
  const [selection, setSelection] = useState<Selection | null>(null);
  const [scope, setScope] = useState<ChangeScope>('instance');
  const [activeChainIndex, setActiveChainIndex] = useState<number | null>(null);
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
  /** INT-20261210-222227 — 사이드패널이 표시하는 미리보기 대상 탭(browser.tabs.onActivated 기준). */
  const [previewTabId, setPreviewTabId] = useState<number | null>(null);
  const [previewEmulation, setPreviewEmulation] = useState<PreviewEmulationView>({
    tabId: null,
    ...DEFAULT_PREVIEW_EMULATION_STATE,
  });
  const connectionRef = useRef<DaemonConnection | null>(null);

  const previewDaemon = useMemo(
    () =>
      createDaemonAdapter({
        sendMessage: (message) => browser.runtime.sendMessage(message),
      }),
    [],
  );

  const storeRef = useRef(store);
  const selectionRef = useRef<Selection | null>(selection);
  const activeTabOriginRef = useRef<string | null>(null);

  const agentPreviews = useAgentPreviews({
    daemon: previewDaemon,
    sendToContent: (type, payload, tabId) => {
      fireAndForget(() => browser.runtime.sendMessage({ type, tabId, payload }));
    },
    getActiveTabId: () => selectionRef.current?.tabId ?? storeRef.current.state.activeTabId,
    getActiveTabOrigin: () =>
      originOfUrl(selectionRef.current?.pageUrl) ?? activeTabOriginRef.current,
    getEditItems: () => storeRef.current.state.items,
  });
  const agentPreviewsRef = useRef(agentPreviews);
  // INT-20261215-140846 FR-08 — Headless 코딩 에이전트 실행(원클릭 [적용]·상태 배지).
  const agentRun = useAgentRun({
    daemon: previewDaemon,
    onPairingRequired: () => setRepairRequired(true),
  });
  const agentRunRef = useRef(agentRun);
  /** handleSend 가 띄운 '적용 요청' 안내 — run 종료 시 지운다(배지가 종료 결과를 표시). */
  const runRequestNoticeRef = useRef<string | null>(null);
  const scopeRef = useRef<ChangeScope>(scope);
  const contextPickRef = useRef<string | null>(null);
  const layerRequestRef = useRef<number | null>(null);
  const selectedIdRef = useRef<string | null>(selectedId);
  const hoverPinRef = useRef<HoverPinState>(hoverPin);
  /** INT-20261210-222227 — 탭별 마지막 미리보기 상태(탭 전환 시 재표시용). */
  const previewByTabRef = useRef(new Map<number, PreviewEmulationView>());
  const pairingAutoRef = useRef<PairingAutoWatch | null>(null);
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

  /**
   * F1·F-4 — 탭 전환·네비게이션 시 인플라이트 요청 상태를 폐기하고 전역 선택 UI 를 초기화한다.
   * `clearHoverMeta` 가 true 면 선택 항목의 hover 폴백 메타도 지운다.
   */
  const resetSelection = (blockedTabId: number, clearHoverMeta: boolean): void => {
    blockedPickTabRef.current = blockedTabId;
    selectionRef.current = null;
    contextPickRef.current = null;
    layerRequestRef.current = null;
    setSelection(null);
    setSelectedId(null);
    setActiveChainIndex(null);
    setPortalBoundaryIndexes([]);
    releaseHoverPin(clearHoverMeta ? selectedIdRef.current : null);
  };

  const previousSelectedRef = useRef<string | null>(null);

  useEffect(() => {
    selectedIdRef.current = selectedId;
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
    }
  }, [store.state.activeTabId]);

  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  useEffect(() => {
    agentPreviewsRef.current = agentPreviews;
  }, [agentPreviews]);

  useEffect(() => {
    agentRunRef.current = agentRun;
  }, [agentRun]);

  const runStatus = agentRun.state.run?.status;
  useEffect(() => {
    if (runStatus === undefined || runStatus === 'running') {
      return;
    }
    if (notice !== null && notice === runRequestNoticeRef.current) {
      runRequestNoticeRef.current = null;
      setNotice(null);
    }
  }, [runStatus, notice]);

  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);

  useEffect(() => {
    scopeRef.current = scope;
  }, [scope]);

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
      onEvent: (event) => {
        storeRef.current.onDaemonEvent(event);
        agentPreviewsRef.current.handleWsEvent(event);
        agentRunRef.current.handleWsEvent(event);
      },
      onSyncResolved: (resolved) => storeRef.current.onSyncResolved(resolved),
      onPreviewsResync: (previews) => agentPreviewsRef.current.handleResync(previews),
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
    // INT-20261215-140846 — WS 연결(재연결 포함) 시 에이전트 목록 갱신 + 진행 중 run 복구.
    if (daemon.ws === 'open' && daemon.pairing === 'ok') {
      agentRunRef.current.handleReconnect();
    }
  }, [daemon.ws, daemon.pairing]);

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
        activeTabOriginRef.current = originOfUrl(tab.url);
        storeRef.current.setActiveTab(tab.id);
        setPreviewTabId(tab.id);
        // INT-20261210-222227 FR-08 — 그 탭의 미리보기 상태(미보유 시 기본값)를 함께 표시한다.
        setPreviewEmulation(
          previewByTabRef.current.get(tab.id) ?? {
            tabId: tab.id,
            ...DEFAULT_PREVIEW_EMULATION_STATE,
          },
        );
      }
    });
    // INT-20261210-222227 FR-08 — 활성 탭 전환 시 그 탭의 미리보기 상태를 표시한다.
    const listener = (info: { readonly tabId: number; readonly windowId?: number }): void => {
      void resolveTabUrl(info.tabId).then((url) => {
        activeTabOriginRef.current = originOfUrl(url);
      });
      setPreviewTabId(info.tabId);
      setPreviewEmulation(
        previewByTabRef.current.get(info.tabId) ?? {
          tabId: info.tabId,
          ...DEFAULT_PREVIEW_EMULATION_STATE,
        },
      );
    };
    browser.tabs.onActivated.addListener(listener);
    return () => browser.tabs.onActivated.removeListener(listener);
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

  useEffect(() => {
    const acceptPick = async (
      payload: {
        readonly requestId: string;
        readonly reactTarget: ReactTarget;
        readonly styleContext: StyleContext;
        readonly warnings: readonly ChangeWarning[];
        readonly documentTarget?: DocumentTarget;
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
        ...(payload.documentTarget === undefined ? {} : { documentTarget: payload.documentTarget }),
      };
      const fiberMissing = payload.warnings.some(
        (warning) => warning.code === 'react-fiber-not-found',
      );
      selectionRef.current = next;
      setSelection(next);
      setSelectedId(null);
      // E-15 — Fiber 미탐지 시 활성 체인 없이 instance·Raw CSS 로 제한한다.
      setActiveChainIndex(fiberMissing ? null : 0);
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

    const listener = (message: unknown, _sender?: unknown): boolean => {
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
      const isExpectedTab = (id: number): boolean =>
        expectedTabId === null || expectedTabId === undefined || id === expectedTabId;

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
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.PICK_STATE) {
        const parsed = parsePickState(record.payload);
        if (!parsed.ok || fromOtherTab) {
          return false;
        }
        setPickActive(parsed.value.enabled);
        // SW 실패 보고 — content 부재 탭에는 Pick 시작 명령이 전달되지 않으므로 새로고침을 안내한다(§6.4).
        if (parsed.value.reason === 'content-unavailable') {
          setNotice(
            '대상 탭에 CSSPicker가 연결되지 않았습니다. 탭을 새로고침한 뒤 다시 시도하세요.',
          );
        }
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_STATE) {
        const parsed = parseDomMoveModeState(record.payload);
        if (!parsed.ok || fromOtherTab) {
          return false;
        }
        storeRef.current.dispatch({ type: 'domMove/setMode', enabled: parsed.value.enabled });
        if (parsed.value.enabled) {
          setPickActive(false);
        }
        if (parsed.value.reason === 'content-unavailable') {
          setNotice(
            '대상 탭에 CSSPicker가 연결되지 않았습니다. 탭을 새로고침한 뒤 다시 시도하세요.',
          );
        }
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.DOM_MOVE_COMMITTED) {
        const parsed = parseDomMoveCommitted(record.payload);
        if (!parsed.ok) {
          return false;
        }
        // FR-09.3 — 탭별 카운트로 라우팅한다(다른 탭 커밋도 해당 탭 큐·카운트에 반영).
        const resolvedTabId = parsed.value.tabId ?? tabId ?? storeRef.current.state.activeTabId;
        if (resolvedTabId === null) {
          return false;
        }
        const undone = parsed.value.undone === true;
        const item = domMoveEditItemOf(
          parsed.value.moveId,
          parsed.value.mutation,
          resolvedTabId,
          frameId,
          parsed.value.pageUrl,
          undone,
        );
        storeRef.current.dispatch({ type: 'draft/add', item });
        storeRef.current.dispatch({
          type: 'domMove/historyUpdated',
          tabId: resolvedTabId,
          undoCount: parsed.value.historyCounts.undoCount,
          redoCount: parsed.value.historyCounts.redoCount,
        });
        if (!undone && isExpectedTab(resolvedTabId)) {
          setSelectedId(item.changeId);
        }
        return false;
      }

      if (record.type === FEATURE_MESSAGE_TYPES.DOM_MOVE_HISTORY_UPDATED) {
        const parsed = parseDomMoveHistoryUpdated(record.payload);
        if (!parsed.ok) {
          return false;
        }
        const resolvedTabId = parsed.value.tabId ?? tabId ?? storeRef.current.state.activeTabId;
        if (resolvedTabId === null) {
          return false;
        }
        storeRef.current.dispatch({
          type: 'domMove/historyUpdated',
          tabId: resolvedTabId,
          undoCount: parsed.value.undoCount,
          redoCount: parsed.value.redoCount,
          ...(parsed.value.revertedMoveId === undefined
            ? {}
            : { revertedMoveId: parsed.value.revertedMoveId }),
          ...(parsed.value.reappliedMoveId === undefined
            ? {}
            : { reappliedMoveId: parsed.value.reappliedMoveId }),
        });
        if (parsed.value.warning !== undefined && isExpectedTab(resolvedTabId)) {
          setNotice(parsed.value.warning);
        }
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

      if (record.type === FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_RESULT) {
        const parsed = parseAgentPreviewResult(record.payload);
        if (!parsed.ok || fromOtherTab) {
          return false;
        }
        agentPreviewsRef.current.handleApplyResult(parsed.value);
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

      if (record.type === FEATURE_MESSAGE_TYPES.PREVIEW_EMULATION_RESULT) {
        const parsed = parsePreviewEmulationResult(record.payload);
        if (!parsed.ok) {
          return false;
        }
        const view: PreviewEmulationView = {
          tabId: parsed.value.tabId,
          colorScheme: parsed.value.colorScheme,
          viewport: parsed.value.viewport,
          ...(parsed.value.error === undefined ? {} : { error: parsed.value.error }),
        };
        previewByTabRef.current.set(parsed.value.tabId, view);
        // 현재 표시 중인 탭의 결과만 표시에 반영한다(다른 탭 결과는 보관만).
        setPreviewEmulation((current) => (current.tabId === view.tabId ? view : current));
        return false;
      }

      if (record.type === RUNTIME_MESSAGE_TYPES.TAB_REMOVED) {
        if (tabId !== null) {
          storeRef.current.handleTabRemoved(tabId);
          previewByTabRef.current.delete(tabId);
          setPreviewTabId((current) => (current === tabId ? null : current));
          // 제거된 탭의 미리보기 상태를 표시 중이었다면 기본값으로 되돌린다.
          setPreviewEmulation((current) =>
            current.tabId === tabId ? { tabId: null, ...DEFAULT_PREVIEW_EMULATION_STATE } : current,
          );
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

  const sendDomMoveUndo = (): void => {
    const tabId = currentTabId();
    // FR-09.2 — 전송 중에는 이동 Undo 를 보내지 않는다.
    if (tabId === null || selectMoveEditLocked(storeRef.current.state)) {
      return;
    }
    fireAndForget(() =>
      browser.runtime.sendMessage({
        type: FEATURE_MESSAGE_TYPES.DOM_MOVE_UNDO,
        tabId,
        payload: { tabId },
      }),
    );
  };

  const sendDomMoveRedo = (): void => {
    const tabId = currentTabId();
    if (tabId === null || selectMoveEditLocked(storeRef.current.state)) {
      return;
    }
    fireAndForget(() =>
      browser.runtime.sendMessage({
        type: FEATURE_MESSAGE_TYPES.DOM_MOVE_REDO,
        tabId,
        payload: { tabId },
      }),
    );
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (isEditableFocusTarget(event.target)) {
        return;
      }
      const shortcut = domMoveShortcutOf(event, storeRef.current.state);
      if (shortcut === 'undo') {
        event.preventDefault();
        sendDomMoveUndo();
        return;
      }
      if (shortcut === 'redo') {
        event.preventDefault();
        sendDomMoveRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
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
      if (storeRef.current.state.moveMode) {
        storeRef.current.dispatch({ type: 'domMove/setMode', enabled: false });
      }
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

  const toggleMove = async (): Promise<void> => {
    const tab = await resolveActiveTab();
    if (tab === null) {
      setNotice('활성 탭을 찾지 못했습니다.');
      return;
    }
    storeRef.current.setActiveTab(tab.id);
    const next = !storeRef.current.state.moveMode;
    if (next && pickActive) {
      setPickActive(false);
    }
    storeRef.current.dispatch({ type: 'domMove/setMode', enabled: next });
    setNotice(null);
    try {
      await browser.runtime.sendMessage({
        type: FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_SET,
        tabId: tab.id,
        payload: { tabId: tab.id, enabled: next },
      });
    } catch {
      storeRef.current.dispatch({ type: 'domMove/setMode', enabled: !next });
      setNotice('DOM 이동 모드를 전환하지 못했습니다.');
    }
  };

  const selectedDraft =
    store.state.items.find(
      (item) =>
        item.changeId === selectedId &&
        item.status === 'draft' &&
        item.hiddenByUndo !== true &&
        (store.state.activeTabId === null || item.tabId === store.state.activeTabId),
    ) ?? null;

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

  const selectPreviewEmulation = (next: {
    readonly colorScheme: ColorScheme | null;
    readonly viewport: PreviewViewport;
  }): void => {
    const tabId = previewTabId ?? storeRef.current.state.activeTabId;
    if (tabId === null) {
      setNotice('활성 탭을 찾지 못했습니다.');
      return;
    }
    // FR-05 — 낙관적으로 표시하고 결과(PREVIEW_EMULATION_RESULT)로 확정한다.
    const optimistic: PreviewEmulationView = {
      tabId,
      colorScheme: next.colorScheme,
      viewport: next.viewport,
    };
    previewByTabRef.current.set(tabId, optimistic);
    setPreviewEmulation(optimistic);
    sendPreviewEmulation(tabId, next);
  };

  const selectPreviewColorScheme = (next: ColorScheme | null): void => {
    selectPreviewEmulation({ colorScheme: next, viewport: previewEmulation.viewport });
  };

  const selectPreviewViewport = (next: PreviewViewport): void => {
    selectPreviewEmulation({ colorScheme: previewEmulation.colorScheme, viewport: next });
  };

  const handleSend = async (): Promise<void> => {
    const currentSelected = selectedId;
    const headless = agentRun.canRunHeadless;
    const activeTabId = store.state.activeTabId;
    // 전송 전 이미 데몬에 있는 활성 탭 pending — Headless [적용] 대상에 합류시킨다.
    const pendingBefore = store.state.items.flatMap((item) =>
      item.status === 'pending' &&
      item.serverId !== undefined &&
      (activeTabId === null || item.tabId === activeTabId)
        ? [item.serverId]
        : [],
    );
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
      if (headless) {
        // FR-08 — Headless 가능 시 [적용] = 전송 + 즉시 실행. 불가 시 기존 MCP 큐 흐름 유지.
        const ids = [
          ...new Set([...pendingBefore, ...result.pairs.map((entry) => entry.serverId)]),
        ];
        if (ids.length > 0) {
          const started = await agentRun.start(ids);
          const nextNotice =
            started === 'started'
              ? `코딩 에이전트에 ${ids.length}건 적용을 요청했습니다.`
              : '코딩 에이전트 실행을 시작하지 못했습니다 — 변경은 대기열에 남아 MCP로 반영할 수 있습니다.';
          runRequestNoticeRef.current = started === 'started' ? nextNotice : null;
          setNotice(nextNotice);
        }
      }
    }
  };

  const runActive = isRunActive(agentRun.state);
  const sendLabel = agentRun.canRunHeadless ? '적용' : undefined;
  const lockedServerIds =
    runActive && agentRun.state.run !== null ? new Set(agentRun.state.run.changeIds) : undefined;

  const activeLayer =
    selection !== null && activeChainIndex !== null
      ? selection.reactTarget.componentChain[activeChainIndex]
      : undefined;

  const reactFiberMissing =
    selection?.warnings.some((warning) => warning.code === 'react-fiber-not-found') ?? false;

  return (
    <main className="space-y-3 p-3 text-sm">
      <header className="flex items-center justify-between">
        <h1 className="font-semibold">CSSPicker</h1>
        <ConnectionStatus state={daemon} />
      </header>

      <PreviewEmulationToggle
        colorScheme={previewEmulation.colorScheme}
        viewport={previewEmulation.viewport}
        error={previewEmulation.error}
        onSelectColorScheme={selectPreviewColorScheme}
        onSelectViewport={selectPreviewViewport}
      />

      {daemon.pairing === 'required' || repairRequired ? (
        <PairingBanner
          autoStatus={pairingAuto}
          onCopyFallback={() =>
            setNotice(
              '자동 연결이 지연되고 있습니다 — 페이지의 /pair 안내를 다시 열거나 pnpm --filter @csspicker/daemon pair를 다시 실행하세요.',
            )
          }
        />
      ) : null}

      <PickToolbar
        active={pickActive}
        onToggle={() => void togglePick()}
        moveActive={store.state.moveMode}
        onToggleMove={() => void toggleMove()}
        undoCount={selectMoveHistory(store.state).undoCount}
        redoCount={selectMoveHistory(store.state).redoCount}
        moveHistoryDisabled={selectMoveEditLocked(store.state)}
        onUndoMove={sendDomMoveUndo}
        onRedoMove={sendDomMoveRedo}
      />

      <AgentPreviewPanel
        sessions={agentPreviews.sessions}
        resultsByPreviewId={agentPreviews.resultsByPreviewId}
        busyId={agentPreviews.busyId}
        error={agentPreviews.error}
        reviseNotice={agentPreviews.reviseNotice}
        onDismissReviseNotice={agentPreviews.dismissReviseNotice}
        onSelectVariant={(previewId, variantId) =>
          void agentPreviews.selectVariant(previewId, variantId)
        }
        onApprove={(previewId, variantId) => void agentPreviews.approve(previewId, variantId)}
        onReject={(previewId) => void agentPreviews.reject(previewId)}
        onRevise={(previewId, feedback) => void agentPreviews.revise(previewId, feedback)}
        onClear={(previewId) => void agentPreviews.clearPreview(previewId)}
      />

      {selectedDraft !== null && selectedDraft.kind === 'dom_move' ? (
        <EditPanel
          item={selectedDraft}
          onChange={(patch) => store.updateDraft(selectedDraft.changeId, patch)}
          onPreviewToggle={(enabled) => store.togglePreview(selectedDraft.changeId, enabled)}
          onConfirmInstance={() => store.confirmInstance(selectedDraft.changeId)}
          onSend={() => void handleSend()}
          {...(sendLabel === undefined ? {} : { sendLabel })}
          sendDisabled={runActive || selectMoveEditLocked(store.state)}
        />
      ) : selection === null ? (
        <p className="text-xs text-slate-400">Pick을 시작해 페이지에서 수정할 요소를 선택하세요.</p>
      ) : (
        <section className="space-y-2" aria-label="선택한 요소">
          {reactFiberMissing ? (
            <Banner as="p" tone="warning" bordered={false} data-fiber-missing="" role="status">
              React Fiber를 찾지 못했습니다 — 컴포넌트 편집을 사용할 수 없습니다. Raw CSS만 사용할
              수 있습니다.
            </Banner>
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
              onPreviewToggle={(enabled) => store.togglePreview(selectedDraft.changeId, enabled)}
              onConfirmInstance={() => store.confirmInstance(selectedDraft.changeId)}
              onSend={() => void handleSend()}
              {...(sendLabel === undefined ? {} : { sendLabel })}
              sendDisabled={runActive || selectMoveEditLocked(store.state)}
              hoverPinActive={hoverPin.active}
              hoverPinMode={hoverPin.mode}
              {...((selectedDraft.hoverPinFallbackReason ?? hoverPin.fallbackReason) === undefined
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

      {agentRun.state.loaded ? (
        <AgentRunStatus
          state={agentRun.state}
          onSelectMode={(mode) => void agentRun.setMode(mode)}
          onCancel={() => void agentRun.cancel()}
          onRefresh={() => void agentRun.refreshAgents(true)}
        />
      ) : null}

      <BatchQueue
        items={store.state.items}
        activeTabId={store.state.activeTabId}
        showAllTabs={store.state.showAllTabs}
        onToggleAllTabs={store.toggleAllTabs}
        onSend={() => void handleSend()}
        onReset={() => store.resetTab()}
        sending={selectMoveEditLocked(store.state)}
        onTogglePreview={store.togglePreview}
        onConfirmInstance={store.confirmInstance}
        onUndo={(item) => void store.undo(item)}
        onRemove={(item) => store.removeItem(item.changeId)}
        onForceRelease={(item) => void store.forceReleaseClaimed(item)}
        onResendUnknown={store.resendUnknown}
        {...(sendLabel === undefined ? {} : { sendLabel })}
        sendDisabled={runActive}
        includePendingInSend={agentRun.canRunHeadless}
        {...(lockedServerIds === undefined ? {} : { lockedServerIds })}
      />

      {notice === null ? null : (
        <Banner as="p" tone="neutral" bordered={false} role="status">
          {notice}
        </Banner>
      )}
    </main>
  );
}
