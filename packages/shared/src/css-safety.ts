// INT-20261215-143721 §6.3 — 에이전트 라이브 프리뷰 CSS 안전성 검증기(외부 의존성 0).
// 원문 스캔으로 규칙/태그 탈출·미종결 주석·미종결 문자열을 차단하고,
// 주석 치환 + CSS 이스케이프 디코드 정규화 후 외부 리소스/레거시 실행 구문을 차단한다.

export const CSS_SAFETY_VIOLATIONS = [
  'brace',
  'angle-bracket',
  'unterminated-comment',
  'unterminated-string',
  'external-url',
  'at-import',
  'image-set',
  'legacy-exec',
  'invalid-property',
] as const;

export type CssSafetyViolation = (typeof CSS_SAFETY_VIOLATIONS)[number];

export type CssSafetyResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: CssSafetyViolation };

const CSS_PROPERTY_NAME_RE = /^(?:--[A-Za-z0-9_-]+|-?[a-zA-Z][a-zA-Z0-9-]*)$/;
const CSS_COMMENT_RE = /\/\*[\s\S]*?\*\//g;
const CSS_ESCAPE_RE = /\\(?:([0-9a-fA-F]{1,6})(?:\r\n|[ \t\r\n\f])?|([\s\S]))/g;

const EXTERNAL_URL_RE = /\burl\s*\(/;
const AT_IMPORT_RE = /@import\b/;
const IMAGE_SET_RE = /(?:-webkit-)?image-set\s*\(/;
const LEGACY_EXEC_RE = /\bexpression\s*\(|-moz-binding\b|\bbehavior\s*:/;

const fail = (reason: CssSafetyViolation): CssSafetyResult => ({ ok: false, reason });

const decodeCssEscapes = (input: string): string =>
  input.replace(CSS_ESCAPE_RE, (_match, hex: string | undefined, char: string | undefined) => {
    if (hex !== undefined) {
      const codePoint = Number.parseInt(hex, 16);
      if (
        !Number.isFinite(codePoint) ||
        codePoint === 0 ||
        codePoint > 0x10ffff ||
        (codePoint >= 0xd800 && codePoint <= 0xdfff)
      ) {
        return '\uFFFD';
      }
      return String.fromCodePoint(codePoint);
    }
    return char ?? '';
  });

const normalizeForInspection = (input: string): string => {
  const withoutComments = input.replace(CSS_COMMENT_RE, ' ');
  return decodeCssEscapes(withoutComments).toLowerCase();
};

/** 에이전트 프리뷰용 CSS 텍스트(선언 블록·rawCss)의 안전성을 검증한다. */
export const validateSafePreviewCss = (input: string): CssSafetyResult => {
  for (const char of input) {
    if (char === '{' || char === '}') {
      return fail('brace');
    }
    if (char === '<' || char === '>') {
      return fail('angle-bracket');
    }
  }

  let inComment = false;
  let quote: string | null = null;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const next = input[index + 1];
    if (inComment) {
      if (char === '*' && next === '/') {
        inComment = false;
        index += 1;
      }
      continue;
    }
    if (quote !== null) {
      if (char === '\\') {
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '/' && next === '*') {
      inComment = true;
      index += 1;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
    }
  }

  if (inComment) {
    return fail('unterminated-comment');
  }
  if (quote !== null) {
    return fail('unterminated-string');
  }

  const normalized = normalizeForInspection(input);
  if (EXTERNAL_URL_RE.test(normalized)) {
    return fail('external-url');
  }
  if (AT_IMPORT_RE.test(normalized)) {
    return fail('at-import');
  }
  if (IMAGE_SET_RE.test(normalized)) {
    return fail('image-set');
  }
  if (LEGACY_EXEC_RE.test(normalized)) {
    return fail('legacy-exec');
  }

  return { ok: true };
};

/** 단일 CSS 선언(property + value)의 속성명과 값 안전성을 검증한다. */
export const validateSafePreviewDeclaration = (
  property: string,
  value: string,
): CssSafetyResult => {
  if (!CSS_PROPERTY_NAME_RE.test(property)) {
    return fail('invalid-property');
  }
  return validateSafePreviewCss(`${property}: ${value}`);
};
