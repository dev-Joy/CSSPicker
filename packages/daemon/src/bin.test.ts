import { describe, expect, it, vi } from 'vitest';
import { parseCliArgs, runMain } from './bin.js';
import { DaemonAlreadyRunningError } from './server.js';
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
    expect(parseCliArgs(['llm', 'use', 'google'])).toEqual({
      kind: 'llm',
      args: ['use', 'google'],
    });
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

  it('dispatches llm before resolving the daemon config and without starting the daemon', async () => {
    const runLlmCliFn = vi.fn(async () => 1);
    const startDaemonFn = vi.fn();
    let exitCode: number | undefined;
    await runMain({
      argv: ['llm', 'set', 'openai'],
      homeDir: '/tmp/csspicker-home',
      isTTY: true,
      stdinIsTTY: false,
      env: { CSSPICKER_PORT: 'invalid' },
      stdout: nullStream,
      stderr: nullStream,
      logger: quietLogger(),
      runLlmCliFn,
      startDaemonFn: startDaemonFn as never,
      setExitCode: (code) => {
        exitCode = code;
      },
    });
    expect(runLlmCliFn).toHaveBeenCalledWith(
      expect.objectContaining({
        args: ['set', 'openai'],
        homeDir: '/tmp/csspicker-home',
        stdinIsTTY: false,
        stdoutIsTTY: true,
      }),
    );
    expect(startDaemonFn).not.toHaveBeenCalled();
    expect(exitCode).toBe(1);
  });

  it('passes CSSPICKER_LLM_BASE_URL to startDaemon and refuses to start on a non-loopback value (AC-18)', async () => {
    const handle: DaemonHandle = {
      port: 49152,
      token: 'secret-token',
      issuePairCode: () => ({ code: 'pair-code', expiresAt: new Date(0).toISOString() }),
      close: async () => {},
    };
    const startDaemonFn = vi.fn(async () => handle);
    let exitCode: number | undefined;
    const run = (baseUrl: string): Promise<void> =>
      runMain({
        argv: [],
        homeDir: '/tmp/csspicker-home',
        isTTY: false,
        env: { CSSPICKER_LLM_BASE_URL: baseUrl },
        stdout: nullStream,
        stderr: nullStream,
        logger: quietLogger(),
        startDaemonFn: startDaemonFn as never,
        bundleExists: async () => true,
        registerSignal: () => {},
        setExitCode: (code) => {
          exitCode = code;
        },
      });
    await run('http://127.0.0.1:4010');
    expect(startDaemonFn).toHaveBeenCalledWith(
      expect.objectContaining({ llmBaseUrl: 'http://127.0.0.1:4010' }),
    );
    expect(exitCode).toBeUndefined();

    startDaemonFn.mockClear();
    await run('https://api.example.com');
    expect(startDaemonFn).not.toHaveBeenCalled();
    expect(exitCode).toBe(1);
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

  it('prints the script snippet banner on start and warns when the bundle is missing', async () => {
    const handle: DaemonHandle = {
      port: 49152,
      token: 'secret-token',
      issuePairCode: () => ({ code: 'pair-code', expiresAt: new Date(0).toISOString() }),
      close: async () => {},
    };
    const out: string[] = [];
    await runMain({
      argv: [],
      homeDir: '/tmp/csspicker-home',
      isTTY: true,
      env: {},
      stdout: { write: (text: string) => out.push(text) },
      stderr: nullStream,
      logger: quietLogger(),
      startDaemonFn: (async () => handle) as never,
      bundleExists: async () => false,
      setExitCode: () => {},
      registerSignal: () => {},
    });
    const text = out.join('');
    expect(text).toContain('<script src="http://127.0.0.1:49152/inspector.js"></script>');
    expect(text).toContain('Warning: inspector bundle not found');
    expect(text).not.toContain('secret-token');
  });

  it('re-prints the snippet for the running daemon and exits 1 when already running', async () => {
    const err: string[] = [];
    let exitCode: number | undefined;
    await runMain({
      argv: [],
      homeDir: '/tmp/csspicker-home',
      isTTY: true,
      env: {},
      stdout: nullStream,
      stderr: { write: (text: string) => err.push(text) },
      logger: quietLogger(),
      startDaemonFn: (async () => {
        throw new DaemonAlreadyRunningError(1, 49153);
      }) as never,
      bundleExists: async () => true,
      setExitCode: (code) => {
        exitCode = code;
      },
    });
    expect(err.join('')).toContain('<script src="http://127.0.0.1:49153/inspector.js"></script>');
    expect(exitCode).toBe(1);
  });
});
