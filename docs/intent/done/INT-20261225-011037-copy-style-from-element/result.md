# Result: 다른 요소 스타일 복사
- Intent: [INT-20261225-011037](intent.md) | 완료일: 2026-12-27 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 기준 요소를 골라 `색`·`글자`·`여백`·`테두리·모서리·그림자` 중 다른 값만 현재 선택 요소에 미리보기로 적용한다. 크기·위치·배치·바깥 여백은 가져오지 않는다.
- 묶음별로 끄거나 `가져오기 취소`로 가져오기 전 편집으로 돌아간다. 그 뒤 직접 고친 값은 지우지 않는다. AI는 호출하지 않는다.
- 전송하면 기준 요소의 소스 위치·클래스·토큰(`styleReference`)이 에이전트에 전달된다. 프로젝트 밖 위치는 `null`로 지운다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.1.17 `StyleReference` 계약 |
| `packages/shared/src/schemas/style-reference.ts` | 신규 | 스키마와 길이·개수 상한 |
| `packages/shared/src/schemas/pending-change.ts`·`index.ts` | 수정 | 스타일 항목의 선택 필드 `styleReference` |
| `packages/daemon/src/pipeline/change-pipeline.ts`·`change-store.ts`·`root/project-root-revalidator.ts` | 수정 | 기준 위치를 소스로 변환, 재검증 때 갱신 |
| `packages/daemon/src/isolation/workspace-isolation-filter.ts` | 수정 | 프로젝트 밖 기준 위치를 `null`로 변경(항목은 유지) |
| `packages/daemon/src/runner/prompt-builder.ts`, `packages/mcp-server/src/tools.ts`, `packages/embed/lib/plain-controls/generate-edit-prompt.ts` | 수정 | 클래스·토큰 재사용, 기준 요소 수정 금지 안내 |
| `packages/embed/lib/style-copy/`의 `collect-style-diff.ts`·`reference-pick.ts`·`compose-reference-edits.ts`·`use-style-reference.ts` | 신규 | 값 비교, 고르기와 읽기 대기, 편집 합치기, 화면 상태 |
| `packages/embed/components/StyleReferencePicker.tsx` | 신규 | 시작·취소 버튼과 묶음 선택 |
| `packages/embed/components/EditPanel.tsx`, `packages/embed/embed/InspectorPanel.tsx` | 수정 | 화면 연결, 일반 Pick·이동 모드·범위 변경 때 고르기 종료 |
| `packages/embed/lib/messages/types.ts`·`schemas.ts`·`install-content.ts` | 수정 | 고르기 용도(`purpose`)와 결과 메시지 |
| `packages/embed/lib/edit-store/types.ts`·`reducer.ts`·`provider.tsx`, `packages/embed/lib/diff/baseline.ts` | 수정 | 기준 정보 보관, 직접 고친 속성 기록, 겹치는 속성 정리 |
| `README.md` | 수정 | 5.5에 사용법 추가 |
| 위 모듈의 단위 테스트, `e2e/tests/ui/style-copy.spec.ts` | 신규·수정 | 비교·되돌리기·위치 변환·격리·화면 흐름 확인 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 단위·통합 테스트 | Pass | 이 커밋의 조합에서 shared 427, daemon 872(2건 건너뜀), mcp-server 56, embed 1,434건 통과(cli·vite-plugin은 돌리지 않음) |
| 브라우저 E2E | Pass | 이 커밋의 조합에서 `style-copy` 6건 통과. 회귀 19건은 011028이 포함된 별도 작업 트리에서 재시도 없이 통과 |
| 데몬 응답 지연(`changes.perf`) | Pass, 변경 전후 비교는 미수행 | 부하 중에는 8회 중 4회 실패했다(변경 전 7회는 모두 통과). 이후 같은 별도 작업 트리에서 p99 22.81ms로 기준 50ms 안이었다. 한가한 상태에서 변경 전 값과 비교한 기록은 없다 |
| 전체 `pnpm test`·전체 E2E 한 번에 통과 | 기록 없음 | 이 건의 근거는 위 패키지별 결과와 관련 E2E 25건이다 |
| 번들 | Pass | `inspector.iife.js` 607,521 bytes(+10,449, 처음 추정 3,500), 상한 655,360 |
| 정적 검사 | Pass | typecheck·typecheck:e2e·lint·build 모두 exit 0 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass + 새 세션 재판정 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 1차 FAIL(읽기를 기다리는 중의 Escape), 2차 FAIL 4건을 고쳤다. 수정 3회 뒤 재판정에서 낮은 결함 1건(두 번째 가져오기를 취소하면 첫 기준 정보가 사라짐)이 나와, 사용자 승인으로 1회 더 고쳤다. 마지막 새 세션 재판정에서 새 결함은 0건이다. 그 뒤에는 느린 단위 테스트를 나누기만 했다 |

### 완료 기준(AC) 확인
| AC | 결과 | 확인 방법 |
| :--- | :--- | :--- |
| AC-1·AC-3·AC-6 | 통과 | E2E와 단위 테스트 |
| AC-2·AC-4·AC-7 | 통과 | 단위 테스트 |
| AC-5 | 통과 | E2E(고르는 중과 읽기를 기다리는 중의 Escape, 일반 Pick)와 단위 테스트 |
| AC-8 | 통과 | 보이는 값 복사와 안내는 E2E, 토큰을 비우는 것은 단위 테스트 |
| AC-9 | 통과 | MCP 응답의 토큰과 소스 위치는 E2E, 실행기 프롬프트는 단위 테스트 |
| AC-10·AC-11·AC-12·AC-15 | 통과 | 단위 테스트 |
| AC-13·AC-14 | 통과 | E2E |

## 잔여 리스크 및 후속
- **커밋 조합 재확인(2026-12-27)**: 011028을 뺀 이 커밋과 같은 소스에서 build·typecheck·typecheck:e2e·lint 모두 exit 0, embed 1,434·daemon 872(2건 건너뜀)·shared 427·mcp-server 56건과 `style-copy` E2E 6/6을 재시도 없이 통과했다. 번들 607,521 bytes(+10,449). 회귀 E2E 5종은 011028이 포함된 별도 트리에서만 돌렸다.
- **에이전트의 재사용**: 같은 클래스·토큰을 쓰라는 안내를 에이전트가 따르는지는 보장할 수 없다. 전달 내용까지만 확인했다(spec R-3).
- **터치 환경**: 마우스를 뗄 수 없는 환경은 확인하지 않았다. 안내에 머물 수 있다(spec R-2).
- **두 번 가져온 뒤 취소**: 화면 조작으로는 이 상태를 만들 수 없어, 상태를 직접 만든 단위 테스트로만 확인했다.
- **Raw CSS**: Raw CSS에 적은 속성은 가져온 값보다 우선한다. 화면에 안내한다.
- **순서 변경**: INT-20261225-011028보다 먼저 커밋한다. 위 수치는 그 건이 포함된 트리의 결과다.
- **AC-15의 예정된 예외**: INT-20261225-011032가 들어오면 가져오기를 쓰지 않은 편집에서도, 앞의 `padding`·`margin` 전체 값에 덮인 처음 값 한쪽은 변경으로 남는다. 이 커밋에는 없는 동작이다.
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트와 E2E가 다시 실패할 수 있다.
- **후속 intent 후보**: (해당 사항 없음)
- **롤백**: 커밋을 `git revert`한다. 선택 필드 `styleReference`가 함께 사라진다. 저장 데이터 이전은 필요 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
