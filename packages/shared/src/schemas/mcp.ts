import { z } from 'zod';
import { STYLE_REQUEST_MAX_LENGTH } from '../constants.js';
import { PostPreviewRequestSchema, SkippedItemSchema } from './http.js';
import {
  ChangeWarningSchema,
  DomMovePendingChangeSchema,
  PendingChangeBaseSchema,
  TextChangePendingChangeSchema,
  refineSkipReason,
} from './pending-change.js';
import { refineStructuredRequests } from './structured-request.js';

// spec §6.5 — MCP stdio 도구 인자. mark_changes_applied → AppliedResponse, release_changes → ReleaseResponse 는
// http.ts 응답 스키마를 재사용한다. list_pending_changes 결과는 styleRequest 를 제거하고
// userDesiredVisualResult 라벨 필드로만 노출하는 MCP 전용 view(McpListPendingResultSchema — INT-20261206-005538 D-S6).
export const ListPendingChangesArgsSchema = z.object({
  limit: z.number().int().min(1).optional(),
  workspaceRoot: z.string().optional(),
  claim: z.boolean().optional(),
});

export const MarkChangesAppliedArgsSchema = z.object({
  ids: z.array(z.string()), // 최소 0개 — .min(1) 금지(§6.5-2)
  skipped: z.array(SkippedItemSchema).optional(),
  claimToken: z.string().min(1).optional(), // list_pending_changes({ claim: true }) 발급 토큰
});

export const GetScreenshotArgsSchema = z.object({ screenshotId: z.string() });

export const ReleaseChangesArgsSchema = z.object({
  ids: z.array(z.string()),
  claimToken: z.string().min(1).optional(),
});

/** INT-20261206-185959 — renew_changes 도구 인자(POST /changes/renew). */
export const RenewChangesArgsSchema = z.object({
  ids: z.array(z.string()).min(1),
  claimToken: z.string().min(1),
});

/** INT-20261215-143721 §6.6 — preview_styles 도구 인자(POST /previews). */
export const PreviewStylesArgsSchema = PostPreviewRequestSchema;

/** INT-20261215-143721 §6.6 — get_preview_status 도구 인자(GET /previews/:id 또는 GET /previews). */
export const GetPreviewStatusArgsSchema = z.object({
  previewId: z.string().min(1).optional(),
  workspaceRoot: z.string().min(1).optional(),
  includeClosed: z.boolean().optional(),
});

/** INT-20261215-143721 §6.6 — clear_preview 도구 인자(POST /previews/clear). */
export const ClearPreviewArgsSchema = z.object({
  previewIds: z.array(z.string().min(1)).optional(),
});

/** spec §6.5-5 구조화 오류 코드 ([초안] 코드명). */
export const MCP_ERROR_CODES = [
  'daemon-not-running',
  'daemon-unreachable',
  'daemon-token-mismatch',
] as const;

export const McpToolErrorSchema = z.object({
  code: z.enum(MCP_ERROR_CODES),
  message: z.string(),
  hint: z.string().optional(),
});

export type ListPendingChangesArgs = z.infer<typeof ListPendingChangesArgsSchema>;
export type MarkChangesAppliedArgs = z.infer<typeof MarkChangesAppliedArgsSchema>;
export type GetScreenshotArgs = z.infer<typeof GetScreenshotArgsSchema>;
export type ReleaseChangesArgs = z.infer<typeof ReleaseChangesArgsSchema>;
export type RenewChangesArgs = z.infer<typeof RenewChangesArgsSchema>;
export type PreviewStylesArgs = z.infer<typeof PreviewStylesArgsSchema>;
export type PreviewStylesArgsInput = z.input<typeof PreviewStylesArgsSchema>;
export type GetPreviewStatusArgs = z.infer<typeof GetPreviewStatusArgsSchema>;
export type ClearPreviewArgs = z.infer<typeof ClearPreviewArgsSchema>;
export type McpErrorCode = (typeof MCP_ERROR_CODES)[number];
export type McpToolError = z.infer<typeof McpToolErrorSchema>;

/** INT-20261206-005538 D-S6 — styleRequest 를 MCP 응답에서 노출하는 라벨 필드. */
export const USER_DESIRED_VISUAL_RESULT_LABEL = "user's desired visual result" as const;

export const UserDesiredVisualResultSchema = z.object({
  label: z.literal(USER_DESIRED_VISUAL_RESULT_LABEL),
  text: z.string().min(1).max(STYLE_REQUEST_MAX_LENGTH),
});

const MCP_EMPTY_CHANGE_MESSAGE =
  'changes.length + (rawCss ? 1 : 0) + (userDesiredVisualResult ? 1 : 0) + (parentChange?.changes.length ?? 0) must be >= 1';

/**
 * list_pending_changes 스타일 항목 view — 원본 styleRequest 키는 제거(단일 노출).
 * 불변식은 StylePendingChangeSchema 와 동일(styleRequest 자리를 userDesiredVisualResult 가 대신 계수, note 미계수).
 */
export const McpStylePendingChangeSchema = PendingChangeBaseSchema.omit({ styleRequest: true })
  .extend({
    userDesiredVisualResult: UserDesiredVisualResultSchema.optional(),
  })
  .superRefine((value, ctx) => {
    const count =
      value.changes.length +
      (value.rawCss ? 1 : 0) +
      (value.userDesiredVisualResult === undefined ? 0 : 1) +
      (value.parentChange?.changes.length ?? 0);
    if (count < 1) {
      ctx.addIssue({ code: 'custom', path: ['changes'], message: MCP_EMPTY_CHANGE_MESSAGE });
    }
    refineSkipReason(value, ctx);
    refineStructuredRequests(value, ctx);
  });

/** list_pending_changes dom_move 항목 view(spec §6.1.13·§6.5). */
export const McpDomMovePendingChangeSchema = DomMovePendingChangeSchema;

/** list_pending_changes text_change 항목 view(spec §6.1.20·§6.5). */
export const McpTextChangePendingChangeSchema = TextChangePendingChangeSchema;

export const McpPendingChangeSchema = z.union([
  McpStylePendingChangeSchema,
  McpDomMovePendingChangeSchema,
  McpTextChangePendingChangeSchema,
]);

export const MCP_DETECTED_WORKFLOWS = ['zloom'] as const;

export const McpWorkflowHintSchema = z.object({
  confirmBeforeApply: z.literal(true),
  detectedWorkflow: z.enum(MCP_DETECTED_WORKFLOWS),
  suggestedSkill: z.string().min(1),
  skipReasonPrefix: z.string().min(1),
});

export const McpListPendingResultSchema = z.object({
  changes: z.array(McpPendingChangeSchema),
  warnings: z.array(ChangeWarningSchema).optional(),
  claimToken: z.string().optional(), // claim: true 이고 선점 ≥ 1건일 때만(INT-20261206-185959)
  claimedAt: z.string().datetime().optional(), // claim: true 일 때만
  workflowHint: McpWorkflowHintSchema.optional(),
});

export type UserDesiredVisualResult = z.infer<typeof UserDesiredVisualResultSchema>;
export type McpStylePendingChange = z.infer<typeof McpStylePendingChangeSchema>;
export type McpDomMovePendingChange = z.infer<typeof McpDomMovePendingChangeSchema>;
export type McpTextChangePendingChange = z.infer<typeof McpTextChangePendingChangeSchema>;
export type McpPendingChange = z.infer<typeof McpPendingChangeSchema>;
export type McpDetectedWorkflow = (typeof MCP_DETECTED_WORKFLOWS)[number];
export type McpWorkflowHint = z.infer<typeof McpWorkflowHintSchema>;
export type McpListPendingResult = z.infer<typeof McpListPendingResultSchema>;
