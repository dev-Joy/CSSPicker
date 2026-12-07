---
id: INT-20261206-005146
title: 3D 레이어 뷰 실제 컴포넌트 렌더 층(react-anatomy 스타일)
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-07
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: 3D 레이어 뷰 실제 컴포넌트 렌더 층(react-anatomy 스타일)

## 문제 (Problem)
- 목적(재정의, 2026-12-06 사용자 지시): 겹친 층 선택 정확도 — 3D 층이 색 박스라 어떤 층이 어떤 UI인지 알아보지 못해 잘못 선택한다.
- 3D 층 클릭은 2D 하이라이트만 이동하고 편집 대상은 바뀌지 않는다(`Scene3DStage.tsx:191` → `App.tsx:523-528`, sendHighlight2D `:502-521`). 편집 대상 변경은 LayerInspectorPanel onEdit → handle3DEdit(`App.tsx:960-1007`)가 node.rect 중심 좌표로 재 hit-test해 자식 요소가 적중할 수 있다.
- 현재 3D 층은 반투명 색 박스+라벨이고 실제 스크린샷은 회전하지 않는 배경 1장뿐이라 "직관적으로 보이지가 않고 실제 컴포넌트 3d가 아님".
- 영향: 다층 React UI를 시각 편집하는 프론트엔드 개발자.

## 제안 결과 (Proposed outcome)
- 각 층 평면이 해당 컴포넌트의 실제 렌더 모습(복제 DOM)을 보여 주고, 카메라 회전 시 층들이 함께 회전하며 react-anatomy GIF처럼 Exploded 스택으로 보인다.
- 기존 층 선택·2D 프리뷰 연동(D-12)·래퍼 접기·카메라 프리셋은 유지한다.
- AC 성격(검증은 planned intent INT-20261204-014558 Fixture E2E fixture 페이지로 수행): ① 각 층 평면에 원본 컴포넌트의 텍스트·배경색·테두리가 보인다 ② 카메라 회전 시 배경 층과 모든 층이 함께 회전한다(어긋남 0) ③ `F`/더블클릭/`0`/`Front` 동작 ④ SidePanel·Overlay 표시 동일 ⑤ 3D에서 층 클릭/편집 시 2D 하이라이트와 편집 대상이 정확히 그 층(중심 좌표 재 hit-test 오적중 0) ⑥ fixture 5~10단 중첩에서 3D로 목표 층을 식별·선택 가능.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 다층 React UI를 시각 편집하는 프론트엔드 개발자.
- `packages/extension`: `components/layer-3d/Scene3DStage.tsx`, `lib/overlay/overlay-stage.ts`, `lib/layer-3d/snapshot.ts`, `lib/main-world/`(3D 스냅샷 수집).
- `packages/shared`: `Layer3D*` 스키마(변경 필요 시 AGENTS.md §4-2 순서: core-contract spec §6 선행).

## 제약 (Constraints)
- 원본 페이지 DOM에 `preserve-3d` 직접 적용 금지 유지.
- maxNodes 250·maxDepth 40 유지.
- 성능: 복제 DOM 노드 수 관리.
- 보안: 복제 시 스크립트·이벤트 핸들러 제거, 입력값 등 민감정보 고려.
- react-anatomy 소스 차용 시 `THIRD_PARTY_NOTICES.md` MIT 고지 필수(확정, D-04).
- 인코딩 UTF-8 No BOM·LF.
- React 범위 불일치: react-anatomy 지원 범위는 React DOM 18.2~19.3, CSSPicker는 16.8~19+ → 차용 코드는 18.2 미만에서 기존 Fiber 수집 경로(`lib/main-world/`)로 폴백, 16.8~18.1 크래시 금지.
- 복제 DOM 보안·개인정보·권한 상승 방지(D-10): 복제 DOM을 `chrome.*` 권한 확장 페이지에 렌더 시 권한 상승·외부 리소스 유출 위험이 있으므로 단일 일관 격리 정책을 적용 — ① 허용 목록(allowlist) 정제 필수(`<script>`·인라인 이벤트 핸들러 `on*`·`iframe`·`javascript:` URL·`<base>`·`<meta http-equiv=refresh>`·`<form action>`·SVG `<foreignObject>`/`<animate href>`·중첩 `srcdoc`·CSS `@import`/`url()` 차단), ② 민감정보 마스킹(`input[type=password]`·`input`/`textarea`·`contenteditable` 텍스트·`<select>` 선택값 마스킹 및 `data-*` 속성 제거), ③ 격리 컨테이너: **단일 `sandbox=""`(`allow-scripts`·`allow-same-origin` 모두 없음) iframe Stage(1개 Document 안에 전체 Exploded DOM 트리 배치)** + `srcdoc` + 엄격한 `<meta CSP>`(`default-src 'none'; style-src 'unsafe-inline'; img-src <targetOrigin> data:; font-src 'none'`) — 노드마다 개별 `sandbox=""` iframe(최대 250개)을 생성하면 Document/Blink 컨텍스트 폭증으로 200ms/55fps 예산이 깨지므로 단일 iframe Stage를 기본안으로 하며, 웹폰트 차단(시스템 폰트 폴백), 이미지는 와일드카드(`http://localhost:*`·`http://127.0.0.1:*`) 대신 **현재 대상 탭의 정확한 origin 1개(동적 삽입) + `data:`만 허용**해 로컬 타 포트 SSRF/CSRF 프로빙과 외부 URL을 차단한다. README 명시 한계: pseudo-elements·video·cross-origin fonts·canvas 차이.
- Sandbox iframe 이벤트 아키텍처 & Overlay CSP 리스크: `sandbox=""` iframe은 `pointer-events: none` 표시 전용으로 두고 클릭/hover 이벤트는 부모(확장/오버레이)의 투명 히트박스 층에서 수신한다. Overlay 모드(`overlay-stage.ts`)는 대상 페이지 CSP(`frame-src`)에 의해 차단될 수 있으므로 차단 시 기존 색 박스 또는 SidePanel 안내로 폴백한다.
- 성능 예산 및 스냅샷 전송 최적화: maxNodes 250 × getComputedStyle 비용, `RECAPTURE_DEBOUNCE_MS = 500`(capture-sequence.ts:69) 재캡처 비용, `MAIN → ISOLATED → Background → UI` 3중 직렬화·SW 메모리 피크를 억제하기 위해 초기 성능 예산을 **스냅샷 생성 ≤ 200ms, 스냅샷 메시지 페이로드 ≤ 1MB 권장(최대 2MB 상한), 카메라 조작 ≥ 55fps**로 설정하고, SidePanel/별도 창에서 `chrome.tabs.sendMessage` 또는 `chrome.tabs.connect` Port로 콘텐츠 스크립트와 직접 통신하는 경로를 spec에서 우선 검토한다(실측으로 확정).
- 공유 스키마 `Layer3D*` 변경 필요 시 AGENTS.md §4-2에 따라 docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md §6 선행 갱신 후 packages/shared 반영.
- 라이선스: MIT 고지에 원본 copyright 문구 그대로 보존, react-anatomy 번들 폰트·서드파티 에셋("Bundled fonts and third-party assets retain their own licenses")은 차용 금지.
- 비신뢰 입력 검증: MAIN world 데이터(스냅샷·층 목록·컴포넌트명)는 페이지 스크립트가 위조 가능한 비신뢰 입력 — `INT-20261206-011009` D-04 Q2와 정합해 MAIN world 신규 스냅샷 필드 검증은 **extension 내부 파서(타입·길이·개수 상한) 우선**으로 처리하고, 기존 `@csspicker/shared` `Layer3D*` 스키마 확장이 불가피할 때만 AGENTS.md §4-2 선갱신 후 shared zod 검증을 추가한다(2026-12-06 보강).
- 메모리 전용 보관: 복제 DOM·스크린샷은 메모리 전용(`storage` 저장 금지), 탭·창 종료 시 폐기, 데몬·MCP 큐 페이로드에서 제외(2026-12-06 사용자 지시(보안·최적화 보강)).
- GPU 합성 부하·VRAM 억제: 층별 `contain: paint`, 각 층 컨테이너를 뷰포트 크기가 아닌 **요소 `rect` 크기로 타이트하게 제한**, 배경/테두리/텍스트 없는 투명 래퍼는 복제 DOM 생략(경량 박스 유지), 화면 밖/접힌 래퍼는 GPU 레이어 제외, 카메라 드래그 중 복제 내용 숨김·박스 표시(LOD).
- 캡처 quota: `captureVisibleTab`은 초당 호출 제한(quota 실패 분류 capture-sequence.ts:26)이 있으므로 복제 경로 성공 시 캡처 미호출(폴백 전용)(2026-12-06 사용자 지시(보안·최적화 보강)).
- allowlist 정제 대상 보강: `srcset`·`<picture><source>`·`<link>`·SVG `<image href>`/`xlink:href`를 정제 대상에 명시한다. 리스크: `img-src <targetOrigin>` 대상 origin 이미지 요청 시 쿠키 동반 가능 → `referrerpolicy=no-referrer`·`crossorigin` 처리를 검토한다(D-12).
- 층별 복제 범위: 각 층 평면은 자기 박스(자기 페인트)만 복제하고 자식은 자식 층에서 렌더한다 — 하위 트리 전체 중복 복제 금지(노드 수 O(n×depth) 폭증 방지)(D-12).
- `snapshot-node` 바인딩 폴백: INT-20261206-011009 pick LRU(20건) 축출로 `snapshot-node` 바인딩 대상이 사라질 때의 재수집 폴백을 spec에서 정의한다(D-12).
- 정적 가드 정합: INT-20261206-145500 `innerHTML` 금지 가드와 `srcdoc` HTML 문자열이 충돌하므로 `srcdoc` 직렬화는 단일 정제·직렬화 함수(예: `lib/layer-3d` 정제 모듈)로만 수행하고, 145500 spec의 예외 경로·퍼징 대상(allowlist 정제 함수)에 등록한다(D-12).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "데스크탑에서 3d참고 이미지처럼 보이고 싶은데 어떻게 해야 그렇게 할 수 있지? react-anatomy 깃허브주소도 가르쳐줬었잖아." (출처: 대화 요청, 2026-12-06) + 인터뷰 답변: '데스크탑' = "별도 데스크탑 앱/창", 참고 이미지 = "react-anatomy README 이미지", 차이점 = "직관적으로 보이지가 않고 실제 컴포넌트 3d가 아님".
- D-01: 분해 — 그룹 1/2: 층별 실제 컴포넌트 픽셀 렌더 + 직관적 Exploded 표현(배경과 층이 함께 회전) 분리, 근거: ① 독립 결과(실제 컴포넌트 층 렌더 vs 독립 창 컨테이너) ③ 영향 경계(A: components/layer-3d·lib/layer-3d·main-world 스냅샷 / B: 창 entrypoint·wxt.config.ts 권한·컨테이너 모드) ② 단독 완료 가능 / 폐기 대안: 단일 intent 묶음
- D-02: 참고 레퍼런스는 https://github.com/charpeni/react-anatomy (MIT, 최신 커밋 6738e2c 2026-11-25, 데모 GIF https://raw.githubusercontent.com/charpeni/react-anatomy/main/packages/extension/assets/extension.gif)이며 기존 done intent INT-20261204-014557의 CSS 3D 독립 스테이지·Subtree Focus·maxNodes 250·maxDepth 40 계약 위에 개선으로 적층 — 근거: 사용자 지정 참고 이미지 / 폐기 대안: Three.js WebGL 재작성
- D-03: 층 렌더 방식은 react-anatomy와 같은 computed-style DOM 복제를 기본안으로 한다 — 근거: captureVisibleTab 크롭은 가려진·뷰포트 밖 요소 픽셀이 없고 quota 제한 / 폐기 대안: 스크린샷 rect 크롭 텍스처, 현행 색 박스 유지
- D-04: react-anatomy(MIT) 소스는 필요한 부분(DOM 스냅샷·SceneStage 로직)만 차용·개조하고 THIRD_PARTY_NOTICES.md에 고지 — 근거: 2026-12-06 사용자 답변 / 폐기 대안: 방식만 참고한 전면 자체 구현
- D-05: 렌더러 이원화 — SidePanel `components/layer-3d/Scene3DStage.tsx`(React)와 Overlay `lib/overlay/overlay-stage.ts:67`(Shadow DOM vanilla) 두 렌더러에 실제 컴포넌트 층을 동일 적용(공통 순수 로직은 lib/layer-3d로 추출해 공유) — 근거: 한쪽만 바뀌면 모드 간 표시 불일치 / 폐기 대안: SidePanel만 적용 (2026-12-06 사용자 지시(보강 전부 반영))
- D-06: 기존 결정 관계 — done intent INT-20261204-014557 D-11의 `captureVisibleTab` 베이스 레이어(z=0)는 대체하지 않고 폴백(복제 실패·비-React 시)으로 유지 — 근거: 기존 계약 보존·실패 경로 확보 / 폐기 대안: 베이스 캡처 삭제 (2026-12-06 사용자 지시(보강 전부 반영))
- D-07: 배경 회전 버그 선행 분리 — `baseScreenshotDataUrl` 배경(`data-scene-backdrop`)이 scene-root 밖 형제라 회전·translateZ 미적용(Scene3DStage.tsx:145-166) → z=0 층으로 scene-root 안에 넣어 함께 회전하도록 선행 태스크(T-01)로 분리 — 근거: 체감 개선 즉시 확보·독립 검증 가능 / 폐기 대안: 복제 층 구현과 일괄 처리 (2026-12-06 사용자 지시(보강 전부 반영))
- D-08: 카메라 단축키 포함(사용자 지시) — react-anatomy와 같이 `F`/더블클릭 subtree focus, `0` 뷰 리셋, `Front` 정면 카메라를 A 범위에 포함(기존 드래그 회전·Shift 팬·휠 줌 CameraControls.tsx:62-90 유지, 입력 필드 포커스 시 단축키 비활성) — 근거: 2026-12-06 사용자 지시(보강 전부 반영) / 폐기 대안: 단축키 범위 밖 유지
- D-09: 3D는 구조 이해·식별 보조 수단이며 주력 선택은 INT-20261206-011009(C) — 3D 노드는 뷰포트 밖/가려짐으로 `(x, y)` `elementsFromPoint` 불가하므로 C의 D-02 확장 가능 비좌표 식별자(`snapshot-node` 바인딩)를 재사용해 편집 대상 전달 — 근거: 2026-12-06 사용자 진의 / 폐기 대안: 3D 단독 선택 UX·중심 좌표 재 hit-test
- D-10: 복제 DOM 표시 방식은 **단일 `sandbox=""`(`allow-scripts`·`allow-same-origin` 모두 없음) iframe Stage(1개 Document 안에 전체 Exploded DOM 트리 배치)** + `srcdoc` + `<meta CSP>`(`default-src 'none'; style-src 'unsafe-inline'; img-src <targetOrigin> data:; font-src 'none'` — 현재 대상 탭의 정확한 origin 1개 동적 삽입 + `data:`만 허용) + allowlist 정제 + `pointer-events: none` 표시 전용(부모 투명 히트박스 층 이벤트 수신) — 근거: `chrome.*` 권한 확장 페이지 렌더 시 권한 상승·외부 리소스 유출·로컬 타 포트 SSRF/CSRF 프로빙 차단 및 노드별 개별 iframe(최대 250개) 생성 시 Document/Blink 컨텍스트 폭증으로 인한 200ms/55fps 예산 붕괴 방지 / 폐기 대안: 노드별 개별 `sandbox=""` iframe, `img-src` localhost 와일드카드, 확장 페이지 직접 innerHTML 삽입·blocklist 정제
- D-11: 스냅샷 직렬화·전송은 태그별 기본값과 다른 속성만 직렬화 + 스타일 문자열 테이블 중복 제거 + 3D 뷰 활성화·명시적 새로고침 시점 캡처(자동 재캡처 최소화/긴 throttle) 단순화 옵션을 채택하고, `MAIN → ISOLATED → Background → UI` 3중 직렬화·SW 메모리 피크를 줄이기 위해 SidePanel/별도 창에서 `chrome.tabs.sendMessage` 또는 `chrome.tabs.connect` Port로 콘텐츠 스크립트 직접 통신 경로를 spec에서 우선 검토 — 근거: 250 노드 × 전체 computed style 페이로드 과대·SW 중계 메모리 피크 및 증분 dirty 재복제의 정합성 복잡도 회피 / 폐기 대안: 전체 computed style 덤프·dirty 하위 트리 실시간 증분 재복제·Background SW 필수 중계
- D-12: 교차 검토 보강 — allowlist 정제 대상에 `srcset`·`<picture><source>`·`<link>`·SVG `<image href>`/`xlink:href` 명시·대상 origin 이미지 쿠키 동반 리스크(`referrerpolicy=no-referrer`·`crossorigin` 검토), 층별 자기 박스만 복제(하위 트리 중복 복제 금지), 011009 pick LRU(20건) 축출 시 `snapshot-node` 재수집 폴백 정의, 145500 `innerHTML` 가드 예외 경로(단일 정제·직렬화 함수)·퍼징 대상 등록 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인) / 폐기 대안: 기존 D-10 차단 목록만 유지, 층마다 하위 트리 전체 복제
- 참조: `Scene3DStage.tsx:191` 층 클릭 → `App.tsx:523-528`(sendHighlight2D `:502-521`) 2D 하이라이트만 이동; `App.tsx:960-1007` handle3DEdit node.rect 중심 좌표 재 hit-test
- 참조: `packages/extension/components/layer-3d/Scene3DStage.tsx:140-141` 순수 CSS 3D, `perspective: '1200px'`
- 참조: `packages/extension/components/layer-3d/Scene3DStage.tsx:157-165` scene-root `preserve-3d`
- 참조: `packages/extension/components/layer-3d/Scene3DStage.tsx:193-198` 노드별 `<button>` absolute + `translateZ(${z}px)`
- 참조: `packages/extension/components/layer-3d/Scene3DStage.tsx:36-41` 층 = `KIND_STYLE` 반투명 단색+테두리 박스(예 user `1.5px solid #2563eb` + `rgba(37,99,235,0.10)`)
- 참조: `packages/extension/components/layer-3d/Scene3DStage.tsx:211-259` 박스 내용은 라벨·배지뿐
- 참조: `packages/extension/components/layer-3d/Scene3DStage.tsx:145-156` `baseScreenshotDataUrl` 1장이 scene-root 밖 형제 `data-scene-backdrop`(`backgroundSize: cover`, `opacity: 0.45`)로 회전·translateZ 미적용 → 카메라 회전 시 박스 층과 배경 불일치(:145-166)
- 참조: 층별 요소 픽셀 크롭/텍스처 코드 없음(drawImage·OffscreenCanvas·toDataURL·createImageBitmap 0건)
- 참조: `packages/extension/entrypoints/background.ts:28-30` `browser.tabs.captureVisibleTab(..., {format:'png'})` 캡처 1곳, 중계 `lib/background/message-router.ts:144`, quota 실패 분류 `capture-sequence.ts:26`
- 참조: `scene-math.ts:11-15` CAMERA_PRESETS isometric-45={55,-45}, top-down-2d={0,0}, side-explode={75,-15}; `:17` EXPLODE_GAP_RANGE=[0,60]; `:24` translateZOf=depth*gap
- 참조: `view-state.ts:9-18` DEFAULT_3D_VIEW_STATE explodeGap 24, containerMode 'sidepanel'
- 참조: `snapshot.ts:16` SUBTREE_MIN_DEPTH 10·`:17` MAX 40·`:18` FULL_PAGE_MAX_NODES 250
- 참조: `CameraControls.tsx:62-86` 드래그 회전/Shift 팬, `:88-90` 휠 줌; `App.tsx:1264-1269` 회전 delta*0.3, `App.tsx:1270-1272` 줌 0.4~2.5 clamp
- 참조: `lib/overlay/overlay-stage.ts:67` createOverlayStage Shadow DOM vanilla 박스 렌더, `:339-340` `position: fixed`+`inset: 0`; `App.tsx:1009` handleOpenOverlay, `App.tsx:1034` TOGGLE_OVERLAY_MODE; `lib/messages/install-content.ts:633-660`
- 참조: react-anatomy README — CSS 3D(SceneStage.tsx), 각 층 = "computed-style DOM snapshot"(복제 DOM, 스크린샷/색 박스 아님), "Frames represent React composition depth, not CSS z-index", 동일 DOM 출력 래퍼 병합, Explode view·Layer separation·Layer depth 컨트롤, 드래그 orbit·스크롤 zoom·"Front"·"0" 리셋·"F"/더블클릭 subtree focus, PNG export
- 참조: react-anatomy 한계 — pseudo-elements·video·cross-origin fonts·canvas는 복제 시 차이 가능
- 참조: react-anatomy 형태 — DevTools 패널 "Anatomy" + 툴바 버튼으로 별도 inspector 창; 트리 접근은 React DevTools hook 또는 DOM/Fiber 연관(`inspectedWindow.eval` 또는 main world `chrome.scripting`), 권한 `activeTab`·`scripting`만
- 범위 밖·전제: PNG export·props inspector·Firefox 지원은 범위 밖(카메라 단축키 `F`/더블클릭/`0`/`Front`는 범위 안으로 이동 — D-08), 별도 창은 관련 intent B(INT-20261206-005147) 소관.
- 환경·재현: macOS(zsh), 저장소 /Users/dev-juhee/dev-Joy/CSSPicker, Chrome MV3(WXT), 3D 뷰 위치 packages/extension/components/layer-3d/Scene3DStage.tsx·entrypoints/sidepanel/App.tsx:1210, react-anatomy 요구 환경 Chrome/Firefox 140+·React DOM 18.2~19.3
- 인계 지시: `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 후 구현, Tier 산정은 `zAgent-code-planner`.
- 관련 intent: INT-20261206-005147, INT-20261206-011009, INT-20261204-014557, INT-20261204-014558, INT-20261206-145500

## 미해결 질문 (Open questions)
- [x] react-anatomy(MIT) 소스(SceneStage·DOM 스냅샷 로직)를 직접 차용(THIRD_PARTY_NOTICES 기록)할지, 방식만 참고해 자체 구현할지? → 답변: 필요한 소스만 차용 — react-anatomy(MIT)의 DOM 스냅샷·SceneStage 로직 일부를 차용·개조하고 THIRD_PARTY_NOTICES.md에 MIT 고지 기록 (2026-12-06)

## 작업 (Tasks)
- [x] T-01 [P2] 선행: 배경 스크린샷 층을 scene-root 안 z=0으로 이동해 회전 동기화(Scene3DStage.tsx:145-166, overlay-stage.ts 배경 :159-168 동일 적용) (2026-12-07)
- [x] T-02 [P2] (착수 시 분해 예정) 복제 DOM 실제 컴포넌트 층·카메라 단축키 (depends: T-01) (2026-12-07)
- [x] T-03 [P2] 3D 층 선택→편집 대상 정확 전달(INT-20261206-011009 T-01 확장 가능 비좌표 식별자 `snapshot-node` 바인딩 재사용) (depends: INT-20261206-011009 T-01) (2026-12-07)

## 결과 (Outcome)
- 완료일: 2026-12-07
- SidePanel(`Scene3DStage.tsx`)·Overlay(`overlay-stage.ts`) 배경 `z=0` 회전 동기화(T-01), MAIN world 자기 박스 전용 computed-style diff 복제·allowlist 정제/민감정보 마스킹·단일 `sandbox=""` iframe `srcdoc`+동적 단일 origin `<meta CSP>`·직접 통신/1MB 초과 Port 청킹·드래그 LOD/`F`/더블클릭/`0`/`Front` 단축키·Overlay CSP 폴백(T-02), `LayerSelection` `'snapshot-node'` 확장·LRU 20 및 `SNAPSHOT_NODE_EVICTED`/`SNAPSHOT_NODE_UNMOUNTED` 재수집 폴백(T-03)을 구현하고 `THIRD_PARTY_NOTICES.md` 및 `INT-20261206-145500/spec.md`를 정합화했다.
- `pnpm build`·`oxlint`·`verify-invariants`·`typecheck`·`typecheck:e2e`·`pnpm test`(156파일 1,160+테스트, `@csspicker/extension` 96파일 653테스트)·Playwright `layer-3d-planes.spec.ts`(2 passed) 및 정합성 게이트 `필수(하드)` 2-pass(`PASS_WITH_NOTES` + `PASS`)를 통과했다(`packages/shared`·`wxt.config.ts` 무변경).
- 상세: [result.md](result.md)
