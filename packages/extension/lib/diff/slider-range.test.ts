import { describe, expect, it } from 'vitest';
import { sliderRangeOf } from './slider-range';

describe('sliderRangeOf', () => {
  it('returns the unit defaults', () => {
    expect(sliderRangeOf('width', 'px', null)).toEqual({ min: 0, max: 200, step: 1 });
    expect(sliderRangeOf('width', 'rem', null)).toEqual({ min: 0, max: 10, step: 0.125 });
    expect(sliderRangeOf('width', '%', null)).toEqual({ min: 0, max: 100, step: 1 });
  });

  it('falls back to the px range for the auto unit', () => {
    expect(sliderRangeOf('width', 'auto', null)).toEqual({ min: 0, max: 200, step: 1 });
  });

  it('allows negative min only for margin properties (Q5)', () => {
    expect(sliderRangeOf('margin', 'px', null)).toEqual({ min: -200, max: 200, step: 1 });
    expect(sliderRangeOf('margin-top', 'rem', null)).toEqual({ min: -10, max: 10, step: 0.125 });
    expect(sliderRangeOf('margin-left', '%', null)).toEqual({ min: -100, max: 100, step: 1 });
    expect(sliderRangeOf('padding', 'px', null)).toEqual({ min: 0, max: 200, step: 1 });
  });

  it('expands max to include a value above the default (E-3)', () => {
    expect(sliderRangeOf('width', 'px', 350)).toEqual({ min: 0, max: 350, step: 1 });
  });

  it('aligns an expanded max up to the step', () => {
    expect(sliderRangeOf('width', 'px', 350.5)).toEqual({ min: 0, max: 351, step: 1 });
  });

  it('expands min for a negative value on non-margin properties (E-4)', () => {
    expect(sliderRangeOf('width', 'px', -20)).toEqual({ min: -20, max: 200, step: 1 });
  });

  it('expands min for a negative margin value below the margin range', () => {
    expect(sliderRangeOf('margin', 'rem', -12)).toEqual({ min: -12, max: 10, step: 0.125 });
  });

  it('keeps the default range for an in-range current value', () => {
    expect(sliderRangeOf('padding', 'rem', 1.5)).toEqual({ min: 0, max: 10, step: 0.125 });
  });
});
