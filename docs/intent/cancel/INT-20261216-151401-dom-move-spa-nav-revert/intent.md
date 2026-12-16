---
id: INT-20261216-151401
title: SPA 해시/URL 변경 시 dom_move DOM 순서 미원복 보정
status: cancel
priority: P2
created: 2026-12-16
updated: 2026-12-16
updated_at: 2026-12-16T15:19:38+09:00
---

# Intent: SPA 해시/URL 변경 시 dom_move DOM 순서 미원복 보정

## 문제 (Problem)
- SPA 해시/URL 변경(탭 `status==='loading' || url!==undefined`) 시 dom_move 초안·이동 이력은 폐기되지만 페이지 DOM의 이동된 순서는 원복되지 않는다.
- 원복 경로도 사용자 안내도 없어, 사용자는 화면에 남은 이동 결과가 큐/이력에 없는 불일치 상태를 인지하지 못한다(이후 Undo 불가).

## 제안 결과 (Proposed outcome)
- SPA 내비게이션 시 이동된 DOM 순서가 원복되거나, 원복하지 않는다면 "이동 이력이 폐기되었고 화면 순서는 유지됨" 등의 안내가 사이드패널에 표시된다(방식은 미해결 질문에서 확정).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: SPA(해시 라우팅·pushState) 페이지에서 dom_move 편집 중 내비게이션하는 사용자.
- 시스템: `packages/extension/lib/messages/`(background-router·install-content), `packages/extension/entrypoints/background.ts`, `packages/extension/lib/edit-store/reducer.ts`, `packages/extension/entrypoints/sidepanel/App.tsx`.
- 참조: `packages/extension/lib/messages/background-router.ts:476-485` onTabUpdated(`status==='loading' || url!==undefined`)→onTabNavigated, 리스너 `packages/extension/entrypoints/background.ts:92`
- 참조: `packages/extension/lib/messages/background-router.ts:396-428` PREVIEW_CLEAR 전송·TAB_NAVIGATED broadcast
- 참조: `packages/extension/lib/messages/install-content.ts:526-541` PREVIEW_CLEAR가 `domMoveHistory?.clear()`·`clearPendingMoveResolves()`만 호출, `revertAll` 미호출
- 참조: `packages/extension/lib/edit-store/reducer.ts:305-309` tab/navigated가 draft·카운트 폐기(dispatch `packages/extension/entrypoints/sidepanel/App.tsx:873-886`)

## 제약 (Constraints)
- `packages/extension`만 수정 대상, `packages/shared` 계약 변경 없음(AGENTS.md §4-1). 메시지 타입 추가가 필요하면 extension 내부 메시지 계층에서 처리한다.
- 전체 페이지 리로드(`status==='loading'`)는 DOM이 새로 그려지므로 원복 대상이 아닐 수 있음 — SPA 내비게이션과 구분 필요.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [IDEA-20261216-100751] SPA 해시/URL 변경 시 dom_move 초안·이동 이력은 폐기되나 DOM 순서는 원복되지 않음 — 원복 또는 안내 표시 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100751)
- D-01: INBOX 승격 1건 = 1 intent로 생성하고 원복 vs 안내 선택은 미해결 질문으로 남긴다 — 근거: 원 요구가 두 대안을 병기 / 폐기 대안: 추측으로 원복 확정.
- 참조: 이력·초안 폐기만 수행되고 DOM 원복 경로·안내 없음(`packages/extension/lib/messages/install-content.ts:526-541`, `packages/extension/lib/edit-store/reducer.ts:305-309`).
- 참조: 테스트 `packages/extension/lib/messages/install-content.test.ts:267`, `packages/extension/lib/edit-store/reducer.test.ts`.
- 범위 밖·전제: INT-20261215-140844 후속 NOTE 중 다른 6건은 별도 intent. 출처 intent는 done 상태로 재개하지 않는다.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); 출처 `docs/intent/done/INT-20261215-140844-dom-drag-move-edit/` 정합성 리뷰 후속 NOTE(비차단).
- 인계 지시: 미해결 질문(원복 vs 안내) 확정 → `z_skill_intent_to_specplan` → `install-content.test.ts:267` 부근에 내비게이션 시 원복/안내 회귀 테스트 추가 후 구현.
- 관련: INT-20261215-140844 (출처 intent)

## 미해결 질문 (Open questions)
- [x] SPA URL 변경 시 DOM 순서를 원복(`revertAll`)할 것인가, 원복 없이 안내 표시만 할 것인가? → 답변: 이력 폐기 전 `revertAll`로 원복하되 문서에서 분리된(라우터 교체) 노드는 건너뛰고, 건너뛴 항목이 있을 때만 사이드패널에 안내 표시 (2026-12-16)

## 작업 (Tasks)
- [ ] T-01 [P2] (착수 시 분해 예정)

## 취소 (Cancelled)
- 사유: 커밋 c8595e9에서 Chrome Extension(packages/extension) 제거·inspector.js 주입(packages/embed) 단일화로 전제 소멸 — embed에는 background tabs.onUpdated→PREVIEW_CLEAR 경로가 호출되지 않는 죽은 코드(packages/embed/lib/background/feature-router.ts:4-7, 비테스트 import 0건)이고 SPA 내비 감지 자체가 없어(embed/embed-app.tsx:122-123 pagehide destroy) "이력 폐기·DOM 미원복" 상황이 발생하지 않음. 참고: SPA 내비 후 이전 화면 이력·초안 잔류(반대 문제)는 별개 사안.
- 처리: 사용자 요청(2026-12-16)으로 planned/ → cancel/ 이동(intent.md·spec.md·plan.md 동반), 코드 변경 없음
- 취소일: 2026-12-16
