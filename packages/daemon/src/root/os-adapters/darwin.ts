import { OS_QUERY_TIMEOUT_MS } from '@csspicker/shared';
import { firstPid, isValidPort, lsofFields, type CwdQuery, type ExecFileFn } from './types.js';

// spec §6.6.1-2 macOS: lsof -nP -iTCP:<port> -sTCP:LISTEN -Fp → lsof -a -d cwd -Fn -p <pid>

export type DarwinCwdQueryDeps = {
  readonly execFile: ExecFileFn;
  readonly timeoutMs?: number;
};

/** lsof 로 리스닝 pid 를 찾는다(Linux 어댑터 재사용). 실패 시 null. */
export const lsofListeningPid = async (
  execFile: ExecFileFn,
  port: number,
  timeoutMs: number,
): Promise<number | null> => {
  try {
    const { stdout } = await execFile('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fp'], {
      timeout: timeoutMs,
    });
    return firstPid(lsofFields(stdout, 'p'));
  } catch {
    return null;
  }
};

export const createDarwinCwdQuery = (deps: DarwinCwdQueryDeps): CwdQuery => {
  const timeoutMs = deps.timeoutMs ?? OS_QUERY_TIMEOUT_MS;
  return async (port) => {
    if (!isValidPort(port)) {
      return null;
    }
    const pid = await lsofListeningPid(deps.execFile, port, timeoutMs);
    if (pid === null) {
      return null;
    }
    try {
      const { stdout } = await deps.execFile(
        'lsof',
        ['-a', '-d', 'cwd', '-Fn', '-p', String(pid)],
        {
          timeout: timeoutMs,
        },
      );
      const cwd = lsofFields(stdout, 'n').find((value) => value.startsWith('/'));
      return cwd === undefined ? null : { cwd, source: 'port-process-cwd' };
    } catch {
      return null;
    }
  };
};
