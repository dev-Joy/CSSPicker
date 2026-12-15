import {
  DeleteChangeResponseSchema,
  GetPreviewsResponseSchema,
  InvalidRequestErrorSchema,
  PostChangesResponseSchema,
  PostPreviewDecisionResponseSchema,
  PostPreviewsClearResponseSchema,
  ReleaseResponseSchema,
  TooManyRequestsErrorSchema,
  UnauthorizedErrorSchema,
} from '@csspicker/shared';
import type {
  PendingChangeDraftInput,
  PostPreviewDecisionRequest,
  PreviewSession,
} from '@csspicker/shared';
import { RUNTIME_MESSAGE_TYPES } from '../constants';
import type { RuntimeSend } from '../messages/runtime';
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

export type DaemonAdapter = {
  postChanges(items: readonly PendingChangeDraftInput[]): Promise<PostOutcome>;
  deleteChange(serverId: string): Promise<DeleteOutcome>;
  releaseChanges(ids: readonly string[]): Promise<ReleaseOutcome>;
  getPreviews(): Promise<GetPreviewsOutcome>;
  decidePreview(previewId: string, req: PostPreviewDecisionRequest): Promise<DecidePreviewOutcome>;
  clearPreviews(previewIds?: readonly string[]): Promise<ClearPreviewsOutcome>;
};

export const createDaemonAdapter = (runtime: RuntimeSend): DaemonAdapter => {
  const request = async (
    path: string,
    method: 'GET' | 'POST' | 'DELETE',
    body?: unknown,
  ): Promise<DaemonEnvelope | null> => {
    try {
      const response = await runtime.sendMessage({
        type: RUNTIME_MESSAGE_TYPES.DAEMON_REQUEST,
        path,
        method,
        ...(body === undefined ? {} : { body }),
      });
      return readEnvelope(response);
    } catch {
      return null;
    }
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
          return { kind: 'invalid', issues: issueSummaries(envelope.data) };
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
          return { kind: 'invalid', issues: issueSummaries(envelope.data) };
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
  };
};
