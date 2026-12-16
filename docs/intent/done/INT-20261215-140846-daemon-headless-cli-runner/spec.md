# Spec: 로컬 브릿지 데몬 Headless 코딩 에이전트 CLI 자동 탐지·실행 및 로그 스트리밍
- Intent: [INT-20261215-140846](intent.md) | Status: planned | 작성일: 2026-12-15
- Intent updated_at: 2026-12-15T14:21:00+09:00

## 1. 개요
- **목적**: CSSPicker 로컬 브릿지 데몬(`@csspicker/daemon`)에 로컬 코딩 에이전트 CLI 4종(`claude`, `codex`, `opencode`, `gemini`) 자동 탐지(Auto-Discovery) 및 Headless 자식 프로세스(`spawn`) 실행기를 추가하고, 실행 중 stdout/stderr 진행 상태와 결과를 WebSocket(`/ws`)으로 브라우저 UI 상태 배지에 실시간 스트리밍한다.
- **배경 및 원 요구**: 브라우저에서 개발 중인 F-E DOM 선택·스타일 편집·드래그 이동 변경사항을 로컬 브릿지 경유로 코딩 에이전트에 전달하고, `data-source` 빌드 플러그인·Headless CLI 실행·`<script src>`/`npx` 원커맨드 배포까지 확장하려는 제안 중 미구현 4개 영역을 분해한 그룹 3/4이다(출처: 대화 요청, 공통 — `INT-20261215-140844`). 현행 확장 로드·데몬 수동 실행·페어링·수동 MCP 호출 등 다단계 절차의 불편("사용성이 너무 불편해.. 사용하기 쉽게")을 줄여, 브라우저 `[적용]` 클릭 한 번으로 코드 수정 → HMR 반영까지 원스톱으로 끝내는 단순한 사용성(Zero-Config)을 최우선 목표로 한다.
- **하이브리드 공존 원칙**: 기존 `@csspicker/mcp-server` 도구 5종(`list_pending_changes`, `mark_changes_applied`, `get_screenshot`, `release_changes`, `renew_changes`) 기반 수동 큐 연동을 깨뜨리지 않고, 데몬 `ChangeStore`의 `claim`/`applied`/`released` 상태 머신을 공유해 Headless CLI 자동 적용과 MCP 수동 연동을 하이브리드로 공존시킨다.
- **보안 인계 핵심**: 명령 인젝션 방지(`shell: false` 고정 인자 배열), 동시 실행 락/취소, 타임아웃 및 페어링 권한 검증, 검증된 `projectRoot` 내부 작업 디렉터리 제한을 보안 필수 항목으로 설계한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `@csspicker/shared` 및 공유 계약 SSOT(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6):
  - Headless CLI 어댑터 4종(`claude`, `codex`, `opencode`, `gemini`) 탐지 결과·설정 스키마
  - 실행 요청/상태/취소 HTTP 요청·응답 스키마 및 오류 코드 스키마
  - WebSocket `/ws` 실시간 실행 이벤트(`run:started`, `run:log`, `run:completed`, `run:failed`, `run:cancelled`)를 `WsServerEventSchema`에 확장
- `@csspicker/daemon`:
  - 로컬 CLI 4종(`claude`, `codex`, `opencode`, `gemini`) 자동 탐지(Auto-Discovery) 및 기본 어댑터 설정 영속화(`~/.csspicker/agent-config.json`, 권한 `0600`)
  - Headless CLI 실행기(`child_process.spawn`, `shell: false`, `windowsHide: true`, 고정 인자 배열) 및 어댑터 레지스트리
  - 고정 프롬프트 빌더("인라인 `style` 속성 직접 삽입 금지, 프로젝트 기존 스타일링 시스템(Tailwind·디자인 토큰·CSS 변수)으로 변환 적용" 규칙 고정)
  - 동시 실행 락(단일 활성 실행 보장), 타임아웃(`CSSPICKER_RUN_TIMEOUT_MS`), 취소(`SIGTERM` → 유예 → `SIGKILL`), 데몬 종료 시 자식 프로세스 정리
  - `ChangeStore` 연계(`claim` → 실행 중 lease 갱신 → 성공 시 `applied`, 실패/취소/타임아웃 시 `released`)
  - HTTP 라우트 추가(`/agents`, `/agents/config`, `/runs`, `/runs/:runId`, `/runs/:runId/cancel`) 및 `/ws` 실시간 로그 스트리밍(배압 제어·토큰 마스킹)
- `@csspicker/extension`:
  - 탐지된 에이전트 상태 표시 및 기본 어댑터 선택 UI(기존 `components/ui/` 재사용)
  - 브라우저 `[적용]` 원클릭 트리거(draft 전송 → `POST /runs` 즉시 실행; CLI 미탐지 시 기존 MCP Pending 전송 폴백)
  - 실시간 실행 상태 배지(`대기`/`실행 중`/`적용 완료`/`실패`/`취소됨`), 접이식 로그 스트림 뷰어, `[취소]` 버튼
  - `WsServerEventSchema` 기반 `run:*` 이벤트 수신 및 `edit-store` 리듀서 상태 반영

### Out-of-scope
- `<script src>` 번들 주입 및 `npx` 원커맨드 패키징·실행기: 그룹 4(`INT-20261215-140847`) 범위.
- DOM 드래그 이동 편집 UI/로직: 그룹 1(`INT-20261215-140844`) 범위.
- Vite `data-source` 빌드 플러그인: 그룹 2(`INT-20261215-140845`) 범위.
- 이미 완료된 CSSPicker 기반 기능 재구현 금지(D-01): Chrome Extension MV3, React 16~19 Fiber + Source Map 역매핑, Local Bridge Daemon `127.0.0.1` 포트 `19520~19529`, MCP stdio 서버 도구 5종, 기존 스타일 편집 UI.
- 임의 사용자 지정 셸 명령 실행 또는 원격 호스트 데몬 바인딩.
- 본 intent는 기존 Extension + Daemon 환경에서 단독 동작·검증 가능해야 한다.

## 3. 영향 시스템 · 모듈 · 데이터
### 기존 참조 파일 (`경로:라인` ±0행 재실존 확인)
| 패키지 / 구분 | 파일 경로 및 라인 | 확인된 역할 및 변경 사항 |
| :--- | :--- | :--- |
| 계약 SSOT | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 | `## 6. 인터페이스 · 데이터 스키마` SSOT (`AGENTS.md §4.2`에 따라 `packages/shared` 수정 전 선행 갱신) |
| `@csspicker/shared` | `packages/shared/src/constants.ts:2-12` | `DAEMON_HOST = '127.0.0.1'`, `DEFAULT_PORT = 19520`, `PORT_RANGE_END = 19529`, `TOKEN_HEADER = 'x-csspicker-token'`, `WS_PATH = '/ws'`, `RUNTIME_DIR_NAME = '.csspicker'` 등 상수 (`AGENT_CONFIG_FILE_NAME = 'agent-config.json'` 추가) |
| `@csspicker/shared` | `packages/shared/src/schemas/ws-events.ts:9-31` | `WsServerEventSchema` (`z.discriminatedUnion('type', [...])`, 현행 5종 `change:*`에 `run:*` 5종 추가) |
| `@csspicker/shared` | `packages/shared/src/schemas/http.ts:17-150` | HTTP 요청·응답·오류 스키마 (에이전트 탐지/설정 및 실행 요청/상태/취소 스키마 추가 또는 전용 `schemas/runner.ts` 분리 후 재수출) |
| `@csspicker/shared` | `packages/shared/src/schemas/pending-change.ts:18-96` | `PendingChangeBaseSchema`(L24-45), `PendingChangeSchema`(L74-79), `PendingChangeDraftInputSchema`(L82-92) (프롬프트 빌더 입력으로 재사용, 무변경) |
| `@csspicker/shared` | `packages/shared/src/schemas/source-location.ts:4-13` | `ChangeStatusSchema = z.enum(['draft', 'pending', 'claimed', 'applied', 'skipped'])` (무변경) |
| `@csspicker/shared` | `packages/shared/src/index.ts:1-236` | 신규 스키마·타입·상수 named export 재수출(NodeNext `.js` 확장자) |
| `@csspicker/daemon` | `packages/daemon/src/server.ts:51-89,153-341` | `DaemonDeps`(L51-68), `StartDaemonOptions`(L70-80), `DaemonHandle`(L82-89), `startDaemon`(L153-341), `createRouter([...])`(L234-240) — RunnerService·AgentRegistry 조립, 신규 HTTP 라우트 등록, `close()` 시 활성 자식 프로세스 종료 |
| `@csspicker/daemon` | `packages/daemon/src/root/os-adapters/types.ts:1,37-59` 및 `packages/daemon/src/file-permissions.ts:1,22-24` | **[드리프트 교정]** `intent.md`에 인용된 `packages/daemon/src/server.ts:79`는 실제 `readonly deps?: Partial<DaemonDeps>;`(`StartDaemonOptions`, `server.ts:70-80`)이며, 현행 `node:child_process` 사용처는 `os-adapters/types.ts:1,37-59`(`execFile`, `createNodeExecFile`, `shell: false`, `windowsHide: true`, `maxBuffer: 1MB`)와 `file-permissions.ts:1,22-24`(`execFileSync`, `defaultExecFile`, `shell: false`)임 |
| `@csspicker/daemon` | `packages/daemon/src/ws-hub.ts:14-80,159-173` | `WsHub`, `MAX_WS_CONNECTIONS = 32`, `WS_MAX_BUFFERED_BYTES = 1024 * 1024`, `WS_HEARTBEAT_INTERVAL_MS = 30_000`, `broadcast(event: WsServerEvent)`(L159-173) — `run:*` 이벤트 브로드캐스트 재사용 |
| `@csspicker/daemon` | `packages/daemon/src/config.ts:4-76` | `DaemonConfig` (`CSSPICKER_RUN_TIMEOUT_MS` 환경변수 파싱 추가) |
| `@csspicker/daemon` | `packages/daemon/src/security.ts:11-88` | `Host`, `Origin`, `x-csspicker-token` 상수 시간 검증(`tokensEqual`) 재사용 |
| `@csspicker/daemon` | `packages/daemon/src/runtime-file.ts:12-131` | `~/.csspicker/`(`0700`) 및 `writePrivateFileAtomic`(`0600`) 재사용하여 `agent-config.json` 저장 |
| `@csspicker/daemon` | `packages/daemon/src/root/project-root-resolver.ts:16-223` | `createProjectRootResolver` 및 `resolveExistingDirectory` (`realpath` 검증, 데몬 자체 `cwd` 사용 금지 NFR-03) 재사용 |
| `@csspicker/daemon` | `packages/daemon/src/change-store.ts:18-449` | `claim`/`renew`/`applied`/`release` 상태 머신 재사용(MCP와 큐 소유권 충돌 방지) |
| `@csspicker/daemon` | `packages/daemon/src/http/router.ts:5` | `GET|POST|PUT|DELETE` 라우터 재사용 |
| `@csspicker/mcp-server` | `packages/mcp-server/src/server.ts:8-32`, `packages/mcp-server/src/tools.ts:16-22,16-127`, `packages/mcp-server/src/daemon-client.ts:285-354` | 무변경(기존 도구 5종 `list_pending_changes`, `mark_changes_applied`, `get_screenshot`, `release_changes`, `renew_changes` 및 `409 claim-token-mismatch` 동작 회귀 검증 대상) |
| `@csspicker/extension` | `packages/extension/entrypoints/sidepanel/App.tsx:352-374,850-863,873-971` | `createDaemonConnection` `onEvent`, `handleSend`, 사이드패널 레이아웃에 에이전트 선택·`[적용]` 실행·실시간 상태 배지·로그 뷰어 연동 |
| `@csspicker/extension` | `packages/extension/components/EditPanel.tsx:196-204`, `packages/extension/components/BatchQueue.tsx:77-85` | 기존 `Pending 일괄 전송` 버튼을 Headless CLI 즉시 `[적용]`(탐지 시) / MCP `Pending 일괄 전송`(미탐지·MCP 모드) 트리거와 조화롭게 연동 |
| `@csspicker/extension` | `packages/extension/lib/edit-store/batch.ts:68-111`, `daemon-adapter.ts:86-119`, `reducer.ts:194-229` | 실행 API 호출(`getAgents`, `updateAgentConfig`, `startRun`, `cancelRun`) 및 `daemon/event`의 `run:*` 상태 전이 추가 |
| `@csspicker/extension` | `packages/extension/lib/background/message-router.ts:113`, `lib/daemon-client/connection.ts:252-266` | 백그라운드 데몬 HTTP 프록시 및 `WsServerEventSchema.safeParse` 호환 확인 |
| `@csspicker/extension` | `packages/extension/components/StatusBadge.tsx:32-78`, `ConnectionStatus.tsx:55-64`, `components/ui/*` | 기존 UI 프리미티브(`Badge`, `Banner`, `Button`, `Panel`, `Select`) 재사용 |

### 신규 생성 예정 모듈
- `packages/shared/src/schemas/runner.ts` (+ `runner.test.ts`): 어댑터·실행 요청/상태·설정 스키마
- `packages/daemon/src/runner/adapters.ts` (+ `adapters.test.ts`): 4종 어댑터(`claude`, `codex`, `opencode`, `gemini`) 정의 및 고정 인자 빌더
- `packages/daemon/src/runner/discovery.ts` (+ `discovery.test.ts`): PATH 탐색 + `--version` 프로브(Auto-Discovery) 및 `agent-config.json` 영속화
- `packages/daemon/src/runner/prompt-builder.ts` (+ `prompt-builder.test.ts`): 인라인 `style` 금지 규칙이 고정된 프롬프트 템플릿 빌더
- `packages/daemon/src/runner/runner-service.ts` (+ `runner-service.test.ts`): `spawn` 실행기, 동시 실행 락, 타임아웃, 취소, `ChangeStore` claim/renew/apply/release, 로그 배압 배칭 및 토큰 마스킹
- `packages/daemon/src/http/routes/agents.ts`, `packages/daemon/src/http/routes/runs.ts` (+ 단위/통합 테스트)
- `packages/extension/components/AgentRunStatus.tsx` (+ `AgentRunStatus.test.tsx`): 실행 상태 배지·스트리밍 로그 패널·취소 버튼 컴포넌트

## 4. 기능 요구사항 (FR-n)
- **FR-01 (Headless CLI 4종 자동 탐지 — Auto-Discovery)**: 데몬은 로컬 환경의 `PATH`(Windows `PATHEXT` 포함)에서 `claude`, `codex`, `opencode`, `gemini` 4종 CLI 실행 파일을 `shell: false`로 탐지하고 `--version` 프로브(개별 타임아웃 `5_000ms`)로 가용 여부와 버전 문자열을 수집해 `GET /agents`로 반환한다.
- **FR-02 (기본 에이전트 설정 저장 및 재탐지)**: 데몬은 사용자가 선택한 기본 어댑터 ID(`claude` | `codex` | `opencode` | `gemini` | `auto`)를 `~/.csspicker/agent-config.json`(`0600`, `writePrivateFileAtomic`)에 저장하고 `PUT /agents/config`로 갱신한다. `auto` 또는 미설정 시 탐지된 가용 CLI 중 우선순위(`claude` → `codex` → `opencode` → `gemini`) 첫 번째를 자동 선택한다. `GET /agents?refresh=1` 호출 시 캐시를 갱신해 재탐지한다.
- **FR-03 (안전한 Headless 자식 프로세스 실행)**: 데몬은 `POST /runs` 요청 수신 시 ① `projectRoot`를 `createProjectRootResolver` + `resolveExistingDirectory`(`realpath`)로 검증하고 ② 대상 `pending` 변경을 `ChangeStore`에서 원자적으로 `claim`한 뒤 ③ `child_process.spawn(resolvedBinaryPath, fixedArgs, { cwd: verifiedProjectRoot, shell: false, windowsHide: true, env: sanitizedEnv })`로 실행한다. `intent.md` 확정 정책에 따라 파일 수정 권한은 기본 활성화되어 브라우저 `[적용]` 클릭 시 검증된 `projectRoot` 내 즉시 적용한다.
- **FR-04 (고정 프롬프트 규칙 — 인라인 `style` 금지)**: `prompt-builder`는 `PendingChange` 목록(파일 경로·라인·컴포넌트·셀렉터·스타일 변경 diff·메모)으로 프롬프트를 생성할 때, **"인라인 `style` 속성을 직접 삽입하지 말고, 프로젝트의 기존 스타일링 시스템(Tailwind CSS, 디자인 토큰, CSS 변수, CSS Modules 등)으로 변환하여 적용한다"**는 불변 규칙과 **`projectRoot` 외부 파일 수정 금지** 규칙을 항상 고정 포함한다.
- **FR-05 (WebSocket 실시간 로그 스트리밍 및 배압 제어)**: 데몬은 실행 시작(`run:started`), stdout/stderr 출력(`run:log`), 정상 완료(`run:completed`), 실패(`run:failed`), 취소(`run:cancelled`) 이벤트를 `WsHub.broadcast`(`/ws`)로 브로드캐스트한다. `run:log`는 `WS_MAX_BUFFERED_BYTES`(1MiB) 초과에 의한 소켓 강제 종료를 방지하기 위해 최대 `100ms` 배칭·청크당 최대 `4_096` 바이트로 분할 전송하고, 실행당 서버 보관 로그 상한(`256KiB`)을 둔다.
- **FR-06 (동시 실행 락 · 타임아웃 · 취소 · 데몬 종료 정리)**: 데몬은 동시에 최대 1개의 활성 실행만 허용하며(동시 요청 시 HTTP `409` `run-already-active`와 활성 `runId` 반환), 실행 시간이 `CSSPICKER_RUN_TIMEOUT_MS`(기본 `120_000ms`, 허용 범위 `10_000`~`600_000ms`)를 초과하거나 `POST /runs/:runId/cancel`이 호출되면 자식 프로세스에 `SIGTERM`을 전송하고 `5_000ms` 유예 후 미종료 시 `SIGKILL`로 강제 종료한다. 데몬 `close()` 시에도 활성 자식 프로세스를 동일 절차로 정리한다.
- **FR-07 (MCP 큐 하이브리드 공존 및 상태 정합성)**: 실행이 종료 코드 `0`으로 완료되면 데몬은 자신이 `claim`한 변경 ID들을 `applied`로 전이(`change:applied` 브로드캐스트)한다. 실행이 실패(0이 아닌 종료 코드)·타임아웃·취소로 끝나면 `claim`한 변경 ID들을 `pending`으로 `release`(`change:released` 브로드캐스트)하여 사용자가 재시도하거나 기존 MCP 도구 5종(`list_pending_changes` 등)으로 수동 처리할 수 있게 유지한다. 실행 도중 `CSSPICKER_CLAIM_TIMEOUT_MS` 만료로 클레임이 풀리지 않도록 주기적 `renew`를 수행한다.
- **FR-08 (확장 UI 원클릭 `[적용]` 및 실시간 실행 배지)**: `@csspicker/extension` 사이드패널은 `GET /agents`로 탐지된 CLI 목록과 선택된 어댑터를 표시하고, 가용 CLI가 1개 이상일 때 `[적용]` 클릭 시 draft를 데몬에 등록(`POST /changes`)한 직후 `POST /runs`를 호출해 원스톱 실행한다. 가용 CLI가 없거나 사용자가 MCP 큐 모드를 선택한 경우 기존 `Pending 일괄 전송` 흐름으로 폴백한다. 실행 중에는 상태 배지(`실행 중` / `적용 완료` / `실패` / `취소됨`), 실시간 로그 스트림, `[취소]` 버튼을 제공한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (보안 — 명령 인젝션 및 권한 경계)**:
  - 모든 CLI 프로브 및 실행은 `shell: false` + 고정 인자 배열만 사용한다(`sh -c`, `cmd.exe /c`, 문자열 보간 명령 실행 전면 금지).
  - 실행 바이너리는 4종 어댑터의 허용 목록(`claude`, `codex`, `opencode`, `gemini`)으로 탐지된 절대 경로만 허용하며, HTTP 요청 바디로 임의 실행 경로·임의 플래그를 주입할 수 없다.
  - 신규 HTTP 엔드포인트(`/agents`, `/agents/config`, `/runs`, `/runs/:runId`, `/runs/:runId/cancel`)는 모두 기존 `packages/daemon/src/security.ts:11-88`의 `127.0.0.1` `Host`, `Origin`, `x-csspicker-token` 상수 시간 검증을 통과해야 한다.
  - 자식 프로세스 `env`에서 데몬 페어링 토큰 관련 환경변수를 제거하고, `run:log` 브로드캐스트 전 페어링 토큰 문자열이 포함되면 `[REDACTED]`로 마스킹한다.
- **NFR-02 (보안 — `projectRoot` 격리 및 파일 권한)**:
  - CLI 실행 `cwd`는 `createProjectRootResolver`와 `resolveExistingDirectory`(`realpath`)로 검증된 실존 디렉터리만 허용하며, 데몬 자체 `process.cwd()`로 절대 폴백하지 않는다.
  - `~/.csspicker/agent-config.json`은 `writePrivateFileAtomic`을 사용해 POSIX `0600`(Windows `icacls` 소유자 전용)으로 저장한다.
- **NFR-03 (패키지 의존 방향 및 TS 규약)**:
  - `packages/shared` ← `daemon`·`mcp-server`·`extension` 단방향 의존을 유지한다. `packages/shared`는 `zod` 외 런타임 의존성을 두지 않으며, `packages/extension`은 Node 내장 모듈을 import하지 않는다.
  - `erasableSyntaxOnly`(`enum`/`namespace` 금지, `as const` 유니언), `verbatimModuleSyntax`(`import type`), NodeNext `.js` 확장자, named export 기본 규칙을 준수한다.
- **NFR-04 (하위 호환성 및 런타임 환경)**:
  - 기존 `@csspicker/mcp-server` 도구 5종 및 기존 `change:*` WS 이벤트 계약의 하위 호환을 100% 유지한다.
  - 지원 런타임: Node `>=22.12`, pnpm `10.26.1`, TypeScript `^6.0.3`, Vitest `^5.1.2`, `ws` `^8.23.1`, `@modelcontextprotocol/sdk` `^1.32.2`, `oxlint` `^1.96.0`, `oxfmt` `^0.81.0`, Zod `^4.6.7`, `react` `^19.3.1`, `wxt` `^0.21.5`, `tailwindcss` `^4.3.5`.
- **NFR-05 (성능 및 리소스 안정성)**:
  - `GET /agents` 프로브 결과는 메모리 캐시하여 반복 호출 지연을 줄이고(`?refresh=1`로만 재탐지), 프로브 4종은 병렬 실행해 총 소요 시간을 `5_000ms` 이내로 제한한다.
  - 로그 스트림은 배칭(100ms / 4KiB) 및 실행당 256KiB 상한으로 메모리 누수와 WebSocket 배압 단절을 방지한다.

## 6. 인터페이스 · 데이터 스키마
> 구현 시 `AGENTS.md §4.2`에 따라 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 `packages/shared`에 반영한다.

### 6.1 공유 상수 및 Enum 대체 유니언 (확정)
```ts
// packages/shared/src/constants.ts 추가
export const AGENT_CONFIG_FILE_NAME = 'agent-config.json';
export const DEFAULT_RUN_TIMEOUT_MS = 120_000;
export const MIN_RUN_TIMEOUT_MS = 10_000;
export const MAX_RUN_TIMEOUT_MS = 600_000;

// packages/shared/src/schemas/runner.ts
export const AGENT_ADAPTER_IDS = ['claude', 'codex', 'opencode', 'gemini'] as const;
export const AgentAdapterIdSchema = z.enum(AGENT_ADAPTER_IDS);
export const AgentPreferenceSchema = z.enum(['auto', ...AGENT_ADAPTER_IDS]);
export const RunStatusSchema = z.enum(['running', 'completed', 'failed', 'cancelled']);
export const RunLogStreamSchema = z.enum(['stdout', 'stderr']);
```

### 6.2 HTTP API 엔드포인트 계약 (확정)
모든 엔드포인트는 `127.0.0.1:<port>`, `x-csspicker-token` 인증 및 `Host`/`Origin` 검증 필수.

| 메서드 및 경로 | 요청 본문 | 성공 응답 | 주요 오류 코드 |
| :--- | :--- | :--- | :--- |
| `GET /agents` (`?refresh=1` 선택) | 없음 | `200`: `{ agents: DetectedAgent[], preference: AgentPreference, activeAgentId: AgentAdapterId \| null }` | `401` `unauthorized` |
| `PUT /agents/config` | `{ preference: AgentPreference }` | `200`: `{ preference: AgentPreference, activeAgentId: AgentAdapterId \| null }` | `400` `invalid-request`, `401` `unauthorized` |
| `POST /runs` | `{ changeIds: string[], agentId?: AgentAdapterId, projectRoot?: string }` | `202`: `{ run: RunSummary }` | `400` `invalid-request` / `project-root-unresolved` / `no-available-agent`, `404` `changes-not-found`, `409` `run-already-active` / `changes-already-claimed` / `run-not-active`(데몬 종료 중) |
| `GET /runs/:runId` | 없음 | `200`: `{ run: RunSummary, logs: RunLogEntry[] }` | `404` `run-not-found` |
| `POST /runs/:runId/cancel` | 없음 | `200`: `{ run: RunSummary }` | `404` `run-not-found`, `409` `run-not-active` |

```ts
// 주요 DTO 스키마 (확정)
export const DetectedAgentSchema = z.object({
  id: AgentAdapterIdSchema,
  displayName: z.string(),
  available: z.boolean(),
  version: z.string().nullable(),
  binaryPath: z.string().nullable(), // 클라이언트 노출 시 파일명/표시용 또는 마스킹 정책 준수
  reason: z.string().nullable(),
});

export const RunSummarySchema = z.object({
  runId: z.string(),
  agentId: AgentAdapterIdSchema,
  status: RunStatusSchema,
  projectRoot: z.string(),
  changeIds: z.array(z.string()).min(1),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  exitCode: z.number().int().nullable(),
  errorMessage: z.string().nullable(),
});

export const RunLogEntrySchema = z.object({
  seq: z.number().int().nonnegative(),
  stream: RunLogStreamSchema,
  text: z.string(),
  timestamp: z.string(),
});
```

### 6.3 WebSocket `/ws` 이벤트 확장 (확정)
`packages/shared/src/schemas/ws-events.ts`의 `WsServerEventSchema`에 아래 5종을 추가한다(기존 `change:claimed`, `change:applied`, `change:skipped`, `change:released`, `change:pending` 5종 무변경):
```ts
// 추가 이벤트 5종
{ type: 'run:started',   run: RunSummary }
{ type: 'run:log',       runId: string, entry: RunLogEntry }
{ type: 'run:completed', run: RunSummary }
{ type: 'run:failed',    run: RunSummary }
{ type: 'run:cancelled', run: RunSummary }
```

### 6.4 4종 Headless CLI 어댑터 호출 규약 (초안 — 구현 시 로컬 CLI `--help` 실측 검증)
모든 어댑터는 `shell: false` 고정 인자 배열을 사용하며, 긴 프롬프트의 Windows 명령행 길이 제한(`8191`자)과 인자 파싱 모호성을 피하기 위해 가능하면 `stdin` 전달을 우선하고, `stdin` 미지원 CLI는 단일 인자 배열 요소로 전달한다.

| 어댑터 ID | 탐색 바이너리명 | 비대화형 Headless 인자 배열 (초안) | 프롬프트 전달 |
| :--- | :--- | :--- | :--- |
| `claude` | `claude` | `['-p', '--permission-mode', 'acceptEdits', '--output-format', 'text']` | `stdin` (또는 `-p <prompt>`) |
| `codex` | `codex` | `['exec', '--full-auto', '-']` | `stdin` |
| `opencode` | `opencode` | `['run', '<prompt>']` | 단일 argv 요소(또는 `stdin` 지원 시 `stdin`) |
| `gemini` | `gemini` | `['-p', '<prompt>', '--yolo']` | 단일 argv 요소(또는 `stdin`) |

### 6.5 구현 보정 노트 (2026-12-16, T-01~T-04 구현 시 실측 반영 — 계약 SSOT는 코어 spec §6.1.14·§6.4.4·§6.4.5)
- **D-1 경로**: 라우트는 `packages/daemon/src/routes/agents.ts`·`routes/runs.ts`(기존 `routes/` 폴더 관례), 실행기는 `packages/daemon/src/runner/{adapters,discovery,agent-config-store,prompt-builder,log-stream,process-control,runner-service}.ts`.
- **D-2 WS 형식**: 기존 이벤트와 동일한 `{ type, payload }` 형태 — `run:started|completed|failed|cancelled` → `payload: { run }`, `run:log` → `payload: { runId, entry }`(§6.3 평탄 표기 대체).
- **D-3·D-4 스키마 보강**: `RunLogEntrySchema.truncated?: boolean`, 오류 본문 `RunErrorSchema { error: RUN_ERROR_CODES, message, activeRunId?, changeIds? }`, `PostRunRequestSchema`는 `.strict()`(임의 키 거부).
- **D-5 클라이언트 권한**: 상태 변경(`PUT /agents/config`·`POST /runs`·`POST /runs/:runId/cancel`)은 `'extension'` 전용(MCP `403`), 조회(`GET /agents`·`GET /runs/:runId`)는 양쪽 허용.
- **D-6 MCP 회귀 범위**: 현행 MCP 도구 8종(원 5종 + preview 3종) 전체.
- **D-7 gemini 인자**: `['--approval-mode', 'auto_edit', '-p', <고정 안내문>]` + 프롬프트 stdin(`--yolo` 미사용 — 최소 권한).
- **D-8 타임아웃 설정**: `CSSPICKER_RUN_TIMEOUT_MS` 범위(`10_000`~`600_000`) 밖이면 기동 실패(`DaemonConfigError`, 클램프 아님).
- **D-9 extension 상태**: run 상태는 전용 훅(`lib/agent-run/`)에 두고 `EditState` reducer는 변경하지 않는다(T-05).
- **선택 규칙**: 명시 선호 에이전트가 미가용이면 자동 폴백 없이 `activeAgentId: null` → `POST /runs` `400 no-available-agent`.
- **기타**: argv 전달(opencode) 프롬프트가 `30_000`자를 넘으면 claim 전에 `400 invalid-request`로 거부. 로그 토큰 마스킹은 청크 경계에서 토큰 접두와 일치하는 꼬리만 이월한다.
- **외부 force-release 후 exit 0**: 실행 중 클레임이 외부에서 해제(force-release)된 뒤 CLI가 종료 코드 `0`으로 끝나면 `markApplied`가 거부되어 run은 `status: 'completed'` + `errorMessage: 'claims released externally'`로 종료(`run:completed`)하고, 변경은 `applied`로 전이하지 않아 `pending`으로 남는다(`change:applied` 미발행).
- **데몬 종료(close) 시 활성 run**: 프로세스 트리 종료 후 클레임을 해제(`change:released`)하고 run은 `status: 'cancelled'` + `errorMessage: 'daemon shutting down'`으로 종료(`run:cancelled`)한다(사용자 취소는 `errorMessage: null`).
- **데몬 종료 중 `POST /runs`**: 종료(close) 진행 중 새 실행 요청은 `409 run-not-active`(`message: 'runner is shutting down'`)로 거부한다(확장은 '데몬이 종료 중입니다' 안내).

## 7. 예외 · 엣지 케이스
- **CLI 4종 모두 미설치**: `GET /agents`는 4종 모두 `available: false`, `activeAgentId: null`을 반환한다. `POST /runs`는 `400` `no-available-agent`를 반환하고, 확장 UI는 오류 배너 대신 기존 MCP `Pending 일괄 전송` 모드로 자연스럽게 폴백하며 CLI 설치 안내를 표시한다.
- **`projectRoot` 미해결(`unresolved`) 또는 경로 탈출 시도**: `createProjectRootResolver`가 루트를 찾지 못하거나 요청된 `projectRoot`가 실존 디렉터리가 아닌 경우 `400` `project-root-unresolved`로 즉시 거부한다. 데몬의 `process.cwd()`는 어떤 경우에도 사용하지 않는다.
- **동시 `[적용]` 중복 클릭 또는 MCP와 경합**:
  - 이미 활성 실행이 있는 상태에서 `POST /runs`가 들어오면 `409` `run-already-active` 반환.
  - 대상 `changeIds` 중 하나라도 이미 MCP 세션에 `claimed`되어 있으면 `409` `changes-already-claimed` 반환(부분 클레임 없이 원자적 거부).
- **실행 중 타임아웃 초과**: `CSSPICKER_RUN_TIMEOUT_MS` 만료 시 `SIGTERM` → `5_000ms` 후 `SIGKILL`, `ChangeStore` 클레임 해제(`change:released`), `run:failed`(`errorMessage: 'Execution timed out'`) 브로드캐스트.
- **사용자 취소(`POST /runs/:runId/cancel`)**: 실행 중 취소 시 `SIGTERM` → `5_000ms` 후 `SIGKILL`, 클레임 해제(`change:released`), `run:cancelled` 브로드캐스트. 이미 종료된 `runId`에 취소 요청 시 `409` `run-not-active`.
- **장시간 실행 중 `CSSPICKER_CLAIM_TIMEOUT_MS` 만료 위험**: 실행 중 `claimTimeoutMs / 2` 주기로 `ChangeStore.renew`를 호출해 클레임 만료를 방지하고, 실행 종료 시 타이머를 즉시 `clearInterval`한다.
- **대용량/바이너리 stdout·stderr 출력**: ANSI 제어문자 또는 대량 출력이 유입돼도 청크당 `4_096`바이트·`100ms` 배칭·총 `256KiB` 절단(`truncated: true` 안내)으로 WebSocket `WS_MAX_BUFFERED_BYTES`(1MiB) 강제 종료를 방지한다.
- **로그 내 페어링 토큰 노출 위험**: 자식 프로세스 `env`에서 토큰 변수를 제거하고, 브로드캐스트 직전 활성 페어링 토큰 문자열을 `[REDACTED]`로 치환한다.
- **프로세스 `ENOENT` / 실행 권한 오류**: 탐지 직후 바이너리가 삭제된 경우 `spawn`의 `error` 이벤트를 잡아 `run:failed`로 전이하고 클레임을 `release`하며 데몬 프로세스가 크래시되지 않게 방어한다.
- **Windows 환경(`.cmd`/`.exe`)**: `PATHEXT` 해석을 통해 실제 실행 파일을 탐지하고 `windowsHide: true`를 적용한다. `.cmd` 래퍼가 필요한 Windows npm 전역 설치 CLI의 경우에도 사용자 입력 문자열 결합 없이 고정 인자 배열과 `shell: false` 원칙을 준수하는 안전한 실행 전략을 단위 테스트로 검증한다.

## 8. 수용 기준 (AC-n)
- **AC-01 (4종 자동 탐지 및 설정 저장)**: mock 바이너리 환경에서 `GET /agents`가 `claude`, `codex`, `opencode`, `gemini` 4종의 가용 여부와 버전을 정확히 반환하고, `PUT /agents/config`가 `~/.csspicker/agent-config.json`을 권한 `0600`으로 저장하며 데몬 재시작 후에도 선택된 기본 어댑터가 유지된다.
- **AC-02 (보안 — `shell: false`, 인증, `projectRoot` 격리)**: 모든 신규 엔드포인트가 무효/누락 `x-csspicker-token` 요청을 `401`로 차단하고, `unresolved` `projectRoot` 요청을 `400`으로 차단하며, `spawn` 호출 옵션에 `shell: false`와 검증된 `cwd`가 강제되고 메타문자(`;`, `&&`, `$()`, `` ` ``)가 포함된 변경 메모·셀렉터가 셸 명령으로 해석되지 않음을 단위 테스트로 검증한다.
- **AC-03 (고정 프롬프트 규칙)**: `prompt-builder` 단위 테스트에서 생성된 프롬프트에 "인라인 `style` 속성 직접 삽입 금지" 및 "프로젝트 기존 스타일링 시스템(Tailwind·디자인 토큰·CSS 변수)으로 변환 적용" 지침과 `projectRoot` 범위 제한이 항상 포함됨을 확인한다.
- **AC-04 (원스톱 실행 및 실시간 `/ws` 스트리밍)**: mock CLI 실행 시 `POST /runs` → `202` 반환 후 `/ws`로 `run:started` → `run:log`(stdout/stderr) → `run:completed` 및 `change:claimed` → `change:applied` 이벤트가 순서대로 수신되며, 페어링 토큰 문자열이 로그에 포함돼도 `[REDACTED]`로 마스킹된다.
- **AC-05 (동시 실행 락 · 타임아웃 · 취소 · 클레임 해제)**: 활성 실행 중 중복 `POST /runs`가 `409` `run-already-active`를 반환하고, 타임아웃 초과 또는 `POST /runs/:runId/cancel` 시 자식 프로세스가 종료되며 `run:failed`/`run:cancelled` 및 `change:released`가 브로드캐스트되어 대상 변경이 `pending` 상태로 복원된다.
- **AC-06 (MCP 도구 5종 하이브리드 공존)**: 기존 `@csspicker/mcp-server` 테스트 스위트(`list_pending_changes`, `mark_changes_applied`, `get_screenshot`, `release_changes`, `renew_changes`)가 무수정으로 100% 통과하며, 실패/취소로 `released`된 변경을 MCP `list_pending_changes`로 정상 조회할 수 있다.
- **AC-07 (확장 UI 원클릭 `[적용]` 및 상태 배지)**: `@csspicker/extension` 단위 테스트 및 브라우저 검증에서 가용 CLI 존재 시 `[적용]` 클릭으로 실행이 시작되어 상태 배지(`실행 중` → `적용 완료`/`실패`/`취소됨`)와 실시간 로그가 갱신되고 `[취소]` 버튼이 동작하며, CLI 미탐지 시 기존 `Pending 일괄 전송`으로 폴백한다.
- **AC-08 (전체 빌드·타입·린트·테스트 통과)**: 루트 `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`가 모두 종료 코드 `0`으로 통과한다.

## 9. 가정과 리스크
### 가정
- **A-01**: 사용자의 로컬 개발 머신에 4종 CLI(`claude`, `codex`, `opencode`, `gemini`) 중 하나 이상이 사전 인증된 상태로 설치되어 있을 때 Headless 자동 적용이 동작하며, 미설치 환경에서는 기존 MCP 큐 방식으로 폴백한다.
- **A-02**: `intent.md`의 미해결 질문 2건은 이미 확정되었다 — ① 파일 수정 권한: 기본 활성화(브라우저 `[적용]` 클릭 시 검증된 `projectRoot` 내 즉시 적용), ② 1차 지원 어댑터: `claude`, `codex`, `opencode`, `gemini` 4종 모두 자동 탐지·어댑터 지원.
- **A-03**: 각 CLI 벤더의 최신 비대화형 플래그(`--permission-mode acceptEdits`, `exec --full-auto`, `run`, `--yolo` 등)는 어댑터 모듈(`packages/daemon/src/runner/adapters.ts`)에 격리되어 있어 향후 CLI 버전 변경 시 단일 파일 수정으로 대응 가능하다.

### 리스크 및 대응
- **R-01 (명령 인젝션 / 경로 탈출)**: 브라우저에서 전달된 CSS 값·메모·셀렉터가 셸로 해석될 위험 → `shell: false` 고정 인자 배열 + 프롬프트 `stdin`/단일 인자 전달 + `resolveExistingDirectory`(`realpath`) 검증 + 허용 목록 바이너리만 실행.
- **R-02 (장기 실행 / 고아 프로세스 / WebSocket 배압)**: CLI 무응답 또는 대용량 출력으로 데몬 행(hang)이나 `/ws` 1MiB 초과 단절 발생 → `CSSPICKER_RUN_TIMEOUT_MS` + `SIGTERM`/`SIGKILL` 정리 + 데몬 `close()` 훅 + 100ms/4KiB 로그 배칭·256KiB 상한.
- **R-03 (MCP와 클레임 경합)**: Headless CLI와 MCP 세션이 같은 `pending` 변경을 동시 수정할 위험 → `ChangeStore` `claimToken` 원자적 선점 공유 + 실행 중 주기적 `renew` + 실패/취소 시 `release`.
- **R-04 (Windows `.cmd` npm 래퍼 실행)**: Windows에서 `claude`/`codex`/`gemini` 등이 `.cmd` 배치 래퍼로 설치된 경우 `shell: false` 직접 `spawn` 시 `EINVAL`이 발생할 수 있음 → 구현 단계에서 `.exe` 직접 실행 우선 및 Windows npm `.cmd`의 Node 엔트리포인트(`node.exe <script.js>`) 해석 또는 안전 실행 테스트로 검증.
- **R-05 (계약 SSOT 드리프트)**: `packages/shared`만 수정하고 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 누락할 위험 → `plan.md` Step 1에 SSOT 선행 갱신을 강제 배치.

### 인계 충실성 대조표 (11범주 × 기록/반영/판정)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` (공통 — `INT-20261215-140844`) | §1 (개요 — 원 요구·Zero-Config 최우선) | §2 (Step 1~6 전체 목표 연결) | 통과 |
| ② 문제·영향 | `## 문제` (수동 MCP 호출·다단계 절차 불편) | §1·§2 (개요·In-scope 원스톱 적용) | §5 (사용성·호환성 파급 분석) | 통과 |
| ③ 제안 결과 | `## 제안 결과` (4종 자동 탐지·`spawn` 실행·`/ws` 스트리밍·MCP 하이브리드) | §4 (FR-01~FR-08)·§8 (AC-01~AC-08) | §3 (Intent 태스크 매핑) | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` (`server.ts:79,234-240`, `ws-hub.ts:14-80`, `mcp-server/src/server.ts:8-32`, `tools.ts:16-22`) | §3 (전체 ±0행 대조 + `server.ts:79` 드리프트 교정→`os-adapters/types.ts:1,37-59`·`file-permissions.ts:1,22-24`) | §2 (Step별 정확한 대상 파일 경로) | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`127.0.0.1`·페어링 토큰·`projectRoot` 제한·인라인 `style` 금지·MCP 5종 보존) | §5 (NFR-01~04)·§7 (예외·보안 경계) | §5 (보안·계약 리스크 및 완화책) | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (기반 재구현 금지)·`- D-02:` (그룹 3/4 분리 근거·폐기 대안) | §2 (Out-of-scope)·§9 (가정 A-01~03) | §5 (타 그룹 독립성·파급 범위) | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (`<script src>`/`npx` 그룹 4 제외, 기존 Extension+Daemon 단독 검증) | §2 (Out-of-scope 및 단독 검증 전제) | §5 (그룹 4 비의존 확인) | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01`/`D-02` 폐기 대안 + 확정 질문 2건(기본 활성화, 4종 지원) | §6 (계약 스키마·어댑터 4종)·§7 (폴백) | §5 (기각 대안 배제 및 어댑터 격리) | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (pnpm 모노레포 4패키지, NodeNext ESM, 단방향 의존, `127.0.0.1`) | §5 (NFR-03~04, 버전·스크립트 원문)·§9 | §2·§4 (검증 명령 원문) | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문` (2건 `[x]` 확정 완료) · `## 제약` | §9 (가정 A-01~03)·§10 (미해결 0건) | §5 (CLI 플래그 변경 리스크 대응) | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (`shell: false` 고정 인자 배열, 동시 실행 락/취소, 타임아웃, 페어링 권한 검증) + `- 관련 intent:` | §1·§4(FR-03,06)·§5(NFR-01)·§9 (모의 독해) | §3 (태스크 매핑)·§6 (실행 흐름) | 통과 |

- **새 세션 모의 독해 판정**: 통과 — 새 세션이 `spec.md`와 `plan.md`만으로 선행 계약 SSOT 갱신, 3개 패키지(`shared`/`daemon`/`extension`)의 정확한 파일·스키마·보안 제약(`shell: false`·`projectRoot` 격리·페어링 검증·동시 실행 락/취소/타임아웃·인라인 `style` 금지 프롬프트) 및 검증 명령을 추가 조사 없이 즉시 구현·검증할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
