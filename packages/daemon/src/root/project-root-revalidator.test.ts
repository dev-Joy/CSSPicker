import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PendingResponseSchema,
  PostChangesResponseSchema,
  isDomMovePendingChange,
  type ChangeRevalidatedItem,
  type PendingChange,
  type WsServerEvent,
} from '@csspicker/shared';
import { createAnchorResultCache } from '../cache/anchor-result-cache.js';
import { createChangeStore, type ChangeStore } from '../change-store.js';
import { nodeFsDeps } from '../fs-deps.js';
import { createLogger } from '../logger.js';
import { createChangePipeline } from '../pipeline/change-pipeline.js';
import { createManualBindingStore, type ManualBindingStore } from '../root/manual-bindings.js';
import { createProjectRootRevalidator } from './project-root-revalidator.js';
import { createProjectRootResolver } from './project-root-resolver.js';
import { startTestDaemon, type TestDaemon, type WsClient } from '../testing/daemon-harness.js';
import { domMoveDraftInput, draftInput } from '../testing/fixtures.js';

// INT-20261217-182318 AC-07 — 바인딩 변경 시 기존 pending/claimed 항목 재검증.

const BUTTON_TSX = [
  "import { cx } from './cx';",
  '',
  'export function Button() {',
  '  return (',
  '    <div className="wrapper">',
  '      <button',
  '        className="btn primary"',
  '        type="button"',
  '      >',
  '        Save',
  '      </button>',
  '    </div>',
  '  );',
  '}',
  '',
].join('\n');

const FINGERPRINT = {
  ownerComponentName: 'Button',
  jsxTagHint: 'button',
  staticClassTokens: ['btn'],
  textSnippet: 'Save',
};

const makeProject = (base: string, name: string): { root: string; file: string } => {
  const root = join(base, name);
  mkdirSync(join(root, '.git'), { recursive: true });
  writeFileSync(join(root, 'package.json'), '{}');
  const file = join(root, 'src', 'components', 'Button.tsx');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, BUTTON_TSX);
  return { root: realpathSync(root), file: realpathSync(file) };
};

const draftAtFile = (
  origin: string,
  overrides: Parameters<typeof draftInput>[0] = {},
): ReturnType<typeof draftInput> => {
  const base = draftInput({ origin, tabId: 101, ...overrides });
  return {
    ...base,
    reactTarget: {
      ...base.reactTarget,
      location: {
        file: 'src/components/Button.tsx',
        line: 6,
        column: 3,
        source: 'debugSource',
      },
      componentChain: [{ name: 'Button', isUserCode: true }],
      fingerprint: FINGERPRINT,
    },
  };
};

describe('createProjectRootRevalidator integration (AC-07)', () => {
  let base: string;
  let daemonHome: string;
  let project: { root: string; file: string };
  let manual: ManualBindingStore;
  let store: ChangeStore;
  let events: WsServerEvent[];
  let anchors: ReturnType<typeof createAnchorResultCache>;
  let revalidator: ReturnType<typeof createProjectRootRevalidator>;
  const logs: string[] = [];

  beforeEach(async () => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-revalidator-')));
    daemonHome = join(base, 'daemon-home');
    project = makeProject(base, 'project');
    events = [];
    logs.length = 0;
    anchors = createAnchorResultCache();
    manual = await createManualBindingStore({
      homeDir: daemonHome,
      fs: nodeFsDeps,
      logger: createLogger({ sink: () => {} }),
    });
    store = createChangeStore({
      claimTimeoutMs: 60_000,
      emit: (event) => events.push(event),
      generateClaimToken: () => 'claim-token-1',
    });
    const resolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => null,
      fs: nodeFsDeps,
      homeDir: daemonHome,
      runtime: 'darwin',
    });
    const pipeline = createChangePipeline({
      resolution: {
        sourceMap: { resolve: async () => null },
        rootResolver: resolver,
        anchors,
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });
    revalidator = createProjectRootRevalidator({
      manual,
      store,
      pipeline,
      emit: (event) => events.push(event),
      anchors,
      logger: createLogger({ sink: (line) => logs.push(line) }),
    });
  });

  afterEach(async () => {
    revalidator.dispose();
    await revalidator.idle();
    store.dispose();
    rmSync(base, { recursive: true, force: true });
  });

  it('revalidates pending/claimed items on bind and delete without re-registering or auto-sending', async () => {
    const origin = 'http://localhost:5173';
    const pipeline = createChangePipeline({
      resolution: {
        sourceMap: { resolve: async () => null },
        rootResolver: createProjectRootResolver({
          manual,
          cwdQuery: async () => null,
          fs: nodeFsDeps,
          homeDir: daemonHome,
          runtime: 'darwin',
        }),
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });
    const pending = await pipeline.process(
      draftAtFile(origin, {
        warnings: [
          { code: 'react-fiber-not-found', message: 'keep me' },
          { code: 'definition-location-unresolved', message: 'stale' },
        ],
      }),
    );
    const claimed = await pipeline.process(draftAtFile(origin, { tabId: 102 }));
    const terminal = await pipeline.process(draftAtFile(origin, { tabId: 103 }));
    const otherOrigin = await pipeline.process(
      draftAtFile('http://localhost:5174', { tabId: 201 }),
    );
    expect(pending.verification?.rootResolutionSource).toBe('unresolved');
    expect(pending.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();

    store.add([pending, claimed, terminal, otherOrigin]);
    const { claimToken } = store.claim({ ids: [claimed.id] });
    store.markApplied([terminal.id]);
    const terminalBefore = store.getByIds([terminal.id]).changes[0];
    const otherBefore = store.getByIds([otherOrigin.id]).changes[0];
    events.length = 0;

    await manual.set(origin, project.root);
    await revalidator.idle();

    const updatedPending = store.getByIds([pending.id]).changes[0];
    expect(updatedPending?.status).toBe('pending');
    expect(updatedPending?.verification).toMatchObject({
      confidence: 'exact',
      projectRoot: project.root,
      rootResolutionSource: 'manual-binding',
    });
    expect(updatedPending?.warnings).toEqual([
      { code: 'react-fiber-not-found', message: 'keep me' },
    ]);
    expect(updatedPending?.reactTarget.componentChain[0]?.definitionLocation).toMatchObject({
      file: 'src/components/Button.tsx',
      line: 3,
    });

    const updatedClaimed = store.getByIds([claimed.id]).changes[0];
    expect(updatedClaimed?.status).toBe('claimed');
    expect(updatedClaimed?.verification).toMatchObject({
      projectRoot: project.root,
      rootResolutionSource: 'manual-binding',
    });
    // claimToken 은 변경되지 않는다
    expect(store.renew([claimed.id], claimToken ?? '')).toMatchObject({
      renewedIds: [claimed.id],
    });

    // 종결·타 Origin 항목은 불변, 재등록/추가 없음
    expect(store.getByIds([terminal.id]).changes[0]).toEqual(terminalBefore);
    expect(store.getByIds([otherOrigin.id]).changes[0]).toEqual(otherBefore);
    expect(store.counts()).toEqual({ pendingCount: 2, claimedCount: 1 });

    // change:revalidated 만 발행(tab 그룹), 재등록/전송 이벤트 없음
    expect(events.every((event) => event.type === 'change:revalidated')).toBe(true);
    const grouped = events.filter(
      (event): event is Extract<WsServerEvent, { type: 'change:revalidated' }> =>
        event.type === 'change:revalidated',
    );
    expect(grouped.map((event) => event.payload.tabId)).toEqual([101, 102]);
    const allUpdatedIds = grouped.flatMap((event) =>
      event.payload.updates.map((item: ChangeRevalidatedItem) => item.id),
    );
    expect(allUpdatedIds.sort()).toEqual([pending.id, claimed.id].sort());
    expect(allUpdatedIds).not.toContain(terminal.id);
    expect(allUpdatedIds).not.toContain(otherOrigin.id);
    for (const event of grouped) {
      for (const item of event.payload.updates) {
        expect(item.warnings).toBeDefined();
        expect(item.verification?.rootResolutionSource).toBe('manual-binding');
      }
    }

    // DELETE → unresolved 복귀 재검증
    events.length = 0;
    await manual.delete(origin);
    await revalidator.idle();
    const afterDelete = store.getByIds([pending.id]).changes[0];
    expect(afterDelete?.verification).toMatchObject({
      confidence: 'ambiguous',
      rootResolutionSource: 'unresolved',
    });
    expect(afterDelete?.verification?.projectRoot).toBeUndefined();
    expect(afterDelete?.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();
    expect(afterDelete?.warnings).toEqual([{ code: 'react-fiber-not-found', message: 'keep me' }]);
    const deleteEvent = events.find(
      (event): event is Extract<WsServerEvent, { type: 'change:revalidated' }> =>
        event.type === 'change:revalidated' && event.payload.tabId === 101,
    );
    expect(deleteEvent?.payload.updates[0]?.verification?.rootResolutionSource).toBe('unresolved');
  });

  it('updates dom_move mutation coordinates during revalidation', async () => {
    const origin = 'http://localhost:5175';
    const pipeline = createChangePipeline({
      resolution: {
        sourceMap: { resolve: async () => null },
        rootResolver: createProjectRootResolver({
          manual,
          cwdQuery: async () => null,
          fs: nodeFsDeps,
          homeDir: daemonHome,
          runtime: 'darwin',
        }),
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });
    const move = await pipeline.process(
      domMoveDraftInput({
        origin,
        tabId: 301,
        mutation: {
          movedElementSource: {
            file: project.file,
            line: 6,
            column: 3,
            source: 'debugSource',
          },
          referenceElementSource: null,
        },
      }),
    );
    expect(isDomMovePendingChange(move)).toBe(true);
    if (!isDomMovePendingChange(move)) {
      return;
    }
    expect(move.mutation.movedElementSource?.file).toBe(project.file);
    store.add([move]);
    events.length = 0;

    await manual.set(origin, project.root);
    await revalidator.idle();

    const updated = store.getByIds([move.id]).changes[0];
    expect(
      updated && 'mutation' in updated ? updated.mutation.movedElementSource?.file : null,
    ).toBe('src/components/Button.tsx');
    const event = events.find(
      (entry): entry is Extract<WsServerEvent, { type: 'change:revalidated' }> =>
        entry.type === 'change:revalidated',
    );
    expect(event?.payload.updates[0]?.mutation?.movedElementSource?.file).toBe(
      'src/components/Button.tsx',
    );
  });

  it('revalidates only the scheduled origin and absorbs null/errors', async () => {
    const failing = createChangePipeline({
      resolution: {
        sourceMap: { resolve: async () => null },
        rootResolver: {
          resolve: async () => {
            throw new Error('boom');
          },
          inspect: async () => ({ resolution: { source: 'unresolved' }, candidates: [] }),
          invalidate: () => {},
        },
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });
    const change = draftAtFile('http://localhost:5176');
    const pending = {
      ...change,
      id: 'p-1',
      createdAt: new Date(0).toISOString(),
      status: 'pending' as const,
      origin: 'http://127.0.0.1:5176',
    };
    const originEvents: WsServerEvent[] = [];
    const fakeStore: Pick<ChangeStore, 'listPending' | 'updateResolution'> = {
      listPending: () => [pending],
      updateResolution: vi.fn(() => true),
    };
    const fakeManual: Pick<ManualBindingStore, 'onChange'> = {
      onChange: () => () => {},
    };
    const fakeRevalidator = createProjectRootRevalidator({
      manual: fakeManual,
      store: fakeStore,
      pipeline: failing,
      emit: (event) => originEvents.push(event),
      logger: createLogger({ sink: () => {} }),
    });
    fakeRevalidator.schedule('http://localhost:5176');
    await fakeRevalidator.idle();
    expect(fakeStore.updateResolution).not.toHaveBeenCalled();
    expect(originEvents).toEqual([]);
    fakeRevalidator.dispose();
  });

  it('stores the re-resolved styleReference but keeps it out of WS events (INT-20261225-011037)', async () => {
    const origin = 'http://localhost:5173';
    const draft = draftAtFile(origin, {
      styleReference: {
        location: { file: project.file, line: 3, column: 1, source: 'debugSource' },
        classTokens: [],
        groups: ['color'],
        tokens: [],
        previewed: false,
      },
    });
    const change = await createChangePipeline().process(draft);
    store.add([change]);
    events.length = 0;
    await manual.set(origin, project.root);
    await revalidator.idle();
    expect(store.getByIds([change.id]).changes[0]).toMatchObject({
      styleReference: { location: { file: 'src/components/Button.tsx' } },
    });
    expect(events.map((event) => event.type)).toContain('change:revalidated');
    expect(JSON.stringify(events)).not.toContain('styleReference');
  });

  it('stores the re-resolved parent and sends it as parentResolution (INT-20261225-011031)', async () => {
    const origin = 'http://localhost:5173';
    const base = draftAtFile(origin);
    const parentChange = {
      reactTarget: base.reactTarget,
      changes: [{ property: 'gap', before: null, beforeComputed: 'normal', after: '10px' }],
      affectedCount: 2,
    };
    const change = await createChangePipeline().process({ ...base, parentChange });
    store.add([change]);
    events.length = 0;
    await manual.set(origin, project.root);
    await revalidator.idle();
    const resolved = {
      reactTarget: { location: { file: 'src/components/Button.tsx' } },
      verification: { projectRoot: project.root },
    };
    expect(store.getByIds([change.id]).changes[0]).toMatchObject({
      parentChange: { ...resolved, changes: parentChange.changes, affectedCount: 2 },
    });
    const event = events.find(({ type }) => type === 'change:revalidated');
    expect(event).toMatchObject({ payload: { updates: [{ parentResolution: resolved }] } });
    expect(JSON.stringify(event)).not.toContain('affectedCount');
  });

  it.each([false, true])(
    'moves structuredParent through the same parentResolution (with parentChange: %s, INT-20261225-011034)',
    async (both) => {
      const origin = 'http://localhost:5173';
      const base = draftAtFile(origin);
      const parent = { reactTarget: base.reactTarget, affectedCount: 2 };
      const change = await createChangePipeline().process({
        ...base,
        structuredRequests: [
          {
            kind: 'responsive',
            target: 'parent',
            viewport: { device: 'mobile' },
            declarations: [{ property: 'display', value: 'flex' }],
            text: '모바일에서는 세로로',
          },
        ],
        structuredParent: parent,
        ...(both
          ? {
              parentChange: {
                ...parent,
                changes: [
                  { property: 'gap', before: null, beforeComputed: 'normal', after: '1px' },
                ],
              },
            }
          : {}),
      });
      store.add([change]);
      events.length = 0;
      await manual.set(origin, project.root);
      await revalidator.idle();
      const resolved = {
        reactTarget: { location: { file: 'src/components/Button.tsx' } },
        verification: { projectRoot: project.root },
      };
      const stored = store.getByIds([change.id]).changes[0];
      expect(stored).toMatchObject({
        structuredParent: { ...resolved, affectedCount: 2 },
        ...(both ? { parentChange: { ...resolved, changes: [{ after: '1px' }] } } : {}),
      });
      expect('parentChange' in stored!).toBe(both);
      expect(events.find(({ type }) => type === 'change:revalidated')).toMatchObject({
        payload: { updates: [{ parentResolution: resolved }] },
      });
    },
  );
});

describe('createProjectRootRevalidator scheduling (serial · coalescing · dispose)', () => {
  const makePending = (id: string, origin: string): PendingChange => {
    const base = draftInput({ origin });
    return {
      ...base,
      id,
      createdAt: new Date(0).toISOString(),
      status: 'pending',
      origin,
    };
  };

  it('serializes per origin, coalesces dirty schedules, and keeps other origins independent', async () => {
    let listener: ((originKey: string) => void) | undefined;
    const manual: Pick<ManualBindingStore, 'onChange'> = {
      onChange: (next) => {
        listener = next;
        return () => {
          listener = undefined;
        };
      },
    };
    const changes = [
      makePending('a', 'http://127.0.0.1:5173'),
      makePending('b', 'http://127.0.0.1:5173'),
      makePending('c', 'http://127.0.0.1:5174'),
    ];
    const store: Pick<ChangeStore, 'listPending' | 'updateResolution'> = {
      listPending: () => changes,
      updateResolution: vi.fn(() => true),
    };
    const started: string[] = [];
    let releaseFirst: (() => void) | undefined;
    const revalidate = vi.fn(async (change: PendingChange) => {
      started.push(change.id);
      if (change.id === 'a' && started.filter((id) => id === 'a').length === 1) {
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }
      return { reactTarget: change.reactTarget, warnings: [] };
    });
    const emit = vi.fn();
    const revalidator = createProjectRootRevalidator({
      manual,
      store,
      pipeline: { revalidate },
      emit,
    });
    expect(listener).toBeDefined();

    listener?.('http://localhost:5173');
    await vi.waitFor(() => expect(revalidate).toHaveBeenCalledTimes(1));
    // 동일 normalized origin 으로 여러 번 예약해도 실행 중 1회로 코얼레싱된다
    listener?.('http://127.0.0.1:5173');
    listener?.('http://localhost:5173');
    // 다른 origin 은 독립적으로 즉시 실행된다
    listener?.('http://localhost:5174');
    await vi.waitFor(() => expect(started).toContain('c'));
    expect(started).toEqual(['a', 'c']);

    releaseFirst?.();
    await revalidator.idle();
    expect(revalidate).toHaveBeenCalledTimes(5);
    expect(started).toEqual(['a', 'c', 'b', 'a', 'b']);
    expect(emit).toHaveBeenCalledTimes(3);
    revalidator.dispose();
  });

  it('clears anchors once per non-empty run, skips empty lists, and swallows pipeline errors', async () => {
    const manual: Pick<ManualBindingStore, 'onChange'> = {
      onChange: () => () => {},
    };
    const item = makePending('a', 'http://127.0.0.1:5173');
    let items: PendingChange[] = [];
    const store: Pick<ChangeStore, 'listPending' | 'updateResolution'> = {
      listPending: () => items,
      updateResolution: vi.fn(() => true),
    };
    const clear = vi.fn();
    const logger = { warn: vi.fn() };
    const emit = vi.fn();
    const revalidate = vi.fn(async (change: PendingChange) => ({
      reactTarget: change.reactTarget,
      warnings: [],
    }));
    const revalidator = createProjectRootRevalidator({
      manual,
      store,
      pipeline: { revalidate },
      emit,
      anchors: { clear },
      logger,
    });

    revalidator.schedule('http://localhost:5173');
    await revalidator.idle();
    expect(clear).not.toHaveBeenCalled();
    expect(revalidate).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();

    items = [item];
    revalidator.schedule('http://localhost:5173');
    await revalidator.idle();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(revalidate).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledTimes(1);
    const event = emit.mock.calls[0]?.[0] as WsServerEvent | undefined;
    expect(event).toMatchObject({
      type: 'change:revalidated',
      payload: { updates: [{ id: 'a', warnings: [] }] },
    });

    revalidate.mockRejectedValueOnce(new Error('boom'));
    revalidator.schedule('http://localhost:5173');
    await revalidator.idle();
    expect(logger.warn).toHaveBeenCalled();
    expect(emit).toHaveBeenCalledTimes(1);
    revalidator.dispose();
  });

  it('unsubscribes and ignores schedules after dispose', async () => {
    const unsubscribe = vi.fn();
    const manual: Pick<ManualBindingStore, 'onChange'> = {
      onChange: () => unsubscribe,
    };
    const listPending = vi.fn(() => []);
    const revalidator = createProjectRootRevalidator({
      manual,
      store: { listPending, updateResolution: vi.fn(() => true) },
      pipeline: { revalidate: vi.fn(async () => null) },
      emit: vi.fn(),
    });
    revalidator.dispose();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    revalidator.schedule('http://localhost:5173');
    await revalidator.idle();
    expect(listPending).not.toHaveBeenCalled();
  });
});

describe('project root revalidation daemon integration (AC-07)', () => {
  let daemon: TestDaemon | undefined;
  let ws: WsClient | undefined;
  afterEach(async () => {
    ws?.close();
    ws = undefined;
    await daemon?.stop();
    daemon = undefined;
  });

  it('POST /project-roots/bind revalidates existing unresolved items and broadcasts change:revalidated', async () => {
    daemon = await startTestDaemon();
    const project = makeProject(daemon.homeDir, 'project');
    const origin = 'http://localhost:5173';
    const post = await daemon.json('POST', '/changes', {
      items: [draftAtFile(origin)],
    });
    expect(post.status).toBe(200);
    const created = PostChangesResponseSchema.parse(post.json()).changes[0];
    expect(created?.verification).toMatchObject({
      rootResolutionSource: 'unresolved',
    });
    expect(created?.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();

    ws = await daemon.connectWs();
    const bind = await daemon.json('POST', '/project-roots/bind', {
      origin,
      projectRoot: project.root,
    });
    expect(bind.status).toBe(200);
    const event = await ws.waitFor((entry) => entry.type === 'change:revalidated');
    expect(event.type).toBe('change:revalidated');
    if (event.type !== 'change:revalidated') {
      return;
    }
    expect(event.payload.tabId).toBe(101);
    expect(event.payload.updates).toHaveLength(1);
    const update = event.payload.updates[0];
    expect(update?.id).toBe(created?.id);
    expect(update?.verification).toMatchObject({
      projectRoot: project.root,
      rootResolutionSource: 'manual-binding',
    });
    expect(update?.warnings).toEqual([]);
    expect(update?.reactTarget.componentChain[0]?.definitionLocation).toMatchObject({
      file: 'src/components/Button.tsx',
      line: 3,
    });

    const pendingResponse = await daemon.request({ path: '/changes/pending' });
    const pendingBody = PendingResponseSchema.parse(pendingResponse.json());
    expect(pendingBody.changes).toHaveLength(1);
    expect(pendingBody.changes[0]).toMatchObject({
      id: created?.id,
      status: 'pending',
      verification: {
        projectRoot: project.root,
        rootResolutionSource: 'manual-binding',
      },
    });
    expect(pendingBody.changes[0]?.reactTarget.componentChain[0]?.definitionLocation).toBeDefined();
    expect(ws.events.every((entry) => entry.type === 'change:revalidated')).toBe(true);

    // DELETE → unresolved 복귀 재검증 + 추가 이벤트
    const del = await daemon.request({
      method: 'DELETE',
      path: `/project-roots?origin=${encodeURIComponent(origin)}`,
    });
    expect(del.json()).toEqual({ deleted: true });
    const unresolvedEvent = await ws.waitFor(
      (entry) =>
        entry.type === 'change:revalidated' &&
        entry.payload.updates.some(
          (item) =>
            item.id === created?.id && item.verification?.rootResolutionSource === 'unresolved',
        ),
    );
    expect(unresolvedEvent.type).toBe('change:revalidated');
  });
});
