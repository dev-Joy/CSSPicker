import { describe, expect, it } from 'vitest';
import { QUOTE_NO_AI_HINT, parseStyleRequest } from './parse-style-request';

describe('parseStyleRequest (CSS direct-input minimal parser)', () => {
  it('returns empty declarations and failures for empty or whitespace input', () => {
    expect(parseStyleRequest('')).toEqual({ declarations: [], failures: [] });
    expect(parseStyleRequest('   \n  ')).toEqual({ declarations: [], failures: [] });
  });

  it('parses valid CSS declarations separated by semicolons or newlines and keeps last value per property', () => {
    const result = parseStyleRequest('color: #ff0000; padding: 12px 16px\ncolor: rgb(10, 20, 30);');
    expect(result.declarations).toEqual([
      { property: 'padding', value: '12px 16px', source: 'padding: 12px 16px' },
      { property: 'color', value: 'rgb(10, 20, 30)', source: 'color: rgb(10, 20, 30)' },
    ]);
    expect(result.failures).toEqual([]);
    expect(result.aiText).toBeUndefined();
  });

  it('preserves multi-layer box-shadow commas while splitting comma-separated declarations or Korean phrases', () => {
    const shadow = 'box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1), 0 4px 8px rgba(0, 0, 0, 0.2)';
    const single = parseStyleRequest(shadow);
    expect(single.declarations).toEqual([
      {
        property: 'box-shadow',
        value: '0 2px 4px rgba(0, 0, 0, 0.1), 0 4px 8px rgba(0, 0, 0, 0.2)',
        source: shadow,
      },
    ]);
    expect(single.failures).toEqual([]);

    const mixed = parseStyleRequest('padding: 16px, color: #222, 그림자 살짝');
    expect(mixed.declarations).toEqual([
      { property: 'padding', value: '16px', source: 'padding: 16px' },
      { property: 'color', value: '#222', source: 'color: #222' },
    ]);
    expect(mixed.aiText).toBe('그림자 살짝');
    expect(mixed.failures).toEqual([
      { input: '그림자 살짝', reason: 'unresolved-value', deferredToAgent: true },
    ]);
  });

  it('supports extended STYLE_PREVIEW_PROPERTIES 60-set direct input', () => {
    const result = parseStyleRequest(
      'min-width: 120px; aspect-ratio: 16 / 9; flex-grow: 1; place-items: center',
    );
    expect(result.declarations.map(({ property }) => property)).toEqual([
      'min-width',
      'aspect-ratio',
      'flex-grow',
      'place-items',
    ]);
    expect(result.failures).toEqual([]);
  });

  it('rejects dangerous syntax with safety-rejected and does not forward it to AI or agent', () => {
    const result = parseStyleRequest(
      'background-color: url(https://evil.test/x.png); color: red !important; @import evil; padding: 8px',
    );
    expect(result.declarations).toEqual([
      { property: 'padding', value: '8px', source: 'padding: 8px' },
    ]);
    expect(result.aiText).toBeUndefined();
    expect(result.failures).toEqual([
      {
        input: 'background-color: url(https://evil.test/x.png)',
        reason: 'safety-rejected',
        deferredToAgent: false,
      },
      {
        input: 'color: red !important',
        reason: 'safety-rejected',
        deferredToAgent: false,
      },
      {
        input: '@import evil',
        reason: 'safety-rejected',
        deferredToAgent: false,
      },
    ]);
  });

  it('classifies unsupported properties and invalid values accurately', () => {
    const result = parseStyleRequest('position: fixed; flex-wrap: bogus; padding: ');
    expect(result.declarations).toEqual([]);
    expect(result.aiText).toBeUndefined();
    expect(result.failures).toEqual([
      { input: 'position: fixed', reason: 'unsupported-property', deferredToAgent: true },
      { input: 'flex-wrap: bogus', reason: 'invalid-value', deferredToAgent: true },
      { input: 'padding:', reason: 'invalid-value', deferredToAgent: true },
    ]);
  });

  it('forwards pure natural-language requests to aiText with unresolved-value', () => {
    const result = parseStyleRequest('배경색을 토마토색으로, 모서리 둥글게');
    expect(result.declarations).toEqual([]);
    expect(result.aiText).toBe('배경색을 토마토색으로, 모서리 둥글게');
    expect(result.failures).toEqual([
      { input: '배경색을 토마토색으로', reason: 'unresolved-value', deferredToAgent: true },
      { input: '모서리 둥글게', reason: 'unresolved-value', deferredToAgent: true },
    ]);
  });

  it('forwards natural-language requests with exclamation marks to aiText while still blocking !important', () => {
    const natural = parseStyleRequest('버튼 왼쪽으로 3*3 배열로 해줘!');
    expect(natural.declarations).toEqual([]);
    expect(natural.aiText).toBe('버튼 왼쪽으로 3*3 배열로 해줘!');
    expect(natural.failures).toEqual([
      {
        input: '버튼 왼쪽으로 3*3 배열로 해줘!',
        reason: 'unresolved-value',
        deferredToAgent: true,
      },
    ]);

    const important = parseStyleRequest('color: red !important');
    expect(important.declarations).toEqual([]);
    expect(important.aiText).toBeUndefined();
    expect(important.failures).toEqual([
      {
        input: 'color: red !important',
        reason: 'safety-rejected',
        deferredToAgent: false,
      },
    ]);
  });

  it('never builds aiText when straight or curly quotes are present while keeping direct CSS and safety checks (FR-29 · AC-33)', () => {
    const straight = parseStyleRequest('"가, 나, 다" 느낌으로');
    expect(straight.declarations).toEqual([]);
    expect(straight.aiText).toBeUndefined();
    expect(straight.failures).toEqual([
      { input: '"가', reason: 'safety-rejected', deferredToAgent: false },
      {
        input: '나',
        reason: 'unresolved-value',
        deferredToAgent: true,
        hint: QUOTE_NO_AI_HINT,
      },
      { input: '다" 느낌으로', reason: 'safety-rejected', deferredToAgent: false },
    ]);

    const curly = parseStyleRequest('“가, 나, 다” 느낌으로');
    expect(curly.declarations).toEqual([]);
    expect(curly.aiText).toBeUndefined();
    expect(curly.failures).toEqual([
      { input: '“가', reason: 'unresolved-value', deferredToAgent: true, hint: QUOTE_NO_AI_HINT },
      { input: '나', reason: 'unresolved-value', deferredToAgent: true, hint: QUOTE_NO_AI_HINT },
      {
        input: '다” 느낌으로',
        reason: 'unresolved-value',
        deferredToAgent: true,
        hint: QUOTE_NO_AI_HINT,
      },
    ]);

    const mixedWithDirectCss = parseStyleRequest('color: red; ‘안내’ 느낌으로');
    expect(mixedWithDirectCss.declarations).toEqual([
      { property: 'color', value: 'red', source: 'color: red' },
    ]);
    expect(mixedWithDirectCss.aiText).toBeUndefined();
    expect(mixedWithDirectCss.failures).toEqual([
      {
        input: '‘안내’ 느낌으로',
        reason: 'unresolved-value',
        deferredToAgent: true,
        hint: QUOTE_NO_AI_HINT,
      },
    ]);
  });
});
