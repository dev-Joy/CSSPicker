import { OS_QUERY_TIMEOUT_MS } from '@csspicker/shared';
import type { FsDeps } from '../../fs-deps.js';
import { createWslpath, windowsToWsl } from '../../path/wsl-path-bridge.js';
import { createLinuxCwdQuery } from './linux.js';
import {
  firstPid,
  isValidPort,
  lsofFields,
  parseSsPid,
  type CwdQuery,
  type ExecFileFn,
} from './types.js';
import { createWin32CwdQuery } from './win32.js';

// spec §6.6.1-2 WSL 혼합
// - Windows 데몬 → WSL 리스너: wsl.exe -e ss/lsof → wsl.exe -e readlink /proc/<pid>/cwd → wsl.exe -e wslpath -w
// - WSL 데몬: Linux 조회 우선, 실패 시 powershell.exe interop(win32 어댑터) + wslpath -u

export const WSL_EXE = 'wsl.exe';

export type WslBridgeCwdQueryDeps = {
  readonly execFile: ExecFileFn;
  readonly timeoutMs?: number;
};

/** Windows 데몬에서 WSL 내부 리스너의 cwd 를 Windows 경로(`\\wsl$\...`)로 조회. */
export const createWslBridgeCwdQuery = (deps: WslBridgeCwdQueryDeps): CwdQuery => {
  const timeout = deps.timeoutMs ?? OS_QUERY_TIMEOUT_MS;
  const run = async (args: readonly string[]): Promise<string | null> => {
    try {
      return (await deps.execFile(WSL_EXE, ['-e', ...args], { timeout })).stdout;
    } catch {
      return null;
    }
  };
  const wslpath = createWslpath(deps.execFile, [WSL_EXE, '-e', 'wslpath'], timeout);
  return async (port) => {
    if (!isValidPort(port)) {
      return null;
    }
    const ss = await run(['ss', '-ltnpH', `sport = :${port}`]);
    let pid = ss === null ? null : parseSsPid(ss);
    if (pid === null) {
      const lsof = await run(['lsof', '-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fp']);
      pid = lsof === null ? null : firstPid(lsofFields(lsof, 'p'));
    }
    if (pid === null) {
      return null;
    }
    const cwd = (await run(['readlink', `/proc/${pid}/cwd`]))?.trim() ?? '';
    if (!cwd.startsWith('/')) {
      return null;
    }
    const windowsPath = await wslpath.toWindows(cwd);
    return windowsPath === null ? null : { cwd: windowsPath, source: 'wsl-bridge-cwd' };
  };
};

export type WslDaemonCwdQueryDeps = {
  readonly execFile: ExecFileFn;
  readonly fs: Pick<FsDeps, 'readFileSync' | 'readdirSync' | 'readlinkSync'>;
  readonly timeoutMs?: number;
  readonly now?: () => number;
};

/** WSL 데몬: Linux 조회 → 실패 시 Windows 리스너(powershell.exe interop) cwd 를 wslpath -u(실패 시 규칙)로 변환. */
export const createWslDaemonCwdQuery = (deps: WslDaemonCwdQueryDeps): CwdQuery => {
  const timeoutMs = deps.timeoutMs ?? OS_QUERY_TIMEOUT_MS;
  const linux = createLinuxCwdQuery({
    execFile: deps.execFile,
    fs: deps.fs,
    timeoutMs,
    ...(deps.now === undefined ? {} : { now: deps.now }),
  });
  const windows = createWin32CwdQuery({ execFile: deps.execFile, timeoutMs });
  const wslpath = createWslpath(deps.execFile, ['wslpath'], timeoutMs);
  return async (port) => {
    const local = await linux(port);
    if (local !== null) {
      return local;
    }
    const remote = await windows(port);
    if (remote === null) {
      return null;
    }
    const cwd = (await wslpath.toWsl(remote.cwd)) ?? windowsToWsl(remote.cwd);
    return cwd === null ? null : { cwd, source: 'wsl-bridge-cwd' };
  };
};
