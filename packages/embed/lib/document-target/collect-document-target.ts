import {
  DOCUMENT_TARGET_LIMITS,
  DocumentTargetSchema,
  type DocumentTarget,
} from '@csspicker/shared';
import { isHashedClassToken } from '../fingerprint/collect-fingerprint';
import { buildUniqueSelector } from './build-unique-selector';
import { collectStyleRules } from './collect-style-rules';

// spec §6.1.11 — 비React 단일 HTML 문서 좌표. 실패는 undefined(필드 생략)로 흡수해 pick 을 깨지 않는다.

const classTokensOf = (element: Element): string[] =>
  [
    ...new Set(
      Array.from(element.classList).filter(
        (token) =>
          token.length > 0 &&
          token.length <= DOCUMENT_TARGET_LIMITS.classToken &&
          !isHashedClassToken(token),
      ),
    ),
  ].slice(0, DOCUMENT_TARGET_LIMITS.classTokens);

export const collectDocumentTarget = (
  element: Element,
  doc: Document,
): DocumentTarget | undefined => {
  try {
    if (!element.isConnected || element.getRootNode() !== doc) {
      return undefined; // Shadow DOM·분리 요소 미생성
    }
    const { selector, unique, matchCount } = buildUniqueSelector(element, doc);
    const candidate: DocumentTarget = {
      kind: 'single-html',
      documentPath: doc.defaultView?.location.pathname ?? doc.location?.pathname ?? '',
      selector,
      selectorUnique: unique,
      matchCount,
      classTokens: classTokensOf(element),
      styleRules: collectStyleRules(element, doc),
    };
    const parsed = DocumentTargetSchema.safeParse(candidate);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
};
