import { describe, expect, it } from 'vitest';
import { KEYWORD_OPTIONS, keywordOptionsOf } from './keyword-options';

describe('keywordOptionsOf', () => {
  it('returns the fixed option list for the five supported properties (Q3)', () => {
    expect(KEYWORD_OPTIONS.display).toEqual([
      'block',
      'inline',
      'inline-block',
      'flex',
      'grid',
      'none',
    ]);
    expect(KEYWORD_OPTIONS['flex-direction']).toEqual([
      'row',
      'row-reverse',
      'column',
      'column-reverse',
    ]);
    expect(KEYWORD_OPTIONS['align-items']).toEqual([
      'stretch',
      'flex-start',
      'center',
      'flex-end',
      'baseline',
    ]);
    expect(KEYWORD_OPTIONS['justify-content']).toEqual([
      'flex-start',
      'center',
      'flex-end',
      'space-between',
      'space-around',
      'space-evenly',
    ]);
    expect(KEYWORD_OPTIONS['text-align']).toEqual(['left', 'center', 'right', 'justify']);
  });

  it('returns the options of a supported property', () => {
    expect(keywordOptionsOf('display')).toEqual(KEYWORD_OPTIONS.display);
    expect(keywordOptionsOf('text-align')).toEqual(KEYWORD_OPTIONS['text-align']);
  });

  it('returns null for unsupported or inherited property names', () => {
    expect(keywordOptionsOf('color')).toBeNull();
    expect(keywordOptionsOf('padding')).toBeNull();
    expect(keywordOptionsOf('toString')).toBeNull();
  });
});
