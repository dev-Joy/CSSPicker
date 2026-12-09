import { afterEach, describe, expect, it } from 'vitest';
import { ownerNode, sheet, styleRule } from '../testing/synthetic-style-sheets';
import { createMountTree, detachMountTree } from '../testing/synthetic-mount-tree';
import { createComponentFiber } from '../testing/synthetic-fiber';
import {
  CATALOG_COMPUTED_PROPERTIES,
  catalogComputedOf,
  collectAuthoredDeclarations,
  collectEditContext,
  detectColorScheme,
  rootFontSizeOf,
} from './edit-context';
import { MOUNT_ATTRIBUTE, clearMountStamps } from './stamp';

const trees: Array<ReturnType<typeof createMountTree>> = [];

afterEach(() => {
  for (const tree of trees) {
    detachMountTree(tree);
    for (const element of tree.elements) {
      element.remove();
    }
  }
  trees.length = 0;
  document.body.innerHTML = '';
  document.documentElement.classList.remove('dark');
  document.documentElement.removeAttribute('data-theme');
});

const createSheets = () => [
  sheet([styleRule(':root', '--primary: #3b82f6; --radius: 8px;')], ownerNode()),
  sheet(
    [styleRule('button.row-button', 'color: rgb(59, 130, 246); background-color: var(--primary);')],
    ownerNode(),
  ),
];

describe('edit context', () => {
  it('collects viewport, color scheme, authored values and instanceCount=20 (AC-05·AC-06)', () => {
    const tree = createMountTree(document, { rows: 20 });
    trees.push(tree);
    const sheets = createSheets();

    const context = collectEditContext({
      doc: document,
      win: { innerWidth: 1280, matchMedia: () => ({ matches: false }) },
      element: tree.targetElement,
      fiber: tree.targetHostFiber,
      pickId: 'pick-1',
      sheets,
    });

    expect(context.pickId).toBe('pick-1');
    expect(context.viewportWidth).toBe(1280);
    expect(context.colorScheme).toBe('light');
    expect(context.instanceCount).toBe(20);
    expect(context.instanceCountTruncated).toBe(false);
    expect(context.portalBoundaryIndexes).toEqual([]);
    expect(context.rootFontSizePx).toBe(16);
    expect(context.targetKeySet).toHaveLength(21);
    expect(context.cssVariables.map((entry) => entry.name)).toEqual(
      expect.arrayContaining(['--primary', '--radius']),
    );

    const color = context.authored.find((entry) => entry.property === 'color');
    expect(color?.before).toBe('rgb(59, 130, 246)');
    const background = context.authored.find((entry) => entry.property === 'background-color');
    expect(background?.matchedToken).toBe('var(--primary)');
    expect(background?.resolvedTokenValue).toBe('#3b82f6');
  });

  it('returns null instanceCount when the source key is unresolved', () => {
    const button = document.createElement('button');
    document.body.append(button);
    const context = collectEditContext({
      doc: document,
      win: { innerWidth: 800 },
      element: button,
      fiber: null,
      pickId: 'pick-2',
      sheets: [],
    });
    expect(context.instanceCount).toBeNull();
    expect(context.targetKeySet).toEqual([]);
    expect(context.viewportWidth).toBe(800);
  });

  it('stamps a component token when only the source key is unresolved (FR-08)', () => {
    const button = document.createElement('button');
    document.body.append(button);
    const context = collectEditContext({
      doc: document,
      win: { innerWidth: 800 },
      element: button,
      fiber: createComponentFiber('NoSource'),
      pickId: 'pick-component',
      sheets: [],
    });
    expect(context.instanceCount).toBeNull();
    expect(context.targetKeySet).toHaveLength(1);
    expect(context.targetKeySet[0]).toMatch(/^c-/);
  });

  it('detects dark mode in the documented 4-step order', () => {
    const win = { innerWidth: 800, matchMedia: () => ({ matches: true }) };
    expect(detectColorScheme(document, win)).toBe('dark');

    document.documentElement.classList.add('dark');
    expect(detectColorScheme(document, { innerWidth: 800 })).toBe('dark');
    document.documentElement.classList.remove('dark');

    document.documentElement.setAttribute('data-theme', 'dark');
    expect(detectColorScheme(document, { innerWidth: 800 })).toBe('dark');
    document.documentElement.removeAttribute('data-theme');

    expect(detectColorScheme(document, { innerWidth: 800 })).toBe('light');
  });

  it('parses the root font-size with a 16px fallback (E-12)', () => {
    const doc = (fontSize: string | null): Document =>
      ({
        documentElement: {},
        defaultView: fontSize === null ? null : { getComputedStyle: () => ({ fontSize }) },
      }) as unknown as Document;

    // 62.5% root 는 10px 로 계산된다.
    expect(rootFontSizeOf(doc('10px'))).toBe(10);
    expect(rootFontSizeOf(doc('0px'))).toBe(16);
    expect(rootFontSizeOf(doc('not-a-size'))).toBe(16);
    expect(rootFontSizeOf(doc(null))).toBe(16);
  });

  it('keeps previous draft mount stamps across picks and clears them on destroy (FR-08·NFR-04)', () => {
    const tree = createMountTree(document, { rows: 2 });
    trees.push(tree);
    const stale = document.createElement('div');
    stale.setAttribute(MOUNT_ATTRIBUTE, 'i-old c-old');
    document.body.append(stale);

    collectEditContext({
      doc: document,
      win: { innerWidth: 800 },
      element: tree.targetElement,
      fiber: tree.targetHostFiber,
      pickId: 'pick-3',
      sheets: [],
    });

    // 이전 초안 토큰은 유지되어야 각 초안 프리뷰가 독립적으로 매칭된다.
    expect(stale.getAttribute(MOUNT_ATTRIBUTE)).toBe('i-old c-old');
    expect(tree.targetElement.getAttribute(MOUNT_ATTRIBUTE)).toContain('i-');

    // destroy/해제 시에만 전체 제거한다.
    clearMountStamps(document);
    expect(stale.hasAttribute(MOUNT_ATTRIBUTE)).toBe(false);
    expect(tree.targetElement.hasAttribute(MOUNT_ATTRIBUTE)).toBe(false);
  });

  it('skips own preview stylesheets in authored collection', () => {
    const button = document.createElement('button');
    document.body.append(button);
    const authored = collectAuthoredDeclarations({
      doc: document,
      element: button,
      sheets: [
        sheet([styleRule('button', 'color: red;')], ownerNode({}, '__csspicker_preview__')),
        sheet([styleRule('button', 'padding: 4px;')], ownerNode()),
      ],
      variables: [],
    });
    expect(authored.map((entry) => entry.property)).toEqual(['padding']);
  });

  it('collects parent declarations and nested child declarations in source order', () => {
    const button = document.createElement('button');
    document.body.append(button);
    const nestedChild = styleRule('button', 'color: blue;');
    const parentStyleRule = {
      ...styleRule('button', 'color: red; background-color: white;'),
      cssRules: [nestedChild],
    };

    const authored = collectAuthoredDeclarations({
      doc: document,
      element: button,
      sheets: [sheet([parentStyleRule], ownerNode())],
      variables: [],
    });

    expect(authored.map((entry) => entry.property)).toEqual(['color', 'background-color']);
    expect(authored.find((entry) => entry.property === 'color')?.before).toBe('blue');
    expect(authored.find((entry) => entry.property === 'background-color')?.before).toBe('white');
  });

  it('does not parse cssText for a matching parent with only nested rules', () => {
    const button = document.createElement('button');
    document.body.append(button);
    const emptyStyle = {
      length: 0,
      item: () => null,
      getPropertyValue: () => '',
    };
    const parentStyleRule = {
      selectorText: 'button',
      cssText: 'button { & .nested { color: rgba(0, 0, 0, 0.1); } }',
      style: emptyStyle,
      cssRules: [styleRule('button', 'color: blue;')],
    };

    const authored = collectAuthoredDeclarations({
      doc: document,
      element: button,
      sheets: [sheet([parentStyleRule], ownerNode())],
      variables: [],
    });

    expect(authored.map((entry) => entry.property)).toEqual(['color']);
    expect(authored[0]?.before).toBe('blue');
    expect(
      authored.every((entry) => !entry.property.includes('{') && !entry.property.includes('&')),
    ).toBe(true);
  });

  it('still reads declarations when CSSStyleRule exposes an empty cssRules (CSS nesting)', () => {
    const button = document.createElement('button');
    button.className = 'token-cta';
    document.body.append(button);
    const nestedStyleRule = {
      ...styleRule('button.token-cta', 'background-color: var(--primary);'),
      cssRules: [],
    };

    const authored = collectAuthoredDeclarations({
      doc: document,
      element: button,
      sheets: [sheet([nestedStyleRule], ownerNode())],
      variables: [],
    });

    expect(authored).toEqual([
      {
        property: 'background-color',
        before: 'var(--primary)',
        beforeComputed: expect.any(String),
      },
    ]);
  });

  it('collects the catalog computed properties for Playground initial values (INT-20261209-152451)', () => {
    const card = document.createElement('div');
    card.style.width = '430px';
    card.style.height = '40px';
    card.style.paddingTop = '38px';
    card.style.marginBottom = '25px';
    card.style.border = '1px solid rgb(0, 0, 0)';
    card.style.borderRadius = '20px';
    card.style.boxShadow = '0 20px 48px -8px rgba(15,23,42,0.22)';
    document.body.append(card);

    const context = collectEditContext({
      doc: document,
      win: { innerWidth: 1280 },
      element: card,
      fiber: null,
      pickId: 'pick-catalog',
      sheets: [],
    });

    expect(CATALOG_COMPUTED_PROPERTIES).toEqual([
      'width',
      'height',
      'padding-top',
      'margin-bottom',
      'border-top-width',
      'border-top-left-radius',
      'box-shadow',
    ]);
    expect(context.catalogComputed?.['width']).toBe('430px');
    expect(context.catalogComputed?.['height']).toBe('40px');
    expect(context.catalogComputed?.['padding-top']).toBe('38px');
    expect(context.catalogComputed?.['margin-bottom']).toBe('25px');
    expect(context.catalogComputed?.['border-top-width']).toBe('1px');
    expect(context.catalogComputed?.['border-top-left-radius']).toBe('20px');
    expect(context.catalogComputed?.['box-shadow']).toContain('rgba');
  });

  it('omits catalog computed values when there is no default view', () => {
    const doc = { defaultView: null } as unknown as Document;
    expect(catalogComputedOf(doc, document.createElement('div'))).toEqual({});
  });
});
