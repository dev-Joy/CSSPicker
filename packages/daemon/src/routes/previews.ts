import {
  GetPreviewsQuerySchema,
  PostPreviewDecisionRequestSchema,
  PostPreviewRequestSchema,
  PostPreviewsClearRequestSchema,
  validateSafePreviewCss,
  validateSafePreviewDeclaration,
  type ConflictError,
  type GetPreviewResponse,
  type GetPreviewsResponse,
  type InvalidRequestError,
  type NotFoundError,
  type PostPreviewDecisionResponse,
  type PostPreviewRequest,
  type PostPreviewResponse,
  type PostPreviewsClearResponse,
} from '@csspicker/shared';
import {
  CHANGES_BODY_LIMIT_BYTES,
  readJson,
  sendJson,
  sendTooManyRequests,
  sendZodError,
} from '../http/json.js';
import type { Route } from '../http/router.js';
import type { PreviewStore } from '../preview-store.js';
import { FORBIDDEN_BODY } from '../security.js';

// INT-20261215-143721 §6.4 — /previews* 엔드포인트 5종
export type PreviewsRouteDeps = {
  readonly previewStore: PreviewStore;
};

const NOT_FOUND_BODY: NotFoundError = { error: 'not-found' };
const CONFLICT_BODY: ConflictError = {
  error: 'conflict',
  message: 'preview session is already closed',
};

const queryObject = (url: URL): Record<string, string> => Object.fromEntries(url.searchParams);

type SafetyIssue = {
  readonly path: readonly (string | number)[];
  readonly message: string;
};

const validatePreviewVariantsSafety = (variants: PostPreviewRequest['variants']): SafetyIssue[] => {
  const issues: SafetyIssue[] = [];
  variants.forEach((variant, variantIndex) => {
    variant.patches.forEach((patch, patchIndex) => {
      patch.declarations.forEach((declaration, declarationIndex) => {
        const check = validateSafePreviewDeclaration(declaration.property, declaration.value);
        if (!check.ok) {
          issues.push({
            path: [
              'variants',
              variantIndex,
              'patches',
              patchIndex,
              'declarations',
              declarationIndex,
            ],
            message: `unsafe preview CSS declaration: ${check.reason}`,
          });
        }
      });
      if (patch.rawCss !== undefined) {
        const check = validateSafePreviewCss(patch.rawCss);
        if (!check.ok) {
          issues.push({
            path: ['variants', variantIndex, 'patches', patchIndex, 'rawCss'],
            message: `unsafe preview rawCss: ${check.reason}`,
          });
        }
      }
    });
  });
  return issues;
};

export const createPreviewsRoutes = ({ previewStore }: PreviewsRouteDeps): Route[] => [
  // 정적 경로를 동적 경로(:id)보다 먼저 등록한다.
  {
    method: 'POST',
    path: '/previews',
    handler: async ({ req, res, client }) => {
      if (client !== 'mcp') {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const parsed = PostPreviewRequestSchema.safeParse(
        await readJson(req, CHANGES_BODY_LIMIT_BYTES),
      );
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const safetyIssues = validatePreviewVariantsSafety(parsed.data.variants);
      if (safetyIssues.length > 0) {
        const body: InvalidRequestError = { error: 'invalid-request', issues: safetyIssues };
        sendJson(res, 400, body);
        return;
      }
      const created = previewStore.create(parsed.data);
      if (!created.ok) {
        sendTooManyRequests(res, created.reason, created.retryAfterMs);
        return;
      }
      const body: PostPreviewResponse = { preview: created.preview };
      sendJson(res, 200, body);
    },
  },
  {
    method: 'GET',
    path: '/previews',
    handler: ({ res, url }) => {
      const parsed = GetPreviewsQuerySchema.safeParse(queryObject(url));
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const body: GetPreviewsResponse = { previews: previewStore.list(parsed.data) };
      sendJson(res, 200, body);
    },
  },
  {
    method: 'POST',
    path: '/previews/clear',
    handler: async ({ req, res }) => {
      const hasBody =
        (req.headers['content-length'] !== undefined && req.headers['content-length'] !== '0') ||
        req.headers['transfer-encoding'] !== undefined;
      const parsed = PostPreviewsClearRequestSchema.safeParse(
        hasBody ? await readJson(req, CHANGES_BODY_LIMIT_BYTES) : {},
      );
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const body: PostPreviewsClearResponse = previewStore.clear(parsed.data.previewIds);
      sendJson(res, 200, body);
    },
  },
  {
    method: 'GET',
    path: '/previews/:id',
    handler: ({ res, params }) => {
      const preview = previewStore.get(params.id ?? '');
      if (preview === undefined) {
        sendJson(res, 404, NOT_FOUND_BODY);
        return;
      }
      const body: GetPreviewResponse = { preview };
      sendJson(res, 200, body);
    },
  },
  {
    method: 'POST',
    path: '/previews/:id/decision',
    handler: async ({ req, res, params, client }) => {
      if (client !== 'extension') {
        sendJson(res, 403, FORBIDDEN_BODY);
        return;
      }
      const parsed = PostPreviewDecisionRequestSchema.safeParse(
        await readJson(req, CHANGES_BODY_LIMIT_BYTES),
      );
      if (!parsed.success) {
        sendZodError(res, parsed.error);
        return;
      }
      const result = previewStore.decide(params.id ?? '', parsed.data);
      if (!result.ok) {
        if (result.reason === 'not-found') {
          sendJson(res, 404, NOT_FOUND_BODY);
          return;
        }
        if (result.reason === 'conflict') {
          sendJson(res, 409, CONFLICT_BODY);
          return;
        }
        const body: InvalidRequestError = {
          error: 'invalid-request',
          issues: [{ path: ['variantId'], message: 'variantId does not exist in preview session' }],
        };
        sendJson(res, 400, body);
        return;
      }
      const body: PostPreviewDecisionResponse = { preview: result.preview };
      sendJson(res, 200, body);
    },
  },
];
