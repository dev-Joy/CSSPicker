# Spec: 에이전트 실행 취소 시 409 run-not-active 응답의 run 상태 보정
- Intent: [INT-20261216-151407](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:14:07+09:00

## 1. 개요
- **원 요구**: [IDEA-20261216-113617] [취소] 클릭 시 409 run-not-active 응답을 받으면 '이미 종료된 실행' 오류 배너만 표시되고 run 상태는 '실행 중'으로 남음 — 보통 곧 도착하는 WS 종료 이벤트가 상태를 바로잡지만 방어 처리 미흡 — INT-20261215-140846 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-113617).
- **문제**: 취소 시 데몬이 409 run-not-active를 반환하면 확장은 run-not-found만 run/lost로 처리하고 그 외는 `error`로만 처리해 배너만 표시한다. run.status는 'running'으로 남아 WS 종료 이벤트·재연결 동기화 전까지 종료된 실행이 실행 중으로 보인다.
- **목표**: 409 run-not-active 수신 시 배너와 함께 run 상태가 실제 종료 상태로 즉시 보정된다.
- **설계 요지(권장안 확정)**: extension 훅(`use-agent-run.ts`) 취소 경로에서 `run-not-active`를 별도 분기해, 기존 배너(`'이미 종료된 실행입니다.'`)를 유지하면서 `getRun`(GET `/runs/:id`)으로 실제 상태를 재조회하고, handleReconnect 동기화(`use-agent-run.ts:183-197`)와 같은 방식으로 리듀서에 반영한다. 데몬 응답 계약·`packages/shared` runner 스키마는 변경하지 않는다(D-01).
- **인계 지시(intent 원문)**: `z_skill_intent_to_specplan`으로 spec/plan 작성 → `use-agent-run.test.ts`에 취소 경로 409 회귀 테스트 추가 후 구현.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `packages/extension/lib/agent-run/use-agent-run.ts` 취소 경로의 `run-not-active` 분기 + `getRun` 재조회·반영.
  - `packages/extension/lib/agent-run/use-agent-run.test.ts` 취소 경로 409 회귀 테스트.
  - 필요 시 `packages/extension/lib/agent-run/agent-run-state.ts` 액션 재사용 확인(신규 액션은 기본안 아님).
- **Out-of-scope**
  - 데몬 응답 계약·409 판정 로직(`packages/daemon/src/runner/runner-service.ts:599-613`) 변경 — 정상으로 전제.
  - `packages/shared/src/schemas/runner.ts` `RUN_ERROR_CODES` 변경(AGENTS.md §4-1·§4-2).
  - INT-20261215-140844 후속 NOTE 7건(dom_move)은 무관.

## 3. 영향 시스템 · 모듈 · 데이터
| 구분 | 경로:라인 | 사실 |
| :--- | :--- | :--- |
| 취소 경로 | `packages/extension/lib/agent-run/use-agent-run.ts:159-174` | cancel은 run-not-found만 run/lost, 그 외(409 포함) fail→`dispatch({type:'error'})` |
| 배너 문구 | `packages/extension/lib/agent-run/use-agent-run.ts:49` | `'이미 종료된 실행입니다.'` |
| 판정·fail | `packages/extension/lib/agent-run/use-agent-run.ts:58-59`, `:89-94` | isRunNotFound / fail→dispatch({type:'error'}) |
| start 분기 선례 | `packages/extension/lib/agent-run/use-agent-run.ts:146-149` | start 경로는 run-not-active 별도 분기 |
| 재연결 동기화 | `packages/extension/lib/agent-run/use-agent-run.ts:183-197` | handleReconnect getRun 동기화 |
| 리듀서 error | `packages/extension/lib/agent-run/agent-run-state.ts:143-144` | error는 state.error만 설정 |
| WS 종료 반영 | `packages/extension/lib/agent-run/agent-run-state.ts:151-158`, `:117-124` | run:completed/run:failed/run:cancelled→run/updated(reducer `:117-124`) |
| run/lost | `packages/extension/lib/agent-run/agent-run-state.ts:63`, `:134-142` | 액션, reducer status→'failed' |
| outcome 타입 | `packages/extension/lib/edit-store/daemon-adapter.ts:102-107`, `:112`, `:113` | `RunRouteOutcome<T>` = ok \| `{kind:'run-error'; error: RunError}` \| invalid \| pairing-required \| network; GetRunOutcome; CancelRunOutcome |
| API | `packages/extension/lib/edit-store/daemon-adapter.ts:155-156`, `:361-367`, `:369-375` | 인터페이스 getRun/cancelRun, getRun(GET `/runs/:id`), cancelRun(POST `/runs/:id/cancel`) |
| 오류 코드(참조만) | `packages/shared/src/schemas/runner.ts:101-109`, `:116-117` | `RUN_ERROR_CODES`(run-not-active 108), RunError/RunErrorCode |
| 데몬 409(참조만) | `packages/daemon/src/runner/runner-service.ts:599-613` | cancel, 409 분기 606-612(history에 있으나 active 아님) |
| 테스트 | `packages/extension/lib/agent-run/use-agent-run.test.ts:79`, `:128`, `:202`, `:220` | describe 'useAgentRun' / 202 'marks the run failed when cancel returns run-not-found' — 취소 경로 409 테스트 없음 |
| 테스트 | `packages/extension/lib/agent-run/agent-run-state.test.ts:186` | 'marks the running run failed when the daemon lost it' |
| 테스트(참조) | `packages/daemon/src/runner/runner-service.test.ts:409`, `:425`, `:477`, `:486` | 409 'cancels an active run, releases claims and rejects re-cancel' |

## 4. 기능 요구사항 (FR-n)
- **FR-01**: 취소 응답이 `{kind:'run-error'}`이고 `error.code === 'run-not-active'`이면 기존 배너(`'이미 종료된 실행입니다.'`)를 표시하고 `getRun(runId)`로 상태를 재조회한다.
- **FR-02**: 재조회 결과 반영 — ok이면 handleReconnect 동기화(`:183-197`)와 같은 방식으로 run 상태를 갱신(종료 상태 반영), run-not-found이면 `run/lost`(status→'failed'), network·invalid·pairing-required 등 실패면 기존 상태 유지(WS·재연결 보정에 위임).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01**: `packages/extension` 수정만, 데몬 응답 계약·`packages/shared` runner 스키마 불변(AGENTS.md §4-1·§4-2). `mcp-server`·데몬 큐 무관.
- **NFR-02**: 재조회는 409 수신당 1회(재시도 루프 금지). 언마운트 후 dispatch 금지(기존 훅 패턴 준수).
- **NFR-03**: TS 문법 제약(`as const`·`import type`) 준수(AGENTS.md §4-3).
- **NFR-04 (환경)**: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`). 검증 범위: 단일 패키지 수정 시 `pnpm --filter @csspicker/extension test`(AGENTS.md §4-7).

## 6. 인터페이스 · 데이터 스키마
- **확정**: `RunRouteOutcome<T>`·`RUN_ERROR_CODES`·daemon-adapter 인터페이스(`getRun`/`cancelRun`) 변경 없음. 기존 액션(`run/updated`·`run/lost`·`error`) 재사용.
- **초안**: 취소 분기 내부 헬퍼(예: `resyncAfterNotActive(runId)`) — handleReconnect 동기화 로직과 공유 가능하면 공통 함수로 추출(구현 시 확정).

## 7. 예외 · 엣지 케이스
- **E-01**: 재조회 결과가 아직 비종료 상태(데몬 경계 시점) → 상태 유지, WS 종료 이벤트로 보정(§9 R-01).
- **E-02**: 재조회 중 WS 종료 이벤트가 먼저 도착 → 두 경로 모두 실제 종료 상태를 반영하므로 최종 상태 일관.
- **E-03**: 재조회 run-not-found → `run/lost`(기존 run-not-found 처리와 동일).
- **E-04**: 재조회 network 실패 → 배너만 유지(현행과 동일), handleReconnect 동기화에 위임.
- **E-05**: 409 외 다른 run-error → 기존 fail 경로 그대로.

## 8. 수용 기준 (AC-n)
- **AC-01**: 취소가 409 run-not-active를 반환하고 getRun이 종료 상태를 반환하면 배너가 표시되고 run.status가 'running'이 아닌 종료 상태가 된다(`use-agent-run.test.ts`, 202 케이스 인접).
- **AC-02**: 재조회가 run-not-found면 status 'failed', network 실패면 기존 상태 유지·배너 표시(`use-agent-run.test.ts`).
- **AC-03**: `pnpm --filter @csspicker/extension test`·`pnpm --filter @csspicker/extension typecheck` Exit 0.

## 9. 가정과 리스크
- **A-01 (권장안 확정)**: 409 수신 시 즉시 `run/lost`(status→'failed') 전이 대신 `getRun` 재조회를 채택한다 — 409는 "history에 있으나 active 아님"으로 실제 종료 사유(completed/failed/cancelled)를 재조회로 정확히 반영 가능. 폐기 대안: 즉시 'failed' 고정 전이(정상 완료·취소를 실패로 오표시), 데몬 응답 계약 변경(D-01).
- **A-02**: getRun 응답은 handleReconnect 동기화와 같은 형태로 리듀서에 반영 가능하다(`:183-197` 재사용).
- **R-01 (데몬 404/409 경계 미확정)**: `packages/daemon/src/runner/runner-service.ts` 601에서 active 존재·finished===true이나 history 미등록 순간 404/409 중 어느 응답인지 미확정. 409 직후 getRun이 비종료 상태 또는 404를 반환할 수 있어 E-01·E-03 분기로 방어(데몬 수정은 범위 밖).
- **R-02**: 런타임 재현 미수행(정적 조사).
- **D-01 (intent)**: 보정은 extension 측(409 수신 시 상태 재조회 또는 상태 전이), 구체 기법은 spec에서 설계 — 근거: 데몬 409 응답은 정상 계약 / 폐기 대안: 데몬 응답 계약 변경. 본 spec은 재조회로 확정.
- **intent 기록 드리프트**: 없음(일치 10).

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` IDEA-20261216-113617 | §1 | §2 | 일치 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 일치 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-01~02·§8 AC-01~03 | §3 | 일치 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 | §2 | 일치 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (데몬·shared 불변, `pnpm --filter @csspicker/extension test`) | §5 NFR-01·NFR-04·§7 | §5 | 일치 |
| ⑥ 결정 `D-n` | `- D-01:` | §9 D-01·A-01 | §5 | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (140844 NOTE 무관, 데몬 409 판정 정상 전제) | §2 Out-of-scope | §5 | 일치 |
| ⑧ 용어·기각 접근 | `- D-01` 폐기 대안 데몬 응답 계약 변경 | §6·§7·§9 A-01 | §5 | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-04·§9 R-02 | §2·§4 | 일치 |
| ⑩ 미확정·가정 | `## 미해결 질문` 없음 | §9 A-01·A-02·R-01·§10 없음 | §5 | 일치 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (409 회귀 테스트 선행) | §1·§9 모의 독해 | §3·§6 | 일치 |

- **`경로:라인` 재실존**: zAgent-researcher 반환(HEAD 66d62000be5c4e042f6f4cf9903ad2880b2e5054) 일치 10 / 드리프트 0.
- **원문 보존**: `'이미 종료된 실행입니다.'`, `dispatch({type:'error'})`, `run-not-active`, `RUN_ERROR_CODES`, GET `/runs/:id`, POST `/runs/:id/cancel`, `IDEA-20261216-113617`, `66d6200`, 검증 명령 원문 보존.
- **새 세션 모의 독해 판정**: 통과 — spec/plan만으로 409 회귀 테스트→취소 분기·재조회 구현→검증까지 실행 가능.

## 10. 미해결 질문 (Open questions)
- 없음
