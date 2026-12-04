import { describe, expect, it } from 'vitest';
import { isLoopbackHost, normalizeOriginKey } from './origin-key.js';

describe('normalizeOriginKey', () => {
  it('maps localhost / 127.0.0.1 / [::1] to the same key', () => {
    expect(normalizeOriginKey('http://localhost:5173')).toBe('http://127.0.0.1:5173');
    expect(normalizeOriginKey('http://127.0.0.1:5173')).toBe('http://127.0.0.1:5173');
    expect(normalizeOriginKey('http://[::1]:5173')).toBe('http://127.0.0.1:5173');
    expect(normalizeOriginKey('https://LOCALHOST:5173/path?q=1')).toBe('http://127.0.0.1:5173');
  });

  it('keeps ports separate', () => {
    expect(normalizeOriginKey('http://localhost:3000')).not.toBe(
      normalizeOriginKey('http://localhost:5173'),
    );
  });

  it('fills scheme default port when omitted', () => {
    expect(normalizeOriginKey('http://localhost')).toBe('http://127.0.0.1:80');
    expect(normalizeOriginKey('https://localhost')).toBe('http://127.0.0.1:443');
    expect(normalizeOriginKey('https://Example.COM')).toBe('https://example.com:443');
  });

  it('preserves non-loopback hosts in lowercase with port', () => {
    expect(normalizeOriginKey('http://My-Box.local:8080/app')).toBe('http://my-box.local:8080');
    expect(normalizeOriginKey('http://192.168.0.10:3000')).toBe('http://192.168.0.10:3000');
  });

  it('returns null for unparsable or non-http(s) input', () => {
    expect(normalizeOriginKey('not a url')).toBeNull();
    expect(normalizeOriginKey('')).toBeNull();
    expect(normalizeOriginKey('chrome-extension://abcdefghijklmnopabcdefghijklmnop')).toBeNull();
    expect(normalizeOriginKey('file:///tmp/index.html')).toBeNull();
  });
});

describe('isLoopbackHost', () => {
  it('detects loopback hosts only', () => {
    expect(isLoopbackHost('localhost')).toBe(true);
    expect(isLoopbackHost('127.0.0.1')).toBe(true);
    expect(isLoopbackHost('[::1]')).toBe(true);
    expect(isLoopbackHost('example.com')).toBe(false);
    expect(isLoopbackHost('0.0.0.0')).toBe(false);
  });
});
