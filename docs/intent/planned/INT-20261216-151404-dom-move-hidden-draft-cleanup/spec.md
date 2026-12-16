# Spec: Undo로 숨긴 dom_move 초안의 Redo 불가 후 메모리 정리
- Intent: [INT-20261216-151404](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T22:33:54+09:00

## 1. 개요
- **원 요구**: [IDEA-20261216-100754] Undo로 숨긴 dom_move 초안이 Redo 불가 상태 후에도 메모리에 잔류 — 정리 시점 추가 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100754).
- **문제**: Undo된 dom_move 초안은 `hiddenByUndo: true`로 토글만 되어 `state.items`에 남는다. content에서 새 이동 push로 redo 스택이 비워져 Redo가 불가능해진 뒤에도 store가 이를 반영해 정리하는 경로가 없다. embed에서는 provider에 `tabs`가 연결되지 않아 제거 시점이 사실상 Reset뿐이라 불필요한 초안이 누적된다(화면·전송에서만 제외).
- **목표**: Redo가 불가능해진 숨김 초안을 store에서 제거한다. 화면·전송 동작은 기존과 동일하게 유지한다.
- **설계 요지(권장안 확정, 기존 결정 보존)**: InspectorPanel이 이미 수신해 `domMove/historyUpdated`로 수렴시키는 이력 카운트(`redoCount`)를 정리 트리거로 사용한다. 탭의 `redoCount === 0`을 반영할 때 해당 탭의 `hiddenByUndo: true` dom_move 초안을 제거한다. content→패널 메시지 페이로드에 신규 필드·신규 메시지를 추가하지 않는다(§9 A-01).
- **대상 패키지(D-02)**: c8595e9 Extension 제거에 따라 `packages/embed` 기준(HEAD 8f83bd0 embed 기준 재매핑).
- **인계 지시(intent 원문)**: `z_skill_intent_to_specplan`으로 spec/plan 작성 → redo 스택 초기화 통지·숨김 초안 제거 회귀 테스트 추가 후 구현. 권장 실행 순서 151403 → 151406 → 151404 중 마지막.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `packages/embed/lib/edit-store/reducer.ts` `domMove/historyUpdated` case(352-367)에서 `redoCount === 0`이면 해당 탭의 숨김 dom_move 초안 제거.
  - 회귀 테스트: redo 불가 시 제거 / redo 가능 시 보존 / 다른 탭(moveHistoryByTab 키) 무영향.
- **Out-of-scope**
  - `packages/shared` 계약 변경(AGENTS.md §4-1·§4-2).
  - `DomMoveHistoryUpdatedPayload`·`DomMoveCommittedPayload`에 redo 비움 전용 필드 추가(§9 A-01 폐기 대안).
  - 다른 INT-20261215-140844 후속 NOTE(별도 intent).
  - Reset 기존 제거 경로 변경, provider `tabs` 연결(탭 이동·탭 닫힘 경로 신설).

## 3. 영향 시스템 · 모듈 · 데이터
| 구분 | 경로:라인 | 사실 |
| :--- | :--- | :--- |
| 초안 필드 | `packages/embed/lib/edit-store/types.ts:73` | `readonly hiddenByUndo?: boolean;` — state.items 잔류 |
| 이력 액션 | `packages/embed/lib/edit-store/types.ts:158` | `readonly type: 'domMove/historyUpdated';` |
| 리듀서 case | `packages/embed/lib/edit-store/reducer.ts:352-367` | `case 'domMove/historyUpdated': {`(352), `setTabMoveCounts`(353) — 정리 로직 삽입 지점 |
| 리듀서 토글 | `packages/embed/lib/edit-store/reducer.ts:357-366` | `if (action.revertedMoveId !== undefined)` / `hiddenByUndo: true` 토글만 |
| 기존 제거 경로 | `packages/embed/lib/edit-store/reducer.ts:101-104` | `const dropTabDrafts = (state: EditState, tabId: number)` — Reset |
| tabs 미연결 | `packages/embed/lib/edit-store/provider.tsx:66` | `tabs` prop — embed-app 미전달(탭 이동·탭 닫힘 미연결) |
| 화면 제외 | `packages/embed/lib/edit-store/selectors.ts:15` | `item.hiddenByUndo !== true` |
| content 이력 push | `packages/embed/lib/overlay/dom-move-history.ts:167-171` | push, `redoStack.length = 0;`(168) |
| redoStack 비움 지점 | `packages/embed/lib/overlay/dom-move-history.ts:168,241,281,291` | `redoStack.length = 0;` 4곳 |
| 통지 페이로드 | `packages/embed/lib/messages/types.ts:341-348` | `export type DomMoveHistoryUpdatedPayload` — redo 비움 전용 필드 없음 |
| 커밋 페이로드 | `packages/embed/lib/messages/types.ts:326-338` | `export type DomMoveCommittedPayload` / `historyCounts`(332) |
| 패널 수신(COMMITTED) | `packages/embed/embed/InspectorPanel.tsx:437-442` | 분기 422 `if (type === FEATURE_MESSAGE_TYPES.DOM_MOVE_COMMITTED)`, `type: 'domMove/historyUpdated',`(438), tabId 고정 `EMBED_TAB_ID`(439) |
| 패널 수신(HISTORY_UPDATED) | `packages/embed/embed/InspectorPanel.tsx:449, 454-465` | `if (type === FEATURE_MESSAGE_TYPES.DOM_MOVE_HISTORY_UPDATED)` → `domMove/historyUpdated` 수렴 |
| 탭 상수 | `packages/embed/embed/constants.ts:4` | `export const EMBED_TAB_ID = 1 as const;` |
| 테스트 | `packages/embed/lib/overlay/dom-move-history.test.ts:81` | `'clears redo stack when a new move is pushed'` |
| 테스트 | `packages/embed/lib/edit-store/dom-move.test.ts:48` | `describe('edit-store dom_move integration'` |
| 테스트 | `packages/embed/lib/edit-store/types.test.ts` | intent 기록 테스트 파일(존재) |
- **데이터**: `EditState.items` 중 `hiddenByUndo: true`인 dom_move 초안(탭 단위, embed는 `EMBED_TAB_ID` 단일 탭이나 리듀서 `moveHistoryByTab` 구조 유지).

## 4. 기능 요구사항 (FR-n)
- **FR-01**: 리듀서가 `domMove/historyUpdated`로 특정 탭의 이력 카운트를 반영할 때 `redoCount === 0`이면 해당 탭의 `hiddenByUndo: true` dom_move 초안을 `state.items`에서 제거한다.
- **FR-02**: `redoCount > 0`이면 해당 탭의 숨김 초안을 보존한다(Redo 시 복원 가능해야 함).
- **FR-03**: 제거는 해당 탭에 한정하며 다른 탭 초안·비숨김 초안·스타일 초안은 변경하지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01**: `packages/embed`만 수정하고 `packages/shared` 계약은 변경하지 않는다(AGENTS.md §4-1 의존 방향·§4-2).
- **NFR-02**: 리듀서는 순수 함수로 유지하고, 제거 대상이 없으면 기존 상태 참조를 그대로 반환해 불필요한 재렌더를 만들지 않는다.
- **NFR-03**: TS 문법 제약(`as const` 유니언, `import type`) 준수(AGENTS.md §4-3).
- **NFR-04 (환경)**: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); HEAD 8f83bd0 embed 기준 재매핑(c8595e9 이후). 검증은 `pnpm --filter @csspicker/embed test`·`pnpm --filter @csspicker/embed typecheck`.

## 6. 인터페이스 · 데이터 스키마
- **확정**: 메시지 스키마(`packages/embed/lib/messages/types.ts:326-338`, `:341-348`) 변경 없음. 액션 타입 추가 없음(기존 `domMove/historyUpdated` 반영 경로 재사용).
- **초안**: 리듀서 내부 헬퍼(예: `pruneUnredoableHiddenMoves(state, tabId)`) — 이름은 구현 시 확정, named export 불필요(리듀서 내부 함수).
- **기각 접근**: 페이로드 redo 비움 전용 필드 추가(A-01), provider `tabs` 연결로 탭 경로 정리(범위 밖).

## 7. 예외 · 엣지 케이스
- **E-01**: 숨김 초안이 없는 탭에서 `redoCount === 0` 수신 → 상태 변경 없음(NFR-02).
- **E-02**: 탭 결정 — embed 패널은 두 수신 경로 모두 고정 `EMBED_TAB_ID`로 dispatch(`InspectorPanel.tsx:439`). 탭을 결정할 수 없으면 제거하지 않는다.
- **E-03**: Undo 직후(`redoCount ≥ 1`) → 숨김 초안 보존(FR-02).
- **E-04**: 전송 중(`sending`) 카운트 수신 → 숨김 초안은 이미 전송 대상이 아니므로 제거해도 전송 결과에 영향 없음.
- **E-05 (제약)**: Redo 가능 상태의 숨김 초안은 제거하면 안 된다.
- **E-06 (공통 접점, 151403)**: 151403 미선행 시 send/success 후 `packages/embed/lib/messages/install-content.ts:428` HISTORY_UPDATED는 keep 없이 clear된 이력의 redoCount 0을 보내므로, 151403 E-2(hiddenByUndo 미전송 항목 Redo용 보존)가 지키려는 숨김 초안을 본 FR-01이 제거하게 된다 → 151403 선행 필요(plan §5, §10 Q-1).
- **E-07 (중첩 dispatch)**: `packages/embed/lib/edit-store/provider.tsx:101-104` 순서상 send/success 중 동기 HISTORY_UPDATED가 먼저 반영될 수 있다. 본 정리는 `domMove/historyUpdated` case에서만 수행하므로 send/success `ZERO_COUNTS`(reducer.ts:223) 자체는 정리 트리거가 아니다.

## 8. 수용 기준 (AC-n)
- **AC-01**: Undo로 숨김 초안이 생긴 탭에 `redoCount: 0` 카운트가 `domMove/historyUpdated`로 반영되면 해당 초안이 `state.items`에서 사라진다(`dom-move.test.ts:48` describe 내 단위 테스트).
- **AC-02**: `redoCount ≥ 1` 반영 시 숨김 초안이 유지되고, 다른 탭 초안은 두 경우 모두 불변이다(단위 테스트).
- **AC-03**: `pnpm --filter @csspicker/embed test`·`pnpm --filter @csspicker/embed typecheck` Exit 0.

## 9. 가정과 리스크
- **A-01 (권장안 확정, 기존 결정 보존)**: redoStack 비움 지점(push 168, revertById 241, revertAll·clear 281/291)은 모두 전체 비움이므로, `redoCount === 0`이면 그 탭의 모든 숨김 초안이 Redo 불가로 판정 가능하다. 신규 메시지 없이 기존 redoCount 사용. 폐기 대안: `DomMoveHistoryUpdatedPayload`에 redo 비움 전용 필드 추가.
- **A-02 (확정)**: COMMITTED(`InspectorPanel.tsx:437-442`)·HISTORY_UPDATED(`InspectorPanel.tsx:449, 454-465`) 두 수신 경로 모두 `domMove/historyUpdated` 하나로 수렴 → 정리 로직은 reducer case 352-367 한 곳에 둔다.
- **R-01**: 메시지 순서 역전으로 오래된 `redoCount: 0`이 늦게 반영될 위험 — embed는 동기 인메모리 체인(`packages/embed/embed/direct-runtime.ts:23` `createEmbedRuntime`)이라 비동기 역전 위험은 낮으나 중첩 dispatch 순서(E-07)는 존재 → 회귀 테스트로 Undo→카운트 순서 고정.
- **R-02**: 런타임 재현 미수행(정적 조사).
- **R-03 (공통 접점, 151403)**: E-06 충돌 — 151403 선행 또는 동일 변경 묶음 권장. 두 intent 모두 `reducer.ts` setTabMoveCounts 주변(151404 352-367, 151403 217-227)과 `dom-move.test.ts`(151404 48, 151403 335)를 수정하므로 병합 충돌 주의.
- **R-04 (공통 접점, 151406)**: `packages/embed/lib/overlay/dom-move-history.ts` 동일 파일(본 intent는 redo 비움 지점 참조만, 수정 없음).
- **D-01 (intent)**: INBOX 승격 1건 = 1 intent, 해결 방향은 "정리 시점 추가"(통지 메시지·정리 트리거는 spec에서 설계) — 본 spec은 기존 `redoCount`를 트리거로 확정.
- **D-02 (intent)**: c8595e9 Extension 제거에 따라 대상 패키지를 packages/embed로 재기준화(2026-12-16 사용자 요청).
- **embed 재매핑(intent 반영 완료)**: `entrypoints/sidepanel/App.tsx:740-745` → `packages/embed/embed/InspectorPanel.tsx:437-442`, `dom-move.test.ts:47` → `:48`, `dom-move-history.ts:174-176` → `:167-171`(168); "탭 이동·탭 닫힘" 제거 경로 → embed 미연결(사실상 Reset뿐).

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` IDEA-20261216-100754 | §1 | §2 | 일치 |
| ② 문제·영향 | `## 문제`(사실상 Reset뿐) | §1·§2 | §5 | 일치 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-01~03·§8 AC-01~03 | §3 | 일치 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3(embed 경로:라인) | §2 | 일치 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(embed만·shared 불변·EMBED_TAB_ID·Redo 가능 초안 보존) | §5 NFR-01·§7 E-02·E-05 | §5 | 일치 |
| ⑥ 결정 `D-n` | `- D-01:`·`- D-02:` | §9 D-01·D-02·A-01 | §5 | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 일치 |
| ⑧ 용어·기각 접근 | `- D-01` 폐기 대안 없음 | §6 기각 접근·§9 A-01 | §5 | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:` 2줄 | §5 NFR-04·§9 R-02 | §2·§4 | 일치 |
| ⑩ 미확정·가정 | `## 미해결 질문` 없음·`- 관련:` 151403 충돌 | §9 A-01·A-02·R-03·§10 Q-1 | §5 | 일치(spec에서 Q-1 신규 도출) |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`·`- 관련:` | §1·§9 모의 독해 | §3·§6 | 일치 |

- **`경로:라인` 재실존**: zAgent-researcher 반환(HEAD 8f83bd0, ±0행) 사실만 인용, 작성 전 인용 라인 실존 재확인 완료.
- **원문 보존**: `hiddenByUndo: true`, `redoStack.length = 0;`, `'domMove/historyUpdated'`, `EMBED_TAB_ID = 1 as const`, `IDEA-20261216-100754`, `66d6200`, `8f83bd0`, `c8595e9`, 검증 명령 원문 보존.
- **새 세션 모의 독해 판정**: 통과 — spec/plan만으로 리듀서 정리 로직·회귀 테스트·검증 명령까지 실행 가능(착수 순서는 Q-1 확정 후).

## 10. 미해결 질문 (Open questions)
- [x] Q-1: INT-20261216-151403 선행을 본 intent 착수의 차단 조건으로 둘지(151403 done 전 착수 금지), 권고로만 두고 단독 착수 시 E-06 충돌(send/success 후 redoCount 0으로 Redo용 숨김 초안 제거)을 감수·별도 보완할지. → 답변: 차단 조건 — INT-20261216-151403 done 전 본 intent 착수 금지 (2026-12-16)
