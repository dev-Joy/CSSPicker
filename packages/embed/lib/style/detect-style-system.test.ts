import { StyleContextSchema } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  STYLE_FIXTURES,
  crossOriginSheet,
  layerStatement,
  previewSheet,
  shadowOverlaySheet,
  sheet,
} from '../testing/synthetic-style-sheets';
import { collectCssLayers, detectStyleContext, type StyleSheetLike } from './detect-style-system';

afterEach(() => {
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

const target = (html: string): Element => {
  document.body.innerHTML = html;
  const found = document.querySelector('[data-target]');
  if (found === null) {
    throw new Error('no target');
  }
  return found;
};

const detect = (html: string, sheets: StyleSheetLike[]) =>
  detectStyleContext(target(html), document, { sheets });

describe('detectStyleContext', () => {
  it.each([
    [
      'MUI v5/v6 unlayered',
      '<button data-target class="MuiButton-root css-1x2y3z">b</button>',
      STYLE_FIXTURES.muiUnlayered(),
      'mui-unlayered',
      'mui-sx-or-slotprops',
    ],
    [
      'MUI v6.4+/v7 enableCssLayer',
      '<button data-target class="MuiButton-root">b</button>',
      STYLE_FIXTURES.muiLayered(),
      'mui-layered',
      'css-layer-override',
    ],
    [
      'AntD v5 StyleProvider layer',
      '<button data-target class="ant-btn">b</button>',
      STYLE_FIXTURES.antdLayered(),
      'antd-v5-layered',
      'css-layer-override',
    ],
    [
      'AntD v5 unlayered',
      '<button data-target class="ant-btn">b</button>',
      STYLE_FIXTURES.antdUnlayered(),
      'antd-v5',
      'manual-review',
    ],
    [
      'shadcn/ui Tailwind v3',
      '<div data-slot="card"><span data-target class="p-2">t</span></div>',
      STYLE_FIXTURES.tailwindV3(),
      'shadcn-ui',
      'jsx-classname',
    ],
    [
      'shadcn/ui Tailwind v4',
      '<button data-target data-slot="button" class="px-2">b</button>',
      STYLE_FIXTURES.tailwindV4(),
      'shadcn-ui',
      'jsx-classname',
    ],
    [
      'Tailwind v3',
      '<div data-target class="bg-white">t</div>',
      STYLE_FIXTURES.tailwindV3(),
      'tailwind-v3',
      'jsx-classname',
    ],
    [
      'Tailwind v4',
      '<div data-target class="bg-white">t</div>',
      STYLE_FIXTURES.tailwindV4(),
      'tailwind-v4',
      'jsx-classname',
    ],
    [
      'CSS Modules',
      '<div data-target class="_card_1a2b3_1">t</div>',
      STYLE_FIXTURES.cssModules(),
      'css-modules',
      'css-module-file',
    ],
    [
      'Plain CSS',
      '<div data-target class="card">t</div>',
      STYLE_FIXTURES.plainCss(),
      'plain-css',
      'plain-css-file',
    ],
    [
      'Mantine',
      '<div data-target class="mantine-Button-root">t</div>',
      [],
      'mantine',
      'manual-review',
    ],
    ['Chakra', '<div data-target class="chakra-button">t</div>', [], 'chakra', 'manual-review'],
    [
      'Styled-Components',
      '<div data-target class="sc-abc kXyZ">t</div>',
      [],
      'styled-components',
      'manual-review',
    ],
    ['unknown', '<div data-target>t</div>', [], 'unknown', 'manual-review'],
  ] as const)('%s', (_label, html, sheets, system, edit) => {
    const context = detect(html, [...sheets]);
    expect(context.detectedSystem).toBe(system);
    expect(context.recommendedEdit).toBe(edit);
    expect(StyleContextSchema.safeParse(context).success).toBe(true);
  });

  it('never recommends css-layer-override for unlayered MUI (E-06)', () => {
    const context = detect('<button data-target class="MuiButton-root">b</button>', [
      ...STYLE_FIXTURES.tailwindV4(),
      ...STYLE_FIXTURES.muiUnlayered(),
    ]);
    expect(context.detectedSystem).toBe('mui-unlayered');
    expect(context.recommendedEdit).toBe('mui-sx-or-slotprops');
  });

  it('flags hasUnlayeredConflict when layers coexist with unlayered library CSS', () => {
    const context = detect(
      '<div data-target class="bg-white">t</div>',
      STYLE_FIXTURES.layeredWithUnlayeredLibrary(),
    );
    expect(context.cssLayers).toEqual(['theme', 'base', 'components', 'utilities']);
    expect(context.hasUnlayeredConflict).toBe(true);
  });

  it('detects styled-components via style[data-styled] in the document', () => {
    document.head.innerHTML = '<style data-styled="active"></style>';
    const context = detectStyleContext(target('<div data-target class="x">t</div>'), document, {
      sheets: [],
    });
    expect(context.detectedSystem).toBe('styled-components');
  });
});

describe('collectCssLayers', () => {
  it('excludes own preview style, Shadow DOM overlay sheets and isolates SecurityError (E-05)', () => {
    const scan = collectCssLayers([
      previewSheet(),
      shadowOverlaySheet(),
      crossOriginSheet(),
      sheet([layerStatement('reset', 'app')]),
    ]);
    expect(scan.layers).toEqual(['reset', 'app']);
    expect(scan.hasUnlayeredRules).toBe(false);
    expect(scan.hasUnlayeredLibraryRules).toBe(false);
  });

  it('names nested layer blocks parent.child and keeps first-appearance order', () => {
    const scan = collectCssLayers([
      sheet([
        layerStatement('a'),
        { name: 'b', cssRules: [{ name: 'c', cssRules: [] }] },
        layerStatement('a', 'd'),
      ]),
    ]);
    expect(scan.layers).toEqual(['a', 'b', 'b.c', 'd']);
  });

  it('reads real document.styleSheets by default without throwing', () => {
    document.head.innerHTML = '<style>.card { color: red; }</style>';
    const context = detectStyleContext(target('<div data-target class="card">t</div>'), document);
    expect(StyleContextSchema.safeParse(context).success).toBe(true);
  });
});
