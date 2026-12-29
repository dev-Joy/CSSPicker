# Result: 프로젝트 색·토큰 이름 해석
- Intent: [INT-20261225-011039](intent.md) | 완료일: 2026-12-29 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `배경 메인 색으로`·`배경 primary로`·`배경 var(--primary)`를 화면에서 모은 CSS 변수로 해석해 AI 없이 미리본다. 후보가 여럿이면 색 견본이 있는 버튼으로 고르게 하고, 못 찾으면 추측하지 않고 안내한다.
- 에이전트에는 `after: var(--이름)`과 계산한 색값 `afterTokenValue`를 함께 넘긴다. 프롬프트와 MCP 설명에 색값을 직접 적지 말라는 지시를 더했다.
- 예외: 화면 크기 요청에는 변수 이름만 전달한다. 지금 화면의 색이 다른 화면 크기에서 다를 수 있기 때문이다(오케스트레이터 결정, spec S-6).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | 공유 계약에 `afterTokenValue`와 반영 규칙 추가 |
| `packages/shared/src/schemas/css-declaration-diff.ts` | 수정 | 선택 필드 `afterTokenValue` |
| `packages/daemon/src/runner/prompt-builder.ts`, `packages/mcp-server/src/tools.ts` | 수정 | 색값 전달과 변수 사용 지시 |
| `packages/embed/lib/style-request/token-names.ts` | 신규 | 말한 이름과 CSS 변수 맞추기, 못 찾았을 때의 안내 |
| `packages/embed/lib/preview/token-color.ts` | 신규 | 요소에서 변수가 색인지 확인하고 색값 계산 |
| `packages/embed/lib/preview/inline-style.ts`, `packages/embed/lib/messages/types.ts`·`schemas.ts` | 수정 | 적용할 때 색 확인, 변수별 결과(`tokens`) 회신 |
| `packages/embed/lib/style-request/`의 `parse-style-request.ts`·`parse-scoped-request.ts`·`use-style-request-preview.ts`·`follow-up.ts`·`plan-follow-up.ts`·`rewrite-phrase.ts`·`style-choice.ts`·`style-request-guides.ts`·`loggable-text.ts`·`use-unparsed-log.ts` | 수정 | 토큰 이름 해석, 고르기, 이어받기·화면 크기 문장 연결, AI 요청의 `var()` 변환 |
| `packages/embed/lib/edit-store/`의 `confirmed-patch.ts`·`reducer.ts`·`provider.tsx`·`types.ts` | 수정 | 색값을 속성마다 저장하고 재전송 때 유지 |
| `packages/embed/lib/verify/compare-values.ts`·`verify-applied.ts` | 수정 | 변수 색의 반영 확인 |
| `packages/embed/components/StyleRequestChoices.tsx`, `packages/embed/embed/InspectorPanel.tsx` | 수정 | 색 견본이 있는 고르기 버튼, 변수 목록 전달 |
| `README.md`, `docs/code-asset-index/COMPONENTS.md` | 수정 | 사용법·한계와 자산 목록 |
| 위 모듈의 단위 테스트, `packages/embed/embed/token-request.test.tsx`·`testing/state-panel.tsx`, `e2e/tests/ui/token-name-request.spec.ts`·`applied-verification.spec.ts` | 신규·수정 | 이름 찾기, 적용·저장·전송, 실제 브라우저 확인 |

## 검증 결과
최종 코드는 별도 작업 트리의 `4af1241`이다.

| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 분석·린트 | Pass | `4af1241`에서 오류 0 |
| 단위·통합 테스트 | Pass | embed 전체 3,686건 통과(`4af1241`, 1차는 PC 부하로 시간 초과, 2차 exit 0). shared 479, daemon 896(건너뜀 2), mcp-server 60, cli 298, vite-plugin 10은 `45c19b8`에서 통과했고 그 뒤 해당 코드 변경은 없다 |
| 브라우저 E2E | Pass | `4af1241`에서 198건 통과 |
| 실제 Chromium 확인 | Pass | 추가 10건 통과, 콘솔 오류 0건 |
| 번들 | Pass, 예상 초과 | `inspector.iife.js` 717,580 bytes, 상한 786,432(768 KiB), 여유 68,852. 705,891에서 +11,689로 처음 추정 3,000을 넘었다 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 5개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 1차 순방향 3회차(`4af1241`) 코드 결함 0, 2차 반증 3회차(`4af1241`) 차단 결함 0. 비차단 항목은 아래 한계와 후속 후보에 적었다 |

### 검증 이력
| 코드 | 결과 | 고친 내용 |
| :--- | :--- | :--- |
| `45c19b8` | 순방향·반증 모두 `FAIL` | 못 찾은 이름의 안내, 견본 색, 요소에 따라 다른 색의 색값, 화면 크기 안내의 후보 이름, AI 요청에 남은 `var()`, HSL 표기, 대문자 변수, 변수 그라데이션, `%` 투명도(D1~D10) |
| `258f686` | D1~D10 닫힘, 낮은 결함 2건 | 4·8자리 16진 색의 색값, 견본을 읽을 때 생기던 전환 이벤트 |
| `df0c3f2` | 결함 2건 | 같은 변수의 색이 속성마다 다를 때 하나로 합쳐짐, `방금 거 말고 …` 뒤 고르기 버튼이 사라짐 |
| `4af1241` | `PASS_WITH_NOTES` | 남은 차단 결함 0 |

- **수정 횟수**: 오케스트레이터 집계로 수정 요청이 합산 상한 3회를 넘었다. 결함이 없을 때까지 고쳐 완성하라는 사용자 지시로 해석해 계속했다.

## 잔여 리스크 및 후속
- **알려진 제약**: 전체 목록은 [spec.md](spec.md) §9 한계에 있다. 특히 다음이 남는다.
  - 조상 요소에만 정의된 변수와 `255 0 0` 같은 RGB 숫자 변수는 쓰지 못한다.
  - `currentColor`가 든 변수로 배경을 확정한 뒤 글자색을 따로 확정하면 배경의 색값은 먼저 확정할 때의 색으로 남는다. 변수 이름은 맞다.
  - 직접 편집으로 같은 변수로 되돌리면 이전 색값이 붙을 수 있다(저장소를 직접 호출할 때만 재현).
  - 사라진 요소에서는 AI 안내가 함께 나올 수 있다. 눌러도 전송하지 않는다.
- **이름 대응표**: 흔한 이름을 기준으로 정했으며 실제 프로젝트를 조사한 결과가 아니다. 맞지 않으면 `var(--이름)`으로 적을 수 있다.
- **부하에 민감한 테스트**: 장비 부하가 크면 시간 제한이 있는 단위 테스트가 다시 실패할 수 있다.
- **후속 intent 후보**: [INBOX](../../_ideas/INBOX.md)의 `IDEA-20261229-171909`(hover 원문이 기본 항목에 붙음), `IDEA-20261229-171910`(조상에만 정의된 변수), `IDEA-20261229-190956`(고르기 중 `방금 거 취소`), `IDEA-20261229-194102`(변수 고르기 마무리)
- **롤백**: 커밋을 `git revert`하고 다시 빌드한 뒤 데몬을 다시 시작한다. 새 필드는 선택 필드이고 데몬 저장소는 메모리에만 있어 데이터 이전은 없다. CORE spec과 `packages/shared`도 함께 되돌아간다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
