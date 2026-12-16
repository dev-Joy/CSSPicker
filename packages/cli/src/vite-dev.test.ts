import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';
import { startFakeDaemon, getFreePort, type FakeDaemon } from './testing/helpers.js';
import { detectViteProject, startViteDev } from './vite-dev.js';

const tempDirs: string[] = [];
const makeTemp = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'csspicker-cli-vite-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('detectViteProject', () => {
  it('detects vite config files or vite in package.json dependencies', async () => {
    const configDir = await makeTemp();
    await writeFile(join(configDir, 'vite.config.ts'), 'export default {};\n', 'utf8');
    await expect(detectViteProject(configDir)).resolves.toBe(true);

    const depsDir = await makeTemp();
    await writeFile(
      join(depsDir, 'package.json'),
      JSON.stringify({ devDependencies: { vite: '^8.0.0' } }),
      'utf8',
    );
    await expect(detectViteProject(depsDir)).resolves.toBe(true);

    const plainDir = await makeTemp();
    await writeFile(
      join(plainDir, 'package.json'),
      JSON.stringify({ scripts: { dev: 'node x' } }),
      'utf8',
    );
    await expect(detectViteProject(plainDir)).resolves.toBe(false);
  });
});

describe('startViteDev', () => {
  it('injects the embed script tag and serves /__csspicker/* through Vite middlewares', async () => {
    const cwd = await makeTemp();
    await writeFile(
      join(cwd, 'index.html'),
      '<!doctype html><html><head><title>vite fixture</title></head><body>ok</body></html>',
      'utf8',
    );
    let daemon: FakeDaemon | undefined;
    let handle: Awaited<ReturnType<typeof startViteDev>> | undefined;
    try {
      daemon = await startFakeDaemon({ inspectorBody: '/* vite fake inspector */' });
      const port = await getFreePort();
      handle = await startViteDev({
        cwd,
        port,
        proxyTarget: { daemonPort: daemon.port, token: daemon.token },
        logLevel: 'silent',
        createServerFn: createServer,
      });
      const base = `http://localhost:${handle.port}`;
      const htmlResponse = await fetch(`${base}/`);
      expect(htmlResponse.status).toBe(200);
      const html = await htmlResponse.text();
      expect(html).toContain('<script src="/__csspicker/inspector.js" defer></script>');
      expect(html.indexOf('/__csspicker/inspector.js')).toBeLessThan(html.indexOf('</head>'));

      const script = await fetch(`${base}/__csspicker/inspector.js`);
      expect(script.status).toBe(200);
      expect(await script.text()).toBe('/* vite fake inspector */');

      const api = await fetch(`${base}/__csspicker/api/health`, {
        headers: { origin: `http://localhost:${handle.port}` },
      });
      expect(api.status).toBe(200);
      const body = (await api.json()) as { ok: boolean; service: string };
      expect(body).toMatchObject({ ok: true, service: 'csspicker-daemon' });
      const healthRequest = daemon.requests.find((request) => request.url === '/health');
      expect(healthRequest?.headers['x-csspicker-token']).toBe(daemon.token);
    } finally {
      await handle?.close();
      await daemon?.close();
    }
  });
});
