import type { DomMoveMutation } from '@csspicker/shared';
import { describe, expect, it, vi } from 'vitest';
import { buildDraft } from '../diff/draft';
import { FEATURE_MESSAGE_TYPES } from '../messages/types';
import { createEditItem, UUID_A } from '../testing/edit-item';
import type { PostOutcome } from './batch';
import { createEditEffects } from './effects';
import { editReducer } from './reducer';
import { domMoveEditItemOf, domMoveShortcutOf } from './dom-move';
import {
  selectDraftsOfTab,
  selectMoveHistory,
  selectSendBlockReason,
  selectVisibleItems,
} from './selectors';
import { draftInputOf, INITIAL_EDIT_STATE, type EditItem, type EditState } from './types';

const sampleMutation: DomMoveMutation = {
  kind: 'dom_move',
  action: 'reorder',
  movedElementSource: { file: '/repo/src/List.tsx', line: 10, column: 4, source: 'debugSource' },
  referenceElementSource: {
    file: '/repo/src/List.tsx',
    line: 12,
    column: 4,
    source: 'debugSource',
  },
  newPosition: 'after',
  parentSelector: 'ul.list',
  movedSelector: 'li.first',
  referenceSelector: 'li.second',
  fromIndex: 0,
  toIndex: 1,
};

const createDomMoveItem = (overrides: Partial<EditItem> = {}): EditItem =>
  createEditItem({
    changeId: UUID_A,
    kind: 'dom_move',
    domMove: sampleMutation,
    changes: [],
    previewEnabled: false,
    instanceCount: 5,
    instanceConfirmed: false,
    ...overrides,
  });

describe('edit-store dom_move integration', () => {
  it('handles domMove/setMode and domMove/historyUpdated (Undo hides, Redo restores)', () => {
    const item = createDomMoveItem();
    let state: EditState = { ...INITIAL_EDIT_STATE, activeTabId: 101, items: [item] };

    state = editReducer(state, { type: 'domMove/setMode', enabled: true });
    expect(state.moveMode).toBe(true);

    state = editReducer(state, {
      type: 'domMove/historyUpdated',
      tabId: 101,
      undoCount: 0,
      redoCount: 1,
      revertedMoveId: UUID_A,
    });
    expect(selectMoveHistory(state)).toEqual({ undoCount: 0, redoCount: 1 });
    expect(selectVisibleItems(state)).toHaveLength(0);
    expect(selectDraftsOfTab(state, 101)).toHaveLength(0);

    state = editReducer(state, {
      type: 'domMove/historyUpdated',
      tabId: 101,
      undoCount: 1,
      redoCount: 0,
      reappliedMoveId: UUID_A,
    });
    expect(selectMoveHistory(state)).toEqual({ undoCount: 1, redoCount: 0 });
    expect(selectVisibleItems(state)).toHaveLength(1);
    expect(selectDraftsOfTab(state, 101)).toHaveLength(1);
  });

  it('prunes hidden dom_move drafts when redoCount reaches 0, keeping visible and style drafts (AC-01)', () => {
    const visible = createDomMoveItem();
    const hidden = createDomMoveItem({ changeId: 'hidden-move', hiddenByUndo: true });
    const style = createEditItem({ changeId: 'style-1' });
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [visible, hidden, style],
      moveHistoryByTab: { 101: { undoCount: 0, redoCount: 1 } },
    };

    const next = editReducer(state, {
      type: 'domMove/historyUpdated',
      tabId: 101,
      undoCount: 1,
      redoCount: 0,
    });

    expect(next.items).toHaveLength(2);
    expect(next.items).toContain(visible);
    expect(next.items).toContain(style);
    expect(next.items.some((item) => item.changeId === 'hidden-move')).toBe(false);
    expect(next.moveHistoryByTab[101]).toEqual({ undoCount: 1, redoCount: 0 });
  });

  it('keeps hidden dom_move drafts while redoCount is positive (AC-02)', () => {
    const hidden = createDomMoveItem({ changeId: 'hidden-move', hiddenByUndo: true });
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [hidden],
      moveHistoryByTab: { 101: { undoCount: 0, redoCount: 1 } },
    };

    const next = editReducer(state, {
      type: 'domMove/historyUpdated',
      tabId: 101,
      undoCount: 1,
      redoCount: 1,
    });

    expect(next.items).toHaveLength(1);
    expect(next.items[0]).toBe(hidden);
    expect(selectVisibleItems(next)).toHaveLength(0);
  });

  it('prunes only the target tab hidden drafts and leaves other tab history intact (AC-02/FR-03)', () => {
    const hidden101 = createDomMoveItem({ changeId: 'hidden-101', hiddenByUndo: true });
    const hidden202 = createDomMoveItem({
      changeId: 'hidden-202',
      tabId: 202,
      hiddenByUndo: true,
    });
    const counts101 = { undoCount: 0, redoCount: 1 };
    const counts202 = { undoCount: 1, redoCount: 0 };
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [hidden101, hidden202],
      moveHistoryByTab: { 101: counts101, 202: counts202 },
    };

    const next = editReducer(state, {
      type: 'domMove/historyUpdated',
      tabId: 101,
      undoCount: 1,
      redoCount: 0,
    });

    expect(next.items).toHaveLength(1);
    expect(next.items[0]).toBe(hidden202);
    expect(next.moveHistoryByTab[202]).toBe(counts202);
    expect(next.moveHistoryByTab[101]).toEqual({ undoCount: 1, redoCount: 0 });
  });

  it('returns the same state reference when there is nothing to prune (NFR-02/E-01)', () => {
    const visible = createDomMoveItem();
    const counts = { undoCount: 1, redoCount: 0 };
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [visible],
      moveHistoryByTab: { 101: counts },
    };

    const next = editReducer(state, {
      type: 'domMove/historyUpdated',
      tabId: 101,
      undoCount: 1,
      redoCount: 0,
    });

    expect(next).toBe(state);
  });

  it('prunes hidden dom_move drafts while sending without clearing the sending flag (E-04)', () => {
    const hidden = createDomMoveItem({ changeId: 'hidden-move', hiddenByUndo: true });
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [hidden],
      sending: true,
      moveHistoryByTab: { 101: { undoCount: 0, redoCount: 1 } },
    };

    const next = editReducer(state, {
      type: 'domMove/historyUpdated',
      tabId: 101,
      undoCount: 1,
      redoCount: 0,
    });

    expect(next.items).toHaveLength(0);
    expect(next.sending).toBe(true);
  });

  it('assembles valid dom_move draft input and exempts dom_move from instanceCount block', () => {
    const item = createDomMoveItem();
    const input = draftInputOf(item);
    expect(input.kind).toBe('dom_move');
    expect(buildDraft(input).ok).toBe(true);
    expect(selectSendBlockReason(item)).toBeNull();
  });

  it('skips CSS preview, reverts on draft remove, and clears history on send/success', () => {
    const item = createDomMoveItem();
    let state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [item],
      moveHistoryByTab: { 101: { undoCount: 1, redoCount: 0 } },
    };
    const sent: Array<{ type: string; payload: unknown }> = [];
    const effects = createEditEffects({
      getState: () => state,
      dispatch: (action) => {
        state = editReducer(state, action);
      },
      sendFeature: (type, payload) => sent.push({ type, payload }),
      batch: {
        postChanges: vi.fn(),
        deleteChange: vi.fn(),
        releaseChanges: vi.fn(),
      },
    });

    effects.handle({ type: 'draft/add', item });
    expect(sent.filter((msg) => msg.type === FEATURE_MESSAGE_TYPES.PREVIEW_SET)).toHaveLength(0);

    effects.handle({ type: 'item/remove', changeId: item.changeId });
    expect(sent).toContainEqual({
      type: FEATURE_MESSAGE_TYPES.DOM_MOVE_REVERT_ITEM,
      payload: { tabId: 101, moveId: item.changeId },
    });

    effects.handle({
      type: 'send/success',
      pairs: [{ fromId: item.changeId, toId: 'srv-1', serverId: 'srv-1' }],
    });
    expect(sent).toContainEqual({
      type: FEATURE_MESSAGE_TYPES.DOM_MOVE_CLEAR_HISTORY,
      payload: { tabId: 101 },
    });
  });

  it('reverts content dom-moves (LIFO) and zeroes counts on Reset (FR-09.1)', () => {
    const item = createDomMoveItem();
    const hidden = createDomMoveItem({ changeId: 'hidden-move', hiddenByUndo: true });
    let state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [item, hidden],
      moveHistoryByTab: { 101: { undoCount: 1, redoCount: 1 } },
    };
    const sent: Array<{ type: string; payload: unknown }> = [];
    const effects = createEditEffects({
      getState: () => state,
      dispatch: (action) => {
        state = editReducer(state, action);
      },
      sendFeature: (type, payload) => sent.push({ type, payload }),
      batch: {
        postChanges: vi.fn(),
        deleteChange: vi.fn(),
        releaseChanges: vi.fn(),
      },
    });

    effects.handle({ type: 'draft/resetTab', tabId: 101 });
    state = editReducer(state, { type: 'draft/resetTab', tabId: 101 });

    // 화면에 적용된(숨김 아님) 이동만 원복 기대 목록에 싣는다.
    expect(sent).toContainEqual({
      type: FEATURE_MESSAGE_TYPES.DOM_MOVE_CLEAR_HISTORY,
      payload: { tabId: 101, revert: true, expectedMoveIds: [item.changeId] },
    });
    expect(state.items).toHaveLength(0);
    expect(selectMoveHistory(state, 101)).toEqual({ undoCount: 0, redoCount: 0 });
  });

  it('does not clear dom-move history on style-only Reset', () => {
    const styleItem = createEditItem({ changeId: 'style-only' });
    const initial: EditState = { ...INITIAL_EDIT_STATE, activeTabId: 101, items: [styleItem] };
    const sent: Array<{ type: string; payload: unknown }> = [];
    const effects = createEditEffects({
      getState: () => initial,
      dispatch: vi.fn(),
      sendFeature: (type, payload) => sent.push({ type, payload }),
      batch: {
        postChanges: vi.fn(),
        deleteChange: vi.fn(),
        releaseChanges: vi.fn(),
      },
    });

    effects.handle({ type: 'draft/resetTab', tabId: 101 });
    const next = editReducer(initial, { type: 'draft/resetTab', tabId: 101 });

    expect(sent.map((msg) => msg.type)).toEqual([FEATURE_MESSAGE_TYPES.PREVIEW_RESET_TAB]);
    expect(next.moveHistoryByTab).toBe(initial.moveHistoryByTab);
  });
});

describe('domMoveEditItemOf', () => {
  const mutation: DomMoveMutation = {
    kind: 'dom_move',
    action: 'reorder',
    movedElementSource: null,
    referenceElementSource: null,
    newPosition: 'after',
    parentSelector: '#list',
    movedSelector: '#list > li:nth-of-type(2)',
    referenceSelector: '#list > li:nth-of-type(1)',
    fromIndex: 0,
    toIndex: 1,
  };

  it('uses the unresolved location and keeps the selector out of location.file for non-React moves', () => {
    const item = domMoveEditItemOf('m1', mutation, 7, 0, 'http://localhost:5173/');

    expect(item.reactTarget.location).toEqual({
      file: '',
      line: 1,
      column: 1,
      source: 'unresolved',
    });
    expect(item.reactTarget.slotSelector).toBe(mutation.movedSelector);
    expect(item.domMove).toBe(mutation);
    expect(item.hiddenByUndo).toBe(false);
  });

  it('records a pre-commit undone move as a hidden item (FR-09.4)', () => {
    const item = domMoveEditItemOf('m1', mutation, 7, 0, 'http://localhost:5173/', true);
    const state: EditState = { ...INITIAL_EDIT_STATE, activeTabId: 7, items: [item] };

    expect(item.hiddenByUndo).toBe(true);
    expect(selectVisibleItems(state)).toHaveLength(0);
    expect(selectDraftsOfTab(state, 7)).toHaveLength(0);
  });
});

describe('domMoveShortcutOf', () => {
  const key = (overrides: Partial<Parameters<typeof domMoveShortcutOf>[0]> = {}) => ({
    key: 'z',
    metaKey: true,
    ctrlKey: false,
    shiftKey: false,
    ...overrides,
  });
  const withCounts: EditState = {
    ...INITIAL_EDIT_STATE,
    activeTabId: 101,
    moveHistoryByTab: { 101: { undoCount: 1, redoCount: 1 } },
  };

  it('maps Cmd/Ctrl+Z to undo and Shift+Cmd+Z / Ctrl+Y to redo', () => {
    expect(domMoveShortcutOf(key(), withCounts)).toBe('undo');
    expect(domMoveShortcutOf(key({ shiftKey: true }), withCounts)).toBe('redo');
    expect(domMoveShortcutOf(key({ key: 'y', metaKey: false, ctrlKey: true }), withCounts)).toBe(
      'redo',
    );
  });

  it('returns null without counts or while sending (FR-09.2)', () => {
    expect(domMoveShortcutOf(key(), { ...withCounts, moveHistoryByTab: {} })).toBeNull();
    expect(domMoveShortcutOf(key(), { ...withCounts, sending: true })).toBeNull();
    expect(domMoveShortcutOf(key({ shiftKey: true }), { ...withCounts, sending: true })).toBeNull();
  });

  it('uses only the active tab counts (FR-09.3)', () => {
    const otherTab: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 202,
      moveHistoryByTab: { 101: { undoCount: 1, redoCount: 0 } },
    };
    expect(domMoveShortcutOf(key(), otherTab)).toBeNull();
  });
});

describe('dom_move interaction boundaries (FR-09)', () => {
  const noopBatch = () => ({
    postChanges: vi.fn(),
    deleteChange: vi.fn(),
    releaseChanges: vi.fn(),
  });

  it('keeps move counts per tab and turns move mode off on tab switch (FR-09.3)', () => {
    let state: EditState = { ...INITIAL_EDIT_STATE, activeTabId: 101, moveMode: true };
    const sent: Array<{ type: string; payload: unknown }> = [];
    const effects = createEditEffects({
      getState: () => state,
      dispatch: vi.fn(),
      sendFeature: (type, payload) => sent.push({ type, payload }),
      batch: noopBatch(),
    });

    state = editReducer(state, {
      type: 'domMove/historyUpdated',
      tabId: 101,
      undoCount: 2,
      redoCount: 0,
    });
    state = editReducer(state, {
      type: 'domMove/historyUpdated',
      tabId: 202,
      undoCount: 0,
      redoCount: 3,
    });
    expect(selectMoveHistory(state)).toEqual({ undoCount: 2, redoCount: 0 });

    const action = { type: 'tab/activated', tabId: 202 } as const;
    effects.handle(action);
    state = editReducer(state, action);

    expect(sent).toContainEqual({
      type: FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_SET,
      payload: { tabId: 101, enabled: false },
    });
    expect(state.moveMode).toBe(false);
    expect(selectMoveHistory(state)).toEqual({ undoCount: 0, redoCount: 3 });
    expect(selectMoveHistory(state, 101)).toEqual({ undoCount: 2, redoCount: 0 });
  });

  it('does not send DOM_MOVE_MODE_SET when move mode is off or the tab is unchanged', () => {
    const state: EditState = { ...INITIAL_EDIT_STATE, activeTabId: 101, moveMode: true };
    const sent: Array<{ type: string; payload: unknown }> = [];
    const effects = createEditEffects({
      getState: () => state,
      dispatch: vi.fn(),
      sendFeature: (type, payload) => sent.push({ type, payload }),
      batch: noopBatch(),
    });
    effects.handle({ type: 'tab/activated', tabId: 101 });
    expect(sent).toHaveLength(0);
    expect(editReducer(state, { type: 'tab/activated', tabId: 101 })).toBe(state);
  });

  it('deletes tab counts on tab/removed and tab/navigated', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      moveHistoryByTab: {
        101: { undoCount: 1, redoCount: 0 },
        202: { undoCount: 2, redoCount: 0 },
      },
    };
    const removed = editReducer(state, { type: 'tab/removed', tabId: 202 });
    expect(removed.moveHistoryByTab).toEqual({ 101: { undoCount: 1, redoCount: 0 } });
    const navigated = editReducer(state, { type: 'tab/navigated', tabId: 101 });
    expect(navigated.moveHistoryByTab).toEqual({ 202: { undoCount: 2, redoCount: 0 } });
  });

  it('keeps move counts on send/success without overwriting content history (AC-5)', () => {
    const item = createDomMoveItem();
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [item],
      moveHistoryByTab: {
        101: { undoCount: 1, redoCount: 0 },
        202: { undoCount: 2, redoCount: 1 },
      },
    };
    const next = editReducer(state, {
      type: 'send/success',
      pairs: [{ fromId: item.changeId, toId: 'srv-1', serverId: 'srv-1' }],
    });
    expect(selectMoveHistory(next, 101)).toEqual({ undoCount: 1, redoCount: 0 });
    expect(selectMoveHistory(next, 202)).toEqual({ undoCount: 2, redoCount: 1 });

    const updated = editReducer(state, {
      type: 'domMove/historyUpdated',
      tabId: 101,
      undoCount: 1,
      redoCount: 0,
    });
    const afterNested = editReducer(updated, {
      type: 'send/success',
      pairs: [{ fromId: item.changeId, toId: 'srv-1', serverId: 'srv-1' }],
    });
    expect(selectMoveHistory(afterNested, 101)).toEqual({ undoCount: 1, redoCount: 0 });
  });

  it('wraps sendPending with send/start and send/end, also on failure (FR-09.2)', async () => {
    const item = createDomMoveItem();
    let state: EditState = { ...INITIAL_EDIT_STATE, activeTabId: 101, items: [item] };
    const observed: boolean[] = [];
    const types: string[] = [];
    const postChanges = vi.fn(async () => {
      observed.push(state.sending);
      throw new Error('network');
    });
    const effects = createEditEffects({
      getState: () => state,
      dispatch: (action) => {
        types.push(action.type);
        state = editReducer(state, action);
      },
      sendFeature: vi.fn(),
      batch: { postChanges, deleteChange: vi.fn(), releaseChanges: vi.fn() },
    });

    await expect(effects.sendPending(101)).rejects.toThrow('network');
    expect(observed).toEqual([true]);
    expect(types).toEqual(['send/start', 'send/end']);
    expect(state.sending).toBe(false);
  });

  it('ignores re-entrant sendPending while a send is in flight (AC-1)', async () => {
    const item = createDomMoveItem();
    let state: EditState = { ...INITIAL_EDIT_STATE, activeTabId: 101, items: [item] };
    const types: string[] = [];
    let release: (outcome: PostOutcome) => void = () => undefined;
    const postChanges = vi.fn(
      () =>
        new Promise<PostOutcome>((resolve) => {
          release = resolve;
        }),
    );
    const effects = createEditEffects({
      getState: () => state,
      dispatch: (action) => {
        types.push(action.type);
        state = editReducer(state, action);
      },
      sendFeature: vi.fn(),
      batch: { postChanges, deleteChange: vi.fn(), releaseChanges: vi.fn() },
    });

    const first = effects.sendPending(101);
    expect(state.sending).toBe(true);

    const second = await effects.sendPending(101);
    expect(second).toEqual({ kind: 'ok', pairs: [] });
    expect(types).toEqual(['send/start']);
    expect(postChanges).toHaveBeenCalledTimes(1);
    expect(state.sending).toBe(true);

    release({ kind: 'network' });
    await first;
    expect(types).toEqual(['send/start', 'send/end']);
    expect(state.sending).toBe(false);
  });

  it('ignores dom_move undo while sending', async () => {
    const item = createDomMoveItem();
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [item],
      sending: true,
    };
    const dispatch = vi.fn();
    const deleteChange = vi.fn();
    const effects = createEditEffects({
      getState: () => state,
      dispatch,
      sendFeature: vi.fn(),
      batch: { postChanges: vi.fn(), deleteChange, releaseChanges: vi.fn() },
    });
    await effects.undo(item);
    expect(dispatch).not.toHaveBeenCalled();
    expect(deleteChange).not.toHaveBeenCalled();
  });
});
