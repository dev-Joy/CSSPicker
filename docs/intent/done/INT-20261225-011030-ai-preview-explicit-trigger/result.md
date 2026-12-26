# Result: AI 미리보기를 사용자가 요청할 때만 호출
- Intent: [INT-20261225-011030](intent.md) | 완료일: 2026-12-26 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 입력 멈춤·Enter·`미리보기 적용`은 로컬 해석만 한다. AI는 `AI로 미리보기` 버튼을 눌렀을 때만 호출한다.
- 버튼을 누르기 전에 보낼 회사와 요금 가능성을 알린다. 같은 문장을 다시 눌러도 추가로 호출하지 않는다.
- INT-20261224-123630의 D-04와 그 spec의 FR-11·AC-3 중 자동 실행 부분을 번복했다. 완료된 문서는 고치지 않았다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/embed/lib/style-request/use-style-request-preview.ts` | 수정 | 로컬 실행과 AI 실행 분리, `requestAi`, 안내용 설정 조회, 중복 호출 방지 |
| `packages/embed/lib/style-request/parse-style-request.ts` | 수정 | `StyleRequestLlmState` phase에 `available` 추가 |
| `packages/embed/components/StyleRequestInput.tsx` | 수정 | `AI로 미리보기` 버튼과 안내 문구 |
| `packages/embed/components/EditPanel.tsx`, `packages/embed/embed/InspectorPanel.tsx` | 수정 | 콜백 전달 |
| `README.md` | 수정 | 5.5·5.6의 호출 조건·비용·수동 확인 절차를 버튼 기준으로 변경 |
| `packages/embed/components/StyleRequestInput.test.tsx`, `packages/embed/embed/InspectorPanel.test.tsx`, `packages/embed/embed/style-preview-flow.test.tsx` | 수정 | 자동 호출 전제를 버튼 클릭으로 바꾸고 호출 0건·중복 방지 테스트 추가 |
| `e2e/tests/ui/style-preview-llm.spec.ts` | 수정 | 버튼 클릭으로 변경, 5초 대기 0건·키보드·320px 확인 추가 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 검사 | Pass | 5건(011027·011030·011029·011035·011036)을 합친 트리에서 타입 검사·`typecheck:e2e`·린트·문서 린트 exit 0 |
| 단위·통합 테스트(패키지별 순차) | Pass | 같은 트리에서 shared 418, daemon 862(2건 건너뜀), embed 1348, mcp-server 55, csspicker 298건, 모두 exit 0. vite-plugin은 순차 실행 기록이 없다 |
| 전체 `pnpm test` 한 번에 통과 | 미확보 | 부하 중 실행에서 테스트 워커 미기동, daemon p99 69ms 초과로 실패했다. 한 번에 모두 통과한 기록은 없다 |
| 관련 E2E(ui-shadcn 9개 파일) | Pass(1건은 재시도) | 36건 통과. `style-preview-llm`의 320px 1건은 데몬 기동 시간 초과로 실패한 뒤 재시도에서 통과했다(원인 미확인) |
| 전체 E2E(`pnpm test:e2e`) | 미수행(사유: 관련 spec만 실행) | ui-shadcn 밖의 프로젝트는 이 변경으로 돌리지 않았다 |
| 번들 | Pass | `inspector.iife.js` 596,706 bytes(5건 합계, 착수 전 574,407에서 +22,299). 이 건만의 증가량은 최종 빌드에서 따로 재지 않았다 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ①·③ 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | 새 세션 재판정 1회 PASS_WITH_NOTES(비차단) | 오케스트레이터가 받은 최종 판정. 노트 원문은 따로 보관하지 않았다 |

### 완료 기준(AC) 확인
| AC | 결과 | 확인 방법 |
| :--- | :--- | :--- |
| AC-1 | 통과 | E2E에서 5초를 기다려도 생성 요청 0건, 안내 유지 |
| AC-2 | 통과 | E2E에서 Tab 이동 뒤 Enter·Space로 실행 |
| AC-3 | 통과 | E2E와 단위 테스트(여러 번 멈춤, 한글 조합 중) |
| AC-4·AC-5·AC-6·AC-7 | 통과 | 단위 테스트. 로컬만으로 끝나는 입력과 생성 중 재입력은 E2E로도 확인 |
| AC-8 | 통과 | E2E(키 미등록 → 등록 뒤 재기동 없이 동작)와 단위 테스트 |
| AC-9 | 통과 | 단위 테스트(실패해도 로컬 결과와 버튼 유지) |
| AC-10 | 통과(재시도) | E2E 첫 실행은 데몬 기동 시간 초과로 실패, 재시도에서 통과 |
| AC-11 README | 통과 | `README.md` 5.5·5.6을 직접 읽어 확인. 입력 멈춤·Enter가 AI를 호출한다는 설명이 없고, 수동 확인 절차는 `AI로 미리보기`를 누르라고 한다 |

## 잔여 리스크 및 후속
- **실제 회사 호출 미확인**: 자동 테스트는 가짜 서버만 쓴다. Anthropic·Google·OpenAI의 실제 호출은 확인하지 않았다.
- **다른 루프백 페이지의 호출**: 다른 페이지의 스크립트가 API를 직접 부르는 비용 위험은 이 변경으로 줄지 않는다(README에 기재).
- **한 번 더 누르기**: 기존 사용자는 AI 결과를 보려면 버튼을 눌러야 한다. 사용자가 확인한 변경이다.
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트와 E2E가 다시 실패할 수 있다.
- **후속 intent 후보**: (해당 사항 없음)
- **롤백**: 커밋을 `git revert`한다. 데이터·공개 계약 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
