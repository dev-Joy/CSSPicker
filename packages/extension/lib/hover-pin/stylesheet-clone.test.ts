import { afterEach, describe, expect, it } from 'vitest';
import {
  crossOriginSheet,
  mediaRule,
  previewSheet,
  shadowOverlaySheet,
  layerBlock,
  layerStatement,
  sheet,
  styleRule,
} from '../testing/synthetic-style-sheets';
import {
  FORCE_HOVER_SELECTOR,
  applyForceHover,
  clearForceHovers,
  cloneHoverRules,
} from './stylesheet-clone';

const target = (): HTMLDivElement => {
  const element = document.createElement('div');
  document.body.append(element);
  return element;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('cloneHoverRules', () => {
  it('replaces :hover selectors and skips rules without :hover', () => {
    const element = target();
    const result = cloneHoverRules(element, document, [
      sheet([styleRule('button:hover', 'color: red;'), styleRule('.plain', 'color: blue;')]),
    ]);

    expect(result.cloned).toBe(1);
    expect(result.blocked).toBe(0);
    expect(result.css).toBe(`button${FORCE_HOVER_SELECTOR} { color: red; }`);
  });

  it('recursively clones @media and @supports group rules', () => {
    const element = target();
    const media = mediaRule([styleRule('.card:hover', 'background: blue;')]);
    const supports = {
      ...mediaRule([styleRule('.chip:hover', 'color: green;')]),
      cssText: '@supports (display: grid) { … }',
    };

    const result = cloneHoverRules(element, document, [sheet([media, supports])]);

    expect(result.cloned).toBe(2);
    expect(result.css).toContain('@media (min-width: 1px) {');
    expect(result.css).toContain(`.card${FORCE_HOVER_SELECTOR} { background: blue; }`);
    expect(result.css).toContain('@supports (display: grid) {');
    expect(result.css).toContain(`.chip${FORCE_HOVER_SELECTOR} { color: green; }`);
  });

  it('recursively clones @layer blocks preserving the layer header and ignores @layer statements', () => {
    const element = target();
    const statement = layerStatement('theme', 'base', 'components', 'utilities');
    const layer = layerBlock('utilities', [
      styleRule('.bg-sky-600:hover', 'background: rgb(3, 105, 161);'),
    ]);

    const result = cloneHoverRules(element, document, [sheet([statement, layer])]);

    expect(result.cloned).toBe(1);
    expect(result.css).toContain('@layer utilities {');
    expect(result.css).toContain(
      `.bg-sky-600${FORCE_HOVER_SELECTOR} { background: rgb(3, 105, 161); }`,
    );
    expect(result.css).not.toContain('@layer theme, base, components, utilities;');
  });

  it('excludes the preview style, shadow root sheets and counts blocked CORS sheets (E-02)', () => {
    const element = target();
    const result = cloneHoverRules(element, document, [
      previewSheet(),
      shadowOverlaySheet(),
      crossOriginSheet(),
      sheet([styleRule('a:hover', 'color: red;')]),
    ]);

    expect(result.cloned).toBe(1);
    expect(result.blocked).toBe(1);
    expect(result.css).not.toContain('.MuiButton-root');
  });

  it('returns an empty clone when there is no target element', () => {
    const result = cloneHoverRules(null, document, [sheet([styleRule('a:hover')])]);
    expect(result).toEqual({ css: '', cloned: 0, blocked: 0 });
  });
});

describe('applyForceHover / clearForceHovers', () => {
  it('adds and removes the reserved attribute (NFR-04)', () => {
    const element = target();
    applyForceHover(element, true);
    expect(element.getAttribute('data-cp-force-hover')).toBe('true');
    applyForceHover(element, false);
    expect(element.hasAttribute('data-cp-force-hover')).toBe(false);
  });

  it('clears stale force-hover attributes from the document', () => {
    const first = target();
    const second = target();
    applyForceHover(first, true);
    applyForceHover(second, true);

    clearForceHovers(document);

    expect(document.querySelectorAll('[data-cp-force-hover]')).toHaveLength(0);
  });
});
