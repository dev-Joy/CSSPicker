# Spec: claim heartbeat·연장 API 도입 검토(장기 작업 중복 claim 방지)
- Intent: [INT-20261206-185959](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00

## 1. 개요
- **배경 및 문제**: 현재 데몬의 변경 큐(`packages/daemon/src/change-store.ts:151`, `:288-292`)에는 claim heartbeat·연장 API가 없어 `CLAIM_TIMEOUT` 2시간(`packages/shared/src/constants.ts:13`, `CLAIM_TIMEOUT_MS_DEFAULT = 7_200_000`)을 초과하는 장기 작업 중 선점이 자동 만료되어 다른 에이전트가 동일 항목을 중복 claim할 수 있다. 또한 현재 `Entry`(`packages/daemon/src/change-store.ts:63-67`)에는 `claimedAt`만 기록되고 선점자 식별(owner/claimId)이 없어 renew 도입 시 선점자 일치 검증 수단이 부재하다(D-02).
- **원 요구·출처**: `"[IDEA-20261206-130619] claim heartbeat·연장 API 없음(packages/daemon/src/change-store.ts:151, :288-292, CLAIM_TIMEOUT 2시간 packages/shared/src/constants.ts:13) — 장기 작업 중복 claim 가능, heartbeat/연장 엔드포인트 검토 — 출처: 성능·보안·최적화 점검 O11(2026-12-06) / 심각도 낮음"` (출처: `docs/intent/_ideas/INBOX.md` `IDEA-20261206-130619`, 승격 `2026-12-06`).
- **목표 및 인계 방향**: 단일 연장(renew) 엔드포인트 1개(heartbeat 용도 겸용, 주기 호출)와 대응 MCP 도구 1개를 도입하고, `claim` 시 `claimToken`을 발급해 `renew`·`mark_changes_applied`·`release_changes`에서 소유 일치를 검증함으로써 장기 작업 중 중복 claim과 비소유자의 무단 연장·완료·해제를 방지한다. 구현은 `core-contract` spec §6 선 갱신 → `packages/shared` → `packages/daemon` → `packages/mcp-server` 순으로 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 공유 계약 문서 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6(`§6.1.10`, `§6.4.4`, `§6.5`) 선 갱신 (`AGENTS.md §4.2`).
- `packages/shared`: `claimToken` 관련 상수/스키마 확장(`ClaimResponseSchema`, `AppliedRequestSchema`, `ReleaseRequestSchema`), 신규 `RenewRequestSchema`·`RenewResponseSchema`, 신규 MCP 도구 인자 스키마 및 `index.ts` re-export.
- `packages/daemon`:
  - `ChangeStore` `Entry`에 `claimToken` 저장·상태 전이 시 정리, `claim()` 시 암호학적 랜덤 `claimToken` 발급, `renew()` 메서드 추가(`claimedAt = now()` 갱신), `markApplied()`·`release()`에 상수 시간(`tokensEqual`) `claimToken` 소유 검증 추가.
  - HTTP 라우트 `POST /changes/renew` 추가 및 `POST /changes/claim`, `POST /changes/applied`, `POST /changes/release` 스키마·검증 연동.
  - `claimToken`의 데몬 로그·에러 응답 비노출 보장.
- `packages/mcp-server`:
  - `DaemonClient`에 `renew()` 추가, `listPending(claim: true)` 반환에 `claimToken`·`claimedAt` 포함, `markApplied()`·`release()`에 `claimToken` 전달.
  - 신규 MCP 도구 1개(`renew_changes`) 등록 및 `mark_changes_applied`·`release_changes` 입력 스키마에 `claimToken` 연동.
  - `claimToken`의 MCP 로그·`describeFailure` 에러 메시지 비노출 보장.
- `INT-20261206-130548` pending 큐 상한(`MAX_PENDING_QUEUE_SIZE = 1_000`)에 `claimed` 항목 포함 관계 명시 확정.

### Out-of-scope
- `CLAIM_TIMEOUT_MS_DEFAULT = 7_200_000`(2시간, `packages/shared/src/constants.ts:13`) 기본값 자체의 변경(IDEA 원문 범위 밖).
- 별도의 heartbeat 전용 엔드포인트·WS 이벤트 추가(확정 답변: 단일 `renew` 엔드포인트 1개로 heartbeat 용도 겸용).
- 에이전트/클라이언트 측 자동 타이머 백그라운드 heartbeat 데몬 구현(MCP 도구 호출 주체는 호출 에이전트).
- 다중 에이전트 분산 락·외부 DB 영속화(인메모리 단일 데몬 전제 유지).
- Extension UI(`packages/extension`)의 신규 renew UI 추가(단, 기존 D-22 `[강제 해제]` 경로와의 호환성은 §10 Q1 확정 결과에 따라 검증).

## 3. 영향 시스템 · 모듈 · 데이터
| 계층 / 패키지 | 실존 파일 경로 및 라인 (재실존 ±0행 확인) | 현재 동작 및 변경 영향 |
| :--- | :--- | :--- |
| 공유 계약 SSOT | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md:356-385`, `:392-413`, `:446-464`, `:477-483` | `§6.1.10`(`CLAIM_TIMEOUT_MS_DEFAULT = 7200000`), `§6.3`(상태 전이), `§6.4.4`(HTTP 표), `§6.5`(MCP 4종) → 신규 `POST /changes/renew`, MCP 도구 5종, `claimToken` 계약 선 갱신 |
| 연관 Intent | `docs/intent/planned/INT-20261206-130548-daemon-request-path-load-guard/spec.md:10`, `:19`, `:63-64`, `:103`, `:212` | `MAX_PENDING_QUEUE_SIZE = 1_000`에 활성(`pending` + `claimed`) 합산 포함 기확정(`130548` D-03 ↔ 본 건 D-02 상호 확정) |
| `packages/shared` | `packages/shared/src/constants.ts:13`, `:15` | `CLAIM_TIMEOUT_MS_DEFAULT = 7_200_000 as const`, `PAIRING_TOKEN_BYTES = 32` 참조; `CLAIM_TOKEN_BYTES = 32` 추가 검토 |
| `packages/shared` | `packages/shared/src/queue/transitions.ts:8-24` | `ALLOWED_TRANSITIONS` (`claimed` 자기 전이 `false`) 불변 유지 — renew는 상태 전이 없이 `claimedAt`만 갱신 |
| `packages/shared` | `packages/shared/src/schemas/http.ts:53-63`, `:71-86` | `ClaimResponseSchema`, `AppliedRequestSchema`, `ReleaseRequestSchema` 확장 + `RenewRequestSchema`·`RenewResponseSchema` 추가 |
| `packages/shared` | `packages/shared/src/schemas/mcp.ts:7-20` | `MarkChangesAppliedArgsSchema`, `ReleaseChangesArgsSchema` 확장 + `RenewChangesArgsSchema` 추가 |
| `packages/shared` | `packages/shared/src/index.ts:1-206` | 신규 상수·스키마·타입 전체 re-export |
| `packages/daemon` | `packages/daemon/src/change-store.ts:46-67`, `:92-106`, `:143-169`, `:185-243`, `:284-302` | `Entry`에 `claimToken?: string` 추가, `claim()`(`:151` 포함)에서 토큰 발급·저장, `renew()` 추가, `markApplied()`/`release()` 소유 검증, `sweep()`(`:288-292`)은 갱신된 `claimedAt` 기준으로 만료 판정 |
| `packages/daemon` | `packages/daemon/src/routes/changes.ts:34-166` | `POST /changes/claim`(`:77-117`) 응답에 `claimToken` 포함, `POST /changes/renew` 신규 라우트 추가, `POST /changes/applied`(`:118-130`)·`POST /changes/release`(`:131-143`)에 `claimToken` 및 `ctx.client` 전달 |
| `packages/daemon` | `packages/daemon/src/token.ts:12`, `:49-59` | `randomBytes(32).toString('hex')` 생성 패턴 및 `tokensEqual(expected, actual)`(`timingSafeEqual`) 재사용 |
| `packages/daemon` | `packages/daemon/src/security.ts:17`, `:71` / `packages/daemon/src/http/router.ts:11-17` | `RouteContext.client` (`'mcp' \| 'extension'`)를 통한 클라이언트 구분 참조 |
| `packages/daemon` | `packages/daemon/src/logger.ts:22`, `:41-54`, `:66` | `addSecret` → `[REDACTED]` 및 stderr 로깅에서 `claimToken` 비노출 보장 |
| `packages/daemon` | `packages/daemon/src/config.ts:60-68` / `packages/daemon/src/server.ts:100`, `:133`, `:301-305` | `CSSPICKER_CLAIM_TIMEOUT_MS`(정수 `1..2_147_483_647`)·`sweepIntervalMs` 연동 동작 검증(코드 변경 불필요, 회귀 테스트 대상) |
| `packages/mcp-server` | `packages/mcp-server/src/daemon-client.ts:37-42`, `:198-208`, `:244-280` | `listPending(claim: true)` 반환에 `claimToken`·`claimedAt` 포함, `renew()` 추가, `markApplied()`/`release()`에 `claimToken` 전달, `describeFailure` 토큰 비노출 |
| `packages/mcp-server` | `packages/mcp-server/src/tools.ts:14-19`, `:34-107` | `TOOL_NAMES`에 `renew_changes` 추가(4종 → 5종), `registerTools`에 핸들러 등록 |
| `packages/mcp-server` | `packages/mcp-server/src/logger.ts:18`, `:37-56` | `claimToken` 로그 비노출 확인 |
| `packages/extension` | `packages/extension/lib/edit-store/daemon-adapter.ts:132-145`, `packages/extension/lib/edit-store/provider.test.tsx:287` | D-22 `[강제 해제]`가 `POST /changes/release`를 `{ ids }`만으로 호출 → §10 Q1 확정 결과에 따라 하위 호환 유지 검증 |

## 4. 기능 요구사항 (FR-n)
- **FR-01 (`claimToken` 발급 및 저장)**: `ChangeStore.claim()`이 1건 이상의 `pending` 항목을 `claimed`로 전이할 때 암호학적 난수 기반 `claimToken`(32바이트 hex, 64자)을 1개 생성해 해당 배치로 선점된 모든 `Entry.claimToken`에 저장하고, `POST /changes/claim` 응답(`ClaimResponse`)에 `claimToken`을 포함해 반환한다. 선점된 항목이 0건(`claimed: []`)이면 `claimToken`을 생략하거나 `undefined`로 반환한다.
- **FR-02 (상태 전이 시 `claimToken` 정리)**: `ChangeStore`에서 항목이 `claimed` 이외의 상태(`pending`, `applied`, `skipped`)로 전이될 때(`transition(entry, to)`에서 `to !== 'claimed'`), `entry.claimedAt`과 함께 `entry.claimToken`도 즉시 삭제한다(`sweep()` 만료 해제 포함).
- **FR-03 (단일 연장 API `POST /changes/renew`)**: 데몬은 `POST /changes/renew` 엔드포인트를 제공한다. 요청 본문 `{ ids: string[], claimToken: string }`을 검증하고, 대상 각 항목이 `claimed` 상태이며 저장된 `entry.claimToken`이 요청 `claimToken`과 상수 시간 비교(`tokensEqual`)로 일치할 때만 `entry.claimedAt = now()`로 갱신한다. 응답으로 `{ renewedIds, notFoundIds, claimedAt }`을 반환한다(상태 변경이 없으므로 WS 이벤트는 발송하지 않는다).
- **FR-04 (`mark_changes_applied` 및 `release_changes` 소유 검증)**:
  - `POST /changes/applied` (`ChangeStore.markApplied`)는 대상 중 `claimed` 상태 항목에 대해 요청의 `claimToken`과 `entry.claimToken`의 상수 시간 일치(`tokensEqual`)를 검증하며, 불일치·누락 시 해당 전이를 거부한다(`pending` 직접 전이 처리는 §10 Q2 확정 기준을 따른다).
  - `POST /changes/release` (`ChangeStore.release`)는 `claimed` 항목 해제 시 `claimToken` 일치를 검증하며, 불일치·누락 시 거부한다(Extension 클라이언트 D-22 `[강제 해제]` 예외 허용 여부는 §10 Q1 확정 기준을 따른다).
- **FR-05 (MCP `list_pending_changes` 토큰 전달 및 신규 `renew_changes` 도구)**:
  - `packages/mcp-server`의 `list_pending_changes(claim: true)`는 데몬 `POST /changes/claim` 응답의 `claimToken`(및 `claimedAt`)을 호출 에이전트에 그대로 반환한다(`claimed` 0건이면 생략).
  - `packages/mcp-server`는 신규 도구 `renew_changes`를 등록해 `POST /changes/renew`를 HTTP로 호출한다(`AGENTS.md §4.1`).
  - `mark_changes_applied`·`release_changes` MCP 도구도 `claimToken` 인자를 받아 데몬 HTTP 요청으로 전달한다.
- **FR-06 (활성 큐 상한 1000 정합성 확정)**: `INT-20261206-130548`의 활성 큐 상한 `MAX_PENDING_QUEUE_SIZE = 1_000`은 `pending`과 `claimed` 항목을 합산해 계산한다(D-02 / `130548` D-03 상호 확정). `renew`는 기존 `claimed` 항목의 `claimedAt`만 갱신하고 신규 항목을 추가하지 않으므로 활성 큐 크기를 변화시키지 않는다.
- **FR-07 (공유 계약 문서 선 갱신)**: 코드 구현 착수 전 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6에 `POST /changes/renew`, `claimToken` 필드·검증 규칙, 신규 MCP 도구(`renew_changes`)를 먼저 반영한다(`AGENTS.md §4.2`).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (보안 — `claimToken` 비노출 및 상수 시간 비교)**:
  - `claimToken` 비교는 반드시 `packages/daemon/src/token.ts:49-59`의 `tokensEqual`(`crypto.timingSafeEqual`)을 사용한다.
  - `claimToken`은 데몬 로그(`packages/daemon/src/logger.ts`), MCP 로그(`packages/mcp-server/src/logger.ts`), HTTP 에러 응답 본문, `DaemonClient.describeFailure`(`packages/mcp-server/src/daemon-client.ts:198-208`), WS 이벤트, 커밋/표준출력 어디에도 노출하지 않는다(D-02).
  - `claimToken`은 동적 단기 토큰이므로 `logger.addSecret()`에 무한 누적시켜 메모리 누수를 유발하지 않고, 로그 포맷/에러 메시지에서 요청/응답 본문의 `claimToken` 필드를 출력하지 않거나 마스킹한다.
- **NFR-02 (아키텍처 경계 준수)**:
  - `AGENTS.md §4.1`: `packages/shared`는 `zod` 외 런타임 의존성 추가 금지, `packages/mcp-server`는 데몬과 HTTP로만 통신(큐 직접 조작 금지), `packages/extension`은 Node 내장 모듈 import 금지.
  - `AGENTS.md §4.3`: `enum`·`namespace` 대신 `as const` 유니언, 타입 전용 `import type`, Node 패키지 상대 경로 `.js` 확장자 유지.
  - `AGENTS.md §4.4`: named export 기본 원칙 유지.
- **NFR-03 (인코딩 및 포맷)**: 모든 수정·신규 텍스트 파일은 UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 유지한다(`AGENTS.md §2`).
- **NFR-04 (성능 및 메모리)**: `renew`는 대상 `ids` 수 `O(k)` 맵 조회·갱신으로 동작하며, `claimToken` 문자열은 상태가 `claimed`를 벗어나면 즉시 해제되어 GC 대상이 된다.
- **NFR-05 (환경·재현 기준)**: `intent.md` 기준 환경·재현 기록은 `(해당 사항 없음) — 출처 점검 O11(2026-12-06), 재현 기록 없음`이며, 시간 의존 동작(`CLAIM_TIMEOUT_MS_DEFAULT`, `sweep()`, `renew()`)은 `ChangeStore`의 주입 가능한 `now` 시계 함수와 `CSSPICKER_CLAIM_TIMEOUT_MS` 설정으로 결정론적 단위 테스트를 작성한다.

## 6. 인터페이스 · 데이터 스키마
> 아래 스키마 중 `claimToken` 발급·단일 `renew` 엔드포인트·MCP 도구 1개 추가는 **확정**, 세부 에러 코드·Extension 예외·`pending` 직접 전이 경계는 **초안**(§10 미해결 질문 확정 후 최종 고정)이다.

### 6.1 상수 (`packages/shared/src/constants.ts`) — [확정]
```ts
export const CLAIM_TOKEN_BYTES = 32 as const; // 64자 hex, PAIRING_TOKEN_BYTES와 동일 엔트로피
// 기존 CLAIM_TIMEOUT_MS_DEFAULT = 7_200_000 as const 유지 (변경 없음)
```

### 6.2 HTTP 스키마 (`packages/shared/src/schemas/http.ts`) — [확정 + 초안 표기]
- **기존 `POST /changes/claim` 응답 확장 [확정]**:
  ```ts
  // ClaimResponseSchema
  {
    claimed: PendingChange[],
    claimedAt: string,          // ISO-8601
    claimToken?: string,        // claimed.length > 0일 때 64자 hex 발급, 0건이면 생략
    warnings?: string[],
  }
  ```
- **신규 `POST /changes/renew` [확정]**:
  - 인증: 기존 `x-csspicker-token` 헤더 필수(MCP/Extension 인증 경로 동일).
  - 요청 (`RenewRequestSchema`):
    ```ts
    {
      ids: string[],            // min(1), 중복 ID는 내부 중복 제거 또는 순차 처리
      claimToken: string,       // min(1)
    }
    ```
  - 정상 응답 `200 OK` (`RenewResponseSchema`):
    ```ts
    {
      renewedIds: string[],     // claimedAt이 갱신된 ID 목록
      notFoundIds: string[],    // 미존재 또는 claimed 상태가 아닌 ID 목록
      claimedAt: string,        // 갱신 시각 ISO-8601
    }
    ```
  - 토큰 불일치 응답 [초안 — §10 Q3 확정 대상]: `409 Conflict` 또는 `403 Forbidden`, `{ error: 'claim-token-mismatch', message: string }` (토큰 원문 미포함).
- **기존 `POST /changes/applied` 요청 확장 [초안 — §10 Q2 확정 대상]**:
  ```ts
  // AppliedRequestSchema
  {
    ids: string[],
    skipped?: SkippedItem[],
    claimToken?: string,        // claimed 항목 포함 시 필수(Q2 확정 결과 반영)
  }
  ```
- **기존 `POST /changes/release` 요청 확장 [초안 — §10 Q1 확정 대상]**:
  ```ts
  // ReleaseRequestSchema
  {
    ids: string[],
    claimToken?: string,        // MCP 클라이언트 필수, Extension 강제 해제 허용 여부는 Q1 확정 결과 반영
  }
  ```

### 6.3 `ChangeStore` 내부 데이터 및 메서드 (`packages/daemon/src/change-store.ts`) — [확정]
- `Entry`: `{ change: PendingChange; claimedAt?: number; claimToken?: string; terminalAt?: number }`
- `claim(claimOptions?)`: 반환값에 `claimToken?: string` 추가(`claimed.length > 0`일 때 `generateClaimToken()` 호출).
- `renew(ids: readonly string[], claimToken: string)`: `claimed` 상태이면서 `tokensEqual(entry.claimToken, claimToken)`인 항목의 `entry.claimedAt = now()` 갱신. 토큰 불일치 시 실패 결과 반환(§10 Q3 정책 따름).
- `markApplied(ids, skipped, options?: { claimToken?: string })` / `release(ids, options?: { claimToken?: string; allowForceRelease?: boolean })`: 소유 검증 후 기존 상태 전이 수행.

### 6.4 MCP 도구 (`packages/shared/src/schemas/mcp.ts`, `packages/mcp-server/src/tools.ts`) — [확정 + 초안]
- **신규 도구 `renew_changes` [확정]** (`TOOL_NAMES` 4종 → 5종):
  - 입력 (`RenewChangesArgsSchema`): `{ ids: string[], claimToken: string }`
  - 동작: `DaemonClient.renew({ ids, claimToken })` → `POST /changes/renew`
  - 출력: `{ renewedIds, notFoundIds, claimedAt }`
- **기존 `list_pending_changes` [확정]**: `claim: true`일 때 응답에 `claimToken`(0건이면 생략)·`claimedAt` 포함.
- **기존 `mark_changes_applied` / `release_changes` [초안 — §10 Q1/Q2 반영]**: 입력 스키마에 `claimToken` 필드 추가 후 데몬으로 전달.
- **기각된 대안(D-02 및 미해결 질문 확정 기록)**:
  - 선점자 검증 없는 `renew` 기각(임의 클라이언트가 타인의 claim을 무한 연장·탈취 가능).
  - `heartbeat`와 `renew` 이중 엔드포인트 분리 기각(단일 `POST /changes/renew` 1개로 주기 호출 heartbeat 겸용).

## 7. 예외 · 엣지 케이스
| 시나리오 | 기대 동작 |
| :--- | :--- |
| `POST /changes/claim` 시 선점 가능한 `pending` 항목이 0건 | `claimed: []`, `claimToken` 미발급(`undefined`), 불필요한 토큰 생성 없음 |
| `POST /changes/renew` 호출 시 `ids`가 빈 배열이거나 `claimToken` 누락/빈 문자열 | Zod 검증 실패 → `400 Bad Request` (`{ error: 'invalid-request', issues }`, `packages/daemon/src/http/json.ts:10-25`) |
| `renew` 대상 중 이미 `sweep()`으로 만료되어 `pending`이 되었거나 `applied`/`skipped`/미존재 ID | 만료·비-claimed·미존재 항목은 `notFoundIds`로 분류하고 상태를 변경하지 않음 |
| `renew`·`applied`·`release` 호출 시 `claimed` 항목의 `claimToken`과 불일치 | 상태·`claimedAt`을 일절 변경하지 않고 거부(상태 코드 및 다건 부분 실패 정책은 §10 Q3 확정 기준 적용) |
| 서로 다른 2개 배치로 `claim`해 서로 다른 `claimToken`을 보유한 항목을 1회 `renew`로 혼용 요청 | 토큰이 일치하지 않는 항목이 포함되므로 거부(§10 Q3 정책) |
| `renew` 직후 `sweep()` 실행 | `current - entry.claimedAt < claimTimeoutMs`이므로 만료 해제되지 않음; 이후 `claimTimeoutMs` 동안 추가 `renew` 없으면 정상 만료 해제(`change:released`) 및 `claimToken` 삭제 |
| `applied` 요청에 `pending` 항목과 `claimed` 항목이 혼재 | §10 Q2 확정 결과에 따라 처리(권장안 기준: `claimed` 항목은 `claimToken` 일치 필수, `pending` 항목은 토큰 없이 허용) |
| Extension UI의 D-22 `[강제 해제]`가 `claimToken` 없이 `POST /changes/release` 호출 | §10 Q1 확정 결과에 따라 처리(권장안 기준: `RouteContext.client === 'extension'`이면 강제 해제 허용, `client === 'mcp'`이면 `claimToken` 필수) |
| `renew`·`applied`·`release` 실패 시 MCP `describeFailure` 또는 데몬 로거 실행 | 요청/응답의 `claimToken` 문자열이 로그·에러 메시지·stderr에 절대 기록되지 않음 |
| 활성 큐가 `MAX_PENDING_QUEUE_SIZE = 1_000`에 도달한 상태에서 기존 `claimed` 항목 `renew` 호출 | `renew`는 항목 수를 늘리지 않으므로 상한에 차단되지 않고 정상 연장됨 |

## 8. 수용 기준 (AC-n)
- **AC-01**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6에 `POST /changes/renew`, `claimToken` 계약, `renew_changes` MCP 도구가 선 반영되고 `packages/shared` 스키마·타입과 100% 일치한다.
- **AC-02**: `POST /changes/claim`으로 1건 이상 선점 시 64자 hex `claimToken`이 반환되고, `claim` 0건 시 `claimToken`이 생략된다.
- **AC-03**: 보유 `claimToken`으로 `POST /changes/renew`를 호출하면 대상 `claimed` 항목의 `claimedAt`이 갱신되어 `CLAIM_TIMEOUT_MS_DEFAULT`(또는 테스트 주입 `claimTimeoutMs`) 경과 직전 연장 시 `sweep()`에 의해 해제되지 않는다.
- **AC-04**: 잘못된 `claimToken`으로 `POST /changes/renew`, `POST /changes/applied`, `POST /changes/release`를 호출하면 거부되고 항목의 상태와 `claimedAt`이 변경되지 않는다.
- **AC-05**: `sweep()` 만료 해제, `applied`, `skipped`, `release` 전이 후 해당 항목의 `claimToken`이 제거되며, 재-claim 시 이전과 다른 새 `claimToken`이 발급된다.
- **AC-06**: MCP `list_pending_changes(claim: true)`가 `claimToken`을 반환하고, 신규 MCP 도구 `renew_changes`가 HTTP `POST /changes/renew`를 통해 정상 동작한다(`DaemonClient` 직접 큐 접근 없음).
- **AC-07**: 데몬·MCP 서버의 정상/오류 로그와 `DaemonRequestError` 메시지에 `claimToken` 원문이 0건 노출됨을 자동화 테스트로 검증한다.
- **AC-08**: 전체 검증 명령 `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`가 모두 Exit Code 0으로 통과한다(`AGENTS.md §4.7`).

## 9. 가정과 리스크
### 확정 결정 (Decisions)
- **D-01**: INBOX 승격 시 IDEA 1건 = 1 intent 원칙으로 `INT-20261206-185959` 생성(폐기 대안: 없음).
- **D-02**: `claim` 응답에 `claimToken` 발급, `renew`·`mark_changes_applied`·`release_changes`에서 소유 일치 검증(불일치 시 거부), 토큰 로그 비노출, `INT-20261206-130548` pending 큐 상한(1000)에 `claimed` 항목 포함 확정(폐기 대안: 선점자 검증 없는 renew).
- **확정 답변 (`2026-12-06`)**: 단일 연장(`renew`) 엔드포인트 1개 도입(heartbeat 용도 겸용, 주기 호출) + MCP 도구 1개 추가.

### 가정 및 리스크
- **가정**: `claimToken`은 단일 데몬 프로세스 메모리 내 `ChangeStore`에서만 수명 주기를 가지며, 데몬 재시작 시 인메모리 큐와 함께 초기화된다.
- **리스크 1 (기존 MCP 호출자 호환성)**: `mark_changes_applied`·`release_changes`에 `claimToken` 검증이 추가되므로 기존 스킬(`z_skill_csspicker`)·테스트·에이전트 프롬프트가 `list_pending_changes(claim: true)` 반환의 `claimToken`을 전달하도록 동기화가 필요하다(기존 단위·통합 테스트 일괄 갱신 포함).
- **리스크 2 (Extension 강제 해제 회귀)**: `packages/extension/lib/edit-store/daemon-adapter.ts:132-145`가 `{ ids }`만으로 `POST /changes/release`를 호출하므로 §10 Q1 확정 없이 `claimToken`을 무조건 강제하면 Extension `[강제 해제]` 기능이 깨진다.
- **리스크 3 (토큰 로그 유출)**: `packages/mcp-server/src/daemon-client.ts:198-208`의 `describeFailure`가 실패 응답 본문 앞 500자를 에러 메시지에 포함하므로, 데몬 에러 응답에 `claimToken`이 절대 반향되지 않도록 하고 테스트로 고정해야 한다.

### 인계 충실성 대조표 (맥락 인벤토리 11범주)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` (`IDEA-20261206-130619`, O11) | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제` (`change-store.ts:151`, `:288-292`, `constants.ts:13`, D-02) | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` (장기 작업 중복 claim 방지) | §4·§8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` (3개 `경로:라인` + `INT-20261206-130548`) | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`AGENTS.md §4.1/4.2/4.7`, UTF-8/LF, D-02 보안·큐 상한 1000) | §5·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`, `- D-02:`, `## 미해결 질문` 확정 답변 | §9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (`CLAIM_TIMEOUT 2시간` 값 자체 미변경) | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-02:` 폐기 대안(검증 없는 renew), 단일 `renew` 확정 | §6·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` `(해당 사항 없음)` — O11(2026-12-06) | §5·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문` 확정 + 상세 계약 경계 Q1~Q3 | §9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (`core-contract` §6 → `shared`·`daemon`·`mcp-server`) | §1·§9 | §3·§6 | 통과 |

- **모의 독해 판정**: 새 세션이 `intent.md` 없이 `spec.md`와 `plan.md`만으로 `core-contract` §6 갱신부터 `shared`·`daemon`·`mcp-server` 구현·검증까지 실행 가능함(단, §10 미해결 질문 3건 확정 후 구현 착수).

## 10. 미해결 질문 (Open questions)
- [x] **Q1 (Extension D-22 `[강제 해제]`의 `claimToken` 예외 허용 여부)**: `packages/extension/lib/edit-store/daemon-adapter.ts:132-145`는 사용자가 패널에서 `[강제 해제]`를 누를 때 `claimToken` 없이 `POST /changes/release`를 호출한다. `RouteContext.client === 'extension'`(`packages/daemon/src/security.ts:17,71`)인 경우 `claimToken` 없이 강제 해제를 허용하고 `client === 'mcp'`에만 `claimToken`을 필수 검증할지, 아니면 Extension도 강제 해제 전용 플래그/토큰을 도입할지? *(권장: `client === 'extension'`은 사용자 명시 강제 해제이므로 `claimToken` 예외 허용, `client === 'mcp'`는 `claimToken` 필수)* → 답변: `client === 'extension'`은 `claimToken` 없이 강제 해제 허용, `client === 'mcp'`에만 필수 검증 (2026-12-06)
- [x] **Q2 (`mark_changes_applied`의 `pending` 직접 전이 시 `claimToken` 처리)**: `core-contract spec.md` §6.3(`:393`)은 `pending → applied | skipped` 직접 전이를 허용한다. `POST /changes/applied`에서 대상 중 `claimed` 항목이 하나라도 있으면 `claimToken` 필수·일치 검증하되, 순수 `pending` 항목은 기존처럼 `claimToken` 없이 허용할지, 아니면 `claim` 선행 및 `claimToken`을 전면 필수로 전환할지? *(권장: 하위 호환 유지 — `claimed` 항목에만 `claimToken` 필수·일치 검증, `pending` 항목은 미요구)* → 답변: 하위 호환 유지 — `claimed` 항목에만 `claimToken` 필수·일치 검증, 순수 `pending` 직접 전이는 기존처럼 허용 (2026-12-06)
- [x] **Q3 (`claimToken` 불일치 시 HTTP 상태 코드 및 다건 부분 실패 정책)**: `renew`·`applied`·`release`에서 `claimToken`이 불일치할 때 HTTP 상태 코드를 `409 Conflict` (`{ error: 'claim-token-mismatch' }`)로 할지 `403 Forbidden`으로 할지, 그리고 다건 요청(`ids: [a, b]`) 중 일부만 토큰 불일치일 때 요청 전체를 원자적으로 거부할지(상태 변경 0건) 아니면 일치 항목만 처리하고 불일치 ID를 응답 배열로 분리 반환할지? *(권장: `409 Conflict` + 토큰 불일치 1건이라도 감지되면 요청 전체 원자적 거부)* → 답변: `409 Conflict` (`{ error: 'claim-token-mismatch' }`) + 다건 중 1건이라도 불일치 시 요청 전체 원자적 거부(상태 변경 0건) (2026-12-06)
