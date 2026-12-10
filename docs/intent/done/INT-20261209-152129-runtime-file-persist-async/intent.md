---
id: INT-20261209-152129
title: 요청 경로 동기 쓰기 잔존 — runtime-file.ts 영속 쓰기 비동기화
status: done
priority: P2
created: 2026-12-09
updated: 2026-12-10
updated_at: 2026-12-10T19:21:00+09:00
---

# Intent: 요청 경로 동기 쓰기 잔존 — runtime-file.ts 영속 쓰기 비동기화

## 문제 (Problem)

- 선행 `INT-20261208-235226`(done)에서 요청 경로 동기 fs를 9→7로 줄였으나, `persist()` 경유 **`PUT /project-roots` 요청 경로에 동기 쓰기 5종이 남아 있다**.
- 호출 체인(실측): `packages/daemon/src/routes/project-roots.ts:47` `await deps.projectRoots.set(originKey, parsed.data.projectRoot)` → `packages/daemon/src/root/manual-bindings.ts:109-125` `set()` → `:122` `persist()` → `:78-90` `persist()` 본문 → `packages/daemon/src/runtime-file.ts` `writePrivateFileAtomic` → `mkdirSync`(`:32`)·`chmodSync`(`:33`)·`writeFileSync`(`:48`)·`chmodSync`(`:49`)·`renameSync`(`:50`), 실패 시 `unlinkSync`(`:53`).
- `runtime-file.ts`는 정적 가드 `SYNC_FS_ALLOWLIST`(`scripts/verify-invariants.mjs:44-70`) 7건 중 1건(`:54-57`)으로 남아 있고, 주석은 "부팅 runtime.json 로드 및 set() 영속 쓰기(INT-20261206-130548 잔여)"로 정정된 상태다.
- 영향: `PUT /project-roots` 처리 중 이벤트 루프 블로킹(짧지만 원자적 `rename`·`chmod` 포함). 235226 `result.md` "잔여 리스크 ①"로 기록된 부채이며, `INT-20261206-130548`(요청 경로 부하 방어)의 비동기화 목표에서 유일하게 남은 요청 경로 예외다.
- 영향 사용자: SidePanel·MCP로 `projectRoot` 바인딩을 등록하는 사용자(요청 지연 체감), 데몬 p99/perf 가드(`INT-20261206-145500`) 관측 담당자.

## 요구 (Requirements)

- R-01 `writePrivateFileAtomic` 및 `runtime-file.ts`의 동기 쓰기 5종(`mkdirSync`·`chmodSync`·`writeFileSync`·`chmodSync`·`renameSync`)을 `fs/promises` 기반으로 전환한다. **원자성 순서 유지**: tmp 기록 → `chmod 0600` → `rename`.
- R-02 `persist()`·`set()`을 완전 비동기 체인으로 연결한다(현재 `set()`은 `async`지만 `persist()` 내부가 동기이고 `persist()` 반환값을 기다리지 않는다).
- R-03 `runtime-file.ts`를 `SYNC_FS_ALLOWLIST`에서 제거(7→6)하고 가드 회귀 테스트(`scripts/verify-invariants.test.mjs:41-53` 'allowlist 7개 …') 기대값을 동기화한다.
- R-04 같은 파일을 쓰는 다른 소비처의 영향 범위를 **범위 확정 전에** 열거한다(아래 `## 영향 사용자 및 시스템`·`## 범위`·Q-01·Q-02 — 추정으로 범위를 채우지 않는다).
- R-05 실패 시맨틱 동등성과 권한 보존을 검증한다: ① 권한 오류(EACCES/EPERM) ② 디스크 가득(ENOSPC) ③ 동시 `PUT`/`DELETE` 인터리빙 ④ 파일 `0600`·디렉터리 `0700` 보존 ⑤ 실패 시 tmp 잔여 0건.
- 제안 결과(관찰 가능한 변화): `PUT /project-roots` 처리 중 `runtime-file.ts` 동기 fs 호출 0건, `SYNC_FS_ALLOWLIST` 6건, `rg '*Sync\(' packages/daemon/src/runtime-file.ts` 0건.
- AC 초안: ① `pnpm lint` Exit 0(allowlist 6) ② `pnpm --filter @csspicker/daemon test` 회귀 0건 ③ `pnpm test:e2e:core` 회귀 0건 ④ `0600`/`0700` 권한 단언 유지 ⑤ 실패 주입 테스트(권한·ENOSPC·동시 인터리빙) 통과 ⑥ 해당 경로 p95/p99 실측 기록.

## 범위 (Scope)

**In**

- `packages/daemon/src/runtime-file.ts` 쓰기 경로(`ensureRuntimeDir`·`writePrivateFileAtomic`·`writeRuntimeFile`)의 비동기 전환과 `FsDeps`(`packages/daemon/src/fs-deps.ts:16-39`) 비동기 쓰기 표면 추가.
- `packages/daemon/src/root/manual-bindings.ts` `persist()`·`set()`·`delete()`(현재 `delete(origin): boolean` — `:21`, `:126-134`)의 비동기 정합화 및 `packages/daemon/src/routes/project-roots.ts:74` 호출부 정합화.
- `scripts/verify-invariants.mjs` `SYNC_FS_ALLOWLIST` 7→6 및 `scripts/verify-invariants.test.mjs` 기대값 동기화.
- 실패 시맨틱·권한·동시성 회귀 테스트.

**Out**

- `packages/shared` 계약 변경(금지), 신규 의존성 도입(금지), `RuntimeFileSchema` 스키마 변경.
- `packages/mcp-server/src/runtime-discovery.ts`(`:42-53` 자체 경로 계산·`:78` 자체 읽기) 및 `e2e/fixtures/temp-home.ts`(`:28`, `:60`) — 이 파일을 import하지 않는 별도 구현이며 읽기 전용이다.
- 나머지 allowlist 6건(`fs-deps.ts`·`token.ts`·`pair-cli.ts`·`server.ts`·`file-permissions.ts`·`wsl-path-bridge.ts`) 중 이번 전환으로 **불가피하게 연쇄 변경되지 않는** 부분의 자발적 정리.
- 동시 `PUT`/`DELETE` **순서 계약 신설**은 Q-03 확정 전까지 범위 미정(현행 235226 기록: "파일은 항상 원자적·유효하며 동시성 순서 계약은 없음").

## 영향 사용자 및 시스템 (Affected users and systems)

- 사용자: SidePanel·MCP로 데몬에 `projectRoot`를 등록/해제하는 사용자, 데몬 유지보수·perf 가드 담당자.
- 시스템 — 같은 파일(`runtime-file.ts`)을 쓰는 소비처 실측 목록:
  | 소비처 | 호출 지점 | 경로 성격 |
  | :--- | :--- | :--- |
  | `packages/daemon/src/root/manual-bindings.ts` | `:11` import, `:81` `writePrivateFileAtomic`, `:57` `runtimeDirPath` | 요청 경로(`PUT`/`DELETE /project-roots`) |
  | `packages/daemon/src/token.ts` | `:5` import, `:47` `writePrivateFileAtomic`(`loadOrCreatePairingToken`), `:21`/`:24` `existsSync`/`readFileSync`(`readPairingToken`) | 부팅·CLI(페어링) 경로 |
  | `packages/daemon/src/server.ts` | `:38-41` import, `:168` `readRuntimeFile`, `:300` `writeRuntimeFile`, `:308` `runtimeFilePath`, `:331` `removeRuntimeFile` | 부팅·종료 경로 |
  | `packages/daemon/src/pair-cli.ts` | `:3` import, `:24` `readRuntimeFile` | CLI 경로 |
  | 테스트 | `runtime-file.test.ts`, `server.test.ts:70,217,252`, `pair-cli.test.ts:88,106`, `routes/project-roots.test.ts:42`, `root/manual-bindings.test.ts:35,71` | 테스트 |
- 가드 제약(실측): `SYNC_FS_ALLOWLIST`는 **파일 단위 전면 예외**(`scripts/verify-invariants.mjs:187` `if (SYNC_FS_ALLOWLIST.has(rel)) return [];`)이므로 `runtime-file.ts` 항목 제거는 파일 내 **모든** `*Sync(` 제거를 의미한다 — 쓰기 5종뿐 아니라 `readRuntimeFile`(`:79` `existsSync`, `:82` `readFileSync`), `removeRuntimeFile`(`:100` `unlinkSync`), `ensureRuntimeDir`(`:32`·`:33`)까지 포함된다. 따라서 R-03은 R-01보다 넓은 표면을 요구하며, 이 연쇄 범위는 Q-01·Q-02로 확정한다.

## 제약 (Constraints)

- 원자성 불변: tmp(`<fileName>.<pid>.tmp`) → `chmod 0600` → `rename`. `RUNTIME_DIR_MODE = 0o700`(`:12`)·`PRIVATE_FILE_MODE = 0o600`(`:13`) 값 변경 금지.
- `FsDeps`(`packages/daemon/src/fs-deps.ts`) 주입 경계 유지 — 테스트 대역(`manual-bindings.test.ts`·`runtime-file.test.ts`의 부분 `Pick` 대역)이 계속 동작해야 한다.
- 실패 시맨틱 동등성: 현재 `persist()` 실패는 `logger.warn` 후 요청은 성공(200)으로 반환된다(`manual-bindings.ts:78-90`). 이번 전환은 이 동작을 바꾸지 않는다(에러 승격 금지).
- 보안 불변: `runtime.json`에 토큰 미기록, 스키마 검증 실패 시 상세 issues 미노출(`:66-70`), 페어링 토큰 로그·stdout·커밋 비노출.
- `packages/shared` 계약 변경 금지, 신규 의존성 금지, 경로 위조 방어 불변식(`INT-20261206-011544`) 유지.
- 인코딩: UTF-8 No BOM·순수 LF·EOF 개행·2-space, Node 대상 패키지 상대 import `.js` 확장자.
- 검증 명령: `pnpm lint`·`pnpm typecheck`·`pnpm --filter @csspicker/daemon test`·`pnpm test:e2e:core`.

## 배경 · 결정 · 참조 (Context handoff)

- 원 요구: (대화 요청) 선행 `INT-20261208-235226`(done) `result.md` 잔여 리스크 ① — `runtime-file.ts` 영속 쓰기가 `PUT /project-roots` 요청 경로에서 동기 실행되는 부채를 비동기화한다.
- 원 요구(항목): `writePrivateFileAtomic`·`persist()`·`set()` 비동기 체인, `SYNC_FS_ALLOWLIST` 7→6, 소비처 영향 범위 선조사, 실패 시맨틱·`0600` 보존 검증.
- D-01: 요구 원자 5건을 1개 intent(그룹 1/1)로 묶음 — 근거: ③ 영향 경계(같은 파일 `runtime-file.ts`·같은 가드 항목을 개정) + ④ 의존(T-03 가드 제거는 T-01 전환 없이 불가, T-02는 T-01에 의존) / 폐기 대안: 쓰기 경로·가드 제거·소비처 전환을 3개 intent로 분리(가드 항목이 파일 단위라 분리 시 중간 상태에서 `pnpm lint` 실패).
- D-02: 원자성 순서(tmp → `chmod 0600` → `rename`)를 그대로 유지하고 `writeFile` 옵션의 `mode`에만 의존하지 않는다 — 근거: spec §6.4.3·NFR-02 및 기존 `runtime-file.test.ts` 권한 단언 보존 / 폐기 대안: `writeFile(..., { mode: 0o600 })` 단일 호출로 축약(umask 영향으로 권한 보장 불가).
- D-03: `persist()` 실패는 현행과 동일하게 `logger.warn` 후 요청 성공 유지 — 근거: R-05 "실패 시맨틱 동등성" 요구 / 폐기 대안: 실패를 5xx로 승격(Extension·MCP 클라이언트 계약 변경 유발).
- 참조: `packages/daemon/src/routes/project-roots.ts:47` `await deps.projectRoots.set(...)` — 요청 경로 진입점(비동기)
- 참조: `packages/daemon/src/routes/project-roots.ts:74` `deps.projectRoots.delete(originKey)` — 동기 호출, `delete()` 비동기화 시 `await` 필요
- 참조: `packages/daemon/src/root/manual-bindings.ts:20-21` `set(): Promise<...>`·`delete(): boolean` 계약, `:78-90` `persist()`, `:109-125` `set()`, `:126-134` `delete()`
- 참조: `packages/daemon/src/runtime-file.ts:30-33` `ensureRuntimeDir`(`mkdirSync`·`chmodSync`), `:38-60` `writePrivateFileAtomic`(`:48` `writeFileSync`·`:49` `chmodSync`·`:50` `renameSync`·`:53` `unlinkSync`), `:62-74` `writeRuntimeFile`, `:76-88` `readRuntimeFile`(`:79` `existsSync`·`:82` `readFileSync`), `:90-106` `removeRuntimeFile`(`:100` `unlinkSync`)
- 참조: `scripts/verify-invariants.mjs:44-70` `SYNC_FS_ALLOWLIST` 7건(`:54-57` `runtime-file.ts`), `:187` allowlist 통과 처리(파일 단위 전면 예외)
- 참조: `scripts/verify-invariants.test.mjs:41-53` 'allowlist 7개 …' 음성 테스트(기대값 7·목록 7개 하드코딩)
- 참조: `packages/daemon/src/fs-deps.ts:16-39` `FsDeps` 동기·비동기 혼재 표면(`:32` 주석 "요청 경로 전용 비동기 메서드")
- 참조: `docs/intent/done/INT-20261208-235226-daemon-request-sync-fs-remaining-async/result.md` "잔여 리스크 및 후속" ①(원문) 및 "async `set()`의 `await` 창에서 동시 `DELETE`가 끼면 set/DELETE 순서가 역전될 수 있다(… 동시성 순서 계약은 없음)"
- 참조: `docs/intent/done/INT-20261208-235226-daemon-request-sync-fs-remaining-async/intent.md` `## 배경 · 결정 · 참조` 범위 밖·전제에 기록된 `runtime-file.ts` 잔여 명시
- 범위 밖·전제: `packages/mcp-server/src/runtime-discovery.ts`·`e2e/fixtures/temp-home.ts`는 자체 경로·읽기 구현으로 이번 변경 영향 없음. 전제: `SYNC_FS_ALLOWLIST`는 파일 단위 전면 예외이므로 `runtime-file.ts` 제거는 read/remove 경로까지 포함한다(부분 allowlist 불가) — 이 전제가 Q-01·Q-02의 근거다.
- 환경·재현: macOS(darwin)·pnpm 워크스페이스, Node 내장 `node:fs`/`node:fs/promises`·vitest; 재현 `rg -n 'Sync\(' packages/daemon/src/runtime-file.ts`(5+1건), 검증 `pnpm lint`·`pnpm typecheck`·`pnpm --filter @csspicker/daemon test`·`pnpm test:e2e:core`.
- 인계 지시: `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 후 착수 — 첫 행동은 Q-01·Q-02·Q-03 답변으로 전환 표면 확정(쓰기 경로만 vs 파일 전체), 그다음 `runtime-file.ts` 쓰기 5종 전환 → `persist()`/`set()`/`delete()`·route `await` → allowlist 7→6과 가드 테스트 기대값 → 실패·권한·동시성 회귀 테스트 순. 가드 제거 전 `runtime-file.ts` `*Sync(` 0건을 먼저 확인한다.

## 미해결 질문 (Open questions)

- [x] Q-01: `SYNC_FS_ALLOWLIST`가 파일 단위 전면 예외이므로 `runtime-file.ts` 제거는 `readRuntimeFile`(`:79`·`:82`)·`removeRuntimeFile`(`:100`)·`ensureRuntimeDir`(`:32`·`:33`)까지 async화를 강제한다 — 이번 intent에서 파일 전체를 전환할지, 쓰기 경로만 먼저 전환하고 allowlist 제거(7→6)는 read/remove 전환과 함께 후속 intent로 분리할지? → 답변: 파일 전체 전환 — `readRuntimeFile`·`removeRuntimeFile`·`ensureRuntimeDir`까지 `fs/promises`로 전환하고 같은 회차에 allowlist 7→6 완료, `server.ts`·`pair-cli.ts` 호출부 `await` 추가(호출부 모두 기존 async 함수 내부 실측) (2026-12-10)
- [x] Q-02: `token.ts`(`loadOrCreatePairingToken`·`readPairingToken`, `:18-49`)를 같은 회차에 async로 전환할지(부팅·CLI 호출부 연쇄 변경), 아니면 `writePrivateFileAtomic` async 전환 후 `token.ts`는 동기 래퍼를 유지하고 allowlist에 남길지? → 답변: 생성만 async — `loadOrCreatePairingToken`만 async 전환·`server.ts:176` `await`, `readPairingToken`은 동기 유지로 `token.ts`는 allowlist 잔류(토큰 내용·`0600`·로그 비노출 불변) (2026-12-10)
- [x] Q-03: 동시 `PUT`/`DELETE` 순서 계약을 이번에 정의할지(예: 단일 persist 직렬화 큐로 last-write-wins 보장), 아니면 235226과 동일하게 "순서 계약 없음·파일 원자성만 보장"을 유지할지? → 답변: persist 직렬화 큐 — 매니저 내부 단일 Promise 체인으로 쓰기를 순차 실행, 각 쓰기는 실행 시점 메모리 상태 스냅샷(last-write-wins, 파일 항상 유효·최종 메모리 상태와 일치), 신규 의존성 없음 (2026-12-10)

## 태스크 (Tasks)

- [x] T-01 [P2] `packages/daemon/src/runtime-file.ts` 동기 쓰기 5종(`:32`·`:33`·`:48`·`:49`·`:50`)과 실패 정리 `unlinkSync`(`:53`)를 `fs/promises` 기반으로 전환 + `FsDeps`(`fs-deps.ts`)에 비동기 쓰기 표면(`writeFile`·`rename`·`chmod`·`mkdir`·`unlink`) 추가 (2026-12-10)
- [x] T-02 [P2] `manual-bindings.ts` `persist()`(`:78-90`)를 async로 전환해 `set()`(`:109-125`) 체인에 `await` 연결, `delete()`(`:126-134`) 반환 타입 정합화 및 `routes/project-roots.ts:74` 호출부 `await` 반영 (depends: T-01) (2026-12-10)
- [x] T-03 [P2] `scripts/verify-invariants.mjs` `SYNC_FS_ALLOWLIST`에서 `runtime-file.ts` 제거(7→6) + `scripts/verify-invariants.test.mjs:41-53` 기대값·목록 동기화 (depends: T-01) (2026-12-10)
- [x] T-04 [P2] 같은 파일 소비처 연쇄 정합화 — `readRuntimeFile`·`removeRuntimeFile`·`ensureRuntimeDir` 및 `token.ts`·`server.ts`(부팅·종료)·`pair-cli.ts`·관련 테스트, 범위는 Q-01·Q-02 확정 결과를 따른다 (depends: T-01) (2026-12-10)
- [x] T-05 [P2] 실패 시맨틱·권한 회귀 테스트 — EACCES/EPERM·ENOSPC 주입, `0600` 파일·`0700` 디렉터리 보존, 실패 시 tmp 잔여 0건, `persist()` 실패가 요청 성공(200)으로 수렴하는지 (depends: T-02) (2026-12-10)
- [x] T-06 [P2] 동시 `PUT`/`DELETE` 인터리빙 테스트(Q-03 확정 계약 기준) 및 해당 경로 p95/p99 실측·전 패키지 회귀(`pnpm lint`·`pnpm typecheck`·`pnpm --filter @csspicker/daemon test`·`pnpm test:e2e:core`) (depends: T-02, T-05) (2026-12-10)

## 결과 (Result)

- `runtime-file.ts` 전체 `fs/promises` 전환(원자성 순서 유지)·`loadOrCreatePairingToken`만 async·`project-roots` persist 직렬화 큐, `SYNC_FS_ALLOWLIST` 7→6(커밋 `bdb5a08`, 릴리스 `74409f5` v0.1.137, main 머지 2026-12-10).
- 검증: `pnpm lint`·`typecheck`·`test`·`build` Exit 0·`format:check` 통과, shared 160·daemon 519·extension 906·mcp-server 46 통과, `e2e:core` 31/31.
- 정합성 `필수(하드)` ②+④ 2-pass + 재판정 1회 — 1차 `FAIL`(라벨 오참조 교정, 수정 루프 1/3) → 재판정 `PASS`, 2차 반증 `PASS_WITH_NOTES`.
- 상세: [result.md](result.md)
