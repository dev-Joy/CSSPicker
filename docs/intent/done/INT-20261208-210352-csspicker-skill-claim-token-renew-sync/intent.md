---
id: INT-20261208-210352
title: z_skill_csspicker claimToken·renew_changes 계약 동기화
status: done
priority: P1
created: 2026-12-08
updated: 2026-12-09
updated_at: 2026-12-08T21:31:49+09:00
---

# Intent: z_skill_csspicker claimToken·renew_changes 계약 동기화

## 문제 (Problem)
- INT-20261206-185959(v0.1.81)로 claimed 항목의 `mark_changes_applied`·`release_changes`가 `claimToken` 필수가 되었으나(불일치·누락 `409 claim-token-mismatch`, 다건 원자 거부), 저장소 밖 `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md`는 토큰 없이 호출하도록 안내해 실사용 시 409가 발생한다.
- 장기 작업 claim 연장 도구 `renew_changes`(기본 claim 타임아웃 2h)가 추가되었으나 스킬에 안내가 없어 장기 반영 중 claim 만료·중복 claim 위험이 남는다.
- 영향: z_skill_csspicker로 CSSPicker pending 변경을 반영하는 에이전트 전원.

## 제안 결과 (Proposed outcome)
- 스킬이 `list_pending_changes({ claim: true })` 응답의 `claimToken`을 보관해 `mark_changes_applied`·`release_changes` 호출에 전달하며, 정상 흐름에서 409가 발생하지 않는다.
- 장기 작업(위임 반영·검증이 길어지는 경우) 시 `renew_changes`를 주기 호출해 claim을 유지하도록 안내한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: z_skill_csspicker 기반 CSS 변경 반영 에이전트(오케스트레이터).
- 시스템: `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md`(배포 원본은 zAgentSet 저장소 `src/skills/`), CSSPicker MCP 도구 5종(`list_pending_changes`·`mark_changes_applied`·`release_changes`·`renew_changes`·`get_screenshot`).

## 제약 (Constraints)
- 계약 SSOT는 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6이며 스킬은 이름 인용·요약만 하고 재정의하지 않는다.
- `[배포·계약 자산 경로]`(`src/skills/`) 실질 규칙·계약 변경이므로 §A 3호 ② `필수(하드)` 후보.
- 토큰은 로그·보고에 노출하지 않는다(INT-20261206-185959 D-02 토큰 로그 비노출).
- 인코딩 UTF-8 No BOM·LF·EOF 개행.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: INT-20261206-185959 완료 후속 — z_skill_csspicker 스킬 claimToken·renew_changes 동기화(실사용 시 409 발생) (출처: 대화 요청, INT-20261206-185959 result.md `## 잔여 리스크 및 후속`)
- D-01: 별도 후속 intent로 등록, 우선순위 P1 — 근거: 현행 스킬이 v0.1.81 계약에서 실사용 시 409로 실패 / 폐기 대안: 없음
- 참조: `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md:18-19` `mark_changes_applied`·`release_changes` 입력 표에 `claimToken` 없음
- 참조: `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md:43` S2 `list_pending_changes({ workspaceRoot, claim: true })` — `claimToken` 보관 지시 없음
- 참조: `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md:133` E-7 `release_changes({ ids })`·claim 타임아웃 `7200000`ms 폴백 안내
- 참조: `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md:140` 중단 시 `release_changes({ ids })` 해제 — 토큰 미전달
- 참조: INT-20261206-185959 — `POST /changes/renew`·MCP `renew_changes`(도구 5종), 불일치·누락 `409 claim-token-mismatch` 원자 거부, renew 토큰 누락은 400(스키마 검증), Q1 extension 강제 해제 토큰 불요, Q2 pending 직접 전이 토큰 불요
- 범위 밖·전제: CSSPicker 저장소 코드(daemon·mcp-server·shared) 변경 없음, 스킬 문서만 대상. 라인 번호는 2026-12-08 기준 부근 값.
- 환경·재현: CSSPicker v0.1.81 데몬 + 현행 스킬 S5 `mark_changes_applied({ ids })` 호출 시 `409 claim-token-mismatch`
- 인계 지시: 미해결 질문(INT-20261206-190000 범위 병합 여부) 확정 → `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 → 스킬 수정(§1 도구 표·S2·S5·E-7·중단 시 해제·renew 안내).
- 관련 intent: INT-20261206-185959, INT-20261206-190000

## 미해결 질문 (Open questions)
- [x] INT-20261206-190000(z_skill_csspicker 에이전트 편집 권한 안내, active)과 범위를 병합할지, 별도 intent로 진행할지. → 답변: 별도 진행(190000은 커밋·done 전이 완료로 병합 대상 없음) (2026-12-08)

## 작업 (Tasks)
- [x] T-01 [P1] 스킬 §1 도구 표에 `claimToken` 입력·`renew_changes` 도구 반영 (2026-12-09)
- [x] T-02 [P1] S2 `claimToken` 보관 → S5·E-7·중단 시 해제에서 `mark_changes_applied`·`release_changes`에 전달 (depends: T-01) (2026-12-09)
- [x] T-03 [P1] 장기 작업 시 `renew_changes` 주기 호출 안내 및 409 `claim-token-mismatch` 오류 처리 추가 (depends: T-01) (2026-12-09)

## 결과 (Result)
- `claimToken` 전달·`renew_changes`·E-13·토큰 비노출을 `z_skill_csspicker/SKILL.md`에 반영(커밋 `20e3048`), tester Pass·conformance 2-pass `PASS_WITH_NOTES`.
- 배포(AC-10) 미실행·211542 개편 후 최종본 재검증이 잔여.
- 상세: [result.md](result.md)
