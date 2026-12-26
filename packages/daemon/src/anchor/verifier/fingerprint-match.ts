import type { CodeFingerprint } from '@csspicker/shared';
import { maskRegexLiterals } from './code-mask.js';
import { isJsxPosition, maskJsxText, jsxTagSpans, elementView } from './jsx-tags.js';
import { classNameValues, jsxTextNodes } from './jsx-content.js';

export type Criteria = {
  readonly tag?: RegExp;
  readonly tagName?: string;
  readonly classTokens: readonly RegExp[];
  readonly text?: string;
  readonly owner?: string;
};

export type Match = { readonly line: number; readonly column: number };

export const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizeWhitespace = (value: string): string => value.replace(/\s+/g, ' ').trim();

/** className 토큰 경계(공백·따옴표·중괄호·괄호·쉼표) 기준 전체 일치. */
const classTokenPattern = (token: string): RegExp =>
  new RegExp(`(?<![^\\s"'\`{}(),])${escapeRegExp(token)}(?![^\\s"'\`{}(),])`);

/**
 * ownerComponentName 이 컴포넌트·함수·클래스 선언 컨텍스트에서 확인되는지 판정한다(§6.6.4).
 * 주석·문자열·import·JSX 자식 텍스트(비코드 마스킹)의 등장은 배제한다.
 * `memo(function Button(){…})`·`forwardRef(function Button(){…})` 처럼 래핑된 함수 표현도 인식하도록
 * 라인 시작 한정을 해제하고 식별자 단어 경계만 요구한다(D1 확장). 세미콜론 미사용·데코레이터·ASI
 * 처럼 문장 경계가 모호한 유효 선언도 인정한다.
 */
export const declaresOwner = (maskedCode: string, owner: string): boolean => {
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

export const buildCriteria = (fingerprint: CodeFingerprint | undefined): Criteria => {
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
export const isWeakFingerprint = (criteria: Criteria): boolean =>
  criteria.classTokens.length === 0 && criteria.text === undefined;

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
export const findMatches = (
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
