---
id: INT-20261216-151404
title: Undo로 숨긴 dom_move 초안의 Redo 불가 후 메모리 정리
status: planned
priority: P2
created: 2026-12-16
updated: 2026-12-16
updated_at: 2026-12-16T15:14:04+09:00
---

# Intent: Undo로 숨긴 dom_move 초안의 Redo 불가 후 메모리 정리

## 문제 (Problem)
- Undo된 dom_move 초안은 `hiddenByUndo: true`로 토글만 되어 `state.items`에 계속 남는다. content에서 새 이동 push로 redo 스택이 비워져 Redo가 불가능해진 뒤에도 사이드패널에는 이를 알리는 경로가 없어 초안이 정리되지 않는다.
- 제거 시점은 Reset·탭 이동·탭 닫힘뿐이라, 긴 편집 세션에서 불필요한 초안이 메모리에 누적된다(화면·전송에서만 제외).

## 제안 결과 (Proposed outcome)
- Redo가 불가능해진 숨김 초안은 적절한 시점에 store에서 제거되어 메모리에 잔류하지 않는다(화면·전송 동작은 기존과 동일).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 장시간 dom_move 편집·Undo를 반복하는 사용자(성능·메모리).
- 시스템: `packages/extension/lib/edit-store/`(types·reducer·selectors), `packages/extension/lib/overlay/dom-move-history.ts`, content→사이드패널 이력 통지 경로.
- 참조: `packages/extension/lib/edit-store/types.ts:73` `hiddenByUndo?: boolean`(state.items 잔류)
- 참조: `packages/extension/lib/edit-store/reducer.ts:357-366` 토글만
- 참조: `packages/extension/lib/overlay/dom-move-history.ts:174-176` 새 push 시 `redoStack.length = 0`이나 사이드패널 전달 경로 없음

## 제약 (Constraints)
- `packages/extension`만 수정 대상, `packages/shared` 계약 변경 없음(AGENTS.md §4-1).
- Redo 가능 상태의 숨김 초안은 제거하면 안 된다(Redo 시 복원 필요).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [IDEA-20261216-100754] Undo로 숨긴 dom_move 초안이 Redo 불가 상태 후에도 메모리에 잔류 — 정리 시점 추가 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100754)
- D-01: INBOX 승격 1건 = 1 intent로 생성하고, 해결 방향은 원 요구의 "정리 시점 추가"로 한다(통지 메시지·정리 트리거는 spec에서 설계) — 근거: 원 요구에 방향 명시 / 폐기 대안: 없음.
- 참조: 화면(`packages/extension/lib/edit-store/selectors.ts:15`)·전송에서만 제외, 제거는 Reset(dropTabDrafts `packages/extension/lib/edit-store/reducer.ts:101-104`)·탭 이동·탭 닫힘뿐.
- 참조: 테스트 `packages/extension/lib/edit-store/dom-move.test.ts`, `packages/extension/lib/edit-store/types.test.ts`.
- 범위 밖·전제: 다른 INT-20261215-140844 후속 NOTE는 별도 intent.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); 출처 `docs/intent/done/INT-20261215-140844-dom-drag-move-edit/` 정합성 리뷰 후속 NOTE(비차단).
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan 작성 → redo 스택 초기화 통지·숨김 초안 제거 회귀 테스트 추가 후 구현.
- 관련: INT-20261215-140844 (출처 intent)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] (착수 시 분해 예정)
