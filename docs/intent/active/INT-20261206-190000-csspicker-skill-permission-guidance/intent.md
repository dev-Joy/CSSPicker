---
id: INT-20261206-190000
title: z_skill_csspicker 에이전트 편집 권한 확인 모드 권장·허용 경로 프로젝트 한정 안내 추가
status: active
priority: P2
created: 2026-12-06
updated: 2026-12-08
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: z_skill_csspicker 에이전트 편집 권한 확인 모드 권장·허용 경로 프로젝트 한정 안내 추가

## 문제 (Problem)
- styleRequest 처리 에이전트가 권한 확인 생략 모드로 돌면 D-06 가드 우회 시 방어 수단이 없다.
- 영향: CSSPicker 변경을 반영하는 에이전트 사용자·대상 프로젝트 파일 시스템.

## 제안 결과 (Proposed outcome)
- z_skill_csspicker(INT-20261204-014558)에 "편집 권한 확인 모드 권장·허용 경로 프로젝트 한정" 안내가 추가되어, 사용자가 권한 확인 모드와 프로젝트 한정 허용 경로로 에이전트를 실행하도록 안내받는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: z_skill_csspicker로 styleRequest를 처리하는 에이전트 운영자.
- 시스템: z_skill_csspicker 스킬 문서(INT-20261204-014558 산출물, 저장 위치는 착수 시 확인 — 코드 조사 없음).

## 제약 (Constraints)
- 안내 추가가 대상이며 D-06 가드 동작 자체는 변경하지 않는다(IDEA 원문 범위).
- z_skill_csspicker 원본이 외부 저장소(zAgentSet)에 있으면 해당 저장소 절차를 따른다(INT-20261204-014558 범위 밖·전제 참조).
- 인코딩 UTF-8 No BOM·LF.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "[IDEA-20261206-130620] 에이전트 실행 권한 안내: styleRequest 처리 에이전트가 권한 확인 생략 모드로 돌면 D-06 가드 우회 시 방어 수단 없음 → z_skill_csspicker(INT-20261204-014558)에 "편집 권한 확인 모드 권장·허용 경로 프로젝트 한정" 안내 추가 — 출처: 성능·보안·최적화 점검(2026-12-06) / 관련: INT-20261206-005538" (출처: `docs/intent/_ideas/INBOX.md` IDEA-20261206-130620, 승격 2026-12-06)
- D-01: INBOX 승격 — IDEA 1건 = 1 intent로 생성, 근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음
- 참조: 관련 intent INT-20261204-014558(z_skill_csspicker 연동 — 안내 추가 대상 스킬)
- 참조: `docs/intent/planned/INT-20261206-005538-note-only-send-to-pending/intent.md` ## 제약 D-06 styleRequest 구조적 가드(수정 범위 `scope`별 허용 대상·workspaceRoot 내부 한정)
- 참조: INT-20261204-014558 `intent.md` 범위 밖·전제 — zAgentSet 저장소 파일의 실제 편집·커밋은 해당 저장소 intent/절차 소관
- 범위 밖·전제: D-06 가드 자체의 구현·변경은 범위 밖이며 안내 문구 추가만 다룬다. D-06은 INT-20261206-005538 `intent.md` ## 제약 D-06 styleRequest 구조적 가드 결정이다.
- 환경·재현: (해당 사항 없음)
- 인계 지시: INT-20261206-005538 D-06 가드 내용과 z_skill_csspicker 스킬 원본 위치를 먼저 확인 → `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 → 안내 문구 추가.
- 인계 지시: INT-20261204-014558 T-08 후속(zAgentSet 스킬 수정)과 묶어 처리 가능 — intent 취소·병합 없이 동일 작업 단위로 진행(2026-12-06 planned 교차 검토 반영(사용자 승인)).

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] `zAgentSet/src/skills/z_skill_csspicker/SKILL.md` 운영 보안 안내 추가 (Plan Step 1~2)
- [ ] T-02 [P2] `zAgentSet` 워크로그(`WORKS.md`·`WORKS_HISTORY.md`) 기록 (Plan Step 3)
- [ ] T-03 [P2] 인코딩·`update.sh --dry-run`·`verify-docs.mjs`·정합성 2-pass 검증 (Plan Step 4)
- [ ] T-04 [P2] 전역 배포 안내 및 완료 전이(사용자 확인 후) (Plan Step 5)
