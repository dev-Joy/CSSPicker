import { spawn as nodeSpawn } from 'node:child_process';
import { chmod, mkdir, mkdtemp, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  GetAgentsResponseSchema,
  GetRunResponseSchema,
  PendingResponseSchema,
  PostChangesResponseSchema,
  PostRunResponseSchema,
  PutAgentConfigResponseSchema,
  RunErrorSchema,
  type WsServerEvent,
} from '@csspicker/shared';
import type { DaemonDeps } from '../server.js';
import {
  EXTENSION_ORIGIN,
  createTempHome,
  removeTempHome,
  startTestDaemon,
  type TestDaemon,
  type WsClient,
} from '../testing/daemon-harness.js';
import { draftInput } from '../testing/fixtures.js';
import { mockExecFile } from '../testing/mock-exec-file.js';
import { mockSpawn, type SpawnCall } from '../testing/mock-spawn.js';

// INT-20261215-140846 AC-01·AC-02·AC-04·AC-05·AC-06 — /agents · /runs 통합 검증(실제 CLI 미호출).
const FAKE_CLI = fileURLToPath(new URL('../testing/fake-agent-cli.mjs', import.meta.url));
const EXT = { Origin: EXTENSION_ORIGIN };

let binDir = '';
let projectRoot = '';
const daemons: TestDaemon[] = [];
const sockets: WsClient[] = [];
const extraHomes: string[] = [];

beforeEach(async () => {
  binDir = await realpath(await mkdtemp(join(tmpdir(), 'csspicker-bin-')));
  projectRoot = await realpath(await mkdtemp(join(tmpdir(), 'csspicker-project-')));
  await mkdir(join(projectRoot, 'src'), { recursive: true });
  for (const name of ['claude', 'gemini']) {
    const file = join(binDir, name);
    await writeFile(file, '#!/bin/sh\nexit 0\n');
    await chmod(file, 0o755);
  }
});

afterEach(async () => {
  sockets.splice(0).forEach((ws) => ws.close());
  await Promise.all(daemons.splice(0).map((daemon) => daemon.stop()));
  await Promise.all(extraHomes.splice(0).map((home) => removeTempHome(home)));
  await rm(binDir, { recursive: true, force: true });
  await rm(projectRoot, { recursive: true, force: true });
});

const agentDeps = (
  spawn: DaemonDeps['agentSpawn'],
  extra: Partial<DaemonDeps> = {},
): Partial<DaemonDeps> => ({
  agentSpawn: spawn,
  agentExecFile: mockExecFile((file) => `${file.endsWith('gemini') ? '0.9.0' : '2.1.0'}\n`)
    .execFile,
  agentEnv: { PATH: binDir, CSSPICKER_PORT: '1' },
  platform: process.platform,
  ...extra,
});

const start = async (
  spawn: DaemonDeps['agentSpawn'],
  options: { homeDir?: string; runTimeoutMs?: number; extra?: Partial<DaemonDeps> } = {},
) => {
  const daemon = await startTestDaemon({
    ...(options.homeDir === undefined ? {} : { homeDir: options.homeDir }),
    ...(options.runTimeoutMs === undefined ? {} : { runTimeoutMs: options.runTimeoutMs }),
    deps: agentDeps(spawn, options.extra),
  });
  daemons.push(daemon);
  return daemon;
};

const queueChange = async (daemon: TestDaemon): Promise<string> => {
  const bind = await daemon.json(
    'PUT',
    '/project-roots',
    { origin: 'http://localhost:5173', projectRoot },
    EXT,
  );
  expect(bind.status).toBe(200);
  const res = await daemon.json('POST', '/changes', { items: [draftInput()] }, EXT);
  expect(res.status).toBe(200);
  const id = PostChangesResponseSchema.parse(res.json()).changes[0]?.id;
  expect(id).toBeDefined();
  return id ?? '';
};

const connect = async (daemon: TestDaemon): Promise<WsClient> => {
  const ws = await daemon.connectWs();
  sockets.push(ws);
  return ws;
};

const sequence = (events: readonly WsServerEvent[]): string[] =>
  events
    .filter(
      (event) =>
        event.type.startsWith('run:') ||
        event.type === 'change:claimed' ||
        event.type === 'change:applied' ||
        event.type === 'change:released',
    )
    .filter((event) => event.type !== 'run:log')
    .map((event) => event.type);

describe('/agents', () => {
  it('requires a valid token on every new endpoint', async () => {
    const daemon = await start(mockSpawn().spawn);
    const bad = { 'x-csspicker-token': 'b'.repeat(64), ...EXT };
    const cases: Array<[string, string]> = [
      ['GET', '/agents'],
      ['PUT', '/agents/config'],
      ['POST', '/runs'],
      ['GET', '/runs/x'],
      ['POST', '/runs/x/cancel'],
    ];
    for (const [method, path] of cases) {
      const res = await daemon.json(method, path, method === 'GET' ? undefined : {}, bad);
      expect(res.status, `${method} ${path}`).toBe(401);
    }
    const wrongHost = await daemon.request({ method: 'GET', path: '/agents', host: 'evil.test' });
    expect(wrongHost.status).toBe(403);
  });

  it('detects agents, persists the preference with 0600 and survives restart', async () => {
    const homeDir = await createTempHome();
    extraHomes.push(homeDir);
    const daemon = await start(mockSpawn().spawn, { homeDir });
    const agents = GetAgentsResponseSchema.parse((await daemon.json('GET', '/agents')).json());
    expect(agents.agents.map((agent) => [agent.id, agent.available, agent.version])).toEqual([
      ['claude', true, '2.1.0'],
      ['codex', false, null],
      ['opencode', false, null],
      ['gemini', true, '0.9.0'],
    ]);
    expect(agents).toMatchObject({ preference: 'auto', activeAgentId: 'claude' });

    expect((await daemon.json('PUT', '/agents/config', { preference: 'gemini' })).status).toBe(403);
    const put = await daemon.json('PUT', '/agents/config', { preference: 'gemini' }, EXT);
    expect(PutAgentConfigResponseSchema.parse(put.json())).toEqual({
      preference: 'gemini',
      activeAgentId: 'gemini',
    });
    expect((await daemon.json('PUT', '/agents/config', { preference: 'vim' }, EXT)).status).toBe(
      400,
    );
    if (process.platform !== 'win32') {
      expect((await stat(join(homeDir, '.csspicker', 'agent-config.json'))).mode & 0o777).toBe(
        0o600,
      );
    }
    await daemon.stop();
    daemons.splice(daemons.indexOf(daemon), 1);

    const restarted = await start(mockSpawn().spawn, { homeDir });
    const again = GetAgentsResponseSchema.parse(
      (await restarted.json('GET', '/agents?refresh=1')).json(),
    );
    expect(again).toMatchObject({ preference: 'gemini', activeAgentId: 'gemini' });
  });
});

describe('/runs', () => {
  it('streams a successful run over /ws in order with masked logs', async () => {
    let child: SpawnCall | undefined;
    const daemon = await start(
      mockSpawn((call) => {
        child = call;
      }).spawn,
    );
    const ws = await connect(daemon);
    const id = await queueChange(daemon);

    expect((await daemon.json('POST', '/runs', { changeIds: [id] })).status).toBe(403);
    const res = await daemon.json('POST', '/runs', { changeIds: [id] }, EXT);
    expect(res.status).toBe(202);
    const { run } = PostRunResponseSchema.parse(res.json());
    expect(child?.options).toMatchObject({ cwd: projectRoot, shell: false, windowsHide: true });
    expect(child?.options.env).toEqual({ PATH: binDir });

    child?.child.stdout(`token ${daemon.handle.token} used\n`);
    child?.child.stderr('progress\n');
    await ws.waitFor(
      (event) => event.type === 'run:log' && event.payload.entry.stream === 'stderr',
    );
    child?.child.exit(0);
    await ws.waitFor((event) => event.type === 'run:completed');

    expect(sequence(ws.events)).toEqual([
      'change:claimed',
      'run:started',
      'change:applied',
      'run:completed',
    ]);
    const logText = ws.events
      .flatMap((event) => (event.type === 'run:log' ? [event.payload.entry.text] : []))
      .join('');
    expect(logText).toContain('token [REDACTED] used');
    expect(logText).not.toContain(daemon.handle.token);

    const detail = GetRunResponseSchema.parse(
      (await daemon.json('GET', `/runs/${run.runId}`)).json(),
    );
    expect(detail.run.status).toBe('completed');
    expect(detail.logs.length).toBeGreaterThan(0);
    const missing = await daemon.json('GET', '/runs/nope');
    expect(missing.status).toBe(404);
    expect(RunErrorSchema.parse(missing.json()).error).toBe('run-not-found');
  });

  it('rejects duplicates, releases failed runs for MCP pickup and handles cancel', async () => {
    const calls: SpawnCall[] = [];
    const daemon = await start(mockSpawn((call) => calls.push(call)).spawn, {
      extra: {
        killTree: (pid) =>
          calls.find((call) => call.child.process.pid === pid)?.child.exit(null, 'SIGTERM'),
      },
    });
    const ws = await connect(daemon);
    const a = await queueChange(daemon);
    const b = await queueChange(daemon);

    const first = PostRunResponseSchema.parse(
      (await daemon.json('POST', '/runs', { changeIds: [a] }, EXT)).json(),
    );
    const dup = await daemon.json('POST', '/runs', { changeIds: [b] }, EXT);
    expect(dup.status).toBe(409);
    expect(RunErrorSchema.parse(dup.json())).toMatchObject({
      error: 'run-already-active',
      activeRunId: first.run.runId,
    });

    calls[0]?.child.exit(2);
    await ws.waitFor((event) => event.type === 'run:failed');
    const pending = PendingResponseSchema.parse(
      (await daemon.json('GET', '/changes/pending')).json(),
    );
    expect(pending.changes.map((change) => change.id)).toEqual(expect.arrayContaining([a, b]));

    const second = PostRunResponseSchema.parse(
      (await daemon.json('POST', '/runs', { changeIds: [b] }, EXT)).json(),
    );
    expect((await daemon.json('POST', `/runs/${second.run.runId}/cancel`)).status).toBe(403);
    const cancel = await daemon.json('POST', `/runs/${second.run.runId}/cancel`, undefined, EXT);
    expect(cancel.status).toBe(200);
    await ws.waitFor((event) => event.type === 'run:cancelled');
    const again = await daemon.json('POST', `/runs/${second.run.runId}/cancel`, undefined, EXT);
    expect(again.status).toBe(409);
    expect((await daemon.json('POST', '/runs/unknown/cancel', undefined, EXT)).status).toBe(404);
    expect(ws.events.filter((event) => event.type === 'change:released')).toHaveLength(2);

    const injected = await daemon.json('POST', '/runs', { changeIds: [a], binary: '/bin/sh' }, EXT);
    expect(injected.status).toBe(400);
  });

  it('returns 400 when the project root is unresolved', async () => {
    const daemon = await start(mockSpawn().spawn);
    const res = await daemon.json(
      'POST',
      '/changes',
      {
        items: [draftInput({ origin: 'http://localhost:4999', pageUrl: 'http://localhost:4999/' })],
      },
      EXT,
    );
    const id = PostChangesResponseSchema.parse(res.json()).changes[0]?.id ?? '';
    const run = await daemon.json('POST', '/runs', { changeIds: [id] }, EXT);
    expect(run.status).toBe(400);
    expect(RunErrorSchema.parse(run.json()).error).toBe('project-root-unresolved');
  });
});

describe.skipIf(process.platform === 'win32')('/runs with a real child process', () => {
  const realSpawn =
    (flags: string[]): DaemonDeps['agentSpawn'] =>
    (_command, _args, options) =>
      nodeSpawn(process.execPath, [FAKE_CLI, ...flags], options);

  it('pipes the prompt via stdin and completes', async () => {
    const daemon = await start(realSpawn(['--exit=0', '--print-env=CSSPICKER_PORT']));
    const ws = await connect(daemon);
    const id = await queueChange(daemon);
    await daemon.json('POST', '/runs', { changeIds: [id] }, EXT);
    await ws.waitFor((event) => event.type === 'run:completed', 5_000);
    const text = ws.events
      .flatMap((event) => (event.type === 'run:log' ? [event.payload.entry.text] : []))
      .join('');
    expect(text).toMatch(/received \d+ chars/);
    expect(text).toContain('env:CSSPICKER_PORT=<unset>');
  });

  it('times out and kills a hanging child', async () => {
    const daemon = await start(realSpawn(['--sleep=60000']), { runTimeoutMs: 300 });
    const ws = await connect(daemon);
    const id = await queueChange(daemon);
    await daemon.json('POST', '/runs', { changeIds: [id] }, EXT);
    const failed = await ws.waitFor((event) => event.type === 'run:failed', 8_000);
    expect(failed.type === 'run:failed' && failed.payload.run.errorMessage).toBe(
      'Execution timed out',
    );
  });

  it('kills the active child on daemon close', async () => {
    const daemon = await start(realSpawn(['--sleep=60000']));
    const ws = await connect(daemon);
    const id = await queueChange(daemon);
    const res = PostRunResponseSchema.parse(
      (await daemon.json('POST', '/runs', { changeIds: [id] }, EXT)).json(),
    );
    await ws.waitFor((event) => event.type === 'run:log', 5_000);
    await daemon.handle.close();
    expect(
      ws.events.some(
        (event) => event.type === 'run:cancelled' && event.payload.run.runId === res.run.runId,
      ),
    ).toBe(true);
  });
});
