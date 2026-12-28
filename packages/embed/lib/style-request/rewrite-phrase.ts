import { CSS_NAMED_COLORS, KOREAN_COLOR_KEYWORDS } from './dictionary';

// INT-20261225-011028 — 평소 말투의 구절을 기존 파서가 아는 표현으로 바꾸는 표(FR-2~FR-6·FR-9·FR-10).
// 위에서 아래로 차례대로 적용한다. 값을 정할 수 없는 말은 넣지 않는다.

/** 정규식에서 되풀이하는 말. 표 안에서는 대문자 하나로 줄여 쓴다. 공백은 이미 한 칸으로 줄어 있다. */
const WORDS: Readonly<Record<string, string>> = {
  // 글자
  T: '(?:글자|글씨|폰트|텍스트)',
  // 조사
  J: '[은는을를]? ?',
  // `~로` 로 끝남
  R: '(?:으?로)?$',
  // 제거
  Z: '(?:없애|지워|제거|없게|빼)$',
  // 가로 크기
  W: '^(너비|가로|폭)',
  // 여백·모서리
  M: '모서리|패딩|안쪽 ?여백|바깥 ?여백|마진',
  // 정렬 위치
  C: '왼쪽|오른쪽|가운데|중앙',
  // 불투명도
  O: '^(불?투명도)',
};

const pattern = (source: string, flags = 'iu'): RegExp =>
  new RegExp(
    source.replace(/[TJRZWOMC]/gu, (key) => WORDS[key] ?? key),
    flags,
  );

// CSS 이름이 뜻과 어긋나거나(darkgray 는 gray 보다 밝다) 이름이 다른 짝. 빈 값은 쓰지 않는다.
const SHADE_EXCEPTIONS: Readonly<Record<string, string>> = {
  darkgray: 'dimgray',
  darkpurple: 'darkviolet',
  darkteal: 'darkcyan',
  darksalmon: '',
  lightcoral: '',
  lightpurple: 'lavender',
};
const SHADE_PATTERN = new RegExp(
  `(?<!\\S)(진한?|다크|연한?|라이트) ?(${Object.keys(KOREAN_COLOR_KEYWORDS)
    .toSorted((left, right) => right.length - left.length)
    .join('|')})색?(?=으?로|에|\\s|$)`,
  'gu',
);

const shadeColor = (match: string, shade: string, word: string): string => {
  const name = `${/^[진다]/u.test(shade) ? 'dark' : 'light'}${KOREAN_COLOR_KEYWORDS[word] ?? ''}`;
  const color = SHADE_EXCEPTIONS[name] ?? name;
  return CSS_NAMED_COLORS.has(color) ? color : match;
};

/** 군말과 부탁하는 말끝. 정도를 바꾸는 `조금`·`살짝` 은 뜻이 달라지므로 남긴다. */
const FILLER_PATTERN = /(?<!\S)(?:[좀쫌]|엄청|[이요]거|[저여]기|그냥|제발)(?!\S)/gu;
const POLITE_PATTERN =
  /(?:[.!?~]+|(?:(?:(?<!칸|칸으) ?으?로)? ?(?:하|바꾸|(?:해|바꿔) ?주시?)면|이면) ?좋겠(?:어요?|습니다|다|네요?)|(?<=[가-힣]) ?(?:줘[요용]?|주세[요용]|주실래요|줄래요?|주라)|(?:(?<!칸|칸으) ?으?로)? ?(?:부탁 ?(?:해요?|드립니다|드려요)|할 ?수 ?있[어나]요?|될까요?|해|변경|수정|처리|설정|만들어|바꿔|칠해))$/u;

// 한 줄에 `바꿀 말~찾을 말`. 이름, 대상 이름, 동작, 정렬, 숫자, 색, 거꾸로, 묶음 순서다.
// `A에서 B로` 앞에 다른 숫자가 있으면 어느 값을 바꾸는지 몰라 바꾸지 않는다.
const RULES = String.raw`배경~^(?:(?:bg|background)(?![a-z-])|바탕)
글자~^text(?=[ 은는을를])
테두리~외곽선
크기~사이즈
색~ ?(?:색깔|컬러(?!풀))
$1 ~^(\S*색)[은는을를](?=[가-힣])
$1~^(\S+)만(?= )
~^(?:버튼|카드|박스|영역)[의은는을를]? (?=T|배경|테두리|M|그림자|투명도|너비|높이|완전|둥글게|각지게)
$1 크게~^(T)(?: ?크기)?J(?:크게 ?)?키워$
$1 작게~^(T)(?: ?크기)?J(?:작게 ?)?줄여$
$1 없음~^(테두리|그림자)JZ
배경 투명~^배경색?JZ
$1 0~^(M)JZ
$1 굵게~^(T)J(?:두껍|진하)게$
볼드~볼드체R
모서리 완전 둥글게~^(?:모서리J)?(?:동그랗게|알약 모양R)$
모서리 50%~^원형R
모서리 각지게~^(?:모서리J)?뾰족하게$
테두리 두껍게~^테두리J굵게$
숨김~^(?:숨겨|안 ?보이게|보이지 ?않게)$
글자 정렬 $1~^(?:TJ)?(C|양쪽)(?:으?로)? ?정렬$
글자 정렬 $1~^TJ(C)R
$1px~(\d) ?픽[셀쎌]
$1pt~^(T.*\d) ?(?:포인트|pt)
$1 ~^(\D+) \d[^ →]*(?:에서 | ?→) ?(?=\S*\d)
2배~두 ?배
$1 $2em~^(T(?: ?크기)?)J([\d.]+) ?배로?(?: ?크게)?$
$1 크기 $2~^(T) (\d\d)R
$1 $2%~OJ([1-9]\d|100)R
$1 0.5~OJ절?반R
투명도 0.5~^반투명(?:하게)?$
$1 100%~WJ꽉 ?차게$
$1 50%~WJ절?반R
auto~자동R
$1$2#$3~^(배경|\S*색)([은는을를]? )([0-9a-f]{6})R
midnightblue~군청색?
ivory~아이보리색?
$2 $1~^(큰|작은|굵은|얇은) (T)$
$1색 $3 $2색 $3~^(배경|글자|테두리)색?(?:이?랑|하고|와|과) ?(배경|글자|테두리)색?J(?:둘 ?다|모두|전부) (.+)$`
  .split('\n')
  .map((line) => {
    const [replacement = '', source = ''] = line.split('~');
    return [pattern(source), replacement] as const;
  });

/** 방향은 뒤의 여백·모서리에만 걸린다. */
export const DIRECTION_PATTERN = pattern(
  '^(?:(?:[왼오른위아래]+쪽?|[상하]단|좌우)\\s+)+(?:테두리|M)',
);

const REVERSED_COLOR_PATTERN = pattern('^(\\S+) (T|배경|버튼|테두리)색?(?:으?로|[은는을를])?$');

/** 군말과 부탁하는 말끝을 뗀다. */
export const stripPolite = (source: string): string => {
  let text = source.replace(FILLER_PATTERN, '').replace(/\s+/gu, ' ').trim();
  for (;;) {
    const next = text.replace(POLITE_PATTERN, '').trim();
    if (next === text || next.length === 0) {
      return text;
    }
    text = next;
  }
};

/** 평소 말투의 구절 하나를 바꾼다. 거꾸로 말한 색은 구절 전체가 `색 속성` 일 때만 바꾼다. */
export const rewritePhrase = (source: string, isColor: (value: string) => boolean): string => {
  const text = RULES.reduce(
    (value, [search, replacement]) => value.replace(search, replacement),
    stripPolite(source).replace(SHADE_PATTERN, shadeColor),
  );
  return text.replace(REVERSED_COLOR_PATTERN, (match, value, property) =>
    isColor(value) ? `${property}색 ${value}` : match,
  );
};
