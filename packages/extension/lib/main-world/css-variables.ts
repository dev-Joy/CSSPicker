import { PREVIEW_STYLE_ID, type CssVariableEntry } from '@csspicker/shared';
import type { CssRuleLike, StyleSheetLike } from '../style/detect-style-system';

// FR-11 · A4 — :root/dark-root/조상 `--*` 변수 최대 64개 + `var(--token)` 역추적.
// CORS 시트(SecurityError)·자기 주입 시트는 격리하고, 실패 시 computed style 폴백을 사용한다.

export const MAX_CSS_VARIABLES = 64;
const MAX_SHEET_RULES = 20_000;

export type DeclarationPair = {
  readonly property: string;
  readonly value: string;
};

type StyleDeclarationLike = {
  readonly length: number;
  item(index: number): string | null;
  getPropertyValue(property: string): string;
};

const isStyleDeclarationLike = (value: unknown): value is StyleDeclarationLike =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { length?: unknown }).length === 'number' &&
  typeof (value as { item?: unknown }).item === 'function' &&
  typeof (value as { getPropertyValue?: unknown }).getPropertyValue === 'function';

/** `prop: value; prop2: value2` 본문 파싱(괄호·따옴표 내부 세미콜론은 무시). */
const parseDeclarationText = (cssText: string): DeclarationPair[] => {
  const open = cssText.indexOf('{');
  const close = cssText.lastIndexOf('}');
  if (open < 0 || close <= open) {
    return [];
  }
  const body = cssText.slice(open + 1, close);
  const out: DeclarationPair[] = [];
  let current = '';
  let quote: string | null = null;
  let parenDepth = 0;
  const flush = (): void => {
    const segment = current.trim();
    current = '';
    if (segment.length === 0) {
      return;
    }
    const colon = segment.indexOf(':');
    if (colon <= 0) {
      return;
    }
    const property = segment.slice(0, colon).trim();
    const value = segment.slice(colon + 1).trim();
    if (property.length > 0) {
      out.push({ property, value });
    }
  };
  for (const char of body) {
    if (quote !== null) {
      current += char;
      if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(') {
      parenDepth += 1;
    } else if (char === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
    }
    if (char === ';' && parenDepth === 0) {
      flush();
      continue;
    }
    current += char;
  }
  flush();
  return out;
};

/** CSSRuleLike 의 선언 목록. CSSStyleDeclaration 을 우선 사용하고 실패 시 cssText 를 파싱한다. */
export const readStyleDeclarations = (rule: CssRuleLike): DeclarationPair[] => {
  const style = (rule as { style?: unknown }).style;
  if (isStyleDeclarationLike(style)) {
    const out: DeclarationPair[] = [];
    for (let index = 0; index < style.length; index += 1) {
      const property = style.item(index);
      if (property === null || property.length === 0) {
        continue;
      }
      out.push({ property, value: style.getPropertyValue(property) });
    }
    // 실제 CSSStyleDeclaration 은 빈 선언도 권위 있는 값이다(cssText 폴백은 중첩 규칙을 오파싱).
    return out;
  }
  const cssText = typeof rule.cssText === 'string' ? rule.cssText : '';
  return parseDeclarationText(cssText);
};

export const isOwnInjectedSheet = (sheet: StyleSheetLike): boolean => {
  const owner = sheet.ownerNode;
  if (owner === null || owner === undefined) {
    return false;
  }
  if (owner.id === PREVIEW_STYLE_ID) {
    return true;
  }
  const root = typeof owner.getRootNode === 'function' ? owner.getRootNode() : undefined;
  return typeof root === 'object' && root !== null && 'host' in root;
};

const sheetsOf = (deps: { doc: Document; sheets?: Iterable<StyleSheetLike> }): StyleSheetLike[] => {
  if (deps.sheets !== undefined) {
    return Array.from(deps.sheets);
  }
  try {
    return Array.from(deps.doc.styleSheets as unknown as ArrayLike<StyleSheetLike>);
  } catch {
    return [];
  }
};

const DARK_SELECTOR_RE = /(?:\.dark\b|\[data-theme\s*=\s*["']?dark)/;
const ROOT_SELECTOR_RE = /^(:root|html)\b/;

const scopeOfSelector = (
  selectorText: string,
  element: Element | null,
): CssVariableEntry['scope'] | null => {
  let result: CssVariableEntry['scope'] | null = null;
  for (const raw of selectorText.split(',')) {
    const selector = raw.trim();
    if (selector.length === 0) {
      continue;
    }
    if (ROOT_SELECTOR_RE.test(selector)) {
      if (DARK_SELECTOR_RE.test(selector)) {
        return 'dark-root';
      }
      result = result ?? 'root';
      continue;
    }
    if (element !== null) {
      let matched = false;
      try {
        matched = element.matches(selector);
      } catch {
        matched = false;
      }
      if (!matched) {
        for (let node = element.parentElement; node !== null; node = node.parentElement) {
          try {
            if (node.matches(selector)) {
              matched = true;
              break;
            }
          } catch {
            matched = false;
          }
        }
      }
      if (matched) {
        result = result ?? 'ancestor';
      }
    }
  }
  return result;
};

export type CollectCssVariablesDeps = {
  readonly doc: Document;
  readonly element?: Element | null;
  readonly sheets?: Iterable<StyleSheetLike>;
  readonly max?: number;
};

/** `getComputedStyle(document.documentElement)` 의 `--*` 폴백(교차 출처·규칙 0건 시). */
const computedFallback = (doc: Document, add: (entry: CssVariableEntry) => void): boolean => {
  const view = doc.defaultView;
  if (view === null) {
    return false;
  }
  let style: StyleDeclarationLike;
  try {
    style = view.getComputedStyle(doc.documentElement);
  } catch {
    return false;
  }
  let added = false;
  for (let index = 0; index < style.length; index += 1) {
    const name = style.item(index);
    if (name === null || !name.startsWith('--')) {
      continue;
    }
    add({ name, value: style.getPropertyValue(name), scope: 'root' });
    added = true;
  }
  return added;
};

export const collectCssVariables = (deps: CollectCssVariablesDeps): CssVariableEntry[] => {
  const max = deps.max ?? MAX_CSS_VARIABLES;
  const entries = new Map<string, CssVariableEntry>();
  const add = (entry: CssVariableEntry): void => {
    if (!entry.name.startsWith('--') || entries.size >= max) {
      return;
    }
    entries.set(entry.name, entry);
  };

  let ruleCount = 0;
  let corsSkipped = false;

  const walk = (rules: readonly CssRuleLike[], element: Element | null): void => {
    for (const rule of rules) {
      ruleCount += 1;
      if (ruleCount > MAX_SHEET_RULES || entries.size >= max) {
        return;
      }
      const nested = rule.cssRules;
      if (nested !== undefined) {
        walk(Array.from(nested), element);
        continue;
      }
      if (typeof rule.selectorText !== 'string') {
        continue;
      }
      const scope = scopeOfSelector(rule.selectorText, element);
      if (scope === null) {
        continue;
      }
      for (const declaration of readStyleDeclarations(rule)) {
        if (declaration.property.startsWith('--')) {
          add({ name: declaration.property, value: declaration.value, scope });
        }
      }
    }
  };

  for (const sheet of sheetsOf(deps)) {
    if (isOwnInjectedSheet(sheet)) {
      continue;
    }
    let rules: CssRuleLike[];
    try {
      rules = Array.from(sheet.cssRules);
    } catch {
      corsSkipped = true; // E-02: SecurityError → computed 폴백
      continue;
    }
    walk(rules, deps.element ?? null);
  }

  if (entries.size === 0 || corsSkipped) {
    computedFallback(deps.doc, (entry) => {
      if (!entries.has(entry.name)) {
        add(entry);
      }
    });
  }

  return Array.from(entries.values()).slice(0, max);
};

export type TokenMatch = {
  readonly matchedToken: string;
  readonly resolvedTokenValue: string;
};

const VAR_REFERENCE_RE = /var\(\s*(--[A-Za-z0-9_-]+)\s*\)/;

/** authored 선언 원문이 `var(--x)` 참조일 때만 토큰을 부착한다(리터럴 동등성은 힌트 전용). */
export const authoredTokenOf = (
  value: string,
  variables: readonly CssVariableEntry[],
): TokenMatch | null => {
  const reference = VAR_REFERENCE_RE.exec(value);
  if (reference === null) {
    return null;
  }
  const name = reference[1];
  const entry = variables.find((variable) => variable.name === name);
  return entry === undefined
    ? null
    : { matchedToken: `var(${name})`, resolvedTokenValue: entry.value };
};

/** 선언 값이 기존 토큰(`var(--x)`) 또는 토큰 값과 일치하면 힌트를 만든다. */
export const matchDesignToken = (
  value: string,
  variables: readonly CssVariableEntry[],
): TokenMatch | null => {
  const reference = authoredTokenOf(value, variables);
  if (reference !== null) {
    return reference;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const entry = variables.find((variable) => variable.value.trim() === trimmed);
  return entry === undefined
    ? null
    : { matchedToken: `var(${entry.name})`, resolvedTokenValue: entry.value };
};

/** 편집 패널 토큰 사용 힌트(없으면 null). */
export const tokenHintOf = (value: string, variables: readonly CssVariableEntry[]): string | null =>
  matchDesignToken(value, variables)?.matchedToken ?? null;
