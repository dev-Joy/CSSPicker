import { z } from 'zod';

// spec §6.4.3 — ~/.csspicker/runtime.json { pid, port, token }
export const RuntimeFileSchema = z.object({
  pid: z.number().int().positive(),
  port: z.number().int().min(1).max(65535),
  token: z.string().min(32),
});

export type RuntimeFile = z.infer<typeof RuntimeFileSchema>;
