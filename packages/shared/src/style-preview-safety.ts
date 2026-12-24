import { MAX_STYLE_PREVIEW_VALUE_LENGTH } from './constants.js';
import { validateSafePreviewDeclaration } from './css-safety.js';

// INT-20261224-123630 FR-3·FR-4(CORE §6.1.16) — LLM이 만든 선언의 속성 allowlist와 검증기.
export const STYLE_PREVIEW_PROPERTIES: readonly string[] = [
  // 로컬 파서 17종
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
const REPEAT_COUNT_RE = /repeat\s*\(([^,)]*)/g;
const ALLOWED_REPEAT_COUNT_RE = /^(?:[1-9]|1\d|2[0-4]|auto-fit|auto-fill)$/;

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
  for (const match of lower.matchAll(FUNCTION_NAME_RE)) {
    if (!ALLOWED_FUNCTION_RE.test(match[1] ?? '')) {
      return REJECTED;
    }
  }
  for (const match of lower.matchAll(REPEAT_COUNT_RE)) {
    if (!ALLOWED_REPEAT_COUNT_RE.test((match[1] ?? '').trim())) {
      return REJECTED;
    }
  }

  return validateSafePreviewDeclaration(name, trimmed).ok
    ? { ok: true, property: name, value: trimmed }
    : REJECTED;
};
