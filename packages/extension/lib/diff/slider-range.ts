import type { CssValueUnit } from '@csspicker/shared';

// FR-9·Q2·Q5 — 슬라이더 기본 범위(단위별)와 현재값 포함 확장. margin 계열만 음수를 허용한다.

export type SliderRange = {
  readonly min: number;
  readonly max: number;
  readonly step: number;
};

const SLIDER_UNIT_RANGES = {
  px: { min: 0, max: 200, step: 1 },
  rem: { min: 0, max: 10, step: 0.125 },
  '%': { min: 0, max: 100, step: 1 },
} as const satisfies Readonly<Record<'px' | 'rem' | '%', SliderRange>>;

const MARGIN_PROPERTY = /^margin(?:-(?:top|right|bottom|left))?$/;

// units.ts 의 비공개 round 와 동일 규칙(공용 계약 변경 없이 국소 복제).
const round4 = (value: number): number => {
  const rounded = Number(value.toFixed(4));
  return Object.is(rounded, -0) ? 0 : rounded;
};

const alignUp = (value: number, step: number): number => round4(Math.ceil(value / step) * step);

const alignDown = (value: number, step: number): number => round4(Math.floor(value / step) * step);

export const sliderRangeOf = (
  property: string,
  unit: CssValueUnit,
  current: number | null,
): SliderRange => {
  const key = unit === 'auto' ? 'px' : unit;
  const base = SLIDER_UNIT_RANGES[key];
  let min: number = MARGIN_PROPERTY.test(property) ? -base.max : base.min;
  let max: number = base.max;
  if (current !== null) {
    if (current > max) {
      max = alignUp(current, base.step);
    }
    if (current < min) {
      min = alignDown(current, base.step);
    }
  }
  return { min, max, step: base.step };
};
