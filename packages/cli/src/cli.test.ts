import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCli, type RunCliDeps } from './cli.js';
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

describe('runCli', () => {
  it('prints help and version with exit code 0', async () => {
    const help = baseDeps({ argv: ['--help'] });
    expect(await runCli(help)).toBe(0);
    expect(help.stdout.text()).toContain('Usage: csspicker');
    expect(help.stdout.text()).toContain('csspicker init');

    const version = baseDeps({ argv: ['--version'] });
    expect(await runCli(version)).toBe(0);
    expect(version.stdout.text()).toMatch(/^\d+\.\d+\.\d+\n$/);
  });

  it('returns exit code 2 for usage errors', async () => {
    const deps = baseDeps({ argv: ['--bad-flag'] });
    expect(await runCli(deps)).toBe(2);
    expect(deps.stderr.text()).toContain('unknown option: --bad-flag');
  });

  it('dispatches init and respects --dry-run without writing files', async () => {
    const dir = await makeTemp();
    const configPath = join(dir, 'vite.config.ts');
    const source = "import { defineConfig } from 'vite';\nexport default defineConfig({});\n";
    await writeFile(configPath, source, 'utf8');
    const dry = baseDeps({ argv: ['init', '--dry-run'], cwd: dir });
    expect(await runCli(dry)).toBe(0);
    expect(dry.stdout.text()).toContain('dry-run');
    expect(await readFile(configPath, 'utf8')).toBe(source);

    const run = baseDeps({ argv: ['init'], cwd: dir });
    expect(await runCli(run)).toBe(0);
    expect(await readFile(configPath, 'utf8')).toContain('csspicker:init');
  });

  it('starts the Vite path with the default daemon port and never prints the token', async () => {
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
      argv: [],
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
      argv: ['--no-open'],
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
    await new Promise((resolve) => setTimeout(resolve, 10));
    handlers.get('SIGINT')?.();
    expect(await running).toBe(0);
    expect(handle.close).toHaveBeenCalled();
  });

  it('reports startup errors without leaking a token', async () => {
    const deps = baseDeps({
      argv: [],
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
