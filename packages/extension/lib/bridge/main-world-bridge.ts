import { CORE_BRIDGE_MESSAGE_TYPES } from '@csspicker/shared';
import { MAIN_READY_EVENT } from '../constants';
import {
  isSameWindowEnvelope,
  isTrustedMessage,
  postEnvelope,
  type BridgeMessageEventLike,
  type BridgeWindow,
} from './envelope';

// MAIN world 측 브리지: 첫 NONCE_HANDSHAKE 의 nonce 를 1회 래치하고, 이후 동일 nonce 의 PICK_REQUEST 만 처리한다.
// MAIN world 는 데몬에 직접 fetch/WebSocket 하지 않는다(§6.4.1) — 결과는 postMessage 로 ISOLATED 에만 전달한다.
//
// [리스크: nonce 경합] MAIN·ISOLATED 와 페이지 스크립트는 같은 window 메시지 채널을 공유한다.
//  - 페이지 스크립트가 ISOLATED 보다 먼저 가짜 NONCE_HANDSHAKE 를 보내면 MAIN 이 잘못된 nonce 를 래치해
//    ISOLATED 가 PICK_RESULT 를 폐기한다(가용성 저하 = DoS 에 그침, 데이터 유출·권한 상승 없음).
//  - 페이지 스크립트는 window message 를 관찰해 nonce 를 알 수 있으므로 nonce 는 타 출처/타 프레임 메시지 차단용이다.
//    MAIN world 산출물은 본래 페이지와 같은 신뢰 수준이므로 ISOLATED 는 payload 를 스키마로 재검증한다.

export type MainWorldWindow = BridgeWindow & {
  addEventListener(type: 'message', listener: (event: BridgeMessageEventLike) => void): void;
  removeEventListener(type: 'message', listener: (event: BridgeMessageEventLike) => void): void;
  dispatchEvent(event: Event): boolean;
};

export type MainWorldBridgeHandlers = {
  /** PICK_REQUEST payload → PICK_RESULT payload(null 이면 응답하지 않음). */
  readonly onPickRequest: (payload: unknown) => unknown;
};

export type MainWorldBridge = {
  install(): () => void;
  nonce(): string | null;
};

export const createMainWorldBridge = (
  win: MainWorldWindow,
  handlers: MainWorldBridgeHandlers,
): MainWorldBridge => {
  let latchedNonce: string | null = null;

  const onMessage = (event: BridgeMessageEventLike): void => {
    if (latchedNonce === null) {
      if (
        isSameWindowEnvelope(event, win) &&
        event.data.type === CORE_BRIDGE_MESSAGE_TYPES.NONCE_HANDSHAKE
      ) {
        latchedNonce = event.data.nonce; // 1회 래치(이후 핸드셰이크는 무시)
      }
      return;
    }
    if (
      !isTrustedMessage(event, latchedNonce, win) ||
      event.data.type !== CORE_BRIDGE_MESSAGE_TYPES.PICK_REQUEST
    ) {
      return;
    }
    const result = handlers.onPickRequest(event.data.payload);
    if (result !== null && result !== undefined) {
      postEnvelope(win, CORE_BRIDGE_MESSAGE_TYPES.PICK_RESULT, latchedNonce, result);
    }
  };

  return {
    install() {
      win.addEventListener('message', onMessage);
      // ISOLATED 가 먼저 핸드셰이크를 보냈다면 놓쳤을 수 있으므로 기동 신호로 재전송을 요청한다.
      win.dispatchEvent(new CustomEvent(MAIN_READY_EVENT));
      return () => win.removeEventListener('message', onMessage);
    },
    nonce: () => latchedNonce,
  };
};
