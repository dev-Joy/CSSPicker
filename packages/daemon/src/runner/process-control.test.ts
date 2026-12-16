import { describe, expect, it, vi } from 'vitest';
import { mockExecFile } from '../testing/mock-exec-file.js';
import { createKillTree, terminateProcess, type KillSignal } from './process-control.js';

describe('terminateProcess', () => {
  it('does not SIGKILL when the child exits within the grace period', async () => {
    const signals: KillSignal[] = [];
    let exit: () => void = () => undefined;
    const exited = new Promise<void>((resolve) => {
      exit = resolve;
    });
    const done = terminateProcess(
      { pid: 10, exited },
      (_pid, signal) => {
        signals.push(signal);
        exit();
      },
      { graceMs: 1_000 },
    );
    await done;
    expect(signals).toEqual(['SIGTERM']);
  });

  it('escalates to SIGKILL after the grace period', async () => {
    vi.useFakeTimers();
    try {
      const signals: KillSignal[] = [];
      const done = terminateProcess(
        { pid: 11, exited: new Promise<void>(() => undefined) },
        (_pid, signal) => signals.push(signal),
        { graceMs: 5_000 },
      );
      await vi.advanceTimersByTimeAsync(5_000);
      expect(signals).toEqual(['SIGTERM', 'SIGKILL']);
      await vi.advanceTimersByTimeAsync(5_000);
      await done;
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('createKillTree', () => {
  it('kills the POSIX process group and falls back to the pid', () => {
    const kills: Array<[number, KillSignal]> = [];
    const killTree = createKillTree({
      platform: 'darwin',
      execFile: mockExecFile(() => '').execFile,
      kill: (pid, signal) => {
        kills.push([pid, signal]);
        if (pid < 0) {
          throw new Error('ESRCH');
        }
      },
    });
    killTree(42, 'SIGTERM');
    expect(kills).toEqual([
      [-42, 'SIGTERM'],
      [42, 'SIGTERM'],
    ]);
  });

  it('uses taskkill with a fixed argument array on win32', () => {
    const { execFile, calls } = mockExecFile(() => '');
    const killTree = createKillTree({ platform: 'win32', execFile, kill: () => undefined });
    killTree(77, 'SIGTERM');
    expect(calls).toEqual([{ file: 'taskkill', args: ['/pid', '77', '/T', '/F'], timeout: 5_000 }]);
  });
});
