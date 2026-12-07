# Spec: E2E 빌드 산출물 최신성 preflight 및 baseline 전용 3건 재측정
- Intent: [INT-20261207-213139](intent.md) | Status: planned | 작성일: 2026-12-07
- Intent updated_at: 2026-12-07T21:31:39+09:00

## 1. 개요
- **원 요구·출처**: 2026-12-07 기준선 대조에서 남은 E2E 후속 3건 중 ② "E2E 빌드 산출물 최신성 preflight·baseline 전용 3건 재측정"을 수정 또는 재개 조건으로 남긴다(출처: `docs/intent/done/INT-20261207-165904-e2e-flaky-tracking-token-batch-hover-portal/result.md` 잔여 리스크 ①·② 및 토큰 배치 판정, 사용자 요청 2026-12-07). 형제 intent: `INT-20261207-213138`(hover-portal-pick-flake, 공통 줄 대표), `INT-20261207-213140`(token-batch-flaky-reclassify).
- **문제 배경**:
  - 2026-12-07 메인 트리 HEAD 실행이 낡은 `packages/extension/output/chrome-mv3`(mtime 2026-12-07T19:48:45)로 수행되어 정합성 1차 판정이 FAIL했고, 같은 spec이 20:51:46 재빌드 후 21.6s 타임아웃 실패에서 2.9s 통과로 바뀌었다(선행 `result.md:38` — 재빌드 직전 단독 2회는 "빌드 산출물 미갱신으로 `:40`(force-hover clone 대기)에서 실패").
  - `e2e/global-setup.ts:29-35`는 `access()`로 존재만 검사하며 mtime·최신성 비교가 없다.
  - baseline `d46f39f` 전용 실패 3건(`e2e/tests/core/isolation.spec.ts:9`, `e2e/tests/core/mui-portal.spec.ts:6`, `e2e/tests/core/symlink.spec.ts:18`)은 선행 `result.md:43` 가설 "status 혼합 빌드 산출물" — **미확정**, 재개 조건 "기준선 재측정 시 재빌드 강제 여부 포함" 상태다.
- **목표**: ① globalSetup에 산출물 최신성 preflight(검사·실패·안내, 자동 빌드 없음) 도입 ② 신규 빌드 조건에서 baseline 3건 재측정으로 가설 검증/기각 ③ 빌드 선행 조건을 포함한 측정 절차를 `e2e/README.md`에 고정.
- **인계 지시(intent 원문 순서)**: stale build 현황 재현 → preflight 설계·최소 구현 → baseline 3건 재측정 → 근거 기록 순서.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `e2e/global-setup.ts`: 기존 존재 검사 뒤에 최신성 검사를 추가하고 stale 시 패키지별 빌드 명령으로 실패.
  - `e2e/support/build-freshness.ts`(신규 1개, **[초안: 파일명]**): Node 내장 `node:fs/promises`·`node:path`만 사용하는 mtime 수집·비교 헬퍼.
  - `e2e/README.md` `## 초기 설정 (fresh clone)` 인접에 최신성 preflight 동작·측정 절차(빌드 선행 조건·baseline 재측정 절차) 기술.
  - baseline `d46f39f` 분리 worktree 신규 빌드 후 3건 재측정, 결과·가설 판정 기록(완료 시 `result.md`, 절차는 README).
- **Out-of-scope**
  - 제품 코드(`packages/*`) 변경(intent 제약 "제품 코드 변경 금지(승인 전)").
  - E2E 자동 빌드(실행 전 빌드 강제) — D-S1 폐기 대안.
  - flaky 은폐·일괄 타임아웃 상향, E2E 실행 시간 단축 리팩토링, CI 파이프라인 도입(intent 제약·범위 밖).
  - baseline 3건이 제품 회귀로 판명될 경우의 제품 수정(별도 intent 후보로만 기록).
  - hover-portal flake(`INT-20261207-213138`)·token-batch 재분류(`INT-20261207-213140`) 범위.
  - `e2e/scripts/install-fixtures.mjs` 변경(fixture `pnpm install`만 수행, 빌드 무관 — `:39` "[e2e:setup] all fixtures installed").

## 3. 영향 시스템 · 모듈 · 데이터
- `e2e/global-setup.ts:5-11` `REQUIRED` 5개: `:6` `packages/shared/dist/index.js`, `:7` `packages/daemon/dist/bin.js`, `:8` `packages/mcp-server/dist/index.js`(`build: 'pnpm build'`), `:9` `${extensionPath}/manifest.json`, `:10` `${extensionPath}/background.js`(`build: 'pnpm --filter @csspicker/extension build'`).
- `e2e/global-setup.ts:13-22` `REQUIRED_FIXTURES`(examples 4종 × `package.json`·`pnpm-lock.yaml`·`node_modules`, `setup: 'pnpm e2e:setup'`) — 최신성 검사 대상 아님.
- `e2e/global-setup.ts:25` 주석 "E2E 는 제품 코드를 자동 빌드하지 않는다(spec §6.2.3). 필수 산출물이 없으면 정확한 빌드 명령으로 실패한다." — 본 spec 설계 원칙의 기준.
- `e2e/global-setup.ts:27` `export default async function globalSetup(): Promise<void>`, `:29-35` `access()` 존재 검사 루프, `:46-49` 오류 메시지 "CSSPicker E2E prerequisites are missing. Prepare the workspace first:" + "Setup order: pnpm install → pnpm e2e:setup → pnpm e2e:install → pnpm build".
- `e2e/support/paths.ts:8` `repoRoot`, `:12` `const defaultExtensionPath = resolve(repoRoot, 'packages/extension/output/chrome-mv3');`, `:14` `process.env.CSSPICKER_E2E_EXTENSION_PATH`, `:16-21` `export const extensionPath`(빈 값이면 기본 경로, 상대 경로면 `repoRoot` 기준 resolve).
- 루트 `package.json:18` `"build": "pnpm -r build"`, `:19` `"test:e2e:core": "playwright test --config=e2e/playwright.core.config.ts"`, `:20` `"test:e2e": "playwright test --config=e2e/playwright.config.ts"`, `:21` `"typecheck:e2e": "tsc -p e2e/tsconfig.json --noEmit"`, `:22` `"e2e:install": "playwright install chromium"`, `:23` `"e2e:setup": "node e2e/scripts/install-fixtures.mjs"`. pretest 자동 빌드 훅 없음.
- 패키지 빌드: `packages/extension/package.json:8` `"build": "wxt build && node scripts/verify-manifest.mjs"`, `packages/daemon/package.json:20`·`packages/mcp-server/package.json:13`·`packages/shared/package.json:17` `"build": "tsc -p tsconfig.build.json"`, `packages/extension/wxt.config.ts:8` `outDir: 'output'`.
- 빌드 입력 경계: shared·daemon·mcp-server `tsconfig.build.json`은 `"include": ["src"]`, `"exclude": ["src/**/*.test.ts", "src/testing/**"]`. extension 소스는 `packages/extension/entrypoints/`·`lib/`·`components/`·`wxt.config.ts`.
- extension → shared 의존: `packages/shared/package.json:13` `"default": "./dist/index.js"`(`:11` `"@csspicker/source": "./src/index.ts"` 조건은 `tsconfig` `customConditions`용), `packages/extension/wxt.config.ts:15-17` vite 설정에 `resolve.conditions` 없음 → WXT 번들은 shared `dist`를 소비(§9 가정 A-1).
- Playwright: `e2e/playwright.config.ts:15` `testDir: './tests'`, `:16-17` `fullyParallel: false`·`workers: 1`, `:18` `timeout: 120_000`, `:21` `globalSetup: './global-setup.ts'`; projects `isolation`(`:52`), `mui`(`:60`, `mui-portal.spec.ts`·`fixture-smoke.spec.ts`), `monorepo`(`:65`, `symlink.spec.ts`·`fixture-smoke.spec.ts`). `e2e/playwright.core.config.ts:4-10` `CORE_PROJECTS`(shadcn, next-turbopack, next-webpack, isolation, path-normalization), `:14` `...baseConfig`(globalSetup 공유) — mui·monorepo는 core 미포함.
- 산출물 소비처: `e2e/fixtures/browser.ts:46` `headless: false`, `:56-57` `--disable-extensions-except=${extensionPath}`·`--load-extension=${extensionPath}`, `e2e/fixtures/daemon.ts:46` `packages/daemon/dist/bin.js`, `e2e/fixtures/mcp-client.ts:33` `packages/mcp-server/dist/index.js`.
- 기존 mtime 수단: global-setup에 `child_process`·git 호출 없음, mtime 비교 로직 없음(`e2e/fixtures/temp-home.ts:72` `stat`은 0600 권한 검사용).
- 문서: `e2e/README.md:40` `## 초기 설정 (fresh clone)`, `:43-47` 명령 순서(`pnpm install`→`pnpm e2e:setup`→`pnpm e2e:install`→`pnpm build`), `:50` global-setup 조기 실패 서술(최신성 서술 없음). `docs/`에 E2E 측정 절차 문서 없음.
- 데이터: 영속 데이터·스키마 변경 없음. 파일 시스템 mtime 읽기 전용.

## 4. 기능 요구사항 (FR-n)
- **FR-1 최신성 검사**: globalSetup은 존재 검사(`:29-35`) 통과 후 아래 4개 그룹마다 "산출물 mtime < 입력 최신 mtime"이면 stale로 수집한다(동일 mtime은 fresh).
  - shared: 산출물 `packages/shared/dist/index.js` / 입력 `packages/shared/src/**`(제외 `*.test.ts`·`src/testing/**`) + `packages/shared/tsconfig.json`·`tsconfig.build.json`·`package.json`.
  - daemon: 산출물 `packages/daemon/dist/bin.js` / 입력 `packages/daemon/src/**`(동일 제외) + 동일 설정 3종.
  - mcp-server: 산출물 `packages/mcp-server/dist/index.js` / 입력 `packages/mcp-server/src/**`(동일 제외) + 동일 설정 3종.
  - extension: 산출물 `${extensionPath}/manifest.json`·`${extensionPath}/background.js` 중 더 오래된 mtime / 입력 `packages/extension/entrypoints/**`·`lib/**`·`components/**`(제외 `*.test.ts`·`*.test.tsx`) + `packages/extension/wxt.config.ts`·`package.json`·`tsconfig.json` + `packages/shared/dist/index.js`(가정 A-1).
- **FR-2 실패·안내**: stale이 1건 이상이면 `Error`를 throw해 E2E를 시작하지 않는다. 메시지는 stale 그룹별로 산출물 경로·산출물 mtime·가장 최신 입력 경로·입력 mtime·빌드 명령(shared/daemon/mcp-server `pnpm build`, extension `pnpm --filter @csspicker/extension build`, shared stale 시 extension도 재빌드되는 `pnpm build` 권장)과 "E2E는 자동 빌드하지 않는다" 1줄을 포함한다. 자동 빌드·자동 재시도는 하지 않는다.
- **FR-3 존재 검사 우선**: 필수 산출물·fixture 누락이 있으면 기존 메시지(`:46-49`)로 먼저 실패하고 최신성 검사는 수행하지 않는다(기존 동작 무변경).
- **FR-4 외부 확장 경로**: `CSSPICKER_E2E_EXTENSION_PATH`가 비어 있지 않으면 extension 그룹의 최신성 검사는 건너뛰고(입력 소스를 알 수 없음) `console.warn` 1줄로 "extension freshness check skipped (CSSPICKER_E2E_EXTENSION_PATH set)" 취지를 출력한다. 존재 검사(`:9-10`)와 shared·daemon·mcp-server 최신성 검사는 유지한다.
- **FR-5 측정 절차 문서화**: `e2e/README.md`에 ① 최신성 preflight 동작(대상·비교 기준·실패 시 명령) ② 측정 절차(신규 빌드 선행 → 산출물 mtime 기록 → 실행) ③ baseline 재측정 절차(분리 worktree·`--project` 지정·mtime 기록)를 기술한다.
- **FR-6 baseline 재측정·판정**: baseline `d46f39f` 분리 worktree에서 신규 빌드(산출물 mtime 기록) 후 3건을 `--project isolation`·`--project mui`·`--project monorepo`로 실행하고, 3건별 pass/fail·소요·산출물 mtime으로 가설 "status 혼합 빌드 산출물"을 검증(3건 통과) 또는 기각(1건 이상 재현 실패)해 근거를 기록한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 의존성**: 신규 npm 의존성·외부 도구 도입 0건. Node 내장 `fs`(`node:fs/promises`)·`path`만 사용, `child_process`·git 호출 금지.
- **NFR-2 성능**: 최신성 검사는 4개 그룹 디렉터리 재귀 `stat`만 수행해 globalSetup 지연을 수 초 이내로 유지한다(`node_modules`·`dist`·`output`·`.wxt` 하위는 순회하지 않음).
- **NFR-3 코드 컨벤션**: `AGENTS.md §4` — 신규 파일 `kebab-case.ts`, named export(globalSetup default export는 Playwright 계약상 기존 유지), `import type` 사용, `enum` 금지.
- **NFR-4 인코딩**: UTF-8 No BOM·순수 LF·파일 끝 개행·2-space(`.editorconfig`·`.gitattributes`).
- **NFR-5 플랫폼**: 경로 조합은 `node:path` `join`/`resolve`로 하여 macOS·Windows·WSL에서 동일 동작.
- **NFR-6 환경·재현(intent 원문)**: macOS(darwin), headed Chromium, `pnpm test:e2e`; 2026-12-07 측정에서 수정 후 전체 스위트 1차 31 passed/5 failed·2차 34 passed/2 failed, baseline `d46f39f` 30 passed/5 failed·HEAD `9dacf57` 34 passed/2 failed(+기대 실패 1), token-batch 단독·전체 4회 통과 후 전체 스위트 1회 실패.

## 6. 인터페이스 · 데이터 스키마
- **[확정] 비교 기준**: 산출물 mtime vs 입력 파일 최신 mtime(`fs.stat().mtimeMs`). 입력 집합은 FR-1 목록, 제외 규칙은 `tsconfig.build.json` `exclude`와 동일.
- **[확정] 자동 빌드 없음 · 우회 env 미도입**: D-S1·D-S2(§9).
- **[초안] 헬퍼 시그니처** (`e2e/support/build-freshness.ts`):
  ```ts
  export type FreshnessTarget = {
    label: string;            // 'shared' | 'daemon' | 'mcp-server' | 'extension'
    artifacts: string[];      // 절대 경로, 가장 오래된 mtime 사용
    inputs: string[];         // 파일 또는 디렉터리 절대 경로(디렉터리는 재귀)
    exclude?: (path: string) => boolean;
    build: string;            // 안내할 빌드 명령
  };
  export type StaleEntry = {
    label: string;
    artifact: string;
    artifactMtime: Date;
    newestInput: string;
    newestInputMtime: Date;
    build: string;
  };
  export async function findStaleArtifacts(targets: FreshnessTarget[]): Promise<StaleEntry[]>;
  ```
- **[초안] 실패 메시지 형식**:
  ```text
  CSSPicker E2E build artifacts are stale (E2E does not auto-build). Rebuild first:
  - packages/daemon/dist/bin.js (built 2026-12-07T19:48:45)
    newer source: packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.ts (2026-12-07T21:47:46)
    build: pnpm build
  ```
  경로는 `repoRoot` 기준 상대 표기, 시각은 로컬 ISO 초 단위.

## 7. 예외 · 엣지 케이스
- 입력 디렉터리 부재(예: 특정 패키지에 `components/` 없음): 건너뛰고 오류로 보지 않는다.
- 산출물 누락: FR-3에 따라 기존 존재 검사 메시지가 우선(최신성 검사 미실행).
- 테스트 파일만 수정(`*.test.ts(x)`, `src/testing/**`): 빌드 입력이 아니므로 stale 아님.
- `git checkout`·브랜치 전환·worktree 생성으로 소스 mtime이 갱신되면 내용 동일해도 stale 판정(보수적 오탐) — 재빌드로 해소되며 은폐보다 안전한 방향으로 수용.
- 미래 시각 mtime·시계 오차: 비교는 단순 대소 비교, 특수 처리 없음(§9 리스크 R-3).
- 빌드 실패로 부분 산출물이 남은 경우: 산출물 mtime이 갱신되었어도 빌드 명령 exit code는 검사하지 않는다(범위 밖, README에 "빌드 exit 0 확인" 명시).
- `CSSPICKER_E2E_EXTENSION_PATH` 상대 경로: `paths.ts:16-21` 해석 결과를 그대로 사용하며 extension 최신성은 FR-4로 건너뜀.
- shared만 stale: shared 그룹과 extension 그룹(입력에 shared dist 포함 시 shared 재빌드 후 판정) 안내는 `pnpm build` 1개로 수렴.
- `playwright.core.config.ts`(`:14` `...baseConfig`)도 같은 globalSetup을 공유하므로 `pnpm test:e2e:core`에도 동일 적용.
- 기각 접근: "실행 전 빌드 강제"(자동 빌드), git commit 시각 비교(미커밋 변경 미반영·`child_process` 필요), 콘텐츠 해시 비교(빌드 산출물과 소스 1:1 매핑 불가·비용) — §9 D-S1·D-S3.

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-1)**: `pnpm build` exit 0 직후 `pnpm exec playwright test --config=e2e/playwright.config.ts --project isolation`이 globalSetup을 통과해 테스트 단계에 진입한다.
- **AC-2 (FR-1·FR-2)**: fresh 상태에서 `touch packages/daemon/src/bin.ts` 후 같은 명령이 globalSetup에서 실패하고 메시지에 `packages/daemon/dist/bin.js`·`packages/daemon/src/bin.ts`·`pnpm build`가 포함된다. `pnpm build` 재실행 후 AC-1과 같이 통과한다.
- **AC-3 (FR-1·FR-2)**: fresh 상태에서 `packages/extension/lib/` 하위 비테스트 파일 1개를 `touch`하면 실패 메시지에 `manifest.json` 경로와 `pnpm --filter @csspicker/extension build`가 포함된다.
- **AC-4 (FR-1)**: fresh 상태에서 `*.test.ts` 파일만 `touch`하면 stale로 판정하지 않는다.
- **AC-5 (FR-4)**: `CSSPICKER_E2E_EXTENSION_PATH`를 기존 산출물 경로로 지정하고 extension 소스를 `touch`해도 extension stale로 실패하지 않으며 skip 경고 1줄이 출력된다. 같은 조건에서 daemon 소스 `touch` 시에는 실패한다.
- **AC-6 (FR-3)**: 필수 산출물 1개를 임시 이동(검증 후 원복)하면 기존 "CSSPicker E2E prerequisites are missing" 메시지로 실패한다.
- **AC-7 (NFR-1·제약)**: `pnpm typecheck:e2e`·`pnpm lint` exit 0, 루트 `package.json` 의존성 변경 0건, `git diff --stat -- packages/` 출력 0줄.
- **AC-8 (FR-5)**: `e2e/README.md`에 preflight 대상·비교 기준·실패 시 명령과 baseline 재측정 절차(worktree·신규 빌드·mtime 기록·`--project` 명령)가 존재한다.
- **AC-9 (FR-6)**: baseline `d46f39f` 신규 빌드 worktree의 산출물 mtime 4종과 3건(`isolation.spec.ts:9`·`mui-portal.spec.ts:6`·`symlink.spec.ts:18`)별 pass/fail·소요, 가설 판정(검증/기각)이 기록된다(완료 시 `result.md`).

## 9. 가정과 리스크
- **결정(intent)**:
  - D-01: 최신성 preflight 도입과 baseline 3건 재측정을 한 intent로 묶는다 — 근거: ④ stale build 가설 검증 결과가 preflight 설계 근거 / 폐기 대안: 결과 문서 기록만 남김.
  - D-02: 분해 — 그룹 2/3: E2E 빌드 최신성·baseline 재측정, 근거: ① 독립 결과·③ e2e 실행 파이프라인 동일 변경 단위 / 폐기 대안: hover-portal·token-batch와 단일 "E2E 신뢰성" intent.
- **결정(spec)**:
  - D-S1: preflight는 검사·실패·안내만 하고 자동 빌드하지 않는다 — 근거: `e2e/global-setup.ts:25` 원칙("E2E 는 제품 코드를 자동 빌드하지 않는다(spec §6.2.3)")과 정합, intent 제안 결과 중 "최신성 검사" 선택 / 폐기 대안: 실행 전 빌드 강제(원칙 위배·실행 시간 증가·빌드 실패가 E2E 실패로 섞임).
  - D-S2: 우회 env(opt-out)를 도입하지 않는다 — 근거: intent 제약 "flaky 은폐 … 금지", stale 산출물 측정이 이번 FAIL 원인; 외부 산출물 사용은 기존 `CSSPICKER_E2E_EXTENSION_PATH`(FR-4)로 충족 / 폐기 대안: `CSSPICKER_E2E_SKIP_FRESHNESS=1`.
  - D-S3: 비교 수단은 파일 mtime — 근거: 미커밋 작업 트리 변경까지 반영, Node 내장 `fs`만으로 구현 / 폐기 대안: git commit 시각 비교(`child_process`, 미커밋 미반영), 콘텐츠 해시.
- **가정**:
  - A-1: WXT(vite) 번들은 `@csspicker/shared`를 `packages/shared/package.json:13` `default`(dist)로 해석한다(`wxt.config.ts:15-17`에 conditions 미설정). 틀리면 extension 입력의 `packages/shared/dist/index.js`를 `packages/shared/src/**`로 교체.
  - A-2: `tsc -p tsconfig.build.json`(incremental 미설정)과 `wxt build`는 매 빌드마다 대표 산출물을 재기록해 mtime이 빌드 시각을 대표한다.
  - A-3: daemon·mcp-server는 런타임에 shared `dist`를 import하므로 shared 변경만으로 daemon·mcp-server 재빌드는 불필요하다(shared 그룹 stale로 안내).
- **리스크**:
  - R-1: 보수적 오탐(checkout·touch)으로 재빌드 빈도 증가 — 안내 메시지에 명령을 정확히 제공해 비용 최소화.
  - R-2: baseline 재측정에서 3건이 신규 빌드에서도 실패하면 가설 기각 → 제품 회귀 후보. 제품 수정은 범위 밖이므로 후속 intent/IDEA 후보로만 기록.
  - R-3: 시계 오차·외부 도구가 mtime을 보존 복사한 산출물은 오판 가능(README 주의 1줄).
  - R-4: baseline worktree에는 preflight가 없으므로(이전 커밋) 산출물 mtime을 수동 `stat`으로 기록해야 한다(선행 `result.md:19` 선례: manifest 21:17:05, shared 21:17:03, daemon 21:17:04).
- **환경·재현 실측(작성 시점 2026-12-07, 메인 트리)**: 산출물 `packages/shared/dist/index.js` 19:48:44, `packages/daemon/dist/bin.js` 19:48:45, `packages/mcp-server/dist/index.js` 19:48:45, `packages/extension/output/chrome-mv3/manifest.json`·`background.js` 20:51:47 / 최신 입력 shared `src/index.ts` 19:24:38, daemon `src/sourcemap/next-eval-sourcemap-resolver.ts` 21:47:46, mcp-server `src/daemon-client.ts` 19:45:05, extension `lib/main-world/source-key.ts` 21:42:02 → daemon·extension stale 재현 상태(T-01 출발점, 진행 중 active intent 변경분 기인).
- **선행 근거(원문)**: 선행 `result.md:13` baseline `d46f39f` "35 tests → 30 passed / 5 failed / 0 flaky. 실패: E-9(`:245`), ui/hover-portal(`:73` 3D 타임아웃), isolation:9, mui-portal:6, symlink:18", `:42-43` 기준선 전용 3건 가설 미확정·재개 조건, `:69` 후속 ③ "기준선 재측정 시 강제 재빌드 절차 포함". 로그: `/private/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/opencode/verify-rebuild.log`·`e2e-baseline-d46f39f.log`·`e2e-head-9dacf57-worktree.log`(2026-12-07 실존 확인, 임시 디렉터리라 영속 미보장).
- **인계 충실성 대조표 (11범주)**:

| 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 S1 | 통과 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-1~6·§8 AC-1~9 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3(±0행 재확인) | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2 Out-of-scope·§5 NFR-1·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`·`- D-02:` | §9 결정(intent)·D-S1~S3 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope·§9 R-2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | D-01·D-02 폐기 대안 | §6·§7 기각 접근·§9 D-S1~S3 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-6·§9 실측 | §2 S1·S6·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·`## 제약` | §9 A-1~A-3·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 통과 |

- **원문 보존 확인**: 수치(19:48:45·20:51:46·21.6s·2.9s·30 passed/5 failed 등)·명령(`pnpm build`, `pnpm --filter @csspicker/extension build`, `pnpm test:e2e` 등)·`경로:라인`·커밋(`d46f39f`·`9dacf57`)을 원문 그대로 인용함.
- **모의 독해 판정**: 새 세션이 spec/plan만으로 stale 재현(S1) → 헬퍼·globalSetup 구현(S2~S3) → 검증(S4) → README(S5) → baseline 재측정(S6) → 판정 기록(S7)을 추가 질의 없이 수행 가능 — 통과.

## 10. 미해결 질문 (Open questions)
- 없음
