import { posix, win32 } from 'node:path';
import {
  AGENT_ADAPTER_IDS,
  AGENT_PROBE_TIMEOUT_MS,
  type AgentAdapterId,
  type DetectedAgent,
} from '@csspicker/shared';
import type { FsDeps } from '../fs-deps.js';
import type { ExecFileFn } from '../root/os-adapters/types.js';
import { AGENT_ADAPTERS } from './adapters.js';

// INT-20261215-140846 FR-01 · NFR-05 — PATH(+PATHEXT) 탐지 + `--version` 프로브(shell: false, 개별 5초, 병렬).

/** spawn 대상. Windows npm `.cmd` shim 은 `node <script.js>` 로 해석한다(R-04, shell: false 유지). */
export type SpawnTarget = {
  readonly command: string;
  readonly prefixArgs: readonly string[];
};

export type DiscoveryDeps = {
  readonly fs: Pick<FsDeps, 'stat' | 'readFile' | 'realpath'>;
  readonly execFile: ExecFileFn;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly platform: NodeJS.Platform;
  readonly nodeExecPath: string;
  readonly homeDir: string;
  readonly probeTimeoutMs?: number;
};

/** 내부용 — HTTP 응답에는 DetectedAgent 필드만 투영한다. */
export type ResolvedAgent = DetectedAgent & { readonly spawnTarget: SpawnTarget | null };

export type AgentDiscovery = {
  list(options?: { readonly refresh?: boolean }): Promise<readonly ResolvedAgent[]>;
};

const DEFAULT_PATHEXT = '.COM;.EXE;.BAT;.CMD';
const VERSION_PATTERN = /\d+\.\d+(?:\.\d+)?(?:[-+][\w.]+)?/;
const MAX_VERSION_LENGTH = 80;

const envValue = (
  env: Readonly<Record<string, string | undefined>>,
  name: string,
  platform: NodeJS.Platform,
): string | undefined => {
  if (platform !== 'win32') {
    return env[name];
  }
  const key = Object.keys(env).find((candidate) => candidate.toUpperCase() === name);
  return key === undefined ? undefined : env[key];
};

/** 대상 플랫폼 경로 규칙(호스트와 무관 — win32 테스트 재현성). */
const pathApi = (platform: NodeJS.Platform): typeof posix => (platform === 'win32' ? win32 : posix);

const pathEntries = (deps: Pick<DiscoveryDeps, 'env' | 'platform'>): string[] => {
  const raw = envValue(deps.env, 'PATH', deps.platform) ?? '';
  const { delimiter, isAbsolute } = pathApi(deps.platform);
  const separator = delimiter;
  // 상대 PATH 항목은 데몬 cwd 기준으로 해석되므로 무시한다(데몬 작업 디렉터리 의존 금지).
  return raw
    .split(separator)
    .map((entry) => entry.trim().replace(/^"(.*)"$/, '$1'))
    .filter((entry) => entry !== '' && isAbsolute(entry));
};

const windowsExtensions = (deps: Pick<DiscoveryDeps, 'env' | 'platform'>): string[] => {
  const raw = envValue(deps.env, 'PATHEXT', deps.platform) ?? DEFAULT_PATHEXT;
  const list = raw
    .split(';')
    .map((ext) => ext.trim().toLowerCase())
    .filter((ext) => ext.startsWith('.'));
  // .exe 를 우선한다(.cmd 는 shell: false 직접 실행 시 EINVAL).
  return [...new Set(['.exe', ...list])];
};

const isExecutableFile = async (
  path: string,
  deps: Pick<DiscoveryDeps, 'fs' | 'platform'>,
): Promise<boolean> => {
  try {
    const stats = await deps.fs.stat(path);
    if (!stats.isFile()) {
      return false;
    }
    return deps.platform === 'win32' || (stats.mode & 0o111) !== 0;
  } catch {
    return false;
  }
};

/** PATH 에서 실행 파일 절대경로를 찾는다. 없으면 null. */
export const findExecutable = async (
  name: string,
  deps: Pick<DiscoveryDeps, 'fs' | 'env' | 'platform'>,
): Promise<string | null> => {
  const entries = pathEntries(deps);
  const { join } = pathApi(deps.platform);
  const extensions = deps.platform === 'win32' ? windowsExtensions(deps) : [''];
  for (const extension of extensions) {
    for (const entry of entries) {
      const candidate = join(entry, `${name}${extension}`);
      if (await isExecutableFile(candidate, deps)) {
        return candidate;
      }
    }
  }
  return null;
};

// npm cmd-shim: `"%_prog%"  "%dp0%\node_modules\pkg\bin\cli.js" %*` 형식에서 스크립트 경로를 추출한다.
const SHIM_SCRIPT_PATTERN = /"%dp0%\\([^"]+?\.(?:c|m)?js)"/i;

/** 실행 대상 확정. `.cmd`/`.bat` 은 npm shim 파싱 성공 시 node + 스크립트, 실패 시 null. */
export const resolveSpawnTarget = async (
  binaryPath: string,
  deps: Pick<DiscoveryDeps, 'fs' | 'platform' | 'nodeExecPath'>,
): Promise<SpawnTarget | null> => {
  const { dirname, extname, resolve } = pathApi(deps.platform);
  const extension = extname(binaryPath).toLowerCase();
  if (deps.platform !== 'win32' || (extension !== '.cmd' && extension !== '.bat')) {
    return { command: binaryPath, prefixArgs: [] };
  }
  try {
    const content = await deps.fs.readFile(binaryPath, 'utf8');
    const match = SHIM_SCRIPT_PATTERN.exec(content);
    if (match === null || match[1] === undefined) {
      return null;
    }
    const script = resolve(dirname(binaryPath), match[1].replace(/\\/g, '/'));
    const stats = await deps.fs.stat(script);
    if (!stats.isFile()) {
      return null;
    }
    return { command: deps.nodeExecPath, prefixArgs: [script] };
  } catch {
    return null;
  }
};

/** 표시용 경로 — 홈 디렉터리 접두를 '~' 로 치환한다. */
export const displayBinaryPath = (binaryPath: string, homeDir: string): string => {
  const home = homeDir.replace(/[\\/]+$/, '');
  if (
    home !== '' &&
    (binaryPath === home || binaryPath.startsWith(`${home}/`) || binaryPath.startsWith(`${home}\\`))
  ) {
    return `~${binaryPath.slice(home.length)}`;
  }
  return binaryPath;
};

const parseVersion = (stdout: string): string | null => {
  const firstLine = stdout.split(/\r?\n/).find((line) => line.trim() !== '');
  if (firstLine === undefined) {
    return null;
  }
  const match = VERSION_PATTERN.exec(firstLine);
  const value = match?.[0] ?? firstLine.trim();
  return value.slice(0, MAX_VERSION_LENGTH);
};

const unavailable = (
  id: AgentAdapterId,
  reason: string,
  binaryPath: string | null,
): ResolvedAgent => ({
  id,
  displayName: AGENT_ADAPTERS[id].displayName,
  available: false,
  version: null,
  binaryPath,
  reason,
  spawnTarget: null,
});

const probeAgent = async (id: AgentAdapterId, deps: DiscoveryDeps): Promise<ResolvedAgent> => {
  const adapter = AGENT_ADAPTERS[id];
  const binaryPath = await findExecutable(adapter.binaryName, deps);
  if (binaryPath === null) {
    return unavailable(id, 'not-found', null);
  }
  const shown = displayBinaryPath(binaryPath, deps.homeDir);
  const spawnTarget = await resolveSpawnTarget(binaryPath, deps);
  if (spawnTarget === null) {
    return unavailable(id, 'unsupported-windows-shim', shown);
  }
  try {
    const { stdout } = await deps.execFile(
      spawnTarget.command,
      [...spawnTarget.prefixArgs, ...adapter.versionArgs],
      { timeout: deps.probeTimeoutMs ?? AGENT_PROBE_TIMEOUT_MS },
    );
    return {
      id,
      displayName: adapter.displayName,
      available: true,
      version: parseVersion(stdout),
      binaryPath: shown,
      reason: null,
      spawnTarget,
    };
  } catch {
    return unavailable(id, 'probe-failed', shown);
  }
};

export const createAgentDiscovery = (deps: DiscoveryDeps): AgentDiscovery => {
  let cache: readonly ResolvedAgent[] | null = null;
  let inFlight: Promise<readonly ResolvedAgent[]> | null = null;
  const run = (): Promise<readonly ResolvedAgent[]> => {
    inFlight ??= Promise.all(AGENT_ADAPTER_IDS.map((id) => probeAgent(id, deps)))
      .then((agents) => {
        cache = agents;
        return agents;
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  };
  return {
    list(options = {}) {
      if (options.refresh !== true && cache !== null) {
        return Promise.resolve(cache);
      }
      return run();
    },
  };
};

/** HTTP 응답 투영(spawnTarget 제외). */
export const toDetectedAgent = (agent: ResolvedAgent): DetectedAgent => ({
  id: agent.id,
  displayName: agent.displayName,
  available: agent.available,
  version: agent.version,
  binaryPath: agent.binaryPath,
  reason: agent.reason,
});
