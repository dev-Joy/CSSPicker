import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH } from '@csspicker/shared';
import type {
  DocumentTarget,
  LlmProviderId,
  StylePreviewPatch,
} from '@csspicker/shared';
import type { DaemonAdapter, GenerateStylePreviewOutcome } from '../edit-store/daemon-adapter';
import { isRecord } from '../is-record';
import { mergeLayoutIntents, type LayoutAnswers, type LayoutIntent } from '../layout/layout-intent';
import { confirmedDeclarationsOf } from '../edit-store/confirmed-patch';
import { confirmedLayoutOf } from '../layout/resolve-self-layout';
import { LAYOUT_BLOCKED_HINT, type LayoutFailure } from '../layout/resolve-layout';
import { defaultTimers, type TimerApi } from '../messages/runtime';
import {
  parseInlineStylePreviewResult,
  parseStylePreviewContextResult,
} from '../messages/schemas';
import {
  FEATURE_MESSAGE_TYPES,
  type InlineStyleLayoutResult,
  type PreviewTargets,
  type SavedLayout,
  type StylePreviewContextResultPayload,
} from '../messages/types';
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
} from './parse-style-request';
import {
  intentOfPick,
  resolveChoice,
  styleChoiceKey,
  type OpenStyleChoice,
  type StyleChoicePick,
  type StyleRequestChoice,
} from './style-choice';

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
  ) => void;
  /** 이 항목에 이미 저장한 배치. 새 밀기가 같은 방향의 이전 밀기를 대신한다. */
  readonly saved?: SavedLayout;
  /** 기본 상태가 아닌 항목을 편집 중이라 배치를 바꿀 수 없다. */
  readonly layoutBlocked?: boolean;
  /** 확정한 편집의 미리보기가 바뀔 때마다 달라지는 값. 배치는 화면을 읽어 정하므로 다시 계산한다. */
  readonly pageRevision?: string;
  /** 미지정이면 로컬 파서 결과만 미리보기한다. */
  readonly daemon?: Pick<DaemonAdapter, 'getStylePreviewConfig' | 'generateStylePreview'>;
  readonly timers?: TimerApi;
};

export type StyleRequestPreviewController = {
  readonly state: StyleRequestPreviewState | null;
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
  clearActive(): void;
};

type ActivePreview = {
  readonly changeId: string;
  readonly requestSeq: number;
  readonly declarations: readonly ParsedStyleDeclaration[];
  readonly failures: readonly StyleRequestFailure[];
  readonly intents: readonly LayoutIntent[];
  readonly choices: readonly OpenStyleChoice[];
  /** 적용 결과를 받은 뒤에만 있다. */
  readonly layout?: InlineStyleLayoutResult;
  readonly parentChildCount?: number;
  /** LLM 패치까지 적용한 미리보기에만 있다. */
  readonly llm?: {
    readonly provider: LlmProviderId | null;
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
  readonly changeId: string;
  readonly requestSeq: number;
};

/** FR-12 — 안전 거부·잘못된 값과 의사 상태 표현은 LLM 에 보내지 않는다. */
const isLlmCandidate = (failure: StyleRequestFailure): boolean =>
  failure.deferredToAgent && !hasStateModifier(failure.input);

/** 화면 상태에 달린 이유라 문장 해석 실패로 기록하지 않는다. */
const layoutFailureOf = ({ source, hint, reason }: LayoutFailure): StyleRequestFailure => ({
  input: source,
  reason: reason ?? 'relative-or-ambiguous',
  deferredToAgent: false,
  ...(hint === undefined ? {} : { hint }),
});

const FIT = 'object-fit';
const NOT_IMAGE_HINT = '사진이나 영상에만 쓸 수 있어요. 사진을 직접 골라 주세요';
const NOT_OVERFLOWING_NOTE = '지금은 내용이 넘치지 않아 차이가 안 보일 수 있습니다';
const NO_DECORATION_NOTE = '글자 장식을 모두 없앱니다';

const withoutChoices = (
  state: StyleRequestPreviewState | null,
): StyleRequestPreviewState | null => {
  if (state?.choices === undefined) {
    return state;
  }
  const { choices: _choices, ...rest } = state;
  return rest;
};

/** INT-20261225-011027 FR-5 — 적용하지 않은 테두리·이미지 맞춤을 확정 대상에서 빼고 구절마다 실패 1건으로 알린다. */
const withoutSkipped = (
  active: ActivePreview,
  skippedProperties: readonly string[],
): ActivePreview => {
  const isSkipped = ({ property }: ParsedStyleDeclaration): boolean =>
    skippedProperties.includes(property);
  const isFit = ({ choice }: OpenStyleChoice): boolean => choice.kind === FIT;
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
    declarations: active.declarations.filter((declaration) => !isSkipped(declaration)),
    failures: [
      ...active.failures,
      ...Array.from(skipped, ([input, property]): StyleRequestFailure => ({
        input,
        deferredToAgent: false,
        ...(property === FIT
          ? { reason: 'unsupported-property', hint: NOT_IMAGE_HINT }
          : { reason: 'no-border' }),
      })),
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
  /** 컨트롤을 마지막으로 눌렀을 때 문장에 있던 의도. 그 뒤에 적은 것만 컨트롤을 이긴다. */
  const seenIntentsRef = useRef<readonly string[]>([]);
  const answersRef = useRef<LayoutAnswers>({});
  /** 지금 문장에서 고른 답. 나중에 고른 것이 뒤에 온다. */
  const picksRef = useRef<ReadonlyMap<string, StyleChoicePick>>(new Map());

  useEffect(() => {
    optionsRef.current = options;
  });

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

  /** 문장을 해석하고 고른 답까지 반영한 배치 의도를 모은다. */
  const spokenOf = useCallback((value: string) => {
    const spoken = parseStyleRequest(value);
    const choices = (spoken.choices ?? []).map((choice) => ({
      choice,
      pick: picksRef.current.get(styleChoiceKey(choice)) ?? {},
    }));
    return {
      spoken,
      choices,
      textIntents: [
        ...(spoken.layoutIntents ?? []),
        ...choices.flatMap(({ choice, pick }) => intentOfPick(choice, pick)),
      ],
    };
  }, []);

  /** 예약·진행 중 요청을 중단하고 순번을 올린다. 적용된 미리보기는 건드리지 않는다. */
  const invalidate = useCallback((): void => {
    requestSeqRef.current += 1;
    aiValueRef.current = null;
    if (timerRef.current !== null) {
      timerRef.current.timers.clearTimeout(timerRef.current.handle);
      timerRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
    pendingContextRef.current?.resolve(null);
    pendingContextRef.current = null;
    setState(withoutGenerating);
  }, []);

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
      dispatchForTarget(FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET, {
        changeId: active.changeId,
        requestSeq: active.requestSeq,
        declarations: active.declarations.map(({ property, value }) => ({ property, value })),
        ...(active.intents.length === 0
          ? {}
          : {
              intents: active.intents,
              answers: answersRef.current,
              ...(optionsRef.current.saved === undefined
                ? {}
                : { saved: optionsRef.current.saved }),
            }),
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
      { value, parsed, intents, choices, changeId, requestSeq }: LlmRun,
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
      const outcome = await daemon.generateStylePreview(
        {
          request: value.trim(),
          appliedDeclarations: [
            ...parsed.declarations,
            ...(activeRef.current?.layout?.declarations ?? []),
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
      let self: readonly ParsedStyleDeclaration[] = [];
      let parent: readonly StyleDeclarationLike[] = [];
      const patches: StylePreviewPatch[] = [];
      for (const patch of outcome.response.patches) {
        const sanitized = sanitizeLlmDeclarations(patch.declarations);
        droppedCount += sanitized.droppedCount;
        const declarations =
          patch.target === 'self'
            ? withoutLocallyCovered(sanitized.declarations, parsed.declarations)
            : sanitized.declarations;
        if (declarations.length === 0) {
          continue;
        }
        patches.push({ target: patch.target, declarations: [...declarations] });
        if (patch.target === 'self') {
          self = declarations.map((entry) => ({ ...entry, source: value.trim() }));
        } else if (patch.target === 'parent') {
          parent = declarations;
        }
      }
      if (patches.length === 0) {
        setLlm({ phase: 'failed', reason: 'no-applicable-declarations', provider });
        return;
      }
      sendSet({
        changeId,
        requestSeq,
        declarations: parsed.declarations,
        failures: parsed.failures,
        intents,
        choices,
        llm: { provider, self, parent, patches, droppedCount },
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
    (value: string, isLayoutOnly = false): LlmRun | null => {
      const text = value.trim();
      rememberValue(value);
      // 생성 중이거나 이미 적용한 AI 결과를 같은 문장으로 지우지 않는다.
      const isSameAi = text === aiValueRef.current;
      if (isSameAi && !isLayoutOnly) {
        return null;
      }
      const llm = isSameAi ? activeRef.current?.llm : undefined;
      invalidate();
      if (llm !== undefined) {
        aiValueRef.current = text;
      }
      if (text.length === 0 && controlsRef.current.length === 0) {
        return null;
      }
      const { changeId, targets, daemon, layoutBlocked = false } = optionsRef.current;
      const { spoken, choices, textIntents } = spokenOf(value);
      const turns = [...picksRef.current.keys()];
      const placed = [
        ...spoken.declarations.map((entry, at) => ({ entry, at, turn: -1 })),
        ...choices.flatMap(({ choice, pick }) =>
          resolveChoice(choice, pick).map((entry) => ({
            entry,
            at: (choice.at ?? 0) - 0.5,
            turn: turns.indexOf(styleChoiceKey(choice)),
          })),
        ),
      ];
      // 순서는 문장을 따르고(FR-3), 같은 속성만 마지막에 고른 값 하나를 가장 뒤 자리에 남긴다.
      const byProperty = new Map<string, (typeof placed)[number]>();
      for (const next of placed.sort((a, b) => a.at - b.at)) {
        const { property } = next.entry;
        const previous = byProperty.get(property);
        byProperty.delete(property);
        byProperty.set(
          property,
          previous !== undefined && previous.turn > next.turn ? previous : next,
        );
      }
      const result = {
        ...spoken,
        declarations: Array.from(byProperty.values(), ({ entry }) => entry),
      };
      const parsed = layoutBlocked
        ? {
            ...result,
            failures: [
              ...result.failures,
              ...textIntents.map(({ source }) =>
                layoutFailureOf({ source, hint: LAYOUT_BLOCKED_HINT }),
              ),
            ],
          }
        : result;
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
      const { declarations, failures } = parsed;
      const openChoices = choices.length === 0 ? {} : { choices };
      const asksFit = choices.some(({ choice }) => choice.kind === FIT);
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

      if (declarations.length === 0 && intents.length === 0 && llm === undefined && !asksFit) {
        if (failures.length === 0 && choices.length === 0) {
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
        sendSet({
          changeId,
          requestSeq,
          declarations,
          failures,
          intents,
          choices,
          ...(llm === undefined ? {} : { llm }),
        });
        if (activeRef.current === null) {
          // 대상을 찾지 못했다는 회신을 이미 받았다.
          return null;
        }
      }
      return needsLlm && changeId !== null
        ? { value, parsed, intents, choices, changeId, requestSeq }
        : null;
    },
    [invalidate, rememberValue, sendClear, sendSet, spokenOf],
  );

  const apply = useCallback(
    (value: string, isLayoutOnly = false): void => {
      const run = runLocal(value, isLayoutOnly);
      if (run !== null) {
        void startLlm(run, false);
      }
    },
    [runLocal, startLlm],
  );

  const requestAi = (value: string): void => {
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
    seenIntentsRef.current = spokenOf(valueRef.current).textIntents.map((entry) =>
      JSON.stringify(entry),
    );
    apply(valueRef.current, true);
  };

  const choose = (answer: LayoutAnswers): void => {
    answersRef.current = { ...answersRef.current, ...answer };
    apply(valueRef.current, true);
  };

  const pick = (choice: StyleRequestChoice, answer: StyleChoicePick): void => {
    const key = styleChoiceKey(choice);
    const picks = new Map(picksRef.current);
    picks.delete(key);
    const picked = { ...picksRef.current.get(key), ...answer };
    picksRef.current = picks.set(key, picked);
    // 컨트롤을 누른 뒤에 고른 답이 이긴다.
    const again = intentOfPick(choice, picked).map((entry) => JSON.stringify(entry));
    seenIntentsRef.current = seenIntentsRef.current.filter((entry) => !again.includes(entry));
    apply(valueRef.current, true);
  };

  const clearActive = useCallback((): void => {
    invalidate();
    forgetInput();
    releaseActive();
    setState(null);
  }, [forgetInput, invalidate, releaseActive]);

  const resetLayout = (): void => {
    const hadControls = controlsRef.current.length > 0;
    controlsRef.current = [];
    if (valueRef.current.trim().length === 0) {
      clearActive();
    } else if (hadControls) {
      apply(valueRef.current, true);
    }
  };

  const schedule = useCallback(
    (value: string): void => {
      if (value.trim().length === 0) {
        if (controlsRef.current.length === 0) {
          clearActive();
        } else {
          apply(value, true);
        }
        return;
      }
      if (value !== valueRef.current) {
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
        apply(value);
      }, STYLE_REQUEST_DEBOUNCE_MS);
      timerRef.current = { timers, handle };
    },
    [apply, clearActive, invalidate, rememberValue],
  );

  const cancel = useCallback((): void => {
    invalidate();
    forgetInput();
    const current = optionsRef.current;
    const active = activeRef.current;
    activeRef.current = null;
    sendClear(active?.changeId ?? current.changeId ?? undefined);
    setState(null);
  }, [forgetInput, invalidate, sendClear]);

  const confirm = useCallback((): void => {
    const active = activeRef.current;
    if (active === null) {
      return;
    }
    // 자식 선언은 저장하지 않는다. styleRequest 원문으로 에이전트에 전달된다.
    const { llm, parentChildCount } = active;
    // 미리보기 뒤에 상태를 바꿨으면 배치와 부모 값은 저장하지 않고 이유를 알린다(§6.1).
    const { layoutBlocked = false } = optionsRef.current;
    const layout = layoutBlocked ? undefined : active.layout;
    const blocked = layoutBlocked ? active.intents.map(({ source }) => source) : [];
    if (layoutBlocked && (llm?.parent.length ?? 0) > 0) {
      blocked.push(valueRef.current.trim());
    }
    const parentLayout = confirmedLayoutOf(layout?.parentDeclarations ?? []);
    const declarations = confirmedDeclarationsOf(
      active.declarations,
      layout?.declarations,
      llm?.self,
    );
    const parent = [...withoutLocallyCovered(llm?.parent ?? [], parentLayout), ...parentLayout];
    invalidate();
    forgetInput();
    activeRef.current = null;
    sendClear(active.changeId);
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
      optionsRef.current.onConfirmDeclarations(active.changeId, declarations, {
        declarations: parent,
        affectedCount: parentChildCount,
      });
    } else if (declarations.length > 0) {
      optionsRef.current.onConfirmDeclarations(active.changeId, declarations);
    }
  }, [forgetInput, invalidate, sendClear]);

  useEffect(() => {
    if (lastChangeIdRef.current === options.changeId) {
      return;
    }
    lastChangeIdRef.current = options.changeId;
    answersRef.current = {};
    clearActive();
  }, [options.changeId, clearActive]);

  const lastRevisionRef = useRef(options.pageRevision);
  useEffect(() => {
    if (lastRevisionRef.current === options.pageRevision) {
      return;
    }
    lastRevisionRef.current = options.pageRevision;
    const active = activeRef.current;
    if (active !== null && active.intents.length > 0) {
      const { layout: _layout, parentChildCount: _count, ...rest } = active;
      sendSet(rest);
    }
  }, [options.pageRevision, sendSet]);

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
      const { skippedProperties = [], layout, parentChildCount } = result;
      const active: ActivePreview = {
        ...(skippedProperties.length === 0 ? current : withoutSkipped(current, skippedProperties)),
        ...(layout === undefined ? {} : { layout }),
        ...(parentChildCount === undefined ? {} : { parentChildCount }),
      };
      activeRef.current = active;
      const layoutFailures = layout?.failures.map(layoutFailureOf) ?? [];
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
        (skippedProperties.length > 0 || layout !== undefined || active.choices.length > 0);
      if (!onlySkipped) {
        activeRef.current = null;
      }
      const status: StyleRequestPreviewStatus =
        result.reason === 'detached' || result.reason === 'ambiguous' ? result.reason : 'failed';
      setState((previous) =>
        withLlm(
          {
            active: false,
            status,
            appliedCount: 0,
            failures: [...active.failures, ...layoutFailures],
            ...layoutState,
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
  }, [subscribe]);

  const getAnswers = useCallback((): LayoutAnswers => answersRef.current, []);

  return {
    state,
    getAnswers,
    apply,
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
