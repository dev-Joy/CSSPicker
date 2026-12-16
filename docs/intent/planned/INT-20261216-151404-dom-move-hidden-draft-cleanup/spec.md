# Spec: Undo로 숨긴 dom_move 초안의 Redo 불가 후 메모리 정리
- Intent: [INT-20261216-151404](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:14:04+09:00

## 1. 개요
- **원 요구**: [IDEA-20261216-100754] Undo로 숨긴 dom_move 초안이 Redo 불가 상태 후에도 메모리에 잔류 — 정리 시점 추가 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100754).
- **문제**: Undo된 dom_move 초안은 `hiddenByUndo: true`로 토글만 되어 `state.items`에 남는다. content에서 새 이동 push로 redo 스택이 비워져 Redo가 불가능해진 뒤에도 사이드패널이 이를 반영해 정리하는 경로가 없어, Reset·탭 이동·탭 닫힘 전까지 불필요한 초안이 누적된다(화면·전송에서만 제외).
- **목표**: Redo가 불가능해진 숨김 초안을 store에서 제거한다. 화면·전송 동작은 기존과 동일하게 유지한다.
- **설계 요지(권장안 확정)**: 사이드패널이 이미 수신하는 이력 카운트(`redoCount`)를 정리 트리거로 사용한다. 탭의 `redoCount === 0`을 반영할 때 해당 탭의 `hiddenByUndo: true` dom_move 초안을 제거한다. content→사이드패널 메시지 페이로드에 신규 필드를 추가하지 않는다(§9 A-01).
- **인계 지시(intent 원문)**: `z_skill_intent_to_specplan`으로 spec/plan 작성 → redo 스택 초기화 통지·숨김 초안 제거 회귀 테스트 추가 후 구현.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `packages/extension/lib/edit-store/` 리듀서에서 이력 카운트 반영 시 `redoCount === 0`이면 해당 탭의 숨김 dom_move 초안 제거.
  - 회귀 테스트: redo 불가 시 제거 / redo 가능 시 보존 / 다른 탭 무영향.
- **Out-of-scope**
  - `packages/shared` 계약 변경(AGENTS.md §4-1).
  - `DomMoveHistoryUpdatedPayload`·`DomMoveCommittedPayload`에 redo 비움 전용 필드 추가(§9 A-01 폐기 대안).
  - 다른 INT-20261215-140844 후속 NOTE(별도 intent: 151400~151403, 151405, 151406).
  - Reset·탭 이동·탭 닫힘 기존 제거 경로 변경.

## 3. 영향 시스템 · 모듈 · 데이터
| 구분 | 경로:라인 | 사실 |
| :--- | :--- | :--- |
| 초안 필드 | `packages/extension/lib/edit-store/types.ts:73` | `hiddenByUndo?: boolean` — state.items 잔류 |
| 리듀서 토글 | `packages/extension/lib/edit-store/reducer.ts:357-366` | 숨김 토글만 수행 |
| 화면 제외 | `packages/extension/lib/edit-store/selectors.ts:15` | 화면에서만 제외 |
| 기존 제거 경로 | `packages/extension/lib/edit-store/reducer.ts:101-104` | Reset(dropTabDrafts) |
| 이력 액션 | `packages/extension/lib/edit-store/types.ts:158` | `'domMove/historyUpdated'` |
| content 이력 push | `packages/extension/lib/overlay/dom-move-history.ts:167-171` | push, `redoStack.length = 0`은 168행 |
| redoStack 비움 지점 | `packages/extension/lib/overlay/dom-move-history.ts` 168·241·281·291 | push(168), revertById(241), revertAll·clear(281/291) |
| 통지 페이로드 | `packages/extension/lib/messages/types.ts:341-348` | `DomMoveHistoryUpdatedPayload` 필드 `tabId?`, `undoCount`, `redoCount`, `revertedMoveId?`, `reappliedMoveId?`, `warning?` — redo 비움 전용 필드 없음 |
| 커밋 페이로드 | `packages/extension/lib/messages/types.ts:326-338` | `DomMoveCommittedPayload` `historyCounts{undoCount,redoCount}`, `undone?` |
| 사이드패널 수신 | `packages/extension/entrypoints/sidepanel/App.tsx:740-745` | COMMITTED historyCounts 수신 |
| 테스트 | `packages/extension/lib/overlay/dom-move-history.test.ts:81` | 'clears redo stack when a new move is pushed' |
| 테스트 | `packages/extension/lib/edit-store/dom-move.test.ts:47` | describe 'edit-store dom_move integration' |
| 테스트 | `packages/extension/lib/edit-store/types.test.ts` | intent 기록 테스트 파일 |
- **데이터**: `EditState.items` 중 `hiddenByUndo: true`인 dom_move 초안(탭 단위).

## 4. 기능 요구사항 (FR-n)
- **FR-01**: 리듀서가 특정 탭의 이력 카운트를 반영할 때 `redoCount === 0`이면 해당 탭의 `hiddenByUndo: true` dom_move 초안을 `state.items`에서 제거한다.
- **FR-02**: `redoCount > 0`이면 해당 탭의 숨김 초안을 보존한다(Redo 시 복원 가능해야 함).
- **FR-03**: 제거는 해당 탭에 한정하며 다른 탭 초안·비숨김 초안·스타일 초안은 변경하지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01**: `packages/extension`만 수정하고 `packages/shared` 계약은 변경하지 않는다(AGENTS.md §4-1).
- **NFR-02**: 리듀서는 순수 함수로 유지하고, 제거 대상이 없으면 기존 상태 참조를 그대로 반환해 불필요한 재렌더를 만들지 않는다.
- **NFR-03**: TS 문법 제약(`as const` 유니언, `import type`) 준수(AGENTS.md §4-3).
- **NFR-04 (환경)**: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`). 검증은 `pnpm --filter @csspicker/extension test`·`pnpm --filter @csspicker/extension typecheck`.

## 6. 인터페이스 · 데이터 스키마
- **확정**: 메시지 스키마(`packages/extension/lib/messages/types.ts:326-338`, `:341-348`) 변경 없음. 액션 타입 추가 없음(기존 이력 카운트 반영 경로 재사용).
- **초안**: 리듀서 내부 헬퍼(예: `pruneUnredoableHiddenMoves(state, tabId)`) — 이름은 구현 시 확정, named export 불필요(리듀서 내부 함수).

## 7. 예외 · 엣지 케이스
- **E-01**: 숨김 초안이 없는 탭에서 `redoCount === 0` 수신 → 상태 변경 없음(NFR-02).
- **E-02**: 페이로드 `tabId?` 누락 시 → 기존 카운트 반영 경로가 사용하는 탭 결정 규칙을 그대로 따르고, 탭을 결정할 수 없으면 제거하지 않는다.
- **E-03**: Undo 직후(`redoCount ≥ 1`) → 숨김 초안 보존(FR-02).
- **E-04**: 전송 중(`sending`) 카운트 수신 → 숨김 초안은 이미 전송 대상이 아니므로 제거해도 전송 결과에 영향 없음.
- **E-05 (제약)**: Redo 가능 상태의 숨김 초안은 제거하면 안 된다.

## 8. 수용 기준 (AC-n)
- **AC-01**: Undo로 숨김 초안이 생긴 탭에 `redoCount: 0` 카운트가 반영되면 해당 초안이 `state.items`에서 사라진다(단위 테스트).
- **AC-02**: `redoCount ≥ 1` 반영 시 숨김 초안이 유지되고, 다른 탭 초안은 두 경우 모두 불변이다(단위 테스트).
- **AC-03**: `pnpm --filter @csspicker/extension test`·`pnpm --filter @csspicker/extension typecheck` Exit 0.

## 9. 가정과 리스크
- **A-01 (권장안 확정)**: redoStack 비움 지점(push 168, revertById 241, revertAll·clear 281/291)은 모두 전체 비움이므로, `redoCount === 0`이면 그 탭의 모든 숨김 초안이 Redo 불가로 판정 가능하다. 폐기 대안: `DomMoveHistoryUpdatedPayload`에 redo 비움 전용 필드 추가(메시지 스키마 확장 불필요).
- **A-02**: COMMITTED(`App.tsx:740-745`)·HISTORY_UPDATED 수신 시 카운트가 리듀서에 반영되는 경로가 존재한다(구현 착수 시 해당 dispatch 지점을 확인하고, 카운트 반영 액션에 정리 로직을 둔다).
- **R-01**: content와 사이드패널 간 메시지 순서가 뒤바뀌면 오래된 `redoCount: 0`이 늦게 도착해 Redo 가능 초안을 제거할 수 있다 → 기존 카운트 반영과 같은 순서 보장에 의존, 회귀 테스트로 Undo→카운트 순서 고정.
- **R-02**: 런타임 재현 미수행(정적 조사).
- **D-01 (intent)**: INBOX 승격 1건 = 1 intent, 해결 방향은 "정리 시점 추가"(통지 메시지·정리 트리거는 spec에서 설계) — 본 spec은 기존 `redoCount`를 트리거로 확정.
- **intent 기록 드리프트**: `packages/extension/lib/overlay/dom-move-history.ts:174-176` → `packages/extension/lib/overlay/dom-move-history.ts:167-171`(push; `redoStack.length = 0`은 168행, 174-176은 현재 undo() 시작부)

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` IDEA-20261216-100754 | §1 | §2 | 일치 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 일치 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-01~03·§8 AC-01~03 | §3 | 일치 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 | §2 | 일치(드리프트 1건 실제 라인 반영) |
| ⑤ 제약·금지·불변 계약 | `## 제약` (shared 변경 없음, Redo 가능 초안 보존) | §5 NFR-01·§7 E-05 | §5 | 일치 |
| ⑥ 결정 `D-n` | `- D-01:` | §9 D-01·A-01 | §5 | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 일치 |
| ⑧ 용어·기각 접근 | `- D-01` 폐기 대안 없음 | §6·§7·§9 A-01(페이로드 필드 추가 기각) | §5 | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-04·§9 R-02 | §2·§4 | 일치 |
| ⑩ 미확정·가정 | `## 미해결 질문` 없음 | §9 A-01·A-02·§10 없음 | §5 | 일치 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 일치 |

- **`경로:라인` 재실존**: zAgent-researcher 반환(HEAD 66d62000be5c4e042f6f4cf9903ad2880b2e5054) 일치 4 / 드리프트 1 — 드리프트는 실제 라인으로 기재.
- **원문 보존**: `hiddenByUndo: true`, `redoStack.length = 0`, `'domMove/historyUpdated'`, `IDEA-20261216-100754`, `66d6200`, 검증 명령 원문 보존.
- **새 세션 모의 독해 판정**: 통과 — spec/plan만으로 리듀서 정리 로직·회귀 테스트·검증 명령까지 실행 가능.

## 10. 미해결 질문 (Open questions)
- 없음
