import { describe, expect, it } from 'vitest';
import { BootstrapTokenResponseSchema } from './auth-bootstrap.js';

const valid = {
  token: 'a'.repeat(16),
  originKey: 'http://127.0.0.1:5173',
  expiresAt: '2026-12-16T00:00:00.000Z',
};

describe('BootstrapTokenResponseSchema', () => {
  it('accepts a valid bootstrap token response', () => {
    expect(BootstrapTokenResponseSchema.parse(valid)).toEqual(valid);
  });

  it('rejects short tokens, empty originKey and non-datetime expiresAt', () => {
    expect(
      BootstrapTokenResponseSchema.safeParse({ ...valid, token: 'a'.repeat(15) }).success,
    ).toBe(false);
    expect(BootstrapTokenResponseSchema.safeParse({ ...valid, token: '' }).success).toBe(false);
    expect(BootstrapTokenResponseSchema.safeParse({ ...valid, originKey: '' }).success).toBe(false);
    expect(
      BootstrapTokenResponseSchema.safeParse({ ...valid, expiresAt: 'not-a-datetime' }).success,
    ).toBe(false);
  });
});
