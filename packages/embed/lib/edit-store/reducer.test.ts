import { ChangeStatusSchema, type WsServerEvent } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { confirmedPatchOf } from './confirmed-patch';
import { editReducer } from './reducer';
import { isDraftSelected, selectSelectedSendable } from './selectors';
import {
  INITIAL_EDIT_STATE,
  draftInputOf,
  type DraftPatch,
  type EditItem,
  type EditState,
} from './types';
import { createBaseline } from '../diff/baseline';
import { UUID_A, UUID_B, createEditItem, testReactTarget } from '../testing/edit-item';

const ws = (event: WsServerEvent): { type: 'ws/event'; event: WsServerEvent } => ({
  type: 'ws/event',
  event,
});

const pendingItem = (overrides: Parameters<typeof createEditItem>[0] = {}) =>
  createEditItem({ status: 'pending', serverId: 'server-1', ...overrides });

describe('editReducer — queue transitions (FR-07·FR-08)', () => {
  it('rekeys drafts to daemon ids and pending while preserving order', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [createEditItem({ changeId: UUID_A }), createEditItem({ changeId: UUID_B })],
    };

    const next = editReducer(state, {
      type: 'send/success',
      pairs: [
        { fromId: UUID_A, toId: 'server-a', serverId: 'server-a' },
        {
          fromId: UUID_B,
          toId: 'server-b',
          serverId: 'server-b',
          definitionLocationText: '/repo/src/App.tsx:3:1',
        },
      ],
    });

    expect(next.items.map((item) => item.changeId)).toEqual(['server-a', 'server-b']);
    expect(next.items.map((item) => item.status)).toEqual(['pending', 'pending']);
    expect(next.items[1]?.definitionLocationText).toBe('/repo/src/App.tsx:3:1');
  });

  it('applies daemon warnings from send/success to the item (NEW-02)', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [createEditItem({ changeId: UUID_A })],
    };

    const next = editReducer(state, {
      type: 'send/success',
      pairs: [
        {
          fromId: UUID_A,
          toId: 'server-a',
          serverId: 'server-a',
          warnings: [
            { code: 'protected-area', message: '보호 영역' },
            { code: 'definition-location-unresolved', message: '복수 일치' },
          ],
        },
      ],
    });

    expect(next.items[0]?.warnings).toEqual([
      { code: 'protected-area', message: '보호 영역' },
      { code: 'definition-location-unresolved', message: '복수 일치' },
    ]);
  });

  it('preserves verification from send/success onto the EditItem (FR-8 · AC-10)', () => {
    const verification = {
      confidence: 'ambiguous' as const,
      projectRoot: '/home/proj',
      rootResolutionSource: 'port-process-cwd' as const,
      originalLine: 1,
      originalColumn: 1,
      matchCount: 0,
      reason: 'path-outside-project-root',
    };
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [createEditItem({ changeId: UUID_A })],
    };

    const next = editReducer(state, {
      type: 'send/success',
      pairs: [
        {
          fromId: UUID_A,
          toId: 'server-a',
          serverId: 'server-a',
          verification,
        },
      ],
    });

    expect(next.items[0]?.verification).toEqual(verification);
  });

  it('allows pending → applied directly (A-14) and ignores terminal re-transitions', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [pendingItem()],
    };

    const applied = editReducer(
      state,
      ws({ type: 'change:applied', payload: { ids: ['server-1'], tabId: 101 } }),
    );
    expect(applied.items[0]?.status).toBe('applied');

    const again = editReducer(
      applied,
      ws({ type: 'change:claimed', payload: { ids: ['server-1'], tabId: 101 } }),
    );
    expect(again).toBe(applied);
    expect(again.items[0]?.status).toBe('applied');
  });

  it('isolates WS events by tabId', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [
        pendingItem({ changeId: 'a', serverId: 'shared', tabId: 101 }),
        pendingItem({ changeId: 'b', serverId: 'shared', tabId: 102 }),
      ],
    };

    const next = editReducer(
      state,
      ws({ type: 'change:claimed', payload: { ids: ['shared'], tabId: 101 } }),
    );
    expect(next.items[0]?.status).toBe('claimed');
    expect(next.items[1]?.status).toBe('pending');
    expect(next.items[0]?.forceReleaseOpen).toBeUndefined();
  });

  it('shows the skipped reason only for the matching tab', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [
        pendingItem({ changeId: 'a', serverId: 's1', tabId: 101 }),
        pendingItem({ changeId: 'b', serverId: 's2', tabId: 102 }),
      ],
    };

    const wrongTab = editReducer(
      state,
      ws({
        type: 'change:skipped',
        payload: { items: [{ id: 's1', reason: 'protected-area', tabId: 102 }] },
      }),
    );
    expect(wrongTab).toBe(state);

    const next = editReducer(
      state,
      ws({
        type: 'change:skipped',
        payload: { items: [{ id: 's1', reason: 'protected-area', tabId: 101 }] },
      }),
    );
    expect(next.items[0]?.status).toBe('skipped');
    expect(next.items[0]?.skipReason).toBe('protected-area');
  });

  it('disables preview for unknownIds after sync without auto-resend (E-04)', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [pendingItem()],
    };

    const next = editReducer(state, {
      type: 'sync/resolved',
      resolved: { appliedIds: [], skipped: [], unknownIds: ['server-1'] },
    });
    expect(next.items[0]?.status).toBe('pending');
    expect(next.items[0]?.previewEnabled).toBe(false);
    expect(next.items[0]?.unknownAfterSync).toBe(true);

    const again = editReducer(next, {
      type: 'sync/resolved',
      resolved: { appliedIds: [], skipped: [], unknownIds: ['server-1'] },
    });
    expect(again).toBe(next);
  });

  it('applies sync:resolved appliedIds and skipped to statuses (E-01·AC-03)', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [
        pendingItem({ changeId: 'a', serverId: 's1' }),
        pendingItem({ changeId: 'b', serverId: 's2' }),
      ],
    };

    const next = editReducer(state, {
      type: 'sync/resolved',
      resolved: {
        appliedIds: ['s1'],
        skipped: [{ id: 's2', reason: 'protected-area' }],
        unknownIds: [],
      },
    });

    expect(next.items.map((item) => item.status)).toEqual(['applied', 'skipped']);
    expect(next.items[1]?.skipReason).toBe('protected-area');
  });

  it('treats change:pending as idempotent and reopens claimed on release', () => {
    const claimed: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [pendingItem({ status: 'claimed', forceReleaseOpen: true })],
    };

    const pendingEvent = editReducer(
      claimed,
      ws({ type: 'change:pending', payload: { ids: ['server-1'], tabId: 101 } }),
    );
    expect(pendingEvent).toBe(claimed);

    const released = editReducer(
      claimed,
      ws({ type: 'change:released', payload: { ids: ['server-1'] } }),
    );
    expect(released.items[0]?.status).toBe('pending');
    expect(released.items[0]?.forceReleaseOpen).toBe(false);
  });

  it('removes only drafts on tab/removed and clears the active tab', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [
        createEditItem({ changeId: 'draft', status: 'draft', tabId: 101 }),
        pendingItem({ changeId: 'pending', serverId: 's2', tabId: 101 }),
        createEditItem({ changeId: 'other', tabId: 102 }),
      ],
    };

    const next = editReducer(state, { type: 'tab/removed', tabId: 101 });
    expect(next.items.map((item) => item.changeId)).toEqual(['pending', 'other']);
    expect(next.activeTabId).toBeNull();
  });

  it('removes only drafts on tab/navigated and keeps the active tab (NFR-05)', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [
        createEditItem({ changeId: 'draft', status: 'draft', tabId: 101 }),
        pendingItem({ changeId: 'pending', serverId: 's2', tabId: 101 }),
        createEditItem({ changeId: 'other', tabId: 102 }),
      ],
    };

    const next = editReducer(state, { type: 'tab/navigated', tabId: 101 });
    expect(next.items.map((item) => item.changeId)).toEqual(['pending', 'other']);
    expect(next.activeTabId).toBe(101);
  });

  it('resets drafts of a tab only', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [
        createEditItem({ changeId: 'draft', status: 'draft', tabId: 101 }),
        pendingItem({ changeId: 'pending', serverId: 's2', tabId: 101 }),
      ],
    };
    const next = editReducer(state, { type: 'draft/resetTab', tabId: 101 });
    expect(next.items.map((item) => item.changeId)).toEqual(['pending']);
  });

  it('converts rem using the item rootFontSizePx instead of the 16px constant (E-12)', () => {
    // 62.5% root(10px)에서 25px → 2.5rem.
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [createEditItem({ rootFontSizePx: 10, edits: {}, units: {} })],
    };

    const next = editReducer(state, {
      type: 'draft/update',
      changeId: UUID_A,
      patch: { edits: { width: '25px' }, units: { width: 'rem' } },
    });
    expect(next.items[0]?.changes.find((change) => change.property === 'width')?.after).toBe(
      '2.5rem',
    );
  });

  it('stores detachedTarget and hoverPinBlockedCount patches (E-14·E-02)', () => {
    const state: EditState = { ...INITIAL_EDIT_STATE, items: [createEditItem()] };

    const detached = editReducer(state, {
      type: 'item/update',
      changeId: UUID_A,
      patch: { detachedTarget: true, hoverPinBlockedCount: 2 },
    });
    expect(detached.items[0]?.detachedTarget).toBe(true);
    expect(detached.items[0]?.hoverPinBlockedCount).toBe(2);

    const remark = editReducer(detached, {
      type: 'item/update',
      changeId: UUID_A,
      patch: { detachedTarget: false, hoverPinBlockedCount: 0 },
    });
    expect(remark.items[0]?.detachedTarget).toBe(false);
    expect(remark.items[0]?.hoverPinBlockedCount).toBe(0);
  });

  it('toggles preview and confirms instance impact', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [createEditItem({ instanceCount: 20, instanceConfirmed: false })],
    };

    const toggled = editReducer(state, {
      type: 'item/togglePreview',
      changeId: UUID_A,
      enabled: false,
    });
    expect(toggled.items[0]?.previewEnabled).toBe(false);

    const confirmed = editReducer(toggled, { type: 'item/confirmInstance', changeId: UUID_A });
    expect(confirmed.items[0]?.instanceConfirmed).toBe(true);
  });
});

describe('editReducer — change:revalidated (INT-20261217-182318)', () => {
  const revalidatedTarget = {
    ...createEditItem().reactTarget,
    location: { file: 'src/App.tsx', line: 3, column: 2, source: 'debugSource' as const },
    componentChain: [
      {
        name: 'App',
        isUserCode: true,
        definitionLocation: {
          file: 'src/App.tsx',
          line: 7,
          column: 1,
          source: 'debugSource' as const,
        },
      },
    ],
  };
  const resolvedVerification = {
    confidence: 'exact' as const,
    projectRoot: '/repo',
    rootResolutionSource: 'manual-binding' as const,
    resolvedFile: '/repo/src/App.tsx',
    resolvedRelativeFile: 'src/App.tsx',
    originalLine: 3,
    originalColumn: 2,
    resolvedLine: 3,
    resolvedColumn: 2,
    lineDelta: 0,
    matchCount: 1,
  };

  it('updates pending items, clears empty warnings and recomputes definitionLocationText', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [
        pendingItem({
          changeId: 'server-1',
          serverId: 'server-1',
          verification: {
            confidence: 'ambiguous',
            rootResolutionSource: 'unresolved',
            originalLine: 1,
            originalColumn: 1,
            matchCount: 0,
          },
          warnings: [{ code: 'sourcemap-unresolved', message: 'old' }],
          definitionLocationText: '/old/App.tsx:1:1',
        }),
      ],
    };

    const next = editReducer(
      state,
      ws({
        type: 'change:revalidated',
        payload: {
          tabId: 101,
          updates: [
            {
              id: 'server-1',
              reactTarget: revalidatedTarget,
              verification: resolvedVerification,
              warnings: [],
            },
          ],
        },
      }),
    );

    const item = next.items[0];
    expect(item?.status).toBe('pending');
    expect(item?.serverId).toBe('server-1');
    expect(item?.verification).toEqual(resolvedVerification);
    expect(item?.reactTarget).toEqual(revalidatedTarget);
    expect(item?.warnings).toBeUndefined();
    expect('warnings' in (item ?? {})).toBe(false);
    expect(item?.definitionLocationText).toBe('src/App.tsx:7:1');
  });

  it('updates claimed items, replaces warnings and dom_move mutation, and keeps verification when omitted', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [
        pendingItem({
          changeId: 'claimed-1',
          serverId: 'server-1',
          status: 'claimed',
          verification: resolvedVerification,
          definitionLocationText: 'old.tsx:1:1',
        }),
        pendingItem({
          changeId: 'move-1',
          serverId: 'server-move',
          kind: 'dom_move',
          changes: [],
          domMove: {
            kind: 'dom_move',
            action: 'reorder',
            movedElementSource: null,
            referenceElementSource: null,
            newPosition: 'after',
            parentSelector: 'ul',
            movedSelector: '.a',
            referenceSelector: '.b',
            fromIndex: 0,
            toIndex: 1,
          },
        }),
      ],
    };
    const newMutation = {
      ...state.items[1]!.domMove!,
      fromIndex: 1,
      toIndex: 0,
    };

    const next = editReducer(
      state,
      ws({
        type: 'change:revalidated',
        payload: {
          updates: [
            {
              id: 'server-1',
              reactTarget: revalidatedTarget,
              warnings: [{ code: 'protected-area', message: '보호 영역' }],
            },
            {
              id: 'server-move',
              reactTarget: revalidatedTarget,
              warnings: [],
              mutation: newMutation,
            },
          ],
        },
      }),
    );

    expect(next.items[0]?.status).toBe('claimed');
    expect(next.items[0]?.verification).toEqual(resolvedVerification);
    expect(next.items[0]?.warnings).toEqual([{ code: 'protected-area', message: '보호 영역' }]);
    expect(next.items[0]?.definitionLocationText).toBe('src/App.tsx:7:1');
    expect(next.items[1]?.domMove).toEqual(newMutation);
  });

  it('ignores missing ids, drafts, terminal items and mismatched tabs without changing state', () => {
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      items: [
        createEditItem({ changeId: 'draft-1', status: 'draft', tabId: 101 }),
        pendingItem({
          changeId: 'applied-1',
          serverId: 'applied-1',
          status: 'applied',
          tabId: 101,
        }),
        pendingItem({ changeId: 'other-tab', serverId: 'other-tab', tabId: 102 }),
      ],
    };
    const update = {
      id: 'draft-1',
      reactTarget: revalidatedTarget,
      verification: resolvedVerification,
      warnings: [],
    };
    const next = editReducer(
      state,
      ws({
        type: 'change:revalidated',
        payload: {
          tabId: 101,
          updates: [
            update,
            { ...update, id: 'applied-1' },
            { ...update, id: 'missing' },
            { ...update, id: 'other-tab' },
          ],
        },
      }),
    );
    expect(next).toBe(state);
  });
});

describe('editReducer — project root state (INT-20261217-182318)', () => {
  const binding = {
    origin: 'http://127.0.0.1:5173',
    projectRoot: '/repo',
    source: 'manual-binding' as const,
    updatedAt: '2026-12-17T00:00:00.000Z',
  };

  it('tracks bindings loading, loaded and failed states', () => {
    const loading = editReducer(INITIAL_EDIT_STATE, { type: 'projectRoots/loadStart' });
    expect(loading.projectRoots?.bindingsLoading).toBe(true);

    const loaded = editReducer(loading, { type: 'projectRoots/loaded', bindings: [binding] });
    expect(loaded.projectRoots?.bindings).toEqual([binding]);
    expect(loaded.projectRoots?.bindingsLoading).toBe(false);
    expect(loaded.projectRoots?.bindingsError).toBeUndefined();

    const failed = editReducer(loading, {
      type: 'projectRoots/loadFailed',
      message: '데몬에 연결할 수 없습니다.',
    });
    expect(failed.projectRoots?.bindingsLoading).toBe(false);
    expect(failed.projectRoots?.bindingsError).toBe('데몬에 연결할 수 없습니다.');
    expect(failed.projectRoots?.bindings).toEqual([]);
  });

  it('tracks per-origin candidates loading, loaded and failed states', () => {
    const origin = 'http://127.0.0.1:5173';
    const loading = editReducer(INITIAL_EDIT_STATE, {
      type: 'projectRootCandidates/loadStart',
      origin,
    });
    expect(loading.projectRoots?.candidatesByOrigin[origin]?.loading).toBe(true);

    const loaded = editReducer(loading, {
      type: 'projectRootCandidates/loaded',
      origin,
      resolution: { source: 'unresolved' },
      candidates: [{ projectRoot: '/repo', source: 'page-hint-walkup', hint: '/repo/src/App.tsx' }],
    });
    expect(loaded.projectRoots?.candidatesByOrigin[origin]).toEqual({
      origin,
      resolution: { source: 'unresolved' },
      candidates: [{ projectRoot: '/repo', source: 'page-hint-walkup', hint: '/repo/src/App.tsx' }],
      loading: false,
    });

    const failed = editReducer(loaded, {
      type: 'projectRootCandidates/loadFailed',
      origin,
      message: '데몬에 연결할 수 없습니다.',
    });
    expect(failed.projectRoots?.candidatesByOrigin[origin]?.loading).toBe(false);
    expect(failed.projectRoots?.candidatesByOrigin[origin]?.error).toBe(
      '데몬에 연결할 수 없습니다.',
    );
    expect(failed.projectRoots?.candidatesByOrigin[origin]?.candidates).toHaveLength(1);
  });
});

describe('부모 배치 변경 (INT-20261225-011031 FR-11·FR-14)', () => {
  const { reactTarget } = createEditItem();
  const parentTarget = {
    reactTarget: { ...reactTarget, slotSelector: 'parent' },
    baseline: createBaseline([], [{ property: 'flex-direction', beforeComputed: 'row' }]),
  };
  const update = (item: EditItem, parent: DraftPatch['parent']): EditItem => {
    const next = editReducer(
      { ...INITIAL_EDIT_STATE, items: [item] },
      {
        type: 'draft/update',
        changeId: item.changeId,
        patch: { ...(parent === undefined ? {} : { parent }) },
      },
    ).items[0];
    if (next === undefined) {
      throw new Error('item expected');
    }
    return next;
  };
  const set = (item: EditItem, values: Record<string, string>, affectedCount = 2): EditItem =>
    update(item, {
      declarations: Object.entries(values).map(([property, value]) => ({ property, value })),
      affectedCount,
    });
  const valuesOf = (item: EditItem) =>
    item.parentChange?.changes.map(({ property, after }) => [property, after]);
  const base = createEditItem({ changeId: UUID_A, changes: [], parentTarget });

  it('stores parent values with the parent source and keeps the last value', () => {
    const first = set(base, { display: 'flex', 'flex-direction': 'column', gap: '4px' });
    expect(first.parentChange).toMatchObject({
      reactTarget: { slotSelector: 'parent' },
      affectedCount: 2,
    });
    expect(first.changes).toEqual([]);
    const second = set(first, { 'flex-direction': 'row', gap: '10px' }, 3);
    expect(valuesOf(second)).toEqual([
      ['display', 'flex'],
      ['gap', '10px'],
    ]);
    expect(second.parentChange?.affectedCount).toBe(3);
    expect(valuesOf(set(second, { 'row-gap': '1px' }))).toEqual([
      ['display', 'flex'],
      ['gap', '10px'],
      ['row-gap', '1px'],
    ]);
  });

  it('drops values that no longer mean anything and an empty change', () => {
    const column = set(base, { display: 'flex', 'flex-direction': 'column' });
    expect(valuesOf(set(column, { display: 'grid', 'grid-template-columns': 'none' }))).toEqual([
      ['display', 'grid'],
      ['grid-template-columns', 'none'],
    ]);
    expect(set(base, { 'flex-direction': 'row' })).not.toHaveProperty('parentChange');
    expect(update(column, null)).not.toHaveProperty('parentChange');
  });

  it('keeps a single gap that restores its first value over the shorthand', () => {
    const target = {
      ...parentTarget,
      baseline: createBaseline(
        [],
        [
          { property: 'row-gap', beforeComputed: '4px' },
          { property: 'column-gap', beforeComputed: '4px' },
        ],
      ),
    };
    const item = createEditItem({ changeId: UUID_A, changes: [], parentTarget: target });
    const expected = [
      ['gap', '12px'],
      ['column-gap', '4px'],
    ];
    expect(valuesOf(set(item, { gap: '12px', 'column-gap': '4px' }))).toEqual(expected);
    expect(valuesOf(set(set(item, { gap: '12px' }), { 'column-gap': '4px' }))).toEqual(expected);
    expect(set(item, { 'column-gap': '4px' })).not.toHaveProperty('parentChange');
  });

  it('compares the parent with the shown value, not with an inactive rule', () => {
    const target = {
      ...parentTarget,
      baseline: createBaseline(
        [{ property: 'flex-direction', before: 'column', beforeComputed: 'row' }],
        [{ property: 'flex-direction', beforeComputed: 'row' }],
      ),
    };
    const item = createEditItem({ changeId: UUID_A, changes: [], parentTarget: target });
    expect(valuesOf(set(item, { 'flex-direction': 'column' }))).toEqual([
      ['flex-direction', 'column'],
    ]);
    expect(set(item, { 'flex-direction': 'row' })).not.toHaveProperty('parentChange');
  });

  describe('같은 요소를 부모로 고친 항목과 직접 고친 항목', () => {
    const picked = createBaseline(
      [{ property: 'flex-direction', before: 'row', beforeComputed: 'row' }],
      [],
    );
    const child = createEditItem({ changeId: UUID_A, changes: [], parentTarget });
    const parentItem = createEditItem({
      changeId: UUID_B,
      changes: [],
      reactTarget: { ...parentTarget.reactTarget, scope: 'component' },
      baseline: picked,
    });
    const run = (items: readonly EditItem[], changeId: string, patch: DraftPatch) =>
      editReducer({ ...INITIAL_EDIT_STATE, items }, { type: 'draft/update', changeId, patch });
    const parentPatch = (value: string): DraftPatch => ({
      parent: { declarations: [{ property: 'flex-direction', value }], affectedCount: 2 },
    });
    const selfPatch = (value: string): DraftPatch => ({
      edits: { 'flex-direction': value },
      appendEdits: true,
    });
    const revalidate = (items: readonly EditItem[], id: string) =>
      editReducer(
        { ...INITIAL_EDIT_STATE, items },
        ws({
          type: 'change:revalidated',
          payload: {
            tabId: child.tabId,
            updates: [
              {
                id,
                reactTarget: {
                  ...parentTarget.reactTarget,
                  location: { ...reactTarget.location, file: 'src/Real.tsx', line: 99 },
                },
                warnings: [],
              },
            ],
          },
        }),
      ).items;

    it('자식이 바꾼 값을 부모 항목에서 처음 값으로 되돌리면 저장한다', () => {
      const { items } = run([child, parentItem], UUID_A, parentPatch('column'));
      expect(run(items, UUID_B, selfPatch('row')).items[1]?.changes).toMatchObject([
        { property: 'flex-direction', after: 'row' },
      ]);
      expect(run([child, parentItem], UUID_B, selfPatch('row')).items[1]?.changes).toEqual([]);
    });

    it('부모 항목이 바꾼 값을 자식에서 되돌리면 저장하고, 재검증 뒤에도 같은 요소로 본다', () => {
      const { items } = run([child, parentItem], UUID_B, selfPatch('column'));
      expect(valuesOf(run(items, UUID_A, parentPatch('row')).items[0] as EditItem)).toEqual([
        ['flex-direction', 'row'],
      ]);
      const sent = items.map((item) =>
        item.changeId === UUID_B
          ? { ...item, status: 'pending' as const, serverId: 'server-9' }
          : item,
      );
      const twice = revalidate(revalidate(sent, 'server-9'), 'server-9');
      expect(twice[1]?.reactTarget.location.file).toBe('src/Real.tsx');
      expect(valuesOf(run(twice, UUID_A, parentPatch('row')).items[0] as EditItem)).toEqual([
        ['flex-direction', 'row'],
      ]);
    });
  });

  it.each([
    ['고정 폭과 다른 폭', '100px 100px', '200px 200px', true],
    ['고정 폭과 같은 폭', '100px 100px', '100px 100px', false],
    ['고정 폭과 한 줄에 2개', '100px 100px', 'repeat(2, minmax(0, 1fr))', true],
    ['1fr 두 칸과 한 줄에 2개', 'repeat(2, 1fr)', 'repeat(2, minmax(0, 1fr))', false],
    ['1fr 두 칸과 한 줄에 3개', '1fr 1fr', 'repeat(3, minmax(0, 1fr))', true],
    ['작성 값을 모르면 한 줄에 2개', null, 'repeat(2, minmax(0, 1fr))', true],
  ])('%s: 처음 칸과 비교한다', (_name, before, after, isSaved) => {
    const property = 'grid-template-columns';
    const baseline = createBaseline([{ property, before, beforeComputed: '100px 100px' }], []);
    const item = createEditItem({ changes: [], baseline, parentTarget: { reactTarget, baseline } });
    expect(set(item, { [property]: after }).parentChange !== undefined).toBe(isSaved);
    const self = editReducer(
      { ...INITIAL_EDIT_STATE, items: [item] },
      {
        type: 'draft/update',
        changeId: item.changeId,
        patch: { edits: { [property]: after }, appendEdits: true },
      },
    ).items[0];
    expect(self?.changes.length === 1).toBe(isSaved);
  });

  it('미리보기로 확정한 배치만 화면 값과 비교하고, 그 밖의 편집은 작성 값과 비교한다', () => {
    const baseline = createBaseline(
      [
        { property: 'display', before: 'flex', beforeComputed: 'block' },
        { property: 'color', before: 'red', beforeComputed: 'blue' },
      ],
      [],
    );
    const item = createEditItem({ changes: [], baseline });
    const patched = (from: EditItem, patch: DraftPatch): EditItem =>
      editReducer(
        { ...INITIAL_EDIT_STATE, items: [from] },
        { type: 'draft/update', changeId: from.changeId, patch },
      ).items[0] as EditItem;
    const properties = (entry: EditItem) => entry.changes.map(({ property }) => property);
    const edits = { display: 'flex', color: 'red' };
    const confirmed = patched(item, { edits, appendEdits: true });
    expect(properties(confirmed)).toEqual(['display']);
    expect(properties(patched(item, { edits }))).toEqual([]);
    // 다른 속성을 고쳐도 남고, 그 속성을 직접 고치면 기존 비교로 돌아간다.
    const other = patched(confirmed, { edits: { width: '10px' } });
    expect(properties(other)).toEqual(['display', 'width']);
    const direct = patched(patched(other, { edits: { display: 'grid' } }), { edits });
    expect(properties(direct)).toEqual(['width']);
  });

  describe('다른 항목의 미리보기가 걸린 요소를 고른 항목', () => {
    const gaps = (beforeComputed: string) =>
      ['gap', 'row-gap', 'column-gap'].map((property) => ({
        property,
        before: '10px',
        beforeComputed,
      }));
    const place = { ...reactTarget, slotSelector: 'box' };
    const second = createEditItem({
      changeId: UUID_B,
      changes: [],
      reactTarget: place,
      baseline: createBaseline(gaps('20px'), []),
      layoutBaseline: createBaseline(gaps('10px'), []),
    });
    const confirmed = (
      from: EditItem,
      others: readonly EditItem[],
      ...values: readonly (readonly [string, string])[]
    ): EditItem =>
      values.reduce<EditItem>(
        (item, [property, value]) =>
          editReducer(
            { ...INITIAL_EDIT_STATE, items: [...others, item] },
            {
              type: 'draft/update',
              changeId: item.changeId,
              patch: { edits: { [property]: value }, appendEdits: true },
            },
          ).items.at(-1) as EditItem,
        from,
      );
    const savedOf = (item: EditItem) =>
      item.changes.map(({ property, after }) => [property, after]);
    const first = createEditItem({
      reactTarget: place,
      changes: [{ property: 'gap', before: '10px', beforeComputed: '10px', after: '20px' }],
    });

    it('앞 항목이 사라지면 처음 화면 값과, 남아 있으면 앞 항목의 값을 이기도록 저장한다', () => {
      expect(savedOf(confirmed(second, [], ['gap', '20px']))).toEqual([['gap', '20px']]);
      expect(savedOf(confirmed(second, [], ['gap', '10px']))).toEqual([]);
      expect(savedOf(confirmed(second, [first], ['gap', '10px']))).toEqual([['gap', '10px']]);
    });

    describe.each([
      ...ChangeStatusSchema.options.map((status) => ({
        name: status as string,
        fields: { status } as Partial<EditItem>,
        isGone: status === 'applied' || status === 'skipped',
      })),
      {
        name: '서버가 모르는 항목',
        fields: { status: 'pending', previewEnabled: false, unknownAfterSync: true } as const,
        isGone: true,
      },
      {
        name: '사용자가 끈 항목',
        fields: { status: 'pending', previewEnabled: false } as const,
        isGone: false,
      },
    ])('앞 항목의 상태 $name', ({ fields, isGone }) => {
      const kept = isGone ? [] : [['gap', '10px']];

      it('선택 요소를 처음 값으로 되돌린다', () => {
        const other = { ...first, ...fields };
        expect(savedOf(confirmed(second, [other], ['gap', '20px'], ['gap', '10px']))).toEqual(kept);
      });

      it('부모를 처음 값으로 되돌린다', () => {
        const parentTarget = { reactTarget: place, baseline: createBaseline(gaps('10px'), []) };
        const child = createEditItem({ changeId: UUID_B, changes: [], parentTarget });
        const others = [
          { ...first, ...fields },
          createEditItem({
            changes: [],
            parentTarget,
            parentChange: { reactTarget: place, changes: [...first.changes], affectedCount: 2 },
            ...fields,
          }),
        ];
        for (const other of others) {
          const items = ['20px', '10px'].reduce<readonly EditItem[]>(
            (current, value) =>
              editReducer(
                { ...INITIAL_EDIT_STATE, items: current },
                {
                  type: 'draft/update',
                  changeId: UUID_B,
                  patch: {
                    parent: { declarations: [{ property: 'gap', value }], affectedCount: 2 },
                  },
                },
              ).items,
            [other, child],
          );
          expect(
            (items.at(-1)?.parentChange?.changes ?? []).map(({ property, after }) => [
              property,
              after,
            ]),
          ).toEqual(kept);
        }
      });
    });

    it('간격을 방향마다 처음 값으로 되돌리면 앞서 확정한 gap 도 남지 않는다', () => {
      const steps = [
        ['gap', '20px'],
        ['column-gap', '10px'],
      ] as const;
      expect(savedOf(confirmed(second, [], ...steps))).toEqual(steps);
      expect(savedOf(confirmed(second, [], ...steps, ['row-gap', '10px']))).toEqual([]);
      expect(savedOf(confirmed(second, [], ...steps, ['row-gap', '4px']))).toEqual([
        ['row-gap', '4px'],
      ]);
    });
  });

  it('display 없이 방향이나 칸만 받아도 화면에 쓰이는 앞 값은 남긴다', () => {
    const grid = set(base, { display: 'grid', 'grid-template-columns': '1fr 1fr' });
    expect(valuesOf(set(grid, { 'flex-direction': 'column' }))).toContainEqual([
      'grid-template-columns',
      '1fr 1fr',
    ]);
    const flex = set(grid, { display: 'flex', 'flex-direction': 'column' });
    expect(valuesOf(flex)).toEqual([
      ['display', 'flex'],
      ['flex-direction', 'column'],
    ]);
  });

  it('stores nothing without the parent source', () => {
    expect(set(createEditItem({ changeId: UUID_A }), { gap: '4px' })).not.toHaveProperty(
      'parentChange',
    );
  });

  it('sends the parent change and takes over the revalidated parent source', () => {
    const item = set(base, { gap: '4px' });
    expect(draftInputOf(item)).toMatchObject({
      parentChange: { affectedCount: 2, changes: [{ property: 'gap', after: '4px' }] },
    });
    const pending = { ...item, status: 'pending' as const, serverId: 'server-1' };
    const verification = {
      confidence: 'ambiguous' as const,
      projectRoot: '/repo',
      rootResolutionSource: 'manual-binding' as const,
      originalLine: 1,
      originalColumn: 1,
      matchCount: 0,
    };
    const next = editReducer(
      { ...INITIAL_EDIT_STATE, items: [pending] },
      ws({
        type: 'change:revalidated',
        payload: {
          tabId: pending.tabId,
          updates: [
            {
              id: 'server-1',
              reactTarget: pending.reactTarget,
              warnings: [],
              parentResolution: {
                reactTarget: { ...reactTarget, slotSelector: 'moved' },
                verification,
              },
            },
          ],
        },
      }),
    ).items[0];
    expect(next?.parentChange).toMatchObject({
      reactTarget: { slotSelector: 'moved' },
      verification,
      affectedCount: 2,
    });
  });
});

describe('화면 크기·위치 요청 저장 (INT-20261225-011034)', () => {
  const request = {
    kind: 'responsive' as const,
    viewport: { maxWidth: 768 },
    declarations: [{ property: 'font-size', value: '14px' }],
    text: '768px 이하에서는 글자 14px',
  };
  const parentRequest = { ...request, target: 'parent' as const };
  const update = (item: EditItem, patch: DraftPatch): EditItem =>
    editReducer(
      { ...INITIAL_EDIT_STATE, items: [item] },
      { type: 'draft/update', changeId: UUID_A, patch },
    ).items[0]!;
  const parentTarget = {
    reactTarget: { ...testReactTarget, slotSelector: 'parent' },
    baseline: createBaseline([], []),
  };
  const saved = update(createEditItem({ styleRequest: request.text, parentTarget }), {
    structured: { requests: [request, parentRequest], parentCount: 3 },
  });

  it('부모 요청이 있을 때만 부모 위치를 함께 둔다', () => {
    expect(saved.structuredRequests).toEqual([request, parentRequest]);
    expect(saved.structuredParent).toEqual({
      reactTarget: parentTarget.reactTarget,
      affectedCount: 3,
    });
    const selfOnly = update(saved, { structured: { requests: [request] } });
    expect(selfOnly.structuredParent).toBeUndefined();
    const { parentTarget: _parent, ...orphan } = createEditItem();
    expect(
      update(orphan, { structured: { requests: [request, parentRequest], parentCount: 3 } }),
    ).toMatchObject({ structuredRequests: [request] });
  });

  it.each([
    ['문장을 고침', { styleRequest: '768px 이하에서는 글자 15px' }],
    ['상태를 바꿈', { pseudoState: 'hover' }],
    ['지움', { structured: null }],
  ] satisfies [string, DraftPatch][])('%s: 두 필드를 함께 지운다', (_name, patch) => {
    const next = draftInputOf(update(saved, patch));
    expect(next).not.toHaveProperty('structuredRequests');
    expect(next).not.toHaveProperty('structuredParent');
  });

  it('다른 값만 고치면 그대로 둔다', () => {
    const next = update(saved, { note: '메모', styleRequest: request.text });
    expect(next.structuredRequests).toHaveLength(2);
  });

  it('데몬이 찾은 부모 위치를 받는다', () => {
    const parentResolution = {
      reactTarget: { ...testReactTarget, slotSelector: 'resolved' },
      verification: { status: 'verified', matchedBy: 'debugSource' },
    };
    const next = editReducer(
      {
        ...INITIAL_EDIT_STATE,
        items: [{ ...saved, status: 'pending', serverId: 'server-1' }],
      },
      ws({
        type: 'change:revalidated',
        payload: {
          tabId: 101,
          updates: [
            { id: 'server-1', reactTarget: testReactTarget, warnings: [], parentResolution },
          ],
        },
      } as unknown as WsServerEvent),
    ).items[0];
    expect(next?.structuredParent).toMatchObject({
      reactTarget: { slotSelector: 'resolved' },
      affectedCount: 3,
    });
  });
});

describe('변수의 계산한 색 (INT-20261225-011039 FR-6)', () => {
  const BRAND = 'var(--brand)';
  const update = (item: EditItem, patch: DraftPatch): EditItem | undefined =>
    editReducer(
      { ...INITIAL_EDIT_STATE, items: [item] },
      { type: 'draft/update', changeId: item.changeId, patch },
    ).items[0];
  const colorsOf = (item: EditItem | undefined) =>
    Object.fromEntries(
      (item?.changes ?? []).map(({ property, afterTokenValue }) => [property, afterTokenValue]),
    );
  const both = confirmedPatchOf([
    { property: 'background-color', value: BRAND, tokenValue: 'rgb(1, 1, 1)' },
    { property: 'color', value: BRAND, tokenValue: 'rgb(2, 2, 2)' },
  ]);

  it('같은 변수라도 속성마다 따로 둔다', () => {
    const item = update(createEditItem(), both);
    expect(colorsOf(item)).toEqual({ 'background-color': 'rgb(1, 1, 1)', color: 'rgb(2, 2, 2)' });
    const next = update(item as EditItem, { edits: { color: 'red' } });
    expect(colorsOf(next)).toEqual({ 'background-color': 'rgb(1, 1, 1)', color: undefined });
  });

  it('값으로만 저장한 이전 항목도 읽는다', () => {
    const old = createEditItem({
      edits: { 'background-color': BRAND },
      tokenValues: { [BRAND]: 'rgb(9, 9, 9)' },
    });
    const patch = confirmedPatchOf([{ property: 'color', value: BRAND, tokenValue: 'red' }]);
    expect(colorsOf(update(old, patch))).toEqual({
      'background-color': 'rgb(9, 9, 9)',
      color: 'red',
    });
  });
});

describe('editReducer — draft selection state (INT-20261231-135323 AC-1·AC-3·E-1·E-2·E-3)', () => {
  const domMoveOf = (changeId: string, parentSelector: string, tabId = 101): EditItem =>
    createEditItem({
      changeId,
      tabId,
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
    });

  it('defaults added drafts to selected and keeps selection independent from previewEnabled (AC-1)', () => {
    const itemA = createEditItem({ changeId: UUID_A, previewEnabled: true });
    const added = editReducer(
      { ...INITIAL_EDIT_STATE, activeTabId: 101, unselectedDraftIds: [UUID_A] },
      { type: 'draft/add', item: itemA },
    );
    expect(added.unselectedDraftIds).toEqual([]);
    expect(isDraftSelected(added, added.items[0]!)).toBe(true);

    const previewOff = editReducer(added, {
      type: 'item/togglePreview',
      changeId: UUID_A,
      enabled: false,
    });
    expect(previewOff.items[0]?.previewEnabled).toBe(false);
    expect(previewOff.unselectedDraftIds).toEqual([]);

    const unselected = editReducer(previewOff, {
      type: 'draft/toggleSelect',
      changeId: UUID_A,
      selected: false,
    });
    expect(unselected.unselectedDraftIds).toEqual([UUID_A]);
    expect(unselected.items[0]?.previewEnabled).toBe(false);

    const reselected = editReducer(unselected, {
      type: 'draft/toggleSelect',
      changeId: UUID_A,
      selected: true,
    });
    expect(reselected.unselectedDraftIds).toEqual([]);
  });

  it('cascades unselect to later same-parent dom_move drafts and keeps different parents independent (AC-3·E-1)', () => {
    const UUID_C = '7d4e2f10-3b6c-4a8d-9e1f-2a3b4c5d6e7f';
    const UUID_D = '1a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d';
    const m1 = domMoveOf(UUID_A, '#list-a');
    const m2 = domMoveOf(UUID_B, '#list-a');
    const m3 = domMoveOf(UUID_C, '#list-a');
    const other = domMoveOf(UUID_D, '#list-b');
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [m1, m2, m3, other],
    };

    const unchecked = editReducer(state, {
      type: 'draft/toggleSelect',
      changeId: UUID_A,
      selected: false,
    });
    expect(unchecked.unselectedDraftIds).toEqual([UUID_A, UUID_B, UUID_C]);
    expect(selectSelectedSendable(unchecked, 101).map((item) => item.changeId)).toEqual([UUID_D]);

    // Blocked later move cannot be selected while preceding move is unselected.
    const blockedAttempt = editReducer(unchecked, {
      type: 'draft/toggleSelect',
      changeId: UUID_B,
      selected: true,
    });
    expect(blockedAttempt).toBe(unchecked);
  });

  it('handles draft/selectAll per tab and auto-checks unsendable draft once confirmed (E-3)', () => {
    const tab101Ready = createEditItem({ changeId: UUID_A, tabId: 101 });
    const tab101Unconfirmed = createEditItem({
      changeId: UUID_B,
      tabId: 101,
      instanceCount: 4,
      instanceConfirmed: false,
    });
    const tab102Ready = createEditItem({ changeId: 'tab-102', tabId: 102 });
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [tab101Ready, tab101Unconfirmed, tab102Ready],
    };

    const unselectedAll = editReducer(state, {
      type: 'draft/selectAll',
      tabId: 101,
      selected: false,
    });
    expect(unselectedAll.unselectedDraftIds).toEqual([UUID_A]);

    // Confirming the previously unsendable draft makes it selected automatically (E-3).
    const confirmed = editReducer(unselectedAll, {
      type: 'item/confirmInstance',
      changeId: UUID_B,
    });
    expect(isDraftSelected(confirmed, confirmed.items[1]!)).toBe(true);
    expect(selectSelectedSendable(confirmed, 101).map((item) => item.changeId)).toEqual([UUID_B]);

    const selectedAll = editReducer(confirmed, {
      type: 'draft/selectAll',
      tabId: 101,
      selected: true,
    });
    expect(selectedAll.unselectedDraftIds).toEqual([]);
  });

  it('cleans up unselectedDraftIds on send/success, item/remove, draft/resetTab, and domMove/historyUpdated (E-2)', () => {
    const m1 = domMoveOf('m1', '#list-a');
    const m2 = domMoveOf('m2', '#list-a');
    const styleA = createEditItem({ changeId: UUID_A, tabId: 101 });
    const styleB = createEditItem({ changeId: UUID_B, tabId: 101 });
    const state: EditState = {
      ...INITIAL_EDIT_STATE,
      activeTabId: 101,
      items: [m1, m2, styleA, styleB],
      unselectedDraftIds: [UUID_A, UUID_B, 'm1', 'm2'],
    };

    const afterSend = editReducer(state, {
      type: 'send/success',
      pairs: [{ fromId: UUID_A, toId: 'server-a', serverId: 'server-a' }],
    });
    expect(afterSend.unselectedDraftIds).toEqual([UUID_B, 'm1', 'm2']);

    const afterRemove = editReducer(afterSend, { type: 'item/remove', changeId: UUID_B });
    expect(afterRemove.unselectedDraftIds).toEqual(['m1', 'm2']);

    // E-2: Undo hides m2 and Redo restores it; while m1 stays unselected, m2 remains unselected.
    const afterUndo = editReducer(afterRemove, {
      type: 'domMove/historyUpdated',
      tabId: 101,
      undoCount: 1,
      redoCount: 1,
      revertedMoveId: 'm2',
    });
    expect(afterUndo.items.find((item) => item.changeId === 'm2')?.hiddenByUndo).toBe(true);

    const afterRedo = editReducer(afterUndo, {
      type: 'domMove/historyUpdated',
      tabId: 101,
      undoCount: 2,
      redoCount: 0,
      reappliedMoveId: 'm2',
    });
    const restoredM2 = afterRedo.items.find((item) => item.changeId === 'm2')!;
    expect(restoredM2.hiddenByUndo).toBe(false);
    expect(isDraftSelected(afterRedo, restoredM2)).toBe(false);

    const afterReset = editReducer(afterRedo, { type: 'draft/resetTab', tabId: 101 });
    expect(afterReset.unselectedDraftIds).toEqual([]);
  });
});
