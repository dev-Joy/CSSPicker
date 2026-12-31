import type { WsServerEvent } from '@csspicker/shared';
import { describe, expect, it, vi } from 'vitest';
import { createEditEffects, type EditEffects } from './effects';
import { editReducer } from './reducer';
import { INITIAL_EDIT_STATE, type EditAction, type EditItem, type EditState } from './types';
import type { BatchDeps, DeleteOutcome, PostOutcome, ReleaseOutcome } from './batch';
import { createBaseline } from '../diff/baseline';
import { UUID_A, UUID_B, createEditItem, createPendingChange } from '../testing/edit-item';

type Sent = { readonly type: string; readonly payload: unknown };

const createBatch = (overrides: Partial<BatchDeps> = {}): BatchDeps => ({
  postChanges: vi.fn(async (): Promise<PostOutcome> => ({ kind: 'ok', response: { changes: [] } })),
  deleteChange: vi.fn(async (): Promise<DeleteOutcome> => ({ kind: 'ok', deleted: true })),
  releaseChanges: vi.fn(async (): Promise<ReleaseOutcome> => ({
    kind: 'ok',
    releasedIds: [],
    notFoundIds: [],
  })),
  ...overrides,
});

const createHarness = (items: EditItem[], batchOverrides: Partial<BatchDeps> = {}) => {
  let state: EditState = { ...INITIAL_EDIT_STATE, items, activeTabId: 101 };
  const sent: Sent[] = [];
  const dispatched: EditAction[] = [];
  let effects: EditEffects | null = null;
  const dispatch = (action: EditAction): void => {
    // Provider 와 동일한 순서: 부수효과 → 상태 반영.
    effects?.handle(action);
    dispatched.push(action);
    state = editReducer(state, action);
  };
  const batch = createBatch(batchOverrides);
  effects = createEditEffects({
    getState: () => state,
    dispatch,
    sendFeature: (type, payload) => {
      sent.push({ type, payload });
    },
    batch,
  });
  return {
    effects,
    batch,
    sent,
    dispatched,
    dispatch,
    getState: () => state,
  };
};

const ws = (event: WsServerEvent): { type: 'ws/event'; event: WsServerEvent } => ({
  type: 'ws/event',
  event,
});

describe('createEditEffects', () => {
  it('sends PREVIEW_SET when a draft is added and toggles when disabled', () => {
    const enabled = createHarness([]);
    const item = createEditItem({
      changeId: UUID_A,
      styleContext: { ...createEditItem().styleContext },
    });
    enabled.effects.handle({ type: 'draft/add', item });

    const set = enabled.sent.find((message) => message.type === 'PREVIEW_SET');
    expect(set).toBeDefined();
    const payload = set?.payload as { cssRule: string; targets: unknown };
    expect(payload.cssRule).toContain('[data-cp-preview~="' + UUID_A + '"]');
    expect(payload.cssRule).toContain('!important');
    expect(payload.targets).toEqual(item.previewTargets);

    const disabled = createHarness([]);
    disabled.effects.handle({
      type: 'draft/add',
      item: createEditItem({ changeId: UUID_B, previewEnabled: false }),
    });
    expect(disabled.sent.map((message) => message.type)).toEqual([
      'PREVIEW_SET',
      'PREVIEW_TOGGLE_ITEM',
    ]);
    expect(disabled.sent[1]?.payload).toMatchObject({ enabled: false });
  });

  it('does not send PREVIEW_SET for invalid rawCss and removes the previous preview (NEW-01)', () => {
    const harness = createHarness([]);
    const invalid = createEditItem({
      changeId: UUID_A,
      rawCss: 'color: red } body { display: none',
    });
    harness.effects.handle({ type: 'draft/add', item: invalid });

    expect(harness.sent).not.toContainEqual(expect.objectContaining({ type: 'PREVIEW_SET' }));
    expect(harness.sent).toContainEqual({
      type: 'PREVIEW_REMOVE_ITEM',
      payload: { tabId: 101, changeId: UUID_A },
    });

    const validHarness = createHarness([]);
    validHarness.effects.handle({
      type: 'draft/add',
      item: createEditItem({ changeId: UUID_B, rawCss: 'color: red;' }),
    });
    const set = validHarness.sent.find((message) => message.type === 'PREVIEW_SET');
    expect(set).toBeDefined();
    const cssRule = (set?.payload as { cssRule: string } | undefined)?.cssRule ?? '';
    expect(cssRule).not.toContain('body');
    expect(cssRule).toContain('color: red !important;');
  });

  it('rejects change values with unterminated comments/quotes and removes preview (F2)', () => {
    const harness = createHarness([]);
    harness.effects.handle({
      type: 'draft/add',
      item: createEditItem({
        changeId: UUID_A,
        changes: [
          {
            property: 'color',
            before: null,
            beforeComputed: 'rgb(0, 0, 0)',
            after: 'red /*',
          },
        ],
      }),
    });
    expect(harness.sent).not.toContainEqual(expect.objectContaining({ type: 'PREVIEW_SET' }));
    expect(harness.sent).toContainEqual({
      type: 'PREVIEW_REMOVE_ITEM',
      payload: { tabId: 101, changeId: UUID_A },
    });

    const valid = createHarness([]);
    valid.effects.handle({ type: 'draft/add', item: createEditItem({ changeId: UUID_B }) });
    expect(valid.sent.map((message) => message.type)).toContain('PREVIEW_SET');
  });

  it('updates meta fields without resending PREVIEW_SET (B2 loop guard)', () => {
    const harness = createHarness([createEditItem({ changeId: UUID_A })]);
    harness.sent.length = 0;

    const action: EditAction = {
      type: 'item/updateMeta',
      changeId: UUID_A,
      patch: { detachedTarget: true },
    };
    harness.dispatch(action);

    expect(harness.sent).toHaveLength(0);
    expect(harness.getState().items[0]?.detachedTarget).toBe(true);
  });

  it('forwards preview toggles and tab resets', () => {
    const draftA = createEditItem({ changeId: 'a' });
    const draftB = createEditItem({ changeId: 'b' });
    const harness = createHarness([draftA, draftB]);

    harness.effects.handle({ type: 'item/togglePreview', changeId: 'a', enabled: false });
    expect(harness.sent[0]).toEqual({
      type: 'PREVIEW_TOGGLE_ITEM',
      payload: { tabId: 101, changeId: 'a', enabled: false },
    });

    harness.effects.handle({ type: 'draft/resetTab', tabId: 101 });
    expect(harness.sent[1]).toEqual({
      type: 'PREVIEW_RESET_TAB',
      payload: { tabId: 101, changeIds: ['a', 'b'] },
    });
  });

  it('removes preview on applied/skipped WS events (FR-07)', () => {
    const item = createEditItem({
      changeId: 'server-1',
      serverId: 'server-1',
      status: 'pending',
    });
    const harness = createHarness([item]);

    harness.effects.handle(
      ws({ type: 'change:applied', payload: { ids: ['server-1'], tabId: 101 } }),
    );
    expect(harness.sent).toContainEqual({
      type: 'PREVIEW_REMOVE_ITEM',
      payload: { tabId: 101, changeId: 'server-1' },
    });

    const skipped = createHarness([item]);
    skipped.effects.handle(
      ws({
        type: 'change:skipped',
        payload: { items: [{ id: 'server-1', reason: 'protected-area', tabId: 101 }] },
      }),
    );
    expect(skipped.sent).toContainEqual({
      type: 'PREVIEW_REMOVE_ITEM',
      payload: { tabId: 101, changeId: 'server-1' },
    });
  });

  it('ignores other tabs and removes only matching tab on change:applied (AC-1·E-1)', () => {
    const itemA = createEditItem({
      changeId: 'server-1',
      serverId: 'server-1',
      status: 'pending',
      tabId: 101,
    });
    const itemB = createEditItem({
      changeId: 'server-2',
      serverId: 'server-2',
      status: 'pending',
      tabId: 102,
    });
    const harness = createHarness([itemA, itemB]);

    harness.effects.handle(
      ws({ type: 'change:applied', payload: { ids: ['server-1'], tabId: 102 } }),
    );
    expect(harness.sent).toHaveLength(0);

    harness.effects.handle(
      ws({ type: 'change:applied', payload: { ids: ['server-1'], tabId: 101 } }),
    );
    expect(harness.sent).toEqual([
      {
        type: 'PREVIEW_REMOVE_ITEM',
        payload: { tabId: 101, changeId: 'server-1' },
      },
    ]);
  });

  it('filters per-item tabId on change:skipped including mixed batches (AC-2·E-1·E-4)', () => {
    const itemA = createEditItem({
      changeId: 'server-1',
      serverId: 'server-1',
      status: 'pending',
      tabId: 101,
    });
    const itemB = createEditItem({
      changeId: 'server-2',
      serverId: 'server-2',
      status: 'pending',
      tabId: 102,
    });
    const harness = createHarness([itemA, itemB]);

    harness.effects.handle(
      ws({
        type: 'change:skipped',
        payload: { items: [{ id: 'server-1', reason: 'protected-area', tabId: 102 }] },
      }),
    );
    expect(harness.sent).toHaveLength(0);

    harness.effects.handle(
      ws({
        type: 'change:skipped',
        payload: {
          items: [
            { id: 'server-1', reason: 'protected-area', tabId: 101 },
            { id: 'server-2', reason: 'protected-area', tabId: 101 },
            { id: 'missing', reason: 'not-found', tabId: 101 },
          ],
        },
      }),
    );
    expect(harness.sent).toEqual([
      {
        type: 'PREVIEW_REMOVE_ITEM',
        payload: { tabId: 101, changeId: 'server-1' },
      },
    ]);
  });

  it('isolates matching tab when identical serverId exists across multiple tabs (AC-3·E-2)', () => {
    const tabA = createEditItem({
      changeId: 'local-101',
      serverId: 'shared',
      status: 'pending',
      tabId: 101,
    });
    const tabB = createEditItem({
      changeId: 'local-102',
      serverId: 'shared',
      status: 'pending',
      tabId: 102,
    });

    const applied = createHarness([tabA, tabB]);
    applied.effects.handle(
      ws({ type: 'change:applied', payload: { ids: ['shared'], tabId: 102 } }),
    );
    expect(applied.sent).toEqual([
      {
        type: 'PREVIEW_REMOVE_ITEM',
        payload: { tabId: 102, changeId: 'local-102' },
      },
    ]);

    const skipped = createHarness([tabA, tabB]);
    skipped.effects.handle(
      ws({
        type: 'change:skipped',
        payload: { items: [{ id: 'shared', reason: 'protected-area', tabId: 102 }] },
      }),
    );
    expect(skipped.sent).toEqual([
      {
        type: 'PREVIEW_REMOVE_ITEM',
        payload: { tabId: 102, changeId: 'local-102' },
      },
    ]);
  });

  it('removes previews across all tabs when tabId is undefined (AC-3·E-3)', () => {
    const tabA = createEditItem({
      changeId: 'local-101',
      serverId: 'shared',
      status: 'pending',
      tabId: 101,
    });
    const tabB = createEditItem({
      changeId: 'local-102',
      serverId: 'shared',
      status: 'pending',
      tabId: 102,
    });

    const applied = createHarness([tabA, tabB]);
    applied.effects.handle(ws({ type: 'change:applied', payload: { ids: ['shared'] } }));
    expect(applied.sent).toEqual([
      {
        type: 'PREVIEW_REMOVE_ITEM',
        payload: { tabId: 101, changeId: 'local-101' },
      },
      {
        type: 'PREVIEW_REMOVE_ITEM',
        payload: { tabId: 102, changeId: 'local-102' },
      },
    ]);

    const skipped = createHarness([tabA, tabB]);
    skipped.effects.handle(
      ws({
        type: 'change:skipped',
        payload: { items: [{ id: 'shared', reason: 'protected-area' }] },
      }),
    );
    expect(skipped.sent).toEqual([
      {
        type: 'PREVIEW_REMOVE_ITEM',
        payload: { tabId: 101, changeId: 'local-101' },
      },
      {
        type: 'PREVIEW_REMOVE_ITEM',
        payload: { tabId: 102, changeId: 'local-102' },
      },
    ]);
  });

  it('matches by changeId when serverId is absent and ignores empty or unknown payloads (E-5·E-6)', () => {
    const localOnly = createEditItem({ changeId: UUID_A, tabId: 101 });
    const harness = createHarness([localOnly]);

    harness.effects.handle(ws({ type: 'change:applied', payload: { ids: [], tabId: 101 } }));
    harness.effects.handle(
      ws({ type: 'change:applied', payload: { ids: ['unknown'], tabId: 101 } }),
    );
    harness.effects.handle(ws({ type: 'change:skipped', payload: { items: [] } }));
    harness.effects.handle(
      ws({
        type: 'change:skipped',
        payload: { items: [{ id: 'unknown', reason: 'not-found', tabId: 101 }] },
      }),
    );
    harness.effects.handle(ws({ type: 'change:applied', payload: { ids: [UUID_A], tabId: 102 } }));
    expect(harness.sent).toHaveLength(0);

    harness.effects.handle(ws({ type: 'change:applied', payload: { ids: [UUID_A], tabId: 101 } }));
    expect(harness.sent).toEqual([
      {
        type: 'PREVIEW_REMOVE_ITEM',
        payload: { tabId: 101, changeId: UUID_A },
      },
    ]);
  });

  it('disables preview for unknownIds after sync (E-04)', () => {
    const item = createEditItem({
      changeId: 'server-1',
      serverId: 'server-1',
      status: 'pending',
    });
    const harness = createHarness([item]);
    harness.effects.handle({
      type: 'sync/resolved',
      resolved: { appliedIds: [], skipped: [], unknownIds: ['server-1'] },
    });
    expect(harness.sent).toContainEqual({
      type: 'PREVIEW_TOGGLE_ITEM',
      payload: { tabId: 101, changeId: 'server-1', enabled: false },
    });
  });

  it('removes previews and applies statuses for sync appliedIds/skipped (E-01·AC-03)', () => {
    const applied = createEditItem({
      changeId: 'server-1',
      serverId: 'server-1',
      status: 'pending',
      tabId: 101,
    });
    const skipped = createEditItem({
      changeId: 'server-2',
      serverId: 'server-2',
      status: 'pending',
      tabId: 101,
    });
    const harness = createHarness([applied, skipped]);

    harness.effects.handle({
      type: 'sync/resolved',
      resolved: {
        appliedIds: ['server-1'],
        skipped: [{ id: 'server-2', reason: 'protected-area' }],
        unknownIds: [],
      },
    });

    expect(harness.sent).toContainEqual({
      type: 'PREVIEW_REMOVE_ITEM',
      payload: { tabId: 101, changeId: 'server-1' },
    });
    expect(harness.sent).toContainEqual({
      type: 'PREVIEW_REMOVE_ITEM',
      payload: { tabId: 101, changeId: 'server-2' },
    });
  });

  it('sends only sendable drafts and dispatches rekeying on success', async () => {
    let received: readonly unknown[] = [];
    const harness = createHarness(
      [
        createEditItem({ changeId: UUID_A }),
        createEditItem({ changeId: UUID_B, instanceCount: 20, instanceConfirmed: false }),
      ],
      {
        postChanges: async (items) => {
          received = items;
          return {
            kind: 'ok',
            response: {
              changes: [createPendingChange({ id: 'server-a', clientChangeId: UUID_A })],
            },
          };
        },
      },
    );

    const result = await harness.effects.sendPending(101);
    expect(received).toHaveLength(1);
    expect(result.kind).toBe('ok');
    expect(harness.dispatched.map((action) => action.type)).toContain('send/success');
    expect(harness.getState().items[0]?.status).toBe('pending');
    expect(harness.getState().items[0]?.changeId).toBe('server-a');
    expect(harness.sent).toContainEqual({
      type: 'PREVIEW_REKEY',
      payload: { tabId: 101, fromId: UUID_A, toId: 'server-a' },
    });
    expect(harness.sent.filter((message) => message.type === 'PREVIEW_REKEY')).toHaveLength(1);
  });

  it('keeps unsent dom_move drafts (including hiddenByUndo) when a sent move clears history (AC-1·R-2)', () => {
    const sentMove = createEditItem({
      changeId: 'move-a',
      tabId: 101,
      kind: 'dom_move',
      changes: [],
    });
    const unsentMove = createEditItem({
      changeId: 'move-b',
      tabId: 101,
      kind: 'dom_move',
      changes: [],
    });
    const hiddenMove = createEditItem({
      changeId: 'move-c',
      tabId: 101,
      kind: 'dom_move',
      changes: [],
      hiddenByUndo: true,
    });
    const otherTabMove = createEditItem({
      changeId: 'move-d',
      tabId: 102,
      kind: 'dom_move',
      changes: [],
    });
    const styleItem = createEditItem({ changeId: 'style-e', tabId: 101 });
    const harness = createHarness([sentMove, unsentMove, hiddenMove, otherTabMove, styleItem]);

    harness.dispatch({
      type: 'send/success',
      pairs: [{ fromId: 'move-a', toId: 'server-a', serverId: 'server-a' }],
    });

    expect(harness.sent.filter((message) => message.type === 'DOM_MOVE_CLEAR_HISTORY')).toEqual([
      {
        type: 'DOM_MOVE_CLEAR_HISTORY',
        payload: { tabId: 101, keepMoveIds: ['move-b', 'move-c'] },
      },
    ]);
  });

  it('excludes every sent pair fromId and dedupes keep ids on CLEAR_HISTORY (AC-1·R-2)', () => {
    const items = [
      createEditItem({ changeId: 'move-a', tabId: 101, kind: 'dom_move', changes: [] }),
      createEditItem({ changeId: 'move-b', tabId: 101, kind: 'dom_move', changes: [] }),
      createEditItem({ changeId: 'move-c', tabId: 101, kind: 'dom_move', changes: [] }),
      createEditItem({ changeId: 'move-c', tabId: 101, kind: 'dom_move', changes: [] }),
    ];
    const harness = createHarness(items);

    harness.dispatch({
      type: 'send/success',
      pairs: [
        { fromId: 'move-a', toId: 'server-a', serverId: 'server-a' },
        { fromId: 'move-b', toId: 'server-b', serverId: 'server-b' },
      ],
    });

    expect(harness.sent.filter((message) => message.type === 'DOM_MOVE_CLEAR_HISTORY')).toEqual([
      {
        type: 'DOM_MOVE_CLEAR_HISTORY',
        payload: { tabId: 101, keepMoveIds: ['move-c'] },
      },
    ]);
  });

  it('caps keepMoveIds at the DOM move history limit of 50 (E-4)', () => {
    const sentMove = createEditItem({
      changeId: 'move-sent',
      tabId: 101,
      kind: 'dom_move',
      changes: [],
    });
    const unsentMoves = Array.from({ length: 51 }, (_, index) =>
      createEditItem({
        changeId: `move-unsent-${index}`,
        tabId: 101,
        kind: 'dom_move',
        changes: [],
      }),
    );
    const harness = createHarness([sentMove, ...unsentMoves]);

    harness.dispatch({
      type: 'send/success',
      pairs: [{ fromId: 'move-sent', toId: 'server-sent', serverId: 'server-sent' }],
    });

    const cleared = harness.sent.filter((message) => message.type === 'DOM_MOVE_CLEAR_HISTORY');
    expect(cleared).toHaveLength(1);
    const payload = cleared[0]?.payload as { readonly keepMoveIds?: readonly string[] };
    expect(payload.keepMoveIds).toHaveLength(50);
    expect(payload.keepMoveIds?.[0]).toBe('move-unsent-0');
    expect(payload.keepMoveIds?.[49]).toBe('move-unsent-49');
  });

  it('locks claimed items after a 409 DELETE without removing the preview', async () => {
    const item = createEditItem({
      changeId: 'server-1',
      serverId: 'server-1',
      status: 'pending',
    });
    const harness = createHarness([item], {
      deleteChange: async () => ({ kind: 'claimed' }),
    });

    await harness.effects.undo(item);
    expect(harness.sent).toHaveLength(0);
    const dispatched = harness.dispatched.find((action) => action.type === 'item/claimed');
    expect(dispatched).toBeDefined();
    expect(harness.getState().items[0]?.status).toBe('claimed');
  });

  it('coalesces slider edits into a single pending draft on send (AC-9)', async () => {
    const baseline = createBaseline(
      [{ property: 'padding', before: '12px', beforeComputed: '12px' }],
      [],
    );
    const harness = createHarness([
      createEditItem({
        changeId: UUID_A,
        baseline,
        edits: {},
        units: { padding: 'px' },
        changes: [],
      }),
    ]);
    harness.sent.length = 0;

    for (let value = 13; value <= 22; value += 1) {
      harness.dispatch({
        type: 'draft/update',
        changeId: UUID_A,
        patch: { edits: { padding: `${value}px` } },
      });
    }

    // 드래그 중에는 미리보기만 나가고 데몬 전송은 없다(D-04).
    expect(harness.batch.postChanges).not.toHaveBeenCalled();
    expect(
      harness.sent.filter((message) => message.type === 'PREVIEW_SET').length,
    ).toBeGreaterThanOrEqual(1);

    await harness.effects.sendPending(101);

    expect(harness.batch.postChanges).toHaveBeenCalledTimes(1);
    const drafts = vi.mocked(harness.batch.postChanges).mock.calls[0]?.[0] ?? [];
    expect(drafts).toHaveLength(1);
    const firstDraft = drafts[0];
    expect(
      firstDraft !== undefined &&
        firstDraft.kind !== 'dom_move' &&
        firstDraft.kind !== 'text_change',
    ).toBe(true);
    if (
      firstDraft !== undefined &&
      firstDraft.kind !== 'dom_move' &&
      firstDraft.kind !== 'text_change'
    ) {
      expect(firstDraft.changes).toHaveLength(1);
      expect(firstDraft.changes[0]?.after).toBe('22px');
    }
  });

  it('sends only targetIds on partial send, keeps unsent dom_move in keepMoveIds, and skips PREVIEW_REKEY for unsent drafts (INT-20261231-135323 AC-4·AC-5·AC-7)', async () => {
    const MOVE_1 = '7d4e2f10-3b6c-4a8d-9e1f-2a3b4c5d6e7f';
    const MOVE_2 = '1a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d';
    const sentMove = createEditItem({
      changeId: MOVE_1,
      tabId: 101,
      kind: 'dom_move',
      changes: [],
      domMove: {
        kind: 'dom_move',
        action: 'reorder',
        movedElementSource: null,
        referenceElementSource: null,
        newPosition: 'after',
        parentSelector: '#list',
        movedSelector: '.a',
        referenceSelector: '.b',
        fromIndex: 0,
        toIndex: 1,
      },
    });
    const unsentMove = createEditItem({
      changeId: MOVE_2,
      tabId: 101,
      kind: 'dom_move',
      changes: [],
      domMove: {
        kind: 'dom_move',
        action: 'reorder',
        movedElementSource: null,
        referenceElementSource: null,
        newPosition: 'after',
        parentSelector: '#list',
        movedSelector: '.b',
        referenceSelector: '.c',
        fromIndex: 1,
        toIndex: 2,
      },
    });
    const sentStyle = createEditItem({ changeId: UUID_A, tabId: 101 });
    const unsentStyle = createEditItem({ changeId: UUID_B, tabId: 101 });
    let postedIds: string[] = [];
    const harness = createHarness([sentMove, unsentMove, sentStyle, unsentStyle], {
      postChanges: async (items) => {
        postedIds = items.map((item) => item.clientChangeId);
        return {
          kind: 'ok',
          response: {
            changes: items.map((item, index) =>
              createPendingChange({
                id: `server-${index}`,
                clientChangeId: item.clientChangeId,
              }),
            ),
          },
        };
      },
    });

    const result = await harness.effects.sendPending(101, [MOVE_1, UUID_A]);
    expect(result.kind).toBe('ok');
    expect(postedIds).toEqual([MOVE_1, UUID_A]);

    // Unsent drafts stay in draft status.
    expect(harness.getState().items.find((item) => item.changeId === MOVE_2)?.status).toBe('draft');
    expect(harness.getState().items.find((item) => item.changeId === UUID_B)?.status).toBe('draft');

    // Only sent style draft receives PREVIEW_REKEY; unsent style draft preview is untouched.
    expect(harness.sent.filter((message) => message.type === 'PREVIEW_REKEY')).toEqual([
      {
        type: 'PREVIEW_REKEY',
        payload: { tabId: 101, fromId: UUID_A, toId: 'server-1' },
      },
    ]);
    expect(harness.sent.filter((message) => message.type === 'PREVIEW_REMOVE_ITEM')).toEqual([]);

    // Unsent dom_move is preserved in keepMoveIds.
    expect(harness.sent.filter((message) => message.type === 'DOM_MOVE_CLEAR_HISTORY')).toEqual([
      {
        type: 'DOM_MOVE_CLEAR_HISTORY',
        payload: { tabId: 101, keepMoveIds: [MOVE_2] },
      },
    ]);
  });

  it('has no side effects for change:revalidated (no auto-send or agent run)', () => {
    const item = createEditItem({ changeId: 'server-1', serverId: 'server-1', status: 'pending' });
    const harness = createHarness([item]);
    harness.sent.length = 0;
    harness.effects.handle({
      type: 'ws/event',
      event: {
        type: 'change:revalidated',
        payload: {
          tabId: 101,
          updates: [
            {
              id: 'server-1',
              reactTarget: createEditItem().reactTarget,
              warnings: [],
            },
          ],
        },
      },
    });
    expect(harness.sent).toEqual([]);
    expect(harness.batch.postChanges).not.toHaveBeenCalled();
  });
});

describe('부모 규칙 (INT-20261225-011031 FR-13)', () => {
  const { reactTarget } = createEditItem();
  const parentChange = {
    reactTarget,
    affectedCount: 2,
    changes: [{ property: 'gap', before: null, beforeComputed: 'normal', after: '10px' }],
  };

  it('sends a parent-only item, and removes the preview only when both rules are empty', () => {
    const harness = createHarness([]);
    const item = createEditItem({ changeId: UUID_A, changes: [], parentChange });
    harness.effects.handle({ type: 'draft/add', item });
    expect(harness.sent).toEqual([
      {
        type: 'PREVIEW_SET',
        payload: expect.objectContaining({
          cssRule: '',
          parentCssRule: `[data-cp-preview~="${UUID_A}::parent"] { gap: 10px !important; }`,
        }),
      },
    ]);
    harness.effects.handle({
      type: 'draft/add',
      item: { ...item, parentChange: { ...parentChange, changes: [] } },
    });
    expect(harness.sent.at(-1)?.type).toBe('PREVIEW_REMOVE_ITEM');
  });

  it('does not preview unsafe parent values', () => {
    const harness = createHarness([]);
    const changes = parentChange.changes.map((change) => ({ ...change, after: '1px } body { x' }));
    harness.effects.handle({
      type: 'draft/add',
      item: createEditItem({ changeId: UUID_A, parentChange: { ...parentChange, changes } }),
    });
    expect(harness.sent.map(({ type }) => type)).toEqual(['PREVIEW_REMOVE_ITEM']);
  });
});
