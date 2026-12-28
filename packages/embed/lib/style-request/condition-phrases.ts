import type { StructuredRequest } from '@csspicker/shared';
import { stripPolite } from './rewrite-phrase';
import { markersOf, type ScopeMarker } from './state-phrases';

// INT-20261225-011034 FR-12·FR-15·FR-16 — 화면 크기 조건과 위치·겹침을 가리키는 말.

export type RequestViewport = NonNullable<StructuredRequest['viewport']>;

const DEVICES = [
  ['mobile', '모바일', /^(?:모바일|.*폰)/u],
  ['tablet', '태블릿', /^태블릿/u],
  ['desktop', 'PC', /^/u],
] as const;

const DEVICE = '모바일|(?:휴대|핸드|스마트)?폰|태블릿|PC|피씨|데스크[톱탑]';
const SIZE = String.raw`(\d{1,5})\s*(?:px|픽셀)\s*`;
const CONDITION_PATTERN = new RegExp(
  String.raw`(?<!\S)(?:(${DEVICE})(?:\s*화면)?에서|(?:(?:화면|창)\s*(?:너비|폭|크기)?(?:이|가)?\s*)?(?:${SIZE}(이상|초과)\s*(?:이고\s*)?)?${SIZE}(이하|이상|미만|초과)(?:의?\s*화면)?(?:에서|이면|일\s*때))(?:는|만)?\s*:?`,
  'giu',
);

/** 사용자가 말한 수를 경계 포함 여부만 맞춰 옮긴다. */
const boundOf = (size: string | undefined, word: string | undefined): RequestViewport => {
  const value = Number(size);
  if (size === undefined || word === undefined) {
    return {};
  }
  return word === '이상' || word === '초과'
    ? { minWidth: word === '초과' ? value + 1 : value }
    : { maxWidth: word === '미만' ? value - 1 : value };
};

export const conditionMarkersOf = (text: string): ScopeMarker<RequestViewport>[] =>
  markersOf(text, CONDITION_PATTERN, ([, device, from, fromWord, size, word]) => {
    if (device !== undefined) {
      const found = DEVICES.find(([, , pattern]) => pattern.test(device));
      return { device: found?.[0] ?? 'desktop' };
    }
    const viewport = { ...boundOf(from, fromWord), ...boundOf(size, word) };
    const { minWidth = 0, maxWidth = Infinity } = viewport;
    return maxWidth < minWidth ? null : viewport;
  });

/** `inner` 가 맞는 화면이면 `outer` 도 항상 맞는지. 기기 이름과 px 는 비교할 수 없다. */
export const coversViewport = (outer: RequestViewport, inner: RequestViewport): boolean =>
  outer.device === inner.device &&
  (outer.minWidth ?? 0) <= (inner.minWidth ?? 0) &&
  (outer.maxWidth ?? Infinity) >= (inner.maxWidth ?? Infinity);

/** 화면에 보여 줄 조건 이름. */
export const viewportLabelOf = ({ device, minWidth, maxWidth }: RequestViewport): string =>
  [
    ...(device === undefined ? [] : [`${DEVICES.find(([id]) => id === device)?.[1]} 화면`]),
    ...(minWidth === undefined ? [] : [`${minWidth}px 이상`]),
    ...(maxWidth === undefined ? [] : [`${maxWidth}px 이하`]),
  ].join(' ');

const PIN_PATTERN =
  /^(?:(?:화면\s*)?(?:맨\s*)?(?:위|상단)(?:쪽)?(?:에|으?로)\s*(?:계속\s*)?고정(?:하게|되게|시켜)?|스크롤\s*(?:해도|하면|할\s*때도?)\s*(?:계속\s*)?(?:따라\s*(?:오|다니)게|고정(?:되게)?))$/u;
const OVERLAP_PATTERN =
  /^다른\s*(?:거|것|요소|애)(?:에|한테)?\s*가(?:려져|려졌어|려집니다|려짐|려지네)(?:요|서\s*안\s*보여요?)?$/u;

/** 구절 전체가 고정·겹침 이야기일 때만 읽는다. 하나로 정하지 않고 고르게 한다. */
export const readPositionRequest = (text: string): 'pin' | 'overlap' | null => {
  const phrase = stripPolite(text);
  return PIN_PATTERN.test(phrase) ? 'pin' : OVERLAP_PATTERN.test(phrase) ? 'overlap' : null;
};
