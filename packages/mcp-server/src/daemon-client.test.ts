import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PostChangesResponseSchema, type McpToolError } from '@csspicker/shared';
import {
  getFreePort,
  startTestDaemon,
  type TestDaemon,
} from '../../daemon/src/testing/daemon-harness.js';
import { draftInput, textChangeDraftInput } from '../../daemon/src/testing/fixtures.js';
import { DaemonRequestError, createDaemonClient, type DaemonResult } from './daemon-client.js';
import { DAEMON_START_HINT } from './errors.js';
import { createLogger } from './logger.js';
import {
  FAKE_TOKEN,
  createTempHome,
  removeTempHome,
  writePairingToken,
  writeRuntimeJson,
} from './testing/mcp-test-utils.js';

// spec §6.5-5 · D-15 — claim POST 매핑·pairing-token 로드·401 재로드(실제 데몬, 임시 홈, 동적 포트)
describe('createDaemonClient', () => {
  let home: string;
  const daemons: TestDaemon[] = [];
  const logs: string[] = [];
  const logger = createLogger({ sink: (line) => logs.push(line) });

  beforeEach(() => {
    home = createTempHome();
    logs.length = 0;
  });
  afterEach(async () => {
    await Promise.all(daemons.splice(0).map((daemon) => daemon.stop()));
    removeTempHome(home);
  });

  const start = async (startPort?: number): Promise<TestDaemon> => {
    const daemon = await startTestDaemon({
      homeDir: home,
      ...(startPort === undefined ? {} : { startPort }),
    });
    daemons.push(daemon);
    return daemon;
  };

  const expectError = <T>(result: DaemonResult<T>, code: McpToolError['code']): McpToolError => {
    if (result.ok) {
      throw new Error(`expected ${code}`);
    }
    expect(result.error.code).toBe(code);
    expect(result.error.hint).toBe(DAEMON_START_HINT);
    return result.error;
  };

  it('proxies claim/applied/release to the daemon using the pairing-token', async () => {
    const daemon = await start();
    const res = await daemon.json('POST', '/changes', { items: [draftInput(), draftInput()] });
    const [a, b] = PostChangesResponseSchema.parse(res.json()).changes;
    const client = createDaemonClient({ homeDir: home, logger });

    const pending = await client.listPending({ claim: true, limit: 10 });
    expect(pending.ok && pending.value.changes.map((change) => change.status)).toEqual([
      'claimed',
      'claimed',
    ]);
    const claimToken = pending.ok ? pending.value.claimToken : undefined;
    expect(claimToken).toMatch(/^[0-9a-f]{64}$/);
    expect(pending.ok && pending.value.claimedAt).toEqual(expect.any(String));
    expect(await client.release({ ids: [b!.id], claimToken })).toEqual({
      ok: true,
      value: { releasedIds: [b!.id], notFoundIds: [] },
    });
    expect(await client.markApplied({ ids: [a!.id], claimToken })).toEqual({
      ok: true,
      value: { appliedIds: [a!.id], skippedIds: [], notFoundIds: [] },
    });
    expect(logs.join('\n')).not.toContain(daemon.handle.token);
  });

  it('claim: true → POST /changes/claim; otherwise GET /changes/pending without a claim query', async () => {
    writeRuntimeJson(home, { pid: process.pid, port: 45678, version: '0.1.0' });
    writePairingToken(home, FAKE_TOKEN);
    const seen: Array<{
      url: string;
      method: string;
      headers: Record<string, string>;
      body?: string;
    }> = [];
    const client = createDaemonClient({
      homeDir: home,
      fetchFn: async (input, init) => {
        seen.push({
          url: input,
          method: init.method ?? 'GET',
          headers: init.headers as Record<string, string>,
          ...(typeof init.body === 'string' ? { body: init.body } : {}),
        });
        if (input.endsWith('/changes/claim')) {
          return new Response(
            JSON.stringify({ claimed: [], claimedAt: '2026-12-04T01:02:03.000Z' }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ changes: [] }), { status: 200 });
      },
    });

    await client.listPending({ limit: 5, workspaceRoot: '/work/app', claim: true });
    await client.listPending({ limit: 5, workspaceRoot: '/work/app' });
    expect(seen).toEqual([
      {
        url: 'http://127.0.0.1:45678/changes/claim',
        method: 'POST',
        headers: { 'x-csspicker-token': FAKE_TOKEN, 'content-type': 'application/json' },
        body: JSON.stringify({
          limit: 5,
          workspaceRoot: '/work/app',
          acceptKinds: ['text_change'],
        }),
      },
      {
        url: 'http://127.0.0.1:45678/changes/pending?limit=5&workspaceRoot=%2Fwork%2Fapp&acceptKinds=text_change',
        method: 'GET',
        headers: { 'x-csspicker-token': FAKE_TOKEN },
      },
    ]);
  });

  it('sends acceptKinds so text_change items are returned and claimed (INT-20261225-011038)', async () => {
    const daemon = await start();
    const textItem = textChangeDraftInput({
      textChange: { before: '로그인', after: '시작하기', origin: 'unknown' },
    });
    const res = await daemon.json('POST', '/changes', { items: [textItem] });
    const [stored] = PostChangesResponseSchema.parse(res.json()).changes;
    const client = createDaemonClient({ homeDir: home, logger });

    const listed = await client.listPending({});
    expect(listed.ok && listed.value.changes.map((c) => c.id)).toEqual([stored!.id]);
    expect(
      listed.ok && listed.value.warnings?.some((w) => w.code === 'unsupported-change-kind'),
    ).toBeFalsy();

    const claimed = await client.listPending({ claim: true });
    expect(claimed.ok && claimed.value.changes.map((c) => [c.id, c.status])).toEqual([
      [stored!.id, 'claimed'],
    ]);
    expect(
      claimed.ok && claimed.value.warnings?.some((w) => w.code === 'unsupported-change-kind'),
    ).toBeFalsy();
  });

  it('renew → POST /changes/renew and claimToken is forwarded only when given (INT-20261206-185959)', async () => {
    writeRuntimeJson(home, { pid: process.pid, port: 45678, version: '0.1.0' });
    writePairingToken(home, FAKE_TOKEN);
    const claimToken = 'c'.repeat(64);
    const seen: Array<{ url: string; method: string; body?: string }> = [];
    const client = createDaemonClient({
      homeDir: home,
      fetchFn: async (input, init) => {
        seen.push({
          url: input,
          method: init.method ?? 'GET',
          ...(typeof init.body === 'string' ? { body: init.body } : {}),
        });
        if (input.endsWith('/changes/renew')) {
          return new Response(
            JSON.stringify({
              renewedIds: ['a'],
              notFoundIds: [],
              claimedAt: '2026-12-04T01:02:03.000Z',
            }),
            { status: 200 },
          );
        }
        if (input.endsWith('/changes/applied')) {
          return new Response(JSON.stringify({ appliedIds: [], skippedIds: [], notFoundIds: [] }), {
            status: 200,
          });
        }
        return new Response(JSON.stringify({ releasedIds: [], notFoundIds: [] }), {
          status: 200,
        });
      },
    });

    expect(await client.renew({ ids: ['a'], claimToken })).toEqual({
      ok: true,
      value: { renewedIds: ['a'], notFoundIds: [], claimedAt: '2026-12-04T01:02:03.000Z' },
    });
    await client.markApplied({ ids: ['a'] });
    await client.markApplied({ ids: ['a'], claimToken });
    await client.release({ ids: ['a'] });
    await client.release({ ids: ['a'], claimToken });
    expect(seen).toEqual([
      {
        url: 'http://127.0.0.1:45678/changes/renew',
        method: 'POST',
        body: JSON.stringify({ ids: ['a'], claimToken }),
      },
      {
        url: 'http://127.0.0.1:45678/changes/applied',
        method: 'POST',
        body: JSON.stringify({ ids: ['a'] }),
      },
      {
        url: 'http://127.0.0.1:45678/changes/applied',
        method: 'POST',
        body: JSON.stringify({ ids: ['a'], claimToken }),
      },
      {
        url: 'http://127.0.0.1:45678/changes/release',
        method: 'POST',
        body: JSON.stringify({ ids: ['a'] }),
      },
      {
        url: 'http://127.0.0.1:45678/changes/release',
        method: 'POST',
        body: JSON.stringify({ ids: ['a'], claimToken }),
      },
    ]);
  });

  it('409 claim-token-mismatch → DaemonRequestError with a fixed message and no token (AC-07)', async () => {
    const daemon = await start();
    const res = await daemon.json('POST', '/changes', { items: [draftInput()] });
    const [a] = PostChangesResponseSchema.parse(res.json()).changes;
    const client = createDaemonClient({ homeDir: home, logger });
    const pending = await client.listPending({ claim: true });
    const claimToken = pending.ok ? (pending.value.claimToken ?? '') : '';
    const wrong = 'd'.repeat(64);
    for (const call of [
      () => client.renew({ ids: [a!.id], claimToken: wrong }),
      () => client.markApplied({ ids: [a!.id], claimToken: wrong }),
      () => client.release({ ids: [a!.id] }),
    ]) {
      const error = await call().then(
        () => undefined,
        (caught: unknown) => caught,
      );
      expect(error).toBeInstanceOf(DaemonRequestError);
      const { message, status } = error as DaemonRequestError;
      expect(status).toBe(409);
      expect(message).toContain('409');
      expect(message).toContain('claim-token-mismatch');
      expect(message).not.toContain(wrong);
      expect(message).not.toContain(claimToken);
    }
    const joined = logs.join('\n');
    expect(joined).not.toContain(wrong);
    expect(joined).not.toContain(claimToken);
  });

  it('401 after a token rotation → reloads runtime.json + pairing-token once and succeeds', async () => {
    const first = await start();
    const client = createDaemonClient({ homeDir: home, logger });
    expect((await client.listPending({})).ok).toBe(true);
    await first.stop();
    daemons.splice(daemons.indexOf(first), 1);

    const rotated = 'a'.repeat(64);
    writePairingToken(home, rotated);
    const second = await start(first.handle.port);
    expect(second.handle.port).toBe(first.handle.port);
    expect(second.handle.token).toBe(rotated);
    expect(await client.listPending({})).toMatchObject({ ok: true, value: { changes: [] } });
    const joined = logs.join('\n');
    expect(joined).toContain('reloaded runtime.json');
    expect(joined).not.toContain(first.handle.token);
    expect(joined).not.toContain(second.handle.token);
  });

  it('daemon restarted on another port → refused cached port reloads runtime.json and succeeds', async () => {
    const first = await start();
    const client = createDaemonClient({ homeDir: home, logger });
    expect((await client.listPending({})).ok).toBe(true);
    await first.stop();
    daemons.splice(daemons.indexOf(first), 1);
    await start();
    expect((await client.listPending({})).ok).toBe(true);
  });

  it('401 persists after reload (forged pairing-token) → daemon-token-mismatch', async () => {
    const daemon = await start();
    writePairingToken(home, FAKE_TOKEN);
    const client = createDaemonClient({ homeDir: home, logger });
    const error = expectError(await client.listPending({}), 'daemon-token-mismatch');
    expect(error.message).not.toContain(FAKE_TOKEN);
    expect(logs.join('\n')).not.toContain(FAKE_TOKEN);
    expect(logs.join('\n')).not.toContain(daemon.handle.token);
  });

  it('runtime.json or pairing-token missing → daemon-not-running', async () => {
    const client = createDaemonClient({ homeDir: home });
    expectError(await client.markApplied({ ids: [] }), 'daemon-not-running');

    writeRuntimeJson(home, { pid: process.pid, port: 45678, version: '0.1.0' });
    expectError(await client.listPending({}), 'daemon-not-running');
  });

  it('stale runtime.json (pid not alive) → daemon-not-running', async () => {
    writeRuntimeJson(home, { pid: 424242, port: await getFreePort(), version: '0.1.0' });
    writePairingToken(home, FAKE_TOKEN);
    const client = createDaemonClient({ homeDir: home, discovery: { isPidAlive: () => false } });
    expectError(await client.listPending({}), 'daemon-not-running');
  });

  it('closed port with a live pid (ECONNREFUSED) → daemon-unreachable', async () => {
    const port = await getFreePort();
    writeRuntimeJson(home, { pid: process.pid, port, version: '0.1.0' });
    writePairingToken(home, FAKE_TOKEN);
    const client = createDaemonClient({ homeDir: home });
    const error = expectError(await client.release({ ids: [] }), 'daemon-unreachable');
    expect(error.message).toContain('ECONNREFUSED');
    expect(error.message).not.toContain(FAKE_TOKEN);
  });

  it('request timeout → daemon-unreachable', async () => {
    writeRuntimeJson(home, { pid: process.pid, port: await getFreePort(), version: '0.1.0' });
    writePairingToken(home, FAKE_TOKEN);
    const client = createDaemonClient({
      homeDir: home,
      timeoutMs: 20,
      fetchFn: (_input, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    });
    expect(expectError(await client.listPending({}), 'daemon-unreachable').message).toContain(
      'timeout',
    );
  });

  it('surfaces 429 reason and retryAfterMs without retrying (FR-10 · AC-10)', async () => {
    writeRuntimeJson(home, { pid: process.pid, port: 45679, version: '0.1.0' });
    writePairingToken(home, FAKE_TOKEN);
    const fetchFn = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: 'too-many-requests',
            reason: 'concurrency-limit',
            retryAfterMs: 1_000,
          }),
          { status: 429, headers: { 'content-type': 'application/json' } },
        ),
    );
    const client = createDaemonClient({ homeDir: home, fetchFn });

    const error = await client.listPending({}).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DaemonRequestError);
    if (error instanceof DaemonRequestError) {
      expect(error.status).toBe(429);
      expect(error.message).toContain('concurrency-limit');
      expect(error.message).toContain('1000');
      expect(error.message).toContain('not retried automatically');
    }
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('non-401 HTTP failures and schema mismatches throw DaemonRequestError', async () => {
    const daemon = await start();
    const client = createDaemonClient({ homeDir: home });
    await expect(client.getScreenshot({ screenshotId: 'missing' })).rejects.toBeInstanceOf(
      DaemonRequestError,
    );
    const broken = createDaemonClient({
      homeDir: home,
      fetchFn: async () => new Response(JSON.stringify({ nope: true }), { status: 200 }),
    });
    await expect(broken.listPending({})).rejects.toThrow('does not match the shared schema');
    expect(daemon.handle.token.length).toBe(64);
  });

  it('proxies previewStyles, getPreviewStatus, and clearPreview to the daemon', async () => {
    await start();
    const client = createDaemonClient({ homeDir: home, logger });

    const created = await client.previewStyles({
      title: 'Button hover',
      workspaceRoot: '/work/app',
      variants: [
        {
          variantId: 'v1',
          label: 'Soft',
          patches: [
            {
              target: { kind: 'selector', cssSelector: '.btn' },
              declarations: [{ property: 'border-radius', value: '8px' }],
            },
          ],
        },
      ],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    const { previewId } = created.value.preview;

    const byId = await client.getPreviewStatus({ previewId });
    expect(byId.ok && byId.value.previews.map((p) => p.previewId)).toEqual([previewId]);

    const byWorkspace = await client.getPreviewStatus({ workspaceRoot: '/work/app' });
    expect(byWorkspace.ok && byWorkspace.value.previews.map((p) => p.previewId)).toEqual([
      previewId,
    ]);

    const cleared = await client.clearPreview({ previewIds: [previewId, 'missing'] });
    expect(cleared).toEqual({
      ok: true,
      value: { clearedIds: [previewId], notFoundIds: ['missing'] },
    });

    const openAfterClear = await client.getPreviewStatus({});
    expect(openAfterClear.ok && openAfterClear.value.previews).toEqual([]);

    const closedAfterClear = await client.getPreviewStatus({ includeClosed: true });
    expect(closedAfterClear.ok && closedAfterClear.value.previews[0]?.status).toBe('cleared');

    await expect(client.getPreviewStatus({ previewId: 'missing' })).rejects.toBeInstanceOf(
      DaemonRequestError,
    );
  });
});
