import { RUN_KILL_GRACE_MS } from '@csspicker/shared';
import type { ExecFileFn } from '../root/os-adapters/types.js';

// INT-20261215-140846 FR-06 — SIGTERM → 유예 → SIGKILL. POSIX 는 프로세스 그룹(detached), win32 는 taskkill /T.

export type KillSignal = 'SIGTERM' | 'SIGKILL';

export type KillTreeFn = (pid: number, signal: KillSignal) => void;

export type TerminableChild = {
  readonly pid?: number | undefined;
  /** 종료(exit) 시 resolve 되는 Promise. */
  readonly exited: Promise<void>;
};

export type TerminateTimers = {
  readonly setTimeout: (callback: () => void, ms: number) => unknown;
  readonly clearTimeout: (handle: unknown) => void;
};

const defaultTimers: TerminateTimers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export type KillTreeDeps = {
  readonly platform: NodeJS.Platform;
  readonly execFile: ExecFileFn;
  readonly kill: (pid: number, signal: KillSignal) => void;
};

/** 프로세스 트리 종료 함수 생성. 오류(이미 종료 등)는 흡수한다. */
export const createKillTree =
  (deps: KillTreeDeps): KillTreeFn =>
  (pid, signal) => {
    if (deps.platform === 'win32') {
      // taskkill 은 /F 로 강제 종료만 지원 — SIGTERM 단계부터 트리 종료를 수행한다.
      deps
        .execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { timeout: 5_000 })
        .catch(() => undefined);
      return;
    }
    try {
      deps.kill(-pid, signal);
    } catch {
      try {
        deps.kill(pid, signal);
      } catch {
        // 이미 종료됨
      }
    }
  };

/** SIGTERM 후 graceMs 안에 종료되지 않으면 SIGKILL. 종료(또는 SIGKILL 후 추가 유예)까지 기다린다. */
export const terminateProcess = async (
  child: TerminableChild,
  killTree: KillTreeFn,
  options: { readonly graceMs?: number; readonly timers?: TerminateTimers } = {},
): Promise<void> => {
  const pid = child.pid;
  if (pid === undefined) {
    return;
  }
  const graceMs = options.graceMs ?? RUN_KILL_GRACE_MS;
  const timers = options.timers ?? defaultTimers;
  let exited = false;
  const exitedPromise = child.exited.then(() => {
    exited = true;
  });
  killTree(pid, 'SIGTERM');
  const waitGrace = (): Promise<void> =>
    new Promise((resolve) => {
      const handle = timers.setTimeout(resolve, graceMs);
      void exitedPromise.then(() => {
        timers.clearTimeout(handle);
        resolve();
      });
    });
  await waitGrace();
  if (!exited) {
    killTree(pid, 'SIGKILL');
    await waitGrace();
  }
};
