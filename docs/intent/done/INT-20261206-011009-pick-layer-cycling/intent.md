---
id: INT-20261206-011009
title: Pick 중 페이지 위 층 순환 선택(Alt+휠·↑↓·층 목록)
status: done
priority: P1
created: 2026-12-06
updated: 2026-12-07
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: Pick 중 페이지 위 층 순환 선택(Alt+휠·↑↓·층 목록)

## 문제 (Problem)
- 2D Pick은 `elementFromPoint` 단일 요소만 hover/확정(`lib/overlay/controller.ts:47-80`)해 겹친 부모/자식 층을 고를 수 없고, Escape 외 키·휠 처리가 없다(`controller.ts:101-108`).
- 확정은 좌표만 전달하고 MAIN이 같은 좌표로 재 hit-test(`lib/pick/run-pick.ts:78-95`, `lib/main-world/install.ts:118`)해 사용자가 고른 층이 보존되지 않는다.
- Breadcrumb 층 클릭(`components/Breadcrumb.tsx:50` → `App.tsx:890-907` handleChainSelect)은 편집 대상만 바꾸고 2D 하이라이트는 이동하지 않는다(`install-content.ts:390-404` highlight.show 미호출).
- Pick 확정 후 `disable()`이 하이라이트를 숨긴다(`controller.ts:130-137`). 우클릭(contextmenu) 처리 없음.
- 영향: 다층 중첩 React UI(MUI·AntD·shadcn)를 편집하는 프론트엔드 개발자.

## 제안 결과 (Proposed outcome)
- AC 성격(검증은 INT-20261204-014558 fixture로 수행):
  - ① Pick hover 중 `Alt+휠`·`↑`(부모)/`↓`(자식)로 커서 아래 층을 순환하며 하이라이트·라벨(`tag#id.cls`+크기, 캐시된 컴포넌트명 있으면 병기 — 2026-12-06 사용자 답변 Q3)이 이동한다.
  - ② 우클릭 시 Shadow DOM 오버레이에 "이 지점의 층 목록"(elementsFromPoint 후보 + componentChain 이름) 팝업, 항목 hover 시 하이라이트 미리보기, 클릭 시 확정.
  - ③ 확정 시 순환/목록으로 고른 층이 그대로 편집 대상이 된다(좌표 재 hit-test로 바뀌지 않음).
  - ④ Breadcrumb 층 클릭 시 2D 하이라이트도 해당 층으로 이동한다(`rect`가 뷰포트 밖이거나 0크기(`width===0 || height===0`)이면 하이라이트 이동 생략, 편집 대상 변경 유지).
  - ⑤ fixture 5~10단 중첩에서 목표 층을 Pick 후 추가 조작 3회 이내로 선택한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 다층 중첩 React UI(MUI·AntD·shadcn)를 편집하는 프론트엔드 개발자.
- `packages/extension`:
  - `lib/overlay/controller.ts`(hover·click·keydown capture 리스너 :110-120)
  - `lib/overlay/pick-guard.ts:13-32`(isOwnOverlayElement)
  - `lib/overlay/highlight.ts:10-14`
  - `lib/overlay/host.ts:21-36`(Shadow DOM 호스트, 팝업 루트 패턴 참고 `overlay-stage.ts:335-349`)
  - `lib/messages/install-content.ts:143-162`·`:390-404`·`:413-445`
  - `lib/main-world/install.ts:43-73`(elementsAtPoint·isOwnCollectorElement)·`:115-150`
  - `lib/main-world/layer-target.ts:12-42`(layerElementOf, 최대 64층)
  - `lib/pick/run-pick.ts:78-95`
  - `entrypoints/sidepanel/App.tsx:858-870`·`:890-907`
  - `components/Breadcrumb.tsx`
- `packages/shared`: 확정 전달 식별자 추가 시 공유 스키마(AGENTS.md §4-2 순서).

## 제약 (Constraints)
- NFR-04: 페이지 DOM 쓰기는 오버레이 host 1개로 한정(`host.ts:2`).
- 기존 pick-guard 자기 요소 제외 유지.
- 확정 전달은 좌표 외 식별자(예: layerIndex 또는 후보 인덱스) 추가 — 공유 스키마 변경 시 AGENTS.md §4-2(docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md §6 선행 갱신 후 packages/shared 반영).
- `Alt+휠`은 Pick 모드 중에만 preventDefault(페이지 스크롤 방해 최소화), `↑↓`는 Pick 모드 중에만 가로채기.
- macOS에서 Alt=Option. 트랙패드 연속 `wheel` 이벤트 과민 순환 방지를 위해 누적 `deltaY` 임계값(초안 40~60px당 1층 이동) + 짧은 쿨다운 적용.
- 단위 테스트는 대상 옆 `*.test.ts`(예: `lib/overlay/controller.test.ts`).
- 비신뢰 입력 검증: MAIN world 데이터(층 목록·컴포넌트명)는 페이지 스크립트가 위조 가능한 비신뢰 입력 — 수신 측 extension 내부 파서(타입·길이·개수 상한) 검증 — shared 변경 0(2026-12-06 사용자 답변 Q2), 팝업 라벨은 `textContent`로 삽입(`innerHTML` 금지)(2026-12-06 사용자 지시(보안·최적화 보강)).
- 합성 이벤트 차단: 오버레이가 `attachShadow({mode:'open'})`(host.ts:21-36)라 페이지 스크립트가 합성 이벤트로 선택 조작 가능 — `Alt+휠`·`↑↓`·우클릭·목록 클릭 모두 `event.isTrusted` 확인(2026-12-06 사용자 지시(보안·최적화 보강)).
- 층 식별자 검증: T-01 층 식별자(layerIndex·후보 인덱스)는 범위 검사 + `pickId` 바인딩, 이전 Pick 식별자 재사용 거부(2026-12-06 사용자 지시(보안·최적화 보강)).
- 후보 캐시: `elementsFromPoint` 후보 목록은 포인터가 일정 px 이상 이동하거나 페이지 `scroll`·`resize` 발생 전까지 캐시하고, 계산은 `requestAnimationFrame` 단위로 합치며 후보 `rect`도 rAF 1회로 함께 캐싱해 레이아웃 스래싱을 방지(2026-12-06 사용자 지시(보안·최적화 보강)).
- 착수 순서·rAF 통합: INT-20261206-185958(일반 hover pointermove rAF)을 먼저 구현하고, T-02 후보 계산 rAF는 그 rAF 루프 위에 통합한다(중복 rAF 루프 금지), `event.isTrusted` 확인 유지(D-05).
- 층 식별 리스크(T-01): ISOLATED↔MAIN 전달 시 요소 참조 전달 불가, `parentElement` 순환(D-03)으로 고른 층이 `elementsFromPoint` 인덱스와 불일치 가능(`pointer-events:none`·overflow), data 속성 마킹은 NFR-04 위반 → 식별 방식(예: 확정 좌표 + 조상 깊이 오프셋 등)을 spec에서 확정·검증한다(D-06).
- 휠 리스너 수명: `wheel` 리스너 `{passive:false}`는 Pick 모드 중에만 부착하고 종료 시 즉시 해제(2026-12-06 사용자 지시(보안·최적화 보강)).
- MAIN·ISOLATED 캐시 상한: MAIN `pickFiberByPickId` 캐시와 ISOLATED `picks` Map(`lib/messages/install-content.ts:130`) 모두 LRU 상한(20건)을 적용해 SPA 장기 세션의 Detached DOM 메모리 누수를 방지한다(2026-12-06 보강).
- 초기 성능 예산: 층 순환 반응 ≤ 16ms(1프레임)(spec에서 실측으로 확정, 2026-12-06 사용자 지시(보안·최적화 보강)).
- 인코딩 UTF-8 No BOM·LF.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "Picker를 선택할때 3d로 보이면 잘 선택할 수 있을 거같아서 저런 UI가 필요했거든 layer가 중요하다고 생각해서" + "Figma식 층 선택 방식 채택 동의(반영해줘)" (출처: 대화 요청, 2026-12-06 사용자 지시) — 진짜 목표는 겹친 층 중 원하는 층을 정확히 Pick하는 것, 단축키 확정 `Alt+휠` / `↑↓`.
- D-01: Figma식 페이지 위 층 선택(Alt+휠/↑↓ 순환 + 우클릭 층 목록)을 주력 선택 수단으로, 3D(INT-20261206-005146)는 구조 이해 보조 — 근거: 3D는 화면 전환 필요·가장 빠른 선택은 페이지 위 조작(2026-12-06 사용자 지시) / 폐기 대안: 3D 뷰 단독 의존
- D-02: 선택 결과 식별자 전달 공통 메커니즘(좌표 재 hit-test 대신 층 식별자)은 C(본 intent)가 소유하고 INT-20261206-005146(3D 층 선택→편집 대상)이 재사용 — 3D 노드는 뷰포트 밖/가려짐으로 `(x, y)` `elementsFromPoint` 불가하므로 `LAYER_SELECTION_SOURCES` 유니언을 추후 `'snapshot-node'` 등 비좌표 식별자로 확장 가능하게 설계하고 해석 함수 인터페이스를 좌표 비의존 분기 가능하게 정의 — 근거: 3D `handle3DEdit`(`App.tsx:960-1007`)도 node.rect 중심 좌표 재 hit-test로 자식이 적중할 수 있음 / 폐기 대안: 경로별 개별 수정
- D-03: 층 순환은 content script DOM 체인(`parentElement`)으로 처리하고 컴포넌트명은 팝업 열기·확정 시에만 MAIN에서 1회 조회 — 근거: 휠·키 입력마다 world 간 왕복 지연(2026-12-06 사용자 지시(보안·최적화 보강)) / 폐기 대안: 입력마다 MAIN 조회
- D-04: spec HITL 확정 — Q1 T-04 rect는 MAIN이 EditContextResult.rect?로 반환 / Q2 MAIN 데이터 검증은 extension 내부 파서(shared 변경 0, Tier 2 유지) / Q3 순환 라벨은 DOM 라벨+크기+캐시 이름 병기(D-03 유지) — 근거: 2026-12-06 사용자 답변 / 폐기 대안: ISOLATED 재탐색, shared zod 신규 스키마(Tier 3), 순환마다 MAIN 조회
- D-05: rAF 루프 단일화 — INT-20261206-185958 선행 구현, T-02 후보 계산 rAF는 185958 rAF 루프 위에 통합(중복 rAF 루프 금지)·`event.isTrusted` 확인 유지 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), 동일 `controller.ts` pointermove 경로 중복·충돌 방지 / 폐기 대안: 본 intent 독자 rAF 루프
- D-06: 층 식별 방식(T-01)은 요소 참조·data 속성 마킹 없이 MAIN에서 재현 가능한 식별자(예: 확정 좌표 + 조상 깊이 오프셋 등)로 spec에서 확정·검증 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), ISOLATED↔MAIN 요소 참조 전달 불가·`parentElement` 순환 층과 `elementsFromPoint` 인덱스 불일치 가능(`pointer-events:none`·overflow)·data 속성 마킹은 NFR-04 위반 / 폐기 대안: `elementsFromPoint` 후보 인덱스 단독 전달, data 속성 마킹
- 참조: `lib/overlay/controller.ts:47-80` elementFromPoint 단일 요소 hover/확정, `:101-108` Escape 외 키·휠 처리 없음, `:110-120` capture 리스너, `:130-137` 확정 후 disable()이 하이라이트 숨김
- 참조: `lib/pick/run-pick.ts:78-95`·`lib/main-world/install.ts:118` 확정 좌표로 MAIN 재 hit-test
- 참조: `components/Breadcrumb.tsx:50` → `App.tsx:890-907` handleChainSelect 편집 대상만 변경, `install-content.ts:390-404` highlight.show 미호출
- 참조: `lib/main-world/layer-target.ts:12-42` layerElementOf 최대 64층, `lib/main-world/install.ts:43-73` elementsAtPoint·isOwnCollectorElement
- 참조: `lib/overlay/host.ts:2` NFR-04 host 1개, `:21-36` Shadow DOM 호스트, `overlay-stage.ts:335-349` 팝업 루트 패턴
- 범위 밖·전제: 3D 렌더 개선은 INT-20261206-005146(A), 별도 창은 INT-20261206-005147(B) 소관. open Shadow DOM / Web Component 경계 관통은 범위 밖(light DOM 한정).
- 환경·재현: macOS(zsh), 저장소 /Users/dev-juhee/dev-Joy/CSSPicker, Chrome MV3(WXT), 재현 — Pick 모드에서 중첩 컴포넌트 위 hover 시 최상단 요소만 하이라이트되고 부모 선택 수단 없음.
- 인계 지시: `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 후 T-01(식별자 메커니즘)부터 구현, Tier 산정은 `zAgent-code-planner`.
- 관련 intent: INT-20261206-005146, INT-20261206-005147, INT-20261204-014557, INT-20261204-014558, INT-20261206-185958

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P1] 확정 전달 층 식별자 메커니즘(좌표 재 hit-test 대체) (2026-12-07)
- [x] T-02 [P1] Alt+휠·↑↓ 층 순환 + 라벨 (depends: T-01) (2026-12-07)
- [x] T-03 [P1] 우클릭 층 목록 팝업 (depends: T-01) (2026-12-07)
- [x] T-04 [P1] Breadcrumb 클릭 시 2D 하이라이트 이동 (2026-12-07)

## 결과 (Outcome)
- 완료일: 2026-12-07
- `LayerSelection` 판별 유니언(`'chain'|'stack'`, 향후 `'snapshot-node'` 확장 가능) + `pickId` 바인딩·양 world LRU 20(T-01), `INT-20261206-185958` 단일 rAF 루프 통합 `Alt+휠`·`↑`/`↓` 층 순환 및 `isTrusted` 보안 검사(T-02), Shadow DOM 우클릭 층 목록 팝업·`LAYER_STACK_REQUEST/RESULT`(T-03), Breadcrumb 클릭 시 `EditContextResult.rect?` 기반 2D 하이라이트 이동(T-04)을 `packages/shared` 변경 0건으로 구현했다.
- `@csspicker/extension` 단위 테스트 92 files / 605 tests·`typecheck`·`build`·`oxlint`·`verify-invariants`·대상 23파일 `oxfmt --check`·Playwright E2E `layer-cycling.spec.ts` 2 passed·NFR-1 성능 실측(`p95Ms=0.0375` ≤ 16ms) 및 정합성 게이트 `필수(하드)` 2-pass 재판정 `PASS`를 통과했다.
- 상세: [result.md](result.md)
