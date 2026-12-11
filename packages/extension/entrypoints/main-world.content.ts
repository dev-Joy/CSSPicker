import { createMainWorldBridge } from '../lib/bridge/main-world-bridge';
import { LOCAL_MATCHES } from '../lib/constants';
import { findFiber } from '../lib/fiber/find-fiber';
import { isPickRequestPayload, runPick } from '../lib/pick/run-pick';
import { DEFAULT_PICK_LRU_LIMIT, createLruMap } from '../lib/pick/lru-map';
import {
  installMainWorldCollector,
  isOwnCollectorElement,
  type PickBinding,
} from '../lib/main-world/install';

// spec §6.7 — MAIN world(페이지 JS 컨텍스트, React Fiber 접근). 인라인 <script> 주입 없이 WXT world:'MAIN' 으로 로드(E-25).
// 데몬 통신 금지: 결과는 nonce 검증 브리지로 ISOLATED(content.ts)에만 전달한다(§6.4.1).
export default defineContentScript({
  matches: [...LOCAL_MATCHES],
  world: 'MAIN',
  allFrames: true,
  runAt: 'document_start',
  main() {
    const pickBindings = createLruMap<string, PickBinding>(DEFAULT_PICK_LRU_LIMIT);
    const bridge = createMainWorldBridge(window, {
      onPickRequest: (payload) =>
        isPickRequestPayload(payload)
          ? runPick(payload, {
              doc: document,
              isExcluded: isOwnCollectorElement,
              collectDocumentTarget: window.self === window.top, // iframe 제외(spec §6.1.11)
              onResolved(pickId, element) {
                pickBindings.set(pickId, {
                  element,
                  fiber: findFiber(element)?.fiber ?? null,
                });
              },
            })
          : null,
    });
    bridge.install();
    // ② 편집 컨텍스트 수집기(viewport·colorScheme·authored·instanceCount·Portal·토큰 스탬프).
    installMainWorldCollector({
      win: window,
      doc: document,
      nonce: () => bridge.nonce(),
      pickBindings,
    });
  },
});
