import type { EditAction, EditItem, EditState, SendPair } from './types';
import { forceRelease, sendDrafts, undoItem, type BatchDeps, type SendDraftsResult } from './batch';
import { selectDraftsOfTab, selectPseudoState, selectSendable } from './selectors';
import { editReducer } from './reducer';
import { buildPreviewRule } from '../preview/rule';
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
  /** 리듀서 dispatch 전에 호출한다(제거·재키잉 대상은 이전 상태 기준). */
  handle(action: EditAction): void;
  sendPending(tabId?: number): Promise<SendDraftsResult>;
  undo(item: EditItem): Promise<void>;
  forceReleaseClaimed(item: EditItem): Promise<void>;
};

const idOf = (item: EditItem): string => item.serverId ?? item.changeId;

const matches = (item: EditItem, id: string, tabId: number | undefined): boolean =>
  idOf(item) === id && (tabId === undefined || item.tabId === tabId);

export const createEditEffects = (deps: EditEffectsDeps): EditEffects => {
  const removePreview = (changeId: string, tabId: number): void => {
    deps.sendFeature(FEATURE_MESSAGE_TYPES.PREVIEW_REMOVE_ITEM, { tabId, changeId });
  };

  const sendPreviewSet = (item: EditItem): void => {
    // FR-04·E-08 — 규칙 탈출 구문이 있는 rawCss 는 프리뷰에 반영하지 않는다.
    // 이전 프리뷰가 남아 조작된 규칙을 유지하지 않도록 제거 후 PREVIEW_SET 을 보내지 않는다.
    if (item.rawCss !== undefined && !validateRawCss(item.rawCss).ok) {
      removePreview(item.changeId, item.tabId);
      return;
    }
    // F2 — changes[].after 도 미종결 주석/따옴표·탈출 구문이면 프리뷰에 싣지 않는다.
    for (const change of item.changes) {
      if (!validateRawCss(`${change.property}: ${change.after}`).ok) {
        removePreview(item.changeId, item.tabId);
        return;
      }
    }
    const cssRule = buildPreviewRule({
      changeId: item.changeId,
      changes: item.changes,
      ...(item.rawCss === undefined ? {} : { rawCss: item.rawCss }),
      pseudoState: selectPseudoState(item),
    });
    if (cssRule.length === 0) {
      // changes·rawCss 파싱 선언이 0건이면 PREVIEW_SET 을 보내지 않는다(메모 단독·스타일 요청 단독(프리뷰 없음, D-02)·빈 편집).
      removePreview(item.changeId, item.tabId);
      return;
    }
    deps.sendFeature(FEATURE_MESSAGE_TYPES.PREVIEW_SET, {
      tabId: item.tabId,
      changeId: item.changeId,
      cssRule,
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

  const sendRekeys = (state: EditState, pairs: readonly SendPair[]): void => {
    for (const pair of pairs) {
      const item = state.items.find((entry) => entry.changeId === pair.fromId);
      if (item === undefined) {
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
    handle(action) {
      const state = deps.getState();
      switch (action.type) {
        case 'draft/add':
          sendPreviewSet(action.item);
          return;

        case 'draft/update':
        case 'item/update': {
          const next = editReducer(state, action).items.find(
            (entry) => entry.changeId === action.changeId,
          );
          if (next !== undefined) {
            sendPreviewSet(next);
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
          if (item === undefined) {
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
          if (item !== undefined) {
            removePreview(item.changeId, item.tabId);
          }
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
          return;
        }

        case 'send/success':
          sendRekeys(state, action.pairs);
          return;

        case 'ws/event': {
          const event = action.event;
          if (event.type === 'change:applied') {
            for (const id of event.payload.ids) {
              for (const item of findMatching(state, id, event.payload.tabId)) {
                removePreview(item.changeId, item.tabId);
              }
            }
          } else if (event.type === 'change:skipped') {
            for (const skipped of event.payload.items) {
              for (const item of findMatching(state, skipped.id, skipped.tabId)) {
                removePreview(item.changeId, item.tabId);
              }
            }
          }
          return;
        }

        case 'sync/resolved': {
          const resolved = action.resolved;
          for (const id of resolved.appliedIds) {
            const item = findById(state, id);
            if (item !== undefined) {
              removePreview(item.changeId, item.tabId);
            }
          }
          for (const skipped of resolved.skipped) {
            const item = findById(state, skipped.id);
            if (item !== undefined) {
              removePreview(item.changeId, item.tabId);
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

    async sendPending(tabId) {
      const items = selectSendable(deps.getState(), tabId);
      const result = await sendDrafts(deps.batch, items);
      if (result.kind === 'ok' || result.kind === 'partial') {
        if (result.pairs.length > 0) {
          // 재키잉 알림은 send/success 부수효과 한 경로에서만 보낸다(중복 전송 금지).
          deps.dispatch({ type: 'send/success', pairs: result.pairs });
        }
      }
      return result;
    },

    async undo(item) {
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
