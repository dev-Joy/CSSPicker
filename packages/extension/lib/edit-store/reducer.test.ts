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
