import { z } from 'zod';

// spec §6.1.10 — ~/.csspicker/runtime.json { pid, port, version } (토큰 미기록)
export const RuntimeFileSchema = z.object({
  pid: z.number().int().min(1),
  port: z.number().int().min(1).max(65535),
  version: z.string(), // 데몬 패키지 버전
});

export type RuntimeFile = z.infer<typeof RuntimeFileSchema>;
