# Spec: 3D 레이어 뷰 시각·정보 패널 재설계 — 라이트 배경·층 대비·컴포넌트 트리/props
- Intent: [INT-20261210-003123](intent.md) | Status: active | 작성일: 2026-12-10
- Intent updated_at: 2026-12-10T14:42:11+09:00

## 1. 개요
- 별도 3D 창(`entrypoints/layer-3d-window/`)의 스테이지 배경을 순검정(`#0f172a`)에서 라이트 계열로 바꾸고, 층 판에 그림자·경계를 부여해 선택/비선택 층의 형태가 모두 읽히도록 시각 파라미터를 재조정한다.
- 스테이지 위에 떠 있던 컨트롤 오버레이를 하단 컨트롤 바로 재배치하고, 좌측에 React 컴포넌트 트리 패널, 우측에 props/computed style 패널을 두는 3영역 레이아웃으로 확장한다.
- 트리·3D 층·인스펙터를 단일 선택 상태로 양방향 동기화하고, 2D 편집·프리뷰 반영 시 값 변경 전후를 diff로 구분한다.
- 사용자 기능 동기("props에 따라 css가 변할수도 있기 때문", "DOM 렌더링 트리도 육안으로")를 화면 수준에서 충족하는 것이 목표다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 라이트 스테이지 배경 `#f8fafc`(D-01·§10 답변 5) 및 배경 판(격자·스크린샷·클론) 위에서의 대비 확보.
- 층 판 스타일 확정: 흰색 판 + `1px solid #e2e8f0` + `box-shadow 0 8px 24px rgba(15,23,42,0.10)`(그림자+경계 조합, 바닥 그림자 미포함), 선택 층 강조(`0 0 0 2px #22d3ee` 유지) 재조정.
- 기본값 확정 반영: `explodeGap 24 → 40`(`EXPLODE_GAP_RANGE [0, 60]`·`Layer3DViewStateSchema.explodeGap max(60)` 유지), 비선택 층 spotlight 불투명도 `0.2 → 0.55`, `depthRange [0, 40]` 유지.
- 하단 컨트롤 바 재배치: Separation(층 간격)·Layer depth(깊이 범위)·Labels 토글·줌 %·조작 힌트(`Drag to rotate · Scroll to zoom · Double-click to focus`)를 포함한 `CameraControls` 개편.
- 좌측 컴포넌트 트리 패널 신규(계층·컴포넌트명·검색·선택) — 트리 240px 고정 폭.
- 우측 인스펙터의 props/computed style 표시 확장 — 선택 노드 1건 **온디맨드 조회**(후보 B) + `VISUAL_STYLE_PROPS`(`dom-clone-snapshot.ts:155`) ~60개 전체 그룹 접이식 표시.
- 값 변경·2D 편집 반영 시 변경 전후 diff 강조.
- 트리 ↔ 3D 스테이지 ↔ 인스펙터 양방향 선택 동기화.
- 3영역(트리 240px · 스테이지 flex-1 · 인스펙터 288px) + 단계적 접힘: ≥1180px 동시 / 900~1179px 인스펙터 자동 접힘(토글) / <900px 트리·인스펙터 중 1개만 / <720px 둘 다 접힘·헤더 토글로 오버레이 드로어, 헤더 [트리] 토글 추가(기존 `DetachedLayer3DApp.tsx:498-515` [컨트롤]/[인스펙터] 패턴 재사용).
- 최소 창 크기(480×360)에서 3영역이 붕괴하지 않는 축소·숨김 대응.

### Out-of-scope
- **`packages/shared` 계약 변경·`Layer3DNodeSchema` 확장 제외** — props/computed style은 선택 시 별도 조회(후보 B)로 수집하며 스냅샷 스키마·노드 스키마를 변경하지 않는다(§10 답변 1). 계약 문서(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7) 선갱신·실행 규칙 4 ④ 승인 불필요.
- 캡처·전송 파이프라인 변경(스냅샷 생성 규칙, 전송 경로, 재캡처 트리거 정책 자체).
- 다중 모니터 위치 복원(`INT-20261209-165954` 소관).
- props 조합별 인스턴스 side-by-side 비교.
- WebGL/Three.js 전환(CSS 3D transform 유지).
- 권한 추가(`["sidePanel","activeTab","debugger","storage"]` 4개 유지, tabs/windows 추가 금지).
- 3D 층 깊이 계약(React composition depth) 변경.
- 신규 computed style allowlist 정의(기존 `VISUAL_STYLE_PROPS` 재사용, §10 답변 3).

## 3. 영향 시스템 · 모듈 · 데이터
### 3.1 시각 파라미터·스테이지 렌더
- `packages/extension/components/layer-3d/Scene3DStage.tsx:272` — `background: '#0f172a'` (컨테이너 인라인 스타일 블록 `:265-276`, `:268 minHeight: '240px'`, `:270 borderRadius: '6px'`, `:271 border: '1px solid #cbd5e1'`, `:273 perspective: '1200px'`).
- `Scene3DStage.tsx:63-66` `GRID_PATTERN` = `rgba(148, 163, 184, 0.22)` 24px 격자 2겹. 배경 판정: `:84-90 backdropOf`(스크린샷 dataUrl 있으면 `url("...")`, 없으면 GRID_PATTERN), `:141-144 backdropKind`(screenshot|clone|grid), `:323-326` 스크린샷 `opacity 0.45`·격자 `0.6`.
- 층 판 렌더: 버튼 `:329-459`, border 분기 `:344-350`(오프스크린 `1px dashed #f59e0b`), 판 body `:370-392`(`translateZ(${z}px)`, `borderRadius: '2px'`, 선택 시 `boxShadow: '0 0 0 2px #22d3ee'`), 이름 라벨 `:410-424`(`background: 'rgba(15, 23, 42, 0.7)'`, `color: '#e2e8f0'`, `font: '9px/...'`), 오프스크린 배지 `:425-441`(`#b45309`), 래퍼 클러스터 배지 `:442-458`(`#6d28d9`), `KIND_STYLE` `:56-61`(user `1.5px solid #2563eb` / library `1.5px dashed #7c3aed`, background alpha 0.10), `BillboardLabel` `:462-485`(라벨 map 블록, `<BillboardLabel>` `:478`, `:465`).
- `Scene3DStage.tsx:30-52` props: `snapshot`, `viewState`, `cloneBundle?`, `isDragging?`, `spotlight?`, `zoom?`, `pan?`, `extraRotation?`, `baseScreenshotError?`, `baseScreenshotErrorDetail?`, `cropDeps?`, `onSelectNode(nodeId)`, `onFocusNode?(nodeId)`.

### 3.2 수학·상태 기본값
- `packages/extension/lib/layer-3d/scene-math.ts:148` `spotlightOpacityOf = (focused) => (focused ? 1 : 0.2)`; `:22` `EXPLODE_GAP_RANGE = [0, 60]`; `:29` `translateZOf = (depth, explodeGap) => depth * explodeGap`; `:31-32 portalBandZOf`; `:16-20` 카메라 프리셋(`isometric-45: rotateX 55, rotateZ -45` / `top-down-2d: 0,0` / `side-explode: 75,-15`); `:36-39 clampExplodeGap`, `:150-151 inDepthRange`.
- `packages/extension/lib/layer-3d/view-state.ts:9-18` `DEFAULT_3D_VIEW_STATE` = containerMode `'sidepanel'`, cameraPreset `'isometric-45'`, selectedNodeId null, explodeGap `24`, depthRange `[0, 40]`, wrapperFilter `'collapsed'`, autoRecaptureOnEdit true, showOffscreenNodes false. `mergeViewState` 클램프 `:30-36`.

### 3.3 컨트롤·레이아웃
- `packages/extension/components/layer-3d/CameraControls.tsx:23-38` props(`viewState`, `onChangeView`, `spotlight`, `onToggleSpotlight`, `onRotate?`, `onZoom?`, `onPan?`, `onDragStateChange?`, `onResetView?`, `onFrontView?`, `onFocusSelected?`, `onRefresh`, `onToggleFullPage`, `fullPage?`). UI 8블록: 프리셋 3종+Front `:145-172`, 제스처 표면 `:174-186`, `Explode Gap` range 0~60 `:188-202`, `Depth Range` 2개 `:204-235`, 래퍼 접기/펼치기/Spotlight 토글 `:237-265`, 뷰포트 밖 노드 체크 `:267-275`, 자동 재캡처(500ms) 체크 `:277-285`, 전체 페이지 3D/스냅샷 갱신 `:287-300`, 키보드 F/0 `:69-98`.
- `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx` 레이아웃 실제 위치 `:488-667` 구조: `:489-490` `<main className="flex h-screen flex-col gap-2 overflow-hidden p-2 text-sm">`, `:494` header(h1 + 대상 탭 + [컨트롤] 토글 `:498-506` + [인스펙터] 토글 `:507-515`), `:519-531` 배너, `:534` `<div data-detached-body className="flex min-h-0 flex-1 gap-2">`, `:535` `<div data-stage-area className="relative min-h-0 min-w-0 flex-1">`, `:545-575` 스테이지 제스처 래퍼(`data-stage-gesture`, h-full) + `<Scene3DStage>` 연결 `:556-574`, `:579-583` 컨트롤 오버레이(`:580 data-camera-panel`, `className="absolute left-2 top-2 z-10 max-h-[calc(100%-1rem)] w-72 overflow-auto rounded border border-slate-200 bg-white/95 p-2 shadow"`, 접힘 시에도 상시 마운트·`hidden`만), `:632-635` `<aside>`(`:633 data-inspector-dock`, `className="w-72 shrink-0 overflow-auto"`) + `<LayerInspectorPanel/>` `:638-644`, `:649-666` dirty/notice 배너.

### 3.4 상태·선택·패널
- `DetachedLayer3DApp.tsx:124-139` 상태 훅: `controllerRef`, `layer3d`, `banner`, `notice`, `spotlight`, `isDragging`, `zoom`, `pan`, `rotation`, `controlsOpen`, `inspectorOpen`, `stageDragRef`, `suppressStageClickRef`. 선택: `:482-485 selectedNode` 파생(layer3d.selectedNodeId → snapshot.nodes find), `:419-433 selectNode`(controller.selectNode → sendHighlight → LAYER3D_WINDOW_SELECTED), `:403-417 sendHighlight`(`FEATURE_MESSAGE_TYPES.HIGHLIGHT_2D_NODE` + `{tabId, nodeId, rect}`, `{frameId: 0}`), `:435-446 focusNode`(selectNode + `controller.requestCapture('subtree-focus', {x,y})`), `:448-475 editNode`. 선택 id 단일 소유: `packages/extension/lib/layer-3d/controller.ts:39` + 동기 `:239-242`. 트리 패널·트리↔스테이지 스크롤 동기화 훅은 **없음**.
- `packages/extension/components/layer-3d/LayerInspectorPanel.tsx:8-14` props(`node`, `snapshot`, `truncated?`, `onHighlight`, `onEdit`), 렌더 항목 `:33-132`: truncated 배너 `:39-43`, 미선택 안내 `"3D 스테이지에서 층을 선택하세요."` `:45-46`, 이름 `:49-52`(`data-inspector-name`), kind 배지/Portal/슬롯 `:53-76`, depth/source/slot/rect `:78-93`, reactTarget 폴백 `:95-100`, 편집 불가 안내 `:101-108`, `2D 하이라이트`/`이 층 편집` 버튼 `:110-128`. **props/computed style 표시 없음.**
- 신규 컴포넌트 부재 확인: `packages/extension/components/layer-3d/`에 BillboardLabel/CameraControls/LayerInspectorPanel/Scene3DStage 4종만 존재 → 트리·props 패널은 신규 생성 대상.

### 3.5 데이터 수집·계약
- `packages/extension/lib/main-world/snapshot-3d.ts:248-292 walkSubtree` DFS(재귀 `depth + 1` `:284`, `childOf = fiber.child ?? null` `:242`, `maxDepth` 차단 `:260`, `maxNodes` 차단 `:264`), 노드 레코드 `draftOf` `:173-240` 반환 필드 `:224-239` = `nodeId, componentName, depth, rect, isLibrary, isLibrarySource:'heuristic', isHost, portalGroupId?, isPortalRoot?, slotSelector?, sourceHint?, parentId, displayContents, reactTarget?` — **props 수집 0건**('memoizedProps'/'fiber.props' grep 0건), computed style은 `display === 'contents'` 판정 1곳 `:131`. 상한 `:366-380`(`FULL_PAGE_MAX_NODES`/`FULL_PAGE_MAX_DEPTH`/`SUBTREE_MAX_DEPTH`), 반환 타입 `:57-63`(`snapshot`, `snapshotId`, `elementsByNodeId`, `hasFiber`, `fiberKey?`), 조립 `:461-479`(`normalizeDraftRects` → `markOffscreen` → `truncateDrafts` → `groupWrapperClusters` → `buildLayer3DSnapshot`).
- `packages/extension/lib/layer-3d/snapshot.ts:17-20` `SUBTREE_MIN_DEPTH 10`/`SUBTREE_MAX_DEPTH 40`/`FULL_PAGE_MAX_NODES 250`/`FULL_PAGE_MAX_DEPTH 40`; `NodeDraft` `:24-41`(props/style 필드 없음); `toNodes` `:237-286`; `buildLayer3DSnapshot` zod 3단 폴백 `:326-377`. wrapper 병합·depth 정렬 실제 위치는 `packages/extension/lib/layer-3d/wrapper-grouper.ts:34-77`(정렬 `:40 depth 오름차순`).
- `packages/extension/lib/layer-3d/dom-clone-types.ts:19-29` `CLONE_LIMITS` = `MAX_STYLE_TABLE 2000`, `MAX_STYLE_ENTRY_LEN 4096`, `MAX_PLANES 250`, `MAX_PLANE_NODES 120`, `MAX_PLANE_DEPTH 16`, `MAX_TEXT_LEN 2048`, `MAX_ATTR_LEN 2048`, `MAX_ATTRS_PER_NODE 16`, `MAX_BUNDLE_BYTES 2 * 1024 * 1024`. `:1` 주석 "extension 내부 복제 DOM 스냅샷 계약 타입(packages/shared 무변경)".
- `packages/shared/src/schemas/layer-3d.ts:15-31` `Layer3DNodeSchema` 필드 = `nodeId, componentName, depth(int min 0), rect, isOffscreen, isLibrary, isLibrarySource enum['heuristic','realpath-verified'], isHost, portalGroupId?, isPortalRoot?, slotSelector?, sourceHint?, reactTarget?, parentId(nullable), childIds[]`; `WrapperClusterSchema :32-37`; `Layer3DSnapshotSchema :38-49`(`:46 truncated` 주석 "maxNodes = 250 · maxDepth = 40 절단 여부"); `Layer3DViewStateSchema :50-59`(`:54 explodeGap max(60)`, `:55 depthRange`). 상한 상수는 스키마에 없고 주석·`snapshot.ts:19-20`에만 존재.

### 3.6 재사용 가능한 기존 정책
- props 직렬화 신규 정책은 **미존재**. 재사용 가능: `packages/shared/src/normalize/style-request.ts:5-17` 제어문자 정제·trim + `packages/shared/src/constants.ts:31 STYLE_REQUEST_MAX_LENGTH = 500`; `packages/extension/lib/layer-3d/dom-sanitizer.ts:15 MASKED_TEXT = '••••'`, `:95-104 ALLOWED_GENERAL_ATTRS`, `:157-159 DANGEROUS_CSS_RE`·`CSS_PROP_NAME_RE`, 마스킹 `:382`, `:402-407`(value/placeholder → MASKED_TEXT), `:461-462`; computed style 시각 속성 allowlist `packages/extension/lib/main-world/dom-clone-snapshot.ts:94-150 DEFAULT_STYLE_VALUES`(~60개) + `:155 VISUAL_STYLE_PROPS = Object.keys(DEFAULT_STYLE_VALUES)`.

### 3.7 정정 사실(현 HEAD `32e365e` 기준)
- intent의 `Scene3DStage.tsx:252-267`/`:263`, `DetachedLayer3DApp.tsx:429-430,460-465`, `snapshot.ts:207-218` 인용은 각각 −9행·레이아웃 구간 오인용·타입 정의부 오인용이므로 본 spec은 **위 정정값(`:265-276`/`:272`, `:488-667`, `wrapper-grouper.ts:34-77`)을 채택**한다.
- intent의 "HEAD `4d6984b` + 165953 미커밋" 서술은 스테일 — 실측 HEAD `32e365e` clean, `INT-20261209-165953`은 `docs/intent/done/` 완료(result.md 포함)·커밋 `5f56bda`가 main 이력에 포함 → 착수 전제 충족.

### 3.8 테스트 자산
- layer-3d 단위 테스트 = `components/layer-3d/{BillboardLabel,CameraControls,LayerInspectorPanel,Scene3DStage}.test.tsx`, `entrypoints/layer-3d-window/DetachedLayer3DApp.test.tsx`, `lib/layer-3d/{active-view,capture-sequence,controller,detached-window-status,direct-transport,dom-sanitizer,dom-sanitizer.fuzz,scene-math,screenshot-crop,snapshot,stage-srcdoc,texture-source,view-state,window-bounds,wrapper-grouper}.test.ts`. E2E = `e2e/tests/ui/layer-3d-capture-focus.spec.ts`, `e2e/tests/ui/layer-3d-planes.spec.ts`, 헬퍼 `e2e/support/layer-3d.ts`.
- 명령: 루트 `package.json:11 lint`(`oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`), `:16 typecheck`(`pnpm -r typecheck`), `:17 test`(`pnpm -r test`), `:21 test:e2e:core`, `:22 test:e2e`, `:23 typecheck:e2e`; extension `package.json:10-11` `typecheck: wxt prepare && tsc --noEmit`, `test: vitest run` → 단일 패키지 `pnpm --filter @csspicker/extension test`.

## 4. 기능 요구사항 (FR-n)
- **FR-01 라이트 배경**: 별도 3D 창의 스테이지 컨테이너 배경이 `#0f172a`가 아닌 `#f8fafc` 계열 라이트 값으로 렌더되고, 배경 판(격자/스크린샷/클론)과 층 판이 배경과 구분되어 보인다.
- **FR-02 층 대비**: 모든 층 판이 라이트 배경 위에서 확정 스타일(`background #ffffff` + `1px solid #e2e8f0` + `box-shadow 0 8px 24px rgba(15,23,42,0.10)`)로 분리되어 보이고(바닥 그림자 미사용), 비선택 층도 판 형태·라벨이 판독 가능하며 선택 층은 `0 0 0 2px #22d3ee` 강조로 식별된다.
- **FR-03 기본값 재조정**: 새 세션 기본 `explodeGap`이 `40`, 비선택 층 spotlight 불투명도가 `0.55`, `depthRange`가 `[0, 40]`으로 초기화되고, 세 값 모두 스키마 상한(`EXPLODE_GAP_RANGE [0, 60]`, `Layer3DViewStateSchema.explodeGap max(60)`, `:55 depthRange`)을 위반하지 않는다.
- **FR-04 하단 컨트롤 바**: 컨트롤이 스테이지 하단 고정 바로 배치되어 스테이지 판독 영역을 가리지 않고, Separation(층 간격)·Layer depth(깊이 범위)·Labels 토글·줌 %·조작 힌트가 한 곳에서 조작·확인된다.
- **FR-05 컴포넌트 트리 패널**: 3D 창 좌측에 React 컴포넌트 트리가 표시되고, 계층 들여쓰기·컴포넌트명·검색어 필터로 노드를 찾아 선택할 수 있다.
- **FR-06 props/computed style 패널**: 우측 패널에서 선택 노드 1건을 온디맨드로 조회해 직렬화 가능 props와 computed style(`VISUAL_STYLE_PROPS` ~60개 그룹 접이식)을 이름·값 형태로 표시하고, 상한(`PROPS_MAX_ENTRIES 64`·`PROPS_NAME_MAX 128`·`PROPS_VALUE_PREVIEW_MAX 512`·`PROPS_SERIALIZE_MAX_BYTES 64 * 1024`·`COMPUTED_STYLE_MAX_PROPS 64`) 초과·마스킹(`password`/`token`/`secret`/`auth`/`cookie`/`key` 계열, `value`·`placeholder` → `••••`)된 경우 축약 사실이 표시된다.
- **FR-07 diff 강조**: 2D 편집·프리뷰 반영 또는 재캡처로 값이 바뀐 항목이 이전 값과 비교해 변경 전후로 구분 표시된다.
- **FR-08 양방향 선택 동기화**: 트리에서 노드를 선택하면 해당 3D 층이 강조되고, 3D 층을 클릭하면 트리가 해당 노드를 선택·스크롤하며, 두 경우 모두 우측 인스펙터가 같은 노드를 표시한다(단일 선택 id 유지).
- **FR-09 반응형 3영역 대응**: 트리 240px·스테이지 flex-1·인스펙터 288px 기준에서 ≥1180px는 3영역 동시, 900~1179px는 인스펙터 자동 접힘(토글 복원), <900px는 트리·인스펙터 중 1개만, <720px는 둘 다 접힘·헤더 [트리] 토글로 오버레이 드로어가 열리며, 480×360에서 스테이지가 0px로 붕괴하지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 전송 크기 예산**: 스냅샷 계약·전송 번들은 불변이며 기존 상한 `FULL_PAGE_MAX_NODES 250`·`FULL_PAGE_MAX_DEPTH 40`·`MAX_BUNDLE_BYTES 2 * 1024 * 1024`를 유지한다. 신규 props/computed style은 선택 노드 1건 온디맨드 응답(§6.2)으로만 전송되어 스냅샷 번들에 가산되지 않는다.
- **NFR-02 props 직렬화 상한**: 확정 상수 `PROPS_MAX_ENTRIES 64`·`PROPS_NAME_MAX 128`·`PROPS_VALUE_PREVIEW_MAX 512`·`PROPS_SERIALIZE_MAX_BYTES 64 * 1024`·`COMPUTED_STYLE_MAX_PROPS 64`를 강제하고, 상한 초과분은 잘라내되 `truncated` 표시를 남긴다. 허용 타입은 `string`/`number`/`boolean`/`null`/`undefined` + 배열·객체 1-depth 요약, 함수 `ƒ name`, DOM `<tag>`, 순환 `[Circular]`로 축약한다.
- **NFR-03 민감정보 마스킹**: 기존 `dom-sanitizer` 정책(`MASKED_TEXT '••••'`, `DANGEROUS_CSS_RE`, `CSS_PROP_NAME_RE`, value/placeholder 마스킹)과 `normalize/style-request` 제어문자 정제를 재사용하고, 마스킹 키 `password`/`token`/`secret`/`auth`/`cookie`/`key` 계열과 `value`·`placeholder`는 값을 `••••`로 치환해 토큰·URL 쿼리·로컬 경로 원문을 노출하지 않는다.
- **NFR-04 인코딩·포맷**: 신규·수정 텍스트 파일은 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행·2-space 들여쓰기를 준수한다.
- **NFR-05 성능**: 250 노드 스냅샷에서 트리 렌더·검색이 입력 지연 없이 동작하고(가상화 또는 지연 렌더), 선택 동기화가 재캡처를 유발하지 않는다.
- **NFR-06 접근성**: 트리·토글·하단 컨트롤이 키보드로 도달·조작 가능하고(`tabIndex`·`aria-selected`/`aria-expanded`/`aria-label`), 기존 F/0 단축키 의미가 유지된다.
- **NFR-07 반응형 붕괴 금지**: 1180px·900px·720px 브레이크포인트가 명세대로 동작하고, 480×360에서 가로 스크롤 없이 스테이지가 0px로 붕괴하지 않으며 헤더 [트리]·[컨트롤]·[인스펙터] 토글로 모든 패널을 복원할 수 있다.
- **NFR-08 회귀 금지**: 기존 layer-3d 단위 테스트·E2E(`layer-3d-capture-focus`, `layer-3d-planes`)가 그대로 통과한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 확정(변경 없이 재사용)
- `Layer3DViewState`(`packages/shared/src/schemas/layer-3d.ts:50-59`)의 `explodeGap`·`depthRange`·`selectedNodeId`·`cameraPreset`을 그대로 사용하고 신규 필드를 추가하지 않는다(기본값만 조정).
- 선택 단일 소유: `packages/extension/lib/layer-3d/controller.ts:39`(`selectedNodeId`) + `:239-242` `selectNode` 동기. 트리·인스펙터는 이 상태를 구독만 한다.
- 2D 하이라이트 경로: `DetachedLayer3DApp.tsx:403-417 sendHighlight`(`FEATURE_MESSAGE_TYPES.HIGHLIGHT_2D_NODE`, payload `{tabId, nodeId, rect}`, `{frameId: 0}`) 재사용.
- `Layer3DNodeSchema`(`layer-3d.ts:15-31`) 기존 필드는 유지하고 다른 패키지에서 계약 타입을 재정의하지 않는다(`@csspicker/shared` import).

### 6.2 확정(신규)
- **수집 경로 확정(§10 답변 1)**: 선택 시 별도 조회(후보 B). 스냅샷 스키마·`Layer3DNodeSchema`(`layer-3d.ts:15-31`) **불변**, `packages/shared` 계약 확장 없음·불필요(계약 문서 §6.1.7 선갱신·실행 규칙 4 ④ 승인 불필요). 선택 노드 1건에 대해 `node-props-request` → `node-props-result` 온디맨드 왕복 1회로 수집한다.
- 메시지 스키마(확정):
```ts
const NodePropsRequestSchema = z.object({
  type: z.literal('node-props-request'),
  snapshotId: z.string(),
  nodeId: z.string(),
  include: z.enum(['props', 'props+style', 'style']),
});
const NodePropsEntrySchema = z.object({
  name: z.string(),
  kind: z.enum(['string', 'number', 'boolean', 'null', 'undefined', 'function', 'element', 'object', 'array', 'symbol']),
  preview: z.string(),
  truncated: z.boolean(),
});
const NodePropsResultSchema = z.object({
  type: z.literal('node-props-result'),
  snapshotId: z.string(),
  nodeId: z.string(),
  props: z.array(NodePropsEntrySchema).optional(),
  computedStyle: z.record(z.string(), z.string()).optional(),
  truncated: z.boolean(),
});
```
- 직렬화 상한(확정, §10 답변 2): `PROPS_MAX_ENTRIES 64` · `PROPS_NAME_MAX 128` · `PROPS_VALUE_PREVIEW_MAX 512` · `PROPS_SERIALIZE_MAX_BYTES 64 * 1024` · `COMPUTED_STYLE_MAX_PROPS 64`.
- 허용 타입·축약(확정): `string`/`number`/`boolean`/`null`/`undefined`는 값 표시, 배열·객체는 1-depth 요약, 함수는 `ƒ name`, DOM 노드는 `<tag>`, 순환 참조는 `[Circular]`.
- 마스킹(확정): 키 이름이 `password`/`token`/`secret`/`auth`/`cookie`/`key` 계열이거나 키가 `value`·`placeholder`이면 값을 `••••`(`dom-sanitizer.ts:15 MASKED_TEXT`)로 치환한다.
- computed style allowlist(확정, §10 답변 3): 기존 `VISUAL_STYLE_PROPS`(`dom-clone-snapshot.ts:155`, `DEFAULT_STYLE_VALUES :94-150` ~60개) **전체**를 레이아웃·박스·색상·타이포·보더 그룹 접이식으로 표시하며, 신규 allowlist는 정의하지 않는다(상한 `COMPUTED_STYLE_MAX_PROPS 64` 이내).
- 레이아웃 폭·브레이크포인트(확정, §10 답변 4): 트리 `240px` · 스테이지 `flex-1` · 인스펙터 `288px`; `≥1180px` 3영역 동시 / `900~1179px` 인스펙터 자동 접힘(토글 복원) / `<900px` 트리·인스펙터 중 1개만 / `<720px` 둘 다 접힘 + 헤더 [트리] 토글로 오버레이 드로어(기존 `DetachedLayer3DApp.tsx:498-515` 토글 패턴 재사용).
- 층 스타일·기본값(확정, §10 답변 5): 배경 `#f8fafc`, 층 판 `#ffffff` + `1px solid #e2e8f0` + `box-shadow 0 8px 24px rgba(15,23,42,0.10)`, 바닥 그림자 미포함, `explodeGap 24 → 40`(`EXPLODE_GAP_RANGE [0, 60]` 유지), spotlight 비선택 불투명도 `0.2 → 0.55`, `depthRange [0, 40]` 유지.

## 7. 예외 · 엣지 케이스
- **props 순환 참조**: 객체가 자기 참조·상호 참조면 직렬화를 중단하고 `[Circular]` 요약 문자열로 대체하며 패널은 나머지 항목을 계속 표시한다.
- **함수·DOM 노드·심볼 값**: 값 원문 대신 타입 요약(`ƒ name`, `[Element div]`, `Symbol(x)`)만 표시하고 마스킹 정책을 적용한다.
- **대용량 문자열·깊은 객체**: §6.2 확정 상한(`PROPS_MAX_ENTRIES 64`·`PROPS_NAME_MAX 128`·`PROPS_VALUE_PREVIEW_MAX 512`·`PROPS_SERIALIZE_MAX_BYTES 64 * 1024`·`COMPUTED_STYLE_MAX_PROPS 64`)에서 잘라내고 `truncated` 표시를 남기며, 잘림으로 레이아웃이 늘어나지 않도록 말줄임 처리한다.
- **스냅샷 절단(`truncated: true`)**: 트리·인스펙터 상단에 절단 배너를 유지·확장해 250 노드/40 depth 절단 사실을 알리고, 절단으로 트리에 없는 노드는 선택 동기화 대상에서 제외한다.
- **선택 노드가 트리 필터로 숨겨짐**: 검색 필터 적용 중 3D 층을 클릭하면 필터를 해제하거나 조상 경로를 자동 확장해 선택 노드를 노출한다(무음 미표시 금지).
- **편집 중 재캡처로 선택 유실**: 재캡처 후 `selectedNodeId`가 스냅샷에 없으면 인스펙터는 "선택 노드가 사라졌습니다" 안내로 전환하고 트리 선택을 해제하며 오류를 던지지 않는다.
- **스냅샷 만료 후 온디맨드 요청**: `node-props-request`의 `snapshotId`가 현재 스냅샷과 불일치(재캡처·무효화)하면 응답을 폐기하고 재선택 또는 재요청 1회로 유도하며, stale 응답으로 패널을 갱신하지 않는다.
- **MAIN world 요청 지연·무응답**: 요청 후 응답이 없으면 로딩 표시를 유지한 채 타임아웃 후 "props를 가져올 수 없습니다"로 폴백하고, 트리·스테이지·선택 동기화 기능은 계속 동작한다.
- **창 축소·브레이크포인트 경계**: `900~1179px`에서 인스펙터 자동 접힘, `<900px`에서 트리·인스펙터 중 1개만, `<720px`에서 둘 다 접힘 + 헤더 [트리] 토글로 오버레이 드로어를 열며, 접힌 상태에서도 복원 가능해야 한다(480×360에서 스테이지 0px 붕괴 금지).
- **portal·wrapper 클러스터 노드**: `portalGroupId`·`WrapperClusterSchema`(`:32-37`) 노드는 트리에서 그룹 노드로 표현하고, props/style 조회는 클러스터 대표 노드 기준으로 동작하며 미지원 시 안내 문구를 표시한다.
- **props 수집 실패**(fiber 미보유·MAIN world 응답 없음·직렬화 예외): 패널은 "props를 가져올 수 없습니다"와 사유 1줄을 표시하고 트리·스테이지 기능은 계속 동작한다.

## 8. 수용 기준 (AC-n)
- **AC-01** (FR-01) 별도 3D 창 스테이지 computed background가 `#f8fafc` 계열이고 `#0f172a`가 아니며, 스크린샷·격자 배경 판 위에서 층 판 경계가 육안 식별된다.
- **AC-02** (FR-02) 비선택 층 3개 이상이 겹친 상태에서 각 층 판이 `#ffffff` 판 + `1px solid #e2e8f0` + `box-shadow 0 8px 24px rgba(15,23,42,0.10)`로 구분되고, 선택 층에만 `0 0 0 2px #22d3ee` 강조가 적용된다(바닥 그림자 미사용).
- **AC-03** (FR-03) 새 세션 기본값이 `explodeGap 40`·비선택 spotlight 불투명도 `0.55`·`depthRange [0, 40]`이며 `0 ≤ explodeGap ≤ 60`을 만족한다.
- **AC-04** (FR-04) 하단 컨트롤 바에 Separation·Layer depth·Labels·줌 %·조작 힌트가 모두 존재하고, 컨트롤 요소가 스테이지 영역과 겹치지 않는다(오버레이 `absolute left-2 top-2` 제거 확인).
- **AC-05** (FR-05) 좌측 트리 패널에서 검색어 입력 시 노드 목록이 필터링되고, 노드 클릭 시 선택 이벤트가 1회 발생한다.
- **AC-06** (FR-06) 노드 선택 시 온디맨드 요청 1회로 props 항목과 computed style 항목이 각각 1개 이상 표시되고, computed style은 `VISUAL_STYLE_PROPS` 그룹 접이식으로 렌더되며, 상한 초과·마스킹된 값에는 `truncated`/`••••` 축약 표시가 붙는다(항목 64·키 128·미리보기 512·응답 64KB 상한 준수).
- **AC-07** (FR-07) 값이 변경된 항목이 이전 값과 함께 diff(변경 전/후)로 표시되고, 변경 없는 항목에는 diff 표시가 없다.
- **AC-08** (FR-08) 트리 선택 → 해당 3D 층 강조 + 인스펙터 동일 노드, 3D 층 클릭 → 트리 선택·스크롤 + 인스펙터 동일 노드가 모두 성립하고 `selectedNodeId`가 단일 값을 유지한다.
- **AC-09** (FR-09) 트리 240px·인스펙터 288px 기준에서 ≥1180px 3영역 동시, 900~1179px 인스펙터 자동 접힘·토글 복원, <900px 트리·인스펙터 중 1개만, <720px 둘 다 접힘·헤더 [트리] 토글로 오버레이 드로어가 열리고, 480×360에서 스테이지 폭·높이가 0보다 크다.
- **AC-10** (NFR-01·02) 스냅샷 계약·번들이 불변(`Layer3DNodeSchema` 필드 증가 0건, `MAX_BUNDLE_BYTES 2 * 1024 * 1024` 이내)이고, 온디맨드 응답이 `PROPS_SERIALIZE_MAX_BYTES 64 * 1024` 이내이며 상한 초과분은 `truncated` 표시와 함께 잘린다.
- **AC-11** (NFR-03) `password`/`token`/`secret`/`auth`/`cookie`/`key` 계열 키와 `value`·`placeholder` 값이 `••••`로 표시되고 원문이 화면·로그에 노출되지 않는다.
- **AC-12** (NFR-05·06·08) 250 노드 스냅샷에서 트리 검색·선택이 동작하고 키보드로 트리·토글 도달이 가능하며, 기존 layer-3d 단위 테스트·E2E가 통과한다.

## 9. 가정과 리스크
- **R-01 shared 계약 확장 리스크 — 회피됨**: 선택 시 별도 조회(후보 B) 채택으로 `packages/shared`·`Layer3DNodeSchema`·스냅샷 스키마를 변경하지 않으므로 계약 문서 §6.1.7 선갱신·실행 규칙 4 ④ 승인이 불필요하다(§10 답변 1). 구현 중 스냅샷 포함 방식으로 선회하면 본 리스크가 되살아나므로 금지한다.
- **R-02 응답 크기 초과**: 온디맨드 응답도 대용량 props/스타일로 커질 수 있어 `PROPS_SERIALIZE_MAX_BYTES 64 * 1024`·`PROPS_MAX_ENTRIES 64`·`COMPUTED_STYLE_MAX_PROPS 64`를 강제하고 초과분은 `truncated`로 절단한다.
- **R-03 레이아웃 회귀**: `DetachedLayer3DApp.tsx:488-667` 3영역화가 165953의 스테이지 주 영역·오버레이 계약(`:534-583`)을 깨면 기존 E2E(`layer-3d-capture-focus`, `layer-3d-planes`)가 실패한다 — Step 단위로 회귀 확인 필요.
- **R-04 라이트 배경 대비 역전**: 라이트 배경에서 스크린샷(어두운 페이지) 위 텍스트 라벨 대비가 떨어질 수 있어 라벨 배경·테두리 조합을 함께 조정해야 한다.
- **R-05 선택 동기화 루프**: 트리↔스테이지 양방향 동기화에서 이벤트 재진입(`suppressStageClickRef` 상호작용)으로 무한 갱신이 생기지 않도록 단일 소유(`controller.ts:39`) 경유로만 갱신한다.
- **R-06 스테일 전제**: intent의 HEAD/미커밋 서술은 스테일이나 실측 HEAD `32e365e` clean·165953 완료(`5f56bda`)로 착수 전제는 충족된다.
- **R-07 외부 참조 미확보**: react-anatomy(커밋 `6738e2c`) 소스는 저장소에 없고 `~/Desktop/3d.png`(1005808B)·`~/Desktop/3d참고.png`(653391B)는 존재만 확인(내용 미분석) → 시각 목표는 intent §제안 결과 문장과 스크린샷 육안 대조로 판정한다.
- **R-08 MAIN world 왕복 지연**: 선택마다 온디맨드 요청이 발생하므로 연속 선택 시 응답 순서 역전·체감 지연이 생길 수 있다 — `snapshotId`+`nodeId`로 응답을 매칭하고 최신 선택만 반영, 로딩 상태를 표시한다.
- **R-09 스냅샷 만료 후 요청 실패**: 재캡처·무효화로 `snapshotId`가 바뀌면 진행 중 요청이 실패할 수 있다 — stale 응답 폐기 + 재요청 1회로 제한하고 무한 재시도를 금지한다.
- **R-10 props 수집 실패 폴백**: fiber 미보유·직렬화 예외 시 패널이 비어 보이지 않도록 "props를 가져올 수 없습니다" 폴백과 사유 1줄을 표시하고 트리·스테이지·선택 동기화는 계속 동작시킨다.

### 9.1 인계 충실성 — 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| 원 요구 | `## 배경 · 결정 · 참조` 첫 줄(사용자 원문) | §1 개요 | §2 Step 1(전제 확인) | 반영 |
| 제안 결과 | `## 제안 결과` 6줄 | §4 FR-01~FR-09 | §2 Step 2~9 | 반영 |
| 영향 시스템 | `## 영향 사용자 및 시스템` 10줄 | §3.1~§3.8 | §2 각 Step 대상 파일 | 반영(정정 3건 — §3.7) |
| 제약 | `## 제약` 7줄 | §5 NFR-01~08, §9 R-01~R-10 | §1, §5 | 반영 |
| 결정 D-01~D-05 | `## 배경 · 결정 · 참조` D-01~D-05 | §2 In-scope, §4, §6.1 | §2, §3 | 반영 |
| 참조 경로:라인 | `- 참조:` 7줄 | §3.1~§3.6(정정값) | §2, §5 | 반영(정정 3건) |
| 범위 밖·전제 | `- 범위 밖·전제:` 1줄 | §2 Out-of-scope, §10 | §1, §5 | 반영 |
| 환경·재현 | `- 환경·재현:` 1줄 | §3.7(HEAD `32e365e`·`5f56bda`) | §1, §2 Step 1 | 반영(스테일 정정) |
| 인계 지시 | `- 인계 지시:` 1줄 | §10, §6.2 | §2 Step 1 | 반영 |
| 우선순위·상태 | frontmatter `priority: P2`·`status: active` | 헤더 Status: active | §1, §3 | 반영 |
| 관련 intent | `- 범위 밖·전제:`(165953·165954), `supersedes: INT-20261210-003124` | §2, §9 | §1, §5 | 반영 |

- 모의 독해: 새 세션이 본 spec §3의 정정 좌표·§6.2 확정값·plan §2 Step 1~12만으로 구현 착수 가능하고, §10의 확정 5건(수집 경로·상한·allowlist·브레이크포인트·층 스타일)이 모두 문서에 반영되어 추가 HITL 없이 실행할 수 있음을 식별한다 — 판정: **통과**.

## 10. 미해결 질문 (Open questions)
- [x] props/computed style 수집 경로를 스냅샷 포함(후보 A)으로 할지 선택 시 별도 조회(후보 B)로 할지, 그리고 `packages/shared` `Layer3DNodeSchema` 계약 확장을 승인할지? → 답변: 선택 시 별도 조회 (후보 B — 스냅샷 스키마·`Layer3DNodeSchema` 불변, 선택 노드 1건 온디맨드 수집, shared 계약 확장 미승인·불필요) (2026-12-10)
- [x] props 직렬화 상한(항목 수·키 길이·미리보기 길이·직렬화 바이트)·허용 타입 목록·마스킹 적용 범위를 어떤 값으로 확정할지? → 답변: spec 초안값 그대로 — `PROPS_MAX_ENTRIES 64` · `PROPS_NAME_MAX 128` · `PROPS_VALUE_PREVIEW_MAX 512` · `PROPS_SERIALIZE_MAX_BYTES 64 * 1024` · `COMPUTED_STYLE_MAX_PROPS 64`, 허용 타입 string/number/boolean/null/undefined + 배열·객체 1-depth 요약·함수 `ƒ name`·DOM `<tag>`·순환 `[Circular]`, 마스킹은 `password`/`token`/`secret`/`auth`/`cookie`/`key` 계열 키 + `value`·`placeholder` (2026-12-10)
- [x] computed style 표시 범위를 기존 `VISUAL_STYLE_PROPS`(~60개) 전체로 할지, 레이아웃·색상 핵심 항목으로 축소할지? → 답변: 기존 allowlist ~60개 그룹형 — `VISUAL_STYLE_PROPS`(`dom-clone-snapshot.ts:155`) 전체를 레이아웃·박스·색상·타이포·보더 그룹 접이식으로 표시, 신규 allowlist 정의 없음 (2026-12-10)
- [x] 3영역 레이아웃에서 트리 패널을 좌측 고정 폭으로 둘지, 축소/숨김 브레이크포인트(예: 인스펙터 → 트리 순 접힘)를 어떻게 둘지? → 답변: 3영역 + 단계적 접힘 — 트리 240px · 스테이지 flex-1 · 인스펙터 288px, ≥1180px 동시 / 900~1179px 인스펙터 자동 접힘 / <900px 트리·인스펙터 중 1개만 / <720px 둘 다 접힘·헤더 토글로 오버레이 드로어, 헤더에 [트리] 토글 추가(기존 `:498-515` 패턴) (2026-12-10)
- [x] 층 대비 기법을 그림자+경계 조합으로 확정할지(바닥 그림자 포함 여부), 아니면 기본 `explodeGap`·spotlight 불투명도 값을 먼저 조정할지? → 답변: 그림자+경계 조합 — 배경 `#f8fafc` · 층 판 흰색 + `1px solid #e2e8f0` + `box-shadow 0 8px 24px rgba(15,23,42,0.10)`, 기본값 `explodeGap 24 → 40`(범위 `0~60` 유지) · spotlight 비선택 `0.2 → 0.55` · `depthRange [0,40]` 유지, 바닥 그림자 미포함 (2026-12-10)
