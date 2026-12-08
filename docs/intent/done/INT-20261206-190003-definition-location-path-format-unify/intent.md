---
id: INT-20261206-190003
title: definitionLocation.file(절대)·reactTarget.location.file(상대) 경로 표기 통일 검토
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-08
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: definitionLocation.file(절대)·reactTarget.location.file(상대) 경로 표기 통일 검토

## 문제 (Problem)
- `definitionLocation.file`(절대경로)과 `reactTarget.location.file`(상대경로)의 경로 표기 형식이 다르다(`definition-location-resolver.ts` vs `change-pipeline.ts`).
- 영향: 변경 항목의 소스 위치를 소비하는 에이전트·Extension UI(표기 불일치로 인한 해석 혼선 가능).

## 제안 결과 (Proposed outcome)
- 두 필드의 경로 표기 형식 통일 여부·방향이 검토·결정되고, 결정에 따라 표기가 일관된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: pending 변경을 소비하는 MCP 에이전트, Extension 사이드패널 사용자.
- 시스템: `packages/daemon`의 `definition-location-resolver.ts`·`change-pipeline.ts`, 계약 필드라면 `packages/shared` 스키마.

## 제약 (Constraints)
- 공유 계약 필드 형식 변경 시 AGENTS.md §4.2: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선 갱신 후 `packages/shared` 반영, 타 패키지 계약 타입 재정의 금지.
- `packages/shared` 수정 시 전체 `pnpm test`·`pnpm typecheck`(AGENTS.md §4.7), 인코딩 UTF-8 No BOM·LF.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "[IDEA-20261206-184010] `definitionLocation.file`(절대경로)과 `reactTarget.location.file`(상대경로) 경로 표기 형식 통일 검토(`definition-location-resolver.ts` vs `change-pipeline.ts`) — 출처: `docs/intent/done/` 검증(2026-12-06) / 관련: INT-20261204-014556" (출처: `docs/intent/_ideas/INBOX.md` IDEA-20261206-184010, 승격 2026-12-06)
- D-01: INBOX 승격 — IDEA 1건 = 1 intent로 생성, 근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음
- D-02: 경로 저장·노출 기준 재결정 — 저장은 projectRoot 기준 상대경로(`/` 구분자) + 항목에 projectRoot 보존, MCP 응답 시점에 workspaceRoot 기준으로 재계산해 노출, 루트 밖 파일은 INT-20261206-011544 D-05(보조 필드 strip/redact)·INT-20261204-014558 D-04(모노레포 형제 패키지·E-10 realpath)와 정합 처리 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), workspaceRoot는 MCP 조회 시점 파라미터라 `POST /changes` 시점 데몬이 알 수 없음 / 폐기 대안: 저장 시점 workspaceRoot 기준 상대경로 고정, 루트 밖 파일 일괄 반영 제외
- 참조: `definition-location-resolver.ts` `definitionLocation.file` 절대경로 생성(IDEA 원문 기재, 라인 미기재)
- 참조: `change-pipeline.ts` `reactTarget.location.file` 상대경로 생성(IDEA 원문 기재, 라인 미기재)
- 참조: 관련 intent INT-20261204-014556(done — 공유 계약 SSOT·데몬 브리지, 계약 변경 시 spec §6 선 갱신 대상)
- 범위 밖·전제: 통일 방향(절대/상대)·통일 여부 자체가 미결이며, 검토 결과 현행 유지로 결론날 수 있다.
- 환경·재현: (해당 사항 없음) — 출처 `docs/intent/done/` 검증(2026-12-06)
- 인계 지시: 두 필드의 생성 위치·소비처(`zAgent-researcher`) 확인 → 미해결 질문(통일 방향) 확정 → `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 → 계약 변경 시 core-contract spec §6 갱신 후 구현.

## 미해결 질문 (Open questions)
- [x] 통일 방향 — `definitionLocation.file`·`reactTarget.location.file`을 절대경로와 상대경로 중 어느 형식으로 통일할지(또는 현행 유지할지) 검토 필요. → 답변: 두 필드 모두 workspaceRoot 기준 상대경로·`/` 구분자로 통일(절대경로는 소비 측에서 `workspaceRoot + file`로 복원), 프로젝트 외부 파일은 외부 표시·반영 대상 제외, 공유 계약 변경이므로 spec §6 선갱신 후 `packages/shared` 반영 (2026-12-06)
  - → 재결정(2026-12-06, D-02): workspaceRoot는 MCP 조회 시점 파라미터라 `POST /changes` 시점 데몬이 알 수 없음 → 저장은 projectRoot 기준 상대경로(`/` 구분자) + 항목에 projectRoot 보존, MCP 응답 시점에 workspaceRoot 기준으로 재계산해 노출. 루트 밖 파일 처리는 일괄 "반영 제외"가 아니라 INT-20261206-011544 D-05(보조 필드 strip/redact)·INT-20261204-014558 D-04(모노레포 형제 패키지·E-10 realpath)와 정합.

## 작업 (Tasks)
- [x] T-01 [P2] 공유 계약 SSOT 선 갱신 — `INT-20261204-014556` spec §6.1.1·§6.1.2·§6.6.5·§6.6.6 정합 (Step 1 / FR-07, AC-01) (2026-12-08)
- [x] T-02 [P2] `packages/shared` 스키마·주석·단위 테스트 반영 (Step 2 / FR-02, AC-01·AC-07) (2026-12-08)
- [x] T-03 [P2] `change-pipeline.ts` `definitionLocation.file` 상대경로 저장 (Step 3 / FR-01·FR-02, AC-02·AC-05) (2026-12-08)
- [x] T-04 [P2] `workspace-isolation-filter.ts` `workspaceRoot` 기준 재계산·D-05/realpath 경계 (Step 4 / FR-03~FR-06, AC-03~AC-06) (2026-12-08)
- [x] T-05 [P2] `packages/extension`·`e2e/` 회귀 정합 확인 (Step 5 / FR-01·FR-03, AC-07) (2026-12-08)
- [x] T-06 [P2] 전역 빌드·테스트 및 2-pass 정합성 리뷰 (Step 6 / 전체 FR, AC-01~AC-07) (2026-12-08)

## 결과 (Result)
- 완료일: 2026-12-08 · Tier 3 · 커밋 `68a44ad`(VERSION 0.1.70) — `definitionLocation.file` 저장을 `projectRoot` 기준 상대경로로 통일하고 MCP 응답에서 `workspaceRoot` 기준 재계산·루트 밖 보조 필드 strip 적용.
- 검증: `pnpm lint`·`format:check`·`typecheck`·`test`(168파일/1,348테스트)·`build`·`typecheck:e2e`·`test:e2e:core`(21 passed) Exit 0.
- 상세: [result.md](result.md)
