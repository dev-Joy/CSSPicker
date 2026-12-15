import { describe, expect, it } from 'vitest';
import {
  CSS_SAFETY_VIOLATIONS,
  validateSafePreviewCss,
  validateSafePreviewDeclaration,
} from './css-safety.js';

describe('validateSafePreviewCss', () => {
  it('allows normal CSS declarations and comments', () => {
    expect(validateSafePreviewCss('box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);')).toEqual({
      ok: true,
    });
    expect(
      validateSafePreviewCss(
        '/* soft elevation */ background: linear-gradient(135deg, #fff, #f5f5f5); border-radius: 12px;',
      ),
    ).toEqual({ ok: true });
    expect(validateSafePreviewCss('font-family: "Inter", \'Noto Sans KR\', sans-serif;')).toEqual({
      ok: true,
    });
    expect(validateSafePreviewCss('color: var(--brand-primary, #2563eb);')).toEqual({ ok: true });
  });

  it('blocks braces and angle brackets', () => {
    expect(validateSafePreviewCss('color: red; } body { display: none;')).toEqual({
      ok: false,
      reason: 'brace',
    });
    expect(validateSafePreviewCss('color: red; {')).toEqual({
      ok: false,
      reason: 'brace',
    });
    expect(validateSafePreviewCss('</style><script>alert(1)</script>')).toEqual({
      ok: false,
      reason: 'angle-bracket',
    });
    expect(validateSafePreviewCss('content: "a > b";')).toEqual({
      ok: false,
      reason: 'angle-bracket',
    });
  });

  it('blocks unterminated comments and strings', () => {
    expect(validateSafePreviewCss('color: red; /* unclosed')).toEqual({
      ok: false,
      reason: 'unterminated-comment',
    });
    expect(validateSafePreviewCss('content: "unclosed')).toEqual({
      ok: false,
      reason: 'unterminated-string',
    });
    expect(validateSafePreviewCss("content: 'unclosed")).toEqual({
      ok: false,
      reason: 'unterminated-string',
    });
    expect(validateSafePreviewCss('content: "escaped \\" quote";')).toEqual({ ok: true });
    expect(validateSafePreviewCss('/* quote inside comment " */ color: blue;')).toEqual({
      ok: true,
    });
  });

  it('blocks url(), @import, image-set(), and legacy execution vectors', () => {
    expect(validateSafePreviewCss('background: url(https://evil.example/a.png);')).toEqual({
      ok: false,
      reason: 'external-url',
    });
    expect(validateSafePreviewCss('background: URL("https://evil.example/a.png");')).toEqual({
      ok: false,
      reason: 'external-url',
    });
    expect(validateSafePreviewCss('@import "https://evil.example/a.css";')).toEqual({
      ok: false,
      reason: 'at-import',
    });
    expect(validateSafePreviewCss('background-image: image-set("a.png" 1x);')).toEqual({
      ok: false,
      reason: 'image-set',
    });
    expect(validateSafePreviewCss('background-image: -webkit-image-set("a.png" 1x);')).toEqual({
      ok: false,
      reason: 'image-set',
    });
    expect(validateSafePreviewCss('width: expression(alert(1));')).toEqual({
      ok: false,
      reason: 'legacy-exec',
    });
    expect(validateSafePreviewCss('-moz-binding: none;')).toEqual({
      ok: false,
      reason: 'legacy-exec',
    });
    expect(validateSafePreviewCss('behavior: none;')).toEqual({
      ok: false,
      reason: 'legacy-exec',
    });
  });

  it('blocks CSS escape and comment obfuscation bypasses', () => {
    expect(validateSafePreviewCss('background: \\75 rl(https://evil.example/a.png);')).toEqual({
      ok: false,
      reason: 'external-url',
    });
    expect(validateSafePreviewCss('background: \\000075rl(https://evil.example/a.png);')).toEqual({
      ok: false,
      reason: 'external-url',
    });
    expect(validateSafePreviewCss('background: \\u\\r\\l(https://evil.example/a.png);')).toEqual({
      ok: false,
      reason: 'external-url',
    });
    expect(validateSafePreviewCss('\\@import "evil.css";')).toEqual({
      ok: false,
      reason: 'at-import',
    });
    expect(validateSafePreviewCss('background: /* c */ url(https://evil.example/x);')).toEqual({
      ok: false,
      reason: 'external-url',
    });
    expect(validateSafePreviewCss('width: expr\\65 ssion(alert(1));')).toEqual({
      ok: false,
      reason: 'legacy-exec',
    });
  });

  it('exports all expected violation reasons', () => {
    expect(CSS_SAFETY_VIOLATIONS).toHaveLength(9);
  });
});

describe('validateSafePreviewDeclaration', () => {
  it('accepts valid standard, vendor-prefixed, and custom CSS properties', () => {
    expect(validateSafePreviewDeclaration('box-shadow', '0 2px 8px rgba(0, 0, 0, 0.1)')).toEqual({
      ok: true,
    });
    expect(validateSafePreviewDeclaration('-webkit-backdrop-filter', 'blur(8px)')).toEqual({
      ok: true,
    });
    expect(validateSafePreviewDeclaration('--card-radius', '12px')).toEqual({ ok: true });
  });

  it('rejects invalid property names', () => {
    expect(validateSafePreviewDeclaration('color; background', 'red')).toEqual({
      ok: false,
      reason: 'invalid-property',
    });
    expect(validateSafePreviewDeclaration('123-prop', 'red')).toEqual({
      ok: false,
      reason: 'invalid-property',
    });
    expect(validateSafePreviewDeclaration('', 'red')).toEqual({
      ok: false,
      reason: 'invalid-property',
    });
  });

  it('rejects unsafe values and legacy execution properties', () => {
    expect(validateSafePreviewDeclaration('background-image', 'url(https://evil.example)')).toEqual(
      {
        ok: false,
        reason: 'external-url',
      },
    );
    expect(validateSafePreviewDeclaration('behavior', 'none')).toEqual({
      ok: false,
      reason: 'legacy-exec',
    });
    expect(validateSafePreviewDeclaration('-moz-binding', 'none')).toEqual({
      ok: false,
      reason: 'legacy-exec',
    });
  });
});
