import { z } from 'zod';

// spec §6.1.1
export const ChangeStatusSchema = z.enum(['draft', 'pending', 'claimed', 'applied', 'skipped']);
export const ChangeScopeSchema = z.enum(['instance', 'component', 'slot']);
export const FiberKeySchema = z.enum(['__reactFiber$', '__reactInternalInstance$', 'unknown']);
export const SourceResolutionSchema = z.enum([
  'dataSource',
  'debugSource',
  'debugStack+sourcemap',
  'debugInfo',
  'unresolved',
]);

export const SourceLocationSchema = z.object({
  file: z.string(), // 저장: projectRoot 기준 '/'-구분자 상대경로(절대·'\'·'..' 금지) / MCP 조회: workspaceRoot 기준 재계산 상대경로 (표기: file:line:column)
  line: z.number().int().min(1), // 1-based
  column: z.number().int().min(1), // 1-based (미상 시 1)
  source: SourceResolutionSchema,
  rawFile: z.string().optional(), // 정규화 이전 원시 번들 경로/URL 보존
});

export type ChangeStatus = z.infer<typeof ChangeStatusSchema>;
export type ChangeScope = z.infer<typeof ChangeScopeSchema>;
export type FiberKey = z.infer<typeof FiberKeySchema>;
export type SourceResolution = z.infer<typeof SourceResolutionSchema>;
export type SourceLocation = z.infer<typeof SourceLocationSchema>;
