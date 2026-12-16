import { PREVIEW_STYLE_ID } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { crossOriginSheet, ownerNode, sheet, styleRule } from '../testing/synthetic-style-sheets';
import {
  authoredTokenOf,
  collectCssVariables,
  matchDesignToken,
  tokenHintOf,
} from './css-variables';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('css variables (A4)', () => {
  it('collects :root, dark-root and ancestor variables up to 64', () => {
    const scope = document.createElement('div');
    scope.className = 'theme-scope';
    const button = document.createElement('button');
    scope.append(button);
    document.body.append(scope);

    const sheets = [
      sheet([styleRule(':root', '--primary: #3b82f6; --radius: 8px;')], ownerNode()),
      sheet([styleRule('html.dark', '--primary: #60a5fa;')], ownerNode()),
      sheet([styleRule('.theme-scope', '--ant-color-primary: #1677ff;')], ownerNode()),
    ];

    const variables = collectCssVariables({ doc: document, element: button, sheets });
    const byName = new Map(variables.map((entry) => [entry.name, entry]));
    expect(byName.get('--primary')?.scope).toBe('dark-root');
    expect(byName.get('--radius')?.scope).toBe('root');
    expect(byName.get('--ant-color-primary')?.scope).toBe('ancestor');
  });

  it('caps the collected variables at 64', () => {
    const declarations = Array.from(
      { length: 70 },
      (_, index) => `--token-${index}: ${index}px;`,
    ).join(' ');
    const variables = collectCssVariables({
      doc: document,
      sheets: [sheet([styleRule(':root', declarations)], ownerNode())],
    });
    expect(variables).toHaveLength(64);
  });

  it('skips its own preview stylesheet', () => {
    const variables = collectCssVariables({
      doc: document,
      sheets: [
        sheet([styleRule(':root', '--secret: 1px;')], ownerNode({}, PREVIEW_STYLE_ID)),
        sheet([styleRule(':root', '--primary: #3b82f6;')], ownerNode()),
      ],
    });
    expect(variables.map((entry) => entry.name)).toEqual(['--primary']);
  });

  it('isolates cross-origin SecurityError sheets without throwing', () => {
    expect(() =>
      collectCssVariables({ doc: document, sheets: [crossOriginSheet()] }),
    ).not.toThrow();
  });

  it('matches design tokens by var() reference and by resolved value', () => {
    const variables = collectCssVariables({
      doc: document,
      sheets: [sheet([styleRule(':root', '--primary: #3b82f6;')], ownerNode())],
    });
    expect(matchDesignToken('var(--primary)', variables)).toEqual({
      matchedToken: 'var(--primary)',
      resolvedTokenValue: '#3b82f6',
    });
    expect(matchDesignToken('#3b82f6', variables)).toEqual({
      matchedToken: 'var(--primary)',
      resolvedTokenValue: '#3b82f6',
    });
    expect(matchDesignToken('#000000', variables)).toBeNull();
    expect(tokenHintOf('var(--primary)', variables)).toBe('var(--primary)');
  });

  it('attaches matchedToken only for var() references (NEW-09)', () => {
    const variables = collectCssVariables({
      doc: document,
      sheets: [sheet([styleRule(':root', '--primary: #3b82f6;')], ownerNode())],
    });
    expect(authoredTokenOf('var(--primary)', variables)).toEqual({
      matchedToken: 'var(--primary)',
      resolvedTokenValue: '#3b82f6',
    });
    // 리터럴 값 동등성은 authored matchedToken 에 부착하지 않는다(힌트 전용).
    expect(authoredTokenOf('#3b82f6', variables)).toBeNull();
    expect(tokenHintOf('#3b82f6', variables)).toBe('var(--primary)');
  });

  it('returns an empty list when there are no variables', () => {
    expect(collectCssVariables({ doc: document, sheets: [] })).toEqual([]);
  });
});
