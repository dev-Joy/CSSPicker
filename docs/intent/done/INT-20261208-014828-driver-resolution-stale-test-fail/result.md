# Result: driver.resolution.spec.ts next-webpack stale test.fail(X-14) 표식 제거
- Intent: [INT-20261208-014828](intent.md) | 완료일: 2026-12-08 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `e2e/tests/core/driver.resolution.spec.ts`의 next-webpack `test.fail`(X-14)·`x14` annotation·미사용 콜백 `testInfo`를 제거하고 주석을 정정해, 해당 테스트가 일반 단언으로 통과한다("Expected to fail, but passed" 0건).
- `e2e/README.md` X-14 절을 해소 이력으로, `e2e/cross-os-matrix.md` 범례·next-webpack 행·집계(21/36 passed, 기준일 2026-12-08)를 현행으로 정정했다.
- `packages/**`·Playwright 설정 변경 0건, retries·timeout·workers 변경 0건.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `e2e/tests/core/driver.resolution.spec.ts` | 수정 (+2/-13) | next-webpack `test.fail`·`x14` annotation 제거, 콜백 `testInfo` 제거, 주석 정정 |
| `e2e/README.md` | 수정 (+6/-13) | 「알려진 X-14」 절을 해소 이력으로 정정 |
| `e2e/cross-os-matrix.md` | 수정 (+5/-5) | 범례 X-14 제거, next-webpack 행 Pass, 집계 21/36 passed, 기준일 2026-12-08 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 2 산정 |
| 정적 분석·린트 | Pass | `zAgent-code-tester` 보고(2026-12-08, HEAD `9327ab2`+작업트리): `pnpm typecheck:e2e` Exit 0 · `pnpm lint` Exit 0 · `pnpm build` Exit 0 · `pnpm format:check` Exit 0(`e2e/`는 oxfmt 검사 범위 밖) |
| 단위·통합 테스트 | 미수행(사유: 변경 범위가 E2E 3파일 한정, 단위 테스트 대상 코드 변경 0건) | `packages/**` diff 0 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm test:e2e:core --project=next-webpack` Exit 0 · 3 passed · "Expected to fail, but passed" 0건 / `pnpm test:e2e:core` Exit 0 · 21 passed / 0 failed / `pnpm test:e2e` Exit 0 · 36 passed / 0 failed (retries/timeout/workers 인자 미사용) |
| 전역 배포(sync/Status)·인코딩 | 해당 없음(전역 배포 대상 아님) | 변경 텍스트 파일 UTF-8 No BOM·LF |
| 정합성 게이트 | `조건부-실행` / 근거: 저위험 ③ 미충족(FR 5건·AC 7건) / 방식: 1-pass + 재판정 / 미검증: 해당 없음 | 오케스트레이터 `§A` 판정 기록 — plan.md #8·#9 문서 동기화 결함 수정 루프 2회 후 PASS_WITH_NOTES |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 재판정 PASS_WITH_NOTES — 비차단 NOTE 3건: ① AC-7 문면상 `git diff`에 `docs/intent` 수명주기 산출물 포함(비차단) ② spec이 인용한 README 줄번호는 작성 시점 스냅샷(비차단) ③ NFR-4 OS·Playwright 버전은 tester 원시 출력 미기록(`package.json`이 1.65.2 고정, 비차단) |

### AC 판정
- AC-1~AC-7 충족(`zAgent-code-tester` 보고·`zAgent-conformance-reviewer` 재판정 기준).

## 잔여 리스크 및 후속
- 후속 intent 후보: `INT-20261204-014558`(planned) 착수 시 X-14 잔여 서술 정정 필요(spec §10 Q1 (b) 인계, plan T-04 S-09) — 본 intent에서 `test.fail` 제거가 이미 수행됨. 대상: `plan.md:16`(진행 현황 Step 8 X-14 해소 후 `test.fail` 제거)·`:24`·`:36`(20/30 passed + 1 X-14 expected fail 검증 서술)·`:47-49`(Step 8 X-14 `test.fail` 제거·"X-14 expected fail 0건")·`:57`·`:60`(T-03·T-06 행 expected fail)·`:61`(T-07 행 X-14 잔여)·`:67`·`:68`(F-E·OS 크로스 X-14 서술)·`:80`(R-04)·`:86`·`:90`(실행 흐름 X14 노드), `intent.md:62`(인계 지시 ②)·`:71`·`:74`(T-03·T-06 expected fail)·`:75`(T-07 "Next Webpack X-14(① F-1) 잔여"). 본 작업에서 014558 문서는 미수정.
- 알려진 제약: `oxfmt`가 `e2e/`를 검사하지 않음(기존 설정, 참고); Windows/WSL 크로스 검증은 범위 밖 / 롤백: 해당 커밋 `git revert`(E2E 3파일만 원복, 제품 코드 무관).

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 디렉터리 없음) · 커밋/PR: - (미확정)
- 관련 intent: INT-20261204-014558, INT-20261206-190005, INT-20261207-213139
