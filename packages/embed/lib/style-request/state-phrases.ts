import type { PseudoState } from '@csspicker/shared';

// INT-20261229-215442 — 인라인 미리보기 상태 타입 및 transition 병합 최소 유틸.

export type RequestState = Exclude<PseudoState, 'default'>;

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
