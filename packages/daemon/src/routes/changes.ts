import {
  AppliedRequestSchema,
  ClaimRequestSchema,
  GetChangesQuerySchema,
  PendingQuerySchema,
  PostChangesRequestSchema,
  ReleaseRequestSchema,
  type AppliedResponse,
  type ClaimResponse,
  type DeleteChangeResponse,
  type GetChangesResponse,
  type PendingResponse,
  type PostChangesResponse,
  type ReleaseResponse,
} from '@csspicker/shared';
import type { ChangeStore } from '../change-store.js';
import { CHANGES_BODY_LIMIT_BYTES, readJson, sendJson, sendZodError } from '../http/json.js';
import type { Route } from '../http/router.js';
import type { WorkspaceIsolationFilter } from '../isolation/workspace-isolation-filter.js';
import type { ChangePipeline } from '../pipeline/change-pipeline.js';

// spec §6.4.4 /changes* 엔드포인트
export { WORKSPACE_ROOT_NOT_PROVIDED_WARNING } from '../isolation/workspace-isolation-filter.js';

export type ChangesRouteDeps = {
  readonly store: ChangeStore;
  readonly pipeline: ChangePipeline;
  /** §6.6.5 workspaceRoot 격리 필터. */
  readonly isolation: WorkspaceIsolationFilter;
};

const queryObject = (url: URL): Record<string, string> => Object.fromEntries(url.searchParams);

export const createChangesRoutes = ({ store, pipeline, isolation }: ChangesRouteDeps): Route[] => [
  {
    method: 'POST',
    path: '/changes',
    handler: async ({ req, res }) => {
      const parsed = PostChangesRequestSchema.safeParse(
        await readJson(req, CHANGES_BODY_LIMIT_BYTES),
      );
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const changes = await Promise.all(parsed.data.items.map((item) => pipeline.process(item)));
      store.add(changes);
      const body: PostChangesResponse = { changes };
      sendJson(res, 200, body);
    },
  },
  {
    method: 'GET',
    path: '/changes/pending',
    handler: ({ res, url }) => {
      const parsed = PendingQuerySchema.safeParse(queryObject(url));
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const { limit, includeClaimed, workspaceRoot } = parsed.data;
      // §6.6.5: 격리 필터. GET 은 읽기 전용이므로 상태 전이(claim)를 수행하지 않는다.
      const visible = store.listPending({ includeClaimed: includeClaimed ?? false });
      const isolated = isolation.apply(visible, workspaceRoot);
      for (const change of isolated.updated) {
        store.updateResolution(change.id, {
          reactTarget: change.reactTarget,
          ...(change.verification === undefined ? {} : { verification: change.verification }),
        });
      }
      const changes = limit === undefined ? isolated.included : isolated.included.slice(0, limit);
      const body: PendingResponse =
        isolated.warnings === undefined ? { changes } : { changes, warnings: isolated.warnings };
      sendJson(res, 200, body);
    },
  },
  {
    method: 'POST',
    path: '/changes/claim',
    handler: async ({ req, res }) => {
      const hasBody =
        req.headers['content-length'] !== undefined && req.headers['content-length'] !== '0';
      const parsed = ClaimRequestSchema.safeParse(
        hasBody ? await readJson(req, CHANGES_BODY_LIMIT_BYTES) : {},
      );
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const { ids, limit, workspaceRoot } = parsed.data;
      // §6.6.5: 격리 필터를 전이 전에 적용해 타 프로젝트 항목은 선점하지 않는다.
      const isolated = isolation.apply(store.listPending(), workspaceRoot);
      for (const change of isolated.updated) {
        store.updateResolution(change.id, {
          reactTarget: change.reactTarget,
          ...(change.verification === undefined ? {} : { verification: change.verification }),
        });
      }
      const includedById = new Map(isolated.included.map((change) => [change.id, change]));
      const claimed = store
        .claim({
          ...(ids === undefined ? {} : { ids }),
          ...(limit === undefined ? {} : { limit }),
          predicate: (change) => includedById.has(change.id),
        })
        .map((change) => {
          const sanitized = includedById.get(change.id);
          return sanitized === undefined ? change : { ...sanitized, status: change.status };
        });
      const body: ClaimResponse = {
        claimed,
        claimedAt: new Date().toISOString(),
        ...(isolated.warnings === undefined ? {} : { warnings: isolated.warnings }),
      };
      sendJson(res, 200, body);
    },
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
      const body: AppliedResponse = store.markApplied(parsed.data.ids, parsed.data.skipped ?? []);
      sendJson(res, 200, body);
    },
  },
  {
    method: 'POST',
    path: '/changes/release',
    handler: async ({ req, res }) => {
      const parsed = ReleaseRequestSchema.safeParse(await readJson(req, CHANGES_BODY_LIMIT_BYTES));
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const body: ReleaseResponse = store.release(parsed.data.ids);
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
