# Result: 상태·화면 크기·위치 요청 처리
- Intent: [INT-20261225-011034](intent.md) | 완료일: 2026-12-29 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `마우스 올리면 배경 파란색`처럼 상태를 말한 요청을 AI 없이 해석해 그 상태에서만 미리보고, 상태마다 항목을 나눠 저장한다. `부드럽게 바뀌게`는 기존 전환을 남기고 더한다.
- `모바일에서는 세로로`, `위에 고정해줘`, `다른 거에 가려져`는 미리보지 않고 조건과 결과를 구조화해 에이전트에 전달한다.
- 실행기 프롬프트·편집 프롬프트에 빠져 있던 상태 정보를 넣고, MCP 설명에 상태 해석 규칙을 더했다.

### 처음 명세보다 좁아진 점
- 상태를 붙인 배치(`마우스 올리면 세로로`)는 부모와 선택 요소 안쪽 모두 적용 0건이고 안내만 한다.
- 기본이 아닌 상태의 항목에는 화면 크기·위치 요청을 저장하지 않는다.
- 화면 크기 조건 뒤의 `이것만 오른쪽 끝`은 적용 0건이다.
- 확정한 화면 크기·위치 요청은 항목 상태를 바꾸면 안내 없이 지워진다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/shared/src/schemas/structured-request.ts` | 신규 | `structuredRequests`·`structuredParent` 스키마와 짝 규칙 |
| `packages/shared/src/schemas/pending-change.ts`·`mcp.ts`, `packages/shared/src/constants.ts`·`index.ts` | 수정 | 선택 필드 2개와 상한(요청 8개, 선언 16개) |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | 공유 계약 §6.1.19와 반영 규칙 |
| `packages/daemon/src/runner/prompt-builder.ts`, `packages/mcp-server/src/tools.ts` | 수정 | 상태·구조화 요청 전달과 고정 규칙 |
| `packages/daemon/src/pipeline/change-pipeline.ts`·`isolation/workspace-isolation-filter.ts`·`root/project-root-revalidator.ts`·`change-store.ts`·`routes/changes.ts` | 수정 | `structuredParent`의 위치 해석·격리·재검증 |
| `packages/embed/lib/style-request/`의 `state-phrases.ts`·`condition-phrases.ts`·`parse-scoped-request.ts`·`structured-requests.ts`·`loggable-text.ts` | 신규 | 상태·화면 크기·위치 문장 해석, 전환 합치기, 저장할 요청 만들기 |
| `packages/embed/lib/edit-store/state-items.ts` | 신규 | 확정한 값을 상태별 항목으로 나누기 |
| `packages/embed/lib/edit-store/`의 `confirmed-patch.ts`·`selectors.ts`·`reducer.ts`·`types.ts`·`provider.tsx` | 수정 | 다른 항목에 저장한 배치 모으기, 구조화 요청 보관과 정리 |
| `packages/embed/lib/style-request/use-style-request-preview.ts`·`parse-style-request.ts`·`style-choice.ts`·`style-request-guides.ts`·`use-unparsed-log.ts` | 수정 | 항목 상태에 맞춘 해석, 다시 해석하기, 고르기 |
| `packages/embed/lib/preview/`의 `inline-style.ts`·`controller.ts`·`engine.ts`·`rule.ts` | 수정 | 상태 규칙 미리보기, 조건부 배치 계산, 페이지 스타일 복원 |
| `packages/embed/lib/messages/types.ts`·`schemas.ts`·`install-content.ts`, `packages/embed/lib/layout/resolve-layout.ts` | 수정 | 내부 메시지 필드와 조건부 배치 계산 |
| `packages/embed/lib/plain-controls/generate-edit-prompt.ts` | 수정 | 상태 문구와 구조화 요청 설명 |
| `packages/embed/embed/InspectorPanel.tsx`, `packages/embed/components/`의 `EditPanel.tsx`·`QueueItemRow.tsx`·`StyleRequestChoices.tsx`·`StyleRequestInput.tsx` | 수정 | 상태별 항목 생성, 고르기와 안내 |
| `README.md`, `docs/code-asset-index/COMPONENTS.md` | 수정 | 사용법과 자산 목록 |
| 위 모듈의 단위 테스트, `packages/embed/embed/`의 `state-request.test.tsx`·`state-transition.test.tsx`·`saved-layout-steps.test.tsx`, `e2e/tests/ui/state-request.spec.ts` | 신규·수정 | 상태 전환과 저장된 배치의 표 기반 테스트, 실제 브라우저 확인 |

## 검증 결과
최종 코드는 별도 작업 트리의 `48de462`이며, 본 트리의 해당 파일과 내용이 같다.

| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 명세·계획([spec.md](spec.md), [plan.md](plan.md))과 수정 중 재설계 |
| 정적 분석·린트 | Pass | `48de462`에서 build·typecheck·typecheck:e2e·lint·lint:invariants exit 0. `lint:docs`는 `eb28dc1`에서 exit 0이며 그 뒤 문서 변경에는 다시 돌리지 않았다 |
| 단위·통합 테스트 | Pass | embed 3,150건(`48de462`, 한 번에 통과). shared 478, daemon 895(건너뜀 2), mcp-server 59, cli 298, vite-plugin 10은 `7375971`에서 통과했고 그 뒤 해당 코드 변경은 없다 |
| 브라우저 E2E | Pass | `48de462`에서 166/166 |
| 실제 Chromium 확인 | Pass | AC-25 5건과 대조군, 직접 CSS `flex-flow`, 상태 미리보기의 올리기·누르기·포커스와 취소 복원, 테두리 유지. 콘솔 오류 0건 |
| 번들 | Pass, 목표 초과 | `inspector.iife.js` 694,678 bytes, 상한 737,280(720KiB). 011033 뒤의 661,357에서 +33,321로 건별 목표 9,500을 넘었다 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 순방향: `7375971`에서 FR 22/22·당시 AC 24/24, `eb28dc1`에서 그 뒤 바뀐 항목 `PASS_WITH_NOTES`(결함 0). 반증: `48de462`에서 `PASS_WITH_NOTES`(신규 결함 0, Chromium 비교 1,320건·패널 50건) |

- **순방향 검증의 범위**: 마지막 수정(`48de462`, 제품 코드는 `confirmed-patch.ts` 한 파일)은 반증 재확인으로만 봤다. 이 부분만 따로 순방향 검증을 하지는 않았다.
- **수정 횟수**: 7회로 합산 상한 3회를 넘었다. 결함이 없을 때까지 계속하라는 사용자 지시로 해석해 진행했다.

### 완료 기준(AC) 확인
| AC | 결과 | 확인 방법 |
| :--- | :--- | :--- |
| AC-1~AC-24 | 통과 | `7375971`의 순방향 검증 24/24. 이후 전체 단위 테스트와 E2E도 통과 |
| AC-25 | 통과 | 표 기반 단위 테스트와 실제 Chromium 5건 |
| AC-26 | 통과, 일부는 임시 확인 | 정식 회귀 테스트는 조건부 문장 1건뿐이다. 취소와 상태 문장은 임시 spec으로만 확인했다 |

## 잔여 리스크 및 후속
- **알려진 제약**: 전체 목록은 [spec.md](spec.md) §7 한계에 있다. 특히 조건 없는 배치는 미리보기를 꺼 둔 배치를 반영하지 않고, 페이지의 `@media` 규칙은 읽지 않는다.
- **같은 뜻의 두 번 전달**: hover만 요청해도 문장이 든 기본 항목과 값이 든 hover 항목 2건이 전송된다(spec R-1).
- **에이전트 반영**: 화면 크기·위치 요청이 소스에 맞게 반영되는지는 에이전트에 달려 있다(spec R-2).
- **AC-26 회귀 테스트**: 취소와 상태 문장의 정식 테스트가 없어 다시 깨져도 자동으로 드러나지 않을 수 있다.
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트가 다시 실패할 수 있다.
- **후속 intent 후보**: [INBOX](../../_ideas/INBOX.md)의 `IDEA-20261229-074744`~`IDEA-20261229-074751` 8건
- **롤백**: 커밋을 `git revert`한다. 새 필드는 선택 필드이고 데몬 저장소는 메모리에만 있어 데이터 이전은 없다. CORE spec과 `packages/shared`도 함께 되돌아가므로 다시 빌드하고 데몬을 다시 시작해야 한다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
