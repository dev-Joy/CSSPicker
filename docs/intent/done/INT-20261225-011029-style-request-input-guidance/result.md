# Result: 스타일 요청 입력란 안내·실패 문구 개선
- Intent: [INT-20261225-011029](intent.md) | 완료일: 2026-12-26 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 입력란에 여러 개를 적는 예시와 쉼표 안내를 항상 보인다.
- 실패한 구절은 이유별로 묶고, 고쳐 쓰는 예시를 이유마다 한 번 보인다. 예시는 파서 테스트로 고정했다.
- 안전 거부가 아닌 실패가 있으면 전송할 때 문장이 에이전트에 전달된다고 알린다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/style-request/style-request-guides.ts` | 신규 | placeholder와 이유별 안내 문구(화면과 테스트가 함께 쓰는 상수) |
| `packages/embed/components/StyleRequestInput.tsx` | 수정 | 쉼표 안내 위치, 실패 묶음, 전달 안내 |
| `README.md` | 수정 | 5.5의 실패 안내 설명 |
| `packages/embed/lib/style-request/parse-style-request.test.ts` | 수정 | 화면 예시가 실패 0건인지 확인 |
| `packages/embed/components/StyleRequestInput.test.tsx`·`EditPanel.test.tsx`, `packages/embed/embed/InspectorPanel.test.tsx`·`style-preview-flow.test.tsx` | 수정 | 새 문구, 묶음, 안내 유지·교체 테스트 |
| `e2e/tests/ui/style-preview-llm.spec.ts` | 수정 | 320px 확인에 긴 실패 구절 추가 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 검사 | Pass | 5건(011027·011030·011029·011035·011036)을 합친 트리에서 타입 검사·`typecheck:e2e`·린트·문서 린트 exit 0 |
| 단위·통합 테스트(패키지별 순차) | Pass | 같은 트리에서 shared 418, daemon 862(2건 건너뜀), embed 1348, mcp-server 55, csspicker 298건, 모두 exit 0. vite-plugin은 순차 실행 기록이 없다 |
| 전체 `pnpm test` 한 번에 통과 | 미확보 | 부하 중 실행에서 테스트 워커 미기동, daemon p99 69ms 초과로 실패했다. 한 번에 모두 통과한 기록은 없다 |
| 관련 E2E(ui-shadcn 9개 파일) | Pass(1건은 재시도) | 36건 통과. `style-preview-llm`의 320px 1건은 데몬 기동 시간 초과로 실패한 뒤 재시도에서 통과했다(원인 미확인) |
| 전체 E2E(`pnpm test:e2e`) | 미수행(사유: 관련 spec만 실행) | ui-shadcn 밖의 프로젝트는 이 변경으로 돌리지 않았다 |
| 스크린리더 실제 낭독 | 미수행(사유: 자동 확인 불가) | `aria-describedby`와 `aria-live` 구조, 화면 변경 횟수만 테스트로 확인 |
| 번들 | Pass | `inspector.iife.js` 596,706 bytes(5건 합계, 착수 전 574,407에서 +22,299). 이 건만의 증가량은 최종 빌드에서 따로 재지 않았다 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①·③ 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | 새 세션 재판정 1회 PASS_WITH_NOTES(비차단) | 오케스트레이터가 받은 최종 판정. 노트 원문은 따로 보관하지 않았다 |

### 완료 기준(AC) 확인
| AC | 결과 | 확인 방법 |
| :--- | :--- | :--- |
| AC-1·AC-3·AC-4·AC-5·AC-6·AC-9·AC-11 | 통과 | 컴포넌트 단위 테스트. AC-11의 안내와 전달 문구는 실제 화면에서도 확인 |
| AC-2 | 통과 | 파서 단위 테스트(placeholder와 이유별 예시 전부) |
| AC-7·AC-8 | 통과 | `style-preview-flow` 단위 테스트 |
| AC-10 | 통과(재시도) | 실제 화면 2건에서 넘침 0. E2E 320px 1건은 데몬 기동 시간 초과로 한 번 실패한 뒤 재시도에서 통과 |

## 잔여 리스크 및 후속
- **안전 거부 문장도 전달됨**: 안전 거부만 있을 때는 전달 안내를 보이지 않지만, 문장은 전송하면 에이전트에 간다. README 5.5에 적혀 있다(spec §10 결정).
- **안전 거부 안내의 한계**: `position: fixed`처럼 따옴표가 원인이 아닌 경우에도 같은 안내가 나온다(spec §7).
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트와 E2E가 다시 실패할 수 있다.
- **후속 intent 후보**: (해당 사항 없음)
- **롤백**: 커밋을 `git revert`한다. 데이터·공개 계약 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
