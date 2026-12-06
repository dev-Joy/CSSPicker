# Spec: Pick 중 페이지 위 층 순환 선택(Alt+휠·↑↓·층 목록)
- Intent: [INT-20261206-011009](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00

> 경로 접두: `E/` = `packages/extension/`, `S/` = `packages/shared/`. intent.md의 `lib/...`·`components/...`·`entrypoints/...` 인용은 모두 `E/` 기준이다.

## 1. 개요
- **문제**: 2D Pick은 `elementFromPoint` 단일 요소만 hover/확정(`E/lib/overlay/controller.ts:47-80`)해 겹친 부모/자식 층을 고를 수 없고, Escape 외 키·휠 처리가 없다(`controller.ts:101-108`). 확정은 좌표만 전달하고 MAIN이 같은 좌표로 재 hit-test(`E/lib/pick/run-pick.ts:78-95`, `E/lib/main-world/install.ts:118`)해 사용자가 고른 층이 보존되지 않는다. Breadcrumb 층 클릭(`E/components/Breadcrumb.tsx:50` → `E/entrypoints/sidepanel/App.tsx:890-907` handleChainSelect)은 편집 대상만 바꾸고 2D 하이라이트는 이동하지 않는다.
- **목표**: Figma식 페이지 위 층 선택 — Pick hover 중 `Alt+휠`·`↑`(부모)/`↓`(자식) 순환, 우클릭 층 목록 팝업, 고른 층이 그대로 편집 대상이 되는 **층 식별자 전달 메커니즘**, Breadcrumb 클릭 시 2D 하이라이트 이동.
- **원 요구**: "Picker를 선택할때 3d로 보이면 잘 선택할 수 있을 거같아서 저런 UI가 필요했거든 layer가 중요하다고 생각해서" + "Figma식 층 선택 방식 채택 동의(반영해줘)" (2026-12-06 사용자 지시) — 진짜 목표는 겹친 층 중 원하는 층을 정확히 Pick하는 것, 단축키 확정 `Alt+휠` / `↑↓`.
- **확정 결정(intent 인계)**:
  - D-01: 페이지 위 층 선택(Alt+휠/↑↓ 순환 + 우클릭 층 목록)이 주력, 3D(INT-20261206-005146)는 구조 이해 보조. 폐기 대안: 3D 뷰 단독 의존.
  - D-02: 층 식별자 전달 공통 메커니즘은 본 intent가 소유하고 INT-20261206-005146이 재사용(`App.tsx:960-1007` `handle3DEdit`도 node.rect 중심 좌표 재 hit-test). 3D 노드는 뷰포트 밖/가려짐으로 `(x, y)` `elementsFromPoint` 불가하므로 `LAYER_SELECTION_SOURCES` 유니언을 추후 `'snapshot-node'` 등 비좌표 식별자로 확장 가능하게 설계하고 해석 함수를 좌표 비의존 분기 가능하게 정의. 폐기 대안: 경로별 개별 수정.
  - D-03: 층 순환은 content script(ISOLATED) DOM 체인(`parentElement`)으로 처리하고 컴포넌트명은 팝업 열기·확정 시에만 MAIN에서 1회 조회. 폐기 대안: 입력마다 MAIN 조회.
  - D-04: spec HITL 확정(2026-12-06 사용자 답변) — Q1 T-04 rect는 MAIN이 `EditContextResult.rect?`로 반환 / Q2 MAIN 데이터 검증은 extension 내부 파서(shared 변경 0, Tier 2 유지) / Q3 순환 라벨은 DOM 라벨+크기+캐시 이름 병기(D-03 유지). 폐기 대안: ISOLATED 재탐색, shared zod 신규 스키마(Tier 3), 순환마다 MAIN 조회.
  - D-05: rAF 루프 단일화 — `INT-20261206-185958`(일반 hover `pointermove` rAF) 선행 구현, T-02 후보 계산 rAF는 `185958` rAF 루프 위에 통합(중복 rAF 루프 금지)·`event.isTrusted` 확인 유지(2026-12-06 planned 교차 검토 반영, 사용자 승인). 폐기 대안: 본 intent 독자 rAF 루프.
  - D-06: 층 식별 방식(T-01)은 요소 참조·data 속성 마킹 없이 MAIN에서 재현 가능한 식별자(확정 좌표 + 조상 깊이 오프셋 등)로 spec에서 확정·검증(2026-12-06 planned 교차 검토 반영, 사용자 승인) — ISOLATED↔MAIN 요소 참조 전달 불가·`parentElement` 순환 층과 `elementsFromPoint` 인덱스 불일치 가능(`pointer-events:none`·overflow)·data 속성 마킹은 NFR-04 위반. 폐기 대안: `elementsFromPoint` 후보 인덱스 단독 전달, data 속성 마킹.
- **영향 사용자**: 다층 중첩 React UI(MUI·AntD·shadcn)를 편집하는 프론트엔드 개발자.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- T-01: 확정 전달 층 식별자 메커니즘 — 요소 참조·data 속성 마킹 없이 MAIN에서 재현 가능한 식별자(확정 좌표 + `parentElement` 조상 깊이 오프셋 / 팝업 후보 인덱스, D-06)로 PICK_REQUEST(MAIN `runPick`)·EDIT_CONTEXT_REQUEST(MAIN `resolveElement`) **두 hit-test 경로 모두**에서 좌표 재 hit-test 대신 고른 층 보존. 범위 검사 + `pickId` 바인딩 + 이전 Pick 식별자 재사용 거부. MAIN `pickFiberByPickId` 및 ISOLATED `picks` Map(`E/lib/messages/install-content.ts:130`) 모두 LRU 20건 상한(SPA 장기 세션 Detached DOM 메모리 누수 방지).
- T-02: `Alt+휠`·`↑`/`↓` 층 순환 + 하이라이트·라벨 이동, `isTrusted` 검사, `wheel` `{passive:false}` Pick 모드 한정 부착, 후보·`rect` 캐시 및 `INT-20261206-185958` 단일 rAF 루프 위 통합(중복 rAF 루프 금지, D-05).
- T-03: 우클릭(contextmenu) 층 목록 팝업(오버레이 Shadow DOM 내부, `textContent` 삽입), 항목 hover 미리보기, 클릭 확정.
- T-04: Breadcrumb 층 클릭 시 2D 하이라이트 이동.
- 단위 테스트(대상 옆 `*.test.ts(x)`) + INT-20261204-014558 fixture 기반 E2E 검증(AC-1~AC-5).
### Out-of-scope
- 3D 렌더 개선(INT-20261206-005146 소관), 별도 창(INT-20261206-005147 소관), 일반 hover `pointermove` rAF 선행 도입 자체(INT-20261206-185958 소관). 단, D-02에 따라 3D 경로가 재사용할 식별자 계약은 본 spec §6이 정의한다(3D 측 적용은 005146 소관).
- `packages/shared` 공유 계약 변경(0건 확정 — D-04·§10 Q2 답변: extension 내부 파서. 구현 중 불가피 판명 시에만 Tier 3 상향 — plan §5).
- 기존 `layerIndex`(componentChain owner 인덱스) 의미 변경.
- open Shadow DOM / Web Component 경계 관통(light DOM 한정, Shadow host 단위까지만 순환·선택).

## 3. 영향 시스템 · 모듈 · 데이터
| 경로:라인 | 현재 사실(zAgent-researcher 재확인 ±0행) | 변경 방향 |
| :--- | :--- | :--- |
| `E/lib/overlay/controller.ts:47-80` | `elementFromPoint` 단일 요소 hover/확정 | 후보 체인 + 현재 층 인덱스 상태 보유(`185958` 단일 rAF 루프 위 통합, D-05) |
| `E/lib/overlay/controller.ts:18` | `onPick` 시그니처 `(point: PickPoint) => void` | 층 식별자 인자 추가(§6.2) |
| `E/lib/overlay/controller.ts:89` | `event.button !== 0` 무시 | 유지 + `isTrusted` 검사 추가 |
| `E/lib/overlay/controller.ts:97` | `onClick`에서 `controller.disable()` 후 `deps.onPick(point)` | 순서 유지, 식별자 동반 전달 |
| `E/lib/overlay/controller.ts:101-108` | Escape만 처리, wheel 리스너 없음, contextmenu 리스너 없음, `isTrusted` 검사 없음 | `Alt+휠`·`↑↓`·contextmenu 추가 |
| `E/lib/overlay/controller.ts:110-120` | hover·click·keydown capture 리스너 | `wheel`(`passive:false`)·`contextmenu` 추가, Pick 종료 시 해제 |
| `E/lib/overlay/controller.ts:130-137` | 확정 후 `disable()`이 하이라이트 숨김 | 유지(확정 후 표시는 T-04 경로) |
| `E/lib/overlay/pick-guard.ts:13-32` | `isOwnOverlayElement` 자기 요소 제외 | 유지, 후보 체인·팝업 대상 판정에 재사용 |
| `E/lib/overlay/highlight.ts:10-14` | 하이라이트 | 층 이동 시 재배치 |
| `E/lib/overlay/highlight.ts:76` | 라벨은 `textContent` | 유지(`tag#id.cls`+크기, 캐시된 컴포넌트명 병기 — Q3 확정, §6.5) |
| `E/lib/overlay/host.ts:2` | NFR-04 페이지 DOM 쓰기 host 1개 | 유지(팝업도 host Shadow DOM 내부, data 속성 마킹 금지 — D-06) |
| `E/lib/overlay/host.ts:21-36` | `attachShadow({mode:'open'})` Shadow DOM 호스트 | 팝업 루트 부착 위치 |
| `E/lib/overlay/overlay-stage.ts:335-349` | 팝업 루트 패턴 | 팝업 구현 참고 |
| `E/lib/messages/install-content.ts:130` | ISOLATED `picks` Map, 상한 없음, clear는 PREVIEW_CLEAR(`:535`)·destroy(`:756`)뿐 | LRU 상한 20(FR-4·NFR-4, SPA 장기 세션 Detached DOM 메모리 누수 방지) |
| `E/lib/messages/install-content.ts:141`·`:154` | `lastPickPoint` 기록 | 유지(좌표 기준점 — §7) |
| `E/lib/messages/install-content.ts:143-162` | Pick 확정 → PICK_REQUEST 전송, pickId = requestId(`:155`) | 식별자 동반 |
| `E/lib/messages/install-content.ts:390-404` | handleChainSelect 대응 경로, `highlight.show` 미호출 | T-04 하이라이트 이동 |
| `E/lib/messages/install-content.ts:413-445` | EDIT_CONTEXT 중계 | 식별자 동반 |
| `E/lib/messages/install-content.ts:601-602` | `lastPickPoint` 3D 스냅샷 기준점 | 유지 |
| `E/lib/messages/install-content.ts:698-710` | `highlight.show(rect,nodeId)` 수신 | T-04 재사용 |
| `E/lib/main-world/install.ts:43-73` | `elementsAtPoint`·`isOwnCollectorElement` | 식별자 → 요소 해석에 재사용 |
| `E/lib/main-world/install.ts:75`·`:123` | MAIN `lastPickPoint` | 유지 |
| `E/lib/main-world/install.ts:77` | `pickFiberByPickId = new Map<string, FiberLike \| null>()`, set `:124-127`, get `:130`, delete/clear/상한 없음(**상한 없음 확정**) | LRU 상한 20 |
| `E/lib/main-world/install.ts:115-150` | EDIT_CONTEXT 처리, `:118` `resolveElement`(elementsFromPoint + 자기 제외) 재 hit-test, `:135` 층 요소 선택 | 식별자·pickId 바인딩 기반 해석 + `:135` 층 요소 rect를 `EditContextResult.rect?`로 반환(Q1 확정) |
| `E/lib/main-world/layer-target.ts:9` | `MAX_LAYER_DEPTH = 64` | 상한 재사용 |
| `E/lib/main-world/layer-target.ts:12-42` | `ownerOf`(`:12`)·`ownerAtLayer`(`:25-36`)·`layerElementOf`(`:39-42`) | 기존 `layerIndex` 의미 유지 |
| `E/lib/pick/run-pick.ts:12` | 주석 "envelope.payload 는 unknown, 필드 구조는 ① 정의" | — |
| `E/lib/pick/run-pick.ts:14-20` | `PickRequestPayload {requestId,x,y,scope?}` | 선택 필드 추가 |
| `E/lib/pick/run-pick.ts:22-30` | `PickResultPayload` | 필요 시 확장 |
| `E/lib/pick/run-pick.ts:34-48` | 수동 가드 `isPickRequestPayload` | 신규 필드 검증 |
| `E/lib/pick/run-pick.ts:78-95` (`:79-80` `elementFromPoint`, 자기 요소 제외 없음) | 좌표 재 hit-test | 식별자 기반 해석(D-06) |
| `E/lib/messages/types.ts:22-23`·`:48-54`·`:57-64`·`:76-90` | EDIT_CONTEXT_* 타입(extension 내부), `EditContextRequestPayload {pickId, layerIndex?, point?}`, `EditContextResult`에 rect 없음 | 선택 필드 추가(`EditContextResult.rect?` — Q1 확정) |
| `E/lib/messages/types.ts:195-199` | `Highlight2DNodePayload` | T-04 재사용 |
| `E/lib/messages/schemas.ts:84-89` | `layerIndexOf`(0 이상 정수, 상한 없음) | 상한 64 검사 추가(신규 필드) |
| `E/lib/messages/schemas.ts:91-108`·`:110-134`·`:155-212`(`parseEditContextResult`, `:199-211`) | 수동 파서 | 신규 필드·크기 상한 검증(타입·길이·개수 상한 — Q2 확정, `rect`는 shared `LayerRectSchema` 검증 — Q1) |
| `E/lib/messages/schemas.ts:426-442` | `parseHighlight2DNode`(shared `LayerRectSchema`) | T-04 재사용 |
| `E/entrypoints/sidepanel/App.tsx:502-521` (`:515` payload `{tabId,nodeId,rect}`) | `sendHighlight2D` | T-04 재사용 |
| `E/entrypoints/sidepanel/App.tsx:548` | pickId = requestId | 바인딩 키 |
| `E/entrypoints/sidepanel/App.tsx:641-659` | `isLayerResult` 층 결과 처리 | rect 수신 처리(Q1 확정) |
| `E/entrypoints/sidepanel/App.tsx:851-875` (`:858-870` 일부) | `togglePick` | 영향 확인 |
| `E/entrypoints/sidepanel/App.tsx:890-907` | `handleChainSelect` | T-04 하이라이트 호출 추가 |
| `E/components/Breadcrumb.tsx:50` | 층 클릭 → handleChainSelect | 변경 최소 |
| `S/src/schemas/bridge.ts:6-11`·`:14-18` | `BridgeEnvelopeSchema` `payload: z.unknown()`, `CORE_BRIDGE_MESSAGE_TYPES` | 변경 없음(Q2 확정 — `LAYER_STACK_*` 미등록) |
| `S/src/schemas/layer-3d.ts:5-10` | `LayerRectSchema` | T-04 rect 검증 재사용(Q1 확정, import만 — shared 변경 0) |

- **데이터**: 영속 데이터 변경 없음. 메모리 상태: ISOLATED 후보 캐시(포인터 위치·후보 배열·현재 인덱스), ISOLATED `picks` Map LRU(20), MAIN pickId→(Fiber, 확정 요소) LRU(20).

## 4. 기능 요구사항 (FR-n)
- **FR-1 (T-01, 식별자 전달 · D-06)**: Pick 확정 시 ISOLATED는 확정 좌표 `(x, y)`와 함께 요소 참조·data 속성 마킹 없이 MAIN에서 재현 가능한 층 식별자 `layerSelection`(§6.1)을 PICK_REQUEST payload에 담아 전송하고, MAIN `runPick`은 `layerSelection`이 있으면 좌표 재 hit-test 결과 대신 식별자가 가리키는 요소를 확정 요소로 사용한다. `source: 'chain'`은 확정 좌표 기준 요소(자기 요소 제외)에서 `parentElement`를 `index`회 상향 탐색한 조상 요소로 재현해 `pointer-events:none`·`overflow` 조상 층에서도 `elementsFromPoint` 인덱스 불일치를 방지하고, `source: 'stack'`은 `(x, y)` `elementsFromPoint` 후보 배열(자기 요소 제외)의 `index` 요소로 재현한다.
- **FR-2 (T-01, pickId 바인딩)**: MAIN은 확정 요소를 `pickId`(=requestId) 키로 저장하고, 이후 해당 `pickId`의 EDIT_CONTEXT_REQUEST는 `resolveElement`(`install.ts:118`) 좌표 재 hit-test 대신 저장 요소를 기준으로 해석한다.
- **FR-3 (T-01, 식별자 검증)**: `layerSelection.index`는 0 이상 정수이며 `< MAX_LAYER_DEPTH(64)` 및 현재 후보/조상 체인 길이 미만이어야 한다. 범위 밖·형식 위반·미보유(LRU 축출·이전 Pick) `pickId`는 거부하고 오류 결과를 반환한다(좌표 폴백으로 조용히 다른 층을 확정하지 않는다).
- **FR-4 (T-01, LRU)**: MAIN `pickFiberByPickId`(및 FR-2 저장소)와 ISOLATED `picks` Map(`E/lib/messages/install-content.ts:130`) 모두 최근 20건 LRU 상한을 적용한다(21번째 저장 시 가장 오래된 항목 축출 — SPA 장기 세션 Detached DOM 메모리 누수 방지).
- **FR-5 (T-02, 순환 입력)**: Pick hover 중 `Alt(macOS Option)+휠` 위(`deltaY<0`)/`↑` = 부모 층, `Alt+휠` 아래(`deltaY>0`)/`↓` = 자식 층으로 현재 층을 1단계 이동하고, 하이라이트와 라벨이 즉시 갱신된다. 양 끝에서는 이동하지 않는다(clamp). macOS 트랙패드 등 연속 `wheel` 이벤트의 과민 순환을 방지하기 위해 **누적 `deltaY` 임계값(초안 40~60px당 1층 이동) + 짧은 쿨다운**을 적용한다.
- **FR-6 (T-02, 입력 가로채기 범위)**: `Alt+휠`·`↑↓`의 `preventDefault`는 Pick 모드 중에만 수행하고, `wheel` 리스너는 `{passive:false}`로 Pick 모드 진입 시 부착·종료 시 즉시 해제한다. Alt 없는 휠은 가로채지 않는다.
- **FR-7 (보안, 합성 이벤트)**: `Alt+휠`·`↑↓`·우클릭·hover·클릭 확정·팝업 항목 클릭은 `event.isTrusted === false`이면 무시한다(`INT-20261206-185958` rAF 루프 통합 후에도 동일 유지 — D-05).
- **FR-8 (T-02, 라벨)**: 순환 중 라벨은 현재 층의 DOM 라벨(`tag#id.cls`) + 크기(`W×H`)를 `textContent`로 표기하고, 같은 요소에 대해 팝업 열기·확정 시 MAIN에서 이미 조회·캐시된 컴포넌트명이 있으면 병기한다(§6.5, Q3 확정). 순환 입력으로 MAIN 조회를 발생시키지 않는다(D-03 유지).
- **FR-9 (T-03, 층 목록 팝업)**: Pick 중 우클릭(contextmenu, `isTrusted`) 시 기본 메뉴를 막고 오버레이 host Shadow DOM 내부에 "이 지점의 층 목록" 팝업을 연다. 항목 = `elementsFromPoint` 후보(자기 요소 제외) + MAIN 1회 조회한 componentChain 이름. 항목 hover 시 하이라이트 미리보기, 클릭 시 해당 층으로 확정(FR-1 `source: 'stack'` 경로), Escape·바깥 클릭 시 닫힘.
- **FR-10 (보안, 비신뢰 입력)**: MAIN에서 수신한 층 목록·컴포넌트명은 수신 측 파서로 검증하고 크기 상한(§6.4)을 넘으면 절단·거부한다. 팝업·라벨 문자열은 `textContent`로만 삽입한다(`innerHTML` 금지). 검증 위치는 extension 내부 수동 파서(`E/lib/messages/schemas.ts` 방식, 타입·길이·개수 상한)로 확정 — shared 변경 0(Q2 확정).
- **FR-11 (T-04, Breadcrumb 하이라이트)**: Breadcrumb 층 클릭(`handleChainSelect`) 시 편집 대상 변경과 함께 해당 층 요소의 rect로 2D 하이라이트를 이동한다(기존 `sendHighlight2D` → `highlight.show(rect,nodeId)` 경로 재사용). rect는 MAIN이 `install.ts:135`에서 고른 층 요소의 rect를 `EditContextResult.rect?`로 반환하고, extension 내부 파서가 shared `LayerRectSchema`로 검증한다(Q1 확정). rect 부재·검증 실패·뷰포트 밖·0크기(`width===0 || height===0`) 시 하이라이트 이동을 생략한다(편집 대상 변경은 유지).
- **FR-12 (D-02 재사용성)**: 식별자 해석 함수(식별자 → 요소)는 경로 독립 함수로 분리하고, 3D 노드가 뷰포트 밖/가려짐으로 `(x, y)` `elementsFromPoint` 불가한 점을 고려해 `LAYER_SELECTION_SOURCES` 유니언을 추후 `'snapshot-node'` 등 비좌표 식별자로 확장 가능하도록 설계하며 해석 함수 인터페이스를 좌표 비의존 분기 가능하게 정의해 INT-20261206-005146 3D 경로가 재사용할 수 있어야 한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (성능, 16ms 예산)**: 층 순환 입력 1회 → 하이라이트 갱신 완료까지 ≤ 16ms(1프레임). 값은 초기 예산이며 **실측으로 확정**(측정: `performance.now()` 계측, fixture 5~10단 중첩, plan §2 Step 7). 실측 초과 시 §9 리스크 R-3 대응.
- **NFR-2 (P2 후보 캐시 · D-05 rAF 루프 단일화)**: `INT-20261206-185958`(일반 hover `pointermove` rAF)을 먼저 구현하고, T-02 후보 계산 rAF는 `185958`의 단일 rAF 루프 위에 통합한다(중복 rAF 루프 금지, `event.isTrusted` 확인 유지). `elementsFromPoint` 후보 목록은 포인터가 임계 거리(초안 4px, 실측 조정) 이상 이동하거나 페이지 `scroll`·`resize` 이벤트가 발생하기 전까지 재사용하고, rAF 1회 계산 시 후보 요소의 `rect`도 함께 캐싱해 순환 중 반복 `getBoundingClientRect()` 호출로 인한 레이아웃 스래싱을 방지한다.
- **NFR-3 (P3 휠 리스너 수명)**: `wheel {passive:false}` 리스너는 Pick 모드 중에만 존재한다(종료·탭 이동·destroy 시 해제, 단위 테스트로 해제 확인).
- **NFR-4 (P7 MAIN·ISOLATED 캐시 상한)**: MAIN `pickFiberByPickId` 및 ISOLATED `picks` Map(`E/lib/messages/install-content.ts:130`) 모두 pickId 키 캐시 LRU 20건 상한(FR-4, SPA 장기 세션 Detached DOM 메모리 누수 방지). 현재 두 Map 모두 상한 없음은 확정 사실.
- **NFR-5 (D-03 world 간 왕복 최소화)**: 순환(휠·키) 입력마다 MAIN 조회 0회. MAIN 조회는 팝업 열기 1회·확정 1회로 한정.
- **NFR-6 (S3 비신뢰 입력)**: MAIN 유래 데이터 extension 내부 파서 검증(타입·길이·개수 상한, Q2 확정) + `textContent` 삽입(FR-10).
- **NFR-7 (S4 합성 이벤트)**: `isTrusted` 검사(FR-7). 근거: 오버레이 `attachShadow({mode:'open'})`(`host.ts:21-36`)로 페이지 스크립트가 합성 이벤트 주입 가능.
- **NFR-8 (S5 식별자 검증)**: 범위 검사 + `pickId` 바인딩 + 이전 Pick 식별자 재사용 거부(FR-3).
- **NFR-9 (NFR-04 계승 · D-06)**: 페이지 DOM 쓰기는 오버레이 host 1개로 한정(`host.ts:2`) — 팝업도 host Shadow DOM 내부이며, 대상 페이지 요소에 `data-*` 속성 마킹을 금지한다.
- **NFR-10 (자기 요소 제외)**: 기존 pick-guard 자기 요소 제외(`pick-guard.ts:13-32`, MAIN `isOwnCollectorElement` `install.ts:43-73`) 유지.
- **NFR-11 (호환)**: `layerSelection` 미포함 요청은 기존 좌표 hit-test 동작과 동일(하위 호환). 기존 `layerIndex` 의미 불변.
- **NFR-12 (인코딩·컨벤션)**: UTF-8 No BOM·LF, `as const` 유니언(`enum` 금지), `import type`, named export, 단위 테스트는 대상 옆 `*.test.ts(x)`(AGENTS.md §4-3·§4-5).

## 6. 인터페이스 · 데이터 스키마
> **확정**(D-04·D-06, 2026-12-06 사용자 답변·교차 검토 승인): ① T-04 rect는 `EditContextResult.rect?`로 MAIN 반환(Q1) ② 검증 위치는 extension 내부 타입·수동 파서 확장, `packages/shared` 변경 0(Q2) ③ 순환 라벨 규칙 §6.5(Q3) ④ 층 식별은 요소 참조·data 속성 마킹 없이 확정 좌표 + 조상 깊이 오프셋(`source: 'chain'`) / 팝업 후보 인덱스(`source: 'stack'`)로 MAIN 재현(D-06). **초안**: 그 밖의 필드명·오류 코드·상한 수치·파일 배치(구현 설계 단계 `zAgent-code-planner`가 확정).

### 6.1 층 식별자 `LayerSelection` (방향 확정 D-06 / 세부 필드 초안, `E/lib/messages/types.ts` 또는 `E/lib/pick/run-pick.ts`)
```ts
export const LAYER_SELECTION_SOURCES = ['chain', 'stack'] as const;
// 추후 INT-20261206-005146(3D)에서 비좌표 식별자(예: 'snapshot-node') 확장 가능하도록 판별 유니언으로 설계
export type LayerSelectionSource = (typeof LAYER_SELECTION_SOURCES)[number];
export type LayerSelection =
  | {
      source: 'chain' | 'stack'; // 'chain' = 확정 좌표 기준 요소의 parentElement 조상 깊이 오프셋(순환, D-06), 'stack' = elementsFromPoint 후보(팝업)
      index: number;             // 0 이상 정수, < 64(MAX_LAYER_DEPTH). chain: 0=기준(최심) 요소, +1=parentElement 조상 / stack: 후보 배열 인덱스
    };
// 해석 함수 인터페이스(FR-12): 좌표 기반('chain'|'stack')과 비좌표 기반(추후 'snapshot-node')을 source로 분기 가능하게 point를 선택 인자/컨텍스트로 분리
export type ResolveLayerTargetInput = {
  selection: LayerSelection;
  point?: { x: number; y: number };
};
```
- 기준 요소: `'chain'`·`'stack'` 경로에서는 확정 좌표 `(x,y)`의 `elementsFromPoint` 결과에서 자기 요소(ISOLATED `isOwnOverlayElement` / MAIN `isOwnCollectorElement`) 제외 후 첫 요소.
  - `'chain'`(순환 확정, D-06): 기준 요소에서 `parentElement`를 `index`회 상향 탐색해 동일 요소를 MAIN에서 재현한다. 중간 조상이 `pointer-events:none`이거나 `overflow`로 잘려 `elementsFromPoint`에 포함되지 않아도 정확히 재현되며, 요소 참조 전달·`data-*` 속성 마킹(NFR-04 위반)이 필요 없다. (폐기 대안: `elementsFromPoint` 후보 인덱스 단독 전달, `data-*` 속성 마킹.)
  - `'stack'`(팝업 확정): `(x,y)`의 `elementsFromPoint` 후보 배열(자기 요소 제외)에서 `index`번째 요소를 선택한다.
  - 추후 3D 비좌표 경로(`'snapshot-node'`): `(x, y)` `elementsFromPoint`를 거치지 않고 해석 함수 내부 분기에서 직접 요소를 조회한다(D-02).
- **기존 `layerIndex`(componentChain owner 인덱스, 0=leaf, 최대 64)와 별개 필드** — 혼용 금지(DOM 깊이 ≠ owner 인덱스).

### 6.2 메시지 확장 (초안)
| 위치 | 현재 | 추가 |
| :--- | :--- | :--- |
| `PickRequestPayload`(`run-pick.ts:14-20`) | `{requestId,x,y,scope?}` | `layerSelection?: LayerSelection` |
| `isPickRequestPayload`(`run-pick.ts:34-48`) | 수동 가드 | `layerSelection` 형식·범위 검사 |
| `EditContextRequestPayload`(`types.ts:48-54`) | `{pickId, layerIndex?, point?}` | 변경 없음 — MAIN이 `pickId` 바인딩 요소로 해석(FR-2) |
| `EditContextResult`(`types.ts:76-90`) | rect 없음 | **확정(Q1)** `rect?: LayerRect` — MAIN `install.ts:135` 층 요소 rect, `parseEditContextResult`(`schemas.ts:155-212`)에서 shared `LayerRectSchema`(`S/src/schemas/layer-3d.ts:5-10`) 재사용 검증 |
| controller `onPick`(`controller.ts:18`) | `(point: PickPoint) => void` | `(point: PickPoint, selection?: LayerSelection) => void` |
| 신규 extension 내부 메시지(팝업 이름 조회) | 없음 | `LAYER_STACK_REQUEST {requestId,x,y}` → `LAYER_STACK_RESULT {requestId, items: {index, componentName?}[]}` (이름 1회 조회, D-03) — **확정(Q2)**: extension 내부 메시지로 한정, shared `CORE_BRIDGE_MESSAGE_TYPES` 등록 안 함(필드는 초안) |

### 6.3 MAIN·ISOLATED 저장소 (초안)
- MAIN `pickFiberByPickId`(`install.ts:77`) → LRU 20(삽입·조회 시 최근 갱신, 초과 시 최고령 축출). 확정 요소도 같은 키·같은 LRU로 보관(`pickId → {fiber, element}`).
- ISOLATED `picks` Map(`install-content.ts:130`) → 동일하게 LRU 20 상한 적용(21번째 저장 시 최고령 축출, SPA 장기 세션 Detached DOM 메모리 누수 방지).
- 미보유 `pickId` 요청 → 오류 결과(코드 초안 `PICK_EXPIRED`), 좌표 폴백 금지(FR-3).

### 6.4 크기 상한 (수치 초안, 검증 위치 확정 — Q2: extension 내부 파서)
- 층 목록 항목 ≤ 64(`MAX_LAYER_DEPTH`), 컴포넌트명 ≤ 128자(초과 절단), `layerSelection.index` < 64.

### 6.5 순환 라벨 규칙 (확정 — Q3)
- 순환 중: `tag#id.cls` + ` W×H`(DOM 정보만, MAIN 조회 0 — D-03·NFR-5).
- 캐시 병기: 같은 요소에 대해 팝업 열기·확정 시 MAIN에서 조회·검증된 컴포넌트명이 ISOLATED 캐시에 있으면 함께 표기(형식 초안: `<ComponentName> · tag#id.cls W×H`). 캐시 키·수명은 초안(후보 캐시 무효화와 동기).
- 모든 문자열은 `textContent` 삽입(FR-10).

## 7. 예외 · 엣지 케이스
- **E-1 후보 변동·스크롤/리사이즈**: 순환 중 DOM 변경(리렌더)으로 체인이 바뀌면 다음 rAF(`185958` 통합 rAF 루프, D-05)에서 후보·`rect` 재계산, 현재 인덱스는 새 길이로 clamp. 페이지 `scroll`·`resize` 발생 시 후보 캐시(포함 `rect` 캐시)를 즉시 무효화한다.
- **E-2 MAIN 해석 불일치 · `pointer-events:none`/overflow (D-06)**: `parentElement` 순환으로 선택한 조상 층이 `pointer-events:none` 또는 `overflow` 클리핑으로 `elementsFromPoint` 목록에 없더라도 `source: 'chain'`(확정 좌표 기준 요소 + 조상 깊이 오프셋)으로 MAIN에서 동일 조상 요소를 재현한다. 기준 요소 자체가 불일치하거나 `index`가 조상 체인/후보 길이를 초과 → FR-3 오류(조용한 다른 층 확정 금지). 오버레이 host 자체가 MAIN `elementsFromPoint`에 잡히지 않도록 `isOwnCollectorElement` 제외 필수(현 `run-pick.ts:79-80`은 자기 요소 제외 없음 — 식별자 경로에서는 제외 적용).
- **E-3 이전 Pick 재사용**: 이전 `pickId` 또는 LRU 축출된 `pickId`의 식별자 → 거부.
- **E-4 합성 이벤트**: `isTrusted=false` 입력은 무시(상태 변화 0).
- **E-5 Alt 미누름 휠**: 가로채지 않음(페이지 스크롤 유지). Pick 비활성 시 `↑↓` 가로채지 않음.
- **E-6 macOS·트랙패드 휠**: Alt=Option(`event.altKey`). Option+휠이 OS 수평 스크롤로 해석되는 환경은 `deltaX` 무시·`deltaY`만 사용(실측 확인 — R-4). 트랙패드 연속/관성 `wheel` 이벤트 과민 순환은 누적 `deltaY` 임계값(초안 40~60px당 1층) + 짧은 쿨다운으로 방지한다(FR-5).
- **E-7 우클릭 Pick 비활성**: Pick 모드 밖 우클릭은 기본 메뉴 유지(가로채지 않음).
- **E-8 팝업 열린 중 입력**: 순환 입력은 팝업 닫힘 전까지 무시 또는 팝업 내 포커스 이동(구현 설계 확정), Escape는 팝업 먼저 닫음.
- **E-9 lastPickPoint**: MAIN `install.ts:75`·`:123`, ISOLATED `install-content.ts:141`·`:154`·`:601-602`(3D 스냅샷 기준점)는 커서 좌표 그대로 유지 — 층 확정 결과와 무관한 좌표 기준으로 남는다(층 요소 rect 중심으로 바꾸지 않음).
- **E-10 확정 후 하이라이트**: `disable()`이 하이라이트 숨김(`controller.ts:130-137`) 동작 유지, 확정 층 표시는 Breadcrumb/T-04 경로로.
- **E-11 컴포넌트명 없음**: React Fiber 없는 요소·조회 실패 시 DOM 라벨(tag#id.class)로 대체.
- **E-12 MAIN 응답 위조·과대**: 상한 초과·형식 위반 → 절단/거부 후 DOM 라벨만 표시.
- **E-13 open Shadow DOM / Web Component 경계**: 범위 밖(light DOM 한정) — Shadow host 단위까지만 순환·선택하며 내부 ShadowRoot로 관통하지 않는다.
- **E-14 T-04 비가시 rect**: Breadcrumb 클릭 시 반환된 `EditContextResult.rect`가 뷰포트 밖이거나 0크기(`width === 0 || height === 0`)이면 하이라이트 이동을 생략한다(편집 대상 변경은 유지).

## 8. 수용 기준 (AC-n)
> 검증 환경: INT-20261204-014558 fixture(E2E 하네스 `e2e/`, `pnpm test:e2e`) + 단위 테스트.
- **AC-1 (intent ①)**: Pick hover 중 `Alt+휠`·`↑`(부모)/`↓`(자식)로 커서 아래 층을 순환하며 하이라이트·라벨(`tag#id.cls`+크기, 캐시된 컴포넌트명 있으면 병기 — Q3)이 이동한다. 단위: controller 테스트에서 신뢰 이벤트 1회당 인덱스 ±1·clamp, 누적 `deltaY` 임계값(40~60px당 1층)·쿨다운 동작, `scroll`/`resize` 시 후보 캐시 무효화, `INT-20261206-185958` 단일 rAF 루프 위 통합(중복 rAF 루프 0건, D-05), 순환 입력 중 MAIN 조회 0회, 캐시 이름 유무별 라벨 문자열 확인.
- **AC-2 (intent ②)**: 우클릭 시 Shadow DOM 오버레이에 "이 지점의 층 목록"(elementsFromPoint 후보 + componentChain 이름) 팝업, 항목 hover 시 하이라이트 미리보기, 클릭 시 확정. 페이지 DOM에 host 외 노드 추가 0건.
- **AC-3 (intent ③ · D-06)**: 순환(`source: 'chain'`, `pointer-events:none`·`overflow` 조상 포함)/목록(`source: 'stack'`)으로 고른 층이 요소 참조·data 속성 마킹 없이 그대로 편집 대상(EditContext 결과 요소)이 되며, 같은 좌표 재 hit-test 결과로 바뀌지 않는다(PICK_REQUEST·EDIT_CONTEXT_REQUEST 두 경로 모두 검증).
- **AC-4 (intent ④)**: Breadcrumb 층 클릭 시 2D 하이라이트가 MAIN이 반환한 `EditContextResult.rect`(해당 층 rect)로 이동한다(Q1). 단위: `parseEditContextResult`가 유효 rect 수용·형식 위반 rect 거부, rect 부재·뷰포트 밖·0크기(`width===0 || height===0`) 시 하이라이트 요청 미발생(편집 대상 변경 유지).
- **AC-5 (intent ⑤)**: fixture 5~10단 중첩에서 목표 층을 Pick 후 추가 조작 3회 이내로 선택한다.
- **AC-6 (보안 S4)**: `isTrusted=false` 합성 `wheel`·`keydown`·`contextmenu`·`click`·`pointermove` 주입 시 층·확정 상태 변화 0(단위 테스트).
- **AC-7 (보안 S5)**: 범위 밖 index(-1, 64, 비정수), 미보유/축출 `pickId` 요청은 거부 결과를 반환하고 다른 층을 확정하지 않는다(단위 테스트).
- **AC-8 (보안 S3)**: extension 내부 파서 기준(Q2), 컴포넌트명에 `<img onerror>` 등 HTML 문자열 주입 시 팝업·라벨에 문자 그대로 표시, 요소 생성 0. 129자 이상은 128자로 절단, 65개 이상 항목은 64개로 제한.
- **AC-9 (P3·P7)**: Pick 종료 후 `wheel` 리스너 0개(제거 호출 확인), MAIN `pickFiberByPickId` 및 ISOLATED `picks` Map 각각 21건 저장 시 크기 20 유지·최고령 축출.
- **AC-10 (NFR-1)**: 순환 1회 처리 시간 실측값이 기록되고 ≤ 16ms(초과 시 수치·대응을 result에 기록하고 예산 재확정).
- **AC-11 (회귀)**: `pnpm --filter @csspicker/extension test`, `pnpm lint`, `pnpm typecheck` Exit 0, `layerSelection` 없는 기존 Pick 흐름 테스트 통과.

## 9. 가정과 리스크
### 가정
- A-1: ISOLATED와 MAIN은 같은 DOM을 보므로 같은 자기 요소 제외 규칙이면 같은 `elementsFromPoint` 기준 요소 및 `parentElement` 체인을 얻는다.
- A-2: PICK_REQUEST·EDIT_CONTEXT_* payload는 extension 내부 타입이므로(`run-pick.ts:12` 주석, `S/src/schemas/bridge.ts:6-11` `payload: z.unknown()`) 식별자 추가는 shared 스키마 변경 없이 가능.
- A-3: 신규 `LAYER_STACK_*` 메시지는 extension 내부 메시지로 한정하고 `CORE_BRIDGE_MESSAGE_TYPES`(`S/src/schemas/bridge.ts:14-18`)에 등록하지 않는다(Q2 확정) — 기존 extension 내부 중계(EDIT_CONTEXT_* 방식)로 전달. 구현 중 전달 불가 판명 시에만 shared 변경 → Tier 3 상향(plan §5).
- A-4: INT-20261204-014558 fixture에 5~10단 중첩 페이지가 없으면 E2E Step에서 fixture 페이지를 추가한다(e2e 범위).
- A-5: `INT-20261206-185958`(일반 hover `pointermove` rAF)은 본 intent T-02 착수 전 선행 구현된다(D-05).
### 리스크
- R-1: 휠 `passive:false` 리스너가 Pick 종료 후 잔존하면 페이지 스크롤 성능 저하 → NFR-3·AC-9.
- R-2: 양 world 후보 불일치(`pointer-events:none`·`overflow` 포함)로 잘못된 층 확정 → `source: 'chain'`(확정 좌표 기준 요소 + `parentElement` 조상 깊이 오프셋, D-06) + FR-3 거부 + E2E 두 경로 검증.
- R-3: 16ms 초과(깊은 DOM, 잦은 리렌더) → 캐시 임계·`185958` 단일 rAF 합침 튜닝, 실측으로 예산 재확정.
- R-4: macOS Option+휠 브라우저 해석 차이 → 실측 후 `deltaY`/`deltaX` 처리 확정.
- R-5: `INT-20261206-185958` 미구현 상태에서 T-02를 착수하면 `controller.ts` `pointermove`에 중복 rAF 루프가 생길 위험 → plan §2 Step 4 착수 전 `185958` 선행 구현 게이트 확인(D-05).
- R-6: Q2 확정으로 shared zod 미채택 — 구현 중 shared 변경 불가피 판명(A-3 불성립 등) 시 AGENTS.md §4-2(core-contract spec §6 선행 갱신) + Tier 3 상향(plan §5).
- R-7: D-02 재사용 계약을 005146이 따르지 않으면 3D 경로에 재 hit-test 잔존 → FR-12로 함수 분리.

### 인계 충실성 대조표 (11범주)
| # | 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 원 요구 | 배경 `원 요구` | §1 원 요구 | §1 | 통과 |
| 2 | 문제 | 문제 | §1 | §1 | 통과 |
| 3 | 제안 결과(AC ①~⑤, ① 라벨 Q3 갱신) | 제안 결과 | §8 AC-1~AC-5·§6.5 | §2 Step 4·5·§3·§4 | 통과 |
| 4 | 영향 사용자·시스템 | 영향 사용자 및 시스템 | §1·§3 | §2·§5 | 통과 |
| 5 | 제약(NFR-04·pick-guard·S3(Q2 extension 파서)·S4·S5·P2·D-05 rAF 통합·D-06 층 식별 리스크·P3·P7·16ms·macOS·인코딩) | 제약 | §5 NFR-1~12·§4 FR-1·FR-6·FR-7·FR-10 | §1·§2·§4·§5 | 통과 |
| 6 | 결정 D-01~D-06 | 배경 `D-01`~`D-06` | §1 확정 결정·§4 FR-1·FR-7·FR-8·FR-10·FR-11·FR-12·§5 NFR-2·NFR-5·NFR-9·§6·§7 E-2·§10 | §1·§2·§5·§6 | 통과 |
| 7 | 코드 참조 `경로:라인` | 배경 `참조` 5줄 + 영향 시스템 | §3 표(±0행 재확인 인용, `layer-target.ts:12-42`=3함수·`:9` 상수, `App.tsx:858-870`⊂`:851-875`) | §2 | 통과 |
| 8 | 범위 밖·전제 | 배경 `범위 밖·전제` | §2 Out-of-scope | §5 | 통과 |
| 9 | 환경·재현 | 배경 `환경·재현` | §8 검증 환경·§9 A-4 | §4 | 통과 |
| 10 | 인계 지시(T-01부터, Tier는 planner) | 배경 `인계 지시` | §2 | §1·§2 Step 순서 | 통과 |
| 11 | 관련 intent(`185958` 포함)·태스크 T-01~T-04 | 배경 `관련 intent`·작업 | §2·§5 NFR-2·FR-12 | §1·§2·§3 매핑·§5 | 통과 |
- 원문 보존: 수치(16ms·64·20건·5~10단·3회)·명령(`pnpm --filter @csspicker/extension test`·`pnpm lint`·`pnpm typecheck`·`pnpm test:e2e`)·`경로:라인`·ID(`INT-20261206-185958` 포함) 원문 유지. intent P7 "(추론)"은 researcher 확인으로 "상한 없음 확정"으로 기록(intent.md 무수정).
- 원문 보존(Q1~Q3·D-05·D-06): 사용자 답변·승인 원문 토큰(`EditContextResult.rect?`·`install.ts:135`·`types.ts:76-90`·`schemas.ts:155-212`·`LayerRectSchema`(`S/src/schemas/layer-3d.ts:5-10`)·`tag#id.cls`·shared 변경 0·Tier 2·`INT-20261206-185958`·중복 rAF 루프 금지·`event.isTrusted`·`pointer-events:none`·overflow·data 속성 마킹 금지·확정 좌표 + 조상 깊이 오프셋) 유지, 신규 `경로:라인` 추가 0건.
- 모의 독해: 새 세션이 spec/plan만으로 T-01부터 Step 1~7을 순서대로 착수 가능 — §10 미해결 0건(Q1~Q3 확정) 및 D-05(`185958` 선행·rAF 통합)·D-06(`source: 'chain'` 조상 깊이 오프셋) 반영 완료 → **통과**(구현 착수는 사용자 명시 지시 후).

## 10. 미해결 질문 (Open questions)
- [x] Q1. T-04 하이라이트 rect 확보 방식 — (a) MAIN `install.ts:135`에서 고른 층 요소의 rect를 `EditContextResult`에 `rect?` 추가해 반환 → SidePanel `sendHighlight2D` 재사용 / (b) ISOLATED에서 층 요소 재탐색. 권장: (a) — ISOLATED에는 Fiber가 없어 owner 층 요소를 직접 알 수 없음. → 답변: (a) MAIN이 rect 반환 (권장) — `EditContextResult.rect?`, extension 내부 타입(`types.ts:76-90`)·파서(`schemas.ts:155-212`) 확장, shared `LayerRectSchema`로 검증 (2026-12-06)
- [x] Q2. MAIN 데이터 검증 위치 — (a) intent 제약 문구 그대로 `@csspicker/shared`에 신규 zod 스키마 추가(AGENTS.md §4-2: core-contract spec §6 선행 갱신, Tier 3 상향) / (b) extension 내부 수동 파서 강화(크기 상한·형식 검사, 기존 `E/lib/messages/schemas.ts` 방식)로 대체. 권장: (b) — 현재 EDIT_CONTEXT_*는 extension 내부 수동 파서이며 shared 변경 0 유지. → 답변: (b) extension 내부 파서 (권장) — 타입·길이·개수 상한 검증, shared 변경 0, Tier 2 유지 (2026-12-06)
- [x] Q3. 순환 중 라벨 표시명 — AC ① "컴포넌트명+크기"와 D-03 "컴포넌트명은 팝업 열기·확정 시에만 MAIN 1회 조회"가 충돌. (a) 순환 중 DOM 라벨(tag#id.class)+크기, 팝업/확정에서 조회한 이름이 캐시돼 있으면 병기 / (b) 순환마다 MAIN 조회로 컴포넌트명 표시(D-03 번복). 권장: (a) — D-03·NFR-5(world 왕복 0) 유지. → 답변: (a) DOM 라벨+크기, 캐시 이름 병기 (권장) — `tag#id.cls`+크기, D-03 유지 (2026-12-06)
