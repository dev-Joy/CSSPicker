import {
  isTrustedMessage,
  postEnvelope,
  type BridgeMessageEventLike,
  type BridgeWindow,
} from '../bridge/envelope';

// spec §6.4.2 — ② MAIN↔ISOLATED 메시지는 ① envelope(ns·nonce)를 그대로 재사용한다.
// ① 브리지가 nonce 를 래치·검증하므로 ② 는 같은 nonce 로 post/verify 만 수행한다.

export type BridgeWindowWithEvents = BridgeWindow & {
  addEventListener(type: 'message', listener: (event: BridgeMessageEventLike) => void): void;
  removeEventListener(type: 'message', listener: (event: BridgeMessageEventLike) => void): void;
};

export type BridgeChannelOptions = {
  readonly win: BridgeWindowWithEvents;
  /** MAIN 은 래치 전 null, ISOLATED 는 세션 nonce. */
  readonly nonce: () => string | null;
  readonly onMessage: (type: string, payload: unknown) => void;
};

export type BridgeChannel = {
  install(): () => void;
  post(type: string, payload: unknown): boolean;
};

/** nonce 가 확정된 뒤에만 전송한다(확정 전 메시지는 폐기). */
export const postBridgeMessage = (
  win: BridgeWindow,
  nonce: string | null,
  type: string,
  payload: unknown,
): boolean => {
  if (nonce === null) {
    return false;
  }
  postEnvelope(win, type, nonce, payload);
  return true;
};

export const createBridgeChannel = (options: BridgeChannelOptions): BridgeChannel => {
  const onMessage = (event: BridgeMessageEventLike): void => {
    const nonce = options.nonce();
    if (nonce === null || !isTrustedMessage(event, nonce, options.win)) {
      return;
    }
    options.onMessage(event.data.type, event.data.payload);
  };

  return {
    install() {
      options.win.addEventListener('message', onMessage);
      return () => options.win.removeEventListener('message', onMessage);
    },
    post(type, payload) {
      return postBridgeMessage(options.win, options.nonce(), type, payload);
    },
  };
};
