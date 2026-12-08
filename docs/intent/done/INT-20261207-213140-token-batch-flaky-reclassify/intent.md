---
id: INT-20261207-213140
title: token-batch E2E flaky 재분류(재발 관측 기반)
status: done
priority: P3
created: 2026-12-07
updated: 2026-12-08
updated_at: 2026-12-07T21:31:40+09:00
---

# Intent: token-batch E2E flaky 재분류(재발 관측 기반)

## 문제 (Problem)
- 과거 기록 `docs/intent/done/INT-20261206-185956-note-first-edit-panel-ux/result.md`는 2026-12-07 token-batch 수정 후 2회 연속 실패를 기록했으나, 2026-12-07 재측정에서는 전체 2회 + 단독 2회 총 4회 모두 통과했다(1.8~1.9s).
- 수정 후 전체 스위트 2회 중 1회는 `token-batch.spec.ts:27`에서 `[data-authored-token-hint]` 기대 텍스트 불일치(`기존 토큰 유지 권장: var(--container-3xl) (48rem)`)로 실패하고 다른 1회는 통과해 간헐성은 확인됐으나 실패 조건은 미확정이다.

## 제안 결과 (Proposed outcome)
- 재발 시점에 수집할 로그·아티팩트·환경 항목을 미리 고정하고, 재발 관측 시 그 데이터로 원인을 분류해 수정 또는 quarantine 근거를 남긴다.
- 재발이 없으면 정해진 횟수 통과 근거로 관측 종료를 기록한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: E2E 신뢰도에 의존하는 개발자·후속 세션.
- 시스템: `e2e/tests/ui/token-batch.spec.ts`, `e2e/support/extension.ts`, E2E 문서.

## 제약 (Constraints)
- retry·타임아웃 상향 금지.
- 관측 없는 원인 추정 금지.
- 제품 코드 수정은 승인 필요.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 2026-12-07 기준선 대조에서 남은 E2E 후속 3건(① hover-portal 선행 단계 flake(2D pick·hover 배경) 원인 규명 ② E2E 빌드 산출물 최신성 preflight·baseline 전용 3건 재측정 ③ token-batch 재발 관측 기반 재분류)을 각각 수정 또는 재개 조건으로 남긴다. (출처: `docs/intent/done/INT-20261207-165904-e2e-flaky-tracking-token-batch-hover-portal/result.md` 잔여 리스크 ①·② 및 토큰 배치 판정, 사용자 요청 2026-12-07) (공통 — INT-20261207-213138)
- D-01: 착수 트리거가 재발인 관측 대기형 intent로 분리한다 — 근거: ⑤ 독립 검증·② 재발 시 단독 완료 가능 / 폐기 대안: hover-portal과 묶어 통합 flake intent.
- D-02: 분해 — 그룹 3/3: token-batch 재분류, 근거: ① 독립 결과·② 재발 시 단독 성립 / 폐기 대안: 통합 "UI flake" intent.
- 참조: `e2e/tests/ui/token-batch.spec.ts:16-35`, `e2e/support/extension.ts:53-137`, 로그 `/private/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/opencode/verify-e2e-full.log`·`verify-e2e-full-run2.log`.
- 범위 밖·전제: 재발 전에는 수정·quarantine 결정을 확정하지 않는다. 관측 트리거 없이 원인을 단정하지 않는다.
- 환경·재현: macOS(darwin), headed Chromium, `pnpm test:e2e`; 2026-12-07 측정에서 수정 후 전체 스위트 1차 31 passed/5 failed·2차 34 passed/2 failed, baseline `d46f39f` 30 passed/5 failed·HEAD `9dacf57` 34 passed/2 failed(+기대 실패 1), token-batch 단독·전체 4회 통과 후 전체 스위트 1회 실패. (공통 — INT-20261207-213138)
- 인계 지시: 재발 시점 로그·아티팩트 확보 → 원인 분류 → 수정 또는 quarantine 근거 기록 순서.
- 관련 intent: INT-20261207-213138, INT-20261207-213139

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 재발 관측 절차·수집 항목 고정 (2026-12-08)
- [-] T-02 [P2] 재발 시 원인 분류 및 수정 또는 quarantine 근거 기록 — 재발 미발생(전체 스위트 5회 연속 통과)으로 트리거 없음, 수행 대상 없이 종료 (2026-12-08)

## 결과
- flaky 미재현 종료(5회 연속 통과, 회차 1~5, HEAD `5cb3abc`, 증거: observation-log.md·`${TMPDIR}csspicker-flaky/obs/`) — 완료일 2026-12-08.
- quarantine·테스트·제품 수정 0건, retry/timeout 상향 0건. 범위 밖 동반 실패 3건은 후속 후보로 기록.
상세: [result.md](result.md)
