import { STYLE_REQUEST_MAX_LENGTH } from '@csspicker/shared';

// INT-20261225-011041 — 스타일 요청 입력란의 추천. 모두 로컬 파서가 실패 없이 해석하는 문장이며,
// parse-style-request.test.ts 가 이를 보장한다. 문장을 더하려면 목록에 추가하면 된다.

export const STYLE_REQUEST_SUGGESTIONS: readonly string[] = [
  '글자 크게',
  '글자 작게',
  '글자 굵게',
  '글자색 파란색',
  '글자색 흰색',
  '글자색 검정색',
  '글자 정렬 가운데',
  '글자 크기 16px',
  '배경색 초록색',
  '배경색 흰색',
  '배경색 회색',
  '버튼색 초록색',
  '모서리 둥글게',
  '모서리 각지게',
  '모서리 8px',
  '테두리 1px 실선 회색',
  '테두리 없음',
  '테두리 색 회색',
  '안쪽 여백 10px',
  '바깥 여백 10px',
  '너비 200px',
  '너비 100%',
  '높이 40px',
  '투명도 0.5',
  '그림자 0 2px 8px 회색',
  '그림자 없음',
  '숨기기',
];

const MAX_SUGGESTIONS = 5;

// 유니코드 음절 순서의 초성·중성·종성을 두벌식 키 순서로 적은 표. 쌍자음은 한 키다.
const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const VOWELS = 'ㅏ ㅐ ㅑ ㅒ ㅓ ㅔ ㅕ ㅖ ㅗ ㅗㅏ ㅗㅐ ㅗㅣ ㅛ ㅜ ㅜㅓ ㅜㅔ ㅜㅣ ㅠ ㅡ ㅡㅣ ㅣ'.split(
  ' ',
);
const FINALS =
  ' ㄱ ㄲ ㄱㅅ ㄴ ㄴㅈ ㄴㅎ ㄷ ㄹ ㄹㄱ ㄹㅁ ㄹㅂ ㄹㅅ ㄹㅌ ㄹㅍ ㄹㅎ ㅁ ㅂ ㅂㅅ ㅅ ㅆ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅎ'.split(
    ' ',
  );

/** `글잣`(→ `글자색`)처럼 조합 중에 받침으로 붙은 글자도 앞부분이 같도록 친 순서로 푼다. */
const toKeystrokes = (text: string): string =>
  text.replace(/\s/gu, '').replace(/[가-힣]/gu, (syllable) => {
    const code = syllable.charCodeAt(0) - 0xac00;
    return `${INITIALS[Math.floor(code / 588)]}${VOWELS[Math.floor(code / 28) % 21]}${FINALS[code % 28]}`;
  });

const KEYSTROKES = STYLE_REQUEST_SUGGESTIONS.map(toKeystrokes);

const lastPhraseStart = (value: string): number =>
  Math.max(value.lastIndexOf(','), value.lastIndexOf('\n')) + 1;

/** 마지막 구절을 추천으로 바꾼 문장. 앞 구절은 그대로 둔다. */
export const acceptSuggestion = (value: string, suggestion: string): string => {
  const head = value.slice(0, lastPhraseStart(value));
  return `${head}${head.endsWith(',') ? ' ' : ''}${suggestion}`;
};

/** 마지막 구절로 시작하는 추천을 목록 순서대로 최대 5개 돌려준다. 띄어쓰기는 무시한다. */
export const suggestionsFor = (value: string): readonly string[] => {
  const typed = toKeystrokes(value.slice(lastPhraseStart(value)));
  if (typed === '' || KEYSTROKES.includes(typed)) {
    return [];
  }
  return STYLE_REQUEST_SUGGESTIONS.filter(
    (suggestion, index) =>
      KEYSTROKES[index]?.startsWith(typed) &&
      acceptSuggestion(value, suggestion).length <= STYLE_REQUEST_MAX_LENGTH,
  ).slice(0, MAX_SUGGESTIONS);
};
