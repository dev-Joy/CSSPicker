# Plan: styleRequest 비가시 문자 정제 범위 확대
- Intent: [INT-20261207-165903](intent.md) | Tier: 3 | 작성일: 2026-12-07
- Intent updated_at: 2026-12-07T16:59:03+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict):** 공유 정제 동작과 공개 공유 계약을 함께 바꾸며, 비가시/제어문자 정제에 보안 신호가 있다. shared 변경은 extension·daemon 양쪽 소비 경로에 영향을 주므로 전체 빌드·정적 분석·테스트 및 E2E 확인이 필요하다.
- 구현 시 정합성 게이트: `필수(하드)` 고정, 근거 `① Tier 3 · ② 공개 공유 계약 변경 · ④ 비가시/제어문자 정제 보안 신호`, 방식 `2-pass`.

## 2. 실행 순서 (Steps)
1. 선행 계약 변경: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.6에 기존 집합과 추가 집합을 명시한다. 추가 집합은 `U+3164`, `U+115F`, `U+FFA0`, `U+2800`, `U+034F`, `U+FE0F`, `U+FFF9`, `U+FE00–U+FE0F`, `U+E0100–U+E01EF`; NFKC는 도입하지 않는다.
2. shared 구현·테스트: `packages/shared/src/normalize/style-request.ts` 정제 집합을 추가하고 `packages/shared/src/schemas/pending-change.test.ts`에 단독 문자→`undefined`, visible text 혼합→문자 제거/텍스트 보존, 기존 집합 및 허용 동작 회귀 검증을 추가한다.
3. extension·daemon parity: extension `draftInputOf`와 daemon 저장 직전 정제 경로를 확인하고 양측 정제 일치 및 이중 방어를 테스트한다. 각 주요 문자를 단독 및 visible text 혼합 입력으로 확인한다.
4. 문서 정합: `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/spec.md` NFR-5/AC-1을 확장 집합과 결과에 맞춰 수정한다.
5. 검증: 전체 `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check`를 실행하고, extension 경로가 포함되므로 `pnpm test:e2e` 또는 적절한 E2E/브라우저 확인을 수행한다. 실행 제약 시 사유와 대체 테스트를 기록한다.
6. 롤백: 실패 시 해당 구현·테스트·계약 문서 변경을 함께 되돌려 문서·공유 계약·소비 경로의 불일치를 남기지 않는다.

## 3. Intent 태스크 매핑
| Intent 태스크 | 계획 단계 |
| :--- | :--- |
| T-01 `[P1]` `014556` spec §6.1.6에 확장 정제 집합(비가시 문자·variation selector·NFKC 적용 여부 결정 포함) 선갱신 | Step 1. NFKC는 삭제 기반 정제 범위를 넘으므로 미도입으로 확정 |
| T-02 `[P1]` `packages/shared/src/normalize/style-request.ts` 정제 집합 확장 및 비가시 문자 단독 입력 회귀 테스트 추가 | Step 2 |
| T-03 `[P2]` extension `draftInputOf`·daemon 저장 전 정제 경로와 `005538` spec NFR-5/AC 문구 정합화 | Steps 3–4 |

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ① Tier 3 · ② 공개 공유 계약 변경 · ④ 비가시/제어문자 정제 보안 신호 / 방식: 2-pass.
- §A 정합성 검증은 tester 이후 수행하며, 구현 완료는 `PASS` 또는 비차단 근거가 기재된 `PASS_WITH_NOTES`를 요구한다.
- 공유 sanitizer 테스트에서 `U+3164`, `U+115F`, `U+FFA0`, `U+2800`, `U+034F`, `U+FE0F`, `U+FFF9` 및 variation selector 범위 대표/경계의 단독 입력이 `undefined`인지 확인한다.
- mixed-input 테스트에서 추가 정제 문자는 제거되고 visible text가 보존되는지 확인한다. 기존 문자 집합과 탭/개행 허용 동작도 확인한다.
- extension `draftInputOf` 및 daemon 저장 경로 각각에서 정제가 적용되고 결과가 일치하는지 확인한다.
- 전체 검증 명령: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check`; extension 경로 포함에 따른 `pnpm test:e2e` 또는 적절한 E2E/브라우저 확인. 제약이 있으면 사유와 대체 테스트를 남긴다.
- E2E 기준선은 `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/result.md:30`의 `pnpm test:e2e` 31 pass/4 fail이다. 기록된 기존 실패(token-batch flaky, hover-portal timeout, domirror-gaps E-9, driver.resolution[next-webpack] flaky)는 이번 변경의 신규 회귀와 구분해 각 결과를 대조·보고한다. 기존 실패가 동일 조건으로 재현되는 것만으로 신규 회귀로 판정하지 않으며, 기준선에서 통과한 테스트의 신규 실패나 변경으로 인한 기존 실패 악화는 회귀로 기록한다.
- E2E 환경이 차단되면 차단 사유와 미수행 명령을 명시하고, sanitizer 단위 테스트 및 extension·daemon 저장 경로 parity/integration 테스트와 가능한 Playwright/브라우저 확인으로 대체 검증한다. 대체 검증 범위와 남은 미검증 항목을 함께 기록하며 E2E 미수행을 통과로 표시하지 않는다.

## 5. 리스크 · 파급
- 공유 스키마/정제 계약 변경이므로 `014556` §6.1.6을 구현보다 먼저 수정하고, shared·extension·daemon 및 `005538` 문서를 같은 집합으로 정합화한다.
- NFKC는 자연어의 호환 문자를 다른 문자로 변환하여 요구 범위를 넘으므로 도입하지 않는다. 이 계획의 정제는 삭제 기반으로 한정한다.
- Unicode variation selectors 전체 제거는 일부 emoji presentation/variation을 바꿀 수 있다. 해당 집합을 명시하고 단독 및 mixed-input 테스트로 의도된 영향과 visible text 보존을 검증한다.
- E2E 기준선 `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/result.md:30`은 `pnpm test:e2e` 31 pass/4 fail이며 token-batch flaky, hover-portal timeout, domirror-gaps E-9, driver.resolution[next-webpack] flaky가 기존 결함으로 기록되어 있다. 이 실패는 결과별 기준선 대조로 신규 회귀와 분리하고, E2E 환경 차단 시 구체적 미수행 사유·대체 검증·잔여 미검증을 기록한다.
- 기존 정제 집합, 상한 500, extension·daemon 이중 방어, 순수 함수 및 zod 외 런타임 의존성 없음은 불변 제약이다.
- 구현 순서: Intent T-01 → 선행 계약 문서 수정(014556 §6.1.6) → shared sanitizer/tests → extension+daemon parity/tests → 005538 NFR-5/AC-1 문구 정합.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[014556 §6.1.6 계약 선갱신] --> B[shared sanitizer 및 단위 테스트]
  B --> C[extension draftInputOf 및 daemon 저장 경로 parity]
  C --> D[005538 NFR-5 / AC-1 정합화]
  D --> E[전체 lint·typecheck·test·build·format 확인]
  E --> F[E2E 또는 브라우저 확인]
  F --> G[필수 하드 게이트 2-pass 정합성 검증]
```
