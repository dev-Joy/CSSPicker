import { afterEach, describe, expect, it } from 'vitest';
import { BOOTSTRAP_TOKEN_TTL_MS, BootstrapTokenResponseSchema } from '@csspicker/shared';
import { startTestDaemon, type TestDaemon } from '../testing/daemon-harness.js';
import { rawRequest } from '../testing/raw-request.js';

describe('POST /auth/bootstrap', () => {
  let daemon: TestDaemon | undefined;
  afterEach(async () => {
    await daemon?.stop();
    daemon = undefined;
  });

  it('issues an Origin-bound bootstrap token for a loopback Origin without exposing the master token', async () => {
    daemon = await startTestDaemon();
    const origin = 'http://localhost:5173';
    const res = await rawRequest({
      port: daemon.handle.port,
      method: 'POST',
      path: '/auth/bootstrap',
      headers: { origin },
    });
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
    expect(res.headers.vary).toBe('Origin');
    expect(res.headers['set-cookie']).toBeUndefined();
    const body = BootstrapTokenResponseSchema.parse(res.json());
    expect(body.originKey).toBe('http://127.0.0.1:5173');
    expect(body.token).not.toBe(daemon.handle.token);
    expect(res.text).not.toContain(daemon.handle.token);
    expect(Date.parse(body.expiresAt)).toBeGreaterThan(Date.now());
  });

  it('rejects missing, null, non-loopback or malformed Origins and non-loopback Referers with 403', async () => {
    daemon = await startTestDaemon();
    const { port } = daemon.handle;
    const cases: Array<Record<string, string>> = [
      {},
      { origin: 'null' },
      { origin: 'https://evil.example' },
      { origin: 'http://localhost:5173.evil.example' },
      { origin: 'http://localhost:5173/path' },
      { origin: 'http://user:pass@localhost:5173' },
      { origin: 'http://localhost:5173', referer: 'https://evil.example/page' },
    ];
    for (const headers of cases) {
      const res = await rawRequest({ port, method: 'POST', path: '/auth/bootstrap', headers });
      expect(res.status).toBe(403);
      expect(res.json()).toEqual({ error: 'forbidden' });
      expect(res.text).not.toContain(daemon.handle.token);
    }
  });

  it('authorizes token-protected routes only for the matching loopback Origin', async () => {
    daemon = await startTestDaemon();
    const { port } = daemon.handle;
    const origin = 'http://localhost:5173';
    const issued = await rawRequest({
      port,
      method: 'POST',
      path: '/auth/bootstrap',
      headers: { origin },
    });
    const { token } = BootstrapTokenResponseSchema.parse(issued.json());

    const sameOrigin = await rawRequest({
      port,
      path: '/changes/pending',
      headers: { origin, 'x-csspicker-token': token },
    });
    expect(sameOrigin.status).toBe(200);
    expect(sameOrigin.headers['access-control-allow-origin']).toBe(origin);

    const equivalentOrigin = await rawRequest({
      port,
      path: '/changes/pending',
      headers: { origin: 'http://127.0.0.1:5173', 'x-csspicker-token': token },
    });
    expect(equivalentOrigin.status).toBe(200);

    const otherOrigin = await rawRequest({
      port,
      path: '/changes/pending',
      headers: { origin: 'http://localhost:3000', 'x-csspicker-token': token },
    });
    expect(otherOrigin.status).toBe(401);
    expect(otherOrigin.json()).toEqual({ error: 'unauthorized', repairRequired: true });

    const evilOrigin = await rawRequest({
      port,
      path: '/changes/pending',
      headers: { origin: 'https://evil.example', 'x-csspicker-token': token },
    });
    expect(evilOrigin.status).toBe(403);
  });

  it('rejects an expired bootstrap token with 401 using an injected clock', async () => {
    let now = Date.parse('2026-12-16T00:00:00.000Z');
    daemon = await startTestDaemon({ deps: { now: () => now } });
    const { port } = daemon.handle;
    const origin = 'http://localhost:5173';
    const issued = await rawRequest({
      port,
      method: 'POST',
      path: '/auth/bootstrap',
      headers: { origin },
    });
    const { token } = BootstrapTokenResponseSchema.parse(issued.json());
    const valid = await rawRequest({
      port,
      path: '/changes/pending',
      headers: { origin, 'x-csspicker-token': token },
    });
    expect(valid.status).toBe(200);

    now += BOOTSTRAP_TOKEN_TTL_MS;
    const expired = await rawRequest({
      port,
      path: '/changes/pending',
      headers: { origin, 'x-csspicker-token': token },
    });
    expect(expired.status).toBe(401);
  });

  it('answers loopback OPTIONS preflight with 204 CORS headers and rejects others', async () => {
    daemon = await startTestDaemon();
    const { port } = daemon.handle;
    const origin = 'http://localhost:5173';
    const preflight = await rawRequest({
      port,
      method: 'OPTIONS',
      path: '/auth/bootstrap',
      headers: {
        origin,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type,x-csspicker-token',
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.body.length).toBe(0);
    expect(preflight.headers['access-control-allow-origin']).toBe(origin);
    expect(preflight.headers['access-control-allow-methods']).toBe(
      'GET, POST, PUT, DELETE, OPTIONS',
    );
    expect(preflight.headers['access-control-allow-headers']).toBe(
      'content-type, x-csspicker-token',
    );
    expect(preflight.headers['access-control-max-age']).toBe('600');
    expect(preflight.headers['cache-control']).toBe('no-store');
    expect(preflight.headers.vary).toBe('Origin');

    const missingOrigin = await rawRequest({ port, method: 'OPTIONS', path: '/auth/bootstrap' });
    expect(missingOrigin.status).toBe(403);
    const evilOrigin = await rawRequest({
      port,
      method: 'OPTIONS',
      path: '/auth/bootstrap',
      headers: { origin: 'https://evil.example' },
    });
    expect(evilOrigin.status).toBe(403);
    const badHost = await rawRequest({
      port,
      method: 'OPTIONS',
      path: '/auth/bootstrap',
      host: `evil.example:${port}`,
      headers: { origin },
    });
    expect(badHost.status).toBe(403);
  });

  it('enforces Host on the public route and rejects GET with 405 after auth', async () => {
    daemon = await startTestDaemon();
    const { port } = daemon.handle;
    const badHost = await rawRequest({
      port,
      method: 'POST',
      path: '/auth/bootstrap',
      host: `evil.example:${port}`,
      headers: { origin: 'http://localhost:5173' },
    });
    expect(badHost.status).toBe(403);
    const get = await daemon.request({ path: '/auth/bootstrap' });
    expect(get.status).toBe(405);
    expect(get.headers.allow).toBe('POST');
  });
});
