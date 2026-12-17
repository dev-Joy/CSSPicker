import { relative } from 'node:path';
import {
  ANCHOR_MAX_FILE_BYTES,
  ANCHOR_WINDOW,
  type CodeFingerprint,
  type SourceAnchorVerification,
  type SourceLocation,
  type VerificationReason,
} from '@csspicker/shared';
import {
  createAnchorResultCache,
  buildAnchorCacheKey,
  buildAnchorLocationKey,
  type AnchorResultCache,
} from '../cache/anchor-result-cache.js';
import {
  createFileContentCache,
  type FileContentCache,
  type FileKeyInfo,
} from '../cache/file-content-cache.js';
import type { FsDeps } from '../fs-deps.js';
import { canonicalizeWslUnc } from '../path/path-candidates.js';
import type { AnchorVerifier, AnchorVerifierInput } from '../pipeline/change-pipeline.js';

// spec §6.6.4 · FR-12 · E-10~E-14 — 코드 앵커 confidence 판정.
// 슬라이스 [max(1, line-5), min(totalLines, line+5)] 에서 지문(jsxTagHint·staticClassTokens·textSnippet,
// ownerComponentName 선언 컨텍스트)을 대조한다. 추측 금지: 유일하지 않으면 ambiguous.
// 일치 단위: jsxTagHint 가 있으면 여는 태그 출현(`<Tag`)마다 하나의 후보로 세고, 동일 태그 깊이가 0 이 되는
// 지점까지를 문맥으로 staticClassTokens(1개 이상)·textSnippet(공백 정규화 부분 문자열)을 대조한다.
// 같은 줄에 동일 요소가 2개 있으면 2건으로 계수한다(E-11). 없으면 줄 단위로 대조한다.
// 대조 위치는 여는 태그의 `className`/`class` 속성 값과 JSX 텍스트 노드(원문 raw)로 한정한다.
// textSnippet 은 요소 문맥에서는 raw JSX 텍스트 노드로(텍스트 내 `'`·`"`·`//`·`<` 보존), 줄 단위 경로에서는
// 문자열·주석을 마스킹한 줄의 JSX 텍스트 노드로 비교한다(코드·주석 라인 오인 방지).

export type AnchorFs = Pick<FsDeps, 'stat' | 'realpath' | 'readFile'>;

export type VerifyAnchorInput = AnchorVerifierInput & {
  readonly fs: AnchorFs;
  /** 공유 파일 내용·maskCode 캐시. 생략 시 1회용 캐시를 만들어 캐시 간 공유 없이 동작한다. */
  readonly files?: FileContentCache;
  /** 앵커 검증 결과 캐시. 주입 시 hit 이면 재검증을 생략한다. */
  readonly anchors?: AnchorResultCache;
  /** 테스트용 상한 재정의(기본 ANCHOR_MAX_FILE_BYTES = 5MB). */
  readonly maxFileBytes?: number;
};

/** 여러 줄 JSX 의 여는 태그~닫는 지점까지 대조 문맥으로 보는 최대 줄 수(앵커 줄 포함 이후). */
const ELEMENT_CONTEXT_LINES = 10;

type Criteria = {
  readonly tag?: RegExp;
  readonly tagName?: string;
  readonly classTokens: readonly RegExp[];
  readonly text?: string;
  readonly owner?: string;
};

type Match = { readonly line: number; readonly column: number };

type FileOutcome =
  | { readonly kind: 'scanned'; readonly file: string; readonly matches: readonly Match[] }
  | {
      readonly kind: 'disqualified';
      readonly reason: 'line-out-of-range' | 'file-not-found';
    }
  | { readonly kind: 'unreadable'; readonly reason: 'file-too-large' };

export const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizeWhitespace = (value: string): string => value.replace(/\s+/g, ' ').trim();

/** className 토큰 경계(공백·따옴표·중괄호·괄호·쉼표) 기준 전체 일치. */
const classTokenPattern = (token: string): RegExp =>
  new RegExp(`(?<![^\\s"'\`{}(),])${escapeRegExp(token)}(?![^\\s"'\`{}(),])`);

type MaskState = 'code' | 'single' | 'double' | 'template' | 'line-comment' | 'block-comment';

const QUOTE_OF: Readonly<Record<'single' | 'double' | 'template', string>> = {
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
const isJsxPosition = (masked: string, index: number): boolean => {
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
const maskJsxText = (masked: string): string => {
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

/**
 * ownerComponentName 이 컴포넌트·함수·클래스 선언 컨텍스트에서 확인되는지 판정한다(§6.6.4).
 * 주석·문자열·import·JSX 자식 텍스트(비코드 마스킹)의 등장은 배제한다.
 * `memo(function Button(){…})`·`forwardRef(function Button(){…})` 처럼 래핑된 함수 표현도 인식하도록
 * 라인 시작 한정을 해제하고 식별자 단어 경계만 요구한다(D1 확장). 세미콜론 미사용·데코레이터·ASI
 * 처럼 문장 경계가 모호한 유효 선언도 인정한다.
 */
const declaresOwner = (maskedCode: string, owner: string): boolean => {
  // 정규식 리터럴(`/function Button/`) 내부 문자열은 선언 컨텍스트로 보지 않는다(B).
  const code = maskJsxText(maskRegexLiterals(maskedCode));
  const name = escapeRegExp(owner);
  const patterns = [
    new RegExp(`(?<![\\w$])function[ \\t\\r\\n]+${name}(?![\\w$])`),
    new RegExp(`(?<![\\w$])class[ \\t\\r\\n]+${name}(?![\\w$])`),
    new RegExp(`^[ \\t]*(?:export[ \\t]+)?(?:const|let|var)[ \\t]+${name}[ \\t]*[=:]`, 'm'),
  ];
  return patterns.some((pattern) => pattern.test(code));
};

const buildCriteria = (fingerprint: CodeFingerprint | undefined): Criteria => {
  const tag = fingerprint?.jsxTagHint?.trim();
  const text =
    fingerprint?.textSnippet === undefined ? '' : normalizeWhitespace(fingerprint.textSnippet);
  const owner = fingerprint?.ownerComponentName?.trim();
  return {
    ...(tag === undefined || tag === ''
      ? {}
      : {
          tag: new RegExp(`<${escapeRegExp(tag)}(?=[\\s/>]|$)`),
          tagName: tag,
        }),
    classTokens: (fingerprint?.staticClassTokens ?? [])
      .map((token) => token.trim())
      .filter((token) => token !== '')
      .map(classTokenPattern),
    ...(text === '' ? {} : { text }),
    ...(owner === undefined || owner === '' ? {} : { owner }),
  };
};

/** staticClassTokens·textSnippet 모두 비면 jsxTagHint 만으로는 유일 식별이 보장되지 않는다(E-12). */
const isWeakFingerprint = (criteria: Criteria): boolean =>
  criteria.classTokens.length === 0 && criteria.text === undefined;

const splitLines = (content: string): string[] => {
  const lines = content.split(/\r?\n/);
  if (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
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
const maskRegexLiterals = (masked: string): string => {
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

/** 여는 태그 span(태그 시작 `<` ~ 닫는 `>`). 속성 판독은 이 경계 안에서만 인정한다. */
type TagSpan = { readonly start: number; readonly end: number; readonly name: string };

const jsxTagSpans = (masked: string, positions: string = masked): TagSpan[] => {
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
const classNameValues = (raw: string, masked: string): string[] => {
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
const jsxTextNodes = (raw: string): string => {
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
const elementView = (masked: string, openStart: number, tag: string): ElementView => {
  const openEnd = tagOpenEnd(masked, openStart);
  if (openEnd < 0) {
    return { openStart, openEnd: masked.length - 1, bodyEnd: masked.length };
  }
  if (/\/\s*$/.test(masked.slice(openStart, openEnd))) {
    return { openStart, openEnd, bodyEnd: openEnd + 1 };
  }
  return { openStart, openEnd, bodyEnd: findBodyEnd(masked, openEnd + 1, tag) };
};

const firstContentColumn = (line: string): number => {
  const index = line.search(/\S/);
  return index < 0 ? 1 : index + 1;
};

/** 창 슬라이스 내 인덱스 → 원본 파일 줄·열(1-based) 변환. */
const lineAndColumnAt = (
  masked: string,
  index: number,
  firstLine: number,
): { readonly line: number; readonly column: number } => {
  let line = firstLine;
  let lineStart = 0;
  for (let cursor = 0; cursor < index; cursor += 1) {
    if (masked[cursor] === '\n') {
      line += 1;
      lineStart = cursor + 1;
    }
  }
  return { line, column: index - lineStart + 1 };
};

/** jsxTagHint 가 없는 지문은 줄 단위로 대조한다(줄당 1건). */
const matchLine = (
  rawLine: string,
  maskedLine: string,
  lineNo: number,
  criteria: Criteria,
  spanClassValues: readonly string[] = [],
): Match | null => {
  // 줄 내에 완전한 태그가 없어도 여러 줄 여는 태그 span 의 속성 값을 함께 본다(D).
  const classValues = [...spanClassValues, ...classNameValues(rawLine, maskedLine)];
  // 코드 라인·주석 라인의 문자열이 JSX 텍스트로 오인되지 않도록 마스킹된 줄에서 텍스트 노드만 남긴다(C).
  const textContext = jsxTextNodes(maskedLine);
  if (
    criteria.classTokens.length > 0 &&
    !classValues.some((value) => criteria.classTokens.some((pattern) => pattern.test(value)))
  ) {
    return null;
  }
  if (criteria.text !== undefined && !normalizeWhitespace(textContext).includes(criteria.text)) {
    return null;
  }
  if (criteria.classTokens.length === 0 && criteria.text === undefined) {
    return null;
  }
  return { line: lineNo, column: firstContentColumn(rawLine) };
};

/**
 * 앵커 창의 후보를 수집한다. jsxTagHint 가 있으면 여는 태그 출현 단위로 각각의 요소 문맥을
 * 판정하므로 같은 줄의 복수 요소도 별건으로 계수한다(E-11).
 * `positions` 는 JSX 텍스트를 마스킹한 사본으로, 텍스트 직후에 이어지는 여는 태그를 후보로 인식하는
 * 위치 판정에만 쓴다(태그·속성·텍스트 대조는 `windowMasked`·`windowRaw` 기준).
 */
const findMatches = (
  windowRaw: string,
  windowMasked: string,
  firstLine: number,
  lastLine: number,
  targetLine: number,
  criteria: Criteria,
  positions: string = windowMasked,
): Match[] => {
  if (criteria.tag === undefined) {
    const rawLines = windowRaw.split('\n');
    const maskedLines = windowMasked.split('\n');
    const spans = jsxTagSpans(windowMasked, positions);
    const matches: Match[] = [];
    let lineStart = 0;
    for (let lineNo = firstLine; lineNo <= lastLine; lineNo += 1) {
      const offset = lineNo - firstLine;
      const rawLine = rawLines[offset] ?? '';
      const lineEnd = lineStart + rawLine.length;
      // 앵커 줄이 여러 줄 여는 태그 내부에 속하면 그 태그 span 전체에서 className/class 를 읽는다(D).
      const span =
        lineNo === targetLine
          ? spans.find((candidate) => candidate.start <= lineEnd && candidate.end >= lineStart)
          : undefined;
      const spanClassValues =
        span === undefined
          ? []
          : classNameValues(
              windowRaw.slice(span.start, span.end + 1),
              windowMasked.slice(span.start, span.end + 1),
            );
      const match = matchLine(
        rawLine,
        maskedLines[offset] ?? '',
        lineNo,
        criteria,
        spanClassValues,
      );
      if (match !== null) {
        matches.push(match);
      }
      lineStart = lineEnd + 1;
    }
    return matches;
  }
  const tag = new RegExp(criteria.tag.source, 'g');
  const matches: Match[] = [];
  for (const token of windowMasked.matchAll(tag)) {
    const index = token.index ?? 0;
    // 주석·문자열·템플릿·정규식 내부의 `<Tag` 는 마스킹되어 후보가 아니다(D2).
    if (!isJsxPosition(positions, index)) {
      continue;
    }
    const { line, column } = lineAndColumnAt(windowMasked, index, firstLine);
    if (line < firstLine || line > lastLine) {
      continue;
    }
    const view = elementView(windowMasked, index, criteria.tagName ?? '');
    const classValues = classNameValues(
      windowRaw.slice(view.openStart, view.openEnd + 1),
      windowMasked.slice(view.openStart, view.openEnd + 1),
    );
    const textContext = jsxTextNodes(windowRaw.slice(view.openEnd + 1, view.bodyEnd));
    if (
      criteria.classTokens.length > 0 &&
      !classValues.some((value) => criteria.classTokens.some((pattern) => pattern.test(value)))
    ) {
      continue;
    }
    if (criteria.text !== undefined && !normalizeWhitespace(textContext).includes(criteria.text)) {
      continue;
    }
    matches.push({ line, column });
  }
  return matches;
};

const scanFile = async (
  files: FileContentCache,
  file: string,
  targetLine: number,
  criteria: Criteria,
  keyInfo?: FileKeyInfo | null,
): Promise<FileOutcome> => {
  const scanned = await files.get(file, keyInfo);
  if (scanned.kind === 'unreadable') {
    return { kind: 'unreadable', reason: 'file-too-large' };
  }
  if (scanned.kind === 'disqualified') {
    return { kind: 'disqualified', reason: 'file-not-found' };
  }
  const content = scanned.raw;
  const lines = splitLines(content);
  if (targetLine > lines.length) {
    return { kind: 'disqualified', reason: 'line-out-of-range' };
  }
  const masked = scanned.masked;
  if (criteria.owner !== undefined && !declaresOwner(masked, criteria.owner)) {
    return { kind: 'scanned', file, matches: [] };
  }
  const maskedLines = splitLines(masked);
  const from = Math.max(1, targetLine - ANCHOR_WINDOW);
  const to = Math.min(lines.length, targetLine + ANCHOR_WINDOW);
  // 요소 문맥은 앵커 줄 + ELEMENT_CONTEXT_LINES 줄까지만 확장한다(그 이후 텍스트는 대조에서 제외).
  const contextEnd = Math.min(lines.length, targetLine + ELEMENT_CONTEXT_LINES);
  const windowRaw = lines.slice(from - 1, contextEnd).join('\n');
  const windowMasked = maskRegexLiterals(maskedLines.slice(from - 1, contextEnd).join('\n'));
  // 텍스트 마스킹은 다음 `<` 직전에서 끝나므로 텍스트 직후 여는 태그도 후보 위치로 인식된다.
  const windowPositions = maskJsxText(windowMasked);
  const matches = findMatches(
    windowRaw,
    windowMasked,
    from,
    to,
    targetLine,
    criteria,
    windowPositions,
  );
  return { kind: 'scanned', file, matches };
};

const toRelativeFile = (projectRoot: string, absolute: string): string =>
  relative(canonicalizeWslUnc(projectRoot), canonicalizeWslUnc(absolute)).replace(/\\/g, '/');

/** spec §6.6.4 판정. candidates 는 realpath 검증 완료 projectRoot 내부 절대경로여야 한다. */
export const verifyAnchor = async (input: VerifyAnchorInput): Promise<SourceAnchorVerification> => {
  const { location, projectRoot, candidates } = input;
  const base = {
    rootResolutionSource: input.rootResolution.source,
    ...(projectRoot === undefined ? {} : { projectRoot }),
    originalLine: location.line,
    originalColumn: location.column,
  };
  const candidateFiles = candidates.length > 1 ? { candidateFiles: [...candidates] } : {};
  const ambiguous = (
    reason: VerificationReason,
    matchCount = 0,
    extra: Partial<SourceAnchorVerification> = {},
  ): SourceAnchorVerification => ({
    ...base,
    confidence: 'ambiguous',
    matchCount,
    ...candidateFiles,
    ...extra,
    reason,
  });

  if (input.reason !== undefined) {
    return ambiguous(input.reason);
  }
  if (projectRoot === undefined || candidates.length === 0) {
    return ambiguous('file-not-found');
  }

  const criteria = buildCriteria(input.fingerprint);
  if (criteria.tag === undefined && isWeakFingerprint(criteria)) {
    return ambiguous('insufficient-fingerprint');
  }

  const maxFileBytes = input.maxFileBytes ?? ANCHOR_MAX_FILE_BYTES;
  const files =
    input.files ?? createFileContentCache({ fs: input.fs, mask: maskCode, maxFileBytes });

  // 앵커 결과 캐시 — 파일 메타(realpath/mtimeMs/size/ino) + 검증 입력(location·지문·루트·사유) 키.
  let cacheKey: string | null = null;
  let keyInfos: readonly (FileKeyInfo | null)[] | undefined;
  if (input.anchors !== undefined) {
    keyInfos = await Promise.all(candidates.map((file) => files.keyInfoOf(file)));
    const candidateKeys = keyInfos.map((info) => info?.key ?? null);
    if (candidateKeys.every((key): key is string => key !== null)) {
      cacheKey = buildAnchorCacheKey({
        candidateKeys,
        locationKey: buildAnchorLocationKey({
          line: location.line,
          column: location.column,
          ...(input.fingerprint?.ownerComponentName === undefined
            ? {}
            : { componentName: input.fingerprint.ownerComponentName }),
          sourceTag: location.source,
          ...(input.fingerprint === undefined ? {} : { fingerprint: input.fingerprint }),
        }),
        ...(projectRoot === undefined ? {} : { projectRoot }),
        rootSource: input.rootResolution.source,
        ...(input.reason === undefined ? {} : { reason: input.reason }),
      });
      const hit = input.anchors.get(cacheKey);
      if (hit !== undefined) {
        return hit;
      }
    }
  }
  const remember = (value: SourceAnchorVerification): SourceAnchorVerification => {
    if (cacheKey !== null) {
      input.anchors?.set(cacheKey, value);
    }
    return value;
  };

  const outcomes: FileOutcome[] = await Promise.all(
    candidates.map((file, index) =>
      scanFile(files, file, location.line, criteria, keyInfos?.[index]),
    ),
  );

  // 후보 파일 오류는 후보 수와 무관하게 적용한다(§6.6.4·E-10·E-13). disqualified(범위 초과·미존재)
  // 후보는 확정 대상에서 제외하고, 5MB 초과(unreadable) 후보가 하나라도 있으면 검증 불가로 확정하지 않는다.
  const scanned = outcomes.filter(
    (outcome): outcome is Extract<FileOutcome, { kind: 'scanned' }> => outcome.kind === 'scanned',
  );
  const disqualified = outcomes.filter(
    (outcome): outcome is Extract<FileOutcome, { kind: 'disqualified' }> =>
      outcome.kind === 'disqualified',
  );
  const unreadable = outcomes.some((outcome) => outcome.kind === 'unreadable');

  // (a) 검증 가능 후보 0개 — 후보 수와 무관하게 file-too-large > line-out-of-range > file-not-found.
  if (scanned.length === 0) {
    if (unreadable) {
      return remember(ambiguous('file-too-large'));
    }
    if (disqualified.some((outcome) => outcome.reason === 'line-out-of-range')) {
      return remember(ambiguous('line-out-of-range'));
    }
    return remember(ambiguous('file-not-found'));
  }

  const matchCount = scanned.reduce((sum, outcome) => sum + outcome.matches.length, 0);
  const matchedFiles = scanned.filter((outcome) => outcome.matches.length > 0);

  // (b) 5MB 초과 후보가 1개라도 있으면 일치 수·중복 판정과 무관하게 확정하지 않는다(§6.6.4 우선순위).
  if (unreadable) {
    return remember(ambiguous('file-too-large', matchCount));
  }
  // (c) E-12: 태그 단독 지문(jsxTagHint 만 존재)은 owner 등장·matchCount 와 무관하게 유일 식별 불가.
  if (isWeakFingerprint(criteria)) {
    return remember(ambiguous('insufficient-fingerprint', matchCount));
  }
  // (d) E-10: 동명 파일 2개 이상 일치
  if (matchedFiles.length > 1) {
    return remember(ambiguous('duplicate-file-candidates', matchCount));
  }
  // (e) 일치 0건 — 후보가 여럿일 때 동명 충돌로 본다.
  // 부적격 후보(line-out-of-range)도 후보 수에 포함해 기존 E-10 판정(0개 일치 + 후보 2개 → duplicate)을 유지한다.
  if (matchedFiles.length === 0) {
    return remember(
      ambiguous(
        candidates.length > 1 ? 'duplicate-file-candidates' : 'no-fingerprint-match',
        matchCount,
      ),
    );
  }

  const winner = matchedFiles[0];
  if (winner === undefined) {
    return remember(ambiguous('no-fingerprint-match'));
  }
  const exactMatch = winner.matches.find((match) => match.line === location.line);
  const resolved = (match: Match, confidence: 'exact' | 'anchored'): SourceAnchorVerification => ({
    ...base,
    confidence,
    resolvedFile: winner.file,
    resolvedRelativeFile: toRelativeFile(projectRoot, winner.file),
    resolvedLine: match.line,
    resolvedColumn: confidence === 'exact' ? location.column : match.column,
    lineDelta: match.line - location.line,
    matchCount: winner.matches.length,
  });

  // E-11: line ± 5 내 복수 일치면 목표 줄 일치여도 확정 금지
  if (winner.matches.length !== 1) {
    return remember(ambiguous('multiple-matches', winner.matches.length));
  }
  // exact: 드리프트 0 위치에서 일치 + 파일 후보 단일(부적격 후보가 섞이면 anchored + lineDelta 0 유지)
  if (exactMatch !== undefined && candidates.length === 1) {
    return remember(resolved(exactMatch, 'exact'));
  }
  const only = winner.matches[0];
  return remember(
    only === undefined ? ambiguous('no-fingerprint-match') : resolved(only, 'anchored'),
  );
};

/** pipeline 주입용 AnchorVerifier — 캐시 인스턴스를 1회만 만들어 재사용한다. */
export const createCodeAnchorVerifier = (
  fs: AnchorFs,
  options: {
    readonly maxFileBytes?: number;
    readonly files?: FileContentCache;
    readonly anchors?: AnchorResultCache;
  } = {},
): AnchorVerifier => {
  const maxFileBytes = options.maxFileBytes ?? ANCHOR_MAX_FILE_BYTES;
  const files = options.files ?? createFileContentCache({ fs, mask: maskCode, maxFileBytes });
  const anchors = options.anchors ?? createAnchorResultCache();
  return (input) =>
    verifyAnchor({
      ...input,
      fs,
      files,
      anchors,
      ...(options.maxFileBytes === undefined ? {} : { maxFileBytes }),
    });
};

/**
 * spec §6.6.4 — 확정(exact/anchored) 시 location.file·line·column 을 resolved* 와 동기화하고
 * 원시 경로는 rawFile 에 보존한다(기존 rawFile 이 있으면 그대로 유지). ambiguous 면 입력 그대로.
 */
export const syncLocationWithVerification = (
  location: SourceLocation,
  verification: SourceAnchorVerification | undefined,
): SourceLocation => {
  if (
    verification === undefined ||
    verification.confidence === 'ambiguous' ||
    verification.resolvedRelativeFile === undefined ||
    verification.resolvedLine === undefined
  ) {
    return location;
  }
  const file = verification.resolvedRelativeFile;
  const rawFile = location.rawFile ?? (file === location.file ? undefined : location.file);
  return {
    ...location,
    file,
    line: verification.resolvedLine,
    column: verification.resolvedColumn ?? location.column,
    ...(rawFile === undefined ? {} : { rawFile }),
  };
};
