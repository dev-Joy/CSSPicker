import { z } from 'zod';

// spec §6.1.5
export const ProjectRootResolutionSourceSchema = z.enum([
  'manual-binding',
  'absolute-path-walkup',
  'page-hint-walkup',
  'port-process-cwd',
  'wsl-bridge-cwd',
  'port-cwd-fallback',
  'workspace-root-cross-check',
  'unresolved',
]);
export const SourceConfidenceSchema = z.enum(['exact', 'anchored', 'ambiguous']);

export const SourceAnchorVerificationSchema = z.object({
  confidence: SourceConfidenceSchema,
  projectRoot: z.string().optional(), // 경로 기준점 SSOT(realpath 검증된 절대경로) — location.file 은 이 기준 상대경로
  rootResolutionSource: ProjectRootResolutionSourceSchema,
  resolvedFile: z.string().optional(), // realpath 검증 완료 projectRoot 내부 절대경로
  resolvedRelativeFile: z.string().optional(), // projectRoot 기준 상대경로, MCP 조회 시 workspaceRoot 기준으로 동반 재계산
  originalLine: z.number().int().min(1),
  originalColumn: z.number().int().min(1),
  resolvedLine: z.number().int().min(1).optional(),
  resolvedColumn: z.number().int().min(1).optional(),
  lineDelta: z.number().int().min(-5).max(5).optional(),
  matchCount: z.number().int().min(0),
  candidateFiles: z.array(z.string()).optional(), // 동명 파일 충돌 시 후보
  reason: z.string().optional(), // §6.1.8 reason 코드
});

export const ProjectRootBindingSchema = z.object({
  origin: z.string(), // normalizeOriginKey 적용 값
  projectRoot: z.string(), // 실존 절대경로
  source: ProjectRootResolutionSourceSchema,
  updatedAt: z.string().datetime(),
});

export const ProjectRootResolutionSchema = z.object({
  projectRoot: z.string().optional(),
  source: ProjectRootResolutionSourceSchema,
  reason: z.string().optional(), // §6.1.8 reason 코드
});

export const ProjectRootCandidateSchema = z.object({
  projectRoot: z.string(), // 실존 절대경로(realpath·가드 통과)
  source: ProjectRootResolutionSourceSchema,
  hint: z.string().optional(), // 후보 산출에 기여한 경로 힌트
});

export type ProjectRootResolutionSource = z.infer<typeof ProjectRootResolutionSourceSchema>;
export type SourceConfidence = z.infer<typeof SourceConfidenceSchema>;
export type SourceAnchorVerification = z.infer<typeof SourceAnchorVerificationSchema>;
export type ProjectRootBinding = z.infer<typeof ProjectRootBindingSchema>;
export type ProjectRootResolutionSummary = z.infer<typeof ProjectRootResolutionSchema>;
export type ProjectRootCandidate = z.infer<typeof ProjectRootCandidateSchema>;
