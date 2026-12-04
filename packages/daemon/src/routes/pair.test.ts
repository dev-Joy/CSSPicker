import { afterEach, describe, expect, it } from 'vitest';
import { rawRequest } from '../testing/raw-request.js';
import { startTestDaemon, type TestDaemon } from '../testing/daemon-harness.js';

describe('GET /pair', () => {
  let daemon: TestDaemon | undefined;
  afterEach(async () => {
    await daemon?.stop();
  });

  it('serves the pairing page with only the Host check (no token needed)', async () => {
    daemon = await startTestDaemon();
    const res = await rawRequest({ port: daemon.handle.port, path: '/pair' });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.text).toContain(`value="${daemon.handle.token}"`);
    expect(res.text).toContain(String(daemon.handle.port));
  });

  it('rejects a foreign Host with 403', async () => {
    daemon = await startTestDaemon();
    const res = await rawRequest({
      port: daemon.handle.port,
      path: '/pair',
      host: `attacker.example:${daemon.handle.port}`,
    });
    expect(res.status).toBe(403);
    expect(res.text).not.toContain(daemon.handle.token);
  });
});
