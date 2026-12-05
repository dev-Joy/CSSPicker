import type { CssRuleLike, StyleSheetLike } from '../style/detect-style-system';
import { isOwnInjectedSheet } from '../main-world/css-variables';
import { FORCE_HOVER_ATTR } from '../constants';

// FR-09·E-02·B-06 — 스타일시트 복제 기반 `:hover` 고정(기본 모드).
// 접근 가능한 document.styleSheets 의 `:hover` 선택자를 `[data-cp-force-hover="true"]` 로 치환해
// 프리뷰 `<style>` 예약 키 `__hover-pin__` 에 주입할 CSS 를 만든다. CORS 시트는 SecurityError 로 건너뛴다.

export { FORCE_HOVER_ATTR };
export const FORCE_HOVER_SELECTOR = `[${FORCE_HOVER_ATTR}="true"]` as const;

export type HoverCloneResult = {
  readonly css: string;
  /** 치환된 `:hover` 규칙 수 */
  readonly cloned: number;
  /** 접근 불가(SecurityError)로 복제하지 못한 시트 수 */
  readonly blocked: number;
};

const MAX_CLONE_RULES = 20_000;

const HOVER_RE = /:hover\b/gi;

const toArray = (rules: ArrayLike<CssRuleLike>): CssRuleLike[] => Array.from(rules);

const headerOf = (cssText: string): string => {
  const open = cssText.indexOf('{');
  return open < 0 ? '' : cssText.slice(0, open).trim();
};

const bodyOf = (cssText: string): string => {
  const open = cssText.indexOf('{');
  const close = cssText.lastIndexOf('}');
  if (open < 0 || close <= open) {
    return '';
  }
  return cssText.slice(open + 1, close).trim();
};

const isGroupRule = (rule: CssRuleLike): boolean => {
  if (rule.cssRules === undefined) {
    return false;
  }
  const cssText = typeof rule.cssText === 'string' ? rule.cssText.trimStart() : '';
  return (
    cssText.startsWith('@media') || cssText.startsWith('@supports') || cssText.startsWith('@layer')
  );
};

const replaceHover = (selectorText: string): string | null => {
  HOVER_RE.lastIndex = 0;
  if (!HOVER_RE.test(selectorText)) {
    return null;
  }
  HOVER_RE.lastIndex = 0;
  return selectorText.replace(HOVER_RE, FORCE_HOVER_SELECTOR);
};

type WalkState = {
  readonly rules: string[];
  cloned: number;
  ruleCount: number;
};

const walkRules = (rules: readonly CssRuleLike[], state: WalkState): void => {
  for (const rule of rules) {
    state.ruleCount += 1;
    if (state.ruleCount > MAX_CLONE_RULES) {
      return;
    }
    if (isGroupRule(rule)) {
      const nested: string[] = [];
      const before = state.cloned;
      const childState: WalkState = { rules: nested, cloned: 0, ruleCount: state.ruleCount };
      walkRules(toArray(rule.cssRules ?? []), childState);
      state.ruleCount = childState.ruleCount;
      if (childState.cloned === 0 || nested.length === 0) {
        continue;
      }
      const header = headerOf(typeof rule.cssText === 'string' ? rule.cssText : '');
      if (header.length === 0) {
        continue;
      }
      state.rules.push(`${header} { ${nested.join(' ')} }`);
      state.cloned = before + childState.cloned;
      continue;
    }
    if (typeof rule.selectorText !== 'string') {
      continue;
    }
    const selector = replaceHover(rule.selectorText);
    if (selector === null) {
      continue;
    }
    const body = bodyOf(typeof rule.cssText === 'string' ? rule.cssText : '');
    if (body.length === 0) {
      continue;
    }
    state.rules.push(`${selector} { ${body} }`);
    state.cloned += 1;
  }
};

const sheetsOf = (doc: Document, sheets?: Iterable<StyleSheetLike>): StyleSheetLike[] => {
  if (sheets !== undefined) {
    return Array.from(sheets);
  }
  try {
    return Array.from(doc.styleSheets as unknown as ArrayLike<StyleSheetLike>);
  } catch {
    return [];
  }
};

/**
 * `:hover` 규칙을 `[data-cp-force-hover="true"]` 로 치환 복제한다.
 * - 자기 프리뷰 `<style>`·Shadow DOM 시트는 제외한다(NFR-04).
 * - 교차 출처 시트(SecurityError)는 `blocked` 로 집계하고 건너뛴다(E-02).
 * - `@media`/`@supports`/`@layer` 그룹 규칙은 재귀 복제한다(레이어 헤더 보존).
 */
export const cloneHoverRules = (
  element: Element | null,
  doc: Document,
  sheets?: Iterable<StyleSheetLike>,
): HoverCloneResult => {
  if (element === null) {
    return { css: '', cloned: 0, blocked: 0 };
  }
  const state: WalkState = { rules: [], cloned: 0, ruleCount: 0 };
  let blocked = 0;

  for (const sheet of sheetsOf(doc, sheets)) {
    if (isOwnInjectedSheet(sheet)) {
      continue;
    }
    let rules: CssRuleLike[];
    try {
      rules = toArray(sheet.cssRules);
    } catch {
      blocked += 1;
      continue;
    }
    walkRules(rules, state);
  }

  return { css: state.rules.join('\n'), cloned: state.cloned, blocked };
};

/** 대상 요소에 `data-cp-force-hover` 를 부여/제거한다(NFR-04). */
export const applyForceHover = (element: Element, enabled: boolean): void => {
  if (enabled) {
    element.setAttribute(FORCE_HOVER_ATTR, 'true');
    return;
  }
  element.removeAttribute(FORCE_HOVER_ATTR);
};

/** 이전 토글의 강제 hover 속성을 모두 제거한다(한 번에 한 대상만 고정). */
export const clearForceHovers = (doc: Document): void => {
  for (const element of Array.from(doc.querySelectorAll(`[${FORCE_HOVER_ATTR}]`))) {
    element.removeAttribute(FORCE_HOVER_ATTR);
  }
};
