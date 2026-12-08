# Plan: 자동화 보안 퍼징·정적 가드 및 성능 회귀 계측 가드레일 도입
- Intent: [INT-20261206-145500](intent.md) | Tier: 3 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거: ① `scripts/verify-invariants.mjs` 실질 변경(`pnpm lint` 전역 검증 스크립트), ② 보안 경계 회귀 가드(경로 위조·입력 정제·복제 DOM 정제 퍼징, 요청 경로 `*Sync` fs 금지, `innerHTML` 금지, `crypto.timingSafeEqual` 강제), ③ 루트 `package.json` 신규 개발 의존성(`fast-check`) 도입 및 `THIRD_PARTY_NOTICES.md` 고지, ④ 모노레포 다중 패키지(`packages/shared`·`packages/daemon`·`packages/extension` 스캔 대상 및 `lib/layer-3d` 퍼징/예외·`e2e/` Playwright CDP 계측) 교차 영향.
- 교차 검증: 구현 착수 시 `zAgent-code-planner`가 실제 구현 범위와 선행 intent 완료 상태를 기준으로 Tier를 재산정한다(상향만 허용, intent `- 인계 지시:` 준수).

## 2. 실행 순서 (Steps)
| Step | 내용 | 대상 | 검증 | 롤백 |
| :--- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------- |
| 0 | **선행 조건·환경 확인** — 환경(macOS zsh, Node `>=22.12`, `pnpm@10.26.1`) 및 spec §10 확정(2건 완료, 미해결 0건) 확인. 선행 intent 5건(`INT-20261206-011544`·`INT-20261206-005538`·`INT-20261206-130548`·`INT-20261204-014558`·`INT-20261206-005146`) 구현 상태 점검(미완료 항목은 해당 Step 활성화 보류·단계적 진행) | `docs/intent/` 상태 확인 | 선행 심볼(`sanitizeStyleRequest`, `005146` 복제 DOM allowlist 정제 함수, 비동기 요청 경로, `pair-code.ts` `timingSafeEqual`, E2E 하네스) 실존 확인 | 해당 없음 |
| 1 | **`fast-check` 도입 및 라이선스 고지 (FR-1)** — 루트 `package.json` `devDependencies`에 `fast-check` 추가, `THIRD_PARTY_NOTICES.md` `## 개발 의존성` 표에 `fast-check` 라이선스 고지 추가. `packages/shared/package.json` `dependencies`(`zod` 단독) 불변 확인 | `package.json`, `pnpm-lock.yaml`, `THIRD_PARTY_NOTICES.md` | `pnpm install --frozen-lockfile` 또는 `pnpm test`, `packages/shared/package.json` diff 0건 | `git checkout -- package.json pnpm-lock.yaml THIRD_PARTY_NOTICES.md` |
| 2 | **Property-based 퍼징 테스트 4종 추가 (FR-2 · D-04)** — 고정 시드·`CSSPICKER_FUZZ_SEED`/`CSSPICKER_FUZZ_RUNS`(기본 1,000건) 설정으로 ① `isWithinRoot`(FR-2a), ② `normalizeBundlerPath`(FR-2b), ③ `sanitizeStyleRequest`(FR-2c, `005538` 완료 시), ④ `INT-20261206-005146` 복제 DOM allowlist 정제 함수(FR-2d, `005146` 완료 시) 퍼징 테스트 작성 | `packages/daemon/src/path/path-candidates.test.ts`(또는 인근 `*.fuzz.test.ts`), `packages/daemon/src/path/bundler-path-normalizer.test.ts`(또는 인근 `*.fuzz.test.ts`), `packages/shared/src/schemas/pending-change.test.ts` 인근, `packages/extension/lib/layer-3d/` 인근(`005146` 완료 시) | `pnpm --filter @csspicker/daemon test` · `pnpm --filter @csspicker/shared test` · `pnpm --filter @csspicker/extension test` (AC-2, 4종 전체 활성화 시 합계 4,000건 이상 통과) | 테스트 파일 원복 |
| 3 | **정적 보안·성능 가드 구현 및 단위 테스트 (FR-3~FR-5 · §10 확정 · D-04)** — `scripts/verify-invariants.mjs` 단일 확장으로 ① `no-daemon-request-sync-fs`(초기화·CLI·래퍼 7 + 요청 경로 잔여 부채 2 = **9개 파일** allowlist, `130548`(done) 전환 완료로 기본 활성), ② `no-inner-html`(`packages/extension/{components,entrypoints,lib}` 포함·`lib/testing/**`·`*.test.ts(x)` 및 `INT-20261206-005146` 단일 정제·직렬화 함수 모듈 예외 경로 1개 파일 allowlist, D-04), ③ `require-timing-safe-token-compare`(`130548` `pair-code.ts` 전환 완료로 기본 활성) 구현 + 양성(금지 패턴·예외 외 파일 주입 Exit ≠ 0)/음성(allowlist·존재 체크 Exit 0) 단위 테스트 작성 | `scripts/verify-invariants.mjs`(+단위 테스트) | `pnpm lint:invariants` · `pnpm lint` Exit 0 + 가드 단위 테스트(AC-3~AC-5) | `git checkout -- scripts/verify-invariants.mjs` |
| 4 | **데몬 이벤트 루프 지연 p99 계측 가드 (FR-6 · §10 확정)** — `packages/daemon` 부하 테스트에 `node:perf_hooks` `monitorEventLoopDelay({ resolution: 10 })` 부착, 워밍업 후 동시 부하 구간 `p99 <= 50ms * budgetScale`(`CSSPICKER_PERF_BUDGET_SCALE` 보정, `130548` 완료 직후 실측 교정) 단언(`finally`에서 `disable()`) | `packages/daemon/src/**` 부하 테스트 파일 | `pnpm --filter @csspicker/daemon test` (AC-6) | 테스트 파일 원복 |
| 5 | **Playwright CDP 2단계 성능 회귀 계측 가드 (FR-7 · §10 확정 · D-04)** — `INT-20261204-014558` E2E 하네스 완료 후 `e2e/`에 Chromium `newCDPSession(page)` + `Performance.enable`/`Performance.getMetrics` 기반 `JSHeapUsedSize` 증가폭(초안 상한 ≤ 15MB)·`LayoutDuration` 누적(초안 상한 ≤ 500ms) 계측 테스트 추가(비-Chromium 스킵). 1단계 경고 모드(기본값: 경고 로그·통계 축적)로 도입 후 통계 축적·임계 교정 완료 시 2단계 차단 모드로 전환(D-04) | `e2e/tests/**`, `e2e/playwright.config.ts`(필요 시) | `pnpm exec playwright test --config=e2e/playwright.config.ts --project=ui-shadcn e2e/tests/ui/cdp-perf-guard.spec.ts` (+ `CSSPICKER_CDP_PERF_ENFORCE=1` 재실행) (AC-7: 경고 모드·차단 모드 동작 확인) | `git checkout -- e2e/` |
| 6 | **전수 검증 (Tier 3 DoD)** — §4 검증 명령 전체 실행, `packages/shared` 런타임 의존성 불변 및 오탐 0건 최종 확인 | 저장소 전체 | §4 명령 전부 Exit 0 (AC-1~AC-8) | 실패 Step으로 회귀 |

- 순서 근거: intent 인계 지시 "선행 intent 상태 확인(Step 0) → 퍼징(Step 1~2) → 정적 가드(Step 3) → 성능 회귀 계측(Step 4~5) → 전수 검증(Step 6)" 순서를 유지한다.

## 3. Intent 태스크 매핑
| intent 태스크 | plan Step | FR / AC |
| :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------- | :--------------------------------- |
| T-01 [P2] `fast-check` 도입(`THIRD_PARTY_NOTICES.md` 고지) 및 `isWithinRoot`·`bundler-path-normalizer`·`sanitizeStyleRequest` Property-based 퍼징 테스트 추가 (`005146` 복제 DOM 정제 함수 포함, D-04) | Step 1~2 | FR-1~FR-2(FR-2a~FR-2d) / AC-1~AC-2 |
| T-02 [P2] 정적 보안·성능 가드 강화(요청 경로 `*Sync` fs 금지·`innerHTML` 금지[`005146` 예외 경로, D-04]·`timingSafeEqual` 강제) | Step 3 | FR-3~FR-5 / AC-3~AC-5 |
| T-03 [P2] 성능 회귀 계측 가드(데몬 `monitorEventLoopDelay()` p99 단언 + `014558` E2E 확장용 Playwright CDP `Performance.getMetrics` 2단계 계측, D-04) | Step 4~5 | FR-6~FR-7 / AC-6~AC-7 |

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ② scripts/verify-invariants.mjs 실질 변경 · ④ 보안 퍼징·정적 보안 가드 / 방식: 2-pass
- 패키지 단위: `pnpm --filter @csspicker/daemon test` · `pnpm --filter @csspicker/shared test` · `pnpm --filter @csspicker/extension test`
- 정적 가드·문서: `pnpm lint:invariants` · `pnpm lint:docs` (`node scripts/verify-docs.mjs`) · `pnpm lint`
- 전수(Tier 3): `pnpm format:check` · `pnpm typecheck` · `pnpm test` · `pnpm build`
- E2E·브라우저 검증(FR-7): `pnpm exec playwright test --config=e2e/playwright.config.ts --project=ui-shadcn e2e/tests/ui/cdp-perf-guard.spec.ts` (Chromium CDP `Performance.getMetrics` 2단계 실행 — 경고 모드는 기본, `CSSPICKER_CDP_PERF_ENFORCE=1` 재실행으로 차단 모드 확인. `test:e2e:core`는 이 스펙을 0건 수집하므로 AC-7 증거가 될 수 없다. 환경 제약 시 `ego-browser` → `Aside MCP` → `Playwright` 폴백 규칙 준수 및 미수행 사유 보고).
- 가드 자체 검증(AC-3~AC-5): `node --test scripts/verify-invariants.test.mjs`(14 tests, 약 0.04s)는 `pnpm lint:invariants`에 포함되어 `pnpm lint` 실행 시 자동 수행된다.
- 재현 증거: `fast-check` 시드·반복 횟수 출력, 정적 가드 양성/음성 테스트 결과(`005146` 예외 경로 포함), 데몬 p99(ms)·CDP JSHeap/LayoutDuration 실측치를 `zAgent-code-tester` 원시 출력으로 보존한다.

## 5. 리스크 · 파급
- **결정 반영**: D-01(가드레일 3축 단일 P2 intent 통합 — 폐기 대안: 선행 intent 분산 또는 3개 분리), D-02(`fast-check` devDependency 한정 + `THIRD_PARTY_NOTICES.md` 고지 — 폐기 대안: 자체 랜덤 생성기), D-03(`scripts/verify-invariants.mjs` 단일 확장, §10 확정 — 폐기 대안: 별도 ESLint 도입), D-04(`INT-20261206-005146` `srcdoc` 단일 정제·직렬화 함수 예외 경로 + 복제 DOM allowlist 정제 함수 퍼징 추가 + CDP 2단계 경고→차단 운영 — 폐기 대안: 예외 없는 전면 금지, CDP 즉시 차단 모드).
- **선행 의존 파급**: 선행 intent 중 `INT-20261206-011544`·`INT-20261206-005538`·`INT-20261206-130548`·`INT-20261206-005146` 4건은 `done`, `INT-20261204-014558` 1건은 `active` 상태이므로 대응 가드를 기본 활성으로 둘 수 있다. 선행 구현이 회귀하면 `pair-code.ts`·요청 경로 `*Sync`·복제 DOM 정제 심볼 부재로 가드·퍼징이 즉시 실패해 드러나며, Step 0 게이트로 선행 상태를 재확인한다.
- **범위 밖·전제**: 선행 보안·성능·3D 기능 자체의 구현은 본 intent 범위 밖이며 회귀 방지 가드레일만 담당한다. `packages/shared` 런타임 의존성은 `zod` 단독으로 유지한다.
- **오탐·유지보수 리스크**: `scripts/verify-invariants.mjs` 확장 시 allowlist(데몬 9개 파일 — 초기화·CLI·래퍼 7 + 잔여 부채 2, Extension `lib/testing/**`, `*.test.ts(x)`, `005146` 단일 정제·직렬화 함수 모듈 1개 파일)와 주석/존재 체크 예외를 단위 테스트로 고정해 오탐 0건을 유지한다.
- **성능 계측 플래키니스**: 로컬/CI CPU 지터 대응을 위해 워밍업 분리 + `CSSPICKER_PERF_BUDGET_SCALE` 보정 + CDP 2단계(초기 경고 모드 → 통계 축적 후 차단 모드, D-04)를 적용하고, 선행 intent 완료 직후 실측값으로 임계값을 교정한다.
- **확정 상태**: spec §10 미해결 질문 2건 확정 완료(미해결 0건, 2026-12-06) — 게이트 개방 ≠ 구현 착수, 구현은 사용자 명시 지시 후.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["Step 0 선행 intent 5건 상태 및 §10 확정 확인"] --> S1["Step 1 fast-check devDependency 도입 및 THIRD_PARTY_NOTICES 고지"]
  S1 --> S2["Step 2 Property-based 퍼징 테스트 4종 추가 D-04"]
  S2 --> S3["Step 3 verify-invariants 정적 가드 3종·005146 예외 경로·단위 테스트"]
  S3 --> S4["Step 4 데몬 monitorEventLoopDelay p99 계측 가드"]
  S4 --> S5["Step 5 Playwright CDP Performance.getMetrics 2단계 계측 가드 D-04"]
  S5 --> S6["Step 6 전수 검증 Tier 3 DoD"]
  S6 -->|실패| S2
  S6 -->|통과| G["정합성 게이트 필수 하드 2-pass"]
```
