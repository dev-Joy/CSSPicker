import { BRIDGE_NS, BridgeEnvelopeSchema, type BridgeEnvelope } from '@csspicker/shared';

// spec §6.4.2 — MAIN↔ISOLATED window.postMessage envelope 생성·검증

export type RandomSource = Pick<Crypto, 'getRandomValues'>;

export type BridgeWindow = {
  postMessage(message: unknown, targetOrigin: string): void;
  readonly location: { readonly origin: string };
};

export type BridgeMessageEventLike = {
  readonly source: unknown;
  readonly origin: string;
  readonly data: unknown;
};

const NONCE_BYTES = 16;

/** CSPRNG 16바이트(32자 hex) 세션 nonce. */
export const createNonce = (random: RandomSource = globalThis.crypto): string => {
  const bytes = random.getRandomValues(new Uint8Array(NONCE_BYTES));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

/** 동일 출처로만 전달(targetOrigin = 현재 문서 origin, '*' 금지). */
export const postEnvelope = (
  win: BridgeWindow,
  type: string,
  nonce: string,
  payload: unknown,
): void => {
  const envelope: BridgeEnvelope = { ns: BRIDGE_NS, nonce, type, payload };
  win.postMessage(envelope, win.location.origin);
};

/** envelope 형식만 검사(ns·스키마). nonce 미확정 상태의 핸드셰이크 수신에 사용한다. */
export const isSameWindowEnvelope = (
  ev: BridgeMessageEventLike,
  win: BridgeWindow,
): ev is BridgeMessageEventLike & { readonly data: BridgeEnvelope } =>
  ev.source === win &&
  ev.origin === win.location.origin &&
  BridgeEnvelopeSchema.safeParse(ev.data).success;

/**
 * 수신 검증: event.source === window AND event.origin === window.location.origin AND ns·nonce 일치.
 * 하나라도 불일치하면 false(폐기).
 */
export const isTrustedMessage = (
  ev: BridgeMessageEventLike,
  expectedNonce: string | null,
  win: BridgeWindow,
): ev is BridgeMessageEventLike & { readonly data: BridgeEnvelope } =>
  expectedNonce !== null && isSameWindowEnvelope(ev, win) && ev.data.nonce === expectedNonce;
