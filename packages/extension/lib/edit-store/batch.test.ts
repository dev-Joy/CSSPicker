import type { PendingChange, PendingChangeDraftInput } from '@csspicker/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  deleteChange,
  forceRelease,
  releaseChanges,
  sendDrafts,
  undoItem,
  type BatchDeps,
  type DeleteOutcome,
  type PostOutcome,
  type ReleaseOutcome,
} from './batch';
import { UUID_A, UUID_B, createEditItem, createPendingChange } from '../testing/edit-item';

const createDeps = (overrides: Partial<BatchDeps> = {}): BatchDeps => ({
  postChanges: vi.fn(async (): Promise<PostOutcome> => ({ kind: 'ok', response: { changes: [] } })),
  deleteChange: vi.fn(async (): Promise<DeleteOutcome> => ({ kind: 'ok', deleted: true })),
  releaseChanges: vi.fn(async (): Promise<ReleaseOutcome> => ({
    kind: 'ok',
    releasedIds: [],
    notFoundIds: [],
  })),
  ...overrides,
});

const change = (clientChangeId: string, id: string): PendingChange =>
  createPendingChange({ clientChangeId, id });

describe('sendDrafts — B-01 clientChangeId pairing', () => {
  it('sends one POST with local ids and pairs the shuffled response by clientChangeId', async () => {
    const postChanges = vi.fn(
      async (_items: readonly PendingChangeDraftInput[]): Promise<PostOutcome> => ({
        kind: 'ok',
        response: { changes: [change(UUID_B, 'server-b'), change(UUID_A, 'server-a')] },
      }),
    );
    const deps = createDeps({ postChanges });

    const first = createEditItem({ changeId: UUID_A });
    const second = createEditItem({ changeId: UUID_B });
    const result = await sendDrafts(deps, [first, second]);

    expect(postChanges).toHaveBeenCalledTimes(1);
    const payload = postChanges.mock.calls[0]?.[0] as readonly { clientChangeId: string }[];
    expect(payload.map((item) => item.clientChangeId)).toEqual([UUID_A, UUID_B]);

    expect(result).toEqual({
      kind: 'ok',
      pairs: [
        { fromId: UUID_A, toId: 'server-a', serverId: 'server-a' },
        { fromId: UUID_B, toId: 'server-b', serverId: 'server-b' },
      ],
    });
  });

  it('pairs six drafts in one POST even when the response order is shuffled (AC-04)', async () => {
    const ids = Array.from(
      { length: 6 },
      (_, index) => `00000000-0000-4000-8000-00000000000${index}`,
    );
    const postChanges = vi.fn(
      async (inputs: readonly PendingChangeDraftInput[]): Promise<PostOutcome> => ({
        kind: 'ok',
        response: {
          changes: [...inputs]
            .reverse()
            .map((input) =>
              change(input.clientChangeId, `server-${input.clientChangeId.slice(-1)}`),
            ),
        },
      }),
    );
    const deps = createDeps({ postChanges });
    const drafts = ids.map((changeId) => createEditItem({ changeId }));

    const result = await sendDrafts(deps, drafts);

    expect(postChanges).toHaveBeenCalledTimes(1);
    const payload = postChanges.mock.calls[0]?.[0] as readonly { clientChangeId: string }[];
    expect(payload.map((item) => item.clientChangeId)).toEqual(ids);
    expect(result).toEqual({
      kind: 'ok',
      pairs: ids.map((id) => ({
        fromId: id,
        toId: `server-${id.slice(-1)}`,
        serverId: `server-${id.slice(-1)}`,
      })),
    });
  });

  it('reports partial responses without guessing missing ids', async () => {
    const deps = createDeps({
      postChanges: async () => ({
        kind: 'ok',
        response: { changes: [change(UUID_A, 'server-a')] },
      }),
    });
    const result = await sendDrafts(deps, [
      createEditItem({ changeId: UUID_A }),
      createEditItem({ changeId: UUID_B }),
    ]);

    expect(result.kind).toBe('partial');
    if (result.kind === 'partial') {
      expect(result.missingIds).toEqual([UUID_B]);
      expect(result.pairs.map((pair) => pair.fromId)).toEqual([UUID_A]);
    }
  });

  it('passes through 401 / 400 / network outcomes', async () => {
    const items = [createEditItem()];
    expect(
      await sendDrafts(
        createDeps({ postChanges: async () => ({ kind: 'pairing-required' }) }),
        items,
      ),
    ).toEqual({ kind: 'pairing-required' });
    expect(
      await sendDrafts(createDeps({ postChanges: async () => ({ kind: 'network' }) }), items),
    ).toEqual({ kind: 'network' });
    expect(
      await sendDrafts(
        createDeps({ postChanges: async () => ({ kind: 'invalid', issues: ['bad'] }) }),
        items,
      ),
    ).toEqual({ kind: 'invalid', issues: ['bad'] });
  });

  it('returns definitionLocationText from the response component chain', async () => {
    const withDefinition = createPendingChange({
      clientChangeId: UUID_A,
      id: 'server-a',
      reactTarget: {
        ...createPendingChange().reactTarget,
        componentChain: [
          {
            name: 'App',
            isUserCode: true,
            definitionLocation: {
              file: '/repo/src/App.tsx',
              line: 7,
              column: 2,
              source: 'debugSource',
            },
          },
        ],
      },
    });
    const deps = createDeps({
      postChanges: async () => ({ kind: 'ok', response: { changes: [withDefinition] } }),
    });
    const result = await sendDrafts(deps, [createEditItem({ changeId: UUID_A })]);
    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') {
      expect(result.pairs[0]?.definitionLocationText).toBe('/repo/src/App.tsx:7:2');
    }
  });

  it('carries daemon warnings onto the send pair (NEW-02)', async () => {
    const warned = createPendingChange({
      clientChangeId: UUID_A,
      id: 'server-a',
      warnings: [{ code: 'protected-area', message: '보호 영역' }],
    });
    const deps = createDeps({
      postChanges: async () => ({ kind: 'ok', response: { changes: [warned] } }),
    });

    const result = await sendDrafts(deps, [createEditItem({ changeId: UUID_A })]);
    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') {
      expect(result.pairs[0]?.warnings).toEqual([{ code: 'protected-area', message: '보호 영역' }]);
    }
  });

  it('carries daemon verification onto the send pair (FR-8 · AC-10)', async () => {
    const verification = {
      confidence: 'ambiguous' as const,
      projectRoot: '/home/proj',
      rootResolutionSource: 'port-process-cwd' as const,
      originalLine: 1,
      originalColumn: 1,
      matchCount: 0,
      reason: 'path-outside-project-root',
    };
    const blocked = createPendingChange({
      clientChangeId: UUID_A,
      id: 'server-a',
      verification,
    });
    const deps = createDeps({
      postChanges: async () => ({ kind: 'ok', response: { changes: [blocked] } }),
    });

    const result = await sendDrafts(deps, [createEditItem({ changeId: UUID_A })]);
    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') {
      expect(result.pairs[0]?.verification).toEqual(verification);
    }
  });

  it('propagates a 429 rate_limited outcome without pairing or retrying (FR-10 · AC-10)', async () => {
    const rateLimited: PostOutcome = {
      kind: 'rate_limited',
      reason: 'concurrency-limit',
      retryAfterMs: 1_000,
    };
    const postChanges = vi.fn(async (): Promise<PostOutcome> => rateLimited);
    const result = await sendDrafts(createDeps({ postChanges }), [
      createEditItem({ changeId: UUID_A }),
    ]);
    expect(result).toEqual(rateLimited);
    expect(postChanges).toHaveBeenCalledTimes(1);
  });

  it('does not call the daemon when there are no drafts', async () => {
    const postChanges = vi.fn(
      async (_items: readonly PendingChangeDraftInput[]): Promise<PostOutcome> => ({
        kind: 'ok',
        response: { changes: [] },
      }),
    );
    const result = await sendDrafts(createDeps({ postChanges }), []);
    expect(result).toEqual({ kind: 'ok', pairs: [] });
    expect(postChanges).not.toHaveBeenCalled();
  });
});

describe('undoItem / release', () => {
  it('deletes draft locally, DELETE pending and locks 409 as claimed', async () => {
    const deps = createDeps();
    expect(await undoItem(deps, createEditItem({ status: 'draft' }))).toEqual({ kind: 'local' });

    const okDeps = createDeps();
    expect(
      await undoItem(okDeps, createEditItem({ status: 'pending', serverId: 'server-1' })),
    ).toEqual({ kind: 'deleted' });
    expect(okDeps.deleteChange).toHaveBeenCalledWith('server-1');

    const claimedDeps = createDeps({
      deleteChange: async () => ({ kind: 'claimed' }),
    });
    expect(
      await undoItem(claimedDeps, createEditItem({ status: 'pending', serverId: 'server-1' })),
    ).toEqual({ kind: 'claimed' });
  });

  it('does not call DELETE for claimed items', async () => {
    const deps = createDeps();
    expect(
      await undoItem(deps, createEditItem({ status: 'claimed', serverId: 'server-1' })),
    ).toEqual({ kind: 'claimed' });
    expect(deps.deleteChange).not.toHaveBeenCalled();
  });

  it('wraps delete/release with empty id short-circuit', async () => {
    const deps = createDeps();
    expect(await deleteChange(deps, 'server-1')).toEqual({ kind: 'ok', deleted: true });
    expect(await releaseChanges(deps, [])).toEqual({
      kind: 'ok',
      releasedIds: [],
      notFoundIds: [],
    });
    expect(deps.releaseChanges).not.toHaveBeenCalled();

    const releaseDeps = createDeps({
      releaseChanges: async () => ({ kind: 'ok', releasedIds: ['s1'], notFoundIds: [] }),
    });
    expect(await forceRelease(releaseDeps, ['s1'])).toEqual({
      kind: 'ok',
      releasedIds: ['s1'],
      notFoundIds: [],
    });
  });
});
