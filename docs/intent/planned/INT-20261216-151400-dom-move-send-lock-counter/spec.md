# Spec: dom_move 전송 잠금(sending) boolean 조기 해제 보정
- Intent: [INT-20261216-151400](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:19:37+09:00

## 1. 개요
- **배경 및 문제**: 사이드패널 전송 잠금 `sending`(`packages/extension/lib/edit-store/types.ts:90` `readonly sending: boolean`)이 boolean이라, 전송 중 Send를 다시 누르면 첫 전송의 finally가 `send/end`로 `false`를 설정해(`packages/extension/lib/edit-store/effects.ts:270-286`) 두 번째 전송이 진행 중인데도 Reset·lockDomMove·Undo/Redo 잠금이 조기 해제된다. Send 버튼 `disabled`에는 `sending`이 포함되지 않아 이중 클릭 자체가 가능하다.
- **원 요구**: [IDEA-20261216-100750] dom_move 전송 잠금(sending)이 boolean이라 이중 전송 시 첫 전송 완료와 함께 조기 해제됨 — 카운터화 또는 전송 중 Send 버튼 비활성 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단).
- **확정 해결 방식(사용자 결정, 2026-12-16)**: 전송 중 Send 버튼 비활성 + `sendPending` 진입 시 `sending`이면 즉시 return 가드(이중 전송 자체 차단). `sending`은 boolean을 유지하며 카운터화하지 않는다.
- **목표**: 어떤 Send 진입점(BatchQueue·EditPanel × sidepanel·embed)에서도 전송 중 두 번째 전송이 시작되지 않아, 첫 전송이 끝날 때까지 `sending` 잠금이 정확히 유지된다.
- **인계 지시(intent)**: `dom-move.test.ts`에 이중 전송 회귀 테스트를 추가한 뒤 구현한다(→ plan §2 Step 1).

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `sendPending` 진입 가드(`sending === true`이면 `send/start` dispatch 없이 즉시 반환).
  - Send 버튼 비활성: sidepanel `BatchQueue`·`EditPanel`, embed `InspectorPanel`의 `EditPanel`·`BatchQueue` 4개 진입점.
  - 이중 전송·버튼 비활성 회귀 테스트 추가.
- **Out-of-scope**
  - `sending` 카운터화(사용자 결정으로 기각).
  - `packages/shared` 계약 변경.
  - INT-20261215-140844 후속 NOTE 중 다른 6건(Undo-Send 경합 INT-20261216-151402·SPA 원복 INT-20261216-151401·이력 보존 INT-20261216-151403 등)은 별도 intent. 출처 intent(done)는 재개하지 않는다.

## 3. 영향 시스템 · 모듈 · 데이터
- **상태·리듀서**
  - `packages/extension/lib/edit-store/types.ts:90` `readonly sending: boolean`, `INITIAL_EDIT_STATE` `types.ts:93-100`(sending:false 99행), 액션 `types.ts:154` `{ type: 'send/start' }`.
  - `packages/extension/lib/edit-store/reducer.ts:343-347` send/start→true, send/end→false(변경 없음).
- **전송 이펙트**
  - `packages/extension/lib/edit-store/effects.ts:270-286` sendPending이 send/start dispatch, finally에서 send/end(finally는 285에서 닫힘, 286은 sendPending 닫는 `},`).
  - 인터페이스 `packages/extension/lib/edit-store/effects.ts:35` `sendPending(tabId?: number): Promise<SendDraftsResult>`, `packages/extension/lib/edit-store/store-context.ts:23`(동일), `packages/extension/lib/edit-store/provider.tsx:250-251`(effectsRef 위임).
- **잠금 소비처(의미 유지)**: Reset `packages/extension/components/BatchQueue.tsx:97`, lockDomMove `packages/extension/components/BatchQueue.tsx:126`, `selectMoveEditLocked` `packages/extension/lib/edit-store/selectors.ts:86`(Undo/Redo).
- **Send 진입점**
  - sidepanel BatchQueue: `packages/extension/entrypoints/sidepanel/App.tsx:1276` `<BatchQueue`, `:1281` `onSend={() => void handleSend()}`, `:1283` `sending={selectMoveEditLocked(store.state)}`, `:1291` `sendDisabled={runActive}`. BatchQueue props `packages/extension/components/BatchQueue.tsx:23`(sending), `:27`(sendDisabled), Send 버튼 `packages/extension/components/BatchQueue.tsx:62-63,103` `disabled={!canSend || sendDisabled}`.
  - sidepanel EditPanel: handleSend 호출 `App.tsx` 1212·1249, sendDisabled는 `packages/extension/entrypoints/sidepanel/App.tsx:1214,1251,1291`의 runActive뿐. EditPanel 버튼 `packages/extension/components/EditPanel.tsx:102,248` `disabled={blockReason !== null || sendDisabled}` — sending 미포함.
  - embed: sendPending 호출 `packages/extension/entrypoints/embed/InspectorPanel.tsx:482`(handleSend 480), handleSend 호출 InspectorPanel 598(EditPanel)·621(BatchQueue). InspectorPanel BatchQueue는 `sending=`(623)만, sendDisabled 미전달.
  - sendPending 호출처(테스트 제외)는 `App.tsx:1111`(handleSend 1099)과 `InspectorPanel.tsx:482` 2곳 — sendPending 가드는 모든 진입점을 커버한다.
- **데이터**: 영속 데이터·메시지 스키마 변경 없음.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (sendPending 진입 가드)**: `sendPending` 진입 시 최신 상태의 `sending`이 `true`이면 `send/start`를 dispatch하지 않고 전송·rekey·`send/end` 없이 즉시 반환한다. 반환값은 `SendDraftsResult` 형식의 "전송 0건" 결과로 한다(§9 가정 A-1).
- **FR-2 (Send 버튼 비활성)**: 전송 중(`sending === true`)에는 4개 Send 진입점 버튼이 모두 `disabled`가 된다.
  - BatchQueue: Send 버튼 `disabled` 식에 `sending` prop을 포함한다(`BatchQueue.tsx:103`) — sidepanel·embed 양쪽에 적용된다.
  - EditPanel: 호스트(sidepanel `App.tsx` 1214·1251, embed `InspectorPanel.tsx` 598 부근)가 전달하는 `sendDisabled`에 전송 중 상태를 OR로 결합한다(§9 가정 A-2).
- **FR-3 (잠금 의미 유지)**: `sending` 타입은 boolean을 유지하고 `reducer.ts:343-347` send/start·send/end 동작, Reset(`BatchQueue.tsx:97`)·lockDomMove(`BatchQueue.tsx:126`)·`selectMoveEditLocked`(`selectors.ts:86`) 잠금 의미를 변경하지 않는다.
- **FR-4 (회귀 테스트)**: `dom-move.test.ts`에 이중 `sendPending` 시나리오(첫 전송 미완료 중 두 번째 호출)를, `BatchQueue.test.tsx`에 `sending` 시 Send 비활성 케이스를, EditPanel 비활성 케이스를 대상 옆 테스트에 추가한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (패키지 경계)**: `packages/extension`만 수정하고 `packages/shared` 계약 변경 없음(AGENTS.md §4-1 의존 방향 유지, Node 내장 모듈 import 금지).
- **NFR-2 (TS 제약)**: `enum` 금지·`as const` 유니언, `import type` 사용(AGENTS.md §4-3). 단위 테스트는 대상 옆 `*.test.ts(x)`.
- **NFR-3 (최신 상태 판정)**: 가드는 렌더 클로저의 오래된 state가 아닌 dispatch 직전 최신 state 기준으로 판정해 같은 프레임 내 이중 클릭에도 동작해야 한다.
- **NFR-4 (환경)**: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`). 검증은 단위 테스트 기준.

## 6. 인터페이스 · 데이터 스키마
- **확정**: 공개 인터페이스 `sendPending(tabId?: number): Promise<SendDraftsResult>`(`effects.ts:35`, `store-context.ts:23`) 시그니처 변경 없음. `EditState.sending: boolean` 유지. 메시지·`packages/shared` 스키마 변경 없음.
- **초안**: EditPanel 비활성은 기존 `sendDisabled` prop 재사용(신규 prop 추가 없음). BatchQueue는 기존 `sending` prop(`BatchQueue.tsx:23`)을 Send 버튼 `disabled`에도 반영.
- **용어**: "이중 전송" = 첫 `sendPending`의 finally 이전에 두 번째 `sendPending`이 호출되는 경우. 기각 접근: `sending` 카운터화(D-01 이후 사용자 결정으로 폐기).

## 7. 예외 · 엣지 케이스
- **E-1**: 같은 프레임 내 Send 2회 클릭(버튼 비활성 반영 전) → FR-1 가드가 두 번째 호출을 차단.
- **E-2**: sidepanel과 embed가 서로 다른 store 인스턴스인 경우 각 store 내에서만 가드가 적용된다(교차 차단은 범위 밖).
- **E-3**: `runActive`로 이미 비활성인 상태에서 전송 중 결합 — OR 결합이므로 기존 동작 유지.
- **E-4**: 첫 전송이 예외로 종료 → 기존 finally가 `send/end`로 해제(변경 없음), 이후 Send 재활성.
- **E-5**: 전송 중 Reset·DOM 이동·Undo/Redo 잠금은 기존 `sending` 의미대로 유지(제약: 기존 잠금 의미 유지).

## 8. 수용 기준 (AC-n)
- **AC-1**: 첫 `sendPending`이 진행 중일 때 두 번째 `sendPending`을 호출하면 `send/start`는 1회만 dispatch되고 전송 함수도 1회만 호출되며, `sending`은 첫 전송 종료까지 `true`를 유지한다(`dom-move.test.ts` 신규 케이스).
- **AC-2**: `BatchQueue`에 `sending={true}`를 주면 Send 버튼이 `disabled`이다(`BatchQueue.test.tsx` 신규 케이스).
- **AC-3**: 전송 중 sidepanel·embed EditPanel의 Send 버튼이 `disabled`이다(대상 옆 테스트 신규 케이스).
- **AC-4**: 기존 테스트 `dom-move.test.ts:353`('wraps sendPending with send/start and send/end…')·`:378`('ignores dom_move undo while sending')·`BatchQueue.test.tsx:104`('disables Reset while sending (FR-09.2)')·`effects.test.ts:439`('sends only sendable drafts…')를 포함해 `pnpm --filter @csspicker/extension test`가 통과한다.
- **AC-5**: `pnpm --filter @csspicker/extension typecheck`가 통과하고 `packages/shared` diff가 0건이다.

## 9. 가정과 리스크
- **결정 기록**
  - D-01(intent): INBOX 승격 1건 = 1 intent, 해결 방식은 미해결 질문으로 남김 — 근거: 원 요구가 두 대안 병기 / 폐기 대안: 추측으로 한 방식 확정.
  - 사용자 결정(2026-12-16, intent 미해결 질문 `[x]`): Send 비활성 + sendPending 가드, boolean 유지 — 폐기 대안: 카운터화.
- **가정**
  - A-1: 가드 반환값은 `SendDraftsResult`의 기존 "전송 대상 0건" 결과 형식을 재사용한다(구체 필드는 착수 시 타입 정의 확인 후 확정, 신규 필드 추가 없음).
  - A-2: EditPanel 비활성은 호스트에서 `sendDisabled`에 전송 중 상태를 OR 결합하는 방식으로 한다(EditPanel 내부 props 확장 대비 변경 최소). embed EditPanel(598)의 현재 `sendDisabled` 전달 여부는 착수 시 확인.
  - A-3: sidepanel BatchQueue의 `sending` prop 값은 `selectMoveEditLocked(store.state)`(`App.tsx:1283`)이며 Send 비활성도 같은 값을 따른다.
- **리스크**
  - R-1: 가드가 오래된 클로저 state를 읽으면 동일 프레임 이중 클릭을 놓칠 수 있음 → NFR-3, AC-1 테스트로 고정.
  - R-2: INT-20261216-151402(Undo-Send 경합)도 sendPending 진입부를 수정할 예정 → 병행 착수 시 충돌 가능, 순차 머지 권장.
  - R-3: 런타임 재현 미수행(정적 조사) — 실제 브라우저 이중 클릭 체감은 미검증.
- **참고(드리프트 아님)**: intent의 `effects.ts:270-286`은 재실존 일치하며, finally 종료는 285·286은 sendPending 닫는 `},`이다.
- **11범주 인계 대조표**

| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` IDEA-20261216-100750 | §1 원 요구 | §2 Step 1 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-1~3·§8 AC-1~3 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-1·2·§7 E-5 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` + 미해결 질문 `[x]` | §9 결정 기록 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01: … 폐기 대안`, 카운터화 기각 | §6 용어·§7 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-4·§9 R-3 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(전부 `[x]`)·`## 제약` | §9 가정·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 기록 |

- **모의 독해 판정**: 통과 — 새 세션이 spec §3 진입점 목록·§4 FR·plan §2 Step만으로 테스트 선행 후 가드·버튼 비활성 구현과 검증 명령 실행이 가능하다.

## 10. 미해결 질문 (Open questions)
- 없음
