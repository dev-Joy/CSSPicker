import { afterEach, describe, expect, it } from 'vitest';
import { ownerNode, sheet, styleRule } from '../testing/synthetic-style-sheets';
import { createMountTree, detachMountTree } from '../testing/synthetic-mount-tree';
import { collectEditContext, collectAuthoredDeclarations, detectColorScheme } from './edit-context';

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
});
