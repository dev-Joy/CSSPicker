import { createNonce } from '../lib/bridge/envelope';
import { createIsolatedBridge } from '../lib/bridge/isolated-bridge';
import { LOCAL_MATCHES, RUNTIME_MESSAGE_TYPES } from '../lib/constants';
import { isPickRequestPayload } from '../lib/pick/run-pick';
import type { PortLike } from '../lib/layer-3d/direct-transport';
import { installContentFeatures, type ContentFeatures } from '../lib/messages/install-content';

// spec §6.7 — ISOLATED world: 세션 nonce 생성·MAIN 전달·수신 검증(§6.4.2) 후 chrome.runtime 으로 중계.
// ② Overlay Pick·편집 컨텍스트 중계는 lib/messages/install-content 가 마운트한다.
export default defineContentScript({
  matches: [...LOCAL_MATCHES],
  allFrames: true,
  runAt: 'document_start',
  main() {
    const nonce = createNonce();
    const isTopFrame = (() => {
      try {
        return window.self === window.top;
      } catch {
        return false;
      }
    })();

    let features: ContentFeatures | null = null;
    const bridge = createIsolatedBridge({
      win: window,
      nonce,
      onPickResult: (payload) => {
        features?.onPickResult(payload);
        browser.runtime
          .sendMessage({ type: RUNTIME_MESSAGE_TYPES.PICK_RESULT, payload })
          .catch(() => undefined);
      },
    });
    bridge.install();

    features = installContentFeatures({
      win: window,
      doc: document,
      nonce,
      requestPick: (payload) => bridge.requestPick(payload),
      sendRuntime: (message) => browser.runtime.sendMessage(message),
      isTopFrame,
    });

    browser.runtime
      .sendMessage({ type: RUNTIME_MESSAGE_TYPES.BRIDGE_SESSION, nonce })
      .catch(() => undefined);

    browser.runtime.onMessage.addListener((message: unknown) => {
      const directResponse = features?.handleDirectMessage(message);
      if (directResponse !== undefined) {
        return directResponse;
      }
      features?.handleMessage(message);
      if (typeof message !== 'object' || message === null) {
        return;
      }
      const { type, payload } = message as { type?: unknown; payload?: unknown };
      if (type === RUNTIME_MESSAGE_TYPES.PICK_REQUEST && isPickRequestPayload(payload)) {
        bridge.requestPick(payload);
      }
    });

    browser.runtime.onConnect.addListener((port) => {
      // INT-20261206-005147 NFR-03 — 같은 확장 발신 Port 만 수락한다.
      if (port.sender?.id !== browser.runtime.id) {
        port.disconnect();
        return;
      }
      features?.handleDirectPort(port as unknown as PortLike);
    });

    // NFR-04 — 페이지 이탈(pagehide·beforeunload) 시 프리뷰·Overlay host·data-cp-* 흔적을 정리한다.
    let destroyed = false;
    const dispose = (): void => {
      if (destroyed) {
        return;
      }
      destroyed = true;
      features?.destroy();
      features = null;
    };
    window.addEventListener('pagehide', dispose, { once: true });
    window.addEventListener('beforeunload', dispose, { once: true });
  },
});
