# Result: project-root-candidates E2E 선택자 Windows 경로 무이스케이프로 Windows 네이티브 실패
- Intent: [INT-20261218-030506](intent.md) | 완료일: 2026-12-18 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 원인: Windows 경로 `D:\e2e\…`의 백슬래시가 CSS 속성 선택자 안에서 CSS 16진 이스케이프로 해석되어 `[data-project-root-candidate="…"]` 매칭 0건.
- 신규 E2E 헬퍼 `escapeCssAttrValue`(`\`·`"` 이스케이프)를 `e2e/support/selector.ts`에 두고 `project-root-candidates.spec.ts` 선택자 4곳에 적용(테스트 코드만 수정, `packages/**` 변경 0건).
- Windows 네이티브 ui-shadcn 15/15 Pass(잔여 1 failed는 single-html, INT-20261218-030507 범위), WSL 60 passed 유지.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `e2e/support/selector.ts` | 신규 | `escapeCssAttrValue`: `\`·`"` 이스케이프(CSS 전역 비참조) |
| `e2e/tests/ui/project-root-candidates.spec.ts` | 수정 | import 1줄 추가 + 130·139·165·173행 4곳 선택자 값에 이스케이프 적용 |
| `e2e/cross-os-matrix.md` | 수정 | windows ui-shadcn Pass, windows·wsl 실행 기록 추가, 잔여 Fail 목록에서 030506 제거 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 설계 수행(plan.md §1) |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: rg 정적 검사(AC-01·02·04) 통과, `pnpm typecheck:e2e`·`pnpm lint` exit 0 |
| 단위·통합 테스트 | 미수행(사유: 테스트 코드 전용 변경, 제품 코드·단위 테스트 대상 변경 0건 — E2E로 검증) | 해당 없음 |
| 브라우저 검증(ego→Aside→Playwright) | Pass(범위 내) | `zAgent-code-tester`: WSL Ubuntu 24.04 HEAD 35da9be+변경 60 passed Exit 0 7.2m; Windows 네이티브 10.0.26300 2회차 59 passed + 1 failed(single-html, INT-20261218-030507 범위) Exit 1 6.7m — ui-shadcn 15/15. 1회차 57 passed + 3 failed 중 dom-move:59·symlink:37은 `--last-failed` 재실행 통과(플레이크, 관찰 대상) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 배포 자산 경로 변경 없음) | 해당 없음 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 ③ 미충족(FR 5 + AC 8 = 13 > 3) / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A-4) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | NOTE(비차단) 3건: N-1 라인 번호 +1 밀림(import 추가 영향), N-2 1회차 소요 수치 표기, N-3 작업 트리의 타 intent `packages/**` 변경(본 intent diff 외) |

## 잔여 리스크 및 후속
- 후속 intent 후보: Windows 네이티브 dom-move·symlink 플레이크 관찰(재발 시 원인 분류), single-html 실패는 INT-20261218-030507 소관.
- 알려진 제약: Windows 1회차 플레이크 2건(dom-move:59·symlink:37) 원인 미분류 / 롤백: 변경 3파일 `git checkout`(커밋 전) 또는 해당 커밋 revert.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재 프로젝트) · 커밋/PR: - (미확정)
