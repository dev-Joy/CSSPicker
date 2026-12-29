# Result: 앞 요청 이어받기
- Intent: [INT-20261225-011040](intent.md) | 완료일: 2026-12-29 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `조금 더`·`5px만 더`·`두 배로`·`아까 걸로`·`방금 거 말고 X`를 AI 없이 바로 앞 변경에 이어서 해석한다. Enter나 `미리보기 적용`에서만 실행한다.
- 바꿀 속성이 둘 이상이면 버튼으로 고르게 하고, 이어받을 변경이 없거나 한계에 닿으면 적용하지 않고 안내한다.
- 실행한 결과는 `font-size: 1.375em`처럼 뜻이 분명한 문장으로 입력란과 저장값에 남아 에이전트에 전달된다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/style-request/follow-up.ts` | 신규 | 이어받는 말 판정과 값 계산 |
| `packages/embed/lib/style-request/plan-follow-up.ts` | 신규 | 대상 고르기와 새 문장 만들기 |
| `packages/embed/lib/style-request/use-style-request-preview.ts` | 수정 | 이력 관리, 이어받기 실행, 확정·전송 때 문장 정리 |
| `packages/embed/lib/style-request/loggable-text.ts`·`use-unparsed-log.ts` | 수정 | 이어받는 말을 실패 문장 목록에서 제외 |
| `packages/embed/lib/style-request/parse-style-request.ts`·`style-choice.ts` | 수정 | 이어받기 연결에 필요한 작은 변경 |
| `packages/embed/components/StyleRequestInput.tsx`·`EditPanel.tsx`, `packages/embed/embed/InspectorPanel.tsx` | 수정 | 고르기 버튼·안내, 입력란 바꿔 쓰기, 층·범위 전환과 전송 때 이력 지우기 |
| `README.md` | 수정 | 사용법 |
| `packages/embed/lib/style-request/follow-up.test.ts`, `packages/embed/embed/`의 `state-request.test.tsx`·`style-preview-flow.test.tsx`·`testing/state-panel.tsx` | 신규·수정 | 판정·계산, 흐름, 패널·모델 테스트 |
| `e2e/tests/ui/style-request-follow-up.spec.ts` | 신규 | 실제 브라우저 확인 |

## 검증 결과
최종 코드는 별도 작업 트리의 `9462baa`다.

| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [spec.md](spec.md) · [plan.md](plan.md) |
| 정적 분석·린트 | Pass | `9462baa`에서 `pnpm build`·`typecheck`·`typecheck:e2e`·`lint`·`lint:invariants`·`lint:docs` 모두 exit 0. `lint` 경고는 14건으로 011034 때 10건에서 4건 늘었고 동작 문제는 없다 |
| 단위·통합 테스트 | Pass | embed 전체 2차 exit 0, 142파일 3,460건 통과(`9462baa`, 1차 실패는 아래 이력). shared 478, daemon 895(건너뜀 2, 지연 시험 1건은 단독 재실행 통과), mcp-server 59, cli 298, vite-plugin 10은 `6f28647` 결과이며 그 뒤 해당 코드 변경은 없다 |
| 브라우저 E2E | Pass | 전체 exit 0, 170건 통과 |
| 실제 Chromium 확인 | Pass | `6f28647`에서 11건, `9462baa`에서 5건 통과. 콘솔 오류 0건 |
| 번들 | Pass, 목표 초과 | `inspector.iife.js` 705,891 bytes, 상한 737,280, 여유 31,389. 번들 절감 커밋 `ef209f2`의 688,327에서 +17,564로 건별 목표 5,500을 넘었다 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(변경 파일 16개)·③(FR 12 + AC 19건) 미충족 / 방식: 1-pass + 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 1차(`6f28647`) `FAIL` 2건 → 수정 → 새 세션 재판정(`9462baa`) `PASS_WITH_NOTES`, 결함 0 |

### 검증 이력
- **1차 판정 `FAIL` 2건** (FR 10/12, AC 19/19). 둘 다 재현한 뒤 고쳤다.
  - D-1: 입력란에서 지워진 `조금 더`가 에이전트에 전달됨(FR-12)
  - D-2: AI 결과를 확정한 뒤 `방금 거 취소`를 하면 잘못된 안내가 나옴(§7)
- **추가 발견 1건**: AI 미리보기 중 `조금 더`를 적고 다른 요소로 옮기면 입력란이 옛 문장으로 덮였다. 함께 재현하고 고쳤다.
- **이전 회차(`6f28647`)의 embed 전체 테스트**: 장비 부하 때문에 한 번에 통과하지 못했다. 실패한 19건은 단독으로 다시 돌려 통과를 확인했다.
- **최종 회차(`9462baa`)의 embed 전체 테스트**: 1차는 exit 1이었다(3,458건 통과, 시간 초과 2건, 정리 단계 시간 초과 1파일). 값이 틀린 실패는 없었고 단독 재실행에서 통과했다. 2차 전체 실행은 한 번에 통과했다.

## 잔여 리스크 및 후속
- **알려진 제약**: 전체 목록은 [spec.md](spec.md) §9 한계에 있다. 특히 AI가 정한 값은 `조금 더`로 조절하지 않고, `조금 더`를 적어 둔 채 미리보기를 취소하고 전송하면 `조금 더`만 전달된다.
- **거절된 말의 전달**: 확정한 뒤 `방금 거 말고 글자 빨간색`처럼 되돌릴 수 없다는 안내가 나온 문장을 그대로 전송하면 거절된 말도 에이전트에 함께 전달된다. 최종 검증 때 Chromium에서 확인했다.
- **증감 폭**: 실제 사용 자료 없이 정했다. 표 한 곳에서 바꿀 수 있다.
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트가 다시 실패할 수 있다.
- **후속 intent 후보**: [INBOX](../../_ideas/INBOX.md)의 `IDEA-20261229-074752`(컨트롤로 바꾼 뒤 바로 확정하면 문장 값이 저장됨), `IDEA-20261229-074753`(취소 뒤 간격 입력란에 숫자가 남음), `IDEA-20261229-133003`(거절된 말이 전달 문장에 섞임), `IDEA-20261229-133004`(AI 확정 뒤 되돌릴 때의 안내), `IDEA-20261229-133005`(느린 테스트 분할)
- **롤백**: 커밋을 `git revert`하고 다시 빌드한다. 공유 계약과 저장 형식은 바뀌지 않아 데이터 이전은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
