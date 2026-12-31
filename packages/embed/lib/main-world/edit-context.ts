import type { ColorScheme, CssVariableEntry } from '@csspicker/shared';
import type { FiberLike } from '../fiber/find-fiber';
import {
  isOwnInjectedSheet,
  sheetsOf,
  type CssRuleLike,
  type StyleSheetLike,
} from '../style/detect-style-system';
import { flexSideOf } from '../layout/resolve-layout';
import type { AuthoredDeclaration, EditContextResult } from '../messages/types';
import { authoredTokenOf, collectCssVariables, readStyleDeclarations } from './css-variables';
import {
  collectMountedInstancesFromRoots,
  countInstancesBySourceKey,
  hostRootsOf,
  nearestComponentOf,
  type MountedInstance,
} from './fiber-tree';
import { collectPortalBoundaries } from './portal';
import { buildUniqueSelector } from '../document-target/build-unique-selector';
import { elementMountTokenOf, sourceKeyOfFiber, typeKeyOf } from './source-key';
import { stampElementToken, stampTargetKeys } from './stamp';
import { collectStyleProps } from './style-props';

// FR-05·FR-09·FR-11·B-02 — MAIN world 편집 컨텍스트 조립.
// viewportWidth·colorScheme·authored(before)·instanceCount·Portal 경계·타깃 토큰을 한 번에 산출한다.

const MAX_AUTHORED_RULES = 20_000;

export type ColorSchemeWindow = {
  readonly innerWidth: number;
  matchMedia?(query: string): { readonly matches: boolean };
};

export type CollectEditContextDeps = {
  readonly doc: Document;
  readonly win: ColorSchemeWindow;
  readonly element: Element;
  readonly fiber: FiberLike | null;
  readonly pickId: string;
  readonly sheets?: Iterable<StyleSheetLike>;
  /** 테스트 주입용. 미지정 시 문서 내 활성 루트를 스캔한다. */
  readonly hostRoots?: readonly FiberLike[];
  /** 테스트 주입용. 미지정 시 `--*` 수집기를 호출한다. */
  readonly variables?: readonly CssVariableEntry[];
};

const computedStyleOf = (doc: Document, element: Element): CSSStyleDeclaration | null => {
  const view = doc.defaultView;
  if (view === null) {
    return null;
  }
  try {
    return view.getComputedStyle(element);
  } catch {
    return null;
  }
};

const computedValueOf = (doc: Document, element: Element, property: string): string => {
  const style = computedStyleOf(doc, element);
  return style === null ? '' : style.getPropertyValue(property);
};

/** E-12 — root font-size(px). strip 단위 파싱 실패·0 이하면 16px 로 폴백한다. */
export const rootFontSizeOf = (doc: Document): number => {
  try {
    const view = doc.defaultView;
    if (view === null) {
      return 16;
    }
    const size = parseFloat(view.getComputedStyle(doc.documentElement).fontSize);
    return Number.isFinite(size) && size > 0 ? size : 16;
  } catch {
    return 16;
  }
};

const isDarkColorSchemeValue = (value: string): boolean => {
  const tokens = value.trim().toLowerCase().split(/\s+/);
  if (tokens[0] === 'dark') {
    return true;
  }
  return tokens[0] === 'only' && tokens[1] === 'dark';
};

/** 4단 판정: html.dark → [data-theme="dark"] → color-scheme → prefers-color-scheme. */
export const detectColorScheme = (doc: Document, win: ColorSchemeWindow): ColorScheme => {
  const html = doc.documentElement;
  if (html.classList.contains('dark')) {
    return 'dark';
  }
  if (html.getAttribute('data-theme') === 'dark') {
    return 'dark';
  }
  if (isDarkColorSchemeValue(computedValueOf(doc, html, 'color-scheme'))) {
    return 'dark';
  }
  try {
    if (win.matchMedia?.('(prefers-color-scheme: dark)').matches === true) {
      return 'dark';
    }
  } catch {
    // matchMedia 미지원 환경은 light 로 둔다.
  }
  return 'light';
};

const matchesElement = (element: Element, selectorText: string): boolean => {
  try {
    return element.matches(selectorText);
  } catch {
    return false;
  }
};

export type CollectAuthoredDeps = {
  readonly doc: Document;
  readonly element: Element;
  readonly sheets?: Iterable<StyleSheetLike>;
  readonly variables: readonly CssVariableEntry[];
};

/** 대상 요소에 선언된 authored 값(원문). 선언이 없으면 빈 배열 — before 는 호출부에서 null 로 해석한다. */
export const collectAuthoredDeclarations = (deps: CollectAuthoredDeps): AuthoredDeclaration[] => {
  const authored = new Map<string, string>();
  let ruleCount = 0;

  const walk = (rules: readonly CssRuleLike[]): void => {
    for (const rule of rules) {
      ruleCount += 1;
      if (ruleCount > MAX_AUTHORED_RULES) {
        return;
      }
      const nested = rule.cssRules;
      if (
        typeof rule.selectorText === 'string' &&
        matchesElement(deps.element, rule.selectorText)
      ) {
        for (const declaration of readStyleDeclarations(rule)) {
          authored.set(declaration.property, declaration.value); // cascade 순서대로 마지막 선언이 유효
        }
      }
      // 부모 style rule 의 선언을 먼저 반영한 뒤 중첩 규칙을 방문한다(CSS nesting).
      if (nested !== undefined && nested.length > 0) {
        walk(Array.from(nested));
      }
    }
  };

  for (const sheet of sheetsOf(deps)) {
    if (isOwnInjectedSheet(sheet)) {
      continue;
    }
    try {
      walk(Array.from(sheet.cssRules));
    } catch {
      // E-02: 교차 출처 시트는 건너뛴다.
    }
  }

  const computedStyle = computedStyleOf(deps.doc, deps.element);

  return Array.from(authored, ([property, before]) => {
    const token = authoredTokenOf(before, deps.variables);
    const beforeComputed = flexSideOf(computedStyle?.getPropertyValue(property) ?? '');
    return token === null
      ? { property, before, beforeComputed }
      : {
          property,
          before,
          beforeComputed,
          matchedToken: token.matchedToken,
          resolvedTokenValue: token.resolvedTokenValue,
        };
  });
};

const collectInstances = (
  roots: readonly FiberLike[],
): { readonly instances: MountedInstance[]; readonly truncated: boolean } =>
  collectMountedInstancesFromRoots(roots);

export const collectEditContext = (deps: CollectEditContextDeps): EditContextResult => {
  const variables =
    deps.variables ??
    collectCssVariables({
      doc: deps.doc,
      element: deps.element,
      ...(deps.sheets === undefined ? {} : { sheets: deps.sheets }),
    });
  const component = nearestComponentOf(deps.fiber);
  const sourceKey = component === null ? null : sourceKeyOfFiber(component);
  const typeKey = component === null ? null : typeKeyOf(component.type);

  const roots = deps.hostRoots ?? hostRootsOf(deps.doc);
  const { instances, truncated } = collectInstances(roots);

  const counted = sourceKey === null ? 0 : countInstancesBySourceKey(instances, sourceKey);
  // 공유 계약 instanceCount 는 min(1) — 0건은 0 이 아니라 null 로 전달해야 스키마 검증을 통과한다.
  const instanceCount = counted === 0 ? null : counted;

  // FR-08 — Pick 간 이전 초안 스탬프를 지우지 않는다. 새 토큰만 추가해 각 초안이 독립적으로
  // 자기 타깃에 매칭된다. 전체 제거는 destroy/해제(NFR-04)에서만 수행한다.
  // sourceKey 가 없어도 typeKey 가 있으면 component(c-) 토큰은 스탬프하고,
  // instance(i-) 토큰이 DOM 에 하나도 찍히지 않았으면 선택한 요소에 폴백 i- 토큰을 찍어
  // instance 스코프 미리보기·AI 컨텍스트 수집이 detached 로 실패하지 않게 한다.
  const stamp =
    sourceKey === null && typeKey === null
      ? { targetKeySet: [] as string[], hasStampedInstance: false }
      : ((): { targetKeySet: string[]; hasStampedInstance: boolean } => {
          const result = stampTargetKeys({ instances, sourceKey, typeKey });
          return {
            targetKeySet: result.targetKeySet,
            hasStampedInstance: result.hasStampedInstance,
          };
        })();

  const targetKeySet = [...stamp.targetKeySet];
  const needsFallbackStamp =
    !stamp.hasStampedInstance &&
    deps.element.isConnected &&
    (deps.fiber !== null || !buildUniqueSelector(deps.element, deps.doc).unique);
  if (needsFallbackStamp) {
    const fallbackToken = elementMountTokenOf(deps.element);
    stampElementToken(deps.element, fallbackToken);
    if (!targetKeySet.includes(fallbackToken)) {
      targetKeySet.push(fallbackToken);
    }
  }

  const portal = collectPortalBoundaries(component ?? deps.fiber);
  const styleProps = collectStyleProps(deps.fiber);

  return {
    pickId: deps.pickId,
    viewportWidth: Math.max(1, Math.trunc(deps.win.innerWidth)),
    colorScheme: detectColorScheme(deps.doc, deps.win),
    rootFontSizePx: rootFontSizeOf(deps.doc),
    cssVariables: [...variables],
    instanceCount,
    instanceCountTruncated: truncated,
    authored: collectAuthoredDeclarations({
      doc: deps.doc,
      element: deps.element,
      ...(deps.sheets === undefined ? {} : { sheets: deps.sheets }),
      variables,
    }),
    portalBoundaryIndexes: portal.boundaryIndexes,
    targetKeySet,
    ...(styleProps === undefined ? {} : { styleProps }),
  };
};
