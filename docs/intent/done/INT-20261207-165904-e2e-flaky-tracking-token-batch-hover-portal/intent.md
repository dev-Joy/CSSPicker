---
id: INT-20261207-165904
title: E2E flaky 추적 — token-batch·hover-portal 3D 스냅샷 타임아웃
status: done
priority: P2
created: 2026-12-07
updated: 2026-12-07
updated_at: 2026-12-07T16:59:04+09:00
---

# Intent: E2E flaky 추적 — token-batch·hover-portal 3D 스냅샷 타임아웃

## 문제 (Problem)
- `d46f39f` 기준 `pnpm test:e2e`가 31 pass/4 fail이다. 4건 모두 기존/flaky로 판정했지만 token-batch는 수정 후 재검증에서 2회 연속 실패해 HEAD 기준선 재비교가 끝나지 않았다.
- hover-portal `SNAPSHOT_3D_RESULT` 타임아웃·domirror-gaps E-9·`driver.resolution[next-webpack]` flaky의 원인 분류가 없어, 이후 세션이 같은 실패를 다시 "기존 결함"으로 판정할 근거가 없다.

## 제안 결과 (Proposed outcome)
- 기준선 대조 절차가 재현 가능한 형태(명령·worktree 분리·비교 기준)로 고정된다.
- 각 실패가 제품 결함/환경 flaky로 분류되고, 수정 또는 quarantine 근거가 문서로 남는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: E2E 결과를 릴리스 판단 근거로 쓰는 개발자·후속 세션.
- 시스템: `e2e/` 테스트·설정 범위. 제품 코드는 영향 범위 분석 결과에 따라 별도 승인 후에만 수정.

## 제약 (Constraints)
- `e2e/`·테스트 설정 범위에서 시작한다.
- 제품 코드 수정이 필요해지면 별도 승인을 받는다(자율 완결 범위 밖).
- flaky 은폐를 위한 일괄 타임아웃 상향·무조건 retry 증가는 금지하고, quarantine 시 사유·재개 조건을 기록한다.
- 기준선 비교는 작업 트리 변경과 분리된 worktree에서 수행해 재현성을 확보한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: `d46f39f` 기준 E2E 4 fail의 원인을 분류하고 기준선 대조 절차를 재현 가능하게 고정해 수정 또는 quarantine 근거를 남긴다. (출처: `docs/intent/done/INT-20261206-185956-note-first-edit-panel-ux/result.md:26` 검증 결과 E2E 행·`:32` 후속 intent 후보 ④, `docs/intent/done/INT-20261206-005538-note-only-send-to-pending/result.md:30` 동일 E2E 행, 사용자 요청 2026-12-07)
- D-01: 4건을 개별 원인 분류한 뒤 "제품 결함 수정"과 "quarantine" 중 하나로 각각 결정하고, 제품 코드 수정 건은 별도 승인 절차로 분리한다 — 근거: E2E 신뢰도 회복과 무단 제품 코드 변경 방지 / 폐기 대안: 4건 일괄 retry 상향(원인 은폐).
- 참조: `package.json:20` `"test:e2e": "playwright test --config=e2e/playwright.config.ts"`.
- 참조: `e2e/support/extension.ts:18` `SNAPSHOT_3D_RESULT` 상수, `:121` deadline 폴링 대기 헬퍼, `:136` `timed out waiting for a matching SNAPSHOT_3D_RESULT` throw 지점.
- 참조: `e2e/tests/ui/token-batch.spec.ts` token-batch 시나리오, `e2e/tests/ui/hover-portal.spec.ts` hover-portal 시나리오.
- 참조: `e2e/tests/core/domirror-gaps.spec.ts:188` `E-9`(Fixture 루트 밖 파일·비루프백 origin skip/미격리) 테스트.
- 참조: `e2e/tests/core/driver.resolution.spec.ts:15-25` `next-webpack` ① F-1(webpack-internal eval source map 자동 역매핑) 미구현으로 skip/deferred 처리.
- 참조: `docs/intent/done/INT-20261206-185956-note-first-edit-panel-ux/result.md:26` 31 pass/4 fail 및 token-batch 2회 연속 실패·기준선 재비교 미완 기록.
- 범위 밖·전제: E2E 신규 시나리오 추가, CI 파이프라인 도입, E2E 실행 시간 단축 리팩토링은 범위 밖. 4 fail은 "제품 결함 아님"이 아직 확정되지 않은 전제다.
- 환경·재현: macOS(darwin), 기준 커밋 `d46f39f`. 재현: `pnpm test:e2e`(31 pass/4 fail), 기준선 대조는 `git worktree add`로 HEAD 분리 체크아웃 후 동일 명령 실행.
- 인계 지시: 먼저 기준선 대조 절차(worktree·명령·비교 기준·기록 형식)를 고정하고, 이어 4건을 각각 원인 분류 → 수정 또는 quarantine 결정 순서로 진행. 제품 코드 수정 필요 판정 시 즉시 중단하고 사용자 승인을 요청한다.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P1] E2E 기준선 대조 절차 고정(분리 worktree·실행 명령·비교 기준·기록 형식) (2026-12-07)
- [x] T-02 [P1] token-batch·hover-portal `SNAPSHOT_3D_RESULT`·domirror-gaps E-9·`driver.resolution[next-webpack]` 4건 원인 분류 (2026-12-07)
- [x] T-03 [P2] 건별 수정 또는 quarantine 근거 기록(제품 코드 수정 필요 시 별도 승인 요청) (2026-12-07)

## 결과
- 기준선 `d46f39f` 분리 worktree 대조 절차를 고정하고 4건을 분류했다 — E-9·hover-portal 3D는 계약 변경 미반영 테스트 노후화로 테스트만 수정, token-batch는 4회 전부 통과(flaky/미재현), next-webpack은 설계된 예상 실패. 제품 코드 변경 0건.
- spec §3 root-filtered query 서술을 실제 계약(workspaceRoot 유무 무관 루트 밖 항목 제외)으로 정정하고 `verify-docs` r4 11건을 0건으로 해소했다.
- 상세: [result.md](result.md)
