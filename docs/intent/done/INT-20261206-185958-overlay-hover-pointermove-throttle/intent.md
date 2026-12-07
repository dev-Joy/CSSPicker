---
id: INT-20261206-185958
title: 오버레이 hover pointermove 핸들러 requestAnimationFrame 단위 throttle
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-07
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: 오버레이 hover pointermove 핸들러 requestAnimationFrame 단위 throttle

## 문제 (Problem)
- pointermove 핸들러에 throttle이 없어(`packages/extension/lib/overlay/controller.ts:111`) 이벤트마다 `:70-79`의 elementFromPoint·getBoundingClientRect가 실행된다.
- 영향: Pick 모드 hover 중인 페이지 렌더링 성능. 심각도 낮음(성능·보안·최적화 점검 P9).

## 제안 결과 (Proposed outcome)
- 일반 hover pointermove 처리가 requestAnimationFrame 단위로 합쳐져, 프레임당 elementFromPoint·getBoundingClientRect 호출이 최대 1회로 제한된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Extension Pick(hover) 사용자.
- 시스템: `packages/extension/lib/overlay/controller.ts`(pointermove 핸들러·hover 계산).

## 제약 (Constraints)
- AGENTS.md §3 Surgical Changes, §4.1 `extension`은 Node 내장 모듈 import 금지.
- INT-20261206-011009의 레이어 순환 후보 계산 rAF 처리와 같은 파일을 다룰 수 있으므로 중복·충돌 없이 정합해야 한다.
- 착수 순서: 본 intent(일반 hover rAF)를 INT-20261206-011009보다 먼저 구현하고, 011009 T-02 후보 계산 rAF는 본 intent의 rAF 루프 위에 통합한다(중복 rAF 루프 금지), `event.isTrusted` 확인 유지(D-02).
- 단일 패키지 수정 시 `pnpm --filter <pkg> test`(AGENTS.md §4.7), 인코딩 UTF-8 No BOM·LF.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "[IDEA-20261206-130618] pointermove 핸들러 throttle 없음(`packages/extension/lib/overlay/controller.ts:111`, `:70-79` elementFromPoint·getBoundingClientRect) — requestAnimationFrame 단위 처리 — 출처: 성능·보안·최적화 점검 P9(2026-12-06) / 심각도 낮음 / 일부 처리: INT-20261206-011009(레이어 순환 후보 계산의 rAF 단위 처리, ## 제약·후보 캐시) — 일반 hover pointermove 처리는 미포함" (출처: `docs/intent/_ideas/INBOX.md` IDEA-20261206-130618, 승격 2026-12-06)
- D-01: INBOX 승격 — IDEA 1건 = 1 intent로 생성, 근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음
- D-02: 착수 순서 확정 — 본 intent(일반 hover rAF) 선행, INT-20261206-011009 T-02 후보 계산 rAF는 그 rAF 루프 위에 통합(중복 rAF 루프 금지)·`event.isTrusted` 확인 유지 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), 동일 `controller.ts` pointermove 경로 중복·충돌 방지 / 폐기 대안: 011009 선행 또는 각자 rAF 루프 운영
- 참조: `packages/extension/lib/overlay/controller.ts:111` pointermove 핸들러(throttle 없음, IDEA 원문 기재)
- 참조: `packages/extension/lib/overlay/controller.ts:70-79` elementFromPoint·getBoundingClientRect 호출(IDEA 원문 기재)
- 참조: 관련 intent INT-20261206-011009 `intent.md` ## 제약(후보 캐시) 레이어 순환 후보 계산의 rAF 단위 처리
- 범위 밖·전제: 레이어 순환 후보 계산의 rAF 단위 처리는 INT-20261206-011009(## 제약·후보 캐시) 소관으로 본 intent 범위 밖이며, 본 intent는 일반 hover pointermove 처리만 다룬다.
- 환경·재현: (해당 사항 없음) — 출처 점검 P9(2026-12-06), 실측 수치 없음
- 인계 지시: 본 intent를 INT-20261206-011009보다 먼저 착수(D-02) — `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 → `controller.ts:111`·`:70-79` 라인 재확인 → 일반 hover pointermove rAF 단위 처리 구현.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] `controller.ts` 일반 hover `pointermove` 단일 rAF 루프 코얼레싱·취소·폴백 구현 (2026-12-07)
- [x] T-02 [P2] `controller.test.ts` rAF 단위 테스트 보강 및 기존 테스트 정합 (depends: T-01) (2026-12-07)
- [x] T-03 [P2] `@csspicker/extension` test·typecheck·build 및 루트 lint·format:check 검증 (depends: T-02) (2026-12-07)

## 결과 (Outcome)
- `packages/extension/lib/overlay/controller.ts`에 일반 hover `pointermove` 단일 rAF 루프 코얼레싱(`pendingPoint`, `frameScheduled`, `cancelPendingFrame`, `updateHover`, `flushHover`, `scheduleHoverFrame`, `setTimeout(0)` 폴백, `disable()` 취소·`active` 이중 가드, `PickControllerDeps.requestFrame?`/`cancelFrame?` 주입)을 구현하고 `controller.test.ts` 단위 테스트 14건(기존 4건 정합 + AC-1~AC-4 신규 10건)을 통과했다(완료일: 2026-12-07, T-01~T-03 완료).
- `@csspicker/extension` test(89 files / 577 tests)·typecheck·build(`[verify-manifest] ok`)·`oxlint`·`verify-invariants`·대상 2파일 `oxfmt --check` 전수 Exit 0 및 정합성 게이트 `조건부-실행` `1-pass` `PASS_WITH_NOTES`(요구 ID 19/19, SSOT 13/13)를 통과했다.
- 상세: [result.md](result.md)
