# Plan: 동기 FS 잔여 호출 정리와 허용 목록 축소
- Intent: [INT-20261225-003527](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:27+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — `packages/daemon`, `packages/mcp-server`, `scripts/verify-invariants.mjs` 3개 영역에 걸친 내부 함수 시그니처 비동기화 및 정적 가드 규칙 변경이다. 공유 스키마(`@csspicker/shared`)나 외부 HTTP/MCP 계약 변경은 없으며 UI/브라우저 변경도 없으므로 Tier 3가 아닌 Tier 2로 산정한다.
- 단, 정적 가드(`scripts/verify-invariants.mjs`) 규칙 변경이 포함되므로 정합성 리뷰는 §4에 명시한 대로 **필수(하드) 2-pass**로 승격 적용한다(`INT-20261208-235226` 전례 동일).

## 2. 실행 순서 (Steps)
1. **Step 1 — 데몬 `file-permissions.ts` 비동기 전환 및 단위 테스트 갱신 (FR-1)**
   - 대상: `packages/daemon/src/file-permissions.ts`, `packages/daemon/src/file-permissions.test.ts`
   - 내용: `execFileSync`를 `node:child_process` `execFile` 기반 `Promise<void>` 래퍼로 교체하고 `ExecFileFn`, `applyOwnerOnlyAcl`, `applyOwnerOnlyDirAcl`을 비동기(`Promise<AclResult>`)로 전환한다(`shell: false`, 인자 배열, 실패 시 `{ ok: false, command }` 유지). `file-permissions.test.ts`를 `async`/`await`로 갱신한다.
   - 검증: `pnpm --filter @csspicker/daemon test -- file-permissions`
   - 롤백: `git checkout -- packages/daemon/src/file-permissions.ts packages/daemon/src/file-permissions.test.ts`
2. **Step 2 — 데몬 ACL 호출처 비동기 정합화 (FR-2)**
   - 대상: `packages/daemon/src/runtime-file.ts` (`:56`), `packages/daemon/src/server.ts` (`:260,:267,:491`), `packages/daemon/src/runner/agent-config-store.ts` (`:56,:82`), `packages/daemon/src/style-preview/llm-config-store.ts` (`:76,:107`) 및 관련 테스트
   - 내용: `applyOwnerOnlyAcl`·`applyOwnerOnlyDirAcl` 호출에 `await`를 적용하고, `agent-config-store.ts`·`llm-config-store.ts`의 `restrictAcl` 타입을 `(path: string) => Promise<void> | void`로 확장해 `await restrictAcl(path)`로 직렬화 큐 순서를 보장한다.
   - 검증: `pnpm --filter @csspicker/daemon test`
   - 롤백: `git checkout -- packages/daemon/src/runtime-file.ts packages/daemon/src/server.ts packages/daemon/src/runner/agent-config-store.ts packages/daemon/src/style-preview/llm-config-store.ts`
3. **Step 3 — 데몬 `pair-cli.ts` 비동기 읽기 전환 (FR-3)**
   - 대상: `packages/daemon/src/pair-cli.ts` (`:41`) 및 관련 테스트(필요 시)
   - 내용: `runPairCli`(`:20-98`) 내부 `:41`의 `fs.readFileSync(tokenPath, 'utf8')`를 `await fs.readFile(tokenPath, 'utf8')`로 교체한다.
   - 검증: `pnpm --filter @csspicker/daemon test`
   - 롤백: `git checkout -- packages/daemon/src/pair-cli.ts`
4. **Step 4 — MCP 서버 `runtime-discovery.ts` 및 `daemon-client.ts` 비동기 전환 (FR-4)**
   - 사전 확인: `INT-20261225-003525`와 동시 진행 중이 아님을 확인한다(동일 파일 경합 방지).
   - 대상: `packages/mcp-server/src/runtime-discovery.ts` (`:1,:15-18,:38,:60-67,:73-114`), `packages/mcp-server/src/daemon-client.ts` (`:125-131,:176,:199`), `packages/mcp-server/src/runtime-discovery.test.ts` (`:26,:39,:48,:54,:56,:66,:72,:76-80`), `packages/mcp-server/src/daemon-client.test.ts` (`:275`), `packages/mcp-server/src/server.test.ts` (`:28,:30`)
   - 내용: `readFileSync` 제거 후 `node:fs/promises` `readFile` 적용, `RuntimeDiscoveryDeps.readFile`·`readPairingToken`·`loadRuntime`·`daemon-client.ts` `load`를 `async`로 전환하고 호출처와 테스트 대역을 `await`/비동기 시그니처로 갱신한다.
   - 검증: `pnpm --filter @csspicker/mcp-server test`
   - 롤백: `git checkout -- packages/mcp-server/src/`
5. **Step 5 — 정적 가드(`verify-invariants.mjs`) 스캔 확장·allowlist 축소 및 테스트 갱신 (FR-5, FR-6)**
   - 대상: `scripts/verify-invariants.mjs` (`:46-67,:167-180`), `scripts/verify-invariants.test.mjs` (`:41-71`)
   - 내용: `SYNC_FS_SCAN_DIRS`에 `'packages/mcp-server/src'` 추가, `/src/testing/` 제외 일반화, `SYNC_FS_ALLOWLIST`를 5건(daemon 4건 + `packages/mcp-server/src/server.ts` 1건, 실제 코드와 일치하는 사유)으로 갱신하고, `verify-invariants.test.mjs`에 allowlist 5건 음성·제거/신규 대상 양성·`mcp-server/src/testing/` 음성 테스트를 반영한다.
   - 검증: `node --test scripts/verify-invariants.test.mjs && node scripts/verify-invariants.mjs` (`pnpm lint:invariants`)
   - 롤백: `git checkout -- scripts/verify-invariants.mjs scripts/verify-invariants.test.mjs`
6. **Step 6 — 전체 타입체크·린트·패키지 테스트 최종 검증**
   - 내용: 변경 패키지 테스트, 정적 가드, 전체 타입체크 실행 및 `execFileSync`/`readFileSync` 잔여 호출 교차 확인.
   - 검증: `pnpm --filter @csspicker/daemon test && pnpm --filter @csspicker/mcp-server test && pnpm lint:invariants && pnpm typecheck`

## 3. Intent 태스크 매핑
- 현재 `intent.md`에는 `- [ ] T-01 [P2] (착수 시 분해 예정)` 1건만 존재한다(`active` 전이 시 아래 Step 매핑 기준으로 분해 권장):
  - `T-01` → Step 1~2 (`file-permissions.ts` 및 데몬 ACL 호출처 비동기 전환)
  - `T-02` → Step 3 (`pair-cli.ts` 비동기 읽기 전환)
  - `T-03` → Step 4 (`packages/mcp-server` `runtime-discovery.ts`·`daemon-client.ts` 비동기 전환)
  - `T-04` → Step 5~6 (`scripts/verify-invariants.mjs` 규칙·allowlist 갱신, 테스트 및 최종 검증)

## 4. 검증 계획 (DoD)
- **단위 테스트**:
  - `pnpm --filter @csspicker/daemon test` (Exit 0)
  - `pnpm --filter @csspicker/mcp-server test` (Exit 0)
- **정적 가드 및 린트**:
  - `node --test scripts/verify-invariants.test.mjs` (Exit 0)
  - `node scripts/verify-invariants.mjs` (`pnpm lint:invariants`, 위반 0건 Exit 0)
- **타입체크**:
  - `pnpm typecheck` (Exit 0)
- **정합성 게이트**:
  - 게이트: 필수(하드) / 근거: ② 정적 가드 스크립트(verify-invariants.mjs) 규칙 변경 및 데몬 ACL·mcp-server 비동기 전환 / 방식: 2-pass

## 5. 리스크 · 파급
| 리스크 | 영향 | 완화 방안 |
| :--- | :--- | :--- |
| `INT-20261225-003525`와 `runtime-discovery.ts` 동시 수정 충돌 | 병합 충돌 및 테스트 시그니처 드리프트 | 착수 전 `INT-20261225-003525` 상태 확인 후 순차 진행 |
| `applyOwnerOnlyAcl` `await` 누락 | Windows에서 rename 전 ACL 미적용 레이스 또는 경고 미출력 | 모든 호출처(`runtime-file.ts`, `server.ts`, `agent-config-store.ts`, `llm-config-store.ts`) 전수 grep + 반환값 타입 검증 |
| `packages/mcp-server/src/testing/mcp-test-utils.ts` 오탐 | `pnpm lint:invariants` 실패 | `findSyncFsViolations`에서 `/src/testing/` 세그먼트 제외 처리 및 음성 단위 테스트 추가 |
| `restrictAcl` 테스트 대역 파손 | 기존 store 테스트 컴파일 오류 | `restrictAcl?: (path: string) => Promise<void> \| void`로 동기/비동기 대역 모두 수용 |
| Windows `icacls` 실측 지연 미확인 | 정량 지연 개선치 미보고 | 비동기 전환으로 이벤트 루프 비차단 구조 보장, 실측은 범위 밖 명시 |

## 6. 실행 흐름
```mermaid
flowchart LR
  S1["Step 1: file-permissions.ts async"] --> S2["Step 2: daemon ACL 호출처 await"]
  S2 --> S3["Step 3: pair-cli.ts async readFile"]
  S3 --> S4["Step 4: mcp-server runtime-discovery async"]
  S4 --> S5["Step 5: verify-invariants.mjs 규칙·allowlist 갱신"]
  S5 --> S6["Step 6: daemon·mcp-server·invariants·typecheck 검증"]
  S6 --> R["정합성 리뷰 2-pass (필수 하드)"]
```
