# Result: 전송 중 커밋된 dom_move 이동의 이력 보존(전송 성공 후 Undo 불가 보정)
- Intent: [INT-20261216-151403](intent.md) | 완료일: 2026-12-17 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 전송 성공(send/success)·rekey 시 content 이력 초기화에서 전송 대상이 아닌 이동을 보존하도록 `keepMoveIds` 페이로드·파서(`types.ts`·`schemas.ts`), content `keepMoveIds ∪ pendingMoveResolves` 합집합 `clear(keep)`(`install-content.ts`), effects `collectKeepMoveIds`·`sendRekeys` 첨부(`effects.ts`)를 구현했다.
- Q-1 (A) 확정에 따라 `reducer.ts` send/success의 `ZERO_COUNTS` 덮어쓰기를 제거해 content `HISTORY_UPDATED`를 카운트 SSOT로 사용하고, AC-1·AC-2·AC-4·AC-5·R-2·E-4·E-5 회귀 테스트를 추가했다.
- embed test 123 files/893 tests·typecheck·format:check Exit 0, `packages/shared` diff 0건·`.bak` 0건, 정합성 게이트 `조건부-실행` 1-pass(재판정 1회) `PASS_WITH_NOTES`(`pnpm lint` 기존 파일 사유 비차단).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/messages/types.ts` | 수정 | `DomMoveClearHistoryPayload.keepMoveIds` 선택 필드 추가(FR-1) |
| `packages/embed/lib/messages/schemas.ts` | 수정 | `parseDomMoveClearHistory` `keepMoveIds` 문자열 배열·상한 검증(FR-2, AC-4) |
| `packages/embed/lib/messages/install-content.ts` | 수정 | CLEAR_HISTORY 처리에서 `keepMoveIds ∪ pendingMoveResolves`로 `clear(keep)` 호출·카운트 통지 유지(FR-4, AC-2) |
| `packages/embed/lib/edit-store/effects.ts` | 수정 | `collectKeepMoveIds`(이전 state 기준·hiddenByUndo 포함·전송 pair `fromId` 제외·dedupe·`MAX_DOM_MOVE_HISTORY` 50 상한) 추가 및 `sendRekeys`에서 `keepMoveIds` 첨부(FR-3, AC-1, R-2, E-4) |
| `packages/embed/lib/edit-store/reducer.ts` | 수정 | send/success에서 `ZERO_COUNTS` 덮어쓰기 제거 — 카운트 SSOT = content `HISTORY_UPDATED`(FR-5, Q-1 (A)) |
| `packages/embed/lib/edit-store/effects.test.ts` | 수정 | AC-1·R-2·E-4 51건 경계 keep 목록 회귀 테스트 |
| `packages/embed/lib/messages/install-content.test.ts` | 수정 | AC-2·E-5 keep 보존 및 `keepMoveIds ∪ pendingMoveResolves` 합집합 케이스 |
| `packages/embed/lib/messages/schemas.test.ts` | 수정 | AC-4 `keepMoveIds` 검증·상한 파서 테스트 |
| `packages/embed/lib/edit-store/dom-move.test.ts` | 수정 | AC-5 send/success 기대값 갱신 |
| `packages/embed/lib/edit-store/provider.test.tsx` | 수정 | AC-5 중첩 HISTORY_UPDATED dispatch 최종 카운트 테스트 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 2 산정·§2 Steps·§4 게이트 등급 |
| 정적 분석·린트 | Pass(비차단 참고) | `zAgent-code-tester`: `pnpm --filter @csspicker/embed typecheck` Exit 0·`pnpm format:check` Exit 0(546 files). `pnpm lint` Exit 1 — 변경 0건인 기존 파일 2종(`packages/embed/components/RangeInput.test.tsx:98` warning, `docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/spec.md:97,105,113,139` no-line-ref) 원인, 변경 파일 신규 위반 0건·회귀 0건 |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: `pnpm --filter @csspicker/embed test` Exit 0(123 files, 893 tests passed), AC-1~AC-5 회귀 포함 |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: Tier 2 — 단위 테스트 기준 검증, spec NFR-5 정적 조사 기반) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: `[배포·계약 자산 경로]` 비해당) | `packages/shared` diff 0건·`.bak` 0건 |
| 정합성 게이트 | 조건부-실행 / 근거: Tier 2 저위험 ①(변경 파일 10개 >3)·③(FR 6+AC 6=12 >3) 미충족 / 방식: 1-pass(재판정 1회) / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스, 결과 `PASS_WITH_NOTES`) — 비차단 근거: 루트 `pnpm lint` 실패는 변경 0건 기존 파일 2종 사유, 변경 파일 신규·회귀 위반 0건 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1-pass 재판정 결과 `PASS_WITH_NOTES`(수정 루프 1/3회 — E-4 상한 50 보정 후 재검증, 비차단 NOTE: 루트 `pnpm lint` 기존 파일 2종 사유) |

## 잔여 리스크 및 후속
- 후속 intent 후보: 공통 접점 — 권장 실행 순서 `INT-20261216-151403` → `INT-20261216-151406` → `INT-20261216-151404` (`151406` evicted 집합과 `clear(keep)` 의미 합의, `151404` `redoCount === 0` 정리 트리거 정확성 전제).
- 알려진 제약: `pnpm lint` 기존 파일 2종(`RangeInput.test.tsx:98`, `INT-20261211-214414` spec no-line-ref 4건) 위반 잔존(변경 무관) / 롤백: `git checkout -- packages/embed/lib/messages/{types.ts,schemas.ts,install-content.ts} packages/embed/lib/edit-store/{effects.ts,reducer.ts}` 및 테스트 5파일 원복.
- 비고: `-c` 미지정으로 브랜치 생성·커밋 미실행, `packages/shared` 계약 무변경.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 부재 — 활성 조건 미충족) · 커밋/PR: - (미확정, 미커밋)
