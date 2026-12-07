# Result: 오버레이 hover pointermove 핸들러 requestAnimationFrame 단위 throttle
- Intent: [INT-20261206-185958](intent.md) | 완료일: 2026-12-07 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `packages/extension/lib/overlay/controller.ts`에 단일 rAF 루프 코얼레싱(`pendingPoint`, `frameScheduled`, `cancelPendingFrame`, `updateHover`, `flushHover`, `scheduleHoverFrame`, `setTimeout(0)` 폴백, `disable()` 취소 및 `active` 이중 가드, `PickControllerDeps.requestFrame?`/`cancelFrame?` 주입)을 구현했다(T-01 완료).
- `packages/extension/lib/overlay/controller.test.ts` 단위 테스트 14건(기존 4건 정합 + AC-1~AC-4 신규 10건)을 보강해 동일 프레임 코얼레싱·연속 프레임 갱신·전환 시 예약 취소 및 지연 콜백 무시·rAF 미지원 폴백을 검증했다(T-02 완료).
- `pnpm --filter @csspicker/extension test`(89 files / 577 tests)·`typecheck`·`build`(`[verify-manifest] ok`)·`oxlint`·`verify-invariants.mjs`·대상 2파일 `oxfmt --check` 전수 Exit 0 및 정합성 게이트 `조건부-실행` `1-pass` `PASS_WITH_NOTES`(요구 ID 19/19, SSOT 13/13)를 통과했다(T-03 완료).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/lib/overlay/controller.ts` | 수정 | 단일 rAF 루프 코얼레싱(`pendingPoint`, `frameScheduled`, `cancelPendingFrame`, `updateHover`, `flushHover`, `scheduleHoverFrame`), `setTimeout(0)` 폴백, `disable()` 취소·`active` 이중 가드, `PickControllerDeps.requestFrame?`/`cancelFrame?` 주입 |
| `packages/extension/lib/overlay/controller.test.ts` | 수정 | 단위 테스트 14건(기존 4건 정합 + AC-1~AC-4 신규 10건) 반영 |
| `docs/intent/` | 수정/이동 | `INT-20261206-185958` 완료 전이(`active/` → `done/`), `result.md` 생성, `INDEX.md` 재작성 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 2 산정 · §2 Step 1~3 · §4 DoD |
| 정적 분석·린트 | Pass | `pnpm --filter @csspicker/extension typecheck` Exit 0, `pnpm --filter @csspicker/extension build` Exit 0 (`[verify-manifest] ok`), `oxlint` Exit 0, `verify-invariants.mjs` Exit 0, 대상 2파일(`controller.ts`·`controller.test.ts`) `oxfmt --check` Exit 0 (`zAgent-code-tester` 원시 출력; `verify-docs.mjs` `r4=28` 및 전체 `format:check` 20파일은 본 코드 변경과 무관한 기존 베이스라인 이슈) |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/extension test` Exit 0 (89 files / 577 tests, `controller.test.ts` 14건 통과) (`zAgent-code-tester` 원시 출력) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: Tier 2 컨트롤러 단위 rAF 로직 변경, E2E hover throttle 스펙 범위 밖) | `spec.md` §2 Out-of-scope · `plan.md` §4 DoD |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 대상 아님 — 저장소 `packages/extension` 및 `docs/intent/` 변경) / Pass(인코딩 UTF-8 No BOM·순수 LF) | `zAgent-code-tester` 원시 출력 및 오케스트레이터 실행 로그 |
| 정합성 게이트 | `조건부-실행` / 근거: ③ 요구 문서 연계 및 판정 항목(FR+AC) > 3건 / 방식: `1-pass` / 미검증: 해당 없음 | 오케스트레이터 §A 게이트 판정 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1-pass 판정 — 요구 ID 19/19, SSOT 13/13; 비차단 근거: `verify-docs.mjs` `r4=28` 및 전체 `format:check` 20파일은 본 코드 변경과 무관한 기존 베이스라인 이슈 |

## 잔여 리스크 및 후속
- 후속 intent 후보: `INT-20261206-011009`(Pick 중 페이지 위 층 순환 선택 — T-02 후보 계산 rAF를 본 단일 rAF 루프 위에 통합, D-02)
- 알려진 제약: 본 코드 변경 외 기존 베이스라인의 `verify-docs.mjs` `r4=28` 및 전체 `format:check` 20파일 이슈가 별도 존재함 / 롤백: `git checkout -- packages/extension/lib/overlay/controller.ts packages/extension/lib/overlay/controller.test.ts`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재) · 커밋/PR: - (미확정)
