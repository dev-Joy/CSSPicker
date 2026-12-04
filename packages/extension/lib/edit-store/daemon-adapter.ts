import {
  DeleteChangeResponseSchema,
  PostChangesResponseSchema,
  ReleaseResponseSchema,
  UnauthorizedErrorSchema,
} from '@csspicker/shared';
import type { PendingChangeDraftInput } from '@csspicker/shared';
import { RUNTIME_MESSAGE_TYPES } from '../constants';
import type { RuntimeSend } from '../messages/runtime';
import type { DeleteOutcome, PostOutcome, ReleaseOutcome } from './batch';

// FR-08 — SidePanel → SW 단발 HTTP 경유(DAEMON_REQUEST). 응답은 ① 공유 스키마로만 검증하고,
// 401 은 재페어링(pairing-required), DELETE 409 는 claimed 잠금으로 매핑한다(E-21·E-10).

type DaemonEnvelope =
  | { readonly kind: 'ok'; readonly status: number; readonly data: unknown }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'error'; readonly status: number };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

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
    return { kind: 'error', status: value['status'] };
  }
  return null;
};

const isUnauthorized = (data: unknown): boolean => UnauthorizedErrorSchema.safeParse(data).success;

export type DaemonAdapter = {
  postChanges(items: readonly PendingChangeDraftInput[]): Promise<PostOutcome>;
  deleteChange(serverId: string): Promise<DeleteOutcome>;
  releaseChanges(ids: readonly string[]): Promise<ReleaseOutcome>;
};

export const createDaemonAdapter = (runtime: RuntimeSend): DaemonAdapter => {
  const request = async (
    path: string,
    method: 'POST' | 'DELETE',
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
          return { kind: 'invalid', issues: [] };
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
  };
};
