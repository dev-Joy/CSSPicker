---
id: INT-20261216-151402
title: dom_move Undo 직후 Send 경합으로 되돌린 이동 전송 방지
status: cancel
priority: P2
created: 2026-12-16
updated: 2026-12-16
updated_at: 2026-12-16T15:14:02+09:00
---

# Intent: dom_move Undo 직후 Send 경합으로 되돌린 이동 전송 방지

## 문제 (Problem)
- 사이드패널 Undo는 content에 DOM_MOVE_UNDO를 fire-and-forget으로 보내고 store는 즉시 바뀌지 않는다. content 응답(DOM_MOVE_HISTORY_UPDATED) 도착 시에야 초안에 `hiddenByUndo: true`가 설정된다.
- 따라서 Undo 직후 1 메시지 왕복 내에 Send하면 되돌린 이동이 전송 대상에 포함되고, 전송 시점의 Undo 상태 재확인도 없다. 사용자는 취소한 이동이 에이전트 큐에 들어가 소스에 반영될 수 있다.

## 제안 결과 (Proposed outcome)
- Undo 직후 즉시 Send해도 되돌린 이동은 전송되지 않는다(전송 시점에 Undo 상태가 확정·재확인됨).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: dom_move 편집 후 Undo와 Send를 연속 수행하는 사용자.
- 시스템: `packages/extension/entrypoints/sidepanel/App.tsx`, `packages/extension/lib/messages/install-content.ts`, `packages/extension/lib/edit-store/`(reducer·effects·selectors).
- 참조: `packages/extension/entrypoints/sidepanel/App.tsx:903-916` sendDomMoveUndo는 DOM_MOVE_UNDO fire-and-forget, store 즉시 변경 없음
- 참조: `packages/extension/lib/messages/install-content.ts:363-376` content 처리 후 DOM_MOVE_HISTORY_UPDATED(revertedMoveId)
- 참조: `packages/extension/lib/edit-store/reducer.ts:352-360` 응답 시 `hiddenByUndo: true`
- 참조: `packages/extension/lib/edit-store/effects.ts:271`·`packages/extension/lib/edit-store/selectors.ts:22-25,32` sendPending은 selectSendable로 수집, hiddenByUndo만 제외

## 제약 (Constraints)
- `packages/extension`만 수정 대상, `packages/shared` 계약 변경 없음(AGENTS.md §4-1).
- 기존 Undo/Redo(50 FIFO)·`hiddenByUndo` 표시 의미는 유지한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [IDEA-20261216-100752] Undo 직후 1 메시지 왕복 내 Send 시 되돌린 이동이 전송될 수 있는 경합 — 전송 시점 Undo 상태 재확인 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100752)
- D-01: INBOX 승격 1건 = 1 intent로 생성하고, 해결 방향은 원 요구의 "전송 시점 Undo 상태 재확인"을 출발점으로 한다(구체 기법은 spec에서 설계) — 근거: 원 요구에 방향 명시 / 폐기 대안: 없음.
- 참조: 응답 전 Send 시 Undo한 이동이 전송 대상 포함, 전송 시점 재확인 없음.
- 참조: 테스트 `packages/extension/lib/edit-store/dom-move.test.ts`, `packages/extension/lib/edit-store/reducer.test.ts`(경합 시나리오 없음).
- 범위 밖·전제: 전송 잠금 boolean 조기 해제(INT-20261216-151400)와 같은 sendPending 경로를 다루나 별도 intent. 다른 후속 NOTE도 별도.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); 출처 `docs/intent/done/INT-20261215-140844-dom-drag-move-edit/` 정합성 리뷰 후속 NOTE(비차단).
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan 작성 → Undo 요청 중(응답 대기) Send 경합 회귀 테스트 추가 후 구현.
- 관련: INT-20261215-140844 (출처 intent), INT-20261216-151400 (sendPending 경로 공유)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] (착수 시 분해 예정)

## 취소 (Cancelled)
- 사유: 커밋 c8595e9에서 Chrome Extension(packages/extension) 제거·inspector.js 주입(packages/embed) 단일화로 전제 소멸 — embed 메시징이 동기 체인(lib/messages/runtime.ts:62-68, embed/session.ts:74-77)이라 Undo 클릭 처리 내에서 hiddenByUndo가 즉시 dispatch되어 비동기 왕복 경합이 소멸.
- 처리: 사용자 요청(2026-12-16)으로 planned/ → cancel/ 이동(intent.md·spec.md·plan.md 동반), 코드 변경 없음
- 취소일: 2026-12-16
