# Result: Undo로 숨긴 dom_move 초안의 Redo 불가 후 메모리 정리
- Intent: [INT-20261216-151404](intent.md) | 완료일: 2026-12-17 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `domMove/historyUpdated`에서 `redoCount === 0`일 때 해당 탭의 `hiddenByUndo === true` dom_move 초안을 제거하도록 `reducer.ts`에 내부 헬퍼 `pruneHiddenDomMoves`를 추가하고, 토글 처리 이후 실행·제거 대상 없으면 기존 state 참조를 반환하도록 구현했다(FR-01~03, NFR-02).
- `dom-move.test.ts`에 회귀 테스트 5건(T1~T5)을 추가했으며 `packages/shared` 및 그 외 코드 변경은 0건이다.
- embed test 123 files/904 tests·typecheck·대상 2파일 `oxfmt --check`·`oxlint` Exit 0, 정합성 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`(비차단 문서 NOTE 2건).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/edit-store/reducer.ts` | 수정 | `pruneHiddenDomMoves` 내부 헬퍼 — `domMove/historyUpdated`에서 `redoCount === 0`일 때 해당 탭 `hiddenByUndo === true` dom_move 초안 제거·제거 대상 없으면 원래 state 참조 반환(토글 처리 이후 실행)(FR-01~03, NFR-02) |
| `packages/embed/lib/edit-store/dom-move.test.ts` | 수정 | 회귀 테스트 5건(T1~T5) 추가(AC-01~03) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 2 산정·§2 Steps·§4 게이트 등급 |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: `pnpm --filter @csspicker/embed typecheck` Exit 0, 대상 2파일 `oxfmt --check`·`oxlint` Exit 0 |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: `pnpm --filter @csspicker/embed test` Exit 0(123 files / 904 tests) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: Tier 2 상태 로직 단위 변경 — tester 판단) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: `[배포·계약 자산 경로]` 비해당) | `packages/shared` 및 그 외 코드 변경 0건·`.bak` 0건 |
| 정합성 게이트 | 조건부-실행 / 근거: Tier 2·저위험 ③ 미충족(FR 3건+AC 3건=6>3), ① 파일 2개·단일 모듈 ② 테스트 Pass 충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스, 결과 `PASS_WITH_NOTES`) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 판정 리포트 요약 — 비차단 NOTE 2건: NOTE-1 spec §3·§7 참조 라인이 작성 기준(HEAD 8f83bd0) 대비 후행 커밋으로 이동, NOTE-2 plan §3 태스크 매핑 표가 플레이스홀더로 남음 |

## 잔여 리스크 및 후속
- 후속 intent 후보: 비차단 문서 위생 2건 정리(NOTE-1 spec §3·§7 참조 라인 갱신, NOTE-2 plan §3 태스크 매핑 표 갱신)
- 알려진 제약: 런타임 브라우저 검증 미수행(상태 로직 단위 변경, tester 판단), 비차단 문서 위생 2건 미정리 / 롤백: `git checkout -- packages/embed/lib/edit-store/reducer.ts packages/embed/lib/edit-store/dom-move.test.ts`
- 비고: 선행 조건 INT-20261216-151403·151406 done 확인 후 착수, `-c` 미지정으로 브랜치 생성·커밋 미실행, `packages/shared` 계약 무변경.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 부재 — 활성 조건 미충족) · 커밋/PR: - (미확정, 미커밋)
