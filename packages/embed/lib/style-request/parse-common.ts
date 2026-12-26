import type { InlinePreviewProperty } from './dictionary';
import { rewritePhrase, stripPolite } from './rewrite-phrase';
import type { SpaceSide, UnsourcedChoice } from './style-choice';

// INT-20261225-011032 — 말 하나가 여러 선언이 되거나 값을 고르게 해야 하는 구절. 모르는 말이 남으면 null.

export type CommonPhrase =
  | { readonly css: readonly (readonly [InlinePreviewProperty, string])[] }
  | { readonly choice: UnsourcedChoice }
  | { readonly hint: string };

const MAX_LENGTH = 120;
const CANDIDATE =
  /그림자|여백|패딩|마진|밑줄|underline|스크롤|길면|넘치면|줄임|찌그러|비율|그라데이션/i;
const ENDING =
  '(?:해|하게|되게)?(?:(?:주실|줄)수있(?:나요|어요?|을까요?)|주세요|주실래요|줄래요?|줘요?)?\\??$';
const pattern = (source: string): RegExp => new RegExp(`^${source}${ENDING}`, 'i');

const TEXT = '(?:(?:글자|글씨|텍스트|내용|문장)[가이은는에]?)?';
const UNDERLINE = pattern(`${TEXT}(?:밑줄|underline)[을은도]?(?:그어|넣어|쳐|추가|있게|표시)?`);
const NO_UNDERLINE = pattern(`${TEXT}밑줄[을은도]?(?:없애|빼|지워|제거|없게|없음)`);
const ELLIPSIS = pattern(
  `${TEXT}(?:(?:길면|넘치면)(?:\\.{2,}|…)|(?:길면|넘치면)?말줄임표?)(?:으?로)?(?:처리|표시|나오게|보이게)?`,
);
const SCROLL = pattern(
  `${TEXT}(?:길면|넘치면)?스크롤(?:바[가를]?)?(?:되게|가능하게|생기게|나오게|넣어|처리)?`,
);
const SHADOW = pattern(
  '(?:카드|버튼|박스)?그림자[를은도]?(?=.)(?:살짝|약간|조금|은은하게|[약연진강]하게|세게)?만?(?:넣어|추가|생기게|있게|만들어)?',
);
const FIT = pattern(
  '(?:(?:사진|이미지|그림|영상)[이가은는을를]?)?(?:안찌그러지게|찌그러지지않게|비율을?(?:유지|맞게))',
);

const SPACE = '(패딩|마진|(?:(?:안쪽|내부|바깥쪽?|외부) ?)?여백)[을를은는의]? ?';
const SIDE =
  '(위 ?아래|상하|좌우|양옆|왼쪽|오른쪽|위쪽?|아래쪽?|상단|하단)(?:만|에|으로|의)?[을를은는]? ?';
const SPACE_FIRST = new RegExp(`^${SPACE}(?:${SIDE})?(.+)$`);
const SIDE_FIRST = new RegExp(`^${SIDE}${SPACE}(?=.)`);

const SIDES: readonly (readonly [SpaceSide, RegExp])[] = [
  ['top', /[위상]/],
  ['bottom', /[아하]/],
  ['left', /[왼좌양]/],
  ['right', /[오우양]/],
];

const DIRECTIONS: readonly (readonly [string, RegExp])[] = [
  ['to bottom right', /대각선(?:으로)?/],
  ['to bottom', /(?:(?:위|아래)에서 ?(?:위|아래)쪽?|위 ?아래|세로)(?:으?로)?/],
  ['to right', /(?:[왼오]른?쪽에서 ?[왼오]른?쪽|좌우|가로)(?:으?로)?/],
];

/** 방향·색 말고 모르는 말이 남으면 조건이나 다른 속성일 수 있어 읽지 않는다. */
const parseGradient = (
  polite: string,
  colorOf: (raw: string) => string | null,
): CommonPhrase | null => {
  const rest = polite.replace(/그라데이션(?:[을를은]|으?로)?(?= |$)/, ' ');
  const [direction, spoken = /$/] = DIRECTIONS.find(([, search]) => search.test(rest)) ?? [];
  const text = rest
    .replace(spoken, ' ')
    .replace(
      /(?<!\S)(?:(?:버튼|카드|박스)?(?: ?배경색?)?[에을은의]?|배경으로|넣어|추가|→)(?!\S)/g,
      ' ',
    )
    .replace(/(?:에서|(?<=색)랑|이랑|하고|[와과])(?!\S)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = rewritePhrase(text, () => false).match(/[^\s(]+(?:\([^)]*\))?\S*/g) ?? [];
  const colors = words.map((word) => colorOf(word) ?? '');
  const isUnknown = (word: string, index: number): boolean =>
    colors[index] === '' && !/^(?!글|텍|폰|테|배|버).+색(?:으로)?$/.test(word);
  if (words.some(isUnknown)) {
    return null;
  }
  if (colors.length > 2) {
    return { hint: '그라데이션 색은 2개까지 쓸 수 있어요' };
  }
  const pair = [colors[0] ?? '', colors[1] ?? ''];
  if (/(?:아래|오른쪽)에서 ?[위왼]/.test(rest)) {
    pair.reverse();
  }
  return direction !== undefined && pair.every(Boolean)
    ? { css: [['background-image', `linear-gradient(${direction}, ${pair.join(', ')})`]] }
    : {
        choice: {
          kind: 'gradient',
          ...(direction === undefined ? {} : { direction }),
          colors: pair,
        },
      };
};

const parseSpace = (
  polite: string,
  valueOf: (property: InlinePreviewProperty, raw: string) => string | null,
): CommonPhrase | null => {
  const [, name, side = '', tail = ''] =
    SPACE_FIRST.exec(polite.replace(SIDE_FIRST, '$2 $1 ')) ?? [];
  if (name === undefined) {
    return null;
  }
  const property = /^[패안내]/.test(name)
    ? 'padding'
    : name.startsWith('여백')
      ? undefined
      : 'margin';
  const sides = SIDES.flatMap(([edge, word]) => (word.test(side) ? [edge] : []));
  if (/^(?:넓게|좁게|넉넉하게|넣어|추가)$/.test(tail)) {
    return {
      choice: {
        kind: 'level',
        target: 'space',
        sides,
        ...(property === undefined ? {} : { property }),
      },
    };
  }
  if (property !== undefined) {
    const css = sides.map((edge) => {
      const longhand = `${property}-${edge}` as const;
      return [longhand, valueOf(longhand, tail) ?? ''] as const;
    });
    return css.length > 0 && css.every(([, value]) => value !== '') ? { css } : null;
  }
  const value = valueOf(sides.length === 0 ? 'padding' : 'padding-top', tail);
  return value === null ? null : { choice: { kind: 'space-side', sides, value } };
};

export const parseCommonPhrase = (
  phrase: string,
  valueOf: (property: InlinePreviewProperty, raw: string) => string | null,
  colorOf: (raw: string) => string | null,
): CommonPhrase | null => {
  if (phrase.length > MAX_LENGTH || !CANDIDATE.test(phrase)) {
    return null;
  }
  const polite = stripPolite(phrase);
  const texts = [phrase.replace(/(?<!\S)좀(?!\S)/g, ''), polite].map((text) =>
    text.replace(/\s+/g, ''),
  );
  const matches = (search: RegExp): boolean => texts.some((text) => search.test(text));
  if (matches(UNDERLINE)) {
    return { css: [['text-decoration', 'underline']] };
  }
  if (matches(NO_UNDERLINE)) {
    return { css: [['text-decoration', 'none']] };
  }
  if (matches(ELLIPSIS)) {
    return {
      css: [
        ['overflow', 'hidden'],
        ['text-overflow', 'ellipsis'],
        ['white-space', 'nowrap'],
      ],
    };
  }
  if (matches(SCROLL)) {
    return { css: [['overflow', 'auto']] };
  }
  if (matches(SHADOW)) {
    return { choice: { kind: 'level', target: 'shadow' } };
  }
  if (matches(FIT)) {
    return { choice: { kind: 'object-fit' } };
  }
  return polite.includes('그라데이션')
    ? parseGradient(polite, colorOf)
    : parseSpace(polite, valueOf);
};
