---
id: INT-20261224-223232
title: Pick 중 패널 클릭이 뒤 페이지 요소를 선택하는 문제 수정
status: done
priority: P2
created: 2026-12-24
updated: 2026-12-25
updated_at: 2026-12-24T22:32:44+09:00
---

# Intent: Pick 중 패널 클릭이 뒤 페이지 요소를 선택하는 문제 수정

## 문제 (Problem)
- Pick이 켜진 상태에서 패널 안을 클릭하면 문서 캡처 단계의 click 핸들러가 이벤트를 가로챈다. 버튼 `onClick`은 실행되지 않고 패널 뒤 페이지 요소가 선택된다.
- 'Pick 끄기'를 클릭하면 취소가 아니라 선택 완료로 끝나, 엉뚱한 요소가 '선택한 요소'에 나타난다. '하단' 위치 버튼도 동작하지 않고 선택이 일어난다.
- Space/Enter로 버튼을 누르면 click 좌표 (0,0)에 있는 요소가 선택된다. Escape 취소는 정상이다.
- 영향: Pick 중에 패널을 조작하는 모든 embed 사용자.

## 제안 결과 (Proposed outcome)
- Pick 중 패널을 마우스·Space·Enter로 조작하면 해당 패널 동작이 그대로 실행되고 페이지 요소는 선택되지 않는다.
- 'Pick 끄기'는 아무것도 선택하지 않고 Pick만 끈다.
- 페이지 요소 선택과 Escape 취소는 지금과 같다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널에서 Pick을 쓰는 사용자(마우스·키보드).
- 모듈: `packages/embed/lib/overlay/controller.ts`(수정 대상), `packages/embed/lib/overlay/pick-guard.ts`(재사용), 단위·e2e 테스트.

## 제약 (Constraints)
- 번들 여유가 112B라 INT-20261224-223231 완료 후 착수를 권장한다(선행).
- 기존 `onPick`의 의미를 유지한다.
- 가정: 데몬 연결과 무관한 문제로 본다(코드 근거, 연결 상태에서는 재현하지 않음).
- 가정: D-03의 세 핸들러 문제는 코드 근거만 있고 재현하지 않았다. 착수 시 재현을 확인한다.
- 기존 e2e는 `button.click()`(isTrusted=false)을 써서 이 결함을 잡지 못한다. 실제 마우스·Space 사례를 추가해야 한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "embed 번들 여유 확보: 상한까지 112B만 남아 후속 UI intent(INT-20261224-124920·125448·130819)가 빌드에서 막힐 가능성이 큽니다. 이 intent들보다 먼저 처리하는 편이 좋습니다." / "'Pick 끄기' 클릭 현상: 데몬 없는 페이지에서 'Pick 끄기'를 누르면 '선택한 요소' 영역이 나타납니다. 이번 변경 전에도 같았고, 원인은 조사하지 않았습니다." (출처: 대화 요청 2026-12-24, 사용자가 두 항목을 지정) (공통 — INT-20261224-223231)
- D-01: 분해 — 그룹 2/2: Pick 중 패널 클릭 원자 단독 분리, 근거: ①독립 결과 ③영향 경계 ⑤독립 검증 / 폐기 대안: 1개로 묶음
- D-02: `controller.ts`에서 자기 UI에서 온 이벤트는 가로채지 않고 통과시킨다(기존 `isOwnOverlayElement` 재사용) — 근거: `onClick`이 이벤트 출처를 확인하지 않는 것이 원인 / 폐기 대안: InspectorPanel에서 선택 결과 무시(버튼에 이벤트가 닿지 않는 문제가 남음)
- D-03: `onPointerMove`(패널 위에서 뒤 요소 강조)·`onContextMenu`(층 목록)·`onKeyDown`(패널 입력란 ↑/↓ 차단)에도 같은 규칙을 적용한다. 단 Escape 취소는 패널에 포커스가 있어도 유지한다 — 근거: 같은 파일·같은 규칙이라 함께 고치는 편이 단순
- D-04: 층 메뉴가 열린 상태에서 패널을 누르면 메뉴만 닫는 현재 동작은 유지한다 — 근거: 최소 변경
- 참조: `packages/embed/lib/overlay/controller.ts:408-455` `onClick` — `:422-423`에서 출처 확인 없이 `preventDefault`+`stopImmediatePropagation`한 뒤 `targetAt`(`:158`)의 `elementsFromPoint` 결과에서 패널 호스트 다음 요소를 고름
- 참조: `packages/embed/lib/overlay/controller.ts:497-503` 리스너 등록, `:461` Escape 분기, `:333` `onPointerMove`, `:367` `onContextMenu`, `:457` `onKeyDown`
- 참조: `packages/embed/embed/embed-app.tsx:82` 패널 호스트에 `data-cp-overlay` 설정, `packages/embed/lib/overlay/pick-guard.ts:13` `isOwnOverlayElement`
- 참조: `packages/embed/embed/InspectorPanel.tsx:605-626` `togglePick` — Pick 켜기·끄기 메시지 전송
- 참조: `packages/embed/lib/overlay/controller.test.ts:156` `never picks its own elements` — 패널 뒤에 페이지 요소가 있는 경우는 다루지 않음
- 참조: `e2e/support/inspector.ts:206-240` `clickPanelButton` — `:232` `button.click()`
- 참조: 회귀 확인 대상 `packages/embed/lib/messages/install-content.test.ts`, `packages/embed/lib/overlay/pick-guard.test.ts`, `e2e/tests/ui/layer-cycling.spec.ts`
- 참조: `docs/intent/done/INT-20261204-014557-extension-picker-editor-ui/spec.md` 73행(FR-02) — Overlay 호스트는 Pick 대상에서 제외, Escape로 취소
- 참조: `docs/intent/done/INT-20261224-124453-embed-pick-button-emphasis/result.md:44` 이 현상의 발견 기록
- 범위 밖·전제: DOM 이동 컨트롤러(같은 문제 없음, 코드 근거), Pick 버튼 모양
- 환경·재현: HEAD `8f1b7cf`, pnpm 모노레포. 검증 `pnpm --filter @csspicker/embed build` · `pnpm --filter @csspicker/embed test` · `pnpm --filter @csspicker/embed typecheck` · `pnpm lint`, 전체는 `pnpm build` 후 `pnpm test:e2e` (공통 — INT-20261224-223231)
- 재현: Playwright Chromium, 데몬 없는 페이지에서 'Pick 시작'을 누른 뒤 실제 마우스로 'Pick 끄기'를 클릭하면 '선택한 요소' 영역이 나타난다
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행). 착수 시 D-03의 세 핸들러부터 재현을 확인한다.
- 관련 intent: INT-20261224-223231

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 테스트 추가와 재현 확인 — U-1~U-10, E-1~E-7을 추가하고 수정 전 실패로 클릭·D-03 세 핸들러 재현 확인 (plan Step 1) (2026-12-25)
- [x] T-02 [P2] 클릭 통과 — `controller.ts` `onClick`에 자기 UI 판정 적용 (plan Step 2) (depends: T-01) (2026-12-25)
- [x] T-03 [P2] 강조·우클릭·키 입력 — `onPointerMove`·`onContextMenu`·`onKeyDown`에 적용, Escape 취소 유지 (plan Step 3) (depends: T-02) (2026-12-25)
- [x] T-04 [P2] 전체 검증 — plan §4 명령 실행, 코드 변경 파일 3개 범위 확인 (plan Step 4) (depends: T-03) (2026-12-25)

## 결과
- 완료일: 2026-12-25. Pick 중 패널 조작이 그대로 실행되고 뒤 페이지 요소가 선택되지 않게 했다(단위 1,196건·e2e 76건 통과, 번들 `565,473B`, 정합성 `PASS_WITH_NOTES`).
- 상세: [result.md](result.md)
