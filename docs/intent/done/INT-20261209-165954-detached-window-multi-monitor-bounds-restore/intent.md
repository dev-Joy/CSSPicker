---
id: INT-20261209-165954
title: 3D 레이어 별도 창 다중 모니터 위치 복원
status: done
priority: P2
created: 2026-12-09
updated: 2026-12-10
updated_at: 2026-12-10T17:38:08+09:00
---

# Intent: 3D 레이어 별도 창 다중 모니터 위치 복원

## 문제 (Problem)
- 별도 창을 다른 모니터로 옮긴 뒤 닫고 다시 열면, SidePanel이 있는 화면의 `screen.avail*` workArea(App.tsx 수집)로 `clampWindowBounds`(`lib/layer-3d/window-bounds.ts:60-91`, 클램핑 :86-89)가 좌표를 끌어와 원래 모니터에 복원되지 않는다(영향: 다중 모니터 사용자).
- 출처: INT-20261206-005147 정합성 리뷰 D3(FR-07/AC-06·E-06).

## 제안 결과 (Proposed outcome)
- 다른 모니터에 둔 창 위치가 재오픈 시 복원된다.
- 모니터 분리 등으로 화면 밖이 되는 경우에만 보정된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 다중 모니터 환경에서 3D 레이어 별도 창을 쓰는 사용자.
- `packages/extension/lib/layer-3d/window-bounds.ts`
- `packages/extension/lib/background/detached-window.ts:168-206`(workArea 폴백 windows.getLastFocused·create)
- `packages/extension/entrypoints/sidepanel/App.tsx:150-171`(screen.avail 수집)

## 제약 (Constraints)
- 권한 4개 유지: `["sidePanel","activeTab","debugger","storage"]` (tabs·windows 추가 금지, `packages/extension/scripts/verify-manifest.mjs`가 정확히 4개 검사)
- 스냅샷·스크린샷·복제 DOM은 메모리 전용, storage는 창 bounds 4필드(left/top/width/height)만 (`packages/extension/lib/layer-3d/window-bounds.ts:109` 단일 쓰기)
- sender.id·tabId 바인딩 검증 유지 (`lib/background/detached-window.ts:139-166`, `lib/messages/background-router.ts:228-249`)
- 루트 AGENTS.md §4 코드 컨벤션 준수, shared 계약 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7 선갱신
- system.display 등 신규 권한 추가 불가(권한 4개 유지).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 사용자 "SidePanel은 너무 좁아서 필요없지않나 싶어" / "나도 바뀌는구조가 좋은거같아" / "내가 생각한 3d 레이어는 아니긴하다" — 3D 레이어 뷰를 별도 창 전용으로 바꾸고 현재 3D 뷰 가독성 문제를 재설계로 해결 (출처: 대화 요청 2026-12-09) (공통 — INT-20261209-165952)
- 원 요구(선행): INT-20261206-005147(3D 레이어 뷰 별도 데스크탑 창 모드, done, `feature/INT-20261206-005147-layer-3d-detached-window` @ `d19919d`·`992e27d`, main 미머지) (공통 — INT-20261209-165952)
- D-01: Overlay 모드 제거(별도 창 하나만 3D 표시 위치) — 근거: 사용자 확정(2026-12-09) / 폐기 대안: Overlay 유지 (공통 — INT-20261209-165952)
- D-02: 3D 형태 = 실제 화면 층 쌓기(Firefox/Edge 3D View 유사) — 근거: 사용자 확정(2026-12-09), 현 3D 뷰 가독성 문제 / 폐기 대안: z-index·쌓임 맥락 구조 뷰 / 둘 다 전환 (공통 — INT-20261209-165952)
- D-03: SidePanel 3D 제거·별도 창 전용화 — 근거: 사용자 확정(2026-12-09), SidePanel이 좁음 / 폐기 대안: 현 구조(SidePanel/Overlay/window 3모드) 유지 (공통 — INT-20261209-165952)
- D-04: 분해 — 그룹 3/3: ⑤ D3 다중 모니터 위치 복원 분리, 근거: ① 독립 결과·③ 영향 경계 분리(window-bounds)·④ 의존 0 / 폐기 대안: 그룹 1과 묶음
- 참조: `packages/extension/lib/layer-3d/window-bounds.ts:60-91` clampWindowBounds, 클램핑 `:86-89` (선행 작업 보고 기준 라인 — 착수 시 재확인)
- 참조: `packages/extension/lib/background/detached-window.ts:168-206` workArea 폴백 windows.getLastFocused·create (선행 작업 보고 기준)
- 참조: `packages/extension/entrypoints/sidepanel/App.tsx:150-171` screen.avail 수집 (선행 작업 보고 기준 — 그룹 1 SidePanel 정리 후 라인 이동 가능)
- 범위 밖·전제: SidePanel 3D·Overlay 제거는 INT-20261209-165952, 3D 재설계·캡처 안정화는 INT-20261209-165953 소관. 전제: storage 저장은 bounds 4필드만 유지하며 신규 권한 없이 해결해야 한다.
- 환경·재현: Playwright 검증(INT-20261206-005147 tester): 프로젝트 E2E stack fixture(vite-react19-shadcn-tw4), 사이드패널은 일반 탭(sidepanel.html)으로 열림. 스크린샷 `/private/tmp/claude-501/s/846439057988/scratchpad/pw/s1-popup.png`에서 별도 창 3D가 어두운 격자 위 외곽선 박스·기울어진 라벨만 표시, 3D 영역이 창 높이의 약 1/3, 하단 절반 공백. (공통 — INT-20261209-165952)
- 인계 지시: 미해결 질문(복원 정책 A/B/C) 확정 후 `z_skill_intent_to_specplan`으로 spec/plan 산출(Spec/Plan Gate). 권장 순서: 그룹 1(INT-20261209-165952) → 그룹 2(INT-20261209-165953) → 그룹 3(본 intent). 선행 브랜치 main 머지 후 착수 권장.
- 관련 intent: INT-20261209-165952, INT-20261209-165953

## 미해결 질문 (Open questions)
- [x] 복원 정책 — (A) 저장 bounds가 현재 열린 브라우저 창들(windows.getAll) bounds 합집합과 교차하면 그대로 유지, 아니면 클램핑 (B) Chrome windows.create에 저장 좌표를 그대로 넘기고 생성 후 windows.get으로 화면 밖이면 보정 (C) 기타 — 어느 정책으로 할지. → 답변: (B) 저장 좌표 그대로 windows.create + 생성 후 windows.get으로 화면 밖이면 보정 (2026-12-09)

## 작업 (Tasks)
- [x] T-01 [P2] 순수 헬퍼 `restoreWindowBounds` 추가 + 단위 테스트 (S1) (2026-12-10)
- [x] T-02 [P2] deps `windows.get` 배선 + `createWindow` 복원 경로·생성 후 대조 (S2·S3) (2026-12-10)
- [x] T-03 [P2] `detached-window.test.ts` 갱신·신규 get 케이스 5종 (S4) (2026-12-10)
- [x] T-04 [P2] 전체 검증 — extension test·typecheck·build(verify-manifest 권한 4개) (S5) (2026-12-10)
- [x] T-05 [P2] 회귀 확인(App.test 3D 버튼 전용)·정합성 1-pass (S6) (2026-12-10)

## 결과
- 저장 bounds 를 클램핑 없이 `windows.create` 에 전달하고 생성 후 `windows.get` 으로 1회 대조(정책 B) — 다른 모니터 위치·크기 복원, 신규 권한·`packages/shared` 변경 0건. 검증: extension test 118/906·typecheck·build(`verify-manifest` ok)·정합성 `조건부-실행` 1-pass PASS_WITH_NOTES.
- 상세: [result.md](result.md)
