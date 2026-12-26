import { type MaskState, QUOTE_OF } from './code-mask.js';
import { jsxTagSpans } from './jsx-tags.js';

/**
 * JSX 텍스트에서 시작한 `{…}` 식의 닫는 `}` 인덱스를 찾는다(짝이 없으면 마지막 인덱스).
 * JSX 텍스트는 문자열이 아니므로 maskCode 결과에 의존하지 않고 raw 에서 문자열·템플릿·주석 상태를 직접 추적한다.
 */
const skipJsxExpression = (raw: string, start: number): number => {
  let depth = 0;
  let state: MaskState = 'code';
  for (let index = start; index < raw.length; index += 1) {
    const char = raw[index] ?? '';
    const next = raw[index + 1] ?? '';
    if (state === 'line-comment') {
      if (char === '\n' || char === '\r') {
        state = 'code';
      }
      continue;
    }
    if (state === 'block-comment') {
      if (char === '*' && next === '/') {
        index += 1;
        state = 'code';
      }
      continue;
    }
    if (state === 'single' || state === 'double' || state === 'template') {
      const quote = QUOTE_OF[state];
      if (char === '\\') {
        index += 1;
      } else if (char === quote) {
        state = 'code';
      }
      continue;
    }
    if (char === "'") {
      state = 'single';
    } else if (char === '"') {
      state = 'double';
    } else if (char === '`') {
      state = 'template';
    } else if (char === '/' && next === '/') {
      index += 1;
      state = 'line-comment';
    } else if (char === '/' && next === '*') {
      index += 1;
      state = 'block-comment';
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }
  return raw.length - 1;
};

/** JSX 텍스트의 `<` 가 태그 시작인지 판정한다(`a < b` 같은 비교 표현은 텍스트로 남긴다). */
const startsJsxTag = (raw: string, index: number): boolean =>
  /^<\/?[A-Za-z>]/.test(raw.slice(index, index + 3));

/** raw 여는 태그 `<` 의 닫는 `>` 인덱스를 찾는다(속성 문자열·`{…}` 식 내부 `>` 무시, 없으면 -1). */
const rawTagEnd = (raw: string, start: number): number => {
  let depth = 0;
  let quote = '';
  for (let index = start; index < raw.length; index += 1) {
    const char = raw[index] ?? '';
    if (quote !== '') {
      if (char === '\\') {
        index += 1;
      } else if (char === quote) {
        quote = '';
      }
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth = depth > 0 ? depth - 1 : 0;
    } else if (char === '>' && depth === 0) {
      return index;
    }
  }
  return -1;
};

/** `className`/`class` 속성 값(따옴표 문자열 또는 `{…}` 식)을 원문에서 읽는다. */
const attributeValue = (raw: string, masked: string, start: number): string | undefined => {
  let index = start;
  while (index < raw.length && /\s/.test(raw[index] ?? '')) {
    index += 1;
  }
  const first = raw[index] ?? '';
  if (first === '"' || first === "'" || first === '`') {
    let cursor = index + 1;
    while (cursor < raw.length) {
      const char = raw[cursor] ?? '';
      if (char === '\\') {
        cursor += 2;
        continue;
      }
      if (char === first || char === '\n' || char === '\r') {
        return raw.slice(index + 1, cursor);
      }
      cursor += 1;
    }
    return raw.slice(index + 1);
  }
  if (first === '{') {
    let depth = 0;
    for (let cursor = index; cursor < masked.length; cursor += 1) {
      const char = masked[cursor] ?? '';
      if (char === '{') {
        depth += 1;
      } else if (char === '}') {
        depth -= 1;
        if (depth === 0) {
          return raw.slice(index + 1, cursor);
        }
      }
    }
    return raw.slice(index + 1);
  }
  let cursor = index;
  while (cursor < raw.length && !/[\s>]/.test(raw[cursor] ?? '')) {
    cursor += 1;
  }
  return cursor === index ? undefined : raw.slice(index, cursor);
};

/** className 식 값에서 주석만 제거한다(문자열 리터럴 내부 토큰은 대조에 필요하므로 보존). */
const stripValueComments = (value: string): string => {
  const out: string[] = [];
  let state: MaskState = 'code';
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index] ?? '';
    const next = value[index + 1] ?? '';
    if (state === 'line-comment') {
      if (char === '\n' || char === '\r') {
        out.push(char);
        state = 'code';
      }
      continue;
    }
    if (state === 'block-comment') {
      if (char === '*' && next === '/') {
        index += 1;
        state = 'code';
      }
      continue;
    }
    if (state === 'single' || state === 'double' || state === 'template') {
      out.push(char);
      const quote = QUOTE_OF[state];
      if (char === '\\') {
        out.push(next);
        index += 1;
      } else if (char === quote) {
        state = 'code';
      }
      continue;
    }
    if (char === "'") {
      state = 'single';
      out.push(char);
    } else if (char === '"') {
      state = 'double';
      out.push(char);
    } else if (char === '`') {
      state = 'template';
      out.push(char);
    } else if (char === '/' && next === '/') {
      index += 1;
      state = 'line-comment';
    } else if (char === '/' && next === '*') {
      index += 1;
      state = 'block-comment';
    } else {
      out.push(char);
    }
  }
  return out.join('');
};

/**
 * `className`/`class` 속성 값만 수집한다(§6.6.4 D2).
 * 실제 여는 태그 span 내부에서만 인정하므로 정규식 리터럴·구조분해 기본값·`{…}` 내 주석은 대조에서 제외된다.
 */
export const classNameValues = (raw: string, masked: string): string[] => {
  const values: string[] = [];
  const pattern = /(?<![A-Za-z0-9_$:.-])(?:className|class)(?![A-Za-z0-9_$])[ \t]*=/g;
  for (const span of jsxTagSpans(masked)) {
    const spanRaw = raw.slice(span.start, span.end + 1);
    const spanMasked = masked.slice(span.start, span.end + 1);
    for (const match of spanMasked.matchAll(pattern)) {
      const value = attributeValue(spanRaw, spanMasked, (match.index ?? 0) + match[0].length);
      if (value !== undefined) {
        values.push(stripValueComments(value));
      }
    }
  }
  return values;
};

/**
 * 요소 본문·라인의 JSX 텍스트 노드(원문 raw)만 남긴다. 태그 마크업·`{…}` 식은 제외하되
 * 텍스트 안의 `'`·`"`·`//`·`<` 는 문자열/주석/태그로 오인하지 않고 그대로 보존한다(FR-12).
 */
export const jsxTextNodes = (raw: string): string => {
  const chars = raw.split('');
  for (let index = 0; index < chars.length; index += 1) {
    const char = raw[index] ?? '';
    if (char === '{') {
      const end = skipJsxExpression(raw, index);
      for (let cursor = index; cursor <= end && cursor < chars.length; cursor += 1) {
        if (chars[cursor] !== '\n' && chars[cursor] !== '\r') {
          chars[cursor] = ' ';
        }
      }
      index = end;
      continue;
    }
    if (char === '<' && startsJsxTag(raw, index)) {
      const end = rawTagEnd(raw, index);
      const stop = end < 0 ? chars.length - 1 : end;
      for (let cursor = index; cursor <= stop; cursor += 1) {
        if (chars[cursor] !== '\n' && chars[cursor] !== '\r') {
          chars[cursor] = ' ';
        }
      }
      index = stop;
    }
  }
  return chars.join('');
};
