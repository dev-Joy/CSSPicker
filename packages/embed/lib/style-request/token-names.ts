import type { CssVariableEntry } from '@csspicker/shared';
import { MAX_CSS_VARIABLES } from '../main-world/css-variables';

// INT-20261225-011039 §6.1·§6.2 — 말한 색 이름을 화면에서 모은 CSS 변수와 맞춘다.
// 이름이 같은 것만 찾는다. 색인지는 요소가 있는 적용 단계에서 확인한다.

const NAMES_BY_WORD = new Map(
  `메인,주,주요=primary,main
보조=secondary
강조,포인트=accent
브랜드=brand
위험,에러,오류=danger,error,destructive
성공=success
경고=warning
기본글자,본문글자=foreground,text
기본배경=background,bg
기본테두리=border
흐린=muted`
    .split('\n')
    .flatMap((line) => {
      const [words = '', names = ''] = line.split('=');
      return words.split(',').map((word) => [word, names.split(',')] as const);
    }),
);

const ENGLISH_NAMES: ReadonlySet<string> = new Set([...NAMES_BY_WORD.values()].flat());

const COLOR_WORD = /(?:색상|색깔|색|컬러)$/u;
const VARIABLE_NAME = /^--[\w-]+$/;

/** 색 변수가 `221 83% 53%`·`221, 83%, 53%` 처럼 숫자만 담긴 값인지. `hsl()` 로 감싸야 색이 된다. */
export const HSL_NUMBERS =
  /^-?[\d.]+(?:deg)?(?:\s+[\d.]+%\s+[\d.]+%(?:\s*\/\s*[\d.]+%?)?|(?:\s*,\s*[\d.]+%){2}(?:\s*,\s*[\d.]+%?)?)$/;

export type TokenNameResult =
  /** 토큰 이름이 아닌 말. */
  | { readonly kind: 'none' }
  | { readonly kind: 'matched'; readonly names: readonly string[] }
  | { readonly kind: 'not-found'; readonly spoken: string };

/** `var(--x)`·`hsl(var(--x))` 의 변수 이름. 다른 값이면 null. */
export const tokenNameOf = (value: string): string | null => {
  const match = /^(?:hsl\(var\((--[\w-]+)\)\)|var\((--[\w-]+)\))$/.exec(value);
  return match?.[1] ?? match?.[2] ?? null;
};

export const resolveTokenName = (
  value: string,
  variables: readonly CssVariableEntry[],
): TokenNameResult => {
  const spoken = value.trim();
  const known = new Set(
    variables.map(({ name }) => name).filter((name) => VARIABLE_NAME.test(name)),
  );
  const find = (names: readonly string[], isNamed: boolean): TokenNameResult => {
    const found = names.filter((name) => known.has(name));
    return found.length > 0
      ? { kind: 'matched', names: found }
      : isNamed
        ? { kind: 'not-found', spoken }
        : { kind: 'none' };
  };

  const written = tokenNameOf(spoken);
  if (written !== null) {
    // 목록이 꽉 찼으면 빠진 변수일 수 있어 적용할 때 요소에서 확인한다.
    return variables.length >= MAX_CSS_VARIABLES
      ? { kind: 'matched', names: [written] }
      : find([written], true);
  }
  if (VARIABLE_NAME.test(spoken)) {
    return find([spoken], true);
  }
  const compact = spoken.replace(/\s+/gu, '');
  const word = compact.replace(COLOR_WORD, '');
  const korean = word === '주' && word === compact ? undefined : NAMES_BY_WORD.get(word);
  const findAny = (names: readonly string[], isNamed: boolean): TokenNameResult =>
    find(
      names.flatMap((name) => [`--${name}`, `--color-${name}`]),
      isNamed,
    );
  if (korean !== undefined) {
    return findAny(korean, true);
  }
  if (!/^[a-z][\w-]*$/i.test(spoken.replace(COLOR_WORD, '').trim())) {
    return { kind: 'none' };
  }
  const exact = findAny([word], false);
  const lower = word.toLowerCase();
  return exact.kind === 'matched' ? exact : findAny([lower], ENGLISH_NAMES.has(lower));
};

export const missingTokenHintOf = (spoken: string): string =>
  `${spoken}에 맞는 변수를 찾지 못했어요. 색 이름이나 색값을 적어 주세요`;

/** 못 찾은 말에 보여 줄 안내. 일부만 모았으면 없다고 단정하지 않는다. */
export const tokenHintFor = (spoken: string, variables: readonly CssVariableEntry[]): string =>
  variables.length === 0
    ? '이 화면에서 색 변수를 찾지 못했어요. 색 이름이나 색값을 적어 주세요'
    : variables.length >= MAX_CSS_VARIABLES
      ? '변수가 많아 일부만 확인했어요. var(--이름)으로 적어 보세요'
      : missingTokenHintOf(spoken);
