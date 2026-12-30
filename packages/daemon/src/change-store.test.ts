import { describe, expect, it } from 'vitest';
import type { SourceAnchorVerification, WsServerEvent } from '@csspicker/shared';
import { createChangeStore } from './change-store.js';
import {
  domMovePendingChange,
  pendingChange,
  textChangePendingChange,
} from './testing/fixtures.js';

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
    const { claimed } = store.claim({ limit: 2 });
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
    expect(store.claim({ predicate: (x) => x.tabId === 2 }).claimed.map((x) => x.id)).toEqual([
      b.id,
    ]);
    expect(store.getByIds([a.id]).changes[0]?.status).toBe('pending');
  });

  it('claims only the given ids, applies limit, and skips non-pending ids', () => {
    const { store, events } = setup();
    const [a, b, c] = [pendingChange(), pendingChange(), pendingChange()];
    store.add([a, b, c]);
    events.length = 0;
    expect(
      store.claim({ ids: [b.id, c.id, 'missing'], limit: 1 }).claimed.map((x) => x.id),
    ).toEqual([b.id]);
    expect(store.claim({ ids: [b.id, c.id] }).claimed.map((x) => x.id)).toEqual([c.id]);
    expect(store.getByIds([a.id]).changes[0]?.status).toBe('pending');
    expect(store.claim({ ids: [a.id] }).claimed.map((x) => x.id)).toEqual([a.id]);
    expect(store.claim({ ids: [a.id] })).toEqual({ claimed: [] });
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
    const { claimToken } = store.claim({ limit: 1 });
    events.length = 0;
    const result = store.markApplied(
      [a.id, 'missing', a.id],
      [
        { id: b.id, reason: 'location ambiguous' },
        { id: a.id, reason: 'already applied' },
      ],
      { claimToken },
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
    const { claimToken } = store.claim({ limit: 1 });
    events.length = 0;
    expect(store.release([a.id, b.id, 'missing'], { claimToken })).toEqual({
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

describe('claimToken ownership and renew (INT-20261206-185959)', () => {
  const HEX_64 = /^[0-9a-f]{64}$/;

  const setupWithTokens = (
    options: { claimTimeoutMs?: number; maxPendingQueueSize?: number; realTokens?: boolean } = {},
  ) => {
    let clock = 0;
    let seq = 0;
    const events: WsServerEvent[] = [];
    const store = createChangeStore({
      claimTimeoutMs: options.claimTimeoutMs ?? 1_000,
      now: () => clock,
      emit: (event) => events.push(event),
      ...(options.maxPendingQueueSize === undefined
        ? {}
        : { maxPendingQueueSize: options.maxPendingQueueSize }),
      ...(options.realTokens === true
        ? {}
        : {
            generateClaimToken: () => {
              seq += 1;
              return `token-${seq}`;
            },
          }),
    });
    return {
      store,
      events,
      advance: (ms: number) => {
        clock += ms;
      },
      now: () => clock,
    };
  };

  it('issues a 64-char hex claimToken only when at least one item is claimed (AC-02)', () => {
    const { store } = setupWithTokens({ realTokens: true });
    store.add([pendingChange()]);
    const first = store.claim();
    expect(first.claimed).toHaveLength(1);
    expect(first.claimToken).toMatch(HEX_64);
    const empty = store.claim();
    expect(empty).toEqual({ claimed: [] });
    expect('claimToken' in empty).toBe(false);
  });

  it('does not expose the claimToken in snapshots or events', () => {
    const { store, events } = setupWithTokens();
    const a = pendingChange();
    store.add([a]);
    const { claimed, claimToken } = store.claim();
    expect(claimToken).toBe('token-1');
    expect(JSON.stringify(claimed)).not.toContain('token-1');
    expect(JSON.stringify(store.getByIds([a.id]))).not.toContain('token-1');
    expect(JSON.stringify(events)).not.toContain('token-1');
  });

  it('renew right before the timeout keeps the claim through sweep (AC-03)', () => {
    const { store, events, advance } = setupWithTokens({ claimTimeoutMs: 1_000 });
    const a = pendingChange();
    store.add([a]);
    const { claimToken } = store.claim();
    events.length = 0;
    advance(999);
    expect(store.renew([a.id], claimToken ?? '')).toEqual({
      renewedIds: [a.id],
      notFoundIds: [],
      renewedAt: 999,
    });
    advance(2);
    store.sweep();
    expect(events).toEqual([]);
    expect(store.getByIds([a.id]).changes[0]?.status).toBe('claimed');
    advance(998);
    store.sweep();
    expect(events).toEqual([{ type: 'change:released', payload: { ids: [a.id] } }]);
    expect(store.getByIds([a.id]).changes[0]?.status).toBe('pending');
  });

  it('allows renew after the timeout elapsed while sweep has not yet run', () => {
    const { store, advance } = setupWithTokens({ claimTimeoutMs: 1_000 });
    const a = pendingChange();
    store.add([a]);
    const { claimToken } = store.claim();
    advance(1_500);
    expect(store.renew([a.id], claimToken ?? '')).toMatchObject({ renewedIds: [a.id] });
    store.sweep();
    expect(store.getByIds([a.id]).changes[0]?.status).toBe('claimed');
  });

  it('rejects a wrong token on renew/markApplied/release without changing state (AC-04)', () => {
    const { store, events, advance } = setupWithTokens({ claimTimeoutMs: 1_000 });
    const a = pendingChange();
    store.add([a]);
    store.claim();
    events.length = 0;
    advance(500);
    const rejected = { rejected: 'claim-token-mismatch' };
    expect(store.renew([a.id], 'wrong')).toEqual(rejected);
    expect(store.markApplied([a.id], [], { claimToken: 'wrong' })).toEqual(rejected);
    expect(store.markApplied([], [{ id: a.id, reason: 'r' }], { claimToken: 'wrong' })).toEqual(
      rejected,
    );
    expect(store.release([a.id], { claimToken: 'wrong' })).toEqual(rejected);
    expect(store.getByIds([a.id]).changes[0]?.status).toBe('claimed');
    expect(events).toEqual([]);
    // 실패한 renew 는 claimedAt 을 바꾸지 않으므로 원래 만료 시각에 해제된다.
    advance(500);
    store.sweep();
    expect(events).toEqual([{ type: 'change:released', payload: { ids: [a.id] } }]);
  });

  it('treats a missing token as a mismatch for claimed items (FR-04)', () => {
    const { store } = setupWithTokens();
    const a = pendingChange();
    store.add([a]);
    store.claim();
    expect(store.markApplied([a.id])).toEqual({ rejected: 'claim-token-mismatch' });
    expect(store.release([a.id])).toEqual({ rejected: 'claim-token-mismatch' });
    expect(store.getByIds([a.id]).changes[0]?.status).toBe('claimed');
  });

  it('rejects a batch mixing items of different claims atomically (Q3)', () => {
    const { store, events } = setupWithTokens();
    const [a, b] = [pendingChange(), pendingChange()];
    store.add([a, b]);
    const first = store.claim({ ids: [a.id] });
    const second = store.claim({ ids: [b.id] });
    expect(first.claimToken).not.toBe(second.claimToken);
    events.length = 0;
    const rejected = { rejected: 'claim-token-mismatch' };
    expect(store.renew([a.id, b.id], first.claimToken ?? '')).toEqual(rejected);
    expect(store.markApplied([a.id, b.id], [], { claimToken: first.claimToken })).toEqual(rejected);
    expect(store.release([a.id, b.id], { claimToken: second.claimToken })).toEqual(rejected);
    expect(store.counts()).toEqual({ pendingCount: 0, claimedCount: 2 });
    expect(events).toEqual([]);
  });

  it('applies pending items without a token but rejects pending+claimed mixes (Q2)', () => {
    const { store } = setupWithTokens();
    const [a, b, c] = [pendingChange(), pendingChange(), pendingChange()];
    store.add([a, b, c]);
    store.claim({ ids: [c.id] });
    expect(store.markApplied([a.id])).toEqual({
      appliedIds: [a.id],
      skippedIds: [],
      notFoundIds: [],
    });
    expect(store.markApplied([b.id, c.id])).toEqual({ rejected: 'claim-token-mismatch' });
    expect(store.getByIds([b.id]).changes[0]?.status).toBe('pending');
  });

  it('force-releases claimed items without a token (Q1)', () => {
    const { store, events } = setupWithTokens();
    const a = pendingChange();
    store.add([a]);
    store.claim();
    events.length = 0;
    expect(store.release([a.id], { force: true })).toEqual({
      releasedIds: [a.id],
      notFoundIds: [],
    });
    expect(events).toEqual([{ type: 'change:released', payload: { ids: [a.id] } }]);
  });

  it('drops the token on every exit from claimed and issues a new one on re-claim (AC-05)', () => {
    const { store, advance } = setupWithTokens({ claimTimeoutMs: 1_000 });
    const [a, b] = [pendingChange(), pendingChange()];
    store.add([a, b]);
    const first = store.claim();
    // release → 이전 토큰으로 renew 불가(pending 이므로 notFound)
    expect(store.release([a.id], { claimToken: first.claimToken })).toMatchObject({
      releasedIds: [a.id],
    });
    expect(store.renew([a.id], first.claimToken ?? '')).toMatchObject({ notFoundIds: [a.id] });
    // sweep 만료
    advance(1_000);
    store.sweep();
    const second = store.claim();
    expect(second.claimToken).not.toBe(first.claimToken);
    expect(second.claimed.map((x) => x.id)).toEqual([a.id, b.id]);
    // 이전 토큰은 새 claim 에 대해 불일치
    expect(store.renew([a.id], first.claimToken ?? '')).toEqual({
      rejected: 'claim-token-mismatch',
    });
    expect(
      store.markApplied([a.id], [{ id: b.id, reason: 'r' }], { claimToken: second.claimToken }),
    ).toEqual({ appliedIds: [a.id], skippedIds: [b.id], notFoundIds: [] });
    // 종결 항목은 어떤 토큰으로도 renew 대상이 아니다
    expect(store.renew([a.id, b.id], second.claimToken ?? '')).toMatchObject({
      renewedIds: [],
      notFoundIds: [a.id, b.id],
    });
  });

  it('reports missing, pending and terminal ids as notFoundIds on renew without events (§7)', () => {
    const { store, events } = setupWithTokens();
    const [a, b, c] = [pendingChange(), pendingChange(), pendingChange()];
    store.add([a, b, c]);
    const { claimToken } = store.claim({ ids: [a.id, c.id] });
    store.markApplied([c.id], [], { claimToken });
    events.length = 0;
    expect(store.renew([a.id, a.id, b.id, c.id, 'missing'], claimToken ?? '')).toEqual({
      renewedIds: [a.id],
      notFoundIds: [b.id, c.id, 'missing'],
      renewedAt: 0,
    });
    expect(events).toEqual([]);
  });

  it('renews at the active queue cap without changing counts (FR-06)', () => {
    const { store } = setupWithTokens({ maxPendingQueueSize: 2 });
    const [a, b] = [pendingChange(), pendingChange()];
    expect(store.add([a, b])).toEqual({ added: true });
    const { claimToken } = store.claim();
    expect(store.add([pendingChange()])).toMatchObject({ added: false, reason: 'queue-full' });
    expect(store.renew([a.id, b.id], claimToken ?? '')).toMatchObject({
      renewedIds: [a.id, b.id],
    });
    expect(store.counts()).toEqual({ pendingCount: 0, claimedCount: 2 });
  });
});

describe('change-store updateResolution warnings and revalidation patch (INT-20261217-182318)', () => {
  const verification: SourceAnchorVerification = {
    confidence: 'ambiguous',
    rootResolutionSource: 'manual-binding',
    originalLine: 1,
    originalColumn: 1,
    matchCount: 0,
    reason: 'no-fingerprint-match',
  };

  it('replaces warnings, removes the key on empty array, and preserves on undefined', () => {
    const { store, events } = setup();
    const change = pendingChange({ warnings: [{ code: 'old', message: 'old' }] });
    store.add([change]);
    events.length = 0;
    const reactTarget = { ...change.reactTarget, slotSelector: 'button.updated' };

    expect(
      store.updateResolution(change.id, {
        reactTarget,
        verification,
        warnings: [{ code: 'new', message: 'new' }],
      }),
    ).toBe(true);
    let stored = store.getByIds([change.id]).changes[0];
    expect(stored?.reactTarget).toEqual(reactTarget);
    expect(stored?.verification).toEqual(verification);
    expect(stored?.warnings).toEqual([{ code: 'new', message: 'new' }]);

    expect(store.updateResolution(change.id, { reactTarget, warnings: [] })).toBe(true);
    stored = store.getByIds([change.id]).changes[0];
    expect(stored?.warnings).toBeUndefined();
    expect(stored !== undefined && 'warnings' in stored).toBe(false);
    // 기존 verification 은 undefined 인 patch 에서 유지된다
    expect(stored?.verification).toEqual(verification);

    expect(
      store.updateResolution(change.id, {
        reactTarget,
        warnings: [{ code: 'keep', message: 'keep' }],
      }),
    ).toBe(true);
    expect(store.updateResolution(change.id, { reactTarget })).toBe(true);
    stored = store.getByIds([change.id]).changes[0];
    expect(stored?.warnings).toEqual([{ code: 'keep', message: 'keep' }]);
    expect(events).toEqual([]);
  });

  it('updates styleReference only when the patch has one (INT-20261225-011037)', () => {
    const { store } = setup();
    const styleReference = {
      location: null,
      classTokens: [],
      groups: ['color' as const],
      tokens: [],
      previewed: false,
    };
    const change = pendingChange({ styleReference });
    store.add([change]);
    const location = { file: 'src/A.tsx', line: 1, column: 1, source: 'debugSource' as const };
    const { reactTarget } = change;
    store.updateResolution(change.id, {
      reactTarget,
      styleReference: { ...styleReference, location },
    });
    store.updateResolution(change.id, { reactTarget });
    expect(store.getByIds([change.id]).changes[0]).toMatchObject({ styleReference: { location } });
  });

  it('does not touch claimed state/claimToken, ignores terminal/missing items, and emits no events', () => {
    let seq = 0;
    const events: WsServerEvent[] = [];
    const store = createChangeStore({
      claimTimeoutMs: 1_000,
      emit: (event) => events.push(event),
      generateClaimToken: () => `token-${++seq}`,
    });
    const claimed = pendingChange({ tabId: 1 });
    const terminal = pendingChange({ tabId: 1 });
    const style = pendingChange({ tabId: 2, warnings: [{ code: 'old', message: 'old' }] });
    store.add([claimed, terminal, style]);
    const { claimToken } = store.claim({ ids: [claimed.id] });
    store.markApplied([terminal.id]);
    events.length = 0;
    const beforeTerminal = store.getByIds([terminal.id]).changes[0];
    const reactTarget = { ...claimed.reactTarget, slotSelector: 'button.claimed' };

    expect(store.updateResolution(claimed.id, { reactTarget, warnings: [] })).toBe(true);
    const updatedClaimed = store.getByIds([claimed.id]).changes[0];
    expect(updatedClaimed).toMatchObject({ status: 'claimed', reactTarget });
    expect(updatedClaimed?.warnings).toBeUndefined();
    expect(store.renew([claimed.id], claimToken ?? '')).toMatchObject({
      renewedIds: [claimed.id],
    });

    // style 변경에 mutation 이 와도 mutation 키가 추가되지 않는다
    const move = domMovePendingChange({ tabId: 2 });
    store.add([move]);
    events.length = 0;
    const styleBefore = store.getByIds([style.id]).changes[0];
    expect(
      store.updateResolution(style.id, {
        reactTarget: styleBefore?.reactTarget ?? reactTarget,
        mutation: move.mutation,
      }),
    ).toBe(true);
    const updatedStyle = store.getByIds([style.id]).changes[0];
    expect(updatedStyle !== undefined && 'mutation' in updatedStyle).toBe(false);

    // dom_move 는 mutation 을 교체한다
    const movedTarget = { ...move.reactTarget, slotSelector: 'ul > li.updated' };
    expect(
      store.updateResolution(move.id, {
        reactTarget: movedTarget,
        mutation: { ...move.mutation, listKeyHint: 'key-hint' },
      }),
    ).toBe(true);
    expect(store.getByIds([move.id]).changes[0]).toMatchObject({
      reactTarget: movedTarget,
      mutation: { ...move.mutation, listKeyHint: 'key-hint' },
    });

    // 종결·미존재 항목은 false + 불변
    expect(store.updateResolution(terminal.id, { reactTarget, warnings: [] })).toBe(false);
    expect(store.getByIds([terminal.id]).changes[0]).toEqual(beforeTerminal);
    expect(store.updateResolution('missing', { reactTarget })).toBe(false);
    expect(events).toEqual([]);
  });

  it('updates reactTarget, verification and warnings on text_change without adding style/move fields (INT-20261225-011038)', () => {
    const { store } = setup();
    const textItem = textChangePendingChange({
      warnings: [{ code: 'sourcemap-unresolved', message: 'old' }],
    });
    store.add([textItem]);
    const nextTarget = { ...textItem.reactTarget, slotSelector: 'button.primary' };
    const verification = {
      confidence: 'exact' as const,
      rootResolutionSource: 'manual-binding' as const,
      projectRoot: '/work/app',
      resolvedFile: '/work/app/src/components/Button.tsx',
      resolvedRelativeFile: 'src/components/Button.tsx',
      originalLine: 42,
      originalColumn: 5,
      resolvedLine: 42,
      resolvedColumn: 5,
      lineDelta: 0,
      matchCount: 1,
    };
    expect(
      store.updateResolution(textItem.id, {
        reactTarget: nextTarget,
        verification,
        warnings: [],
      }),
    ).toBe(true);
    const updated = store.getByIds([textItem.id]).changes[0];
    expect(updated).toMatchObject({
      kind: 'text_change',
      reactTarget: nextTarget,
      verification,
      textChange: textItem.textChange,
    });
    expect(updated?.warnings).toBeUndefined();
    expect(updated !== undefined && 'mutation' in updated).toBe(false);
    expect(updated !== undefined && 'parentChange' in updated).toBe(false);
  });
});
