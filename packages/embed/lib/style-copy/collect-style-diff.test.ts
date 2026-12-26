import { afterEach, describe, expect, it } from 'vitest';
import { collectStyleDiff, collectStyleReference } from './collect-style-diff';

const add = (tag: string, style: string): HTMLElement => {
  const element = document.createElement(tag);
  element.setAttribute('style', style);
  document.body.append(element);
  return element;
};

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('collectStyleDiff (INT-20261225-011037 FR-5·FR-6·FR-12)', () => {
  it('collects only differing properties of the four groups and never size, position or margin', () => {
    const self = add('button', 'color: rgb(0, 0, 0); padding: 4px 8px; font-size: 12px');
    const reference = add(
      'button',
      'color: rgb(255, 0, 0); padding: 4px 16px; font-size: 12px; width: 300px; margin: 9px; display: flex; position: absolute',
    );
    expect(collectStyleDiff(self, reference)).toEqual({
      color: { color: 'rgb(255, 0, 0)' },
      spacing: { 'padding-right': '16px', 'padding-left': '16px' },
    });
  });

  it('copies a transparent background as is', () => {
    const self = add('div', 'background-color: rgb(1, 2, 3)');
    const reference = add('div', 'background-color: rgba(0, 0, 0, 0)');
    expect(collectStyleDiff(self, reference)).toEqual({
      color: { 'background-color': 'rgba(0, 0, 0, 0)' },
    });
  });

  it('ignores width and color of borders that neither element shows', () => {
    const self = add('div', 'border: 1px none rgb(1, 1, 1)');
    const reference = add('div', 'border: 5px hidden rgb(2, 2, 2)');
    expect(collectStyleDiff(self, reference)).toEqual({});
    reference.setAttribute('style', 'border: 5px solid rgb(2, 2, 2)');
    expect(collectStyleDiff(self, reference).border).toMatchObject({
      'border-top-width': '5px',
      'border-top-style': 'solid',
      'border-left-color': 'rgb(2, 2, 2)',
    });
  });

  it('always includes properties of earlier edits that the page does not show', () => {
    const self = add('div', 'color: rgb(0, 0, 0); padding: 4px; border: 0px none rgb(1, 1, 1)');
    const reference = add(
      'div',
      'color: rgb(0, 0, 0); padding: 4px; border: 0px none rgb(1, 1, 1)',
    );
    const diff = collectStyleDiff(self, reference, ['color', 'padding', 'border', 'width']);
    expect(diff.color).toEqual({ color: 'rgb(0, 0, 0)' });
    expect(Object.keys(diff.spacing ?? {})).toHaveLength(4);
    expect(diff.border).toMatchObject({ 'border-top-style': 'none' });
    expect(diff.border).not.toHaveProperty('border-radius');
    expect(Object.keys(diff)).toEqual(['color', 'spacing', 'border']);
  });

  it('returns nothing for the same look', () => {
    expect(collectStyleDiff(add('b', 'color: red'), add('b', 'color: red'))).toEqual({});
  });
});

describe('collectStyleReference (FR-10·FR-13)', () => {
  const prepare = (): HTMLElement => {
    const style = document.createElement('style');
    style.textContent =
      ':root { --primary: #00f; --gap: 4px } #ref { color: var(--primary); margin: var(--gap) }';
    document.head.append(style);
    const element = add('button', '');
    element.id = 'ref';
    element.className = 'btn btn-primary';
    return element;
  };

  it('sends selector, classes and only tokens of copied properties', () => {
    expect(collectStyleReference(document, prepare(), false)).toEqual({
      location: null,
      classTokens: ['btn', 'btn-primary'],
      selector: '#ref',
      tokens: [{ property: 'color', token: 'var(--primary)' }],
      previewed: false,
    });
  });

  it('drops tokens while the reference is previewed and keeps limits', () => {
    const element = prepare();
    element.className = [...Array.from({ length: 25 }, (_, i) => `c${i}`), 'x'.repeat(201)].join(
      ' ',
    );
    const reference = collectStyleReference(document, element, true);
    expect(reference).toMatchObject({ tokens: [], previewed: true });
    expect(reference.classTokens).toHaveLength(20);
  });
});
