# Spec: Chrome Extension 제거·inspector.js 주입 단일화 및 csspicker 단일 npm 패키지 원스텝 배포
- Intent: [INT-20261216-174850](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T17:48:50+09:00

## 1. 개요

현재 CSSPicker는 Chrome Extension 설치·빌드·브라우저 확장 의존성이 있어 대상 프로젝트에서 의존성 없이 바로 사용하기 어렵고, 배포 절차가 복잡해 배포를 1번에 진행하기 어려우며, `README.md` 설치 안내도 npm 미배포 안내와 레거시 Chrome Extension 절차 중심이라 최신 흐름과 불일치한다.

이 작업은 다음을 한 번에 달성한다.
- Chrome Extension(`packages/extension`)을 완전히 제거하고 `inspector.js` 주입 방식만 남긴다.
- `csspicker` 단일 npm 패키지(런타임 `dependencies` 0건, tarball에 `bin`·daemon·MCP·`inspector.js` 번들 자체 포함)를 구성하고, `npx csspicker` 1회 실행으로 vite.config 자동 패치·데몬 기동·dev 서버·브라우저 열기까지 승인·환경 검사와 함께 진행한다.
- 단일 CLI로 `npx csspicker <경로>`, `init`, `uninstall`, `mcp`, 내부/디버그용 `daemon`, `--version`/`help`를 제공하고, `pnpm release <patch|minor|major|X.Y.Z>` 로컬 원커맨드 릴리스(검증·버전/CHANGELOG 갱신·로컬 git commit + tag `v<version>`·`npm publish`, 자동 git push 없음)를 제공한다.
- `README.md`를 최신 설치·원복·MCP·릴리스 흐름으로 갱신한다.

원 요구(대화 요청 2026-12-16, 이전 대화 grill 확정 요구사항 1~13):
- 현재 CSSPicker를 크롬 확장(Chrome Extension) 방식에서 `inspector.js`를 주입하는 방식으로 변경해 의존성 없이 사용하도록 한다.
- 배포 방식을 1번에 진행할 수 있도록 개선한다(현재 배포 절차가 복잡해 사용하기 어렵다).
- `README.md` 파일의 설치 내용까지 함께 최신 흐름으로 반영한다.

인계 방향: `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한 뒤, Chrome Extension 완전 삭제·`inspector.js` 주입 단일화와 `csspicker` 단일 npm 패키지·CLI/MCP 통합·원스텝 적용·승인/환경 검사·`uninstall`·원커맨드 릴리스·`README.md` 갱신 순으로 구현한다.

## 2. 범위 (In-scope / Out-of-scope)

### In-scope
- `packages/extension` 완전 삭제 및 관련 빌드·스크립트·의존성·E2E·invariant·lint 설정·`THIRD_PARTY_NOTICES.md`·`docs/code-asset-index/COMPONENTS.md` 정합 정리 (D-12).
- `csspicker` 단일 npm 패키지화: `bin`·daemon·MCP·`inspector.js` 번들을 tarball에 자체 포함, 런타임 `dependencies` 0건(Node 내장 모듈만 사용) (D-01, D-02).
- 버전 SSOT 통일: 루트 `package.json`/`VERSION`(`0.1.185`)을 단일 기준으로 `packages/cli`(`name: "csspicker"`) 버전 동기화 (D-03).
- 원스텝 적용: `npx csspicker`(경로 생략 시 cwd) 및 `npx csspicker <경로>` 1회 실행으로 vite.config 자동 패치·데몬 기동·dev 서버·브라우저 열기 (D-05).
- 승인·환경 확인 UX: 실행 전 요약 출력, TTY `y/N` 승인, 비대화형 `--yes`, `--dry-run`; dev URL 호스트·`NODE_ENV`·Vite serve 조건 검사 (D-06, D-07, D-08).
- dev 서버 경로 유지: 기존 in-process Vite 래퍼·`/__csspicker/*` 프록시·스크립트 주입 및 generic dev 감지·래핑 유지, 비 Vite 대상 `csspicker dev -- <dev-command>` 유지 (D-09).
- `npx csspicker uninstall` 원복(삭제) (D-10).
- CLI·MCP 통합: `dev`·`init`·`uninstall`·`mcp`·`daemon`·`help`·`--version`/`-v`, 별도 `@csspicker/mcp-server` 공개 배포 없음 (D-11).
- `pnpm release <patch|minor|major|X.Y.Z>` 및 `--dry-run` (D-04).
- `README.md` 설치·사용·원복·MCP·릴리스 갱신 (D-13).

### Out-of-scope · 전제 (범위 밖·전제)
- 자동 `git push`는 수행하지 않는다.
- `@csspicker/mcp-server`의 별도 npm 공개 배포는 하지 않는다.
- Chrome Extension 병행 유지는 하지 않는다(`packages/extension` 완전 삭제).
- 강제 우회 플래그는 제공하지 않는다.
- 실패 시 자동 롤백은 제공하지 않는다.
- `uninstall`은 데몬·`~/.csspicker` 런타임 파일·페어링 토큰을 정리하지 않는다.
- 과거 `docs/intent/` 이력 문서는 삭제·수정하지 않고 보존한다.
- 내부 `@csspicker/*` 워크스페이스 패키지는 private/workspace를 유지하고 공개 패키지로 전환하지 않는다.
- 첫 게시 버전은 `0.1.185`를 가정하고 `public` latest로 게시한다.
- 실제 `npm publish` 시점에는 npm 로그인 인증이 필요하다(현재 환경 npm 로그인 미인증 `ENEEDAUTH`). `csspicker` 레지스트리 이름 미사용 확인(404)은 확인된 전제다.

## 3. 영향 시스템 · 모듈 · 데이터

### 3.1 루트 설정·워크스페이스
- `package.json:2-4` — `name: "csspicker-monorepo"`, `version: "0.1.185"`, `private: true`.
- `package.json:6` — `packageManager: "pnpm@10.26.1"`; `package.json:7-9` — `engines.node: ">=22.12"`.
- `package.json:10-27` — scripts: `daemon: node scripts/daemon.mjs`(:11), `csspicker: node packages/cli/dist/bin.js`(:12), `lint: oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`(:13), `lint:invariants: node --test scripts/verify-invariants.test.mjs && node scripts/verify-invariants.mjs`(:14), `lint:docs: node scripts/verify-docs.mjs`(:15), `format: oxfmt packages scripts`(:16), `format:check: oxfmt --check packages scripts`(:17), `typecheck: pnpm -r typecheck`(:18), `test: pnpm -r test`(:19), `test:scripts: node --test scripts/verify-invariants.test.mjs && node --test scripts/verify-docs.test.mjs`(:20), `build: pnpm --filter @csspicker/shared build && pnpm --filter @csspicker/extension build && pnpm --filter @csspicker/daemon build && pnpm --filter @csspicker/mcp-server build && pnpm --filter @csspicker/vite-plugin build && pnpm --filter csspicker build`(:21), `test:e2e:core: playwright test --config=e2e/playwright.core.config.ts`(:22), `test:e2e: playwright test --config=e2e/playwright.config.ts`(:23), `typecheck:e2e: tsc -p e2e/tsconfig.json --noEmit`(:24), `e2e:install: playwright install chromium`(:25), `e2e:setup: node e2e/scripts/install-fixtures.mjs`(:26). `release` 스크립트 없음(`package.json:10-27`).
- `package.json:28-40` — devDependencies: `@csspicker/shared: workspace:*`, `@modelcontextprotocol/sdk: ^1.32.2`, `@playwright/test: 1.65.2`, `@types/node: ^22.20.7`, `@types/ws: ^8.18.2`, `fast-check: ^4.11.0`, `oxfmt: ^0.81.0`, `oxlint: ^1.96.0`, `typescript: ^6.0.3`, `vitest: ^5.1.2`, `ws: ^8.23.1` (dependencies 없음).
- `pnpm-workspace.yaml:1-3` — packages: `'packages/*'`, `'apps/*'`; 루트 `tsconfig.json` 없음; `tsconfig.base.json:1-14` — target `es2023`, `skipLibCheck: true`, `verbatimModuleSyntax: true`, `moduleDetection: "force"`, `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `erasableSyntaxOnly: true`, `noFallthroughCasesInSwitch: true`.
- `VERSION:1` — `0.1.185`; `CHANGELOG.md:1-5` — Keep a Changelog 형식, 최신 항목 `## [0.1.185] - 2026-12-16`.
- `.gitignore:12,16,18,19` — `dist`, `.wxt`, `packages/extension/output/`, `*.tsbuildinfo`.
- `.oxlintrc.json:13` — ignore `packages/extension/output/**`; `:46` daemon override `@csspicker/extension` 금지; `:63` mcp-server override 금지; `:75-77` extension files glob; `:89-90` extension Node 내장 모듈 금지; `:105` cli override `@csspicker/extension` 금지; `:126` vite-plugin override 금지.
- `THIRD_PARTY_NOTICES.md:13-14` — react·react-dom 사용처 `@csspicker/extension`; `:31-41` — wxt, @wxt-dev/module-react, tailwindcss, @tailwindcss/vite, @types/react, @types/react-dom, happy-dom, vite(extension 포함), @vitejs/plugin-react.
- `AGENTS.md:17` — 패키지 의존 방향 `packages/shared` ← `daemon`·`mcp-server`·`extension` 단방향; `AGENTS.md:22` — 보안 불변 규칙.
- `docs/code-asset-index/COMPONENTS.md:1` 헤더, `:3` 생성일시 `2026-12-16 15:19:32`, `:4` 환경 JavaScript, `:5` 스캔 대상에 `packages/extension/components`(`components/ui`, `lib` 등) 포함, `:6` 총 인덱싱 자산 831건, 구조 `:13 ## 1. UI Components`(68행), `:65 ## 2. Custom Hooks`, `:74 ## 3. Utilities & Helpers`, `:385 ## 4. Shared Services & Clients`, `:389 ## 5. Types & Interfaces`(총 867행); `packages/extension` 언급 653행.

### 3.2 packages/cli (단일 npm 패키지·CLI 본체)
- `packages/cli/package.json:2-9` — `name: "csspicker"`, `version: "0.1.0"`, `bin.csspicker: "./dist/bin.js"`, `files: ["dist"]` (dependencies 없음); `:11-15` — scripts build(`node scripts/build.mjs`)/typecheck(`tsc --noEmit`)/test(`vitest run`); `:16-23` — devDependencies `@csspicker/daemon: workspace:*`, `@csspicker/shared: workspace:*`, `@types/node: ^22.20.7`, `@types/ws: ^8.18.2`, `vite: ^8.4.1`, `ws: ^8.23.1`; `:24-26` — `engines.node: ">=22.12"`.
- 소스: `packages/cli/src/{args,bin,cli,daemon,dev-types,generic-dev,html-inject,http-utils,init,open-browser,proxy,redact,vite-dev}.ts`, `packages/cli/src/testing/helpers.ts`; 테스트 9개 `packages/cli/src/{args,cli,daemon,generic-dev,html-inject,init,open-browser,proxy,vite-dev}.test.ts`; `packages/cli/scripts/build.mjs`; `packages/cli/tsconfig.json:1-12`(NodeNext·`customConditions: ["@csspicker/source"]`·noEmit); `packages/cli/vitest.config.ts:1-23`(alias shared/daemon).
- `packages/cli/scripts/build.mjs:12-16` — `sharedIndex=packages/shared/src/index.ts`, `extensionBundle=packages/extension/dist/inspector.iife.js`, `cliEntry=src/bin.ts`, `daemonEntry=packages/daemon/src/bin.ts`, `SIZE_LIMIT_BYTES = 500 * 1024`.
- `packages/cli/scripts/build.mjs:60-78` — extension 번들 존재 검증(:61-65, 없으면 `@csspicker/extension build` 안내), dist 초기화, `bin.js` 번들(`ssr.noExternal: true`, `target: 'node22'`, `minify: true`, `#!` shebang 보정, `chmod 0o755`), `daemon.js` 번들(:77), `inspector.iife.js` 복사(:78).
- `packages/cli/scripts/build.mjs:80-92` — 3개 산출물 크기 출력, `bin.js >= SIZE_LIMIT_BYTES` 시 throw.
- `packages/cli/src/args.ts:3-27` — `DevCommand`, `ParseCliArgsOptions{onboardingScript?}`, `InitCommand{kind:'init', dryRun, mode?: 'vite'|'html'}`, `CliCommand` union(`dev`/`init`/`help`/`version`) — `uninstall`/`mcp`/`daemon` 없음; `args.ts:148-212` — `parseInit`(`--dry-run`, `--mode vite|html`), `parseCliArgs`(`dev`, `init`, `--help/-h`, `--version/-v`, `onboardingScript`, `<project-dir>`; 인자 없으면 `{kind:'dev', daemonPort: DEFAULT_PORT, noOpen:false, devCommand:[]}`).
- `packages/cli/src/cli.ts:31-41` — `readCliVersion()`가 `../package.json` version 읽음(실패 시 `'0.0.0'`); `:43-69` — `formatHelp()`; `:137-170` — projectDir 시 `findViteConfig`→`patchViteConfigSource`→`runInit({dryRun:false, mode:'vite'})`; `:188-217` — dev 분기(`devCommand.length>0`→`startGenericDev`, `detectViteProject`→`startViteDev`, else `detectGenericDevCommand`→`startGenericDev`); `:225-229` — `CSSPicker ready: <url>`, `CSSPicker script: http://127.0.0.1:<daemonPort>/inspector.js` 출력 후 `!noOpen`이면 `openBrowserFn(handle.url)`; `:234-265` — `runCli`(`CliUsageError` exit 2, dispatch).
- `packages/cli/src/bin.ts:1-23` — `#!/usr/bin/env node`, `runCli`에 argv/cwd/homedir/env/stdout/stderr/isTTY 주입, unexpected error 시 exit 1.
- `packages/cli/src/init.ts:6-15` — `INIT_MARKER='csspicker:init'`, `VITE_CONFIG_NAMES=vite.config.{ts,js,mts,mjs}`, `PLUGIN_FN='__csspickerDevInject'`, `directScriptUrl()=http://127.0.0.1:${DEFAULT_PORT}/inspector.js`; `:29-130` — Vite/HTML 스니펫(`apply:'serve'`, `transformIndexHtml`, `/inspector.js` 체크, head/body 치환, `patchViteConfigSource`의 plugins 패턴 주입, alreadyApplied/unsupported, `patchHtmlIndexSource`의 `<!-- csspicker:init -->`); `:141-149` — `findViteConfig`; `:164-236` — `runViteInit`/`runHtmlInit`/`runInit`.
- `packages/cli/src/vite-dev.ts:27-48` — `detectViteProject`; `:52-71` — 대상 `createRequire(join(cwd,'package.json')).resolve('vite')` 후 `createServer` 동적 import; `:92-108` — `csspicker:embed` 플러그인(`apply:'serve'`, `enforce:'pre'`, `transformIndexHtml`, `configureServer`); `:110-115` — inlineConfig `{root: cwd, logLevel?, server?:{port, strictPort:false}, plugins:[csspickerPlugin]}`; `:163-168` — `{port: actualPort, url: http://localhost:${actualPort}/, closed, close}`.
- `packages/cli/src/html-inject.ts:1-23` — `EMBED_SCRIPT_TAG='<script src="/__csspicker/inspector.js" defer></script>'`, 루프백 `/inspector.js` 태그 제거 후 head/body 직전 주입.
- `packages/cli/src/generic-dev.ts:34-80` — `detectGenericDevCommand`(scripts.dev/scripts.start, lockfile 우선순위 pnpm→yarn→bun→npm); `:183-207` — `DEFAULT_FRONT_PORT=3000`, `DEFAULT_READINESS_TIMEOUT_MS=60_000`, childEnv `PORT`, `HOST: DAEMON_HOST`, `BROWSER:'none'`; `:268-305` — HTML 200·text/html·비압축 응답 주입; `:323-330` — 프록시 핸들러·`attachCsspickerWsProxy`; `:463-466` — `url: http://localhost:${frontPort}/`.
- `packages/cli/src/daemon.ts:81-104` — `resolveDaemonBundlePath`(`CSSPICKER_DAEMON_BUNDLE` 우선, 후보 `./daemon.js`, `../../daemon/dist/bin.js`); `:106-127` — `resolveInspectorBundlePath`(`CSSPICKER_INSPECTOR_BUNDLE` 우선, 후보 `./inspector.iife.js`, `../../extension/dist/inspector.iife.js`; 없으면 `@csspicker/extension build` 안내); `:221-250` — `ensureDaemon` 기존 재사용(`readLocalDaemon`), detached spawn(`process.execPath [bundlePath]`, env `CSSPICKER_PORT`, `CSSPICKER_INSPECTOR_BUNDLE`).
- `packages/cli/src/proxy.ts:23-25` — `EMBED_PROXY_API_PREFIX='/__csspicker/api'`, `EMBED_SCRIPT_PROXY_PATH='/__csspicker/inspector.js'`, `EMBED_PROXY_WS_PATH='/__csspicker/ws'`; `:136,255` — inspector 프록시.

### 3.3 packages/daemon
- `packages/daemon/package.json:2-25` — `name: "@csspicker/daemon"`, version `"0.1.0"`, private true, `bin: {"csspicker-daemon": "./dist/bin.js"}`, `files: ["dist"]`, scripts build(`tsc -p tsconfig.build.json`)/typecheck/test(`vitest run`)/start(`node dist/bin.js`)/pair(`node dist/bin.js pair`); `:26-35` — deps `@csspicker/shared: workspace:*`, `@jridgewell/trace-mapping: ^0.3.31`, `ws: ^8.23.1`, `zod: ^4.6.7`; dev `@jridgewell/gen-mapping: ^0.3.13`, `@types/ws: ^8.18.2`.
- `packages/daemon/src/bin.ts:9` — `defaultInspectorBundlePath` import; `:100-108` — config에서 `inspectorBundlePath` 분리, `bundlePath = inspectorBundlePath ?? defaultInspectorBundlePath()`, start 전달; `:126-135` — TTY만 `issuePairCode()`, `bundleExists` 실패 시 `inspectorBundleMissing` 배너.
- `packages/daemon/src/routes/static-inspector.ts:8-13` — `GET /inspector.js`, `defaultInspectorBundlePath()=new URL('../../../extension/dist/inspector.iife.js', import.meta.url)`; `:20-44` — `createInspectorBundleLoader({filePath})` 읽기 캐시; `:46-73` — `createStaticInspectorRoutes`: `GET EMBED_SCRIPT_PATH`(`/inspector.js`), `auth:'public'`, `isStaticInspectorRequestAllowed(req.headers)` 아니면 403, 번들 없으면 503 `INSPECTOR_BUNDLE_NOT_FOUND`, 200 시 JS 헤더·`Cache-Control: no-store`·`nosniff`.
- `packages/daemon/src/config.ts:20-21` — `inspectorBundlePath: string | null`; `:104` — `parseInspectorBundlePath(env.CSSPICKER_INSPECTOR_BUNDLE)`; `packages/daemon/src/server.ts:39-41,115-116,218-219,329` — 라우트 등록; `packages/daemon/src/security.ts:77`; `packages/daemon/src/startup-banner.ts:23` — Warning 문구 `inspector bundle not found — run \`pnpm build\` ...`; `packages/daemon/tsconfig.build.json:1-11`.

### 3.4 packages/mcp-server
- `packages/mcp-server/package.json:2-10` — `name: "@csspicker/mcp-server"`, version `"0.1.0"`, private true, `bin: {"csspicker-mcp": "./dist/index.js"}`, `files: ["dist"]`; `:12-16` — build `tsc -p tsconfig.build.json`/typecheck/test; `:17-26` — deps `@csspicker/shared: workspace:*`, `@modelcontextprotocol/sdk: ^1.32.2`, `zod: ^4.6.7`; dev `@csspicker/daemon: workspace:*`, `@types/ws: ^8.18.2`, `ws: ^8.23.1`.
- `packages/mcp-server/src/index.ts:1-21` — `#!/usr/bin/env node`, `StdioServerTransport`(:3), `createCssPickerMcpServer({homeDir: homedir(), logger})`, `server.connect(new StdioServerTransport())`(:12-13), 로그 stderr.
- `packages/mcp-server/src/server.ts:9-17` — `MCP_SERVER_NAME='csspicker'`, `readMcpServerVersion()`가 `new URL('../package.json', import.meta.url)` version(없으면 `'0.0.0'`); `:27-32` — `new McpServer({name, version})`.
- tsconfig NodeNext·`customConditions: ["@csspicker/source"]`(build 시 `[]`), outDir dist, exclude tests/testing; 별도 CLI `mcp` 명령 없음(`packages/cli/src/args.ts:23-27` 부재).

### 3.5 packages/extension (삭제 대상)
- 파일 개요: `entrypoints/` 11파일, `components/` 68파일, `embed/` 19파일, `lib/` 193파일(테스트 포함), `scripts/{build-embed.mjs,verify-manifest.mjs,verify-manifest.test.mjs}`, `package.json`, `tsconfig.json`, `vitest.config.ts`, `wxt.config.ts`; 테스트 파일 125개; 빌드 산출물 `packages/extension/dist/inspector.iife.js`(509,387 bytes 존재), `packages/extension/output/chrome-mv3/**`.
- `packages/extension/package.json:2-4` — `name: "@csspicker/extension"`, version `"0.1.0"`, private true; `:6-13` — scripts dev(`wxt`), build(`wxt build && node scripts/build-embed.mjs && node scripts/verify-manifest.mjs`), build:embed, typecheck(`wxt prepare && tsc --noEmit`), test(`vitest run`), postinstall(`wxt prepare`); `:14-29` — deps `@csspicker/shared: workspace:*`, react/react-dom `^19.3.1`; dev tailwindcss v4, vite `^8.4.1`, wxt `^0.21.5`, `@vitejs/plugin-react ^6.3.1`, `@wxt-dev/module-react ^1.2.2`, happy-dom, @types/react(-dom).
- `packages/extension/scripts/build-embed.mjs:8-17` — Shadow DOM 인스펙터 단일 IIFE 빌드, outFile `packages/extension/dist/inspector.iife.js`, `SIZE_LIMIT_BYTES = 500 * 1024`; `:56-92` — `buildInspector`: react(), shared alias, `__CSSPICKER_EMBED_CSS__` define, format `iife`, name `CSSPickerInspector`, entryFileNames `inspector.iife.js`.
- `packages/extension/wxt.config.ts:7-19` — outDir `output`, manifest `name:'CSSPicker'`, permissions sidePanel/activeTab/debugger/storage.
- 루트 빌드 사용처: `package.json:21`, `packages/cli/scripts/build.mjs:13,61-65,78`, `packages/daemon/src/routes/static-inspector.ts:11-13`, `e2e/global-setup.ts:7,13-15,52-74,102-107`, `e2e/support/paths.ts:12-21`.

### 3.6 packages/vite-plugin · packages/shared
- `packages/vite-plugin/package.json:2-20` — `name: "@csspicker/vite-plugin"`, version `"0.1.0"`, private true, files `["dist"]`; `:21-33` — deps `@babel/parser ^7.29.17`, `@babel/traverse ^7.29.0`, `@csspicker/shared: workspace:*`, `magic-string ^1.4.5`; dev `@types/babel__traverse ^7.28.0`, `vite ^8.4.1`; peer `vite >=5.0.0`; `src/index.ts:1-60` — `csspickerDataSourcePlugin`(`name:'csspicker:data-source'`, `apply:'serve'`, `enforce:'pre'`, `.tsx`/`.jsx` JSX 태그에 `data-source` 주입).
- `packages/shared/package.json:2-24` — `name: "@csspicker/shared"`, version `"0.1.0"`, private true, files `["dist"]`, build/typecheck/test; 의존성 `zod: ^4.6.7`만; `packages/shared/src/constants.ts:2-4` — `DAEMON_HOST='127.0.0.1'`, `DEFAULT_PORT=49152`, `PORT_RANGE_END=49161`; `:6-8` — `EMBED_PROXY_PREFIX='/__csspicker'`, `EMBED_SCRIPT_PATH='/inspector.js'`.
- 의존 방향: `AGENTS.md:17`, `README.md:158`.

### 3.7 scripts
- 전체 파일: `scripts/daemon.mjs`, `scripts/verify-docs.mjs`, `scripts/verify-docs.test.mjs`, `scripts/verify-invariants.mjs`, `scripts/verify-invariants.test.mjs` — release 관련 스크립트 없음.
- `scripts/daemon.mjs:7-27` — `packages/daemon/dist/bin.js` 존재 시 `runMain()`, 미존재 시 `pnpm install && pnpm build` 안내 후 exit 1.
- `scripts/verify-invariants.mjs:10-19` — `CWD_SCAN_DIRS` extension 3개(`:16-18`: `packages/extension/entrypoints`, `packages/extension/lib`, `packages/extension/embed`); `:20-28` — `DUP_SCAN_DIRS` extension 3개(`:25-27`); `:73-84` — `INNER_HTML_SCAN_DIRS` extension components/entrypoints/lib/embed(`:74-77`), `INNER_HTML_EXCLUDED_DIR='packages/extension/lib/testing/'`(`:84`); `:32-37` — `PROCESS_CWD_ALLOWLIST` `packages/cli/src/bin.ts`.
- `scripts/verify-invariants.test.mjs:146-249` — no-inner-html 테스트(extension 경로 `:150,153,173-177,187-188,194-196,207,236,239,243-244`); `:192-204` — `packages/extension/embed/main.ts`·`packages/cli/src/proxy.ts` 차단; `:133-144` — no-process-cwd.
- `scripts/verify-docs.mjs:1-40` — docs/intent 정합성 검사(r1 updated-at, r2 forbidden-pattern, r3 xref, r4 no-line-ref, r5 endpoint-registry, r6 draft-count), 스코프 `planned,active,hold`, `REGISTRY_IDS` 3개(`014556`~`014558`).

### 3.8 e2e
- 구조: `e2e/playwright.config.ts`, `e2e/playwright.core.config.ts`, `e2e/global-setup.ts`, `e2e/fixtures/{browser,daemon,fixture-registry,fixture-server,mcp-client,ports,process-group,stack,temp-home,ws-events}.ts`, `e2e/support/{build-freshness,chrome-globals.d,Extension,draft,driver-flow,env,extension,paths,ui}.ts`, `e2e/tests/core/*.spec.ts`(12), `e2e/tests/single-html/document-target.spec.ts`, `e2e/tests/ui/*.spec.ts`(12), `e2e/scripts/{install-fixtures,serve-static}.mjs`, `e2e/README.md`, `e2e/cross-os-matrix.md`.
- extension 의존: `e2e/global-setup.ts:7` extensionPkg, `:13-15` REQUIRED에 `extension/dist/inspector.iife.js`·`output/chrome-mv3/manifest.json`·`background.js`, `:52-74` `EXTENSION_TARGET`, `:102-107` `CSSPICKER_E2E_EXTENSION_PATH`; `e2e/support/paths.ts:12-21` `defaultExtensionPath=packages/extension/output/chrome-mv3`, `extensionPath`; `e2e/fixtures/browser.ts:7,25-35,50-51,64` extension 로드; `e2e/fixtures/stack.ts:68-69` `PAIRING_STORAGE_KEY='csspicker.pairing'`; `e2e/support/extension.ts`·`e2e/support/ui.ts:4-8`; `e2e/support/build-freshness.ts:144` stale 안내.
- 실행 명령: `package.json:22-26`; `e2e/README.md:3-4,35-41,57-63,72-73,85-89,131,136`(초기 설정 `pnpm install → pnpm e2e:setup → pnpm e2e:install → pnpm build`, extension 빌드 안내 포함).
- `e2e/playwright.config.ts:14-27` — testDir `./tests`, workers 1, timeout 120_000, outputDir `e2e/.artifacts`, globalSetup `./global-setup.ts`; `e2e/playwright.core.config.ts:4-18` — core subset.

### 3.9 README.md
- 헤더 `README.md:1 # CSSPicker`, `:5` npm 미배포 안내, `:7 ## 1. 요구사항`, `:18 ## 2. 빠른 시작`(`:20 ### 2.1 타 프로젝트 원커맨드 적용 (권장)`, `:49 ### 2.2 수동·독립 실행 (데몬 + script 한 줄)`, `:100 ### 2.3 프로덕션 빌드·HTTPS/CSP 주의`, `:106 ### 2.4 보조 경로와 예정 기능`), `:118 ## 3. 동작 구조`, `:147 ## 4. 패키지 구성`, `:160 ## 5. 사용법`(`:162 ### 5.1 데몬`, `:188 ### 5.2 스크립트 모드 동작`, `:195 ### 5.3 MCP 서버`, `:230 ### 5.4 HTTP API 요약`, `:266 ### 5.5 레거시: Chrome Extension (유지보수 최소화)`, `:292 #### 5.5.1 레거시 Extension 사용 흐름`), `:305 ## 6. 현재 구현 범위`, `:325 ## 7. 개발`(`:329` `pnpm daemon`, `:351-365` 패키지별 명령), `:370 ## 8. 문제 해결`(`:372,380,384,392,402,406,410,414,418,422,426,430`), `:434 ## 9. 보안`, `:445 ## 10. 라이선스·고지`.
- Extension 언급 대략: `:13,16,26,33,36,44,62,65,92,108,125,139,141-143,154,158,177,182,193,198,221,243,255,258-262,264,266-303,314-320,329-346,357-359,392-416,437,440,442`; 현재 CLI 표기 `:33,36,44` `pnpm csspicker <프로젝트-경로> [--no-open]`.

### 3.10 docs/intent · 데이터·런타임 상태
- `docs/intent/INDEX.md:1-8` — `Last updated: 2026-12-16`, 요약 planned 9 / active 1 / hold 3 / done 63 / cancel 2 / 합계 78; `docs/intent/active/`에 `INT-20261215-140847-script-embed-npx-zero-config/{intent.md,plan.md,spec.md}` 3파일 존재(이번 작업은 상태 전이가 아니므로 `INDEX.md` 재작성 대상 아님).
- 런타임 상태: `~/.csspicker/runtime.json` 권한 `0600`, 페어링 토큰은 대화형 TTY 1회 출력만 허용(로그·stdout·커밋 금지), 데몬은 `127.0.0.1` 바인딩, 기본 포트 `49152`(범위 `49152`~`49161`), 프록시 prefix `/__csspicker`, 스크립트 경로 `/inspector.js`.

## 4. 기능 요구사항 (FR-n)

| ID | 요구사항 | 결정 | 검증 관점 |
| :--- | :--- | :--- | :--- |
| FR-01 | `packages/extension` 패키지를 완전히 삭제하고, 루트 `build` 스크립트(`package.json:21`), `.oxlintrc.json`, `.gitignore:16,18`, `scripts/verify-invariants*.mjs`, `THIRD_PARTY_NOTICES.md`, `docs/code-asset-index/COMPONENTS.md`, `AGENTS.md:17`, `e2e/**`의 extension 의존·참조를 정합 정리한다. 삭제 후에도 `inspector.js`(Shadow DOM IIFE) 번들이 워크스페이스 내부 빌드로 계속 생성되어야 한다. 과거 `docs/intent/` 이력 문서는 수정하지 않는다. | D-12 | `packages/extension` 부재, 실행 코드/설정/현행 문서 내 extension 경로·의존 0건(과거 docs/intent 제외), `pnpm build` 성립 |
| FR-02 | 게시 대상은 `packages/cli`의 `csspicker` 단일 npm 패키지다. `dependencies` 0건(Node 내장 모듈만 사용)이고, tarball에 `bin`(CLI)·daemon 번들·MCP 서버 번들·`inspector.js` 번들을 자체 포함한다. 내부 `@csspicker/*` 패키지는 private/workspace를 유지한다. | D-01, D-02 | `packages/cli/package.json` `dependencies` 0건, `npm pack --dry-run` 산출물 목록, 클린 temp 디렉터리에서 외부 설치 없이 `dist/bin.js` 실행 |
| FR-03 | 버전 SSOT는 루트 `package.json`/`VERSION`이며 현재 값은 `0.1.185`다. `packages/cli`(`name: "csspicker"`)의 version을 SSOT와 동기화한다. 첫 게시 버전은 `0.1.185`, `public` latest를 가정한다. | D-03 | 루트 `package.json` version == `VERSION` == `packages/cli/package.json` version == `0.1.185` |
| FR-04 | `npx csspicker`(경로 생략 시 cwd) 및 `npx csspicker <경로>` 1회 실행으로 대상 프로젝트의 vite.config를 자동 패치하고, 데몬을 기동하고, dev 서버를 시작하고, `--no-open`이 아니면 브라우저를 연다. 기존 `CSSPicker ready: <url>`/`CSSPicker script: http://127.0.0.1:<daemonPort>/inspector.js` 출력 흐름(`packages/cli/src/cli.ts:225-229`)을 유지한다. | D-05 | 승인 후 vite.config에 `csspicker:init` 패치 생성, 데몬/dev 서버 기동, ready/script URL 출력, `--no-open` 시 브라우저 미호출 |
| FR-05 | 파일을 패치·복원하는 모든 경로(`npx csspicker`, `dev <경로>` 자동 패치, `init`, `uninstall`)는 실행 전 ① 대상 경로 ② 변경 파일 ③ 감지 환경 ④ 조건 충족 여부를 요약 출력하고, TTY에서 `y/N` 승인을 받는다. 비대화형(CI 등)은 `--yes` 명시가 필수이며, `--dry-run`을 지원한다. 승인 거부·`--yes` 누락 시 파일을 변경하지 않는다. | D-06, D-08 | TTY `n` 거부 시 변경 0건, 비TTY `--yes` 없음 중단, `--dry-run` 변경 0건, 요약 4항목 출력 |
| FR-06 | dev 실행 경로는 ① 대상 dev URL 호스트가 `localhost`/`127.0.0.1`/`[::1]` ② `NODE_ENV !== production` ③ Vite 설정이 serve(개발) 대상인 경우만 통과한다. 하나라도 미충족이면 중단하며 강제 우회 플래그를 제공하지 않는다. 환경 조건 검사는 dev 실행 경로에만 적용한다. | D-07, D-08 | 각 조건 위반 테스트에서 중단, `--force`류 플래그 부재 |
| FR-07 | dev 서버 기동은 기존 in-process Vite 래퍼를 유지한다(대상 프로젝트의 Vite 해석, `/__csspicker/*` 프록시, 스크립트 주입). Vite가 없으면 기존 generic dev 명령 감지·래핑을 유지한다. 비 Vite 대상은 기존 `csspicker dev -- <dev-command>` 경로를 유지하고 한계를 `README.md`에 명시한다. | D-09 | 기존 `packages/cli/src/{vite-dev,generic-dev,proxy}.test.ts` 통과, `dev -- <cmd>` 동작, generic 감지 순서 pnpm→yarn→bun→npm 유지 |
| FR-08 | `npx csspicker uninstall` 서브커맨드는 `csspicker:init` 마커 블록/HTML 스니펫만 제거한다. 실행 전 승인과 `--dry-run`을 지원하고, 이미 깨끗하면 무변경을 안내한다. 데몬·`~/.csspicker` 런타임 파일·페어링 토큰은 정리하지 않으며, 데몬 중지 방법만 문서에 안내한다. | D-10 | patch→uninstall 라운드트립으로 원문 복원, clean 프로젝트 무변경 안내, 런타임 파일·토큰 미변경 |
| FR-09 | 단일 CLI는 `dev`(원스텝 기본), `init`, `uninstall`, `mcp`, 내부/디버그용 `daemon`, `--version`/`-v`, `help`를 포함한다. 기존 `init` 옵션(`--dry-run`, `--mode vite\|html`)과 `<project-dir>`·`--no-open`을 유지하고, 승인 옵션(`--yes`, `--dry-run`)을 통일 적용한다. `dev -- <dev-command>`를 지원한다. | D-08, D-09, D-11 | `--help`에 전체 명령·옵션 노출, 각 서브커맨드 파싱 테스트, `--version`이 패키지 버전 출력 |
| FR-10 | MCP 서버는 `npx csspicker mcp`로 통합한다. stdio MCP 서버(현재 `StdioServerTransport`)로 동작하며 stdout은 MCP 프로토콜 전용, 로그는 stderr로 출력한다. `@csspicker/mcp-server`의 별도 npm 공개 배포는 하지 않는다. | D-11 | `npx csspicker mcp` stdio 핸드셰이크·도구 목록 응답, stdout 오염 0건, mcp-server private 유지 |
| FR-11 | `pnpm release <patch\|minor\|major\|X.Y.Z>`는 ① 검증(`lint`·`typecheck`·`test`) ② 버전·`CHANGELOG.md` 갱신 ③ 로컬 git commit + tag `v<version>` ④ `npm publish` 순으로 수행한다. `git push`는 포함하지 않으며, git 작업 트리 clean·브랜치 전제를 검사하고, 실패한 단계에서 중단하며 자동 롤백을 수행하지 않는다. `--dry-run`을 지원한다. | D-04 | 인자 검증, dirty worktree 거부, 단계별 중단, `--dry-run` 무변경, commit/tag/`npm publish` 호출 순서(모의 테스트) |
| FR-12 | `README.md`에서 npm 미배포 안내를 제거하고, `npx csspicker` 원스텝 설치·실행, 승인·환경 조건·`--yes`/`--dry-run`/`--no-open`, `npx csspicker uninstall` 원복, `npx csspicker mcp` 설정, `pnpm release <...>` 릴리스 절차, 대상 프로젝트 설치 0건·의존성 없음 안내를 반영한다. 레거시 Chrome Extension 섹션(`README.md:266-303`)과 참조를 정리한다. | D-13 | README 키워드·명령 검증, 레거시 Extension 설치 섹션 부재, CLI `--help`와 문서 일치 |
| FR-13 | 기존 `init` 동작(Vite/HTML 패치, `INIT_MARKER='csspicker:init'`, `__csspickerDevInject`, `/inspector.js` 태그)을 유지하되 공통 승인·`--dry-run` UX를 적용한다. | D-08, D-11 | `packages/cli/src/init.test.ts` 및 신규 승인 테스트 통과 |

## 5. 비기능 요구사항 (NFR-n)

| ID | 요구사항 |
| :--- | :--- |
| NFR-01 | 모든 텍스트 파일은 UTF-8 No BOM·순수 LF·파일 끝 개행·2-space 들여쓰기를 준수한다(`AGENTS.md` 규약). TS는 named export, `import type`, NodeNext 상대 경로 `.js`, `enum`/`namespace` 대신 `as const` 유니언(`tsconfig.base.json:1-14`: `verbatimModuleSyntax`, `erasableSyntaxOnly`)을 준수한다. |
| NFR-02 | 패키지 의존 방향을 유지한다: `packages/shared` ← `daemon`·`mcp-server` 단방향(`packages/extension` 삭제). `shared`는 `zod` 외 런타임 의존성을 두지 않고, 다른 패키지에서 `@csspicker/shared` 계약 타입을 재정의하지 않으며, `mcp-server`는 데몬과 HTTP로만 통신한다(`AGENTS.md:17-19`). |
| NFR-03 | 보안 불변: 페어링 토큰을 로그·stdout·커밋에 남기지 않는다(대화형 TTY 1회 출력만 허용). `~/.csspicker/runtime.json`은 권한 `0600`으로 생성하고, 데몬은 `127.0.0.1`에만 바인딩한다(`AGENTS.md:22`). `uninstall`은 데몬·`~/.csspicker` 런타임 파일·페어링 토큰을 정리하지 않는다. |
| NFR-04 | 런타임 요구사항: Node `>=22.12`, pnpm `10.26.1`(`package.json:6-9`). 게시 패키지 `dependencies` 0건으로 Node 내장 모듈과 자체 번들만 사용한다. |
| NFR-05 | 품질 게이트: 루트 `pnpm lint`, `pnpm typecheck`, `pnpm typecheck:e2e`, `pnpm test`, `pnpm test:scripts`, `pnpm build`가 통과해야 한다. Tier 3에 따라 전체 빌드·정적 분석·테스트·브라우저 E2E 검증을 수행한다. |
| NFR-06 | 문서·자산 정합성: `README.md`, `e2e/README.md`, `THIRD_PARTY_NOTICES.md`, `AGENTS.md:17`, `docs/code-asset-index/COMPONENTS.md`의 현행 참조가 삭제·변경된 구조와 일치해야 하며, 과거 `docs/intent/` 이력 문서는 보존한다. |
| NFR-07 | 릴리스 안전성: `pnpm release`는 git 작업 트리 clean과 브랜치 전제를 검사하고, 단계 실패 시 즉시 중단하며 자동 롤백·자동 `git push`를 수행하지 않는다. `--dry-run`은 어떤 파일·git·npm 상태도 변경하지 않는다. 실제 `npm publish`는 npm 인증 환경에서만 성공한다(현재 미인증 `ENEEDAUTH`). |
| NFR-08 | 크로스 플랫폼 실행: 빌드·릴리스·CLI 보조 스크립트는 저장소 관례에 따라 Node `.mjs`/TS로 작성하고 Windows/Linux/macOS에서 동작해야 한다. |

## 6. 인터페이스 · 데이터 스키마

### 6.1 CLI 명령·옵션

| 인터페이스 | 확정 사양 | 상태 | 근거 |
| :--- | :--- | :--- | :--- |
| `npx csspicker [<경로>] [--yes] [--dry-run] [--no-open]` | 경로 생략 시 cwd. 1회 실행으로 vite.config 자동 패치·데몬 기동·dev 서버·브라우저 열기(`--no-open` 시 생략). 실행 전 요약 출력, TTY `y/N`, 비TTY는 `--yes` 필수, `--dry-run` 미리보기. dev 실행 경로 환경 조건 검사. | 확정(옵션 조합·요약 문구·종료 코드는 초안) | D-05~D-08 |
| `npx csspicker <경로>` | 위 원스텝과 동일하게 지정 경로 대상으로 수행. | 확정 | D-05 |
| `npx csspicker dev [<경로>] [--yes] [--dry-run] [--no-open] [-- <dev-command>]` | 명시적 dev 실행. `<경로>` 지정 시 자동 패치 전 승인. `-- <dev-command>`는 generic dev 명령 지정 경로로 유지. | 확정(기존 `dev`/`devCommand` 파싱·분기 유지) | D-08, D-09 |
| `npx csspicker init [<경로>] [--mode vite\|html] [--yes] [--dry-run]` | 기존 `init` Vite/HTML 패치 유지(`csspicker:init`, `__csspickerDevInject`, `/inspector.js`). 공통 승인·`--yes`·`--dry-run` 적용. | 확정 | D-08, D-11, `packages/cli/src/args.ts:148-212` |
| `npx csspicker uninstall [<경로>] [--yes] [--dry-run]` | `csspicker:init` 마커 블록/HTML 스니펫만 제거. 승인·`--dry-run`, clean 프로젝트 무변경 안내. 데몬·런타임 파일·토큰 미정리. | 확정(제거 대상 탐지·복원 알고리즘 세부는 초안) | D-10 |
| `npx csspicker mcp` | stdio MCP 서버 기동(`StdioServerTransport`). stdout MCP 프로토콜 전용, 로그 stderr. | 확정(전송 계층·서버명·버전 소스 유지) | D-11, `packages/mcp-server/src/index.ts:1-21` |
| `npx csspicker daemon` | 내부/디버그용 데몬 실행 명령. 번들된 daemon을 실행. | 확정(명령 존재) / 옵션 세부 초안 | D-11 |
| `npx csspicker --version` / `-v` | `csspicker` 패키지 버전 출력. | 확정 | D-11, `packages/cli/src/cli.ts:31-41` |
| `npx csspicker --help` / `-h` | 전체 명령·옵션 도움말 출력. | 확정(문구 초안) | D-11, `packages/cli/src/cli.ts:43-69` |
| `pnpm release <patch\|minor\|major\|X.Y.Z> [--dry-run]` | 원커맨드 로컬 릴리스(§6.4). | 확정(브랜치 전제 기준·dry-run 세부 출력은 초안) | D-04 |

- 승인 UX 공통 적용 대상(확정): `npx csspicker`, `dev <경로>` 자동 패치, `init`, `uninstall` (D-08).
- 환경 조건 검사 적용 대상(확정): dev 실행 경로에만 적용 (D-08).

### 6.2 승인 · 환경 검사 규칙

- **승인 요약 필드(확정, D-06)**: ① 대상 경로 ② 변경 파일 ③ 감지 환경 ④ 조건 충족 여부.
- **승인 입력(확정, D-06/D-08)**: TTY에서 `y/N` 응답을 받아 `y`일 때만 진행(기본 거부 방향). 비대화형(CI 등)은 `--yes`가 없으면 중단. `--dry-run`은 요약만 출력하고 파일·프로세스 상태를 변경하지 않는다.
- **환경 조건(확정, D-07)**:

| 항목 | 통과 조건 |
| :--- | :--- |
| 대상 dev URL 호스트 | `localhost` \| `127.0.0.1` \| `[::1]` |
| 환경 변수 | `NODE_ENV !== production` |
| Vite 설정 | serve(개발) 대상(`apply: 'serve'` 계열) |

- 미충족 시 강제 우회 플래그 없이 중단한다. 정확한 오류 문구·종료 코드는 초안(기존 CLI 오류 규약: `CliUsageError` exit 2, unexpected error exit 1 — `packages/cli/src/cli.ts:234-265`, `packages/cli/src/bin.ts:1-23`).

### 6.3 버전 SSOT · 패키지 tarball 구성

- **버전 SSOT(확정, D-03)**: 루트 `package.json` `version`과 `VERSION` 파일이 단일 기준이며 현재 `0.1.185`다. 게시 패키지 `packages/cli`(`name: "csspicker"`)의 `version`을 동일 값으로 동기화한다. 내부 `@csspicker/*` 워크스페이스 패키지는 private/workspace를 유지한다.
- **첫 게시(확정 전제, D-01/D-03)**: 버전 `0.1.185`, `public` latest. `csspicker` 레지스트리 이름 미사용 확인(404). 실제 게시 시 npm 인증 필요(현재 `ENEEDAUTH`).
- **tarball 포함물(확정, D-02)**: CLI `bin`, daemon 번들, MCP 서버 번들, `inspector.js` 번들. 런타임 `dependencies` 0건(Node 내장 모듈만 사용).
- **현재 산출물(사실)**: `packages/cli/scripts/build.mjs:60-92`가 `dist/bin.js`, `dist/daemon.js`, `dist/inspector.iife.js` 생성/복사, `bin.js` 500KiB 제한 검사. MCP 서버는 현재 `packages/mcp-server` 별도 `tsc` 빌드(`packages/mcp-server/package.json:12-16`). `packages/cli/package.json:2-9`는 `files: ["dist"]`.
- **초안 산출물 명세**: MCP 서버도 `packages/cli` 빌드에서 단일 번들(예: `dist/mcp.js`)로 생성해 `files: ["dist"]`에 자동 포함. tarball 산출물은 `dist/bin.js`, `dist/daemon.js`, `dist/mcp.js`, `dist/inspector.iife.js`(파일명·엔트리는 구현 시 확정 가능). `packages/cli/package.json`에 게시 메타데이터(`dependencies` 0 유지, `engines.node >=22.12`, 공개 게시 설정)를 반영.

### 6.4 release 파이프라인

- **명령(확정, D-04)**: `pnpm release <patch|minor|major|X.Y.Z>`; 현재 루트 `package.json:10-27`에 `release` 스크립트 없음 → 신규 추가.
- **단계 순서(확정)**:
  1. 전제 검사: git 작업 트리 clean, 브랜치 전제 검사(세부 브랜치 기준은 초안).
  2. 검증: `lint`·`typecheck`·`test`.
  3. 버전 계산·갱신: 루트 `package.json`·`VERSION`·`packages/cli/package.json`(`csspicker`) 버전 동기화, `CHANGELOG.md`(`CHANGELOG.md:1-5`, Keep a Changelog 형식) 갱신.
  4. 로컬 git commit + tag `v<version>`.
  5. `npm publish`(`packages/cli`의 `csspicker`, `public` latest 가정).
- **금지·중단 규칙(확정)**: `git push` 없음. `--dry-run` 지원(변경·commit·tag·publish 없음). 어느 단계든 실패 시 해당 단계에서 중단하고 자동 롤백하지 않는다.
- **초안**: `--dry-run`에서 검증 단계 실행 여부·출력 포맷, semver 인자 파싱 규칙, tag 주석 여부, 변경 로그 항목 포맷.

### 6.5 inspector.js 서빙·MCP 데이터 인터페이스

- **데몬 정적 서빙(확정, 현행 유지)**: `GET /inspector.js` → 200 JS(`Cache-Control: no-store`, `nosniff`)·403·503 `INSPECTOR_BUNDLE_NOT_FOUND`(`packages/daemon/src/routes/static-inspector.ts:46-73`). 기본 URL `http://127.0.0.1:49152/inspector.js`(`packages/shared/src/constants.ts:2-8`, `packages/cli/src/init.ts:6-15`), `CSSPICKER_INSPECTOR_BUNDLE` 환경 변수 우선(`packages/cli/src/daemon.ts:106-127`, `packages/daemon/src/config.ts:104`).
- **초안(extension 경로 제거 후 번들 해석)**: CLI tarball 내 `dist/inspector.iife.js`를 기본 해석하고, `CSSPICKER_INSPECTOR_BUNDLE`이 있으면 우선한다. 현재 `../../extension/dist/inspector.iife.js` 폴백(`packages/cli/src/daemon.ts:119,123`)과 `packages/daemon/src/routes/static-inspector.ts:11-13` 기본 경로는 extension 삭제에 맞게 교체한다.
- **프록시 경로(확정, 현행 유지)**: `/__csspicker/api`, `/__csspicker/inspector.js`, `/__csspicker/ws`(`packages/cli/src/proxy.ts:23-25`).
- **MCP 서버(확정)**: 서버명 `csspicker`(`packages/mcp-server/src/server.ts:9-17`), stdio transport(`packages/mcp-server/src/index.ts:1-21`). 버전은 패키지 버전(현재 `../package.json` 읽기 — 번들 후 버전 소스는 초안).
- **런타임 상태 파일(확정)**: `~/.csspicker/runtime.json`, 권한 `0600`; 페어링 토큰은 TTY 1회 출력만 허용.

## 7. 예외 · 엣지 케이스

- **비대화형 승인 누락**: TTY가 아닌 입력에서 `--yes` 없이 패치/복원 명령 실행 → 승인 실패로 중단, 파일 변경 0건.
- **`--dry-run`**: 변경 파일 요약만 출력하고 파일 패치·복원, 데몬 기동, git commit/tag, `npm publish`를 수행하지 않는다.
- **승인 거부(`n`)**: 어떤 파일도 변경하지 않고 종료한다.
- **환경 조건 위반**: dev URL 호스트가 `localhost`/`127.0.0.1`/`[::1]` 외이거나, `NODE_ENV=production`이거나, Vite 설정이 serve 대상이 아니면 중단한다. 강제 우회 플래그는 없다.
- **환경 조건 검사 범위**: `init`·`uninstall` 등 비-dev 경로에는 환경 조건 검사를 적용하지 않고 승인 요약만 적용한다(D-08).
- **이미 패치된 프로젝트(`init`/원스텝)**: `csspicker:init` 마커·`__csspickerDevInject`·`/inspector.js` 존재 시 기존 alreadyApplied 처리(`packages/cli/src/init.ts:29-130`)를 유지하고, 요약에서 변경 파일 없음/이미 적용됨을 표시한다. 미지원 형식은 기존 unsupported 처리에 따른다.
- **Vite 설정 미발견**: `VITE_CONFIG_NAMES=vite.config.{ts,js,mts,mjs}`에서 찾지 못하면 `findViteConfig`(`packages/cli/src/init.ts:141-149`) 결과에 따라 기존 오류/안내 흐름을 유지한다.
- **Vite 미설치·비 Vite 프로젝트**: `detectViteProject`(`packages/cli/src/vite-dev.ts:27-48`) 실패 시 generic dev 감지(`packages/cli/src/generic-dev.ts:34-80`, 우선순위 pnpm→yarn→bun→npm)로 폴백하고, 감지 실패 시 `csspicker dev -- <dev-command>` 경로를 사용자가 지정해야 한다(README 한계 명시).
- **`uninstall` 대상 없음**: `csspicker:init` 마커 블록/HTML 스니펫이 없으면 무변경 안내만 출력한다(D-10). 마커 밖 사용자 내용은 보존한다.
- **`uninstall`과 런타임 상태**: 데몬·`~/.csspicker/runtime.json`·페어링 토큰을 삭제·변경하지 않는다(D-10). 데몬 중지 방법만 문서에 안내한다.
- **inspector 번들 부재**: 패키지 빌드 시 `packages/cli/scripts/build.mjs:60-65`의 extension 번들 존재 검증(없으면 빌드 실패)은 extension 삭제 후 워크스페이스 내부 번들 생성 검증으로 대체한다. 데몬 런타임에서 번들 파일이 없으면 기존 503 `INSPECTOR_BUNDLE_NOT_FOUND`(`packages/daemon/src/routes/static-inspector.ts:46-73`)와 시작 배너 경고(`packages/daemon/src/startup-banner.ts:23`)를 유지한다.
- **MCP stdout 오염**: `npx csspicker mcp` 실행 중 로그가 stdout으로 출력되면 MCP 프로토콜이 깨지므로 로그는 stderr로만 출력한다.
- **npm publish 인증 실패(`ENEEDAUTH`)**: release의 `npm publish` 단계에서 중단되며, 자동 롤백이 없으므로 앞서 생성된 로컬 commit·tag가 남는다(D-04). 실제 게시는 인증된 환경에서만 수행한다.
- **`csspicker` 이름 충돌**: 레지스트리 이름 미사용(404)을 확인했으나, 게시 시점에 충돌·권한 오류가 나면 `npm publish` 단계에서 중단한다.
- **extension 참조 잔존**: E2E `global-setup.ts:13-15` 필수 산출물 검사, `scripts/verify-invariants.mjs` 스캔 디렉터리, `.oxlintrc.json` ignore/glob, `THIRD_PARTY_NOTICES.md`, `COMPONENTS.md`, `AGENTS.md:17`, `README.md`의 extension 참조를 모두 정리하지 않으면 빌드·린트·E2E가 실패한다.
- **과거 `docs/intent/` 이력**: `docs/intent/done/` 등의 extension 관련 이력 문서는 보존해야 하며(`scripts/verify-docs.mjs` 스코프는 `planned,active,hold` — `scripts/verify-docs.mjs:1-40`), 삭제·수정하지 않는다.
- **버전 드리프트**: 루트 `package.json`/`VERSION`/`packages/cli/package.json` 중 하나라도 불일치하면 release가 이를 감지·동기화해야 한다.
- **런타임 파일 권한**: `~/.csspicker/runtime.json`은 `0600`으로 생성되어야 하며, 셸 환경에 따라 파일 권한이 다르게 생성되지 않도록 기존 권한 처리(`packages/daemon/src/file-permissions.ts` 계열)를 유지한다.

## 8. 수용 기준 (AC-n)

| ID | 수용 기준 (검증 가능) | 연결 FR |
| :--- | :--- | :--- |
| AC-01 | `packages/extension` 디렉터리가 존재하지 않고, 루트 `build` 스크립트(`package.json:21`)에 `@csspicker/extension` 필터가 없으며, 실행 코드·설정·`scripts/`·`e2e/`·현행 문서(`README.md`, `AGENTS.md`, `THIRD_PARTY_NOTICES.md`, `COMPONENTS.md`)에 삭제된 extension 의존·경로가 0건이다(과거 `docs/intent/` 이력 제외). `pnpm build`가 성공한다. | FR-01 |
| AC-02 | `packages/cli/package.json`에 `dependencies`가 없거나 빈 객체이고, `pnpm --filter csspicker build` 후 `npm pack --dry-run` 산출물에 CLI `bin`, daemon 번들, MCP 서버 번들, `inspector.js` 번들이 포함된다. 클린 temp 디렉터리에서 tarball을 설치·압축 해제해 외부 패키지 설치 없이 `node dist/bin.js --version`이 동작한다. | FR-02 |
| AC-03 | 루트 `package.json`의 `version`, `VERSION:1` 값, `packages/cli/package.json`의 `version`, `npx csspicker --version` 출력이 모두 `0.1.185`로 일치한다(초기 상태 기준). | FR-03 |
| AC-04 | Vite serve 대상 fixture 프로젝트에서 `npx csspicker --yes --no-open`(또는 빌드된 동등 CLI) 1회 실행 시 vite.config에 `csspicker:init` 패치가 생성되고, 데몬과 dev 서버가 기동되며, `CSSPicker ready: <url>`·`CSSPicker script: http://127.0.0.1:<daemonPort>/inspector.js`가 출력되고, `--no-open`으로 브라우저가 열리지 않는다. `npx csspicker <경로>`도 동일하게 동작한다. | FR-04 |
| AC-05 | 패치·복원 경로(`npx csspicker`, `dev <경로>`, `init`, `uninstall`) 모두에서 실행 전 요약(대상 경로·변경 파일·감지 환경·조건 충족 여부)이 출력된다. TTY에서 `n` 입력 시 변경 0건, 비TTY에서 `--yes` 없이 실행 시 중단, `--dry-run` 시 변경 0건임을 단위 테스트로 확인한다. | FR-05 |
| AC-06 | dev URL 호스트가 `localhost`/`127.0.0.1`/`[::1]`이고 `NODE_ENV !== production`이며 Vite 설정이 serve 대상이면 통과하고, 각 조건을 하나씩 위반한 테스트에서 중단된다. CLI 도움말·인자 파서에 강제 우회 플래그가 없고, `init`/`uninstall`에는 환경 조건 검사가 적용되지 않는다. | FR-06 |
| AC-07 | 기존 dev 경로 테스트(`packages/cli/src/{vite-dev,generic-dev,proxy,html-inject}.test.ts`)가 통과하고, Vite 프로젝트는 in-process Vite 래퍼·`/__csspicker/*` 프록시·스크립트 주입으로, 비 Vite 프로젝트는 generic dev 감지(우선순위 pnpm→yarn→bun→npm) 및 `csspicker dev -- <dev-command>`로 동작한다. | FR-07 |
| AC-08 | `init --yes`로 패치한 프로젝트에 `uninstall --yes`를 실행하면 `csspicker:init` 마커 블록/HTML 스니펫만 제거되어 패치 전 파일 내용이 복원된다. clean 프로젝트에서 `uninstall`은 무변경 안내를 출력한다. `uninstall --dry-run`은 파일을 변경하지 않으며, `~/.csspicker` 런타임 파일·페어링 토큰은 변경되지 않는다. | FR-08 |
| AC-09 | `npx csspicker --help`가 `dev`, `init`, `uninstall`, `mcp`, `daemon`, `help` 및 `--version`/`-v`, `--no-open`, `--yes`, `--dry-run`, `dev -- <dev-command>`를 안내하고, 각 서브커맨드 인자 파싱 테스트와 `--version` 출력 테스트가 통과한다. 기존 `init --mode vite\|html`·`--dry-run` 동작이 유지된다. | FR-09, FR-13 |
| AC-10 | `npx csspicker mcp`(또는 동등 번들 실행)가 stdio MCP 핸드셰이크에 응답하고 서버명 `csspicker`·도구 목록을 반환하며, stdout에 로그가 섞이지 않는다. `packages/mcp-server/package.json`은 private를 유지하고 별도 공개 배포 설정이 없다. | FR-10 |
| AC-11 | `pnpm release patch --dry-run`은 검증을 수행하고 파일·git commit/tag·npm 게시를 변경하지 않는다. release 테스트에서 인자 오류 거부, dirty worktree 거부, 각 단계 실패 시 중단(자동 롤백·`git push` 미호출), commit + tag `v<version>` + `npm publish` 순서를 확인한다. | FR-11 |
| AC-12 | `README.md`에 npm 미배포 안내가 없고, `npx csspicker` 원스텝, 승인·환경 조건·`--yes`/`--dry-run`/`--no-open`, `npx csspicker uninstall`, `npx csspicker mcp`, `pnpm release <...>`, 대상 프로젝트 설치 0건·의존성 없음 안내가 포함되며, 레거시 Chrome Extension 설치 섹션(`README.md:266-303`)과 관련 링크·절차가 정리되어 있다. | FR-12 |
| AC-13 | `pnpm lint`, `pnpm typecheck`, `pnpm typecheck:e2e`, `pnpm test`, `pnpm test:scripts`, `pnpm build`가 모두 exit 0이다. `scripts/verify-invariants.test.mjs`·`scripts/verify-docs.test.mjs`·`scripts/verify-docs.mjs`가 통과한다. | FR-01, FR-13, NFR-05 |
| AC-14 | Tier 3 브라우저 E2E가 갱신된 스위트(extension 로드 제거·script 주입 모드)로 실행되어 콘솔 에러 0건·정상 렌더링을 확인한다(브라우저 도구 우선순위: `ego-browser` → `Aside MCP` → 프로젝트 E2E Playwright; 불가 시 사유 보고). | NFR-05 |
| AC-15 | 보안 불변 테스트·검토에서 페어링 토큰 비노출(TTY 1회 예외), `~/.csspicker/runtime.json` 권한 `0600`, 데몬 `127.0.0.1` 바인딩이 확인되고, `uninstall`이 런타임 파일·토큰을 건드리지 않는다. | NFR-03 |
| AC-16 | `THIRD_PARTY_NOTICES.md`, `docs/code-asset-index/COMPONENTS.md`, `e2e/README.md`, `AGENTS.md:17`의 현행 참조가 삭제·변경 구조와 일치하고, 과거 `docs/intent/` 이력 문서는 무변경이다. | NFR-06 |

## 9. 가정과 리스크

### 9.1 결정 반영 요약 (D-01 ~ D-13)

| 결정 | 내용 | 근거 | 폐기 대안 | 반영 |
| :--- | :--- | :--- | :--- | :--- |
| D-01 | npm 공개 단일 패키지 `csspicker` — 대상 프로젝트 별도 패키지 설치 0건, `npx csspicker` 실행. `csspicker` 이름 미사용 확인(404), 현재 npm 미인증 `ENEEDAUTH`로 실제 publish 시 로그인 필요. | 대상 프로젝트 설치 0건의 단일 진입점 | `@csspicker/*` 개별 공개 배포·대상 프로젝트 패키지 설치 | FR-02, §6.3 |
| D-02 | 런타임 `dependencies` 0건 번들(Node 내장 모듈만 사용), tarball에 `bin`·daemon·MCP·`inspector.js` 번들 자체 포함. | 외부 의존성 없는 원스텝 실행 | 외부 npm 런타임 의존성 설치 | FR-02, §6.3 |
| D-03 | 버전 SSOT 루트 `package.json`/`VERSION`(현재 `0.1.185`), `packages/cli`(`csspicker`, 현재 `0.1.0`) 버전 동기화. 내부 `@csspicker/*` private/workspace 유지. 첫 게시 `0.1.185`, `public` latest. | 루트 버전과 공개 패키지 버전 불일치 제거 | 패키지별 독립 버전 관리 | FR-03, §6.3 |
| D-04 | `pnpm release <patch\|minor\|major\|X.Y.Z>`: 검증(`lint`·`typecheck`·`test`) → 버전·CHANGELOG 갱신 → 로컬 git commit + tag `v<version>` → `npm publish`. git push 없음, `--dry-run`, clean worktree·브랜치 전제 검사, 실패 단계 중단, 자동 롤백 없음. | 수동·반자동 릴리스 절차 단순화와 안전한 실패 중단 | git push 자동 포함·실패 시 자동 롤백 | FR-11, §6.4 |
| D-05 | 원스텝 적용: `npx csspicker`(경로 생략 시 cwd) 1회로 vite.config 자동 패치·데몬 기동·dev 서버·브라우저 열기, `npx csspicker <경로>` 지원. | 1회 실행으로 전체 적용 | init·dev 수동 순차 실행 | FR-04 |
| D-06 | 실행 전 대상 경로·변경 파일·감지 환경·조건 충족 여부 요약, TTY `y/N`, 비대화형 `--yes` 필수. | 파일 변경 전 명시적 동의와 CI 안전성 | 승인 없는 자동 패치·비대화형 자동 승인 | FR-05, §6.2 |
| D-07 | dev URL 호스트 `localhost`/`127.0.0.1`/`[::1]`, `NODE_ENV !== production`, Vite 설정 serve 대상만 통과. 미충족 중단, 강제 우회 플래그 없음. | 프로덕션·비로컬 대상 오적용 방지 | 강제 우회 플래그 제공 | FR-06, §6.2 |
| D-08 | 파일 패치·복원 모든 경로(`npx csspicker`, `dev <경로>` 자동 패치, `init`, `uninstall`)에 변경 요약 + `y/N` 승인, 비대화형 `--yes`, `--dry-run` 통일. 환경 조건 검사는 dev 실행 경로에만. | 모든 파일 변경 경로의 일관된 승인·미리보기 | 명령별 승인 UX 혼용 | FR-05, FR-09, §6.1~§6.2 |
| D-09 | 기존 in-process Vite 래퍼 유지(대상 Vite 해석, `/__csspicker/*` 프록시, 스크립트 주입), 없으면 generic dev 감지·래핑. 비 Vite 대상은 `csspicker dev -- <dev-command>` 유지 및 README 한계 명시. | 기존 Vite·generic dev 동작 보존 | Vite 전용 제한 | FR-07 |
| D-10 | `npx csspicker uninstall`: `csspicker:init` 마커 블록/HTML 스니펫만 제거, 승인·`--dry-run`, clean 시 무변경 안내. 데몬·`~/.csspicker` 런타임·페어링 토큰 미정리, 데몬 중지 방법만 문서 안내. | 프로젝트 파일만 안전 원복·런타임 상태 보존 | uninstall 시 데몬·토큰까지 삭제 | FR-08 |
| D-11 | 단일 패키지 CLI에 `dev`·`init`·`uninstall`·`mcp`·내부/디버그 `daemon`·`--version`/`help` 포함. MCP 서버 `npx csspicker mcp` 통합(별도 `@csspicker/mcp-server` 공개 배포 없음). | 단일 패키지·단일 CLI 진입점 | MCP 서버 별도 공개 패키지·바이너리 | FR-09, FR-10, §6.1, §6.5 |
| D-12 | `packages/extension` 완전 삭제 — 패키지와 관련 빌드·스크립트·의존성·E2E·현행 문서 참조 제거, `inspector.js` 주입 방식만 유지(과거 `docs/intent/` 이력 보존). | Chrome Extension 의존성 제거 | Extension 병행 유지 | FR-01, AC-01 |
| D-13 | `README.md` 설치 내용 갱신 — npm 미배포 안내 제거, `npx csspicker` 원스텝, 승인·환경 조건·옵션, `uninstall`, `mcp`, `pnpm release`, 레거시 Extension 섹션/참조 정리, 설치 0건·의존성 없음 안내. | 실제 배포·설치 흐름과 문서 일치 | 기존 Chrome Extension 설치 안내 유지 | FR-12 |

### 9.2 가정

- 첫 게시 버전은 `0.1.185`, dist-tag는 `public` latest이며 `csspicker` 이름은 레지스트리에 미사용(404 확인)이라는 전제를 유지한다(D-01, D-03).
- 현재 환경은 npm 로그인 미인증(`ENEEDAUTH`)이므로 실제 `npm publish`는 인증 확보 후 수행한다. 구현·검증 단계에서는 `npm pack --dry-run`과 `pnpm release --dry-run` 및 모의 테스트로 검증한다.
- `packages/extension` 삭제 후에도 `inspector.js`(Shadow DOM 인스펙터 IIFE, 현재 `packages/extension/scripts/build-embed.mjs:8-17,56-92`가 React·Tailwind로 번들)를 생성할 소스·빌드 위치가 워크스페이스 내부에 필요하다. 이관 위치·형태(예: `packages/cli` 하위 embed 소스·빌드 편입, 또는 내부 비공개 패키지)는 D-02·D-12에서 파생된 **초안** 사안이며 `zAgent-code-planner`가 확정한다. React 등 인스펙터 UI 의존성이 계속 쓰이면 `THIRD_PARTY_NOTICES.md`는 실제 잔존 사용 기준으로 갱신한다.
- `CHANGELOG.md`는 Keep a Changelog 형식(`CHANGELOG.md:1-5`)을 유지하며 release가 최신 버전 항목을 추가한다.
- 내부 `@csspicker/daemon`·`@csspicker/mcp-server`·`@csspicker/shared`·`@csspicker/vite-plugin`은 private/workspace를 유지하고 공개 npm 게시 대상은 `packages/cli`(`csspicker`)뿐이다.

### 9.3 리스크 및 파급

- **패키지 의존 방향·계약 파급**: `packages/extension` 삭제로 `@csspicker/extension` 참조(`.oxlintrc.json:46,105`, `package.json:21`, CLI·daemon의 번들 경로)가 제거된다. `packages/shared` ← `daemon`·`mcp-server` 단방향과 shared 계약 재정의 금지 원칙은 유지해야 하며, shared 계약을 변경하면 daemon·mcp-server·cli에 파급된다.
- **번들 크기·런타임 누락 리스크**: CLI 번들은 `ssr.noExternal: true`로 ws 등 런타임 의존성을 번들하며 `bin.js >= 500KiB` 시 빌드 실패(`packages/cli/scripts/build.mjs:80-92`), inspector 번들도 500KiB 제한(`packages/extension/scripts/build-embed.mjs:8-17`). MCP 서버 번들·inspector 소스 이관이 추가되면서 크기 제한·번들 누락(외부 import 잔존)이 발생하면 런타임 실패로 이어진다. `packages/cli/package.json:16-23`의 devDependencies(vite·ws·워크스페이스 패키지)가 tarball에 포함되지 않도록 빌드 검증이 필요하다.
- **E2E·invariant 파손**: `e2e/global-setup.ts:13-15`가 extension 산출물(`extension/dist/inspector.iife.js`, `output/chrome-mv3/manifest.json`, `background.js`)을 필수로 검사하고, `scripts/verify-invariants.mjs:16-18,25-27,74-77`이 extension 디렉터리를 스캔하며, `scripts/verify-invariants.test.mjs:146-249`가 extension 경로를 전제로 한다. 동시 정리하지 않으면 테스트·린트가 즉시 실패한다.
- **문서·자산 인덱스 대량 참조**: `README.md`에 extension 언급이 다수(약 50개 구간), `docs/code-asset-index/COMPONENTS.md`는 653행이 `packages/extension`을 언급한다. `COMPONENTS.md` 재생성·수정 누락 시 자산 인덱스와 코드 불일치가 남는다.
- **보안 불변**: 페어링 토큰 로그·커밋 노출, `runtime.json` 권한 `0600` 누락, `127.0.0.1` 외 바인딩은 금지다. `uninstall`이 실수로 런타임 파일·토큰을 삭제하지 않도록 경계를 테스트로 고정해야 한다. MCP stdio에서 로그가 stdout으로 나가면 프로토콜이 깨진다.
- **npm publish 인증(`ENEEDAUTH`)·부분 릴리스**: release의 `npm publish` 단계는 인증 없이는 실패한다. 자동 롤백이 없으므로(D-04) publish 실패 시 로컬 commit·tag `v<version>`이 남아 수동 정리(`git reset`/`git tag -d` 등)가 필요하다. 또한 `csspicker` 이름 404는 조회 시점 사실이며 게시 시점 권한·이름 상태는 달라질 수 있다.
- **마커 기반 uninstall 정확성**: `csspicker:init` 마커 블록/HTML 스니펫만 제거해야 하며, 사용자가 마커 주변을 수동 편집한 경우 마커 밖 내용을 보존해야 한다. 라운드트립 테스트로 원문 복원을 확인한다.
- **과거 이력 문서 보존**: `docs/intent/` 이력 문서는 삭제·수정 금지이며 `scripts/verify-docs.mjs:1-40`은 `planned,active,hold`만 검사한다. 현행 문서 정리와 이력 보존 경계를 혼동하지 않는다.
- **스타일·타입 제약**: `erasableSyntaxOnly`·`verbatimModuleSyntax`·NodeNext `.js` 상대 경로·named export 규약 위반은 `pnpm typecheck`/`pnpm lint` 실패로 이어진다. UTF-8 No BOM·순수 LF를 유지한다.

### 9.4 인계 충실성 재독 대조표 (11범주)

| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조`의 `- 원 요구:` 3줄(출처 대화 요청 2026-12-16·grill 확정 1~13) | §1(원 요구·출처), §2 | §2 전제·§6 흐름, 작업 순서 | 기록·반영 |
| ② 문제·영향 | `## 문제`(의존성·복잡한 배포·README 불일치, 영향 사용자 3집단) | §1, §2 | §5 리스크·파급, §1 Tier | 기록·반영 |
| ③ 제안 결과 | `## 제안 결과`(extension 제거, `npx csspicker` 원스텝·CLI, `pnpm release`, README) | §4(FR-01~FR-12), §8(AC-01~AC-16) | §2(Steps), §3(T-01~T-08 매핑) | 기록·반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` 항목 전체 | §3(3.1~3.10 `경로:라인` 인용) | §2(각 Step 대상 파일), §4(검증 명령) | 기록·반영 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(AGENTS 규약, 의존 방향, 보안 불변, 정합 정리, 이력 보존, npm 인증, 버전 전제) | §5(NFR-01~NFR-08), §7(예외·엣지) | §4(검증 계획), §5(리스크) | 기록·반영 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `## 배경 · 결정 · 참조`의 `- D-01:`~`- D-13:`(각 근거·폐기 대안) | §9.1 결정 반영 요약 표, §4 FR 연결 | §5 리스크·파급, §2 Step 반영 | 기록·반영 |
| ⑦ 범위 밖·전제 | `## 배경 · 결정 · 참조`의 `- 범위 밖·전제:` | §2 Out-of-scope · 전제 | §5 리스크·파급 | 기록·반영 |
| ⑧ 용어·표기·선호·기각 접근 | `## 배경 · 결정 · 참조`의 `D-01`~`D-13` 각 결정의 폐기 대안(예: 개별 공개 배포·자동 push·강제 우회·자동 롤백·별도 MCP 공개·Extension 병행) | §6(확정/초안 인터페이스), §7(예외·금지 동작) | §5(기각 접근·리스크) | 기록·반영 |
| ⑨ 환경·재현 | `## 배경 · 결정 · 참조`의 `- 환경·재현:`(`/Users/dev-juhee/dev-Joy/CSSPicker`, Node `>=22.12`, pnpm `10.26.1`, 2026-12-16, `0.1.185`, HEAD `cb1e223`, `csspicker` 404·`ENEEDAUTH`) | §5(NFR-04), §9.2 가정·§9.3 리스크 | §2(검증 명령), §4(DoD 명령·환경) | 기록·반영 |
| ⑩ 미확정·가정 | `## 미해결 질문` 없음 · `## 제약`의 전제 | §9.2 가정, §10(미해결 질문 없음) | §5(리스크·가정) | 기록·반영 |
| ⑪ 다음 단계·인계 지시 | `## 배경 · 결정 · 참조`의 `- 인계 지시:`(spec/plan 작성 후 extension 삭제→단일 패키지→CLI/MCP→원스텝·승인·환경→uninstall→release→README 순) | §1(인계 방향), §9.4(모의 독해) | §2(Step 순서), §6(실행 흐름) | 기록·반영 |

- 대조 결과: 11범주 11/11 기록·반영, 누락 0건.
- ② `경로:라인` 재실존: `zAgent-researcher` 반환 사실 기준 ±0행 일치 확인(추가 추측 경로 없음).
- ③ 원문 보존: 수치(`0.1.185`, `10.26.1`, `>=22.12`, `49152`, `500 * 1024`), 명령(`npx csspicker`, `pnpm release`, `pnpm lint/typecheck/test/build`), `경로:라인`, `ENEEDAUTH`·404 원문 토큰 보존 확인.
- ④ 모의 독해: 새 세션이 `spec.md`·`plan.md`만으로 `packages/extension` 삭제 → `csspicker` 단일 패키지 → 원스텝·승인·환경 검사 → dev 경로 → uninstall → CLI/MCP → release → README 순으로 구현·검증할 수 있음.

## 10. 미해결 질문 (Open questions)
- 없음
