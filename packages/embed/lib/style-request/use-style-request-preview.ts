import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH,
  STYLE_REQUEST_MAX_LENGTH,
} from '@csspicker/shared';
import type {
  DocumentTarget,
  LlmProviderId,
  PseudoState,
  StylePreviewPatch,
} from '@csspicker/shared';
import { covers } from '../diff/baseline';
import type { DaemonAdapter, GenerateStylePreviewOutcome } from '../edit-store/daemon-adapter';
import { isRecord } from '../is-record';
import {
  layoutIntentKey,
  mergeLayoutIntents,
  type LayoutAnswers,
  type LayoutIntent,
} from '../layout/layout-intent';
import { confirmedDeclarationsOf } from '../edit-store/confirmed-patch';
import { confirmedLayoutOf } from '../layout/resolve-self-layout';
import { LAYOUT_BLOCKED_HINT, type LayoutFailure } from '../layout/resolve-layout';
import { defaultTimers, type TimerApi } from '../messages/runtime';
import { parseInlineStylePreviewResult, parseStylePreviewContextResult } from '../messages/schemas';
import {
  FEATURE_MESSAGE_TYPES,
  type InlineStyleLayoutResult,
  type LayoutLayer,
  type PreviewTargets,
  type SavedLayout,
  type SavedLayoutStep,
  type StylePreviewContextResultPayload,
} from '../messages/types';
import type { TokenColor } from '../preview/token-color';
import { coversViewport } from './condition-phrases';
import { readFollowUp, type FollowUpRequest } from './follow-up';
import {
  sanitizeLlmDeclarations,
  withoutLocallyCovered,
  type StyleDeclarationLike,
} from './llm-declarations';
import {
  hasStateModifier,
  parseStyleRequest,
  type ParsedStyleDeclaration,
  type StyleRequestFailure,
  type StyleRequestLlmFailureReason,
  type StyleRequestLlmState,
  type StyleRequestParseResult,
  type StyleRequestPreviewState,
  type StyleRequestPreviewStatus,
  type Variables,
} from './parse-style-request';
import {
  FOLLOW_UP_NOTICES,
  planFollowUp,
  rebaseSaved,
  type HistoryStep,
  type LastAdjust,
  type SavedStyle,
  type StylePicks,
} from './plan-follow-up';
import {
  DISMISS_OPTION,
  intentOfPick,
  requestOfPick,
  resolveChoice,
  styleChoiceKey,
  type ChoiceOption,
  type OpenStyleChoice,
  type StyleChoicePick,
  type ParsedStructuredRequest,
  type StyleRequestChoice,
} from './style-choice';
import {
  buildStructuredRequests,
  scopeNotesOf,
  stateKeyOf,
  withTransition,
  type ConfirmedStructured,
} from './structured-requests';
import { missingTokenHintOf, tokenNameOf } from './token-names';

// INT-20261218-123839 — EditPanel 자연어 스타일 요청 인라인 미리보기 상태·메시지 컨트롤러(FR-03~FR-07).
// 확장 SidePanel·스크립트 embed 모두 같은 embed 내부 메시지 경로를 사용한다.
// INT-20261224-123630 FR-11~FR-19 — 입력이 멈추면 로컬 결과를 자동 적용한다. 해석하지 못한 표현이 남으면
// 안내만 하고, 사용자가 AI 버튼을 누를 때만 데몬 경유 LLM 결과를 더한다(INT-20261225-011030). 입력·취소·확정·전환 즉시 순번을 올려 이전 요청의 늦은 응답을 버린다.

export const STYLE_REQUEST_DEBOUNCE_MS = 700;

export type StyleRequestPreviewMessage = {
  readonly type: string;
  readonly tabId: number;
  readonly frameId: number;
  readonly payload: unknown;
};

export type StyleRequestPreviewSendMessage = (message: StyleRequestPreviewMessage) => unknown;

export type StyleRequestPreviewSubscribe = (listener: (message: unknown) => void) => () => void;

export type ConfirmedParent = {
  readonly declarations: readonly StyleDeclarationLike[];
  /** 부모의 직계 자식 수. */
  readonly affectedCount: number;
};

export type UseStyleRequestPreviewOptions = {
  readonly changeId: string | null;
  readonly targets?: PreviewTargets;
  readonly documentTarget?: DocumentTarget;
  readonly tabId: number;
  readonly frameId: number;
  readonly sendMessage: StyleRequestPreviewSendMessage;
  readonly subscribe: StyleRequestPreviewSubscribe;
  readonly onConfirmDeclarations: (
    changeId: string,
    declarations: readonly ParsedStyleDeclaration[],
    /** 바꿀 부모 값이 있을 때만 넘긴다. */
    parent?: ConfirmedParent,
    /** 저장할 화면 크기·위치 요청이 있을 때만 넘긴다. */
    structured?: ConfirmedStructured,
  ) => void;
  /** 이 항목에 이미 저장한 배치. 새 밀기가 같은 방향의 이전 밀기를 대신한다. */
  readonly saved?: SavedLayout;
  /** 같은 요소와 부모에 저장한 모든 배치. 조건이 붙은 배치를 계산할 때만 쓴다. */
  readonly savedSteps?: readonly SavedLayoutStep[];
  /** 고르기나 이어받기가 입력란의 문장을 바꾼다. */
  readonly onReplaceRequestText?: (changeId: string, text: string, isFollowUp?: true) => void;
  /** 이어받을 값을 컨트롤로 바꿨는지 비교할 값. */
  readonly savedStyleOf?: (
    changeId: string,
    entry: Pick<ParsedStyleDeclaration, 'property' | 'state'>,
  ) => SavedStyle;
  /** 편집 중인 항목의 상태. 기본 상태가 아니면 배치를 바꿀 수 없다. */
  readonly itemState?: PseudoState;
  /** 이 항목에 저장해 둔 전환. */
  readonly savedTransition?: string;
  /** 확정한 편집의 미리보기가 바뀔 때마다 달라지는 값. 배치는 화면을 읽어 정하므로 다시 계산한다. */
  readonly pageRevision?: string;
  /** INT-20261225-011039 — 선택한 요소에서 모은 CSS 변수. 색 이름을 여기서 찾는다. */
  readonly cssVariables?: Variables;
  /** 미지정이면 로컬 파서 결과만 미리보기한다. */
  readonly daemon?: Pick<DaemonAdapter, 'getStylePreviewConfig' | 'generateStylePreview'>;
  readonly timers?: TimerApi;
};

export type StyleRequestPreviewController = {
  readonly state: StyleRequestPreviewState | null;
  /** 입력란이 넣는 문장 바꾸기. 실행 취소 기록을 지킨다. */
  readonly replaceTextRef: RefObject<((text: string) => void) | null>;
  /** 디바운스 없이 로컬 해석을 즉시 실행한다(Enter·버튼). */
  apply(value: string): void;
  /** 입력이 멈춘 뒤 실행하도록 예약한다. */
  schedule(value: string): void;
  /** 로컬 해석 뒤 남은 표현을 AI 로 1회 요청한다. 사용자가 버튼을 눌렀을 때만 부른다. */
  requestAi(value: string): void;
  /** 배치 컨트롤 조작 1회. 입력해 둔 문장과 함께 바로 적용한다. */
  applyLayout(...intents: readonly LayoutIntent[]): void;
  /** 물어본 것에 답하고 다시 적용한다. */
  choose(answer: LayoutAnswers): void;
  /** 정도·방향처럼 고르게 한 값 하나에 답하고 다시 적용한다. */
  pick(choice: StyleRequestChoice, answer: StyleChoicePick): void;
  /** 지금까지 고른 답. 배치 컨트롤 상태를 읽을 때 함께 쓴다. */
  getAnswers(): LayoutAnswers;
  /** 컨트롤로 정한 배치만 지운다. */
  resetLayout(): void;
  cancel(): void;
  confirm(): void;
  /** 미리보기와 이어받을 이력을 함께 지운다. */
  clearActive(): void;
};

/** 적용에 성공하면 이력에 남길 단계. */
type PendingStep = HistoryStep & {
  readonly isAuto: boolean;
  /** 컨트롤의 값만 적용했고 문장에서는 읽은 것이 없다. */
  readonly isUnread: boolean;
};

/** 단계를 만든 방법. */
type StepOrigin = {
  readonly isAuto?: boolean;
  readonly lastAdjust?: LastAdjust;
  /** 방금 고른 답이 정한 값. */
  readonly picked?: readonly ParsedStyleDeclaration[];
};

const MAX_HISTORY = 10;

type ActivePreview = {
  /** 이 미리보기를 만든 문장. 앞뒤 공백은 뺀다. */
  readonly text: string;
  readonly step?: PendingStep;
  readonly changeId: string;
  readonly requestSeq: number;
  readonly declarations: readonly ParsedStyleDeclaration[];
  readonly failures: readonly StyleRequestFailure[];
  readonly intents: readonly LayoutIntent[];
  readonly choices: readonly OpenStyleChoice[];
  readonly structured: readonly ParsedStructuredRequest[];
  /** 조건이 붙은 배치를 지금 화면에서 계산한 값. */
  readonly conditional?: readonly InlineStyleLayoutResult[];
  /** 지금 쓰는 전환과 합쳐 실제로 보인 값. */
  readonly transition?: string;
  /** 적용 결과를 받은 뒤에만 있다. */
  readonly layout?: InlineStyleLayoutResult;
  readonly parentChildCount?: number;
  /** LLM 패치까지 적용한 미리보기에만 있다. */
  readonly llm?: {
    readonly provider: LlmProviderId | null;
    /** 말한 값과 겹치는 것도 남긴 AI 값. */
    readonly received: readonly StylePreviewPatch[];
    readonly self: readonly ParsedStyleDeclaration[];
    readonly parent: readonly StyleDeclarationLike[];
    readonly patches: readonly StylePreviewPatch[];
    readonly droppedCount: number;
  };
};

type PendingContext = {
  readonly changeId: string;
  readonly requestSeq: number;
  readonly resolve: (result: StylePreviewContextResultPayload | null) => void;
};

type LlmRun = {
  readonly value: string;
  readonly parsed: StyleRequestParseResult;
  readonly intents: readonly LayoutIntent[];
  readonly choices: readonly OpenStyleChoice[];
  readonly structured: readonly ParsedStructuredRequest[];
  readonly changeId: string;
  readonly requestSeq: number;
};

/** FR-12 — 안전 거부·잘못된 값과 의사 상태 표현은 LLM 에 보내지 않는다. */
const isLlmCandidate = (failure: StyleRequestFailure): boolean =>
  failure.deferredToAgent && failure.isScoped !== true && !hasStateModifier(failure.input);

/** 화면 상태에 달린 이유라 문장 해석 실패로 기록하지 않는다. */
const layoutFailureOf = ({ source, hint, reason }: LayoutFailure): StyleRequestFailure => ({
  input: source,
  reason: reason ?? 'relative-or-ambiguous',
  deferredToAgent: false,
  ...(hint === undefined ? {} : { hint }),
});

const FIT = 'object-fit';
const NOT_IMAGE_HINT = '사진이나 영상에만 쓸 수 있어요. 사진을 직접 골라 주세요';
const TRANSITION_HINT =
  '지금 쓰는 전환 값을 읽지 못해 부드럽게 바꾸기는 저장하지 않았어요. 직접 CSS 입력에 적어 주세요';
const NOT_OVERFLOWING_NOTE = '지금은 내용이 넘치지 않아 차이가 안 보일 수 있습니다';
const NO_DECORATION_NOTE = '글자 장식을 모두 없앱니다';

const NOT_DEFAULT_HINT =
  "이 항목은 기본 상태가 아니에요. 요소를 다시 선택하면 '기본' 상태 항목이 새로 생겨요. 거기에 적어 주세요";
const SAME_STATE_HINT =
  '이 항목은 기본 상태가 아니라서 이 값도 같은 상태로 봐요. 같은 속성은 하나만 쓸 수 있어 이 값은 넣지 않았어요. 기본 상태에 쓰려면 요소를 다시 선택해 적어 주세요';
const EMPTY_STATE: StyleRequestPreviewState = {
  active: false,
  status: 'idle',
  appliedCount: 0,
  failures: [],
};
const EMPTY_LAYOUT: InlineStyleLayoutResult = {
  target: null,
  declarations: [],
  parentDeclarations: [],
  affectedCount: 0,
  notes: [],
  failures: [],
  choices: [],
};

/** 고르지 않고 버튼만 닫은 고르기. */
const isDismissed = ({ pick }: OpenStyleChoice): boolean => pick.option === DISMISS_OPTION;

const isFollowUpChoice = ({ choice }: OpenStyleChoice): boolean =>
  choice.kind === 'options' && choice.options[0]?.effect.type === 'adjust';

/** 앞 미리보기를 그대로 두고 이어받기 안내를 바꾼다. 해석하지 못한 앞 문장의 안내는 남기지 않는다. */
const withFollowUp = (
  state: StyleRequestPreviewState | null,
  followUp: string | undefined,
  asked: readonly OpenStyleChoice[] = [],
): StyleRequestPreviewState => {
  const {
    followUp: _previous,
    choices = [],
    ...rest
  } = state !== null && (state.active || state.llm?.phase === 'generating') ? state : EMPTY_STATE;
  const open = [...choices.filter((entry) => !isFollowUpChoice(entry)), ...asked];
  return {
    ...rest,
    ...(open.length === 0 ? {} : { choices: open }),
    ...(followUp === undefined ? {} : { followUp }),
  };
};

/** 컨트롤이 대신하는, 문장에서 말한 배치. 양쪽을 말한 값은 한쪽만 바꿔도 대신한 것이다. */
const overriddenBy = (
  controls: readonly LayoutIntent[],
  said: readonly LayoutIntent[],
): readonly string[] =>
  said
    .filter((intent) =>
      controls.some(
        (control) =>
          layoutIntentKey(control) === layoutIntentKey(intent) ||
          (control.kind === intent.kind &&
            'axis' in control &&
            'axis' in intent &&
            [control.axis, intent.axis].includes('both')),
      ),
    )
    .map(layoutIntentKey);

const structuredOf = ({ structured, conditional = [] }: ActivePreview) =>
  buildStructuredRequests(structured, conditional);

/** 고르기만 있고 화면에 적용할 것은 없는지. 이때는 견본 색처럼 물어볼 것만 있다. */
const isOnlyAsking = ({
  declarations,
  intents,
  structured,
  llm,
}: Pick<ActivePreview, 'declarations' | 'intents' | 'structured'> & {
  readonly llm?: ActivePreview['llm'];
}): boolean => declarations.length + intents.length + structured.length === 0 && llm === undefined;

/** 이 항목에 저장할 값. 나머지는 다른 상태의 항목에 저장한다. */
const isOwnValue = ({ state }: ParsedStyleDeclaration): boolean => state === undefined;

/** AI 값에서 이 항목에 말한 값을 뺀다. 항목 상태가 바뀌면 말한 값도 달라지므로 받은 값에서 다시 구한다. */
const llmValuesOf = (
  received: readonly StylePreviewPatch[],
  declarations: readonly ParsedStyleDeclaration[],
  source: string,
) => {
  const patches = received.flatMap(({ target, declarations: values }): StylePreviewPatch[] => {
    const kept =
      target === 'self' ? withoutLocallyCovered(values, declarations.filter(isOwnValue)) : values;
    return kept.length === 0 ? [] : [{ target, declarations: [...kept] }];
  });
  const valuesOf = (target: StylePreviewPatch['target']): readonly StyleDeclarationLike[] =>
    patches.findLast((patch) => patch.target === target)?.declarations ?? [];
  return {
    received,
    patches,
    self: valuesOf('self').map((entry) => ({ ...entry, source })),
    parent: valuesOf('parent'),
  };
};

/** 기본 상태가 아닌 항목에는 기본 상태의 값과 화면 크기·위치 요청을 저장할 수 없다. */
const withoutDefaultOnly = (parsed: StyleRequestParseResult): StyleRequestParseResult => {
  const asksRequest = (choice: StyleRequestChoice): boolean =>
    choice.kind === 'options' && choice.options.some(({ effect }) => effect.type === 'request');
  const isRejected = parsed.saysDefault === true;
  const sources = [
    ...(isRejected ? parsed.declarations.map(({ source }) => source) : []),
    ...(parsed.structured ?? []).map(({ text }) => text),
    ...(parsed.choices ?? []).filter(asksRequest).map(({ source }) => source),
  ];
  if (sources.length === 0 && !isRejected) {
    return parsed;
  }
  const { structured: _structured, choices = [], ...rest } = parsed;
  return {
    ...rest,
    declarations: isRejected ? [] : parsed.declarations,
    choices: isRejected ? [] : choices.filter((choice) => !asksRequest(choice)),
    failures: [
      // 평소 값을 말한 문장은 AI 결과도 이 항목에 저장할 수 없다.
      ...parsed.failures.map((failure): StyleRequestFailure =>
        isRejected && isLlmCandidate(failure)
          ? { ...failure, reason: 'state-unclear', isScoped: true, hint: NOT_DEFAULT_HINT }
          : failure,
      ),
      ...[...new Set(sources)].map((input): StyleRequestFailure => ({
        input,
        reason: 'state-unclear',
        deferredToAgent: true,
        isScoped: true,
        hint: NOT_DEFAULT_HINT,
      })),
    ],
  };
};

const withoutChoices = (
  state: StyleRequestPreviewState | null,
): StyleRequestPreviewState | null => {
  if (state?.choices === undefined) {
    return state;
  }
  const { choices: _choices, ...rest } = state;
  return rest;
};

/** 화면에 맞는 색이 없던 변수의 실패. */
const tokenFailureOf = (input: string, { name, isMissing }: TokenColor): StyleRequestFailure => ({
  input,
  deferredToAgent: false,
  ...(isMissing === true
    ? { reason: 'token-not-found', hint: missingTokenHintOf(`var(${name})`) }
    : { reason: 'not-color' }),
});

/** 고르면 쓸 변수 선언. */
const varsOf = ({ effect }: ChoiceOption): readonly StyleDeclarationLike[] =>
  effect.type === 'declare'
    ? effect.declarations.filter(({ value }) => tokenNameOf(value) !== null)
    : [];

/** 아직 열려 있는 고르기의 변수 선언. 견본 색을 물어볼 때 쓴다. */
const askedVarsOf = (choices: readonly OpenStyleChoice[]): readonly StyleDeclarationLike[] =>
  choices.flatMap((open) =>
    open.choice.kind === 'options' && !isDismissed(open) ? open.choice.options.flatMap(varsOf) : [],
  );

/** 변수를 화면에서 확인한 값과 색으로 바꾼다. 색이 아닌 화면 크기별 요청은 빼고 알린다. */
const withTokens = (active: ActivePreview, tokens: readonly TokenColor[]): ActivePreview => {
  const tokenOf = (
    entry: ParsedStyleDeclaration | StyleDeclarationLike,
  ): TokenColor | undefined => {
    const name = tokenNameOf(entry.value);
    const own = tokens.filter((token) => token.name === name);
    return (
      own.find(({ property }) => property === stateKeyOf(entry)) ??
      own.find(({ property }) => property === undefined)
    );
  };
  const failures: StyleRequestFailure[] = [];
  const structured = active.structured.flatMap((request): ParsedStructuredRequest[] => {
    const bad = request.declarations.flatMap((entry) => {
      const token = tokenOf(entry);
      return token?.value === null ? [token] : [];
    });
    if (bad[0] !== undefined) {
      failures.push(tokenFailureOf(request.text, bad[0]));
    }
    const declarations = request.declarations.flatMap((entry) => {
      const token = tokenOf(entry);
      return token === undefined
        ? [entry]
        : token.value === null
          ? []
          : [{ ...entry, value: token.value }];
    });
    return bad.length > 0 && declarations.length === 0 && request.intents === undefined
      ? []
      : [{ ...request, declarations }];
  });
  return {
    ...active,
    structured,
    choices: active.choices.map(({ choice, pick }) => ({
      choice:
        choice.kind === 'options'
          ? {
              ...choice,
              options: choice.options.map((option) => {
                const swatch = varsOf(option).map(tokenOf)[0]?.color;
                return swatch === undefined ? option : { ...option, swatch };
              }),
            }
          : choice,
      pick,
    })),
    failures: [...active.failures, ...failures],
    declarations: active.declarations.map((entry) => {
      const { value, color } = tokenOf(entry) ?? {};
      return typeof value !== 'string'
        ? entry
        : { ...entry, value, ...(color === undefined ? {} : { tokenValue: color }) };
    }),
  };
};

/** INT-20261225-011027 FR-5 — 적용하지 않은 테두리·이미지 맞춤을 확정 대상에서 빼고 구절마다 실패 1건으로 알린다. */
const withoutSkipped = (
  active: ActivePreview,
  skippedProperties: readonly string[],
  tokens: readonly TokenColor[],
): ActivePreview => {
  const isSkipped = (entry: ParsedStyleDeclaration): boolean =>
    skippedProperties.includes(stateKeyOf(entry));
  const isFit = ({ choice }: OpenStyleChoice): boolean => choice.kind === FIT;
  const badTokens = new Map(
    active.declarations.filter(isSkipped).flatMap(({ source, value }) => {
      const name = tokenNameOf(value);
      const token = tokens.find((entry) => entry.name === name);
      return token?.value === null ? [[source, token] as const] : [];
    }),
  );
  const skipped = new Map(
    [
      ...active.declarations.filter(isSkipped),
      ...(skippedProperties.includes(FIT)
        ? active.choices.filter(isFit).map(({ choice }) => ({ ...choice, property: FIT }))
        : []),
    ].map(({ source, property }) => [source, property]),
  );
  return {
    ...active,
    choices: skippedProperties.includes(FIT)
      ? active.choices.filter((open) => !isFit(open))
      : active.choices,
    declarations: withTransition(
      active.declarations.filter((declaration) => !isSkipped(declaration)),
    ),
    failures: [
      ...active.failures,
      ...Array.from(skipped, ([input, property]): StyleRequestFailure => {
        const token = badTokens.get(input);
        if (token !== undefined) {
          return tokenFailureOf(input, token);
        }
        return {
          input,
          deferredToAgent: false,
          ...(property === 'transition'
            ? { reason: 'transition-alone', hint: TRANSITION_HINT }
            : property === FIT
              ? { reason: 'unsupported-property', hint: NOT_IMAGE_HINT }
              : { reason: 'no-border' }),
        };
      }),
    ],
  };
};

const withLlm = (
  state: StyleRequestPreviewState | null,
  llm: StyleRequestLlmState | undefined,
): StyleRequestPreviewState | null => {
  if (state === null) {
    return null;
  }
  const { llm: _previous, ...rest } = state;
  return llm === undefined ? rest : { ...rest, llm };
};

/** 생성 중 표시를 지운다. 로컬 결과도 없으면 남길 상태가 없다. */
const withoutGenerating = (
  state: StyleRequestPreviewState | null,
): StyleRequestPreviewState | null =>
  state?.llm?.phase !== 'generating' ? state : state.active ? withLlm(state, undefined) : null;

const failureReasonOf = (
  outcome: Exclude<GenerateStylePreviewOutcome, { readonly kind: 'ok' | 'aborted' }>,
): StyleRequestLlmFailureReason => {
  switch (outcome.kind) {
    case 'failed':
      return outcome.code;
    case 'rate_limited':
      return 'rate-limited';
    case 'invalid':
      return 'invalid-request';
    default:
      return outcome.kind;
  }
};

export const useStyleRequestPreview = (
  options: UseStyleRequestPreviewOptions,
): StyleRequestPreviewController => {
  const [state, setState] = useState<StyleRequestPreviewState | null>(null);
  /** 확정을 눌렀지만 고친 문장을 먼저 보여 주느라 저장하지 않았다. */
  const [isUnsaved, setIsUnsaved] = useState(false);
  const activeRef = useRef<ActivePreview | null>(null);
  const optionsRef = useRef(options);
  const lastChangeIdRef = useRef(options.changeId);
  const requestSeqRef = useRef(0);
  const timerRef = useRef<{ readonly timers: TimerApi; readonly handle: unknown } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const pendingContextRef = useRef<PendingContext | null>(null);
  /** AI 로 생성 중이거나 결과가 적용된 문장. 같은 문장의 재실행을 막는다. */
  const aiValueRef = useRef<string | null>(null);
  /** 마지막으로 받은 문장. 컨트롤을 눌렀을 때 함께 적용한다. */
  const valueRef = useRef('');
  const controlsRef = useRef<readonly LayoutIntent[]>([]);
  /** 문장에 있지만 그 뒤에 누른 컨트롤에 진 의도. 다시 적어도 같은 말이면 컨트롤이 이긴다. */
  const seenIntentsRef = useRef<readonly string[]>([]);
  const answersRef = useRef<LayoutAnswers>({});
  /** 지금 문장에서 고른 답. 나중에 고른 것이 뒤에 온다. */
  const picksRef = useRef<ReadonlyMap<string, StyleChoicePick>>(new Map());

  const historyRef = useRef<readonly HistoryStep[]>([]);
  /** 입력란에 있지만 아직 실행하지 않은 이어받는 말. */
  const followUpRef = useRef<string | null>(null);
  const replaceTextRef = useRef<((text: string) => void) | null>(null);

  useEffect(() => {
    optionsRef.current = options;
  });

  /** 입력란의 문장을 코드로 바꾸는 곳은 여기뿐이다. 적던 이어받는 말도 사라진다. */
  const replaceText = useCallback((text: string, isFollowUp?: true): void => {
    followUpRef.current = null;
    const changeId = lastChangeIdRef.current;
    const { changeId: shownId, onReplaceRequestText } = optionsRef.current;
    if (changeId === null) {
      return;
    }
    onReplaceRequestText?.(changeId, text, ...(isFollowUp ? [isFollowUp] : []));
    // 다른 요소로 바뀐 뒤에는 입력란이 이미 그 요소의 것이다.
    if (changeId === shownId) {
      replaceTextRef.current?.(text);
    }
  }, []);

  /** 적용에 성공한 문장을 이력에 남긴다. 같은 문장이면 고른 답만 고친다. */
  const rememberStep = useCallback(({ step }: ActivePreview, skipped: readonly string[]): void => {
    if (step === undefined || step.text === '' || step.isUnread) {
      return;
    }
    const { isAuto, isUnread: _isUnread, ...next } = step;
    const history = historyRef.current;
    const last = history.at(-1);
    if (last?.text === next.text) {
      const isSamePicks = last.picks === next.picks || last.picks.size + next.picks.size === 0;
      historyRef.current = [
        ...history.slice(0, -1),
        { ...last, ...next, skipped, confirmed: last.confirmed === true && isSamePicks },
      ];
      return;
    }
    const isExtended =
      isAuto && last !== undefined && last.confirmed !== true && next.text.startsWith(last.text);
    historyRef.current = [
      ...(isExtended ? history.slice(0, -1) : history),
      { ...next, skipped },
    ].slice(-MAX_HISTORY);
  }, []);

  /** 선언이 속한 상태마다 지금 저장된 편집값을 읽는다. */
  const savedEditsOf = useCallback(
    (
      changeId: string | null,
      declarations: readonly ParsedStyleDeclaration[],
    ): NonNullable<HistoryStep['saved']> =>
      new Map(
        declarations.map((entry) => [
          entry.state,
          (changeId === null
            ? undefined
            : optionsRef.current.savedStyleOf?.(changeId, entry).saved) ?? {},
        ]),
      ),
    [],
  );

  const dispatchMessage = useCallback((type: string, payload: Record<string, unknown>): void => {
    const { tabId, frameId, sendMessage } = optionsRef.current;
    try {
      void Promise.resolve(
        sendMessage({ type, tabId, frameId, payload: { tabId, ...payload } }),
      ).catch(() => undefined);
    } catch {
      // 확장 컨텍스트 종료 등 — 메시지 전송 실패가 UI 를 막지 않는다.
    }
  }, []);

  const sendClear = useCallback(
    (changeId?: string): void => {
      dispatchMessage(
        FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
        changeId === undefined ? {} : { changeId },
      );
    },
    [dispatchMessage],
  );

  /** 문장을 이 항목의 상태에 맞춰 해석하고 고른 답까지 반영한다. */
  const spokenOf = useCallback(
    (
      value: string,
      picks: StylePicks = picksRef.current,
      itemState: PseudoState = optionsRef.current.itemState ?? 'default',
    ) => {
      const parsed = parseStyleRequest(value, { cssVariables: optionsRef.current.cssVariables });
      const spoken = itemState === 'default' ? parsed : withoutDefaultOnly(parsed);
      const choices = (spoken.choices ?? []).map((choice) => ({
        choice,
        pick: picks.get(styleChoiceKey(choice)) ?? {},
      }));
      const turns = [...picks.keys()];
      const placed = [
        ...spoken.declarations.map((entry, at) => ({ entry, at, turn: -1 })),
        ...choices.flatMap(({ choice, pick }) =>
          resolveChoice(choice, pick).map((entry) => ({
            entry,
            at: (choice.at ?? 0) - 0.5,
            turn: turns.indexOf(styleChoiceKey(choice)),
          })),
        ),
      ].map(({ entry, ...place }) => {
        // 고른 상태를 가리키는 말은 표시 없는 말과 같다.
        const isMarked = entry.state !== undefined && entry.state === itemState;
        const { state: _state, ...own } = entry;
        return { ...place, isMarked, entry: isMarked ? own : entry };
      });
      // 순서는 문장을 따르고(FR-3), 같은 속성만 마지막에 고른 값 하나를 가장 뒤 자리에 남긴다.
      const byProperty = new Map<string, (typeof placed)[number]>();
      for (const next of placed.sort((a, b) => a.at - b.at)) {
        const key = stateKeyOf(next.entry);
        const previous = byProperty.get(key);
        byProperty.delete(key);
        byProperty.set(key, previous !== undefined && previous.turn > next.turn ? previous : next);
      }
      const dropped = placed.filter(({ entry, isMarked }) => {
        const kept = byProperty.get(stateKeyOf(entry));
        return kept !== undefined && kept.isMarked !== isMarked && kept.entry.value !== entry.value;
      });
      const sources = [...new Set(dropped.map(({ entry }) => entry.source))];
      const declarations = withTransition(Array.from(byProperty.values(), ({ entry }) => entry));
      const failures = [
        ...spoken.failures,
        ...sources.map((input): StyleRequestFailure => ({
          input,
          reason: 'state-unclear',
          deferredToAgent: false,
          isScoped: true,
          hint: SAME_STATE_HINT,
        })),
      ];
      return {
        spoken: { ...spoken, declarations, failures },
        declarations,
        failures,
        ...(itemState === 'default' || sources.length === 0
          ? {}
          : {
              overridden: {
                state: itemState,
                keys: dropped.map(({ entry }) => stateKeyOf(entry)),
                sources,
              },
            }),
        choices,
        structured: [
          ...(spoken.structured ?? []),
          ...choices.flatMap(({ choice, pick }) => requestOfPick(choice, pick)),
        ],
        textIntents: [
          ...(spoken.layoutIntents ?? []),
          ...choices.flatMap(({ choice, pick }) => intentOfPick(choice, pick)),
        ],
      };
    },
    [],
  );

  /** AI 결과를 보여 주는 문장. 로컬로 읽은 것이 없으면 이력에 없다. */
  const shownAiText = useCallback(
    (): string | null => (activeRef.current?.llm === undefined ? null : aiValueRef.current),
    [],
  );

  /** 마지막 단계가 지금 미리보기인지. 컨트롤만 쓰는 중이면 아니다. */
  const isLastShown = (): boolean => historyRef.current.at(-1)?.text === valueRef.current.trim();

  /** 컨트롤을 쓰거나 `처음 값으로` 를 누르거나 배치를 고르면 마지막 단계의 배치 출처를 바꾼다. */
  const updateReplaced = (
    replacedOf: (said: readonly LayoutIntent[], replaced: readonly string[]) => readonly string[],
  ): void => {
    const history = historyRef.current;
    const last = history.at(-1);
    if (last !== undefined) {
      const { textIntents } = spokenOf(last.text, last.picks);
      const replacedIntents = replacedOf(textIntents, last.replacedIntents ?? []);
      historyRef.current = [...history.slice(0, -1), { ...last, replacedIntents }];
    }
  };

  const cancelTimer = useCallback((): void => {
    if (timerRef.current !== null) {
      timerRef.current.timers.clearTimeout(timerRef.current.handle);
      timerRef.current = null;
    }
  }, []);

  /** 예약·진행 중 요청을 중단하고 순번을 올린다. 적용된 미리보기는 건드리지 않는다. */
  const invalidate = useCallback((): void => {
    requestSeqRef.current += 1;
    aiValueRef.current = null;
    cancelTimer();
    abortRef.current?.abort();
    abortRef.current = null;
    pendingContextRef.current?.resolve(null);
    pendingContextRef.current = null;
    setState(withoutGenerating);
  }, [cancelTimer]);

  /** 문장이 바뀌면 고른 답은 더 쓰지 않는다. */
  const rememberValue = useCallback((value: string): void => {
    if (value !== valueRef.current) {
      picksRef.current = new Map();
    }
    valueRef.current = value;
  }, []);

  const forgetInput = useCallback((): void => {
    rememberValue('');
    controlsRef.current = [];
    seenIntentsRef.current = [];
  }, [rememberValue]);

  const releaseActive = useCallback((): void => {
    const active = activeRef.current;
    activeRef.current = null;
    if (active !== null) {
      sendClear(active.changeId);
    }
  }, [sendClear]);

  /** 미리보기와 컨텍스트 수집이 같은 대상을 보도록 대상 필드를 한 곳에서 만든다. */
  const dispatchForTarget = useCallback(
    (type: string, payload: Record<string, unknown>): void => {
      const { targets, documentTarget } = optionsRef.current;
      dispatchMessage(type, {
        ...payload,
        targets,
        ...(documentTarget === undefined ? {} : { documentTarget }),
      });
    },
    [dispatchMessage],
  );

  const sendSet = useCallback(
    (active: ActivePreview): void => {
      // 같은 페이지 런타임은 dispatch 안에서 RESULT 를 동기로 회신하므로 ref 를 먼저 갱신한다.
      activeRef.current = active;
      const asked = active.structured.flatMap(({ intents, viewport = {} }) =>
        intents === undefined ? [] : [{ intents, viewport }],
      );
      const { savedSteps = [] } = optionsRef.current;
      const layersOf = (accepts: (step: SavedLayoutStep) => boolean): LayoutLayer[] =>
        savedSteps.filter(accepts).map(({ self, parent }) => ({ self, parent }));
      const conditional = asked.map(({ intents, viewport }, at) => ({
        intents,
        under: asked
          .slice(0, at)
          .flatMap((earlier, index) => (coversViewport(earlier.viewport, viewport) ? [index] : [])),
        saved: layersOf((step) => step.viewport === undefined),
        savedUnder: layersOf(
          (step) => step.viewport !== undefined && coversViewport(step.viewport, viewport),
        ),
      }));
      const stateDeclarations = (['hover', 'focus', 'active'] as const)
        .map((state) => ({
          state,
          declarations: active.declarations
            .filter((entry) => entry.state === state)
            .map(({ property, value }) => ({ property, value })),
        }))
        .filter(({ declarations }) => declarations.length > 0);
      const tokenNames = [
        active.declarations,
        ...active.structured.map(({ declarations }) => declarations),
        askedVarsOf(active.choices),
      ].flatMap((entries) => entries.flatMap(({ value }) => tokenNameOf(value) ?? []));
      dispatchForTarget(FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET, {
        ...(tokenNames.length === 0 ? {} : { tokenNames: [...new Set(tokenNames)] }),
        changeId: active.changeId,
        requestSeq: active.requestSeq,
        declarations: active.declarations
          .filter(isOwnValue)
          .map(({ property, value }) => ({ property, value })),
        ...(stateDeclarations.length === 0 ? {} : { stateDeclarations }),
        ...(optionsRef.current.savedTransition === undefined
          ? {}
          : { savedTransition: optionsRef.current.savedTransition }),
        ...(active.intents.length === 0 ? {} : { intents: active.intents }),
        ...(optionsRef.current.saved === undefined || active.intents.length === 0
          ? {}
          : { saved: optionsRef.current.saved }),
        ...(active.structured.length === 0 ? {} : { conditional }),
        ...(active.intents.length + conditional.length === 0
          ? {}
          : { answers: answersRef.current }),
        ...(active.choices.some(({ choice }) => choice.kind === FIT) ? { asksFit: true } : {}),
        ...(active.llm === undefined ? {} : { llmPatches: active.llm.patches }),
      });
    },
    [dispatchForTarget],
  );

  const requestContext = useCallback(
    (changeId: string, requestSeq: number): Promise<StylePreviewContextResultPayload | null> =>
      new Promise((resolve) => {
        pendingContextRef.current = { changeId, requestSeq, resolve };
        dispatchForTarget(FEATURE_MESSAGE_TYPES.STYLE_PREVIEW_CONTEXT_REQUEST, {
          changeId,
          requestSeq,
        });
      }),
    [dispatchForTarget],
  );

  const runLlm = useCallback(
    async (
      { value, parsed, intents, choices, structured, changeId, requestSeq }: LlmRun,
      controller: AbortController,
      generate: boolean,
    ): Promise<void> => {
      const { daemon } = optionsRef.current;
      if (daemon === undefined) {
        return;
      }
      const { signal } = controller;
      const isStale = (): boolean =>
        signal.aborted ||
        requestSeqRef.current !== requestSeq ||
        optionsRef.current.changeId !== changeId;
      const setLlm = (llm: StyleRequestLlmState | undefined): void =>
        setState((previous) => withLlm(previous, llm));

      // 키 등록·회사 전환이 바로 반영되고 표시한 회사와 실제 호출 회사가 같도록 매번 조회한다.
      const lookup = await daemon.getStylePreviewConfig(signal);
      if (isStale()) {
        return;
      }
      if (lookup.kind !== 'ok') {
        // 안내용 조회 실패는 알리지 않는다. 버튼을 눌렀을 때만 원인과 버튼을 남긴다(INT-20261225-011030 FR-7).
        setLlm(
          generate && lookup.kind !== 'aborted'
            ? { phase: 'failed', reason: lookup.kind }
            : undefined,
        );
        return;
      }
      const { config } = lookup;
      if (!config.configured) {
        setLlm({ phase: 'not-configured' });
        return;
      }
      const provider = config.provider;
      if (!generate) {
        setLlm({ phase: 'available', provider });
        return;
      }

      const collected = await requestContext(changeId, requestSeq);
      if (collected === null || isStale()) {
        return;
      }
      if (!collected.ok) {
        releaseActive();
        setState({
          active: false,
          status: collected.reason === 'unsupported-target' ? 'failed' : collected.reason,
          appliedCount: 0,
          failures: parsed.failures,
        });
        return;
      }

      setLlm({ phase: 'generating', provider });
      const shown = activeRef.current?.declarations ?? [];
      /** AI 는 이 화면의 변수를 모르므로 색으로 바꿔 보낸다. 색을 모르면 뺀다. */
      const appliedOf = (entry: ParsedStyleDeclaration): readonly StyleDeclarationLike[] => {
        if (!entry.value.includes('var(')) {
          return [entry];
        }
        const color = shown.find((one) => stateKeyOf(one) === stateKeyOf(entry))?.tokenValue;
        return color === undefined
          ? []
          : sanitizeLlmDeclarations([{ property: entry.property, value: color }]).declarations;
      };
      const outcome = await daemon.generateStylePreview(
        {
          // 상태·조건이 붙은 말은 보내지 않는다.
          request: parsed.aiText ?? value.trim(),
          appliedDeclarations: [
            ...parsed.declarations.filter(isOwnValue).flatMap(appliedOf),
            // 저장해 둔 배치값에도 변수가 있을 수 있다.
            ...(activeRef.current?.layout?.declarations ?? []).filter(
              ({ value: text }) => !text.includes('var('),
            ),
          ]
            .slice(0, MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH)
            .map((declaration) => ({ property: declaration.property, value: declaration.value })),
          context: collected.context,
        },
        signal,
      );
      if (isStale()) {
        return;
      }
      if (outcome.kind === 'aborted') {
        setState(withoutGenerating);
        return;
      }
      if (outcome.kind !== 'ok') {
        const reason = failureReasonOf(outcome);
        if (reason === 'llm-not-configured') {
          setLlm({ phase: 'not-configured' });
          return;
        }
        setLlm({ phase: 'failed', reason, provider });
        return;
      }

      let droppedCount = outcome.response.droppedCount;
      const received: StylePreviewPatch[] = [];
      for (const patch of outcome.response.patches) {
        const sanitized = sanitizeLlmDeclarations(patch.declarations);
        droppedCount += sanitized.droppedCount;
        received.push({ target: patch.target, declarations: [...sanitized.declarations] });
      }
      const values = llmValuesOf(received, parsed.declarations, value.trim());
      if (values.patches.length === 0) {
        setLlm({ phase: 'failed', reason: 'no-applicable-declarations', provider });
        return;
      }
      const step = activeRef.current?.step;
      sendSet({
        text: value.trim(),
        ...(step === undefined ? {} : { step }),
        changeId,
        requestSeq,
        declarations: parsed.declarations,
        failures: parsed.failures,
        intents,
        choices,
        structured,
        llm: { provider, ...values, droppedCount },
      });
    },
    [releaseActive, requestContext, sendSet],
  );

  /** generate 가 false 면 설정만 조회해 안내하고, true 면 AI 를 1회 호출한다. */
  const startLlm = useCallback(
    async (run: LlmRun, generate: boolean): Promise<void> => {
      const controller = new AbortController();
      abortRef.current = controller;
      await runLlm(run, controller, generate);
      if (abortRef.current === controller) {
        abortRef.current = null;
        if (activeRef.current?.llm === undefined) {
          aiValueRef.current = null;
        }
      }
    },
    [runLlm],
  );

  /** 로컬 해석만 적용한다. AI 로 이어 갈 표현이 남았을 때만 실행 정보를 돌려준다. */
  const runLocal = useCallback(
    (
      value: string,
      isLayoutOnly = false,
      { isAuto = false, lastAdjust, picked = [] }: StepOrigin = {},
    ): LlmRun | null => {
      const text = value.trim();
      rememberValue(value);
      // 생성 중이거나 이미 적용한 AI 결과를 같은 문장으로 지우지 않는다.
      const isSameAi = text === aiValueRef.current;
      if (isSameAi && !isLayoutOnly) {
        setState((previous) => (previous?.followUp ? withFollowUp(previous, undefined) : previous));
        return null;
      }
      const { changeId, targets, daemon, itemState = 'default' } = optionsRef.current;
      const layoutBlocked = itemState !== 'default';
      const { spoken, declarations, choices, structured, textIntents } = spokenOf(value);
      const isRejected = layoutBlocked && spoken.saysDefault === true;
      const previousLlm = isSameAi && !isRejected ? activeRef.current?.llm : undefined;
      const llm =
        previousLlm === undefined
          ? undefined
          : { ...previousLlm, ...llmValuesOf(previousLlm.received, spoken.declarations, text) };
      invalidate();
      if (llm !== undefined) {
        aiValueRef.current = text;
      }
      if (text.length === 0 && controlsRef.current.length === 0) {
        return null;
      }
      const parsed = layoutBlocked
        ? {
            ...spoken,
            failures: [
              ...spoken.failures,
              ...textIntents.map(({ source }) =>
                layoutFailureOf({ source, hint: LAYOUT_BLOCKED_HINT }),
              ),
            ],
          }
        : spoken;
      const intents = layoutBlocked
        ? []
        : controlsRef.current.length === 0
          ? textIntents
          : mergeLayoutIntents(
              mergeLayoutIntents(textIntents, controlsRef.current),
              textIntents.filter(
                (intent) => !seenIntentsRef.current.includes(JSON.stringify(intent)),
              ),
            );
      const { failures } = parsed;
      const openChoices = choices.length === 0 ? {} : { choices };
      const asksPage =
        choices.some(({ choice }) => choice.kind === FIT) || askedVarsOf(choices).length > 0;
      const requestSeq = requestSeqRef.current;
      const needsLlm =
        llm === undefined &&
        daemon !== undefined &&
        changeId !== null &&
        targets !== undefined &&
        failures.some(isLlmCandidate);
      // AI 안내는 다시 조회하는 동안 유지해 같은 문구를 반복해 알리지 않는다(NFR-8).
      const showLocal = (next: StyleRequestPreviewState): void =>
        setState((previous) =>
          needsLlm &&
          (previous?.llm?.phase === 'not-configured' || previous?.llm?.phase === 'available')
            ? withLlm(next, previous.llm)
            : next,
        );

      const asksOnly = isOnlyAsking({ declarations, intents, structured, llm });
      if (asksOnly && !asksPage) {
        if (failures.length === 0 && choices.every(isDismissed)) {
          // 바꿀 것이 없는 문장이다. 앞 문장의 결과가 남아 확정되지 않게 한다.
          releaseActive();
          setState(null);
          return null;
        }
        const previous = activeRef.current;
        activeRef.current = null;
        sendClear(previous?.changeId);
        showLocal({ active: false, status: 'failed', appliedCount: 0, failures, ...openChoices });
      } else {
        if (changeId === null || targets === undefined) {
          return null;
        }
        showLocal({
          active: true,
          status: failures.length > 0 ? 'partial' : 'applied',
          appliedCount: declarations.length,
          failures,
          ...openChoices,
        });
        // 컨트롤 조작으로 같은 문장을 다시 적용할 때는 속성마다 정해 둔 출처를 지킨다.
        const last = historyRef.current.at(-1);
        const kept = isLayoutOnly && last?.text === text ? last : undefined;
        sendSet({
          text,
          step: {
            text,
            picks: picksRef.current,
            isAuto,
            isUnread: declarations.length + textIntents.length + structured.length === 0,
            saved: rebaseSaved(
              kept?.saved ?? new Map(),
              savedEditsOf(changeId, declarations),
              picked,
            ),
            replacedIntents:
              kept?.replacedIntents ??
              overriddenBy(
                controlsRef.current,
                textIntents.filter((it) => seenIntentsRef.current.includes(JSON.stringify(it))),
              ),
            ...(lastAdjust === undefined ? {} : { lastAdjust }),
          },
          changeId,
          requestSeq,
          declarations,
          failures,
          intents,
          choices,
          structured,
          ...(llm === undefined ? {} : { llm }),
        });
        if (activeRef.current === null && !asksOnly) {
          // 대상을 찾지 못했다는 회신을 이미 받았다.
          return null;
        }
      }
      return needsLlm && changeId !== null
        ? { value, parsed, intents, choices, structured, changeId, requestSeq }
        : null;
    },
    [invalidate, releaseActive, rememberValue, savedEditsOf, sendClear, sendSet, spokenOf],
  );

  const apply = useCallback(
    (value: string, isLayoutOnly = false, origin?: StepOrigin): void => {
      const run = runLocal(value, isLayoutOnly, origin);
      if (run !== null) {
        void startLlm(run, false);
      }
    },
    [runLocal, startLlm],
  );

  /** 이어받는 말을 적는 동안 앞 미리보기를 유지하고, 컨트롤도 그 문장을 기준으로 움직이게 한다. */
  const holdFollowUp = useCallback(
    (value: string): void => {
      cancelTimer();
      followUpRef.current = value.trim();
      const step = activeRef.current?.step;
      valueRef.current = step?.text ?? aiValueRef.current ?? '';
      picksRef.current = step?.picks ?? new Map();
      setIsUnsaved(false);
      const { pending, empty } = FOLLOW_UP_NOTICES;
      setState((previous) =>
        withFollowUp(previous, historyRef.current.length === 0 ? empty : pending),
      );
    },
    [cancelTimer],
  );

  const requestAi = (value: string): void => {
    if (readFollowUp(value, optionsRef.current.cssVariables) !== null) {
      holdFollowUp(value);
      return;
    }
    const run = runLocal(value);
    if (run === null) {
      return;
    }
    aiValueRef.current = value.trim();
    // 설정을 조회하는 동안에도 버튼이 남아 포커스를 잃지 않게 한다.
    const provider = state?.llm?.provider ?? null;
    setState((previous) => withLlm(previous, { phase: 'generating', provider }));
    void startLlm(run, true);
  };

  const applyLayout = (...intents: readonly LayoutIntent[]): void => {
    controlsRef.current = mergeLayoutIntents(controlsRef.current, intents);
    updateReplaced((said, replaced) => [...replaced, ...overriddenBy(intents, said)]);
    // 이번에 누른 컨트롤과 겹치는 말만 진다. 앞서 누른 컨트롤보다 나중에 적은 말은 계속 이긴다.
    seenIntentsRef.current = spokenOf(valueRef.current)
      .textIntents.filter(
        (said) =>
          seenIntentsRef.current.includes(JSON.stringify(said)) ||
          overriddenBy(intents, [said]).length > 0,
      )
      .map((said) => JSON.stringify(said));
    apply(valueRef.current, true);
  };

  const choose = (answer: LayoutAnswers): void => {
    answersRef.current = { ...answersRef.current, ...answer };
    apply(valueRef.current, true);
  };

  /** 미리보기만 지운다. 문장을 지우고 `조금 더` 를 쓸 수 있도록 이력은 남긴다. */
  const clearPreview = useCallback((): void => {
    invalidate();
    forgetInput();
    releaseActive();
    setState(null);
    setIsUnsaved(false);
  }, [forgetInput, invalidate, releaseActive]);

  const clearActive = useCallback((): void => {
    const shown = shownAiText() ?? historyRef.current.at(-1)?.text;
    const phrase = followUpRef.current;
    const kind =
      phrase === null ? undefined : readFollowUp(phrase, optionsRef.current.cssVariables)?.kind;
    if (kind === 'back' || kind === 'cancel-all') {
      // 되돌리라는 말은 미리보기에만 쓰는 말이라 전달하지 않는다.
      replaceText(shown ?? '', true);
    } else if (phrase !== null && shown !== undefined) {
      // 실행하지 않은 `조금 더` 만 전달하면 뜻이 없으므로 이어받을 문장을 앞에 붙여 둔다.
      const text = `${shown}, ${phrase}`;
      if (text.length <= STYLE_REQUEST_MAX_LENGTH) {
        replaceText(text, true);
      }
    }
    followUpRef.current = null;
    historyRef.current = [];
    clearPreview();
  }, [clearPreview, replaceText, shownAiText]);

  const pick = (choice: StyleRequestChoice, answer: StyleChoicePick): void => {
    if (choice.kind === 'options') {
      const { dismissText } = choice;
      const isClosed = answer.option === DISMISS_OPTION && dismissText !== undefined;
      const effect = choice.options[Number(answer.option)]?.effect;
      if (isFollowUpChoice({ choice, pick: {} })) {
        const request = readFollowUp(followUpRef.current ?? '', optionsRef.current.cssVariables);
        if (effect?.type === 'adjust' && request !== null) {
          runFollowUp(request, effect.key);
        } else {
          setState((previous) => withFollowUp(previous, undefined));
        }
        return;
      }
      if (isClosed || effect?.type === 'replace-text') {
        const text = effect?.type === 'replace-text' ? effect.text : (dismissText ?? '');
        clearPreview();
        replaceText(text);
        // 색을 이어 쓰는 동안에는 덜 쓴 문장을 해석하지 않는다.
        if (isClosed) {
          apply(text);
        } else {
          rememberValue(text);
        }
        return;
      }
    }
    const key = styleChoiceKey(choice);
    const picks = new Map(picksRef.current);
    picks.delete(key);
    const picked = { ...picksRef.current.get(key), ...answer };
    picksRef.current = picks.set(key, picked);
    // 컨트롤을 누른 뒤에 고른 답이 이긴다.
    const pickedIntents = intentOfPick(choice, picked);
    const again = pickedIntents.map((entry) => JSON.stringify(entry));
    const pickedKeys = pickedIntents.map(layoutIntentKey);
    updateReplaced((_said, replaced) => replaced.filter((it) => !pickedKeys.includes(it)));
    seenIntentsRef.current = seenIntentsRef.current.filter((entry) => !again.includes(entry));
    apply(valueRef.current, true, { picked: resolveChoice(choice, picked) });
  };

  const resetLayout = (): void => {
    const hadControls = controlsRef.current.length > 0;
    controlsRef.current = [];
    // 미리보는 문장은 다시 해석하므로 문장이, 그 밖에는 되돌린 것이 마지막 출처다.
    const isShown = isLastShown();
    updateReplaced((said) => (isShown ? [] : said.map(layoutIntentKey)));
    if (valueRef.current.trim().length === 0) {
      clearPreview();
    } else if (hadControls) {
      apply(valueRef.current, true);
    }
  };

  const schedule = useCallback(
    (value: string): void => {
      if (readFollowUp(value, optionsRef.current.cssVariables) !== null) {
        holdFollowUp(value);
        return;
      }
      followUpRef.current = null;
      if (value.trim().length === 0) {
        if (controlsRef.current.length === 0) {
          clearPreview();
        } else {
          setIsUnsaved(false);
          apply(value, true);
        }
        return;
      }
      if (value !== valueRef.current) {
        setIsUnsaved(false);
        setState(withoutChoices);
      }
      rememberValue(value);
      // 적용이 끝난 AI 결과는 같은 문장으로 돌아오면 유지한다. 중단한 호출은 다시 요청할 수 있다.
      const appliedValue = abortRef.current === null ? aiValueRef.current : null;
      invalidate();
      aiValueRef.current = appliedValue;
      const timers = optionsRef.current.timers ?? defaultTimers;
      const handle = timers.setTimeout(() => {
        timerRef.current = null;
        apply(value, false, { isAuto: true });
      }, STYLE_REQUEST_DEBOUNCE_MS);
      timerRef.current = { timers, handle };
    },
    [apply, clearPreview, holdFollowUp, invalidate, rememberValue],
  );

  const cancel = useCallback((): void => {
    historyRef.current = [];
    invalidate();
    forgetInput();
    const current = optionsRef.current;
    const active = activeRef.current;
    activeRef.current = null;
    sendClear(active?.changeId ?? current.changeId ?? undefined);
    setState(null);
    setIsUnsaved(false);
  }, [forgetInput, invalidate, sendClear]);

  const confirm = useCallback((): void => {
    const active = activeRef.current;
    // 고쳤다가 같은 문장으로 돌아왔으면 예약만 남았으므로 그대로 확정한다(예약은 아래 invalidate 가 지운다).
    if (timerRef.current !== null && active?.text !== valueRef.current.trim()) {
      // 문장을 고친 뒤 아직 미리보지 않았다. 앞 문장의 결과 대신 새 문장을 먼저 보여 준다.
      setIsUnsaved(true);
      apply(valueRef.current);
      return;
    }
    if (active === null) {
      return;
    }
    // 자식 선언은 저장하지 않는다. styleRequest 원문으로 에이전트에 전달된다.
    const { llm, parentChildCount, text } = active;
    // 실행하지 않은 이어받는 말 대신 저장하는 문장을 입력란에 남긴다.
    if (followUpRef.current !== null) {
      replaceText(valueRef.current, true);
    }
    // 미리보기 뒤에 상태를 바꿨으면 배치와 부모 값은 저장하지 않고 이유를 알린다(§6.1).
    const layoutBlocked = (optionsRef.current.itemState ?? 'default') !== 'default';
    const layout = layoutBlocked ? undefined : active.layout;
    const blocked = layoutBlocked ? active.intents.map(({ source }) => source) : [];
    if (layoutBlocked && (llm?.parent.length ?? 0) > 0) {
      blocked.push(valueRef.current.trim());
    }
    const parentLayout = confirmedLayoutOf(layout?.parentDeclarations ?? []);
    const typed = active.declarations.map((entry) =>
      entry.property === 'transition'
        ? { ...entry, value: active.transition ?? entry.value }
        : entry,
    );
    // 상태에만 쓰는 값은 기본 상태의 AI 값을 덮지 않는다.
    const declarations: readonly ParsedStyleDeclaration[] = [
      ...confirmedDeclarationsOf(typed.filter(isOwnValue), layout?.declarations, llm?.self),
      ...typed.filter((entry) => !isOwnValue(entry)),
    ];
    // AI 로만 만든 결과도 확정하면 직전 변경이다.
    if (text === shownAiText() && historyRef.current.at(-1)?.text !== text) {
      historyRef.current = [...historyRef.current, { text, picks: picksRef.current }].slice(
        -MAX_HISTORY,
      );
    }
    const last = historyRef.current.at(-1);
    if (last !== undefined) {
      const saved = new Map(savedEditsOf(active.changeId, declarations));
      const placed = Object.keys(optionsRef.current.saved?.placed ?? {});
      for (const { state, property, value } of declarations) {
        // 저장할 때처럼 이 단축 속성이 덮는 앞선 밀기는 지운다.
        const isCovered = (key: string): boolean =>
          state === undefined && placed.includes(key) && covers(property, key);
        const kept = Object.entries(saved.get(state) ?? {}).filter(([key]) => !isCovered(key));
        saved.set(state, { ...Object.fromEntries(kept), [property]: value });
      }
      historyRef.current = [
        ...historyRef.current.slice(0, -1),
        {
          ...last,
          // 컨트롤만 확정했으면 문장의 값은 그대로다.
          ...(last.text === text ? { saved, confirmed: true } : {}),
        },
      ];
    }
    const { requests, parentCount } = structuredOf(active);
    const structured =
      requests.length === 0 || layoutBlocked
        ? []
        : [{ requests, ...(parentCount === undefined ? {} : { parentCount }) }];
    const parent = [...withoutLocallyCovered(llm?.parent ?? [], parentLayout), ...parentLayout];
    invalidate();
    forgetInput();
    activeRef.current = null;
    sendClear(active.changeId);
    setIsUnsaved(false);
    setState(
      blocked.length === 0
        ? null
        : {
            active: false,
            status: declarations.length > 0 ? 'partial' : 'failed',
            appliedCount: declarations.length,
            failures: [...new Set(blocked)].map((source) =>
              layoutFailureOf({ source, hint: LAYOUT_BLOCKED_HINT }),
            ),
          },
    );
    if (parent.length > 0 && parentChildCount !== undefined && !layoutBlocked) {
      optionsRef.current.onConfirmDeclarations(
        active.changeId,
        declarations,
        { declarations: parent, affectedCount: parentChildCount },
        ...structured,
      );
    } else if (structured.length > 0) {
      optionsRef.current.onConfirmDeclarations(
        active.changeId,
        declarations,
        undefined,
        ...structured,
      );
    } else if (declarations.length > 0) {
      optionsRef.current.onConfirmDeclarations(active.changeId, declarations);
    }
  }, [apply, forgetInput, invalidate, replaceText, savedEditsOf, sendClear, shownAiText]);

  /** 문장을 앞뒤 단계의 것으로 바꾸고 그 문장으로 미리본다. 다시 Enter 를 눌러도 결과가 같다. */
  const rewrite = (
    text: string,
    picks: StylePicks,
    done: string,
    lastAdjust?: LastAdjust,
  ): void => {
    replaceText(text, true);
    if (text === '' && controlsRef.current.length === 0) {
      clearPreview();
    } else {
      valueRef.current = text;
      picksRef.current = picks;
      apply(text, false, lastAdjust === undefined ? {} : { lastAdjust });
      if (activeRef.current === null) {
        return;
      }
    }
    // 적용한 것이 없으면 고르기나 실패 이유를 그대로 보인다.
    setState((previous) =>
      previous !== null && !previous.active ? previous : withFollowUp(previous, done),
    );
  };

  /** 이어받는 말을 한 번 실행한다. */
  const runFollowUp = (request: FollowUpRequest, targetKey?: string): void => {
    const { ai, empty, confirmed, done, undone } = FOLLOW_UP_NOTICES;
    const notify = (text: string): void => setState((previous) => withFollowUp(previous, text));
    if (request.kind === 'cancel-all') {
      cancel();
      replaceText('', true);
      return;
    }
    const history = historyRef.current;
    const last = history.at(-1);
    if (aiValueRef.current !== null) {
      notify(ai);
    } else if (last === undefined) {
      notify(empty);
    } else if (request.kind === 'back' || request.kind === 'replace') {
      if (last.confirmed === true) {
        notify(confirmed);
        return;
      }
      historyRef.current = history.slice(0, -1);
      if (request.kind === 'replace') {
        rewrite(request.rest, new Map(), done);
      } else {
        const previous = historyRef.current.at(-1);
        rewrite(previous?.text ?? '', previous?.picks ?? new Map(), undone);
      }
    } else {
      const { changeId, savedStyleOf, cssVariables } = optionsRef.current;
      const plan = planFollowUp({
        request,
        targetKey,
        history,
        read: spokenOf,
        savedOf: (entry) => (changeId === null ? {} : (savedStyleOf?.(changeId, entry) ?? {})),
        isShown: isLastShown(),
        cssVariables,
      });
      if (plan.kind === 'notice') {
        notify(plan.notice);
      } else if (plan.kind === 'rewrite') {
        rewrite(plan.text, last.picks, done, plan.lastAdjust);
      } else {
        const source = followUpRef.current ?? '';
        const choice: StyleRequestChoice = {
          kind: 'options',
          source,
          label: '무엇을 바꿀까요?',
          options: plan.options,
          dismissText: source,
        };
        setState((previous) => withFollowUp(previous, undefined, [{ choice, pick: {} }]));
      }
    }
  };

  const applyNow = (value: string): void => {
    const request = readFollowUp(value, optionsRef.current.cssVariables);
    if (request === null) {
      followUpRef.current = null;
      // 닫은 고르기는 다시 실행하면 또 묻는다.
      if (Array.from(picksRef.current.values()).some(({ option }) => option === DISMISS_OPTION)) {
        picksRef.current = new Map(
          [...picksRef.current].filter(([, { option }]) => option !== DISMISS_OPTION),
        );
      }
      apply(value);
      return;
    }
    holdFollowUp(value);
    runFollowUp(request);
  };

  useEffect(() => {
    if (lastChangeIdRef.current === options.changeId) {
      return;
    }
    answersRef.current = {};
    clearActive();
    lastChangeIdRef.current = options.changeId;
  }, [options.changeId, clearActive]);

  const lastRevisionRef = useRef(options.pageRevision);
  useEffect(() => {
    if (lastRevisionRef.current === options.pageRevision) {
      return;
    }
    lastRevisionRef.current = options.pageRevision;
    const active = activeRef.current;
    if (
      active !== null &&
      (active.intents.length > 0 ||
        active.declarations.some(({ property }) => property === 'transition') ||
        active.structured.some(({ intents }) => intents !== undefined))
    ) {
      const {
        layout: _layout,
        parentChildCount: _count,
        conditional: _conditional,
        transition: _transition,
        ...rest
      } = active;
      sendSet(rest);
    }
  }, [options.pageRevision, sendSet]);

  const itemState = options.itemState ?? 'default';
  const lastItemStateRef = useRef(itemState);
  useEffect(() => {
    const previous = lastItemStateRef.current;
    if (previous === itemState) {
      return;
    }
    lastItemStateRef.current = itemState;
    const value = valueRef.current;
    const before = spokenOf(value, picksRef.current, previous);
    const after = spokenOf(value, picksRef.current, itemState);
    const hasLayout = after.textIntents.length + controlsRef.current.length > 0;
    const isUnblocked =
      itemState === 'default' && hasLayout && (activeRef.current?.intents.length ?? 0) === 0;
    // 해석이 그대로면 진행 중인 AI 생성을 이어 간다.
    if (JSON.stringify(before) !== JSON.stringify(after) || isUnblocked) {
      apply(value, true);
      // 이어받는 말을 적는 중이면 그 안내를 되살린다. 미리보기가 사라졌으면 그 이유를 남긴다.
      if (followUpRef.current !== null && activeRef.current !== null) {
        holdFollowUp(followUpRef.current);
      }
    }
  }, [apply, holdFollowUp, itemState, spokenOf]);

  useEffect(
    () => () => {
      invalidate();
      releaseActive();
    },
    [invalidate, releaseActive],
  );

  const subscribe = options.subscribe;
  useEffect(() => {
    const unsubscribe = subscribe((message) => {
      if (!isRecord(message)) {
        return;
      }
      if (message['type'] === FEATURE_MESSAGE_TYPES.STYLE_PREVIEW_CONTEXT_RESULT) {
        const context = parseStylePreviewContextResult(message['payload']);
        const pending = pendingContextRef.current;
        if (
          context.ok &&
          pending !== null &&
          pending.changeId === context.value.changeId &&
          pending.requestSeq === context.value.requestSeq
        ) {
          pendingContextRef.current = null;
          pending.resolve(context.value);
        }
        return;
      }
      if (message['type'] !== FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT) {
        return;
      }
      const parsed = parseInlineStylePreviewResult(message['payload']);
      if (!parsed.ok) {
        return;
      }
      const result = parsed.value;
      const current = activeRef.current;
      if (
        current === null ||
        current.changeId !== result.changeId ||
        (result.requestSeq !== undefined && result.requestSeq !== current.requestSeq)
      ) {
        return;
      }
      const { skippedProperties = [], parentChildCount, conditional, tokens = [] } = result;
      const kept =
        skippedProperties.length === 0
          ? current
          : withoutSkipped(current, skippedProperties, tokens);
      const active: ActivePreview = {
        ...(tokens.length === 0 ? kept : withTokens(kept, tokens)),
        ...(result.layout === undefined ? {} : { layout: result.layout }),
        ...(parentChildCount === undefined ? {} : { parentChildCount }),
        ...(conditional === undefined ? {} : { conditional }),
        ...(result.transition === undefined ? {} : { transition: result.transition }),
      };
      activeRef.current = active;
      const { requests, failures: requestFailures } = structuredOf(active);
      if (result.applied || requests.length > 0) {
        rememberStep(active, skippedProperties);
      }
      const pending = requests.length === 0 ? {} : { pendingRequests: requests.length };
      // 조건이 붙은 배치도 같은 버튼으로 묻는다.
      const elsewhere = conditional ?? [];
      const asked = [
        ...new Set([...(result.layout?.choices ?? []), ...elsewhere.flatMap((it) => it.choices)]),
      ];
      const layout =
        result.layout === undefined && asked.length === 0
          ? undefined
          : { ...(result.layout ?? EMPTY_LAYOUT), choices: asked };
      const layoutFailures = [
        ...[...(result.layout?.failures ?? []), ...elsewhere.flatMap((it) => it.failures)].map(
          layoutFailureOf,
        ),
        ...requestFailures,
      ];
      const layoutState = {
        ...(layout === undefined ? {} : { layout }),
        ...(parentChildCount === undefined ? {} : { parentChildCount }),
        ...(active.choices.length === 0 ? {} : { choices: active.choices }),
      };
      const notes = [
        ...(result.overflows === false ? [NOT_OVERFLOWING_NOTE] : []),
        ...(active.declarations.some(
          ({ property, value }) => property === 'text-decoration' && value === 'none',
        )
          ? [NO_DECORATION_NOTE]
          : []),
        ...scopeNotesOf(active.declarations, requests),
      ];
      const provider = active.llm?.provider ?? null;
      const llmFailed: StyleRequestLlmState = {
        phase: 'failed',
        reason: 'no-applicable-declarations',
        provider,
      };
      if (result.applied) {
        const { llm } = result;
        const llmApplied = llm !== undefined && llm.self + llm.parent + llm.children > 0;
        if (active.llm !== undefined && !llmApplied) {
          aiValueRef.current = null;
        }
        // LLM 이 문장 전체를 처리했으므로 LLM 대상이 아니었던 항목만 미적용으로 남긴다.
        const failures = [
          ...(llmApplied
            ? active.failures.filter((failure) => !isLlmCandidate(failure))
            : active.failures),
          ...layoutFailures,
        ];
        const droppedCount = (active.llm?.droppedCount ?? 0) + (llm?.droppedCount ?? 0);
        setState((previous) =>
          withLlm(
            {
              active: true,
              status: failures.length > 0 ? 'partial' : 'applied',
              appliedCount: result.appliedCount,
              failures,
              ...layoutState,
              ...pending,
              ...(notes.length === 0 ? {} : { notes }),
            },
            active.llm === undefined
              ? previous?.llm
              : llmApplied
                ? { phase: 'applied', counts: { ...llm, droppedCount }, provider }
                : llmFailed,
          ),
        );
        return;
      }
      if (active.llm !== undefined) {
        aiValueRef.current = null;
      }
      // 로컬 선언을 전부 건너뛴 것은 대상 문제가 아니므로 남은 표현의 AI 요청을 이어 가게 둔다.
      // 배치를 고르기 전이거나 바꿀 값이 없는 것도 마찬가지다.
      const onlySkipped =
        result.reason === 'nothing-applied' &&
        (skippedProperties.length > 0 ||
          layout !== undefined ||
          current.structured.length > 0 ||
          active.choices.length > 0);
      // 고르기 전에는 확정하거나 이어받을 미리보기가 없다.
      if (!onlySkipped || isOnlyAsking(current)) {
        activeRef.current = null;
      }
      const status: StyleRequestPreviewStatus =
        result.reason === 'detached' || result.reason === 'ambiguous'
          ? result.reason
          : onlySkipped && requests.length > 0
            ? 'deferred'
            : 'failed';
      setState((previous) =>
        withLlm(
          {
            active: status === 'deferred',
            status,
            appliedCount: 0,
            failures: [...active.failures, ...layoutFailures],
            ...layoutState,
            ...(status === 'deferred' ? { ...pending, notes } : {}),
          },
          result.reason === 'nothing-applied' && active.llm !== undefined
            ? llmFailed
            : onlySkipped
              ? previous?.llm
              : undefined,
        ),
      );
    });
    return unsubscribe;
  }, [rememberStep, subscribe]);

  const getAnswers = useCallback((): LayoutAnswers => answersRef.current, []);

  // 패널이 상태 참조를 비교해 다시 그리므로, 바뀌지 않았으면 같은 객체를 준다.
  const shownState = useMemo(
    () => (isUnsaved ? { ...(state ?? EMPTY_STATE), isUnsaved } : state),
    [isUnsaved, state],
  );

  return {
    state: shownState,
    replaceTextRef,
    getAnswers,
    apply: applyNow,
    schedule,
    requestAi,
    applyLayout,
    choose,
    pick,
    resetLayout,
    cancel,
    confirm,
    clearActive,
  };
};
