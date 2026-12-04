import { afterEach, describe, expect, it } from 'vitest';
import {
  clearAllPreviewMarks,
  clearPreviewMarks,
  hasPreviewMark,
  markPreviewElements,
  rekeyPreviewMarks,
  resolveTargetElements,
} from './targets';

const mount = (tokens: string, inner = ''): HTMLDivElement => {
  const element = document.createElement('div');
  element.setAttribute('data-cp-mount', tokens);
  if (inner.length > 0) {
    element.innerHTML = inner;
  }
  document.body.append(element);
  return element;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('resolveTargetElements — scope 3 kinds', () => {
  it('resolves instance elements by i- tokens (all instances of the call site)', () => {
    const first = mount('i-a c-x', '<span class="slot"></span>');
    const second = mount('i-a c-x', '<span class="slot"></span>');
    mount('i-b c-y');

    const elements = resolveTargetElements(document, {
      scope: 'instance',
      mountTokens: ['i-a', 'c-x'],
    });
    expect(elements).toEqual([first, second]);
  });

  it('resolves component elements by c- tokens', () => {
    const first = mount('i-a c-x');
    const second = mount('i-b c-x');
    mount('i-c c-y');
    mount('i-d');

    const elements = resolveTargetElements(document, {
      scope: 'component',
      mountTokens: ['c-x'],
    });
    expect(elements).toEqual([first, second]);
  });

  it('resolves slot elements inside the component roots with a :scope selector', () => {
    mount('i-a c-x', '<span class="slot"></span><i class="not-slot"></i>');
    mount('i-b c-x', '<span class="slot"></span>');
    mount('i-c c-y', '<span class="slot"></span>');

    const elements = resolveTargetElements(document, {
      scope: 'slot',
      mountTokens: ['c-x'],
      slotSelector: ':scope > .slot',
    });
    expect(elements).toHaveLength(2);
    expect(elements.every((element) => element.classList.contains('slot'))).toBe(true);
  });

  it('returns no elements for an empty token set', () => {
    mount('i-a c-x');
    expect(resolveTargetElements(document, { scope: 'instance', mountTokens: [] })).toEqual([]);
  });
});

describe('preview marks', () => {
  it('marks, clears and rekeys data-cp-preview tokens', () => {
    const first = mount('i-a');
    const second = mount('i-b');

    expect(markPreviewElements([first, second], 'c1')).toBe(2);
    expect(first.getAttribute('data-cp-preview')).toBe('c1');
    expect(hasPreviewMark(document, 'c1')).toBe(true);

    markPreviewElements([first], 'c2');
    expect(first.getAttribute('data-cp-preview')).toBe('c1 c2');

    rekeyPreviewMarks(document, 'c1', 'server-1');
    expect(first.getAttribute('data-cp-preview')).toBe('server-1 c2');
    expect(second.getAttribute('data-cp-preview')).toBe('server-1');
    expect(hasPreviewMark(document, 'c1')).toBe(false);

    clearPreviewMarks(document, 'c2');
    expect(first.getAttribute('data-cp-preview')).toBe('server-1');
    clearAllPreviewMarks(document);
    expect(first.hasAttribute('data-cp-preview')).toBe(false);
    expect(second.hasAttribute('data-cp-preview')).toBe(false);
  });
});
