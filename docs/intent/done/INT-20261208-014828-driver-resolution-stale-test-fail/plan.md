# Plan: driver.resolution.spec.ts next-webpack stale test.fail(X-14) 표식 제거
- Intent: [INT-20261208-014828](intent.md) | Tier: 2 | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T01:48:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: ① 변경 파일 3개(`e2e/tests/core/driver.resolution.spec.ts`·`e2e/README.md`·`e2e/cross-os-matrix.md`)가 단일 최상위 디렉터리 `e2e/`에 한정, 제품 코드(`packages/**`)·`@csspicker/shared` 계약 영향 0 ② 그러나 테스트 계약 변경(기대 실패 → 일반 단언 승격)과 테스트 콜백 시그니처 변경(D-S1)이 있고 효과 입증에 E2E 실행 검증(next-webpack 단독·core·전체)이 필요해 Tier 1 Fast-path 부적합 ③ `[배포·계약 자산 경로]`(`src/`·`config/`·`scripts/`·루트 래퍼) 변경 0건, 보안·인증·마이그레이션·브레이킹 체인지 무관 → Tier 3 조건 미해당.
- 상향 조건: 제거 후 next-webpack 해석 단언이 실제 실패(spec E-1)해 제품 코드 수정이 필요해지면 본 intent에서 수정하지 않고 중단·보고(별도 intent). Playwright 설정 변경이 필요해지면 중단(NFR-1 위반).

## 2. 실행 순서 (Steps)
1. **S-01 선행 확인**: spec §10 Q1 답변 여부 확인(Q1은 `INT-20261204-014558` 문서 처리 방식만 결정하므로 S-02~S-08 착수를 막지 않음, 단 S-09 분기 결정에 필요). `git rev-parse --short HEAD`(작성 시점 `9327ab2`)·`git status --short` 기록. 검증: 작업트리 clean 또는 무관 변경만 존재. 롤백: 해당 없음.
2. **S-02 테스트 표식 제거(T-01, FR-1~FR-3)**: `e2e/tests/core/driver.resolution.spec.ts`에서 `:18-21` `test.fail(...)`·`:22-26` `testInfo.annotations.push({ type: 'x14', ... })` 삭제, `:17` `async ({ stack }, testInfo) => {` → `async ({ stack }) => {`, `:15-16` 주석 정정(spec §6 초안). `:28-61` 단언 본문 무변경. 검증: `grep -nE "test\.fail|x14|testInfo|X-14" e2e/tests/core/driver.resolution.spec.ts` 0건, `git diff -- e2e/tests/core/driver.resolution.spec.ts` 변경 줄이 원본 `:15-26` 범위 한정(AC-1). 롤백: `git checkout -- e2e/tests/core/driver.resolution.spec.ts`.
3. **S-03 정적 검증(AC-2 선행)**: `pnpm typecheck:e2e`(`tsc -p e2e/tsconfig.json --noEmit`) Exit 0, `pnpm lint` Exit 0. 실패 시 S-02로 회귀. 롤백: S-02와 동일.
4. **S-04 next-webpack 단독 E2E(AC-3)**: 빌드 최신성 preflight stale 시 `pnpm build` 선행(spec E-4). `pnpm test:e2e:core --project=next-webpack` 실행 — `[next-webpack] e2e/tests/core/driver.resolution.spec.ts` 일반 passed, "Expected to fail, but passed." 0건, Exit 0. `--retries`·timeout 상향 금지(NFR-1). 실패 시 spec E-1에 따라 중단·진단 보고(`test.fail` 재도입 금지). 롤백: S-02와 동일.
5. **S-05 core 전체 E2E(AC-4)**: `pnpm test:e2e:core` → 기대 21 passed / 0 failed, Exit 0. passed/failed/total·Exit 코드·HEAD 실측 기록(S-07 입력). 롤백: 해당 없음(수정은 S-02로 회귀).
6. **S-06 전체 E2E(AC-5)**: `pnpm test:e2e` 1회 → 기대 36 passed / 0 failed(기존 35 passed / 1 failed), Exit 0. 실측 기록(S-07 입력). 본 intent 무관 실패는 spec E-5에 따라 분리 기록. 롤백: 해당 없음.
7. **S-07 문서 정정(T-03, FR-4·FR-5)**: `e2e/README.md:6-21` X-14 절을 해소 상태로 정정(spec FR-4 보존·삭제 조건 준수). `e2e/cross-os-matrix.md` `:4` 범례 `X-14` 항목 제거, `:10` 결과 열 `Pass`, `:21`·`:22`를 S-05·S-06 실측값으로 교체. `:3` 기준일 판단 규칙: S-06 전체 1회 실행을 수행해 표 전 행(macOS)이 재확인됐으면 `:3` 기준일을 실행일로 갱신, S-06이 E-5로 분리 기록된 실패를 포함하거나 미수행이면 `:3`을 유지하고 `:21`·`:22` 줄에 실측일(예: `2026-12-08 재실행`)을 병기. 검증: `grep -nE "test\.fail|expected fail|expected failure|기대 실패" e2e/README.md e2e/cross-os-matrix.md`가 해소 이력 서술 외 0건(AC-6). 롤백: `git checkout -- e2e/README.md e2e/cross-os-matrix.md`.
8. **S-08 최종 정적·범위 검증(AC-2·AC-7)**: `pnpm typecheck:e2e` Exit 0, `pnpm lint` Exit 0(`node scripts/verify-docs.mjs` 포함), `git diff --stat` 변경 파일 3개 한정, `git diff --stat -- packages/ e2e/playwright.config.ts e2e/playwright.core.config.ts` 0줄, 수정 3파일 UTF-8 No BOM·CR 0건·파일 끝 개행(NFR-3). 롤백: `git checkout -- e2e/tests/core/driver.resolution.spec.ts e2e/README.md e2e/cross-os-matrix.md`.
9. **S-09 Q1 분기 처리(문서 전용, 코드 변경 없음)**: spec §10 Q1 답변이 (a)면 완료 보고 전 `zAgent-intent-manager`에 `INT-20261204-014558` 문서 정정을 위임(본 plan 변경 파일 집계 밖, intent 범위 밖·전제 변경 기록 필요), (b)면 본 intent `result.md` `## 잔여 리스크 및 후속`에 014558 X-14 잔여 서술 정정 인계 1줄 기록. 롤백: 해당 없음.

## 3. Intent 태스크 매핑
| Task | 우선순위 | Steps | FR / AC |
| :--- | :--- | :--- | :--- |
| T-01 | P3 | S-01~S-03 | FR-1~FR-3 · NFR-5 / AC-1·AC-2 |
| T-02 (depends: T-01) | P3 | S-04~S-06 | FR-1 · NFR-1·NFR-4 / AC-3~AC-5 |
| T-03 (depends: T-02) | P3 | S-07 | FR-4·FR-5 / AC-6 |
| T-04 (depends: T-03) | P3 | S-08~S-09 | NFR-1~NFR-3 / AC-7 (AC-2 재확인) |

- 참고: intent `## 작업`은 착수(active 전이) 시 T-01~T-04로 분해되었으며(intent.md `## 작업` T-01~T-04, 각 태스크에 plan Step 범위 명시) 위 표는 그 분해를 따른다. intent `## 제안 결과` ① next-webpack 일반 pass·"Expected to fail, but passed." 0건 → S-02~S-06(AC-1·AC-3~AC-5), ② README·cross-os-matrix 정정 → S-07(AC-6).

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 ③ 미충족(FR 5·AC 7, 합계 12 > 3; ① 파일 3개·단일 모듈 `e2e/` 충족, ② tester Pass는 실행 후 판정) / 방식: 1-pass
- 명령
  - `grep -nE "test\.fail|x14|testInfo|X-14" e2e/tests/core/driver.resolution.spec.ts` → 0건, `git diff -- e2e/tests/core/driver.resolution.spec.ts` 원본 `:15-26` 한정 (AC-1)
  - `pnpm typecheck:e2e` → Exit 0, `pnpm lint` → Exit 0 (AC-2)
  - `pnpm test:e2e:core --project=next-webpack` → Exit 0, driver.resolution 일반 passed (AC-3)
  - `pnpm test:e2e:core` → Exit 0, 21 passed / 0 failed 기대 (AC-4)
  - `pnpm test:e2e` → Exit 0, 36 passed / 0 failed 기대 (AC-5)
  - `grep -nE "test\.fail|expected fail|expected failure|기대 실패" e2e/README.md e2e/cross-os-matrix.md` → 해소 이력 외 0건, 집계 수치 = AC-4·AC-5 실측 (AC-6)
  - `git diff --stat` → 3파일, `git diff --stat -- packages/ e2e/playwright.config.ts e2e/playwright.core.config.ts` → 0줄 (AC-7)
- 검증 범위 근거: AGENTS.md §4-7 — `packages/**` 무수정이므로 패키지 단위 `pnpm test`·`pnpm typecheck` 불요, E2E 테스트 계약 변경이므로 `pnpm typecheck:e2e`·E2E 3단계(단독·core·전체) 실행. oxfmt(`package.json:14-15` `packages scripts`)는 e2e 미대상.
- 재현 환경(intent `- 환경·재현:`): macOS 26.7.3, headed Chromium, Playwright 1.65.2. 기존 기준 HEAD `dadaa21`·작업트리 수정분(`7e15bf5`) `pnpm test:e2e` 3회 각 35 passed / 1 failed, `pnpm test:e2e:core` 20 passed / 1 failed. 실행 시 현재 HEAD(작성 시점 `9327ab2`) 병기.
- Tier 2 DoD: 영향 범위 E2E(AC-3~AC-5) + 타겟 typecheck·lint 통과, §A 조건부-실행 `PASS` 또는 비차단 근거 있는 `PASS_WITH_NOTES`.

## 5. 리스크 · 파급
- R-1 제거 후 next-webpack 실제 실패(F-1 회귀·환경 차이, spec E-1) — 일반 실패 노출이 목적. `test.fail` 재도입·retry·timeout 상향 금지, 중단 후 진단 보고·별도 intent.
- R-2 무관 flaky(예: `e2e/tests/ui/token-batch.spec.ts:17`, INT-20261207-213140 관측 대상)의 전체 스위트 오염 — spec E-5에 따라 분리 기록, 집계 은폐 금지.
- R-3 `INT-20261204-014558` 문서(intent T-07·plan Step 8 등)의 X-14 잔여 서술 잔존 — spec §10 Q1·S-09로 처리.
- R-4 cross-os-matrix `:3` 기준일과 수치 불일치 — S-07 판단 규칙.
- R-5 `testInfo` 잔존 시 `noUnusedParameters`로 typecheck 실패 — D-S1·S-03으로 차단.
- 파급: 테스트 리포트에서 annotation `x14` 소멸, next-webpack 결과가 expected failure → passed. 다른 프로젝트(shadcn·next-turbopack) 영향 0(spec E-3).
- 결정·기각(intent D-01): P3, `INT-20261204-014558` 잔여 작업 흡수 대안 기각. spec D-S1(`_testInfo` 리네임·tsconfig 완화 기각), D-S2(낡은 주석 유지 기각), D-S3(intent 문면 `:21-22`만 정정 기각).
- 범위 밖·전제(intent): `INT-20261204-014558` 문서 정정·Windows/WSL 크로스 검증·제품 소스맵 역매핑 로직 변경 제외, `CHANGELOG.md:15` 무수정. 전제: F-1은 `edb2307`로 구현 완료.
- 미해결 질문: intent 1건 → spec §10 Q1 이관, `[x]` (b) 「인계만」 확정(2026-12-08) → S-09·T-04에서 result.md 인계 1줄 기록. intent.md `## 미해결 질문`의 `[ ]` 잔존은 `updated_at` 보존을 위해 미반영 상태다.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[S-01 HEAD·status 기록 / §10 Q1 확인] --> B[S-02 test.fail·x14 annotation·testInfo 제거, 주석 정정]
  B --> C[S-03 typecheck:e2e · lint]
  C -- 실패 --> B
  C -- 통과 --> D[S-04 pnpm test:e2e:core --project=next-webpack]
  D -- 실패 --> X[중단·진단 보고, test.fail 재도입 금지]
  D -- 통과 --> E[S-05 pnpm test:e2e:core 21/0]
  E --> F[S-06 pnpm test:e2e 36/0]
  F --> G[S-07 README·cross-os-matrix 실측 정정]
  G --> H[S-08 최종 정적·범위 검증 3파일]
  H --> I{§10 Q1 답변}
  I -- a --> J[S-09 014558 문서 정정 intent-manager 위임]
  I -- b --> K[S-09 result.md 인계 1줄]
  J --> L[§A 조건부-실행 1-pass → 완료 보고]
  K --> L
```
