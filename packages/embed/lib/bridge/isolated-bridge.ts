import { CORE_BRIDGE_MESSAGE_TYPES } from '@csspicker/shared';
import { MAIN_READY_EVENT } from '../constants';
import {
  isPickResultPayload,
  type PickRequestPayload,
  type PickResultPayload,
} from '../pick/run-pick';
import {
  isTrustedMessage,
  postEnvelope,
  type BridgeMessageEventLike,
  type BridgeWindow,
} from './envelope';

// ISOLATED world 측 브리지: 세션 nonce 를 MAIN 에 전달(NONCE_HANDSHAKE)하고,
// source·origin·ns·nonce 검증(§6.4.2)을 통과한 PICK_RESULT 만 중계한다. 그 외는 폐기(E-18).

export type IsolatedWindow = BridgeWindow & {
  addEventListener(type: 'message', listener: (event: BridgeMessageEventLike) => void): void;
  addEventListener(type: typeof MAIN_READY_EVENT, listener: () => void): void;
  removeEventListener(type: 'message', listener: (event: BridgeMessageEventLike) => void): void;
  removeEventListener(type: typeof MAIN_READY_EVENT, listener: () => void): void;
};

export type IsolatedBridgeOptions = {
  readonly win: IsolatedWindow;
  readonly nonce: string;
  readonly onPickResult: (payload: PickResultPayload) => void;
};

export type IsolatedBridge = {
  install(): () => void;
  requestPick(payload: PickRequestPayload): void;
};

export const createIsolatedBridge = (options: IsolatedBridgeOptions): IsolatedBridge => {
  const { win, nonce } = options;

  const postHandshake = (): void => {
    postEnvelope(win, CORE_BRIDGE_MESSAGE_TYPES.NONCE_HANDSHAKE, nonce, null);
  };

  const onMessage = (event: BridgeMessageEventLike): void => {
    if (
      !isTrustedMessage(event, nonce, win) ||
      event.data.type !== CORE_BRIDGE_MESSAGE_TYPES.PICK_RESULT ||
      !isPickResultPayload(event.data.payload)
    ) {
      return;
    }
    options.onPickResult(event.data.payload);
  };

  return {
    install() {
      win.addEventListener('message', onMessage);
      win.addEventListener(MAIN_READY_EVENT, postHandshake);
      postHandshake();
      return () => {
        win.removeEventListener('message', onMessage);
        win.removeEventListener(MAIN_READY_EVENT, postHandshake);
      };
    },
    requestPick(payload) {
      postEnvelope(win, CORE_BRIDGE_MESSAGE_TYPES.PICK_REQUEST, nonce, payload);
    },
  };
};
