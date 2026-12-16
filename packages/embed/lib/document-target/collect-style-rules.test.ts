import { PREVIEW_STYLE_ID } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import {
  collectStyleRules,
  isRuntimeInjectedStyle,
  sourceStyleElements,
  TAILWIND_RUNTIME_BANNER,
} from './collect-style-rules';

const TAILWIND_V4_BANNER =
  '/*! tailwindcss v4.1.0 | MIT License | https://tailwindcss.com */\n.p-4{padding:1rem}';

const setup = (headHtml: string, bodyHtml: string): Document => {
  document.head.innerHTML = headHtml;
  document.body.innerHTML = bodyHtml;
  return document;
};

describe('TAILWIND_RUNTIME_BANNER', () => {
  it('matches v4 and v3 Play CDN banners but not user comments', () => {
    expect(TAILWIND_RUNTIME_BANNER.test(TAILWIND_V4_BANNER)).toBe(true);
    expect(TAILWIND_RUNTIME_BANNER.test('/* ! tailwindcss v3.4.17 | MIT License */')).toBe(true);
    expect(TAILWIND_RUNTIME_BANNER.test('/* my tailwindcss notes */ .a{}')).toBe(false);
  });
});

describe('collectStyleRules (spec §6.1.11 AC-4)', () => {
  it('collects only source <style> rules with runtime-excluded styleIndex', () => {
    const doc = setup(
      [
        `<style>${TAILWIND_V4_BANNER}</style>`,
        '<style>.btn { color: red; background: url("a;b.png") } .other { margin: 0 }</style>',
        '<link rel="stylesheet">',
        '<style>@media (min-width: 1px) { #cta { padding: 4px } } button { border: 0 }</style>',
        `<style id="${PREVIEW_STYLE_ID}">#cta { color: blue }</style>`,
      ].join(''),
      '<button id="cta" class="btn css-abc123">Go</button>',
    );
    expect(sourceStyleElements(doc)).toHaveLength(2);
    const rules = collectStyleRules(doc.getElementById('cta')!, doc);
    expect(rules.map((rule) => [rule.styleIndex, rule.selectorText])).toEqual([
      [0, '.btn'],
      [1, '#cta'],
      [1, 'button'],
    ]);
    expect(rules[0]!.declarations).toHaveLength(2);
    expect(rules[0]!.declarations[0]).toMatch(/^color:\s*red$/);
    expect(rules[0]!.declarations[1]).toContain('a;b.png');
  });

  it('flags a v3 Play CDN style whose banner follows the variable block', () => {
    const v3 = `*, ::before, ::after{${'--tw-x:0;'.repeat(250)}}/* ! tailwindcss v3.4.17 | MIT License | https://tailwindcss.com */ .p-4{padding:1rem}`;
    const doc = setup(
      `<style>.mine{color:red}</style><style>${v3}</style>`,
      '<p class="p-4 mine">x</p>',
    );
    expect(isRuntimeInjectedStyle(doc.querySelectorAll('style')[1]!)).toBe(true);
    expect(sourceStyleElements(doc)).toHaveLength(1);
    expect(
      collectStyleRules(doc.querySelector('p')!, doc).map((rule) => rule.selectorText),
    ).toEqual(['.mine']);
  });

  it('keeps user <style> whose comments mention tailwindcss without the runtime banner form', () => {
    const doc = setup(
      [
        '<style>/* tailwindcss v3 overrides */ .a { color: red }</style>',
        '<style>/* tailwindcss v4 notes */ .b { color: blue }</style>',
      ].join(''),
      '<p class="a b">x</p>',
    );
    const styles = doc.querySelectorAll('style');
    expect(isRuntimeInjectedStyle(styles[0]!)).toBe(false);
    expect(isRuntimeInjectedStyle(styles[1]!)).toBe(false);
    expect(sourceStyleElements(doc)).toHaveLength(2);
    expect(
      collectStyleRules(doc.querySelector('p')!, doc).map((rule) => [
        rule.styleIndex,
        rule.selectorText,
      ]),
    ).toEqual([
      [0, '.a'],
      [1, '.b'],
    ]);
  });

  it('flags preview and shadow-root styles as runtime-injected', () => {
    const doc = setup(`<style id="${PREVIEW_STYLE_ID}"></style>`, '<div id="host"></div>');
    expect(isRuntimeInjectedStyle(doc.getElementById(PREVIEW_STYLE_ID)!)).toBe(true);
    const shadow = doc.getElementById('host')!.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>.a{}</style>';
    expect(isRuntimeInjectedStyle(shadow.querySelector('style')!)).toBe(true);
  });

  it('truncates to 10 rules and drops oversized declarations', () => {
    const many = Array.from({ length: 12 }, (_, i) => `.t { --v${i}: 1 }`).join(' ');
    const doc = setup(`<style>${many}</style>`, '<p class="t">x</p>');
    const rules = collectStyleRules(doc.querySelector('.t')!, doc);
    expect(rules).toHaveLength(10);
    expect(rules.every((rule) => rule.styleIndex === 0)).toBe(true);
    const doc2 = setup(
      `<style>.t { font-family: "${'a'.repeat(250)}"; height: 1px }</style>`,
      '<p class="t">x</p>',
    );
    const [rule] = collectStyleRules(doc2.querySelector('.t')!, doc2);
    expect(rule!.declarations.map((d) => d.replace(/\s/g, ''))).toEqual(['height:1px']);
  });

  it('ignores sheets whose cssRules access throws (SecurityError)', () => {
    const doc = setup('<style>.a { color: red }</style><style>.a { color: blue }</style>', '');
    doc.body.innerHTML = '<p class="a">x</p>';
    const [first] = sourceStyleElements(doc);
    Object.defineProperty(first!.sheet!, 'cssRules', {
      get: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
    const rules = collectStyleRules(doc.querySelector('.a')!, doc);
    expect(rules.map((rule) => rule.styleIndex)).toEqual([1]);
  });
});
