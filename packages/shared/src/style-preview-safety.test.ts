import { describe, expect, it } from 'vitest';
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
    ['background', 'red'],
    ['background-image', 'none'],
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
});
