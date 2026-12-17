---
id: INT-20261216-151404
title: Undo로 숨긴 dom_move 초안의 Redo 불가 후 메모리 정리
status: done
priority: P2
created: 2026-12-16
updated: 2026-12-17
updated_at: 2026-12-16T22:33:54+09:00
---

# Intent: Undo로 숨긴 dom_move 초안의 Redo 불가 후 메모리 정리

## 문제 (Problem)
- Undo된 dom_move 초안은 `hiddenByUndo: true`로 토글만 되어 `state.items`에 계속 남는다. content에서 새 이동 push로 redo 스택이 비워져 Redo가 불가능해진 뒤에도 store가 이를 반영해 초안을 정리하는 경로가 없다.
- embed에서는 provider에 `tabs`가 연결되지 않아 탭 이동·탭 닫힘 제거 경로가 없고, 제거 시점은 사실상 Reset뿐이라 긴 편집 세션에서 불필요한 초안이 메모리에 누적된다(화면·전송에서만 제외).

## 제안 결과 (Proposed outcome)
- Redo가 불가능해진 숨김 초안은 적절한 시점에 store에서 제거되어 메모리에 잔류하지 않는다(화면·전송 동작은 기존과 동일).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 장시간 dom_move 편집·Undo를 반복하는 사용자(embed InspectorPanel, 성능·메모리).
- 시스템: `packages/embed/lib/edit-store/`(types·reducer·selectors), `packages/embed/lib/overlay/dom-move-history.ts`, content→패널 이력 통지 경로(`packages/embed/embed/InspectorPanel.tsx`).
- 참조: `packages/embed/lib/edit-store/types.ts:73` `readonly hiddenByUndo?: boolean;`(state.items 잔류)
- 참조: `packages/embed/lib/edit-store/reducer.ts:357-366` `if (action.revertedMoveId !== undefined)` / `hiddenByUndo: true` 토글만(case 시작 352 `case 'domMove/historyUpdated': {`, 353 `setTabMoveCounts`)
- 참조: `packages/embed/lib/overlay/dom-move-history.ts:167-171` 새 push 시 `redoStack.length = 0;`(168), redoStack 비움 지점 168·241·281·291

## 제약 (Constraints)
- `packages/embed`만 수정 대상, `packages/shared` 계약 변경 없음(AGENTS.md §4-1 의존 방향·§4-2).
- embed 탭은 고정 `EMBED_TAB_ID`(`packages/embed/embed/constants.ts:4` `export const EMBED_TAB_ID = 1 as const;`)이며 리듀서 `moveHistoryByTab` 구조는 유지한다.
- Redo 가능 상태의 숨김 초안은 제거하면 안 된다(Redo 시 복원 필요).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [IDEA-20261216-100754] Undo로 숨긴 dom_move 초안이 Redo 불가 상태 후에도 메모리에 잔류 — 정리 시점 추가 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100754)
- D-01: INBOX 승격 1건 = 1 intent로 생성하고, 해결 방향은 원 요구의 "정리 시점 추가"로 한다(통지 메시지·정리 트리거는 spec에서 설계) — 근거: 원 요구에 방향 명시 / 폐기 대안: 없음.
- D-02: c8595e9 Extension 제거에 따라 대상 패키지를 packages/embed로 재기준화(2026-12-16 사용자 요청) — 근거: `packages/extension` 삭제, embed(inspector.js 주입) 단일화 / 폐기 대안: 없음.
- 참조: 화면(`packages/embed/lib/edit-store/selectors.ts:15` `item.hiddenByUndo !== true`)·전송에서만 제외, 제거는 Reset(dropTabDrafts `packages/embed/lib/edit-store/reducer.ts:101-104`)뿐 — embed-app이 provider에 `tabs` prop(`packages/embed/lib/edit-store/provider.tsx:66`) 미전달로 탭 이동·탭 닫힘 미연결.
- 참조: 패널 수신 `packages/embed/embed/InspectorPanel.tsx:437-442`(COMMITTED 분기 422, `type: 'domMove/historyUpdated',` 438, tabId 고정 `EMBED_TAB_ID` 439)·HISTORY_UPDATED 449, 454-465 — 두 경로 모두 `domMove/historyUpdated` 하나로 수렴.
- 참조: 테스트 `packages/embed/lib/edit-store/dom-move.test.ts:48`, `packages/embed/lib/edit-store/types.test.ts`, `packages/embed/lib/overlay/dom-move-history.test.ts:81`.
- 범위 밖·전제: 다른 INT-20261215-140844 후속 NOTE는 별도 intent.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); 출처 `docs/intent/done/INT-20261215-140844-dom-drag-move-edit/` 정합성 리뷰 후속 NOTE(비차단).
- 환경·재현: HEAD 8f83bd0 embed 기준 재매핑(c8595e9 이후).
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan 작성 → redo 스택 초기화 통지·숨김 초안 제거 회귀 테스트 추가 후 구현.
- 관련: INT-20261215-140844 (출처 intent), INT-20261216-151403 (공통 접점: 151403 send/success 후 `packages/embed/lib/messages/install-content.ts:428` HISTORY_UPDATED는 keep 없으면 redoCount 0 → 151403 E-2(hiddenByUndo 미전송 항목 Redo용 보존)와 충돌, 151403 선행 권장; 둘 다 `reducer.ts` setTabMoveCounts 주변·`dom-move.test.ts` 수정), INT-20261216-151406 (`dom-move-history.ts` 동일 파일)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] Step 1 — 카운트 반영 경로 확인: `InspectorPanel.tsx:437-442`(COMMITTED)·`:449, 454-465`(HISTORY_UPDATED)가 `types.ts:158` `'domMove/historyUpdated'`로 수렴함을 확인(A-02) (2026-12-17)
- [x] T-02 [P2] Step 2 — 회귀 테스트 선작성(실패 확인): `dom-move.test.ts:48` describe에 AC-01(`redoCount: 0` → 숨김 초안 제거)·AC-02(`redoCount ≥ 1` 보존, 다른 탭 불변) 케이스 추가 (depends: T-01) (2026-12-17)
- [x] T-03 [P2] Step 3 — 리듀서 정리 로직 구현: `reducer.ts:352-367` `domMove/historyUpdated` case에서 `redoCount === 0`이면 해당 탭 `hiddenByUndo: true` dom_move 초안 제거, 제거 대상 0건이면 기존 상태 참조 반환(NFR-02, FR-01~03) (depends: T-02) (2026-12-17)
- [x] T-04 [P2] Step 4 — 패키지 검증: `pnpm --filter @csspicker/embed test`·`pnpm --filter @csspicker/embed typecheck` Exit 0(AC-03) (depends: T-03) (2026-12-17)

## 결과
- 완료일: 2026-12-17 — `domMove/historyUpdated`에서 `redoCount === 0`일 때 해당 탭 `hiddenByUndo === true` dom_move 초안을 정리하는 `pruneHiddenDomMoves`를 구현하고 회귀 테스트 5건(T1~T5)을 추가했다.
- embed test 123 files/904 tests·typecheck·대상 2파일 `oxfmt --check`·`oxlint` Exit 0, `packages/shared` 및 그 외 코드 변경 0건, 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`(비차단 문서 위생 NOTE 2건).
- 상세: [result.md](result.md)
