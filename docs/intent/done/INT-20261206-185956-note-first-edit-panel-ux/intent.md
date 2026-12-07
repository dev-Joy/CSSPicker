---
id: INT-20261206-185956
title: 편집 패널 자연어 스타일 요청(styleRequest) 입력란 중심 UX 개편·메모 보조 입력·CSS 속성 편집 고급 옵션화
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-07
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: 편집 패널 자연어 스타일 요청(styleRequest) 입력란 중심 UX 개편·메모 보조 입력·CSS 속성 편집 고급 옵션화

## 문제 (Problem)
- 편집 패널이 자연어 스타일 요청(`styleRequest`, INT-20261206-005538) 입력란 중심 UX가 아니어서 CSS를 모르는 사용자가 사용하기 어렵다(IDEA 원문 목표 "CSS 모르는 사용자도 사용 가능" 기준, 원문 "메모 중심"은 D-02로 재정의).
- 영향: Extension 편집 패널 사용자 중 CSS 비전문가.

## 제안 결과 (Proposed outcome)
- 편집 패널이 자연어 스타일 요청(`styleRequest`, INT-20261206-005538) 입력란 중심 UX로 개편되고, 메모(note)는 순수 데이터 보조 입력으로, CSS 속성 편집은 고급 옵션으로 제공된다(D-02).
- 목표: CSS 모르는 사용자도 사용 가능.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Extension 사이드패널 편집 패널 사용자(CSS 비전문가 포함).
- 시스템: `packages/extension` 편집 패널 UI(대상 컴포넌트는 착수 시 확인 — 코드 조사 없음).

## 제약 (Constraints)
- AGENTS.md §3 Surgical Changes, §4.5 파일 명명·테스트 위치(`PascalCase.tsx`, `*.test.ts(x)`).
- 공유 계약(`@csspicker/shared`) 변경이 수반되면 AGENTS.md §4.2 순서(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선 갱신) 준수.
- 인코딩 UTF-8 No BOM·LF(AGENTS.md §2).
- 메모(note)는 지시로 해석하지 않는 순수 데이터 유지(INT-20261206-005538 D-04·D-05, INT-20261204-014558 R-11) — 자연어 지시 입력은 `styleRequest`만 사용한다.
- 선행 의존: INT-20261206-005538(`styleRequest` 필드·전용 입력란 신설) 완료 후 착수한다(D-02).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "[IDEA-20261206-010026] 편집 패널을 메모(자연어) 중심 입력 UX로 개편, CSS 속성 편집은 고급 옵션으로 — 목표: CSS 모르는 사용자도 사용 가능 / 관련: INT-20261206-005538" (출처: `docs/intent/_ideas/INBOX.md` IDEA-20261206-010026, 승격 2026-12-06)
- D-01: INBOX 승격 — IDEA 1건 = 1 intent로 생성, 근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음
- D-02: 편집 패널 중심 입력을 메모가 아닌 자연어 스타일 요청(`styleRequest`) 입력란으로 재정의하고 메모는 순수 데이터 보조 입력·CSS 속성 편집은 고급 옵션으로 둔다(INT-20261206-005538 완료 후 착수, 폴더명 유지) — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), 메모 중심 해석 시 프롬프트 인젝션 경계 붕괴(005538 D-04·D-05, 014558 R-11) / 폐기 대안: 메모를 자연어 지시로 사용
- 참조: 관련 intent INT-20261206-005538(자연어 스타일 요청 전용 입력 신설 및 단독 전송 허용 — 메모 입력·전송 경로 연관)
- 참조: (코드 조사 없음) — 편집 패널 현행 구성은 착수 시 확인
- 범위 밖·전제: 자연어 스타일 요청 전용 입력 신설·단독 전송 허용 자체는 INT-20261206-005538 소관이며, 본 intent는 편집 패널 입력 UX 배치(`styleRequest` 입력란 중심·메모 보조 입력·CSS 속성 편집 고급 옵션화, D-02)를 다룬다.
- 환경·재현: (해당 사항 없음)
- 인계 지시: INT-20261206-005538 완료(선행 의존, D-02)를 먼저 확인한 뒤 `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 → 편집 패널 현행 구성 조사(`zAgent-researcher`) → UX 개편 구현.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P1] 선행 의존 INT-20261206-005538 완료 및 spec §10 Q-1~Q-3 확정 확인 (plan Step 0) (2026-12-07)
- [x] T-02 [P1] `EditPanel.tsx` styleRequest 중심 입력·고급 옵션 접힘 개편 및 `NoteInput` 보조 정리 (plan Step 1~2, depends: T-01) (2026-12-07)
- [x] T-03 [P1] `EditPanel.test.tsx` 단위 테스트 갱신·확충 (plan Step 3, depends: T-02) (2026-12-07)
- [x] T-04 [P2] E2E 헬퍼·영향 UI E2E 4종 갱신 (plan Step 4, depends: T-02) (2026-12-07)
- [x] T-05 [P1] 확장 빌드·린트·포맷·테스트 종합 검증 (plan Step 5, depends: T-03, T-04) (2026-12-07)

## 결과
- `styleRequest` 중심 편집 패널 개편과 CSS 속성 편집 고급 옵션화를 완료했다(커밋 `d46f39f`, Tier 2).
- lint·format·typecheck·test·build 전부 Exit 0, 정합성 게이트 `조건부-실행` 재판정 PASS_WITH_NOTES(비차단).
- 상세: [result.md](result.md)
