import { createServer, type Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLogger } from './logger.js';
import { generatePairingToken } from './token.js';
import { EXTENSION_ORIGIN, openWs } from './testing/daemon-harness.js';
import { attachWsHub, type WsHub } from './ws-hub.js';

const errorStatus = async (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => 'opened',
    (error: { status?: number }) => error.status,
  );

describe('attachWsHub', () => {
  let server: Server;
  let hub: WsHub;
  let port: number;
  const token = generatePairingToken();

  beforeEach(async () => {
    server = createServer((_req, res) => res.end());
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    port = typeof address === 'object' && address !== null ? address.port : 0;
    hub = attachWsHub(server, {
      port,
      token,
      extensionIds: null,
      logger: createLogger({ sink: () => {} }),
    });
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

  it('rejects a web page Origin and a foreign Host with 403', async () => {
    const protocols = ['csspicker', `csspicker.token.${token}`];
    expect(await errorStatus(openWs(port, protocols, { Origin: 'http://localhost:5173' }))).toBe(
      403,
    );
    expect(await errorStatus(openWs(port, protocols, { Host: `localhost:${port}` }))).toBe(403);
  });
});
