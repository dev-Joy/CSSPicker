import { STYLE_REQUEST_MAX_LENGTH } from '@csspicker/shared';
import { layoutIntentKey, type LayoutIntent } from '../layout/layout-intent';
import {
  adjustValue,
  directionOf,
  requestTextOf,
  STATE_PHRASES,
  type AdjustAmount,
  type AdjustDirection,
  type AdjustFailureReason,
  type FollowUpRequest,
} from './follow-up';
import type { ParsedStyleDeclaration, StyleRequestFailure, Variables } from './parse-style-request';
import { stateKeyOf } from './structured-requests';
import {
  styleChoiceKey,
  type ChoiceOption,
  type OpenStyleChoice,
  type ParsedStructuredRequest,
  type StyleChoicePick,
} from './style-choice';

// INT-20261225-011040 — 이력의 마지막 단계에 이어받는 말을 더해 새 문장을 만든다.
// 새 문장을 다시 읽은 결과가 기대와 같을 때만 쓰므로, 보인 것과 저장·전달하는 것이 어긋나지 않는다.

export const FOLLOW_UP_NOTICES = {
  pending: 'Enter를 누르면 직전 변경에 이어서 적용해요',
  empty: '먼저 바꿀 것을 적어 주세요. 예: 글자 크게',
  ai: 'AI 미리보기를 먼저 확정하거나 취소해 주세요',
  confirmed: '이미 확정한 변경은 변경 목록에서 지워 주세요',
  done: '이어서 적용했어요',
  undone: '앞 변경으로 되돌렸어요',
} as const;

const VALUE_NOTICE = '얼마로 바꿀지 적어 주세요. 예: 글자 20px';
const COLOR_NOTICE = '원하는 색을 적어 주세요. 예: 배경 파란색';
const REPEAT_NOTICE = '되풀이할 변경이 없어요. "조금 더"처럼 적어 주세요';
const CONTROL_NOTICE = '컨트롤로 값이 바뀌었어요. 원하는 값을 적어 주세요. 예: 글자 20px';
const LENGTH_NOTICE = `바꾼 문장이 ${STYLE_REQUEST_MAX_LENGTH}자를 넘어요. 나눠서 적어 주세요`;
const FAILURE_NOTICES: Readonly<Record<AdjustFailureReason, string>> = {
  'limit-min': '더 줄일 수 없어요',
  'limit-max': '더 키울 수 없어요',
  'unit-mismatch': '단위가 달라요. 원하는 값을 숫자로 적어 주세요. 예: 글자 20px',
  'not-adjustable': VALUE_NOTICE,
};

export type StylePicks = ReadonlyMap<string, StyleChoicePick>;

export type LastAdjust = {
  readonly key: string;
  readonly direction: AdjustDirection;
  readonly amount: AdjustAmount;
};

export type HistoryStep = {
  readonly text: string;
  readonly picks: StylePicks;
  readonly lastAdjust?: LastAdjust;
  /** 테두리가 없는 요소의 테두리 색처럼 적용하지 않은 속성. */
  readonly skipped?: readonly string[];
  readonly confirmed?: boolean;
  /** 각 속성을 문장이나 고르기로 마지막에 정한 때의 편집값. 지금과 다르면 컨트롤이 마지막 출처다. */
  readonly saved?: SavedByState;
  /** 문장에서 말했지만 마지막 출처가 컨트롤이거나 `처음 값으로` 인 배치(`layoutIntentKey`). */
  readonly replacedIntents?: readonly string[];
};

/** 문장과 고른 답을 읽은 결과. */
export type SpokenRequest = {
  readonly declarations: readonly ParsedStyleDeclaration[];
  readonly failures: readonly StyleRequestFailure[];
  readonly textIntents: readonly LayoutIntent[];
  readonly structured: readonly ParsedStructuredRequest[];
  readonly choices: readonly OpenStyleChoice[];
  /** 같은 상태의 말에 밀려 넣지 않은 값. 다시 써도 같은 안내가 나오도록 두 말을 구분해 적는다. */
  readonly overridden?: {
    readonly state: NonNullable<ParsedStyleDeclaration['state']>;
    readonly keys: readonly string[];
    readonly sources: readonly string[];
  };
};

export type SavedEdits = Readonly<Record<string, string>>;
export type SavedByState = ReadonlyMap<ParsedStyleDeclaration['state'], SavedEdits>;

/** 요소의 처음 계산값과 그 상태에 저장한 편집값 전체. */
export type SavedStyle = { readonly initial?: string; readonly saved?: SavedEdits };

export type FollowUpPlan =
  | { readonly kind: 'notice'; readonly notice: string }
  | { readonly kind: 'ask'; readonly options: readonly ChoiceOption[] }
  | { readonly kind: 'rewrite'; readonly text: string; readonly lastAdjust: LastAdjust };

type GapIntent = Extract<LayoutIntent, { readonly kind: 'gap' }>;

type Target = {
  readonly key: string;
  readonly base: string;
  readonly source: string;
  readonly entries: ParsedStyleDeclaration[];
  readonly gaps: readonly GapIntent[];
};

const LABELS: Readonly<Record<string, string>> = {
  'font-size': '글자 크기',
  'font-weight': '글자 굵기',
  color: '글자색',
  'background-color': '배경색',
  border: '테두리',
  'border-radius': '모서리',
  padding: '안쪽 여백',
  margin: '바깥쪽 여백',
  width: '너비',
  height: '높이',
  opacity: '불투명도',
  gap: '간격',
};

const baseOf = (property: string): string =>
  /^border-.*radius$/u.test(property)
    ? 'border-radius'
    : property.replace(/^(padding|margin|border)-.+$|^(?:row|column)-(gap)$/u, '$1$2');

/** `padding` 이 `padding-top` 을 덮듯 앞 속성이 뒤 속성을 모두 덮는지. */
const covers = (whole: string, part: string): boolean =>
  whole === part ||
  (baseOf(whole) === baseOf(part) &&
    (whole === 'border-radius' || whole === 'gap' || part.startsWith(`${whole}-`)));

/** 방금 고른 값과 겹치는 편집값만 지금 것으로 맞춰, 그 속성의 마지막 출처를 고르기로 바꾼다. */
export const rebaseSaved = (
  saved: SavedByState,
  current: SavedByState,
  picked: readonly ParsedStyleDeclaration[],
): SavedByState => {
  const next = new Map([...current, ...saved]);
  for (const { state, property } of picked) {
    const isOther = ([key]: readonly [string, string]): boolean =>
      !covers(key, property) && !covers(property, key);
    next.set(
      state,
      Object.fromEntries([
        ...Object.entries(next.get(state) ?? {}).filter(isOther),
        ...Object.entries(current.get(state) ?? {}).filter((entry) => !isOther(entry)),
      ]),
    );
  }
  return next;
};

/** 문장을 적용한 뒤 편집값이 바뀐 범위. 한쪽만 바뀌었으면 `part` 다. */
const replacedPartOf = (
  property: string,
  before: SavedEdits,
  after: SavedEdits,
): 'none' | 'part' | 'all' => {
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => before[key] !== after[key],
  );
  return changed.some((key) => covers(key, property))
    ? 'all'
    : changed.some((key) => covers(property, key))
      ? 'part'
      : 'none';
};

const isTransition = ({ property }: { readonly property: string }): boolean =>
  property === 'transition';

/** 같은 상태의 같은 종류를 하나로 묶는다. `말줄임` 처럼 한 낱말이 펼친 이름 없는 속성들도 묶는다. */
const targetsOf = (
  { declarations, textIntents }: SpokenRequest,
  skipped: readonly string[],
): readonly Target[] => {
  const targets: Target[] = [];
  for (const entry of declarations) {
    if (isTransition(entry) || skipped.includes(stateKeyOf(entry))) {
      continue;
    }
    const base = baseOf(entry.property);
    const known = targets.find(
      (target) =>
        target.entries[0]?.state === entry.state &&
        (target.base === base ||
          (target.source === entry.source &&
            LABELS[target.base] === undefined &&
            LABELS[base] === undefined)),
    );
    if (known === undefined) {
      const key = stateKeyOf({ ...entry, property: base });
      targets.push({ key, base, source: entry.source, entries: [entry], gaps: [] });
    } else {
      known.entries.push(entry);
    }
  }
  const gaps = textIntents.filter((intent): intent is GapIntent => intent.kind === 'gap');
  const [gap] = gaps;
  return gap === undefined
    ? targets
    : [...targets, { key: 'gap', base: 'gap', source: gap.source, entries: [], gaps }];
};

const labelOf = ({ base, source, entries }: Target): string => {
  const state = entries[0]?.state;
  const label = LABELS[base];
  return label === undefined || state === undefined
    ? (label ?? source)
    : `${STATE_PHRASES[state]} ${label}`;
};

/** 다시 읽은 결과를 비교할 값. 원문과 `부드럽게` 의 대상은 문장이 바뀌면 달라질 수 있어 뺀다. */
const factsOf = (spoken: SpokenRequest): Map<string, string> =>
  new Map([
    ...spoken.declarations.map(
      (entry) => [`declare ${stateKeyOf(entry)}`, isTransition(entry) ? '' : entry.value] as const,
    ),
    ...spoken.textIntents.map(
      (intent) =>
        [`intent ${layoutIntentKey(intent)}`, JSON.stringify({ ...intent, source: '' })] as const,
    ),
    ...spoken.structured.map((request) => [`request ${request.text}`, ''] as const),
    ...spoken.failures.map(({ input }) => [`failure ${input}`, ''] as const),
    ...unansweredOf(spoken).map(({ choice }) => [`choice ${styleChoiceKey(choice)}`, ''] as const),
  ]);

const isSameFacts = (left: Map<string, string>, right: Map<string, string>): boolean =>
  left.size === right.size && [...left].every(([key, value]) => right.get(key) === value);

/** 아직 값이 정해지지 않은 고르기. */
const unansweredOf = ({ choices, declarations }: SpokenRequest): readonly OpenStyleChoice[] =>
  choices.filter(({ choice }) => {
    // 한 말에서 두 속성을 고를 수 있다(`배경이랑 글자 둘 다 메인 색`).
    const property = choice.kind === 'options' ? choice.property : undefined;
    return !declarations.some(
      (entry) =>
        entry.source === choice.source && (property === undefined || entry.property === property),
    );
  });

const isStateSaid = ({ state }: { readonly state?: unknown }): boolean => state !== undefined;

/** 한 단계를 문장 조각으로 쓴다. 표시 없는 말은 상태·조건 뒤에 오면 뜻이 달라져 앞에 둔다. */
const writeStep = (
  spoken: SpokenRequest,
  cssVariables: Variables,
): readonly [head: string[], tail: string[]] => {
  const { state, keys = [], sources = [] } = spoken.overridden ?? {};
  const plain = spoken.declarations
    .filter((entry) => !isTransition(entry))
    .map((entry) =>
      state !== undefined && keys.includes(stateKeyOf(entry)) ? { ...entry, state } : entry,
    );
  const asked = unansweredOf(spoken).map(({ choice }) => choice);
  const texts = (scoped: boolean): string[] =>
    spoken.failures
      .filter(({ input, isScoped = false }) => isScoped === scoped && !sources.includes(input))
      .map(({ input }) => input);
  const requests = spoken.structured
    .map(({ text }) => text)
    .filter((text) => !asked.some(({ source }) => source === text));
  return [
    [
      ...sources,
      requestTextOf(
        {
          declarations: plain.filter((entry) => !isStateSaid(entry)),
          keptSources: [
            ...spoken.textIntents,
            ...asked.filter((choice) => !isStateSaid(choice)),
          ].map(({ source }) => source),
        },
        cssVariables,
      ),
      ...texts(false),
    ],
    [
      requestTextOf({ declarations: plain.filter(isStateSaid) }, cssVariables),
      ...asked.filter(isStateSaid).map(({ source }) => source),
      ...requests,
      ...texts(true),
      ...spoken.declarations.filter(isTransition).map(({ source }) => source),
    ],
  ];
};

const joined = (parts: readonly string[]): string => [...new Set(parts.filter(Boolean))].join(', ');

export const planFollowUp = ({
  request,
  targetKey,
  history,
  read,
  savedOf,
  isShown,
  cssVariables,
}: {
  readonly request: Extract<FollowUpRequest, { readonly kind: 'adjust' | 'repeat' }>;
  /** 버튼으로 고른 대상. */
  readonly targetKey?: string | undefined;
  readonly history: readonly HistoryStep[];
  readonly read: (text: string, picks: StylePicks) => SpokenRequest;
  readonly savedOf: (entry: Pick<ParsedStyleDeclaration, 'property' | 'state'>) => SavedStyle;
  /** 마지막 단계가 지금 미리보기인지. */
  readonly isShown: boolean;
  readonly cssVariables?: Variables;
}): FollowUpPlan => {
  const notice = (text: string): FollowUpPlan => ({ kind: 'notice', notice: text });
  const step = history.at(-1);
  if (step === undefined) {
    return notice(FOLLOW_UP_NOTICES.empty);
  }
  const { lastAdjust, picks, skipped = [], replacedIntents = [] } = step;
  if (request.kind === 'repeat' && lastAdjust === undefined) {
    return notice(REPEAT_NOTICE);
  }
  const spoken = read(step.text, picks);
  const property = request.kind === 'adjust' ? request.property : undefined;
  const key = targetKey ?? (request.kind === 'repeat' ? lastAdjust?.key : undefined);
  const targets = targetsOf(spoken, skipped).filter((target) =>
    key !== undefined
      ? target.key === key
      : property === undefined || target.base === baseOf(property),
  );
  const [target] = targets;
  if (target === undefined) {
    return notice(VALUE_NOTICE);
  }
  // 화면 크기별 값도 함께 말했으면 하나뿐이어도 어느 쪽인지 묻는다.
  if (
    targets.length > 1 ||
    (key === undefined && property === undefined && spoken.structured.length > 0)
  ) {
    return {
      kind: 'ask',
      options: targets.map((entry) => ({
        label: labelOf(entry),
        effect: { type: 'adjust', key: entry.key },
      })),
    };
  }

  const { entries } = target;
  const isReplacedIntent = (intent: LayoutIntent): boolean =>
    replacedIntents.includes(layoutIntentKey(intent));
  const replaced = new Map(
    spoken.declarations.map((entry) => [
      entry,
      isTransition(entry)
        ? 'none'
        : replacedPartOf(
            entry.property,
            step.saved?.get(entry.state) ?? {},
            savedOf(entry).saved ?? {},
          ),
    ]),
  );
  if (
    target.gaps.some(isReplacedIntent) ||
    entries.some((entry) => replaced.get(entry) !== 'none') ||
    // 한쪽만 바꿨는데 문장을 확정하지 않았으면 빼도 다시 써도 한쪽을 잃는다.
    (step.confirmed !== true && [...replaced.values()].includes('part')) ||
    // 밀린 말만 남으면 그 값이 되살아난다.
    [...replaced].some(
      ([entry, part]) => part !== 'none' && spoken.overridden?.keys.includes(stateKeyOf(entry)),
    )
  ) {
    return notice(CONTROL_NOTICE);
  }

  const amount = request.kind === 'adjust' ? request.amount : (lastAdjust?.amount ?? 'step');
  const direct = request.kind === 'adjust' ? request.direction : 'same';
  // 수치를 말한 `5px만 더` 는 직전에 줄였어도 더한다.
  const said = request.kind === 'adjust' && direct === 'same' && amount !== 'step' ? 'up' : direct;
  const previous = history.at(-2);
  const before = previous === undefined ? undefined : read(previous.text, previous.picks);
  const directionFor = (entry: ParsedStyleDeclaration): AdjustDirection =>
    said !== 'same'
      ? said
      : lastAdjust?.key === target.key
        ? lastAdjust.direction
        : directionOf(
            entry.property,
            before?.declarations.find((other) => stateKeyOf(other) === stateKeyOf(entry))?.value ??
              savedOf(entry).initial,
            entry.value,
          );

  const reasons: AdjustFailureReason[] = [];
  const changed = new Map<ParsedStyleDeclaration | LayoutIntent, string>();
  let direction: AdjustDirection = said === 'same' ? 'up' : said;
  const adjust = (
    item: ParsedStyleDeclaration | GapIntent,
    entry: ParsedStyleDeclaration,
  ): void => {
    const way = directionFor(entry);
    const result = adjustValue(entry.property, entry.value, way, amount);
    if (result.ok) {
      direction = way;
      changed.set(item, result.value);
    } else {
      reasons.push(result.reason);
    }
  };
  for (const entry of entries) {
    adjust(entry, entry);
  }
  for (const gap of target.gaps) {
    adjust(gap, { property: 'gap', value: gap.value, source: gap.source });
  }
  if (changed.size === 0) {
    const reason = reasons.find((it) => it !== 'not-adjustable') ?? 'not-adjustable';
    return notice(
      reason === 'not-adjustable' && target.entries.every((entry) => /color$/u.test(entry.property))
        ? COLOR_NOTICE
        : FAILURE_NOTICES[reason],
    );
  }

  // 컨트롤로 바꾼 값을 옛 문장이 다시 덮지 않도록 새 문장에서 뺀다.
  const kept = spoken.declarations.filter((entry) => replaced.get(entry) === 'none');
  const dropped = spoken.declarations.filter((entry) => !kept.includes(entry));
  // 미리보는 중인 문장의 배치는 남겨도 컨트롤이 이긴다.
  const keepsIntents = isShown && step.confirmed !== true;
  const next: SpokenRequest = {
    ...spoken,
    choices: spoken.choices.filter(
      ({ choice }) => !dropped.some(({ source }) => source === choice.source),
    ),
    declarations: kept.map((entry) => ({
      ...entry,
      value: changed.get(entry) ?? entry.value,
    })),
    textIntents: spoken.textIntents
      .filter((intent) => keepsIntents || !isReplacedIntent(intent))
      .map((intent) => {
        const value = changed.get(intent);
        if (intent.kind !== 'gap' || value === undefined) {
          return intent;
        }
        const axis = { both: '', horizontal: '가로 ', vertical: '세로 ' }[intent.axis];
        return { ...intent, value, source: `${axis}간격 ${value}` };
      }),
  };
  const [head, tail] = writeStep(next, cssVariables);
  const rest = request.rest === '' ? undefined : read(request.rest, picks);
  const expected = new Map([...factsOf(next), ...(rest === undefined ? [] : factsOf(rest))]);
  const text = [
    joined([...head, request.rest, ...tail]),
    joined([...head, ...tail, request.rest]),
  ].find((candidate) => isSameFacts(expected, factsOf(read(candidate, picks))));
  if (text === undefined) {
    return notice(VALUE_NOTICE);
  }
  return text.length > STYLE_REQUEST_MAX_LENGTH
    ? notice(LENGTH_NOTICE)
    : { kind: 'rewrite', text, lastAdjust: { key: target.key, direction, amount } };
};
