---
id: INT-20261216-151403
title: 전송 중 커밋된 dom_move 이동의 이력 보존(전송 성공 후 Undo 불가 보정)
status: done
priority: P2
created: 2026-12-16
updated: 2026-12-17
updated_at: 2026-12-16T22:33:53+09:00
---

# Intent: 전송 중 커밋된 dom_move 이동의 이력 보존(전송 성공 후 Undo 불가 보정)

## 문제 (Problem)
- 전송 성공(send/success)·rekey 시 dom_move가 포함된 탭마다 `DOM_MOVE_CLEAR_HISTORY {tabId}`를 keep 목록 없이 보내, content 이력이 해석 대기분만 남기고 모두 삭제된다.
- 그 결과 전송 진행 중에 커밋된(전송 대상이 아닌) 드래그도 이력에서 사라지고, 이후 해당 항목을 삭제하면 revertById가 `DOM_MOVE_HISTORY_MISSING_WARNING`을 반환해 사용자는 그 이동을 Undo할 수 없다.

## 제안 결과 (Proposed outcome)
- 전송 성공 후에도 전송 대상이 아니었던 이동은 content 이력에 남아 Undo/항목 삭제(원복)가 정상 동작한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 전송 진행 중 추가 드래그를 수행하는 dom_move 편집 사용자(embed InspectorPanel).
- 시스템: `packages/embed/lib/edit-store/`(effects·reducer·provider), `packages/embed/lib/messages/install-content.ts`, `packages/embed/lib/overlay/dom-move-history.ts`, `packages/embed/embed/InspectorPanel.tsx`(HISTORY_UPDATED 수신).
- 참조: `packages/embed/lib/edit-store/effects.ts:100-122`(sendRekeys, CLEAR_HISTORY 발신 110-112 `{ tabId: item.tabId }`)·`:212-213`(send/success → `sendRekeys(state, action.pairs)`) dom_move 포함 탭마다 `DOM_MOVE_CLEAR_HISTORY {tabId}`, keep 목록 없음
- 참조: `packages/embed/lib/messages/install-content.ts:426-428` `domMoveHistory.clear(new Set(pendingMoveResolves.keys()));`(427) 해석 대기분만 보존
- 참조: `packages/embed/lib/overlay/dom-move-history.ts:288-299` `clear(keepMoveIds) {`
- 참조: `packages/embed/lib/edit-store/reducer.ts:217-227` `case 'send/success': {` 탭 카운트 `ZERO_COUNTS`(223)

## 제약 (Constraints)
- `packages/embed`만 수정 대상, `packages/shared` 계약 변경 없음(AGENTS.md §4-1 의존 방향·§4-2). `DOM_MOVE_CLEAR_HISTORY` 페이로드 확장은 embed 내부 메시지 계층(`packages/embed/lib/messages`)에서 처리한다.
- embed 런타임은 동기 인메모리 라우팅(`packages/embed/embed/direct-runtime.ts:23` `createEmbedRuntime`)이며 background SW 포워딩이 없다. 탭은 고정 `EMBED_TAB_ID`(`packages/embed/embed/constants.ts:4` `export const EMBED_TAB_ID = 1 as const;`)이다.
- 이력 상한 `MAX_DOM_MOVE_HISTORY = 50`·FIFO 의미는 유지한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [IDEA-20261216-100753] 전송 중 커밋된 드래그가 전송 성공 후 이력 초기화로 Undo 불가 — 전송 대상 외 이동의 이력 보존 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100753)
- D-01: INBOX 승격 1건 = 1 intent로 생성하고, 해결 방향은 원 요구의 "전송 대상 외 이동의 이력 보존"으로 한다(keep 목록 전달 등 기법은 spec에서 설계) — 근거: 원 요구에 방향 명시 / 폐기 대안: 없음.
- D-02: c8595e9 Extension 제거에 따라 대상 패키지를 packages/embed로 재기준화(2026-12-16 사용자 요청) — 근거: `packages/extension` 삭제, embed(inspector.js 주입) 단일화 / 폐기 대안: 없음.
- 참조: 전송 중 커밋된 비전송 이동도 이력에서 삭제, 이후 항목 삭제 시 revertById가 `DOM_MOVE_HISTORY_MISSING_WARNING` 반환(`packages/embed/lib/overlay/dom-move-history.ts:226-228`).
- 참조: content는 CLEAR_HISTORY 처리 직후 이미 카운트를 통지한다 — `packages/embed/lib/messages/install-content.ts:428` `sendDomMoveHistoryUpdated(deps, domMoveHistory.counts());`(핸들러 등록 411).
- 참조: `packages/embed/lib/edit-store/provider.tsx:101-104` 순서 = editReducer 계산(101) → `effectsRef.current?.handle(action, next)`(102) → `stateRef.current = next`(103) → `reactDispatch(action)`(104). send/success effects 내 CLEAR_HISTORY → install-content.ts:428 HISTORY_UPDATED가 중첩 dispatch로 먼저 반영된 뒤 바깥 send/success가 stateRef를 덮어써 탭 카운트가 최종 0이 될 수 있다(코드 판독 추론, 미실행).
- 참조: 테스트 `packages/embed/lib/messages/install-content.test.ts:1001`(it)·1005(주석), `packages/embed/lib/edit-store/effects.test.ts:439`, `packages/embed/lib/edit-store/dom-move.test.ts:335`, `packages/embed/lib/overlay/dom-move-history.test.ts:457`.
- 범위 밖·전제: 다른 INT-20261215-140844 후속 NOTE(사이드패널 재오픈 카운트·50건 초과 누락 등)는 별도 intent. `packages/embed/lib/messages/background-router.ts:89`는 embed 런타임 미사용(수정 불요).
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); 출처 `docs/intent/done/INT-20261215-140844-dom-drag-move-edit/` 정합성 리뷰 후속 NOTE(비차단).
- 환경·재현: HEAD 8f83bd0 embed 기준 재매핑(c8595e9 이후).
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan 작성 → 전송 중 커밋 이동의 이력 보존 회귀 테스트(`effects.test.ts`·`install-content.test.ts`) 추가 후 구현.
- 관련: INT-20261215-140844 (출처 intent), INT-20261216-151404·INT-20261216-151406 (공통 접점: `reducer.ts` setTabMoveCounts 주변·`dom-move.test.ts`·`dom-move-history.ts` clear(keep) 의미 — 권장 실행 순서 151403 → 151406 → 151404)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 보존 회귀 테스트 선행(실패 확인) — `effects.test.ts`(AC-1)·`install-content.test.ts:1001` 인접(AC-2)·파서 상한(AC-4)·provider 경유 send/success 최종 카운트(AC-5, `dom-move.test.ts:335` 인접) 추가 (plan Step 1, FR-6) (2026-12-17)
- [x] T-02 [P2] `keepMoveIds` 페이로드·파서 추가 — `types.ts:319-323` 선택 필드(FR-1)·`schemas.ts:738` 검증·상한(FR-2) (plan Step 2) (2026-12-17)
- [x] T-03 [P2] content keep 보존 — `install-content.ts:426-428`에서 `keepMoveIds` ∪ `pendingMoveResolves` 키로 `clear(keep)` 호출·428 통지 유지 (plan Step 3, FR-4) (2026-12-17)
- [x] T-04 [P2] effects keep 목록 계산·전달 — `effects.ts:100-122`(sendRekeys, `:212-213` 경유)에서 공용 함수로 탭별 비전송 moveId(`pair.fromId` 제외·hiddenByUndo 포함·이전 state `:126` 기준) 계산·전달 (plan Step 4, FR-3, R-2) (2026-12-17)
- [x] T-05 [P2] 최종 카운트 정합 — Q-1 (A) 결정에 따라 `reducer.ts:217-227` send/success에서 dom_move 탭 카운트를 `ZERO_COUNTS`로 덮지 않고 content HISTORY_UPDATED를 카운트 SSOT로 사용 (plan Step 5, FR-5) (2026-12-17)
- [x] T-06 [P2] 전체 검증 — `pnpm --filter @csspicker/embed test`·`pnpm --filter @csspicker/embed typecheck`·`pnpm lint`·`pnpm format:check` Exit 0, `packages/shared` diff 0건 (plan Step 6, AC-6) (2026-12-17)

## 결과
- 완료일: 2026-12-17 — `keepMoveIds` 페이로드·파서·content 합집합 clear·effects keep 계산·send/success 카운트 SSOT(Q-1 (A))를 구현하고 회귀 테스트를 추가했다.
- embed test 123 files/893 tests·typecheck·format:check Exit 0, `packages/shared` diff 0건, 게이트 `조건부-실행` 1-pass(재판정 1회) PASS_WITH_NOTES(`pnpm lint` 기존 파일 사유 비차단).
- 상세: [result.md](result.md)
