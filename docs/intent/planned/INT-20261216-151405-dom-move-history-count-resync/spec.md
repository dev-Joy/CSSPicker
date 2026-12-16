# Spec: 사이드패널 재오픈 시 dom_move Undo/Redo 카운트 재동기화
- Intent: [INT-20261216-151405](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:14:05+09:00

## 1. 개요
- **원 요구**: [IDEA-20261216-100755] 사이드패널 재오픈 시 이동 Undo/Redo 카운트가 0으로 표시 — content 측 이력과 재동기화 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100755).
- **문제**: 사이드패널 재마운트 시 store가 `INITIAL_EDIT_STATE`로 초기화되어 `moveHistoryByTab`이 `{}`가 되고 Undo/Redo 카운트가 0으로 표시된다. content 이력은 남아 있으나 패널 오픈 시 이력 상태를 요청하는 메시지 타입이 없어 다음 커밋·Undo 이벤트 전까지 불일치한다.
- **목표**: 재오픈 직후 Undo/Redo 카운트가 content 측 이력과 일치하게 표시된다.
- **설계 요지(권장안 확정)**: 기존 '요청 메시지 → content가 결과 메시지 브로드캐스트' 패턴(EDIT_CONTEXT_REQUEST→EDIT_CONTEXT_RESULT, `packages/extension/lib/messages/install-content.ts:286-306`, 수신 `packages/extension/entrypoints/sidepanel/App.tsx:605`)을 재사용한다. 사이드패널이 신규 요청 메시지 `DOM_MOVE_HISTORY_REQUEST`를 보내면 content가 `counts()` 결과를 기존 `DOM_MOVE_HISTORY_UPDATED`로 브로드캐스트한다. 메시지는 extension 내부(`packages/extension/lib/messages`)에 추가하며 **packages/shared 계약 변경이 아니다**. store 영속화(chrome.storage 등)는 채택하지 않는다(D-01).
- **인계 지시(intent 원문)**: 사이드패널 재오픈 시 카운트 0 재현을 먼저 실측 → `z_skill_intent_to_specplan` → 패널 오픈 시 이력 조회 메시지·reducer 회귀 테스트 추가 후 구현.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - extension 내부 요청 메시지 `DOM_MOVE_HISTORY_REQUEST`(타입·파서·SW 포워딩 등록) 추가.
  - content 핸들러: 요청 수신 시 이력 `counts()`를 `DOM_MOVE_HISTORY_UPDATED`로 브로드캐스트.
  - 사이드패널: 마운트 후 활성 탭 확정 시·활성 탭 변경 시 요청 송신.
  - 회귀 테스트(content 핸들러·사이드패널 송신·reducer 카운트 반영).
- **Out-of-scope**
  - `packages/shared` 계약 변경(AGENTS.md §4-1).
  - store 영속화/hydrate(chrome.storage 등) — 기본 대안 아님.
  - `chrome.runtime.sendMessage` sendResponse 요청-응답 경로 신설(feature 라우터는 응답 미지원).
  - embed `InspectorPanel` 재동기화, 다른 INT-20261215-140844 후속 NOTE(별도 intent).

## 3. 영향 시스템 · 모듈 · 데이터
| 구분 | 경로:라인 | 사실 |
| :--- | :--- | :--- |
| 초기 상태 | `packages/extension/lib/edit-store/types.ts:88,98` | moveHistoryByTab 초기 `{}` |
| Provider | `packages/extension/lib/edit-store/provider.tsx:70` | `useReducer(editReducer, INITIAL_EDIT_STATE)` 영속화/hydrate 없음 |
| 셀렉터·표시 | `packages/extension/lib/edit-store/selectors.ts:80-83`, `packages/extension/entrypoints/sidepanel/App.tsx:1183-1184` | selectMoveHistory 미존재 시 0, 표시 |
| 카운트 수신 | `packages/extension/entrypoints/sidepanel/App.tsx:740-745`, `:752-775` | DOM_MOVE_COMMITTED·DOM_MOVE_HISTORY_UPDATED 수신 시만 갱신 |
| content 이력 | `packages/extension/lib/overlay/dom-move-history.ts:152-153` | undoStack/redoStack 클로저 선언 |
| 카운트 API | `packages/extension/lib/overlay/dom-move-history.ts:65` | `counts(): MoveHistoryCounts`(구현 155-158) |
| feature 라우터 | `packages/extension/lib/messages/background-router.ts:10-13`, `:449-463`, `:348-354` | 주석·createFeatureListener 항상 false·SW→content fire-and-forget |
| content 라우터 | `packages/extension/lib/messages/content-router.ts:29-45` | 응답 없음 |
| 재사용 패턴 | `packages/extension/lib/messages/install-content.ts:286-306`, `:250,313` | EDIT_CONTEXT_REQUEST/RESULT, LAYER_STACK_REQUEST/RESULT |
| sendResponse 경로 | `packages/extension/entrypoints/background.ts:41-51` | handleRuntimeMessage — 코어 경로뿐 |
| 라우팅 등록 | `packages/extension/lib/messages/background-router.ts:89`, `:105-115`, `:117-127` | TO_CONTENT_TYPES / TO_SIDEPANEL_TYPES / TAB_ID_ENRICHED_TYPES |
| 마운트 이펙트 | `packages/extension/entrypoints/sidepanel/App.tsx:475`, `:449`, `:525` | resolveActiveTab→setActiveTab·tabs.onActivated / WS open handleReconnect / runtime 메시지 리스너(901 해제) |
| 메시지 상수 | `packages/extension/lib/messages/types.ts:51` | DOM_MOVE_HISTORY_UPDATED |
| 테스트 | `packages/extension/lib/edit-store/reducer.test.ts`, `packages/extension/entrypoints/sidepanel/App.test.tsx`(예: 351), `packages/extension/lib/edit-store/provider.test.tsx:115` | describe 'EditStoreProvider' |

## 4. 기능 요구사항 (FR-n)
- **FR-01**: `packages/extension/lib/messages`에 요청 메시지 `DOM_MOVE_HISTORY_REQUEST`(payload `{ tabId: number }`)를 추가하고 파서·TO_CONTENT_TYPES(`background-router.ts:89`) 포워딩에 등록한다.
- **FR-02**: content는 요청 수신 시 이력 `counts()` 결과를 `DOM_MOVE_HISTORY_UPDATED`(`tabId`, `undoCount`, `redoCount`)로 브로드캐스트한다. 이력 인스턴스가 없으면 `undoCount: 0`, `redoCount: 0`으로 응답한다.
- **FR-03**: 사이드패널은 마운트 후 활성 탭 확정 시(`App.tsx:475`)와 활성 탭 변경 시 해당 탭으로 요청을 송신한다.
- **FR-04**: 응답 수신 시 기존 카운트 반영 경로로 `moveHistoryByTab[tabId]`가 갱신되어 `App.tsx:1183-1184` 표시가 content 이력과 일치한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01**: `packages/extension`만 수정, `packages/shared` 계약 변경 없음(AGENTS.md §4-1). 신규 메시지는 extension 내부 메시지 계층에만 추가.
- **NFR-02**: 요청은 탭 확정당 1회 수준(폴링 금지), fire-and-forget 브로드캐스트 패턴 유지.
- **NFR-03**: `extension`은 Node 내장 모듈 import 금지, TS 문법 제약(`as const`·`import type`) 준수(AGENTS.md §4-1·§4-3).
- **NFR-04 (환경)**: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`), 재마운트 초기화는 정적 추론(미실행). 착수 시 실측 필요.

## 6. 인터페이스 · 데이터 스키마
- **확정**: 결과 메시지는 기존 `DOM_MOVE_HISTORY_UPDATED`(`DomMoveHistoryUpdatedPayload` — `tabId?`, `undoCount`, `redoCount`, `revertedMoveId?`, `reappliedMoveId?`, `warning?`) 재사용, 신규 필드 없음.
- **초안**: `DOM_MOVE_HISTORY_REQUEST` 상수(`packages/extension/lib/messages/types.ts`, `as const`), `DomMoveHistoryRequestPayload { tabId: number }`, 파서 `parseDomMoveHistoryRequest`(`packages/extension/lib/messages/schemas.ts`). 이름은 구현 시 기존 명명 규칙에 맞춰 확정.
- **조건부**: `DOM_MOVE_HISTORY_UPDATED`가 TO_SIDEPANEL_TYPES(`:105-115`)·TAB_ID_ENRICHED_TYPES(`:117-127`)에 미등록이면 등록한다(신규 결과 메시지를 만들 경우에도 동일 등록 필요).

## 7. 예외 · 엣지 케이스
- **E-01**: content 스크립트 미주입·제한 페이지 → 응답 없음, 카운트 0 유지(기존 동작과 동일, 오류 표시 없음).
- **E-02**: content 이력 인스턴스 없음 → `0/0` 응답(FR-02).
- **E-03**: 요청 직후 실제 커밋·Undo 이벤트가 먼저 도착 → 마지막 수신 카운트가 최신(둘 다 content의 현재 `counts()` 기반이므로 일관).
- **E-04**: 응답 도착 전 활성 탭이 바뀜 → 응답 `tabId` 기준으로 해당 탭 키만 갱신.
- **E-05**: 기존 HISTORY_UPDATED 수신 처리(`App.tsx:752-775`)의 warning·revertedMoveId 분기는 필드 부재 시 동작하지 않아야 한다(동기화 응답이 배너를 띄우지 않음).

## 8. 수용 기준 (AC-n)
- **AC-01**: content 단위 테스트 — `DOM_MOVE_HISTORY_REQUEST` 수신 시 현재 `counts()`와 같은 `undoCount`/`redoCount`로 `DOM_MOVE_HISTORY_UPDATED`가 브로드캐스트된다.
- **AC-02**: 사이드패널 테스트 — 마운트 후 활성 탭 확정 시 `DOM_MOVE_HISTORY_REQUEST`가 해당 `tabId`로 송신된다.
- **AC-03**: reducer 회귀 테스트 — 초기 상태(`moveHistoryByTab: {}`)에서 동기화 응답 반영 후 selectMoveHistory가 응답 카운트를 반환한다.
- **AC-04**: `pnpm --filter @csspicker/extension test`·`pnpm --filter @csspicker/extension typecheck` Exit 0.

## 9. 가정과 리스크
- **A-01 (권장안 확정)**: 결과 메시지로 기존 `DOM_MOVE_HISTORY_UPDATED`를 재사용한다. 폐기 대안: 신규 `DOM_MOVE_HISTORY_RESULT` 결과 메시지(라우팅 등록 3곳 추가 부담) — 단, E-05 부작용이 확인되면 이 대안으로 전환.
- **A-02 (권장안 확정)**: 요청 트리거는 마운트 후 활성 탭 확정·활성 탭 변경 시점. WS 재연결(`App.tsx:449`)은 content 이력과 무관하므로 트리거에 포함하지 않는다.
- **A-03**: 사이드패널 재마운트 시 store 초기화는 정적 추론이며 Step 1에서 실측 확인한다(intent 제약).
- **R-01**: feature 라우터에 sendResponse가 없어(`background-router.ts:449-463`) 응답 유실 시 재시도가 없다 → 다음 커밋·Undo 이벤트로 자연 보정(기존 동작 수준).
- **R-02**: 런타임 재현 미수행(정적 조사).
- **D-01 (intent)**: 해결 방향은 "content 측 이력과 재동기화"(store 영속화는 기본 대안 아님, 기법은 spec에서 설계) — 본 spec은 요청→브로드캐스트 패턴으로 확정.
- **intent 기록 드리프트**: `packages/extension/lib/overlay/dom-move-history.ts:159-160` → `packages/extension/lib/overlay/dom-move-history.ts:152-153`(undoStack/redoStack 선언)

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` IDEA-20261216-100755 | §1 | §2 | 일치 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 일치 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-01~04·§8 AC-01~04 | §3 | 일치 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 | §2 | 일치(드리프트 1건 실제 라인 반영) |
| ⑤ 제약·금지·불변 계약 | `## 제약` (shared 변경 없음, extension 내부 메시지, 실측 필요) | §5 NFR-01·NFR-04·§7 | §5 | 일치 |
| ⑥ 결정 `D-n` | `- D-01:` | §9 D-01·A-01·A-02 | §5 | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (다른 NOTE 별도, 영속화 비채택) | §2 Out-of-scope | §5 | 일치 |
| ⑧ 용어·기각 접근 | `- D-01` store 영속화 기본 대안 아님 | §6·§7·§9 A-01(신규 결과 메시지 기각) | §5 | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-04·§9 A-03·R-02 | §2·§4 | 일치 |
| ⑩ 미확정·가정 | `## 미해결 질문` 없음·`## 제약` 실측 필요 | §9 A-03·§10 없음 | §5 | 일치 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (실측 선행) | §1·§9 모의 독해 | §3·§6 | 일치 |

- **`경로:라인` 재실존**: zAgent-researcher 반환(HEAD 66d62000be5c4e042f6f4cf9903ad2880b2e5054) 일치 6 / 드리프트 1 — 드리프트는 실제 라인으로 기재.
- **원문 보존**: `INITIAL_EDIT_STATE`, `useReducer(editReducer, INITIAL_EDIT_STATE)`, `moveHistoryByTab`, `counts(): MoveHistoryCounts`, EDIT_CONTEXT_REQUEST/RESULT, `IDEA-20261216-100755`, `66d6200`, 검증 명령 원문 보존.
- **새 세션 모의 독해 판정**: 통과 — spec/plan만으로 실측→메시지 추가→content 핸들러→사이드패널 송신→테스트·검증까지 실행 가능.

## 10. 미해결 질문 (Open questions)
- 없음
