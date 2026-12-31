import { MAX_DOM_MOVE_HISTORY } from '@csspicker/shared';
import type { EditAction, EditItem, EditState, SendPair } from './types';
import { forceRelease, sendDrafts, undoItem, type BatchDeps, type SendDraftsResult } from './batch';
import {
  hasDomMoveHistory,
  idOf,
  matches,
  selectDraftsOfTab,
  selectMoveEditLocked,
  selectPseudoState,
  selectSendable,
} from './selectors';
import { editReducer } from './reducer';
import { buildPreviewRule, parentPreviewKey } from '../preview/rule';
import { validateRawCss } from '../diff/raw-css';
import { FEATURE_MESSAGE_TYPES } from '../messages/types';

// FR-07·FR-08 — 액션 → 부수효과(프리뷰 메시지·묶음 전송) 얇은 오케스트레이터.
// 의존성(getState·dispatch·sendFeature·batch)을 주입해 SidePanel 과 단위 테스트가 같은 경로를 쓴다.
// 상태 변경 자체는 reducer 가 소유하고, 이 모듈은 "무엇을 content/데몬에 알릴지"만 결정한다.

export type EditEffectsDeps = {
  readonly getState: () => EditState;
  readonly dispatch: (action: EditAction) => void;
  /** SidePanel → SW → content ② 메시지 전송(fire-and-forget). */
  readonly sendFeature: (type: string, payload: unknown) => void;
  readonly batch: BatchDeps;
};

export type EditEffects = {
  /**
   * 리듀서 dispatch 전에 호출한다(제거·재키잉 대상은 이전 상태 기준).
   * `next` 는 호출부가 이미 계산한 `editReducer(getState(), action)` 결과(생략 시 내부 계산).
   */
  handle(action: EditAction, next?: EditState): void;
  sendPending(tabId?: number, targetIds?: readonly string[]): Promise<SendDraftsResult>;
  undo(item: EditItem): Promise<void>;
  forceReleaseClaimed(item: EditItem): Promise<void>;
};

export const createEditEffects = (deps: EditEffectsDeps): EditEffects => {
  const removePreview = (item: EditItem): void => {
    if (item.kind === 'dom_move') {
      return;
    }
    deps.sendFeature(FEATURE_MESSAGE_TYPES.PREVIEW_REMOVE_ITEM, {
      tabId: item.tabId,
      changeId: item.changeId,
    });
  };

  const sendPreviewSet = (item: EditItem): void => {
    if (item.kind === 'dom_move') {
      return;
    }
    const parentChanges = item.parentChange?.changes ?? [];
    // FR-04·E-08 — 규칙 탈출 구문이 있는 rawCss 는 프리뷰에 반영하지 않는다.
    // 이전 프리뷰가 남아 조작된 규칙을 유지하지 않도록 제거 후 PREVIEW_SET 을 보내지 않는다.
    // F2 — changes[].after 도 미종결 주석/따옴표·탈출 구문이면 프리뷰에 싣지 않는다.
    if (
      (item.rawCss !== undefined && !validateRawCss(item.rawCss).ok) ||
      [...item.changes, ...parentChanges].some(
        (change) => !validateRawCss(`${change.property}: ${change.after}`).ok,
      )
    ) {
      removePreview(item);
      return;
    }
    const cssRule = buildPreviewRule({
      changeId: item.changeId,
      changes: item.changes,
      ...(item.rawCss === undefined ? {} : { rawCss: item.rawCss }),
      pseudoState: selectPseudoState(item),
    });
    const parentCssRule = buildPreviewRule({
      changeId: parentPreviewKey(item.changeId),
      changes: parentChanges,
    });
    if (cssRule.length === 0 && parentCssRule.length === 0) {
      // changes·rawCss 파싱 선언이 0건이면 PREVIEW_SET 을 보내지 않는다(메모 단독·스타일 요청 단독(프리뷰 없음, D-02)·빈 편집).
      removePreview(item);
      return;
    }
    deps.sendFeature(FEATURE_MESSAGE_TYPES.PREVIEW_SET, {
      tabId: item.tabId,
      changeId: item.changeId,
      cssRule,
      ...(parentCssRule.length === 0 ? {} : { parentCssRule }),
      targets: item.previewTargets,
    });
    if (!item.previewEnabled) {
      deps.sendFeature(FEATURE_MESSAGE_TYPES.PREVIEW_TOGGLE_ITEM, {
        tabId: item.tabId,
        changeId: item.changeId,
        enabled: false,
      });
    }
  };

  const findById = (state: EditState, id: string): EditItem | undefined =>
    state.items.find((item) => idOf(item) === id);

  const findMatching = (
    state: EditState,
    id: string,
    tabId: number | undefined,
  ): readonly EditItem[] => state.items.filter((item) => matches(item, id, tabId));

  const collectKeepMoveIds = (
    state: EditState,
    tabId: number,
    sentFromIds: ReadonlySet<string>,
  ): string[] => {
    const keep: string[] = [];
    const seen = new Set<string>();
    for (const item of state.items) {
      if (item.tabId !== tabId || item.kind !== 'dom_move' || item.status !== 'draft') {
        continue;
      }
      if (sentFromIds.has(item.changeId) || seen.has(item.changeId)) {
        continue;
      }
      seen.add(item.changeId);
      keep.push(item.changeId);
    }
    return keep.slice(0, MAX_DOM_MOVE_HISTORY);
  };

  const sendRekeys = (state: EditState, pairs: readonly SendPair[]): void => {
    const domMoveClearedTabs = new Set<number>();
    const sentFromIds = new Set(pairs.map((pair) => pair.fromId));
    for (const pair of pairs) {
      const item = state.items.find((entry) => entry.changeId === pair.fromId);
      if (item === undefined) {
        continue;
      }
      if (item.kind === 'dom_move') {
        if (!domMoveClearedTabs.has(item.tabId)) {
          domMoveClearedTabs.add(item.tabId);
          const keepMoveIds = collectKeepMoveIds(state, item.tabId, sentFromIds);
          deps.sendFeature(FEATURE_MESSAGE_TYPES.DOM_MOVE_CLEAR_HISTORY, {
            tabId: item.tabId,
            ...(keepMoveIds.length > 0 ? { keepMoveIds } : {}),
          });
        }
        continue;
      }
      deps.sendFeature(FEATURE_MESSAGE_TYPES.PREVIEW_REKEY, {
        tabId: item.tabId,
        fromId: pair.fromId,
        toId: pair.toId,
      });
    }
  };

  return {
    handle(action, next) {
      const state = deps.getState();
      switch (action.type) {
        case 'draft/add':
          sendPreviewSet(action.item);
          return;

        case 'draft/update':
        case 'item/update': {
          const updated = (next ?? editReducer(state, action)).items.find(
            (entry) => entry.changeId === action.changeId,
          );
          if (updated !== undefined) {
            sendPreviewSet(updated);
          }
          return;
        }

        case 'item/updateMeta':
          // PREVIEW_SET_RESULT 등 결과 수신 메타 갱신 — PREVIEW_SET 재전송 루프를 막는다.
          return;

        case 'tab/removed': {
          const changeIds = selectDraftsOfTab(state, action.tabId).map((item) => item.changeId);
          if (changeIds.length > 0) {
            deps.sendFeature(FEATURE_MESSAGE_TYPES.PREVIEW_RESET_TAB, {
              tabId: action.tabId,
              changeIds,
            });
          }
          return;
        }

        case 'item/togglePreview': {
          const item = state.items.find((entry) => entry.changeId === action.changeId);
          if (item === undefined || item.kind === 'dom_move') {
            return;
          }
          deps.sendFeature(FEATURE_MESSAGE_TYPES.PREVIEW_TOGGLE_ITEM, {
            tabId: item.tabId,
            changeId: action.changeId,
            enabled: action.enabled,
          });
          return;
        }

        case 'item/remove': {
          const item = state.items.find((entry) => entry.changeId === action.changeId);
          if (item === undefined) {
            return;
          }
          if (item.kind === 'dom_move') {
            if (item.status === 'draft') {
              deps.sendFeature(FEATURE_MESSAGE_TYPES.DOM_MOVE_REVERT_ITEM, {
                tabId: item.tabId,
                moveId: item.changeId,
              });
            }
            return;
          }
          removePreview(item);
          return;
        }

        case 'draft/resetTab': {
          const changeIds = selectDraftsOfTab(state, action.tabId).map((item) => item.changeId);
          if (changeIds.length > 0) {
            deps.sendFeature(FEATURE_MESSAGE_TYPES.PREVIEW_RESET_TAB, {
              tabId: action.tabId,
              changeIds,
            });
          }
          // FR-09.1 — 탭의 DOM 이동을 LIFO 로 원복한 뒤 content 측 히스토리를 비운다.
          // 화면에 적용된(숨김 아님) 이동이 기록에 없으면 content 가 새로고침 안내 경고를 보낸다.
          if (hasDomMoveHistory(state, action.tabId)) {
            const expectedMoveIds = selectDraftsOfTab(state, action.tabId)
              .filter((item) => item.kind === 'dom_move')
              .map((item) => item.changeId);
            deps.sendFeature(FEATURE_MESSAGE_TYPES.DOM_MOVE_CLEAR_HISTORY, {
              tabId: action.tabId,
              revert: true,
              expectedMoveIds,
            });
          }
          return;
        }

        case 'send/success':
          sendRekeys(state, action.pairs);
          return;

        case 'tab/activated':
          // FR-09.3 — 다른 탭으로 전환하면 이전 탭의 이동 모드를 실제로 종료해 표시와 일치시킨다.
          if (state.moveMode && state.activeTabId !== null && state.activeTabId !== action.tabId) {
            deps.sendFeature(FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_SET, {
              tabId: state.activeTabId,
              enabled: false,
            });
          }
          return;

        case 'ws/event': {
          const event = action.event;
          if (event.type === 'change:applied') {
            for (const id of event.payload.ids) {
              for (const item of findMatching(state, id, event.payload.tabId)) {
                removePreview(item);
              }
            }
          } else if (event.type === 'change:skipped') {
            for (const skipped of event.payload.items) {
              for (const item of findMatching(state, skipped.id, skipped.tabId)) {
                removePreview(item);
              }
            }
          }
          return;
        }

        case 'sync/resolved': {
          const resolved = action.resolved;
          for (const id of [...resolved.appliedIds, ...resolved.skipped.map((entry) => entry.id)]) {
            const item = findById(state, id);
            if (item !== undefined) {
              removePreview(item);
            }
          }
          for (const id of resolved.unknownIds) {
            const item = findById(state, id);
            if (item !== undefined) {
              deps.sendFeature(FEATURE_MESSAGE_TYPES.PREVIEW_TOGGLE_ITEM, {
                tabId: item.tabId,
                changeId: item.changeId,
                enabled: false,
              });
            }
          }
          return;
        }

        default:
          return;
      }
    },

    async sendPending(tabId, targetIds) {
      const current = deps.getState();
      // FR-1 — 전송 in-flight 중 재진입 차단(boolean 잠금 조기 해제 방지).
      if (selectMoveEditLocked(current)) {
        return { kind: 'ok', pairs: [] };
      }
      const sendable = selectSendable(current, tabId);
      const targetSet = targetIds === undefined ? null : new Set(targetIds);
      const items =
        targetSet === null ? sendable : sendable.filter((item) => targetSet.has(item.changeId));
      // FR-09.2 — 전송 in-flight 동안 dom_move Undo·Redo·개별 삭제·Reset 을 잠근다.
      deps.dispatch({ type: 'send/start' });
      try {
        const result = await sendDrafts(deps.batch, items);
        if (result.kind === 'ok' || result.kind === 'partial') {
          if (result.pairs.length > 0) {
            // 재키잉 알림은 send/success 부수효과 한 경로에서만 보낸다(중복 전송 금지).
            deps.dispatch({ type: 'send/success', pairs: result.pairs });
          }
        }
        return result;
      } finally {
        deps.dispatch({ type: 'send/end' });
      }
    },

    async undo(item) {
      if (item.kind === 'dom_move' && selectMoveEditLocked(deps.getState())) {
        return;
      }
      const result = await undoItem(deps.batch, item);
      switch (result.kind) {
        case 'local':
        case 'deleted':
          // item/remove 부수효과가 프리뷰 제거를 단일 경로로 수행한다(중복 전송 금지).
          deps.dispatch({ type: 'item/remove', changeId: item.changeId });
          return;
        case 'claimed':
          // DELETE 409 — 서버가 이미 선점했다. 이후 change:claimed 도착은 멱등 처리된다.
          deps.dispatch({ type: 'item/claimed', changeId: item.changeId });
          return;
        default:
          // E-21: 401/네트워크 실패는 draft/pending 과 프리뷰를 유지한다.
          return;
      }
    },

    async forceReleaseClaimed(item) {
      if (item.serverId === undefined) {
        return;
      }
      const result = await forceRelease(deps.batch, [item.serverId]);
      if (result.kind === 'ok') {
        deps.dispatch({ type: 'item/forceReleaseOpen', changeId: item.changeId, open: false });
      }
    },
  };
};
