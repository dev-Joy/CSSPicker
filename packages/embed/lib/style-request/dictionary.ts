// INT-20261229-215442 — 인라인 미리보기 허용 속성·로컬 안전 값 최소 유틸.

/** AI 에는 허용하지 않고 로컬 해석만 정해진 값으로 쓰는 속성(INT-20261225-011032 §6.1). */
export const LOCAL_ONLY_PREVIEW_PROPERTIES = [
  'overflow',
  'text-overflow',
  'text-decoration',
  'object-fit',
  'background-image',
] as const;

/** 선택 요소의 배치와 줄바꿈(INT-20261225-011033 §6.3). */
const LAYOUT_ITEM_PROPERTIES = [
  'flex-wrap',
  'flex',
  'align-self',
  'justify-self',
  'grid-column',
] as const;

export const INLINE_PREVIEW_PROPERTIES = [
  'background-color',
  'color',
  'border-color',
  'border-radius',
  'padding',
  'margin',
  'width',
  'height',
  'border',
  'border-width',
  'border-style',
  'font-size',
  'font-weight',
  'text-align',
  'box-shadow',
  'opacity',
  'display',
  'flex-direction',
  'gap',
  'row-gap',
  'column-gap',
  'justify-content',
  'align-items',
  'justify-items',
  'grid-template-columns',
  'line-height',
  'letter-spacing',
  'max-width',
  'white-space',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  ...LAYOUT_ITEM_PROPERTIES,
  ...LOCAL_ONLY_PREVIEW_PROPERTIES,
] as const;

export type InlinePreviewProperty = (typeof INLINE_PREVIEW_PROPERTIES)[number];

export const INLINE_PREVIEW_PROPERTY_SET: ReadonlySet<string> = new Set(
  INLINE_PREVIEW_PROPERTIES,
);

const SELF_ALIGNMENT =
  /^(?:auto|normal|stretch|baseline|(?:(?:un)?safe )?(?:center|(?:flex-|self-)?(?:start|end)))$/;
const GRID_LINE = String.raw`(?:auto|(?:span )?[1-9]\d{0,2}|-[1-9]\d{0,2})`;

/** 공유 문법이 없는 속성은 모르는 값이 성공으로 보이지 않게 여기서 거른다. */
const LOCAL_VALUES: Readonly<Record<string, RegExp>> = {
  'flex-wrap': /^(?:nowrap|wrap|wrap-reverse)$/,
  flex: /^(?:none|auto|initial|\d*\.?\d+(?: \d*\.?\d+)?(?: (?:auto|content|0|\d*\.?\d+(?:px|r?em|ch|%)))?)$/,
  'align-self': SELF_ALIGNMENT,
  'justify-self': SELF_ALIGNMENT,
  'grid-column': new RegExp(`^${GRID_LINE}(?: / ${GRID_LINE})?$`),
  overflow: /^(?:hidden|auto)$/,
  'text-overflow': /^ellipsis$/,
  'text-decoration': /^(?:underline|none)$/,
  'object-fit': /^(?:cover|contain)$/,
};

const GRADIENT_COLOR = String.raw`(#[\da-f]{3}(?:[\da-f]{3})?|[a-z]+|(?:rgb|hsl)a?\((?:[-+\d.%,\s/]|deg|g?rad|turn)*\))`;
const GRADIENT_VALUE = new RegExp(
  String.raw`^linear-gradient\(to (?:bottom|right|bottom right), ${GRADIENT_COLOR}, ${GRADIENT_COLOR}\)$`,
);

const CSS_NAMED_COLORS: ReadonlySet<string> = new Set(
  'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen transparent currentcolor'.split(
    ' ',
  ),
);

/** 표에 있는 속성은 정해진 값만 쓴다. 파서와 적용 단계가 함께 쓴다. */
export const isAllowedLocalValue = (property: string, value: string): boolean => {
  if (property === 'background-image') {
    return (GRADIENT_VALUE.exec(value)?.slice(1) ?? ['']).every(
      (color) => /[#(]/.test(color) || CSS_NAMED_COLORS.has(color),
    );
  }
  return LOCAL_VALUES[property]?.test(value) ?? true;
};
