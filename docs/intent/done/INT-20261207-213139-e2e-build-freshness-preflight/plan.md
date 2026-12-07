# Plan: E2E 빌드 산출물 최신성 preflight 및 baseline 전용 3건 재측정
- Intent: [INT-20261207-213139](intent.md) | Tier: 2 | 작성일: 2026-12-07
- Intent updated_at: 2026-12-07T21:31:39+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**: 변경은 `e2e/` 단일 모듈 3파일(`e2e/global-setup.ts` 수정, `e2e/support/build-freshness.ts` 신규, `e2e/README.md` 수정)로 국소적이나, globalSetup은 `pnpm test:e2e`·`pnpm test:e2e:core`(`e2e/playwright.core.config.ts:14` `...baseConfig`) 전 스위트의 진입 게이트이므로 동작 변경 설계·회귀 검증이 필요해 Tier 1을 초과한다.
- Tier 3 미해당: 제품 코드(`packages/*`)·공유 계약·보안·마이그레이션 변경 0건, 전역 아키텍처 영향 없음.
- `[배포·계약 자산 경로]` 미해당(이 프로젝트 `e2e/`는 대상 아님). 하드 게이트 후보 신규 경로 없음.

## 2. 실행 순서 (Steps)
- **S1 stale 재현 (T-01, 읽기 전용)**: 원 요구 ②(선행 `result.md` 후속 ③)의 출발점. 메인 트리에서 산출물 5종과 그룹별 최신 입력 mtime을 기록한다.
  - 명령: `stat -f '%Sm %N' -t '%FT%T' packages/shared/dist/index.js packages/daemon/dist/bin.js packages/mcp-server/dist/index.js packages/extension/output/chrome-mv3/manifest.json packages/extension/output/chrome-mv3/background.js`와 그룹별 `find … -type f ! -name '*.test.ts' | xargs stat … | sort | tail -1`.
  - 검증: spec §9 실측(daemon 21:47:46 > 19:48:45, extension 21:42:02 > 20:51:47)과 같은 stale 판정을 재확인. 롤백: 없음(읽기 전용).
- **S2 헬퍼 구현 (T-02)**: `e2e/support/build-freshness.ts` 신규 — spec §6 [초안] `FreshnessTarget`·`StaleEntry`·`findStaleArtifacts()`를 `node:fs/promises`(`stat`, `readdir` 재귀)·`node:path`만으로 구현. `node_modules`·`dist`·`output`·`.wxt` 디렉터리는 순회 제외, 부재 경로는 무시.
  - 검증: `pnpm typecheck:e2e` exit 0. 롤백: 파일 삭제.
- **S3 globalSetup 통합 (T-02)**: `e2e/global-setup.ts`에 spec FR-1 그룹 4개 정의(입력·제외·빌드 명령), 기존 존재 검사(`:29-35`·`:46-49`) 통과 후에만 `findStaleArtifacts()` 호출(FR-3), stale 시 spec §6 형식 메시지로 throw(FR-2), `CSSPICKER_E2E_EXTENSION_PATH` 비어 있지 않으면 extension 그룹 제외 + `console.warn` 1줄(FR-4, `e2e/support/paths.ts:14`·`:16-21` 재사용). `:25` 주석은 유지하고 최신성 검사 1줄 보강만 허용.
  - 검증: `pnpm typecheck:e2e`, `pnpm lint` exit 0. 롤백: `git checkout -- e2e/global-setup.ts`.
- **S4 preflight 동작 검증 (T-02)**: spec AC-1~AC-6 순서대로 수행.
  - `pnpm build` exit 0 → `pnpm exec playwright test --config=e2e/playwright.config.ts --project isolation` globalSetup 통과(AC-1).
  - `touch packages/daemon/src/bin.ts` → 동일 명령 globalSetup 실패·메시지 확인 → `pnpm build` → 통과(AC-2).
  - `packages/extension/lib/` 비테스트 파일 `touch` → extension 명령 안내 확인(AC-3) → `pnpm --filter @csspicker/extension build`.
  - `*.test.ts`만 `touch` → stale 아님(AC-4). `CSSPICKER_E2E_EXTENSION_PATH=packages/extension/output/chrome-mv3` 지정 시 skip 경고(AC-5). 산출물 1개 임시 이동 → 기존 missing 메시지 → 원복(AC-6).
  - 롤백: `touch`는 내용 무변경, 산출물 원복 후 `pnpm build`로 fresh 복구.
- **S5 README 문서화 (T-02·T-03)**: `e2e/README.md:40` `## 초기 설정 (fresh clone)` 인접에 "빌드 최신성 preflight"와 "측정 절차(baseline 재측정 포함)" 서술 추가, `:50` 존재 검사 서술에 최신성 검사 1줄 보강(FR-5, AC-8). 롤백: `git checkout -- e2e/README.md`.
- **S6 baseline 3건 재측정 (T-03)**: 
  - `git worktree add <scratch>/csspicker-baseline-d46f39f d46f39f` → 해당 worktree에서 `pnpm install --frozen-lockfile`·`pnpm e2e:setup`·`pnpm e2e:install`·`pnpm build`·`pnpm --filter @csspicker/extension build`(선행 `result.md:19` 선례 순서) 모두 exit 0 확인.
  - 산출물 mtime 기록: `stat`으로 shared·daemon·mcp-server dist와 `output/chrome-mv3/manifest.json`(baseline 커밋에는 preflight 없음 — spec §9 R-4).
  - 실행: `pnpm exec playwright test --config=e2e/playwright.config.ts --project isolation --project mui --project monorepo` (macOS headed Chromium, `workers: 1`). 대상 3건(`isolation.spec.ts:9`·`mui-portal.spec.ts:6`·`symlink.spec.ts:18`) pass/fail·소요 기록. 대조로 HEAD 메인 트리(preflight 적용·fresh)에서 같은 명령 1회.
  - 타임아웃 상향·재시도 옵션(`--retries`) 사용 금지(flaky 은폐 금지 제약).
  - 롤백: `git worktree remove --force <scratch>/csspicker-baseline-d46f39f`.
- **S7 판정·기록 (T-03)**: 3건 모두 통과 → 가설 "status 혼합 빌드 산출물" 검증(기준선 실패는 stale 산출물 기인), 1건 이상 실패 → 해당 건 가설 기각·제품 회귀 후보로 후속 intent/IDEA 후보 기록(제품 수정 금지). 증거(명령·exit code·mtime·pass/fail)는 완료 시 `result.md`에 남기고 README에는 절차만 고정(AC-9).

## 3. Intent 태스크 매핑
| Intent 태스크 | Steps | FR/AC |
| :--- | :--- | :--- |
| T-01 [P1] stale build 재현 및 preflight 요구 정리 | S1 | FR-1 근거·spec §9 실측 |
| T-02 [P1] E2E 산출물 최신성 검사 또는 실행 전 빌드 강제 최소 구현 | S2·S3·S4·S5 | FR-1~FR-5 / AC-1~AC-8 (D-S1에 따라 "최신성 검사" 선택) |
| T-03 [P2] baseline 전용 3건 재측정 및 가설 검증·기록 | S5·S6·S7 | FR-5·FR-6 / AC-8·AC-9 |

- 제안 결과 매핑: "최신성 검사 가드·명확한 안내" → T-02, "baseline 3건 재측정·가설 검증/기각" → T-03, "측정 절차 문서 고정" → S5(T-02·T-03).
- 인계 지시 순서(stale build 현황 재현 → preflight 설계·최소 구현 → baseline 3건 재측정 → 근거 기록)는 S1 → S2~S5 → S6 → S7과 1:1 대응.

## 4. 검증 계획 (DoD)
- 정적: `pnpm typecheck:e2e`, `pnpm lint`(oxlint + `scripts/verify-invariants.mjs` + `scripts/verify-docs.mjs`) exit 0. `pnpm format:check`는 범위가 `packages scripts`라 `e2e/` 미포함 — 회귀 확인용으로만 exit 0 확인.
- 기능: spec AC-1~AC-6(S4) 수동 재현 결과(명령·exit code·메시지 요지) 기록. 단위 테스트 러너는 `e2e/`에 없으므로 신규 도입하지 않는다.
- 재측정: AC-9(S6) — baseline worktree 산출물 mtime + 3건 결과 + HEAD 대조 1회.
- 제약 확인: `git diff --stat -- packages/` 0줄, 루트 `package.json` 무변경, 신규 의존성 0건(AC-7). 인코딩 UTF-8 No BOM·LF.
- 정합성 게이트(§A 기록 4필드):
  `게이트: 조건부-실행 / 근거: ③ 미충족(FR 6건·AC 9건) / 방식: 1-pass` (저위험 ① 3파일·단일 모듈 `e2e/` 충족, ② `zAgent-code-tester` Pass 후 판정, ③ FR+AC 15건 > 3 미충족)

## 5. 리스크 · 파급
- **파급**: globalSetup 공유로 `pnpm test:e2e`·`pnpm test:e2e:core` 모두 stale 시 즉시 실패 — 개발자는 실행 전 빌드가 필수가 됨(의도된 변화, README·메시지로 안내).
- **결정 반영**: D-01(한 intent로 묶음)·D-02(그룹 2/3 분해) 유지, D-S1(자동 빌드 폐기)·D-S2(opt-out env 미도입)·D-S3(mtime 비교, git·해시 기각)은 구현 시 번복 금지 — 번복 필요 시 spec 갱신 후 진행.
- **제약**: 제품 코드 변경 금지(승인 전), flaky 은폐·일괄 타임아웃 상향 금지, 실행 시간 단축 리팩토링·CI 도입은 범위 밖.
- **범위 밖·전제**: baseline 3건이 제품 회귀인지 여부는 재측정 전 미확정 — S7 결과로만 판단, 회귀 판명 시 후속 intent 후보로만 기록.
- **리스크**: R-1 보수적 오탐(checkout·touch) / R-2 가설 기각 시 후속 필요 / R-3 시계 오차·mtime 보존 복사 / R-4 baseline worktree에 preflight 부재(수동 `stat` 기록) / A-1 WXT의 shared 해석 가정이 틀리면 extension 입력 교체(spec §9).
- **환경 의존**: S4·S6은 macOS headed Chromium 실행이 필요하며 현재 메인 트리는 daemon·extension stale 상태(spec §9 실측) — S4 착수 전 `pnpm build`로 fresh 기준을 먼저 만든다. 다른 active intent 변경분이 빌드를 깨면 S4·S6을 보류하고 사유를 기록.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1[S1 stale 재현: 산출물·입력 mtime 기록] --> S2[S2 build-freshness.ts 헬퍼]
  S2 --> S3[S3 global-setup 통합: 존재 검사 후 최신성 검사]
  S3 --> S4{S4 AC-1~AC-6 검증}
  S4 -- 실패 --> S2
  S4 -- 통과 --> S5[S5 e2e/README.md 절차 고정]
  S5 --> S6[S6 d46f39f worktree 신규 빌드 + mtime 기록 + isolation/mui/monorepo 실행]
  S6 --> S7{S7 3건 판정}
  S7 -- 3건 통과 --> V[가설 검증: stale 산출물 기인]
  S7 -- 1건 이상 실패 --> R[가설 기각: 제품 회귀 후보 후속 기록]
  V --> G[정합성 게이트 조건부-실행 1-pass]
  R --> G
```
