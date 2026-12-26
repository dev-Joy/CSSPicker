# Result: 배치 컨트롤과 로컬 배치 해석(flex·grid·gap)
- Intent: [INT-20261225-011031](intent.md) | 완료일: 2026-12-27 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 편집 패널의 `배치` 구역(가로/세로, 9칸 정렬판, 간격, 한 줄 개수)과 `가로로 나란히`·`한 줄에 3개씩`·`간격 10px` 같은 문장으로 AI 없이 배치를 미리 본다.
- 바뀌는 대상(부모 또는 선택 요소 안쪽)과 영향 개수를 보여 준다. 뜻이 애매하면 고르게 하고, 고르기 전에는 적용하지 않는다.
- 부모 변경은 `parentChange`에 CSS 값과 소스 위치로 저장해 에이전트에 전달한다. AI가 만든 부모 변경도 같다. INT-20261224-123630의 D-09·FR-19(선택 요소만 저장)를 부모에 대해 바꾼 것이다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.1.18 `ParentChange`, 부모 위치 판정, 건너뛰기 사유, 재검증 이벤트 |
| `packages/shared/src/schemas/parent-change.ts` | 신규 | 부모 변경 스키마 |
| `packages/shared/src/schemas/pending-change.ts`·`mcp.ts`·`ws-events.ts`, `packages/shared/src/index.ts` | 수정 | 선택 필드 `parentChange`, 최소 1건 계산, `parentResolution` |
| `packages/shared/src/style-preview-safety.ts` | 수정 | 배치 속성 8종은 CSS가 아는 값만 허용 |
| `packages/daemon/src/pipeline/change-pipeline.ts`·`change-store.ts`·`root/project-root-revalidator.ts`·`routes/changes.ts` | 수정 | 부모 위치 변환·검증·재검증 |
| `packages/daemon/src/isolation/workspace-isolation-filter.ts` | 수정 | 부모가 프로젝트 밖이면 항목 제외 |
| `packages/daemon/src/runner/prompt-builder.ts`, `packages/mcp-server/src/tools.ts`, `packages/embed/lib/plain-controls/generate-edit-prompt.ts` | 수정 | 부모 위치·값 전달과 건너뛰기 규칙 |
| `packages/embed/lib/layout/`의 `layout-intent.ts`·`layout-target.ts`·`parse-layout.ts`·`resolve-layout.ts` | 신규 | 배치 의도, 대상 선택, 문장 해석, 선언 계산, 정렬 계산값 이름 되돌리기(`flexSideOf`) |
| `packages/embed/components/LayoutControls.tsx`·`StyleRequestChoices.tsx` | 신규 | 배치 컨트롤, 고르기 버튼 |
| `packages/embed/components/EditPanel.tsx`·`StyleRequestInput.tsx`·`QueueItemRow.tsx`, `packages/embed/embed/InspectorPanel.tsx` | 수정 | 화면 연결, 대상 표시, 큐의 `부모:` 요약 |
| `packages/embed/lib/preview/`의 `inline-style.ts`·`rule.ts`·`controller.ts`, `packages/embed/lib/overlay/selection-highlight.ts` | 수정 | 부모 미리보기와 되돌리기, 스크롤 유지, 대상 강조 |
| `packages/embed/lib/style-request/`의 `dictionary.ts`·`parse-style-request.ts`·`normalize-request.ts`·`rewrite-phrase.ts`·`llm-declarations.ts`·`collect-preview-context.ts`·`use-style-request-preview.ts` | 수정 | 로컬 속성 25종, 배치 구절 해석, 부모 확정, AI에 보내는 정렬 값 교정 |
| `packages/embed/lib/edit-store/`, `packages/embed/lib/diff/`, `packages/embed/lib/messages/`, `packages/embed/lib/main-world/`의 `install.ts`·`edit-context.ts` | 수정 | 부모 위치와 처음 값 수집, 저장·전송 |
| `packages/embed/lib/verify/verify-applied.ts`·`use-applied-verification.ts` | 수정 | 반영 결과를 부모 값까지 비교 |
| `README.md`, `docs/code-asset-index/COMPONENTS.md` | 수정 | 사용법과 자산 목록 |
| 위 모듈의 단위 테스트, `e2e/tests/ui/layout-controls.spec.ts`(신규), `e2e/tests/ui/style-preview-llm.spec.ts` | 신규·수정 | 화면 흐름과 저장 확인, AI 예문 교체 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 검사 | Pass | 별도 작업 트리에서 build·typecheck·typecheck:e2e·lint 모두 exit 0 |
| 단위·통합 테스트 | Pass | 최종본에서 embed 2098건 통과. shared 451, daemon 880(2건 건너뜀), mcp-server 57건은 마지막 수정(embed와 E2E만 변경) 전 결과다. cli·vite-plugin 결과는 받은 기록에 없다 |
| 브라우저 E2E(이 건) | Pass(테스트 정정 뒤) | `layout-controls`와 `style-preview-llm` 18/18 통과. 처음에는 6건이 테스트 요소의 위치와 기대값 문제로 실패해 테스트를 고쳤다 |
| 브라우저 E2E(기존 기능 회귀) | Pass | 회귀 7종 통과(마지막 수정 전 결과) |
| 정렬 계산값 대조 | Pass | 실제 브라우저에서 128가지 조합 일치, 회귀 테스트 5건 추가 |
| 실제 화면 확인 | Pass | 스크롤 유지, 고르기만 했을 때 페이지 불변, 전송 내용, 앞 항목 삭제 4가지, 320px 폭(마지막 수정 전) |
| 문장 해석 재확인 | Pass | 문서를 정리하며 이 건의 파서를 Node로 직접 실행해 §6.5의 말과 실패 문장을 확인했다(화면 적용은 제외) |
| 번들 | Pass, 추정 크게 초과 | `inspector.iife.js` 628,405 bytes, 상한 737,280(720KiB). 번들 절감 커밋의 603,118에서 +25,287로 처음 추정 5,000의 약 5배다 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass + 새 세션 재판정 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 처음 세 번의 2-pass는 1차·2차 모두 FAIL이었다. 수정 3회 뒤 1차는 `PASS_WITH_NOTES`였으나 2차가 FAIL 3건을 찾아 더 고쳤고, 이후 재판정에서 나온 인라인 값 손실, 끝난 항목 되돌리기, 스크롤 튐도 고쳤다. 그 뒤 새 세션 재판정에서 결함은 0건이었다. E2E를 고치다 찾은 정렬 계산값 결함(아래)은 그 수정만 새 세션에서 다시 검토해 `PASS_WITH_NOTES`, 결함 0건이다 |

### 완료 기준(AC) 확인
| AC | 결과 | 확인 방법 |
| :--- | :--- | :--- |
| AC-1·AC-4·AC-7·AC-10·AC-11 | 통과 | 단위 테스트와 `layout-controls` E2E(일부 문장은 단위 테스트만) |
| AC-2·AC-3·AC-5·AC-6·AC-8·AC-9 | 통과 | 단위 테스트. AC-2·AC-3·AC-6·AC-8·AC-9의 문장은 파서 직접 실행으로도 확인 |
| AC-12 | 기준을 고친 뒤 통과 | 단위 테스트와 E2E. `style` 문자열은 브라우저가 정규화할 수 있어 기준을 화면 값과 속성 유무로 바꿨다 |
| AC-13 | 통과 | 부모 위치와 값의 저장·MCP 응답은 E2E와 실제 화면, 헤드리스 프롬프트는 단위 테스트 |
| AC-14 | 통과 | 끄기·켜기, 전송 뒤 유지, 되돌리기는 E2E. 나머지는 단위 테스트와 실제 화면의 앞 항목 삭제 |
| AC-15·AC-16·AC-17 | 통과 | 단위·통합 테스트 |
| AC-18 | 통과 | E2E(정렬판 키보드 조작, 320px), 실제 화면 320px, 번들 628,405 bytes |
| AC-19·AC-20 | 통과 | 단위 테스트. AC-19의 대상 표시와 저장 안내는 `style-preview-llm` E2E로도 확인 |

## 잔여 리스크 및 후속
- **E2E에서 찾아 고친 결함**: Chromium 159는 `flex-start`·`flex-end`의 계산값을 `flow-start`·`flow-end`로 돌려준다. 그래서 현재 값·처음 값 비교와 AI에 보내는 정렬 값이 틀렸다. 계산값을 읽는 3곳에서 원래 이름으로 되돌린다.
- **정렬 이름의 남은 한계**: 반영 결과의 불일치 안내에는 실제 값이 `flow-end`로 보일 수 있다. grid에서 `flex-end`와 `end`는 다른 값으로 비교한다.
- **Pick 시간 미측정**: Pick마다 부모의 작성 값도 읽는다. 늘어난 시간은 재지 않았다(spec R-1).
- **`한 줄에 N개`의 반영 확인**: 소스에 반영됐는지는 자동으로 확인할 수 없다(`확인 불가`).
- **큰 페이지의 속도**: 미리보기 1회가 요소 1.6만 개에서 2ms에서 39ms로 늘었다. 스크롤을 지키려고 모든 요소의 스크롤 위치를 저장하기 때문이다.
- **같은 부모를 바꾼 형제 항목**: 같은 속성을 서로 다르게 바꾸면 앞 항목이 `값 다름`으로 보일 수 있다. 앞 항목의 미리보기를 끈 채 처음 값을 요청하면 `이미 그렇게 되어 있습니다`가 나온다. 앞 항목이 반영된 뒤 Pick 당시 값으로 되돌리면 저장되지 않는 좁은 순서가 있다.
- **다시 고르기**: `가로 가운데`·`세로 가운데`·`둘 다`와 부모·안쪽은 한 번 고르면 그 항목 동안 바꿀 수 없다. 요소를 다시 선택해야 한다.
- **같은 숫자 다시 넣기**: 확정 뒤에도 입력칸에 숫자가 남아, 같은 값은 바로 다시 적용되지 않는다.
- **해석하지 못하는 문장**: `flex로 하고` 단독과 `세로로 쌓고 간격 8px`는 적용 0건이고 실패로 알린다.
- **인라인 값 손실**: `gap: var(--g); row-gap: …`처럼 겹쳐 쓴 인라인은 첫 취소 뒤 원래 문자열을 잃는다. 스크립트로 `var()` 단축 속성의 한쪽만 덮은 인라인도 해제 뒤 잃을 수 있다(뒤의 것은 기존 동작).
- **처음 값 읽기**: flex로 확정한 부모의 inline 자식은 처음 `display`가 `block`으로 읽힌다. 전송하는 `beforeComputed`에 앞 항목의 미리보기 값이 실릴 수 있다(뒤의 것은 기존 동작).
- **페이지 이벤트**: 미리보기 중 Pick하면 페이지에서 `transitioncancel` 이벤트가 날 수 있다.
- **안쪽 배치와 `@media`**: 지금 걸리지 않은 `@media`의 값이 있으면 안쪽 배치의 처음 값 비교가 정확하지 않을 수 있다.
- **데몬의 값 검사**: 데몬만으로는 잘못된 `calc`·`clamp` 일부가 통과한다. embed에서는 브라우저의 `CSS.supports`가 거른다.
- **`이 요소만` 범위(기존 동작)**: 컴포넌트의 뿌리가 아닌 요소를 고르면 그 요소가 아니라 뿌리가 바뀐다. 배치에서는 더 눈에 띈다.
- **INT-20261225-011032 이후**: 처음 값 비교(`collectChanges`)를 함께 쓴다. 그 건부터 앞의 `padding`·`margin` 전체 값에 덮인 한쪽 여백은 처음 값으로 되돌려도 변경으로 남는다. 이 건의 `gap` 정리 규칙은 그대로다.
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트와 E2E가 다시 실패할 수 있다.
- **후속 intent 후보**: `세로로 쌓고 간격 8px`처럼 이어 쓴 문장의 해석, 고른 대상과 축을 다시 고르는 방법
- **롤백**: 커밋을 `git revert`한다. 데이터 이전은 없다. CORE spec과 `packages/shared`도 함께 되돌리고 데몬을 다시 시작해야 한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
