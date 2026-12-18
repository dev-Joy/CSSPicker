import { OS_QUERY_TIMEOUT_MS } from '@csspicker/shared';
import type { FsDeps } from '../../fs-deps.js';
import type { RuntimeEnv } from '../../path/wsl-path-bridge.js';
import { createDarwinCwdQuery } from './darwin.js';
import { createLinuxCwdQuery } from './linux.js';
import { isValidPort, type CwdQuery, type ExecFileFn } from './types.js';
import { createWin32CwdQuery, WIN32_QUERY_TIMEOUT_MS } from './win32.js';
import { createWslBridgeCwdQuery, createWslDaemonCwdQuery } from './wsl.js';

// spec §6.6.1-2 · E-09 — 런타임별 어댑터 디스패치. 모든 예외(ENOENT/EACCES/타임아웃)는 null 로 강등한다.

export type CreateCwdQueryOptions = {
  readonly runtime: RuntimeEnv;
  readonly execFile: ExecFileFn;
  readonly fs: Pick<FsDeps, 'readFile' | 'readdir' | 'readlink'>;
  readonly timeoutMs?: number;
  readonly now?: () => number;
};

const selectAdapter = (options: CreateCwdQueryOptions): CwdQuery => {
  const timeoutMs = options.timeoutMs ?? OS_QUERY_TIMEOUT_MS;
  const base = {
    execFile: options.execFile,
    timeoutMs,
  };
  const withFs = {
    ...base,
    fs: options.fs,
    ...(options.now === undefined ? {} : { now: options.now }),
  };
  switch (options.runtime) {
    case 'darwin':
      return createDarwinCwdQuery(base);
    case 'win32': {
      // win32 네이티브만 5s(PowerShell 기동 지연) — bridge 는 base(2s) 유지(INT-20261217-193005)
      const native = createWin32CwdQuery({
        execFile: options.execFile,
        timeoutMs: options.timeoutMs ?? WIN32_QUERY_TIMEOUT_MS,
      });
      const bridge = createWslBridgeCwdQuery(base);
      // 리스너가 wslrelay.exe 이거나 cwd 미해결이면 WSL 브리지로 위임
      return async (port) => (await native(port)) ?? bridge(port);
    }
    case 'wsl':
      return createWslDaemonCwdQuery(withFs);
    case 'linux':
      return createLinuxCwdQuery(withFs);
  }
};

export const createCwdQuery = (options: CreateCwdQueryOptions): CwdQuery => {
  const adapter = selectAdapter(options);
  return async (port) => {
    if (!isValidPort(port)) {
      return null;
    }
    try {
      return await adapter(port);
    } catch {
      return null;
    }
  };
};

export type { CwdQuery, CwdQueryResult, ExecFileFn } from './types.js';
export { createNodeExecFile } from './types.js';
