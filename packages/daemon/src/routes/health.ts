import type { HealthResponse } from '@csspicker/shared';
import type { ChangeStore } from '../change-store.js';
import { sendJson } from '../http/json.js';
import type { Route } from '../http/router.js';

// spec §6.4.4 GET /health → { ok, service, version, pendingCount, claimedCount }
export const createHealthRoutes = (deps: {
  readonly store: ChangeStore;
  readonly version: string;
}): Route[] => [
  {
    method: 'GET',
    path: '/health',
    handler: ({ res }) => {
      const body: HealthResponse = {
        ok: true,
        service: 'csspicker-daemon',
        version: deps.version,
        ...deps.store.counts(),
      };
      sendJson(res, 200, body);
    },
  },
];
