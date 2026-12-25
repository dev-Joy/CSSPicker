# Result: 긴 미리보기 제목 옆 '미리보기 중' 배지 접힘 수정
- Intent: [INT-20261225-003530](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 미리보기 제목이 길어도 상태 배지('미리보기 중', '확정됨')는 한 줄로 유지되고 제목만 말줄임된다.
- 공통 `Badge.tsx`는 바꾸지 않고 `AgentPreviewPanel` 헤더에서만 클래스를 지정했다. 다른 배지에는 영향이 없다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/components/AgentPreviewPanel.tsx` | 수정 | 제목 `h2`에 `min-w-0`, 상태 `Badge`에 `shrink-0 whitespace-nowrap` 추가 |
| `packages/embed/components/AgentPreviewPanel.test.tsx` | 수정 | 배지 상태 2종의 클래스를 확인하는 단위 테스트 2건 추가 |
| `e2e/tests/ui/panel-narrow.spec.ts` | 수정 | 긴 제목에서 배지 한 줄과 제목 말줄임을 확인하는 N-6 추가 |

- **파일 수(NFR-1)**: 제품·단위 테스트 2개에 E2E 1개가 더해져 3개가 됐다. 단위 테스트는 클래스만 볼 수 있어, 실제 줄 수와 말줄임(AC-6)을 브라우저에서 확인하려고 N-6을 넣었다. NFR-1도 3개로 고쳤다.

## 검증 결과
아래 명령은 INT-20261225-003529 변경과 함께 있는 작업 트리에서 실행했다.

| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 분석·린트 | Pass | embed typecheck, `typecheck:e2e`, lint Exit 0 |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/embed test` 115파일 1,154건 통과 |
| 빌드·번들 | Pass | `pnpm --filter @csspicker/embed build` Exit 0, JS 574,341B → 574,407B(003529와 합계), 상한 583,680B까지 여유 9,273B |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Playwright `ui-shadcn` `panel-keyboard`·`panel-narrow`·`hover-portal`·`agent-preview-ui` 18/18 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①③ 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 비차단. E2E 추가로 늘어난 파일 수의 이유를 위 "변경 산출물"에 기록 |

## 잔여 리스크 및 후속
- **수정 전 재현**: 구현자가 수정 전 코드로 N-6을 실행해 `미리보기 중`·`확정됨` 모두 폭 320·360·420px × dock 3종 전부에서 배지가 여러 줄로 접히는 것을 확인했다(단위 2건도 실패). 수정 후에는 모두 한 줄이다.
- **후속 intent 후보**: (해당 사항 없음)
- **롤백**: 커밋을 `git revert`한다. 데이터·계약 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
