import {
  PostRunRequestSchema,
  type CancelRunResponse,
  type GetRunResponse,
  type PostRunResponse,
  type RunError,
} from '@csspicker/shared';
import { readJson, sendJson, sendZodError } from '../http/json.js';
import type { Route } from '../http/router.js';
import type { RunnerService } from '../runner/runner-service.js';
import { FORBIDDEN_BODY } from '../security.js';

// INT-20261215-140846 FR-03·FR-06 — POST /runs · GET /runs/:runId · POST /runs/:runId/cancel.
export type RunsRouteDeps = {
  readonly runner: RunnerService;
};

const RUN_BODY_LIMIT_BYTES = 64 * 1024;

const RUN_NOT_FOUND: RunError = { error: 'run-not-found', message: 'run not found' };

export const createRunsRoutes = ({ runner }: RunsRouteDeps): Route[] => [
  // 정적 경로를 동적 경로(:runId)보다 먼저 등록한다.
  {
    method: 'POST',
    path: '/runs',
    handler: async ({ req, res, client }) => {
      if (client !== 'extension') {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const parsed = PostRunRequestSchema.safeParse(await readJson(req, RUN_BODY_LIMIT_BYTES));
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const result = await runner.start(parsed.data);
      if (!result.ok) {
        sendJson(res, result.status, result.body);
        return;
      }
      const body: PostRunResponse = { run: result.run };
      sendJson(res, 202, body);
    },
  },
  {
    method: 'GET',
    path: '/runs/:runId',
    handler: ({ res, params }) => {
      const found = runner.get(params.runId ?? '');
      if (found === null) {
        sendJson(res, 404, RUN_NOT_FOUND);
        return;
      }
      const body: GetRunResponse = { run: found.run, logs: [...found.logs] };
      sendJson(res, 200, body);
    },
  },
  {
    method: 'POST',
    path: '/runs/:runId/cancel',
    handler: ({ res, params, client }) => {
      if (client !== 'extension') {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const result = runner.cancel(params.runId ?? '');
      if (!result.ok) {
        sendJson(res, result.status, result.body);
        return;
      }
      const body: CancelRunResponse = { run: result.run };
      sendJson(res, 200, body);
    },
  },
];
