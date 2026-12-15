import { describe, expect, it } from 'vitest';
import {
  FORCE_HOVER_ATTR,
  PREVIEW_ATTR,
  buildAgentPreviewRule,
  buildPreviewRule,
  rekeyPreviewRule,
} from './rule';

const importantCount = (text: string): number => (text.match(/!important/g) ?? []).length;

describe('buildPreviewRule', () => {
  it('uses the preview attribute selector and one !important per declaration', () => {
    const rule = buildPreviewRule({
      changeId: 'c1',
      changes: [
        { property: 'color', after: 'red' },
        { property: 'padding', after: '4px' },
      ],
    });
    expect(rule).toBe(
      `[${PREVIEW_ATTR}~="c1"] { color: red !important; padding: 4px !important; }`,
    );
    expect(importantCount(rule)).toBe(2);
  });

  it('adds the hover pseudo and force-hover selector without duplicating !important', () => {
    const rule = buildPreviewRule({
      changeId: 'c1',
      changes: [{ property: 'color', after: 'blue !important' }],
      pseudoState: 'hover',
    });
    expect(rule).toContain(`[${PREVIEW_ATTR}~="c1"]:hover`);
    expect(rule).toContain(`[${PREVIEW_ATTR}~="c1"][${FORCE_HOVER_ATTR}="true"]`);
    expect(importantCount(rule)).toBe(1);
  });

  it('serializes only parsed raw declarations (at-rules excluded)', () => {
    const rule = buildPreviewRule({
      changeId: 'c1',
      changes: [],
      rawCss: 'padding: 4px !important; @import url(x); color: green;',
    });
    expect(rule).toContain('padding: 4px !important;');
    expect(rule).toContain('color: green !important;');
    expect(rule).not.toContain('@import');
    expect(importantCount(rule)).toBe(2);
  });

  it('does not mutate the transmitted after value', () => {
    const changes = [{ property: 'color', after: 'red' }];
    buildPreviewRule({ changeId: 'c1', changes });
    expect(changes[0]?.after).toBe('red');
  });

  it('returns an empty rule when there is nothing to preview', () => {
    expect(buildPreviewRule({ changeId: 'c1', changes: [], rawCss: '@import url(x);' })).toBe('');
  });

  it('rejects rawCss that can escape the preview rule block (NEW-01)', () => {
    const escaped = buildPreviewRule({
      changeId: 'c1',
      changes: [{ property: 'color', after: 'red' }],
      rawCss: 'color: red } body { display: none',
    });
    expect(escaped).toBe('');
    expect(escaped).not.toContain('body');

    const valid = buildPreviewRule({
      changeId: 'c1',
      changes: [],
      rawCss: 'color: red;',
    });
    expect(valid).toContain('color: red !important;');
    expect(valid).not.toContain('body');
  });

  it('drops change declarations that contain rule escape tokens (NEW-01)', () => {
    const rule = buildPreviewRule({
      changeId: 'c1',
      changes: [
        { property: 'color', after: 'red' },
        { property: 'background', after: 'green } body { display: none' },
      ],
    });
    expect(rule).toContain('color: red !important;');
    expect(rule).not.toContain('body');
  });

  it('drops declarations with unterminated comments or quotes (F2)', () => {
    const rule = buildPreviewRule({
      changeId: 'c1',
      changes: [
        { property: 'color', after: 'red' },
        { property: 'background', after: 'red /*' },
        { property: 'border-color', after: 'red"' },
      ],
    });
    expect(rule).toContain('color: red !important;');
    expect(rule).not.toContain('background');
    expect(rule).not.toContain('border-color');
    expect(rule).not.toContain('/*');
  });

  it('rekeys the actual selector including the hover force-hover variant (FR-06)', () => {
    const rule = buildPreviewRule({
      changeId: 'from-id',
      changes: [{ property: 'color', after: 'red' }],
      pseudoState: 'hover',
    });
    const rekeyed = rekeyPreviewRule(rule, 'from-id', 'to-id');

    expect(rekeyed).toContain(`[${PREVIEW_ATTR}~="to-id"]:hover`);
    expect(rekeyed).toContain(`[${PREVIEW_ATTR}~="to-id"][${FORCE_HOVER_ATTR}="true"]`);
    expect(rekeyed).not.toContain('from-id');
    // 불투명 문자열이 아닌 실제 셀렉터가 유지된다.
    expect(rekeyed).toMatch(/\{ color: red !important; \}$/);
  });

  it('keeps the rule unchanged when ids are equal or empty', () => {
    const rule = `[${PREVIEW_ATTR}~="a"] { color: red !important; }`;
    expect(rekeyPreviewRule(rule, 'a', 'a')).toBe(rule);
    expect(rekeyPreviewRule('', 'a', 'b')).toBe('');
  });

  it('escapes quotes and replacement tokens in the new id (F-07)', () => {
    const rule = buildPreviewRule({
      changeId: 'from-id',
      changes: [{ property: 'color', after: 'red' }],
    });
    const toId = 'a"b$&c\\d';
    const rekeyed = rekeyPreviewRule(rule, 'from-id', toId);

    expect(rekeyed).toContain(`[${PREVIEW_ATTR}~="a\\"b$&c\\\\d"]`);
    expect(rekeyed).not.toContain('from-id');
    expect(rekeyed).toContain('{ color: red !important; }');
  });

  it('builds safe agent preview rules and blocks unsafe CSS/declarations (FR-08)', () => {
    const rule = buildAgentPreviewRule({
      key: '__agent-preview__:p1:0',
      declarations: [{ property: 'box-shadow', value: '0 2px 8px rgba(0, 0, 0, 0.08)' }],
      rawCss: 'border-radius: 8px',
      pseudo: ':hover',
    });
    expect(rule).toContain(`[${PREVIEW_ATTR}~="__agent-preview__:p1:0"]:hover`);
    expect(rule).toContain(
      `[${PREVIEW_ATTR}~="__agent-preview__:p1:0"][${FORCE_HOVER_ATTR}="true"]`,
    );
    expect(rule).toContain('box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08) !important;');
    expect(rule).toContain('border-radius: 8px !important;');

    expect(
      buildAgentPreviewRule({
        key: '__agent-preview__:p1:0',
        declarations: [{ property: 'background', value: 'url(https://evil.example/a.png)' }],
      }),
    ).toBe('');

    expect(
      buildAgentPreviewRule({
        key: '__agent-preview__:p1:0',
        declarations: [],
        rawCss: '@import "https://evil.example/a.css"; color: red;',
      }),
    ).toBe('');

    expect(
      buildAgentPreviewRule({
        key: '__agent-preview__:p1:0',
        declarations: [{ property: 'color', value: 'red } body { display: none' }],
      }),
    ).toBe('');
  });
});
