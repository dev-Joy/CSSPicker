import { readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';
import { CliUsageError, parseCliArgs, type CliCommand } from './args.js';
import { ensureDaemon, resolveDaemonBundlePath, resolveInspectorBundlePath } from './daemon.js';
import type { CliEnv, CliStream, DevServerHandle } from './dev-types.js';
import { detectGenericDevCommand, startGenericDev } from './generic-dev.js';
import { directScriptUrl, findViteConfig, patchViteConfigSource, runInit } from './init.js';
import { openBrowser } from './open-browser.js';
import { detectViteProject, startViteDev } from './vite-dev.js';

export type RunCliDeps = {
  readonly argv: readonly string[];
  readonly cwd: string;
  readonly homeDir: string;
  readonly env: CliEnv;
  readonly stdout: CliStream;
  readonly stderr: CliStream;
  readonly isTTY?: boolean;
  readonly registerSignal?: (signal: 'SIGINT' | 'SIGTERM', handler: () => void) => () => void;
  readonly ensureDaemonFn?: typeof ensureDaemon;
  readonly resolveDaemonBundlePathFn?: typeof resolveDaemonBundlePath;
  readonly resolveInspectorBundlePathFn?: typeof resolveInspectorBundlePath;
  readonly detectViteProjectFn?: typeof detectViteProject;
  readonly startViteDevFn?: typeof startViteDev;
  readonly startGenericDevFn?: typeof startGenericDev;
  readonly detectGenericDevCommandFn?: typeof detectGenericDevCommand;
  readonly openBrowserFn?: typeof openBrowser;
};

const readCliVersion = (): string => {
  try {
    const raw: unknown = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    );
    const version = (raw as { version?: unknown }).version;
    return typeof version === 'string' ? version : '0.0.0';
  } catch {
    return '0.0.0';
  }
};

export const formatHelp = (): string =>
  [
    'Usage: csspicker [dev] [options] [-- <dev-command...>]',
    '       csspicker <project-dir> [options] [-- <dev-command...>]',
    '       csspicker init [--dry-run] [--mode <vite|html>]',
    '',
    'Commands:',
    '  dev           Start the local dev wrapper with /__csspicker/* proxy and script injection',
    '  <project-dir> Patch the Vite config, start the daemon/dev wrapper and open the browser',
    '  init          Patch a Vite config or index.html with the CSSPicker dev snippet',
    '',
    'Options (dev):',
    '  --port <n>         Front dev server port',
    '  --daemon-port <n>  Daemon start port (default 49152)',
    '  --target-port <n>  Upstream port for generic dev command',
    '  --no-open          Do not open the browser',
    '  -- <command...>    Custom dev command to wrap',
    '',
    'Options (init):',
    '  --dry-run          Show what would change without writing files',
    '  --mode <vite|html> Force config target mode',
    '',
    'Other:',
    '  -h, --help         Show this help',
    '  -v, --version      Show version',
    '',
  ].join('\n');

const registerProcessSignal = (signal: 'SIGINT' | 'SIGTERM', handler: () => void): (() => void) => {
  process.on(signal, handler);
  return () => {
    process.off(signal, handler);
  };
};

const waitForDevClose = async (
  handle: DevServerHandle,
  registerSignal: (signal: 'SIGINT' | 'SIGTERM', handler: () => void) => () => void,
): Promise<void> => {
  await new Promise<void>((resolve) => {
    let settled = false;
    const cleanups: Array<() => void> = [];
    const finish = (): void => {
      if (settled) {
        return;
      }
      settled = true;
      for (const cleanup of cleanups) {
        cleanup();
      }
      cleanups.length = 0;
      resolve();
    };
    const onSignal = (): void => {
      void handle
        .close()
        .catch(() => {})
        .finally(finish);
    };
    cleanups.push(registerSignal('SIGINT', onSignal));
    cleanups.push(registerSignal('SIGTERM', onSignal));
    void handle.closed.then(finish, finish);
  });
};

const resolveProjectDir = async (projectDir: string, baseCwd: string): Promise<string> => {
  const resolved = isAbsolute(projectDir) ? resolve(projectDir) : resolve(baseCwd, projectDir);
  let stats;
  try {
    stats = await stat(resolved);
  } catch {
    throw new Error(`Project directory not found: ${resolved}`);
  }
  if (!stats.isDirectory()) {
    throw new Error(`Project path is not a directory: ${resolved}`);
  }
  return resolved;
};

const runDev = async (
  command: Extract<CliCommand, { kind: 'dev' }>,
  deps: RunCliDeps,
): Promise<number> => {
  const ensureDaemonFn = deps.ensureDaemonFn ?? ensureDaemon;
  const resolveDaemonFn = deps.resolveDaemonBundlePathFn ?? resolveDaemonBundlePath;
  const resolveInspectorFn = deps.resolveInspectorBundlePathFn ?? resolveInspectorBundlePath;
  const detectViteFn = deps.detectViteProjectFn ?? detectViteProject;
  const startViteFn = deps.startViteDevFn ?? startViteDev;
  const startGenericFn = deps.startGenericDevFn ?? startGenericDev;
  const detectGenericFn = deps.detectGenericDevCommandFn ?? detectGenericDevCommand;
  const openBrowserFn = deps.openBrowserFn ?? openBrowser;
  const registerSignal = deps.registerSignal ?? registerProcessSignal;

  let devCwd = deps.cwd;
  if (command.projectDir !== undefined) {
    try {
      devCwd = await resolveProjectDir(command.projectDir, deps.cwd);
      const viteConfigPath = await findViteConfig(devCwd);
      if (viteConfigPath === null) {
        deps.stderr.write(
          `[csspicker] No vite.config.* found in ${devCwd}. No files were changed.\n`,
        );
        return 1;
      }
      const source = await readFile(viteConfigPath, 'utf8');
      const patch = patchViteConfigSource(source, directScriptUrl());
      if (patch.unsupported) {
        deps.stderr.write(
          `[csspicker] Could not safely patch ${viteConfigPath}. No files were changed.\n`,
        );
        return 1;
      }
      const initCode = await runInit({
        cwd: devCwd,
        dryRun: false,
        mode: 'vite',
        stdout: deps.stdout,
      });
      if (initCode !== 0) {
        return initCode;
      }
    } catch (error) {
      deps.stderr.write(
        `[csspicker] ${error instanceof Error ? error.message : 'unexpected error'}\n`,
      );
      return 1;
    }
  }

  let handle: DevServerHandle;
  let daemonPort: number;
  try {
    const [bundlePath, inspectorBundlePath] = await Promise.all([
      resolveDaemonFn({ env: deps.env }),
      resolveInspectorFn({ env: deps.env }),
    ]);
    const endpoint = await ensureDaemonFn({
      homeDir: deps.homeDir,
      daemonPort: command.daemonPort,
      env: deps.env,
      bundlePath,
      inspectorBundlePath,
    });
    daemonPort = endpoint.port;
    const proxyTarget = { daemonPort: endpoint.port, token: endpoint.token };
    if (command.devCommand.length > 0) {
      handle = await startGenericFn({
        cwd: devCwd,
        env: deps.env,
        proxyTarget,
        command: command.devCommand,
        ...(command.port === undefined ? {} : { frontPort: command.port }),
        ...(command.targetPort === undefined ? {} : { targetPort: command.targetPort }),
        stdout: deps.stdout,
        stderr: deps.stderr,
      });
    } else if (await detectViteFn(devCwd)) {
      handle = await startViteFn({
        cwd: devCwd,
        proxyTarget,
        ...(command.port === undefined ? {} : { port: command.port }),
      });
    } else {
      const devCommand = await detectGenericFn(devCwd);
      handle = await startGenericFn({
        cwd: devCwd,
        env: deps.env,
        proxyTarget,
        command: devCommand,
        ...(command.port === undefined ? {} : { frontPort: command.port }),
        ...(command.targetPort === undefined ? {} : { targetPort: command.targetPort }),
        stdout: deps.stdout,
        stderr: deps.stderr,
      });
    }
  } catch (error) {
    deps.stderr.write(
      `[csspicker] ${error instanceof Error ? error.message : 'unexpected error'}\n`,
    );
    return 1;
  }

  deps.stdout.write(`CSSPicker ready: ${handle.url}\n`);
  deps.stdout.write(`CSSPicker script: http://127.0.0.1:${daemonPort}/inspector.js\n`);
  if (!command.noOpen) {
    openBrowserFn(handle.url);
  }
  await waitForDevClose(handle, registerSignal);
  return 0;
};

export const runCli = async (deps: RunCliDeps): Promise<number> => {
  let command: CliCommand;
  try {
    command = parseCliArgs(deps.argv, {
      onboardingScript: deps.env.npm_lifecycle_event === 'csspicker',
    });
  } catch (error) {
    if (error instanceof CliUsageError) {
      deps.stderr.write(`[csspicker] ${error.message}\nRun "csspicker --help" for usage.\n`);
      return 2;
    }
    throw error;
  }

  switch (command.kind) {
    case 'help':
      deps.stdout.write(formatHelp());
      return 0;
    case 'version':
      deps.stdout.write(`${readCliVersion()}\n`);
      return 0;
    case 'init':
      return runInit({
        cwd: deps.cwd,
        dryRun: command.dryRun,
        ...(command.mode === undefined ? {} : { mode: command.mode }),
        stdout: deps.stdout,
      });
    case 'dev':
      return runDev(command, deps);
  }
};
