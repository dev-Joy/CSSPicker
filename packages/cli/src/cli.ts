import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { CliUsageError, parseCliArgs, type CliCommand } from './args.js';
import {
  requestApproval,
  type ApprovalPrompt,
  type ChangeSummary,
  type PlannedChange,
} from './approval.js';
import { writeFileAtomic } from './atomic-write.js';
import {
  ensureDaemon,
  resolveDaemonBundlePath,
  resolveInspectorBundlePath,
  resolveMcpBundlePath,
} from './daemon.js';
import type { CliEnv, CliStream, DevServerHandle } from './dev-types.js';
import { checkDevEnvironment, formatEnvironmentFailure, isLoopbackDevHost } from './environment.js';
import { detectGenericDevCommand, startGenericDev } from './generic-dev.js';
import {
  directScriptUrl,
  findViteConfig,
  patchViteConfigSource,
  runInit,
  runUninstall,
} from './init.js';
import {
  formatMcpChangePath,
  formatMcpManualGuidance,
  planMcpAutoSetup,
  resolveMcpCommand,
  type McpPlannedFile,
} from './mcp-clients.js';
import { openBrowser } from './open-browser.js';
import { bindProjectRoot } from './project-root-bind.js';
import { detectViteProject, startViteDev } from './vite-dev.js';

export type RunCliDeps = {
  readonly argv: readonly string[];
  readonly cwd: string;
  readonly homeDir: string;
  readonly env: CliEnv;
  readonly stdout: CliStream;
  readonly stderr: CliStream;
  readonly isTTY?: boolean;
  readonly prompt?: ApprovalPrompt;
  readonly registerSignal?: (signal: 'SIGINT' | 'SIGTERM', handler: () => void) => () => void;
  readonly ensureDaemonFn?: typeof ensureDaemon;
  readonly resolveDaemonBundlePathFn?: typeof resolveDaemonBundlePath;
  readonly resolveInspectorBundlePathFn?: typeof resolveInspectorBundlePath;
  readonly resolveMcpBundlePathFn?: typeof resolveMcpBundlePath;
  readonly spawnFn?: typeof spawn;
  readonly detectViteProjectFn?: typeof detectViteProject;
  readonly startViteDevFn?: typeof startViteDev;
  readonly startGenericDevFn?: typeof startGenericDev;
  readonly detectGenericDevCommandFn?: typeof detectGenericDevCommand;
  readonly openBrowserFn?: typeof openBrowser;
  readonly bindProjectRootFn?: typeof bindProjectRoot;
  readonly writeMcpFileFn?: typeof writeFileAtomic;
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
    'Usage: csspicker [<project-dir>] [options] [-- <dev-command...>]',
    '       csspicker dev [<project-dir>] [options] [-- <dev-command...>]',
    '       csspicker <project-dir> [options] [-- <dev-command...>]',
    '       csspicker init [<project-dir>] [--mode <vite|html>] [--yes] [--dry-run]',
    '       csspicker uninstall [<project-dir>] [--yes] [--dry-run]',
    '       csspicker mcp',
    '       csspicker daemon [args...]',
    '',
    'Commands:',
    '  dev                 Start the local dev wrapper with /__csspicker/* proxy and script injection',
    '  <project-dir>       Patch the Vite config, start the daemon/dev wrapper and open the browser',
    '  init                Patch a Vite config or index.html with the CSSPicker dev snippet',
    '  uninstall           Remove the CSSPicker csspicker:init snippet from the project',
    '  mcp                 Run the CSSPicker MCP server over stdio',
    '  daemon              Run the bundled CSSPicker daemon (internal/debug)',
    '',
    'Options (dev):',
    '  --port <n>          Front dev server port',
    '  --daemon-port <n>   Daemon start port (default 49152)',
    '  --target-port <n>   Upstream port for generic dev command',
    '  --no-open           Do not open the browser',
    '  --no-mcp            Skip automatic MCP client config detection and registration',
    '  --yes               Approve file changes in non-interactive mode',
    '  --dry-run           Show planned changes without writing files or starting servers',
    '  -- <command...>     Custom dev command to wrap',
    '  MCP configs for OpenCode, Claude Code, Codex, and Antigravity are detected and registered automatically; if detection or writing fails, manual setup guidance is printed (see README §5.3).',
    '',
    'Options (init / uninstall):',
    '  --yes               Approve file changes in non-interactive mode',
    '  --dry-run           Show what would change without writing files',
    '  --mode <vite|html>  Force config target mode (init only)',
    '',
    'Other:',
    '  -h, --help          Show this help',
    '  -v, --version       Show version',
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
  const bindProjectRootFn = deps.bindProjectRootFn ?? bindProjectRoot;
  const registerSignal = deps.registerSignal ?? registerProcessSignal;

  let targetDir = deps.cwd;
  if (command.projectDir !== undefined) {
    try {
      targetDir = await resolveProjectDir(command.projectDir, deps.cwd);
    } catch (error) {
      deps.stderr.write(
        `[csspicker] ${error instanceof Error ? error.message : 'unexpected error'}\n`,
      );
      return 1;
    }
  }

  let pendingPatch: { readonly configPath: string; readonly nextSource: string } | null = null;
  let viteConfigPath: string | null = null;
  let hasViteConfig = false;
  let viteSource: string | undefined;
  const changes: PlannedChange[] = [];
  let alreadyInitialized = false;

  try {
    viteConfigPath = await findViteConfig(targetDir);
    if (command.patchConfig) {
      if (viteConfigPath === null) {
        deps.stderr.write(
          `[csspicker] No vite.config.* found in ${targetDir}. No files were changed.\n`,
        );
        return 1;
      }
      const source = await readFile(viteConfigPath, 'utf8');
      hasViteConfig = true;
      viteSource = source;
      const patch = patchViteConfigSource(source, directScriptUrl());
      if (patch.unsupported) {
        deps.stderr.write(
          `[csspicker] Could not safely patch ${viteConfigPath}. No files were changed.\n`,
        );
        return 1;
      }
      if (patch.changed) {
        pendingPatch = { configPath: viteConfigPath, nextSource: patch.source };
        changes.push({ file: relative(targetDir, viteConfigPath), action: 'patch' });
      } else {
        alreadyInitialized = true;
        changes.push({
          file: relative(targetDir, viteConfigPath),
          action: 'none',
          detail: 'already initialized',
        });
      }
    } else if (viteConfigPath !== null) {
      hasViteConfig = true;
      viteSource = await readFile(viteConfigPath, 'utf8');
    }
  } catch (error) {
    deps.stderr.write(
      `[csspicker] ${error instanceof Error ? error.message : 'unexpected error'}\n`,
    );
    return 1;
  }

  const plannedUrl = `http://localhost:${command.port ?? 5173}/`;
  const envResult = checkDevEnvironment({
    env: deps.env,
    targetDir,
    hasViteConfig,
    ...(viteSource === undefined ? {} : { viteSource }),
    plannedUrl,
  });
  if (!envResult.ok) {
    deps.stderr.write(formatEnvironmentFailure(envResult.conditions));
    return 1;
  }

  if (alreadyInitialized && viteConfigPath !== null) {
    deps.stdout.write(`[csspicker] already initialized: ${viteConfigPath}\n`);
  }

  const mcpWriteFiles: McpPlannedFile[] = [];
  if (!command.noMcp) {
    const mcpPlan = await planMcpAutoSetup({
      cwd: targetDir,
      homeDir: deps.homeDir,
      env: deps.env,
    });
    const emittedNotices = new Set<string>();
    for (const notice of mcpPlan.notices) {
      if (emittedNotices.has(notice)) {
        continue;
      }
      emittedNotices.add(notice);
      deps.stderr.write(notice.endsWith('\n') ? notice : `${notice}\n`);
    }
    if (mcpPlan.manualGuidance) {
      deps.stderr.write(formatMcpManualGuidance(resolveMcpCommand()));
    }
    for (const planned of mcpPlan.files) {
      const action =
        planned.action === 'none' ? 'none' : planned.action === 'remove' ? 'remove' : 'patch';
      changes.push({
        file: formatMcpChangePath(planned.file, targetDir, deps.homeDir),
        action,
        detail: planned.detail,
      });
      if (planned.action !== 'none' && planned.nextSource !== undefined) {
        mcpWriteFiles.push(planned);
      }
    }
  }

  const summary: ChangeSummary = {
    targetDir,
    homeDir: deps.homeDir,
    changes,
    environment: envResult.environment,
    conditions: envResult.conditions,
  };
  const approval = await requestApproval({
    summary,
    yes: command.yes,
    dryRun: command.dryRun,
    isTTY: deps.isTTY === true,
    stdout: deps.stdout,
    stderr: deps.stderr,
    ...(deps.prompt === undefined ? {} : { prompt: deps.prompt }),
  });
  if (!approval.proceed) {
    return approval.exitCode;
  }

  if (pendingPatch !== null) {
    await writeFile(pendingPatch.configPath, pendingPatch.nextSource, 'utf8');
    deps.stdout.write(`[csspicker] patched ${pendingPatch.configPath}\n`);
  }

  const writeMcpFile = deps.writeMcpFileFn ?? writeFileAtomic;
  for (const planned of mcpWriteFiles) {
    if (planned.nextSource === undefined) {
      continue;
    }
    const displayPath = formatMcpChangePath(planned.file, targetDir, deps.homeDir);
    try {
      await writeMcpFile(planned.file, planned.nextSource, {
        backup: planned.backup,
        createParent: planned.scope === 'project',
      });
      deps.stdout.write(`[csspicker] updated MCP config ${displayPath}\n`);
    } catch {
      deps.stderr.write(
        `[csspicker] Could not write MCP config ${displayPath}; leaving it unchanged and continuing.\n`,
      );
      deps.stderr.write(formatMcpManualGuidance(resolveMcpCommand()));
    }
  }

  let handle: DevServerHandle;
  let daemonPort: number;
  let daemonToken = '';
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
    daemonToken = endpoint.token;
    const proxyTarget = { daemonPort: endpoint.port, token: endpoint.token };
    if (command.devCommand.length > 0) {
      handle = await startGenericFn({
        cwd: targetDir,
        env: deps.env,
        proxyTarget,
        command: command.devCommand,
        ...(command.port === undefined ? {} : { frontPort: command.port }),
        ...(command.targetPort === undefined ? {} : { targetPort: command.targetPort }),
        stdout: deps.stdout,
        stderr: deps.stderr,
      });
    } else if (await detectViteFn(targetDir)) {
      handle = await startViteFn({
        cwd: targetDir,
        proxyTarget,
        ...(command.port === undefined ? {} : { port: command.port }),
      });
    } else {
      const devCommand = await detectGenericFn(targetDir);
      handle = await startGenericFn({
        cwd: targetDir,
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

  let startedHostname: string | null = null;
  try {
    startedHostname = new URL(handle.url).hostname;
  } catch {
    startedHostname = null;
  }
  if (startedHostname === null || !isLoopbackDevHost(startedHostname)) {
    try {
      await handle.close();
    } catch {
      // ignore close failure while rejecting a non-loopback dev URL
    }
    deps.stderr.write(
      formatEnvironmentFailure([
        {
          id: 'dev-host',
          label: 'Dev URL host',
          passed: false,
          detail: `dev server URL host must be localhost, 127.0.0.1, or [::1] (got ${startedHostname ?? handle.url})`,
        },
      ]),
    );
    return 1;
  }

  try {
    const bindResult = await bindProjectRootFn({
      daemonPort,
      token: daemonToken,
      origin: handle.url,
      projectRoot: targetDir,
    });
    if (!bindResult.ok) {
      deps.stderr.write(
        `[csspicker] Could not pin project root ${targetDir} for ${handle.url}: ${bindResult.message}\n`,
      );
    }
  } catch {
    deps.stderr.write(
      `[csspicker] Could not pin project root ${targetDir} for ${handle.url}: unexpected error\n`,
    );
  }

  deps.stdout.write(`CSSPicker ready: ${handle.url}\n`);
  deps.stdout.write(`CSSPicker script: http://127.0.0.1:${daemonPort}/inspector.js\n`);
  if (!command.noOpen) {
    openBrowserFn(handle.url);
  }
  await waitForDevClose(handle, registerSignal);
  return 0;
};

const spawnBundledNode = (
  spawnFn: typeof spawn,
  bundlePath: string,
  args: readonly string[],
): Promise<number> =>
  new Promise((resolve, reject) => {
    let child: ChildProcess;
    try {
      child = spawnFn(process.execPath, [bundlePath, ...args], { stdio: 'inherit' });
    } catch (error) {
      reject(error instanceof Error ? error : new Error('spawn failed'));
      return;
    }
    child.once('error', (error) => reject(error));
    child.once('exit', (code, signal) => {
      if (typeof code === 'number') {
        resolve(code);
      } else {
        resolve(signal === null ? 0 : 1);
      }
    });
  });

const resolveTargetDir = async (
  projectDir: string | undefined,
  deps: RunCliDeps,
): Promise<{ targetDir: string } | { exitCode: number }> => {
  if (projectDir === undefined) {
    return { targetDir: deps.cwd };
  }
  try {
    return { targetDir: await resolveProjectDir(projectDir, deps.cwd) };
  } catch (error) {
    deps.stderr.write(
      `[csspicker] ${error instanceof Error ? error.message : 'unexpected error'}\n`,
    );
    return { exitCode: 1 };
  }
};

export const runCli = async (deps: RunCliDeps): Promise<number> => {
  let command: CliCommand;
  try {
    command = parseCliArgs(deps.argv);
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
    case 'init': {
      const target = await resolveTargetDir(command.projectDir, deps);
      if ('exitCode' in target) {
        return target.exitCode;
      }
      return runInit({
        cwd: target.targetDir,
        dryRun: command.dryRun,
        yes: command.yes,
        isTTY: deps.isTTY === true,
        ...(command.mode === undefined ? {} : { mode: command.mode }),
        stdout: deps.stdout,
        stderr: deps.stderr,
        ...(deps.prompt === undefined ? {} : { prompt: deps.prompt }),
      });
    }
    case 'uninstall': {
      const target = await resolveTargetDir(command.projectDir, deps);
      if ('exitCode' in target) {
        return target.exitCode;
      }
      return runUninstall({
        cwd: target.targetDir,
        homeDir: deps.homeDir,
        dryRun: command.dryRun,
        yes: command.yes,
        isTTY: deps.isTTY === true,
        stdout: deps.stdout,
        stderr: deps.stderr,
        ...(deps.prompt === undefined ? {} : { prompt: deps.prompt }),
      });
    }
    case 'mcp': {
      try {
        const bundlePath = await (deps.resolveMcpBundlePathFn ?? resolveMcpBundlePath)({
          env: deps.env,
        });
        return await spawnBundledNode(deps.spawnFn ?? spawn, bundlePath, []);
      } catch (error) {
        deps.stderr.write(
          `[csspicker] ${error instanceof Error ? error.message : 'unexpected error'}\n`,
        );
        return 1;
      }
    }
    case 'daemon': {
      try {
        const bundlePath = await (deps.resolveDaemonBundlePathFn ?? resolveDaemonBundlePath)({
          env: deps.env,
        });
        return await spawnBundledNode(deps.spawnFn ?? spawn, bundlePath, command.daemonArgs);
      } catch (error) {
        deps.stderr.write(
          `[csspicker] ${error instanceof Error ? error.message : 'unexpected error'}\n`,
        );
        return 1;
      }
    }
    case 'dev':
      return runDev(command, deps);
  }
};
