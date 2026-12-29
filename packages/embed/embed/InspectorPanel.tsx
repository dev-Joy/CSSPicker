import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { MAX_ITEMS_PER_REQUEST, normalizeOriginKey } from '@csspicker/shared';
import type { ChangeScope, HoverPinMode, LayerRect, ReactTarget } from '@csspicker/shared';
import { AgentPreviewPanel } from '../components/AgentPreviewPanel';
import { EditPanel } from '../components/EditPanel';
import { BatchQueue } from '../components/BatchQueue';
import { Breadcrumb } from '../components/Breadcrumb';
import { ConnectionStatus } from '../components/ConnectionStatus';
import { PickToolbar } from '../components/PickToolbar';
import { PreviewEmulationToggle } from '../components/PreviewEmulationToggle';
import { ScopeSelector } from '../components/ScopeSelector';
import { Banner, Button, Input, ToggleButton } from '../components/ui';
import { RUNTIME_MESSAGE_TYPES } from '../lib/constants';
import type { TimersLike, WsLike } from '../lib/daemon-client/connection';
import type { HoverPinFallbackReason } from '../lib/hover-pin/chrome-debugger';
import { isPickResultPayload } from '../lib/pick/run-pick';
import { FEATURE_MESSAGE_TYPES } from '../lib/messages/types';
import { fireAndForget } from '../lib/messages/runtime';
import {
  parseAgentPreviewResult,
  parseDomMoveCommitted,
  parseDomMoveHistoryUpdated,
  parseDomMoveModeState,
  parseEditContextErrorResult,
  parseEditContextResult,
  parsePickState,
  parsePreviewSetResult,
  parseSetHoverPinResult,
} from '../lib/messages/schemas';
import { useAgentPreviews } from '../lib/agent-preview/use-agent-previews';
import { useStyleReference } from '../lib/style-copy/use-style-reference';
import {
  confirmedPatchOf,
  savedLayoutOf,
  savedLayoutStepsOf,
} from '../lib/edit-store/confirmed-patch';
import { useLayoutState } from '../lib/layout/use-layout-state';
import { useStyleRequestPreview } from '../lib/style-request/use-style-request-preview';
import { useUnparsedLog } from '../lib/style-request/use-unparsed-log';
import { useAppliedVerification } from '../lib/verify/use-applied-verification';
import type { SendDraftsResult } from '../lib/edit-store/batch';
import { createDaemonAdapter } from '../lib/edit-store/daemon-adapter';
import { domMoveEditItemOf, domMoveShortcutOf, originOfUrl } from '../lib/edit-store/dom-move';
import {
  selectMoveEditLocked,
  selectMoveHistory,
  selectPseudoState,
  selectSendable,
} from '../lib/edit-store/selectors';
import { useEditStore } from '../lib/edit-store/use-edit-store';
import { draftFromContext, type Selection } from '../lib/edit-store/draft-from-context';
import {
  deriveStateItem,
  derivedItemOf,
  isDerivedDraftOf,
  planStates,
} from '../lib/edit-store/state-items';
import { newChangeId } from '../lib/ids/uuid';
import { AUTH_FAILED_MESSAGE, CHECK_CONNECTION } from '../lib/error-messages';
import { UI_TERMS } from '../lib/ui-terms';
import type { EmbedDaemonClient } from './auth-client';
import { createEmbedConnection, type EmbedConnectionSnapshot } from './connection';
import { EMBED_DOCK_DEFAULT, type EmbedDock, type InspectorEmbedConfig } from './config';
import { EMBED_DAEMON_UNREACHABLE_LOG, EMBED_FRAME_ID, EMBED_TAB_ID } from './constants';
import type { EmbedRuntime } from './direct-runtime';
import { isRecord } from '../lib/is-record';

// INT-20261215-140847 FR-2·FR-3 — script embed 용 Shadow DOM 패널.
// 기존 컴포넌트·스토어를 재사용하고 connection·메시지 어댑터만 embed 런타임에 연결한다.
// CDP 에뮬레이션(Light/Dark·Mobile 390)은 cdpAvailable=false 로 비활성화하고 hover 는 stylesheet-clone 만 쓴다.

export type InspectorPanelProps = {
  readonly config: InspectorEmbedConfig;
  readonly runtime: EmbedRuntime;
  readonly client: EmbedDaemonClient;
  readonly pageUrl: string;
};

type HoverPinState = {
  readonly active: boolean;
  readonly mode: HoverPinMode;
  readonly fallbackReason?: HoverPinFallbackReason;
};

const windowTimers: TimersLike = {
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (handle) => window.clearTimeout(handle as number),
};

const DOCKS: readonly { readonly dock: EmbedDock; readonly label: string }[] = [
  { dock: 'floating', label: '띄우기' },
  { dock: 'right', label: '우측' },
  { dock: 'bottom', label: '하단' },
];

const noticeOfSend = (result: SendDraftsResult): string => {
  switch (result.kind) {
    case 'ok':
      return result.pairs.length === 0
        ? '전송할 초안이 없습니다.'
        : `${result.pairs.length}건을 전송했습니다.`;
    case 'partial':
      return `${result.pairs.length}건을 전송했습니다. ${result.missingIds.length}건은 전송 여부를 확인하지 못했습니다. 대기열에 초안으로 남은 항목을 다시 전송하세요.`;
    case 'pairing-required':
      return AUTH_FAILED_MESSAGE;
    case 'invalid':
      return result.issues.some((issue) => issue.startsWith('items:'))
        ? `한 번에 ${MAX_ITEMS_PER_REQUEST}건까지 전송할 수 있습니다. 대기열에서 초안을 줄인 뒤 다시 전송하세요.`
        : '데몬이 초안을 받지 않아 전송하지 못했습니다. 긴 메모나 CSS를 줄이거나 최근 초안을 되돌린 뒤 다시 전송하세요. 자세한 원인은 브라우저 콘솔에 있습니다.';
    case 'rate_limited':
      return result.reason === 'queue-full'
        ? '대기열이 가득 찼습니다(1000건). 기존 변경을 처리한 뒤 다시 시도하세요.'
        : '데몬이 바쁩니다. 잠시 후 다시 시도하세요.';
    default:
      return `로컬 서버(데몬)와 통신하지 못해 전송하지 못했습니다. ${CHECK_CONNECTION} 다시 전송하세요. 초안은 그대로 있습니다.`;
  }
};

type Notice = { readonly role: 'alert' | 'status'; readonly text: string };
const errorNotice = (text: string): Notice => ({ role: 'alert', text });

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

export function InspectorPanel({ config, runtime, client, pageUrl }: InspectorPanelProps) {
  const store = useEditStore();
  const storeRef = useRef(store);
  const pageUrlRef = useRef(pageUrl);

  const [open, setOpen] = useState(true);
  const [dock, setDock] = useState<EmbedDock>(config.defaultDock ?? EMBED_DOCK_DEFAULT);
  const [daemon, setDaemon] = useState<EmbedConnectionSnapshot>({ ws: 'closed', pairing: 'ok' });
  const [unreachable, setUnreachable] = useState(false);
  const unreachableLoggedRef = useRef(false);
  const [pickActive, setPickActive] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [scope, setScope] = useState<ChangeScope>('instance');
  const [activeChainIndex, setActiveChainIndex] = useState<number | null>(null);
  const [portalBoundaryIndexes, setPortalBoundaryIndexes] = useState<readonly number[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [bindingPathInputs, setBindingPathInputs] = useState<Readonly<Record<string, string>>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverPin, setHoverPin] = useState<HoverPinState>({
    active: false,
    mode: 'stylesheet-clone',
  });

  const connectionRef = useRef<ReturnType<typeof createEmbedConnection> | null>(null);
  const selectionRef = useRef<Selection | null>(selection);
  const scopeRef = useRef<ChangeScope>(scope);
  const contextPickRef = useRef<string | null>(null);
  const layerRequestRef = useRef<number | null>(null);
  const selectedIdRef = useRef<string | null>(selectedId);
  const hoverPinRef = useRef<HoverPinState>(hoverPin);
  const lastHoverRequestRef = useRef<{ readonly enabled: boolean; readonly mode: HoverPinMode }>({
    enabled: false,
    mode: 'stylesheet-clone',
  });
  const panelRef = useRef<HTMLElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const prevOpenRef = useRef(open);
  /** 전송·되돌리기·다시 실행을 누를 때 포커스가 있던 요소. */
  const actionFocusRef = useRef<Element | null>(null);

  const selectedDraft =
    store.state.items.find(
      (item) =>
        item.changeId === selectedId &&
        item.status === 'draft' &&
        item.hiddenByUndo !== true &&
        (store.state.activeTabId === null || item.tabId === store.state.activeTabId),
    ) ?? null;

  const previewDaemon = useMemo(
    () => createDaemonAdapter({ sendMessage: (message) => runtime.sendMessage(message) }),
    [runtime],
  );

  const agentPreviews = useAgentPreviews({
    daemon: previewDaemon,
    sendToContent: (type, payload, tabId) => {
      fireAndForget(() => runtime.sendMessage({ type, tabId, payload }));
    },
    getActiveTabId: () => EMBED_TAB_ID,
    getActiveTabOrigin: () => originOfUrl(pageUrlRef.current),
    getEditItems: () => storeRef.current.state.items,
  });
  const agentPreviewsRef = useRef(agentPreviews);
  useEffect(() => {
    agentPreviewsRef.current = agentPreviews;
  }, [agentPreviews]);

  const pageRevision = useMemo(
    () =>
      JSON.stringify(
        store.state.items.map(({ changeId, status, previewEnabled, changes, parentChange }) => [
          changeId,
          status,
          previewEnabled,
          changes,
          parentChange?.changes,
        ]),
      ),
    [store.state.items],
  );
  const savedLayout = selectedDraft === null ? undefined : savedLayoutOf(selectedDraft);
  /** 이어받기가 바꿔 쓴 문장. 실패한 말은 바꾸기 전에 이미 기록했다. */
  const rewrittenRequestRef = useRef<string | null>(null);
  const cssVariables = selectedDraft?.styleContext.cssVariables;
  const styleRequestPreview = useStyleRequestPreview({
    pageRevision,
    cssVariables,
    ...(selectedDraft?.edits['transition'] === undefined
      ? {}
      : { savedTransition: selectedDraft.edits['transition'] }),
    changeId: selectedDraft?.changeId ?? null,
    ...(selectedDraft === null ? {} : { targets: selectedDraft.previewTargets }),
    ...(selectedDraft?.documentTarget === undefined
      ? {}
      : { documentTarget: selectedDraft.documentTarget }),
    tabId: EMBED_TAB_ID,
    frameId: EMBED_FRAME_ID,
    sendMessage: runtime.sendMessage,
    subscribe: runtime.subscribe,
    daemon: previewDaemon,
    ...(savedLayout === undefined ? {} : { saved: savedLayout }),
    ...(selectedDraft === null
      ? {}
      : { savedSteps: savedLayoutStepsOf(selectedDraft, store.state.items) }),
    itemState: selectedDraft?.styleContext.pseudoState ?? 'default',
    onReplaceRequestText: (changeId, styleRequest, isFollowUp) => {
      rewrittenRequestRef.current = isFollowUp === true ? styleRequest : null;
      storeRef.current.updateDraft(changeId, { styleRequest });
    },
    savedStyleOf: (changeId, { property, state }) => {
      const { items } = storeRef.current.state;
      const target = items.find((item) => item.changeId === changeId);
      if (target === undefined) {
        return {};
      }
      const isOwn = state === undefined || state === selectPseudoState(target);
      const saved = (isOwn ? target : derivedItemOf(items, changeId, state))?.edits;
      const initial = isOwn ? target.baseline.get(property)?.beforeComputed : undefined;
      return {
        ...(initial === undefined ? {} : { initial }),
        ...(saved === undefined ? {} : { saved }),
      };
    },
    onConfirmDeclarations: (changeId, declarations, parent, structured) => {
      const { items } = storeRef.current.state;
      const target = items.find((item) => item.changeId === changeId);
      if (target === undefined) {
        return;
      }
      const { own, others } = planStates(target, declarations);
      if (own.length > 0 || parent !== undefined || structured !== undefined) {
        storeRef.current.updateDraft(changeId, {
          ...confirmedPatchOf(own, parent),
          ...(structured === undefined ? {} : { structured }),
        });
      }
      for (const { state, declarations: values } of others) {
        let id = derivedItemOf(items, changeId, state)?.changeId;
        if (id === undefined) {
          id = newChangeId();
          storeRef.current.dispatch({
            type: 'draft/add',
            item: deriveStateItem(target, state, id),
          });
        }
        storeRef.current.updateDraft(id, confirmedPatchOf(values));
      }
      if (
        target.parentTarget === undefined &&
        (parent !== undefined || structured?.requests.some((entry) => entry.target === 'parent'))
      ) {
        setNotice(errorNotice('부모 위치를 찾지 못해 값은 저장하지 않고 문장만 전달합니다'));
      }
    },
  });

  const { clearActive } = styleRequestPreview;
  const layoutState = useLayoutState({
    changeId: selectedDraft?.changeId ?? null,
    ...(selectedDraft === null ? {} : { targets: selectedDraft.previewTargets }),
    ...(selectedDraft?.documentTarget === undefined
      ? {}
      : { documentTarget: selectedDraft.documentTarget }),
    tabId: EMBED_TAB_ID,
    frameId: EMBED_FRAME_ID,
    sendMessage: runtime.sendMessage,
    subscribe: runtime.subscribe,
    getAnswers: styleRequestPreview.getAnswers,
    ...(savedLayout === undefined ? {} : { saved: savedLayout }),
    pageRevision,
    previewState: styleRequestPreview.state,
  });

  const styleReference = useStyleReference({
    item: selectedDraft,
    sendMessage: runtime.sendMessage,
    subscribe: runtime.subscribe,
    updateDraft: store.updateDraft,
    onStart: () => {
      // 임시 미리보기 값이 비교에 섞이지 않게 하고, 진행 중인 일반 Pick 표시를 끈다.
      clearActive();
      setPickActive(false);
      setNotice(null);
    },
  });

  const connected = daemon.ws === 'open' && daemon.pairing !== 'required';
  const unparsedLog = useUnparsedLog({
    daemon: previewDaemon,
    changeId: selectedDraft?.changeId ?? null,
    connected,
    open,
    cssVariables,
  });

  const verification = useAppliedVerification({
    items: store.state.items,
    doc: document,
    anchorRef: fabRef,
    timers: windowTimers,
  });
  const { resolve: resolveVerification, storedIds } = verification;

  const applyHoverPin = (next: HoverPinState): void => {
    hoverPinRef.current = next;
    setHoverPin(next);
  };

  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  useEffect(() => {
    pageUrlRef.current = pageUrl;
  }, [pageUrl]);

  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);

  useEffect(() => {
    scopeRef.current = scope;
  }, [scope]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    storeRef.current.setActiveTab(EMBED_TAB_ID);
  }, []);

  useEffect(() => {
    void storeRef.current.refreshProjectRoots();
  }, []);

  useEffect(() => {
    const candidatesByOrigin = store.state.projectRoots?.candidatesByOrigin ?? {};
    const pendingOrigins = new Set<string>();
    for (const item of store.state.items) {
      if (item.verification?.rootResolutionSource !== 'unresolved') {
        continue;
      }
      const key = normalizeOriginKey(item.origin) ?? item.origin;
      if (key.length === 0 || candidatesByOrigin[key] !== undefined) {
        continue;
      }
      pendingOrigins.add(key);
    }
    for (const origin of pendingOrigins) {
      void storeRef.current.loadRootCandidates(origin);
    }
  }, [store.state.items, store.state.projectRoots?.candidatesByOrigin]);

  useEffect(() => {
    // FR-2 — 단일 embed WS 연결. 컴포넌트 해제 시 stop 으로 타이머·소켓·리스너를 정리한다.
    const connection = createEmbedConnection({
      client,
      wsFactory: (url, protocols) => new WebSocket(url, protocols) as unknown as WsLike,
      timers: windowTimers,
      getLocalUnresolvedIds: () => [...storeRef.current.getLocalUnresolvedIds(), ...storedIds()],
      onEvent: (event) => {
        storeRef.current.onDaemonEvent(event);
        agentPreviewsRef.current.handleWsEvent(event);
        if (event.type === 'change:applied') {
          resolveVerification(event.payload.ids, []);
        } else if (event.type === 'change:skipped') {
          resolveVerification(
            [],
            event.payload.items.map(({ id }) => id),
          );
        }
      },
      onSyncResolved: (resolved) => {
        storeRef.current.onSyncResolved(resolved);
        resolveVerification(resolved.appliedIds, [
          ...resolved.skipped.map(({ id }) => id),
          ...resolved.unknownIds,
        ]);
      },
      onPreviewsResync: (previews) => agentPreviewsRef.current.handleResync(previews),
      onStateChange: setDaemon,
      onReachabilityChange: (reachable) => {
        setUnreachable(!reachable);
        if (!reachable && !unreachableLoggedRef.current) {
          unreachableLoggedRef.current = true;
          try {
            console.info(EMBED_DAEMON_UNREACHABLE_LOG);
          } catch {
            // 콘솔 안내 실패는 무시한다.
          }
        }
      },
    });
    connectionRef.current = connection;
    void connection.start().catch(() => undefined);
    return () => {
      connectionRef.current = null;
      connection.stop();
    };
  }, [client, resolveVerification, storedIds]);

  const sendHighlight2D = useCallback(
    (node: { readonly nodeId: string; readonly rect: LayerRect } | null): void => {
      fireAndForget(() =>
        runtime.sendMessage({
          type: FEATURE_MESSAGE_TYPES.HIGHLIGHT_2D_NODE,
          tabId: EMBED_TAB_ID,
          frameId: EMBED_FRAME_ID,
          payload:
            node === null
              ? { tabId: EMBED_TAB_ID, nodeId: null }
              : { tabId: EMBED_TAB_ID, nodeId: node.nodeId, rect: node.rect },
        }),
      );
    },
    [runtime],
  );

  useEffect(() => {
    // 패널을 접으면 선택 박스를 지운다. 다시 열어도 복원하지 않는다.
    if (!open) {
      sendHighlight2D(null);
    }
  }, [open, sendHighlight2D]);

  useEffect(() => {
    // 처음 마운트될 때는 페이지의 포커스를 빼앗지 않는다.
    if (prevOpenRef.current === open) {
      return;
    }
    prevOpenRef.current = open;
    (open ? panelRef : fabRef).current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    const requestEditContext = async (target: Selection, layerIndex?: number): Promise<boolean> => {
      try {
        await runtime.sendMessage({
          type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST,
          tabId: EMBED_TAB_ID,
          frameId: EMBED_FRAME_ID,
          payload: {
            pickId: target.pickId,
            ...(layerIndex === undefined ? {} : { layerIndex }),
          },
        });
        return true;
      } catch {
        return false;
      }
    };

    let destroyed = false;
    const unsubscribe = runtime.subscribe((message) => {
      if (destroyed) {
        return;
      }
      if (!isRecord(message) || typeof message['type'] !== 'string') {
        return;
      }
      const type = message['type'];
      const payload = message['payload'];

      if (type === RUNTIME_MESSAGE_TYPES.PICK_RESULT) {
        if (!isPickResultPayload(payload) || !payload.ok) {
          return;
        }
        const next: Selection = {
          pickId: payload.requestId,
          tabId: EMBED_TAB_ID,
          frameId: EMBED_FRAME_ID,
          pageUrl: pageUrlRef.current,
          reactTarget: payload.reactTarget,
          styleContext: payload.styleContext,
          warnings: payload.warnings,
          ...(payload.documentTarget === undefined
            ? {}
            : { documentTarget: payload.documentTarget }),
        };
        selectionRef.current = next;
        setSelection(next);
        setSelectedId(null);
        const fiberMissing = payload.warnings.some(
          (warning) => warning.code === 'react-fiber-not-found',
        );
        setActiveChainIndex(fiberMissing ? null : 0);
        setPortalBoundaryIndexes([]);
        scopeRef.current = 'instance';
        setScope('instance');
        contextPickRef.current = null;
        layerRequestRef.current = null;
        storeRef.current.setActiveTab(EMBED_TAB_ID);
        // 새 선택의 computed 기준값에 미리보기 값이 섞이지 않도록 먼저 원복한다.
        clearActive();
        void requestEditContext(next).then((sent) => {
          if (!sent) {
            setNotice(errorNotice('요소 정보를 요청하지 못했습니다. 요소를 다시 선택하세요.'));
          }
        });
        return;
      }

      if (type === FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT) {
        const parsedError = parseEditContextErrorResult(payload);
        if (parsedError.ok) {
          if (selectionRef.current?.pickId === parsedError.value.pickId) {
            layerRequestRef.current = null;
            setNotice(errorNotice('선택한 요소 정보가 만료되었습니다. 요소를 다시 선택하세요.'));
          }
          return;
        }
        const parsed = parseEditContextResult(payload);
        if (!parsed.ok) {
          return;
        }
        const current = selectionRef.current;
        if (current === null || parsed.value.pickId !== current.pickId) {
          return;
        }
        const isLayerResult = parsed.value.reactTarget !== undefined;
        let nextSelection = current;
        if (isLayerResult) {
          const layerIndex = layerRequestRef.current;
          if (layerIndex === null) {
            return;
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
          if (
            parsed.value.rect !== undefined &&
            isVisibleInViewport(
              parsed.value.rect,
              parsed.value.viewportWidth,
              parsed.value.viewportHeight,
            )
          ) {
            const highlightLabel =
              clicked?.name ?? nextSelection.reactTarget.componentChain[0]?.name ?? '선택한 요소';
            sendHighlight2D({ nodeId: highlightLabel, rect: parsed.value.rect });
          } else {
            sendHighlight2D(null);
          }
          selectionRef.current = nextSelection;
          setSelection(nextSelection);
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
            for (const entry of storeRef.current.state.items) {
              if (entry === previous || isDerivedDraftOf(entry, previous.changeId)) {
                storeRef.current.dispatch({ type: 'item/remove', changeId: entry.changeId });
              }
            }
          }
        } else {
          if (contextPickRef.current === parsed.value.pickId) {
            return;
          }
          contextPickRef.current = parsed.value.pickId;
        }
        setPortalBoundaryIndexes(parsed.value.portalBoundaryIndexes);
        const item = draftFromContext(
          nextSelection,
          parsed.value,
          EMBED_TAB_ID,
          EMBED_FRAME_ID,
          scopeRef.current,
        );
        storeRef.current.dispatch({ type: 'draft/add', item });
        setSelectedId(item.changeId);
        return;
      }

      if (type === FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_RESULT) {
        const parsed = parseAgentPreviewResult(payload);
        if (!parsed.ok) {
          return;
        }
        agentPreviewsRef.current.handleApplyResult(parsed.value);
        return;
      }

      if (type === FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_STATE) {
        const parsed = parseDomMoveModeState(payload);
        if (!parsed.ok) {
          return;
        }
        storeRef.current.dispatch({ type: 'domMove/setMode', enabled: parsed.value.enabled });
        if (parsed.value.enabled) {
          setPickActive(false);
        }
        if (parsed.value.reason === 'content-unavailable') {
          setNotice(errorNotice(`페이지를 다시 로드한 뒤 ${UI_TERMS.move}를 다시 시도하세요.`));
        }
        return;
      }

      if (type === FEATURE_MESSAGE_TYPES.DOM_MOVE_COMMITTED) {
        const parsed = parseDomMoveCommitted(payload);
        if (!parsed.ok) {
          return;
        }
        const undone = parsed.value.undone === true;
        const item = domMoveEditItemOf(
          parsed.value.moveId,
          parsed.value.mutation,
          EMBED_TAB_ID,
          EMBED_FRAME_ID,
          parsed.value.pageUrl,
          undone,
        );
        storeRef.current.dispatch({ type: 'draft/add', item });
        storeRef.current.dispatch({
          type: 'domMove/historyUpdated',
          tabId: EMBED_TAB_ID,
          undoCount: parsed.value.historyCounts.undoCount,
          redoCount: parsed.value.historyCounts.redoCount,
        });
        if (!undone) {
          setSelectedId(item.changeId);
        }
        return;
      }

      if (type === FEATURE_MESSAGE_TYPES.DOM_MOVE_HISTORY_UPDATED) {
        const parsed = parseDomMoveHistoryUpdated(payload);
        if (!parsed.ok) {
          return;
        }
        storeRef.current.dispatch({
          type: 'domMove/historyUpdated',
          tabId: EMBED_TAB_ID,
          undoCount: parsed.value.undoCount,
          redoCount: parsed.value.redoCount,
          ...(parsed.value.revertedMoveId === undefined
            ? {}
            : { revertedMoveId: parsed.value.revertedMoveId }),
          ...(parsed.value.reappliedMoveId === undefined
            ? {}
            : { reappliedMoveId: parsed.value.reappliedMoveId }),
        });
        if (parsed.value.warning !== undefined) {
          setNotice(errorNotice(parsed.value.warning));
        }
        return;
      }

      if (type === FEATURE_MESSAGE_TYPES.PICK_STATE) {
        const parsed = parsePickState(payload);
        if (!parsed.ok) {
          return;
        }
        setPickActive(parsed.value.enabled);
        if (parsed.value.reason === 'content-unavailable') {
          setNotice(errorNotice(`페이지를 다시 로드한 뒤 ${UI_TERMS.pick}을 다시 시도하세요.`));
        }
        return;
      }

      if (type === FEATURE_MESSAGE_TYPES.PREVIEW_SET_RESULT) {
        const parsed = parsePreviewSetResult(payload);
        if (!parsed.ok) {
          return;
        }
        const item = storeRef.current.state.items.find(
          (entry) => entry.changeId === parsed.value.changeId,
        );
        if (item !== undefined) {
          storeRef.current.dispatch({
            type: 'item/updateMeta',
            changeId: item.changeId,
            patch: {
              detachedTarget: parsed.value.marked > 0 ? false : parsed.value.detached,
            },
          });
        }
        return;
      }

      if (type === FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT) {
        const parsed = parseSetHoverPinResult(payload);
        if (!parsed.ok) {
          return;
        }
        const requestedActive = lastHoverRequestRef.current.enabled;
        const fallback = requestedActive
          ? (parsed.value.fallbackReason ??
            (parsed.value.appliedMode === 'stylesheet-clone'
              ? hoverPinRef.current.fallbackReason
              : undefined))
          : undefined;
        applyHoverPin({
          active: requestedActive,
          mode: 'stylesheet-clone',
          ...(fallback === undefined ? {} : { fallbackReason: fallback }),
        });
        if (selectedIdRef.current !== null) {
          storeRef.current.dispatch({
            type: 'item/updateMeta',
            changeId: selectedIdRef.current,
            patch: {
              hoverPinMode: 'stylesheet-clone',
              hoverPinFallbackReason: requestedActive ? (fallback ?? null) : null,
              hoverPinBlockedCount: requestedActive ? (parsed.value.blockedCount ?? 0) : 0,
            },
          });
        }
      }
    });
    return () => {
      destroyed = true;
      unsubscribe();
    };
  }, [runtime, clearActive, sendHighlight2D]);

  const togglePick = async (): Promise<void> => {
    const next = !pickActive;
    styleReference.reset();
    if (next) {
      contextPickRef.current = null;
      if (storeRef.current.state.moveMode) {
        storeRef.current.dispatch({ type: 'domMove/setMode', enabled: false });
      }
    }
    setPickActive(next);
    setNotice(null);
    try {
      await runtime.sendMessage({
        type: FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE,
        tabId: EMBED_TAB_ID,
        frameId: EMBED_FRAME_ID,
        payload: { tabId: EMBED_TAB_ID, enabled: next },
      });
    } catch {
      setPickActive(!next);
      setNotice(errorNotice(`${UI_TERMS.pick} 모드를 전환하지 못했습니다. 버튼을 다시 누르세요.`));
    }
  };

  const toggleMove = async (): Promise<void> => {
    const next = !storeRef.current.state.moveMode;
    styleReference.reset();
    if (next && pickActive) {
      setPickActive(false);
    }
    storeRef.current.dispatch({ type: 'domMove/setMode', enabled: next });
    setNotice(null);
    try {
      await runtime.sendMessage({
        type: FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_SET,
        tabId: EMBED_TAB_ID,
        frameId: EMBED_FRAME_ID,
        payload: { tabId: EMBED_TAB_ID, enabled: next },
      });
    } catch {
      storeRef.current.dispatch({ type: 'domMove/setMode', enabled: !next });
      setNotice(errorNotice(`${UI_TERMS.move} 모드를 전환하지 못했습니다. 버튼을 다시 누르세요.`));
    }
  };

  const activeInPanel = (): Element | null => {
    const root = panelRef.current?.getRootNode();
    return root instanceof ShadowRoot || root instanceof Document ? root.activeElement : null;
  };

  const sendDomMoveUndo = (): void => {
    if (selectMoveEditLocked(storeRef.current.state)) {
      return;
    }
    actionFocusRef.current = activeInPanel();
    fireAndForget(() =>
      runtime.sendMessage({
        type: FEATURE_MESSAGE_TYPES.DOM_MOVE_UNDO,
        tabId: EMBED_TAB_ID,
        frameId: EMBED_FRAME_ID,
        payload: { tabId: EMBED_TAB_ID },
      }),
    );
  };

  const sendDomMoveRedo = (): void => {
    if (selectMoveEditLocked(storeRef.current.state)) {
      return;
    }
    actionFocusRef.current = activeInPanel();
    fireAndForget(() =>
      runtime.sendMessage({
        type: FEATURE_MESSAGE_TYPES.DOM_MOVE_REDO,
        tabId: EMBED_TAB_ID,
        frameId: EMBED_FRAME_ID,
        payload: { tabId: EMBED_TAB_ID },
      }),
    );
  };

  const handlePanelKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    // 요소 선택·층 메뉴·하위 컴포넌트가 이미 처리한 키와 IME 조합 키는 건드리지 않는다.
    if (event.defaultPrevented || event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Escape') {
      // 누르고 있을 때 모드 취소에 이어 패널까지 닫히지 않게 한다.
      if (event.repeat) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (event.target instanceof Element && event.target.matches('input, textarea, select')) {
      return;
    }
    const shortcut = domMoveShortcutOf(event, storeRef.current.state);
    if (shortcut === null) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (shortcut === 'undo') {
      sendDomMoveUndo();
    } else {
      sendDomMoveRedo();
    }
  };

  const handlePanelBlur = (event: ReactFocusEvent<HTMLElement>): void => {
    // 누른 버튼이 비활성이 되면 브라우저가 포커스를 body 로 빼고, 이때 blur 대상은 이미 disabled 다.
    // 그 직전에 사용자가 페이지를 눌러도 같은 모양의 blur 가 오지만, 입력으로 생긴 blur 는
    // sourceCapabilities 가 null 이 아니므로 되가져오지 않는다.
    // API 가 없는 브라우저(undefined)는 둘을 구분할 수 없어 포커스를 빼앗지 않도록 복원하지 않는다.
    const { target } = event;
    const { sourceCapabilities } = event.nativeEvent as { sourceCapabilities?: object | null };
    if (
      target !== actionFocusRef.current ||
      !target.matches(':disabled') ||
      event.relatedTarget !== null ||
      sourceCapabilities !== null ||
      activeInPanel() !== null ||
      (document.activeElement !== null && document.activeElement !== document.body)
    ) {
      return;
    }
    actionFocusRef.current = null;
    panelRef.current?.focus({ preventScroll: true });
  };

  const handleChainSelect = (index: number): void => {
    const current = selectionRef.current;
    if (current === null) {
      return;
    }
    const node = current.reactTarget.componentChain[index];
    if (node === undefined || node.location === undefined) {
      return;
    }
    // 새 층의 computed 기준값에 미리보기 값이 섞이지 않도록 먼저 원복한다.
    styleRequestPreview.clearActive();
    layerRequestRef.current = index;
    setActiveChainIndex(index);
    void runtime
      .sendMessage({
        type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST,
        tabId: EMBED_TAB_ID,
        frameId: EMBED_FRAME_ID,
        payload: { pickId: current.pickId, layerIndex: index },
      })
      .catch(() => {
        layerRequestRef.current = null;
        setNotice(errorNotice('요소 정보를 요청하지 못했습니다. 요소를 다시 선택하세요.'));
      });
  };

  /** 상태별로 나눠 만든 항목도 같은 요소를 바꾸므로 함께 확인한 것으로 본다. */
  const confirmInstance = (changeId: string): void => {
    for (const item of store.state.items) {
      if (item.changeId === changeId || isDerivedDraftOf(item, changeId)) {
        store.confirmInstance(item.changeId);
      }
    }
  };

  const handleScopeChange = (next: ChangeScope): void => {
    // changeId 가 그대로라 훅이 전환을 알 수 없다. 이전 범위로 만든 결과가 적용되지 않게 중단한다.
    styleRequestPreview.clearActive();
    styleReference.reset();
    scopeRef.current = next;
    setScope(next);
    if (selectedDraft !== null) {
      for (const item of store.state.items) {
        if (item === selectedDraft || isDerivedDraftOf(item, selectedDraft.changeId)) {
          store.updateDraft(item.changeId, { scope: next });
        }
      }
    }
  };

  const handleHoverPinToggle = (enabled: boolean, _mode: HoverPinMode): void => {
    // FR-3 — 스크립트 모드에서는 stylesheet-clone 폴백만 사용한다.
    const mode: HoverPinMode = 'stylesheet-clone';
    const item = storeRef.current.state.items.find(
      (entry) => entry.changeId === selectedIdRef.current && entry.tabId === EMBED_TAB_ID,
    );
    const mountTokens = item?.previewTargets.mountTokens;
    lastHoverRequestRef.current = { enabled, mode };
    applyHoverPin({
      active: enabled,
      mode,
      ...(enabled || hoverPinRef.current.fallbackReason === undefined
        ? {}
        : { fallbackReason: hoverPinRef.current.fallbackReason }),
    });
    void runtime
      .sendMessage({
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN,
        tabId: EMBED_TAB_ID,
        frameId: EMBED_FRAME_ID,
        payload: {
          tabId: EMBED_TAB_ID,
          enabled,
          mode,
          ...(mountTokens === undefined ? {} : { mountTokens }),
        },
      })
      .catch(() => {
        setNotice(
          errorNotice(`${UI_TERMS.hoverPin}을 전환하지 못했습니다. 고정을 껐다가 다시 켜세요.`),
        );
      });
    if (!enabled && item !== undefined) {
      storeRef.current.dispatch({
        type: 'item/updateMeta',
        changeId: item.changeId,
        patch: { hoverPinFallbackReason: null },
      });
    }
  };

  const handleSend = async (): Promise<void> => {
    const request = selectedDraft?.styleRequest ?? '';
    if (request !== rewrittenRequestRef.current) {
      unparsedLog.commit(request);
    }
    styleRequestPreview.clearActive();
    const currentSelected = selectedId;
    actionFocusRef.current = activeInPanel();
    setNotice(null); // 같은 실패가 반복돼도 다시 낭독되게 한다.
    const prepared = verification.prepare(selectSendable(store.state));
    const result = await store.sendPending();
    setNotice({ role: result.kind === 'ok' ? 'status' : 'alert', text: noticeOfSend(result) });
    if (result.kind === 'ok' || result.kind === 'partial') {
      verification.rememberSent(prepared, result.pairs);
      const pair = result.pairs.find((entry) => entry.fromId === currentSelected);
      if (pair !== undefined) {
        setSelectedId(pair.toId);
      }
    }
  };

  const activeLayer =
    selection !== null && activeChainIndex !== null
      ? selection.reactTarget.componentChain[activeChainIndex]
      : undefined;

  const reactFiberMissing =
    selection?.warnings.some((warning) => warning.code === 'react-fiber-not-found') ?? false;

  return (
    <div className="cp-embed-root">
      {open ? (
        <section
          ref={panelRef}
          tabIndex={-1}
          onKeyDown={handlePanelKeyDown}
          onBlur={handlePanelBlur}
          className="cp-embed-panel space-y-5 p-3.5 text-[15px]"
          role="dialog"
          aria-label="CSSPicker 패널"
          data-cp-embed-panel=""
          data-dock={dock}
        >
          <header className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5">
            <h1 className="text-[17px] font-semibold">CSSPicker</h1>
            <div className="flex flex-wrap items-center gap-1.5">
              <div role="group" aria-label="패널 위치" className="flex items-center gap-1.5">
                {DOCKS.map((option) => (
                  <ToggleButton
                    key={option.dock}
                    pressed={dock === option.dock}
                    tone="slate-outline"
                    size="xs"
                    className="cursor-pointer"
                    data-cp-embed-dock={option.dock}
                    onClick={() => setDock(option.dock)}
                  >
                    {option.label}
                  </ToggleButton>
                ))}
              </div>
              <Button
                variant="outline"
                size="xs"
                className="cursor-pointer"
                data-cp-embed-collapse=""
                aria-label="패널 접기"
                onClick={() => setOpen(false)}
              >
                접기
              </Button>
            </div>
          </header>

          <ConnectionStatus state={daemon} />

          <PreviewEmulationToggle
            cdpAvailable={false}
            colorScheme={null}
            viewport="desktop"
            onSelectColorScheme={() => undefined}
            onSelectViewport={() => undefined}
          />

          {daemon.pairing === 'required' ? (
            <Banner as="p" tone="warning" bordered={false} role="status">
              {AUTH_FAILED_MESSAGE}
            </Banner>
          ) : null}
          {unreachable && daemon.pairing !== 'required' ? (
            <Banner as="p" tone="warning" bordered={false} data-daemon-unreachable="" role="status">
              로컬 서버(데몬)에 연결되지 않았습니다. CSSPicker 폴더에서 `{UI_TERMS.daemonCommand}`을
              실행하면 자동으로 다시 연결됩니다.
            </Banner>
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

          {selectedDraft === null && selection === null ? (
            <ol
              className="list-decimal space-y-1 pl-5 text-[13px] text-slate-600"
              data-first-steps=""
            >
              <li
                aria-current={connected ? undefined : 'step'}
                className={connected ? undefined : 'font-semibold'}
              >
                연결 —{' '}
                {connected ? '연결되었습니다.' : "위 상태가 '연결됨'이 될 때까지 기다리세요."}
              </li>
              <li
                aria-current={connected ? 'step' : undefined}
                className={connected ? 'font-semibold' : undefined}
              >
                {UI_TERMS.pick} — '{UI_TERMS.pick} 시작'을 누르고 페이지에서 바꿀 요소를 클릭하세요.
              </li>
              <li>수정 — 값을 조정하거나 원하는 모양을 문장으로 적으세요.</li>
              <li>전송 — '{UI_TERMS.sendAll}'을 누르면 에이전트가 소스에 반영할 수 있습니다.</li>
            </ol>
          ) : null}

          {selection === null ? null : (
            <section className="space-y-5" aria-label="선택한 요소">
              {reactFiberMissing ? (
                <Banner as="p" tone="warning" bordered={false} data-fiber-missing="" role="status">
                  이 화면에서는 컴포넌트 정보를 찾지 못해 컴포넌트 단위로 편집할 수 없습니다.{' '}
                  {UI_TERMS.rawCss}만 사용할 수 있습니다.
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
                <p className="text-[13px] text-slate-600">편집할 초안을 선택하세요.</p>
              ) : (
                <EditPanel
                  item={selectedDraft}
                  {...(activeLayer === undefined ? {} : { selectionLabel: activeLayer.name })}
                  onChange={(patch) => store.updateDraft(selectedDraft.changeId, patch)}
                  onPreviewToggle={(enabled) =>
                    store.togglePreview(selectedDraft.changeId, enabled)
                  }
                  onConfirmInstance={() => confirmInstance(selectedDraft.changeId)}
                  onSend={() => void handleSend()}
                  sendDisabled={selectMoveEditLocked(store.state)}
                  hoverPinActive={hoverPin.active}
                  hoverPinMode="stylesheet-clone"
                  {...((selectedDraft.hoverPinFallbackReason ?? hoverPin.fallbackReason) ===
                  undefined
                    ? {}
                    : {
                        hoverPinFallback:
                          selectedDraft.hoverPinFallbackReason ?? hoverPin.fallbackReason,
                      })}
                  onHoverPinToggle={handleHoverPinToggle}
                  hoverPinBlockedCount={selectedDraft.hoverPinBlockedCount ?? 0}
                  cdpAvailable={false}
                  onStyleRequestPreviewApply={(value) => {
                    styleRequestPreview.apply(value);
                    unparsedLog.commit(value);
                  }}
                  onStyleRequestPreviewSchedule={(value) => {
                    styleRequestPreview.schedule(value);
                    unparsedLog.schedule(value);
                  }}
                  onStyleRequestPreviewAi={(value) => {
                    styleRequestPreview.requestAi(value);
                    unparsedLog.commit(value);
                  }}
                  onStyleRequestPreviewCancel={() => styleRequestPreview.cancel()}
                  onStyleRequestPreviewConfirm={() => styleRequestPreview.confirm()}
                  layout={styleRequestPreview}
                  layoutState={layoutState}
                  {...(styleRequestPreview.state === null
                    ? {}
                    : { styleRequestPreview: styleRequestPreview.state })}
                  unparsedLog={unparsedLog}
                  styleReference={styleReference}
                />
              )}
            </section>
          )}

          <BatchQueue
            items={store.state.items}
            activeTabId={store.state.activeTabId}
            editingChangeId={selection === null ? null : (selectedDraft?.changeId ?? null)}
            showAllTabs={store.state.showAllTabs}
            verification={verification}
            onToggleAllTabs={store.toggleAllTabs}
            onSend={() => void handleSend()}
            onReset={() => store.resetTab()}
            sending={selectMoveEditLocked(store.state)}
            onTogglePreview={store.togglePreview}
            onConfirmInstance={confirmInstance}
            onUndo={(item) => void store.undo(item)}
            onRemove={(item) => store.removeItem(item.changeId)}
            onForceRelease={(item) => void store.forceReleaseClaimed(item)}
            onResendUnknown={store.resendUnknown}
            rootBindings={store.state.projectRoots?.bindings}
            rootCandidatesByOrigin={store.state.projectRoots?.candidatesByOrigin}
            onLoadRootCandidates={(origin) => void store.loadRootCandidates(origin)}
            onBindRoot={(origin, projectRoot) => {
              void store.bindRoot(origin, projectRoot).then((outcome) => {
                if (outcome.kind === 'error') {
                  setNotice(errorNotice(outcome.message));
                }
              });
            }}
            onReleaseRoot={(origin) => {
              void store.releaseRoot(origin).then((outcome) => {
                if (outcome.kind === 'error') {
                  setNotice(errorNotice(outcome.message));
                }
              });
            }}
          />

          {store.state.projectRoots === undefined ? null : (
            <section
              className="space-y-2.5 rounded border border-slate-300 p-2.5 text-[13px]"
              aria-label={`고정된 ${UI_TERMS.projectFolder}`}
              data-project-root-bindings=""
            >
              <h3 className="text-[15px] font-semibold text-slate-800">
                고정된 {UI_TERMS.projectFolder}
              </h3>
              {store.state.projectRoots.bindingsError === undefined ? null : (
                <p className="text-xs text-rose-700" role="status">
                  {store.state.projectRoots.bindingsError}
                </p>
              )}
              {store.state.projectRoots.bindings.length === 0 ? (
                store.state.projectRoots.bindingsError === undefined ? (
                  <p className="text-slate-600">고정된 {UI_TERMS.projectFolder}가 없습니다.</p>
                ) : null
              ) : (
                <ul className="space-y-2">
                  {store.state.projectRoots.bindings.map((binding) => {
                    const directPath = bindingPathInputs[binding.origin] ?? '';
                    return (
                      <li
                        key={binding.origin}
                        className="space-y-1.5"
                        data-project-root-binding={binding.projectRoot}
                        data-project-root-origin={binding.origin}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="min-w-0 [overflow-wrap:anywhere]">
                            <code className="text-slate-500">{binding.origin}</code>
                            {' → '}
                            <code>{binding.projectRoot}</code>
                          </span>
                          <Button
                            variant="secondary"
                            size="xs"
                            data-action="release-project-root"
                            onClick={() => {
                              void store.releaseRoot(binding.origin).then((outcome) => {
                                if (outcome.kind === 'error') {
                                  setNotice(errorNotice(outcome.message));
                                }
                              });
                            }}
                          >
                            고정 해제
                          </Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Input
                            aria-label={`다시 고정할 ${UI_TERMS.projectFolder} 경로`}
                            size="xs"
                            mono
                            value={directPath}
                            placeholder="/path/to/project"
                            onChange={(event) =>
                              setBindingPathInputs((previous) => ({
                                ...previous,
                                [binding.origin]: event.target.value,
                              }))
                            }
                          />
                          <Button
                            variant="secondary"
                            size="xs"
                            data-action="rebind-project-root"
                            disabled={directPath.trim().length === 0}
                            onClick={() => {
                              void store
                                .bindRoot(binding.origin, directPath.trim())
                                .then((outcome) => {
                                  if (outcome.kind === 'error') {
                                    setNotice(errorNotice(outcome.message));
                                  }
                                });
                            }}
                          >
                            경로로 재고정
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {notice === null ? null : (
            <Banner key={notice.role} as="p" tone="neutral" bordered={false} role={notice.role}>
              {notice.text}
            </Banner>
          )}
        </section>
      ) : null}

      <button
        ref={fabRef}
        type="button"
        className="cp-btn cp-embed-fab"
        data-cp-embed-fab=""
        aria-label={open ? 'CSSPicker 패널 접기' : 'CSSPicker 패널 열기'}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        CSSPicker
      </button>
    </div>
  );
}
