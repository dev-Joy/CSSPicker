---
id: INT-20261206-190004
title: edit-store effects.ts change:applied·change:skipped 프리뷰 제거 tabId 필터 reducer.ts 일치화
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-07
updated_at: 2026-12-06T19:00:04+09:00
---

# Intent: edit-store effects.ts change:applied·change:skipped 프리뷰 제거 tabId 필터 reducer.ts 일치화

## 문제 (Problem)
- `packages/extension/lib/edit-store/effects.ts`에서 `change:applied`·`change:skipped` 수신 시 프리뷰 제거가 `reducer.ts`와 동일한 `tabId` 필터 대조를 하지 않는다.
- 영향: 여러 탭에서 Extension을 사용하는 사용자(다른 탭 이벤트로 프리뷰가 제거될 수 있는 불일치).

## 제안 결과 (Proposed outcome)
- `effects.ts`의 `change:applied`·`change:skipped` 프리뷰 제거가 `reducer.ts`와 동일한 `tabId` 필터 대조로 일치한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Extension 다중 탭 사용자.
- 시스템: `packages/extension/lib/edit-store/effects.ts`, `packages/extension/lib/edit-store/reducer.ts`(기준 동작).

## 제약 (Constraints)
- AGENTS.md §3 Surgical Changes, §4.5 단위 테스트는 대상 옆 `*.test.ts(x)`.
- 단일 패키지 수정 시 `pnpm --filter <pkg> test`(AGENTS.md §4.7), 인코딩 UTF-8 No BOM·LF.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "[IDEA-20261206-184011] `packages/extension/lib/edit-store/effects.ts`에서 `change:applied`·`change:skipped` 프리뷰 제거 시 `reducer.ts`와 동일하게 `tabId` 필터 대조 일치화 — 출처: `docs/intent/done/` 검증(2026-12-06) / 관련: INT-20261204-014557" (출처: `docs/intent/_ideas/INBOX.md` IDEA-20261206-184011, 승격 2026-12-06)
- D-01: INBOX 승격 — IDEA 1건 = 1 intent로 생성, 근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음
- 참조: `packages/extension/lib/edit-store/effects.ts` `change:applied`·`change:skipped` 프리뷰 제거(IDEA 원문 기재, 라인 미기재)
- 참조: `packages/extension/lib/edit-store/reducer.ts` `tabId` 필터 대조 기준(IDEA 원문 기재, 라인 미기재)
- 참조: 관련 intent INT-20261204-014557(done — Extension UI·프리뷰 엔진)
- 범위 밖·전제: `reducer.ts`의 `tabId` 필터 동작이 기준이며 reducer 동작 변경은 범위 밖이다.
- 환경·재현: 승격 시점(2026-12-06) 작업 트리에 `packages/extension/lib/edit-store/reducer.ts`·`types.ts`·`batch.ts` 미커밋 수정 존재(git status) — 착수 시 최신 상태 기준으로 대조.
- 인계 지시: 미커밋 edit-store 변경 반영 여부 확인 → `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 → `effects.ts` `tabId` 필터 일치화 및 다중 탭 단위 테스트 추가.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] `effects.ts`에 `matches`·`findMatching` 헬퍼 추가 및 `change:applied`·`change:skipped` `tabId` 필터 대조 적용 (2026-12-07)
- [x] T-02 [P2] `effects.test.ts`에 다중 탭 `tabId` 필터 단위 테스트 추가 (depends: T-01) (2026-12-07)
- [x] T-03 [P2] `@csspicker/extension` test·typecheck 및 `pnpm lint`·`pnpm format:check`·diff 범위 검증 (depends: T-02) (2026-12-07)
- [x] T-04 [P2] `zAgent-conformance-reviewer` 1-pass 정합성 검증 통과 (depends: T-03) (2026-12-07)

## 결과 (Outcome)
- `packages/extension/lib/edit-store/effects.ts`에 `matches`·`findMatching`을 추가해 `change:applied`·`change:skipped` 프리뷰 제거에 `reducer.ts`와 동일한 전수 `tabId` 필터 대조를 적용하고(`reducer.ts` diff 0줄), `effects.test.ts`에 다중 탭 단위 테스트 5건을 추가했다(완료일: 2026-12-07, T-01~T-04 완료).
- `@csspicker/extension` test(88 files / 563 tests, `effects.test.ts` 15/15)·typecheck·`oxlint`(0 warnings / 0 errors)·`verify-invariants`(0건)·수정 2파일 `oxfmt --check` 전수 Exit 0 및 정합성 게이트 `조건부-실행` `1-pass` `PASS_WITH_NOTES`를 통과했다.
- 상세: [result.md](result.md)
