---
id: INT-20261208-235225
title: perf 가드 표본 부족·병렬 경합 플래키 대응 (이벤트 루프 p99)
status: done
priority: P1
created: 2026-12-08
updated: 2026-12-09
updated_at: 2026-12-08T23:55:25+09:00
---

# Intent: perf 가드 표본 부족·병렬 경합 플래키 대응 (이벤트 루프 p99)

## 문제 (Problem)
- `packages/daemon/src/routes/changes.perf.test.ts:27` 이벤트 루프 히스토그램이 `resolution: 10`이고, 부하 구간은 동시 24건 × 3라운드(`:12-13`, 라운드 간 지연 없음)로 약 10ms여서 표본이 `samples=1`에 그친다 — p99 통계 분해능이 낮아 판정 신뢰도가 떨어진다.
- 병렬 CPU 경합(부하 테스트와 빌드 동시 실행) 상황에서 `samples=5`·`p99=75.04ms` > 예산 50ms(`:15`, `:29`, `:67`)로 실패가 관측됐고, 격리 실행은 5회 연속 통과했다 — CI·로컬 병렬 실행에서 플래키 위험이 있다.
- 영향: 데몬 변경을 검증하는 개발자와 CI 파이프라인(불필요한 재실행·신뢰도 하락).

## 제안 결과 (Proposed outcome)
- 부하 구간을 ≥1초로 늘려 10ms 해상도 기준 ≥100 표본을 확보하고, `histogram.count` 최소 하한 단언(예: ≥50)을 추가해 표본 부족 상태의 무조건 통과/오탐을 차단한다.
- 워밍업 5회·`histogram.reset()`(`:31-38`)은 유지하고, 필요 시 이 파일만 vitest 실행 격리(직렬화) 또는 타임아웃 조정을 적용하되 전체 실행 예산 ≤15초를 지킨다.
- AC 초안: ① 병렬 부하(`pnpm test`+`pnpm build` 동시) 3회 실행에서 flake 0건 ② `samples` 하한 단언 통과 ③ p99 실측 로그(`:59-61` 형식) 유지 ④ `pnpm --filter @csspicker/daemon test` Exit 0.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 데몬 변경을 검증·리뷰하는 개발자, CI 운영자.
- 시스템: `packages/daemon/src/routes/changes.perf.test.ts`(주 변경), 필요 시 `packages/daemon/vitest.config.*`(격리·타임아웃 조정). 데몬 런타임 코드·`packages/shared` 계약은 불변.

## 제약 (Constraints)
- 실측값만 기록한다 — 미측정 성능 수치를 AC·본문에 넣지 않는다.
- 예산 계약 유지: `BUDGET_MS = 50`(`:15`) × `readPerfBudgetScale()`(`:28`) 단언(`:67`)을 약화·삭제하지 않는다(표본 하한은 추가만).
- 신규 의존성 도입 금지, 기존 헬퍼 재사용(`:9-10`에 `changes.load.test.ts` 헬퍼 비export 사유 명시), 전체 실행 예산 ≤15초.
- `packages/shared` 계약 변경 금지(`shared/src/testing/fuzz.js`의 예산 헬퍼 수정 필요 시 별도 승인).
- 인코딩 UTF-8 No BOM·순수 LF·EOF 개행·2-space, 테스트는 대상 옆 `*.test.ts`.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: (BC-1 대화 요청) 선행 intent `INT-20261206-145500`(done)의 `result.md` 잔여 리스크를 후속 조치 — perf 가드 / 동기 fs 잔여 / 경로 판정 하드닝 3건으로 분리. (출처: 대화 요청 BC-1)
- 원 요구(항목): 잔여 리스크 ④ perf 가드 표본 하한·부하 구간 연장 — `samples=1~2`로 p99 분해능 낮음, 병렬 CPU 경합 시 `p99=75ms` 실패 관측, 격리 실행 5/5 통과.
- D-01: 선행 intent `INT-20261206-145500`은 `done` 종결 상태이므로 잔여 리스크를 신규 `planned` intent 3건으로 분리 추진 — 근거: 리스크별 변경 모듈·검증 명령이 서로 다름 / 폐기 대안: 기존 intent 재개(불가 — done 종결) (공통 — INT-20261208-235225)
- D-02: 분해 — 그룹 1/3: 원자 A(perf 가드 표본·플래키 대응) 단독, 근거: ③ 영향 경계(별도 테스트 파일)·⑤ AC 독립 검증 / 폐기 대안: 잔여 3건 통합 intent
- D-03: 표본 확보를 1차 해법으로 하고 실행 격리는 재현 시에만 적용 — 근거: 격리 없이 표본만 늘려도 분해능 문제를 해소하며 전체 실행 시간 영향을 최소화 / 폐기 대안: 즉시 파일 단위 직렬화 상시 적용
- 참조: `packages/daemon/src/routes/changes.perf.test.ts:27` `monitorEventLoopDelay({ resolution: 10 })`
- 참조: `packages/daemon/src/routes/changes.perf.test.ts:12-15` `CONCURRENCY = 24`·`ROUNDS = 3`·`WARMUP = 5`·`BUDGET_MS = 50`
- 참조: `packages/daemon/src/routes/changes.perf.test.ts:65-67` `expect(histogram.count).toBeGreaterThan(0)`·`expect(p99).toBeGreaterThan(0)`·`expect(p99).toBeLessThanOrEqual(budgetMs)`
- 참조: `docs/intent/done/INT-20261206-145500-automated-security-fuzzing-and-perf-guardrails/result.md` 잔여 리스크 및 후속 ④(위 실측 수치 원문)
- 범위 밖·전제: 데몬 런타임 성능 자체 최적화, 다른 부하·성능 테스트 신설, `shared` 예산 헬퍼 계약 변경. 전제: 병렬 실행 환경의 CPU 경합이 실패 원인이며 코드 회귀는 아니다(격리 5/5 통과).
- 환경·재현: macOS(darwin)·pnpm 워크스페이스, Node 내장 모듈(`node:fs`·`node:perf_hooks`)·vitest; 공통 검증 명령 `pnpm lint`·`pnpm typecheck`·`pnpm --filter @csspicker/daemon test` (공통 — INT-20261208-235225)
- 인계 지시: `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 후 착수 — 첫 행동은 부하 구간 연장 수치(라운드 수·라운드 간 지연) 확정, 표본 ≥100 달성 실측, 이후 표본 하한 단언 추가. 플래키 재현은 격리 실행이 아니라 병렬 부하 동시 실행으로만 판정한다.
- 관련 intent: INT-20261208-235226, INT-20261208-235227

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P1] 부하 구간 ≥1초(표본 ≥100)로 확장 + 워밍업·`reset()` 유지 (2026-12-09)
- [x] T-02 [P1] `histogram.count` 최소 하한 단언(예: ≥50) 추가, p99 실측 로그 유지 (2026-12-09)
- [x] T-03 [P1] 병렬 부하(`pnpm test`+`pnpm build` 동시) 3회 실행 flake 0건 확인 (2026-12-09)
- [x] T-04 [P2] 필요 시 vitest 격리·타임아웃 조정(실행 예산 ≤15초 준수) (2026-12-09)

## 결과 (Result)
- `changes.perf.test.ts` 부하 구간을 18라운드 × 150ms 순차(라운드 내부 24 병렬)로 확장, 표본 252~257 확보 및 `samples >= MIN_SAMPLES(50)` 하한 단언 추가(커밋 `108ff8f`).
- 병렬 6라운드(배율 미설정 p99 12.12~12.73ms / `scale=2` p99 11.53~14.57ms) flake 0건, daemon 51 files/508 tests Exit 0, 런타임·`packages/shared`·`vitest.config.ts` 변경 0건.
- 정합성 `조건부-실행` 1-pass `PASS_WITH_NOTES`(신규 결함 0건, 비차단 NOTE 3). T-04는 표본 확대로 불필요해 미적용.
- 상세: [result.md](result.md)
