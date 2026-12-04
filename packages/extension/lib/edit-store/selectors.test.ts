import { describe, expect, it } from 'vitest';
import {
  canResetTab,
  canUndoItem,
  selectDraftsOfTab,
  selectImpact,
  selectPseudoState,
  selectSendable,
  selectVisibleItems,
} from './selectors';
import { INITIAL_EDIT_STATE, type EditItem, type EditState } from './types';
import { createEditItem } from '../testing/edit-item';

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
    const ready = createEditItem({ changeId: 'ready' });
    const noteOnly = createEditItem({ changeId: 'note', changes: [], note: '메모만' });
    const invalidRaw = createEditItem({
      changeId: 'raw',
      changes: [],
      rawCss: '.x { color: red; }',
    });
    const unconfirmed = createEditItem({
      changeId: 'impact',
      instanceCount: 20,
      instanceConfirmed: false,
    });
    const state = stateOf([ready, noteOnly, invalidRaw, unconfirmed]);

    const sendable = selectSendable(state, 101);
    expect(sendable.map((item) => item.changeId)).toEqual(['ready']);

    const confirmed = stateOf([ready, { ...unconfirmed, instanceConfirmed: true }]);
    expect(selectSendable(confirmed, 101).map((item) => item.changeId)).toEqual([
      'ready',
      'impact',
    ]);
  });

  it('renders instance impact including the truncated suffix', () => {
    expect(selectImpact(createEditItem({ instanceCount: null }))).toBeNull();
    expect(selectImpact(createEditItem({ instanceCount: 1 }))).toBeNull();
    expect(selectImpact(createEditItem({ instanceCount: 20 }))).toBe('영향 인스턴스: 20개');
    expect(selectImpact(createEditItem({ instanceCount: 20, instanceCountTruncated: true }))).toBe(
      '영향 인스턴스: 20개 이상',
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
