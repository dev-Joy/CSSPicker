---
id: INT-20261216-151405
title: 사이드패널 재오픈 시 dom_move Undo/Redo 카운트 재동기화
status: cancel
priority: P2
created: 2026-12-16
updated: 2026-12-16
updated_at: 2026-12-16T15:14:05+09:00
---

# Intent: 사이드패널 재오픈 시 dom_move Undo/Redo 카운트 재동기화

## 문제 (Problem)
- 사이드패널을 닫았다 다시 열면 store가 초기 상태로 재마운트되어 `moveHistoryByTab`이 `{}`가 되고, 이동 Undo/Redo 카운트가 0으로 표시된다. content 측에는 이력이 남아 있어 실제 상태와 불일치한다.
- 패널 오픈 시 content에 이력 상태를 요청하는 메시지 타입이 없어, 다음 커밋·Undo 이벤트 전까지 사용자가 Undo/Redo를 쓸 수 없는 것처럼 보인다.

## 제안 결과 (Proposed outcome)
- 사이드패널 재오픈 직후 Undo/Redo 카운트가 content 측 이력과 일치하게 표시된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: dom_move 편집 중 사이드패널을 닫았다 다시 여는 사용자.
- 시스템: `packages/extension/lib/edit-store/`(types·provider·selectors), `packages/extension/entrypoints/sidepanel/App.tsx`, `packages/extension/lib/overlay/dom-move-history.ts`, extension 메시지 계층.
- 참조: `packages/extension/lib/edit-store/types.ts:88,98` moveHistoryByTab 초기 `{}`
- 참조: `packages/extension/lib/edit-store/provider.tsx:70` `useReducer(editReducer, INITIAL_EDIT_STATE)` 영속화/hydrate 없음
- 참조: `packages/extension/lib/edit-store/selectors.ts:80-83` selectMoveHistory 미존재 시 0, 표시 `packages/extension/entrypoints/sidepanel/App.tsx:1183-1184`
- 참조: content 이력 `packages/extension/lib/overlay/dom-move-history.ts:159-160` 클로저 스택

## 제약 (Constraints)
- `packages/extension`만 수정 대상, `packages/shared` 계약 변경 없음(AGENTS.md §4-1). 신규 요청 메시지는 extension 내부 메시지 계층에 추가한다.
- 재마운트 초기화는 정적 추론이므로 착수 시 실측 확인이 필요하다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [IDEA-20261216-100755] 사이드패널 재오픈 시 이동 Undo/Redo 카운트가 0으로 표시 — content 측 이력과 재동기화 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100755)
- D-01: INBOX 승격 1건 = 1 intent로 생성하고, 해결 방향은 원 요구의 "content 측 이력과 재동기화"로 한다(store 영속화는 기본 대안 아님, 기법은 spec에서 설계) — 근거: 원 요구에 방향 명시 / 폐기 대안: 없음.
- 참조: 카운트는 DOM_MOVE_COMMITTED(`packages/extension/entrypoints/sidepanel/App.tsx:740-745`)·DOM_MOVE_HISTORY_UPDATED(`packages/extension/entrypoints/sidepanel/App.tsx:752-775`) 수신 시만 갱신, 패널 오픈 시 content에 요청하는 메시지 타입 없음.
- 참조: 테스트 `packages/extension/lib/edit-store/reducer.test.ts`.
- 범위 밖·전제: 다른 INT-20261215-140844 후속 NOTE는 별도 intent. store 영속화(chrome.storage 등)는 기본 대안이 아니다.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`), 재마운트 초기화는 정적 추론(미실행); 출처 `docs/intent/done/INT-20261215-140844-dom-drag-move-edit/` 정합성 리뷰 후속 NOTE(비차단).
- 인계 지시: 사이드패널 재오픈 시 카운트 0 재현을 먼저 실측 → `z_skill_intent_to_specplan` → 패널 오픈 시 이력 조회 메시지·reducer 회귀 테스트 추가 후 구현.
- 관련: INT-20261215-140844 (출처 intent)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] (착수 시 분해 예정)

## 취소 (Cancelled)
- 사유: 커밋 c8595e9에서 Chrome Extension(packages/extension) 제거·inspector.js 주입(packages/embed) 단일화로 전제 소멸 — 사이드패널 재오픈 개념이 없음 — EditStoreProvider가 루트에 고정 마운트되고 패널 접기는 section 조건부 렌더뿐(embed/embed-app.tsx:93-97, embed/InspectorPanel.tsx:121,713).
- 처리: 사용자 요청(2026-12-16)으로 planned/ → cancel/ 이동(intent.md·spec.md·plan.md 동반), 코드 변경 없음
- 취소일: 2026-12-16
