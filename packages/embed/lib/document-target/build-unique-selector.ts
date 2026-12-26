import { DOCUMENT_TARGET_LIMITS } from '@csspicker/shared';
import { isHashedClassToken } from '../fingerprint/collect-fingerprint';

// spec §6.1.11 — selector 우선순위: ① 유일 #id ② 정적 class 조합 ③ 조상 경로 + :nth-of-type()

export type UniqueSelectorResult = {
  readonly selector: string;
  readonly unique: boolean;
  readonly matchCount: number;
};

export type BuildUniqueSelectorOptions = {
  /** 경로 후보 최대 세그먼트 수(기본 8). */
  readonly maxSegments?: number;
  /** selector 최대 길이(기본 DOCUMENT_TARGET_LIMITS.selector). */
  readonly maxLength?: number;
  /** 클래스 없이 #id 와 :nth-of-type() 만 쓴다(기본 false). */
  readonly ignoreClasses?: boolean;
};

const DEFAULT_MAX_SEGMENTS = 8;
const MAX_PATH_CLASS_TOKENS = 2;

/** CSS.escape 부재 환경 전용 최소 대체(식별자 외 문자를 \\ 이스케이프, 선두 숫자는 코드 포인트 이스케이프). */
const fallbackEscape = (value: string): string =>
  value
    .replace(/[^\w-]/g, (ch) => `\\${ch}`)
    .replace(/^(-?)(\d)/, (_, dash: string, digit: string) => `${dash}\\3${digit} `);

const escapeIdent = (value: string): string =>
  typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
    ? CSS.escape(value)
    : fallbackEscape(value);

const staticClassTokens = (element: Element): string[] => [
  ...new Set(
    Array.from(element.classList).filter((token) => token.length > 0 && !isHashedClassToken(token)),
  ),
];

const tagOf = (element: Element): string => element.tagName.toLowerCase();

const nthOfTypeSuffix = (element: Element): string => {
  const parent = element.parentElement;
  if (parent === null) {
    return '';
  }
  const sameTag = Array.from(parent.children).filter((child) => child.tagName === element.tagName);
  return sameTag.length >= 2 ? `:nth-of-type(${sameTag.indexOf(element) + 1})` : '';
};

export const buildUniqueSelector = (
  element: Element,
  doc: Document,
  options: BuildUniqueSelectorOptions = {},
): UniqueSelectorResult => {
  const maxSegments = options.maxSegments ?? DEFAULT_MAX_SEGMENTS;
  const maxLength = options.maxLength ?? DOCUMENT_TARGET_LIMITS.selector;
  const classTokensOf = (candidate: Element): string[] =>
    options.ignoreClasses === true ? [] : staticClassTokens(candidate);
  const count = (selector: string): number => {
    try {
      return doc.querySelectorAll(selector).length;
    } catch {
      return 0;
    }
  };
  const uniqueIdSelector = (candidate: Element): string | undefined => {
    if (candidate.id === '') {
      return undefined;
    }
    const selector = `#${escapeIdent(candidate.id)}`;
    return selector.length <= maxLength && count(selector) === 1 ? selector : undefined;
  };

  // ① 유일 id
  const idSelector = uniqueIdSelector(element);
  if (idSelector !== undefined) {
    return { selector: idSelector, unique: true, matchCount: 1 };
  }

  // ② 정적 class 조합
  let last: string | undefined;
  const tokens = classTokensOf(element);
  if (tokens.length > 0) {
    const classSelector = `${tagOf(element)}${tokens.map((t) => `.${escapeIdent(t)}`).join('')}`;
    if (classSelector.length <= maxLength) {
      last = classSelector;
      if (count(classSelector) === 1) {
        return { selector: classSelector, unique: true, matchCount: 1 };
      }
    }
  }

  // ③ 조상 경로 + :nth-of-type()
  const segments: string[] = [];
  let current: Element | null = element;
  while (current !== null && tagOf(current) !== 'html' && segments.length < maxSegments) {
    const ancestorId = current === element ? undefined : uniqueIdSelector(current);
    const segment =
      ancestorId ??
      `${tagOf(current)}${classTokensOf(current)
        .slice(0, MAX_PATH_CLASS_TOKENS)
        .map((t) => `.${escapeIdent(t)}`)
        .join('')}${nthOfTypeSuffix(current)}`;
    const candidate = [segment, ...segments].join(' > ');
    if (candidate.length > maxLength) {
      break;
    }
    segments.unshift(segment);
    last = candidate;
    if (count(candidate) === 1) {
      return { selector: candidate, unique: true, matchCount: 1 };
    }
    if (ancestorId !== undefined || tagOf(current) === 'body') {
      break;
    }
    current = current.parentElement;
  }

  const selector = last ?? tagOf(element);
  return { selector, unique: false, matchCount: count(selector) };
};
