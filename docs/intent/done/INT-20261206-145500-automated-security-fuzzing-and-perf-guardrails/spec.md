# Spec: 자동화 보안 퍼징·정적 가드 및 성능 회귀 계측 가드레일 도입
- Intent: [INT-20261206-145500](intent.md) | Status: active | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00

## 1. 개요
- 원 요구: 전문가 검증 파이프라인 보강 일환으로 보안 퍼징(`fast-check`)·정적 보안/성능 가드·이벤트 루프 및 Playwright CDP 성능 회귀 계측 자동화 가드레일을 신규 P2 intent로 등록 (출처: 대화 요청, 2026-12-06).
- 문제 요지: 경로 위조 방어(`INT-20261206-011544`), 자연어 스타일 요청 정제(`INT-20261206-005538`), 데몬 요청 경로 비동기화·부하 방어(`INT-20261206-130548`), Playwright E2E(`INT-20261204-014558`)가 수동 예제 기반 단위 테스트에만 의존하면 엣지 유니코드·경로 정규화 우회·동기 fs 회귀·이벤트 루프/메모리 회귀를 지속적·자동적으로 차단하기 어렵다. 향후 리팩토링·기능 추가 시 `*Sync` fs 호출 재유입, `innerHTML` 오용, 비정수/비상수 시간 토큰 비교, 이벤트 루프 지연·JSHeap 누수 회귀가 코드 리뷰만으로 누락될 위험이 있다.
- 목표: ① `fast-check` 기반 Property-based 퍼징 테스트 스위트 도입(`isWithinRoot`·`bundler-path-normalizer`·`sanitizeStyleRequest`·`INT-20261206-005146` 복제 DOM allowlist 정제 함수, D-04), ② `pnpm lint` 단계 정적 보안·성능 가드 강화(`scripts/verify-invariants.mjs` 단일 확장 확정 — 데몬 요청 경로 `*Sync` fs 금지·`innerHTML` 금지[`005146` 단일 정제·직렬화 함수 예외 경로 허용, D-04]·토큰/코드 `crypto.timingSafeEqual` 강제), ③ 성능 회귀 계측 가드 구축(데몬 부하 테스트 Node `perf_hooks.monitorEventLoopDelay()` p99 단언 + Playwright CDP `Performance.getMetrics` 기반 JSHeap/LayoutDuration 계측 — 초기 경고 모드 → 통계 축적 후 차단 2단계 운영, D-04).
- 인계: 선행 intent(`INT-20261206-011544`·`INT-20261206-005538`·`INT-20261206-130548`·`INT-20261204-014558`·`INT-20261206-005146`) 구현 상태 확인 후 퍼징 → 정적 가드 → 성능 회귀 계측 순으로 구현하며, 착수 시 Tier 산정은 `zAgent-code-planner`가 교차 검증한다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - 루트 개발 의존성 `fast-check` 도입(`package.json` `devDependencies`) 및 `THIRD_PARTY_NOTICES.md` `## 개발 의존성` 라이선스 고지 추가(FR-1, D-02).
  - Property-based 퍼징 테스트 4종 추가: `packages/daemon/src/path/path-candidates.test.ts`(또는 인근 `*.fuzz.test.ts`), `packages/daemon/src/path/bundler-path-normalizer.test.ts`(또는 인근 `*.fuzz.test.ts`), `packages/shared/src/schemas/pending-change.test.ts` 인근 `sanitizeStyleRequest` 퍼징 테스트, `INT-20261206-005146` 복제 DOM allowlist 정제 함수 퍼징 테스트(FR-2, D-04).
  - 정적 보안·성능 가드 강화: `scripts/verify-invariants.mjs` 단일 확장(§10 확정, D-03)으로 ① 데몬 요청 경로 `*Sync` fs 호출 금지, ② 프로덕션 소스 `innerHTML`/`outerHTML` 금지(`INT-20261206-005146` 단일 정제·직렬화 함수 예외 경로 명시 허용, D-04), ③ 토큰/코드 비교 `crypto.timingSafeEqual` 강제 규칙을 `pnpm lint`에 통합하고, 가드 자체의 회귀 단위 테스트를 추가(FR-3~FR-5).
  - 성능 회귀 계측 가드 구축: ① `packages/daemon` 부하 테스트 내 Node `perf_hooks.monitorEventLoopDelay()` p99 임계 단언 추가(FR-6), ② `e2e/` 내 `INT-20261204-014558` E2E 하네스 확장용 Playwright CDP `Performance.getMetrics` 기반 JSHeap/LayoutDuration 계측 가드 추가(초기 경고 모드 → 통계 축적 후 차단 2단계 운영, FR-7, D-04).
- **Out-of-scope**
  - 선행 보안·성능·3D 기능 자체의 구현(`INT-20261206-011544` 경로 위조 방어, `INT-20261206-005538` `sanitizeStyleRequest` 구현, `INT-20261206-130548` 데몬 요청 경로 `*Sync` 비동기 전환 및 `pair-code.ts` `timingSafeEqual` 전환·부하 방어, `INT-20261204-014558` E2E 하네스 구축, `INT-20261206-005146` 복제 DOM `srcdoc` 정제 모듈 구현)은 각 해당 intent 소관이며 본 intent는 회귀 방지 자동화 가드레일 구축만 담당한다.
  - `packages/shared` 런타임 의존성 추가(`zod` 외 추가 금지 유지, AGENTS.md §4.1) 및 별도 ESLint 도입(D-03 폐기 대안).
  - 외부 APM·지속적 벤치마크 대시보드·클라우드 프로파일러 구축.

## 3. 영향 시스템 · 모듈 · 데이터
> 모든 소스 `경로:라인`은 2026-12-08 `zAgent-code-planner`가 실제 파일에서 확인한 스냅샷이다(기준: 당일 작업 트리 HEAD, `scripts/verify-invariants.*` 행은 같은 날 리팩터링 최종본으로 재측정). 라인 번호는 이후 리팩토링에서 이동할 수 있으므로 구현·검증 시 **심볼명**으로 재확인한다.

| 경로:라인 | 확인한 사실 | 본 spec 관련 |
| :------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------- |
| `package.json:6`, `:7-9` | `"packageManager": "pnpm@10.26.1"`, `"engines": { "node": ">=22.12" }` | 환경·런타임 기준 |
| `package.json:11-13` | `"lint": "oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs"`, `"lint:invariants": "node --test scripts/verify-invariants.test.mjs && node scripts/verify-invariants.mjs"`, `"lint:docs"` | FR-3~FR-5 진입점(가드 단위 테스트가 `pnpm lint`에 자동 포함) |
| `package.json:16-21` | `typecheck`, `test`, `test:scripts`(`:18`, `node --test scripts/verify-invariants.test.mjs` — 수동 실행용), `build`, `test:e2e:core` (`e2e/playwright.core.config.ts`), `test:e2e` (`e2e/playwright.config.ts`) | FR-2·FR-6·FR-7 검증 |
| `package.json:29,32-36` | devDependencies `"@playwright/test": "1.65.2"`(`:29`), `"fast-check": "^4.11.0"`(`:32`), `"oxfmt": "^0.81.0"`(`:33`), `"oxlint": "^1.96.0"`(`:34`), `"typescript": "^6.0.3"`(`:35`), `"vitest": "^5.1.2"`(`:36`) | `fast-check` devDependency 위치 |
| `.oxlintrc.json:1-98` | `plugins: ["react", "typescript", "oxc"]` (`:3`), 4개 패키지별 `no-restricted-imports` override(`:21-97`), `packages/extension/components/**` 미포함, `no-restricted-syntax` 미설정 | D-03·§10 판정 근거(변경 없음) |
| `scripts/verify-invariants.mjs`(393행, 2026-12-08 최종) · `scripts/verify-invariants.test.mjs`(329행, `node --test` 15건) | Node 내장 모듈(`node:fs`, `node:path`, `node:url`)만 사용. 라인 번호는 리팩토링마다 이동하므로 **심볼명으로 재확인**(`rg -n '<심볼>' scripts/verify-invariants.mjs`): `CWD_SCAN_DIRS`(`packages/extension/components` 미포함), `PROCESS_CWD_ALLOWLIST`, `SYNC_FS_ALLOWLIST`(9개 파일), `INNER_HTML_ALLOWLIST`, `stripComments`(문자 단위 주석 상태기계), `findSyncFsViolations`, `findInnerHtmlViolations`, `findTokenCompareViolations`, `walk`, `main`, `process.exit(1)` | FR-3~FR-5 단일 확장 대상(§10 확정) |
| `scripts/verify-docs.mjs:1-362` | `docs/intent/{planned,active,hold}` 6개 규칙(`r1 updated-at-sync` ~ `r6 draft-count`) + `r4 no-line-ref`(`LINE_REF_RE` `:52`) 검사 | `pnpm lint` 연계 |
| `THIRD_PARTY_NOTICES.md` | `## 런타임 의존성`, `## 개발 의존성`(마지막 항목 `fast-check` `:35`), `## E2E Fixture 의존성 (examples/)`(마지막 항목 `@emotion/styled` `:55`) | FR-1 `fast-check` 고지 |
| `packages/shared/package.json:21-23` | `dependencies: { "zod": "^4.6.7" }`, `devDependencies` 없음 | AGENTS.md §4.1 제약 확인 |
| `packages/shared/src/schemas/pending-change.ts:1-92` | `PendingChangeBaseSchema` (`:22`), `rawCss`, `note`; `styleRequest: z.string().max(STYLE_REQUEST_MAX_LENGTH)` (`:36`); `sanitizeStyleRequest`는 `packages/shared/src/normalize/style-request.ts:9-10`에 구현(비가시·제어문자 제거), 길이 상한 상수는 `packages/shared/src/constants.ts:31` | FR-2c `sanitizeStyleRequest` 퍼징 |
| `packages/daemon/src/path/path-candidates.ts:1-243` | `IsWithinRootOptions` (`:24-26`), `isWithinRoot(realPath: string, realRoot: string, options?: IsWithinRootOptions): boolean` (`:84-98`), `existingRealpathWithin` (`:191-205`), `resolveCandidates` (`:213-243`), `*Sync` 호출 **0건**(비동기 전환 완료) | FR-2a `isWithinRoot` 퍼징·FR-3 |
| `packages/daemon/src/path/bundler-path-normalizer.ts:1-141` | `normalizeBundlerPath(raw: string): NormalizedBundlerPath \| null` (`:68-141`), `NORMALIZED_PATH_KINDS` | FR-2b `bundler-path-normalizer` 퍼징 |
| `packages/daemon/src/token.ts:52-61`, `packages/daemon/src/security.ts:68` | 영속 토큰 비교는 `tokensEqual`(`:52-61`, `timingSafeEqual` `:61`)·`security.ts:68`(`tokensEqual(options.token, credentials.token)`) 적용 완료 | FR-5 정상 통과 기준 |
| `packages/daemon/src/pair-code.ts:53-54`, `packages/daemon/src/routes/pair.ts:27-28` | 1회용 페어링 코드는 `tokensEqual(active.code, code)`(`pair-code.ts:53-54`)·`deps.codes.consume(code)`(`routes/pair.ts:27-28`) 사용 — `timingSafeEqual` 전환 완료 | FR-5 활성화 선행 조건 충족 |
| `packages/daemon/src/` 요청 경로 `*Sync` | **0건**(`INT-20261206-130548` 전환 완료). 동기 잔존은 allowlist 9개 파일 중 `path/wsl-path-bridge.ts:133`, `root/os-adapters/linux.ts:57,71,81,87,100`, `root/manual-bindings.ts:42,45,62,64` | FR-3 활성화 근거 |
| `packages/daemon/src/` 초기화·CLI·래퍼 `*Sync` allowlist 9개 파일 | `fs-deps.ts:44-56`, `runtime-file.ts:32,33,48,49,50,53,79,82,100`, `token.ts:21,24`, `pair-cli.ts:41`, `server.ts:108`, `file-permissions.ts:23`(`execFileSync` — `*Sync(` 정규식 미매치, 방어적 유지), `path/wsl-path-bridge.ts:133`, `root/os-adapters/linux.ts:57,71,81,87,100`, `root/manual-bindings.ts:42,45,62,64` | FR-3 오탐 방지 allowlist |
| `packages/extension/` 프로덕션 및 테스트 헬퍼 | 디렉터리 `components/`, `entrypoints/`, `lib/` (`src/` 없음). 프로덕션 `innerHTML`/`outerHTML` 0건. 테스트/헬퍼만 존재: `lib/testing/synthetic-fiber.ts:95`, `lib/testing/layer-chain-scenario.ts:24`, `lib/testing/render.tsx:42` 및 `*.test.ts` | FR-4 스캔 범위·allowlist |
| `packages/extension/lib/layer-3d/dom-sanitizer.ts` · `stage-srcdoc.ts` (`INT-20261206-005146` 확정 경로) | `dom-sanitizer.ts` (`parseAndSanitizeCloneBundle`, `sanitizeCloneNode`, `sanitizeCssDeclarations`) allowlist 정제·비신뢰 입력 파서 및 `stage-srcdoc.ts` 단일 `srcdoc` 직렬화 진입점 | FR-2d 퍼징·FR-4 예외 경로(D-04) |
| `e2e/playwright.config.ts:1-76`, `e2e/playwright.core.config.ts:1-18` | `testDir: './tests'` (`:15`), `workers: 1` (`:17`), `timeout: 120_000` (`:18`), `projects` 8개(`:27-75`), `CORE_PROJECTS` 5개, `e2e/tests/core/` 9개·`e2e/tests/ui/` 9개(2026-12-08 HEAD 기준). `ui-shadcn`(`:70-74`)만 `**/ui/**/*.spec.ts` 매칭 → `cdp-perf-guard.spec.ts`는 `test:e2e:core` 0건 수집 | FR-7 CDP 계측 확장 지점 |

- 데이터: 스키마·런타임 계약 변경 없음(`packages/shared` 계약 파일 무변경).

## 4. 기능 요구사항 (FR-n)
- **FR-1 (`fast-check` devDependency 도입 및 라이선스 고지, D-02)**: 루트 `package.json` `devDependencies`에 `fast-check`를 추가하고, `THIRD_PARTY_NOTICES.md` `## 개발 의존성` 표에 `fast-check` 버전·라이선스(MIT)·출처를 기록한다. `packages/shared/package.json`의 `dependencies`는 `zod` 단독으로 불변 유지한다.
- **FR-2 (Property-based 퍼징 테스트 스위트 4종)**: `fast-check`로 고정 시드 재현 가능(`seed` 환경변수 오버라이드 허용 + 실패 시 축소(shrinking) 반례·시드 출력) 퍼징 테스트 4종을 추가한다.
  - **FR-2a (`isWithinRoot` — `packages/daemon/src/path/path-candidates.ts:84-98`)**: 두 인자가 이미 realpath 결과라는 계약 전제에서 랜덤 유니코드·UNC(`\\wsl$\...`, `\\server\share\...`)·대소문자·슬래시/백슬래시 혼용·접두사 유사 경로(`/proj` vs `/proj-evil`) 입력 수천 건에 대해 ① 접두사 유사 형제 디렉터리(`/proj-evil`)를 루트 내부로 오판하지 않음(불변식), ② 크래시·예외 0건, ③ `INT-20261206-011544` 대소문자/UNC 경계 불변식 유지. realpath 를 거치지 않은 `..` 포함 입력은 계약 위반으로 결과가 정의되지 않으므로(§9 R-4 후속 하드닝) 탈출 여부를 단정하지 않는다.
  - **FR-2b (`normalizeBundlerPath` — `packages/daemon/src/path/bundler-path-normalizer.ts:68-141`)**: 랜덤 URL·퍼센트 인코딩(`%2e%2e`, 이중 인코딩, 잘못된 `%ZZ`)·`/@fs/`·`file://`·UNC·제어문자·Zero-Width 문자 입력 수천 건에 대해 ① 미처리 예외 0건(`NormalizedBundlerPath | null` 반환), ② 반환 경로에 미정규화 URL 스킴·백슬래시 혼입 0건, ③ NUL 은 원시 입력에 NUL(또는 `%00`)이 있을 때만 보존되고 소비처 `fs` 가 `ERR_INVALID_ARG_VALUE` 로 거부한다(§9 R-4 후속 거부 하드닝). 멱등성(`normalizeBundlerPath(result.path)` deep-equal)은 HTTP 분기 pathname 이 중복 구분자를 축약하지 않는 비대칭 때문에 성립하지 않아 불변식에서 제외한다.
  - **FR-2c (`sanitizeStyleRequest` — `packages/shared/src/normalize/style-request.ts:9-10`, `INT-20261206-005538` 완료)**: 랜덤 유니코드·Zero-Width(`\u200B-\u200F`, `\uFEFF`, Bidi 제어문자)·제어문자(`\x00-\x1F`, `\x7F` — `\t`·`\n` 제외)·마크다운/태그 주입·초장문 입력 수천 건에 대해 ① 금지 제어문자·Zero-Width 잔존 0건, ② 멱등성(`sanitize(sanitize(x)) === sanitize(x)`), ③ 출력이 입력의 부분수열이고 길이가 늘지 않음, ④ 미처리 예외 0건, ⑤ `\t`·`\n` 보존·`\r` 제거. 500자 길이 상한은 정제 함수가 아니라 스키마 `styleRequest: z.string().max(STYLE_REQUEST_MAX_LENGTH)`(`pending-change.ts:36`, `constants.ts:31`)에서 강제한다.
  - **FR-2d (`INT-20261206-005146` 복제 DOM allowlist 정제 함수 — 확정 경로: `packages/extension/lib/layer-3d/dom-sanitizer.ts`의 `parseAndSanitizeCloneBundle`, `sanitizeCloneNode`, `sanitizeCssDeclarations`, D-04)**: 랜덤 HTML/SVG 조각·`<script>`·`<iframe>`·`on*` 이벤트 핸들러·`javascript:`/`data:` URL·유니코드·Zero-Width·제어문자 입력 수천 건에 대해 ① allowlist 외 태그·위험 속성·스크립트 잔존 0건, ② 미처리 예외 0건, ③ 출력 크기 상한 준수 및 멱등성 유지.
- **FR-3 (정적 가드 ① — 데몬 요청 경로 `*Sync` fs 호출 금지)**: `pnpm lint` 실행 시 `packages/daemon/src/**`(테스트 `*.test.ts` 및 초기화·CLI·공통 래퍼 allowlist 9개 파일 제외)에서 동기 fs 호출(`readFileSync`, `writeFileSync`, `statSync`, `lstatSync`, `realpathSync`, `existsSync`, `readdirSync`, `mkdirSync`, `rmSync`, `unlinkSync`, `chmodSync`, `accessSync`, `openSync`, `renameSync`, `copyFileSync` 등 `*Sync(` 패턴 + 계산 멤버 `fs['readFileSync']` 형태)을 탐지하면 파일·라인·규칙명과 함께 Exit ≠ 0으로 실패시킨다. `INT-20261206-130548` 의 요청 경로 `*Sync` 가 **0건으로 전환 완료**되어 allowlist 9개(초기화·CLI·래퍼 7 + 요청 경로 잔여 부채 2)를 기본 활성 상태로 유지한다(§7 잔여 부채 표).
- **FR-4 (정적 가드 ② — 프로덕션 소스 `innerHTML`/`outerHTML` 금지 · D-04 예외 경로)**: `pnpm lint` 실행 시 `packages/extension/{components,entrypoints,lib}/**`(및 `packages/{shared,daemon,mcp-server}/src/**`)의 프로덕션 소스에서 `.innerHTML`, `.outerHTML`, `dangerouslySetInnerHTML`, `insertAdjacentHTML` 사용을 탐지하면 Exit ≠ 0으로 실패시킨다. 테스트 파일(`*.test.ts(x)`), `packages/extension/lib/testing/**`(`synthetic-fiber.ts:95`, `layer-chain-scenario.ts:24`, `render.tsx:42`), 그리고 `INT-20261206-005146` `srcdoc`(HTML 문자열) 복제 DOM용 **단일 직렬화 진입점**(`packages/extension/lib/layer-3d/stage-srcdoc.ts`)만 명시적 allowlist 예외 경로로 허용해 오탐 0건을 보장한다(D-04).
- **FR-5 (정적 가드 ③ — 토큰/코드 비교 `crypto.timingSafeEqual` 강제)**: `pnpm lint` 실행 시 `packages/daemon/src/**` 및 `packages/mcp-server/src/**`(테스트 제외)에서 토큰·페어링 코드 비교 파일/심볼(`token.ts`, `security.ts`, `pair-code.ts`, `routes/pair.ts` 및 토큰/코드 변수명 직접 비교 `===`/`!==`)이 `timingSafeEqual`(또는 `tokensEqual` 래퍼) 없이 직접 비교를 수행할 경우 Exit ≠ 0으로 실패시킨다. `INT-20261206-130548` 의 `pair-code.ts:53-54`(`tokensEqual`)·`routes/pair.ts:27-28`(`codes.consume()`) 전환이 완료되어 기본 활성 상태이며, 식별자 판정은 `(?:token|secret|pairCode|pairingCode)(?![a-z])` 로 부분 문자열 오탐(`tokenizer`·`secretary`)을 제외하고 CamelCase 접미(`claimToken`·`accessToken`)는 계속 차단한다.
- **FR-6 (성능 회귀 계측 ① — 데몬 이벤트 루프 지연 p99 가드)**: `packages/daemon` 부하 테스트(신규 `*.perf.test.ts` 또는 `INT-20261206-130548` 부하 테스트 확장)에 Node 내장 `perf_hooks.monitorEventLoopDelay({ resolution: 10 })`를 부착해 동시 요청 부하 구간 동안 `histogram.percentile(99)`(ms 변환)를 계측하고, §6.3 확정 임계값 이하임을 단언한다. 종료 시 `histogram.disable()`을 `finally`에서 보장한다.
- **FR-7 (성능 회귀 계측 ② — Playwright CDP `Performance.getMetrics` 2단계 가드, D-04)**: `e2e/`(`INT-20261204-014558` E2E 하네스 확장)에서 Chromium `page.context().newCDPSession(page)`로 `Performance.enable` 후 반복 피킹/사이드패널 상호작용 전후 `Performance.getMetrics`를 호출해 `JSHeapUsedSize` 증가폭과 `LayoutDuration` 누적을 계측한다. **2단계 운영(D-04)**으로 ① 1단계(초기 경고 모드, 기본값): 임계값 초과 시 경고 로그·실측 수치를 출력하고 테스트는 통과시켜 통계를 축적한다. ② 2단계(차단 모드): 통계 축적 후 임계값 교정·차단 전환(예: `CSSPICKER_CDP_PERF_ENFORCE=1` 또는 기본값 전환) 시 §6.3 임계값 초과를 실패로 단언한다. 비-Chromium 브라우저 프로젝트에서는 자동 스킵한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (의존성·고지 제약)**: `fast-check`는 루트 `devDependencies`로만 도입하고 `THIRD_PARTY_NOTICES.md`에 고지한다(AGENTS.md §3). `packages/shared` 런타임 의존성은 `zod` 외 0건 유지(AGENTS.md §4.1). 정적 가드는 Node 내장 모듈(`node:fs`, `node:path`, `node:url`)과 기존 `oxlint`(`^1.96.0`)만 사용한다(신규 린터·AST 패키지 도입 금지).
- **NFR-2 (실행 시간 예산 및 재현성)**:
  - `fast-check` 퍼징 기본 반복 횟수: 대상당 `numRuns: 1000`(로컬·CI 기본, 4개 대상 전체 활성화 시 합산 4,000건 이상, 총 실행 시간 ≤ 12초 목표; `CSSPICKER_FUZZ_RUNS` 환경변수로 심화 실행 상향 가능).
  - 재현성: 기본 고정 시드(`seed` 상수 또는 `CSSPICKER_FUZZ_SEED` 오버라이드)를 지원해 실패 시 동일 시드와 `fast-check` path로 100% 재현 가능해야 한다.
  - 데몬 부하 + `monitorEventLoopDelay` 테스트: 단일 실행 ≤ 15초 목표.
  - 정적 가드(`scripts/verify-invariants.mjs`): 전체 스캔 ≤ 1초 목표.
- **NFR-3 (보안 불변 규칙)**: AGENTS.md §4.6 준수 — 페어링 토큰 로그·stdout·커밋 비노출, `~/.csspicker/runtime.json` `0600`, `127.0.0.1` 바인딩 유지. 퍼징/성능 테스트 픽스처는 임시 디렉터리·메모리 fs·랜덤 루프백 포트만 사용한다.
- **NFR-4 (오탐 0건·단계적 활성화)**: 정적 가드는 데몬 초기화·CLI·공통 래퍼 allowlist 9개 파일(초기화·CLI·래퍼 7 + 요청 경로 잔여 부채 2 — `root/os-adapters/linux.ts`·`root/manual-bindings.ts`, §7 잔여 부채 표), Extension 테스트 헬퍼(`packages/extension/lib/testing/**`)·`*.test.ts(x)`, `INT-20261206-005146` 단일 정제·직렬화 함수 예외 경로(D-04)를 정확히 구분해 오탐 0건을 유지한다. 선행 intent 구현이 회귀해 심볼이 사라지면 대응 가드의 활성화 게이트(선행 조건 확인)가 즉시 실패로 드러나므로 기존 정상 빌드가 조용히 약화되지 않는다.
- **NFR-5 (인코딩·문법 규약)**: 모든 텍스트 파일 UTF-8 No BOM·순수 LF·파일 끝 개행·2-space 들여쓰기(AGENTS.md §2). TS 규약 §4.3(`as const`·`import type`·Node 패키지 `.js` 확장자) 준수.
- **환경·재현**: macOS(zsh), Node `>=22.12`, `pnpm@10.26.1`, 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`. 검증 명령: `pnpm lint`, `pnpm test`, `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/shared test`, `pnpm --filter @csspicker/extension test`, `pnpm test:e2e:core`, `pnpm test:e2e`.

## 6. 인터페이스 · 데이터 스키마
### 6.1 Property-based 퍼징 설정 계약 — [확정: D-02 · D-04]
```ts
// 공통 퍼징 실행 옵션 (테스트 헬퍼 또는 각 *.fuzz.test.ts)
export interface FuzzConfig {
  numRuns: number; // 기본 1000 (process.env.CSSPICKER_FUZZ_RUNS 파싱, 최소 100)
  seed: number;    // 기본 고정 시드 (예: 20261206; process.env.CSSPICKER_FUZZ_SEED 오버라이드)
}
```

- **대상 시그니처**:
  - `isWithinRoot(realPath: string, realRoot: string, options?: IsWithinRootOptions): boolean` (`packages/daemon/src/path/path-candidates.ts:84-98`, `IsWithinRootOptions` `:24-26`)
  - `normalizeBundlerPath(raw: string): NormalizedBundlerPath | null` (`packages/daemon/src/path/bundler-path-normalizer.ts:68-141`)
  - `sanitizeStyleRequest(input: string): string` (`INT-20261206-005538` 산출 시그니처에 맞춰 연동)
  - `INT-20261206-005146` 복제 DOM allowlist 정제 함수: `packages/extension/lib/layer-3d/dom-sanitizer.ts` (`parseAndSanitizeCloneBundle`, `sanitizeCloneNode`, `sanitizeCssDeclarations`, D-04)
- **생성기(Arbitrary) 구성**: `fc.string()`, `fc.unicodeString()`(또는 `fc.string({ unit: 'grapheme' })`), `..`·`/`·`\`·`\\wsl$\`·`/@fs/`·`file://`·`%2e%2e`·Zero-Width(`\u200B-\u200F`, `\uFEFF`)·제어문자(`\x00-\x1F`, `\x7F`)·HTML/SVG 태그(`<script>`, `<iframe>`, `on*`, `javascript:`) 혼합 생성기.
- **폐기 대안**: 자체 랜덤 생성기 작성(축소(shrinking) 부재 — D-02 폐기 대안).

### 6.2 정적 보안·성능 가드 아키텍처 — [확정: §10 질문 #1 답변 (2026-12-06) · D-04]
- **확정 방식 (`scripts/verify-invariants.mjs` 단일 확장)**: 기존 `scripts/verify-invariants.mjs` 의 `walk`·`readLines`·allowlist 패턴을 확장해 3개 규칙을 추가한다(`.oxlintrc.json` 무변경).
  - `no-daemon-request-sync-fs`: 스캔 대상 `packages/daemon/src`(테스트 제외), allowlist = `{fs-deps.ts, runtime-file.ts, token.ts, pair-cli.ts, server.ts, file-permissions.ts, path/wsl-path-bridge.ts}` + 요청 경로 잔여 부채 `{root/os-adapters/linux.ts, root/manual-bindings.ts}` = **9개**. 정규식 `\b(?:readFile|writeFile|appendFile|stat|lstat|realpath|exists|readdir|mkdir|rm|rmdir|unlink|chmod|chown|access|open|rename|copyFile|mkdtemp)Sync\s*\(` + 계산 멤버 접근 `\[\s*['"][A-Za-z]+Sync['"]\s*\]` 탐지(주석 구간 제외 — 문자 단위 상태기계 `stripComments`).
    - **allowlist 사유 문자열 규약**: allowlist 는 `Map<경로, 사유>` 로 유지하고 각 항목 값에 ① 호출 시점(부팅·CLI·1회 초기화) ② 요청 경로 미호출 근거 ③ 선행 intent ID(`INT-20261206-130548`)를 한 줄로 명시한다. 사유 없는 항목 추가는 금지한다(§7 잔여 부채 표 참조).
  - `no-inner-html`: 스캔 대상 `packages/extension/{components,entrypoints,lib}` + `packages/{shared,daemon,mcp-server}/src`(테스트 `*.test.ts(x)` 및 `packages/extension/lib/testing/**` 제외). 정규식 `\.(?:innerHTML|outerHTML)\b|\bdangerouslySetInnerHTML\b|\binsertAdjacentHTML\s*\(` 탐지. **예외 경로(D-04)**: `INT-20261206-005146` `srcdoc`(HTML 문자열) 복제 DOM용 단일 직렬화 진입점(`packages/extension/lib/layer-3d/stage-srcdoc.ts` 1건 고정)만 허용하며, allowlist 항목에는 사유 주석과 `INT-20261206-005146` 근거를 명시한다.
  - `require-timing-safe-token-compare`: 스캔 대상 `packages/daemon/src` + `packages/mcp-server/src`(테스트 제외). ① 토큰/코드 비교 핵심 파일(`token.ts`, `security.ts`, `pair-code.ts`, `routes/pair.ts`) 및 ② 식별자에 `token`/`pairCode`/`pairingCode`/`secret`가 포함된 직접 동등 비교(`===`/`!==` 대상이 문자열 리터럴·`undefined`·`null`·`''`·`.length`가 아닌 경우)를 탐지하되 `timingSafeEqual`/`tokensEqual` 사용 시 통과.
  - 근거: `.oxlintrc.json:1-98`에 `packages/extension/components/**` override가 없고 `oxlint@1.96.0`은 ESLint `no-restricted-syntax` 커스텀 셀렉터 지원이 제한적이므로, 이미 `pnpm lint`에 연결된 `scripts/verify-invariants.mjs` 단일 지점에서 일관되게 관리하는 편이 오탐·유지보수 비용이 낮다.
- **폐기 대안**: 별도 ESLint 도입(D-03 폐기 대안), `.oxlintrc.json` 하이브리드 분리(§10 질문 #1 미채택), `innerHTML` 예외 없는 전면 금지(D-04 폐기 대안).

### 6.3 성능 회귀 계측 계약 및 임계값 — [확정: §10 질문 #2 답변 (2026-12-06) · D-04]
- **데몬 이벤트 루프 지연 계측 (FR-6)**:
  ```ts
  import { monitorEventLoopDelay } from 'node:perf_hooks';
  // resolution: 10 (ms), 부하 구간 실행 후 histogram.percentile(99) / 1e6 (ns → ms)
  ```
  - **확정 초안 상한**: 동시 요청 부하 시 `p99DelayMs <= 50 * budgetScale` (`budgetScale = Number(process.env.CSSPICKER_PERF_BUDGET_SCALE ?? '1')`, 기본 `1`). 선행 `INT-20261206-130548` 완료 직후 로컬/CI 실측으로 최종 교정.
- **Playwright CDP 메트릭 계측 (FR-7 · D-04 2단계 운영)**:
  ```ts
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const { metrics } = await cdp.send('Performance.getMetrics');
  // 대상 키: 'JSHeapUsedSize' (bytes), 'LayoutDuration' (seconds)
  // 2단계 운영(D-04): 기본 경고 모드(warn) → 통계 축적·교정 후 차단 모드(enforce, 예: CSSPICKER_CDP_PERF_ENFORCE=1 또는 기본 전환)
  ```
  - **확정 초안 상한**: 반복 피킹/패널 토글(예: 20회) 전후 `JSHeapUsedSize` 순증가폭 `<= 15 * 1024 * 1024 * budgetScale` (15MB), `LayoutDuration` 누적 증가분 `<= 0.5 * budgetScale` (500ms).
  - **2단계 전환 규칙(D-04)**: 초기 도입 시에는 경고 모드(임계 초과 시 경고 로그·실측 메트릭 기록, 테스트 비차단)로 운영해 선행 `INT-20261204-014558` E2E 하네스의 로컬/CI 통계를 축적한 뒤, 실측 기반 임계 교정 완료 시점에 차단 모드로 전환한다. (폐기 대안: CDP 가드 즉시 차단 모드.)

## 7. 예외 · 엣지 케이스
- **E-1 (선행 의존 상태와 가드 활성 조건)**: 선행 intent 중 `INT-20261206-011544`·`INT-20261206-005538`·`INT-20261206-130548`·`INT-20261206-005146` 는 `done`, `INT-20261204-014558` 은 `active`(E2E 하네스 가동) 상태다. 따라서 `sanitizeStyleRequest`·비동기 요청 경로(`*Sync` 0건)·`pair-code.ts` `tokensEqual`·복제 DOM allowlist 정제 모듈·E2E 하네스가 모두 실존함을 확인하고 각 가드를 기본 활성으로 둔다. 선행 구현이 회귀해 심볼이 사라지면 대응 가드·퍼징이 즉시 실패한다(§9 R-1).
- **E-2 (정적 가드 주석·문자열 내 오탐)**: 주석(`//`, `/* */`)이나 테스트 설명 문자열에 `readFileSync`·`innerHTML`이 언급된 경우 오탐하지 않도록 라인 주석·블록 주석 필터링 및 `*.test.ts(x)`·allowlist 제외를 적용하고, 가드 단위 테스트에서 음성(허용)·양성(차단) 케이스를 모두 검증한다.
- **E-3 (토큰 `null`/`undefined`/빈 문자열 가드 비교 오탐)**: `if (!token)` 또는 `if (token === undefined)` 같은 존재 여부 검사는 비밀값 비교가 아니므로 `require-timing-safe-token-compare`에서 오탐하지 않아야 한다.
- **E-4 (Windows/macOS/Linux 크로스 플랫폼 경로 차이)**: `isWithinRoot` 퍼징 시 OS별 `path.sep`·대소문자·UNC(`\\wsl$\...`) 차이가 환경에 따라 다르게 동작할 수 있으므로, `canonicalizeWslUnc`·플랫폼 독립 불변식과 플랫폼 조건부 단언을 분리한다.
- **E-5 (CI 러너 CPU 지터로 인한 성능 계측 플래키니스)**: 공유 CI 러너에서 순간 스케줄링 지연으로 `monitorEventLoopDelay` p99나 `LayoutDuration`이 일시 상승할 수 있다. 워밍업 구간 분리 + `CSSPICKER_PERF_BUDGET_SCALE` 환경변수 보정 + CDP 2단계(초기 경고 모드 → 통계 축적 후 차단, D-04) + 측정값 진단 로그 출력으로 원인을 즉시 판별할 수 있게 한다.
- **E-6 (비-Chromium Playwright 프로젝트에서 CDP 미지원)**: `newCDPSession`은 Chromium 전용이므로 비-Chromium 프로젝트 실행 시 테스트를 실패시키지 않고 `test.skip`으로 건너뛴다.
- **E-7 (`no-inner-html` 예외 경로 오남용 방지, D-04)**: `INT-20261206-005146` 예외 경로는 단일 정제·직렬화 함수 모듈 1개 파일로 한정하며, 동일 패키지 내 다른 UI/overlay/layer-3d 파일에서 `.innerHTML`/`.outerHTML`/`dangerouslySetInnerHTML`/`insertAdjacentHTML` 사용 시 즉시 Exit ≠ 0으로 차단한다.
- **금지**: `packages/shared` 런타임 의존성 추가, 별도 ESLint 도입, allowlist 무단 확장으로 실제 요청 경로 `*Sync`·`innerHTML`·비상수 시간 토큰 비교를 우회하는 행위. 여기서 "무단 확장"은 **사유 문자열·선행 intent 근거 없이 allowlist 에 파일을 추가하는 행위**를 뜻하며, 이미 남아 있는 요청 경로 잔여 부채는 아래 표의 2건으로 고정한다(신규 추가 금지).

- **잔여 부채 (요청 경로 잔여 `*Sync` 2건 — allowlist 유지 근거)**:

| 파일:라인 | 호출 경로 | 잔여 사유 | 후속 |
| :-------------------------------------------------------------- | :-------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- | :----------------------------------------------------- |
| `packages/daemon/src/root/os-adapters/linux.ts:57,71,81,87,100` | OS 루트 해석 어댑터 — `/proc` 스캔(net tcp inode·fd 링크·`/{pid}/cwd`) | `/proc` 가상 파일시스템 조회는 데몬 부팅·루트 결정 시점에만 수행되고 HTTP 요청 핸들러에서 호출되지 않는다 | `FsDeps` 비동기 어댑터로 이관(후속 intent) |
| `packages/daemon/src/root/manual-bindings.ts:42,45,62,64` | 수동 루트 바인딩 파일 조회(`existsSync`·`statSync`·`realpathSync`·`readFileSync`) | 부팅·CLI 1회 조회 경로이며 요청 핸들러에서 호출되지 않는다 | 수동 바인딩 로딩을 비동기 1회 캐시로 전환(후속 intent) |

## 8. 수용 기준 (AC-n)
- **AC-1 (`fast-check` 도입·고지)**: 루트 `package.json` `devDependencies`에 `fast-check`가 추가되고, `THIRD_PARTY_NOTICES.md` `## 개발 의존성`에 라이선스 고지가 반영되며, `packages/shared/package.json` `dependencies`는 `zod` 단독으로 불변이다.
- **AC-2 (퍼징 테스트 통과 및 재현성)**: `isWithinRoot`, `normalizeBundlerPath`, `sanitizeStyleRequest`(활성화 시), `INT-20261206-005146` 복제 DOM allowlist 정제 함수(활성화 시, D-04) 퍼징 테스트가 고정 시드로 대상당 1,000건 이상(4개 대상 전체 활성화 시 합계 4,000건 이상) 입력을 예외·불변식 위반 없이 통과하고, `CSSPICKER_FUZZ_SEED`로 동일 입력을 재현할 수 있다.
- **AC-3 (정적 가드 ① `*Sync` fs 차단)**: 데몬 요청 경로 파일에 임시 `readFileSync(...)`를 주입했을 때 `pnpm lint`(및 `pnpm lint:invariants`)가 Exit ≠ 0으로 차단하고, allowlist 9개 파일·테스트 파일에는 오탐 0건이다(가드 단위 테스트로 양성/음성 자동 입증). `lint:invariants` 는 `node --test scripts/verify-invariants.test.mjs` 를 먼저 실행하므로 `pnpm lint` 가 가드 자체 회귀 테스트까지 자동 수행한다.
- **AC-4 (정적 가드 ② `innerHTML` 차단 · D-04 예외)**: 프로덕션 소스(`packages/extension/components/` 등)에 임시 `.innerHTML =`을 주입했을 때 `pnpm lint`가 Exit ≠ 0으로 차단하고, `packages/extension/lib/testing/**`, `*.test.ts(x)`, 그리고 `INT-20261206-005146` 단일 정제·직렬화 함수 예외 모듈(활성화 시)에는 오탐 0건이다.
- **AC-5 (정적 가드 ③ `timingSafeEqual` 강제)**: `packages/daemon/src/pair-code.ts` 또는 토큰 검증 파일에 일반 `===`/`!==` 비교를 주입했을 때 `pnpm lint`가 Exit ≠ 0으로 차단하고, `tokensEqual`/`timingSafeEqual` 사용 및 `undefined`/`null` 존재 체크에는 오탐 0건이다.
- **AC-6 (데몬 이벤트 루프 p99 가드)**: 데몬 부하 테스트에서 `perf_hooks.monitorEventLoopDelay()` p99가 확정 임계값 이하임을 자동 단언하고 `pnpm --filter @csspicker/daemon test`가 Exit 0으로 통과한다.
- **AC-7 (Playwright CDP 2단계 성능 가드, D-04)**: Chromium E2E에서 CDP `Performance.getMetrics`로 `JSHeapUsedSize` 증가폭과 `LayoutDuration` 누적을 계측하고, 1단계 경고 모드에서는 실측 수치·경고를 출력하며 테스트가 Exit 0으로 통과하고, 2단계 차단 모드(`CSSPICKER_CDP_PERF_ENFORCE=1` 재실행)에서는 임계값 초과를 실패로 단언한다. 실제 실행 명령은 `pnpm exec playwright test --config=e2e/playwright.config.ts --project=ui-shadcn e2e/tests/ui/cdp-perf-guard.spec.ts` 이며, `test:e2e:core`(`e2e/playwright.core.config.ts`)는 이 스펙을 0건 수집하므로 AC 증거로 사용할 수 없다. CDP 메트릭 키가 사라지면 `readCdpPerf` 가 throw 해 경고·차단 모드 모두에서 0/0 통과로 가드가 무력화되지 않는다.
- **AC-8 (전수 검증)**: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `node scripts/verify-docs.mjs`가 모두 Exit 0으로 통과한다.

## 9. 가정과 리스크
- **결정 이력**
  - D-01: 자동화 가드레일 3축(Property-based 퍼징·정적 가드·성능 회귀 계측)을 단일 P2 intent로 묶어 관리 — 근거: 선행 보안/성능 intent(`011544`·`130548`·`005538`·`014558`) 구현의 회귀 방지라는 단일 목표와 검증 파이프라인 영향 경계 공유 / 폐기 대안: 각 선행 intent에 분산 포함(스코프 비대화) 또는 3개 별도 intent 분리.
  - D-02: `fast-check`는 devDependency로만 도입하고 `THIRD_PARTY_NOTICES.md`에 고지 — 근거: AGENTS.md §3 오픈소스 고지 및 §4-1 `shared` 런타임 무의존 유지 / 폐기 대안: 자체 랜덤 생성기 작성(축소(shrinking) 부재).
  - D-03: 정적 가드는 `oxlint` `no-restricted-syntax` 또는 `scripts/verify-invariants.mjs` 확장 중 오탐·유지보수 비용이 낮은 방식을 spec에서 확정(§10 답변으로 `scripts/verify-invariants.mjs` 단일 확장 확정) — 근거: 기존 `pnpm lint` 파이프라인(`oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs`) 재사용 / 폐기 대안: 별도 ESLint 도입.
  - D-04: `INT-20261206-005146` 정합 — `innerHTML` 금지 가드에 단일 정제·직렬화 함수(예: `lib/layer-3d` 정제 모듈) 예외 경로를 spec에서 정의하고 퍼징 대상에 `005146` 복제 DOM allowlist 정제 함수 추가, CDP 메트릭 가드는 경고 모드 → 통계 축적 후 차단 2단계 도입 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), `005146` `srcdoc` HTML 문자열 복제 DOM과 정적 가드 충돌·초기 임계값 미확정 상태의 오탐 차단 방지 / 폐기 대안: 예외 없는 전면 금지, CDP 가드 즉시 차단 모드.
- **가정**
  - A-1: 선행 intent 중 `INT-20261206-011544`·`INT-20261206-005538`·`INT-20261206-130548`·`INT-20261206-005146` 4건은 `done`, `INT-20261204-014558` 1건은 `active` 상태이며, 각 대응 가드·퍼징은 해당 선행 구현이 실존하는 상태에서 기본 활성으로 동작한다.
  - A-2: Node `>=22.12` 런타임은 `node:perf_hooks`의 `monitorEventLoopDelay`를 기본 지원하고, `@playwright/test@1.65.2` Chromium 프로젝트는 CDP `Performance.getMetrics`를 지원한다.
- **리스크**
  - R-1 (선행 구현 회귀 의존): 선행 심볼(`sanitizeStyleRequest`·비동기 요청 경로·`tokensEqual`·복제 DOM 정제 함수·E2E 하네스)이 회귀해 사라지거나 이름이 바뀌면 정적 가드·퍼징이 즉시 실패한다(회귀·재개방 시 가드 실패로 드러남) → 실패 메시지의 규칙명·심볼명으로 원인을 즉시 식별하고, 선행 intent 를 재개방해 복구한 뒤 가드를 다시 활성화한다.
  - R-2 (정규식 기반 정적 가드 한계): `scripts/verify-invariants.mjs` 라인 기반 정규식 검사는 멀티라인 표현식·변수 별칭을 놓치거나 주석/문자열에서 오탐할 수 있다 → 양성/음성 단위 테스트 스위트로 경계 케이스를 고정하고, 필요 시 Node 내장 토큰 스캐너 수준으로 보강한다.
  - R-3 (성능 임계값 환경 편차): 로컬 macOS와 CI 러너의 CPU/메모리 성능 차이로 고정 임계값이 플래키할 수 있다 → 워밍업 분리·`CSSPICKER_PERF_BUDGET_SCALE` 보정·CDP 2단계(초기 경고 모드 → 통계 축적 후 차단, D-04)·실측 기반 교정으로 완화한다.
  - R-4 (계약 밖 입력 잔여 리스크): `isWithinRoot` 는 realpath 계약에만 의존해 `..` 를 해석하지 않고, `normalizeBundlerPath` 는 NUL 을 보존한다(소비처 `fs` 가 `ERR_INVALID_ARG_VALUE` 로 거부). 후속 후보: ① `..` 포함 입력 거부 또는 `RealPath` 브랜딩, ② `normalizeBundlerPath` NUL 거부.
- **환경·재현**: macOS(zsh), Node `>=22.12`, `pnpm@10.26.1`, 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`.
- **모의 독해 1줄**: 새 세션이 spec/plan만으로 선행 intent 5건 구현 여부 확인 → `fast-check` 도입·퍼징 4종 → `scripts/verify-invariants.mjs` 정적 가드 3종(`005146` 예외 경로 포함) + 단위 테스트 → 데몬 이벤트 루프 p99 및 Playwright CDP 2단계 성능 계측 순서와 검증 명령을 추가 조사 없이 실행 가능(§10 미해결 0건, 2건 확정 완료) — 판정: 통과.

### 인계 충실성 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :-------------------------- | :--------------------------------------------- | :-------------------------------- | :----------- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 Step 0 | 통과 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과`(AC·`005146` 퍼징 포함) | §4 FR-1~FR-7·§8 AC-1~AC-8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 …` + `- 참조:` | §3(`zAgent-researcher` ±0행 확인) | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(D-04 예외·2단계 포함) | §5 NFR-1~NFR-5·§7 E-7·금지 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-04:` | §9 결정 이력·§6.1~§6.3 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope·§9 R-1 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-02:`~`- D-04:` 폐기 대안 | §6.1~§6.3 폐기 대안·§7 금지 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 환경·재현·§9 | §2 Step 0·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(§10 2건 확정)·`## 제약` | §6.2·§6.3 [확정]·§9 A-1~A-2·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`·`- 관련 intent:`(`005146` 포함) | §1·§9 모의 독해 | §1·§3·§6 | 통과 |

## 10. 미해결 질문 (Open questions)
- [x] 정적 보안·성능 가드(데몬 요청 경로 `*Sync` fs 금지·`innerHTML` 금지·토큰/코드 `timingSafeEqual` 강제)의 구현 위치 — 권장안 A(`scripts/verify-invariants.mjs` 확장: Node 내장 모듈만 사용·기존 allowlist/스캔 패턴 재사용·`oxlint@1.96.0` 커스텀 셀렉터 제약 회피) vs 대안 B(`.oxlintrc.json` `no-restricted-syntax` + `scripts/verify-invariants.mjs` 하이브리드). → 답변: scripts/verify-invariants.mjs 단일 확장 (2026-12-06)
- [x] 데몬 이벤트 루프 지연 p99 임계값(ms)과 Playwright CDP `Performance.getMetrics` JSHeap/LayoutDuration 회귀 임계값 — 권장안 A(초안 상한: 데몬 p99 ≤ 50ms·JSHeap 증가폭 ≤ 15MB·LayoutDuration 누적 ≤ 500ms + `CSSPICKER_PERF_BUDGET_SCALE` 보정 후 선행 intent 완료 직후 실측 교정) vs 대안 B(선행 intent 완료 시점에 warn-only 실측 수집 후 별도 고정). → 답변: 초안 상한 고정(데몬 p99 ≤ 50ms·JSHeap 증가폭 ≤ 15MB·LayoutDuration 누적 ≤ 500ms + CSSPICKER_PERF_BUDGET_SCALE 보정) 후 선행 intent 완료 직후 실측 교정 (2026-12-06)
