# Plan: pnpm csspicker 원스텝 실행 시 에이전트 MCP 설정 자동 등록
- Intent: [INT-20261217-230021](intent.md) | Tier: 2 | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T23:00:21+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: 변경은 `packages/cli`(기존 `args.ts`·`approval.ts`·`cli.ts`·`init.ts` 수정 + 신규 모듈 3개와 각 테스트)와 `README.md` 1파일로 한정되며 `packages/shared` 공개 계약·데몬·MCP 서버 도구 변경은 없다. 다만 신규 유틸 모듈(`mcp-config.ts`·`mcp-clients.ts`·`atomic-write.ts`)과 다수 파일(3개 초과) 편집, 승인 흐름 통합·4클라이언트 스키마별 파서 구현이 포함되어 Tier 1 Fast-path 대상이 아니다. FR 11건·AC 12건 규모.
- Tier 1 기각 근거: 오타·정적 상수·단일 파일 수준이 아니라 수제 JSONC/TOML 편집기, env/파일 감지, 원자적 쓰기·백업, 승인 요약·`--no-mcp` 옵션·`uninstall` 경로 등 복수 모듈 신규·변경이다.
- Tier 3 기각 근거: 공개 계약·`[배포·계약 자산 경로]`(`src/prompts/`·`src/roles/`·`src/skills/`·`src/mcp/`·`config/`·루트 `scripts/` 등) 실질 변경 없음, 보안·자격증명 신호 없음, 브레이킹 체인지·DB/마이그레이션 없음.
- 하드 게이트 후보: 아니오 — `packages/cli/src/`·`packages/cli/dist/`·`README.md`는 `[배포·계약 자산 경로]` 비해당(`packages/cli/scripts/build.mjs`도 `scripts/` 루트가 아님). 단 `packages/cli/dist/bin.js` 크기 상한(NFR-3)과 `scripts/verify-invariants.mjs` 불변식은 검증으로 확인.
- 교차 검증: `zAgent-code-planner`가 설계 시 Tier·파일 수를 재산정하고, `zAgent-code-tester`가 실제 diff로 교차 검증한다(3파일 초과 시 Tier 2 유지).

## 2. 실행 순서 (Steps)
- **Step 0 — 착수 전 확인** (spec §10)
  - spec §10 미해결 `[ ]` 0건 확인. `git status --short`로 `docs/intent/planned/INT-20261217-230021-cli-mcp-client-autosetup/` 외 동시 변경 확인. baseline: `pnpm --filter csspicker test`, `pnpm --filter csspicker typecheck`, `pnpm lint:invariants`, `pnpm build` 결과 기록(`packages/cli/dist/bin.js` 현재 194,000 bytes).
  - 검증: baseline 결과·크기 기록. 롤백: 해당 없음(쓰기 0).
- **Step 1 — `--no-mcp` 옵션 (`args.ts` + 테스트)** (FR-6, AC-6; spec §6.1)
  - `packages/cli/src/args.ts`의 `DevCommand` 타입(`:3-14`)과 `parseDev` 루프(`:119-189`)에 `--no-mcp` 플래그 추가(기본 `noMcp=false`). `parseCliArgs`(`:281-322`)의 `kind:'dev'`·`patchConfigWhenNoProjectDir:true` 경로(`:321`)와 `dev` 서브커맨드 양쪽에서 동일 파싱. `-- <dev-command>` passthrough(`:124-128`)와 비충돌, unknown option 오류(`unknown option: <raw>`) 유지.
  - `packages/cli/src/args.test.ts`의 정확 일치(`toEqual`) 기대값 갱신 + `--no-mcp` 파싱(원스텝·dev·`--` 뒤 인자는 옵션 아님) 테스트 추가.
  - 검증: `pnpm --filter csspicker test -- src/args.test.ts`. 롤백: `git checkout -- packages/cli/src/args.ts packages/cli/src/args.test.ts`.
- **Step 2 — 설정 포맷 편집 유틸 (`mcp-config.ts` + 테스트)** (FR-5, NFR-1·NFR-4·NFR-5, AC-5; spec §6.4·§9.2 A-6)
  - 신규 `packages/cli/src/mcp-config.ts`: JSON/JSONC 최소 파서·편집기(문자열 리터럴 인식, 주석·후행 쉼표·들여쓰기·줄바꿈 보존, `csspicker` 키 멱등 갱신/제거, 파싱 실패 표현) + TOML 최소 편집기(`[mcp_servers.csspicker]` 테이블 갱신/추가/제거, 문자열·문자열 배열·주석·타 테이블·최상위 키 보존). 외부 의존성 0.
  - 신규 `packages/cli/src/mcp-config.test.ts`: OpenCode legacy/V2 위치 보존, Claude `.mcp.json` `mcpServers`, Codex TOML, Antigravity `mcpServers` 각각의 생성·갱신·멱등(diff 0)·파싱 실패 무수정·주석/서식 보존·CRLF 보존 케이스.
  - 검증: `pnpm --filter csspicker test -- src/mcp-config.test.ts` + `pnpm --filter csspicker typecheck`. 롤백: 신규 파일 2개 삭제.
- **Step 3 — 클라이언트 감지·계획 (`mcp-clients.ts` + 테스트)** (FR-1~FR-4, NFR-4·NFR-6, AC-1~AC-4; spec §6.2~6.4·§9.2 A-1~A-5)
  - 신규 `packages/cli/src/mcp-clients.ts`: `cwd`·`homeDir`·`env` 주입(전역 `process.cwd()` 금지) 으로 ① env 지표 우선 감지(`OPENCODE`·`CLAUDECODE` 등) ② 없으면 프로젝트 파일(`opencode.json`/`opencode.jsonc`/`.mcp.json`/`.codex/config.toml` 또는 `.codex/`) 추정 ③ 미감지 시 skip + 수동 안내. D-02 규칙(env 단일 / 파일 전부), D-03 위치 해석(프로젝트 로컬 우선, Antigravity 홈 전역 `~/.gemini/config/mcp_config.json`), D-04 command/args 분기(로컬 체크아웃 `node <repo>/packages/cli/dist/bin.js mcp` / 게시 `npx csspicker mcp`). 변경 계획 타입(`McpPlannedFile`) 생성. 구현 착수 시 설치된 `opencode v2.5.1`로 신규 파일 스키마(`mcp.servers.csspicker` vs legacy `mcp.csspicker`) 실측 확정(spec §9.2 A-1) 후 상수 반영.
  - 신규 `packages/cli/src/mcp-clients.test.ts`: 임시 디렉터리(`mkdtemp(join(tmpdir(), ...))` + 정리)로 감지 우선순위·env 단일/파일 전부·미감지 안내·위치 해석·command 결정·기존 항목 멱등을 검증(실제 홈 디렉터리 무수정).
  - 검증: `pnpm --filter csspicker test -- src/mcp-clients.test.ts`. 롤백: 신규 파일 2개 삭제(+ Step 2 의존 유지).
- **Step 4 — 원자적 쓰기·백업 (`atomic-write.ts` + 테스트)** (FR-8·FR-9, NFR-5, AC-9; spec §6.6·§9.3 R-4)
  - 신규 `packages/cli/src/atomic-write.ts`: 프로젝트 로컬 `<file>.<pid>.tmp` 작성 → `rename` 교체(실패 시 tmp 정리, 백업 없음), 홈 전역 수정 전 `.bak_YYYYMMDD_HHMMSS` 백업(동일 권한 유지) 후 원자적 교체, 실패 시 오류 전파(호출측에서 경고·계속 처리). `packages/daemon/src/runtime-file.ts:41-63` 패턴 참고만 하고 import 금지.
  - 신규 `packages/cli/src/atomic-write.test.ts`: 임시 디렉터리 정상 교체·백업 파일명·임시 파일 잔존 0·백업/rename 실패 주입 시 tmp 정리·파일 무손상 검증.
  - 검증: `pnpm --filter csspicker test -- src/atomic-write.test.ts`. 롤백: 신규 파일 2개 삭제.
- **Step 5 — 승인 요약 통합 (`approval.ts` + 테스트)** (FR-10, AC-10; spec §6.5)
  - `packages/cli/src/approval.ts`: `ChangeSummary`(`:18-23`)·`formatChangeSummary`(`:39-60`, 4줄 구조 유지·5요소 반환)에 MCP 변경 표시 지원. 대상 프로젝트 밖 경로(홈 전역)는 `../../..` 대신 홈 축약(`~/...`) 또는 절대경로로 표시. MCP 변경만 있는 경우 `requestApproval`(`:71-117`)의 "변경 없음 proceed"(`:94-97`)와 구분되도록 처리. `--yes`(`:99-101`)·`--dry-run`(`:89-92`)·비TTY(`:103-108`) 기존 동작 보존.
  - `packages/cli/src/approval.test.ts`: `formatChangeSummary` MCP 변경 출력·홈 경로 표시·기존 4줄 구조 회귀·`dryRun` exit 0/비TTY exit 1/`yes` proceed 테스트 추가.
  - 검증: `pnpm --filter csspicker test -- src/approval.test.ts`. 롤백: `git checkout -- packages/cli/src/approval.ts packages/cli/src/approval.test.ts`.
- **Step 6 — `runDev` 통합 (`cli.ts` + 테스트)** (FR-1~FR-10, AC-1~AC-5·AC-8~AC-10; spec §2·§4·§7)
  - `packages/cli/src/cli.ts` `runDev`(`:154-354`): `deps.noMcp`가 아니면 클라이언트 감지·계획 → `ChangeSummary`/`formatChangeSummary`에 MCP 변경 포함 → 기존 `checkDevEnvironment`(`:229-235`)·`requestApproval`(`:251-259`) 흐름 → 승인 후 vite 패치 쓰기(`:265`)와 함께 MCP 파일 원자적 쓰기. 승인 후 MCP 쓰기 실패는 경고 1줄 + 수동 설정 안내 출력 후 dev 기동 계속(D-07). 계획 단계 파싱 실패는 해당 파일 제외 + 안내. 미감지 시 skip + 수동 안내만. `--dry-run`에서는 파일·백업·디렉터리 쓰기 0건. `resolveMcpBundlePath`·`spawnBundledNode`(`:356-377`) 경로는 변경하지 않음.
  - `packages/cli/src/cli.test.ts`: 기존 fake child·`createCapture()`(`testing/helpers.ts:6-22`)/주입 deps 패턴으로 env 단일 감지·파일 추정 다중·미감지 안내·`--no-mcp` skip·`--dry-run` 쓰기 0·`--yes` 승인 생략·비TTY exit 1·쓰기 실패 시 경고+dev 계속 케이스 추가.
  - 검증: `pnpm --filter csspicker test -- src/cli.test.ts`. 롤백: `git checkout -- packages/cli/src/cli.ts packages/cli/src/cli.test.ts`.
- **Step 7 — `uninstall` 프로젝트 로컬 정리 (`init.ts` + 테스트)** (FR-7, AC-7; spec §2·§7)
  - `packages/cli/src/init.ts` `planUninstall`(`:368-405`)·`runUninstall`(`:407-459`): 프로젝트 로컬 MCP 설정(`opencode.json(c)`·`.mcp.json`·프로젝트 `.codex/config.toml` 등)의 `csspicker` 항목 제거 계획 추가, 타 항목·주석 보존, 원자적 쓰기 사용. 홈 전역 설정은 무변경 + 수동 정리 안내 1줄. 프로젝트 로컬 MCP 설정이 없으면 변경 0건. 기존 vite.config.*/`index.html` 대상 동작은 유지.
  - `packages/cli/src/uninstall.test.ts`: 프로젝트 로컬 `csspicker` 제거·타 항목 보존·홈 전역 무변경(호출 0)·로컬 설정 부재 시 0건·파싱 실패 무수정 테스트 추가.
  - 검증: `pnpm --filter csspicker test -- src/uninstall.test.ts`. 롤백: `git checkout -- packages/cli/src/init.ts packages/cli/src/uninstall.test.ts`.
- **Step 8 — help·README 갱신** (FR-11, AC-11, AC-6)
  - `packages/cli/src/cli.ts` `formatHelp`(`:65-101`)에 `--no-mcp`·MCP 자동 등록 1~2줄 추가, `cli.test.ts`의 help 기대값 갱신. `README.md` §5.3(`:194-219`)·`:57`에 자동 등록 동작·`--no-mcp`·`uninstall` 정리·미감지/쓰기 실패 수동 안내를 반영하고 토큰/비밀값 예시 없음 유지(`:419` 규칙).
  - 검증: `pnpm --filter csspicker test -- src/cli.test.ts` + `git diff README.md` 확인. 롤백: `git checkout -- packages/cli/src/cli.ts packages/cli/src/cli.test.ts README.md`.
- **Step 9 — 전체 검증** (NFR-1~8, AC-12)
  - `pnpm --filter csspicker test`(또는 루트 `pnpm test`), `pnpm --filter csspicker typecheck`(루트 `pnpm typecheck`), `pnpm build`(번들 성공 + `packages/cli/dist/bin.js` ≤ 500KB, 현재 194,000 bytes 대비 확인), `pnpm lint:invariants`(cli 내 전역 `process.cwd()` 0건·shared 중복 export 0건), `pnpm format:check`, `pnpm lint`, `pnpm test:scripts`. 변경 파일 UTF-8 No BOM·LF(CR 0)·끝 개행, `packages/cli` 런타임 `dependencies` 0건 확인.
  - 롤백: 각 단계 `git checkout -- <file>` / 신규 파일 삭제. 전체 되돌림: `git checkout -- packages/cli README.md` + `git clean -fd` 범위 내 신규 파일 삭제(사용자 승인 범위 준수).

## 3. Intent 태스크 매핑
- intent `T-01 [P2] (착수 시 분해 예정)` → 착수 시 아래로 분해 권장:
  - Step 1 → `--no-mcp` 옵션·args 테스트
  - Step 2 → JSON/JSONC/TOML 편집 유틸(`mcp-config.ts`)·테스트
  - Step 3 → 클라이언트 감지·위치·command·계획(`mcp-clients.ts`)·테스트
  - Step 4 → 원자적 쓰기·홈 백업(`atomic-write.ts`)·테스트
  - Step 5 → 승인 요약 통합(`approval.ts`)·테스트
  - Step 6 → `runDev` 통합(`cli.ts`)·테스트
  - Step 7 → `uninstall` 로컬 제거(`init.ts`)·테스트
  - Step 8 → help·`README.md` §5.3·`:57` 갱신
  - Step 9 → 전체 검증(`test`·`typecheck`·`build` 크기·`lint:invariants`·`format:check`·`lint`·`test:scripts`)
- 인계 지시(intent `- 인계 지시:`): 4클라이언트 공식 경로·스키마·감지 env 확정(Step 3 착수 시 실측 — spec §9.2 A-1~A-4) → `approval.ts` 승인 요약 통합(Step 5) → 원자적 쓰기·백업 유틸 신규 모듈 분리(Step 4) → `args.ts`·`cli.ts`·`init.ts(uninstall)` 최소 침습 연결(Step 1·6·7). 구현 착수는 사용자 명시 지시 후.

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: Tier 2, 저위험 3조건 중 ① 미충족(변경 파일 3개 초과·복수 신규 모듈) / 방식: 1-pass
- `pnpm --filter csspicker test` Pass(신규 `mcp-config`·`mcp-clients`·`atomic-write` 테스트 + 갱신된 `args`·`approval`·`cli`·`uninstall` 테스트 포함) (AC-1~AC-10)
- `pnpm --filter csspicker typecheck`·`pnpm typecheck` Pass (NFR-7, AC-12)
- `pnpm build` Pass + `packages/cli/dist/bin.js` ≤ 500KB(현재 194,000 bytes 대비 증가 확인) (NFR-3, AC-12)
- `pnpm lint:invariants` Pass — `packages/cli/src` 전역 `process.cwd()` 0건·shared 중복 export 0건 (NFR-6)
- `pnpm format:check`·`pnpm lint`·`pnpm test:scripts` Pass (AC-12)
- 런타임 의존성 0건(`packages/cli/package.json` dependencies 미변경·신규 의존성 0) (NFR-1)
- 비밀값/토큰 문자열 0건(stdout·stderr·설정 템플릿·README) (NFR-2, AC-11)
- 테스트가 실제 홈 디렉터리 미수정(임시 디렉터리·주입 `homeDir`만 사용) (NFR-8)
- `README.md` §5.3·`:57`·help(`--no-mcp`) 갱신 및 `--dry-run` 쓰기 0건·비TTY exit 1 확인 (AC-10, AC-11)
- 변경 파일 UTF-8 No BOM·순수 LF(CR 0)·끝 개행 확인 (AGENTS.md §2, AC-12)
- 정합성: zAgent-conformance-reviewer 1-pass `PASS` 또는 근거 있는 `PASS_WITH_NOTES`

## 5. 리스크 · 파급
- R-1 (spec §9.3 R-1) OpenCode 스키마 호환성: V2 `mcp.servers.<name>` vs legacy `mcp.<name>` 불일치 — Step 3 착수 시 `opencode v2.5.1` 실측으로 신규 파일 스키마 확정, 기존 파일은 발견 위치 보존.
- R-2 (spec §9.3 R-2) 수제 JSONC/TOML 파서 손상 위험: 주석·멀티라인·이스케이프 오류 — Step 2 단위 테스트·파싱 실패 무수정·원본 서식 보존 검증으로 차단.
- R-3 (spec §9.3 R-3) 번들 크기 500KB 상한 근접: 194,000 bytes에서 파서·감지 모듈 추가 — Step 9 `pnpm build` 크기 검증으로 차단, 초과 시 모듈 경량화.
- R-4 (spec §9.3 R-4) 원자적 쓰기·홈 백업 실패(Windows rename·권한): Step 4 실패 주입 테스트 + Step 6 쓰기 실패 시 경고·계속(D-07)으로 완화.
- R-5 (spec §9.3 R-5) 승인 요약 홈 경로 표시(`../../..`) 회귀: Step 5 단위 테스트로 차단.
- R-6 (spec §9.3 R-6) 기존 정확 일치(`toEqual`) args/help 테스트 회귀: Step 1·Step 8에서 동시 갱신.
- R-7 (spec §9.3 R-7) 미문서화 env 지표·프로젝트 파일 없는 클라이언트 미감지: D-01 의도된 skip + 수동 안내, Step 3 감지 테스트로 범위 확인.
- R-8 (spec §9.3 R-8) 실제 홈 설정 오염: 임시 디렉터리·주입 `homeDir`·`createCapture()` 패턴(NFR-8)으로 차단.
- R-9 (spec §9.2 A-3·A-4) env 특정 시 프로젝트 로컬 파일 부재 처리·Antigravity 홈 전역 위치(구 경로/workspace 경로 혼재): Step 3 착수 시 규칙 확정·테스트 고정, D-03과 상충하지 않도록 홈 전역 기록 유지.
- 파급: `packages/cli/src/approval.ts` 타입 변경은 `cli.ts`·`init.ts`·기존 테스트에 전파되나 `packages/shared`·`packages/daemon`·`packages/mcp-server` 무영향. 루트 `opencode.json:1-10` 구 경로는 자동 수정 대상 아님(README 안내만). `init` 서브커맨드는 자동 등록 제외(D-06).
- 결정 반영: intent D-01~D-10 전부 채택, 폐기 대안(spec §9.1) 미적용.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 0 착수 전 확인: spec §10 0건·baseline] --> B[Step 1 args.ts --no-mcp + args.test.ts]
  B --> C[Step 2 mcp-config.ts JSON/JSONC/TOML 편집 + 테스트]
  C --> D[Step 3 mcp-clients.ts: env 감지 → 프로젝트 파일 추정 → 미감지 확인]
  D --> E[Step 4 atomic-write.ts: tmp+rename / 홈 .bak_YYYYMMDD_HHMMSS]
  E --> F[Step 5 approval.ts ChangeSummary·formatChangeSummary·requestApproval 통합]
  F --> G[Step 6 cli.ts runDev: 감지·계획 → 승인 요약 → 승인/--yes/--dry-run]
  G -->|"미감지"| G1[쓰기 0건 + 수동 설정 안내 → dev 기동]
  G -->|"--no-mcp"| G2[MCP 계획·쓰기 생략 → dev 기동]
  G -->|"--dry-run"| G3[예정만 출력·쓰기 0건 → exit 0]
  G -->|"승인(yes/TTY y)"| H[원자적 쓰기: 프로젝트 로컬 백업 없음 / 홈 전역 백업]
  H -->|"쓰기 실패"| H1[경고 1줄 + 수동 설정 안내 → dev 기동 계속]
  H -->|"성공"| I[dev 서버 기동]
  G -->|"비TTY 거부"| J[exit 1 · 파일 무수정]
  E --> K[Step 7 uninstall: 프로젝트 로컬 csspicker 제거 + 홈 수동 안내]
  C --> L[Step 8 help·README §5.3 갱신]
  I --> M[Step 9 전체 검증: test·typecheck·build ≤500KB·lint:invariants·format:check·lint·test:scripts]
  K --> M
  L --> M
  M --> N[정합성 1-pass → result.md]
```
