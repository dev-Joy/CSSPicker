import {
  MAX_PREVIEW_SESSIONS,
  PREVIEW_SESSION_TTL_MS,
  type GetPreviewsQuery,
  type PostPreviewDecisionRequest,
  type PostPreviewRequest,
  type PreviewSession,
  type WsServerEvent,
} from '@csspicker/shared';

// INT-20261215-143721 §6.4 — 인메모리 에이전트 라이브 프리뷰 세션 스토어
const QUEUE_FULL_RETRY_AFTER_MS = 5_000;

export type PreviewStoreDeps = {
  readonly now: () => number;
  readonly randomUUID: () => string;
  readonly emit: (event: WsServerEvent) => void;
  readonly ttlMs?: number;
  readonly maxSessions?: number;
};

export type CreatePreviewResult =
  | { readonly ok: true; readonly preview: PreviewSession }
  | { readonly ok: false; readonly reason: 'queue-full'; readonly retryAfterMs: number };

export type DecidePreviewResult =
  | { readonly ok: true; readonly preview: PreviewSession }
  | { readonly ok: false; readonly reason: 'not-found' | 'conflict' | 'invalid-variant' };

export type ClearPreviewsResult = {
  readonly clearedIds: string[];
  readonly notFoundIds: string[];
};

export type PreviewStore = {
  create(input: PostPreviewRequest): CreatePreviewResult;
  list(query: GetPreviewsQuery): PreviewSession[];
  get(previewId: string): PreviewSession | undefined;
  decide(previewId: string, req: PostPreviewDecisionRequest): DecidePreviewResult;
  clear(previewIds?: readonly string[]): ClearPreviewsResult;
  sweep(): void;
};

const isOpenStatus = (status: PreviewSession['status']): boolean =>
  status === 'active' || status === 'approved';

const isClosedStatus = (status: PreviewSession['status']): boolean =>
  status === 'cleared' || status === 'expired';

export const createPreviewStore = (deps: PreviewStoreDeps): PreviewStore => {
  const ttlMs = deps.ttlMs ?? PREVIEW_SESSION_TTL_MS;
  const maxSessions = deps.maxSessions ?? MAX_PREVIEW_SESSIONS;
  const sessions = new Map<string, PreviewSession>();

  const countOpenSessions = (): number => {
    let count = 0;
    for (const session of sessions.values()) {
      if (isOpenStatus(session.status)) {
        count += 1;
      }
    }
    return count;
  };

  return {
    create(input) {
      if (countOpenSessions() >= maxSessions) {
        return { ok: false, reason: 'queue-full', retryAfterMs: QUEUE_FULL_RETRY_AFTER_MS };
      }
      const previewId = deps.randomUUID();
      const activeVariantId = input.activeVariantId ?? input.variants[0]!.variantId;
      const nowMs = deps.now();
      const isoNow = new Date(nowMs).toISOString();
      const expiresAt = new Date(nowMs + ttlMs).toISOString();
      const session: PreviewSession = {
        previewId,
        title: input.title,
        ...(input.workspaceRoot === undefined ? {} : { workspaceRoot: input.workspaceRoot }),
        ...(input.tabId === undefined ? {} : { tabId: input.tabId }),
        ...(input.origin === undefined ? {} : { origin: input.origin }),
        variants: input.variants,
        activeVariantId,
        status: 'active',
        createdAt: isoNow,
        updatedAt: isoNow,
        expiresAt,
      };
      sessions.set(previewId, session);
      deps.emit({
        type: 'preview:created',
        payload: {
          previewId,
          ...(input.tabId === undefined ? {} : { tabId: input.tabId }),
        },
      });
      return { ok: true, preview: session };
    },

    list(query) {
      const results: PreviewSession[] = [];
      for (const session of sessions.values()) {
        if (query.includeClosed !== true && !isOpenStatus(session.status)) {
          continue;
        }
        if (query.status !== undefined && session.status !== query.status) {
          continue;
        }
        if (query.workspaceRoot !== undefined && session.workspaceRoot !== query.workspaceRoot) {
          continue;
        }
        results.push(session);
      }
      return results;
    },

    get(previewId) {
      return sessions.get(previewId);
    },

    decide(previewId, req) {
      const session = sessions.get(previewId);
      if (session === undefined) {
        return { ok: false, reason: 'not-found' };
      }
      if (isClosedStatus(session.status)) {
        return { ok: false, reason: 'conflict' };
      }
      const hasVariant = (variantId: string): boolean =>
        session.variants.some((variant) => variant.variantId === variantId);
      const updatedAt = new Date(deps.now()).toISOString();
      const tabPayload = session.tabId === undefined ? {} : { tabId: session.tabId };

      if (req.action === 'select') {
        if (req.variantId === undefined || !hasVariant(req.variantId)) {
          return { ok: false, reason: 'invalid-variant' };
        }
        const updated: PreviewSession = {
          ...session,
          activeVariantId: req.variantId,
          updatedAt,
        };
        sessions.set(previewId, updated);
        deps.emit({
          type: 'preview:updated',
          payload: { previewId, activeVariantId: req.variantId, ...tabPayload },
        });
        return { ok: true, preview: updated };
      }

      if (req.action === 'approve') {
        const targetVariantId = req.variantId ?? session.activeVariantId;
        if (!hasVariant(targetVariantId)) {
          return { ok: false, reason: 'invalid-variant' };
        }
        const updated: PreviewSession = {
          ...session,
          status: 'approved',
          approvedVariantId: targetVariantId,
          activeVariantId: targetVariantId,
          updatedAt,
        };
        sessions.set(previewId, updated);
        deps.emit({
          type: 'preview:decided',
          payload: {
            previewId,
            status: 'approved',
            approvedVariantId: targetVariantId,
            ...tabPayload,
          },
        });
        return { ok: true, preview: updated };
      }

      if (req.action === 'reject') {
        const updated: PreviewSession = {
          ...session,
          status: 'rejected',
          updatedAt,
        };
        sessions.set(previewId, updated);
        deps.emit({
          type: 'preview:decided',
          payload: { previewId, status: 'rejected', ...tabPayload },
        });
        return { ok: true, preview: updated };
      }

      // action === 'revise'
      const updated: PreviewSession = {
        ...session,
        status: 'rejected',
        ...(req.feedback === undefined ? {} : { feedback: req.feedback }),
        updatedAt,
      };
      sessions.set(previewId, updated);
      deps.emit({
        type: 'preview:decided',
        payload: { previewId, status: 'rejected', ...tabPayload },
      });
      return { ok: true, preview: updated };
    },

    clear(previewIds) {
      const clearedIds: string[] = [];
      const notFoundIds: string[] = [];
      const updatedAt = new Date(deps.now()).toISOString();

      if (previewIds === undefined) {
        for (const [id, session] of sessions.entries()) {
          if (isOpenStatus(session.status)) {
            sessions.set(id, { ...session, status: 'cleared', updatedAt });
            clearedIds.push(id);
          }
        }
      } else {
        for (const id of previewIds) {
          const session = sessions.get(id);
          if (session === undefined || isClosedStatus(session.status)) {
            notFoundIds.push(id);
            continue;
          }
          sessions.set(id, { ...session, status: 'cleared', updatedAt });
          clearedIds.push(id);
        }
      }

      if (clearedIds.length > 0) {
        deps.emit({ type: 'preview:cleared', payload: { previewIds: clearedIds } });
      }
      return { clearedIds, notFoundIds };
    },

    sweep() {
      const current = deps.now();
      const updatedAt = new Date(current).toISOString();
      const expiredIds: string[] = [];
      for (const [id, session] of sessions.entries()) {
        if (isOpenStatus(session.status) && current >= Date.parse(session.expiresAt)) {
          sessions.set(id, { ...session, status: 'expired', updatedAt });
          expiredIds.push(id);
        }
      }
      if (expiredIds.length > 0) {
        deps.emit({ type: 'preview:cleared', payload: { previewIds: expiredIds } });
      }
    },
  };
};
