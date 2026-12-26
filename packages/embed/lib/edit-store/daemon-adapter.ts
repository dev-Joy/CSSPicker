import {
  BindProjectRootResponseSchema,
  CancelRunResponseSchema,
  DeleteChangeResponseSchema,
  DeleteProjectRootResponseSchema,
  GetAgentsResponseSchema,
  GetPreviewsResponseSchema,
  GetRunResponseSchema,
  GetStylePreviewConfigResponseSchema,
  InvalidRequestErrorSchema,
  PostChangesResponseSchema,
  PostPreviewDecisionResponseSchema,
  PostPreviewsClearResponseSchema,
  PostRunResponseSchema,
  PostStylePreviewGenerateResponseSchema,
  ProjectRootCandidatesResponseSchema,
  ProjectRootsResponseSchema,
  PutAgentConfigResponseSchema,
  ReleaseResponseSchema,
  RunErrorSchema,
  STYLE_PREVIEW_CLIENT_TIMEOUT_MS,
  StylePreviewErrorSchema,
  TooManyRequestsErrorSchema,
  UnauthorizedErrorSchema,
} from '@csspicker/shared';
import type {
  AgentPreference,
  GetAgentsResponse,
  GetRunResponse,
  GetStylePreviewConfigResponse,
  PendingChangeDraftInput,
  PostPreviewDecisionRequest,
  PostRunRequest,
  PostStylePreviewGenerateRequest,
  PostStylePreviewGenerateResponse,
  PreviewSession,
  ProjectRootBinding,
  ProjectRootCandidate,
  ProjectRootResolutionSummary,
  PutAgentConfigResponse,
  RunError,
  RunSummary,
  StylePreviewErrorCode,
  TooManyRequestsReason,
  UnparsedRequestInput,
  UnparsedRequestsState,
} from '@csspicker/shared';
import { RUNTIME_MESSAGE_TYPES } from '../constants';
import { withTimeout, type RuntimeSend } from '../messages/runtime';
import type { DeleteOutcome, PostOutcome, ReleaseOutcome } from './batch';
import { isRecord } from '../is-record';

// FR-08 — SidePanel → SW 단발 HTTP 경유(DAEMON_REQUEST). 응답은 ① 공유 스키마로만 검증하고,
// 401 은 재페어링(pairing-required), DELETE 409 는 claimed 잠금으로 매핑한다(E-21·E-10).

type DaemonEnvelope =
  | { readonly kind: 'ok'; readonly status: number; readonly data: unknown }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'error'; readonly status: number; readonly data: unknown };

const readEnvelope = (value: unknown): DaemonEnvelope | null => {
  if (!isRecord(value) || typeof value['kind'] !== 'string') {
    return null;
  }
  if (value['kind'] === 'pairing-required') {
    return { kind: 'pairing-required' };
  }
  if (value['kind'] === 'ok' && typeof value['status'] === 'number') {
    return { kind: 'ok', status: value['status'], data: value['data'] };
  }
  if (value['kind'] === 'error' && typeof value['status'] === 'number') {
    return { kind: 'error', status: value['status'], data: value['data'] };
  }
  return null;
};

const isUnauthorized = (data: unknown): boolean => UnauthorizedErrorSchema.safeParse(data).success;

/** 400 `{ error, issues }` 의 사람이 읽을 요약만 뽑는다(토큰·비밀값 비노출). */
const issueSummaries = (data: unknown): string[] => {
  const parsed = InvalidRequestErrorSchema.safeParse(data);
  if (!parsed.success) {
    return [];
  }
  return parsed.data.issues.map((issue, index) => {
    if (typeof issue === 'object' && issue !== null) {
      const record = issue as { readonly message?: unknown; readonly path?: unknown };
      if (typeof record.message === 'string' && record.message.length > 0) {
        return Array.isArray(record.path)
          ? `${record.path.join('.')}: ${record.message}`
          : record.message;
      }
    }
    return `issue ${index + 1}`;
  });
};

/** 원문은 화면 대신 콘솔에 남긴다. e2e 가 console error 0건을 보므로 warn 을 쓴다. */
const rejectedIssues = (data: unknown): string[] => {
  const issues = issueSummaries(data);
  if (issues.length > 0) {
    console.warn('[CSSPicker] 데몬이 요청을 거부했습니다:', issues);
  }
  return issues;
};

export type GetPreviewsOutcome =
  | { readonly kind: 'ok'; readonly previews: PreviewSession[] }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'network' };

export type DecidePreviewOutcome =
  | { readonly kind: 'ok'; readonly preview: PreviewSession }
  | { readonly kind: 'conflict' }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'invalid'; readonly issues: string[] }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'network' };

export type ClearPreviewsOutcome =
  | { readonly kind: 'ok'; readonly clearedIds: string[]; readonly notFoundIds: string[] }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'network' };

/**
 * INT-20261215-140846 — Headless 실행기 라우트 공통 결과. 데몬 `RunErrorSchema` 본문은 `run-error` 로,
 * 400 `invalid-request` 는 `invalid`, 403(MCP 전용 차단 등)·스키마 불일치는 `network` 로 수렴한다.
 */
export type RunRouteOutcome<T> =
  | ({ readonly kind: 'ok' } & T)
  | { readonly kind: 'run-error'; readonly error: RunError }
  | { readonly kind: 'invalid'; readonly issues: string[] }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'network' };

export type GetAgentsOutcome = RunRouteOutcome<{ readonly response: GetAgentsResponse }>;
export type AgentConfigOutcome = RunRouteOutcome<{ readonly response: PutAgentConfigResponse }>;
export type StartRunOutcome = RunRouteOutcome<{ readonly run: RunSummary }>;
export type GetRunOutcome = RunRouteOutcome<{ readonly response: GetRunResponse }>;
export type CancelRunOutcome = RunRouteOutcome<{ readonly run: RunSummary }>;

const classifyRunRoute = <T>(
  envelope: DaemonEnvelope | null,
  parseOk: (data: unknown) => T | null,
): RunRouteOutcome<T> => {
  if (envelope === null) {
    return { kind: 'network' };
  }
  if (envelope.kind === 'pairing-required') {
    return { kind: 'pairing-required' };
  }
  if (envelope.kind === 'error') {
    if (envelope.status === 401) {
      return { kind: 'pairing-required' };
    }
    const runError = RunErrorSchema.safeParse(envelope.data);
    if (runError.success) {
      return { kind: 'run-error', error: runError.data };
    }
    if (envelope.status === 400) {
      return { kind: 'invalid', issues: rejectedIssues(envelope.data) };
    }
    return { kind: 'network' };
  }
  const value = parseOk(envelope.data);
  if (value !== null) {
    return { kind: 'ok', ...value };
  }
  return isUnauthorized(envelope.data) ? { kind: 'pairing-required' } : { kind: 'network' };
};

export type ProjectRootRequestOutcome<T> =
  | ({ readonly kind: 'ok' } & T)
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'invalid'; readonly issues: readonly string[] }
  | { readonly kind: 'network' };

export type ProjectRootsOutcome = ProjectRootRequestOutcome<{
  readonly bindings: readonly ProjectRootBinding[];
}>;

export type ProjectRootCandidatesOutcome = ProjectRootRequestOutcome<{
  readonly origin: string;
  readonly resolution: ProjectRootResolutionSummary;
  readonly candidates: readonly ProjectRootCandidate[];
}>;

export type BindProjectRootOutcome = ProjectRootRequestOutcome<{
  readonly binding: ProjectRootBinding;
}>;

export type DeleteProjectRootOutcome = ProjectRootRequestOutcome<{
  readonly deleted: boolean;
}>;

export type ProjectRootDeps = Pick<
  DaemonAdapter,
  'getProjectRoots' | 'getProjectRootCandidates' | 'bindProjectRoot' | 'deleteProjectRoot'
>;

const classifyProjectRoot = <T>(
  envelope: DaemonEnvelope | null,
  parseOk: (data: unknown) => T | null,
): ProjectRootRequestOutcome<T> => {
  if (envelope === null) {
    return { kind: 'network' };
  }
  if (envelope.kind === 'pairing-required') {
    return { kind: 'pairing-required' };
  }
  if (envelope.kind === 'error') {
    if (envelope.status === 401) {
      return { kind: 'pairing-required' };
    }
    if (envelope.status === 400) {
      return { kind: 'invalid', issues: rejectedIssues(envelope.data) };
    }
    return isUnauthorized(envelope.data) ? { kind: 'pairing-required' } : { kind: 'network' };
  }
  const value = parseOk(envelope.data);
  if (value !== null) {
    return { kind: 'ok', ...value };
  }
  return isUnauthorized(envelope.data) ? { kind: 'pairing-required' } : { kind: 'network' };
};

/** INT-20261224-123630 FR-14·FR-18 — 사용자 중단(aborted)은 네트워크 오류와 구분해 문구 없이 끝낸다. */
export type StylePreviewConfigOutcome =
  | { readonly kind: 'ok'; readonly config: GetStylePreviewConfigResponse }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'aborted' }
  | { readonly kind: 'network' };

export type GenerateStylePreviewOutcome =
  | { readonly kind: 'ok'; readonly response: PostStylePreviewGenerateResponse }
  | { readonly kind: 'failed'; readonly code: StylePreviewErrorCode }
  | {
      readonly kind: 'rate_limited';
      readonly reason: TooManyRequestsReason;
      readonly retryAfterMs: number;
    }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'timeout' }
  | { readonly kind: 'aborted' }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'network' };

export type DaemonAdapter = {
  postChanges(items: readonly PendingChangeDraftInput[]): Promise<PostOutcome>;
  deleteChange(serverId: string): Promise<DeleteOutcome>;
  releaseChanges(ids: readonly string[]): Promise<ReleaseOutcome>;
  getPreviews(): Promise<GetPreviewsOutcome>;
  decidePreview(previewId: string, req: PostPreviewDecisionRequest): Promise<DecidePreviewOutcome>;
  clearPreviews(previewIds?: readonly string[]): Promise<ClearPreviewsOutcome>;
  getAgents(refresh?: boolean): Promise<GetAgentsOutcome>;
  updateAgentConfig(preference: AgentPreference): Promise<AgentConfigOutcome>;
  startRun(req: PostRunRequest): Promise<StartRunOutcome>;
  getRun(runId: string): Promise<GetRunOutcome>;
  cancelRun(runId: string): Promise<CancelRunOutcome>;
  getProjectRoots(): Promise<ProjectRootsOutcome>;
  getProjectRootCandidates(origin: string): Promise<ProjectRootCandidatesOutcome>;
  bindProjectRoot(origin: string, projectRoot: string): Promise<BindProjectRootOutcome>;
  deleteProjectRoot(origin: string): Promise<DeleteProjectRootOutcome>;
  getStylePreviewConfig(signal?: AbortSignal): Promise<StylePreviewConfigOutcome>;
  generateStylePreview(
    req: PostStylePreviewGenerateRequest,
    signal?: AbortSignal,
  ): Promise<GenerateStylePreviewOutcome>;
  /** INT-20261225-011036 — 해석 못 한 요청 기록. 실패(옛 데몬의 404·시간 초과 포함)는 모두 null. */
  getUnparsed(): Promise<UnparsedRequestsState | null>;
  setUnparsedEnabled(enabled: boolean): Promise<UnparsedRequestsState | null>;
  /** 결과를 알리지 않는다. */
  postUnparsed(entries: readonly UnparsedRequestInput[]): Promise<void>;
  clearUnparsed(): Promise<UnparsedRequestsState | null>;
};

const isUnparsedState = (data: unknown): data is UnparsedRequestsState =>
  isRecord(data) &&
  typeof data['enabled'] === 'boolean' &&
  Array.isArray(data['entries']) &&
  data['entries'].every(
    (entry) =>
      isRecord(entry) && typeof entry['text'] === 'string' && typeof entry['count'] === 'number',
  );

export const createDaemonAdapter = (runtime: RuntimeSend): DaemonAdapter => {
  const request = async (
    path: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<DaemonEnvelope | null> => {
    try {
      const response = await runtime.sendMessage({
        type: RUNTIME_MESSAGE_TYPES.DAEMON_REQUEST,
        path,
        method,
        ...(body === undefined ? {} : { body }),
        ...(signal === undefined ? {} : { signal }),
      });
      return readEnvelope(response);
    } catch {
      return null;
    }
  };

  const isAborted = (signal: AbortSignal | undefined): boolean => signal?.aborted === true;

  /** 상한 시간과 호출자 중단을 합친다. 중단된 요청도 봉투는 status 0/200 오류로 오므로 signal 을 먼저 본다. */
  const requestWithDeadline = async (
    path: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<DaemonEnvelope | { readonly kind: 'aborted' | 'timeout' | 'network' }> => {
    if (isAborted(signal)) {
      return { kind: 'aborted' };
    }
    const controller = new AbortController();
    const forwardAbort = (): void => controller.abort();
    signal?.addEventListener('abort', forwardAbort, { once: true });
    const outcome = await withTimeout(
      request(path, method, body, controller.signal),
      STYLE_PREVIEW_CLIENT_TIMEOUT_MS,
    );
    signal?.removeEventListener('abort', forwardAbort);
    if (isAborted(signal)) {
      return { kind: 'aborted' };
    }
    if (!outcome.ok) {
      controller.abort();
      return { kind: 'timeout' };
    }
    const envelope = outcome.value;
    return envelope?.kind === 'error' && envelope.status === 401
      ? { kind: 'pairing-required' }
      : (envelope ?? { kind: 'network' });
  };

  const requestUnparsed = async (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    body?: unknown,
  ): Promise<UnparsedRequestsState | null> => {
    // 거부 사유에 구절이 섞일 수 있으므로 rejectedIssues 로 콘솔에 남기지 않는다.
    const envelope = await requestWithDeadline('/style-previews/unparsed', method, body);
    return envelope.kind === 'ok' && isUnparsedState(envelope.data) ? envelope.data : null;
  };

  return {
    async postChanges(items) {
      const envelope = await request('/changes', 'POST', { items });
      if (envelope === null) {
        return { kind: 'network' };
      }
      if (envelope.kind === 'pairing-required') {
        return { kind: 'pairing-required' };
      }
      if (envelope.kind === 'error') {
        if (envelope.status === 401) {
          return { kind: 'pairing-required' };
        }
        if (envelope.status === 400) {
          return { kind: 'invalid', issues: rejectedIssues(envelope.data) };
        }
        if (envelope.status === 429) {
          // spec §6.4 — 구조화 429 본문만 rate_limited 로 승격, 그 외는 기존 network 유지.
          const parsed = TooManyRequestsErrorSchema.safeParse(envelope.data);
          if (parsed.success) {
            return {
              kind: 'rate_limited',
              reason: parsed.data.reason,
              retryAfterMs: parsed.data.retryAfterMs,
            };
          }
        }
        return { kind: 'network' };
      }
      const parsed = PostChangesResponseSchema.safeParse(envelope.data);
      if (parsed.success) {
        return { kind: 'ok', response: parsed.data };
      }
      return isUnauthorized(envelope.data) ? { kind: 'pairing-required' } : { kind: 'network' };
    },

    async deleteChange(serverId) {
      const envelope = await request(`/changes/${encodeURIComponent(serverId)}`, 'DELETE');
      if (envelope === null) {
        return { kind: 'network' };
      }
      if (envelope.kind === 'pairing-required') {
        return { kind: 'pairing-required' };
      }
      if (envelope.kind === 'error') {
        if (envelope.status === 409) {
          return { kind: 'claimed' };
        }
        if (envelope.status === 401) {
          return { kind: 'pairing-required' };
        }
        return { kind: 'network' };
      }
      const parsed = DeleteChangeResponseSchema.safeParse(envelope.data);
      return parsed.success ? { kind: 'ok', deleted: parsed.data.deleted } : { kind: 'network' };
    },

    async releaseChanges(ids) {
      const envelope = await request('/changes/release', 'POST', { ids });
      if (envelope === null) {
        return { kind: 'network' };
      }
      if (envelope.kind === 'pairing-required') {
        return { kind: 'pairing-required' };
      }
      if (envelope.kind === 'error') {
        return envelope.status === 401 ? { kind: 'pairing-required' } : { kind: 'network' };
      }
      const parsed = ReleaseResponseSchema.safeParse(envelope.data);
      return parsed.success
        ? {
            kind: 'ok',
            releasedIds: parsed.data.releasedIds,
            notFoundIds: parsed.data.notFoundIds,
          }
        : { kind: 'network' };
    },

    async getPreviews() {
      const envelope = await request('/previews', 'GET');
      if (envelope === null) {
        return { kind: 'network' };
      }
      if (envelope.kind === 'pairing-required') {
        return { kind: 'pairing-required' };
      }
      if (envelope.kind === 'error') {
        return envelope.status === 401 ? { kind: 'pairing-required' } : { kind: 'network' };
      }
      const parsed = GetPreviewsResponseSchema.safeParse(envelope.data);
      return parsed.success
        ? { kind: 'ok', previews: parsed.data.previews }
        : isUnauthorized(envelope.data)
          ? { kind: 'pairing-required' }
          : { kind: 'network' };
    },

    async decidePreview(previewId, req) {
      const envelope = await request(
        `/previews/${encodeURIComponent(previewId)}/decision`,
        'POST',
        req,
      );
      if (envelope === null) {
        return { kind: 'network' };
      }
      if (envelope.kind === 'pairing-required') {
        return { kind: 'pairing-required' };
      }
      if (envelope.kind === 'error') {
        if (envelope.status === 401) {
          return { kind: 'pairing-required' };
        }
        if (envelope.status === 409) {
          return { kind: 'conflict' };
        }
        if (envelope.status === 404) {
          return { kind: 'not-found' };
        }
        if (envelope.status === 400) {
          return { kind: 'invalid', issues: rejectedIssues(envelope.data) };
        }
        return { kind: 'network' };
      }
      const parsed = PostPreviewDecisionResponseSchema.safeParse(envelope.data);
      return parsed.success
        ? { kind: 'ok', preview: parsed.data.preview }
        : isUnauthorized(envelope.data)
          ? { kind: 'pairing-required' }
          : { kind: 'network' };
    },

    async clearPreviews(previewIds) {
      const envelope = await request(
        '/previews/clear',
        'POST',
        previewIds === undefined ? {} : { previewIds },
      );
      if (envelope === null) {
        return { kind: 'network' };
      }
      if (envelope.kind === 'pairing-required') {
        return { kind: 'pairing-required' };
      }
      if (envelope.kind === 'error') {
        return envelope.status === 401 ? { kind: 'pairing-required' } : { kind: 'network' };
      }
      const parsed = PostPreviewsClearResponseSchema.safeParse(envelope.data);
      return parsed.success
        ? {
            kind: 'ok',
            clearedIds: parsed.data.clearedIds,
            notFoundIds: parsed.data.notFoundIds,
          }
        : isUnauthorized(envelope.data)
          ? { kind: 'pairing-required' }
          : { kind: 'network' };
    },

    async getAgents(refresh) {
      const envelope = await request(refresh === true ? '/agents?refresh=1' : '/agents', 'GET');
      return classifyRunRoute(envelope, (data) => {
        const parsed = GetAgentsResponseSchema.safeParse(data);
        return parsed.success ? { response: parsed.data } : null;
      });
    },

    async updateAgentConfig(preference) {
      const envelope = await request('/agents/config', 'PUT', { preference });
      return classifyRunRoute(envelope, (data) => {
        const parsed = PutAgentConfigResponseSchema.safeParse(data);
        return parsed.success ? { response: parsed.data } : null;
      });
    },

    async startRun(req) {
      const envelope = await request('/runs', 'POST', req);
      return classifyRunRoute(envelope, (data) => {
        const parsed = PostRunResponseSchema.safeParse(data);
        return parsed.success ? { run: parsed.data.run } : null;
      });
    },

    async getRun(runId) {
      const envelope = await request(`/runs/${encodeURIComponent(runId)}`, 'GET');
      return classifyRunRoute(envelope, (data) => {
        const parsed = GetRunResponseSchema.safeParse(data);
        return parsed.success ? { response: parsed.data } : null;
      });
    },

    async cancelRun(runId) {
      const envelope = await request(`/runs/${encodeURIComponent(runId)}/cancel`, 'POST', {});
      return classifyRunRoute(envelope, (data) => {
        const parsed = CancelRunResponseSchema.safeParse(data);
        return parsed.success ? { run: parsed.data.run } : null;
      });
    },

    async getProjectRoots() {
      const envelope = await request('/project-roots', 'GET');
      return classifyProjectRoot(envelope, (data) => {
        const parsed = ProjectRootsResponseSchema.safeParse(data);
        return parsed.success ? { bindings: parsed.data.bindings } : null;
      });
    },

    async getProjectRootCandidates(origin) {
      const envelope = await request(
        `/project-roots/candidates?origin=${encodeURIComponent(origin)}`,
        'GET',
      );
      return classifyProjectRoot(envelope, (data) => {
        const parsed = ProjectRootCandidatesResponseSchema.safeParse(data);
        return parsed.success
          ? {
              origin: parsed.data.origin,
              resolution: parsed.data.resolution,
              candidates: parsed.data.candidates,
            }
          : null;
      });
    },

    async bindProjectRoot(origin, projectRoot) {
      const envelope = await request('/project-roots/bind', 'POST', { origin, projectRoot });
      return classifyProjectRoot(envelope, (data) => {
        const parsed = BindProjectRootResponseSchema.safeParse(data);
        return parsed.success ? { binding: parsed.data.binding } : null;
      });
    },

    async deleteProjectRoot(origin) {
      const envelope = await request(
        `/project-roots?origin=${encodeURIComponent(origin)}`,
        'DELETE',
      );
      return classifyProjectRoot(envelope, (data) => {
        const parsed = DeleteProjectRootResponseSchema.safeParse(data);
        return parsed.success ? { deleted: parsed.data.deleted } : null;
      });
    },

    async getStylePreviewConfig(signal) {
      const result = await requestWithDeadline('/style-previews/config', 'GET', undefined, signal);
      if (result.kind === 'aborted' || result.kind === 'pairing-required') {
        return { kind: result.kind };
      }
      const parsed = GetStylePreviewConfigResponseSchema.safeParse(
        result.kind === 'ok' ? result.data : undefined,
      );
      return parsed.success ? { kind: 'ok', config: parsed.data } : { kind: 'network' };
    },

    async generateStylePreview(req, signal) {
      const result = await requestWithDeadline('/style-previews/generate', 'POST', req, signal);
      if (result.kind === 'ok') {
        const parsed = PostStylePreviewGenerateResponseSchema.safeParse(result.data);
        return parsed.success ? { kind: 'ok', response: parsed.data } : { kind: 'network' };
      }
      if (result.kind !== 'error') {
        return result;
      }
      const failed = StylePreviewErrorSchema.safeParse(result.data);
      if (failed.success) {
        return { kind: 'failed', code: failed.data.error };
      }
      const limited = TooManyRequestsErrorSchema.safeParse(result.data);
      if (limited.success) {
        const { reason, retryAfterMs } = limited.data;
        return { kind: 'rate_limited', reason, retryAfterMs };
      }
      if (result.status === 400) {
        rejectedIssues(result.data);
        return { kind: 'invalid' };
      }
      return { kind: 'network' };
    },

    getUnparsed: () => requestUnparsed('GET'),
    setUnparsedEnabled: (enabled) => requestUnparsed('PUT', { enabled }),
    async postUnparsed(entries) {
      await requestUnparsed('POST', { entries });
    },
    clearUnparsed: () => requestUnparsed('DELETE'),
  };
};
