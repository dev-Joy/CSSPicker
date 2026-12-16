# Result: dom_move 전송 잠금(sending) boolean 조기 해제 보정
- Intent: [INT-20261216-151400](intent.md) | 완료일: 2026-12-16 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `sendPending` 진입부에 최신 state(`deps.getState()`) 기준 `selectMoveEditLocked` 가드를 추가해, 전송 중 두 번째 호출은 `send/start`·전송·`send/end` 없이 `{kind:'ok',pairs:[]}`로 즉시 반환한다(이중 전송 자체 차단, `sending` boolean 유지).
- `BatchQueue` Send 버튼 `disabled`에 `sending`을 포함하고, sidepanel `App.tsx`·embed `InspectorPanel.tsx` EditPanel `sendDisabled`에 전송 중 상태를 OR 결합했다.
- AC-1~AC-5 충족: extension test exit 0 ×5(126 files/919 tests)·typecheck·`pnpm lint` exit 0·`packages/shared` diff 0, 정합성 게이트 `조건부-실행` 1-pass FAIL → 수정 루프 1/3 → 재판정 PASS_WITH_NOTES.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/lib/edit-store/effects.ts` | 수정 | `sendPending` 진입 가드 — `deps.getState()` 기준 `selectMoveEditLocked`이면 try 밖에서 `{kind:'ok',pairs:[]}` 반환(FR-1) |
| `packages/extension/components/BatchQueue.tsx` | 수정 | `:103` Send 버튼 `disabled`에 `sending` 포함, `:22` 주석 갱신(FR-2) |
| `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 | `:1214`·`:1251` `sendDisabled={runActive \|\| selectMoveEditLocked(store.state)}`(FR-2) |
| `packages/extension/embed/InspectorPanel.tsx` | 수정 | `:599` EditPanel `sendDisabled` 추가(FR-2) |
| `packages/extension/lib/edit-store/dom-move.test.ts` | 수정 | AC-1 이중 `sendPending` 회귀 테스트(`:379`) |
| `packages/extension/components/BatchQueue.test.tsx` | 수정 | AC-2 `sending` 시 Send 비활성 테스트(`:120`) |
| `packages/extension/entrypoints/sidepanel/App.test.tsx` | 수정 | AC-3 sidepanel EditPanel 전송 중 Send 비활성 `describe`(`:796`, 2케이스) |
| `packages/extension/embed/InspectorPanel.test.tsx` | 신규 | AC-3 embed EditPanel 전송 중 Send 비활성 테스트(`:83`) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 2 산정·§2 Steps·§4 게이트 등급 |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: `pnpm --filter @csspicker/extension typecheck` exit 0, `pnpm lint` exit 0 |
| 포맷 검사 | 예외(DoD) | `pnpm format:check` exit 1 — 위반 12개 파일 모두 이번 변경 무관, `InspectorPanel.tsx`는 HEAD(`66d6200`/`018b602`)에서도 exit 1, 신규·변경 테스트 파일 `oxfmt --check` exit 0. Surgical Changes 원칙으로 미정리(INBOX 후속) |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: `pnpm --filter @csspicker/extension test` exit 0 ×5(126 files/919 tests), AC-4 기존 테스트 포함 |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: Tier 2 — 단위 테스트 기준 검증, spec NFR-4 런타임 재현 미수행) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: `[배포·계약 자산 경로]` 비해당) | 해당 없음 |
| 공유 계약 경계 | Pass | `packages/shared` diff 0건(AC-5) |
| 정합성 게이트 | 조건부-실행 / 근거: ① 미충족(파일 8개 > 3), ③ 미충족(FR 4 + AC 5 = 9 > 3) / 방식: 1-pass + 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A-4) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1-pass FAIL(AC-3 호스트 테스트 부재) → 수정 루프 1/3(sidepanel·embed 호스트 테스트 추가) → tester Pass → 새 세션 재판정 PASS_WITH_NOTES(NOTE 비차단: spec §3 InspectorPanel 경로 오기 `entrypoints/embed` → `embed`, 기준 HEAD 표기 `66d6200` vs `018b602`(packages diff 0) — 문서 서술) |

## 잔여 리스크 및 후속
- 결정: AC-3은 spec 개정 대신 테스트 추가로 충족; `handleSend` 선두 가드는 범위 밖으로 미반영.
- 잔여 리스크(낮음, 회귀 아님): Headless 모드 동일 프레임 이중 클릭 시 `handleSend`가 가드의 `{ok,[]}` 수신 후에도 `agentRun.start(pendingBefore)` 중복 호출 가능(`App.tsx:1104-1127` 부근) — HEAD에서는 실제 이중 전송이었음. 가드 경로에서 "전송할 초안이 없습니다." notice가 잠깐 표시될 수 있음.
- 후속 intent 후보: `INT-20261216-151402`는 `sendPending` 가드 블록 바로 뒤에 재확인 블록 추가(R-2 합의). INBOX 후속 2건 — `handleSend` 선두 `selectMoveEditLocked` 가드 검토, `pnpm format:check` 기존 위반 12개 파일 일괄 정리.
- 알려진 제약: 브라우저 런타임 재현 미수행(spec NFR-4) / 롤백: `git checkout -- packages/extension/{lib/edit-store/effects.ts,components/BatchQueue.tsx,entrypoints/sidepanel/App.tsx,embed/InspectorPanel.tsx}` 및 테스트 파일 원복.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 부재 — 활성 조건 미충족) · 커밋/PR: - (미확정, 미커밋)
