import type { DocumentTarget } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LayoutIntent } from '../layout/layout-intent';
import {
  applyInlineStylePreview,
  clearInlineStylePreview,
  isInlinePreviewActive,
  type InlineStyleApplyInput,
  withoutPreview,
  readLayoutState,
} from './inline-style';

const documentTargetOf = (overrides: Partial<DocumentTarget> = {}): DocumentTarget => ({
  kind: 'single-html',
  documentPath: '/index.html',
  selector: '#target',
  selectorUnique: true,
  matchCount: 1,
  classTokens: [],
  styleRules: [],
  ...overrides,
});

const createMountElement = (tokens: string, id?: string): HTMLElement => {
  const element = document.createElement('div');
  element.setAttribute('data-cp-mount', tokens);
  if (id !== undefined) {
    element.id = id;
  }
  document.body.append(element);
  return element;
};

const apply = (
  elementTokens: string[],
  declarations: InlineStyleApplyInput['declarations'],
  overrides: Partial<InlineStyleApplyInput> = {},
) =>
  applyInlineStylePreview(document, {
    changeId: 'change-1',
    declarations,
    target: { scope: 'instance', mountTokens: elementTokens },
    ...overrides,
  });

afterEach(() => {
  clearInlineStylePreview(document);
  document.body.innerHTML = '';
});

describe('inline-style preview (INT-20261218-123839 AC-05~AC-07)', () => {
  it('applies declarations to exactly one matched element with important priority (AC-05)', () => {
    const target = createMountElement('i-1', 'target');
    const other = createMountElement('i-2', 'other');
    other.className = target.className || 'same-class';
    const previewStyle = document.createElement('style');
    previewStyle.id = '__csspicker_preview__';
    previewStyle.textContent = '.existing { color: blue; }';
    document.head.append(previewStyle);

    const result = apply(
      ['i-1'],
      [
        { property: 'background-color', value: 'tomato' },
        { property: 'border-radius', value: '8px' },
      ],
    );

    expect(result).toEqual({ applied: true, appliedCount: 2 });
    expect(target.style.getPropertyValue('background-color')).toBe('tomato');
    expect(target.style.getPropertyValue('border-radius')).toBe('8px');
    expect(target.style.getPropertyPriority('border-radius')).toBe('important');
    expect(other.getAttribute('style')).toBeNull();
    expect(previewStyle.textContent).toBe('.existing { color: blue; }');
    previewStyle.remove();
  });

  it('returns detached/ambiguous without touching the DOM (AC-05)', () => {
    const detached = apply(['i-missing'], [{ property: 'color', value: 'red' }]);
    expect(detached).toEqual({ applied: false, appliedCount: 0, reason: 'detached' });

    const first = createMountElement('i-dup');
    const second = createMountElement('i-dup');
    const ambiguous = apply(['i-dup'], [{ property: 'color', value: 'red' }]);
    expect(ambiguous).toEqual({ applied: false, appliedCount: 0, reason: 'ambiguous' });
    expect(first.getAttribute('style')).toBeNull();
    expect(second.getAttribute('style')).toBeNull();
  });

  it('prefers a unique documentTarget selector match', () => {
    const mounted = createMountElement('i-1');
    const special = createMountElement('i-2', 'target');
    const result = apply(['i-1'], [{ property: 'color', value: 'red' }], {
      documentTarget: documentTargetOf(),
    });
    expect(result).toEqual({ applied: true, appliedCount: 1 });
    expect(mounted.getAttribute('style')).toBeNull();
    expect(special.style.getPropertyValue('color')).toBe('red');
  });

  it('falls back to PreviewTargets when documentTarget is not unique', () => {
    const mounted = createMountElement('i-1', 'target');
    const result = apply(['i-1'], [{ property: 'color', value: 'red' }], {
      documentTarget: documentTargetOf({ selectorUnique: false }),
    });
    expect(result.applied).toBe(true);
    expect(mounted.style.getPropertyValue('color')).toBe('red');
  });

  it('rejects unsupported target elements', () => {
    const element = createMountElement('i-1');
    Object.defineProperty(element, 'style', { value: undefined, configurable: true });
    expect(apply(['i-1'], [{ property: 'color', value: 'red' }])).toEqual({
      applied: false,
      appliedCount: 0,
      reason: 'unsupported-target',
    });
  });

  it('defensively rejects unsafe or disallowed declarations (FR-02·AC-03)', () => {
    const element = createMountElement('i-1');
    expect(apply(['i-1'], [{ property: 'position', value: 'absolute' }])).toEqual({
      applied: false,
      appliedCount: 0,
      reason: 'safety-rejected',
    });
    expect(apply(['i-1'], [{ property: 'color', value: 'red; background: blue' }])).toEqual({
      applied: false,
      appliedCount: 0,
      reason: 'safety-rejected',
    });
    expect(apply(['i-1'], [{ property: 'background-color', value: 'url(x)' }])).toEqual({
      applied: false,
      appliedCount: 0,
      reason: 'safety-rejected',
    });
    expect(element.getAttribute('style')).toBeNull();
  });

  it('restores original values, priorities and preserves unrelated declarations (AC-06)', () => {
    const element = createMountElement('i-1');
    element.style.setProperty('color', 'red', 'important');
    element.style.setProperty('padding', '2px');

    const result = apply(
      ['i-1'],
      [
        { property: 'color', value: 'blue' },
        { property: 'border-radius', value: '8px' },
      ],
    );
    expect(result.applied).toBe(true);
    expect(element.style.getPropertyValue('color')).toBe('blue');
    element.style.setProperty('margin', '9px');

    clearInlineStylePreview(document, 'change-1');
    expect(element.style.getPropertyValue('color')).toBe('red');
    expect(element.style.getPropertyPriority('color')).toBe('important');
    expect(element.style.getPropertyValue('padding')).toBe('2px');
    expect(element.style.getPropertyValue('margin')).toBe('9px');
    expect(element.style.getPropertyValue('border-radius')).toBe('');
  });

  it('removes the style attribute when it did not exist originally (AC-06)', () => {
    const element = createMountElement('i-1');
    apply(['i-1'], [{ property: 'background-color', value: 'tomato' }]);
    expect(element.getAttribute('style')).not.toBeNull();
    clearInlineStylePreview(document);
    expect(element.hasAttribute('style')).toBe(false);
  });

  it('does not recapture its own applied value on reapply and restores previous before replacing (AC-06)', () => {
    const element = createMountElement('i-1');
    apply(['i-1'], [{ property: 'background-color', value: 'tomato' }], { changeId: 'a' });
    const beforeSecond = element.getAttribute('style');
    expect(beforeSecond).not.toBeNull();

    apply(['i-1'], [{ property: 'background-color', value: 'blue' }], { changeId: 'b' });
    expect(element.style.getPropertyValue('background-color')).toBe('blue');
    clearInlineStylePreview(document, 'b');
    expect(element.hasAttribute('style')).toBe(false);
  });

  it('ignores mismatched or duplicate clears and restores disconnected nodes (spec §7)', () => {
    const element = createMountElement('i-1');
    apply(['i-1'], [{ property: 'color', value: 'red' }], { changeId: 'a' });
    clearInlineStylePreview(document, 'other');
    expect(element.style.getPropertyValue('color')).toBe('red');
    clearInlineStylePreview(document, 'a');
    expect(() => clearInlineStylePreview(document, 'a')).not.toThrow();
    expect(() => clearInlineStylePreview(document)).not.toThrow();

    const removed = createMountElement('i-2');
    apply(['i-2'], [{ property: 'color', value: 'green' }], { changeId: 'c' });
    removed.remove();
    clearInlineStylePreview(document);
    expect(removed.hasAttribute('style')).toBe(false);
    expect(() => clearInlineStylePreview(document)).not.toThrow();
  });

  it('treats duplicate properties as last-wins and empty declarations as no-op', () => {
    const element = createMountElement('i-1');
    const result = apply(
      ['i-1'],
      [
        { property: 'color', value: 'red' },
        { property: 'color', value: 'blue' },
      ],
    );
    expect(result).toEqual({ applied: true, appliedCount: 1 });
    expect(element.style.getPropertyValue('color')).toBe('blue');

    clearInlineStylePreview(document);
    const empty = apply(['i-1'], []);
    expect(empty).toEqual({ applied: false, appliedCount: 0 });
    expect(element.hasAttribute('style')).toBe(false);
  });

  it('restores previous active preview before applying a new one', () => {
    const first = createMountElement('i-1');
    const second = createMountElement('i-2');
    apply(['i-1'], [{ property: 'color', value: 'red' }], { changeId: 'a' });
    apply(['i-2'], [{ property: 'color', value: 'blue' }], { changeId: 'b' });
    expect(first.hasAttribute('style')).toBe(false);
    expect(second.style.getPropertyValue('color')).toBe('blue');
    clearInlineStylePreview(document);
    expect(second.hasAttribute('style')).toBe(false);
  });

  it('restores an original longhand after a shorthand preview (AC-10 shorthand loss)', () => {
    const element = createMountElement('i-1');
    element.style.cssText = 'padding-top: 3px; color: red;';
    const before = element.style.cssText;
    apply(['i-1'], [{ property: 'padding', value: '10px' }]);
    expect(element.style.getPropertyValue('padding-top')).toBe('10px');
    clearInlineStylePreview(document);
    expect(element.style.cssText).toBe(before);
  });

  it('keeps page changes made during a shorthand preview and restores the rest (AC-10)', () => {
    const element = createMountElement('i-1');
    element.style.cssText = 'padding-top: 3px; color: red; margin: 1px;';
    apply(['i-1'], [{ property: 'padding', value: '10px' }]);
    element.style.setProperty('padding-left', '1px');
    element.style.setProperty('width', '5px');
    element.style.removeProperty('color');
    clearInlineStylePreview(document);
    expect(element.style.getPropertyValue('padding-top')).toBe('3px');
    expect(element.style.getPropertyValue('padding-bottom')).toBe('');
    expect(element.style.getPropertyValue('padding-left')).toBe('1px');
    expect(element.style.getPropertyPriority('padding-left')).toBe('');
    expect(element.style.getPropertyValue('width')).toBe('5px');
    expect(element.style.getPropertyValue('color')).toBe('');
    expect(element.style.getPropertyValue('margin')).toBe('1px');
  });

  it('restores an original var() shorthand even when the page changed other values (B-3)', () => {
    const element = createMountElement('i-1');
    element.style.cssText = 'padding: var(--x);';
    const original = element.style.cssText;
    apply(['i-1'], [{ property: 'padding', value: '10px' }]);
    element.style.setProperty('width', '5px');
    clearInlineStylePreview(document);
    expect(element.style.getPropertyValue('width')).toBe('5px');
    element.style.removeProperty('width');
    expect(element.style.cssText).toBe(original);
  });
});

describe('LLM patches (INT-20261224-123630 FR-15~FR-17)', () => {
  const setupFamily = (childCount: number) => {
    const parent = document.createElement('section');
    const target = document.createElement('div');
    target.setAttribute('data-cp-mount', 'i-1');
    const sibling = document.createElement('p');
    parent.append(target, sibling);
    const children = Array.from({ length: childCount }, () => {
      const child = document.createElement('button');
      child.append(document.createElement('i'));
      return child;
    });
    target.append(...children);
    document.body.append(parent);
    return { parent, target, sibling, children };
  };

  const GRID = [
    { property: 'display', value: 'grid' },
    { property: 'grid-template-columns', value: 'repeat(3, 1fr)' },
  ];

  it('applies a parent grid without local declarations and restores on clear (AC-1)', () => {
    const { parent, target } = setupFamily(0);
    const nodes = document.querySelectorAll('*').length;
    const result = apply(['i-1'], [], { llmPatches: [{ target: 'parent', declarations: GRID }] });
    expect(result).toEqual({
      applied: true,
      appliedCount: 0,
      parentChildCount: 2,
      llm: {
        self: 0,
        parent: 2,
        children: 0,
        droppedCount: 0,
        truncatedChildren: 0,
        parentRejected: false,
      },
    });
    expect(parent.style.getPropertyValue('display')).toBe('grid');
    expect(parent.style.getPropertyValue('grid-template-columns')).toBe('repeat(3, 1fr)');
    expect(target.hasAttribute('style')).toBe(false);
    expect(document.querySelectorAll('*').length).toBe(nodes);
    clearInlineStylePreview(document);
    expect(parent.hasAttribute('style')).toBe(false);
  });

  it('restores self, parent and children together, including detached nodes (AC-10)', () => {
    const { parent, target, children } = setupFamily(2);
    parent.style.cssText = 'display: flex !important; gap: 1px;';
    target.style.cssText = 'padding-left: 3px;';
    (children[1] as HTMLElement).setAttribute('style', 'color: red;');
    const all = [parent, target, ...children];
    const before = all.map((el) => [el.style.cssText, el.hasAttribute('style')]);
    apply(['i-1'], [{ property: 'padding', value: '9px' }], {
      llmPatches: [
        { target: 'self', declarations: [{ property: 'gap', value: '2px' }] },
        { target: 'parent', declarations: GRID },
        { target: 'children', declarations: [{ property: 'color', value: 'blue' }] },
      ],
    });
    expect(all.map((el) => el.style.cssText)).not.toEqual(before.map(([text]) => text));
    children[0]?.remove();
    clearInlineStylePreview(document);
    expect(all.map((el) => [el.style.cssText, el.hasAttribute('style')])).toEqual(before);
  });

  it('rejects a body parent, caps children at 50 and leaves grandchildren alone (AC-11)', () => {
    const { target, children } = setupFamily(51);
    document.body.append(target);
    const result = apply(['i-1'], [], {
      llmPatches: [
        { target: 'parent', declarations: GRID },
        { target: 'children', declarations: [{ property: 'width', value: '10px' }] },
      ],
    });
    expect(result.llm).toMatchObject({
      parent: 0,
      parentRejected: true,
      children: 50,
      truncatedChildren: 1,
    });
    expect(document.body.hasAttribute('style')).toBe(false);
    expect(children.filter((child) => child.hasAttribute('style'))).toHaveLength(50);
    expect(children[50]?.hasAttribute('style')).toBe(false);
    expect(target.querySelectorAll('i[style]')).toHaveLength(0);
  });

  it('lets local declarations win over LLM self declarations (AC-12)', () => {
    const { target } = setupFamily(0);
    const result = apply(
      ['i-1'],
      [
        { property: 'padding', value: '10px' },
        { property: 'color', value: 'white' },
      ],
      {
        llmPatches: [
          {
            target: 'self',
            declarations: [
              { property: 'color', value: 'red' },
              { property: 'padding-top', value: '1px' },
              { property: 'gap', value: '2px' },
            ],
          },
        ],
      },
    );
    expect(result).toMatchObject({ applied: true, appliedCount: 3, llm: { self: 1 } });
    expect(target.style.getPropertyValue('padding-top')).toBe('10px');
    expect(target.style.getPropertyValue('color')).toBe('white');
    expect(target.style.getPropertyValue('gap')).toBe('2px');
  });

  it('drops only unsafe LLM declarations and reports nothing-applied when none remain', () => {
    const { parent, target } = setupFamily(0);
    const unsafe = { property: 'position', value: 'fixed' };
    expect(
      apply(['i-1'], [], { llmPatches: [{ target: 'self', declarations: [unsafe] }] }),
    ).toMatchObject({ applied: false, reason: 'nothing-applied', llm: { droppedCount: 1 } });
    expect(target.hasAttribute('style')).toBe(false);
    const partial = apply(['i-1'], [], {
      llmPatches: [{ target: 'parent', declarations: [unsafe, ...GRID] }],
    });
    expect(partial).toMatchObject({ applied: true, llm: { parent: 2, droppedCount: 1 } });
    expect(parent.style.getPropertyValue('position')).toBe('');
  });

  it('rolls back already changed elements when applying throws (FR-17)', () => {
    const { parent, target, children } = setupFamily(1);
    target.style.cssText = 'padding-top: 3px;';
    const before = target.style.cssText;
    (children[0] as HTMLElement).style.setProperty = () => {
      throw new Error('boom');
    };
    const result = apply(['i-1'], [{ property: 'padding', value: '9px' }], {
      llmPatches: [
        { target: 'parent', declarations: GRID },
        { target: 'children', declarations: [{ property: 'color', value: 'blue' }] },
      ],
    });
    expect(result).toEqual({ applied: false, appliedCount: 0, reason: 'unsupported-target' });
    expect(target.style.cssText).toBe(before);
    expect(parent.hasAttribute('style')).toBe(false);
  });
});

describe('테두리 보임 판정 (INT-20261225-011027 FR-5·FR-6)', () => {
  const RED = { property: 'border-color', value: 'red' };
  const DOTTED = { property: 'border-style', value: 'dotted' };
  const WIDTH = { property: 'border-width', value: '2px' };
  const withBorder = (cssText: string): HTMLElement => {
    const element = createMountElement('i-1');
    element.style.cssText = cssText;
    return element;
  };

  it.each([
    ['테두리 없음', ''],
    ['모양만 있고 두께 0', 'border: 0px solid black;'],
  ])('%s: 일부 값만 말한 선언은 적용하지 않는다 (AC-5)', (_name, cssText) => {
    const element = withBorder(cssText);
    const before = element.style.cssText;
    for (const declaration of [RED, DOTTED, WIDTH]) {
      expect(apply(['i-1'], [declaration])).toEqual({
        applied: false,
        appliedCount: 0,
        reason: 'nothing-applied',
        skippedProperties: [declaration.property],
      });
      expect(element.style.cssText).toBe(before);
    }
    expect(apply(['i-1'], [RED, { property: 'background-color', value: 'white' }])).toEqual({
      applied: true,
      appliedCount: 1,
      skippedProperties: ['border-color'],
    });
    expect(element.style.getPropertyValue('background-color')).toBe('white');
  });

  it('네 변에 테두리가 있으면 말한 값만 바꾼다 (AC-1·AC-2)', () => {
    const element = withBorder('border: 1px solid rgb(8, 145, 178);');
    expect(apply(['i-1'], [RED])).toEqual({ applied: true, appliedCount: 1 });
    expect(element.style.getPropertyValue('border-top-color')).toBe('red');
    expect(element.style.getPropertyValue('border-top-width')).toBe('1px');
    expect(element.style.getPropertyValue('border-top-style')).toBe('solid');
    expect(apply(['i-1'], [DOTTED])).toEqual({ applied: true, appliedCount: 1 });
    expect(element.style.getPropertyValue('border-top-width')).toBe('1px');
  });

  it('위쪽에만 있으면 색은 적용하고 모양·두께는 건너뛴다 (AC-10)', () => {
    const element = withBorder('border-top: 1px solid black;');
    expect(apply(['i-1'], [RED])).toEqual({ applied: true, appliedCount: 1 });
    expect(element.style.getPropertyValue('border-top-color')).toBe('red');
    for (const declaration of [DOTTED, WIDTH]) {
      expect(apply(['i-1'], [declaration])).toMatchObject({
        applied: false,
        skippedProperties: [declaration.property],
      });
    }
    expect(element.style.getPropertyValue('border-bottom-style')).toBe('');
  });

  it('두께와 모양을 함께 말했거나 border 가 있으면 판정하지 않는다 (FR-5)', () => {
    withBorder('');
    expect(apply(['i-1'], [WIDTH, DOTTED, RED])).toEqual({ applied: true, appliedCount: 3 });
    const llmPatches = [
      { target: 'self' as const, declarations: [{ property: 'border', value: '1px solid blue' }] },
    ];
    const merged = apply(['i-1'], [RED], { llmPatches });
    expect(merged).toMatchObject({ applied: true, appliedCount: 2 });
    expect(merged.skippedProperties).toBeUndefined();
  });

  it('테두리를 만들지 않는 0·none·hidden 은 적용한다 (FR-6)', () => {
    withBorder('');
    for (const [property, value] of [
      ['border-width', '0px'],
      ['border-width', '0 0px'],
      ['border-style', 'none'],
      ['border-style', 'hidden none'],
    ] as const) {
      expect(apply(['i-1'], [{ property, value }])).toEqual({ applied: true, appliedCount: 1 });
    }
    expect(apply(['i-1'], [{ property: 'border-width', value: '0px 1px' }]).applied).toBe(false);
  });

  it('이전 미리보기가 만든 테두리는 판정에 쓰지 않는다', () => {
    withBorder('');
    expect(apply(['i-1'], [WIDTH, DOTTED]).applied).toBe(true);
    expect(apply(['i-1'], [RED]).applied).toBe(false);
  });
});

describe('isInlinePreviewActive (INT-20261225-011035 FR-4)', () => {
  it('미리보기가 걸린 요소와 그 자손만 참이다', () => {
    const target = createMountElement('i-1');
    const child = document.createElement('span');
    target.append(child);
    const other = createMountElement('i-2');
    expect(isInlinePreviewActive(document, target)).toBe(false);
    apply(['i-1'], [{ property: 'color', value: 'red' }]);
    expect([target, child, other].map((node) => isInlinePreviewActive(document, node))).toEqual([
      true,
      true,
      false,
    ]);
    clearInlineStylePreview(document);
    expect(isInlinePreviewActive(document, target)).toBe(false);
  });
});

describe('배치 의도 (INT-20261225-011031 FR-3·FR-7·FR-9·FR-10)', () => {
  const row: LayoutIntent = { kind: 'direction', value: 'row', source: '가로로 나란히' };
  const gap = (value: string): LayoutIntent => ({
    kind: 'gap',
    axis: 'both',
    value,
    source: `간격 ${value}`,
  });
  const center: LayoutIntent = {
    kind: 'align',
    axis: 'choose',
    value: 'center',
    source: '가운데로 보내줘',
  };
  const setup = (siblings: number, children = 0, parentStyle = '') => {
    document.body.innerHTML = `<section id="box" ${parentStyle === '' ? '' : `style="${parentStyle}"`}>${'<p></p>'.repeat(siblings)}<div id="self" data-cp-mount="i-1">${'<i></i>'.repeat(children)}</div></section>`;
    const find = (id: string) => document.getElementById(id) as HTMLElement;
    return { box: find('box'), self: find('self') };
  };
  const plan = (intents: readonly LayoutIntent[], overrides: Partial<InlineStyleApplyInput> = {}) =>
    apply(['i-1'], [], { intents, ...overrides });

  it('changes the parent, counts its children and restores both elements', () => {
    const { box, self } = setup(2);
    const result = plan([row, gap('10px')]);
    expect(result).toMatchObject({
      applied: true,
      appliedCount: 3,
      parentChildCount: 3,
      layout: {
        target: 'parent',
        affectedCount: 3,
        declarations: [],
        parentDeclarations: [
          { property: 'display', value: 'flex' },
          { property: 'flex-direction', value: 'row' },
          { property: 'gap', value: '10px' },
        ],
        failures: [],
        choices: [],
      },
    });
    expect(box.style.display).toBe('flex');
    expect(self.getAttribute('style')).toBeNull();
    clearInlineStylePreview(document);
    expect(box.getAttribute('style')).toBeNull();
  });

  it('computes from the values before the previous preview', () => {
    const { box } = setup(2, 0, 'display: block;');
    plan([row]);
    const again = plan([gap('10px')]);
    expect(again).toMatchObject({
      applied: false,
      reason: 'nothing-applied',
      layout: { failures: [{ source: '간격 10px', hint: '먼저 가로 또는 세로를 고르세요' }] },
    });
    expect(box.getAttribute('style')).toBe('display: block;');
  });

  it('전환 중인 값이 아니라 최종 값을 읽고 전환을 제자리로 돌린다', () => {
    const { box } = setup(2, 0, 'display: flex; column-gap: 4px;');
    // 전환이 끝나기 전에는 이전 미리보기 값이 읽히는 브라우저 동작을 흉내 낸다.
    const transition = {
      transitionProperty: 'column-gap',
      currentTime: 0,
      effect: { getComputedTiming: () => ({ endTime: 1000 }) },
    };
    box.getAnimations = () => [transition as unknown as Animation];
    const original = window.getComputedStyle.bind(window);
    const spy = vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const style = original(element);
      const isMoving = element === box && transition.currentTime < 1000;
      return new Proxy(style, {
        get: (target, key) =>
          key === 'getPropertyValue'
            ? (name: string) =>
                isMoving && name.endsWith('-gap') ? '10px' : target.getPropertyValue(name)
            : Reflect.get(target, key, target),
      });
    });
    try {
      const only: LayoutIntent = {
        kind: 'gap',
        axis: 'horizontal',
        value: '10px',
        source: '가로 간격 10px',
      };
      expect(plan([only]).layout?.parentDeclarations).toMatchObject([
        { property: 'column-gap', value: '10px' },
      ]);
      expect(box.style.transition).toBe('');
      expect(transition.currentTime).toBe(0);
      clearInlineStylePreview(document);
      expect(box.getAttribute('style')).toBe('display: flex; column-gap: 4px;');
    } finally {
      spy.mockRestore();
    }
  });

  it('미리보기를 잠시 걷고 읽은 뒤 그대로 되돌린다', () => {
    const { box } = setup(2, 0, 'display: flex; column-gap: 4px;');
    plan([gap('10px')]);
    const shown = box.getAttribute('style');
    expect(withoutPreview(box, () => box.style.columnGap)).toBe('4px');
    expect(box.getAttribute('style')).toBe(shown);
    clearInlineStylePreview(document);
    expect(box.getAttribute('style')).toBe('display: flex; column-gap: 4px;');
  });

  // 걷은 상태로 레이아웃을 읽으면 문서가 짧아져 스크롤이 잘리는 브라우저 동작을 흉내 낸다.
  const clampWhile = (isLifted: () => boolean, scroller: Element) => {
    const original = window.getComputedStyle.bind(window);
    return vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      if (isLifted()) {
        scroller.scrollTop = 0;
        scroller.scrollLeft = 0;
      }
      return original(element);
    });
  };

  it.each(['고르기', '다시 계산'])('%s 뒤에도 스크롤 위치가 그대로다', (action) => {
    const { box } = setup(2, 0, 'display: block;');
    plan([row]);
    const scroller = box.parentElement ?? box;
    scroller.scrollTop = 900;
    scroller.scrollLeft = 30;
    const scrollTo = vi.spyOn(scroller, 'scrollTo');
    const spy = clampWhile(() => box.style.display === 'block', scroller);
    try {
      if (action === '고르기') {
        withoutPreview(box, () => window.getComputedStyle(box).display);
      } else {
        plan([row, gap('12px')]);
      }
    } finally {
      spy.mockRestore();
    }
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 900, left: 30, behavior: 'instant' });
    expect([scroller.scrollTop, scroller.scrollLeft]).toEqual([900, 30]);
    expect(box.style.display).toBe('flex');
    scrollTo.mockRestore();
    scroller.scrollTop = 0;
    scroller.scrollLeft = 0;
  });

  it('끝이 없는 전환이 있어도 값을 읽는다', () => {
    const { box } = setup(2, 0, 'display: flex;');
    let time = 5;
    const endless = {
      transitionProperty: 'width',
      effect: { getComputedTiming: () => ({ endTime: Infinity }) },
      get currentTime() {
        return time;
      },
      set currentTime(next: number) {
        if (!Number.isFinite(next)) {
          throw new TypeError('non-finite');
        }
        time = next;
      },
    };
    box.getAnimations = () => [endless as unknown as Animation];
    expect(withoutPreview(box, () => box.style.display)).toBe('flex');
    expect(time).toBe(5);
  });

  it('걷는 동안 끊긴 전환은 이어 가고 새로 생긴 전환은 없앤다', () => {
    const { box } = setup(2, 0, 'display: flex; row-gap: 4px;');
    plan([gap('10px')]);
    const transition = (transitionProperty: string, currentTime: number, from: string) => ({
      transitionProperty,
      currentTime,
      cancel: vi.fn(),
      effect: {
        target: box,
        pseudoElement: null,
        getTiming: () => ({ duration: 800 }),
        getKeyframes: () => [{ rowGap: from }, { rowGap: '10px' }],
        setKeyframes: vi.fn(),
        updateTiming: vi.fn(),
      },
    });
    const cut = transition('row-gap', 300, '4px');
    const resumed = transition('row-gap', 0, '6px');
    const fresh = transition('column-gap', 0, '0px');
    let current = [cut];
    const target = document as { getAnimations?: unknown };
    target.getAnimations = () => current;
    try {
      withoutPreview(box, () => {
        current = [resumed, fresh];
      });
    } finally {
      delete target.getAnimations;
    }
    expect(resumed.currentTime).toBe(300);
    expect(resumed.effect.setKeyframes).toHaveBeenCalledWith(cut.effect.getKeyframes());
    expect(resumed.cancel).not.toHaveBeenCalled();
    expect(fresh.cancel).toHaveBeenCalledOnce();
  });

  it('고른 뒤에도 원래 !important 선언의 순서가 그대로다', () => {
    const { box } = setup(2, 0, 'display: flex !important; color: red;');
    plan([gap('10px')]);
    const shown = box.getAttribute('style');
    withoutPreview(box, () => undefined);
    expect(box.getAttribute('style')).toBe(shown);
  });

  it('asks which box to change and applies the answer', () => {
    const { box, self } = setup(2, 2);
    expect(plan([row])).toMatchObject({
      applied: false,
      layout: { target: null, choices: ['target'] },
    });
    expect(box.getAttribute('style')).toBeNull();
    const inside = plan([row], { answers: { target: 'self' } });
    expect(inside).toMatchObject({
      applied: true,
      layout: { target: 'self', affectedCount: 2, parentDeclarations: [] },
    });
    expect(inside.parentChildCount).toBeUndefined();
    expect(self.style.display).toBe('flex');
    expect(plan([row], { answers: { target: 'parent' } })).toMatchObject({
      layout: { target: 'parent', affectedCount: 3 },
    });
  });

  it('never changes body and offers only the inside', () => {
    document.body.innerHTML = '<div data-cp-mount="i-1"></div><p></p>';
    const blocked = plan([row]);
    expect(blocked).toMatchObject({ applied: false, layout: { choices: [], failures: [{}] } });
    document.body.innerHTML = '<div data-cp-mount="i-1"><i></i><i></i></div><p></p>';
    expect(plan([row])).toMatchObject({
      applied: false,
      layout: { choices: ['inside'], failures: [{}] },
    });
    expect(plan([row], { answers: { target: 'self' } }).applied).toBe(true);
    expect(document.body.getAttribute('style')).toBeNull();
  });

  it('asks for the axis of 가운데로 and applies both when chosen', () => {
    const { box } = setup(2, 0, 'display: flex');
    expect(plan([center])).toMatchObject({ applied: false, layout: { choices: ['axis'] } });
    plan([center], { answers: { axis: 'both' } });
    expect(box.style.justifyContent).toBe('center');
    expect(box.style.alignItems).toBe('center');
    plan([center], { answers: { axis: 'vertical' } });
    expect(box.style.justifyContent).toBe('');
  });

  it('merges AI parent values under local ones and reports a parent changed only by AI', () => {
    const { box } = setup(1);
    const llmPatches: InlineStyleApplyInput['llmPatches'] = [
      {
        target: 'parent',
        declarations: [
          { property: 'display', value: 'grid' },
          { property: 'align-items', value: 'center' },
        ],
      },
    ];
    expect(plan([row], { llmPatches })).toMatchObject({ llm: { parent: 1 }, parentChildCount: 2 });
    expect(box.style.display).toBe('flex');
    expect(box.style.alignItems).toBe('center');
    expect(plan([], { llmPatches })).toMatchObject({ llm: { parent: 2 }, parentChildCount: 2 });
  });
});

describe('선택 요소 하나만 배치 (INT-20261225-011033)', () => {
  type Self = Extract<LayoutIntent, { kind: 'self-place' }>['to'];
  const place = (to: Self): LayoutIntent => ({ kind: 'self-place', to, source: `이것만 ${to}` });
  const wrap: LayoutIntent = { kind: 'wrap', value: 'wrap', source: '넘치면 다음 줄로' };
  const setup = (parentStyle: string, inner: string) => {
    document.body.innerHTML = `<section id="box" style="${parentStyle}">${inner}</section>`;
    return {
      box: document.getElementById('box') as HTMLElement,
      self: document.querySelector('[data-cp-mount="i-1"]') as HTMLElement,
    };
  };
  const SELF = '<b data-cp-mount="i-1" style="margin: 4px;"></b>';
  const plan = (...intents: readonly LayoutIntent[]) => apply(['i-1'], [], { intents });

  it('부모와 선택 요소에 각각 적용하고 취소하면 처음 그대로다 (AC-10·AC-13)', () => {
    const { box, self } = setup('display: flex;', `<i></i>${SELF}`);
    const before = document.body.innerHTML;
    expect(plan(wrap, place('right'))).toMatchObject({
      applied: true,
      parentChildCount: 2,
      layout: {
        target: 'parent',
        declarations: [{ property: 'margin-left', value: 'auto' }],
        parentDeclarations: [{ property: 'flex-wrap', value: 'wrap' }],
        failures: [],
      },
    });
    expect(box.style.flexWrap).toBe('wrap');
    expect([self.style.marginLeft, self.style.marginRight]).toEqual(['auto', '4px']);
    clearInlineStylePreview(document);
    expect(document.body.innerHTML).toBe(before);
  });

  it('선택 요소만 바꾸면 부모가 바뀐다고 알리지 않는다', () => {
    setup('display: flex', `<i></i>${SELF}`);
    const result = plan(place('right'));
    expect(result).toMatchObject({ applied: true, layout: { target: null, affectedCount: 0 } });
    expect(result.parentChildCount).toBeUndefined();
  });

  it('앞에 다른 요소가 있으면 왼쪽으로 밀지 않는다. 보이지 않는 요소는 세지 않는다 (AC-4)', () => {
    const hidden = '<style></style><i style="display: none"></i><i style="position: absolute"></i>';
    setup('display: flex', `${hidden}${SELF}<i></i>`);
    expect(plan(place('left')).layout?.declarations).toMatchObject([
      { property: 'margin-right', value: 'auto' },
    ]);
    setup('display: flex', `<i></i>${SELF}`);
    expect(plan(place('left'))).toMatchObject({
      applied: false,
      layout: { declarations: [], failures: [{ hint: expect.stringContaining('순서 바꾸기') }] },
    });
  });

  it('한 줄 3칸에서 5칸은 적용하지 않는다 (AC-8)', () => {
    const { self } = setup('display: grid; grid-template-columns: 9px 9px 9px', SELF);
    expect(plan({ kind: 'span', count: 5, source: '다섯 칸' })).toMatchObject({
      applied: false,
      layout: { failures: [{ hint: expect.stringContaining('최대 3칸') }] },
    });
    plan({ kind: 'span', count: 3, source: '세 칸' });
    expect(self.style.gridColumn).toContain('span 3');
  });

  it('body 는 바꾸지 않지만 그 안의 요소는 옮긴다 (AC-12)', () => {
    document.body.innerHTML = `<i></i>${SELF}`;
    document.body.style.display = 'flex';
    const before = document.body.getAttribute('style');
    const result = plan(wrap, place('right'));
    expect(result.layout).toMatchObject({
      declarations: [{ property: 'margin-left' }],
      parentDeclarations: [],
      failures: [{ source: '넘치면 다음 줄로' }],
    });
    expect(document.body.getAttribute('style')).toBe(before);
    clearInlineStylePreview(document);
    document.body.removeAttribute('style');
  });

  it('부모와 안쪽 중 고르기 전에는 아무것도 적용하지 않는다', () => {
    const { self } = setup(
      'display: block',
      `<i></i>${SELF.replace('></b>', '><i></i><i></i></b>')}`,
    );
    const before = self.getAttribute('style');
    const row: LayoutIntent = { kind: 'direction', value: 'row', source: '가로로' };
    expect(plan(row, place('right'))).toMatchObject({
      applied: false,
      layout: { choices: ['target'], declarations: [] },
    });
    expect(self.getAttribute('style')).toBe(before);
  });

  it('배치 상태는 페이지를 바꾸지 않고 읽는다', () => {
    const { self } = setup('display: flex; flex-wrap: wrap', `<i></i>${SELF}`);
    const before = document.body.innerHTML;
    const state = readLayoutState(self, {});
    expect(state.isWrapped).toBe(true);
    expect(Object.keys(state.blocked).filter((name) => state.blocked[name])).toEqual([
      'left',
      'span',
    ]);
    expect(document.body.innerHTML).toBe(before);
  });
});

describe('로컬 전용 속성 (INT-20261225-011032 FR-9·FR-10·FR-12)', () => {
  const mount = (tag = 'div'): HTMLElement => {
    document.body.innerHTML = `<${tag} data-cp-mount="i-1"></${tag}>`;
    return document.body.firstElementChild as HTMLElement;
  };

  it.each([
    'radial-gradient(blue, white)',
    'linear-gradient(blue, white)',
    'linear-gradient(to top, blue, white)',
    'linear-gradient(to bottom, blue, white, red)',
    'linear-gradient(to bottom, blue, notacolor)',
    'linear-gradient(to bottom, var(--x), white)',
    'linear-gradient(to bottom, rgb(calc(1), 2, 3), white)',
    'linear-gradient(to bottom, blue, white), url(a.png)',
    'url(a.png)',
    'image-set(a.png)',
  ])('배경 %s 를 적용 단계에서 거부한다 (AC-13)', (value) => {
    const element = mount();
    expect(apply(['i-1'], [{ property: 'background-image', value }])).toMatchObject({
      applied: false,
      reason: 'safety-rejected',
    });
    expect(element.getAttribute('style')).toBeNull();
  });

  it('정해진 형식만 적용하고 다른 값은 거부한다', () => {
    mount();
    for (const color of ['blue', '#fff', 'rgba(0, 0, 0, 0.5)', 'hsl(120deg, 50%, 50%)']) {
      const value = `linear-gradient(to bottom right, ${color}, white)`;
      expect(apply(['i-1'], [{ property: 'background-image', value }]).applied).toBe(true);
    }
    for (const [property, value] of [
      ['overflow', 'scroll'],
      ['text-overflow', 'clip'],
      ['text-decoration', 'line-through'],
      ['object-fit', 'fill'],
    ] as const) {
      expect(apply(['i-1'], [{ property, value }]).reason).toBe('safety-rejected');
    }
  });

  it('넘치는지 알린다 (AC-10)', () => {
    const element = mount();
    const overflow = [{ property: 'overflow', value: 'auto' }];
    expect(apply(['i-1'], overflow).overflows).toBe(false);
    Object.defineProperty(element, 'scrollHeight', { value: 50, configurable: true });
    expect(apply(['i-1'], overflow).overflows).toBe(true);
    // 말줄임은 가로로 넘칠 때만 보인다.
    const ellipsis = [...overflow, { property: 'text-overflow', value: 'ellipsis' }];
    expect(apply(['i-1'], ellipsis).overflows).toBe(false);
    expect(apply(['i-1'], [{ property: 'color', value: 'red' }]).overflows).toBeUndefined();
  });

  it('이전 미리보기를 걷은 상태가 아니라 새 미리보기를 다 건 뒤에 넘침을 읽는다', () => {
    const element = mount();
    const heights: string[] = [];
    Object.defineProperty(element, 'scrollHeight', {
      configurable: true,
      get: () => {
        heights.push(element.style.cssText);
        return 0;
      },
    });
    const tall = { property: 'height', value: '900px' };
    apply(['i-1'], [tall]);
    expect(heights).toEqual([]);
    apply(['i-1'], [{ property: 'overflow', value: 'auto' }, tall]);
    expect(heights).toEqual([element.style.cssText]);
    expect(heights[0]).toContain('900px');
  });

  it('이미지가 아니면 맞춤을 건너뛴다 (AC-11)', () => {
    const fit = [{ property: 'object-fit', value: 'cover' }];
    for (const tag of ['div', 'picture']) {
      const element = mount(tag);
      expect(apply(['i-1'], fit)).toMatchObject({
        applied: false,
        skippedProperties: ['object-fit'],
      });
      expect(apply(['i-1'], [], { asksFit: true }).skippedProperties).toEqual(['object-fit']);
      expect(element.getAttribute('style')).toBeNull();
    }
    const image = mount('img');
    expect(apply(['i-1'], [], { asksFit: true }).skippedProperties).toBeUndefined();
    expect(apply(['i-1'], fit).applied).toBe(true);
    expect(image.style.getPropertyValue('object-fit')).toBe('cover');
  });

  it('한쪽 여백은 말한 순서대로 적용하고 AI 여백보다 뒤에 둔다 (FR-3)', () => {
    const element = mount();
    const paddings = [
      { property: 'padding', value: '20px' },
      { property: 'padding-top', value: '5px' },
    ];
    apply(['i-1'], paddings);
    expect(element.style.padding).toBe('5px 20px 20px');
    const llmPatches: InlineStyleApplyInput['llmPatches'] = [
      { target: 'self', declarations: [{ property: 'padding', value: '8px' }] },
    ];
    apply(['i-1'], [{ property: 'padding-top', value: '5px' }], { llmPatches });
    expect(element.style.padding).toBe('5px 8px 8px');
  });
});

describe('상태별 값과 다른 화면 크기의 배치 (INT-20261225-011034)', () => {
  const blue = { property: 'background-color', value: 'blue' };
  const red = { property: 'background-color', value: 'red' };
  const rulesOf = (result: ReturnType<typeof apply>) =>
    Object.fromEntries(
      Array.from(result.stateRules?.declarations ?? [], ([state, values]) => [
        state,
        Object.fromEntries(values),
      ]),
    );

  it.each([
    ['같은 속성', blue, red],
    [
      '단축이 longhand 를 덮음',
      { property: 'padding', value: '4px' },
      { property: 'padding-top', value: '8px' },
    ],
    [
      'longhand 를 단축이 덮음',
      { property: 'padding-top', value: '4px' },
      { property: 'padding', value: '8px' },
    ],
  ])('%s: 기본 값을 규칙으로 옮긴다', (_name, base, changed) => {
    const target = createMountElement('i-1');
    const result = apply(['i-1'], [base, { property: 'color', value: 'white' }], {
      stateDeclarations: [{ state: 'hover', declarations: [changed] }],
    });
    expect(rulesOf(result)).toEqual({
      hover: { [changed.property]: changed.value },
      default: { [base.property]: base.value },
    });
    expect(result.appliedCount).toBe(3);
    expect(target.style.getPropertyValue(base.property)).toBe('');
    expect(target.style.getPropertyValue('color')).toBe('white');
  });

  it('요소가 없거나 위험한 값이면 규칙을 돌려주지 않는다', () => {
    const stateDeclarations = [{ state: 'hover' as const, declarations: [red] }];
    expect(apply(['i-9'], [], { stateDeclarations })).toEqual({
      applied: false,
      appliedCount: 0,
      reason: 'detached',
    });
    createMountElement('i-1');
    for (const unsafe of [
      { property: 'background-color', value: 'url(x)' },
      { property: 'transition', value: 'all 5s' },
    ]) {
      expect(
        apply(['i-1'], [blue], { stateDeclarations: [{ state: 'hover', declarations: [unsafe] }] }),
      ).toEqual({ applied: false, appliedCount: 0, reason: 'safety-rejected' });
    }
  });

  it('테두리가 없으면 그 상태의 색만 건너뛴다', () => {
    createMountElement('i-1');
    const result = apply(['i-1'], [], {
      stateDeclarations: [
        { state: 'hover', declarations: [{ property: 'border-color', value: 'red' }, red] },
      ],
    });
    expect(result.skippedProperties).toEqual(['hover:border-color']);
    expect(rulesOf(result)['hover']).toEqual({ 'background-color': 'red' });
  });

  it('조건이 붙은 배치는 계산만 하고, 지금 화면과 같아도 빼지 않는다', () => {
    document.body.innerHTML = `<section style="display: flex; flex-direction: column"><p
      data-cp-mount="i-1"></p><p></p></section>`;
    const before = document.body.innerHTML;
    const result = apply(['i-1'], [], {
      conditional: [
        {
          intents: [{ kind: 'direction', value: 'column', source: '세로로' }],
          under: [],
          saved: [],
          savedUnder: [],
        },
      ],
    });
    expect(result).toMatchObject({ applied: false, reason: 'nothing-applied' });
    expect(result.conditional).toMatchObject([
      {
        target: 'parent',
        affectedCount: 2,
        parentDeclarations: [
          { property: 'display', value: 'flex' },
          { property: 'flex-direction', value: 'column' },
        ],
      },
    ]);
    expect(document.body.innerHTML).toBe(before);
  });

  it('저장한 배치는 조건 없는 것, 지금 문장, 조건이 맞는 것 순서로 걸고 안전하지 않은 값은 뺀다', () => {
    document.body.innerHTML = `<section style="display: flex;"><p
      data-cp-mount="i-1"></p><p></p></section>`;
    const before = document.body.innerHTML;
    const layer = (value: string) => ({
      self: [],
      parent: [{ property: 'flex-direction', value }],
    });
    const targetOf = (saved: string[], savedUnder: string[], spoken?: 'row' | 'column') => {
      const align = {
        intents: [
          { kind: 'align', axis: 'horizontal', value: 'center', source: '가로 가운데' } as const,
        ],
        under: [],
        saved: saved.map(layer),
        savedUnder: savedUnder.map(layer),
      };
      const result = apply(['i-1'], [], {
        conditional: [align],
        ...(spoken === undefined
          ? {}
          : { intents: [{ kind: 'direction', value: spoken, source: '방향' }] }),
      });
      clearInlineStylePreview(document);
      return result.conditional?.[0]?.parentDeclarations.map(({ property }) => property);
    };
    expect(targetOf([], [])).toEqual(['justify-content']);
    expect(targetOf(['column'], [])).toEqual(['align-items']);
    expect(targetOf(['column', 'row'], [])).toEqual(['justify-content']);
    expect(targetOf(['row'], [], 'column')).toEqual(['align-items']);
    expect(targetOf(['column'], ['row'], 'column')).toEqual(['justify-content']);
    expect(targetOf(['column; color: red'], ['url(x)'])).toEqual(['justify-content']);
    expect(document.body.innerHTML).toBe(before);
  });
});

describe('색 변수 미리보기 (INT-20261225-011039)', () => {
  const setup = (variables: Readonly<Record<string, string>>): HTMLElement => {
    const element = createMountElement('i-1');
    for (const [name, value] of Object.entries(variables)) {
      element.style.setProperty(name, value);
    }
    return element;
  };
  const background = (value: string) => [{ property: 'background-color', value }];

  it.each([
    ['var(--a)', 'red', 'var(--a)', 'red'],
    ['var(--a)', '221 83% 53%', 'hsl(var(--a))', 'hsl(221 83% 53%)'],
    ['hsl(var(--a))', '221 83% 53%', 'hsl(var(--a))', 'hsl(221 83% 53%)'],
    ['var(--a)', '222 47% 11% / 0.5', 'hsl(var(--a))', 'hsl(222 47% 11% / 0.5)'],
    ['hsl(var(--a))', 'red', 'var(--a)', 'red'],
  ])('%s 의 값이 %s 이면 %s 로 적용한다', (value, raw, shown, color) => {
    const element = setup({ '--a': raw });
    expect(apply(['i-1'], background(value))).toMatchObject({
      applied: true,
      appliedCount: 1,
      tokens: [{ name: '--a', value: shown, color }],
    });
    expect(element.style.getPropertyValue('background-color')).toBe(shown);
  });

  it('색이 아니거나 정의가 없으면 적용하지 않고 까닭을 구분한다', () => {
    const element = setup({ '--size': '8px' });
    vi.stubGlobal('CSS', { supports: () => false });
    expect(apply(['i-1'], background('var(--size)'))).toEqual({
      applied: false,
      appliedCount: 0,
      reason: 'nothing-applied',
      skippedProperties: ['background-color'],
      tokens: [{ name: '--size', value: null }],
    });
    vi.unstubAllGlobals();
    expect(apply(['i-1'], background('var(--none)'))).toMatchObject({
      applied: false,
      tokens: [{ name: '--none', value: null, isMissing: true }],
    });
    expect(element.style.getPropertyValue('background-color')).toBe('');
  });

  it('상태에 쓴 변수도 확인하고, 선언에 없는 이름도 알려 준다', () => {
    setup({ '--a': 'red' });
    const result = apply(['i-1'], [], {
      tokenNames: ['--b'],
      stateDeclarations: [
        {
          state: 'hover',
          declarations: [...background('var(--none)'), { property: 'color', value: 'var(--a)' }],
        },
      ],
    });
    expect(result.skippedProperties).toEqual(['hover:background-color']);
    expect(result.tokens?.map(({ name }) => name).toSorted()).toEqual(['--a', '--b', '--none']);
    expect(result.stateRules?.declarations.get('hover')).toEqual(new Map([['color', 'var(--a)']]));
  });

  it.each([
    ['background-color', 'var(--a, red)'],
    ['background-color', 'hsl(var(--a) / 0.5)'],
    ['padding', 'var(--a)'],
  ])('직접 적은 %s: %s 는 거부한다', (property, value) => {
    setup({ '--a': 'red' });
    expect(apply(['i-1'], [{ property, value }])).toMatchObject({ reason: 'safety-rejected' });
  });
});
