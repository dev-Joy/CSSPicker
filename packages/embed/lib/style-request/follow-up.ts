import { validateSafePreviewDeclaration } from '@csspicker/shared';
import { PROPERTY_KEYWORDS, type InlinePreviewProperty } from './dictionary';
import { CONNECTIVE_PATTERN, normalizeInput, SCOPE_PATTERN } from './normalize-request';
import {
  parseStyleRequest,
  type ParsedStyleDeclaration,
  type Variables,
} from './parse-style-request';
import { stripPolite } from './rewrite-phrase';
import type { RequestState } from './state-phrases';

// INT-20261225-011040 — 바로 앞 변경을 가리키는 말의 판정과 계산(순수 함수). 이력은 훅이 가진다.

export type AdjustDirection = 'up' | 'down';

/** `delta` 는 부호 없는 수와 단위(`5px`)다. 더할지 뺄지는 방향이 정한다. */
export type AdjustAmount = 'step' | { readonly delta: string } | { readonly factor: number };

export type FollowUpRequest =
  | {
      readonly kind: 'adjust';
      readonly direction: AdjustDirection | 'same';
      readonly amount: AdjustAmount;
      readonly property?: InlinePreviewProperty;
      readonly rest: string;
    }
  | { readonly kind: 'repeat'; readonly rest: string }
  | { readonly kind: 'back' }
  | { readonly kind: 'replace'; readonly rest: string }
  | { readonly kind: 'cancel-all' };

const MAX_PHRASE_LENGTH = 60;
const JUST_NOW = '(?:방금|직전|마지막)(?: ?한)? ?(?:거|것|꺼|건|변경)[을은]?';
const REPLACE = new RegExp(`^${JUST_NOW} ?(?:말고|취소하고|빼고),? `, 'u');
const BACK = new RegExp(
  `^(?:${JUST_NOW} ?(?:취소|되돌려)|되돌려|(?:아까|이전) ?(?:걸|거|것|꺼)(?:으?로)?(?: ?(?:되?돌려|돌아가))?)$`,
  'u',
);
const CANCEL_ALL = /^(?:다|모두|전부|싹) ?취소$/u;
const REPEAT = /^한 ?번만? ?더$/u;
const COMPLAINT =
  /^(?:아 )?너무 (?:(커(?:요|서)?|크(?:다|네요?)|큰데요?)|작(?:아(?:요|서)?|다|네요?|은데요?))[,.!]* /u;
/** 속성 / 수치·단위 / 배수 / 정도 / 동작. 구절 전체가 맞아야 한다. */
const ADJUST = new RegExp(
  '^(?:(?!(?:조금|쪼금|쫌|약간|살짝|더)만? )(?<name>[가-힣a-z][가-힣a-z -]*?) (?=[\\d.]|더|조금|쪼금|쫌|약간|살짝|한 ?번))?' +
    '(?:(?<delta>\\d+(?:\\.\\d+)?|\\.\\d+) ?(?<unit>픽[셀쎌]|[a-z]+|%)?만? ?' +
    '|(?<factor>두 ?배|세 ?배|(?:\\d+(?:\\.\\d+)?) ?배|절?반)(?:으?로)? ?)?' +
    '(?<more>(?:(?:조금|쪼금|쫌|약간|살짝)만? ?)?더|더 (?:조금|쪼금|쫌|약간)만?|(?:조금|쪼금|쫌|약간|살짝)만?)? ?' +
    '(?:(?<up>키워|늘려|높여|크게(?: 키워)?)|(?<down>줄여|낮춰|작게(?: 줄여)?)' +
    '|(?<bold>굵게)|(?<thin>얇게)|(?<round>둥글게))?$',
  'iu',
);

const propertyNamed = (name: string): InlinePreviewProperty | undefined => {
  if (/^(?:요소 ?)?간격$|^gap$/iu.test(name)) {
    return 'gap';
  }
  return PROPERTY_KEYWORDS.find(({ keyword }) => keyword === name.toLowerCase())?.property;
};

const readAdjust = (phrase: string): Omit<FollowUpRequest & { kind: 'adjust' }, 'rest'> | null => {
  const complaint = COMPLAINT.exec(phrase);
  const groups = ADJUST.exec(phrase.slice(complaint?.[0].length ?? 0))?.groups;
  if (groups === undefined) {
    return null;
  }
  const { name, delta, unit = '', factor, more = '', up, down, bold, thin, round } = groups;
  const isMore = more.includes('더');
  const said: AdjustDirection | undefined = [up, bold, round].some(Boolean)
    ? 'up'
    : down || thin
      ? 'down'
      : undefined;
  let direction = said;
  let amount: AdjustAmount = 'step';
  if (factor !== undefined) {
    // `두 배 더` 는 두 배인지 세 배인지 모른다.
    const times = /반$/u.test(factor)
      ? 0.5
      : factor.startsWith('두')
        ? 2
        : factor.startsWith('세')
          ? 3
          : Number.parseFloat(factor);
    direction = times > 1 ? 'up' : 'down';
    if (more !== '' || !(times > 0) || times === 1 || (said ?? direction) !== direction) {
      return null;
    }
    amount = { factor: times };
  } else if (delta !== undefined) {
    // `5px 크게` 는 5px 로 하라는 말일 수도 있다.
    if (!isMore && !/^(?:키워|늘려|높여|줄여|낮춰)$/u.test(up ?? down ?? '')) {
      return null;
    }
    amount = { delta: `${delta}${unit.startsWith('픽') ? 'px' : unit.toLowerCase()}` };
  } else if (!isMore && (said === undefined || (more === '' && /게$/u.test(up ?? down ?? '')))) {
    // `조금만` 은 방향을 모르고, `크게` 는 기존 파서가 값으로 읽는다.
    return null;
  }
  if (complaint !== null && direction !== (complaint[1] === undefined ? 'up' : 'down')) {
    return null;
  }

  // `글자 줄여줘` 처럼 혼자서도 뜻이 있는 말은 `더` 가 있을 때만 앞 변경을 가리킨다고 본다.
  const isNamed = name !== undefined || Boolean(bold ?? thin ?? round);
  if (!isNamed) {
    return { kind: 'adjust', direction: direction ?? 'same', amount };
  }
  if (!isMore) {
    return null;
  }
  const spoken =
    name === undefined
      ? undefined
      : (propertyNamed(name) ?? propertyNamed(name.replace(/(?:[을를은는이가]|만)$/u, '')));
  let property = spoken;
  if (spoken === 'color') {
    // `글자` 는 크기·굵기·색을 모두 가리키므로 동작이 있어야 정해진다.
    property = bold || thin ? 'font-weight' : (up ?? down) ? 'font-size' : undefined;
  } else if (spoken === 'border') {
    property = 'border-width';
  } else if (name === undefined) {
    property = round ? 'border-radius' : 'font-weight';
  }
  if (
    property === undefined ||
    !Object.hasOwn(RULES, property) ||
    // `투명도 더 높여` 는 더 투명하게 하라는 말일 수도 있다.
    name?.startsWith('투명도') ||
    ((bold || thin) && property !== 'font-weight' && property !== 'border-width') ||
    (round && property !== 'border-radius')
  ) {
    return null;
  }
  return { kind: 'adjust', direction: direction ?? 'same', amount, property };
};

/** 뒤 요청에 해석하지 못한 부정·조건이 있으면 앞말에도 걸릴 수 있다(`조금 더, 하지 마`). */
const isScopedRest = (rest: string, cssVariables: Variables): boolean =>
  SCOPE_PATTERN.test(rest) && parseStyleRequest(rest, { cssVariables }).failures.length > 0;

/** 첫 조각 전체가 이어받는 말일 때만 판정하고, 아니면 null 이다. */
export const readFollowUp = (input: string, cssVariables?: Variables): FollowUpRequest | null => {
  // 길이가 바뀌지 않아 위치로 원문을 자를 수 있다.
  const text = normalizeInput(input);
  const start = /^[\s,]*/u.exec(text)?.[0].length ?? 0;
  const body = text.slice(start);
  const phraseOf = (raw: string): string | null => {
    const phrase = raw.replace(/\s+/gu, ' ').trim();
    return phrase.length > 0 && phrase.length <= MAX_PHRASE_LENGTH ? phrase : null;
  };

  const replace = REPLACE.exec(body);
  if (replace !== null) {
    const rest = input.slice(start + replace[0].length).trim();
    return rest === '' || isScopedRest(rest, cssVariables) ? null : { kind: 'replace', rest };
  }

  // `너무 커, 조금만 줄여` 의 쉼표는 조각을 나누지 않는다.
  const from = COMPLAINT.exec(body.slice(0, MAX_PHRASE_LENGTH))?.[0].length ?? 0;
  const head = body.slice(from, from + MAX_PHRASE_LENGTH * 2);
  const cuts = [/[,\r\n]\s*/u.exec(head), ...head.matchAll(CONNECTIVE_PATTERN)]
    .filter((match) => match !== null)
    .map((match) => [from + match.index, from + match.index + match[0].length] as const)
    .toSorted(([left], [right]) => left - right);
  const [first] = cuts;
  const [end, next] = first ?? [body.length, body.length];
  const raw = phraseOf(body.slice(0, end));
  if (raw === null) {
    return null;
  }
  const phrase = stripPolite(raw).replace(/더요$/u, '더');
  const rest = input.slice(start + next).trim();
  if (rest === '') {
    if (CANCEL_ALL.test(phrase)) {
      return { kind: 'cancel-all' };
    }
    // 부탁하는 말끝을 떼면 `로` 도 함께 떨어진다. `아까 거` 까지만 쓴 말은 뜻을 모른다.
    if (BACK.test(phrase) && !/[걸거것꺼]$/u.test(raw)) {
      return { kind: 'back' };
    }
  }
  const request: { kind: 'repeat' } | ReturnType<typeof readAdjust> = REPEAT.test(phrase)
    ? { kind: 'repeat' }
    : readAdjust(phrase);
  return request === null || (rest !== '' && isScopedRest(rest, cssVariables))
    ? null
    : { ...request, rest };
};

type AdjustRule = {
  /** 단위마다 `[한 단계, 위 한계]`. */
  readonly units?: Readonly<Record<string, readonly [step: number, max: number]>>;
  /** 단위를 가리지 않고 현재 값에 곱하는 한 단계. */
  readonly ratio?: number;
  readonly min: number;
  /** 아래 한계 자체는 쓸 수 없는지. */
  readonly isAboveMin?: boolean;
};

const LENGTH_STEPS = { px: [4, Infinity], em: [0.25, Infinity], rem: [0.25, Infinity] } as const;
const SPACE_RULE: AdjustRule = { units: LENGTH_STEPS, min: 0 };
const SIZE_RULE: AdjustRule = { ratio: 0.1, min: 0, isAboveMin: true };

/** 한 번에 바뀌는 양(spec §6.2). `%` 불투명도와 글자 크기 `%` 의 위 한계는 같은 뜻의 값으로 맞췄다. */
const RULES: Readonly<Record<string, AdjustRule>> = {
  'font-size': {
    units: { px: [2, 160], em: [0.125, 10], rem: [0.125, 10], '%': [10, 1000] },
    min: 0,
    isAboveMin: true,
  },
  padding: SPACE_RULE,
  margin: SPACE_RULE,
  gap: SPACE_RULE,
  'border-radius': { units: { px: [4, Infinity], '%': [10, 50] }, min: 0 },
  'border-width': { units: { px: [1, Infinity] }, min: 0 },
  width: SIZE_RULE,
  height: SIZE_RULE,
  opacity: { units: { '': [0.1, 1], '%': [10, 100] }, min: 0 },
  'font-weight': { units: { '': [100, 900] }, min: 100 },
};

const WEIGHT_NUMBERS: Readonly<Record<string, string>> = { normal: '400', bold: '700' };
const NUMBER_PATTERN = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))([a-z]*|%)$/iu;
const MAX_NUMBER = 1_000_000;

export type AdjustFailureReason = 'limit-min' | 'limit-max' | 'not-adjustable' | 'unit-mismatch';

export type AdjustResult =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly reason: AdjustFailureReason };

/**
 * 값 하나를 표대로 바꾼다. 한 단계가 한계를 넘으면 한계까지만 가고, 직접 말한 수치가 넘으면 바꾸지 않는다.
 * `border` 는 두께만 바꾼다.
 */
export const adjustValue = (
  property: string,
  value: string,
  direction: AdjustDirection,
  amount: AdjustAmount,
): AdjustResult => {
  const fail = (reason: AdjustFailureReason): AdjustResult => ({ ok: false, reason });
  if (property === 'border') {
    const [width = ''] = value.split(' ');
    const result = adjustValue('border-width', width, direction, amount);
    return result.ok ? { ok: true, value: `${result.value}${value.slice(width.length)}` } : result;
  }
  const base = property.replace(/^(padding|margin)-.+$|^(?:row|column)-(gap)$/u, '$1$2');
  const rule = Object.hasOwn(RULES, base) ? RULES[base] : undefined;
  const isWeight = base === 'font-weight';
  const [, digits, rawUnit = ''] =
    NUMBER_PATTERN.exec((isWeight ? WEIGHT_NUMBERS[value] : undefined) ?? value) ?? [];
  if (rule === undefined || digits === undefined) {
    return fail('not-adjustable');
  }
  const current = Number(digits);
  const unit = rawUnit.toLowerCase();
  const [step, max] =
    rule.ratio === undefined
      ? (rule.units?.[unit] ?? [])
      : [Math.abs(current) * rule.ratio, unit === '%' ? 100 : Infinity];
  if (step === undefined || max === undefined) {
    return fail('not-adjustable');
  }

  const sign = direction === 'up' ? 1 : -1;
  const isStep = amount === 'step';
  let next: number;
  if (isStep) {
    next = current + sign * step;
  } else if ('factor' in amount) {
    next = current * amount.factor;
  } else {
    const [, delta, deltaUnit = ''] = NUMBER_PATTERN.exec(amount.delta) ?? [];
    if (delta === undefined || deltaUnit.toLowerCase() !== unit) {
      return fail('unit-mismatch');
    }
    next = current + sign * Number(delta);
  }
  if (!(Math.abs(next) <= MAX_NUMBER)) {
    return fail('not-adjustable');
  }

  const { min, isAboveMin = false } = rule;
  // 음수 여백은 0 까지만 늘린다.
  const top = current < 0 ? 0 : max;
  const limit = direction === 'up' ? 'limit-max' : 'limit-min';
  if (next > current && next > top) {
    if (!isStep || current >= top) {
      return fail('limit-max');
    }
    next = top;
  } else if (next < current && (next < min || (isAboveMin && next === min))) {
    if (!isStep || isAboveMin || current <= min) {
      return fail('limit-min');
    }
    next = min;
  }
  const rounded = Number(next.toFixed(3));
  if (rounded === current || (isAboveMin && rounded <= min)) {
    return fail(limit);
  }
  // 파서는 굵기를 100 단위로만 읽는다.
  if (isWeight && rounded % 100 !== 0) {
    return fail('not-adjustable');
  }
  const text = `${rounded === 0 ? 0 : rounded}${unit}`;
  return validateSafePreviewDeclaration(property, text).ok
    ? { ok: true, value: text }
    : fail('not-adjustable');
};

/**
 * `조금 더` 처럼 방향이 없는 말이 이어받을 방향. 비교할 수 없으면 늘리는 쪽이다.
 * 글자 크기의 em·% 는 부모 기준이라 px 인 처음 값과 바로 비교할 수 없어 1em 과 비교한다.
 */
export const directionOf = (
  property: string,
  before: string | undefined,
  after: string,
): AdjustDirection => {
  const read = (value = ''): readonly [number, string] => {
    const [, digits, unit = ''] = NUMBER_PATTERN.exec(WEIGHT_NUMBERS[value] ?? value) ?? [];
    return [Number(digits), unit.toLowerCase()];
  };
  const [from, fromUnit] = read(before);
  const [to, toUnit] = read(after);
  const parent = property === 'font-size' ? { em: 1, '%': 100 }[toUnit] : undefined;
  return to < (fromUnit === toUnit ? from : (parent ?? 0)) ? 'down' : 'up';
};

export type RequestStep = {
  /** 값을 바꾼 선언도 `source` 는 처음 말 그대로 둔다. */
  readonly declarations: readonly ParsedStyleDeclaration[];
  /** 배치 의도처럼 CSS 표기로 쓸 수 없어 말한 그대로 남길 구절. */
  readonly keptSources?: readonly string[];
};

const GRADIENT_WORDS: Readonly<Record<string, string>> = {
  'to bottom': '위에서 아래로',
  'to right': '왼쪽에서 오른쪽으로',
  'to bottom right': '대각선으로',
};

export const STATE_PHRASES: Readonly<Record<RequestState, string>> = {
  hover: '마우스 올리면',
  focus: '포커스되면',
  active: '누르면',
};

/** 파서는 `background-image:` 표기를 읽지 않으므로 그라데이션은 말로 쓴다. */
const notationOf = ({ property, value, state }: ParsedStyleDeclaration): string => {
  const [, direction = '', colors = ''] = /^linear-gradient\(([a-z ]+), (.+)\)$/u.exec(value) ?? [];
  const words = GRADIENT_WORDS[direction];
  const text =
    property === 'background-image' && words !== undefined
      ? `${words} ${colors.replace(/,(?![^(]*\))/u, '')} 그라데이션`
      : `${property}: ${value}`;
  return state === undefined ? text : `${STATE_PHRASES[state]} ${text}`;
};

/** 문장을 다시 읽으면 같은 선언만 나오는지. */
const readsAs = (
  text: string,
  declarations: readonly ParsedStyleDeclaration[],
  cssVariables: Variables,
): boolean => {
  const parsed = parseStyleRequest(text, { cssVariables });
  return (
    parsed.failures.length === 0 &&
    parsed.declarations.length === declarations.length &&
    declarations.every(({ property, value, state }) =>
      parsed.declarations.some(
        (entry) => entry.property === property && entry.value === value && entry.state === state,
      ),
    )
  );
};

/**
 * 입력란에 쓸 문장. 다시 읽어 같은 선언이 나오는 구절은 말한 그대로, 바뀐 구절은 CSS 표기로 쓴다.
 * 파서가 CSS 표기로도 못 읽는 값(고른 그림자)은 말한 그대로 둔다.
 */
export const requestTextOf = (
  { declarations, keptSources = [] }: RequestStep,
  cssVariables?: Variables,
): string => {
  const reads = (text: string, group: readonly ParsedStyleDeclaration[]): boolean =>
    readsAs(text, group, cssVariables);
  const groups = new Map<string, ParsedStyleDeclaration[]>();
  for (const entry of declarations) {
    groups.set(entry.source, [...(groups.get(entry.source) ?? []), entry]);
  }
  const join = (textOf: (source: string, group: ParsedStyleDeclaration[]) => string): string =>
    [...new Set([...keptSources, ...[...groups].map(([source, group]) => textOf(source, group))])]
      .filter(Boolean)
      .join(', ');
  const cssOf = (source: string, group: ParsedStyleDeclaration[]): string => {
    const css = group.map(notationOf).join(', ');
    return reads(css, group) ? css : source;
  };
  const text = join((source, group) => (reads(source, group) ? source : cssOf(source, group)));
  // 따로 읽을 때와 이어 읽을 때 뜻이 달라지면 모두 CSS 표기로 쓴다.
  return reads(text, declarations) ? text : join(cssOf);
};
