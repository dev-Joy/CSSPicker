import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMBED_SCRIPT_PATH, TOKEN_HEADER } from '@csspicker/shared';
import {
  createTempHome,
  removeTempHome,
  startTestDaemon,
  type TestDaemon,
} from '../testing/daemon-harness.js';
import { rawRequest } from '../testing/raw-request.js';
import {
  EMBED_INSPECTOR_BUNDLE_NOT_FOUND,
  createInspectorBundleLoader,
  defaultInspectorBundlePath,
} from './static-inspector.js';

const BUNDLE = '/* inspector fixture */\nconsole.log("csspicker");\n';

describe('GET /inspector.js', () => {
  let daemon: TestDaemon | undefined;
  let tempHome: string | undefined;

  afterEach(async () => {
    await daemon?.stop();
    daemon = undefined;
    if (tempHome !== undefined) {
      await removeTempHome(tempHome);
      tempHome = undefined;
    }
  });

  it('serves the fixture bundle with javascript content headers', async () => {
    tempHome = await createTempHome();
    const bundlePath = join(tempHome, 'inspector.iife.js');
    await writeFile(bundlePath, BUNDLE, 'utf8');
    daemon = await startTestDaemon({ homeDir: tempHome, inspectorBundlePath: bundlePath });
    const res = await rawRequest({ port: daemon.handle.port, path: EMBED_SCRIPT_PATH });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/javascript; charset=utf-8');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-length']).toBe(String(Buffer.byteLength(BUNDLE)));
    expect(res.text).toBe(BUNDLE);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows loopback Origin/Referer and cross-site requests with a loopback referer', async () => {
    tempHome = await createTempHome();
    const bundlePath = join(tempHome, 'inspector.iife.js');
    await writeFile(bundlePath, BUNDLE, 'utf8');
    daemon = await startTestDaemon({ homeDir: tempHome, inspectorBundlePath: bundlePath });
    const { port } = daemon.handle;

    const loopback = await rawRequest({
      port,
      path: EMBED_SCRIPT_PATH,
      headers: { origin: 'http://localhost:5173', referer: 'http://localhost:5173/page' },
    });
    expect(loopback.status).toBe(200);
    expect(loopback.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(loopback.headers.vary).toBe('Origin');

    const refererOnly = await rawRequest({
      port,
      path: EMBED_SCRIPT_PATH,
      headers: { referer: 'http://127.0.0.1:3000/' },
    });
    expect(refererOnly.status).toBe(200);

    const crossSiteLoopback = await rawRequest({
      port,
      path: EMBED_SCRIPT_PATH,
      headers: { referer: 'http://localhost:5173/', 'sec-fetch-site': 'cross-site' },
    });
    expect(crossSiteLoopback.status).toBe(200);
  });

  it('rejects non-loopback Origin/Referer and cross-site requests without loopback hints with 403', async () => {
    tempHome = await createTempHome();
    const bundlePath = join(tempHome, 'inspector.iife.js');
    await writeFile(bundlePath, BUNDLE, 'utf8');
    daemon = await startTestDaemon({ homeDir: tempHome, inspectorBundlePath: bundlePath });
    const { port } = daemon.handle;
    const cases: Array<Record<string, string>> = [
      { origin: 'https://evil.example' },
      { origin: 'null' },
      { origin: 'http://localhost:5173.evil.example' },
      { referer: 'https://evil.example/page' },
      { origin: 'http://localhost:5173', referer: 'https://evil.example/page' },
      { 'sec-fetch-site': 'cross-site' },
    ];
    for (const headers of cases) {
      const res = await rawRequest({ port, path: EMBED_SCRIPT_PATH, headers });
      expect(res.status).toBe(403);
      expect(res.json()).toEqual({ error: 'forbidden' });
      expect(res.text).not.toContain('csspicker');
    }
  });

  it('returns 503 INSPECTOR_BUNDLE_NOT_FOUND when missing and retries after the bundle appears', async () => {
    tempHome = await createTempHome();
    const bundlePath = join(tempHome, 'inspector.iife.js');
    daemon = await startTestDaemon({ homeDir: tempHome, inspectorBundlePath: bundlePath });
    const { port } = daemon.handle;
    const missing = await rawRequest({ port, path: EMBED_SCRIPT_PATH });
    expect(missing.status).toBe(503);
    expect(missing.json()).toEqual({ error: EMBED_INSPECTOR_BUNDLE_NOT_FOUND });

    await writeFile(bundlePath, BUNDLE, 'utf8');
    const ready = await rawRequest({ port, path: EMBED_SCRIPT_PATH });
    expect(ready.status).toBe(200);
    expect(ready.text).toBe(BUNDLE);
  });

  it('enforces Host on the public route and keeps method validation with auth', async () => {
    tempHome = await createTempHome();
    daemon = await startTestDaemon({
      homeDir: tempHome,
      inspectorBundlePath: join(tempHome, 'missing.js'),
    });
    const { port, token } = daemon.handle;
    const foreignHost = await rawRequest({
      port,
      path: EMBED_SCRIPT_PATH,
      host: `evil.example:${port}`,
    });
    expect(foreignHost.status).toBe(403);

    const postNoToken = await rawRequest({ port, method: 'POST', path: EMBED_SCRIPT_PATH });
    expect(postNoToken.status).toBe(401);
    const postWithToken = await rawRequest({
      port,
      method: 'POST',
      path: EMBED_SCRIPT_PATH,
      headers: { [TOKEN_HEADER]: token },
    });
    expect(postWithToken.status).toBe(405);
    expect(postWithToken.headers.allow).toBe('GET');
  });
});

describe('defaultInspectorBundlePath', () => {
  it('points at the workspace embed dist bundle', () => {
    const bundlePath = defaultInspectorBundlePath();
    const expectedSuffix = join('packages', 'embed', 'dist', 'inspector.iife.js');
    expect(bundlePath).toContain(expectedSuffix);
    expect(bundlePath.endsWith(expectedSuffix)).toBe(true);
  });
});

describe('createInspectorBundleLoader', () => {
  it('caches success, does not cache failures, and resets on demand', async () => {
    const readFile = vi
      .fn<(path: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('missing'))
      .mockResolvedValue(BUNDLE);
    const loader = createInspectorBundleLoader({ filePath: '/tmp/inspector.js', readFile });

    await expect(loader.load()).resolves.toBeNull();
    await expect(loader.load()).resolves.toBe(BUNDLE);
    await expect(loader.load()).resolves.toBe(BUNDLE);
    expect(readFile).toHaveBeenCalledTimes(2);

    loader.reset();
    await expect(loader.load()).resolves.toBe(BUNDLE);
    expect(readFile).toHaveBeenCalledTimes(3);
  });
});
