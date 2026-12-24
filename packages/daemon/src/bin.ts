#!/usr/bin/env node
import { access } from 'node:fs/promises';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { DaemonConfigError, resolveDaemonConfig } from './config.js';
import { createTerminalPrompts, runLlmCli } from './llm-cli.js';
import { createLogger, type Logger } from './logger.js';
import { runPairCli } from './pair-cli.js';
import { PortRangeExhaustedError } from './port-allocator.js';
import { defaultInspectorBundlePath } from './routes/static-inspector.js';
import { DaemonAlreadyRunningError, startDaemon, type DaemonHandle } from './server.js';
import { formatAlreadyRunningNotice, formatStartupBanner } from './startup-banner.js';

// 데몬 실행 진입점: csspicker-daemon [--rotate-token] | csspicker-daemon pair | csspicker-daemon llm …
export type CliCommand =
  | { readonly kind: 'pair' }
  | { readonly kind: 'llm'; readonly args: readonly string[] }
  | { readonly kind: 'start'; readonly rotateToken: boolean };

/** 기존 동작 유지: 첫 인자가 `pair`·`llm` 이면 서브커맨드, 그 외는 시작. 미지 인자는 무시한다. */
export const parseCliArgs = (argv: readonly string[]): CliCommand => {
  if (argv[0] === 'pair') {
    return { kind: 'pair' };
  }
  if (argv[0] === 'llm') {
    return { kind: 'llm', args: argv.slice(1) };
  }
  return { kind: 'start', rotateToken: argv.includes('--rotate-token') };
};

type WriteStreamLike = { write(chunk: string): unknown };

/** 테스트에서 프로세스 spawn 없이 argv 파싱·디스패치를 검증하기 위한 주입 지점. */
export type MainDeps = {
  readonly argv?: readonly string[];
  readonly homeDir?: string;
  readonly isTTY?: boolean;
  readonly stdinIsTTY?: boolean;
  readonly env?: NodeJS.ProcessEnv;
  readonly stdout?: WriteStreamLike;
  readonly stderr?: WriteStreamLike;
  readonly logger?: Logger;
  readonly startDaemonFn?: typeof startDaemon;
  readonly runPairCliFn?: typeof runPairCli;
  readonly runLlmCliFn?: typeof runLlmCli;
  readonly setExitCode?: (code: number) => void;
  readonly registerSignal?: (signal: 'SIGINT' | 'SIGTERM', handler: () => void) => void;
  readonly exit?: (code: number) => void;
  readonly bundleExists?: (filePath: string) => Promise<boolean>;
};

const defaultBundleExists = async (filePath: string): Promise<boolean> => {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
};

export const runMain = async (deps: MainDeps = {}): Promise<void> => {
  const argv = deps.argv ?? process.argv.slice(2);
  const homeDir = deps.homeDir ?? homedir();
  const isTTY = deps.isTTY ?? process.stdout.isTTY === true;
  const stdout = deps.stdout ?? process.stdout;
  const stderr = deps.stderr ?? process.stderr;
  const env = deps.env ?? process.env;
  const logger = deps.logger ?? createLogger();
  const start = deps.startDaemonFn ?? startDaemon;
  const pairCli = deps.runPairCliFn ?? runPairCli;
  const setExitCode =
    deps.setExitCode ??
    ((code: number): void => {
      process.exitCode = code;
    });
  const registerSignal =
    deps.registerSignal ??
    ((signal: 'SIGINT' | 'SIGTERM', handler: () => void): void => {
      process.once(signal, handler);
    });
  const exit =
    deps.exit ??
    ((code: number): void => {
      process.exit(code);
    });

  const bundleExists = deps.bundleExists ?? defaultBundleExists;

  const command = parseCliArgs(argv);
  if (command.kind === 'pair') {
    setExitCode(
      await pairCli({
        homeDir,
        isTTY,
        write: (text) => {
          stdout.write(text);
        },
        writeErr: (text) => {
          stderr.write(text);
        },
      }),
    );
    return;
  }

  if (command.kind === 'llm') {
    setExitCode(
      await (deps.runLlmCliFn ?? runLlmCli)({
        args: command.args,
        homeDir,
        stdinIsTTY: deps.stdinIsTTY ?? process.stdin.isTTY === true,
        stdoutIsTTY: isTTY,
        write: (text) => {
          stdout.write(text);
        },
        writeErr: (text) => {
          stderr.write(text);
        },
        ...createTerminalPrompts(process.stdin, process.stdout),
      }),
    );
    return;
  }

  let handle: DaemonHandle;
  let bundlePath: string;
  try {
    const config = resolveDaemonConfig(env, homeDir);
    const { inspectorBundlePath, ...restConfig } = config;
    bundlePath = inspectorBundlePath ?? defaultInspectorBundlePath();
    handle = await start({
      ...restConfig,
      ...(inspectorBundlePath === null ? {} : { inspectorBundlePath }),
      rotateToken: command.rotateToken,
      logger,
    });
  } catch (error) {
    if (error instanceof PortRangeExhaustedError) {
      logger.error(
        `all ports ${error.start}-${error.end} on 127.0.0.1 are in use; stop the process using them or set CSSPICKER_PORT`,
      );
    } else if (error instanceof DaemonAlreadyRunningError) {
      logger.error(error.message);
      stderr.write(formatAlreadyRunningNotice(error.port));
    } else if (error instanceof DaemonConfigError) {
      logger.error(error.message);
    } else {
      logger.error('failed to start daemon', { error });
    }
    setExitCode(1);
    return;
  }

  // 코드는 대화형 TTY 에서만 발급·출력한다(비TTY 는 `csspicker-daemon pair` 안내만).
  const pairCode = isTTY ? handle.issuePairCode().code : undefined;
  const inspectorBundleMissing = !(await bundleExists(bundlePath).catch(() => true));
  const banner = formatStartupBanner({
    isTTY,
    port: handle.port,
    ...(pairCode === undefined ? {} : { pairCode }),
    ...(inspectorBundleMissing ? { inspectorBundleMissing } : {}),
  });
  (banner.stream === 'stdout' ? stdout : stderr).write(banner.text);

  let stopping = false;
  const shutdown = (): void => {
    if (stopping) {
      return;
    }
    stopping = true;
    handle
      .close()
      .catch((error: unknown) => logger.error('failed to stop daemon cleanly', { error }))
      .finally(() => exit(0));
  };
  registerSignal('SIGINT', shutdown);
  registerSignal('SIGTERM', shutdown);
};

/** 직접 실행(node dist/bin.js)일 때만 시작한다 — 테스트 import 시 데몬이 뜨지 않도록. */
const isDirectRun = (): boolean => {
  const entry = process.argv[1];
  return entry !== undefined && import.meta.url === pathToFileURL(entry).href;
};

if (isDirectRun()) {
  void runMain();
}
