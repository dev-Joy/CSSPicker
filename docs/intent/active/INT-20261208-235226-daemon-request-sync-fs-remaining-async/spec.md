# Spec: 요청 경로 동기 fs 잔여 2건 비동기화 (linux /proc·manual-bindings)

- Intent: [INT-20261208-235226](intent.md) | Status: planned | 작성일: 2026-12-09
- Intent updated_at: 2026-12-09T02:45:00+09:00

## 1. 개요

- 정적 가드 `no-daemon-request-sync-fs`는 `packages/daemon/src`에서 동기 fs 호출을 금지하고, 초기화·CLI·공통 래퍼만 `SYNC_FS_ALLOWLIST` 9건으로 예외 처리한다.
- 남은 9건 중 2건은 실제 요청 경로에서 호출된다.
  - `packages/daemon/src/root/os-adapters/linux.ts`는 `/proc` 기반 cwd 조회에 `readFileSync`·`readdirSync`·`readlinkSync`를 쓰고, 이 어댑터는 `PUT /changes` 파이프라인의 projectRoot 확정(포트→리스너 cwd)에서 호출된다.
  - `packages/daemon/src/root/manual-bindings.ts`는 `existsSync`·`statSync`·`realpathSync`로 디렉터리를 검증하고, 이 검증은 `PUT /project-roots` 요청 핸들러에서 직접 호출된다.
- 두 호출은 이벤트 루프를 블로킹해 요청 지연과 perf 가드 간섭 위험을 만든다. 선행 `INT-20261206-130548`(done) 비동기 전환에서 누락된 잔여 부채이며, `INT-20261206-145500`(done) 결과의 잔여 리스크 ①로 기록되어 있다.
- 목표는 두 파일의 동기 fs 호출을 비동기로 전환하고 호출부를 `await`로 정합화한 뒤, 가드 allowlist를 9→7로 줄이고 회귀 테스트 기대값을 동기화하는 것이다.

## 2. 범위 (In-scope / Out-of-scope)

**포함**

- `packages/daemon/src/fs-deps.ts`의 `FsDeps`에 비동기 `readlink` 추가 및 `AsyncFsDeps`·`nodeFsDeps` 정합화.
- `packages/daemon/src/root/os-adapters/linux.ts`의 `/proc` 스캔·cwd 조회를 비동기로 전환하고, 의존성 타입(`LinuxCwdQueryDeps.fs`)을 비동기 3종 Pick으로 교체.
- 위 타입을 전달하는 `packages/daemon/src/root/os-adapters/index.ts`·`wsl.ts`의 fs Pick 동기화.
- `packages/daemon/src/root/manual-bindings.ts`의 디렉터리 검증·부팅 로드·`set()` 비동기화와 `ManualBindingStore` 인터페이스 갱신.
- 호출부 정합화: `packages/daemon/src/routes/project-roots.ts`(PUT 핸들러), `packages/daemon/src/server.ts`(부팅 배선).
- 테스트 대역·기대값 갱신: `linux.test.ts`(fs mock), `manual-bindings.test.ts`·`project-root-resolver.test.ts`·`change-pipeline.test.ts`(`set`/팩토리 await), `cache/file-content-cache.test.ts`(`AsyncFsDeps` mock), `scripts/verify-invariants.test.mjs`(allowlist 7).
- `scripts/verify-invariants.mjs` `SYNC_FS_ALLOWLIST`에서 두 파일 제거(9→7)와 항목 주석 정리.

**제외**

- 나머지 allowlist 7건(부팅·CLI·래퍼 경로)의 비동기화 — 단 `runtime-file.ts`는 `set()`→`persist()` 경유로 `PUT /project-roots` 요청 경로에서 동기 쓰기가 실행되며(§7), 본 intent 범위 밖 잔여다. `fs-deps.ts`는 전역 공용 어댑터이고, 동기 11종 표면 자체는 다른 부팅 경로 호환을 위해 유지한다.
- `packages/shared` 계약 변경, 신규 의존성 도입, `writePrivateFileAtomic`(`runtime-file.ts`) 구현 변경.
- 경로 위조 방어 로직(`resolveCandidates`·`isWithinRoot`·격리 필터)의 판정 규칙 변경 — 본 건은 호출 방식(async)만 바꾼다.
- 성능 목표치 신설(측정·기록만 수행).

## 3. 영향 시스템 · 모듈 · 데이터

- `packages/daemon/src/root/os-adapters/linux.ts:10`: 의존성 fs 표면이 `Pick<FsDeps, 'readFileSync' | 'readdirSync' | 'readlinkSync'>`로 동기 3종에 고정되어 있다.
- `packages/daemon/src/root/os-adapters/linux.ts:52`: `procScanPid`가 동기 함수이며 `:57` `readFileSync(/proc/net/tcp, tcp6)` · `:71` `readdirSync('/proc')` · `:81` `readdirSync('/proc/<pid>/fd')` · `:87` `readlinkSync(socket inode)`를 호출한다.
- `packages/daemon/src/root/os-adapters/linux.ts:98`: `readProcCwd`가 `:100` `readlinkSync('/proc/<pid>/cwd')`를 호출한다.
- `packages/daemon/src/root/os-adapters/linux.ts:107-124`: `createLinuxCwdQuery`가 `:117`에서 `procScanPid`를 `await` 없이 호출한다.
- `packages/daemon/src/root/os-adapters/index.ts:15`: `CreateCwdQueryOptions.fs`도 동기 3종 Pick이며 `:26-30` `withFs`로 어댑터에 전달한다(linux 선택 `:42-43`).
- `packages/daemon/src/root/os-adapters/wsl.ts:61`: `createWslDaemonCwdQuery` 의존성도 같은 동기 3종 Pick을 선언하고 `:71`에서 linux 어댑터로 넘긴다.
- `packages/daemon/src/fs-deps.ts:16-38`: `FsDeps`에 동기 11종(`:17-31`)과 비동기 5종(`exists`·`stat`·`realpath`·`readFile`·`readdir`, `:33-37`)이 공존한다. 동기 표면 주석(`:32`)은 "요청 경로 전용 비동기"라고 명시한다.
- `packages/daemon/src/fs-deps.ts:41`: `AsyncFsDeps`는 위 비동기 5종 Pick이며, **비동기 `readlink`가 없다**.
- `packages/daemon/src/root/manual-bindings.ts:34-49`: `resolveExistingDirectory`가 동기이며 `:42` `existsSync`·`statSync`, `:45` `realpathSync`를 호출한다(상대경로 거부 `:38`, 실패 시 null).
- `packages/daemon/src/root/manual-bindings.ts:62`: 부팅 로드가 `existsSync`(`:62`)·`readFileSync`(`:64`)로 `~/.csspicker/project-roots.json`을 읽는다.
- `packages/daemon/src/root/manual-bindings.ts:81-86`: `persist()`가 영속을 `writePrivateFileAtomic`(`runtime-file.ts`, allowlist 유지)에 위임한다 — 이 파일 자체의 직접 동기 호출은 없고, 위임 대상 내부는 동기로 남는다(§7).
- `packages/daemon/src/root/manual-bindings.ts:109-125`: `set()`이 `:111` `resolveExistingDirectory` 결과로 바인딩을 만들고 `persist()`·`notify()`를 동기 수행한다.
- `packages/daemon/src/routes/project-roots.ts:32-33`: `PUT /project-roots` 핸들러는 이미 async이며 `:47`에서 `deps.projectRoots.set(...)`을 `await` 없이 호출한다.
- `packages/daemon/src/server.ts:195`: `startDaemon`(async, `:153`) 내부에서 `createManualBindingStore(...)`를 호출한다 — `await` 추가가 시그니처 변경을 요구하지 않는다.
- `packages/daemon/src/server.ts:141`: `createCwdQuery({ …, fs })`로 cwd 조회를 배선한다.
- `packages/daemon/src/pipeline/change-pipeline.ts:33`: `isWithinRoot` 등 path 함수를 값으로 import하지만 fs는 주입 인터페이스(`deps.fs`) 경유이므로 본 변경에서 시그니처 영향이 없다.
- `scripts/verify-invariants.mjs:39-42`: 스캔 대상(`packages/daemon/src`)·제외 접두(`packages/daemon/src/testing/`)·동기 호출 정규식(`*Sync(` 및 `['…Sync']` 대괄호 표기) 정의.
- `scripts/verify-invariants.mjs:44-72`: `SYNC_FS_ALLOWLIST` 9건 — `:65` `packages/daemon/src/root/os-adapters/linux.ts`, `:69` `packages/daemon/src/root/manual-bindings.ts`.
- `scripts/verify-invariants.mjs:191-203`: `findSyncFsViolations`가 `:195`에서 allowlist 파일을 스킵한다.
- `scripts/verify-invariants.test.mjs:41`: 테스트명이 'allowlist 9개 …'이고 `:42-52`에 9개 경로가 하드코딩되어 있으며 `:53-59`에서 각 파일 0건을 단언한다.
- `packages/daemon/src/root/os-adapters/linux.test.ts:11-37`: `readFileSync`/`readdirSync`/`readlinkSync` 형태의 fs mock을 주입한다(비동기 전환 시 mock 시그니처 동반 변경 필요).
- `packages/daemon/src/cache/file-content-cache.test.ts:2`·`:30`: `AsyncFsDeps` 타입을 import해 mock 객체를 구성한다 — Pick 확장 시 `readlink` 누락으로 타입 오류가 난다.
- `packages/daemon/src/root/manual-bindings.test.ts:21`, `packages/daemon/src/root/project-root-resolver.test.ts:25`·`:220`, `packages/daemon/src/pipeline/change-pipeline.test.ts:80`·`:394`·`:850`: 팩토리 호출부. `manual.set(...)` 호출은 `project-root-resolver.test.ts:49`·`:116`·`:136`, `change-pipeline.test.ts:287`·`:336`·`:355`·`:514`.
- 데이터 스키마·공개 HTTP 응답 스키마 변경 없음(동작·응답 형태 불변).

## 4. 기능 요구사항 (FR-n)

- **FR-1**: `FsDeps`에 비동기 `readlink(path): Promise<string>`를 추가하고 `nodeFsDeps`에서 `node:fs/promises`로 구현하며, `AsyncFsDeps` Pick에 포함한다. 동기 11종 표면은 유지한다.
- **FR-2**: `linux.ts`의 `procScanPid`·`readProcCwd`를 async로 전환하고, `LinuxCwdQueryDeps.fs`를 `Pick<FsDeps, 'readFile' | 'readdir' | 'readlink'>`로 교체한다. `createLinuxCwdQuery`는 `:117`에서 `await procScanPid(...)`, `:121`에서 `await readProcCwd(...)`로 정합화한다. `parseProcNetTcpInodes`는 순수 함수로 유지한다.
- **FR-3**: `index.ts`·`wsl.ts`의 fs Pick을 비동기 3종으로 동기화하고, 어댑터 선택·예외 강등(null) 동작은 그대로 유지한다.
- **FR-4**: `manual-bindings.ts`의 `resolveExistingDirectory`를 async로 전환하고(`exists`·`stat`·`realpath`), `ManualBindingStore.set()`이 `Promise<ProjectRootBinding | null>`을 반환하도록 인터페이스를 갱신하며, 부팅 로드(`:61-76`)를 비동기로 바꾸기 위해 `createManualBindingStore`를 async 팩토리로 전환한다.
- **FR-5**: 호출부를 `await`로 정합화한다 — `routes/project-roots.ts:47`, `server.ts:195`.
- **FR-6**: `SYNC_FS_ALLOWLIST`에서 두 파일을 제거(9→7)하고, `scripts/verify-invariants.test.mjs`의 테스트명·기대 목록을 7건으로 동기화한다.
- **FR-7**: 테스트 대역·호출부를 async로 갱신한다 — `linux.test.ts` fs mock, `manual-bindings.test.ts`·`project-root-resolver.test.ts`·`change-pipeline.test.ts`의 팩토리/`set` 호출, `cache/file-content-cache.test.ts`의 `AsyncFsDeps` mock에 `readlink` 추가.

## 5. 비기능 요구사항 (NFR-n)

- **NFR-1 — 주입 경계 유지**: 요청 경로 모듈은 계속 `FsDeps`/`AsyncFsDeps` 주입을 쓰고 `node:fs/promises` 직접 import는 도입하지 않는다(테스트 대역 재사용성 유지).
- **NFR-2 — 동작 보존**: 예외는 기존과 동일하게 null/빈 결과로 강등한다(`ENOENT`·`EACCES`·경합 소멸). `/proc` 스캔 예산(`scanBudgetMs`)과 timeout 의미를 유지한다.
- **NFR-3 — 보안 불변**: 경로 실존 검증·realpath 저장·0600 권한·`127.0.0.1` 바인딩 등 `INT-20261206-011544` 불변식을 유지한다(비동기화는 검증 순서·결과를 바꾸지 않는다).
- **NFR-4 — 관측성**: 동기 호출 제거 후 해당 경로의 p95 지연을 실측해 기록한다(목표치 신설 없음).
- **NFR-5 — 스타일**: UTF-8 No BOM·순수 LF·EOF 개행·2-space, Node 대상 패키지 상대 경로 import에 `.js` 확장자 유지, `enum` 대신 `as const` 유니언.
- **NFR-6 — 계약 무변경**: `packages/shared`·HTTP 요청/응답 스키마·에러 코드는 변경하지 않는다.

## 6. 인터페이스 · 데이터 스키마

- **확정 시그니처(daemon 내부)**

```ts
// packages/daemon/src/fs-deps.ts
export type FsDeps = {
  // … 기존 동기 11종 유지 …
  readlink(path: string): Promise<string>; // 신규
  exists / stat / realpath / readFile / readdir // 기존 비동기 5종 유지
};
export type AsyncFsDeps = Pick<
  FsDeps,
  'exists' | 'stat' | 'realpath' | 'readFile' | 'readdir' | 'readlink'
>;

// packages/daemon/src/root/os-adapters/linux.ts
export type LinuxCwdQueryDeps = {
  readonly execFile: ExecFileFn;
  readonly fs: Pick<FsDeps, 'readFile' | 'readdir' | 'readlink'>;
  readonly timeoutMs?: number;
  readonly scanBudgetMs?: number;
  readonly now?: () => number;
};
const procScanPid = async (deps, port, budgetMs): Promise<number | null>;
export const readProcCwd = async (
  fs: Pick<FsDeps, 'readlink'>,
  pid: number,
): Promise<string | null>;

// packages/daemon/src/root/manual-bindings.ts
export const resolveExistingDirectory = async (
  fs: Pick<FsDeps, 'exists' | 'stat' | 'realpath'>,
  path: string,
): Promise<string | null>;
export type ManualBindingStore = {
  list(): ProjectRootBinding[];
  get(origin: string): ProjectRootBinding | undefined;
  set(origin: string, projectRoot: string): Promise<ProjectRootBinding | null>;
  delete(origin: string): boolean;
  onChange(listener: (originKey: string) => void): () => void;
};
export const createManualBindingStore = (
  options: ManualBindingStoreOptions,
): Promise<ManualBindingStore>; // 부팅 로드 await
```

- **호출부 변경**: `routes/project-roots.ts:47` `const binding = await deps.projectRoots.set(originKey, parsed.data.projectRoot);`, `server.ts:195` `const projectRoots = await createManualBindingStore({ … });`.
- 데이터 스키마·HTTP 응답 형태(`{ binding }`/`400 invalid`)는 변경 없음.
- 가드 계약: allowlist 9→7, 제거 항목의 사유 주석은 남기지 않고(항목 자체 삭제) 스크립트 머리 주석의 "잔여" 목록만 7건에 맞춘다.

## 7. 예외 · 엣지 케이스

- `/proc` 부재·권한 거부(`EACCES`)·프로세스 소멸 경합은 기존과 동일하게 건너뛰고 null로 강등한다. 비동기 전환에서 reject가 새어 나오지 않도록 각 호출을 기존 `try/catch` 위치 그대로 감싼다.
- `/proc/<pid>/fd` 스캔 예산(`scanBudgetMs`, 기본 `OS_QUERY_TIMEOUT_MS`)은 `await` 경계마다 `now()`를 다시 확인해 유지한다.
- `readProcCwd` 결과가 `/`로 시작하지 않으면 null을 반환하는 기존 규칙을 유지한다.
- `project-roots.json`이 손상·스키마 불일치면 경고 후 빈 바인딩으로 기동하는 기존 동작을 유지한다(부팅 실패로 승격 금지).
- 부팅 로드가 async가 되어도 `startDaemon`은 이미 async이므로 기동 순서(런타임 파일 검사 → 토큰 → 바인딩 로드)만 보존하면 된다.
- `set()` 반환 타입이 Promise가 되므로, `null` 검사(`:48`)는 `await` 이후에 수행해야 한다(선행 await 누락 시 항상 truthy가 되어 400 분기가 죽는다).
- `AsyncFsDeps` Pick 확장으로 기존 mock(`cache/file-content-cache.test.ts:30`)이 타입 오류를 내므로 `readlink`를 함께 채운다(미채우면 `pnpm typecheck` Fail).
- 가드 정규식은 `*Sync(`와 `['…Sync']` 대괄호 표기 모두 탐지하므로, 주석에 `readFileSync` 같은 문자열을 남겨도 탐지된다 — 제거 대상 파일에는 해당 표기를 남기지 않는다.
- `writePrivateFileAtomic`은 `runtime-file.ts:38-55`(allowlist 유지)에서 `ensureRuntimeDir`(`mkdirSync`·`chmodSync`)·`writeFileSync`·`chmodSync`·`renameSync`(실패 시 `unlinkSync`)를 동기 실행하며, 영속은 `set()`(`manual-bindings.ts:122`)→`persist()`(`:78-90`) 경유로 호출된다. 따라서 `PUT /project-roots`(`routes/project-roots.ts:47`) **요청 경로에도 동기 쓰기가 그대로 남는다**(본 intent 범위 밖 잔여 — §2 Out-of-scope, 후속 후보).

## 8. 수용 기준 (AC-n)

- **AC-1**: `pnpm lint` Exit 0이며 `node scripts/verify-invariants.mjs`에서 `no-daemon-request-sync-fs` 위반 0건, allowlist 7건.
- **AC-2**: `rg -n '\b\w+Sync\(' packages/daemon/src/root/os-adapters/linux.ts packages/daemon/src/root/manual-bindings.ts` 결과가 0건이다.
- **AC-3**: `pnpm --filter @csspicker/daemon test` Exit 0, `pnpm typecheck` Exit 0.
- **AC-4**: `pnpm test:e2e:core`에서 core 경로 회귀 0건(projectRoot 바인딩·changes 파이프라인 시나리오 포함).
- **AC-5**: `scripts/verify-invariants.test.mjs`의 allowlist 음성 테스트가 7건 기대로 통과한다(테스트명·목록·단언 동기화 포함).
- **AC-6**: 해당 경로(포트→cwd 해석, `PUT /project-roots`)의 p95 지연을 실측해 결과 문서에 기록한다(전후 비교 또는 단일 측정값 + 측정 방법 명시).

## 9. 가정과 리스크

- 가정: 두 파일은 요청/부팅 경로에서 실제 호출된다(선행 intent 분류 계승). 나머지 allowlist 7건은 부팅·CLI·래퍼 경로가 대상이지만, 예외로 `runtime-file.ts`는 `set()`→`persist()` 경유로 `PUT /project-roots` 요청 경로에서 동기 쓰기가 실행되며(§7) 본 범위 밖 잔여다. `fs-deps.ts`는 전역 공용 어댑터다.
- 리스크: `ManualBindingStore.set`이 async가 되면 인터페이스 소비처(라우트·테스트 7곳)가 모두 영향을 받는다. 구현 순서를 `fs-deps` → `linux` → `manual-bindings` → 라우트/서버 → 가드/테스트로 고정해 컴파일 오류 범위를 단계적으로 좁힌다.
- 리스크: `AsyncFsDeps` Pick 확장은 `cache/file-content-cache.test.ts` mock을 즉시 깨뜨린다. FR-7에서 같은 커밋 단위로 처리한다.
- 리스크: 가드는 라인 단위 정규식이므로 변수 별칭·개행 분리 호출은 여전히 미탐이다(spec §9 R-2 한계). allowlist 제거는 "해당 파일에 동기 호출이 없다"는 실측(AC-2)과 함께 판정한다.
- 리스크: 비동기 전환은 처리량을 늘리지 않는다. 목적은 이벤트 루프 블로킹 제거이며 p95 개선 폭은 실측(AC-6)으로만 보고한다.
- 결정: `node:fs/promises` 직접 사용은 주입이 불가한 지점에 한정한다(intent D-03). 본 계획에서는 직접 사용 지점이 없다 — `nodeFsDeps` 내부 구현만 promises를 쓴다.

| # | 맥락 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ① | 원 요구·출처 | `## 배경 · 결정 · 참조` 원 요구(BC-1)·원 요구(항목) | §1 | §2·§3 | 기록 |
| ② | 문제·영향 | `## 문제`, 영향 사용자 및 시스템 | §1·§2 | §5 | 기록 |
| ③ | 제안 결과 | `## 제안 결과`(비동기 전환·allowlist 9→7·AC 초안) | §4·§8 | §3 | 기록 |
| ④ | 영향 시스템·`경로:라인` | 영향 사용자 및 시스템, `- 참조:` 7건 | §3 | §2 | 기록 |
| ⑤ | 제약·금지·불변 | `## 제약`(FsDeps 경계·shared 금지·보안 불변·검증 범위) | §5·§7 | §5 | 기록 |
| ⑥ | 결정 `D-n`·근거·폐기 대안 | `D-01`~`D-03` | §6·§9 | §3·§5 | 기록 |
| ⑦ | 범위 밖·전제 | `- 범위 밖·전제:`(나머지 7건·shared) | §2 | §5 | 기록 |
| ⑧ | 용어·선호·기각 접근 | `D-03`(FsDeps 확장 우선, 직접 promises 한정) | §6·§7 | §5 | 기록 |
| ⑨ | 환경·재현 | `- 환경·재현:`(macOS·pnpm·Node·vitest, 공통 검증 명령) | §5·§7 | §2·§4 | 기록 |
| ⑩ | 미확정·가정 | `## 미해결 질문`(없음), 가드 한계(spec §9 R-2) | §9·§10 | §5 | 기록 |
| ⑪ | 다음 단계·인계 지시 | `- 인계 지시:`(FsDeps 범위 확정 → linux → manual-bindings → allowlist) | §1·§9 | §3·§6 | 기록 |

- 인계 재독: `경로:라인` 30여 건을 원문 그대로 옮겼고, allowlist 9건·`:65`/`:69` 위치, 테스트 기대값 9, `AsyncFsDeps` 부재 항목(`readlink`)을 사실대로 기록했다. 11범주 11/11 대조 완료.
- 재실존: 인용한 `경로:라인`은 작성 시점 실제 파일에서 ±0행 확인했다(`linux.ts` 10·52·57·71·81·87·98·100·107-124·117, `index.ts:15`, `wsl.ts:61`·`:71`, `fs-deps.ts:16-38`·`:41`, `manual-bindings.ts:34-49`·`:62`·`:64`·`:81-86`·`:109-125`, `project-roots.ts:47`, `server.ts:195`·`:141`, `verify-invariants.mjs:44-72`·`:65`·`:69`·`:195`, `verify-invariants.test.mjs:41-52`·`:53-59`, `linux.test.ts:11-37`, `file-content-cache.test.ts:2`·`:30`).
- 모의 독해: 새 세션이 spec/plan만으로 `fs-deps` 비동기 `readlink` 추가 → `linux.ts`/`index.ts`/`wsl.ts` 전환 → `manual-bindings.ts`·라우트·서버 await → allowlist 9→7·테스트 기대값 동기화 순서를 추가 조사 없이 실행 가능 — 판정: 통과.

## 10. 미해결 질문 (Open questions)

- 없음 (미확인 질문이 없습니다)
- [x] `ManualBindingStore.set`을 async로 바꾸지 않고 우회할 수 있는가? → 답변: 우회하지 않는다. `resolveExistingDirectory`가 `exists`/`stat`/`realpath` 비동기 3종을 쓰므로 `set`과 부팅 팩토리가 async가 되어야 하며, 호출부는 `startDaemon`·PUT 핸들러 모두 이미 async다. (2026-12-09)
- [x] `AsyncFsDeps`에 `readlink`를 추가하면 기존 소비처가 깨지는가? → 답변: 프로덕션 소비처는 0건이고 테스트 mock 1곳(`cache/file-content-cache.test.ts:30`)이 깨지므로 FR-7에서 함께 갱신한다. (2026-12-09)
