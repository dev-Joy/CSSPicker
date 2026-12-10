# Result: Edit 모드 생성 프롬프트에 자연어 스타일 요청 반영 + 변경된 컨트롤만 출력
- Intent: [INT-20261211-002003](intent.md) | 완료일: 2026-12-11 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 생성 프롬프트에 `■ 스타일 변경 요청(자연어)` 블록(intro → 요청 → 그룹 → 제약)과 요청 시 제약 해석 1줄을 추가하고, 그룹에는 `item.changes` 기준 변경된 컨트롤만 나열하도록 변경했다.
- `EditPanel`이 `item.changes`·`item.styleRequest`를 프롬프트 생성에 전달하며, 변경 0건·요청 없음이면 프롬프트를 렌더하지 않는다(note 미포함 유지).
- 검증: extension 134 files/1092 tests·typecheck exit 0, E2E `edit-plain-controls` 1 passed(깨끗한 `5893321` worktree), AC-1~8 Pass·AC-9 대상 범위 Pass.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/lib/plain-controls/generate-edit-prompt.ts` | 수정 | `styleRequest` 수용(`normalizeStyleRequest` 재사용)·변경분 한정 그룹·요청 블록·요청 해석 제약 줄·"그룹 0건 && 요청 없음 → ''" |
| `packages/extension/lib/plain-controls/generate-edit-prompt.test.ts` | 수정 | 변경분 한정·요청만·혼합 순서·공백/null·원복·결정성/200자+ 비절단 케이스 |
| `packages/extension/components/EditPanel.tsx` | 수정 | `item.changes`·`item.styleRequest`를 `editPromptOf`에 전달 |
| `packages/extension/components/EditPanel.test.tsx` | 수정 | 렌더 단언 갱신·요청 반영/note 미포함·변경 0건 미렌더 단언 |
| `e2e/tests/ui/edit-plain-controls.spec.ts` | 수정 | 편집 전 프롬프트 hidden 단언 등 기대값 갱신 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 판정 — [plan.md](plan.md) |
| 정적 분석·린트 | Pass (대상) | `pnpm --filter @csspicker/extension typecheck` exit 0, 002003 대상 oxlint·`oxfmt --check` exit 0; 루트 `pnpm lint` exit 1(verify-docs no-line-ref 4건: 222227 `spec.md:10`, 235655 `plan.md:17,102` / `spec.md:183`), `pnpm format:check` exit 1(`ComponentTreePanel.test.tsx`, 커밋 `41cfdbb`) — 모두 커밋 diff 외 귀속 |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/extension test` exit 0 → 134 files / 1092 tests, 002003 대상 vitest 39/39 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | E2E `edit-plain-controls` 깨끗한 `5893321` worktree에서 1 passed(현 작업 트리는 미커밋 INT-20261210-222227 변경으로 pick 단계 실패 — 002003 외 귀속) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 비대상 — `[배포·계약 자산 경로]` 변경 없음) | 해당 없음 |
| 정합성 게이트 | `조건부-실행` / 근거: 저위험 ① 미충족(변경 파일 5개·`packages/`·`e2e/` 2모듈) / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 비차단 근거: AC-9 lint·format 실패 원인 파일이 커밋 diff 10개 파일 밖. NOTE: INDEX의 222227 링크는 미추적 디렉터리라 커밋 기준 죽은 링크(222227 커밋 시 해소) |

## 잔여 리스크 및 후속
- 후속 intent 후보: 222227·235655 문서 no-line-ref 정리, `ComponentTreePanel.test.tsx` 포맷 정리, 222227 구현 후 `edit-plain-controls` E2E pick 회귀 조사.
- 알려진 제약: T-07 수동 재현 미실행(선택 항목, 단위·E2E가 대체) / 롤백: `git revert 589332100827a4e8318678633570c8fbd9d120ea`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미운영) · 커밋: `589332100827a4e8318678633570c8fbd9d120ea` (10 files, +606/−26)
