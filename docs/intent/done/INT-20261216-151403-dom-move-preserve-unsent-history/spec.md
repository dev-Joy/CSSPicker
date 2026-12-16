# Spec: 전송 중 커밋된 dom_move 이동의 이력 보존(전송 성공 후 Undo 불가 보정)
- Intent: [INT-20261216-151403](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T22:33:53+09:00

## 1. 개요
- **원 요구**: [IDEA-20261216-100753] 전송 중 커밋된 드래그가 전송 성공 후 이력 초기화로 Undo 불가 — 전송 대상 외 이동의 이력 보존 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100753).
- **문제**: 전송 성공(send/success)·rekey 시 dom_move가 포함된 탭마다 `DOM_MOVE_CLEAR_HISTORY {tabId}`를 keep 목록 없이 보내, content 이력이 해석 대기분만 남기고 모두 삭제된다. 전송 진행 중 커밋된(전송 대상이 아닌) 드래그도 이력에서 사라지고, 이후 해당 항목 삭제 시 revertById가 `DOM_MOVE_HISTORY_MISSING_WARNING`을 반환해 Undo할 수 없다.
- **목표**: 전송 성공 후에도 전송 대상이 아니었던 이동은 content 이력에 남아 Undo/항목 삭제(원복)가 정상 동작하고, store 탭 이력 카운트가 content 이력과 최종적으로 일치한다.
- **해결 방향(D-01)**: "전송 대상 외 이동의 이력 보존". `DOM_MOVE_CLEAR_HISTORY` 페이로드에 보존 목록(`keepMoveIds`)을 추가하고 content가 기존 `clear(keepMoveIds?)` keep 지원을 사용한다.
- **대상 패키지(D-02)**: c8595e9 Extension 제거에 따라 `packages/embed` 기준(HEAD 8f83bd0 embed 기준 재매핑).
- **인계 지시(intent)**: `z_skill_intent_to_specplan`으로 spec/plan 작성 → 전송 중 커밋 이동의 이력 보존 회귀 테스트(`effects.test.ts`·`install-content.test.ts`) 추가 후 구현(→ plan §2 Step 1). 권장 실행 순서 151403 → 151406 → 151404 중 첫 번째.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `DomMoveClearHistoryPayload`에 선택 필드 `keepMoveIds` 추가 및 파서 검증(embed 내부 메시지 계층).
  - effects의 send/success·rekey 경로(`sendRekeys`)에서 탭별 비전송 dom_move moveId keep 목록 계산·전달.
  - content의 CLEAR_HISTORY 처리에서 keep 목록과 해석 대기분을 합쳐 `clear(keep)` 호출.
  - send/success 처리 완료 후 store 탭 이력 카운트가 content 이력 카운트와 최종 일치(중첩 dispatch 덮어쓰기 해소).
  - 회귀 테스트.
- **Out-of-scope**
  - `packages/shared` 계약 변경(본 스키마는 embed 내부 메시지 `packages/embed/lib/messages`이며 shared 계약 아님).
  - 이력 상한 `MAX_DOM_MOVE_HISTORY = 50`·FIFO 의미 변경.
  - `packages/embed/lib/messages/background-router.ts:89` 수정(embed 런타임 미사용 — `lib/background/feature-router.ts`만 import, 그 feature-router의 비테스트 importer 없음).
  - 다른 INT-20261215-140844 후속 NOTE(사이드패널 재오픈 카운트·50건 초과 누락 등)는 별도 intent.

## 3. 영향 시스템 · 모듈 · 데이터
| 구분 | 경로:라인 | 사실 |
| :--- | :--- | :--- |
| effects 발신 | `packages/embed/lib/edit-store/effects.ts:100-122` | `const sendRekeys = (state: EditState, pairs` — CLEAR_HISTORY 발신 110-112(`{ tabId: item.tabId }`), keep 없음 |
| effects send/success | `packages/embed/lib/edit-store/effects.ts:212-213` | `case 'send/success':` / `sendRekeys(state, action.pairs)` |
| effects state 시점 | `packages/embed/lib/edit-store/effects.ts:126` | `const state = deps.getState();` — sendRekeys는 액션 적용 이전 state 수신 |
| 전송 목록 | `packages/embed/lib/edit-store/effects.ts:276` | `selectSendable(current, tabId)`(273-275 재진입 차단 `selectMoveEditLocked`) |
| moveId=changeId | `packages/embed/lib/edit-store/dom-move.ts:47` | `changeId: moveId` |
| reducer send/success | `packages/embed/lib/edit-store/reducer.ts:217-227` | `case 'send/success': {` / `ZERO_COUNTS`(223) 탭 카운트 0 |
| provider dispatch 순서 | `packages/embed/lib/edit-store/provider.tsx:101-104` | editReducer 계산(101) → `effectsRef.current?.handle(action, next)`(102) → `stateRef.current = next`(103) → `reactDispatch(action)`(104) |
| 페이로드 | `packages/embed/lib/messages/types.ts:319-323` | `export type DomMoveClearHistoryPayload` — keep 필드 없음, 상수 `:49` `DOM_MOVE_CLEAR_HISTORY:` |
| 파서 | `packages/embed/lib/messages/schemas.ts:738` | `export const parseDomMoveClearHistory` |
| content 처리 | `packages/embed/lib/messages/install-content.ts:426-428` | 핸들러 등록 411, `domMoveHistory.clear(new Set(pendingMoveResolves.keys()));`(427), `sendDomMoveHistoryUpdated(deps, domMoveHistory.counts());`(428) |
| 이력 clear | `packages/embed/lib/overlay/dom-move-history.ts:288-299` | `clear(keepMoveIds) {` — keep 295-298(`keepUndo`,`keepRedo`) undo·redo 양 스택 적용, 시그니처 `:64` `clear(keepMoveIds?: ReadonlySet<string>): void;` |
| MISSING 경고 | `packages/embed/lib/overlay/dom-move-history.ts:226-228` | `DOM_MOVE_HISTORY_MISSING_WARNING`(227) |
| 패널 수신 | `packages/embed/embed/InspectorPanel.tsx:449` | `if (type === FEATURE_MESSAGE_TYPES.DOM_MOVE_HISTORY_UPDATED)` → `domMove/historyUpdated` dispatch |
| 테스트 | `packages/embed/lib/messages/install-content.test.ts:1001` | `'keeps DOM on plain CLEAR_HISTORY and preserves moves still pending resolve'`(1005 주석) |
| 테스트 | `packages/embed/lib/edit-store/effects.test.ts:439` | `'sends only sendable drafts and dispatches rekeying on success'` |
| 테스트 | `packages/embed/lib/edit-store/dom-move.test.ts:335` | `'zeroes only the sent tab counts on send/success'` |
| 테스트 | `packages/embed/lib/overlay/dom-move-history.test.ts:457` | `'clear(keep) keeps entries for moves still pending resolve'` |
- **메시지 전달(동기 체인)**: 패널→content `provider.tsx:79-95` sendFeature → `embed/direct-runtime.ts:35` `options.getFeatures()?.handleMessage(message)` → `install-content.ts:643` `router.dispatch(message)`; content→패널 `install-content.ts:111-121` sendDomMoveHistoryUpdated → `session.ts:75-77` `runtime.emitToPanel` → `direct-runtime.ts:41-48` 리스너 동기 호출 → `InspectorPanel.tsx:271` `runtime.subscribe` → `storeRef.current.dispatch`. Service Worker 경유 없음.
- **데이터**: embed 내부 메시지 페이로드 선택 필드 1개 추가(하위 호환). 영속 데이터 변경 없음. 탭은 고정 `EMBED_TAB_ID`(`packages/embed/embed/constants.ts:4`), 리듀서 `moveHistoryByTab` 구조 유지.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (페이로드 확장)**: `DomMoveClearHistoryPayload`(`types.ts:319-323`)에 선택 필드 `keepMoveIds?: readonly string[]`를 추가한다. 필드 부재 시 현재 동작(해석 대기분만 보존)과 동일하다.
- **FR-2 (파서 검증)**: `parseDomMoveClearHistory`(`schemas.ts:738`)가 `keepMoveIds`를 문자열 배열로 검증하고 `expectedMoveIds`와 같은 상한(MAX_PENDING_QUEUE_SIZE)을 적용한다. 위반 시 기존 파서 실패 처리와 동일하게 거부한다.
- **FR-3 (keep 목록 계산·전달)**: `sendRekeys`(`effects.ts:100-122`, send/success `:212-213` 경유)에서 탭별로 "store에 남은 해당 탭 dom_move 항목의 moveId 중 이번 전송 pair의 `fromId`에 포함되지 않은 것"(hiddenByUndo 항목 포함)을 keep 목록으로 계산해 `DOM_MOVE_CLEAR_HISTORY {tabId, keepMoveIds}`로 보낸다. 계산 기준 state는 액션 적용 이전 state(`effects.ts:126`)임을 전제로 한다.
- **FR-4 (content 보존)**: content CLEAR_HISTORY 처리(`install-content.ts:426-428`)는 `keepMoveIds`와 `pendingMoveResolves` 키의 합집합으로 `domMoveHistory.clear(keep)`을 호출하고, 기존대로 `sendDomMoveHistoryUpdated(deps, domMoveHistory.counts())`(428)를 통지한다.
- **FR-5 (최종 카운트 정합)**: send/success 처리가 끝난 뒤 store `moveHistoryByTab`의 해당 탭 카운트는 content 이력 실제 카운트(보존 건수)와 일치해야 한다. `provider.tsx:101-104` 순서상 send/success effects 내 CLEAR_HISTORY → `install-content.ts:428` HISTORY_UPDATED가 중첩 dispatch로 먼저 반영되고, 바깥 send/success가 `stateRef`를 덮어써 `reducer.ts:223` `ZERO_COUNTS`가 최종값이 되는 경로(코드 판독 추론, 미실행)를 해소한다. 해소 방식은 §10 Q-1에서 확정한다.
- **FR-6 (회귀 테스트)**: `effects.test.ts`에 전송 중 커밋된 비전송 이동의 keep 전달 케이스, `install-content.test.ts:1001` 인접에 keepMoveIds 보존 케이스, 파서 상한 케이스, provider 경유 send/success 최종 카운트 케이스를 추가한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (패키지 경계)**: `packages/embed`만 수정, `packages/shared` 계약 변경 없음(AGENTS.md §4-1 의존 방향·§4-2). `DOM_MOVE_CLEAR_HISTORY` 페이로드 확장은 embed 내부 메시지 계층에서 처리한다.
- **NFR-2 (불변)**: 이력 상한 `MAX_DOM_MOVE_HISTORY = 50`·FIFO 의미 유지.
- **NFR-3 (하위 호환)**: `keepMoveIds` 미포함 메시지는 기존 동작과 동일(Reset 경로 `revert`·`expectedMoveIds` 처리 무변경).
- **NFR-4 (TS 제약)**: `enum` 금지·`as const` 유니언·`import type`(AGENTS.md §4-3), 단위 테스트 대상 옆 배치(§4-5).
- **NFR-5 (환경)**: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); HEAD 8f83bd0 embed 기준 재매핑(c8595e9 이후). 검증은 `pnpm --filter @csspicker/embed test`·`pnpm --filter @csspicker/embed typecheck`.

## 6. 인터페이스 · 데이터 스키마
- **확정**
  - `clear(keepMoveIds?: ReadonlySet<string>)`(`dom-move-history.ts:64`) 기존 API 재사용(시그니처 변경 없음). keep은 undo·redo 양 스택에 적용(295-298) — A-3 확정.
  - `packages/shared` 스키마 무변경.
- **초안**
  - `DomMoveClearHistoryPayload { tabId: number; revert?: boolean; expectedMoveIds?: readonly string[]; keepMoveIds?: readonly string[] }`.
  - `keepMoveIds`는 `revert !== true`(일반 clear) 경로에서만 의미를 가진다.
- **용어**: "비전송 이동" = 전송 시작 시 selectSendable(`effects.ts:276`) 결과에 없었거나 이번 전송 pair `fromId`에 포함되지 않은 해당 탭 dom_move moveId. 폐기 대안(intent D-01): 없음. 비채택: 전송분만 지우는 신규 이력 API(기존 `clear(keep)` 재사용으로 충분), background-router 포워딩 보완(embed 런타임 미사용).

## 7. 예외 · 엣지 케이스
- **E-1**: 전송 중 추가 드래그 1건 → 전송 성공 후 해당 이동 Undo/항목 삭제 시 `DOM_MOVE_HISTORY_MISSING_WARNING` 없이 원복.
- **E-2**: Undo로 숨겨진(`hiddenByUndo`) 미전송 항목 → keep에 포함되어 Redo 가능 유지. (공통 접점) INT-20261216-151404는 `redoCount === 0` 반영 시 숨김 초안을 정리하므로, 본 intent 미선행 시 send/success 후 `install-content.ts:428` HISTORY_UPDATED의 redoCount 0이 이 항목을 지울 수 있다 → 151403 선행 필요.
- **E-3**: keep 대상 0건 → `keepMoveIds` 생략 또는 빈 배열, 현재 동작과 동일.
- **E-4**: keep 수가 상한 초과 → 파서 거부를 피하도록 발신 측에서 이력 상한(50) 이내만 전달(상한 MAX_PENDING_QUEUE_SIZE 이하 전제).
- **E-5**: 해석 대기분과 keep 중복 → 합집합 처리.
- **E-6**: 50 FIFO 축출은 기존 의미 유지(제약). (공통 접점) INT-20261216-151406이 clear·revertAll에서 evicted 집합을 비우므로, clear(keep) 경로의 evicted 처리는 151406에서 합의(151406 spec §10).
- **E-7 (중첩 dispatch)**: send/success 중 동기 HISTORY_UPDATED가 먼저 반영되고 바깥 send/success가 덮어써 최종 카운트 0 → FR-5로 해소.

## 8. 수용 기준 (AC-n)
- **AC-1**: 전송 진행 중 커밋된 비전송 이동이 있을 때 send/success 후 발신되는 `DOM_MOVE_CLEAR_HISTORY`에 해당 moveId가 `keepMoveIds`로 포함된다(`effects.test.ts` 신규, 기존 `effects.test.ts:439` 통과 유지).
- **AC-2**: content가 `keepMoveIds`를 받은 CLEAR_HISTORY 처리 후 해당 이동이 이력에 남아 revertById가 `DOM_MOVE_HISTORY_MISSING_WARNING` 없이 원복한다(`install-content.test.ts` 신규).
- **AC-3**: `keepMoveIds` 미포함 CLEAR_HISTORY는 기존 동작과 동일하다(`install-content.test.ts:1001` 'keeps DOM on plain CLEAR_HISTORY and preserves moves still pending resolve' 통과).
- **AC-4**: 파서가 `keepMoveIds` 비문자열·상한 초과를 거부한다.
- **AC-5**: provider 경유 send/success 처리 완료 후(중첩 HISTORY_UPDATED 포함) store 탭 이력 카운트가 content 보존 건수와 일치하며 0으로 덮어써지지 않는다(신규 테스트; `dom-move.test.ts:335` 'zeroes only the sent tab counts on send/success'는 Q-1 결정에 맞춰 유지 또는 기대값 갱신).
- **AC-6**: 기존 `dom-move-history.test.ts:457`('clear(keep) keeps entries for moves still pending resolve') 포함 `pnpm --filter @csspicker/embed test`·`pnpm --filter @csspicker/embed typecheck` Exit 0, `packages/shared` diff 0건.

## 9. 가정과 리스크
- **결정 기록**
  - D-01(intent): INBOX 승격 1건 = 1 intent, 해결 방향은 "전송 대상 외 이동의 이력 보존"(keep 목록 전달 등 기법은 spec에서 설계) — 근거: 원 요구에 방향 명시 / 폐기 대안: 없음.
  - D-02(intent): c8595e9 Extension 제거에 따라 대상 패키지를 packages/embed로 재기준화(2026-12-16 사용자 요청).
  - 본 spec 확정 설계: 페이로드 `keepMoveIds` 추가 + 기존 `clear(keep)` 재사용.
- **가정(embed 사실로 정리)**
  - A-1 (무효): background-router 포워딩 가정은 embed 런타임이 `background-router.ts`를 사용하지 않으므로 무의미(동기 인메모리 `direct-runtime.ts:23` `createEmbedRuntime`).
  - A-2 (확정): 일반 CLEAR_HISTORY 처리 후 content는 이미 카운트를 통지한다(`install-content.ts:428`). 단 중첩 dispatch 덮어쓰기 문제(R-1).
  - A-3 (확정): `clear(keep)`의 keep은 undo·redo 두 스택 모두에 적용(`dom-move-history.ts:295-298`).
- **리스크**
  - R-1 (갱신): 순간 깜빡임이 아니라 `provider.tsx:101-104` 중첩 dispatch로 send/success가 HISTORY_UPDATED 반영을 덮어써 탭 카운트가 최종 0이 될 수 있다(코드 판독 추론, 미실행) → keep으로 이력을 보존해도 store 카운트 불일치 → FR-5·AC-5.
  - R-2: rekey 경로와 send/success 경로가 같은 탭에 CLEAR_HISTORY를 중복 발신하면 keep 목록도 동일해야 함 — 계산 함수 공용화.
  - R-3: 런타임 재현 미수행(정적 조사).
  - R-4 (공통 접점, 151404): 151404의 `redoCount === 0` 정리와 E-2 충돌 → 151403 선행(plan §5).
  - R-5 (공통 접점, 151406): 151406 evicted 집합과 clear(keep) 의미 상호작용 → 151406 spec §10에서 합의.
- **embed 재매핑(intent 반영 완료, D-02)**: `effects.ts:271`→`:276`, `effects.ts:212-214`→`:212-213`, `dom-move.test.ts:334`→`:335`, `dom-move-history.ts:283-294`→`:288-299`, `reducer.ts:216-225`→`:217-227`; 그 외 라인은 접두어만 `packages/extension/`→`packages/embed/`.

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` IDEA-20261216-100753 | §1 | §2 Step 1 | 일치 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 일치 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-3·4·5·§8 AC-1·2·5 | §3 | 일치 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3(embed 경로:라인) | §2 | 일치 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(embed만·shared 불변·동기 런타임·EMBED_TAB_ID·50 FIFO) | §5 NFR-1·2·§7 E-6 | §5 | 일치 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`·`- D-02:` | §9 결정 기록 | §5 | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:`(다른 NOTE·background-router 미사용) | §2 Out-of-scope | §5 | 일치 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01: … 폐기 대안: 없음` | §6 용어·비채택·§7 | §5 | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:` 2줄(HEAD `66d6200` / 8f83bd0 재매핑) | §5 NFR-5·§9 R-3 | §2·§4 | 일치 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·`- 참조:` provider 중첩 dispatch(추론) | §9 A-1~3·R-1·§10 Q-1 | §5 | 일치(spec에서 Q-1 신규 도출) |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`·`- 관련:`(실행 순서) | §1·§9 모의 독해 | §3·§6 | 일치 |

- **`경로:라인` 재실존**: zAgent-researcher 반환(HEAD 8f83bd0, ±0행) 사실만 인용, 작성 전 인용 라인 실존 재확인 완료.
- **원문 보존**: `DOM_MOVE_CLEAR_HISTORY {tabId}`, `DOM_MOVE_HISTORY_MISSING_WARNING`, `domMoveHistory.clear(new Set(pendingMoveResolves.keys()));`, `sendDomMoveHistoryUpdated(deps, domMoveHistory.counts());`, `MAX_DOM_MOVE_HISTORY = 50`, `IDEA-20261216-100753`, `66d6200`, `8f83bd0`, `c8595e9`, 검증 명령 원문 보존.
- **새 세션 모의 독해 판정**: 통과(조건부) — spec §3 embed 라인·§6 페이로드 초안·plan §2 Step만으로 테스트 선행 후 keep 전달·보존을 구현할 수 있으나, FR-5 해소 방식은 §10 Q-1 확정 후 착수.

## 10. 미해결 질문 (Open questions)
- [x] Q-1: FR-5 중첩 dispatch 최종 카운트 불일치 해소 방식 — (A) `reducer.ts:217-227` send/success에서 dom_move 탭 카운트를 `ZERO_COUNTS`로 덮지 않음(content HISTORY_UPDATED를 카운트 SSOT로 사용) / (B) `provider.tsx:101-104`에서 effects 실행 전 `stateRef.current = next` 반영 등 dispatch 순서 조정(provider 공용 동작 변경) / (C) send/success 처리 후 content 카운트 재통지. 어느 방식으로 확정할지(근거 파일로 확정 불가, 미실행 추론 기반). → 답변: (A) `reducer.ts:217-227` send/success에서 dom_move 탭 카운트를 `ZERO_COUNTS`로 덮지 않고 content HISTORY_UPDATED를 카운트 SSOT로 사용 (2026-12-16)
