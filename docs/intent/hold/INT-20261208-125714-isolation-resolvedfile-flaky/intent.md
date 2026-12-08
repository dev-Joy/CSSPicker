---
id: INT-20261208-125714
title: isolation.spec.ts 교차 루트 claim 후 resolvedFile 미설정 간헐 실패 원인 규명
status: hold
priority: P2
created: 2026-12-08
updated: 2026-12-08
updated_at: 2026-12-08T12:57:14+09:00
---

# Intent: isolation.spec.ts 교차 루트 claim 후 resolvedFile 미설정 간헐 실패 원인 규명

## 문제 (Problem)
- 전체 스위트 관측 회차 3에서 `isolation.spec.ts:82:12` AssertionError `The expression evaluated to a falsy value` — `assert.ok(claimedBItem.verification?.resolvedFile !== undefined)`가 실패했다(5회 중 1회, 간헐).
- 원인 미분류 상태라 E2E 결과를 신뢰하기 어렵고, workspaceRoot 격리 경로의 실제 결함인지 하네스·타이밍 문제인지 판단할 수 없다.

## 제안 결과 (Proposed outcome)
- 재발 관측과 실패 아티팩트로 실패 원인이 분류(제품 결함 / 테스트·하네스 / 환경)되어 근거와 함께 기록된다.
- 분류 결과에 따라 수정이 반영되거나, quarantine 결정이 재현 근거와 함께 기록된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: E2E 신뢰도에 의존하는 개발자·후속 세션.
- 시스템: `e2e/tests/core/isolation.spec.ts`, (조사 대상) `packages/daemon/src/anchor/code-anchor-verifier.ts`·`packages/daemon/src/isolation/workspace-isolation-filter.ts`·`packages/daemon/src/pipeline/change-pipeline.ts`·`packages/shared/src/schemas/verification.ts`.

## 제약 (Constraints)
- retry·타임아웃 상향 금지.
- 관측 없는 원인 추정 금지.
- 제품 코드(`packages/*`) 수정은 승인 필요.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: INT-20261207-213140 관측(2026-12-08, HEAD 5cb3abc, fresh 빌드, `pnpm test:e2e` 전체 스위트 5회) 중 token-batch 외 spec 간헐 실패 3건의 원인 규명 및 수정 또는 quarantine 근거 기록. (출처: `docs/intent/done/INT-20261207-213140-token-batch-flaky-reclassify/result.md` 잔여 리스크·`observation-log.md` 회차 3·4, 사용자 요청 2026-12-08)
- D-01: 관측 대기형으로 분리 — 각 실패 5회 중 1회 발생(간헐), 재발 관측 후 분류 / 폐기 대안: 즉시 retry·timeout 상향.
- D-02: 분해 — 그룹 1/3: isolation 단언 실패 분리, 근거: ① 독립 결과(서로 다른 spec·관찰 결과)·⑤ AC 독립 검증 / 폐기 대안: 3건 통합 "E2E flaky 후속" intent
- 참조: 두 실패 모두 `packages/daemon/src/anchor/code-anchor-verifier.ts`의 판정 경로와 연결됨(①은 `resolvedFile`이 `resolved()` 빌더 `:1009-1018`에서만 채워짐, ②는 실제 confidence `ambiguous`) — 공통 원인 여부는 관측 전 단정 금지.
- 참조: `e2e/tests/core/isolation.spec.ts:9-93` 테스트 'workspaceRoot 격리: A 루트 claim 은 A 만, B 는 pending 유지 후 B 루트로 claim 된다', `:75-79` stackA 데몬에 `workspaceRoot: stackB.workspaceRoot, claim: true` list_pending_changes, `:33` itemB 적재. spec 최종 커밋 `e735a98`.
- 참조: `packages/daemon/src/anchor/code-anchor-verifier.ts:1009-1018` resolved() 빌더(`resolvedFile: winner.file` `:1012`), `:890-900` ambiguous() 빌더(resolvedFile 없음), `:881` verifyAnchor.
- 참조: `packages/daemon/src/pipeline/change-pipeline.ts:493`.
- 참조: `packages/daemon/src/isolation/workspace-isolation-filter.ts:316-361` crossConfirm(`:341` verify 호출, `:350` ambiguous면 null, `:353-360` 교체), `:386-409` apply(`:392-398` 확정 항목 재검증 없음, `:240` sanitizeForMcp).
- 참조: `packages/shared/src/schemas/verification.ts:14-28`(`:18` `resolvedFile: z.string().optional()`).
- 참조: 실패 사본 `${TMPDIR}csspicker-flaky/obs/isolation-r3/`.
- 범위 밖·전제: 재발·아티팩트 관측 전 수정·quarantine 확정 금지; token-batch(INT-20261207-213140 종료)는 범위 밖.
- 환경·재현: macOS(darwin) Darwin 25.6.0, Playwright 1.65.2, headed Chromium, `pnpm test:e2e`; 회차 1~5 = 36/0, 36/0, 35/1, 34/2, 36/0 (passed/failed). 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124758.log`(회차3)·`e2e-20261208-124917.log`(회차4), TMPDIR=/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/ (재부팅 시 유실 가능).
- 인계 지시: 재발 시 아티팩트·로그 즉시 보존 → 원인 분류 → 수정 또는 quarantine 근거 기록(`e2e/README.md` token-batch 관측 절차 형식 재사용 가능).
- 관련 intent: INT-20261208-125715, INT-20261208-125716, INT-20261207-213140

## 보류 사유 (Hold)
- 사유: 공유 관측 캠페인(C-20261208-154737)에서 유효 B 5회 연속 통과·`isolation.spec.ts` 재발 0건 → 원인 미분류, 수정·quarantine 미적용.
- 재개 조건: 차기 E2E 회차에서 `isolation.spec.ts` 실패가 재발하면 로그·error·artifact 보존 후 원인 분류 재개.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] 재발 관측·실패 아티팩트 기반 원인 분류
- [ ] T-02 [P2] 분류 결과에 따른 수정 또는 quarantine 근거 기록
