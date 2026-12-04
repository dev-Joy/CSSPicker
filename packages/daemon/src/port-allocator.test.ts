import { createServer, type Server } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { PortRangeExhaustedError, listenInRange } from './port-allocator.js';
import { getFreePort } from './testing/daemon-harness.js';

const occupy = (port: number): Promise<Server> =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen({ port, host: '127.0.0.1', exclusive: true }, () => resolve(server));
  });

const close = (server: Server): Promise<void> =>
  new Promise((resolve) => (server.listening ? server.close(() => resolve()) : resolve()));

describe('listenInRange', () => {
  const servers: Server[] = [];
  afterEach(async () => {
    await Promise.all(servers.splice(0).map(close));
  });

  it('binds to 127.0.0.1 on the first free port', async () => {
    const port = await getFreePort();
    const server = createServer();
    servers.push(server);
    await expect(listenInRange(server, port, port)).resolves.toBe(port);
    expect(server.address()).toMatchObject({ address: '127.0.0.1', port });
  });

  it('skips a port in use and takes the next one', async () => {
    const port = await getFreePort();
    servers.push(await occupy(port));
    const server = createServer();
    servers.push(server);
    const bound = await listenInRange(server, port, port + 2);
    expect(bound).toBeGreaterThan(port);
    expect(bound).toBeLessThanOrEqual(port + 2);
  });

  it('throws PortRangeExhaustedError when every port is in use', async () => {
    const port = await getFreePort();
    servers.push(await occupy(port));
    const server = createServer();
    servers.push(server);
    await expect(listenInRange(server, port, port)).rejects.toBeInstanceOf(PortRangeExhaustedError);
  });

  it('rejects invalid ranges', async () => {
    await expect(listenInRange(createServer(), 10, 5)).rejects.toBeInstanceOf(RangeError);
    await expect(listenInRange(createServer(), 0, 5)).rejects.toBeInstanceOf(RangeError);
  });
});
