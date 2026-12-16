import { z } from 'zod';
import { MAX_RUN_CHANGE_IDS } from '../constants.js';

// INT-20261215-140846 · 코어 spec §6.1.14 — Headless 코딩 에이전트 CLI 실행기 계약.
export const AGENT_ADAPTER_IDS = ['claude', 'codex', 'opencode', 'gemini'] as const;
export const AgentAdapterIdSchema = z.enum(AGENT_ADAPTER_IDS);
export type AgentAdapterId = z.infer<typeof AgentAdapterIdSchema>;

export const AgentPreferenceSchema = z.enum(['auto', ...AGENT_ADAPTER_IDS]);
export type AgentPreference = z.infer<typeof AgentPreferenceSchema>;

export const RUN_STATUSES = ['running', 'completed', 'failed', 'cancelled'] as const;
export const RunStatusSchema = z.enum(RUN_STATUSES);
export type RunStatus = z.infer<typeof RunStatusSchema>;

export const RunLogStreamSchema = z.enum(['stdout', 'stderr']);
export type RunLogStreamName = z.infer<typeof RunLogStreamSchema>;

export const DetectedAgentSchema = z.object({
  id: AgentAdapterIdSchema,
  displayName: z.string(),
  available: z.boolean(),
  version: z.string().nullable(),
  binaryPath: z.string().nullable(), // 홈 디렉터리 접두는 '~' 로 치환해 노출
  reason: z.string().nullable(),
});
export type DetectedAgent = z.infer<typeof DetectedAgentSchema>;

export const RunSummarySchema = z.object({
  runId: z.string(),
  agentId: AgentAdapterIdSchema,
  status: RunStatusSchema,
  projectRoot: z.string(),
  changeIds: z.array(z.string()).min(1),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime().nullable(),
  exitCode: z.number().int().nullable(),
  errorMessage: z.string().nullable(),
});
export type RunSummary = z.infer<typeof RunSummarySchema>;

export const RunLogEntrySchema = z.object({
  seq: z.number().int().nonnegative(),
  stream: RunLogStreamSchema,
  text: z.string(),
  timestamp: z.string().datetime(),
  truncated: z.boolean().optional(),
});
export type RunLogEntry = z.infer<typeof RunLogEntrySchema>;

/** ~/.csspicker/agent-config.json (0600) 영속 형식. */
export const AgentConfigFileSchema = z.object({
  preference: AgentPreferenceSchema,
  updatedAt: z.string().datetime(),
});
export type AgentConfigFile = z.infer<typeof AgentConfigFileSchema>;

export const GetAgentsQuerySchema = z.object({
  refresh: z.enum(['1', 'true']).optional(),
});
export type GetAgentsQuery = z.infer<typeof GetAgentsQuerySchema>;

export const GetAgentsResponseSchema = z.object({
  agents: z.array(DetectedAgentSchema),
  preference: AgentPreferenceSchema,
  activeAgentId: AgentAdapterIdSchema.nullable(),
});
export type GetAgentsResponse = z.infer<typeof GetAgentsResponseSchema>;

export const PutAgentConfigRequestSchema = z.object({ preference: AgentPreferenceSchema });
export type PutAgentConfigRequest = z.infer<typeof PutAgentConfigRequestSchema>;

export const PutAgentConfigResponseSchema = z.object({
  preference: AgentPreferenceSchema,
  activeAgentId: AgentAdapterIdSchema.nullable(),
});
export type PutAgentConfigResponse = z.infer<typeof PutAgentConfigResponseSchema>;

/** strict — binary·args 등 임의 실행 경로·플래그 주입 키를 거부한다. */
export const PostRunRequestSchema = z
  .object({
    changeIds: z.array(z.string().min(1)).min(1).max(MAX_RUN_CHANGE_IDS),
    agentId: AgentAdapterIdSchema.optional(),
    projectRoot: z.string().optional(),
  })
  .strict();
export type PostRunRequest = z.infer<typeof PostRunRequestSchema>;

export const PostRunResponseSchema = z.object({ run: RunSummarySchema });
export type PostRunResponse = z.infer<typeof PostRunResponseSchema>;

export const GetRunResponseSchema = z.object({
  run: RunSummarySchema,
  logs: z.array(RunLogEntrySchema),
});
export type GetRunResponse = z.infer<typeof GetRunResponseSchema>;

export const CancelRunResponseSchema = z.object({ run: RunSummarySchema });
export type CancelRunResponse = z.infer<typeof CancelRunResponseSchema>;

export const RUN_ERROR_CODES = [
  'project-root-unresolved',
  'no-available-agent',
  'changes-not-found',
  'run-already-active',
  'changes-already-claimed',
  'run-not-found',
  'run-not-active',
] as const;
export const RunErrorSchema = z.object({
  error: z.enum(RUN_ERROR_CODES),
  message: z.string(),
  activeRunId: z.string().optional(),
  changeIds: z.array(z.string()).optional(),
});
export type RunError = z.infer<typeof RunErrorSchema>;
export type RunErrorCode = RunError['error'];
