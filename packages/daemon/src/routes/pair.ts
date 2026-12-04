import type { Route } from '../http/router.js';
import { renderPairPage } from '../pair-page.js';

// spec §6.4.3 GET /pair — 1차(Host) 검증만 적용
export const createPairRoutes = (deps: {
  readonly getPort: () => number;
  readonly token: string;
}): Route[] => [
  {
    method: 'GET',
    path: '/pair',
    auth: 'host-only',
    handler: ({ res }) => {
      const page = renderPairPage({ port: deps.getPort(), token: deps.token });
      res.writeHead(200, { ...page.headers, 'Content-Length': Buffer.byteLength(page.html) });
      res.end(page.html);
    },
  },
];
