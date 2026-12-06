# Result: 사이드패널 긴 소스 경로 줄바꿈 미적용으로 가로 넘침
- Intent: [INT-20261206-005537](intent.md) | 완료일: 2026-12-06 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 사이드패널 컴포넌트 3곳(`QueueItemRow`, `EditPanel`, `ScopeSelector`)에 `[overflow-wrap:anywhere]`와 `ScopeSelector` `<fieldset>` 및 flex 자식 `<span>` `min-w-0`을 적용해 공백 없는 긴 소스 경로·`slotSelector`의 가로 넘침을 해소하고 전체 경로 노출을 유지했다(T-01~T-06 완료).
- 각 대상 컴포넌트 테스트(`QueueItemRow.test.tsx`, `EditPanel.test.tsx`, `ScopeSelector.test.tsx`)에 공백 없는 200자+ 경로 회귀 테스트 3건을 추가했다(`packages/shared` diff 0건).
- 검증: `@csspicker/extension` test(87 files / 542 tests)·typecheck·oxlint·verify-invariants·format:check 통과, `ego-browser` 360px 실브라우저 검증(`scrollWidth <= clientWidth`, 콘솔 에러 0건) 통과, 정합성 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/components/QueueItemRow.tsx` | 수정 | 정의 위치 텍스트(`definitionLocationText`)에 `[overflow-wrap:anywhere]` 적용 |
| `packages/extension/components/EditPanel.tsx` | 수정 | 선택 요약 소스 위치(`formatSourceLocation(...)`)에 `[overflow-wrap:anywhere]` 적용 |
| `packages/extension/components/ScopeSelector.tsx` | 수정 | `<fieldset>` 및 flex 자식 `<span>`에 `min-w-0` 적용, 설명 텍스트에 `[overflow-wrap:anywhere]` 적용 |
| `packages/extension/components/QueueItemRow.test.tsx` | 수정 | 공백 없는 200자+ 경로 줄바꿈 클래스·전체 텍스트 노출·`truncate` 부재 회귀 테스트 추가 |
| `packages/extension/components/EditPanel.test.tsx` | 수정 | 공백 없는 200자+ 소스 위치 줄바꿈 클래스·전체 텍스트 노출·`truncate` 부재 회귀 테스트 추가 |
| `packages/extension/components/ScopeSelector.test.tsx` | 수정 | 공백 없는 200자+ `slotSelector` `<fieldset>` `min-w-0`·설명 줄바꿈 회귀 테스트 추가 |
| `docs/intent/` | 수정/이동 | `INT-20261206-005537` 완료 전이(`active/` → `done/`), `result.md` 생성, `INDEX.md` 재작성 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 2 산정 · §2 Step 0~5 · §4 DoD |
| 정적 분석·린트 | Pass | `pnpm --filter @csspicker/extension typecheck` exit 0, `oxlint` 0 errors, `verify-invariants` OK, `pnpm format:check` exit 0, `packages/shared` diff 0건 (`zAgent-code-tester` 원시 출력; 참고: `pnpm lint` 내 `verify-docs`는 본 작업 무관 기존 `docs/intent/planned/` 3개 문서 베이스라인 `r4`로 exit 1, 본 작업 위반 0건) |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/extension test` exit 0 — 87 files / 542 tests, 200자+ 회귀 테스트 3건 포함 (`zAgent-code-tester` 원시 출력) |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `ego-browser` 360px 실브라우저 검증 통과(`scrollWidth <= clientWidth`, 콘솔 에러 0건) (`zAgent-code-tester` 원시 출력) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 대상 아님 — 저장소 내 `packages/extension` 변경) / Pass(인코딩 UTF-8 No BOM·LF) | 오케스트레이터 실행 로그 |
| 정합성 게이트 | `조건부-실행` / 근거: Tier 2·저위험 ③ 미충족(FR 3건·AC 3건 = 6 > 3, 변경 파일 6개 > 3) / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 §A 게이트 판정 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1-pass 판정 — 비차단 근거: 본 작업 범위 전량 통과, `pnpm lint` exit 1 및 `.gitignore:1`은 무관 외부 베이스라인 이슈 |

## 잔여 리스크 및 후속
- 후속 intent 후보: 관련 intent `INT-20261206-005538`(자연어 스타일 요청 전용 입력 신설 및 단독 전송 허용)은 별도 범위로 유지.
- 알려진 제약: 기존 `docs/intent/planned/` 3개 문서의 `verify-docs` 베이스라인 `r4` 경고가 남아 있어 전체 `pnpm lint`는 별도 문서 정리 전까지 exit 1을 반환함 / 롤백: 변경 파일 6개 `git checkout` 또는 완료 커밋 `git revert`.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재) · 커밋/PR: - (미확정)
