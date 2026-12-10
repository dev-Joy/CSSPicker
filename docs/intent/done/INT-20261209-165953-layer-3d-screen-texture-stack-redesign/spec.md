# Spec: 3D 레이어 뷰 실제 화면 층 쌓기 재설계 및 별도 창 캡처 안정화
- Intent: [INT-20261209-165953](intent.md) | Status: planned | 작성일: 2026-12-09
- Intent updated_at: 2026-12-09T16:59:53+09:00

## 1. 개요
- 원 요구: 사용자 "SidePanel은 너무 좁아서 필요없지않나 싶어" / "나도 바뀌는구조가 좋은거같아" / "내가 생각한 3d 레이어는 아니긴하다" — 3D 레이어 뷰를 별도 창 전용으로 바꾸고 현재 3D 뷰 가독성 문제를 재설계로 해결 (출처: 대화 요청 2026-12-09). 본 intent는 분해 그룹 2/3(③ 캡처 안정성 선행 검증·대책 + ④ 실제 화면 텍스처 층 쌓기 재설계)이다.
- 문제: 별도 창 3D 뷰가 외곽선 박스·기울어진 라벨만 보여 레이어 구분이 어렵고, 3D 영역이 창 높이의 약 1/3이며 컨트롤이 3D보다 두드러진다. 별도 창 포커스 상태에서 captureVisibleTab(activeTab) 캡처 실패로 격자 폴백만 보였을 가능성이 있다(미확정 관찰).
- 목표: (1) 캡처 실패를 재현·원인 확정하고 원인별 대책·안내를 제공, (2) 각 노드를 실제 화면 텍스처 판으로 쌓아 회전·확대하는 3D 뷰(Firefox/Edge 3D View 유사)를 제공, (3) 3D 스테이지를 창의 주 영역으로, 컨트롤·인스펙터를 보조로 재배치.
- 인계 지시(intent): 첫 행동은 ③ 캡처 실패 재현·원인 확정(plan Step 1). 선행 INT-20261209-165952는 main 머지 완료(커밋 `9fa42d6`), INT-20261206-005147도 main 반영 상태로 진행한다. 후속은 INT-20261209-165954(다중 모니터 위치 복원).

## 2. 범위 (In-scope / Out-of-scope)
- In-scope
  - 별도 창 포커스 상태 캡처 실패 재현·원인 확정(Playwright E2E, 진단 로깅)과 원인별 대책·배지 문구.
  - `Scene3DStage` 렌더 재설계: 노드별 텍스처 판(복제 평면 1차 → 스크린샷 rect 크롭 2차 → 외곽선+원인 안내 3차, §6.2 초안).
  - 별도 창 레이아웃 재배치: 스테이지 가용 높이 채움(`minHeight: '340px'` 고정 제거, flex 1), 컨트롤·인스펙터 보조화(접기/오버레이).
  - 관련 단위 테스트·E2E(`e2e/tests/ui/layer-3d-planes.spec.ts`) 갱신 및 캡처 재현 시나리오 신규.
- Out-of-scope
  - SidePanel 3D·Overlay 제거(INT-20261209-165952, 완료), 다중 모니터 위치 복원(INT-20261209-165954).
  - 권한 추가(tabs·windows·`<all_urls>`), shared 스키마 필드 변경(§6.1 무변경 원칙), z-index·쌓임 맥락 구조 뷰(D-02 폐기 대안), WebGL 전환.
- 전제: 격자 폴백의 원인(캡처 실패)은 미확정 관찰이므로 ③ 선행 검증(FR-01)으로 확정한 뒤 ④(FR-04~FR-08)를 진행한다.

## 3. 영향 시스템 · 모듈 · 데이터
> 모든 경로는 저장소 루트 기준이며 main HEAD `4d6984b`에서 ±0행 재확인했다. intent 기재 라인과 다른 경우 "드리프트"로 표기한다.

### 3.1 캡처 경로 (③)
- `packages/extension/lib/background/message-router.ts:164-197` handleCapture (드리프트: intent `:169-197` → 실제 `:164-197`)
  - `:169-175` windowId = `sender.tab.windowId`(content 발신) 또는 `record.windowId`
  - `:176` targetTabId = `sender.tab?.id`(content script를 보낸 탭)
  - `:177-183` `deps.getTab` 결과 `tab.active !== true`일 때만 `TARGET_TAB_NOT_ACTIVE` — 포커스 창·lastFocusedWindow 검사 없음(별도 창 포커스만으로는 이 오류가 나지 않음)
  - `:185` windowId = `tab.windowId ?? windowId`, `:186-188` getTab throw → 코드 없는 error
  - `:190-196` captureVisibleTab throw + `isActiveTabPermissionError` → `ACTIVE_TAB_PERMISSION_EXPIRED`
  - `:55-58` `CAPTURE_ERROR_CODES`, `:70-74` `isActiveTabPermissionError`(정규식 `/activeTab|<all_urls>|permission/i`)
- `packages/extension/entrypoints/background.ts:43-46` `browser.tabs.captureVisibleTab(windowId ?? browser.windows.WINDOW_ID_CURRENT, { format: 'png' })`, `:52` `getTab: (tabId) => browser.tabs.get(tabId)`
- `packages/extension/lib/messages/install-content.ts:267-289` requestVisibleTabCapture(`:282-284` 두 코드만 throw), `:373-396` completeSnapshotResult(`:376-379` `hasUsableCloneBundle` 참이면 captureVisibleTab 미호출), `:466` finishSnapshot, `:692` CAPTURE_3D_SNAPSHOT(SW 경로), `:744` handleDirectMessage(직접 경로)
- `packages/extension/lib/layer-3d/capture-sequence.ts:31-36` classifyFailure → `'target-tab-not-active'`/`'permission-expired'`, `:51` runCaptureSequence(hide→rAF→capture→restore), `:79-83` 실패 시 `fallback: 'grid-pattern'`
- `packages/extension/lib/constants.ts:2-6` `LOCAL_MATCHES`(`http://127.0.0.1/*`·`http://localhost/*`·`http://[::1]/*`) — host_permissions에 `<all_urls>` 없음 → captureVisibleTab은 activeTab 부여에 의존(Chrome 동작, 저장소 내 근거 없음 — FR-01 실측 대상)
- `packages/extension/wxt.config.ts:13` permissions, `:14` `host_permissions: [...LOCAL_MATCHES]`

### 3.2 스냅샷 흐름
- `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx:81` `parseDetachedWindowSearch`(`packages/extension/lib/background/detached-window-registry.ts:65`)로 tabId 고정 → 초기 캡처 `:249` `controller.requestCapture('subtree-focus')`(드리프트: 보고 `:244-246` → 실제 `:247-251` then 블록), 픽 결과 시 `:216`
- `packages/extension/lib/layer-3d/controller.ts:167-194` requestCapture — 직접 경로 `requestDirectSnapshot` 우선, 결과 null·실패 시 `deps.requestCapture`(`:188`, `:194`) SW 폴백
- 직접: `packages/extension/lib/layer-3d/direct-transport.ts:255` requestDirect3DSnapshot, `:266` `tabs.sendMessage(..., { frameId: 0 })`, `:286` 1MB 초과 시 Port 수신 / 폴백: `DetachedLayer3DApp.tsx:136-148` CAPTURE_3D_SNAPSHOT
- MAIN world: `packages/extension/lib/main-world/install.ts:227-244` `collectDomCloneBundle`(`packages/extension/lib/main-world/dom-clone-snapshot.ts:377`) 호출, 오류 시 번들 없이 회신
- `direct-transport.ts:99-106` `hasUsableCloneBundle`: `fallbackReason` 없음 + `root` 있는 plane ≥ 1
- `packages/extension/lib/layer-3d/dom-clone-types.ts:11-16` fallback 사유(`react-version-below-18.2`·`non-react`·`budget-exceeded`·`clone-error`)
- 정적 판단: 외곽선+격자만 보였다면 (1) 복제 번들 불가 AND (2) captureVisibleTab 실패가 동시 발생.

### 3.3 렌더 (④)
- `packages/extension/components/layer-3d/Scene3DStage.tsx`(397줄, export `:81`): CSS 3D transform(WebGL 아님, `:17-18`), `:50` GRID_PATTERN, `:55-61` CAPTURE_ERROR_LABEL, `:73-79` backdropOf, `:99` isScreenshot, `:101` showTransparentHitbox, `:173-183` 컨테이너(`:175` `minHeight: '340px'`, `:180` `perspective: '1200px'`), `:185-202` 복제 스테이지 `<iframe data-clone-stage sandbox="" srcDoc>`, `:210` preserve-3d, `:213-229` 스크린샷/격자 backdrop(`:215` `data-backdrop-kind`, `:222` translateZ(0px), `:225` cover, opacity 0.45) — 스크린샷은 뷰포트 1장을 z=0 배경으로만 사용(요소별 크롭 텍스처 없음, 드리프트: 보고 "img `:114`"는 실제 LOD 주석이며 img 요소 없음), `:242-335` 노드 `<button>`(`:263` translateZ), `:43-48` KIND_STYLE, `:338-360` BillboardLabel, `:375-392` 캡처 오류 배지
- `packages/extension/lib/layer-3d/stage-srcdoc.ts:84` buildStageSrcdoc
- `packages/extension/lib/layer-3d/scene-math.ts:29` translateZOf = depth*explodeGap, `:31` portalBandZOf, `:76` filterVisibleLayerNodes
- depth: React Fiber DFS(`packages/extension/lib/main-world/snapshot-3d.ts:248` walkSubtree, `:284` depth + 1), `packages/extension/lib/layer-3d/snapshot.ts:217-218` clampDepth. z-index·쌓임 맥락 계산 코드 없음.

### 3.4 레이아웃
- `DetachedLayer3DApp.tsx:376` `<main className="space-y-3 p-3 text-sm">` 세로 쌓기, `:405-419` Scene3DStage 렌더
- `packages/extension/entrypoints/layer-3d-window/style.css` — `body { min-height: 100vh; }`뿐
- `packages/extension/lib/layer-3d/window-bounds.ts:9` 기본 창 `{ width: 1120, height: 760 }` → 340px 고정 + 세로 쌓기가 1/3 높이 원인 후보

### 3.5 상한·계약·바인딩
- maxNodes: `packages/extension/lib/layer-3d/snapshot.ts:19` `FULL_PAGE_MAX_NODES = 250`, `dom-clone-types.ts:22` `MAX_PLANES: 250`, `:23` `MAX_PLANE_NODES: 120`, `:24` `MAX_PLANE_DEPTH: 16`, 사용 `snapshot-3d.ts:375-380`, `snapshot.ts:183-192`, `packages/shared/src/schemas/layer-3d.ts:46` 주석
- shared: `packages/shared/src/schemas/layer-3d.ts:15` Layer3DNodeSchema, `:38` Layer3DSnapshotSchema(`:44` baseScreenshotDataUrl, `:46` truncated), `:50` Layer3DViewStateSchema. 확장 내부 `packages/extension/lib/messages/types.ts:218-231` Snapshot3DResultPayload(snapshotId·cloneBundle·baseScreenshotError). 계약 문서 = `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7(Layer3DSnapshotSchema 포함)
- 바인딩: `packages/extension/lib/background/detached-window.ts:139-166` isAllowedControlSender, `:209-213` windows.create popup `?tabId&windowId` focused:true, `detached-window-registry.ts:78` parseDetachedWindowUrl, `packages/extension/lib/messages/background-router.ts:226` isFromExtensionPage·`:231-245` isTabAllowedForSender(드리프트: intent `:228-249` → 실제 `:226-245`), tabs.onAttached `background.ts:154`·`detached-window.ts:428`
- 권한 검사: `packages/extension/scripts/verify-manifest.mjs:7` REQUIRED_PERMISSIONS, `:81-86` 정확히 4개
- storage: `window-bounds.ts:101-110` saveWindowBounds(`:109` 유일 storage.set)
- 재사용 자산: `docs/code-asset-index/COMPONENTS.md:48-51`(BillboardLabel·CameraControls·LayerInspectorPanel·Scene3DStage), `:169-171` capture-sequence, `:174-178` direct-transport, `:184-194` scene-math

## 4. 기능 요구사항 (FR-n)
- **FR-01 (캡처 재현·원인 확정)**: Playwright E2E(stack fixture `vite-react19-shadcn-tw4`)로 별도 창이 포커스된 상태에서 3D 캡처를 실행하고 (a) cloneBundle `fallbackReason`(또는 번들 부재) (b) captureVisibleTab 실제 오류 메시지·코드를 수집해 원인을 확정한다. 진단 정보는 메모리 전용 결과(payload 필드 또는 테스트 관측)로만 남기며 storage·로그 파일에 저장하지 않는다.
- **FR-02 (원인별 대책)**: FR-01에서 확정된 원인별로 권한 추가 없이 가능한 대책을 적용한다. 원인 후보와 권장 대책:
  - activeTab 미부여·만료(별도 창 포커스 중 captureVisibleTab 거부) → 사용자 제스처(확장 액션 클릭 등)로 재부여 후 재캡처 안내, 복제 평면 경로를 1차로 사용해 캡처 의존도 축소.
  - `TARGET_TAB_NOT_ACTIVE`(대상 탭 비활성) → 기존 E-02 유지 + "원본 탭을 활성화" 안내.
  - 복제 번들 fallback(`non-react`·`react-version-below-18.2`·`budget-exceeded`·`clone-error`) → 사유 노출 + 스크린샷 크롭 경로 사용.
- **FR-03 (원인 코드별 배지)**: 텍스처 불가 시 표시 배지가 원인 코드별 문구를 갖는다. 기존 `CAPTURE_ERROR_LABEL`(`Scene3DStage.tsx:55-61`) 5코드 + 복제 fallback 4사유 각각에 사람이 읽는 문구와 다음 행동 1줄을 매핑한다(문구 초안은 §6.3).
- **FR-04 (텍스처 판 렌더)**: 각 표시 노드를 노드 rect 크기의 "실제 화면 텍스처 판"으로 렌더하고 `translateZ(depth*gap)`로 쌓는다. 텍스처 소스 우선순위는 §6.2(초안, §10 Q1)를 따른다.
- **FR-05 (스크린샷 크롭)**: 복제 번들이 사용 불가이고 `baseScreenshotDataUrl`이 있으면, 창 측에서 canvas로 노드 rect(뷰포트 좌표)를 크롭한 텍스처를 판에 적용한다. 크롭 결과는 메모리(Object URL/ImageBitmap)에만 두고 스냅샷 교체·창 종료 시 해제한다.
- **FR-06 (외곽선 강등)**: 판별 텍스처를 얻지 못한 노드는 기존 KIND_STYLE 외곽선으로 표시하고, 스테이지 단위로 FR-03 원인 배지를 1회 표시한다. 단, 복제 번들이 usable인 상태에서 복제 단계가 그릴 내용이 없어 의도적으로 건너뛴 평면(`CloneSkippedReason` 중 `transparent-wrapper`·`collapsed`, `packages/extension/lib/layer-3d/dom-clone-types.ts:3-8`·`packages/extension/lib/main-world/dom-clone-snapshot.ts:539-580`)은 외곽선으로 표시하되 원인 배지 대상에서 제외한다(FR-03 원인 코드 비해당, §10 Q2). `offscreen`은 E-01 경로로 처리(기본 `showOffscreenNodes: false`로 표시 제외 — `packages/extension/lib/layer-3d/view-state.ts:17`·`packages/extension/lib/layer-3d/scene-math.ts:123-128`, 토글 시 노드 단위 "뷰포트 밖" 배지 — `packages/extension/components/layer-3d/Scene3DStage.tsx:425-441`) — FR-03 스테이지 배지 대상 아님; plane 단위 `budget-exceeded`로 외곽선 표시되는 노드가 있으면 FR-03 `budget-exceeded`(복제 예산 초과) 스테이지 배지 대상(§10 Q3).
- **FR-07 (주 영역 레이아웃)**: 별도 창에서 3D 스테이지가 가용 높이를 채운다(`minHeight: '340px'` 고정 제거, 창 레이아웃 flex column + 스테이지 flex 1). 컨트롤(CameraControls)은 스테이지 위 컴팩트 툴바/오버레이로, 인스펙터(LayerInspectorPanel)는 접을 수 있는 보조 패널로 배치한다.
- **FR-08 (상호작용 유지)**: 기존 회전·확대·팬·노드 선택·Spotlight·'이 층 편집'·카메라 프리셋·단축키 동작을 유지한다(드래그 중 LOD 포함).
- **FR-09 (maxNodes 확정)**: maxNodes = 250을 유지한다(확정). `FULL_PAGE_MAX_NODES`·`MAX_PLANES` 값 변경 없음.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (권한 불변)**: 권한 4개 유지: `["sidePanel","activeTab","debugger","storage"]` (tabs·windows 추가 금지, `packages/extension/scripts/verify-manifest.mjs`가 정확히 4개 검사). host_permissions `LOCAL_MATCHES` 변경 금지.
- **NFR-02 (메모리 전용)**: 스냅샷·스크린샷·복제 DOM·크롭 텍스처는 메모리 전용, storage는 창 bounds 4필드(left/top/width/height)만 (`packages/extension/lib/layer-3d/window-bounds.ts:109` 단일 쓰기).
- **NFR-03 (바인딩 불변)**: sender.id·tabId 바인딩 검증 유지(`packages/extension/lib/background/detached-window.ts:139-166`, `packages/extension/lib/messages/background-router.ts:226-245`).
- **NFR-04 (컨벤션)**: 루트 AGENTS.md §4 준수(`as const` 유니언, `import type`, named export, `PascalCase.tsx`/`kebab-case.ts`, 테스트는 대상 옆 `*.test.ts(x)`, E2E는 루트 `e2e/`). shared 계약 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7 선갱신(본 설계는 shared 무변경 목표).
- **NFR-05 (격리)**: 복제 스테이지는 `sandbox=""` iframe 격리 유지, 원본 페이지 DOM에 3D transform 주입 금지(`Scene3DStage.tsx:17-18`).
- **NFR-06 (성능)**: maxNodes = 250 상한에서 드래그 중 프레임 저하를 막기 위해 기존 LOD(드래그 중 srcdoc 재생성 금지)를 유지하고, 크롭은 스냅샷당 1회 계산·캐시한다.
- **NFR-07 (재현 환경)**: 검증 환경은 프로젝트 E2E stack fixture(`vite-react19-shadcn-tw4`), 사이드패널은 일반 탭(sidepanel.html)으로 열림.

## 6. 인터페이스 · 데이터 스키마
### 6.1 shared 계약 — 확정: 무변경
- `packages/shared/src/schemas/layer-3d.ts`(Layer3DNodeSchema·Layer3DSnapshotSchema·Layer3DViewStateSchema)는 변경하지 않는다. 텍스처는 확장 내부 payload와 창 측 처리로 해결한다. 구현 중 필드 추가가 불가피하면 §6.1.7 선갱신 후 반영하고 Tier·게이트를 재산정한다.

### 6.2 텍스처 소스 우선순위 — 초안(권장, §10 Q1)
| 순위 | 소스 | 조건 | 구현 근거(재사용) |
| :--- | :--- | :--- | :--- |
| 1 | 복제 번들 평면(sandbox iframe) | `hasUsableCloneBundle` 참 | `buildStageSrcdoc`(`stage-srcdoc.ts:84`), `Scene3DStage.tsx:185-202` |
| 2 | 뷰포트 스크린샷 노드 rect 크롭(창 측 canvas) | 복제 불가 + `baseScreenshotDataUrl` 존재 | `runCaptureSequence`(`capture-sequence.ts:51`), 신규 크롭 유틸(`lib/layer-3d/` kebab-case) |
| 3 | 외곽선 + 원인 안내 | 1·2 모두 불가 | KIND_STYLE(`Scene3DStage.tsx:43-48`), 배지(`:375-392`) |

### 6.3 확장 내부 payload — 초안
- `Snapshot3DResultPayload`(`packages/extension/lib/messages/types.ts:218-231`)에 진단용 선택 필드(예: `baseScreenshotErrorDetail?: string` — 원 오류 메시지 요약) 추가를 허용한다(확장 내부 타입, shared 아님). `baseScreenshotError` 유니언은 FR-01 결과에 따라 확장 가능.
- 배지 문구 초안(FR-03):
  - `permission-expired`: "캡처 권한 만료 — 원본 탭에서 확장 아이콘을 눌러 권한을 다시 부여하세요"
  - `target-tab-not-active`: "원본 탭 비활성 — 원본 탭을 활성화한 뒤 다시 캡처하세요"
  - `capture-failed`/`quota`/`unsupported`: 기존 라벨 + "잠시 후 다시 캡처"
  - 복제 fallback: `non-react` "React 페이지가 아님", `react-version-below-18.2` "React 18.2 미만", `budget-exceeded` "복제 예산 초과", `clone-error` "복제 오류"
  - plane 단위 `skippedReason: 'budget-exceeded'`(`packages/extension/lib/layer-3d/dom-clone-types.ts:3-8`)로 외곽선 강등된 노드도 같은 `budget-exceeded` "복제 예산 초과" 코드·문구를 재사용한다(§10 Q3).

## 7. 예외 · 엣지 케이스
- E-01: 노드 rect가 뷰포트 밖(스크롤 영역) → 스크린샷 크롭 불가(`viewportOnlyBase: true`) → 해당 노드만 외곽선 강등(FR-06).
- E-02: 캡처 중 대상 탭 비활성 → `TARGET_TAB_NOT_ACTIVE` 유지(타 탭 오캡처 방지, `message-router.ts:177-183`).
- E-03: 복제 번들 일부 plane만 `root` 존재 → root 있는 plane은 복제, 나머지는 3순위(외곽선)로 노드 단위 강등 — 복제 번들이 usable이면 스크린샷을 찍지 않으므로 2순위(스크린샷 크롭)를 쓸 수 없다(`packages/extension/lib/messages/install-content.ts:446-451`). 단, `skippedReason`이 `transparent-wrapper`·`collapsed`인 plane(그릴 내용 없음)은 외곽선 표시·배지 제외(FR-06 면제, §10 Q2). `offscreen`은 E-01 경로로 처리(기본 `showOffscreenNodes: false`로 표시 제외 — `packages/extension/lib/layer-3d/view-state.ts:17`·`packages/extension/lib/layer-3d/scene-math.ts:123-128`, 토글 시 노드 단위 "뷰포트 밖" 배지 — `packages/extension/components/layer-3d/Scene3DStage.tsx:425-441`) — FR-03 스테이지 배지 대상 아님. plane 단위 `budget-exceeded`로 외곽선 표시되는 노드가 있으면 FR-03 `budget-exceeded`(복제 예산 초과) 스테이지 배지 대상(§10 Q3).
- E-04: 1MB 초과 응답 → Port 경로(`direct-transport.ts:286`) 유지, 크롭은 창 측에서만 수행.
- E-05: 창 크기 변경(작은 창) → 스테이지는 남은 높이를 채우되 최소 가시 높이 확보, 컨트롤·인스펙터 접힘 상태 유지.
- E-06: 고 DPR 스크린샷 → 크롭 좌표에 `devicePixelRatio` 스케일 적용(스냅샷 viewport 대비 이미지 실제 크기 비율로 산출).
- E-07: 탭이 다른 창으로 이동 → 기존 tabs.onAttached 갱신(`background.ts:154`) 유지.
- 기각 접근: z-index·쌓임 맥락 구조 뷰, SidePanel/Overlay 재도입(D-01·D-02·D-03 폐기 대안) — 재도입 금지.

## 8. 수용 기준 (AC-n)
- **AC-01**: 캡처 재현 E2E가 별도 창 포커스 상태에서 실행되어 cloneBundle 상태(`fallbackReason` 또는 usable)와 captureVisibleTab 결과(성공 또는 오류 코드·메시지)를 단언·기록한다(FR-01).
- **AC-02**: FR-01 확정 원인에 대해 대책 적용 후, fixture(`vite-react19-shadcn-tw4`)에서 별도 창 3D가 격자 폴백 없이 텍스처 판을 1개 이상 표시하거나(성공), 실패 시 원인 코드별 배지 문구가 표시된다(FR-02·FR-03).
- **AC-03**: 복제 가능 fixture에서 복제 평면 텍스처 판이 1개 이상 렌더되고, depth가 다른 판은 서로 다른 translateZ 값을 가진다(단위 테스트로 판별 transform 단언, FR-04).
- **AC-04**: 복제 불가·스크린샷 성공 조건(단위 테스트 모의)에서 노드별 크롭 텍스처가 노드 rect 크기로 적용된다(FR-05). 크롭 유틸 단위 테스트가 DPR·뷰포트 밖 rect(E-01·E-06)를 검증한다.
- **AC-05**: 1120×760 기본 창에서 3D 스테이지 높이 ≥ 창 내부 높이의 60%이고, 스테이지 하단 아래 빈 공백이 없다(FR-07).
- **AC-06**: 컨트롤·인스펙터를 접은 상태에서 스테이지가 창 너비 ≥ 90%를 차지한다(FR-07).
- **AC-07**: 기존 상호작용(회전·확대·노드 선택·'이 층 편집'·카메라 프리셋) E2E `e2e/tests/ui/layer-3d-planes.spec.ts` 갱신본이 통과한다(FR-08).
- **AC-08**: `pnpm --filter @csspicker/extension build` 통과 — verify-manifest가 권한 정확히 4개 확인(NFR-01). `rg -n "storage\.set|storage\.local\.set" packages/extension/lib packages/extension/entrypoints packages/extension/components -g '!*.test.*'` 결과가 기준선 3건(`entrypoints/background.ts:116` 어댑터, `lib/layer-3d/window-bounds.ts:109`, `lib/daemon-client/pairing-store.ts:39`)에서 증가 0건(NFR-02).
- **AC-09**: `packages/shared` diff 0건(§6.1), `FULL_PAGE_MAX_NODES = 250`·`MAX_PLANES: 250` 불변(FR-09).
- **AC-10**: `pnpm --filter @csspicker/extension test`·`pnpm --filter @csspicker/extension typecheck` exit 0, 브라우저 검증 콘솔 에러 0건.

## 9. 가정과 리스크
### 가정
- A-01: captureVisibleTab은 `<all_urls>` 부재로 activeTab 부여에 의존한다(Chrome 동작, 저장소 내 근거 없음 — FR-01 실측으로 확정).
- A-02: 선행 INT-20261209-165952(커밋 `9fa42d6`)·INT-20261206-005147 main 반영 상태. INT-20261206-005147 result.md:30 Playwright S5 재캡처 통과 기록은 네비게이션 소멸 시나리오이며 별도 창 포커스 시 캡처 동작은 미분석.
- A-03: 환경·재현 — Playwright 검증(INT-20261206-005147 tester): 프로젝트 E2E stack fixture(vite-react19-shadcn-tw4), 사이드패널은 일반 탭(sidepanel.html)으로 열림. 스크린샷 `/private/tmp/claude-501/s/846439057988/scratchpad/pw/s1-popup.png`에서 별도 창 3D가 어두운 격자 위 외곽선 박스·기울어진 라벨만 표시, 3D 영역이 창 높이의 약 1/3, 하단 절반 공백(스크래치 경로 — 소실 가능, Step 1에서 재생성).
- A-04: maxNodes = 250 유지 확정 — 근거: 텍스처 판 수 증가에 따른 성능 상한, `FULL_PAGE_MAX_NODES`·`MAX_PLANES` 동일값(intent `## 제약` 가정 해소).

### 결정
- D-01: Overlay 모드 제거(별도 창 하나만 3D 표시 위치) — 폐기 대안: Overlay 유지.
- D-02: 3D 형태 = 실제 화면 층 쌓기(Firefox/Edge 3D View 유사) — 폐기 대안: z-index·쌓임 맥락 구조 뷰 / 둘 다 전환.
- D-03: SidePanel 3D 제거·별도 창 전용화 — 폐기 대안: 현 구조(SidePanel/Overlay/window 3모드) 유지.
- D-04: 분해 — 그룹 2/3: ③캡처 안정성 선행 검증·대책·④실제 화면 텍스처 층 쌓기 재설계 묶음 — 폐기 대안: ③·④ 분리.
- D-S1(spec): maxNodes = 250 유지(A-04). D-S2(spec): shared 스키마 무변경(§6.1). D-S3(spec): 텍스처 소스 우선순위 초안 §6.2(§10 Q1 확정 대기).

### 리스크
- R-01: FR-01 결과 activeTab 만료가 근본 원인이면 권한 추가 없이 완전 해결 불가 → 복제 평면 1차화 + 재부여 안내로 완화(NFR-01 불변).
- R-02: 복제 평면 판별 분리는 현재 단일 스테이지 iframe(`Scene3DStage.tsx:185-202`) 구조 → 노드별 판 분리 시 iframe 수·성능 증가. 완화: 단일 iframe 내 plane별 translateZ 배치(stage-srcdoc) 우선 검토, maxNodes 250 유지.
- R-03: 레이아웃 변경으로 E2E 셀렉터(`[data-scene-root]`·`iframe[data-clone-stage]`) 회귀 → 셀렉터 보존.
- R-04: 크롭 텍스처 메모리 누수 → Object URL revoke·스냅샷 교체 시 해제 단위 테스트.

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2(Step 개요) | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-01~09·§8 AC-01~10 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3(±0행 재확인, 드리프트 4건 정정) | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-01~05·§7 | §5 | 기록 |
| ⑥ 결정 `D-n` | `- D-01`~`D-04` | §9 결정 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope·전제 | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | D-n 폐기 대안 | §6·§7 기각 접근 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-07·§9 A-03 | §2 Step 1·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·`## 제약` 가정 | §9 A-04(maxNodes 확정)·§10 Q1 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 기록 |

- 재실존: §3 인용 `경로:라인`은 main HEAD `4d6984b`에서 ±0행 재확인. 드리프트 정정 4건 — `message-router.ts:169-197`→`:164-197`, `background-router.ts:228-249`→`:226-245`, DetachedLayer3DApp 초기 캡처 `:244-246`→`:247-251`(`:249`), Scene3DStage 스크린샷 "img `:114`"→backdrop `:213-229`; 보조 정정 walkSubtree `:248`, filterVisibleLayerNodes `:76`, 노드 button `:242-335` — 통과.
- 원문 보존: 권한 4개 `["sidePanel","activeTab","debugger","storage"]`, storage 4필드(left/top/width/height), maxNodes = 250, 기본 창 1120×760, `minHeight: '340px'`, 커밋 `9fa42d6`, fixture `vite-react19-shadcn-tw4`, 스크린샷 경로, 명령(`pnpm --filter @csspicker/extension test`·`typecheck`·`build`·`pnpm test:e2e`) 원문 유지 — 통과.
- 모의 독해: 새 세션은 spec §3·§4·§6과 plan §2만으로 첫 행동(Step 1 캡처 재현 E2E)·대상 파일·라인·검증 명령을 특정할 수 있으며, 남은 사용자 결정은 §10 Q1 1건(텍스처 소스 우선순위 확정, Step 4 착수 전) — 통과.

## 10. 미해결 질문 (Open questions)
- [x] Q1: 텍스처 소스 우선순위를 §6.2 초안(1순위 복제 번들 평면 → 2순위 스크린샷 노드 rect 크롭 → 3순위 외곽선+원인 안내)으로 확정할까요? (대안: 스크린샷 크롭 1순위 — 화면 일치도는 높으나 activeTab 의존·뷰포트 밖 노드 불가 / 영향: plan Step 4~5 구현 범위) → 답변: §6.2 초안 확정 — 1순위 복제 번들 평면 → 2순위 스크린샷 노드 rect 크롭 → 3순위 외곽선+원인 안내 (2026-12-09)
- [x] Q2: transparent-wrapper 등 복제 단계 skip 평면의 외곽선을 FR-06 배지 대상에 포함할지 → 답변: 면제(배지 제외) — 정합성 재판정 반례 C-1에 대한 사용자 결정 (2026-12-10) — 적용 사유: `transparent-wrapper`·`collapsed`(그릴 내용 없음), 근거: 외곽선이 정확한 표현·FR-03 원인 코드(캡처 5 + 복제 fallback 4) 비해당·배지 남발 방지, 실측(E2E capture-diagnosis): cloneStatus usable, planesWithRoot 19/24, transparent-wrapper 5, outline 5, 배지 없음. 적용 범위: 면제는 `transparent-wrapper`·`collapsed` 한정 — `offscreen`은 E-01 경로로 처리(기본 `showOffscreenNodes: false`로 표시 제외 — `packages/extension/lib/layer-3d/view-state.ts:17`·`packages/extension/lib/layer-3d/scene-math.ts:123-128`, 토글 시 노드 단위 "뷰포트 밖" 배지 — `packages/extension/components/layer-3d/Scene3DStage.tsx:425-441`) — FR-03 스테이지 배지 대상 아님, plane 단위 `budget-exceeded`로 외곽선 표시되는 노드가 있으면 FR-03 `budget-exceeded`(복제 예산 초과) 스테이지 배지 대상(§10 Q3).
- [x] Q3: `offscreen`·`budget-exceeded` skip plane의 FR-06 배지 처리 → 답변: `offscreen`은 E-01 경로로 처리(기본 `showOffscreenNodes: false`로 표시 제외 — `packages/extension/lib/layer-3d/view-state.ts:17`·`packages/extension/lib/layer-3d/scene-math.ts:123-128`, 토글 시 노드 단위 "뷰포트 밖" 배지 — `packages/extension/components/layer-3d/Scene3DStage.tsx:425-441`) — FR-03 스테이지 배지 대상 아님; plane 단위 `budget-exceeded`로 외곽선 표시되는 노드가 있으면 FR-03 `budget-exceeded`(복제 예산 초과) 스테이지 배지 대상(§6.3, 표시 코드 재사용). E-03 나머지 plane은 복제 번들 usable 시 스크린샷 미촬영(`packages/extension/lib/messages/install-content.ts:446-451`)이므로 3순위(외곽선) 강등 — 사유: 정합성 재판정 C-2·문구 충돌 해소 (2026-12-10)
