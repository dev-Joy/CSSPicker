# Result: 배치 후속(줄바꿈·한쪽 밀기·채우기·칸 병합)
- Intent: [INT-20261225-011033](intent.md) | 완료일: 2026-12-28 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `넘치면 다음 줄로`, `이것만 오른쪽 끝으로`, `남는 공간 다 채워줘`, `두 칸 차지하게`를 버튼과 문장으로 AI 없이 미리 보고 저장한다. 현재 배치 방향에 맞는 CSS를 만든다.
- 할 수 없는 요청은 적용하지 않고 이유를 알린다. 쓸 수 없는 버튼은 누르기 전에 막고 이유를 보여 준다.
- 같은 방향으로 다시 밀면 이전 밀기를 새 결과로 바꾼다. 양쪽에 `auto` 여백이 남지 않는다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/layout/resolve-self-layout.ts` | 신규 | 선택 요소 하나의 밀기·정렬·채우기·칸 병합 계산 |
| `packages/embed/lib/layout/use-layout-state.ts` | 신규 | 지금 배치에서 쓸 수 없는 컨트롤과 이유를 읽는 훅 |
| `packages/embed/lib/edit-store/confirmed-patch.ts` | 신규 | 확정할 선언과 밀기 기록 `placed`, 다음 계산에 쓸 저장값 |
| `packages/embed/lib/layout/layout-intent.ts`·`parse-layout.ts`·`resolve-layout.ts` | 수정 | 의도 4종, 문장 해석, 줄바꿈 규칙 |
| `packages/embed/components/LayoutControls.tsx`·`StyleRequestChoices.tsx`·`StyleRequestInput.tsx`·`EditPanel.tsx`, `packages/embed/embed/InspectorPanel.tsx` | 수정 | 줄바꿈 버튼, `이 요소만` 묶음, 비활성 이유, 줄바꿈 고르기 |
| `packages/embed/lib/preview/inline-style.ts` | 수정 | 이전 밀기를 걷고 읽기, 저장값을 함께 건 계산, 컨트롤 상태 읽기 |
| `packages/embed/lib/messages/types.ts`·`schemas.ts`·`install-content.ts` | 수정 | 내부 메시지 `LAYOUT_STATE_REQUEST`·`LAYOUT_STATE_RESULT`, 저장값 전달 |
| `packages/embed/lib/edit-store/reducer.ts`·`types.ts`·`provider.tsx`, `packages/embed/lib/diff/baseline.ts` | 수정 | `placed` 보관과 정리, 겹치는 속성 추가 |
| `packages/embed/lib/style-copy/compose-reference-edits.ts`·`use-style-reference.ts` | 수정 | 스타일 가져오기와 취소에서 밀기 기록 유지 |
| `packages/embed/lib/style-request/`의 `dictionary.ts`·`parse-style-request.ts`·`normalize-request.ts`·`rewrite-phrase.ts`·`style-choice.ts`·`llm-declarations.ts`·`use-style-request-preview.ts` | 수정 | 속성 5종과 값 검사, 구절 연결, 고른 답의 배치 의도 |
| `README.md`, `docs/code-asset-index/COMPONENTS.md` | 수정 | 사용법과 자산 목록 |
| 위 모듈의 단위 테스트, `packages/embed/lib/testing/style-request-corpus.ts`, `e2e/tests/ui/layout-controls.spec.ts` | 신규·수정 | 방향별 표, 상태 모델, 실제 위치 확인 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 단위 테스트 | Pass | 최종 수정본(별도 작업 트리)에서 embed 2640건 통과. 밀기의 확정·끄기·가져오기·방향 변경 순서를 섞은 상태 모델 75건을 포함한다 |
| 브라우저 E2E | Pass | 최종 수정본에서 34건 통과. `layout-controls`에서 밀기·채우기·칸 병합의 실제 위치를 좌표로 확인한다 |
| 정적 검사 | Pass, 단 `format:check`는 실패 | 2026-12-28 최종 수정본에서 build·typecheck·typecheck:e2e·lint exit 0. `format:check`는 exit 1이다. `ec743ba`부터 실패하던 6개 파일 때문이며 고치지 않았다. 이번 작업이 새로 만든 위반 2곳(`llm-declarations.test.ts`, `inline-style.test.ts`)은 고쳤다 |
| 최종 검증(`zAgent-code-tester`) | Pass | 2026-12-28 최종 수정본 재검증: embed 137개 파일 2640건, E2E `layout-controls`·`style-copy` 34건 통과(재시도 0). 그 뒤 테스트 파일 2개의 포맷만 고쳤고 두 파일 68건을 다시 통과했다 |
| 문장 해석 재확인 | Pass | 문서를 정리하며 최종 수정본의 파서를 Node로 직접 실행해 §8의 문장과 한계 문장을 확인했다(화면 적용은 제외) |
| 번들 | Pass, 추정 크게 초과 | `inspector.iife.js` 661,357 bytes, 상한 737,280(720KiB). 011041의 643,157에서 +18,200으로 처음 추정 1,500의 약 12배다 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(파일 3개 초과)·③(FR+AC 3건 초과) 미충족 / 방식: 1-pass + 새 세션 재판정 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 판정에서 FAIL이 4회(결함 5건) 나왔고 매번 고친 뒤 새 세션에서 다시 판정했다. 결함은 모두 확정한 밀기를 다시 밀 때의 값·기록 처리였다. 수정이 3회를 넘은 것은 사용자의 "그 외에는 결함없는지 확인하고 다 만들어줘"(2026-12-27) 지시에 따른 것이다. 최종 재판정에서 결함은 0건이다 |

### 완료 기준(AC) 확인
| AC | 결과 | 확인 방법 |
| :--- | :--- | :--- |
| AC-1·AC-3·AC-6·AC-7·AC-8·AC-10·AC-12 | 통과 | 단위 테스트와 E2E |
| AC-2·AC-4·AC-9·AC-11 | 통과 | 단위 테스트. 문장 해석은 파서 직접 실행으로도 확인 |
| AC-5 | 통과 | 단위 테스트(표 전체)와 E2E(실제 위치) |
| AC-13 | 통과 | 단위 테스트와 E2E |
| AC-14 | 통과 | 비활성 이유는 단위 테스트와 E2E, 번들 661,357 bytes(상한 737,280), AI 호출 0건은 단위 테스트 |

## 잔여 리스크 및 후속
- **직접 적은 값을 밀기가 덮은 경우**: 직접 적은 여백·정렬을 밀기가 덮은 뒤 반대로 밀면, 직접 적은 값이 아니라 페이지의 원래 값으로 돌아간다.
- **밀기 뒤에 `margin`을 넣었다 비운 경우**: 전체 여백이 밀기를 덮어 지운다. 나중에 비워도 밀기는 돌아오지 않는다.
- **Raw CSS의 `margin`**: Raw CSS에 `margin`을 적으면 밀기의 미리보기와 확정 결과가 다를 수 있다.
- **미리보기를 끈 채 `이 요소 안쪽` 배치를 바꾸는 경우**: 저장한 값을 함께 계산하지 않는다.
- **원래 자동 여백이 있는 요소**: 정렬이 듣지 않는 방향이면 적용 0건이고 이유를 알린다. 밀기는 적용하되 끝까지 가지 않는다고 알린다.
- **해석하지 못하는 문장**: `이것만 왼쪽으로 보내주고 배경 빨간색`, `간격 한 칸하고 배경 빨강`, `3칸으로 해줘`는 적용 0건이고 안내만 나온다.
- **줄바꿈을 먼저 말한 경우**: 부모가 block일 때 `넘치면 다음 줄로 하고 가로로 나란히`는 가로 배치만 적용되고 줄바꿈은 실패로 알린다.
- **다른 요소의 위치**: 자동 여백은 `justify-content`보다 우선한다. 가운데 정렬된 줄에서 하나를 밀면 다른 요소도 움직일 수 있다(spec R-1).
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트와 E2E가 다시 실패할 수 있다.
- **후속 intent 후보**: `이것만 왼쪽으로 보내주고 배경 빨간색`처럼 이어 쓴 문장의 해석
- **롤백**: 커밋을 `git revert`한다. 데이터·공개 계약 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
