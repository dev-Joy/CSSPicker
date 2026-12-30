import {
  AppliedRequestSchema,
  ClaimRequestSchema,
  GetChangesQuerySchema,
  PendingQuerySchema,
  PostChangesRequestSchema,
  ReleaseRequestSchema,
  RenewRequestSchema,
  isDomMovePendingChange,
  isTextChangePendingChange,
  type AppliedResponse,
  type ChangeWarning,
  type ClaimResponse,
  type ClaimTokenMismatchError,
  type DeleteChangeResponse,
  type GetChangesResponse,
  type PendingChange,
  type PendingResponse,
  type PostChangesResponse,
  type ReleaseResponse,
  type RenewResponse,
} from '@csspicker/shared';
import type { ServerResponse } from 'node:http';
import { parentResolutionOf, type ChangeStore } from '../change-store.js';
import {
  CONCURRENCY_RETRY_AFTER_MS,
  PIPELINE_ITEM_CONCURRENCY,
  mapWithConcurrency,
  type InFlightLimiter,
} from '../http/in-flight-limiter.js';
import {
  CHANGES_BODY_LIMIT_BYTES,
  readJson,
  sendJson,
  sendTooManyRequests,
  sendZodError,
} from '../http/json.js';
import type { Route } from '../http/router.js';
import type {
  WorkspaceIsolationFilter,
  WorkspaceIsolationResult,
} from '../isolation/workspace-isolation-filter.js';
import type { ChangePipeline } from '../pipeline/change-pipeline.js';

// spec §6.4.4 /changes* 엔드포인트
export { WORKSPACE_ROOT_NOT_PROVIDED_WARNING } from '../isolation/workspace-isolation-filter.js';

export type ChangesRouteDeps = {
  readonly store: ChangeStore;
  readonly pipeline: ChangePipeline;
  /** §6.6.5 workspaceRoot 격리 필터. */
  readonly isolation: WorkspaceIsolationFilter;
  /** §6.3 · FR-06 전역 in-flight 상한(429 concurrency-limit). */
  readonly limiter: InFlightLimiter;
};

/** INT-20261206-185959 Q3 — 409 고정 본문(토큰·id 미포함). */
const CLAIM_TOKEN_MISMATCH_BODY: ClaimTokenMismatchError = {
  error: 'claim-token-mismatch',
  message: 'claimToken does not match the current claim for one or more ids; no changes were made',
};

const queryObject = (url: URL): Record<string, string> => Object.fromEntries(url.searchParams);

/** 전역 in-flight 슬롯을 잡고 실행한다. 슬롯 소진 시 429 + try/finally 해제. */
const withSlot = async (
  res: ServerResponse,
  limiter: InFlightLimiter,
  run: () => Promise<void>,
): Promise<void> => {
  if (!limiter.tryAcquire()) {
    sendTooManyRequests(res, 'concurrency-limit', CONCURRENCY_RETRY_AFTER_MS);
    return;
  }
  try {
    await run();
  } finally {
    limiter.release();
  }
};

/** §6.6.5 격리 필터 적용 후 교차 확정으로 갱신된 항목을 store 에 반영한다. */
const applyIsolation = async (
  store: ChangeStore,
  isolation: WorkspaceIsolationFilter,
  changes: readonly PendingChange[],
  workspaceRoot: string | undefined,
): Promise<WorkspaceIsolationResult> => {
  const isolated = await isolation.apply(changes, workspaceRoot);
  for (const change of isolated.updated) {
    store.updateResolution(change.id, {
      reactTarget: change.reactTarget,
      ...(change.verification === undefined ? {} : { verification: change.verification }),
      ...(isDomMovePendingChange(change)
        ? { mutation: change.mutation }
        : isTextChangePendingChange(change)
          ? {}
          : parentResolutionOf(change.parentChange ?? change.structuredParent)),
    });
  }
  return isolated;
};

/**
 * spec §6.1.20 · FR-21 — acceptKinds 에 'text_change' 가 없으면 text_change 항목을 제외하고
 * 누락 건수만 담은 경고를 반환한다(사용자 글자 원문 before/after 절대 미포함, NFR-2).
 */
const filterByAcceptKinds = (
  changes: readonly PendingChange[],
  acceptKinds: readonly string[] | undefined,
): { readonly changes: PendingChange[]; readonly warning?: ChangeWarning } => {
  if (acceptKinds?.includes('text_change')) {
    return { changes: [...changes] };
  }
  const kept: PendingChange[] = [];
  let omitted = 0;
  for (const change of changes) {
    if (isTextChangePendingChange(change)) {
      omitted += 1;
    } else {
      kept.push(change);
    }
  }
  if (omitted === 0) {
    return { changes: kept };
  }
  return {
    changes: kept,
    warning: {
      code: 'unsupported-change-kind',
      message: `${omitted} text_change item(s) omitted; pass acceptKinds including text_change to receive them`,
    },
  };
};

const mergeWarnings = (
  existing: readonly ChangeWarning[] | undefined,
  extra: ChangeWarning | undefined,
): ChangeWarning[] | undefined => {
  if (extra === undefined) {
    return existing === undefined ? undefined : [...existing];
  }
  return existing === undefined ? [extra] : [...existing, extra];
};

export const createChangesRoutes = ({
  store,
  pipeline,
  isolation,
  limiter,
}: ChangesRouteDeps): Route[] => [
  {
    method: 'POST',
    path: '/changes',
    handler: async ({ req, res }) =>
      withSlot(res, limiter, async () => {
        const parsed = PostChangesRequestSchema.safeParse(
          await readJson(req, CHANGES_BODY_LIMIT_BYTES),
        );
        if (!parsed.success) {
          sendZodError(res, parsed.error);
          return;
        }
        const changes = await mapWithConcurrency(
          parsed.data.items,
          PIPELINE_ITEM_CONCURRENCY,
          (item) => pipeline.process(item),
        );
        const added = store.add(changes);
        if (!added.added) {
          // 부분 성공 응답 없이 배치 전체를 원자적 거부한다(FR-05).
          sendTooManyRequests(res, added.reason, added.retryAfterMs);
          return;
        }
        const body: PostChangesResponse = { changes };
        sendJson(res, 200, body);
      }),
  },
  {
    method: 'GET',
    path: '/changes/pending',
    handler: async ({ res, url }) =>
      withSlot(res, limiter, async () => {
        const parsed = PendingQuerySchema.safeParse(queryObject(url));
        if (!parsed.success) {
          sendZodError(res, parsed.error);
          return;
        }
        const { limit, includeClaimed, workspaceRoot, acceptKinds } = parsed.data;
        // §6.6.5: 격리 필터. GET 은 읽기 전용이므로 상태 전이(claim)를 수행하지 않는다.
        const visible = store.listPending({ includeClaimed: includeClaimed ?? false });
        const isolated = await applyIsolation(store, isolation, visible, workspaceRoot);
        const filtered = filterByAcceptKinds(isolated.included, acceptKinds);
        const changes = limit === undefined ? filtered.changes : filtered.changes.slice(0, limit);
        const warnings = mergeWarnings(isolated.warnings, filtered.warning);
        const body: PendingResponse = warnings === undefined ? { changes } : { changes, warnings };
        sendJson(res, 200, body);
      }),
  },
  {
    method: 'POST',
    path: '/changes/claim',
    handler: async ({ req, res }) =>
      withSlot(res, limiter, async () => {
        const hasBody =
          req.headers['content-length'] !== undefined && req.headers['content-length'] !== '0';
        const parsed = ClaimRequestSchema.safeParse(
          hasBody ? await readJson(req, CHANGES_BODY_LIMIT_BYTES) : {},
        );
        if (!parsed.success) {
          sendZodError(res, parsed.error);
          return;
        }
        const { ids, limit, workspaceRoot, acceptKinds } = parsed.data;
        // §6.6.5: 격리 필터를 전이 전에 적용해 타 프로젝트 항목은 선점하지 않는다.
        // §6.1.20 · FR-21: acceptKinds 에 text_change 가 없으면 제외하고 선점하지 않는다(pending 유지).
        const isolated = await applyIsolation(store, isolation, store.listPending(), workspaceRoot);
        const idSet = ids === undefined ? null : new Set(ids);
        const candidates =
          idSet === null
            ? isolated.included
            : isolated.included.filter((change) => idSet.has(change.id));
        const filtered = filterByAcceptKinds(candidates, acceptKinds);
        const includedById = new Map(filtered.changes.map((change) => [change.id, change]));
        const { claimed: raw, claimToken } = store.claim({
          ...(ids === undefined ? {} : { ids }),
          ...(limit === undefined ? {} : { limit }),
          predicate: (change) => includedById.has(change.id),
        });
        const claimed = raw.map((change) => {
          const sanitized = includedById.get(change.id);
          return sanitized === undefined ? change : { ...sanitized, status: change.status };
        });
        const warnings = mergeWarnings(isolated.warnings, filtered.warning);
        const body: ClaimResponse = {
          claimed,
          claimedAt: new Date().toISOString(),
          ...(claimToken === undefined ? {} : { claimToken }),
          ...(warnings === undefined ? {} : { warnings }),
        };
        sendJson(res, 200, body);
      }),
  },
  {
    method: 'POST',
    path: '/changes/applied',
    handler: async ({ req, res }) => {
      const parsed = AppliedRequestSchema.safeParse(await readJson(req, CHANGES_BODY_LIMIT_BYTES));
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const { ids, skipped, claimToken } = parsed.data;
      const result = store.markApplied(ids, skipped ?? [], { claimToken });
      if ('rejected' in result) {
        sendJson(res, 409, CLAIM_TOKEN_MISMATCH_BODY);
        return;
      }
      const body: AppliedResponse = result;
      sendJson(res, 200, body);
    },
  },
  {
    method: 'POST',
    path: '/changes/release',
    handler: async ({ req, res, client }) => {
      const parsed = ReleaseRequestSchema.safeParse(await readJson(req, CHANGES_BODY_LIMIT_BYTES));
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      // Q1(D-22): Extension 출처는 사용자 [강제 해제]이므로 토큰 없이 허용, 그 외(mcp·null)는 엄격 검증.
      const result = store.release(parsed.data.ids, {
        claimToken: parsed.data.claimToken,
        force: client === 'extension',
      });
      if ('rejected' in result) {
        sendJson(res, 409, CLAIM_TOKEN_MISMATCH_BODY);
        return;
      }
      const body: ReleaseResponse = result;
      sendJson(res, 200, body);
    },
  },
  {
    method: 'POST',
    path: '/changes/renew',
    handler: async ({ req, res }) => {
      const parsed = RenewRequestSchema.safeParse(await readJson(req, CHANGES_BODY_LIMIT_BYTES));
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      // INT-20261206-185959 FR-03: 상태 전이·WS 이벤트 없이 claimedAt 만 연장한다.
      const result = store.renew(parsed.data.ids, parsed.data.claimToken);
      if ('rejected' in result) {
        sendJson(res, 409, CLAIM_TOKEN_MISMATCH_BODY);
        return;
      }
      const body: RenewResponse = {
        renewedIds: result.renewedIds,
        notFoundIds: result.notFoundIds,
        claimedAt: new Date(result.renewedAt).toISOString(),
      };
      sendJson(res, 200, body);
    },
  },
  {
    method: 'DELETE',
    path: '/changes/:id',
    handler: ({ res, params }) => {
      const result = store.remove(params.id ?? '');
      const body: DeleteChangeResponse = { deleted: result === 'deleted' };
      sendJson(res, result === 'conflict' ? 409 : 200, body);
    },
  },
  {
    method: 'GET',
    path: '/changes',
    handler: ({ res, url }) => {
      const parsed = GetChangesQuerySchema.safeParse(queryObject(url));
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const body: GetChangesResponse = store.getByIds(parsed.data.ids);
      sendJson(res, 200, body);
    },
  },
];
