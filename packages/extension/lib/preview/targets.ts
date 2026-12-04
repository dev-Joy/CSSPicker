import type { ChangeScope } from '@csspicker/shared';
import { MOUNT_ATTRIBUTE } from '../main-world/stamp';
import { PREVIEW_ATTR } from './rule';

// spec §6.3 — scope별 타깃 마킹. MAIN 이 부여한 data-cp-mount 토큰(i-/c-)을 수동 필터로 해석한다.
// `[attr~=]` 셀렉터 엔진 차이를 피하려고 querySelectorAll('[data-cp-mount]') + 토큰 비교를 쓴다.

export type TargetOptions = {
  readonly scope: ChangeScope;
  readonly mountTokens?: readonly string[];
  readonly slotSelector?: string;
};

const tokensOf = (element: Element, attribute: string): string[] =>
  (element.getAttribute(attribute) ?? '').split(/\s+/).filter((token) => token.length > 0);

const writeTokens = (element: Element, attribute: string, tokens: readonly string[]): void => {
  const unique = [...new Set(tokens.filter((token) => token.length > 0))];
  if (unique.length === 0) {
    element.removeAttribute(attribute);
    return;
  }
  element.setAttribute(attribute, unique.join(' '));
};

const mountedElements = (doc: Document): Element[] =>
  Array.from(doc.querySelectorAll(`[${MOUNT_ATTRIBUTE}]`));

const scopeTokens = (tokens: readonly string[], scope: ChangeScope): string[] => {
  if (scope === 'instance') {
    return tokens.filter((token) => token.startsWith('i-'));
  }
  return tokens.filter((token) => token.startsWith('c-'));
};

const selectWithin = (root: Element, selector: string): Element[] => {
  const trimmed = selector.trim();
  if (trimmed.length === 0) {
    return [];
  }
  try {
    const direct = Array.from(root.querySelectorAll(trimmed));
    if (direct.length > 0) {
      return direct;
    }
  } catch {
    // `:scope` 미지원·잘못된 셀렉터는 아래 폴백으로 처리한다.
  }
  const stripped = trimmed.replace(/^:scope\s*>?\s*/, '');
  if (stripped.length === 0) {
    return [];
  }
  const result: Element[] = [];
  const visit = (parent: Element): void => {
    for (const child of Array.from(parent.children)) {
      try {
        if (child.matches(stripped)) {
          result.push(child);
        }
      } catch {
        // 매칭 불가 요소는 건너뛴다.
      }
      visit(child);
    }
  };
  visit(root);
  return result;
};

/**
 * instance: mountTokens 중 i- 토큰을 공유하는 요소 전부(호출부 전체).
 * component: c- 토큰을 공유하는 요소 전부(동일 Fiber type).
 * slot: component 루트 내부에서 slotSelector(`:scope` 상대)에 매칭되는 요소.
 */
export const resolveTargetElements = (doc: Document, options: TargetOptions): Element[] => {
  const wanted = options.mountTokens === undefined ? null : new Set(options.mountTokens);
  if (wanted !== null && wanted.size === 0) {
    return [];
  }
  const scoped = mountedElements(doc).filter((element) => {
    if (wanted === null) {
      return scopeTokens(tokensOf(element, MOUNT_ATTRIBUTE), options.scope).length > 0;
    }
    const tokens = scopeTokens(tokensOf(element, MOUNT_ATTRIBUTE), options.scope);
    return tokens.some((token) => wanted.has(token));
  });

  if (options.scope !== 'slot') {
    return [...new Set(scoped)];
  }
  const slotSelector = options.slotSelector ?? '';
  const result: Element[] = [];
  for (const root of scoped) {
    result.push(...selectWithin(root, slotSelector));
  }
  return [...new Set(result)];
};

/** 대상 요소에 `data-cp-preview~="changeId"` 토큰을 부여하고 부여된 요소 수를 반환한다. */
export const markPreviewElements = (elements: readonly Element[], changeId: string): number => {
  let marked = 0;
  for (const element of new Set(elements)) {
    const tokens = tokensOf(element, PREVIEW_ATTR);
    if (!tokens.includes(changeId)) {
      tokens.push(changeId);
      writeTokens(element, PREVIEW_ATTR, tokens);
    }
    marked += 1;
  }
  return marked;
};

export const clearPreviewMarks = (doc: Document, changeId: string): void => {
  for (const element of Array.from(doc.querySelectorAll(`[${PREVIEW_ATTR}]`))) {
    const tokens = tokensOf(element, PREVIEW_ATTR);
    if (tokens.includes(changeId)) {
      writeTokens(
        element,
        PREVIEW_ATTR,
        tokens.filter((token) => token !== changeId),
      );
    }
  }
};

export const clearAllPreviewMarks = (doc: Document): void => {
  for (const element of Array.from(doc.querySelectorAll(`[${PREVIEW_ATTR}]`))) {
    element.removeAttribute(PREVIEW_ATTR);
  }
};

/** PREVIEW_REKEY — DOM 토큰을 fromId → toId 로 교체한다(중복 토큰 제거). */
export const rekeyPreviewMarks = (doc: Document, fromId: string, toId: string): void => {
  if (fromId === toId) {
    return;
  }
  for (const element of Array.from(doc.querySelectorAll(`[${PREVIEW_ATTR}]`))) {
    const tokens = tokensOf(element, PREVIEW_ATTR);
    if (tokens.includes(fromId)) {
      writeTokens(
        element,
        PREVIEW_ATTR,
        tokens.map((token) => (token === fromId ? toId : token)),
      );
    }
  }
};

export const hasPreviewMark = (doc: Document, changeId: string): boolean =>
  Array.from(doc.querySelectorAll(`[${PREVIEW_ATTR}]`)).some((element) =>
    tokensOf(element, PREVIEW_ATTR).includes(changeId),
  );
