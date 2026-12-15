# Plan: 로컬 브릿지 데몬 Headless 코딩 에이전트 CLI 자동 탐지·실행 및 로그 스트리밍
- Intent: [INT-20261215-140846](intent.md) | Tier: 3 | 작성일: 2026-12-15
- Intent updated_at: 2026-12-15T14:21:00+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 3 (Strict)**
- **산정 근거**:
  1. **다중 패키지·공개 계약 변경**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 SSOT 선행 갱신 및 `@csspicker/shared`, `@csspicker/daemon`, `@csspicker/extension` 3개 패키지 동시 수정.
  2. **보안·프로세스 실행 경계**: 로컬 OS 자식 프로세스 `spawn`, 명령 인젝션 방지(`shell: false` 고정 인자 배열), 페어링 토큰 인증 및 로그 마스킹, `projectRoot` 디렉터리 격리, 동시 실행 락·타임아웃·강제 종료 수반.
  3. **실시간 스트리밍 + F-E UI 변경**: WebSocket `/ws` 이벤트 스키마 확장 및 Chrome Extension 사이드패널 UI(원클릭 `[적용]`, 상태 배지, 실시간 로그 뷰어, `[취소]`) 추가로 전체 빌드·정적 분석·단위/통합 테스트·브라우저 검증 필요.

## 2. 실행 순서 (Steps)
### Step 1. 공유 계약 SSOT 선행 갱신 및 `@csspicker/shared` 스키마·상수 확장
- **대상 파일**:
  - `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` (§6, `118-614`)
  - `packages/shared/src/constants.ts`
  - `packages/shared/src/schemas/runner.ts` (신규) + `packages/shared/src/schemas/runner.test.ts` (신규)
  - `packages/shared/src/schemas/ws-events.ts`
  - `packages/shared/src/index.ts`
- **작업 내용**:
  - `AGENTS.md §4.2`에 따라 기존 공유 계약 SSOT §6에 `AgentAdapterId`, `AgentPreference`, `DetectedAgent`, `RunStatus`, `RunSummary`, `RunLogEntry`, HTTP 5개 엔드포인트(`/agents`, `/agents/config`, `/runs`, `/runs/:runId`, `/runs/:runId/cancel`) 및 `WsServerEventSchema` `run:*` 5종을 먼저 반영한다.
  - `packages/shared`에 `zod` 기반 스키마와 상수(`AGENT_CONFIG_FILE_NAME`, `DEFAULT_RUN_TIMEOUT_MS` 등)를 추가하고 `index.ts`에서 NodeNext `.js` 확장자로 named export 재수출한다.
- **검증**: `pnpm --filter @csspicker/shared test && pnpm typecheck`
- **롤백**: `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md packages/shared/`

### Step 2. `@csspicker/daemon` 4종 CLI 어댑터·자동 탐지(Auto-Discovery)·설정 영속화 구현
- **대상 파일**:
  - `packages/daemon/src/config.ts` (`CSSPICKER_RUN_TIMEOUT_MS` 파싱·범위 클램프 추가)
  - `packages/daemon/src/runner/adapters.ts` (신규) + `adapters.test.ts` (신규)
  - `packages/daemon/src/runner/discovery.ts` (신규) + `discovery.test.ts` (신규)
- **작업 내용**:
  - `claude`, `codex`, `opencode`, `gemini` 4종 어댑터의 허용 바이너리명, 고정 인자 배열 빌더, 프롬프트 전달 방식을 구현한다(`shell: false` 고정).
  - `PATH`(`PATHEXT` 포함) 탐색 + 병렬 `--version` 프로브(`5_000ms` 타임아웃, `windowsHide: true`) + 메모리 캐시(`refresh` 지원)를 구현한다.
  - `~/.csspicker/agent-config.json`을 기존 `writePrivateFileAtomic`(`packages/daemon/src/runtime-file.ts`)로 권한 `0600` 저장·로드한다.
- **검증**: `pnpm --filter @csspicker/daemon test`
- **롤백**: `git checkout -- packages/daemon/src/config.ts` 및 `packages/daemon/src/runner/{adapters,discovery}*` 삭제

### Step 3. `@csspicker/daemon` 프롬프트 빌더 및 Headless 실행기(`RunnerService`) 구현
- **대상 파일**:
  - `packages/daemon/src/runner/prompt-builder.ts` (신규) + `prompt-builder.test.ts` (신규)
  - `packages/daemon/src/runner/runner-service.ts` (신규) + `runner-service.test.ts` (신규)
- **작업 내용**:
  - `prompt-builder`: `PendingChange[]`로부터 구조화된 프롬프트를 생성하되 "인라인 `style` 속성 직접 삽입 금지, 프로젝트 기존 스타일링 시스템(Tailwind·디자인 토큰·CSS 변수)으로 변환 적용" 규칙과 `projectRoot` 범위 제한을 고정 삽입한다.
  - `runner-service`:
    - `createProjectRootResolver` + `resolveExistingDirectory`(`realpath`)로 `projectRoot` 검증(데몬 자체 `cwd` 사용 금지).
    - 단일 활성 실행 락(`409` `run-already-active`) 및 `ChangeStore` 원자적 `claim` + 실행 중 주기적 `renew` + 완료 시 `applied` / 실패·타임아웃·취소 시 `release` 구현.
    - `child_process.spawn` (`shell: false`, `windowsHide: true`, 토큰 제거 `sanitizedEnv`), 타임아웃(`SIGTERM` → `5_000ms` → `SIGKILL`), 취소, 데몬 종료 시 강제 정리 구현.
    - stdout/stderr `100ms` / `4_096`바이트 배칭, `256KiB` 상한, 페어링 토큰 `[REDACTED]` 마스킹 후 `WsHub.broadcast` 호출.
- **검증**: `pnpm --filter @csspicker/daemon test` (mock 바이너리·메타문자 인젝션 차단·타임아웃·취소·토큰 마스킹·MCP 경합 단위 테스트 포함)
- **롤백**: `packages/daemon/src/runner/{prompt-builder,runner-service}*` 삭제

### Step 4. `@csspicker/daemon` HTTP 라우트 등록 및 `server.ts` 조립
- **대상 파일**:
  - `packages/daemon/src/http/routes/agents.ts` (신규) + `agents.test.ts` (신규)
  - `packages/daemon/src/http/routes/runs.ts` (신규) + `runs.test.ts` (신규)
  - `packages/daemon/src/server.ts` (`DaemonDeps`, `startDaemon`, `createRouter([...])`, `close()`)
- **작업 내용**:
  - `GET /agents`, `PUT /agents/config`, `POST /runs`, `GET /runs/:runId`, `POST /runs/:runId/cancel` 라우트를 구현하고 모두 기존 `security.ts`(`Host`, `Origin`, `x-csspicker-token`) 인증 미들웨어 보호 아래 배치한다.
  - `server.ts`에서 `DiscoveryService`·`RunnerService`를 DI 가능하게 조립하고 `DaemonHandle.close()` 시 활성 자식 프로세스를 종료한다.
- **검증**: `pnpm --filter @csspicker/daemon test && pnpm --filter @csspicker/mcp-server test`
- **롤백**: `git checkout -- packages/daemon/src/server.ts` 및 `packages/daemon/src/http/routes/{agents,runs}*` 삭제

### Step 5. `@csspicker/extension` 원클릭 `[적용]` · 실시간 상태 배지 · 스트리밍 로그 UI 구현
- **대상 파일**:
  - `packages/extension/lib/edit-store/daemon-adapter.ts`
  - `packages/extension/lib/edit-store/batch.ts`
  - `packages/extension/lib/edit-store/reducer.ts`
  - `packages/extension/lib/background/message-router.ts` (필요 시 신규 경로 전달 확인)
  - `packages/extension/components/AgentRunStatus.tsx` (신규) + `AgentRunStatus.test.tsx` (신규)
  - `packages/extension/components/EditPanel.tsx`, `packages/extension/components/BatchQueue.tsx`
  - `packages/extension/entrypoints/sidepanel/App.tsx`
- **작업 내용**:
  - 기존 `components/ui/`(`Badge`, `Banner`, `Button`, `Panel`, `Select`)와 `StatusBadge.tsx`를 재사용하여 에이전트 자동 탐지 상태·기본 어댑터 선택 드롭다운을 추가한다.
  - 가용 CLI가 있을 때 `[적용]` 클릭 시 draft 전송(`POST /changes`) → 즉시 실행(`POST /runs`)을 수행하고, CLI 미탐지 또는 MCP 모드 선택 시 기존 `Pending 일괄 전송`으로 폴백한다.
  - `WsServerEventSchema`로 수신되는 `run:started`, `run:log`, `run:completed`, `run:failed`, `run:cancelled`를 `reducer.ts`에 반영하여 실시간 상태 배지·접이식 로그 뷰어·`[취소]` 버튼을 제공한다.
- **검증**: `pnpm --filter @csspicker/extension typecheck && pnpm --filter @csspicker/extension test && pnpm --filter @csspicker/extension build`
- **롤백**: `git checkout -- packages/extension/` 및 `packages/extension/components/AgentRunStatus*` 삭제

### Step 6. 전체 모노레포 통합 검증 · E2E/브라우저 확인 · 정합성 리뷰
- **대상**: 전체 워크스페이스 (`@csspicker/shared`, `@csspicker/daemon`, `@csspicker/mcp-server`, `@csspicker/extension`)
- **작업 내용**:
  - 전체 린트, 타입체크, 단위/통합 테스트, 전체 빌드, 핵심 E2E 및 브라우저 검증 수행.
  - `zAgent-conformance-reviewer` 2-pass 정합성 리뷰 통과 확인.
- **검증**: `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm test:e2e:core`
- **롤백**: 단계별 `git checkout` 또는 브랜치 원복

## 3. Intent 태스크 매핑
> 현재 `intent.md`의 `## 작업 (Tasks)`는 `- [ ] T-01 [P2] (착수 시 분해 예정)`으로 미분해 상태이므로, 착수 시 아래 매핑 기준으로 원자적 태스크(`T-01`~`T-06`)로 분해한다.

| Intent 태스크 | 대응 Step | 대응 FR / AC | 설명 |
| :--- | :--- | :--- | :--- |
| `T-01` (착수 시 분해: `T-01`~`T-06`) | Step 1 | FR-01~07 / AC-01, AC-04 | 공유 계약 SSOT §6 갱신 및 `@csspicker/shared` 스키마·WS 이벤트 확장 |
| (분해 예정 `T-02`) | Step 2 | FR-01, FR-02 / AC-01 | 4종 CLI 어댑터 정의, Auto-Discovery 및 `agent-config.json`(`0600`) 영속화 |
| (분해 예정 `T-03`) | Step 3 | FR-03~07 / AC-02~05 | 고정 프롬프트 빌더 및 `RunnerService`(보안·락·타임아웃·취소·배압·마스킹) |
| (분해 예정 `T-04`) | Step 4 | FR-01~07 / AC-01,02,04,05,06 | 데몬 HTTP 라우트 5종 등록, `server.ts` 조립, MCP 5종 회귀 검증 |
| (분해 예정 `T-05`) | Step 5 | FR-08 / AC-07 | `@csspicker/extension` 원클릭 `[적용]`, 상태 배지, 로그 스트림, `[취소]` UI |
| (분해 예정 `T-06`) | Step 6 | 전체 / AC-08 | 전체 린트·타입·테스트·빌드·E2E 및 정합성 2-pass 검증 |

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A SSOT)**: `게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경(@csspicker/shared 및 계약 SSOT §6), ④ 보안·인증·자격증명(자식 프로세스 spawn·shell: false·페어링 검증·projectRoot 격리) / 방식: 2-pass`
- **정적 분석 · 린트 · 문서 검증**:
  - `pnpm lint` (`oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`) — Exit 0
  - `pnpm typecheck` (`pnpm -r typecheck`) — Exit 0
- **단위 · 통합 테스트**:
  - `pnpm test` (`pnpm -r test`: `@csspicker/shared`, `@csspicker/daemon`, `@csspicker/mcp-server`, `@csspicker/extension` 전수 `vitest run`) — Exit 0
  - 필수 테스트 커버리지: 4종 어댑터 탐지·우선순위·`0600` 설정 영속화, `shell: false` 및 메타문자 인젝션 차단, `projectRoot` 미해결 거부, `401` 토큰 인증 차단, 인라인 `style` 금지 프롬프트 포함 확인, 동시 실행 `409` 락, 타임아웃/취소 시 프로세스 종료 및 `change:released`, 로그 배칭·토큰 `[REDACTED]` 마스킹, MCP 도구 5종 회귀 무결성.
- **빌드 · 매니페스트 검증**:
  - `pnpm build` (`pnpm -r build`, `@csspicker/extension`의 `wxt build && node scripts/verify-manifest.mjs` 포함) — Exit 0
- **브라우저 · E2E 검증 (Tier 3 F-E 필수)**:
  - `pnpm test:e2e:core` (`playwright test --config=e2e/playwright.core.config.ts`) 및 브라우저 도구 우선순위(`ego-browser` → `Aside MCP` → Playwright)에 따른 사이드패널 상태 배지·로그 스트리밍·콘솔 에러 0건 확인.

## 5. 리스크 · 파급
- **공유 계약 변경 파급**: `WsServerEventSchema` 확장으로 `@csspicker/extension`의 `WsServerEventSchema.safeParse`와 `reducer.ts`가 신규 `run:*` 이벤트를 안전하게 처리해야 하며, `@csspicker/mcp-server`는 HTTP 전용이므로 영향 없음(`AGENTS.md §4.1`).
- **보안 리스크(명령 인젝션·토큰 유출·경로 탈출)**: `shell: false` 고정 인자 배열, 허용 목록 바이너리 제한, `resolveExistingDirectory`(`realpath`) 검증, 자식 프로세스 `env` 토큰 제거 + 로그 `[REDACTED]` 마스킹으로 차단한다.
- **운영 리스크(좀비 프로세스·WS 단절·클레임 만료)**: `SIGTERM`→`5_000ms`→`SIGKILL` 정리 + `DaemonHandle.close()` 훅 + `100ms`/`4KiB` 로그 배칭 + `claimTimeoutMs/2` 주기 `renew`로 완화한다.
- **타 그룹 intent 독립성**: 그룹 1(`INT-20261215-140844`), 그룹 2(`INT-20261215-140845`), 그룹 4(`INT-20261215-140847`)와 선후 의존 없이 기존 Extension + Daemon 환경에서 단독 구현·검증 가능하다(D-02).
- **플랫폼 차이(macOS/Linux/Windows)**: 어댑터 탐색(`PATH`/`PATHEXT`) 및 프로세스 종료 시그널 처리를 OS 중립 헬퍼로 분리해 단위 테스트로 검증한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: 계약 SSOT §6 갱신 및 @csspicker/shared 스키마·WS 이벤트 확장"] --> S2["Step 2: @csspicker/daemon 4종 CLI 어댑터·Auto-Discovery·agent-config(0600)"]
  S2 --> S3["Step 3: 프롬프트 빌더(인라인 style 금지) 및 RunnerService(spawn·락·타임아웃·취소·배압)"]
  S3 --> S4["Step 4: 데몬 HTTP 라우트 5종 등록·server.ts 조립·MCP 5종 회귀 검증"]
  S4 --> S5["Step 5: @csspicker/extension 원클릭 [적용]·상태 배지·로그 스트림·[취소] UI"]
  S5 --> S6["Step 6: 전체 lint·typecheck·test·build·E2E 및 정합성 2-pass 리뷰"]
```
