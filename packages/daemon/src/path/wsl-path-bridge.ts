import { OS_QUERY_TIMEOUT_MS } from '@csspicker/shared';
import type { FsDeps } from '../fs-deps.js';
import type { ExecFileFn } from '../root/os-adapters/types.js';
import type { NormalizedBundlerPath } from './bundler-path-normalizer.js';

// spec §6.6.2-3 · §6.6.3 WSL 양방향 변환. 규칙 변환은 순수 함수, distro 미식별 시 추측하지 않고 null(E-15).

export const RUNTIME_ENVS = ['darwin', 'win32', 'linux', 'wsl'] as const;
export type RuntimeEnv = (typeof RUNTIME_ENVS)[number];

const MNT_DRIVE = /^\/mnt\/([A-Za-z])(?:\/(.*))?$/s;
const WIN_DRIVE = /^([A-Za-z]):(?:[\\/](.*))?$/s;
const WSL_UNC = /^[\\/]{2}(?:wsl\$|wsl\.localhost)[\\/][^\\/]+(?:[\\/](.*))?$/is;

/** WSL 경로 → Windows 경로. `/mnt/<d>/...` 는 규칙, Linux 루트는 distro 필요(없으면 null). */
export const wslToWindows = (path: string, distro?: string): string | null => {
  if (!path.startsWith('/')) {
    return null;
  }
  const drive = path.match(MNT_DRIVE);
  if (drive !== null) {
    const rest = (drive[2] ?? '').replace(/\/+$/, '').replace(/\//g, '\\');
    return `${(drive[1] ?? '').toUpperCase()}:\\${rest}`;
  }
  if (distro === undefined || distro.trim() === '' || /[\\/]/.test(distro)) {
    return null;
  }
  const rest = path.replace(/^\/+/, '').replace(/\//g, '\\');
  return `\\\\wsl$\\${distro}${rest === '' ? '' : `\\${rest}`}`;
};

/** `\\wsl$\<distro>\...`·`\\wsl.localhost\<distro>\...`(구분자 무관) UNC 의 distro. 아니면 undefined. */
export const distroFromUncPath = (path: string): string | undefined => {
  const match = path.match(/^[\\/]{2}(?:wsl\$|wsl\.localhost)[\\/]([^\\/]+)/i);
  return match?.[1];
};

/** Windows 경로(드라이브·`\\wsl$`/`\\wsl.localhost` UNC) → WSL 경로. 그 외 UNC·상대경로는 null. */
export const windowsToWsl = (path: string): string | null => {
  const drive = path.match(WIN_DRIVE);
  if (drive !== null) {
    const rest = (drive[2] ?? '').replace(/\\/g, '/').replace(/\/+$/, '');
    return `/mnt/${(drive[1] ?? '').toLowerCase()}${rest === '' ? '' : `/${rest}`}`;
  }
  const unc = path.match(WSL_UNC);
  if (unc !== null) {
    const rest = (unc[1] ?? '').replace(/\\/g, '/').replace(/\/+$/, '');
    return `/${rest}`;
  }
  return null;
};

/**
 * 정규화 경로를 데몬 런타임에서 접근 가능한 형태로 변환한다.
 * - wsl/linux: Windows 드라이브·WSL UNC → `/mnt/<d>/...`·`/...`
 * - win32: `/mnt/<d>/...` → `C:\...`, Linux 루트는 distro 있을 때만 `\\wsl$\<distro>\...`
 * - darwin/linux 에서 Windows 경로, win32 에서 distro 없는 Linux 루트 → null(추측 금지)
 */
export const toRuntimePath = (
  normalized: NormalizedBundlerPath,
  runtime: RuntimeEnv,
  distro?: string,
): NormalizedBundlerPath | null => {
  if (normalized.kind === 'project-relative') {
    return normalized;
  }
  if (runtime === 'win32') {
    if (normalized.kind !== 'abs-posix') {
      return normalized;
    }
    const converted = wslToWindows(normalized.path, distro);
    if (converted === null) {
      return null;
    }
    const path = converted.replace(/\\/g, '/');
    return { path, kind: path.startsWith('//') ? 'unc' : 'abs-win' };
  }
  if (normalized.kind === 'abs-posix') {
    return normalized;
  }
  if (runtime !== 'wsl') {
    return null;
  }
  const converted = windowsToWsl(normalized.path);
  return converted === null ? null : { path: converted, kind: 'abs-posix' };
};

export type Wslpath = {
  toWindows(path: string): Promise<string | null>;
  toWsl(path: string): Promise<string | null>;
};

/**
 * `wslpath -w|-u` 래퍼(인자 배열, shell 미사용). Windows 데몬에서는 command 를 `['wsl.exe', '-e', 'wslpath']`로 준다.
 * 실패·빈 출력은 null.
 */
export const createWslpath = (
  execFile: ExecFileFn,
  command: readonly [string, ...string[]] = ['wslpath'],
  timeoutMs: number = OS_QUERY_TIMEOUT_MS,
): Wslpath => {
  const [file, ...prefix] = command;
  const run = async (flag: '-w' | '-u', path: string): Promise<string | null> => {
    if (path === '' || path.includes('\0')) {
      return null;
    }
    try {
      const { stdout } = await execFile(file, [...prefix, flag, path], { timeout: timeoutMs });
      const line = stdout.split(/\r?\n/)[0]?.trim() ?? '';
      return line === '' ? null : line;
    } catch {
      return null;
    }
  };
  return { toWindows: (path) => run('-w', path), toWsl: (path) => run('-u', path) };
};

export type DetectRuntimeEnvDeps = {
  readonly platform: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fs?: Pick<FsDeps, 'readFileSync'>;
};

/** darwin / win32 / wsl(/proc/version 에 microsoft 또는 WSL_DISTRO_NAME) / linux. */
export const detectRuntimeEnv = (deps: DetectRuntimeEnvDeps): RuntimeEnv => {
  if (deps.platform === 'darwin' || deps.platform === 'win32') {
    return deps.platform;
  }
  if (deps.env?.WSL_DISTRO_NAME !== undefined && deps.env.WSL_DISTRO_NAME !== '') {
    return 'wsl';
  }
  try {
    const version = deps.fs?.readFileSync('/proc/version', 'utf8') ?? '';
    if (/microsoft/i.test(version)) {
      return 'wsl';
    }
  } catch {
    // /proc 미가용 → linux 로 간주
  }
  return 'linux';
};
