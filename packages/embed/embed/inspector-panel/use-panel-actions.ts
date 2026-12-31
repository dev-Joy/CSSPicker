import type {
  FocusEvent as ReactFocusEvent,
  KeyboardEvent as ReactKeyboardEvent,
  RefObject,
} from 'react';
import type { ChangeScope, HoverPinMode } from '@csspicker/shared';
import { domMoveShortcutOf } from '../../lib/edit-store/dom-move';
import type { Selection } from '../../lib/edit-store/draft-from-context';
import {
  UNCONFIRMED_TEXT_BLOCK_REASON,
  placeOf,
  selectMoveEditLocked,
  selectSendable,
} from '../../lib/edit-store/selectors';
import { isDerivedDraftOf } from '../../lib/edit-store/state-items';
import type { EditStore } from '../../lib/edit-store/store-context';
import type { EditItem } from '../../lib/edit-store/types';
import { fireAndForget } from '../../lib/messages/runtime';
import { FEATURE_MESSAGE_TYPES } from '../../lib/messages/types';
import { revertTextPreview } from '../../lib/preview/text-preview';
import type { StyleReferenceController } from '../../lib/style-copy/use-style-reference';
import type { StyleRequestPreviewController } from '../../lib/style-request/use-style-request-preview';
import type { TextRequestController } from '../../lib/text-request/use-text-request';
import { UI_TERMS } from '../../lib/ui-terms';
import type { AppliedVerification } from '../../lib/verify/use-applied-verification';
import { EMBED_FRAME_ID, EMBED_TAB_ID } from '../constants';
import type { EmbedRuntime } from '../direct-runtime';
import {
  applyHoverPin,
  errorNotice,
  noticeOfSend,
  type HoverPinState,
  type Notice,
} from './panel-helpers';

export type UsePanelActionsOptions = {
  readonly runtime: EmbedRuntime;
  readonly store: EditStore;
  readonly storeRef: RefObject<EditStore>;
  readonly pickActive: boolean;
  readonly selectedDraft: EditItem | null;
  readonly styleReference: StyleReferenceController;
  readonly styleRequestPreview: StyleRequestPreviewController;
  readonly textRequest: TextRequestController;
  readonly verification: AppliedVerification;
  readonly contextPickRef: RefObject<string | null>;
  readonly panelRef: RefObject<HTMLElement | null>;
  readonly actionFocusRef: RefObject<Element | null>;
  readonly selectionRef: RefObject<Selection | null>;
  readonly layerRequestRef: RefObject<number | null>;
  readonly scopeRef: RefObject<ChangeScope>;
  readonly selectedIdRef: RefObject<string | null>;
  readonly hoverPinRef: RefObject<HoverPinState>;
  readonly lastHoverRequestRef: RefObject<{
    readonly enabled: boolean;
    readonly mode: HoverPinMode;
  }>;
  readonly setOpen: (value: boolean) => void;
  readonly setPickActive: (value: boolean) => void;
  readonly setNotice: (value: Notice | null) => void;
  readonly setActiveChainIndex: (value: number | null) => void;
  readonly setScope: (value: ChangeScope) => void;
  readonly setHoverPin: (value: HoverPinState) => void;
  readonly setSelectedId: (value: string | null) => void;
  readonly setSelection: (value: Selection | null) => void;
};

export type PanelActions = {
  readonly togglePick: () => Promise<void>;
  readonly toggleMove: () => Promise<void>;
  readonly sendDomMoveUndo: () => void;
  readonly sendDomMoveRedo: () => void;
  readonly handlePanelKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void;
  readonly handlePanelBlur: (event: ReactFocusEvent<HTMLElement>) => void;
  readonly handleChainSelect: (index: number) => void;
  readonly confirmInstance: (changeId: string) => void;
  readonly handleScopeChange: (next: ChangeScope) => void;
  readonly handleHoverPinToggle: (enabled: boolean, _mode: HoverPinMode) => void;
  readonly handleSend: (
    targetIds?: readonly string[],
    sendOptions?: { readonly includeBlockedTextNotice?: boolean },
  ) => Promise<void>;
};

export function usePanelActions(options: UsePanelActionsOptions): PanelActions {
  const {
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
  } = options;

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
    textRequest.clearActive();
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
    textRequest.clearActive();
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
    applyHoverPin(hoverPinRef, setHoverPin, {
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

  const hasUnconfirmedText = (item: EditItem): boolean =>
    item.textPhrase !== undefined && item.textPhrase.trim().length > 0;

  const handleSend = async (
    targetIds?: readonly string[],
    sendOptions?: { readonly includeBlockedTextNotice?: boolean },
  ): Promise<void> => {
    const state = store.state;
    const currentDraft = selectedDraft;
    const targetIdSet = targetIds === undefined ? null : new Set(targetIds);
    const selectedDraftBlockedByText = currentDraft !== null && hasUnconfirmedText(currentDraft);
    const targetTouchesSelectedDraft =
      currentDraft !== null &&
      (targetIdSet === null ||
        targetIdSet.has(currentDraft.changeId) ||
        state.items.some(
          (item) => targetIdSet.has(item.changeId) && isDerivedDraftOf(item, currentDraft.changeId),
        ));
    const targetHasUnconfirmedText =
      targetIdSet !== null &&
      state.items.some(
        (item) =>
          item.tabId === EMBED_TAB_ID &&
          item.status === 'draft' &&
          item.hiddenByUndo !== true &&
          targetIdSet.has(item.changeId) &&
          hasUnconfirmedText(item),
      );
    if (targetHasUnconfirmedText || (selectedDraftBlockedByText && targetTouchesSelectedDraft)) {
      setNotice(errorNotice(UNCONFIRMED_TEXT_BLOCK_REASON));
      return;
    }
    const includeBlockedTextNotice =
      sendOptions?.includeBlockedTextNotice ?? targetIds === undefined;
    const blockedTextCount = includeBlockedTextNotice
      ? state.items.filter(
          (item) =>
            item.tabId === EMBED_TAB_ID &&
            item.status === 'draft' &&
            item.hiddenByUndo !== true &&
            hasUnconfirmedText(item),
        ).length
      : 0;
    const sendable = selectSendable(state, EMBED_TAB_ID);
    const targets =
      targetIdSet === null ? sendable : sendable.filter((item) => targetIdSet.has(item.changeId));
    if (targets.length === 0) {
      if (blockedTextCount > 0) {
        setNotice(errorNotice(UNCONFIRMED_TEXT_BLOCK_REASON));
      }
      return;
    }
    styleRequestPreview.clearActive();
    actionFocusRef.current = activeInPanel();
    setNotice(null); // 같은 실패가 반복돼도 다시 낭독되게 한다.
    const prepared = verification.prepare(targets);
    const result = await store.sendPending(
      EMBED_TAB_ID,
      targets.map((item) => item.changeId),
    );
    const baseText = noticeOfSend(result);
    const text =
      blockedTextCount > 0 && (result.kind === 'ok' || result.kind === 'partial')
        ? `${baseText} (${UNCONFIRMED_TEXT_BLOCK_REASON} — 미확정 ${blockedTextCount}건 제외)`
        : baseText;
    setNotice({ role: result.kind === 'ok' ? 'status' : 'alert', text });
    if (result.kind === 'ok' || result.kind === 'partial') {
      const sentFromIds = new Set(result.pairs.map((entry) => entry.fromId));
      const sentItems = targets.filter((item) => sentFromIds.has(item.changeId));
      const currentPlace = currentDraft === null ? null : placeOf(currentDraft);
      const sentIncludesTextPreviewTarget = sentItems.some(
        (item) =>
          (currentDraft !== null &&
            (item.changeId === currentDraft.changeId ||
              isDerivedDraftOf(item, currentDraft.changeId))) ||
          (item.kind === 'text_change' &&
            (currentPlace === null || placeOf(item) === currentPlace)),
      );
      if (sentIncludesTextPreviewTarget) {
        revertTextPreview(document, 'original');
        textRequest.clearState();
      }
      verification.rememberSent(prepared, result.pairs);
      if (result.pairs.length > 0) {
        // D-09 — 전송 완료 후 결과 알림만 표시하고 편집 패널은 닫는다.
        setSelectedId(null);
        setSelection(null);
      }
    }
  };

  return {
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
  };
}
