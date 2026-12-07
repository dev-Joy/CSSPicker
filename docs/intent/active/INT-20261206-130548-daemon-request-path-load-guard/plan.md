# Plan: 데몬 요청 경로 부하 방어 — 동기 파일 I/O 비동기화·캐시 및 입력 상한
- Intent: [INT-20261206-130548](intent.md) | Tier: 3 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T20:25:18+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **선정 등급**: **Tier 3 (Strict)**
- **산정 근거**:
  1. **공개 계약 변경**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 및 `packages/shared` 스키마·상수·`429` 에러 계약 변경이 포함된다.
  2. **다중 패키지 파급**: `packages/shared`, `packages/daemon`, `packages/extension`, `packages/mcp-server` 4개 워크스페이스 패키지에 걸쳐 변경이 발생한다.
  3. **핵심 아키텍처 전환**: 데몬 요청 경로(`fs-deps` → `root`·`path`·`anchor`·`pipeline`·`isolation` → `routes`)의 동기 I/O 전면 비동기화 및 캐시·동시성 제어 계층 도입이 포함된다.
  4. **보안·인증 경로 변경**: `packages/daemon/src/pair-code.ts`의 `crypto.timingSafeEqual` 적용 및 연속 실패 폐기 로직 변경이 포함된다.

## 2. 실행 순서 (Steps)
> 착수 전 선행 게이트: `INT-20261206-011544`는 `docs/intent/done/` 완료(커밋 `a864f82`) 확인됨 — 착수 가능.

### Step 0: 선행 완료 확인 및 부하 재현 기준(baseline) 지연 실측
- **대상**: `packages/daemon/src/__tests__/` 또는 `packages/daemon/src/routes/changes.load.test.ts` (신규 부하 재현 테스트)
- **작업**:
  1. `INT-20261206-011544`(커밋 `a864f82`)의 최종 `path-outside-project-root` 식별 필드와 `QueueItemRow` 안내 문구 현황을 확인한다.
  2. 1MiB 내 소형 항목 100건 `POST /changes`, 50~100KB 파일 대상 `GET /changes/pending` 연속 폴링(예: 50회), 동시 요청·WS 연결 초과 시나리오의 부하 재현 테스트를 작성하고 개선 전 기준(baseline) p50/p95 지연 수치를 기록한다.
- **검증**: `pnpm --filter @csspicker/daemon test`
- **롤백**: 신규 부하 테스트 파일 삭제(`git checkout --`).

### Step 1: 공유 계약 선행 갱신 (`core-contract` spec §6 → `packages/shared`)
- **대상**:
  - `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` (§6.1, §6.4.3, §6.4.4, §6.4.5, §6.5, §6.6)
  - `packages/shared/src/constants.ts`, `packages/shared/src/schemas/http.ts`, `packages/shared/src/schemas/pending-change.ts`, `packages/shared/src/index.ts`, 관련 `*.test.ts`
- **작업**:
  1. `AGENTS.md §4.2`에 따라 `core-contract` spec §6을 먼저 갱신한다(입력 상한, `429 TooManyRequestsErrorSchema`, `Retry-After`, `/pair` 연속 실패 폐기(Origin/Host 통과 요청 한정), WS 연결 상한·하트비트).
  2. `packages/shared/src/constants.ts`에 `MAX_ITEMS_PER_REQUEST`, `MAX_CHANGES_PER_ITEM`, `MAX_NOTE_LENGTH`, `MAX_RAW_CSS_LENGTH`, `MAX_PENDING_QUEUE_SIZE`, `OUTSIDE_ROOT_TTL_MS`를 단일 Export로 추가한다(`INT-20261206-005538`의 `STYLE_REQUEST_MAX_LENGTH`와 배치·분류 통일).
  3. `PostChangesRequestSchema.items`·`PendingChangeBaseSchema`(`changes`/`rawCss`/`note`)에 `.max(...)`를 추가하고 `TooManyRequestsErrorSchema`를 Export한다.
- **검증**: `pnpm typecheck && pnpm test` (`AGENTS.md §4.7`: `packages/shared` 수정 시 전체 실행)
- **롤백**: `core-contract` spec §6 및 `packages/shared` 변경분 `git checkout --`.

### Step 2: 데몬 비동기 fs 추상화 및 파일·앵커 LRU/Single-flight 캐시 구현
- **대상**:
  - `packages/daemon/src/fs-deps.ts`
  - `packages/daemon/src/cache/file-content-cache.ts` (신규 + `*.test.ts`)
  - `packages/daemon/src/cache/anchor-result-cache.ts` (신규 + `*.test.ts`)
- **작업**:
  1. `FsStatsLike`에 `mtimeMs`·`ino`를 추가하고 `FsDeps`에 비동기 메서드(`exists`, `stat`, `realpath`, `readFile`, `readdir`) 및 `nodeFsDeps` `fs/promises` 구현을 추가한다.
  2. 파일 내용+`maskCode` LRU 캐시(`256` 엔트리 + `50MiB` 총 바이트 상한, 키 `${realpath}\0${mtimeMs}\0${size}\0${ino}`, `5MiB` 초과 `file-too-large` 즉시 반환, Single-flight `Promise` coalescing 및 reject 시 `finally` 정리)를 구현한다.
  3. 앵커 검증 결과 LRU 캐시(`1024` 엔트리, 키 `${realpath}\0${mtimeMs}\0${size}\0${ino}\0${locationKey}`)를 구현한다.
- **검증**: `pnpm --filter @csspicker/daemon test` (캐시 히트·`ino` 무효화·50MiB LRU 축출·Single-flight 동시 10건→1회 읽기 단위 테스트 포함)
- **롤백**: `fs-deps.ts` 복원 및 `packages/daemon/src/cache/` 제거.

### Step 3: 경로·루트·앵커·파이프라인·격리 필터 비동기화 및 `readdir` 상한 적용
- **대상**:
  - `packages/daemon/src/root/workspace-root.ts`, `packages/daemon/src/root/project-root-resolver.ts`
  - `packages/daemon/src/path/path-candidates.ts`
  - `packages/daemon/src/anchor/code-anchor-verifier.ts`, `packages/daemon/src/anchor/definition-location-resolver.ts`
  - `packages/daemon/src/pipeline/change-pipeline.ts`
  - `packages/daemon/src/isolation/workspace-isolation-filter.ts`
  - 각 모듈 옆 `*.test.ts`
- **작업**:
  1. `workspace-root.ts`·`project-root-resolver.ts`·`path-candidates.ts`를 비동기 `FsDeps`로 전환하고, `path-candidates.ts` `readWorkspacePackageDirs`에 `MAX_WORKSPACE_DIR_ENTRIES = 256`·`MAX_WORKSPACE_SCAN_DEPTH = 1` 상한을 강제한다.
  2. `code-anchor-verifier.ts`·`definition-location-resolver.ts`를 비동기화하고 Step 2의 파일 내용·`maskCode` 캐시(Single-flight)와 앵커 검증 결과 캐시를 연동한다.
  3. `change-pipeline.ts`의 `judgeProtection`·`resolveLocations`·`AnchorVerifier`와 `workspace-isolation-filter.ts`의 `normalizeWorkspaceRoot`·`crossConfirm`·`apply`를 비동기화한다.
- **검증**: `pnpm --filter @csspicker/daemon test && pnpm --filter @csspicker/daemon typecheck`
- **롤백**: 해당 7개 모듈 및 테스트 변경분 `git checkout --`.

### Step 4: 큐 상한(`429`)·`path-outside-project-root` TTL/우선 축출 및 전역 in-flight 제한
- **대상**:
  - `packages/daemon/src/change-store.ts`
  - `packages/daemon/src/http/in-flight-limiter.ts` (신규 + `*.test.ts`)
  - `packages/daemon/src/routes/changes.ts`, `packages/daemon/src/server.ts`
  - 관련 `*.test.ts`
- **작업**:
  1. `change-store.ts`: `INT-20261206-011544` 현행 저장·차단 구현 유지(D-04) 전제로 `sweep()`에 `path-outside-project-root` 차단 항목 `OUTSIDE_ROOT_TTL_MS`(10분) 자동 정리를 추가한다. `add(changes)`에 활성(`pending`+`claimed`, `INT-20261206-185959` D-02 상호 확정) 큐 상한 `MAX_PENDING_QUEUE_SIZE`(1000) 검증과 차단 항목 FIFO 우선 축출·원자적 거부(`queue-full`)를 구현한다.
  2. `in-flight-limiter.ts` + `routes/changes.ts`: `POST /changes` 내 항목 처리를 동시성 `8`로 제한하고, `POST /changes`·`GET /changes/pending`·`POST /changes/claim` 전역 in-flight 상한(`16`) 초과 시 `429 { error: 'too-many-requests', reason, retryAfterMs }` + `Retry-After` 헤더를 반환한다(`try/finally` 슬롯 해제 보장).
- **검증**: `pnpm --filter @csspicker/daemon test`
- **롤백**: `change-store.ts`·`routes/changes.ts`·`server.ts` 복원 및 `in-flight-limiter.ts` 삭제.

### Step 5: `ws-hub` 연결·백프레셔·하트비트 및 `pair-code.ts` 타이밍·브루트포스 방어
- **대상**:
  - `packages/daemon/src/ws-hub.ts`
  - `packages/daemon/src/pair-code.ts`, `packages/daemon/src/routes/pair.ts`
  - 관련 `*.test.ts`
- **작업**:
  1. `ws-hub.ts`: `MAX_WS_CONNECTIONS = 32` 초과 시 `rejectUpgrade` `429` 거절, `broadcast` 시 `client.bufferedAmount > 1MiB` 연결 `terminate()`, `30_000ms` 주기 `ping/pong` 하트비트 및 미응답 좀비 연결 `terminate()`(`close()` 시 타이머 정리)를 구현한다.
  2. `pair-code.ts`·`routes/pair.ts`: `packages/daemon/src/token.ts:49-59`의 `tokensEqual`을 import해 코드 비교에 적용하고, `routes/pair.ts`의 Origin/Host 검증 통과 요청에 한해 연속 실패를 계상해 `PAIR_CODE_MAX_FAILURES = 5`회 도달 시 활성 코드를 즉시 폐기한다(기존 `401 invalid-pair-code` 계약 유지, Origin/Host 미통과 `403` 요청은 미계상 — D-03).
- **검증**: `pnpm --filter @csspicker/daemon test`
- **롤백**: `ws-hub.ts`·`pair-code.ts`·`routes/pair.ts` 변경분 `git checkout --`.

### Step 6: `packages/extension`·`packages/mcp-server` 400/429 에러 처리 및 `QueueItemRow` TTL 안내 문구 정합
- **대상**:
  - `packages/extension/lib/daemon-client/daemon-fetch.ts`, `packages/extension/lib/edit-store/daemon-adapter.ts`, `packages/extension/lib/edit-store/batch.ts`, `packages/extension/entrypoints/sidepanel/App.tsx`, `packages/extension/components/QueueItemRow.tsx`
  - `packages/mcp-server/src/daemon-client.ts`, `packages/mcp-server/src/tools.ts`
  - 관련 `*.test.ts(x)`
- **작업**:
  1. `extension`: `daemon-fetch.ts`가 에러 응답 JSON 본문을 파싱해 전달하도록 개선하고, `daemon-adapter.ts`·`batch.ts`·`App.tsx`에 `429` 전용 `rate_limited` 분기(자동 재시도·지수 백오프 없음, `queue-full` vs `concurrency-limit` 안내) 및 `400` `issues` 요약을 반영한다. `QueueItemRow.tsx`의 `path-outside-project-root` 안내 문구를 10분 TTL 자동 정리와 일치하도록 정합하고 단위 테스트를 갱신한다(D-04).
  2. `mcp-server`: `daemon-client.ts`가 `429` 응답의 `reason`·`retryAfterMs`를 파싱해 자동 재시도 없이 명확한 `DaemonRequestError` 메시지로 전파하도록 보강한다.
- **검증**: `pnpm --filter @csspicker/extension test && pnpm --filter @csspicker/mcp-server test`
- **롤백**: `packages/extension`·`packages/mcp-server` 변경분 `git checkout --`.

### Step 7: 부하 재현 재측정(전후 비교) 및 전체 빌드·정적·테스트·브라우저 검증
- **대상**: 전체 모노레포
- **작업**:
  1. Step 0의 부하 재현 테스트를 재실행해 개선 전 baseline 대비 응답 지연 감소를 수치로 비교·기록한다.
  2. 전체 정적 분석·포맷·타입·테스트·빌드 및 사이드패널 429 안내 UI 동작을 검증한다.
- **검증**: `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build`
- **롤백**: 실패 원인 단계로 회귀.

## 3. Intent 태스크 매핑
- 현재 `intent.md`에는 `- [ ] T-01 [P2] (착수 시 분해 예정)` 1건만 기재되어 있으며, 착수(`planned` → `active`) 시 아래와 같이 분해 매핑한다:

| Intent 태스크 | Plan Step | 권장 착수 분해 태스크 |
| :--- | :--- | :--- |
| `T-01 [P2]` (착수 시 분해 예정) | Step 0 | `T-01`: `INT-20261206-011544` 완료 확인 및 부하 재현 기준(baseline) 지연 실측 |
| `T-01` 분해 | Step 1 | `T-02`: `core-contract` spec §6 선행 갱신 및 `packages/shared` 상수·Zod 상한·`429` 스키마 반영 |
| `T-01` 분해 | Step 2 | `T-03`: 데몬 `FsDeps` 비동기화 및 파일 내용(50MiB LRU·Single-flight)·앵커 결과 캐시 구현 |
| `T-01` 분해 | Step 3 | `T-04`: 경로·루트·앵커·파이프라인·격리 필터 비동기화 및 `readdir` 상한 적용 |
| `T-01` 분해 | Step 4 | `T-05`: pending 큐 상한(`1000`)·`path-outside-project-root` TTL/우선 축출 및 전역 in-flight 제한(`429`) |
| `T-01` 분해 | Step 5 | `T-06`: `ws-hub` 연결 상한·`bufferedAmount` 백프레셔·`ping/pong` 하트비트 및 `pair-code.ts` `timingSafeEqual`·연속 실패 폐기 |
| `T-01` 분해 | Step 6 | `T-07`: `packages/extension`·`packages/mcp-server` 400/429 에러 처리 및 `QueueItemRow` TTL 안내 문구 정합 |
| `T-01` 분해 | Step 7 | `T-08`: 부하 재현 재측정(전후 수치 비교) 및 전체 DoD 검증 |

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경(@csspicker/shared·core-contract §6), ④ 보안·인증(pair-code.ts timingSafeEqual·연속 실패 폐기) / 방식: 2-pass
- **필수 검증 명령 (저장소 루트 기준, 모두 Exit Code 0)**:
  - 린트: `pnpm lint`
  - 포맷: `pnpm format:check`
  - 타입: `pnpm typecheck` (`packages/shared` 변경으로 전체 필수)
  - 단위·통합·부하 테스트: `pnpm test` (AC-01~AC-10 전 항목 + 개선 전후 부하 지연 수치 비교 포함)
  - 빌드: `pnpm build`
  - F-E 브라우저 검증(Tier 3): `ego-browser → Aside MCP → 프로젝트 E2E(Playwright)` 우선순위로 사이드패널 `429` 과부하/큐 초과 안내 렌더링 및 콘솔 에러 0건 확인(불가 시 미수행 사유 보고).
- **인코딩·보안·정합성 확인**:
  - 전 수정 파일 UTF-8 No BOM·순수 LF 준수.
  - `AGENTS.md §4.6` 보안 불변 규칙(페어링 토큰·코드 로그/stdout 미노출, `runtime.json` `0600`, `127.0.0.1` 바인딩) 위반 0건.
  - `zAgent-conformance-reviewer` 2-pass `PASS` 또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES` 통과.

## 5. 리스크 · 파급
- **선행 Intent 파일 충돌 해소 (`INT-20261206-011544`)**: `project-root-resolver.ts`·`workspace-root.ts`·`workspace-isolation-filter.ts`·`routes/changes.ts`·`change-pipeline.ts`·`path-candidates.ts` 6개 파일은 `011544` `done/` 완료(커밋 `a864f82`)로 충돌 위험이 해소되었다.
- **연계 Intent 계약 정합 (`INT-20261206-005538` · `INT-20261206-185959`)**: `STYLE_REQUEST_MAX_LENGTH = 500`과 본 intent의 상한 상수가 모두 `packages/shared/src/constants.ts` 단일 Export에 위치하며, 스키마 검증 실패(`400`) vs 큐·동시성 초과(`429`) 분류를 일관 유지한다. 활성 큐 상한(`1000`)에 `claimed` 포함 확정(`185959` D-02)을 `ChangeStore`에 반영한다.
- **비동기 전환의 테스트 파급**: `FsDeps`·`AnchorVerifier`·`WorkspaceIsolationFilter.apply`가 비동기화되므로 기존 데몬 단위 테스트 목을 `async`/Promise 반환으로 일괄 정비해야 한다. Step 2~3에서 패키지별 테스트를 즉시 돌려 누락을 차단한다.
- **기각 대안 재발 방지 (`D-01`~`D-04`)**: 단일 요청 `Promise.all` 제한만 적용하거나 `mtime/size`만 캐시 키로 쓰는 축소 구현, Origin/Host 미검증 요청까지 `pair-code` 실패 계상하는 구현, `POST /changes` 4xx 거부로 `011544`의 현행 저장·차단·사이드패널 안내를 제거하는 폐기 대안을 금지한다(`ino` 포함 복합 키·Single-flight·전역 in-flight·WS 백프레셔/하트비트·Origin/Host 통과 한정 `pair-code` `timingSafeEqual` + 5회 폐기·`011544` 현행 유지 + TTL/우선 축출 + `QueueItemRow` 문구 정합을 모두 필수 구현).
- **범위 경계 유지**: 이미 보호된 소스맵 캐시(`sourcemap-resolver.ts:126-129,188,194-209`)와 종결 항목 1시간 정리(`change-store.ts:295-296`, `constants.ts:17`)는 수정하지 않는다.
- **상한 기본값 조정 가능성**: 확정 상수(`items 100`, `changes 100`, `note/rawCss 64KB`, `pending 큐 1000` 등)는 실사용 데이터 축적 후 상수 값만 조정해 확장 가능하도록 단일 위치에 집중 관리한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["Step 0: INT-20261206-011544 완료 확인 및 부하 기준 지연 실측"] --> S1["Step 1: core-contract §6 선행 갱신 및 packages/shared 상한·429 스키마"]
  S1 --> S2["Step 2: FsDeps 비동기화 및 50MiB LRU·Single-flight·앵커 캐시 구현"]
  S2 --> S3["Step 3: 경로·루트·앵커·파이프라인·격리 필터 비동기화 및 readdir 상한"]
  S3 --> S4["Step 4: 큐 상한 1000·차단 항목 TTL/우선 축출 및 전역 in-flight 429"]
  S4 --> S5["Step 5: ws-hub 연결·bufferedAmount·ping/pong 및 pair-code 방어"]
  S5 --> S6["Step 6: extension·mcp-server 400/429 처리 및 QueueItemRow TTL 문구 정합"]
  S6 --> S7["Step 7: 부하 재측정 비교 및 전체 lint·typecheck·test·build·브라우저 검증"]
  S7 --> R["zAgent-conformance-reviewer 2-pass 정합성 검증"]
```
