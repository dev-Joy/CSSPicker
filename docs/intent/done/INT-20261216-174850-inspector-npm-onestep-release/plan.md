# Plan: Chrome Extension 제거·inspector.js 주입 단일화 및 csspicker 단일 npm 패키지 원스텝 배포
- Intent: [INT-20261216-174850](intent.md) | Tier: 3 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T17:48:50+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

- **등급: Tier 3 (Strict)**.
- **근거**:
  - 전역 구조 변경: `packages/extension` 완전 삭제 및 루트 `build`·`.oxlintrc.json`·`.gitignore`·`scripts/verify-invariants*.mjs`·E2E·`THIRD_PARTY_NOTICES.md`·`docs/code-asset-index/COMPONENTS.md`·`AGENTS.md` 정합 정리.
  - 공개 배포 계약 변경: `packages/cli`(`csspicker`) 단일 npm 패키지화(tarball에 bin·daemon·MCP·`inspector.js` 번들 자체 포함, 런타임 `dependencies` 0건), 버전 SSOT(`0.1.185`) 동기화, 신규 `release` 스크립트(`scripts/`) 추가.
  - 다중 패키지·CLI 동작 변경: 원스텝 적용·승인 UX(`y/N`·`--yes`·`--dry-run`)·환경 조건 검사·`uninstall`·`mcp`·`daemon` 명령 신설, 기존 Vite/generic dev 경로 및 프록시·데몬 연동 보존.
  - 전역 검증 필요: 루트 전체 빌드·정적 분석·단위 테스트·E2E(브라우저) 및 `§A` `필수(하드)` 2-pass 정합성 검증.
- **파이프라인**: `zAgent-code-planner` 필수(설계·Step 확정, 특히 inspector embed 소스 이관 위치·MCP 번들 엔트리·release 세부) → `zAgent-code-implementer` → `zAgent-code-tester` Tier 3 전수 검증 → `zAgent-conformance-reviewer` 2-pass.
- **설계 생략 불가**: Tier 1 Fast-path 비적용.

## 2. 실행 순서 (Steps)

### S-01 — T-01: `packages/extension` 제거·`inspector.js` 주입 단일화 정합 정리
- **목표**: Chrome Extension 패키지를 삭제하고, `inspector.js` 번들 생성·참조를 워크스페이스 내부 단일 경로로 정리하며, 관련 설정·스크립트·문서·E2E·자산 인덱스의 잔존 참조를 제거한다.
- **대상 파일**:
  - 삭제: `packages/extension/**`(entrypoints 11·components 68·embed 19·lib 193파일·scripts 3·설정 4·테스트 125파일·`dist/inspector.iife.js`·`output/chrome-mv3/**`).
  - 루트: `package.json:21`(build 필터에서 `@csspicker/extension` 제거), `.gitignore:16,18`, `.oxlintrc.json:13,46,63,75-77,89-90,105,126`(extension 관련 ignore/glob/override 정리), `AGENTS.md:17`(의존 방향에서 `extension` 제거), `THIRD_PARTY_NOTICES.md:13-14,31-41`(실제 잔존 사용 기준 정리), `docs/code-asset-index/COMPONENTS.md`(extension 경로 제거·실제 자산 반영).
  - 스크립트: `scripts/verify-invariants.mjs:10-19,20-28,32-37,73-84`, `scripts/verify-invariants.test.mjs:146-249`.
  - CLI/데몬 참조: `packages/cli/scripts/build.mjs:12-16,60-78`(extension 번들 경로 제거·내부 번들 경로로 대체), `packages/cli/src/daemon.ts:106-127`(extension 폴백 제거), `packages/daemon/src/routes/static-inspector.ts:8-13`(기본 경로 교체), `packages/daemon/src/bin.ts:9,100-108` 필요 시 경로 갱신, `packages/daemon/src/startup-banner.ts:23` 문구 정합.
  - E2E: `e2e/global-setup.ts:7,13-15,52-74,102-107`, `e2e/support/paths.ts:12-21`, `e2e/fixtures/browser.ts:7,25-35,50-51,64`, `e2e/fixtures/stack.ts:68-69`, `e2e/support/extension.ts`, `e2e/support/ui.ts:4-8`, `e2e/support/build-freshness.ts:144`, `e2e/README.md:3-4,35-41,57-63,72-73,85-89,131,136`.
  - inspector 번들 빌드 이관(초안, `zAgent-code-planner` 확정): `packages/extension/embed/**` 및 `packages/extension/scripts/build-embed.mjs:8-17,56-92`의 Shadow DOM IIFE 빌드 기능을 워크스페이스 내부(예: `packages/cli` 하위 embed 소스·빌드)로 이관해 `inspector.iife.js`를 계속 생성한다. React·Tailwind 등 인스펙터 UI 의존성은 실제 사용처에 맞춰 devDependencies·`THIRD_PARTY_NOTICES.md`에 반영한다.
- **작업 내용**:
  1. `packages/extension` 디렉터리를 삭제한다.
  2. inspector embed 소스·빌드 기능을 내부 경로로 이관하고 `packages/cli` 빌드에서 `inspector.iife.js`를 생성하도록 연결한다(T-02 번들 통합과 연계).
  3. 루트 build·lint·invariant·E2E·문서·자산 인덱스의 extension 참조를 제거/갱신한다. 과거 `docs/intent/` 이력 문서는 건드리지 않는다.
  4. E2E를 extension 로드 없이 `inspector.js` 주입(script 모드) 기준으로 재구성하고, 불가한 Extension 전용 테스트는 제거·대체한다.
- **검증 명령**:
  - `rg -n "@csspicker/extension|packages/extension" package.json .oxlintrc.json .gitignore scripts packages e2e README.md AGENTS.md THIRD_PARTY_NOTICES.md docs/code-asset-index/COMPONENTS.md` → 삭제 대상 참조 0건(과거 `docs/intent/` 제외).
  - `node --test scripts/verify-invariants.test.mjs` → exit 0.
  - `pnpm lint` → exit 0.
- **롤백**: `git restore --staged --worktree . && git clean -fd packages/extension`(또는 S-01 커밋 revert)로 이전 상태 복원. 이력 문서는 변경 대상이 아니므로 영향 없음.

### S-02 — T-02: `csspicker` 단일 npm 패키지·버전 SSOT
- **목표**: `packages/cli`(`name: "csspicker"`)를 런타임 `dependencies` 0건의 자체 완결 tarball로 만들고, 루트 `package.json`/`VERSION` 기준 버전 SSOT를 동기화한다.
- **대상 파일**:
  - `packages/cli/package.json:2-9,11-15,16-23,24-26`(version `0.1.0` → `0.1.185` 동기화, `bin.csspicker`, `files: ["dist"]`, 게시 메타데이터, `engines.node >=22.12`, `dependencies` 0건 유지).
  - `packages/cli/scripts/build.mjs:12-16,60-92`(번들 엔트리: CLI `bin.js`·daemon `daemon.js`·MCP 번들·`inspector.iife.js` 생성, 크기 검사 갱신).
  - `packages/cli/src/cli.ts:31-41`(버전 읽기 경로 확인), `packages/mcp-server/src/server.ts:9-17`(MCP 버전 소스 확인), `packages/mcp-server/src/index.ts:1-21`(MCP 번들 엔트리), `packages/mcp-server/package.json:2-26`(private 유지).
  - 루트 `package.json:2-4,10-27`(버전 SSOT·build 스크립트 정합), `VERSION:1`(`0.1.185` 유지).
  - `packages/daemon/package.json:2-35`·`packages/shared/package.json:2-24`·`packages/vite-plugin/package.json:2-33`(private/workspace 유지 확인, 변경 없음 원칙).
- **작업 내용**:
  1. `packages/cli/package.json` version을 `0.1.185`로 동기화하고 `dependencies` 0건·`files: ["dist"]`·`engines.node >=22.12`를 확인한다(게시 설정은 초안: `publishConfig` 등은 planner 확정).
  2. `packages/cli/scripts/build.mjs`가 `dist/bin.js`·`dist/daemon.js`·MCP 서버 번들(`dist/mcp.js` 초안)·`dist/inspector.iife.js`를 모두 생성하고 `bin.js` shebang·`chmod 0o755`·크기 제한 검사를 수행하도록 확장한다. `ssr.noExternal: true`로 ws·zod·`@modelcontextprotocol/sdk` 등 런타임 의존성을 번들한다.
  3. `npm pack --dry-run`으로 tarball 구성물을 확인하고, 클린 temp 디렉터리에서 외부 설치 없이 실행됨을 확인한다.
- **검증 명령**:
  - `pnpm --filter csspicker build` → `dist/bin.js`, `dist/daemon.js`, `dist/mcp.js`, `dist/inspector.iife.js` 생성.
  - `npm pack --dry-run ./packages/cli` → 포함물 목록에 4개 번들 포함, 런타임 의존성 0건.
  - `node -e "const r=require('./package.json'),c=require('./packages/cli/package.json');console.log(r.version,c.version)"` 및 `cat VERSION` → 모두 `0.1.185`.
  - `pnpm typecheck` → exit 0.
- **롤백**: 소스·설정 변경은 `git revert`/`git checkout`으로 복원. 이 단계에서는 실제 `npm publish`를 수행하지 않는다.

### S-03 — T-03: 원스텝 적용·승인·환경 검사
- **목표**: `npx csspicker [<경로>]` 1회 실행으로 vite.config 자동 패치·데몬 기동·dev 서버·브라우저 열기까지 수행하고, 모든 패치 경로에 공통 승인 UX와 dev 경로 환경 조건 검사를 적용한다.
- **대상 파일**:
  - `packages/cli/src/args.ts:3-27,148-212`(명령/옵션 타입·파싱: `--yes`, `--dry-run`, `--no-open`, `<project-dir>`, `dev`·`init` 등).
  - `packages/cli/src/cli.ts:43-69,137-170,188-217,225-229,234-265`(도움말, projectDir 패치 흐름, dev 분기, ready/script 출력·브라우저 열기, 오류/exit 처리).
  - `packages/cli/src/init.ts:6-15,29-130,141-149,164-236`(Vite/HTML 패치를 승인·dry-run 흐름과 연결).
  - `packages/cli/src/bin.ts:1-23`(TTY 여부 `isTTY` 전달 확인).
  - 신규 모듈(초안 파일명): 승인 요약·`y/N` 프롬프트·비TTY `--yes` 검사·`--dry-run` 처리·환경 조건 검사(호스트 `localhost`/`127.0.0.1`/`[::1]`, `NODE_ENV !== production`, Vite serve 대상).
  - 테스트: `packages/cli/src/args.test.ts`, `packages/cli/src/cli.test.ts`, `packages/cli/src/init.test.ts`, 신규 승인·환경 검사 테스트.
- **작업 내용**:
  1. 기본 실행 `npx csspicker [<경로>]`에 vite.config 자동 패치(`patchViteConfigSource`/`runInit`)를 연결하고, 대상 프로젝트 dev 서버·데몬·브라우저 열기(`--no-open` 시 생략)를 통합한다.
  2. 승인 요약(대상 경로·변경 파일·감지 환경·조건 충족 여부)과 TTY `y/N`(거부 시 변경 0건), 비TTY `--yes` 필수, `--dry-run`을 구현한다. `dev <경로>` 자동 패치·`init`에도 동일 승인 모델을 적용한다.
  3. dev 실행 경로에서 환경 조건 3종을 검사하고 미충족 시 강제 우회 플래그 없이 중단한다. `init`·`uninstall`에는 환경 조건 검사를 적용하지 않는다.
- **검증 명령**:
  - `pnpm --filter csspicker test` → 승인·거부·dry-run·비TTY·환경 조건·원스텝 테스트 통과.
  - `pnpm --filter csspicker typecheck` → exit 0.
- **롤백**: `git revert` 대상 커밋. 승인·환경 검사는 파일 변경 전 단계이므로 실행 중 실패 시 대상 프로젝트 파일 변경 0건임을 테스트로 보장한다.

### S-04 — T-04: dev 서버 경로 유지
- **목표**: Vite in-process 래퍼·`/__csspicker/*` 프록시·스크립트 주입과 generic dev 감지·래핑, 비 Vite `dev -- <dev-command>` 경로를 보존하고, 패키지 번들 경로 해석을 extension 제거 구조에 맞춘다.
- **대상 파일**:
  - `packages/cli/src/vite-dev.ts:27-48,52-71,92-108,110-115,163-168`
  - `packages/cli/src/generic-dev.ts:34-80,183-207,268-305,323-330,463-466`
  - `packages/cli/src/html-inject.ts:1-23`, `packages/cli/src/proxy.ts:23-25,136,255`
  - `packages/cli/src/daemon.ts:81-104,106-127,221-250`(번들 해석: `./daemon.js`·`./inspector.iife.js` 우선, 환경 변수 우선, extension 경로 제거)
  - `packages/daemon/src/routes/static-inspector.ts:20-44,46-73`(번들 로더·503 경로 유지)
  - 테스트: `packages/cli/src/{vite-dev,generic-dev,proxy,daemon,html-inject}.test.ts`
- **작업 내용**:
  1. Vite 대상: 대상 프로젝트 Vite `createRequire(resolve('vite'))` → `createServer` in-process 래퍼, `csspicker:embed` 플러그인(`apply:'serve'`, `enforce:'pre'`, `transformIndexHtml`, `configureServer`), `/__csspicker/*` 프록시·스크립트 주입 유지.
  2. generic 대상: `scripts.dev`/`scripts.start` 감지(우선순위 pnpm→yarn→bun→npm), `PORT`/`HOST=127.0.0.1`/`BROWSER=none`, 기본 프론트 포트 `3000`, HTML 주입·WS 프록시 유지.
  3. 비 Vite 대상: `csspicker dev -- <dev-command>` 경로 유지.
  4. 데몬 번들·inspector 번들 경로를 확장자 없는 tarball local 번들(`./daemon.js`, `./inspector.iife.js`)과 `CSSPICKER_*_BUNDLE` 환경 변수 우선으로 동작하도록 정리한다.
- **검증 명령**:
  - `pnpm --filter csspicker test` → dev·generic·proxy·daemon·html-inject 테스트 통과.
  - `pnpm --filter daemon test` → static-inspector 관련 테스트 통과.
  - `pnpm --filter csspicker typecheck` → exit 0.
- **롤백**: `git revert` 대상 커밋. 기존 dev 동작은 테스트로 회귀 방지.

### S-05 — T-05: `npx csspicker uninstall`
- **목표**: `csspicker:init` 마커 블록/HTML 스니펫만 제거하는 원복 명령을 추가한다.
- **대상 파일**:
  - `packages/cli/src/args.ts:3-27,148-212`(`uninstall` 명령 파싱·`--dry-run`).
  - `packages/cli/src/cli.ts:43-69,234-265`(도움말·dispatch·exit).
  - `packages/cli/src/init.ts:6-15,29-130`(마커 상수·패치 형식에 대응하는 제거 함수 추가; `INIT_MARKER='csspicker:init'`, `<!-- csspicker:init -->` HTML 스니펫).
  - 테스트: `packages/cli/src/init.test.ts`, `packages/cli/src/args.test.ts`, 신규 uninstall 테스트.
- **작업 내용**:
  1. `uninstall` 명령이 대상 프로젝트의 Vite 설정/HTML에서 `csspicker:init` 마커 블록/HTML 스니펫만 제거하도록 구현한다. 마커 밖 사용자 내용은 보존한다.
  2. 공통 승인 요약·`y/N`·비TTY `--yes`·`--dry-run`을 적용하고, 제거 대상이 없으면 무변경을 안내한다.
  3. 데몬·`~/.csspicker` 런타임 파일·페어링 토큰은 정리하지 않는다. 데몬 중지 방법은 README(T-08)에 안내한다.
- **검증 명령**:
  - `pnpm --filter csspicker test` → patch→uninstall 라운드트립 원문 복원, clean 무변경, dry-run 무변경, 승인 거부 무변경 테스트 통과.
  - `pnpm --filter csspicker typecheck` → exit 0.
- **롤백**: `git revert` 대상 커밋. 파일 변경은 승인 후에만 발생한다.

### S-06 — T-06: CLI·MCP 통합
- **목표**: 단일 CLI에 `dev`·`init`·`uninstall`·`mcp`·`daemon`·`help`·`--version`을 통합하고, `npx csspicker mcp`로 stdio MCP 서버를 제공한다.
- **대상 파일**:
  - `packages/cli/src/args.ts:3-27,148-212`, `packages/cli/src/cli.ts:43-69,234-265`, `packages/cli/src/bin.ts:1-23`.
  - MCP 번들 엔트리(초안: `packages/mcp-server/src/index.ts:1-21`, `packages/mcp-server/src/server.ts:9-17,27-32`) 및 `packages/cli/scripts/build.mjs`(MCP 번들 포함).
  - `packages/cli/src/daemon.ts:81-104,221-250`(내부/디버그 `daemon` 명령 연결).
  - 테스트: `packages/cli/src/args.test.ts`, `packages/cli/src/cli.test.ts`, MCP stdio 핸드셰이크 테스트(초안 위치).
- **작업 내용**:
  1. `CliCommand` union에 `uninstall`·`mcp`·`daemon`을 추가하고 `--version`/`help`·`--no-open`·`--yes`·`--dry-run`·`dev -- <cmd>`를 일관 파싱한다.
  2. `mcp` 명령은 번들된 MCP 서버를 stdio transport로 기동한다. stdout은 MCP 프로토콜 전용, 로그는 stderr로 출력한다. `@csspicker/mcp-server`는 private 유지(별도 공개 배포 없음).
  3. `daemon` 명령은 번들된 daemon을 실행한다(내부/디버그용). `--help`를 전체 명령 기준으로 갱신한다.
- **검증 명령**:
  - `pnpm --filter csspicker test` → 서브커맨드 파싱·MCP stdio 핸드셰이크 테스트 통과.
  - `pnpm --filter csspicker build` → `dist/bin.js`·`dist/daemon.js`·`dist/mcp.js`·`dist/inspector.iife.js` 생성.
  - `node packages/cli/dist/bin.js --help` 및 `node packages/cli/dist/bin.js --version` 확인.
- **롤백**: `git revert` 대상 커밋. MCP 서버는 기존 `packages/mcp-server` 소스·테스트를 유지하므로 독립 복구 가능.

### S-07 — T-07: `pnpm release` 원커맨드 릴리스
- **목표**: `pnpm release <patch|minor|major|X.Y.Z>` 로컬 원커맨드 릴리스(검증 → 버전/CHANGELOG → 로컬 commit + tag → `npm publish`)를 구현한다.
- **대상 파일**:
  - 루트 `package.json:10-27`(`release` 스크립트 추가).
  - 신규 `scripts/release.mjs`(초안 파일명)·`scripts/release.test.mjs`(초안) — 현재 `scripts/`에 release 관련 스크립트 없음.
  - `packages/cli/package.json`(게시 패키지 메타데이터), `VERSION:1`, `CHANGELOG.md:1-5`.
- **작업 내용**:
  1. 인자 `<patch|minor|major|X.Y.Z>` 파싱·검증, `--dry-run` 지원.
  2. 전제 검사: git 작업 트리 clean, 브랜치 전제 검사(세부 기준 초안).
  3. 검증 단계: `pnpm lint`, `pnpm typecheck`, `pnpm test` 실행, 실패 시 즉시 중단.
  4. 버전 갱신: 루트 `package.json`·`VERSION`·`packages/cli/package.json` 버전 동기화, `CHANGELOG.md` 최신 버전 항목 추가.
  5. 로컬 git commit + tag `v<version>` 생성 후 `npm publish` 실행. `git push` 없음, 자동 롤백 없음, 실패 단계에서 중단.
- **검증 명령**:
  - `pnpm release patch --dry-run` → 검증 수행·파일/git/npm 상태 변경 0건 확인.
  - `node --test scripts/release.test.mjs` → 인자 검증·dirty worktree 거부·단계 실패 중단·`git push` 미호출·commit/tag/publish 순서 모의 테스트 통과.
  - `pnpm lint && pnpm typecheck && pnpm test` → exit 0.
  - 실제 `npm publish`는 npm 인증 환경에서만 수행한다(현재 `ENEEDAUTH`).
- **롤백**: 자동 롤백 없음(D-04). `npm publish` 실패 시 남은 로컬 commit·tag는 수동으로 `git reset --hard HEAD~1`·`git tag -d v<version>` 등으로 정리하고, `package.json`·`VERSION`·`CHANGELOG.md` 변경분은 git으로 복원한다.

### S-08 — T-08: `README.md` 최신 설치·사용·원복·MCP·릴리스 흐름 반영
- **목표**: `README.md`와 E2E 안내 문서를 최신 배포·설치 흐름에 맞게 갱신한다.
- **대상 파일**:
  - `README.md:3,5,7,18-117,118-146,147-159,160-304,305-324,325-369,370-433,434-444` — 특히 `:5` npm 미배포 안내 제거, `:18-117` 빠른 시작, `:147-159` 패키지 구성(extension 제거·단일 패키지), `:195-229` MCP 서버(`npx csspicker mcp`), `:266-303` 레거시 Chrome Extension 섹션 정리, `:325-369` 개발 명령, `:370-433` 문제 해결.
  - `e2e/README.md:3-4,35-41,57-63,72-73,85-89,131,136`(extension 빌드·설치 안내 제거, script 주입 모드 기준).
- **작업 내용**:
  1. npm 미배포 안내를 제거하고 `npx csspicker` 원스텝 설치·실행, 승인 요약·`y/N`·`--yes`·`--dry-run`·`--no-open`, 환경 조건(`localhost`/`127.0.0.1`/`[::1]`, `NODE_ENV !== production`, Vite serve 대상)을 기재한다.
  2. `npx csspicker uninstall` 원복, 데몬 중지 방법(런타임 파일·토큰은 정리하지 않는다는 설명 포함), `npx csspicker mcp` 설정, `pnpm release <patch|minor|major|X.Y.Z>` 릴리스 절차를 기재한다.
  3. 레거시 Chrome Extension 섹션(`README.md:266-303`)과 관련 참조를 정리하고, 대상 프로젝트 설치 0건·의존성 없음, dev 경로 유지 범위(Vite in-process 래퍼·generic dev·비 Vite `dev -- <dev-command>` 한계)를 기재한다.
- **검증 명령**:
  - `rg -n "npm 미배포|Chrome Extension|packages/extension|@csspicker/extension" README.md e2e/README.md` → 레거시 설치·참조 0건(이력·삭제 안내 문구 제외).
  - `rg -n "npx csspicker|--yes|--dry-run|--no-open|uninstall|npx csspicker mcp|pnpm release" README.md` → 필수 흐름 모두 존재.
  - `pnpm lint` → exit 0.
- **롤백**: `git revert` 대상 커밋(문서 변경만).

## 3. Intent 태스크 매핑

| Intent 태스크 | Plan Step | 핵심 산출물 | 완료 판정 |
| :--- | :--- | :--- | :--- |
| T-01 `packages/extension` 완전 삭제 및 `inspector.js` 주입 단일화 — 빌드·스크립트·의존성·E2E·invariant·lint 설정·`THIRD_PARTY_NOTICES.md`·`docs/code-asset-index/COMPONENTS.md` 정합 정리 | S-01 | extension 삭제, 내부 inspector embed 빌드 이관, 루트 설정·invariants·E2E·문서·자산 인덱스 정리 | AC-01, AC-13, AC-16 통과 |
| T-02 `csspicker` 단일 npm 패키지 구성 — `bin`·daemon·MCP·`inspector.js` tarball 자체 포함, `dependencies` 0건(Node 내장 모듈만 사용), 루트 `package.json`/`VERSION` `0.1.185` 버전 SSOT와 `packages/cli` 버전 동기화 | S-02 | 단일 패키지 빌드·tarball, 버전 SSOT 동기화 | AC-02, AC-03 통과 |
| T-03 원스텝 적용·승인·환경 검사 — `npx csspicker`/`npx csspicker <경로>`, vite.config 자동 패치·데몬 기동·dev 서버·브라우저 열기, `y/N` 승인·`--yes`·`--dry-run`, dev URL `localhost`/`127.0.0.1`/`[::1]`·`NODE_ENV !== production`·Vite serve 조건 검사 | S-03 | 원스텝 실행·공통 승인 UX·환경 조건 검사 | AC-04, AC-05, AC-06 통과 |
| T-04 dev 서버 경로 유지 — in-process Vite 래퍼·`/__csspicker/*` 프록시·스크립트 주입 유지, generic dev 감지·래핑 및 비 Vite 대상 `csspicker dev -- <dev-command>`·README 한계 명시 | S-04 | dev 경로·번들 해석 정합 | AC-07 통과 |
| T-05 `npx csspicker uninstall` — `csspicker:init` 마커 블록/HTML 스니펫만 제거, 승인·`--dry-run`·무변경 안내, 데몬·`~/.csspicker` 런타임 파일·페어링 토큰 미정리 및 데몬 중지 방법 문서화 | S-05 | uninstall 명령·원복 테스트 | AC-08 통과 |
| T-06 CLI·MCP 통합 — `dev`·`init`·`uninstall`·`mcp`·`daemon`·`--version`/`help` 단일 CLI, `npx csspicker mcp` stdio 통합(별도 `@csspicker/mcp-server` npm 배포 없음) | S-06 | CLI 명령 통합·MCP stdio 번들 | AC-09, AC-10 통과 |
| T-07 `pnpm release <patch\|minor\|major\|X.Y.Z>` 원커맨드 릴리스 — `lint`·`typecheck`·`test` 검증, 버전·CHANGELOG 갱신, 로컬 git commit + tag(`v<version>`), `npm publish`, `--dry-run`, clean worktree·브랜치 전제 검사, 단계별 중단, 자동 롤백·git push 없음 | S-07 | release 스크립트·테스트 | AC-11 통과 |
| T-08 `README.md` 설치·사용·원복·MCP·릴리스 최신 흐름 반영 — npm 미배포 안내 제거, `npx csspicker` 원스텝, 승인·환경 조건·`--yes`/`--dry-run`/`--no-open`, `npx csspicker uninstall`, `npx csspicker mcp`, `pnpm release <...>`, 레거시 Chrome Extension 섹션/참조 정리, 대상 프로젝트 설치 0건·의존성 없음 안내 | S-08 | README·e2e README 갱신 | AC-12 통과 |

- 모든 intent 태스크 T-01~T-08이 S-01~S-08에 1:1 매핑됨(누락 0건).
- `intent.md`는 수정하지 않으며, `spec.md`·`plan.md` 작성은 상태 전이가 아니므로 `docs/intent/INDEX.md` 재작성 대상이 아니다.

## 4. 검증 계획 (DoD)

- 게이트: 필수(하드) / 근거: ② scripts/·config/·packages 배포 계약 자산 실질 변경 + ① Tier 3 / 방식: 2-pass
- **게이트 등급**: `필수(하드)` (`~/.zAgentSet/prompts/AGENTS.md §A` 3호: ① Tier 3, ② `[배포·계약 자산 경로]` 실질 변경—`scripts/` 신규 release 스크립트·`packages/*` 단일 패키지 빌드/번들·CLI 계약 변경·루트 실행 스크립트). `zAgent-code-tester` 이후 `zAgent-conformance-reviewer` 2-pass(1차 순방향 → 2차 반증 전용·1차 리포트 입력 배제) `PASS` 또는 비차단 근거가 있는 `PASS_WITH_NOTES`만 완료 인정.
- **검증 순서·명령**:
  1. 정적 분석·린트: `pnpm lint` (`oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`), `pnpm typecheck`, `pnpm typecheck:e2e`.
  2. 스크립트 테스트: `pnpm test:scripts` (`node --test scripts/verify-invariants.test.mjs && node --test scripts/verify-docs.test.mjs`, release 테스트 포함 시 갱신).
  3. 단위·통합 테스트: `pnpm test` (`pnpm -r test`).
  4. 전체 빌드: `pnpm build` (`shared` → `daemon` → `mcp-server` → `vite-plugin` → `csspicker`; extension 필터 제거 상태).
  5. 패키징 검증: `npm pack --dry-run ./packages/cli` 포함물(`dist/bin.js`, `dist/daemon.js`, `dist/mcp.js`, `dist/inspector.iife.js`)·런타임 의존성 0건·클린 temp 설치 실행 확인.
  6. CLI 동작 검증: `node packages/cli/dist/bin.js --help`, `--version`, 원스텝(`--yes --dry-run`/fixture), `init`, `uninstall`, `mcp` stdio 핸드셰이크.
  7. 브라우저·E2E 검증(Tier 3): `pnpm e2e:setup`(필요 시) → `pnpm build` → `pnpm test:e2e:core` → `pnpm test:e2e`. 브라우저 도구 우선순위 `ego-browser` → `Aside MCP` → 프로젝트 E2E(Playwright); 모두 불가 시 사유 보고. 콘솔 에러 0건·정상 렌더링 확인.
  8. 릴리스 검증: `pnpm release patch --dry-run`으로 무변경 확인 및 release 모의 테스트 통과. 실제 `npm publish`는 npm 인증 환경에서만 수행(현재 `ENEEDAUTH`).
- **DoD 체크리스트**:
  - [ ] AC-01~AC-16 모두 통과(증거: 명령·종료 코드·테스트 결과).
  - [ ] `spec.md` 10/10 섹션·`plan.md` 6/6 섹션 규격 및 `Intent updated_at` 일치(`2026-12-16T17:48:50+09:00`).
  - [ ] `.bak` 0건, `intent.md` 무변경, UTF-8 No BOM·순수 LF 확인.
  - [ ] `§A` 2-pass `zAgent-conformance-reviewer` `PASS` 또는 `PASS_WITH_NOTES`.
  - [ ] 보안 불변(토큰 비노출, `runtime.json` `0600`, `127.0.0.1` 바인딩, `uninstall` 런타임 미정리) 확인.
  - [ ] 과거 `docs/intent/` 이력 문서 무변경 확인.
  - [ ] 실제 `npm publish` 미수행(인증 필요) — 수행하지 않은 경우 완료 보고에 사유 기록.

## 5. 리스크 · 파급

- **패키지 의존 방향·shared 계약**: `packages/extension` 삭제 후 의존 방향은 `packages/shared` ← `daemon`·`mcp-server`(+`cli` 빌드 시 번들)로 유지한다(`AGENTS.md:17-19`). shared 계약 타입을 재정의하지 않고 `@csspicker/shared`에서 import한다. shared 계약 변경은 daemon·mcp-server·cli에 파급되므로 이번 범위에서는 불필요한 계약 변경을 하지 않는다. `mcp-server`는 데몬과 HTTP로만 통신한다.
- **번들 크기·런타임 의존성 누락**: `packages/cli`는 런타임 `dependencies` 0건이어야 하므로 ws·zod·`@modelcontextprotocol/sdk`·inspector UI 의존성이 모두 빌드 번들에 포함돼야 한다. `packages/cli/scripts/build.mjs:16,88-92`의 `bin.js` 500KiB 제한과 inspector 500KiB 제한(`packages/extension/scripts/build-embed.mjs:8-17`)을 초과하거나 externals가 남으면 빌드·런타임 실패. `npm pack`·클린 temp 실행으로 검증한다.
- **inspector 소스 이관(초안) 리스크**: `packages/extension` 삭제 시 `embed/` 19파일과 `scripts/build-embed.mjs`의 React 기반 Shadow DOM IIFE 빌드를 어디로 이관할지가 핵심 설계 사안이다. 이관 누락 시 `inspector.iife.js` 생성 불가로 CLI 빌드(`packages/cli/scripts/build.mjs:61-65`)와 데몬 `GET /inspector.js`(503 `INSPECTOR_BUNDLE_NOT_FOUND`)가 실패한다. `zAgent-code-planner`가 이관 위치·의존성·`THIRD_PARTY_NOTICES.md` 반영을 확정한다.
- **E2E·invariant 파손**: `e2e/global-setup.ts:13-15`의 extension 산출물 필수 검사, `e2e/support/paths.ts:12-21`의 extension 경로, `scripts/verify-invariants.mjs:16-18,25-27,74-77`과 `scripts/verify-invariants.test.mjs:146-249`의 extension 스캔이 삭제와 동시에 정리되지 않으면 `pnpm lint`·E2E가 즉시 실패한다. E2E는 extension 로드 없이 `inspector.js` 주입 모드로 재편한다.
- **대량 문서·자산 참조**: `README.md`의 다수 extension 언급, `docs/code-asset-index/COMPONENTS.md` 653행, `AGENTS.md:17`, `THIRD_PARTY_NOTICES.md:13-14,31-41`이 남으면 문서 불일치·린트 실패. 컴포넌트 인덱스는 extension 삭제 후 실제 자산 기준으로 갱신한다.
- **보안 불변**: 페어링 토큰 로그·stdout·커밋 노출 금지(대화형 TTY 1회 출력만 예외), `~/.csspicker/runtime.json` `0600`, 데몬 `127.0.0.1` 바인딩(`AGENTS.md:22`). `uninstall`이 실수로 런타임 파일·토큰을 삭제하지 않도록 테스트로 고정한다. MCP stdio에서 로그가 stdout으로 출력되면 프로토콜이 깨지므로 stderr만 사용한다.
- **npm publish `ENEEDAUTH`·부분 릴리스**: 현재 환경은 npm 미인증(`ENEEDAUTH`)이며 `csspicker` 이름 미사용(404)은 확인된 전제다. 실제 게시는 인증 환경에서만 가능하고, release는 자동 롤백·`git push`가 없으므로 publish 실패 시 로컬 commit·tag `v<version>`이 남는다(수동 복구 필요). 검증 단계에서는 `--dry-run`·모의 테스트로만 확인한다.
- **승인·환경 검사 오작동**: 승인 거부·비TTY `--yes` 누락·`--dry-run`에서 파일이 변경되면 안 되며, 환경 조건(호스트·`NODE_ENV`·Vite serve) 미충족 시 강제 우회 없이 중단해야 한다. `init`/`uninstall`에는 환경 조건 검사를 적용하지 않고 승인만 적용한다.
- **마커 기반 원복 정확성**: `uninstall`은 `csspicker:init` 마커 블록/HTML 스니펫만 제거하고 마커 밖 사용자 편집을 보존해야 한다. patch→uninstall 라운드트립 테스트로 확인한다.
- **과거 이력 문서 보존**: `docs/intent/`의 기존 이력 문서(extension 언급 포함)는 삭제·수정 금지이며, `scripts/verify-docs.mjs:1-40`은 `planned,active,hold`만 검사한다.
- **스타일·타입 제약**: `tsconfig.base.json:1-14`의 `erasableSyntaxOnly`·`verbatimModuleSyntax`, NodeNext `.js` 상대 경로, named export, UTF-8 No BOM·순수 LF를 위반하면 `pnpm typecheck`/`pnpm lint`가 실패한다.
- **환경 전제**: 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`, Node `>=22.12`, pnpm `10.26.1`, 날짜 2026-12-16, 루트 버전 `0.1.185`, 인계 시 HEAD `cb1e223`(researcher 기준 HEAD `8830ac9`, 상위 `cb1e223`).

## 6. 실행 흐름

```mermaid
flowchart TD
  A["intent.md INT-20261216-174850 (planned)"] --> B{"Spec/Plan Gate<br/>spec.md 10섹션 · plan.md 6섹션 · updated_at 일치"}
  B -->|통과 후 사용자 구현 지시| C["S-01 / T-01<br/>packages/extension 삭제 · inspector.js 정합"]
  C --> D["S-02 / T-02<br/>csspicker 단일 npm 패키지 · 버전 SSOT"]
  D --> E["S-03 / T-03<br/>원스텝 적용 · 승인 · 환경 검사"]
  E --> F["S-04 / T-04<br/>dev 경로 유지 (Vite 래퍼 · generic · dev --)"]
  F --> G["S-05 / T-05<br/>npx csspicker uninstall"]
  G --> H["S-06 / T-06<br/>CLI · MCP 통합 (npx csspicker mcp)"]
  H --> I["S-07 / T-07<br/>pnpm release 원커맨드"]
  I --> J["S-08 / T-08<br/>README · e2e README 최신화"]
  J --> K["Tier 3 검증<br/>pnpm lint · typecheck · test · test:scripts · build<br/>npm pack 검증 · E2E 브라우저"]
  K --> L{"§A 필수(하드)<br/>zAgent-conformance-reviewer 2-pass"}
  L -->|PASS / PASS_WITH_NOTES| M["완료 보고 · result.md 작성 · done 전이"]
  L -->|FAIL| N["수정 루프 (zAgent-code-implementer ↔ zAgent-code-tester, 최대 3회)"]
  N --> K
```
