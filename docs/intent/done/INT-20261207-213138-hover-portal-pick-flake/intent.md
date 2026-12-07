---
id: INT-20261207-213138
title: hover-portal 선행 단계 flake(2D pick·hover 배경) 원인 규명
status: done
priority: P2
created: 2026-12-07
updated: 2026-12-08
updated_at: 2026-12-07T21:31:38+09:00
---

# Intent: hover-portal 선행 단계 flake(2D pick·hover 배경) 원인 규명

## 문제 (Problem)
- `e2e/tests/ui/hover-portal.spec.ts`는 2026-12-07 수정 후에도 전체 스위트 실행 3회에서 모두 실패했고, 실패 지점이 `:73`(3D `SNAPSHOT_3D_RESULT` 21.6s) → `:40`(2D pick, `data-cp-force-hover` 미출현·`react-fiber-not-found`) → `:70`(hover 배경색 `oklch(0.588 0.158 241.966)` 미변경)으로 실행마다 이동했다.
- 같은 spec 단독 실행은 재빌드 후 2.9s 통과, `--repeat-each=3`은 2 pass / 1 fail(`:70`)로, 전체 스위트 맥락의 비결정성이 남아 있다.
- 원인은 미확정이다. `e2e/support/ui.ts:251-257`이 `OVERLAY_PICK_MODE` 중계 직후 즉시 클릭하며 main-world 핸드셰이크 대기가 없다는 가설만 있고 검증되지 않았다.

## 제안 결과 (Proposed outcome)
- `:40`(2D pick)·`:70`(hover 배경) 실패 모드별 재현 조건을 고정하고 제품 레이스/하네스 레이스/환경 변동 중 어디인지 근거로 분류한다.
- 원인이 하네스에 있으면 e2e 범위 최소 수정, 제품 코드에 있으면 수정 없이 승인 요청으로 중단한다.
- 전체 스위트 `pnpm test:e2e`에서 hover-portal 통과를 확인하고, 미해결 시 재개 조건을 기록한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: E2E 결과를 릴리스 판단 근거로 쓰는 개발자·후속 세션.
- 시스템: `e2e/support/ui.ts`, `e2e/tests/ui/hover-portal.spec.ts`, 연관 제품 pick/fiber 경로(수정은 승인 후).

## 제약 (Constraints)
- flaky 은폐 목적의 retry·전역 타임아웃 상향 금지.
- 제품 코드 수정은 별도 승인 필수.
- 재현 조건(commit·빌드 산출물 상태·환경)을 결과와 함께 기록.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 2026-12-07 기준선 대조에서 남은 E2E 후속 3건(① hover-portal 선행 단계 flake(2D pick·hover 배경) 원인 규명 ② E2E 빌드 산출물 최신성 preflight·baseline 전용 3건 재측정 ③ token-batch 재발 관측 기반 재분류)을 각각 수정 또는 재개 조건으로 남긴다. (출처: `docs/intent/done/INT-20261207-165904-e2e-flaky-tracking-token-batch-hover-portal/result.md` 잔여 리스크 ①·② 및 토큰 배치 판정, 사용자 요청 2026-12-07)
- D-01: 원인 규명 결과에 따라 테스트 전용 수정 또는 quarantine을 결정하고, 제품 코드가 필요하면 즉시 중단해 승인 요청한다 — 근거: flaky 은폐 방지 / 폐기 대안: retry 횟수 상향.
- D-02: 분해 — 그룹 1/3: hover-portal 선행 flake 원인 규명, 근거: ① 독립 결과·③ 변경 경로(ui pick 헬퍼) 분리 / 폐기 대안: token-batch와 묶어 단일 "UI flake" intent.
- 참조: `e2e/tests/ui/hover-portal.spec.ts:12`, `e2e/support/ui.ts:251-257`, `packages/extension/lib/fiber/resolve-react-target.ts:39`, 로그 `/private/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/opencode/verify-e2e-full.log`·`verify-e2e-full-run2.log`·`e2e-head-9dacf57-worktree.log`.
- 범위 밖·전제: E2E 신규 시나리오·CI 파이프라인 도입 제외. 제품 코드 수정은 승인 전 범위 밖이며, `:40`/`:70` 실패가 제품 회귀인지 여부는 미확정 전제다.
- 환경·재현: macOS(darwin), headed Chromium, `pnpm test:e2e`; 2026-12-07 측정에서 수정 후 전체 스위트 1차 31 passed/5 failed·2차 34 passed/2 failed, baseline `d46f39f` 30 passed/5 failed·HEAD `9dacf57` 34 passed/2 failed(+기대 실패 1), token-batch 단독·전체 4회 통과 후 전체 스위트 1회 실패.
- 인계 지시: 먼저 전체 스위트에서 `:40`/`:70` 실패 모드를 재현·기록하고, 원인 분류 후 수정 또는 승인 요청 순서로 진행한다.
- 관련 intent: INT-20261207-213139, INT-20261207-213140

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P1] 실패 모드별(`:40` pick·`:70` hover 배경) 재현 조건 고정 및 원인 분류 — 기준 스냅샷·빌드 기준 고정(worktree 또는 extension 재빌드 택1)·전체 스위트 3회+단독 `--repeat-each=10` 측정·e2e 임시 계측으로 H1~H3 판별 후 M1/M2 분류 (plan S-01~S-04 · FR-1~FR-3 / AC-1·AC-2·AC-7) (2026-12-08 — M1 `:40` 하네스(C1) 분류, M2 `:70` 재현 0건 미확정)
- [x] T-02 [P2] 테스트 전용 최소 수정 또는 재개 조건 기록(제품 코드 필요 시 승인 요청) — 분류별 분기: 하네스 → `e2e/` 최소 수정(`pickFromSidePanel` 시그니처 유지·기존 헬퍼 재사용)·계측 제거 / 제품 → `packages/**` 0건 중단·승인 요청 / 미확정 → 재개 조건 기록 (plan S-05a·S-05b·S-05c · FR-4~FR-6 / AC-6~AC-8) (depends: T-01) (2026-12-08 — S-05a 하네스 경로: `e2e/support/ui.ts` `hoverPickTarget` 추가·계측 제거, 커밋 `7e15bf5`)
- [x] T-03 [P2] 하네스 수정 경로 검증 — 전체 스위트 3회 연속·단독 10/10 pass, 설정 diff 0줄·`packages/` diff 스냅샷 동일, `pnpm lint`·`pnpm typecheck` exit 0, §A `조건부-실행` 1-pass (plan S-06 · AC-3~AC-6·AC-9; S-05b/S-05c 종료 시 `[-]`) (depends: T-02) (2026-12-08 — 전체 3회 hover-portal 3/3·단독 10/10, AC-9 PASS_WITH_NOTES)

## 결과
- 완료일: 2026-12-08 — M1(`:40`)을 하네스 레이스(C1: hover 반영 전 click → overlay `cachedPoint` stale 좌표 pick)로 분류하고 `e2e/support/ui.ts` `hoverPickTarget`(+36줄, `pickFromSidePanel` 시그니처 불변)로 수정(커밋 `7e15bf5`), `packages/` diff 0·retry/timeout 변경 0.
- 검증: 수정 후 전체 스위트 3회 hover-portal 3/3·단독 `--repeat-each=10` 10/10, M2(`:70`)는 재현 0건으로 미확정(재개 조건 기록), 게이트 `조건부-실행` 1-pass PASS_WITH_NOTES. 후속: 제품 pick 레이스·`driver.resolution` stale `test.fail` 신규 intent 2건.
- 상세: [result.md](result.md)
