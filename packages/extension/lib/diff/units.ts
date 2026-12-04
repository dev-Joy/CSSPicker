import type { CssValueUnit } from '@csspicker/shared';

// FR-04·E-12 — px / rem / % / auto 단위 선택기. px↔rem 은 root font-size 기준 환산,
// % 는 자동 환산 없이 숫자 그대로, auto 는 'auto' 문자열로 고정한다.

const NUMERIC = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*(px|rem|%)?\s*$/i;

export type ParsedNumeric = {
  readonly value: number;
  /** 입력에 붙어 있던 단위(px/rem/%), 없으면 null. */
  readonly unit: CssValueUnit | null;
};

const round = (value: number): number => {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const rounded = Number(value.toFixed(4));
  return Object.is(rounded, -0) ? 0 : rounded;
};

/** 숫자(단위 접미 허용)를 파싱한다. 숫자가 아니면 null. */
export const parseNumeric = (input: string): number | null => {
  const match = NUMERIC.exec(input);
  if (match === null || match[1] === undefined) {
    return null;
  }
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
};

export const parseNumericWithUnit = (input: string): ParsedNumeric | null => {
  const match = NUMERIC.exec(input);
  if (match === null || match[1] === undefined) {
    return null;
  }
  const value = Number(match[1]);
  if (!Number.isFinite(value)) {
    return null;
  }
  const suffix = match[2]?.toLowerCase();
  const unit: CssValueUnit | null =
    suffix === 'px' || suffix === 'rem' || suffix === '%' ? suffix : null;
  return { value, unit };
};

/** root font-size 가 0 이하이면 환산하지 않고 원값을 유지한다(0 나눗셈 방지). */
export const pxToRem = (pxValue: number, rootFontSizePx: number): number =>
  rootFontSizePx > 0 ? round(pxValue / rootFontSizePx) : pxValue;

export const remToPx = (remValue: number, rootFontSizePx: number): number =>
  rootFontSizePx > 0 ? round(remValue * rootFontSizePx) : remValue;

/**
 * 사용자 입력을 선택 단위의 최종 `after` 문자열로 만든다.
 * px↔rem 은 입력에 붙은 단위를 근거로 환산하고, % 는 숫자 그대로 `%` 를 붙인다.
 */
export const applyUnit = (
  input: string,
  unit: CssValueUnit,
  rootFontSizePx: number,
): string | null => {
  if (unit === 'auto') {
    return 'auto';
  }
  const parsed = parseNumericWithUnit(input);
  if (parsed === null) {
    return null;
  }
  switch (unit) {
    case 'px': {
      const value = parsed.unit === 'rem' ? remToPx(parsed.value, rootFontSizePx) : parsed.value;
      return `${round(value)}px`;
    }
    case 'rem': {
      const value = parsed.unit === 'px' ? pxToRem(parsed.value, rootFontSizePx) : parsed.value;
      return `${round(value)}rem`;
    }
    case '%':
      return `${round(parsed.value)}%`;
    default:
      return null;
  }
};
