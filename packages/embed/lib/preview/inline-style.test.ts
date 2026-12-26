import type { DocumentTarget } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyInlineStylePreview,
  clearInlineStylePreview,
  isInlinePreviewActive,
  type InlineStyleApplyInput,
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

    const result = apply(['i-1'], [
      { property: 'background-color', value: 'tomato' },
      { property: 'border-radius', value: '8px' },
    ]);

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

    const result = apply(['i-1'], [
      { property: 'color', value: 'blue' },
      { property: 'border-radius', value: '8px' },
    ]);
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
    const result = apply(['i-1'], [
      { property: 'color', value: 'red' },
      { property: 'color', value: 'blue' },
    ]);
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
