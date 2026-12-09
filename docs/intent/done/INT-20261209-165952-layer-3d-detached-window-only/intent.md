---
id: INT-20261209-165952
title: 3D 레이어 뷰 별도 창 전용화 (SidePanel 3D·Overlay 모드 제거)
status: done
priority: P2
created: 2026-12-09
updated: 2026-12-09
updated_at: 2026-12-09T16:59:52+09:00
---

# Intent: 3D 레이어 뷰 별도 창 전용화 (SidePanel 3D·Overlay 모드 제거)

## 문제 (Problem)
- SidePanel 폭이 좁아 SidePanel 안 3D 레이어 뷰의 실사용이 어렵다(영향: CSSPicker 확장 사용자).
- SidePanel/Overlay/window 3모드 배타 처리 로직(containerMode 전환·플레이스홀더·스냅샷 구독 skip·재QUERY 등)이 복잡해 유지보수 부담이 크다(영향: 확장 유지보수 담당자).

## 제안 결과 (Proposed outcome)
- SidePanel 3D 영역에는 [3D 뷰 열기] 버튼(창이 열려 있으면 '창으로 이동')만 남고, 3D는 별도 창에서만 표시된다.
- Overlay 진입점·동기화가 제거된다.
- 불필요해진 containerMode 전환·SidePanel 플레이스홀더("별도 창에서 표시 중")·window 모드 스냅샷 구독 skip(`lib/layer-3d/active-view.ts` shouldConsumeSnapshot)·controller reset의 'window' 모드 보존·SidePanel focus/visibility 재QUERY 등이 정리된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 확장에서 3D 레이어 뷰를 여는 사용자.
- `packages/extension/entrypoints/sidepanel/App.tsx`(3D 섹션, handleOpenOverlay, handleOpenWindow, TOGGLE_OVERLAY_MODE)
- `packages/extension/components/layer-3d/CameraControls.tsx`(Overlay 버튼·onOpenWindow)
- `packages/extension/lib/layer-3d/controller.ts`(setContainerMode·toggleOverlay·reset)
- `packages/extension/lib/layer-3d/overlay-sync.ts`
- `packages/extension/lib/messages/install-content.ts`(TOGGLE_OVERLAY 처리)
- `packages/extension/lib/layer-3d/active-view.ts`(shouldConsumeSnapshot)
- `packages/shared/src/schemas/layer-3d.ts:13`(ViewerContainerModeSchema 'sidepanel'|'overlay'|'window' — 값 축소 시 공개 계약 변경)

## 제약 (Constraints)
- 권한 4개 유지: `["sidePanel","activeTab","debugger","storage"]` (tabs·windows 추가 금지, `packages/extension/scripts/verify-manifest.mjs`가 정확히 4개 검사)
- 스냅샷·스크린샷·복제 DOM은 메모리 전용, storage는 창 bounds 4필드(left/top/width/height)만 (`packages/extension/lib/layer-3d/window-bounds.ts:109` 단일 쓰기)
- sender.id·tabId 바인딩 검증 유지 (`lib/background/detached-window.ts:139-166`, `lib/messages/background-router.ts:228-249`)
- 루트 AGENTS.md §4 코드 컨벤션 준수, shared 계약 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7 선갱신
- ViewerContainerModeSchema 값 축소는 공개 계약 변경이므로 위 §6.1.7 선갱신 후 `packages/shared`에 반영한다(`packages/shared` 수정 시 전체 `pnpm test`·`pnpm typecheck`).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 사용자 "SidePanel은 너무 좁아서 필요없지않나 싶어" / "나도 바뀌는구조가 좋은거같아" / "내가 생각한 3d 레이어는 아니긴하다" — 3D 레이어 뷰를 별도 창 전용으로 바꾸고 현재 3D 뷰 가독성 문제를 재설계로 해결 (출처: 대화 요청 2026-12-09)
- 원 요구(선행): INT-20261206-005147(3D 레이어 뷰 별도 데스크탑 창 모드, done, `feature/INT-20261206-005147-layer-3d-detached-window` @ `d19919d`·`992e27d`, main 미머지)
- D-01: Overlay 모드 제거(별도 창 하나만 3D 표시 위치) — 근거: 사용자 확정(2026-12-09) / 폐기 대안: Overlay 유지
- D-02: 3D 형태 = 실제 화면 층 쌓기(Firefox/Edge 3D View 유사) — 근거: 사용자 확정(2026-12-09), 현 3D 뷰 가독성 문제 / 폐기 대안: z-index·쌓임 맥락 구조 뷰 / 둘 다 전환
- D-03: SidePanel 3D 제거·별도 창 전용화 — 근거: 사용자 확정(2026-12-09), SidePanel이 좁음 / 폐기 대안: 현 구조(SidePanel/Overlay/window 3모드) 유지
- D-04: 분해 — 그룹 1/3: ①SidePanel 3D 렌더링 제거·②Overlay 모드 제거 묶음, 근거: ③ 동일 변경 단위(containerMode 배타 로직 같은 규칙 개정)·① 결과 공유 / 폐기 대안: ①·② 분리
- 참조: `packages/shared/src/schemas/layer-3d.ts:13` ViewerContainerModeSchema 'sidepanel'|'overlay'|'window' (선행 작업 보고 기준 라인 — 착수 시 재확인)
- 참조: `lib/layer-3d/active-view.ts` shouldConsumeSnapshot — window 모드 스냅샷 구독 skip (선행 작업 보고 기준)
- 범위 밖·전제: 3D 렌더 형태 재설계·캡처 안정화는 INT-20261209-165953, 다중 모니터 위치 복원은 INT-20261209-165954 소관. 전제: 선행 INT-20261206-005147 브랜치는 main 미머지 상태이며 영향 경로 라인은 선행 작업 보고 기준이다.
- 환경·재현: Playwright 검증(INT-20261206-005147 tester): 프로젝트 E2E stack fixture(vite-react19-shadcn-tw4), 사이드패널은 일반 탭(sidepanel.html)으로 열림. 스크린샷 `/private/tmp/claude-501/s/846439057988/scratchpad/pw/s1-popup.png`에서 별도 창 3D가 어두운 격자 위 외곽선 박스·기울어진 라벨만 표시, 3D 영역이 창 높이의 약 1/3, 하단 절반 공백.
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 spec/plan 산출(Spec/Plan Gate). 권장 순서: 그룹 1(본 intent) → 그룹 2(INT-20261209-165953) → 그룹 3(INT-20261209-165954). 선행 브랜치 main 머지 후 착수 권장, 착수 시 영향 경로 라인 재확인.
- 관련 intent: INT-20261209-165953, INT-20261209-165954

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 3D 레이어 뷰 별도 창 전용화 — plan §2 Step 1~10 (plan §3 매핑, 하위 항목은 Step 묶음)
  - [x] Step 1~2: 계약 문서 §6.1.7 선갱신 → shared `ViewerContainerModeSchema` `'overlay'` 제거·테스트 (FR-12, AC-06)
  - [x] Step 3·7: extension 상태(controller·active-view·view-state) 정리 및 DetachedLayer3DApp 정합 (FR-08, FR-13)
  - [x] Step 4: Overlay 3D 경로·overlay-stage/overlay-sync·메시지 항목 제거 (FR-09~FR-11, AC-04, AC-05)
  - [x] Step 5: CameraControls Overlay/Window props·버튼 제거 (FR-07)
  - [x] Step 6: SidePanel 3D 섹션 → [3D 뷰 열기]/[창으로 이동] 버튼 전용화 (FR-01~FR-06, AC-01~AC-03)
  - [x] Step 8~10: 단위·E2E 테스트 갱신 및 전체 검증(DoD) (AC-07~AC-10)

## 결과 (Result)
- SidePanel 3D·Overlay 모드를 제거하고 3D 레이어 뷰를 별도 창 전용으로 전환 완료(Tier 3, `ViewerContainerModeSchema` 2값 축소, pnpm test·e2e 49 passed, 정합성 2-pass PASS_WITH_NOTES). 완료일: 2026-12-09
- 상세: [result.md](result.md)
