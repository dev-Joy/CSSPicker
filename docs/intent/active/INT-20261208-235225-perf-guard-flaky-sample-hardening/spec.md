# Spec: perf 가드 표본 부족·병렬 경합 플래키 대응 (이벤트 루프 p99)

- Intent: [INT-20261208-235225](intent.md) | Status: planned | 작성일: 2026-12-09
- Intent updated_at: 2026-12-08T23:55:25+09:00

## 1. 개요

- `packages/daemon/src/routes/changes.perf.test.ts`는 워밍업 5회 → `histogram.reset()` → 동시 24건 × 18라운드(라운드 간 150ms) `POST /changes` 부하로 이벤트 루프 지연을 측정하고, p99를 `BUDGET_MS * readPerfBudgetScale()` 예산과 비교하는 성능 가드다.
- 기존 구현(`ROUNDS = 3`, 라운드 간 지연 없음)의 부하 윈도는 약 10ms(24 × 3라운드)이고 히스토그램 해상도가 10ms(`:31`)이므로 표본이 `samples=1`에 머물렀다. 현행 구현(`ROUNDS = 18`·`ROUND_DELAY_MS = 150`)은 지연 합 2.7초에 라운드 처리(≈7~8ms/라운드)를 더해 부하 윈도 ≈2.9초, 표본 248~263을 실측했다. 표본이 적으면 p99 분해능이 낮아 판정이 통계적으로 불안정하다.
- 격리 실행 5회는 연속 통과했고 p99는 `9.67~10.48ms`로 예산 50ms 대비 여유가 있었다. 반면 `pnpm build` 동시 실행 1회에서 `samples=5 p99=75.04ms`로 예산을 초과해 실패했다(외부 CPU 경합에 의한 이벤트 루프 지연 스파이크이며 코드 회귀가 아니다).
- 목표는 ① 10ms 해상도 기준 표본 ≥100을 확보하고, ② 표본 부족 상태의 무조건 통과를 차단하는 최소 하한 단언을 추가하며, ③ 병렬 실행 판정을 기존 예산 배율 계약으로 재현 가능하게 만드는 것이다. 데몬 런타임 성능 자체는 이번 범위가 아니다.

## 2. 범위 (In-scope / Out-of-scope)

**포함**

- `packages/daemon/src/routes/changes.perf.test.ts`의 부하 구간 연장(라운드 수·라운드 간 지연)과 표본 최소 하한 단언 추가.
- 기존 실측 로그 라인(`:60-66` 형식)과 예산 단언(`p99 <= BUDGET_MS * scale`)의 보존.
- 병렬 부하 판정 절차를 기존 `readPerfBudgetScale()` 계약으로 명문화(코드·계약 변경 0).
- 테스트 실행 예산(≤15초)을 지키기 위한 테스트 타임아웃 값 조정(현재 `:80` 120초).

**제외**

- 데몬 런타임(요청 처리·정규화·파이프라인) 성능 최적화, 이벤트 루프 블로킹 코드 변경.
- `packages/shared/src/testing/fuzz.ts`의 예산 헬퍼 계약 변경(환경변수명·기본값·상한 변경 금지).
- 새로운 부하·성능 테스트 신설, 다른 테스트 파일의 실행 정책 변경.
- `packages/daemon/vitest.config.ts`의 전역 실행 정책(`pool`·`fileParallelism`·`maxWorkers`·`sequence`) 변경 — 전 패키지 실행 시간에 영향을 주므로 재현 시에도 별도 승인 없이는 적용하지 않는다.

## 3. 영향 시스템 · 모듈 · 데이터

- `packages/daemon/src/routes/changes.perf.test.ts:12-17`: `CONCURRENCY = 24`·`ROUNDS = 18`·`ROUND_DELAY_MS = 150`·`WARMUP = 5`·`BUDGET_MS = 50`·`MIN_SAMPLES = 50`. 부하 규모와 예산의 단일 출처다.
- `packages/daemon/src/routes/changes.perf.test.ts:31`: `monitorEventLoopDelay({ resolution: 10 })` — 10ms 버킷이므로 표본 수는 대략 `히스토그램 활성 시간 / 10ms`로 결정된다.
- `packages/daemon/src/routes/changes.perf.test.ts:32-33`: `readPerfBudgetScale()`로 배율을 읽어 `budgetMs = BUDGET_MS * scale`을 만든다(환경변수 `CSSPICKER_PERF_BUDGET_SCALE`).
- `packages/daemon/src/routes/changes.perf.test.ts:35-42`: 워밍업 5회 후 `histogram.reset()` — 워밍업 표본은 판정에서 제외된다.
- `packages/daemon/src/routes/changes.perf.test.ts:44-58`: 라운드 순차 루프 안에서 24건 병렬 `POST /changes`(요청당 `draftInput` 2건)를 18라운드 수행하고 라운드 사이에 150ms 대기(로컬 `delay()` 헬퍼). 총 432요청·864변경(큐 상한 1,000 미만).
- `packages/daemon/src/routes/changes.perf.test.ts:60-66`: `/1e6`로 ns→ms 환산 후 `p50`·`p99`·`max`·`budget`·`scale`·`requests`·`samples`를 단일 로그 라인으로 출력한다.
- `packages/daemon/src/routes/changes.perf.test.ts:68-76`: `status < 500`·429 응답 0건·`histogram.count >= MIN_SAMPLES`·`p99 > 0`·`p99 <= budgetMs` 단언.
- `packages/daemon/src/routes/changes.perf.test.ts:80`: 테스트 타임아웃 `120_000`ms.
- `packages/daemon/src/testing/daemon-harness.ts:142-183`: `startTestDaemon()`이 인프로세스 데몬과 `json`·`stop`을 제공한다(`:149` 기본 `cwdQuery: async () => null`). 테스트마다 새 데몬이므로 `POST /changes` 활성 큐 상한(1,000)이 실행마다 초기화된다.
- `packages/daemon/vitest.config.ts:13-15`: `test.include`만 설정되어 있고 `pool`·`fileParallelism`·`maxWorkers`·`testTimeout`·`sequence` 설정은 저장소 전체에 없다.
- `packages/daemon/package.json:22`: `"test": "vitest run"`. 루트 `package.json:17` `"test": "pnpm -r test"`, `package.json:19` `"build": "pnpm -r build"`.
- `packages/shared/src/testing/fuzz.ts:40-43`: `readPerfBudgetScale()` — `CSSPICKER_PERF_BUDGET_SCALE` 양의 유한수, 기본 1.
- 데이터·스키마·공개 API 변경 없음. `histogram`은 테스트 로컬 객체다.

## 4. 기능 요구사항 (FR-n)

- **FR-1**: 부하 구간을 1초 이상으로 늘려 10ms 해상도 기준 표본 ≥100을 확보한다. 라운드 수를 늘리되 라운드 간 지연을 두어 총 부하 시간을 확장하고, 확장 후 표본 수를 실측 로그로 확인한다.
- **FR-2**: `histogram.count`에 최소 하한 단언(`MIN_SAMPLES`)을 추가해 표본 부족 상태의 무조건 통과를 차단한다. 기존 `p99 > 0`·`p99 <= budgetMs` 단언과 `p99 <= BUDGET_MS * readPerfBudgetScale()` 예산 곱은 약화·삭제하지 않는다.
- **FR-3**: 워밍업 5회와 `histogram.reset()` 순서를 유지하고, `p50`·`p99`·`max`·`budget`·`scale`·`requests`·`samples` 실측 로그 라인 형식을 보존한다.
- **FR-4**: 병렬 CPU 경합 상황의 판정은 기존 예산 배율 계약(`CSSPICKER_PERF_BUDGET_SCALE`)으로 수행하고, 적용 배율 값과 실측 p99를 결과에 함께 기록한다. 배율 미설정(기본 1) 기준 격리 실행 통과를 기본 수용 기준으로 유지한다.
- **FR-5**: 전체 테스트 실행 예산 ≤15초를 지키고, 큐 상한(활성 1,000 = `pending`+`claimed`)을 넘겨 429가 유발되는 부하 규모는 채택하지 않는다.

## 5. 비기능 요구사항 (NFR-n)

- **NFR-1 — 실측 우선**: 미측정 성능 수치를 AC·본문·결과에 선기록하지 않는다. 모든 p99·표본·소요 시간은 실행 출력에서만 인용한다.
- **NFR-2 — 최소 변경**: 테스트 파일 1개(필요 시 타임아웃 상수)만 수정하고, 신규 의존성·신규 헬퍼 파일을 도입하지 않는다.
- **NFR-3 — 계약 보존**: `readPerfBudgetScale()` 계약과 `BUDGET_MS = 50` 기준 예산을 유지한다. 예산 완화는 코드 변경이 아니라 기존 환경변수로만 수행한다.
- **NFR-4 — 실행 격리 금지**: 전역 vitest 실행 정책을 바꾸지 않는다. 테스트 파일 단위 직렬화·`pool` 교체는 재현 시에도 별도 승인 대상이다.
- **NFR-5 — 인코딩·스타일**: UTF-8 No BOM·순수 LF·EOF 개행·2-space, 테스트는 대상 옆 `*.test.ts` 규약 유지.

## 6. 인터페이스 · 데이터 스키마

- 공개 인터페이스·데이터 스키마 변경 없음(테스트 파일 내부 상수·단언만 변경).
- **확정(구현 완료·실측 기준)**: `CONCURRENCY = 24` 유지, `ROUNDS = 18`, `ROUND_DELAY_MS = 150`(라운드 사이 `setTimeout` 대기, 로컬 `delay()` 헬퍼), `MIN_SAMPLES = 50`. 라운드 루프는 순차 실행이고 라운드 내부 24건만 병렬이다.
  - 부하 구간 실측: 라운드 처리 ≈7~8ms + 150ms 지연 ≈ 157~158ms/라운드 × 18 ≈ 2.8~2.9초(지연 합 2.7초 하한) → 10ms 해상도 표본 248~263(≥100 충족).
  - 큐 상한 안전성: 18라운드 × 24요청 × 2변경 = 864 < 1,000. 실행 중 429 응답은 0건이었다(AC-6).
  - `ROUNDS` 상한 18을 유지한다(20 이상이면 변경 960건 이상으로 큐 상한에 근접). 표본이 100 미만이면 `ROUND_DELAY_MS`만 상향한다.
- 단언 순서: `responses.every((response) => response.status < 500)` → `histogram.count >= MIN_SAMPLES` → `p99 > 0` → `p99 <= budgetMs`. 기존 `count > 0` 단언은 하한 단언으로 **대체**하며 이는 약화가 아니다.
- 로그 라인 형식은 기존 원문 `"[perf][event-loop] p50=… p99=… max=… budget=… scale=… requests=… samples=…"`를 유지한다.

## 7. 예외 · 엣지 케이스

- 워밍업·`reset()` 이후 부하가 예상보다 짧아 표본이 하한 미만이면 하한 단언이 실패한다. 이때 단언을 낮추지 않고 부하 구간(지연)만 늘린다.
- 표본을 늘리면 p99가 사실상 상위 1~2개 표본(테일 최대값 근사)에 가까워진다. 즉 표본 확대는 분해능 개선이지 경합 내성이 아니며, 병렬 CPU 경합 판정은 FR-4의 배율 계약으로 분리한다.
- `ROUND_DELAY_MS` 동안 이벤트 루프가 유휴하면 지연 표본이 작아져 p99가 낮아진다. 이는 가드 목적(스파이크 탐지)에 부합하므로 보정하지 않는다.
- `pnpm build` 동시 실행에서 실패가 반복되면 배율 미설정 실행의 실패를 회귀로 단정하지 않고, 배율 적용 결과와 함께 양쪽을 기록한다.
- 테스트 소요가 15초를 넘으면 `ROUNDS`가 아니라 `ROUND_DELAY_MS`와 `CONCURRENCY`를 낮춰 조정하되, 표본 ≥100 조건을 우선한다.
- `startTestDaemon()`이 실패하면 이후 표본 단언은 평가되지 않는다(기존과 동일). 데몬 정리는 `afterEach`의 `daemon?.stop()`이 담당한다.
- 부하 중 429가 관측되면 큐 상한 초과이므로 부하 규모를 줄인다(AC의 `status < 500` 단언은 429를 통과시키므로 별도 확인이 필요하다).

## 8. 수용 기준 (AC-n)

- **AC-1**: 격리 실행 1회에서 실측 로그의 `samples=` 값이 100 이상이다(10ms 해상도).
- **AC-2**: `histogram.count >= MIN_SAMPLES`(≥50) 단언이 존재하고, `p99 > 0`·`p99 <= BUDGET_MS * readPerfBudgetScale()` 단언이 그대로 유지된다.
- **AC-3**: `pnpm --filter @csspicker/daemon test`가 Exit 0이고, 해당 테스트 파일 실행 시간이 15초 이내다.
- **AC-4**: 병렬 부하(`pnpm test` + `pnpm build` 동시) 3회 실행에서 flake 0건이며, 배율 미설정과 `CSSPICKER_PERF_BUDGET_SCALE=2` 두 조건의 실측 p99·통과 결과가 결과 문서에 기록된다.
- **AC-5**: 실측 로그 라인이 기존 형식(`p50=… p99=… max=… budget=… scale=… requests=… samples=…`)을 유지하고, `p50`/`p99`/`max`가 ms 단위로 출력된다.
- **AC-6**: 부하 실행 중 429 응답이 0건이다(활성 큐 상한 1,000 미만 유지).

## 9. 가정과 리스크

- 가정: 실패 원인은 병렬 CPU 경합이며 코드 회귀가 아니다(격리 5/5 통과, p99 `9.67~10.48ms`).
- 리스크: 표본 확대는 p99 분해능을 올리지만 동시에 p99를 테일 최대값 근사로 만든다. 따라서 병렬 판정은 배율 계약(FR-4)으로 분리하지 않으면 플래키가 재발한다.
- 리스크: 부하 규모를 늘리면 `POST /changes` 활성 큐 상한(1,000)에 근접해 429가 발생할 수 있다. `ROUNDS` 상한 18과 AC-6으로 차단한다.
- 리스크: 전역 vitest 실행 정책 변경은 다른 테스트 실행 시간을 악화시키므로 금지하며, 필요 시 별도 승인 대상으로 남긴다.
- 결정: 1차 해법은 표본 확대·하한 단언이고, 실행 격리는 재현 시에도 전역 설정으로 적용하지 않는다(intent D-03 계승).

| # | 맥락 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ① | 원 요구·출처 | `## 배경 · 결정 · 참조` 원 요구(BC-1) | §1 | §2·§3 | 기록 |
| ② | 문제·영향 | `## 문제`, 영향 사용자 및 시스템 | §1·§2 | §5 | 기록 |
| ③ | 제안 결과 | `## 제안 결과`(≥100 표본·하한 단언·AC 초안) | §4·§8 | §3 | 기록 |
| ④ | 영향 시스템·`경로:라인` | 영향 사용자 및 시스템, `- 참조:` 3건 | §3 | §2 | 기록 |
| ⑤ | 제약·금지·불변 | `## 제약`(실측만·예산 유지·의존성 금지·shared 금지) | §5·§7 | §5 | 기록 |
| ⑥ | 결정 `D-n`·근거·폐기 대안 | `D-01`~`D-03` | §6·§9 | §3·§5 | 기록 |
| ⑦ | 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ | 용어·선호·기각 접근 | `D-03`(표본 우선·격리 재현 시만), AC 초안 | §6·§7 | §5 | 기록 |
| ⑨ | 환경·재현 | `- 환경·재현:`(macOS·pnpm·vitest, 공통 검증 명령) | §5·§7 | §2·§4 | 기록 |
| ⑩ | 미확정·가정 | `## 미해결 질문`(없음), `- 범위 밖·전제:` 전제 | §9·§10 | §5 | 기록 |
| ⑪ | 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 | §3·§6 | 기록 |

- 인계 재독: 요구·실측 수치(`9.67~10.48ms`, `samples=5 p99=75.04ms`, 50ms 예산)·`경로:라인` 10건·검증 명령을 원문대로 반영했고, 미측정 수치를 사실로 확장하지 않았다. 11범주 11/11 대조 완료.
- 재실존: 인용한 `경로:라인`은 구현 반영 후 실제 파일에서 ±0행 재확인했다(`changes.perf.test.ts` 12-17·31·32-33·35-42·44-58·60-66·68-76·80, `daemon-harness.ts:142-183`·`:149`, `vitest.config.ts:13-15`, `package.json:22`·`:17`·`:19`, `fuzz.ts:40-43`).
- 모의 독해: 새 세션이 spec/plan만으로 §6 확정 상수 적용 → 표본·p99 실측 → 하한 단언 추가 → 격리·병렬(배율) 3회 실행 순서를 추가 조사 없이 실행 가능 — 판정: 통과.

## 10. 미해결 질문 (Open questions)

- 없음 (미확인 질문이 없습니다)
- [x] 격리 실행 없이 표본 확대만으로 병렬 flake를 해소할 수 있는가? → 답변: 아니다. 표본 확대는 분해능 개선이며 p99는 테일 근사가 되므로, 병렬 판정은 기존 `CSSPICKER_PERF_BUDGET_SCALE` 계약으로 수행한다(코드·계약 변경 0). (2026-12-09, D-03 유지)
- [x] 부하 규모를 늘려도 큐 상한·실행 예산에 안전한가? → 답변: `ROUNDS` 상한 18·`ROUND_DELAY_MS` 150으로 변경 864건(<1,000)·부하 윈도 ≈2.9초(표본 248~263, 429 0건)를 확정하고, AC-6·AC-3으로 검증한다. (2026-12-09)
