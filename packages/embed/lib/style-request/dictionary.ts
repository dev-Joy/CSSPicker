// INT-20261218-123839 — 자연어 스타일 요청 로컬 규칙 파서 사전(D-03·D-08).
// 명시적 속성·값만 결정적으로 해석하기 위한 화이트리스트·키워드 모음(외부 의존성 0).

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
] as const;

export type InlinePreviewProperty = (typeof INLINE_PREVIEW_PROPERTIES)[number];

export const INLINE_PREVIEW_PROPERTY_SET: ReadonlySet<string> = new Set(
  INLINE_PREVIEW_PROPERTIES,
);

export type PropertyKeywordEntry = {
  readonly keyword: string;
  readonly property: InlinePreviewProperty;
};

const PROPERTY_KEYWORD_GROUPS: readonly (readonly [InlinePreviewProperty, readonly string[]])[] = [
  [
    'background-color',
    [
      'background color',
      '배경색상',
      '배경 색상',
      '배경색',
      '배경 색',
      '버튼색상',
      '버튼 색상',
      '버튼색',
      '버튼 색',
      '배경',
    ],
  ],
  ['border-color', ['border color', '테두리색상', '테두리 색상', '테두리색', '테두리 색', '보더색', '보더 색']],
  ['border-radius', ['border radius', '모서리둥글기', '모서리 둥글기', '모서리', '둥글기', '라운드', 'radius']],
  ['text-align', ['text align', '글자정렬', '글자 정렬', '글씨 정렬', '글씨정렬', '텍스트 정렬', '텍스트정렬']],
  [
    'font-size',
    [
      'font size',
      '글자크기',
      '글자 크기',
      '글씨 크기',
      '글씨크기',
      '폰트 크기',
      '폰트크기',
      '텍스트 크기',
      '텍스트크기',
    ],
  ],
  ['font-weight', ['font weight', '글자굵기', '글자 굵기', '글씨 굵기', '글씨굵기', '글자 두께', '폰트 굵기', '폰트굵기']],
  ['border-width', ['border width', '테두리 두께', '테두리두께', '테두리 굵기', '테두리 폭', '보더 두께', '보더 굵기']],
  ['border-style', ['border style', '테두리 스타일', '테두리스타일', '테두리 종류', '테두리 선', '보더 스타일']],
  ['box-shadow', ['box shadow', '박스 쉐도우', '박스 그림자', '박스쉐도우', '그림자', 'shadow']],
  ['padding', ['안쪽 여백', '안쪽여백', '내부 여백', '내부여백', '패딩']],
  ['margin', ['바깥 여백', '바깥여백', '외부 여백', '외부여백', '마진']],
  ['width', ['가로 길이', '가로길이', '너비', '가로', '폭']],
  ['height', ['세로 길이', '세로길이', '높이', '세로']],
  ['border', ['테두리', '보더']],
  ['opacity', ['투명도', '불투명도']],
  [
    'color',
    [
      '글자색상',
      '글자 색상',
      '글자색',
      '글자 색',
      '글씨색',
      '글씨 색',
      '글씨색상',
      '폰트 색',
      '폰트색',
      '텍스트 색',
      '텍스트색',
      'text color',
      'font color',
      'font-color',
      '글자',
    ],
  ],
  ['display', ['표시 방식', '표시방식', '디스플레이']],
];

/** 긴 키워드 우선 매칭. */
export const PROPERTY_KEYWORDS: readonly PropertyKeywordEntry[] = PROPERTY_KEYWORD_GROUPS.flatMap(
  ([property, keywords]) => [property, ...keywords].map((keyword) => ({ keyword, property })),
).sort((left, right) => right.keyword.length - left.keyword.length);

export const DISPLAY_IMPLICIT_KEYWORDS: Readonly<Record<string, string>> = {
  숨김: 'none',
  숨기기: 'none',
  숨겨: 'none',
  숨김처리: 'none',
  표시: 'block',
  표시하기: 'block',
  보이기: 'block',
  보이게: 'block',
  나타내기: 'block',
};

export const OUT_OF_SCOPE_KEYWORDS: readonly string[] = 'background-image|background image|배경 이미지|배경이미지|그라데이션|position|top|left|right|bottom|transform|translate|rotate|scale|z-index|justify-content|justify content|align-items|align items|gap|row-gap|column-gap|flex|flex-direction|flex-wrap|transition|animation|cursor|overflow|pointer-events|filter|backdrop-filter|line-height|letter-spacing|text-decoration|font-family|font-style|visibility|float|clear|vertical-align|object-fit|aspect-ratio|min-width|max-width|min-height|max-height|padding-top|padding-right|padding-bottom|padding-left|margin-top|margin-right|margin-bottom|margin-left|border-top|border-right|border-bottom|border-left|border-top-width|border-left-width|border-top-color|border-left-color|border-top-style|border-left-style|위치|좌표|회전|기울기|기울이기|간격|가로 정렬|세로 정렬|요소 정렬|레이아웃|전환|애니메이션|커서|마우스|호버|포커스|클릭|줄간격|줄 간격|글꼴|폰트 종류|밑줄|취소선|hover|focus|active'.split('|');

export const STATE_MODIFIER_KEYWORDS = [
  '호버',
  'hover',
  '마우스 오버',
  '마우스오버',
  '마우스',
  '포커스',
  'focus',
  'active',
  '클릭',
  '눌렀을 때',
  '눌렀을때',
  '누르면',
  'mouseover',
  'mouse over',
  'on-hover',
  'onhover',
  'pressed',
  'visited',
  'disabled',
  'checked',
  '누를 때',
  '누를때',
  '터치',
  '탭하면',
  '오버 시',
  '비활성',
  '선택되면',
  '선택 시',
  '활성화',
  '커서',
] as const;

export const KOREAN_COLOR_KEYWORDS: Readonly<Record<string, string>> = {
  토마토: 'tomato',
  빨강: 'red',
  빨간: 'red',
  빨간색: 'red',
  빨갛게: 'red',
  빨갛다: 'red',
  빨개: 'red',
  레드: 'red',
  주황: 'orange',
  주황색: 'orange',
  오렌지: 'orange',
  노랑: 'yellow',
  노란: 'yellow',
  노란색: 'yellow',
  노랗게: 'yellow',
  노랗다: 'yellow',
  옐로우: 'yellow',
  초록: 'green',
  초록색: 'green',
  녹색: 'green',
  녹: 'green',
  그린: 'green',
  파랑: 'blue',
  파란: 'blue',
  파란색: 'blue',
  파랗게: 'blue',
  파랗다: 'blue',
  파래: 'blue',
  블루: 'blue',
  보라: 'purple',
  보라색: 'purple',
  퍼플: 'purple',
  분홍: 'pink',
  분홍색: 'pink',
  핑크: 'pink',
  검정: 'black',
  검은: 'black',
  검은색: 'black',
  검정색: 'black',
  까망: 'black',
  까만: 'black',
  까만색: 'black',
  까맣게: 'black',
  까맣다: 'black',
  검게: 'black',
  검다: 'black',
  블랙: 'black',
  하양: 'white',
  흰: 'white',
  흰색: 'white',
  하얗게: 'white',
  하얗다: 'white',
  하얀: 'white',
  하얀색: 'white',
  화이트: 'white',
  회: 'gray',
  회색: 'gray',
  그레이: 'gray',
  갈: 'brown',
  갈색: 'brown',
  브라운: 'brown',
  하늘: 'skyblue',
  하늘색: 'skyblue',
  스카이블루: 'skyblue',
  남색: 'navy',
  네이비: 'navy',
  청록: 'teal',
  청록색: 'teal',
  틸: 'teal',
  연두: 'limegreen',
  연두색: 'limegreen',
  라임: 'lime',
  자주: 'magenta',
  자주색: 'magenta',
  마젠타: 'magenta',
  베이지: 'beige',
  라벤더: 'lavender',
  연보라: 'lavender',
  민트: 'mintcream',
  코랄: 'coral',
  살몬: 'salmon',
  카키: 'khaki',
  밤색: 'maroon',
  와인: 'maroon',
  금: 'gold',
  금색: 'gold',
  은: 'silver',
  은색: 'silver',
  투명: 'transparent',
};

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

export const BORDER_STYLE_KEYWORDS: Readonly<Record<string, string>> = keywordMap(
  'solid|dashed|dotted|double|groove|ridge|inset|outset|none|hidden|실선=solid|점선=dotted|파선=dashed|대시=dashed|이중선=double|없음=none',
);

export const BORDER_WIDTH_KEYWORDS: Readonly<Record<string, string>> = keywordMap(
  'thin|medium|thick|얇은=thin|얇게=thin|보통=medium|두꺼운=thick|두껍게=thick',
);

export const BORDER_RADIUS_KEYWORDS: Readonly<Record<string, string>> = keywordMap(
  '각지게=0px|각진=0px|각진게=0px|직각=0px',
);

export const FONT_WEIGHT_KEYWORDS: Readonly<Record<string, string>> = keywordMap(
  'normal|bold|bolder|lighter|굵게=bold|굵은=bold|굵다=bold|볼드=bold|보통=normal|기본=normal|가볍게=lighter|얇게=lighter',
);

export const TEXT_ALIGN_KEYWORDS: Readonly<Record<string, string>> = keywordMap(
  'left|center|right|justify|start|end|왼쪽=left|좌측=left|가운데=center|중앙=center|가운데정렬=center|중앙정렬=center|오른쪽=right|우측=right|양쪽=justify|균등=justify|시작=start|끝=end',
);

export const DISPLAY_KEYWORDS: Readonly<Record<string, string>> = keywordMap(
  'none|block|inline|inline-block|flex|grid|inline-flex|inline-grid|contents|table|숨김=none|숨기기=none|숨겨=none|숨김처리=none|표시=block|표시하기=block|보이기=block|보이게=block|나타내기=block|블록=block|인라인=inline|플렉스=flex|그리드=grid',
);

export const FONT_SIZE_KEYWORDS: Readonly<Record<string, string>> = keywordMap(
  'xx-small|x-small|small|medium|large|x-large|xx-large|smaller|larger|보통=medium|기본=medium|작은=small|큰=large',
);

export const AMBIGUOUS_EXPRESSIONS: readonly string[] = '가운데 정렬|중앙 정렬|더 크게|더 작게|더 넓게|더 좁게|더 길게|더 짧게|더 굵게|더 얇게|더 진하게|더 연하게|더 밝게|더 어둡게|더 진한|더 연한|더 밝은|더 어두운|조금 더|조금|약간|예쁘게|예쁘다|예쁜|적당히|밝게|어둡게|진하게|연하게|둥글게|크게|작게|넓게|좁게|밝은|어두운|진한|연한'.split('|');

const BASE_LENGTH_UNITS: readonly string[] = ['px', '%', 'em', 'rem', 'vw', 'vh', 'ch'];
const WIDE_LENGTH_UNITS: readonly string[] = ['px', '%', 'em', 'rem', 'vw', 'vh', 'vmin', 'vmax', 'ch'];
const BORDER_LENGTH_UNITS: readonly string[] = ['px', 'em', 'rem'];

export const LENGTH_UNITS_BY_PROPERTY: Readonly<Record<string, readonly string[]>> = {
  width: WIDE_LENGTH_UNITS,
  height: WIDE_LENGTH_UNITS,
  padding: BASE_LENGTH_UNITS,
  margin: BASE_LENGTH_UNITS,
  'border-radius': BASE_LENGTH_UNITS,
  'font-size': BASE_LENGTH_UNITS,
  'border-width': BORDER_LENGTH_UNITS,
  'box-shadow': BORDER_LENGTH_UNITS,
};
