import { z } from 'zod';

// spec §6.1.7
export const LayerRectSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

export type LayerRect = z.infer<typeof LayerRectSchema>;
