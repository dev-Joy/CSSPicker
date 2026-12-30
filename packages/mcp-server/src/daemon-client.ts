import {
  AppliedResponseSchema,
  ClaimResponseSchema,
  ClaimTokenMismatchErrorSchema,
  DAEMON_HOST,
  GetPreviewResponseSchema,
  GetPreviewsResponseSchema,
  PendingResponseSchema,
  PostPreviewResponseSchema,
  PostPreviewsClearResponseSchema,
  ReleaseResponseSchema,
  RenewResponseSchema,
  TOKEN_HEADER,
  TooManyRequestsErrorSchema,
  type AppliedResponse,
  type ClaimResponse,
  type ClearPreviewArgs,
  type GetPreviewStatusArgs,
  type GetPreviewsResponse,
  type GetScreenshotArgs,
  type ListPendingChangesArgs,
  type MarkChangesAppliedArgs,
  type McpToolError,
  type PendingResponse,
  type PostPreviewResponse,
  type PostPreviewsClearResponse,
  type PreviewStylesArgs,
  type ReleaseChangesArgs,
  type ReleaseResponse,
  type RenewChangesArgs,
  type RenewResponse,
  type RuntimeFile,
} from '@csspicker/shared';
import type { z } from 'zod';
import { createMcpToolError } from './errors.js';
import type { Logger } from './logger.js';
import {
  loadRuntime,
  type RuntimeDiscoveryDeps,
  type RuntimeLoadResult,
} from './runtime-discovery.js';

// spec §6.4.3(2차 검증 a) · §6.4.4 · §6.5 — 데몬 HTTP 프록시 클라이언트(MCP 는 큐를 직접 조작하지 않는다)
export type FetchFn = (input: string, init: RequestInit) => Promise<Response>;

export type DaemonResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: McpToolError };

export type ScreenshotPayload = {
  readonly screenshotId: string;
  readonly mimeType: string;
  /** base64 */
  readonly data: string;
};

/** INT-20261206-185959 — claim: true 결과는 claimToken(선점 ≥ 1건)·claimedAt 을 함께 전달한다. */
export type DaemonListPendingResult = PendingResponse &
  Readonly<Partial<Pick<ClaimResponse, 'claimToken' | 'claimedAt'>>>;

export type DaemonClient = {
  listPending(args: ListPendingChangesArgs): Promise<DaemonResult<DaemonListPendingResult>>;
  markApplied(args: MarkChangesAppliedArgs): Promise<DaemonResult<AppliedResponse>>;
  release(args: ReleaseChangesArgs): Promise<DaemonResult<ReleaseResponse>>;
  renew(args: RenewChangesArgs): Promise<DaemonResult<RenewResponse>>;
  getScreenshot(args: GetScreenshotArgs): Promise<DaemonResult<ScreenshotPayload>>;
  previewStyles(args: PreviewStylesArgs): Promise<DaemonResult<PostPreviewResponse>>;
  getPreviewStatus(args: GetPreviewStatusArgs): Promise<DaemonResult<GetPreviewsResponse>>;
  clearPreview(args: ClearPreviewArgs): Promise<DaemonResult<PostPreviewsClearResponse>>;
};

export type CreateDaemonClientOptions = {
  readonly homeDir: string;
  readonly fetchFn?: FetchFn;
  readonly timeoutMs?: number;
  readonly logger?: Logger;
  readonly discovery?: Partial<RuntimeDiscoveryDeps>;
};

/** 401·구조화 오류 외의 데몬 응답(400·404·5xx·스키마 불일치). 도구 핸들러에서 SDK 오류 결과로 변환된다. */
export class DaemonRequestError extends Error {
  override name = 'DaemonRequestError';
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export const DEFAULT_TIMEOUT_MS = 5_000;
const ERROR_BODY_PREVIEW_LIMIT = 500;

type HttpOutcome =
  | {
      readonly kind: 'response';
      readonly status: number;
      readonly contentType: string;
      readonly body: Buffer;
    }
  | { readonly kind: 'network'; readonly reason: string };

const networkReason = (error: unknown): string => {
  if (error instanceof Error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return 'timeout';
    }
    const cause = (error as { cause?: unknown }).cause;
    const code = (cause as NodeJS.ErrnoException | undefined)?.code;
    if (typeof code === 'string') {
      return code;
    }
    return error.name;
  }
  return 'unknown';
};

const sameRuntime = (a: RuntimeFile, b: RuntimeFile): boolean =>
  a.pid === b.pid && a.port === b.port && a.version === b.version;

type LoadedRuntime = { readonly runtime: RuntimeFile; readonly token: string };

export const createDaemonClient = (options: CreateDaemonClientOptions): DaemonClient => {
  const fetchFn: FetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const logger = options.logger;
  let cached: LoadedRuntime | null = null;

  const load = async (): Promise<RuntimeLoadResult> => {
    const result = await loadRuntime(options.homeDir, options.discovery);
    if (result.ok) {
      logger?.addSecret(result.token);
    }
    return result;
  };

  const attempt = async (
    loaded: LoadedRuntime,
    method: string,
    path: string,
    body: unknown,
  ): Promise<HttpOutcome> => {
    const headers: Record<string, string> = { [TOKEN_HEADER]: loaded.token };
    if (body !== undefined) {
      headers['content-type'] = 'application/json';
    }
    try {
      const response = await fetchFn(`http://${DAEMON_HOST}:${loaded.runtime.port}${path}`, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const buffer = Buffer.from(await response.arrayBuffer());
      return {
        kind: 'response',
        status: response.status,
        contentType: response.headers.get('content-type') ?? '',
        body: buffer,
      };
    } catch (error) {
      return { kind: 'network', reason: networkReason(error) };
    }
  };

  const unreachable = (runtime: RuntimeFile, reason: string): McpToolError =>
    createMcpToolError(
      'daemon-unreachable',
      `CSSPicker daemon at ${DAEMON_HOST}:${runtime.port} is unreachable (${reason})`,
    );

  /**
   * runtime.json + pairing-token 을 로드(캐시)해 요청한다. 401 이면 둘을 재로드해 1회 재시도하고,
   * 연결 실패면 재로드 결과가 달라진 경우(데몬 재기동)에만 1회 재시도한다.
   */
  const send = async (
    method: string,
    path: string,
    body?: unknown,
  ): Promise<DaemonResult<Extract<HttpOutcome, { kind: 'response' }>>> => {
    let loaded: LoadedRuntime;
    if (cached === null) {
      const result = await load();
      if (!result.ok) {
        return result;
      }
      loaded = { runtime: result.runtime, token: result.token };
    } else {
      loaded = cached;
    }
    for (let retried = false; ; retried = true) {
      const outcome = await attempt(loaded, method, path, body);
      if (outcome.kind === 'response' && outcome.status !== 401) {
        cached = loaded;
        return { ok: true, value: outcome };
      }
      cached = null;
      if (retried) {
        if (outcome.kind === 'network') {
          return { ok: false, error: unreachable(loaded.runtime, outcome.reason) };
        }
        return {
          ok: false,
          error: createMcpToolError(
            'daemon-token-mismatch',
            'CSSPicker daemon rejected the token from pairing-token (401) even after reloading it; restart the daemon with --rotate-token or re-pair',
          ),
        };
      }
      const reloaded = await load();
      if (!reloaded.ok) {
        return reloaded;
      }
      if (outcome.kind === 'network' && sameRuntime(reloaded.runtime, loaded.runtime)) {
        return { ok: false, error: unreachable(loaded.runtime, outcome.reason) };
      }
      logger?.info('reloaded runtime.json and pairing-token, retrying daemon request', {
        method,
        path: path.split('?')[0],
        reason: outcome.kind === 'network' ? outcome.reason : 'unauthorized',
      });
      loaded = { runtime: reloaded.runtime, token: reloaded.token };
    }
  };

  const describeFailure = (
    method: string,
    path: string,
    response: Extract<HttpOutcome, { kind: 'response' }>,
  ): DaemonRequestError => {
    if (response.status === 409) {
      // INT-20261206-185959 — claim-token-mismatch 는 고정 문구로 전파한다(본문 preview·토큰 미포함).
      let body: unknown;
      try {
        body = JSON.parse(response.body.toString('utf8'));
      } catch {
        body = undefined;
      }
      if (ClaimTokenMismatchErrorSchema.safeParse(body).success) {
        return new DaemonRequestError(
          `CSSPicker daemon responded 409 to ${method} ${path.split('?')[0]} (claim-token-mismatch): claimToken does not match the current claim for one or more ids; no changes were made`,
          response.status,
        );
      }
    }
    if (response.status === 429) {
      // spec §6.4 — 429 는 reason·retryAfterMs 를 명시하고 자동 재시도하지 않는다(401 재시도 경로와 분리).
      let body: unknown;
      try {
        body = JSON.parse(response.body.toString('utf8'));
      } catch {
        body = undefined;
      }
      const parsed = TooManyRequestsErrorSchema.safeParse(body);
      if (parsed.success) {
        return new DaemonRequestError(
          `CSSPicker daemon responded 429 to ${method} ${path.split('?')[0]} (reason: ${parsed.data.reason}, retryAfterMs: ${parsed.data.retryAfterMs}) — not retried automatically`,
          response.status,
        );
      }
    }
    const preview = response.body.toString('utf8').slice(0, ERROR_BODY_PREVIEW_LIMIT);
    return new DaemonRequestError(
      `CSSPicker daemon responded ${response.status} to ${method} ${path.split('?')[0]}: ${preview}`,
      response.status,
    );
  };

  const requestJson = async <T>(
    schema: z.ZodType<T>,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<DaemonResult<T>> => {
    const result = await send(method, path, body);
    if (!result.ok) {
      return result;
    }
    const response = result.value;
    if (response.status !== 200) {
      throw describeFailure(method, path, response);
    }
    let json: unknown;
    try {
      json = JSON.parse(response.body.toString('utf8'));
    } catch {
      throw new DaemonRequestError(
        `CSSPicker daemon returned a non-JSON body for ${method} ${path.split('?')[0]}`,
        response.status,
      );
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      throw new DaemonRequestError(
        `CSSPicker daemon response for ${method} ${path.split('?')[0]} does not match the shared schema: ${parsed.error.message}`,
        response.status,
      );
    }
    return { ok: true, value: parsed.data };
  };

  return {
    listPending: async (args) => {
      if (args.claim === true) {
        // claim: true → POST /changes/claim (D-15). 응답 claimed → changes, warnings 유지.
        const claimed = await requestJson(ClaimResponseSchema, 'POST', '/changes/claim', {
          ...(args.limit === undefined ? {} : { limit: args.limit }),
          ...(args.workspaceRoot === undefined ? {} : { workspaceRoot: args.workspaceRoot }),
          acceptKinds: ['text_change'],
        });
        if (!claimed.ok) {
          return claimed;
        }
        const { claimToken } = claimed.value;
        const value: DaemonListPendingResult = {
          changes: claimed.value.claimed,
          ...(claimed.value.warnings === undefined ? {} : { warnings: claimed.value.warnings }),
          claimedAt: claimed.value.claimedAt,
          ...(claimToken === undefined ? {} : { claimToken }),
        };
        return { ok: true, value };
      }
      const query = new URLSearchParams();
      if (args.limit !== undefined) {
        query.set('limit', String(args.limit));
      }
      if (args.workspaceRoot !== undefined) {
        query.set('workspaceRoot', args.workspaceRoot);
      }
      query.set('acceptKinds', 'text_change');
      const search = query.toString();
      return requestJson(
        PendingResponseSchema,
        'GET',
        `/changes/pending${search === '' ? '' : `?${search}`}`,
      );
    },
    markApplied: (args) =>
      requestJson(AppliedResponseSchema, 'POST', '/changes/applied', {
        ids: args.ids,
        ...(args.skipped === undefined ? {} : { skipped: args.skipped }),
        ...(args.claimToken === undefined ? {} : { claimToken: args.claimToken }),
      }),
    release: (args) =>
      requestJson(ReleaseResponseSchema, 'POST', '/changes/release', {
        ids: args.ids,
        ...(args.claimToken === undefined ? {} : { claimToken: args.claimToken }),
      }),
    renew: (args) =>
      requestJson(RenewResponseSchema, 'POST', '/changes/renew', {
        ids: args.ids,
        claimToken: args.claimToken,
      }),
    getScreenshot: async (args) => {
      const path = `/screenshots/${encodeURIComponent(args.screenshotId)}`;
      const result = await send('GET', path);
      if (!result.ok) {
        return result;
      }
      const response = result.value;
      if (response.status !== 200) {
        throw describeFailure('GET', path, response);
      }
      return {
        ok: true,
        value: {
          screenshotId: args.screenshotId,
          mimeType: response.contentType.split(';')[0]?.trim() || 'application/octet-stream',
          data: response.body.toString('base64'),
        },
      };
    },
    previewStyles: (args) => requestJson(PostPreviewResponseSchema, 'POST', '/previews', args),
    getPreviewStatus: async (args) => {
      if (args.previewId !== undefined) {
        const single = await requestJson(
          GetPreviewResponseSchema,
          'GET',
          `/previews/${encodeURIComponent(args.previewId)}`,
        );
        if (!single.ok) {
          return single;
        }
        return { ok: true, value: { previews: [single.value.preview] } };
      }
      const query = new URLSearchParams();
      if (args.workspaceRoot !== undefined) {
        query.set('workspaceRoot', args.workspaceRoot);
      }
      if (args.includeClosed !== undefined) {
        query.set('includeClosed', String(args.includeClosed));
      }
      const search = query.toString();
      return requestJson(
        GetPreviewsResponseSchema,
        'GET',
        `/previews${search === '' ? '' : `?${search}`}`,
      );
    },
    clearPreview: (args) =>
      requestJson(
        PostPreviewsClearResponseSchema,
        'POST',
        '/previews/clear',
        args.previewIds === undefined ? {} : { previewIds: args.previewIds },
      ),
  };
};
