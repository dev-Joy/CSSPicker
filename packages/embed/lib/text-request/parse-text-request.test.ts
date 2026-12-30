import { describe, expect, it } from 'vitest';
import {
  TEXT_REQUEST_MESSAGES,
  matchesCurrentText,
  parseTextRequest,
  textPhraseOf,
} from './parse-text-request';

describe('parseTextRequest (INT-20261225-011038)', () => {
  it.each([
    ['"로그인"을 "시작하기"로 바꿔줘', '로그인', true, '시작하기', ''],
    ["'로그인' → '시작하기'", '로그인', true, '시작하기', ''],
    ['“로그인” -> “시작하기”', '로그인', true, '시작하기', ''],
    ['‘로그인’을 ‘시작하기’로 변경해줘', '로그인', true, '시작하기', ''],
    ['로그인 → "시작하기"', '로그인', false, '시작하기', ''],
    ['로그인을 "시작하기"로 바꿔줘', '로그인', false, '시작하기', ''],
    ['text를 "Start"로', undefined, undefined, 'Start', ''],
    ['글자를 "시작하기"로', undefined, undefined, '시작하기', ''],
    ['문구를 "시작하기"로 수정해줘', undefined, undefined, '시작하기', ''],
    ['텍스트를 "시작하기"로 고쳐줘', undefined, undefined, '시작하기', ''],
    ['"파란색"으로 바꿔줘', undefined, undefined, '파란색', ''],
    ['“안녕, 반가워”로 바꿔줘', undefined, undefined, '안녕, 반가워', ''],
    ['"<b>로그인</b>"으로 바꿔줘', undefined, undefined, '<b>로그인</b>', ''],
    ['"로그인"을 "url(x)"로 바꿔줘', '로그인', true, 'url(x)', ''],
    ['"모바일"을 "PC"로 바꿔줘', '모바일', true, 'PC', ''],
  ])(
    'parses FR-1 shapes and all 4 quote pairs: %s (AC-1)',
    (input, expectedBefore, expectedBeforeQuoted, after, styleText) => {
      const result = parseTextRequest(input);
      expect(result.kind).toBe('change');
      if (result.kind === 'change') {
        expect(result.expectedBefore).toBe(expectedBefore);
        expect(result.expectedBeforeQuoted).toBe(expectedBeforeQuoted);
        expect(result.after).toBe(after);
        expect(result.styleText).toBe(styleText);
      }
    },
  );

  it.each([
    '로그인을 시작하기로 바꿔줘',
    '글자를 시작하기로 해주시겠어요?',
    '글자를 굵은 글씨로 바꿔줘',
    '글자를 원래대로 바꿔줘',
    '글자를 파란색으로 바꿔줘',
    '문구가 너무 딱딱해요',
    '글자 지워줘',
    '배경색을 토마토색으로',
  ])('passes unquoted sentences unchanged as style text: %s (FR-28 · AC-39)', (input) => {
    expect(parseTextRequest(input)).toEqual({ kind: 'none', styleText: input });
    expect(textPhraseOf(input)).toBeNull();
  });

  it('splits mixed text + style phrases while preserving delimiters in styleText (FR-4 · AC-4)', () => {
    const conn = parseTextRequest('"로그인"을 "시작하기"로 바꾸고 배경 파란색');
    expect(conn).toMatchObject({
      kind: 'change',
      expectedBefore: '로그인',
      expectedBeforeQuoted: true,
      after: '시작하기',
      styleText: '배경 파란색',
    });

    const semi = parseTextRequest('color: red; "시작"으로 바꿔줘; padding: 8px');
    expect(semi).toMatchObject({
      kind: 'change',
      after: '시작',
      styleText: 'color: red; padding: 8px',
    });

    const newline = parseTextRequest('color: red\n"시작"으로 바꿔줘\npadding: 8px');
    expect(newline).toMatchObject({
      kind: 'change',
      after: '시작',
      styleText: 'color: red\npadding: 8px',
    });
  });

  it('strips keep-as-is phrases without creating a text change (FR-5 · AC-5)', () => {
    const result = parseTextRequest('"로그인"은 그대로 두고 색만 빨갛게');
    expect(result).toEqual({ kind: 'none', styleText: '색만 빨갛게', hasKeepPhrase: true });
    expect(textPhraseOf('"로그인"은 그대로 두고 색만 빨갛게')).toBeNull();

    const comma = parseTextRequest('"로그인"은 그대로 두고, color: red');
    expect(comma).toEqual({ kind: 'none', styleText: 'color: red', hasKeepPhrase: true });
  });

  it('excludes negations, non-text targets, and unmatched quotes (AC-6 · AC-22)', () => {
    for (const input of [
      '"로그인"은 바꾸지 마',
      '"로그인"을 "시작하기"로 바꾸지 마',
      '"로그인"은 변경하지 마',
      '배경을 "파란색"으로 바꿔줘',
      '배경색을 "파란색"으로 바꿔줘',
      '글자색을 "파란색"으로 바꿔줘',
      '배경 → "파란색" 모바일에서만',
      '글자색 → "빨강" 모바일에서만',
      '배경 "url(x)"',
      '"가, 나, 다" 느낌으로',
      '“가, 나, 다” 느낌으로',
      '"짝 안 맞음으로 바꿔줘',
    ]) {
      expect(parseTextRequest(input)).toEqual({ kind: 'none', styleText: input });
      expect(textPhraseOf(input)).toBeNull();
    }
  });

  it('rejects missing verb and multiple text phrases (FR-1 · AC-10 · AC-22)', () => {
    const missing = parseTextRequest('"시작"으로');
    expect(missing).toMatchObject({
      kind: 'error',
      reason: 'missing-verb',
      message: TEXT_REQUEST_MESSAGES.missingVerb,
      styleText: '',
    });
    expect(missing.kind === 'error' && missing.message).toContain('"시작하기"로 바꿔줘');

    const multi = parseTextRequest('"로그인"을 "시작"으로 바꿔줘, "확인"을 "취소"로 바꿔줘');
    expect(multi).toMatchObject({
      kind: 'error',
      reason: 'multiple-text-phrases',
      message: TEXT_REQUEST_MESSAGES.multiplePhrases,
      styleText: '',
    });
  });

  it.each([
    '"시작"으로 바꿔줘 모바일에서만',
    '"시작"으로 바꿔줘, 모바일에서는',
    '"시작"으로 바꿔줘 마우스 올리면',
    '모바일에서는 "시작"으로 바꿔줘',
    '모바일에서는 배경 빨간색, "시작"으로 바꿔줘',
    '버튼 글자를 "시작"으로 바꿔줘',
    '768px 이하에서 "시작"으로 바꿔줘',
    '로그인 → "시작하기" 모바일에서만',
    '로그인 → “시작하기” 모바일에서만',
  ])('rejects condition or leftover words attached to text: %s (FR-31 · AC-40)', (input) => {
    const result = parseTextRequest(input);
    expect(result).toMatchObject({
      kind: 'error',
      reason: 'condition-not-allowed',
      message: TEXT_REQUEST_MESSAGES.conditionNotAllowed,
      styleText: '',
    });
    expect(textPhraseOf(input)).not.toBeNull();
  });

  it('allows trailing style clause with condition after text phrase (FR-31 · AC-40)', () => {
    const result = parseTextRequest('"시작"으로 바꿔줘, 마우스 올리면 배경 빨간색');
    expect(result).toMatchObject({
      kind: 'change',
      after: '시작',
      styleText: '마우스 올리면 배경 빨간색',
    });
  });

  it('rejects entire input when quotes remain after stripping text phrase (FR-6 · AC-6)', () => {
    const result = parseTextRequest('"시작"으로 바꿔줘, "덤" 느낌으로');
    expect(result).toMatchObject({
      kind: 'error',
      reason: 'remaining-quote',
      message: TEXT_REQUEST_MESSAGES.remainingQuote,
      styleText: '',
    });
  });

  it('validates empty/blank, 200-char length, control chars, NFC normalization, and newlines (FR-10·11·12 · AC-10·11)', () => {
    expect(parseTextRequest('""로 바꿔줘')).toMatchObject({
      kind: 'error',
      reason: 'empty-after',
      message: TEXT_REQUEST_MESSAGES.emptyAfter,
    });
    expect(parseTextRequest('"   "로 바꿔줘')).toMatchObject({
      kind: 'error',
      reason: 'empty-after',
    });

    const ok200 = parseTextRequest(`"${'가'.repeat(200)}"로 바꿔줘`);
    expect(ok200).toMatchObject({ kind: 'change', after: '가'.repeat(200) });

    const tooLong = parseTextRequest(`"${'가'.repeat(201)}"로 바꿔줘`);
    expect(tooLong).toMatchObject({ kind: 'error', reason: 'after-too-long' });

    expect(parseTextRequest('"안녕\u0007"으로 바꿔줘')).toMatchObject({
      kind: 'error',
      reason: 'invalid-control-char',
    });
    expect(parseTextRequest('"안녕\r하"로 바꿔줘')).toMatchObject({
      kind: 'error',
      reason: 'invalid-control-char',
    });

    const multiline = parseTextRequest('"첫째 줄\n둘째 줄 🚀"로 바꿔줘');
    expect(multiline).toMatchObject({
      kind: 'change',
      after: '첫째 줄\n둘째 줄 🚀',
      hasNewline: true,
    });

    const nfd = '한글'.normalize('NFD');
    const normalized = parseTextRequest(`"${nfd}"로 바꿔줘`);
    expect(normalized).toMatchObject({ kind: 'change', after: '한글' });
  });

  it('compares current text case-sensitively with whitespace normalization for quoted A (FR-7 · AC-7)', () => {
    expect(matchesCurrentText('  Hello   World ', 'Hello World', true)).toBe(true);
    expect(matchesCurrentText('Hello', 'hello', true)).toBe(false);
    expect(matchesCurrentText('Hello   World', 'Hello World', false)).toBe(false);
    expect(matchesCurrentText(' 로그인 ', '로그인', false)).toBe(true);
  });
});
