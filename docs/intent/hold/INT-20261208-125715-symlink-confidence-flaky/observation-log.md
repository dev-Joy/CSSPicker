# Observation Log: symlink.spec.ts 로컬 Button confidence ambiguous 간헐 실패 원인 규명

- Intent: [INT-20261208-125715](intent.md)
- 캠페인 ID: C-20261208-154737 / 상태: 완료(유효 B 5회 연속 통과, 재발 0건)
- 관측 소스·승인: 사용자 승인(2026-12-08) 공유 관측 캠페인 — A: monorepo 단독(125715 참고), B: `pnpm test:e2e`(3 intent 공통)
- 금지 준수: retry·`--retries`·timeout 상향 0건

## 1. 실행 기록 (신규 캠페인)

| run_id | 일시 | 단계 | 명령(원문) | HEAD·dirty | 빌드 최신성 | 결과·소요 | 대상 결과 | 실패 지점 | 동반 실패 | 카운트/상태 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| A-r1 | 15:48:01 | A(참고) | `pnpm exec playwright test --config=e2e/playwright.config.ts --project=monorepo` | 80cbc9b / d3eb3faa | mtime 15:03:46~15:32:03(최종 packages 커밋 15:17:06) — stale 아님 | 2 passed(3.6s) / 4s | `Running 2 tests` 확인, symlink ✓ | — | — | 참고(단독)·카운트 제외 |
| A-r2 | 15:48:08 | A(참고) | 동일 | 80cbc9b / d3eb3faa | 동일 | 2 passed(3.1s) / 4s | symlink ✓ | — | — | 참고(단독)·카운트 제외 |
| A-r3 | 15:48:12 | A(참고) | 동일 | 80cbc9b / d3eb3faa | 동일 | 2 passed(3.1s) / 3s | symlink ✓ | — | — | 참고(단독)·카운트 제외 |
| A-r4 | 15:48:15 | A(참고) | 동일 | 80cbc9b / d3eb3faa | 동일 | 2 passed(3.1s) / 4s | symlink ✓ | — | — | 참고(단독)·카운트 제외 |
| A-r5 | 15:48:19 | A(참고) | 동일 | 80cbc9b / d3eb3faa | 동일 | 2 passed(3.1s) / 4s | symlink ✓ | — | — | 참고(단독)·카운트 제외 |
| B-r1 | 15:48:26 | B | `pnpm test:e2e` | 80cbc9b / d3eb3faa | 동일 | 36 passed(1.2m) / 70s | symlink ✓ | — | 없음 | 유효·연속 1 |
| B-r2 | 15:49:48 | B | `pnpm test:e2e` | 80cbc9b / d3eb3faa | 동일 | 36 passed(1.1m) / 68s | symlink ✓ | — | 없음 | 유효·연속 2 |
| B-r3 | 15:51:04 | B | `pnpm test:e2e` | 80cbc9b / d3eb3faa | 동일 | 36 passed(1.1m) / 69s | symlink ✓ | — | 없음 | 유효·연속 3 |
| B-r4 | 15:52:13 | B | `pnpm test:e2e` | 80cbc9b / d3eb3faa | 동일 | 36 passed(1.1m) / 69s | symlink ✓ | — | 없음 | 유효·연속 4 |
| B-r5 | 15:53:24 | B | `pnpm test:e2e` | 80cbc9b / d3eb3faa | 동일 | 36 passed(1.1m) / 69s | symlink ✓ | — | 없음 | 유효·연속 5 → 목표 달성·종료 |

## 2. 증거·분류

| run_id | verification/reason(실제값) | 보존 로그 경로 | 보존 artifact 경로 | 관측 증거 발췌 | 원인 분류 | 근거(경로:라인·로그 행) | 승인 여부 | 결정 | 검증 결과 | 잔여 불확실성 | 다음 조치 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| A-r1~A-r5 | 미노출(실패 0건) | `${TMPDIR}csspicker-flaky/20261208-154737/A-r{1..5}.log` | 해당 없음(실패 0건) | `2 passed (3.6s)` → `2 passed (3.1s)` ×4 | 미분류(재발 0건) | A-r*-log `✓ 2 [monorepo] › e2e/tests/core/symlink.spec.ts:38:1` | 해당 없음 | 수정·quarantine 미적용 | 미해당(참고 단독) | A 단독 5회 통과는 전체 스위트 조건 재현이 아님 | B 결과로 갈음 |
| B-r1~B-r5 | 미노출(실패 0건) | `${TMPDIR}csspicker-flaky/20261208-154737/B-r{1..5}.log` | 해당 없음(실패 0건) | `36 passed (1.2m)` → `36 passed (1.1m)` ×4 | 미분류(재발 0건) | B-r*-log `✓ 25 [monorepo] › e2e/tests/core/symlink.spec.ts:38:1 (1.5~1.6s)` ×5 | 해당 없음 | 수정·quarantine 미적용 | 통과 5/5(연속·유효) | 5회 무재발은 원인 증거가 아니며 저빈도 재발 배제 불가 | 계측 유지 상태에서 후속 관측 지속 |

## 3. 사전 기록 (기준선 HEAD `5cb3abc`, package 0.1.65, Playwright 1.65.2)

- 공통: `pnpm test:e2e` 5회 = `36/0, 36/0, 35/1, 34/2, 36/0 (passed/failed)`; 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124758.log`(회차3), `e2e-20261208-124917.log`(회차4); 사본 `${TMPDIR}csspicker-flaky/obs/`.
- 125715: 회차 4 Playwright 프로젝트 `monorepo`에서 `symlink.spec.ts` local confidence 단언 실패, 실제 `ambiguous`(기대 `["exact","anchored"]`), reason `미노출(계측 전)`, `e2e/.artifacts`에 symlink 산출물 없음.

## 4. 결정 (캠페인 후)

- 분류: 미분류(재발 0건, 유효 B 5회)
- 근거 인용: B-r1~B-r5 각 `36 passed`, `✓ 25 [monorepo] › e2e/tests/core/symlink.spec.ts:38:1` 5회 연속 — local Button confidence `ambiguous` 실패 미재발, `confidence`/`reason` 계측 미노출(실패 회차 0건)
- 결정: 수정·quarantine 미적용(미분류 유지, 무재발은 원인 증거가 아님)
- 승인 여부: 제품 코드 수정 없음 → 승인 불요
- 검증 명령·결과: `pnpm typecheck:e2e` exit 0(1s) / `pnpm lint` exit 0(4s) / `npx oxlint e2e/tests/core/symlink.spec.ts` exit 0 / `git diff --stat -- packages/ e2e/playwright.config.ts package.json scripts/` 빈 출력
- 잔여 불확실성: 유효 B 5회 무재발. 재발 빈도가 낮으면 5회로 배제 불가하며, A 단독 5회 통과는 전체 스위트 조건(병렬 워커·부하) 재현이 아니다.
- 다음 조치: `symlink.spec.ts`의 `verificationDiagnostic` 계측 유지 상태로 후속 E2E 회차에서 재발 감시(실패 시 confidence/reason 원문으로 즉시 분류)

## 5. 재관측 obs2 (2026-12-08)

- 환경: HEAD `f901925`(캠페인 중 `ca341c5`→`f901925` v0.1.81 외부 커밋 유입), package 0.1.81, Playwright 1.65.2, workers 1. `pnpm test:e2e` 5회, retry·timeout 변경 없음.
- 무효 사전 시도: 첫 5회는 `e2e/global-setup.ts:97` `CSSPicker E2E build artifacts are stale`로 테스트 전 중단 → `pnpm build`(rc=0, gitignore 산출물만) 후 재실행. 무효 로그 `${TMPDIR}csspicker-flaky/obs2/aborted-stale/`, 빌드 로그 `${TMPDIR}csspicker-flaky/obs2/build.log`.
- 유효 회차: r1~r5 모두 `36 passed`(1.1~1.2m); 로그 `${TMPDIR}csspicker-flaky/obs2/e2e-20261208-184011.log`, `-184119`, `-184226`, `-184333`, `-184443`; 요약 `${TMPDIR}csspicker-flaky/obs2/summary.txt`. 대상 외 실패 0건, 보존 아티팩트 없음(실패 0).
- 분류: 미분류 유지(재발 0/5)
- 근거 인용: obs2 r1~r5 `✓ 25 [monorepo] › e2e/tests/core/symlink.spec.ts:38:1` (1.5~1.6s) ×5 — local confidence `ambiguous` 실패 미재발, `verificationDiagnostic` 미출력(실패 없음)
- 결정: 수정·quarantine 미적용, hold 유지(재개 조건 미충족). 누적 유효 무재발 10회(B 5회 + obs2 5회)
- 잔여 불확실성: 무재발은 원인 증거가 아니며 저빈도 재발 배제 불가.
- 다음 조치: `verificationDiagnostic` 계측 유지 상태로 후속 E2E 회차에서 재발 감시 지속(실패 시 confidence/reason 원문으로 즉시 분류)
