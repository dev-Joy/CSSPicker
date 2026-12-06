# Spec: 3D 레이어 뷰 별도 데스크탑 창 모드
- Intent: [INT-20261206-005147](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00

## 1. 개요
- **목적**: 현재 좁은 SidePanel 분할 뷰 또는 페이지 위 Overlay로만 제공되는 3D 레이어 뷰를 Chrome 확장 `chrome.windows.create({type:'popup'})` 기반의 독립 데스크탑 창으로 열어 크기 조절·다중 모니터 배치를 지원하고, 대상 탭의 Pick·2D 프리뷰·스냅샷과 안전하게 동기화한다.
- **배경 및 원 요구**:
  - 원 요구: "데스크탑에서 3d참고 이미지처럼 보이고 싶은데 어떻게 해야 그렇게 할 수 있지? react-anatomy 깃허브주소도 가르쳐줬었잖아." (출처: 대화 요청, 2026-12-06) + 인터뷰 답변: '데스크탑' = "별도 데스크탑 앱/창", 참고 이미지 = "react-anatomy README 이미지", 차이점 = "직관적으로 보이지가 않고 실제 컴포넌트 3d가 아님". (공통 — INT-20261206-005146)
  - 참고 레퍼런스: `https://github.com/charpeni/react-anatomy` (MIT, 최신 커밋 `6738e2c` `2026-11-25`, 데모 GIF `https://raw.githubusercontent.com/charpeni/react-anatomy/main/packages/extension/assets/extension.gif`) — DevTools 패널 "Anatomy" + 툴바 버튼으로 별도 inspector 창을 여는 UX 패턴을 참조하되, 기존 완료 intent `INT-20261204-014557`의 CSS 3D 독립 스테이지·Subtree Focus(`10~40층`)·`maxNodes = 250`·`maxDepth = 40`·D-07 `tabId` 격리·D-11 `captureVisibleTab` z=0 베이스·D-12 2D 동일 EditItem/큐 계약 위에 컨테이너 모드로 적층한다(D-02, D-03).
- **우선순위 및 인계 맥락**: 우선순위 `P3`(D-04, 큰 화면은 편의 기능이며 선택 정확도와 직접 무관). 미해결 질문 확정 완료(Chrome 확장 popup 창, D-03) 및 `activeTab` 권한 소멸 실패 경로(D-05) 반영에 따라 본 명세와 `plan.md`를 산출하며, 구현 단계에서 `zAgent-code-planner`가 최종 Tier 및 실행 세부 계획을 교차 검증한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `packages/shared`의 `ViewerContainerModeSchema`에 `'window'` 모드 추가 및 선행 계약 문서(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md §6.1.7`) 갱신.
- WXT unlisted HTML 진입점(`packages/extension/entrypoints/layer-3d-window/`) 신설 및 기존 순수 React 3D 컴포넌트(`Scene3DStage`, `CameraControls`, `LayerInspectorPanel`) 재사용.
- SidePanel 툴바/3D 섹션에서 별도 창 열기·포커스·SidePanel 복귀 트리거 제공.
- 대상 `tabId`·`windowId` 고정 바인딩, `tabs.onAttached`/`tabs.onDetached` 동적 `windowId` 갱신, `captureVisibleTab(targetWindowId)` 호출 전 대상 `tabId` 활성 탭 여부 검증.
- 대상 탭당 창 1개(중복 열기 시 기존 창 포커스), 대상 탭 닫힘/origin 이탈 감지 및 스냅샷 무효화 안내, 대상 탭 네비게이션으로 `activeTab` 권한이 소멸한 뒤 `captureVisibleTab` 실패 경로(창 안내·폴백, D-05) 정의.
- 창 위치·크기(`left`/`top`/`width`/`height`)만 `browser.storage.local`에 저장하고 복원 시 화면 경계 클램핑·유효성 검사 적용.
- Popup 확장 페이지 발신 메시지 오분류 수정(`sender.tab` 보유 확장 페이지 식별), `sender.id`·대상 `tabId` 검증, `tabs.onActivated` 필터링(Pick 가드 및 `activeTabId` 보호).
- 표시 중인 뷰(SidePanel·Overlay·별도 창 중 1곳)만 스냅샷을 구독하는 최적화 및 별도 창↔대상 탭 콘텐츠 스크립트 직접 통신(`chrome.tabs.connect` Port 우선) 경로 도입.
- 기존 SidePanel·Overlay 모드 동작 보존 및 회귀 방지.

### Out-of-scope
- Electron·Tauri 등 독립 네이티브 데스크탑 앱 구축(D-03 폐기 대안).
- Three.js WebGL 3D 엔진 재작성(D-02 폐기 대안).
- 실제 컴포넌트 복제 DOM 층 렌더 자체의 구현(`INT-20261206-005146` 범위; 본 intent와 독립 배포 가능하며 D-11 직접 통신 계약만 정합).
- 2D Pick 층 순환·비좌표 식별자 개선(`INT-20261206-011009` 범위).
- `tabs`·`windows` 신규 확장 권한 추가(권한 최소화 제약, D-05 폐기 대안).
- 데몬(`packages/daemon`)·MCP 서버(`packages/mcp-server`)로의 복제 DOM·스크린샷 전달 또는 저장.

## 3. 영향 시스템 · 모듈 · 데이터
- **대상 사용자**: 다층 React UI를 시각 편집하는 프론트엔드 개발자(데스크탑 큰 화면·다중 모니터 사용자).
- **선행 계약 문서 (`AGENTS.md §4-2`)**:
  - `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md §6.1.7` — `ViewerContainerModeSchema`에 `'window'` 추가(공유 스키마 수정 전 선행 갱신 필수).
- **공유 스키마 (`packages/shared`)**:
  - `packages/shared/src/schemas/layer-3d.ts:13` — `export const ViewerContainerModeSchema = z.enum(['sidepanel', 'overlay']);` → `'window'` 추가.
  - `packages/shared/src/schemas/layer-3d.ts:50-59` — `Layer3DViewStateSchema`가 `ViewerContainerModeSchema`를 참조하므로 자동으로 `'window'` 수용.
- **확장 설정 및 매니페스트 (`packages/extension`)**:
  - `packages/extension/wxt.config.ts:8` (`modules: ['@wxt-dev/module-react']`), `packages/extension/wxt.config.ts:11` (`permissions: ['sidePanel', 'activeTab', 'debugger', 'storage']`), `packages/extension/wxt.config.ts:12` (`host_permissions: [...LOCAL_MATCHES]`) — `tabs`·`windows` 권한 추가 없이 유지.
  - `packages/extension/scripts/verify-manifest.mjs:24` — 4개 필수 권한 존재 검증 유지.
  - 기존 코드베이스에서 `rg -n "windows\.create|electron|tauri" packages/ e2e/` 결과 0건(신규 구현).
- **신규 3D 별도 창 진입점 (`packages/extension`)**:
  - `packages/extension/entrypoints/layer-3d-window/index.html`, `main.tsx`, `DetachedLayer3DApp.tsx` (신규, WXT unlisted page → `browser.runtime.getURL('/layer-3d-window.html')`).
  - 재사용 UI 컴포넌트(브라우저 API 직접 의존 0건):
    - `packages/extension/components/layer-3d/Scene3DStage.tsx:22-32` (`Scene3DStageProps`)
    - `packages/extension/components/layer-3d/CameraControls.tsx:18-32` (props), `packages/extension/components/layer-3d/CameraControls.tsx:243-251` (Overlay 버튼 인접 위치에 별도 창 버튼 추가)
    - `packages/extension/components/layer-3d/LayerInspectorPanel.tsx`
- **3D 상태·동기화·컨트롤러 (`packages/extension`)**:
  - `packages/extension/lib/layer-3d/view-state.ts:1` (`import type { Layer3DViewState } from '@csspicker/shared'`), `packages/extension/lib/layer-3d/view-state.ts:9-18` (`DEFAULT_3D_VIEW_STATE`, `:10` `containerMode: 'sidepanel'`, `:13` `explodeGap: 24`, `:14` `depthRange: [0, 40]`), `packages/extension/lib/layer-3d/view-state.ts:23-39` (`mergeViewState`).
  - `packages/extension/lib/layer-3d/overlay-sync.ts:6-16` (`viewStateSignatureOf`), `packages/extension/lib/layer-3d/overlay-sync.ts:18-21` (`overlaySyncSignatureOf`) — `containerMode` 및 창 동기화 서명 반영 검토.
  - `packages/extension/lib/layer-3d/controller.ts:50-62` (`Layer3DController`), `packages/extension/lib/layer-3d/controller.ts:202-209` (`toggleOverlay(open)`의 `'overlay' | 'sidepanel'` 하드코딩을 `'window'` 지원 `setContainerMode`로 일반화).
  - `packages/extension/lib/overlay/overlay-stage.ts:16-37`, `packages/extension/lib/overlay/overlay-stage.ts:67` (`export const createOverlayStage`), `packages/extension/lib/overlay/overlay-stage.ts:339-340` (`position: 'fixed'`, `inset: '0'`) — 기존 Overlay 모드 동작 보존(별도 창 전환 시 상호 배타 정리).
- **SidePanel UI 및 Pick/activeTabId 가드 (`packages/extension`)**:
  - `packages/extension/entrypoints/sidepanel/App.tsx:144-156` (`resolveActiveTab`), `:312` (`blockedPickTabRef`), `:369-385` (`store.state.activeTabId` 변경 시 폐기/초기화), `:588-597` (`expectedTabId`·`fromOtherTab`·`blockedPickTabRef` 차단), `:1009-1058` (`handleOpenOverlay`), `:1034` (`type: FEATURE_MESSAGE_TYPES.TOGGLE_OVERLAY_MODE`), `:1139` (`<PickToolbar>`), `:1209-1294` (`<section aria-label="3D 레이어 뷰">`, `:1210` `aria-label`, `:1233-1244` `<Scene3DStage>`, `:1260-1283` `<CameraControls>`, `:1286-1292` `<LayerInspectorPanel>`).
  - `packages/extension/lib/edit-store/provider.tsx:119-135` 및 `packages/extension/entrypoints/sidepanel/provider-bridges.ts:19-24` — `browser.tabs.onActivated`가 창 필터 없이 popup 3D 창 활성화를 수용해 `activeTabId`를 오염시키지 않도록 필터링 보강.
- **Background 라우팅·캡처·창 레지스트리 (`packages/extension`)**:
  - `packages/extension/entrypoints/background.ts:28-31` (`captureVisibleTab: (windowId) => browser.tabs.captureVisibleTab(windowId ?? browser.windows.WINDOW_ID_CURRENT, { format: 'png' })`), `:38-48` (`onMessage`, `:39` `sender.id !== browser.runtime.id`), `:50-52` (`tabs.onRemoved`), `:74` (`createFeatureListener`), `:75-81` (`tabs.onRemoved`·`tabs.onUpdated`) — `tabs.onAttached`/`tabs.onDetached` 및 `windows.onRemoved` 리스너 신규 등록.
  - `packages/extension/lib/background/message-router.ts:137-148` (`handleCapture`, `:142` `record.windowId ?? sender.tab?.windowId`, `:144` `deps.captureVisibleTab(windowId)`), `:151-177` (`handleRuntimeMessage`), `:180-187` (`handleTabRemoved`) — 캡처 전 대상 `tabId` 활성 탭 확인 가드 및 `activeTab` 권한 소멸 오류 분류(`ACTIVE_TAB_PERMISSION_EXPIRED`, D-05) 추가.
  - `packages/extension/lib/messages/background-router.ts:52-65` (`TO_CONTENT_TYPES`), `:68-78` (`TO_SIDEPANEL_TYPES`), `:81-89` (`TAB_ID_ENRICHED_TYPES`), `:217-268` (`:227` `sender.tab?.id === undefined` 확장 페이지 판정 로직을 popup 창 `sender.tab` 보유 케이스까지 포함하도록 수정), `:321-328` (`createFeatureListener`에 `sender.id !== browser.runtime.id` 검증 추가).
  - `packages/extension/lib/background/feature-router.ts:18-29`.
  - `packages/extension/lib/messages/schemas.ts:491` (`parseToggleOverlayMode`가 `Layer3DViewStateSchema.safeParse` 사용).
- **Content Script 직접 통신 (`packages/extension`)**:
  - `packages/extension/entrypoints/content.ts:49-58` (`browser.runtime.onMessage.addListener`) — `browser.runtime.onConnect` Port 리스너 추가(현재 0건) 및 `frameId: 0` 직접 통신 지원.
  - `packages/extension/lib/messages/install-content.ts:246-259` (`requestVisibleTabCapture`), `:338-366` (`finishSnapshot`), `:591-605` (`CAPTURE_3D_SNAPSHOT`), `:633-680` (`TOGGLE_OVERLAY_MODE`), `:683-710` (`PREPARE_CAPTURE_HIDE`/`RESTORE_AFTER_CAPTURE`/`HIGHLIGHT_2D_NODE`).
- **자산 카탈로그 참고**: `docs/code-asset-index/COMPONENTS.md` (2026-12-04 기준 `message-router.ts` 등재, 3D UI 컴포넌트 미등재).

## 4. 기능 요구사항 (FR-n)
- **FR-01 (별도 창 열기 및 컨테이너 모드 확장)**:
  - `ViewerContainerModeSchema`에 `'window'`를 추가하고(`'sidepanel' | 'overlay' | 'window'`), SidePanel `<PickToolbar>`(`App.tsx:1139`) 또는 3D `<CameraControls>`(`CameraControls.tsx:243-251`)의 "별도 창" 버튼으로 `chrome.windows.create({ type: 'popup', url, left, top, width, height })` 확장 페이지 창을 연다.
  - 기존 SidePanel·Overlay 모드는 모두 정상 유지되며, Overlay가 열린 상태에서 별도 창을 열면 Overlay를 종료하고 `'window'` 모드로 전환한다.
- **FR-02 (대상 탭당 창 1개 싱글톤 및 포커스)**:
  - 동일 `targetTabId`에 대해 별도 창이 이미 열려 있으면 새 창을 생성하지 않고 기존 popup 창을 포커스(`windows.update(popupWindowId, { focused: true })`)한다.
  - Service Worker 재기동 후에도 `windows.getAll({ populate: true, windowTypes: ['popup'] })`의 확장 URL 쿼리(`tabId`)를 대조해 기존 창을 재인식한다.
- **FR-03 (대상 `tabId`·`windowId` 고정 및 탭 이동 동적 추적)**:
  - 별도 창 생성 시 대상 `tabId`와 초기 `windowId`를 URL 쿼리 및 Background 창 레지스트리에 고정 바인딩한다.
  - 사용자가 대상 탭을 다른 브라우저 창으로 드래그 이동하면 `tabs.onAttached`/`tabs.onDetached` 이벤트로 레지스트리의 `targetWindowId`를 동적 갱신해 스테일 `windowId`로 인한 타 창 오캡처·캡처 실패를 방지한다.
- **FR-04 (캡처 전 활성 탭 검증·`activeTab` 권한 소멸 분류 및 Pick 가드 보호)**:
  - `handleCapture`(`lib/background/message-router.ts:137-148`)는 최신 `targetWindowId`로 `captureVisibleTab(targetWindowId)`를 호출하기 직전에 `targetTabId`가 `targetWindowId`의 현재 활성 탭인지 확인한다. 활성 탭이 아니면 캡처를 수행하지 않고 `TARGET_TAB_NOT_ACTIVE` 오류를 반환해 타 탭 오캡처를 차단한다.
  - `captureVisibleTab` 호출 시 대상 탭 네비게이션으로 `activeTab` 권한이 소멸해 권한 오류가 발생하면 `ACTIVE_TAB_PERMISSION_EXPIRED`(초안) 오류로 분류 반환한다(D-05).
  - 별도 3D 창이 열리거나 포커스되어도 SidePanel `activeTabId`(`lib/edit-store/provider.tsx:119-135`, `provider-bridges.ts:19-24`)와 Pick 가드(`App.tsx:144-156`, `:312`, `:369-385`, `:588-597`)가 popup 창 탭으로 오염되지 않으며, 원본 대상 탭에서 캡처·Pick·2D 프리뷰가 정상 동작한다.
- **FR-05 (표시 중인 뷰 단독 스냅샷 구독 및 직접 통신 경로)**:
  - SidePanel·Overlay·별도 창 중 **현재 표시 중인 뷰 1곳**만 3D 스냅샷을 구독한다. 별도 창이 열리면 SidePanel 3D 섹션은 스냅샷 구독을 중단하고 "별도 창에서 표시 중" 안내 및 "창으로 이동 / SidePanel로 복귀" 버튼을 표시한다.
  - 별도 창과 대상 탭 콘텐츠 스크립트(`frameId: 0`) 간 3D 스냅샷·노드 선택·하이라이트 동기화는 Background SW 중계(`MAIN → ISOLATED → Background → UI`) 대신 `browser.tabs.connect(targetTabId, { name, frameId: 0 })` Port 직접 통신을 우선 사용한다(`INT-20261206-005146` 정합). `captureVisibleTab` 및 창/탭 수명주기 이벤트만 Background SW를 경유한다.
- **FR-06 (창 수명주기 — 대상 탭 닫힘·origin 변경·`activeTab` 권한 소멸·재연결 안내)**:
  - 대상 탭이 닫히면(`tabs.onRemoved`) 별도 창은 메모리의 스냅샷·스크린샷을 즉시 폐기하고 "대상 탭이 닫혔습니다" 안내 배너를 표시하며 캡처·편집 액션을 비활성화한다.
  - 대상 탭이 다른 origin으로 이동하거나 `tabs` 권한 부재로 `tabs.onUpdated` `changeInfo.url`이 미노출·권한 이탈(`LOCAL_MATCHES` 외 이동 또는 직접 Port 단절)이 감지되면 스냅샷을 즉시 무효화하고 "대상 페이지가 이동되었거나 접근 권한을 벗어났습니다" 재연결 안내를 표시한다.
  - **대상 탭 네비게이션 후 `activeTab` 권한 소멸 대응(D-05)**: 동일 로컬 origin 내 이동 등으로 Port가 유지되더라도 `activeTab` 권한 소멸로 `captureVisibleTab`이 `ACTIVE_TAB_PERMISSION_EXPIRED`를 반환하면, 별도 창은 크래시 없이 "페이지 이동으로 배경 캡처 권한이 만료되었습니다. 대상 탭에서 확장 아이콘을 다시 클릭해 권한을 복구하거나 배경 캡처 없이 계속 볼 수 있습니다" 안내 배너를 표시하고 배경 캡처 생략(기존 층 구조/복제 DOM 폴백)으로 안전하게 동작한다.
  - 별도 창이 닫히면(`windows.onRemoved` / `beforeunload`) 레지스트리에서 제거하고, SidePanel이 열려 있으면 SidePanel 3D 모드로 깔끔하게 복귀(또는 유휴 전환)한다.
- **FR-07 (창 위치·크기 기억 및 다중 모니터 경계 클램핑)**:
  - 별도 창의 위치·크기(`left`, `top`, `width`, `height`) 변경 시 디바운스해 `browser.storage.local`에 저장한다(기존 `storage` 권한 사용).
  - 다음 창 생성 시 저장된 좌표를 복원하되, 외장 모니터 분리 등으로 현재 사용 가능한 화면 경계 밖 좌표가 되지 않도록 경계 클램핑·유효성 검사를 적용하고, 유효하지 않으면 기본 크기(`1120 × 760`)·중앙 배치로 폴백한다.
- **FR-08 (Popup 창 메시지 라우팅 정합 및 발신 검증)**:
  - `lib/messages/background-router.ts:227`의 확장 페이지 판정 조건(`sender.tab?.id === undefined`)을 수정해 `sender.id === browser.runtime.id`이면서 `sender.url`이 확장 origin(`browser.runtime.getURL('/')`)인 popup 창 발신 메시지를 확장 UI 발신으로 정상 분류한다.
  - `createFeatureListener`(`lib/messages/background-router.ts:321-328`)에 `sender.id !== browser.runtime.id` 검증을 추가하고, 별도 창이 보내는 모든 메시지의 `tabId`가 양의 정수이며 바인딩된 대상 `tabId`와 일치하는지 검증한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (권한 최소화)**: `packages/extension/wxt.config.ts:11`의 `permissions: ['sidePanel', 'activeTab', 'debugger', 'storage']` 외에 `tabs`·`windows` 등 추가 권한을 요구하지 않는다(`activeTab` 소멸 대응도 `tabs` 권한 추가 대신 실패 경로·창 안내 폴백으로 처리 — D-05). `packages/extension/scripts/verify-manifest.mjs:24` 검증이 그대로 통과해야 한다.
- **NFR-02 (메모리 전용 및 데이터 격리)**: 복제 DOM·3D 스냅샷·PNG 스크린샷은 JS 메모리에만 보관하며 `browser.storage.*` 저장을 금지한다(`storage`는 창 위치·크기 메타데이터만 저장). 탭·창 종료 시 즉시 참조를 해제해 폐기하고, 데몬·MCP 큐 페이로드(`EditItem` 외)에서 완전히 제외한다.
- **NFR-03 (tabId 격리 및 보안)**: D-07 `tabId` 격리 계약을 준수하며, 확장 외부 발신자(`sender.id !== browser.runtime.id`) 및 비바인딩 `tabId` 요청을 모두 거부한다.
- **NFR-04 (성능 및 전송 최적화)**: 표시 중인 1개 뷰만 스냅샷을 구독해 중복 직렬화·중복 렌더링을 방지하고, 대용량 스냅샷 페이로드는 Background SW를 거치지 않는 직접 Port(`tabs.connect`, `frameId: 0`)로 전송한다. 기존 `maxNodes = 250`, `maxDepth = 40`, Subtree Focus(`10~40층`) 성능 계약을 유지한다.
- **NFR-05 (코드 컨벤션 및 파일 인코딩)**: 모든 텍스트 파일은 UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 준수한다. `AGENTS.md §4`에 따라 `enum`/`namespace` 금지(`as const`), `import type` 사용, `extension`에서 Node 내장 모듈 import 금지, React 컴포넌트 `PascalCase.tsx`·기타 `kebab-case.ts`를 준수한다.
- **NFR-06 (실행 환경 호환성)**: macOS(zsh), Chrome MV3 (`wxt: "^0.21.5"`, `@wxt-dev/module-react: "^1.2.2"`), 대상 웹 앱 환경은 react-anatomy 기준 `Chrome/Firefox 140+`·`React DOM 18.2~19.3` 및 `INT-20261204-014558` Fixture 4종(`vite-react18-mui-v5`, `vite-react19-shadcn-tw4`, `next16-react19-antd5`, `monorepo-pnpm-app`)에서 동작해야 한다.

## 6. 인터페이스 · 데이터 스키마

### 6.1 확정 스키마 변경 (`packages/shared`)
> 선행 갱신 대상: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md §6.1.7`

```ts
// packages/shared/src/schemas/layer-3d.ts:13 (확정)
export const ViewerContainerModeSchema = z.enum([
  'sidepanel',
  'overlay',
  'window',
]);
export type ViewerContainerMode = z.infer<typeof ViewerContainerModeSchema>;
```

### 6.2 초안 — 창 경계 저장 스키마 (`packages/extension`, `browser.storage.local` 전용)
```ts
// packages/extension/lib/layer-3d/window-bounds.ts (초안)
export const DETACHED_3D_WINDOW_BOUNDS_KEY = 'csspicker.layer3d.windowBounds';

export interface DetachedWindowBounds {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface DisplayWorkArea {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

// 최소 크기: width >= 480, height >= 360 / 기본 크기: 1120 x 760
export declare function clampWindowBounds(
  saved: Partial<DetachedWindowBounds> | null | undefined,
  workArea: DisplayWorkArea,
): DetachedWindowBounds;
```

### 6.3 초안 — Background 창 레지스트리 및 메시지 계약 (`packages/extension`)
```ts
// packages/extension/lib/background/detached-window-registry.ts (초안)
export interface DetachedWindowEntry {
  readonly targetTabId: number;
  targetWindowId: number; // tabs.onAttached로 동적 갱신
  readonly popupWindowId: number;
  readonly popupTabId?: number;
  targetOrigin?: string; // 허용 로컬 origin 기준, 비노출 시 undefined
}
```
- **Background 제어 메시지(신규, `FEATURE_MESSAGE_TYPES` 확장 — 초안)**:
  - `OPEN_DETACHED_3D_WINDOW`: `{ type, tabId: number, windowId?: number, initialViewState?: Layer3DViewState }` → 응답 `{ ok: true, popupWindowId: number, reused: boolean } | { ok: false, code: 'INVALID_TAB' | 'WINDOW_CREATE_FAILED', message: string }`
  - `FOCUS_DETACHED_3D_WINDOW`: `{ type, tabId: number }` → 기존 창 포커스
  - `CLOSE_DETACHED_3D_WINDOW`: `{ type, tabId: number }` → 창 닫기 및 SidePanel 복귀
  - `DETACHED_3D_WINDOW_STATUS`: Background → SidePanel/DetachedWindow 브로드캐스트 `{ type, tabId: number, status: 'open' | 'closed' | 'target-closed' | 'target-navigated' | 'target-inactive' | 'permission-expired', popupWindowId?: number, targetWindowId?: number }`
- **캡처 오류 코드(확장 — 초안)**:
  - `handleCapture` 반환에 `{ ok: false, code: 'TARGET_TAB_NOT_ACTIVE', message: string }` 추가(대상 `tabId`가 `targetWindowId`의 활성 탭이 아닐 때).
  - `handleCapture` 반환에 `{ ok: false, code: 'ACTIVE_TAB_PERMISSION_EXPIRED', message: string }` 추가(대상 탭 네비게이션으로 `activeTab` 권한이 소멸해 `captureVisibleTab`이 권한 오류로 실패할 때 — D-05).

### 6.4 초안 — 별도 창 ↔ 콘텐츠 스크립트 직접 Port 통신 (`INT-20261206-005146` 정합)
- Port 이름 규칙: `csspicker-layer3d:${targetTabId}` (`frameId: 0` 고정).
- 연결: 별도 창이 `browser.tabs.connect(targetTabId, { name: \`csspicker-layer3d:${targetTabId}\`, frameId: 0 })` 호출 → `entrypoints/content.ts`의 `browser.runtime.onConnect`가 `port.sender?.id === browser.runtime.id` 및 이름 접두사 검증 후 수락.
- Port 메시지(초안):
  - Window → Content: `PORT_REQUEST_SNAPSHOT`, `PORT_HIGHLIGHT_NODE`, `PORT_SELECT_NODE`, `PORT_SYNC_VIEW_STATE`
  - Content → Window: `PORT_SNAPSHOT_RESULT`, `PORT_SELECTION_CHANGED`, `PORT_TARGET_INVALIDATED`
- Port `onDisconnect` 발생 시 별도 창은 즉시 스냅샷을 무효화하고 Background 상태를 조회해 탭 닫힘 vs 네비게이션/권한 이탈 안내를 분기 표시한다.

### 6.5 용어·기각 접근 표기
- **Detached 3D Window (별도 3D 창)**: `chrome.windows.create({ type: 'popup' })`로 열리는 확장 페이지 창(`layer-3d-window.html`).
- **Active-View-Only Subscription**: SidePanel·Overlay·Detached Window 중 화면에 노출된 단 하나의 3D 컨테이너만 스냅샷을 구독하는 정책.
- **기각 접근**: Electron·Tauri 네이티브 앱(D-03 폐기 — 배포·보안 부담), Three.js WebGL 재작성(D-02 폐기 — 기존 CSS 3D 계약 적층), `tabs` 권한 추가로 상시 캡처(D-05 폐기 — 권한 최소화 위배), Background SW 경유 대용량 스냅샷 상시 중계(성능·SW 직렬화 병목).

## 7. 예외 · 엣지 케이스
| ID | 시나리오 | 기대 동작 |
| :--- | :--- | :--- |
| E-01 | 사용자가 대상 탭을 다른 브라우저 창으로 드래그 이동 | `tabs.onAttached`가 `targetWindowId`를 새 창 ID로 갱신; 이후 캡처·활성 탭 확인은 새 `targetWindowId` 기준으로 수행. |
| E-02 | 대상 탭이 속한 브라우저 창에서 사용자가 다른 탭을 활성화한 상태에서 별도 3D 창이 캡처 요청 | `handleCapture`가 `targetTabId !== activeTab.id`를 감지해 `captureVisibleTab`을 호출하지 않고 `TARGET_TAB_NOT_ACTIVE` 반환 → 별도 창에 "원본 탭을 활성화한 뒤 다시 캡처해 주세요" 안내 표시. |
| E-03 | 대상 탭이 닫힘 (`tabs.onRemoved`) | Background가 레지스트리 정리 및 `target-closed` 통지, 직접 Port 단절 → 별도 창이 메모리 스냅샷/스크린샷 즉시 폐기 후 "대상 탭이 닫혔습니다" 안내 표시. |
| E-04 | 대상 탭이 비로컬 origin 또는 다른 origin으로 이동 (`tabs` 권한 없어 `changeInfo.url` 미노출 가능) | `changeInfo.url` origin 변경 감지 또는 URL 부재 + `status: 'complete'` / Port `onDisconnect` 감지 시 메모리 스냅샷 즉시 무효화 및 "대상 페이지가 이동되었거나 접근 권한 범위를 벗어났습니다" 재연결 안내 표시. |
| E-05 | 동일 대상 탭에서 별도 창 열기 버튼 재클릭 | 새 창을 생성하지 않고 기존 `popupWindowId`에 `windows.update(..., { focused: true })` 실행(대상 탭당 창 1개 유지). |
| E-06 | 외장 모니터 분리 후 저장된 `left`/`top`이 현재 화면 영역 밖 | `clampWindowBounds`가 현재 가용 화면 영역(`workArea`) 내로 좌표를 보정하거나 유효하지 않으면 기본 크기(`1120 × 760`)·화면 중앙으로 폴백. |
| E-07 | 별도 3D 창 포커스 시 `browser.tabs.onActivated` 발화 | `lib/edit-store/provider.tsx:119-135`·`provider-bridges.ts:19-24`가 확장 popup 창의 탭 활성화를 무시해 SidePanel `activeTabId`와 Pick 가드(`blockedPickTabRef`, `expectedTabId`)를 오염시키지 않음. |
| E-08 | 별도 3D 창(popup)이 `runtime.sendMessage` 호출 시 `sender.tab` 존재 | `lib/messages/background-router.ts:227`이 `sender.id === browser.runtime.id && sender.url?.startsWith(extensionOrigin)` 조건으로 확장 UI 발신으로 정상 인식해 content 발신 오분류·드롭을 방지. |
| E-09 | 외부 확장 또는 변조된 `tabId`로 메시지 전송 | `sender.id !== browser.runtime.id` 또는 비바인딩/비정수 `tabId` 검사에서 즉시 거부(무응답 또는 `{ ok: false }`). |
| E-10 | SidePanel이 닫힌 상태에서 별도 3D 창만 열려 있는 경우 | 별도 창이 대상 탭과 직접 Port + Background 캡처로 독립 동작하며, 이후 SidePanel을 다시 열면 현재 `containerMode: 'window'` 상태를 동기화해 중복 구독을 방지. |
| E-11 | Overlay가 열린 상태에서 별도 창 열기 클릭 | 기존 Overlay(`TOGGLE_OVERLAY_MODE` open=false)를 먼저 정리한 뒤 별도 창을 열어 표시 중인 뷰 1개 원칙을 유지. |
| E-12 | 대상 탭 네비게이션으로 `activeTab` 권한이 소멸한 뒤 `captureVisibleTab` 실패 (D-05) | `handleCapture`가 권한 오류를 `ACTIVE_TAB_PERMISSION_EXPIRED`로 분류 반환 → 별도 창은 크래시 없이 "페이지 이동으로 배경 캡처 권한이 만료되었습니다(대상 탭에서 확장 아이콘 재클릭으로 복구)" 안내 배너를 표시하고 배경 캡처 생략(층 구조/복제 DOM 폴백)으로 계속 동작. |

## 8. 수용 기준 (AC-n)
> 통합/E2E 검증은 `INT-20261204-014558` Fixture(`vite-react18-mui-v5`, `vite-react19-shadcn-tw4`, `next16-react19-antd5`, `monorepo-pnpm-app`) 및 Vitest 단위 테스트로 수행한다.

- **AC-01 (별도 창 열기 및 기존 모드 보존)**: SidePanel 툴바/3D 섹션에서 별도 창 버튼을 클릭하면 Chrome popup 확장 창이 열려 대상 탭의 3D 레이어 뷰가 렌더링되며, 기존 SidePanel·Overlay 모드 전환도 정상 동작한다.
- **AC-02 (원본 탭 캡처·Pick·2D 프리뷰 정상 동작)**: 3D 별도 창을 열고 포커스한 뒤에도 원본 대상 탭에서 캡처·Pick·2D 프리뷰(및 EditItem 큐 반영)가 `activeTabId` 오염이나 Pick 가드 오차단 없이 정상 동작한다.
- **AC-03 (대상 탭당 창 1개 유지)**: 같은 대상 탭에 대해 별도 창 열기를 재실행하면 새 창이 추가 생성되지 않고 기존 창이 포커스된다(창 개수 1개 유지).
- **AC-04 (대상 탭 이동 추적 및 타 탭 오캡처 방지)**: 대상 탭을 다른 브라우저 창으로 드래그 이동한 뒤에도 `tabs.onAttached` 갱신을 통해 정상 캡처되며, 대상 탭이 비활성인 상태에서 캡처 요청 시 타 탭을 오캡처하지 않고 `TARGET_TAB_NOT_ACTIVE` 안내를 표시한다.
- **AC-05 (대상 탭 닫힘·origin 이탈·`activeTab` 권한 소멸 안내 및 메모리 폐기)**: 대상 탭을 닫거나 접근 불가 origin으로 이동하면 별도 창에 안내 배너가 표시되고 메모리의 스냅샷·스크린샷 참조가 무효화된다. 대상 탭 네비게이션으로 `activeTab` 권한이 소멸해 `captureVisibleTab`이 실패할 경우에도 크래시 없이 `ACTIVE_TAB_PERMISSION_EXPIRED` 창 안내·폴백이 동작한다(D-05).
- **AC-06 (창 위치·크기 기억 및 경계 클램핑)**: 창 이동·리사이즈 후 닫았다가 다시 열면 위치·크기가 `storage`에서 복원되며, 화면 밖 좌표 주입 시 가용 화면 경계 내로 클램핑된다. `browser.storage.local`에는 DOM/스크린샷 데이터가 저장되지 않는다.
- **AC-07 (권한 최소화·보안·구독 최적화)**: `wxt.config.ts:11` 권한은 기존 4개(`sidePanel`, `activeTab`, `debugger`, `storage`)를 유지하고 `verify-manifest.mjs:24`가 통과한다. `sender.id`·`tabId` 검증 단위 테스트와 표시 중인 뷰 1곳 단독 구독·직접 Port 통신 단위 테스트가 통과한다.
- **AC-08 (전체 빌드·정적 분석·테스트 통과)**: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`가 모두 Exit 0으로 통과한다.

## 9. 가정과 리스크
### 핵심 결정 (D-n 요약)
- **D-01**: 그룹 2/2로 SidePanel/Overlay 외 독립 창 컨테이너를 `INT-20261206-005146`(실제 컴포넌트 층 렌더)과 분리 — 근거: ① 독립 결과 ③ 영향 경계 ② 단독 완료 가능 / 폐기 대안: 단일 intent 묶음.
- **D-02**: `https://github.com/charpeni/react-anatomy` (MIT, `6738e2c` `2026-11-25`) 참고, `INT-20261204-014557` CSS 3D 독립 스테이지·Subtree Focus(`10~40층`)·`maxNodes = 250`·`maxDepth = 40` 계약 위에 적층 / 폐기 대안: Three.js WebGL 재작성.
- **D-03**: Chrome 확장 `chrome.windows.create({type:'popup'})` 확장 페이지 창 채택 / 폐기 대안: Electron·Tauri 네이티브 앱.
- **D-04**: 우선순위 `P3` 하향 / 폐기 대안: `P2` 유지.
- **D-05**: `activeTab` 권한 소멸 후 `captureVisibleTab` 실패 경로(창 안내·폴백)를 창 수명주기 제약에 포함 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), `activeTab`은 대상 탭 네비게이션 시 소멸 / 폐기 대안: `tabs` 권한 추가로 상시 캡처.

### 가정
- Chrome MV3에서 `chrome.windows.create` / `update` / `onRemoved` 및 `chrome.tabs.onAttached` / `onDetached` / `onRemoved` / `onUpdated`는 `windows`·`tabs` 별도 권한 없이 동작한다(단, `tabs` 권한 부재로 비허용 origin의 `changeInfo.url`은 비노출될 수 있으며 E-04로 방어하고, 네비게이션 후 `activeTab` 권한 소멸은 E-12로 방어).
- `INT-20261206-005146` 미구현 상태에서도 기존 `INT-20261204-014557` CSS 3D 스테이지로 본 intent를 단독 완료·배포할 수 있다.
- 다중 모니터 정확한 디스플레이 좌표 조회(`chrome.system.display`)는 별도 권한이 필요하므로 추가 권한 없이 현재 창 `window.screen`(`availLeft`/`availTop`/`availWidth`/`availHeight`) 기반 클램핑 + 유효성 폴백을 사용한다.

### 리스크 및 완화
- **R-01 (다중 모니터 좌표 오차)**: `chrome.system.display` 권한 없이 `window.screen`만으로는 분리된 보조 모니터의 전체 가상 데스크탑 경계를 완벽히 알지 못할 수 있음 → 음수/과대 좌표 이상치 검사 + 생성 직후 `windows.get`으로 실제 배치 확인 및 기본 중앙 폴백 적용.
- **R-02 (SW 유휴 종료 후 레지스트리 유실)**: MV3 Service Worker가 유휴 종료되면 인메모리 창 맵이 초기화됨 → `windows.getAll({ populate: true, windowTypes: ['popup'] })`로 확장 URL(`?tabId=`)을 재스캔해 레지스트리를 복구하는 멱등 조회 경로 제공.
- **R-03 (Popup 창 발신 오분류 회귀)**: `lib/messages/background-router.ts:227` 수정이 기존 content/sidepanel 라우팅을 깨뜨릴 위험 → 기존 라우터 테스트 + popup 발신(`sender.tab` 포함) 전용 단위 테스트 추가.
- **R-04 (Fixture E2E 선행 의존)**: `INT-20261204-014558`이 현재 `planned` 상태이므로 E2E 자동화 시점에 해당 fixture가 아직 없으면 기존 `pnpm test:e2e:core` + 단위/통합 테스트로 선검증하고 fixture 준비 후 4종 E2E를 확장한다.
- **R-05 (`activeTab` 권한 소멸로 인한 캡처 실패 — D-05)**: 대상 탭 네비게이션 시 `activeTab` 권한이 소멸해 `captureVisibleTab`이 거부될 수 있음 → `tabs` 권한 추가 대신 `handleCapture`에서 `ACTIVE_TAB_PERMISSION_EXPIRED`로 분류 반환하고, 별도 창에 권한 재부여 안내 배너 및 배경 캡처 생략 폴백(E-12)을 제공해 완화한다.

### 인계 충실성 대조표 (11범주)
| 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1 개요 | §2 Step 3·4 | 통과 |
| ② 문제·영향 | `## 문제` | §1 개요·§2 범위 | §5 리스크 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-01~08·§8 AC-01~08 | §3 태스크 매핑 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` | §3 영향 시스템·모듈·데이터 | §2 Step 1~7 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-01~06·§7 E-01~12 | §5 리스크·파급 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-05:` | §9 핵심 결정 | §5 리스크·파급 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope·§9 가정 | §5 리스크·파급 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-02:`/`- D-03:`/`- D-05:` 폐기 대안 | §6.5 용어·기각 접근·§7 | §5 리스크·파급 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-06·§9 가정 | §2 Step 7·§4 DoD | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`[x]` 확정)·`## 제약` | §9 가정·§10 미해결 질문 | §5 리스크·파급 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`·`- 관련 intent:` | §1 개요·§9 모의 독해 | §3 매핑·§6 실행 흐름 | 통과 |

- **새 세션 모의 독해 판정**: 통과 — 새 세션이 `spec.md`와 `plan.md`만으로 대상 파일(`경로:라인`), 스키마 변경 순서(`core-contract spec.md §6.1.7` → `packages/shared`), 직접 Port·보안 가드·`activeTab` 소멸 폴백(D-05) 설계, 검증 명령(`pnpm lint`/`format:check`/`typecheck`/`test`/`build`)을 원문 손실 없이 즉시 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
