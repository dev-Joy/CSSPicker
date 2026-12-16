import type { CodeFingerprint } from '@csspicker/shared';

// FR-06 — 클릭 시점 코드 지문(런타임 해시 클래스 제외 정적 클래스 ≤5, 공백 정규화 텍스트 ≤40자)

const MAX_STATIC_CLASS_TOKENS = 5;
const MAX_TEXT_SNIPPET_LENGTH = 40;
const MAX_TEXT_SCAN_LENGTH = 400;

const HASHED_CLASS_PATTERNS: readonly RegExp[] = [
  /^css-[a-z0-9]+(?:-|$)/, // emotion
  /^sc-/, // styled-components
  /^_[\w-]+_[a-z0-9]{5}(?:_\d+)?$/, // CSS Modules(Vite 기본 `_name_hash_n`)
  /^[A-Za-z][\w-]*_[\w-]+__[\w-]{5}$/, // CSS Modules(Next `Name_cls__hash`)
  /^jsx-\d+$/, // styled-jsx
];

/** 빌드·런타임이 생성한 해시 클래스이면 true(소스에 문자 그대로 존재하지 않음). */
export const isHashedClassToken = (token: string): boolean =>
  HASHED_CLASS_PATTERNS.some((pattern) => pattern.test(token));

export const staticClassTokensOf = (element: Element): string[] =>
  Array.from(element.classList)
    .filter((token) => token.length > 0 && !isHashedClassToken(token))
    .slice(0, MAX_STATIC_CLASS_TOKENS);

/** 텍스트를 읽지 않는 요소: 입력 값·비밀번호·편집 영역·스크립트. */
const TEXT_EXCLUDED_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'SCRIPT', 'STYLE']);

const isTextExcluded = (element: Element): boolean =>
  TEXT_EXCLUDED_TAGS.has(element.tagName.toUpperCase()) ||
  (element.getAttribute('contenteditable') !== null &&
    element.getAttribute('contenteditable') !== 'false');

const collectText = (node: Node, out: string[], budget: { remaining: number }): void => {
  for (const child of Array.from(node.childNodes)) {
    if (budget.remaining <= 0) {
      return;
    }
    if (child.nodeType === 3) {
      const text = child.nodeValue ?? '';
      out.push(text);
      budget.remaining -= text.length;
    } else if (child.nodeType === 1 && !isTextExcluded(child as Element)) {
      collectText(child, out, budget);
    }
  }
};

/** UTF-16 길이 기준 상한(스키마 .max(40))을 지키며 코드 포인트 경계에서 자른다. */
const truncate = (text: string, maxLength: number): string => {
  let result = '';
  for (const codePoint of text) {
    if (result.length + codePoint.length > maxLength) {
      break;
    }
    result += codePoint;
  }
  return result;
};

export const textSnippetOf = (element: Element): string | undefined => {
  if (
    isTextExcluded(element) ||
    element.closest('[contenteditable]:not([contenteditable="false"])')
  ) {
    return undefined;
  }
  const parts: string[] = [];
  collectText(element, parts, { remaining: MAX_TEXT_SCAN_LENGTH });
  const normalized = truncate(
    parts.join(' ').replace(/\s+/g, ' ').trim(),
    MAX_TEXT_SNIPPET_LENGTH,
  ).trim();
  return normalized.length > 0 ? normalized : undefined;
};

export const collectFingerprint = (element: Element, ownerName?: string): CodeFingerprint => {
  const fingerprint: CodeFingerprint = {
    jsxTagHint: element.tagName.toLowerCase(),
    staticClassTokens: staticClassTokensOf(element),
  };
  if (ownerName !== undefined && ownerName.length > 0) {
    fingerprint.ownerComponentName = ownerName;
  }
  const textSnippet = textSnippetOf(element);
  if (textSnippet !== undefined) {
    fingerprint.textSnippet = textSnippet;
  }
  return fingerprint;
};
