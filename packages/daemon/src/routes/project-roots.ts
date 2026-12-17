import {
  BindProjectRootRequestSchema,
  DeleteProjectRootQuerySchema,
  MAX_SOURCE_PATH_HINTS,
  ProjectRootCandidatesQuerySchema,
  PutProjectRootRequestSchema,
  normalizeOriginKey,
  type BindProjectRootResponse,
  type DeleteProjectRootResponse,
  type InvalidRequestError,
  type ProjectRootCandidatesResponse,
  type ProjectRootsResponse,
  type PutProjectRootResponse,
} from '@csspicker/shared';
import type { ChangeStore } from '../change-store.js';
import type { FsDeps } from '../fs-deps.js';
import { CHANGES_BODY_LIMIT_BYTES, readJson, sendJson, sendZodError } from '../http/json.js';
import type { Route } from '../http/router.js';
import type { RuntimeEnv } from '../path/wsl-path-bridge.js';
import { isFallbackEligibleCwd } from '../root/cwd-root-guard.js';
import { resolveExistingDirectory, type ManualBindingStore } from '../root/manual-bindings.js';
import { loopbackPortOf, type ProjectRootResolver } from '../root/project-root-resolver.js';

// spec §6.4.4 /project-roots — 수동 바인딩 CRUD. 저장·검증은 root/manual-bindings(변경 시 resolver 캐시 무효화).
// INT-20261217-182318 — 루프백 전용 후보 조회(읽기 전용)·후보/직접 경로 고정(manual-binding 영속).
const invalid = (path: string, message: string): InvalidRequestError => ({
  error: 'invalid-request',
  issues: [{ code: 'custom', path: [path], message }],
});

export type ProjectRootsRouteDeps = {
  readonly projectRoots: ManualBindingStore;
  readonly rootResolver: ProjectRootResolver;
  readonly store: ChangeStore;
  readonly fs: Pick<FsDeps, 'exists' | 'realpath' | 'stat'>;
  readonly homeDir: string;
  readonly runtime: RuntimeEnv;
};

export const createProjectRootsRoutes = (deps: ProjectRootsRouteDeps): Route[] => [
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
  {
    method: 'GET',
    path: '/project-roots/candidates',
    handler: async ({ res, url }) => {
      const parsed = ProjectRootCandidatesQuerySchema.safeParse(
        Object.fromEntries(url.searchParams),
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
      if (loopbackPortOf(originKey) === null) {
        const body: ProjectRootCandidatesResponse = {
          origin: originKey,
          resolution: { source: 'unresolved', reason: 'non-local-origin' },
          candidates: [],
        };
        sendJson(res, 200, body);
        return;
      }
      const hints: string[] = [];
      const seenHints = new Set<string>();
      for (const change of deps.store.listPending({ includeClaimed: true })) {
        if (normalizeOriginKey(change.origin) !== originKey) {
          continue;
        }
        for (const hint of change.sourcePathHints ?? []) {
          if (hints.length >= MAX_SOURCE_PATH_HINTS) {
            break;
          }
          if (seenHints.has(hint)) {
            continue;
          }
          seenHints.add(hint);
          hints.push(hint);
        }
        if (hints.length >= MAX_SOURCE_PATH_HINTS) {
          break;
        }
      }
      const inspection = await deps.rootResolver.inspect({
        origin: originKey,
        sourcePathHints: hints,
      });
      const body: ProjectRootCandidatesResponse = {
        origin: originKey,
        resolution: { ...inspection.resolution },
        candidates: [...inspection.candidates],
      };
      sendJson(res, 200, body);
    },
  },
  {
    method: 'POST',
    path: '/project-roots/bind',
    handler: async ({ req, res }) => {
      const parsed = BindProjectRootRequestSchema.safeParse(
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
      if (loopbackPortOf(originKey) === null) {
        sendJson(res, 400, invalid('origin', 'origin must be a loopback http origin'));
        return;
      }
      const realRoot = await resolveExistingDirectory(deps.fs, parsed.data.projectRoot);
      if (realRoot === null) {
        sendJson(
          res,
          400,
          invalid('projectRoot', 'projectRoot must be an existing absolute directory'),
        );
        return;
      }
      const eligible = await isFallbackEligibleCwd(realRoot, {
        fs: deps.fs,
        homeDir: deps.homeDir,
        runtime: deps.runtime,
      });
      if (!eligible) {
        sendJson(
          res,
          400,
          invalid('projectRoot', 'projectRoot must be an existing allowed project directory'),
        );
        return;
      }
      const binding = await deps.projectRoots.set(originKey, realRoot);
      if (binding === null) {
        sendJson(
          res,
          400,
          invalid('projectRoot', 'projectRoot must be an existing absolute directory'),
        );
        return;
      }
      const body: BindProjectRootResponse = { binding };
      sendJson(res, 200, body);
    },
  },
];
