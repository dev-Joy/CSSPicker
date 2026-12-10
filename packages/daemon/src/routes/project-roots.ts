import {
  DeleteProjectRootQuerySchema,
  PutProjectRootRequestSchema,
  normalizeOriginKey,
  type DeleteProjectRootResponse,
  type InvalidRequestError,
  type ProjectRootsResponse,
  type PutProjectRootResponse,
} from '@csspicker/shared';
import { CHANGES_BODY_LIMIT_BYTES, readJson, sendJson, sendZodError } from '../http/json.js';
import type { Route } from '../http/router.js';
import type { ManualBindingStore } from '../root/manual-bindings.js';

// spec §6.4.4 /project-roots — 수동 바인딩 CRUD. 저장·검증은 root/manual-bindings(변경 시 resolver 캐시 무효화).
const invalid = (path: string, message: string): InvalidRequestError => ({
  error: 'invalid-request',
  issues: [{ code: 'custom', path: [path], message }],
});

export const createProjectRootsRoutes = (deps: {
  readonly projectRoots: ManualBindingStore;
}): Route[] => [
  {
    method: 'GET',
    path: '/project-roots',
    handler: ({ res }) => {
      const body: ProjectRootsResponse = { bindings: deps.projectRoots.list() };
      sendJson(res, 200, body);
    },
  },
  {
    method: 'PUT',
    path: '/project-roots',
    handler: async ({ req, res }) => {
      const parsed = PutProjectRootRequestSchema.safeParse(
        await readJson(req, CHANGES_BODY_LIMIT_BYTES),
      );
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const originKey = normalizeOriginKey(parsed.data.origin);
      if (originKey === null) {
        sendJson(res, 400, invalid('origin', 'origin must be an http(s) origin'));
        return;
      }
      const binding = await deps.projectRoots.set(originKey, parsed.data.projectRoot);
      if (binding === null) {
        sendJson(
          res,
          400,
          invalid('projectRoot', 'projectRoot must be an existing absolute directory'),
        );
        return;
      }
      const body: PutProjectRootResponse = { binding };
      sendJson(res, 200, body);
    },
  },
  {
    method: 'DELETE',
    path: '/project-roots',
    handler: async ({ res, url }) => {
      const parsed = DeleteProjectRootQuerySchema.safeParse(Object.fromEntries(url.searchParams));
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const originKey = normalizeOriginKey(parsed.data.origin);
      if (originKey === null) {
        sendJson(res, 400, invalid('origin', 'origin must be an http(s) origin'));
        return;
      }
      const deleted = await deps.projectRoots.delete(originKey);
      const body: DeleteProjectRootResponse = { deleted };
      sendJson(res, 200, body);
    },
  },
];
