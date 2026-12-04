import { describe, expect, it, vi } from 'vitest';
import { parseCliArgs, runMain } from './bin.js';
import { createLogger } from './logger.js';
import type { DaemonHandle } from './server.js';

// AC-04 — bin argv 파싱·서브커맨드 디스패치(프로세스 spawn 없이 함수 단위)
const quietLogger = () => createLogger({ sink: () => {} });
const nullStream = { write: () => true };

describe('bin argv parsing (AC-04)', () => {
  it('recognizes --rotate-token and defaults to false', () => {
    expect(parseCliArgs(['--rotate-token'])).toEqual({ kind: 'start', rotateToken: true });
    expect(parseCliArgs([])).toEqual({ kind: 'start', rotateToken: false });
    expect(parseCliArgs(['--rotate-token', '--unknown'])).toEqual({
      kind: 'start',
      rotateToken: true,
    });
    expect(parseCliArgs(['pair'])).toEqual({ kind: 'pair' });
  });

  it('dispatches pair to runPairCli without starting the daemon', async () => {
    const runPairCliFn = vi.fn(async () => 0);
    const startDaemonFn = vi.fn();
    let exitCode: number | undefined;
    await runMain({
      argv: ['pair'],
      homeDir: '/tmp/csspicker-home',
      isTTY: true,
      stdout: nullStream,
      stderr: nullStream,
      logger: quietLogger(),
      runPairCliFn,
      startDaemonFn: startDaemonFn as never,
      setExitCode: (code) => {
        exitCode = code;
      },
    });
    expect(runPairCliFn).toHaveBeenCalledWith(
      expect.objectContaining({ homeDir: '/tmp/csspicker-home', isTTY: true }),
    );
    expect(startDaemonFn).not.toHaveBeenCalled();
    expect(exitCode).toBe(0);
  });

  it('passes rotateToken to startDaemon and treats unknown args as a no-op', async () => {
    const handle: DaemonHandle = {
      port: 19520,
      token: 'secret-token',
      issuePairCode: () => ({ code: 'pair-code', expiresAt: new Date(0).toISOString() }),
      close: async () => {},
    };
    const startDaemonFn = vi.fn(async () => handle);
    const signals: string[] = [];
    const writes: string[] = [];
    let exitCode: number | undefined;
    const write = (text: string): boolean => {
      writes.push(text);
      return true;
    };
    await runMain({
      argv: ['--rotate-token', '--unknown'],
      homeDir: '/tmp/csspicker-home',
      isTTY: false,
      env: {},
      stdout: { write },
      stderr: { write },
      logger: quietLogger(),
      startDaemonFn: startDaemonFn as never,
      setExitCode: (code) => {
        exitCode = code;
      },
      registerSignal: (signal) => {
        signals.push(signal);
      },
    });
    expect(startDaemonFn).toHaveBeenCalledWith(
      expect.objectContaining({ rotateToken: true, homeDir: '/tmp/csspicker-home' }),
    );
    expect(signals).toEqual(['SIGINT', 'SIGTERM']);
    expect(exitCode).toBeUndefined();
    expect(writes.join('')).not.toContain('secret-token');
  });
});
