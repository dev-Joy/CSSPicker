---
id: INT-20261206-185959
title: claim heartbeat·연장 API 도입 검토(장기 작업 중복 claim 방지)
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-08
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: claim heartbeat·연장 API 도입 검토(장기 작업 중복 claim 방지)

## 문제 (Problem)
- claim heartbeat·연장 API가 없어(`packages/daemon/src/change-store.ts:151`, `:288-292`) CLAIM_TIMEOUT 2시간(`packages/shared/src/constants.ts:13`)을 넘는 장기 작업 중 중복 claim이 가능하다.
- 영향: MCP로 변경을 claim해 반영하는 에이전트, 데몬 변경 큐. 심각도 낮음(성능·보안·최적화 점검 O11).
- 현재 change-store claim에는 `claimedAt`만 있고 선점자 식별(owner/claimId)이 없어(`packages/daemon/src/change-store.ts` claim 구현 확인), renew 도입 시 선점자 일치 검증 수단이 없다(D-02).

## 제안 결과 (Proposed outcome)
- claim 보유자가 heartbeat/연장 엔드포인트로 claim을 유지할 수 있어, 장기 작업 중 CLAIM_TIMEOUT 2시간 경과로 인한 중복 claim이 발생하지 않는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: MCP(`list_pending_changes` claim) 기반 반영 에이전트.
- 시스템: `packages/daemon/src/change-store.ts`(claim·타임아웃), `packages/shared/src/constants.ts`(CLAIM_TIMEOUT), 신규 엔드포인트 도입 시 `packages/daemon` 라우트·`packages/mcp-server` 도구.

## 제약 (Constraints)
- 공유 계약(엔드포인트·스키마·상수) 변경 시 AGENTS.md §4.2: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선 갱신 후 `packages/shared` 반영.
- AGENTS.md §4.1: `mcp-server`는 데몬과 HTTP로만 통신하며 큐를 직접 조작하지 않는다.
- `packages/shared` 수정 시 전체 `pnpm test`·`pnpm typecheck`(AGENTS.md §4.7), 인코딩 UTF-8 No BOM·LF.
- claim 소유 검증: renew 도입 시 claim 응답에 `claimToken`(또는 claimId)을 발급하고 renew·`mark_changes_applied`·`release_changes`에서 일치 검증 필수(불일치 시 거부), 토큰은 로그 비노출(D-02).
- INT-20261206-130548 pending 큐 상한(1000)에 claimed 항목 포함 여부를 spec에서 확정한다(D-02).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "[IDEA-20261206-130619] claim heartbeat·연장 API 없음(`packages/daemon/src/change-store.ts:151`, `:288-292`, CLAIM_TIMEOUT 2시간 `packages/shared/src/constants.ts:13`) — 장기 작업 중복 claim 가능, heartbeat/연장 엔드포인트 검토 — 출처: 성능·보안·최적화 점검 O11(2026-12-06) / 심각도 낮음" (출처: `docs/intent/_ideas/INBOX.md` IDEA-20261206-130619, 승격 2026-12-06)
- D-01: INBOX 승격 — IDEA 1건 = 1 intent로 생성, 근거: 사용자 "전체 11건" 승격 선택·`z_skill_intent_create` INBOX 승격 1건 = 1 intent 원칙 / 폐기 대안: 없음
- D-02: claim 소유 식별·검증 도입 — claim 응답에 `claimToken`(또는 claimId) 발급, renew·`mark_changes_applied`·`release_changes`에서 일치 검증(불일치 시 거부)·토큰 로그 비노출, INT-20261206-130548 pending 큐 상한(1000)의 claimed 항목 포함 여부 spec 확정 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), 현재 claim에 `claimedAt`만 있고 선점자 식별 부재 / 폐기 대안: 선점자 검증 없는 renew
- 참조: `packages/daemon/src/change-store.ts:151` claim 처리(IDEA 원문 기재)
- 참조: `packages/daemon/src/change-store.ts:288-292` claim 타임아웃 처리(IDEA 원문 기재)
- 참조: `packages/shared/src/constants.ts:13` CLAIM_TIMEOUT 2시간(IDEA 원문 기재)
- 참조: 관련 INT-20261206-130548(pending 큐 상한 1000 — claimed 항목 포함 여부 상호 확정 대상, 130548 D-03)
- 범위 밖·전제: CLAIM_TIMEOUT 2시간 값 자체의 변경은 IDEA 원문에 없으며 heartbeat/연장 엔드포인트 검토가 대상이다.
- 환경·재현: (해당 사항 없음) — 출처 점검 O11(2026-12-06), 재현 기록 없음
- 인계 지시: 미해결 질문(heartbeat vs 연장 방식) 확정 → `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 → core-contract spec §6 갱신 → shared·daemon·mcp-server 순 구현.

## 미해결 질문 (Open questions)
- [x] claim 유지 방식 — heartbeat 엔드포인트와 연장 엔드포인트 중 어느 방식(또는 병행)으로 도입할지(IDEA 원문 "heartbeat/연장 엔드포인트 검토"). → 답변: 단일 연장(renew) 엔드포인트 1개 도입·heartbeat 용도 겸용(주기 호출), MCP 도구 1개 추가 (2026-12-06)

## 작업 (Tasks)
- [x] T-01 [P2] `core-contract` spec §6(§6.1.10·§6.4.4·§6.5) 선 갱신 — `POST /changes/renew`·`claimToken` 필드·에러 계약·`renew_changes` 도구·활성 큐 상한 정합화(Step 1) (2026-12-08)
- [x] T-02 [P2] `packages/shared` 상수·스키마·테스트 갱신 — `CLAIM_TOKEN_BYTES`·Claim/Applied/Release 스키마 확장·Renew 스키마·`RenewChangesArgsSchema`·re-export(Step 2) (depends: T-01) (2026-12-08)
- [x] T-03 [P2] `packages/daemon` `ChangeStore` `claimToken` 발급·정리·`renew()`·`tokensEqual` 소유 검증 및 시계 주입 단위 테스트(Step 3) (depends: T-02) (2026-12-08)
- [x] T-04 [P2] `packages/daemon` HTTP 라우트·보안 — `POST /changes/renew`·claim 응답 토큰·applied/release 검증·토큰 비노출 통합 테스트(Step 4) (depends: T-03) (2026-12-08)
- [x] T-05 [P2] `packages/mcp-server` `DaemonClient.renew()`·`claimToken` 전달·`renew_changes` 도구 등록·토큰 비노출 테스트(Step 5) (depends: T-04) (2026-12-08)
- [x] T-06 [P2] Extension 강제 해제 하위 호환 확인 및 모노레포 전수 검증(lint·format:check·typecheck·test·build)(Step 6) (depends: T-05) (2026-12-08)

## 결과 (Result)
- 완료일: 2026-12-08 · Tier 3 · 커밋 `ca341c5` → 릴리스 `f901925`(v0.1.81) — `claimToken` 발급·상수 시간 소유 검증, `POST /changes/renew`·MCP `renew_changes` 도입, 불일치·누락 `409 claim-token-mismatch` 원자 거부.
- 검증: lint·format:check·typecheck·test·build exit 0, E2E core 21/21·ui-shadcn 11/11·mui+monorepo 4/4, 게이트 `필수(하드)` 2-pass + 재판정 1회 PASS_WITH_NOTES.
- 상세: [result.md](result.md)
