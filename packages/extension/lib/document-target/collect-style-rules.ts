import {
  DOCUMENT_TARGET_LIMITS,
  PREVIEW_STYLE_ID,
  type DocumentStyleRule,
} from '@csspicker/shared';

// spec §6.1.11 — 원본 HTML <style> 규칙 수집(<link> 제외, grouping rule 1단계, 상한 절단)

/**
 * Tailwind 런타임 주입 <style> 배너. v4(`/*! tailwindcss v4… | MIT License`)와
 * v3 Play CDN preflight(`/* ! tailwindcss v3…`)를 모두 판별한다.
 * 실측(2026-12-11): v4 `@tailwindcss/browser` 는 배너가 선두, v3 Play CDN 은 `*, ::before` 변수 블록 뒤(약 2.2KB 지점)에
 * 배너가 오므로 선두 일부가 아닌 전체 텍스트를 검사한다.
 */
export const TAILWIND_RUNTIME_BANNER = /\/\*\s*!\s*tailwindcss v\d+\.\d+\.\d+\s*\|\s*MIT License/i;

const isInShadowRoot = (element: Element): boolean => {
  const root = element.getRootNode();
  return root.nodeType === 11 && 'host' in root;
};

/** 원본 HTML 에 없는 런타임 주입 <style>(자기 프리뷰·Shadow DOM·Tailwind CDN)이면 true. */
export const isRuntimeInjectedStyle = (style: Element): boolean =>
  style.id === PREVIEW_STYLE_ID ||
  isInShadowRoot(style) ||
  TAILWIND_RUNTIME_BANNER.test(style.textContent ?? '');

/** styleIndex 기준 목록 — 런타임 주입분을 제외한 문서 순서의 <style>. */
export const sourceStyleElements = (doc: Document): HTMLStyleElement[] =>
  Array.from(doc.querySelectorAll('style')).filter((style) => !isRuntimeInjectedStyle(style));

/** `;` 로 선언을 분리한다(따옴표·괄호 안의 `;` 무시). */
const splitDeclarations = (cssText: string): string[] => {
  const out: string[] = [];
  let depth = 0;
  let quote: string | undefined;
  let start = 0;
  for (let i = 0; i < cssText.length; i += 1) {
    const ch = cssText[i];
    if (quote !== undefined) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === quote) {
        quote = undefined;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth = Math.max(0, depth - 1);
    } else if (ch === ';' && depth === 0) {
      out.push(cssText.slice(start, i));
      start = i + 1;
    }
  }
  out.push(cssText.slice(start));
  return out;
};

const declarationTextOf = (rule: CSSRule): string => {
  const style = (rule as Partial<CSSStyleRule>).style;
  if (style !== undefined && typeof style.cssText === 'string') {
    return style.cssText;
  }
  const open = rule.cssText.indexOf('{');
  const close = rule.cssText.lastIndexOf('}');
  return open >= 0 && close > open ? rule.cssText.slice(open + 1, close) : '';
};

const declarationsOf = (rule: CSSRule): string[] =>
  splitDeclarations(declarationTextOf(rule))
    .map((declaration) => declaration.trim())
    .filter(
      (declaration) =>
        declaration.length > 0 && declaration.length <= DOCUMENT_TARGET_LIMITS.declaration,
    )
    .slice(0, DOCUMENT_TARGET_LIMITS.declarations);

const rulesOf = (container: { readonly cssRules: CSSRuleList }): CSSRule[] | undefined => {
  try {
    return Array.from(container.cssRules);
  } catch {
    return undefined; // SecurityError 등 접근 불가 시트 무시
  }
};

const matches = (element: Element, selectorText: string): boolean => {
  try {
    return element.matches(selectorText);
  } catch {
    return false;
  }
};

/** 선택 요소에 매칭되는 원본 <style> 규칙(최대 DOCUMENT_TARGET_LIMITS.styleRules). `:hover` 등 상태 규칙은 미수집. */
export const collectStyleRules = (element: Element, doc: Document): DocumentStyleRule[] => {
  const out: DocumentStyleRule[] = [];
  const visit = (rules: readonly CSSRule[], styleIndex: number, depth: number): void => {
    for (const rule of rules) {
      if (out.length >= DOCUMENT_TARGET_LIMITS.styleRules) {
        return;
      }
      const selectorText = (rule as Partial<CSSStyleRule>).selectorText;
      if (typeof selectorText === 'string') {
        if (
          selectorText.length > 0 &&
          selectorText.length <= DOCUMENT_TARGET_LIMITS.selectorText &&
          matches(element, selectorText)
        ) {
          out.push({ styleIndex, selectorText, declarations: declarationsOf(rule) });
        }
        continue;
      }
      if (depth === 0 && 'cssRules' in rule) {
        const nested = rulesOf(rule as CSSGroupingRule);
        if (nested !== undefined) {
          visit(nested, styleIndex, depth + 1);
        }
      }
    }
  };
  sourceStyleElements(doc).forEach((styleElement, styleIndex) => {
    if (out.length >= DOCUMENT_TARGET_LIMITS.styleRules) {
      return;
    }
    const sheet = styleElement.sheet;
    if (sheet === null) {
      return;
    }
    const rules = rulesOf(sheet);
    if (rules !== undefined) {
      visit(rules, styleIndex, 0);
    }
  });
  return out;
};
