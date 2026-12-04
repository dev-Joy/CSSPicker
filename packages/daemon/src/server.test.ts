import { createServer, type Server } from 'node:net';
import { readdirSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { HealthResponseSchema } from '@csspicker/shared';
import { createLogger } from './logger.js';
import { PortRangeExhaustedError } from './port-allocator.js';
import {
  readRuntimeFile,
  runtimeDirPath,
  runtimeFilePath,
  writeRuntimeFile,
} from './runtime-file.js';
import { DaemonAlreadyRunningError, startDaemon } from './server.js';
import { rawRequest } from './testing/raw-request.js';
import {
  EXTENSION_ORIGIN,
  createTempHome,
  getFreePort,
  removeTempHome,
  startTestDaemon,
  type TestDaemon,
} from './testing/daemon-harness.js';
import { draftInput } from './testing/fixtures.js';

const occupy = (port: number): Promise<Server> =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen({ port, host: '127.0.0.1', exclusive: true }, () => resolve(server));
  });

/** 빈 포트를 얻어 즉시 점유한다(getFreePort 후 선점당하는 경합은 재시도). */
const occupyFreePort = async (): Promise<{ port: number; blocker: Server }> => {
  for (let attempt = 1; ; attempt += 1) {
    const port = await getFreePort();
    try {
      return { port, blocker: await occupy(port) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE' || attempt >= 5) {
        throw error;
      }
    }
  }
};

describe('startDaemon', () => {
  const cleanups: Array<() => Promise<void>> = [];
  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });
  const track = (daemon: TestDaemon): TestDaemon => {
    cleanups.push(() => daemon.stop());
    return daemon;
  };

  it('binds 127.0.0.1 and writes runtime.json { pid, port, token } with mode 0600', async () => {
    const daemon = track(await startTestDaemon());
    const runtime = readRuntimeFile(daemon.homeDir);
    expect(runtime).toEqual({
      pid: process.pid,
      port: daemon.handle.port,
      token: daemon.handle.token,
    });
    expect(statSync(runtimeFilePath(daemon.homeDir)).mode & 0o777).toBe(0o600);
    expect(statSync(runtimeDirPath(daemon.homeDir)).mode & 0o777).toBe(0o700);
    const health = await daemon.json('GET', '/health');
    expect(health.status).toBe(200);
    expect(HealthResponseSchema.parse(health.json())).toEqual({
      ok: true,
      version: '0.1.0',
      pendingCount: 0,
      claimedCount: 0,
    });
  });

  it('moves to the next port when the start port is in use', async () => {
    // p 를 점유한 채 [p, p+2] 에서 기동한다. p+1·p+2 가 병렬 테스트에 선점되는 경합은 새 p 로 재시도한다.
    let port = 0;
    let daemon: TestDaemon | undefined;
    for (let attempt = 1; daemon === undefined; attempt += 1) {
      const occupied = await occupyFreePort();
      port = occupied.port;
      const { blocker } = occupied;
      cleanups.push(() => new Promise((resolve) => blocker.close(() => resolve())));
      try {
        daemon = track(await startTestDaemon({ startPort: port, portRangeEnd: port + 2 }));
      } catch (error) {
        if (!(error instanceof PortRangeExhaustedError) || attempt >= 5) {
          throw error;
        }
      }
    }
    expect(daemon.handle.port).toBeGreaterThan(port);
    expect(daemon.handle.port).toBeLessThanOrEqual(port + 2);
    expect(readRuntimeFile(daemon.homeDir)?.port).toBe(daemon.handle.port);
  });

  it('fails with PortRangeExhaustedError and writes no runtime.json when the range is full', async () => {
    const { port, blocker } = await occupyFreePort();
    cleanups.push(() => new Promise((resolve) => blocker.close(() => resolve())));
    const homeDir = await createTempHome();
    cleanups.push(() => removeTempHome(homeDir));
    await expect(
      startDaemon({
        homeDir,
        startPort: port,
        portRangeEnd: port,
        logger: createLogger({ sink: () => {} }),
      }),
    ).rejects.toBeInstanceOf(PortRangeExhaustedError);
    expect(readRuntimeFile(homeDir)).toBeNull();
  });

  it('refuses to start when a live daemon already owns runtime.json', async () => {
    const daemon = track(await startTestDaemon());
    await expect(
      startDaemon({
        homeDir: daemon.homeDir,
        startPort: await getFreePort(),
        logger: createLogger({ sink: () => {} }),
      }),
    ).rejects.toBeInstanceOf(DaemonAlreadyRunningError);
    expect(readRuntimeFile(daemon.homeDir)?.port).toBe(daemon.handle.port);
  });

  it('overwrites a stale runtime.json (dead pid)', async () => {
    const homeDir = await createTempHome();
    cleanups.push(() => removeTempHome(homeDir));
    writeRuntimeFile(homeDir, { pid: 999_999, port: 1, token: 'stale-token-'.padEnd(43, 'x') });
    const daemon = track(await startTestDaemon({ homeDir, deps: { isPidAlive: () => false } }));
    expect(readRuntimeFile(homeDir)?.token).toBe(daemon.handle.token);
  });

  it('removes runtime.json on close and stops listening', async () => {
    const daemon = await startTestDaemon();
    const { port } = daemon.handle;
    await daemon.handle.close();
    await daemon.handle.close(); // 멱등
    expect(readdirSync(runtimeDirPath(daemon.homeDir))).toEqual([]);
    await expect(rawRequest({ port, path: '/health' })).rejects.toMatchObject({
      code: 'ECONNREFUSED',
    });
    await removeTempHome(daemon.homeDir);
  });

  it('requires an absolute homeDir', async () => {
    await expect(startDaemon({ homeDir: 'relative/home' })).rejects.toThrow('absolute');
  });
});

describe('daemon security (AC-04)', () => {
  const cleanups: Array<() => Promise<void>> = [];
  afterEach(async () => {
    for (const cleanup of cleanups.splice(0)) {
      await cleanup();
    }
  });
  const start = async (
    options: Parameters<typeof startTestDaemon>[0] = {},
  ): Promise<TestDaemon> => {
    const daemon = await startTestDaemon(options);
    cleanups.push(() => daemon.stop());
    return daemon;
  };

  it('rejects a foreign or missing Host with 403 (DNS rebinding)', async () => {
    const daemon = await start();
    const { port } = daemon.handle;
    for (const host of [`localhost:${port}`, `evil.example:${port}`, `127.0.0.1:${port + 1}`]) {
      const res = await daemon.request({ path: '/health', host });
      expect(res.status).toBe(403);
      expect(res.json()).toEqual({ error: 'forbidden' });
    }
    const pair = await daemon.request({ path: '/pair', host: `localhost:${port}` });
    expect(pair.status).toBe(403);
  });

  it('rejects non-extension Origins with 403', async () => {
    const daemon = await start();
    for (const origin of ['http://localhost:5173', 'https://evil.example', 'null']) {
      const res = await daemon.request({ path: '/health', headers: { origin } });
      expect(res.status).toBe(403);
    }
  });

  it('enforces CSSPICKER_EXTENSION_IDS when configured', async () => {
    const daemon = await start({ extensionIds: ['c'.repeat(32)] });
    expect(
      (await daemon.request({ path: '/health', headers: { origin: EXTENSION_ORIGIN } })).status,
    ).toBe(403);
    expect(
      (
        await daemon.request({
          path: '/health',
          headers: { origin: `chrome-extension://${'c'.repeat(32)}` },
        })
      ).status,
    ).toBe(200);
  });

  it('rejects missing or wrong tokens with 401 + repairRequired', async () => {
    const daemon = await start();
    const { port } = daemon.handle;
    const missing = await rawRequest({ port, path: '/changes/pending' });
    expect(missing.status).toBe(401);
    expect(missing.json()).toEqual({ error: 'unauthorized', repairRequired: true });
    const wrong = await daemon.request({
      path: '/changes/pending',
      headers: { 'x-csspicker-token': 'wrong', origin: EXTENSION_ORIGIN },
    });
    expect(wrong.status).toBe(401);
    expect(wrong.json()).toEqual({ error: 'unauthorized', repairRequired: true });
  });

  it('accepts valid MCP (no Origin) and extension requests', async () => {
    const daemon = await start();
    expect((await daemon.request({ path: '/health' })).status).toBe(200);
    expect(
      (await daemon.request({ path: '/health', headers: { origin: EXTENSION_ORIGIN } })).status,
    ).toBe(200);
  });

  it('authenticates unknown paths before answering 404 and rejects OPTIONS preflight without CORS', async () => {
    const daemon = await start();
    expect((await rawRequest({ port: daemon.handle.port, path: '/nope' })).status).toBe(401);
    expect((await daemon.request({ path: '/nope' })).status).toBe(404);
    const preflight = await daemon.request({
      method: 'OPTIONS',
      path: '/changes',
      headers: { origin: EXTENSION_ORIGIN, 'access-control-request-method': 'POST' },
    });
    expect(preflight.status).toBe(405);
  });

  it('never emits CORS headers on any response', async () => {
    const daemon = await start();
    const { port } = daemon.handle;
    const responses = await Promise.all([
      daemon.request({ path: '/health', headers: { origin: EXTENSION_ORIGIN } }),
      daemon.request({ path: '/pair' }),
      daemon.request({ path: '/changes/pending' }),
      daemon.json('POST', '/changes', { items: [draftInput()] }),
      daemon.json('POST', '/changes', { items: 'bad' }),
      daemon.request({ path: '/health', headers: { origin: 'https://evil.example' } }),
      rawRequest({ port, path: '/health' }),
      daemon.request({ method: 'OPTIONS', path: '/health', headers: { origin: EXTENSION_ORIGIN } }),
    ]);
    for (const res of responses) {
      expect(Object.keys(res.headers).filter((name) => name.startsWith('access-control-'))).toEqual(
        [],
      );
    }
  });

  it('never writes the token to captured logs', async () => {
    const daemon = await start();
    await daemon.json('POST', '/changes', { items: [draftInput()] });
    await daemon.request({ path: '/health', headers: { 'x-csspicker-token': 'wrong' } });
    await daemon.request({ path: '/pair' });
    daemon.logger.error(`simulated failure with ${daemon.handle.token}`);
    await daemon.handle.close();
    expect(daemon.logs.length).toBeGreaterThan(0);
    expect(daemon.logs.join('\n')).not.toContain(daemon.handle.token);
  });
});
