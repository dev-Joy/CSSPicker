import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, request as httpRequest, type IncomingMessage } from 'node:http';
import { connect as netConnect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Duplex } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WebSocket, { WebSocketServer } from 'ws';
// 실제 데몬의 권한 분류와 결합해 확인하는 테스트 전용 import 다(제품 코드는 데몬을 import 하지 않는다).
// oxlint-disable-next-line no-restricted-imports
import { createLogger, startDaemon as startRealDaemon, type DaemonHandle } from '@csspicker/daemon';
import type { PostPreviewRequestInput, StylePendingChangeDraftInput } from '@csspicker/shared';
import {
  EMBED_PROXY_API_PREFIX,
  EMBED_PROXY_WS_PATH,
  EMBED_SCRIPT_PROXY_PATH,
  WS_PROXY_MAX_PAYLOAD_BYTES,
  WS_PROXY_MAX_PENDING_BYTES,
  WS_PROXY_MAX_PENDING_MESSAGES,
  attachCsspickerWsProxy,
  createCsspickerProxyHandler,
  isLoopbackHost,
  isLoopbackProxyRequestAllowed,
} from './proxy.js';
import {
  getFreePort,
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

const REJECTED_HOSTS = [
  '',
  'evil.example:3000',
  'localhost.evil.com:3000',
  '127.0.0.1@evil.com:3000',
  '127.0.0.1:99999',
  '127.0.0.1:3000/x',
  '[::1]:3000 extra',
] as const;

/** Host 를 그대로 보내기 위해 소켓에 직접 쓰고 서버가 연결을 닫을 때까지 받은 응답을 돌려준다. */
const rawExchange = (port: number, lines: readonly string[]): Promise<string> =>
  new Promise((resolve, reject) => {
    const socket = netConnect({ host: '127.0.0.1', port });
    const chunks: Buffer[] = [];
    socket.on('data', (chunk: Buffer) => chunks.push(chunk));
    socket.once('error', reject);
    socket.once('close', () => resolve(Buffer.concat(chunks).toString('utf8')));
    const connection = lines.some((line) => line.startsWith('Connection:'))
      ? []
      : ['Connection: close'];
    socket.write(`${[...lines, ...connection].join('\r\n')}\r\n\r\n`);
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
    expect(apiRequest?.headers.origin).toBe(`http://127.0.0.1:${daemon.port}`);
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

  it('sets a loopback Origin for every API path, keeping the /style-previews/ evidence rule (AC-5)', async () => {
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
      ['/style-previews-other', loopbackOrigin],
      ['/previews', loopbackOrigin],
      ['/changes', loopbackOrigin],
    ]);

    // 브라우저 근거가 없는 요청: 일반 경로는 설정하고 /style-previews/ 만 설정하지 않는다.
    daemon.requests.length = 0;
    expect(await requestStatus(front.port, 'GET', '/changes', {})).toBe(200);
    expect(await requestStatus(front.port, 'GET', '/style-previews/config', {})).toBe(200);
    expect(daemon.requests.map(({ url, headers }) => [url, headers.origin])).toEqual([
      ['/changes', loopbackOrigin],
      ['/style-previews/config', undefined],
    ]);
    daemon.requests.length = 0;

    const denied = await fetch(
      `http://127.0.0.1:${front.port}${EMBED_PROXY_API_PREFIX}/style-previews/config`,
      { headers: { origin: 'https://evil.example' } },
    );
    expect(denied.status).toBe(403);
    expect(daemon.requests).toHaveLength(0);
  });

  it.each<[string, string, string, Record<string, string>, boolean]>([
    ['POST without headers', 'POST', 'generate', {}, false],
    [
      'POST with only a loopback Referer',
      'POST',
      'generate',
      { referer: 'http://localhost:3000/', 'sec-fetch-site': 'same-origin' },
      false,
    ],
    ['POST with a loopback Origin', 'POST', 'generate', { origin: 'http://localhost:3000' }, true],
    ['GET without headers', 'GET', 'config', {}, false],
    ['GET with a loopback Origin', 'GET', 'config', { origin: 'http://127.0.0.1:3000' }, true],
    ['GET with a loopback Referer', 'GET', 'config', { referer: 'http://localhost:3000/a' }, true],
    ['same-origin GET', 'GET', 'config', { 'sec-fetch-site': 'same-origin' }, true],
    ['unparsed GET without headers', 'GET', 'unparsed', {}, false],
    ['unparsed same-origin GET', 'GET', 'unparsed', { 'sec-fetch-site': 'same-origin' }, true],
    ...['PUT', 'POST', 'DELETE'].flatMap(
      (method): [string, string, string, Record<string, string>, boolean][] => [
        [
          `unparsed ${method} with only a loopback Referer`,
          method,
          'unparsed',
          { referer: 'http://localhost:3000/', 'sec-fetch-site': 'same-origin' },
          false,
        ],
        [
          `unparsed ${method} with a loopback Origin`,
          method,
          'unparsed',
          { origin: 'http://localhost:3000' },
          true,
        ],
      ],
    ),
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

  it.each<[string, string, string, Record<string, string>]>([
    ['POST with a LAN Host', 'POST', 'generate', { host: '192.168.0.5:5173' }],
    [
      'same-origin GET with a LAN Host',
      'GET',
      'config',
      { host: '192.168.0.5:5173', 'sec-fetch-site': 'same-origin' },
    ],
    [
      'POST with a LAN Host and Origin',
      'POST',
      'generate',
      { host: '192.168.0.5:5173', origin: 'http://192.168.0.5:5173' },
    ],
    [
      'POST with a LAN Origin on a loopback Host',
      'POST',
      'generate',
      { origin: 'http://192.168.0.5:5173' },
    ],
  ])(
    'rejects /style-previews/ before reaching the daemon: %s',
    async (_name, method, route, headers) => {
      const daemon = await startDaemon();
      const front = await startFront(
        createCsspickerProxyHandler({ daemonPort: daemon.port, token: daemon.token }),
      );
      expect(await requestStatus(front.port, method, `/style-previews/${route}`, headers)).toBe(
        403,
      );
      expect(daemon.requests).toHaveLength(0);
    },
  );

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
      ({
        headers: { host: '127.0.0.1:5173', ...headers },
      }) as unknown as Parameters<typeof isLoopbackProxyRequestAllowed>[0];
    expect(isLoopbackProxyRequestAllowed(req({}))).toBe(true);
    expect(isLoopbackProxyRequestAllowed(req({ origin: 'http://127.0.0.1:5173' }))).toBe(true);
    expect(isLoopbackProxyRequestAllowed(req({ origin: 'http://[::1]:5173' }))).toBe(true);
    expect(isLoopbackProxyRequestAllowed(req({ origin: 'http://localhost:5173' }))).toBe(true);
    expect(isLoopbackProxyRequestAllowed(req({ origin: 'https://evil.example' }))).toBe(false);
    expect(isLoopbackProxyRequestAllowed(req({ referer: 'https://evil.example/x' }))).toBe(false);
    expect(isLoopbackProxyRequestAllowed(req({ 'sec-fetch-site': 'cross-site' }))).toBe(false);
    expect(isLoopbackProxyRequestAllowed(req({ host: 'evil.example:5173' }))).toBe(false);
    expect(
      isLoopbackProxyRequestAllowed(
        req({ host: 'evil.example:5173', origin: 'http://localhost:5173' }),
      ),
    ).toBe(false);
  });

  it.each(REJECTED_HOSTS)('rejects Host %j on every proxy path (AC-1)', async (host) => {
    const daemon = await startDaemon();
    const front = await startFront(
      createCsspickerProxyHandler({ daemonPort: daemon.port, token: daemon.token }),
    );
    for (const path of [`${EMBED_PROXY_API_PREFIX}/changes`, EMBED_SCRIPT_PROXY_PATH]) {
      const response = await rawExchange(front.port, [`GET ${path} HTTP/1.1`, `Host: ${host}`]);
      expect(response).toMatch(/^HTTP\/1\.1 403 /);
      expect(response).toContain('{"error":"forbidden"}');
      expect(response).not.toContain(daemon.token);
    }
    expect(daemon.requests).toHaveLength(0);
  });

  it('rejects a request without Host (HTTP/1.0) before reaching the daemon (AC-1)', async () => {
    const daemon = await startDaemon();
    const front = await startFront(
      createCsspickerProxyHandler({ daemonPort: daemon.port, token: daemon.token }),
    );
    // HTTP/1.1 의 Host 누락은 Node 가 먼저 400 으로 거부하므로 HTTP/1.0 으로 확인한다.
    const response = await rawExchange(front.port, [
      `GET ${EMBED_PROXY_API_PREFIX}/changes HTTP/1.0`,
    ]);
    expect(response).toMatch(/^HTTP\/1\.1 403 /);
    expect(daemon.requests).toHaveLength(0);
  });

  it.each(['127.0.0.1', 'localhost', 'LOCALHOST', '[::1]'])(
    'accepts the loopback Host %s (AC-1)',
    async (name) => {
      const daemon = await startDaemon();
      const front = await startFront(
        createCsspickerProxyHandler({ daemonPort: daemon.port, token: daemon.token }),
      );
      const headers = { host: `${name}:${front.port}` };
      expect(await requestStatus(front.port, 'GET', '/changes', headers)).toBe(200);
      expect(daemon.requests).toHaveLength(1);
    },
  );
});

describe('isLoopbackHost', () => {
  it.each([
    '127.0.0.1',
    'localhost',
    '[::1]',
    '127.0.0.1:1',
    'localhost:3000',
    'LOCALHOST:3000',
    'LocalHost',
    '[::1]:65535',
  ])('accepts %j', (host) => {
    expect(isLoopbackHost(host)).toBe(true);
  });

  it.each([
    undefined,
    '',
    ' ',
    'evil.example:3000',
    'localhost.evil.com:3000',
    'localhost.',
    '127.0.0.1@evil.com:3000',
    'evil@127.0.0.1:3000',
    '127.0.0.1:',
    '127.0.0.1:0',
    '127.0.0.1:03000',
    '127.0.0.1:65536',
    '127.0.0.1:99999',
    '127.0.0.1:3000/x',
    '127.0.0.1:3000?x',
    '127.0.0.1:3000#x',
    '[::1]:3000 extra',
    ' localhost:3000',
    'localhost:3000\n',
    'localhost\t',
    '::1',
    '[::1',
    '[::ffff:127.0.0.1]',
    '0.0.0.0:3000',
    '127.0.0.2',
    '192.168.0.5:5173',
    // URL 파서가 루프백으로 정규화하는 표기도 허용하지 않는다.
    '127.1',
    '2130706433',
    '0x7f.1',
    'localhos%74',
  ])('rejects %j', (host) => {
    expect(isLoopbackHost(host)).toBe(false);
  });
});

describe('proxy with the real daemon (AC-4)', () => {
  const previewBody: PostPreviewRequestInput = {
    title: 'Card preview',
    variants: ['v1', 'v2'].map((variantId) => ({
      variantId,
      label: variantId,
      patches: [
        {
          target: { kind: 'selector' as const, cssSelector: '.card' },
          declarations: [{ property: 'color', value: 'red' }],
        },
      ],
    })),
  };
  const changeItem = (): StylePendingChangeDraftInput => ({
    clientChangeId: randomUUID(),
    origin: 'http://localhost:5173',
    pageUrl: 'http://localhost:5173/',
    tabId: 1,
    reactTarget: {
      reactVersion: '19.0.0',
      fiberKey: '__reactFiber$',
      location: { file: 'src/Button.tsx', line: 1, column: 1, source: 'debugSource' },
      componentChain: [{ name: 'Button', isUserCode: true }],
      slotSelector: 'button',
      scope: 'instance',
    },
    styleContext: {
      detectedSystem: 'tailwind-v4',
      cssLayers: [],
      hasUnlayeredConflict: false,
      recommendedEdit: 'jsx-classname',
    },
    changes: [
      { property: 'padding', before: null, beforeComputed: '8px', after: '12px', unit: 'px' },
    ],
  });

  const setup = async () => {
    const homeDir = await mkdtemp(join(tmpdir(), 'csspicker-cli-proxy-'));
    cleanups.push(() => rm(homeDir, { recursive: true, force: true }));
    const logs: string[] = [];
    const startPort = await getFreePort();
    const daemon: DaemonHandle = await startRealDaemon({
      homeDir,
      startPort,
      portRangeEnd: Math.min(startPort + 9, 65_535),
      logger: createLogger({ sink: (line) => logs.push(line) }),
      deps: {
        cwdQuery: async () => null,
        llmFetch: async () => {
          throw new Error('unexpected LLM call in test');
        },
      },
    });
    cleanups.push(() => daemon.close());
    const front = await startFront(
      createCsspickerProxyHandler(
        { daemonPort: daemon.port, token: daemon.token },
        { log: (line) => logs.push(line) },
      ),
    );
    const send = async (
      base: string,
      method: string,
      path: string,
      body: unknown,
      headers: Record<string, string>,
    ) => {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: { 'content-type': 'application/json', ...headers },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await response.text();
      logs.push(JSON.stringify([...response.headers]), text);
      return { status: response.status, json: JSON.parse(text) as unknown };
    };
    return {
      port: front.port,
      /** MCP 서버처럼 Origin 없이 데몬을 직접 호출한다. */
      mcp: (method: string, path: string, body?: unknown) =>
        send(`http://127.0.0.1:${daemon.port}`, method, path, body, {
          [TOKEN_HEADER_LOWER]: daemon.token,
        }),
      /** 패널처럼 프록시를 거쳐 호출한다. */
      panel: (
        method: string,
        path: string,
        body?: unknown,
        headers: Record<string, string> = { origin: 'http://localhost:3000' },
      ) =>
        send(
          `http://127.0.0.1:${front.port}${EMBED_PROXY_API_PREFIX}`,
          method,
          path,
          body,
          headers,
        ),
      expectNoToken: () => expect(logs.some((line) => line.includes(daemon.token))).toBe(false),
    };
  };

  it('allows preview decisions from the panel', async () => {
    const { mcp, panel, expectNoToken } = await setup();
    const created = await mcp('POST', '/previews', previewBody);
    expect(created.status).toBe(200);
    const { previewId } = (created.json as { preview: { previewId: string } }).preview;
    const path = `/previews/${encodeURIComponent(previewId)}/decision`;

    const selected = await panel('POST', path, { action: 'select', variantId: 'v2' });
    expect(selected).toMatchObject({ status: 200, json: { preview: { activeVariantId: 'v2' } } });
    const revised = await panel('POST', path, { action: 'revise', feedback: 'softer' });
    expect(revised.status).toBe(200);
    const approved = await panel('POST', path, { action: 'approve' });
    expect(approved).toMatchObject({ status: 200, json: { preview: { status: 'approved' } } });

    const other = await mcp('POST', '/previews', previewBody);
    const otherId = (other.json as { preview: { previewId: string } }).preview.previewId;
    const rejected = await panel('POST', `/previews/${encodeURIComponent(otherId)}/decision`, {
      action: 'reject',
    });
    expect(rejected).toMatchObject({ status: 200, json: { preview: { status: 'rejected' } } });
    expectNoToken();
  });

  it('force-releases claimed changes with only ids', async () => {
    const { mcp, panel, expectNoToken } = await setup();
    const posted = await panel('POST', '/changes', { items: [changeItem()] });
    expect(posted.status).toBe(200);
    const id = (posted.json as { changes: Array<{ id: string }> }).changes[0]?.id;
    const claimed = await mcp('POST', '/changes/claim', { ids: [id] });
    expect(claimed).toMatchObject({ status: 200, json: { claimed: [{ id }] } });

    const released = await panel('POST', '/changes/release', { ids: [id] });
    expect(released).toEqual({ status: 200, json: { releasedIds: [id], notFoundIds: [] } });
    expectNoToken();
  });

  it('blocks MCP-only routes and /style-previews/ without page evidence', async () => {
    const { panel, expectNoToken } = await setup();
    const forbidden = { status: 403, json: { error: 'forbidden' } };
    const callers: Array<Record<string, string>> = [{ origin: 'http://localhost:3000' }, {}];
    for (const headers of callers) {
      expect(await panel('POST', '/previews', previewBody, headers)).toEqual(forbidden);
      expect(await panel('POST', '/pair/code', undefined, headers)).toEqual(forbidden);
    }
    expect(await panel('GET', '/style-previews/config', undefined, {})).toEqual(forbidden);
    expect((await panel('GET', '/style-previews/config')).status).toBe(200);
    expect((await panel('GET', '/previews?workspaceRoot=%2Fwork%2Fapp')).status).toBe(200);
    expectNoToken();
  });

  // [api 접두사 뒤에 붙는 경로의 앞부분, 기대 상태]. 데몬이 해석하는 경로로 판정해야 한다.
  it.each<[string, number]>([
    ['//x/', 400],
    ['//', 400],
    ['/\\x/', 400],
    ['\\\\x/', 400],
    ['/.//x/', 400],
    ['/%2e//x/', 400],
    ['/x/..//x/', 400],
    ['/../api//x/', 400],
    ['/./', 403],
    ['/x/../', 403],
    ['/x/%2e%2e/', 403],
    ['\\', 403],
    ['/%2F/', 404],
    ['/%2Fx/', 404],
  ])('does not promote disguised paths: %j', async (prefix, expected) => {
    const { port } = await setup();
    const statusOf = (method: string, path: string, headers: Record<string, string> = {}) =>
      requestStatus(port, method, `${prefix}${path}`, headers);
    expect(await statusOf('GET', 'style-previews/config')).toBe(expected);
    expect(await statusOf('POST', 'style-previews/generate')).toBe(expected);
    expect(await statusOf('POST', 'auth/bootstrap')).toBe(expected);
    const origin = { origin: 'http://localhost:3000' };
    expect(await statusOf('POST', 'previews', origin)).toBe(expected);
    expect(await statusOf('POST', 'pair/code', origin)).toBe(expected);
  });

  it.each([
    'foo://h/__csspicker/api/\\[/x',
    'foo://h/__csspicker/api/\\x:99999/changes',
    'foo://h/__csspicker/api/\\%zz/changes',
    'foo://h/__csspicker/api/\\',
    'foo://h/__csspicker/api/\\x/changes',
    'foo://h/__csspicker/api/\\x/style-previews/config',
    'foo://h/__csspicker/api/changes',
    'foo://h/__csspicker/inspector.js',
    'http://h/__csspicker/api/\\[/x',
    '/__csspicker/api/\\[/x',
    '/__csspicker/api//x:99999/changes',
    'http://[/__csspicker/api/changes',
  ])('answers 400 to the malformed request target %j and keeps serving', async (target) => {
    const { port, expectNoToken } = await setup();
    const get = (requestTarget: string): Promise<string> =>
      rawExchange(port, [`GET ${requestTarget} HTTP/1.1`, 'Host: localhost']);
    const response = await get(target);
    expect(response).toMatch(/^HTTP\/1\.1 400 /);
    expect(response).toContain('{"error":"invalid-request"}');
    expect(await get('/__csspicker/api/health')).toMatch(/^HTTP\/1\.1 200 /);
    expectNoToken();
  });

  it('accepts absolute-form http targets, queries and encoded ids', async () => {
    const { mcp, port } = await setup();
    const created = await mcp('POST', '/previews', previewBody);
    const { previewId } = (created.json as { preview: { previewId: string } }).preview;
    const encodedId = [...previewId]
      .map((char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`)
      .join('');
    for (const target of [
      'http://localhost/__csspicker/api/health',
      '/__csspicker/api/previews?workspaceRoot=%2Fwork%2Fapp',
      `/__csspicker/api/previews/${encodedId}`,
    ]) {
      const response = await rawExchange(port, [`GET ${target} HTTP/1.1`, 'Host: localhost']);
      expect(response, target).toMatch(/^HTTP\/1\.1 200 /);
    }
  });

  it('keeps /auth/bootstrap and empty-segment variants forbidden through the proxy', async () => {
    const { port } = await setup();
    const callers: Array<Record<string, string>> = [{ origin: 'http://localhost:3000' }, {}];
    for (const headers of callers) {
      for (const path of ['/auth/bootstrap', '/auth//bootstrap', '/auth/bootstrap/?a=1']) {
        expect(await requestStatus(port, 'POST', path, headers), path).toBe(403);
      }
    }
    expect(await requestStatus(port, 'GET', '/style-previews//config', {})).toBe(403);
    expect(await requestStatus(port, 'GET', '/style%2Dpreviews/config', {})).toBe(404);
  });
});

const startWsFront = async (daemonPort: number, token = 'a'.repeat(64)) => {
  const front = await listenHttp((_req, res) => {
    res.writeHead(404);
    res.end();
  });
  cleanups.push(() => front.close());
  const proxy = attachCsspickerWsProxy(front.server, { daemonPort, token });
  return { port: front.port, proxy };
};

const openClient = async (port: number): Promise<WebSocket> => {
  const client = new WebSocket(`ws://127.0.0.1:${port}${EMBED_PROXY_WS_PATH}`, ['csspicker']);
  cleanups.push(async () => client.terminate());
  await new Promise<void>((resolve, reject) => {
    client.once('open', () => resolve());
    client.once('error', reject);
  });
  client.on('error', () => {});
  return client;
};

const closeInfo = (client: WebSocket): Promise<{ code: number; reason: string }> =>
  new Promise((resolve) => {
    client.once('close', (code, reason) => resolve({ code, reason: String(reason) }));
  });

const roundTrip = (client: WebSocket): Promise<void> =>
  new Promise((resolve) => {
    client.once('pong', () => resolve());
    client.ping();
  });

const upgradeStatus = (port: number, headers: Record<string, string> = {}): Promise<number> =>
  new Promise((resolve, reject) => {
    const client = new WebSocket(`ws://127.0.0.1:${port}${EMBED_PROXY_WS_PATH}`, ['csspicker'], {
      headers,
    });
    client.once('open', () => {
      client.terminate();
      reject(new Error('expected rejection'));
    });
    client.once('unexpected-response', (_req, res) => {
      resolve(res.statusCode ?? 0);
      client.terminate();
    });
    client.on('error', reject);
  });

type HeldUpgrade = { readonly accept: () => void; readonly closed: Promise<void> };

/** 업그레이드 응답을 accept() 까지 미뤄 프록시의 업스트림을 CONNECTING 으로 붙잡아 둔다. */
const startHeldUpstream = async () => {
  const server = createServer();
  const wss = new WebSocketServer({ noServer: true });
  const sockets = new Set<Duplex>();
  const messages: number[] = [];
  const queued: HeldUpgrade[] = [];
  const waiters: Array<(upgrade: HeldUpgrade) => void> = [];
  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    sockets.add(socket);
    socket.on('error', () => socket.destroy());
    // 수락 전에도 상대의 연결 종료를 감지하도록 읽기를 켠다.
    socket.on('end', () => socket.destroy());
    socket.resume();
    const upgrade: HeldUpgrade = {
      accept: () =>
        wss.handleUpgrade(req, socket, head, (ws) => {
          ws.on('error', () => {});
          ws.on('message', (data) => messages.push(String(data).length));
        }),
      closed: new Promise((resolve) => {
        socket.once('close', () => resolve());
      }),
    };
    const waiter = waiters.shift();
    if (waiter === undefined) {
      queued.push(upgrade);
    } else {
      waiter(upgrade);
    }
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  cleanups.push(async () => {
    sockets.forEach((socket) => socket.destroy());
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });
  const address = server.address();
  return {
    port: typeof address === 'object' && address !== null ? address.port : 0,
    messages,
    nextUpgrade: (): Promise<HeldUpgrade> => {
      const upgrade = queued.shift();
      return upgrade === undefined
        ? new Promise((resolve) => waiters.push(resolve))
        : Promise.resolve(upgrade);
    },
  };
};

describe('attachCsspickerWsProxy', () => {
  it('bridges /__csspicker/ws to the daemon with server-side token protocols and a loopback Origin', async () => {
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
    expect(daemon.wsConnections[0]?.origin).toBe(`http://127.0.0.1:${daemon.port}`);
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

  it.each<string | null>([null, ...REJECTED_HOSTS])(
    'rejects a WS upgrade with Host %j (AC-1)',
    async (host) => {
      const daemon = await startDaemon();
      const { port } = await startWsFront(daemon.port, daemon.token);
      const response = await rawExchange(port, [
        `GET ${EMBED_PROXY_WS_PATH} HTTP/1.1`,
        ...(host === null ? [] : [`Host: ${host}`]),
        'Connection: Upgrade',
        'Upgrade: websocket',
        'Sec-WebSocket-Version: 13',
        'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
        'Sec-WebSocket-Protocol: csspicker',
      ]);
      expect(response).toMatch(/^HTTP\/1\.1 403 Forbidden\r\n/);
      expect(daemon.wsConnections).toHaveLength(0);
    },
  );

  it('answers 400 to a WS upgrade with a non-http absolute target', async () => {
    const daemon = await startDaemon();
    const { port } = await startWsFront(daemon.port, daemon.token);
    const response = await rawExchange(port, [
      `GET foo://h${EMBED_PROXY_WS_PATH} HTTP/1.1`,
      'Host: localhost',
      'Connection: Upgrade',
      'Upgrade: websocket',
      'Sec-WebSocket-Version: 13',
      'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
    ]);
    expect(response).toMatch(/^HTTP\/1\.1 400 /);
    expect(daemon.wsConnections).toHaveLength(0);
  });

  it('closes with 1009 when a frame exceeds maxPayload and forwards nothing (AC-6)', async () => {
    const upstream = await startHeldUpstream();
    const { port } = await startWsFront(upstream.port);
    const client = await openClient(port);
    (await upstream.nextUpgrade()).accept();
    client.send('x'.repeat(WS_PROXY_MAX_PAYLOAD_BYTES));
    await vi.waitFor(() => expect(upstream.messages).toEqual([WS_PROXY_MAX_PAYLOAD_BYTES]));
    const closed = closeInfo(client);
    client.send('x'.repeat(WS_PROXY_MAX_PAYLOAD_BYTES + 1));
    expect((await closed).code).toBe(1009);
    expect(upstream.messages).toEqual([WS_PROXY_MAX_PAYLOAD_BYTES]);
  });

  it.each<[string, readonly number[], number]>([
    ['message count', Array<number>(WS_PROXY_MAX_PENDING_MESSAGES).fill(1), 1],
    [
      'total bytes',
      Array<number>(WS_PROXY_MAX_PENDING_BYTES / WS_PROXY_MAX_PAYLOAD_BYTES).fill(
        WS_PROXY_MAX_PAYLOAD_BYTES,
      ),
      1,
    ],
  ])(
    'buffers up to the pending %s limit and closes with 1009 beyond it (AC-6)',
    async (_name, sizes, extra) => {
      const upstream = await startHeldUpstream();
      const { port } = await startWsFront(upstream.port);

      const allowed = await openClient(port);
      const allowedUpgrade = await upstream.nextUpgrade();
      sizes.forEach((size) => allowed.send('x'.repeat(size)));
      await roundTrip(allowed); // 프록시가 앞선 메시지를 모두 처리했다.
      allowedUpgrade.accept();
      await vi.waitFor(() => expect(upstream.messages).toEqual(sizes));
      expect(allowed.readyState).toBe(WebSocket.OPEN);

      upstream.messages.length = 0;
      const rejected = await openClient(port);
      const rejectedUpgrade = await upstream.nextUpgrade();
      const closed = closeInfo(rejected);
      [...sizes, extra].forEach((size) => rejected.send('x'.repeat(size)));
      expect(await closed).toEqual({ code: 1009, reason: 'pending-limit-exceeded' });
      await rejectedUpgrade.closed;
      expect(upstream.messages).toEqual([]);
    },
  );

  it('close() terminates connected and connecting bridges, then answers 503 (AC-7)', async () => {
    const upstream = await startHeldUpstream();
    const { port, proxy } = await startWsFront(upstream.port);
    const connected = await openClient(port);
    const connectedUpgrade = await upstream.nextUpgrade();
    connectedUpgrade.accept();
    connected.send('x');
    await vi.waitFor(() => expect(upstream.messages).toEqual([1]));
    const connecting = await openClient(port);
    const connectingUpgrade = await upstream.nextUpgrade();
    const closed = [closeInfo(connected), closeInfo(connecting)];

    proxy.close();
    proxy.close();
    expect((await Promise.all(closed)).map(({ code }) => code)).toEqual([1006, 1006]);
    await Promise.all([connectedUpgrade.closed, connectingUpgrade.closed]);

    expect(await upgradeStatus(port)).toBe(503);
    expect(await upgradeStatus(port, { host: 'evil.example:3000' })).toBe(403);
  });
});
