---
id: INT-20261208-125716
title: daemon-429-notices.spec.ts hoverPickTarget hover 대기 타임아웃 간헐 실패 원인 규명
status: hold
priority: P2
created: 2026-12-08
updated: 2026-12-08
updated_at: 2026-12-08T12:57:16+09:00
---

# Intent: daemon-429-notices.spec.ts hoverPickTarget hover 대기 타임아웃 간헐 실패 원인 규명

## 문제 (Problem)
- 전체 스위트 관측 회차 4, ui-shadcn `daemon-429-notices.spec.ts:40`에서 `hoverPickTarget`(`e2e/support/ui.ts:278:6`) `Timeout 10000ms exceeded while waiting on the predicate`로 실패했다(5회 중 1회, 간헐).
- 원인 미분류 상태라 hover 하이라이트 반영 경로의 실제 결함인지 하네스 대기 조건 문제인지 판단할 수 없다.

## 제안 결과 (Proposed outcome)
- 재발 관측과 실패 아티팩트로 hover 대기 타임아웃 원인이 분류(제품 결함 / 테스트·하네스 / 환경)되어 근거와 함께 기록된다.
- 분류 결과에 따라 수정이 반영되거나, quarantine 결정이 재현 근거와 함께 기록된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: E2E 신뢰도에 의존하는 개발자·후속 세션.
- 시스템: `e2e/tests/ui/daemon-429-notices.spec.ts`, `e2e/support/ui.ts`(`hoverPickTarget`·`pickFromSidePanel`), `e2e/playwright.config.ts`, (조사 대상) 확장 overlay hover 하이라이트.

## 제약 (Constraints)
- retry·타임아웃 상향 금지.
- 관측 없는 원인 추정 금지.
- 제품 코드(`packages/*`) 수정은 승인 필요.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: INT-20261207-213140 관측(2026-12-08, HEAD 5cb3abc, fresh 빌드, `pnpm test:e2e` 전체 스위트 5회) 중 token-batch 외 spec 간헐 실패 3건의 원인 규명 및 수정 또는 quarantine 근거 기록. (출처: `docs/intent/done/INT-20261207-213140-token-batch-flaky-reclassify/result.md` 잔여 리스크·`observation-log.md` 회차 3·4, 사용자 요청 2026-12-08) (공통 — INT-20261208-125714)
- D-01: 관측 대기형으로 분리 — 각 실패 5회 중 1회 발생(간헐), 재발 관측 후 분류 / 폐기 대안: 즉시 retry·timeout 상향. (공통 — INT-20261208-125714)
- D-02: 분해 — 그룹 3/3: daemon-429-notices hover 대기 타임아웃 분리, 근거: ① 독립 결과(서로 다른 spec·관찰 결과)·⑤ AC 독립 검증 / 폐기 대안: 3건 통합 "E2E flaky 후속" intent
- 참조: `e2e/tests/ui/daemon-429-notices.spec.ts:40` 테스트 '사이드패널 429 과부하/큐 초과 안내가 렌더되고 draft 가 유지된다 (console error 0)', `:59-63` pickFromSidePanel('구독하기' 버튼). spec 최종 커밋 `d2fea99`.
- 참조: `e2e/support/ui.ts:251-279` hoverPickTarget(`:255` hover, `:256` boundingBox, `:260-278` expect.poll — shadowRoot `[data-cp-highlight]` rect가 대상 box ±1px), `:281-293` pickFromSidePanel(`:290` 호출).
- 참조: poll에 명시 timeout 없음 → `e2e/playwright.config.ts:19` `expect: { timeout: 10_000 }`.
- 참조: hoverPickTarget은 커밋 `7e15bf5`(INT-20261207-213138)에서 추가 — INT-20261207-213138(hover-portal pick flake 하네스 hover 대기) 선례.
- 참조: 실패 사본 `${TMPDIR}csspicker-flaky/obs/r4/`.
- 범위 밖·전제: 재발·아티팩트 관측 전 수정·quarantine 확정 금지; token-batch(INT-20261207-213140 종료)는 범위 밖.
- 환경·재현: macOS(darwin) Darwin 25.6.0, Playwright 1.65.2, headed Chromium, `pnpm test:e2e`; 회차 1~5 = 36/0, 36/0, 35/1, 34/2, 36/0 (passed/failed). 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124758.log`(회차3)·`e2e-20261208-124917.log`(회차4), TMPDIR=/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/ (재부팅 시 유실 가능). (공통 — INT-20261208-125714)
- 인계 지시: 재발 시 아티팩트·로그 즉시 보존 → 원인 분류 → 수정 또는 quarantine 근거 기록(`e2e/README.md` token-batch 관측 절차 형식 재사용 가능).
- 관련 intent: INT-20261208-125714, INT-20261208-125715, INT-20261207-213140, INT-20261207-213138

## 보류 사유 (Hold)
- 사유: 공유 관측 캠페인(C-20261208-154737)에서 유효 B 5회 연속 통과·`daemon-429-notices.spec.ts` 재발 0건 → 원인 미분류, 수정·quarantine 미적용.
- 재개 조건: 차기 E2E 회차에서 `daemon-429-notices.spec.ts` 실패가 재발하면 로그·error·artifact 보존 후 원인 분류 재개.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] 재발 관측·실패 아티팩트 기반 원인 분류
- [ ] T-02 [P2] 분류 결과에 따른 수정 또는 quarantine 근거 기록
