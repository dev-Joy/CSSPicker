import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom } from '../testing/render';
import { compareDeclarations, rgbaOf, type ExpectedDeclaration } from './compare-values';

// INT-20261225-011035 AC-3·AC-4 — happy-dom 은 배치를 계산하지 않는다. `%`·flex 판정은 e2e 가 확인한다.

let probeRoot: ShadowRoot;
let target: HTMLElement;

beforeEach(() => {
  const host = document.createElement('div');
  probeRoot = host.attachShadow({ mode: 'open' });
  const parent = document.createElement('div');
  parent.style.cssText = 'display: block; font-size: 20px';
  target = document.createElement('div');
  parent.append(target);
  document.body.append(host, parent);
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanupDom();
});

const compare = (
  css: string,
  expected: readonly ExpectedDeclaration[],
  overridden?: readonly string[],
) => {
  target.style.cssText = css;
  return compareDeclarations(target, expected, probeRoot, overridden);
};

/** 1x1 canvas 대역. 색 이름을 주어진 rgba 로 바꾼다. */
const stubCanvas = (colors: Readonly<Record<string, readonly number[]>>) => {
  let fill = '';
  const context = {
    get fillStyle() {
      return fill;
    },
    set fillStyle(value: string) {
      if (value.startsWith('#') || value in colors) {
        fill = value;
      }
    },
    fillRect: () => undefined,
    getImageData: () => ({ data: colors[fill] }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
};

const unknown = { kind: 'unknown', reason: 'not-comparable' };

describe('compareDeclarations', () => {
  it('compares colors by rgba and stays unknown when the color cannot be converted', () => {
    const blue = [{ property: 'color', value: 'blue' }];
    expect(compare('color: rgb(0, 0, 255)', blue)).toEqual(unknown);

    stubCanvas({
      blue: [0, 0, 255, 255],
      'rgb(0, 0, 255)': [0, 0, 255, 255],
      'rgb(0, 0, 200)': [0, 0, 200, 255],
    });
    expect(compare('color: rgb(0, 0, 255)', blue)).toEqual({ kind: 'match' });
    expect(compare('color: rgb(0, 0, 200)', blue)).toEqual({
      kind: 'mismatch',
      diffs: [{ property: 'color', expected: 'blue', actual: 'rgb(0, 0, 200)' }],
    });
  });

  it.each([
    ['rgb(200 30 40 / 10%)', 'rgb(200 30 40)', 26],
    ['rgb(200 30 40/0.1)', 'rgb(200 30 40)', 26],
    ['rgba(200, 30, 40, 0.1)', 'rgb(200, 30, 40)', 26],
    ['rgba(200, 30, 40, 10%)', 'rgb(200, 30, 40)', 26],
    ['hsl(222, 47%, 11%, 0.5)', 'hsl(222, 47%, 11%)', 128],
    ['hsl(222 47% 11% / 0.5)', 'hsl(222 47% 11%)', 128],
    ['rgb(200, 30, 40)', 'rgb(200, 30, 40)', 255],
    ['rgb(200 30 40 / 150%)', 'rgb(200 30 40)', 255],
  ])('paints %s without its alpha', (color, opaque, alpha) => {
    stubCanvas({ [opaque]: [1, 2, 3, 255] });
    expect(rgbaOf(document, color)).toEqual([1, 2, 3, alpha]);
  });

  it('resolves em against the element font size within 0.5px', () => {
    const expected = [{ property: 'padding-left', value: '1.25em' }];
    expect(compare('font-size: 16px; padding-left: 20.4px', expected)).toEqual({ kind: 'match' });
    expect(compare('font-size: 16px; padding-left: 20.6px', expected)).toMatchObject({
      kind: 'mismatch',
    });
  });

  it('does not let the 0.5px tolerance hide a letter-spacing difference', () => {
    expect(
      compare('letter-spacing: 0.1px', [{ property: 'letter-spacing', value: '0.4px' }]),
    ).toMatchObject({ kind: 'mismatch' });
  });

  it('does not let the tolerance hide a font-size or line-height difference', () => {
    const size = [{ property: 'font-size', value: '14.4px' }];
    expect(compare('font-size: 14px', size)).toMatchObject({ kind: 'mismatch' });
    expect(compare('font-size: 14.41px', size)).toEqual({ kind: 'match' });
    expect(compare('font-size: 20px', [{ property: 'font-size', value: '102%' }])).toMatchObject({
      kind: 'mismatch',
    });
    expect(
      compare('line-height: 20px', [{ property: 'line-height', value: '20.4px' }]),
    ).toMatchObject({ kind: 'mismatch' });
  });

  it('expands shorthands and reports the requested property once', () => {
    const expected = [{ property: 'padding', value: '8px 16px' }];
    expect(compare('padding: 8px 16px', expected)).toEqual({ kind: 'match' });
    expect(compare('padding: 8px 12px', expected)).toMatchObject({
      kind: 'mismatch',
      diffs: [{ property: 'padding', expected: '8px 16px' }],
    });
  });

  it('lets a later declaration win inside one item', () => {
    expect(
      compare('padding: 8px; padding-left: 20px', [
        { property: 'padding', value: '8px' },
        { property: 'padding-left', value: '20px' },
      ]),
    ).toEqual({ kind: 'match' });
  });

  it('compares var() only with a known token value', () => {
    const value = 'var(--primary)';
    expect(compare('color: blue', [{ property: 'color', value }])).toEqual(unknown);
    expect(compare('color: blue', [{ property: 'color', value, tokenValue: 'blue' }])).toEqual({
      kind: 'match',
    });
  });

  it.each([
    ['width', 'auto', 'width: auto'],
    ['margin', '0 auto', 'margin: 0 auto'],
    ['width', 'fit-content', 'width: fit-content'],
    ['height', '50%', 'height: 50%'],
    ['transform', 'translateY(-50%)', 'transform: translateY(-50%)'],
    ['translate', '0 -50%', 'translate: 0 -50%'],
    ['transform-origin', 'bottom left', 'transform-origin: bottom left'],
    ['perspective-origin', 'center', 'perspective-origin: center'],
    ['left', '50%', 'position: relative; left: 50%'],
    ['grid-template-columns', '1fr 1fr', 'grid-template-columns: 1fr 1fr'],
    ['color', 'inherit', 'color: inherit'],
    ['no-such-property', '1px', ''],
    ['color', 'no-such-color', 'color: red'],
  ])('leaves %s: %s unknown', (property, value, css) => {
    expect(compare(css, [{ property, value }])).toEqual(unknown);
  });

  it('is unknown when flex or absolute layout may explain a different size', () => {
    const expected = [{ property: 'width', value: '100px' }];
    expect(compare('width: 80px', expected)).toMatchObject({ kind: 'mismatch' });
    expect(compare('width: 80px; position: absolute', expected)).toEqual(unknown);
    (target.parentElement as HTMLElement).style.display = 'flex';
    expect(compare('width: 80px', expected)).toEqual(unknown);
    expect(compare('width: 100px', expected)).toEqual({ kind: 'match' });
  });

  it('is unknown when the base of a percentage is not the parent width', () => {
    const expected = [{ property: 'padding-left', value: '10%' }];
    expect(compare('position: absolute; padding-left: 10%', expected)).toEqual(unknown);
    (target.parentElement as HTMLElement).style.display = 'grid';
    expect(compare('padding-left: 10%', expected)).toEqual(unknown);
  });

  it('prefers a proven mismatch over an unknown value', () => {
    expect(
      compare('width: auto; padding-left: 4px', [
        { property: 'width', value: 'auto' },
        { property: 'padding-left', value: '8px' },
      ]),
    ).toEqual({
      kind: 'mismatch',
      diffs: [{ property: 'padding-left', expected: '8px', actual: '4px' }],
    });
  });

  it('ignores width and color when no border is requested', () => {
    const expected = [{ property: 'border', value: 'none' }];
    expect(compare('border: none', expected)).not.toMatchObject({ kind: 'mismatch' });
    const styleOnly = [
      { property: 'border-top-width', value: '3px' },
      { property: 'border-top-style', value: 'none' },
    ];
    expect(compare('border-top: 0 solid red', styleOnly)).toEqual({ kind: 'match' });
    expect(compare('border-top: 2px solid red', styleOnly)).toMatchObject({ kind: 'mismatch' });
  });

  it('ignores the empty shadows Tailwind adds', () => {
    const empty = 'rgba(0, 0, 0, 0) 0px 0px 0px 0px';
    expect(
      compare(`box-shadow: ${empty}, ${empty}, rgb(0, 0, 0) 0px 4px 6px 0px`, [
        { property: 'box-shadow', value: 'rgb(0, 0, 0) 0px 4px 6px 0px' },
      ]),
    ).toEqual({ kind: 'match' });
    expect(compare(`box-shadow: ${empty}`, [{ property: 'box-shadow', value: 'none' }])).toEqual({
      kind: 'match',
    });
  });

  it.each([
    ['padding-left', 'calc(1px * sibling-index())', 'padding-left: 1px'],
    ['padding-left', 'env(safe-area-inset-left, 4px)', 'padding-left: 4px'],
    ['padding-left', 'attr(data-gap px, 4px)', 'padding-left: 4px'],
    ['padding-left', '--gap(4px)', 'padding-left: 4px'],
    ['padding-left', '1lh', 'padding-left: 1lh'],
    ['padding-left', '2cqw', 'padding-left: 2cqw'],
    ['padding-left', '2newunit', 'padding-left: 2newunit'],
    ['text-align', 'match-parent', 'text-align: match-parent'],
  ])('leaves %s: %s unknown because its context is not reproduced', (property, value, css) => {
    expect(compare(css, [{ property, value }])).toEqual(unknown);
  });

  it('gives the probe the colors and color scheme of the page', () => {
    (target.parentElement as HTMLElement).style.cssText = 'display: block; color: rgb(1, 2, 3)';
    const probes: string[] = [];
    const append = probeRoot.append.bind(probeRoot);
    vi.spyOn(probeRoot, 'append').mockImplementation((...nodes) => {
      const outer = nodes[0] as HTMLElement;
      probes.push(outer.style.color, (outer.firstElementChild as HTMLElement).style.colorScheme);
      append(...nodes);
    });
    compare('color-scheme: dark', [{ property: 'padding-left', value: '8px' }]);
    expect(probes).toEqual(['rgb(1, 2, 3)', 'dark']);
  });

  it('compares the radius that is drawn, not the number', () => {
    const size = (width: number, height: number) => {
      vi.spyOn(target, 'offsetWidth', 'get').mockReturnValue(width);
      vi.spyOn(target, 'offsetHeight', 'get').mockReturnValue(height);
      vi.spyOn(target, 'getClientRects').mockReturnValue([{}] as never);
    };
    const pill = [{ property: 'border-radius', value: '9999px' }];
    expect(compare('border-radius: 33554400px', pill)).toEqual(unknown);
    size(100, 40);
    expect(compare('border-radius: 33554400px', pill)).toEqual({ kind: 'match' });
    expect(compare('border-radius: 20px', pill)).toEqual({ kind: 'match' });
    expect(compare('border-radius: 19px', pill)).toMatchObject({ kind: 'mismatch' });
    // 나머지 모서리가 0 이면 20px 과 9999px 은 다르게 그려진다.
    const corner = [{ property: 'border-top-left-radius', value: '9999px' }];
    expect(compare('border-top-left-radius: 20px', corner)).toMatchObject({ kind: 'mismatch' });
  });

  it('compares colors inside a shadow by rgba', () => {
    stubCanvas({
      'rgb(0, 0, 0)': [0, 0, 0, 255],
      'oklab(0 0 0)': [0, 0, 0, 255],
    });
    const expected = [{ property: 'box-shadow', value: 'rgba(0, 0, 0, 0.1) 0px 1px 2px 0px' }];
    expect(compare('box-shadow: oklab(0 0 0 / 0.1) 0px 1px 2px 0px', expected)).toEqual({
      kind: 'match',
    });
    expect(compare('box-shadow: oklab(0 0 0 / 0.5) 0px 1px 2px 0px', expected)).toMatchObject({
      kind: 'mismatch',
    });
  });

  it('compares rgb exactly and leaves a one step difference after conversion unknown', () => {
    stubCanvas({
      'rgb(249, 250, 251)': [249, 250, 251, 255],
      'rgb(250, 250, 250)': [250, 250, 250, 255],
      'oklch(0.985 0.002 247.839)': [249, 250, 251, 255],
    });
    const color = (value: string) => [{ property: 'color', value }];
    const shadow = (value: string) => [
      { property: 'box-shadow', value: `${value} 0px 1px 2px 0px` },
    ];
    const gray = 'rgb(249, 250, 251)';
    const zinc = 'rgb(250, 250, 250)';
    const oklch = 'oklch(0.985 0.002 247.839)';
    expect(compare(`color: ${gray}`, color(zinc))).toMatchObject({ kind: 'mismatch' });
    expect(compare(`box-shadow: ${gray} 0px 1px 2px 0px`, shadow(zinc))).toMatchObject({
      kind: 'mismatch',
    });
    // happy-dom 은 color 속성의 oklch 를 읽지 못해 그림자로 확인한다.
    expect(compare(`box-shadow: ${oklch} 0px 1px 2px 0px`, shadow(gray))).toEqual({
      kind: 'match',
    });
    expect(compare(`box-shadow: ${oklch} 0px 1px 2px 0px`, shadow(zinc))).toEqual(unknown);
    // 옅은 색도 불투명한 색으로 바꿔 비교해야 차이가 사라지지 않는다.
    expect(
      compare(
        'box-shadow: oklch(0.985 0.002 247.839 / 0.1) 0px 1px 2px 0px',
        shadow('rgba(250, 250, 250, 0.1)'),
      ),
    ).toEqual(unknown);
  });

  it('leaves a one step difference unknown when the request is written in hsl or hwb', () => {
    stubCanvas({
      'rgb(59, 130, 246)': [59, 130, 246, 255],
      'rgb(60, 131, 246)': [60, 131, 246, 255],
      'rgb(62, 131, 246)': [62, 131, 246, 255],
    });
    // happy-dom 은 hsl 을 rgb 로 바꾸지 않으므로 브라우저가 계산한 값을 대신 넣는다.
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((node) => {
      const style = real(node);
      const read = style.getPropertyValue.bind(style);
      vi.spyOn(style, 'getPropertyValue').mockImplementation((name) =>
        read(name).replace(/(?:hsla?|hwb)\([^)]*\)/, 'rgb(60, 131, 246)'),
      );
      return style;
    });
    for (const value of ['hsl(217 91% 60%)', 'hsla(217, 91%, 60%, 1)']) {
      const color = [{ property: 'color', value }];
      expect(compare('color: rgb(60, 131, 246)', color)).toEqual({ kind: 'match' });
      expect(compare('color: rgb(59, 130, 246)', color)).toEqual(unknown);
      expect(compare('color: rgb(62, 131, 246)', color)).toMatchObject({ kind: 'mismatch' });
    }
    // happy-dom 은 color 속성의 hwb 를 읽지 못해 그림자로 확인한다.
    for (const value of ['hsl(217 91% 60%)', 'hwb(217 24% 4%)']) {
      const shadow = [{ property: 'box-shadow', value: `${value} 0px 1px 2px 0px` }];
      expect(compare('box-shadow: rgb(59, 130, 246) 0px 1px 2px 0px', shadow)).toEqual(unknown);
    }
    const rgb = [{ property: 'color', value: 'rgb(60, 131, 246)' }];
    expect(compare('color: rgb(59, 130, 246)', rgb)).toMatchObject({ kind: 'mismatch' });
  });

  it('converts a percentage radius with the element size', () => {
    const size = (width: number, height: number) => {
      vi.spyOn(target, 'offsetWidth', 'get').mockReturnValue(width);
      vi.spyOn(target, 'offsetHeight', 'get').mockReturnValue(height);
      vi.spyOn(target, 'getClientRects').mockReturnValue([{}] as never);
    };
    const circle = [{ property: 'border-radius', value: '50%' }];
    expect(compare('border-radius: 33554400px', circle)).toEqual(unknown);
    size(40, 40);
    expect(compare('border-radius: 33554400px', circle)).toEqual({ kind: 'match' });
    expect(compare('border-radius: 4px', circle)).toMatchObject({ kind: 'mismatch' });
    expect(compare('border-radius: calc(10% + 2px)', circle)).toEqual(unknown);
    size(100, 40);
    expect(compare('border-radius: 33554400px', circle)).toMatchObject({ kind: 'mismatch' });
  });

  it('uses the fractional size when it measures a radius', () => {
    // 37.5px 은 offsetWidth 에서 38 로 반올림된다.
    vi.spyOn(target, 'offsetWidth', 'get').mockReturnValue(38);
    vi.spyOn(target, 'offsetHeight', 'get').mockReturnValue(38);
    vi.spyOn(target, 'getClientRects').mockReturnValue([{}] as never);
    const circle = [{ property: 'border-radius', value: '50%' }];
    const border = 'box-sizing: border-box; width: 37.5px; height: 37.5px';
    expect(compare(`${border}; border-radius: 18.75px`, circle)).toEqual({ kind: 'match' });
    expect(compare(`${border}; border-radius: 18.25px`, circle)).toMatchObject({
      kind: 'mismatch',
    });
    const content = 'box-sizing: content-box; width: 25.5px; height: 25.5px; padding: 6px';
    expect(compare(`${content}; border-radius: 18.75px`, circle)).toEqual({ kind: 'match' });
    // 소수 크기를 모르면 반올림 오차만큼은 다르다고 단정하지 않는다.
    expect(compare('border-radius: 18.75px', circle)).toEqual(unknown);
    expect(compare('border-radius: 4px', circle)).toMatchObject({ kind: 'mismatch' });
  });

  it('is unknown when a float may explain a different display', () => {
    const expected = [{ property: 'display', value: 'inline' }];
    expect(compare('display: block', expected)).toMatchObject({ kind: 'mismatch' });
    expect(compare('display: block; float: left', expected)).toEqual(unknown);
  });

  it('skips longhands overridden by a later item', () => {
    const expected = [{ property: 'padding', value: '8px' }];
    expect(compare('padding: 8px; padding-left: 20px', expected, ['padding-left'])).toEqual({
      kind: 'match',
    });
    expect(compare('padding: 20px', expected, ['padding'])).toEqual({ kind: 'excluded' });
  });

  it('leaves no probe behind and does not touch the page element', () => {
    const attributes = () => Array.from(target.attributes, ({ name, value }) => [name, value]);
    target.style.cssText = 'padding-left: 4px';
    const before = attributes();
    compareDeclarations(target, [{ property: 'padding-left', value: '8px' }], probeRoot);
    expect(attributes()).toEqual(before);
    expect(probeRoot.childNodes).toHaveLength(0);

    vi.spyOn(window, 'getComputedStyle').mockImplementation(() => {
      throw new Error('boom');
    });
    expect(
      compareDeclarations(target, [{ property: 'padding-left', value: '8px' }], probeRoot),
    ).toEqual(unknown);
    expect(probeRoot.childNodes).toHaveLength(0);
  });
});
