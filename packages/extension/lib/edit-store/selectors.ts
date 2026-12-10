import type { PseudoState } from '@csspicker/shared';
import { buildDraft } from '../diff/draft';
import { draftInputOf, type EditItem, type EditState } from './types';

// FR-05·FR-08·§6.6 — 큐 목록·전송 가능성·영향 배지 선택자(순수 함수).

/** 서버 id 가 있으면 그것을, 없으면 로컬 changeId 를 항목 식별자로 쓴다. */
export const idOf = (item: EditItem): string => item.serverId ?? item.changeId;

/** 식별자 일치 + (tabId 지정 시) 같은 탭 항목인지 판정한다. */
export const matches = (item: EditItem, id: string, tabId: number | undefined): boolean =>
  idOf(item) === id && (tabId === undefined || item.tabId === tabId);

export const selectVisibleItems = (state: EditState): EditItem[] => {
  if (state.showAllTabs || state.activeTabId === null) {
    return [...state.items];
  }
  return state.items.filter((item) => item.tabId === state.activeTabId);
};

export const selectDraftsOfTab = (state: EditState, tabId: number): EditItem[] =>
  state.items.filter((item) => item.tabId === tabId && item.status === 'draft');

/** 메모 단독(changes·rawCss·styleRequest 모두 없음)·rawCss 거부·instanceCount >= 2 미확인 항목은 전송 불가(E-09·E-08·FR-05). */
export const selectSendBlockReason = (item: EditItem): string | null => {
  if (item.status !== 'draft') {
    return '초안 상태에서만 전송할 수 있습니다';
  }
  // E-08·E-09 — 전송 refine 선검증은 buildDraft 한 곳에서 수행한다(메모 단독·규칙 탈출·선언 0건·스타일 요청 길이).
  // styleRequest 단독 항목은 전송 가능(INT-20261206-005538).
  const built = buildDraft(draftInputOf(item));
  if (!built.ok) {
    return built.issues[0] ?? '전송할 수 없는 초안입니다';
  }
  if (item.instanceCount !== null && item.instanceCount >= 2 && !item.instanceConfirmed) {
    return '함께 바뀌는 요소 확인 체크가 필요합니다';
  }
  return null;
};

export const selectSendable = (state: EditState, tabId?: number): EditItem[] => {
  const targetTab = tabId ?? state.activeTabId;
  if (targetTab === null) {
    return [];
  }
  return selectDraftsOfTab(state, targetTab).filter((item) => selectSendBlockReason(item) === null);
};

/** `함께 바뀌는 요소: N개` / 상한 초과 시 `N개 이상`. 영향이 1개 이하면 null. */
export const selectImpact = (item: EditItem): string | null => {
  if (item.instanceCount === null || item.instanceCount < 2) {
    return null;
  }
  const suffix = item.instanceCountTruncated === true ? '개 이상' : '개';
  return `함께 바뀌는 요소: ${item.instanceCount}${suffix}`;
};

/** claimed 는 Undo 잠금. draft(로컬 삭제)·pending(DELETE)만 가능. */
export const canUndoItem = (item: EditItem): boolean =>
  item.status === 'draft' || item.status === 'pending';

/** Reset 은 현재 탭 draft 만 정리한다(§6.6). */
export const canResetTab = (state: EditState, tabId: number): boolean =>
  selectDraftsOfTab(state, tabId).length > 0;

export const selectPseudoState = (item: EditItem): PseudoState =>
  item.styleContext.pseudoState ?? 'default';
