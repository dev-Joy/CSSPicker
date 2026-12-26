import { createServer, type Server } from 'node:net';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HealthResponseSchema,
  PAIRING_TOKEN_FILE_NAME,
  RUNTIME_DIR_NAME,
  TOKEN_HEADER,
  WS_PROTOCOL,
  WS_TOKEN_PROTOCOL_PREFIX,
} from '@csspicker/shared';
import type { AclDeps } from './file-permissions.js';
import { nodeFsDeps, type FsDeps } from './fs-deps.js';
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
import { readPairingToken } from './token.js';
import {
  EXTENSION_ORIGIN,
  createTempHome,
  getFreePort,
  openWs,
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

  it('binds 127.0.0.1 and writes runtime.json { pid, port, version } with mode 0600', async () => {
    const daemon = track(await startTestDaemon());
    const runtime = await readRuntimeFile(daemon.homeDir);
    expect(runtime).toEqual({
      pid: process.pid,
      port: daemon.handle.port,
      version: '0.1.0',
    });
    if (process.platform !== 'win32') {
      expect(statSync(runtimeFilePath(daemon.homeDir)).mode & 0o777).toBe(0o600);
      expect(statSync(runtimeDirPath(daemon.homeDir)).mode & 0o777).toBe(0o700);
      expect(
        statSync(join(daemon.homeDir, RUNTIME_DIR_NAME, PAIRING_TOKEN_FILE_NAME)).mode & 0o777,
      ).toBe(0o600);
    }
    const health = await daemon.json('GET', '/health');
    expect(health.status).toBe(200);
    expect(HealthResponseSchema.parse(health.json())).toEqual({
      ok: true,
      service: 'csspicker-daemon',
      version: '0.1.0',
      pendingCount: 0,
      claimedCount: 0,
    });
  });

  it('closes ~/.csspicker and pairing-token with owner-only ACL before runtime.json (INT-20261217-193006 FR-5)', async () => {
    const events: string[] = [];
    const acl: AclDeps = {
      platform: 'win32',
      user: 'me',
      execFile: async (_file, args) => {
        events.push(`acl:${basename(String(args[0]))}:${String(args[3])}`);
      },
    };
    const fs: FsDeps = {
      ...nodeFsDeps,
      writeFile: async (p, d, o) => {
        events.push(`write:${basename(p)}`);
        await nodeFsDeps.writeFile(p, d, o);
      },
    };
    track(await startTestDaemon({ deps: { acl, fs } }));
    const at = (event: string): number => events.indexOf(event);
    const atPrefix = (prefix: string): number => events.findIndex((e) => e.startsWith(prefix));
    const dirAcl = at(`acl:${RUNTIME_DIR_NAME}:me:(OI)(CI)F`);
    const tokenWrite = atPrefix(`write:${PAIRING_TOKEN_FILE_NAME}.`);
    const tokenAcl = at(`acl:${PAIRING_TOKEN_FILE_NAME}:me:F`);
    const runtimeWrite = atPrefix('write:runtime.json.');
    expect(dirAcl).toBeGreaterThanOrEqual(0);
    expect(tokenWrite).toBeGreaterThan(dirAcl);
    expect(tokenAcl).toBeGreaterThan(tokenWrite);
    expect(runtimeWrite).toBeGreaterThan(tokenAcl);
  });

  it('keeps the pairing token across restarts and rotates it with rotateToken', async () => {
    const homeDir = await createTempHome();
    cleanups.push(() => removeTempHome(homeDir));
    const first = track(await startTestDaemon({ homeDir }));
    const tokenPath = join(homeDir, RUNTIME_DIR_NAME, PAIRING_TOKEN_FILE_NAME);
    expect(readFileSync(tokenPath, 'utf8')).toBe(`${first.handle.token}\n`);
    await first.stop();
    expect(await readRuntimeFile(homeDir)).toBeNull();

    const second = track(await startTestDaemon({ homeDir }));
    expect(second.handle.token).toBe(first.handle.token);
    await second.stop();

    const rotated = track(await startTestDaemon({ homeDir, rotateToken: true }));
    expect(rotated.handle.token).not.toBe(first.handle.token);
    expect(readFileSync(tokenPath, 'utf8')).toBe(`${rotated.handle.token}\n`);
  });

  it('rejects the previous token with 401 after rotateToken and accepts the new token (AC-04)', async () => {
    const homeDir = await createTempHome();
    cleanups.push(() => removeTempHome(homeDir));
    const first = track(await startTestDaemon({ homeDir }));
    const oldToken = first.handle.token;
    await first.stop();

    const rotated = track(await startTestDaemon({ homeDir, rotateToken: true }));
    const oldRes = await rawRequest({
      port: rotated.handle.port,
      path: '/health',
      headers: { [TOKEN_HEADER]: oldToken },
    });
    expect(oldRes.status).toBe(401);
    expect(oldRes.json()).toEqual({ error: 'unauthorized', repairRequired: true });

    const newRes = await rawRequest({
      port: rotated.handle.port,
      path: '/health',
      headers: { [TOKEN_HEADER]: rotated.handle.token },
    });
    expect(newRes.status).toBe(200);
    expect(HealthResponseSchema.parse(newRes.json()).service).toBe('csspicker-daemon');
  });

  it('rejects the previous token on the WS handshake after rotateToken (AC-04)', async () => {
    const homeDir = await createTempHome();
    cleanups.push(() => removeTempHome(homeDir));
    const first = track(await startTestDaemon({ homeDir }));
    const oldToken = first.handle.token;
    await first.stop();

    const rotated = track(await startTestDaemon({ homeDir, rotateToken: true }));
    const handshakeStatus = (protocols: string[]): Promise<unknown> =>
      openWs(rotated.handle.port, protocols, { Origin: EXTENSION_ORIGIN }).then(
        (client) => {
          client.close();
          return 'opened';
        },
        (error: { status?: number }) => error.status,
      );

    expect(await handshakeStatus([WS_PROTOCOL, `${WS_TOKEN_PROTOCOL_PREFIX}${oldToken}`])).toBe(
      401,
    );
    const client = await openWs(
      rotated.handle.port,
      [WS_PROTOCOL, `${WS_TOKEN_PROTOCOL_PREFIX}${rotated.handle.token}`],
      { Origin: EXTENSION_ORIGIN },
    );
    expect(client.socket.protocol).toBe(WS_PROTOCOL);
    client.close();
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
    expect((await readRuntimeFile(daemon.homeDir))?.port).toBe(daemon.handle.port);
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
    expect(await readRuntimeFile(homeDir)).toBeNull();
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
    expect((await readRuntimeFile(daemon.homeDir))?.port).toBe(daemon.handle.port);
  });

  it('skips the duplicate probe when pairing-token is absent and keeps starting (AC-04)', async () => {
    const homeDir = await createTempHome();
    cleanups.push(() => removeTempHome(homeDir));
    await writeRuntimeFile(homeDir, { pid: process.pid, port: 1, version: '0.0.0' });
    expect(existsSync(join(homeDir, RUNTIME_DIR_NAME, PAIRING_TOKEN_FILE_NAME))).toBe(false);

    const probeHealth = vi.fn(async () => true);
    const daemon = track(await startTestDaemon({ homeDir, deps: { probeHealth } }));
    expect(probeHealth).not.toHaveBeenCalled();
    expect(await readRuntimeFile(homeDir)).toMatchObject({
      pid: process.pid,
      port: daemon.handle.port,
    });
    expect(readPairingToken(homeDir)).toBe(daemon.handle.token);
  });

  it('does not rotate the token when startup is refused because a live daemon exists (AC-04)', async () => {
    const homeDir = await createTempHome();
    cleanups.push(() => removeTempHome(homeDir));
    const daemon = track(await startTestDaemon({ homeDir }));
    const tokenPath = join(homeDir, RUNTIME_DIR_NAME, PAIRING_TOKEN_FILE_NAME);
    const before = readFileSync(tokenPath, 'utf8');

    await expect(
      startDaemon({
        homeDir,
        rotateToken: true,
        startPort: await getFreePort(),
        logger: createLogger({ sink: () => {} }),
      }),
    ).rejects.toBeInstanceOf(DaemonAlreadyRunningError);
    expect(readFileSync(tokenPath, 'utf8')).toBe(before);
    expect(daemon.handle.token).toBe(before.trim());
  });

  it('overwrites a stale runtime.json (dead pid)', async () => {
    const homeDir = await createTempHome();
    cleanups.push(() => removeTempHome(homeDir));
    await writeRuntimeFile(homeDir, { pid: 999_999, port: 1, version: '0.0.0' });
    const daemon = track(await startTestDaemon({ homeDir, deps: { isPidAlive: () => false } }));
    expect(await readRuntimeFile(homeDir)).toMatchObject({
      pid: process.pid,
      port: daemon.handle.port,
    });
  });

  it('removes runtime.json on close and leaves the persistent pairing-token', async () => {
    const daemon = await startTestDaemon();
    const { port } = daemon.handle;
    await daemon.handle.close();
    await daemon.handle.close(); // 멱등
    expect(readdirSync(runtimeDirPath(daemon.homeDir))).toEqual([PAIRING_TOKEN_FILE_NAME]);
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
    for (const host of [`localhost.:${port}`, `evil.example:${port}`, `127.0.0.1:${port + 1}`]) {
      const res = await daemon.request({ path: '/health', host });
      expect(res.status).toBe(403);
      expect(res.json()).toEqual({ error: 'forbidden' });
    }
    const pair = await daemon.request({ path: '/pair', host: `evil.example:${port}` });
    expect(pair.status).toBe(403);
  });

  it('accepts loopback Host aliases localhost / [::1] (T-08)', async () => {
    const daemon = await start();
    const { port } = daemon.handle;
    const inspector = await rawRequest({
      port,
      path: '/inspector.js',
      host: `localhost:${port}`,
      headers: { referer: 'http://localhost:5173/' },
    });
    expect(inspector.status).not.toBe(403);
    const preflight = await rawRequest({
      port,
      method: 'OPTIONS',
      path: '/changes',
      host: `localhost:${port}`,
      headers: { origin: 'http://[::1]:5173', 'access-control-request-method': 'POST' },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe('http://[::1]:5173');
    const health = await rawRequest({
      port,
      path: '/health',
      host: `[::1]:${port}`,
      headers: { 'x-csspicker-token': daemon.handle.token },
    });
    expect(health.status).toBe(200);
  });

  it('rejects foreign Origins with 403 and accepts loopback web Origins with CORS headers only', async () => {
    const daemon = await start();
    for (const origin of ['https://evil.example', 'null', 'http://localhost:5173.evil.example']) {
      const res = await daemon.request({ path: '/health', headers: { origin } });
      expect(res.status).toBe(403);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    }
    const origin = 'http://localhost:5173';
    const loopback = await daemon.request({ path: '/health', headers: { origin } });
    expect(loopback.status).toBe(200);
    expect(loopback.headers['access-control-allow-origin']).toBe(origin);
    expect(loopback.headers.vary).toBe('Origin');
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

  it('does not accept Authorization as an authentication header (AC-04)', async () => {
    const daemon = await start();
    const { port } = daemon.handle;
    const bearerOnly = await rawRequest({
      port,
      path: '/health',
      headers: { authorization: `Bearer ${daemon.handle.token}` },
    });
    expect(bearerOnly.status).toBe(401);
    expect(bearerOnly.json()).toEqual({ error: 'unauthorized', repairRequired: true });

    const tokenHeader = await rawRequest({
      port,
      path: '/health',
      headers: { [TOKEN_HEADER]: daemon.handle.token },
    });
    expect(tokenHeader.status).toBe(200);
    expect(HealthResponseSchema.parse(tokenHeader.json()).service).toBe('csspicker-daemon');
  });

  it('authenticates unknown paths before answering 404 and validates OPTIONS preflight', async () => {
    const daemon = await start();
    expect((await rawRequest({ port: daemon.handle.port, path: '/nope' })).status).toBe(401);
    expect((await daemon.request({ path: '/nope' })).status).toBe(404);

    const extensionPreflight = await daemon.request({
      method: 'OPTIONS',
      path: '/changes',
      headers: { origin: EXTENSION_ORIGIN, 'access-control-request-method': 'POST' },
    });
    expect(extensionPreflight.status).toBe(403);
    expect(extensionPreflight.headers['access-control-allow-origin']).toBeUndefined();

    const missingOrigin = await rawRequest({
      port: daemon.handle.port,
      method: 'OPTIONS',
      path: '/changes',
    });
    expect(missingOrigin.status).toBe(403);

    const preflight = await daemon.request({
      method: 'OPTIONS',
      path: '/changes',
      headers: { origin: 'http://localhost:5173', 'access-control-request-method': 'POST' },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.body.length).toBe(0);
    expect(preflight.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(preflight.headers['access-control-allow-methods']).toBe(
      'GET, POST, PUT, DELETE, OPTIONS',
    );
    expect(preflight.headers['access-control-allow-headers']).toBe(
      'content-type, x-csspicker-token',
    );
    expect(preflight.headers['access-control-max-age']).toBe('600');
  });

  it('emits CORS headers only for loopback web Origins', async () => {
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

    const loopback = await daemon.request({
      path: '/health',
      headers: { origin: 'http://localhost:5173' },
    });
    expect(loopback.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(loopback.headers.vary).toBe('Origin');
  });

  it('enforces Host on public /inspector.js and /auth/bootstrap routes', async () => {
    const daemon = await start();
    const { port } = daemon.handle;
    const wrongHostInspector = await rawRequest({
      port,
      path: '/inspector.js',
      host: `evil.example:${port}`,
    });
    expect(wrongHostInspector.status).toBe(403);
    const wrongHostBootstrap = await rawRequest({
      port,
      method: 'POST',
      path: '/auth/bootstrap',
      host: `evil.example:${port}`,
      headers: { origin: 'http://localhost:5173' },
    });
    expect(wrongHostBootstrap.status).toBe(403);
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
