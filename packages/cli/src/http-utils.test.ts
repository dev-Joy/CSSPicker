import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { sendJson } from './http-utils.js';

describe('sendJson', () => {
  it('keeps no-store and Allow and adds nosniff on real responses', async () => {
    const server = createServer((_req, res) => {
      sendJson(res, 405, { error: 'method-not-allowed' }, { Allow: 'GET' });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address() as AddressInfo;
      const response = await fetch(`http://127.0.0.1:${port}/`);
      expect(response.status).toBe(405);
      expect(response.headers.get('allow')).toBe('GET');
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8');
      expect(await response.json()).toEqual({ error: 'method-not-allowed' });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
