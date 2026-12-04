import { describe, expect, it } from 'vitest';
import { applyUnit, parseNumeric, pxToRem, remToPx } from './units';

describe('unit parsing and conversion (E-12)', () => {
  it('parses numeric input with optional suffix', () => {
    expect(parseNumeric('16')).toBe(16);
    expect(parseNumeric(' 1.5rem ')).toBe(1.5);
    expect(parseNumeric('42%')).toBe(42);
    expect(parseNumeric('auto')).toBeNull();
    expect(parseNumeric('')).toBeNull();
  });

  it('converts px and rem against the root font size', () => {
    expect(pxToRem(20, 16)).toBe(1.25);
    expect(pxToRem(20, 0)).toBe(20);
    expect(remToPx(1.5, 16)).toBe(24);
    expect(remToPx(1.5, 0)).toBe(1.5);
  });

  it('applies px / rem / % / auto to final after strings', () => {
    expect(applyUnit('20', 'px', 16)).toBe('20px');
    expect(applyUnit('20px', 'rem', 16)).toBe('1.25rem');
    expect(applyUnit('1.25rem', 'px', 16)).toBe('20px');
    expect(applyUnit('42', '%', 16)).toBe('42%');
    expect(applyUnit('50%', '%', 16)).toBe('50%');
    expect(applyUnit('anything', 'auto', 16)).toBe('auto');
    expect(applyUnit('not-a-number', 'px', 16)).toBeNull();
  });
});
