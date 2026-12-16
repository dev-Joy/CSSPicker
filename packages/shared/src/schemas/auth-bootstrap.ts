import { z } from 'zod';

// spec §6.1.15 (INT-20261215-140847) — POST /auth/bootstrap 응답. 마스터 토큰은 포함하지 않는다.
export const BootstrapTokenResponseSchema = z.object({
  token: z.string().min(16),
  originKey: z.string().min(1),
  expiresAt: z.string().datetime(),
});

export type BootstrapTokenResponse = z.infer<typeof BootstrapTokenResponseSchema>;
