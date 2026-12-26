import {
  PostStylePreviewGenerateRequestSchema,
  PostUnparsedRequestsSchema,
  PutUnparsedRequestsSchema,
  type GetStylePreviewConfigResponse,
  type StylePreviewErrorCode,
} from '@csspicker/shared';
import { readJson, sendJson, sendTooManyRequests, sendZodError } from '../http/json.js';
import type { Route } from '../http/router.js';
import { FORBIDDEN_BODY } from '../security.js';
import type { StylePreviewService } from '../style-preview/service.js';
import type { UnparsedLogStore } from '../style-preview/unparsed-log-store.js';

// INT-20261224-123630 FR-7 — POST /style-previews/generate · GET /style-previews/config (extension 전용).
// INT-20261225-011036 §6.2 — GET·PUT·POST·DELETE /style-previews/unparsed (extension 전용).
export type StylePreviewsRouteDeps = {
  readonly service: StylePreviewService;
  readonly unparsedLog: UnparsedLogStore;
};

const STYLE_PREVIEW_BODY_LIMIT_BYTES = 32 * 1024;
const UNPARSED_PATH = '/style-previews/unparsed';

// 401 은 embed 의 재페어링 신호이므로 상위 인증 실패에도 쓰지 않는다.
const ERROR_STATUS: Readonly<Record<StylePreviewErrorCode, number>> = {
  'llm-not-configured': 409,
  'no-applicable-declarations': 422,
  'model-refused': 422,
  'upstream-timeout': 504,
  'upstream-auth-failed': 502,
  'upstream-rate-limited': 502,
  'upstream-error': 502,
  'invalid-model-output': 502,
};

export const createStylePreviewsRoutes = ({
  service,
  unparsedLog,
}: StylePreviewsRouteDeps): Route[] => [
  {
    method: 'POST',
    path: '/style-previews/generate',
    handler: async ({ req, res, client }) => {
      // 요청의 aborted 는 본문 수신 후 끊김을 알리지 않으므로 응답의 close 로 판정한다.
      const controller = new AbortController();
      res.once('close', () => {
        if (!res.writableFinished) {
          controller.abort();
        }
      });
      if (client !== 'extension') {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const parsed = PostStylePreviewGenerateRequestSchema.safeParse(
        await readJson(req, STYLE_PREVIEW_BODY_LIMIT_BYTES),
      );
      if (controller.signal.aborted) {
        return;
      }
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const result = await service.generate(parsed.data, controller.signal);
      if (controller.signal.aborted || result.kind === 'aborted') {
        return;
      }
      if (result.kind === 'limited') {
        sendTooManyRequests(res, result.reason, result.retryAfterMs);
        return;
      }
      if (result.kind === 'error') {
        sendJson(res, ERROR_STATUS[result.code], { error: result.code });
        return;
      }
      sendJson(res, 200, result.response);
    },
  },
  {
    method: 'GET',
    path: '/style-previews/config',
    handler: async ({ res, client }) => {
      if (client !== 'extension') {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const body: GetStylePreviewConfigResponse = await service.config();
      sendJson(res, 200, body);
    },
  },
  {
    method: 'GET',
    path: UNPARSED_PATH,
    handler: async ({ res, client }) => {
      if (client !== 'extension') {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      sendJson(res, 200, await unparsedLog.read());
    },
  },
  {
    method: 'PUT',
    path: UNPARSED_PATH,
    handler: async ({ req, res, client }) => {
      if (client !== 'extension') {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const parsed = PutUnparsedRequestsSchema.safeParse(
        await readJson(req, STYLE_PREVIEW_BODY_LIMIT_BYTES),
      );
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      sendJson(res, 200, await unparsedLog.setEnabled(parsed.data.enabled));
    },
  },
  {
    method: 'POST',
    path: UNPARSED_PATH,
    handler: async ({ req, res, client }) => {
      if (client !== 'extension') {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const parsed = PostUnparsedRequestsSchema.safeParse(
        await readJson(req, STYLE_PREVIEW_BODY_LIMIT_BYTES),
      );
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      sendJson(res, 200, { recorded: await unparsedLog.append(parsed.data.entries) });
    },
  },
  {
    method: 'DELETE',
    path: UNPARSED_PATH,
    handler: async ({ res, client }) => {
      if (client !== 'extension') {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      sendJson(res, 200, await unparsedLog.clear());
    },
  },
];
