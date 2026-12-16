import { PREVIEW_STYLE_ID } from '@csspicker/shared';
import type { CssRuleLike, OwnerNodeLike, StyleSheetLike } from '../style/detect-style-system';

// 테스트 전용 합성 CSSOM Fixture(AC-11). happy-dom 의 @layer 지원 차이를 피하기 위해 duck type 객체로 구성한다.

export const layerStatement = (...names: string[]): CssRuleLike => ({
  nameList: names,
  cssText: `@layer ${names.join(', ')};`,
});

export const layerBlock = (name: string, rules: CssRuleLike[]): CssRuleLike => ({
  name,
  cssRules: rules,
  cssText: `@layer ${name} { … }`,
});

export const styleRule = (selectorText: string, body = 'color: red;'): CssRuleLike => ({
  selectorText,
  cssText: `${selectorText} { ${body} }`,
});

export const mediaRule = (rules: CssRuleLike[]): CssRuleLike => ({
  cssRules: rules,
  cssText: '@media (min-width: 1px) { … }',
});

export const ownerNode = (attributes: Record<string, string> = {}, id?: string): OwnerNodeLike => ({
  id: id ?? '',
  getAttribute: (name) => attributes[name] ?? null,
  getRootNode: () => ({ nodeType: 9 }),
});

export const sheet = (
  rules: CssRuleLike[],
  owner: OwnerNodeLike | null = ownerNode(),
): StyleSheetLike => ({
  ownerNode: owner,
  cssRules: rules,
});

/** 교차 출처 시트: cssRules 접근 시 SecurityError. */
export const crossOriginSheet = (): StyleSheetLike => ({
  ownerNode: ownerNode(),
  get cssRules(): ArrayLike<CssRuleLike> {
    throw new DOMException('Cannot access rules', 'SecurityError');
  },
});

/** 자기 주입 프리뷰 스타일(<style id="__csspicker_preview__">) — 감지에서 제외되어야 한다. */
export const previewSheet = (): StyleSheetLike =>
  sheet(
    [layerStatement('csspicker-preview'), styleRule('.MuiButton-root', 'color: blue;')],
    ownerNode({}, PREVIEW_STYLE_ID),
  );

/** Shadow DOM Overlay 내부 시트 — 제외 대상. */
export const shadowOverlaySheet = (): StyleSheetLike =>
  sheet([layerStatement('overlay')], {
    id: '',
    getAttribute: () => null,
    getRootNode: () => ({ host: {} }),
  });

export const STYLE_FIXTURES = {
  muiUnlayered: (): StyleSheetLike[] => [
    sheet(
      [styleRule('.css-1x2y3z'), styleRule('.MuiButton-root')],
      ownerNode({ 'data-emotion': 'css' }),
    ),
  ],
  muiLayered: (): StyleSheetLike[] => [
    sheet([layerStatement('mui')]),
    sheet(
      [layerBlock('mui', [styleRule('.MuiButton-root')])],
      ownerNode({ 'data-emotion': 'css' }),
    ),
  ],
  antdLayered: (): StyleSheetLike[] => [
    sheet([layerBlock('antd', [styleRule('.ant-btn')])], ownerNode({ 'data-css-hash': 'x' })),
  ],
  antdUnlayered: (): StyleSheetLike[] => [sheet([styleRule('.ant-btn')])],
  tailwindV3: (): StyleSheetLike[] => [
    sheet([
      styleRule('*, ::before, ::after', '--tw-border-spacing-x: 0;'),
      styleRule('.bg-white', '--tw-bg-opacity: 1;'),
    ]),
  ],
  tailwindV4: (): StyleSheetLike[] => [
    sheet([
      layerStatement('theme', 'base', 'components', 'utilities'),
      layerBlock('utilities', [styleRule('.bg-white', '--tw-bg: 1;')]),
    ]),
  ],
  cssModules: (): StyleSheetLike[] => [sheet([styleRule('._card_1a2b3_1')])],
  plainCss: (): StyleSheetLike[] => [sheet([styleRule('.card'), mediaRule([styleRule('.card')])])],
  /** 레이어 + 레이어 밖 emotion 규칙 → hasUnlayeredConflict. */
  layeredWithUnlayeredLibrary: (): StyleSheetLike[] => [
    sheet([layerStatement('theme', 'base', 'components', 'utilities')]),
    sheet([styleRule('.css-abc123')], ownerNode({ 'data-emotion': 'css' })),
  ],
} as const;
