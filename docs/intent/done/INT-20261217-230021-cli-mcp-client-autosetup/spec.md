# Spec: pnpm csspicker 원스텝 실행 시 에이전트 MCP 설정 자동 등록
- Intent: [INT-20261217-230021](intent.md) | Status: planned | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T23:00:21+09:00

## 1. 개요
- **문제**: `pnpm csspicker`(원스텝)·`dev` 실행 후에도 MCP 클라이언트 설정은 `README.md` §5.3(`README.md:194-219`) 예시를 보고 사용자가 수동 등록해야 한다. `packages/cli`에는 클라이언트 감지·설정 기록 로직이 없다(`packages/cli/src/` 전체 grep 결과 `opencode|claudecode|claude_code|codex|antigravity|gemini|mcpServers|mcp_config` 0건, `packages/cli/src/environment.ts:28-87`는 루프백·`NODE_ENV`·vite 패치 가능성만 검사).
- **오래된 경로 문제**: git 추적 중인 루트 `opencode.json:1-10`은 legacy flat `mcp.csspicker`에 macOS 절대경로(`/Users/dev-juhee/dev-Joy/CSSPicker/packages/mcp-server/dist/index.js`)를 박고 있어 MCP 실행이 깨질 수 있다.
- **목표**: 원스텝(`pnpm csspicker [path]`)·`dev` 실행 시 세션 env 지표 우선 + 프로젝트 설정 파일 추정으로 클라이언트를 감지해 `csspicker` MCP 서버 항목을 자동 등록·갱신한다. `--no-mcp` 비활성화, `uninstall` 프로젝트 로컬 항목 제거, 감지 실패 시 수동 안내만, 쓰기 실패 시 경고 1줄 + 수동 안내 후 dev 계속 진행.
- **출처**: 대화 요청 "mcp 세팅도 pnpm csspicker할때 자동으로 해야지" / "opencode인지 antigravity 인지 claude인지 codex인지 해서" (2026-12-17). 근거 사실은 `zAgent-researcher` 검증본(§3·§9).

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - 클라이언트 감지(env 우선 → 프로젝트 설정 파일 추정 → 미감지 시 skip + 수동 안내) — D-01, D-02.
  - 대상 4클라이언트: OpenCode, Claude Code, Codex CLI, Antigravity. 프로젝트 로컬 우선 기록, Antigravity 등 프로젝트 로컬 미지원 클라이언트만 사용자 홈 전역 기록 — D-03.
  - 실행 방식에 따른 command/args 자동 결정(로컬 체크아웃 `node <repo>/packages/cli/dist/bin.js mcp`, 게시 패키지 `npx csspicker mcp`) — D-04.
  - 기존 `csspicker` 항목 멱등 갱신, 다른 서버 항목·주석·나머지 내용 보존, 파싱 실패 시 파일 무수정 + 안내 — D-05.
  - 원스텝(`kind:'dev'`, `packages/cli/src/args.ts:321`)·`dev` 자동 등록 + `--no-mcp` 옵트아웃 + `uninstall`의 프로젝트 로컬 `csspicker` 항목 제거 — D-06, D-08.
  - 기존 승인 요약(`formatChangeSummary`/`requestApproval`, `packages/cli/src/approval.ts:39-60`, `:71-117`)에 MCP 설정 변경 포함, `--yes` 승인 생략, `--dry-run` 쓰기 0건 — D-10.
  - 프로젝트 로컬 원자적 쓰기(백업 없음), 홈 전역 수정 전 `.bak_YYYYMMDD_HHMMSS` 백업 + 원자적 쓰기 — D-09.
  - `README.md` §5.3(`README.md:194-219`)·`README.md:57` 및 CLI help(`packages/cli/src/cli.ts:65-101`) 안내 갱신.
- **Out-of-scope**
  - `packages/shared` 계약 스키마 변경(공유 계약 변경 불요), `packages/daemon`, `packages/mcp-server` 도구 변경.
  - `init` 서브커맨드에서의 MCP 자동 등록.
  - `uninstall`의 홈 전역 설정 제거(수동 정리 안내만 출력 — D-08).
  - 런타임 의존성 추가(JSONC/TOML 파서 외부 라이브러리 도입 금지).
  - 기존 루트 `opencode.json`의 구 절대경로 수정(본 기능의 자동 갱신 대상은 사용자가 원스텝을 실행하는 대상 프로젝트이며, 저장소 루트 파일 자체는 별도 정리 대상).

## 3. 영향 시스템 · 모듈 · 데이터
- **변경 대상 기존 파일**
  - `packages/cli/src/args.ts` — `parseDev`(`:106-190`) 옵션 루프(`:119-189`)에 `--no-mcp` 추가. 기존 옵션: `--no-open`(`:135-139`), `--yes`(`:140-144`), `--dry-run`(`:145-149`), `--port`(`:150-155`), `--daemon-port`(`:156-161`), `--target-port`(`:162-167`), `-- <dev-command>`(`:124-128`). `--` passthrough 및 unknown option 오류(`unknown option: <raw>`, `cli.ts:401-403` Exit 2)와 충돌 금지.
  - `packages/cli/src/cli.ts` — `runDev`(`:154-354`): vite 설정 탐색(`:188`), 패치 계획(`:196-208`), `checkDevEnvironment`(`:229-235`), `ChangeSummary`(`:245-250`), `requestApproval`(`:251-259`), 승인 후 `writeFile`(`:265`). `RunCliDeps`(`:31-51`)는 `argv`·`cwd`·`homeDir`·`env`·`stdout`·`stderr`·`isTTY?`·`prompt?` 주입. `formatHelp`(`:65-101`), `spawnBundledNode`(`:356-377`), `runCli`(`:396-475`), `mcp` 서브커맨드(`:446-458`).
  - `packages/cli/src/approval.ts` — `PlannedChange`(`:5-9`, `{file, action:'patch'|'remove'|'none', detail?}`), `ConditionResult`(`:11-16`), `ChangeSummary`(`:18-23`, `{targetDir, changes, environment, conditions}`), `formatChanges`(`:27-37`), `formatChangeSummary`(`:39-60`, 4줄 + 빈 줄), `requestApproval`(`:71-117`: 요약 stdout `:81`, 조건 실패 stderr+exit 1 `:83-87`, `dryRun` exit 0 `:89-92`, 변경 없음 proceed `:94-97`, `yes` proceed `:99-101`, 비TTY 거부 exit 1 `:103-108`, TTY `'y'`만 승인 `:110-116`).
  - `packages/cli/src/init.ts` — `VITE_CONFIG_NAMES`(`:13-18`), `planUninstall`(`:368-405`), `runUninstall`(`:407-459`, 승인 후 `writeFile` 루프 `:454-457`; 직접 `writeFile` 호출 `:303`, `:319`, `:455`). `uninstall`은 현재 vite.config.* 4종 + `index.html`만 대상.
  - `packages/cli/src/environment.ts` — `checkDevEnvironment`(`:28-87`), `formatEnvironmentFailure`(`:89-93`). 클라이언트 감지 없음.
  - `README.md` — `:57` 개요 단계 5 수동 등록 언급, `:194-219` §5.3 수동 예시(`mcpServers` JSON `:206-215`, 비-`mcpServers` 안내 `:217`, 게시 전 로컬 경로 안내 `:219`), `:419` 토큰 평문 금지 규칙.
- **신규 파일 (계획 — 미존재)**
  - `packages/cli/src/mcp-config.ts` — JSON/JSONC/TOML 최소 파서·편집기(문자열 리터럴 인식, 주석·서식·타 항목 보존, 파싱 실패 표현). 단위 테스트 `packages/cli/src/mcp-config.test.ts`.
  - `packages/cli/src/mcp-clients.ts` — 클라이언트 정의·env/프로젝트 파일 감지·기록 위치 해석·command/args 결정·변경 계획 생성. 단위 테스트 `packages/cli/src/mcp-clients.test.ts`.
  - `packages/cli/src/atomic-write.ts` — 원자적 쓰기(임시 파일 + rename, 실패 시 정리) + 홈 전역 `.bak_YYYYMMDD_HHMMSS` 백업. 단위 테스트 `packages/cli/src/atomic-write.test.ts`.
- **참고(무변경)**
  - `packages/cli/scripts/build.mjs:87-97` — `bin.js`(`:87`), `daemon.js`(`:91`), `mcp.js`(`:92-94`, `__CSSPICKER_VERSION__`) 번들. `dist/bin.js` 크기 상한 500KB(`build.mjs:9-19,30-70`), 현재 194,000 bytes.
  - `packages/cli/package.json` — name `csspicker`, version `0.1.189`, `type: module`, `bin: {"csspicker": "./dist/bin.js"}`, `engines.node >=22.12`, runtime `dependencies` 0건.
  - `package.json` — `csspicker` 스크립트(`:12`: `node packages/cli/dist/bin.js`), `lint`(`:14`), `lint:invariants`(`:15`), `test`(`:20`), `typecheck`(`:19`), `build`(`:22`), `packageManager: pnpm@10.26.1`.
  - `packages/daemon/src/runtime-file.ts:41-63` — `writePrivateFileAtomic` 참고 패턴(0600, `${fileName}.${process.pid}.tmp` → rename → 실패 시 unlink). **import 금지**(패키지 의존 방향 `shared` ← `cli`, `cli`는 데몬 비의존).
  - `opencode.json:1-10` — 추적 중인 루트 설정(legacy flat `mcp.csspicker`, 구 macOS 경로). gitignore(`.gitignore:1-44`)에 클라이언트 설정 무시 항목 없음.
  - `scripts/verify-invariants.mjs` — `packages/cli/src`에서 전역 `process.cwd()` 사용 금지(`bin.ts`만 허용), cli 내 shared 중복 export 선언 검사.
- **설정 파일 데이터(대상 프로젝트/홈)**
  - 프로젝트 로컬: `opencode.json`/`opencode.jsonc`, `.mcp.json`, `.codex/config.toml`(+ 감지용 `.codex/`).
  - 홈 전역: `~/.config/opencode/opencode.json(c)`, `~/.claude.json`, `~/.codex/config.toml`, `~/.gemini/config/mcp_config.json`.

## 4. 기능 요구사항 (FR-n)
- **FR-1 감지 우선순위(env → 프로젝트 파일 → 미감지)**: (D-01) 실행 세션 env 지표를 먼저 평가한다: `OPENCODE`(`OPENCODE=1` 관측), `CLAUDECODE`, Codex/Antigravity 관련 지표(미문서화 — 가정 A-2). env로 특정되면 해당 클라이언트만 후보로 삼는다. env가 없으면 대상 프로젝트(cwd) 내 클라이언트 설정 파일(`opencode.json(c)`·`.mcp.json`·`.codex/config.toml` 또는 `.codex/` 등)로 추정한다. 둘 다 없으면 어떤 파일도 쓰지 않고 수동 설정 안내 1회만 출력한다.
- **FR-2 env 특정 시 단일 갱신 / 파일 추정 시 전부 갱신**: (D-02) env 지표로 클라이언트가 특정되면 그 클라이언트 설정만 계획·갱신한다(프로젝트에 다른 클라이언트 설정 파일이 있어도 건드리지 않음). env 감지가 없고 프로젝트 파일로 추정한 경우에만 감지된 클라이언트 전부를 계획에 포함한다.
- **FR-3 기록 위치 해석**: (D-03) 프로젝트 로컬 설정을 우선한다(프로젝트 `opencode.json(c)`·`.mcp.json`·`.codex/config.toml`). 프로젝트 로컬을 지원하지 않는 클라이언트(Antigravity)는 사용자 홈 전역 설정(`~/.gemini/config/mcp_config.json`)에 기록한다. 감지를 env로 한 경우에도 로컬 우선 원칙을 적용한다(예: `CLAUDECODE=1` + 프로젝트 `.mcp.json` 존재 시 `.mcp.json` 대상, 부재 시 새로 생성할 프로젝트 로컬 경로 결정 — 가정 A-3).
- **FR-4 command/args 자동 결정**: (D-04) 실행 방식으로 분기한다. 로컬 체크아웃 실행(저장소 체크아웃의 `packages/cli/dist/bin.js`에서 실행)이면 stdio 명령 `node <repo>/packages/cli/dist/bin.js mcp`(절대경로, `command: "node"`, `args: ["<repo>/packages/cli/dist/bin.js", "mcp"]`), 게시 패키지 실행이면 `npx csspicker mcp`(`command: "npx"`, `args: ["csspicker", "mcp"]`). OpenCode는 `command` 배열 형식(`["node", "<repo>/packages/cli/dist/bin.js", "mcp"]` 또는 `["npx", "csspicker", "mcp"]`)을 사용한다.
- **FR-5 멱등 갱신·내용 보존·파싱 실패 무수정**: (D-05) 기존 `csspicker` 서버 항목이 있으면 최신 명령으로 갱신(이미 동일하면 변경 없음), 다른 서버 항목·최상위 키·주석·들여쓰기·기타 서식은 보존한다. 파싱 불가(문법 오류·지원하지 않는 구조)이면 해당 파일을 **수정하지 않고**(계획 제외) 수동 설정 안내를 출력한다.
- **FR-6 적용 범위와 `--no-mcp` 옵트아웃**: (D-06) 원스텝(`pnpm csspicker [path]`, `parseDev` `patchConfigWhenNoProjectDir: true`, `args.ts:321`)과 `dev` 서브커맨드 실행에서 MCP 자동 등록 계획을 포함한다. `--no-mcp` 지정 시 감지·계획·쓰기를 모두 생략한다. `-- <dev-command>` passthrough 인자와 충돌하지 않는다. `init` 서브커맨드에는 적용하지 않는다.
- **FR-7 `uninstall` 프로젝트 로컬 제거**: (D-06, D-08) `uninstall`은 프로젝트 로컬 MCP 설정(`opencode.json(c)`·`.mcp.json`·프로젝트 `.codex/config.toml` 등)의 `csspicker` 항목만 제거하고 다른 항목·주석은 보존한다. 홈 전역 설정은 수정하지 않고 수동 정리 안내만 출력한다. 프로젝트 로컬 설정이 없으면 해당 변경 0건으로 처리한다.
- **FR-8 쓰기 실패 시 경고 후 dev 계속 진행**: (D-07) 승인 후 실제 쓰기 단계의 실패(권한 부족·디스크 오류·백업 실패 등)는 경고 1줄 + 수동 설정 안내를 출력하고 dev 서버 기동을 계속 진행한다(Exit 1로 중단하지 않음). 계획 단계 파싱 실패(FR-5)와 쓰기 단계 실패(FR-8)를 구분한다.
- **FR-9 원자적 쓰기·백업 정책**: (D-09) 프로젝트 로컬 설정은 백업 파일을 만들지 않고 임시 파일(동일 디렉터리) 작성 후 rename으로 원자적 교체한다(실패 시 임시 파일 정리). 홈 전역 설정은 수정 전에 같은 디렉터리에 `.bak_YYYYMMDD_HHMMSS` 백업을 만든 뒤 원자적 교체한다. 새 파일 생성은 대상 디렉터리 부재 시 안내/실패 처리한다(상위 디렉터리 임의 생성은 프로젝트 로컬 설정 파일 바로 위에 한정).
- **FR-10 승인 요약 통합·`--yes`·`--dry-run`**: (D-10) MCP 설정 변경은 기존 `ChangeSummary`/`requestApproval` 흐름에 포함되어 `formatChangeSummary`(4줄 요약)에 표시되고, 대상 프로젝트 밖 경로(홈 전역)는 `relative`의 `../../..` 대신 안전한 표기(예: `~` 홈 축약 또는 절대경로)로 표시한다. `--yes`면 승인 프롬프트를 생략하고 진행, `--dry-run`이면 변경 예정만 출력하고 실제 쓰기 0건(모든 파일·백업·디렉터리 생성 0건) 후 exit 0, 비TTY·비`--yes`는 기존 규칙대로 거부(exit 1).
- **FR-11 문서·도움말 갱신**: `README.md` §5.3(`README.md:194-219`)과 `README.md:57`에 자동 등록 동작·`--no-mcp`·`uninstall` 정리·감지 실패/쓰기 실패 시 수동 설정 안내를 반영한다. CLI `formatHelp`(`packages/cli/src/cli.ts:65-101`)에 `--no-mcp`와 MCP 자동 등록 설명을 추가한다. 토큰·비밀값 예시를 포함하지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 런타임 의존성 0건 유지**: `packages/cli` runtime `dependencies`는 0건을 유지한다(신규 npm 의존성·JSONC/TOML 외부 파서 금지). JSON/JSONC/TOML 편집은 자체 최소 구현.
- **NFR-2 비밀값 미기록**: 페어링 토큰 등 비밀값을 설정 파일·stdout·stderr·문서·테스트 픽스처에 기록하지 않는다(`README.md:419` 규칙 준수).
- **NFR-3 빌드 크기 상한**: `packages/cli/scripts/build.mjs` 번들 검증을 통과하고 `packages/cli/dist/bin.js`가 500KB 상한 이내(현재 194,000 bytes)를 유지한다. MCP 모듈은 lean하게 작성.
- **NFR-4 멱등성·결정성**: 동일 입력(환경·프로젝트 상태)에서 계획 결과가 결정적이며, 두 번째 실행은 diff 0건(변경 없음)이다.
- **NFR-5 크로스 플랫폼 경로·줄바꿈**: Windows 경로 구분자·백슬래시 이스케이프(`JSON.stringify`), UNC/WSL 경로를 처리하고 기존 파일의 줄바꿈(CRLF/LF)·들여쓰기·개행 유무를 보존한다.
- **NFR-6 전역 `process.cwd()` 금지**: `packages/cli/src`에서 전역 `process.cwd()`를 사용하지 않고 `cwd`·`homeDir`·`env`를 인자로 주입받는다(`scripts/verify-invariants.mjs` 불변식).
- **NFR-7 TS 컴파일 제약**: `NodeNext` 상대 import `.js` 확장자, `verbatimModuleSyntax`(타입 전용 import는 `import type`), `erasableSyntaxOnly`(`enum`·`namespace` 금지, `as const` 유니언), `noUnusedLocals/Parameters` 준수.
- **NFR-8 테스트 결정성**: 단위 테스트는 실제 사용자 홈 디렉터리를 수정하지 않고 임시 디렉터리(`mkdtemp(join(tmpdir(), ...))` + 정리)와 `createCapture()`(`packages/cli/testing/helpers.ts:6-22`)·주입 deps를 사용한다. Vitest(`src/**/*.test.ts`).

## 6. 인터페이스 · 데이터 스키마
### 6.1 CLI 옵션 (확정 — 본 spec에서 추가)
- `csspicker [path] --no-mcp`, `csspicker dev --no-mcp` (dev 옵션 루프 `packages/cli/src/args.ts:119-189`에 추가). 기본값은 MCP 자동 등록 활성.
- `DevCommand` 타입(`packages/cli/src/args.ts:3-14`)에 `noMcp: boolean`(필드명 초안) 추가. `--` 이후는 기존 passthrough(`args.ts:124-128`) 유지.
- help(`formatHelp`, `cli.ts:65-101`)에 `--no-mcp` 1줄 추가.

### 6.2 계획 타입 (초안 — 구현 시 확정)
```ts
// packages/cli/src/mcp-clients.ts (초안)
type McpClientId = 'opencode' | 'claude-code' | 'codex' | 'antigravity';
type McpDetectionSource = 'env' | 'project-file';
type McpCommandSpec = { readonly command: string; readonly args: readonly string[] };
type McpPlannedFile = {
  readonly client: McpClientId;
  readonly scope: 'project' | 'home';
  readonly file: string;
  readonly action: 'create' | 'update' | 'remove' | 'none';
  readonly nextSource?: string;
  readonly backup: boolean; // home scope만 true
};
```
- `PlannedChange`(`approval.ts:5-9`)의 `action` 유니언(`'patch' | 'remove' | 'none'`)과 정합하도록 매핑: `create`/`update` → `'patch'`, `remove` → `'remove'`, `none` → `'none'`. `detail`에 클라이언트·스코프 1줄 표기(초안).

### 6.3 파일 위치 해석 순서 (확정 규칙 + 가정 표시)
| 클라이언트 | 감지 env 지표 (확정/가정) | 프로젝트 로컬 경로 (우선) | 홈 전역 경로 | 비고 |
| :--- | :--- | :--- | :--- | :--- |
| OpenCode | `OPENCODE` (관측 `OPENCODE=1`, 공식 문서 미기재 — 가정 A-2) | `opencode.json` → `opencode.jsonc`(존재하는 파일 우선, 없으면 `opencode.json` 생성) | `~/.config/opencode/opencode.json(c)` (현재 홈에 존재 관측) | JSON/JSONC |
| Claude Code | `CLAUDECODE` (공식 문서 기재, 일반 터미널 실행 시 부재 가능) | `.mcp.json` | (`~/.claude.json` 존재 관측 — 본 기능은 프로젝트 로컬 우선) | JSON |
| Codex CLI | 세션 env 미문서화(가정 A-2) | `.codex/config.toml` (디렉터리 `.codex/` 존재로 추정) | `~/.codex/config.toml` (또는 `CODEX_HOME`; 현재 홈 부재) | TOML |
| Antigravity | 세션 env 미문서화(가정 A-2) | (프로젝트 로컬 미지원으로 분류 — D-03) | `~/.gemini/config/mcp_config.json` (현재 홈 존재 관측) | JSON. `.agents/mcp_config.json`은 Restricted Mode 신뢰 전 차단 가능 — 가정 A-4 |

- 프로젝트 파일 감지 시: 존재하는 설정 파일/디렉터리(`opencode.json`, `opencode.jsonc`, `.mcp.json`, `.codex/config.toml` 또는 `.codex/`)의 클라이언트를 후보로 모은다. env 지표가 하나라도 있으면 env 후보만 사용(D-02).
- 프로젝트 로컬 설정 파일이 아직 없지만 env로 클라이언트가 특정된 경우, 기록 위치는 가정 A-3 규칙(프로젝트 로컬 새 파일 생성)으로 하고 구현 착수 시 확정한다.

### 6.4 클라이언트별 설정 스키마
- **OpenCode** (JSON/JSONC, 확정 스키마 + 호환성 가정 A-1)
  - 기존 파일에 legacy flat `mcp.csspicker`가 있으면 **그 위치를 보존**해 갱신한다(루트 `opencode.json:1-10`·관측 홈 설정과 동일 형태).
    ```json
    {
      "$schema": "https://opencode.ai/config.json",
      "mcp": {
        "csspicker": {
          "type": "local",
          "command": ["npx", "csspicker", "mcp"]
        }
      }
    }
    ```
  - 최신 공식 문서 스키마는 `mcp.servers.csspicker`(서버명을 `mcp` 바로 아래에 두지 않음). 기존 파일에 `mcp.servers`가 있으면 그 아래 `csspicker`를 갱신하고, 신규 파일 생성 시 스키마는 설치된 `opencode v2.5.1` 실측으로 확정한다(가정 A-1, 리스크 R-1). 두 위치가 동시에 존재하면 `mcp.csspicker` 기존 위치를 우선 갱신한다(초안).
  - 로컬 체크아웃 command 예: `["node", "<repo>/packages/cli/dist/bin.js", "mcp"]`.
- **Claude Code** (`.mcp.json`, JSON 확정)
  ```json
  {
    "mcpServers": {
      "csspicker": {
        "command": "npx",
        "args": ["csspicker", "mcp"]
      }
    }
  }
  ```
  - `type` 미기재 = stdio. 로컬 체크아웃은 `command: "node"`, `args: ["<repo>/packages/cli/dist/bin.js", "mcp"]`.
- **Codex CLI** (`.codex/config.toml`, TOML 확정)
  ```toml
  [mcp_servers.csspicker]
  command = "npx"
  args = ["csspicker", "mcp"]
  ```
  - 로컬 체크아웃은 `command = "node"`, `args = ["<repo>/packages/cli/dist/bin.js", "mcp"]`. `env`·`cwd`·`enabled`·`startup_timeout_sec`·`tool_timeout_sec`는 미기재. 기존 주석(`# ...`)·다른 `[mcp_servers.*]` 테이블·최상위 키 보존.
- **Antigravity** (`~/.gemini/config/mcp_config.json`, JSON 확정)
  ```json
  {
    "mcpServers": {
      "csspicker": {
        "command": "npx",
        "args": ["csspicker", "mcp"]
      }
    }
  }
  ```
  - 로컬 stdio 필드 `command`(필수 string), `args`, `env`, `cwd`, `disabled`, `timeoutSeconds` 중 `command`·`args`만 기록. 기존 `csspicker` 항목이 있으면 갱신. 구 경로 `~/.gemini/antigravity/mcp_config.json`은 공식 문서 경로가 아니므로 신규 기록 대상에서 제외(가정 A-4).
- **command/args 결정 규칙(확정 — D-04)**
  - 로컬 체크아웃 실행 감지: 실행 중인 CLI 번들 경로가 `packages/cli/dist/bin.js`로 끝나거나 저장소 루트 `package.json`(`csspicker` 스크립트, `package.json:12`) 기준 체크아웃으로 판별 → `node <repo-abs>/packages/cli/dist/bin.js mcp`.
  - 게시 패키지(예: npx 캐시·전역 설치) 실행 → `npx csspicker mcp`.
  - 판별 구현 세부(번들 경로/`import.meta.url` 기준)는 구현 시 확정(가정 A-5).

### 6.5 승인 요약 변경 (초안)
- `ChangeSummary`(`approval.ts:18-23`)에 MCP 변경을 포함: 기존 `changes: PlannedChange[]`에 MCP 파일 항목을 추가하거나 별도 필드 `mcpChanges`를 두고 `formatChangeSummary`의 `changes:` 줄에 요약한다(초안 — `formatChangeSummary` 4줄 구조 `target:`·`changes:`·`environment:`·`conditions:` 유지, 반환 5요소 배열).
- 홈 전역 등 `targetDir` 밖 경로는 `path.relative`의 `../../..` 대신 홈 축약(`~/...`) 또는 절대경로로 표시한다(초안).
- `--dry-run`: `requestApproval`의 기존 `dryRun` exit 0 경로(`approval.ts:89-92`)를 그대로 사용하되 MCP 변경 예정이 요약에 표시되고 쓰기 0건.

### 6.6 원자적 쓰기·백업 파일명 (확정 — D-09)
- 프로젝트 로컬: `<file>.<pid>.tmp`(동일 디렉터리) 작성 → `rename` 교체, 실패 시 임시 파일 삭제. 백업 파일 생성 없음.
- 홈 전역: 수정 전 `<file>.bak_YYYYMMDD_HHMMSS`(로컬 시각 14자리) 복사(동일 권한 유지) → 원자적 교체. 백업 생성 실패 시 쓰기 중단·경고(FR-8).
- 새 파일 생성 시 상위 디렉터리가 없으면 프로젝트 로컬 설정 파일의 상위 디렉터리 한정으로 생성 시도, 실패 시 FR-8.

## 7. 예외 · 엣지 케이스
- **파싱 불가/미지원 구조(JSONC·TOML)**: 주석 외 비표준 문법, 중괄호 불일치, TOML 인라인 테이블 아닌 예상 외 선언 등은 파일을 수정하지 않고 계획에서 제외하며 수동 설정 안내 1줄을 출력한다(FR-5).
- **쓰기 실패(파싱 후)**: 권한 부족·디스크 오류·rename 실패·백업 실패 시 임시 파일을 정리하고 경고 1줄 + 수동 설정 안내 후 dev 서버는 계속 기동한다(FR-8). 같은 실행의 다른 파일 쓰기는 계속 시도하거나 독립적으로 처리한다(초안: 파일별 독립).
- **기존 다른 서버 항목·주석·서식**: OpenCode/Claude/Antigravity JSON/JSONC의 타 서버 항목, Codex TOML의 타 `[mcp_servers.*]`·최상위 키·주석·들여쓰기·줄바꿈을 보존한다.
- **기존 `csspicker` 항목 멱등**: 이미 최신 command/args면 변경 0건(`action:'none'`)으로 계획에 포함하지 않거나 `none`으로 표기(초안: 변경 없음). 재실행 시 파일 diff 0건.
- **env 지표 존재 vs 프로젝트 파일 부재**: env로 특정된 클라이언트의 프로젝트 로컬 설정이 없으면 가정 A-3 규칙으로 새 파일 경로를 계획한다.
- **복수 프로젝트 파일 + env 없음**: 감지된 모든 클라이언트 설정을 각각 갱신한다(FR-2). 일부 파싱 실패 시 실패 파일만 제외하고 나머지는 진행.
- **env 다중 지표**: 우선순위를 정해 1개 클라이언트로 특정(예: `OPENCODE`→`CLAUDECODE`→기타 순, 초안)하거나 충돌 시 감지 보류 후 수동 안내 — 구현 시 확정(가정 A-2).
- **홈 전역 백업 실패/권한**: 백업 생성 실패 시 해당 파일 쓰기를 중단하고 경고 + 수동 안내 후 dev 계속.
- **Windows/UNC/WSL 경로**: 경로 구분자·드라이브 문자·공백 포함 경로를 JSON 문자열 이스케이프(`JSON.stringify`)와 TOML 기본 문자열 이스케이프로 기록한다. 드라이브 문자·UNC 경로 보존.
- **`--dry-run`**: 감지·계획·승인 요약까지 수행하고 파일·백업·디렉터리 생성 0건, exit 0(`approval.ts:89-92` 경로).
- **비TTY·비`--yes`**: 기존 `requestApproval` 규칙대로 거부 exit 1(`approval.ts:103-108`), 파일 무수정.
- **`--no-mcp`**: MCP 감지·계획·쓰기 완전 생략(경고 없음), 기존 vite 패치 승인 흐름만 동작.
- **MCP 변경만 있고 vite 패치가 없는 경우**: `requestApproval`의 "변경 없음 proceed"(`approval.ts:94-97`)와 구분해 MCP 변경이 있으면 승인 대상으로 포함한다.
- **`uninstall`에 프로젝트 로컬 MCP 설정 없음**: MCP 제거 변경 0건, 기존 vite/html 제거 결과만 처리. 홈 전역만 존재하면 수동 정리 안내 1줄.
- **`uninstall` 제거 후 빈 구조**: `csspicker` 항목만 제거하고 빈 부모 키(`mcp`/`mcpServers`) 구조는 최소 변경으로 유지하거나 정리(초안: 원본 서식 보존 위해 키 유지 여부는 구현 시 확정).
- **기존 루트 `opencode.json` 구 경로**: 자동 갱신으로 해결되지 않는 저장소 루트 파일은 문서 안내(README §5.3)만 제공.

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-1·FR-2)**: env `OPENCODE=1` 설정 + 프로젝트에 `.mcp.json` 동시 존재 시 OpenCode만 계획되고 `.mcp.json`은 무변경. env 없음 + 프로젝트에 `opencode.json`·`.mcp.json` 존재 시 둘 다 계획. 단위 테스트로 검증.
- **AC-2 (FR-1)**: env 없음 + 프로젝트 설정 파일 없음 → 계획 0건·쓰기 0건·수동 설정 안내 1회 출력. 단위 테스트.
- **AC-3 (FR-3)**: 프로젝트 로컬 우선 경로 해석, Antigravity 감지 시 홈 전역 `mcp_config.json` 대상(프로젝트 파일 미생성). 위치 해석 단위 테스트.
- **AC-4 (FR-4)**: 로컬 체크아웃 실행 → `node <repo>/packages/cli/dist/bin.js mcp`, 게시 패키지 실행 → `npx csspicker mcp`가 각 클라이언트 스키마에 정확히 반영. 단위 테스트.
- **AC-5 (FR-5·D-05)**: 기존 `csspicker` 항목 갱신 + 타 항목·주석·서식 보존(JSON/JSONC/TOML 각 1건 이상), 재실행 시 diff 0건, 파싱 실패 파일 무수정 + 안내. 편집기·계획 단위 테스트.
- **AC-6 (FR-6)**: `args` 테스트에 `--no-mcp` 파싱(dev·원스텝 경로) 추가, `--` passthrough 비충돌, `--no-mcp` 시 MCP 계획 0건, help 테스트 갱신. 기존 정확 일치(`toEqual`) args/help 테스트 갱신.
- **AC-7 (FR-7)**: `uninstall`이 프로젝트 로컬 설정의 `csspicker` 항목만 제거(타 항목·주석 보존)하고 홈 전역은 무변경 + 수동 안내 출력. 로컬 설정 부재 시 MCP 변경 0건. 단위 테스트.
- **AC-8 (FR-8)**: 승인 후 쓰기 실패 주입 시 경고 1줄 + 수동 설정 안내 출력, dev 흐름 계속 진행(중단 없음). 단위 테스트.
- **AC-9 (FR-9)**: 프로젝트 로컬 쓰기 시 임시 파일 + rename(백업 0건), 홈 전역 쓰기 시 `.bak_YYYYMMDD_HHMMSS` 생성 후 교체, 실패 시 임시 파일 정리. 원자적 쓰기 단위 테스트(가짜 fs 또는 임시 디렉터리).
- **AC-10 (FR-10)**: `formatChangeSummary` 출력에 MCP 변경 표시(대상 프로젝트 밖 경로 안전 표기), `--dry-run` 쓰기 0건(파일·백업·디렉터리 생성 0) + exit 0, 비TTY 비`--yes` exit 1, `--yes` 승인 생략. 승인·요약 단위 테스트.
- **AC-11 (FR-11)**: `README.md` §5.3·`:57` 및 `formatHelp`에 자동 등록·`--no-mcp`·`uninstall` 정리·수동 안내 반영, 토큰/비밀값 예시 0건. 문서 diff 및 help 테스트.
- **AC-12 (NFR-1~8)**: `pnpm --filter csspicker test`·`pnpm --filter csspicker typecheck`·`pnpm build`(번들 500KB 상한 및 `packages/cli/dist/bin.js` 크기 확인)·`pnpm lint:invariants`·`pnpm format:check`·`pnpm lint` 통과, 변경 파일 UTF-8 No BOM·CR 0건, 런타임 의존성 0건 유지.

## 9. 가정과 리스크
### 9.1 결정 요약
- intent D-01~D-10을 그대로 채택한다: env 우선 감지(미감지 skip), env 단일/파일 전부 갱신, 프로젝트 로컬 우선 기록(Antigravity 홈 전역), 실행 방식별 command 자동 결정, 멱등 갱신·보존·파싱 실패 무수정, 원스텝·`dev` 범위 + `--no-mcp` + `uninstall` 제거, 쓰기 실패 시 경고 후 계속, 홈 전역만 백업, 승인 요약 통합(`--yes`/`--dry-run`).
- 폐기 대안: env 무시·프로젝트 파일 전부 갱신(D-01 대안), 항상 `npx csspicker mcp` 또는 항상 로컬 절대경로(D-04 대안), 이미 있으면 건너뜀(D-05 대안), 오류 Exit 1 중단(D-07 대안), 전역 설정도 함께 제거(D-08 대안), 모든 설정 파일 백업(D-09 대안), 승인 없이 자동 기록(D-10 대안).

### 9.2 가정
- **A-1 (OpenCode 스키마 호환성)**: V2 공식 문서는 `mcp.servers.<name>`을 안내하나 저장소 루트 `opencode.json:1-10`과 관측된 홈 `~/.config/opencode/opencode.jsonc`는 legacy flat `mcp.<name>`을 사용한다. 구현 착수 시 설치된 `opencode v2.5.1`로 두 스키마 호환성을 실측해 신규 파일 스키마를 확정한다. 기존 파일은 발견된 위치를 보존한다.
- **A-2 (감지 env 지표)**: `OPENCODE=1`은 현재 세션에서 관측되나 공식 문서에 env 지표로 기재되지 않았고, Codex·Antigravity는 세션 env 지표가 문서화되어 있지 않다. `CLAUDECODE=1`만 공식 문서에 기재(일반 터미널 실행 시 부재 가능). 미문서화 지표는 프로젝트/홈 설정 파일 존재로 보완 감지하며 구현 시 실측 검증한다.
- **A-3 (env 특정 시 프로젝트 로컬 파일 부재)**: env로 클라이언트가 특정됐지만 대상 프로젝트에 해당 로컬 설정이 없으면 프로젝트 로컬 새 파일을 생성하는 기본 규칙을 두고(예: Claude `.mcp.json`), 구현 착수 시 확정한다.
- **A-4 (Antigravity)**: 공식 문서는 홈 `~/.gemini/config/mcp_config.json`과 workspace `.agents/mcp_config.json`을 기재하나 workspace 경로는 Restricted Mode 신뢰 전 차단될 수 있고 구 경로 `~/.gemini/antigravity/mcp_config.json` 스니펫도 존재한다. D-03에 따라 홈 전역에 기록하고 workspace `.agents/`는 자동 기록하지 않으며 구현 시 설치 환경으로 검증한다.
- **A-5 (로컬 체크아웃 판별)**: 실행 중인 CLI 번들 경로(`packages/cli/dist/bin.js` 끝) 또는 체크아웃 여부로 로컬/게시 실행을 판별한다. 판별 불확실 시 게시 패키지 규칙(`npx csspicker mcp`)으로 폴백(초안).
- **A-6 (수동 파서 범위)**: JSON/JSONC는 객체·배열·문자열·숫자·불리언·null·주석·후행 쉼표를 지원하고 TOML은 `[mcp_servers.<name>]` 테이블·문자열/문자열 배열·주석·최상위 키 보존에 필요한 최소 부분집합을 지원한다. 지원 밖 구조는 파싱 실패로 처리해 무수정(FR-5).

### 9.3 리스크
- **R-1 (OpenCode 스키마 불일치)**: 신규 생성 파일이 `opencode v2.5.1`에서 인식되지 않거나 legacy 파일과 충돌할 수 있다 — A-1 실측 + 기존 위치 보존으로 완화.
- **R-2 (수제 JSONC/TOML 파서 버그)**: 주석·멀티라인 문자열·이스케이프 처리 오류로 기존 파일을 손상시킬 수 있다 — 문자열 리터럴 인식 테스트·파싱 실패 무수정·원본 보존 단위 테스트로 완화.
- **R-3 (빌드 크기 상한)**: `dist/bin.js` 현재 194,000 bytes / 상한 500KB. 파서·감지 모듈 추가로 상한 근접 시 모듈 분할·경량화 필요 — `pnpm build` 검증으로 차단.
- **R-4 (원자적 쓰기·백업 실패)**: Windows rename 의미론·권한 유지·백업 실패 시 데이터 손상 우려 — 임시 파일 동일 디렉터리·실패 시 정리·경고 후 계속으로 완화.
- **R-5 (경로 표시 회귀)**: 홈 전역 등 프로젝트 밖 경로가 승인 요약에 `../../..`로 표시되거나 Windows 경로가 깨질 수 있음 — 승인 요약 단위 테스트로 확인.
- **R-6 (기존 테스트 회귀)**: `args`/help 테스트의 정확 일치(`toEqual`)와 번들 크기 테스트가 `--no-mcp`·help 문구 추가로 실패할 수 있음 — Step 1·Step 8에서 동시 갱신.
- **R-7 (감지 한계)**: 미문서화 env 지표·프로젝트 파일 없는 클라이언트는 감지되지 않아 자동 등록을 건너뛴다(D-01 의도된 동작) — 수동 안내로 보완.
- **R-8 (실제 홈 설정 오염)**: 테스트가 홈 디렉터리를 수정하거나 사용자 실제 설정에 백업 파일을 남길 수 있음 — NFR-8 임시 디렉터리·주입 `homeDir`으로 차단.

### 9.4 범위 밖·전제
- `packages/shared` 계약·데몬·MCP 서버 도구·`init` 서브커맨드 자동 등록은 범위 밖. 원스텝 경로는 별도 `install` 명령 없이 `kind:'dev'`·`patchConfig=true` 파싱 경로다(`packages/cli/src/args.ts:321`).
- 홈 전역 설정 제거는 `uninstall` 범위 밖(수동 안내만).

### 9.5 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (대화 요청, 2026-12-17) | §1 개요·출처 | §1·§3 | 일치 |
| ② 문제·영향 | `## 문제`·`## 영향 사용자 및 시스템` | §1·§3 | §5 | 일치 |
| ③ 제안 결과 | `## 제안 결과` (자동 등록·`--no-mcp`·`uninstall`·실패 시 경고/안내) | §4 FR-1~FR-11·§8 AC-1~AC-12 | §2·§3·§4 | 일치 |
| ④ 영향 시스템·`경로:라인` | `- 참조:` 12줄 (`package.json:12`, `args.ts:321`, `args.ts:119-189`, `cli.ts:154-267`, `approval.ts:39-60`·`:71-117`, `init.ts:368-459`, `init.ts:303,319,455`, `environment.ts:28-87`, `cli.ts:446-458`, `build.mjs:87-97`, `README.md:194-219`·`:57`, `opencode.json:1-10`) | §3(재확인 ±0행) | §2 | 일치 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (승인 요약 포함·`--yes`·`--dry-run` 0건, 멱등·보존·파싱 실패 무수정, 쓰기 실패 계속, 원자적 쓰기·홈 백업, `uninstall` 로컬만, 런타임 의존성 0, 토큰 미기록) | §2·§5 NFR-1~8·§4 FR-5~FR-10 | §2·§4·§5 | 일치 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-10:` | §1·§4·§6·§7·§9.1 | §2·§5 | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (`packages/shared`·데몬·MCP 도구·`init` 범위 밖, 원스텝은 `kind:'dev'`·`patchConfig=true`) | §2 Out-of-scope·§9.4 | §5 | 일치 |
| ⑧ 용어·표기·선호·기각 접근 | D-n 폐기 대안, 클라이언트명(OpenCode/Antigravity/Claude Code/Codex), `--no-mcp`·`uninstall` | §1·§6·§9.1 | §1·§5 | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:` (Linux/WSL `/mnt/d/dev-Joy/CSSPicker`, Node >=22.12, pnpm 10.26.1, `pnpm csspicker <프로젝트-경로>`·`node packages/cli/dist/bin.js`, 루트 `opencode.json` 구 경로) | §1·§3·§5 NFR-5·§9.3 R-4 | §0·§2·§4 | 일치 |
| ⑩ 미확정·가정 | `## 미해결 질문` 없음, `- 인계 지시:` 공식 경로·스키마·감지 env 확정 | §9.2 A-1~A-6·§9.3 R-1~R-8·§6.1~6.6 초안/확정 구분·§7 | §2 Step 0·Step 2~3·§5 | 일치 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` 4클라이언트 공식 경로·스키마·감지 env 확정 → `approval.ts` 승인 요약 통합 → 원자적 쓰기·백업 유틸 신규 모듈 분리 → `args.ts`·`cli.ts`·`init.ts(uninstall)` 최소 침습 연결 | §1·§9.6 모의 독해 | §2 Step 1~9·§3·§6 | 일치 |

### 9.6 검증 메모
- **`경로:라인` 재실존**: intent `참조:` 12줄과 본 spec §3·§6·§7 인용 라인(`package.json:12`, `args.ts:119-189`·`:321`, `cli.ts:65-101`·`:154-354`·`:265`·`:401-403`·`:446-458`, `approval.ts:5-9`·`:18-23`·`:39-60`·`:71-117`, `init.ts:13-18`·`:303`·`:319`·`:368-405`·`:407-459`·`:455`, `environment.ts:28-87`, `build.mjs:9-19`·`:30-70`·`:87-97`, `README.md:57`·`:194-219`·`:419`, `opencode.json:1-10`, `.gitignore:1-44`, `runtime-file.ts:41-63`, `testing/helpers.ts:6-22`)을 디스크에서 ±0행 확인했다.
- **원문 보존**: `INT-20261217-230021`, `updated_at` `2026-12-17T23:00:21+09:00`, `INT-20261217-193007`, `opencode v2.5.1`, `claude 2.1.351`, Node `>=22.12`, pnpm `10.26.1`, `csspicker` `0.1.189`, `194,000` bytes, `500KB`, `--no-mcp`, `--yes`, `--dry-run`, `/Users/dev-juhee/dev-Joy/CSSPicker/packages/mcp-server/dist/index.js`, `node packages/cli/dist/bin.js`, `node <repo>/packages/cli/dist/bin.js mcp`, `npx csspicker mcp`, `mcp.csspicker`, `mcp.servers.csspicker`, `mcpServers`, `[mcp_servers.csspicker]`, `~/.gemini/config/mcp_config.json`, `.bak_YYYYMMDD_HHMMSS`.
- **새 세션 모의 독해 판정**: 통과 — spec §2·§4·§6·§7·§9와 plan §2만으로 4클라이언트 감지·편집·원자적 쓰기·승인 통합·`uninstall` 정리·전체 검증을 순서대로 실행할 수 있다(OpenCode 신규 파일 스키마·Antigravity 위치 등 미확정 세부는 §9.2 가정 A-1·A-4의 실측 확정 절차로 해소).

## 10. 미해결 질문 (Open questions)
- 없음
