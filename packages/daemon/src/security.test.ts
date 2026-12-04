import { describe, expect, it } from 'vitest';
import {
  authorizeCredentials,
  authorizeRequest,
  checkHostOnly,
  isAllowedOrigin,
} from './security.js';

const port = 19999;
const token = 'x'.repeat(43);
const ext = `chrome-extension://${'b'.repeat(32)}`;
const options = { port, token, extensionIds: null };

describe('authorizeCredentials', () => {
  it('rejects a mismatching Host with 403 before checking anything else', () => {
    for (const host of [
      undefined,
      `localhost:${port}`,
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

  it('rejects a non-extension Origin with 403', () => {
    for (const origin of ['http://localhost:5173', 'https://evil.example', 'null', `${ext}/`]) {
      expect(
        authorizeCredentials({ host: `127.0.0.1:${port}`, origin, token }, options),
      ).toMatchObject({
        ok: false,
        status: 403,
      });
    }
  });

  it('rejects missing or wrong tokens with 401 + repairRequired', () => {
    for (const candidate of [undefined, '', 'wrong', `${token}y`]) {
      expect(
        authorizeCredentials({ host: `127.0.0.1:${port}`, origin: ext, token: candidate }, options),
      ).toEqual({ ok: false, status: 401, body: { error: 'unauthorized', repairRequired: true } });
    }
  });

  it('accepts MCP (no Origin) and extension clients with a valid token', () => {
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
  });

  it('honours an explicit extension id allow-list', () => {
    expect(isAllowedOrigin(ext, ['c'.repeat(32)])).toBe(false);
    expect(isAllowedOrigin(ext, ['b'.repeat(32)])).toBe(true);
    expect(isAllowedOrigin(`chrome-extension://${'z'.repeat(32)}`, null)).toBe(false);
  });
});

describe('authorizeRequest / checkHostOnly', () => {
  it('reads Host, Origin and X-CSSPicker-Token headers', () => {
    const headers = { host: `127.0.0.1:${port}`, 'x-csspicker-token': token };
    expect(authorizeRequest({ headers }, options)).toEqual({ ok: true, client: 'mcp' });
    expect(checkHostOnly({ headers }, port)).toBe(true);
    expect(checkHostOnly({ headers: { host: `localhost:${port}` } }, port)).toBe(false);
  });
});
