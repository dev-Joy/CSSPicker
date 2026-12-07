import { afterEach, describe, expect, it } from 'vitest';
import { PairCodeResponseSchema } from '@csspicker/shared';
import { rawRequest } from '../testing/raw-request.js';
import { EXTENSION_ORIGIN, startTestDaemon, type TestDaemon } from '../testing/daemon-harness.js';

describe('GET /pair (one-time code, AC-04)', () => {
  let daemon: TestDaemon | undefined;
  afterEach(async () => {
    await daemon?.stop();
  });

  it('serves the pairing page once for a valid code without the token header', async () => {
    daemon = await startTestDaemon();
    const { code } = daemon.handle.issuePairCode();
    const res = await rawRequest({
      port: daemon.handle.port,
      path: `/pair?code=${encodeURIComponent(code)}`,
    });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['content-security-policy']).toContain('nonce-');
    expect(res.text).toContain(`value="${daemon.handle.token}"`);
    expect(res.text).toContain(String(daemon.handle.port));

    const reused = await rawRequest({
      port: daemon.handle.port,
      path: `/pair?code=${encodeURIComponent(code)}`,
    });
    expect(reused.status).toBe(401);
    expect(reused.json()).toEqual({ error: 'invalid-pair-code' });
    expect(reused.text).not.toContain(daemon.handle.token);
  });

  it('rejects a missing, wrong or invalidated code with 401 and never returns the token', async () => {
    daemon = await startTestDaemon();
    for (const path of ['/pair', '/pair?code=', '/pair?code=wrong']) {
      const res = await rawRequest({ port: daemon.handle.port, path });
      expect(res.status).toBe(401);
      expect(res.json()).toEqual({ error: 'invalid-pair-code' });
      expect(res.text).not.toContain(daemon.handle.token);
    }

    const first = daemon.handle.issuePairCode();
    daemon.handle.issuePairCode(); // 새 발급으로 이전 코드 무효화
    const stale = await rawRequest({
      port: daemon.handle.port,
      path: `/pair?code=${encodeURIComponent(first.code)}`,
    });
    expect(stale.status).toBe(401);
  });

  it('rejects a foreign Host with 403', async () => {
    daemon = await startTestDaemon();
    const { code } = daemon.handle.issuePairCode();
    const res = await rawRequest({
      port: daemon.handle.port,
      path: `/pair?code=${encodeURIComponent(code)}`,
      host: `attacker.example:${daemon.handle.port}`,
    });
    expect(res.status).toBe(403);
    expect(res.text).not.toContain(daemon.handle.token);
  });

  it('does not count forbidden-Origin requests toward the failure limit (AC-08 · D-03)', async () => {
    daemon = await startTestDaemon();
    const { port } = daemon.handle;
    const { code } = daemon.handle.issuePairCode();
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const res = await rawRequest({
        port,
        path: `/pair?code=wrong-${attempt}`,
        headers: { origin: 'http://localhost:5173' },
      });
      expect(res.status).toBe(403);
      expect(res.json()).toEqual({ error: 'forbidden' });
    }
    const valid = await rawRequest({
      port,
      path: `/pair?code=${encodeURIComponent(code)}`,
      headers: { origin: EXTENSION_ORIGIN },
    });
    expect(valid.status).toBe(200);
    expect(valid.text).toContain(`value="${daemon.handle.token}"`);
  });

  it('discards the active code after 5 Origin-passing failures (AC-08)', async () => {
    daemon = await startTestDaemon();
    const { port } = daemon.handle;
    const { code } = daemon.handle.issuePairCode();
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const res = await rawRequest({
        port,
        path: `/pair?code=wrong-${attempt}`,
        headers: { origin: EXTENSION_ORIGIN },
      });
      expect(res.status).toBe(401);
      expect(res.json()).toEqual({ error: 'invalid-pair-code' });
    }
    const valid = await rawRequest({
      port,
      path: `/pair?code=${encodeURIComponent(code)}`,
      headers: { origin: EXTENSION_ORIGIN },
    });
    expect(valid.status).toBe(401);
    expect(valid.json()).toEqual({ error: 'invalid-pair-code' });
    expect(valid.text).not.toContain(daemon.handle.token);
  });
});

describe('POST /pair/code', () => {
  let daemon: TestDaemon | undefined;
  afterEach(async () => {
    await daemon?.stop();
  });

  it('issues a one-time code for the token-authenticated Node client', async () => {
    daemon = await startTestDaemon();
    const res = await daemon.request({ method: 'POST', path: '/pair/code' });
    expect(res.status).toBe(200);
    const body = PairCodeResponseSchema.parse(res.json());
    expect(body.code.length).toBeGreaterThan(0);
    expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(Date.now());

    const page = await rawRequest({
      port: daemon.handle.port,
      path: `/pair?code=${encodeURIComponent(body.code)}`,
    });
    expect(page.status).toBe(200);
    expect(page.text).toContain(`value="${daemon.handle.token}"`);
  });

  it('requires the token (401) and validates the method (405)', async () => {
    daemon = await startTestDaemon();
    const missing = await rawRequest({
      port: daemon.handle.port,
      method: 'POST',
      path: '/pair/code',
    });
    expect(missing.status).toBe(401);
    const get = await daemon.request({ path: '/pair/code' });
    expect(get.status).toBe(405);
  });

  it('rejects Extension Origin requests with 403 and accepts Origin-less Node clients (AC-04)', async () => {
    daemon = await startTestDaemon();
    const { port } = daemon.handle;
    const extension = await rawRequest({
      port,
      method: 'POST',
      path: '/pair/code',
      headers: {
        'x-csspicker-token': daemon.handle.token,
        origin: `chrome-extension://${'a'.repeat(32)}`,
      },
    });
    expect(extension.status).toBe(403);
    expect(extension.json()).toEqual({ error: 'forbidden' });

    const node = await rawRequest({
      port,
      method: 'POST',
      path: '/pair/code',
      headers: { 'x-csspicker-token': daemon.handle.token },
    });
    expect(node.status).toBe(200);
    expect(PairCodeResponseSchema.parse(node.json()).code.length).toBeGreaterThan(0);

    const noToken = await rawRequest({ port, method: 'POST', path: '/pair/code' });
    expect(noToken.status).toBe(401);
  });
});
