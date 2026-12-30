import { type ReactTarget } from '@csspicker/shared';
import type { LayerSelection, PickRequestPayload, PickResultPayload } from '../pick/run-pick';
import { resolveLayerTarget } from '../pick/layer-selection';
import { DEFAULT_PICK_LRU_LIMIT, createLruMap } from '../pick/lru-map';
import { applyForceHover, clearForceHovers, cloneHoverRules } from '../hover-pin/stylesheet-clone';
import { createOverlayHost, type OverlayHost } from '../overlay/host';
import { createHighlight } from '../overlay/highlight';
import { isOwnOverlayElement } from '../overlay/pick-guard';
import { createSelectionHighlight, type SelectionHighlight } from '../overlay/selection-highlight';
import { createPickController, type PickController } from '../overlay/controller';
import { createDropIndicator, type DropIndicator } from '../overlay/drop-indicator';
import { createDomMoveHistory, type DomMoveHistory } from '../overlay/dom-move-history';
import {
  createDomMoveController,
  type DomMoveController,
  type DomMoveResolvedSources,
} from '../overlay/dom-move-controller';
import { newId } from '../ids/uuid';
import { fireAndForget } from './runtime';
import { clearMountStamps } from '../main-world/stamp';
import {
  createPreviewController,
  type PreviewContext,
  type PreviewController,
} from '../preview/controller';
import { createPreviewEngine, type PreviewEngine } from '../preview/engine';
import {
  applyInlineStylePreview,
  readLayoutState,
  clearInlineStylePreview,
  resolveSingleTarget,
  styleOf,
} from '../preview/inline-style';
import { createReferencePick, type ReferencePick } from '../style-copy/reference-pick';
import { collectPreviewContext } from '../style-request/collect-preview-context';
import { clearAllPreviewMarks, resolveTargetElements } from '../preview/targets';
import { revertTextPreview } from '../preview/text-preview';
import { createBridgeChannel, type BridgeWindowWithEvents } from './bridge';
import { createContentRouter } from './content-router';
import {
  parseAgentPreviewClear,
  parseAgentPreviewSet,
  parseDomMoveClearHistory,
  parseDomMoveModeSet,
  parseDomMoveRedo,
  parseDomMoveResolveResult,
  parseDomMoveRevertItem,
  parseDomMoveUndo,
  parseEditContextErrorResult,
  parseEditContextRequest,
  parseEditContextResult,
  parseHighlight2DNode,
  parseInlineStylePreviewClear,
  parseInlineStylePreviewSet,
  parseLayerStackResult,
  parseOverlayPickMode,
  parsePreviewRemoveItem,
  parsePreviewClear,
  parsePreviewRekey,
  parsePreviewResetTab,
  parsePreviewSet,
  parsePreviewToggleItem,
  parseSetHoverPin,
  parseLayoutStateRequest,
  parseStylePreviewContextRequest,
} from './schemas';
import {
  FEATURE_MESSAGE_TYPES,
  type DomMoveHistoryUpdatedPayload,
  type PreviewTargets,
  type LayoutStateResultPayload,
  type StylePreviewContextResultPayload,
} from './types';

// FR-02 — ISOLATED(content) 기능 묶음: Overlay Pick + MAIN 편집 컨텍스트 중계.
// top frame 에만 Overlay·프리뷰를 만들고(Overlay·프리뷰 top frame 전용), 모든 프레임이 수신한
// EDIT_CONTEXT_RESULT 는 frameId 와 함께 SW 로 올려 SidePanel 이 정밀 포워딩할 수 있게 한다.

export type InstallContentDeps = {
  readonly win: BridgeWindowWithEvents;
  readonly doc: Document;
  readonly nonce: string;
  readonly requestPick: (payload: PickRequestPayload) => void;
  readonly sendRuntime: (message: unknown) => unknown;
  readonly isTopFrame: boolean;
};

export type ContentFeatures = {
  /** chrome.runtime.onMessage 로 받은 메시지를 ② 핸들러로 전달. 처리 여부 반환. */
  handleMessage(message: unknown): boolean;
  /** ① 브리지가 받은 PICK_RESULT 를 requestId→좌표 캐시에 연결. */
  onPickResult(payload: PickResultPayload): void;
  destroy(): void;
};

type PickCacheEntry = {
  readonly point: { readonly x: number; readonly y: number };
  readonly layerSelection?: LayerSelection;
  reactTarget?: ReactTarget;
};

const newRequestId = (): string => newId('pick');
const DOM_MOVE_RESOLVE_TIMEOUT_MS = 300;
const EMPTY_DOM_MOVE_SOURCES: DomMoveResolvedSources = {
  movedElementSource: null,
  referenceElementSource: null,
};

const timers = globalThis as unknown as {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

/** FR-02 — Pick 종료/취소를 SidePanel 이 알 수 있도록 상태를 올린다(tabId 는 SW 보강). */
const sendPickState = (deps: InstallContentDeps, enabled: boolean): void => {
  // 확장 컨텍스트 종료 등 — Pick 상태 알림 실패가 기능을 막지 않는다.
  fireAndForget(() =>
    deps.sendRuntime({
      type: FEATURE_MESSAGE_TYPES.PICK_STATE,
      payload: { enabled },
    }),
  );
};

const sendDomMoveModeState = (deps: InstallContentDeps, enabled: boolean): void => {
  fireAndForget(() =>
    deps.sendRuntime({
      type: FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_STATE,
      payload: { enabled },
    }),
  );
};

const sendDomMoveHistoryUpdated = (
  deps: InstallContentDeps,
  payload: DomMoveHistoryUpdatedPayload,
): void => {
  fireAndForget(() =>
    deps.sendRuntime({
      type: FEATURE_MESSAGE_TYPES.DOM_MOVE_HISTORY_UPDATED,
      payload,
    }),
  );
};

export const installContentFeatures = (deps: InstallContentDeps): ContentFeatures => {
  const router = createContentRouter();
  const unregister: Array<() => void> = [];
  const picks = createLruMap<string, PickCacheEntry>(DEFAULT_PICK_LRU_LIMIT);

  let controller: PickController | null = null;
  let domMoveController: DomMoveController | null = null;
  let domMoveHistory: DomMoveHistory | null = null;
  let dropIndicator: DropIndicator | null = null;
  let preview: PreviewController | null = null;
  let previewEngine: PreviewEngine | null = null;
  let referencePick: ReferencePick | null = null;
  let overlayHost: OverlayHost | null = null;
  let selectionHighlight: SelectionHighlight | null = null;
  let highlightedLayout: { readonly parent: Element; readonly self: Element } | null = null;
  /** 부모로 옮긴 강조를 선택 요소로 되돌린다. */
  const restoreHighlight = (): void => {
    if (highlightedLayout !== null) {
      selectionHighlight?.move(highlightedLayout.parent, highlightedLayout.self);
      highlightedLayout = null;
    }
  };
  let postLayerStackRequest:
    | ((requestId: string, point: { readonly x: number; readonly y: number }) => void)
    | null = null;
  let postDomMoveResolveRequest: ((moveId: string) => void) | null = null;
  const pendingMoveResolves = new Map<
    string,
    {
      readonly settle: (sources: DomMoveResolvedSources) => void;
    }
  >();
  const clearPendingMoveResolves = (): void => {
    for (const pending of pendingMoveResolves.values()) {
      pending.settle(EMPTY_DOM_MOVE_SOURCES);
    }
    pendingMoveResolves.clear();
  };
  const resolveDomMoveSources = (
    moveId: string,
    movedEl: Element,
    referenceEl: Element,
  ): Promise<DomMoveResolvedSources> =>
    new Promise((resolve) => {
      movedEl.setAttribute('data-cp-move-src', moveId);
      referenceEl.setAttribute('data-cp-move-ref', moveId);
      let settled = false;
      const cleanupAttrs = (): void => {
        movedEl.removeAttribute('data-cp-move-src');
        referenceEl.removeAttribute('data-cp-move-ref');
      };
      const timer = timers.setTimeout(() => {
        settle(EMPTY_DOM_MOVE_SOURCES);
      }, DOM_MOVE_RESOLVE_TIMEOUT_MS);
      const settle = (sources: DomMoveResolvedSources): void => {
        if (settled) {
          return;
        }
        settled = true;
        timers.clearTimeout(timer);
        pendingMoveResolves.delete(moveId);
        cleanupAttrs();
        resolve(sources);
      };
      pendingMoveResolves.set(moveId, { settle });
      postDomMoveResolveRequest?.(moveId);
    });
  const lastContext: PreviewContext = {};
  if (deps.isTopFrame) {
    const host = createOverlayHost(deps.doc);
    overlayHost = host;
    const hoverHighlight = createHighlight(deps.doc, host.shadow);
    const activeSelection = createSelectionHighlight(
      deps.doc,
      createHighlight(deps.doc, host.shadow, 'selected'),
    );
    selectionHighlight = activeSelection;
    dropIndicator = createDropIndicator(deps.doc, host.shadow);
    domMoveHistory = createDomMoveHistory({ doc: deps.doc });
    domMoveController = createDomMoveController({
      doc: deps.doc,
      dropIndicator,
      history: domMoveHistory,
      resolveSources: resolveDomMoveSources,
      onCommit(event) {
        activeSelection.refresh();
        fireAndForget(() =>
          deps.sendRuntime({
            type: FEATURE_MESSAGE_TYPES.DOM_MOVE_COMMITTED,
            payload: {
              moveId: event.moveId,
              mutation: event.mutation,
              pageUrl: deps.doc.location?.href ?? '',
              title: deps.doc.title ?? '',
              historyCounts: event.counts,
              ...(event.undone ? { undone: true } : {}),
            },
          }),
        );
      },
      onCancel() {
        sendDomMoveModeState(deps, false);
      },
    });
    referencePick = createReferencePick({
      doc: deps.doc,
      previewEntries: () => previewEngine?.entries() ?? [],
      send: (payload) =>
        fireAndForget(() =>
          deps.sendRuntime({ type: FEATURE_MESSAGE_TYPES.STYLE_REFERENCE_RESULT, payload }),
        ),
      onCancel: () => sendPickState(deps, false),
    });
    controller = createPickController({
      doc: deps.doc,
      overlay: host,
      highlight: hoverHighlight,
      onRequestLayerStack(requestId, point) {
        postLayerStackRequest?.(requestId, point);
      },
      onPick(point, selection) {
        const target = resolveLayerTarget(
          { selection: selection ?? { source: 'chain', index: 0 }, point },
          { doc: deps.doc, isExcluded: isOwnOverlayElement },
        );
        if (referencePick?.isPicking() === true) {
          referencePick.pick(target.ok ? target.element : null);
          return;
        }
        const requestId = newRequestId();
        picks.set(requestId, {
          point,
          ...(selection === undefined ? {} : { layerSelection: selection }),
        });
        sendPickState(deps, false);
        // 실패 결과는 requestPick 안에서 동기로 도착해 숨기므로, 먼저 표시한다.
        if (target.ok) {
          activeSelection.track(target.element);
        } else {
          activeSelection.hide();
        }
        revertTextPreview(deps.doc, 'original');
        deps.requestPick({
          requestId,
          x: point.x,
          y: point.y,
          ...(selection === undefined ? {} : { layerSelection: selection }),
        });
      },
      onCancel() {
        referencePick?.end();
        sendPickState(deps, false);
      },
    });
    previewEngine = createPreviewEngine({ doc: deps.doc });
    preview = createPreviewController({
      doc: deps.doc,
      engine: previewEngine,
      lastContext,
    });
  }

  const channel = createBridgeChannel({
    win: deps.win,
    nonce: () => deps.nonce,
    onMessage(type, payload) {
      if (type === FEATURE_MESSAGE_TYPES.LAYER_STACK_RESULT) {
        const parsed = parseLayerStackResult(payload);
        if (parsed.ok && controller !== null) {
          const namesByIndex = new Map<number, string>();
          for (const item of parsed.value.items) {
            if (item.componentName !== undefined) {
              namesByIndex.set(item.index, item.componentName);
            }
          }
          controller.applyLayerStackNames(parsed.value.requestId, namesByIndex);
        }
        return;
      }
      if (type === FEATURE_MESSAGE_TYPES.DOM_MOVE_RESOLVE_RESULT) {
        const parsed = parseDomMoveResolveResult(payload);
        if (!parsed.ok) {
          return;
        }
        const pending = pendingMoveResolves.get(parsed.value.moveId);
        if (pending !== undefined) {
          pending.settle({
            movedElementSource: parsed.value.movedElementSource,
            referenceElementSource: parsed.value.referenceElementSource,
            ...(parsed.value.movedReactTarget === undefined
              ? {}
              : { movedReactTarget: parsed.value.movedReactTarget }),
            ...(parsed.value.referenceReactTarget === undefined
              ? {}
              : { referenceReactTarget: parsed.value.referenceReactTarget }),
            ...(parsed.value.listKeyHint === undefined
              ? {}
              : { listKeyHint: parsed.value.listKeyHint }),
          });
        }
        return;
      }
      if (type !== FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT) {
        return;
      }
      const parsedError = parseEditContextErrorResult(payload);
      if (parsedError.ok) {
        fireAndForget(() =>
          deps.sendRuntime({
            type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
            payload: parsedError.value,
          }),
        );
        return;
      }
      const parsed = parseEditContextResult(payload);
      if (!parsed.ok) {
        return;
      }
      lastContext.mountTokens = parsed.value.targetKeySet;
      fireAndForget(() =>
        deps.sendRuntime({
          type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
          payload: parsed.value,
        }),
      );
    },
  });
  postLayerStackRequest = (requestId, point) => {
    channel.post(FEATURE_MESSAGE_TYPES.LAYER_STACK_REQUEST, {
      requestId,
      x: point.x,
      y: point.y,
    });
  };
  postDomMoveResolveRequest = (moveId) => {
    channel.post(FEATURE_MESSAGE_TYPES.DOM_MOVE_RESOLVE_REQUEST, { moveId });
  };
  unregister.push(channel.install());

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE, (payload) => {
      const parsed = parseOverlayPickMode(payload);
      if (!parsed.ok || controller === null) {
        return;
      }
      // 용도를 밝히지 않은 Pick 은 항상 일반 선택이다.
      referencePick?.end();
      if (parsed.value.enabled) {
        if (parsed.value.purpose === 'reference') {
          referencePick?.begin({
            ...parsed.value,
            targets: inlineTargetsOf(parsed.value.targets),
          });
        }
        if (domMoveController?.isActive() === true) {
          domMoveController.disable();
          sendDomMoveModeState(deps, false);
        }
        controller.enable();
      } else {
        controller.disable();
      }
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_SET, (payload) => {
      const parsed = parseDomMoveModeSet(payload);
      if (!parsed.ok || domMoveController === null) {
        return;
      }
      if (parsed.value.enabled) {
        referencePick?.end();
        if (controller?.isActive() === true) {
          controller.disable();
          sendPickState(deps, false);
        }
        domMoveController.enable();
        sendDomMoveModeState(deps, true);
      } else {
        domMoveController.disable();
        sendDomMoveModeState(deps, false);
      }
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.DOM_MOVE_UNDO, (payload) => {
      const parsed = parseDomMoveUndo(payload);
      if (!parsed.ok || domMoveHistory === null) {
        return;
      }
      const outcome = domMoveHistory.undo();
      sendDomMoveHistoryUpdated(deps, {
        undoCount: outcome.counts.undoCount,
        redoCount: outcome.counts.redoCount,
        ...(outcome.moveId === undefined ? {} : { revertedMoveId: outcome.moveId }),
        ...(outcome.warning === undefined ? {} : { warning: outcome.warning }),
      });
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.DOM_MOVE_REDO, (payload) => {
      const parsed = parseDomMoveRedo(payload);
      if (!parsed.ok || domMoveHistory === null) {
        return;
      }
      const outcome = domMoveHistory.redo();
      sendDomMoveHistoryUpdated(deps, {
        undoCount: outcome.counts.undoCount,
        redoCount: outcome.counts.redoCount,
        ...(outcome.ok && outcome.moveId !== undefined ? { reappliedMoveId: outcome.moveId } : {}),
        ...(outcome.warning === undefined ? {} : { warning: outcome.warning }),
      });
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.DOM_MOVE_REVERT_ITEM, (payload) => {
      const parsed = parseDomMoveRevertItem(payload);
      if (!parsed.ok || domMoveHistory === null) {
        return;
      }
      const outcome = domMoveHistory.revertById(parsed.value.moveId);
      sendDomMoveHistoryUpdated(deps, {
        undoCount: outcome.counts.undoCount,
        redoCount: outcome.counts.redoCount,
        ...(outcome.moveId === undefined ? {} : { revertedMoveId: outcome.moveId }),
        ...(outcome.warning === undefined ? {} : { warning: outcome.warning }),
      });
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.DOM_MOVE_CLEAR_HISTORY, (payload) => {
      const parsed = parseDomMoveClearHistory(payload);
      if (!parsed.ok || domMoveHistory === null) {
        return;
      }
      if (parsed.value.revert === true) {
        // FR-09.1 — Reset: LIFO Undo 로 DOM 을 원복한 뒤 기록을 비운다.
        const outcome = domMoveHistory.revertAll(parsed.value.expectedMoveIds ?? []);
        sendDomMoveHistoryUpdated(deps, {
          undoCount: 0,
          redoCount: 0,
          ...(outcome.warning === undefined ? {} : { warning: outcome.warning }),
        });
        return;
      }
      // 전송 직전 드롭돼 소스 해석 대기 중(≤300ms)인 이동은 아직 큐에 없으므로 기록을 보존한다.
      const keep = new Set<string>(pendingMoveResolves.keys());
      for (const id of parsed.value.keepMoveIds ?? []) {
        keep.add(id);
      }
      domMoveHistory.clear(keep);
      sendDomMoveHistoryUpdated(deps, domMoveHistory.counts());
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST, (payload) => {
      const parsed = parseEditContextRequest(payload);
      if (!parsed.ok) {
        return;
      }
      const cached = picks.get(parsed.value.pickId);
      const point = cached?.point;
      if (point === undefined) {
        fireAndForget(() =>
          deps.sendRuntime({
            type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
            payload: { pickId: parsed.value.pickId, ok: false, error: 'PICK_EXPIRED' },
          }),
        );
        return;
      }
      channel.post(FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST, {
        pickId: parsed.value.pickId,
        point,
        ...(cached?.reactTarget === undefined ? {} : { reactTarget: cached.reactTarget }),
        ...(parsed.value.layerIndex === undefined ? {} : { layerIndex: parsed.value.layerIndex }),
        ...(cached?.layerSelection === undefined ? {} : { fromLayerSelection: true }),
      });
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_SET, (payload) => {
      const parsed = parsePreviewSet(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      const result = preview.set({
        changeId: parsed.value.changeId,
        cssRule: parsed.value.cssRule,
        ...(parsed.value.parentCssRule === undefined
          ? {}
          : { parentCssRule: parsed.value.parentCssRule }),
        targets: parsed.value.targets,
      });
      // E-14 — 타깃 마킹 결과(0건 = 타깃 분리됨)를 SidePanel 로 돌려준다. top frame 전용.
      if (deps.isTopFrame) {
        fireAndForget(() =>
          deps.sendRuntime({
            type: FEATURE_MESSAGE_TYPES.PREVIEW_SET_RESULT,
            payload: {
              changeId: parsed.value.changeId,
              marked: result.marked,
              detached: result.detached,
            },
          }),
        );
      }
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_TOGGLE_ITEM, (payload) => {
      const parsed = parsePreviewToggleItem(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.toggle(parsed.value.changeId, parsed.value.enabled);
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_REMOVE_ITEM, (payload) => {
      const parsed = parsePreviewRemoveItem(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.remove(parsed.value.changeId);
    }),
  );

  /** 요청에 빠진 토큰·슬롯은 마지막 편집 컨텍스트로 채운다(미리보기와 컨텍스트 수집이 같은 대상을 본다). */
  const inlineTargetsOf = (requested: PreviewTargets): PreviewTargets => {
    const mountTokens = requested.mountTokens ?? lastContext.mountTokens;
    const slotSelector = requested.slotSelector ?? lastContext.slotSelector;
    return {
      scope: requested.scope,
      ...(slotSelector === undefined ? {} : { slotSelector }),
      ...(mountTokens === undefined ? {} : { mountTokens }),
    };
  };

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET, (payload) => {
      if (!deps.isTopFrame) {
        return;
      }
      const parsed = parseInlineStylePreviewSet(payload);
      if (!parsed.ok) {
        return;
      }
      const { requestSeq, targets, tabId: _tabId, ...input } = parsed.value;
      restoreHighlight();
      const applied = applyInlineStylePreview(deps.doc, {
        ...input,
        target: inlineTargetsOf(targets),
      });
      const { layoutElements, stateRules, ...shown } = applied;
      preview?.setStates(input.changeId, stateRules);
      let result: typeof shown = shown;
      if (preview === null && stateRules !== undefined) {
        // 규칙을 넣을 수 없으면 일부만 보여 주지 않는다.
        clearInlineStylePreview(deps.doc);
        result = { applied: false, appliedCount: 0, reason: 'unsupported-target' };
      }
      if (layoutElements !== undefined) {
        highlightedLayout = layoutElements;
        selectionHighlight?.move(layoutElements.self, layoutElements.parent);
      }
      fireAndForget(() =>
        deps.sendRuntime({
          type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
          payload: {
            changeId: input.changeId,
            ...result,
            ...(requestSeq === undefined ? {} : { requestSeq }),
          },
        }),
      );
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.LAYOUT_STATE_REQUEST, (payload) => {
      const parsed = parseLayoutStateRequest(payload);
      if (!deps.isTopFrame || !parsed.ok) {
        return;
      }
      const { changeId, targets, documentTarget, answers, saved } = parsed.value;
      const element = resolveSingleTarget(deps.doc, {
        target: inlineTargetsOf(targets),
        ...(documentTarget === undefined ? {} : { documentTarget }),
      });
      const layout =
        typeof element === 'string' ? null : readLayoutState(element, answers, changeId, saved);
      fireAndForget(() =>
        deps.sendRuntime({
          type: FEATURE_MESSAGE_TYPES.LAYOUT_STATE_RESULT,
          payload: { changeId, layout } satisfies LayoutStateResultPayload,
        }),
      );
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.STYLE_PREVIEW_CONTEXT_REQUEST, (payload) => {
      if (!deps.isTopFrame) {
        return;
      }
      const parsed = parseStylePreviewContextRequest(payload);
      if (!parsed.ok) {
        return;
      }
      const { changeId, requestSeq, targets, documentTarget } = parsed.value;
      const element = resolveSingleTarget(deps.doc, {
        target: inlineTargetsOf(targets),
        ...(documentTarget === undefined ? {} : { documentTarget }),
      });
      const result: StylePreviewContextResultPayload =
        typeof element === 'string'
          ? { changeId, requestSeq, ok: false, reason: element }
          : styleOf(element) === null
            ? { changeId, requestSeq, ok: false, reason: 'unsupported-target' }
            : {
                changeId,
                requestSeq,
                ok: true,
                context: collectPreviewContext(deps.doc, element),
              };
      fireAndForget(() =>
        deps.sendRuntime({
          type: FEATURE_MESSAGE_TYPES.STYLE_PREVIEW_CONTEXT_RESULT,
          payload: result,
        }),
      );
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR, (payload) => {
      if (!deps.isTopFrame) {
        return;
      }
      const parsed = parseInlineStylePreviewClear(payload);
      if (!parsed.ok) {
        return;
      }
      restoreHighlight();
      preview?.clearStates(parsed.value.changeId);
      if (parsed.value.changeId === undefined) {
        clearInlineStylePreview(deps.doc);
      } else {
        clearInlineStylePreview(deps.doc, parsed.value.changeId);
      }
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_RESET_TAB, (payload) => {
      const parsed = parsePreviewResetTab(payload);
      if (!parsed.ok) {
        return;
      }
      for (const changeId of parsed.value.changeIds) {
        clearInlineStylePreview(deps.doc, changeId);
      }
      revertTextPreview(deps.doc, 'original');
      if (preview === null) {
        return;
      }
      preview.resetTab(parsed.value.changeIds);
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_REKEY, (payload) => {
      const parsed = parsePreviewRekey(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.rekey(parsed.value.fromId, parsed.value.toId);
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_CLEAR, (payload) => {
      const parsed = parsePreviewClear(payload);
      if (!parsed.ok) {
        return;
      }
      // NFR-05·FR-03 — 사용자 프리뷰 규칙·마킹·hover 강제 속성을 해제한다(에이전트 프리뷰 마크는 preview.clear()가 보존).
      referencePick?.end();
      preview?.clear();
      clearInlineStylePreview(deps.doc);
      revertTextPreview(deps.doc, 'original');
      preview?.setHoverPinRule(null);
      clearForceHovers(deps.doc);
      domMoveController?.disable();
      domMoveHistory?.clear();
      clearPendingMoveResolves();
      selectionHighlight?.hide();
      picks.clear();
      lastContext.mountTokens = undefined;
      lastContext.slotSelector = undefined;
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_SET, (payload) => {
      const parsed = parseAgentPreviewSet(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      const result = preview.applyAgentPreview({
        previewId: parsed.value.previewId,
        variantId: parsed.value.variantId,
        patches: parsed.value.patches,
      });
      if (deps.isTopFrame) {
        fireAndForget(() =>
          deps.sendRuntime({
            type: FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_RESULT,
            payload: {
              previewId: parsed.value.previewId,
              variantId: parsed.value.variantId,
              matchedCount: result.matchedCount,
              unmatchedTargets: result.unmatchedTargets,
              ...(result.truncatedCount > 0 ? { truncatedCount: result.truncatedCount } : {}),
            },
          }),
        );
      }
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_CLEAR, (payload) => {
      const parsed = parseAgentPreviewClear(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.clearAgentPreview(parsed.value.previewId);
    }),
  );

  /** FR-09 — content 는 결과를 올리기만 한다(SW 라우터가 SidePanel 로 중계). top frame 전용. */
  const reportHoverPinResult = (
    appliedMode: 'stylesheet-clone' | 'chrome-debugger',
    blockedCount?: number,
  ): void => {
    fireAndForget(() =>
      deps.sendRuntime({
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT,
        payload: {
          appliedMode,
          ...(blockedCount === undefined ? {} : { blockedCount }),
        },
      }),
    );
  };

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.SET_HOVER_PIN, (payload) => {
      const parsed = parseSetHoverPin(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      const { enabled, mode, mountTokens } = parsed.value;

      if (!enabled) {
        clearForceHovers(deps.doc);
        preview.setHoverPinRule(null);
        reportHoverPinResult(mode);
        return;
      }

      const tokens = mountTokens ?? lastContext.mountTokens ?? [];
      const elements = resolveTargetElements(deps.doc, { scope: 'instance', mountTokens: tokens });
      const target = elements[0] ?? null;
      clearForceHovers(deps.doc);
      if (target !== null) {
        applyForceHover(target, true);
      }
      const clone = cloneHoverRules(target, deps.doc);
      preview.setHoverPinRule(clone.css.length === 0 ? null : clone.css);
      reportHoverPinResult(mode, clone.blocked);
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.HIGHLIGHT_2D_NODE, (payload) => {
      const parsed = parseHighlight2DNode(payload);
      if (!parsed.ok || selectionHighlight === null) {
        return;
      }
      if (parsed.value.nodeId === null || parsed.value.rect === undefined) {
        selectionHighlight.hide();
        return;
      }
      selectionHighlight.showRect(parsed.value.rect, parsed.value.nodeId);
    }),
  );

  return {
    handleMessage(message) {
      const handled = router.dispatch(message);
      // 프리뷰·DOM 이동 등으로 선택 요소의 위치·크기가 바뀌었을 수 있다.
      selectionHighlight?.refresh();
      return handled;
    },
    onPickResult(payload) {
      if (!payload.ok) {
        selectionHighlight?.hide();
        return;
      }
      const cached = picks.get(payload.requestId);
      // F-4 — PREVIEW_CLEAR/네비게이션으로 폐기된 요청의 늦은 결과는 명시적으로 무시한다.
      if (cached === undefined) {
        return;
      }
      cached.reactTarget = payload.reactTarget;
    },
    destroy() {
      for (const dispose of unregister) {
        dispose();
      }
      // NFR-04 — 프리뷰 규칙·타깃 마킹·hover 강제 속성·Overlay host 를 모두 정리한다.
      referencePick?.end();
      preview?.clear();
      preview?.clearAgentPreview();
      clearInlineStylePreview(deps.doc);
      revertTextPreview(deps.doc, 'original');
      clearAllPreviewMarks(deps.doc);
      clearMountStamps(deps.doc);
      clearForceHovers(deps.doc);
      selectionHighlight?.destroy();
      controller?.destroy();
      domMoveController?.destroy();
      dropIndicator?.destroy();
      domMoveHistory?.clear();
      clearPendingMoveResolves();
      previewEngine?.destroy();
      overlayHost?.destroy();
      overlayHost = null;
      selectionHighlight = null;
      dropIndicator = null;
      domMoveController = null;
      domMoveHistory = null;
      picks.clear();
    },
  };
};
