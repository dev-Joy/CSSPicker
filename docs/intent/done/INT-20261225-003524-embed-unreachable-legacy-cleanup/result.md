# Result: embed 미도달 레거시 코드 정리
- Intent: [INT-20261225-003524](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `embed/main.ts`에서 도달하지 않는 프로덕션 17파일과 전용 테스트 15파일, 이번 삭제로 고아가 된 테스트 보조 1파일을 합쳐 33파일을 삭제했다.
- 헤드리스 실행 UI 3파일과 그 테스트 3파일은 D-02대로 유지했다.
- 번들 크기는 변하지 않았다. 목적이 유지보수이므로 예상한 결과다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/components/`, `packages/embed/lib/`의 프로덕션 17파일 | 삭제 | [spec.md](spec.md) §3.1 목록 전체(1,554줄) |
| 위 파일의 전용 테스트 15파일 | 삭제 | [spec.md](spec.md) §3.3 목록 전체(2,284줄) |
| `packages/embed/lib/testing/raf.ts` | 삭제 | spec 목록 밖 추가. 이번 삭제로 사용처가 없어진 테스트 보조 파일(39줄) |
| `packages/embed/embed/styles.css` | 수정 | 삭제한 컴포넌트 4개의 `@source not` 4줄 제거, `AgentRunStatus.tsx` 줄 유지 |
| `packages/embed/lib/messages/schemas.ts` | 수정 | `parseTabNavigated`·`parsePreviewEmulationResult`·`PREVIEW_EMULATION_ERRORS`와 타입 import 2개 제거. `parseStylePreviewContextResult` 조건문은 oxfmt 줄바꿈만 변경 |
| `packages/embed/lib/messages/schemas.test.ts` | 수정 | 제거한 export 2개의 import와 테스트 정리 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 분석·린트 | Pass | embed typecheck·lint Exit 0 |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/embed test` 1,152건 통과 |
| 빌드·번들 | Pass | `pnpm --filter @csspicker/embed build` Exit 0, JS 574,341B·CSS 16,552B(변화 없음), 상한 583,680B까지 여유 9,339B |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Playwright `ui-shadcn` `panel-keyboard`·`panel-narrow`·`agent-preview-ui` 15/15 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①③ 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES`(수정 요청 0회) | 비차단 노트는 아래 후속에 기록 |

## 잔여 리스크 및 후속
- **재인덱싱 필요**: `docs/code-asset-index/COMPONENTS.md`에 삭제한 파일이 남아 있어 다시 만들어야 한다.
- **후속 정리 후보**: 이번 삭제로 프로덕션 사용처가 없어진 export — `MAIN_READY_EVENT`, `TabsSend`, `fallbackReasonFromDetach`, `TabNavigatedPayload`, `PreviewEmulationResult`, `parseSetPreviewEmulation`.
- **INT-20261225-003526 착수 전 갱신**: 그 spec에 적힌 `background-router` 사용처는 사라졌고, export 수는 39개가 아니라 37개다. `MAX_COMPONENT_NAME_LENGTH`는 사용 중이다.
- **롤백**: 커밋을 `git revert`한다. 데이터·계약 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
