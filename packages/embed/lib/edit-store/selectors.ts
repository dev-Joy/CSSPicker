import type { PseudoState } from '@csspicker/shared';
import { buildDraft } from '../diff/draft';
import { draftInputOf, type EditItem, type EditState, type MoveCounts } from './types';

// FR-05·FR-08·§6.6 — 큐 목록·전송 가능성·영향 배지 선택자(순수 함수).

/** 서버 id 가 있으면 그것을, 없으면 로컬 changeId 를 항목 식별자로 쓴다. */
export const idOf = (item: EditItem): string => item.serverId ?? item.changeId;

/** 식별자 일치 + (tabId 지정 시) 같은 탭 항목인지 판정한다. */
export const matches = (item: EditItem, id: string, tabId: number | undefined): boolean =>
  idOf(item) === id && (tabId === undefined || item.tabId === tabId);

export type Placed = Pick<EditItem, 'reactTarget' | 'documentTarget' | 'pickedPlace'>;

/** 고른 순간의 소스 위치와 선택자로 만든 요소 식별자. */
export const placeOf = ({ reactTarget, documentTarget, pickedPlace }: Placed): string =>
  pickedPlace ??
  JSON.stringify([reactTarget.location, reactTarget.slotSelector, documentTarget?.selector]);

/** effects 가 미리보기를 지우는 때와 같다. 서버가 모르는 항목은 꺼진 채로 남는다. */
export const isPreviewGone = ({ status, unknownAfterSync, previewEnabled }: EditItem): boolean =>
  status === 'applied' ||
  status === 'skipped' ||
  (unknownAfterSync === true && previewEnabled === false);

export const selectVisibleItems = (state: EditState): EditItem[] => {
  const activeItems = state.items.filter((item) => item.hiddenByUndo !== true);
  if (state.showAllTabs || state.activeTabId === null) {
    return activeItems;
  }
  return activeItems.filter((item) => item.tabId === state.activeTabId);
};

export const selectDraftsOfTab = (state: EditState, tabId: number): EditItem[] =>
  state.items.filter(
    (item) => item.tabId === tabId && item.status === 'draft' && item.hiddenByUndo !== true,
  );

export const UNCONFIRMED_TEXT_BLOCK_REASON = '글자 변경은 확정해야 전달됩니다';
export const DOM_MOVE_SELECTION_ORDER_BLOCK_REASON =
  '같은 위치의 앞선 순서 변경을 먼저 선택해야 합니다';
export const DOM_MOVE_SINGLE_ORDER_BLOCK_REASON =
  '같은 위치의 앞선 순서 변경을 먼저 전송해야 합니다';

/** 메모 단독(changes·rawCss·styleRequest 모두 없음)·rawCss 거부·미확정 글자 구절·instanceCount >= 2 미확인 항목은 전송 불가(E-09·E-08·FR-05·FR-25). */
export const selectSendBlockReason = (item: EditItem): string | null => {
  if (item.status !== 'draft') {
    return '초안 상태에서만 전송할 수 있습니다';
  }
  if (item.hiddenByUndo === true) {
    return '되돌린 항목입니다';
  }
  if (item.textPhrase !== undefined && item.textPhrase.trim().length > 0) {
    return UNCONFIRMED_TEXT_BLOCK_REASON;
  }
  // E-08·E-09 — 전송 refine 선검증은 buildDraft 한 곳에서 수행한다(메모 단독·규칙 탈출·선언 0건·스타일 요청 길이).
  // styleRequest 단독 항목은 전송 가능(INT-20261206-005538).
  const built = buildDraft(draftInputOf(item));
  if (!built.ok) {
    return built.issues[0] ?? '전송할 수 없는 초안입니다';
  }
  if (
    item.kind !== 'dom_move' &&
    item.instanceCount !== null &&
    item.instanceCount >= 2 &&
    !item.instanceConfirmed
  ) {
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

/**
 * INT-20261231-135323 D-08 — 같은 부모(domMove.parentSelector)의 선행 dom_move 순서 의존성 차단.
 * - mode === 'single': 앞선 dom_move 초안이 하나라도 남아 있으면 단건 전송 차단.
 * - mode === 'selection': 앞선 dom_move 초안이 전송 불가이거나 미선택이면 선택 차단.
 */
export const selectDomMoveOrderBlockReason = (
  state: EditState,
  item: EditItem,
  mode: 'selection' | 'single',
): string | null => {
  if (
    item.status !== 'draft' ||
    item.hiddenByUndo === true ||
    item.kind !== 'dom_move' ||
    item.domMove === undefined
  ) {
    return null;
  }
  const parentSelector = item.domMove.parentSelector;
  const drafts = selectDraftsOfTab(state, item.tabId);
  for (const entry of drafts) {
    if (entry.changeId === item.changeId) {
      break;
    }
    if (entry.kind !== 'dom_move' || entry.domMove?.parentSelector !== parentSelector) {
      continue;
    }
    if (mode === 'single') {
      return DOM_MOVE_SINGLE_ORDER_BLOCK_REASON;
    }
    if (
      selectSendBlockReason(entry) !== null ||
      state.unselectedDraftIds.includes(entry.changeId)
    ) {
      return DOM_MOVE_SELECTION_ORDER_BLOCK_REASON;
    }
  }
  return null;
};

export const selectDraftCheckBlockReason = (state: EditState, item: EditItem): string | null =>
  selectSendBlockReason(item) ?? selectDomMoveOrderBlockReason(state, item, 'selection');

export const selectSingleSendBlockReason = (state: EditState, item: EditItem): string | null =>
  selectSendBlockReason(item) ?? selectDomMoveOrderBlockReason(state, item, 'single');

export const isDraftSelected = (state: EditState, item: EditItem): boolean =>
  selectDraftCheckBlockReason(state, item) === null &&
  !state.unselectedDraftIds.includes(item.changeId);

export const selectSelectedSendable = (state: EditState, tabId?: number): EditItem[] =>
  selectSendable(state, tabId).filter((item) => isDraftSelected(state, item));

export type DraftSelectionSummary = {
  readonly totalSendable: number;
  readonly selectedCount: number;
  readonly allSelected: boolean;
  readonly partiallySelected: boolean;
};

export const selectDraftSelectionSummary = (
  state: EditState,
  tabId?: number,
): DraftSelectionSummary => {
  const sendable = selectSendable(state, tabId);
  const selectedCount = sendable.filter((item) => isDraftSelected(state, item)).length;
  return {
    totalSendable: sendable.length,
    selectedCount,
    allSelected: sendable.length > 0 && selectedCount === sendable.length,
    partiallySelected: selectedCount > 0 && selectedCount < sendable.length,
  };
};

/** 기준 draft 와 같은 탭의 파생 초안(글자·상태별)을 원래 큐 순서대로 반환한다(D-07). */
export const selectItemWithDerivedDrafts = (state: EditState, changeId: string): EditItem[] => {
  const base = state.items.find(
    (item) => item.changeId === changeId && item.status === 'draft' && item.hiddenByUndo !== true,
  );
  if (base === undefined) {
    return [];
  }
  return selectDraftsOfTab(state, base.tabId).filter(
    (entry) => entry.changeId === changeId || entry.derivedFrom?.changeId === changeId,
  );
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

const ZERO_MOVE_COUNTS: MoveCounts = { undoCount: 0, redoCount: 0 };

/** FR-09.3 — 탭별 이동 히스토리 카운트(기본: 활성 탭, 기록 없으면 0). */
export const selectMoveHistory = (
  state: EditState,
  tabId: number | null = state.activeTabId,
): MoveCounts => (tabId === null ? undefined : state.moveHistoryByTab[tabId]) ?? ZERO_MOVE_COUNTS;

/** FR-09.2 — 전송 중에는 dom_move Undo·Redo·개별 삭제·Reset 을 잠근다. */
export const selectMoveEditLocked = (state: EditState): boolean => state.sending;

/**
 * Reset 대상 탭에 content 측 DOM 이동 히스토리가 남아 있을 수 있는지 판정한다.
 * Undo 로 숨겨진 dom_move draft 도 Redo 대상이므로 포함하고, 탭별 카운트도 함께 본다.
 */
export const hasDomMoveHistory = (state: EditState, tabId: number): boolean => {
  const counts = selectMoveHistory(state, tabId);
  return (
    state.items.some(
      (item) => item.tabId === tabId && item.status === 'draft' && item.kind === 'dom_move',
    ) ||
    counts.undoCount > 0 ||
    counts.redoCount > 0
  );
};

export const selectPseudoState = (item: EditItem): PseudoState =>
  item.styleContext.pseudoState ?? 'default';
