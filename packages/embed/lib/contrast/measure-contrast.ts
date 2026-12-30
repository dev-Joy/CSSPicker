import { FORCE_HOVER_ATTR } from '../constants';
import { readSettled, withoutPreview } from '../preview/inline-style';
import { type ContrastThreshold, isLow } from './contrast';
import {
  boxParentOf,
  type ContrastMeasure,
  type ContrastTokenValues,
  readContrast,
} from './read-contrast';

// INT-20261225-011042 — 지금 화면의 대비를 판정한다. 변경 전 값은 미달일 때만 미리보기를 걷고 읽는다.

export type ContrastWarning =
  | { readonly kind: 'unknown' }
  | {
      readonly kind: 'low';
      readonly after: number;
      readonly threshold: ContrastThreshold;
      /** 글자가 보이지 않았으면 null. */
      readonly before: ContrastMeasure | null;
    };

/** 화면에 걸린 값. 뒤의 값이 이긴다. */
export type ContrastEntry = {
  readonly property: string;
  readonly value: string;
  readonly tokenValue?: string | undefined;
};

const RELEVANT = /^(?:color|background(?:-color|-image)?|opacity|font(?:-size|-weight)?|all)$/;

export const isContrastEntry = ({ property }: ContrastEntry): boolean => RELEVANT.test(property);

/** hover 색이 섞여 있어 기본 상태를 읽을 수 없는지. */
export const isHovered = (element: Element): boolean =>
  element.matches(':hover, :active') || element.hasAttribute(FORCE_HOVER_ATTR);

/** 색을 모르는 변수를 쓴 속성은 null 로 둔다. 아는 변수는 화면의 색으로 읽는다. */
const unknownTokensOf = (entries: readonly ContrastEntry[]): ContrastTokenValues => {
  const isUnknown = (properties: readonly string[]): boolean => {
    const last = entries.findLast(({ property }) => properties.includes(property));
    return last !== undefined && /var\(/i.test(last.value) && last.tokenValue === undefined;
  };
  return {
    ...(isUnknown(['color']) ? { color: null } : {}),
    ...(isUnknown(['background', 'background-color']) ? { 'background-color': null } : {}),
  };
};

/** 두 색이 모두 같은지. 비율만 보면 글자색과 배경색을 맞바꾼 것을 놓친다. */
const isSameLook = (one: ContrastMeasure, other: ContrastMeasure | null): boolean =>
  one.threshold === other?.threshold &&
  one.reading.kind === 'ratio' &&
  other.reading.kind === 'ratio' &&
  String(one.reading.text) === String(other.reading.text) &&
  String(one.reading.background) === String(other.reading.background);

/** 알릴 것이 없으면 null. */
export const measureContrast = (
  element: Element,
  entries: readonly ContrastEntry[],
): ContrastWarning | null => {
  if (!entries.some(isContrastEntry)) {
    return null;
  }
  const boxes: Element[] = [];
  for (let node: Element | null = element; node !== null; node = boxParentOf(node)) {
    boxes.push(node);
  }
  // 조상의 전환도 끝 값으로 읽는다.
  const read = (tokens?: ContrastTokenValues): ContrastMeasure | null =>
    readSettled(boxes, () => readContrast(element, tokens));
  const after = read(unknownTokensOf(entries));
  if (after === null) {
    return null;
  }
  const { reading, threshold } = after;
  if (reading.kind === 'unknown') {
    return { kind: 'unknown' };
  }
  if (!isLow(reading.ratio, threshold)) {
    return null;
  }
  const before = withoutPreview(element, () => read());
  return isSameLook(after, before)
    ? null
    : { kind: 'low', after: reading.ratio, threshold, before };
};
