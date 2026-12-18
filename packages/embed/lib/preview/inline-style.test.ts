import type { DocumentTarget } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyInlineStylePreview,
  clearInlineStylePreview,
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

  it('ignores mismatched or duplicate clears and discards disconnected snapshots (spec §7)', () => {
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
    expect(() => clearInlineStylePreview(document)).not.toThrow();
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
});
