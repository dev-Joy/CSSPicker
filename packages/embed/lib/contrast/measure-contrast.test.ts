import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyInlineStylePreview, clearInlineStylePreview } from '../preview/inline-style';
import { stubCanvasColors } from '../testing/canvas-colors';
import { cleanupDom } from '../testing/render';
import { type ContrastEntry, isHovered, measureContrast } from './measure-contrast';

// INT-20261225-011042 — 비율은 손으로 계산한 값이다.

beforeEach(stubCanvasColors);
afterEach(() => {
  clearInlineStylePreview(document);
  vi.restoreAllMocks();
  cleanupDom();
  document.head.replaceChildren();
});

const BASE = 'color: black; background-color: white; font-size: 16px';

const add = (style = BASE): HTMLElement => {
  document.body.innerHTML = `<main><p id="t" data-cp-mount="i-1" style="${style}">글자</p></main>`;
  return document.querySelector('#t') as HTMLElement;
};
const preview = (declarations: readonly ContrastEntry[]): void => {
  applyInlineStylePreview(document, {
    changeId: 'change-1',
    target: { scope: 'instance', mountTokens: ['i-1'] },
    declarations,
  });
};
const measure = (style: string, ...declarations: readonly ContrastEntry[]) => {
  const element = add(style);
  preview(declarations);
  return measureContrast(element, declarations);
};
const color = (value: string): ContrastEntry => ({ property: 'color', value });
const background = (value: string): ContrastEntry => ({ property: 'background-color', value });
const near = (value: number) => expect.closeTo(value, 2);
const before = (ratio: number, threshold = 4.5) => ({
  reading: { kind: 'ratio', ratio: near(ratio) },
  threshold,
});

describe('measureContrast', () => {
  it('reads nothing when no related property changed', () => {
    const element = add();
    const read = vi.spyOn(window, 'getComputedStyle');
    expect(measureContrast(element, [{ property: 'padding', value: '4px' }])).toBeNull();
    expect(measureContrast(element, [])).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('warns with the original ratio (AC-1·AC-5)', () => {
    expect(measure(BASE, color('yellow'))).toMatchObject({
      kind: 'low',
      after: near(1.07),
      threshold: 4.5,
      before: before(21),
    });
    expect(measure(BASE, background('black'))).toMatchObject({ after: 1, before: before(21) });
    expect(measure('color: yellow; background-color: white', color('black'))).toBeNull();
  });

  it('judges the final colors of both changes (AC-4)', () => {
    expect(measure(BASE, color('yellow'), background('black'))).toBeNull();
    expect(measure(BASE, color('white'), background('white'))).toMatchObject({ after: 1 });
  });

  it('judges again when only the size changed (AC-2)', () => {
    const gray = 'color: #777777; background-color: white';
    const size = (value: string): ContrastEntry => ({ property: 'font-size', value });
    expect(measure(`${gray}; font-size: 16px`, size('24px'))).toBeNull();
    expect(measure(`${gray}; font-size: 24px`, size('16px'))).toMatchObject({
      after: near(4.48),
      threshold: 4.5,
      before: before(4.48, 3),
    });
  });

  it('compares both colors, not the ratio, with the original (AC-21)', () => {
    const style = 'color: yellow; background-color: white';
    expect(measure(style, color('white'), background('yellow'))).toMatchObject({
      after: near(1.07),
      before: before(1.07),
    });
    expect(measure(style, color('yellow'), background('white'))).toBeNull();
  });

  it('keeps an unknown original', () => {
    expect(measure('color: transparent; background-color: white', color('yellow'))).toMatchObject({
      kind: 'low',
      before: { reading: { kind: 'unknown' } },
    });
    expect(
      measure(`${BASE}; font-size: 0px`, color('yellow'), { property: 'font-size', value: '16px' }),
    ).toMatchObject({ kind: 'low', before: null });
  });

  it('does not lift the preview unless the ratio is low', () => {
    const element = add(`${BASE}; background-image: url(a.png)`);
    preview([color('yellow')]);
    const set = vi.spyOn(element.style, 'setProperty');
    expect(measureContrast(element, [color('yellow')])).toEqual({ kind: 'unknown' });
    element.style.backgroundImage = 'none';
    element.style.color = '#000';
    set.mockClear();
    expect(measureContrast(element, [color('black')])).toBeNull();
    expect(set).not.toHaveBeenCalled();
  });

  it('uses the shown color of a variable only when its color is known (AC-15)', () => {
    const element = add('color: yellow; background-color: white');
    const shown = { property: 'color', value: 'var(--a)' };
    document.body.style.color = 'black';
    expect(measureContrast(element, [shown])).toEqual({ kind: 'unknown' });
    expect(measureContrast(element, [{ property: 'color', value: 'VAR(--a)' }])).toEqual({
      kind: 'unknown',
    });
    expect(measureContrast(element, [{ ...shown, property: 'background' }])).toEqual({
      kind: 'unknown',
    });
    // 뒤의 값이 이긴다.
    expect(measureContrast(element, [shown, color('yellow')])).toBeNull();
    expect(
      measureContrast(element, [{ ...shown, property: 'background-color' }, background('')]),
    ).toBeNull();
    element.setAttribute('data-cp-preview', 'a');
    document.head.innerHTML =
      '<style id="__csspicker_preview__">[data-cp-preview~="a"] { color: yellow !important; }</style>';
    element.style.color = 'black';
    // 넘겨받은 색값(black)이 아니라 화면의 색을 쓴다.
    expect(measureContrast(element, [{ ...shown, tokenValue: 'black' }])).toMatchObject({
      after: near(1.07),
      before: before(21),
    });
    document.body.removeAttribute('style');
  });

  it('leaves the page as it was, preview included (AC-20)', () => {
    for (const style of [BASE, `${BASE}; color: black !important`, 'background-color: white']) {
      const element = add(style);
      element.setAttribute('data-cp-preview', 'a');
      document.head.innerHTML =
        '<style id="__csspicker_preview__">[data-cp-preview~="a"] { background-color: white !important; }</style>';
      preview([color('yellow'), { property: 'font-size', value: '20px' }]);
      const parent = element.parentElement as HTMLElement;
      parent.scrollTop = 40;
      const animation = {
        transitionProperty: 'color',
        currentTime: 30,
        effect: { getComputedTiming: () => ({ endTime: 200 }) },
      };
      const seen: number[] = [];
      parent.getAnimations = () => [animation as unknown as CSSTransition];
      const read = window.getComputedStyle.bind(window);
      vi.spyOn(window, 'getComputedStyle').mockImplementation((...args) => {
        seen.push(animation.currentTime);
        return read(...args);
      });
      const html = document.documentElement.outerHTML;
      expect(measureContrast(element, [color('yellow')])).toMatchObject({ kind: 'low' });
      expect(document.documentElement.outerHTML).toBe(html);
      expect(parent.scrollTop).toBe(40);
      expect(new Set(seen)).toEqual(new Set([200]));
      expect(animation.currentTime).toBe(30);
      vi.mocked(window.getComputedStyle).mockRestore();
      clearInlineStylePreview(document);
    }
  });
});

describe('isHovered', () => {
  it('sees the pointer and the pinned hover', () => {
    const element = add();
    expect(isHovered(element)).toBe(false);
    element.setAttribute('data-cp-force-hover', 'true');
    expect(isHovered(element)).toBe(true);
    element.removeAttribute('data-cp-force-hover');
    vi.spyOn(element, 'matches').mockImplementation((selector) => selector.includes(':hover'));
    expect(isHovered(element)).toBe(true);
  });
});
