---
id: INT-20261216-151400
title: dom_move 전송 잠금(sending) boolean 조기 해제 보정
status: done
priority: P2
created: 2026-12-16
updated: 2026-12-16
updated_at: 2026-12-16T15:19:37+09:00
---

# Intent: dom_move 전송 잠금(sending) boolean 조기 해제 보정

## 문제 (Problem)
- 사이드패널 전송 잠금 `sending`이 boolean이라 이중 전송(전송 중 Send 재클릭) 시 첫 전송의 finally가 `send/end`로 `false`를 설정해 두 번째 전송이 진행 중인데도 잠금이 해제된다.
- Send 버튼 `disabled`에는 `sending`이 포함되지 않아 전송 중에도 Send를 다시 누를 수 있다.
- 영향: 전송 진행 중 Reset·DOM 이동·Undo/Redo 잠금이 조기 해제되어 dom_move 편집 사용자가 전송 중 상태를 변경할 수 있다.

## 제안 결과 (Proposed outcome)
- 동시 전송이 여러 건이어도 마지막 전송이 끝날 때까지 `sending` 잠금(Reset·lockDomMove·Undo/Redo)이 유지된다.
- 전송 중 Send 이중 클릭이 방지되거나, 허용되더라도 잠금 상태가 정확하게 유지된다(해결 방식은 미해결 질문에서 확정).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 사이드패널에서 dom_move(드래그 DOM 이동) 편집을 전송하는 사용자.
- 시스템: `packages/extension/lib/edit-store/`(types·reducer·effects·selectors), `packages/extension/components/BatchQueue.tsx`, `packages/extension/entrypoints/sidepanel/App.tsx`.
- 참조: `packages/extension/lib/edit-store/types.ts:90` `readonly sending: boolean`
- 참조: `packages/extension/lib/edit-store/reducer.ts:343-347` send/start→true, send/end→false
- 참조: `packages/extension/lib/edit-store/effects.ts:270-286` sendPending이 send/start dispatch, finally에서 send/end
- 참조: `packages/extension/components/BatchQueue.tsx:62-63,103` Send 버튼 `disabled={!canSend || sendDisabled}`

## 제약 (Constraints)
- `packages/extension`만 수정 대상이며 `packages/shared` 계약 변경 없음(AGENTS.md §4-1 의존 방향 유지, Node 내장 모듈 import 금지).
- TS 제약: `enum` 금지·`as const` 유니언, `import type` 사용(AGENTS.md §4-3). 단위 테스트는 대상 옆 `*.test.ts(x)`.
- 기존 Reset·lockDomMove·`selectMoveEditLocked` 잠금 의미는 유지한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [IDEA-20261216-100750] dom_move 전송 잠금(sending)이 boolean이라 이중 전송 시 첫 전송 완료와 함께 조기 해제됨 — 카운터화 또는 전송 중 Send 버튼 비활성 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100750)
- D-01: INBOX 승격 1건 = 1 intent로 생성하고 해결 방식(카운터화 vs Send 비활성)은 확정하지 않고 미해결 질문으로 남긴다 — 근거: 원 요구가 두 대안을 병기 / 폐기 대안: 추측으로 한 방식을 확정.
- 참조: Send 버튼 disabled에 sending 미포함, sendDisabled는 `packages/extension/entrypoints/sidepanel/App.tsx:1214,1251,1291`의 runActive뿐.
- 참조: sending은 Reset(`packages/extension/components/BatchQueue.tsx:97`)·lockDomMove(`packages/extension/components/BatchQueue.tsx:126`)·`selectMoveEditLocked`(`packages/extension/lib/edit-store/selectors.ts:86`) Undo/Redo만 잠금.
- 참조: 이중 전송 시 첫 finally가 false로 해제(`packages/extension/lib/edit-store/effects.ts:270-286`).
- 참조: 테스트 `packages/extension/lib/edit-store/dom-move.test.ts:353`(단일 전송 start/end만, 이중 전송 시나리오 없음).
- 범위 밖·전제: INT-20261215-140844 후속 NOTE 중 다른 6건(Undo-Send 경합·SPA 원복·이력 보존 등)은 별도 intent. 출처 intent는 done 상태로 재개하지 않는다.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); 출처 `docs/intent/done/INT-20261215-140844-dom-drag-move-edit/` 정합성 리뷰 후속 NOTE(비차단).
- 인계 지시: 미해결 질문(해결 방식) 확정 → `z_skill_intent_to_specplan`으로 spec/plan 작성 → `dom-move.test.ts`에 이중 전송 회귀 테스트 추가 후 구현.
- 관련: INT-20261215-140844 (출처 intent)

## 미해결 질문 (Open questions)
- [x] 해결 방식 — sending 카운터화 vs 전송 중 Send 버튼 비활성(또는 둘 다) 중 무엇을 적용할 것인가? → 답변: 전송 중 Send 버튼 비활성 + sendPending 진입 시 sending이면 즉시 return 가드(이중 전송 자체 차단, sending은 boolean 유지·카운터화 안 함) (2026-12-16)

## 작업 (Tasks)
- [x] T-01 [P2] `dom-move.test.ts` 이중 전송 회귀 테스트(AC-1)·`BatchQueue.test.tsx` sending 시 Send 비활성 테스트(AC-2) 선행 추가 및 실패 확인 (depends: 없음) (2026-12-16)
- [x] T-02 [P2] `effects.ts` `sendPending` 진입부 최신 state `sending` 가드(즉시 전송 0건 반환, FR-1) (depends: T-01) (2026-12-16)
- [x] T-03 [P2] `BatchQueue.tsx` Send 버튼 `disabled`에 `sending` 포함(FR-2) (depends: T-01) (2026-12-16)
- [x] T-04 [P2] sidepanel `App.tsx`·embed `InspectorPanel.tsx` EditPanel `sendDisabled`에 전송 중 상태 OR 결합 및 EditPanel 비활성 테스트(FR-2, AC-3) (depends: T-01) (2026-12-16)
- [x] T-05 [P2] 기존 잠금 의미 무변경 확인(`reducer.ts:343-347`·`selectors.ts:86`·`BatchQueue.tsx:97,126`, FR-3) (depends: T-02, T-03, T-04) (2026-12-16)
- [x] T-06 [P2] 전체 검증(extension test·typecheck·`pnpm lint`·`pnpm format:check`, AC-4·AC-5) (depends: T-05) (2026-12-16)

## 결과
- 완료일: 2026-12-16 — `sendPending` 진입부 최신 state 기준 `selectMoveEditLocked` 가드(전송 0건 반환)와 `BatchQueue`·sidepanel·embed Send 버튼 전송 중 비활성을 구현했다.
- extension test exit 0 ×5(126 files/919 tests)·typecheck·`pnpm lint` exit 0·`packages/shared` diff 0, 게이트 `조건부-실행` 1-pass FAIL → 수정 1/3 → 재판정 PASS_WITH_NOTES.
- 상세: [result.md](result.md)
