---
id: INT-20261217-230021
title: pnpm csspicker 원스텝 실행 시 에이전트 MCP 설정 자동 등록
status: done
priority: P2
created: 2026-12-17
updated: 2026-12-18
updated_at: 2026-12-17T23:00:21+09:00
---

# Intent: pnpm csspicker 원스텝 실행 시 에이전트 MCP 설정 자동 등록

## 문제 (Problem)
- `pnpm csspicker`(원스텝)·`dev` 실행 후에도 MCP 클라이언트 설정은 `README.md` §5.3 예시를 보고 사용자가 수동 등록해야 한다(CLI에 클라이언트 감지·설정 기록 로직 없음).
- 저장소 루트 `opencode.json`처럼 오래된 절대경로(`/Users/dev-juhee/dev-Joy/CSSPicker/packages/mcp-server/dist/index.js`)가 박혀 있으면 MCP 실행이 깨질 수 있다.
- 영향을 받는 사용자: CSSPicker를 로컬 에이전트(OpenCode·Antigravity·Claude Code·Codex)와 함께 쓰는 개발자.

## 제안 결과 (Proposed outcome)
- 원스텝(`pnpm csspicker [path]`)·`dev` 실행 시 세션 env 지표와 프로젝트 설정 파일로 클라이언트를 감지해 해당 MCP 설정의 `csspicker` 서버 항목을 자동 등록·갱신한다.
- `--no-mcp`로 자동 등록을 끌 수 있고, `uninstall`은 프로젝트 로컬 설정의 `csspicker` 항목을 제거한다.
- 감지 실패 시 수동 설정 안내만, 설정 쓰기 실패 시 경고 1줄 + 수동 설정 안내만 출력하고 dev 서버 기동은 계속 진행한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: csspicker CLI 사용자(개발자), 대상 프로젝트에서 실행 중인 에이전트 클라이언트.
- 시스템: `packages/cli`(`args.ts`·`cli.ts`·`approval.ts`·`init.ts`·`environment.ts` 및 신규 MCP 설정/원자적 쓰기 모듈), 대상 프로젝트의 클라이언트 설정 파일(`opencode.json(c)`·`.mcp.json`·프로젝트 `.codex/config.toml` 등), 프로젝트 로컬 미지원 클라이언트(Antigravity 등)의 사용자 홈 전역 설정, `README.md` §5.3·CLI 안내 문구.

## 제약 (Constraints)
- MCP 설정 파일 쓰기는 기존 승인 요약(`formatChangeSummary`/`requestApproval`)에 포함하고 `--yes`로 승인 생략, `--dry-run`이면 실제 쓰기 0건(예정만 출력).
- 기존 `csspicker` 항목만 최신 명령으로 멱등 갱신하고 다른 서버 항목·파일의 나머지 내용(주석 포함)은 보존. 파싱 실패 시 파일 무수정 + 안내.
- 설정 쓰기 실패(파싱 오류·권한 부족 등)는 경고 후 dev 계속 진행(본기능 차단 금지).
- 프로젝트 로컬 설정은 백업 없이 원자적 쓰기(임시 파일 + rename), 사용자 홈 전역 설정은 수정 전 `.bak_YYYYMMDD_HHMMSS` 백업 생성.
- `uninstall`은 프로젝트 로컬 설정만 정리하고 홈 전역 설정은 수동 정리 안내만 출력.
- `packages/cli` 런타임 의존성 0건 유지. `packages/shared` 계약·데몬·MCP 서버 도구·`init` 서브커맨드 자동 등록은 범위 밖.
- 토큰·비밀값을 설정/로그/문서에 기록하지 않는다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "mcp 세팅도 pnpm csspicker할때 자동으로 해야지" / "opencode인지 antigravity 인지 claude인지 codex인지 해서" (출처: 대화 요청, 2026-12-17)
- D-01: 클라이언트 탐지는 실행 세션 env 지표(OPENCODE·CLAUDECODE·CODEX 등) 우선 → 없으면 프로젝트 내 설정 파일(`opencode.json(c)`·`.mcp.json`·`.codex/` 등) 추정 → 둘 다 없으면 기록을 건너뛰고 수동 설정 안내만 출력 — 근거: 현재 실행 클라이언트 우선 감지, 불확실 시 임의 기록 금지 / 폐기 대안: env 무시·프로젝트 설정 파일 전부 갱신
- D-02: env로 클라이언트가 특정되면 그 클라이언트 설정만 갱신하고, env 감지 없이 프로젝트 파일로 추정한 경우에만 감지된 파일 전부 갱신 — 근거: 불필요한 타 클라이언트 설정 변경 최소화 / 폐기 대안: 프로젝트에 있는 감지 파일 모두 갱신
- D-03: 기록 위치는 프로젝트 로컬 우선(`opencode.json(c)`·`.mcp.json`·프로젝트 `.codex/config.toml` 등), 프로젝트 로컬을 지원하지 않는 Antigravity 등만 사용자 홈 전역 설정에 기록 — 근거: 프로젝트 격리·부작용 최소화 / 폐기 대안: 항상 사용자 전역 설정만 기록, 프로젝트 로컬만 기록
- D-04: 서버 command/args는 실행 방식에 따라 자동 결정 — 로컬 체크아웃 실행이면 `node <repo>/packages/cli/dist/bin.js mcp`, 게시 패키지 실행이면 `npx csspicker mcp` — 근거: npm 미게시 현재 저장소는 `npx csspicker`가 404이고 절대경로는 이동 시 깨짐 / 폐기 대안: 항상 `npx csspicker mcp`, 항상 로컬 절대경로
- D-05: 기존 `csspicker` 항목이 있으면 최신 명령으로 멱등 갱신, 다른 서버 항목·나머지 내용 보존, 파싱 실패 시 파일 무수정 + 안내 — 근거: 재실행 일관성·기존 지정 보존 / 폐기 대안: 이미 있으면 건너뜀, 차이 시에만 확인 후 갱신
- D-06: 적용 범위는 원스텝(`csspicker [path]`)·`dev` 자동 등록 + `--no-mcp` 비활성화 + `uninstall` 시 프로젝트 설정의 `csspicker` 항목 제거 — 근거: 요청한 원스텝 흐름을 기본으로 하고 옵트아웃·정리 경로 제공 / 폐기 대안: 원스텝에서만, 모든 명령에서 자동
- D-07: 설정 쓰기 실패는 경고 1줄 + 수동 설정 안내 후 dev 계속 진행 — 근거: 보조 기능 실패가 본기능을 막지 않음 / 폐기 대안: 오류 출력 후 Exit 1 중단
- D-08: `uninstall`은 프로젝트 로컬 설정의 `csspicker` 항목만 제거, 홈 전역 설정(Antigravity 등)은 수동 정리 안내만 출력 — 근거: 프로젝트 정리가 전역 환경을 침범하지 않음 / 폐기 대안: 전역 설정도 함께 제거
- D-09: 프로젝트 로컬 설정은 백업 없이 원자적 쓰기, 홈 전역 설정만 수정 전 `.bak_YYYYMMDD_HHMMSS` 백업 생성 — 근거: git 관리 프로젝트는 복구 가능하고 전역만 안전망 필요 / 폐기 대안: 모든 기존 설정 파일 백업, 백업 없음
- D-10: MCP 설정 파일 쓰기를 기존 승인 요약·`--yes`·`--dry-run` 흐름에 포함 — 근거: 기존 원스텝 승인 메커니즘과 일관·dry-run 안전성 / 폐기 대안: 승인 없이 항상 자동 기록, 별도 확인 프롬프트
- 참조: `package.json:12` 루트 `csspicker` 스크립트는 `node packages/cli/dist/bin.js` 실행
- 참조: `packages/cli/src/args.ts:321` 명령이 아닌 인자/경로는 `parseDev(..., patchConfigWhenNoProjectDir:true)`로 `kind:'dev'`, `patchConfig=true` 파싱
- 참조: `packages/cli/src/args.ts:119-189` dev 옵션에 `--no-open`·`--yes`·`--dry-run`·`--port`·`--daemon-port`·`--target-port`·`-- <dev-command...>`만 존재(`--no-mcp` 없음)
- 참조: `packages/cli/src/cli.ts:154-267` `runDev`: `patchViteConfigSource` 계획 → `checkDevEnvironment` → `requestApproval` 미승인 반환, 승인 후에만 `writeFile` 패치
- 참조: `packages/cli/src/approval.ts:39-60` `formatChangeSummary` 4줄 요약, `:71-117` `requestApproval`(조건 실패 exit 1 → `dryRun` no files changed exit 0 → 변경 없음 proceed → `yes` proceed → 비TTY 거부 → TTY `y`만 승인)
- 참조: `packages/cli/src/init.ts:368-459` `planUninstall`·`runUninstall`은 vite.config.* 4종+`index.html`만 대상, 승인 후 `writeFile` 직접 기록
- 참조: `packages/cli/src/init.ts:303,319,455` `node:fs/promises` `writeFile` 직접 호출, 비테스트 코드에 원자적 쓰기 유틸 없음
- 참조: `packages/cli/src/environment.ts:28-87` `checkDevEnvironment`는 루프백·`NODE_ENV`·vite 패치 가능성 3조건만 검사, 클라이언트/설정 파일 탐색 로직 없음
- 참조: `packages/cli/src/cli.ts:446-458` `mcp` 서브커맨드는 `resolveMcpBundlePath` 후 번들 `dist/mcp.js` spawn
- 참조: `packages/cli/scripts/build.mjs:87-97` `dist/bin.js`·`dist/daemon.js`·`dist/mcp.js` 번들 생성
- 참조: `README.md:194-219` §5.3 MCP 서버 수동 등록 예시(`mcpServers` JSON, 비-`mcpServers` 형식, npm 게시 전 `node .../dist/bin.js mcp` 안내), `README.md:57` 개요 단계 5 수동 등록 필요 언급
- 참조: `opencode.json:1-10` git 추적 중인 루트 `opencode.json`에 구 절대경로(`/Users/dev-juhee/dev-Joy/CSSPicker/packages/mcp-server/dist/index.js`) MCP 항목 존재
- 범위 밖·전제: `packages/shared` 계약 스키마·데몬·MCP 서버 도구·`init` 서브커맨드는 범위 밖. 원스텝 경로는 별도 `install` 명령 없이 `kind:'dev'`·`patchConfig=true` 파싱 경로다.
- 환경·재현: Linux/WSL `/mnt/d/dev-Joy/CSSPicker`, Node >=22.12, pnpm 10.26.1. 실행: `pnpm csspicker <프로젝트-경로>` 또는 `node packages/cli/dist/bin.js`. 루트 `opencode.json` 구 경로 하드코딩 확인.
- 인계 지시: specplan 단계에서 4개 클라이언트(OpenCode/Antigravity/Claude Code/Codex)의 공식 설정 경로·스키마·감지 env 지표를 확정한 뒤, `approval.ts` 승인 요약에 MCP 변경 항목을 통합하고 원자적 쓰기·전역 백업 유틸을 신규 모듈로 분리해 `args.ts`·`cli.ts`·`init.ts(uninstall)`에 최소 침습으로 연결한다.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] `--no-mcp` 옵션·args 테스트 (Plan Step 1) (2026-12-18)
- [x] T-02 [P2] JSON/JSONC/TOML 편집 유틸(`mcp-config.ts`)·테스트 (Plan Step 2) (2026-12-18)
- [x] T-03 [P2] 클라이언트 감지·위치·command·계획(`mcp-clients.ts`)·테스트 (Plan Step 3) (2026-12-18)
- [x] T-04 [P2] 원자적 쓰기·홈 백업(`atomic-write.ts`)·테스트 (Plan Step 4) (2026-12-18)
- [x] T-05 [P2] 승인 요약 통합(`approval.ts`)·테스트 (Plan Step 5) (2026-12-18)
- [x] T-06 [P2] `runDev` 통합(`cli.ts`)·테스트 (Plan Step 6) (2026-12-18)
- [x] T-07 [P2] `uninstall` 로컬 제거(`init.ts`)·테스트 (Plan Step 7) (2026-12-18)
- [x] T-08 [P2] help·`README.md` §5.3·`:57` 갱신 (Plan Step 8) (2026-12-18)
- [x] T-09 [P2] 전체 검증(`test`·`typecheck`·`build` 크기·`lint:invariants`·`format:check`·`lint`·`test:scripts`) (Plan Step 9) (2026-12-18)

## 결과
- 원스텝(`csspicker [path]`)·`dev` 실행 시 4클라이언트(OpenCode·Claude Code·Codex·Antigravity)를 감지해 `csspicker` MCP 항목을 자동 등록·갱신하고, `--no-mcp`·승인 요약·원자적 쓰기·홈 백업·`uninstall` 정리를 구현했다(T-01~T-09 완료, 게이트 `조건부-실행` 재판정 `PASS_WITH_NOTES`).
- 상세: [result.md](result.md)
