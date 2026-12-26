import { z } from 'zod';
import { DomMoveMutationSchema } from './dom-move.js';
import { ParentResolutionSchema } from './parent-change.js';
import { ChangeWarningSchema } from './pending-change.js';
import { ReactTargetSchema } from './react-target.js';
import { RunLogEntrySchema, RunSummarySchema } from './runner.js';
import { SourceAnchorVerificationSchema } from './verification.js';

// spec §6.4.5 — 서버 → 클라이언트 이벤트 { type, payload }
const IdsWithTabPayloadSchema = z.object({
  ids: z.array(z.string()),
  tabId: z.number().int().optional(),
});

// INT-20261217-182318 §6.6.1 — 재검증 갱신 항목·payload
export const ChangeRevalidatedItemSchema = z.object({
  id: z.string(),
  reactTarget: ReactTargetSchema,
  verification: SourceAnchorVerificationSchema.optional(),
  warnings: z.array(ChangeWarningSchema),
  mutation: DomMoveMutationSchema.optional(),
  parentResolution: ParentResolutionSchema.optional(), // INT-20261225-011031
});

export const ChangeRevalidatedPayloadSchema = z.object({
  tabId: z.number().int().optional(),
  updates: z.array(ChangeRevalidatedItemSchema).min(1),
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
  z.object({
    type: z.literal('change:revalidated'), // INT-20261217-182318 — 루트 확정 재검증 갱신
    payload: ChangeRevalidatedPayloadSchema,
  }),
  z.object({
    type: z.literal('preview:created'), // INT-20261215-143721 — POST /previews 생성 알림
    payload: z.object({
      previewId: z.string().min(1),
      tabId: z.number().int().optional(),
    }),
  }),
  z.object({
    type: z.literal('preview:updated'), // INT-20261215-143721 — 시안 전환(select) 알림
    payload: z.object({
      previewId: z.string().min(1),
      activeVariantId: z.string().min(1),
      tabId: z.number().int().optional(),
    }),
  }),
  z.object({
    type: z.literal('preview:decided'), // INT-20261215-143721 — approve/reject/revise 알림
    payload: z.object({
      previewId: z.string().min(1),
      status: z.enum(['approved', 'rejected']),
      approvedVariantId: z.string().min(1).optional(),
      tabId: z.number().int().optional(),
    }),
  }),
  z.object({
    type: z.literal('preview:cleared'), // INT-20261215-143721 — 정리/만료 알림
    payload: z.object({
      previewIds: z.array(z.string()),
      tabId: z.number().int().optional(),
    }),
  }),
  // INT-20261215-140846 — Headless CLI 실행 상태·로그 스트림
  z.object({ type: z.literal('run:started'), payload: z.object({ run: RunSummarySchema }) }),
  z.object({
    type: z.literal('run:log'),
    payload: z.object({ runId: z.string(), entry: RunLogEntrySchema }),
  }),
  z.object({ type: z.literal('run:completed'), payload: z.object({ run: RunSummarySchema }) }),
  z.object({ type: z.literal('run:failed'), payload: z.object({ run: RunSummarySchema }) }),
  z.object({ type: z.literal('run:cancelled'), payload: z.object({ run: RunSummarySchema }) }),
]);

export type ChangeRevalidatedItem = z.infer<typeof ChangeRevalidatedItemSchema>;
export type ChangeRevalidatedPayload = z.infer<typeof ChangeRevalidatedPayloadSchema>;
export type WsServerEvent = z.infer<typeof WsServerEventSchema>;
export type WsServerEventType = WsServerEvent['type'];
