# Spec: 3D 레이어 뷰 별도 창 전용화 (SidePanel 3D·Overlay 모드 제거)
- Intent: [INT-20261209-165952](intent.md) | Status: planned | 작성일: 2026-12-09
- Intent updated_at: 2026-12-09T16:59:52+09:00

## 1. 개요
- 원 요구: 사용자 "SidePanel은 너무 좁아서 필요없지않나 싶어" / "나도 바뀌는구조가 좋은거같아" — 3D 레이어 뷰를 별도 창 전용으로 바꾼다(출처: 대화 요청 2026-12-09, intent `## 배경 · 결정 · 참조`).
- 문제: SidePanel 폭이 좁아 SidePanel 안 3D 뷰 실사용이 어렵고, SidePanel/Overlay/window 3모드 배타 로직(containerMode 전환·플레이스홀더·스냅샷 구독 skip·재QUERY)이 유지보수 부담이다.
- 목표: SidePanel 3D 섹션은 [3D 뷰 열기] 버튼(창 열림 시 '창으로 이동')만 남기고, 3D는 별도 창(`/layer-3d-window.html`)에서만 렌더한다. Overlay 3D 모드는 진입점·동기화·content 렌더까지 전부 제거한다.
- 인계 지시(intent): 권장 순서 그룹 1(본 intent) → 그룹 2(INT-20261209-165953) → 그룹 3(INT-20261209-165954). 구현은 `plan.md` §2 Step 순서로 착수하며 착수 시 `경로:라인`을 재확인한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
1. SidePanel 3D 렌더 제거: Scene3DStage·CameraControls·LayerInspectorPanel·dirty 배너·"별도 창에서 표시 중" 플레이스홀더 제거 → [3D 뷰 열기]/'창으로 이동' 버튼만 남김.
2. Overlay 3D 모드 전체 제거: SidePanel `handleOpenOverlay`·B5 재동기화 effect, CameraControls Overlay props/버튼, controller `toggleOverlay`/`overlayOpen`, `overlay-sync.ts`, content `TOGGLE_OVERLAY_MODE` 처리·`overlay-stage.ts`, 메시지 타입/파서/라우터 목록, `e2e/support/ui.ts:23` 중계 목록, `hasSidePanel` 폴백.
3. containerMode 정리: `ViewerContainerModeSchema`에서 `'overlay'` 제거(공개 계약 변경 — 계약 문서 §6.1.7 선갱신 후 `packages/shared` 반영), `shouldConsumeSnapshot` 정리, controller `reset`의 'window' 보존 분기 정리, SidePanel 3D 스냅샷 구독 제거, SidePanel focus/visibility 재QUERY 제거.
4. 위 변경에 따른 단위 테스트·e2e 갱신.

### Out-of-scope
- 3D 렌더 형태 재설계·캡처 안정화 → INT-20261209-165953 소관.
- 다중 모니터 위치 복원 → INT-20261209-165954 소관.
- Pick·2D 하이라이트용 Overlay host(`packages/extension/lib/overlay/host.ts`·`highlight.ts`), `prepareCaptureHide`, 권한·창 bounds 저장·발신자 바인딩 검증은 변경하지 않는다(§5 불변).

### 전제 갱신
- intent의 전제 "선행 INT-20261206-005147 브랜치는 main 미머지"는 **해소됨**: 선행 커밋 `d19919d`는 main에 머지되어 있다(zAgent-researcher `git log main` 확인, 2026-12-09). 본 spec의 `경로:라인`은 main 기준이다.

## 3. 영향 시스템 · 모듈 · 데이터
(저장소 루트 기준, main 브랜치 2026-12-09 ±0행 확인 라인)

### 3.1 shared 계약
- `packages/shared/src/schemas/layer-3d.ts:13` `ViewerContainerModeSchema = z.enum(['sidepanel','overlay','window'])`; `:51` `Layer3DViewStateSchema.containerMode`; `:64` `type ViewerContainerMode`
- 재수출 `packages/shared/src/index.ts:140`(스키마), `:148`(타입). daemon·mcp-server 참조 0건.
- 테스트 `packages/shared/src/schemas/layer-3d.test.ts` `:6` import, `:62` `containerMode:'sidepanel'`, `:76-81` 'window' 통과·'popup' 거부.
- 계약 문서 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7 제목 `:278`, 코드블록 `:279-330`, `:283` ViewerContainerModeSchema 3값, `:321` containerMode 필드, `:331` containerMode 구조는 [초안]·렌더/수집 동작은 ② 소유, `:27` ② 소유 범위("2D 하이라이트·Shadow DOM Overlay", "3D 레이어 뷰").

### 3.2 extension — SidePanel (`packages/extension/entrypoints/sidepanel/App.tsx`)
- import: `:29-30` Overlay 파서, `:50` hasSidePanel, `:51` shouldConsumeSnapshot, `:54` overlaySyncSignatureOf, `:55-57` Scene3DStage/CameraControls/LayerInspectorPanel
- `:178-185` draftSignatureOf(B5 Overlay 동기화용); `:297-302` sidePanelAvailable; `:366` overlaySyncedSignatureRef; `:367-369` windowTabs state/ref
- `:429-450` markWindowTab(탭별 창 열림 기록 + setContainerMode('window'|'sidepanel'))
- `:485-500` 탭 전환 시 reset() 후 `:495-497` containerMode 재설정
- `:502-541` 창 상태 useEffect: `:512-515` QUERY_DETACHED_3D_WINDOW, `:529-533` recheck, `:534-535` focus/visibilitychange 등록, `:538-539` 해제
- `:895-900` Pick 결과 시 window 모드 아닐 때만 requestCapture
- `:931-938` consumes3D = shouldConsumeSnapshot('sidepanel', …); `:940-956` SNAPSHOT_3D_RESULT·SNAPSHOT_DIRTY 소비
- `:958-964` LAYER3D_OVERLAY_CLOSED; `:966-973` LAYER3D_OVERLAY_SELECTED
- `:975-986` DETACHED_3D_WINDOW_STATUS; `:988-` LAYER3D_WINDOW_SELECTED(별도 창 노드 선택·'이 층 편집' 연동 — 유지)
- `:1135-1138` overlayDraftSignature
- handleOpenOverlay `:1270-1320`(TOGGLE_OVERLAY_MODE `:1295`, toggleOverlay `:1314`, 폴백 안내 `:1315-1318`)
- handleOpenWindow `:1323-1359`(이미 열림→focus `:1329-1331`, Overlay 먼저 닫음 `:1333-1335`, OPEN `:1341`, initialViewState containerMode 'window' `:1345`, 성공 시 markWindowTab `:1352`)
- handleFocusWindow `:1361-1382`(FOCUS `:1369`, 실패 시 markWindowTab false + 안내 `:1376-1377`); handleCloseWindow `:1384-1396`(CLOSE `:1392`)
- B5 Overlay 재동기화 effect `:1398-1435`(TOGGLE_OVERLAY_MODE `:1421`)
- windowMode3D `:1503`, windowOpen3D `:1505`
- 렌더: 3D 섹션 `<section aria-label="3D 레이어 뷰" data-layer3d-section>` `:1627-1750`; 플레이스홀더 `:1644-1669`("별도 창에서 표시 중" `:1650`, data-focus-window `:1652-1659`, data-close-window `:1660-1667`); Scene3DStage `:1677-1692`; dirty 배너 `:1695-1706`; CameraControls `:1709-1738`(onOpenOverlay/overlayOpen/overlayFallback `:1733-1735`, onOpenWindow/windowOpen `:1736-1737`); LayerInspectorPanel `:1741-1749`

### 3.3 extension — 3D 컴포넌트·상태
- `packages/extension/components/layer-3d/CameraControls.tsx`: props onOpenOverlay? `:38-39`, overlayOpen `:40`, overlayFallback `:41`, onOpenWindow? `:42-43`, windowOpen `:44`; 구조분해 `:73-77`; Overlay 버튼 `:312-322`(data-open-overlay), 별도 창 버튼 `:323-333`(data-open-window), 폴백 안내 `:336-340`. 사용처: `App.tsx:1709`, `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx:436-485`(Overlay·Window props 미전달).
- `packages/extension/lib/layer-3d/controller.ts`: overlayOpen 정의 `:39`, 초기값 `:97`; 인터페이스 toggleOverlay `:71`, setContainerMode `:72-73`; toggleOverlay `:251-253`; setContainerMode `:255-260`; reset `:274-295`(overlayOpen false `:284`, 'window' 유지 `:282-288`)
- `packages/extension/lib/layer-3d/overlay-sync.ts`: viewStateSignatureOf `:6-17`, overlaySyncSignatureOf `:19-22`; 사용처 `App.tsx:54,1135,1312` 뿐
- `packages/extension/lib/layer-3d/active-view.ts`: `Layer3DViewHost = 'sidepanel'|'window'` `:6`; shouldConsumeSnapshot `:13-23`, 로직 `:22` `view === 'window' || mode !== 'window'`; 사용처 `App.tsx:933`, `DetachedLayer3DApp.tsx:9,194`
- `packages/extension/lib/layer-3d/view-state.ts:10` 기본값 `containerMode:'sidepanel'`
- `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx`: `:159` setContainerMode('window'), `:186-191` STATUS 수신, `:203-217` Pick 후 창 직접 재캡처, `:229-246` QUERY 후 `updateView({...initialViewState, containerMode:'window'})`; LAYER3D_WINDOW_SELECTED 발신 `:316`·`:345`, LayerInspectorPanel `:489`

### 3.4 extension — 메시지·content
- `packages/extension/lib/messages/types.ts`: TOGGLE_OVERLAY_MODE `:40`, LAYER3D_OVERLAY_CLOSED `:41`, LAYER3D_OVERLAY_SELECTED `:42`; ToggleOverlayModePayload `:258-265`, Layer3DOverlayClosedPayload `:268`, Layer3DOverlaySelectedPayload `:273`; OpenDetached3DWindowPayload `:306-310`(initialViewState?: Layer3DViewState)
- `packages/extension/lib/messages/schemas.ts`: parseLayer3DOverlayClosed `:575`, parseLayer3DOverlaySelected `:591`, parseToggleOverlayMode `:607`(parseOverlayPickMode `:78`은 Pick용 — 유지)
- `packages/extension/lib/messages/background-router.ts`: 포워드 `:85` TOGGLE_OVERLAY_MODE; 중계 `:97-98` OVERLAY_CLOSED/SELECTED; tabId 보강 `:108-109`
- `packages/extension/lib/messages/install-content.ts`: import createOverlayHost `:30`(유지), createOverlayStage `:32`, parseToggleOverlayMode `:64`; overlayStage/overlaySnapshot/overlayCloneBundle/overlayViewState/overlayEditDraft `:156-160`; SNAPSHOT_3D_RESULT 시 stage 갱신 `:481-488`; reportOverlayClosed/Selected `:733-746`; handleOverlayFocusNode/ViewChange/ResetView `:748-775`; TOGGLE_OVERLAY_MODE 처리 `:777-840`(register `:779`); destroy 정리 `:992-993`; prepareCaptureHide `:233-260`(유지)
- `packages/extension/lib/overlay/overlay-stage.ts`(createOverlayStage `:92`, 테스트 overlay-stage.test.ts) — 제거 대상
- `packages/extension/lib/chrome/sidepanel-api.ts:1-8` hasSidePanel — Overlay 폴백 판정용, 사용처 App.tsx뿐
- `e2e/support/ui.ts:23` 중계 목록 `'TOGGLE_OVERLAY_MODE'`

### 3.5 별도 창 흐름(유지·참조)
- `packages/extension/lib/background/detached-window.ts:139-166`(주석 `:137-140`, isAllowedControlSender `:141-166`, SidePanel 경로 허용 `:158`, 별도 창 바인딩 tabId 일치 `:164-165`); handleDetachedWindowMessage `:281-376`(OPEN `:301-322`, QUERY `:334-347`, FOCUS `:348-361`, CLOSE `:362-373`); broadcastStatus `:121-135`
- `packages/extension/lib/messages/background-router.ts:236-249`(intent 표기 `:228-249` 정정: isFromExtensionPage `:231-234`, isTabAllowedForSender `:236` 주석 시작·`:240` 정의, 바인딩 비교 `:248`)
- `packages/extension/lib/layer-3d/window-bounds.ts:109` storage.set 단일 쓰기(saveWindowBounds `:101-110`; 호출 `detached-window.ts:483`, 로드 `:201`)
- 창 페이지 경로 `/layer-3d-window.html`: `packages/extension/lib/background/detached-window-registry.ts:7`

### 3.6 권한
- `packages/extension/scripts/verify-manifest.mjs` REQUIRED_PERMISSIONS `:7` = sidePanel, activeTab, debugger, storage; 포함 검사 `:76-80`, 그 외 금지 `:81-86`; `packages/extension/wxt.config.ts:13` permissions, `:14` host_permissions

### 3.7 데이터
- 저장 데이터 변경 없음(storage는 창 bounds 4필드만). 메모리 상 `Layer3DViewState.containerMode` 값 집합만 축소.

## 4. 기능 요구사항 (FR-n)
- **FR-01 (SidePanel 3D 렌더 제거)**: SidePanel 3D 섹션(`App.tsx:1627-1750`)에서 Scene3DStage·dirty 배너·CameraControls·LayerInspectorPanel·플레이스홀더("별도 창에서 표시 중", [SidePanel로 복귀])를 제거한다. 섹션에는 창 미열림 시 [3D 뷰 열기], 열림 시 [창으로 이동] 버튼 하나만 렌더한다.
- **FR-02 (버튼 동작)**: [3D 뷰 열기]는 `OPEN_DETACHED_3D_WINDOW`(현행 handleOpenWindow `:1323-1359`에서 Overlay 닫기 `:1333-1335` 제거)를 보낸다. [창으로 이동]은 `FOCUS_DETACHED_3D_WINDOW`를 보내고, 실패 시 열림 기록을 false로 되돌린 뒤 OPEN으로 폴백한다(현행 `:1376-1377` 안내만 → 열기 폴백).
- **FR-03 (창 열림 추적 최소화)**: SidePanel의 창 열림 상태는 ① SW `DETACHED_3D_WINDOW_STATUS` 브로드캐스트(`App.tsx:975-986`) ② 마운트·탭 전환 시 `QUERY_DETACHED_3D_WINDOW`(`:512-515`) 두 경로만 유지한다. focus/visibilitychange 재QUERY(`:529-535`, 해제 `:538-539`)는 제거한다.
- **FR-04 (SidePanel 스냅샷 3D 구독 제거)**: SidePanel은 `SNAPSHOT_3D_RESULT`·`SNAPSHOT_DIRTY`를 3D 렌더용으로 소비하지 않는다(`:931-956` consumes3D 경로 제거). Pick 결과 시 SidePanel 측 3D requestCapture(`:895-900`)는 수행하지 않고 별도 창이 재캡처한다(`DetachedLayer3DApp.tsx:203-217` 유지).
- **FR-05 (별도 창 선택 연동 유지)**: `LAYER3D_WINDOW_SELECTED`(`App.tsx:988-`, 발신 `DetachedLayer3DApp.tsx:316`·`:345`) 소비와 별도 창 LayerInspectorPanel(`DetachedLayer3DApp.tsx:489`)의 노드 선택·'이 층 편집' 연동은 유지한다(SidePanel 3D 제거 후 유일한 3D→편집 경로).
- **FR-06 (Overlay 3D 진입점 제거)**: SidePanel handleOpenOverlay(`:1270-1320`), B5 재동기화 effect(`:1398-1435`), draftSignatureOf(`:178-185`), overlaySyncedSignatureRef(`:366`), overlayDraftSignature(`:1135-1138`), sidePanelAvailable(`:297-302`)·hasSidePanel import(`:50`), LAYER3D_OVERLAY_CLOSED/SELECTED 소비(`:958-973`), Overlay 파서 import(`:29-30`)를 제거한다. `packages/extension/lib/chrome/sidepanel-api.ts`는 사용처가 0이 되면 파일째 제거한다.
- **FR-07 (CameraControls Overlay 제거)**: `CameraControls.tsx`에서 onOpenOverlay/overlayOpen/overlayFallback props(`:38-41`)·Overlay 버튼(`:312-322`)·폴백 안내(`:336-340`)를 제거한다. onOpenWindow/windowOpen(`:42-44`)·별도 창 버튼(`:323-333`)은 유일 사용처(SidePanel)가 사라지므로 함께 제거한다(별도 창은 이미 미전달).
- **FR-08 (controller 정리)**: `controller.ts`에서 overlayOpen(`:39`, `:97`, `:284`)·toggleOverlay(`:71`, `:251-253`)를 제거하고, setContainerMode는 축소된 `ViewerContainerMode`만 받는다. reset(`:274-295`)의 'window' 보존 분기(`:282-288`)는 §10 Q1 결정에 따라 단순화한다(오버레이 언급 주석 제거).
- **FR-09 (overlay-sync 제거)**: `packages/extension/lib/layer-3d/overlay-sync.ts`와 `overlay-sync.test.ts`를 삭제한다.
- **FR-10 (content Overlay 3D 제거)**: `install-content.ts`에서 createOverlayStage import(`:32`)·parseToggleOverlayMode(`:64`)·overlay 3D 상태 변수(`:156-160`)·SNAPSHOT_3D_RESULT stage 갱신(`:481-488`)·reportOverlayClosed/Selected(`:733-746`)·handleOverlay*(`:748-775`)·TOGGLE_OVERLAY_MODE 처리(`:777-840`)·destroy 정리(`:992-993`)를 제거한다. `packages/extension/lib/overlay/overlay-stage.ts`·`overlay-stage.test.ts`를 삭제한다. createOverlayHost(`:30`)·prepareCaptureHide(`:233-260`)·overlayHost는 유지한다.
- **FR-11 (메시지 계약 제거)**: `types.ts` TOGGLE_OVERLAY_MODE·LAYER3D_OVERLAY_CLOSED·LAYER3D_OVERLAY_SELECTED(`:40-42`)와 페이로드 타입(`:258-265`, `:268`, `:273`), `schemas.ts` 파서(`:575`, `:591`, `:607`), `background-router.ts` 포워드(`:85`)·중계(`:97-98`)·tabId 보강 목록의 해당 항목(`:108-109`)을 제거한다. `e2e/support/ui.ts:23`의 `'TOGGLE_OVERLAY_MODE'`를 제거한다.
- **FR-12 (공개 계약 축소)**: 계약 문서 §6.1.7(`:283`)을 먼저 갱신한 뒤 `packages/shared/src/schemas/layer-3d.ts:13`에서 `'overlay'`를 제거한다(남는 값 집합은 §10 Q1). 재수출(`index.ts:140,148`) 이름은 유지한다.
- **FR-13 (active-view 정리)**: `shouldConsumeSnapshot`(`active-view.ts:13-23`)은 SidePanel 호출처가 사라지므로 별도 창 전용으로 단순화하거나 제거하고(`DetachedLayer3DApp.tsx:9,194` 호출 정합), Overlay 언급 주석(`:4`, `:10`)을 제거한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (권한 불변)**: manifest 권한은 정확히 `["sidePanel","activeTab","debugger","storage"]` 4개를 유지한다(tabs·windows 추가 금지, `packages/extension/scripts/verify-manifest.mjs` `:7`, `:76-86` 검사 통과).
- **NFR-02 (저장 데이터 불변)**: 스냅샷·스크린샷·복제 DOM은 메모리 전용, storage 쓰기는 창 bounds 4필드(left/top/width/height) `packages/extension/lib/layer-3d/window-bounds.ts:109` 단일 지점만 유지한다.
- **NFR-03 (보안 불변)**: sender.id·tabId 바인딩 검증(`packages/extension/lib/background/detached-window.ts:139-166`, `packages/extension/lib/messages/background-router.ts:236-249`)을 변경하지 않는다.
- **NFR-04 (컨벤션)**: 루트 `AGENTS.md` §4 준수 — `as const` 유니언(enum·namespace 금지), `import type`, Node 대상 패키지 상대 import `.js`, named export, extension은 Node 내장 모듈 import 금지, 계약 타입은 `@csspicker/shared`에서 import.
- **NFR-05 (계약 변경 순서)**: shared 스키마 변경 전 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7 선갱신(루트 `AGENTS.md` §4-2).
- **NFR-06 (인코딩)**: 변경·신규 텍스트 파일 UTF-8 No BOM·순수 LF·파일 끝 개행·2-space.
- **NFR-07 (검증 환경)**: e2e는 프로젝트 E2E stack fixture(vite-react19-shadcn-tw4) 기준이며 사이드패널은 일반 탭(sidepanel.html)으로 열린다(intent 환경·재현).

## 6. 인터페이스 · 데이터 스키마
### 6.1 [확정] 제거되는 extension 메시지
- `TOGGLE_OVERLAY_MODE`, `LAYER3D_OVERLAY_CLOSED`, `LAYER3D_OVERLAY_SELECTED` 및 페이로드 `ToggleOverlayModePayload`·`Layer3DOverlayClosedPayload`·`Layer3DOverlaySelectedPayload`, 파서 3종. (extension 내부 계약 — shared 아님)

### 6.2 [확정] 유지되는 extension 메시지
- `OPEN/FOCUS/CLOSE/QUERY_DETACHED_3D_WINDOW`(`types.ts:47-50`), `DETACHED_3D_WINDOW_STATUS`(`:52`), `LAYER3D_WINDOW_SELECTED`(`:54`), `OpenDetached3DWindowPayload`(`:306-310`).
- `CLOSE_DETACHED_3D_WINDOW`: SidePanel [SidePanel로 복귀] 버튼 제거로 SidePanel 호출처는 사라지나, 메시지·SW 처리(`detached-window.ts:362-373`)는 유지한다(창 자체 닫기·탭 종료 경로 보존, 제거 범위 최소화).

### 6.3 [초안 — §10 Q1 결정 대기] ViewerContainerModeSchema
- 현행: `z.enum(['sidepanel', 'overlay', 'window'])` (`packages/shared/src/schemas/layer-3d.ts:13`, 계약 문서 `:283`)
- 권장안(Q1-A): `z.enum(['sidepanel', 'window'])` — `'sidepanel'`은 "창 미표시(기본)" 의미로 유지, `view-state.ts:10` 기본값·`Layer3DViewHost`(`active-view.ts:6`)와 정합, 변경량 최소.
- 대안(Q1-B): `z.enum(['window'])` 단일 값 또는 필드 제거 — 기본값·하위 호환 테스트(`layer-3d.test.ts:62`) 동반 변경, 계약 문서 `:321`·`:331` 필드 서술 갱신 필요.
- 계약 문서 갱신 범위: §6.1.7 `:283` 값 목록, 필요 시 `:331` [초안] 서술에 "Overlay 3D 모드 폐지(INT-20261209-165952)" 1줄.

## 7. 예외 · 엣지 케이스
- **E-01 (창 이미 닫힘)**: [창으로 이동] 클릭 시 FOCUS 실패 → 열림 기록 false 후 OPEN 폴백(FR-02). 중복 OPEN은 SW pendingOpens 중복 제거(`detached-window.ts:301-322`)로 흡수.
- **E-02 (탭 전환)**: 탭 전환 시 reset() 후 해당 탭 QUERY 결과로 버튼 라벨을 결정(`App.tsx:485-500`, `:502-526`). 재QUERY 제거로 인해 STATUS 브로드캐스트 누락 시 라벨이 스테일일 수 있으나 E-01 폴백으로 복구된다.
- **E-03 (SidePanel 미가용 브라우저)**: hasSidePanel 기반 Overlay 폴백이 사라진다. SidePanel 자체가 진입점이므로 SidePanel 미가용 환경은 3D 진입 불가(Overlay 대안 폐기 — D-01).
- **E-04 (Pick·2D 하이라이트 회귀)**: Overlay host(`#__csspicker_overlay_host__`)는 e2e·Pick이 의존하므로 제거 금지. `install-content.test.ts` `:122`/`:523`/`:607`(Overlay host Pick·정리·캡처 숨김)은 그대로 통과해야 한다.
- **E-05 (계약 하위 호환)**: 저장된 viewState는 없으므로(NFR-02) `'overlay'` 값 역직렬화 경로는 없음. `OpenDetached3DWindowPayload.initialViewState`는 SidePanel이 항상 `containerMode:'window'`로 보낸다(`App.tsx:1345`).
- **E-06 (SidePanel 3D 테스트 의존)**: `App.test.tsx` 3D 층 편집 `:632`(SidePanel '이 층 편집' `:678`)는 SidePanel에서 더 이상 성립하지 않으므로 삭제하거나 별도 창 경로(LAYER3D_WINDOW_SELECTED 소비) 검증으로 대체한다.

## 8. 수용 기준 (AC-n)
- **AC-01 (FR-01·FR-02)**: SidePanel 3D 섹션에 `[data-scene-root]`·`[data-layer-inspector]`·data-open-overlay·"별도 창에서 표시 중" 텍스트가 존재하지 않고, 창 미열림 시 [3D 뷰 열기], 열림 시 [창으로 이동] 버튼 1개만 렌더된다(App.test.tsx 단위 테스트).
- **AC-02 (FR-02·E-01)**: [창으로 이동] FOCUS 실패 시 OPEN_DETACHED_3D_WINDOW가 1회 전송된다(App.test.tsx).
- **AC-03 (FR-03)**: SidePanel에서 window `focus`·document `visibilitychange` 이벤트 발생 시 QUERY_DETACHED_3D_WINDOW가 추가 전송되지 않는다. 마운트·탭 전환 시 QUERY는 전송된다.
- **AC-04 (FR-06·FR-10·FR-11)**: `rg -n "TOGGLE_OVERLAY_MODE|LAYER3D_OVERLAY_|toggleOverlay|overlayOpen|overlaySyncSignatureOf|createOverlayStage|hasSidePanel" packages e2e` 결과 0건(문서 제외).
- **AC-05 (FR-09·FR-10)**: `packages/extension/lib/layer-3d/overlay-sync.ts`, `packages/extension/lib/overlay/overlay-stage.ts` 및 각 테스트 파일이 존재하지 않고, `packages/extension/lib/overlay/host.ts`·`highlight.ts`는 존재한다.
- **AC-06 (FR-12)**: 계약 문서 §6.1.7의 ViewerContainerModeSchema 값 목록과 `packages/shared/src/schemas/layer-3d.ts:13`이 일치하며 `'overlay'`가 없다. `layer-3d.test.ts`에 `'overlay'` 거부 검사가 있다.
- **AC-07 (NFR-01)**: `pnpm --filter @csspicker/extension build`(wxt build && verify-manifest) exit 0 — 권한 정확히 4개.
- **AC-08 (NFR-02·NFR-03)**: `window-bounds.test.ts`·`detached-window.test.ts`·`background-router.test.ts` `:508-594`(창 발신자) 통과, `detached-window.ts:139-166`·`background-router.ts:236-249` diff 0건.
- **AC-09 (전체)**: `pnpm test`·`pnpm typecheck` exit 0.
- **AC-10 (FR-05·e2e)**: 갱신된 e2e(§10 Q2 결정)가 통과하고, 브라우저 검증에서 SidePanel 버튼 → 별도 창 3D 렌더·노드 선택이 동작하며 콘솔 에러 0건.

## 9. 가정과 리스크
### 결정 (intent D-n 승계)
- D-01: Overlay 모드 제거(별도 창 하나만 3D 표시 위치) — 근거: 사용자 확정(2026-12-09) / 폐기 대안: Overlay 유지
- D-02: 3D 형태 = 실제 화면 층 쌓기 — 본 intent 범위 밖(INT-20261209-165953에서 구현), 본 spec은 렌더 형태를 변경하지 않음
- D-03: SidePanel 3D 제거·별도 창 전용화 — 근거: 사용자 확정(2026-12-09), SidePanel이 좁음 / 폐기 대안: 3모드 유지
- D-04: ①SidePanel 3D 렌더링 제거·②Overlay 모드 제거를 한 intent로 묶음 — 근거: containerMode 배타 로직 동일 변경 단위 / 폐기 대안: 분리
- S-01(spec 설계 결정): 창 열림 추적은 STATUS 브로드캐스트 + 마운트/탭 전환 QUERY만 유지, focus/visibility 재QUERY 제거, FOCUS 실패 시 OPEN 폴백(FR-02·FR-03) — 근거: researcher "버튼만 남겨도 '창으로 이동' 표시에 창 열림 추적 필요" + intent "focus/visibility 재QUERY 정리".
- S-02: CLOSE_DETACHED_3D_WINDOW 메시지는 유지(§6.2).

### 가정
- A-01: 선행 INT-20261206-005147(`d19919d`)는 main 머지 완료 — intent 전제 "main 미머지"는 해소됨(researcher 확인).
- A-02: daemon·mcp-server는 overlay/containerMode를 참조하지 않으므로(researcher 0건) shared 계약 축소의 파급은 extension 한정.
- A-03: 환경·재현(intent): Playwright 검증 시 프로젝트 E2E stack fixture(vite-react19-shadcn-tw4), 사이드패널은 일반 탭(sidepanel.html). 선행 스크린샷 `/private/tmp/claude-501/s/846439057988/scratchpad/pw/s1-popup.png`(별도 창 3D가 어두운 격자 위 외곽선 박스·기울어진 라벨만 표시, 3D 영역이 창 높이 약 1/3) — 이 가독성 문제는 INT-20261209-165953 소관이며 본 intent AC 대상 아님.

### 리스크
- R-01: Overlay host 공용 코드 과삭제 → Pick·2D 하이라이트 회귀(E-04). 완화: host.ts·highlight.ts·prepareCaptureHide 유지 명시, install-content 테스트 `:122`/`:523`/`:607` 유지.
- R-02: e2e `e2e/tests/ui/layer-3d-planes.spec.ts`가 SidePanel 3D(`:26` `[data-scene-root]`, `:39` iframe[data-clone-stage], `:155`/`:165` 카메라 프리셋, `:171-179` 노드 선택·'이 층 편집')를 전제 → 즉시 실패. 완화: §10 Q2 결정 후 갱신.
- R-03: 공개 계약 변경(브레이킹) — shared 소비자 extension 전 모듈 typecheck 필요. 완화: 전체 `pnpm typecheck`.
- R-04: 재QUERY 제거로 창 열림 표시 스테일 가능(E-02). 완화: FOCUS 실패 시 OPEN 폴백.

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2(Step 개요) | 통과 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-01~13·§8 AC-01~10 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3(±0행 재확인, background-router `:236-249` 정정) | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-01~05·§7 E-04 | §5 | 통과 |
| ⑥ 결정 `D-n` | `- D-01`~`D-04` | §9 결정 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope·전제 갱신 | §5 | 통과 |
| ⑧ 용어·표기·기각 접근 | D-n 폐기 대안 | §6·§7 E-03 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-07·§9 A-03 | §2 Step 9·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·`## 제약` | §9 가정·§10 Q1~Q2 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 통과 |

- 재실존: researcher 반환 `경로:라인` 인용, 핵심 라인(`layer-3d.ts:13`, 계약 문서 `:278`/`:283`/`:321`/`:331`, `active-view.ts:22`, `view-state.ts:10`, `controller.ts:251-260`/`:282-288`, `window-bounds.ts:109`, `detached-window.ts:141`/`:158`/`:164-165`, `background-router.ts:236-248`, `App.tsx:512-515`/`:529-535`/`:1295`/`:1345`/`:1627`/`:1650`/`:1709`, `e2e/support/ui.ts:23`, `layer-3d-planes.spec.ts:26`/`:171-179`, `overlay-stage.ts:92`, `install-content.ts:233`, `verify-manifest.mjs:7`) intent-manager 직접 ±0행 재확인 — 통과.
- 원문 보존: 권한 4개 목록·storage 4필드·명령(`pnpm test`·`pnpm typecheck`·`pnpm --filter @csspicker/extension build`)·커밋 `d19919d`·스크린샷 경로 원문 유지 — 통과.
- 모의 독해: 새 세션이 spec §3·§4와 plan §2만으로 제거 대상 파일·라인·순서·검증 명령을 특정할 수 있으며, 남은 결정은 §10 Q1·Q2 2건뿐 — 통과(Q1·Q2 확정 후 착수 가능).

## 10. 미해결 질문 (Open questions)
- [x] Q1. `ViewerContainerModeSchema`에서 `'overlay'` 제거 후 `'sidepanel'` 값을 유지할까요? 선택지: (A) `['sidepanel','window']` 2값 유지 — `'sidepanel'`=창 미표시 기본값 의미, `view-state.ts:10` 기본값·`active-view.ts:6`·`layer-3d.test.ts:62` 무변경, 변경 최소 / (B) `['window']` 단일 값 또는 containerMode 필드 제거 — 의미상 더 정확하나 기본값·테스트·계약 문서 `:321`·`:331` 동반 변경, 브레이킹 범위 확대. **권장: (A)** (영향: FR-08 reset 단순화·FR-12·FR-13 범위 결정) → 답변: (A) `['sidepanel','window']` 2값 유지 (2026-12-09)
- [x] Q2. SidePanel 3D 렌더를 전제한 e2e `e2e/tests/ui/layer-3d-planes.spec.ts`(`:26`, `:39`, `:155`/`:165`, `:171-179`)를 어떻게 처리할까요? 선택지: (A) 별도 창 대상으로 재작성 — SidePanel [3D 뷰 열기] 클릭 → 새 창 페이지(`/layer-3d-window.html`)에서 `[data-scene-root]`·노드 선택·'이 층 편집' 검증 / (B) 삭제·축소 — SidePanel 버튼 존재만 검증하고 3D 렌더 e2e는 INT-20261209-165953(렌더 재설계)에서 재작성. **권장: (A)** (영향: plan Step 9 작업량·AC-10 범위; 렌더 재설계 시 선택자 재수정 가능성) → 답변: (A) 별도 창 대상으로 재작성 (2026-12-09)
