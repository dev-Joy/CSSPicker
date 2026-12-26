# Result: 자주 쓰는 CSS 추가와 정도 선택 버튼
- Intent: [INT-20261225-011032](intent.md) | 완료일: 2026-12-27 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 줄간격·자간·밑줄·한쪽 여백·최대 너비·말줄임·스크롤을 AI 없이 해석한다. 로컬 속성은 25종에서 42종이 됐다.
- `그림자 넣어줘`·`여백 넓게`·`위쪽 여백 10px`·`사진 안 찌그러지게`·`그라데이션 배경`처럼 값이 정해지지 않은 말은 버튼으로 고르게 하고, 고르기 전에는 적용하지 않는다. `둥글게`는 8px을 적용하고 버튼도 보여 준다.
- AI 허용 목록은 넓히지 않았다. 목록에 없는 5종은 embed에서만 정해진 값으로 쓴다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/style-request/parse-common.ts` | 신규 | 밑줄·말줄임·스크롤·그림자·이미지 맞춤·여백·그라데이션 구절 해석 |
| `packages/embed/lib/style-request/style-choice.ts` | 신규 | 고를 것과 답의 형식, 정도 값, 답이 모이면 선언 생성 |
| `packages/embed/lib/style-request/dictionary.ts` | 수정 | 속성 17종 추가, 로컬 전용 5종과 값 검사 `isAllowedLocalValue` |
| `packages/embed/lib/style-request/parse-style-request.ts`·`normalize-request.ts` | 수정 | 새 값 해석, `choices` 반환, 여백 방향을 지키는 바꿔 말하기 |
| `packages/embed/lib/style-request/use-style-request-preview.ts` | 수정 | 고른 값을 같은 미리보기에 합침 |
| `packages/embed/components/StyleRequestChoices.tsx`·`StyleRequestInput.tsx`·`EditPanel.tsx` | 수정 | 고르기 버튼 `StyleLevelChoices`와 안내 |
| `packages/embed/lib/preview/inline-style.ts`, `packages/embed/lib/messages/types.ts`·`schemas.ts` | 수정 | 적용 단계의 값 검사, 이미지 여부와 넘침 여부 회신 |
| `packages/embed/lib/diff/baseline.ts` | 수정 | 전체 여백 뒤의 한쪽 여백은 처음 값과 같아도 남김 |
| `packages/embed/lib/testing/style-request-corpus.ts` | 수정 | 고르기 문장 `CHOICE_REQUESTS`와 새로 해석되는 문장의 기대값 |
| `README.md`, `docs/code-asset-index/COMPONENTS.md` | 수정 | 사용법과 자산 목록 |
| 위 모듈의 단위 테스트, `e2e/tests/ui/style-request-levels.spec.ts`(신규) | 신규·수정 | 해석·고르기·적용·전송 확인 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 검사 | Pass | INT-20261225-011031 최종판 위의 최종본에서 build·typecheck·typecheck:e2e·lint 모두 exit 0 |
| 단위 테스트 | Pass | 최종본에서 embed 2314건 통과. csspicker(cli) 298, vite-plugin 10건은 011031 최종판 위로 옮기기 전 결과다. 이 건은 shared·daemon·mcp-server 코드를 바꾸지 않았다 |
| 브라우저 E2E(이 건과 앞 건) | Pass(테스트 정정 뒤) | 최종본에서 25건 통과(`style-request-levels` 7, `layout-controls` 7, `style-preview-llm` 11). 처음에는 `style-request-levels` 2건이 테스트 요소를 `main` 안에 넣은 탓에 실패해 `body`로 옮겼다 |
| 브라우저 E2E(기존 기능 회귀) | Pass | `style-request`·`edit-plain-controls`·`panel-narrow`·`unparsed-log`·`cli-proxy`·`token-batch` 통과 |
| 실제 화면 확인 | Pass | 정도 버튼 12종의 미리보기·확정·전송 값 일치, 그라데이션 미선택 표시, 패딩 정정과 20px 기준선, 320px 폭, 콘솔 오류 0건 |
| 문장 해석 재확인 | Pass | 문서를 정리하며 이 건의 파서를 Node로 직접 실행해 §8의 문장과 한계 문장을 확인했다(화면 적용은 제외) |
| 측정 조건 | 참고 | 기존 기능 회귀 E2E 6종과 실제 화면 확인은 011031 최종판 위로 옮기기 전 결과다. 옮긴 뒤 이 건의 제품 코드는 바뀌지 않았다 |
| 번들 | Pass, 추정 초과 | 최종본의 `inspector.iife.js` 639,427 bytes, 상한 737,280(720KiB). 011031의 628,405에서 +11,022로 처음 추정 3,500의 약 3배다 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①(파일 3개 초과)·③(FR+AC 3건 초과) 미충족 / 방식: 1-pass + 새 세션 재판정 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 첫 판정은 FAIL 3건이었고, 고친 뒤의 재판정도 FAIL이라 더 고쳤다. 마지막 새 세션 재판정에서 결함은 0건이다 |

### 완료 기준(AC) 확인
| AC | 결과 | 확인 방법 |
| :--- | :--- | :--- |
| AC-1·AC-2·AC-3·AC-6·AC-14 | 통과 | 단위 테스트와 파서 직접 실행 |
| AC-4·AC-5·AC-7·AC-9·AC-12 | 통과 | 단위 테스트와 `style-request-levels` E2E |
| AC-8 | 통과 | 단위 테스트와 파서 직접 실행 |
| AC-10·AC-11 | 통과 | 단위 테스트와 `style-request-levels` E2E(테스트 요소 위치를 고친 뒤) |
| AC-13·AC-15 | 통과 | 단위 테스트. 공유 AI 허용 목록과 거부 단언은 바뀌지 않았다 |
| AC-16 | 통과 | 번들 639,427 bytes(상한 737,280). AI 자동 호출 0건은 단위 테스트 |

## 잔여 리스크 및 후속
- **아직 해석하지 못하는 문장**: `그림자 넣고 배경 빨강`, `밑줄 빼고 굵게`, `패딩 위쪽 5px 아래쪽 10px`, `줄간격 1.5배`, `카드에 그림자 넣어줘`는 적용 0건이고 안내만 나온다.
- **정도 버튼과 뒤의 전체 값**: `위쪽 패딩 넓게, 패딩 20px`은 뒤에 말한 전체 값이 이겨, 위쪽 정도를 골라도 20px이다(spec FR-3).
- **모순된 그라데이션 방향**: `위에서 위로`처럼 앞뒤가 맞지 않는 방향은 `to bottom`(위아래)으로 읽는다.
- **INT-20261225-011037 AC-15의 예외**: 앞의 `padding`·`margin` 전체 값에 덮인 한쪽 여백은 처음 값으로 되돌려도 변경으로 남는다. 빼면 그쪽도 전체 값이 되기 때문이다. 스타일 가져오기를 쓰지 않은 편집도 같다. 그 건의 단위 테스트 기대값에 `padding-top`을 더했다.
- **INT-20261225-011031과의 관계**: 처음 값 비교(`collectChanges`)를 함께 쓴다. 그 건의 `gap` 정리 규칙은 바꾸지 않았다. 그 건에서 실패로 두던 `글자 간격 2px`는 이제 자간으로 해석한다.
- **정도 값**: 정해진 값이라 페이지 디자인과 맞지 않을 수 있다. 버튼에 실제 값을 보여 준다(spec R-1).
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트와 E2E가 다시 실패할 수 있다.
- **후속 intent 후보**: `그림자 넣고 배경 빨강`·`카드에 그림자 넣어줘`처럼 이어 쓰거나 대상을 말한 문장의 해석
- **롤백**: 커밋을 `git revert`한다. 데이터·공개 계약 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
