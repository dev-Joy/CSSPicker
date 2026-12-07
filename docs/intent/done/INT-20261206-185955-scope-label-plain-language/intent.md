---
id: INT-20261206-185955
title: scope 선택·영향 인스턴스 확인·skip 사유 라벨 문구 쉬운 말 개편
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-07
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: scope 선택·영향 인스턴스 확인·skip 사유 라벨 문구 쉬운 말 개편

## 문제 (Problem)
- scope 선택·영향 인스턴스 확인 문구가 CSS 비전문가용 쉬운 말로 되어 있지 않아, CSS를 모르는 사용자가 변경 적용 범위를 이해하기 어렵다(IDEA 원문 기준).
- 영향: Extension 사이드패널에서 scope를 고르고 영향 인스턴스를 확인하는 CSS 비전문가 사용자.

## 제안 결과 (Proposed outcome)
- scope 선택·영향 인스턴스 확인 문구가 CSS 비전문가용 쉬운 말("이 버튼만 / 같은 버튼 전부" 등)로 표시되어, 사용자가 용어 지식 없이 적용 범위를 선택·확인할 수 있다.
- 사이드패널 큐 행의 skip 사유 표시 라벨("실패:" — `packages/extension/components/StatusBadge.tsx:45-47`)도 CSS 비전문가용 쉬운 말로 개편된다(D-02).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Extension 사이드패널 편집 사용자(특히 CSS 비전문가).
- 시스템: `packages/extension`의 scope 선택·영향 인스턴스 확인 UI 문구(대상 컴포넌트·파일은 착수 시 확인 — 코드 조사 없음), skip 사유 표시 라벨 `packages/extension/components/StatusBadge.tsx:45-47`(D-02).

## 제약 (Constraints)
- AGENTS.md §3 Surgical Changes: 요청된 문구 범위만 최소 수정.
- AGENTS.md §4.5: React 컴포넌트 `PascalCase.tsx`, 단위 테스트는 대상 옆 `*.test.ts(x)`.
- 단일 패키지 수정 시 `pnpm --filter <pkg> test`(AGENTS.md §4.7), 인코딩 UTF-8 No BOM·LF(AGENTS.md §2).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "[IDEA-20261206-010025] scope 선택·영향 인스턴스 확인 문구를 CSS 비전문가용 쉬운 말로 개편("이 버튼만 / 같은 버튼 전부" 등) — 관련: INT-20261206-005538" (출처: `docs/intent/_ideas/INBOX.md` IDEA-20261206-010025, 승격 2026-12-06)
- D-01: INBOX 승격 — IDEA 1건 = 1 intent로 생성, 근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음
- D-02: 범위에 skip 사유 표시 라벨("실패:" — `StatusBadge.tsx:45-47`) 쉬운 말 개편 추가 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), INT-20261206-005538이 IDEA-20261206-010025로 위임했으나 승격 시 누락 / 폐기 대안: 005538 범위로 환원
- 참조: 관련 intent INT-20261206-005538(자연어 스타일 요청 전용 입력 신설 및 단독 전송 허용 — IDEA 원문 관련 표기)
- 참조: (코드 조사 없음) — 현행 문구 위치·문자열은 착수 시 확인
- 참조: `packages/extension/components/StatusBadge.tsx:45-47` "실패: {skipReason}" skip 사유 표시(INT-20261206-005538 참조 인용)
- 범위 밖·전제: scope 동작·계약(`scope` 값·영향 인스턴스 계산) 변경은 범위 밖이며 표시 문구 개편만 다룬다.
- 환경·재현: (해당 사항 없음)
- 인계 지시: 착수 전 `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 → `zAgent-researcher`로 scope 선택·영향 인스턴스 확인 문구·skip 사유 라벨 위치 확인 → 문구 대응표("이 버튼만 / 같은 버튼 전부" 등) 확정 후 구현.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] `ScopeSelector.tsx` 쉬운 말 개편(+ 공통 scope 라벨 맵, Step 1) (2026-12-07)
- [x] T-02 [P2] `InstanceImpactBadge.tsx`·`StatusBadge.tsx` 쉬운 말 개편 (Step 2) (2026-12-07)
- [x] T-03 [P2] 보조 문구(`QueueItemRow.tsx`·`selectors.ts`) 통일 — Q2 (A) 확정 시 (Step 3) (2026-12-07)
- [x] T-04 [P2] `packages/extension` 단위 테스트 단언 갱신 (Step 4) (2026-12-07)
- [x] T-05 [P2] 테스트·타입·빌드·린트·포맷 및 정합성 검증 (Step 5) (2026-12-07)

## 결과
- scope·영향 인스턴스·skip 사유 라벨 문구 쉬운 말 개편 완료(공통 라벨 맵 `scope-labels.ts` 신설, `84a2434` / v0.1.51), extension test 668 passed·typecheck·build·format:check Exit 0.
- 정합성 `조건부-실행` 재판정 `PASS_WITH_NOTES` — 잔여: lint `verify-docs` 베이스라인 11건, `spec.md §7` E-2 문구 상충(비차단 NOTE).
- 상세: [result.md](result.md)
