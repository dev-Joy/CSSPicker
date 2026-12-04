import { describe, expect, it } from 'vitest';
import type { WsServerEvent } from '@csspicker/shared';
import { createChangeStore } from './change-store.js';
import { pendingChange } from './testing/fixtures.js';

const setup = (claimTimeoutMs = 1_000, retentionMs = 5_000) => {
  let clock = 0;
  const events: WsServerEvent[] = [];
  const store = createChangeStore({
    claimTimeoutMs,
    retentionMs,
    now: () => clock,
    emit: (event) => events.push(event),
  });
  return {
    store,
    events,
    advance: (ms: number) => {
      clock += ms;
    },
  };
};

describe('createChangeStore', () => {
  it('adds changes and emits change:pending grouped by tabId', () => {
    const { store, events } = setup();
    const a = pendingChange({ tabId: 101 });
    const b = pendingChange({ tabId: 102 });
    const c = pendingChange({ tabId: 101 });
    const d = pendingChange({ tabId: undefined });
    store.add([a, b, c, d]);
    expect(events).toEqual([
      { type: 'change:pending', payload: { ids: [a.id, c.id], tabId: 101 } },
      { type: 'change:pending', payload: { ids: [b.id], tabId: 102 } },
      { type: 'change:pending', payload: { ids: [d.id] } },
    ]);
    expect(store.counts()).toEqual({ pendingCount: 4, claimedCount: 0 });
  });

  it('lists pending with limit and claims only returned items', () => {
    const { store, events } = setup();
    const [a, b, c] = [pendingChange(), pendingChange(), pendingChange()];
    store.add([a, b, c]);
    events.length = 0;
    const claimed = store.claim({ limit: 2 });
    expect(claimed.map((x) => [x.id, x.status])).toEqual([
      [a.id, 'claimed'],
      [b.id, 'claimed'],
    ]);
    expect(events).toEqual([
      { type: 'change:claimed', payload: { ids: [a.id, b.id], tabId: 101 } },
    ]);
    expect(store.listPending().map((x) => x.id)).toEqual([c.id]);
    expect(store.listPending({ includeClaimed: true }).map((x) => x.id)).toEqual([
      a.id,
      b.id,
      c.id,
    ]);
    expect(store.counts()).toEqual({ pendingCount: 1, claimedCount: 2 });
  });

  it('applies the predicate before claiming', () => {
    const { store } = setup();
    const a = pendingChange({ tabId: 1 });
    const b = pendingChange({ tabId: 2 });
    store.add([a, b]);
    expect(store.claim({ predicate: (x) => x.tabId === 2 }).map((x) => x.id)).toEqual([b.id]);
    expect(store.getByIds([a.id]).changes[0]?.status).toBe('pending');
  });

  it('claims only the given ids, applies limit, and skips non-pending ids', () => {
    const { store, events } = setup();
    const [a, b, c] = [pendingChange(), pendingChange(), pendingChange()];
    store.add([a, b, c]);
    events.length = 0;
    expect(store.claim({ ids: [b.id, c.id, 'missing'], limit: 1 }).map((x) => x.id)).toEqual([
      b.id,
    ]);
    expect(store.claim({ ids: [b.id, c.id] }).map((x) => x.id)).toEqual([c.id]);
    expect(store.getByIds([a.id]).changes[0]?.status).toBe('pending');
    expect(store.claim({ ids: [a.id] }).map((x) => x.id)).toEqual([a.id]);
    expect(store.claim({ ids: [a.id] })).toEqual([]);
  });

  it('listPending never transitions state', () => {
    const { store, events } = setup();
    const [a, b] = [pendingChange(), pendingChange()];
    store.add([a, b]);
    events.length = 0;
    expect(store.listPending({ limit: 1 }).map((x) => [x.id, x.status])).toEqual([
      [a.id, 'pending'],
    ]);
    expect(store.listPending().map((x) => [x.id, x.status])).toEqual([
      [a.id, 'pending'],
      [b.id, 'pending'],
    ]);
    expect(events).toEqual([]);
  });

  it('marks applied/skipped from pending or claimed and reports notFoundIds', () => {
    const { store, events } = setup();
    const [a, b, c] = [pendingChange({ tabId: 7 }), pendingChange({ tabId: 8 }), pendingChange()];
    store.add([a, b, c]);
    store.claim({ limit: 1 });
    events.length = 0;
    const result = store.markApplied(
      [a.id, 'missing', a.id],
      [
        { id: b.id, reason: 'location ambiguous' },
        { id: a.id, reason: 'already applied' },
      ],
    );
    expect(result).toEqual({ appliedIds: [a.id], skippedIds: [b.id], notFoundIds: ['missing'] });
    expect(store.getByIds([b.id]).changes[0]).toMatchObject({
      status: 'skipped',
      skipReason: 'location ambiguous',
    });
    expect(events).toEqual([
      { type: 'change:applied', payload: { ids: [a.id], tabId: 7 } },
      {
        type: 'change:skipped',
        payload: { items: [{ id: b.id, reason: 'location ambiguous', tabId: 8 }] },
      },
    ]);
    // 종결 상태 재전이 금지
    expect(store.markApplied([a.id, b.id])).toEqual({
      appliedIds: [],
      skippedIds: [],
      notFoundIds: [a.id, b.id],
    });
  });

  it('treats ids: [] as a no-op', () => {
    const { store, events } = setup();
    expect(store.markApplied([])).toEqual({ appliedIds: [], skippedIds: [], notFoundIds: [] });
    expect(events).toEqual([]);
  });

  it('releases claimed items idempotently', () => {
    const { store, events } = setup();
    const [a, b] = [pendingChange(), pendingChange()];
    store.add([a, b]);
    store.claim({ limit: 1 });
    events.length = 0;
    expect(store.release([a.id, b.id, 'missing'])).toEqual({
      releasedIds: [a.id],
      notFoundIds: [b.id, 'missing'],
    });
    expect(events).toEqual([{ type: 'change:released', payload: { ids: [a.id] } }]);
    expect(store.release([a.id])).toEqual({ releasedIds: [], notFoundIds: [a.id] });
    expect(store.counts()).toEqual({ pendingCount: 2, claimedCount: 0 });
  });

  it('deletes pending only; claimed is a conflict; terminal or missing is not-found', () => {
    const { store } = setup();
    const [a, b, c] = [pendingChange(), pendingChange(), pendingChange()];
    store.add([a, b, c]);
    store.claim({ limit: 1 });
    store.markApplied([c.id]);
    expect(store.remove(a.id)).toBe('conflict');
    expect(store.remove(c.id)).toBe('not-found');
    expect(store.remove('missing')).toBe('not-found');
    expect(store.remove(b.id)).toBe('deleted');
    expect(store.getByIds([b.id]).notFoundIds).toEqual([b.id]);
  });

  it('returns claimed items to pending after the claim timeout', () => {
    const { store, events, advance } = setup(1_000);
    const a = pendingChange();
    store.add([a]);
    store.claim();
    events.length = 0;
    advance(999);
    store.sweep();
    expect(events).toEqual([]);
    advance(1);
    store.sweep();
    expect(events).toEqual([{ type: 'change:released', payload: { ids: [a.id] } }]);
    expect(store.getByIds([a.id]).changes[0]?.status).toBe('pending');
  });

  it('keeps terminal records for the retention period then removes them', () => {
    const { store, advance } = setup(1_000, 5_000);
    const a = pendingChange();
    store.add([a]);
    store.markApplied([a.id]);
    advance(4_999);
    store.sweep();
    expect(store.getByIds([a.id]).changes).toHaveLength(1);
    advance(1);
    store.sweep();
    expect(store.getByIds([a.id]).notFoundIds).toEqual([a.id]);
  });

  it('returns copies so callers cannot mutate stored state', () => {
    const { store } = setup();
    const a = pendingChange();
    store.add([a]);
    const [listed] = store.listPending();
    if (listed !== undefined) {
      listed.status = 'applied';
    }
    expect(store.getByIds([a.id]).changes[0]?.status).toBe('pending');
    store.dispose();
    expect(store.counts()).toEqual({ pendingCount: 0, claimedCount: 0 });
  });
});
