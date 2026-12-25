import { describe, expect, it } from 'vitest';
import { parseRawDeclarations, validateRawCss } from './raw-css';

describe('validateRawCss — E-08 single boundary table', () => {
  it.each([
    ['color: red;', 'ok'],
    ['@import url("theme.css");', 'ok'],
    ['background: url(https://example.com/a.png);', 'ok'],
    ['.foo { color: red; }', 'brace'],
    ['&:hover { color: red; }', 'brace'],
    ['@media (min-width: 600px) { color: red; }', 'brace'],
    ['</style><script>alert(1)</script>', 'angle-bracket'],
    ['content: "a<b";', 'angle-bracket'],
    ['color: red; /* open', 'unterminated-comment'],
    ['content: "open;', 'unterminated-string'],
    ["content: 'open;", 'unterminated-string'],
  ])('validates %s as %s', (input, expectation) => {
    const result = validateRawCss(input);
    if (expectation === 'ok') {
      expect(result.ok).toBe(true);
    } else {
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.issue).toBe(expectation);
        expect(result.message.length).toBeGreaterThan(0);
      }
    }
  });

  it.each([
    ['color: <b', '지우세요'],
    ['color: red; /* open', '붙이세요'],
    ['content: "open;', '닫으세요'],
  ])('tells how to fix %s', (input, action) => {
    const result = validateRawCss(input);
    expect(!result.ok && result.message).toContain(action);
  });

  it('allows escaped quotes and closed comments', () => {
    expect(validateRawCss('content: "a\\"b"; /* closed */').ok).toBe(true);
  });
});

describe('parseRawDeclarations', () => {
  it('splits declarations on top-level semicolons and flags !important', () => {
    const declarations = parseRawDeclarations(
      'color: red; padding: 4px 8px; margin: 0 !important;',
    );
    expect(declarations).toEqual([
      { property: 'color', value: 'red', important: false },
      { property: 'padding', value: '4px 8px', important: false },
      { property: 'margin', value: '0', important: true },
    ]);
  });

  it('keeps semicolons inside quotes and parentheses', () => {
    const declarations = parseRawDeclarations(
      'content: "a;b"; background: rgb(1; 2); color: blue;',
    );
    expect(declarations).toEqual([
      { property: 'content', value: '"a;b"', important: false },
      { property: 'background', value: 'rgb(1; 2)', important: false },
      { property: 'color', value: 'blue', important: false },
    ]);
  });

  it('drops at-rules, empty declarations and non-declaration tokens', () => {
    const declarations = parseRawDeclarations('@import url(x); garbage; color: ; --token: 4px;');
    expect(declarations).toEqual([{ property: '--token', value: '4px', important: false }]);
  });

  it('strips inline comments from values', () => {
    expect(parseRawDeclarations('color: /* note */ red;')).toEqual([
      { property: 'color', value: 'red', important: false },
    ]);
  });
});
