import { describe, expect, it } from 'vitest';
import { blend, contrastRatio, formatRatio, isLow, luminance, thresholdOf } from './contrast';

// INT-20261225-011042 AC-2·AC-3·AC-6

const BLACK = [0, 0, 0] as const;
const WHITE = [255, 255, 255] as const;

describe('contrast', () => {
  it('computes the WCAG ratio regardless of which color is brighter', () => {
    expect(luminance(WHITE)).toBeCloseTo(1, 10);
    expect(contrastRatio(BLACK, WHITE)).toBeCloseTo(21, 10);
    expect(contrastRatio(WHITE, BLACK)).toBeCloseTo(21, 10);
    expect(contrastRatio(WHITE, WHITE)).toBe(1);
    // 널리 알려진 경계: #767676 은 통과, #777777 은 미달.
    expect(contrastRatio([118, 118, 118], WHITE)).toBeCloseTo(4.54, 2);
    expect(contrastRatio([119, 119, 119], WHITE)).toBeCloseTo(4.48, 2);
  });

  it('uses the linear segment for dark channels', () => {
    expect(luminance([10, 10, 10])).toBeCloseTo(10 / 255 / 12.92, 10);
  });

  it('blends in sRGB', () => {
    expect(blend([255, 0, 0, 0.5], WHITE)).toEqual([255, 127.5, 127.5]);
    expect(blend([1, 2, 3, 0], WHITE)).toEqual(WHITE);
    expect(blend([1, 2, 3, 1], WHITE)).toEqual([1, 2, 3]);
  });

  it.each([
    [16, 400, 4.5],
    [23.9, 400, 4.5],
    [24, 400, 3],
    [18.66, 700, 3],
    [18.66, 699, 4.5],
    [18.65, 700, 4.5],
  ])('uses the threshold for %spx weight %s', (size, weight, threshold) => {
    expect(thresholdOf(size, weight)).toBe(threshold);
  });

  it('passes at the threshold and rounds the shown ratio down', () => {
    expect(isLow(4.5, 4.5)).toBe(false);
    expect(isLow(4.49, 4.5)).toBe(true);
    expect(formatRatio(4.49)).toBe('4.4');
    expect(formatRatio(4.5)).toBe('4.5');
    // 4.6 * 10 = 46, 1.1 * 10 = 11.000000000000002 처럼 오차가 있어도 한 단계 내려가지 않는다.
    expect(formatRatio(4.6)).toBe('4.6');
    expect(formatRatio(0.7 + 0.1 + 1)).toBe('1.8');
    expect(formatRatio(20.999999999999996)).toBe('21.0');
  });
});
