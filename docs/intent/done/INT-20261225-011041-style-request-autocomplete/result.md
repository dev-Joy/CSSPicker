# Result: 스타일 요청 입력 자동완성
- Intent: [INT-20261225-011041](intent.md) | 완료일: 2026-12-27 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 입력하는 동안 바로 해석되는 표현을 최대 5개 추천한다. 추천 27개는 모두 파서 테스트로 실패 0건을 보장한다.
- ↓·↑와 Enter 또는 클릭으로 마지막 구절에 넣고 로컬 미리보기를 1회 실행한다. AI는 부르지 않는다. 고르지 않은 Enter는 전과 같다.
- 추천을 넣은 뒤 Ctrl+Z 한 번으로 이전 문장으로 돌아간다. 실제 한글 입력기로는 확인하지 못했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/style-request/suggestions.ts` | 신규 | 추천 27개, 자모로 풀어 찾는 `suggestionsFor`, 마지막 구절에 넣는 `acceptSuggestion` |
| `packages/embed/lib/style-request/replace-textarea-text.ts` | 신규 | 실행 취소 기록을 지키며 입력란의 글자를 바꾸는 `replaceTextareaText` |
| `packages/embed/components/StyleRequestInput.tsx` | 수정 | 추천 목록, 키·조합 처리, 닫는 시점, 스크린리더 안내 |
| `packages/embed/components/EditPanel.tsx` | 수정 | 요소가 바뀌면 입력란을 새로 만드는 `key` |
| `README.md`, `docs/code-asset-index/COMPONENTS.md` | 수정 | 사용법 한 문장, 새 함수 3개 |
| 위 모듈의 단위 테스트, `e2e/tests/ui/style-request-autocomplete.spec.ts`(신규) | 신규·수정 | 찾기·키·조합·실행 취소·320px 확인 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 단위 테스트 | Pass | 수정한 최종본(별도 작업 트리)에서 embed 2380건 통과 |
| 브라우저 E2E | Pass | 최종본에서 관련 49건이 재시도 없이 통과(`style-request-autocomplete` 7, `style-request` 1, `style-request-levels` 7, `panel-keyboard` 11, `panel-narrow` 5, `layout-controls` 7, `style-preview-llm` 11) |
| 실제 화면 확인 | Pass | 위치 표시줄을 4번 눌러도 `배치` 구역은 1개다. 추천 뒤 Ctrl+Z 1회로 이전 문장과 미리보기가 돌아오고 다시 실행도 된다. 목록이 열린 채 고르기·배치·전송 버튼이 한 번에 동작한다 |
| 정적 검사 | Pass | 최종본에서 build·typecheck·typecheck:e2e·lint 모두 exit 0 |
| 실제 한글 입력기 | 미확인 | 조합 중 ↓·Enter·클릭과 넣은 뒤 Ctrl+Z를 실제 입력기로 해 보지 못했다. E2E는 브라우저의 조합 명령으로 흉내 냈다 |
| 스크린리더 낭독, Chromium 외 브라우저 | 미확인 | 역할·속성과 안내 문구는 단위 테스트로만 확인했다 |
| 번들 | Pass | 최종본 `inspector.iife.js` 643,157 bytes(+3,730, 처음 추정 2,900), 상한 737,280(720KiB) |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(변경 파일 3개 초과)·③(FR 8건·AC 14건) 미충족 / 방식: 1-pass + 새 세션 재판정 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 첫 판정은 FAIL 1건이었다(`EditPanel`의 `key`가 겹쳐 요소를 바꿀 때 배치 영역이 쌓임). 검증에서 추천 뒤 Ctrl+Z가 문장을 섞는 결함 1건을 더 찾았다. 둘 다 고친 뒤 새 세션 재판정에서 결함은 0건이다 |

### 완료 기준(AC) 확인
| AC | 결과 | 확인 방법 |
| :--- | :--- | :--- |
| AC-1·AC-9·AC-10·AC-11 | 통과 | 단위 테스트 |
| AC-2·AC-3·AC-6 | 통과 | 단위 테스트와 E2E |
| AC-4·AC-8 | 통과 | 단위 테스트와 E2E |
| AC-5 | 통과, 실제 입력기는 미확인 | 단위 테스트와 E2E(브라우저 조합 명령으로 흉내) |
| AC-7 | 통과 | 단위 테스트 |
| AC-12 | 역할·속성은 통과, 실제 낭독은 미확인 | 단위 테스트 |
| AC-13 | 통과 | E2E(320px, 목록이 열린 채 버튼 클릭) |
| AC-14 | 통과 | 단위 테스트 |

## 잔여 리스크 및 후속
- **실제 한글 입력기**: `글자`를 친 직후의 ↓·Enter·클릭과 Ctrl+Z를 확인하지 못했다. 직접 해 볼 항목이다(plan 7단계).
- **Chromium 외 브라우저**: 확인하지 않았다. 실행 취소를 지키는 넣기는 폐기 예정인 `execCommand`를 쓴다. 쓸 수 없으면 값을 직접 바꾸므로 Ctrl+Z가 이전 문장으로 돌아가지 않을 수 있다.
- **`execCommand`가 예외를 던지는 문서**: XHTML 같은 문서에서는 추천을 한 번 넣은 뒤 추천이 멈출 수 있다.
- **목록이 남는 경우**: 끌어서 선택하거나 우클릭 메뉴로 모두 선택하면 목록이 남을 수 있다.
- **추천 순서**: 실제 사용 기록에 근거하지 않는다.
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트와 E2E가 다시 실패할 수 있다.
- **후속 intent 후보**: (해당 사항 없음)
- **롤백**: 커밋을 `git revert`한다. 데이터·공개 계약 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
