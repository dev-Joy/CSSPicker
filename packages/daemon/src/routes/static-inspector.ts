import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { EMBED_SCRIPT_PATH } from '@csspicker/shared';
import { sendJson } from '../http/json.js';
import type { Route } from '../http/router.js';
import { FORBIDDEN_BODY, isStaticInspectorRequestAllowed } from '../security.js';

// spec §6.4.4 · FR-04 (INT-20261215-140847) — GET /inspector.js 정적 번들 서빙
export const EMBED_INSPECTOR_BUNDLE_NOT_FOUND = 'INSPECTOR_BUNDLE_NOT_FOUND' as const;

/** packages/daemon/src/routes/ 기준 → packages/extension/dist/inspector.iife.js */
export const defaultInspectorBundlePath = (): string =>
  fileURLToPath(new URL('../../../extension/dist/inspector.iife.js', import.meta.url));

export type InspectorBundleLoader = {
  load(): Promise<string | null>;
  reset(): void;
};

export const createInspectorBundleLoader = (options: {
  readonly filePath: string;
  readonly readFile?: (filePath: string) => Promise<string>;
}): InspectorBundleLoader => {
  const read = options.readFile ?? ((filePath: string) => readFile(filePath, 'utf8'));
  let cached: string | null = null;
  return {
    async load() {
      if (cached !== null) {
        return cached;
      }
      try {
        const content = await read(options.filePath);
        cached = content;
        return content;
      } catch {
        // 실패는 캐시하지 않는다 — 번들 빌드 후 재요청 시 다시 읽는다.
        return null;
      }
    },
    reset() {
      cached = null;
    },
  };
};

export const createStaticInspectorRoutes = (deps: {
  readonly loader: InspectorBundleLoader;
}): Route[] => [
  {
    method: 'GET',
    path: EMBED_SCRIPT_PATH,
    auth: 'public',
    handler: async ({ req, res }) => {
      if (!isStaticInspectorRequestAllowed(req.headers)) {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const bundle = await deps.loader.load();
      if (bundle === null) {
        sendJson(res, 503, { error: EMBED_INSPECTOR_BUNDLE_NOT_FOUND });
        return;
      }
      const payload = Buffer.from(bundle, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Length': payload.length,
      });
      res.end(payload);
    },
  },
];
