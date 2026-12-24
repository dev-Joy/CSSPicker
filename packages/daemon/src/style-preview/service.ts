import { z } from 'zod';
import {
  MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH,
  PostStylePreviewGenerateResponseSchema,
  STYLE_PREVIEW_MAX_CONCURRENT,
  STYLE_PREVIEW_MAX_PER_MINUTE,
  STYLE_PREVIEW_PATCH_TARGETS,
  STYLE_PREVIEW_UPSTREAM_TIMEOUT_MS,
  validateStylePreviewDeclaration,
  type GetStylePreviewConfigResponse,
  type LlmProviderId,
  type PostStylePreviewGenerateRequest,
  type PostStylePreviewGenerateResponse,
  type StylePreviewContext,
  type StylePreviewErrorCode,
  type StylePreviewPatchTarget,
} from '@csspicker/shared';
import { CONCURRENCY_RETRY_AFTER_MS, createInFlightLimiter } from '../http/in-flight-limiter.js';
import type { Logger } from '../logger.js';
import type { LogTimers } from '../runner/log-stream.js';
import type { LlmActiveConfig, LlmConfigStore } from './llm-config-store.js';
import { buildStylePreviewPrompt } from './prompt.js';
import {
  LLM_PROVIDER_ADAPTERS,
  STYLE_PREVIEW_JSON_SCHEMA,
  type LlmProviderAdapter,
} from './provider.js';

// INT-20261224-123630 FR-7·FR-9·FR-10 — 활성 회사 1곳만 호출하고 결과를 검증·정리한다(재시도·회사 전환 없음).

export type LlmFetchFn = (
  input: string,
  init: {
    readonly method: 'POST';
    readonly headers: Readonly<Record<string, string>>;
    readonly body: string;
    readonly redirect: 'error';
    readonly signal: AbortSignal;
  },
) => Promise<Response>;

export type GenerateStylePreviewResult =
  | { readonly kind: 'ok'; readonly response: PostStylePreviewGenerateResponse }
  | { readonly kind: 'error'; readonly code: StylePreviewErrorCode }
  | {
      readonly kind: 'limited';
      readonly reason: 'concurrency-limit' | 'rate-limit';
      readonly retryAfterMs: number;
    }
  | { readonly kind: 'aborted' };

export type StylePreviewService = {
  generate(
    request: PostStylePreviewGenerateRequest,
    signal: AbortSignal,
  ): Promise<GenerateStylePreviewResult>;
  config(): Promise<GetStylePreviewConfigResponse>;
};

export type StylePreviewServiceOptions = {
  readonly config: Pick<LlmConfigStore, 'readActive'>;
  readonly fetchFn: LlmFetchFn;
  readonly now: () => number;
  readonly logger: Logger;
  /** 세 회사의 baseUrl 을 함께 대체한다(E2E 용 루프백 주소). */
  readonly baseUrlOverride?: string | null;
  readonly timeoutMs?: number;
  readonly timers?: LogTimers;
  readonly adapters?: Readonly<Record<LlmProviderId, LlmProviderAdapter>>;
};

const RATE_WINDOW_MS = 60_000;
const MAX_OUTPUT_TOKENS = 2_048;

/** 모델 출력 전용의 느슨한 스키마. 공유 스키마의 상한 위반은 전체 실패가 아니라 선언 단위로 버린다. */
const LlmRawOutputSchema = z.object({
  patches: z
    .array(
      z.object({
        target: z.string(),
        declarations: z.array(z.object({ property: z.string(), value: z.string() })).max(500),
      }),
    )
    .max(100),
});

const defaultTimers: LogTimers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

const failure = (code: StylePreviewErrorCode): GenerateStylePreviewResult => ({
  kind: 'error',
  code,
});

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
};

const applicableTarget = (
  raw: string,
  context: StylePreviewContext,
): StylePreviewPatchTarget | null => {
  const name = raw.trim().toLowerCase();
  const target = STYLE_PREVIEW_PATCH_TARGETS.find((candidate) => candidate === name) ?? null;
  if (target === 'parent' && (!context.parentAllowed || context.parent === null)) {
    return null;
  }
  return target === 'children' && context.childCount === 0 ? null : target;
};

const normalizeOutput = (
  output: unknown,
  context: StylePreviewContext,
): GenerateStylePreviewResult => {
  const raw = LlmRawOutputSchema.safeParse(output);
  if (!raw.success) {
    return failure('invalid-model-output');
  }
  const merged = new Map<StylePreviewPatchTarget, Map<string, string>>();
  let received = 0;
  for (const patch of raw.data.patches) {
    received += patch.declarations.length;
    const target = applicableTarget(patch.target, context);
    if (target === null) {
      continue;
    }
    const declarations = merged.get(target) ?? new Map<string, string>();
    merged.set(target, declarations);
    for (const { property, value } of patch.declarations) {
      const checked = validateStylePreviewDeclaration(property, value);
      if (checked.ok) {
        // 같은 속성은 뒤의 것이 이기며, CSS 적용 순서도 뒤로 옮긴다.
        declarations.delete(checked.property);
        declarations.set(checked.property, checked.value);
      }
    }
  }
  const patches = STYLE_PREVIEW_PATCH_TARGETS.flatMap((target) => {
    const declarations = [...(merged.get(target) ?? [])]
      .slice(0, MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH)
      .map(([property, value]) => ({ property, value }));
    return declarations.length === 0 ? [] : [{ target, declarations }];
  });
  if (patches.length === 0) {
    return failure('no-applicable-declarations');
  }
  const kept = patches.reduce((sum, patch) => sum + patch.declarations.length, 0);
  const response = PostStylePreviewGenerateResponseSchema.safeParse({
    patches,
    droppedCount: received - kept,
  });
  return response.success
    ? { kind: 'ok', response: response.data }
    : failure('invalid-model-output');
};

const codeForStatus = (status: number): StylePreviewErrorCode => {
  if (status === 401 || status === 403) {
    return 'upstream-auth-failed';
  }
  return status === 429 ? 'upstream-rate-limited' : 'upstream-error';
};

export const createStylePreviewService = (
  options: StylePreviewServiceOptions,
): StylePreviewService => {
  const adapters = options.adapters ?? LLM_PROVIDER_ADAPTERS;
  const timers = options.timers ?? defaultTimers;
  const timeoutMs = options.timeoutMs ?? STYLE_PREVIEW_UPSTREAM_TIMEOUT_MS;
  const limiter = createInFlightLimiter(STYLE_PREVIEW_MAX_CONCURRENT);
  let startedAt: number[] = [];

  const callProvider = async (
    active: LlmActiveConfig,
    request: PostStylePreviewGenerateRequest,
    signal: AbortSignal,
  ): Promise<GenerateStylePreviewResult> => {
    const adapter = adapters[active.provider];
    const controller = new AbortController();
    let cause: 'timeout' | 'client' | null = null;
    const abort = (reason: 'timeout' | 'client'): void => {
      cause ??= reason;
      controller.abort();
    };
    // 콜백에서만 바뀌는 값이라 TS 흐름 분석이 null 로 좁히지 않도록 함수로 읽는다.
    const abortCause = (): 'timeout' | 'client' | null => cause;
    const onClientAbort = (): void => abort('client');
    signal.addEventListener('abort', onClientAbort, { once: true });
    const timer = timers.setTimeout(() => abort('timeout'), timeoutMs);

    const fail = (code: StylePreviewErrorCode, status?: number): GenerateStylePreviewResult => {
      // 상위 본문·예외 객체에는 키가 섞일 수 있어 코드와 상태만 남긴다.
      options.logger.warn('style preview generation failed', {
        provider: active.provider,
        code,
        ...(status === undefined ? {} : { status }),
      });
      return failure(code);
    };

    let text: string;
    try {
      const prompt = buildStylePreviewPrompt(request);
      const upstream = adapter.buildRequest({
        apiKey: active.apiKey,
        ...prompt,
        jsonSchema: STYLE_PREVIEW_JSON_SCHEMA,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
      });
      const response = await options.fetchFn(
        `${options.baseUrlOverride ?? adapter.baseUrl}${upstream.path}`,
        {
          method: 'POST',
          headers: { ...upstream.headers, 'content-type': 'application/json' },
          body: JSON.stringify(upstream.body),
          redirect: 'error',
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        void response.body?.cancel().catch(() => undefined);
        return abortCause() === 'client'
          ? { kind: 'aborted' }
          : fail(codeForStatus(response.status), response.status);
      }
      text = await response.text();
    } catch {
      if (abortCause() === 'client') {
        return { kind: 'aborted' };
      }
      return fail(abortCause() === 'timeout' ? 'upstream-timeout' : 'upstream-error');
    } finally {
      timers.clearTimeout(timer);
      signal.removeEventListener('abort', onClientAbort);
    }
    if (signal.aborted) {
      return { kind: 'aborted' };
    }
    const extracted = adapter.extractText(parseJson(text));
    if (!extracted.ok) {
      return fail(extracted.code);
    }
    const result = normalizeOutput(parseJson(extracted.text), request.context);
    return result.kind === 'error' ? fail(result.code) : result;
  };

  return {
    async generate(request, signal) {
      const active = await options.config.readActive();
      if (signal.aborted) {
        return { kind: 'aborted' };
      }
      if (active === null) {
        return failure('llm-not-configured');
      }
      const now = options.now();
      startedAt = startedAt.filter((time) => time > now - RATE_WINDOW_MS);
      const oldest = startedAt[0];
      if (oldest !== undefined && startedAt.length >= STYLE_PREVIEW_MAX_PER_MINUTE) {
        return {
          kind: 'limited',
          reason: 'rate-limit',
          retryAfterMs: Math.max(1, oldest + RATE_WINDOW_MS - now),
        };
      }
      if (!limiter.tryAcquire()) {
        return {
          kind: 'limited',
          reason: 'concurrency-limit',
          retryAfterMs: CONCURRENCY_RETRY_AFTER_MS,
        };
      }
      startedAt.push(now);
      try {
        return await callProvider(active, request, signal);
      } finally {
        limiter.release();
      }
    },
    async config() {
      const active = await options.config.readActive();
      return active === null
        ? { configured: false, provider: null, model: null }
        : {
            configured: true,
            provider: active.provider,
            model: adapters[active.provider].model,
          };
    },
  };
};
