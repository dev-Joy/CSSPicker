import { rgbaOf } from '../verify/compare-values';
import {
  blend,
  type ContrastThreshold,
  contrastRatio,
  type Rgb,
  type Rgba,
  thresholdOf,
} from './contrast';

// INT-20261225-011042 FR-2~FR-6·FR-14 — 화면을 읽기만 한다. 증명할 수 없으면 확인 불가로 둔다.

export type ContrastReading =
  | {
      readonly kind: 'ratio';
      readonly ratio: number;
      /** 배경 위에 겹쳐 실제로 보이는 글자색. */
      readonly text: Rgb;
      readonly background: Rgb;
    }
  | { readonly kind: 'unknown' };

export type ContrastMeasure = {
  readonly reading: ContrastReading;
  readonly threshold: ContrastThreshold;
};

/** `var()` 로 바꾼 속성의 색값. 색값을 모르면 null. */
export type ContrastTokenValues = {
  readonly color?: string | null;
  readonly 'background-color'?: string | null;
};

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const WHITE: Rgb = [255, 255, 255];
const NUMBER = String.raw`(-?[\d.]+(?:e[+-]?\d+)?)`;
const RGB_COLOR = new RegExp(
  String.raw`^(?:rgba?\(|(color)\(srgb )${NUMBER},? ${NUMBER},? ${NUMBER}(?:(?:,| \/) ${NUMBER})?\)$`,
);
/** 글자를 보여 주지 않는 입력. */
const TEXTLESS_INPUT = /^(?:checkbox|radio|range|color|file|hidden|image)$/;
/** 뒤 배경이 조상과 다를 수 있는 배치. */
const DETACHED = /^(?:fixed|absolute|sticky)$/;

/** 정확히 바꿀 수 없는 색은 null. */
const parseColor = (doc: Document, value: string): Rgba | null => {
  const match = RGB_COLOR.exec(value);
  if (match !== null) {
    const scale = match[1] === undefined ? 1 : 255;
    const [red = NaN, green = NaN, blue = NaN] = match
      .slice(2, 5)
      .map((channel) => Math.min(255, Math.max(0, Number(channel) * scale)));
    const alpha = Math.min(1, Math.max(0, Number(match[5] ?? 1)));
    return [red, green, blue, alpha].some(Number.isNaN) ? null : [red, green, blue, alpha];
  }
  // canvas 는 요소의 글자색과 화면 모드를 몰라 이런 값을 다른 색으로 바꾼다.
  if (/currentcolor|light-dark/i.test(value)) {
    return null;
  }
  const [red = 0, green = 0, blue = 0, alpha = -1] = rgbaOf(doc, value) ?? [];
  // 반투명한 색은 8비트로 줄면서 오차가 커진다.
  return alpha === 255 || alpha === 0 ? [red, green, blue, alpha / 255] : null;
};

/** 자식 요소의 글자는 세지 않는다. 입력 요소는 화면에 보이는 값을 본다. */
const hasOwnText = (element: Element): boolean => {
  if (/^(?:input|textarea|select)$/.test(element.localName)) {
    const { type, value } = element as HTMLInputElement;
    return !TEXTLESS_INPUT.test(type) && value.trim() !== '';
  }
  return Array.from(element.childNodes).some(
    (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '',
  );
};

const isShown = (element: Element, style: CSSStyleDeclaration): boolean =>
  element.isConnected &&
  style.display !== 'none' &&
  !/^(?:hidden|collapse)$/.test(style.visibility) &&
  Number.parseFloat(style.fontSize) !== 0 &&
  // 상자가 없는 display: contents 는 글자가 보여도 false 를 돌려준다.
  (style.display === 'contents' || element.checkVisibility?.() !== false);

/** Shadow DOM 을 포함해 화면에서 감싸는 요소. */
export const boxParentOf = (element: Element): Element | null => {
  const root = element.getRootNode();
  return (
    element.assignedSlot ?? element.parentElement ?? (root instanceof ShadowRoot ? root.host : null)
  );
};

/** 값이 없거나 초기값이면 false. */
const isSet = (style: CSSStyleDeclaration, name: string, initial = 'none'): boolean => {
  const value = style.getPropertyValue(name);
  return value !== '' && value !== initial;
};

/** 어두운 화면의 기본 배경색은 알 수 없다. */
const isDarkCanvas = (doc: Document, view: Window): boolean => {
  const own = view.getComputedStyle(doc.documentElement).getPropertyValue('color-scheme');
  const scheme =
    own === '' || own === 'normal'
      ? (doc.querySelector<HTMLMetaElement>('meta[name="color-scheme" i]')?.content ?? '')
      : own;
  return (
    /\bdark\b/i.test(scheme) &&
    (!/\blight\b/i.test(scheme) || view.matchMedia('(prefers-color-scheme: dark)').matches)
  );
};

/** 요소부터 조상까지 겹친 배경색. 확인할 수 없으면 null. */
const readBackground = (element: Element, view: Window, token?: string): Rgb | null => {
  const doc = element.ownerDocument;
  const layers: Rgba[] = [];
  let base: Rgb | null = null;
  for (let node: Element | null = element; node !== null; node = boxParentOf(node)) {
    const style = view.getComputedStyle(node);
    if (style.display === 'contents') {
      continue;
    }
    // 묶음 전체에 걸리는 효과는 불투명한 배경 위쪽 조상에 있어도 색을 바꾼다.
    if (
      node.namespaceURI !== HTML_NAMESPACE ||
      isSet(style, 'opacity', '1') ||
      isSet(style, 'filter') ||
      isSet(style, 'mix-blend-mode', 'normal') ||
      isSet(style, 'mask-image')
    ) {
      return null;
    }
    if (base !== null) {
      continue;
    }
    const value = node === element && token !== undefined ? token : style.backgroundColor;
    const color = value === '' ? ([0, 0, 0, 0] as const) : parseColor(doc, value);
    if (
      color === null ||
      isSet(style, 'background-image') ||
      style.getPropertyValue('background-clip').includes('text')
    ) {
      return null;
    }
    const [red, green, blue, alpha] = color;
    if (alpha === 1) {
      base = [red, green, blue];
    } else if (DETACHED.test(style.position) || isSet(style, 'backdrop-filter')) {
      return null;
    } else {
      layers.push(color);
    }
  }
  if (base === null && isDarkCanvas(doc, view)) {
    return null;
  }
  return layers.reduceRight<Rgb>((under, over) => blend(over, under), base ?? WHITE);
};

/** 직접 가진 보이는 글자가 없으면 null. */
export const readContrast = (
  element: Element,
  tokenValues: ContrastTokenValues = {},
): ContrastMeasure | null => {
  const doc = element.ownerDocument;
  const view = doc.defaultView;
  if (view === null || !hasOwnText(element)) {
    return null;
  }
  const style = view.getComputedStyle(element);
  if (!isShown(element, style)) {
    return null;
  }
  const threshold = thresholdOf(
    Number.parseFloat(style.fontSize),
    Number.parseFloat(style.fontWeight),
  );
  const { color: textToken, 'background-color': backgroundToken } = tokenValues;
  // 글자를 color 가 아닌 색으로 칠하면 계산한 값이 화면과 다르다.
  const paintedOtherwise =
    isSet(style, '-webkit-text-fill-color', style.color) ||
    Number.parseFloat(style.getPropertyValue('-webkit-text-stroke-width')) > 0;
  const text =
    textToken === null || paintedOtherwise ? null : parseColor(doc, textToken ?? style.color);
  const background =
    text === null || text[3] === 0 || backgroundToken === null
      ? null
      : readBackground(element, view, backgroundToken);
  if (text === null || background === null) {
    return { reading: { kind: 'unknown' }, threshold };
  }
  const shown = blend(text, background);
  return {
    reading: {
      kind: 'ratio',
      ratio: contrastRatio(shown, background),
      text: shown,
      background,
    },
    threshold,
  };
};
