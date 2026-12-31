import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH } from '@csspicker/shared';
import type {
  DocumentTarget,
  LlmProviderId,
  PseudoState,
  StylePreviewPatch,
} from '@csspicker/shared';
import type { DaemonAdapter, GenerateStylePreviewOutcome } from '../edit-store/daemon-adapter';
import { confirmedDeclarationsOf } from '../edit-store/confirmed-patch';
import { isRecord } from '../is-record';
import {
  mergeLayoutIntents,
  type LayoutAnswers,
  type LayoutIntent,
} from '../layout/layout-intent';
import { LAYOUT_BLOCKED_HINT, type LayoutFailure } from '../layout/resolve-layout';
import { confirmedLayoutOf } from '../layout/resolve-self-layout';
import { defaultTimers, type TimerApi } from '../messages/runtime';
import { parseInlineStylePreviewResult, parseStylePreviewContextResult } from '../messages/schemas';
import {
  FEATURE_MESSAGE_TYPES,
  type InlineStyleLayoutResult,
  type PreviewTargets,
  type SavedLayout,
  type StylePreviewContextResultPayload,
} from '../messages/types';
import {
  createChromeAiClient,
  getLanguageModelApi,
  type ChromeAiAvailability,
  type ChromeAiClient,
  type ChromeAiLanguageModelGetter,
  type ChromeAiOnboardingState,
} from './chrome-ai';
import {
  sanitizeLlmDeclarations,
  withoutLocallyCovered,
  type StyleDeclarationLike,
} from './llm-declarations';
import {
  parseStyleRequest,
  type ParsedStyleDeclaration,
  type StyleRequestAiSource,
  type StyleRequestFailure,
  type StyleRequestLlmFailureReason,
  type StyleRequestLlmState,
  type StyleRequestParseResult,
  type StyleRequestPreviewState,
  type StyleRequestPreviewStatus,
} from './parse-style-request';

// INT-20261229-215442 FR-02·FR-03 — 3단계 폴백 체인(CSS 직입력 → Chrome 내장 AI → 데몬 외부 LLM → 원문 전달)
// 및 LayoutControls 버튼 컨트롤 통합 미리보기 훅.

export const STYLE_REQUEST_DEBOUNCE_MS = 700;
export const CHROME_AI_ONBOARDING_HIDDEN_KEY = 'csspicker.chromeAiOnboardingHidden';
export const CHROME_AI_PROMPT_DISMISSED_KEY = 'csspicker.chromeAiPromptDismissed';

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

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
  /** 편집 중인 항목의 상태. 기본 상태가 아니면 배치를 바꿀 수 없다. */
  readonly itemState?: PseudoState;
  /** 확정한 편집의 미리보기가 바뀔 때마다 달라지는 값. 배치는 화면을 읽어 정하므로 다시 계산한다. */
  readonly pageRevision?: string;
  /** 미지정이면 데몬 외부 LLM 폴백을 생략한다. */
  readonly daemon?: Pick<DaemonAdapter, 'getStylePreviewConfig' | 'generateStylePreview'>;
  readonly timers?: TimerApi;
  /** 테스트·임베드 DI용 Chrome 내장 AI API 조회 함수. */
  readonly getLanguageModel?: ChromeAiLanguageModelGetter;
  /** 테스트 DI용 localStorage 대체 객체. */
  readonly storage?: StorageLike | null;
};

export type StyleRequestPreviewController = {
  readonly state: StyleRequestPreviewState | null;
  readonly chromeAi: ChromeAiOnboardingState;
  /** 디바운스 없이 즉시 적용한다(Enter·버튼). */
  apply(value: string): void;
  /** 입력이 멈춘 뒤 실행하도록 예약한다(700ms 디바운스). */
  schedule(value: string): void;
  /** 데몬 외부 LLM 폴백을 사용자가 버튼으로 1회 요청한다. */
  requestAi(value: string): void;
  /** 배치 컨트롤 조작 1회. 입력해 둔 문장과 함께 바로 적용한다. */
  applyLayout(...intents: readonly LayoutIntent[]): void;
  /** 물어본 것에 답하고 다시 적용한다. */
  choose(answer: LayoutAnswers): void;
  /** 지금까지 고른 답. 배치 컨트롤 상태를 읽을 때 함께 쓴다. */
  getAnswers(): LayoutAnswers;
  /** 지금 화면에 보이는 확정 전 값. AI 값 뒤에 직접 적은 값을 둔다. */
  getShown(changeId: string): readonly ParsedStyleDeclaration[];
  /** 컨트롤로 정한 배치만 지운다. */
  resetLayout(): void;
  cancel(): void;
  /** 새 문장을 먼저 보여 주기만 했거나 활성 미리보기가 없으면 false, 실제 확정하면 true. */
  confirm(): boolean;
  clearActive(): void;
};

type ActiveLlm = {
  readonly source: StyleRequestAiSource;
  readonly provider: LlmProviderId | null;
  readonly received: readonly StylePreviewPatch[];
  readonly patches: readonly StylePreviewPatch[];
  readonly self: readonly ParsedStyleDeclaration[];
  readonly parent: readonly StyleDeclarationLike[];
  readonly droppedCount: number;
};

type ActivePreview = {
  readonly text: string;
  readonly changeId: string;
  readonly requestSeq: number;
  readonly declarations: readonly ParsedStyleDeclaration[];
  readonly failures: readonly StyleRequestFailure[];
  readonly intents: readonly LayoutIntent[];
  readonly llm?: ActiveLlm;
  readonly layout?: InlineStyleLayoutResult;
  readonly parentChildCount?: number;
};

type PendingContext = {
  readonly changeId: string;
  readonly requestSeq: number;
  readonly resolve: (payload: StylePreviewContextResultPayload | null) => void;
};

type AiRun = {
  readonly value: string;
  readonly parsed: StyleRequestParseResult;
  readonly intents: readonly LayoutIntent[];
  readonly changeId: string;
  readonly requestSeq: number;
};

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

const readDefaultStorage = (): StorageLike | null => {
  try {
    return typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? (globalThis.localStorage ?? null)
      : null;
  } catch {
    return null;
  }
};

const readOnboardingHidden = (storage: StorageLike | null | undefined): boolean => {
  try {
    const resolved = storage === undefined ? readDefaultStorage() : storage;
    return resolved?.getItem(CHROME_AI_ONBOARDING_HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
};

const writeOnboardingHidden = (storage: StorageLike | null | undefined, hidden: boolean): void => {
  try {
    const resolved = storage === undefined ? readDefaultStorage() : storage;
    resolved?.setItem(CHROME_AI_ONBOARDING_HIDDEN_KEY, hidden ? '1' : '0');
  } catch {
    // E-09: iframe/sandbox 등에서 localStorage 쓰기 거부 시 메모리 상태만 유지한다.
  }
};

const readPromptDismissed = (storage: StorageLike | null | undefined): boolean => {
  try {
    const resolved = storage === undefined ? readDefaultStorage() : storage;
    return resolved?.getItem(CHROME_AI_PROMPT_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
};

const writePromptDismissed = (
  storage: StorageLike | null | undefined,
  dismissed: boolean,
): void => {
  try {
    const resolved = storage === undefined ? readDefaultStorage() : storage;
    resolved?.setItem(CHROME_AI_PROMPT_DISMISSED_KEY, dismissed ? '1' : '0');
  } catch {
    // iframe/sandbox 등에서 localStorage 쓰기 거부 시 메모리 상태만 유지한다.
  }
};

const withLlm = (
  state: StyleRequestPreviewState | null,
  llm: StyleRequestLlmState | undefined,
): StyleRequestPreviewState | null => {
  if (state === null) {
    return llm === undefined ? null : { ...EMPTY_STATE, llm };
  }
  const { llm: _previous, ...rest } = state;
  return llm === undefined ? rest : { ...rest, llm };
};

const withoutGenerating = (
  state: StyleRequestPreviewState | null,
): StyleRequestPreviewState | null =>
  state?.llm?.phase !== 'generating' ? state : state.active ? withLlm(state, undefined) : null;

const layoutFailureOf = ({ source, hint }: LayoutFailure): StyleRequestFailure => ({
  input: source,
  reason: 'unresolved-value',
  deferredToAgent: true,
  hint,
});

const isAiCandidate = (failure: StyleRequestFailure): boolean =>
  failure.reason === 'unresolved-value' && failure.deferredToAgent;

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

const llmValuesOf = (
  received: readonly StylePreviewPatch[],
  local: readonly ParsedStyleDeclaration[],
  sourceText: string,
): Pick<ActiveLlm, 'received' | 'patches' | 'self' | 'parent'> => {
  const patches: StylePreviewPatch[] = [];
  const self: ParsedStyleDeclaration[] = [];
  const parent: StyleDeclarationLike[] = [];
  for (const patch of received) {
    const declarations =
      patch.target === 'self'
        ? withoutLocallyCovered(patch.declarations, local)
        : patch.declarations;
    if (declarations.length === 0) {
      continue;
    }
    patches.push({ target: patch.target, declarations: [...declarations] });
    if (patch.target === 'self') {
      for (const declaration of declarations) {
        self.push({
          property: declaration.property,
          value: declaration.value,
          source: sourceText,
        });
      }
    } else if (patch.target === 'parent') {
      parent.push(...declarations);
    }
  }
  return { received, patches, self, parent };
};

export const useStyleRequestPreview = (
  options: UseStyleRequestPreviewOptions,
): StyleRequestPreviewController => {
  const [state, setState] = useState<StyleRequestPreviewState | null>(null);
  const [isUnsaved, setIsUnsaved] = useState(false);

  const [chromeAiAvailability, setChromeAiAvailability] = useState<ChromeAiAvailability>('no-api');
  const chromeAiAvailabilityRef = useRef<ChromeAiAvailability>('no-api');
  const [chromeAiChecked, setChromeAiChecked] = useState(false);
  const [chromeAiProgress, setChromeAiProgress] = useState<number | null>(null);
  const [chromeAiError, setChromeAiError] = useState<string | null>(null);
  const [chromeAiHidden, setChromeAiHidden] = useState<boolean>(() =>
    readOnboardingHidden(options.storage),
  );
  const [chromeAiPromptDismissed, setChromeAiPromptDismissed] = useState<boolean>(() =>
    readPromptDismissed(options.storage),
  );
  const preparingRef = useRef(false);

  const activeRef = useRef<ActivePreview | null>(null);
  const optionsRef = useRef(options);
  const lastChangeIdRef = useRef(options.changeId);
  const requestSeqRef = useRef(0);
  const timerRef = useRef<{ readonly timers: TimerApi; readonly handle: unknown } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const pendingContextRef = useRef<PendingContext | null>(null);
  const aiValueRef = useRef<string | null>(null);
  const valueRef = useRef('');
  const controlsRef = useRef<readonly LayoutIntent[]>([]);
  const answersRef = useRef<LayoutAnswers>({});

  const chromeAiClientRef = useRef<ChromeAiClient | null>(null);
  const getChromeAiClient = useCallback((): ChromeAiClient => {
    if (chromeAiClientRef.current === null) {
      chromeAiClientRef.current = createChromeAiClient({
        getApi: () =>
          (optionsRef.current.getLanguageModel ?? (() => getLanguageModelApi(globalThis)))(),
      });
    }
    return chromeAiClientRef.current;
  }, []);

  useEffect(() => {
    optionsRef.current = options;
  });

  const updateAvailability = useCallback((next: ChromeAiAvailability): void => {
    chromeAiAvailabilityRef.current = next;
    setChromeAiAvailability(next);
  }, []);

  const recheckChromeAi = useCallback(async (): Promise<void> => {
    setChromeAiError(null);
    let next: ChromeAiAvailability = 'no-api';
    try {
      next = await getChromeAiClient().checkAvailability();
    } catch {
      next = 'no-api';
    }
    updateAvailability(next);
    setChromeAiChecked(true);
    if (next !== 'downloading') {
      setChromeAiProgress(null);
    }
  }, [getChromeAiClient, updateAvailability]);

  useEffect(() => {
    let active = true;
    void getChromeAiClient()
      .checkAvailability()
      .then(
        (next) => {
          if (!active) {
            return;
          }
          updateAvailability(next);
          setChromeAiChecked(true);
        },
        () => {
          if (!active) {
            return;
          }
          updateAvailability('no-api');
          setChromeAiChecked(true);
        },
      );
    return () => {
      active = false;
    };
  }, [getChromeAiClient, updateAvailability]);

  const cancelTimer = useCallback((): void => {
    const pending = timerRef.current;
    if (pending !== null) {
      pending.timers.clearTimeout(pending.handle);
      timerRef.current = null;
    }
  }, []);

  const invalidate = useCallback((): void => {
    cancelTimer();
    const controller = abortRef.current;
    if (controller !== null) {
      abortRef.current = null;
      controller.abort();
      setState(withoutGenerating);
    }
    const pendingContext = pendingContextRef.current;
    if (pendingContext !== null) {
      pendingContextRef.current = null;
      pendingContext.resolve(null);
    }
    aiValueRef.current = null;
    requestSeqRef.current += 1;
  }, [cancelTimer]);

  const sendClear = useCallback((changeId?: string): void => {
    const { sendMessage, tabId, frameId } = optionsRef.current;
    sendMessage({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      tabId,
      frameId,
      payload: changeId === undefined ? { tabId } : { tabId, changeId },
    });
  }, []);

  const releaseActive = useCallback((): void => {
    const active = activeRef.current;
    if (active === null) {
      return;
    }
    activeRef.current = null;
    sendClear(active.changeId);
  }, [sendClear]);

  const forgetInput = useCallback((): void => {
    valueRef.current = '';
    controlsRef.current = [];
  }, []);

  const dispatchForTarget = useCallback(
    (type: string, changeId: string, payload: Readonly<Record<string, unknown>>): boolean => {
      const { targets, documentTarget, sendMessage, tabId, frameId } = optionsRef.current;
      if (targets === undefined) {
        return false;
      }
      sendMessage({
        type,
        tabId,
        frameId,
        payload: {
          tabId,
          changeId,
          targets,
          ...(documentTarget === undefined ? {} : { documentTarget }),
          ...payload,
        },
      });
      return true;
    },
    [],
  );

  const sendSet = useCallback(
    (next: ActivePreview): void => {
      activeRef.current = next;
      const { saved } = optionsRef.current;
      dispatchForTarget(FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET, next.changeId, {
        requestSeq: next.requestSeq,
        declarations: next.declarations.map(({ property, value }) => ({ property, value })),
        ...(next.llm === undefined ? {} : { llmPatches: next.llm.patches }),
        ...(next.intents.length === 0
          ? {}
          : { intents: next.intents, answers: answersRef.current }),
        ...(saved === undefined ? {} : { saved }),
      });
    },
    [dispatchForTarget],
  );

  const requestContext = useCallback(
    (changeId: string, requestSeq: number): Promise<StylePreviewContextResultPayload | null> =>
      new Promise((resolve) => {
        pendingContextRef.current?.resolve(null);
        const pending: PendingContext = { changeId, requestSeq, resolve };
        pendingContextRef.current = pending;
        const sent = dispatchForTarget(
          FEATURE_MESSAGE_TYPES.STYLE_PREVIEW_CONTEXT_REQUEST,
          changeId,
          { requestSeq },
        );
        if (!sent && pendingContextRef.current === pending) {
          pendingContextRef.current = null;
          resolve(null);
        }
      }),
    [dispatchForTarget],
  );

  const checkDaemonFallback = useCallback(
    async (
      signal: AbortSignal,
      isStale: () => boolean,
      chromeFailureReason?: StyleRequestLlmFailureReason,
    ): Promise<void> => {
      const { daemon } = optionsRef.current;
      const setLlm = (llm: StyleRequestLlmState | undefined): void =>
        setState((previous) => withLlm(previous, llm));

      if (daemon === undefined) {
        if (chromeFailureReason !== undefined) {
          setLlm({ source: 'chrome-ai', phase: 'failed', reason: chromeFailureReason });
        }
        return;
      }

      const lookup = await daemon.getStylePreviewConfig(signal);
      if (isStale()) {
        return;
      }
      if (lookup.kind !== 'ok') {
        if (chromeFailureReason !== undefined) {
          setLlm({ source: 'chrome-ai', phase: 'failed', reason: chromeFailureReason });
        }
        return;
      }
      if (lookup.config.configured) {
        setLlm({
          source: 'daemon-llm',
          phase: 'available',
          provider: lookup.config.provider,
          ...(chromeFailureReason === undefined ? {} : { reason: chromeFailureReason }),
        });
        return;
      }
      if (chromeFailureReason !== undefined) {
        setLlm({ source: 'chrome-ai', phase: 'failed', reason: chromeFailureReason });
      } else {
        setLlm({ source: 'daemon-llm', phase: 'not-configured' });
      }
    },
    [],
  );

  const runChromeAi = useCallback(
    async (run: AiRun, controller: AbortController): Promise<void> => {
      const { signal } = controller;
      const isStale = (): boolean =>
        signal.aborted ||
        requestSeqRef.current !== run.requestSeq ||
        optionsRef.current.changeId !== run.changeId;
      const setLlm = (llm: StyleRequestLlmState | undefined): void =>
        setState((previous) => withLlm(previous, llm));

      aiValueRef.current = run.value.trim();
      setLlm({ source: 'chrome-ai', phase: 'generating' });

      const collected = await requestContext(run.changeId, run.requestSeq);
      if (collected === null || isStale()) {
        return;
      }
      if (!collected.ok) {
        aiValueRef.current = null;
        releaseActive();
        setState({
          active: false,
          status: collected.reason === 'unsupported-target' ? 'failed' : collected.reason,
          appliedCount: 0,
          failures: run.parsed.failures,
        });
        return;
      }

      const appliedDeclarations = [
        ...run.parsed.declarations,
        ...(activeRef.current?.layout?.declarations ?? []),
      ]
        .slice(0, MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH)
        .map(({ property, value }) => ({ property, value }));

      const outcome = await getChromeAiClient().generate(
        {
          request: run.parsed.aiText ?? run.value.trim(),
          appliedDeclarations,
          context: collected.context,
        },
        signal,
      );
      if (isStale()) {
        return;
      }
      if (outcome.kind === 'aborted') {
        aiValueRef.current = null;
        setState(withoutGenerating);
        return;
      }
      if (outcome.kind !== 'ok') {
        aiValueRef.current = null;
        await checkDaemonFallback(signal, isStale, outcome.reason);
        return;
      }

      let droppedCount = outcome.response.droppedCount;
      const received: StylePreviewPatch[] = [];
      for (const patch of outcome.response.patches) {
        const sanitized = sanitizeLlmDeclarations(patch.declarations);
        droppedCount += sanitized.droppedCount;
        received.push({ target: patch.target, declarations: [...sanitized.declarations] });
      }
      const values = llmValuesOf(received, run.parsed.declarations, run.value.trim());
      if (values.patches.length === 0) {
        aiValueRef.current = null;
        await checkDaemonFallback(signal, isStale, 'no-applicable-declarations');
        return;
      }

      sendSet({
        text: run.value.trim(),
        changeId: run.changeId,
        requestSeq: run.requestSeq,
        declarations: run.parsed.declarations,
        failures: run.parsed.failures,
        intents: run.intents,
        llm: { source: 'chrome-ai', provider: null, ...values, droppedCount },
      });
    },
    [checkDaemonFallback, getChromeAiClient, releaseActive, requestContext, sendSet],
  );

  const runDaemonLlm = useCallback(
    async (run: AiRun, controller: AbortController): Promise<void> => {
      const { daemon } = optionsRef.current;
      if (daemon === undefined) {
        return;
      }
      const { signal } = controller;
      const isStale = (): boolean =>
        signal.aborted ||
        requestSeqRef.current !== run.requestSeq ||
        optionsRef.current.changeId !== run.changeId;
      const setLlm = (llm: StyleRequestLlmState | undefined): void =>
        setState((previous) => withLlm(previous, llm));

      const lookup = await daemon.getStylePreviewConfig(signal);
      if (isStale()) {
        return;
      }
      if (lookup.kind !== 'ok') {
        setLlm(
          lookup.kind !== 'aborted'
            ? { source: 'daemon-llm', phase: 'failed', reason: lookup.kind }
            : undefined,
        );
        return;
      }
      if (!lookup.config.configured) {
        setLlm({ source: 'daemon-llm', phase: 'not-configured' });
        return;
      }
      const provider = lookup.config.provider;

      const collected = await requestContext(run.changeId, run.requestSeq);
      if (collected === null || isStale()) {
        return;
      }
      if (!collected.ok) {
        releaseActive();
        setState({
          active: false,
          status: collected.reason === 'unsupported-target' ? 'failed' : collected.reason,
          appliedCount: 0,
          failures: run.parsed.failures,
        });
        return;
      }

      setLlm({ source: 'daemon-llm', phase: 'generating', provider });
      const appliedDeclarations = [
        ...run.parsed.declarations,
        ...(activeRef.current?.layout?.declarations ?? []),
      ]
        .slice(0, MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH)
        .map(({ property, value }) => ({ property, value }));

      const outcome = await daemon.generateStylePreview(
        {
          request: run.parsed.aiText ?? run.value.trim(),
          appliedDeclarations,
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
          setLlm({ source: 'daemon-llm', phase: 'not-configured' });
          return;
        }
        setLlm({ source: 'daemon-llm', phase: 'failed', reason, provider });
        return;
      }

      let droppedCount = outcome.response.droppedCount;
      const received: StylePreviewPatch[] = [];
      for (const patch of outcome.response.patches) {
        const sanitized = sanitizeLlmDeclarations(patch.declarations);
        droppedCount += sanitized.droppedCount;
        received.push({ target: patch.target, declarations: [...sanitized.declarations] });
      }
      const values = llmValuesOf(received, run.parsed.declarations, run.value.trim());
      if (values.patches.length === 0) {
        setLlm({
          source: 'daemon-llm',
          phase: 'failed',
          reason: 'no-applicable-declarations',
          provider,
        });
        return;
      }

      sendSet({
        text: run.value.trim(),
        changeId: run.changeId,
        requestSeq: run.requestSeq,
        declarations: run.parsed.declarations,
        failures: run.parsed.failures,
        intents: run.intents,
        llm: { source: 'daemon-llm', provider, ...values, droppedCount },
      });
    },
    [releaseActive, requestContext, sendSet],
  );

  const startAutoAi = useCallback(
    async (run: AiRun): Promise<void> => {
      const controller = new AbortController();
      abortRef.current = controller;
      const isStale = (): boolean =>
        controller.signal.aborted ||
        requestSeqRef.current !== run.requestSeq ||
        optionsRef.current.changeId !== run.changeId;

      if (chromeAiAvailabilityRef.current === 'available') {
        await runChromeAi(run, controller);
      } else {
        await checkDaemonFallback(controller.signal, isStale);
      }

      if (abortRef.current === controller) {
        abortRef.current = null;
        if (activeRef.current?.llm === undefined) {
          aiValueRef.current = null;
        }
      }
    },
    [checkDaemonFallback, runChromeAi],
  );

  const startDaemonAi = useCallback(
    async (run: AiRun): Promise<void> => {
      const controller = new AbortController();
      abortRef.current = controller;
      await runDaemonLlm(run, controller);
      if (abortRef.current === controller) {
        abortRef.current = null;
        if (activeRef.current?.llm === undefined) {
          aiValueRef.current = null;
        }
      }
    },
    [runDaemonLlm],
  );

  const runLocal = useCallback(
    (value: string, isLayoutOnly = false): AiRun | null => {
      const text = value.trim();
      valueRef.current = value;
      const isSameAi = text.length > 0 && text === aiValueRef.current;
      if (isSameAi && !isLayoutOnly) {
        return null;
      }

      const { changeId, targets, itemState = 'default' } = optionsRef.current;
      const parsed = parseStyleRequest(value);
      const layoutBlocked = itemState !== 'default';
      const intents = layoutBlocked ? [] : controlsRef.current;

      const previousLlm = isSameAi ? activeRef.current?.llm : undefined;
      const llm =
        previousLlm === undefined
          ? undefined
          : { ...previousLlm, ...llmValuesOf(previousLlm.received, parsed.declarations, text) };

      invalidate();
      if (llm !== undefined) {
        aiValueRef.current = text;
      }

      if (text.length === 0 && intents.length === 0) {
        releaseActive();
        setState(null);
        return null;
      }

      const requestSeq = requestSeqRef.current;
      const hasAiText =
        llm === undefined &&
        parsed.aiText !== undefined &&
        parsed.aiText.length > 0 &&
        changeId !== null &&
        targets !== undefined;

      const showLocal = (next: StyleRequestPreviewState): void =>
        setState((previous) =>
          hasAiText &&
          previous?.llm !== undefined &&
          (previous.llm.phase === 'not-configured' || previous.llm.phase === 'available')
            ? withLlm(next, previous.llm)
            : next,
        );

      const hasImmediateWork =
        parsed.declarations.length > 0 || intents.length > 0 || llm !== undefined;

      if (!hasImmediateWork) {
        const previous = activeRef.current;
        activeRef.current = null;
        sendClear(previous?.changeId);
        showLocal({
          active: false,
          status: 'failed',
          appliedCount: 0,
          failures: parsed.failures,
        });
      } else {
        if (changeId === null || targets === undefined) {
          return null;
        }
        showLocal({
          active: true,
          status: parsed.failures.length > 0 ? 'partial' : 'applied',
          appliedCount: parsed.declarations.length,
          failures: parsed.failures,
        });
        sendSet({
          text,
          changeId,
          requestSeq,
          declarations: parsed.declarations,
          failures: parsed.failures,
          intents,
          ...(llm === undefined ? {} : { llm }),
        });
        if (activeRef.current === null) {
          return null;
        }
      }

      return hasAiText && changeId !== null
        ? { value, parsed, intents, changeId, requestSeq }
        : null;
    },
    [invalidate, releaseActive, sendClear, sendSet],
  );

  const apply = useCallback(
    (value: string, isLayoutOnly = false): void => {
      const run = runLocal(value, isLayoutOnly);
      if (run !== null) {
        void startAutoAi(run);
      }
    },
    [runLocal, startAutoAi],
  );

  const prepareChromeAi = useCallback(async (): Promise<void> => {
    if (preparingRef.current) {
      return;
    }
    preparingRef.current = true;
    setChromeAiError(null);
    updateAvailability('downloading');
    setChromeAiProgress(0);
    try {
      const outcome = await getChromeAiClient().prepare({
        onProgress: (loaded) => {
          setChromeAiProgress(loaded);
        },
      });
      if (outcome.ok) {
        updateAvailability('available');
        setChromeAiProgress(null);
        setChromeAiError(null);
        const pendingValue = valueRef.current;
        if (
          pendingValue.trim().length > 0 &&
          parseStyleRequest(pendingValue).aiText !== undefined
        ) {
          aiValueRef.current = null;
          apply(pendingValue);
        }
      } else {
        let next: ChromeAiAvailability = 'downloadable';
        try {
          next = await getChromeAiClient().checkAvailability();
        } catch {
          next = 'unavailable';
        }
        updateAvailability(next === 'downloading' ? 'downloadable' : next);
        setChromeAiProgress(null);
        setChromeAiError(outcome.aborted ? null : outcome.error);
      }
    } finally {
      preparingRef.current = false;
    }
  }, [apply, getChromeAiClient, updateAvailability]);

  const setHidden = useCallback((hidden: boolean): void => {
    setChromeAiHidden(hidden);
    writeOnboardingHidden(optionsRef.current.storage, hidden);
  }, []);

  const dismissPromptPermanently = useCallback((): void => {
    setChromeAiPromptDismissed(true);
    writePromptDismissed(optionsRef.current.storage, true);
  }, []);

  const requestAi = useCallback(
    (value: string): void => {
      const run = runLocal(value);
      if (run === null) {
        return;
      }
      aiValueRef.current = value.trim();
      const provider = state?.llm?.provider ?? null;
      setState((previous) =>
        withLlm(previous, { source: 'daemon-llm', phase: 'generating', provider }),
      );
      void startDaemonAi(run);
    },
    [runLocal, startDaemonAi, state?.llm?.provider],
  );

  const clearPreview = useCallback((): void => {
    invalidate();
    forgetInput();
    releaseActive();
    setState(null);
    setIsUnsaved(false);
  }, [forgetInput, invalidate, releaseActive]);

  const applyLayout = useCallback(
    (...intents: readonly LayoutIntent[]): void => {
      controlsRef.current = mergeLayoutIntents(controlsRef.current, intents);
      apply(valueRef.current, true);
    },
    [apply],
  );

  const choose = useCallback(
    (answer: LayoutAnswers): void => {
      answersRef.current = { ...answersRef.current, ...answer };
      apply(valueRef.current, true);
    },
    [apply],
  );

  const resetLayout = useCallback((): void => {
    const hadControls = controlsRef.current.length > 0;
    controlsRef.current = [];
    if (valueRef.current.trim().length === 0) {
      clearPreview();
    } else if (hadControls) {
      apply(valueRef.current, true);
    }
  }, [apply, clearPreview]);

  const schedule = useCallback(
    (value: string): void => {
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
      }
      valueRef.current = value;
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
    [apply, clearPreview, invalidate],
  );

  const cancel = useCallback((): void => {
    invalidate();
    forgetInput();
    const current = optionsRef.current;
    const active = activeRef.current;
    activeRef.current = null;
    sendClear(active?.changeId ?? current.changeId ?? undefined);
    setState(null);
    setIsUnsaved(false);
  }, [forgetInput, invalidate, sendClear]);

  const confirm = useCallback((): boolean => {
    const active = activeRef.current;
    if (timerRef.current !== null && active?.text !== valueRef.current.trim()) {
      setIsUnsaved(true);
      apply(valueRef.current);
      return false;
    }
    if (active === null) {
      return false;
    }
    const { llm, parentChildCount } = active;
    const layoutBlocked = (optionsRef.current.itemState ?? 'default') !== 'default';
    const layout = layoutBlocked ? undefined : active.layout;
    const blocked = layoutBlocked ? active.intents.map(({ source }) => source) : [];
    if (layoutBlocked && (llm?.parent.length ?? 0) > 0) {
      blocked.push(valueRef.current.trim());
    }
    const parentLayout = confirmedLayoutOf(layout?.parentDeclarations ?? []);
    const declarations: readonly ParsedStyleDeclaration[] = confirmedDeclarationsOf(
      active.declarations,
      layout?.declarations,
      llm?.self,
    );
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
      optionsRef.current.onConfirmDeclarations(active.changeId, declarations, {
        declarations: parent,
        affectedCount: parentChildCount,
      });
    } else if (declarations.length > 0) {
      optionsRef.current.onConfirmDeclarations(active.changeId, declarations);
    }
    return true;
  }, [apply, forgetInput, invalidate, sendClear]);

  const clearActive = useCallback((): void => {
    clearPreview();
  }, [clearPreview]);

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
    if (active !== null && active.intents.length > 0) {
      const { layout: _layout, parentChildCount: _count, ...rest } = active;
      sendSet(rest);
    }
  }, [options.pageRevision, sendSet]);

  const itemState = options.itemState ?? 'default';
  const lastItemStateRef = useRef(itemState);
  useEffect(() => {
    if (lastItemStateRef.current === itemState) {
      return;
    }
    lastItemStateRef.current = itemState;
    if (controlsRef.current.length > 0) {
      apply(valueRef.current, true);
    }
  }, [apply, itemState]);

  useEffect(
    () => () => {
      invalidate();
      releaseActive();
      chromeAiClientRef.current?.destroy();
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
      const { parentChildCount } = result;
      const active: ActivePreview = {
        ...current,
        ...(result.layout === undefined ? {} : { layout: result.layout }),
        ...(parentChildCount === undefined ? {} : { parentChildCount }),
      };
      activeRef.current = active;

      const layout =
        result.layout === undefined ? undefined : { ...EMPTY_LAYOUT, ...result.layout };
      const layoutFailures = (result.layout?.failures ?? []).map(layoutFailureOf);
      const layoutState = {
        ...(layout === undefined ? {} : { layout }),
        ...(parentChildCount === undefined ? {} : { parentChildCount }),
      };
      const llmSource = active.llm?.source ?? 'daemon-llm';
      const provider = active.llm?.provider ?? null;
      const llmFailed: StyleRequestLlmState = {
        source: llmSource,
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
        const failures = [
          ...(llmApplied
            ? active.failures.filter((failure) => !isAiCandidate(failure))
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
            },
            active.llm === undefined
              ? previous?.llm
              : llmApplied
                ? {
                    source: llmSource,
                    phase: 'applied',
                    counts: { ...llm, droppedCount },
                    provider,
                  }
                : llmFailed,
          ),
        );
        return;
      }

      if (active.llm !== undefined) {
        aiValueRef.current = null;
      }
      const onlyLayoutAsk = result.reason === 'nothing-applied' && layout !== undefined;
      if (!onlyLayoutAsk) {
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
            : onlyLayoutAsk
              ? previous?.llm
              : undefined,
        ),
      );
    });
    return unsubscribe;
  }, [subscribe]);

  const getAnswers = useCallback((): LayoutAnswers => answersRef.current, []);
  const getShown = useCallback((changeId: string): readonly ParsedStyleDeclaration[] => {
    const active = activeRef.current;
    return active?.changeId !== changeId ? [] : [...(active.llm?.self ?? []), ...active.declarations];
  }, []);

  const shownState = useMemo(
    () => (isUnsaved ? { ...(state ?? EMPTY_STATE), isUnsaved } : state),
    [isUnsaved, state],
  );

  const chromeAi = useMemo<ChromeAiOnboardingState>(
    () => ({
      availability: chromeAiAvailability,
      checked: chromeAiChecked,
      progress: chromeAiProgress,
      error: chromeAiError,
      hidden: chromeAiHidden,
      promptDismissed: chromeAiPromptDismissed,
      prepare: prepareChromeAi,
      recheck: recheckChromeAi,
      setHidden,
      dismissPromptPermanently,
    }),
    [
      chromeAiAvailability,
      chromeAiChecked,
      chromeAiProgress,
      chromeAiError,
      chromeAiHidden,
      chromeAiPromptDismissed,
      prepareChromeAi,
      recheckChromeAi,
      setHidden,
      dismissPromptPermanently,
    ],
  );

  return {
    state: shownState,
    chromeAi,
    getAnswers,
    getShown,
    apply,
    schedule,
    requestAi,
    applyLayout,
    choose,
    resetLayout,
    cancel,
    confirm,
    clearActive,
  };
};
