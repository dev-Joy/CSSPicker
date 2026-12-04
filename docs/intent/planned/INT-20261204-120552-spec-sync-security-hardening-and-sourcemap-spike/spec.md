# Spec: 통합 Spec 동기화·보안/계약 보완·도구 채택 및 역매핑 스파이크
- Intent: [INT-20261204-120552](intent.md) | Status: planned | 작성일: 2026-12-04
- Intent updated_at: 2026-12-05T01:05:29+09:00

## 1. 개요
- **배경 및 목적**: 통합 3개 문서군(`INT-20261204-014556`·`014557`·`014558`) 사이의 드리프트(`A-11` `debugger` 필수 권한, MCP 4종 소급 누락, §3.1 "미존재" 서술 ↔ 실제 스캐폴딩 불일치)와 보안·계약·실행 리스크(영속 토큰 ↔ `/pair` 탈취, `SKILL.md` 프롬프트 인젝션, `GET` `claim` 부작용, 포트 프로브 미비, `rawCss` JSX·프리뷰 `!important`, Next 역매핑 미실증, 운영/온보딩)를 코어 본구현(Step 2) 착수 전에 해소한다.
- **원 요구 요약**: 3개 통합 spec의 최종 통합 보완 목록 `#1~#11`, 보완 도구 채택 매트릭스, Risk-First 실행 순서(Step 0~5)를 intent로 등록하고 결정을 확정해 착수 전 동기화·스파이크 기반을 마련한다(출처: 대화 요청) + `[IDEA-20261204-173607]` 네 요구 묶음을 `INT-20261204-181100` 경유로 통합(2026-12-04 사용자 결정, 181100은 cancel).
- **확정 전제**: intent 미해결 질문 `#4`·`#5+#6`·`#8`·도구 매트릭스·A2·G1~G5 전부 `[x]` 확정. 도구 매트릭스 중 Hono 채택은 번복(D-05 — `node:http + ws` 유지). 스파이크 매트릭스는 D-13으로 6매트릭스(Next 16 추가), 문서 정합성 자동 검사는 D-15로 T-06에 포함.
- **현행 진행(D-14, 2026-12-05)**: 사용자가 미커밋 WIP를 ① 구현 진행분으로 인정했고, ① intent에 D-22(SidePanel claimed 강제 해제 → 기존 `POST /changes/release`)·D-23(`/pair?code=` 토큰 자동 수령 + 같은 포트 `/health` 인증 검증 후 저장, 복사 폴백)·D-24(① T-05 경로 정규화기는 본 intent T-07/T-08 이후)가 반영됐다. T-03~T-05는 문서 정합화 라운드 2로 완료(2026-12-04).
- **본 명세의 산출 범위**: Step 0(문서 동기화 T-03~T-05 + 가드레일·문서 정합성 검사 T-06)과 Step 1(역매핑 스파이크 T-07 → 확정 T-08)의 기술 규격·완료 기준. T-02(본 spec/plan 재작성)는 본 문서로 충족된다.
- **인계 지시(원문 요지)**: T-02~T-08 전부 완료(2026-12-05). T-03~T-05 문서 정합화 완료(2026-12-04), T-06 가드레일(`.oxlintrc.json` overrides 4종 + `verify-invariants.mjs`)·`verify-docs.mjs` 구축 완료, T-07 6매트릭스 스파이크 실측(클라이언트 mapped 6/6·ground truth 6/6, RSC는 경로만 5/5) 완료, T-08 ① §6.6.2·`stacktrace-parser`·`css-tree` 채택 확정(둘 다 미채택) 완료. 결과는 `spike-report.md`·D-16 참조. 기존 문서군 상태 전이·데몬 동작 코드 수정은 하지 않는다.

### 1.1 통합 보완 목록 `#1~#11` ↔ FR 대응
| # | 보완 항목 | 대상 문서군 | FR | 태스크 |
| :--- | :--- | :--- | :--- | :--- |
| `#1` | `A-11` `debugger` 필수 권한 드리프트 제거(문서만) | ②, ① intent | FR-01 | T-03·T-04 |
| `#2` | ① intent 소급(`A-06~A-11`, MCP 4종, T-08 미완료 유지) | ① | FR-02 | T-03 |
| `#3` | §3.1 스캐폴딩 현황 현행화 | ①②③ | FR-03 | T-03~T-05 |
| `#4` | `scope`별 수정 위치(+G1 `definitionLocation`, G2 `.map()`) | ①②③ | FR-04 | T-03~T-05 |
| `#5+#6` | 영속 토큰·`--rotate-token`·`/pair?code=` 1회용·`pair` CLI·포트 프로브·`runtime.json` 축소(A2) | ①③ | FR-05 | T-03·T-05 |
| `#7` | 보안·프로토콜(`SKILL.md` 순수 데이터, WS 기충족 명시, `POST /changes/claim`, `X-CSSPicker-Token`, claim 타임아웃) | ①③ | FR-06 | T-03·T-05 |
| `#8` | `rawCss`+JSX 변환·프리뷰 `!important`·입력 거부 경계 | ②③ | FR-07 | T-04·T-05 |
| `#9` | Vite + React 19 + Next 15 + Next 16(D-13) `_debugStack` 역매핑 스파이크(6매트릭스) | 스파이크 → ① §6.6.2 | FR-12 | T-07·T-08 |
| `#10~#11` | 운영/온보딩(`bin`·README·Windows `icacls`·`https://localhost`·`mcp-servers.json` 경로) | ①③ | FR-08 | T-03·T-05 |
| (도구) | 보완 도구 채택 매트릭스 선갱신(Hono 번복) | ① §2·§3.2 | FR-09 | T-03·T-08 |
| (정합) | ① 내부 모순 정정(상태 다이어그램/표, E 번호, "3단 확정", E-19) | ① | FR-10 | T-03 |
| (가드) | `oxlint` `no-restricted-imports` + `scripts/verify-invariants.mjs` | 루트 | FR-11 | T-06 |
| (문서) | 문서 정합성 자동 검사 `scripts/verify-docs.mjs`(D-15) | 루트 → `docs/intent/` | FR-13 | T-06 |

> 문서군 약칭: ① = `INT-20261204-014556-core-contract-bridge-daemon`, ② = `INT-20261204-014557-extension-picker-editor-ui`, ③ = `INT-20261204-014558-fixture-e2e-and-csspicker-skill`.

### 1.2 Risk-First 실행 순서 Step 0~5
| Step | 내용 | 소관 | 본 intent 범위 |
| :--- | :--- | :--- | :--- |
| Step 0 | 문서 동기화·보안/계약 보완·도구 채택 + 가드레일·문서 정합성 검사 | 본 intent (T-03~T-06) | 포함 |
| Step 1 | 역매핑 스파이크 + ① §6.6.2·`stacktrace-parser`·`css-tree` 확정 | 본 intent (T-07·T-08) | 포함 |
| Step 2 | 코어 본구현(claim 분리·영속 토큰·`definitionLocation`·claim 타임아웃 등 코드 반영) | ① `014556` | 범위 밖 |
| Step 3~4 | 2D/3D 피커·에디터 UI 본구현 | ② `014557` | 범위 밖 |
| Step 5 | 전체 Fixture E2E·`zAgentSet` `z_skill_csspicker` 배포 | ③ `014558` | 범위 밖 |

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
1. **Step 0 문서 동기화(T-03~T-05)**: ①②③의 `intent.md`·`spec.md`·`plan.md`에 FR-01~FR-10 반영. ① 갱신은 `z_skill_intent_to_specplan` 재실행 경로를 따르며, `AGENTS.md §4-2`에 따라 ① spec(§2·§3.2·§6)을 ②③보다 먼저 갱신한다. ③ 완료 시 `docs/intent/INDEX.md` 재작성.
2. **가드레일(T-06)**: `.oxlintrc.json` `no-restricted-imports` + 신규 `scripts/verify-invariants.mjs` + 신규 `scripts/verify-docs.mjs`(D-15) + 연동 루트 `package.json` 스크립트(`pnpm lint` 체인 또는 `lint:docs`).
3. **Step 1 스파이크(T-07)·확정(T-08)**: 격리 하네스에서 §6.9 6매트릭스(Vite + React 19 + Next 15(Webpack `webpack-internal://`·Turbopack `[project]/`·RSC `rsc://React/Server/`) + Next 16(Turbopack 기본·`--webpack`), D-13) `_debugStack → file:line:column` 실증, `css-tree` content script 번들 실측, 결과로 ① §6.6.2·`stacktrace-parser`·`css-tree` 채택 확정 및 `THIRD_PARTY_NOTICES.md` 정리(신규 의존성 해당 시).

### Out-of-scope
- 데몬/MCP/Extension 동작 코드 변경(claim 분리, 영속 토큰, `pair` CLI, `--rotate-token`, `/health` `service`, 포트 프로브, `definitionLocation`, claim 타임아웃 `7200000`, `runtime.json` 축소) — ① `014556` Step 2 소관(본 intent는 문서 계약만 확정).
- 2D/3D UI 본구현(② Step 3~4), 전체 Fixture E2E·`zAgentSet` 배포(③ Step 5).
- 기존 intent(①②③)의 폴더 상태 전이(`active`/`done`) — 사용자 승인 없이 금지. ① T-08 완료 표기는 구현·AC 검증 후에만(D-09).
- `debugger` 소스 권한 변경 태스크(코드 기충족 — D-08), WS `handleProtocols` 신규 구현(기충족 — D-07).
- 데몬 HTTP 프레임워크 교체(Hono 등) — D-05로 번복.
- 문서 동기화 태스크(T-03~T-05)에서 소스 코드·`docs/works/`·새 의존성 변경.

## 3. 영향 시스템 · 모듈 · 데이터
> 아래 코드 `경로:라인`은 `zAgent-researcher` 실측(2026-12-04, 저장소 루트 상대경로) 값이다. ①②③ 문서 라인은 미커밋 수정 중이므로 섹션 번호로 지정하고, T-03~T-05 착수 시 해당 문서군 specplan 재실행에서 재실측한다.

### 3.1 루트 스캐폴딩 현황
- `package.json:3` version `"0.1.8"`(2026-12-05 실측, 커밋 후 변동 가능), `:6` `packageManager` `pnpm@10.26.1`, `:7-9` engines node `>=22.12`, `:10-19` scripts(`lint`=`oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs`:11, `lint:invariants`:12, `lint:docs`:13, `format`=`oxfmt packages scripts`:14, `format:check`=`oxfmt --check packages scripts`:15, `typecheck`=`pnpm -r typecheck`:16, `test`=`pnpm -r test`:17, `build`=`pnpm -r build`:18), `:20-26` devDeps(`@types/node` `^22.20.7`, `oxfmt` `^0.81.0`, `oxlint` `^1.96.0`, `typescript` `^6.0.3`, `vitest` `^5.1.2`).
- `pnpm-workspace.yaml:2-3` `packages/*`, `apps/*`(`apps/` 디렉터리 미존재).
- `.oxlintrc.json:3` plugins `react,typescript,oxc`; `:5` `react/rules-of-hooks` error; `:6` `react/only-export-components` warn; `:8-16` ignorePatterns(`examples/**`:15 포함); `:17-` `overrides` 4종(`shared` `:19`, `daemon` `:36`, `mcp-server` `:53`, `extension` `:70`)에 `no-restricted-imports` **존재**(`shared`는 `zod` 외 런타임 금지, `daemon`/`mcp-server`는 역방향 의존 금지, `extension`은 Node 내장 모듈 금지).
- `tsconfig.base.json:3-11` target es2023, `verbatimModuleSyntax`, `strict`, `erasableSyntaxOnly` 등.
- `THIRD_PARTY_NOTICES.md` 런타임 `:9-14`(zod, @jridgewell/trace-mapping, ws, @modelcontextprotocol/sdk, react, react-dom), 개발 `:20-33`(typescript, vitest, oxlint, oxfmt, @types/node, @jridgewell/gen-mapping, @types/ws, wxt, @wxt-dev/module-react, tailwindcss, @tailwindcss/vite, @types/react, @types/react-dom, happy-dom). Hono 계열 없음.
- 루트 `scripts/` **존재**(`scripts/verify-invariants.mjs`·`scripts/verify-docs.mjs` 2종, `oxfmt` 포맷 대상), `docs/intent/planned/INT-20261204-120552-.../spike-report.md` 존재.
- `examples/`, `e2e/`, `docs/works/` 부재.
- `AGENTS.md` §4 헤더 `:27`, `:29` 의존 방향, `:30` 공유 계약 변경 순서(§4-2), `:31` TS 문법, `:32` export, `:33` 명명·테스트 위치(E2E 루트 `e2e/`), `:34` 보안 불변, `:35` 검증 범위.

### 3.2 `packages/shared`
- `src/constants.ts`: `DAEMON_HOST` `'127.0.0.1'`(2), `DEFAULT_PORT` `19520`(3), `PORT_RANGE_END` `19529`(4), `TOKEN_HEADER` `'x-csspicker-token'`(5), `WS_PATH` `'/ws'`(6), `WS_PROTOCOL` `'csspicker'`(7), `WS_TOKEN_PROTOCOL_PREFIX` `'csspicker.token.'`(8), `RUNTIME_DIR_NAME` `'.csspicker'`(9), `RUNTIME_FILE_NAME` `'runtime.json'`(10), `PAIRING_TOKEN_FILE_NAME` `'pairing-token'`(12), `CLAIM_TIMEOUT_MS_DEFAULT` `7_200_000`(13, 2026-12-05 실측), `TERMINAL_RETENTION_MS` `3_600_000`, `PREVIEW_STYLE_ID` `'__csspicker_preview__'`.
- `src/schemas/runtime-file.ts:4-8` `{ pid, port, version }`(토큰 필드 없음 — A2 목표 일치).
- `src/schemas/react-target.ts:5-9` `ComponentNodeSchema { name, location?, definitionLocation?, isUserCode }` — **`definitionLocation` 존재**(G1·D-21①, `:8`); `:18-26` `ReactTargetSchema { reactVersion?, fiberKey, location, componentChain, slotSelector, scope, fingerprint? }`.
- `src/schemas/http.ts:16-21` `HealthResponseSchema { ok, version, service: 'csspicker-daemon', pendingCount, claimedCount }` — **`service` 존재**(`:18`, Extension 포트 프로브 식별자).
- `src/schemas/mcp.ts:23-27` 오류 코드 `daemon-not-running`, `daemon-unreachable`, `daemon-token-mismatch`.
- `src/queue/transitions.ts:8-14` `draft→pending`, `pending→claimed/applied/skipped`, `claimed→pending/applied/skipped`, `applied/skipped` 종결; `:21` `canDelete` pending만.

### 3.3 `packages/daemon/src`
- `server.ts:3` `node:http` `createServer` import, `:166` 토큰 발급(`deps.generateToken()`), `:252-253` `createServer` 핸들러, `:274` `writeRuntimeFile(homeDir, { pid: deps.pid, port, token }, deps.fs)`.
- `routes/changes.ts`: `POST /changes` `:34-35`; `GET /changes/pending` `:51-52`, claim 쿼리 파싱 `:59`, `store.listPending({claim})` `:70-75`(격리→limit→claim, 주석 `:60`); `POST /changes/applied` `:82-83`; `POST /changes/release` `:95-96`; `DELETE /changes/:id` `:108-109`; `GET /changes` `:117-118`; **`POST /changes/claim` 미존재**.
- `routes/health.ts:15` `{ ok: true, version, ...store.counts() }` — `service` 없음.
- `routes/pair.ts:10-17` `GET /pair` auth `'host-only'`(12), **`code` 파라미터 미존재**, 메모리 토큰 `renderPairPage`(14); `pair-page.ts:39` 토큰을 HTML input value에 포함, `:46-57` nonce 스크립트 클립보드 복사, `:65-72` CSP·`no-store`.
- `token.ts:3-6` 32바이트 base64url **기동마다 재발급**; 영속 `pairing-token`·rotate **미존재**(전 패키지 grep 0건).
- `runtime-file.ts:11-12` `0700`/`0600`; `:37-59` tmp→chmod→rename; `:61-72` `writeRuntimeFile {pid,port,token}`; `:89-104` pid 일치 시만 삭제.
- `security.ts`: 토큰 헤더 `TOKEN_HEADER` `:81`; Host `:42-43` `127.0.0.1:<port>`; Origin `:36,46-55` `chrome-extension://[a-p]{32}` + extensionIds; 판정 순서 `:61-71` Host403→Origin403→토큰401; `:87-88` `checkHostOnly`; `CSSPICKER_EXTENSION_IDS` `config.ts:31-47,73`.
- `ws-hub.ts:43` `handleProtocols` → `'csspicker'`만 반환(주석 `:42`) — **기충족(D-07)**; `:59-69` `csspicker.token.<token>`에서 토큰 추출(`csspicker` 동반 시만).
- `config.ts:54-57` `CSSPICKER_PORT`(기본 `19520`), `:58-59` 창 내 자동할당; `:60-68` `CSSPICKER_CLAIM_TIMEOUT_MS`.
- `bin.ts:30-35` 배너 1회 출력; **`pair` 서브커맨드·`--rotate-token` 미존재**(argv 파싱 없음). `startup-banner.ts:19-28` TTY면 stdout에 URL·`/pair`·토큰, `:30-37` 비TTY면 stderr에 URL·`/pair`만(토큰 미출력).
- `package.json:5-7` bin `csspicker-daemon` `./dist/bin.js`, `:23` start `node dist/bin.js`, `:25-30` deps `@csspicker/shared`·`@jridgewell/trace-mapping`·`ws`·`zod`(Hono 없음), `:31-34` devDeps.
- `process.cwd`: daemon/src·mcp-server/src 비테스트 0건.

### 3.4 `packages/mcp-server`
- `src/tools.ts:15-18` 도구 4종, registerTool `:41,:54,:67,:96`.
- `src/runtime-discovery.ts:56-80` 토큰 출처 `runtime.json`(pid 생존 판정), `pairing-token` 미사용; homeDir `src/index.ts:12`.
- `src/daemon-client.ts:112` 헤더 `{ [TOKEN_HEADER]: runtime.token }`; claim `:249-257` `GET /changes/pending?claim=`; applied POST `:260`; release POST `:265`.
- `src/errors.ts:4-5` hint `pnpm --filter ./packages/daemon start`, `:7-11` `createMcpToolError`; `package.json:5-7` bin `csspicker-mcp` `./dist/index.js`.

### 3.5 `packages/extension`
- `wxt.config.ts:11` permissions `['sidePanel','activeTab','debugger','storage']`; `:12` host_permissions `LOCAL_MATCHES`(`lib/constants.ts:2-6`: 127.0.0.1, localhost, [::1]).
- `entrypoints/content.ts:8-10` ISOLATED·allFrames·document_start; `entrypoints/main-world.content.ts:8-11` world MAIN·allFrames·document_start(존재 ≠ ① T-08 완료 — D-09).
- `scripts/verify-manifest.mjs`: debugger·storage permissions `:23-26`, 선택 권한에 debugger 금지 `:30`, MAIN+all_frames `:43`, ISOLATED+all_frames `:46`; `package.json:8` build에서 실행.
- `lib/daemon-client`: 포트는 저장 pairing `{port,token}`만(`daemon-fetch.ts:43-44,69`; `connection.ts:64`); **기본 `19520` 폴백·`19520~19529` `/health` 프로브 미구현**; `/health`는 401 판별용(`connection.ts:19,174-177`); 저장 키 `csspicker.pairing`(`lib/constants.ts:12`, `pairing-store.ts:29-44`); **페어링 입력 UI 미구현**(savePairing 비테스트 호출 0건); 헤더 `daemon-fetch.ts:57`, WS 서브프로토콜 `connection.ts:67-68`.
- `lib/fiber/resolve-react-target.ts:14` 위치 우선순위 `_debugSource>_debugStack>_debugInfo`; `:225-241` owner location = 호출부; **컴포넌트 함수 정의 위치 산출 미구현**(G1 대상).
- `entrypoints/sidepanel/App.tsx`(42줄) 최소 셸; ② 모듈(preview, edit-store, diff, hover-pin, layer-3d, overlay) 전부 미존재.

### 3.6 외부 저장소 `zAgentSet`(읽기 전용 참조)
- `src/mcp/mcp-servers.json`(41줄): codegraph `:4`, aside `:11`, mariadb `:17`, stitch `:25`, playwright `:33`; csspicker·domirror 없음. `src/skills/z_skill_csspicker/` 없음. `update.sh`는 `sync.sh sync` 래퍼.

### 3.7 수정 대상 문서(섹션 지정)
- ①: `intent.md`(MCP 4종·D-18 debugger·T-08 상태), `spec.md` §2 도구 스택·§3.1·§3.2·§6.1.2 `ComponentNode`·§6.1.9 scope 판정·§6.3 상태 전이·§6.4.3 포트·토큰·§6.4.4 HTTP 엔드포인트·§6.4.5 WS·§6.4.6 Extension 연결·§6.5-5 실행 명령·§6.6.2 경로 정규화·§6.7 `A-11`·§7 E-19·§9.2 `A-06~A-11`, `plan.md`.
- ②: `intent.md`(제약·D-04·T-06의 선택 권한 서술), `spec.md` §3.1·FR-04·FR-09·§6.1 매니페스트·§6.3 프리뷰·AC-06·E-08, `plan.md`.
- ③: `spec.md` §3.1·NFR-05·§6.3 `SKILL.md` 정책·§6.3.4 scope/`rawCss`·§6.4 `mcp-servers.json`, `plan.md`.
- intent 원문 참조 앵커(섹션 지정 — 줄번호 참조 금지, D-15): ① intent frontmatter `status`·D-15·D-16·D-18·T-08, spec §3.1·§3.2·§6.1.10·§6.4.3·§6.4.4·§6.7, plan §2 Step 7·§3; ② intent `## 제약`·D-04·T-06, spec §2·§3.1·FR-04·FR-09·§6.1·§6.3·E-08·AC-06, plan §1·§2·§3; ③ spec §3.1·§6.3.3·§6.3.4.

## 4. 기능 요구사항 (FR-n)
- **FR-01 (`#1` debugger 문서 정합화)**: ② `intent.md`·`spec.md`(FR-09·§6.1·AC-06)·`plan.md`와 ① `intent.md` D-18에서 선택 권한 선언(`optional_permissions`) 및 런타임 권한 요청(`chrome.permissions.request`) 서술을 제거하고 "`debugger`는 필수 `permissions`(`A-11`), `wxt.config.ts:11`·`verify-manifest.mjs:23-26,30`로 검증"으로 통일한다. 소스 권한 변경 태스크는 두지 않는다(D-08).
- **FR-02 (`#2` ① intent 소급)**: ① `intent.md`에 MCP 도구 4종(`list_pending_changes`·`mark_changes_applied`·`get_screenshot`(선택)·`release_changes`)과 `A-06~A-11` 확정 내역을 반영한다. ① 상태는 `planned`, T-08은 `[ ]` 미완료 유지(D-09) — content entrypoint 존재를 완료 근거로 쓰지 않는다.
- **FR-03 (`#3` §3.1 현행화)**: ①②③ `spec.md` §3.1을 본 spec §3.1~§3.5 실측 현황으로 갱신한다(루트 설정·`packages/{shared,daemon,mcp-server,extension}` 존재, `content.ts`·`main-world.content.ts` 존재, `scripts/` 2종·`spike-report.md` 존재, `examples/`·`e2e/`·`apps/` 부재, Extension 페어링 UI·포트 프로브·② 모듈 미구현).
- **FR-04 (`#4` scope 위치 + G1·G2)**: ①(§6.1.9)·②(scope UI)·③(§6.3.4)에 §6.5 매핑을 통일하고, ① §6.1.2 `ComponentNode`에 `definitionLocation`(`file:line:column`) 필드 추가(데몬이 Source Map·함수명으로 산출·앵커 검증)를 명세하며 ③의 `scope=component` 반영 기준을 `definitionLocation`으로 둔다(G1). `.map()` 반복 리스트의 특정 행 단독 수정은 범위 밖으로 명시하고, `instanceCount >= 2`에서 `instance`는 호출부 전체 영향으로 안내·특정 행 의도는 `note`로 전달(계약 변경 없음, G2).
- **FR-05 (`#5+#6` 영속 토큰·페어링·포트 프로브, A2/D-12, G3)**: ① §6.4.3·§6.4.6·§6.4.4(`/health`)·§6.1(`runtime-file`)·§7(E-19)을 §6.2~§6.3 계약으로 갱신한다 — `~/.csspicker/pairing-token`(`0600`) 영속, `--rotate-token` 재발급, 60초 1회용 코드 `GET /pair?code=<one-time>`, 운영 `csspicker-daemon pair` CLI, `runtime.json` `{ pid, port, version }`(token 제거), MCP 토큰 출처 `pairing-token`, `/health` `service: "csspicker-daemon"`, Extension 포트 프로브, `401` 시 재페어링. ③ NFR-05·E2E 절에 임시 홈 `pairing-token`을 SW `chrome.storage.local`에 직접 주입(제품 코드 테스트 훅 없음)을 반영한다.
- **FR-06 (`#7` 보안·프로토콜, D-06·D-07·G4·G5)**: ① §6.4.4에 `POST /changes/claim` 분리·`GET /changes/pending` 읽기 전용(query claim 폐기), ① §6.4.5에 WS `handleProtocols` `'csspicker'` 단독 에코를 "구현 기충족(`ws-hub.ts:43`)" 명시, ①③ 전체에 HTTP 인증 헤더 `X-CSSPicker-Token` 단일 표기(G5), ① claim 타임아웃 기본값 `7200000`ms(`CSSPICKER_CLAIM_TIMEOUT_MS` 재정의 유지, heartbeat/extend 미도입, MCP 도구 4종 유지, 정상 중단은 `release_changes` — G4), ③ §6.3에 `PendingChange` 문자열(`note`·`rawCss`·`textSnippet`) 순수 데이터 취급·지시로 해석 금지, ③ MCP 4종·`POST /changes/claim` 반영.
- **FR-07 (`#8` rawCss+JSX·프리뷰)**: ③ §6.3.4의 "JSX 전략 시 `rawCss` skipped"를 §6.6 변환 허용 규칙으로 교체하고, ② §6.3에 프리뷰 선언 단위 `!important` 규칙을 명시하며, ② E-08(입력 검증 = 규칙 주입 차단 구문만 거부)과 ③ "변환 불가 구문 `skipped`"(소비자 판단)의 경계를 양 문서에 명시한다.
- **FR-08 (`#10~#11` 운영/온보딩)**: ① §6.5-5·③ §6.4에 `bin`(`csspicker-daemon`·`csspicker-mcp`) 실행 명령, Windows `icacls` 소유자 전용 ACL(대상: `pairing-token`·`runtime.json` 두 파일), `https://localhost` 매칭 범위, `mcp-servers.json` 경로 전제(`zAgentSet` `src/mcp/mcp-servers.json`에 csspicker 항목 부재), README 온보딩 안내를 보완한다.
- **FR-09 (도구 채택 매트릭스 선갱신)**: `AGENTS.md §4-2`에 따라 ① §2·§3.2에 §6.7 매트릭스를 선갱신한다. 데몬 HTTP는 `node:http + ws` 유지(D-05). 신규 런타임/개발 의존성 추가가 확정되는 경우에만 `THIRD_PARTY_NOTICES.md`에 고지한다(T-03 시점 신규 의존성 0건 예상, `@modelcontextprotocol/inspector`는 `npx` 사용으로 고지 불요).
- **FR-10 (① 내부 정합 정정)**: ① §6.3 상태 다이어그램과 전이 표를 `transitions.ts:8-14`(pending→applied/skipped 허용) 기준 하나로 통일, domirror 예외 번호는 "domirror E-10"처럼 접두 표기, "3단 확정" 실제 우선순위(수동 > 절대경로 > 포트 cwd > 교차확인) 명시, E-19 "재기동 시 토큰 변경" 서술을 영속 토큰 기준으로 정정한다.
- **FR-11 (가드레일, T-06)**: `.oxlintrc.json`에 `no-restricted-imports`(①`shared`의 `zod` 외 런타임 import 금지 ② `extension`의 Node 내장 모듈 import 금지 ③ 역방향 패키지 의존 금지)를 추가하고, `scripts/verify-invariants.mjs`(§6.8)를 신규 작성해 루트 `package.json` 스크립트로 연동한다.
- **FR-12 (`#9` 역매핑 스파이크·확정, T-07·T-08, D-13)**: 1일 타임박스(6매트릭스 기준)·격리 하네스에서 §6.9 6매트릭스 `_debugStack → file:line:column` 실증과 `css-tree` content script 번들 실측을 수행하고, 결과로 ① §6.6.2 경로 정규화·`stacktrace-parser` 채택 여부·`css-tree` 채택/폴백을 확정한다. 각 매트릭스는 실측 설치 버전(`next`·`react`·`react-dom`·`vite`·번들러 모드)을 리포트에 고정 기록한다.
- **FR-13 (문서 정합성 자동 검사, T-06, D-15)**: 신규 `scripts/verify-docs.mjs`(Node 내장 모듈만)를 작성해 `pnpm lint` 체인 또는 `lint:docs` 스크립트로 연결하고, `docs/intent/{planned,active,hold}/**`를 대상으로 §6.10 규칙(`updated_at` 일치, AC-13 엄격 금지 패턴, `D-n`·`T-nn`·`AC-nn` 교차 참조 실존, 줄번호 참조 0건, ① §6.4.4 미등재 엔드포인트 0건, `[초안]` 수 경고 보고)을 검사한다. 위반 시 Exit 1 + `파일:라인 규칙명`. 초기 도입 시 기존 문서 위반이 남아 있으면 §6.10 경고 모드 규칙을 따른다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (보안 불변식)**: `AGENTS.md:34` — 토큰은 로그·stdout·커밋 노출 금지(대화형 TTY 1회 출력만), `~/.csspicker/` 파일 `0600`(Windows `icacls` 소유자 전용), 데몬 `127.0.0.1` 바인딩 전용. `/pair`는 유효 1회용 코드 없이 토큰을 반환하지 않는다. 영속 토큰은 `/pair` 1회용 코드 보호와 반드시 결합한다.
- **NFR-02 (선갱신·고지 순서)**: `AGENTS.md:30` §4-2 — 공유 계약·도구 스택은 ① spec(§2·§3.2·§6) 선갱신 후 ②③·코드 반영. 다른 패키지에서 계약 타입 재정의 금지.
- **NFR-03 (번들 상한)**: `css-tree`는 content script 번들 증분 실측 후 과대 시(판정 기준: gzip 증분 50KB 초과 또는 프로젝트 번들 예산 초과) 경량 선언 파서로 폴백한다.
- **NFR-04 (인코딩·문법)**: `AGENTS.md` §2 — UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행·2-space; TS는 `erasableSyntaxOnly`·`verbatimModuleSyntax`·Node 대상 `.js` 확장자.
- **NFR-05 (문서 최신성)**: ①②③ `intent.md` 요구 변경 시 `updated_at` 갱신 + 해당 `spec.md`·`plan.md` `Intent updated_at` 문자열 완전 일치, `.bak` 0건, 상태 변경 시 `INDEX.md` 전체 재작성.
- **NFR-06 (재현 환경)**: macOS(zsh), `/Users/dev-juhee/dev-Joy/CSSPicker`, `pnpm@10.26.1`·node `>=22.12`, TypeScript `^6.0.3`, `oxlint` `^1.96.0`, `oxfmt` `^0.81.0`, `vitest` `^5.1.2`, 스파이크는 Vite + React 19 · Next 15(Webpack·Turbopack·RSC) · Next 16(Turbopack 기본·`--webpack`), npm 실측(2026-12-04, D-13): next latest `16.5.0`(15.x 최신 `15.5.29`, backport 태그), react `19.3.1` / `18.3.1`, antd `6.7.2` / `5.29.3`, @mui/material `9.6.0` / `5.18.0`(8.x 정식판 없음), tailwindcss `4.3.5`, vite `8.4.1`, @playwright/test `1.65.2`, wxt `0.21.5`; 조사 기준일 `2026-12-04`.
- **NFR-07 (코드 변경 경계)**: 본 intent의 코드 변경은 `.oxlintrc.json`·`scripts/verify-invariants.mjs`·`scripts/verify-docs.mjs`·연동 `package.json` 스크립트·격리 스파이크 하네스로 한정한다.

## 6. 인터페이스 · 데이터 스키마
> `[확정]`=사용자 결정 반영, `[초안]`=T-03에서 ① spec 확정. 모든 코드 반영은 ① Step 2 소관.

### 6.1 `[확정]` HTTP claim 분리·인증 헤더 (D-06·G4·G5 → ① §6.4.4)
- `GET /changes/pending`: 읽기 전용. query `claim` 파라미터 폐기(현행 `routes/changes.ts:59`·`daemon-client.ts:249-257` 제거 대상).
- `POST /changes/claim`: pending → claimed 전이 전용. `[초안]` 요청 본문은 현행 GET 파라미터(`limit`·`workspaceRoot`)를 이관, 응답은 현행 pending 응답 스키마 재사용 — 최종 스키마는 T-03에서 ① §6.4.4·`packages/shared/src/schemas/http.ts` 계약으로 확정.
- 인증: 모든 보호 엔드포인트는 헤더 `X-CSSPicker-Token: <pairing-token>`(상수 `TOKEN_HEADER` `'x-csspicker-token'`) 단일. 별도 Bearer 형식 인증은 정의하지 않는다(G5, 코드 변경 없음).
- claim 타임아웃: `CLAIM_TIMEOUT_MS_DEFAULT` `600_000` → `7200000`ms, `CSSPICKER_CLAIM_TIMEOUT_MS` 재정의 유지, heartbeat/extend 없음, 정상 중단은 `release_changes`(G4).

### 6.2 `[확정]` 영속 토큰·페어링 (#5+#6·A2·G3 → ① §6.4.3·§6.1)
- 토큰 파일 `~/.csspicker/pairing-token`(`0600`, Windows `icacls`). 없으면 생성(**[초안]** CSPRNG 32바이트 hex 인코딩 64자 — 현행 `token.ts:3-6` base64url에서 전환, ① A-16), 재기동 시 재사용, `--rotate-token` 시 재발급·덮어쓰기(기존 세션 무효).
- `~/.csspicker/runtime.json` = `{ pid, port, version }`(token 필드 제거, 포트 디스커버리 전용). 기존 `runtime.json`의 token 필드는 무시·제거.
- MCP 프록시 토큰 출처 = `pairing-token`(현행 `runtime-discovery.ts:56-80`의 `runtime.json` 출처 대체).
- 1회용 코드: TTL 60초·1회 소비. 기동 시 대화형 TTY에만 `http://127.0.0.1:<port>/pair?code=<one-time>` 출력(로그·파일 금지). 운영 비TTY 데몬은 `csspicker-daemon pair` CLI가 실행 중 데몬의 **[초안]** `POST /pair/code`(① A-16)로 60초 1회용 코드를 발급해 TTY 출력.
- `GET /pair?code=<one-time>`: 유효 코드 → 페어링 페이지/토큰 전달 후 코드 폐기; 누락·만료·재사용 → 토큰 미노출 거부(**[초안]** `401` `{ error: 'invalid-pair-code' }` — ① A-13, 현행 판정 순서 `security.ts:61-71` 준수).
- Extension: `chrome.storage.local`(`csspicker.pairing`) 토큰으로 `401` 수신 시 "재페어링 필요" 배너 + `/pair?code=` 재페어링.
- E2E: 임시 홈 `pairing-token`을 Service Worker `chrome.storage.local`에 직접 주입(제품 코드 테스트 훅 없음).

### 6.3 `[확정]` Extension 포트 프로브 (→ ① §6.4.6, `/health` 계약)
- 순서: 마지막 성공 포트 → `19520`~`19529` `GET http://127.0.0.1:<port>/health` → 응답 `service: "csspicker-daemon"` 확인 포트로 HTTP/WS 연결.
- `HealthResponseSchema`에 `service: "csspicker-daemon"` 추가(현행 `http.ts:16-21`·`health.ts:15` 미포함).

### 6.4 `[확정·기충족]` WS 서브프로토콜 (D-07 → ① §6.4.5 문서 명시만)
- 클라이언트: `Sec-WebSocket-Protocol: csspicker, csspicker.token.<token>`(접두 `WS_TOKEN_PROTOCOL_PREFIX` `'csspicker.token.'`).
- 서버: `handleProtocols`는 `'csspicker'` 포함 시 `'csspicker'`만 반환, 미포함 시 `false`(`ws-hub.ts:43`). 토큰 프로토콜 문자열은 응답에 에코하지 않는다(`:59-69` 추출만).

### 6.5 `[확정]` scope별 수정 위치 (#4·G1·G2, D-10)
| `scope` | 수정 위치 | 위치 근거 필드 | 비고 |
| :--- | :--- | :--- | :--- |
| `instance` | JSX 호출부 | `reactTarget.location`(호출부, `resolve-react-target.ts:225-241`) | `.map()`·`instanceCount >= 2`면 호출부 전체 영향 안내, 특정 행 의도는 `note` |
| `component` | 컴포넌트 정의 파일 | `ComponentNode.definitionLocation`(`file:line:column`, 신규) | 데몬이 Source Map·함수명으로 산출·앵커 검증 |
| `slot` | `slotSelector` 내부 대상 | `reactTarget.slotSelector` | `slotProps`·하위 선택자 한정 |

### 6.6 `[확정]` rawCss + JSX 변환·프리뷰 (#8)
- `mui-sx-or-slotprops`: `kebab-case: value` → MUI `sx` camelCase(예: `border-radius: 8px` → `borderRadius: '8px'`).
- `jsx-classname`: Tailwind 유틸리티 또는 arbitrary property `[prop:val]`.
- 변환 불가(중첩 선택자, `:hover`/`::before`, `@media`/`@keyframes` 등)만 `skipped` + 사유. 혼합 입력은 가능분 반영·불가분만 skipped.
- 경계: ② 입력 검증(E-08)은 규칙 주입 차단 구문만 거부, ③ 소비자는 변환 불가 구문만 skipped.
- 프리뷰: `PREVIEW_STYLE_ID` `'__csspicker_preview__'` 주입 시 선언 단위 `!important`.

### 6.7 `[확정]` 보완 도구 채택 매트릭스 (D-04·D-05 → ① §2·§3.2)
| 도구 | 결정 | 의존성·고지 |
| :--- | :--- | :--- |
| 데몬 HTTP | `node:http + ws` 유지(D-05 번복 반영) | 기존 `ws` 유지, 추가 없음 |
| `css-tree` | **미채택(+55KB > 50KB)** — T-07 gzip 증분 `+55.0KB`(raw `+196.8KB`), 경량 파서 유지 | 고지 없음 |
| `@modelcontextprotocol/inspector` | dev 전용 `npx` | 의존성·고지 불요 |
| `oxlint` + `scripts/verify-invariants.mjs` | 하이브리드 가드레일 | 기존 `oxlint`, 신규 의존성 없음 |
| `stacktrace-parser` | **미채택(자체 파서)** — 2단 URI 스킴 손실 | 고지 없음 |

### 6.8 `[초안]` `scripts/verify-invariants.mjs`
- Rule `no-process-cwd`: `packages/{shared,daemon,mcp-server}/src/**` + `packages/extension/{entrypoints,lib}/**`(extension은 `src/` 없음)에서 **테스트 파일(`*.test.ts`·`*.test.tsx`) 제외** 후 allowlist 외 `process.cwd()` 검출(현행 0건). allowlist(`PROCESS_CWD_ALLOWLIST`)는 현재 비어 있다.
- Rule `no-duplicate-shared-schema`: 동일 경로(`packages/extension`은 `entrypoints`·`lib`, `shared` 자신은 대상 아님)에서 **테스트 포함** 스캔해 `@csspicker/shared` export 이름(예: `PendingChangeSchema`) 재선언을 검출한다. allowlist 없음.
- 출력·종료: 위반 0건 `Exit 0`, 1건 이상 `파일:라인 [규칙명] 상세` 후 `Exit 1`. Node 내장 모듈만 사용(신규 의존성 없음).

### 6.9 `[확정: T-07 실측 2026-12-05]` 역매핑 스파이크 입출력 (#9, D-13)
- 매트릭스(6종, 기존 4종 유지 + Next 16 2종 추가): ① Vite + React 19(ESM dev sourcemap) ② Next 15 Webpack(`webpack-internal:///...`) ③ Next 15 Turbopack(방어 패턴 `[project]/...`, 실측은 `/_next/static/chunks/*.js` 청크 URL) ④ Next 15 RSC(`about://React/Server/...` 실측, 방어적 `rsc://React/Server/...`) ⑤ Next 16 Turbopack(기본 — `next dev`/`next build`, 방어 패턴 `[project]/`, 실측은 청크 URL) ⑥ Next 16 Webpack(옵트인 — `next dev --webpack`/`next build --webpack`).
- Turbopack 좌표는 청크 `sourceMappingURL` 외부 index map(`sections`)을 `FlattenMap`으로 해석하며, `[project]/`는 6매트릭스 0건으로 방어 규칙만 유지한다.
- 기준 버전(npm 실측 2026-12-04, D-13): Next 15 = `15.5.29`(backport 태그), Next 16 = `16.5.0`(latest), react `19.3.1`, vite `8.4.1`. 출처: Next 16 기본 번들러 Turbopack·webpack 옵트인은 nextjs.org/blog/next-16(2025-10-21). 실제 설치 버전이 다르면 리포트에 실측값을 고정 기록한다.
- 입력: React 19 요소 `_debugStack` 원시 문자열 + 번들러 소스맵. 출력: 프로젝트 상대 `file:line:column` + `mapped`/`fallback`/`unmapped`.
- 기록: 매트릭스별 설치 버전(고정)·번들러 모드·원시 스택 샘플·성공률·정규화 규칙·`stacktrace-parser` vs 자체 파서 비교·`css-tree` gzip 번들 증분.

### 6.10 `[초안]` `scripts/verify-docs.mjs` (D-15)
- 대상: `docs/intent/{planned,active,hold}/**`의 `intent.md`·`spec.md`·`plan.md`. Node 내장 모듈(`node:fs`·`node:path`)만 사용, 신규 의존성 없음. 연결: 루트 `package.json` `lint:docs` = `node scripts/verify-docs.mjs`, `pnpm lint` 체인에 포함(또는 별도 실행 — T-06에서 택1 기록).
- 규칙(위반 시 `파일:라인 규칙명 상세` 출력):
  1. `updated-at-sync`: 각 intent 폴더의 `intent.md` `updated_at` = `spec.md`·`plan.md` `- Intent updated_at:` 문자열 완전 일치(spec/plan 부재 폴더는 건너뜀).
  2. `forbidden-pattern`: AC-13 엄격 패턴(`claim=true`, `{ pid, port, token }`, `Authorization: Bearer`, `chrome.permissions.request`, 대소문자 무시) 0건 — 대상은 AC-13과 동일하게 ①②③ `spec.md`·`plan.md`. 본 intent(120552)처럼 패턴을 검사 대상·폐기 대안으로 인용하는 메타 문서는 스크립트 내 **ID 단위 allowlist**(`FORBIDDEN_ALLOWLIST_IDS` = `INT-20261204-120552` 1건)로만 제외한다(폴더 경로가 아닌 ID 기준이므로 intent 상태 이동에도 유지).
  3. `xref-exists`: `<INT-ID> D-n`·`<INT-ID> T-nn`·`<INT-ID> AC-nn` 형태 참조의 대상 intent 폴더가 `docs/intent/{planned,active,hold,done,cancel}/` 중에 실존하고 해당 ID가 그 문서(D-n·T-nn은 `intent.md`, AC-nn은 `spec.md`)에 정의되어 있을 것.
  4. `no-line-ref`: `(spec|plan|intent)\.md:\d+` 형태 줄번호 참조 0건(섹션 `§n`·`D-n` 지정 사용). 코드 파일 `경로:라인`은 대상 아님.
  5. `endpoint-registry`: ① `spec.md` §6.4.4 엔드포인트 표의 `METHOD /path` 집합을 추출하고, ②③ `spec.md`·`plan.md`에 등장하는 `(GET|POST|PUT|PATCH|DELETE) /path` 중 집합에 없는 것 0건(`/ws` 등 HTTP 외는 제외, 쿼리스트링 제거 후 비교).
  6. `draft-count`(경고): 파일별 `[초안]` 항목 수를 보고만 하고 종료 코드에 영향 없음.
- 종료: 규칙 1~5 위반 0건 `Exit 0`, 1건 이상 `Exit 1`.
- 초기 도입 경고 모드: 도입 시점 기존 문서 위반이 남아 있으면 `--warn-only`(또는 `CSSPICKER_VERIFY_DOCS_WARN=1`)로 위반을 출력하되 `Exit 0`을 허용한다. 경고 모드는 T-03~T-05(D-14 라운드) 완료 전까지만 허용하고, 완료 후 `pnpm lint` 체인은 차단 모드(기본)로 전환한다. 경고 모드 사용 시 위반 목록을 본 intent 리포트에 기록한다.

## 7. 예외 · 엣지 케이스
- **E-01 (1회용 코드 만료·재사용)**: 60초 초과·재사용 시 토큰 미노출 거부, `csspicker-daemon pair` 재발급 안내.
- **E-02 (포트 프로브 전체 실패)**: `19520~19529` 전부 실패 시 연결 끊김 표시 + 지수 백오프(현행 `BACKOFF {500,2,30000,0.2}`, `constants.ts:18-23`), 고속 폴링 금지.
- **E-03 (`service` 불일치 포트)**: `/health` 응답에 `service: "csspicker-daemon"`이 없으면 다른 프로세스로 간주하고 토큰을 전송하지 않는다.
- **E-04 (구 `runtime.json` token 잔존)**: 무시하고 다음 기록 시 제거. MCP는 `pairing-token` 부재 시 `daemon-token-mismatch`/`daemon-not-running`(`mcp.ts:23-27`) 계열로 안내.
- **E-05 (`css-tree` 상한 초과)**: 채택 철회·경량 파서 폴백, ① §2·`THIRD_PARTY_NOTICES.md` 동기 제거.
- **E-06 (`rawCss` 혼합 입력)**: 변환 가능분 반영, 불가 구문만 `skipped` + 사유.
- **E-07 (RSC 역매핑 불가)**: 소스맵 부재·가상 URI 불일치 시 `unmapped`로 안전 강등, 스파이크 리포트에 한계 기록.
- **E-08 (Windows `icacls` 실패)**: 토큰 값 로그 금지, 경고 + 수동 `icacls` 명령 출력, 조용한 성공 금지.
- **E-09 (`https://localhost` 페이지)**: 루프백 `http://127.0.0.1:<port>` 통신 허용 범위와 `host_permissions`(`LOCAL_MATCHES`) 매칭 범위를 문서화.
- **E-10 (`verify-invariants` 정당한 예외)**: CLI 진입점의 `process.cwd()`는 스크립트 내 명시 allowlist로만 허용, `extension` Node 내장 import는 예외 없음.
- **E-11 (`definitionLocation` 산출 실패)**: 소스맵·함수명으로 정의 위치를 못 찾으면 필드 생략 → `scope=component` 반영은 에이전트 수동 판단(`note`)으로 강등, 호출부로 조용히 대체 금지.
- **E-12 (`.map()` 특정 행 의도)**: 계약상 지원 안 함 — UI·SKILL 안내로 `note` 유도(G2).
- **E-13 (문서 동기화 중 grep 잔존)**: §8 AC-13 패턴이 ①②③ spec/plan에 남으면 해당 태스크 미완료. intent.md의 `D-n` 폐기 대안·변경 주석 문맥은 허용.
- **E-14 (`verify-docs` 기존 위반)**: 도입 시점 ①②③ 문서(D-14 라운드 진행 중)에 위반이 남으면 §6.10 경고 모드로 도입하고 위반 목록을 기록, 라운드 완료 후 차단 모드 전환. 경고 모드 상시화 금지.
- **E-15 (Next 16 설치 버전 상이)**: 스파이크 시점 npm latest가 D-13 실측값과 다르면 실제 설치 버전을 리포트에 고정 기록하고 D-13 값과의 차이를 명시(매트릭스 구성은 유지).

## 8. 수용 기준 (AC-n)
- **AC-01 (FR-01)**: ②의 intent/spec/plan과 ① intent에서 `debugger`가 필수 `permissions`(`A-11`)로 일치하고 선택 권한·런타임 권한 요청 서술이 0건(AC-13 grep 포함).
- **AC-02 (FR-02)**: ① `intent.md`에 MCP 4종·`A-06~A-11`이 반영되고 `status: planned`·T-08 `[ ]` 유지.
- **AC-03 (FR-03)**: ①②③ §3.1이 본 spec §3.1~§3.5와 일치하고 구 "미존재" 오서술 0건.
- **AC-04 (FR-04)**: ① §6.1.2에 `definitionLocation`, ① §6.1.9·② scope UI·③ §6.3.4의 scope 위치가 §6.5 표와 일치, `.map()` 특정 행 범위 밖 명시.
- **AC-05 (FR-05)**: ① spec에 `pairing-token` `0600`, `--rotate-token`, `/pair?code=<one-time>` 60초, `csspicker-daemon pair`, `runtime.json` `{ pid, port, version }`, MCP 토큰 출처 `pairing-token`, `/health` `service`, `19520~19529` 프로브, `401` 재페어링이 모두 기재되고, ③ NFR-05·E2E에 임시 홈 `pairing-token` 직접 주입이 기재.
- **AC-06 (FR-06)**: ① §6.4.4에 `POST /changes/claim`·GET 읽기 전용, ① §6.4.5에 `'csspicker'` 단독 에코 기충족, ①③에 `X-CSSPicker-Token` 단일, ① 타임아웃 `7200000`, ③ §6.3에 `PendingChange` 순수 데이터 취급·MCP 4종 기재.
- **AC-07 (FR-07)**: ③ §6.3.4 변환 허용·불가만 skipped, ② §6.3 프리뷰 `!important`, ②·③에 입력 거부 vs skipped 경계 기재.
- **AC-08 (FR-08)**: ① §6.5-5·③ §6.4에 `bin`·`icacls`(두 파일)·`https://localhost`·`mcp-servers.json` 경로·README 온보딩 기재.
- **AC-09 (FR-09)**: ① §2·§3.2에 §6.7 매트릭스 반영, 데몬 HTTP `node:http + ws`, 신규 의존성 확정분만 `THIRD_PARTY_NOTICES.md` 고지.
- **AC-10 (FR-10)**: ① §6.3 다이어그램·표 단일화(`pending→applied/skipped` 허용), domirror 접두 표기, "3단 확정" 우선순위, E-19 정정 반영.
- **AC-11 (FR-11)**: `pnpm lint` Exit 0, `node scripts/verify-invariants.mjs` 현 코드베이스 Exit 0 + 의도적 위반 주입 시 Exit 1·`파일:라인` 출력(주입 파일 정리).
- **AC-12 (FR-12)**: 6매트릭스(D-13) 스파이크 리포트(매트릭스별 고정 설치 버전·샘플·성공률·한계)와 `css-tree` 번들 실측치가 기록되고 ① §6.6.2·`stacktrace-parser`·`css-tree` 결정이 확정.
- **AC-13 (공통 grep)**: ①②③ `spec.md`·`plan.md` 및 `THIRD_PARTY_NOTICES.md` 대상(대소문자 무시) — (엄격) `claim=true`, `{ pid, port, token }`, `Authorization: Bearer`, `chrome.permissions.request` 출력 0줄; (문맥 판정) `Hono`, `optional_permissions`는 계약 서술로서의 잔존 0건 — `D-n` 폐기 대안·미채택·현행 코드 인용·0건 검사 명령 문맥 라인은 허용하되 각 잔존 라인을 `파일:라인`으로 열거해 문맥 판정을 기록. ①②③ `intent.md`는 6패턴 모두 `D-n` 폐기 대안·변경 주석 문맥 외 0건.
- **AC-15 (FR-13)**: `node scripts/verify-docs.mjs`가 (a) 규칙 1~5 각각에 대한 의도적 위반 주입(임시 사본 또는 주입 후 원복) 시 `Exit 1` + `파일:라인 규칙명` 출력, (b) 현 문서군 대상 실행 결과(규칙별 위반 건수·`[초안]` 경고 수·모드)가 본 intent 리포트에 기록, (c) `lint:docs` 또는 `pnpm lint` 체인으로 실행 가능, (d) 기존 위반 잔존 시 경고 모드 사용 여부·전환 조건(§6.10)이 기록됨.
- **AC-14 (NFR-05)**: ①②③ 각 `intent.md` `updated_at` = `spec.md`·`plan.md` `Intent updated_at`(문자열 완전 일치), `.bak` 0건, `INDEX.md` 드리프트 0건, 변경 파일 UTF-8 No BOM·CR 0건.

## 9. 가정과 리스크
### 9.1 결정 (`D-01~D-15`) 및 폐기 대안
- **D-01**: 그룹 1/1(Step 0 + Step 1) 묶음 — 근거 ④ 의존 / 폐기: 문서 동기화·스파이크 별도 intent 분리.
- **D-02**: 무논쟁 보안·프로토콜 보완(`SKILL.md` 순수 데이터, WS `'csspicker'` 단독 에코, `POST /changes/claim` + `icacls` + `https://localhost`)을 Step 0에 반영 / 폐기: 구현 단계로 미룸·현행 유지 — 변경: WS는 기충족(D-07)이므로 문서 명시만.
- **D-03**: Step 2 전 Vite + React 19 + Next 15(`webpack-internal://`·Turbopack `[project]/`·`rsc://React/Server/`) 스파이크(반나절~1일, `#9`) 선행 / 폐기: 가정 기반 데몬 구현 착수.
- **D-04**: `oxlint`(`no-restricted-imports`) + `scripts/verify-invariants.mjs` 하이브리드, `@modelcontextprotocol/inspector`는 dev 전용 `npx` / 폐기: 수동 리뷰·무거운 별도 도구.
- **D-05**: 데몬은 `node:http + ws` 유지 — 근거 `server.ts:3,252-253`, `daemon/package.json:25-30` / 폐기: Hono + `@hono/node-server` 도입.
- **D-06**: claim은 `POST /changes/claim`, `GET /changes/pending` 읽기 전용 — 현행 근거 `routes/changes.ts:51-52,59,70-75` / 폐기: GET query claim 유지.
- **D-07**: WS `handleProtocols` 기충족(`ws-hub.ts:43`) — 신규 코드 태스크 없음 / 폐기: 중복 구현.
- **D-08**: debugger 잔여 조치는 문서 정합화만(`wxt.config.ts:11`, `verify-manifest.mjs:23-26,30`) / 폐기: 선택 권한·런타임 권한 요청 회귀.
- **D-09**: ① `planned`·T-08 `[ ]` 유지, 완료 표기는 구현·AC 검증 후 / 폐기: entrypoint 존재로 완료 단정.
- **D-10**: scope 위치 `instance`=호출부·`component`=정의 파일·`slot`=`slotSelector` 대상 전 문서군 일치 / 폐기: 호출부 일괄·문서별 상이 정의.
- **D-11**: `INT-20261204-181100` 통합·cancel / 폐기: 병행 유지.
- **D-12 (A2)**: `runtime.json` `{ pid, port, version }`, MCP 토큰 `pairing-token`, `icacls` 두 파일, 구 토큰 무시·제거 + `401` 재페어링 / 폐기: `runtime.json` token 병행 유지.
- **D-13**: 스파이크 매트릭스 최신화(사용자 결정 2026-12-04 "최신 추가, 기존 유지") — 기존 4매트릭스 + Next 16 Turbopack(기본)·Next 16 `--webpack` = 6매트릭스, npm 실측 버전은 NFR-06·§6.9 / 폐기: 전부 최신 교체, 현행 유지.
- **D-14**: 문서 정합화 라운드 2(2026-12-04) — 미커밋 WIP를 ① 구현 진행분으로 인정, ① D-22·D-23·D-24 추가 진행 중, T-03~T-05는 이 라운드로 수행(완료 체크는 검증 후) / 폐기: WIP 무시 후 별도 수행.
- **D-15**: 문서 정합성 자동 검사 `scripts/verify-docs.mjs`(§6.10)를 T-06에 포함, 운영 원칙 (1) 결정은 소유 intent `D-n`에 1회만 기록·타 문서는 ID 링크 참조 (2) 결정 변경은 ①→②③ 같은 라운드 일괄 갱신 후 `verify-docs` 실행 / 폐기: 수동 리뷰만 유지.
- **G1~G5 확정**: G1 `definitionLocation` / G2 `.map()` 특정 행 범위 밖 / G3 `pair` CLI + E2E 직접 주입 / G4 `7200000`ms / G5 `X-CSSPicker-Token` 단일 — §6·FR-04~FR-06 반영.

### 9.2 가정
- A-01: ①②③ 문서 라인 앵커는 미커밋 수정으로 변동 중이며 T-03~T-05에서 각 문서군 specplan 재실행 시 재실측한다.
- A-02: T-03 시점 신규 외부 의존성은 0건(도구 결정은 문서 계약), 의존성 추가는 T-08 확정 이후에만 발생한다.
- A-03: 스파이크 하네스는 저장소 밖 또는 커밋 제외 위치에서 운용하고 결과만 본 intent 폴더에 기록한다.
- A-04: `verify-docs` 도입 전 기준선(2026-12-04 본 spec 작성 시 `grep -rnoE "(spec|plan|intent)\.md:[0-9]+" docs/intent/planned` 실측): ② `intent.md` 1건·② `spec.md` 6건(본 intent 문서는 0건으로 정리). ①②③는 D-14 라운드로 수정 중이므로 T-06 착수 시 재측정한다. `[초안]` 표기 수(같은 시점): ① spec 43·② spec 7·③ spec 15.

### 9.3 리스크
- **R-01 (연쇄 스테일)**: ①②③ `intent.md` 수정 시 각 spec/plan `Intent updated_at` 동기화 누락 → Spec/Plan Gate 차단(무결성 #13).
- **R-02 (Next 15·16 포맷 변동)**: 패치·메이저 버전별 `webpack-internal://`·`[project]/`·`rsc://React/Server/` 차이, Next 16 Turbopack 기본화로 인한 스택 URI 변화 → 매트릭스별 설치 버전 고정·원시 샘플 동반 기록. 6매트릭스로 확장되어 타임박스 압박 증가 → 1일 초과 시 중단·부분 결과 기록(미실증 매트릭스 명시).
- **R-06 (`verify-docs` 오탐·과차단)**: 메타 문서 인용·폐기 대안 문맥이 금지 패턴으로 잡혀 `pnpm lint` 전체가 차단될 위험 → ID 단위 명시 allowlist + 초기 경고 모드(§6.10), allowlist 확장은 근거 1줄 기록.
- **R-03 (`css-tree` 번들 비대)**: 실측 전 채택 확정 금지.
- **R-04 (계약 선갱신 역전)**: T-06/T-07이 ① spec 갱신(T-03) 전에 계약을 전제하면 §4-2 위반 → `depends: T-03` 준수.
- **R-05 (현행↔목표 혼동)**: 현행 코드(GET claim, `runtime.json` token, `600_000`)를 목표 계약과 혼동해 문서에 "구현 완료"로 기재할 위험 → §3 "미구현" 표기 유지.

### 9.4 11범주 인계 충실성 대조표
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 원 요구 요약 | §2 Step 개요 | 통과 |
| ② 문제·영향 | `## 문제` | §1 배경·§2 범위 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §1.1·§4 FR-01~13·§8 AC-01~15 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향`+`- 참조:` | §3.1~§3.7(researcher 실측) | §2 대상 파일 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2 Out-of-scope·§5·§7 | §5 | 통과 |
| ⑥ 결정 `D-n` | `- D-01`~`- D-15` | §1·§6.9·§6.10·§9.1 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §1.2·§2 Out-of-scope | §5 | 통과 |
| ⑧ 용어·표기·기각 접근 | D-n 폐기 대안·`Vite + React 19` 표기 | §6.1~§6.9·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:`(D-13 버전 포함) | §5 NFR-06·§9.2 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(전부 `[x]`) | §9.2·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`(D-14 라운드) | §1·§9.4 모의 독해 | §3·§6 | 통과 |

- **원문 보존 확인**: 수치(`19520~19529`, `0600`, `60초`, `7200000`, `600_000`, `#1~#11`, Step 0~5, 1일(6매트릭스), 50KB, `16.5.0`, `15.5.29`, `19.3.1`, `18.3.1`, `6.7.2`, `5.29.3`, `9.6.0`, `5.18.0`, `4.3.5`, `8.4.1`, `1.65.2`, `0.21.5`), 명령(`pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `node scripts/verify-invariants.mjs`, `node scripts/verify-docs.mjs`, `next dev --webpack`, `next build --webpack`, `--rotate-token`, `csspicker-daemon pair`, `POST /changes/claim`, `GET /pair?code=<one-time>`, `icacls`, `npx`), 헤더 `X-CSSPicker-Token`, 버전(Vite + React 19, Next 15, `pnpm@10.26.1`, node `>=22.12`, `oxlint` `^1.96.0`, `oxfmt` `^0.81.0`, `typescript` `^6.0.3`, `vitest` `^5.1.2`, `@types/node` `^22.20.7`), `경로:라인`(§3 전 항목 researcher 실측값, 일부 ±0 재확인: `server.ts:3,166,252-253,274`, `constants.ts:12`, `runtime-file.ts:7`, `changes.ts:59`, `ws-hub.ts:43`, `wxt.config.ts:11`, `verify-manifest.mjs:30`, `daemon-client.ts:249-257`) 보존.
- **새 세션 모의 독해 판정**: 통과 — 새 세션이 spec/plan만으로 T-03~T-08(6매트릭스 스파이크·`verify-docs.mjs` 포함)의 대상 문서 섹션, 반영할 확정 계약(§6), 금지 범위(코드 미변경·상태 전이 금지), 완료 grep·검증 명령을 추가 질문 없이 수행 가능하다.

## 10. 미해결 질문 (Open questions)
- [x] `#4` scope별 수정 위치 → instance=JSX 호출부, component=컴포넌트 정의 파일, slot=slotSelector 내부 대상 (2026-12-04) — §6.5
- [x] `#5+#6` 영속 토큰·`/pair` 보호 → `~/.csspicker/pairing-token`(0600) 영속 + `--rotate-token` + TTY 60초 1회용 코드(`/pair?code=...`) (2026-12-04) — §6.2
- [x] `#8` rawCss + JSX → MUI sx camelCase·Tailwind arbitrary(`[prop:val]`) 변환 허용 + 변환 불가 구문만 skipped (2026-12-04) — §6.6
- [x] 보완 도구 채택 매트릭스 → 확정, 단 Hono 채택 번복(`node:http + ws` 유지, D-05), 나머지 4종 유효 (2026-12-04) — §6.7
- [x] (A2) 토큰 이관 → `runtime.json` `{ pid, port, version }`, MCP 토큰 `pairing-token`, `icacls` 두 파일, 구 토큰 무시·제거 + `401` 재페어링 (2026-12-04) — §6.2
- [x] (G1) component 정의 위치 → `ComponentNode.definitionLocation`(`file:line:column`), 데몬 산출·앵커 검증 (2026-12-04) — §6.5
- [x] (G2) `.map()` instance 의미 → 특정 행 단독 수정 범위 밖, 호출부 전체 영향 안내 + `note` (2026-12-04) — §6.5·E-12
- [x] (G3) 비TTY 페어링 → 운영 `csspicker-daemon pair` CLI, E2E 임시 홈 `pairing-token` SW 직접 주입 (2026-12-04) — §6.2
- [x] (G4) claim 타임아웃 → 기본 `7200000`ms, `CSSPICKER_CLAIM_TIMEOUT_MS` 유지, heartbeat/extend 미도입 (2026-12-04) — §6.1
- [x] (G5) 인증 헤더 → `X-CSSPicker-Token` 단일 (2026-12-04) — §6.1
- [x] (D-13) 스파이크 매트릭스 → 최신 추가, 기존 유지(Next 16 Turbopack 기본·`--webpack` 추가, 6매트릭스) (2026-12-04) — §6.9
- [x] (D-15) 문서 정합성 자동 검사 → `scripts/verify-docs.mjs`를 T-06에 포함, 기존 위반 잔존 시 초기 경고 모드 허용(D-14 라운드 완료 후 차단 모드) (2026-12-04) — §6.10
