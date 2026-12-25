import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { detectGenericDevCommand, startGenericDev } from './generic-dev.js';
import { getFreePort, startFakeDaemon, type FakeDaemon } from './testing/helpers.js';

const tempDirs: string[] = [];
const makeTemp = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'csspicker-cli-generic-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const UPSTREAM_SCRIPT = `
const http = require('node:http');
const port = Number(process.env.PORT);
const host = process.env.HOST || '127.0.0.1';
http.createServer((req, res) => {
  if (req.url === '/json') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, host: req.headers.host, path: req.url }));
    return;
  }
  if (req.url === '/nohead') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<p>no head</p>');
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><html><head><title>app</title></head><body>hi</body></html>');
}).listen(port, host);
`;

/** 지금까지 받은 요청·업그레이드 수를 돌려준다(현재 요청 제외). */
const COUNTING_SCRIPT = `
const http = require('node:http');
let received = 0;
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ received }));
  received += 1;
});
server.on('upgrade', (req, socket) => {
  received += 1;
  socket.destroy();
});
server.listen(Number(process.env.PORT), process.env.HOST);
`;

describe('detectGenericDevCommand', () => {
  it('detects scripts.dev/start and the package manager lockfile', async () => {
    const dir = await makeTemp();
    await writeFile(
      join(dir, 'package.json'),
      JSON.stringify({ scripts: { dev: 'next dev' } }),
      'utf8',
    );
    await writeFile(join(dir, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n', 'utf8');
    await expect(detectGenericDevCommand(dir)).resolves.toEqual(['pnpm', 'run', 'dev']);

    await rm(join(dir, 'pnpm-lock.yaml'));
    await writeFile(join(dir, 'yarn.lock'), '', 'utf8');
    await expect(detectGenericDevCommand(dir)).resolves.toEqual(['yarn', 'dev']);

    await writeFile(
      join(dir, 'package.json'),
      JSON.stringify({ scripts: { start: 'node server.js' } }),
      'utf8',
    );
    await rm(join(dir, 'yarn.lock'));
    await writeFile(join(dir, 'package-lock.json'), '{}', 'utf8');
    await expect(detectGenericDevCommand(dir)).resolves.toEqual(['npm', 'run', 'start']);
  });

  it('rejects projects without package.json or dev/start scripts', async () => {
    const dir = await makeTemp();
    await expect(detectGenericDevCommand(dir)).rejects.toThrow(/No package.json/);
    await writeFile(join(dir, 'package.json'), JSON.stringify({ scripts: { build: 'x' } }), 'utf8');
    await expect(detectGenericDevCommand(dir)).rejects.toThrow(/No "dev" or "start"/);
  });
});

describe('startGenericDev', () => {
  it('injects the script tag into HTML, passes JSON through, and proxies /__csspicker/* to the daemon', async () => {
    let daemon: FakeDaemon | undefined;
    let handle: Awaited<ReturnType<typeof startGenericDev>> | undefined;
    try {
      daemon = await startFakeDaemon({ inspectorBody: '/* generic fake inspector */' });
      const frontPort = await getFreePort();
      handle = await startGenericDev({
        cwd: process.cwd(),
        env: {},
        proxyTarget: { daemonPort: daemon.port, token: daemon.token },
        command: [process.execPath, '-e', UPSTREAM_SCRIPT],
        frontPort,
        readinessTimeoutMs: 10_000,
      });
      const base = `http://127.0.0.1:${frontPort}`;

      const htmlResponse = await fetch(`${base}/`);
      expect(htmlResponse.status).toBe(200);
      const html = await htmlResponse.text();
      expect(html).toContain('<script src="/__csspicker/inspector.js" defer></script>');
      expect(html.indexOf('/__csspicker/inspector.js')).toBeLessThan(html.indexOf('</head>'));
      expect(htmlResponse.headers.get('content-length')).toBe(String(Buffer.byteLength(html)));

      const noHead = await fetch(`${base}/nohead`);
      expect(await noHead.text()).toBe(
        '<p>no head</p><script src="/__csspicker/inspector.js" defer></script>',
      );

      const jsonResponse = await fetch(`${base}/json`);
      expect(jsonResponse.headers.get('content-type')).toContain('application/json');
      expect(await jsonResponse.json()).toMatchObject({ ok: true, path: '/json' });

      const scriptResponse = await fetch(`${base}/__csspicker/inspector.js`);
      expect(scriptResponse.status).toBe(200);
      expect(await scriptResponse.text()).toBe('/* generic fake inspector */');

      const apiResponse = await fetch(`${base}/__csspicker/api/health`, {
        headers: { origin: `http://localhost:${frontPort}` },
      });
      expect(apiResponse.status).toBe(200);
      const apiBody = (await apiResponse.json()) as { ok: boolean; service: string };
      expect(apiBody).toMatchObject({ ok: true, service: 'csspicker-daemon' });
      expect(JSON.stringify(apiBody)).not.toContain(daemon.token);
      const healthRequest = daemon.requests.find((request) => request.url === '/health');
      expect(healthRequest?.headers['x-csspicker-token']).toBe(daemon.token);

      const foreign = await fetch(`${base}/__csspicker/api/health`, {
        headers: { origin: 'https://evil.example' },
      });
      expect(foreign.status).toBe(403);
    } finally {
      await handle?.close();
      await daemon?.close();
    }
  });

  it('rejects non-loopback Hosts before reaching the dev server (AC-2)', async () => {
    const frontPort = await getFreePort();
    const handle = await startGenericDev({
      cwd: process.cwd(),
      env: {},
      proxyTarget: { daemonPort: 1, token: 'x'.repeat(16) },
      command: [process.execPath, '-e', COUNTING_SCRIPT],
      frontPort,
      readinessTimeoutMs: 10_000,
    });
    try {
      const send = (host: string): Promise<{ status: number; body: string }> =>
        new Promise((resolve, reject) => {
          const req = httpRequest(
            { host: '127.0.0.1', port: frontPort, path: '/', headers: { host }, agent: false },
            (res) => {
              let body = '';
              res.on('data', (chunk: Buffer) => (body += chunk.toString('utf8')));
              res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
            },
          );
          req.on('error', reject);
          req.end();
        });
      const upgrade = (host: string): Promise<number> =>
        new Promise((resolve, reject) => {
          const client = new WebSocket(`ws://127.0.0.1:${frontPort}/hmr`, { headers: { host } });
          client.once('unexpected-response', (_req, res) => {
            resolve(res.statusCode ?? 0);
            client.terminate();
          });
          client.on('error', reject);
        });

      expect(await send('evil.example:3000')).toEqual({
        status: 403,
        body: '{"error":"forbidden"}',
      });
      expect(await upgrade('evil.example:3000')).toBe(403);
      // 허용된 첫 요청 시점의 누계가 0 이면 앞선 두 요청은 개발 서버에 닿지 않았다.
      expect(await send(`localhost:${frontPort}`)).toEqual({
        status: 200,
        body: '{"received":0}',
      });
    } finally {
      await handle.close();
    }
  });

  it('close() completes within 1s while /__csspicker/ws is open (AC-7)', async () => {
    const daemon = await startFakeDaemon();
    const frontPort = await getFreePort();
    const handle = await startGenericDev({
      cwd: process.cwd(),
      env: {},
      proxyTarget: { daemonPort: daemon.port, token: daemon.token },
      command: [process.execPath, '-e', UPSTREAM_SCRIPT],
      frontPort,
      readinessTimeoutMs: 10_000,
    });
    const client = new WebSocket(`ws://127.0.0.1:${frontPort}/__csspicker/ws`, ['csspicker']);
    let timer: NodeJS.Timeout | undefined;
    try {
      const echoed = new Promise<string>((resolve, reject) => {
        client.once('message', (data) => resolve(String(data)));
        client.once('error', reject);
      });
      client.once('open', () => client.send('hi'));
      expect(await echoed).toBe('echo:hi');
      const clientClosed = new Promise<void>((resolve) => {
        client.once('close', () => resolve());
      });

      const outcome = await Promise.race([
        Promise.all([handle.close(), handle.close(), handle.closed, clientClosed]).then(
          () => 'closed',
        ),
        new Promise<string>((resolve) => {
          timer = setTimeout(() => resolve('timeout'), 1_000);
        }),
      ]);
      expect(outcome).toBe('closed');
    } finally {
      clearTimeout(timer);
      client.terminate();
      await handle.close();
      await daemon.close();
    }
  });

  it('fails clearly when the dev command exits before listening', async () => {
    const frontPort = await getFreePort();
    await expect(
      startGenericDev({
        cwd: process.cwd(),
        env: {},
        proxyTarget: { daemonPort: 1, token: 'x'.repeat(16) },
        command: [process.execPath, '-e', 'process.stderr.write("boom"); process.exit(2);'],
        frontPort,
        readinessTimeoutMs: 5_000,
      }),
    ).rejects.toThrow(/exited before becoming ready \(code 2\): boom/);
  });
});
