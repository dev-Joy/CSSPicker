import { describe, expect, it } from 'vitest';
import { RuntimeFileSchema } from './runtime-file.js';

describe('RuntimeFileSchema', () => {
  it('parses { pid, port, version }', () => {
    expect(RuntimeFileSchema.safeParse({ pid: 1, port: 1, version: '0.1.0' }).success).toBe(true);
    expect(RuntimeFileSchema.safeParse({ pid: 1, port: 65535, version: '0.1.0' }).success).toBe(
      true,
    );
  });

  it('rejects missing fields and out-of-range values', () => {
    expect(RuntimeFileSchema.safeParse({ port: 19520, version: '0.1.0' }).success).toBe(false);
    expect(RuntimeFileSchema.safeParse({ pid: 1, version: '0.1.0' }).success).toBe(false);
    expect(RuntimeFileSchema.safeParse({ pid: 1, port: 19520 }).success).toBe(false);
    expect(RuntimeFileSchema.safeParse({ pid: 0, port: 19520, version: '0.1.0' }).success).toBe(
      false,
    );
    expect(RuntimeFileSchema.safeParse({ pid: 1, port: 0, version: '0.1.0' }).success).toBe(false);
    expect(RuntimeFileSchema.safeParse({ pid: 1, port: 65536, version: '0.1.0' }).success).toBe(
      false,
    );
  });

  it('strips a legacy token field (schema default behaviour, no token in runtime.json)', () => {
    const parsed = RuntimeFileSchema.parse({
      pid: 1,
      port: 19520,
      version: '0.1.0',
      token: 'should-not-survive',
    });
    expect(parsed).toEqual({ pid: 1, port: 19520, version: '0.1.0' });
    expect(parsed).not.toHaveProperty('token');
  });
});
