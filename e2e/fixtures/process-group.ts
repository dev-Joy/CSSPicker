import { spawn, type ChildProcess } from 'node:child_process';
import { isWindows } from '../support/paths';

const OUTPUT_LIMIT = 20_000;

// 워커가 타임아웃으로 강제 종료될 때도 자식 프로세스 그룹을 남기지 않도록 exit 훅에서 동기 정리한다.
const livePids = new Set<number>();
let exitHookInstalled = false;
const installExitHook = (): void => {
  if (exitHookInstalled) {
    return;
  }
  exitHookInstalled = true;
  process.once('exit', () => {
    for (const pid of livePids) {
      try {
        if (isWindows()) {
          continue;
        }
        process.kill(-pid, 'SIGKILL');
      } catch {
        // 이미 종료됨
      }
    }
  });
};

export type SpawnManagedOptions = {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly label: string;
};

export type ManagedProcess = {
  readonly pid: number;
  readonly child: ChildProcess;
  readonly label: string;
  output(): string;
  exited(): boolean;
  stop(): Promise<void>;
};

const appendLimited = (current: string, chunk: Buffer): string => {
  const next = current + chunk.toString('utf8');
  return next.length > OUTPUT_LIMIT ? next.slice(next.length - OUTPUT_LIMIT) : next;
};

/**
 * POSIX 는 detached 프로세스 그룹(-pid)으로, Windows 는 taskkill /T 로 자식까지 정리한다.
 * 로그는 메모리에만 보관하며(토큰 미포함) 실패 시 진단에만 쓴다.
 */
export const spawnManaged = (options: SpawnManagedOptions): ManagedProcess => {
  const windows = isWindows();
  installExitHook();
  const child = spawn(options.command, [...options.args], {
    cwd: options.cwd,
    env: options.env ?? process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: !windows,
  });

  let output = '';
  child.stdout?.on('data', (chunk: Buffer) => {
    output = appendLimited(output, chunk);
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    output = appendLimited(output, chunk);
  });

  const spawnedPid = child.pid;
  if (spawnedPid !== undefined) {
    livePids.add(spawnedPid);
  }

  let exitPromise: Promise<void> = Promise.resolve();
  let exitResolved: (() => void) | null = null;
  let hasExited = false;
  exitPromise = new Promise<void>((resolve) => {
    exitResolved = resolve;
  });
  child.once('exit', () => {
    hasExited = true;
    if (spawnedPid !== undefined) {
      livePids.delete(spawnedPid);
    }
    exitResolved?.();
  });

  const waitForExit = async (timeoutMs: number): Promise<boolean> => {
    if (hasExited) {
      return true;
    }
    return Promise.race<boolean>([
      exitPromise.then(() => true),
      new Promise<boolean>((resolve) => {
        setTimeout(() => {
          resolve(hasExited);
        }, timeoutMs);
      }),
    ]);
  };

  const stop = async (): Promise<void> => {
    if (child.pid === undefined) {
      return;
    }
    if (hasExited) {
      return;
    }
    if (windows) {
      await new Promise<void>((resolve) => {
        const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
          stdio: 'ignore',
        });
        killer.once('exit', () => {
          resolve();
        });
        killer.once('error', () => {
          resolve();
        });
      });
      await waitForExit(5_000);
      return;
    }
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      try {
        child.kill('SIGTERM');
      } catch {
        // 이미 종료됨
      }
    }
    if (await waitForExit(5_000)) {
      return;
    }
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      try {
        child.kill('SIGKILL');
      } catch {
        // 이미 종료됨
      }
    }
    await waitForExit(2_000);
  };

  return {
    pid: child.pid ?? -1,
    child,
    label: options.label,
    output: () => output,
    exited: () => hasExited,
    stop,
  };
};
