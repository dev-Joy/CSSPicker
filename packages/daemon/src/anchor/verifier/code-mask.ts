export type MaskState =
  | 'code'
  | 'single'
  | 'double'
  | 'template'
  | 'line-comment'
  | 'block-comment';

export const QUOTE_OF: Readonly<Record<'single' | 'double' | 'template', string>> = {
  single: "'",
  double: '"',
  template: '`',
};

/**
 * 주석·문자열/템플릿 리터럴을 공백으로 마스킹한다(길이·개행 위치 보존).
 * 단일 패스 렉시컬 스캐너로 상태 전이만이 처리 순서를 결정하므로, 문자열 안의 `/*`·`//` 가
 * 뒤따르는 실제 코드를 삼키지 않는다(§6.6.4 owner 선언 컨텍스트).
 */
export const maskCode = (content: string): string => {
  const out: string[] = [];
  let state: MaskState = 'code';
  for (let index = 0; index < content.length; index += 1) {
    const char = content[index] ?? '';
    const next = content[index + 1] ?? '';
    if (char === '\n' || char === '\r') {
      out.push(char);
      if (state === 'line-comment' || state === 'single' || state === 'double') {
        state = 'code';
      }
      continue;
    }
    if (state === 'line-comment') {
      out.push(' ');
      continue;
    }
    if (state === 'block-comment') {
      if (char === '*' && next === '/') {
        out.push(' ', ' ');
        index += 1;
        state = 'code';
      } else {
        out.push(' ');
      }
      continue;
    }
    if (state === 'single' || state === 'double' || state === 'template') {
      const quote = QUOTE_OF[state];
      if (char === '\\' && next !== '\n' && next !== '\r' && index + 1 < content.length) {
        out.push(' ', ' ');
        index += 1;
      } else if (char === quote) {
        out.push(' ');
        state = 'code';
      } else {
        out.push(' ');
      }
      continue;
    }
    if (char === "'") {
      out.push(' ');
      state = 'single';
    } else if (char === '"') {
      out.push(' ');
      state = 'double';
    } else if (char === '`') {
      out.push(' ');
      state = 'template';
    } else if (char === '/' && next === '/') {
      out.push(' ', ' ');
      index += 1;
      state = 'line-comment';
    } else if (char === '/' && next === '*') {
      out.push(' ', ' ');
      index += 1;
      state = 'block-comment';
    } else {
      out.push(char);
    }
  }
  return out.join('');
};

/**
 * 식 정규식 리터럴 시작으로 볼 수 있는 직전 문자(연산자·구분자). 과차단(오탐) 방향이 안전하다.
 */
const REGEX_START_PREDECESSORS = new Set([
  '(',
  ',',
  '=',
  ':',
  '[',
  '!',
  '&',
  '|',
  '?',
  '{',
  '}',
  ';',
  '+',
  '-',
  '*',
  '%',
  '~',
  '^',
]);

/** 정규식 리터럴을 여는 키워드(`return /…/`·`typeof /…/` 등). 직후 `/` 는 나눗셈이 아니다. */
const REGEX_START_KEYWORDS = new Set([
  'return',
  'yield',
  'typeof',
  'case',
  'delete',
  'void',
  'throw',
  'await',
  'in',
  'of',
  'instanceof',
]);

/**
 * 정규식 리터럴 `/…/` 를 공백으로 마스킹한다(길이 보존).
 * `const RE = /className="btn"/;`·`return /<button …>/;` 처럼 정규식 안의 className·태그 문자열이
 * 속성/요소로 오인되지 않게 한다. 직전 문자가 연산자·구분자이거나 `return`·`typeof` 등 키워드이거나
 * `=>` 화살표 직후일 때만 정규식으로 보는 문맥 휴리스틱이며, 나눗셈·JSX 텍스트 오인은 코드를
 * 과차단하는 안전한 방향(일치 은닉 → ambiguous)으로만 작동한다.
 */
export const maskRegexLiterals = (masked: string): string => {
  const chars = masked.split('');
  for (let index = 0; index < masked.length; index += 1) {
    if (masked[index] !== '/') {
      continue;
    }
    const next = masked[index + 1] ?? '';
    if (next === '/' || next === '*') {
      continue;
    }
    let cursor = index - 1;
    while (cursor >= 0 && (masked[cursor] === ' ' || masked[cursor] === '\t')) {
      cursor -= 1;
    }
    const previous = cursor < 0 ? '' : (masked[cursor] ?? '');
    let isRegexStart = previous === '' || REGEX_START_PREDECESSORS.has(previous);
    if (!isRegexStart && previous === '>') {
      // `=> /…/` 화살표 반환 직후의 정규식 리터럴.
      isRegexStart = (masked[cursor - 1] ?? '') === '=';
    }
    if (!isRegexStart && /[\w$]/.test(previous)) {
      // `return /…/`·`typeof /…/` 처럼 키워드 직후의 정규식 리터럴.
      let wordStart = cursor;
      while (wordStart >= 0 && /[\w$]/.test(masked[wordStart] ?? '')) {
        wordStart -= 1;
      }
      isRegexStart = REGEX_START_KEYWORDS.has(masked.slice(wordStart + 1, cursor + 1));
    }
    if (!isRegexStart) {
      continue;
    }
    let inClass = false;
    let end = -1;
    for (let scan = index + 1; scan < masked.length; scan += 1) {
      const char = masked[scan] ?? '';
      if (char === '\n' || char === '\r') {
        break;
      }
      if (char === '\\') {
        scan += 1;
      } else if (char === '[') {
        inClass = true;
      } else if (char === ']') {
        inClass = false;
      } else if (char === '/' && !inClass) {
        end = scan;
        break;
      }
    }
    if (end < 0) {
      continue;
    }
    for (let fill = index; fill <= end; fill += 1) {
      chars[fill] = ' ';
    }
    index = end;
  }
  return chars.join('');
};
