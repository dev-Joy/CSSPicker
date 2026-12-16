import { AUTH_BOOTSTRAP_PATH, BootstrapTokenResponseSchema } from '@csspicker/shared';
import type { BootstrapTokenStore } from '../bootstrap-tokens.js';
import { sendJson } from '../http/json.js';
import type { Route } from '../http/router.js';
import { FORBIDDEN_BODY, headerValue, isBootstrapRequestAllowed } from '../security.js';

// spec §6.4.4 · FR-05 (INT-20261215-140847) — POST /auth/bootstrap 단기·Origin 귀속 토큰 발급
export const createAuthBootstrapRoutes = (deps: {
  readonly tokens: BootstrapTokenStore;
}): Route[] => [
  {
    method: 'POST',
    path: AUTH_BOOTSTRAP_PATH,
    auth: 'public',
    handler: ({ req, res }) => {
      if (!isBootstrapRequestAllowed(req.headers)) {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      req.resume(); // 본문은 사용하지 않는다.
      const origin = headerValue(req.headers.origin);
      if (origin === undefined) {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const body = BootstrapTokenResponseSchema.parse(deps.tokens.issue(origin));
      sendJson(res, 200, body);
    },
  },
];
