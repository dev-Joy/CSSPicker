# Plan: 요청 경로 동기 쓰기 잔존 — runtime-file.ts 영속 쓰기 비동기화

- Intent: [INT-20261209-152129](intent.md) | Tier: 3 | 작성일: 2026-12-10
- Intent updated_at: 2026-12-10T19:21:00+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

- **Tier 3 (Strict)**: 오케스트레이터의 사전 등급은 Tier 2(daemon 단일 패키지 다중 파일, 공개 export 무변경)였으나 교차 검증 결과 상향한다. 상향 근거는 다음과 같다.
  - 데몬 부팅·종료 경로(`server.ts:168`·`:176-179`·`:300`·`:331`)를 바꾼다. 이 경로는 mcp-server 테스트 4개(`vertical-slice.test.ts:21`, `daemon-client.test.ts:7`, `tools.test.ts:17`, `index.test.ts:6`)가 `testing/daemon-harness`로 실행하므로 패키지 경계를 넘는 간접 파급이 있다.
  - 페어링 토큰 생성(`token.ts:35-49`)과 0600 비밀 파일 쓰기 경로(`writePrivateFileAtomic`)를 변경하는 보안 경로 작업이다.
  - `ManualBindingStore.delete`의 계약(`boolean` → `Promise<boolean>`)과 `FsDeps`(daemon 내부 공용 주입 인터페이스)를 바꾸고, 동시성 계약(직렬화 큐)을 새로 만든다.
  - `[배포·계약 자산 경로]` `scripts/verify-invariants.mjs`의 실질 규칙 변경(allowlist 7→6)이 포함된다.
  - 같은 유형의 선행 `INT-20261208-235226`도 Tier 3으로 판정되었다.
- 하향 여지: 없음. 구현 중 `packages/shared` 계약 변경이나 `RuntimeFileSchema` 변경이 필요해지면 범위 초과이므로 `zAgent-code-planner`로 회귀한다.

## 2. 실행 순서 (Steps)

1. **FsDeps 비동기 쓰기 표면 추가**: `packages/daemon/src/fs-deps.ts`의 `FsDeps`(`:16-39`)에 `writeFile`·`rename`·`chmod`·`mkdir`·`unlink`(비동기)를 추가하고, `nodeFsDeps`(`:47-74`)에서 `fsp`로 위임한다. 동기 멤버와 `AsyncFsDeps`(`:42-45`)는 유지한다.
   - 검증: `pnpm --filter @csspicker/daemon typecheck`(`tsc --noEmit`) Exit 0. 부분 대역(`Pick`/스프레드)이 깨지는 지점이 있으면 목록을 기록한다.
   - 롤백: `fs-deps.ts`를 원복한다(추가만 했으므로 소비처 영향 0).
2. **runtime-file.ts 전체 async 전환**: `ensureRuntimeDir`(`:30-35`)·`writePrivateFileAtomic`(`:38-60`)·`writeRuntimeFile`(`:62-73`)·`readRuntimeFile`(`:76-87`)·`removeRuntimeFile`(`:90-105`)를 async로 바꾼다.
   - `mkdir`+`chmod 0700` → tmp `${fileName}.${process.pid}.tmp`에 `writeFile(mode 0600)` → `chmod 0600` → `rename` 순서를 유지한다.
   - 실패하면 `unlink`로 tmp를 정리하고(정리 실패는 무시) 원래 오류를 rethrow한다.
   - issues 숨김(`:67-71`)은 유지하고, `:95`의 `readRuntimeFile`에는 await를 붙인다.
   - 검증: `rg -n 'Sync\(' packages/daemon/src/runtime-file.ts` 0건. 이 시점의 typecheck 실패는 Step 3~5 소비처에서 나는 것이 정상이다.
   - 롤백: `runtime-file.ts`를 원복한다.
3. **token.ts `loadOrCreatePairingToken` async**: `:35-49`를 async로 바꾸고 `:47`에 `await writePrivateFileAtomic`를 붙인다. `readPairingToken`(`:18-29`)은 동기로 유지한다(`:41` 호출도 동기 그대로).
   - 검증: `token.ts`에서 토큰 값이 로그나 stdout에 출력되지 않는지 diff로 확인한다.
   - 롤백: `token.ts`를 원복한다.
4. **server.ts·pair-cli.ts await**: `server.ts`의 `:168` `await readRuntimeFile`, `:176-179` `await loadOrCreatePairingToken`, `:300` `await writeRuntimeFile`(기존 try/catch `:299-305` close+rethrow 유지), `:331` `await removeRuntimeFile`(async IIFE `:327-334` 내부)에 await를 붙인다. `pair-cli.ts:24`에는 `await readRuntimeFile`를 붙인다. `:170` `readPairingToken`과 `:308` `runtimeFilePath`는 변경하지 않는다.
   - 검증: `pnpm --filter @csspicker/daemon typecheck`의 오류가 manual-bindings/라우트/테스트 쪽만 남아야 한다.
   - 롤백: 두 파일을 원복한다.
5. **manual-bindings 직렬화 큐·set/delete async·DELETE 라우트 async**: `manual-bindings.ts`를 다음과 같이 바꾼다.
   - `persist`(`:78-90`)를 단일 Promise 체인 큐로 바꾼다. 실행 시점 스냅샷을 쓰고 `await writePrivateFileAtomic`을 호출하며, `.catch`에서 기존 `logger.warn`(`:88`)을 남기고 resolve로 복구한다.
   - `set`(`:109-125`)은 `:121` 메모리 반영 → `:123` notify 순서를 유지하면서 `await persist()`한다.
   - `delete`(`:126-134`)는 `Promise<boolean>`로 바꾸고 `await persist()` 후 반환한다. 인터페이스 `:21`도 갱신한다.

   이어서 `routes/project-roots.ts`의 DELETE 핸들러(`:63`)를 async로 바꾸고 `:74`에 `await deps.projectRoots.delete(originKey)`를 적용한다.
   - 검증: `pnpm --filter @csspicker/daemon typecheck`에서 테스트 파일 외 오류가 0건이어야 한다.
   - 롤백: `manual-bindings.ts`와 `project-roots.ts`를 원복한다.
6. **기존 테스트 async 정합화**: spec §3 「테스트 영향」의 지점들을 전환한다.
   - 대상: `runtime-file.test.ts`, `server.test.ts`, `pair-cli.test.ts`, `token.test.ts`, `manual-bindings.test.ts` `delete`(`:42`,`:43`,`:61`,`:62`), `project-root-resolver.test.ts`(`:55`,`:137`).
   - 동기 호출은 `await`로, toThrow는 `rejects`로 바꾼다.
   - `runtime-file.test.ts:49-72` 호출 순서 대역은 비동기 메서드(`mkdir`·`chmod`·`writeFile`·`rename`)로 옮기되 순서 단언 `['chmod:other:700','write:tmp:600','chmod:tmp:600','rename:tmp->target']`를 유지한다. `:76-85` rename 실패 tmp 0건 케이스는 `rename` reject로 전환한다.
   - 검증: `pnpm --filter @csspicker/daemon test` 통과.
   - 롤백: 테스트 diff를 원복하고 Step 5 이전으로 되돌린다.
7. **신규 회귀 테스트 추가**: 다음을 추가한다.
   - (a) `runtime-file.test.ts`: EACCES/EPERM(`writeFile`·`chmod` reject), ENOSPC(`writeFile` reject), `rename` reject 각각에서 reject되고 tmp 잔여가 0건인지 확인한다.
   - (b) `manual-bindings.test.ts`: 실패 대역(`{...nodeFsDeps, writeFile: reject}`)으로 `set`/`delete`가 resolve되고 `logger.warn`이 기록되는지, 실패 이후 쓰기가 정상 반영되는지 확인한다.
   - (c) `manual-bindings.test.ts`: 동시 `Promise.all` set/delete 혼합 후 파일 JSON과 최종 메모리 상태가 일치하는지 확인한다.
   - (d) `routes/project-roots.test.ts`: persist 실패 주입 시 PUT·DELETE가 200을 반환하는지 확인한다.
   - 0600/0700 단언(spec AC-6)이 남아 있는지도 확인한다.
   - 검증: `pnpm --filter @csspicker/daemon test` 통과.
   - 롤백: 신규 테스트만 제거한다(프로덕션 영향 0).
8. **가드 축소(마지막)**: Step 2 이후에도 `rg -n 'Sync\(' packages/daemon/src/runtime-file.ts`가 0건인지 다시 확인한 뒤 다음을 수정한다.
   - `scripts/verify-invariants.mjs`의 `SYNC_FS_ALLOWLIST`(`:44-64`)에서 runtime-file 항목(`:49-52`)을 삭제한다(7→6).
   - `:43` 주석에서 "runtime-file.ts는 PUT /project-roots 영속 경로에서도 동기 쓰기" 문구를 제거한다.
   - `scripts/verify-invariants.test.mjs`의 `:41` 제목 '7개'를 '6개'로 바꾸고 배열 `:44` 항목을 삭제한다.
   - 검증: `pnpm lint`(= `oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`) Exit 0.
   - 롤백: 두 스크립트를 원복한다(allowlist 7 복원이 최소 롤백).
9. **전체 검증**: `pnpm lint` → `pnpm typecheck`(`pnpm -r typecheck`) → `pnpm test`(`pnpm -r test`, daemon·mcp-server 포함) → `pnpm test:e2e:core`(`playwright test --config=e2e/playwright.core.config.ts`) 순으로 실행한다.
   - 롤백: 실패 Step까지 역순으로 원복한다.
10. **p95/p99 실측(AC-10)**: `testing/daemon-harness`의 `startTestDaemon`으로 데몬을 기동하고, `PUT /project-roots`를 반복 호출해(예: 워밍업 5회 + 200회 순차·동시 혼합) 응답 지연의 p95/p99를 산출한다. 측정 스크립트는 커밋하지 않는 일회성 스크래치 파일로 둔다. 기존 `routes/changes.perf.test.ts` 이벤트 루프 p99 출력(`[perf][event-loop]`)과 함께 명령·반복 수·환경(darwin)을 result.md에 기록한다. 가능하면 변경 전 커밋 기준값도 같은 방법으로 남긴다.
    - 롤백: 해당 없음(측정 전용).

## 3. Intent 태스크 매핑

- `T-01 [P2] runtime-file.ts 동기 쓰기 5종 + unlinkSync 전환 + FsDeps 비동기 쓰기 표면` → Steps 1–2. Spec FR-1·FR-2, AC-1·AC-7.
- `T-02 [P2] persist()/set()/delete() 비동기 정합화 + project-roots.ts:74 await` → Step 5. Spec FR-5·FR-6, AC-8·AC-9.
- `T-03 [P2] SYNC_FS_ALLOWLIST 7→6 + verify-invariants.test.mjs 동기화` → Step 8. Spec FR-7, AC-2.
- `T-04 [P2] 소비처 연쇄 정합화(read/remove/ensure·token·server·pair-cli·테스트)` → Steps 2–4·6. Spec FR-2·FR-3·FR-4·FR-8, AC-3·AC-4·AC-11.
- `T-05 [P2] 실패 시맨틱·권한 회귀 테스트` → Step 7(a)(b)(d). Spec FR-8, AC-6·AC-7·AC-8.
- `T-06 [P2] 동시 PUT/DELETE 인터리빙 테스트 + p95/p99 실측 + 전 패키지 회귀` → Step 7(c)·Steps 9–10. Spec FR-8·NFR-7, AC-4·AC-5·AC-9·AC-10.

## 4. 검증 계획 (DoD)

- 명령: `pnpm lint`, `pnpm typecheck`, `pnpm test`(또는 최소 `pnpm --filter @csspicker/daemon test`와 `pnpm --filter @csspicker/mcp-server test`), `pnpm test:e2e:core`.
- 정적 증거: `rg -n 'Sync\(' packages/daemon/src/runtime-file.ts` 0건, `SYNC_FS_ALLOWLIST` 6건, `no-daemon-request-sync-fs` 위반 0건, `verify-invariants.test.mjs` '6개' 통과.
- 동작 증거: AC-6(0600/0700), AC-7(실패 주입·tmp 0건·호출 순서), AC-8(persist 실패 시 200과 `logger.warn`, 이후 쓰기 정상), AC-9(인터리빙 최종 파일 = 최종 메모리), AC-11(`readPairingToken` 동기 유지·토큰 비노출) 테스트가 통과해야 한다.
- 실측: AC-10 p95/p99를 측정 조건과 함께 기록한다(목표치 없음). `changes.perf.test.ts` p99 가드는 통과해야 한다.
- 롤백 기준: Step 8 이후 `pnpm lint` 또는 typecheck가 2회 수정 후에도 실패하면 Step 8을 원복(allowlist 7)하고 원인을 보고한다. 부팅 경로 회귀(mcp-server harness 실패)가 나면 Step 4로 되돌아가 재점검한다.
- 게이트: 필수(하드) / 근거: ② [배포·계약 자산 경로] scripts/verify-invariants.mjs 실질 변경(+④ 페어링 토큰·0600 비밀 파일 쓰기 경로) / 방식: 2-pass

## 5. 리스크 · 파급

- **await 누락 → 항상 truthy**: `removeRuntimeFile`의 내부 `readRuntimeFile`(`:95`), DELETE 라우트의 `{ deleted }`, 테스트의 `manual.delete`(`project-root-resolver.test.ts:55`,`:137`)에서 발생할 수 있다. 값 단언 테스트로 차단한다.
- **직렬화 큐 정지**: 체인에서 `.catch`가 빠지면 첫 실패 이후 persist가 영구히 중단된다. AC-8의 "실패 이후 쓰기 정상 반영"으로 검증한다.
- **응답 지연 증가**: `set`/`delete`가 persist를 await하므로 응답 시간에 파일 I/O 시간이 더해진다. 대신 이벤트 루프 블로킹은 사라진다. AC-10으로 관측한다.
- **원자성 보존(D-02)**: `writeFile`의 `mode` 옵션에만 의존하는 축약은 기각된 접근이다. 반드시 별도 `chmod 0600`을 거친다.
- **실패 시맨틱(D-03)**: persist 실패를 5xx로 승격하면 Extension·MCP 계약이 깨진다. 요청 경로는 warn+200, 부팅 경로는 close+rethrow로 유지한다.
- **가드 순서 역전**: `Sync(` 0건을 확인하기 전에 allowlist를 제거하면 `pnpm lint`가 실패한다. Step 8은 반드시 마지막에 둔다. 가드는 라인 단위 정규식이라 별칭 호출을 잡지 못한다(spec §9 R-2).
- **범위 밖·전제**: `token.ts` `readPairingToken`은 동기로 남고(allowlist 잔류), mcp-server `runtime-discovery.ts`·`e2e/fixtures/temp-home.ts`는 자체 구현이라 무영향이다. `packages/shared`·`RuntimeFileSchema`·신규 의존성은 변경 금지다.
- **파급**: 데몬 부팅·종료, `PUT`/`DELETE /project-roots`, 페어링 CLI, mcp-server harness 기반 테스트에 영향이 있다. Extension·`packages/shared` 계약에는 영향이 없다.

## 6. 실행 흐름

```mermaid
flowchart TD
  A[FsDeps 비동기 쓰기 5종 추가] --> B[runtime-file.ts 전체 async]
  B --> C[token.ts loadOrCreatePairingToken async]
  C --> D[server.ts·pair-cli.ts await]
  D --> E[manual-bindings 직렬화 큐 · set/delete async · DELETE 라우트 async]
  E --> F[기존 테스트 async 정합화]
  F --> G[실패 주입·권한·인터리빙·200 유지 테스트 추가]
  G --> H{runtime-file.ts Sync 0건 · daemon test 통과}
  H -- 실패 --> I[해당 Step 롤백 후 원인 기록]
  H -- 통과 --> J[allowlist 7→6 · :43 주석 · test.mjs 6개]
  J --> K[pnpm lint · typecheck · test · test:e2e:core]
  K --> L[PUT /project-roots p95/p99 실측 기록]
```
