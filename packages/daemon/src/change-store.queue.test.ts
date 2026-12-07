import { describe, expect, it } from 'vitest';
import { MAX_PENDING_QUEUE_SIZE, OUTSIDE_ROOT_TTL_MS, type WsServerEvent } from '@csspicker/shared';
import { createChangeStore } from './change-store.js';
import { pendingChange } from './testing/fixtures.js';

type StoreSetup = {
  store: ReturnType<typeof createChangeStore>;
  events: WsServerEvent[];
  advance: (ms: number) => void;
};

const setup = (options: { maxPendingQueueSize?: number } = {}): StoreSetup => {
  let clock = 1_000;
  const events: WsServerEvent[] = [];
  const store = createChangeStore({
    claimTimeoutMs: 1_000,
    retentionMs: 60_000,
    now: () => clock,
    emit: (event) => events.push(event),
    ...options,
  });
  return {
    store,
    events,
    advance: (ms) => {
      clock += ms;
    },
  };
};

const blocked = (id: string): ReturnType<typeof pendingChange> =>
  pendingChange({
    id,
    verification: {
      confidence: 'ambiguous',
      projectRoot: '/p',
      rootResolutionSource: 'manual-binding',
      originalLine: 1,
      originalColumn: 1,
      matchCount: 0,
      reason: 'path-outside-project-root',
    },
  });

const plain = (id: string): ReturnType<typeof pendingChange> => pendingChange({ id });

describe('createChangeStore queue cap + outside-root TTL (FR-05 · AC-05)', () => {
  it('accepts exactly 1000 pending items and rejects the next batch atomically', () => {
    const { store, events } = setup();
    const first = Array.from({ length: MAX_PENDING_QUEUE_SIZE }, (_, index) => plain(`c-${index}`));
    expect(store.add(first)).toEqual({ added: true });
    expect(store.counts()).toEqual({ pendingCount: 1_000, claimedCount: 0 });

    events.length = 0;
    const result = store.add([plain('overflow')]);
    expect(result).toEqual({ added: false, reason: 'queue-full', retryAfterMs: 5_000 });
    expect(store.counts().pendingCount).toBe(1_000);
    expect(store.getByIds(['overflow']).notFoundIds).toEqual(['overflow']);
    expect(events).toEqual([]);
  });

  it('counts claimed items toward the cap', () => {
    const { store } = setup();
    store.add(
      Array.from({ length: MAX_PENDING_QUEUE_SIZE - 2 }, (_, index) => plain(`c-${index}`)),
    );
    store.add([plain('last')]);
    store.claim({ limit: 700 });
    expect(store.counts()).toEqual({ pendingCount: 299, claimedCount: 700 });
    expect(store.add([plain('fits')])).toEqual({ added: true });
    expect(store.add([plain('overflow')])).toMatchObject({ added: false, reason: 'queue-full' });
  });

  it('evicts only as many outside-root items as needed, oldest first', () => {
    const { store, advance } = setup();
    const blockedIds = ['b-old', 'b-mid', 'b-new'];
    store.add([blocked('b-old')]);
    advance(1);
    store.add([blocked('b-mid')]);
    advance(1);
    store.add([blocked('b-new')]);
    advance(1);
    store.add(Array.from({ length: 997 }, (_, index) => plain(`c-${index}`)));
    expect(store.counts().pendingCount).toBe(1_000);

    expect(store.add([plain('x-1'), plain('x-2')])).toEqual({ added: true });
    expect(store.getByIds(blockedIds).notFoundIds).toEqual(['b-old', 'b-mid']);
    expect(store.getByIds(['b-new']).changes).toHaveLength(1);
    expect(store.counts().pendingCount).toBe(1_000);
  });

  it('rejects the whole batch without deleting anything when eviction cannot free enough room', () => {
    const { store } = setup();
    store.add([blocked('only-blocked')]);
    store.add(Array.from({ length: 999 }, (_, index) => plain(`c-${index}`)));
    const before = store.counts();

    const result = store.add([plain('x-1'), plain('x-2')]);
    expect(result).toEqual({ added: false, reason: 'queue-full', retryAfterMs: 5_000 });
    expect(store.counts()).toEqual(before);
    expect(store.getByIds(['only-blocked', 'x-1', 'x-2']).changes.map((x) => x.id)).toEqual([
      'only-blocked',
    ]);
  });

  it('does not evict claimed outside-root items', () => {
    const { store } = setup();
    store.add([blocked('b-claimed')]);
    store.claim({ ids: ['b-claimed'] });
    store.add(Array.from({ length: 999 }, (_, index) => plain(`c-${index}`)));
    expect(store.add([plain('x-1')])).toMatchObject({ added: false, reason: 'queue-full' });
    expect(store.counts()).toEqual({ pendingCount: 999, claimedCount: 1 });
  });

  it('sweeps outside-root blocked items after the 10 minute TTL only', () => {
    const { store, advance } = setup();
    store.add([blocked('b'), plain('p')]);
    advance(OUTSIDE_ROOT_TTL_MS - 1);
    store.sweep();
    expect(store.getByIds(['b', 'p']).changes).toHaveLength(2);

    advance(1);
    store.sweep();
    expect(store.getByIds(['b']).notFoundIds).toEqual(['b']);
    expect(store.getByIds(['p']).changes).toHaveLength(1);
  });
});
