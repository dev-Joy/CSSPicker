import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AppliedResponseSchema,
  ClaimResponseSchema,
  ClaimTokenMismatchErrorSchema,
  DeleteChangeResponseSchema,
  GetChangesResponseSchema,
  InvalidRequestErrorSchema,
  MAX_CHANGES_PER_ITEM,
  MAX_ITEMS_PER_REQUEST,
  MAX_NOTE_LENGTH,
  MAX_PENDING_QUEUE_SIZE,
  MAX_RAW_CSS_LENGTH,
  PendingResponseSchema,
  PostChangesResponseSchema,
  ReleaseResponseSchema,
  RenewResponseSchema,
  STYLE_REQUEST_MAX_LENGTH,
  TooManyRequestsErrorSchema,
  isDomMovePendingChange,
  isTextChangePendingChange,
  type PendingChange,
  type PendingChangeDraftInput,
  type StylePendingChange,
} from '@csspicker/shared';
import type { ChangeStore } from '../change-store.js';
import { createInFlightLimiter } from '../http/in-flight-limiter.js';
import type { WorkspaceIsolationFilter } from '../isolation/workspace-isolation-filter.js';
import type { ChangePipeline } from '../pipeline/change-pipeline.js';
import {
  EXTENSION_ORIGIN,
  startTestDaemon,
  type TestDaemon,
  type WsClient,
} from '../testing/daemon-harness.js';
import { domMoveDraftInput, draftInput, textChangeDraftInput } from '../testing/fixtures.js';
import { createChangesRoutes, type ChangesRouteDeps } from './changes.js';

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

  it('POST /changes enforces items/changes/note/rawCss caps with 400 (AC-04)', async () => {
    daemon = await startTestDaemon();
    const itemsOver = Array.from({ length: MAX_ITEMS_PER_REQUEST + 1 }, () => draftInput());
    const changesOver = draftInput({
      changes: Array.from({ length: MAX_CHANGES_PER_ITEM + 1 }, (_, index) => ({
        property: `padding-${index}`,
        before: null,
        beforeComputed: '0px',
        after: '1px',
        unit: 'px' as const,
      })),
    });
    const cases: unknown[] = [
      { items: itemsOver },
      { items: [changesOver] },
      { items: [draftInput({ note: 'a'.repeat(MAX_NOTE_LENGTH + 1) })] },
      { items: [draftInput({ rawCss: 'a'.repeat(MAX_RAW_CSS_LENGTH + 1) })] },
    ];
    for (const body of cases) {
      const res = await daemon.json('POST', '/changes', body);
      expect(res.status).toBe(400);
      expect(InvalidRequestErrorSchema.parse(res.json()).error).toBe('invalid-request');
    }
    // 경계값은 허용된다.
    const atLimit = await daemon.json('POST', '/changes', {
      items: [draftInput({ note: 'a'.repeat(MAX_NOTE_LENGTH) })],
    });
    expect(atLimit.status).toBe(200);
  });

  it('POST /changes accepts styleRequest-only items and stores the sanitized value (INT-20261206-005538 AC-2)', async () => {
    daemon = await startTestDaemon();
    const plain = draftInput({ changes: [], styleRequest: '배경색 토마토로' });
    const dirty = draftInput({
      changes: [],
      styleRequest: ' 배경\u0000색\u202E 토마토 ',
    });
    const changes = await post(daemon, [plain, dirty]);
    const byClientId = new Map(
      changes
        .filter(
          (change): change is StylePendingChange =>
            !isDomMovePendingChange(change) && !isTextChangePendingChange(change),
        )
        .map((change) => [change.clientChangeId, change]),
    );
    expect(byClientId.get(plain.clientChangeId)?.styleRequest).toBe('배경색 토마토로');
    expect(byClientId.get(dirty.clientChangeId)?.styleRequest).toBe('배경색 토마토');

    const pending = PendingResponseSchema.parse(
      (await daemon.request({ path: '/changes/pending' })).json(),
    );
    const stored = new Map(
      pending.changes
        .filter(
          (change): change is StylePendingChange =>
            !isDomMovePendingChange(change) && !isTextChangePendingChange(change),
        )
        .map((change) => [change.clientChangeId, change]),
    );
    expect(stored.get(plain.clientChangeId)?.styleRequest).toBe('배경색 토마토로');
    expect(stored.get(dirty.clientChangeId)?.styleRequest).toBe('배경색 토마토');
  });

  it('POST /changes rejects styleRequest consisting only of D4 invisible characters with 400 (INT-20261207-165903)', async () => {
    daemon = await startTestDaemon();
    const cases = [
      '\u3164',
      '\u115F\uFFA0',
      '\u2800',
      '\u034F',
      '\uFE0F',
      '\uFFF9',
      '\uFE00',
      '\u{E0100}',
    ];
    for (const styleRequest of cases) {
      const res = await daemon.json('POST', '/changes', {
        items: [draftInput({ changes: [], styleRequest })],
      });
      expect(res.status).toBe(400);
      expect(InvalidRequestErrorSchema.parse(res.json()).error).toBe('invalid-request');
    }
    expect(
      PendingResponseSchema.parse((await daemon.request({ path: '/changes/pending' })).json())
        .changes,
    ).toEqual([]);
  });

  it('POST /changes stores styleRequest with D4 invisible characters sanitized (INT-20261207-165903)', async () => {
    daemon = await startTestDaemon();
    const item = draftInput({ changes: [], styleRequest: ' 배경\u3164색\uFE0F 토마토 ' });
    const changes = await post(daemon, [item]);
    const first = changes[0];
    expect(
      first !== undefined && !isDomMovePendingChange(first) && !isTextChangePendingChange(first),
    ).toBe(true);
    if (
      first !== undefined &&
      !isDomMovePendingChange(first) &&
      !isTextChangePendingChange(first)
    ) {
      expect(first.styleRequest).toBe('배경색 토마토');
    }

    const pending = PendingResponseSchema.parse(
      (await daemon.request({ path: '/changes/pending' })).json(),
    );
    const storedFirst = pending.changes[0];
    expect(
      storedFirst !== undefined &&
        !isDomMovePendingChange(storedFirst) &&
        !isTextChangePendingChange(storedFirst),
    ).toBe(true);
    if (
      storedFirst !== undefined &&
      !isDomMovePendingChange(storedFirst) &&
      !isTextChangePendingChange(storedFirst)
    ) {
      expect(storedFirst.styleRequest).toBe('배경색 토마토');
    }
  });

  it('POST /changes rejects note-only and over-length styleRequest items with 400', async () => {
    daemon = await startTestDaemon();
    const cases = [
      draftInput({ changes: [], note: '배경색 토마토로' }),
      draftInput({ changes: [], styleRequest: '   \u0007' }),
      draftInput({ changes: [], styleRequest: 'a'.repeat(STYLE_REQUEST_MAX_LENGTH + 1) }),
    ];
    for (const item of cases) {
      const res = await daemon.json('POST', '/changes', { items: [item] });
      expect(res.status).toBe(400);
      expect(InvalidRequestErrorSchema.parse(res.json()).error).toBe('invalid-request');
    }
    expect(
      PendingResponseSchema.parse((await daemon.request({ path: '/changes/pending' })).json())
        .changes,
    ).toEqual([]);
  });

  it('POST /changes and GET /changes/pending preserve documentTarget and reject over-limit values with 400 (INT-20261211-140648)', async () => {
    daemon = await startTestDaemon();
    const documentTarget = {
      kind: 'single-html' as const,
      documentPath: '/',
      selector: '#cta',
      selectorUnique: true,
      matchCount: 1,
      classTokens: ['btn'],
      styleRules: [{ styleIndex: 0, selectorText: '.btn', declarations: ['color: red'] }],
    };
    const withTarget = { ...draftInput(), documentTarget };
    const without = draftInput();
    const changes = await post(daemon, [withTarget, without]);
    const byClientId = new Map(changes.map((change) => [change.clientChangeId, change]));
    expect(byClientId.get(withTarget.clientChangeId)?.documentTarget).toEqual(documentTarget);
    expect('documentTarget' in byClientId.get(without.clientChangeId)!).toBe(false);

    const pending = PendingResponseSchema.parse(
      (await daemon.request({ path: '/changes/pending' })).json(),
    );
    const stored = new Map(pending.changes.map((change) => [change.clientChangeId, change]));
    expect(stored.get(withTarget.clientChangeId)?.documentTarget).toEqual(documentTarget);

    const res = await daemon.json('POST', '/changes', {
      items: [
        { ...draftInput(), documentTarget: { ...documentTarget, selector: 'a'.repeat(513) } },
      ],
    });
    expect(res.status).toBe(400);
    InvalidRequestErrorSchema.parse(res.json());
  });

  it('POST /changes and GET /changes/pending preserve styleProps and reject an oversized sx with 400 (INT-20261211-140650 AC-9)', async () => {
    daemon = await startTestDaemon();
    const styleProps = {
      componentName: 'Button',
      variant: 'outlined',
      size: 'small',
      sx: { p: 2, '&:hover': { color: 'tomato' } },
    };
    const withProps = { ...draftInput(), styleProps };
    const without = draftInput();
    const changes = await post(daemon, [withProps, without]);
    const byClientId = new Map(
      changes
        .filter((change): change is StylePendingChange => !isDomMovePendingChange(change))
        .map((change) => [change.clientChangeId, change]),
    );
    expect(byClientId.get(withProps.clientChangeId)?.styleProps).toEqual(styleProps);
    expect('styleProps' in byClientId.get(without.clientChangeId)!).toBe(false);

    const pending = PendingResponseSchema.parse(
      (await daemon.request({ path: '/changes/pending' })).json(),
    );
    const stored = new Map(
      pending.changes
        .filter((change): change is StylePendingChange => !isDomMovePendingChange(change))
        .map((change) => [change.clientChangeId, change]),
    );
    expect(stored.get(withProps.clientChangeId)?.styleProps).toEqual(styleProps);
    expect('styleProps' in stored.get(without.clientChangeId)!).toBe(false);

    const res = await daemon.json('POST', '/changes', {
      items: [
        { ...draftInput(), styleProps: { componentName: 'Paper', sx: { a: 'x'.repeat(4_096) } } },
      ],
    });
    expect(res.status).toBe(400);
    InvalidRequestErrorSchema.parse(res.json());

    // 깊이 10_000 sx: 테스트 측 JSON.stringify 재귀를 피하려 문자열로 직접 조립해 보낸다.
    const deepSxJson = `${'{"k":'.repeat(10_000)}1${'}'.repeat(10_000)}`;
    const deepItem = JSON.stringify({ ...draftInput(), styleProps: { componentName: 'Paper' } });
    const deepRes = await daemon.request({
      method: 'POST',
      path: '/changes',
      body: `{"items":[${deepItem.replace('"componentName":"Paper"', `"componentName":"Paper","sx":${deepSxJson}`)}]}`,
    });
    expect(deepRes.status).toBe(400);
    expect(InvalidRequestErrorSchema.parse(deepRes.json()).error).toBe('invalid-request');
  });

  it('GET /changes/pending is read-only and POST /changes/claim claims items + emits change:claimed', async () => {
    daemon = await startTestDaemon();
    ws = await daemon.connectWs();
    const [first, second] = await post(daemon, [
      draftInput({ tabId: 5 }),
      draftInput({ tabId: 5 }),
    ]);

    // 읽기 전용: GET 호출 전후 status 불변
    const readOnly = PendingResponseSchema.parse(
      (await daemon.request({ path: '/changes/pending?limit=1' })).json(),
    );
    expect(readOnly.changes.map((x) => [x.id, x.status])).toEqual([[first?.id, 'pending']]);
    const unchanged = PendingResponseSchema.parse(
      (await daemon.request({ path: '/changes/pending' })).json(),
    );
    expect(unchanged.changes.map((x) => x.status)).toEqual(['pending', 'pending']);

    const claimRes = await daemon.json('POST', '/changes/claim', { limit: 1 });
    expect(claimRes.status).toBe(200);
    const claimed = ClaimResponseSchema.parse(claimRes.json());
    expect(claimed.claimed.map((x) => [x.id, x.status])).toEqual([[first?.id, 'claimed']]);
    expect(new Date(claimed.claimedAt).toISOString()).toBe(claimed.claimedAt);
    expect(claimed.claimToken).toMatch(/^[0-9a-f]{64}$/);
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

  it('POST /changes/claim validates its body and ignores non-pending ids', async () => {
    daemon = await startTestDaemon();
    const [a, b] = await post(daemon, [draftInput(), draftInput()]);
    await daemon.json('POST', '/changes/claim', { ids: [a?.id] });
    const second = ClaimResponseSchema.parse(
      (await daemon.json('POST', '/changes/claim', { ids: [a?.id, b?.id] })).json(),
    );
    expect(second.claimed.map((x) => x.id)).toEqual([b?.id]);
    for (const body of [{ limit: 0 }, { ids: 'x' }]) {
      expect((await daemon.json('POST', '/changes/claim', body)).status).toBe(400);
    }
  });

  it('GET /changes/pending validates its query and ignores the retired claim parameter', async () => {
    daemon = await startTestDaemon();
    await post(daemon, [draftInput()]);
    for (const query of ['limit=0', 'limit=abc', 'includeClaimed=1']) {
      expect((await daemon.request({ path: `/changes/pending?${query}` })).status).toBe(400);
    }
    const legacyQuery = new URLSearchParams({ claim: 'true' }).toString();
    const legacy = PendingResponseSchema.parse(
      (await daemon.request({ path: `/changes/pending?${legacyQuery}` })).json(),
    );
    expect(legacy.changes.map((x) => x.status)).toEqual(['pending']);
  });

  it('POST /changes/applied applies/skips, emits events, reports notFoundIds and accepts ids: []', async () => {
    daemon = await startTestDaemon();
    ws = await daemon.connectWs();
    const [a, b] = await post(daemon, [draftInput({ tabId: 101 }), draftInput({ tabId: 102 })]);
    const { claimToken } = ClaimResponseSchema.parse(
      (await daemon.json('POST', '/changes/claim', { limit: 1 })).json(),
    );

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
      claimToken,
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
    const { claimToken } = ClaimResponseSchema.parse(
      (await daemon.json('POST', '/changes/claim')).json(),
    );
    const first = ReleaseResponseSchema.parse(
      (await daemon.json('POST', '/changes/release', { ids: [a?.id], claimToken })).json(),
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

  it('accepts Extension Origin for claim/release and emits change:released (D-22 · AC-04/AC-05)', async () => {
    daemon = await startTestDaemon();
    ws = await daemon.connectWs();
    const [a] = await post(daemon, [draftInput()]);
    const headers = { origin: EXTENSION_ORIGIN };

    const claimed = ClaimResponseSchema.parse(
      (await daemon.json('POST', '/changes/claim', { ids: [a?.id] }, headers)).json(),
    );
    expect(claimed.claimed.map((x) => [x.id, x.status])).toEqual([[a?.id, 'claimed']]);

    const released = ReleaseResponseSchema.parse(
      (await daemon.json('POST', '/changes/release', { ids: [a?.id] }, headers)).json(),
    );
    expect(released).toEqual({ releasedIds: [a?.id], notFoundIds: [] });
    await expect(
      ws.waitFor((e) => e.type === 'change:released' && e.payload.ids.includes(a?.id ?? '')),
    ).resolves.toEqual({ type: 'change:released', payload: { ids: [a?.id] } });
  });

  it('returns claimed items to pending after the claim timeout and emits change:released', async () => {
    daemon = await startTestDaemon({ claimTimeoutMs: 50, deps: { sweepIntervalMs: 10 } });
    ws = await daemon.connectWs();
    const [a] = await post(daemon, [draftInput()]);
    await daemon.json('POST', '/changes/claim');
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
    await daemon.json('POST', '/changes/claim', { limit: 1 });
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

// INT-20261206-185959 — claimToken 발급·renew·소유 검증(FR-01~FR-04, AC-02~AC-04, AC-07)
describe('claimToken ownership and POST /changes/renew', () => {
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

  const claimAll = async (d: TestDaemon, body?: Record<string, unknown>) =>
    ClaimResponseSchema.parse((await d.json('POST', '/changes/claim', body)).json());

  const statuses = async (d: TestDaemon, ids: readonly (string | undefined)[]) =>
    GetChangesResponseSchema.parse(
      (await d.request({ path: `/changes?ids=${ids.join(',')}` })).json(),
    ).changes.map((x) => x.status);

  it('issues a 64-char hex claimToken and omits it when nothing is claimed (AC-02)', async () => {
    daemon = await startTestDaemon();
    await post(daemon, [draftInput()]);
    const first = await claimAll(daemon);
    expect(first.claimToken).toMatch(/^[0-9a-f]{64}$/);
    const none = await daemon.json('POST', '/changes/claim');
    expect(none.status).toBe(200);
    expect(none.json()).not.toHaveProperty('claimToken');
  });

  it('renews with the owning token (200) and validates the body (400)', async () => {
    daemon = await startTestDaemon();
    ws = await daemon.connectWs();
    const [a] = await post(daemon, [draftInput()]);
    const { claimToken } = await claimAll(daemon);
    const res = await daemon.json('POST', '/changes/renew', {
      ids: [a?.id, 'missing'],
      claimToken,
    });
    expect(res.status).toBe(200);
    const body = RenewResponseSchema.parse(res.json());
    expect(body).toMatchObject({ renewedIds: [a?.id], notFoundIds: ['missing'] });
    expect(new Date(body.claimedAt).toISOString()).toBe(body.claimedAt);
    for (const invalid of [
      { ids: [], claimToken },
      { ids: [a?.id] },
      { ids: [a?.id], claimToken: '' },
    ]) {
      expect((await daemon.json('POST', '/changes/renew', invalid)).status).toBe(400);
    }
    expect(await statuses(daemon, [a?.id])).toEqual(['claimed']);
  });

  it('rejects a wrong token with 409 on renew/applied/release and leaves state unchanged (AC-04)', async () => {
    daemon = await startTestDaemon();
    const [a, b] = await post(daemon, [draftInput(), draftInput()]);
    const { claimToken } = await claimAll(daemon, { ids: [a?.id] });
    const wrong = 'f'.repeat(64);
    const attempts: Array<[string, unknown]> = [
      ['/changes/renew', { ids: [a?.id], claimToken: wrong }],
      ['/changes/applied', { ids: [a?.id], claimToken: wrong }],
      ['/changes/applied', { ids: [b?.id, a?.id] }],
      ['/changes/release', { ids: [a?.id], claimToken: wrong }],
      ['/changes/release', { ids: [a?.id] }],
    ];
    for (const [path, body] of attempts) {
      const res = await daemon.json('POST', path, body);
      expect(res.status).toBe(409);
      expect(ClaimTokenMismatchErrorSchema.parse(res.json()).error).toBe('claim-token-mismatch');
      expect(res.text).not.toContain(wrong);
      expect(res.text).not.toContain(claimToken);
    }
    // Q3: pending+claimed 혼합 요청도 전체 거부 — b 는 pending 그대로
    expect(await statuses(daemon, [a?.id, b?.id])).toEqual(['claimed', 'pending']);
  });

  it('requires the token for MCP release but lets the Extension force-release (Q1)', async () => {
    daemon = await startTestDaemon();
    const [a] = await post(daemon, [draftInput()]);
    await claimAll(daemon);
    expect((await daemon.json('POST', '/changes/release', { ids: [a?.id] })).status).toBe(409);
    const forced = await daemon.json(
      'POST',
      '/changes/release',
      { ids: [a?.id] },
      { origin: EXTENSION_ORIGIN },
    );
    expect(forced.status).toBe(200);
    expect(ReleaseResponseSchema.parse(forced.json())).toEqual({
      releasedIds: [a?.id],
      notFoundIds: [],
    });
  });

  it('keeps a renewed claim past the timeout and releases it once renew stops (AC-03)', async () => {
    daemon = await startTestDaemon({ claimTimeoutMs: 200, deps: { sweepIntervalMs: 10 } });
    ws = await daemon.connectWs();
    const [a] = await post(daemon, [draftInput()]);
    const { claimToken } = await claimAll(daemon);
    const startedAt = Date.now();
    while (Date.now() - startedAt < 600) {
      const res = await daemon.json('POST', '/changes/renew', { ids: [a?.id], claimToken });
      expect(RenewResponseSchema.parse(res.json()).renewedIds).toEqual([a?.id]);
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    expect(await statuses(daemon, [a?.id])).toEqual(['claimed']);
    await expect(ws.waitFor((e) => e.type === 'change:released', 2_000)).resolves.toEqual({
      type: 'change:released',
      payload: { ids: [a?.id] },
    });
    expect(await statuses(daemon, [a?.id])).toEqual(['pending']);
  });

  it('never echoes the claimToken in 400/409 bodies or daemon logs (AC-07)', async () => {
    daemon = await startTestDaemon();
    const [a] = await post(daemon, [draftInput()]);
    const { claimToken } = await claimAll(daemon);
    const leaked = 'e'.repeat(64);
    const responses = [
      await daemon.json('POST', '/changes/renew', { ids: [], claimToken: leaked }),
      await daemon.json('POST', '/changes/renew', { ids: [a?.id], claimToken: leaked }),
      await daemon.json('POST', '/changes/applied', { ids: 'x', claimToken: leaked }),
      await daemon.json('POST', '/changes/release', { ids: [a?.id], claimToken: leaked }),
    ];
    expect(responses.map((res) => res.status)).toEqual([400, 409, 400, 409]);
    for (const res of responses) {
      expect(res.text).not.toContain(leaked);
      expect(res.text).not.toContain(claimToken);
    }
    const logs = daemon.logs.join('\n');
    expect(logs).not.toContain(leaked);
    expect(logs).not.toContain(claimToken);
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

  const claim = async (d: TestDaemon, body: Record<string, unknown>) => {
    const res = await d.json('POST', '/changes/claim', body);
    expect(res.status).toBe(200);
    const parsed = ClaimResponseSchema.parse(res.json());
    return { changes: parsed.claimed, warnings: parsed.warnings };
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

    const claimed = await claim(daemon, { workspaceRoot: projectA });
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

  it('GET /changes/pending with workspaceRoot returns only project A before any claim and leaves B untouched', async () => {
    daemon = await setup();
    const [b1, a1, b2, a2] = await post(daemon, [
      item('http://localhost:5173'),
      item('http://localhost:3000'),
      item('http://localhost:5173'),
      item('http://127.0.0.1:3000'),
    ]);
    const fromA = await pending(daemon, `?workspaceRoot=${encodeURIComponent(projectA)}`);
    expect([...fromA.changes.map((x) => x.id)].sort()).toEqual([a1?.id, a2?.id].sort());
    expect(fromA.warnings).toBeUndefined();
    const all = await pending(daemon, '');
    expect([...all.changes.map((x) => [x.id, x.status])].sort()).toEqual(
      [
        [b1?.id, 'pending'],
        [a1?.id, 'pending'],
        [b2?.id, 'pending'],
        [a2?.id, 'pending'],
      ].sort(),
    );
  });

  it('GET /changes/pending cross-confirms an unresolved item under workspaceRoot, persists it and excludes other roots', async () => {
    daemon = await setup();
    const [change] = await post(daemon, [item('http://localhost:4000')]);
    expect(change?.verification).toMatchObject({ rootResolutionSource: 'unresolved' });

    const fromA = await pending(daemon, `?workspaceRoot=${encodeURIComponent(projectA)}`);
    expect(fromA.changes.map((x) => x.id)).toEqual([change?.id]);
    expect(fromA.changes[0]?.verification).toMatchObject({
      confidence: 'exact',
      rootResolutionSource: 'workspace-root-cross-check',
      projectRoot: projectA,
    });

    // 교차 확정분은 store 에 반영되어 다른 root 에서는 제외된다(읽기 전용 GET, 상태 전이 없음).
    const fromB = await pending(daemon, `?workspaceRoot=${encodeURIComponent(projectB)}`);
    expect(fromB.changes).toEqual([]);
    const still = GetChangesResponseSchema.parse(
      (await daemon.request({ path: `/changes?ids=${change?.id}` })).json(),
    );
    expect(still.changes[0]?.status).toBe('pending');
  });

  it('persists the cross-confirmed parent (INT-20261225-011031)', async () => {
    daemon = await setup();
    const base = item('http://localhost:4000');
    const [change] = await post(daemon, [
      {
        ...base,
        parentChange: {
          reactTarget: base.reactTarget,
          changes: [{ property: 'gap', before: null, beforeComputed: 'normal', after: '10px' }],
          affectedCount: 2,
        },
      } as typeof base,
    ]);
    await pending(daemon, `?workspaceRoot=${encodeURIComponent(projectA)}`);
    const stored = GetChangesResponseSchema.parse(
      (await daemon.request({ path: `/changes?ids=${change?.id}` })).json(),
    ).changes[0];
    expect(stored).toMatchObject({
      parentChange: { affectedCount: 2, verification: { projectRoot: projectA } },
    });
  });

  it('persists the cross-confirmed structuredParent (INT-20261225-011034)', async () => {
    daemon = await setup();
    const base = item('http://localhost:4000');
    const [change] = await post(daemon, [
      {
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
        structuredParent: { reactTarget: base.reactTarget, affectedCount: 2 },
      } as typeof base,
    ]);
    await pending(daemon, `?workspaceRoot=${encodeURIComponent(projectA)}`);
    const stored = GetChangesResponseSchema.parse(
      (await daemon.request({ path: `/changes?ids=${change?.id}` })).json(),
    ).changes[0];
    expect(stored).toMatchObject({
      structuredRequests: [{ target: 'parent' }],
      structuredParent: { affectedCount: 2, verification: { projectRoot: projectA } },
    });
    expect(stored).not.toHaveProperty('parentChange');
  });

  it('applies limit after the isolation filter (filter → limit → claim)', async () => {
    daemon = await setup();
    const [b1, a1, a2] = await post(daemon, [
      item('http://localhost:5173'),
      item('http://localhost:3000'),
      item('http://localhost:3000'),
    ]);
    const first = await claim(daemon, { workspaceRoot: projectA, limit: 1 });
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

    const result = await claim(daemon, { workspaceRoot: projectA });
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

    const fromA = await claim(daemon, { workspaceRoot: projectA });
    expect(fromA.changes).toEqual([]);
    const unchanged = GetChangesResponseSchema.parse(
      (await daemon.request({ path: `/changes?ids=${change?.id}` })).json(),
    ).changes[0];
    expect(unchanged).toEqual(change);

    const fromB = await claim(daemon, { workspaceRoot: projectB });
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
    const none = await claim(daemon, { workspaceRoot: join(base, 'missing') });
    expect(none.changes).toEqual([]);
    const all = await pending(daemon, '');
    expect(all.changes.map((x) => [x.id, x.status])).toEqual([
      [b1?.id, 'pending'],
      [a1?.id, 'pending'],
    ]);
    expect(all.warnings?.map((w) => w.code)).toEqual(['workspace-root-not-provided']);
  });

  it('AC-03: recalculates monorepo paths for pending/claim and keeps store originals for GET /changes?ids', async () => {
    daemon = await setup();
    const repoRoot = projectA;
    const appRoot = join(repoRoot, 'apps', 'web');
    mkdirSync(join(appRoot, 'src', 'components'), { recursive: true });
    writeFileSync(join(appRoot, 'package.json'), JSON.stringify({ name: 'web' }));
    writeFileSync(join(appRoot, 'src', 'components', 'Button.tsx'), BUTTON_TSX);
    expect(
      (
        await daemon.json('PUT', '/project-roots', {
          origin: 'http://localhost:3000',
          projectRoot: appRoot,
        })
      ).status,
    ).toBe(200);

    const [change] = await post(daemon, [item('http://localhost:3000')]);
    expect(change?.verification).toMatchObject({ projectRoot: appRoot });
    expect(change?.reactTarget.location.file).toBe('src/components/Button.tsx');
    expect(change?.reactTarget.componentChain[0]?.definitionLocation?.file).toBe(
      'src/components/Button.tsx',
    );

    const fromRepo = await pending(daemon, `?workspaceRoot=${encodeURIComponent(repoRoot)}`);
    expect(fromRepo.changes[0]?.reactTarget.location.file).toBe(
      'apps/web/src/components/Button.tsx',
    );
    expect(fromRepo.changes[0]?.reactTarget.componentChain[0]?.definitionLocation?.file).toBe(
      'apps/web/src/components/Button.tsx',
    );
    expect(fromRepo.changes[0]?.verification?.resolvedRelativeFile).toBe(
      'apps/web/src/components/Button.tsx',
    );

    const claimed = await claim(daemon, { workspaceRoot: repoRoot });
    expect(claimed.changes[0]?.reactTarget.location.file).toBe(
      'apps/web/src/components/Button.tsx',
    );

    const stored = GetChangesResponseSchema.parse(
      (await daemon.request({ path: `/changes?ids=${change?.id}` })).json(),
    );
    expect(stored.changes[0]?.reactTarget.location.file).toBe('src/components/Button.tsx');
    expect(stored.changes[0]?.reactTarget.componentChain[0]?.definitionLocation?.file).toBe(
      'src/components/Button.tsx',
    );
  });

  it('FR-5: POST /changes/claim excludes outside-root items and returns sanitized copies while preserving store originals', async () => {
    daemon = await setup();
    const outsideSecret = join(base, 'secret.txt');
    writeFileSync(outsideSecret, 'TOP_SECRET\n');

    const outsideDraft = item('http://localhost:3000', `file://${outsideSecret}`);
    const insideBase = item('http://localhost:3000', 'src/components/Button.tsx');
    const insideWithOutsideAux: PendingChangeDraftInput = {
      ...insideBase,
      reactTarget: {
        ...insideBase.reactTarget,
        location: {
          ...insideBase.reactTarget.location,
          rawFile: `file://${outsideSecret}`,
        },
        componentChain: [
          {
            name: 'Button',
            isUserCode: true,
            location: {
              file: outsideSecret,
              rawFile: outsideSecret,
              line: 1,
              column: 1,
              source: 'debugSource',
            },
          },
        ],
      },
    };

    const [postedOutside, postedInside] = await post(daemon, [outsideDraft, insideWithOutsideAux]);
    expect(postedOutside?.verification?.reason).toBe('path-outside-project-root');
    expect(postedInside?.verification?.projectRoot).toBe(projectA);

    const claimed = await claim(daemon, { workspaceRoot: projectA });
    expect(claimed.changes.map((x) => [x.id, x.status])).toEqual([[postedInside?.id, 'claimed']]);
    expect(JSON.stringify(claimed)).not.toContain(outsideSecret);
    expect(claimed.changes[0]?.reactTarget.location.rawFile).toBeUndefined();
    expect(claimed.changes[0]?.reactTarget.componentChain[0]?.location).toBeUndefined();

    // 스토어 원본은 변경되지 않고 verification.reason·rawFile 이 보존된다
    const stored = GetChangesResponseSchema.parse(
      (
        await daemon.request({ path: `/changes?ids=${postedOutside?.id},${postedInside?.id}` })
      ).json(),
    ).changes;
    expect(stored[0]?.status).toBe('pending');
    expect(stored[0]?.verification?.reason).toBe('path-outside-project-root');
    expect(stored[1]?.status).toBe('claimed');
    expect(stored[1]?.reactTarget.location.rawFile).toBe(`file://${outsideSecret}`);
    expect(stored[1]?.reactTarget.componentChain[0]?.location?.file).toBe(outsideSecret);
  });
});

// AC-05/AC-06 · spec §6.4.4 — 큐 상한(queue-full)·전역 in-flight(concurrency-limit) 429 응답.
describe('/changes 429 load guard (AC-05 · AC-06)', () => {
  type Captured = {
    readonly res: ServerResponse;
    status(): number;
    headers(): Record<string, string>;
    body(): string;
  };

  const createFakeRes = (): Captured => {
    let status = 0;
    let headers: Record<string, string> = {};
    let body = '';
    const res = {
      headersSent: false,
      writeHead(nextStatus: number, nextHeaders: Record<string, string>) {
        status = nextStatus;
        headers = nextHeaders;
        return res;
      },
      end(payload?: string) {
        body = String(payload ?? '');
      },
      destroy() {},
    } as unknown as ServerResponse;
    return { res, status: () => status, headers: () => headers, body: () => body };
  };

  const createReq = (body: unknown): IncomingMessage =>
    Readable.from([Buffer.from(JSON.stringify(body))]) as unknown as IncomingMessage;

  const createDeps = (overrides: {
    add?: ChangeStore['add'];
    process?: ChangePipeline['process'];
    limit?: number;
  }): ChangesRouteDeps => {
    const store = {
      add: overrides.add ?? (() => ({ added: true })),
    } as unknown as ChangeStore;
    const pipeline = {
      process:
        overrides.process ??
        (async (item: PendingChangeDraftInput) => ({
          ...item,
          id: randomUUID(),
          createdAt: new Date().toISOString(),
          status: 'pending' as const,
        })),
    } as ChangePipeline;
    const isolation = {
      normalizeWorkspaceRoot: async () => null,
      apply: async () => ({ included: [], updated: [] }),
    } as unknown as WorkspaceIsolationFilter;
    return {
      store,
      pipeline,
      isolation,
      limiter: createInFlightLimiter(overrides.limit ?? 16),
    };
  };

  const runPost = async (
    deps: ChangesRouteDeps,
    captured: Captured,
    req: IncomingMessage,
  ): Promise<void> => {
    const route = createChangesRoutes(deps).find(
      (candidate) => candidate.method === 'POST' && candidate.path === '/changes',
    );
    if (route === undefined) {
      throw new Error('POST /changes route missing');
    }
    await route.handler({
      req,
      res: captured.res,
      url: new URL('http://127.0.0.1:19520/changes'),
      params: {},
      client: null,
    });
  };

  it('returns 429 queue-full + Retry-After when store.add rejects the batch', async () => {
    const deps = createDeps({
      add: () => ({ added: false, reason: 'queue-full', retryAfterMs: 5_000 }),
    });
    const captured = createFakeRes();
    await runPost(deps, captured, createReq({ items: [draftInput()] }));

    expect(captured.status()).toBe(429);
    expect(captured.headers()['Retry-After']).toBe('5');
    expect(TooManyRequestsErrorSchema.parse(JSON.parse(captured.body()))).toEqual({
      error: 'too-many-requests',
      reason: 'queue-full',
      retryAfterMs: 5_000,
    });
  });

  it('returns 429 concurrency-limit without touching the pipeline when all slots are taken', async () => {
    const deps = createDeps({ limit: 1 });
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const slow = createDeps({
      limit: 1,
      process: async (item) => {
        await gate;
        return {
          ...item,
          id: randomUUID(),
          createdAt: new Date().toISOString(),
          status: 'pending' as const,
        };
      },
    });

    const first = createFakeRes();
    const inFlight = runPost(slow, first, createReq({ items: [draftInput()] }));
    // 첫 요청이 슬롯을 잡을 때까지 대기
    await new Promise((resolve) => setTimeout(resolve, 0));

    const second = createFakeRes();
    await runPost(slow, second, createReq({ items: [draftInput()] }));
    expect(second.status()).toBe(429);
    expect(second.headers()['Retry-After']).toBe('1');
    expect(TooManyRequestsErrorSchema.parse(JSON.parse(second.body())).reason).toBe(
      'concurrency-limit',
    );

    release?.();
    await inFlight;
    expect(slow.limiter.current()).toBe(0);
    expect(deps.limiter.current()).toBe(0);
  });
});

describe('POST /changes queue-full integration (AC-05)', () => {
  let daemon: TestDaemon | undefined;
  afterEach(async () => {
    await daemon?.stop();
    daemon = undefined;
  });

  it('rejects the batch with 429 queue-full + Retry-After once 1000 active items exist', async () => {
    daemon = await startTestDaemon();
    for (let round = 0; round < MAX_PENDING_QUEUE_SIZE / MAX_ITEMS_PER_REQUEST; round += 1) {
      const items = Array.from({ length: MAX_ITEMS_PER_REQUEST }, () => draftInput());
      expect((await daemon.json('POST', '/changes', { items })).status).toBe(200);
    }
    const overflow = await daemon.json('POST', '/changes', { items: [draftInput()] });
    expect(overflow.status).toBe(429);
    expect(overflow.headers['retry-after']).toBe('5');
    expect(TooManyRequestsErrorSchema.parse(overflow.json())).toMatchObject({
      error: 'too-many-requests',
      reason: 'queue-full',
      retryAfterMs: 5_000,
    });
  }, 60_000);
});

describe('POST /changes & GET /changes/pending dom_move integration (INT-20261215-140844)', () => {
  let daemon: TestDaemon | undefined;
  afterEach(async () => {
    await daemon?.stop();
    daemon = undefined;
  });

  it('accepts mixed style and dom_move items and returns both via GET /changes/pending', async () => {
    daemon = await startTestDaemon();
    const styleItem = draftInput();
    const moveItem = domMoveDraftInput();

    const postRes = await daemon.json('POST', '/changes', { items: [styleItem, moveItem] });
    expect(postRes.status).toBe(200);
    const posted = PostChangesResponseSchema.parse(postRes.json()).changes;
    expect(posted).toHaveLength(2);

    const pendingRes = await daemon.request({ path: '/changes/pending' });
    expect(pendingRes.status).toBe(200);
    const pending = PendingResponseSchema.parse(pendingRes.json()).changes;
    expect(pending).toHaveLength(2);

    const storedStyle = pending.find((c) => c.clientChangeId === styleItem.clientChangeId);
    const storedMove = pending.find((c) => c.clientChangeId === moveItem.clientChangeId);
    expect(storedStyle !== undefined && !isDomMovePendingChange(storedStyle)).toBe(true);
    expect(storedMove !== undefined && isDomMovePendingChange(storedMove)).toBe(true);
    if (storedMove !== undefined && isDomMovePendingChange(storedMove)) {
      expect(storedMove.mutation).toMatchObject({
        kind: 'dom_move',
        action: 'reorder',
        fromIndex: 1,
        toIndex: 0,
        newPosition: 'before',
      });
    }
  });

  it('rejects invalid dom_move (fromIndex === toIndex) with 400', async () => {
    daemon = await startTestDaemon();
    const invalidMove = domMoveDraftInput({
      mutation: { fromIndex: 2, toIndex: 2 },
    });

    const res = await daemon.json('POST', '/changes', { items: [invalidMove] });
    expect(res.status).toBe(400);
    expect(InvalidRequestErrorSchema.parse(res.json()).error).toBe('invalid-request');

    const pending = PendingResponseSchema.parse(
      (await daemon.request({ path: '/changes/pending' })).json(),
    );
    expect(pending.changes).toEqual([]);
  });
});

describe('POST /changes & acceptKinds text_change integration (INT-20261225-011038 AC-18)', () => {
  let daemon: TestDaemon | undefined;
  afterEach(async () => {
    await daemon?.stop();
    daemon = undefined;
  });

  it('omits text_change without acceptKinds, leaves it pending on claim, and never leaks user text in warnings', async () => {
    daemon = await startTestDaemon();
    const secretBefore = '비밀-이전-문구-991';
    const secretAfter = '비밀-이후-문구-992';
    const styleItem = draftInput();
    const textItem = textChangeDraftInput({
      textChange: { before: secretBefore, after: secretAfter, origin: 'list-data' },
    });

    const postRes = await daemon.json('POST', '/changes', { items: [styleItem, textItem] });
    expect(postRes.status).toBe(200);
    const posted = PostChangesResponseSchema.parse(postRes.json()).changes;
    const storedStyle = posted.find((c) => c.clientChangeId === styleItem.clientChangeId)!;
    const storedText = posted.find((c) => c.clientChangeId === textItem.clientChangeId)!;
    expect(isTextChangePendingChange(storedText)).toBe(true);

    // 1) GET /changes/pending without acceptKinds omits text_change and warns without leaking user text
    const pendingRes = await daemon.request({ path: '/changes/pending' });
    expect(pendingRes.status).toBe(200);
    const pendingBody = PendingResponseSchema.parse(pendingRes.json());
    expect(pendingBody.changes.map((c) => c.id)).toEqual([storedStyle.id]);
    expect(pendingBody.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'unsupported-change-kind' }),
      ]),
    );
    const pendingText = JSON.stringify(pendingBody);
    expect(pendingText).not.toContain(secretBefore);
    expect(pendingText).not.toContain(secretAfter);

    // 2) GET /changes/pending?acceptKinds=text_change returns both without unsupported-change-kind
    const acceptedRes = await daemon.request({ path: '/changes/pending?acceptKinds=text_change' });
    expect(acceptedRes.status).toBe(200);
    const acceptedBody = PendingResponseSchema.parse(acceptedRes.json());
    expect(acceptedBody.changes.map((c) => c.id).sort()).toEqual(
      [storedStyle.id, storedText.id].sort(),
    );
    expect(acceptedBody.warnings?.some((w) => w.code === 'unsupported-change-kind')).toBeFalsy();

    // 3) POST /changes/claim with ids=[storedText.id] and no acceptKinds leaves it pending
    const targetedClaim = await daemon.json('POST', '/changes/claim', { ids: [storedText.id] });
    expect(targetedClaim.status).toBe(200);
    const targetedBody = ClaimResponseSchema.parse(targetedClaim.json());
    expect(targetedBody.claimed).toEqual([]);
    expect(targetedBody.claimToken).toBeUndefined();
    expect(targetedBody.warnings).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'unsupported-change-kind' })]),
    );
    expect(JSON.stringify(targetedBody)).not.toContain(secretBefore);
    expect(JSON.stringify(targetedBody)).not.toContain(secretAfter);

    // 4) POST /changes/claim without acceptKinds claims only style, leaves text_change pending
    const oldClaim = await daemon.json('POST', '/changes/claim', {});
    expect(oldClaim.status).toBe(200);
    const oldClaimBody = ClaimResponseSchema.parse(oldClaim.json());
    expect(oldClaimBody.claimed.map((c) => c.id)).toEqual([storedStyle.id]);
    expect(oldClaimBody.warnings).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'unsupported-change-kind' })]),
    );
    expect(JSON.stringify(oldClaimBody)).not.toContain(secretBefore);
    expect(JSON.stringify(oldClaimBody)).not.toContain(secretAfter);

    // Verify text_change is still pending via GET /changes?ids= (FR-21: not filtered)
    const byIdsRes = await daemon.request({ path: `/changes?ids=${storedText.id}` });
    expect(byIdsRes.status).toBe(200);
    const byIdsBody = GetChangesResponseSchema.parse(byIdsRes.json());
    expect(byIdsBody.changes).toHaveLength(1);
    expect(byIdsBody.changes[0]).toMatchObject({
      id: storedText.id,
      kind: 'text_change',
      status: 'pending',
      textChange: { before: secretBefore, after: secretAfter, origin: 'list-data' },
    });

    // 5) POST /changes/claim with acceptKinds: ['text_change'] claims text_change cleanly
    const newClaim = await daemon.json('POST', '/changes/claim', {
      acceptKinds: ['text_change'],
    });
    expect(newClaim.status).toBe(200);
    const newClaimBody = ClaimResponseSchema.parse(newClaim.json());
    expect(newClaimBody.claimed.map((c) => c.id)).toEqual([storedText.id]);
    expect(newClaimBody.claimed[0]?.status).toBe('claimed');
    expect(newClaimBody.claimToken).toMatch(/^[0-9a-f]{64}$/);
    expect(newClaimBody.warnings?.some((w) => w.code === 'unsupported-change-kind')).toBeFalsy();
  });

  it('rejects invalid text_change items with 400', async () => {
    daemon = await startTestDaemon();
    const invalid = textChangeDraftInput({ textChange: { before: '같음', after: '같음' } });
    const res = await daemon.json('POST', '/changes', { items: [invalid] });
    expect(res.status).toBe(400);
    expect(InvalidRequestErrorSchema.parse(res.json()).error).toBe('invalid-request');
  });
});
