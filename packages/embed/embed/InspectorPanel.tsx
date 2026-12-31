import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { normalizeOriginKey } from '@csspicker/shared';
import type { ChangeScope, HoverPinMode, LayerRect } from '@csspicker/shared';
import { AgentPreviewPanel } from '../components/AgentPreviewPanel';
import { ChromeAiInstallPrompt } from '../components/ChromeAiInstallPrompt';
import { EditPanel } from '../components/EditPanel';
import { BatchQueue } from '../components/BatchQueue';
import { Breadcrumb } from '../components/Breadcrumb';
import { ConnectionStatus } from '../components/ConnectionStatus';
import { PickToolbar } from '../components/PickToolbar';
import { PreviewEmulationToggle } from '../components/PreviewEmulationToggle';
import { ScopeSelector } from '../components/ScopeSelector';
import { Banner, Button, Input, ToggleButton } from '../components/ui';
import type { WsLike } from '../lib/daemon-client/connection';
import { FEATURE_MESSAGE_TYPES } from '../lib/messages/types';
import { fireAndForget } from '../lib/messages/runtime';
import { useAgentPreviews } from '../lib/agent-preview/use-agent-previews';
import { useContrastWarning } from '../lib/contrast/use-contrast-warning';
import { useStyleReference } from '../lib/style-copy/use-style-reference';
import { confirmedPatchOf, savedLayoutOf } from '../lib/edit-store/confirmed-patch';
import { useLayoutState } from '../lib/layout/use-layout-state';
import { useStyleRequestPreview } from '../lib/style-request/use-style-request-preview';
import { textPhraseOf } from '../lib/text-request/parse-text-request';
import { useTextRequest } from '../lib/text-request/use-text-request';
import { useAppliedVerification } from '../lib/verify/use-applied-verification';
import { createDaemonAdapter } from '../lib/edit-store/daemon-adapter';
import { originOfUrl } from '../lib/edit-store/dom-move';
import {
  UNCONFIRMED_TEXT_BLOCK_REASON,
  selectDomMoveOrderBlockReason,
  selectItemWithDerivedDrafts,
  selectMoveEditLocked,
  selectMoveHistory,
  selectSelectedSendable,
  selectSingleSendBlockReason,
} from '../lib/edit-store/selectors';
import { useEditStore } from '../lib/edit-store/use-edit-store';
import type { Selection } from '../lib/edit-store/draft-from-context';
import { deriveStateItem, derivedItemOf, planStates } from '../lib/edit-store/state-items';
import { newChangeId } from '../lib/ids/uuid';
import { AUTH_FAILED_MESSAGE } from '../lib/error-messages';
import { UI_TERMS } from '../lib/ui-terms';
import type { EmbedDaemonClient } from './auth-client';
import { createEmbedConnection, type EmbedConnectionSnapshot } from './connection';
import { EMBED_DOCK_DEFAULT, type EmbedDock, type InspectorEmbedConfig } from './config';
import { EMBED_DAEMON_UNREACHABLE_LOG, EMBED_FRAME_ID, EMBED_TAB_ID } from './constants';
import type { EmbedRuntime } from './direct-runtime';
import {
  DOCKS,
  errorNotice,
  windowTimers,
  type HoverPinState,
  type Notice,
} from './inspector-panel/panel-helpers';
import { useFloatingDrag } from './inspector-panel/use-floating-drag';
import { usePanelActions } from './inspector-panel/use-panel-actions';
import { usePanelMessages } from './inspector-panel/use-panel-messages';

// INT-20261215-140847 FR-2·FR-3 — script embed 용 Shadow DOM 패널.
// 기존 컴포넌트·스토어를 재사용하고 connection·메시지 어댑터만 embed 런타임에 연결한다.
// CDP 에뮬레이션(Light/Dark·Mobile 390)은 cdpAvailable=false 로 비활성화하고 hover 는 stylesheet-clone 만 쓴다.

export type InspectorPanelProps = {
  readonly config: InspectorEmbedConfig;
  readonly runtime: EmbedRuntime;
  readonly client: EmbedDaemonClient;
  readonly pageUrl: string;
};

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
  const [pickedElement, setPickedElement] = useState<{
    readonly changeId: string;
    readonly element: Element;
  } | null>(null);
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
  const floatingDrag = useFloatingDrag({ dock, open, panelRef });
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
        store.state.items
          .filter((item) => item.kind !== 'text_change')
          .map(({ changeId, status, previewEnabled, changes, parentChange }) => [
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
  const styleRequestPreview = useStyleRequestPreview({
    pageRevision,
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
    itemState: selectedDraft?.styleContext.pseudoState ?? 'default',
    onConfirmDeclarations: (changeId, declarations, parent) => {
      const { items } = storeRef.current.state;
      const target = items.find((item) => item.changeId === changeId);
      if (target === undefined) {
        return;
      }
      const { own, others } = planStates(target, declarations);
      if (own.length > 0 || parent !== undefined) {
        storeRef.current.updateDraft(changeId, confirmedPatchOf(own, parent));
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
      if (target.parentTarget === undefined && parent !== undefined) {
        setNotice(errorNotice('부모 위치를 찾지 못해 값은 저장하지 않고 문장만 전달합니다'));
      }
    },
  });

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

  const pickedForDraft =
    selectedDraft !== null && pickedElement?.changeId === selectedDraft.changeId
      ? pickedElement.element
      : null;

  const textRequest = useTextRequest({
    doc: document,
    selectedDraft,
    items: store.state.items,
    pickedElement: pickedForDraft,
    stylePreview: styleRequestPreview,
    updateDraft: store.updateDraft,
    dispatch: store.dispatch,
  });
  const clearAllPreview = textRequest.clearActive;

  const contrast = useContrastWarning({
    doc: document,
    item: selectedDraft,
    picked: pickedForDraft,
    isOpen: open,
    getShown: styleRequestPreview.getShown,
    previewState: styleRequestPreview.state,
    pageRevision,
    hoverPinActive: hoverPin.active,
    agentResults: agentPreviews.resultsByPreviewId,
  });

  const styleReference = useStyleReference({
    item: selectedDraft,
    sendMessage: runtime.sendMessage,
    subscribe: runtime.subscribe,
    updateDraft: store.updateDraft,
    onStart: () => {
      // 임시 미리보기 값이 비교에 섞이지 않게 하고, 진행 중인 일반 Pick 표시를 끈다.
      clearAllPreview();
      setPickActive(false);
      setNotice(null);
    },
  });

  const connected = daemon.ws === 'open' && daemon.pairing !== 'required';

  const verification = useAppliedVerification({
    items: store.state.items,
    doc: document,
    anchorRef: fabRef,
    timers: windowTimers,
  });
  const { resolve: resolveVerification, storedIds } = verification;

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

  usePanelMessages({
    runtime,
    clearAllPreview,
    sendHighlight2D,
    storeRef,
    pageUrlRef,
    selectionRef,
    scopeRef,
    contextPickRef,
    layerRequestRef,
    selectedIdRef,
    hoverPinRef,
    lastHoverRequestRef,
    agentPreviewsRef,
    setSelection,
    setSelectedId,
    setPickedElement,
    setActiveChainIndex,
    setPortalBoundaryIndexes,
    setScope,
    setNotice,
    setPickActive,
    setHoverPin,
  });

  const {
    togglePick,
    toggleMove,
    sendDomMoveUndo,
    sendDomMoveRedo,
    handlePanelKeyDown,
    handlePanelBlur,
    handleChainSelect,
    confirmInstance,
    handleScopeChange,
    handleHoverPinToggle,
    handleSend,
  } = usePanelActions({
    runtime,
    store,
    storeRef,
    pickActive,
    selectedDraft,
    styleReference,
    styleRequestPreview,
    textRequest,
    verification,
    contextPickRef,
    panelRef,
    actionFocusRef,
    selectionRef,
    layerRequestRef,
    scopeRef,
    selectedIdRef,
    hoverPinRef,
    lastHoverRequestRef,
    setOpen,
    setPickActive,
    setNotice,
    setActiveChainIndex,
    setScope,
    setHoverPin,
    setSelectedId,
    setSelection,
  });

  const editGroup =
    selectedDraft === null ? [] : selectItemWithDerivedDrafts(store.state, selectedDraft.changeId);
  const editGroupTargetIds = editGroup.map((entry) => entry.changeId);
  const editGroupHasSendable = editGroup.some(
    (entry) => selectSingleSendBlockReason(store.state, entry) === null,
  );
  const editSendBlockReasonOverride =
    selectedDraft === null
      ? null
      : editGroup.some(
            (entry) =>
              entry.changeId !== selectedDraft.changeId &&
              entry.textPhrase !== undefined &&
              entry.textPhrase.trim().length > 0,
          )
        ? UNCONFIRMED_TEXT_BLOCK_REASON
        : selectDomMoveOrderBlockReason(store.state, selectedDraft, 'single');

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
          data-dragging={floatingDrag.dragging ? 'true' : undefined}
          style={floatingDrag.panelStyle}
        >
          <header
            data-cp-embed-drag-handle={dock === 'floating' ? '' : undefined}
            onPointerDown={floatingDrag.handlePointerDown}
            onDoubleClick={floatingDrag.handleDoubleClick}
            className={`flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5${
              dock === 'floating' ? ' cp-embed-drag-handle' : ''
            }`}
          >
            <div className="flex items-center gap-1.5">
              {dock === 'floating' ? (
                <span
                  data-cp-embed-drag-grip=""
                  aria-hidden="true"
                  className="cp-embed-drag-grip"
                />
              ) : null}
              <h1 className="text-[17px] font-semibold">CSSPicker</h1>
            </div>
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

          <div className="space-y-2">
            <ConnectionStatus state={daemon} />

            {daemon.pairing === 'required' ? (
              <Banner as="p" tone="warning" bordered={false} role="status">
                {AUTH_FAILED_MESSAGE}
              </Banner>
            ) : null}
            {unreachable && daemon.pairing !== 'required' ? (
              <Banner
                as="p"
                tone="warning"
                bordered={false}
                data-daemon-unreachable=""
                role="status"
              >
                로컬 서버(데몬)에 연결되지 않았습니다. CSSPicker 폴더에서 `{UI_TERMS.daemonCommand}
                `을 실행하면 자동으로 다시 연결됩니다.
              </Banner>
            ) : null}

            <ChromeAiInstallPrompt chromeAi={styleRequestPreview.chromeAi} />
          </div>

          <PreviewEmulationToggle
            cdpAvailable={false}
            colorScheme={null}
            viewport="desktop"
            onSelectColorScheme={() => undefined}
            onSelectViewport={() => undefined}
          />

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
              <li>
                전송 — '{UI_TERMS.sendSingle}' 또는 대기열의 선택 전송 버튼을 누르면 에이전트가
                소스에 반영할 수 있습니다.
              </li>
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
                  onChange={(patch) =>
                    store.updateDraft(
                      selectedDraft.changeId,
                      patch.styleRequest === undefined
                        ? patch
                        : { ...patch, textPhrase: textPhraseOf(patch.styleRequest) },
                    )
                  }
                  onPreviewToggle={(enabled) =>
                    store.togglePreview(selectedDraft.changeId, enabled)
                  }
                  onConfirmInstance={() => confirmInstance(selectedDraft.changeId)}
                  onSend={() => void handleSend(editGroupTargetIds)}
                  sendDisabled={selectMoveEditLocked(store.state)}
                  sendBlockReasonOverride={editSendBlockReasonOverride}
                  hasSendableDrafts={editGroupHasSendable}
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
                    textRequest.apply(value);
                  }}
                  onStyleRequestPreviewSchedule={(value) => {
                    textRequest.schedule(value);
                  }}
                  onStyleRequestPreviewAi={(value) => {
                    textRequest.requestAi(value);
                  }}
                  onStyleRequestPreviewCancel={() => textRequest.cancel()}
                  onStyleRequestPreviewConfirm={() => textRequest.confirm()}
                  layout={styleRequestPreview}
                  layoutState={layoutState}
                  {...(styleRequestPreview.state === null
                    ? {}
                    : { styleRequestPreview: styleRequestPreview.state })}
                  {...(textRequest.state === null ? {} : { textPreviewState: textRequest.state })}
                  chromeAi={styleRequestPreview.chromeAi}
                  styleReference={styleReference}
                  contrast={contrast}
                />
              )}
            </section>
          )}

          <BatchQueue
            items={store.state.items}
            activeTabId={store.state.activeTabId}
            editingChangeId={selection === null ? null : (selectedDraft?.changeId ?? null)}
            showAllTabs={store.state.showAllTabs}
            unselectedDraftIds={store.state.unselectedDraftIds}
            verification={verification}
            onToggleAllTabs={store.toggleAllTabs}
            onToggleSelect={store.toggleDraftSelected}
            onToggleSelectAll={(selected) => store.selectAllDrafts(selected)}
            onSend={() =>
              void handleSend(
                selectSelectedSendable(store.state).map((item) => item.changeId),
                { includeBlockedTextNotice: true },
              )
            }
            onSendSingle={(changeId) => void handleSend([changeId])}
            onReset={() => {
              textRequest.clearActive();
              store.resetTab();
            }}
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
