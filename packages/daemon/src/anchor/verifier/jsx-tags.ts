/**
 * 여는 태그 `<` 위치에서 중괄호 깊이를 고려한 닫는 `>` 인덱스를 찾는다(`=>`·식 내부 `>` 오인 방지).
 * 문자열·주석은 maskCode 가 이미 공백으로 마스킹했으므로 `>` 는 코드 위치에서만 등장한다.
 */
const tagOpenEnd = (masked: string, start: number): number => {
  let depth = 0;
  for (let index = start; index < masked.length; index += 1) {
    const char = masked[index] ?? '';
    if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth = depth > 0 ? depth - 1 : 0;
    } else if (char === '>' && depth === 0) {
      return index;
    }
  }
  return -1;
};

/** JSX 태그 토큰(여는/닫는/프래그먼트). 태그명은 그룹 2, 프래그먼트는 빈 문자열이다. */
const JSX_TAG_TOKEN = /<(\/?)(?:([A-Za-z][\w.:-]*)|(?=>))/g;

/** `<` 가 JSX 여는 태그 위치인지 판정한다(제네릭·비교 연산자 배제: 식별자 뒤는 JSX 로 보지 않으며, `=>`·`}`·`)` 뒤는 JSX 로 본다). */
export const isJsxPosition = (masked: string, index: number): boolean => {
  let cursor = index - 1;
  // 직전 토큰은 같은 줄에서만 본다(이전 줄 JSX 텍스트의 식별자가 현재 줄 여는 태그를 가리지 않게).
  while (cursor >= 0 && (masked[cursor] === ' ' || masked[cursor] === '\t')) {
    cursor -= 1;
  }
  if (cursor < 0 || masked[cursor] === '\n' || masked[cursor] === '\r') {
    return true;
  }
  const prev = masked[cursor] ?? '';
  // `=>` 화살표 반환 직후의 `<Tag` 도 JSX 여는 태그다(A).
  // `}`·`)` 직후 같은 줄에서 이어지는 `<Tag` 는 조건부 렌더링의 여는 태그다(F).
  if (prev === '>' || prev === '}' || prev === ')') {
    return true;
  }
  if (!/[\w$]/.test(prev)) {
    return true;
  }
  let wordStart = cursor;
  while (wordStart >= 0 && /[\w$]/.test(masked[wordStart] ?? '')) {
    wordStart -= 1;
  }
  const word = masked.slice(wordStart + 1, cursor + 1);
  return word === 'return' || word === 'yield';
};

/**
 * JSX 자식 텍스트 영역을 비코드(공백)로 마스킹한다(길이·개행 위치 보존).
 * 텍스트는 **다음 `<` 직전에서 종료**하므로 텍스트 직후에 이어지는 여는 태그는 마스킹되지 않고
 * 후보 인식 대상으로 남는다(§6.6.4). 여는 태그 `>` 와 짝이 맞는 닫는 태그 사이만 지우며,
 * 짝을 찾지 못하면 아무것도 지우지 않아 제네릭·비교 연산자 오인 시에도 기존 보수적 선언 판정을 유지한다(T2·D1).
 * 본문 안의 자식 태그는 텍스트 종료 경계이므로 위치 휴리스틱 없이 인정한다.
 */
export const maskJsxText = (masked: string): string => {
  const chars = masked.split('');
  const stack: { readonly name: string; bodyStart: number }[] = [];
  const blank = (from: number, to: number): void => {
    for (let cursor = from; cursor < to; cursor += 1) {
      const char = chars[cursor] ?? '';
      if (char !== '\n' && char !== '\r') {
        chars[cursor] = ' ';
      }
    }
  };
  for (const token of masked.matchAll(JSX_TAG_TOKEN)) {
    const index = token.index ?? 0;
    const name = token[2] ?? '';
    if (token[1] === '/') {
      const open = stack[stack.length - 1];
      if (open === undefined || open.name !== name) {
        continue;
      }
      blank(open.bodyStart, index);
      stack.pop();
      const parent = stack[stack.length - 1];
      if (parent !== undefined) {
        const closeEnd = tagOpenEnd(masked, index);
        parent.bodyStart = closeEnd >= 0 ? closeEnd + 1 : index + token[0].length;
      }
      continue;
    }
    if (stack.length === 0 && !isJsxPosition(masked, index)) {
      continue;
    }
    const openEnd = tagOpenEnd(masked, index);
    if (openEnd < 0) {
      continue;
    }
    const parent = stack[stack.length - 1];
    if (parent !== undefined) {
      blank(parent.bodyStart, index);
      parent.bodyStart = openEnd + 1;
    }
    if (/\/\s*$/.test(masked.slice(index, openEnd))) {
      continue;
    }
    stack.push({ name, bodyStart: openEnd + 1 });
  }
  return chars.join('');
};

/** 여는 태그 span(태그 시작 `<` ~ 닫는 `>`). 속성 판독은 이 경계 안에서만 인정한다. */
type TagSpan = { readonly start: number; readonly end: number; readonly name: string };

export const jsxTagSpans = (masked: string, positions: string = masked): TagSpan[] => {
  const spans: TagSpan[] = [];
  for (const token of masked.matchAll(JSX_TAG_TOKEN)) {
    const index = token.index ?? 0;
    if (token[1] === '/' || !isJsxPosition(positions, index)) {
      continue;
    }
    const end = tagOpenEnd(masked, index);
    if (end >= 0) {
      spans.push({ start: index, end, name: token[2] ?? '' });
    }
  }
  return spans;
};

type ElementView = {
  readonly openStart: number;
  readonly openEnd: number;
  /** 닫는 태그 시작 인덱스(자식이 없는 self-closing 이면 `openEnd + 1`). */
  readonly bodyEnd: number;
};

/** `from` 이후 같은 태그명의 닫는 태그 시작 인덱스를 찾는다(중첩 깊이 계산, 없으면 문맥 끝). */
const findBodyEnd = (masked: string, from: number, tag: string): number => {
  let depth = 1;
  for (const token of masked.slice(from).matchAll(JSX_TAG_TOKEN)) {
    const index = from + (token.index ?? 0);
    if ((token[2] ?? '') !== tag) {
      continue;
    }
    if (token[1] === '/') {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
      continue;
    }
    const openEnd = tagOpenEnd(masked, index);
    if (openEnd >= 0 && !/\/\s*$/.test(masked.slice(index, openEnd))) {
      depth += 1;
    }
  }
  return masked.length;
};

/** 앵커 줄의 여는 태그부터 동일 태그 깊이가 0 이 되는 지점까지의 범위를 반환한다(최대 ELEMENT_CONTEXT_LINES). */
export const elementView = (masked: string, openStart: number, tag: string): ElementView => {
  const openEnd = tagOpenEnd(masked, openStart);
  if (openEnd < 0) {
    return { openStart, openEnd: masked.length - 1, bodyEnd: masked.length };
  }
  if (/\/\s*$/.test(masked.slice(openStart, openEnd))) {
    return { openStart, openEnd, bodyEnd: openEnd + 1 };
  }
  return { openStart, openEnd, bodyEnd: findBodyEnd(masked, openEnd + 1, tag) };
};
