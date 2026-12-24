import { request as httpRequest } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import {
  EMBED_PROXY_API_PREFIX,
  EMBED_PROXY_WS_PATH,
  EMBED_SCRIPT_PROXY_PATH,
  attachCsspickerWsProxy,
  createCsspickerProxyHandler,
  isLoopbackProxyRequestAllowed,
} from './proxy.js';
import {
  listenHttp,
  startFakeDaemon,
  type FakeDaemon,
  type RunningServer,
} from './testing/helpers.js';

const TOKEN_HEADER_LOWER = 'x-csspicker-token';
const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()?.();
  }
});

const startFront = async (
  handler: ReturnType<typeof createCsspickerProxyHandler>,
): Promise<RunningServer> => {
  const front = await listenHttp((req, res) => {
    if (handler(req, res)) {
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('fallback');
  });
  cleanups.push(() => front.close());
  return front;
};

const startDaemon = async (): Promise<FakeDaemon> => {
  const daemon = await startFakeDaemon({ inspectorBody: '/* fake inspector */' });
  cleanups.push(() => daemon.close());
  return daemon;
};

/** fetch 는 Host·Sec-Fetch-Site 를 바꿀 수 없으므로 node:http 로 보낸다. */
const requestStatus = (
  port: number,
  method: string,
  path: string,
  headers: Record<string, string>,
): Promise<number> =>
  new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        host: '127.0.0.1',
        port,
        method,
        path: `${EMBED_PROXY_API_PREFIX}${path}`,
        headers,
        agent: false,
      },
      (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode ?? 0));
      },
    );
    req.on('error', reject);
    req.end(method === 'POST' ? '{}' : undefined);
  });

describe('createCsspickerProxyHandler', () => {
  it('proxies inspector.js without exposing or attaching the master token', async () => {
    const daemon = await startDaemon();
    const front = await startFront(
      createCsspickerProxyHandler({ daemonPort: daemon.port, token: daemon.token }),
    );
    const response = await fetch(`http://127.0.0.1:${front.port}${EMBED_SCRIPT_PROXY_PATH}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/javascript; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await response.text()).toBe('/* fake inspector */');
    const inspectorRequest = daemon.requests.find((request) => request.url === '/inspector.js');
    expect(inspectorRequest?.headers['x-csspicker-token']).toBeUndefined();
    expect(JSON.stringify(response.headers)).not.toContain(daemon.token);
  });

  it('proxies API requests with the server-side token and strips CORS headers', async () => {
    const daemon = await startDaemon();
    const front = await startFront(
      createCsspickerProxyHandler({ daemonPort: daemon.port, token: daemon.token }),
    );
    const response = await fetch(
      `http://127.0.0.1:${front.port}${EMBED_PROXY_API_PREFIX}/changes?workspaceRoot=%2Ftmp%2Fapp`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
        body: JSON.stringify({ items: [] }),
      },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    const body = (await response.json()) as {
      method: string;
      path: string;
      search: string;
      body: string;
      tokenMatches: boolean;
    };
    expect(body).toMatchObject({
      method: 'POST',
      path: '/changes',
      search: '?workspaceRoot=%2Ftmp%2Fapp',
      body: JSON.stringify({ items: [] }),
      tokenMatches: true,
    });
    expect(JSON.stringify(body)).not.toContain(daemon.token);
    const apiRequest = daemon.requests.find((request) => request.url.startsWith('/changes'));
    expect(apiRequest?.headers[TOKEN_HEADER_LOWER]).toBe(daemon.token);
    expect(apiRequest?.headers.origin).toBeUndefined();
    expect(apiRequest?.headers.host).toBe(`127.0.0.1:${daemon.port}`);
  });

  it('passes through 401 and 503 responses without exposing the token', async () => {
    const daemon = await startDaemon();
    const front = await startFront(
      createCsspickerProxyHandler({ daemonPort: daemon.port, token: daemon.token }),
    );
    const unauthorized = await fetch(
      `http://127.0.0.1:${front.port}${EMBED_PROXY_API_PREFIX}/unauthorized`,
      {
        headers: { origin: 'http://localhost:3000' },
      },
    );
    expect(unauthorized.status).toBe(401);
    const unauthorizedText = await unauthorized.text();
    expect(JSON.parse(unauthorizedText)).toEqual({ error: 'unauthorized', repairRequired: true });
    expect(unauthorizedText).not.toContain(daemon.token);
  });

  it('returns 502 when the daemon is unreachable', async () => {
    const daemon = await startDaemon();
    const closedPort = daemon.port;
    await daemon.close();
    const front = await startFront(
      createCsspickerProxyHandler({ daemonPort: closedPort, token: daemon.token }),
    );
    const response = await fetch(`http://127.0.0.1:${front.port}${EMBED_SCRIPT_PROXY_PATH}`);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'daemon-unreachable' });
  });

  it('rejects foreign Origin/Referer and cross-site requests with 403, and 404s unknown proxy paths', async () => {
    const daemon = await startDaemon();
    const front = await startFront(
      createCsspickerProxyHandler({ daemonPort: daemon.port, token: daemon.token }),
    );
    const base = `http://127.0.0.1:${front.port}`;
    const denied: Array<Record<string, string>> = [
      { origin: 'https://evil.example' },
      { origin: 'null' },
      { referer: 'https://evil.example/page' },
      { 'sec-fetch-site': 'cross-site' },
    ];
    for (const headers of denied) {
      const response = await fetch(`${base}${EMBED_PROXY_API_PREFIX}/health`, { headers });
      expect(response.status, JSON.stringify(headers)).toBe(403);
      expect(await response.json()).toEqual({ error: 'forbidden' });
    }
    expect(daemon.requests.length).toBe(0);

    const allowed = await fetch(`${base}${EMBED_PROXY_API_PREFIX}/health`, {
      headers: { origin: 'http://localhost:3000', referer: 'http://localhost:3000/page' },
    });
    expect(allowed.status).toBe(200);

    const notFound = await fetch(`${base}/__csspicker/unknown`);
    expect(notFound.status).toBe(404);
    expect(await notFound.json()).toEqual({ error: 'not-found' });

    const fallback = await fetch(`${base}/other`);
    expect(fallback.status).toBe(200);
    expect(await fallback.text()).toBe('fallback');
  });

  it('sets a loopback Origin only for /style-previews/ requests (AC-15)', async () => {
    const daemon = await startDaemon();
    const front = await startFront(
      createCsspickerProxyHandler({ daemonPort: daemon.port, token: daemon.token }),
    );
    const paths = [
      '/style-previews/generate',
      '/style-previews/config',
      '/style-previews-other',
      '/previews',
      '/changes',
    ];
    for (const path of paths) {
      const response = await fetch(
        `http://127.0.0.1:${front.port}${EMBED_PROXY_API_PREFIX}${path}`,
        { headers: { origin: 'http://localhost:3000' } },
      );
      expect(response.status).toBe(200);
      await response.text();
    }
    const loopbackOrigin = `http://127.0.0.1:${daemon.port}`;
    expect(daemon.requests.map(({ url, headers }) => [url, headers.origin])).toEqual([
      ['/style-previews/generate', loopbackOrigin],
      ['/style-previews/config', loopbackOrigin],
      ['/style-previews-other', undefined],
      ['/previews', undefined],
      ['/changes', undefined],
    ]);

    const denied = await fetch(
      `http://127.0.0.1:${front.port}${EMBED_PROXY_API_PREFIX}/style-previews/config`,
      { headers: { origin: 'https://evil.example' } },
    );
    expect(denied.status).toBe(403);
    expect(daemon.requests).toHaveLength(paths.length);
  });

  it.each<[string, string, string, Record<string, string>, boolean]>([
    ['POST without headers', 'POST', 'generate', {}, false],
    ['POST with a LAN Host', 'POST', 'generate', { host: '192.168.0.5:5173' }, false],
    [
      'POST with only a loopback Referer',
      'POST',
      'generate',
      { referer: 'http://localhost:3000/', 'sec-fetch-site': 'same-origin' },
      false,
    ],
    ['POST with a loopback Origin', 'POST', 'generate', { origin: 'http://localhost:3000' }, true],
    ['GET without headers', 'GET', 'config', {}, false],
    [
      'same-origin GET with a LAN Host',
      'GET',
      'config',
      { host: '192.168.0.5:5173', 'sec-fetch-site': 'same-origin' },
      false,
    ],
    ['GET with a loopback Origin', 'GET', 'config', { origin: 'http://127.0.0.1:3000' }, true],
    ['GET with a loopback Referer', 'GET', 'config', { referer: 'http://localhost:3000/a' }, true],
    ['same-origin GET', 'GET', 'config', { 'sec-fetch-site': 'same-origin' }, true],
  ])(
    'promotes /style-previews/ only with loopback page evidence: %s (AC-15)',
    async (_name, method, route, headers, promoted) => {
      const daemon = await startDaemon();
      const front = await startFront(
        createCsspickerProxyHandler({ daemonPort: daemon.port, token: daemon.token }),
      );
      const status = await requestStatus(front.port, method, `/style-previews/${route}`, headers);
      expect(status).toBe(200);
      expect(daemon.requests).toHaveLength(1);
      expect(daemon.requests[0]?.headers.origin).toBe(
        promoted ? `http://127.0.0.1:${daemon.port}` : undefined,
      );
    },
  );

  it('rejects a LAN Origin on /style-previews/ before reaching the daemon (AC-15)', async () => {
    const daemon = await startDaemon();
    const front = await startFront(
      createCsspickerProxyHandler({ daemonPort: daemon.port, token: daemon.token }),
    );
    const lan = { host: '192.168.0.5:5173', origin: 'http://192.168.0.5:5173' };
    expect(await requestStatus(front.port, 'POST', '/style-previews/generate', lan)).toBe(403);
    expect(daemon.requests).toHaveLength(0);
  });

  it('closes the daemon connection when the client disconnects after sending the body (AC-6)', async () => {
    let received = false;
    let upstreamClosed = false;
    const upstream = await listenHttp((req, res) => {
      res.on('close', () => {
        upstreamClosed = true;
      });
      req.resume();
      req.on('end', () => {
        received = true; // 응답하지 않고 대기한다.
      });
    });
    cleanups.push(() => upstream.close());
    const logs: string[] = [];
    const front = await startFront(
      createCsspickerProxyHandler(
        { daemonPort: upstream.port, token: 'a'.repeat(64) },
        { log: (line) => logs.push(line) },
      ),
    );
    const controller = new AbortController();
    const pending = fetch(
      `http://127.0.0.1:${front.port}${EMBED_PROXY_API_PREFIX}/style-previews/generate`,
      { method: 'POST', body: '{}', signal: controller.signal },
    ).catch((error: unknown) => error);
    await vi.waitFor(() => expect(received).toBe(true));
    expect(upstreamClosed).toBe(false);
    controller.abort();
    await pending;
    await vi.waitFor(() => expect(upstreamClosed).toBe(true));
    expect(logs).toEqual([]);
  });

  it('validates loopback proxy request headers', () => {
    const req = (headers: Record<string, string>) =>
      ({ headers }) as unknown as Parameters<typeof isLoopbackProxyRequestAllowed>[0];
    expect(isLoopbackProxyRequestAllowed(req({}))).toBe(true);
    expect(isLoopbackProxyRequestAllowed(req({ origin: 'http://127.0.0.1:5173' }))).toBe(true);
    expect(isLoopbackProxyRequestAllowed(req({ origin: 'http://[::1]:5173' }))).toBe(true);
    expect(isLoopbackProxyRequestAllowed(req({ origin: 'http://localhost:5173' }))).toBe(true);
    expect(isLoopbackProxyRequestAllowed(req({ origin: 'https://evil.example' }))).toBe(false);
    expect(isLoopbackProxyRequestAllowed(req({ referer: 'https://evil.example/x' }))).toBe(false);
    expect(isLoopbackProxyRequestAllowed(req({ 'sec-fetch-site': 'cross-site' }))).toBe(false);
  });
});

describe('attachCsspickerWsProxy', () => {
  it('bridges /__csspicker/ws to the daemon with server-side token protocols and no Origin', async () => {
    const daemon = await startDaemon();
    const front = await listenHttp((_req, res) => {
      res.writeHead(404);
      res.end();
    });
    cleanups.push(() => front.close());
    attachCsspickerWsProxy(front.server, { daemonPort: daemon.port, token: daemon.token });

    const client = new WebSocket(
      `ws://127.0.0.1:${front.port}${EMBED_PROXY_WS_PATH}`,
      ['csspicker'],
      {
        headers: { origin: 'http://localhost:3000' },
      },
    );
    await new Promise<void>((resolve, reject) => {
      client.once('open', () => resolve());
      client.once('error', reject);
    });
    const messages: string[] = [];
    client.on('message', (data) => messages.push(String(data)));
    client.send('hello');
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('ws message timeout')), 2_000);
      client.on('message', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    expect(messages).toEqual(['echo:hello']);
    expect(daemon.wsConnections.length).toBe(1);
    expect(daemon.wsConnections[0]?.protocols).toContain(`csspicker.token.${daemon.token}`);
    expect(daemon.wsConnections[0]?.origin).toBeUndefined();
    client.close();
    await new Promise<void>((resolve) => {
      client.once('close', () => resolve());
    });
  });

  it('rejects non-loopback WS origins with 403 and ignores other upgrade paths', async () => {
    const daemon = await startDaemon();
    const otherUpgrades: string[] = [];
    const front = await listenHttp((_req, res) => {
      res.writeHead(404);
      res.end();
    });
    cleanups.push(() => front.close());
    attachCsspickerWsProxy(front.server, { daemonPort: daemon.port, token: daemon.token });
    front.server.on('upgrade', (req, socket) => {
      if (req.url === EMBED_PROXY_WS_PATH) {
        return;
      }
      otherUpgrades.push(req.url ?? '');
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
    });

    const rejected = new WebSocket(
      `ws://127.0.0.1:${front.port}${EMBED_PROXY_WS_PATH}`,
      ['csspicker'],
      {
        headers: { origin: 'https://evil.example' },
      },
    );
    const status = await new Promise<number>((resolve, reject) => {
      rejected.once('open', () => reject(new Error('expected rejection')));
      rejected.once('unexpected-response', (_req, res) => resolve(res.statusCode ?? 0));
      rejected.once('error', () => {});
    });
    expect(status).toBe(403);
    expect(daemon.wsConnections.length).toBe(0);

    const other = new WebSocket(`ws://127.0.0.1:${front.port}/vite-hmr`, ['vite-hmr']);
    await new Promise<void>((resolve) => {
      other.once('error', () => resolve());
      other.once('unexpected-response', () => resolve());
      other.once('open', () => resolve());
    });
    expect(otherUpgrades).toEqual(['/vite-hmr']);
    other.terminate();
  });
});
