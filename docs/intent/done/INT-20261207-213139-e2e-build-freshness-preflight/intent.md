---
id: INT-20261207-213139
title: E2E 빌드 산출물 최신성 preflight 및 baseline 전용 3건 재측정
status: done
priority: P2
created: 2026-12-07
updated: 2026-12-08
updated_at: 2026-12-07T21:31:39+09:00
---

# Intent: E2E 빌드 산출물 최신성 preflight 및 baseline 전용 3건 재측정

## 문제 (Problem)
- 2026-12-07 기준선 대조에서 메인 트리 HEAD 실행이 낡은 `packages/extension/output/chrome-mv3`(mtime 2026-12-07T19:48:45)로 수행되어 정합성 1차 판정이 FAIL했고, 같은 spec이 20:51:46 재빌드 후 21.6s 타임아웃 실패에서 2.9s 통과로 바뀌었다.
- `e2e/global-setup.ts`는 필수 산출물의 존재만 확인하고 소스 commit 대비 최신성(mtime·stale 여부)은 검사하지 않는다.
- baseline `d46f39f`에서만 실패하고 HEAD `9dacf57`에서 통과한 3건(`isolation.spec.ts:9`, `mui-portal.spec.ts:6`, `symlink.spec.ts:18`)의 원인은 "status 혼합 빌드 산출물" 가설로만 남아 검증되지 않았다.

## 제안 결과 (Proposed outcome)
- E2E 실행 전 산출물 최신성을 검사하거나 실행 전 빌드를 강제하는 가드를 e2e 범위에 도입하고, 미충족 시 명확한 안내를 출력한다.
- baseline 전용 3건을 신규 빌드 조건에서 재측정해 가설을 검증 또는 기각하고 근거를 남긴다.
- 빌드 선행 조건을 포함한 측정 절차를 문서로 고정한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: E2E 결과로 릴리스 판단을 하는 개발자·후속 세션.
- 시스템: `e2e/global-setup.ts`, `e2e/scripts/`, `e2e/support/paths.ts`, E2E 문서.

## 제약 (Constraints)
- 제품 코드 변경 금지(승인 전).
- flaky 은폐·일괄 타임아웃 상향 금지.
- E2E 실행 시간 단축 리팩토링과 CI 파이프라인 도입은 범위 밖.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 2026-12-07 기준선 대조에서 남은 E2E 후속 3건(① hover-portal 선행 단계 flake(2D pick·hover 배경) 원인 규명 ② E2E 빌드 산출물 최신성 preflight·baseline 전용 3건 재측정 ③ token-batch 재발 관측 기반 재분류)을 각각 수정 또는 재개 조건으로 남긴다. (출처: `docs/intent/done/INT-20261207-165904-e2e-flaky-tracking-token-batch-hover-portal/result.md` 잔여 리스크 ①·② 및 토큰 배치 판정, 사용자 요청 2026-12-07) (공통 — INT-20261207-213138)
- D-01: 최신성 preflight 도입과 baseline 3건 재측정을 한 intent로 묶는다 — 근거: ④ stale build 가설 검증 결과가 preflight 설계 근거 / 폐기 대안: 결과 문서 기록만 남김.
- D-02: 분해 — 그룹 2/3: E2E 빌드 최신성·baseline 재측정, 근거: ① 독립 결과·③ e2e 실행 파이프라인 동일 변경 단위 / 폐기 대안: hover-portal·token-batch와 단일 "E2E 신뢰성" intent.
- 참조: `e2e/global-setup.ts:5-49`, `e2e/support/paths.ts:12`, `e2e/scripts/install-fixtures.mjs`, 로그 `/private/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/opencode/verify-rebuild.log`·`e2e-baseline-d46f39f.log`·`e2e-head-9dacf57-worktree.log`.
- 범위 밖·전제: CI 파이프라인 도입 제외. baseline 3건이 제품 회귀인지 여부는 재측정 전 미확정이다.
- 환경·재현: macOS(darwin), headed Chromium, `pnpm test:e2e`; 2026-12-07 측정에서 수정 후 전체 스위트 1차 31 passed/5 failed·2차 34 passed/2 failed, baseline `d46f39f` 30 passed/5 failed·HEAD `9dacf57` 34 passed/2 failed(+기대 실패 1), token-batch 단독·전체 4회 통과 후 전체 스위트 1회 실패. (공통 — INT-20261207-213138)
- 인계 지시: stale build 현황 재현 → preflight 설계·최소 구현 → baseline 3건 재측정 → 근거 기록 순서.
- 관련 intent: INT-20261207-213138, INT-20261207-213140

## 미해결 질문 (Open questions)
- 없음

## 결과
- 완료일: 2026-12-08 — `e2e/support/build-freshness.ts` 신규·`e2e/global-setup.ts` 최신성 preflight(stale 시 산출물·입력 경로·빌드 명령 안내 후 중단)·`e2e/README.md` 측정 절차 문서화, 커밋 `fb6dccf`(v0.1.59), `packages/`·의존성 변경 0건.
- 검증: AC-1~AC-6·AC-8 Pass, AC-7 조건부 Pass(사전 lint 위반 213140 처리), baseline `d46f39f` 신규 빌드 3 passed로 "status 혼합 빌드 산출물" 가설 검증, 게이트 `조건부-실행` 1-pass PASS_WITH_NOTES.
- 상세: [result.md](result.md)

## 작업 (Tasks)
- [x] T-01 [P1] stale build 재현 및 preflight 요구 정리 (plan S1 · FR-1 근거·spec §9 실측) (2026-12-08)
- [x] T-02 [P1] E2E 산출물 최신성 검사 또는 실행 전 빌드 강제 최소 구현 — D-S1 "최신성 검사" 선택(`e2e/support/build-freshness.ts` 신규·`e2e/global-setup.ts`·`e2e/README.md`) (plan S2·S3·S4·S5 · FR-1~FR-5 / AC-1~AC-8) (depends: T-01) (2026-12-08, `fb6dccf`)
- [x] T-03 [P2] baseline 전용 3건 재측정 및 가설 검증·기록 (plan S5·S6·S7 · FR-5·FR-6 / AC-8·AC-9) (depends: T-02) (2026-12-08, baseline `d46f39f` 3 passed — 가설 검증)
