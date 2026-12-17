---
id: INT-20261216-151406
title: 소스 해석 대기(≤300ms) 중 이동 이력 50건 초과 시 큐 누락 보정
status: done
priority: P2
created: 2026-12-16
updated: 2026-12-17
updated_at: 2026-12-16T22:33:55+09:00
---

# Intent: 소스 해석 대기(≤300ms) 중 이동 이력 50건 초과 시 큐 누락 보정

## 문제 (Problem)
- dom_move는 이력 push가 소스 해석(최대 300ms)보다 먼저 일어나고, 해석 완료(finish) 시 이력에서 해당 moveId가 `absent`면 onCommit 없이 return한다.
- 해석 대기 창 안에서 이력이 `MAX_DOM_MOVE_HISTORY = 50`을 넘으면 FIFO shift로 가장 오래된 이동이 이력에서 빠져, DOM에는 이동이 적용됐는데 큐(InspectorPanel 초안)에는 누락된다. 사용자는 화면 변경이 전송되지 않는 것을 인지하지 못한다.

## 제안 결과 (Proposed outcome)
- 해석 대기 중 이력 상한을 넘어도 DOM에 적용된 이동은 큐에 누락되지 않는다(또는 누락 없이 일관되게 처리된다).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 짧은 시간에 다수(50건 이상) 드래그 이동을 수행하는 사용자(embed InspectorPanel).
- 시스템: `packages/embed/lib/overlay/`(dom-move-history·dom-move-controller), `packages/embed/lib/messages/install-content.ts`(참조만), `packages/shared/src/constants.ts`(상수 참조만).
- 참조: `packages/shared/src/constants.ts:60` `export const MAX_DOM_MOVE_HISTORY = 50 as const;`(embed는 `packages/embed/lib/overlay/dom-move-history.ts:1` import, 151 `const limit = Math.max(1, deps.maxDepth ?? MAX_DOM_MOVE_HISTORY)`)
- 참조: `packages/embed/lib/overlay/dom-move-history.ts:160-164` `const trimUndoStack = (): void => {` / `undoStack.shift();`(162) FIFO shift, push 167-172(`trimUndoStack();` 170), redo trim 213
- 참조: `packages/embed/lib/messages/install-content.ts:80` `const DOM_MOVE_RESOLVE_TIMEOUT_MS = 300;`·`:152-180` `const resolveDomMoveSources = (`(`pendingMoveResolves` Map 140-145, `clearPendingMoveResolves` 146-151)
- 참조: `packages/embed/lib/overlay/dom-move-controller.ts:372-395` push 선행(`deps.history.push({` 372), finish(`const finish` 384)에서 `stateOf(moveId)`(385)가 `'absent'`면(386-388) onCommit(389) 없이 return

## 제약 (Constraints)
- `packages/embed`만 수정 대상, `packages/shared` 계약 변경 없음(AGENTS.md §4-1 의존 방향·§4-2). `packages/shared` 상수 값 변경은 범위 밖으로 두며, 변경이 필요하면 AGENTS.md §4-2 계약 변경 순서(014556 spec §6 선행)와 전체 `pnpm test`·`pnpm typecheck`를 따른다.
- 이력 상한 50·FIFO 의미는 유지한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [IDEA-20261216-100756] 소스 해석 대기(≤300ms) 창 내 이동 이력 50건 초과 시 가장 오래된 이동이 큐에 누락될 수 있음 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100756)
- D-01: INBOX 승격 1건 = 1 intent로 생성하고, 수정은 embed 측 처리 순서·absent 처리 보정을 우선 검토한다(상수 변경은 기본 대안 아님) — 근거: 상수 변경은 shared 계약 파급 / 폐기 대안: `MAX_DOM_MOVE_HISTORY` 상향.
- D-02: c8595e9 Extension 제거에 따라 대상 패키지를 packages/embed로 재기준화(2026-12-16 사용자 요청) — 근거: `packages/extension` 삭제, embed(inspector.js 주입) 단일화 / 폐기 대안: 없음.
- 참조: 대기 중 50건 초과 시 DOM엔 이동 적용, 큐 누락.
- 참조: `stateOf` 비테스트 호출처는 `packages/embed/lib/overlay/dom-move-controller.ts:385` 1곳(preview-emulation의 stateOf는 동명 별개 API). 타입 `packages/embed/lib/overlay/dom-move-history.ts:51` `export type MoveEntryState = 'applied' | 'undone' | 'absent';`, `:59` push, `:66` stateOf, 구현 303.
- 참조: 테스트 `packages/embed/lib/overlay/dom-move-history.test.ts:120`, `packages/embed/lib/overlay/dom-move-controller.test.ts:184`·`:224`, `packages/embed/lib/messages/install-content.test.ts:931-1020`(it 931·947·960·981·1001), 조합 시나리오 테스트 없음.
- 범위 밖·전제: 다른 INT-20261215-140844 후속 NOTE는 별도 intent. 50건 초과와 300ms 대기의 조합 시나리오는 실측되지 않았다.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); 출처 `docs/intent/done/INT-20261215-140844-dom-drag-move-edit/` 정합성 리뷰 후속 NOTE(비차단).
- 환경·재현: HEAD 8f83bd0 embed 기준 재매핑(c8595e9 이후).
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan 작성 → 해석 대기 중 50건 초과 조합 회귀 테스트 먼저 추가(재현) 후 구현.
- 관련: INT-20261215-140844 (출처 intent), INT-20261216-151403 (공통 접점: 151406은 `dom-move-history.ts` clear(288-299)·revertAll에서 evicted 집합을 비우고, 151403은 clear(keep) 의미에 의존 → keep 경로의 evicted 처리 합의 필요; 151403 선행 권장), INT-20261216-151404 (`dom-move-history.ts` 동일 파일)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 조합 회귀 테스트 선작성(재현) — `dom-move-controller.test.ts:184` 인접에 해석 대기 중 50건 초과 시 첫 이동 onCommit 호출 검증 추가(AC-01, 현재 코드 실패 확인) (2026-12-17)
- [x] T-02 [P2] 이력 evicted 기록 — `dom-move-history.ts` trimUndoStack shift moveId 기록(push·redo 공통), `MoveEntryState`·`stateOf`에 `'evicted'` 추가, keep 없는 clear·revertAll 초기화, clear(keep) Q-1(A) 반영, 크기 상한 `MAX_DOM_MOVE_HISTORY` (AC-02) (2026-12-17)
- [x] T-03 [P2] controller finish 분기 보정 — `dom-move-controller.ts:384-389`에서 `'absent'`만 커밋 억제하고 `'evicted'`는 evicted 소비 후 onCommit 진행 (AC-01·AC-03) (2026-12-17)
- [x] T-04 [P2] 패키지 검증 — `pnpm --filter @csspicker/embed test`·`pnpm --filter @csspicker/embed typecheck` Exit 0 및 `packages/shared` diff 0건 확인 (AC-04) (2026-12-17)

## 결과
- 완료일: 2026-12-17 — 해석 대기 중 이력 상한 초과로 밀려난 이동을 `'evicted'`로 구분·소비해 `finish`에서 onCommit 누락 없이 커밋하도록 보정했다(FR-01~04·AC-01~04·NFR-01~04 충족, Q-1 (A) 확정, `packages/shared`·`install-content.ts` 무수정).
- embed test 123 files/899 tests·typecheck·format:check Exit 0, 게이트 `조건부-실행` 1-pass PASS.
- 상세: [result.md](result.md)
