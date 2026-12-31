import {
  MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH,
  PostStylePreviewGenerateResponseSchema,
  STYLE_PREVIEW_PATCH_TARGETS,
  type PostStylePreviewGenerateRequest,
  type PostStylePreviewGenerateResponse,
  type StylePreviewContext,
  type StylePreviewPatchTarget,
} from '@csspicker/shared';
import { isRecord } from '../is-record';
import {
  buildChromeAiUserPrompt,
  CHROME_AI_RESPONSE_SCHEMA,
  CHROME_AI_SYSTEM_PROMPT,
} from './chrome-ai-prompt';
import { sanitizeLlmDeclarations } from './llm-declarations';

// INT-20261229-215442 FR-01 · D-07 — window.LanguageModel(Chrome 내장 AI / Prompt API) 어댑터.
// 외부 @types 패키지 없이 자체 최소 타입을 선언하고, 기본 세션 1개 + 요청별 clone()/destroy()로 격리한다.

export type ChromeAiAvailability =
  | 'no-api'
  | 'unavailable'
  | 'downloadable'
  | 'downloading'
  | 'available';

export type ChromeAiExpectedIo = {
  readonly type: 'text';
  readonly languages?: readonly string[];
};

export type ChromeAiIoOptions = {
  readonly expectedInputs?: readonly ChromeAiExpectedIo[];
  readonly expectedOutputs?: readonly ChromeAiExpectedIo[];
};

export type ChromeAiDownloadProgressEvent = {
  readonly loaded: number;
};

export type ChromeAiCreateMonitor = {
  addEventListener(
    type: 'downloadprogress',
    listener: (event: ChromeAiDownloadProgressEvent) => void,
  ): void;
};

export type ChromeAiLanguageModelPromptMessage = {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
};

export type ChromeAiLanguageModelCreateOptions = ChromeAiIoOptions & {
  readonly initialPrompts?: readonly ChromeAiLanguageModelPromptMessage[];
  readonly signal?: AbortSignal;
  readonly monitor?: (monitor: ChromeAiCreateMonitor) => void;
};

export type ChromeAiLanguageModelSession = {
  prompt(
    input: string,
    options?: {
      readonly responseConstraint?: Readonly<Record<string, unknown>>;
      readonly signal?: AbortSignal;
    },
  ): Promise<string>;
  clone(options?: { readonly signal?: AbortSignal }): Promise<ChromeAiLanguageModelSession>;
  destroy(): void;
};

export type ChromeAiLanguageModelStatic = {
  availability(options?: ChromeAiIoOptions): Promise<string>;
  create(options?: ChromeAiLanguageModelCreateOptions): Promise<ChromeAiLanguageModelSession>;
};

export type ChromeAiLanguageModelGetter = () => ChromeAiLanguageModelStatic | null;

export type ChromeAiGenerateErrorReason =
  | 'unavailable'
  | 'invalid-model-output'
  | 'no-applicable-declarations'
  | 'error';

export type ChromeAiGenerateOutcome =
  | { readonly kind: 'ok'; readonly response: PostStylePreviewGenerateResponse }
  | { readonly kind: 'aborted' }
  | { readonly kind: 'failed'; readonly reason: ChromeAiGenerateErrorReason };

export type ChromeAiPrepareOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly aborted?: boolean; readonly error: string };

export type ChromeAiOnboardingState = {
  readonly availability: ChromeAiAvailability;
  readonly checked: boolean;
  readonly progress: number | null;
  readonly error: string | null;
  readonly hidden: boolean;
  readonly promptDismissed: boolean;
  readonly prepare: () => Promise<void>;
  readonly recheck: () => Promise<void>;
  readonly setHidden: (hidden: boolean) => void;
  readonly dismissPromptPermanently: () => void;
};

export type ChromeAiClient = {
  checkAvailability(): Promise<ChromeAiAvailability>;
  prepare(options?: {
    readonly onProgress?: (loaded: number) => void;
    readonly signal?: AbortSignal;
  }): Promise<ChromeAiPrepareOutcome>;
  generate(
    request: PostStylePreviewGenerateRequest,
    signal?: AbortSignal,
  ): Promise<ChromeAiGenerateOutcome>;
  destroy(): void;
};

export type CreateChromeAiClientOptions = {
  readonly getApi?: ChromeAiLanguageModelGetter;
};

/** D-07 언어 폴백 사다리: ko+en → en → 출력 en만 → 옵션 생략 순으로 시도한다. */
const IO_CANDIDATES: readonly ChromeAiIoOptions[] = [
  {
    expectedInputs: [{ type: 'text', languages: ['ko', 'en'] }],
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
  },
  {
    expectedInputs: [{ type: 'text', languages: ['en'] }],
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
  },
  {
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
  },
  {},
];

const isLanguageModelStatic = (value: unknown): value is ChromeAiLanguageModelStatic => {
  if ((typeof value !== 'object' && typeof value !== 'function') || value === null) {
    return false;
  }
  try {
    return (
      typeof (value as { readonly availability?: unknown }).availability === 'function' &&
      typeof (value as { readonly create?: unknown }).create === 'function'
    );
  } catch {
    return false;
  }
};

/** happy-dom·타 브라우저에서 window.LanguageModel 부재 시 예외 없이 null을 반환한다. */
export const getLanguageModelApi = (
  root: unknown = globalThis,
): ChromeAiLanguageModelStatic | null => {
  if (!isRecord(root)) {
    return null;
  }
  try {
    const direct = root['LanguageModel'];
    if (isLanguageModelStatic(direct)) {
      return direct;
    }
  } catch {
    // 비표준 LanguageModel getter 예외는 미감지로 처리한다.
  }
  try {
    const win = root['window'];
    if (isRecord(win)) {
      const fromWindow = win['LanguageModel'];
      if (isLanguageModelStatic(fromWindow)) {
        return fromWindow;
      }
    }
  } catch {
    // 비표준 window/LanguageModel getter 예외는 미감지로 처리한다.
  }
  return null;
};

/** 레거시 문자열(readily·after-download)을 포함해 4개 API 상태로 정규화한다. */
export const normalizeChromeAiAvailability = (
  raw: unknown,
): Exclude<ChromeAiAvailability, 'no-api'> => {
  if (typeof raw !== 'string') {
    return 'unavailable';
  }
  const value = raw.trim().toLowerCase();
  if (value === 'available' || value === 'readily') {
    return 'available';
  }
  if (value === 'downloadable' || value === 'after-download') {
    return 'downloadable';
  }
  if (value === 'downloading') {
    return 'downloading';
  }
  return 'unavailable';
};

const createAbortError = (): Error => {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
};

const isAbortError = (_error: unknown, signal?: AbortSignal): boolean => signal?.aborted === true;

const waitWithSignal = async <T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> => {
  if (signal === undefined) {
    return promise;
  }
  if (signal.aborted) {
    promise.catch(() => undefined);
    throw createAbortError();
  }
  let onAbort: (() => void) | null = null;
  const abortPromise = new Promise<never>((_resolve, reject) => {
    onAbort = () => {
      reject(createAbortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
  promise.catch(() => undefined);
  try {
    return await Promise.race([promise, abortPromise]);
  } finally {
    if (onAbort !== null) {
      signal.removeEventListener('abort', onAbort);
    }
  }
};

const stripCodeFence = (raw: string): string => {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced?.[1]?.trim() ?? trimmed;
};

const applicableTarget = (
  raw: string,
  context: Pick<StylePreviewContext, 'parentAllowed' | 'parent' | 'childCount'>,
): StylePreviewPatchTarget | null => {
  const normalized = raw.trim().toLowerCase();
  const target = STYLE_PREVIEW_PATCH_TARGETS.find((candidate) => candidate === normalized) ?? null;
  if (target === 'parent' && (!context.parentAllowed || context.parent === null)) {
    return null;
  }
  if (target === 'children' && context.childCount === 0) {
    return null;
  }
  return target;
};

/** Chrome AI 원시 응답을 파싱·안전 필터링·공유 스키마 검증해 StylePreviewPatch 응답으로 정규화한다. */
export const parseChromeAiResponse = (
  rawText: string,
  context: Pick<StylePreviewContext, 'parentAllowed' | 'parent' | 'childCount'>,
): ChromeAiGenerateOutcome => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFence(rawText)) as unknown;
  } catch {
    return { kind: 'failed', reason: 'invalid-model-output' };
  }
  if (!isRecord(parsed) || !Array.isArray(parsed['patches'])) {
    return { kind: 'failed', reason: 'invalid-model-output' };
  }

  const merged = new Map<StylePreviewPatchTarget, Map<string, string>>();
  let received = 0;

  for (const rawPatch of parsed['patches'].slice(0, 100)) {
    if (
      !isRecord(rawPatch) ||
      typeof rawPatch['target'] !== 'string' ||
      !Array.isArray(rawPatch['declarations'])
    ) {
      return { kind: 'failed', reason: 'invalid-model-output' };
    }
    const rawDecls: { readonly property: string; readonly value: string }[] = [];
    for (const item of rawPatch['declarations'].slice(0, 500)) {
      if (
        !isRecord(item) ||
        typeof item['property'] !== 'string' ||
        typeof item['value'] !== 'string'
      ) {
        return { kind: 'failed', reason: 'invalid-model-output' };
      }
      rawDecls.push({ property: item['property'], value: item['value'] });
    }
    received += rawDecls.length;
    const target = applicableTarget(rawPatch['target'], context);
    if (target === null) {
      continue;
    }
    const sanitized = sanitizeLlmDeclarations(rawDecls);
    const bucket = merged.get(target) ?? new Map<string, string>();
    merged.set(target, bucket);
    for (const declaration of sanitized.declarations) {
      bucket.delete(declaration.property);
      bucket.set(declaration.property, declaration.value);
    }
  }

  const patches = STYLE_PREVIEW_PATCH_TARGETS.flatMap((target) => {
    const declarations = [...(merged.get(target) ?? [])]
      .slice(0, MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH)
      .map(([property, value]) => ({ property, value }));
    return declarations.length === 0 ? [] : [{ target, declarations }];
  });

  if (patches.length === 0) {
    return { kind: 'failed', reason: 'no-applicable-declarations' };
  }

  const kept = patches.reduce((sum, patch) => sum + patch.declarations.length, 0);
  const validated = PostStylePreviewGenerateResponseSchema.safeParse({
    patches,
    droppedCount: Math.max(0, received - kept),
  });
  return validated.success
    ? { kind: 'ok', response: validated.data }
    : { kind: 'failed', reason: 'invalid-model-output' };
};

export const createChromeAiClient = (
  options: CreateChromeAiClientOptions = {},
): ChromeAiClient => {
  const getApi = options.getApi ?? (() => getLanguageModelApi(globalThis));
  const clientAbortController = new AbortController();
  let baseSession: ChromeAiLanguageModelSession | null = null;
  let baseSessionPromise: Promise<ChromeAiLanguageModelSession> | null = null;
  let resolvedIo: ChromeAiIoOptions | null = null;
  let destroyed = false;

  const safeGetApi = (): ChromeAiLanguageModelStatic | null => {
    try {
      const api = getApi();
      return isLanguageModelStatic(api) ? api : null;
    } catch {
      return null;
    }
  };

  const safeDestroy = (session: ChromeAiLanguageModelSession | null): void => {
    if (session === null) {
      return;
    }
    try {
      session.destroy();
    } catch {
      // 세션 정리 예외는 상위로 전파하지 않는다.
    }
  };

  const clearBaseSession = (): void => {
    const current = baseSession;
    baseSession = null;
    safeDestroy(current);
  };

  const resolveAvailability = async (
    api: ChromeAiLanguageModelStatic,
  ): Promise<{
    readonly availability: Exclude<ChromeAiAvailability, 'no-api'>;
    readonly io: ChromeAiIoOptions | null;
  }> => {
    for (const candidate of IO_CANDIDATES) {
      try {
        const raw = await api.availability(candidate);
        const availability = normalizeChromeAiAvailability(raw);
        if (availability !== 'unavailable') {
          resolvedIo = candidate;
          return { availability, io: candidate };
        }
      } catch {
        // 옵션 미지원(예: NotSupportedError) 시 다음 폴백 후보를 시도한다.
      }
    }
    resolvedIo = null;
    return { availability: 'unavailable', io: null };
  };

  const createBaseSession = async (
    api: ChromeAiLanguageModelStatic,
    createOpts: {
      readonly onProgress?: (loaded: number) => void;
      readonly signal?: AbortSignal;
    } = {},
  ): Promise<ChromeAiLanguageModelSession> => {
    const candidates =
      resolvedIo === null
        ? IO_CANDIDATES
        : [resolvedIo, ...IO_CANDIDATES.filter((candidate) => candidate !== resolvedIo)];
    const monitor =
      createOpts.onProgress === undefined
        ? undefined
        : (mon: ChromeAiCreateMonitor): void => {
            mon.addEventListener('downloadprogress', (event) => {
              const loaded = Number.isFinite(event.loaded)
                ? Math.min(1, Math.max(0, event.loaded))
                : 0;
              createOpts.onProgress?.(loaded);
            });
          };
    let lastError: unknown;
    for (const candidate of candidates) {
      if (createOpts.signal?.aborted) {
        throw createAbortError();
      }
      try {
        const session = await api.create({
          ...candidate,
          initialPrompts: [{ role: 'system', content: CHROME_AI_SYSTEM_PROMPT }],
          ...(createOpts.signal === undefined ? {} : { signal: createOpts.signal }),
          ...(monitor === undefined ? {} : { monitor }),
        });
        resolvedIo = candidate;
        return session;
      } catch (error) {
        if (isAbortError(error, createOpts.signal)) {
          throw error;
        }
        lastError = error;
      }
    }
    throw lastError ?? new Error('Chrome AI 세션을 생성하지 못했습니다.');
  };

  const ensureBaseSession = async (
    api: ChromeAiLanguageModelStatic,
    createOpts: {
      readonly onProgress?: (loaded: number) => void;
    } = {},
  ): Promise<ChromeAiLanguageModelSession> => {
    if (baseSession !== null) {
      return baseSession;
    }
    if (baseSessionPromise !== null) {
      return baseSessionPromise;
    }
    const pending = createBaseSession(api, {
      ...createOpts,
      signal: clientAbortController.signal,
    }).then((session) => {
      if (destroyed) {
        safeDestroy(session);
        throw new Error('Chrome AI client destroyed');
      }
      baseSession = session;
      return session;
    });
    baseSessionPromise = pending;
    try {
      return await pending;
    } finally {
      if (baseSessionPromise === pending) {
        baseSessionPromise = null;
      }
    }
  };

  return {
    async checkAvailability(): Promise<ChromeAiAvailability> {
      const api = safeGetApi();
      if (api === null) {
        return 'no-api';
      }
      const { availability } = await resolveAvailability(api);
      return availability;
    },

    async prepare(prepareOptions = {}): Promise<ChromeAiPrepareOutcome> {
      const api = safeGetApi();
      if (api === null) {
        return { ok: false, error: '이 브라우저에서는 Chrome 내장 AI API를 사용할 수 없습니다.' };
      }
      const { availability } = await resolveAvailability(api);
      if (availability === 'unavailable') {
        return { ok: false, error: '이 기기에서는 Chrome 내장 AI를 실행할 수 없습니다.' };
      }
      try {
        await waitWithSignal(
          ensureBaseSession(
            api,
            prepareOptions.onProgress === undefined
              ? {}
              : { onProgress: prepareOptions.onProgress },
          ),
          prepareOptions.signal,
        );
        return { ok: true };
      } catch (error) {
        if (isAbortError(error, prepareOptions.signal)) {
          return { ok: false, aborted: true, error: '모델 준비가 취소되었습니다.' };
        }
        return {
          ok: false,
          error:
            error instanceof Error && error.message.trim() !== ''
              ? error.message
              : 'Chrome 내장 AI 모델을 준비하지 못했습니다.',
        };
      }
    },

    async generate(request, signal): Promise<ChromeAiGenerateOutcome> {
      if (signal?.aborted) {
        return { kind: 'aborted' };
      }
      const api = safeGetApi();
      if (api === null) {
        return { kind: 'failed', reason: 'unavailable' };
      }
      if (baseSession === null) {
        // downloadable/downloading 상태에서는 generate()가 모델 다운로드를 자동 트리거하지 않는다.
        const { availability } = await resolveAvailability(api);
        if (signal?.aborted) {
          return { kind: 'aborted' };
        }
        if (availability !== 'available') {
          return { kind: 'failed', reason: 'unavailable' };
        }
      }

      let base: ChromeAiLanguageModelSession;
      try {
        base = await waitWithSignal(ensureBaseSession(api), signal);
      } catch (error) {
        if (isAbortError(error, signal)) {
          return { kind: 'aborted' };
        }
        return { kind: 'failed', reason: 'error' };
      }

      let cloned: ChromeAiLanguageModelSession;
      try {
        cloned = await base.clone(signal === undefined ? undefined : { signal });
      } catch (error) {
        if (isAbortError(error, signal)) {
          return { kind: 'aborted' };
        }
        // E-07: 기본 세션 손상 시 정리 후 가용성 재확인 → 1회 재생성 재시도.
        clearBaseSession();
        const rechecked = await resolveAvailability(api);
        if (signal?.aborted) {
          return { kind: 'aborted' };
        }
        if (rechecked.availability !== 'available') {
          return { kind: 'failed', reason: 'unavailable' };
        }
        try {
          const rebuilt = await waitWithSignal(ensureBaseSession(api), signal);
          cloned = await rebuilt.clone(signal === undefined ? undefined : { signal });
        } catch (retryError) {
          if (isAbortError(retryError, signal)) {
            return { kind: 'aborted' };
          }
          clearBaseSession();
          return { kind: 'failed', reason: 'error' };
        }
      }

      try {
        if (signal?.aborted) {
          return { kind: 'aborted' };
        }
        const rawText = await cloned.prompt(buildChromeAiUserPrompt(request), {
          responseConstraint: CHROME_AI_RESPONSE_SCHEMA,
          ...(signal === undefined ? {} : { signal }),
        });
        if (signal?.aborted) {
          return { kind: 'aborted' };
        }
        return parseChromeAiResponse(rawText, request.context);
      } catch (error) {
        if (isAbortError(error, signal)) {
          return { kind: 'aborted' };
        }
        return { kind: 'failed', reason: 'error' };
      } finally {
        safeDestroy(cloned);
      }
    },

    destroy(): void {
      destroyed = true;
      clientAbortController.abort();
      clearBaseSession();
    },
  };
};
