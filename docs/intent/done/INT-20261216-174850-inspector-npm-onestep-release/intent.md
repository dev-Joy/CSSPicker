---
id: INT-20261216-174850
title: Chrome Extension 제거·inspector.js 주입 단일화 및 csspicker 단일 npm 패키지 원스텝 배포
status: done
priority: P2
created: 2026-12-16
updated: 2026-12-16
updated_at: 2026-12-16T17:48:50+09:00
---

# Intent: Chrome Extension 제거·inspector.js 주입 단일화 및 csspicker 단일 npm 패키지 원스텝 배포

## 문제 (Problem)
- 현재 CSSPicker는 Chrome Extension 설치·빌드·브라우저 확장 의존성이 있어 대상 프로젝트에서 의존성 없이 바로 사용하기 어렵다.
- 배포 절차가 복잡해 배포를 1번에 진행하기 어렵고, `README.md` 설치 안내도 npm 미배포 안내와 레거시 Chrome Extension 절차 중심이라 최신 흐름과 불일치한다.
- 영향: CSSPicker를 도입하려는 대상 프로젝트 사용자, 브라우저 확장 없이 `inspector.js` 주입만으로 사용하려는 사용자, npm 패키지·릴리스를 운영하는 메인테이너.

## 제안 결과 (Proposed outcome)
- Chrome Extension(`packages/extension`)이 완전히 제거되고 `inspector.js` 주입 방식만 남는다.
- 대상 프로젝트에서 `npx csspicker` 1회 실행으로 vite.config 자동 패치·데몬 기동·dev 서버·브라우저 열기까지 승인·환경 검사와 함께 진행되며, `npx csspicker <경로>`·`npx csspicker uninstall`·`npx csspicker mcp`가 단일 CLI로 동작한다.
- `pnpm release <patch|minor|major|X.Y.Z>` 원커맨드로 검증·버전/CHANGELOG 갱신·로컬 git commit + tag(`v<version>`)·`npm publish`까지 수행되고(자동 git push 없음), `README.md`가 최신 설치·원복·MCP·릴리스 흐름을 안내한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 대상 프로젝트 개발자, MCP 서버 사용자, CSSPicker 메인테이너.
- 시스템: 루트 `package.json`·`VERSION`·빌드 스크립트, `packages/cli`, `packages/daemon`, `packages/mcp-server`, `packages/extension`(삭제 대상), `scripts/verify-invariants.mjs`·`scripts/verify-invariants.test.mjs`, `.oxlintrc.json`, `e2e/**`, `README.md`, `THIRD_PARTY_NOTICES.md`, `docs/code-asset-index/COMPONENTS.md`, `.gitignore`.
- 참조: `package.json:2-4` — 루트 `version: "0.1.185"`, `private: true`.
- 참조: `VERSION:1` — `0.1.185`.
- 참조: `package.json:6` — `packageManager: "pnpm@10.26.1"`.
- 참조: `package.json:7-9` — `engines.node: ">=22.12"`.
- 참조: `package.json:11-12` — `"daemon": "node scripts/daemon.mjs"`, `"csspicker": "node packages/cli/dist/bin.js"`.
- 참조: `package.json:21` — `build`가 `shared → extension → daemon → mcp-server → vite-plugin → csspicker` 순 필터 빌드.
- 참조: `package.json:10-27` — 릴리스 스크립트 없음.
- 참조: `packages/cli/package.json:2-9` — `name: "csspicker"`, `version: "0.1.0"`, `bin.csspicker: "./dist/bin.js"`, `files: ["dist"]`.
- 참조: `packages/cli/package.json:16-23` — devDependencies에 `vite ^8.4.1`, `ws`, 워크스페이스 패키지.
- 참조: `packages/cli/scripts/build.mjs:6-16` — `extensionBundle = packages/extension/dist/inspector.iife.js`, `SIZE_LIMIT_BYTES = 500 * 1024`.
- 참조: `packages/cli/scripts/build.mjs:60-78` — `bin.js`·`daemon.js`·`inspector.iife.js` 생성/복사.
- 참조: `packages/cli/src/args.ts:3-27,148-212` — 현재 명령 `dev`/`init`/`help`/`version`, `--dry-run`, `--mode vite|html`, `onboardingScript` 처리.
- 참조: `packages/cli/src/cli.ts:43-69` — `formatHelp`.
- 참조: `packages/cli/src/cli.ts:137-170` — `<project-dir>` 시 `findViteConfig`→`patchViteConfigSource`→`runInit({ dryRun: false, mode: 'vite' })`.
- 참조: `packages/cli/src/cli.ts:188-217` — custom dev 명령/generic vs `startViteDev` 분기.
- 참조: `packages/cli/src/cli.ts:225-229` — `CSSPicker ready`/`CSSPicker script` 출력 후 `openBrowserFn(handle.url)`.
- 참조: `packages/cli/src/init.ts:6-15` — `INIT_MARKER = 'csspicker:init'`, Vite config 후보 `vite.config.{ts,js,mts,mjs}`, `directScriptUrl() = http://127.0.0.1:${DEFAULT_PORT}/inspector.js`.
- 참조: `packages/cli/src/init.ts:29-130` — Vite/HTML 패치 및 마커.
- 참조: `packages/cli/src/init.ts:164-236` — `dryRun`/`runInit`.
- 참조: `packages/cli/src/vite-dev.ts:27-48` — `detectViteProject`.
- 참조: `packages/cli/src/vite-dev.ts:52-71` — 대상 `createRequire(join(cwd, 'package.json')).resolve('vite')` 후 `createServer`.
- 참조: `packages/cli/src/vite-dev.ts:92-108` — `csspicker:embed` 플러그인(`apply: 'serve'`, `enforce: 'pre'`, `transformIndexHtml`, `configureServer`).
- 참조: `packages/cli/src/vite-dev.ts:110-115` — `createServer` 인라인 설정.
- 참조: `packages/cli/src/vite-dev.ts:163-168` — `http://localhost:${actualPort}/`.
- 참조: `packages/cli/src/html-inject.ts:1-22` — 주입 태그 `<script src="/__csspicker/inspector.js" defer></script>` 및 루프백 `/inspector.js` 태그 제거.
- 참조: `packages/cli/src/generic-dev.ts:34-80` — generic dev 스크립트 감지.
- 참조: `packages/cli/src/generic-dev.ts:183-220` — 프론트 기본 포트 `3000`, `PORT`/`HOST=127.0.0.1`/`BROWSER=none`.
- 참조: `packages/cli/src/generic-dev.ts:268-305` — HTML 응답 주입.
- 참조: `packages/cli/src/generic-dev.ts:323-330` — same-origin/WS 프록시.
- 참조: `packages/cli/src/daemon.ts:81-127` — `resolveDaemonBundlePath`/`resolveInspectorBundlePath`가 `../../daemon/dist/bin.js`, `../../extension/dist/inspector.iife.js` 폴백 탐색.
- 참조: `packages/cli/src/daemon.ts:221-250` — `ensureDaemon` detached spawn(`CSSPICKER_PORT`/`CSSPICKER_INSPECTOR_BUNDLE`).
- 참조: `packages/mcp-server/package.json:2-10` — `name: "@csspicker/mcp-server"`, `version: "0.1.0"`, `private: true`, `bin: { "csspicker-mcp": "./dist/index.js" }`.
- 참조: `packages/mcp-server/package.json:17-22` — dependencies `@csspicker/shared`, `@modelcontextprotocol/sdk`, `zod`.
- 참조: `packages/mcp-server/src/index.ts:1-21` — stdio 진입점(`StdioServerTransport`).
- 참조: `packages/mcp-server/src/server.ts:8-17` — `MCP_SERVER_NAME = 'csspicker'`, 버전은 `../package.json`에서 읽음.
- 참조: Extension 삭제 영향 — `package.json:21`, `packages/cli/scripts/build.mjs:13,61-65,78`, `packages/cli/src/daemon.ts:119,123`, `packages/daemon/src/routes/static-inspector.ts:11-13`, `packages/daemon/src/bin.ts:9`, `scripts/verify-invariants.mjs:16-27,74-84`, `scripts/verify-invariants.test.mjs:150-243`, `.oxlintrc.json:13,46,63,75-77,89-90,105,126`, `e2e/global-setup.ts:7-15,52-74,102-107`, `e2e/support/paths.ts:12-21`, `e2e/fixtures/browser.ts:7,25-35,50-51`, `e2e/fixtures/stack.ts:68`, `e2e/README.md:19,27,39,57-63,72-73,86-89,112,136`, `README.md:3,13,16,125,154,158,177,266-303,318,346,357-359,392-416,437,440,442`, `THIRD_PARTY_NOTICES.md:13-14,31-41`, `docs/code-asset-index/COMPONENTS.md:5,28-`, `.gitignore:16,18`.
- 참조: README 설치/배포 섹션 — `README.md:3` 스크립트 모드 설명, `README.md:5` npm 미배포 안내, `README.md:7` `## 1. 요구사항`, `README.md:18-117` `## 2. 빠른 시작`(`### 2.1` 20-47, `### 2.2` 49-99, `### 2.3` 100-105, `### 2.4` 106-117), `README.md:118-146` `## 3. 동작 구조`, `README.md:147-159` `## 4. 패키지 구성`, `README.md:160-304` `## 5. 사용법`(`### 5.3 MCP 서버` 195-229, `### 5.5 레거시: Chrome Extension` 266-303), `README.md:305-324` `## 6. 현재 구현 범위`, `README.md:325-369` `## 7. 개발`, `README.md:370-433` `## 8. 문제 해결`, `README.md:434-444` `## 9. 보안`.
- 참조: `docs/intent/INDEX.md:1-8` — planned 8 / active 1 / hold 3 / done 63 / cancel 2 / 합계 77 (git status상 INDEX.md와 active intent 3파일은 기존 수정 상태 — 기존 active 파일 내용은 건드리지 말고 스캔 결과만 INDEX에 반영).
- 참조: `AGENTS.md:11` — Surgical Changes.
- 참조: `AGENTS.md:13` — Spec/Plan Gate.
- 참조: `AGENTS.md:17-19` — 패키지 의존 방향·공유 계약·TS 제약.
- 참조: `AGENTS.md:22` — 보안 불변 규칙(토큰 비노출, `runtime.json` `0600`, `127.0.0.1` 바인딩).

## 제약 (Constraints)
- `AGENTS.md` 규약(UTF-8 No BOM·순수 LF, named export, NodeNext `.js` 상대 경로, `import type`, `enum`/`namespace` 대신 `as const`)을 준수한다.
- `packages/shared` ← `daemon`·`mcp-server`·`extension` 단방향 의존 방향을 지키고 extension 삭제 후에도 `packages/shared` 계약을 재정의하지 않는다.
- 보안 불변: 페어링 토큰을 로그·stdout·커밋에 남기지 않으며 `~/.csspicker/runtime.json`은 권한 `0600`으로 생성하고 데몬은 `127.0.0.1`에만 바인딩한다. `uninstall`은 데몬·`~/.csspicker` 런타임 파일·페어링 토큰을 정리하지 않는다.
- `packages/extension` 완전 삭제에 따라 관련 E2E·invariant·lint 설정·`THIRD_PARTY_NOTICES.md`·`docs/code-asset-index/COMPONENTS.md`도 정합 정리 필요.
- 과거 `docs/intent/` 이력 문서는 삭제·수정하지 않는다.
- 실제 `npm publish` 시점에는 npm 로그인 인증이 필요하다(현재 환경 npm 로그인 미인증 `ENEEDAUTH`). `csspicker` 레지스트리 이름 미사용 확인(404)은 확인된 전제다.
- 첫 게시 버전은 `0.1.185` 가정, `public` latest. 내부 `@csspicker/*` 워크스페이스 패키지는 private/workspace 유지.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 현재 CSSPicker를 크롬 확장(Chrome Extension) 방식에서 `inspector.js`를 주입하는 방식으로 변경해 의존성 없이 사용하도록 한다.
- 원 요구(계속): 배포 방식을 1번에 진행할 수 있도록 개선한다(현재 배포 절차가 복잡해 사용하기 어렵다).
- 원 요구(계속): `README.md` 파일의 설치 내용까지 함께 최신 흐름으로 반영한다. (출처: 대화 요청 2026-12-16, 이전 대화 grill 확정 요구사항 1~13)
- D-01: npm 공개 단일 패키지 — `csspicker` 단일 패키지를 npm에 게시해 대상 프로젝트에서 `npx csspicker`로 실행하고 대상 프로젝트에는 별도 패키지 설치 0건으로 한다. (`csspicker` 레지스트리 이름 미사용 확인(404), 현재 환경 npm 로그인 미인증 `ENEEDAUTH`이므로 실제 publish 시점 로그인 필요) — 근거: 대상 프로젝트 설치 0건의 단일 진입점 / 폐기 대안: `@csspicker/*` 개별 공개 배포·대상 프로젝트 패키지 설치.
- D-02: 런타임 의존성 0건 번들 — 게시 패키지는 `dependencies` 0건(Node 내장 모듈만 사용)이며 tarball에 `bin`·daemon·MCP·`inspector.js` 번들을 자체 포함한다. — 근거: 외부 의존성 없는 원스텝 실행 / 폐기 대안: 외부 npm 런타임 의존성 설치.
- D-03: 버전 SSOT — 루트 `package.json`/`VERSION`(현재 `0.1.185`)을 단일 버전 SSOT로 통일해 `packages/cli`(`name: "csspicker"`, 현재 `0.1.0`) 버전도 동기화한다. 내부 `@csspicker/*` 워크스페이스 패키지는 private/workspace 유지하고 첫 게시 버전은 `0.1.185` 가정, `public` latest로 한다. — 근거: 루트 버전과 공개 패키지 버전 불일치 제거 / 폐기 대안: 패키지별 독립 버전 관리.
- D-04: 로컬 원커맨드 릴리스 — `pnpm release <patch|minor|major|X.Y.Z>` 실행 시 검증(`lint`·`typecheck`·`test`) → 버전·CHANGELOG 갱신 → 로컬 git commit + tag(`v<version>`) → `npm publish`까지 수행한다. git push는 포함하지 않음(수동)이며 `--dry-run`을 지원하고 git 작업 트리 clean·브랜치 전제 검사, 실패 시 해당 단계 중단, 자동 롤백 없음. — 근거: 수동·반자동 릴리스 절차 단순화와 안전한 실패 중단 / 폐기 대안: git push 자동 포함·실패 시 자동 롤백.
- D-05: 원스텝 적용 — 대상 프로젝트 루트에서 `npx csspicker`(경로 생략 시 cwd) 1회 실행으로 vite.config 자동 패치·데몬 기동·dev 서버·브라우저 열기까지 진행하고 `npx csspicker <경로>`도 지원한다. — 근거: 1회 실행으로 전체 적용 / 폐기 대안: init·dev를 수동 순차 실행.
- D-06: 승인·환경 확인 UX — 실행 전 대상 경로·변경 파일·감지 환경·조건 충족 여부를 요약 출력하고 TTY에서 `y/N` 승인을 받는다. 비대화형(CI 등)은 `--yes` 명시 필수다. — 근거: 파일 변경 전 명시적 동의와 CI 안전성 / 폐기 대안: 승인 없이 자동 패치·비대화형 자동 승인.
- D-07: 환경 조건 — 대상 dev URL 호스트가 `localhost`/`127.0.0.1`/`[::1]`, `NODE_ENV !== production`, Vite 설정이 serve(개발) 대상인 경우만 통과한다. 미충족 시 중단하며 강제 우회 플래그 없음. — 근거: 프로덕션·비로컬 대상 오적용 방지 / 폐기 대안: 강제 우회 플래그 제공.
- D-08: 승인 통일 적용 — 파일을 패치·복원하는 모든 경로(`npx csspicker`, `dev <경로>` 자동 패치, `init`, `uninstall`)에 변경 요약 + `y/N` 승인, 비대화형 `--yes`, `--dry-run`을 통일 적용한다. 환경 조건 검사는 dev 실행 경로에만 적용한다. — 근거: 모든 파일 변경 경로의 일관된 승인·미리보기 / 폐기 대안: 명령별 승인 UX 혼용.
- D-09: dev 서버 기동 — 기존 in-process Vite 래퍼 유지(대상 프로젝트 Vite를 해석해 래퍼·`/__csspicker/*` 프록시·스크립트 주입, 없으면 기존 generic dev 명령 감지·래핑). 비 Vite 대상은 기존 `csspicker dev -- <dev-command>` 경로 유지 및 한계를 README에 명시한다. — 근거: 기존 Vite·generic dev 동작 보존 / 폐기 대안: Vite 전용으로 제한.
- D-10: 원복(삭제) — `npx csspicker uninstall` 서브커맨드를 제공한다. `csspicker:init` 마커 블록/HTML 스니펫만 제거하고 실행 전 승인, `--dry-run` 지원, 이미 깨끗하면 무변경 안내. 데몬·`~/.csspicker` 런타임 파일·페어링 토큰은 건드리지 않으며 데몬 중지 방법만 문서에 안내한다. — 근거: 프로젝트 파일만 안전하게 원복하고 런타임 상태 보존 / 폐기 대안: uninstall 시 데몬·토큰까지 삭제.
- D-11: CLI·MCP 통합 — 단일 패키지에 `dev`(원스텝), `init`, `uninstall`, `mcp`, 내부/디버그용 `daemon`, `--version`/`help` 포함. MCP 서버도 단일 CLI `npx csspicker mcp`로 통합(별도 `@csspicker/mcp-server` npm 배포 없음). — 근거: 단일 패키지·단일 CLI 진입점 / 폐기 대안: MCP 서버 별도 공개 패키지·바이너리.
- D-12: Extension 완전 삭제 — `packages/extension` 패키지와 관련 빌드·스크립트·의존성·E2E·현행 문서 참조를 전부 제거하고 `inspector.js` 주입 방식만 남긴다(과거 `docs/intent/` 이력 문서는 보존). — 근거: Chrome Extension 의존성 제거 / 폐기 대안: Extension 병행 유지.
- D-13: README.md 설치 내용 갱신 — npm 미배포 안내 제거, `npx csspicker` 원스텝 설치·실행, 승인·환경 조건·`--yes`/`--dry-run`/`--no-open`, `npx csspicker uninstall` 원복, `npx csspicker mcp` 설정, `pnpm release <...>` 릴리스 절차, 레거시 Chrome Extension 섹션/참조 정리, 대상 프로젝트 설치 0건·의존성 없음 안내를 반영한다. — 근거: 실제 배포·설치 흐름과 문서 일치 / 폐기 대안: 기존 Chrome Extension 설치 안내 유지.
- 범위 밖·전제: 자동 `git push`, `@csspicker/mcp-server` 별도 npm 공개 배포, Chrome Extension 병행 유지, 강제 우회 플래그, 실패 시 자동 롤백, `uninstall`의 데몬·`~/.csspicker` 런타임 파일·페어링 토큰 정리는 범위 밖/금지다. 과거 `docs/intent/` 이력 문서는 보존한다.
- 환경·재현: 대상 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`, Node `>=22.12`, pnpm `10.26.1`, 날짜 2026-12-16, 루트 버전 `0.1.185`, HEAD `cb1e223`. `csspicker` 레지스트리 이름 미사용 확인(404), 현재 환경 npm 로그인 미인증(`ENEEDAUTH`).
- 인계 지시: `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한 뒤, Chrome Extension 완전 삭제·`inspector.js` 주입 단일화와 `csspicker` 단일 npm 패키지·CLI/MCP 통합·원스텝 적용·승인/환경 검사·`uninstall`·원커맨드 릴리스·`README.md` 갱신 순으로 구현한다.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] `packages/extension` 완전 삭제 및 `inspector.js` 주입 단일화 — 빌드·스크립트·의존성·E2E·invariant·lint 설정·`THIRD_PARTY_NOTICES.md`·`docs/code-asset-index/COMPONENTS.md` 정합 정리 (depends: 없음) (2026-12-16)
- [x] T-02 [P2] `csspicker` 단일 npm 패키지 구성 — `bin`·daemon·MCP·`inspector.js` tarball 자체 포함, `dependencies` 0건(Node 내장 모듈만 사용), 루트 `package.json`/`VERSION` `0.1.185` 버전 SSOT와 `packages/cli` 버전 동기화 (depends: T-01) (2026-12-16)
- [x] T-03 [P2] 원스텝 적용·승인·환경 검사 — `npx csspicker`/`npx csspicker <경로>`, vite.config 자동 패치·데몬 기동·dev 서버·브라우저 열기, `y/N` 승인·`--yes`·`--dry-run`, dev URL `localhost`/`127.0.0.1`/`[::1]`·`NODE_ENV !== production`·Vite serve 조건 검사 (depends: T-02) (2026-12-16)
- [x] T-04 [P2] dev 서버 경로 유지 — in-process Vite 래퍼·`/__csspicker/*` 프록시·스크립트 주입 유지, generic dev 감지·래핑 및 비 Vite 대상 `csspicker dev -- <dev-command>`·README 한계 명시 (depends: T-03) (2026-12-16)
- [x] T-05 [P2] `npx csspicker uninstall` — `csspicker:init` 마커 블록/HTML 스니펫만 제거, 승인·`--dry-run`·무변경 안내, 데몬·`~/.csspicker` 런타임 파일·페어링 토큰 미정리 및 데몬 중지 방법 문서화 (depends: T-04) (2026-12-16)
- [x] T-06 [P2] CLI·MCP 통합 — `dev`·`init`·`uninstall`·`mcp`·`daemon`·`--version`/`help` 단일 CLI, `npx csspicker mcp` stdio 통합(별도 `@csspicker/mcp-server` npm 배포 없음) (depends: T-05) (2026-12-16)
- [x] T-07 [P2] `pnpm release <patch|minor|major|X.Y.Z>` 원커맨드 릴리스 — `lint`·`typecheck`·`test` 검증, 버전·CHANGELOG 갱신, 로컬 git commit + tag(`v<version>`), `npm publish`, `--dry-run`, clean worktree·브랜치 전제 검사, 단계별 중단, 자동 롤백·git push 없음 (depends: T-06) (2026-12-16)
- [x] T-08 [P2] `README.md` 설치·사용·원복·MCP·릴리스 최신 흐름 반영 — npm 미배포 안내 제거, `npx csspicker` 원스텝, 승인·환경 조건·`--yes`/`--dry-run`/`--no-open`, `npx csspicker uninstall`, `npx csspicker mcp`, `pnpm release <...>`, 레거시 Chrome Extension 섹션/참조 정리, 대상 프로젝트 설치 0건·의존성 없음 안내 (depends: T-07) (2026-12-16)

## 결과
- 완료일: 2026-12-16 — `packages/extension`을 삭제하고 `packages/embed`(`inspector.iife.js` 523,868 bytes)로 이관해 `inspector.js` 주입 방식을 단일화했으며, `csspicker` 단일 npm 패키지(0.1.185·`dependencies` 0·dist 4번들)·원스텝 `npx csspicker [<경로>]`·승인/환경 조건·`uninstall`·`mcp`/`daemon`·`pnpm release`·README를 구현했다.
- Tier 3 검증(`pnpm lint`·`typecheck`·`typecheck:e2e`·`test` 232파일 1,926·`test:scripts` 51·`build` exit 0, E2E Playwright 59 passed/0 failed) 및 정합성 게이트 `필수(하드)` 2-pass `PASS_WITH_NOTES`(신규 결함 0)를 통과했다. 실제 `npm publish`는 `ENEEDAUTH` 전제로 미수행, Windows 네이티브 실실행 미확인.
- 상세: [result.md](result.md)
