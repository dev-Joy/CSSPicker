import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PAIRING_TOKEN_FILE_NAME, RUNTIME_DIR_NAME, RUNTIME_FILE_NAME } from '@csspicker/shared';
import { runCli, type RunCliDeps } from './cli.js';
import { bindProjectRoot } from './project-root-bind.js';
import { createCapture, type Capture } from './testing/helpers.js';

const tempDirs: string[] = [];
const makeTemp = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'csspicker-cli-run-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const baseDeps = (
  overrides: Partial<RunCliDeps> & { stdout?: Capture; stderr?: Capture } = {},
): RunCliDeps & { stdout: Capture; stderr: Capture } => ({
  argv: [],
  cwd: '/tmp/project',
  homeDir: '/tmp/home',
  env: {},
  bindProjectRootFn: vi.fn(async () => ({ ok: true as const })),
  ...overrides,
  stdout: overrides.stdout ?? createCapture(),
  stderr: overrides.stderr ?? createCapture(),
});

const fakeDevHandle = (url = 'http://localhost:5173/', pending = false) => {
  let resolveClosed: () => void = () => {};
  const closed = new Promise<void>((resolve) => {
    resolveClosed = resolve;
    if (!pending) {
      resolve();
    }
  });
  const close = vi.fn(async () => {
    resolveClosed();
  });
  return { port: 5173, url, closed, close, resolveClosed };
};

const createFakeChild = () => {
  const child = new EventEmitter() as EventEmitter & {
    once: EventEmitter['once'];
  };
  return child;
};

describe('runCli', () => {
  it('prints help and version with exit code 0', async () => {
    const help = baseDeps({ argv: ['--help'] });
    expect(await runCli(help)).toBe(0);
    const text = help.stdout.text();
    expect(text).toContain('Usage: csspicker');
    expect(text).toContain('csspicker <project-dir>');
    expect(text).toContain('csspicker init');
    expect(text).toContain('csspicker uninstall');
    expect(text).toContain('csspicker mcp');
    expect(text).toContain('csspicker daemon');
    expect(text).toContain('--yes');
    expect(text).toContain('--dry-run');
    expect(text).toContain('--no-open');
    expect(text).toContain('--no-mcp');
    expect(text).toContain('README §5.3');
    expect(text).toContain('--mode');
    expect(text).toContain('--port');
    expect(text).toContain('--daemon-port');
    expect(text).toContain('--target-port');
    expect(text).toContain('-- <dev-command...>');
    expect(text).toContain('-h, --help');
    expect(text).toContain('-v, --version');

    const version = baseDeps({ argv: ['--version'] });
    expect(await runCli(version)).toBe(0);
    expect(version.stdout.text()).toMatch(/^\d+\.\d+\.\d+\n$/);
  });

  it('returns exit code 2 for usage errors and rejects --force', async () => {
    const deps = baseDeps({ argv: ['--bad-flag'] });
    expect(await runCli(deps)).toBe(2);
    expect(deps.stderr.text()).toContain('unknown option: --bad-flag');

    const force = baseDeps({ argv: ['--force'] });
    expect(await runCli(force)).toBe(2);
    expect(force.stderr.text()).toContain('unknown option: --force');

    const mcpExtra = baseDeps({ argv: ['mcp', 'extra'] });
    expect(await runCli(mcpExtra)).toBe(2);
  });

  it('dispatches init with approval, --yes, --dry-run and prompt refusal', async () => {
    const dir = await makeTemp();
    const configPath = join(dir, 'vite.config.ts');
    const source = "import { defineConfig } from 'vite';\nexport default defineConfig({});\n";
    await writeFile(configPath, source, 'utf8');

    const dry = baseDeps({ argv: ['init', '--dry-run'], cwd: dir });
    expect(await runCli(dry)).toBe(0);
    expect(dry.stdout.text()).toContain('dry-run');
    expect(await readFile(configPath, 'utf8')).toBe(source);

    const refused = baseDeps({ argv: ['init'], cwd: dir });
    expect(await runCli(refused)).toBe(1);
    expect(refused.stderr.text()).toContain('Refusing to modify files without approval');
    expect(await readFile(configPath, 'utf8')).toBe(source);

    const cancelled = baseDeps({
      argv: ['init'],
      cwd: dir,
      isTTY: true,
      prompt: async () => 'n',
    });
    expect(await runCli(cancelled)).toBe(1);
    expect(cancelled.stderr.text()).toContain('Cancelled. No files were changed.');
    expect(await readFile(configPath, 'utf8')).toBe(source);

    const run = baseDeps({ argv: ['init', '--yes'], cwd: dir });
    expect(await runCli(run)).toBe(0);
    expect(await readFile(configPath, 'utf8')).toContain('csspicker:init');

    const again = baseDeps({ argv: ['init', '--yes'], cwd: dir });
    expect(await runCli(again)).toBe(0);
    expect(again.stdout.text()).toContain(`target: ${dir}`);
    expect(again.stdout.text()).toContain('changes: vite.config.ts (none) - already initialized');
    expect(again.stdout.text()).toContain('environment: mode=vite');
    expect(again.stdout.text()).toContain('conditions: n/a (not a dev path)');
  });

  it('dispatches init to a positional project directory', async () => {
    const dir = await makeTemp();
    const configPath = join(dir, 'vite.config.ts');
    await writeFile(configPath, 'export default { plugins: [] };\n', 'utf8');
    const parent = await makeTemp();
    const rel = relative(parent, dir);
    const deps = baseDeps({ argv: ['init', rel, '--yes'], cwd: parent });
    expect(await runCli(deps)).toBe(0);
    expect(await readFile(configPath, 'utf8')).toContain('csspicker:init');
  });

  it('starts the Vite wrapper path with the default daemon port and never prints the token', async () => {
    const handle = fakeDevHandle();
    const token = 'secret-master-token-value';
    const ensureDaemonFn = vi.fn(async () => ({ port: 49200, token, reused: false }));
    const resolveDaemonBundlePathFn = vi.fn(async () => '/fake/daemon.js');
    const resolveInspectorBundlePathFn = vi.fn(async () => '/fake/inspector.iife.js');
    const detectViteProjectFn = vi.fn(async () => true);
    const startViteDevFn = vi.fn(async () => handle);
    const startGenericDevFn = vi.fn();
    const openBrowserFn = vi.fn();
    const deps = baseDeps({
      argv: ['dev'],
      ensureDaemonFn: ensureDaemonFn as unknown as RunCliDeps['ensureDaemonFn'],
      resolveDaemonBundlePathFn:
        resolveDaemonBundlePathFn as unknown as RunCliDeps['resolveDaemonBundlePathFn'],
      resolveInspectorBundlePathFn:
        resolveInspectorBundlePathFn as unknown as RunCliDeps['resolveInspectorBundlePathFn'],
      detectViteProjectFn: detectViteProjectFn as unknown as RunCliDeps['detectViteProjectFn'],
      startViteDevFn: startViteDevFn as unknown as RunCliDeps['startViteDevFn'],
      startGenericDevFn: startGenericDevFn as unknown as RunCliDeps['startGenericDevFn'],
      openBrowserFn: openBrowserFn as unknown as RunCliDeps['openBrowserFn'],
    });

    expect(await runCli(deps)).toBe(0);
    expect(ensureDaemonFn).toHaveBeenCalledWith(
      expect.objectContaining({
        daemonPort: 49152,
        bundlePath: '/fake/daemon.js',
        inspectorBundlePath: '/fake/inspector.iife.js',
      }),
    );
    expect(startViteDevFn).toHaveBeenCalledWith(
      expect.objectContaining({
        cwd: '/tmp/project',
        proxyTarget: { daemonPort: 49200, token },
      }),
    );
    expect(startGenericDevFn).not.toHaveBeenCalled();
    expect(openBrowserFn).toHaveBeenCalledWith('http://localhost:5173/');
    expect(deps.stdout.text()).toContain('CSSPicker ready: http://localhost:5173/');
    expect(deps.stdout.text()).toContain('CSSPicker script: http://127.0.0.1:49200/inspector.js');
    expect(deps.stdout.text()).not.toContain(token);
    expect(deps.stderr.text()).not.toContain(token);
    expect(handle.close).not.toHaveBeenCalled();
  });

  it('routes an explicit dev command to the generic wrapper and honors --no-open', async () => {
    const handle = fakeDevHandle('http://localhost:4000/');
    const ensureDaemonFn = vi.fn(async () => ({
      port: 49152,
      token: 'another-secret-token',
      reused: true,
    }));
    const startGenericDevFn = vi.fn(async () => handle);
    const startViteDevFn = vi.fn();
    const openBrowserFn = vi.fn();
    const deps = baseDeps({
      argv: [
        'dev',
        '--port',
        '4000',
        '--target-port',
        '5000',
        '--no-open',
        '--',
        'npm',
        'run',
        'dev',
      ],
      resolveDaemonBundlePathFn: vi.fn(async () => '/fake/daemon.js') as never,
      resolveInspectorBundlePathFn: vi.fn(async () => '/fake/inspector.iife.js') as never,
      ensureDaemonFn: ensureDaemonFn as unknown as RunCliDeps['ensureDaemonFn'],
      startGenericDevFn: startGenericDevFn as unknown as RunCliDeps['startGenericDevFn'],
      startViteDevFn: startViteDevFn as unknown as RunCliDeps['startViteDevFn'],
      openBrowserFn: openBrowserFn as unknown as RunCliDeps['openBrowserFn'],
    });
    expect(await runCli(deps)).toBe(0);
    expect(startGenericDevFn).toHaveBeenCalledWith(
      expect.objectContaining({
        command: ['npm', 'run', 'dev'],
        frontPort: 4000,
        targetPort: 5000,
      }),
    );
    expect(startViteDevFn).not.toHaveBeenCalled();
    expect(openBrowserFn).not.toHaveBeenCalled();
    expect(deps.stdout.text()).not.toContain('another-secret-token');
  });

  it('closes the dev server on SIGINT', async () => {
    const handle = fakeDevHandle('http://localhost:5173/', true);
    const handlers = new Map<string, () => void>();
    const registerSignal = (signal: 'SIGINT' | 'SIGTERM', handler: () => void): (() => void) => {
      handlers.set(signal, handler);
      return () => handlers.delete(signal);
    };
    const deps = baseDeps({
      argv: ['dev', '--no-open', '--no-mcp'],
      registerSignal,
      resolveDaemonBundlePathFn: vi.fn(async () => '/fake/daemon.js') as never,
      resolveInspectorBundlePathFn: vi.fn(async () => '/fake/inspector.iife.js') as never,
      ensureDaemonFn: vi.fn(async () => ({
        port: 49152,
        token: 'signal-secret-token',
        reused: true,
      })) as never,
      detectViteProjectFn: vi.fn(async () => true) as never,
      startViteDevFn: vi.fn(async () => handle) as never,
      openBrowserFn: vi.fn() as never,
    });
    const running = runCli(deps);
    for (let attempt = 0; attempt < 100 && !handlers.has('SIGINT'); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(handlers.has('SIGINT')).toBe(true);
    handlers.get('SIGINT')?.();
    expect(await running).toBe(0);
    expect(handle.close).toHaveBeenCalled();
  });

  it('reports startup errors without leaking a token', async () => {
    const deps = baseDeps({
      argv: ['dev'],
      resolveDaemonBundlePathFn: vi.fn(async () => '/fake/daemon.js') as never,
      resolveInspectorBundlePathFn: vi.fn(async () => '/fake/inspector.iife.js') as never,
      ensureDaemonFn: vi.fn(async () => {
        throw new Error('daemon failed to start');
      }) as never,
    });
    expect(await runCli(deps)).toBe(1);
    expect(deps.stderr.text()).toContain('daemon failed to start');
  });
});

const VITE_CONFIG_SOURCE = 'export default { plugins: [] };\n';
const INDEX_HTML_SOURCE = '<!doctype html><html><head></head><body>ok</body></html>\n';

const makeViteProject = async (
  configSource: string = VITE_CONFIG_SOURCE,
): Promise<{ dir: string; configPath: string; indexPath: string }> => {
  const dir = await makeTemp();
  const configPath = join(dir, 'vite.config.ts');
  const indexPath = join(dir, 'index.html');
  await writeFile(configPath, configSource, 'utf8');
  await writeFile(indexPath, INDEX_HTML_SOURCE, 'utf8');
  return { dir, configPath, indexPath };
};

const onboardingDeps = (
  argv: readonly string[],
  overrides: Partial<RunCliDeps> & { stdout?: Capture; stderr?: Capture } = {},
): {
  deps: RunCliDeps & { stdout: Capture; stderr: Capture };
  ensureDaemonFn: ReturnType<typeof vi.fn>;
  detectViteProjectFn: ReturnType<typeof vi.fn>;
  startViteDevFn: ReturnType<typeof vi.fn>;
  startGenericDevFn: ReturnType<typeof vi.fn>;
  openBrowserFn: ReturnType<typeof vi.fn>;
} => {
  const handle = fakeDevHandle('http://localhost:5173/');
  const ensureDaemonFn = vi.fn(async () => ({
    port: 49152,
    token: 'onboarding-secret-token',
    reused: false,
  }));
  const detectViteProjectFn = vi.fn(async () => true);
  const startViteDevFn = vi.fn(async () => handle);
  const startGenericDevFn = vi.fn(async () => handle);
  const openBrowserFn = vi.fn();
  const deps = baseDeps({
    argv,
    ...overrides,
    resolveDaemonBundlePathFn: vi.fn(async () => '/fake/daemon.js') as never,
    resolveInspectorBundlePathFn: vi.fn(async () => '/fake/inspector.iife.js') as never,
    ensureDaemonFn: ensureDaemonFn as unknown as RunCliDeps['ensureDaemonFn'],
    detectViteProjectFn: detectViteProjectFn as unknown as RunCliDeps['detectViteProjectFn'],
    startViteDevFn: startViteDevFn as unknown as RunCliDeps['startViteDevFn'],
    startGenericDevFn: startGenericDevFn as unknown as RunCliDeps['startGenericDevFn'],
    openBrowserFn: openBrowserFn as unknown as RunCliDeps['openBrowserFn'],
  });
  return {
    deps,
    ensureDaemonFn,
    detectViteProjectFn,
    startViteDevFn,
    startGenericDevFn,
    openBrowserFn,
  };
};

describe('runCli one-step <project-dir>', () => {
  it('patches vite.config, starts dev from the target dir and honors --no-open (relative path)', async () => {
    const { dir, configPath, indexPath } = await makeViteProject();
    const parent = await makeTemp();
    const rel = relative(parent, dir);
    const { deps, detectViteProjectFn, startViteDevFn, openBrowserFn } = onboardingDeps(
      [rel, '--yes', '--no-open'],
      { cwd: parent },
    );
    expect(await runCli(deps)).toBe(0);
    expect(openBrowserFn).not.toHaveBeenCalled();
    expect(detectViteProjectFn).toHaveBeenCalledWith(dir);
    expect(startViteDevFn).toHaveBeenCalledWith(
      expect.objectContaining({
        cwd: dir,
        proxyTarget: { daemonPort: 49152, token: 'onboarding-secret-token' },
      }),
    );
    expect(await readFile(configPath, 'utf8')).toContain('csspicker:init');
    expect(await readFile(indexPath, 'utf8')).toBe(INDEX_HTML_SOURCE);
    expect(deps.stdout.text()).toContain(`CSSPicker ready: http://localhost:5173/`);
    expect(deps.stdout.text()).toContain('CSSPicker script: http://127.0.0.1:49152/inspector.js');
    expect(deps.stdout.text()).not.toContain('onboarding-secret-token');
    expect(deps.stderr.text()).not.toContain('onboarding-secret-token');
  });

  it('accepts an absolute project directory and opens the browser URL', async () => {
    const { dir, configPath, indexPath } = await makeViteProject();
    const { deps, startViteDevFn, openBrowserFn } = onboardingDeps([dir, '--yes']);
    expect(await runCli(deps)).toBe(0);
    expect(startViteDevFn).toHaveBeenCalledWith(expect.objectContaining({ cwd: dir }));
    expect(openBrowserFn).toHaveBeenCalledWith('http://localhost:5173/');
    expect(await readFile(configPath, 'utf8')).toContain('__csspickerDevInject()');
    expect(await readFile(indexPath, 'utf8')).toBe(INDEX_HTML_SOURCE);
    expect(deps.stdout.text()).not.toContain('onboarding-secret-token');
    expect(deps.stderr.text()).not.toContain('onboarding-secret-token');
  });

  it('runs one-step from cwd when invoked with no project directory', async () => {
    const { dir, configPath } = await makeViteProject();
    const { deps, startViteDevFn, openBrowserFn } = onboardingDeps(['--yes', '--no-open'], {
      cwd: dir,
      env: { npm_lifecycle_event: 'csspicker' },
    });
    expect(await runCli(deps)).toBe(0);
    expect(startViteDevFn).toHaveBeenCalledWith(expect.objectContaining({ cwd: dir }));
    expect(openBrowserFn).not.toHaveBeenCalled();
    expect(await readFile(configPath, 'utf8')).toContain('csspicker:init');
  });

  it('is idempotent on repeated runs (vite.config diff 0)', async () => {
    const { dir, configPath } = await makeViteProject();
    const first = onboardingDeps([dir, '--yes', '--no-open']);
    expect(await runCli(first.deps)).toBe(0);
    const afterFirst = await readFile(configPath, 'utf8');
    expect(afterFirst).toContain('csspicker:init');

    const second = onboardingDeps([dir, '--yes', '--no-open']);
    expect(await runCli(second.deps)).toBe(0);
    expect(await readFile(configPath, 'utf8')).toBe(afterFirst);
    expect(second.deps.stdout.text()).toContain('already initialized');
  });

  it('refuses non-interactive patching without --yes and leaves files untouched', async () => {
    const { dir, configPath } = await makeViteProject();
    const bindProjectRootFn = vi.fn(async () => ({ ok: true as const }));
    const { deps, ensureDaemonFn, startViteDevFn, openBrowserFn } = onboardingDeps(
      [dir, '--no-open'],
      { bindProjectRootFn: bindProjectRootFn as never },
    );
    expect(await runCli(deps)).toBe(1);
    expect(deps.stdout.text()).toContain(`target: ${dir}`);
    expect(deps.stdout.text()).toContain('changes: vite.config.ts (patch)');
    expect(deps.stdout.text()).toContain('environment:');
    expect(deps.stdout.text()).toContain('conditions: dev-host: pass');
    expect(deps.stderr.text()).toContain(
      'Refusing to modify files without approval in non-interactive mode. Re-run with --yes or --dry-run.',
    );
    expect(await readFile(configPath, 'utf8')).toBe(VITE_CONFIG_SOURCE);
    expect(ensureDaemonFn).not.toHaveBeenCalled();
    expect(startViteDevFn).not.toHaveBeenCalled();
    expect(openBrowserFn).not.toHaveBeenCalled();
    expect(bindProjectRootFn).not.toHaveBeenCalled();
  });

  it('supports --dry-run without writing files or starting servers', async () => {
    const { dir, configPath } = await makeViteProject();
    const bindProjectRootFn = vi.fn(async () => ({ ok: true as const }));
    const { deps, ensureDaemonFn, startViteDevFn, openBrowserFn } = onboardingDeps(
      [dir, '--dry-run', '--no-open'],
      { bindProjectRootFn: bindProjectRootFn as never },
    );
    expect(await runCli(deps)).toBe(0);
    expect(deps.stdout.text()).toContain('changes: vite.config.ts (patch)');
    expect(deps.stdout.text()).toContain('[csspicker] dry-run: no files changed.');
    expect(await readFile(configPath, 'utf8')).toBe(VITE_CONFIG_SOURCE);
    expect(ensureDaemonFn).not.toHaveBeenCalled();
    expect(startViteDevFn).not.toHaveBeenCalled();
    expect(openBrowserFn).not.toHaveBeenCalled();
    expect(bindProjectRootFn).not.toHaveBeenCalled();
  });

  it('uses TTY y/N approval', async () => {
    const { dir, configPath } = await makeViteProject();
    const cancelled = onboardingDeps([dir, '--no-open'], {
      isTTY: true,
      prompt: async () => 'n',
    });
    expect(await runCli(cancelled.deps)).toBe(1);
    expect(cancelled.deps.stderr.text()).toContain('Cancelled. No files were changed.');
    expect(await readFile(configPath, 'utf8')).toBe(VITE_CONFIG_SOURCE);
    expect(cancelled.ensureDaemonFn).not.toHaveBeenCalled();

    const accepted = onboardingDeps([dir, '--no-open'], {
      isTTY: true,
      prompt: async () => 'y',
    });
    expect(await runCli(accepted.deps)).toBe(0);
    expect(await readFile(configPath, 'utf8')).toContain('csspicker:init');
    expect(accepted.ensureDaemonFn).toHaveBeenCalled();
  });

  it('fails the dev environment check for NODE_ENV=production before changing files', async () => {
    const { dir, configPath } = await makeViteProject();
    const { deps, ensureDaemonFn, startViteDevFn } = onboardingDeps([dir, '--yes', '--no-open'], {
      env: { NODE_ENV: 'production' },
    });
    expect(await runCli(deps)).toBe(1);
    expect(deps.stderr.text()).toContain('[csspicker] Environment check failed:');
    expect(deps.stderr.text()).toContain('- node-env:');
    expect(await readFile(configPath, 'utf8')).toBe(VITE_CONFIG_SOURCE);
    expect(ensureDaemonFn).not.toHaveBeenCalled();
    expect(startViteDevFn).not.toHaveBeenCalled();
  });

  it('fails when the started dev server URL host is not loopback and closes it', async () => {
    const { dir } = await makeViteProject();
    const handle = fakeDevHandle('http://0.0.0.0:5173/');
    const ensureDaemonFn = vi.fn(async () => ({
      port: 49152,
      token: 'token-value',
      reused: false,
    }));
    const bindProjectRootFn = vi.fn(async () => ({ ok: true as const }));
    const openBrowserFn = vi.fn();
    const deps = baseDeps({
      argv: [dir, '--yes', '--no-open'],
      resolveDaemonBundlePathFn: vi.fn(async () => '/fake/daemon.js') as never,
      resolveInspectorBundlePathFn: vi.fn(async () => '/fake/inspector.iife.js') as never,
      ensureDaemonFn: ensureDaemonFn as never,
      detectViteProjectFn: vi.fn(async () => true) as never,
      startViteDevFn: vi.fn(async () => handle) as never,
      startGenericDevFn: vi.fn() as never,
      bindProjectRootFn: bindProjectRootFn as never,
      openBrowserFn: openBrowserFn as never,
    });
    expect(await runCli(deps)).toBe(1);
    expect(handle.close).toHaveBeenCalled();
    expect(deps.stderr.text()).toContain('[csspicker] Environment check failed:');
    expect(deps.stderr.text()).toContain('- dev-host:');
    expect(deps.stdout.text()).not.toContain('CSSPicker ready');
    expect(openBrowserFn).not.toHaveBeenCalled();
    expect(bindProjectRootFn).not.toHaveBeenCalled();
  });

  it('routes an explicit -- dev command to the generic wrapper from the target dir', async () => {
    const { dir, configPath } = await makeViteProject();
    const { deps, startGenericDevFn, startViteDevFn, detectViteProjectFn } = onboardingDeps([
      dir,
      '--yes',
      '--no-open',
      '--',
      'npm',
      'run',
      'dev',
    ]);
    expect(await runCli(deps)).toBe(0);
    expect(startGenericDevFn).toHaveBeenCalledWith(
      expect.objectContaining({ cwd: dir, command: ['npm', 'run', 'dev'] }),
    );
    expect(startViteDevFn).not.toHaveBeenCalled();
    expect(detectViteProjectFn).not.toHaveBeenCalled();
    expect(await readFile(configPath, 'utf8')).toContain('csspicker:init');
  });

  it('fails with exit code 1 when the project directory does not exist', async () => {
    const parent = await makeTemp();
    const { deps, ensureDaemonFn } = onboardingDeps(['missing-project', '--yes'], {
      cwd: parent,
    });
    expect(await runCli(deps)).toBe(1);
    expect(deps.stderr.text()).toContain('Project directory not found:');
    expect(ensureDaemonFn).not.toHaveBeenCalled();
  });

  it('fails with exit code 1 without touching index.html when vite.config.* is missing', async () => {
    const dir = await makeTemp();
    const indexPath = join(dir, 'index.html');
    await writeFile(indexPath, INDEX_HTML_SOURCE, 'utf8');
    const { deps, ensureDaemonFn, startViteDevFn } = onboardingDeps([dir, '--yes', '--no-open']);
    expect(await runCli(deps)).toBe(1);
    expect(deps.stderr.text()).toContain('No vite.config.* found');
    expect(deps.stderr.text()).toContain('No files were changed.');
    expect(await readFile(indexPath, 'utf8')).toBe(INDEX_HTML_SOURCE);
    expect(ensureDaemonFn).not.toHaveBeenCalled();
    expect(startViteDevFn).not.toHaveBeenCalled();
  });

  it('fails with exit code 1 when the vite config cannot be safely patched', async () => {
    const original = 'export default createCustomConfig();\n';
    const { dir, configPath } = await makeViteProject(original);
    const { deps, ensureDaemonFn } = onboardingDeps([dir, '--yes', '--no-open']);
    expect(await runCli(deps)).toBe(1);
    expect(deps.stderr.text()).toContain('Could not safely patch');
    expect(deps.stderr.text()).toContain('No files were changed.');
    expect(await readFile(configPath, 'utf8')).toBe(original);
    expect(ensureDaemonFn).not.toHaveBeenCalled();
  });

  it('reports daemon startup failures with exit code 1 and no token leakage', async () => {
    const { dir } = await makeViteProject();
    const handle = fakeDevHandle('http://localhost:5173/');
    const ensureDaemonFn = vi.fn(async () => {
      throw new Error('daemon failed to start with secret-master-token-value');
    });
    const deps = baseDeps({
      argv: [dir, '--yes', '--no-open'],
      resolveDaemonBundlePathFn: vi.fn(async () => '/fake/daemon.js') as never,
      resolveInspectorBundlePathFn: vi.fn(async () => '/fake/inspector.iife.js') as never,
      ensureDaemonFn: ensureDaemonFn as unknown as RunCliDeps['ensureDaemonFn'],
      detectViteProjectFn: vi.fn(async () => true) as never,
      startViteDevFn: vi.fn(async () => handle) as never,
      startGenericDevFn: vi.fn() as never,
      openBrowserFn: vi.fn() as never,
    });
    expect(await runCli(deps)).toBe(1);
    expect(deps.stderr.text()).toContain('daemon failed to start');
  });
});

describe('runCli uninstall', () => {
  it('reverses init output without touching runtime files in homeDir', async () => {
    const { dir, configPath, indexPath } = await makeViteProject();
    const viteOriginal = await readFile(configPath, 'utf8');
    const home = await makeTemp();
    await mkdir(join(home, RUNTIME_DIR_NAME), { recursive: true });
    const runtimePath = join(home, RUNTIME_DIR_NAME, RUNTIME_FILE_NAME);
    const tokenPath = join(home, RUNTIME_DIR_NAME, PAIRING_TOKEN_FILE_NAME);
    await writeFile(runtimePath, '{"pid":1,"port":49152,"version":"0.1.185"}\n', 'utf8');
    await writeFile(tokenPath, 'runtime-secret-token\n', 'utf8');

    const init = baseDeps({ argv: ['init', '--yes'], cwd: dir, homeDir: home });
    expect(await runCli(init)).toBe(0);
    expect(await readFile(configPath, 'utf8')).toContain('csspicker:init');
    const initHtml = baseDeps({
      argv: ['init', '--mode', 'html', '--yes'],
      cwd: dir,
      homeDir: home,
    });
    expect(await runCli(initHtml)).toBe(0);
    expect(await readFile(indexPath, 'utf8')).toContain('csspicker:init');

    const dry = baseDeps({ argv: ['uninstall', '--dry-run'], cwd: dir, homeDir: home });
    expect(await runCli(dry)).toBe(0);
    expect(dry.stdout.text()).toContain('vite.config.ts (remove)');
    expect(dry.stdout.text()).toContain('[csspicker] dry-run: no files changed.');
    expect(await readFile(configPath, 'utf8')).toContain('csspicker:init');

    const refused = baseDeps({ argv: ['uninstall'], cwd: dir, homeDir: home });
    expect(await runCli(refused)).toBe(1);
    expect(refused.stderr.text()).toContain('Refusing to modify files without approval');

    const run = baseDeps({ argv: ['uninstall', '--yes'], cwd: dir, homeDir: home });
    expect(await runCli(run)).toBe(0);
    expect(await readFile(configPath, 'utf8')).toBe(viteOriginal);
    expect(await readFile(indexPath, 'utf8')).toBe(INDEX_HTML_SOURCE);
    expect(await readFile(runtimePath, 'utf8')).toBe(
      '{"pid":1,"port":49152,"version":"0.1.185"}\n',
    );
    expect(await readFile(tokenPath, 'utf8')).toBe('runtime-secret-token\n');
    expect(run.stdout.text()).not.toContain('runtime-secret-token');
    expect(run.stderr.text()).not.toContain('runtime-secret-token');
  });

  it('reports nothing to remove on a clean project', async () => {
    const { dir } = await makeViteProject();
    const deps = baseDeps({ argv: ['uninstall'], cwd: dir });
    expect(await runCli(deps)).toBe(0);
    expect(deps.stdout.text()).toContain('Nothing to remove');
  });
});

describe('runCli mcp and daemon dispatch', () => {
  const spawnWithExit = (
    code: number | null,
    signal: NodeJS.Signals | null = null,
    onSpawn?: (args: readonly string[], options: unknown) => void,
  ): ReturnType<typeof vi.fn> =>
    vi.fn((_command: string, args: readonly string[], options: unknown) => {
      onSpawn?.(args, options);
      const child = createFakeChild();
      process.nextTick(() => {
        child.emit('exit', code, signal);
      });
      return child;
    });

  it('spawns the MCP bundle with inherited stdio, propagates exit code and keeps stdout clean', async () => {
    const spawnFn = spawnWithExit(7);
    const resolveMcpBundlePathFn = vi.fn(async () => '/fake/mcp.js');
    const deps = baseDeps({
      argv: ['mcp'],
      spawnFn: spawnFn as unknown as RunCliDeps['spawnFn'],
      resolveMcpBundlePathFn:
        resolveMcpBundlePathFn as unknown as RunCliDeps['resolveMcpBundlePathFn'],
    });
    expect(await runCli(deps)).toBe(7);
    expect(resolveMcpBundlePathFn).toHaveBeenCalledWith({ env: {} });
    expect(spawnFn).toHaveBeenCalledWith(process.execPath, ['/fake/mcp.js'], {
      stdio: 'inherit',
    });
    expect(deps.stdout.text()).toBe('');
  });

  it('reports MCP bundle resolution failures on stderr only', async () => {
    const deps = baseDeps({
      argv: ['mcp'],
      resolveMcpBundlePathFn: vi.fn(async () => {
        throw new Error('mcp bundle missing');
      }) as never,
    });
    expect(await runCli(deps)).toBe(1);
    expect(deps.stdout.text()).toBe('');
    expect(deps.stderr.text()).toContain('mcp bundle missing');
  });

  it('spawns the daemon bundle with forwarded arguments and exit code', async () => {
    const spawnFn = spawnWithExit(0);
    const resolveDaemonBundlePathFn = vi.fn(async () => '/fake/daemon.js');
    const deps = baseDeps({
      argv: ['daemon', 'pair', '--rotate-token'],
      spawnFn: spawnFn as unknown as RunCliDeps['spawnFn'],
      resolveDaemonBundlePathFn:
        resolveDaemonBundlePathFn as unknown as RunCliDeps['resolveDaemonBundlePathFn'],
    });
    expect(await runCli(deps)).toBe(0);
    expect(spawnFn).toHaveBeenCalledWith(
      process.execPath,
      ['/fake/daemon.js', 'pair', '--rotate-token'],
      { stdio: 'inherit' },
    );
    expect(deps.stdout.text()).toBe('');
  });

  it('reports child spawn errors on stderr without stdout output', async () => {
    const spawnFn = vi.fn(() => {
      const child = createFakeChild();
      process.nextTick(() => {
        child.emit('error', new Error('spawn failed'));
      });
      return child;
    });
    const deps = baseDeps({
      argv: ['daemon', 'pair'],
      spawnFn: spawnFn as unknown as RunCliDeps['spawnFn'],
      resolveDaemonBundlePathFn: vi.fn(async () => '/fake/daemon.js') as never,
    });
    expect(await runCli(deps)).toBe(1);
    expect(deps.stdout.text()).toBe('');
    expect(deps.stderr.text()).toContain('spawn failed');
  });
});

describe('runCli dev auto project-root bind', () => {
  const makeDevDeps = (
    argv: readonly string[],
    overrides: Partial<RunCliDeps> & { stdout?: Capture; stderr?: Capture } = {},
    handle = fakeDevHandle(),
  ) => {
    const ensureDaemonFn = vi.fn(async () => ({
      port: 49200,
      token: 'bind-secret-token',
      reused: false,
    }));
    const detectViteProjectFn = vi.fn(async () => true);
    const startViteDevFn = vi.fn(async () => handle);
    const startGenericDevFn = vi.fn(async () => handle);
    const detectGenericDevCommandFn = vi.fn(async () => ['npm', 'run', 'dev']);
    const openBrowserFn = vi.fn();
    const deps = baseDeps({
      argv,
      resolveDaemonBundlePathFn: vi.fn(async () => '/fake/daemon.js') as never,
      resolveInspectorBundlePathFn: vi.fn(async () => '/fake/inspector.iife.js') as never,
      ensureDaemonFn: ensureDaemonFn as unknown as RunCliDeps['ensureDaemonFn'],
      detectViteProjectFn: detectViteProjectFn as unknown as RunCliDeps['detectViteProjectFn'],
      startViteDevFn: startViteDevFn as unknown as RunCliDeps['startViteDevFn'],
      startGenericDevFn: startGenericDevFn as unknown as RunCliDeps['startGenericDevFn'],
      detectGenericDevCommandFn:
        detectGenericDevCommandFn as unknown as RunCliDeps['detectGenericDevCommandFn'],
      openBrowserFn: openBrowserFn as unknown as RunCliDeps['openBrowserFn'],
      ...overrides,
    });
    return {
      deps,
      handle,
      ensureDaemonFn,
      detectViteProjectFn,
      startViteDevFn,
      startGenericDevFn,
      detectGenericDevCommandFn,
      openBrowserFn,
    };
  };

  it('binds the project root once before ready on the Vite path', async () => {
    const stdout = createCapture();
    const bindProjectRootFn = vi.fn(async () => {
      expect(stdout.text()).not.toContain('CSSPicker ready:');
      return { ok: true as const };
    });
    const { deps, openBrowserFn } = makeDevDeps(['dev'], {
      stdout,
      bindProjectRootFn: bindProjectRootFn as unknown as RunCliDeps['bindProjectRootFn'],
    });
    expect(await runCli(deps)).toBe(0);
    expect(bindProjectRootFn).toHaveBeenCalledTimes(1);
    expect(bindProjectRootFn).toHaveBeenCalledWith({
      daemonPort: 49200,
      token: 'bind-secret-token',
      origin: 'http://localhost:5173/',
      projectRoot: '/tmp/project',
    });
    expect(deps.stdout.text()).toContain('CSSPicker ready: http://localhost:5173/');
    expect(openBrowserFn).toHaveBeenCalledWith('http://localhost:5173/');
    expect(deps.stdout.text()).not.toContain('bind-secret-token');
    expect(deps.stderr.text()).not.toContain('bind-secret-token');
  });

  it('binds the project root on the explicit -- dev command path and keeps --no-open', async () => {
    const bindProjectRootFn = vi.fn(async () => ({ ok: true as const }));
    const { deps, detectViteProjectFn, startViteDevFn, openBrowserFn } = makeDevDeps(
      ['dev', '--no-open', '--no-mcp', '--', 'npm', 'run', 'dev'],
      { bindProjectRootFn: bindProjectRootFn as unknown as RunCliDeps['bindProjectRootFn'] },
      fakeDevHandle('http://localhost:4000/'),
    );
    expect(await runCli(deps)).toBe(0);
    expect(bindProjectRootFn).toHaveBeenCalledTimes(1);
    expect(bindProjectRootFn).toHaveBeenCalledWith(
      expect.objectContaining({
        origin: 'http://localhost:4000/',
        projectRoot: '/tmp/project',
      }),
    );
    expect(startViteDevFn).not.toHaveBeenCalled();
    expect(detectViteProjectFn).not.toHaveBeenCalled();
    expect(openBrowserFn).not.toHaveBeenCalled();
    expect(deps.stderr.text()).toBe('');
  });

  it('binds the project root on the default generic path', async () => {
    const bindProjectRootFn = vi.fn(async () => ({ ok: true as const }));
    const { deps, detectGenericDevCommandFn, startGenericDevFn, openBrowserFn } = makeDevDeps(
      ['dev', '--no-open'],
      {
        detectViteProjectFn: vi.fn(async () => false) as never,
        bindProjectRootFn: bindProjectRootFn as unknown as RunCliDeps['bindProjectRootFn'],
      },
    );
    expect(await runCli(deps)).toBe(0);
    expect(detectGenericDevCommandFn).toHaveBeenCalledWith('/tmp/project');
    expect(startGenericDevFn).toHaveBeenCalledTimes(1);
    expect(bindProjectRootFn).toHaveBeenCalledTimes(1);
    expect(bindProjectRootFn).toHaveBeenCalledWith(
      expect.objectContaining({
        origin: 'http://localhost:5173/',
        projectRoot: '/tmp/project',
      }),
    );
    expect(openBrowserFn).not.toHaveBeenCalled();
  });

  it('re-binds on repeated dev runs', async () => {
    const { dir } = await makeViteProject();
    const bindProjectRootFn = vi.fn(async () => ({ ok: true as const }));
    const first = onboardingDeps([dir, '--yes', '--no-open'], {
      bindProjectRootFn: bindProjectRootFn as unknown as RunCliDeps['bindProjectRootFn'],
    });
    expect(await runCli(first.deps)).toBe(0);
    const second = onboardingDeps([dir, '--yes', '--no-open'], {
      bindProjectRootFn: bindProjectRootFn as unknown as RunCliDeps['bindProjectRootFn'],
    });
    expect(await runCli(second.deps)).toBe(0);
    expect(bindProjectRootFn).toHaveBeenCalledTimes(2);
    expect(bindProjectRootFn).toHaveBeenNthCalledWith(1, {
      daemonPort: 49152,
      token: 'onboarding-secret-token',
      origin: 'http://localhost:5173/',
      projectRoot: dir,
    });
    expect(bindProjectRootFn).toHaveBeenNthCalledWith(2, {
      daemonPort: 49152,
      token: 'onboarding-secret-token',
      origin: 'http://localhost:5173/',
      projectRoot: dir,
    });
  });

  it('warns once on HTTP 400 bind rejection and still continues', async () => {
    const bindProjectRootFn = vi.fn(async () => ({
      ok: false as const,
      status: 400,
      message: 'daemon rejected bind request (HTTP 400)',
    }));
    const { deps, openBrowserFn } = makeDevDeps(['dev', '--no-mcp'], {
      bindProjectRootFn: bindProjectRootFn as unknown as RunCliDeps['bindProjectRootFn'],
    });
    expect(await runCli(deps)).toBe(0);
    expect(bindProjectRootFn).toHaveBeenCalledTimes(1);
    const lines = deps.stderr
      .text()
      .split('\n')
      .filter((line) => line.length > 0);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toBe(
      '[csspicker] Could not pin project root /tmp/project for http://localhost:5173/: daemon rejected bind request (HTTP 400)',
    );
    expect(deps.stdout.text()).toContain('CSSPicker ready: http://localhost:5173/');
    expect(openBrowserFn).toHaveBeenCalledWith('http://localhost:5173/');
    expect(deps.stdout.text()).not.toContain('bind-secret-token');
    expect(deps.stderr.text()).not.toContain('bind-secret-token');
  });

  it('warns once on network bind failure without leaking the token', async () => {
    const bindProjectRootFn = vi.fn(async () => ({
      ok: false as const,
      message: 'daemon bind request failed',
    }));
    const { deps, openBrowserFn } = makeDevDeps(['dev', '--no-mcp'], {
      bindProjectRootFn: bindProjectRootFn as unknown as RunCliDeps['bindProjectRootFn'],
    });
    expect(await runCli(deps)).toBe(0);
    const lines = deps.stderr
      .text()
      .split('\n')
      .filter((line) => line.length > 0);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toBe(
      '[csspicker] Could not pin project root /tmp/project for http://localhost:5173/: daemon bind request failed',
    );
    expect(deps.stdout.text()).toContain('CSSPicker ready: http://localhost:5173/');
    expect(openBrowserFn).toHaveBeenCalledWith('http://localhost:5173/');
    expect(deps.stdout.text()).not.toContain('bind-secret-token');
    expect(deps.stderr.text()).not.toContain('bind-secret-token');
  });

  it('warns once when the bind hook throws and still continues without leaking the token', async () => {
    const bindProjectRootFn = vi.fn(async () => {
      throw new Error('unexpected bind failure with bind-secret-token');
    });
    const { deps, openBrowserFn } = makeDevDeps(['dev', '--no-mcp'], {
      bindProjectRootFn: bindProjectRootFn as unknown as RunCliDeps['bindProjectRootFn'],
    });
    expect(await runCli(deps)).toBe(0);
    const lines = deps.stderr
      .text()
      .split('\n')
      .filter((line) => line.length > 0);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toBe(
      '[csspicker] Could not pin project root /tmp/project for http://localhost:5173/: unexpected error',
    );
    expect(deps.stdout.text()).toContain('CSSPicker ready: http://localhost:5173/');
    expect(openBrowserFn).toHaveBeenCalledWith('http://localhost:5173/');
    expect(deps.stdout.text()).not.toContain('bind-secret-token');
    expect(deps.stderr.text()).not.toContain('bind-secret-token');
  });
});

describe('runCli MCP auto setup in dev', () => {
  it('registers only the env-detected OpenCode client and leaves other client files untouched', async () => {
    const { dir } = await makeViteProject();
    const home = await makeTemp();
    const claudePath = join(dir, '.mcp.json');
    const claudeOriginal = '{\n  "mcpServers": {}\n}\n';
    await writeFile(claudePath, claudeOriginal, 'utf8');
    const { deps, ensureDaemonFn } = onboardingDeps([dir, '--yes', '--no-open'], {
      homeDir: home,
      env: { OPENCODE: '1' },
    });
    expect(await runCli(deps)).toBe(0);
    const opencodePath = join(dir, 'opencode.json');
    const written = await readFile(opencodePath, 'utf8');
    expect(written).toContain('"$schema": "https://opencode.ai/config.json"');
    expect(written).toContain('"mcp"');
    expect(written).toContain('csspicker');
    expect(written).toContain('npx');
    expect(await readFile(claudePath, 'utf8')).toBe(claudeOriginal);
    expect(deps.stdout.text()).toContain('opencode.json (patch)');
    expect(deps.stderr.text()).not.toContain('README.md §5.3');
    expect(ensureDaemonFn).toHaveBeenCalled();
  });

  it('registers all detected project client files when env is absent', async () => {
    const { dir } = await makeViteProject();
    const home = await makeTemp();
    await writeFile(join(dir, 'opencode.json'), '{\n  "mcp": {}\n}\n', 'utf8');
    await writeFile(join(dir, '.mcp.json'), '{\n  "mcpServers": {}\n}\n', 'utf8');
    const { deps } = onboardingDeps([dir, '--yes', '--no-open'], { homeDir: home });
    expect(await runCli(deps)).toBe(0);
    const opencode = await readFile(join(dir, 'opencode.json'), 'utf8');
    const claude = await readFile(join(dir, '.mcp.json'), 'utf8');
    expect(opencode).toContain('csspicker');
    expect(claude).toContain('"mcpServers"');
    expect(claude).toContain('csspicker');
    expect(deps.stdout.text()).toContain('opencode.json (patch)');
    expect(deps.stdout.text()).toContain('.mcp.json (patch)');
  });

  it('prints manual guidance once and writes nothing when no client is detected', async () => {
    const { dir, configPath } = await makeViteProject();
    const home = await makeTemp();
    const { deps } = onboardingDeps([dir, '--yes', '--no-open'], { homeDir: home });
    const before = await readFile(configPath, 'utf8');
    expect(await runCli(deps)).toBe(0);
    expect(await readFile(configPath, 'utf8')).not.toBe(before);
    const entries = await readFile(join(dir, 'opencode.json'), 'utf8').catch(() => null);
    expect(entries).toBeNull();
    expect(deps.stdout.text()).toContain('changes: vite.config.ts (patch)');
    expect(deps.stderr.text()).not.toContain('.mcp.json');
    expect(deps.stderr.text().match(/README\.md §5\.3/g)).toHaveLength(1);
    expect(deps.stderr.text()).toContain('args: ["csspicker","mcp"]');
  });

  it('skips MCP detection and writes entirely with --no-mcp', async () => {
    const { dir } = await makeViteProject();
    const home = await makeTemp();
    await writeFile(join(dir, '.mcp.json'), '{\n  "mcpServers": {}\n}\n', 'utf8');
    const { deps } = onboardingDeps([dir, '--yes', '--no-open', '--no-mcp'], { homeDir: home });
    expect(await runCli(deps)).toBe(0);
    expect(await readFile(join(dir, '.mcp.json'), 'utf8')).toBe('{\n  "mcpServers": {}\n}\n');
    expect(deps.stderr.text()).toBe('');
    expect(deps.stdout.text()).not.toContain('.mcp.json');
  });

  it('shows MCP changes without writing files, backups, or directories on --dry-run', async () => {
    const { dir, configPath } = await makeViteProject();
    const home = await makeTemp();
    const { deps, ensureDaemonFn } = onboardingDeps([dir, '--dry-run', '--no-open'], {
      homeDir: home,
      env: { ANTIGRAVITY: '1' },
    });
    expect(await runCli(deps)).toBe(0);
    expect(deps.stdout.text()).toContain('~/.gemini/config/mcp_config.json (patch)');
    expect(deps.stdout.text()).toContain('[csspicker] dry-run: no files changed.');
    expect(await readFile(configPath, 'utf8')).not.toContain('csspicker:init');
    expect(await readdir(home)).toEqual([]);
    expect(ensureDaemonFn).not.toHaveBeenCalled();
  });

  it('refuses non-interactive MCP changes without --yes and leaves files untouched', async () => {
    const { dir, configPath } = await makeViteProject();
    const home = await makeTemp();
    await writeFile(join(dir, '.mcp.json'), '{\n  "mcpServers": {}\n}\n', 'utf8');
    const { deps, ensureDaemonFn } = onboardingDeps([dir, '--no-open'], { homeDir: home });
    expect(await runCli(deps)).toBe(1);
    expect(deps.stderr.text()).toContain('Refusing to modify files without approval');
    expect(await readFile(join(dir, '.mcp.json'), 'utf8')).toBe('{\n  "mcpServers": {}\n}\n');
    expect(await readFile(configPath, 'utf8')).not.toContain('csspicker:init');
    expect(ensureDaemonFn).not.toHaveBeenCalled();
  });

  it('remains idempotent across repeated dev runs', async () => {
    const { dir } = await makeViteProject();
    const home = await makeTemp();
    const first = onboardingDeps([dir, '--yes', '--no-open'], {
      homeDir: home,
      env: { OPENCODE: '1' },
    });
    expect(await runCli(first.deps)).toBe(0);
    const opencodePath = join(dir, 'opencode.json');
    const afterFirst = await readFile(opencodePath, 'utf8');

    const second = onboardingDeps([dir, '--yes', '--no-open'], {
      homeDir: home,
      env: { OPENCODE: '1' },
    });
    expect(await runCli(second.deps)).toBe(0);
    expect(await readFile(opencodePath, 'utf8')).toBe(afterFirst);
    expect(second.deps.stdout.text()).toContain(
      'opencode.json (none) - opencode (project) already configured',
    );
  });

  it('warns and prints manual guidance on MCP write failure, then still starts dev', async () => {
    const { dir, configPath } = await makeViteProject();
    const home = await makeTemp();
    const { deps, startViteDevFn } = onboardingDeps([dir, '--yes', '--no-open'], {
      homeDir: home,
      env: { OPENCODE: '1' },
      writeMcpFileFn: vi.fn(async () => {
        throw new Error('disk full');
      }) as unknown as RunCliDeps['writeMcpFileFn'],
    });
    expect(await runCli(deps)).toBe(0);
    expect(await readFile(configPath, 'utf8')).toContain('csspicker:init');
    await expect(readFile(join(dir, 'opencode.json'), 'utf8')).rejects.toThrow();
    expect(deps.stderr.text()).toContain(
      '[csspicker] Could not write MCP config opencode.json; leaving it unchanged and continuing.',
    );
    expect(deps.stderr.text()).toContain('README.md §5.3');
    expect(deps.stderr.text()).not.toContain('disk full');
    expect(startViteDevFn).toHaveBeenCalled();
    expect(deps.stdout.text()).toContain('CSSPicker ready:');
  });
});

describe('bindProjectRoot', () => {
  it('POSTs origin and projectRoot with the token header and no Origin header', async () => {
    const fetchFn = vi.fn(
      async (_input: string | URL | Request, _init?: RequestInit) =>
        new Response('{"binding":{}}', { status: 200 }),
    );
    const result = await bindProjectRoot({
      daemonPort: 49200,
      token: 'bind-secret-token',
      origin: 'http://localhost:5173/',
      projectRoot: '/tmp/project',
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(result).toEqual({ ok: true });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe('http://127.0.0.1:49200/project-roots/bind');
    expect(init?.method).toBe('POST');
    const headers = init?.headers as Record<string, string>;
    expect(headers).toEqual({
      'content-type': 'application/json',
      'x-csspicker-token': 'bind-secret-token',
    });
    expect(Object.keys(headers).some((key) => key.toLowerCase() === 'origin')).toBe(false);
    expect(JSON.parse(String(init?.body))).toEqual({
      origin: 'http://localhost:5173/',
      projectRoot: '/tmp/project',
    });
  });

  it('returns a status result on non-2xx responses', async () => {
    const fetchFn = vi.fn(async () => new Response('{"error":"invalid-request"}', { status: 400 }));
    const result = await bindProjectRoot({
      daemonPort: 49200,
      token: 'bind-secret-token',
      origin: 'http://localhost:5173/',
      projectRoot: '/tmp/project',
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      message: 'daemon rejected bind request (HTTP 400)',
    });
  });

  it('returns a failure result without throwing when fetch rejects', async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error('network down bind-secret-token');
    });
    const result = await bindProjectRoot({
      daemonPort: 49200,
      token: 'bind-secret-token',
      origin: 'http://localhost:5173/',
      projectRoot: '/tmp/project',
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(result).toEqual({ ok: false, message: 'daemon bind request failed' });
    expect(JSON.stringify(result)).not.toContain('bind-secret-token');
  });

  it('returns a timeout result when the request is aborted', async () => {
    const fetchFn = vi.fn(
      (_input: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const result = await bindProjectRoot({
      daemonPort: 49200,
      token: 'bind-secret-token',
      origin: 'http://localhost:5173/',
      projectRoot: '/tmp/project',
      timeoutMs: 5,
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(result).toEqual({ ok: false, message: 'daemon bind request timed out' });
  });
});
