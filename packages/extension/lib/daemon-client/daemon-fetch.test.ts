import { HealthResponseSchema, TOKEN_HEADER } from '@csspicker/shared';
import { describe, expect, it, vi } from 'vitest';
import { daemonFetch, isSafeDaemonPath, type FetchLike } from './daemon-fetch';

const PAIRING = { port: 19521, token: 'tok' };

const respond = (status: number, body: unknown): FetchLike =>
  vi.fn(async () => ({ ok: status >= 200 && status < 300, status, json: async () => body }));

const respondWithContentType = (status: number, contentType: string, body: unknown): FetchLike =>
  vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? contentType : null),
    },
    json: async () => body,
  }));

describe('daemonFetch', () => {
  it('sends the token header to 127.0.0.1:<port> and returns parsed data', async () => {
    const fetchFn = respond(200, {
      ok: true,
      service: 'csspicker-daemon',
      version: '0.1.0',
      pendingCount: 0,
      claimedCount: 0,
    });
    const result = await daemonFetch(
      '/health',
      {},
      { pairing: PAIRING, fetchFn, schema: HealthResponseSchema },
    );
    expect(result).toMatchObject({ kind: 'ok', data: { ok: true } });
    expect(fetchFn).toHaveBeenCalledWith('http://127.0.0.1:19521/health', {
      method: 'GET',
      headers: { [TOKEN_HEADER]: 'tok' },
      cache: 'no-store',
    });
  });

  it('serializes JSON bodies', async () => {
    const fetchFn = respond(200, {});
    await daemonFetch(
      '/changes/applied',
      { method: 'POST', body: { ids: [] } },
      { pairing: PAIRING, fetchFn },
    );
    expect(fetchFn).toHaveBeenCalledWith(
      'http://127.0.0.1:19521/changes/applied',
      expect.objectContaining({
        method: 'POST',
        body: '{"ids":[]}',
        headers: expect.objectContaining({ 'content-type': 'application/json' }),
      }),
    );
  });

  it('maps 401 → pairing-required (E-18/E-19) and missing pairing → pairing-required', async () => {
    expect(
      await daemonFetch(
        '/health',
        {},
        {
          pairing: PAIRING,
          fetchFn: respond(401, { error: 'unauthorized', repairRequired: true }),
        },
      ),
    ).toEqual({ kind: 'pairing-required' });
    expect(await daemonFetch('/health', {}, { pairing: null, fetchFn: respond(200, {}) })).toEqual({
      kind: 'pairing-required',
    });
  });

  it('keeps pairing-required unless a 401 body explicitly clears repairRequired', async () => {
    const parseFailure: FetchLike = async () => ({
      ok: false,
      status: 401,
      json: async () => {
        throw new SyntaxError('not json');
      },
    });
    expect(await daemonFetch('/health', {}, { pairing: PAIRING, fetchFn: parseFailure })).toEqual({
      kind: 'pairing-required',
    });
    expect(
      await daemonFetch(
        '/health',
        {},
        { pairing: PAIRING, fetchFn: respond(401, { error: 'unauthorized' }) },
      ),
    ).toEqual({ kind: 'pairing-required' });
    expect(
      await daemonFetch(
        '/health',
        {},
        {
          pairing: PAIRING,
          fetchFn: respond(401, { error: 'unauthorized', repairRequired: false }),
        },
      ),
    ).toEqual({ kind: 'error', status: 401 });
  });

  it('maps HTTP errors, schema failures and network errors to kind error', async () => {
    expect(await daemonFetch('/x', {}, { pairing: PAIRING, fetchFn: respond(403, {}) })).toEqual({
      kind: 'error',
      status: 403,
    });
    expect(
      await daemonFetch(
        '/health',
        {},
        { pairing: PAIRING, fetchFn: respond(200, {}), schema: HealthResponseSchema },
      ),
    ).toEqual({ kind: 'error', status: 200 });
    const failing: FetchLike = async () => {
      throw new TypeError('Failed to fetch');
    };
    expect(await daemonFetch('/health', {}, { pairing: PAIRING, fetchFn: failing })).toEqual({
      kind: 'error',
      status: 0,
    });
  });

  it('passes a JSON error body through as data and ignores non-JSON bodies (FR-10 · AC-10)', async () => {
    const tooMany = { error: 'too-many-requests', reason: 'queue-full', retryAfterMs: 5_000 };
    expect(
      await daemonFetch(
        '/changes',
        { method: 'POST' },
        {
          pairing: PAIRING,
          fetchFn: respondWithContentType(429, 'application/json; charset=utf-8', tooMany),
        },
      ),
    ).toEqual({ kind: 'error', status: 429, data: tooMany });
    expect(
      await daemonFetch(
        '/changes',
        { method: 'POST' },
        {
          pairing: PAIRING,
          fetchFn: respondWithContentType(400, 'application/json', {
            error: 'invalid-request',
            issues: [],
          }),
        },
      ),
    ).toEqual({ kind: 'error', status: 400, data: { error: 'invalid-request', issues: [] } });
    expect(
      await daemonFetch(
        '/changes',
        {},
        { pairing: PAIRING, fetchFn: respondWithContentType(502, 'text/html', '<html></html>') },
      ),
    ).toEqual({ kind: 'error', status: 502 });
  });

  it('rejects unsafe paths without fetching', async () => {
    const fetchFn = respond(200, {});
    for (const path of ['health', '//evil.test/x', '@evil.test/', '/a b']) {
      expect(isSafeDaemonPath(path)).toBe(false);
      expect(await daemonFetch(path, {}, { pairing: PAIRING, fetchFn })).toEqual({
        kind: 'error',
        status: 0,
      });
    }
    expect(fetchFn).not.toHaveBeenCalled();
    expect(isSafeDaemonPath('/changes?ids=a%2C1,b')).toBe(true);
  });
});
