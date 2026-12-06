# Spec: 3D 레이어 뷰 실제 컴포넌트 렌더 층(react-anatomy 스타일)
- Intent: [INT-20261206-005146](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00

## 1. 개요
- **목적(재정의, 2026-12-06 사용자 지시)**: 겹친 층 선택 정확도 개선 — 현재 3D 레이어 뷰의 층 평면은 반투명 단색 박스+라벨(`KIND_STYLE`)이고 실제 스크린샷은 회전하지 않는 배경 1장(`data-scene-backdrop`)뿐이어서, 사용자가 어떤 층이 어떤 실제 UI인지 식별하지 못해 잘못 선택하는 문제를 해결한다.
- **원 요구·출처**: `"데스크탑에서 3d참고 이미지처럼 보이고 싶은데 어떻게 해야 그렇게 할 수 있지? react-anatomy 깃허브주소도 가르쳐줬었잖아."` (출처: 대화 요청, 2026-12-06) + 인터뷰 답변('데스크탑' = 별도 데스크탑 앱/창, 참고 이미지 = react-anatomy README 이미지, 차이점 = "직관적으로 보이지가 않고 실제 컴포넌트 3d가 아님"). 별도 창 컨테이너는 형제 intent(`INT-20261206-005147`)로 분리(D-01)하고, 본 명세는 실제 컴포넌트 렌더 층·배경 회전 동기화·카메라 단축키·3D→편집 대상 정확 전달을 다룬다.
- **핵심 접근**: 기존 완료 intent(`INT-20261204-014557`)의 순수 CSS 3D 독립 스테이지·Subtree Focus·`maxNodes 250`·`maxDepth 40` 계약 위에, `react-anatomy`(https://github.com/charpeni/react-anatomy, MIT, 커밋 `6738e2c` 2026-11-25, 데모 GIF https://raw.githubusercontent.com/charpeni/react-anatomy/main/packages/extension/assets/extension.gif)의 computed-style DOM 복제 및 SceneStage 로직을 필요한 부분만 차용·개조(D-02, D-03, D-04)해 적층한다.
- **선행·후속 연계**:
  1. 선행(T-01): 배경 스크린샷(`baseScreenshotDataUrl`)을 `scene-root` 내부 `z=0` 층으로 이동해 카메라 회전과 동기화(D-07).
  2. 본체(T-02): 단일 `sandbox=""` iframe Stage + `srcdoc` + 엄격 `<meta CSP>` + allowlist 정제(`srcset`·`<picture><source>`·`<link>`·SVG `<image href>`/`xlink:href` 포함) + 민감정보 마스킹 + 층별 자기 박스 전용 복제 기반 실제 컴포넌트 복제 DOM 층 렌더 및 카메라 단축키(`F`/더블클릭/`0`/`Front`)를 SidePanel·Overlay 양쪽에 동일 적용(D-05, D-08, D-10, D-11, D-12).
  3. 선택 연동(T-03): `INT-20261206-011009`(C) T-01의 확장 가능 비좌표 식별자(`LayerSelection` `'snapshot-node'` 바인딩)를 재사용해 3D 클릭/편집 시 `node.rect` 중심 좌표 재 hit-test 오적중을 제거하고, pick LRU(20건) 축출 시 재수집 폴백을 제공한다(D-09, D-12).
  4. 정적 가드·퍼징 연계: `srcdoc` HTML 직렬화는 단일 정제·직렬화 함수로만 수행해 `INT-20261206-145500`의 `innerHTML` 금지 정적 가드 예외 경로 및 allowlist 정제 함수 퍼징 대상에 등록한다(D-12).

## 2. 범위 (In-scope / Out-of-scope)

### In-scope
- **배경 층 회전 동기화(T-01, D-07)**: SidePanel(`Scene3DStage.tsx`)과 Overlay(`overlay-stage.ts`)에서 `baseScreenshotDataUrl` 배경을 `scene-root` 내부 `z=0` 평면으로 이동해 모든 층과 동일한 3D 회전·줌·팬 변환 적용.
- **computed-style DOM 복제 스냅샷 수집(T-02, D-03, D-04, D-11, D-12)**: `lib/main-world/`에서 React Fiber 깊이 기반 층별 복제 DOM을 생성하되, **각 층 평면은 자기 박스(자기 페인트)만 복제하고 자식은 자식 층에서 렌더(하위 트리 전체 중복 복제 금지 — `O(n×depth)` 노드 폭증 방지)**하며, 태그별 기본값과 다른 스타일 속성만 직렬화하고 스타일 문자열 테이블로 중복 제거.
- **보안 격리 렌더(T-02, D-10, D-12)**: allowlist 정제(`srcset`·`<picture><source>`·`<link>`·SVG `<image href>`/`xlink:href` 포함) + 대상 origin 이미지 쿠키 동반 리스크 완화(`referrerpolicy=no-referrer`·`crossorigin` 검토) + 민감정보 마스킹 + **단일 `sandbox=""` iframe Stage** + 단일 정제·직렬화 함수 기반 `srcdoc`(`INT-20261206-145500` 정적 가드 예외·퍼징 대상 등록) + 동적 `<meta CSP>` + `pointer-events: none` 표시 전용 + 부모 투명 히트박스 층 이벤트 수신.
- **렌더러 이원화 공통 적용(D-05)**: 공통 순수 로직(정제·스타일 테이블 디코드·`srcdoc` 조립·변환/카메라 수학)을 `packages/extension/lib/layer-3d/`로 추출해 SidePanel(React `Scene3DStage.tsx`)과 Overlay(Shadow DOM vanilla `overlay-stage.ts`)에 동일 적용.
- **폴백 계약 유지(D-06)**: `INT-20261204-014557` D-11의 `captureVisibleTab` 베이스 레이어(`z=0`)는 삭제하지 않고 복제 실패·비-React·React `16.8~18.1` 폴백·Overlay CSP 차단 폴백 경로로 유지.
- **카메라 단축키 및 상호작용(D-08, §10 확정)**: `F`/더블클릭(subtree focus), `0`(뷰 리셋), `Front`(기존 `top-down-2d`({0, 0}) + 회전/팬 리셋 매핑 — `packages/shared` 무변경 확정) 추가. 기존 드래그 회전(`delta * 0.3`), Shift 팬, 휠 줌(`0.4~2.5` clamp), 래퍼 접기, 2D 프리뷰 연동(`INT-20261204-014557` D-12) 유지.
- **3D 층 선택→편집 대상 정확 전달(T-03, D-09, D-12)**: `INT-20261206-011009` T-01의 비좌표 식별자(`snapshot-node` 바인딩)를 재사용해 3D 층 클릭/편집 시 2D 하이라이트와 편집 대상을 정확히 해당 층으로 전달(중심 좌표 재 hit-test 제거)하며, `INT-20261206-011009` pick LRU(20건) 축출로 바인딩 대상이 사라질 때의 재수집 폴백을 정의.
- **스냅샷 전송 최적화(D-11)**: SidePanel/별도 창에서 `browser.tabs.sendMessage(tabId, msg, { frameId: 0 })` 또는 `browser.tabs.connect(tabId, { name, frameId: 0 })` 직접 통신 경로 도입으로 `MAIN → ISOLATED → Background → UI` 3중 직렬화 및 SW 메모리 피크 우회.
- **라이선스 고지(D-04)**: `THIRD_PARTY_NOTICES.md`에 `react-anatomy`(MIT, 커밋 `6738e2c`) 원본 copyright 문구 보존 고지 섹션 추가(번들 폰트·서드파티 에셋은 차용 금지).

### Out-of-scope
- PNG export, props inspector, Firefox 지원(react-anatomy 기능 중 본 intent 범위 밖).
- 별도 데스크탑/popup 창 컨테이너 및 창 entrypoint·`wxt.config.ts` 권한 변경(형제 intent `INT-20261206-005147` 소관, D-01).
- Three.js / WebGL 전면 재작성(폐기 대안, D-02).
- 원본 페이지 DOM에 `preserve-3d` 직접 적용(금지 유지).
- 층마다 하위 트리 전체를 중복 복제하는 방식(폐기 대안, D-12).
- dirty 하위 트리 실시간 증분 재복제(폐기 대안, D-11).
- `captureVisibleTab` 기반 층별 픽셀 크롭 텍스처(`drawImage`·`OffscreenCanvas`·`toDataURL`·`createImageBitmap`, 폐기 대안, D-03).
- react-anatomy 번들 폰트 및 서드파티 에셋 차용("Bundled fonts and third-party assets retain their own licenses" 준수).

## 3. 영향 시스템 · 모듈 · 데이터

### 3.1 기존 코드 실측 위치 (`zAgent-researcher` ±0행 검증)
| 파일 경로 | 실측 라인 | 현행 역할 및 변경 요약 |
| :--- | :--- | :--- |
| `packages/extension/components/layer-3d/Scene3DStage.tsx` | `:36-41`, `:140-141`, `:145-156`, `:157-165`, `:191`, `:192-209` (`:193-198`), `:211-259`, `:263-286` | `KIND_STYLE` 단색 박스(`:36-41`), `perspective: '1200px'`(`:140-141`), `data-scene-backdrop`(`backgroundSize: cover`, `opacity: 0.45`, scene-root 밖 형제 `:145-156`), `data-scene-root` `preserve-3d`(`:157-165`), `onClick` 선택(`:191`), 노드별 `<button>` absolute+`translateZ`(`:193-198`), 라벨·배지(`:211-259`), `BillboardLabel`(`:263-286`). T-01에서 배경을 `scene-root` 안 `z=0`으로 이동, T-02에서 단일 `sandbox=""` iframe Stage + 투명 히트박스 층 + LOD 적용. |
| `packages/extension/entrypoints/sidepanel/App.tsx` | `:401-421`, `:502-521`, `:523-528`, `:723-730`, `:960-1007` (`:987-990`, `:993-998`), `:1009-1058` (`:1034`), `:1209-1294` (`:1210`, `:1233-1244`), `:1265-1270`, `:1271-1273` | 3D 컨트롤러·`CAPTURE_3D_SNAPSHOT`(`:401-421`), `sendHighlight2D`(`:502-521`), `select3DNodeById`(`:523-528`), `SNAPSHOT_3D_RESULT` 수신(`:723-730`), `handle3DEdit` 중심 좌표 재 hit-test(`:960-1007`, `:987-990`, `:993-998`), `handleOpenOverlay`/`TOGGLE_OVERLAY_MODE`(`:1009-1058`, `:1034`), 3D 섹션(`:1209-1294`; intent 표기 `:1210`은 `aria-label="3D 레이어 뷰"` 행으로 보정), `onRotate`(`:1265-1270`, `delta * 0.3`; intent 표기 `:1264-1269` 보정), `onZoom`(`:1271-1273`, `0.4~2.5` clamp; intent 표기 `:1270-1272` 보정). 직접 통신·단축키·`snapshot-node` 편집 연동(LRU 축출 재수집 폴백 포함) 반영. |
| `packages/extension/lib/overlay/overlay-stage.ts` | `:67`, `:158-174` (`:160-164`, `:174`), `:176-185`, `:213-323`, `:339-340` | `createOverlayStage`(`:67`), 배경 블록 전체(`:158-174`, `data-overlay-backdrop` `:160-164`, `body.append(backdrop)` `:174`; intent 표기 `:159-168` 보정), `data-overlay-scene`(`:176-185`, 현재 `zoom`/`pan`/`extraRotation` 미연결), `div[role="button"]` 박스+라벨(`:213-323`), `position: 'fixed'`/`inset: '0'`(`:339-340`). T-01 배경 동기화·T-02 단일 iframe Stage(CSP 차단 폴백 포함) 및 카메라 단축키/변환 연결. |
| `packages/extension/components/layer-3d/CameraControls.tsx` | `:62-86`, `:88-90` | 드래그 회전/Shift 팬(`:62-86`), 휠 줌(`:88-90`). `F`/더블클릭/`0`/`Front` 단축키 및 입력 필드 포커스 비활성 가드, 드래그 중 LOD 상태 콜백 추가. |
| `packages/extension/lib/layer-3d/scene-math.ts` | `:11-15`, `:17`, `:24` | `CAMERA_PRESETS`(`isometric-45`: `{55,-45}`, `top-down-2d`: `{0,0}`, `side-explode`: `{75,-15}`), `EXPLODE_GAP_RANGE = [0, 60] as const`(`:17`), `translateZOf = (depth, explodeGap) => depth * explodeGap`(`:24`). |
| `packages/extension/lib/layer-3d/view-state.ts` | `:9-18` | `DEFAULT_3D_VIEW_STATE`(`explodeGap: 24`, `containerMode: 'sidepanel'`, `depthRange: [0, 40]`, `wrapperFilter: 'collapsed'`, `autoRecaptureOnEdit: true`, `showOffscreenNodes: false`). |
| `packages/extension/lib/layer-3d/snapshot.ts` | `:16`, `:17`, `:18`, `:19`, `:324-375` | `SUBTREE_MIN_DEPTH = 10 as const`(`:16`), `SUBTREE_MAX_DEPTH = 40 as const`(`:17`), `FULL_PAGE_MAX_NODES = 250 as const`(`:18`), `FULL_PAGE_MAX_DEPTH = 40 as const`(`:19`), `buildLayer3DSnapshot`(`:324-375`). |
| `packages/extension/lib/layer-3d/capture-sequence.ts` | `:26-27`, `:69` | quota 실패 분류(`quota`/`max_capture_visible_tab`, `:26-27`), `RECAPTURE_DEBOUNCE_MS = 500 as const`(`:69`). 복제 경로 성공 시 `captureVisibleTab` 미호출(폴백 전용) 분기 반영. |
| `packages/extension/lib/main-world/snapshot-3d.ts` | `:55-67`, `:77-89`, `:91-119`, `:390-444` | `WeakMap<FiberLike, string>` 기반 `layer-${nodeIdSequence}` 발급(`:55-67`), `elementOfFiber`·`getBoundingClientRect()`·`display === 'contents'`(`:77-89`, `:91-119`), `subtree-focus`/`full-page`(`:390-444`). 자기 박스 전용 복제 DOM 직렬화·스타일 테이블·React 버전 감지(18.2 미만 폴백)·`snapshot-node` 바인딩 추가. |
| `packages/extension/lib/main-world/fiber-tree.ts` & `lib/fiber/find-fiber.ts` | `fiber-tree.ts:156-170`, `find-fiber.ts:35` | `hostRootsOf(doc, maxElements = 5000)`, `MAX_TRAVERSAL = 20_000`, `FIBER_KEY_PREFIXES = ['__reactFiber$', '__reactInternalInstance$'] as const`. React 16.8~18.1 기존 Fiber 수집 폴백 경로 유지. |
| `packages/extension/lib/main-world/install.ts` | `:88-107` | MAIN world 메시지 수신 및 3D 스냅샷 응답 디스패치. |
| `packages/extension/entrypoints/content.ts` & `lib/messages/install-content.ts` | `content.ts:49-50`, `install-content.ts:338-366`, `:379`, `:591-605`, `:633-679` (`:632-680`, `:659-665`, `:667-671`, `:674-678`) | 콘텐츠 스크립트 메시지 수신·중계 및 `TOGGLE_OVERLAY_MODE` 등록 전체(`:633-679`; intent 표기 `:633-660` 보정). 확장 페이지 직접 통신(`browser.tabs.sendMessage` / `onConnect` Port) 및 `snapshot-node` 편집 요청 전달 추가. |
| `packages/extension/entrypoints/background.ts`, `lib/background/message-router.ts`, `lib/messages/background-router.ts` | `background.ts:28-31` (`:66-74`), `lib/background/message-router.ts:137-148` (`:144`, `:163-164`), `lib/messages/background-router.ts:59`, `:64`, `:74`, `:227-246`, `:249-267` | `browser.tabs.captureVisibleTab(..., { format: 'png' })`(`background.ts:28-31`; intent 표기 `:28-30` 보정), `handleCapture`(`:137-148`), `CAPTURE_VISIBLE_TAB`(`:163-164`). 폴백 캡처 전용 경로로 유지. |
| `packages/shared/src/schemas/layer-3d.ts` & `index.ts` | `layer-3d.ts:1-68`, `index.ts:116-127` | 기존 `Layer3D*` 스키마 ↔ `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md §6.1.7` 1:1 일치. 신규 복제 DOM 페이로드는 `packages/extension` 내부 확장 타입+파서로 처리하고 `Front` 프리셋도 기존 `top-down-2d` 매핑 확정(§10)으로 `packages/shared` 무변경 유지. |
| `packages/extension/wxt.config.ts` & `THIRD_PARTY_NOTICES.md` | `wxt.config.ts:11-12`, `THIRD_PARTY_NOTICES.md` (54줄) | 현행 권한 `['sidePanel', 'activeTab', 'debugger', 'storage']`·`host_permissions: [...LOCAL_MATCHES]` 유지(신규 권한 추가 없음). `THIRD_PARTY_NOTICES.md`에 `react-anatomy` MIT 고지 섹션 추가. |

### 3.2 신규 모듈 (예정, `packages/extension` 내부)
- `packages/extension/lib/main-world/dom-clone-snapshot.ts`: 요소별 **자기 박스(자기 페인트) 전용** computed-style diff 직렬화(하위 컴포넌트 트리 중복 복제 금지), 스타일 문자열 테이블 중복 제거, 투명 래퍼 판별, React 버전 판별(18.2 미만 폴백).
- `packages/extension/lib/layer-3d/dom-sanitizer.ts`: allowlist 기반 DOM 정제(`srcset`·`<picture><source>`·`<link>`·SVG `<image href>`/`xlink:href` 포함, `referrerpolicy=no-referrer`·`crossorigin` 처리) + 민감정보 마스킹 + 비신뢰 입력 파서(타입·길이·개수 상한 검증). `INT-20261206-145500` §4 FR-2 퍼징 대상 등록(D-12).
- `packages/extension/lib/layer-3d/stage-srcdoc.ts`: 단일 `sandbox=""` iframe Stage용 `srcdoc` HTML + 동적 `<meta CSP>`(`img-src <targetOrigin> data:`) + 층별 타이트 `rect`·`contain: paint`·`translateZ` 스타일 조립기(SidePanel·Overlay 공유). `srcdoc` 직렬화 유일 진입점으로 `INT-20261206-145500` §4 FR-4 `innerHTML` 정적 가드 예외 경로에 등록(D-12).
- `packages/extension/lib/layer-3d/direct-transport.ts`: 확장 페이지 ↔ content script 직접 통신(`browser.tabs.sendMessage(tabId, msg, { frameId: 0 })` 기본, 대용량 시 `browser.tabs.connect` Port 확장 가능) 래퍼.

## 4. 기능 요구사항 (FR-n)
- **FR-01 (배경 층 회전 동기화 — T-01, D-07)**: `Scene3DStage.tsx`와 `overlay-stage.ts` 모두 `baseScreenshotDataUrl` 배경을 `scene-root` 내부 `z=0` 평면(`translateZ(0px)`)으로 배치해 카메라 회전·줌·팬 변환 시 모든 컴포넌트 층과 동일한 좌표계로 함께 회전하게 한다(어긋남 0). `overlay-stage.ts:176-185`의 `data-overlay-scene`에 `zoom`·`pan`·`extraRotation` 변환을 연결한다.
- **FR-02 (computed-style DOM 복제 스냅샷 수집 — T-02, D-03, D-04, D-11, D-12)**: `lib/main-world/`에서 `maxNodes 250`·`maxDepth 40` 제한 내에서 각 층 요소의 복제 DOM 스냅샷을 수집한다.
  - **층별 자기 박스 전용 복제(D-12)**: 각 층 평면은 자기 박스(자기 페인트: 자신의 배경·테두리·직접 텍스트 노드 등)만 복제하고 자식 컴포넌트/자식 층 요소는 해당 자식 층에서 렌더한다 — 하위 트리 전체 중복 복제 금지(노드 수 `O(n×depth)` 폭증 방지).
  - 태그별 기본값과 다른 computed-style 속성만 직렬화하고, 반복 스타일 문자열은 스타일 테이블(인덱스 참조)로 중복 제거한다.
  - 배경·테두리·텍스트가 없는 투명 래퍼 노드는 복제 DOM 생성을 생략하고 경량 박스 메타만 유지한다.
  - React 버전이 `18.2` 미만(`16.8~18.1`)이거나 비-React 페이지인 경우 기존 Fiber 수집 경로(`lib/main-world/fiber-tree.ts`, `snapshot-3d.ts`) + `captureVisibleTab` 베이스 폴백으로 무크래시 전환한다.
- **FR-03 (allowlist 정제 및 민감정보 마스킹 — T-02, D-10, D-12)**: 수집된 복제 DOM 데이터는 UI 렌더 전 extension 내부 파서(비신뢰 입력 타입·길이·개수 상한 검증)와 allowlist 정제기를 반드시 통과한다.
  - 차단·정제 대상: `<script>`, 인라인 이벤트 핸들러(`on*`), `iframe`, `javascript:` URL, `<base>`, `<meta http-equiv=refresh>`, `<form action>`, SVG `<foreignObject>`·`<animate href>`·`<image href>`/`xlink:href`, `<link>`, `<picture><source>`, `srcset` 속성, 중첩 `srcdoc`, CSS `@import`·`url()`(허용된 `<targetOrigin>`/`data:` 이미지 속성 외).
  - 대상 origin 이미지 쿠키 동반 리스크 완화(D-12): `img-src <targetOrigin>`으로 허용된 `<img>` 요청에 대상 origin 쿠키가 동반될 수 있으므로 `referrerpolicy="no-referrer"` 및 `crossorigin="anonymous"` 속성 부여(또는 미지원·CORS 실패 시 영향 검토)를 정제 단계에서 일관 적용한다.
  - 민감정보 마스킹: `input[type=password]`, `input`/`textarea` 입력값, `contenteditable` 텍스트, `<select>` 선택값을 마스킹(예: `••••`)하고 모든 `data-*` 속성을 제거한다.
- **FR-04 (단일 `sandbox=""` iframe Stage 격리 렌더 및 정적 가드 정합 — T-02, D-10, D-12)**: SidePanel(`Scene3DStage.tsx`)과 Overlay(`overlay-stage.ts`)는 노드별 개별 iframe이 아닌 **단일 `sandbox=""`(`allow-scripts`·`allow-same-origin` 모두 없음) iframe Stage** 1개에 `srcdoc`로 전체 Exploded DOM 트리를 배치한다.
  - `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src <targetOrigin> data:; font-src 'none'">`을 동적 삽입하되, `<targetOrigin>`은 현재 대상 탭 URL에서 검증 추출한 정확한 origin 1개(예: `http://localhost:5173`)만 허용하고 와일드카드(`localhost:*`·`127.0.0.1:*`)를 금지한다.
  - iframe은 `pointer-events: none` 표시 전용으로 두고, 클릭/hover/더블클릭 이벤트는 부모(확장/오버레이)의 투명 히트박스 층에서 수신한다.
  - **정적 가드·퍼징 정합(D-12)**: `srcdoc` HTML 문자열 조립·직렬화는 단일 정제·직렬화 함수(`packages/extension/lib/layer-3d/stage-srcdoc.ts`·`dom-sanitizer.ts`)로만 수행하고, `INT-20261206-145500` `spec.md §4 FR-4`·`§6.2` `innerHTML` 금지 가드의 명시적 예외 경로 및 `§4 FR-2` 퍼징 대상(allowlist 정제 함수)에 등록한다.
- **FR-05 (GPU 합성·LOD 최적화 및 캡처 정책 — T-02, D-06, D-11)**:
  - 각 층 컨테이너에 `contain: paint`를 적용하고 크기를 뷰포트 전체가 아닌 요소 `rect` 크기로 타이트하게 제한한다.
  - 화면 밖(`showOffscreenNodes: false`) 또는 접힌 래퍼(`wrapperFilter: 'collapsed'`) 노드는 복제 DOM·GPU 레이어에서 제외한다.
  - 카메라 드래그 회전/팬 중에는 복제 DOM 내용을 숨기고 경량 박스만 표시(LOD)하며, 드래그 종료 시 복제 층을 복원한다.
  - 캡처 시점은 3D 뷰 활성화 및 명시적 새로고침으로 최소화하고(`RECAPTURE_DEBOUNCE_MS = 500` 유지/긴 throttle), 복제 경로 성공 시 `captureVisibleTab`을 호출하지 않는다(실패·비-React 폴백 전용).
- **FR-06 (카메라 단축키 및 상호작용 — T-02, D-08, §10 확정)**:
  - `F` 키 또는 층 더블클릭: 선택된(또는 더블클릭한) 노드를 루트로 Subtree Focus 전환.
  - `0` 키: 카메라 회전·줌·팬을 기본 뷰 상태로 리셋.
  - `Front` 버튼/단축 동작: 기존 `CameraPresetSchema`의 `top-down-2d`({0, 0}) + 회전/팬 리셋으로 매핑해 정면 카메라 전환(`packages/shared`·`core-contract` 무변경 유지, §10 확정).
  - `<input>`, `<textarea>`, `<select>`, `[contenteditable="true"]` 포커스 시 단축키를 비활성화한다.
  - 기존 드래그 회전(`delta * 0.3`), Shift 팬, 휠 줌(`0.4~2.5` clamp), `explodeGap`(`0..60`, 기본 `24`) 조절, 래퍼 접기, 2D 프리뷰 연동(`INT-20261204-014557` D-12)을 유지한다.
- **FR-07 (SidePanel·Overlay 동일 표시 및 직접 통신 — T-02, D-05, D-11)**:
  - `lib/layer-3d/` 공통 모듈을 통해 SidePanel과 Overlay가 동일한 복제 층·변환·단축키를 제공한다.
  - Overlay 모드에서 대상 페이지 CSP(`frame-src`)가 `sandbox=""` iframe을 차단하면 이를 감지해 기존 색 박스 또는 SidePanel 열기 안내로 안전 폴백한다.
  - SidePanel/별도 창에서 `browser.tabs.sendMessage(tabId, msg, { frameId: 0 })`(초과 시 `browser.tabs.connect` Port 확장 가능)로 content script와 직접 통신해 Background SW 3중 직렬화·메모리 피크를 우회한다(`captureVisibleTab` 폴백만 SW 경유 유지).
- **FR-08 (3D 층 선택→편집 대상 정확 전달 및 LRU 축출 폴백 — T-03, D-09, D-12)**:
  - `INT-20261206-011009` T-01의 `LayerSelection` 판별 유니언을 `'snapshot-node'`로 확장(`ResolveLayerTargetInput`)하고, 3D 스냅샷 노드 ID(`layer-${nodeIdSequence}`)를 MAIN world 대상 요소 참조(`WeakMap` 또는 요소 매핑 테이블)에 바인딩한다.
  - `Scene3DStage.tsx:191` 클릭 및 `App.tsx:960-1007` `handle3DEdit`에서 `node.rect` 중심 좌표 재 hit-test(`App.tsx:987-990`)를 제거하고 `'snapshot-node'` 비좌표 식별자로 2D 하이라이트와 `EDIT_CONTEXT_REQUEST` 편집 대상을 정확히 해당 층에 전달한다.
  - **pick LRU(20건) 축출 재수집 폴백(D-12)**: `INT-20261206-011009`의 pick LRU(20건) 축출 또는 DOM unmount로 `snapshot-node` 바인딩 대상이 사라진 경우, 조용한 좌표 재 hit-test로 다른 층을 오적중하지 않고 `SNAPSHOT_NODE_EVICTED`(초안) 오류를 반환하며, UI는 3D 스냅샷 재수집을 트리거(또는 재수집 안내 배너 표시)해 최신 바인딩을 복구한다.
- **FR-09 (라이선스 고지 — D-04)**: `THIRD_PARTY_NOTICES.md`에 `react-anatomy`(MIT, 커밋 `6738e2c`) 차용 내역과 원본 copyright 문구를 보존해 기록한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (성능 예산)**:
  - 스냅샷 생성(MAIN world 수집 + 자기 박스 전용 computed-style diff + 스타일 테이블 직렬화): **≤ 200ms** (`maxNodes 250`, `maxDepth 40` 기준). 층별 자기 박스만 복제해 하위 트리 중복 복제로 인한 `O(n×depth)` 노드 폭증을 원천 차단한다(D-12).
  - 스냅샷 메시지 페이로드: **≤ 1MB 권장, 최대 2MB 상한**(상한 초과 시 스타일/하위 텍스트 절단 또는 경량 박스 폴백).
  - 카메라 조작(드래그 회전·Shift 팬·휠 줌, LOD 활성): **≥ 55fps**.
  - 재캡처 디바운스: `RECAPTURE_DEBOUNCE_MS = 500` (`500ms`, `capture-sequence.ts:69`) 유지 및 3D 뷰 활성화/명시적 새로고침 중심 캡처.
- **NFR-02 (보안·격리·비신뢰 입력)**:
  - `sandbox=""`(`allow-scripts`·`allow-same-origin` 모두 미부여) + `srcdoc` + 엄격 `<meta CSP>`(`default-src 'none'; style-src 'unsafe-inline'; img-src <targetOrigin> data:; font-src 'none'`) 단일 정책 준수.
  - `img-src`에 와일드카드(`http://localhost:*`·`http://127.0.0.1:*`) 및 외부 origin 금지 — 현재 대상 탭의 정확한 origin 1개 + `data:`만 허용하며, `srcset`·`<picture><source>`·`<link>`·SVG `<image href>`/`xlink:href`를 allowlist 정제 대상에 포함하고 대상 origin 이미지 요청의 `referrerpolicy=no-referrer`·`crossorigin` 처리를 적용/검토한다(D-12).
  - `srcdoc` HTML 직렬화는 단일 정제·직렬화 함수로만 수행해 `INT-20261206-145500` 정적 가드 예외 경로·퍼징 대상과 정합한다(D-12).
  - MAIN world에서 전달되는 모든 신규 스냅샷 필드는 비신뢰 입력으로 취급해 extension 내부 파서에서 타입·문자열 길이·노드/속성 개수 상한을 강제 검증(`INT-20261206-011009` D-04 Q2 정합).
- **NFR-03 (개인정보·메모리 전용 보관)**:
  - 복제 DOM·스크린샷 데이터는 메모리 전용으로 보관(`chrome.storage` / `localStorage` 저장 금지), 탭·창 종료 시 즉시 폐기, 데몬·MCP 큐 페이로드에서 완전 제외.
  - 원본 페이지 DOM에 `preserve-3d` 직접 적용 금지.
- **NFR-04 (호환성·폴백)**:
  - CSSPicker 지원 범위 `16.8~19+` 유지: React DOM `18.2~19.3`에서 차용 복제 로직 정상 동작, `16.8~18.1` 및 비-React 페이지에서 기존 `lib/main-world/` Fiber 수집 + `captureVisibleTab` 폴백으로 크래시 0건.
  - Chrome MV3(WXT `^0.21.5`), Node `>=22.12`, `pnpm@10.26.1`, `typescript ^6.0.3`, `react ^19.3.1`, `vitest ^5.1.2`, `@playwright/test 1.65.2`, `oxlint ^1.96.0`, `oxfmt ^0.81.0`, `happy-dom ^21.0.4` 환경(macOS zsh, `/Users/dev-juhee/dev-Joy/CSSPicker`).
  - 참고 레퍼런스 요구 환경(react-anatomy: Chrome/Firefox `140+`·React DOM `18.2~19.3`)과의 차이를 폴백 경로로 흡수.
- **NFR-05 (코드·문서 규약)**:
  - 모든 텍스트 파일 UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기.
  - `AGENTS.md §4` 준수: `enum`/`namespace` 대신 `as const` 유니언, `import type`, named export(WXT entrypoint 예외), `extension`에서 Node 내장 모듈 import 금지, `packages/shared` 변경 시 `INT-20261204-014556` spec §6 선갱신.

## 6. 인터페이스 · 데이터 스키마

### 6.1 확정(기존 계약 유지)
- `@csspicker/shared` (`packages/shared/src/schemas/layer-3d.ts:1-68`, `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md §6.1.7`):
  - `CameraPresetSchema`: `z.enum(['isometric-45', 'top-down-2d', 'side-explode'])` — `Front` 정면 카메라는 기존 `top-down-2d`({0, 0}) + 회전/팬 리셋 매핑으로 처리 확정(§10 답변), `packages/shared`·`core-contract` 무변경 유지.
  - `Layer3DNode`, `Layer3DSnapshot`, `Layer3DViewState` 기존 필드 그대로 유지.
- `INT-20261206-011009` (`docs/intent/planned/INT-20261206-011009-pick-layer-cycling/spec.md §1 D-02, §4 FR-12, §6.1, §6.3`):
  - 현행 `LAYER_SELECTION_SOURCES = ['chain', 'stack'] as const`, `ResolveLayerTargetInput = { selection: LayerSelection; point?: { x: number; y: number } }`, MAIN/ISOLATED `pickId` 저장소 LRU 20건 상한.

### 6.2 초안(extension 내부 확장 타입 — `packages/extension` 전용)
```ts
// packages/extension/lib/layer-3d/dom-clone-types.ts (초안)
export const CLONE_NODE_KINDS = ['element', 'text'] as const;

export type SanitizedCloneNode =
  | { readonly kind: 'text'; readonly text: string }
  | {
      readonly kind: 'element';
      readonly tag: string; // allowlist 태그만 허용 (자기 박스·자기 페인트 한정, D-12)
      readonly styleIdx: number; // styleTable 인덱스
      readonly attrs?: Readonly<Record<string, string>>; // allowlist 속성(예: src, alt, role, referrerpolicy, crossorigin)
      readonly children?: readonly SanitizedCloneNode[]; // 직접 텍스트/자기 인라인 페인트 한정(자식 컴포넌트 층 중복 복제 금지)
    };

export interface Layer3DPlaneClonePayload {
  readonly nodeId: string; // Layer3DNode.nodeId와 1:1 매칭
  readonly width: number;  // 요소 rect.width (타이트 제한)
  readonly height: number; // 요소 rect.height (타이트 제한)
  readonly skippedReason?: 'transparent-wrapper' | 'offscreen' | 'collapsed' | 'budget-exceeded';
  readonly root?: SanitizedCloneNode;
}

export interface Layer3DCloneBundle {
  readonly schemaVersion: 1;
  readonly targetOrigin: string; // 현재 대상 탭의 정확한 origin 1개 (검증 필수)
  readonly styleTable: readonly string[]; // 중복 제거된 inline style 문자열 테이블
  readonly planes: readonly Layer3DPlaneClonePayload[];
  readonly byteLength: number; // ≤ 2 * 1024 * 1024 (2MB 상한)
  readonly captureMs: number;
  readonly fallbackReason?: 'react-version-below-18.2' | 'non-react' | 'budget-exceeded' | 'clone-error';
}
```
- **비신뢰 입력 파서 상한(초안)**: `styleTable.length <= 2000`, 단일 스타일 문자열 `<= 4096`자, `planes.length <= 250`, 평면당 복제 DOM 하위 노드 상한 `<= 120`개(자기 박스·직접 텍스트 위주), 트리 깊이 `<= 16`, 전체 페이로드 `<= 2MB` (`2 * 1024 * 1024` bytes). 상한 초과 시 초과 노드만 경량 박스로 강등하거나 번들 전체를 폴백 처리.
- **비좌표 선택자 확장 및 LRU 축출 폴백(초안, T-03, D-09, D-12)**:
  ```ts
  // INT-20261206-011009 LayerSelection 확장
  export type SnapshotNodeSelection = {
    readonly source: 'snapshot-node';
    readonly snapshotId: string;
    readonly nodeId: string;
  };

  export type SnapshotNodeResolveErrorCode =
    | 'SNAPSHOT_NODE_EVICTED'   // INT-20261206-011009 pick LRU(20건) 축출 또는 스냅샷 만료
    | 'SNAPSHOT_NODE_UNMOUNTED'; // 대상 요소 DOM 제거
  ```
- **직접 통신 메시지(초안, D-11)**:
  - SidePanel/별도 창 → content script(`browser.tabs.sendMessage(tabId, { type: 'DIRECT_CAPTURE_3D_CLONE', ... }, { frameId: 0 })`), 페이로드 > 1MB 측정 시 `browser.tabs.connect(tabId, { name: 'csspicker-3d-clone', frameId: 0 })` Port 스트림 전환.

## 7. 예외 · 엣지 케이스
- **E-01 (React 16.8~18.1 및 비-React 페이지)**: react-anatomy 차용 경로(18.2~19.3 대상) 실행 전 React 버전을 감지해 18.2 미만 또는 React 미감지 시 기존 `lib/main-world/fiber-tree.ts`·`snapshot-3d.ts` + `captureVisibleTab` 베이스 레이어 폴백으로 무크래시 동작.
- **E-02 (Overlay 모드 대상 페이지 CSP `frame-src` 차단)**: 대상 페이지가 `frame-src 'none'` 등으로 `sandbox=""` iframe 생성/로드를 차단할 경우(로드 타임아웃 또는 오류 이벤트 감지), 즉시 기존 색 박스 렌더 또는 SidePanel 열기 안내 배너로 폴백.
- **E-03 (페이로드 2MB 상한 또는 200ms 생성 시간 초과)**: 수집 루프에서 경과 시간/누적 바이트를 감시해 상한 근접 시 남은 비중요/하위 노드를 `skippedReason: 'budget-exceeded'` 경량 박스로 강등해 2MB 상한을 절대 초과하지 않음.
- **E-04 (악성/위조 MAIN world 페이로드 및 이미지 쿠키 리스크)**: 페이지 스크립트가 `<script>`, `onload`, `javascript:`, `srcset`, `<picture><source>`, `<link>`, SVG `<image href>`/`xlink:href`, `url(https://evil.test/...)`, `http://localhost:9999/secret`, 초대형 배열(10만 노드)을 주입해도 extension 내부 파서·allowlist 정제기·`sandbox=""` + `<meta CSP>` 다층 방어에서 모두 무력화. 허용된 `<targetOrigin>` 이미지에는 `referrerpolicy="no-referrer"`·`crossorigin` 처리로 불필요한 쿠키·리퍼러 노출을 완화(D-12).
- **E-05 (민감정보 포함 폼 컴포넌트)**: `input[type=password]`, 일반 `input`/`textarea`, `contenteditable`, `<select>`, `data-*` 속성이 복제 DOM에 평문으로 노출되지 않고 마스킹/제거됨.
- **E-06 (복제 렌더 한계 요소)**: react-anatomy README 명시 한계인 pseudo-elements(`::before`/`::after`), `<video>`, cross-origin fonts, `<canvas>`는 시각적 차이가 발생할 수 있음을 허용하며, 웹폰트는 `font-src 'none'`으로 차단해 시스템 폰트 폴백으로 안정 렌더.
- **E-07 (`captureVisibleTab` quota 초과)**: 복제 경로 성공 시 `captureVisibleTab`을 호출하지 않아 quota 소진을 방지하고, 폴백 경로에서 quota 오류(`capture-sequence.ts:26-27`) 발생 시 기존 quota 오류 분류·안내 동작을 유지.
- **E-08 (입력 필드 포커스 중 단축키 입력)**: SidePanel/Overlay 내 검색창·스타일 편집 입력 필드에 포커스가 있을 때 `F`/`0` 키 입력이 카메라 단축키로 가로채이지 않음.
- **E-09 (뷰포트 밖·가려진 층 선택/편집)**: 3D에서 선택한 층이 2D 뷰포트 밖에 있거나 다른 요소에 가려져 `elementsFromPoint`로 적중 불가하더라도, `snapshot-node` 바인딩을 통해 정확한 대상 요소를 `EDIT_CONTEXT_REQUEST`로 전달. 만약 캡처 이후 DOM에서 제거(unmount)된 노드라면 `SNAPSHOT_NODE_UNMOUNTED` 안내 메시지 표시 후 재캡처를 유도.
- **E-10 (탭/창 종료 시 메모리 정리)**: SidePanel·Overlay 종료 또는 대상 탭 이탈 시 복제 DOM 번들과 `srcdoc` 문자열, MAIN world 노드 참조를 즉시 해제(메모리 전용, `storage` 미저장).
- **E-11 (`INT-20261206-011009` pick LRU(20건) 축출로 `snapshot-node` 바인딩 소실 — D-12)**: 20회 이상 추가 Pick 등으로 `snapshot-node` 바인딩 대상이 LRU에서 축출된 경우, 좌표 재 hit-test로 조용히 다른 층을 선택하지 않고 `SNAPSHOT_NODE_EVICTED` 오류를 반환한다. UI는 3D 스냅샷 재수집을 자동 요청하거나 재수집 안내 배너를 표시해 최신 바인딩으로 복구한다.

## 8. 수용 기준 (AC-n)
> 검증은 `INT-20261204-014558` Fixture E2E 페이지(`examples/vite-react18-mui-v5`, `examples/vite-react19-shadcn-tw4`, `examples/next16-react19-antd5`, `examples/monorepo-pnpm-app`) 및 단위/통합 테스트로 수행한다.

- **AC-01 (층별 실제 컴포넌트 렌더)**: 각 3D 층 평면에 원본 컴포넌트의 텍스트·배경색·테두리가 실제 복제 DOM으로 표시된다(단순 색 박스+라벨 전용 아님). 각 층 평면은 자기 박스(자기 페인트)만 복제하며 자식 층 하위 트리를 중복 복제하지 않는다.
- **AC-02 (배경·층 회전 동기화)**: 카메라 회전·줌·팬 조작 시 `z=0` 배경 층과 모든 컴포넌트 층이 함께 회전하며 좌표 어긋남이 0이다.
- **AC-03 (카메라 단축키)**: `F` 및 층 더블클릭으로 Subtree Focus 전환, `0`으로 뷰 리셋, `Front`로 정면 카메라(`top-down-2d`({0, 0}) + 회전/팬 리셋) 전환이 동작하며, 입력 필드 포커스 시 단축키가 비활성화된다.
- **AC-04 (SidePanel·Overlay 동일 표시 및 CSP 폴백)**: SidePanel과 Overlay 모드에서 동일한 복제 컴포넌트 층·회전·단축키가 동작하며, Overlay에서 대상 페이지 CSP(`frame-src`) 차단 시 크래시 없이 기존 색 박스/SidePanel 안내로 폴백한다.
- **AC-05 (3D 선택→편집 대상 정확도 및 LRU 축출 폴백)**: 3D에서 층을 클릭하거나 편집을 시작할 때 2D 하이라이트와 편집 대상이 정확히 해당 층으로 전달되며 `node.rect` 중심 좌표 재 hit-test 오적중이 0건이다. `INT-20261206-011009` pick LRU(20건) 축출 시에도 좌표 오적중 없이 `SNAPSHOT_NODE_EVICTED` 재수집 폴백이 동작한다.
- **AC-06 (다층 중첩 식별·선택)**: Fixture 페이지의 5~10단 중첩 UI에서 3D 뷰를 통해 목표 층을 시각적으로 식별하고 정확히 선택할 수 있다.
- **AC-07 (보안 격리·정제·마스킹·정적 가드 정합)**: 단일 `sandbox=""` iframe Stage + `<meta CSP>`(`img-src <targetOrigin> data:`, `font-src 'none'`)가 적용되고, 주입된 `<script>`/`on*`/`javascript:`/`srcset`/`<picture><source>`/`<link>`/SVG `<image href>`/`xlink:href`/외부 URL/`localhost` 타 포트 이미지가 차단되며, `password`/`input`/`textarea`/`contenteditable`/`<select>`/`data-*` 민감정보가 마스킹·제거되고 허용 이미지에 `referrerpolicy=no-referrer`·`crossorigin` 처리가 적용된다. `srcdoc` 직렬화는 단일 정제·직렬화 함수로만 수행되어 `INT-20261206-145500` 정적 가드 예외·퍼징 대상과 정합한다.
- **AC-08 (성능·폴백·라이선스)**: `maxNodes 250`·`maxDepth 40` 기준 스냅샷 생성 ≤ 200ms, 페이로드 ≤ 1MB 권장(최대 2MB 상한), 카메라 조작 ≥ 55fps(LOD 활성), 복제 성공 시 `captureVisibleTab` 미호출, React 16.8~18.1 폴백 무크래시, `THIRD_PARTY_NOTICES.md` MIT 원본 copyright 고지 반영.

## 9. 가정과 리스크

### 9.1 확정 결정 요약 (D-01 ~ D-12)
- **D-01**: 실제 컴포넌트 층 렌더(본 intent)와 별도 창 컨테이너(`INT-20261206-005147`) 분리(폐기: 단일 intent 묶음).
- **D-02**: `react-anatomy`(MIT, 커밋 `6738e2c`)를 레퍼런스로 `INT-20261204-014557` 순수 CSS 3D 계약 위에 적층(폐기: Three.js WebGL 재작성).
- **D-03**: computed-style DOM 복제 기본안(폐기: 스크린샷 rect 크롭 텍스처, 현행 색 박스 유지).
- **D-04**: `react-anatomy` 필요 로직만 차용·개조 + `THIRD_PARTY_NOTICES.md` MIT 고지(폐기: 전면 자체 구현).
- **D-05**: SidePanel(`Scene3DStage.tsx`) + Overlay(`overlay-stage.ts`) 양쪽 동일 적용, 공통 로직 `lib/layer-3d` 추출(폐기: SidePanel만 적용).
- **D-06**: `INT-20261204-014557` D-11 `captureVisibleTab` 베이스 레이어(`z=0`)는 폴백으로 유지(폐기: 삭제).
- **D-07**: 배경 회전 버그를 선행 태스크(T-01)로 분리(폐기: 복제 층과 일괄 처리).
- **D-08**: `F`/더블클릭/`0`/`Front` 카메라 단축키 포함(폐기: 범위 밖 유지). `Front`는 기존 `top-down-2d`({0, 0}) + 회전/팬 리셋 매핑 확정(§10 답변, `packages/shared` 무변경).
- **D-09**: `INT-20261206-011009`(C) T-01 비좌표 식별자(`snapshot-node`) 재사용(폐기: 3D 단독 선택 UX·중심 좌표 재 hit-test).
- **D-10**: 단일 `sandbox=""` iframe Stage + `srcdoc` + 동적 `<meta CSP>`(`img-src <targetOrigin> data:`) + allowlist 정제 + `pointer-events: none` + 부모 투명 히트박스(폐기: 노드별 개별 iframe 최대 250개, `localhost:*` 와일드카드, 직접 `innerHTML`, blocklist 정제).
- **D-11**: 태그별 기본값 diff 직렬화 + 스타일 문자열 테이블 중복 제거 + 활성화/명시 새로고침 캡처 + `chrome.tabs.sendMessage`/`connect` 직접 통신 우선 검토(폐기: 전체 computed style 덤프, dirty 증분 재복제, SW 필수 중계).
- **D-12**: 교차 검토 보강 — allowlist 정제 대상에 `srcset`·`<picture><source>`·`<link>`·SVG `<image href>`/`xlink:href` 명시 및 대상 origin 이미지 쿠키 동반 리스크(`referrerpolicy=no-referrer`·`crossorigin` 검토), 층별 자기 박스만 복제(하위 트리 중복 복제 금지), `INT-20261206-011009` pick LRU(20건) 축출 시 `snapshot-node` 재수집 폴백 정의, `INT-20261206-145500` `innerHTML` 가드 예외 경로(단일 정제·직렬화 함수)·퍼징 대상 등록(폐기: 기존 D-10 차단 목록만 유지, 층마다 하위 트리 전체 복제).

### 9.2 주요 리스크 및 완화
- **R-01 (T-03 외부 선행 의존)**: T-03은 `INT-20261206-011009` T-01(`LayerSelection` 비좌표 식별자 계약)에 의존한다. T-01/T-02를 먼저 완결해 독립 가치를 확보하고, T-03은 선행 완료 후 통합한다.
- **R-02 (Overlay CSP 차단)**: 대상 페이지 `frame-src` 정책에 따라 Overlay iframe이 차단될 수 있다 → 로드 감지 및 기존 색 박스/SidePanel 안내 폴백(E-02)으로 완화.
- **R-03 (대형 페이지 200ms/2MB/55fps 예산 초과)**: 층별 자기 박스 전용 복제(D-12) + 투명 래퍼 생략 + 스타일 테이블 중복 제거 + `contain: paint` + 타이트 `rect` + 드래그 중 LOD + 2MB 하드 컷 강등으로 완화.
- **R-04 (복제 DOM 보안 취약점)**: allowlist 정제 누락 또는 CSP 오설정 시 권한 상승·SSRF 위험 → `sandbox=""` + 동적 단일 `<targetOrigin>` CSP + `srcset`/`<picture><source>`/`<link>`/SVG `<image href>`/`xlink:href` 정제 + 단위 테스트 보안 회귀 스위트(XSS/SSRF/마스킹) 및 `INT-20261206-145500` 퍼징 연동으로 검증.
- **R-05 (intent.md `경로:라인` 드리프트 보정 완료)**: `App.tsx:1264-1269`→`:1265-1270`, `:1270-1272`→`:1271-1273`, `:1210`→`:1209-1294`(`:1210` aria-label), `overlay-stage.ts:159-168`→`:158-174`, `install-content.ts:633-660`→`:633-679`, `background.ts:28-30`→`:28-31`을 `zAgent-researcher` ±0행 실측으로 보정 반영함.
- **R-06 (대상 origin 이미지 쿠키 동반 및 `INT-20261206-145500` 정적 가드 충돌 — D-12)**: `img-src <targetOrigin>` 허용 이미지 요청 시 쿠키 동반 가능성 및 `srcdoc` HTML 문자열이 `INT-20261206-145500` `innerHTML` 금지 가드와 충돌할 위험 → `referrerpolicy=no-referrer`·`crossorigin` 처리 검토·적용, 단일 정제·직렬화 함수(`stage-srcdoc.ts`·`dom-sanitizer.ts`)를 145500 정적 가드 예외 경로·퍼징 대상으로 등록해 완화.

### 9.3 인계 충실성 대조표 (11범주 × intent / spec / plan)
| 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1 개요 | §2 실행 순서 | 통과 |
| ② 문제·영향 | `## 문제 (Problem)` | §1 개요·§2 범위 | §5 리스크 · 파급 | 통과 |
| ③ 제안 결과 | `## 제안 결과 (Proposed outcome)` | §4 FR-01~09·§8 AC-01~08 | §3 Intent 태스크 매핑 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` | §3 영향 시스템(±0행 보정 포함) | §2 실행 순서(대상 파일) | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약 (Constraints)` | §5 NFR-01~05·§7 E-01~11 | §4 검증 계획·§5 리스크 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-12:` | §9.1 확정 결정 요약 | §5 리스크 · 파급 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 리스크 · 파급 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:`~`- D-12:` 폐기 대안 | §6 인터페이스·§7 예외 | §5 리스크 · 파급 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-04·§8 Fixture | §2 실행 순서·§4 검증 명령 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`[x]` 확정)·`## 제약` | §9 가정과 리스크·§10 미해결 질문 | §5 리스크 · 파급 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`·`- 관련 intent:` | §1 연계·§9.3 모의 독해 판정 | §3 태스크 매핑·§6 실행 흐름 | 통과 |

- **새 세션 모의 독해 판정**: 통과 — `spec.md`와 `plan.md`만으로 선행 배경 회전(T-01), 단일 `sandbox=""` iframe Stage 자기 박스 전용 복제 DOM·보안/정적 가드 정합/성능 예산·단축키(T-02), `snapshot-node` 비좌표 편집 전달 및 LRU 축출 폴백(T-03)의 실측 파일 경로·수치·검증 명령·의존 순서를 추가 질문 없이 착수 가능함(§10 미해결 질문 0건).

## 10. 미해결 질문 (Open questions)
- [x] `Front` 정면 카메라 프리셋을 기존 `CameraPresetSchema`의 `top-down-2d`({0, 0}) + 회전/팬 리셋(UI 라벨/단축 동작 매핑)으로 처리해 `packages/shared` 무변경을 유지할지, 아니면 `CameraPresetSchema`에 `'front'` 신규 프리셋을 추가(`INT-20261204-014556` spec §6 선갱신 + `packages/shared` 변경)할지? (권장: 기존 `top-down-2d` 매핑으로 `packages/shared` 무변경 유지) → 답변: 기존 `top-down-2d`({0, 0}) + 회전/팬 리셋 매핑으로 `packages/shared`·`core-contract` 무변경 유지 (2026-12-06)
