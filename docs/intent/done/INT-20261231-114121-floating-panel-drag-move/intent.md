---
id: INT-20261231-114121
title: 플로팅 패널 마우스 드래그 이동
status: done
priority: P2
created: 2026-12-31
updated: 2026-12-31
updated_at: 2026-12-31T11:41:22+09:00
---

# Intent: 플로팅 패널 마우스 드래그 이동

## 문제 (Problem)
- 띄우기(`floating`) 모드에서 CSSPicker 인스펙터 패널이 화면 우측 하단(`right: 16px; bottom: 64px`)에 고정되어 있어, 패널 뒤에 가려진 페이지 컴포넌트 요소를 클릭·선택할 수 없다.

## 제안 결과 (Proposed outcome)
- 띄우기(`floating`) 모드에서 사용자가 패널 상단 헤더(도킹·접기 등 버튼 제외, 시각적 이동 손잡이 그립 표시)를 마우스로 드래그해 화면 안 원하는 위치로 자유롭게 이동할 수 있다.
- 옮긴 위치는 `localStorage`에 저장되어 새로고침·접기/열기·도킹(`right`/`bottom`) 전환 후 `floating` 복귀 시에도 유지된다.
- 창 크기 변경 시 패널 전체가 화면 안쪽 여백 안에 머물도록 자동 보정(클램핑)된다.
- 플로팅 패널 헤더를 더블클릭하면 기본 우하단 위치(`right: 16px; bottom: 64px`)로 즉시 복귀한다.
- 우하단 `CSSPicker` 버튼(FAB, `[data-cp-embed-fab]`, `right: 16px; bottom: 16px`)은 고정 유지되며, `right`/`bottom` 도킹 모드에서는 드래그 이동이 비활성화된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 임베드(`packages/embed`)를 띄우기(`floating`) 모드로 사용하는 개발자 및 QA 사용자
- 시스템/모듈: `packages/embed` 인스펙터 패널 UI (`packages/embed/embed/InspectorPanel.tsx`, `packages/embed/embed/styles.css`, `packages/embed/embed/inspector-panel/`, 관련 단위/E2E 테스트)

## 제약 (Constraints)
- `packages/embed`는 Node 내장 모듈을 import하지 않는다(`AGENTS.md`).
- 번들 크기 상한 `SIZE_LIMIT_BYTES = 768 * 1024` (768 KiB, `packages/embed/scripts/build-embed.mjs:18`)을 준수한다.
- Shadow DOM(`#__csspicker_inspector_host__`, `data-cp-overlay=""`) 내 동작 및 픽 모드 패스스루(`e2e/tests/ui/pick-panel-passthrough.spec.ts:47-106`), 키보드·좁은 화면 접근성(`e2e/tests/ui/panel-keyboard.spec.ts`, `e2e/tests/ui/panel-narrow.spec.ts`), 기존 `[data-cp-embed-panel]`·`[data-cp-embed-fab]`·`[data-cp-embed-dock]`·`data-dock` 계약을 유지한다.
- `packages/embed/embed/styles.css:9`에서 Tailwind `fixed`가 `@source not inline('fixed')`로 제외되어 있으므로 위치 지정은 커스텀 CSS/인라인 스타일을 사용한다.
- `localStorage` 접근 시 브라우저 보안/사설 모드 예외를 방어한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "플로팅일때 csspicker 위치 내맘대로 마우스로 움직일수있게 할 수 없나? 그래야 뒤에 가려진 컴포넌트 요소 선택할수잇게" (출처: 대화 요청 + 직전 `/z-grill-me` 4문항 사양 확정)
- D-01: 이동 대상 — 띄우기(`floating`) 모드의 플로팅 패널만 이동 가능하고 우하단 `CSSPicker` 버튼(FAB, `[data-cp-embed-fab]`, `right: 16px; bottom: 16px`)은 고정 유지 — 근거: FAB 위치를 고정해 패널을 접고 다시 여는 진입점 일관성을 보존 / 폐기 대안: 플로팅 패널과 FAB 모두 각각 드래그 이동
- D-02: 드래그 영역 — 패널 상단 헤더 전체(도킹·접기 등 버튼 제외) + 시각적 이동 손잡이(그립) 표시(`right`/`bottom` 도킹 모드에서는 비활성) — 근거: 넓은 드래그 영역으로 조작성을 확보하면서 그립 표시로 이동 가능 어포던스를 명확히 전달 / 폐기 대안: 별도 이동 손잡이 아이콘만 드래그 허용
- D-03: 위치 유지 범위 — `localStorage`에 마지막 플로팅 위치를 저장해 새로고침·접기/열기·도킹 전환 후 `floating` 복귀 시에도 유지하고, 창 리사이즈 시 화면 안으로 자동 보정 — 근거: 반복 작업 중 매번 패널을 다시 옮기는 불편을 없애고 뷰포트 축소 시 화면 이탈을 방지 / 폐기 대안: 현재 페이지 세션 동안만 임시 유지(새로고침 시 기본 우하단 초기화)
- D-04: 경계 처리 및 복귀 — 패널 전체를 화면 안쪽 여백 안에 고정(클램핑)하고, 헤더 더블클릭 시 기본 우하단 위치(`right: 16px; bottom: 64px`)로 즉시 복귀 — 근거: 패널이 화면 밖으로 잘리거나 분실되는 상황을 원천 차단하고 1동작으로 원위치 복귀 제공 / 폐기 대안: 헤더 일부만 화면에 남기고 바깥으로 밀어내기 허용
- 참조: `packages/embed/embed/InspectorPanel.tsx:64-813` 패널 `[data-cp-embed-panel]`(465-798), 도킹 토글(480-492), 접기(494-504), FAB `[data-cp-embed-fab]`(800-810), `open`/`dock` state(70-71)
- 참조: `packages/embed/embed/styles.css:110-163` `.cp-embed-fab`(117-130, `right: 16px; bottom: 16px`), `.cp-embed-panel[data-dock='floating']`(142-148, `right: 16px; bottom: 64px; width: min(420px, calc(100% - 24px)); max-height: min(70vh, 640px)`)
- 참조: `packages/embed/embed/embed-app.tsx:31-38, 80-89` `#__csspicker_inspector_host__`, `data-cp-overlay=""`, `pointer-events: none`, `z-index: 2147483647`
- 참조: `packages/embed/lib/overlay/pick-guard.ts:8-31` `isOwnOverlayElement`
- 참조: `packages/embed/lib/overlay/controller.ts:11, 116-127, 344-361` `POINTER_MOVE_THRESHOLD_PX = 4`, `isOwnEvent`
- 참조: `packages/embed/lib/overlay/layer-menu.ts:73-76` `clampCoordinate()`, `VIEWPORT_MARGIN_PX = 8`
- 참조: `packages/embed/scripts/build-embed.mjs:18` `SIZE_LIMIT_BYTES = 768 * 1024`
- 범위 밖·전제: 범위 밖 — 우하단 `CSSPicker` 버튼(FAB) 드래그 이동, 패널 크기 조절(리사이즈), `right`/`bottom` 도킹 모드 드래그 이동, 데몬/서버 간 위치 동기화. 전제 — Shadow DOM 호스트 `#__csspicker_inspector_host__` (`data-cp-overlay=""`, `pointer-events: none`, `z-index: 2147483647`) 안에서 패널(`.cp-embed-panel`, `pointer-events: auto`)이 동작하며 `isOwnOverlayElement`로 픽 모드 대상에서 제외됨.
- 환경·재현: CSSPicker 임베드(`packages/embed`) 띄우기(`floating`) 모드 기본 위치(`right: 16px; bottom: 64px`)에서 패널 뒤 우하단 페이지 요소 선택 시도 시 패널에 가려져 선택 불가.
- 인계 지시: `z-intent-specplan`으로 `spec.md`·`plan.md` 작성 시 `D-01`~`D-04`와 `packages/embed` 제약(Pointer Events, Shadow DOM `data-cp-overlay` 유지, `localStorage` 안전 접근, 뷰포트 클램핑, 번들 크기 `768 * 1024` 상한)을 반영할 것.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 플로팅 패널 위치 상태·뷰포트 클램핑·`localStorage` 안전 저장/복원 유틸 및 단위 테스트 구현 (2026-12-31)
- [x] T-02 [P2] `InspectorPanel` 플로팅 헤더 Pointer Events 드래그 이동·시각적 그립 표시·더블클릭 기본 위치 복귀·리사이즈 클램핑 연동 (depends: T-01) (2026-12-31)
- [x] T-03 [P2] `styles.css` 커스텀 스타일·도킹 모드 전환 정합성 반영 및 단위/E2E 회귀 검증 (`pick-panel-passthrough`, `panel-keyboard`, `panel-narrow`) (depends: T-02) (2026-12-31)
- [x] T-04 [P2] `@csspicker/embed` `typecheck`·`test`·번들 크기 상한(`SIZE_LIMIT_BYTES = 768 * 1024`) 검증 (depends: T-03) (2026-12-31)

## 결과
- 완료일: 2026-12-31. `packages/embed` 띄우기(`floating`) 모드 헤더(시각적 그립 표시, 버튼 제외) Pointer Events 드래그 이동·`localStorage`(`csspicker.floatingPanelPosition`) 영속화·뷰포트 `8px` 클램핑·`window` `resize` 보정·더블클릭 기본 우하단(`right: 16px; bottom: 64px`) 복귀를 구현함(FAB 고정·도킹 모드 드래그 비활성 유지).
- `@csspicker/embed` 빌드(`693020 bytes < 786432 bytes`)·`typecheck`·`pnpm typecheck:e2e`·`pnpm lint`·관련 단위 테스트(77/77)·신규 E2E(`floating-panel-drag.spec.ts` 4/4)·회귀 E2E(`pick-panel-passthrough` 7/7, `panel-narrow` 5/5) 통과, `zAgent-conformance-reviewer` 2-pass `PASS_WITH_NOTES`(차단 0건, 기존 무관 실패 3건 별도 기록).
- 상세: [result.md](result.md)
