import { MAX_STYLE_PREVIEW_VALUE_LENGTH } from './constants.js';
import { validateSafePreviewDeclaration } from './css-safety.js';

// INT-20261224-123630 FR-3·FR-4(CORE §6.1.16) — LLM이 만든 선언의 속성 allowlist와 검증기.
export const STYLE_PREVIEW_PROPERTIES: readonly string[] = [
  // 기본 19종
  'background',
  'background-color',
  'background-image',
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
  // 그리드
  'grid-template-columns',
  'grid-template-rows',
  'grid-auto-flow',
  'grid-auto-columns',
  'grid-auto-rows',
  'grid-column',
  'grid-row',
  // 플렉스·정렬
  'flex',
  'flex-direction',
  'flex-wrap',
  'flex-grow',
  'flex-shrink',
  'flex-basis',
  'order',
  'justify-content',
  'justify-items',
  'justify-self',
  'align-content',
  'align-items',
  'align-self',
  'place-content',
  'place-items',
  'place-self',
  'gap',
  'row-gap',
  'column-gap',
  // 크기·간격
  'min-width',
  'max-width',
  'min-height',
  'max-height',
  'box-sizing',
  'aspect-ratio',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  // 글자
  'line-height',
  'letter-spacing',
  'white-space',
];

export type StylePreviewDeclarationResult =
  | { readonly ok: true; readonly property: string; readonly value: string }
  | { readonly ok: false };

const FORBIDDEN_VALUE_RE = /[;{}<>"'\\!\p{Cc}]|\/\*/u;
// `(` 앞의 이름을 공백을 건너뛰어 잡는다. 이름이 없거나 `-`뿐이면 calc() 안의 묶음 괄호다.
const FUNCTION_NAME_RE = /([^\s(),+*/]*)\s*\(/g;
const ALLOWED_FUNCTION_RE = /^(?:-?|calc|min|max|clamp|repeat|minmax|fit-content|rgba?|hsla?)$/;
const GRADIENT_FUNCTION_RE = /^(?:repeating-)?(?:linear|radial|conic)-gradient$/;
const GRADIENT_PROPERTIES: ReadonlySet<string> = new Set(['background', 'background-image']);
const REPEAT_COUNT_RE = /repeat\s*\(([^,)]*)/g;
const ALLOWED_REPEAT_COUNT_RE = /^(?:[1-9]|1\d|2[0-4]|auto-fit|auto-fill)$/;

// INT-20261225-011031 — 배치 속성은 CSS 가 아는 값만 통과시킨다. 모르는 값은 적용되지 않는데 성공으로 보인다.
const NUMBER = String.raw`\+?\d*\.?\d+(?:e[+-]?\d+)?`;
const LENGTH = `(?:${NUMBER}(?:px|r?em|r?ex|r?ch|r?cap|r?ic|r?lh|[sld]?v(?:w|h|i|b|min|max)|cq(?:w|h|i|b|min|max)|cm|mm|q|in|pt|pc|%)|0+(?:\\.0+)?)`;
const SIDE = '(?:center|start|end|flex-start|flex-end';
const BREADTH = `auto|min-content|max-content|${LENGTH}`;
const TRACK = `(?:${BREADTH}|${NUMBER}fr|minmax\\((?:${BREADTH}),(?:${BREADTH}|${NUMBER}fr)\\)|fit-content\\(${LENGTH}\\))`;
const TRACKS = `(?:${TRACK}|repeat\\((?:\\d+|auto-fit|auto-fill),${TRACK}(?: ${TRACK})*\\))`;
const GAP = `(?:normal|${LENGTH})`;
const LAYOUT_GRAMMARS: Readonly<Record<string, string>> = {
  'flex-direction': '(?:row|column)(?:-reverse)?',
  gap: `${GAP}(?: ${GAP})?`,
  'row-gap': GAP,
  'column-gap': GAP,
  'justify-content': `normal|stretch|space-(?:between|around|evenly)|(?:(?:un)?safe )?${SIDE}|left|right)`,
  'align-items': `normal|stretch|(?:(?:first|last) )?baseline|(?:(?:un)?safe )?${SIDE}|self-start|self-end)`,
  'justify-items': `normal|stretch|legacy(?: (?:left|right|center))?|(?:(?:first|last) )?baseline|(?:(?:un)?safe )?${SIDE}|self-start|self-end|left|right)`,
  'grid-template-columns': `none|subgrid|${TRACKS}(?: ${TRACKS})*`,
};
const LAYOUT_VALUE_RES = new Map(
  Object.entries(LAYOUT_GRAMMARS).map(([property, grammar]) => [
    property,
    new RegExp(`^(?:inherit|initial|unset|revert|revert-layer|${grammar})$`),
  ]),
);
// 안에 괄호가 없는 계산식. `minmax(` 는 계산식이 아니다.
const MATH_RE = /(?<![\w-])(?:calc|min|max|clamp)?\(([^()]*)\)/g;
const MATH_NUMBER_RE = new RegExp(`^-?${NUMBER}$`);
const MATH_LENGTH_RE = new RegExp(`^-?${LENGTH}$`);

/** 계산식은 길이 하나로 줄여 본다. 모르는 단위나 말이 있으면 줄이지 않아 문법에 걸린다. */
const reduceMath = (value: string): string => {
  let text = value;
  for (;;) {
    const next = text.replace(MATH_RE, (match, body: string, offset: number) => {
      const before = text.slice(0, offset);
      if (match.startsWith('(') && before.split('(').length <= before.split(')').length) {
        return match;
      }
      const terms = body.trim().split(/\s*[,*/]\s*|\s+[+-]\s+/);
      if (terms.every((term) => MATH_NUMBER_RE.test(term))) {
        return '1';
      }
      return terms.every((term) => MATH_NUMBER_RE.test(term) || MATH_LENGTH_RE.test(term))
        ? '1px'
        : match;
    });
    if (next === text) {
      return text;
    }
    text = next;
  }
};

const isKnownLayoutValue = (property: string, value: string): boolean => {
  const grammar = LAYOUT_VALUE_RES.get(property);
  if (grammar === undefined) {
    return true;
  }
  const text = property === 'grid-template-columns' ? value.replace(/\[[^\][]*\]/g, ' ') : value;
  return grammar.test(
    reduceMath(text)
      .replace(/\s+/g, ' ')
      .replace(/ ?([(,]) ?/g, '$1')
      .replace(/ \)/g, ')')
      .trim(),
  );
};

type CssSupports = { readonly CSS?: { supports?: (property: string, value: string) => boolean } };

/** 브라우저에서는 브라우저 판정까지 따른다. 데몬(Node)에는 없으므로 위 문법만 쓴다. */
const isSupported = (property: string, value: string): boolean =>
  (globalThis as CssSupports).CSS?.supports?.(property, value) !== false;

const REJECTED: StylePreviewDeclarationResult = { ok: false };

/** LLM 선언 1건을 검증한다. 통과 시 반환된 정규화 값(소문자 속성명·trim 값)을 사용해야 한다. */
export const validateStylePreviewDeclaration = (
  property: string,
  value: string,
): StylePreviewDeclarationResult => {
  const name = property.trim().toLowerCase();
  const trimmed = value.trim();
  if (
    !STYLE_PREVIEW_PROPERTIES.includes(name) ||
    trimmed.length === 0 ||
    trimmed.length > MAX_STYLE_PREVIEW_VALUE_LENGTH ||
    FORBIDDEN_VALUE_RE.test(value)
  ) {
    return REJECTED;
  }

  const lower = trimmed.toLowerCase();
  const allowsGradient = GRADIENT_PROPERTIES.has(name);
  for (const match of lower.matchAll(FUNCTION_NAME_RE)) {
    const fn = match[1] ?? '';
    if (!ALLOWED_FUNCTION_RE.test(fn) && !(allowsGradient && GRADIENT_FUNCTION_RE.test(fn))) {
      return REJECTED;
    }
  }
  for (const match of lower.matchAll(REPEAT_COUNT_RE)) {
    if (!ALLOWED_REPEAT_COUNT_RE.test((match[1] ?? '').trim())) {
      return REJECTED;
    }
  }

  return isKnownLayoutValue(name, lower) &&
    isSupported(name, trimmed) &&
    validateSafePreviewDeclaration(name, trimmed).ok
    ? { ok: true, property: name, value: trimmed }
    : REJECTED;
};
