# Result: 소스 해석 대기(≤300ms) 중 이동 이력 50건 초과 시 큐 누락 보정
- Intent: [INT-20261216-151406](intent.md) | 완료일: 2026-12-17 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- FIFO 상한 초과로 밀려난 moveId를 `evictedIds` 집합에 기록(크기 상한 `MAX_DOM_MOVE_HISTORY`·`consumeEvicted` 소비)하고 `MoveEntryState`·`stateOf`에 `'evicted'`를 추가해, keep 없는 `clear()`·`revertAll()`은 초기화·`clear(keep)`는 Q-1 (A) 확정대로 keep 포함 moveId만 보존하도록 구현했다.
- controller `finish`는 `'absent'`만 커밋을 억제하고 `'evicted'`는 `consumeEvicted` 후 `onCommit`을 진행한다. FR-01~04·AC-01~04·NFR-01~04 충족, `packages/shared`·`install-content.ts` 무수정.
- embed test 123 files/899 tests·typecheck·format:check Exit 0(`pnpm lint`는 본 diff 무관 기존 파일 사유 참고), 정합성 게이트 `조건부-실행` 1-pass `PASS`.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/overlay/dom-move-history.ts` | 수정 | `evictedIds` 기록·상한(FR-01, NFR-02), `MoveEntryState`·`stateOf` `'evicted'` 및 `consumeEvicted`(FR-02), clear·revertAll 초기화·`clear(keep)` Q-1 (A)(FR-04) |
| `packages/embed/lib/overlay/dom-move-controller.ts` | 수정 | `finish`에서 `'evicted'`는 `consumeEvicted` 후 `onCommit` 진행, `'absent'`만 억제(FR-03, AC-01·AC-03) |
| `packages/embed/lib/overlay/dom-move-history.test.ts` | 수정 | `'evicted'` 상태·keep 없는 clear 후 `'absent'`·`clear(keep)` Q-1 (A)·상한 소비 테스트(AC-02) |
| `packages/embed/lib/overlay/dom-move-controller.test.ts` | 수정 | 해석 대기 중 50건 초과 조합 회귀 테스트 및 clear 억제 유지 테스트(AC-01·AC-03) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 2 산정·§2 Steps·§4 게이트 등급 |
| 정적 분석·린트 | Pass(비차단 참고) | `zAgent-code-tester`: `pnpm --filter @csspicker/embed typecheck` Exit 0·`pnpm format:check` Exit 0. `pnpm lint`는 본 diff 무관 기존 무관 파일 실패(참고) |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: `pnpm --filter @csspicker/embed test` Exit 0(123 files, 899 tests), AC-01~AC-04 회귀 포함 |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: Tier 2 — 단위 테스트 기준 검증, spec NFR-04 정적 조사 기반) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: `[배포·계약 자산 경로]` 비해당) | `packages/shared` diff 0건·`install-content.ts` diff 0건·`.bak` 0건 |
| 정합성 게이트 | 조건부-실행 / 근거: 미충족 저위험 조건 ①(변경 파일 4개 > 3)·③(FR 4 + AC 4 = 8 > 3) / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) — 판정 PASS |
| zAgent-conformance-reviewer | PASS | 1-pass 판정 PASS(지적 결함 0건) |

## 잔여 리스크 및 후속
- 후속 intent 후보: 공통 접점 — 권장 실행 순서 `INT-20261216-151403` → `INT-20261216-151406` → `INT-20261216-151404` (`151404` `dom-move-history.ts` redo 비움 지점 정리).
- 알려진 제약: `pnpm lint` 기존 무관 파일 실패 잔존(본 diff 무관) / 롤백: `git checkout -- packages/embed/lib/overlay/{dom-move-history.ts,dom-move-controller.ts,dom-move-history.test.ts,dom-move-controller.test.ts}`.
- 비고: 브랜치 생성·커밋은 `-c` 미지정으로 미실행이었으며, 사용자 요청으로 별도 커밋 예정.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 부재 — 활성 조건 미충족) · 커밋/PR: - (미확정, 사용자 요청으로 별도 커밋 예정)
