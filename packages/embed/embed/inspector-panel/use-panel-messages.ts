import { useEffect, useRef, type RefObject } from 'react';
import type { ChangeScope, HoverPinMode, LayerRect } from '@csspicker/shared';
import type { AgentPreviewsController } from '../../lib/agent-preview/use-agent-previews';
import { RUNTIME_MESSAGE_TYPES } from '../../lib/constants';
import { domMoveEditItemOf } from '../../lib/edit-store/dom-move';
import { draftFromContext, type Selection } from '../../lib/edit-store/draft-from-context';
import { isDerivedDraftOf } from '../../lib/edit-store/state-items';
import type { EditStore } from '../../lib/edit-store/store-context';
import { isRecord } from '../../lib/is-record';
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
} from '../../lib/messages/schemas';
import { FEATURE_MESSAGE_TYPES } from '../../lib/messages/types';
import { pickedElementOf } from '../../lib/pick/picked-element';
import { isPickResultPayload } from '../../lib/pick/run-pick';
import { UI_TERMS } from '../../lib/ui-terms';
import { EMBED_FRAME_ID, EMBED_TAB_ID } from '../constants';
import type { EmbedRuntime } from '../direct-runtime';
import {
  applyHoverPin,
  chainIndexOf,
  errorNotice,
  isSameLocation,
  isVisibleInViewport,
  type HoverPinState,
  type Notice,
} from './panel-helpers';

export type UsePanelMessagesOptions = {
  readonly runtime: EmbedRuntime;
  readonly clearAllPreview: () => void;
  readonly sendHighlight2D: (
    node: { readonly nodeId: string; readonly rect: LayerRect } | null,
  ) => void;
  readonly storeRef: RefObject<EditStore>;
  readonly pageUrlRef: RefObject<string>;
  readonly selectionRef: RefObject<Selection | null>;
  readonly scopeRef: RefObject<ChangeScope>;
  readonly contextPickRef: RefObject<string | null>;
  readonly layerRequestRef: RefObject<number | null>;
  readonly selectedIdRef: RefObject<string | null>;
  readonly hoverPinRef: RefObject<HoverPinState>;
  readonly lastHoverRequestRef: RefObject<{
    readonly enabled: boolean;
    readonly mode: HoverPinMode;
  }>;
  readonly agentPreviewsRef: RefObject<AgentPreviewsController>;
  readonly setSelection: (value: Selection | null) => void;
  readonly setSelectedId: (value: string | null) => void;
  readonly setPickedElement: (
    value: { readonly changeId: string; readonly element: Element } | null,
  ) => void;
  readonly setActiveChainIndex: (value: number | null) => void;
  readonly setPortalBoundaryIndexes: (value: readonly number[]) => void;
  readonly setScope: (value: ChangeScope) => void;
  readonly setNotice: (value: Notice | null) => void;
  readonly setPickActive: (value: boolean) => void;
  readonly setHoverPin: (value: HoverPinState) => void;
};

export function usePanelMessages(options: UsePanelMessagesOptions): void {
  const { runtime, clearAllPreview, sendHighlight2D } = options;
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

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
      const {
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
      } = optionsRef.current;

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
        setPickedElement(null);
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
        clearAllPreview();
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
        const picked = pickedElementOf(document, parsed.value.pickId);
        const matchedElement =
          picked === undefined
            ? null
            : isLayerResult
              ? isSameLocation(picked.location, parsed.value.reactTarget?.location)
                ? picked.element
                : null
              : picked.location === undefined
                ? picked.element
                : null;
        setPickedElement(
          matchedElement === null ? null : { changeId: item.changeId, element: matchedElement },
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
        applyHoverPin(hoverPinRef, setHoverPin, {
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
  }, [runtime, clearAllPreview, sendHighlight2D]);
}
