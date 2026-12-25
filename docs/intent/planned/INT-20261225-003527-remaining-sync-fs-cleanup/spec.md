# Spec: 동기 FS 잔여 호출 정리와 허용 목록 축소
- Intent: [INT-20261225-003527](intent.md) | Status: planned | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:27+09:00

## 1. 개요
- **목적**: `packages/daemon`의 요청 처리 경로에 남아 있는 동기 프로세스 호출(`file-permissions.ts`의 `execFileSync('icacls')`)을 비동기(`execFile`)로 전환하고, `scripts/verify-invariants.mjs`의 `SYNC_FS_ALLOWLIST` 6파일 중 불필요·전환 용이 항목을 축소하며 남은 항목의 허용 사유를 실제 코드와 일치시킨다. 아울러 `packages/mcp-server/src/runtime-discovery.ts`의 `readFileSync`를 비동기로 전환하고 `packages/mcp-server/src`를 정적 가드 스캔 대상에 편입한다.
- **배경(원 요구 · 출처)**: `[P2] 동기 FS 잔여 부채 해소(daemon SYNC_FS_ALLOWLIST 6파일 축소 및 mcp-server runtime-discovery.ts readFileSync 비동기 전환) — scripts/verify-invariants.mjs, packages/daemon, mcp-server (2026-12-24 종합 진단)` (출처: `IDEA-20261224-114801`). 선행 작업 `INT-20261208-235226`(`docs/intent/done/INT-20261208-235226-daemon-request-sync-fs-remaining-async/intent.md` `## 배경 · 결정 · 참조`의 범위 밖·전제)과 `INT-20261209-152129`(`docs/intent/done/INT-20261209-152129-runtime-file-persist-async/intent.md` `## 범위 (Scope)`)에서 범위 밖으로 남긴 잔여 6건과 `runtime-discovery.ts`를 정리한다.
- **핵심 결정(D-01)**: 요청 경로에서 실제로 호출되는 `packages/daemon/src/file-permissions.ts`를 최우선 비동기 전환 대상으로 삼고, 부팅·CLI 전용 항목은 전환 비용과 코드 근거를 기준으로 유지/제거를 확정한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
1. **데몬 ACL 비동기 전환 (`file-permissions.ts` 및 호출처)**:
   - `packages/daemon/src/file-permissions.ts`의 `execFileSync` → 비동기 `execFile` 전환(`applyOwnerOnlyAcl`, `applyOwnerOnlyDirAcl`을 `Promise<AclResult>` 반환으로 변경).
   - 호출처 비동기 정합화: `packages/daemon/src/runtime-file.ts:56`, `packages/daemon/src/server.ts:260,:267,:491`, `packages/daemon/src/runner/agent-config-store.ts:56,:82`, `packages/daemon/src/style-preview/llm-config-store.ts:76,:107` 및 관련 단위 테스트.
2. **데몬 CLI 동기 FS 정리 (`pair-cli.ts`)**:
   - 이미 `async` 함수인 `packages/daemon/src/pair-cli.ts:20-98` (`runPairCli`) 내부 `:41`의 `fs.readFileSync(tokenPath, 'utf8')`를 `await fs.readFile(tokenPath, 'utf8')`로 전환.
3. **MCP 서버 `runtime-discovery.ts` 비동기 전환**:
   - `packages/mcp-server/src/runtime-discovery.ts`의 `readFileSync` 제거, `node:fs/promises` `readFile` 적용, `RuntimeDiscoveryDeps.readFile`·`readPairingToken`·`loadRuntime` 비동기 전환.
   - 호출처 `packages/mcp-server/src/daemon-client.ts:125-131,:176,:199` 및 테스트(`runtime-discovery.test.ts`, `daemon-client.test.ts`, `server.test.ts`) 갱신.
4. **정적 가드(`scripts/verify-invariants.mjs`) 축소·확장 및 테스트 갱신**:
   - `SYNC_FS_SCAN_DIRS`에 `'packages/mcp-server/src'` 추가 및 양 패키지 `/src/testing/` 테스트 헬퍼 제외 처리.
   - `SYNC_FS_ALLOWLIST` 재정비: daemon 6개 → 4개 축소(`file-permissions.ts`·`pair-cli.ts` 제거, 남은 4개 사유 현행화) + mcp-server 1개(`packages/mcp-server/src/server.ts`, 부팅 시 `package.json` 버전 1회 읽기) 명시 등록 → 총 5개.
   - `scripts/verify-invariants.test.mjs`의 allowlist 검증(`:41-58`) 갱신 및 제거·신규 스캔 대상 양성/음성 케이스 추가.

### Out-of-scope
- **daemon 부팅·어댑터 잔여 4파일의 전면 비동기화**: 6파일 모두를 제거하는 것이 목표가 아니다. 아래 4파일은 부팅 1회 실행 또는 공용 어댑터 역할이므로 본 작업에서는 비동기화하지 않고 허용 사유만 실제 코드와 일치시킨다:
  - `packages/daemon/src/fs-deps.ts` (공용 어댑터, 비테스트 호출처가 부팅/CLI 3곳뿐)
  - `packages/daemon/src/token.ts` (`readPairingToken` 부팅 전용 읽기; 쓰기 `:47`은 이미 async)
  - `packages/daemon/src/server.ts` (`readDaemonVersion` 부팅 시 `package.json` 1회 읽기)
  - `packages/daemon/src/path/wsl-path-bridge.ts` (`detectRuntimeEnv` 부팅 시 `/proc/version` 1회 읽기)
- **`packages/mcp-server/src/server.ts:18` 비동기화**: 부팅 시 `package.json` 버전 1회 읽기(`readMcpServerVersion`)이므로 비동기 전환 대신 allowlist에 사유를 명시해 유지한다.
- **`SYNC_FS_RE`의 `child_process` `*Sync` 전역 탐지 확장**: `execFileSync` 전역 정적 가드 신설은 `wsl-path-bridge.ts` 등 비요청 경로 호출 검토가 별도 필요하므로 본 범위에서 제외한다.
- **Windows 실환경 `icacls` 지연 벤치마크 실측**: 지연 시간 실측은 미확인 전제로 남기며 기능·비동기 계약 검증에 집중한다.
- **`INT-20261225-003525` 작업 범위**: 동일 파일(`packages/mcp-server/src/runtime-discovery.ts`)을 건드리므로 본 intent와 병렬 실행하지 않고 순차 진행한다.

## 3. 영향 시스템 · 모듈 · 데이터
| 파일 경로 | 확인 라인 | 현재 상태 및 변경 요지 |
| :--- | :--- | :--- |
| `packages/daemon/src/file-permissions.ts` | `:1`, `:5-9`, `:22-24`, `:34-58`, `:64-65`, `:71-72` | `execFileSync('icacls')` 동기 호출 → `node:child_process` `execFile` 비동기 래핑, `ExecFileFn`·`applyOwnerOnlyAcl`·`applyOwnerOnlyDirAcl`을 `Promise` 반환으로 전환 |
| `packages/daemon/src/file-permissions.test.ts` | `:10-99` | `ExecFileFn` 모의 및 `applyOwnerOnlyAcl`/`applyOwnerOnlyDirAcl` 호출을 `async`/`await`로 갱신 |
| `packages/daemon/src/runtime-file.ts` | `:56` | `writePrivateFileAtomic` 내부 `applyOwnerOnlyAcl(tmp, aclDeps)` → `await applyOwnerOnlyAcl(tmp, aclDeps)` (요청 경로: `manual-bindings.ts:82` ← `routes/project-roots.ts:65,:92,:196`, `runner/agent-config-store.ts:76` ← `routes/agents.ts:61`) |
| `packages/daemon/src/server.ts` | `:3`, `:163-169`, `:186`, `:252`, `:260`, `:262`, `:267`, `:380`, `:481`, `:491` | `:260` `applyOwnerOnlyDirAcl`, `:267`·`:491` `applyOwnerOnlyAcl`에 `await` 적용; `:165` `readDaemonVersion`은 부팅 전용 유지 |
| `packages/daemon/src/runner/agent-config-store.ts` | `:53-65`, `:76`, `:82` | `restrictAcl?: (path: string) => Promise<void> \| void` 지원 및 `:56` `await applyOwnerOnlyAcl(path)`, `:82` `await restrictAcl(path)` 적용 |
| `packages/daemon/src/style-preview/llm-config-store.ts` | `:73-83`, `:101-108` | `restrictAcl?: (path: string) => Promise<void> \| void` 지원 및 `:76` `await applyOwnerOnlyAcl(path)`, `:107` `await restrictAcl(path)` 적용 |
| `packages/daemon/src/pair-cli.ts` | `:20-98`, `:41` | `runPairCli` 내부 `:41` `fs.readFileSync(tokenPath, 'utf8')` → `await fs.readFile(tokenPath, 'utf8')` 전환 |
| `packages/daemon/src/fs-deps.ts` | `:17-31`, `:60-72` | 코드 변경 없음(allowlist 유지, 사유 현행화 대상) |
| `packages/daemon/src/token.ts` | `:21`, `:24`, `:47` | 코드 변경 없음(부팅 전용 읽기 allowlist 유지, 사유 현행화 대상) |
| `packages/daemon/src/path/wsl-path-bridge.ts` | `:121`, `:133` | 코드 변경 없음(부팅 전용 `/proc/version` allowlist 유지, 사유 정교화) |
| `packages/mcp-server/src/runtime-discovery.ts` | `:1`, `:15-18`, `:37-40`, `:60-67`, `:73-114` | `readFileSync` 제거 → `node:fs/promises` `readFile`, `RuntimeDiscoveryDeps.readFile`·`readPairingToken`·`loadRuntime` 비동기 전환 |
| `packages/mcp-server/src/daemon-client.ts` | `:37`, `:73`, `:125-131`, `:170`, `:176`, `:199` | `load`를 `async`로 전환(`await loadRuntime(...)`), `send`(`:170`) 내부 `:176`, `:199`에서 `await load()` 호출 |
| `packages/mcp-server/src/server.ts` | `:1`, `:13-22` | 코드 변경 없음(`:18` `readMcpServerVersion` 부팅 1회 읽기 → allowlist 명시 등록) |
| `packages/mcp-server/src/testing/mcp-test-utils.ts` | `:1`, `:17-30` | 테스트 전용 동기 fs 헬퍼 — `verify-invariants.mjs`에서 `/src/testing/` 제외 대상으로 보호 |
| `packages/mcp-server/src/runtime-discovery.test.ts` | `:26`, `:39`, `:48`, `:54`, `:56`, `:66`, `:72`, `:76-80` | `loadRuntime` 7건 호출 및 `readFile` 대역을 `async`/`await`로 갱신 |
| `packages/mcp-server/src/daemon-client.test.ts` | `:275` | `discovery.readFile` 대역이 있다면 비동기 시그니처에 맞게 갱신 |
| `packages/mcp-server/src/server.test.ts` | `:28`, `:30` | `discovery` 대역이 있다면 비동기 시그니처에 맞게 갱신 |
| `scripts/verify-invariants.mjs` | `:46`, `:47`, `:48-49`, `:51-67`, `:167-180` | `SYNC_FS_SCAN_DIRS`에 `'packages/mcp-server/src'` 추가, `/src/testing/` 제외 일반화, `SYNC_FS_ALLOWLIST` 5건 재정비 |
| `scripts/verify-invariants.test.mjs` | `:41-58`, `:60-71` | allowlist 5건 검증 갱신 + `file-permissions.ts`·`pair-cli.ts`·`runtime-discovery.ts` 양성 차단 및 `mcp-server/src/testing/` 음성 케이스 추가 |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (데몬 ACL 비동기 전환)**: `packages/daemon/src/file-permissions.ts`는 `execFileSync`를 제거하고 `node:child_process`의 비동기 `execFile`을 사용해 `applyOwnerOnlyAcl`과 `applyOwnerOnlyDirAcl`을 `Promise<AclResult>` 반환 함수로 제공한다. `shell: false`, 인자 배열 전달, 비-`win32` no-op, 실패 시 throw 없는 `{ ok: false, command }` 반환 계약은 그대로 유지한다.
- **FR-2 (데몬 ACL 호출처 비동기 정합화)**: `runtime-file.ts:56`, `server.ts:260,:267,:491`, `runner/agent-config-store.ts:56,:82`, `style-preview/llm-config-store.ts:76,:107`은 비동기 ACL 함수를 `await`하여 호출하고, `agent-config-store.ts`와 `llm-config-store.ts`의 `restrictAcl` 옵션은 `Promise<void> | void`를 허용하고 `await`로 완료를 보장한다.
- **FR-3 (데몬 CLI `pair-cli.ts` 비동기 읽기 전환)**: `packages/daemon/src/pair-cli.ts:41`은 `fs.readFileSync(tokenPath, 'utf8')` 대신 `await fs.readFile(tokenPath, 'utf8')`을 사용해 `pair-cli.ts` 내 동기 fs 호출을 0건으로 만든다.
- **FR-4 (MCP 서버 `runtime-discovery.ts` 비동기 전환)**: `packages/mcp-server/src/runtime-discovery.ts`는 `node:fs` `readFileSync`를 제거하고 `node:fs/promises` `readFile`을 사용한다. `RuntimeDiscoveryDeps.readFile`은 `(path: string) => Promise<string>`, `loadRuntime`은 `Promise<RuntimeLoadResult>`를 반환하도록 전환하며, `daemon-client.ts:125-131,:176,:199`는 `await loadRuntime(...)` / `await load()`로 호출한다.
- **FR-5 (정적 가드 스캔 확장 및 allowlist 축소·현행화)**: `scripts/verify-invariants.mjs`는 `SYNC_FS_SCAN_DIRS`를 `['packages/daemon/src', 'packages/mcp-server/src']`로 확장하고, 양 패키지의 `/src/testing/` 테스트 헬퍼를 제외하며, `SYNC_FS_ALLOWLIST`를 아래 5건(실제 코드와 일치하는 사유 포함)으로 재정비한다:
  1. `packages/daemon/src/fs-deps.ts` — 공용 fs 어댑터(부팅·CLI·테스트용 동기 11종 래퍼 및 비동기 계약 제공)
  2. `packages/daemon/src/token.ts` — 부팅 전용 영속 토큰 읽기(`readPairingToken`: `existsSync`/`readFileSync`, 쓰기는 비동기)
  3. `packages/daemon/src/server.ts` — 데몬 부팅 시 `package.json` 버전 1회 읽기(`readDaemonVersion`)
  4. `packages/daemon/src/path/wsl-path-bridge.ts` — WSL 런타임 환경 감지 초기화(`/proc/version` 1회 읽기)
  5. `packages/mcp-server/src/server.ts` — MCP 서버 부팅 시 `package.json` 버전 1회 읽기(`readMcpServerVersion`)
- **FR-6 (정적 가드 및 패키지 단위 테스트 갱신)**: `scripts/verify-invariants.test.mjs`, `packages/daemon` 테스트, `packages/mcp-server` 테스트를 변경된 비동기 시그니처와 5건 allowlist 계약에 맞춰 갱신한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (보안 및 파일 권한 불변 계약 — AGENTS.md §4-6)**:
  - `~/.csspicker/runtime.json`과 `pairing-token`의 권한 `0600` 및 Windows 소유자 전용 ACL 보장을 유지한다.
  - 페어링 토큰 원문은 오류 메시지·로그·stdout·`icacls` 인자에 절대 노출하지 않는다.
  - `icacls` 실행은 셸 보간 없이 인자 배열 + `shell: false`를 유지한다.
- **NFR-2 (이벤트 루프 비차단)**: 데몬 HTTP 요청 처리 경로(`PUT /project-roots`, `DELETE /project-roots`, `PUT /agents` 등) 및 MCP 도구 요청 처리 경로(`daemon-client.ts` `send`)에서 동기 파일 I/O 및 동기 자식 프로세스 호출을 0건으로 유지한다.
- **NFR-3 (TS/모노레포 컨벤션 준수 — AGENTS.md §4)**:
  - `packages/shared` ← `daemon`·`mcp-server` 단방향 의존 유지, 신규 외부 패키지 추가 없음(Node 내장 모듈만 사용).
  - `erasableSyntaxOnly`·`verbatimModuleSyntax`(`import type`)·`NodeNext`(상대 경로 `.js` 확장자)·named export·UTF-8 No BOM·순수 LF 준수.
- **NFR-4 (검증 환경·재현)**:
  - 기준 환경: HEAD `06d96d3`, pnpm 모노레포(Node `>=22.12`).
  - 검증 명령: `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/mcp-server test`, `node --test scripts/verify-invariants.test.mjs`, `node scripts/verify-invariants.mjs`(`pnpm lint:invariants`), `pnpm typecheck`.

## 6. 인터페이스 · 데이터 스키마
### 확정 (변경 대상 내부 인터페이스)
1. **`packages/daemon/src/file-permissions.ts`**
   ```ts
   export type ExecFileFn = (
     file: string,
     args: readonly string[],
     options: { readonly shell: false },
   ) => Promise<void>;

   export const applyOwnerOnlyAcl: (
     filePath: string,
     deps?: AclDeps,
   ) => Promise<AclResult>;

   export const applyOwnerOnlyDirAcl: (
     dirPath: string,
     deps?: AclDeps,
   ) => Promise<AclResult>;
   ```
   - `defaultExecFile`은 `node:child_process`의 `execFile(file, [...args], { shell: options.shell, windowsHide: true }, callback)`을 `Promise<void>`로 래핑한다(stdout/stderr 미수집 또는 무시, 에러 시 reject).
2. **`packages/daemon/src/runner/agent-config-store.ts` & `packages/daemon/src/style-preview/llm-config-store.ts`**
   ```ts
   readonly restrictAcl?: (path: string) => Promise<void> | void;
   ```
   - 기본 구현은 `async (path: string): Promise<void> => { const acl = await applyOwnerOnlyAcl(path); ... }`이며, 기존 동기 테스트 대역도 `Promise<void> | void`로 호환된다.
3. **`packages/mcp-server/src/runtime-discovery.ts`**
   ```ts
   export type RuntimeDiscoveryDeps = {
     readonly readFile: (path: string) => Promise<string>;
     readonly isPidAlive: (pid: number) => boolean;
   };

   export const loadRuntime: (
     homeDir: string,
     deps?: Partial<RuntimeDiscoveryDeps>,
   ) => Promise<RuntimeLoadResult>;
   ```
4. **`scripts/verify-invariants.mjs`**
   - `SYNC_FS_SCAN_DIRS = ['packages/daemon/src', 'packages/mcp-server/src']`
   - 제외 세그먼트: `rel.includes('/src/testing/')` (기존 `TOKEN_TESTING_SEGMENT` 패턴과 통일)
   - `SYNC_FS_ALLOWLIST`: 5개 항목(`Map<string, string>`, FR-5 참조)

### 초안 / 변경 없음
- `@csspicker/shared`의 HTTP/WS/MCP 스키마 및 `RuntimeFileSchema`는 변경하지 않는다.

## 7. 예외 · 엣지 케이스
- **E-1 (Windows `icacls` 비동기 실행 실패)**: `execFile` 콜백이 오류를 반환하거나 `user`가 비어 있을 때 `applyOwnerOnlyAcl`/`applyOwnerOnlyDirAcl`은 reject하지 않고 `{ ok: false, command }`를 resolve한다(기존 동기 `try/catch` 계약과 동일).
- **E-2 (`writePrivateFileAtomic` 중 `rename` 전 순서 보장)**: `runtime-file.ts:56`에서 `await applyOwnerOnlyAcl(tmp, aclDeps)` 완료 후 `await fs.rename(tmp, target)`가 실행되어야 하므로 `await` 누락으로 인한 fire-and-forget 레이스를 금지한다.
- **E-3 (`agent-config-store` / `llm-config-store` 직렬화 큐 순서)**: `write` 내부에서 `await restrictAcl(path)`가 완료된 뒤에 다음 큐 항목 및 `preference = next` 갱신이 진행되어야 한다.
- **E-4 (`runtime-discovery.ts` 파일 미존재·권한 거부·손상 JSON)**: `await readFile(path)`가 `ENOENT`·`EACCES` 등으로 reject될 때 기존과 동일하게 `daemon-not-running` `RuntimeLoadResult`로 변환하며 토큰 원문을 오류 메시지에 포함하지 않는다.
- **E-5 (`daemon-client.ts` 동시 재로드 / 401 재시도)**: `load()`가 `async`로 바뀐 뒤 `send`의 초기 로드(`:176`)와 401/네트워크 재시도 재로드(`:199`) 모두 `await load()`로 결과를 받아 기존 `if (!result.ok)` 분기를 그대로 유지한다.
- **E-6 (`packages/mcp-server/src/testing/` 오탐 방지)**: `mcp-test-utils.ts`는 테스트 헬퍼로서 `mkdirSync`/`mkdtempSync`/`rmSync`/`writeFileSync`를 사용하므로 `findSyncFsViolations`에서 `/src/testing/` 제외가 누락되면 `pnpm lint:invariants`가 실패한다.
- **E-7 (`pair-cli.ts` 토큰 파일 읽기 실패·빈 파일)**: `await fs.readFile(tokenPath, 'utf8')`가 실패하거나 trim 결과가 빈 문자열이면 기존과 동일하게 stderr 안내 후 종료 코드 `1`을 반환한다.

## 8. 수용 기준 (AC-n)
- **AC-1**: `packages/daemon/src/file-permissions.ts`에 `execFileSync`가 0건이며, `applyOwnerOnlyAcl`·`applyOwnerOnlyDirAcl` 및 모든 호출처(`runtime-file.ts`, `server.ts`, `agent-config-store.ts`, `llm-config-store.ts`)가 비동기 `await`로 동작하고 `pnpm --filter @csspicker/daemon test`가 통과한다.
- **AC-2**: `packages/daemon/src/pair-cli.ts`에 `readFileSync` 등 동기 fs 호출이 0건이며 관련 CLI 테스트가 통과한다.
- **AC-3**: `packages/mcp-server/src/runtime-discovery.ts`에 `readFileSync`가 0건이고 `loadRuntime`이 `Promise<RuntimeLoadResult>`를 반환하며, `pnpm --filter @csspicker/mcp-server test`가 통과한다.
- **AC-4**: `scripts/verify-invariants.mjs`의 `SYNC_FS_SCAN_DIRS`에 `packages/daemon/src`와 `packages/mcp-server/src`가 모두 포함되고, `SYNC_FS_ALLOWLIST`는 FR-5의 5건(실제 코드와 일치하는 사유)만 남는다.
- **AC-5**: `scripts/verify-invariants.test.mjs`가 allowlist 5건 음성 통과, `file-permissions.ts`·`pair-cli.ts`·`runtime-discovery.ts` 양성 차단, `packages/mcp-server/src/testing/` 음성 제외를 검증하며 `node --test scripts/verify-invariants.test.mjs`와 `node scripts/verify-invariants.mjs`(`pnpm lint:invariants`)가 모두 종료 코드 0으로 통과한다.
- **AC-6**: `pnpm typecheck`가 전체 워크스페이스에서 오류 0건으로 통과하고, `~/.csspicker/runtime.json` 0600·소유자 전용 ACL·토큰 비노출 불변 계약이 유지된다.

## 9. 가정과 리스크
- **가정**:
  - Windows 환경에서 `icacls`의 실제 지연 시간은 미실측이나, 요청 경로에서 동기 프로세스 실행을 제거하면 이벤트 루프 차단 위험이 구조적으로 해소된다.
  - `packages/daemon/src/server.ts`, `token.ts`, `fs-deps.ts`, `wsl-path-bridge.ts` 및 `packages/mcp-server/src/server.ts`의 잔여 동기 fs 호출은 부팅/어댑터 경로에 한정되어 요청 처리 중 호출되지 않는다.
- **리스크 및 대응**:
  - **R-1 (`INT-20261225-003525` 파일 경합)**: `packages/mcp-server/src/runtime-discovery.ts`를 `INT-20261225-003525`도 수정하므로 동시 작업 시 병합 충돌 위험이 있다 → 두 intent는 반드시 순차 진행한다.
  - **R-2 (`await` 누락으로 인한 ACL 미적용 레이스)**: `applyOwnerOnlyAcl`이 `Promise`를 반환하도록 바뀌면 `await`를 빠뜨린 호출처에서 타입 에러 없이(또는 반환값 미사용 시) 레이스가 생길 수 있다 → `server.ts`의 `warnIfAclFailed(logger, await ...)` 타입 체크와 전 호출처 grep + 단위 테스트로 누락 0건을 검증한다.
  - **R-3 (`restrictAcl` 옵션 테스트 대역 호환)**: `agent-config-store.ts`·`llm-config-store.ts`의 `restrictAcl` 옵션을 `Promise<void> | void`로 허용해 기존 테스트 대역 파손을 최소화한다.
  - **R-4 (가드 규칙 변경 하드 게이트)**: `scripts/verify-invariants.mjs` 수정은 `INT-20261208-235226` 전례와 동일하게 정합성 필수(하드) 2-pass 리뷰 대상이다.

### 인계 충실성 대조표 (11범주)
| 범주 | intent.md 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (`IDEA-20261224-114801`) | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제` (`SYNC_FS_ALLOWLIST` 6파일, `execFileSync` `PUT /project-roots`, `runtime-discovery.ts` 미검사) | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` (요청 경로 0건, allowlist 축소·사유 일치, mcp-server 비동기) | §4·§8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` 8건(`fs-deps.ts:60-72`, `token.ts:21,:24`, `pair-cli.ts:41`, `server.ts:165`, `file-permissions.ts:23`, `runtime-file.ts:56`, `wsl-path-bridge.ts:133`, `runtime-discovery.ts:1,:38,:73`, `daemon-client.ts:125-126`, `mcp-server/src/server.ts:18`) | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`verify-invariants.test.mjs:42-51`, `INT-20261208-235226` 하드 게이트, `RuntimeDiscoveryDeps.readFile`, `runtime.json` `0600`·ACL, `AGENTS.md §4-6`) | §5·§7 | §4·§5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (`file-permissions.ts` 우선 대상, 부팅·CLI 경로 근거) | §1·§2·§9 | §1·§5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (6파일 전부 제거 목표 아님, 유지 항목은 spec에서 근거 확정) | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:` 및 `- 참조:` (전면 비동기화 기각, 부팅 4+1건 사유 현행화 유지) | §2·§6·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (HEAD `06d96d3`, pnpm 모노레포, Windows `icacls` 지연 미확인, 검증 명령 3종) | §5·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문` (`- 없음`) · `## 제약` | §9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (호출 경로 확정, `INT-20261225-003525` 순차 진행, Spec/Plan Gate 선행) | §1·§2·§9 | §3·§5·§6 | 통과 |

- **모의 독해 판정**: 통과 — 새 세션이 `intent.md` 없이 `spec.md`와 `plan.md`만으로 대상 파일·정확한 시그니처·allowlist 5건 사유·검증 명령·`INT-20261225-003525` 순차 제약을 누락 없이 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
