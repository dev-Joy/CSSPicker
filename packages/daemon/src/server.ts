import { spawn as nodeSpawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { isAbsolute } from 'node:path';
import {
  AGENT_PROBE_TIMEOUT_MS,
  CLAIM_TIMEOUT_MS_DEFAULT,
  DAEMON_HOST,
  DEFAULT_PORT,
  DEFAULT_RUN_TIMEOUT_MS,
  PORT_RANGE_END,
  TERMINAL_RETENTION_MS,
  TOKEN_HEADER,
  type WsServerEvent,
} from '@csspicker/shared';
import { createCodeAnchorVerifier, maskCode } from './anchor/code-anchor-verifier.js';
import { createBootstrapTokenStore } from './bootstrap-tokens.js';
import { createAnchorResultCache } from './cache/anchor-result-cache.js';
import { createFileContentCache } from './cache/file-content-cache.js';
import { createChangeStore } from './change-store.js';
import {
  applyOwnerOnlyAcl,
  applyOwnerOnlyDirAcl,
  type AclDeps,
  type AclResult,
} from './file-permissions.js';
import { nodeFsDeps, type FsDeps } from './fs-deps.js';
import { createInFlightLimiter } from './http/in-flight-limiter.js';
import { HttpError, sendJson } from './http/json.js';
import { createRouter, type RouteContext } from './http/router.js';
import { createWorkspaceIsolationFilter } from './isolation/workspace-isolation-filter.js';
import { createLogger, type Logger } from './logger.js';
import { detectRuntimeEnv, type RuntimeEnv } from './path/wsl-path-bridge.js';
import { createChangePipeline } from './pipeline/change-pipeline.js';
import { listenInRange } from './port-allocator.js';
import { createPreviewStore } from './preview-store.js';
import { createAuthBootstrapRoutes } from './routes/auth-bootstrap.js';
import { createChangesRoutes } from './routes/changes.js';
import { createHealthRoutes } from './routes/health.js';
import { createPairRoutes } from './routes/pair.js';
import {
  createInspectorBundleLoader,
  createStaticInspectorRoutes,
  defaultInspectorBundlePath,
} from './routes/static-inspector.js';
import { createPreviewsRoutes } from './routes/previews.js';
import { createManualBindingStore } from './root/manual-bindings.js';
import { createCwdQuery, createNodeExecFile, type CwdQuery } from './root/os-adapters/index.js';
import type { ExecFileFn } from './root/os-adapters/types.js';
import { createProjectRootRevalidator } from './root/project-root-revalidator.js';
import { createProjectRootResolver } from './root/project-root-resolver.js';
import { createProjectRootsRoutes } from './routes/project-roots.js';
import { createAgentsRoutes } from './routes/agents.js';
import { createRunsRoutes } from './routes/runs.js';
import { createStylePreviewsRoutes } from './routes/style-previews.js';
import { createAgentConfigStore } from './runner/agent-config-store.js';
import { createAgentDiscovery } from './runner/discovery.js';
import { createKillTree, type KillTreeFn } from './runner/process-control.js';
import { createRunnerService, type SpawnFn } from './runner/runner-service.js';
import { createScreenshotRoutes, createScreenshotStore } from './routes/screenshots.js';
import {
  ensureRuntimeDir,
  isPidAlive as defaultIsPidAlive,
  readRuntimeFile,
  removeRuntimeFile,
  runtimeFilePath,
  writeRuntimeFile,
} from './runtime-file.js';
import {
  FORBIDDEN_BODY,
  authorizeRequest,
  checkHostOnly,
  headerValue,
  isLoopbackWebOrigin,
  type AuthClient,
  type AuthOptions,
} from './security.js';
import { createNextLocalSourceMapResolver } from './sourcemap/next-eval-sourcemap-resolver.js';
import { createSourceMapResolver, type FetchFn } from './sourcemap/sourcemap-resolver.js';
import { createLlmConfigStore } from './style-preview/llm-config-store.js';
import { createStylePreviewService, type LlmFetchFn } from './style-preview/service.js';
import { createUnparsedLogStore } from './style-preview/unparsed-log-store.js';
import { createPairCodeStore } from './pair-code.js';
import { loadOrCreatePairingToken, pairingTokenFilePath, readPairingToken } from './token.js';
import { attachWsHub, type WsHub } from './ws-hub.js';

// spec §6.4.3~§6.4.5 · FR-08 · FR-09 — 데몬 기동·종료
export type DaemonDeps = {
  readonly fs: FsDeps;
  readonly now: () => number;
  readonly randomUUID: () => string;
  readonly isPidAlive: (pid: number) => boolean;
  /** 기존 runtime.json 의 데몬이 /health 200 을 응답하는지. */
  readonly probeHealth: (port: number, token: string) => Promise<boolean>;
  readonly sweepIntervalMs: number;
  readonly pid: number;
  /** 데몬 런타임(darwin/win32/linux/wsl) — 경로 변환·OS 어댑터 선택. */
  readonly runtime: RuntimeEnv;
  /** WSL distro 이름(WSL_DISTRO_NAME). 미식별이면 undefined(§6.6.3 추측 금지). */
  readonly wslDistro: string | undefined;
  /** 포트 리스닝 프로세스 cwd 조회(§6.6.1-2). 기본은 런타임별 execFile 어댑터. */
  readonly cwdQuery: CwdQuery;
  /** Source Map 번들·맵 조회용 fetch(루프백만). */
  readonly sourceMapFetch: FetchFn;
  /** INT-20261224-123630 — 활성 LLM 회사 호출용 fetch(데몬의 유일한 외부 호출). */
  readonly llmFetch: LlmFetchFn;
  /** INT-20261215-140846 — Headless CLI 실행(shell: false 고정). 테스트는 모의 spawn 주입. */
  readonly agentSpawn: SpawnFn;
  /** CLI `--version` 프로브(shell: false · 5초). */
  readonly agentExecFile: ExecFileFn;
  /** 자식 프로세스 env 원본·PATH 탐지 기준(CSSPICKER_*·토큰 포함 키는 실행 시 제거). */
  readonly agentEnv: Readonly<Record<string, string | undefined>>;
  readonly platform: NodeJS.Platform;
  readonly nodeExecPath: string;
  /** 프로세스 트리 종료(POSIX 프로세스 그룹 · win32 taskkill /T). */
  readonly killTree: KillTreeFn;
  /** INT-20261217-193006 — 기동 시 소유자 전용 ACL 주입(테스트용). 기본은 실제 platform·icacls. */
  readonly acl?: AclDeps;
};

export type StartDaemonOptions = {
  readonly homeDir: string;
  readonly startPort?: number;
  readonly portRangeEnd?: number;
  readonly claimTimeoutMs?: number;
  /** INT-20261215-140846 — CSSPICKER_RUN_TIMEOUT_MS(기본 120000). */
  readonly runTimeoutMs?: number;
  readonly extensionIds?: readonly string[] | null;
  /** INT-20261215-140847 — inspector.iife.js 번들 경로(미지정 시 모노레포 기본 경로). */
  readonly inspectorBundlePath?: string;
  /** INT-20261224-123630 — CSSPICKER_LLM_BASE_URL(루프백 http, 검증은 resolveDaemonConfig). */
  readonly llmBaseUrl?: string | null;
  /** `--rotate-token` — 기동 시 영속 토큰을 새로 발급한다. */
  readonly rotateToken?: boolean;
  readonly logger?: Logger;
  readonly deps?: Partial<DaemonDeps>;
};

export type DaemonHandle = {
  readonly port: number;
  /** 테스트·TTY 페어링 안내 전용. 로그·stdout(비TTY)에 기록 금지. */
  readonly token: string;
  /** TTY 배너·`csspicker-daemon pair` 가 사용하는 1회용 코드를 발급한다. */
  readonly issuePairCode: () => { readonly code: string; readonly expiresAt: string };
  readonly close: () => Promise<void>;
};

export class DaemonAlreadyRunningError extends Error {
  override name = 'DaemonAlreadyRunningError';
  readonly pid: number;
  readonly port: number;

  constructor(pid: number, port: number) {
    super(`csspicker daemon is already running (pid ${pid}, port ${port})`);
    this.pid = pid;
    this.port = port;
  }
}

const HEALTH_PROBE_TIMEOUT_MS = 1_000;
const MAX_SWEEP_INTERVAL_MS = 10_000;

export const readDaemonVersion = (): string => {
  const raw: unknown = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  const version = (raw as { version?: unknown }).version;
  return typeof version === 'string' ? version : '0.0.0';
};

const defaultProbeHealth = async (port: number, token: string): Promise<boolean> => {
  try {
    const response = await fetch(`http://${DAEMON_HOST}:${port}/health`, {
      headers: { [TOKEN_HEADER]: token },
      signal: AbortSignal.timeout(HEALTH_PROBE_TIMEOUT_MS),
    });
    await response.body?.cancel();
    return response.status === 200;
  } catch {
    return false;
  }
};

const resolveDeps = (claimTimeoutMs: number, overrides: Partial<DaemonDeps> = {}): DaemonDeps => {
  const fs = overrides.fs ?? nodeFsDeps;
  const runtime = overrides.runtime ?? detectRuntimeEnv({ platform: process.platform, fs });
  const distro = process.env.WSL_DISTRO_NAME;
  const platform = overrides.platform ?? process.platform;
  const agentExecFile = overrides.agentExecFile ?? createNodeExecFile(AGENT_PROBE_TIMEOUT_MS);
  return {
    fs,
    now: Date.now,
    randomUUID,
    isPidAlive: (pid) => defaultIsPidAlive(pid),
    probeHealth: defaultProbeHealth,
    sweepIntervalMs: Math.max(1, Math.min(MAX_SWEEP_INTERVAL_MS, claimTimeoutMs)),
    pid: process.pid,
    runtime,
    wslDistro: runtime === 'wsl' && distro !== undefined && distro !== '' ? distro : undefined,
    cwdQuery: overrides.cwdQuery ?? createCwdQuery({ runtime, execFile: createNodeExecFile(), fs }),
    sourceMapFetch: (input, init) => fetch(input, init),
    llmFetch: (input, init) => fetch(input, init),
    agentSpawn: (command, args, spawnOptions) => nodeSpawn(command, [...args], spawnOptions),
    agentExecFile,
    agentEnv: process.env,
    platform,
    nodeExecPath: process.execPath,
    killTree: createKillTree({
      platform,
      execFile: agentExecFile,
      kill: (pid, signal) => {
        process.kill(pid, signal);
      },
    }),
    ...overrides,
  };
};

const warnIfAclFailed = (logger: Logger, acl: AclResult): void => {
  if (!acl.ok) {
    logger.warn('could not restrict file permissions; run the icacls command manually', {
      command: acl.command,
    });
  }
};

const closeServer = (server: ReturnType<typeof createServer>): Promise<void> =>
  new Promise((resolve) => {
    server.closeAllConnections();
    server.close(() => resolve());
  });

export const startDaemon = async (options: StartDaemonOptions): Promise<DaemonHandle> => {
  if (!isAbsolute(options.homeDir)) {
    throw new Error('homeDir must be an absolute path');
  }
  const homeDir = options.homeDir;
  const claimTimeoutMs = options.claimTimeoutMs ?? CLAIM_TIMEOUT_MS_DEFAULT;
  const startPort = options.startPort ?? DEFAULT_PORT;
  const portRangeEnd =
    options.portRangeEnd ?? (options.startPort === undefined ? PORT_RANGE_END : startPort);
  const extensionIds = options.extensionIds ?? null;
  const inspectorBundlePath = options.inspectorBundlePath ?? defaultInspectorBundlePath();
  const inspectorLoader = createInspectorBundleLoader({ filePath: inspectorBundlePath });
  const logger = options.logger ?? createLogger();
  const deps = resolveDeps(claimTimeoutMs, options.deps);

  // E-20 · E-21: 살아 있는 기존 데몬이면 거부, stale 이면 덮어쓴다.
  // 중복 확인은 토큰 파일을 읽기만 하며, 파일이 없으면 프로브를 생략하고 기동을 계속한다.
  const existing = await readRuntimeFile(homeDir, deps.fs);
  if (existing !== null && deps.isPidAlive(existing.pid)) {
    const existingToken = readPairingToken(homeDir, deps.fs);
    if (existingToken !== null && (await deps.probeHealth(existing.port, existingToken))) {
      throw new DaemonAlreadyRunningError(existing.pid, existing.port);
    }
  }

  // INT-20261217-193006 FR-5 · Q-5(A) — listen 이전에 ~/.csspicker 와 pairing-token 을 소유자 전용 ACL 로 닫는다(실패 시 경고 후 계속, Q-2(A)).
  const runtimeDir = await ensureRuntimeDir(homeDir, deps.fs);
  warnIfAclFailed(logger, await applyOwnerOnlyDirAcl(runtimeDir, deps.acl));

  const token = await loadOrCreatePairingToken(homeDir, {
    fs: deps.fs,
    rotate: options.rotateToken === true,
  });
  logger.addSecret(token);
  warnIfAclFailed(logger, await applyOwnerOnlyAcl(pairingTokenFilePath(homeDir), deps.acl));
  const pairCodes = createPairCodeStore({ now: deps.now });
  const bootstrapTokens = createBootstrapTokenStore({ now: deps.now });

  let hub: WsHub | null = null;
  const emit = (event: WsServerEvent): void => hub?.broadcast(event);
  const store = createChangeStore({
    claimTimeoutMs,
    emit,
    now: deps.now,
    retentionMs: TERMINAL_RETENTION_MS,
  });
  // 요청 경로 공유 캐시 — verifier·pipeline(definitionLocation)·isolation 이 동일 인스턴스를 재사용한다.
  const files = createFileContentCache({ fs: deps.fs, mask: maskCode });
  const anchors = createAnchorResultCache();
  const screenshots = createScreenshotStore({ now: deps.now, randomUUID: deps.randomUUID });
  const previewStore = createPreviewStore({
    now: deps.now,
    randomUUID: deps.randomUUID,
    emit,
  });
  const projectRoots = await createManualBindingStore({
    homeDir,
    fs: deps.fs,
    logger,
    now: deps.now,
  });
  const rootResolver = createProjectRootResolver({
    manual: projectRoots,
    cwdQuery: deps.cwdQuery,
    fs: deps.fs,
    homeDir,
    runtime: deps.runtime,
    ...(deps.wslDistro === undefined ? {} : { wslDistro: deps.wslDistro }),
    now: deps.now,
  });
  const agentDiscovery = createAgentDiscovery({
    fs: deps.fs,
    execFile: deps.agentExecFile,
    env: deps.agentEnv,
    platform: deps.platform,
    nodeExecPath: deps.nodeExecPath,
    homeDir,
  });
  const agentConfig = await createAgentConfigStore({ homeDir, fs: deps.fs, logger, now: deps.now });
  const llmConfig = createLlmConfigStore({ homeDir, fs: deps.fs, logger, now: deps.now });
  // 기동 직후 실행되는 에이전트 출력에서도 키가 가려지도록 등록된 키를 미리 읽는다.
  await llmConfig.readActive();
  const stylePreviews = createStylePreviewService({
    config: llmConfig,
    fetchFn: deps.llmFetch,
    now: deps.now,
    logger,
    baseUrlOverride: options.llmBaseUrl ?? null,
  });
  const unparsedLog = createUnparsedLogStore({ homeDir, fs: deps.fs, logger });
  const runner = createRunnerService({
    store,
    discovery: agentDiscovery,
    config: agentConfig,
    rootResolver,
    fs: deps.fs,
    homeDir,
    runtime: deps.runtime,
    platform: deps.platform,
    emit,
    spawn: deps.agentSpawn,
    killTree: deps.killTree,
    env: deps.agentEnv,
    secrets: () => [token, ...llmConfig.knownSecrets()],
    envSecrets: () => [token],
    refreshSecrets: async () => {
      await llmConfig.readActive();
    },
    now: deps.now,
    randomUUID: deps.randomUUID,
    runTimeoutMs: options.runTimeoutMs ?? DEFAULT_RUN_TIMEOUT_MS,
    claimTimeoutMs,
    logger,
  });
  const anchor = createCodeAnchorVerifier(deps.fs, { files, anchors });
  const pipeline = createChangePipeline({
    now: deps.now,
    randomUUID: deps.randomUUID,
    resolution: {
      sourceMap: createSourceMapResolver({ fetchFn: deps.sourceMapFetch, now: deps.now }),
      rootResolver,
      fs: deps.fs,
      runtime: deps.runtime,
      ...(deps.wslDistro === undefined ? {} : { wslDistro: deps.wslDistro }),
      anchor,
      files,
      anchors,
      nextLocalSourceMap: createNextLocalSourceMapResolver({ fs: deps.fs, now: deps.now }),
    },
  });
  const isolation = createWorkspaceIsolationFilter({
    fs: deps.fs,
    verify: anchor,
    runtime: deps.runtime,
    ...(deps.wslDistro === undefined ? {} : { wslDistro: deps.wslDistro }),
  });
  const rootRevalidator = createProjectRootRevalidator({
    manual: projectRoots,
    store,
    pipeline,
    emit,
    anchors,
    logger,
  });
  const limiter = createInFlightLimiter();

  let port = 0;
  const router = createRouter([
    ...createHealthRoutes({ store, version: readDaemonVersion() }),
    ...createPairRoutes({ getPort: () => port, token, codes: pairCodes, extensionIds }),
    ...createStaticInspectorRoutes({ loader: inspectorLoader }),
    ...createAuthBootstrapRoutes({ tokens: bootstrapTokens }),
    ...createChangesRoutes({ store, pipeline, isolation, limiter }),
    ...createProjectRootsRoutes({
      projectRoots,
      rootResolver,
      store,
      fs: deps.fs,
      homeDir,
      runtime: deps.runtime,
    }),
    ...createScreenshotRoutes({ screenshots }),
    ...createPreviewsRoutes({ previewStore }),
    ...createAgentsRoutes({ discovery: agentDiscovery, config: agentConfig }),
    ...createRunsRoutes({ runner }),
    ...createStylePreviewsRoutes({ service: stylePreviews, unparsedLog }),
  ]);
  const authOptions = (): AuthOptions => ({
    port,
    token,
    extensionIds,
    bootstrapTokens,
  });

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const origin = headerValue(req.headers.origin);
    if (origin !== undefined && isLoopbackWebOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      if (!checkHostOnly(req, port) || origin === undefined || !isLoopbackWebOrigin(origin)) {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      res.writeHead(204, {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'content-type, x-csspicker-token',
        'Access-Control-Max-Age': '600',
        'Cache-Control': 'no-store',
        Vary: 'Origin',
      });
      res.end();
      return;
    }
    const url = new URL(req.url ?? '/', `http://${DAEMON_HOST}:${port}`);
    const match = router.match(req.method ?? 'GET', url.pathname);
    let client: AuthClient | null = null;
    if (
      match.kind === 'matched' &&
      (match.route.auth === 'host-only' || match.route.auth === 'public')
    ) {
      if (!checkHostOnly(req, port)) {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
    } else {
      const auth = authorizeRequest(req, authOptions());
      if (!auth.ok) {
        sendJson(res, auth.status, auth.body);
        return;
      }
      client = auth.client;
    }
    if (match.kind === 'not-found') {
      sendJson(res, 404, { error: 'not-found' });
      return;
    }
    if (match.kind === 'method-not-allowed') {
      sendJson(res, 405, { error: 'method-not-allowed' }, { Allow: match.allowed.join(', ') });
      return;
    }
    const context: RouteContext = { req, res, url, params: match.params, client };
    await match.route.handler(context);
  };

  const server = createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (error instanceof HttpError) {
        sendJson(res, error.status, error.body, { Connection: 'close' });
        return;
      }
      logger.error('request failed', { error });
      sendJson(res, 500, { error: 'internal-error' });
    });
  });
  server.on('clientError', (_error, socket) => {
    socket.destroy();
  });

  port = await listenInRange(server, startPort, portRangeEnd);
  hub = attachWsHub(server, { port, token, extensionIds, bootstrapTokens, logger });

  try {
    await writeRuntimeFile(homeDir, { pid: deps.pid, port, version: readDaemonVersion() }, deps.fs);
  } catch (error) {
    await runner.dispose();
    await hub.close();
    await closeServer(server);
    throw error;
  }

  // D-20: Windows 에서는 두 비밀 파일 모두 소유자 전용 ACL 로 제한한다(실패 시 토큰 미노출 경고 + 수동 명령).
  for (const path of [runtimeFilePath(homeDir), pairingTokenFilePath(homeDir)]) {
    warnIfAclFailed(logger, await applyOwnerOnlyAcl(path, deps.acl));
  }

  const sweepTimer = setInterval(() => {
    store.sweep();
    screenshots.sweep();
    previewStore.sweep();
    bootstrapTokens.sweep();
  }, deps.sweepIntervalMs);
  sweepTimer.unref();

  logger.info('daemon listening', { host: DAEMON_HOST, port });

  let closing: Promise<void> | null = null;
  const close = (): Promise<void> => {
    closing ??= (async () => {
      clearInterval(sweepTimer);
      rootRevalidator.dispose();
      // 활성 실행 정리(종료 이벤트·release 브로드캐스트) 후 소켓을 닫는다.
      await runner.dispose();
      await hub?.close();
      await closeServer(server);
      await removeRuntimeFile(homeDir, deps.pid, deps.fs);
      store.dispose();
      logger.info('daemon stopped', { port });
    })();
    return closing;
  };

  return { port, token, issuePairCode: () => pairCodes.issue(), close };
};
