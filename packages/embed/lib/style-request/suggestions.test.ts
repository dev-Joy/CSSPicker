import { STYLE_REQUEST_MAX_LENGTH } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { acceptSuggestion, STYLE_REQUEST_SUGGESTIONS, suggestionsFor } from './suggestions';

describe('suggestionsFor (INT-20261225-011041)', () => {
  it('구절의 앞부분이 같은 추천을 목록 순서대로 최대 5개 돌려준다 (AC-1)', () => {
    expect(suggestionsFor('글자')).toEqual([
      '글자 크게',
      '글자 작게',
      '글자 굵게',
      '글자색 파란색',
      '글자색 흰색',
    ]);
    expect(suggestionsFor('글자 크')).toEqual(['글자 크게', '글자 크기 16px']);
    expect(suggestionsFor('글 자크')).toEqual(suggestionsFor('글자 크'));
  });

  it('조합하는 중의 글자도 이어서 찾는다 (AC-5)', () => {
    expect(suggestionsFor('ㄱ')).toHaveLength(5);
    for (const value of ['글', '글ㅈ', '글자']) {
      expect(suggestionsFor(value)).toContain('글자 크게');
    }
    expect(suggestionsFor('글잣')[0]).toBe('글자색 파란색');
    expect(suggestionsFor('배경색 ㅎ')).toEqual(['배경색 흰색', '배경색 회색']);
    expect(suggestionsFor('배경색 호')).toEqual(['배경색 회색']);
    expect(suggestionsFor('밙')).toEqual([]);
    expect(suggestionsFor('넚')).toEqual([]);
    expect(suggestionsFor('투멷')).toEqual([]);
    expect(suggestionsFor('숨ㄱ')).toEqual(['숨기기']);
    expect(suggestionsFor('숢')).toEqual([]);
  });

  it('마지막 쉼표·줄바꿈 뒤를 기준으로 찾는다 (AC-3)', () => {
    expect(suggestionsFor('글자색 흰색, 배')[0]).toBe('배경색 초록색');
    expect(suggestionsFor('글자색 흰색, 백')).toEqual(suggestionsFor('배경'));
    expect(suggestionsFor('글자색 흰색\n숨')).toEqual(['숨기기']);
  });

  it.each([
    '',
    '  ',
    '글자색 흰색,',
    '글자색 흰색, ',
    'ㅁㄴㅇ',
    '글자색 rgb(1, 2',
    '글자 크게',
    '숨기기',
    '배경색 흰색, 글자크게',
  ])('%j 이면 추천하지 않는다 (AC-9)', (value) => {
    expect(suggestionsFor(value)).toEqual([]);
  });

  it('넣으면 최대 길이를 넘는 추천은 뺀다 (FR-4)', () => {
    const fill = (length: number): string => `${'가'.repeat(length)}, 숨`;
    // 구분 기호와 공백 2자, `숨기기` 3자.
    expect(suggestionsFor(fill(STYLE_REQUEST_MAX_LENGTH - 5))).toEqual(['숨기기']);
    expect(suggestionsFor(fill(STYLE_REQUEST_MAX_LENGTH - 4))).toEqual([]);
  });

  it('추천은 27개이고 겹치지 않는다', () => {
    expect(new Set(STYLE_REQUEST_SUGGESTIONS).size).toBe(27);
  });
});

describe('acceptSuggestion (INT-20261225-011041 FR-4)', () => {
  it.each([
    ['글', '글자 크게'],
    ['글자색 흰색, 배', '글자색 흰색, 글자 크게'],
    ['글자색 흰색,배', '글자색 흰색, 글자 크게'],
    ['글자색 흰색\n배', '글자색 흰색\n글자 크게'],
    ['글자색 흰색\n  배', '글자색 흰색\n글자 크게'],
  ])('%j → %j', (value, expected) => {
    expect(acceptSuggestion(value, '글자 크게')).toBe(expected);
  });
});
