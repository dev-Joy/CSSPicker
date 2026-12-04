import { createNonce } from '../lib/bridge/envelope';
import { createIsolatedBridge } from '../lib/bridge/isolated-bridge';
import { LOCAL_MATCHES, RUNTIME_MESSAGE_TYPES } from '../lib/constants';
import { isPickRequestPayload } from '../lib/pick/run-pick';

// spec §6.7 — ISOLATED world: 세션 nonce 생성·MAIN 전달·수신 검증(§6.4.2) 후 chrome.runtime 으로 중계.
export default defineContentScript({
  matches: [...LOCAL_MATCHES],
  allFrames: true,
  runAt: 'document_start',
  main() {
    const nonce = createNonce();
    const bridge = createIsolatedBridge({
      win: window,
      nonce,
      onPickResult: (payload) => {
        browser.runtime
          .sendMessage({ type: RUNTIME_MESSAGE_TYPES.PICK_RESULT, payload })
          .catch(() => undefined);
      },
    });
    bridge.install();

    browser.runtime
      .sendMessage({ type: RUNTIME_MESSAGE_TYPES.BRIDGE_SESSION, nonce })
      .catch(() => undefined);

    browser.runtime.onMessage.addListener((message: unknown) => {
      if (typeof message !== 'object' || message === null) {
        return;
      }
      const { type, payload } = message as { type?: unknown; payload?: unknown };
      if (type === RUNTIME_MESSAGE_TYPES.PICK_REQUEST && isPickRequestPayload(payload)) {
        bridge.requestPick(payload);
      }
    });

    // ② 프리뷰/Overlay 모듈 마운트 지점(INT-20261204-014557 소유): ② 는 여기서 동일 nonce·bridge 로 마운트한다.
  },
});
