import type { PseudoState } from '@csspicker/shared';
import { validateRawCss } from '../diff/raw-css';
import type { EditItem, EditState } from './types';

// FR-05·FR-08·§6.6 — 큐 목록·전송 가능성·영향 배지 선택자(순수 함수).

export const selectVisibleItems = (state: EditState): EditItem[] => {
  if (state.showAllTabs || state.activeTabId === null) {
    return [...state.items];
  }
  return state.items.filter((item) => item.tabId === state.activeTabId);
};

export const selectDraftsOfTab = (state: EditState, tabId: number): EditItem[] =>
  state.items.filter((item) => item.tabId === tabId && item.status === 'draft');

/** 메모 단독·rawCss 거부·changes 0·instanceCount >= 2 미확인 항목은 전송 불가(E-09·E-08·FR-05). */
export const selectSendBlockReason = (item: EditItem): string | null => {
  if (item.status !== 'draft') {
    return '초안 상태에서만 전송할 수 있습니다';
  }
  const rawCss = item.rawCss?.trim() ?? '';
  if (item.changes.length === 0 && rawCss.length === 0) {
    return '속성 변경 또는 Raw CSS가 1개 이상 필요';
  }
  if (item.rawCss !== undefined) {
    const validation = validateRawCss(item.rawCss);
    if (!validation.ok) {
      return validation.message;
    }
  }
  if (item.instanceCount !== null && item.instanceCount >= 2 && !item.instanceConfirmed) {
    return '영향 인스턴스 확인이 필요합니다';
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

/** `영향 인스턴스: N개` / 상한 초과 시 `N개 이상`. 영향이 1개 이하면 null. */
export const selectImpact = (item: EditItem): string | null => {
  if (item.instanceCount === null || item.instanceCount < 2) {
    return null;
  }
  const suffix = item.instanceCountTruncated === true ? '개 이상' : '개';
  return `영향 인스턴스: ${item.instanceCount}${suffix}`;
};

/** claimed 는 Undo 잠금. draft(로컬 삭제)·pending(DELETE)만 가능. */
export const canUndoItem = (item: EditItem): boolean =>
  item.status === 'draft' || item.status === 'pending';

/** Reset 은 현재 탭 draft 만 정리한다(§6.6). */
export const canResetTab = (state: EditState, tabId: number): boolean =>
  selectDraftsOfTab(state, tabId).length > 0;

export const selectPseudoState = (item: EditItem): PseudoState =>
  item.styleContext.pseudoState ?? 'default';
