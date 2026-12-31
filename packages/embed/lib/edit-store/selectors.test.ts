import { describe, expect, it } from 'vitest';
import {
  DOM_MOVE_SELECTION_ORDER_BLOCK_REASON,
  DOM_MOVE_SINGLE_ORDER_BLOCK_REASON,
  UNCONFIRMED_TEXT_BLOCK_REASON,
  canResetTab,
  canUndoItem,
  isDraftSelected,
  selectDomMoveOrderBlockReason,
  selectDraftCheckBlockReason,
  selectDraftSelectionSummary,
  selectDraftsOfTab,
  selectImpact,
  selectItemWithDerivedDrafts,
  selectPseudoState,
  selectSelectedSendable,
  selectSendBlockReason,
  selectSendable,
  selectSingleSendBlockReason,
  selectVisibleItems,
} from './selectors';
import { INITIAL_EDIT_STATE, type EditItem, type EditState } from './types';
import { UUID_A, UUID_B, createEditItem } from '../testing/edit-item';

const UUID_C = '7d4e2f10-3b6c-4a8d-9e1f-2a3b4c5d6e7f';
const UUID_D = '1a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d';

const stateOf = (items: EditItem[], overrides: Partial<EditState> = {}): EditState => ({
  ...INITIAL_EDIT_STATE,
  items,
  activeTabId: 101,
  ...overrides,
});

describe('edit-store selectors (FR-05·FR-08·§6.6)', () => {
  it('filters visible items by active tab or shows all tabs', () => {
    const tab101 = createEditItem({ changeId: 'a', tabId: 101 });
    const tab102 = createEditItem({ changeId: 'b', tabId: 102 });

    expect(selectVisibleItems(stateOf([tab101, tab102]))).toEqual([tab101]);
    expect(selectVisibleItems(stateOf([tab101, tab102], { showAllTabs: true }))).toEqual([
      tab101,
      tab102,
    ]);
    expect(selectVisibleItems(stateOf([tab101], { activeTabId: null }))).toEqual([tab101]);
  });

  it('selects drafts of a tab and reset eligibility', () => {
    const draft = createEditItem({ changeId: 'draft', status: 'draft' });
    const pending = createEditItem({ changeId: 'pending', status: 'pending', serverId: 's1' });
    const state = stateOf([draft, pending]);

    expect(selectDraftsOfTab(state, 101)).toEqual([draft]);
    expect(canResetTab(state, 101)).toBe(true);
    expect(canResetTab(state, 102)).toBe(false);
  });

  it('blocks unsendable drafts (note only, invalid rawCss, unconfirmed instance impact)', () => {
    const ready = createEditItem({ changeId: UUID_A });
    const noteOnly = createEditItem({ changeId: UUID_B, changes: [], note: '메모만' });
    const invalidRaw = createEditItem({
      changeId: UUID_C,
      changes: [],
      rawCss: '.x { color: red; }',
    });
    const unconfirmed = createEditItem({
      changeId: UUID_D,
      instanceCount: 20,
      instanceConfirmed: false,
    });
    const state = stateOf([ready, noteOnly, invalidRaw, unconfirmed]);

    const sendable = selectSendable(state, 101);
    expect(sendable.map((item) => item.changeId)).toEqual([UUID_A]);

    const confirmed = stateOf([ready, { ...unconfirmed, instanceConfirmed: true }]);
    expect(selectSendable(confirmed, 101).map((item) => item.changeId)).toEqual([UUID_A, UUID_D]);
  });

  it('allows styleRequest-only drafts but keeps the unconfirmed-instance block (INT-20261206-005538)', () => {
    const styleOnly = createEditItem({
      changeId: UUID_A,
      changes: [],
      styleRequest: '배경색 토마토로',
    });
    const noteOnly = createEditItem({ changeId: UUID_B, changes: [], note: '메모만' });
    const styleOnlyUnconfirmed = createEditItem({
      changeId: UUID_C,
      changes: [],
      styleRequest: '배경색 토마토로',
      instanceCount: 20,
      instanceConfirmed: false,
    });

    expect(selectSendBlockReason(styleOnly)).toBeNull();
    expect(selectSendBlockReason(styleOnlyUnconfirmed)).toBe(
      '함께 바뀌는 요소 확인 체크가 필요합니다',
    );
    expect(
      selectSendable(stateOf([styleOnly, noteOnly, styleOnlyUnconfirmed]), 101).map(
        (item) => item.changeId,
      ),
    ).toEqual([UUID_A]);
  });

  it('blocks zero-declaration at-rule rawCss but allows real declarations (E-08)', () => {
    const atRuleOnly = createEditItem({
      changeId: UUID_A,
      changes: [],
      rawCss: '@import url("x.css");',
    });
    const declarationOnly = createEditItem({
      changeId: UUID_B,
      changes: [],
      rawCss: 'color: red;',
    });
    const mixed = createEditItem({
      changeId: UUID_C,
      changes: createEditItem().changes,
      rawCss: '@import url("x.css");',
    });

    expect(selectSendBlockReason(atRuleOnly)).toBe(
      "전송할 수 있는 CSS가 없습니다 — '속성: 값;' 형식으로 입력하세요. @로 시작하는 규칙만으로는 전송할 수 없습니다",
    );
    expect(selectSendable(stateOf([atRuleOnly]), 101)).toEqual([]);
    expect(selectSendable(stateOf([declarationOnly]), 101)).toEqual([declarationOnly]);
    expect(selectSendable(stateOf([mixed]), 101)).toEqual([mixed]);
  });

  it('renders instance impact including the truncated suffix', () => {
    expect(selectImpact(createEditItem({ instanceCount: null }))).toBeNull();
    expect(selectImpact(createEditItem({ instanceCount: 1 }))).toBeNull();
    expect(selectImpact(createEditItem({ instanceCount: 20 }))).toBe('함께 바뀌는 요소: 20개');
    expect(selectImpact(createEditItem({ instanceCount: 20, instanceCountTruncated: true }))).toBe(
      '함께 바뀌는 요소: 20개 이상',
    );
  });

  it('locks Undo only for claimed/terminal items', () => {
    expect(canUndoItem(createEditItem({ status: 'draft' }))).toBe(true);
    expect(canUndoItem(createEditItem({ status: 'pending' }))).toBe(true);
    expect(canUndoItem(createEditItem({ status: 'claimed' }))).toBe(false);
    expect(canUndoItem(createEditItem({ status: 'applied' }))).toBe(false);
  });

  it('reads pseudoState with default fallback', () => {
    expect(selectPseudoState(createEditItem())).toBe('default');
    expect(
      selectPseudoState(
        createEditItem({
          styleContext: { ...createEditItem().styleContext, pseudoState: 'hover' },
        }),
      ),
    ).toBe('hover');
  });
});

describe('draft selection & single-send selectors (INT-20261231-135323 AC-1·AC-2·AC-3·AC-6)', () => {
  const domMoveOf = (
    changeId: string,
    parentSelector: string,
    overrides: Partial<EditItem> = {},
  ): EditItem =>
    createEditItem({
      changeId,
      kind: 'dom_move',
      changes: [],
      domMove: {
        kind: 'dom_move',
        action: 'reorder',
        movedElementSource: null,
        referenceElementSource: null,
        newPosition: 'after',
        parentSelector,
        movedSelector: `.item-${changeId}`,
        referenceSelector: '.ref',
        fromIndex: 0,
        toIndex: 1,
      },
      ...overrides,
    });

  it('defaults sendable drafts to selected, summarizes selection, and auto-checks unsendable drafts once valid (AC-1·AC-2·E-3)', () => {
    const readyA = createEditItem({ changeId: UUID_A });
    const readyB = createEditItem({ changeId: UUID_B });
    const unconfirmed = createEditItem({
      changeId: UUID_C,
      instanceCount: 5,
      instanceConfirmed: false,
    });
    const unconfirmedText = createEditItem({
      changeId: UUID_D,
      textPhrase: '확인으로 바꿔줘',
    });

    const allChecked = stateOf([readyA, readyB, unconfirmed, unconfirmedText]);
    expect(isDraftSelected(allChecked, readyA)).toBe(true);
    expect(isDraftSelected(allChecked, unconfirmed)).toBe(false);
    expect(selectDraftCheckBlockReason(allChecked, unconfirmed)).toBe(
      '함께 바뀌는 요소 확인 체크가 필요합니다',
    );
    expect(selectSingleSendBlockReason(allChecked, unconfirmedText)).toBe(
      UNCONFIRMED_TEXT_BLOCK_REASON,
    );
    expect(selectSelectedSendable(allChecked, 101).map((item) => item.changeId)).toEqual([
      UUID_A,
      UUID_B,
    ]);
    expect(selectDraftSelectionSummary(allChecked, 101)).toEqual({
      totalSendable: 2,
      selectedCount: 2,
      allSelected: true,
      partiallySelected: false,
    });

    const partial = stateOf([readyA, readyB, unconfirmed], { unselectedDraftIds: [UUID_B] });
    expect(isDraftSelected(partial, readyB)).toBe(false);
    expect(selectSelectedSendable(partial, 101).map((item) => item.changeId)).toEqual([UUID_A]);
    expect(selectDraftSelectionSummary(partial, 101)).toEqual({
      totalSendable: 2,
      selectedCount: 1,
      allSelected: false,
      partiallySelected: true,
    });

    // E-3: unsendable draft becoming valid auto-checks since it is not in unselectedDraftIds.
    const becameValid = stateOf([readyA, { ...unconfirmed, instanceConfirmed: true }]);
    expect(isDraftSelected(becameValid, becameValid.items[1]!)).toBe(true);
    expect(selectSelectedSendable(becameValid, 101).map((item) => item.changeId)).toEqual([
      UUID_A,
      UUID_C,
    ]);
  });

  it('blocks later dom_move under the same parentSelector while keeping different parents independent (AC-3·D-08)', () => {
    const m1 = domMoveOf(UUID_A, '#list-a');
    const m2 = domMoveOf(UUID_B, '#list-a');
    const otherParent = domMoveOf(UUID_C, '#list-b');

    const allSelected = stateOf([m1, m2, otherParent]);
    expect(selectDomMoveOrderBlockReason(allSelected, m1, 'selection')).toBeNull();
    expect(selectDomMoveOrderBlockReason(allSelected, m2, 'selection')).toBeNull();
    expect(selectDomMoveOrderBlockReason(allSelected, m1, 'single')).toBeNull();
    expect(selectDomMoveOrderBlockReason(allSelected, m2, 'single')).toBe(
      DOM_MOVE_SINGLE_ORDER_BLOCK_REASON,
    );
    expect(selectSingleSendBlockReason(allSelected, m2)).toBe(DOM_MOVE_SINGLE_ORDER_BLOCK_REASON);
    expect(selectSingleSendBlockReason(allSelected, otherParent)).toBeNull();

    const firstUnselected = stateOf([m1, m2, otherParent], { unselectedDraftIds: [UUID_A] });
    expect(selectDraftCheckBlockReason(firstUnselected, m2)).toBe(
      DOM_MOVE_SELECTION_ORDER_BLOCK_REASON,
    );
    expect(isDraftSelected(firstUnselected, m2)).toBe(false);
    expect(isDraftSelected(firstUnselected, otherParent)).toBe(true);
    expect(selectSelectedSendable(firstUnselected, 101).map((item) => item.changeId)).toEqual([
      UUID_C,
    ]);

    const invalidFirst = domMoveOf(UUID_A, '#list-a', { textPhrase: '미확정' });
    const blockedByInvalid = stateOf([invalidFirst, m2, otherParent]);
    expect(selectDraftCheckBlockReason(blockedByInvalid, m2)).toBe(
      DOM_MOVE_SELECTION_ORDER_BLOCK_REASON,
    );
    expect(isDraftSelected(blockedByInvalid, m2)).toBe(false);
    expect(isDraftSelected(blockedByInvalid, otherParent)).toBe(true);
  });

  it('collects base draft and its derived text/state drafts in queue order (AC-6·D-07)', () => {
    const base = createEditItem({ changeId: UUID_A, tabId: 101 });
    const other = createEditItem({ changeId: UUID_B, tabId: 101 });
    const derivedText = createEditItem({
      changeId: UUID_C,
      tabId: 101,
      kind: 'text_change',
      changes: [],
      textChange: { before: '이전', after: '이후', origin: 'unknown' },
      derivedFrom: { changeId: UUID_A, state: 'default' },
    });
    const derivedHover = createEditItem({
      changeId: UUID_D,
      tabId: 101,
      styleContext: { ...createEditItem().styleContext, pseudoState: 'hover' },
      derivedFrom: { changeId: UUID_A, state: 'hover' },
    });
    const hiddenDerived = createEditItem({
      changeId: 'hidden-derived',
      tabId: 101,
      hiddenByUndo: true,
      derivedFrom: { changeId: UUID_A, state: 'default' },
    });

    const state = stateOf([base, other, derivedText, derivedHover, hiddenDerived]);
    expect(selectItemWithDerivedDrafts(state, UUID_A).map((item) => item.changeId)).toEqual([
      UUID_A,
      UUID_C,
      UUID_D,
    ]);
    expect(selectItemWithDerivedDrafts(state, UUID_B).map((item) => item.changeId)).toEqual([
      UUID_B,
    ]);
    expect(selectItemWithDerivedDrafts(state, 'missing')).toEqual([]);
  });
});
