import { describe, expect, it } from 'vitest';
import { generateToken, tokensEqual } from './token.js';

describe('token', () => {
  it('generates 32-byte base64url tokens that differ per call', () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(a, 'base64url')).toHaveLength(32);
    expect(a).not.toBe(b);
  });

  it('compares tokens with length pre-check', () => {
    const token = generateToken();
    expect(tokensEqual(token, token)).toBe(true);
    expect(tokensEqual(token, `${token}x`)).toBe(false);
    expect(tokensEqual(token, token.slice(1))).toBe(false);
    expect(tokensEqual(token, undefined)).toBe(false);
    expect(tokensEqual('', '')).toBe(false);
  });
});
