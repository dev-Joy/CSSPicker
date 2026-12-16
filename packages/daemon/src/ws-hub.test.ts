import { createServer, type Server } from 'node:http';
import WebSocket from 'ws';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WS_PATH, WS_PROTOCOL, WS_TOKEN_PROTOCOL_PREFIX } from '@csspicker/shared';
import { createBootstrapTokenStore } from './bootstrap-tokens.js';
import { createLogger } from './logger.js';
import { generatePairingToken } from './token.js';
import { EXTENSION_ORIGIN, openWs } from './testing/daemon-harness.js';
import { attachWsHub, type WsHub } from './ws-hub.js';

const errorStatus = async (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => 'opened',
    (error: { status?: number }) => error.status,
  );

/** `ws` 클라이언트의 autoPong 을 끄고 서버 측 하트비트만으로 연결을 관찰한다. */
const openSilentWs = (port: number, headers: Record<string, string>): Promise<WebSocket> =>
  new Promise((resolve, reject) => {
    const socket = new WebSocket(
      `ws://127.0.0.1:${port}${WS_PATH}`,
      [WS_PROTOCOL, `${WS_TOKEN_PROTOCOL_PREFIX}${token}`],
      { autoPong: false, headers },
    );
    socket.once('open', () => resolve(socket));
    socket.once('error', reject);
  });

const closed = (socket: WebSocket): Promise<void> =>
  new Promise((resolve) => socket.once('close', () => resolve()));

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const token = generatePairingToken();

describe('attachWsHub', () => {
  let server: Server;
  let hub: WsHub;
  let port: number;

  const attach = (overrides: Partial<Parameters<typeof attachWsHub>[1]> = {}): WsHub =>
    attachWsHub(server, {
      port,
      token,
      extensionIds: null,
      logger: createLogger({ sink: () => {} }),
      ...overrides,
    });

  beforeEach(async () => {
    server = createServer((_req, res) => res.end());
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    port = typeof address === 'object' && address !== null ? address.port : 0;
    hub = attach();
  });

  afterEach(async () => {
    await hub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('accepts csspicker + token subprotocols and echoes only csspicker', async () => {
    const client = await openWs(port, ['csspicker', `csspicker.token.${token}`], {
      Origin: EXTENSION_ORIGIN,
    });
    expect(client.socket.protocol).toBe('csspicker');
    hub.broadcast({ type: 'change:released', payload: { ids: ['a'] } });
    await expect(client.waitFor((e) => e.type === 'change:released')).resolves.toEqual({
      type: 'change:released',
      payload: { ids: ['a'] },
    });
    expect(hub.clientCount()).toBe(1);
    client.close();
  });

  it('rejects missing subprotocols, wrong tokens and missing csspicker protocol with 401', async () => {
    expect(await errorStatus(openWs(port, [], { Origin: EXTENSION_ORIGIN }))).toBe(401);
    expect(await errorStatus(openWs(port, ['csspicker', 'csspicker.token.wrong']))).toBe(401);
    expect(await errorStatus(openWs(port, [`csspicker.token.${token}`]))).toBe(401);
  });

  it('accepts a loopback web Origin with the master token and echoes only csspicker', async () => {
    const client = await openWs(port, ['csspicker', `csspicker.token.${token}`], {
      Origin: 'http://localhost:5173',
    });
    expect(client.socket.protocol).toBe('csspicker');
    client.close();
  });

  it('rejects a non-loopback web Origin and a foreign Host with 403', async () => {
    const protocols = ['csspicker', `csspicker.token.${token}`];
    expect(await errorStatus(openWs(port, protocols, { Origin: 'https://evil.example' }))).toBe(
      403,
    );
    expect(await errorStatus(openWs(port, protocols, { Host: `evil.example:${port}` }))).toBe(
      403,
    );
  });

  it('accepts Host localhost:<port> with a loopback Origin and a bootstrap token (T-08)', async () => {
    await hub.close();
    const bootstrapTokens = createBootstrapTokenStore();
    hub = attach({ bootstrapTokens });
    const issued = bootstrapTokens.issue('http://localhost:5173');
    const accepted = await openWs(port, ['csspicker', `csspicker.token.${issued.token}`], {
      Host: `localhost:${port}`,
      Origin: 'http://localhost:5173',
    });
    expect(accepted.socket.protocol).toBe('csspicker');
    accepted.close();
  });

  it('accepts an Origin-bound bootstrap token and rejects other Origins', async () => {
    await hub.close();
    const bootstrapTokens = createBootstrapTokenStore();
    hub = attach({ bootstrapTokens });
    const issued = bootstrapTokens.issue('http://localhost:5173');
    const protocols = ['csspicker', `csspicker.token.${issued.token}`];

    const accepted = await openWs(port, protocols, { Origin: 'http://localhost:5173' });
    expect(accepted.socket.protocol).toBe('csspicker');
    accepted.close();

    expect(await errorStatus(openWs(port, protocols, { Origin: 'http://localhost:3000' }))).toBe(
      401,
    );
    expect(await errorStatus(openWs(port, protocols, { Origin: 'https://evil.example' }))).toBe(
      403,
    );
    expect(await errorStatus(openWs(port, protocols, { Origin: EXTENSION_ORIGIN }))).toBe(401);
  });

  it('rejects the 33rd concurrent connection with 429 (AC-07 · FR-07)', async () => {
    const protocols = ['csspicker', `csspicker.token.${token}`];
    const clients = await Promise.all(
      Array.from({ length: 32 }, () => openWs(port, protocols, { Origin: EXTENSION_ORIGIN })),
    );
    expect(hub.clientCount()).toBe(32);
    expect(await errorStatus(openWs(port, protocols, { Origin: EXTENSION_ORIGIN }))).toBe(429);
    for (const client of clients) {
      client.close();
    }
  });

  it('terminates clients whose bufferedAmount exceeds the cap during broadcast (AC-07)', async () => {
    await hub.close();
    hub = attach({ maxBufferedBytes: -1 });
    const client = await openWs(port, ['csspicker', `csspicker.token.${token}`], {
      Origin: EXTENSION_ORIGIN,
    });
    const done = closed(client.socket);
    hub.broadcast({ type: 'change:released', payload: { ids: ['a'] } });
    await done;
    expect(hub.clientCount()).toBe(0);
  });

  it('terminates a client that misses a pong and keeps responsive ones (AC-07)', async () => {
    const silent = await openSilentWs(port, { Origin: EXTENSION_ORIGIN });
    const alive = await openWs(port, ['csspicker', `csspicker.token.${token}`], {
      Origin: EXTENSION_ORIGIN,
    });
    expect(hub.clientCount()).toBe(2);

    hub.sweepHeartbeat();
    await wait(30); // 정상 클라이언트의 자동 pong 반영
    expect(hub.clientCount()).toBe(2);

    const done = closed(silent);
    hub.sweepHeartbeat(); // 무응답 클라이언트 terminate, 정상 클라이언트는 새 ping
    await done;
    expect(hub.clientCount()).toBe(1);

    await wait(30);
    hub.sweepHeartbeat();
    expect(hub.clientCount()).toBe(1);
    alive.close();
  });

  it('clears the heartbeat timer on close', async () => {
    await hub.close();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      hub = attach();
      expect(vi.getTimerCount()).toBe(1);
      await hub.close();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
