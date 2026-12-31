# Spec: MCP 대기 변경 조회 시 zLoom 자동 감지 및 적용 전 확인·intent 연계
- Intent: [INT-20261231-155156](intent.md) | 작성일: 2026-12-31
- Intent updated_at: 2026-12-31T15:51:56+09:00

## 1. 개요
- CSSPicker MCP 서버(`packages/mcp-server`)에서 에이전트가 `list_pending_changes`를 호출할 때, 대상 프로젝트 루트에 `.zloom/config.json`이 존재하는지 읽기 전용으로 자동 감지한다.
- zLoom 프로젝트가 감지되고 반환할 대기 변경(`changes`)이 1건 이상인 경우, 구조화 응답 메타(`workflowHint`)와 MCP 서버 `instructions`·도구 설명을 통해 에이전트가 즉시 소스를 수정하지 않고 사용자에게 **"바로 코드 수정 vs `/z-intent-create`로 intent 생성"**을 먼저 질문하도록 유도한다.
- 사용자가 intent 생성을 선택해 `intent.md`를 생성한 뒤에는 기존 `mark_changes_applied`의 `skipped` 상태(`skipReason: "intent:INT-YYYYMMDD-HHMMSS"`)로 큐를 마감해 중복 노출과 "코드 적용 완료" 오해를 방지한다.
- `.zloom/config.json`이 없는 비-zLoom 프로젝트이거나 대기 변경이 0건인 경우에는 `workflowHint`를 생략해 기존 동작과 100% 동일하게 유지한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 공유 계약 문서 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.5(`list_pending_changes` 응답 스키마 `workflowHint?` 추가 및 확인 우선 규칙) 선갱신(`AGENTS.md` §4.2).
- `packages/shared/src/schemas/mcp.ts` 및 `packages/shared/src/index.ts`에 `McpWorkflowHintSchema`·`MCP_DETECTED_WORKFLOWS` 정의 및 `McpListPendingResultSchema` 선택 필드(`workflowHint?`) 확장 + 단위 테스트.
- `packages/mcp-server/src/zloom-detector.ts` 신규 모듈 구현(읽기 전용 `.zloom/config.json` 파일 존재 검사, 후보 루트 결정 및 복수 `projectRoot` 혼재 판정, 경로·symlink 안전 가드, fail-safe 오류 처리) + 단위 테스트.
- `packages/mcp-server/src/pending-view.ts`에 `workflowHint?` 매핑 인자 추가.
- `packages/mcp-server/src/tools.ts`의 `list_pending_changes` 핸들러에 감지 연계 및 도구 `description` 정적 문구 보강(`D-06③` 준수).
- `packages/mcp-server/src/server.ts`의 `new McpServer({ name, version }, { instructions })`에 중립적 확인 우선·`skipped` 마감 규칙 추가 및 단위·통합 테스트.

### Out-of-scope
- `packages/embed` 브라우저 확장 UI 변경(브라우저 전송 시점 분기 UI 미도입 — `D-01`).
- `packages/daemon` 상태 머신 신규 상태(`deferred`·`intent_created` 등) 추가(`D-04`).
- 데몬 Headless Runner(`/runs`) 경로 변경(`D-01`).
- 브라우저 전송 시 채팅 세션 강제 깨우기(MCP 프로토콜 제약).
- PC 전역 `~/.zloom` 설치 여부 기준 감지(`D-03`에서 폐기).

### 전제
- `packages/mcp-server`는 기동 시 `homedir()`만 받으며(`packages/mcp-server/src/index.ts:12`), 대상 프로젝트 경로는 `list_pending_changes` 호출 시 `workspaceRoot` 인자 또는 각 `change.verification.projectRoot`로 전달된다.

## 3. 영향 시스템 · 모듈 · 데이터
| 구분 | 경로 (실존 `경로:라인`) | 역할 및 변경 내용 |
| :--- | :--- | :--- |
| 공유 계약 SSOT | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md §6.5` | `§6.5` `list_pending_changes` 응답 계약(`workflowHint?`) 및 확인 우선 규칙 선갱신 |
| 공유 스키마 | `packages/shared/src/schemas/mcp.ts:16-54`, `:119-130` | `ListPendingChangesArgsSchema`(`:16-20`), `MarkChangesAppliedArgsSchema`(`:22-26`), `McpPendingChangeSchema`(`:119-123`), `McpListPendingResultSchema`(`:125-130`)에 `McpWorkflowHintSchema` 및 `workflowHint?` 추가 |
| 공유 배럴 export | `packages/shared/src/index.ts` | `MCP_DETECTED_WORKFLOWS`, `McpWorkflowHintSchema`, `type McpDetectedWorkflow`, `type McpWorkflowHint` re-export |
| 공유 검증 스키마 (참조) | `packages/shared/src/schemas/verification.ts:16-30` | `SourceAnchorVerificationSchema.projectRoot`(`:18`) 후보 루트 추출 출처(무변경) |
| MCP 감지 모듈 (신규) | `packages/mcp-server/src/zloom-detector.ts` | 읽기 전용 `.zloom/config.json` 존재 검사, 후보 루트 결정, 경로/symlink 안전 가드, fail-safe 판정 |
| MCP 응답 뷰 | `packages/mcp-server/src/pending-view.ts:11-33` | `toMcpListPendingResult`(`:28-33`)에 선택적 `workflowHint` 매핑 추가 |
| MCP 도구 등록 | `packages/mcp-server/src/tools.ts:19-28`, `:32-41`, `:44-186` | `list_pending_changes`(`:50-78`) 핸들러에 `detectZloomWorkflowHint` 연계 및 `description` 정적 문구 보강(`mark_changes_applied` `:80-91` 기존 계약 재사용) |
| MCP 서버 조립 | `packages/mcp-server/src/server.ts:34-41` | `new McpServer({ name, version }, { instructions })`에 중립적 확인 우선 규칙 주입 및 테스트용 detector DI 옵션 지원 |
| MCP 진입점 (참조) | `packages/mcp-server/src/index.ts:9-19` | `main`(`:12-13`), 기동 시 `homedir()` 전달(무변경) |
| MCP 데몬 클라이언트 (참조) | `packages/mcp-server/src/daemon-client.ts:321-361` | `listPending`(`:321-355`), `markApplied`(`:356-361`) 기존 HTTP 프록시 유지(무변경) |
| 데몬 격리 필터 (참조) | `packages/daemon/src/isolation/workspace-isolation-filter.ts:23-34` | §6.6.5 격리 필터 및 `WORKSPACE_ROOT_NOT_PROVIDED_WARNING` 참조(무변경) |
| 테스트 | `packages/shared/src/schemas/mcp.test.ts`, `packages/mcp-server/src/{zloom-detector,pending-view,tools,server,vertical-slice}.test.ts` | 스키마·감지기·뷰·도구·서버 `instructions`·수직 슬라이스 검증 |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (zLoom 프로젝트 읽기 전용 자동 감지)**: `packages/mcp-server/src/zloom-detector.ts`는 주어진 후보 루트 디렉터리 `<root>`에 대해 `<root>/.zloom/config.json`이 실존하는 **일반 파일(`isFile()`)**인지 읽기 전용으로 검사한다.
  - 파일 내부 JSON 파싱이나 `enabled` 값 평가는 수행하지 않는다(`enabled: false`여도 사용자가 수동 `/z-intent-create`를 실행할 수 있으므로 파일 존재 여부만 기준 — `D-03`).
  - 파일시스템 쓰기·생성·수정은 일절 수행하지 않는다.
- **FR-2 (후보 루트 결정 및 복수 `projectRoot` 혼재 규칙)**:
  1. `list_pending_changes` 호출 인자 `args.workspaceRoot`가 공백 제외 비어 있지 않은 문자열로 제공되면, **해당 `workspaceRoot` 단일 경로만** 후보 루트로 검사한다(`changes[].verification.projectRoot`는 검사하지 않는다).
  2. `args.workspaceRoot`가 미지정(또는 빈 문자열/공백)이면, 데몬 응답 `changes` 각 항목의 `verification?.projectRoot` 중 공백 제외 비어 있지 않은 문자열을 추출해 중복 제거한 고유 경로 목록을 검사한다.
  3. 복수 `projectRoot`가 혼재할 때 **하나라도** `.zloom/config.json` 일반 파일이 존재하면 zLoom 감지(`true`)로 판정한다(안전측 fail-safe: 일부만 zLoom인 프로젝트에서 의도치 않은 즉시 코드 수정 방지).
  4. 데몬 응답의 `changes.length === 0`이면 감지 여부와 무관하게 파일시스템 검사를 건너뛰고 `workflowHint`를 생략(`undefined`)한다.
- **FR-3 (구조화 응답 메타 `workflowHint` 조건부 노출)**:
  - FR-1·FR-2에서 zLoom이 감지되고 `changes.length >= 1`일 때만 `list_pending_changes` 응답 JSON(`content[0].text` 및 `structuredContent`) 최상위에 `workflowHint` 필드를 포함한다:
    ```json
    {
      "confirmBeforeApply": true,
      "detectedWorkflow": "zloom",
      "suggestedSkill": "z-intent-create",
      "skipReasonPrefix": "intent:"
    }
    ```
  - 비-zLoom 프로젝트(감지 `false`)이거나 `changes.length === 0`일 때는 `workflowHint` 키 자체를 응답 객체에 포함하지 않는다(`undefined`, 기존 응답 구조 100% 유지 — `D-02`).
- **FR-4 (MCP 서버 `instructions` 중립 규칙 주입)**:
  - `packages/mcp-server/src/server.ts`의 `new McpServer({ name, version }, { instructions })`에 정적 `MCP_SERVER_INSTRUCTIONS` 문자열을 전달한다(`@modelcontextprotocol/sdk` `^1.32.2` `McpServerOptions.instructions` 정식 옵션).
  - `instructions`에는 다음 중립 규칙을 명시한다:
    1. `list_pending_changes` 응답에 `workflowHint.confirmBeforeApply === true`가 포함된 경우, 소스 코드를 즉시 수정하지 말고 사용자에게 **(a) 바로 코드 수정** 또는 **(b) `workflowHint.suggestedSkill`(예: `/z-intent-create`)로 intent 생성** 중 선택하도록 먼저 질문하라.
    2. 사용자가 intent 생성을 선택해 `intent.md`가 생성되면, `mark_changes_applied`를 `ids: []`, `skipped: [{ id, reason: "intent:<INT-ID>" }]`(선점한 경우 `claimToken` 포함)로 호출해 큐를 마감하라.
    3. 응답에 `workflowHint`가 없으면 기존 적용 절차를 따른다.
- **FR-5 (`list_pending_changes` 도구 `description` 정적 보강)**:
  - `packages/mcp-server/src/tools.ts`의 `list_pending_changes` `description`에 정적 문구로만 `workflowHint.confirmBeforeApply === true` 확인 우선 및 `skipped` 마감 안내를 간결히 보강한다.
  - 페이지 유래 문자열·`note`·`styleRequest`·`workspaceRoot`·`projectRoot` 등 런타임 값은 절대 `description`·`instructions`·`workflowHint`에 보간하지 않는다(`D-06③`).
- **FR-6 (기존 `mark_changes_applied` `skipped` 마감 연계)**:
  - 별도 도구·상태를 추가하지 않고 기존 `mark_changes_applied`의 `ids: []`, `skipped: [{ id, reason: "intent:INT-YYYYMMDD-HHMMSS" }]` 계약을 그대로 사용한다(`MarkChangesAppliedArgsSchema`는 `ids` 0개 허용, `SkippedItemSchema.reason`·`PendingChangeBaseSchema.skipReason` 모두 길이 제한 없음 — `D-04`).
  - `claim: true`로 선점한 항목은 발급된 `claimToken`을 함께 전달해 마감하며, `claim: false`로 조회한 미선점 항목은 `claimToken` 없이 마감하거나 필요 시 선점 후 마감할 수 있다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (보안 불변식 `D-06③`)**: 페이지 유래 문자열(컴포넌트/클래스명, 셀렉터, `textSnippet`, `documentTarget`, `styleProps`, `styleReference`, `parentChange`, `structuredRequests`, `afterTokenValue`, 소스 경로)·`note`·`styleRequest`는 순수 데이터로만 전달하며, `instructions`·도구 `description`·`workflowHint`에 어떠한 런타임 데이터도 보간·연결하지 않는다.
- **NFR-2 (읽기 전용·Fail-Safe 감지)**: 파일시스템 오류(`ENOENT`, `ENOTDIR`, `EACCES`, `EPERM`, `ELOOP` 등) 또는 비정상 경로 입력 시 예외를 상위로 전파하지 않고 `false`(미감지)로 처리해 `list_pending_changes` 응답 자체를 실패시키지 않는다.
- **NFR-3 (경로 안전성)**:
  - 상대경로이거나 `..` 세그먼트를 포함한 후보 루트는 즉시 거부(`false`)한다.
  - 후보 루트 자체·`<root>/.zloom`·`<root>/.zloom/config.json`에 대해 `realpath` 검증을 수행해 symlink가 후보 루트(`realpath(<root>)`) 밖으로 탈출하는 경우 거부(`false`)한다.
  - `<root>/.zloom/config.json`이 일반 파일(`stat.isFile()`)이 아닌 경우(디렉터리, 소켓, FIFO 등) `false`로 처리한다.
- **NFR-4 (성능)**:
  - `changes.length === 0`이면 파일시스템 I/O를 0회 수행한다.
  - 후보 루트 목록은 중복 제거 후 고유 루트당 비동기 파일시스템 확인을 최대 1회 수행하며, 첫 번째 감지 성공 시 즉시 단락(short-circuit) 반환한다.
- **NFR-5 (패키지 의존 방향 및 TS/코드 규약)**:
  - `packages/shared` ← `daemon`·`mcp-server`·`embed` 단방향 의존을 유지하며, `packages/shared`는 `zod` 외 런타임 의존성을 추가하지 않는다.
  - `packages/mcp-server`는 데몬과 HTTP로만 통신하며 큐를 직접 조작하지 않는다.
  - `erasableSyntaxOnly`(`enum`·`namespace` 금지, `as const` 유니언 사용), `verbatimModuleSyntax`(`import type`), `NodeNext`(상대 경로 `.js` 확장자), named export, `kebab-case.ts` 파일명 규약을 준수한다(`AGENTS.md` §4).

## 6. 인터페이스 · 데이터 스키마
### 6.1 공유 스키마 (`packages/shared/src/schemas/mcp.ts`) — **[확정]**
```ts
export const MCP_DETECTED_WORKFLOWS = ['zloom'] as const;

export const McpWorkflowHintSchema = z.object({
  confirmBeforeApply: z.literal(true),
  detectedWorkflow: z.enum(MCP_DETECTED_WORKFLOWS),
  suggestedSkill: z.string().min(1),
  skipReasonPrefix: z.string().min(1),
});

export const McpListPendingResultSchema = z.object({
  changes: z.array(McpPendingChangeSchema),
  warnings: z.array(ChangeWarningSchema).optional(),
  claimToken: z.string().optional(),
  claimedAt: z.string().datetime().optional(),
  workflowHint: McpWorkflowHintSchema.optional(),
});

export type McpDetectedWorkflow = (typeof MCP_DETECTED_WORKFLOWS)[number];
export type McpWorkflowHint = z.infer<typeof McpWorkflowHintSchema>;
```
- `packages/shared/src/index.ts`에서 `MCP_DETECTED_WORKFLOWS`, `McpWorkflowHintSchema`, `type McpDetectedWorkflow`, `type McpWorkflowHint`를 named export로 재노출한다.
- 선행 갱신 대상: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.5.1(`list_pending_changes` 반환 스키마에 `workflowHint?: McpWorkflowHint` 및 확인 우선 규칙 명시).

### 6.2 zLoom 감지기 (`packages/mcp-server/src/zloom-detector.ts`) — **[확정]**
```ts
export const ZLOOM_WORKFLOW_HINT: McpWorkflowHint = {
  confirmBeforeApply: true,
  detectedWorkflow: 'zloom',
  suggestedSkill: 'z-intent-create',
  skipReasonPrefix: 'intent:',
} as const;

export type ZloomDetectorDeps = {
  readonly realpath: (path: string) => Promise<string>;
  readonly stat: (path: string) => Promise<{ isFile: () => boolean }>;
};

export const isSafeAbsoluteRoot = (rootPath: string): boolean => ...;
export const hasZloomConfig = async (
  rootPath: string,
  deps?: Partial<ZloomDetectorDeps>,
): Promise<boolean> => ...;
export const detectZloomWorkflowHint = async (
  args: Pick<ListPendingChangesArgs, 'workspaceRoot'>,
  changes: readonly PendingChange[],
  deps?: Partial<ZloomDetectorDeps>,
): Promise<McpWorkflowHint | undefined> => ...;
```
- `isSafeAbsoluteRoot`: 공백 제거 후 비어 있지 않고 `path.isAbsolute(rootPath)`가 참이며 원시 경로 세그먼트에 `'..'`가 없는지 검사.
- `hasZloomConfig`:
  1. `isSafeAbsoluteRoot(rootPath)`가 거짓이면 `false`.
  2. `realRoot = await realpath(rootPath)` 실패 시 `false`.
  3. `configPath = path.join(realRoot, '.zloom', 'config.json')`, `realConfig = await realpath(configPath)` 실패 시 `false`.
  4. `path.relative(realRoot, realConfig)`가 빈 문자열이거나 `'..'`로 시작하거나 절대경로이면(symlink 탈출) `false`.
  5. `const info = await stat(realConfig); return info.isFile();` (예외 시 `false`).
- `detectZloomWorkflowHint`:
  1. `changes.length === 0`이면 즉시 `undefined` 반환(I/O 0회).
  2. `args.workspaceRoot?.trim()`이 비어 있지 않으면 후보 목록은 `[args.workspaceRoot.trim()]`.
  3. 아니면 `changes`에서 `change.verification?.projectRoot?.trim()` 중 비어 있지 않은 값을 순서 유지 중복 제거(`Set`)해 후보 목록 구성.
  4. 후보 목록을 순회하며 `await hasZloomConfig(candidate, deps)`가 `true`인 첫 후보에서 `ZLOOM_WORKFLOW_HINT` 반환; 모두 `false`이거나 후보가 비어 있으면 `undefined` 반환.

### 6.3 응답 뷰 (`packages/mcp-server/src/pending-view.ts`) — **[확정]**
```ts
export const toMcpListPendingResult = (
  value: DaemonListPendingResult,
  workflowHint?: McpWorkflowHint,
): McpListPendingResult => ({
  changes: value.changes.map(toMcpPendingChange),
  ...(value.warnings === undefined ? {} : { warnings: value.warnings }),
  ...(value.claimToken === undefined ? {} : { claimToken: value.claimToken }),
  ...(value.claimedAt === undefined ? {} : { claimedAt: value.claimedAt }),
  ...(workflowHint === undefined ? {} : { workflowHint }),
});
```

### 6.4 MCP 서버 `instructions` 및 DI (`packages/mcp-server/src/server.ts`, `tools.ts`) — **[확정]**
- `packages/mcp-server/src/server.ts`:
  - `export const MCP_SERVER_INSTRUCTIONS: string` 상수 정의(중립적 확인 우선 규칙, `workflowHint.confirmBeforeApply === true` 분기, `workflowHint.suggestedSkill` 안내, `mark_changes_applied` `ids: []` + `skipped: [{ id, reason: "intent:<INT-ID>" }]` 마감, `workflowHint` 부재 시 기존 적용 절차 유지, 페이지 데이터 보간 금지).
  - `CreateCssPickerMcpServerOptions`에 `readonly zloomDetector?: Partial<ZloomDetectorDeps>` 선택 필드 추가.
  - `new McpServer({ name: MCP_SERVER_NAME, version: options.version ?? readMcpServerVersion() }, { instructions: MCP_SERVER_INSTRUCTIONS })`.
  - `registerTools(server, client, options.logger, options.zloomDetector)`.
- `packages/mcp-server/src/tools.ts`:
  - `list_pending_changes` 핸들러에서 `result.ok`일 때 `const workflowHint = await detectZloomWorkflowHint(args, result.value.changes, zloomDetector)`를 호출해 `successResult(toMcpListPendingResult(result.value, workflowHint))` 반환.
  - `list_pending_changes` `description` 끝에 정적 안내 1문단 추가: `workflowHint.confirmBeforeApply === true` 존재 시 코드 수정 전 사용자에게 바로 코드 수정 vs `workflowHint.suggestedSkill`로 intent 생성을 먼저 확인하고, intent 생성 완료 시 `mark_changes_applied`에 `ids: []`와 `skipped: [{ id, reason: "<skipReasonPrefix><INT-ID>" }]`(선점 시 `claimToken` 포함)로 마감할 것.

## 7. 예외 · 엣지 케이스
| # | 시나리오 | 기대 동작 |
| :--- | :--- | :--- |
| E-1 | `changes.length === 0` (zLoom 프로젝트 포함) | 파일시스템 조회 0회, `workflowHint` 키 생략(`undefined`) |
| E-2 | `workspaceRoot` 미지정 + 모든 항목의 `verification.projectRoot` 부재/빈 문자열 | 후보 목록 0건 → `workflowHint` 키 생략(`undefined`) |
| E-3 | `workspaceRoot` 미지정 + 복수 `projectRoot` 혼재(예: A는 zLoom, B는 비-zLoom) | A에서 `.zloom/config.json` 감지 → 안전측(fail-safe)으로 `workflowHint` 반환(의도치 않은 즉시 코드 수정 방지) |
| E-4 | `workspaceRoot` 지정(비-zLoom) + 항목의 `verification.projectRoot`는 zLoom | 명시된 `workspaceRoot` 단일 경로만 검사 → `workflowHint` 키 생략 |
| E-5 | `.zloom/config.json`이 디렉터리이거나 권한 오류(`EACCES`/`EPERM`) 발생 | 예외 미전파(fail-safe `false`), `list_pending_changes`는 정상 응답(`workflowHint` 생략) |
| E-6 | `.zloom` 또는 `.zloom/config.json`이 `<root>` 바깥 파일을 가리키는 symlink | `realpath` 경계 검사 실패 → 거부(`false`), `workflowHint` 생략 |
| E-7 | `workspaceRoot`가 상대경로이거나 `..` 세그먼트를 포함(예: `../proj`, `/a/../b`) | `isSafeAbsoluteRoot` 거부(`false`), `workflowHint` 생략 |
| E-8 | `.zloom/config.json` 내부에 `"enabled": false` 또는 손상된 JSON이 들어 있음 | 파일 내용 파싱 없이 일반 파일 존재 여부만 검사 → 감지(`true`), `workflowHint` 반환(`D-03`) |
| E-9 | `claim: false`로 조회 후 사용자가 intent 생성 선택 | `claimToken` 없이 `mark_changes_applied({ ids: [], skipped: [{ id, reason: "intent:<INT-ID>" }] })` 호출(또는 선점 후 `claimToken` 포함 호출)로 정상 마감 |
| E-10 | `list_pending_changes`가 데몬 오류(`daemon-not-running` 등) 반환 | 기존 `fail('list_pending_changes', result.error)` 그대로 반환(감지기 미호출) |

## 8. 수용 기준 (AC-n)
- **AC-1 (zLoom 프로젝트 감지 및 `workflowHint` 반환)**: `.zloom/config.json` 일반 파일이 존재하는 프로젝트(`enabled: false` 포함)에서 `changes >= 1`로 `list_pending_changes` 호출 시 응답에 `workflowHint: { confirmBeforeApply: true, detectedWorkflow: 'zloom', suggestedSkill: 'z-intent-create', skipReasonPrefix: 'intent:' }`가 포함된다.
  - 확인방법: (자동) `pnpm --filter @csspicker/mcp-server test` — `zloom-detector.test.ts`·`tools.test.ts`·`vertical-slice.test.ts`에서 임시 디렉터리(`.zloom/config.json` 존재 및 `enabled: false` 케이스)로 `list_pending_changes` 호출 시 `structuredContent.workflowHint`와 `JSON.parse(content[0].text).workflowHint`가 기대 객체와 일치함을 검증(종료 코드 0).
- **AC-2 (비-zLoom 및 0건 무영향)**: `.zloom/config.json`이 없는 프로젝트이거나 `changes.length === 0`인 경우 응답 객체에 `workflowHint` 키가 존재하지 않는다(`'workflowHint' in parsed === false`).
  - 확인방법: (자동) `pnpm --filter @csspicker/mcp-server test` — `zloom-detector.test.ts`·`pending-view.test.ts`·`tools.test.ts`에서 비-zLoom 루트와 `changes: []` 케이스의 `'workflowHint' in result`가 `false`이고, `changes: []` 시 detector `stat`/`realpath` 호출 횟수가 0회임을 검증(종료 코드 0).
- **AC-3 (후보 루트 우선순위 및 복수 `projectRoot` 혼재 판정)**: `workspaceRoot`가 주어지면 해당 단일 경로만 검사하고, 미지정 시 `changes[].verification.projectRoot` 고유 경로들을 검사해 하나라도 zLoom이면 `workflowHint`를 반환한다.
  - 확인방법: (자동) `pnpm --filter @csspicker/mcp-server test` — `zloom-detector.test.ts`에서 ① `workspaceRoot`(비-zLoom) + `projectRoot`(zLoom) → `undefined`, ② `workspaceRoot` 미지정 + `[비-zLoom, zLoom]` 혼재 → `ZLOOM_WORKFLOW_HINT`, ③ 중복 `projectRoot` dedupe(동일 경로 1회만 검사) 케이스 통과(종료 코드 0).
- **AC-4 (경로 안전성·Fail-Safe 및 `D-06③` 불변식)**: `..` 포함/상대경로, `<root>` 외부 symlink 탈출, `.zloom/config.json` 디렉터리, `EACCES` 오류 시 예외 없이 `workflowHint` 미노출로 정상 응답하며, `note`·`styleRequest` 등 페이지 유래 문자열이 `workflowHint`·`instructions`·`description`에 보간되지 않는다.
  - 확인방법: (자동) `pnpm --filter @csspicker/mcp-server test` — `zloom-detector.test.ts`·`tools.test.ts`에서 symlink 탈출·`..`·디렉터리·`EACCES` mock 케이스가 throw 없이 `undefined`를 반환하고, 악성 `note`/`styleRequest` 문자열이 `workflowHint` 및 `MCP_SERVER_INSTRUCTIONS`·도구 `description`에 미포함됨을 검증(종료 코드 0).
- **AC-5 (MCP 서버 `instructions` 및 도구 `description` 중립 규칙)**: `createCssPickerMcpServer`로 생성된 MCP 서버가 초기화 응답(`initialize`)에 `instructions`를 노출하고, `instructions`와 `list_pending_changes` `description`에 `workflowHint.confirmBeforeApply` 확인 우선·`z-intent-create` 선택·`mark_changes_applied` `skipped`(`intent:`) 마감 규칙이 포함된다.
  - 확인방법: (자동) `pnpm --filter @csspicker/mcp-server test` — `server.test.ts`·`tools.test.ts`에서 `InMemoryTransport` 기반 클라이언트 `initialize` 결과의 `getInstructions()` 및 `listTools()` `list_pending_changes.description` 문자열 어서션 통과(종료 코드 0).
- **AC-6 (`mark_changes_applied` `skipped` + `intent:<INT-ID>` 마감 호환)**: `ids: []`, `skipped: [{ id, reason: 'intent:INT-20261231-155156' }]`(`claimToken` 포함/미포함 모두)로 `mark_changes_applied` 호출 시 `MarkChangesAppliedArgsSchema` 및 수직 슬라이스에서 정상 마감된다.
  - 확인방법: (자동) `pnpm --filter @csspicker/shared test && pnpm --filter @csspicker/mcp-server test` — `mcp.test.ts` 스키마 파싱 및 `vertical-slice.test.ts`에서 `list_pending_changes` → `mark_changes_applied({ ids: [], skipped: [{ id, reason: 'intent:INT-20261231-155156' }], claimToken })` 왕복 검증 통과(종료 코드 0).
- **AC-7 (공유 계약 정합성 및 모노레포 전체 검증)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.5 갱신 및 `McpListPendingResultSchema` 확장 후 모노레포 전체 테스트·타입체크·린트·포맷 검증이 모두 통과한다.
  - 확인방법: (자동) `pnpm test && pnpm typecheck && pnpm lint && pnpm format:check` 모두 종료 코드 0.

## 9. 가정과 리스크
### 가정
- MCP 호스트(Claude Code, Cursor, Antigravity 등)는 MCP `initialize` 응답의 `instructions` 및 도구 `description`·`structuredContent`를 에이전트 컨텍스트로 전달한다.
- 사용자가 intent 생성을 선택하면 채팅 세션에서 `/z-intent-create`를 실행해 `<INT-ID>`를 확보한 뒤 에이전트가 `mark_changes_applied`를 호출한다.

### 리스크 및 완화
- **리스크 1 (LLM 지시 준수 편차)**: `instructions`만으로는 일부 클라이언트가 누락할 수 있음 → 완화: 서버 `instructions` + `list_pending_changes` `description` + 구조화 응답 `workflowHint` 3중 신호로 전달.
- **리스크 2 (경로/symlink 보안)**: 악의적 또는 비정상 `workspaceRoot`/`projectRoot` 입력 → 완화: `isSafeAbsoluteRoot` + `realpath` 경계 검사 + `stat.isFile()` + fail-safe catch로 예외·탈출 차단.
- **리스크 3 (기존 소비자 호환성)**: `McpListPendingResultSchema` 확장 시 비-zLoom 응답 깨짐 우려 → 완화: `workflowHint`를 `.optional()`로 정의하고 미감지/0건 시 키를 아예 생략.

### 11범주 인계 대조표 (`intent.md` ↔ `spec.md` ↔ `plan.md`)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (대화 요청) | §1, §4 | §2 | 통과 |
| ② 문제·영향 | `## 문제` | §1, §2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4 (FR-1~FR-6), §8 (AC-1~AC-7) | §3, §4 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` 11건 | §3 (`경로:라인` ±0행 대조표) | §2 (Step 1~5 대상 경로) | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`D-06③`, 의존 방향, `AGENTS.md` §4.2) | §5 (NFR-1, NFR-5), §7 | §2 (Step 1 선갱신), §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01`~`- D-04` | §2, §4, §9 | §1, §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 (Out-of-scope, 전제) | §1, §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01`~`- D-04` 폐기 대안, `skipReason: "intent:INT-YYYYMMDD-HHMMSS"` | §4, §6, §7 | §2, §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (`CSSPicker` pnpm, NodeNext, `erasableSyntaxOnly`·`verbatimModuleSyntax`, 테스트 명령) | §5 (NFR-5), §8 (AC-1~AC-7) | §2, §4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문` (`- 없음`), `## 제약` | §9 (가정·리스크), §10 (`- 없음`) | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1, §4, §6, §9 (모의 독해) | §2 (Step 1 선갱신 포함), §3, §6 | 통과 |

### 인계 충실성 검증 (3종)
- **재실존(±0행)**: 통과 — `packages/mcp-server/src/{index.ts:9-19,server.ts:34-41,tools.ts:19-28,tools.ts:44-186,pending-view.ts:11-33,daemon-client.ts:321-355}`, `packages/shared/src/schemas/{mcp.ts:16-54,mcp.ts:119-130,verification.ts:16-30}`, `packages/daemon/src/isolation/workspace-isolation-filter.ts:23-34`, `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md §6.5` 전량 ±0행 실존 확인.
- **원문 보존**: 통과 — `INT-20261231-155156`, `D-06③`, `skipReason: "intent:INT-YYYYMMDD-HHMMSS"`, `@modelcontextprotocol/sdk` `^1.32.2`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `NodeNext`, 검증 명령(`pnpm --filter @csspicker/mcp-server test`, `pnpm --filter @csspicker/shared test`, `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`) 원문 보존 확인.
- **모의 독해**: 통과 — 새 세션 에이전트가 `spec.md`·`plan.md`만으로 계약 선갱신→스키마→감지기→MCP 서버/도구 연계→전체 검증까지 추가 질의 없이 즉시 실행 가능.

## 10. 미해결 질문 (Open questions)
- 없음
