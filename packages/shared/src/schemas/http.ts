import { z } from 'zod';
import {
  MAX_ITEMS_PER_REQUEST,
  MAX_PREVIEW_FEEDBACK_LENGTH,
  MAX_PREVIEW_TITLE_LENGTH,
  MAX_PREVIEW_VARIANTS,
} from '../constants.js';
import {
  ChangeWarningSchema,
  PendingChangeDraftInputSchema,
  PendingChangeSchema,
} from './pending-change.js';
import {
  PREVIEW_DECISION_ACTIONS,
  PREVIEW_STATUSES,
  PreviewSessionSchema,
  PreviewVariantSchema,
} from './preview.js';
import {
  ProjectRootBindingSchema,
  ProjectRootCandidateSchema,
  ProjectRootResolutionSchema,
} from './verification.js';

// spec §6.4.4 — 요청·응답 본문 스키마. 검증 실패 시 400 { error: 'invalid-request', issues }.

/** 쿼리 문자열 불리언: 'true' | 'false' 문자열 또는 불리언을 받아 불리언으로 변환한다. */
const QueryBooleanSchema = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((value) => value === true || value === 'true');

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  service: z.literal('csspicker-daemon'), // Extension 포트 프로브 식별자(§6.4.6)
  version: z.string(), // 데몬 패키지 버전
  pendingCount: z.number().int().min(0),
  claimedCount: z.number().int().min(0),
});

export const PostChangesRequestSchema = z
  .object({ items: z.array(PendingChangeDraftInputSchema).max(MAX_ITEMS_PER_REQUEST) })
  .superRefine((value, ctx) => {
    // [초안] 한 요청 내 clientChangeId 중복은 400 invalid-request
    const seen = new Set<string>();
    value.items.forEach((item, index) => {
      if (seen.has(item.clientChangeId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'clientChangeId'],
          message: 'duplicate clientChangeId in request',
        });
      }
      seen.add(item.clientChangeId);
    });
  });
export const PostChangesResponseSchema = z.object({ changes: z.array(PendingChangeSchema) });

export const PendingQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).optional(),
  workspaceRoot: z.string().min(1).optional(),
  includeClaimed: QueryBooleanSchema.optional(), // [초안] Extension 재동기화용
  acceptKinds: z
    .string()
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    )
    .optional(), // spec §6.1.20 — 소비자가 받을 수 있는 확장 변경 종류
});
export const PendingResponseSchema = z.object({
  changes: z.array(PendingChangeSchema),
  warnings: z.array(ChangeWarningSchema).optional(),
});

/** POST /changes/claim — pending → claimed 선점(spec §6.1.10). */
export const ClaimRequestSchema = z.object({
  ids: z.array(z.string()).optional(), // 지정 시 해당 pending 항목만 선점
  limit: z.number().int().min(1).optional(),
  workspaceRoot: z.string().optional(), // [초안] §6.6.5 격리 필터(FR-12)
  consumerId: z.string().optional(), // 진단용, PendingChange 미저장 [초안]
  acceptKinds: z.array(z.string()).optional(), // spec §6.1.20 — 소비자가 받을 수 있는 확장 변경 종류
});
export const ClaimResponseSchema = z.object({
  claimed: z.array(PendingChangeSchema),
  claimedAt: z.string().datetime(),
  claimToken: z.string().min(1).optional(), // INT-20261206-185959 — claimed 0건이면 생략
  warnings: z.array(ChangeWarningSchema).optional(), // [초안] workspace-root-not-provided 등
});

/** POST /pair/code — `csspicker-daemon pair` 전용 1회용 코드 발급(§6.4.3). */
export const PairCodeResponseSchema = z.object({
  code: z.string(),
  expiresAt: z.string().datetime(),
});

export const SkippedItemSchema = z.object({ id: z.string(), reason: z.string() });
export const AppliedRequestSchema = z.object({
  ids: z.array(z.string()), // 최소 0개 — 빈 배열 허용(§6.5-2), .min(1) 금지
  skipped: z.array(SkippedItemSchema).optional(),
  claimToken: z.string().min(1).optional(), // claimed 항목 포함 시 필수(INT-20261206-185959 Q2)
});
export const AppliedResponseSchema = z.object({
  appliedIds: z.array(z.string()),
  skippedIds: z.array(z.string()),
  notFoundIds: z.array(z.string()),
});

export const ReleaseRequestSchema = z.object({
  ids: z.array(z.string()),
  claimToken: z.string().min(1).optional(), // MCP 필수, Extension 강제 해제는 생략 허용(INT-20261206-185959 Q1)
});
export const ReleaseResponseSchema = z.object({
  releasedIds: z.array(z.string()),
  notFoundIds: z.array(z.string()),
});

/** POST /changes/renew — claimed 항목 claimedAt 연장(heartbeat 겸용, INT-20261206-185959). */
export const RenewRequestSchema = z.object({
  ids: z.array(z.string()).min(1),
  claimToken: z.string().min(1),
});
export const RenewResponseSchema = z.object({
  renewedIds: z.array(z.string()),
  notFoundIds: z.array(z.string()),
  claimedAt: z.string().datetime(),
});

export const DeleteChangeResponseSchema = z.object({ deleted: z.boolean() });

/** GET /changes?ids=a,b — [초안] 종결 포함 상태 조회(재동기화). */
export const GetChangesQuerySchema = z.object({
  ids: z.string().transform((value) => value.split(',').filter((id) => id.length > 0)),
});
export const GetChangesResponseSchema = z.object({
  changes: z.array(PendingChangeSchema),
  notFoundIds: z.array(z.string()),
});

export const ProjectRootsResponseSchema = z.object({ bindings: z.array(ProjectRootBindingSchema) });
export const PutProjectRootRequestSchema = z.object({
  origin: z.string(),
  projectRoot: z.string(),
});
export const PutProjectRootResponseSchema = z.object({ binding: ProjectRootBindingSchema });
export const DeleteProjectRootQuerySchema = z.object({ origin: z.string() });
export const DeleteProjectRootResponseSchema = z.object({ deleted: z.boolean() });
// INT-20261217-182318 §6.6.1 — 루트 후보 조회·후보 고정(루프백 Origin 한정)
export const ProjectRootCandidatesQuerySchema = z.object({ origin: z.string().min(1) });
export const ProjectRootCandidatesResponseSchema = z.object({
  origin: z.string(),
  resolution: ProjectRootResolutionSchema,
  candidates: z.array(ProjectRootCandidateSchema),
});
export const BindProjectRootRequestSchema = z.object({
  origin: z.string(),
  projectRoot: z.string(),
});
export const BindProjectRootResponseSchema = z.object({ binding: ProjectRootBindingSchema });

/** [초안] POST /screenshots 요청 본문(base64 data URL). */
export const ScreenshotUploadRequestSchema = z.object({ dataUrl: z.string() });
export const ScreenshotUploadResponseSchema = z.object({ screenshotId: z.string() });

/** INT-20261215-143721 §6.4 — 에이전트 라이브 프리뷰 HTTP 요청·응답 스키마. */
export const PostPreviewRequestSchema = z
  .object({
    title: z.string().min(1).max(MAX_PREVIEW_TITLE_LENGTH),
    variants: z.array(PreviewVariantSchema).min(1).max(MAX_PREVIEW_VARIANTS),
    activeVariantId: z.string().min(1).optional(),
    workspaceRoot: z.string().optional(),
    tabId: z.number().int().positive().optional(),
    origin: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.variants.forEach((variant, index) => {
      if (seen.has(variant.variantId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['variants', index, 'variantId'],
          message: 'duplicate variantId in request',
        });
      }
      seen.add(variant.variantId);
    });
    if (value.activeVariantId !== undefined && !seen.has(value.activeVariantId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['activeVariantId'],
        message: 'activeVariantId must match one of variants',
      });
    }
  });
export const PostPreviewResponseSchema = z.object({ preview: PreviewSessionSchema });

export const GetPreviewsQuerySchema = z.object({
  status: z.enum(PREVIEW_STATUSES).optional(),
  workspaceRoot: z.string().min(1).optional(),
  includeClosed: QueryBooleanSchema.optional(),
});
export const GetPreviewsResponseSchema = z.object({ previews: z.array(PreviewSessionSchema) });
export const GetPreviewResponseSchema = z.object({ preview: PreviewSessionSchema });

export const PostPreviewDecisionRequestSchema = z
  .object({
    action: z.enum(PREVIEW_DECISION_ACTIONS),
    variantId: z.string().min(1).optional(),
    feedback: z.string().max(MAX_PREVIEW_FEEDBACK_LENGTH).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.action === 'select' && value.variantId === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['variantId'],
        message: 'variantId is required when action is select',
      });
    }
    if (
      value.action === 'revise' &&
      (value.feedback === undefined || value.feedback.trim().length === 0)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['feedback'],
        message: 'feedback is required when action is revise',
      });
    }
  });
export const PostPreviewDecisionResponseSchema = z.object({ preview: PreviewSessionSchema });

export const PostPreviewsClearRequestSchema = z.object({
  previewIds: z.array(z.string().min(1)).optional(),
});
export const PostPreviewsClearResponseSchema = z.object({
  clearedIds: z.array(z.string()),
  notFoundIds: z.array(z.string()),
});

export const InvalidRequestErrorSchema = z.object({
  error: z.literal('invalid-request'),
  issues: z.array(z.unknown()),
});
export const UnauthorizedErrorSchema = z.object({
  error: z.literal('unauthorized'),
  repairRequired: z.literal(true),
});
export const ForbiddenErrorSchema = z.object({ error: z.literal('forbidden') });
export const NotFoundErrorSchema = z.object({ error: z.literal('not-found') });
export const ConflictErrorSchema = z.object({
  error: z.literal('conflict'),
  message: z.string(),
});
/** INT-20261206-185959 Q3 — claimToken 불일치·누락 409(토큰 원문 미포함). */
export const ClaimTokenMismatchErrorSchema = z.object({
  error: z.literal('claim-token-mismatch'),
  message: z.string(),
});

/** INT-20261206-130548 §6.4.4 — 과부하·큐 초과 429(400 스키마 오류와 분리). */
export const TOO_MANY_REQUESTS_REASONS = ['queue-full', 'concurrency-limit', 'rate-limit'] as const;
export const TooManyRequestsErrorSchema = z.object({
  error: z.literal('too-many-requests'),
  reason: z.enum(TOO_MANY_REQUESTS_REASONS),
  retryAfterMs: z.number().int().positive(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type PostChangesRequest = z.infer<typeof PostChangesRequestSchema>;
export type PostChangesResponse = z.infer<typeof PostChangesResponseSchema>;
export type PendingQuery = z.infer<typeof PendingQuerySchema>;
export type PendingResponse = z.infer<typeof PendingResponseSchema>;
export type ClaimRequest = z.infer<typeof ClaimRequestSchema>;
export type ClaimResponse = z.infer<typeof ClaimResponseSchema>;
export type PairCodeResponse = z.infer<typeof PairCodeResponseSchema>;
export type SkippedItem = z.infer<typeof SkippedItemSchema>;
export type AppliedRequest = z.infer<typeof AppliedRequestSchema>;
export type AppliedResponse = z.infer<typeof AppliedResponseSchema>;
export type ReleaseRequest = z.infer<typeof ReleaseRequestSchema>;
export type ReleaseResponse = z.infer<typeof ReleaseResponseSchema>;
export type RenewRequest = z.infer<typeof RenewRequestSchema>;
export type RenewResponse = z.infer<typeof RenewResponseSchema>;
export type DeleteChangeResponse = z.infer<typeof DeleteChangeResponseSchema>;
export type GetChangesQuery = z.infer<typeof GetChangesQuerySchema>;
export type GetChangesResponse = z.infer<typeof GetChangesResponseSchema>;
export type ProjectRootsResponse = z.infer<typeof ProjectRootsResponseSchema>;
export type PutProjectRootRequest = z.infer<typeof PutProjectRootRequestSchema>;
export type PutProjectRootResponse = z.infer<typeof PutProjectRootResponseSchema>;
export type DeleteProjectRootQuery = z.infer<typeof DeleteProjectRootQuerySchema>;
export type DeleteProjectRootResponse = z.infer<typeof DeleteProjectRootResponseSchema>;
export type ProjectRootCandidatesQuery = z.infer<typeof ProjectRootCandidatesQuerySchema>;
export type ProjectRootCandidatesResponse = z.infer<typeof ProjectRootCandidatesResponseSchema>;
export type BindProjectRootRequest = z.infer<typeof BindProjectRootRequestSchema>;
export type BindProjectRootResponse = z.infer<typeof BindProjectRootResponseSchema>;
export type ScreenshotUploadRequest = z.infer<typeof ScreenshotUploadRequestSchema>;
export type ScreenshotUploadResponse = z.infer<typeof ScreenshotUploadResponseSchema>;
export type PostPreviewRequest = z.infer<typeof PostPreviewRequestSchema>;
export type PostPreviewRequestInput = z.input<typeof PostPreviewRequestSchema>;
export type PostPreviewResponse = z.infer<typeof PostPreviewResponseSchema>;
export type GetPreviewsQuery = z.infer<typeof GetPreviewsQuerySchema>;
export type GetPreviewsResponse = z.infer<typeof GetPreviewsResponseSchema>;
export type GetPreviewResponse = z.infer<typeof GetPreviewResponseSchema>;
export type PostPreviewDecisionRequest = z.infer<typeof PostPreviewDecisionRequestSchema>;
export type PostPreviewDecisionResponse = z.infer<typeof PostPreviewDecisionResponseSchema>;
export type PostPreviewsClearRequest = z.infer<typeof PostPreviewsClearRequestSchema>;
export type PostPreviewsClearResponse = z.infer<typeof PostPreviewsClearResponseSchema>;
export type InvalidRequestError = z.infer<typeof InvalidRequestErrorSchema>;
export type UnauthorizedError = z.infer<typeof UnauthorizedErrorSchema>;
export type ForbiddenError = z.infer<typeof ForbiddenErrorSchema>;
export type NotFoundError = z.infer<typeof NotFoundErrorSchema>;
export type ConflictError = z.infer<typeof ConflictErrorSchema>;
export type ClaimTokenMismatchError = z.infer<typeof ClaimTokenMismatchErrorSchema>;
export type TooManyRequestsReason = (typeof TOO_MANY_REQUESTS_REASONS)[number];
export type TooManyRequestsError = z.infer<typeof TooManyRequestsErrorSchema>;
