# Spec: 데몬 요청 경로 부하 방어 — 동기 파일 I/O 비동기화·캐시 및 입력 상한
- Intent: [INT-20261206-130548](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T20:25:18+09:00

## 1. 개요
- **배경 및 문제**: 데몬의 `POST /changes`·`GET /changes/pending`·`POST /changes/claim` 요청 경로에서 동기 fs 호출(`statSync`·`readFileSync`·`existsSync`·`realpathSync`·`readdirSync`, 파일당 최대 5MiB 읽기 + `maskCode` 전체 처리)이 캐시 없이 요청마다 반복된다. 입력 상한이 HTTP 본문 1MiB(`CHANGES_BODY_LIMIT_BYTES`)뿐이라 `items` 수·`changes` 수·`note`·`rawCss`·전체 pending 큐 크기 제한이 없고, `Promise.all`로 전 항목을 동시 처리해 대량 전송·잦은 폴링 시 이벤트 루프가 차단되어 WS·HTTP 응답이 지연될 위험이 있다(코드 분석 기반 추정, 착수 시 실측).
- **원 요구·출처**: 사용자 "내가 성능, 보안,최적화에서 놓친 부분이 더 있을까?" → 점검 결과 "반영해주세요." (출처: 대화 요청, 2026-12-06)
- **목표**:
  1. 데몬 요청 경로의 동기 fs 호출을 비동기화하고, 파일 내용·`maskCode` LRU 캐시(50MiB 총 바이트 + 엔트리 수 상한, 키 `mtimeMs + size + ino`, Single-flight coalescing)와 앵커 검증 결과 LRU 캐시(`(file, mtimeMs, size, ino, location)`)를 도입한다.
  2. `@csspicker/shared` 스키마에 항목·필드 상한(`400`)을 추가하고, 활성(`pending` + `claimed`) 큐 상한(`1000개`, `429`, `INT-20261206-185959` D-02 상호 확정)·`INT-20261206-011544` 현행 구현(루트 밖 항목 저장 + MCP 차단 + 사이드패널 Undo 안내, 커밋 `a864f82`) 유지 기반 `path-outside-project-root` 차단 항목 짧은 TTL(10분) 자동 정리/우선 축출 + `QueueItemRow` 안내 문구 정합(D-04)·전역 in-flight 동시 처리 상한(`429`)을 도입한다.
  3. `ws-hub` 동시 연결 상한·`client.bufferedAmount` 백프레셔 `terminate()`·주기적 `ping/pong` 하트비트, `pair-code.ts` `crypto.timingSafeEqual`·연속 실패 폐기(Origin/Host 검증 통과 요청 한정 계상, D-03), `path-candidates.ts` `readdir` 엔트리/깊이 상한을 적용한다.
- **착수 전제 및 인계 지시**: `INT-20261206-011544`(P1, projectRoot 경로 위조 방어)은 `done/` 완료(커밋 `a864f82`) 확인되어 착수 가능하다. 착수 직후 부하 재현 테스트로 기준 지연을 실측한 뒤 `core-contract` spec §6 갱신 → `packages/shared` → `packages/daemon` → `packages/extension`(`400`/`429` 처리 및 `QueueItemRow` TTL 안내 문구 정합)·`packages/mcp-server` 순으로 구현한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 데몬 요청 경로 동기 fs 호출의 비동기화(`packages/daemon/src/fs-deps.ts` 및 파이프라인·앵커·경로·루트·격리 필터 전반) 및 `FsStatsLike`에 `mtimeMs`·`ino` 추가.
- 파일 내용 및 `maskCode` 결과 LRU 캐시(엔트리 수 + 총 바이트 50MiB 상한, 키 `mtimeMs + size + ino`, Single-flight in-flight `Promise` 공유) 및 앵커 검증 결과 LRU 캐시(`(file, mtimeMs, size, ino, location)`).
- 공유 계약 갱신(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선행 갱신 후 `packages/shared` 반영): `items`·`changes`·`note`·`rawCss` 스키마 상한(`400`), `429` 에러 스키마, 상한 상수 `@csspicker/shared` 단일 Export(`INT-20261206-005538`의 `STYLE_REQUEST_MAX_LENGTH = 500`과 상수 배치 및 `400` vs `429` 분류 통일).
- pending 큐 상한(활성 `pending` + `claimed` 합산 1000개, 초과 시 `429`, `INT-20261206-185959` D-02 상호 확정) 및 `INT-20261206-011544` 현행 구현(루트 밖 항목 저장 + MCP 차단 + 사이드패널 Undo 안내, 커밋 `a864f82`) 유지 기반 `path-outside-project-root` 차단 항목의 짧은 TTL(10분) 자동 정리·큐 상한 도달 시 우선 축출(evict) 단독 구현 및 `QueueItemRow` 안내 문구 정합(D-03·D-04).
- 단일 요청 내 `Promise.all` 동시성 제한 + 데몬 전역 in-flight 동시 처리 상한(초과 시 `429`).
- `ws-hub` 동시 연결 수 상한, `broadcast` 시 `client.bufferedAmount` 초과 연결 `terminate()`, 좀비 연결 회수용 주기적 `ping/pong` 하트비트.
- `pair-code.ts` `crypto.timingSafeEqual`(`token.ts` `tokensEqual` 재사용) 적용 및 연속 실패 상한(5회 실패 시 활성 코드 즉시 폐기, 실패 카운트는 Origin/Host 검증 통과 요청에만 계상 — D-03).
- `path-candidates.ts` `readdir` 스캔 시 엔트리 수·재귀 깊이 상한 강제.
- `packages/extension`·`packages/mcp-server`의 `400`/`429` 에러 응답 처리 파급 반영(재시도 여부·안내 표시 정의, D-03) 및 `QueueItemRow.tsx`의 `path-outside-project-root` TTL 자동 정리 안내 문구 정합(D-04).
- 부하 재현 테스트(1MiB 내 소형 항목 다수 POST, pending 폴링 반복, 동시 요청·WS 연결 초과) 작성 및 개선 전후 지연 실측 비교.

### Out-of-scope
- 소스맵 캐시(`packages/daemon/src/sourcemap/sourcemap-resolver.ts:126-129`, `:188`, `:194-209`: 60s TTL·200개·Single-flight) — 이미 보호되어 있으며 변경하지 않는다.
- 종결 항목 1시간 정리(`packages/daemon/src/change-store.ts:295-296`, `packages/shared/src/constants.ts:17` `TERMINAL_RETENTION_MS = 3_600_000`) — 이미 보호되어 있으며 변경하지 않는다.
- `projectRoot` 경로 위조 차단 로직 자체 구현(`INT-20261206-011544` 범위; 본 명세는 해당 차단 항목의 TTL·우선 축출만 연계한다).
- 메모 단독 전송 `styleRequest` 기능 구현(`INT-20261206-005538` 범위; 본 명세는 상수 배치 및 `400`/`429` 에러 분류 통일만 보장한다).

## 3. 영향 시스템 · 모듈 · 데이터
| 영역 | 파일 경로 및 확인 라인 | 현재 상태 (확인 사실) | 변경 내용 |
| :--- | :--- | :--- | :--- |
| 계약 문서 (SSOT) | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 (§6.1, §6.4, §6.4.3, §6.4.4, §6.4.5, §6.5, §6.6) | `§6` 공유 계약·`/pair`·HTTP 표(`400` zod 오류 §6.4.4)·WS `/ws`·MCP·경로/앵커 규격 정의(`429` 미정의) | `items`/`changes`/`note`/`rawCss` 상한, `429` 응답 스키마, `/pair` 연속 실패 폐기(Origin/Host 통과 요청 한정), WS 상한·하트비트 규격 선행 반영 |
| Shared 상수·스키마 | `packages/shared/src/constants.ts:17`, `:21`<br>`packages/shared/src/index.ts:1-24`<br>`packages/shared/src/schemas/http.ts:24-39`, `:25`, `:112-120`<br>`packages/shared/src/schemas/pending-change.ts:15-33`, `:26-28`<br>`packages/shared/src/schemas/mcp.ts:23-33` | `TERMINAL_RETENTION_MS = 3_600_000` (`:17`), `ANCHOR_MAX_FILE_BYTES = 5 * 1024 * 1024` (`:21`). `items`·`changes`·`rawCss`·`note` `.max` 없음. `429` 에러 스키마 없음. | 상한 상수 단일 Export 추가, `PostChangesRequestSchema`/`PendingChangeBaseSchema` `.max` 추가, `TooManyRequestsErrorSchema` 추가 |
| Daemon FS 추상화 | `packages/daemon/src/fs-deps.ts:4-9`, `:11-27`, `:29-43`, `:30-42` | `FsStatsLike`에 `mtimeMs`·`ino` 미포함. `FsDeps` 11개 전부 동기 메서드 | `FsStatsLike`에 `mtimeMs`·`ino` 추가, 요청 경로용 비동기 fs 메서드(`readFile`·`stat`·`realpath`·`readdir`·`access`) 추가 |
| Daemon 캐시 (신규) | `packages/daemon/src/cache/` (신규 모듈) | 파일 내용·`maskCode`·앵커 결과 캐시 없음 | 파일 내용+`maskCode` 50MiB LRU + Single-flight 캐시 및 앵커 검증 결과 LRU 캐시 구현 |
| Daemon 파이프라인 | `packages/daemon/src/pipeline/change-pipeline.ts:38-41`, `:56`, `:177-202`, `:195-196`, `:352-431`, `:461-479` | `judgeProtection` `existsSync`/`realpathSync` 동기 호출, `AnchorVerifier` 동기 함수 | 비동기 `PipelineFs`·비동기 `AnchorVerifier`·비동기 `resolveLocations`/`judgeProtection` 전환 |
| Daemon 앵커·정의 | `packages/daemon/src/anchor/code-anchor-verifier.ts:24`, `:823-866`, `:832-835`, `:843`, `:872-983`, `:986-989`<br>`packages/daemon/src/anchor/definition-location-resolver.ts:117-140`, `:129-132`, `:136`, `:146-174` | 매 호출 `statSync`→`readFileSync`→`maskCode`, 캐시 없음 | 비동기화 + 파일 내용/`maskCode` 캐시(Single-flight) 연동 + 앵커 검증 결과 캐시 연동 |
| Daemon 경로·루트 | `packages/daemon/src/path/path-candidates.ts:66`, `:76-120`, `:83-84`, `:97-111`, `:101`, `:122-132`, `:124-127`, `:140-170`, `:150`<br>`packages/daemon/src/root/workspace-root.ts:8`, `:16`, `:36`, `:46-84`, `:58-68`<br>`packages/daemon/src/root/project-root-resolver.ts:18-21`, `:70-83`, `:75-79`, `:93`, `:114-132`, `:120-123`, `:138-153` | 동기 `statSync`/`existsSync`/`readFileSync`/`readdirSync`/`realpathSync`, `readdirSync` 엔트리 수 상한 없음 | 비동기 fs 전환 및 `path-candidates.ts` `readdir` 엔트리 수·재귀 깊이 상한 강제 |
| Daemon 격리 필터 | `packages/daemon/src/isolation/workspace-isolation-filter.ts:21-24`, `:60-80`, `:72-76`, `:83-125`, `:100`, `:105-111`, `:129-159` | 동기 `apply`, 매 조회마다 `resolveCandidates` + `verify` 재실행 | 비동기 `apply` 전환 + 앵커 검증 결과 캐시 적용 |
| Daemon 라우트·스토어·서버 | `packages/daemon/src/routes/changes.ts:40`, `:43`, `:46`, `:47`, `:55`, `:64`, `:92`<br>`packages/daemon/src/http/json.ts:7`, `:28-71`, `:42-45`<br>`packages/daemon/src/change-store.ts:90`, `:118-125`, `:284-302`, `:295-297`<br>`packages/daemon/src/server.ts:268-271`, `:301-305` | `Promise.all` 무제한 동시 실행, 전역 in-flight 제한·`429` 없음, `store.add` 큐 상한 없음 | 요청당 동시성 제한 + 전역 in-flight 상한(`429`), 큐 상한 1000개(`429`) + `path-outside-project-root` 10분 TTL/우선 축출 |
| Daemon WS·페어링 | `packages/daemon/src/ws-hub.ts:1-104`, `:25-30`, `:46-81`, `:86-93`, `:95-102`<br>`packages/daemon/src/pair-code.ts:1-51`, `:44`<br>`packages/daemon/src/token.ts:49-59`<br>`packages/daemon/src/routes/pair.ts:1-45`, `:15-30`, `:23` | WS 연결 상한·`bufferedAmount` 체크·`ping/pong` 없음. `pair-code.ts:44` `active.code !== code` 일반 비교·연속 실패 폐기 없음 | WS 연결 상한(`429`)·`bufferedAmount` `terminate()`·`ping/pong` 하트비트, `tokensEqual`(`timingSafeEqual`) 재사용 + Origin/Host 검증 통과 요청 한정 5회 연속 실패 시 코드 폐기 |
| Extension | `packages/extension/lib/daemon-client/daemon-fetch.ts:35-39`, `:65-116`, `:100-102`<br>`packages/extension/lib/background/message-router.ts:116-135`<br>`packages/extension/lib/edit-store/daemon-adapter.ts:87-109`, `:99-102`<br>`packages/extension/lib/edit-store/batch.ts:12-45`, `:56-98`<br>`packages/extension/entrypoints/sidepanel/App.tsx:249-264`, `:945-958`<br>`packages/extension/components/QueueItemRow.tsx` | `!response.ok` 시 JSON 본문 미읽음, `429`를 `network` 연결 오류로 오분류. `QueueItemRow`는 `path-outside-project-root` 차단 항목에 "Undo로 정리" 안내 표시(커밋 `a864f82`) | `400`/`429` 에러 본문(`issues`·`reason`·`retryAfterMs`) 파싱 및 `429` 전용 과부하/큐 초과 안내 분기(자동 재시도 없음), `QueueItemRow` 안내 문구를 10분 TTL 자동 정리와 일치하도록 정합 |
| MCP Server | `packages/mcp-server/src/daemon-client.ts:148-196`, `:210-241`, `:221-223`, `:244-273`<br>`packages/mcp-server/src/tools.ts:40-51` | `400`/`429`를 일반 `DaemonRequestError`로 전파 | `429` 응답의 `reason`·`retryAfterMs`를 명확히 포함한 에러 메시지/구조화 오류 전파 |

## 4. 기능 요구사항 (FR-n)
- **FR-01 (요청 경로 fs 비동기화)**: `POST /changes`·`GET /changes/pending`·`POST /changes/claim` 요청 처리 경로에서 호출되는 모든 fs 연산(`change-pipeline.ts`, `code-anchor-verifier.ts`, `definition-location-resolver.ts`, `path-candidates.ts`, `workspace-root.ts`, `project-root-resolver.ts`, `workspace-isolation-filter.ts`)을 `fs/promises` 기반 비동기 메서드로 전환한다. `FsStatsLike`에 `mtimeMs: number`와 `ino: number`를 추가한다(기존 시작/종료 시점의 비요청 경로 동기 메서드는 호환 유지).
- **FR-02 (파일 내용·`maskCode` LRU 캐시 및 Single-flight)**: `code-anchor-verifier.ts`와 `definition-location-resolver.ts`가 공유하는 비동기 파일 스캔 캐시를 도입한다.
  - 캐시 키는 `(realpath, mtimeMs, size, ino)` 조합을 사용해 atomic rename 및 동일 크기/시각 교체 시 스테일을 차단한다.
  - `stat` 선확인 후 `size > ANCHOR_MAX_FILE_BYTES`(5MiB)이면 읽지 않고 즉시 `{ kind: 'unreadable', reason: 'file-too-large' }`를 반환한다.
  - 캐시 용량은 엔트리 수 상한(`256`)과 총 바이트 상한(`50 MiB`, 원본 텍스트 + 마스크 텍스트 UTF-8 바이트 합산) 이중 LRU로 제한하며, 초과 시 LRU 순으로 축출한다.
  - 동일 키에 대한 동시 요청이 겹칠 때 진행 중인 파일 읽기 + `maskCode` `Promise`를 공유(Single-flight / in-flight coalescing)해 캐시 스탬피드(Thundering Herd)를 방지한다.
- **FR-03 (앵커 검증 결과 LRU 캐시)**: `code-anchor-verifier.ts` 및 `workspace-isolation-filter.ts`의 `crossConfirm` 경로에 앵커 검증 결과 LRU 캐시를 도입한다. 캐시 키는 `(realpath, mtimeMs, size, ino, locationKey)` 조합이며, 엔트리 상한(`1024`) 초과 시 LRU 축출한다. 파일 메타(`mtimeMs`/`size`/`ino`)가 변경되면 자연 무효화된다.
- **FR-04 (공유 스키마 입력 상한 및 `400` 거부)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 선행 갱신한 뒤 `@csspicker/shared`에 다음 입력 상한을 강제한다(초과 시 `400 { error: 'invalid-request', issues }`).
  - `PostChangesRequestSchema.items`: 최대 `100`개 (`MAX_ITEMS_PER_REQUEST`)
  - `PendingChangeBaseSchema.changes`: 최대 `100`개 (`MAX_CHANGES_PER_ITEM`)
  - `PendingChangeBaseSchema.note`: 최대 `65_536`자 (64KB 기준, `MAX_NOTE_LENGTH`)
  - `PendingChangeBaseSchema.rawCss`: 최대 `65_536`자 (64KB 기준, `MAX_RAW_CSS_LENGTH`)
  - 본문 1MiB(`CHANGES_BODY_LIMIT_BYTES = 1024 * 1024`)가 전체 요청 합산의 최종 캡(cap) 역할을 유지하며, `INT-20261206-005538`의 `STYLE_REQUEST_MAX_LENGTH = 500`과 동일하게 `@csspicker/shared` 단일 Export 및 `400`(스키마) vs `429`(큐·동시성) 분류를 통일한다.
- **FR-05 (pending 큐 상한 `429` 및 `path-outside-project-root` TTL·우선 축출, D-03·D-04)**:
  - `ChangeStore`의 활성(`pending` + `claimed`, `INT-20261206-185959` D-02 상호 확정) 항목 총 상한을 `1000`개(`MAX_PENDING_QUEUE_SIZE`)로 제한한다.
  - `INT-20261206-011544`의 현행 구현(루트 밖 경로 항목 저장 + MCP 차단 + 사이드패널 Undo 안내, 커밋 `a864f82`)을 유지하면서, `path-outside-project-root` 차단 항목은 일반 종결 보존(1시간)과 별도로 **짧은 TTL(`10분 = 600_000ms`)** 경과 시 `sweep()`에서 자동 정리한다(단독 구현 소유: 본 intent, D-04).
  - `store.add(changes)` 호출 시 활성 항목 수가 상한(`1000`)을 초과할 경우, 먼저 스토어 내 `path-outside-project-root` 차단 항목을 오래된 순(FIFO)으로 우선 축출(evict)한다. 우선 축출 후에도 신규 배치를 수용할 수 없으면 배치 전체를 거부하고 `429 { error: 'too-many-requests', reason: 'queue-full', retryAfterMs }`를 반환한다(부분 삽입 금지, 원자적 거부).
- **FR-06 (단일 요청 동시성 제한 및 전역 in-flight 상한)**:
  - `POST /changes` 내 항목 처리 시 무제한 `Promise.all`을 제거하고 요청당 동시 처리 수(`PIPELINE_ITEM_CONCURRENCY = 8`)로 제한한다.
  - 데몬 전역 in-flight 요청 슬롯(`MAX_GLOBAL_INFLIGHT_REQUESTS = 16`, 대상: `POST /changes`·`GET /changes/pending`·`POST /changes/claim`)을 도입하고, 슬롯 소진 시 즉시 `429 { error: 'too-many-requests', reason: 'concurrency-limit', retryAfterMs }`와 `Retry-After` 헤더를 반환한다.
- **FR-07 (`ws-hub` 연결 상한·백프레셔·하트비트)**:
  - 동시 WS 클라이언트 연결 수를 `MAX_WS_CONNECTIONS = 32`로 제한한다. 초과 시 `rejectUpgrade`가 `429 Too Many Requests`로 업그레이드를 거절한다.
  - `broadcast` 전송 시 각 클라이언트의 `client.bufferedAmount > WS_MAX_BUFFERED_BYTES`(1MiB)이면 전송을 중단하고 즉시 `client.terminate()` 후 연결 목록에서 제거한다.
  - `WS_HEARTBEAT_INTERVAL_MS = 30_000`(30초) 주기로 `ping()`을 전송하고 다음 주기까지 `pong` 미응답인 좀비 연결을 `terminate()`한다(`close()` 시 타이머 해제).
- **FR-08 (`pair-code.ts` 타이밍·브루트포스 방어, D-03)**:
  - `packages/daemon/src/pair-code.ts`의 코드 비교를 `packages/daemon/src/token.ts:49-59`의 `tokensEqual`(`crypto.timingSafeEqual` 기반) 재사용으로 교체한다.
  - 활성 코드당 연속 실패 횟수를 추적해 `PAIR_CODE_MAX_FAILURES = 5`회 실패 도달 시 활성 코드를 즉시 폐기(`active = undefined`)한다. 악성 페이지가 잘못된 코드를 반복 전송해 정상 페어링을 방해하는 DoS를 막기 위해, **실패 카운트는 `routes/pair.ts`의 Origin/Host 검증을 통과한 요청에만 계상**한다(Origin/Host 검증 실패 요청은 `403`으로 선차단되어 실패 카운트를 올리지 않는다). 실패 응답은 기존 `401 { error: 'invalid-pair-code' }` 계약을 유지하고, 성공 검증 시 실패 카운터를 초기화한다.
- **FR-09 (`path-candidates.ts` `readdir` 상한 강제)**:
  - `readWorkspacePackageDirs`의 `readdir` 결과 순회 시 디렉터리당 엔트리 수 상한(`MAX_WORKSPACE_DIR_ENTRIES = 256`)과 재귀 깊이 상한(`MAX_WORKSPACE_SCAN_DEPTH = 1`)을 명시적으로 강제해 대형 디렉터리 폭주를 방지한다.
- **FR-10 (`extension`·`mcp-server` 400/429 에러 처리 및 `QueueItemRow` TTL 안내 정합, D-03·D-04)**:
  - `packages/extension`: `daemon-fetch.ts`가 `!response.ok`일 때 JSON 에러 본문을 안전 파싱해 `data`로 전달하고, `daemon-adapter.ts`·`batch.ts`·`App.tsx`에서 `429`를 `network` 연결 오류가 아닌 전용 과부하/큐 초과 상태(`rate_limited`)로 분기해 자동 재시도(지수 백오프) 없이 로컬 draft를 유지한 채 사용자에게 재시도 안내를 표시한다(`400`은 `issues` 요약 정상 표시).
  - `packages/extension/components/QueueItemRow.tsx`: `path-outside-project-root` 차단 항목의 기존 "Undo로 정리" 안내 문구가 10분 TTL 자동 정리 동작과 불일치하지 않도록 정합한다(예: Undo로 즉시 정리하거나 10분 후 자동 정리됨을 명시).
  - `packages/mcp-server`: `daemon-client.ts`가 `429` 응답의 `reason`·`retryAfterMs`를 파싱해 자동 재시도 없이 명확한 오류 메시지로 전파하고 `401` 재시도 경로와 분리 유지한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (성능·응답 지연 측정 및 개선)**:
  - 착수 시 부하 재현 테스트(① 1MiB 내 소형 항목 100건 POST, ② 50~100KB 파일 대상 `GET /changes/pending` 연속 폴링, ③ 동시 요청·WS 연결 초과)로 개선 전 기준(baseline) p50/p95 지연과 이벤트 루프 차단 시간을 실측 기록한다.
  - 구현 후 동일 조건에서 캐시 히트 시 `GET /changes/pending` 폴링 지연 및 `POST /changes` 동시 부하 시 이벤트 루프 응답성(헬스체크·WS ping 응답 지연)이 개선 전 대비 유의미하게 감소했음을 수치로 입증한다.
- **NFR-02 (메모리 상한)**: 파일 내용/`maskCode` 캐시 총 바이트 ≤ 50MiB, 엔트리 수 ≤ 256; 앵커 결과 캐시 ≤ 1024; 활성 pending 큐 ≤ 1000; WS 동시 연결 ≤ 32 및 연결당 송신 버퍼 ≤ 1MiB.
- **NFR-03 (보안 불변 규칙)**: `AGENTS.md §4.6`을 준수한다(페어링 토큰·코드는 로그·stdout·커밋에 절대 노출 금지, `~/.csspicker/runtime.json` 권한 `0600`, 데몬 `127.0.0.1` 바인딩 유지).
- **NFR-04 (하위 호환·회귀 금지)**: 기존 정상 단건/일괄 전송(`items ≤ 100`, `note/rawCss ≤ 64KB`), `GET /changes/pending`, `POST /changes/claim`, `400`/`401`/`403` 응답 계약의 회귀 0건을 보장한다.
- **NFR-05 (패키지 경계·TS·인코딩 규약)**: `AGENTS.md §2, §4.1~§4.7`을 준수한다(`packages/shared`는 `zod` 외 런타임 의존성 0, `extension`은 Node 내장 모듈 import 금지, `as const` 유니언·`import type`·`NodeNext` `.js` 확장자, UTF-8 No BOM·순수 LF).

## 6. 인터페이스 · 데이터 스키마
> 아래 항목은 `intent.md` 미해결 질문 답변("spec에서 권장 초안 확정 — 넉넉한 기본값 상수로 두고 실사용 후 조정, 최종 수치는 spec §6에서 확정")에 따라 **확정(Final)** 규격으로 정의한다.

### 6.1 공유 상수 (`packages/shared/src/constants.ts`, 단일 Export — 확정)
| 상수명 | 확정 값 | 용도 및 적용 위치 |
| :--- | :--- | :--- |
| `MAX_ITEMS_PER_REQUEST` | `100` | `PostChangesRequestSchema.items` `.max()` (`400`) |
| `MAX_CHANGES_PER_ITEM` | `100` | `PendingChangeBaseSchema.changes` `.max()` (`400`) |
| `MAX_NOTE_LENGTH` | `65_536` | `PendingChangeBaseSchema.note` `.max()` (64KB 기준, `400`) |
| `MAX_RAW_CSS_LENGTH` | `65_536` | `PendingChangeBaseSchema.rawCss` `.max()` (64KB 기준, `400`) |
| `MAX_PENDING_QUEUE_SIZE` | `1_000` | `ChangeStore` 활성(`pending`+`claimed`) 큐 상한 (`429`) |
| `OUTSIDE_ROOT_TTL_MS` | `600_000` | `path-outside-project-root` 차단 항목 자동 정리 TTL (10분) |
| `ANCHOR_MAX_FILE_BYTES` | `5 * 1024 * 1024` | 기존 유지(`packages/shared/src/constants.ts:21`) |
| `TERMINAL_RETENTION_MS` | `3_600_000` | 기존 유지(`packages/shared/src/constants.ts:17`) |

- 정합성 참고: `INT-20261206-005538`의 `STYLE_REQUEST_MAX_LENGTH = 500` 역시 `packages/shared/src/constants.ts` 단일 Export에 배치되며, 본문 전체 합산은 기존 `CHANGES_BODY_LIMIT_BYTES = 1024 * 1024` (`packages/daemon/src/http/json.ts:7`)가 최종 캡 역할을 한다.

### 6.2 HTTP · Zod 계약 (`packages/shared/src/schemas/http.ts`, `pending-change.ts`, `core-contract` spec §6 선행 갱신 — 확정)
- **스키마 상한 (`400 invalid-request`)**:
  ```ts
  // packages/shared/src/schemas/http.ts
  items: z.array(PendingChangeDraftInputSchema).max(MAX_ITEMS_PER_REQUEST)

  // packages/shared/src/schemas/pending-change.ts
  changes: z.array(CssDeclarationDiffSchema).max(MAX_CHANGES_PER_ITEM),
  rawCss: z.string().max(MAX_RAW_CSS_LENGTH).optional(),
  note: z.string().max(MAX_NOTE_LENGTH).optional(),
  ```
- **과부하·큐 초과 응답 (`429 Too Many Requests`)**:
  ```ts
  export const TOO_MANY_REQUESTS_REASONS = ['queue-full', 'concurrency-limit'] as const;
  export type TooManyRequestsReason = (typeof TOO_MANY_REQUESTS_REASONS)[number];

  export const TooManyRequestsErrorSchema = z.object({
    error: z.literal('too-many-requests'),
    reason: z.enum(TOO_MANY_REQUESTS_REASONS),
    retryAfterMs: z.number().int().positive(),
  });
  export type TooManyRequestsError = z.infer<typeof TooManyRequestsErrorSchema>;
  ```
  - HTTP 응답 헤더: `Retry-After: <Math.ceil(retryAfterMs / 1000)>` 포함.
  - 기본 `retryAfterMs`: `concurrency-limit` = `1_000`ms, `queue-full` = `5_000`ms.
- **`GET /pair?code=` 응답**: 기존 `401 { error: 'invalid-pair-code' }` 유지(Origin/Host 검증 통과 요청 한정 연속 실패 5회 도달 시 활성 코드 즉시 폐기, 에러 본문으로 실패 잔여 횟수를 노출하지 않음; 기존 6자리 코드 UX 호환을 유지하되 코드 길이/엔트로피 상향은 추후 상수 조정 가능하도록 설계).
- **WS `/ws` 업그레이드 거절**: `rejectUpgrade` 허용 상태 코드에 `429` 추가 (`401 | 403 | 404 | 429`).

### 6.3 데몬 내부 상수 및 인터페이스 (`packages/daemon/src/`, 확정)
| 상수/옵션 | 확정 기본값 | 용도 |
| :--- | :--- | :--- |
| `FILE_CACHE_MAX_ENTRIES` | `256` | 파일 내용·`maskCode` LRU 최대 엔트리 수 |
| `FILE_CACHE_MAX_BYTES` | `50 * 1024 * 1024` (50MiB) | 파일 내용·`maskCode` LRU 총 바이트 상한 |
| `ANCHOR_CACHE_MAX_ENTRIES` | `1_024` | 앵커 검증 결과 LRU 최대 엔트리 수 |
| `PIPELINE_ITEM_CONCURRENCY` | `8` | 단일 `POST /changes` 내 동시 파이프라인 처리 수 |
| `MAX_GLOBAL_INFLIGHT_REQUESTS` | `16` | 데몬 전역 in-flight 요청 상한(`POST /changes`·`GET /changes/pending`·`POST /changes/claim`) |
| `MAX_WS_CONNECTIONS` | `32` | `ws-hub` 동시 WS 클라이언트 수 상한 |
| `WS_MAX_BUFFERED_BYTES` | `1024 * 1024` (1MiB) | `broadcast` 시 `client.bufferedAmount` 강제 종료 임계치 |
| `WS_HEARTBEAT_INTERVAL_MS` | `30_000` (30초) | `ws-hub` `ping/pong` 하트비트 주기 |
| `PAIR_CODE_MAX_FAILURES` | `5` | 페어링 코드 연속 실패 폐기 상한 |
| `MAX_WORKSPACE_DIR_ENTRIES` | `256` | `path-candidates.ts` `readdir` 디렉터리당 최대 엔트리 수 |
| `MAX_WORKSPACE_SCAN_DEPTH` | `1` | `path-candidates.ts` 워크스페이스 글롭 최대 탐색 깊이 |

- **`FsStatsLike` 확장 (`packages/daemon/src/fs-deps.ts`)**:
  ```ts
  export interface FsStatsLike {
    readonly size: number;
    readonly mode: number;
    readonly mtimeMs: number;
    readonly ino: number;
    isFile(): boolean;
    isDirectory(): boolean;
  }
  ```
- **`FsDeps` 비동기 메서드 추가 (`packages/daemon/src/fs-deps.ts`)**:
  - `exists(path: string): Promise<boolean>` (`fs.promises.access` 기반)
  - `stat(path: string): Promise<FsStatsLike>`
  - `realpath(path: string): Promise<string>`
  - `readFile(path: string, encoding: 'utf8'): Promise<string>`
  - `readdir(path: string): Promise<string[]>`
- **캐시 키 규격**:
  - 파일 내용·`maskCode` 캐시 키: `${realpath}\0${stat.mtimeMs}\0${stat.size}\0${stat.ino}`
  - 앵커 검증 결과 캐시 키: `${realpath}\0${stat.mtimeMs}\0${stat.size}\0${stat.ino}\0${locationKey}` (`locationKey`는 `line:column:componentName:sourceTag` 등 검증 입력 결정 요소 직렬화)

### 6.4 Extension · MCP Server 429 처리 및 `QueueItemRow` TTL 안내 계약 (확정)
- **Extension**:
  - `daemon-fetch.ts`: `!response.ok` 응답에서 `Content-Type`이 JSON이면 본문을 `try/catch`로 파싱해 `{ kind: 'error', status: response.status, data }`로 반환.
  - `daemon-adapter.ts` / `batch.ts`: `status === 429` → `{ kind: 'rate_limited', reason, retryAfterMs }` 분기 추가(`network`와 분리). 자동 재시도·지수 백오프는 수행하지 않으며, 전송 실패한 항목은 로컬 draft 상태를 유지해 사용자가 상태 확인 후 수동 재시도할 수 있게 한다.
  - `App.tsx`: `rate_limited`일 때 `reason === 'queue-full'`이면 "대기 큐가 가득 찼습니다(1000건). 기존 변경을 처리한 뒤 다시 시도하세요.", `concurrency-limit`이면 "데몬이 바쁩니다. 잠시 후 다시 시도하세요." 안내 표시.
  - `QueueItemRow.tsx`: `path-outside-project-root` 차단 항목 안내 문구를 10분 TTL 자동 정리 동작과 일치하도록 정합(예: "Undo로 바로 정리하거나 10분 후 자동 정리됩니다").
- **MCP Server**:
  - `daemon-client.ts`: `status === 429` 시 `TooManyRequestsErrorSchema.safeParse`로 `reason`·`retryAfterMs`를 추출해 자동 재시도 없이 `DaemonRequestError` 메시지에 명시적으로 포함(`401` 자동 재시도 대상에서 제외 유지).

## 7. 예외 · 엣지 케이스
- **Atomic rename 및 동일 시각·크기 교체**: 에디터/번들러가 임시 파일 작성 후 `rename`으로 교체하면 `mtimeMs`·`size`가 같더라도 `ino`가 바뀐다. 캐시 키에 `ino`를 포함해 스테일 히트를 원천 차단한다.
- **Single-flight 중 오류 발생**: 진행 중인 파일 읽기/`maskCode` `Promise`가 reject되면 `finally` 블록에서 즉시 in-flight 맵에서 제거해 후속 요청이 실패한 `Promise`를 재사용하지 않게 한다.
- **단일 파일이 5MiB 초과 또는 50MiB 캐시 상한 초과**: `stat.size > ANCHOR_MAX_FILE_BYTES`(5MiB)이면 읽지 않고 `file-too-large`를 반환하고 캐시에 적재하지 않는다. 캐시 총 바이트가 50MiB를 초과하면 가장 오래 사용되지 않은(LRU) 엔트리부터 축출한다.
- **본문 1MiB vs 개별 필드 상한 우선순위**: `readJson(req, CHANGES_BODY_LIMIT_BYTES)`(`packages/daemon/src/http/json.ts:42-45`)가 먼저 실행되어 1MiB 초과 시 `400 { error: 'invalid-request', issues: [{ code: 'too_big', ... }] }`를 반환하고, 1MiB 이내 요청에 대해서만 Zod가 `items`/`changes`/`note`/`rawCss` 상한을 검사해 `400`을 반환한다.
- **큐 상한 도달 시 우선 축출 및 원자적 거부**: `store.add(batch)` 시 `activeCount + batch.length > 1000`이면 먼저 `path-outside-project-root` 차단 항목을 오래된 순으로 축출한다. 축출 후에도 `activeCount + batch.length > 1000`이면 축출을 롤백(또는 사전 계산으로 수용 가능할 때만 실제 축출)해 부분 삽입 없이 배치 전체를 `429 queue-full`로 거부한다.
- **전역 in-flight 슬롯 누수 방지**: 요청 핸들러에서 예외가 발생하거나 클라이언트가 연결을 조기 종료해도 `try/finally`에서 반드시 in-flight 카운터를 감소시킨다.
- **WS `bufferedAmount` 초과·좀비 연결 정리**: `broadcast` 중 `client.bufferedAmount > WS_MAX_BUFFERED_BYTES`인 클라이언트는 `terminate()` 호출 후 `clients` 집합에서 즉시 삭제한다. 하트비트 `ping` 후 다음 주기까지 `pong` 미응답인 클라이언트는 `terminate()`하고, `wsHub.close()` 시 `clearInterval`로 타이머를 해제해 테스트 프로세스 핸들 누수를 방지한다.
- **페어링 코드 길이 불일치·Origin/Host 미통과 요청·폐기 후 재시도**: `tokensEqual`은 길이가 다른 입력도 예외 없이 `false`를 반환한다. Origin/Host 검증에 실패(`403`)한 요청은 실패 카운터를 증가시키지 않으며, Origin/Host 검증 통과 요청 기준 5회 연속 실패 시 활성 코드를 폐기해 6회차에는 원래 유효했던 코드를 입력해도 `401 invalid-pair-code`를 반환한다.
- **`readdir` 대형 디렉터리**: `pnpm-workspace.yaml` 글롭 대상 디렉터리에 256개를 초과하는 엔트리가 있으면 `MAX_WORKSPACE_DIR_ENTRIES`까지만 처리하고 중단해 이벤트 루프 및 메모리 폭주를 막는다.
- **선행 의존 확인**: `INT-20261206-011544`는 `done/` 완료(커밋 `a864f82`)되었으므로 착수 전제 조건이 충족된 상태다(6개 공유 데몬 파일은 `a864f82` 최신 코드 기준으로 작업).

## 8. 수용 기준 (AC-n)
- **AC-01 (비동기 fs 전환)**: `POST /changes`·`GET /changes/pending`·`POST /changes/claim` 실행 경로에서 동기 fs 호출(`existsSync`/`statSync`/`realpathSync`/`readFileSync`/`readdirSync`)이 0회 호출됨을 목(mock) `FsDeps` 단위 테스트로 검증한다.
- **AC-02 (파일 내용·`maskCode` LRU 캐시 + Single-flight)**: 동일 파일에 대한 10건 동시 `POST /changes` 요청 시 실제 `readFile` 및 `maskCode` 호출이 1회만 수행(Single-flight)되고, `ino` 또는 `mtimeMs`/`size` 변경 시 캐시가 무효화되며, 총 바이트 50MiB 초과 시 LRU 축출이 동작함을 단위 테스트로 검증한다.
- **AC-03 (앵커 검증 결과 캐시)**: 동일 파일·위치에 대한 반복 `GET /changes/pending` 호출 시 2회차부터 앵커 재검증(`verifyAnchor`)이 캐시 히트로 생략되고, 파일 변경(`mtimeMs`/`size`/`ino`) 시 재검증됨을 검증한다.
- **AC-04 (스키마 상한 `400` 및 계약 선행 갱신)**: `core-contract` spec §6이 먼저 갱신되고, `items > 100`, `changes > 100`, `note > 65_536`, `rawCss > 65_536` 요청이 모두 `400 { error: 'invalid-request', issues }`로 거부되며 본문 1MiB 초과도 기존과 동일하게 `400 too_big`으로 거부됨을 검증한다.
- **AC-05 (큐 상한 `429` 및 `path-outside-project-root` TTL/우선 축출)**: 활성(`pending` + `claimed`) 큐가 `1000`개일 때 일반 항목 추가는 `429 { error: 'too-many-requests', reason: 'queue-full', retryAfterMs }` + `Retry-After` 헤더로 원자적 거부된다. `path-outside-project-root` 차단 항목이 있을 때는 ① 10분(`600_000ms`) TTL 경과 후 `sweep()`에서 자동 제거되고, ② 큐 상한 도달 시 차단 항목이 우선 축출되어 정상 항목이 수용되며, ③ `QueueItemRow` 안내 문구가 10분 TTL 자동 정리와 일치함을 단위 테스트로 검증한다.
- **AC-06 (동시성 제한 및 전역 in-flight `429`)**: 단일 요청 내 `items` 처리 동시성이 `8` 이하로 유지되고, 전역 in-flight 요청이 `16`을 초과하면 즉시 `429 { error: 'too-many-requests', reason: 'concurrency-limit', retryAfterMs }`가 반환되며 예외 종료 후에도 슬롯이 누수되지 않음을 검증한다.
- **AC-07 (`ws-hub` 연결 상한·백프레셔·하트비트)**: 33번째 WS 연결이 `429`로 거절되고, `bufferedAmount > 1MiB` 클라이언트가 `broadcast` 시 `terminate()`되며, `pong` 미응답 클라이언트가 하트비트 주기 후 `terminate()`됨을 단위 테스트로 검증한다.
- **AC-08 (`pair-code.ts` 타이밍·브루트포스 방어)**: `pair-code.ts`가 `tokensEqual`(`crypto.timingSafeEqual`)을 사용하고, Origin/Host 미통과(`403`) 요청은 실패 카운트를 증가시키지 않으며, Origin/Host 통과 요청 기준 잘못된 코드 5회 연속 입력 시 활성 코드가 폐기되어 6회차에 유효 코드로도 `401 invalid-pair-code`가 반환됨을 검증한다.
- **AC-09 (`path-candidates.ts` `readdir` 상한)**: 300개 엔트리가 있는 모의 디렉터리 스캔 시 `256`개 엔트리에서 탐색이 중단되고 재귀 깊이 `1`을 초과하지 않음을 검증한다.
- **AC-10 (부하 재현 지연 개선 및 전체 회귀 0건)**: 부하 재현 테스트(1MiB 내 소형 항목 100건 POST, pending 폴링 반복, 동시 요청·WS 연결 초과)에서 개선 전 대비 응답 지연 감소가 수치로 확인되고, `extension`·`mcp-server` 429 처리 테스트 및 전체 `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test`·`pnpm build`가 Exit Code 0으로 통과한다.

## 9. 가정과 리스크
### 확정 결정 및 폐기 대안
- **D-01 (분해)**: 그룹 1/1로 P6 동기 I/O 비동기화·캐시와 S3 입력·큐·동시성·WS·페어링 상한을 단일 intent로 묶는다. 근거: ③ 동일 요청 경로 공유 + ① 결합 시 이벤트 루프 차단이라는 동일 결과 공유. 폐기 대안: 2개 intent 분리.
- **D-02 (착수 순서·상한·캐시 보강 기준)**: `INT-20261206-011544`(P1) 완료 후 착수하며, 상한 상수는 `INT-20261206-005538` `STYLE_REQUEST_MAX_LENGTH`와 `@csspicker/shared` 단일 Export·`400`/`429` 분류를 통일한다. 파일 내용 캐시(50MiB LRU, 키 `mtimeMs+size+ino`, Single-flight coalescing)와 앵커 검증 결과 캐시(`(file, mtimeMs, size, ino, location)`)를 분리 운영하고, 전역 in-flight(`429`)·`ws-hub` 연결/백프레셔(`bufferedAmount` `terminate()`)/`ping/pong` 하트비트·`readdir` 상한·`011544` 연계 `path-outside-project-root` 10분 TTL/우선 축출·`pair-code.ts` `timingSafeEqual` + 5회 연속 실패 폐기를 모두 포함한다. 폐기 대안: 단일 요청 `Promise.all` 제한 및 `mtime/size` 단일 키 캐시만 적용.

- **D-03 (교차 검토 보강)**: ① `path-outside-project-root` 잔존 항목 TTL/우선 축출 구현 소유는 본 intent 단일(011544는 참조만; 세부 방식은 D-04 확정), ② `pair-code` 연속 실패 카운트는 Origin/Host 검증 통과 요청에만 계상(코드 엔트로피 상향은 상수 조정 여지 유지), ③ `429` 수신 시 `extension`·`mcp-server`는 자동 재시도 없이 전용 `rate_limited`/구조화 오류로 처리, ④ pending 큐 상한(1000)에 `claimed` 항목 포함 확정(`INT-20261206-185959` D-02 상호 기록). 폐기 대안: 양 intent 중복 구현, 모든 요청 실패 계상(무조건 5회 폐기).
- **D-04 (`path-outside-project-root` 잔존 항목 처리 확정 — G1: 현행 유지 + TTL)**: `INT-20261206-011544`의 현행 구현(루트 밖 경로 항목 저장 + MCP 차단 + 사이드패널 Undo 안내, 커밋 `a864f82`)을 유지하고, 루트 밖 항목의 짧은 TTL(10분) 자동 정리와 pending 큐 상한 도달 시 우선 축출(evict)을 본 intent가 단독 구현하며 `QueueItemRow` 안내 문구도 TTL 자동 정리와 일치하도록 정합한다. 근거: 2026-12-06 사용자 확정 결정(G1), 기존 `011544` 구현·사이드패널 안내 UX 보존 및 큐 DoS 방어 일원화. 폐기 대안: `POST /changes` 단계 4xx 거부 + extension 거부 사유 표시 단순안(루트 밖 항목 미저장·TTL/축출/Undo 안내 제거).

### 가정과 리스크
- **가정 1**: 이벤트 루프 차단은 코드 분석 기반 추정이므로, 구현 착수 직후 부하 재현 테스트로 기준(baseline) 지연을 실측해 개선 효과를 객관적으로 비교한다.
- **가정 2**: `INT-20261206-011544`(커밋 `a864f82`, `done/`)에서 확정된 차단 항목 식별 필드와 `QueueItemRow` 안내 UI를 그대로 전제로 TTL 자동 정리·우선 축출·안내 문구 정합을 구현한다.
- **리스크 1 (파일 충돌 해소 확인)**: `INT-20261206-011544`와 겹치던 6개 데몬 파일(`project-root-resolver.ts`·`workspace-root.ts`·`workspace-isolation-filter.ts`·`routes/changes.ts`·`change-pipeline.ts`·`path-candidates.ts`)은 `011544` `done/` 완료(커밋 `a864f82`)로 충돌 위험이 해소되었다. 착수 시 최신 브랜치 기준으로 작업한다.
- **리스크 2 (테스트 목 파급)**: `FsDeps`·`AnchorVerifier`·`WorkspaceIsolationFilter.apply`가 동기→비동기로 변경되므로 기존 데몬 단위 테스트 목 수정 범위가 넓다. → 대응: 비동기 헬퍼/어댑터를 깔끔히 분리하고 패키지 단위 테스트를 단계별 검증.
- **리스크 3 (OS별 `ino` 동작)**: Windows/특수 파일시스템에서 `ino`가 `0`일 수 있으나, `mtimeMs + size + ino` 복합 키를 사용하면 `ino === 0`인 환경에서도 최소 `mtimeMs + size` 검증이 유지된다.

### 맥락 인벤토리 11범주 대조표
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1 (원 요구·출처 원문 반영) | §2 (Step 0~7 전체 목표 연계) | 일치 |
| ② 문제·영향 | `## 문제` | §1 (동기 fs·상한 부재·이벤트 루프 차단 추정)·§2 | §5 (부하·파일 충돌·파급 분석) | 일치 |
| ③ 제안 결과 | `## 제안 결과` | §4 (FR-01~FR-10)·§8 (AC-01~AC-10) | §3 (T-01 → Step 0~7 매핑) | 일치 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` 15지점 + `QueueItemRow.tsx` | §3 (전 파일·실존 `경로:라인` 및 문서 섹션 표) | §2 (Step별 대상 파일 명시) | 일치 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (core-contract §6 선행·shared 검증·011544 완료·005538 정합·AGENTS §4.6·D-03·D-04) | §5 (NFR-03~NFR-05)·§7 (예외·선행 확인) | §5 (선행 의존·계약 순서·회귀 방지) | 일치 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-04:` | §9 (확정 결정 D-01~D-04 및 폐기 대안) | §5 (설계 결정 트레이드오프·기각 대안) | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (소스맵 캐시·종결 1시간 정리·미측정 추정) | §2 (Out-of-scope)·§9 (가정 1) | §5 (범위 경계 유지) | 일치 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:` ~ `- D-04:` (폐기 대안, 400 vs 429, `mtimeMs+size+ino`, Single-flight, 현행 유지 + TTL) | §6 (확정 상수·스키마)·§7 (atomic rename·Single-flight 예외) | §5 (기각 접근 재발 방지) | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:` (미측정 — 1MiB 내 소형 항목 다수 POST, pending 폴링 반복) | §5 (NFR-01)·§9 (가정 1) | §2 (Step 0 기준 측정, Step 7 재측정)·§4 (부하 테스트 DoD) | 일치 |
| ⑩ 미확정·가정 | `## 미해결 질문` (`[x]` 해소 답변)·`## 제약` | §6 (권장 기본값·D-03/D-04 최종 확정)·§9·§10 (미완료 0건) | §5 (상수 실사용 후 조정 가능성) | 일치 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` 2줄 (`011544` 완료 확인·구현 순서·Tier/`§A`) | §1 (착수 전제·인계 지시)·§9 (모의 독해 판정) | §1 (Tier 3)·§3·§4 (`§A` 근거)·§6 (Mermaid 흐름) | 일치 |

### 인계 충실성 검증 판정
- **인계 6요소**: 6/6 충족 (원 요구 · `D-01`~`D-04` · `경로:라인` 15지점+추가 영향 파일 · 범위 밖·전제 · 환경·재현 · 인계 지시).
- **`경로:라인` 재실존**: 기존 `zAgent-researcher` 대조 결과 `intent.md` 참조 15지점 및 추가 영향 파일 전수 확인 완료, 문서 참조는 `§n`·`D-n` 섹션/결정 참조로 치환(줄번호 참조 0건).
- **원문 보존**: 수치(`5MiB`, `50MiB`, `1MiB`, `100`, `64KB`, `1000`, `10분`, `5회`, `60s`, `200`, `3_600_000`, `500`), 커밋(`a864f82`), 명령(`pnpm test`, `pnpm typecheck`, `pnpm --filter <pkg> test`), `경로:라인`, Intent ID(`INT-20261204-014556`, `INT-20261206-011544`, `INT-20261206-005538`, `INT-20261206-185959`) 원문 보존 확인.
- **새 세션 모의 독해 판정**: 통과 — 새 세션이 `spec.md`와 `plan.md`만 읽고도 선행 조건(`INT-20261206-011544` 완료 `a864f82`), 기준 지연 측정, `core-contract §6` 선행 갱신, 확정 상수·스키마·D-03/D-04 결정, 비동기화·캐시·동시성·WS·페어링·`QueueItemRow` TTL 문구 정합 구현 및 DoD 검증을 추측 없이 완결할 수 있다.

## 10. 미해결 질문 (Open questions)
- [x] 상한 수치(items 개수·note·rawCss 길이·전체 pending 큐 개수) — 권장 초안을 spec에서 제시할지, 실사용 데이터 측정 후 정할지. → 답변: spec에서 권장 초안 확정 — 넉넉한 기본값(요청당 items 100개, changes 100개, note·rawCss 각 64KB, pending 큐 1000개)을 `@csspicker/shared` 상수로 두고 실사용 후 조정하며, 최종 수치는 본 `spec.md` §6에서 확정 완료 (2026-12-06)
- 없음 (미확인 질문이 없습니다 — 모든 핵심 사양·상한 기본값이 `spec.md` §6에서 확정됨)
