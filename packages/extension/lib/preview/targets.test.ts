import { AGENT_PREVIEW_KEY_PREFIX } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  clearAgentPreviewMarks,
  clearAllPreviewMarks,
  clearPreviewMarks,
  clearUserPreviewMarks,
  hasPreviewMark,
  markPreviewElements,
  rekeyPreviewMarks,
  resolveSafeSelectorElements,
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

  it('isolates user and agent preview marks on selective clear (FR-03)', () => {
    const el = document.createElement('div');
    document.body.append(el);
    const agentKeyA = `${AGENT_PREVIEW_KEY_PREFIX}p1:0`;
    const agentKeyB = `${AGENT_PREVIEW_KEY_PREFIX}p2:0`;
    markPreviewElements([el], 'user-1');
    markPreviewElements([el], agentKeyA);
    markPreviewElements([el], agentKeyB);

    clearUserPreviewMarks(document);
    expect(el.getAttribute('data-cp-preview')).toBe(`${agentKeyA} ${agentKeyB}`);

    markPreviewElements([el], 'user-2');
    clearAgentPreviewMarks(document, `${AGENT_PREVIEW_KEY_PREFIX}p1:`);
    expect(el.getAttribute('data-cp-preview')).toBe(`${agentKeyB} user-2`);

    clearAgentPreviewMarks(document);
    expect(el.getAttribute('data-cp-preview')).toBe('user-2');
  });

  it('blocks root/dangerous standalone selectors, reports invalid syntax, and truncates over limit (E-02)', () => {
    expect(resolveSafeSelectorElements(document, 'body')).toEqual({
      elements: [],
      invalid: false,
      blockedRoot: true,
      truncatedCount: 0,
    });
    expect(resolveSafeSelectorElements(document, '.card, HTML')).toEqual({
      elements: [],
      invalid: false,
      blockedRoot: true,
      truncatedCount: 0,
    });
    expect(resolveSafeSelectorElements(document, '*')).toEqual({
      elements: [],
      invalid: false,
      blockedRoot: true,
      truncatedCount: 0,
    });
    expect(resolveSafeSelectorElements(document, 'script')).toEqual({
      elements: [],
      invalid: false,
      blockedRoot: true,
      truncatedCount: 0,
    });
    expect(resolveSafeSelectorElements(document, 'div[unclosed')).toEqual({
      elements: [],
      invalid: true,
      blockedRoot: false,
      truncatedCount: 0,
    });

    for (let index = 0; index < 55; index += 1) {
      const item = document.createElement('span');
      item.className = 'chip';
      document.body.append(item);
    }
    const truncated = resolveSafeSelectorElements(document, '.chip');
    expect(truncated.invalid).toBe(false);
    expect(truncated.blockedRoot).toBe(false);
    expect(truncated.elements).toHaveLength(50);
    expect(truncated.truncatedCount).toBe(5);
  });
});
