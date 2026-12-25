// FR-04·E-08 — rawCss 입력 검증은 규칙 탈출 경계 하나로만 판정한다.
// 거부: `{`·`}`·`<` 포함, 미종결 주석, 미종결 따옴표 문자열. 그 외 입력은 원문 그대로 허용한다.
// 프리뷰 직렬화에는 파싱된 선언만 쓰고, rawCss 원문은 전송용으로 보존한다.

export type RawCssIssue =
  | 'brace'
  | 'angle-bracket'
  | 'unterminated-comment'
  | 'unterminated-string';

export type RawCssValidation =
  | { readonly ok: true }
  | { readonly ok: false; readonly issue: RawCssIssue; readonly message: string };

export type ParsedRawDeclaration = {
  readonly property: string;
  readonly value: string;
  readonly important: boolean;
};

const ISSUE_MESSAGES: Readonly<Record<RawCssIssue, string>> = {
  brace: "중괄호({ })는 사용할 수 없습니다 — 특정 상태에만 적용하려면 '요소 상태'에서 고르세요",
  'angle-bracket': '"<" 문자는 사용할 수 없습니다 — "<"를 지우세요',
  'unterminated-comment': '주석(/* … */)이 닫히지 않았습니다 — 끝에 */를 붙이세요',
  'unterminated-string': '따옴표 문자열이 닫히지 않았습니다 — 같은 따옴표로 닫으세요',
};

const invalid = (issue: RawCssIssue): RawCssValidation => ({
  ok: false,
  issue,
  message: ISSUE_MESSAGES[issue],
});

/** 단일 경계 판정. 선언 0건·at-rule 여부는 여기서 판단하지 않는다(전송 가능성은 draft 에서). */
export const validateRawCss = (input: string): RawCssValidation => {
  for (const char of input) {
    if (char === '{' || char === '}') {
      return invalid('brace');
    }
    if (char === '<') {
      return invalid('angle-bracket');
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
    return invalid('unterminated-comment');
  }
  if (quote !== null) {
    return invalid('unterminated-string');
  }
  return { ok: true };
};

const isTopLevelSeparator = (char: string, quote: string | null, depth: number): boolean =>
  quote === null && depth === 0 && char === ';';

const splitDeclarations = (input: string): string[] => {
  const parts: string[] = [];
  let current = '';
  let quote: string | null = null;
  let depth = 0;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index] ?? '';
    if (quote !== null) {
      current += char;
      if (char === '\\') {
        current += input[index + 1] ?? '';
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '/' && input[index + 1] === '*') {
      const end = input.indexOf('*/', index + 2);
      index = end === -1 ? input.length : end + 1;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(') {
      depth += 1;
      current += char;
      continue;
    }
    if (char === ')') {
      depth = Math.max(0, depth - 1);
      current += char;
      continue;
    }
    if (isTopLevelSeparator(char, quote, depth)) {
      parts.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts;
};

const topLevelColonIndex = (text: string): number => {
  let quote: string | null = null;
  let depth = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? '';
    if (quote !== null) {
      if (char === '\\') {
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '(') {
      depth += 1;
      continue;
    }
    if (char === ')') {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (char === ':' && depth === 0) {
      return index;
    }
  }
  return -1;
};

const PROPERTY_PATTERN = /^(?:--[\w-]+|-?[a-zA-Z][\w-]*)$/;

/** `prop: value` 선언만 파싱한다. at-rule(`@…`)·선언 0건은 버린다. */
export const parseRawDeclarations = (rawCss: string): ParsedRawDeclaration[] => {
  const declarations: ParsedRawDeclaration[] = [];
  for (const part of splitDeclarations(rawCss)) {
    const text = part.trim();
    if (text.length === 0 || text.startsWith('@')) {
      continue;
    }
    const colon = topLevelColonIndex(text);
    if (colon <= 0) {
      continue;
    }
    const property = text.slice(0, colon).trim();
    if (!PROPERTY_PATTERN.test(property)) {
      continue;
    }
    let value = text.slice(colon + 1).trim();
    if (value.length === 0) {
      continue;
    }
    const important = /!\s*important\s*$/i.test(value);
    if (important) {
      value = value.replace(/!\s*important\s*$/i, '').trim();
    }
    if (value.length === 0) {
      continue;
    }
    declarations.push({ property, value, important });
  }
  return declarations;
};
