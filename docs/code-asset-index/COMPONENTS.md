# Project Code Asset Index: csspicker

- 생성일시: 2026-12-04 23:34:41
- 감지된 환경: JavaScript
- 스캔 대상 디렉터리: `packages/extension/lib`, `packages/extension/lib/background`, `packages/extension/lib/bridge`, `packages/extension/lib/daemon-client`, `packages/extension/lib/fiber`, `packages/extension/lib/fingerprint`, `packages/extension/lib/pairing`, `packages/extension/lib/pick`, `packages/extension/lib/selector`, `packages/extension/lib/style`, `packages/extension/lib/testing`, `packages/shared`, `packages/shared/src`, `packages/shared/src/normalize`, `packages/shared/src/queue`, `packages/shared/src/schemas`, `packages/shared/src/testing`
- 총 인덱싱 자산: 202 건

> 이 카탈로그는 AI 에이전트와 개발자가 기존 공통 자산을 재사용하고 중복 구현을 방지하기 위한 인덱스입니다.
> 신규 컴포넌트/함수/훅 작성 전 반드시 아래 목록을 대조하고 적극 재사용하십시오.

---

## 1. UI Components

_등록된 자산이 없습니다._

## 2. Custom Hooks

_등록된 자산이 없습니다._

## 3. Utilities & Helpers

| 함수 / 심볼 | 정의 파일 | 시그니처 / 요약 |
| :--- | :--- | :--- |
| `createTabSessionRegistry` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | createTabSessionRegistry(...) - ① 소유 탭 상태(프레임별 세션 nonce). 탭 종료 시 정리한다. |
| `handleRuntimeMessage` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | handleRuntimeMessage(...) - 처리 대상이 아니면 null(다른 리스너·SidePanel 이 처리). |
| `handleTabRemoved` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | handleTabRemoved(...) - chrome.tabs.onRemoved → 탭 세션 정리 + `tab:removed { tabId }` 발행(② 드래프트·debugger 정리 트리거). |
| `createNonce` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | createNonce(...) - CSPRNG 16바이트(32자 hex) 세션 nonce. |
| `isSameWindowEnvelope` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | isSameWindowEnvelope(...) - envelope 형식만 검사(ns·스키마). nonce 미확정 상태의 핸드셰이크 수신에 사용한다. |
| `isTrustedMessage` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | isTrustedMessage(...) - 수신 검증: event.source === window AND event.origin === window.location.origin AND ns·nonce 일치. 하나라도 불일치하면 false(폐기). |
| `postEnvelope` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | postEnvelope(...) - 동일 출처로만 전달(targetOrigin = 현재 문서 origin, '*' 금지). |
| `createIsolatedBridge` | [`packages/extension/lib/bridge/isolated-bridge.ts`](../../packages/extension/lib/bridge/isolated-bridge.ts) | createIsolatedBridge(...) - 유틸리티 함수 |
| `createMainWorldBridge` | [`packages/extension/lib/bridge/main-world-bridge.ts`](../../packages/extension/lib/bridge/main-world-bridge.ts) | createMainWorldBridge(...) - 유틸리티 함수 |
| `computeBackoffDelay` | [`packages/extension/lib/daemon-client/backoff.ts`](../../packages/extension/lib/daemon-client/backoff.ts) | computeBackoffDelay(...) - attempt(0부터) 번째 재연결 지연(ms). rand 는 [0, 1) 난수원(테스트 주입). |
| `createDaemonConnection` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | createDaemonConnection(...) - 유틸리티 함수 |
| `wsProtocols` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | wsProtocols(...) - 유틸리티 함수 |
| `wsUrl` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | wsUrl(...) - 유틸리티 함수 |
| `daemonUrl` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | daemonUrl(...) - 유틸리티 함수 |
| `isSafeDaemonPath` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | isSafeDaemonPath(...) - `/`로 시작하는 절대 경로만 허용(`//host`·`@host` 등 authority 주입 차단). |
| `clearPairing` | [`packages/extension/lib/daemon-client/pairing-store.ts`](../../packages/extension/lib/daemon-client/pairing-store.ts) | clearPairing(...) - 유틸리티 함수 |
| `isPairing` | [`packages/extension/lib/daemon-client/pairing-store.ts`](../../packages/extension/lib/daemon-client/pairing-store.ts) | isPairing(...) - 유틸리티 함수 |
| `loadPairing` | [`packages/extension/lib/daemon-client/pairing-store.ts`](../../packages/extension/lib/daemon-client/pairing-store.ts) | loadPairing(...) - 유틸리티 함수 |
| `savePairing` | [`packages/extension/lib/daemon-client/pairing-store.ts`](../../packages/extension/lib/daemon-client/pairing-store.ts) | savePairing(...) - 유틸리티 함수 |
| `probeDaemon` | [`packages/extension/lib/daemon-client/probe.ts`](../../packages/extension/lib/daemon-client/probe.ts) | probeDaemon(...) - 유틸리티 함수 |
| `probePorts` | [`packages/extension/lib/daemon-client/probe.ts`](../../packages/extension/lib/daemon-client/probe.ts) | probePorts(...) - 마지막 성공 포트(유효할 때) → 19520~19529(중복 제외) 순서. |
| `computeSyncResolved` | [`packages/extension/lib/daemon-client/resync.ts`](../../packages/extension/lib/daemon-client/resync.ts) | computeSyncResolved(...) - 유틸리티 함수 |
| `missingFromPending` | [`packages/extension/lib/daemon-client/resync.ts`](../../packages/extension/lib/daemon-client/resync.ts) | missingFromPending(...) - pending/claimed 응답에 없는(=종결 후보) 로컬 ID 목록. |
| `parseStack` | [`packages/extension/lib/fiber/debug-stack-parser.ts`](../../packages/extension/lib/fiber/debug-stack-parser.ts) | parseStack(...) - 유틸리티 함수 |
| `pickUserFrame` | [`packages/extension/lib/fiber/debug-stack-parser.ts`](../../packages/extension/lib/fiber/debug-stack-parser.ts) | pickUserFrame(...) - react-dom·jsx-dev-runtime·node_modules·프레임워크 청크를 제외한 첫 사용자 프레임. |
| `stackTextOf` | [`packages/extension/lib/fiber/debug-stack-parser.ts`](../../packages/extension/lib/fiber/debug-stack-parser.ts) | stackTextOf(...) - Error 객체 또는 스택 문자열에서 스택 텍스트를 얻는다. |
| `findFiber` | [`packages/extension/lib/fiber/find-fiber.ts`](../../packages/extension/lib/fiber/find-fiber.ts) | findFiber(...) - 클릭 요소에서 parentElement 로 상승하며 첫 Fiber 키를 찾는다. 없으면 null(E-01). |
| `componentNameOf` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | componentNameOf(...) - 컴포넌트(composite) 이름. 호스트 요소(type 이 문자열)는 null. |
| `locationOfFiber` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | locationOfFiber(...) - 한 Fiber(=JSX 요소 생성 지점)의 소스 위치. |
| `reactVersionOf` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | reactVersionOf(...) - `__REACT_DEVTOOLS_GLOBAL_HOOK__.renderers` 가 있을 때만 버전을 얻는다. |
| `resolveReactTarget` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | resolveReactTarget(...) - 유틸리티 함수 |
| `isLibraryPath` | [`packages/extension/lib/fiber/user-code-heuristic.ts`](../../packages/extension/lib/fiber/user-code-heuristic.ts) | isLibraryPath(...) - 번들·소스 경로가 서드파티 라이브러리(node_modules·프레임워크 청크) 경로이면 true. 빈 문자열은 false. |
| `collectFingerprint` | [`packages/extension/lib/fingerprint/collect-fingerprint.ts`](../../packages/extension/lib/fingerprint/collect-fingerprint.ts) | collectFingerprint(...) - 유틸리티 함수 |
| `isHashedClassToken` | [`packages/extension/lib/fingerprint/collect-fingerprint.ts`](../../packages/extension/lib/fingerprint/collect-fingerprint.ts) | isHashedClassToken(...) - 빌드·런타임이 생성한 해시 클래스이면 true(소스에 문자 그대로 존재하지 않음). |
| `staticClassTokensOf` | [`packages/extension/lib/fingerprint/collect-fingerprint.ts`](../../packages/extension/lib/fingerprint/collect-fingerprint.ts) | staticClassTokensOf(...) - 유틸리티 함수 |
| `textSnippetOf` | [`packages/extension/lib/fingerprint/collect-fingerprint.ts`](../../packages/extension/lib/fingerprint/collect-fingerprint.ts) | textSnippetOf(...) - 유틸리티 함수 |
| `readPairToken` | [`packages/extension/lib/pairing/read-pair-token.ts`](../../packages/extension/lib/pairing/read-pair-token.ts) | readPairToken(...) - 유틸리티 함수 |
| `isPickRequestPayload` | [`packages/extension/lib/pick/run-pick.ts`](../../packages/extension/lib/pick/run-pick.ts) | isPickRequestPayload(...) - 유틸리티 함수 |
| `isPickResultPayload` | [`packages/extension/lib/pick/run-pick.ts`](../../packages/extension/lib/pick/run-pick.ts) | isPickResultPayload(...) - ISOLATED 수신 측 검증(MAIN world 는 페이지와 같은 신뢰 수준이므로 스키마로 재검증한다). |
| `runPick` | [`packages/extension/lib/pick/run-pick.ts`](../../packages/extension/lib/pick/run-pick.ts) | runPick(...) - 유틸리티 함수 |
| `buildSlotSelector` | [`packages/extension/lib/selector/slot-selector.ts`](../../packages/extension/lib/selector/slot-selector.ts) | buildSlotSelector(...) - hostEl 을 가리키는 셀렉터. root 가 주어지고 hostEl 의 조상(또는 자신)이면 `:scope` 기준 상대 셀렉터, 아니면 body/html 직전까지 최대 6단계 경로. |
| `collectCssLayers` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | collectCssLayers(...) - 유틸리티 함수 |
| `detectStyleContext` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | detectStyleContext(...) - 유틸리티 함수 |
| `createMemoryStorage` | [`packages/extension/lib/testing/memory-storage.ts`](../../packages/extension/lib/testing/memory-storage.ts) | createMemoryStorage(...) - 테스트 전용 chrome.storage.local 대역. entrypoints 에서 import 금지. |
| `attachFiber` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | attachFiber(...) - 유틸리티 함수 |
| `createComponentFiber` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createComponentFiber(...) - 유틸리티 함수 |
| `createHostFiber` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createHostFiber(...) - 유틸리티 함수 |
| `createLibraryOwnerScenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createLibraryOwnerScenario(...) - node_modules 라이브러리(MUI 유사) 내부 요소 → 사용자 컴포넌트(Toolbar)로 스냅. |
| `createNonReactScenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createNonReactScenario(...) - Fiber 키가 없는 DOM(Non-React, E-01). |
| `createReact16Scenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createReact16Scenario(...) - React 16.x: `__reactInternalInstance$` + _debugSource. |
| `createReact18Scenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createReact18Scenario(...) - React 17~18: `__reactFiber$` + _debugSource. 클릭 요소(span)에는 키가 없어 상위로 상승한다. |
| `createReact19DebugInfoScenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createReact19DebugInfoScenario(...) - React 19 RSC: _debugSource·_debugStack 없이 _debugInfo(ReactComponentInfo.debugStack)만 존재. |
| `createReact19StackScenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createReact19StackScenario(...) - React 19+: `__reactFiber$` + _debugStack(Vite). |
| `linkOwners` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | linkOwners(...) - owners: 가까운 owner → 먼 owner 순. host._debugOwner = owners[0], owners[i]._debugOwner = owners[i+1]. withDebugOwner=false 면 return 링크만 설정(owner 근사 경로 검증용). |
| `reactDevStack` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | reactDevStack(...) - React 19 dev 스택(V8): jsxDEV 라이브러리 프레임 → 사용자 컴포넌트 프레임. |
| `crossOriginSheet` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | crossOriginSheet(...) - 교차 출처 시트: cssRules 접근 시 SecurityError. |
| `layerBlock` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | layerBlock(...) - 유틸리티 함수 |
| `layerStatement` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | layerStatement(...) - 유틸리티 함수 |
| `mediaRule` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | mediaRule(...) - 유틸리티 함수 |
| `ownerNode` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | ownerNode(...) - 유틸리티 함수 |
| `previewSheet` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | previewSheet(...) - 자기 주입 프리뷰 스타일(<style id="__csspicker_preview__">) — 감지에서 제외되어야 한다. |
| `shadowOverlaySheet` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | shadowOverlaySheet(...) - Shadow DOM Overlay 내부 시트 — 제외 대상. |
| `sheet` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | sheet(...) - 유틸리티 함수 |
| `styleRule` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | styleRule(...) - 유틸리티 함수 |
| `isLoopbackHost` | [`packages/shared/src/normalize/origin-key.ts`](../../packages/shared/src/normalize/origin-key.ts) | isLoopbackHost(...) - localhost / 127.0.0.1 / [::1] 여부(대소문자 무시). |
| `normalizeOriginKey` | [`packages/shared/src/normalize/origin-key.ts`](../../packages/shared/src/normalize/origin-key.ts) | normalizeOriginKey(...) - http(s) Origin/URL 을 바인딩 키로 정규화한다. - 루프백(localhost·127.0.0.1·[::1]) → `http://127.0.0.1:<port>` (포트 생략 시 스킴 기본 포트) |
| `isProtectedArea` | [`packages/shared/src/normalize/protected-area.ts`](../../packages/shared/src/normalize/protected-area.ts) | isProtectedArea(...) - realPath 가 projectRoot 외부이거나, projectRoot 기준 상대 세그먼트에 `node_modules` 가 있으면 true. pnpm 워크스페이스 symlink(`node_modules/@scope/ui` → `packages/ui`)는 realpath 가 내부·node_modules 없음이므로 false. |
| `formatSourceLocation` | [`packages/shared/src/normalize/source-location-format.ts`](../../packages/shared/src/normalize/source-location-format.ts) | formatSourceLocation(...) - `file:line:column` 으로 포맷한다. column 미상 시 1. |
| `parseSourceLocation` | [`packages/shared/src/normalize/source-location-format.ts`](../../packages/shared/src/normalize/source-location-format.ts) | parseSourceLocation(...) - `file:line:column` 을 해석한다. 2항 표기(`file:line`)·0 이하 값은 null. |
| `canDelete` | [`packages/shared/src/queue/transitions.ts`](../../packages/shared/src/queue/transitions.ts) | canDelete(...) - DELETE /changes/:id 는 pending 만 허용(claimed 는 409). |
| `canTransition` | [`packages/shared/src/queue/transitions.ts`](../../packages/shared/src/queue/transitions.ts) | canTransition(...) - §6.3 표에 있는 전이만 true. 종결 상태 재전이·역방향·자기 전이는 false. |
| `isTerminal` | [`packages/shared/src/queue/transitions.ts`](../../packages/shared/src/queue/transitions.ts) | isTerminal(...) - 유틸리티 함수 |
| `sampleDiff` | [`packages/shared/src/testing/fixtures.ts`](../../packages/shared/src/testing/fixtures.ts) | sampleDiff(...) - 유틸리티 함수 |
| `sampleDraftInput` | [`packages/shared/src/testing/fixtures.ts`](../../packages/shared/src/testing/fixtures.ts) | sampleDraftInput(...) - 유틸리티 함수 |
| `samplePendingChange` | [`packages/shared/src/testing/fixtures.ts`](../../packages/shared/src/testing/fixtures.ts) | samplePendingChange(...) - 유틸리티 함수 |
| `sampleReactTarget` | [`packages/shared/src/testing/fixtures.ts`](../../packages/shared/src/testing/fixtures.ts) | sampleReactTarget(...) - 유틸리티 함수 |
| `sampleStyleContext` | [`packages/shared/src/testing/fixtures.ts`](../../packages/shared/src/testing/fixtures.ts) | sampleStyleContext(...) - 유틸리티 함수 |

## 4. Shared Services & Clients

_등록된 자산이 없습니다._

## 5. Types & Interfaces

| 타입 / 인터페이스 | 정의 파일 | 정의 요약 |
| :--- | :--- | :--- |
| `BackgroundDeps` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | type BackgroundDeps - 타입 별칭 정의 |
| `CaptureResult` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | type CaptureResult - 타입 별칭 정의 |
| `MessageSenderLike` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | type MessageSenderLike - 타입 별칭 정의 |
| `TabSessionRegistry` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | type TabSessionRegistry - 타입 별칭 정의 |
| `BridgeMessageEventLike` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | type BridgeMessageEventLike - 타입 별칭 정의 |
| `BridgeWindow` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | type BridgeWindow - 타입 별칭 정의 |
| `RandomSource` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | type RandomSource - 타입 별칭 정의 |
| `IsolatedBridge` | [`packages/extension/lib/bridge/isolated-bridge.ts`](../../packages/extension/lib/bridge/isolated-bridge.ts) | type IsolatedBridge - 타입 별칭 정의 |
| `IsolatedBridgeOptions` | [`packages/extension/lib/bridge/isolated-bridge.ts`](../../packages/extension/lib/bridge/isolated-bridge.ts) | type IsolatedBridgeOptions - 타입 별칭 정의 |
| `IsolatedWindow` | [`packages/extension/lib/bridge/isolated-bridge.ts`](../../packages/extension/lib/bridge/isolated-bridge.ts) | type IsolatedWindow - 타입 별칭 정의 |
| `MainWorldBridge` | [`packages/extension/lib/bridge/main-world-bridge.ts`](../../packages/extension/lib/bridge/main-world-bridge.ts) | type MainWorldBridge - 타입 별칭 정의 |
| `MainWorldBridgeHandlers` | [`packages/extension/lib/bridge/main-world-bridge.ts`](../../packages/extension/lib/bridge/main-world-bridge.ts) | type MainWorldBridgeHandlers - 타입 별칭 정의 |
| `MainWorldWindow` | [`packages/extension/lib/bridge/main-world-bridge.ts`](../../packages/extension/lib/bridge/main-world-bridge.ts) | type MainWorldWindow - 타입 별칭 정의 |
| `RuntimeMessageType` | [`packages/extension/lib/constants.ts`](../../packages/extension/lib/constants.ts) | type RuntimeMessageType - 타입 별칭 정의 |
| `DaemonConnection` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type DaemonConnection - 타입 별칭 정의 |
| `DaemonConnectionOptions` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type DaemonConnectionOptions - 타입 별칭 정의 |
| `DaemonConnectionState` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type DaemonConnectionState - 타입 별칭 정의 |
| `PairingState` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type PairingState - 타입 별칭 정의 |
| `TimersLike` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type TimersLike - 타입 별칭 정의 |
| `WsConnectionState` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type WsConnectionState - 타입 별칭 정의 |
| `WsFactory` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type WsFactory - 타입 별칭 정의 |
| `WsLike` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type WsLike - 핸들러 인자는 never: 브라우저 WebSocket(Event/MessageEvent/CloseEvent)과 테스트 더블을 모두 수용한다. |
| `DaemonFetchDeps` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | type DaemonFetchDeps - 타입 별칭 정의 |
| `DaemonFetchResult` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | type DaemonFetchResult - 타입 별칭 정의 |
| `DaemonRequestInit` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | type DaemonRequestInit - 타입 별칭 정의 |
| `FetchLike` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | type FetchLike - 타입 별칭 정의 |
| `SchemaLike` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | type SchemaLike - 타입 별칭 정의 |
| `Pairing` | [`packages/extension/lib/daemon-client/pairing-store.ts`](../../packages/extension/lib/daemon-client/pairing-store.ts) | type Pairing - 타입 별칭 정의 |
| `StorageLike` | [`packages/extension/lib/daemon-client/pairing-store.ts`](../../packages/extension/lib/daemon-client/pairing-store.ts) | type StorageLike - 타입 별칭 정의 |
| `ProbeOptions` | [`packages/extension/lib/daemon-client/probe.ts`](../../packages/extension/lib/daemon-client/probe.ts) | type ProbeOptions - 타입 별칭 정의 |
| `ProbeResult` | [`packages/extension/lib/daemon-client/probe.ts`](../../packages/extension/lib/daemon-client/probe.ts) | type ProbeResult - 타입 별칭 정의 |
| `SyncResolved` | [`packages/extension/lib/daemon-client/resync.ts`](../../packages/extension/lib/daemon-client/resync.ts) | type SyncResolved - 타입 별칭 정의 |
| `StackFrame` | [`packages/extension/lib/fiber/debug-stack-parser.ts`](../../packages/extension/lib/fiber/debug-stack-parser.ts) | type StackFrame - 타입 별칭 정의 |
| `DebugSourceLike` | [`packages/extension/lib/fiber/find-fiber.ts`](../../packages/extension/lib/fiber/find-fiber.ts) | type DebugSourceLike - 타입 별칭 정의 |
| `FiberLike` | [`packages/extension/lib/fiber/find-fiber.ts`](../../packages/extension/lib/fiber/find-fiber.ts) | type FiberLike - React 내부 Fiber 의 duck type(버전 간 공통 필드만). |
| `FoundFiber` | [`packages/extension/lib/fiber/find-fiber.ts`](../../packages/extension/lib/fiber/find-fiber.ts) | type FoundFiber - 타입 별칭 정의 |
| `ResolveReactTargetOptions` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | type ResolveReactTargetOptions - 타입 별칭 정의 |
| `ResolveReactTargetResult` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | type ResolveReactTargetResult - 타입 별칭 정의 |
| `PairLocation` | [`packages/extension/lib/pairing/read-pair-token.ts`](../../packages/extension/lib/pairing/read-pair-token.ts) | type PairLocation - 타입 별칭 정의 |
| `PairTokenMessage` | [`packages/extension/lib/pairing/read-pair-token.ts`](../../packages/extension/lib/pairing/read-pair-token.ts) | type PairTokenMessage - 타입 별칭 정의 |
| `PickRequestPayload` | [`packages/extension/lib/pick/run-pick.ts`](../../packages/extension/lib/pick/run-pick.ts) | type PickRequestPayload - 타입 별칭 정의 |
| `PickResultPayload` | [`packages/extension/lib/pick/run-pick.ts`](../../packages/extension/lib/pick/run-pick.ts) | type PickResultPayload - 타입 별칭 정의 |
| `RunPickDeps` | [`packages/extension/lib/pick/run-pick.ts`](../../packages/extension/lib/pick/run-pick.ts) | type RunPickDeps - 타입 별칭 정의 |
| `CssLayerScan` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | type CssLayerScan - 타입 별칭 정의 |
| `CssRuleLike` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | type CssRuleLike - 타입 별칭 정의 |
| `DetectStyleContextOptions` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | type DetectStyleContextOptions - 타입 별칭 정의 |
| `OwnerNodeLike` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | type OwnerNodeLike - 타입 별칭 정의 |
| `StyleSheetLike` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | type StyleSheetLike - 타입 별칭 정의 |
| `FiberSpec` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | type FiberSpec - 타입 별칭 정의 |
| `MutableFiber` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | type MutableFiber - 타입 별칭 정의 |
| `Scenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | type Scenario - 타입 별칭 정의 |
| `ParsedSourceLocation` | [`packages/shared/src/normalize/source-location-format.ts`](../../packages/shared/src/normalize/source-location-format.ts) | type ParsedSourceLocation - 해석 결과: SourceLocation 의 file·line·column. |
| `SourceLocationText` | [`packages/shared/src/normalize/source-location-format.ts`](../../packages/shared/src/normalize/source-location-format.ts) | type SourceLocationText - 포맷 입력: SourceLocation 의 file·line 필수, column 선택(미상 시 1). |
| `TerminalStatus` | [`packages/shared/src/queue/transitions.ts`](../../packages/shared/src/queue/transitions.ts) | type TerminalStatus - 타입 별칭 정의 |
| `BridgeEnvelope` | [`packages/shared/src/schemas/bridge.ts`](../../packages/shared/src/schemas/bridge.ts) | type BridgeEnvelope - 타입 별칭 정의 |
| `CoreBridgeMessageType` | [`packages/shared/src/schemas/bridge.ts`](../../packages/shared/src/schemas/bridge.ts) | type CoreBridgeMessageType - 타입 별칭 정의 |
| `VerificationReason` | [`packages/shared/src/schemas/codes.ts`](../../packages/shared/src/schemas/codes.ts) | type VerificationReason - 타입 별칭 정의 |
| `WarningCode` | [`packages/shared/src/schemas/codes.ts`](../../packages/shared/src/schemas/codes.ts) | type WarningCode - 타입 별칭 정의 |
| `CssDeclarationDiff` | [`packages/shared/src/schemas/css-declaration-diff.ts`](../../packages/shared/src/schemas/css-declaration-diff.ts) | type CssDeclarationDiff - 타입 별칭 정의 |
| `CssValueUnit` | [`packages/shared/src/schemas/css-declaration-diff.ts`](../../packages/shared/src/schemas/css-declaration-diff.ts) | type CssValueUnit - 타입 별칭 정의 |
| `AppliedRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type AppliedRequest - 타입 별칭 정의 |
| `AppliedResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type AppliedResponse - 타입 별칭 정의 |
| `ClaimRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ClaimRequest - 타입 별칭 정의 |
| `ClaimResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ClaimResponse - 타입 별칭 정의 |
| `DeleteChangeResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type DeleteChangeResponse - 타입 별칭 정의 |
| `DeleteProjectRootQuery` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type DeleteProjectRootQuery - 타입 별칭 정의 |
| `DeleteProjectRootResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type DeleteProjectRootResponse - 타입 별칭 정의 |
| `ForbiddenError` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ForbiddenError - 타입 별칭 정의 |
| `GetChangesQuery` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type GetChangesQuery - 타입 별칭 정의 |
| `GetChangesResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type GetChangesResponse - 타입 별칭 정의 |
| `HealthResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type HealthResponse - 타입 별칭 정의 |
| `InvalidRequestError` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type InvalidRequestError - 타입 별칭 정의 |
| `PairCodeResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PairCodeResponse - 타입 별칭 정의 |
| `PendingQuery` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PendingQuery - 타입 별칭 정의 |
| `PendingResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PendingResponse - 타입 별칭 정의 |
| `PostChangesRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PostChangesRequest - 타입 별칭 정의 |
| `PostChangesResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PostChangesResponse - 타입 별칭 정의 |
| `ProjectRootsResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ProjectRootsResponse - 타입 별칭 정의 |
| `PutProjectRootRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PutProjectRootRequest - 타입 별칭 정의 |
| `PutProjectRootResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PutProjectRootResponse - 타입 별칭 정의 |
| `ReleaseRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ReleaseRequest - 타입 별칭 정의 |
| `ReleaseResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ReleaseResponse - 타입 별칭 정의 |
| `ScreenshotUploadRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ScreenshotUploadRequest - 타입 별칭 정의 |
| `ScreenshotUploadResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ScreenshotUploadResponse - 타입 별칭 정의 |
| `SkippedItem` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type SkippedItem - 타입 별칭 정의 |
| `UnauthorizedError` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type UnauthorizedError - 타입 별칭 정의 |
| `CameraPreset` | [`packages/shared/src/schemas/layer-3d.ts`](../../packages/shared/src/schemas/layer-3d.ts) | type CameraPreset - 타입 별칭 정의 |
| `Layer3DMode` | [`packages/shared/src/schemas/layer-3d.ts`](../../packages/shared/src/schemas/layer-3d.ts) | type Layer3DMode - 타입 별칭 정의 |
| `Layer3DNode` | [`packages/shared/src/schemas/layer-3d.ts`](../../packages/shared/src/schemas/layer-3d.ts) | type Layer3DNode - 타입 별칭 정의 |
| `Layer3DSnapshot` | [`packages/shared/src/schemas/layer-3d.ts`](../../packages/shared/src/schemas/layer-3d.ts) | type Layer3DSnapshot - 타입 별칭 정의 |
| `Layer3DViewState` | [`packages/shared/src/schemas/layer-3d.ts`](../../packages/shared/src/schemas/layer-3d.ts) | type Layer3DViewState - 타입 별칭 정의 |
| `LayerRect` | [`packages/shared/src/schemas/layer-3d.ts`](../../packages/shared/src/schemas/layer-3d.ts) | type LayerRect - 타입 별칭 정의 |
| `ViewerContainerMode` | [`packages/shared/src/schemas/layer-3d.ts`](../../packages/shared/src/schemas/layer-3d.ts) | type ViewerContainerMode - 타입 별칭 정의 |
| `WrapperCluster` | [`packages/shared/src/schemas/layer-3d.ts`](../../packages/shared/src/schemas/layer-3d.ts) | type WrapperCluster - 타입 별칭 정의 |
| `GetScreenshotArgs` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type GetScreenshotArgs - 타입 별칭 정의 |
| `ListPendingChangesArgs` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type ListPendingChangesArgs - 타입 별칭 정의 |
| `MarkChangesAppliedArgs` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type MarkChangesAppliedArgs - 타입 별칭 정의 |
| `McpErrorCode` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type McpErrorCode - 타입 별칭 정의 |
| `McpToolError` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type McpToolError - 타입 별칭 정의 |
| `ReleaseChangesArgs` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type ReleaseChangesArgs - 타입 별칭 정의 |
| `ChangeWarning` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | type ChangeWarning - 타입 별칭 정의 |
| `PendingChange` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | type PendingChange - 타입 별칭 정의 |
| `PendingChangeDraftInput` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | type PendingChangeDraftInput - 타입 별칭 정의 |
| `CodeFingerprint` | [`packages/shared/src/schemas/react-target.ts`](../../packages/shared/src/schemas/react-target.ts) | type CodeFingerprint - 타입 별칭 정의 |
| `ComponentNode` | [`packages/shared/src/schemas/react-target.ts`](../../packages/shared/src/schemas/react-target.ts) | type ComponentNode - 타입 별칭 정의 |
| `ReactTarget` | [`packages/shared/src/schemas/react-target.ts`](../../packages/shared/src/schemas/react-target.ts) | type ReactTarget - 타입 별칭 정의 |
| `RuntimeFile` | [`packages/shared/src/schemas/runtime-file.ts`](../../packages/shared/src/schemas/runtime-file.ts) | type RuntimeFile - 타입 별칭 정의 |
| `ChangeScope` | [`packages/shared/src/schemas/source-location.ts`](../../packages/shared/src/schemas/source-location.ts) | type ChangeScope - 타입 별칭 정의 |
| `ChangeStatus` | [`packages/shared/src/schemas/source-location.ts`](../../packages/shared/src/schemas/source-location.ts) | type ChangeStatus - 타입 별칭 정의 |
| `FiberKey` | [`packages/shared/src/schemas/source-location.ts`](../../packages/shared/src/schemas/source-location.ts) | type FiberKey - 타입 별칭 정의 |
| `SourceLocation` | [`packages/shared/src/schemas/source-location.ts`](../../packages/shared/src/schemas/source-location.ts) | type SourceLocation - 타입 별칭 정의 |
| `SourceResolution` | [`packages/shared/src/schemas/source-location.ts`](../../packages/shared/src/schemas/source-location.ts) | type SourceResolution - 타입 별칭 정의 |
| `ColorScheme` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type ColorScheme - 타입 별칭 정의 |
| `CssVariableEntry` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type CssVariableEntry - 타입 별칭 정의 |
| `DetectedStyleSystem` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type DetectedStyleSystem - 타입 별칭 정의 |
| `HoverPinMode` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type HoverPinMode - 타입 별칭 정의 |
| `PseudoState` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type PseudoState - 타입 별칭 정의 |
| `RecommendedEditStrategy` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type RecommendedEditStrategy - 타입 별칭 정의 |
| `StyleContext` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type StyleContext - 타입 별칭 정의 |
| `ProjectRootBinding` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type ProjectRootBinding - 타입 별칭 정의 |
| `ProjectRootResolutionSource` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type ProjectRootResolutionSource - 타입 별칭 정의 |
| `SourceAnchorVerification` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type SourceAnchorVerification - 타입 별칭 정의 |
| `SourceConfidence` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type SourceConfidence - 타입 별칭 정의 |
| `WsServerEvent` | [`packages/shared/src/schemas/ws-events.ts`](../../packages/shared/src/schemas/ws-events.ts) | type WsServerEvent - 타입 별칭 정의 |
| `WsServerEventType` | [`packages/shared/src/schemas/ws-events.ts`](../../packages/shared/src/schemas/ws-events.ts) | type WsServerEventType - 타입 별칭 정의 |

