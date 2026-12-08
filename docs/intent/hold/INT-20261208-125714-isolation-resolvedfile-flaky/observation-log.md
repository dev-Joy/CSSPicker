# Observation Log: isolation.spec.ts 교차 루트 claim 후 resolvedFile 미설정 간헐 실패 원인 규명

- Intent: [INT-20261208-125714](intent.md)
- 캠페인 ID: C-20261208-154737 / 상태: 완료(유효 B 5회, 대상 재발 0건)
- 관측 소스·승인: 사용자 승인(2026-12-08) 공유 관측 캠페인 — A: monorepo 단독(125715 참고), B: `pnpm test:e2e`(3 intent 공통)
- 금지 준수: retry·`--retries`·timeout 상향 0건

## 1. 실행 기록 (신규 캠페인)

| run_id | 일시 | 단계 | 명령(원문) | HEAD·dirty | 빌드 최신성 | 결과·소요 | 대상 결과 | 실패 지점 | 동반 실패 | 카운트/상태 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| B-r1 | 15:48:26 | B | `pnpm test:e2e` | 80cbc9b / d3eb3faa | mtime 15:03:46~15:32:03(최종 packages 커밋 15:17:06) — stale 아님 | 36 passed(1.2m) / 70s | isolation ✓ | — | 없음 | 유효 |
| B-r2 | 15:49:48 | B | `pnpm test:e2e` | 80cbc9b / d3eb3faa | 동일 | 36 passed(1.1m) / 68s | isolation ✓ | — | 없음 | 유효 |
| B-r3 | 15:51:04 | B | `pnpm test:e2e` | 80cbc9b / d3eb3faa | 동일 | 36 passed(1.1m) / 69s | isolation ✓ | — | 없음 | 유효 |
| B-r4 | 15:52:13 | B | `pnpm test:e2e` | 80cbc9b / d3eb3faa | 동일 | 36 passed(1.1m) / 69s | isolation ✓ | — | 없음 | 유효 |
| B-r5 | 15:53:24 | B | `pnpm test:e2e` | 80cbc9b / d3eb3faa | 동일 | 36 passed(1.1m) / 69s | isolation ✓ | — | 없음 | 유효(캠페인 종료 회차) |

- A 단계(monorepo 프로젝트 단독 5회): **대상 미포함**(`isolation.spec.ts`는 `isolation` 프로젝트 소속) — 단독 회차는 125715 로그에 참고 기록.

## 2. 증거·분류

| run_id | verification/reason(실제값) | 보존 로그 경로 | 보존 artifact 경로 | 관측 증거 발췌 | 원인 분류 | 근거(경로:라인·로그 행) | 승인 여부 | 결정 | 검증 결과 | 잔여 불확실성 | 다음 조치 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| B-r1~B-r5 | 미노출(실패 0건) | `${TMPDIR}csspicker-flaky/20261208-154737/B-r{1..5}.log` | 해당 없음(실패 0건) | `36 passed (1.2m)` → `36 passed (1.1m)` ×4 | 미분류(재발 0건) | B-r*-log `✓ 17 [isolation] › e2e/tests/core/isolation.spec.ts:9:1 (3.3s)` ×5 | 해당 없음 | 수정·quarantine 미적용 | 통과 5/5(유효) | 5회 무재발은 원인 증거가 아님(`verification.resolvedFile` 미설정은 악조건 의존) | 계측값 유지 상태로 후속 관측 지속 |

## 3. 사전 기록 (기준선 HEAD `5cb3abc`, package 0.1.65, Playwright 1.65.2)

- 공통: `pnpm test:e2e` 5회 = `36/0, 36/0, 35/1, 34/2, 36/0 (passed/failed)`; 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124758.log`(회차3), `e2e-20261208-124917.log`(회차4); 사본 `${TMPDIR}csspicker-flaky/obs/`.
- 125714: 회차 3 `isolation.spec.ts:82:12` AssertionError(`verification?.resolvedFile !== undefined`); 회차 4 동반 실패. 현재 HEAD/버전과 섞지 않음 명시.
- 공유 관측 승인(2026-12-08): 승인된 캠페인 B 회차를 125714 plan Step 1의 정상/승인된 E2E 실행으로 간주한다.

## 4. 결정 (캠페인 후)

- 분류: 미분류(재발 0건, 유효 B 5회)
- 근거 인용: B-r1~B-r5 각 `36 passed`, `✓ 17 [isolation] › e2e/tests/core/isolation.spec.ts:9:1 (3.3s)` 5회 — `resolvedFile` 미설정 AssertionError 미재발
- 결정: 수정·quarantine 미적용(미분류 유지, 무재발은 원인 증거가 아님)
- 승인 여부: 제품 코드 수정 없음 → 승인 불요
- 검증 명령·결과: `pnpm typecheck:e2e` exit 0(1s) / `pnpm lint` exit 0(4s) / `npx oxlint e2e/tests/core/symlink.spec.ts` exit 0 / `git diff --stat -- packages/ e2e/playwright.config.ts package.json scripts/` 빈 출력
- 잔여 불확실성: 유효 B 5회 무재발. `isolation` 프로젝트의 교차 루트 claim 시나리오가 5회 모두 정상 경로로 수렴했을 뿐, 악조건(claim 경합) 재현은 보장되지 않는다.
- 다음 조치: 후속 E2E 회차에서 `isolation.spec.ts` 재발 감시, 실패 시 `verification` 객체 계측값으로 원인 분류

## 5. 재관측 obs2 (2026-12-08)

- 환경: HEAD `f901925`(캠페인 중 `ca341c5`→`f901925` v0.1.81 외부 커밋 유입), package 0.1.81, Playwright 1.65.2, workers 1. `pnpm test:e2e` 5회, retry·timeout 변경 없음.
- 무효 사전 시도: 첫 5회는 `e2e/global-setup.ts:97` `CSSPicker E2E build artifacts are stale`로 테스트 전 중단 → `pnpm build`(rc=0, gitignore 산출물만) 후 재실행. 무효 로그 `${TMPDIR}csspicker-flaky/obs2/aborted-stale/`, 빌드 로그 `${TMPDIR}csspicker-flaky/obs2/build.log`.
- 유효 회차: r1~r5 모두 `36 passed`(1.1~1.2m); 로그 `${TMPDIR}csspicker-flaky/obs2/e2e-20261208-184011.log`, `-184119`, `-184226`, `-184333`, `-184443`; 요약 `${TMPDIR}csspicker-flaky/obs2/summary.txt`. 대상 외 실패 0건, 보존 아티팩트 없음(실패 0).
- 분류: 미분류 유지(재발 0/5)
- 근거 인용: obs2 r1~r5 `✓ 17 [isolation] › e2e/tests/core/isolation.spec.ts:9:1` (3.2~3.3s) ×5 — `resolvedFile` 미설정 AssertionError 미재발
- 결정: 수정·quarantine 미적용, hold 유지(재개 조건 미충족). 누적 유효 무재발 10회(B 5회 + obs2 5회)
- 잔여 불확실성: 무재발은 원인 증거가 아니며 저빈도 재발 배제 불가(claim 경합 악조건 재현 미보장).
- 다음 조치: 후속 E2E 회차에서 `isolation.spec.ts` 재발 감시 지속, 실패 시 `verification` 객체 계측값으로 원인 분류
