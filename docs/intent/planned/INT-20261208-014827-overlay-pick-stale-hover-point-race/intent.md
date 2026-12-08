---
id: INT-20261208-014827
title: overlay Pick 시 stale hover 좌표(cachedPoint) 우선 사용 레이스 수정
status: planned
priority: P2
created: 2026-12-08
updated: 2026-12-08
updated_at: 2026-12-08T12:12:58+09:00
---

# Intent: overlay Pick 시 stale hover 좌표(cachedPoint) 우선 사용 레이스 수정

## 문제 (Problem)
- `packages/extension/lib/overlay/controller.ts:409-410`은 hover 체인(`chainCandidates`)이 있으면 클릭 좌표(`event.clientX/Y`)와 멀리 떨어져 있어도 `cachedPoint`를 Pick 좌표로 우선 사용한다.
- `cachedPoint`는 hover 갱신(`:241`)과 rAF로 예약된 `flushHover`(`:282-283`)에서만 갱신되며, click 시점에 아직 반영되지 않은 pending rAF hover(`pendingPoint`)를 동기 반영하지 않는다.
- 그 결과 포인터를 크게 이동한 직후 같은 프레임 안에 click 하면 실사용자도 이전 hover 위치의 요소를 Pick 한다(E2E에서는 stale 좌표 `x:1205.59765625,y:643.01171875`로 버튼 대신 루트 컨테이너가 선택되어 `fiberKey "unknown"`·`react-fiber-not-found`로 관측됨).

## 제안 결과 (Proposed outcome)
- click 직전 큰 이동이 있어도 사용자가 실제로 클릭한 요소가 Pick 된다.
- 체인 선택(`layerSelection`, Alt+휠·↑↓ 층 순환) UX는 좌표가 일치하는 정상 경로에서 그대로 유지된다.
- 회귀 테스트(`controller.test.ts`)로 "hover 반영 전 click" 시 클릭 좌표 기준 Pick이 보장된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 페이지 위에서 Pick 모드로 요소를 고르는 확장 사용자(빠른 이동·클릭 시 오선택).
- 시스템: `packages/extension/lib/overlay/controller.ts`(click 핸들러·hover rAF 루프), `controller.test.ts`, 층 순환(`INT-20261206-011009` 산출물)·hover throttle(`INT-20261206-185958` 산출물) 동작.

## 제약 (Constraints)
- 제품 코드(`packages/extension`) 수정이므로 Spec/Plan Gate 통과 후 착수한다.
- `INT-20261206-185958`의 단일 rAF 코얼레싱(pointermove throttle) 성능 특성을 깨지 않는다.
- 체인 선택(`LayerSelection` `source: 'chain'`·`index`) 계약과 `packages/shared` 계약은 변경하지 않는 것을 기본으로 한다(변경 필요 시 AGENTS.md §4-2 순서·사전 승인).
- E2E 하네스 대기(`e2e/support/ui.ts` `hoverPickTarget`)는 유지하며, 제품 수정의 검증을 위해 하네스 대기를 제거하는 것은 범위 밖이다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: overlay pick 시 stale hover 좌표(`cachedPoint`) 우선 사용 레이스 수정 — hover 반영 전 큰 이동 직후 같은 프레임 click 시 실사용자도 잘못된 대상 pick. (출처: `docs/intent/done/INT-20261207-213138-hover-portal-pick-flake/result.md` 잔여 리스크 ①, 사용자 결정 2026-12-08 "제품 잠재 레이스 → 신규 intent 등록")
- D-01: 우선순위 P2 — 근거: 오선택은 사용자가 사이드패널 요약으로 인지·재선택 가능하나 실사용 경로의 정확도 결함 / 폐기 대안: P1(현 사이클) 즉시 수정.
- D-02: 수정 방향 후보는 (a) 클릭 좌표 기준 Pick (b) click 시 pending hover 동기 반영(flush) 후 `cachedPoint` 사용 (c) `cachedPoint`↔클릭 좌표 거리 검증 후 불일치 시 클릭 좌표로 폴백 — 근거: 원인 메커니즘이 "click 시점 hover 미반영"이므로 세 방식 모두 직접 대응 / 폐기 대안: E2E 하네스 대기만으로 종결(실사용자 레이스 잔존). 최종 선택은 미해결 질문.
- 참조: `packages/extension/lib/overlay/controller.ts:409-410` hover 체인 존재 시 `const pickPoint: PickPoint = cachedPoint ?? { x: event.clientX, y: event.clientY };`
- 참조: `packages/extension/lib/overlay/controller.ts:241` `cachedPoint = point;`(hover 갱신), `:282-283` `view.requestAnimationFrame(flushHover)` 예약, `:105` `pendingPoint`·`:110` `cachedPoint`·`:112` `currentChainIndex` 상태.
- 참조: `packages/extension/lib/overlay/controller.ts:215-217` `POINTER_MOVE_THRESHOLD_PX` 거리 비교(기존 임계값 재사용 후보).
- 참조: `e2e/support/ui.ts` `hoverPickTarget`(커밋 `7e15bf5`) — 하네스는 hover 반영(`[data-cp-highlight]` rect가 대상 ±1px) 후 click 하도록 우회 완료.
- 범위 밖·전제: E2E 하네스 변경, `packages/shared` 계약 변경, 층 순환 UX 재설계는 범위 밖. 레이스는 E2E 로그로 관측됐으나 실사용 재현율은 미측정이다.
- 환경·재현: macOS 26.7.3, headed Chromium, Playwright 1.65.2, HEAD `dadaa21` 기준 단독 `pnpm exec playwright test --config=e2e/playwright.config.ts e2e/tests/ui/hover-portal.spec.ts --repeat-each=10`(하네스 수정 전) 6 passed / 4 failed. 실패 원문 `PICK_REQUEST {"x":1205.59765625,"y":643.01171875,"layerSelection":{"source":"chain","index":0}}` → `fiberKey "unknown"`·textSnippet `CSSPicker Fixture React 19 + Tailwind v4`·warning `react-fiber-not-found`, 성공 원문 `PICK_REQUEST {"x":353,"y":200}` → `UpgradeButton.tsx:3:26`.
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan 작성 전 미해결 질문(우선 규칙)을 확정하고, 착수 시 `controller.test.ts`에 "pending hover 미반영 상태 click" 실패 테스트를 먼저 추가한 뒤 수정한다.

## 미해결 질문 (Open questions)
- [x] 체인 선택(`layerSelection`) UX를 유지하면서 `cachedPoint`와 클릭 좌표가 불일치할 때 어느 쪽을 우선할지(D-02 (a)/(b)/(c) 중 선택, 거리 임계값 기준 포함) → 답변: (c) 거리 검증 후 폴백 — `cachedPoint`↔클릭 좌표 거리가 기존 `POINTER_MOVE_THRESHOLD_PX` 이내면 `cachedPoint`·선택 층 유지, 초과 시 클릭 좌표로 재해석 (2026-12-08)
- [x] Alt+휠·↑↓로 층을 순환한 뒤 포인터를 미세 이동하고 click 하는 경우 선택한 층 인덱스를 보존할지 → 답변: 임계값(`POINTER_MOVE_THRESHOLD_PX`) 이내 이동이면 선택 층 인덱스 보존, 초과 시 클릭 좌표 체인 재해석·인덱스 0 리셋 (2026-12-08)
- [x] 검증 범위: 단위 테스트(`controller.test.ts`)만으로 충분한지, 하네스 대기를 끈 E2E 재현 시나리오를 추가할지 → 답변: `controller.test.ts` 단위 테스트(임계값 이내·초과, pending hover 미반영 click, 층 인덱스 보존·리셋) + 기존 E2E 전체 회귀, 신규 E2E 재현 시나리오는 추가하지 않음 (2026-12-08)

## 작업 (Tasks)
- [ ] T-01 [P2] (착수 시 분해 예정)
