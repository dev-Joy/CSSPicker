import { HSL_NUMBERS, tokenNameOf } from '../style-request/token-names';
import { rgbaOf } from '../verify/compare-values';

// INT-20261225-011039 FR-2·FR-4 — 선택한 요소에서 색 변수를 읽는다. 다크 모드나 조상이 바꾼 값도 브라우저가 정한다.

/** 색 자리에 쓸 변수 하나를 요소에서 확인한 결과. */
export type TokenColor = {
  readonly name: string;
  /** 색으로 쓸 수 있는 CSS 값. 색이 아니거나 정의가 없으면 null. */
  readonly value: string | null;
  /** 지금 화면의 색. */
  readonly color?: string;
  /** 이 자리(`hover:color` 등)에서만 쓰는 색. 없으면 나머지 모든 자리의 색이다. */
  readonly property?: string;
  readonly isMissing?: true;
};

export const TOKEN_PROPERTIES: ReadonlySet<string> = new Set([
  'background-color',
  'color',
  'border-color',
]);
const GLOBAL_KEYWORD = /^(?:inherit|initial|unset|revert(?:-layer|-rule)?)?$/i;
/**
 * 요소가 바뀌어도 같고 canvas 로 정확히 바꿀 수 있는 색. 색 이름은 `CanvasText`·`currentColor` 처럼
 * 요소에 따라 다를 수 있고, 투명도가 든 16진 표기는 canvas 에서 색이 뭉개진다.
 */
const FIXED_COLOR = /^(?:#(?:\w{3}){1,2}|[a-z]+\([^a-z(]*\))$/i;

/** 변수를 쓴 선언이면 색 속성에 변수 하나만 쓴 것인지. 대체값이 있으면 색인지 확인할 수 없다. */
export const isTokenDeclaration = ({
  property,
  value,
}: {
  readonly property: string;
  readonly value: string;
}): boolean => TOKEN_PROPERTIES.has(property) && tokenNameOf(value) !== null;

/** `color` 는 브라우저가 해석할 원래 표기다. */
export const readToken = (element: Element, name: string): TokenColor => {
  const view = element.ownerDocument.defaultView;
  const raw = view?.getComputedStyle(element).getPropertyValue(name).trim() ?? '';
  if (view === null || GLOBAL_KEYWORD.test(raw)) {
    return { name, value: null, isMissing: true };
  }
  if (HSL_NUMBERS.test(raw)) {
    return { name, value: `hsl(var(${name}))`, color: `hsl(${raw})` };
  }
  return CSS.supports('color', raw)
    ? { name, value: `var(${name})`, color: raw }
    : { name, value: null };
};

export const dependsOnElement = (color: string): boolean => !FIXED_COLOR.test(color);

/**
 * 요소의 그 자리에 쓰면 계산될 색. 요소에 걸어 보면 페이지에 전환 이벤트가 나가므로 이 도구의
 * Shadow root 안 임시 요소로 계산한다. values 에는 변수를 푼 값만 담는다.
 */
export const colorAt = (
  element: Element,
  property: string,
  values: ReadonlyMap<string, string>,
): string | null => {
  const { ownerDocument: doc, parentElement } = element;
  const root = doc.querySelector('[data-cp-overlay]')?.shadowRoot ?? null;
  if (root === null) {
    return null;
  }
  const outer = doc.createElement('div');
  const inner = doc.createElement('div');
  for (const [probe, source] of [
    [outer, parentElement],
    [inner, element],
  ] as const) {
    probe.style.cssText = 'all: initial; display: none';
    if (source !== null) {
      const context = getComputedStyle(source);
      for (const name of ['color-scheme', 'color']) {
        probe.style.setProperty(name, context.getPropertyValue(name));
      }
    }
  }
  for (const name of ['color', property]) {
    const value = values.get(name);
    if (value !== undefined) {
      inner.style.setProperty(name, value);
    }
  }
  outer.append(inner);
  root.append(outer);
  try {
    return getComputedStyle(inner).getPropertyValue(
      property === 'border-color' ? 'border-top-color' : property,
    );
  } finally {
    outer.remove();
  }
};

/** 전달할 색값. 바꿀 수 없으면 원래 표기를 그대로 쓴다. */
export const rgbOf = (doc: Document, color: string): string => {
  const rgba = rgbaOf(doc, color);
  if (rgba === null) {
    return color;
  }
  const [red, green, blue, alpha = 255] = rgba;
  const channels = `${red}, ${green}, ${blue}`;
  if (alpha === 255) {
    return `rgb(${channels})`;
  }
  // 브라우저처럼 같은 값으로 돌아가면 소수 둘째 자리까지만 쓴다.
  const short = Number((alpha / 255).toFixed(2));
  const ratio = Math.round(short * 255) === alpha ? short : Number((alpha / 255).toFixed(3));
  return `rgba(${channels}, ${ratio})`;
};
