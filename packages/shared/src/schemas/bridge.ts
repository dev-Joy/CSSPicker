import { z } from 'zod';

// spec §6.4.2
export const BRIDGE_NS = '__CSSPICKER_MSG__' as const;

export const BridgeEnvelopeSchema = z.object({
  ns: z.literal(BRIDGE_NS),
  nonce: z.string().min(16), // 세션 nonce (ISOLATED가 생성해 MAIN에 1회 전달)
  type: z.string(), // ① 소유: PICK_RESULT, PICK_REQUEST, NONCE_HANDSHAKE / ② 소유 타입은 ②가 정의
  payload: z.unknown(),
});

/** ① 소유 메시지 타입. ② 소유 타입(PREVIEW_* 등)은 ②가 정의한다. */
export const CORE_BRIDGE_MESSAGE_TYPES = {
  PICK_REQUEST: 'PICK_REQUEST',
  PICK_RESULT: 'PICK_RESULT',
  NONCE_HANDSHAKE: 'NONCE_HANDSHAKE',
} as const;

export type BridgeEnvelope = z.infer<typeof BridgeEnvelopeSchema>;
export type CoreBridgeMessageType =
  (typeof CORE_BRIDGE_MESSAGE_TYPES)[keyof typeof CORE_BRIDGE_MESSAGE_TYPES];
