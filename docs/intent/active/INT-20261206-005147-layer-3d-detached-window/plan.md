# Plan: 3D 레이어 뷰 별도 데스크탑 창 모드
- Intent: [INT-20261206-005147](intent.md) | Tier: 3 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **사전 산정 등급**: **Tier 3 (Strict)** (구현 착수 시 `zAgent-code-planner`가 최종 교차 검증)
- **산정 근거**:
  1. **공개 공유 계약 변경**: `packages/shared/src/schemas/layer-3d.ts:13`의 `ViewerContainerModeSchema`에 `'window'` 추가(`AGENTS.md §4-2`에 따라 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md §6.1.7` 선행 갱신 및 모노레포 전체 `pnpm typecheck`·`pnpm test` 필수).
  2. **신규 진입점 및 다중 모듈 구조 변경**: WXT unlisted HTML 진입점(`entrypoints/layer-3d-window/`) 신설, Background 라우팅(`lib/messages/background-router.ts:227` popup 판정 수정, `lib/background/message-router.ts:137-148` 활성 탭 가드·`activeTab` 권한 소멸 분류, `entrypoints/background.ts` `tabs.onAttached`/`onDetached`), Content 직접 Port(`entrypoints/content.ts`), SidePanel `activeTabId` 보호(`lib/edit-store/provider.tsx:119-135`, `entrypoints/sidepanel/provider-bridges.ts:19-24`) 등 전 계층 연동.
  3. **보안·격리 불변 조건**: `sender.id`·`tabId` 검증, D-07 `tabId` 격리, 메모리 전용(DOM/스크린샷 `storage`·큐 배제), 권한 최소화(`wxt.config.ts:11` 무변경, D-05 `activeTab` 소멸 폴백).
  4. **프론트엔드 UI 및 E2E 검증 대상**: 별도 창 UI 렌더링, Pick·2D 프리뷰 회귀 방지 및 브라우저/Playwright 검증 필요.

## 2. 실행 순서 (Steps)

### Step 1: 선행 계약 문서 및 `@csspicker/shared` 스키마 갱신
- **작업 내용**:
  - `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md §6.1.7`의 `ViewerContainerModeSchema` 명세에 `'window'` 추가.
  - `packages/shared/src/schemas/layer-3d.ts:13`의 `ViewerContainerModeSchema`를 `z.enum(['sidepanel', 'overlay', 'window'])`로 확장(`Layer3DViewStateSchema` `:50-59` 자동 반영).
  - `packages/shared` 스키마 단위 테스트에 `'window'` 허용 케이스 추가.
- **검증**: `pnpm --filter @csspicker/shared test && pnpm typecheck`
- **롤백**: `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md packages/shared/`

### Step 2: 창 경계 클램핑 유틸리티·창 레지스트리·뷰 상태 일반화
- **작업 내용**:
  - `packages/extension/lib/layer-3d/window-bounds.ts` (신규) 및 단위 테스트: `DETACHED_3D_WINDOW_BOUNDS_KEY` 저장/로드(`browser.storage.local` 위치·크기 전용)와 화면 경계 클램핑(`clampWindowBounds`, 최소 `480 × 360`, 기본 `1120 × 760`, 외장 모니터 분리 이상치 폴백) 구현.
  - `packages/extension/lib/background/detached-window-registry.ts` (신규) 및 단위 테스트: `targetTabId ↔ { targetWindowId, popupWindowId, popupTabId, targetOrigin }` 매핑, 싱글톤 조회/재스캔(`windows.getAll`), `tabs.onAttached` 기반 `targetWindowId` 동적 갱신 구현.
  - `packages/extension/lib/layer-3d/view-state.ts:9-39`, `packages/extension/lib/layer-3d/overlay-sync.ts:6-21`, `packages/extension/lib/layer-3d/controller.ts:50-62`, `:202-209` 업데이트: `'window'` 컨테이너 모드 지원(`setContainerMode`, 기존 `toggleOverlay` 호환 유지).
- **검증**: `pnpm --filter @csspicker/extension test`
- **롤백**: 신규 유틸 파일 삭제 및 `lib/layer-3d/` 변경분 `git checkout`.

### Step 3: Background 라우팅·보안 검증·캡처 활성 탭 가드·`activeTab` 소멸 분류·창 이벤트 등록
- **작업 내용**:
  - `packages/extension/lib/messages/background-router.ts:217-268` (`:227` 수정): `sender.id === browser.runtime.id && (!sender.tab || sender.url?.startsWith(extensionOrigin))`로 popup 확장 창 발신 메시지를 확장 UI로 정상 분류.
  - `packages/extension/lib/messages/background-router.ts:321-328` (`createFeatureListener`): `sender.id !== browser.runtime.id` 검증 추가.
  - `packages/extension/lib/background/message-router.ts:137-148` (`handleCapture`): `captureVisibleTab(targetWindowId)` 호출 전 `targetTabId`가 `targetWindowId`의 현재 활성 탭인지 확인하고 아니면 `TARGET_TAB_NOT_ACTIVE` 반환. 대상 탭 네비게이션 후 `activeTab` 권한 소멸로 `captureVisibleTab`이 권한 오류를 던지면 `ACTIVE_TAB_PERMISSION_EXPIRED`로 분류 반환(D-05).
  - `packages/extension/entrypoints/background.ts:28-81`: `tabs.onAttached`, `tabs.onDetached`, `windows.onRemoved` 리스너 등록, `OPEN_DETACHED_3D_WINDOW`/`FOCUS_DETACHED_3D_WINDOW`/`CLOSE_DETACHED_3D_WINDOW` 처리 및 `tabs.onRemoved`/`tabs.onUpdated`(URL 부재·권한 이탈 포함) 시 별도 창 상태 브로드캐스트.
  - `packages/extension/lib/messages/schemas.ts:491` 및 신규 메시지 스키마/라우터 단위 테스트 보강.
- **검증**: `pnpm --filter @csspicker/extension test && pnpm --filter @csspicker/extension typecheck`
- **롤백**: `git checkout -- packages/extension/entrypoints/background.ts packages/extension/lib/background/ packages/extension/lib/messages/`

### Step 4: Content Script 직접 Port 통신 (`chrome.tabs.connect`) 및 단독 구독 제어
- **작업 내용**:
  - `packages/extension/entrypoints/content.ts:49-58`에 `browser.runtime.onConnect` Port 리스너 추가(`port.sender?.id === browser.runtime.id` 및 `csspicker-layer3d:` 이름 검증, `frameId: 0` 대상).
  - `packages/extension/lib/messages/install-content.ts:246-259`, `:338-366`, `:591-605`, `:633-710`과 연동해 별도 창 Port가 직접 스냅샷 요청·결과 수신·노드 하이라이트/선택 동기화를 수행하도록 연결(Background SW 대용량 중계 우회, `INT-20261206-005146` 정합).
  - 표시 중인 뷰(SidePanel·Overlay·별도 창 중 1곳)만 스냅샷을 구독하도록 활성 뷰 전환 로직 및 단위 테스트 추가.
- **검증**: `pnpm --filter @csspicker/extension test`
- **롤백**: `git checkout -- packages/extension/entrypoints/content.ts packages/extension/lib/messages/install-content.ts`

### Step 5: 신규 WXT 별도 창 진입점(`layer-3d-window`) 구현
- **작업 내용**:
  - `packages/extension/entrypoints/layer-3d-window/index.html`, `main.tsx`, `DetachedLayer3DApp.tsx` 신규 생성(`AGENTS.md §4-5` 명명 준수).
  - 기존 `Scene3DStage`(`Scene3DStage.tsx:22-32`), `CameraControls`(`CameraControls.tsx:18-32`), `LayerInspectorPanel`을 재사용해 3D 뷰를 렌더링.
  - URL 쿼리(`tabId`, `windowId`) 파싱·검증 후 대상 탭과 직접 Port 연결, 캡처 요청은 Background 경유(`targetWindowId` + 활성 탭 가드).
  - 대상 탭 닫힘(`target-closed`), origin/권한 이탈(`target-navigated` 또는 Port 단절), 비활성 탭 캡처(`TARGET_TAB_NOT_ACTIVE`), `activeTab` 권한 소멸(`ACTIVE_TAB_PERMISSION_EXPIRED` — 배경 캡처 생략 폴백 및 확장 아이콘 재클릭 안내, D-05) 안내 배너 및 메모리 스냅샷/스크린샷 즉시 폐기 처리.
  - 창 이동/리사이즈 시 위치·크기만 디바운스해 `browser.storage.local`에 저장(DOM·스크린샷 저장 금지).
- **검증**: `pnpm --filter @csspicker/extension build` (WXT 빌드 + `scripts/verify-manifest.mjs:24` 권한 4개 검증 포함)
- **롤백**: `packages/extension/entrypoints/layer-3d-window/` 디렉터리 삭제.

### Step 6: SidePanel 연동 및 `activeTabId`·Pick 가드 보호
- **작업 내용**:
  - `packages/extension/lib/edit-store/provider.tsx:119-135` 및 `packages/extension/entrypoints/sidepanel/provider-bridges.ts:19-24`: `browser.tabs.onActivated`가 CSSPicker popup 확장 창 탭 활성화를 무시하도록 필터링 추가(Pick 가드 `App.tsx:144-156`, `:312`, `:369-385`, `:588-597` 보호).
  - `packages/extension/components/layer-3d/CameraControls.tsx:243-251` 및 `packages/extension/entrypoints/sidepanel/App.tsx:1009-1058`, `:1139`, `:1209-1294`: "별도 창" 열기 버튼 추가, Overlay 열림 시 상호 배타 정리, 별도 창 활성 중 SidePanel 3D 섹션 스냅샷 구독 중단 및 "별도 창에서 표시 중 / 창으로 이동 / SidePanel로 복귀" 플레이스홀더 표시.
  - `packages/extension/entrypoints/sidepanel/` 및 `lib/edit-store/` 회귀 테스트 추가.
- **검증**: `pnpm --filter @csspicker/extension test && pnpm --filter @csspicker/extension typecheck`
- **롤백**: `git checkout -- packages/extension/entrypoints/sidepanel/ packages/extension/components/layer-3d/ packages/extension/lib/edit-store/`

### Step 7: 전체 정적 분석·빌드·테스트 및 E2E/브라우저 검증
- **작업 내용**:
  - 루트 전체 검증(`pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`) 실행.
  - `wxt.config.ts:11` 권한 무변경(`['sidePanel', 'activeTab', 'debugger', 'storage']`) 및 `scripts/verify-manifest.mjs:24` 통과 확인.
  - 브라우저/Playwright 검증(`pnpm test:e2e:core`, `INT-20261204-014558` Fixture 4종 가용 시 별도 창 열기·재클릭 싱글톤·원본 탭 Pick/2D 프리뷰·대상 탭 닫힘 안내 시나리오 검증).
- **검증**: 모든 검증 명령 Exit Code 0 및 브라우저 콘솔 에러 0건.
- **롤백**: 실패 원인에 따라 해당 Step으로 회귀.

## 3. Intent 태스크 매핑
| Intent 태스크 | 상태 | 매핑 Step | 비고 |
| :--- | :--- | :--- | :--- |
| `T-01 [P3]` 선행 계약 문서·`ViewerContainerModeSchema` `'window'` 추가 | `[ ]` | Step 1 | — |
| `T-02 [P3]` 창 경계 클램핑·창 레지스트리·뷰 상태 일반화 | `[ ]` | Step 2 | depends: T-01 |
| `T-03 [P3]` Background 라우팅·보안 검증·캡처 가드·창/탭 이벤트 | `[ ]` | Step 3 | depends: T-02 |
| `T-04 [P3]` Content Script 직접 Port 통신·단독 구독 제어 | `[ ]` | Step 4 | depends: T-03 |
| `T-05 [P3]` WXT 별도 창 진입점 `layer-3d-window` | `[ ]` | Step 5 | depends: T-03, T-04 |
| `T-06 [P3]` SidePanel 연동·`activeTabId`·Pick 가드 보호 | `[ ]` | Step 6 | depends: T-05 |
| `T-07 [P3]` 전체 정적 분석·빌드·테스트·E2E/브라우저 검증 | `[ ]` | Step 7 | depends: T-01 ~ T-06 |

## 4. 검증 계획 (DoD)
- **정합성 게이트 (SSOT `AGENTS.md §A`)**:
  - `게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경(@csspicker/shared ViewerContainerModeSchema), ④ 보안(sender.id·tabId 검증 및 메모리 전용) / 방식: 2-pass`
- **자동화 검증 명령 (저장소 루트 기준)**:
  - 린트: `pnpm lint` (`oxlint`) — Exit 0
  - 포맷: `pnpm format:check` (`oxfmt`) — Exit 0
  - 타입: `pnpm typecheck` (`pnpm -r typecheck`) — Exit 0
  - 단위·통합 테스트: `pnpm test` (`pnpm -r test`, `vitest run`, `happy-dom`) — Exit 0
  - 빌드 및 매니페스트 권한 검증: `pnpm build` (`wxt build && node scripts/verify-manifest.mjs`) — Exit 0
  - E2E 타입체크 및 핵심 E2E: `pnpm typecheck:e2e`, `pnpm test:e2e:core` (및 `INT-20261204-014558` Fixture 준비 시 `pnpm test:e2e`)
- **핵심 검증 체크리스트**:
  - [ ] `packages/extension/wxt.config.ts:11` 권한 4개 유지(`tabs`·`windows` 미추가) 및 `verify-manifest.mjs:24` 통과
  - [ ] Popup 창 `sender.tab` 보유 메시지 정상 라우팅 + `sender.id`·`tabId` 검증 단위 테스트 통과
  - [ ] `tabs.onAttached` 동적 `windowId` 갱신 + `captureVisibleTab` 전 활성 탭 확인(`TARGET_TAB_NOT_ACTIVE`) 단위 테스트 통과
  - [ ] `activeTab` 권한 소멸 후 `captureVisibleTab` 실패 경로(`ACTIVE_TAB_PERMISSION_EXPIRED` 창 안내·폴백, D-05) 단위 테스트 통과
  - [ ] `clampWindowBounds` 화면 밖 좌표 클램핑 및 `storage` DOM/스크린샷 미저장 검증 통과
  - [ ] 별도 창 열림 상태에서도 원본 탭 Pick·2D 프리뷰·SidePanel `activeTabId` 무오염 확인
  - [ ] 표시 중인 뷰 1곳 단독 구독 + 직접 Port(`tabs.connect`, `frameId: 0`) 통신 및 단절 시 메모리 폐기 확인
  - [ ] 모든 변경 파일 UTF-8 (No BOM)·순수 LF·2-space 들여쓰기 확인

## 5. 리스크 · 파급
| 리스크 / 파급 | 영향 범위 | 대응 전략 |
| :--- | :--- | :--- |
| **Popup 창 `sender.tab` 오분류** | `lib/messages/background-router.ts:227` | `sender.id` + 확장 origin 기반 판정으로 교체하고 기존 content/sidepanel 라우팅 회귀 테스트 추가. |
| **`activeTabId` 오염으로 Pick 가드 오차단** | `lib/edit-store/provider.tsx:119-135`, `provider-bridges.ts:19-24`, `App.tsx:312,369-385,588-597` | popup 확장 창 탭 활성화 이벤트를 필터링하고, 커밋 `90663a3` Pick 가드 단위 테스트로 회귀 방지. |
| **탭 드래그 이동 후 스테일 `windowId` 오캡처** | `entrypoints/background.ts`, `lib/background/message-router.ts:137-148` | `tabs.onAttached`로 `targetWindowId` 갱신 + 캡처 직전 활성 탭 일치 검사 강제. |
| **`tabs` 권한 부재로 비로컬 origin 이동 미감지** | `wxt.config.ts:11`, `tabs.onUpdated` | `changeInfo.url` 부재 + 직접 Port `onDisconnect` 이중 감지로 즉시 스냅샷 무효화 및 재연결 안내. |
| **`activeTab` 권한 소멸 후 `captureVisibleTab` 실패 (D-05)** | `lib/background/message-router.ts:137-148`, `entrypoints/layer-3d-window/` | `tabs` 권한 추가 없이 `ACTIVE_TAB_PERMISSION_EXPIRED` 분류 반환 + 별도 창 안내 배너 및 배경 캡처 생략 폴백. |
| **외장 모니터 분리 후 화면 밖 창 복원** | `lib/layer-3d/window-bounds.ts` | `clampWindowBounds` 경계 클램핑 + 이상치 시 기본 크기(`1120 × 760`) 중앙 배치 폴백. |
| **공유 계약 변경 파급** | `packages/shared`, `extension`, `daemon`, `mcp-server` | `core-contract spec.md §6.1.7` 선행 갱신 후 `pnpm typecheck`·`pnpm test` 전체 실행. |
| **`INT-20261204-014558` Fixture 미준비 시점** | E2E 검증 | 단위·통합 테스트 + `pnpm test:e2e:core`로 선검증하고, Fixture 4종 구축 후 전체 E2E 시나리오 확장. |

## 6. 실행 흐름
```mermaid
flowchart TD
    S0["Spec/Plan Gate 개방 (사용자 구현 지시 대기)"] --> S1["Step 1: 선행 core-contract spec.md §6.1.7 및 shared ViewerContainerModeSchema 갱신"]
    S1 --> S2["Step 2: window-bounds · detached-window-registry · view-state/controller 확장"]
    S2 --> S3["Step 3: background-router popup 판정 · sender.id/tabId 검증 · tabs.onAttached · 활성 탭/권한 소멸 캡처 가드"]
    S3 --> S4["Step 4: content.ts 직접 Port(tabs.connect) · 표시 뷰 단독 구독"]
    S4 --> S5["Step 5: WXT layer-3d-window 진입점 구현 (Scene3DStage/CameraControls/LayerInspectorPanel 재사용)"]
    S5 --> S6["Step 6: SidePanel 트리거 연동 · tabs.onActivated 필터링(activeTabId/Pick 가드 보호)"]
    S6 --> S7["Step 7: lint · format:check · typecheck · test · build · E2E 검증"]
    S7 --> R{"§A 정합성 게이트 필수(하드) 2-pass"}
    R -->|PASS| DONE["구현 완료 보고"]
    R -->|FAIL| FIX["결함 수정 루프 (합산 최대 3회)"]
    FIX --> S7
```
