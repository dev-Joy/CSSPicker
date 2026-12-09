# Result: perf 가드 표본 부족·병렬 경합 플래키 대응 (이벤트 루프 p99)

- Intent: [INT-20261208-235225](intent.md) | 완료일: 2026-12-09 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약

- `changes.perf.test.ts` 부하 구간을 18라운드 × 150ms(2.7초)로 늘리고 라운드 루프를 순차화해 표본을 1~5에서 250 내외로 확보했다(라운드 내부 24건 병렬 유지).
- `count > 0` 단언을 `samples >= MIN_SAMPLES(50)` 하한 단언으로 대체하고 p99 `> 0`·`<= budget` 단언, 워밍업 5회 → `reset()` 순서, 로그 7필드를 그대로 유지했다.
- 배율 미설정·`CSSPICKER_PERF_BUDGET_SCALE=2` 두 조건의 병렬(`pnpm test`∥`pnpm build`) 6라운드에서 flake 0건(최대 p99 14.57ms < budget 100ms) — 런타임·`packages/shared`·`vitest.config.ts` 변경 0건.

## 변경 산출물

| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/daemon/src/routes/changes.perf.test.ts` | 수정 | `ROUNDS=18`·`ROUND_DELAY_MS=150`·`MIN_SAMPLES=50` 추가, 로컬 `delay()`, 라운드 순차 루프, `samples>=MIN_SAMPLES` 하한 단언, 429 0건 단언 |

## 검증 결과

| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 2 산정·§2 Steps 1–8·§4 게이트 `조건부-실행` |
| 정적 분석·린트 | Pass | `pnpm lint` Exit 0 · `pnpm typecheck` Exit 0 (`zAgent-code-tester` 원시 출력) |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/daemon test` Exit 0 (51 files / 508 tests, 3.19s) · 대상 파일 소요 3.0~4.5s(≤15s) (`zAgent-code-tester` 원시 출력) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: 비F-E — 데몬 테스트 파일 단일 변경으로 브라우저 UI 무영향) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: `~/.zAgentSet` 배포 자산 변경 없음) / 인코딩: 대상 문서 CR 0·UTF-8 No BOM 확인 | 본 회차 `grep -c $'\r'` 결과 |
| 정합성 게이트 | `조건부-실행` / 근거: 저위험 ③ 미충족(FR 5 + AC 6 = 11건 > 3건, `docs/intent/` 연계) / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES`(신규 결함 0건, 비차단 NOTE 3) | 판정 리포트 요약 |

## AC 실측 기록

| AC | 결과 | 증거 |
| :--- | :--- | :--- |
| AC-1 (표본 ≥100) | Pass | 격리 3회 `samples` 252 / 257 / 256 |
| AC-2 (하한 단언 + 예산 계약 유지) | Pass | `MIN_SAMPLES=50` 단언, `p99>0`·`p99<=BUDGET_MS*readPerfBudgetScale()` 유지 |
| AC-3 (daemon 테스트·실행 예산) | Pass | Exit 0, 51 files / 508 tests(3.19s), 파일 소요 3.0~4.5s(≤15s) |
| AC-4 (병렬 6라운드 flake 0) | Pass | 아래 표(배율 미설정 3회 + `scale=2` 3회, flake 0건) |
| AC-5 (로그 7필드) | Pass | `p50/p99/max/budget/scale/requests/samples` 형식·ms 단위 유지 |
| AC-6 (429 0건) | Pass | 429 0건 단언 존재, 9+6라운드 관측 0건 · 부하 432요청·864 PendingChange(<1,000) |

**AC-4 병렬 6라운드 실측** (라운드 시작 `load1` 2.17 → 20.07, 유휴 상태 재측정)

| 조건 | 회차 | p99 | samples | budget | 결과 |
| :--- | :---: | ---: | ---: | ---: | :--- |
| 배율 미설정(`scale=1`) | 1 | 12.12ms | 263 | 50ms | Exit 0 |
| 배율 미설정(`scale=1`) | 2 | 12.20ms | 262 | 50ms | Exit 0 |
| 배율 미설정(`scale=1`) | 3 | 12.73ms | 256 | 50ms | Exit 0 |
| `CSSPICKER_PERF_BUDGET_SCALE=2` | 1 | 14.29ms | 248 | 100ms | Exit 0 |
| `CSSPICKER_PERF_BUDGET_SCALE=2` | 2 | 11.53ms | 263 | 100ms | Exit 0 |
| `CSSPICKER_PERF_BUDGET_SCALE=2` | 3 | 14.57ms | 252 | 100ms | Exit 0 |

**AC-4 선행 실패 기록(삭제하지 않고 보존)**: 1차 병렬 측정 1회에서 `TestTimeoutError: Test timed out in 120000ms` + `[vitest-pool]: Failed to terminate forks worker ... Timeout waiting for worker to respond`(동반 9파일 300초 워커 타임아웃)가 발생했다. 원인은 호스트 `load average 33~35`로 인한 워커 풀 기아이며 **p99 예산 초과가 아니다**(동 회차 p99 최대 30.16ms < 50ms). 동일 조건 재측정에서 통과했다.

## 잔여 리스크 및 후속

- 후속 intent 후보: 전역 in-flight 상한 16 < 동시 24 구조상 `concurrency-limit` 429 경로가 이론적으로 존재(9+6라운드 관측 0건) — 부하 규모를 더 키울 때 재검토.
- 알려진 제약:
  - T-04(vitest 격리·타임아웃 조정) 미적용 — 표본 확대(150ms×18)로 해소되어 불필요하며 타임아웃 `120_000` 유지.
  - 문서 NOTE 3건: 단언 순서 목록에 429 단언 누락, `7~8ms/라운드` 계측 근거 표기, plan §4 조건 ① 표현.
- 롤백: `git checkout -- packages/daemon/src/routes/changes.perf.test.ts`(테스트 1파일 단일 변경).

## 참조

- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 부재) · 커밋/PR: `108ff8f`
- 브랜치·커밋: `kjuhee-dev-20261209-0121/1123-perf-guard-sample-hardening` / `108ff8f`
