import {
  PREVIEW_STYLE_ID,
  StyleContextSchema,
  type DetectedStyleSystem,
  type RecommendedEditStrategy,
  type StyleContext,
} from '@csspicker/shared';

// FR-05 — document.styleSheets(@layer 순서) + DOM 클래스/속성 시그니처로 StyleContext 산출.
// happy-dom 등 CSSOM 구현 차이를 피하기 위해 CSSOM 은 duck typing 으로만 읽는다:
//   CSSLayerStatementRule = nameList 보유, CSSLayerBlockRule = name(string) + cssRules 보유.

export type CssRuleLike = {
  readonly nameList?: ArrayLike<string>;
  readonly name?: unknown;
  readonly cssRules?: ArrayLike<CssRuleLike>;
  readonly selectorText?: unknown;
  readonly cssText?: unknown;
};

export type OwnerNodeLike = {
  readonly id?: unknown;
  getAttribute?(name: string): string | null;
  getRootNode?(): unknown;
};

export type StyleSheetLike = {
  readonly ownerNode?: OwnerNodeLike | null;
  /** 교차 출처 시트는 접근 시 SecurityError 를 던질 수 있다(E-05). */
  readonly cssRules: ArrayLike<CssRuleLike>;
};

export type CssLayerScan = {
  /** @layer 선언 순서(첫 등장 순, 중첩은 `parent.child`). */
  readonly layers: string[];
  readonly hasUnlayeredRules: boolean;
  /** 레이어 밖 라이브러리(emotion·MUI·antd 등) 규칙 존재. */
  readonly hasUnlayeredLibraryRules: boolean;
  /** Tailwind 런타임 변수(`--tw-`) 사용 흔적. */
  readonly hasTailwindVars: boolean;
};

const LIBRARY_SELECTOR = /\.(?:Mui[A-Z]|ant-|css-[a-z0-9]|mantine-|chakra-|sc-)/;
const LIBRARY_OWNER_ATTRIBUTES = ['data-emotion', 'data-styled'] as const;

const toArray = <T>(list: ArrayLike<T> | undefined): T[] =>
  list === undefined ? [] : Array.from(list);

/** 자기 주입 프리뷰 스타일·Shadow DOM(Overlay) 내부 시트는 제외한다. */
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

/** 주입된 시트 목록이 있으면 그것을, 없으면 document.styleSheets 를 배열로 반환한다(접근 실패 시 빈 배열). */
export const sheetsOf = (deps: {
  doc: Document;
  sheets?: Iterable<StyleSheetLike>;
}): StyleSheetLike[] => {
  if (deps.sheets !== undefined) {
    return Array.from(deps.sheets);
  }
  try {
    return Array.from(deps.doc.styleSheets as unknown as ArrayLike<StyleSheetLike>);
  } catch {
    return [];
  }
};

const isLibraryOwner = (sheet: StyleSheetLike): boolean => {
  const owner = sheet.ownerNode;
  if (owner === null || owner === undefined || typeof owner.getAttribute !== 'function') {
    return false;
  }
  return LIBRARY_OWNER_ATTRIBUTES.some((name) => owner.getAttribute?.(name) !== null);
};

export const collectCssLayers = (sheets: Iterable<StyleSheetLike>): CssLayerScan => {
  const layers: string[] = [];
  const state = {
    hasUnlayeredRules: false,
    hasUnlayeredLibraryRules: false,
    hasTailwindVars: false,
  };
  const addLayer = (name: string): void => {
    if (name.length > 0 && !layers.includes(name)) {
      layers.push(name);
    }
  };

  const walk = (
    rules: readonly CssRuleLike[],
    layerPrefix: string | null,
    libraryOwner: boolean,
  ): void => {
    for (const rule of rules) {
      const cssText = typeof rule.cssText === 'string' ? rule.cssText : '';
      if (cssText.includes('--tw-')) {
        state.hasTailwindVars = true;
      }
      if (rule.nameList !== undefined) {
        for (const name of toArray(rule.nameList)) {
          addLayer(layerPrefix === null ? name : `${layerPrefix}.${name}`);
        }
        continue;
      }
      if (typeof rule.name === 'string' && rule.cssRules !== undefined) {
        const fullName =
          rule.name.length === 0
            ? layerPrefix
            : layerPrefix === null
              ? rule.name
              : `${layerPrefix}.${rule.name}`;
        if (fullName !== null) {
          addLayer(fullName);
        }
        // 익명 레이어(name '')도 레이어 내부로 취급한다.
        walk(toArray(rule.cssRules), fullName ?? '', libraryOwner);
        continue;
      }
      if (typeof rule.selectorText === 'string') {
        if (layerPrefix === null) {
          state.hasUnlayeredRules = true;
          if (libraryOwner || LIBRARY_SELECTOR.test(rule.selectorText)) {
            state.hasUnlayeredLibraryRules = true;
          }
        }
        continue;
      }
      if (rule.cssRules !== undefined) {
        walk(toArray(rule.cssRules), layerPrefix, libraryOwner); // @media·@supports 등 그룹 규칙
      }
    }
  };

  for (const sheet of sheets) {
    if (isOwnInjectedSheet(sheet)) {
      continue;
    }
    let rules: CssRuleLike[];
    try {
      rules = toArray(sheet.cssRules);
    } catch {
      continue; // CORS SecurityError(E-05) 격리
    }
    walk(rules, null, isLibraryOwner(sheet));
  }
  return { layers, ...state };
};

const MAX_ANCESTOR_SCAN = 4;

const classTokensNear = (element: Element): string[] => {
  const tokens: string[] = [];
  let current: Element | null = element;
  for (let depth = 0; current !== null && depth <= MAX_ANCESTOR_SCAN; depth += 1) {
    tokens.push(...Array.from(current.classList));
    current = current.parentElement;
  }
  return tokens;
};

const hasToken = (tokens: readonly string[], pattern: RegExp): boolean =>
  tokens.some((token) => pattern.test(token));

const CSS_MODULE_CLASS = [/^_[\w-]+_[a-z0-9]{5}(?:_\d+)?$/, /^[A-Za-z][\w-]*_[\w-]+__[\w-]{5}$/];

const hasLayer = (layers: readonly string[], name: string): boolean =>
  layers.some((layer) => layer === name || layer.startsWith(`${name}.`));

const isTailwindV4Layers = (layers: readonly string[]): boolean =>
  hasLayer(layers, 'theme') && hasLayer(layers, 'utilities');

type Detection = { system: DetectedStyleSystem; edit: RecommendedEditStrategy };

const detect = (element: Element, doc: Document, scan: CssLayerScan): Detection => {
  const near = classTokensNear(element);
  const own = Array.from(element.classList);
  const { layers } = scan;

  if (hasToken(near, /^Mui[A-Z]/)) {
    return hasLayer(layers, 'mui')
      ? { system: 'mui-layered', edit: 'css-layer-override' }
      : { system: 'mui-unlayered', edit: 'mui-sx-or-slotprops' }; // E-06: css-layer-override 금지
  }
  if (hasToken(near, /^ant-/)) {
    return hasLayer(layers, 'antd')
      ? { system: 'antd-v5-layered', edit: 'css-layer-override' }
      : { system: 'antd-v5', edit: 'manual-review' };
  }
  if (hasToken(near, /^(?:mantine-|m_[0-9a-f]{6,}$)/)) {
    return { system: 'mantine', edit: 'manual-review' };
  }
  if (hasToken(near, /^chakra-/)) {
    return { system: 'chakra', edit: 'manual-review' };
  }
  if (hasToken(near, /^sc-/) || doc.querySelector('style[data-styled]') !== null) {
    return { system: 'styled-components', edit: 'manual-review' };
  }
  if (own.some((token) => CSS_MODULE_CLASS.some((pattern) => pattern.test(token)))) {
    return { system: 'css-modules', edit: 'css-module-file' };
  }
  const tailwindV4 = isTailwindV4Layers(layers);
  const tailwind = tailwindV4 || scan.hasTailwindVars;
  if (tailwind) {
    if (element.closest('[data-slot]') !== null) {
      return { system: 'shadcn-ui', edit: 'jsx-classname' };
    }
    return tailwindV4
      ? { system: 'tailwind-v4', edit: 'jsx-classname' }
      : { system: 'tailwind-v3', edit: 'jsx-classname' };
  }
  if (own.length > 0 && scan.hasUnlayeredRules) {
    return { system: 'plain-css', edit: 'plain-css-file' };
  }
  return { system: 'unknown', edit: 'manual-review' };
};

export type DetectStyleContextOptions = {
  /** 기본: doc.styleSheets. 테스트는 합성 시트를 주입한다. */
  readonly sheets?: Iterable<StyleSheetLike>;
};

export const detectStyleContext = (
  element: Element,
  doc: Document,
  options: DetectStyleContextOptions = {},
): StyleContext => {
  const sheets = options.sheets ?? (Array.from(doc.styleSheets) as unknown as StyleSheetLike[]);
  const scan = collectCssLayers(sheets);
  const { system, edit } = detect(element, doc, scan);
  return StyleContextSchema.parse({
    detectedSystem: system,
    cssLayers: scan.layers,
    hasUnlayeredConflict: scan.layers.length > 0 && scan.hasUnlayeredLibraryRules,
    recommendedEdit: edit,
  });
};
