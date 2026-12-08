import { OS_QUERY_TIMEOUT_MS } from '@csspicker/shared';
import type { FsDeps } from '../../fs-deps.js';
import { lsofListeningPid } from './darwin.js';
import { firstPid, isValidPort, parseSsPid, type CwdQuery, type ExecFileFn } from './types.js';

// spec §6.6.1-2 Linux(최소): lsof → ss -ltnpH → /proc/net/tcp(6) LISTEN inode + /proc/*/fd 스캔 → readlink /proc/<pid>/cwd

export type LinuxCwdQueryDeps = {
  readonly execFile: ExecFileFn;
  readonly fs: Pick<FsDeps, 'readFile' | 'readdir' | 'readlink'>;
  readonly timeoutMs?: number;
  /** /proc/*\/fd 스캔 시간 상한(ms). */
  readonly scanBudgetMs?: number;
  readonly now?: () => number;
};

const TCP_LISTEN_STATE = '0A';

/** /proc/net/tcp(6) 내용에서 포트가 일치하는 LISTEN 소켓 inode 목록. */
export const parseProcNetTcpInodes = (content: string, port: number): string[] => {
  const hexPort = port.toString(16).toUpperCase().padStart(4, '0');
  const inodes: string[] = [];
  for (const line of content.split(/\r?\n/).slice(1)) {
    const fields = line.trim().split(/\s+/);
    const local = fields[1];
    const state = fields[3];
    const inode = fields[9];
    if (local === undefined || state === undefined || inode === undefined) {
      continue;
    }
    const localPort = local.split(':')[1]?.toUpperCase();
    if (localPort === hexPort && state.toUpperCase() === TCP_LISTEN_STATE && inode !== '0') {
      inodes.push(inode);
    }
  }
  return inodes;
};

const ssListeningPid = async (
  execFile: ExecFileFn,
  port: number,
  timeoutMs: number,
): Promise<number | null> => {
  try {
    const { stdout } = await execFile('ss', ['-ltnpH', `sport = :${port}`], { timeout: timeoutMs });
    return parseSsPid(stdout);
  } catch {
    return null;
  }
};

const procScanPid = async (
  deps: LinuxCwdQueryDeps,
  port: number,
  budgetMs: number,
): Promise<number | null> => {
  const now = deps.now ?? Date.now;
  const inodes = new Set<string>();
  for (const file of ['/proc/net/tcp', '/proc/net/tcp6']) {
    try {
      parseProcNetTcpInodes(await deps.fs.readFile(file, 'utf8'), port).forEach((inode) =>
        inodes.add(inode),
      );
    } catch {
      // 파일 부재·권한 거부 → 건너뜀
    }
  }
  if (inodes.size === 0) {
    return null;
  }
  const targets = new Set([...inodes].map((inode) => `socket:[${inode}]`));
  const deadline = now() + budgetMs;
  let entries: string[];
  try {
    entries = (await deps.fs.readdir('/proc')).filter((name) => /^\d+$/.test(name));
  } catch {
    return null;
  }
  for (const entry of entries) {
    if (now() > deadline) {
      return null;
    }
    let fds: string[];
    try {
      fds = await deps.fs.readdir(`/proc/${entry}/fd`);
    } catch {
      continue;
    }
    for (const fd of fds) {
      try {
        if (targets.has(await deps.fs.readlink(`/proc/${entry}/fd/${fd}`))) {
          return firstPid([entry]);
        }
      } catch {
        // 경합으로 사라진 fd·권한 거부 → 건너뜀
      }
    }
  }
  return null;
};

export const readProcCwd = async (
  fs: Pick<FsDeps, 'readlink'>,
  pid: number,
): Promise<string | null> => {
  try {
    const cwd = await fs.readlink(`/proc/${pid}/cwd`);
    return cwd.startsWith('/') ? cwd : null;
  } catch {
    return null;
  }
};

export const createLinuxCwdQuery = (deps: LinuxCwdQueryDeps): CwdQuery => {
  const timeoutMs = deps.timeoutMs ?? OS_QUERY_TIMEOUT_MS;
  const budgetMs = deps.scanBudgetMs ?? OS_QUERY_TIMEOUT_MS;
  return async (port) => {
    if (!isValidPort(port)) {
      return null;
    }
    const pid =
      (await lsofListeningPid(deps.execFile, port, timeoutMs)) ??
      (await ssListeningPid(deps.execFile, port, timeoutMs)) ??
      (await procScanPid(deps, port, budgetMs));
    if (pid === null) {
      return null;
    }
    const cwd = await readProcCwd(deps.fs, pid);
    return cwd === null ? null : { cwd, source: 'port-process-cwd' };
  };
};
