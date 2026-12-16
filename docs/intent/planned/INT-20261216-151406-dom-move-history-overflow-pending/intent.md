---
id: INT-20261216-151406
title: 소스 해석 대기(≤300ms) 중 이동 이력 50건 초과 시 큐 누락 보정
status: planned
priority: P2
created: 2026-12-16
updated: 2026-12-16
updated_at: 2026-12-16T15:14:06+09:00
---

# Intent: 소스 해석 대기(≤300ms) 중 이동 이력 50건 초과 시 큐 누락 보정

## 문제 (Problem)
- dom_move는 이력 push가 소스 해석(최대 300ms)보다 먼저 일어나고, 해석 완료(finish) 시 이력에서 해당 moveId가 `absent`면 onCommit 없이 return한다.
- 해석 대기 창 안에서 이력이 `MAX_DOM_MOVE_HISTORY = 50`을 넘으면 FIFO shift로 가장 오래된 이동이 이력에서 빠져, DOM에는 이동이 적용됐는데 큐(사이드패널 초안)에는 누락된다. 사용자는 화면 변경이 전송되지 않는 것을 인지하지 못한다.

## 제안 결과 (Proposed outcome)
- 해석 대기 중 이력 상한을 넘어도 DOM에 적용된 이동은 큐에 누락되지 않는다(또는 누락 없이 일관되게 처리된다).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 짧은 시간에 다수(50건 이상) 드래그 이동을 수행하는 사용자.
- 시스템: `packages/extension/lib/overlay/`(dom-move-history·dom-move-controller), `packages/extension/lib/messages/install-content.ts`, `packages/shared/src/constants.ts`(상수 참조만).
- 참조: `packages/shared/src/constants.ts:60` `MAX_DOM_MOVE_HISTORY = 50`
- 참조: `packages/extension/lib/overlay/dom-move-history.ts:163-167,174-178` trimUndoStack FIFO shift
- 참조: `packages/extension/lib/messages/install-content.ts:80,144-174` `DOM_MOVE_RESOLVE_TIMEOUT_MS = 300`·resolveDomMoveSources
- 참조: `packages/extension/lib/overlay/dom-move-controller.ts:372-394` push 선행, finish에서 `stateOf(moveId)==='absent'`면 onCommit 없이 return

## 제약 (Constraints)
- `packages/shared` 상수 값 변경은 범위 밖으로 두며, 변경이 필요하면 AGENTS.md §4-2 계약 변경 순서(014556 spec §6 선행)와 전체 `pnpm test`·`pnpm typecheck`를 따른다.
- 이력 상한 50·FIFO 의미는 유지한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [IDEA-20261216-100756] 소스 해석 대기(≤300ms) 창 내 이동 이력 50건 초과 시 가장 오래된 이동이 큐에 누락될 수 있음 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100756)
- D-01: INBOX 승격 1건 = 1 intent로 생성하고, 수정은 extension 측 처리 순서·absent 처리 보정을 우선 검토한다(상수 변경은 기본 대안 아님) — 근거: 상수 변경은 shared 계약 파급 / 폐기 대안: `MAX_DOM_MOVE_HISTORY` 상향.
- 참조: 대기 중 50건 초과 시 DOM엔 이동 적용, 큐 누락.
- 참조: 테스트 `packages/extension/lib/overlay/dom-move-history.test.ts:120`, `packages/extension/lib/messages/install-content.test.ts:936-1005`, 조합 시나리오 테스트 없음.
- 범위 밖·전제: 다른 INT-20261215-140844 후속 NOTE는 별도 intent. 50건 초과와 300ms 대기의 조합 시나리오는 실측되지 않았다.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); 출처 `docs/intent/done/INT-20261215-140844-dom-drag-move-edit/` 정합성 리뷰 후속 NOTE(비차단).
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan 작성 → 해석 대기 중 50건 초과 조합 회귀 테스트 먼저 추가(재현) 후 구현.
- 관련: INT-20261215-140844 (출처 intent)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] (착수 시 분해 예정)
