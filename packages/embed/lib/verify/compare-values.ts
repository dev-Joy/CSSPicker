// INT-20261225-011035 FR-8·§6.2 — 요청값과 화면 값을 브라우저가 계산한 값끼리 비교한다.
// 거짓 성공이 가장 나쁘므로 증명할 수 없는 값은 확인 불가로 둔다.

export type ExpectedDeclaration = {
  readonly property: string;
  readonly value: string;
  /** `var()` 값을 적용할 때 계산한 값. 없으면 비교하지 않는다. */
  readonly tokenValue?: string;
};

export type VerifyDiff = {
  readonly property: string;
  readonly expected: string;
  readonly actual: string;
};

export type CompareResult =
  | { readonly kind: 'match' }
  | { readonly kind: 'mismatch'; readonly diffs: readonly VerifyDiff[] }
  | { readonly kind: 'unknown'; readonly reason: 'not-comparable' }
  /** 뒤에 보낸 요청이 모두 덮어써 비교할 값이 남지 않았다. */
  | { readonly kind: 'excluded' };

type Longhand = {
  readonly declaration: ExpectedDeclaration;
  /** 브라우저가 해석하지 못한 값이면 null. */
  readonly specified: string | null;
};

const NOT_COMPARABLE: CompareResult = { kind: 'unknown', reason: 'not-comparable' };

/** 부모에 따라 계산값이 달라지는 키워드. */
const PARENT_KEYWORD = /^(?:inherit|unset|revert|legacy|math$|.*match-parent)/;
/** 임시 요소에서도 결과가 같은 함수·단위만 허용하고, 목록에 없으면 확인 불가로 둔다. */
const UNKNOWN_FUNCTION =
  /(?<![\w-])(?!(?:(?:rgb|hsl)a?|hwb|(?:ok)?l(?:ab|ch)|color(?:-mix)?|light-dark|calc|min|max|clamp|minmax|(?:matrix|translate|scale|rotate)(?:3d|[xyz])?|skew[xy]?|perspective|(?:repeating-)?(?:linear|radial|conic)-gradient|cubic-bezier|steps|linear|blur|brightness|contrast|drop-shadow|grayscale|hue-rotate|invert|opacity|saturate|sepia|inset|circle|ellipse|polygon|path)\()[\w-]+\(/i;
const UNKNOWN_UNIT =
  /(?<![\w#-])[+-]?[\d.]+(?!(?:px|r?em|ch|ex|[sld]?v(?:w|h|min|max)|cm|mm|q|in|pt|pc|deg|g?rad|turn|m?s|fr)\b)[a-z]+/i;
const QUOTED = /"[^"]*"|'[^']*'/g;
/** 함수·단위·키워드가 기대는 문맥. 부모와 대상에서 각각 임시 요소로 옮긴다. */
const CONTEXT_PROPERTIES = [
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'font-stretch',
  'font-variation-settings',
  'font-size-adjust',
  'writing-mode',
  'text-orientation',
  'direction',
  'color',
  'color-scheme',
];
const COLOR_PROPERTY = /color$|^(?:fill|stroke)$/;
const LINE_PART = /^(border-.+|outline)-(width|style|color)$/;
const BOX_PROPERTY =
  /^(?:(?:min-|max-)?(?:width|height|inline-size|block-size)|margin-.+|inset.*|top|right|bottom|left)$/;
const CONTENT_SIZED = /auto|-content|stretch|-available/;
/** `%` 의 기준이 자기 크기·부모 높이·포함 블록이라 임시 요소로 계산할 수 없는 속성. */
const UNKNOWN_PERCENT =
  /^(?:(?:min-|max-)?(?:height|block-size)|top|right|bottom|left|inset.*|transform|translate)$/;
/** 키워드만 써도 자기 크기로 계산되는 속성. */
const SELF_SIZED = /^(?:transform|perspective)-origin$/;
/** `%` 가 포함 블록 너비로 정해지는 속성. */
const WIDTH_PERCENT = /^(?:width|inline-size|margin-.+|padding-.+)$/;
const GRID_TRACKS = /^grid-template-(?:columns|rows)$/;
const FLEXIBLE_TRACK = /%|\dfr|auto|content/;
/** 배치하면서 반올림될 수 있는 길이. */
const ROUNDED_PROPERTY = /^padding-/;
/** `%` 가 부모 너비나 글자 크기로 정해져 임시 요소로 계산할 수 있는 속성. */
const PERCENT_PROPERTY =
  /^(?:(?:min-|max-)?width|margin-.+|padding-.+|text-indent|font-size|line-height|opacity|border-.+-radius)$/;
const LAYOUT_PROPERTY = /^(?:width|height|inline-size|block-size|display)$/;
const WIDTH_BASE_PARENT =
  /^(?:block|flow-root|list-item|inline-block|table-cell|(?:inline-)?flex)$/;
const PLAIN_PARENT = /^(?:block|flow-root|list-item|inline-block|table-cell)$/;
const COLOR_FUNCTION = /(?:rgba?|hsla?|hwb|(?:ok)?l(?:ab|ch)|color(?:-mix)?)\([^()]*\)/g;
/** 정수로 줄여 쓰는 표기라 rgb 로 바꾸면 1단계 어긋날 수 있다. */
const ROUNDED_COLOR = /\b(?:hsla?|hwb)\(/i;
const EMPTY_SHADOW = /rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(?:, |$)/g;
const PX = /-?[\d.]+(?:e[+-]?\d+)?px/g;
const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'].map(
  (corner) => `border-${corner}-radius`,
);

const longhandsOf = (doc: Document, property: string, value: string): CSSStyleDeclaration => {
  const { style } = doc.createElement('div');
  style.setProperty(property, value);
  return style;
};

const comparableValue = ({ value, tokenValue }: ExpectedDeclaration): string | null =>
  !value.includes('var(')
    ? value
    : tokenValue !== undefined && /^(?:hsl\()?var\(.*\)$/.test(value.trim())
      ? tokenValue
      : null;

/**
 * 색을 1x1 canvas 에 칠해 rgba 로 바꾼다. 해석하지 못하면 null.
 * 투명한 색은 canvas 에서 값이 뭉개지므로 투명도를 떼고 칠한다.
 */
export const rgbaOf = (doc: Document, color: string): readonly number[] | null => {
  const [, name, comma, commaAlpha] =
    /^(rgb|hsl)a?\(((?:[^,]+,){2}[^,]+),\s*([\d.e-]+%?)\s*\)$/i.exec(color) ?? [];
  const [, slash, slashAlpha] = /^(.*?)\s*\/\s*([\d.e-]+%?)\s*\)$/.exec(color) ?? [];
  const opaque =
    comma !== undefined ? `${name}(${comma})` : slash !== undefined ? `${slash})` : color;
  const canvas = doc.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d');
  if (context === null) {
    return null;
  }
  // 모르는 색을 넣으면 fillStyle 이 바뀌지 않는다.
  const [first, second] = ['#000', '#fff'].map((fallback) => {
    context.fillStyle = fallback;
    context.fillStyle = opaque;
    return context.fillStyle;
  });
  if (first !== second) {
    return null;
  }
  context.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0, alpha = 0] = context.getImageData(0, 0, 1, 1).data;
  const given = commaAlpha ?? slashAlpha;
  if (given === undefined) {
    return [red, green, blue, alpha];
  }
  const ratio = Number.parseFloat(given) / (given.endsWith('%') ? 100 : 1);
  return [red, green, blue, Math.round(Math.min(ratio, 1) * 255)];
};

const sameColor = (
  doc: Document,
  left: string,
  right: string,
  roundedColor: boolean,
): boolean | null => {
  if (left === right) {
    return true;
  }
  if (!roundedColor && /^rgba?\(/.test(left) && /^rgba?\(/.test(right)) {
    return false;
  }
  const a = rgbaOf(doc, left);
  const b = rgbaOf(doc, right);
  if (a === null || b === null) {
    return null;
  }
  // 다른 색 공간을 옮길 때의 반올림 1단계는 이웃한 다른 색과 구분할 수 없다.
  const gap = Math.max(...a.map((value, index) => Math.abs(value - (b[index] ?? NaN))));
  return gap === 0 ? true : gap === 1 ? null : false;
};

/** px 숫자만 허용 오차로 비교하고 나머지 글자는 같아야 한다. */
const nearlyEqual = (left: string, right: string, tolerance: number): boolean => {
  const numbers = (text: string) => (text.match(PX) ?? []).map(Number.parseFloat);
  const others = numbers(right);
  return (
    left.replace(PX, '') === right.replace(PX, '') &&
    numbers(left).every((value, index) => Math.abs(value - (others[index] ?? NaN)) <= tolerance)
  );
};

/** 색을 뺀 나머지가 같을 때 색끼리 비교한다. 나머지가 다르면 false. */
const sameWithColors = (
  doc: Document,
  left: string,
  right: string,
  tolerance: number,
  roundedColor: boolean,
): boolean | null => {
  const strip = (text: string) => text.replace(COLOR_FUNCTION, 'color');
  if (!nearlyEqual(strip(left), strip(right), tolerance)) {
    return false;
  }
  const others = right.match(COLOR_FUNCTION) ?? [];
  const results = (left.match(COLOR_FUNCTION) ?? []).map((color, index) =>
    sameColor(doc, color, others[index] ?? '', roundedColor),
  );
  return results.includes(false) ? false : results.includes(null) ? null : true;
};

/**
 * 모서리마다 그려지는 [가로, 세로] 반경. 변보다 크면 브라우저가 모두 같은 비율로 줄인다.
 * px·% 로 환산할 수 없으면 null.
 */
const drawnRadii = (
  radii: readonly string[],
  width: number,
  height: number,
): readonly (readonly number[])[] | null => {
  if (!radii.every((radius) => /^(?:[\d.]+(?:e[+-]?\d+)?(?:px|%) ?){1,2}$/.test(radius))) {
    return null;
  }
  const corners = radii.map((radius) => {
    const [x = '', y = x] = radius.split(' ');
    return [x, y].map((text, axis) => {
      const base = axis === 0 ? width : height;
      return Number.parseFloat(text) * (text.endsWith('%') ? base / 100 : 1);
    });
  });
  const sum = (axis: number, ...pair: readonly number[]) =>
    pair.reduce((total, corner) => total + (corners[corner]?.[axis] ?? 0), 0);
  const ratio = Math.min(
    1,
    width / Math.max(sum(0, 0, 1), sum(0, 2, 3), 1e-9),
    height / Math.max(sum(1, 0, 3), sum(1, 1, 2), 1e-9),
  );
  return corners.map((corner) => corner.map((value) => value * ratio));
};

/**
 * 변환 전의 소수 테두리 상자 크기. offsetWidth 는 정수로 반올림되고 getBoundingClientRect 는 변환된 값이다.
 * 계산값이 없거나(inline) 스크롤 막대 등으로 어긋나면 null.
 */
const borderBoxSize = (
  style: CSSStyleDeclaration,
  name: 'width' | 'height',
  offset: number,
): number | null => {
  const sides = name === 'width' ? ['left', 'right'] : ['top', 'bottom'];
  const extras = style.getPropertyValue('box-sizing') === 'border-box' ? [] : sides;
  const size = [
    name,
    ...extras.flatMap((side) => [`padding-${side}`, `border-${side}-width`]),
  ].reduce((total, part) => total + Number.parseFloat(style.getPropertyValue(part) || '0'), 0);
  return Math.abs(size - offset) < 1 ? size : null;
};

/** Tailwind 가 붙이는 투명한 그림자는 화면에 보이지 않으므로 뺀다. */
const readValue = (style: CSSStyleDeclaration, name: string): string => {
  const value = style.getPropertyValue(name);
  return name === 'box-shadow' && value !== ''
    ? value.replace(EMPTY_SHADOW, '').replace(/, $/, '') || 'none'
    : value;
};

const contentWidthOf = (parent: Element, style: CSSStyleDeclaration): number =>
  parent.clientWidth -
  (Number.parseFloat(style.paddingLeft) || 0) -
  (Number.parseFloat(style.paddingRight) || 0);

/**
 * 페이지는 읽기만 하고, 요청값은 패널 Shadow root 안의 임시 요소로 계산한다.
 * overridden 은 뒤에 보낸 요청이 같은 요소에서 다시 바꾼 속성이다.
 */
export const compareDeclarations = (
  element: Element,
  expected: readonly ExpectedDeclaration[],
  probeRoot: ShadowRoot,
  overridden: readonly string[] = [],
): CompareResult => {
  const doc = element.ownerDocument;
  const view = doc.defaultView;
  if (view === null) {
    return NOT_COMPARABLE;
  }
  let unknown = false;
  const longhands = new Map<string, Longhand>();
  for (const declaration of expected) {
    const value = comparableValue(declaration);
    const style = value === null ? null : longhandsOf(doc, declaration.property, value);
    // 해석하지 못한 값도 어떤 속성인지는 알아야 뒤의 선언이 덮어쓸 수 있다.
    const names = Array.from(longhandsOf(doc, declaration.property, 'inherit'));
    unknown ||= names.length === 0;
    for (const name of names) {
      longhands.delete(name);
      longhands.set(name, { declaration, specified: style?.getPropertyValue(name) || null });
    }
  }
  for (const property of overridden) {
    for (const name of Array.from(longhandsOf(doc, property, 'inherit'))) {
      longhands.delete(name);
    }
  }
  if (longhands.size === 0) {
    return unknown ? NOT_COMPARABLE : { kind: 'excluded' };
  }

  const outer = doc.createElement('div');
  const inner = doc.createElement('div');
  const mismatched = new Map<ExpectedDeclaration, string[]>();
  try {
    const actual = view.getComputedStyle(element);
    const parent = element.parentElement;
    const parentStyle = parent === null ? null : view.getComputedStyle(parent);
    outer.style.cssText = 'all:initial;position:absolute;display:block';
    if (parent !== null && parentStyle !== null) {
      outer.style.width = `${contentWidthOf(parent, parentStyle)}px`;
      for (const name of CONTEXT_PROPERTIES) {
        outer.style.setProperty(name, parentStyle.getPropertyValue(name));
      }
    }
    // 선 모양이 없으면 두께가 0 으로 계산된다.
    inner.style.cssText = 'all:initial;display:block;border-style:solid;outline-style:solid';
    for (const name of CONTEXT_PROPERTIES) {
      inner.style.setProperty(name, actual.getPropertyValue(name));
    }
    for (const [name, { specified }] of longhands) {
      if (specified !== null) {
        inner.style.setProperty(name, specified);
      }
    }
    outer.append(inner);
    probeRoot.append(outer);
    const wanted = view.getComputedStyle(inner);
    const parentDisplay = parentStyle?.display ?? '';
    const outOfFlow = /^(?:absolute|fixed)$/.test(actual.position);
    const floated = !/^(?:none)?$/.test(actual.getPropertyValue('float'));
    const layoutInterferes = !PLAIN_PARENT.test(parentDisplay) || outOfFlow;
    const widthBaseKnown =
      WIDTH_BASE_PARENT.test(parentDisplay) &&
      !outOfFlow &&
      !/^(?:vertical|sideways)/.test(parentStyle?.writingMode ?? '');

    const sameRadius = (name: string): boolean | null => {
      const { offsetWidth, offsetHeight } = element as HTMLElement;
      const have = CORNERS.map((corner) => actual.getPropertyValue(corner) || '0px');
      const want = CORNERS.map((corner, index) =>
        longhands.has(corner) ? wanted.getPropertyValue(corner) : (have[index] ?? '0px'),
      );
      // 크기를 모르거나 여러 줄로 나뉜 요소는 실제로 그려진 반경을 알 수 없다.
      if (!(offsetWidth > 0 && offsetHeight > 0) || element.getClientRects().length !== 1) {
        return null;
      }
      const index = CORNERS.indexOf(name);
      const width = borderBoxSize(actual, 'width', offsetWidth);
      const height = borderBoxSize(actual, 'height', offsetHeight);
      const drawn = (radii: readonly string[]) =>
        drawnRadii(radii, width ?? offsetWidth, height ?? offsetHeight)?.[index];
      const drawnWant = drawn(want);
      const drawnHave = drawn(have);
      if (drawnWant === undefined || drawnHave === undefined) {
        return null;
      }
      const gap = Math.max(
        ...drawnWant.map((value, axis) => Math.abs(value - (drawnHave[axis] ?? NaN))),
      );
      // 반올림된 크기만 알면 1px 미만 차이는 반올림 오차와 구분할 수 없다.
      return gap <= 0.05 ? true : (width === null || height === null) && gap < 1 ? null : false;
    };

    /** null 은 확인 불가. */
    const judge = (name: string, { declaration, specified }: Longhand): boolean | null => {
      const want = readValue(wanted, name);
      const have = readValue(actual, name);
      if (specified === null || PARENT_KEYWORD.test(specified)) {
        return null;
      }
      const [, line, part] = LINE_PART.exec(name) ?? [];
      if (line !== undefined && longhands.has(`${line}-style`)) {
        const wantedStyle = wanted.getPropertyValue(`${line}-style`);
        if (wantedStyle === 'none' || wantedStyle === 'hidden') {
          // 선을 없애는 요청은 두께 0 으로 써도 화면이 같다.
          const noLine = Number.parseFloat(actual.getPropertyValue(`${line}-width`)) === 0;
          if (part !== 'style' || noLine) {
            return true;
          }
        }
      }
      const unquoted = specified.replace(QUOTED, '');
      const hasPercent = specified.replace(COLOR_FUNCTION, '').includes('%');
      if (
        want === '' ||
        have === '' ||
        (BOX_PROPERTY.test(name) && CONTENT_SIZED.test(specified)) ||
        SELF_SIZED.test(name) ||
        UNKNOWN_FUNCTION.test(unquoted) ||
        UNKNOWN_UNIT.test(unquoted) ||
        (GRID_TRACKS.test(name) && FLEXIBLE_TRACK.test(specified)) ||
        (hasPercent &&
          (UNKNOWN_PERCENT.test(name) || (WIDTH_PERCENT.test(name) && !widthBaseKnown)))
      ) {
        return null;
      }
      if (want === have) {
        return true;
      }
      const roundedColor = ROUNDED_COLOR.test(
        `${declaration.value} ${comparableValue(declaration) ?? ''}`,
      );
      if (COLOR_PROPERTY.test(name)) {
        return sameColor(doc, want, have, roundedColor);
      }
      const rounded = BOX_PROPERTY.test(name) || ROUNDED_PROPERTY.test(name);
      const tolerance = !rounded ? 0.05 : hasPercent ? 1 : 0.5;
      const same = sameWithColors(doc, want, have, tolerance, roundedColor);
      if (same !== false) {
        // 그라데이션은 색 표기에 따라 섞는 방식이 달라 그림자만 같다고 본다.
        const exact = nearlyEqual(want, have, tolerance) || name.endsWith('-shadow');
        return exact ? same : null;
      }
      if (CORNERS.includes(name)) {
        return sameRadius(name);
      }
      return (hasPercent && !PERCENT_PROPERTY.test(name)) ||
        name.startsWith('grid-template') ||
        (floated && name === 'display') ||
        (layoutInterferes && (hasPercent || LAYOUT_PROPERTY.test(name)))
        ? null
        : false;
    };

    for (const [name, longhand] of longhands) {
      const { declaration } = longhand;
      const same = judge(name, longhand);
      if (same === null) {
        unknown = true;
      } else if (!same) {
        const values = mismatched.get(declaration) ?? [];
        mismatched.set(declaration, [...values, actual.getPropertyValue(name)]);
      }
    }
    if (mismatched.size > 0) {
      return {
        kind: 'mismatch',
        diffs: Array.from(mismatched, ([{ property, value }, values]) => ({
          property,
          expected: value,
          actual: actual.getPropertyValue(property) || [...new Set(values)].join(' '),
        })),
      };
    }
    return unknown ? NOT_COMPARABLE : { kind: 'match' };
  } catch {
    return NOT_COMPARABLE;
  } finally {
    outer.remove();
  }
};
