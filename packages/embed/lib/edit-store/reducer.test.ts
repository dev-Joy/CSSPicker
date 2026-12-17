import type { WsServerEvent } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { editReducer } from './reducer';
import { INITIAL_EDIT_STATE, type EditState } from './types';
import { UUID_A, UUID_B, createEditItem } from '../testing/edit-item';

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
