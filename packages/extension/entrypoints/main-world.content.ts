import { createMainWorldBridge } from '../lib/bridge/main-world-bridge';
import { LOCAL_MATCHES } from '../lib/constants';
import { isPickRequestPayload, runPick } from '../lib/pick/run-pick';

// spec §6.7 — MAIN world(페이지 JS 컨텍스트, React Fiber 접근). 인라인 <script> 주입 없이 WXT world:'MAIN' 으로 로드(E-25).
// 데몬 통신 금지: 결과는 nonce 검증 브리지로 ISOLATED(content.ts)에만 전달한다(§6.4.1).
export default defineContentScript({
  matches: [...LOCAL_MATCHES],
  world: 'MAIN',
  allFrames: true,
  runAt: 'document_start',
  main() {
    const bridge = createMainWorldBridge(window, {
      onPickRequest: (payload) =>
        isPickRequestPayload(payload) ? runPick(payload, { doc: document }) : null,
    });
    bridge.install();
  },
});
