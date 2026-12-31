import { afterEach, describe, expect, it } from 'vitest';
import { ownerNode, sheet, styleRule } from '../testing/synthetic-style-sheets';
import { createMountTree, detachMountTree } from '../testing/synthetic-mount-tree';
import { createComponentFiber } from '../testing/synthetic-fiber';
import {
  collectAuthoredDeclarations,
  collectEditContext,
  detectColorScheme,
  rootFontSizeOf,
} from './edit-context';
import { resolveSingleTarget } from '../preview/inline-style';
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
  it('flow-end 로 읽히는 계산값을 flex-end 로 보관한다', () => {
    document.body.innerHTML = '<p class="end" style="align-items: flow-end"></p>';
    const element = document.body.children[0] as Element;
    const sheets = [sheet([styleRule('.end', 'align-items: flex-end;')], ownerNode())];
    expect(
      collectAuthoredDeclarations({ doc: document, element, sheets, variables: [] }),
    ).toContainEqual(
      expect.objectContaining({ property: 'align-items', beforeComputed: 'flex-end' }),
    );
  });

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

  it('returns null instanceCount without mutating DOM when fiber is absent and selector is unique', () => {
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
    expect(button.getAttribute(MOUNT_ATTRIBUTE)).toBeNull();
    expect(context.viewportWidth).toBe(800);
  });

  it('stamps a fallback instance token when fiber is absent and selector is not unique', () => {
    // 9단계 이상 중첩된 동일 구조에서 buildUniqueSelector(maxSegments=8)가 unique=false 를 반환하는 경우
    const buildDeep = (): HTMLSpanElement => {
      let parent: HTMLElement = document.body;
      for (let depth = 0; depth < 9; depth += 1) {
        const box = document.createElement('div');
        parent.append(box);
        parent = box;
      }
      const leaf = document.createElement('span');
      parent.append(leaf);
      return leaf;
    };
    const first = buildDeep();
    buildDeep();

    const context = collectEditContext({
      doc: document,
      win: { innerWidth: 800 },
      element: first,
      fiber: null,
      pickId: 'pick-deep',
      sheets: [],
    });
    expect(context.targetKeySet).toHaveLength(1);
    expect(context.targetKeySet[0]).toMatch(/^i-/);
    expect(
      resolveSingleTarget(document, {
        target: { scope: 'instance', mountTokens: context.targetKeySet },
      }),
    ).toBe(first);

    first.remove();
    expect(
      resolveSingleTarget(document, {
        target: { scope: 'instance', mountTokens: context.targetKeySet },
      }),
    ).toBe('detached');
  });

  it('stamps component and fallback instance tokens when only the source key is unresolved (FR-08)', () => {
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
    expect(context.targetKeySet).toHaveLength(2);
    expect(context.targetKeySet.some((token) => token.startsWith('c-'))).toBe(true);
    const instanceToken = context.targetKeySet.find((token) => token.startsWith('i-'));
    expect(instanceToken).toBeDefined();
    expect(button.getAttribute(MOUNT_ATTRIBUTE)).toContain(instanceToken ?? '');
    expect(
      resolveSingleTarget(document, {
        target: { scope: 'instance', mountTokens: context.targetKeySet },
      }),
    ).toBe(button);
  });

  it('does not stamp a fallback token when the element is already detached', () => {
    const detached = document.createElement('button');
    const context = collectEditContext({
      doc: document,
      win: { innerWidth: 800 },
      element: detached,
      fiber: null,
      pickId: 'pick-detached',
      sheets: [],
    });
    expect(context.targetKeySet).toEqual([]);
    expect(detached.getAttribute(MOUNT_ATTRIBUTE)).toBeNull();
  });

  it('attaches styleProps from the fiber and omits the key when absent (INT-20261211-140650 AC-4)', () => {
    const button = document.createElement('button');
    document.body.append(button);
    const fiber = createComponentFiber('Button');
    fiber.memoizedProps = { variant: 'outlined', size: 'small', sx: { p: 2 }, onClick: () => 0 };
    const base = { doc: document, win: { innerWidth: 800 }, element: button, sheets: [] };
    const withProps = collectEditContext({ ...base, fiber, pickId: 'pick-style' });
    expect(withProps.styleProps).toEqual({
      componentName: 'Button',
      variant: 'outlined',
      size: 'small',
      sx: { p: 2 },
    });
    const noFiber = collectEditContext({ ...base, fiber: null, pickId: 'pick-none' });
    expect('styleProps' in noFiber).toBe(false);
    const noKeys = collectEditContext({
      ...base,
      fiber: createComponentFiber('Plain'),
      pickId: 'pick-plain',
    });
    expect('styleProps' in noKeys).toBe(false);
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
});
