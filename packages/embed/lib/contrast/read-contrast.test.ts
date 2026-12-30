import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom } from '../testing/render';
import { contrastRatio } from './contrast';
import { type ContrastTokenValues, readContrast } from './read-contrast';

// INT-20261225-011042 AC-5~AC-8·AC-15

afterEach(() => {
  vi.restoreAllMocks();
  cleanupDom();
  document.head.innerHTML = '';
  document.body.removeAttribute('style');
  document.documentElement.removeAttribute('style');
});

const read = (html: string, tokenValues?: ContrastTokenValues) => {
  document.body.innerHTML = html;
  const target = document.querySelector('#t');
  if (target === null) {
    throw new Error('missing target');
  }
  return readContrast(target, tokenValues);
};

const stubCanvas = (data: readonly number[]) => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillStyle: '',
    fillRect: () => undefined,
    getImageData: () => ({ data }),
  } as never);
};

const BLACK_TEXT = 'color: rgb(0, 0, 0)';
const unknown = { reading: { kind: 'unknown' } };
const ratio = (value: number) => ({
  reading: { kind: 'ratio', ratio: expect.closeTo(value, 6) },
});

describe('readContrast', () => {
  it('reads through transparent parents to an opaque ancestor', () => {
    expect(
      read(
        `<main style="background-color: rgb(0, 0, 0)"><div><p id="t" style="color: rgb(255, 255, 255)">글자</p></div></main>`,
      ),
    ).toEqual({
      reading: { ...ratio(21).reading, text: [255, 255, 255], background: [0, 0, 0] },
      threshold: 4.5,
    });
  });

  it('falls back to white when everything is transparent', () => {
    expect(read(`<p id="t" style="color: rgb(119, 119, 119)">글자</p>`)).toMatchObject(
      ratio(contrastRatio([119, 119, 119], [255, 255, 255])),
    );
  });

  it('blends translucent layers and translucent text from the bottom up', () => {
    // 흰색 → 빨강 50% = (255,127.5,127.5) → 파랑 20% = (204,102,153) → 검정 글자 50% = (102,51,76.5)
    expect(
      read(
        `<main style="background-color: rgb(255, 255, 255)"><div style="background-color: rgba(255, 0, 0, 0.5)"><p id="t" style="color: rgba(0, 0, 0, 0.5); background-color: rgba(0, 0, 255, 0.2)">글자</p></div></main>`,
      ),
    ).toMatchObject(ratio(contrastRatio([102, 51, 76.5], [204, 102, 153])));
  });

  it('reads color(srgb) values, including alpha and out-of-range channels', () => {
    // happy-dom 이 color() 를 버려 토큰 값으로 넣는다.
    expect(
      read(`<p id="t">글자</p>`, {
        color: 'color(srgb -0.1 0 0 / 0.5)',
        'background-color': 'color(srgb 1.2 1 1)',
      }),
    ).toMatchObject(ratio(contrastRatio([127.5, 127.5, 127.5], [255, 255, 255])));
  });

  it('uses the large text threshold', () => {
    expect(read(`<p id="t" style="${BLACK_TEXT}; font-size: 24px">글자</p>`)?.threshold).toBe(3);
    expect(
      read(`<p id="t" style="${BLACK_TEXT}; font-size: 19px; font-weight: 700">글자</p>`)
        ?.threshold,
    ).toBe(3);
  });

  it.each([
    'background-image: linear-gradient(red, blue)',
    'background-image: url(a.png); background-color: rgb(255, 255, 255)',
    'background-clip: text; background-color: rgb(255, 255, 255)',
    'opacity: 0.9; background-color: rgb(255, 255, 255)',
    'filter: brightness(0.5); background-color: rgb(255, 255, 255)',
    'mix-blend-mode: multiply; background-color: rgb(255, 255, 255)',
    'position: fixed',
    'position: absolute; background-color: rgba(255, 255, 255, 0.5)',
    'position: sticky',
    'backdrop-filter: blur(2px)',
  ])('is unknown for the element or its parent with %s', (css) => {
    expect(read(`<p id="t" style="${BLACK_TEXT}; ${css}">글자</p>`)).toMatchObject(unknown);
    expect(
      read(`<div style="${css}"><p id="t" style="${BLACK_TEXT}">글자</p></div>`),
    ).toMatchObject(unknown);
  });

  it('ignores images and positions behind an opaque background but not opacity', () => {
    const inside = (css: string) =>
      read(
        `<div style="${css}"><p id="t" style="${BLACK_TEXT}; background-color: rgb(255, 255, 255)">글자</p></div>`,
      );
    expect(inside('background-image: url(a.png); position: fixed')).toMatchObject(ratio(21));
    expect(inside('opacity: 0.5')).toMatchObject(unknown);
  });

  it('ignores boxes that are not painted', () => {
    expect(
      read(
        `<div style="display: contents; background-color: rgb(0, 0, 0); opacity: 0.5"><p id="t" style="${BLACK_TEXT}">글자</p></div>`,
      ),
    ).toMatchObject(ratio(21));
  });

  it('is unknown when the text is not painted with a visible color', () => {
    expect(read(`<p id="t" style="color: rgba(0, 0, 0, 0)">글자</p>`)).toMatchObject(unknown);
    // happy-dom 은 -webkit-text-fill-color 를 모른다.
    vi.spyOn(CSSStyleDeclaration.prototype, 'getPropertyValue').mockImplementation((name) =>
      name === '-webkit-text-fill-color' ? 'rgb(255, 0, 0)' : '',
    );
    expect(read(`<p id="t" style="${BLACK_TEXT}">글자</p>`)).toMatchObject(unknown);
  });

  it('is unknown on a dark default canvas', () => {
    const html = `<p id="t" style="${BLACK_TEXT}">글자</p>`;
    const matchMedia = vi.spyOn(window, 'matchMedia');
    document.documentElement.style.setProperty('color-scheme', 'dark');
    expect(read(html)).toMatchObject(unknown);
    document.documentElement.style.setProperty('color-scheme', 'light dark');
    matchMedia.mockReturnValue({ matches: false } as MediaQueryList);
    expect(read(html)).toMatchObject(ratio(21));
    matchMedia.mockReturnValue({ matches: true } as MediaQueryList);
    expect(read(html)).toMatchObject(unknown);
    document.documentElement.removeAttribute('style');
    document.head.innerHTML = '<meta name="color-scheme" content="dark">';
    expect(read(html)).toMatchObject(unknown);
    expect(
      read(`<p id="t" style="${BLACK_TEXT}; background-color: rgb(255, 255, 255)">글자</p>`),
    ).toMatchObject(ratio(21));
  });

  it('converts other color spaces only when the result is exact enough', () => {
    const html = `<p id="t" style="${BLACK_TEXT}">글자</p>`;
    const token = { 'background-color': 'oklch(0.5 0.1 200)' };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(read(html, token)).toMatchObject(unknown);
    stubCanvas([255, 255, 255, 255]);
    expect(read(html, token)).toMatchObject(ratio(21));
    stubCanvas([255, 255, 255, 128]);
    expect(read(html, token)).toMatchObject(unknown);
  });

  it('uses token values only for the changed side', () => {
    const html = `<p id="t" style="${BLACK_TEXT}; background-color: rgb(0, 0, 0)">글자</p>`;
    expect(read(html, { color: 'rgb(255, 255, 255)' })).toMatchObject(ratio(21));
    expect(read(html, { 'background-color': 'rgb(255, 255, 255)' })).toMatchObject(ratio(21));
    expect(read(html, { color: null })).toMatchObject(unknown);
    expect(read(html, { 'background-color': null })).toMatchObject(unknown);
    stubCanvas([255, 255, 255, 255]);
    expect(read(html, { color: 'currentcolor' })).toMatchObject(unknown);
  });

  it.each([
    ['no text', `<p id="t"></p>`],
    ['only whitespace', `<p id="t"> \n </p>`],
    ['only text inside children', `<p id="t"> <b>글자</b> </p>`],
    ['hidden text', `<p id="t" style="visibility: hidden">글자</p>`],
    ['removed text', `<p id="t" style="display: none">글자</p>`],
    ['a checkbox', `<input id="t" type="checkbox" value="on">`],
    ['an empty input', `<input id="t" value="">`],
  ])('returns null for %s', (_name, html) => {
    expect(read(html)).toBeNull();
  });

  it('reads the value of an input', () => {
    expect(
      read(
        `<input id="t" type="submit" value="로그인" style="${BLACK_TEXT}; background-color: rgb(255, 255, 255)">`,
      ),
    ).toMatchObject(ratio(21));
  });

  it('returns null for a detached element', () => {
    const detached = document.createElement('p');
    detached.textContent = '글자';
    expect(readContrast(detached)).toBeNull();
  });

  it('never touches the page', async () => {
    document.body.innerHTML = `<div style="background-color: rgba(0, 0, 0, 0.5)"><p id="t" style="${BLACK_TEXT}">글자</p></div>`;
    const before = document.documentElement.outerHTML;
    const observer = new MutationObserver(() => undefined);
    observer.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    readContrast(document.querySelector('#t') as Element, { color: 'red' });
    expect(observer.takeRecords()).toEqual([]);
    expect(document.documentElement.outerHTML).toBe(before);
    observer.disconnect();
  });
});
