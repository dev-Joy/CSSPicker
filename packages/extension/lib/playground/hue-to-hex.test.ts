import { describe, expect, it } from 'vitest';
import { hexToHue, hueToHex, normalizeHue } from './hue-to-hex';

// AC-7 — hue 266 ↔ #8c48e5, 360/-94 순환.

describe('hue to hex', () => {
  it('converts the intent accent hue to #8c48e5 (AC-7·A-2)', () => {
    expect(hueToHex(266)).toBe('#8c48e5');
    expect(hueToHex(266, 75, 59)).toBe('#8c48e5');
  });

  it('maps hue 0 to #e54848 (AC-7)', () => {
    expect(hueToHex(0)).toBe('#e54848');
  });

  it('normalizes out-of-range hues (AC-7)', () => {
    expect(hueToHex(360)).toBe(hueToHex(0));
    expect(hueToHex(-94)).toBe(hueToHex(266));
    expect(normalizeHue(360)).toBe(0);
    expect(normalizeHue(-94)).toBe(266);
    expect(normalizeHue(720 + 45)).toBe(45);
    expect(normalizeHue(Number.NaN)).toBe(0);
    expect(normalizeHue(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('returns lowercase 6-digit hex', () => {
    expect(hueToHex(120)).toMatch(/^#[0-9a-f]{6}$/);
    expect(hueToHex(120)).toBe('#48e548');
  });

  it('round-trips hex back to hue', () => {
    expect(hexToHue('#8c48e5')).toBe(266);
    expect(hexToHue('#e54848')).toBe(0);
    expect(hexToHue('8c48e5')).toBe(266);
    expect(hexToHue('#fff')).toBe(0);
    expect(hexToHue('not-a-color')).toBeNull();
    expect(hexToHue('#12345')).toBeNull();
  });
});
