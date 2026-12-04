import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AppliedResponseSchema,
  DeleteChangeResponseSchema,
  GetChangesResponseSchema,
  InvalidRequestErrorSchema,
  PendingResponseSchema,
  PostChangesResponseSchema,
  ReleaseResponseSchema,
  type PendingChange,
  type PendingChangeDraftInput,
} from '@csspicker/shared';
import { startTestDaemon, type TestDaemon, type WsClient } from '../testing/daemon-harness.js';
import { draftInput } from '../testing/fixtures.js';

// AC-05 큐·엔드포인트·WS·멀티탭 통합 테스트
describe('/changes endpoints (AC-05)', () => {
  let daemon: TestDaemon | undefined;
  let ws: WsClient | undefined;
  afterEach(async () => {
    ws?.close();
    ws = undefined;
    await daemon?.stop();
    daemon = undefined;
  });

  const post = async (d: TestDaemon, items: unknown[]): Promise<PendingChange[]> => {
    const res = await d.json('POST', '/changes', { items });
    expect(res.status).toBe(200);
    return PostChangesResponseSchema.parse(res.json()).changes;
  };

  it('POST /changes stores pending items, echoes clientChangeId and preserves tabId/origin/pageUrl', async () => {
    daemon = await startTestDaemon();
    ws = await daemon.connectWs();
    const a = draftInput({
      tabId: 101,
      origin: 'http://localhost:3000',
      pageUrl: 'http://localhost:3000/a',
    });
    const b = draftInput({
      tabId: 102,
      origin: 'http://[::1]:5173',
      pageUrl: 'http://[::1]:5173/b?x=1',
    });
    const c = draftInput({
      tabId: undefined,
      origin: 'https://Dev.Example.com',
      rawCss: 'color: red',
      changes: [],
    });
    const changes = await post(daemon, [a, b, c]);

    // 응답 순서 비보장: 섞은 뒤 clientChangeId 로만 짝짓는다.
    const shuffled = [...changes].reverse();
    const byClientId = new Map(shuffled.map((change) => [change.clientChangeId, change]));
    for (const [input, origin] of [
      [a, 'http://127.0.0.1:3000'],
      [b, 'http://127.0.0.1:5173'],
      [c, 'https://dev.example.com:443'],
    ] as const) {
      const stored = byClientId.get(input.clientChangeId);
      expect(stored).toMatchObject({ status: 'pending', origin, pageUrl: input.pageUrl });
      expect(stored?.tabId).toBe(input.tabId);
      expect(stored?.id).toMatch(/^[0-9a-f-]{36}$/);
    }
    await ws.waitFor((e) => e.type === 'change:pending' && e.payload.tabId === 101);
    await ws.waitFor((e) => e.type === 'change:pending' && e.payload.tabId === 102);

    const pending = PendingResponseSchema.parse(
      (await daemon.request({ path: '/changes/pending' })).json(),
    );
    expect(pending.changes.map((x) => x.clientChangeId).sort()).toEqual(
      [a.clientChangeId, b.clientChangeId, c.clientChangeId].sort(),
    );
    expect(pending.warnings).toEqual([
      expect.objectContaining({ code: 'workspace-root-not-provided' }),
    ]);
  });

  it('POST /changes rejects duplicate clientChangeId, missing clientChangeId and invalid bodies with 400', async () => {
    daemon = await startTestDaemon();
    const id = randomUUID();
    const cases: Array<[string, string]> = [
      [
        'duplicate',
        JSON.stringify({
          items: [draftInput({ clientChangeId: id }), draftInput({ clientChangeId: id })],
        }),
      ],
      ['missing', JSON.stringify({ items: [{ ...draftInput(), clientChangeId: undefined }] })],
      ['empty change', JSON.stringify({ items: [draftInput({ changes: [] })] })],
      ['not json', '{oops'],
      ['wrong shape', JSON.stringify({ items: 'nope' })],
    ];
    for (const [, body] of cases) {
      const res = await daemon.request({ method: 'POST', path: '/changes', body });
      expect(res.status).toBe(400);
      expect(InvalidRequestErrorSchema.parse(res.json()).error).toBe('invalid-request');
    }
    expect(
      PendingResponseSchema.parse((await daemon.request({ path: '/changes/pending' })).json())
        .changes,
    ).toEqual([]);
  });

  it('POST /changes rejects bodies over 1MB', async () => {
    daemon = await startTestDaemon();
    const res = await daemon.request({
      method: 'POST',
      path: '/changes',
      body: JSON.stringify({ items: [draftInput({ note: 'x'.repeat(1024 * 1024) })] }),
    });
    expect(res.status).toBe(400);
  });

  it('GET /changes/pending?claim=true claims items and emits change:claimed', async () => {
    daemon = await startTestDaemon();
    ws = await daemon.connectWs();
    const [first, second] = await post(daemon, [
      draftInput({ tabId: 5 }),
      draftInput({ tabId: 5 }),
    ]);
    const claimRes = await daemon.request({
      path: '/changes/pending?claim=true&limit=1',
    });
    const claimed = PendingResponseSchema.parse(claimRes.json());
    expect(claimed.changes.map((x) => [x.id, x.status])).toEqual([[first?.id, 'claimed']]);
    expect(claimed.warnings?.map((w) => w.code)).toEqual(['workspace-root-not-provided']);
    await expect(ws.waitFor((e) => e.type === 'change:claimed')).resolves.toEqual({
      type: 'change:claimed',
      payload: { ids: [first?.id], tabId: 5 },
    });
    const rest = PendingResponseSchema.parse(
      (await daemon.request({ path: '/changes/pending' })).json(),
    );
    expect(rest.changes.map((x) => x.id)).toEqual([second?.id]);
    const resync = PendingResponseSchema.parse(
      (await daemon.request({ path: '/changes/pending?includeClaimed=true' })).json(),
    );
    expect(resync.changes.map((x) => x.id)).toEqual([first?.id, second?.id]);
  });

  it('GET /changes/pending validates its query', async () => {
    daemon = await startTestDaemon();
    for (const query of ['limit=0', 'limit=abc', 'claim=yes', 'includeClaimed=1']) {
      expect((await daemon.request({ path: `/changes/pending?${query}` })).status).toBe(400);
    }
  });

  it('POST /changes/applied applies/skips, emits events, reports notFoundIds and accepts ids: []', async () => {
    daemon = await startTestDaemon();
    ws = await daemon.connectWs();
    const [a, b] = await post(daemon, [draftInput({ tabId: 101 }), draftInput({ tabId: 102 })]);
    await daemon.request({ path: '/changes/pending?claim=true&limit=1' });

    const noop = await daemon.json('POST', '/changes/applied', { ids: [] });
    expect(noop.status).toBe(200);
    expect(AppliedResponseSchema.parse(noop.json())).toEqual({
      appliedIds: [],
      skippedIds: [],
      notFoundIds: [],
    });

    const res = await daemon.json('POST', '/changes/applied', {
      ids: [a?.id, 'missing'],
      skipped: [{ id: b?.id, reason: 'location ambiguous' }],
    });
    expect(AppliedResponseSchema.parse(res.json())).toEqual({
      appliedIds: [a?.id],
      skippedIds: [b?.id],
      notFoundIds: ['missing'],
    });
    await expect(ws.waitFor((e) => e.type === 'change:applied')).resolves.toEqual({
      type: 'change:applied',
      payload: { ids: [a?.id], tabId: 101 },
    });
    await expect(ws.waitFor((e) => e.type === 'change:skipped')).resolves.toEqual({
      type: 'change:skipped',
      payload: { items: [{ id: b?.id, reason: 'location ambiguous', tabId: 102 }] },
    });

    // 종결 항목은 재전이 불가 → notFoundIds
    const again = AppliedResponseSchema.parse(
      (await daemon.json('POST', '/changes/applied', { ids: [a?.id] })).json(),
    );
    expect(again.notFoundIds).toEqual([a?.id]);
    expect((await daemon.json('POST', '/changes/applied', { ids: 'x' })).status).toBe(400);
  });

  it('POST /changes/release returns claimed items to pending idempotently and emits change:released', async () => {
    daemon = await startTestDaemon();
    ws = await daemon.connectWs();
    const [a] = await post(daemon, [draftInput()]);
    await daemon.request({ path: '/changes/pending?claim=true' });
    const first = ReleaseResponseSchema.parse(
      (await daemon.json('POST', '/changes/release', { ids: [a?.id] })).json(),
    );
    expect(first).toEqual({ releasedIds: [a?.id], notFoundIds: [] });
    await expect(ws.waitFor((e) => e.type === 'change:released')).resolves.toEqual({
      type: 'change:released',
      payload: { ids: [a?.id] },
    });
    const second = ReleaseResponseSchema.parse(
      (await daemon.json('POST', '/changes/release', { ids: [a?.id] })).json(),
    );
    expect(second).toEqual({ releasedIds: [], notFoundIds: [a?.id] });
    const pending = PendingResponseSchema.parse(
      (await daemon.request({ path: '/changes/pending' })).json(),
    );
    expect(pending.changes[0]?.status).toBe('pending');
    expect((await daemon.json('POST', '/changes/release', {})).status).toBe(400);
  });

  it('returns claimed items to pending after the claim timeout and emits change:released', async () => {
    daemon = await startTestDaemon({ claimTimeoutMs: 50, deps: { sweepIntervalMs: 10 } });
    ws = await daemon.connectWs();
    const [a] = await post(daemon, [draftInput()]);
    await daemon.request({ path: '/changes/pending?claim=true' });
    await expect(ws.waitFor((e) => e.type === 'change:released', 2_000)).resolves.toEqual({
      type: 'change:released',
      payload: { ids: [a?.id] },
    });
    const pending = PendingResponseSchema.parse(
      (await daemon.request({ path: '/changes/pending' })).json(),
    );
    expect(pending.changes.map((x) => [x.id, x.status])).toEqual([[a?.id, 'pending']]);
  });

  it('DELETE /changes/:id deletes pending, answers 409 for claimed and deleted:false otherwise', async () => {
    daemon = await startTestDaemon();
    const [a, b] = await post(daemon, [draftInput(), draftInput()]);
    await daemon.request({ path: '/changes/pending?claim=true&limit=1' });
    const conflict = await daemon.request({ method: 'DELETE', path: `/changes/${a?.id}` });
    expect(conflict.status).toBe(409);
    expect(DeleteChangeResponseSchema.parse(conflict.json())).toEqual({ deleted: false });
    const ok = await daemon.request({ method: 'DELETE', path: `/changes/${b?.id}` });
    expect(ok.status).toBe(200);
    expect(ok.json()).toEqual({ deleted: true });
    const missing = await daemon.request({ method: 'DELETE', path: `/changes/${b?.id}` });
    expect(missing.json()).toEqual({ deleted: false });
  });

  it('GET /changes?ids= returns terminal records and notFoundIds', async () => {
    daemon = await startTestDaemon();
    const [a, b] = await post(daemon, [draftInput(), draftInput()]);
    await daemon.json('POST', '/changes/applied', {
      ids: [a?.id],
      skipped: [{ id: b?.id, reason: 'r' }],
    });
    const res = GetChangesResponseSchema.parse(
      (await daemon.request({ path: `/changes?ids=${a?.id},${b?.id},gone` })).json(),
    );
    expect(res.changes.map((x) => [x.id, x.status, x.skipReason])).toEqual([
      [a?.id, 'applied', undefined],
      [b?.id, 'skipped', 'r'],
    ]);
    expect(res.notFoundIds).toEqual(['gone']);
    expect((await daemon.request({ path: '/changes' })).status).toBe(400);
  });
});

// AC-09 · spec §6.6.5 — workspaceRoot 격리(필터 → limit → claim) 통합 테스트
describe('GET /changes/pending workspaceRoot isolation (AC-09)', () => {
  const BUTTON_TSX = [
    'export function Button() {',
    '  return (',
    '    <div>',
    '      <button className="btn">Save</button>',
    '    </div>',
    '  );',
    '}',
    '',
  ].join('\n');

  let base: string;
  let projectA: string;
  let projectB: string;
  let daemon: TestDaemon | undefined;
  let ws: WsClient | undefined;

  const makeProject = (name: string): string => {
    const root = join(base, name);
    mkdirSync(join(root, 'src', 'components'), { recursive: true });
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name }));
    writeFileSync(join(root, 'src', 'components', 'Button.tsx'), BUTTON_TSX);
    return root;
  };

  afterEach(async () => {
    ws?.close();
    ws = undefined;
    await daemon?.stop();
    daemon = undefined;
    rmSync(base, { recursive: true, force: true });
  });

  const item = (origin: string, file = 'src/components/Button.tsx'): PendingChangeDraftInput => {
    const input = draftInput({ origin, pageUrl: `${origin}/` });
    return {
      ...input,
      reactTarget: {
        ...input.reactTarget,
        location: { file, line: 4, column: 7, source: 'debugSource' },
      },
    };
  };

  const post = async (d: TestDaemon, items: unknown[]): Promise<PendingChange[]> => {
    const res = await d.json('POST', '/changes', { items });
    expect(res.status).toBe(200);
    return PostChangesResponseSchema.parse(res.json()).changes;
  };

  const pending = async (d: TestDaemon, query: string) => {
    const res = await d.request({ path: `/changes/pending${query}` });
    expect(res.status).toBe(200);
    return PendingResponseSchema.parse(res.json());
  };

  const setup = async (): Promise<TestDaemon> => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-ac09-')));
    projectA = makeProject('project-a');
    projectB = makeProject('project-b');
    const d = await startTestDaemon();
    for (const [origin, projectRoot] of [
      ['http://localhost:3000', projectA],
      ['http://localhost:5173', projectB],
    ] as const) {
      expect((await d.json('PUT', '/project-roots', { origin, projectRoot })).status).toBe(200);
    }
    return d;
  };

  it('claims only project A items; project B stays pending and absent from the response', async () => {
    daemon = await setup();
    ws = await daemon.connectWs();
    const [b1, a1, b2, a2] = await post(daemon, [
      item('http://localhost:5173'),
      item('http://localhost:3000'),
      item('http://localhost:5173'),
      item('http://127.0.0.1:3000'),
    ]);
    expect(a1?.verification).toMatchObject({
      confidence: 'exact',
      projectRoot: projectA,
      rootResolutionSource: 'manual-binding',
      resolvedRelativeFile: 'src/components/Button.tsx',
    });
    expect(b1?.verification).toMatchObject({ projectRoot: projectB, confidence: 'exact' });

    const claimed = await pending(
      daemon,
      `?workspaceRoot=${encodeURIComponent(projectA)}&claim=true`,
    );
    expect(claimed.changes.map((x) => [x.id, x.status])).toEqual([
      [a1?.id, 'claimed'],
      [a2?.id, 'claimed'],
    ]);
    expect(claimed.warnings).toBeUndefined();
    const event = await ws.waitFor((e) => e.type === 'change:claimed');
    expect(event.type === 'change:claimed' ? [...event.payload.ids].sort() : []).toEqual(
      [a1?.id, a2?.id].sort(),
    );

    const status = GetChangesResponseSchema.parse(
      (await daemon.request({ path: `/changes?ids=${b1?.id},${b2?.id}` })).json(),
    );
    expect(status.changes.map((x) => x.status)).toEqual(['pending', 'pending']);
    expect(
      (await pending(daemon, `?workspaceRoot=${encodeURIComponent(projectB)}`)).changes.map(
        (x) => x.id,
      ),
    ).toEqual([b1?.id, b2?.id]);
    // A 로 다시 조회하면 claim 된 A 만 includeClaimed 로 보인다(B 는 끝까지 제외)
    expect(
      (
        await pending(daemon, `?workspaceRoot=${encodeURIComponent(projectA)}&includeClaimed=true`)
      ).changes.map((x) => x.id),
    ).toEqual([a1?.id, a2?.id]);
  });

  it('applies limit after the isolation filter (filter → limit → claim)', async () => {
    daemon = await setup();
    const [b1, a1, a2] = await post(daemon, [
      item('http://localhost:5173'),
      item('http://localhost:3000'),
      item('http://localhost:3000'),
    ]);
    const first = await pending(
      daemon,
      `?workspaceRoot=${encodeURIComponent(projectA)}&limit=1&claim=true`,
    );
    expect(first.changes.map((x) => [x.id, x.status])).toEqual([[a1?.id, 'claimed']]);
    const rest = await pending(daemon, '');
    expect(rest.changes.map((x) => x.id)).toEqual([b1?.id, a2?.id]);
    expect(rest.warnings?.map((w) => w.code)).toEqual(['workspace-root-not-provided']);
  });

  it('cross-confirms unresolved items under workspaceRoot, re-verifies the anchor and persists it', async () => {
    daemon = await setup();
    // 바인딩 없는 Origin + cwd 조회 null → projectRoot 미확정
    const [inside, outside] = await post(daemon, [
      item('http://localhost:4000'),
      item('http://localhost:4000', 'src/components/Missing.tsx'),
    ]);
    expect(inside?.verification).toMatchObject({ rootResolutionSource: 'unresolved' });

    const result = await pending(
      daemon,
      `?workspaceRoot=${encodeURIComponent(projectA)}&claim=true`,
    );
    expect(result.changes.map((x) => x.id)).toEqual([inside?.id]);
    expect(result.changes[0]?.verification).toMatchObject({
      confidence: 'exact',
      projectRoot: projectA,
      rootResolutionSource: 'workspace-root-cross-check',
      resolvedFile: join(projectA, 'src', 'components', 'Button.tsx'),
    });
    const stored = GetChangesResponseSchema.parse(
      (await daemon.request({ path: `/changes?ids=${inside?.id},${outside?.id}` })).json(),
    ).changes;
    expect(stored[0]).toMatchObject({
      status: 'claimed',
      verification: { rootResolutionSource: 'workspace-root-cross-check' },
    });
    expect(stored[1]).toMatchObject({
      status: 'pending',
      verification: { rootResolutionSource: 'unresolved' },
    });
  });

  it('does not pin an ambiguous cross-check to the queried root (same relative path in A and B)', async () => {
    daemon = await setup();
    writeFileSync(join(projectA, 'src', 'App.tsx'), 'export const App = () => <main />;\n');
    writeFileSync(join(projectB, 'src', 'App.tsx'), BUTTON_TSX);
    const [change] = await post(daemon, [item('http://localhost:4000', 'src/App.tsx')]);
    expect(change?.verification).toMatchObject({ rootResolutionSource: 'unresolved' });

    const fromA = await pending(
      daemon,
      `?workspaceRoot=${encodeURIComponent(projectA)}&claim=true`,
    );
    expect(fromA.changes).toEqual([]);
    const unchanged = GetChangesResponseSchema.parse(
      (await daemon.request({ path: `/changes?ids=${change?.id}` })).json(),
    ).changes[0];
    expect(unchanged).toEqual(change);

    const fromB = await pending(
      daemon,
      `?workspaceRoot=${encodeURIComponent(projectB)}&claim=true`,
    );
    expect(fromB.changes.map((x) => [x.id, x.status])).toEqual([[change?.id, 'claimed']]);
    expect(fromB.changes[0]?.verification).toMatchObject({
      confidence: 'exact',
      projectRoot: projectB,
      rootResolutionSource: 'workspace-root-cross-check',
    });
  });

  it('POST /changes attaches the real anchor verification and syncs file:line:column (anchored)', async () => {
    daemon = await setup();
    const drifted = item('http://localhost:3000');
    const [change] = await post(daemon, [
      {
        ...drifted,
        reactTarget: {
          ...drifted.reactTarget,
          location: {
            file: 'webpack://_N_E/./src/components/Button.tsx',
            line: 2,
            column: 1,
            source: 'debugSource',
          },
        },
      },
    ]);
    expect(change?.verification).toMatchObject({
      confidence: 'anchored',
      originalLine: 2,
      originalColumn: 1,
      resolvedLine: 4,
      resolvedColumn: 7,
      lineDelta: 2,
      matchCount: 1,
    });
    expect(change?.reactTarget.location).toEqual({
      file: 'src/components/Button.tsx',
      line: 4,
      column: 7,
      source: 'debugSource',
      rawFile: 'webpack://_N_E/./src/components/Button.tsx',
    });
  });

  it('returns nothing for an unknown workspaceRoot and everything + warning when omitted', async () => {
    daemon = await setup();
    const [b1, a1] = await post(daemon, [
      item('http://localhost:5173'),
      item('http://localhost:3000'),
    ]);
    const none = await pending(
      daemon,
      `?workspaceRoot=${encodeURIComponent(join(base, 'missing'))}&claim=true`,
    );
    expect(none.changes).toEqual([]);
    const all = await pending(daemon, '');
    expect(all.changes.map((x) => [x.id, x.status])).toEqual([
      [b1?.id, 'pending'],
      [a1?.id, 'pending'],
    ]);
    expect(all.warnings?.map((w) => w.code)).toEqual(['workspace-root-not-provided']);
  });
});
