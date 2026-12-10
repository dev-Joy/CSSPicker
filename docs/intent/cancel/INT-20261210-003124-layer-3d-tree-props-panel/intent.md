---
id: INT-20261210-003124
title: 3D 레이어 뷰 컴포넌트 트리·props/CSS 확인 패널
status: cancel
priority: P2
created: 2026-12-10
updated: 2026-12-10
updated_at: 2026-12-10T00:31:24+09:00
---

# Intent: 3D 레이어 뷰 컴포넌트 트리·props/CSS 확인 패널

## 문제 (Problem)
- 3D 창에 계층 트리 패널이 없고 우측 인스펙터는 이름·kind 배지·depth·rect 요약만 보여, 어떤 컴포넌트가 어떤 props로 렌더되었고 그 결과 CSS가 어떻게 달라지는지 육안으로 확인할 수 없다(영향: props 변화를 눈으로 검증하려는 사용자).
- 사용자의 기능 동기("props에 따라 css가 변할수도 있기 때문", "DOM 렌더링 트리도 육안으로")를 충족하는 화면이 없다.

## 제안 결과 (Proposed outcome)
- 3D 창 좌측에 React 컴포넌트 트리 패널이 있어 계층·컴포넌트명·검색으로 노드를 찾고, 선택 시 3D 층·인스펙터가 동기 선택된다.
- 우측 패널에서 선택 노드의 props(직렬화 가능한 값)와 주요 computed style이 보이고, 값 변경·2D 편집 반영 시 변경 전후가 diff로 구분된다.
- 트리에서 노드를 고르면 해당 층이 강조되고, 층을 클릭하면 트리가 해당 노드로 스크롤·선택된다(양방향 동기화).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 3D 창에서 컴포넌트 구조와 props 기반 스타일 차이를 확인하는 사용자.
- `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx:429-559`(현 2영역 레이아웃: 스테이지 `flex-1` + 인스펙터 `w-72`, 좌측 컨트롤 오버레이)
- `packages/extension/components/layer-3d/LayerInspectorPanel.tsx:33-132`(현재 이름·kind·depth·sourceHint·slotSelector·rect·버튼만)
- 신규 예상: `packages/extension/components/layer-3d/` 하위 컴포넌트 트리·props 패널 컴포넌트
- `packages/extension/lib/main-world/snapshot-3d.ts:244-269,433-457`(Fiber DFS로 depth만 산출 — props·computed style 수집 없음)
- `packages/extension/lib/layer-3d/dom-clone-types.ts`, `packages/extension/lib/layer-3d/snapshot.ts:207-218`(wrapper 병합·depth 정렬)
- `packages/shared/src/schemas/layer-3d.ts:46`(maxNodes 주석) — props/스타일 필드 추가 시 계약 변경 지점
- 참조: react-anatomy `packages/extension/src/inspector/ComponentTree.tsx`·`PropsInspector.tsx`·`ComponentDetails.tsx`·`image-props.ts`·`panel.tsx`(커밋 `6738e2c`) — 좌 Components 트리·우 Props/Layout/Component stack 구성.
- 참조: `~/Desktop/3d.png`, `~/Desktop/3d참고.png` — 목표 레이아웃(좌 트리 / 중앙 3D / 우 Props·Layout·Component stack).

## 제약 (Constraints)
- props·computed style **수집 계약 확장이 필요**할 수 있다 → `packages/shared` 스키마 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7 선갱신 후 반영하고, 요청 범위 밖 계약 변경에 해당하면 **구현 전 사용자 승인**(AGENTS.md 실행 규칙 4 ④)을 받는다.
- props 직렬화는 상한·허용 타입을 두고, 함수·DOM 노드·순환 참조는 표시용 요약 문자열로 축약한다. 민감정보 마스킹 정책(기존 `styleRequest` 정제·allowlist 정책)을 준수해 토큰·URL 쿼리·로컬 경로 원문 노출을 금지한다.
- 스냅샷은 계속 메모리 전용(스토리지 저장 금지), `maxNodes 250` 상한·기존 전송 크기 예산 유지.
- 권한 4개 유지(tabs/windows 추가 금지), 3D 층 깊이 계약(React composition depth)은 변경하지 않는다.
- 레이아웃 3영역화는 스테이지 가독을 해치지 않아야 하며, 최소 창 크기(480×360)에서 붕괴하지 않아야 한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 사용자 "다운로드폴더에 3d.png처럼 3d 레이어를 보고싶었던 거고 https://github.com/charpeni/react-anatomy 소스코드 참고하라고했던건데 너는 왜 배경도 검은색이고 3d레이어가 보기가 너무 좋지가 않아. 내가 이기능이 있으면 좋겠다고 생각한건 props에 따라 css가 변할수도있기때문이였지... 그리고 DOM 렌더링 트리도 육안으로 보고 그랬단다" (출처: 대화 요청 2026-12-10) (공통 — INT-20261210-003123)
- D-01: 스테이지 배경 = 라이트(`#f8fafc` 계열) + 층 그림자/경계로 구분, 순검정 금지 — 근거: 사용자 확정(2026-12-10, 질문 카드 선택 "라이트 배경 + 그림자") / 폐기 대안: 중립 다크그레이(참고 이미지 동일)·라이트/다크 토글 (공통 — INT-20261210-003123)
- D-02: 계층 트리 기준 = React 컴포넌트 트리(react-anatomy `ComponentTree` 동일) — 근거: 사용자 확정(2026-12-10, 질문 카드 선택) / 폐기 대안: DOM 렌더 트리 전환·컴포넌트/DOM 탭 병행 (공통 — INT-20261210-003123)
- D-03: props/CSS 표시 범위 = 직렬화 가능 props + 주요 computed style allowlist + 2D 편집·프리뷰 반영 시 전후 diff 강조 — 근거: 사용자 목적("props에 따라 css가 변할수도") 1줄 / 폐기 대안: 전체 computed style 덤프, props 조합별 인스턴스 side-by-side(범위 밖)
- D-04: 분해 — 그룹 2/2: ②컴포넌트 트리·props/CSS 확인 패널 묶음, 근거: ④의존(props 패널은 트리 선택 없이 단독 검증 불가)·③영향 경계(신규 패널·스냅샷 데이터) / 폐기 대안: 트리/Props 각각 분리
- 참조: `packages/extension/components/layer-3d/LayerInspectorPanel.tsx:33-132` — 현재 인스펙터 항목(이름·kind·depth·sourceHint·slotSelector·rect·"2D 하이라이트"·"이 층 편집")
- 참조: `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx:429-430`(스테이지 `flex-1`/인스펙터 `w-72`), `:460-465`(좌측 오버레이 `w-72`)
- 참조: `packages/extension/lib/main-world/snapshot-3d.ts:244-269` host root Fiber DFS, `:284` `depth + 1` — props 수집 경로 없음
- 참조: react-anatomy `packages/extension/src/inspector/PropsInspector.tsx` — props 목록·필터·현재값 표시, `ComponentTree.tsx` — 컴포넌트 트리·검색·선택
- 범위 밖·전제: 스테이지 배경·층 대비·하단 컨트롤은 형제 intent 소관, 캡처·전송 파이프라인은 `INT-20261209-165953` 소관. 전제: props 수집을 MAIN world 스냅샷에 포함할지 별도 조회 메시지로 분리할지는 spec 단계에서 확정한다(전송 크기 예산 때문에 분리 조회가 유력).
- 환경·재현: 사용자가 "다운로드폴더 3d.png"로 지칭한 파일은 실제 `~/Desktop/3d.png`·`~/Desktop/3d참고.png`(2026-12-10 확인, react-anatomy 화면 캡처)이다. 현행 main HEAD `4d6984b` + 165953 미커밋 working tree 상태에서 스테이지 배경 `#0f172a`·비선택 층 `opacity 0.2`를 코드로 확인했다. (공통 — INT-20261210-003123)
- 인계 지시: 착수 전 `z_skill_intent_to_specplan`. 형제 intent(시각 재설계) 착수 후 진행하고, 첫 행동은 props/computed style 수집 경로 확장 여부(스냅샷 포함 vs 선택 시 조회)와 shared 계약 영향 판정. 계약 변경이 필요하면 구현 전 사용자 승인 1회.
- 관련 intent: INT-20261210-003123

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] (착수 시 분해 예정)

## 취소 (Cancelled)
- 사유: INT-20261210-003123으로 병합 — 사용자 지시(2026-12-10, "3번 두 신규건병합")
- 처리: 계획 항목(컴포넌트 트리·props/CSS 패널)을 003123에 흡수, spec/plan 미작성 상태로 cancel/ 이동
- 취소일: 2026-12-10
