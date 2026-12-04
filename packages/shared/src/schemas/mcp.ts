import { z } from 'zod';
import { SkippedItemSchema } from './http.js';

// spec §6.5 — MCP stdio 도구 인자. 결과는 http.ts 응답 스키마를 재사용한다
// (list_pending_changes → { changes: PendingChange[], warnings? }, mark_changes_applied → AppliedResponse,
//  release_changes → ReleaseResponse).
export const ListPendingChangesArgsSchema = z.object({
  limit: z.number().int().min(1).optional(),
  workspaceRoot: z.string().optional(),
  claim: z.boolean().optional(),
});

export const MarkChangesAppliedArgsSchema = z.object({
  ids: z.array(z.string()), // 최소 0개 — .min(1) 금지(§6.5-2)
  skipped: z.array(SkippedItemSchema).optional(),
});

export const GetScreenshotArgsSchema = z.object({ screenshotId: z.string() });

export const ReleaseChangesArgsSchema = z.object({ ids: z.array(z.string()) });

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
export type McpErrorCode = (typeof MCP_ERROR_CODES)[number];
export type McpToolError = z.infer<typeof McpToolErrorSchema>;
