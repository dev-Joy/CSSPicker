import { describe, expect, it } from 'vitest';
import { normalizeScopeSelector, resolveSlotElement } from './slot';

const mount = (): { root: HTMLDivElement; target: HTMLSpanElement } => {
  const root = document.createElement('div');
  root.className = 'MuiInputBase-root';
  const target = document.createElement('span');
  target.className = 'MuiOutlinedInput-notchedOutline';
  const inner = document.createElement('i');
  inner.className = 'inner';
  target.append(inner);
  const sibling = document.createElement('input');
  root.append(target, sibling);
  document.body.append(root);
  return { root, target };
};

describe('slot selector resolution', () => {
  it('resolves :scope direct child and descendant selectors', () => {
    const { root, target } = mount();
    expect(resolveSlotElement(root, ':scope > .MuiOutlinedInput-notchedOutline')).toBe(target);
    expect(resolveSlotElement(root, ':scope .inner')).toBe(target.querySelector('.inner'));
    expect(resolveSlotElement(root, ':scope')).toBe(root);
  });

  it('returns null for empty or unresolved selectors', () => {
    const { root } = mount();
    expect(resolveSlotElement(root, '')).toBeNull();
    expect(resolveSlotElement(null, ':scope')).toBeNull();
    expect(resolveSlotElement(root, ':scope > .missing')).toBeNull();
  });

  it('normalizes the :scope prefix', () => {
    expect(normalizeScopeSelector(':scope')).toBe('');
    expect(normalizeScopeSelector(':scope > .a')).toBe('.a');
    expect(normalizeScopeSelector(':scope .a')).toBe('.a');
    expect(normalizeScopeSelector('.a')).toBeNull();
    expect(normalizeScopeSelector('')).toBeNull();
  });
});
