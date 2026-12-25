# Result: 패널 스크롤 경계에서 포커스 링이 잘리는 문제 수정
- Intent: [INT-20261225-003529](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `.cp-embed-panel`에 `scroll-padding: 8px` 한 줄을 넣어, `Tab`으로 이동할 때 포커스 링이 패널 스크롤 경계에 잘리지 않는다.
- 수정 전에는 dock 3종 × 컨트롤 2종(hover 토글, `요소 상태` select) × 위·아래 12건에서 4px, 활성 `.cp-pick` 위쪽 1건에서 6px 잘렸다. 수정 후에는 13건 모두 0이다.
- 원인은 브라우저의 자동 스크롤이 대상을 경계에 여유 없이 붙이는 것이었다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/embed/styles.css` | 수정 | `.cp-embed-panel`에 `scroll-padding: 8px` 1줄 추가 |
| `e2e/tests/ui/panel-keyboard.spec.ts` | 수정 | 실제 `Tab`·`Shift+Tab`으로 들어가 링 잘림을 재는 K-8 추가 |

## 검증 결과
아래 명령은 INT-20261225-003530 변경과 함께 있는 작업 트리에서 실행했다.

| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 잘림 재현·수정 확인 | Pass | 구현자 측정: 수정 전 13건 잘림(4px 12건, 6px 1건) → 수정 후 0건 |
| 정적 분석·린트 | Pass | embed typecheck, `typecheck:e2e`, lint Exit 0 |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/embed test` 115파일 1,154건 통과 |
| 빌드·번들 | Pass | `pnpm --filter @csspicker/embed build` Exit 0, JS 574,341B → 574,407B(003530과 합계), 상한 583,680B까지 여유 9,273B |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Playwright `ui-shadcn` `panel-keyboard`·`panel-narrow`·`hover-portal`·`agent-preview-ui` 18/18 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①③ 미충족 / 방식: 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES`(재판정) | 1차 `FAIL`: NFR-2 문언이 테스트 코드와 달랐다. 문서를 정정한 뒤 재판정했다. 비차단 노트는 아래에 기록 |

## 잔여 리스크 및 후속
- **직접 재지 않은 컨트롤**: 체크박스·라디오·레인지와 활성 `.cp-pick`의 아래쪽 경계는 측정하지 않았다. 같은 스크롤 컨테이너 규칙이 적용된다.
- **허용 오차**: K-8은 0.5px까지의 잘림을 통과시킨다. 설계 여유는 8px로, 가장 큰 링(6px)보다 2px 크다.
- **후속 intent 후보**: (해당 사항 없음)
- **롤백**: 커밋을 `git revert`한다. 데이터·계약 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
