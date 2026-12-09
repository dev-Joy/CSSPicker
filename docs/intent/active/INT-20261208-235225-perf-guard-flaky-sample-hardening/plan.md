# Plan: perf 가드 표본 부족·병렬 경합 플래키 대응 (이벤트 루프 p99)

- Intent: [INT-20261208-235225](intent.md) | Tier: 2 | 작성일: 2026-12-09
- Intent updated_at: 2026-12-08T23:55:25+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

- **Tier 2 (Standard)** — 사전 등급(Tier 2)을 교차 검증해 유지한다.
  - 변경 대상은 `packages/daemon/src/routes/changes.perf.test.ts` 단일 테스트 파일이며(테스트 타임아웃 상수 포함), 단일 패키지 `packages/daemon` 안에 머문다.
  - 공개 계약·`packages/shared`·DB 스키마·`[배포·계약 자산 경로]`(`scripts/`·`config/`·루트 래퍼) 변경이 0건이다. `packages/daemon/vitest.config.ts`는 배포 자산 경로가 아니며, 본 계획에서도 전역 실행 정책을 변경하지 않는다(§5).
  - 런타임 코드 무변경이므로 Tier 3 상향 근거(전역 영향·브레이킹 체인지)가 없다.
- 다만 주제가 "플래키"이므로 통과 1회가 아니라 **격리 3회 + 병렬 3회 + 배율 적용 병렬 3회**의 반복 증거를 요구해 Tier 2 표준 확인보다 검증을 강화한다(§4).
- 상향 회귀 조건: 구현 중 `vitest.config.ts` 전역 정책(`pool`·`fileParallelism`·`maxWorkers`) 또는 공유 헬퍼(`packages/shared/src/testing/fuzz.ts`) 변경이 필요해지면 즉시 **Tier 3 상향** 후 `zAgent-code-planner`로 회귀한다.

## 2. 실행 순서 (Steps)

1. 기준선 고정: `pnpm --filter @csspicker/daemon test src/routes/changes.perf.test.ts`를 1회 실행해 현재 `samples=`·`p99=`·소요 시간을 기록한다(AC-1 비교 기준).
2. `changes.perf.test.ts` 상수 확장: `ROUNDS = 18`, `ROUND_DELAY_MS = 150`, `MIN_SAMPLES = 50` 추가, 로컬 `delay()` 헬퍼 도입. 라운드 루프를 순차 실행으로 바꾸고 각 라운드 사이에 `ROUND_DELAY_MS` 지연을 둔다(라운드 내부 24건 병렬은 유지).
3. 부하 규모 상한 확인: 18라운드 × 24요청 = 432요청·864변경으로 활성 큐 상한 1,000 미만인지 검토하고, 429 발생 여부를 실행 로그에서 확인한다(AC-6).
4. 표본 하한 단언 추가: `expect(histogram.count).toBeGreaterThanOrEqual(MIN_SAMPLES)`를 `p99 <= budgetMs` 앞에 배치하고, 기존 `count > 0` 단언은 하한 단언으로 대체한다. `p99 > 0`·`p99 <= budgetMs`는 그대로 둔다(AC-2).
5. 실측 로그 보존 확인: 로그 라인 문자열이 기존 7필드 형식(`p50`·`p99`·`max`·`budget`·`scale`·`requests`·`samples`) 그대로인지 확인한다. 필드 추가·삭제·개명은 하지 않는다(AC-5).
6. 표본 실측: 격리 실행 3회에서 `samples ≥ 100`과 실행 시간 ≤15초를 확인한다(AC-1·AC-3). 미달이면 `ROUND_DELAY_MS`만 상향하고 `ROUNDS`는 18을 넘기지 않는다.
7. 병렬 판정: `pnpm test`와 `pnpm build`를 동시 실행해 3회 반복하고, 배율 미설정(`scale=1`)과 `CSSPICKER_PERF_BUDGET_SCALE=2` 두 조건의 실측 p99·통과/실패를 표로 남긴다(AC-4).
8. 실패 시 롤백: 변경한 상수·단언·지연만 되돌리고(테스트 파일 단일 커밋 단위), 실패 원인이 표본 부족인지 경합 스파이크인지 로그(`samples`·`p99`)로 구분해 기록한다. 예산 단언·워밍업·`reset()`은 어떤 경우에도 약화하지 않는다.

## 3. Intent 태스크 매핑

- `T-01 [P1] 부하 구간 ≥1초(표본 ≥100)로 확장 + 워밍업·reset() 유지` → Steps 1–3. 범위·상수 확정은 Spec §6, 검증은 AC-1·AC-6.
- `T-02 [P1] histogram.count 최소 하한 단언(≥50) 추가, p99 실측 로그 유지` → Steps 4–5. Spec FR-2·FR-3, AC-2·AC-5.
- `T-03 [P1] 병렬 부하 3회 실행 flake 0건 확인` → Steps 6–8. Spec FR-4, AC-4.
- `T-04 [P2] 필요 시 vitest 격리·타임아웃 조정(실행 예산 ≤15초)` → Step 6·8의 조건부 분기. 전역 실행 정책 변경은 금지하고, 타임아웃 상수(`:80` 현재 120초)만 조정 대상으로 둔다. 미적용 시 "미적용(사유: 표본 확대로 해소)" 1줄을 결과에 남긴다.

## 4. 검증 계획 (DoD)

- 명령: `pnpm --filter @csspicker/daemon test`(Exit 0), `pnpm lint`, `pnpm typecheck`, 병렬 `pnpm test` + `pnpm build` 동시 3회, `CSSPICKER_PERF_BUDGET_SCALE=2` 병렬 3회.
- 증거: 각 실행의 `samples=`·`p99=`·`budget=`·`scale=`·`requests=` 로그 라인과 테스트 소요 시간(≤15초), 429 발생 건수.
- 보존 확인: 워밍업 5회 → `reset()` 순서, `p99 <= BUDGET_MS * readPerfBudgetScale()`, 로그 라인 필드가 모두 남아 있어야 한다(약화·삭제 시 Fail).
- 미측정 수치를 결과 문서에 선기록하지 않는다(NFR-1). 실패 실행도 삭제하지 않고 그대로 기록한다.
- 게이트: 조건부-실행 / 근거: 저위험 조건 ③ 미충족(FR 5 + AC 6 = 11건 > 3건, `docs/intent/` 연계) · 조건 ①(단일 모듈 1파일)·②(tester 통과 시)는 충족 / 방식: 1-pass

## 5. 리스크 · 파급

- 표본을 늘리면 p99가 테일 최대값 근사가 되어 병렬 CPU 경합에 더 민감해질 수 있다. 이를 코드로 상쇄하지 않고, 기존 배율 계약(`CSSPICKER_PERF_BUDGET_SCALE`)으로 판정 조건을 분리한다(공유 헬퍼 변경 0).
- 부하 규모 확대는 `POST /changes` 활성 큐 상한(1,000)에 근접한다. 864건 상한과 429 확인으로 통제한다.
- 전역 vitest 실행 정책(`pool`·`fileParallelism`·`maxWorkers`) 변경은 패키지 전체 실행 시간을 악화시키므로 금지다. 재현 시에도 별도 승인 대상으로 남긴다.
- CI 실행기 성능이 로컬과 다르면 표본 수·소요 시간이 달라진다. AC는 절대 시간이 아니라 로그 값(`samples`·`p99`·`budget`)으로 판정한다.
- 파급 범위는 테스트 1파일로 한정되며 데몬 런타임·`packages/shared`·Extension·MCP에 영향이 없다.

## 6. 실행 흐름

```mermaid
flowchart TD
  A[기준선 실행: samples·p99 기록] --> B[ROUNDS 18·ROUND_DELAY_MS 150 적용]
  B --> C{큐 사용량 864 < 1000 확인}
  C -- 초과 --> B2[부하 규모 축소 후 재측정]
  C -- 안전 --> D[MIN_SAMPLES 하한 단언 추가]
  D --> E[격리 실행 3회: samples ≥ 100·소요 ≤ 15초]
  E -- 미달 --> F[ROUND_DELAY_MS만 상향]
  F --> E
  E -- 충족 --> G[병렬 test+build 3회: scale 1·scale 2 기록]
  G --> H{flake 0건}
  H -- 실패 --> I[원인 분류: 표본 부족 vs 경합 스파이크]
  I --> J[상수·단언 롤백 후 기록]
  H -- 통과 --> K[결과 문서에 실측 표 기록]
```
