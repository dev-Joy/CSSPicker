# Spec: 요청 경로 동기 쓰기 잔존 — runtime-file.ts 영속 쓰기 비동기화

- Intent: [INT-20261209-152129](intent.md) | Status: planned | 작성일: 2026-12-10
- Intent updated_at: 2026-12-10T19:21:00+09:00

## 1. 개요

- 원 요구: 선행 `INT-20261208-235226`(done) `result.md` 잔여 리스크 ①. `runtime-file.ts`의 영속 쓰기가 `PUT /project-roots` 요청 경로에서 동기로 실행되는 부채를 비동기화한다.
- 호출 체인: `packages/daemon/src/routes/project-roots.ts:47` `await set` → `packages/daemon/src/root/manual-bindings.ts:109-125` `set()` → `:122` `persist()`(await 없음) → `:78-90` `persist()` → `packages/daemon/src/runtime-file.ts:38-60` `writePrivateFileAtomic` → 동기 `mkdirSync`(`:32`)·`chmodSync`(`:33`)·`writeFileSync`(`:48`)·`chmodSync`(`:49`)·`renameSync`(`:50`)를 거치고, 실패하면 `unlinkSync`(`:53`)를 호출한다.
- `SYNC_FS_ALLOWLIST`는 파일 단위로 전면 예외를 준다(`scripts/verify-invariants.mjs:187`). 그래서 `runtime-file.ts`를 목록에서 빼려면 파일 안의 `Sync(` 호출 9건(`:32`,`:33`,`:48`,`:49`,`:50`,`:53`,`:79`,`:82`,`:100`)을 모두 없애야 한다.
- 확정 결정(intent Q-01~Q-03 `[x]`): ① `runtime-file.ts` 파일 전체를 `fs/promises`로 전환하고 같은 회차에 allowlist를 7→6으로 줄인다. ② `token.ts`는 `loadOrCreatePairingToken`만 async로 바꾸고 `readPairingToken`은 동기로 남긴다(`token.ts`는 allowlist에 잔류). ③ `manual-bindings`의 persist는 매니저 내부의 단일 Promise 체인 직렬화 큐로 처리한다. 쓰기 시점의 메모리 스냅샷을 기록하는 last-write-wins 방식이다.
- 다음 단계(인계 지시): `FsDeps` 비동기 쓰기 표면 추가 → `runtime-file.ts` 전체 async → `token.ts`·`server.ts`·`pair-cli.ts` await → `persist` 직렬화 큐·`set`/`delete` async·DELETE 라우트 async → 실패·권한·동시성 회귀 테스트 → `runtime-file.ts`의 `Sync(` 0건 확인 → allowlist 7→6 → 검증(plan.md §2).

## 2. 범위 (In-scope / Out-of-scope)

**포함**

- `packages/daemon/src/fs-deps.ts` `FsDeps`(`:16-39`)·`nodeFsDeps`(`:47-74`)에 비동기 쓰기 표면 `writeFile`·`rename`·`chmod`·`mkdir`·`unlink`를 추가한다.
- `packages/daemon/src/runtime-file.ts`의 `ensureRuntimeDir`(`:30-35`)·`writePrivateFileAtomic`(`:38-60`)·`writeRuntimeFile`(`:62-73`)·`readRuntimeFile`(`:76-87`)·`removeRuntimeFile`(`:90-105`)를 모두 async로 전환한다.
- `packages/daemon/src/token.ts` `loadOrCreatePairingToken`(`:35-49`)을 async로 전환한다.
- 호출부 await 정합화: `server.ts:168`·`:176-179`·`:300`·`:331`, `pair-cli.ts:24`.
- `packages/daemon/src/root/manual-bindings.ts`의 `persist`를 직렬화 큐로 바꾸고, `set`이 persist 완료를 await하도록 하며, `delete`를 `Promise<boolean>`으로 바꾼다.
- `packages/daemon/src/routes/project-roots.ts`의 DELETE 핸들러(`:63`)를 async로 바꾸고 `:74`에 await를 붙인다.
- `scripts/verify-invariants.mjs`: `SYNC_FS_ALLOWLIST` 7→6(`:49-52` 항목 삭제)과 `:43` 주석 갱신. `scripts/verify-invariants.test.mjs`: `:41-58`의 제목 '7개'→'6개'와 `:44` 배열 항목 삭제.
- 실패 주입(EACCES/EPERM·ENOSPC·rename 실패), 권한(`0600`/`0700`), 동시 PUT/DELETE 인터리빙, persist 실패 시 200 유지에 대한 회귀 테스트와 p95/p99 실측 기록.

**제외**

- `packages/shared` 계약 변경, 신규 의존성 도입, `RuntimeFileSchema` 스키마 변경.
- `token.ts` `readPairingToken`(`:18-29`) 비동기화. Q-02에 따라 동기로 유지하고 `token.ts`는 allowlist에 남긴다.
- 나머지 allowlist 6건(`fs-deps.ts`·`token.ts`·`pair-cli.ts`·`server.ts`·`file-permissions.ts`·`wsl-path-bridge.ts`) 중 이번 전환으로 연쇄 변경되지 않는 부분은 자발적으로 정리하지 않는다.
- `FsDeps`의 기존 동기 멤버(`existsSync:17`…`unlinkSync:31`)는 삭제하지 않는다. 다른 allowlist 파일이 계속 사용한다.
- `packages/mcp-server/src/runtime-discovery.ts`(자체 경로 계산 `:42-53`, 실제 읽기 `:81`)와 `e2e/fixtures/temp-home.ts`(`:28`, `:60`). 둘 다 `runtime-file.ts`를 import하지 않는 별도 구현이다.
- `isPidAlive`(`runtime-file.ts:110-120`). 동기 함수지만 fs를 쓰지 않으므로 그대로 둔다. `runtimeDirPath`(`:21-24`)·`runtimeFilePath`(`:26-27`)는 순수 함수라 변경하지 않는다.
- 성능 목표치 신설. 측정해서 기록만 한다.

## 3. 영향 시스템 · 모듈 · 데이터

- `packages/daemon/src/fs-deps.ts:16-39` `FsDeps`. 동기 멤버는 `existsSync:17`…`writeFileSync:23-27`·`renameSync:28`·`chmodSync:29`·`mkdirSync:30`·`unlinkSync:31`이고, 비동기 멤버는 `exists:33`·`stat:34`·`realpath:35`·`readFile:36`·`readdir:37`·`readlink:38`뿐이다. 비동기 `writeFile`/`rename`/`chmod`/`mkdir`/`unlink`가 없다. `AsyncFsDeps` Pick은 `:42-45`, `nodeFsDeps`는 `:47-74`에 있다(`node:fs`는 `:1`, `node:fs/promises`는 `:2`에 위임하고, `exists`만 `:61-68`에서 `fsp.access`를 try/catch로 감싼다).
- `packages/daemon/src/runtime-file.ts`
  - 상수 `RUNTIME_DIR_MODE = 0o700`(`:12`), `PRIVATE_FILE_MODE = 0o600`(`:13`). 둘 다 변경하지 않는다.
  - `ensureRuntimeDir` `:30-35`: `mkdirSync` `:32`, `chmodSync` `:33`.
  - `writePrivateFileAtomic` `:38-60`: tmp 이름 `${fileName}.${process.pid}.tmp`(`:46`), `writeFileSync` `:48`, `chmodSync` `:49`, `renameSync` `:50`, 실패 정리 `unlinkSync` `:53`.
  - `writeRuntimeFile` `:62-73`: 스키마 검증이 실패하면 issues를 숨기고(`:67-71`) `:70`에서 throw한다.
  - `readRuntimeFile` `:76-87`: `existsSync` `:79`, `readFileSync` `:82`.
  - `removeRuntimeFile` `:90-105`: `:95`에서 내부적으로 `readRuntimeFile`을 호출하고, `unlinkSync`는 `:100`에 있다.
- `packages/daemon/src/token.ts`: `readPairingToken` `:18-29`(`existsSync :21`, `readFileSync :24`), `loadOrCreatePairingToken` `:35-49`(`:41`에서 `readPairingToken`, `:47`에서 `writePrivateFileAtomic` 호출). 다른 소비처(`change-store.ts:15`, `pair-code.ts:3`, `security.ts:8`)는 `tokensEqual`/`generateClaimToken`만 쓰므로 영향이 없다.
- `packages/daemon/src/server.ts`: import 블록 `:36-42`, `DaemonDeps.fs` `:52`, `startDaemon` async `:153`, `:168` `readRuntimeFile`, `:170` `readPairingToken`(동기 유지), `:176-179` `loadOrCreatePairingToken`, `:195` `createManualBindingStore` 소비, `:299-305` try `writeRuntimeFile`(`:300`)(catch에서 hub·server를 close한 뒤 rethrow), `:308` `runtimeFilePath`(순수), `:331` `removeRuntimeFile`(close의 async IIFE `:327-334` 내부).
- `packages/daemon/src/pair-cli.ts`: `runPairCli` async `:20`, `:24` `readRuntimeFile`.
- `packages/daemon/src/root/manual-bindings.ts`: `ManualBindingStore` `:15-24`(`set` Promise `:20`, `delete` boolean `:21`), options `fs` `:28`, `createManualBindingStore` async `:53-55`, 초기 로드는 이미 비동기(`:62`, `:64`), `persist` `:78-90`(동기 write `:81-86`, catch에서 `logger.warn` `:88`), `set` `:109-125`(`:121` `bindings.set`, `:122` `persist()` await 없음, `:123` notify), `delete` `:126-134`(`:130` persist, `:131` notify, `:133` 반환). 소비처는 `server.ts:195`, `project-root-resolver.ts:10`/`:44`, `routes/project-roots.ts:12`/`:21`이다.
- `packages/daemon/src/routes/project-roots.ts`: PUT 핸들러 async `:34`, `:47` `await set`, 400 `:49-53`, 200 `:57`. DELETE 핸들러 `:63`은 async가 아니고, `:74`에서 `delete`를 동기 호출하며 `:75`에서 200 `{deleted}`를 반환한다(400 `:66`/`:71`).
- `scripts/verify-invariants.mjs`: `:43` 주석("runtime-file.ts는 PUT /project-roots 영속 경로에서도 동기 쓰기"), `SYNC_FS_ALLOWLIST` Map `:44-64`, runtime-file 항목 `:49-52`, `findSyncFsViolations` `:183-195`(`:185` testing/ 제외, `:186` 테스트 파일 제외, `:187` allowlist 통과).
- `scripts/verify-invariants.test.mjs`: it 블록 `:41-58`, 배열 `:43-49`, runtime-file 항목 `:44`. 제목에 '7개'가 하드코딩되어 있고 size 단언은 없다.
- 테스트 영향
  - `runtime-file.test.ts`: `writeRuntimeFile` `:26`,`:35`,`:66`,`:82`(toThrow),`:91`,`:106-112` / `readRuntimeFile` `:31`,`:98`,`:101`,`:103`,`:108`,`:114`,`:116` / `removeRuntimeFile` `:113`,`:115`,`:117`. 권한 단언은 0600 `:28`, 0700 `:29`. `{...nodeFsDeps, ...}` 스프레드 대역 `:49-65`에서 호출 순서 `['chmod:other:700','write:tmp:600','chmod:tmp:600','rename:tmp->target']`를 단언한다(`:67-72`). `:76-81`은 `renameSync`가 throw할 때 tmp 잔여 0건을 확인한다(`:85`).
  - `manual-bindings.test.ts`: 대역 없이 `nodeFsDeps`를 쓴다(`:21`). `delete` 동기 호출 `:42`,`:43`,`:61`,`:62`, 0600 `:36`, `:71` 손상 JSON.
  - `project-root-resolver.test.ts`: `manual.delete` `:55`,`:137`.
  - `change-pipeline.test.ts`: `set`은 모두 이미 await한다(`:287`,`:336`,`:355`,`:514`).
  - `project-roots.test.ts`: 0600 `:43`.
  - `server.test.ts`: `readRuntimeFile` `:70`,`:183`,`:199`,`:211`,`:223`,`:254`, `writeRuntimeFile` `:217`,`:252`, `readPairingToken` `:227`(동기 유지), 0600 `:76`·0700 `:77`·0600 `:80`.
  - `pair-cli.test.ts`: `writeRuntimeFile` `:88`,`:106`.
  - `token.test.ts`: `loadOrCreatePairingToken` `:29`,`:37`,`:38`,`:39`,`:41`,`:46`,`:48`,`:57`, `readPairingToken` `:54`,`:58`(동기 유지), 0600 `:33`.
- 간접 회귀: `packages/daemon/src/index.ts:1-18`의 공개 export에는 runtime-file·token·fs-deps·manual-bindings가 없다. 다만 mcp-server 테스트 4개(`vertical-slice.test.ts:21`, `daemon-client.test.ts:7`, `tools.test.ts:17`, `index.test.ts:6`)가 `testing/daemon-harness`로 `startDaemon`을 실행하므로 부팅 경로 변경의 간접 회귀 대상이다. e2e fixtures는 자체 구현이라 영향이 없다.
- 데이터: `~/.csspicker/runtime.json`(0600), 페어링 토큰 파일(0600), manual bindings 파일(0600), 디렉터리 0700. 포맷과 스키마는 변경하지 않는다.

## 4. 기능 요구사항 (FR-n)

- **FR-1** `FsDeps`에 비동기 `writeFile(path, data, { encoding: 'utf8', mode })`·`rename(from, to)`·`chmod(path, mode)`·`mkdir(path, { recursive: true, mode })`·`unlink(path)`를 추가하고, `nodeFsDeps`에서 `node:fs/promises`로 위임한다. 기존 동기 멤버와 `AsyncFsDeps`(`:42-45`) Pick은 유지한다.
- **FR-2** `runtime-file.ts`의 5개 함수(`ensureRuntimeDir`·`writePrivateFileAtomic`·`writeRuntimeFile`·`readRuntimeFile`·`removeRuntimeFile`)를 async(`Promise<기존 반환형>`)로 전환하고, 파일 안의 `Sync(` 호출을 0건으로 만든다.
  - 원자성 순서는 그대로 유지한다: `mkdir`+`chmod 0700` → tmp `writeFile(mode 0600)` → `chmod 0600` → `rename`.
  - 실패하면 tmp를 `unlink`로 정리한 뒤 원래 오류를 rethrow한다.
  - 스키마 검증이 실패해도 issues를 숨기는 동작(`:67-71`)은 유지한다.
  - `readRuntimeFile`은 `exists`·`readFile`(비동기) 기반으로 바꾸되, 파일 없음과 파싱 실패 시의 기존 반환 시맨틱은 그대로 둔다.
- **FR-3** `token.ts` `loadOrCreatePairingToken`을 async로 전환하고 내부에서 `await writePrivateFileAtomic`을 호출한다. `readPairingToken`은 동기 시그니처를 유지한다. 토큰 값·0600 권한·로그 비노출 원칙은 변경하지 않는다.
- **FR-4** 호출부에 await를 붙인다: `server.ts:168`(`readRuntimeFile`), `:176-179`(`loadOrCreatePairingToken`), `:300`(`writeRuntimeFile`, 기존 try/catch close+rethrow 유지), `:331`(`removeRuntimeFile`, async IIFE 내부), `pair-cli.ts:24`(`readRuntimeFile`). 호출 함수는 이미 async(`startDaemon :153`, `runPairCli :20`)이다.
- **FR-5** `manual-bindings.ts`의 `persist`를 매니저 내부의 단일 Promise 체인 직렬화 큐로 바꾼다.
  - 각 쓰기는 **실행 시점**의 `bindings` 메모리 스냅샷을 직렬화해 `await writePrivateFileAtomic`으로 기록한다.
  - 실패하면 `logger.warn` 후 체인을 resolve 상태로 복구해 다음 쓰기가 계속 진행되게 한다.
  - `set`은 메모리 반영과 notify 순서를 지키고 persist 완료를 await한 뒤 반환한다.
  - `delete`는 `Promise<boolean>`으로 바꾸고 persist 완료를 await한 뒤 삭제 여부를 반환한다.
  - persist가 실패해도 `set`/`delete`는 reject하지 않는다(에러 승격 금지).
- **FR-6** `routes/project-roots.ts`의 DELETE 핸들러(`:63`)를 async로 바꾸고 `:74`에서 `await deps.projectRoots.delete(originKey)`를 호출한다. 200 `{deleted}`·400 분기는 동일하게 유지한다.
- **FR-7** `scripts/verify-invariants.mjs` `SYNC_FS_ALLOWLIST`에서 `packages/daemon/src/runtime-file.ts` 항목(`:49-52`)을 삭제하고(7→6), `:43` 주석에서 runtime-file 동기 쓰기 문구를 제거한다. `scripts/verify-invariants.test.mjs` 제목의 '7개'를 '6개'로 바꾸고 배열 `:44` 항목을 삭제한다.
- **FR-8** 테스트를 갱신하고 추가한다.
  - §3의 동기 호출 테스트를 모두 `await`/`rejects`로 전환한다.
  - `runtime-file.test.ts`의 호출 순서 단언은 비동기 대역(`writeFile`·`chmod`·`rename`·`mkdir`)으로 옮겨 같은 순서를 유지한다.
  - 실패 주입(EACCES/EPERM·ENOSPC·rename 실패 시 tmp 0건), persist 실패 시 PUT/DELETE 200과 `logger.warn`, 동시 PUT/DELETE 인터리빙 후 최종 파일과 최종 메모리 일치를 확인하는 테스트를 추가한다.

## 5. 비기능 요구사항 (NFR-n)

- **NFR-1 (이벤트 루프)**: `PUT`/`DELETE /project-roots` 처리 중 `runtime-file.ts`의 동기 fs 호출이 0건이어야 한다. `no-daemon-request-sync-fs` 가드에서 위반 0건, allowlist는 6건이다.
- **NFR-2 (원자성·권한)**: tmp(`<fileName>.<pid>.tmp`) → `chmod 0600` → `rename` 순서를 유지한다. `writeFile`의 `mode` 옵션에만 의존하지 않는다(umask 영향, D-02). `0o700`·`0o600` 값은 변경 금지다.
- **NFR-3 (실패 시맨틱 동등성)**: persist 실패는 `logger.warn` 후 요청 성공(200)으로 처리한다(D-03). 부팅 경로의 `writeRuntimeFile` 실패는 기존처럼 close 후 rethrow한다.
- **NFR-4 (보안)**: `runtime.json`에 토큰을 기록하지 않는다. 스키마 실패 시 issues를 노출하지 않는다. 페어링 토큰은 로그·stdout·커밋에 노출하지 않는다. 데몬은 `127.0.0.1`에만 바인딩한다. 경로 위조 방어 불변식(`INT-20261206-011544`)은 유지한다.
- **NFR-5 (의존성·계약)**: 신규 의존성 0건, `packages/shared` 변경 0건, daemon 공개 export(`index.ts:1-18`) 변경 0건.
- **NFR-6 (인코딩·컨벤션)**: UTF-8 No BOM·순수 LF·EOF 개행·2-space를 지킨다. Node 대상 상대 import에는 `.js` 확장자를 붙이고, `enum` 대신 `as const`, 타입 전용 import에는 `import type`을 쓴다.
- **NFR-7 (성능 관측)**: `PUT /project-roots` 경로의 p95/p99를 측정 조건과 함께 기록한다. 목표치는 두지 않는다. 기존 `routes/changes.perf.test.ts`의 이벤트 루프 p99 가드(`INT-20261206-145500`)는 회귀 0건이어야 한다.
- 환경: macOS(darwin)·pnpm 워크스페이스, Node 내장 `node:fs`/`node:fs/promises`·vitest.

## 6. 인터페이스 · 데이터 스키마

**확정**

- `FsDeps` 추가 멤버(초안 시그니처, 구현 시 `node:fs/promises` 타입에 맞춰 조정 가능):
  ```ts
  writeFile(path: string, data: string, options: { encoding: 'utf8'; mode: number }): Promise<void>;
  rename(oldPath: string, newPath: string): Promise<void>;
  chmod(path: string, mode: number): Promise<void>;
  mkdir(path: string, options: { recursive: true; mode: number }): Promise<string | undefined>;
  unlink(path: string): Promise<void>;
  ```
- `runtime-file.ts`의 5개 함수는 매개변수를 그대로 두고 반환형만 `Promise<기존 반환형>`으로 바꾼다.
- `token.ts`: `loadOrCreatePairingToken(...)`의 반환형만 `Promise<기존 반환형>`으로 바꾸고, `readPairingToken`은 변경하지 않는다.
- `ManualBindingStore`(`manual-bindings.ts:15-24`): `set`은 `Promise<…>`를 유지하되 persist 완료까지 await한다. `delete(origin): boolean`은 `delete(origin): Promise<boolean>`으로 바꾼다.
- 직렬화 큐 개념(구현 자유, 시맨틱 고정):
  ```ts
  let persistChain: Promise<void> = Promise.resolve();
  const persist = (): Promise<void> => {
    persistChain = persistChain.then(async () => {
      const snapshot = serialize(bindings); // 실행 시점 스냅샷
      await writePrivateFileAtomic(/* 기존 인자 */ snapshot);
    }).catch((error) => { logger.warn(/* 기존 메시지·필드 */); });
    return persistChain;
  };
  ```
- HTTP 계약: `PUT /project-roots` 200/400, `DELETE /project-roots` 200 `{ deleted }`/400. 상태 코드·본문 모두 변경하지 않는다.
- 동시성 계약(신설, Q-03): 쓰기는 순차 실행된다. 마지막으로 끝난 persist가 마지막 메모리 상태를 기록하므로 큐가 비면 파일과 메모리가 일치한다(last-write-wins). 파일은 항상 원자적이고 유효한 JSON이다.

**초안(구현 판단 허용)**

- `AsyncFsDeps`(`:42-45`)에 쓰기 멤버를 추가할지는 구현자가 정한다. 기본은 추가하지 않는다(기존 mock 파급 최소화).
- 연속 persist 요청을 병합(coalescing)하는 최적화는 하지 않는다. 필요하면 후속 intent로 넘긴다.

## 7. 예외 · 엣지 케이스

- **권한 오류(EACCES/EPERM)**: `writeFile`·`chmod`·`mkdir`이 reject하면 `writePrivateFileAtomic`은 tmp를 정리한 뒤 rethrow한다. 요청 경로에서는 persist가 `logger.warn`을 남기고 200을 반환한다. 부팅 경로(`server.ts:299-305`)에서는 close 후 rethrow한다.
- **디스크 가득(ENOSPC)**: `writeFile`이 reject해 부분 tmp가 남을 수 있으므로 `unlink`로 정리한다. 정리용 `unlink` 자체가 실패해도 무시하고(ENOENT 포함) 원래 오류를 rethrow한다.
- **rename 실패**: tmp 잔여 0건이어야 한다(기존 `runtime-file.test.ts:76-81`·`:85` 시맨틱 유지). 대상 파일은 직전의 유효한 내용으로 남는다.
- **동시 PUT/DELETE 인터리빙**: 각 요청의 메모리 반영은 동기로 즉시 일어나고, 파일 쓰기는 큐에서 순차 실행된다. 앞선 쓰기가 실행되는 동안 뒤따른 변경이 메모리에 반영되면, 앞선 쓰기는 그 시점 스냅샷을 쓰고 마지막 쓰기가 최종 상태로 수렴시킨다. 235226에 기록된 "set/DELETE 순서 역전" 위험은 파일 측면에서 해소된다. 메모리 순서는 요청 도착 순서를 따른다.
- **persist 실패 후 다음 쓰기**: 체인의 `.catch`에서 resolve로 복구하므로 이후 쓰기는 정상 진행된다. 실패 1건 때문에 큐가 영구 정지하면 안 된다.
- **손상 JSON 초기 로드**: `manual-bindings.test.ts:71` 시맨틱은 그대로 둔다(초기 로드 경로는 이미 비동기, `:62`/`:64`).
- **`removeRuntimeFile` 내부 `readRuntimeFile`(`:95`)**: 함께 async가 되므로 반드시 await한다. 누락하면 Promise가 항상 truthy로 판정되어 소유권 검사가 무력화된다.
- **await 누락 회귀**: `delete`가 Promise가 되면 `{ deleted: Promise }`가 직렬화되는 버그가 생길 수 있다. 라우트·테스트(`project-root-resolver.test.ts:55`,`:137`)의 await 누락을 typecheck와 테스트 값 단언으로 차단한다.
- **데몬 종료 중 대기 persist**: 이번 범위에서 flush를 보장하지 않는다. 현행도 동기 쓰기 외에는 보장이 없다. 파일은 원자적이므로 항상 유효하다.
- **Windows/WSL 권한**: `chmod` 의미가 제한되는 환경의 기존 동작(`file-permissions.ts`)은 그대로 둔다.

## 8. 수용 기준 (AC-n)

- **AC-1** `rg -n 'Sync\(' packages/daemon/src/runtime-file.ts`가 0건이다.
- **AC-2** `pnpm lint`가 Exit 0이다(`pnpm lint:invariants` 포함). `SYNC_FS_ALLOWLIST`는 6건이고 `verify-invariants.test.mjs` '6개' 케이스가 통과한다.
- **AC-3** `pnpm typecheck`가 Exit 0이다.
- **AC-4** `pnpm --filter @csspicker/daemon test`와 `pnpm --filter @csspicker/mcp-server test`의 회귀가 0건이다(`routes/changes.perf.test.ts` p99 가드 포함).
- **AC-5** `pnpm test:e2e:core`의 회귀가 0건이다.
- **AC-6** 권한 단언이 유지된다: `runtime-file.test.ts` 0600 `:28`·0700 `:29`, `server.test.ts` 0600 `:76`·0700 `:77`·0600 `:80`, `manual-bindings.test.ts` 0600 `:36`, `project-roots.test.ts` 0600 `:43`, `token.test.ts` 0600 `:33`. 라인은 테스트 갱신에 따라 이동할 수 있으나 단언 자체는 존재해야 한다.
- **AC-7** 실패 주입 테스트가 통과한다: EACCES/EPERM(`writeFile` 또는 `chmod` reject)·ENOSPC(`writeFile` reject)·`rename` reject 각각에서 `writePrivateFileAtomic`이 reject하고 tmp 잔여가 0건이다. 호출 순서 `mkdir/chmod dir 700 → write tmp 600 → chmod tmp 600 → rename`도 단언한다.
- **AC-8** persist 실패를 주입해도 `PUT /project-roots`와 `DELETE /project-roots`가 200을 반환하고 `logger.warn`이 기록된다. 실패 이후의 쓰기는 정상 반영된다.
- **AC-9** 동시 PUT/DELETE 인터리빙(`Promise.all`로 다수 set/delete 혼합) 완료 후 파일 내용을 파싱한 결과가 최종 메모리 상태(`list`/`get`)와 일치하고, 파일은 유효한 JSON이다.
- **AC-10** `PUT /project-roots`의 p95/p99를 측정 명령·반복 수·환경과 함께 결과에 기록한다. 가능하면 변경 전후를 함께 남긴다.
- **AC-11** `readPairingToken`은 동기 시그니처를 유지하고(`token.test.ts:54`,`:58` 통과), `loadOrCreatePairingToken` 테스트는 await로 통과한다. 토큰 값은 로그·stdout에 출력되지 않는다.

## 9. 가정과 리스크

- **D-01**: 요구 원자 5건을 1개 intent로 묶는다. 근거는 같은 파일과 같은 가드 항목을 개정한다는 점이고, 가드를 분리하면 중간 상태에서 `pnpm lint`가 실패한다. 폐기 대안은 3개 intent로 분리하는 것이다.
- **D-02**: 원자성 순서 tmp → `chmod 0600` → `rename`을 유지한다. 폐기 대안은 `writeFile(..., { mode: 0o600 })` 단일 호출로 축약하는 것인데, umask 영향으로 권한을 보장할 수 없다.
- **D-03**: persist 실패 시 `logger.warn` 후 요청 성공을 유지한다. 폐기 대안은 5xx로 승격하는 것인데, Extension·MCP 계약을 바꾼다.
- **Q-01 확정**: 파일 전체를 전환하고 같은 회차에 allowlist 7→6을 적용한다. 폐기 대안은 쓰기 경로만 먼저 전환하는 것인데, 파일 단위 allowlist라 가드를 제거할 수 없다.
- **Q-02 확정**: `loadOrCreatePairingToken`만 async로 바꾸고 `token.ts`는 allowlist에 잔류한다. 폐기 대안은 `readPairingToken`까지 async로 바꾸는 것인데, CLI·부팅 연쇄 범위가 늘어난다.
- **Q-03 확정**: 단일 Promise 체인 직렬화 큐(last-write-wins)를 쓴다. 폐기 대안 "순서 계약 없음·파일 원자성만 보장"은 235226의 현행이다.
- 가정 A-1: `startDaemon`(`server.ts:153`)과 `runPairCli`(`pair-cli.ts:20`)는 이미 async라서 호출부에 await를 추가해도 외부 시그니처가 바뀌지 않는다.
- 가정 A-2: daemon 공개 export(`index.ts:1-18`)에 대상 모듈이 없으므로 패키지 밖 직접 소비처는 0건이다. 간접 영향은 mcp-server의 harness 기반 테스트 4개뿐이다.
- 리스크 R-1: await 누락 시 항상 truthy가 된다(`removeRuntimeFile`→`readRuntimeFile`, 라우트 `delete`). typecheck(`no-floating-promises` 미설정 가능)만으로는 놓칠 수 있으므로 값 단언 테스트로 보강한다.
- 리스크 R-2: 가드는 라인 단위 정규식이라 별칭이나 개행으로 분리된 호출을 잡지 못한다(235226 R-2와 동일). 이번 변경이 이 한계를 넓히지는 않는다.
- 리스크 R-3: 직렬화 큐 체인에서 `.catch`가 빠지면 첫 실패 이후 모든 persist가 중단된다. AC-8의 "실패 이후 쓰기 정상 반영"으로 검증한다.
- 리스크 R-4: `set`이 persist를 await하면 응답 지연에 파일 I/O 시간이 더해진다(이전에는 동기 블로킹이었다). 이벤트 루프는 블로킹하지 않으며 AC-10으로 관측한다.
- intent 인용 정정(researcher 실측 ±0행 기준): intent의 `runtime-file.ts:62-74`/`:76-88`/`:90-106`/`:30-33`/issues `:66-70`, `verify-invariants.mjs:44-70`·항목 `:54-57`, `verify-invariants.test.mjs:41-53`, `runtime-discovery.ts:78`, `server.ts:38-41` import, "Sync 5+1건"은 각각 `:62-73`/`:76-87`/`:90-105`/`:30-35`/`:67-71`, `:44-64`·`:49-52`, `:41-58`, `:81`, `:36-42`, 9건으로 정정해 본 spec에 인용했다.
- 인계 재독: `경로:라인`은 zAgent-researcher가 ±0행으로 확인한 값을 원문 그대로 옮겼고, `runtime-file.ts` `Sync(` 9건, `verify-invariants.mjs` `:43`·`:49-52`, `verify-invariants.test.mjs` `:41`·`:44`, `project-roots.ts` `:63`·`:74`, `server.ts` `:176`은 작성 시점에 재확인했다.
- 모의 독해: 새 세션이 spec/plan만으로 FsDeps 확장 → runtime-file 전체 async → token/server/pair-cli await → persist 큐·delete async·DELETE 라우트 → 테스트 → `Sync(` 0건 확인 후 allowlist 7→6 → 검증을 추가 조사 없이 실행할 수 있다. 판정: 통과.

| 11범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경` `- 원 요구:` | §1 | §2 | 반영 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 반영 |
| ③ 제안 결과 | `## 요구` 제안 결과·AC 초안 | §4·§8 | §3 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템`·`- 참조:` | §3(정정값) | §2 | 반영 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 반영 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `D-01`~`D-03`·Q-01~Q-03 답변 | §9 | §5 | 반영 |
| ⑦ 범위 밖·전제 | `## 범위` Out·`- 범위 밖·전제:` | §2 | §5 | 반영 |
| ⑧ 용어·표기·선호·기각 접근 | `D-02` 폐기 대안(`mode` 단일 호출) | §6·§7 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 반영(“5+1건” → 9건 정정) |
| ⑩ 미확정·가정 | `## 미해결 질문`(Q-01~03 `[x]`) | §9·§10 | §5 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9(모의 독해) | §3·§6 | 반영 |

## 10. 미해결 질문 (Open questions)

- 없음 (미확인 질문이 없습니다)
- [x] Q-01: `runtime-file.ts`를 파일 전체 전환할지 쓰기 경로만 먼저 전환할지? → 답변: 파일 전체 전환, 같은 회차 allowlist 7→6, `server.ts`·`pair-cli.ts` await 추가 (2026-12-10)
- [x] Q-02: `token.ts`를 같은 회차에 async로 전환할지? → 답변: `loadOrCreatePairingToken`만 async·`server.ts:176` await, `readPairingToken` 동기 유지로 `token.ts` allowlist 잔류 (2026-12-10)
- [x] Q-03: 동시 `PUT`/`DELETE` 순서 계약을 정의할지? → 답변: 매니저 내부 단일 Promise 체인 직렬화 큐, 실행 시점 메모리 스냅샷(last-write-wins), 신규 의존성 없음 (2026-12-10)
