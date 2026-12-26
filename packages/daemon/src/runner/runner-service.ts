import type { ChildProcess, SpawnOptions } from 'node:child_process';
import {
  RUN_KILL_GRACE_MS,
  redactSecrets,
  type InvalidRequestError,
  type PendingChange,
  type PostRunRequest,
  type RunError,
  type RunLogEntry,
  type RunSummary,
  type WsServerEvent,
} from '@csspicker/shared';
import type { ChangeStore } from '../change-store.js';
import type { FsDeps } from '../fs-deps.js';
import type { Logger } from '../logger.js';
import type { RuntimeEnv } from '../path/wsl-path-bridge.js';
import { isFallbackEligibleCwd } from '../root/cwd-root-guard.js';
import { resolveExistingDirectory } from '../root/manual-bindings.js';
import type { ProjectRootResolver } from '../root/project-root-resolver.js';
import { AGENT_ADAPTERS, isPromptTooLong } from './adapters.js';
import { selectActiveAgent, type AgentConfigStore } from './agent-config-store.js';
import type { AgentDiscovery, ResolvedAgent } from './discovery.js';
import { createRunLogStream, type RunLogStream } from './log-stream.js';
import { terminateProcess, type KillTreeFn } from './process-control.js';
import { buildAgentPrompt } from './prompt-builder.js';

// INT-20261215-140846 FR-03·FR-05~FR-07 · NFR-01·NFR-02 — Headless CLI 실행기.
// 보안 불변: shell: false 고정 인자 배열, 탐지된 절대경로만 실행, cwd 는 realpath 검증 projectRoot,
// 동시 활성 실행 1개(동기 구간 선점), 타임아웃·취소 시 SIGTERM → 유예 → SIGKILL, env·로그 토큰 제거.

export type SpawnFn = (
  command: string,
  args: readonly string[],
  options: SpawnOptions,
) => ChildProcess;

export type RunnerTimers = {
  readonly setTimeout: (callback: () => void, ms: number) => unknown;
  readonly clearTimeout: (handle: unknown) => void;
  readonly setInterval: (callback: () => void, ms: number) => unknown;
  readonly clearInterval: (handle: unknown) => void;
};

export type RunnerServiceDeps = {
  readonly store: Pick<ChangeStore, 'getByIds' | 'claim' | 'release' | 'markApplied' | 'renew'>;
  readonly discovery: AgentDiscovery;
  readonly config: AgentConfigStore;
  readonly rootResolver: Pick<ProjectRootResolver, 'resolve'>;
  readonly fs: Pick<FsDeps, 'exists' | 'stat' | 'realpath'>;
  readonly homeDir: string;
  readonly runtime: RuntimeEnv;
  readonly platform: NodeJS.Platform;
  readonly emit: (event: WsServerEvent) => void;
  readonly spawn: SpawnFn;
  readonly killTree: KillTreeFn;
  readonly env: Readonly<Record<string, string | undefined>>;
  /** 출력 마스킹 대상 비밀(페어링 토큰·등록된 LLM API 키). */
  readonly secrets: () => readonly string[];
  /** env 제거 대상 비밀(페어링 토큰). 사용자가 직접 설정한 LLM 키 변수는 에이전트 인증에 필요해 제거하지 않는다. */
  readonly envSecrets: () => readonly string[];
  /** 실행 시작 전에 `secrets` 를 최신으로 만든다(데몬 기동 뒤 CLI 로 등록한 키 반영). */
  readonly refreshSecrets?: () => Promise<void>;
  readonly now: () => number;
  readonly randomUUID: () => string;
  readonly runTimeoutMs: number;
  readonly claimTimeoutMs: number;
  readonly logger: Logger;
  readonly timers?: RunnerTimers;
  readonly killGraceMs?: number;
  /** 로그 스트림 옵션 재정의(테스트). */
  readonly logFlushMs?: number;
};

export type StartRunResult =
  | { readonly ok: true; readonly run: RunSummary }
  | {
      readonly ok: false;
      readonly status: 400 | 404 | 409;
      readonly body: RunError | InvalidRequestError;
    };

export type CancelRunResult =
  | { readonly ok: true; readonly run: RunSummary }
  | { readonly ok: false; readonly status: 404 | 409; readonly body: RunError };

export type RunnerService = {
  start(request: PostRunRequest): Promise<StartRunResult>;
  get(runId: string): { readonly run: RunSummary; readonly logs: readonly RunLogEntry[] } | null;
  cancel(runId: string): CancelRunResult;
  activeRunId(): string | null;
  /** 데몬 종료 — 활성 자식 프로세스를 동일 절차로 정리하고 종료 이벤트 발행까지 기다린다. */
  dispose(): Promise<void>;
};

const MAX_RUN_HISTORY = 20;
const MIN_RENEW_INTERVAL_MS = 1_000;
/** exit 후 stdio close 가 오지 않을 때(손자 프로세스가 파이프 보유) 강제 마감 대기. */
const CLOSE_FALLBACK_MS = 1_000;

const defaultTimers: RunnerTimers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  setInterval: (callback, ms) => setInterval(callback, ms),
  clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
};

type StopReason = 'cancelled' | 'timeout' | 'shutdown';

type Outcome =
  | {
      readonly kind: 'exit';
      readonly code: number | null;
      readonly signal: string | null;
    }
  | { readonly kind: 'error'; readonly message: string };

type ActiveRun = {
  summary: RunSummary;
  readonly claimToken: string;
  readonly log: RunLogStream;
  child: ChildProcess | null;
  stopReason: StopReason | null;
  outcome: Outcome | null;
  finished: boolean;
  terminating: Promise<void> | null;
  readonly exited: Promise<void>;
  readonly markExited: () => void;
  readonly done: Promise<void>;
  readonly markDone: () => void;
  timeoutHandle: unknown;
  renewHandle: unknown;
  closeFallbackHandle: unknown;
};

type FinishedRun = {
  readonly summary: RunSummary;
  readonly logs: readonly RunLogEntry[];
};

const runError = (
  error: RunError['error'],
  message: string,
  extra: Partial<RunError> = {},
): RunError => ({
  error,
  message,
  ...extra,
});

/** CSSPICKER_* 와 비밀 값을 담은 환경변수를 제거한다. */
export const sanitizeEnv = (
  env: Readonly<Record<string, string | undefined>>,
  secrets: readonly string[],
): Record<string, string> => {
  const result: Record<string, string> = {};
  const active = secrets.filter((secret) => secret.length > 0);
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined || /^CSSPICKER_/i.test(key)) {
      continue;
    }
    if (active.some((secret) => value.includes(secret))) {
      continue;
    }
    result[key] = value;
  }
  return result;
};

const deferred = (): { promise: Promise<void>; resolve: () => void } => {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((resolver) => {
    resolve = resolver;
  });
  return { promise, resolve };
};

export const createRunnerService = (deps: RunnerServiceDeps): RunnerService => {
  const timers = deps.timers ?? defaultTimers;
  const killGraceMs = deps.killGraceMs ?? RUN_KILL_GRACE_MS;
  const history = new Map<string, FinishedRun>();
  let active: ActiveRun | null = null;
  let pendingStart = false;
  let pendingStartPromise: Promise<StartRunResult> | null = null;
  // 종료 중 플래그 — dispose 이후 start 와 진행 중 start 의 await 재개 시 claim·spawn 을 차단한다.
  let disposed = false;

  const iso = (): string => new Date(deps.now()).toISOString();
  const redact = (text: string): string => redactSecrets(text, deps.secrets());

  const remember = (run: FinishedRun): void => {
    history.set(run.summary.runId, run);
    while (history.size > MAX_RUN_HISTORY) {
      const oldest = history.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      history.delete(oldest);
    }
  };

  const resolveRunRoot = async (
    changes: readonly PendingChange[],
    requested: string | undefined,
  ): Promise<string | null> => {
    const roots = new Set<string>();
    for (const change of changes) {
      const candidate =
        change.verification?.projectRoot ??
        (await deps.rootResolver.resolve({ origin: change.origin })).projectRoot;
      if (candidate === undefined) {
        return null;
      }
      const real = await resolveExistingDirectory(deps.fs, candidate);
      if (real === null) {
        return null;
      }
      roots.add(real);
    }
    if (roots.size !== 1) {
      return null;
    }
    const [root] = [...roots];
    if (root === undefined) {
      return null;
    }
    // 홈·파일시스템 루트·홈 조상 차단(데몬 작업 디렉터리 폴백 금지 — NFR-02).
    if (
      !(await isFallbackEligibleCwd(root, {
        fs: deps.fs,
        homeDir: deps.homeDir,
        runtime: deps.runtime,
      }))
    ) {
      return null;
    }
    if (requested !== undefined) {
      const requestedReal = await resolveExistingDirectory(deps.fs, requested);
      if (requestedReal !== root) {
        return null;
      }
    }
    return root;
  };

  const selectAgent = async (
    requested: PostRunRequest['agentId'],
  ): Promise<ResolvedAgent | null> => {
    const agents = await deps.discovery.list();
    const id = requested ?? selectActiveAgent(deps.config.get(), agents);
    if (id === null) {
      return null;
    }
    const agent = agents.find((candidate) => candidate.id === id);
    return agent !== undefined && agent.available && agent.spawnTarget !== null ? agent : null;
  };

  const clearRunTimers = (run: ActiveRun): void => {
    if (run.timeoutHandle !== null) {
      timers.clearTimeout(run.timeoutHandle);
      run.timeoutHandle = null;
    }
    if (run.renewHandle !== null) {
      timers.clearInterval(run.renewHandle);
      run.renewHandle = null;
    }
    if (run.closeFallbackHandle !== null) {
      timers.clearTimeout(run.closeFallbackHandle);
      run.closeFallbackHandle = null;
    }
  };

  const finalize = (run: ActiveRun): void => {
    if (run.finished) {
      return;
    }
    run.finished = true;
    clearRunTimers(run);
    run.log.flush(true);
    run.log.dispose();
    const ids = run.summary.changeIds;
    const outcome = run.outcome;
    let status: RunSummary['status'];
    let errorMessage: string | null = null;
    let exitCode: number | null = null;
    if (outcome?.kind === 'exit') {
      exitCode = outcome.code;
    }
    if (run.stopReason === 'cancelled' || run.stopReason === 'shutdown') {
      status = 'cancelled';
      errorMessage = run.stopReason === 'shutdown' ? 'daemon shutting down' : null;
    } else if (run.stopReason === 'timeout') {
      status = 'failed';
      errorMessage = 'Execution timed out';
    } else if (outcome?.kind === 'error') {
      status = 'failed';
      errorMessage = redact(outcome.message);
    } else if (outcome?.kind === 'exit' && outcome.code === 0) {
      status = 'completed';
    } else {
      status = 'failed';
      errorMessage =
        outcome?.kind === 'exit' && outcome.code !== null
          ? `agent exited with code ${outcome.code}`
          : `agent terminated${outcome?.kind === 'exit' && outcome.signal !== null ? ` by ${outcome.signal}` : ''}`;
    }
    if (status === 'completed') {
      const applied = deps.store.markApplied(ids, [], {
        claimToken: run.claimToken,
      });
      if ('rejected' in applied) {
        errorMessage = 'claims released externally';
      }
    } else {
      const released = deps.store.release(ids, { claimToken: run.claimToken });
      if ('rejected' in released) {
        deps.logger.warn('run claims were already released', {
          runId: run.summary.runId,
        });
      }
    }
    run.summary = {
      ...run.summary,
      status,
      finishedAt: iso(),
      exitCode,
      errorMessage,
    };
    remember({ summary: run.summary, logs: [...run.log.entries()] });
    if (active === run) {
      active = null;
    }
    const type =
      status === 'completed'
        ? 'run:completed'
        : status === 'cancelled'
          ? 'run:cancelled'
          : 'run:failed';
    deps.emit({ type, payload: { run: run.summary } });
    run.markDone();
  };

  const stop = (run: ActiveRun, reason: StopReason): Promise<void> => {
    run.stopReason ??= reason;
    if (run.terminating === null) {
      const child = run.child;
      run.terminating = (async () => {
        if (child !== null && child.pid !== undefined && run.outcome === null) {
          await terminateProcess({ pid: child.pid, exited: run.exited }, deps.killTree, {
            graceMs: killGraceMs,
            timers,
          });
        }
        // 종료 신호 후에도 close 가 오지 않으면 강제 마감한다.
        finalize(run);
      })().catch((error: unknown) => {
        deps.logger.warn('failed to terminate agent process', { error });
        finalize(run);
      });
    }
    return run.terminating;
  };

  const launch = (run: ActiveRun, agent: ResolvedAgent, prompt: string, cwd: string): void => {
    const adapter = AGENT_ADAPTERS[agent.id];
    const target = agent.spawnTarget;
    if (target === null) {
      run.outcome = { kind: 'error', message: 'agent is not executable' };
      finalize(run);
      return;
    }
    const args = [...target.prefixArgs, ...adapter.buildArgs(prompt)];
    let child: ChildProcess;
    try {
      child = deps.spawn(target.command, args, {
        cwd,
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: sanitizeEnv(deps.env, deps.envSecrets()),
        detached: deps.platform !== 'win32',
      });
    } catch (error) {
      run.outcome = {
        kind: 'error',
        message: error instanceof Error ? error.message : 'failed to start agent',
      };
      finalize(run);
      return;
    }
    run.child = child;
    child.stdout?.on('data', (chunk: Buffer | string) => run.log.write('stdout', chunk));
    child.stderr?.on('data', (chunk: Buffer | string) => run.log.write('stderr', chunk));
    child.once('error', (error: Error) => {
      run.outcome ??= { kind: 'error', message: error.message };
      run.markExited();
      if (run.terminating === null) {
        finalize(run);
      }
    });
    child.once('exit', (code: number | null, signal: NodeJS.Signals | null) => {
      run.outcome ??= { kind: 'exit', code, signal };
      run.markExited();
      if (run.terminating === null && !run.finished) {
        run.closeFallbackHandle = timers.setTimeout(() => {
          run.closeFallbackHandle = null;
          finalize(run);
        }, CLOSE_FALLBACK_MS);
      }
    });
    child.once('close', (code: number | null, signal: NodeJS.Signals | null) => {
      run.outcome ??= { kind: 'exit', code, signal };
      run.markExited();
      if (run.terminating === null) {
        finalize(run);
      }
    });
    const stdin = child.stdin;
    if (stdin !== null) {
      stdin.on('error', () => undefined); // EPIPE 흡수(자식이 stdin 을 읽기 전에 종료)
      if (adapter.transport === 'stdin') {
        stdin.end(prompt);
      } else {
        stdin.end();
      }
    }
    run.timeoutHandle = timers.setTimeout(() => {
      run.timeoutHandle = null;
      void stop(run, 'timeout');
    }, deps.runTimeoutMs);
    run.renewHandle = timers.setInterval(
      () => {
        deps.store.renew(run.summary.changeIds, run.claimToken);
      },
      Math.max(MIN_RENEW_INTERVAL_MS, Math.floor(deps.claimTimeoutMs / 2)),
    );
  };

  // 종료 중 거부 — RUN_ERROR_CODES 계약을 바꾸지 않고 '실행을 시작할 수 없음' 의미의 기존 코드를 재사용한다.
  const shuttingDown = (): StartRunResult => ({
    ok: false,
    status: 409,
    body: runError('run-not-active', 'runner is shutting down'),
  });

  const startLocked = async (request: PostRunRequest): Promise<StartRunResult> => {
    const ids = [...new Set(request.changeIds)];
    const lookup = deps.store.getByIds(ids);
    if (lookup.notFoundIds.length > 0) {
      return {
        ok: false,
        status: 404,
        body: runError('changes-not-found', 'some changes do not exist', {
          changeIds: lookup.notFoundIds,
        }),
      };
    }
    const notPending = lookup.changes
      .filter((change) => change.status !== 'pending')
      .map((change) => change.id);
    if (notPending.length > 0) {
      return {
        ok: false,
        status: 409,
        body: runError('changes-already-claimed', 'some changes are not pending', {
          changeIds: notPending,
        }),
      };
    }
    const projectRoot = await resolveRunRoot(lookup.changes, request.projectRoot);
    if (disposed) {
      return shuttingDown();
    }
    if (projectRoot === null) {
      return {
        ok: false,
        status: 400,
        body: runError(
          'project-root-unresolved',
          'could not resolve a single verified project root',
        ),
      };
    }
    const agent = await selectAgent(request.agentId);
    await deps.refreshSecrets?.();
    // claim → spawn 은 이 지점 이후 동기 구간이므로 마지막 await 직후 확인으로 충분하다.
    if (disposed) {
      return shuttingDown();
    }
    if (agent === null) {
      return {
        ok: false,
        status: 400,
        body: runError('no-available-agent', 'no available headless agent CLI'),
      };
    }
    const prompt = buildAgentPrompt({ projectRoot, changes: lookup.changes });
    if (isPromptTooLong(AGENT_ADAPTERS[agent.id], prompt)) {
      return {
        ok: false,
        status: 400,
        body: {
          error: 'invalid-request',
          issues: [
            {
              code: 'too_big',
              message: 'prompt too long for adapter; select fewer changes',
            },
          ],
        },
      };
    }
    // 대기 중 MCP 가 선점했을 수 있으므로 claim 결과 개수로 원자성을 재확인한다(부분 선점 즉시 해제).
    const claimed = deps.store.claim({ ids });
    if (claimed.claimToken === undefined || claimed.claimed.length !== ids.length) {
      if (claimed.claimToken !== undefined) {
        deps.store.release(
          claimed.claimed.map((change) => change.id),
          { claimToken: claimed.claimToken },
        );
      }
      const claimedIds = new Set(claimed.claimed.map((change) => change.id));
      return {
        ok: false,
        status: 409,
        body: runError('changes-already-claimed', 'some changes were claimed concurrently', {
          changeIds: ids.filter((id) => !claimedIds.has(id)),
        }),
      };
    }
    const runId = deps.randomUUID();
    const exitedSignal = deferred();
    const doneSignal = deferred();
    const run: ActiveRun = {
      summary: {
        runId,
        agentId: agent.id,
        status: 'running',
        projectRoot,
        changeIds: ids,
        startedAt: iso(),
        finishedAt: null,
        exitCode: null,
        errorMessage: null,
      },
      claimToken: claimed.claimToken,
      log: createRunLogStream({
        secrets: deps.secrets,
        now: deps.now,
        timers,
        ...(deps.logFlushMs === undefined ? {} : { flushMs: deps.logFlushMs }),
        sink: (entry) => deps.emit({ type: 'run:log', payload: { runId, entry } }),
      }),
      child: null,
      stopReason: null,
      outcome: null,
      finished: false,
      terminating: null,
      exited: exitedSignal.promise,
      markExited: exitedSignal.resolve,
      done: doneSignal.promise,
      markDone: doneSignal.resolve,
      timeoutHandle: null,
      renewHandle: null,
      closeFallbackHandle: null,
    };
    active = run;
    const started = run.summary;
    deps.emit({ type: 'run:started', payload: { run: started } });
    launch(run, agent, prompt, projectRoot);
    return { ok: true, run: started };
  };

  return {
    async start(request) {
      if (disposed) {
        return shuttingDown();
      }
      // 락: 동기 구간 첫 줄에서 선점해 await 사이 경합을 차단한다.
      if (active !== null || pendingStart) {
        return {
          ok: false,
          status: 409,
          body: runError('run-already-active', 'another run is active', {
            ...(active === null ? {} : { activeRunId: active.summary.runId }),
          }),
        };
      }
      pendingStart = true;
      const pending = startLocked(request);
      pendingStartPromise = pending;
      try {
        return await pending;
      } finally {
        pendingStart = false;
        pendingStartPromise = null;
      }
    },
    get(runId) {
      if (active !== null && active.summary.runId === runId) {
        return { run: active.summary, logs: [...active.log.entries()] };
      }
      const finished = history.get(runId);
      return finished === undefined ? null : { run: finished.summary, logs: finished.logs };
    },
    cancel(runId) {
      const run = active;
      if (run !== null && run.summary.runId === runId && !run.finished) {
        const snapshot = run.summary;
        void stop(run, 'cancelled');
        return { ok: true, run: snapshot };
      }
      if (history.has(runId)) {
        return {
          ok: false,
          status: 409,
          body: runError('run-not-active', 'run is not active'),
        };
      }
      return {
        ok: false,
        status: 404,
        body: runError('run-not-found', 'run not found'),
      };
    },
    activeRunId: () => active?.summary.runId ?? null,
    async dispose() {
      disposed = true;
      // 진행 중 start 가 끝날 때까지 기다린 뒤(종료 중이면 claim·spawn 전에 거부됨) 활성 run 을 정리한다.
      if (pendingStartPromise !== null) {
        await pendingStartPromise.catch(() => undefined);
      }
      const run = active;
      if (run === null) {
        return;
      }
      await stop(run, 'shutdown');
      await run.done;
    },
  };
};
