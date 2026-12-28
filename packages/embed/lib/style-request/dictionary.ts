// INT-20261218-123839 — 자연어 스타일 요청 로컬 규칙 파서 사전(D-03·D-08).
// 명시적 속성·값만 결정적으로 해석하기 위한 화이트리스트·키워드 모음(외부 의존성 0).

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

/** 표에 있는 속성은 정해진 값만 쓴다. 파서와 적용 단계가 함께 쓴다. */
export const isAllowedLocalValue = (property: string, value: string): boolean => {
  if (property === 'background-image') {
    return (GRADIENT_VALUE.exec(value)?.slice(1) ?? ['']).every(
      (color) => /[#(]/.test(color) || CSS_NAMED_COLORS.has(color),
    );
  }
  return LOCAL_VALUES[property]?.test(value) ?? true;
};

export type PropertyKeywordEntry = {
  readonly keyword: string;
  readonly property: InlinePreviewProperty;
};

const groupMap = (source: string): Readonly<Record<string, string>> => {
  const map: Record<string, string> = {};
  for (const entry of source.split('|')) {
    const [value, keys] = entry.split(':');
    if (value !== undefined && keys !== undefined) {
      for (const key of keys.split(',')) {
        map[key] = value;
      }
    }
  }
  return map;
};

const PROPERTY_KEYWORD_SOURCE =
  'background-color:background color,배경색상,배경 색상,배경색,배경 색,버튼색상,버튼 색상,버튼색,버튼 색,배경,버튼,박스,카드,영역|border-color:border color,테두리색상,테두리 색상,테두리색,테두리 색,보더색,보더 색|border-radius:border radius,모서리둥글기,모서리 둥글기,모서리,둥글기,라운드,radius|text-align:text align,글자정렬,글자 정렬,글씨 정렬,글씨정렬,텍스트 정렬,텍스트정렬|font-size:font size,글자크기,글자 크기,글씨 크기,글씨크기,폰트 크기,폰트크기,텍스트 크기,텍스트크기|font-weight:font weight,글자굵기,글자 굵기,글씨 굵기,글씨굵기,글자 두께,폰트 굵기,폰트굵기|border-width:border width,테두리 두께,테두리두께,테두리 굵기,테두리 폭,보더 두께,보더 굵기|border-style:border style,테두리 스타일,테두리스타일,테두리 종류,테두리 선,보더 스타일|box-shadow:box shadow,박스 쉐도우,박스 그림자,박스쉐도우,그림자,shadow|padding:안쪽 여백,안쪽여백,내부 여백,내부여백,패딩|margin:바깥 여백,바깥여백,외부 여백,외부여백,마진|width:가로 길이,가로길이,너비,가로,폭|height:세로 길이,세로길이,높이,세로|border:테두리,보더|opacity:투명도,불투명도|color:글자색상,글자 색상,글자색,글자 색,글씨색,글씨 색,글씨색상,폰트 색,폰트색,텍스트 색,텍스트색,text color,font color,font-color,글자,글씨,텍스트,폰트|display:표시 방식,표시방식,디스플레이|line-height:줄간격,줄 간격,줄높이,줄 높이|letter-spacing:자간,글자간격,글자 간격,글씨간격,글씨 간격|max-width:최대 너비,최대너비,최대 폭|padding-top|padding-right|padding-bottom|padding-left|margin-top|margin-right|margin-bottom|margin-left';

export const TEXT_MULTIVALUE_KEYWORDS: ReadonlySet<string> = new Set([
  '글자',
  '글씨',
  '텍스트',
  '폰트',
]);

/** 긴 키워드 우선 매칭. */
export const PROPERTY_KEYWORDS: readonly PropertyKeywordEntry[] = PROPERTY_KEYWORD_SOURCE.split(
  '|',
)
  .flatMap((entry) => {
    const [property, keywords] = entry.split(':') as [InlinePreviewProperty, string?];
    return [property, ...(keywords?.split(',') ?? [])].map((keyword) => ({ keyword, property }));
  })
  .sort((left, right) => right.keyword.length - left.keyword.length);

export const DISPLAY_IMPLICIT_KEYWORDS: Readonly<Record<string, string>> = groupMap(
  'none:숨김,숨기기,숨겨,숨김처리|block:표시,표시하기,보이기,보이게,나타내기',
);

export const OUT_OF_SCOPE_KEYWORDS: readonly string[] = 'background-image|background image|배경 이미지|배경이미지|그라데이션|position|top|left|right|bottom|transform|translate|rotate|scale|z-index|justify-content|justify content|align-items|align items|gap|row-gap|column-gap|flex|flex-direction|flex-wrap|transition|animation|cursor|overflow|pointer-events|filter|backdrop-filter|text-decoration|font-family|font-style|visibility|float|clear|vertical-align|object-fit|aspect-ratio|min-width|min-height|max-height|border-top|border-right|border-bottom|border-left|border-top-width|border-left-width|border-top-color|border-left-color|border-top-style|border-left-style|위치|좌표|회전|기울기|기울이기|간격|가로 정렬|세로 정렬|요소 정렬|레이아웃|전환|애니메이션|커서|마우스|호버|포커스|클릭|글꼴|폰트 종류|밑줄|underline|말줄임|스크롤|취소선|hover|focus|active'.split('|');

export const STATE_MODIFIER_KEYWORDS: readonly string[] =
  '호버|hover|마우스 오버|마우스오버|마우스|포커스|focus|active|클릭|눌렀을 때|눌렀을때|누르면|mouseover|mouse over|on-hover|onhover|pressed|visited|disabled|checked|누를 때|누를때|터치|탭하면|오버 시|비활성|선택되면|선택 시|활성화|커서'.split(
    '|',
  );

export const KOREAN_COLOR_KEYWORDS: Readonly<Record<string, string>> = groupMap(
  'tomato:토마토|red:빨강,빨간,빨갛,빨개,레드|orange:주황,오렌지|yellow:노랑,노란,노랗,노래,옐로우|green:초록,녹,그린|blue:파랑,파란,파랗,파래,블루|purple:보라,퍼플|pink:분홍,핑크|black:검정,검은,검,까망,까만,까맣,까매,블랙|white:하양,하얀,하얗,하얘,흰,화이트|gray:회,그레이|brown:갈,브라운|skyblue:하늘,스카이블루|navy:남색,네이비|teal:청록,틸|limegreen:연두|lime:라임|magenta:자주,마젠타|beige:베이지|lavender:라벤더,연보라|mintcream:민트|coral:코랄|salmon:살몬|khaki:카키|maroon:밤색,와인|gold:금|silver:은|transparent:투명',
);

export const CSS_NAMED_COLORS: ReadonlySet<string> = new Set(
  'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen transparent currentcolor'.split(' '),
);

const keywordMap = (source: string): Readonly<Record<string, string>> => {
  const map: Record<string, string> = {};
  for (const entry of source.split('|')) {
    const [keyword, mapped] = entry.split('=');
    if (keyword !== undefined) {
      map[keyword] = mapped ?? keyword;
    }
  }
  return map;
};

export const BORDER_STYLE_KEYWORDS: Readonly<Record<string, string>> = {
  ...keywordMap('solid|dashed|dotted|double|groove|ridge|inset|outset|none|hidden'),
  ...groupMap('solid:실선|dotted:점선|dashed:파선,대시|double:이중선|none:없음'),
};

export const BORDER_WIDTH_KEYWORDS: Readonly<Record<string, string>> = {
  ...keywordMap('thin|medium|thick'),
  ...groupMap('thin:얇은,얇게|medium:보통|thick:두꺼운,두껍게'),
};

export const BORDER_RADIUS_KEYWORDS: Readonly<Record<string, string>> = groupMap(
  '0px:각지,각진,직각|9999px:완전둥글,완전히둥글,완전둥근,완전히둥근,알약,알약형|8px:둥글,둥근',
);

export const QUALITATIVE_FONT_WEIGHT_KEYWORDS: Readonly<Record<string, string>> = groupMap(
  'bold:굵,굵은,볼드',
);

export const FONT_WEIGHT_KEYWORDS: Readonly<Record<string, string>> = {
  ...keywordMap('normal|bold|bolder|lighter'),
  ...QUALITATIVE_FONT_WEIGHT_KEYWORDS,
  ...groupMap('normal:보통,기본|lighter:가볍,얇'),
};

export const TEXT_ALIGN_KEYWORDS: Readonly<Record<string, string>> = {
  ...keywordMap('left|center|right|justify|start|end'),
  ...groupMap('left:왼쪽,좌측|center:가운데,중앙,가운데정렬,중앙정렬|right:오른쪽,우측|justify:양쪽,균등|start:시작|end:끝'),
};

export const DISPLAY_KEYWORDS: Readonly<Record<string, string>> = {
  ...keywordMap('none|block|inline|inline-block|flex|grid|inline-flex|inline-grid|contents|table'),
  ...DISPLAY_IMPLICIT_KEYWORDS,
  ...groupMap('block:블록|inline:인라인|flex:플렉스|grid:그리드'),
};

export const QUALITATIVE_FONT_SIZE_KEYWORDS: Readonly<Record<string, string>> = groupMap(
  '1.25em:크,큰|0.875em:작,작은',
);

export const FONT_SIZE_KEYWORDS: Readonly<Record<string, string>> = {
  ...keywordMap('xx-small|x-small|small|medium|large|x-large|xx-large|smaller|larger'),
  ...groupMap('medium:보통,기본'),
  ...QUALITATIVE_FONT_SIZE_KEYWORDS,
};

export const QUALITATIVE_PRESET_BOUNDARY_KEYWORDS: readonly string[] = [
  ...Object.keys(BORDER_RADIUS_KEYWORDS),
  ...'완전 둥글|완전히 둥글|완전 둥근|완전히 둥근|크게|크고|크며|큰데|크는데|큰|작게|작고|작며|작은|굵게|굵고|굵며|굵은|굵다|볼드'.split(
    '|',
  ),
];

export const AMBIGUOUS_EXPRESSIONS: readonly string[] = '가운데 정렬|중앙 정렬|더 크게|더 작게|더 넓게|더 좁게|더 길게|더 짧게|더 굵게|더 얇게|더 진하게|더 연하게|더 밝게|더 어둡게|더 진한|더 연한|더 밝은|더 어두운|조금 더|조금|약간|예쁘게|예쁘다|예쁜|적당히|밝게|어둡게|진하게|연하게|넓게|좁게|밝은|어두운|진한|연한'.split('|');

const BASE_LENGTH_UNITS: readonly string[] = ['px', '%', 'em', 'rem', 'vw', 'vh', 'ch'];
const WIDE_LENGTH_UNITS: readonly string[] = ['px', '%', 'em', 'rem', 'vw', 'vh', 'vmin', 'vmax', 'ch'];
const BORDER_LENGTH_UNITS: readonly string[] = ['px', 'em', 'rem'];

export const LENGTH_UNITS_BY_PROPERTY: Readonly<Record<string, readonly string[]>> = {
  width: WIDE_LENGTH_UNITS,
  height: WIDE_LENGTH_UNITS,
  padding: BASE_LENGTH_UNITS,
  margin: BASE_LENGTH_UNITS,
  'border-radius': BASE_LENGTH_UNITS,
  'font-size': [...BASE_LENGTH_UNITS, 'pt'],
  'border-width': BORDER_LENGTH_UNITS,
  'box-shadow': BORDER_LENGTH_UNITS,
  'max-width': WIDE_LENGTH_UNITS,
  'line-height': ['px', 'em', 'rem', '%'],
  'letter-spacing': BORDER_LENGTH_UNITS,
};
