import { afterEach, describe, expect, it } from 'vitest';
import { buildSlotSelector } from './slot-selector';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('buildSlotSelector', () => {
  it('returns :scope for the root itself and a relative path inside root', () => {
    document.body.innerHTML =
      '<div id="r" class="card"><ul><li>a</li><li class="item css-abc12">b</li></ul></div>';
    const root = document.getElementById('r') as Element;
    const target = document.querySelector('li.item') as Element;
    expect(buildSlotSelector(root, root)).toBe(':scope');
    const selector = buildSlotSelector(target, root);
    expect(selector).toBe(':scope > ul > li.item:nth-of-type(2)');
    expect(root.querySelector(selector)).toBe(target);
  });

  it('prefers data-slot attributes', () => {
    document.body.innerHTML = '<div id="r"><button data-slot="trigger">x</button></div>';
    const root = document.getElementById('r') as Element;
    expect(buildSlotSelector(root.firstElementChild as Element, root)).toBe(
      ':scope > button[data-slot="trigger"]',
    );
  });

  it('builds a body-relative path when root is unknown', () => {
    document.body.innerHTML = '<main><p class="x">t</p></main>';
    expect(buildSlotSelector(document.querySelector('p') as Element, null)).toBe('main > p.x');
  });
});
