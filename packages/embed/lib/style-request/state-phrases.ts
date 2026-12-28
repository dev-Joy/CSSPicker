import type { PseudoState } from '@csspicker/shared';

// INT-20261225-011034 FR-5·FR-10 — 상태를 가리키는 말. 뒤에 오는 말의 해석은 기존 파서가 한다.

export type RequestState = Exclude<PseudoState, 'default'>;

/** 문장에서 뒤의 말이 어디에 걸리는지 알려 주는 표시의 자리. */
export type ScopeMarker<T> = { readonly at: number; readonly end: number; readonly scope: T };

export const markersOf = <T>(
  text: string,
  pattern: RegExp,
  scopeOf: (match: RegExpMatchArray) => T | null,
): ScopeMarker<T>[] =>
  Array.from(text.matchAll(pattern)).flatMap((match) => {
    const scope = scopeOf(match);
    return scope === null ? [] : [{ at: match.index, end: match.index + match[0].length, scope }];
  });

// `hover 시원하게`·`호버 시작` 의 `시` 는 표시가 아니다.
const WHEN = String.raw`\s*(?:하면|되면|시(?![원작])|(?:할|했을|될|됐을)\s*때)`;
const STATE_PATTERN = new RegExp(
  String.raw`(?<!\S)(?:(마우스(?:를|가)?\s*(?:올리면|(?:올릴|올렸을)\s*때)|(?:호버|hover)${WHEN})|(클릭하면|누르면|누르는\s*동안|눌렀을\s*때)|((?:포커스|focus)(?:가)?${WHEN})|평소(?=에|엔)|평상시(?=에|엔))(?:에는|에만|에|엔|는|만)?\s*:?`,
  'giu',
);

export const stateMarkersOf = (text: string): ScopeMarker<PseudoState>[] =>
  markersOf(text, STATE_PATTERN, ([, hover, active, focus]) =>
    hover !== undefined
      ? 'hover'
      : active !== undefined
        ? 'active'
        : focus !== undefined
          ? 'focus'
          : 'default',
  );

const POLITE_TAIL = String.raw`(?:\s*(?:해\s*)?(?:줘요?|주세요))?[.!~\s]*$`;
const KEEP_PATTERN = new RegExp(
  String.raw`^(?:마우스(?:를|가)?\s*올(?:려도|렸을\s*때도|리면)|(?:호버|hover)\s*(?:해도|시(?:에도|에)?|하면))\s*(?:배경|글자|테두리)?\s*색(?:상|깔)?(?:은|이|을|도)?\s*(?:안\s*(?:바뀌|변하)게|(?:바뀌|변하)지\s*(?:않|안|말)게|그대로(?:\s*유지)?|유지)${POLITE_TAIL}`,
  'iu',
);

/** `마우스 올려도 색 안 바뀌게`. */
export const isKeepOnHover = (text: string): boolean => KEEP_PATTERN.test(text);

const TRANSITION_PATTERN = new RegExp(
  String.raw`(?:^|\s)(?:부드럽게|서서히)\s*(?:(?:바뀌|변하|변경되|전환되)(?:게|도록)|전환)${POLITE_TAIL}`,
  'u',
);

/** 끝에 붙은 `부드럽게 바뀌게` 의 자리. 없으면 -1 이다. */
export const transitionAt = (text: string): number => text.search(TRANSITION_PATTERN);

export const TRANSITION_SECONDS = 0.2;

/** 돌아올 때도 끊기지 않게 기본 상태에 두고, 상태에서 바뀌는 속성만 적는다. */
export const transitionValueOf = (properties: readonly string[]): string =>
  [...new Set(properties)].map((property) => `${property} ${TRANSITION_SECONDS}s`).join(', ');

const TRANSITION_VALUE_PATTERN = /^[a-z-]+ 0\.2s(?:, [a-z-]+ 0\.2s)*$/;

/** 이 모듈이 만든 값만 통과시킨다. */
export const isTransitionValue = (value: string): boolean => TRANSITION_VALUE_PATTERN.test(value);

/** 괄호 밖의 구분 기호에서만 나눈다. 괄호가 맞지 않으면 null 이다. */
const splitTopLevel = (value: string, separator: RegExp): string[] | null => {
  const parts = [''];
  let depth = 0;
  for (const char of value) {
    depth += char === '(' ? 1 : char === ')' ? -1 : 0;
    if (depth < 0) {
      return null;
    }
    if (depth === 0 && separator.test(char)) {
      parts.push('');
    } else {
      parts[parts.length - 1] += char;
    }
  }
  return depth === 0 ? parts.map((part) => part.trim()) : null;
};

const TIME = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?m?s$/i;
const TIMING =
  /^(?:ease(?:-in)?(?:-out)?|linear|step-(?:start|end)|normal|allow-discrete|(?:cubic-bezier|steps|linear)\([\w\s.,%+-]*\))$/i;
const PROPERTY = /^-?-?[a-z_][\w-]*$/i;
/** 전체를 대신하는 말이라 목록의 한 항목이 될 수 없다. */
const WIDE = /^(?:inherit|initial|unset|revert|revert-layer)$/i;

/** 전환 항목 하나의 속성과 걸리는 시간. 읽을 수 없으면 null 이다. */
const readTransitionItem = (item: string): { property: string; isInstant: boolean } | null => {
  const tokens = splitTopLevel(item, /\s/)?.filter((token) => token !== '') ?? [];
  const times = tokens.filter((token) => TIME.test(token));
  const names = tokens.filter((token) => !TIME.test(token) && !TIMING.test(token));
  const [property = 'all'] = names;
  return tokens.length === 0 ||
    names.length > 1 ||
    times.length > 2 ||
    !PROPERTY.test(property) ||
    WIDE.test(property)
    ? null
    : {
        property: property.startsWith('--') ? property : property.toLowerCase(),
        isInstant: Number.parseFloat(times[0] ?? '0') === 0,
      };
};

/**
 * 지금 쓰는 전환을 남기고 `properties` 를 부드럽게 바꾼다. 같은 속성만 새 값으로 바꾸고 나머지는 적힌 그대로 둔다.
 * 지금 값을 읽을 수 없으면 덮지 않도록 null 을 돌려준다.
 */
export const mergeTransition = (current: string, properties: readonly string[]): string | null => {
  const items = current.trim() === '' ? [] : splitTopLevel(current, /,/);
  if (items === null) {
    return null;
  }
  const kept: string[] = [];
  for (const item of items) {
    const read = readTransitionItem(item);
    if (read === null) {
      return null;
    }
    const { property, isInstant } = read;
    if (
      property !== 'none' &&
      !(property === 'all' && isInstant) &&
      !properties.includes(property)
    ) {
      kept.push(item);
    }
  }
  return [...kept, transitionValueOf(properties)].join(', ');
};
