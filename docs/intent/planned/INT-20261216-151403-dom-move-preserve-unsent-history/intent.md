---
id: INT-20261216-151403
title: 전송 중 커밋된 dom_move 이동의 이력 보존(전송 성공 후 Undo 불가 보정)
status: planned
priority: P2
created: 2026-12-16
updated: 2026-12-16
updated_at: 2026-12-16T15:14:03+09:00
---

# Intent: 전송 중 커밋된 dom_move 이동의 이력 보존(전송 성공 후 Undo 불가 보정)

## 문제 (Problem)
- 전송 성공(send/success)·rekey 시 dom_move가 포함된 탭마다 `DOM_MOVE_CLEAR_HISTORY {tabId}`를 keep 목록 없이 보내, content 이력이 해석 대기분만 남기고 모두 삭제된다.
- 그 결과 전송 진행 중에 커밋된(전송 대상이 아닌) 드래그도 이력에서 사라지고, 이후 해당 항목을 삭제하면 revertById가 `DOM_MOVE_HISTORY_MISSING_WARNING`을 반환해 사용자는 그 이동을 Undo할 수 없다.

## 제안 결과 (Proposed outcome)
- 전송 성공 후에도 전송 대상이 아니었던 이동은 content 이력에 남아 Undo/항목 삭제(원복)가 정상 동작한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 전송 진행 중 추가 드래그를 수행하는 dom_move 편집 사용자.
- 시스템: `packages/extension/lib/edit-store/`(effects·reducer), `packages/extension/lib/messages/install-content.ts`, `packages/extension/lib/overlay/dom-move-history.ts`.
- 참조: `packages/extension/lib/edit-store/effects.ts:100-122`(sendRekeys)·`:212-214`(send/success) dom_move 포함 탭마다 `DOM_MOVE_CLEAR_HISTORY {tabId}`, keep 목록 없음
- 참조: `packages/extension/lib/messages/install-content.ts:426-428` `domMoveHistory.clear(new Set(pendingMoveResolves.keys()))` 해석 대기분만 보존
- 참조: `packages/extension/lib/overlay/dom-move-history.ts:283-294` clear
- 참조: `packages/extension/lib/edit-store/reducer.ts:216-225` 탭 카운트 0

## 제약 (Constraints)
- `packages/extension`만 수정 대상, `packages/shared` 계약 변경 없음(AGENTS.md §4-1). `DOM_MOVE_CLEAR_HISTORY` 페이로드 확장은 extension 내부 메시지 계층에서 처리한다.
- 이력 상한 `MAX_DOM_MOVE_HISTORY = 50`·FIFO 의미는 유지한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [IDEA-20261216-100753] 전송 중 커밋된 드래그가 전송 성공 후 이력 초기화로 Undo 불가 — 전송 대상 외 이동의 이력 보존 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100753)
- D-01: INBOX 승격 1건 = 1 intent로 생성하고, 해결 방향은 원 요구의 "전송 대상 외 이동의 이력 보존"으로 한다(keep 목록 전달 등 기법은 spec에서 설계) — 근거: 원 요구에 방향 명시 / 폐기 대안: 없음.
- 참조: 전송 중 커밋된 비전송 이동도 이력에서 삭제, 이후 항목 삭제 시 revertById가 `DOM_MOVE_HISTORY_MISSING_WARNING` 반환(`packages/extension/lib/overlay/dom-move-history.ts:226-228`).
- 참조: 테스트 `packages/extension/lib/messages/install-content.test.ts:1005` 부근, `packages/extension/lib/edit-store/effects.test.ts`.
- 범위 밖·전제: 다른 INT-20261215-140844 후속 NOTE(사이드패널 재오픈 카운트·50건 초과 누락 등)는 별도 intent.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); 출처 `docs/intent/done/INT-20261215-140844-dom-drag-move-edit/` 정합성 리뷰 후속 NOTE(비차단).
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan 작성 → 전송 중 커밋 이동의 이력 보존 회귀 테스트(`effects.test.ts`·`install-content.test.ts`) 추가 후 구현.
- 관련: INT-20261215-140844 (출처 intent)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] (착수 시 분해 예정)
