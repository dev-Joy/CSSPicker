import { describe, expect, it, vi } from 'vitest';
import { sendJson } from './http-json.js';

const createTarget = (headersSent = false) => ({
  headersSent,
  writeHead: vi.fn<(status: number, headers: Record<string, string | number>) => void>(),
  end: vi.fn<(body: string) => void>(),
  destroy: vi.fn<() => void>(),
});

describe('sendJson', () => {
  it('sends base headers and the UTF-8 byte length', () => {
    const res = createTarget();
    sendJson(res, 200, { a: '한글' });
    expect(res.writeHead).toHaveBeenCalledExactlyOnceWith(200, {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': 14,
    });
    expect(res.end).toHaveBeenCalledExactlyOnceWith('{"a":"한글"}');
  });

  it('keeps extra headers but drops protected ones regardless of case', () => {
    const res = createTarget();
    sendJson(
      res,
      405,
      {},
      {
        Allow: 'GET',
        'content-type': 'text/html',
        'CONTENT-LENGTH': '999',
        'x-content-type-options': 'off',
      },
    );
    expect(res.writeHead).toHaveBeenCalledExactlyOnceWith(405, {
      'Cache-Control': 'no-store',
      Allow: 'GET',
      'X-Content-Type-Options': 'nosniff',
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': 2,
    });
  });

  it('allows Cache-Control to be overridden', () => {
    const res = createTarget();
    sendJson(res, 200, {}, { 'Cache-Control': 'private' });
    expect(res.writeHead.mock.calls[0]?.[1]).toMatchObject({ 'Cache-Control': 'private' });
  });

  it('destroys the response once when headers were already sent', () => {
    const res = createTarget(true);
    sendJson(res, 500, {});
    expect(res.destroy).toHaveBeenCalledTimes(1);
    expect(res.writeHead).not.toHaveBeenCalled();
    expect(res.end).not.toHaveBeenCalled();
  });
});
