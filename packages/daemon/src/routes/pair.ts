import type { PairCodeResponse } from '@csspicker/shared';
import { sendJson } from '../http/json.js';
import type { Route } from '../http/router.js';
import { renderPairPage } from '../pair-page.js';
import type { PairCodeStore } from '../pair-code.js';
import { FORBIDDEN_BODY, headerValue, isExtensionOrigin } from '../security.js';

// spec §6.4.3 — GET /pair?code=<one-time> 은 1차(Host) 검증 + 코드 검증만 적용한다.
// POST /pair/code 는 2차(토큰) 인증이 필요한 `csspicker-daemon pair` 전용 코드 발급 경로다.
export const createPairRoutes = (deps: {
  readonly getPort: () => number;
  readonly token: string;
  readonly codes: PairCodeStore;
  readonly extensionIds: readonly string[] | null;
}): Route[] => [
  {
    method: 'GET',
    path: '/pair',
    auth: 'host-only',
    handler: ({ req, res, url }) => {
      // FR-08 · D-03 — Origin/Host 검증 실패는 403 선차단(페어링 실패 카운트 미계상).
      const origin = headerValue(req.headers.origin);
      if (origin !== undefined && !isExtensionOrigin(origin, deps.extensionIds)) {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const code = url.searchParams.get('code');
      if (code === null || code.length === 0 || !deps.codes.consume(code)) {
        // E-27: 누락·만료·재사용·불일치는 401 이며 토큰·코드를 응답에 포함하지 않는다.
        sendJson(res, 401, { error: 'invalid-pair-code' });
        return;
      }
      const page = renderPairPage({ port: deps.getPort(), token: deps.token });
      res.writeHead(200, { ...page.headers, 'Content-Length': Buffer.byteLength(page.html) });
      res.end(page.html);
    },
  },
  {
    method: 'POST',
    path: '/pair/code',
    handler: ({ req, res }) => {
      // spec §6.4.4 — `csspicker-daemon pair`(Origin 없는 Node) 전용 경로다.
      // Extension Origin 요청은 토큰이 유효해도 403 으로 거부한다(전역 Origin 허용 로직과 별개).
      if (headerValue(req.headers.origin) !== undefined) {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const body: PairCodeResponse = deps.codes.issue();
      sendJson(res, 200, body);
    },
  },
];
