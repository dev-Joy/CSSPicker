# Result: 테두리·상대 크기 요청이 잘못 적용되는 문제 수정
- Intent: [INT-20261225-011027](intent.md) | 완료일: 2026-12-26 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 테두리는 말한 값(색·두께·모양)만 바꾼다. 두께·모양·색을 모두 말하면 전처럼 `border`로 적용한다.
- `글자 2px 크게`처럼 숫자에 크기 표현이 붙은 말은 일부만 적용하지 않고 실패로 안내한다.
- 테두리가 보이지 않는 요소에는 일부 값만 말한 테두리를 적용·저장하지 않고 안내한다. 1차 177문장의 잘못 적용은 4건에서 0건이 됐다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/style-request/parse-style-request.ts` | 수정 | 한 구절에서 선언 여러 개를 내는 구조, 테두리 값 나누기, 숫자+크기 표현 실패 처리 |
| `packages/embed/lib/preview/inline-style.ts` | 수정 | 테두리 보임 판정과 `skippedProperties` |
| `packages/embed/lib/messages/types.ts`·`schemas.ts`·`install-content.ts` | 수정 | 건너뛴 속성을 훅까지 전달 |
| `packages/embed/lib/style-request/use-style-request-preview.ts` | 수정 | 건너뛴 선언을 확정에서 빼고 `no-border` 실패로 표시 |
| `packages/embed/components/StyleRequestInput.tsx` | 수정 | `no-border` 안내 문구 |
| 위 모듈의 테스트 5개와 `packages/embed/embed/style-preview-flow.test.tsx` | 수정 | 새 테스트만 추가(기존 줄 삭제·변경 0줄) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 검사 | Pass | 5건(011027·011030·011029·011035·011036)을 합친 트리에서 타입 검사·`typecheck:e2e`·린트·문서 린트 exit 0 |
| 단위·통합 테스트(패키지별 순차) | Pass | 같은 트리에서 shared 418, daemon 862(2건 건너뜀), embed 1348, mcp-server 55, csspicker 298건, 모두 exit 0. vite-plugin은 순차 실행 기록이 없다 |
| 전체 `pnpm test` 한 번에 통과 | 미확보 | 부하 중 실행에서 테스트 워커 미기동, daemon p99 69ms 초과로 실패했다. 한 번에 모두 통과한 기록은 없다 |
| 관련 E2E(ui-shadcn 9개 파일) | Pass(1건은 재시도) | 36건 통과. `style-preview-llm`의 320px 1건은 데몬 기동 시간 초과로 실패한 뒤 재시도에서 통과했다(원인 미확인) |
| 전체 E2E(`pnpm test:e2e`) | 미수행(사유: 관련 spec만 실행) | ui-shadcn 밖의 프로젝트는 이 변경으로 돌리지 않았다 |
| 실화면(Chromium) | Pass(1건은 확인 스크립트 오류로 재실행) | 테두리 없음·위쪽만·아래쪽만 3건은 1회에 통과. 전체 테두리 1건은 전송 건수를 1건으로 잘못 기대해 2회 실패했고, 기대값을 고친 3회째에 통과. 제품 코드는 고치지 않았다 |
| 번들 | Pass | `inspector.iife.js` 596,706 bytes(5건 합계, 착수 전 574,407에서 +22,299). 이 건만의 증가량은 최종 빌드에서 따로 재지 않았다 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①·③ 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | 1-pass PASS_WITH_NOTES(비차단) | 오케스트레이터가 받은 최종 판정. 노트 원문은 따로 보관하지 않았다 |

### 완료 기준(AC) 확인
| AC | 결과 | 확인 방법 |
| :--- | :--- | :--- |
| AC-1·AC-2·AC-3 | 통과 | 파서·적용 단위 테스트, 실제 Chromium 화면 |
| AC-4 | 통과 | 실제 화면에서 `2개 속성` 표시, 전송된 변경 2건(`border-width: 1px`, `border-color: gray`) 확인 |
| AC-5·AC-6·AC-7·AC-8·AC-9 | 통과 | 단위 테스트와 실제 화면 |
| AC-10 | 통과 | 실제 화면(위쪽만·아래쪽만 테두리) |
| AC-11 기존 테스트 무수정 | 통과 | 이 건의 패치에서 기존 테스트 파일 6개의 삭제·변경 줄이 0줄이다. 추가된 줄만 있다 |
| AC-11 177문장 잘못 적용 4 → 0 | 통과 | 변경 전후 파서로 177문장을 돌려 비교. 잘못 적용되던 테두리 4문장만 바뀌고 나머지 출력은 같다 |

## 잔여 리스크 및 후속
- **두께 전환 효과**: 테두리 두께에 전환 효과가 걸린 요소는 중간 두께를 읽을 수 있다(spec §7).
- **뜻이 분명한 문장도 실패**: `글자 20px 더 굵게`, `글자 굵기 700 크게`는 전체 실패다(spec §7에서 정한 동작).
- **범위 밖 오적용**: `배경 파란색 크게`는 여전히 글자 크기를 바꾼다. INT-20261225-011028에서 막는다.
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트와 E2E가 다시 실패할 수 있다.
- **후속 intent 후보**: (해당 사항 없음)
- **롤백**: 커밋을 `git revert`한다. 데이터·공개 계약 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
