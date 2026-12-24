# CSSPicker E2E Harness

`pnpm test:e2e:core` = 2개 선행 Fixture(shadcn, Next 16 Turbopack/Webpack) + isolation + MUI(vite-react18-mui-v5) + `fixture-smoke` + `path-normalization`(4 tests)의 빠른 회귀.
`pnpm test:e2e` = 4개 Fixture + MUI Portal(코어 포함) + pnpm symlink + `ui-shadcn` UI 시나리오 전체.

## X-14 — Next Webpack 소스 역매핑 (① F-1, 해소)

- 해소: ① F-1(Next Webpack `webpack-internal` eval 소스맵 로컬 역매핑)이 `edb2307`(INT-20261206-190005)로 구현되어
  `driver.resolution.spec.ts`의 `next-webpack` `test.fail` 표식과 `x14` annotation을 INT-20261208-014828에서 제거했다.
  Webpack 해석 단언은 일반 단언으로 실행되며, 통과하지 못하면 스위트가 실패한다.

Next dev는 `webpack` 설정의 `config.devtool` 변경을 강제 원복하므로(`next/dist/build/webpack-config.js`
`improper-devtool` 가드) fixture devtool 우회는 사용하지 않는다.
② hover `@layer` clone은 수정되어 전체 스위트가 통과한다.

## ② Tailwind v4 `@layer` hover clone (수정 완료)

- shadcn Fixture의 `:hover` 유틸리티는 Tailwind v4 `@layer utilities` 안에 있다.
  `packages/embed/lib/hover-pin/stylesheet-clone.ts`가 `@layer` 블록도 그룹 규칙으로 재귀 복제하고
  레이어 헤더(`@layer utilities { … }`)를 보존하도록 수정했다(단, `@layer a, b;` 선언은 무시).
- `e2e/tests/ui/hover-portal.spec.ts`는 강제 selector, 프리뷰 CSS의 `@layer utilities` 헤더,
  토글 전후 대상 `background-color` 계산값 변화를 hard assertion으로 검증한다.
- 레이어 헤더/`@layer a, b;` statement 무시 동작은 `stylesheet-clone.test.ts` 단위 테스트가 담당한다.

## UI 하네스 — shadow DOM embedded 패널

실행 중인 fixture 문서 응답의 `<head>` 끝에 데몬 `http://127.0.0.1:<daemonPort>/inspector.js` script 태그를
주입한다(`e2e/fixtures/stack.ts`, `e2e/support/inspector.ts`). script 는 같은 페이지의 open shadow root
(`#__csspicker_inspector_host__`)에 패널을 마운트하고, 루프백 bootstrap(`POST /auth/bootstrap`)으로
데몬과 자동 연결한다. UI 테스트의 `sidePanel` 은 별도 탭이 아니라 fixture 페이지 자체이며, 패널 내부
버튼·입력 조작은 shadow root 범위에서 DOM 레벨로 수행한다(`e2e/support/ui.ts`). 제품 코드 변경·테스트 훅
추가는 없다.

## 초기 설정 (fresh clone)

```bash
pnpm install          # 루트 워크스페이스
pnpm e2e:setup        # examples/ 5종 독립 설치 (--ignore-workspace 4종 + monorepo)
pnpm e2e:install      # Playwright Chromium
pnpm build            # shared/embed/daemon/mcp-server/vite-plugin/cli 산출물
# 이후: pnpm test:e2e:core / pnpm test:e2e
```

Fixture 설치(`pnpm e2e:setup`)는 전역 pnpm 버전과 무관하게 각 fixture `package.json`의 `packageManager`(`pnpm@10.26.1`)로 전환되어 실행되며, 빌드 승인은 `pnpm.allowBuilds`(esbuild)로 고정된다.
전환 실패(`ERR_PNPM_BAD_PM_VERSION`·다운로드 오류) 시 fixture 디렉터리에서 `pnpm -v`가 `10.26.1`인지, `manage-package-manager-versions` 설정이 꺼져 있지 않은지 확인한다.

`e2e/global-setup.ts`는 위 산출물·Fixture `node_modules`/lockfile 이 없으면 같은 명령을 안내하며 조기 실패한다.
존재 검사 통과 후 산출물 mtime이 빌드 입력보다 오래되면(stale) 그룹별 빌드 명령을 안내하며 실패한다(자동 빌드 없음).
Fixture dev 서버와 Chromium persistent context 는 임시 HOME(`HOME`/`USERPROFILE`/`XDG_*`)을 상속한다.

## 빌드 최신성 preflight

`e2e/global-setup.ts`(`e2e/support/build-freshness.ts`)가 존재 검사 다음에 5개 그룹의 산출물 최신성을 검사한다.
`playwright.core.config.ts`도 같은 globalSetup을 쓰므로 `pnpm test:e2e:core`에도 적용된다.

| 그룹 | 산출물 | 입력(재귀) | 제외 |
| :--- | :--- | :--- | :--- |
| shared | `packages/shared/dist/index.js` | `src/**` + `tsconfig.json`·`tsconfig.build.json`·`package.json` | `*.test.ts`·`src/testing/**` |
| daemon | `packages/daemon/dist/bin.js` | 동일 | 동일 |
| mcp-server | `packages/mcp-server/dist/index.js` | 동일 | 동일 |
| embed | `packages/embed/dist/inspector.iife.js` | `embed/**`·`components/**`·`lib/**` + `scripts/build-embed.mjs`·`package.json`·`tsconfig.json` + `packages/shared/dist/index.js` | `*.test.ts`·`*.test.tsx` |
| cli | `packages/cli/dist/bin.js`·`daemon.js`·`inspector.iife.js` | `packages/cli/src/**` + `scripts/build.mjs`·`package.json`·`tsconfig.json` + `packages/daemon/src/**` + `packages/embed/dist/inspector.iife.js` + `packages/shared/dist/index.js` | `*.test.ts` |

- 비교 기준: `fs.stat().mtimeMs`. 가장 오래된 산출물 mtime < 가장 최신 입력 mtime이면 stale, 같으면 fresh.
  이름이 `.`으로 시작하는 파일·디렉터리(`.DS_Store` 등)와 `node_modules`·`dist`·`output` 하위는 순회하지 않는다.
- 실패 시 명령: 모든 그룹은 `pnpm build`로 일괄 재빌드할 수 있다(embed 단독은 `pnpm --filter @csspicker/embed build`,
  cli 단독은 `pnpm --filter csspicker build`). E2E는 자동 빌드·자동 재시도를 하지 않는다. 별도 우회 env는 없다.
- 주의:
  - `git checkout`·브랜치 전환·worktree 생성 직후에는 내용이 같아도 소스 mtime이 갱신되어 stale로 판정될 수 있다(보수적 오탐, 재빌드로 해소).
  - 시계 오차·미래 시각 mtime, mtime을 보존하는 복사(`cp -p`·압축 해제 등)는 오판할 수 있다(단순 대소 비교).
  - preflight는 빌드 exit code를 보지 않는다. 빌드가 exit 0으로 끝났는지 직접 확인한다.

## 측정 절차 (baseline 재측정 포함)

1. 신규 빌드: `pnpm build`가 exit 0으로 끝났는지 확인한다.
2. 산출물 mtime 기록: 산출물(`shared`/`daemon`/`mcp-server` dist, `packages/embed/dist/inspector.iife.js`, `packages/cli/dist/bin.js`·`daemon.js`·`inspector.iife.js`)의 mtime을 `stat`으로 남긴다.
3. 실행: 대상 project를 `--project`로 지정해 실행하고 pass/fail·소요를 기록한다.

baseline 비교는 작업 트리를 오염시키지 않도록 저장소 밖 분리 worktree(`git worktree add --detach`)에서 측정한다.
preflight가 없는 과거 커밋은 위 2단계 mtime을 수동으로 기록한다. `--retries` 지정이나 타임아웃 상향은 하지 않는다.

```bash
git worktree add --detach ../csspicker-baseline <commit>
cd ../csspicker-baseline
pnpm install --frozen-lockfile
pnpm e2e:setup
pnpm e2e:install
pnpm build                                        # exit 0 확인
stat -f '%Sm %N' -t '%FT%T' \
  packages/shared/dist/index.js packages/daemon/dist/bin.js packages/mcp-server/dist/index.js \
  packages/embed/dist/inspector.iife.js \
  packages/cli/dist/bin.js packages/cli/dist/daemon.js packages/cli/dist/inspector.iife.js
pnpm exec playwright test --config=e2e/playwright.config.ts --project <name> --reporter=list
cd - && git worktree remove ../csspicker-baseline
```

## WSL 경로 검증

`CSSPICKER_E2E_OS`/`detectOS()`는 **시나리오 라벨 전용**이다. 프로세스 종료·권한·`taskkill` 같은 실제 분기는
항상 `process.platform`(`isWindowsPlatform()`)을 따른다. `stack.os`로 현재 라벨을 테스트 annotation에서 관찰한다.

`e2e/support/paths.ts`가 `toWindowsPath`·`toWslPath`·`canonicalizeWslUnc`·`normalizePathForOs`·
`isProtectedAreaForOs`를 제공한다. `tests/core/path-normalization.spec.ts`가 드라이브·UNC·`/mnt/<drive>`·
`\\wsl$`↔`\\wsl.localhost` 왕복과 라벨/플랫폼 분리를 스택 없이 검증한다(실제 Windows/WSL 실행은 장비 미가용으로 Not run).

## script 주입·인증 (NFR-05)

`startStack` 은 script 모드로 동작한다.
- fixture 문서 응답에 `http://127.0.0.1:<daemonPort>/inspector.js` 를 주입하면 embed 클라이언트가
  루프백 페이지 Origin 으로 `POST /auth/bootstrap` 단기 토큰을 발급받아 데몬과 연결·동기화한다.
- `pairing.spec.ts` 가 주입 script 태그·`/inspector.js` 응답·비루프백 bootstrap 403·패널 connected 상태를 검증한다.
- 페어링 토큰·bootstrap 토큰은 로그·리포트에 남기지 않는다.

## AI 미리보기 (`tests/ui/style-preview-llm.spec.ts`)

- LLM 호출은 모두 루프백 가짜 서버(`fixtures/fake-llm-server.ts`)로 가며 실제 회사를 호출하지 않는다.
- `startDaemon`은 상속한 환경에서 `ANTHROPIC_API_KEY`·`GEMINI_API_KEY`·`GOOGLE_API_KEY`·`OPENAI_API_KEY`·`CSSPICKER_LLM_*`를
  지우고, `env`로 명시한 값만 넘긴다.
- `startStack`의 `daemonEnv`로 가짜 서버 주소를, `llmProvider`로 기동 전에 만들 가짜 키 파일의 활성 회사를 지정한다.
  키 파일은 요청마다 다시 읽히므로 `writeLlmConfig`로 회사를 바꿔도 데몬을 재기동하지 않는다.
- 호출 제한(분당 20회)은 데몬 단위이고 중단한 호출도 포함된다. 한 테스트에서 이보다 많이 호출하지 않는다.

## 실행 메모

- Chromium 은 headless persistent context 로 실행된다(`e2e/fixtures/browser.ts`). 실패 시 `pnpm e2e:install` 필요.
- `pnpm test:e2e:core`/`test:e2e`는 Next 프로젝트를 순차 실행한다(`workers:1`). Next dev 서버를 병렬로
  띄우면 `.next` 캐시 경합으로 준비 타임아웃이 날 수 있다.
- 산출물은 `e2e/.artifacts/`(gitignored)에만 쓰며 trace는 off다. 페어링 토큰은 로그·리포트에 남기지 않는다.

### 알려진 제약 — Vite dev 서버 command-lock

- Vite 8은 프로젝트별 `vite:command-lock`을 사용하므로 같은 Fixture에 dev 서버가 이미 떠 있으면 새 기동이 거부된다
  (`Found another Vite dev process … Pass --bypass-lock`). E2E는 `workers: 1` 순차 실행이라 정상 흐름에는 영향이 없으나,
  중단된 이전 실행이 남긴 프로세스가 있으면 기동이 실패한다.
- 대응: 잔존 프로세스를 종료한 뒤 재실행한다. `--bypass-lock`은 동시 기동 충돌 위험이 있어 기본 사용하지 않는다.

### 알려진 제약 — Windows 네이티브 정적 서버 프로젝트 루트 (INT-20261218-030507)

- Windows는 다른 프로세스의 cwd를 조회할 수 없어(Win32_Process에 cwd 없음) 리스닝 프로세스 CommandLine의 `\node_modules\` 절대경로로만
  루트를 도출한다. node_modules 없이 뜨는 정적 서버(예: `e2e/scripts/serve-static.mjs`)는 도출값이 null이라 프로젝트 루트가 `unresolved`로 남는다.
- 우회: ① 패널 UI의 프로젝트 루트 후보 고정 ② `POST /project-roots/bind`(루프백·실재 디렉터리) ③ CLI `csspicker <path>` 실행 시 자동 고정.
- E2E: `tests/single-html/document-target.spec.ts`는 실제 플랫폼이 Windows(`isWindows()`, 라벨 `CSSPICKER_E2E_OS` 아님)일 때
  사유 명시 skip한다(Pass 미주장). macOS·WSL·Linux에서는 그대로 실행된다.

## token-batch flaky 재발 관측 (INT-20261207-213140)

- 원칙: retry 도입·`--retries`·timeout/`expect.timeout`/`expect.poll` timeout 상향으로 실패를 숨기지 않으며, 관측 없이 원인을 추정하지 않는다.
- 대상: `e2e/tests/ui/token-batch.spec.ts:17` `토큰 힌트와 2건 배치 전송이 동작한다`(project `ui-shadcn`). 기존 설정(`workers: 1`, `fullyParallel: false`, headless Chromium) 그대로 실행한다.

### 수집 항목 (회차마다)

1. 실행 명령 원문과 전체 stdout(list reporter) 파일: `pnpm test:e2e 2>&1 | tee <보관 경로>/e2e-<YYYYMMDD-HHMMSS>.log`
2. 결과 요약 줄(`N passed`/`N failed`/소요)과 token-batch 행(`✘|✓ … token-batch.spec.ts:17:1 … (소요)`)·실행 번호
3. 실패 시 실패 지점 `token-batch.spec.ts:<line>:<col>`, `Error:` 줄, `Received string:` 원문(있을 때), `locator resolved to` 원문(있을 때)
4. 아티팩트 디렉터리 `e2e/.artifacts/ui-token-batch-토큰-힌트와-2건-배치-전송이-동작한다-ui-shadcn/`(`test-failed-*.png`, `error-context.md`) 사본
5. 코드·빌드 상태: `git rev-parse --short HEAD`, `git status --porcelain` 변경 파일 수(경로 요약), 산출물 mtime
   (`packages/embed/dist/inspector.iife.js`, `packages/cli/dist/bin.js`·`daemon.js`·`inspector.iife.js`,
   `packages/shared/dist/index.js`, `packages/daemon/dist/bin.js`, `packages/mcp-server/dist/index.js`) — 위 「빌드 최신성 preflight」 통과 여부로 갈음 가능
6. 실행 맥락: 전체 스위트/단독 구분, 직전에 실행된 테스트(list 출력상 이전 번호 행), 동반 실패 목록, 실행 일시
7. 환경: OS(`uname -sr`), Playwright 버전(`pnpm exec playwright --version`), Chromium(`e2e/fixtures/browser.ts`)

### 재발 즉시 보존 (다음 Playwright 실행 전)

token-batch가 ✘이면 **다음 Playwright 실행 전에** 4번 아티팩트 디렉터리 전체와 1번 로그를 저장소 밖 보관 경로로 복사한다.
아티팩트 경로는 테스트명 고정이라 다음 실행에서 덮어써진다.

```bash
ts=$(date +%Y%m%d-%H%M%S); dst="${TMPDIR}csspicker-flaky/$ts"; mkdir -p "$dst"
cp -R "e2e/.artifacts/ui-token-batch-토큰-힌트와-2건-배치-전송이-동작한다-ui-shadcn" "$dst/"
cp <1번 로그 파일> "$dst/"
```

- `${TMPDIR}`는 재부팅 시 정리될 수 있으므로 분류 완료 전까지 유지하고, 소실 시 기록에 `증거 소실`을 표기한다.

### 기록 위치·형식

- 회차 기록: `docs/intent/active/INT-20261207-213140-token-batch-flaky-reclassify/observation-log.md`에 회차별 1행 추가.
  열: `| 회차 | 일시 | 명령(전체/단독) | HEAD·dirty | 빌드 최신성 | token-batch 결과(소요) | 실패 지점·Received | 증거 보관 경로 | 카운트 |`
- `카운트` 값: `카운트 n/N` | `무효(stale)` | `참고(단독)` | `재발`. 원시 로그·스크린샷은 커밋하지 않고 보관 경로와 2·3번 발췌만 옮긴다(페어링 토큰 유사 문자열 부재 확인).

### 종료 조건

- 전체 스위트(`pnpm test:e2e`) 회차에서 token-batch가 **연속 5회(N=5)** 통과하면 관측을 종료하고 intent `result.md`에
  "flaky 미재현 종료(5회 연속 통과, 회차 범위·증거)"를 기록한다.
- 단독 실행(`--project ui-shadcn`·파일 지정)은 `참고(단독)`, stale 빌드 회차는 `무효(stale)`로 기록하고 카운트하지 않는다.
- 연속 카운트 도중 재발하면 카운트를 0으로 초기화하고 위 보존 절차 후 원인 분류(intent spec FR-6·FR-7)로 진입한다.
