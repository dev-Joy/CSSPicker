import { describe, expect, it } from 'vitest';
import {
  STYLE_PROPS_ALLOWED_KEYS,
  STYLE_PROPS_LIMITS,
  StylePropsSchema,
  isStyleSxWithinLimits,
} from './style-props.js';

/** `{"a":"<text>"}` 직렬화가 정확히 `bytes` UTF-8 바이트가 되도록 멀티바이트('가' = 3바이트)를 섞는다. */
const sxOfBytes = (bytes: number): { a: string } => {
  const textBytes = bytes - '{"a":""}'.length;
  return { a: '가'.repeat(1000) + 'x'.repeat(textBytes - 3000) };
};

const nestedOfDepth = (depth: number): unknown => {
  let value: unknown = 1;
  for (let level = 0; level < depth; level += 1) value = { k: value };
  return value;
};

describe('StylePropsSchema (spec §6.1.12, INT-20261211-140650)', () => {
  it('pins the allowlist and limits', () => {
    expect(STYLE_PROPS_ALLOWED_KEYS).toEqual(['variant', 'size', 'sx']);
    expect(STYLE_PROPS_LIMITS).toEqual({
      componentName: 128,
      stringValue: 128,
      sxMaxBytes: 4_096,
      sxMaxDepth: 4,
    });
  });

  it('accepts allowlisted props and strips keys outside the allowlist (AC-3)', () => {
    const parsed = StylePropsSchema.parse({
      componentName: 'Button',
      variant: 'outlined',
      size: 'small',
      sx: { p: 2, '&:hover': { color: 'tomato' } },
      onClick: 'x',
      value: 'secret',
      className: 'btn',
    });
    expect(parsed).toEqual({
      componentName: 'Button',
      variant: 'outlined',
      size: 'small',
      sx: { p: 2, '&:hover': { color: 'tomato' } },
    });
  });

  it('rejects when none of variant, size, sx is present', () => {
    expect(StylePropsSchema.safeParse({ componentName: 'Button' }).success).toBe(false);
    expect(StylePropsSchema.safeParse({ componentName: 'Button', onClick: 'x' }).success).toBe(
      false,
    );
  });

  it('enforces componentName/variant/size length at 128/129', () => {
    const at = 'a'.repeat(STYLE_PROPS_LIMITS.stringValue);
    const over = 'a'.repeat(STYLE_PROPS_LIMITS.stringValue + 1);
    expect(StylePropsSchema.safeParse({ componentName: at, variant: at, size: at }).success).toBe(
      true,
    );
    expect(StylePropsSchema.safeParse({ componentName: over, variant: 'x' }).success).toBe(false);
    expect(StylePropsSchema.safeParse({ componentName: 'B', variant: over }).success).toBe(false);
    expect(StylePropsSchema.safeParse({ componentName: 'B', size: over }).success).toBe(false);
  });

  it('rejects non-string variant/size', () => {
    expect(StylePropsSchema.safeParse({ componentName: 'B', variant: 1 }).success).toBe(false);
    expect(StylePropsSchema.safeParse({ componentName: 'B', size: { xs: 'small' } }).success).toBe(
      false,
    );
  });

  it('accepts sx depth 4 and rejects depth 5', () => {
    expect(StylePropsSchema.safeParse({ componentName: 'B', sx: nestedOfDepth(4) }).success).toBe(
      true,
    );
    const over = StylePropsSchema.safeParse({ componentName: 'B', sx: nestedOfDepth(5) });
    expect(over.success).toBe(false);
    expect(over.error?.issues[0]?.path).toEqual(['sx']);
  });

  it('enforces the sx byte limit at 4096/4097 including multibyte characters', () => {
    expect(new TextEncoder().encode(JSON.stringify(sxOfBytes(4_096))).length).toBe(4_096);
    expect(StylePropsSchema.safeParse({ componentName: 'B', sx: sxOfBytes(4_096) }).success).toBe(
      true,
    );
    expect(StylePropsSchema.safeParse({ componentName: 'B', sx: sxOfBytes(4_097) }).success).toBe(
      false,
    );
  });

  it('rejects a circular sx without throwing or looping', () => {
    const circular: Record<string, unknown> = { p: 2 };
    circular['self'] = circular;
    expect(() => StylePropsSchema.safeParse({ componentName: 'B', sx: circular })).not.toThrow();
    expect(StylePropsSchema.safeParse({ componentName: 'B', sx: circular }).success).toBe(false);
    expect(isStyleSxWithinLimits(circular)).toBe(false);
  });

  it('rejects a deeply nested sx (depth 10_000) without throwing', () => {
    const deep = nestedOfDepth(10_000);
    expect(() => StylePropsSchema.safeParse({ componentName: 'B', sx: deep })).not.toThrow();
    const parsed = StylePropsSchema.safeParse({ componentName: 'B', sx: deep });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.path).toEqual(['sx']);
  });

  it('rejects non-JSON sx values (function, Infinity)', () => {
    expect(StylePropsSchema.safeParse({ componentName: 'B', sx: () => ({}) }).success).toBe(false);
    expect(StylePropsSchema.safeParse({ componentName: 'B', sx: { p: Infinity } }).success).toBe(
      false,
    );
  });
});

describe('isStyleSxWithinLimits', () => {
  it('treats primitives as depth 0 and accepts them', () => {
    expect(isStyleSxWithinLimits('red')).toBe(true);
    expect(isStyleSxWithinLimits(null)).toBe(true);
    expect(isStyleSxWithinLimits([1, [2, [3, [4]]]])).toBe(true);
    expect(isStyleSxWithinLimits([1, [2, [3, [4, [5]]]]])).toBe(false);
  });
});
