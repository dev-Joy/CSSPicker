import { randomUUID } from 'node:crypto';
import {
  ScreenshotUploadRequestSchema,
  TERMINAL_RETENTION_MS,
  type InvalidRequestError,
  type ScreenshotUploadResponse,
} from '@csspicker/shared';
import {
  BASE_RESPONSE_HEADERS,
  SCREENSHOT_BODY_LIMIT_BYTES,
  readJson,
  sendJson,
  sendZodError,
} from '../http/json.js';
import type { Route } from '../http/router.js';

// spec §6.4.4 POST /screenshots · GET /screenshots/:id (선택) — 메모리 Map, TTL 1시간
export type Screenshot = {
  readonly mime: string;
  readonly data: Buffer;
  readonly createdAt: number;
};

export type ScreenshotStore = {
  add(mime: string, data: Buffer): string;
  get(id: string): Screenshot | undefined;
  sweep(): void;
  size(): number;
};

export const createScreenshotStore = (
  options: {
    readonly now?: () => number;
    readonly ttlMs?: number;
    readonly randomUUID?: () => string;
  } = {},
): ScreenshotStore => {
  const now = options.now ?? Date.now;
  const ttlMs = options.ttlMs ?? TERMINAL_RETENTION_MS;
  const uuid = options.randomUUID ?? randomUUID;
  const items = new Map<string, Screenshot>();
  const expired = (item: Screenshot, current: number): boolean => current - item.createdAt >= ttlMs;
  return {
    add(mime, data) {
      const id = uuid();
      items.set(id, { mime, data, createdAt: now() });
      return id;
    },
    get(id) {
      const item = items.get(id);
      if (item === undefined || expired(item, now())) {
        return undefined;
      }
      return item;
    },
    sweep() {
      const current = now();
      for (const [id, item] of items) {
        if (expired(item, current)) {
          items.delete(id);
        }
      }
    },
    size: () => items.size,
  };
};

const DATA_URL_PATTERN = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

export const createScreenshotRoutes = (deps: {
  readonly screenshots: ScreenshotStore;
}): Route[] => [
  {
    method: 'POST',
    path: '/screenshots',
    handler: async ({ req, res }) => {
      const parsed = ScreenshotUploadRequestSchema.safeParse(
        await readJson(req, SCREENSHOT_BODY_LIMIT_BYTES),
      );
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const match = parsed.data.dataUrl.match(DATA_URL_PATTERN);
      if (match === null) {
        const body: InvalidRequestError = {
          error: 'invalid-request',
          issues: [
            {
              code: 'custom',
              path: ['dataUrl'],
              message: 'dataUrl must be a base64 image/png, image/jpeg or image/webp data URL',
            },
          ],
        };
        sendJson(res, 400, body);
        return;
      }
      const [, mime = '', base64 = ''] = match;
      const body: ScreenshotUploadResponse = {
        screenshotId: deps.screenshots.add(mime, Buffer.from(base64, 'base64')),
      };
      sendJson(res, 200, body);
    },
  },
  {
    method: 'GET',
    path: '/screenshots/:id',
    handler: ({ res, params }) => {
      const item = deps.screenshots.get(params.id ?? '');
      if (item === undefined) {
        sendJson(res, 404, { error: 'not-found' });
        return;
      }
      res.writeHead(200, {
        ...BASE_RESPONSE_HEADERS,
        'Content-Type': item.mime,
        'Content-Length': item.data.length,
      });
      res.end(item.data);
    },
  },
];
