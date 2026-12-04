import { z } from 'zod';

// spec §6.4.5 — 서버 → 클라이언트 이벤트 { type, payload }
const IdsWithTabPayloadSchema = z.object({
  ids: z.array(z.string()),
  tabId: z.number().int().optional(),
});

export const WsServerEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('change:claimed'), payload: IdsWithTabPayloadSchema }),
  z.object({ type: z.literal('change:applied'), payload: IdsWithTabPayloadSchema }),
  z.object({
    type: z.literal('change:skipped'),
    payload: z.object({
      items: z.array(
        z.object({ id: z.string(), reason: z.string(), tabId: z.number().int().optional() }),
      ),
    }),
  }),
  z.object({
    type: z.literal('change:released'), // [초안] claimed → pending 복귀
    payload: z.object({ ids: z.array(z.string()) }),
  }),
  z.object({
    type: z.literal('change:pending'), // [초안] POST /changes 적재 알림
    payload: IdsWithTabPayloadSchema,
  }),
]);

export type WsServerEvent = z.infer<typeof WsServerEventSchema>;
export type WsServerEventType = WsServerEvent['type'];
