import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PAIRING_TOKEN_FILE_NAME,
  RUNTIME_DIR_NAME,
  RUNTIME_FILE_NAME,
  RuntimeFileSchema,
} from '@csspicker/shared';
import {
  ensureDaemon,
  readLocalDaemon,
  resolveDaemonBundlePath,
  resolveInspectorBundlePath,
  resolveMcpBundlePath,
} from './daemon.js';

const tempDirs: string[] = [];
const makeTemp = async (prefix: string): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const writeRuntime = async (
  homeDir: string,
  runtime: { pid: number; port: number; version: string },
  token = 'b'.repeat(64),
): Promise<void> => {
  const dir = join(homeDir, RUNTIME_DIR_NAME);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, RUNTIME_FILE_NAME), `${JSON.stringify(runtime)}\n`, 'utf8');
  await writeFile(join(dir, PAIRING_TOKEN_FILE_NAME), `${token}\n`, 'utf8');
};

const healthResponse = (): Response =>
  new Response(
    JSON.stringify({
      ok: true,
      service: 'csspicker-daemon',
      version: '0.1.0',
      pendingCount: 0,
      claimedCount: 0,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );

describe('readLocalDaemon', () => {
  it('returns null when runtime/token files are missing, invalid, or the pid is stale', async () => {
    const home = await makeTemp('csspicker-cli-daemon-');
    const fetchFn = vi.fn(async () => healthResponse());
    expect(await readLocalDaemon(home, { fetchFn })).toBeNull();

    await mkdir(join(home, RUNTIME_DIR_NAME), { recursive: true });
    await writeFile(join(home, RUNTIME_DIR_NAME, RUNTIME_FILE_NAME), '{oops', 'utf8');
    expect(await readLocalDaemon(home, { fetchFn })).toBeNull();

    await writeRuntime(home, { pid: 2_147_483_647, port: 49152, version: '0.1.0' });
    expect(await readLocalDaemon(home, { fetchFn })).toBeNull();

    await writeFile(
      join(home, RUNTIME_DIR_NAME, RUNTIME_FILE_NAME),
      JSON.stringify({ pid: 1 }),
      'utf8',
    );
    expect(await readLocalDaemon(home, { fetchFn })).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('reads runtime.json + pairing-token, sends the token header, and validates /health', async () => {
    const home = await makeTemp('csspicker-cli-daemon-');
    const token = 'c'.repeat(64);
    await writeRuntime(home, { pid: process.pid, port: 49152, version: '0.1.0' }, token);
    const fetchFn = vi.fn(async (_input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      expect(init?.headers).toEqual({ 'x-csspicker-token': token });
      return healthResponse();
    });
    const endpoint = await readLocalDaemon(home, { fetchFn: fetchFn as unknown as typeof fetch });
    expect(endpoint).toEqual({ port: 49152, token, reused: true });
    expect(fetchFn).toHaveBeenCalledWith(
      'http://127.0.0.1:49152/health',
      expect.objectContaining({ headers: { 'x-csspicker-token': token } }),
    );

    const unauthorized = vi.fn(async () => new Response('{}', { status: 401 }));
    expect(
      await readLocalDaemon(home, { fetchFn: unauthorized as unknown as typeof fetch }),
    ).toBeNull();
    const wrongService = vi.fn(
      async () => new Response(JSON.stringify({ ok: true, service: 'other' }), { status: 200 }),
    );
    expect(
      await readLocalDaemon(home, { fetchFn: wrongService as unknown as typeof fetch }),
    ).toBeNull();
  });

  it('satisfies RuntimeFileSchema fixture shape', () => {
    expect(RuntimeFileSchema.parse({ pid: 1, port: 49152, version: '0.1.0' })).toEqual({
      pid: 1,
      port: 49152,
      version: '0.1.0',
    });
  });
});

const createFakeChild = () => {
  const child = new EventEmitter() as EventEmitter & {
    stderr: PassThrough;
    unref: ReturnType<typeof vi.fn>;
    kill: ReturnType<typeof vi.fn>;
  };
  child.stderr = new PassThrough();
  child.unref = vi.fn();
  child.kill = vi.fn(() => true);
  return child;
};

describe('ensureDaemon', () => {
  it('reuses an alive daemon without spawning', async () => {
    const home = await makeTemp('csspicker-cli-ensure-');
    const token = 'd'.repeat(64);
    await writeRuntime(home, { pid: process.pid, port: 49200, version: '0.1.0' }, token);
    const spawnFn = vi.fn();
    const fetchFn = vi.fn(async () => healthResponse());
    const endpoint = await ensureDaemon({
      homeDir: home,
      daemonPort: 49152,
      env: {},
      bundlePath: '/unused/daemon.js',
      spawnFn: spawnFn as unknown as typeof import('node:child_process').spawn,
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(endpoint).toEqual({ port: 49200, token, reused: true });
    expect(spawnFn).not.toHaveBeenCalled();
  });

  it('spawns a new daemon, polls runtime.json, passes env, and detaches the child', async () => {
    const home = await makeTemp('csspicker-cli-ensure-');
    const bundleDir = await makeTemp('csspicker-cli-bundle-');
    const bundlePath = join(bundleDir, 'daemon.js');
    await writeFile(bundlePath, '// daemon', 'utf8');
    const token = 'e'.repeat(64);
    const child = createFakeChild();
    const spawnFn = vi.fn(() => child);
    let slept = 0;
    const fetchFn = vi.fn(async () => healthResponse());
    const endpoint = await ensureDaemon({
      homeDir: home,
      daemonPort: 49153,
      env: { EXISTING: '1' },
      bundlePath,
      inspectorBundlePath: '/tmp/inspector.iife.js',
      spawnFn: spawnFn as unknown as typeof import('node:child_process').spawn,
      fetchFn: fetchFn as unknown as typeof fetch,
      sleep: async () => {
        slept += 1;
        await writeRuntime(home, { pid: process.pid, port: 49153, version: '0.1.0' }, token);
      },
      now: () => 0,
      timeoutMs: 1_000,
    });
    expect(endpoint).toEqual({ port: 49153, token, reused: false });
    expect(slept).toBe(1);
    expect(spawnFn).toHaveBeenCalledWith(
      process.execPath,
      [bundlePath],
      expect.objectContaining({
        env: expect.objectContaining({
          EXISTING: '1',
          CSSPICKER_PORT: '49153',
          CSSPICKER_INSPECTOR_BUNDLE: '/tmp/inspector.iife.js',
        }),
        stdio: ['ignore', 'ignore', 'pipe'],
      }),
    );
    expect(child.unref).toHaveBeenCalled();
  });

  it('fails fast when the daemon child exits with stderr and redacts token shapes', async () => {
    const home = await makeTemp('csspicker-cli-ensure-');
    const bundleDir = await makeTemp('csspicker-cli-bundle-');
    const bundlePath = join(bundleDir, 'daemon.js');
    await writeFile(bundlePath, '// daemon', 'utf8');
    const child = createFakeChild();
    const secret = 'f'.repeat(64);
    const spawnFn = vi.fn(() => {
      process.nextTick(() => {
        child.stderr.write(`failed to bind ${secret}`);
        child.emit('exit', 1, null);
      });
      return child;
    });
    const fetchFn = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    });
    await expect(
      ensureDaemon({
        homeDir: home,
        daemonPort: 49152,
        env: {},
        bundlePath,
        spawnFn: spawnFn as unknown as typeof import('node:child_process').spawn,
        fetchFn: fetchFn as unknown as typeof fetch,
        sleep: async () => {},
      }),
    ).rejects.toThrow(/exited before becoming ready \(code 1\).*\[REDACTED\]/);
  });

  it('kills the child and throws on startup timeout', async () => {
    const home = await makeTemp('csspicker-cli-ensure-');
    const bundleDir = await makeTemp('csspicker-cli-bundle-');
    const bundlePath = join(bundleDir, 'daemon.js');
    await writeFile(bundlePath, '// daemon', 'utf8');
    const child = createFakeChild();
    let now = 0;
    const spawnFn = vi.fn(() => child);
    const fetchFn = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    });
    await expect(
      ensureDaemon({
        homeDir: home,
        daemonPort: 49152,
        env: {},
        bundlePath,
        spawnFn: spawnFn as unknown as typeof import('node:child_process').spawn,
        fetchFn: fetchFn as unknown as typeof fetch,
        now: () => now,
        sleep: async () => {
          now += 200;
        },
        timeoutMs: 100,
        pollIntervalMs: 50,
      }),
    ).rejects.toThrow(/Timed out waiting for the CSSPicker daemon/);
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
  });
});

describe('bundle path resolution', () => {
  it('resolves sibling daemon.js and inspector.iife.js relative to execUrl/base', async () => {
    const dir = await makeTemp('csspicker-cli-resolve-');
    await writeFile(join(dir, 'daemon.js'), '// daemon', 'utf8');
    await writeFile(join(dir, 'inspector.iife.js'), '// inspector', 'utf8');
    const execUrl = pathToFileURL(join(dir, 'bin.js')).href;
    await expect(resolveDaemonBundlePath({ execUrl })).resolves.toBe(join(dir, 'daemon.js'));
    await expect(resolveInspectorBundlePath({ execUrl })).resolves.toBe(
      join(dir, 'inspector.iife.js'),
    );
    await expect(resolveInspectorBundlePath({ execUrl, env: {} })).resolves.toBe(
      join(dir, 'inspector.iife.js'),
    );
  });

  it('honors explicit env overrides and rejects missing overrides', async () => {
    const dir = await makeTemp('csspicker-cli-resolve-');
    const daemonPath = join(dir, 'custom-daemon.js');
    const inspectorPath = join(dir, 'custom-inspector.js');
    await writeFile(daemonPath, '// daemon', 'utf8');
    await writeFile(inspectorPath, '// inspector', 'utf8');
    await expect(
      resolveDaemonBundlePath({ env: { CSSPICKER_DAEMON_BUNDLE: daemonPath } }),
    ).resolves.toBe(daemonPath);
    await expect(
      resolveInspectorBundlePath({ env: { CSSPICKER_INSPECTOR_BUNDLE: inspectorPath } }),
    ).resolves.toBe(inspectorPath);
    await expect(
      resolveDaemonBundlePath({ env: { CSSPICKER_DAEMON_BUNDLE: join(dir, 'missing.js') } }),
    ).rejects.toThrow(/does not exist/);
  });

  it('resolves mcp.js sibling, workspace fallback and env override', async () => {
    const root = await makeTemp('csspicker-cli-resolve-mcp-');
    const cliDist = join(root, 'packages', 'cli', 'dist');
    const mcpDist = join(root, 'packages', 'mcp-server', 'dist');
    await mkdir(cliDist, { recursive: true });
    await mkdir(mcpDist, { recursive: true });
    const binPath = join(cliDist, 'bin.js');
    await writeFile(binPath, '// bin', 'utf8');
    const execUrl = pathToFileURL(binPath).href;

    const fallbackPath = join(mcpDist, 'index.js');
    await writeFile(fallbackPath, '// mcp', 'utf8');
    await expect(resolveMcpBundlePath({ execUrl })).resolves.toBe(fallbackPath);

    const siblingPath = join(cliDist, 'mcp.js');
    await writeFile(siblingPath, '// mcp bundle', 'utf8');
    await expect(resolveMcpBundlePath({ execUrl })).resolves.toBe(siblingPath);
    await expect(resolveMcpBundlePath({ execUrl, env: {} })).resolves.toBe(siblingPath);

    const overridePath = join(root, 'custom-mcp.js');
    await writeFile(overridePath, '// custom mcp', 'utf8');
    await expect(
      resolveMcpBundlePath({ execUrl, env: { CSSPICKER_MCP_BUNDLE: overridePath } }),
    ).resolves.toBe(overridePath);
    await expect(
      resolveMcpBundlePath({ execUrl, env: { CSSPICKER_MCP_BUNDLE: join(root, 'missing.js') } }),
    ).rejects.toThrow(/does not exist/);
  });
});
