import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AgentPreference, PendingChange, WsServerEvent } from '@csspicker/shared';
import { createChangeStore, type ChangeStore } from '../change-store.js';
import { nodeFsDeps } from '../fs-deps.js';
import { createLogger } from '../logger.js';
import { pendingChange } from '../testing/fixtures.js';
import { mockSpawn, type SpawnCall } from '../testing/mock-spawn.js';
import type { AgentConfigStore } from './agent-config-store.js';
import type { AgentDiscovery, ResolvedAgent } from './discovery.js';
import type { KillSignal } from './process-control.js';
import {
  createRunnerService,
  sanitizeEnv,
  type RunnerService,
  type RunnerTimers,
} from './runner-service.js';

const TOKEN = 'f'.repeat(64);

const agent = (id: ResolvedAgent['id'], available = true): ResolvedAgent => ({
  id,
  displayName: id,
  available,
  version: available ? '1.0.0' : null,
  binaryPath: available ? `/opt/bin/${id}` : null,
  reason: available ? null : 'not-found',
  spawnTarget: available ? { command: `/opt/bin/${id}`, prefixArgs: [] } : null,
});

type Harness = {
  readonly runner: RunnerService;
  readonly store: ChangeStore;
  readonly events: WsServerEvent[];
  readonly calls: SpawnCall[];
  readonly signals: Array<[number, KillSignal]>;
  readonly intervals: Array<{ callback: () => void; ms: number }>;
  readonly root: string;
  add(...changes: PendingChange[]): PendingChange[];
};

let root = '';
let home = '';

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'csspicker-run-root-')));
  home = await realpath(await mkdtemp(join(tmpdir(), 'csspicker-run-home-')));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(home, { recursive: true, force: true });
});

const setup = (
  options: {
    agents?: ResolvedAgent[];
    preference?: AgentPreference;
    resolveRoot?: (origin: string) => string | undefined;
    runTimeoutMs?: number;
    onKill?: (call: SpawnCall | undefined, signal: KillSignal) => void;
    onSpawn?: (call: SpawnCall) => void;
    discoveryGate?: Promise<void>;
    secrets?: () => readonly string[];
    refreshSecrets?: () => Promise<void>;
    env?: Record<string, string>;
  } = {},
): Harness => {
  const events: WsServerEvent[] = [];
  const emit = (event: WsServerEvent): void => {
    events.push(event);
  };
  const store = createChangeStore({ claimTimeoutMs: 60_000, emit });
  const { spawn, calls } = mockSpawn(options.onSpawn);
  const signals: Array<[number, KillSignal]> = [];
  const intervals: Array<{ callback: () => void; ms: number }> = [];
  const timers: RunnerTimers = {
    setTimeout: (callback, ms) => setTimeout(callback, ms),
    clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    setInterval: (callback, ms) => {
      const entry = { callback, ms };
      intervals.push(entry);
      return entry;
    },
    clearInterval: (handle) => {
      const index = intervals.indexOf(handle as (typeof intervals)[number]);
      if (index >= 0) {
        intervals.splice(index, 1);
      }
    },
  };
  const discovery: AgentDiscovery = {
    list: async () => {
      await options.discoveryGate;
      return (
        options.agents ?? [
          agent('claude'),
          agent('codex', false),
          agent('opencode'),
          agent('gemini', false),
        ]
      );
    },
  };
  let preference: AgentPreference = options.preference ?? 'auto';
  const config: AgentConfigStore = {
    get: () => preference,
    set: async (next) => {
      preference = next;
    },
  };
  const runner = createRunnerService({
    store,
    discovery,
    config,
    rootResolver: {
      resolve: async ({ origin }) => {
        const projectRoot = options.resolveRoot === undefined ? root : options.resolveRoot(origin);
        return projectRoot === undefined
          ? { source: 'unresolved' }
          : { projectRoot, source: 'manual-binding' };
      },
    },
    fs: nodeFsDeps,
    homeDir: home,
    runtime: 'linux',
    platform: 'linux',
    emit,
    spawn,
    killTree: (pid, signal) => {
      signals.push([pid, signal]);
      options.onKill?.(
        calls.find((call) => call.child.process.pid === pid),
        signal,
      );
    },
    env: {
      PATH: '/usr/bin',
      CSSPICKER_PORT: '19520',
      LEAK: `x${TOKEN}`,
      HOME: home,
      ...options.env,
    },
    secrets: options.secrets ?? (() => [TOKEN]),
    envSecrets: () => [TOKEN],
    ...(options.refreshSecrets === undefined ? {} : { refreshSecrets: options.refreshSecrets }),
    now: () => Date.parse('2026-12-16T00:00:00.000Z'),
    randomUUID: (() => {
      let n = 0;
      return () => `run-${++n}`;
    })(),
    runTimeoutMs: options.runTimeoutMs ?? 60_000,
    claimTimeoutMs: 10_000,
    logger: createLogger({ sink: () => undefined }),
    timers,
    killGraceMs: 20,
    logFlushMs: 1,
  });
  return {
    runner,
    store,
    events,
    calls,
    signals,
    intervals,
    root,
    add: (...changes) => {
      store.add(changes);
      return changes;
    },
  };
};

const waitFor = async (predicate: () => boolean, timeoutMs = 2_000): Promise<void> => {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
};

const types = (events: readonly WsServerEvent[]): string[] =>
  events
    .filter((event) => event.type !== 'change:pending' && event.type !== 'run:log')
    .map((event) => event.type);

const statusOf = (store: ChangeStore, id: string): string | undefined =>
  store.getByIds([id]).changes[0]?.status;

describe('createRunnerService.start', () => {
  it('spawns with shell:false, verified cwd, fixed args and sanitized env', async () => {
    const h = setup();
    const [change] = h.add(pendingChange({ note: 'x; rm -rf ~ && $(id) `id`' }));
    const result = await h.runner.start({ changeIds: [change!.id] });
    expect(result.ok).toBe(true);
    const call = h.calls[0]!;
    expect(call.command).toBe('/opt/bin/claude');
    expect(call.args).toEqual([
      '-p',
      '--permission-mode',
      'acceptEdits',
      '--output-format',
      'text',
    ]);
    expect(call.options).toMatchObject({
      cwd: h.root,
      shell: false,
      windowsHide: true,
      detached: true,
    });
    expect(call.options.env).toEqual({ PATH: '/usr/bin', HOME: home });
    await waitFor(() => call.child.stdinText().length > 0);
    expect(call.child.stdinText()).toContain('x; rm -rf ~ && $(id) `id`');
    expect(call.child.stdinText()).toContain('인라인 `style` 속성을 직접 삽입하지 마십시오');
    call.child.exit(0);
  });

  it('applies changes and emits events in order on success with masked logs', async () => {
    const h = setup();
    const [change] = h.add(pendingChange());
    await h.runner.start({ changeIds: [change!.id] });
    const child = h.calls[0]!.child;
    child.stdout(`working with ${TOKEN}\n`);
    child.stderr('warn\n');
    await waitFor(() => h.events.some((event) => event.type === 'run:log'));
    child.exit(0);
    await waitFor(() => h.events.some((event) => event.type === 'run:completed'));
    expect(types(h.events)).toEqual([
      'change:claimed',
      'run:started',
      'change:applied',
      'run:completed',
    ]);
    const logs = h.events.flatMap((event) =>
      event.type === 'run:log' ? [event.payload.entry.text] : [],
    );
    expect(logs.join('')).toContain('[REDACTED]');
    expect(logs.join('')).not.toContain(TOKEN);
    expect(statusOf(h.store, change!.id)).toBe('applied');
    expect(h.runner.activeRunId()).toBeNull();
    const finished = h.runner.get('run-1');
    expect(finished?.run).toMatchObject({ status: 'completed', exitCode: 0 });
    expect(finished?.logs.length).toBeGreaterThan(0);
    expect(h.intervals).toHaveLength(0);
  });

  it('releases claims on non-zero exit and on spawn errors', async () => {
    const h = setup();
    const [a, b] = h.add(pendingChange(), pendingChange());
    await h.runner.start({ changeIds: [a!.id] });
    h.calls[0]!.child.exit(1);
    await waitFor(() => h.events.some((event) => event.type === 'run:failed'));
    expect(statusOf(h.store, a!.id)).toBe('pending');
    expect(h.runner.get('run-1')?.run.errorMessage).toBe('agent exited with code 1');

    await h.runner.start({ changeIds: [b!.id] });
    h.calls[1]!.child.fail(Object.assign(new Error(`spawn ENOENT ${TOKEN}`), { code: 'ENOENT' }));
    await waitFor(() => h.runner.get('run-2')?.run.status === 'failed');
    expect(statusOf(h.store, b!.id)).toBe('pending');
    expect(h.runner.get('run-2')?.run.errorMessage).toBe('spawn ENOENT [REDACTED]');
    expect(types(h.events).filter((type) => type === 'change:released')).toHaveLength(2);
  });

  it('terminates with SIGTERM → SIGKILL on timeout and reports failure', async () => {
    const h = setup({
      runTimeoutMs: 20,
      onKill: (call, signal) => {
        if (signal === 'SIGKILL') {
          call?.child.exit(null, 'SIGKILL');
        }
      },
    });
    const [change] = h.add(pendingChange());
    await h.runner.start({ changeIds: [change!.id] });
    await waitFor(() => h.events.some((event) => event.type === 'run:failed'));
    expect(h.signals.map(([, signal]) => signal)).toEqual(['SIGTERM', 'SIGKILL']);
    expect(h.runner.get('run-1')?.run.errorMessage).toBe('Execution timed out');
    expect(statusOf(h.store, change!.id)).toBe('pending');
  });

  it('rejects a concurrent second start with run-already-active', async () => {
    const h = setup();
    const [a, b] = h.add(pendingChange(), pendingChange());
    const [first, second] = await Promise.all([
      h.runner.start({ changeIds: [a!.id] }),
      h.runner.start({ changeIds: [b!.id] }),
    ]);
    expect(first.ok).toBe(true);
    expect(second).toMatchObject({
      ok: false,
      status: 409,
      body: { error: 'run-already-active' },
    });
    const third = await h.runner.start({ changeIds: [b!.id] });
    expect(third).toMatchObject({
      status: 409,
      body: { error: 'run-already-active', activeRunId: 'run-1' },
    });
    h.calls[0]!.child.exit(0);
  });

  it('rejects changes already claimed by MCP without changing state', async () => {
    const h = setup();
    const [a, b] = h.add(pendingChange(), pendingChange());
    h.store.claim({ ids: [a!.id] });
    const eventsBefore = h.events.length;
    const result = await h.runner.start({ changeIds: [a!.id, b!.id] });
    expect(result).toMatchObject({
      status: 409,
      body: { error: 'changes-already-claimed', changeIds: [a!.id] },
    });
    expect(statusOf(h.store, b!.id)).toBe('pending');
    expect(h.events.length).toBe(eventsBefore);
    expect(h.calls).toHaveLength(0);
  });

  it('returns 404 for unknown ids and 400 for unresolved or unsafe roots and missing agents', async () => {
    const unknown = await setup().runner.start({ changeIds: ['nope'] });
    expect(unknown).toMatchObject({
      status: 404,
      body: { error: 'changes-not-found', changeIds: ['nope'] },
    });

    const unresolved = setup({ resolveRoot: () => undefined });
    const [u] = unresolved.add(pendingChange());
    expect(await unresolved.runner.start({ changeIds: [u!.id] })).toMatchObject({
      status: 400,
      body: { error: 'project-root-unresolved' },
    });

    const other = await realpath(await mkdtemp(join(tmpdir(), 'csspicker-run-other-')));
    try {
      const multi = setup({
        resolveRoot: (origin) => (origin.includes('3000') ? other : root),
      });
      const changes = multi.add(
        pendingChange(),
        pendingChange({ origin: 'http://localhost:3000' }),
      );
      expect(await multi.runner.start({ changeIds: changes.map((c) => c.id) })).toMatchObject({
        status: 400,
        body: { error: 'project-root-unresolved' },
      });
      const mismatch = setup();
      const [m] = mismatch.add(pendingChange());
      expect(await mismatch.runner.start({ changeIds: [m!.id], projectRoot: other })).toMatchObject(
        {
          status: 400,
          body: { error: 'project-root-unresolved' },
        },
      );
    } finally {
      await rm(other, { recursive: true, force: true });
    }

    const homeRoot = setup({ resolveRoot: () => home });
    const [hr] = homeRoot.add(pendingChange());
    expect(await homeRoot.runner.start({ changeIds: [hr!.id] })).toMatchObject({
      status: 400,
      body: { error: 'project-root-unresolved' },
    });

    const none = setup({
      agents: [agent('claude', false)],
      preference: 'auto',
    });
    const [n] = none.add(pendingChange());
    expect(await none.runner.start({ changeIds: [n!.id] })).toMatchObject({
      status: 400,
      body: { error: 'no-available-agent' },
    });
    const explicit = setup({ preference: 'gemini' });
    const [e] = explicit.add(pendingChange());
    expect(await explicit.runner.start({ changeIds: [e!.id] })).toMatchObject({
      status: 400,
      body: { error: 'no-available-agent' },
    });
    expect(statusOf(explicit.store, e!.id)).toBe('pending');
  });

  it('honours an explicit agentId and passes the prompt as a single argv element', async () => {
    const h = setup();
    const [change] = h.add(pendingChange({ note: '$(touch /tmp/pwned)' }));
    await h.runner.start({
      changeIds: [change!.id],
      agentId: 'opencode',
      projectRoot: h.root,
    });
    const call = h.calls[0]!;
    expect(call.command).toBe('/opt/bin/opencode');
    expect(call.args).toHaveLength(2);
    expect(call.args[0]).toBe('run');
    expect(call.args[1]).toContain('$(touch /tmp/pwned)');
    call.child.exit(0);
  });
});

describe('createRunnerService renew/cancel/dispose', () => {
  it('renews claims periodically and stops on finish', async () => {
    const h = setup();
    const [change] = h.add(pendingChange());
    await h.runner.start({ changeIds: [change!.id] });
    expect(h.intervals).toHaveLength(1);
    expect(h.intervals[0]!.ms).toBe(5_000);
    h.intervals[0]!.callback();
    h.calls[0]!.child.exit(0);
    await waitFor(() => h.runner.activeRunId() === null);
    expect(h.intervals).toHaveLength(0);
  });

  it('cancels an active run, releases claims and rejects re-cancel', async () => {
    const h = setup({
      onKill: (call, signal) => signal === 'SIGTERM' && call?.child.exit(null, 'SIGTERM'),
    });
    const [change] = h.add(pendingChange());
    await h.runner.start({ changeIds: [change!.id] });
    expect(h.runner.cancel('run-1')).toMatchObject({
      ok: true,
      run: { runId: 'run-1' },
    });
    await waitFor(() => h.events.some((event) => event.type === 'run:cancelled'));
    expect(h.signals.map(([, signal]) => signal)).toEqual(['SIGTERM']);
    expect(statusOf(h.store, change!.id)).toBe('pending');
    expect(h.runner.cancel('run-1')).toMatchObject({
      ok: false,
      status: 409,
      body: { error: 'run-not-active' },
    });
    expect(h.runner.cancel('missing')).toMatchObject({
      ok: false,
      status: 404,
      body: { error: 'run-not-found' },
    });
  });

  it('keeps completed status when claims were force-released externally', async () => {
    const h = setup();
    const [change] = h.add(pendingChange());
    await h.runner.start({ changeIds: [change!.id] });
    // Extension 강제 해제 후 MCP 가 다른 claimToken 으로 재선점한 경우.
    h.store.release([change!.id], { force: true });
    h.store.claim({ ids: [change!.id] });
    h.calls[0]!.child.exit(0);
    await waitFor(() => h.runner.activeRunId() === null);
    expect(h.runner.get('run-1')?.run).toMatchObject({
      status: 'completed',
      errorMessage: 'claims released externally',
    });
  });

  it('terminates the active child on dispose', async () => {
    const h = setup({ onKill: (call) => call?.child.exit(null, 'SIGTERM') });
    const [change] = h.add(pendingChange());
    await h.runner.start({ changeIds: [change!.id] });
    await h.runner.dispose();
    expect(h.signals).toHaveLength(1);
    expect(h.runner.get('run-1')?.run).toMatchObject({
      status: 'cancelled',
      errorMessage: 'daemon shutting down',
    });
    expect(statusOf(h.store, change!.id)).toBe('pending');
  });

  it('rejects a pending start on dispose without spawning or leaking claims', async () => {
    let openGate = (): void => undefined;
    const discoveryGate = new Promise<void>((resolve) => {
      openGate = resolve;
    });
    const h = setup({ discoveryGate });
    const [change] = h.add(pendingChange());
    const starting = h.runner.start({ changeIds: [change!.id] });
    await new Promise((resolve) => setTimeout(resolve, 10));
    const disposing = h.runner.dispose();
    openGate();
    const [result] = await Promise.all([starting, disposing]);
    expect(result).toMatchObject({
      ok: false,
      status: 409,
      body: { error: 'run-not-active' },
    });
    expect(h.calls).toHaveLength(0);
    expect(statusOf(h.store, change!.id)).toBe('pending');
    expect(h.runner.activeRunId()).toBeNull();
    const later = await h.runner.start({ changeIds: [change!.id] });
    expect(later).toMatchObject({
      ok: false,
      status: 409,
      body: { error: 'run-not-active' },
    });
    expect(h.calls).toHaveLength(0);
  });
});

describe('createRunnerService refreshSecrets (INT-20261224-123630 B-6)', () => {
  it('refreshes secrets before spawn so keys registered after boot are masked', async () => {
    const lateKey = 'fake-late-registered-key';
    const known: string[] = [TOKEN];
    const h = setup({
      secrets: () => known,
      refreshSecrets: async () => {
        known.push(lateKey);
      },
    });
    const [change] = h.add(pendingChange());
    await h.runner.start({ changeIds: [change!.id] });
    h.calls[0]!.child.stdout(`leaked ${lateKey}\n`);
    h.calls[0]!.child.exit(0);
    await waitFor(() => h.runner.activeRunId() === null);
    const logs = JSON.stringify(h.runner.get('run-1')?.logs);
    expect(logs).toContain('leaked [REDACTED]');
    expect(logs).not.toContain(lateKey);
  });

  it('keeps a user-set env var equal to a registered LLM key but masks it in output', async () => {
    const llmKey = 'fake-anthropic-key-0001';
    const h = setup({ secrets: () => [TOKEN, llmKey], env: { ANTHROPIC_API_KEY: llmKey } });
    const [change] = h.add(pendingChange());
    await h.runner.start({ changeIds: [change!.id] });
    const env = h.calls[0]!.options.env;
    expect(env?.ANTHROPIC_API_KEY).toBe(llmKey);
    expect(env).not.toHaveProperty('LEAK');
    h.calls[0]!.child.stdout(`using ${llmKey}\n`);
    h.calls[0]!.child.exit(0);
    await waitFor(() => h.runner.activeRunId() === null);
    const logs = JSON.stringify(h.runner.get('run-1')?.logs);
    expect(logs).toContain('using [REDACTED]');
    expect(logs).not.toContain(llmKey);
  });

  it('does not spawn when disposed while refreshing secrets', async () => {
    let openGate = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      openGate = resolve;
    });
    let refreshing = false;
    const h = setup({
      refreshSecrets: () => {
        refreshing = true;
        return gate;
      },
    });
    const [change] = h.add(pendingChange());
    const starting = h.runner.start({ changeIds: [change!.id] });
    await waitFor(() => refreshing);
    const disposing = h.runner.dispose();
    openGate();
    const [result] = await Promise.all([starting, disposing]);
    expect(result).toMatchObject({ ok: false, status: 409, body: { error: 'run-not-active' } });
    expect(h.calls).toHaveLength(0);
    expect(statusOf(h.store, change!.id)).toBe('pending');
  });
});

describe('sanitizeEnv', () => {
  it('drops CSSPICKER_* keys and values containing secrets', () => {
    expect(
      sanitizeEnv({ A: '1', csspicker_x: '2', B: `t${TOKEN}`, C: undefined }, [TOKEN]),
    ).toEqual({ A: '1' });
  });
});
