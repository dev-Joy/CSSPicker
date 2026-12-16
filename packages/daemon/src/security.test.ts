import { describe, expect, it } from 'vitest';
import {
  authorizeCredentials,
  authorizeRequest,
  checkHostOnly,
  isAllowedOrigin,
  isBootstrapRequestAllowed,
  isAllowedHost,
  isExtensionOrigin,
  isLoopbackReferer,
  isLoopbackWebOrigin,
  isStaticInspectorRequestAllowed,
} from './security.js';

const port = 19999;
const token = 'x'.repeat(43);
const ext = `chrome-extension://${'b'.repeat(32)}`;
const options = { port, token, extensionIds: null };

describe('isAllowedHost (T-08 loopback Host)', () => {
  it('accepts 127.0.0.1, localhost (case-insensitive) and [::1] with the daemon port', () => {
    for (const host of [
      `127.0.0.1:${port}`,
      `localhost:${port}`,
      `LOCALHOST:${port}`,
      `[::1]:${port}`,
    ]) {
      expect(isAllowedHost(host, port)).toBe(true);
    }
  });

  it('rejects non-loopback, look-alike, port-less or other-port Hosts', () => {
    for (const host of [
      undefined,
      `localhost.:${port}`,
      `127.0.0.2:${port}`,
      `0.0.0.0:${port}`,
      `evil.example:${port}`,
      `localhost:${port + 1}`,
      'localhost',
      '127.0.0.1',
      `::1:${port}`,
      `localhost:${port}.evil.example`,
    ]) {
      expect(isAllowedHost(host, port)).toBe(false);
    }
  });
});

describe('authorizeCredentials', () => {
  it('accepts Host localhost:<port> with the master token', () => {
    expect(
      authorizeCredentials({ host: `localhost:${port}`, origin: undefined, token }, options),
    ).toEqual({ ok: true, client: 'mcp' });
  });

  it('rejects a mismatching Host with 403 before checking anything else', () => {
    for (const host of [
      undefined,
      `localhost.:${port}`,
      `127.0.0.1:${port + 1}`,
      'evil.example',
      `127.0.0.1`,
    ]) {
      expect(authorizeCredentials({ host, origin: undefined, token }, options)).toMatchObject({
        ok: false,
        status: 403,
        body: { error: 'forbidden' },
      });
    }
  });

  it('rejects a foreign Origin with 403', () => {
    for (const origin of [
      'https://evil.example',
      'null',
      'http://localhost:5173.evil.example',
      'http://localhost:5173/path',
      'http://user:pass@localhost:5173',
      `${ext}/`,
    ]) {
      expect(
        authorizeCredentials({ host: `127.0.0.1:${port}`, origin, token }, options),
      ).toMatchObject({
        ok: false,
        status: 403,
      });
    }
  });

  it('accepts loopback web Origins with a valid token', () => {
    for (const origin of [
      'http://localhost:5173',
      'http://127.0.0.1:3000',
      'http://[::1]:5173',
      'https://localhost:5173',
      'http://localhost',
    ]) {
      expect(authorizeCredentials({ host: `127.0.0.1:${port}`, origin, token }, options)).toEqual({
        ok: true,
        client: 'extension',
      });
    }
  });

  it('rejects missing or wrong tokens with 401 + repairRequired', () => {
    for (const candidate of [undefined, '', 'wrong', `${token}y`]) {
      expect(
        authorizeCredentials({ host: `127.0.0.1:${port}`, origin: ext, token: candidate }, options),
      ).toEqual({ ok: false, status: 401, body: { error: 'unauthorized', repairRequired: true } });
      expect(
        authorizeCredentials(
          { host: `127.0.0.1:${port}`, origin: 'http://localhost:5173', token: candidate },
          options,
        ),
      ).toEqual({ ok: false, status: 401, body: { error: 'unauthorized', repairRequired: true } });
    }
  });

  it('accepts MCP (no Origin), extension and loopback web clients with a valid token', () => {
    expect(
      authorizeCredentials({ host: `127.0.0.1:${port}`, origin: undefined, token }, options),
    ).toEqual({
      ok: true,
      client: 'mcp',
    });
    expect(
      authorizeCredentials({ host: `127.0.0.1:${port}`, origin: ext, token }, options),
    ).toEqual({
      ok: true,
      client: 'extension',
    });
    expect(
      authorizeCredentials(
        { host: `127.0.0.1:${port}`, origin: 'http://localhost:5173', token },
        options,
      ),
    ).toEqual({ ok: true, client: 'extension' });
  });

  it('accepts a bootstrap token only for its matching loopback Origin', () => {
    const bootstrapToken = 'bootstrap-token-123456';
    const withBootstrap = {
      ...options,
      bootstrapTokens: {
        verify: (candidate: string | undefined, origin: string) =>
          candidate === bootstrapToken && origin === 'http://localhost:5173',
      },
    };
    expect(
      authorizeCredentials(
        { host: `127.0.0.1:${port}`, origin: 'http://localhost:5173', token: bootstrapToken },
        withBootstrap,
      ),
    ).toEqual({ ok: true, client: 'extension' });
    expect(
      authorizeCredentials(
        { host: `127.0.0.1:${port}`, origin: 'http://localhost:3000', token: bootstrapToken },
        withBootstrap,
      ),
    ).toEqual({ ok: false, status: 401, body: { error: 'unauthorized', repairRequired: true } });
    expect(
      authorizeCredentials(
        { host: `127.0.0.1:${port}`, origin: ext, token: bootstrapToken },
        withBootstrap,
      ),
    ).toEqual({ ok: false, status: 401, body: { error: 'unauthorized', repairRequired: true } });
    expect(
      authorizeCredentials(
        { host: `127.0.0.1:${port}`, origin: undefined, token: bootstrapToken },
        withBootstrap,
      ),
    ).toEqual({ ok: false, status: 401, body: { error: 'unauthorized', repairRequired: true } });
  });

  it('honours an explicit extension id allow-list', () => {
    expect(isAllowedOrigin(ext, ['c'.repeat(32)])).toBe(false);
    expect(isAllowedOrigin(ext, ['b'.repeat(32)])).toBe(true);
    expect(isAllowedOrigin(`chrome-extension://${'z'.repeat(32)}`, null)).toBe(false);
  });
});

describe('origin and request header helpers', () => {
  it('classifies loopback web Origins and Referers', () => {
    for (const origin of [
      'http://localhost:5173',
      'https://localhost:5173',
      'http://127.0.0.1:49152',
      'http://[::1]:5173',
      'http://localhost',
    ]) {
      expect(isLoopbackWebOrigin(origin)).toBe(true);
      expect(isLoopbackReferer(`${origin}/some/page?x=1`)).toBe(true);
    }
    for (const origin of [
      '',
      'null',
      'https://evil.example',
      'http://localhost:5173.evil.example',
      'http://localhost:5173/path',
      'http://localhost:5173/?q=1',
      'chrome-extension://' + 'a'.repeat(32),
      'file:///tmp/index.html',
    ]) {
      expect(isLoopbackWebOrigin(origin)).toBe(false);
    }
    expect(isLoopbackReferer('https://evil.example/page')).toBe(false);
    expect(isLoopbackReferer('not a url')).toBe(false);
  });

  it('distinguishes extension origins and allows extension or loopback', () => {
    expect(isExtensionOrigin(ext, null)).toBe(true);
    expect(isExtensionOrigin(ext, ['b'.repeat(32)])).toBe(true);
    expect(isExtensionOrigin(ext, ['c'.repeat(32)])).toBe(false);
    expect(isExtensionOrigin('http://localhost:5173', null)).toBe(false);
    expect(isAllowedOrigin('http://localhost:5173', null)).toBe(true);
    expect(isAllowedOrigin(ext, null)).toBe(true);
    expect(isAllowedOrigin('https://evil.example', null)).toBe(false);
  });

  it('validates GET /inspector.js request headers', () => {
    expect(isStaticInspectorRequestAllowed({})).toBe(true);
    expect(isStaticInspectorRequestAllowed({ origin: 'http://localhost:5173' })).toBe(true);
    expect(isStaticInspectorRequestAllowed({ referer: 'http://localhost:5173/' })).toBe(true);
    expect(
      isStaticInspectorRequestAllowed({
        referer: 'http://localhost:5173/',
        'sec-fetch-site': 'cross-site',
      }),
    ).toBe(true);
    expect(
      isStaticInspectorRequestAllowed({
        origin: 'http://localhost:5173',
        'sec-fetch-site': 'cross-site',
      }),
    ).toBe(true);
    expect(isStaticInspectorRequestAllowed({ origin: 'https://evil.example' })).toBe(false);
    expect(isStaticInspectorRequestAllowed({ referer: 'https://evil.example/' })).toBe(false);
    expect(isStaticInspectorRequestAllowed({ 'sec-fetch-site': 'cross-site' })).toBe(false);
    expect(isStaticInspectorRequestAllowed({ origin: 'null' })).toBe(false);
  });

  it('validates POST /auth/bootstrap request headers', () => {
    expect(isBootstrapRequestAllowed({ origin: 'http://localhost:5173' })).toBe(true);
    expect(
      isBootstrapRequestAllowed({
        origin: 'http://localhost:5173',
        referer: 'http://localhost:5173/',
        'sec-fetch-site': 'cross-site',
      }),
    ).toBe(true);
    expect(isBootstrapRequestAllowed({})).toBe(false);
    expect(isBootstrapRequestAllowed({ origin: 'null' })).toBe(false);
    expect(isBootstrapRequestAllowed({ origin: 'https://evil.example' })).toBe(false);
    expect(
      isBootstrapRequestAllowed({
        origin: 'http://localhost:5173',
        referer: 'https://evil.example/',
      }),
    ).toBe(false);
  });
});

describe('authorizeRequest / checkHostOnly', () => {
  it('reads Host, Origin and X-CSSPicker-Token headers', () => {
    const headers = { host: `127.0.0.1:${port}`, 'x-csspicker-token': token };
    expect(authorizeRequest({ headers }, options)).toEqual({ ok: true, client: 'mcp' });
    expect(checkHostOnly({ headers }, port)).toBe(true);
    expect(checkHostOnly({ headers: { host: `localhost:${port}` } }, port)).toBe(true);
    expect(checkHostOnly({ headers: { host: `[::1]:${port}` } }, port)).toBe(true);
    expect(checkHostOnly({ headers: { host: `evil.example:${port}` } }, port)).toBe(false);
  });
});
