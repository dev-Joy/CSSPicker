# Plan: MCP 대기 변경 조회 시 zLoom 자동 감지 및 적용 전 확인·intent 연계
- Intent: [INT-20261231-155156](intent.md) | Tier: 2 | 작성일: 2026-12-31
- Intent updated_at: 2026-12-31T15:51:56+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier: 2**
- **근거**:
  - 2개 패키지(`packages/shared`, `packages/mcp-server`) 수정과 공유 계약 문서(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.5) 선갱신이 포함된다.
  - 신규 모듈(`packages/mcp-server/src/zloom-detector.ts`)과 경로·symlink 경계 검증 및 `D-06③` 보안 불변식 검증이 필요하다.
  - `packages/daemon` 상태 머신·`packages/embed` UI·Headless Runner 경로는 무변경이므로 Tier 3(대규모 아키텍처/다중 런타임 변경)에는 해당하지 않는다.

## 2. 실행 순서 (Steps)
### Step 1. 공유 계약 문서 §6.5 선갱신 (`AGENTS.md` §4.2)
- **대상**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` (`§6.5` `:891-906`)
- **작업**: `list_pending_changes` 반환 계약에 `workflowHint?: McpWorkflowHint` (`{ confirmBeforeApply: true, detectedWorkflow: 'zloom', suggestedSkill: string, skipReasonPrefix: string }`, zLoom `.zloom/config.json` 감지 및 `changes >= 1`일 때만 노출)와 `confirmBeforeApply === true` 시 적용 전 확인·`skipped`(`intent:<INT-ID>`) 마감 규칙을 `[확정: INT-20261231-155156]`으로 추가한다.
- **검증**: `node scripts/verify-docs.mjs`
- **롤백**: `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`

### Step 2. `@csspicker/shared` MCP 응답 스키마 확장 및 테스트
- **대상**:
  - `packages/shared/src/schemas/mcp.ts`
  - `packages/shared/src/index.ts`
  - `packages/shared/src/schemas/mcp.test.ts`
- **작업**:
  - `MCP_DETECTED_WORKFLOWS = ['zloom'] as const`, `McpWorkflowHintSchema` 정의 및 `McpListPendingResultSchema`에 `workflowHint: McpWorkflowHintSchema.optional()` 추가(`erasableSyntaxOnly`·`verbatimModuleSyntax`·`zod` 전용 의존성 준수).
  - `packages/shared/src/index.ts`에서 `MCP_DETECTED_WORKFLOWS`, `McpWorkflowHintSchema`, `type McpDetectedWorkflow`, `type McpWorkflowHint` re-export.
  - `mcp.test.ts`에 `workflowHint` 유효/무효/생략 파싱 및 `MarkChangesAppliedArgsSchema`의 `ids: []` + `skipped: [{ id, reason: 'intent:INT-20261231-155156' }]` 케이스 추가.
- **검증**: `pnpm --filter @csspicker/shared test`
- **롤백**: `git checkout -- packages/shared/src/schemas/mcp.ts packages/shared/src/index.ts packages/shared/src/schemas/mcp.test.ts`

### Step 3. `packages/mcp-server` zLoom 감지기 신규 구현 및 단위 테스트
- **대상**:
  - `packages/mcp-server/src/zloom-detector.ts` (신규)
  - `packages/mcp-server/src/zloom-detector.test.ts` (신규)
- **작업**:
  - `ZLOOM_WORKFLOW_HINT`, `ZloomDetectorDeps`, `isSafeAbsoluteRoot`, `hasZloomConfig`, `detectZloomWorkflowHint` 구현.
  - 규칙 구현: `changes.length === 0` 즉시 `undefined`(I/O 0회), `workspaceRoot` 우선 단일 검사, 미지정 시 `verification?.projectRoot` 고유값 수집 + 복수 루트 혼재 시 하나라도 감지되면 `ZLOOM_WORKFLOW_HINT` 반환, `.zloom/config.json` 일반 파일 존재 여부 기준(`enabled: false` 포함), `..`/상대경로/symlink 외부 탈출/디렉터리/`EACCES` 등 fail-safe `false`.
  - `zloom-detector.test.ts`에 실제 임시 디렉터리(`mkdtemp`) + DI mock 기반 전 엣지 케이스(E-1~E-8) 단위 테스트 작성.
- **검증**: `pnpm --filter @csspicker/mcp-server test`
- **롤백**: `rm -f packages/mcp-server/src/zloom-detector.ts packages/mcp-server/src/zloom-detector.test.ts`

### Step 4. `pending-view.ts` · `tools.ts` · `server.ts` 연계 및 테스트
- **대상**:
  - `packages/mcp-server/src/pending-view.ts`
  - `packages/mcp-server/src/tools.ts`
  - `packages/mcp-server/src/server.ts`
  - `packages/mcp-server/src/{pending-view,tools,server,vertical-slice}.test.ts`
- **작업**:
  - `pending-view.ts`: `toMcpListPendingResult(value, workflowHint?)`에 `workflowHint` 선택 매핑 추가(미지정 시 키 생략).
  - `tools.ts`: `registerTools(server, client, logger?, zloomDetector?)` 시그니처 확장, `list_pending_changes` 핸들러에서 `detectZloomWorkflowHint` 호출 후 `toMcpListPendingResult(result.value, workflowHint)` 반환, `list_pending_changes` `description`에 정적 확인 우선·`skipped` 마감 안내 문구 추가(`D-06③` 준수).
  - `server.ts`: `MCP_SERVER_INSTRUCTIONS` 상수 정의, `new McpServer({ name, version }, { instructions: MCP_SERVER_INSTRUCTIONS })` 전달, `CreateCssPickerMcpServerOptions`에 선택적 `zloomDetector` DI 옵션 추가.
  - 기존 테스트 파일 보강: `pending-view.test.ts`(키 생략/포함), `tools.test.ts`(zLoom/비-zLoom/0건/description·`D-06③`), `server.test.ts`(`initialize` `instructions` 노출 검증), `vertical-slice.test.ts`(`list_pending_changes` → `workflowHint` 확인 → `mark_changes_applied` `ids: []` + `skipped: [{ id, reason: 'intent:INT-20261231-155156' }]` 왕복 검증).
- **검증**: `pnpm --filter @csspicker/mcp-server test`
- **롤백**: `git checkout -- packages/mcp-server/src/pending-view.ts packages/mcp-server/src/tools.ts packages/mcp-server/src/server.ts packages/mcp-server/src/pending-view.test.ts packages/mcp-server/src/tools.test.ts packages/mcp-server/src/server.test.ts packages/mcp-server/src/vertical-slice.test.ts`

### Step 5. 모노레포 전체 검증 및 정적 분석
- **대상**: 전체 워크스페이스(`packages/shared` 수정에 따른 `AGENTS.md` §4.7 전체 검증)
- **작업**: 단위/통합 테스트, 타입체크, 린트(불변식·문서 검증 포함), 포맷 체크를 순차 실행해 0오류 확인.
- **검증**: `pnpm test && pnpm typecheck && pnpm lint && pnpm format:check`
- **롤백**: 실패 원인 수정 후 재실행(필요 시 Step 1~4별 롤백)

## 3. Intent 태스크 매핑
| Intent 태스크 | 상태 | 매핑 Step | 비고 |
| :--- | :---: | :--- | :--- |
| `T-01 [P2] (착수 시 분해 예정)` | `[ ]` | Step 1 ~ Step 5 전체 | `planned` → `active` 착수 시 Step 1~5 기준으로 하위 태스크 분해 |

## 4. 검증 계획 (DoD)
- `게이트: 필수(하드) / 근거: 공용 계약(packages/shared) 스키마 확장 및 보안 불변식(D-06③)·경로 경계 검증 포함 / 방식: 2-pass`

### 필수 검증 명령 및 기대 결과 (`AGENTS.md` §4.7 반영)
| 검증 항목 | 실행 명령 | 기대 결과 | 매핑 AC |
| :--- | :--- | :--- | :--- |
| 공유 패키지 단위 테스트 | `pnpm --filter @csspicker/shared test` | 종료 코드 0 (`McpWorkflowHintSchema`, `McpListPendingResultSchema`, `MarkChangesAppliedArgsSchema` 전체 통과) | AC-6, AC-7 |
| MCP 서버 단위·통합 테스트 | `pnpm --filter @csspicker/mcp-server test` | 종료 코드 0 (`zloom-detector`, `pending-view`, `tools`, `server`, `vertical-slice` 전체 통과) | AC-1, AC-2, AC-3, AC-4, AC-5, AC-6 |
| 모노레포 전체 테스트 (`shared` 수정 필수) | `pnpm test` | 종료 코드 0 (전 패키지 테스트 0실패) | AC-7 |
| 모노레포 전체 타입체크 (`shared` 수정 필수) | `pnpm typecheck` | 종료 코드 0 (`NodeNext`, `erasableSyntaxOnly`, `verbatimModuleSyntax` 0오류) | AC-7 |
| 린트·불변식·문서 검증 | `pnpm lint` | 종료 코드 0 (`oxlint`, `pnpm lint:invariants`, `node scripts/verify-docs.mjs` 모두 통과) | AC-7 |
| 포맷 검증 | `pnpm format:check` | 종료 코드 0 (`oxfmt --check packages scripts` 위반 0건) | AC-7 |

### AC 커버리지 확인
- `spec.md §8` 전체 매핑: `AC-1`, `AC-2`, `AC-3`, `AC-4`, `AC-5`, `AC-6`, `AC-7` (7/7 누락 0건).

## 5. 리스크 · 파급
- **공유 계약 선갱신 누락 리스크**: `packages/shared`를 먼저 수정하면 `AGENTS.md` §4.2 및 `verify-docs` 정합성 위반 가능 → Step 1을 최선행으로 고정.
- **기존 테스트 스냅샷/어서션 파급**: `packages/mcp-server` 기존 테스트가 `list_pending_changes` 결과를 `toEqual`로 비교하는 경우, 테스트 픽스처의 `workspaceRoot`/`projectRoot`가 실제 `.zloom/config.json`이 있는 경로를 가리키면 `workflowHint`가 추가될 수 있음 → 테스트 픽스처 경로 확인 및 `zloomDetector` DI로 결정적 격리 보장.
- **보안 경계 파급**: `realpath`/`stat` 경로 처리에서 Windows/macOS 경로 구분자 또는 symlink 처리 차이 가능 → `path.isAbsolute` + 세그먼트 `'..'` 검사 + `path.relative(realRoot, realConfig)` 표준 API 사용으로 OS 중립성 확보.
- **범위 밖 무변경 확인**: `packages/daemon`, `packages/embed`, Headless Runner(`/runs`) 파일 수정 0건 유지.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: INT-20261204-014556 spec.md §6.5 선갱신"] --> S2["Step 2: packages/shared 스키마·export·테스트"]
  S2 --> S3["Step 3: packages/mcp-server zloom-detector.ts 구현·테스트"]
  S3 --> S4["Step 4: pending-view.ts · tools.ts · server.ts 연계·테스트"]
  S4 --> S5["Step 5: pnpm test · typecheck · lint · format:check"]
  S5 --> G{"정합성 게이트 2-pass 통과?"}
  G -->|Pass| Done["Phase 2 완료 · result.md 선생성(승인 대기)"]
  G -->|Fail| Fix["결함 수정 후 해당 Step 재검증"]
  Fix --> S5
```
