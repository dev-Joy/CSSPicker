# Plan: 요청 경로 동기 fs 잔여 2건 비동기화 (linux /proc·manual-bindings)

- Intent: [INT-20261208-235226](intent.md) | Tier: 3 | 작성일: 2026-12-09
- Intent updated_at: 2026-12-09T02:45:00+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

- **Tier 3 (Strict)** — 사전 등급(Tier 3)을 교차 검증해 유지한다.
  - 변경이 `packages/daemon`의 요청 경로 런타임 코드(`os-adapters/linux.ts`, `manual-bindings.ts`, `fs-deps.ts`)와 그 소비처(라우트·부팅 배선)에 걸치며, 주입 타입 `FsDeps`·`AsyncFsDeps`와 `ManualBindingStore` 계약(daemon 내부 공용 인터페이스)을 바꾼다.
  - `scripts/verify-invariants.mjs` `SYNC_FS_ALLOWLIST`를 9→7로 줄이는 **`[배포·계약 자산 경로]`(`scripts/`)의 실질 규칙 변경**이 포함된다. 비시맨틱 문구·오타 교정이 아니라 가드 허용 목록 자체를 축소하므로 §A 3호(②)에 해당한다.
  - 실패 시 요청 경로 이벤트 루프 블로킹이 남거나, 경로 실존 검증이 우회되어 보안 불변식이 흔들릴 수 있다.
- 상향/하향 여지: 하향 없음. 구현 중 `packages/shared` 계약 또는 경로 판정 로직 변경이 필요해지면 범위 초과로 판단해 `zAgent-code-planner`로 회귀한다.

## 2. 실행 순서 (Steps)

1. `packages/daemon/src/fs-deps.ts`에 비동기 `readlink(path): Promise<string>`를 추가하고 `nodeFsDeps.readlink`를 `node:fs/promises`로 구현, `AsyncFsDeps` Pick에 포함한다(동기 11종은 유지). 직후 `pnpm --filter @csspicker/daemon typecheck`로 `AsyncFsDeps` mock 누락 지점을 확인한다.
2. `packages/daemon/src/cache/file-content-cache.test.ts:30` mock에 `readlink`를 추가해 타입 오류를 먼저 해소한다(테스트 대역만 변경, 프로덕션 무영향).
3. `packages/daemon/src/root/os-adapters/linux.ts`를 전환한다: `LinuxCwdQueryDeps.fs`를 `Pick<FsDeps, 'readFile' | 'readdir' | 'readlink'>`로 바꾸고 `procScanPid`·`readProcCwd`를 async로 만들며, 기존 `try/catch` 위치를 유지한 채 `readFile`/`readdir`/`readlink`를 `await`한다. `createLinuxCwdQuery`의 `:117`·`:121` 호출에 `await`를 붙인다.
4. `packages/daemon/src/root/os-adapters/index.ts:15`와 `wsl.ts:61`의 fs Pick을 비동기 3종으로 동기화한다. 어댑터 디스패치·예외 null 강등 로직은 손대지 않는다.
5. `packages/daemon/src/root/manual-bindings.ts`를 전환한다: `resolveExistingDirectory`를 async(`exists`·`stat`·`realpath`)로 바꾸고, `ManualBindingStore.set`을 `Promise<ProjectRootBinding | null>`로, 부팅 로드 블록(`:61-76`)을 `await` 기반으로 바꾸며 `createManualBindingStore`를 async 팩토리로 만든다. `persist()`·`notify()`·`delete()`는 동기 유지(영속은 `writePrivateFileAtomic` 경유).
6. 호출부 정합화: `packages/daemon/src/routes/project-roots.ts:47`에 `await`를 추가하고 null 분기를 유지하며, `server.ts:195`의 팩토리 호출에 `await`를 붙인다(`startDaemon`은 이미 async).
7. 테스트 대역·호출부 갱신: `linux.test.ts:11-37` fs mock을 async 함수로 전환하고, `manual-bindings.test.ts:21`·`project-root-resolver.test.ts:25`·`:220`·`change-pipeline.test.ts:80`·`:394`·`:850`의 팩토리 호출과 `manual.set(...)` 7곳(`project-root-resolver.test.ts:49`·`:116`·`:136`, `change-pipeline.test.ts:287`·`:336`·`:355`·`:514`)에 `await`를 적용한다.
8. 가드 축소: `scripts/verify-invariants.mjs:44-72`에서 `linux.ts`(`:65`)·`manual-bindings.ts`(`:69`) 항목을 삭제해 7건으로 만들고, `scripts/verify-invariants.test.mjs:41`의 테스트명과 `:42-52` 기대 목록, `:53-59` 단언을 7건으로 동기화한다.
9. 검증: `rg -n '\b\w+Sync\('` 두 파일 0건 확인 → `pnpm lint`·`pnpm typecheck` → `pnpm --filter @csspicker/daemon test` → `pnpm test:e2e:core` 순으로 실행하고, 포트→cwd 해석·`PUT /project-roots` 경로의 p95를 실측한다.
10. 실패 시 롤백: 단계별로 되돌린다(가드 축소는 마지막이므로 실패 시 `verify-invariants.mjs`를 9건으로 복원하는 것이 최소 롤백). 예외 강등·보안 검증 순서가 달라진 변경은 즉시 폐기하고 원인을 기록한다.

## 3. Intent 태스크 매핑

- `T-01 [P2] linux.ts /proc 동기 fs 비동기 전환` → Steps 3–4. Spec FR-2·FR-3, AC-2·AC-3.
- `T-02 [P2] manual-bindings.ts 동기 fs 비동기 전환 + 호출부 await` → Steps 1–2·5–7. Spec FR-1·FR-4·FR-5·FR-7, AC-3.
- `T-03 [P2] allowlist 2건 제거(9→7) + verify-invariants.test.mjs 기대값 동기화` → Step 8. Spec FR-6, AC-1·AC-5.
- `T-04 [P2] 해당 경로 p95 지연 실측 + daemon·test:e2e:core 회귀 0건 확인` → Step 9. Spec NFR-4, AC-4·AC-6.

## 4. 검증 계획 (DoD)

- 명령: `pnpm lint`(내부에서 `pnpm lint:invariants`·`node scripts/verify-docs.mjs` 포함), `pnpm typecheck`, `pnpm --filter @csspicker/daemon test`, `pnpm test:e2e:core`.
- 정적 증거: 두 파일 `\w+Sync\(` 0건, allowlist 7건, `no-daemon-request-sync-fs` 위반 0건, `verify-invariants.test.mjs` 통과.
- 동작 증거: `PUT /project-roots` 성공/`400` 두 분기, 포트→cwd 해석 성공/`null` 두 경로의 테스트가 통과해야 한다(async 전환 후 null 분기 죽음 방지).
- 실측: 해당 경로 p95 지연을 측정 명령·조건과 함께 기록한다(목표치 없음).
- 롤백 기준: `pnpm typecheck` 또는 가드 테스트가 2회 수정 후에도 실패하면 Step 8(allowlist 축소)을 되돌려 9건으로 복원한 뒤 원인을 보고한다.
- 게이트: 필수(하드) / 근거: ② `[배포·계약 자산 경로]` `scripts/verify-invariants.mjs` allowlist 실질 변경(9→7) + daemon 내부 공용 계약(`FsDeps`·`ManualBindingStore`) 변경 / 방식: 2-pass

## 5. 리스크 · 파급

- `ManualBindingStore.set`이 async가 되면 라우트 1곳·테스트 7곳이 영향을 받는다. 선행 await 누락은 "항상 truthy" 버그로 이어져 400 분기가 조용히 죽으므로, AC에서 성공/실패 두 분기를 모두 확인한다.
- `AsyncFsDeps` Pick 확장은 테스트 mock을 즉시 깨뜨린다(Step 1–2에서 선처리).
- `linux.ts`의 `/proc` 스캔은 예외 강등(`catch → skip`) 구조가 성능·정확성의 핵심이다. async 전환 시 reject 누출이 없도록 기존 `try/catch` 경계를 그대로 유지한다.
- 스캔 예산(`scanBudgetMs`)과 timeout은 `await` 지점마다 재확인해야 의미가 유지된다. 데드라인 검사가 사라지면 대형 `/proc` 환경에서 요청이 길어진다.
- 가드 축소는 "실제로 동기 호출이 없음"을 전제하므로, allowlist 제거와 `rg` 0건 확인을 같은 커밋 단위로 묶는다(순서 역전 금지).
- 가드는 라인 단위 정규식이라 별칭·개행 분리 호출은 미탐이다(spec §9 R-2). 이번 변경이 그 한계를 넓히지는 않는다.
- 파급: 데몬 부팅·`PUT /project-roots`·`POST /changes`의 projectRoot 확정 경로. Extension·MCP·`packages/shared` 계약은 무영향.

## 6. 실행 흐름

```mermaid
flowchart TD
  A[fs-deps: async readlink 추가] --> B[AsyncFsDeps mock 보정]
  B --> C[linux.ts /proc 비동기 전환]
  C --> D[index.ts·wsl.ts fs Pick 동기화]
  D --> E[manual-bindings: 검증·부팅 로드·set async]
  E --> F[project-roots.ts·server.ts await]
  F --> G[테스트 대역·호출부 await]
  G --> H{동기 호출 0건 및 typecheck 통과}
  H -- 실패 --> I[해당 Step 롤백 후 원인 기록]
  H -- 통과 --> J[allowlist 9→7 · 가드 테스트 기대값 7]
  J --> K[lint·daemon test·e2e core 실행]
  K --> L[p95 실측·결과 기록]
```
