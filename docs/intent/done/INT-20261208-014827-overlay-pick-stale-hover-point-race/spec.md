# Spec: overlay Pick 시 stale hover 좌표(cachedPoint) 우선 사용 레이스 수정
- Intent: [INT-20261208-014827](intent.md) | Status: planned | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T12:12:58+09:00

## 1. 개요
- 원 요구(intent 원문): overlay pick 시 stale hover 좌표(`cachedPoint`) 우선 사용 레이스 수정 — hover 반영 전 큰 이동 직후 같은 프레임 click 시 실사용자도 잘못된 대상 pick. (출처: `docs/intent/done/INT-20261207-213138-hover-portal-pick-flake/result.md` 잔여 리스크 ①, 사용자 결정 2026-12-08 "제품 잠재 레이스 → 신규 intent 등록")
- 문제: `packages/extension/lib/overlay/controller.ts:409-414` 체인 분기는 hover 체인(`chainCandidates`)이 있으면 클릭 좌표와 무관하게 `const pickPoint: PickPoint = cachedPoint ?? { x: event.clientX, y: event.clientY };`(`:410`)로 `cachedPoint`를 우선 사용한다. `cachedPoint`는 `updateHover`(`:210-253`, 갱신 `:241`)에서만 바뀌고 `updateHover`는 rAF 예약(`:282-283`)된 `flushHover`(`:255-264`)에서만 호출된다. click은 `pendingPoint`(`:105`)를 보지 않으므로, 큰 이동 직후 같은 프레임 click이면 이전 hover 위치의 요소가 Pick 된다.
- 관측(intent 원문): 실패 원문 `PICK_REQUEST {"x":1205.59765625,"y":643.01171875,"layerSelection":{"source":"chain","index":0}}` → `fiberKey "unknown"`·textSnippet `CSSPicker Fixture React 19 + Tailwind v4`·warning `react-fiber-not-found`, 성공 원문 `PICK_REQUEST {"x":353,"y":200}` → `UpgradeButton.tsx:3:26`.
- 확정 방향(intent 미해결 질문 답변 2026-12-08): D-02 (c) 거리 검증 후 폴백 — `cachedPoint`↔클릭 좌표 거리가 기존 `POINTER_MOVE_THRESHOLD_PX`(`:11` `export const POINTER_MOVE_THRESHOLD_PX = 4;`) 이내면 `cachedPoint`·선택 층 인덱스 유지, 초과 시 클릭 좌표로 체인 재해석·인덱스 0 리셋.
- 인계 지시(intent 원문): `z_skill_intent_to_specplan`으로 spec/plan 작성 전 미해결 질문(우선 규칙)을 확정하고, 착수 시 `controller.test.ts`에 "pending hover 미반영 상태 click" 실패 테스트를 먼저 추가한 뒤 수정한다.

## 2. 범위 (In-scope / Out-of-scope)
- In-scope
  - `packages/extension/lib/overlay/controller.ts` `onClick`(`:390-423`) 체인 분기(`:409-414`)에 `cachedPoint`↔클릭 좌표 거리 검증 및 초과 시 클릭 좌표 체인 재해석 추가.
  - `updateHover`(`:210-253`) 인라인 체인 계산(`:222-243`)을 하이라이트 표시와 분리된 내부 헬퍼로 추출해 hover·click 양쪽에서 재사용(동작 불변).
  - `packages/extension/lib/overlay/controller.test.ts` 단위 테스트 추가(임계 이내·초과, pending hover 미반영 click, 층 인덱스 보존·리셋).
  - 기존 E2E 전체 회귀 실행.
- Out-of-scope (intent `범위 밖·전제`·`제약`)
  - E2E 하네스 변경(`e2e/support/ui.ts` `hoverPickTarget` 대기 유지·제거 금지), 신규 E2E 재현 시나리오 추가.
  - `packages/shared` 계약 변경, `LayerSelection`(`source: 'chain'`·`index`) 계약 변경, `PickRequestPayload`(`packages/extension/lib/pick/run-pick.ts:19-26`) 변경.
  - 층 순환 UX 재설계, 우클릭 stack 경로(`stackElementsAt` `:131-145`, `onContextMenu` `:349-388`, LayerSelection stack 생성 `:190`).
  - hover throttle(`INT-20261206-185958`) 단일 rAF 코얼레싱 구조 변경, 비체인 경로(`:416-422`) 동작 변경.
- 전제: 레이스는 E2E 로그로 관측됐으나 실사용 재현율은 미측정이다(intent).

## 3. 영향 시스템 · 모듈 · 데이터
- 제품 코드 `packages/extension/lib/overlay/controller.ts`(528행, HEAD `8cf5145`, ±0행 재확인)
  - `:11` `export const POINTER_MOVE_THRESHOLD_PX = 4;` — 사용처 `:217` 1곳.
  - 상태: `:105` `pendingPoint`, `:106` `lastPointerPoint`, `:110` `cachedPoint`, `:111` `chainCandidates`, `:112` `currentChainIndex`.
  - `targetAt` `:147-164`, `invalidateCache` 내 리셋 `:197`, `cancelPendingFrame` `:202-208`.
  - `updateHover` `:210-253`: `:214-218` 조기 반환(`Math.hypot(point.x - cachedPoint.x, point.y - cachedPoint.y) < POINTER_MOVE_THRESHOLD_PX`, strict `<`, 임계 이내 이동 중 `cachedPoint` 앵커 고정), `:222-229` base null 시 리셋·`highlight.hide`, `:231-239` parentElement 상향·`isExcluded` 중단·`MAX_LAYER_SELECTION_INDEX`(=64, `packages/extension/lib/pick/layer-selection.ts:1`) 미만 push, `:241-243` `cachedPoint = point; chainCandidates = candidates; currentChainIndex = 0;`, `:244-252` `highlight.show`.
  - `flushHover` `:255-264`, `scheduleHoverFrame` `:266-297`(requestFrame→rAF→setTimeout(0), `frameScheduled` 가드 `:267-270`, rAF 예약 `:282-283`).
  - `stepLayer` `:303-307`(clamp) ← onWheel `:345`, ArrowUp `:444`, ArrowDown `:449`.
  - `onPointerMove` `:315-323`(`lastPointerPoint = pendingPoint`, `scheduleHoverFrame()`).
  - `onClick` `:390-423`: `:391` untrusted return, `:394-402` layerMenu, `:404-405` preventDefault/stopImmediatePropagation, `:406` button≠0 return, `:409-414` 체인 경로(`:411` `{ source: 'chain', index: currentChainIndex }`, `controller.disable(); deps.onPick(pickPoint, selection);`), `:416-422` 비체인 경로(`targetAt(clientX,clientY)` null이면 return, 아니면 `deps.onPick(point)` selection 없음).
  - `onScrollOrResize` `:457` `invalidateCache()` + `:458-461` 재예약, `disable` `:492-503`(`cancelPendingFrame()`·`invalidateCache()`).
- 테스트 `packages/extension/lib/overlay/controller.test.ts`(978행, vitest, `packages/extension/vitest.config.ts` environment 'happy-dom')
  - 헬퍼: `asTrusted`(`lib/testing/trusted-event.ts`), `createHighlightDouble` `:7-13`, `mockRect` `:15-29`, `createWheelEvent` `:31-38`, `createFrameQueue` `:40-76`. rAF는 deps `requestFrame/cancelFrame` 주입, 요소는 `elementsAt`/`elementAt` 주입 — 좌표별 분기 주입 사례 없음(신규 테스트는 `elementsAt: (x,y)=>...` 필요).
  - 기존 케이스: `:85`(`:120` onPick `({x:5,y:7},{source:'chain',index:0})`), `:210` AC-1 코얼레싱, `:258` AC-2, `:355` AC-3, `:387`/`:423`/`:478` AC-4, `:523` Alt+wheel/ArrowUp/Down(`:677` `({x:20,y:20},{source:'chain',index:1})`), `:681` AC-9, `:727` AC-6, `:792` stack(`:918`), `:924` NFR-1 100 steps 16ms. pending 미반영 click·큰 이동 후 click 케이스 없음.
- 소비처(읽기 전용): `packages/extension/lib/messages/install-content.ts:186` `createPickController`, onPick `:193-207`(selection 있을 때만 `layerSelection` 전달), `:595` `cached?.layerSelection` 사용. `packages/extension/lib/pick/run-pick.ts:19-26` `PickRequestPayload`, 가드 `:49-62`, `:99` `payload.layerSelection !== undefined` 분기.
- 계약: `packages/shared/src/schemas/bridge.ts:15` 타입 문자열만, runtime `packages/extension/lib/constants.ts:22` — shared 계약 변경 불필요.
- E2E 회귀 핵심: `e2e/tests/ui/layer-cycling.spec.ts` `:44` mouse.move, `:51-53` ArrowUp×3, `:60` 같은 좌표 click(거리 0 → 층 유지 필수), `:95-96`·`:130-133` 우클릭 stack. `e2e/tests/ui/layer-3d-planes.spec.ts:24` 사전 hover 없는 click. `e2e/support/ui.ts:251-279` `hoverPickTarget`, `:281-293` `pickFromSidePanel`(사용 spec 5종).
- 데이터: 영속 데이터·스키마 영향 없음.

## 4. 기능 요구사항 (FR-n)
- **FR-1 임계 이내 click 유지**: 체인 분기(`chainCandidates.length > 0`)에서 `cachedPoint`와 클릭 좌표(`event.clientX/Y`)의 거리가 `POINTER_MOVE_THRESHOLD_PX` 이내이면 기존 동작 그대로 `cachedPoint`를 Pick 좌표로, `{ source: 'chain', index: currentChainIndex }`(층 순환 결과 인덱스 보존)를 selection으로 `deps.onPick`에 전달한다. 거리 함수는 `updateHover`(`:217`)와 동일한 `Math.hypot`이며, 경계값 비교 연산자는 §10 Q3 확정값을 따른다(초안: hover 경로와 동일한 strict `<`).
- **FR-2 임계 초과 click 재해석**: 거리가 임계 이상이면 `cachedPoint`·`currentChainIndex`를 사용하지 않고 클릭 좌표로 체인을 재해석해(`targetAt`→parentElement 상향, `isExcluded` 중단, `MAX_LAYER_SELECTION_INDEX` 미만) 클릭 좌표 `{ x: event.clientX, y: event.clientY }`를 Pick 좌표로, 층 인덱스는 0으로 리셋해 `deps.onPick`에 전달한다. selection 전달 형식은 §10 Q1, 재해석 base가 null일 때 처리는 §10 Q2 확정값을 따른다.
- **FR-3 pending hover 무관 정확성**: click 시점에 rAF가 아직 실행되지 않아 `pendingPoint`가 미반영(`cachedPoint` stale)이어도 FR-1·FR-2 판정은 클릭 좌표 기준으로 수행되어, 사용자가 실제로 클릭한 요소가 Pick 된다. click 처리를 위해 pending rAF를 강제 flush하지 않는다(D-02 (b) 비채택).
- **FR-4 체인 빌드 헬퍼 추출**: `updateHover` `:222-243` 인라인 체인 계산을 하이라이트 표시(`:244-252`)와 분리된 `controller.ts` 내부(비 export) 헬퍼로 추출해 hover·click이 공유한다. hover 경로의 관측 동작(조기 반환 `:214-218`, base null 리셋·hide `:222-229`, `currentChainIndex = 0` `:243`, `highlight.show` 호출 인자)은 불변이다.
- **FR-5 비대상 경로 불변**: 사전 hover 없는 click(`chainCandidates` 비어 있음 → 비체인 경로 `:416-422`), 우클릭 stack 경로, layerMenu 경로(`:394-402`), untrusted/button≠0 조기 반환, `disable()` 정리 순서는 변경하지 않는다.
- **FR-6 회귀 테스트 선행**: `controller.test.ts`에 "pending hover 미반영 상태 click" 실패 테스트를 먼저 추가(수정 전 실패 확인)한 뒤 FR-1~FR-4를 구현한다(intent 인계 지시).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 코얼레싱 성능 보존**: `INT-20261206-185958` 단일 rAF 코얼레싱 특성을 유지한다 — `onPointerMove`(`:315-323`)·`scheduleHoverFrame`(`:266-297`)·`flushHover`(`:255-264`) 경로에 click 기인 추가 작업 없음, 기존 `controller.test.ts:210` AC-1 코얼레싱·`:924` NFR-1 100 steps 16ms 테스트 무수정 통과.
- **NFR-2 계약 불변**: `LayerSelection`·`PickRequestPayload`(`packages/extension/lib/pick/run-pick.ts:19-26`)·`packages/shared` 무변경. 변경 필요 시 AGENTS.md §4-2 순서·사전 승인(intent 제약).
- **NFR-3 비용**: 재해석은 임계 초과 click 1회당 체인 1회 계산(최대 64노드)으로 한정, 임계 이내 click은 추가 DOM 조회 0회.
- **NFR-4 규약**: UTF-8(No BOM)·LF·2-space, `import type`·named export·`.js` 확장자 규약은 extension(WXT) 기존 파일 관례 유지, 테스트는 대상 옆 `*.test.ts`(AGENTS.md §2·§4-3·§4-5).
- **NFR-5 하네스 불변**: `e2e/support/ui.ts` `hoverPickTarget`(`:251-279`) 대기를 유지하며 제품 수정 검증을 위해 제거하지 않는다(intent 제약).

## 6. 인터페이스 · 데이터 스키마
- 확정: 공개 API(`createPickController` 반환 컨트롤러, `deps.onPick(point, selection?)` 시그니처)·`POINTER_MOVE_THRESHOLD_PX` 값(4)·`LayerSelection`·`PickRequestPayload`·shared 스키마 변경 없음.
- 초안: 내부 헬퍼(예: `buildChain(x, y): CachedCandidate[] | null` 성격, 이름·반환형은 구현 재량) — `controller.ts` 내부 비 export, 하이라이트 부수효과 없음. 신규 파일·신규 export 없음.
- 초안(판정식): `d = Math.hypot(event.clientX - cachedPoint.x, event.clientY - cachedPoint.y)`; `cachedPoint !== null && d < POINTER_MOVE_THRESHOLD_PX` → FR-1, 그 외(체인 존재 시) → FR-2. `cachedPoint === null && chainCandidates.length > 0`은 `invalidateCache`·리셋 구조상 미발생이 기대되나 발생 시 FR-2로 처리(기존 `?? { x: event.clientX, y: event.clientY }` 폴백 의미 보존).
- 미확정: FR-2 selection 형식(§10 Q1), base null 처리(§10 Q2), 경계 연산자(§10 Q3).

## 7. 예외 · 엣지 케이스
- E-1 경계값: 거리 정확히 4px — §10 Q3 확정 전 초안은 strict `<`(4px는 초과 측 = 재해석). 단위 테스트에 경계 케이스 포함.
- E-2 재해석 base null(클릭 좌표에 제외 요소만): §10 Q2 확정값 적용. 초안은 비체인 경로 `:417-419`와 동일하게 pick 생략(return) — 단, 이미 `preventDefault`·`stopImmediatePropagation` 수행 후이며 controller는 활성 유지.
- E-3 층 순환 후 미세 이동 click(거리 < 임계): 인덱스 보존(FR-1). 큰 이동 click: 인덱스 0 리셋(FR-2) — 재해석 결과 base가 기존 chain[0]과 동일 요소여도 리셋(intent 답변 ②).
- E-4 layer-cycling E2E `:60`처럼 hover 좌표와 같은 좌표 click(거리 0): 층 유지 필수.
- E-5 hover 미반영·체인 없음(첫 이동 직후 click, `layer-3d-planes.spec.ts:24`): 비체인 경로 그대로(FR-5).
- E-6 scroll/resize 직후 click: `onScrollOrResize` `:457` `invalidateCache()`로 체인이 비면 비체인 경로, 재예약(`:458-461`) flush 후면 새 `cachedPoint` 기준 FR-1/FR-2.
- E-7 임계 이내 누적 이동: `updateHover` 앵커 고정(`:214-218`)으로 `cachedPoint`는 앵커 좌표이므로 click 거리도 앵커 기준으로 측정된다(§10 Q3에서 기준 유지 여부 확정).
- E-8 `cachedPoint === null`이면서 체인 존재: 구조상 미발생 기대, 발생 시 FR-2(§6).

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-3·FR-6)** `controller.test.ts`에 좌표별 분기 `elementsAt: (x,y)=>...` 주입으로 "A 위치 hover flush 후 B 위치로 큰 이동(pointermove, rAF 미실행) → B 좌표 click" 테스트가 존재하고, 수정 전 실패·수정 후 `deps.onPick`이 B 좌표(`event.clientX/Y`)와 B 요소 기준 체인 인덱스 0으로 호출됨을 검증한다.
- **AC-2 (FR-1)** 임계 이내(예: 거리 < 4px) click 시 `deps.onPick`이 `cachedPoint` 좌표와 `{ source: 'chain', index: currentChainIndex }`로 호출된다.
- **AC-3 (FR-1)** ArrowUp(또는 Alt+wheel)으로 `index ≥ 1` 선택 후 임계 이내 이동·click 시 해당 index가 보존된다.
- **AC-4 (FR-2)** `index ≥ 1` 선택 후 임계 초과 이동·click 시 클릭 좌표로 재해석되고 index가 0으로 리셋된다(selection 형식은 §10 Q1 확정값 기준으로 단언).
- **AC-5 (FR-2·E-1·E-2)** 경계값(정확히 4px)과 재해석 base null 케이스 테스트가 §10 Q2·Q3 확정값대로 통과한다.
- **AC-6 (FR-4·FR-5·NFR-1)** 기존 `controller.test.ts` 케이스(`:85`·`:210`·`:258`·`:355`·`:387`·`:423`·`:478`·`:523`·`:681`·`:727`·`:792`·`:924`) 무수정 통과, `pnpm --filter @csspicker/extension test` exit 0.
- **AC-7 (NFR-4)** `pnpm --filter @csspicker/extension typecheck` exit 0, `pnpm format:check` exit 0, `pnpm lint` 신규 오류 0건(기존 verify-docs r4 `docs/intent/active/INT-20261207-213140-token-batch-flaky-reclassify/spec.md` (INT-20261207-213140 spec §9 선행 근거 항목) 결함은 본 intent 무관으로 제외).
- **AC-8 (FR-5·NFR-5)** `pnpm --filter @csspicker/extension build` 후 `pnpm test:e2e` 전체 회귀에서 `layer-cycling.spec.ts`·`layer-3d-planes.spec.ts`·`hover-portal.spec.ts` 포함 신규 실패 0건(기존 실패 `driver.resolution.spec.ts:17`은 INT-20261208-014828 소관으로 제외), `git diff -- e2e/ packages/shared/` 0줄.

## 9. 가정과 리스크
- 결정(intent): D-01 우선순위 P2 — 근거: 오선택은 사이드패널 요약으로 인지·재선택 가능하나 실사용 경로 정확도 결함 / 폐기 대안: P1 즉시 수정. D-02 수정 방향 후보 (a)/(b)/(c) — 최종 (c) 거리 검증 후 폴백 확정(2026-12-08) / 폐기 대안: E2E 하네스 대기만으로 종결(실사용자 레이스 잔존), (a) 클릭 좌표 단독(층 순환 UX 손실), (b) click 시 동기 flush(코얼레싱 경로 결합).
- 확정 답변(intent 미해결 질문 3건, 2026-12-08): ① (c) 임계 이내 `cachedPoint`·선택 층 유지, 초과 시 클릭 좌표 재해석 ② 임계 이내 층 인덱스 보존, 초과 시 재해석·인덱스 0 리셋 ③ `controller.test.ts` 단위 + 기존 E2E 전체 회귀, 신규 E2E 없음.
- 환경·재현(intent 원문): macOS 26.7.3, headed Chromium, Playwright 1.65.2, HEAD `dadaa21` 기준 단독 `pnpm exec playwright test --config=e2e/playwright.config.ts e2e/tests/ui/hover-portal.spec.ts --repeat-each=10`(하네스 수정 전) 6 passed / 4 failed. 현재 HEAD `8cf5145`(하네스 대기 `7e15bf5` 적용 후).
- 가정: A-1 E2E는 하네스 대기 때문에 본 레이스를 재현하지 않으므로 수정 효과는 단위 테스트(AC-1)로만 입증된다. A-2 `cachedPoint === null && chainCandidates.length > 0`은 구조상 미발생.
- 리스크
  - R-1 층 순환 UX 회귀: 순환 후 손 떨림이 임계(4px) 이상이면 인덱스가 0으로 리셋 — 사용자 결정 ②로 수용, layer-cycling E2E `:60`(거리 0)로 정상 경로 확인.
  - R-2 헬퍼 추출 시 hover 동작 드리프트 — AC-6 기존 테스트 무수정 통과로 차단.
  - R-3 재해석 시 `targetAt`이 제외 요소(overlay host)를 만나는 경우 — E-2·§10 Q2.
  - R-4 실사용 재현율 미측정(intent 전제) — 효과 정량화 불가, 단위 테스트로 메커니즘만 보장.
  - R-5 기존 lint(verify-docs r4)·E2E(`driver.resolution.spec.ts:17`) 결함이 검증 결과를 오염 — AC-7·AC-8에서 명시 제외.

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§3 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 | §2 | 기록(intent `:409-410`·`:215-217` → 실측 `:409-414`·`:214-218` 범위로 확장 표기, 라인 드리프트 0) |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §2·§5 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`·`- D-02:` | §9 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-02:` (a)/(b)/(c) | §4·§6·§9 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §1·§9 | §4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(3건 답변 확정) | §9·§10 | §5 | 기록(구현 세부 3건 §10 신규) |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§4 FR-6 | §2·§6 | 기록 |

- 재실존(±0행): `controller.ts` `:11`·`:105-112`·`:197`·`:202-218`·`:222-253`·`:255-264`·`:266-297`·`:303-307`·`:315-323`·`:390-423`·`:457-461`·`:492-503`, `layer-cycling.spec.ts:44`·`:51-53`·`:60`, `layer-3d-planes.spec.ts:24`, `controller.test.ts:7-13`·`:40`, `install-content.ts:186`·`:193-207`, `run-pick.ts:19-26`·`:99`, `layer-selection.ts:1` 작업트리 직접 재확인. 통과.
- 원문 보존: 수치(`4`·`64`·`16ms`·`6 passed / 4 failed`·`x:1205.59765625,y:643.01171875`·`{"x":353,"y":200}`)·명령·버전(macOS 26.7.3·Playwright 1.65.2)·SHA(`dadaa21`·`7e15bf5`·`8cf5145`) 원문 유지. 통과.
- 모의 독해: 새 세션이 spec/plan만으로 실패 테스트 선행 추가 → 헬퍼 추출 → onClick 거리 분기 구현 → 단위·E2E 회귀를 실행할 수 있음(§10 3건 확정 후). 통과.

## 10. 미해결 질문 (Open questions)
- [x] Q1. 임계 초과로 클릭 좌표 재해석 시 `deps.onPick`에 `{ source: 'chain', index: 0 }`를 보낼지, 비체인 경로(`controller.ts:416-422`)처럼 selection 없이 보낼지 — 선택지: (a) `{ source: 'chain', index: 0 }` 전달(체인 분기 계약·기존 `:120` 단언 형식과 일관) (b) selection 생략(`run-pick.ts:99` `layerSelection` 분기 미진입, 비체인 경로와 동일). → 답변: (a) `{ source: 'chain', index: 0 }` 전달 (2026-12-08)
- [x] Q2. 재해석 결과 base가 null(클릭 좌표에 제외 요소만)일 때 처리 — 선택지: (a) 비체인 경로 `:417-419`와 동일하게 pick 생략(return, controller 활성 유지) (b) 기존 `cachedPoint` 체인으로 폴백 Pick (c) 기타. → 답변: (a) pick 생략(return, controller 활성 유지) (2026-12-08)
- [x] Q3. 비교 연산자·기준: hover 경로(`controller.ts:217`)와 동일한 strict `<` + `cachedPoint` 앵커 기준을 유지할지(경계값 정확히 4px일 때 재해석 측으로 판정) — 선택지: (a) strict `<`·앵커 기준 유지 (b) `<=` 등 별도 기준. → 답변: (a) strict `<`·`cachedPoint` 앵커 기준 유지(hover 경로 `controller.ts:217`과 동일) (2026-12-08)
