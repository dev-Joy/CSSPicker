import { describe, expect, it, vi } from 'vitest';
import { STYLE_PREVIEW_CONTEXT_PROPERTIES } from './schemas/style-preview.js';
import {
  STYLE_PREVIEW_PROPERTIES,
  validateStylePreviewDeclaration,
} from './style-preview-safety.js';

describe('STYLE_PREVIEW_PROPERTIES (INT-20261224-123630 FR-3)', () => {
  it('is a unique lowercase list that covers every context property', () => {
    expect(new Set(STYLE_PREVIEW_PROPERTIES).size).toBe(STYLE_PREVIEW_PROPERTIES.length);
    for (const property of STYLE_PREVIEW_PROPERTIES) {
      expect(property).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
    }
    for (const property of STYLE_PREVIEW_CONTEXT_PROPERTIES) {
      expect(STYLE_PREVIEW_PROPERTIES).toContain(property);
    }
  });
});

describe('validateStylePreviewDeclaration (INT-20261224-123630 FR-4)', () => {
  it.each([
    ['display', 'grid'],
    ['grid-template-columns', 'repeat(3, 1fr)'],
    ['grid-template-columns', 'repeat(1, 1fr)'],
    ['grid-template-columns', 'repeat( 24 , minmax(0, 1fr))'],
    ['grid-template-columns', 'repeat(auto-fit, minmax(120px, 1fr))'],
    ['grid-template-columns', 'REPEAT(AUTO-FILL, minmax(8rem, 1fr))'],
    ['grid-template-columns', '[full-start] 1fr fit-content(20%) [full-end]'],
    ['grid-column', '1 / span 2'],
    ['aspect-ratio', '16/9'],
    ['flex', '1 1 0%'],
    ['justify-content', 'space-between'],
    ['width', 'calc(100% - (2 * 16px))'],
    ['width', 'calc((100% + 8px) / 3)'],
    ['width', 'min(100%, 320px)'],
    ['font-size', 'clamp(1rem, 2vw, max(2rem, 24px))'],
    ['margin-left', '-8px'],
    ['color', '#fff'],
    ['background-color', 'rgb(0 0 255 / 50%)'],
    ['border-color', 'hsla(210, 50%, 40%, 0.5)'],
    ['box-shadow', '0 4px 12px rgba(0, 0, 0, 0.08), inset 0 0 0 1px hsl(0 0% 90%)'],
  ])('accepts %s: %s', (property, value) => {
    expect(validateStylePreviewDeclaration(property, value)).toEqual({
      ok: true,
      property,
      value,
    });
  });

  it('returns the lowercased property and trimmed value', () => {
    expect(
      validateStylePreviewDeclaration('  Grid-Template-Columns ', '  repeat(3, 1fr) '),
    ).toEqual({
      ok: true,
      property: 'grid-template-columns',
      value: 'repeat(3, 1fr)',
    });
  });

  it.each([
    ['position', 'fixed'],
    ['POSITION', 'fixed'],
    [' position ', 'fixed'],
    ['z-index', '2147483647'],
    ['all', 'unset'],
    ['inset', '0'],
    ['top', '0'],
    ['transform', 'none'],
    ['content', 'none'],
    ['behavior', 'none'],
    ['-moz-binding', 'none'],
    ['--x', '1px'],
    ['--color', 'red'],
    ['', 'red'],
    ['color:red;position', 'fixed'],
    ['pos\\69tion', 'fixed'],
    ['color/**/', 'red'],
  ])('rejects the property %j: %s', (property, value) => {
    expect(validateStylePreviewDeclaration(property, value)).toEqual({ ok: false });
  });

  it.each([
    ['empty', ''],
    ['blank', '   '],
    ['semicolon', 'red; position: fixed'],
    ['trailing semicolon', 'red;'],
    ['brace', 'red } body { color: red'],
    ['angle bracket', '</style>'],
    ['!important', 'red !important'],
    ['!important without space', 'red!IMPORTANT'],
    ['!important with inner space', 'red ! important'],
    ['double quote', '"red"'],
    ['single quote', "'red'"],
    ['newline', 'red\nblue'],
    ['trailing newline', 'red\n'],
    ['tab', 'red\tblue'],
    ['null character', 'red\u0000'],
    ['delete character', 'red\u007f'],
    ['C1 control character', 'red\u0085'],
    ['escaped url', '\\75 rl(http://x)'],
    ['escaped function letters', 'u\\72l(http://x)'],
    ['trailing backslash', 'red\\'],
    ['comment', 'red /* c */'],
    ['comment inside a function name', 'ur/**/l(http://x)'],
    ['unterminated comment', 'red /*'],
  ])('rejects a value with %s', (_label, value) => {
    expect(validateStylePreviewDeclaration('color', value)).toEqual({ ok: false });
  });

  it.each([
    'url(http://x)',
    'URL(http://x)',
    'uRl( http://x )',
    'url (http://x)',
    'src(http://x)',
    'image-set(a 1x)',
    '-webkit-image-set(a 1x)',
    'cross-fade(red, blue)',
    '-webkit-cross-fade(red, blue, 50%)',
    'var(--x)',
    'VAR(--x)',
    'var (--x)',
    'var\u00a0(--x)',
    'attr(data-x)',
    'env(safe-area-inset-top)',
    'expression(alert(1))',
    'element(#a)',
    'paint(worklet)',
    'linear-gradient(red, blue)',
    'xcalc(1px)',
    '-calc(1px)',
    'calc-size(auto, size)',
    'calc(var(--x) + 1px)',
    'calc(1px + (env(x)))',
    'min(1px,url(http://x))',
    'rgb(0 0 0) url(http://x)',
  ])('rejects the function in %s', (value) => {
    expect(validateStylePreviewDeclaration('width', value)).toEqual({ ok: false });
  });

  it.each([
    'repeat(0, 1fr)',
    'repeat(25, 1fr)',
    'repeat(1000, 1fr)',
    'repeat( 1000 , 1fr)',
    'REPEAT(1000, 1fr)',
    'repeat (1000, 1fr)',
    'repeat(-1, 1fr)',
    'repeat(+3, 1fr)',
    'repeat(2.5, 1fr)',
    'repeat(1e3, 1fr)',
    'repeat(calc(1000), 1fr)',
    'repeat(, 1fr)',
    'repeat()',
    'repeat(auto, 1fr)',
    'repeat(3, 1fr) repeat(1000, 1fr)',
  ])('rejects the repeat count in %s', (value) => {
    expect(validateStylePreviewDeclaration('grid-template-columns', value)).toEqual({ ok: false });
  });

  it('limits the trimmed value to 200 characters', () => {
    expect(validateStylePreviewDeclaration('color', ` ${'a'.repeat(200)} `).ok).toBe(true);
    expect(validateStylePreviewDeclaration('color', 'a'.repeat(201)).ok).toBe(false);
  });

  it('allows safe gradients on background and background-image while rejecting url/var', () => {
    expect(
      validateStylePreviewDeclaration(
        'background',
        'linear-gradient(135deg, #ff6b6b, #feca57, #48dbfb)',
      ),
    ).toEqual({
      ok: true,
      property: 'background',
      value: 'linear-gradient(135deg, #ff6b6b, #feca57, #48dbfb)',
    });
    expect(
      validateStylePreviewDeclaration(
        'background-image',
        'radial-gradient(circle, rgba(255, 0, 128, 0.8), hsl(210, 90%, 55%))',
      ).ok,
    ).toBe(true);
    expect(
      validateStylePreviewDeclaration('background-image', 'conic-gradient(red, yellow, blue)').ok,
    ).toBe(true);
    expect(
      validateStylePreviewDeclaration('background-image', 'repeating-linear-gradient(red, blue)')
        .ok,
    ).toBe(true);
    expect(
      validateStylePreviewDeclaration('background-image', 'linear-gradient(red, var(--c))').ok,
    ).toBe(false);
    expect(
      validateStylePreviewDeclaration('background', 'url(https://evil.example)').ok,
    ).toBe(false);
  });
});

describe('배치 값 문법 (INT-20261225-011031)', () => {
  const isValid = (property: string, value: string): boolean =>
    validateStylePreviewDeclaration(property, value).ok;

  it.each<[string, readonly string[]]>([
    ['flex-direction', ['row', 'column-reverse', 'ROW', 'inherit', 'revert-layer']],
    ['gap', ['0', '10px', '.5rem', '1.5em 20%', 'normal', 'calc(1rem + (2px * 3))', '2dvh']],
    ['row-gap', ['0px', 'normal', 'clamp(4px, 1vw, 12px)', 'max(1px, 2cqi)']],
    ['column-gap', ['1e1px', '+4px']],
    ['justify-content', ['normal', 'space-evenly', 'safe center', 'left', 'flex-end', 'stretch']],
    ['align-items', ['normal', 'stretch', 'last baseline', 'self-end', 'unsafe end']],
    ['justify-items', ['legacy', 'legacy center', 'left', 'self-start', 'baseline']],
    [
      'grid-template-columns',
      [
        'none',
        'subgrid [a] [b]',
        '100px 100.5px [end]',
        'auto min-content 1fr',
        'repeat(24, minmax(0, 1fr))',
        'repeat( auto-fit , minmax( min(100%, 12rem) , 1fr ) ) 2fr',
        '[a] repeat(2, [b] 1fr [c]) minmax(0px, max-content)',
        'minmax(calc(10px + 1em), 1fr)',
      ],
    ],
  ])('%s 의 올바른 값을 받는다', (property, values) => {
    expect(values.filter((value) => !isValid(property, value))).toEqual([]);
  });

  it.each<[string, readonly string[]]>([
    ['flex-direction', ['가', 'col', 'row column', 'row wrap']],
    [
      'gap',
      ['abc', '10', '10pz', '10p', '10deg', '1fr', 'auto', '-4px', '1px 2px 3px', '10.px'].concat([
        'calc(10pz)',
        'calc(5)',
        '(1px)',
        'calc(1px',
        '1px)',
        'min(abc)',
        'repeat(2, 1px)',
        '10px,20px',
        'rgb(1px)',
      ]),
    ],
    ['row-gap', ['1px 2px', '1s']],
    ['justify-content', ['middle', 'baseline', 'self-start', 'center center', 'safe']],
    ['align-items', ['이상한값', 'left', 'space-between', 'top', 'safe stretch']],
    ['justify-items', ['space-between', 'middle']],
    [
      'grid-template-columns',
      ['3', 'abc', '1fr 10', '-1fr', '10pz', 'repeat(2.5, 1fr)', 'repeat(25, 1fr)'].concat([
        'repeat(3)',
        'repeat(3, )',
        'minmax(1fr)',
        'minmax(1fr, 10px)',
        'none 1fr',
        'repeat(2, repeat(2, 1fr))',
        '1fr)',
      ]),
    ],
  ])('%s 의 잘못된 값을 거부한다', (property, values) => {
    expect(values.filter((value) => isValid(property, value))).toEqual([]);
  });

  it('브라우저가 모르는 값은 거부한다', () => {
    vi.stubGlobal('CSS', { supports: (_: string, value: string) => value !== 'clamp(1px, 2px)' });
    expect(isValid('gap', 'clamp(1px, 2px)')).toBe(false);
    expect(isValid('gap', '4px')).toBe(true);
    vi.unstubAllGlobals();
  });

  it('길고 뒤섞인 값도 바로 끝낸다', () => {
    const started = performance.now();
    for (const value of ['1fr '.repeat(400) + 'x', '('.repeat(1500), 'calc('.repeat(300) + '1px']) {
      expect(isValid('grid-template-columns', value)).toBe(false);
    }
    expect(performance.now() - started).toBeLessThan(200);
  });
});
