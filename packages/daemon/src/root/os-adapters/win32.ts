import { isValidPid, isValidPort, type CwdQuery, type ExecFileFn } from './types.js';

// spec §6.6.1-2 Windows 네이티브: powershell.exe Get-NetTCPConnection → Get-CimInstance Win32_Process.
// Win32_Process 에는 cwd 가 없으므로 CommandLine 의 `\node_modules\` 포함 첫 경로 인자 앞부분을 루트 후보로 쓴다
// (도출 실패 시 null → WSL 브리지·교차 확인·수동 바인딩 폴백). 리스너가 wslrelay.exe 면 null(WSL 어댑터 위임).

export const POWERSHELL_FILE = 'powershell.exe';
export const POWERSHELL_BASE_ARGS = ['-NoProfile', '-NonInteractive', '-Command'] as const;

export type Win32CwdQueryDeps = {
  readonly execFile: ExecFileFn;
  readonly timeoutMs?: number;
  /** WSL 데몬에서 interop 호출 시 `powershell.exe` 경로 재지정용. */
  readonly powershellFile?: string;
};

/**
 * win32 네이티브 쿼리 기본 타임아웃. PowerShell 5.1 기동 지연(부하 시 4s 관측)이 shared
 * OS_QUERY_TIMEOUT_MS(2s)를 넘으므로 win32 네이티브에만 적용한다(INT-20261217-193005).
 */
export const WIN32_QUERY_TIMEOUT_MS = 5_000;

/**
 * 리스닝 PID → Win32_Process 조회를 PowerShell 1회 파이프라인으로 병합(기동 비용 1회).
 * port 는 isValidPort 검증 후에만 호출한다(스크립트 삽입 값은 정수뿐).
 */
export const listenerProcessScript = (port: number): string =>
  `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction Stop | Select-Object -First 1 | ForEach-Object { Get-CimInstance Win32_Process -Filter "ProcessId=$($_.OwningProcess)" } | Select-Object ProcessId, Name, ExecutablePath, CommandLine | ConvertTo-Json -Compress`;

type Win32ProcessInfo = {
  readonly pid: number;
  readonly name: string;
  readonly commandLine: string;
};

const parseProcessInfo = (stdout: string): Win32ProcessInfo | null => {
  let raw: unknown;
  try {
    raw = JSON.parse(stdout.trim());
  } catch {
    return null;
  }
  const item: unknown = Array.isArray(raw) ? raw[0] : raw;
  if (typeof item !== 'object' || item === null) {
    return null;
  }
  const record = item as Record<string, unknown>;
  const pid = record.ProcessId;
  if (typeof pid !== 'number' || !isValidPid(pid)) {
    return null;
  }
  return {
    pid,
    name: typeof record.Name === 'string' ? record.Name : '',
    commandLine: typeof record.CommandLine === 'string' ? record.CommandLine : '',
  };
};

/** Windows 명령줄을 인자 목록으로 분해(큰따옴표 묶음만 지원). */
export const splitCommandLine = (commandLine: string): string[] => {
  const args: string[] = [];
  for (const match of commandLine.matchAll(/"([^"]*)"|(\S+)/g)) {
    const value = match[1] ?? match[2];
    if (value !== undefined && value !== '') {
      args.push(value);
    }
  }
  return args;
};

const ABSOLUTE_WINDOWS_PATH = /^(?:[A-Za-z]:[\\/]|[\\/]{2}[^\\/]+[\\/])/;

/** npx 캐시 설치 폴더(`<npm cache>\_npx\<hash>`) — 프로젝트 루트가 아니다(INT-20261225-003522). */
const NPX_CACHE_ROOT = /[\\/]_npx[\\/][^\\/]+$/i;

/** CommandLine 에서 `\node_modules\` 를 포함하는 첫 절대경로 인자의 앞부분(프로젝트 루트 후보). npx 캐시 후보는 건너뛴다. */
export const deriveRootFromCommandLine = (commandLine: string): string | null => {
  for (const arg of splitCommandLine(commandLine)) {
    const value = arg.replace(/^--?[^=]+=/, '');
    if (!ABSOLUTE_WINDOWS_PATH.test(value)) {
      continue;
    }
    const index = value.search(/[\\/]node_modules[\\/]/i);
    if (index > 0) {
      const root = value.slice(0, index);
      if (!NPX_CACHE_ROOT.test(root)) {
        return root;
      }
    }
  }
  return null;
};

export type Win32ListenerInfo = {
  readonly pid: number;
  readonly name: string;
  readonly commandLine: string;
};

/** 리스닝 프로세스 정보(pid·Name·CommandLine). 실패 시 null. */
export const queryWin32Listener = async (
  deps: Win32CwdQueryDeps,
  port: number,
): Promise<Win32ListenerInfo | null> => {
  if (!isValidPort(port)) {
    return null;
  }
  const timeout = deps.timeoutMs ?? WIN32_QUERY_TIMEOUT_MS;
  const file = deps.powershellFile ?? POWERSHELL_FILE;
  try {
    const result = await deps.execFile(
      file,
      [...POWERSHELL_BASE_ARGS, listenerProcessScript(port)],
      {
        timeout,
      },
    );
    return parseProcessInfo(result.stdout);
  } catch {
    return null;
  }
};

export const createWin32CwdQuery =
  (deps: Win32CwdQueryDeps): CwdQuery =>
  async (port) => {
    const info = await queryWin32Listener(deps, port);
    if (info === null || info.name.toLowerCase() === 'wslrelay.exe') {
      return null;
    }
    const cwd = deriveRootFromCommandLine(info.commandLine);
    return cwd === null ? null : { cwd, source: 'port-process-cwd' };
  };
