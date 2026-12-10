---
id: INT-20261210-003123
title: 3D 레이어 뷰 시각·정보 패널 재설계 — 라이트 배경·층 대비·컴포넌트 트리/props
status: done
priority: P2
created: 2026-12-10
updated: 2026-12-10
updated_at: 2026-12-10T14:42:11+09:00
supersedes: INT-20261210-003124
---

# Intent: 3D 레이어 뷰 시각·정보 패널 재설계 — 라이트 배경·층 대비·컴포넌트 트리/props

## 문제 (Problem)
- 별도 창 3D 스테이지 배경이 `#0f172a`로 하드코딩되어 순검정에 가깝고, 비선택 층 불투명도 `0.2`·기본 층 간격 `24`로 층이 흐리고 촘촘해 참고 이미지처럼 층이 또렷하게 구분되지 않는다(영향: 3D 레이어 뷰 사용자).
- 컨트롤이 스테이지 위 오버레이로 떠 있어 3D 판독 영역을 가리고, 참고 이미지의 하단 컨트롤(층 간격·깊이·라벨·줌·조작 힌트)과 배치·형태가 다르다.
- 3D 창에 계층 트리 패널이 없고 우측 인스펙터는 이름·kind 배지·depth·rect 요약만 보여, 어떤 컴포넌트가 어떤 props로 렌더되었고 그 결과 CSS가 어떻게 달라지는지 육안으로 확인할 수 없다.
- 사용자의 기능 동기("props에 따라 css가 변할수도 있기 때문", "DOM 렌더링 트리도 육안으로")를 충족하는 화면이 없다.

## 제안 결과 (Proposed outcome)
- 스테이지 배경이 라이트(`#f8fafc` 계열)이고 각 층이 밝은 판 + 그림자/경계로 분리되어, 선택 층과 비선택 층 모두 형태가 읽힌다(순검정 배경 미사용).
- 층 간격·깊이 기본값이 참고 이미지 수준으로 조정되어 층이 겹치지 않고 쌓임이 보이며, 선택 층 강조와 비선택 층 가독이 동시에 유지된다.
- 하단에 층 간격(Separation)·층 깊이(Layer depth)·라벨(Labels) 토글·줌 %·`Drag to rotate · Scroll to zoom · Double-click to focus` 힌트가 배치되어 스테이지 가림 없이 조작할 수 있다.
- 3D 창 좌측에 React 컴포넌트 트리 패널이 있어 계층·컴포넌트명·검색으로 노드를 찾고, 선택 시 3D 층·인스펙터가 동기 선택된다.
- 우측 패널에서 선택 노드의 props(직렬화 가능한 값)와 주요 computed style이 보이고, 값 변경·2D 편집 반영 시 변경 전후가 diff로 구분된다.
- 트리에서 노드를 고르면 해당 층이 강조되고, 층을 클릭하면 트리가 해당 노드로 스크롤·선택된다(양방향 동기화).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 별도 3D 창에서 레이어 구조·컴포넌트 구조·props 기반 스타일 차이를 판독하는 사용자.
- `packages/extension/components/layer-3d/Scene3DStage.tsx:252-267`(컨테이너 `background: '#0f172a'` 하드코딩·`borderRadius: 6px`·`minHeight`)
- `packages/extension/components/layer-3d/Scene3DStage.tsx:63-66,84-90`(`GRID_PATTERN`·배경 판·스크린샷 `opacity 0.45`/격자 `0.6`), `:320-449`(층 판 외곽선·라벨·배지 렌더)
- `packages/extension/lib/layer-3d/scene-math.ts:148`(`spotlightOpacityOf` 비선택 층 `0.2`), `:22,29`(`translateZOf = depth*explodeGap`)
- `packages/extension/lib/layer-3d/view-state.ts:9-18`(`explodeGap 24`·`isometric-45`·`depthRange [0,40]`)
- `packages/extension/components/layer-3d/CameraControls.tsx`(기존 컨트롤 UI)
- `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx:429-430,460-465`(스테이지 `flex-1`·인스펙터 `w-72`·좌측 컨트롤 오버레이 `w-72 bg-white/95`), `:429-559`(현 2영역 레이아웃)
- `packages/extension/components/layer-3d/LayerInspectorPanel.tsx:33-132`(현재 이름·kind·depth·sourceHint·slotSelector·rect·"2D 하이라이트"·"이 층 편집"만)
- 신규 예상: `packages/extension/components/layer-3d/` 하위 컴포넌트 트리·props 패널 컴포넌트
- `packages/extension/lib/main-world/snapshot-3d.ts:244-269,433-457`(Fiber DFS로 depth만 산출 — props·computed style 수집 없음), `:284`(`depth + 1`)
- `packages/extension/lib/layer-3d/dom-clone-types.ts`, `packages/extension/lib/layer-3d/snapshot.ts:207-218`(wrapper 병합·depth 정렬)
- `packages/shared/src/schemas/layer-3d.ts:46`(maxNodes 주석) — props/스타일 필드 추가 시 계약 변경 지점
- 참조: `~/Desktop/3d.png`, `~/Desktop/3d참고.png` — 사용자가 목표로 지목한 react-anatomy 화면(라이트 페이지 판·층 라벨·하단 Separation/Layer depth/Labels/줌/힌트, 좌 Components 트리 / 우 Props·Layout·Component stack).
- 참조: react-anatomy `packages/extension/src/inspector/SceneStage.tsx`·`layers.ts`·`scene.ts`·`StageControls.tsx`·`ComponentTree.tsx`·`PropsInspector.tsx`·`ComponentDetails.tsx`·`image-props.ts`·`panel.tsx` (커밋 `6738e2c`).

## 제약 (Constraints)
- 3D 창 캡처·스냅샷 파이프라인과 스테이지 주 영역 레이아웃 뼈대는 `active/INT-20261209-165953` 소관이다 → 본 intent는 **시각 파라미터·층 표현·컨트롤 UI·신규 정보 패널**을 다루고 캡처·전송 경로를 변경하지 않는다.
- props·computed style **수집 계약 확장이 필요**할 수 있다 → `packages/shared` 스키마 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7 선갱신 후 반영하고, 요청 범위 밖 계약 변경이면 **구현 전 사용자 승인**(AGENTS.md 실행 규칙 4 ④)을 받는다.
- props 직렬화는 상한·허용 타입을 두고 함수·DOM 노드·순환 참조는 표시용 요약 문자열로 축약하며, 민감정보 마스킹 정책(기존 `styleRequest` 정제·allowlist 정책)을 준수해 토큰·URL 쿼리·로컬 경로 원문 노출을 금지한다.
- 스냅샷은 계속 메모리 전용(스토리지 저장 금지), CSS 3D transform 유지(WebGL/Three.js 전환 금지), `maxNodes 250` 상한·전송 크기 예산 유지.
- 권한 4개(`["sidePanel","activeTab","debugger","storage"]`) 유지(`packages/extension/scripts/verify-manifest.mjs` 정확히 4개 검사), tabs/windows 추가 금지.
- 3D 층 깊이 계약(React composition depth)은 변경하지 않는다. 레이아웃 3영역화는 스테이지 가독을 해치지 않아야 하며 최소 창 크기(480×360)에서 붕괴하지 않아야 한다.
- 165953 구현이 미커밋 working tree에 있으므로, 착수는 165953 완료·커밋 후를 전제로 한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 사용자 "다운로드폴더에 3d.png처럼 3d 레이어를 보고싶었던 거고 https://github.com/charpeni/react-anatomy 소스코드 참고하라고했던건데 너는 왜 배경도 검은색이고 3d레이어가 보기가 너무 좋지가 않아. 내가 이기능이 있으면 좋겠다고 생각한건 props에 따라 css가 변할수도있기때문이였지... 그리고 DOM 렌더링 트리도 육안으로 보고 그랬단다" (출처: 대화 요청 2026-12-10)
- D-01: 스테이지 배경 = 라이트(`#f8fafc` 계열) + 층 그림자/경계로 구분, 순검정 금지 — 근거: 사용자 확정(2026-12-10, 질문 카드 선택 "라이트 배경 + 그림자") / 폐기 대안: 중립 다크그레이(참고 이미지 동일)·라이트/다크 토글
- D-02: 계층 트리 기준 = React 컴포넌트 트리(react-anatomy `ComponentTree` 동일) — 근거: 사용자 확정(2026-12-10, 질문 카드 선택) / 폐기 대안: DOM 렌더 트리 전환·컴포넌트/DOM 탭 병행
- D-03: props/CSS 표시 범위 = 직렬화 가능 props + 주요 computed style allowlist + 2D 편집·프리뷰 반영 시 전후 diff 강조 — 근거: 사용자 목적("props에 따라 css가 변할수도") 1줄 / 폐기 대안: 전체 computed style 덤프, props 조합별 인스턴스 side-by-side(범위 밖)
- D-04: 병합 — 분해 그룹 1/2(스테이지 시각)과 2/2(트리·props 패널)를 1개 intent로 병합, 근거: 사용자 지시(2026-12-10, "3번 두 신규건병합") / 폐기 대안: 2개 분리 유지(①독립 결과·③영향 경계 근거)
- D-05: 병합 대가로 `INT-20261210-003124`는 `cancel/`로 종결하고 본 intent가 그 계획 항목을 흡수 — 근거: ID 재사용 금지·추적성 보존 / 폐기 대안: 003124 삭제
- 참조: `packages/extension/components/layer-3d/Scene3DStage.tsx:263` `background: '#0f172a'` 하드코딩, 주변 `:252-267` 컨테이너 인라인 스타일
- 참조: `packages/extension/lib/layer-3d/view-state.ts:9-18` `explodeGap 24`·카메라 기본값, `packages/extension/lib/layer-3d/scene-math.ts:148` `spotlightOpacityOf` 비선택 층 `0.2`
- 참조: `packages/extension/components/layer-3d/Scene3DStage.tsx:63-66` `GRID_PATTERN`(`rgba(148,163,184,0.22)` 24px), `:84-90` 배경 판 선택
- 참조: `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx:460-465` 컨트롤이 `absolute left-2 top-2 w-72 bg-white/95` 오버레이·상시 마운트
- 참조: `packages/extension/components/layer-3d/LayerInspectorPanel.tsx:33-132` — 현재 인스펙터 항목(이름·kind·depth·sourceHint·slotSelector·rect·"2D 하이라이트"·"이 층 편집")
- 참조: `packages/extension/lib/main-world/snapshot-3d.ts:244-269` host root Fiber DFS — props 수집 경로 없음
- 참조: react-anatomy `packages/extension/src/inspector/PropsInspector.tsx` — props 목록·필터·현재값 표시, `ComponentTree.tsx` — 컴포넌트 트리·검색·선택
- 범위 밖·전제: 캡처 안정성·텍스처 층 1차 구현·스테이지 주 영역 레이아웃은 `INT-20261209-165953`(active, 미커밋 구현 진행 중), 다중 모니터 위치 복원은 `INT-20261209-165954`(planned). props 조합별 인스턴스 side-by-side 비교는 범위 밖. 전제: ① 라이트 배경에서 밝은 페이지 판과의 대비 확보 방법(그림자·경계·바닥 그림자)은 spec 단계에서 확정, ② props 수집을 MAIN world 스냅샷에 포함할지 선택 시 별도 조회로 분리할지는 spec 단계에서 확정(전송 크기 예산 때문에 분리 조회가 유력).
- 환경·재현: 사용자가 "다운로드폴더 3d.png"로 지칭한 파일은 실제 `~/Desktop/3d.png`·`~/Desktop/3d참고.png`(2026-12-10 확인, react-anatomy 화면 캡처)이다. 현행 main HEAD `4d6984b` + 165953 미커밋 working tree 상태에서 스테이지 배경 `#0f172a`·비선택 층 `opacity 0.2`를 코드로 확인했다.
- 인계 지시: 착수 전 `z_skill_intent_to_specplan`으로 spec/plan 산출(Spec/Plan Gate). `INT-20261209-165953` 완료·커밋 후 시작하고, 첫 행동은 `Scene3DStage` 컨테이너·층 판 스타일과 `view-state`/`scene-math` 기본값 대조, 이어서 props/computed style 수집 경로(스냅샷 포함 vs 선택 시 조회)·shared 계약 영향 판정. 계약 변경이 필요하면 구현 전 사용자 승인 1회.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] Step 1 — 착수 전제·확정값 대조(`32e365e`·165953 done 확인, spec §6.2 확정값·shared 불변·온디맨드 조회 전제 고정) (2026-12-10)
- [x] T-02 [P2] Step 2 — 시각 파라미터·기본값 재조정(`explodeGap 24→40`·비선택 spotlight `0.2→0.55`) (depends: T-01) (2026-12-10)
- [x] T-03 [P2] Step 3 — Scene3DStage 라이트 배경·층 표현(`#f8fafc`·층 판 경계·그림자·라벨/배지 대비) (2026-12-10)
- [x] T-04 [P2] Step 4 — 하단 컨트롤 바(CameraControls 재배치, Separation·Layer depth·Labels·줌 %·조작 힌트, F/0 단축키 보존) (2026-12-10)
- [x] T-05 [P2] Step 5 — DetachedLayer3DApp 3영역 레이아웃(240/flex-1/288·컨트롤 오버레이 제거·1180/900/720 접힘) (2026-12-10)
- [x] T-06 [P2] Step 6 — 좌측 컴포넌트 트리 패널 신규(`ComponentTreePanel`·검색·250 노드 지연 렌더·aria) (2026-12-10)
- [x] T-07 [P2] Step 7 — MAIN world `node-props-request`/`node-props-result` 핸들러·선택 시 조회 훅(상한·마스킹·stale 폐기) (2026-12-10)
- [x] T-08 [P2] Step 8 — props/computed style 패널 확장(`LayerInspectorPanel`+`NodePropsPanel`, 그룹 접이식) (2026-12-10)
- [x] T-09 [P2] Step 9 — diff 강조(직전 값 대비 변경 항목 전후 표시·재캡처 1회 갱신) (2026-12-10)
- [x] T-10 [P2] Step 10 — 선택 동기화(트리 ↔ 스테이지 ↔ 인스펙터, `controller.selectNode` 단일 소유·재진입 차단) (2026-12-10)
- [x] T-11 [P2] Step 11 — 테스트 보강(AC-01~AC-12 단위·E2E 회귀+3영역/하단 바 시나리오) (2026-12-10)
- [x] T-12 [P2] Step 12 — 전체 검증(`pnpm lint`·`pnpm -r typecheck`·`pnpm -r test`·`typecheck:e2e`·`test:e2e:core`·브라우저 3D 창 480×360 확인) (2026-12-10)

## 결과
- 스테이지 라이트 배경(`#f8fafc`)·층 판 경계/그림자·`explodeGap 40`·비선택 spotlight `0.55`로 층 대비를 확보하고 상단 오버레이를 하단 컨트롤 바로 교체했다.
- 좌측 컴포넌트 트리 + 우측 props/computed style 패널(온디맨드 조회·diff)을 추가하고, 선택은 `controller.selectNode` 단일 소유로 트리·스테이지·인스펙터를 동기화했다.
- 검증: `pnpm -r test` 201 files/1711 tests·Playwright `ui-shadcn` 21/21·게이트 `필수(하드)` 2-pass PASS_WITH_NOTES(커밋 `41cfdbb`).
- 상세: [result.md](result.md)
