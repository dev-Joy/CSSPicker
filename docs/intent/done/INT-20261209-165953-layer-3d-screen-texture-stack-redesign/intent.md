---
id: INT-20261209-165953
title: 3D 레이어 뷰 실제 화면 층 쌓기 재설계 및 별도 창 캡처 안정화
status: done
priority: P2
created: 2026-12-09
updated: 2026-12-10
updated_at: 2026-12-09T16:59:53+09:00
---

# Intent: 3D 레이어 뷰 실제 화면 층 쌓기 재설계 및 별도 창 캡처 안정화

## 문제 (Problem)
- 현재 3D 뷰는 레이어를 구분하기 어렵다: 외곽선 박스·기울어진 라벨만 보이고, 3D 영역이 창 높이의 약 1/3이며, 컨트롤이 3D보다 두드러진다(영향: 3D 레이어 뷰 사용자).
- 별도 창 포커스 상태에서 captureVisibleTab(activeTab) 캡처가 실패해 격자 폴백만 보였을 가능성이 있다(선행 테스트 관찰, 미확정).

## 제안 결과 (Proposed outcome)
- 각 요소의 실제 화면 텍스처를 판으로 쌓아 회전·확대하며 보는 3D 뷰(Firefox/Edge 3D View 유사)가 제공된다.
- 3D 스테이지가 창의 주 영역을 차지하고 컨트롤은 보조화된다.
- 별도 창 포커스 상태에서도 캡처가 안정적으로 동작하거나, 실패 시 원인별 안내·대책이 표시된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 별도 창에서 3D 레이어 뷰를 보는 사용자.
- `packages/extension/components/layer-3d/Scene3DStage.tsx`, `CameraControls.tsx`, `LayerInspectorPanel.tsx`
- `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx`
- `packages/extension/lib/layer-3d/capture-sequence.ts`
- `packages/extension/lib/background/message-router.ts:169-197`(handleCapture: TARGET_TAB_NOT_ACTIVE·ACTIVE_TAB_PERMISSION_EXPIRED)
- `lib/layer-3d/direct-transport.ts`(requestDirect3DSnapshot)

## 제약 (Constraints)
- 권한 4개 유지: `["sidePanel","activeTab","debugger","storage"]` (tabs·windows 추가 금지, `packages/extension/scripts/verify-manifest.mjs`가 정확히 4개 검사)
- 스냅샷·스크린샷·복제 DOM은 메모리 전용, storage는 창 bounds 4필드(left/top/width/height)만 (`packages/extension/lib/layer-3d/window-bounds.ts:109` 단일 쓰기)
- sender.id·tabId 바인딩 검증 유지 (`lib/background/detached-window.ts:139-166`, `lib/messages/background-router.ts:228-249`)
- 루트 AGENTS.md §4 코드 컨벤션 준수, shared 계약 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7 선갱신
- 가정: 기존 성능 상한(maxNodes = 250) 유지 여부는 spec 단계에서 확정한다(그 전까지 유지를 가정).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 사용자 "SidePanel은 너무 좁아서 필요없지않나 싶어" / "나도 바뀌는구조가 좋은거같아" / "내가 생각한 3d 레이어는 아니긴하다" — 3D 레이어 뷰를 별도 창 전용으로 바꾸고 현재 3D 뷰 가독성 문제를 재설계로 해결 (출처: 대화 요청 2026-12-09) (공통 — INT-20261209-165952)
- 원 요구(선행): INT-20261206-005147(3D 레이어 뷰 별도 데스크탑 창 모드, done, `feature/INT-20261206-005147-layer-3d-detached-window` @ `d19919d`·`992e27d`, main 미머지) (공통 — INT-20261209-165952)
- D-01: Overlay 모드 제거(별도 창 하나만 3D 표시 위치) — 근거: 사용자 확정(2026-12-09) / 폐기 대안: Overlay 유지 (공통 — INT-20261209-165952)
- D-02: 3D 형태 = 실제 화면 층 쌓기(Firefox/Edge 3D View 유사) — 근거: 사용자 확정(2026-12-09), 현 3D 뷰 가독성 문제 / 폐기 대안: z-index·쌓임 맥락 구조 뷰 / 둘 다 전환 (공통 — INT-20261209-165952)
- D-03: SidePanel 3D 제거·별도 창 전용화 — 근거: 사용자 확정(2026-12-09), SidePanel이 좁음 / 폐기 대안: 현 구조(SidePanel/Overlay/window 3모드) 유지 (공통 — INT-20261209-165952)
- D-04: 분해 — 그룹 2/3: ③캡처 안정성 선행 검증·대책·④실제 화면 텍스처 층 쌓기 재설계 묶음, 근거: ④ 의존(텍스처 재설계는 캡처 안정성 없이 단독 완료·검증 불가) / 폐기 대안: ③·④ 분리
- 참조: `packages/extension/lib/background/message-router.ts:169-197` handleCapture — TARGET_TAB_NOT_ACTIVE·ACTIVE_TAB_PERMISSION_EXPIRED 오류 경로 (선행 작업 보고 기준 라인 — 착수 시 재확인)
- 참조: `lib/layer-3d/direct-transport.ts` requestDirect3DSnapshot — 별도 창 스냅샷 요청 경로 (선행 작업 보고 기준)
- 범위 밖·전제: SidePanel 3D·Overlay 제거는 INT-20261209-165952, 다중 모니터 위치 복원은 INT-20261209-165954 소관. 전제: 격자 폴백의 원인(캡처 실패)은 미확정 관찰이므로 ③ 선행 검증으로 확정한 뒤 ④를 진행한다.
- 환경·재현: Playwright 검증(INT-20261206-005147 tester): 프로젝트 E2E stack fixture(vite-react19-shadcn-tw4), 사이드패널은 일반 탭(sidepanel.html)으로 열림. 스크린샷 `/private/tmp/claude-501/s/846439057988/scratchpad/pw/s1-popup.png`에서 별도 창 3D가 어두운 격자 위 외곽선 박스·기울어진 라벨만 표시, 3D 영역이 창 높이의 약 1/3, 하단 절반 공백. (공통 — INT-20261209-165952)
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 spec/plan 산출(Spec/Plan Gate), spec 단계에서 maxNodes = 250 유지 여부 확정. 권장 순서: 그룹 1(INT-20261209-165952) → 그룹 2(본 intent) → 그룹 3(INT-20261209-165954). 선행 브랜치 main 머지 후 착수 권장, 첫 행동은 ③ 캡처 실패 재현·원인 확정.
- 관련 intent: INT-20261209-165952, INT-20261209-165954

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] (착수 시 분해 예정) (2026-12-10)
  - [x] T-01a [P2] 캡처 실패 재현·원인 확정 (plan Step 1 · FR-01, AC-01) (2026-12-10)
  - [x] T-01b [P2] 원인별 대책·원인 코드별 배지 (plan Step 2~3 · FR-02, FR-03, AC-02) (depends: T-01a) (2026-12-10)
  - [x] T-01c [P2] 텍스처 판 렌더·스크린샷 크롭 (plan Step 4~5 · FR-04~FR-06, AC-03, AC-04) (depends: T-01b) (2026-12-10)
  - [x] T-01d [P2] 3D 스테이지 주 영역 레이아웃 (plan Step 6 · FR-07, AC-05, AC-06) (2026-12-10)
  - [x] T-01e [P2] E2E 갱신·전체 검증 (plan Step 7~8 · FR-08, FR-09, AC-07~AC-10) (depends: T-01c, T-01d) (2026-12-10)

## 결과 (Result)
- 별도 창 "외곽선·라벨만" 원인(srcdoc iframe 0×0 레이아웃·스테이지 340px 고정)을 확정·해소하고, 노드별 텍스처 소스(clone > screenshot crop > outline)·원인 배지 11코드·스테이지 주 영역 레이아웃·캡처 detail 전파/직렬화를 구현 완료(Tier 3, pnpm test·ui-shadcn 16 passed, 정합성 2-pass PASS_WITH_NOTES). 완료일: 2026-12-10
- 상세: [result.md](result.md)
