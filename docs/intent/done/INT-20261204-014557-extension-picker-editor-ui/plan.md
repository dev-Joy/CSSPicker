# Plan: CSSPicker Extension UI·편집 — 2D Pick·프리뷰 엔진·엣지케이스 UX·편집 Diff·3D 레이어 뷰
- Intent: [INT-20261204-014557](intent.md) | Tier: 3 | 작성일: 2026-12-04
- Intent updated_at: 2026-12-05T12:14:05+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거:
  1. F-E Chrome MV3 Extension UI 신규 구축: `entrypoints/sidepanel/`·`content.ts`·`main-world.content.ts`·`background.ts` 4개 엔트리에 걸친 다수 모듈(`components/` 10종 이상, `lib/` 7개 ② 모듈 신규) — 국소 수정(Tier 2) 범위 초과, 브라우저 검증 필수.
  2. 권한·보안 경계: 필수 `debugger` 권한(① spec A-11, `wxt.config.ts:11`) 기반 `chrome.debugger.attach/detach` 수명 관리, D-23 자동 페어링 결과 소비·복사 폴백 UI, 토큰 비노출, `captureVisibleTab` 데이터 URL 처리, `rawCss` 규칙 탈출 차단(E-08), MAIN↔ISOLATED 메시지(① nonce 브리지 위 ② 타입).
  3. ① 공유 계약(`@csspicker/shared`) 소비자로서 계약 정합(재정의 0건) 검증 필요, 상태 머신 연동(`claimed` 잠금·`409`·`pending → applied` 직접 전이·재동기화), `scope` 수정 위치(D-13)·`definitionLocation` 경고 처리.
- 3D 레이어 뷰(T-08)는 **P3 후순위 4단계 태스크**로 Step 8에 분리하며 3단계 완료와 별도 4단계로 진행한다(① 코어 T-08 완료와 혼동하지 않는다).
- 하드 게이트 후보 경로: 본 저장소는 `[배포·계약 자산 경로]`(zAgentSet 기준)에 해당하지 않으며, ②는 공개 계약(`packages/shared`)·manifest 권한(`wxt.config.ts`, ① 소유)을 변경하지 않는다(변경 필요 시 ① §6 선갱신).

## 2. 실행 순서 (Steps)
> **공통 전제**: 환경 macOS(zsh), `node v22.22.0`, `pnpm 10.26.1`. 공통 검증 명령(저장소 루트, `AGENTS.md:9-13`): `pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm build`(단일 패키지 반복 검증은 `pnpm --filter @csspicker/extension test` — `AGENTS.md:35`). 공통 롤백: Step별 독립 커밋, 실패 시 해당 Step 신규 파일 삭제 또는 `git restore`/`git clean`으로 직전 Step 복귀(① 소유 파일은 ② 모듈 마운트 줄만 되돌림, intent 문서 무변경).
> **① 선행 의존 (착수 게이트)**: ① [INT-20261204-014556 plan](../INT-20261204-014556-core-contract-bridge-daemon/plan.md)의 Step 2(T-03 shared 계약)·Step 7(T-08 Extension 코어 계층) 완료가 Step 1 착수 조건이다. T-08 완료는 실제 구현·검증 후에만 인정한다. 데몬 실연동 통합(Step 3·4·7)은 ① Step 3(T-04 HTTP/WS) 완료 후 수행하며, 그 전에는 모의 검증한다.
> **구현 편차 반영(2026-12-05)**: ② 내부 결과 타입(`SET_HOVER_PIN_RESULT`·`PREVIEW_SET_RESULT`·`LAYER3D_OVERLAY_*`)을 §6.4에 추가하고, `SET_HOVER_PIN`/`PREVIEW_SET`은 `mountTokens`로 타깃 토큰을 재사용한다. 3D 캡처는 content 가 `hide → rAF → captureVisibleTab 요청 → finally restore`를 오케스트레이션하며(SW 는 캡처 라우팅만), Overlay 는 읽기 전용 뷰로 `editDraft`를 `"편집 초안: N개 변경"` 배지에만 반영한다.
> **구현 편차 반영(2차)**: `item/updateMeta` 는 메타만 갱신하며 `PREVIEW_SET` 재전송 대상에서 제외하고, `App.tsx` 는 `EditStoreProvider` 에 `runtime`·`tabs` 를 명시 주입한다(전역 직접 참조 금지). Overlay `editDraft` 는 `200ms` 디바운스로 재동기화하며, `onTabUpdated`(status `loading`/url 변경)에서 debugger detach·프리뷰 정리를 수행하고 `pagehide`/`beforeunload`에서 `features.destroy()` 를 1회 호출한다.
> **구현 편차 반영(3차, `8f74ffc`)**: Pick 종료·`Escape` 취소는 content 가 `PICK_STATE`(`{ tabId?, enabled }`)로 올려 SidePanel Pick 토글과 동기화하고, 3D `이 층 편집`은 노드 rect 중심 `point`+`includeTarget`으로 `EDIT_CONTEXT_REQUEST`를 보내 `authored`·`targetKeySet`·`rootFontSizePx`를 재수집해 초안 `baseline`·`previewTargets.mountTokens`를 채운다. 전송 응답 `warnings`는 항목에 전파해 `protected-area`·`definition-location-unresolved` 배지로 표시하며, snapshot dirty 판정은 rect 차이가 `±2px`를 초과할 때만 true다(`> 2px`).
> **구현 편차 반영(4차, `e58ff02`)**: `PREVIEW_REKEY` 는 `rekeyPreviewRule` 로 규칙 문자열 셀렉터를 `toId` 로 재작성해 DOM 마크와 일치시키고, Pick 간 `data-cp-mount` 스탬프를 지우지 않아 다중 초안이 각자 타깃에 매칭되며(NFR-04 — 전체 제거는 destroy/해제 시에만), 재키잉 알림은 `send/success` 단일 경로에서 1회만 전송한다(중복 전송 제거).
> **구현 편차 반영(5차, `dc8af95`)**: MAIN 수집기는 `pickId` 별 Fiber 캐시로 3D point 재수집이 Breadcrumb 층 재선택을 오염시키지 않고, Overlay hit-test 는 Overlay host·프리뷰 `<style>` 자기 요소를 제외하며, `showOffscreenNodes` 토글과 scroll/resize dirty(±2px 초과 시에만)를 반영한다. `component` 토큰은 `sourceKey` 가 `null` 이어도 `typeKey` 로 스탬프하고, SPA `tabs.onUpdated` 가 `clearTabState`·`hover.release` 를 배선하며, 캡처 hide 후 2D 하이라이트 표시 상태를 복원한다.
> **구현 편차 반영(6차)**: SPA 네비게이션 정리를 실제 동작으로 완성 — `onTabNavigated` 가 content 로 `PREVIEW_CLEAR`(프리뷰 규칙·마킹·hover 강제 전체 해제)를 보내고 SidePanel 로 `TAB_NAVIGATED` 를 broadcast 해 reducer 가 해당 탭의 draft 만 제거한다(pending/claimed/applied 보존).
> **구현 편차 반영(7차, `f8ead64`)**: E-15 — Pick 결과에 `react-fiber-not-found` 경고가 있으면 Breadcrumb 활성 체인을 비우고 `scope`를 `instance`로 고정, `component`/`slot` 라디오를 비활성화(사유 title)하며 Raw CSS 전용 안내 배지를 표시한다(`ScopeSelector` `fiberMissing`). F-4 — `TAB_NAVIGATED` 수신 시 선택·`EDIT_CONTEXT`·3D 요청 상태와 hover pin 을 즉시 폐기해 이전 라우트의 늦은 응답이 새 draft 를 만들지 못하게 한다. `App.test.tsx` 통합 테스트(AC-01 6층 체인·`EDIT_CONTEXT` 요청, E-15 안내·scope 비활성, F-4 늦은 `EDIT_CONTEXT_RESULT` 폐기)를 추가했다.
> **구현 편차 반영(8차)**: F-4 — 활성 탭 `TAB_NAVIGATED` 후 `acceptPickBlocked` 로 늦은 `PICK_RESULT` 를 새 Pick 시작 전까지 차단해 이전 라우트 선택이 되살아나지 않게 한다. E-07 — 배경 탭 네비게이션은 해당 탭 `draft`만 정리하고 활성 탭 선택·UI/hover pin 은 유지한다. N-1 — `buildDraft` 가 `changes[].property`·`after` 를 `property: after` 로 재검증해 규칙 탈출 구문 포함 항목을 전송 전 차단한다(`App.test.tsx` F-4 늦은 `PICK_RESULT`·E-07 배경 탭 테스트, `draft.test.ts` N-1 테스트).
> **구현 편차 반영(9차)**: FR-09 — `SET_HOVER_PIN_RESULT` 의 active 는 마지막 요청 `enabled` 를 따르고(해제 결과는 false 유지·폴백/차단 배지 초기화), F1 — `PICK_RESULT`/`PICK_STATE`/`TAB_NAVIGATED` 판정을 `activeTabId` 단일 기준으로 통일하며 탭 활성화 시 이전 탭 늦은 결과를 탭 단위로 차단한다. F2 — `buildPreviewRule`·프리뷰 경로가 `after` 의 미종결 주석/따옴표를 검사해 실패 선언/항목을 제외하고 기존 규칙을 제거한다.

- **Step 1 — SidePanel 셸·연결 상태·페어링 UX·2D Pick·Breadcrumb·`scope` (T-02)** — 선행: ① Step 2·Step 7
  - 대상: `entrypoints/sidepanel/{index.html,main.tsx,App.tsx}`(① 최소 셸 `App.tsx:8`에 ② 화면 장착), `components/`(`ConnectionStatus` — ① 연결·프로브·`pairing` 상태 4종 표시, `PairingBanner` — `/pair?code=` 자동 수령 상태 표시·자동 경로 실패 시 1회 복사 폴백(D-23 소비), `PickToolbar`, `Breadcrumb`, `ScopeSelector` — D-13 수정 위치 안내·기본 `instance`·`.map()` 호출부 전체 영향/`note` 안내, `EditPanel` 골격), `lib/overlay/`(Shadow DOM Overlay·캡처 단계 Pick·`Escape`·자기 요소 제외 — `content.ts` 마운트), `lib/messages/`(`OVERLAY_PICK_MODE`, `EDIT_CONTEXT_REQUEST/RESULT` 스키마), `lib/main-world/` 수집기 진입점(`EDIT_CONTEXT_REQUEST` 핸들러 골격). spec FR-01·FR-02·FR-03·FR-16, §6.4·§6.6, E-23.
  - 검증: spec AC-01(자동 페어링 상태·실패 시 복사 폴백 소비·토큰 비노출 포함), `pnpm lint`(`react/rules-of-hooks` error 0건 — `.oxlintrc.json:5-6`), `pnpm typecheck`.
  - 롤백: 위 신규 파일 삭제, ① 셸 마운트 줄 복구.
- **Step 2 — 편집 Diff·단위·Raw CSS·메모 + `instanceCount` (T-05)** — 선행: Step 1
  - 대상: `lib/diff/`(기준선 고정·변경 속성만 `changes`·원복 제거·단위 파싱/`px`↔`rem` 환산·`rawCss` 입력 검증 E-08 단일 경계 — `{`·`}`·`<`·미종결 주석/문자열만 거부, JSX 전략에서도 입력 허용·원문 전송·프리뷰용 선언 파싱), `lib/main-world/`(authored `before` 추출 B-02, `instanceCount` 호출부 소스 키 순회 spec §6.5·상한 `20000`), `components/`(`DeclarationRow`, `UnitSelect`, `RawCssInput`(거부 시 조건부 컨텍스트 안내), `NoteInput`, `InstanceImpactBadge` + 확인 체크). spec FR-04·FR-05, E-08·E-09·E-12·E-13.
  - 검증: spec AC-05(`.map()` 20행 합성 Fiber `instanceCount = 20`, `342.5px` 미포함, 메모 단독 전송 차단, `rawCss` 거부/허용 경계 표).
  - 롤백: `lib/diff/`·수집기 함수·컴포넌트 삭제(Step 1 골격 유지).
- **Step 3 — 프리뷰 엔진 + A1 유령 프리뷰 해제 (T-03)** — 선행: Step 1 (데몬 실연동은 ① Step 3)
  - 대상: `lib/preview/`(`PreviewEngine` `set`/`toggle`/`delete`/`clear`, 단일 `#__csspicker_preview__`(① `PREVIEW_STYLE_ID` import), `data-cp-preview` 타깃 마킹(`instance` 호출부 키 전부 / `component` 동일 Fiber `type` 전부 / `slot`), 선언 단위 `!important` 직렬화(전송 데이터 미포함), `MutationObserver` 재삽입, 규칙 생성 spec §6.3), `lib/edit-store/`(탭별 `EditItem`, ① `canTransition` 기반 리듀서, ① §6.4.5 WS `change:applied`/`change:skipped`/`change:claimed`/`change:released`/`change:pending` 및 ① `sync:resolved` 처리, `pending → applied` 직접 전이, `unknownIds` E-04), `PREVIEW_SET`/`PREVIEW_REMOVE_ITEM`/`PREVIEW_REKEY` 핸들러, `StatusBadge`(사유 배지·`definition-location-unresolved` E-22). spec FR-06·FR-07, §6.2·§6.3·§6.6.
  - 검증: spec AC-02·AC-03(재직렬화 20개 `5ms` 벤치·`!important` 중복 0건 포함).
  - 롤백: `lib/preview/`·`lib/edit-store/` 제거(편집 패널은 프리뷰 없이 동작하던 Step 2 상태).
- **Step 4 — A6 배치 편집 + `tabId` 격리 UI (T-04)** — 선행: Step 3(+ Step 2 전송 가드)
  - 대상: `components/BatchQueue`·`QueueItemRow`(On/Off·Undo·Reset·`[Pending 일괄 전송]`·활성 탭 필터/전체 탭 보기·`scope: 'component'` 항목의 응답 `definitionLocation` 표시·claimed [강제 해제]와 확인 1회(D-22 소비)), `POST /changes` 묶음 전송(`items[i].clientChangeId` = 로컬 `changeId`) + 응답 `clientChangeId` 짝짓기 재키잉(B-01 — ① §6.4.4, 응답 순서 비의존), `DELETE /changes/:id`·`409` 잠금, `change:claimed` 잠금·claimed [강제 해제] 확인 1회 후 기존 `POST /changes/release` 호출·`change:released` 해제 및 재선점 가능 상태, `tab:removed` 정리, `PREVIEW_TOGGLE_ITEM`/`PREVIEW_RESET_TAB`. spec FR-08, §6.6, E-07·E-10·E-11·E-21·E-22.
  - 검증: spec AC-04(`tabId: 101`/`102` 격리 및 강제 해제 후 재선점 가능 상태 포함), ① Step 3 완료 시 테스트 데몬 대상 통합 테스트 1회.
  - 롤백: 큐 컴포넌트·전송 로직 제거(Step 3 상태).
- **Step 5 — A2 컨텍스트·`:hover` 고정 (T-06)** — 선행: Step 1, Step 3(`__hover-pin__` 예약 키 B-06)
  - 대상: `lib/main-world/`(`viewportWidth`·`colorScheme` 4단 판정), 편집 패널 `pseudoState` 선택, `lib/hover-pin/`(`stylesheet-clone` 복제기 — content, `chrome-debugger` 핸들러 — `background.ts` 등록: 필수 `debugger` 권한(① A-11) 전제로 사용자 명시 선택 시에만 `attach` → `CSS.forcePseudoState` → `detach` 보장, `onDetach`(`canceled_by_user`)·`attach` 실패·CDP 충돌 시 폴백 — 권한 요청 코드 없음), `HoverPinToggle`(`C-8` 안내·경고 배지), `SET_HOVER_PIN`. spec FR-09, E-02·E-03·E-05.
  - 검증: spec AC-06(`chrome` API 모의), 정적 검사 `rg -n "debuggerApi\.attach" packages/extension` 호출부마다 `debuggerApi\.detach` 경로 존재 확인(`rg -n "debuggerApi\.detach" packages/extension` ≥ 1건), `rg -n "chrome\.permissions|optional_permissions" packages/extension --glob '!scripts/verify-manifest.mjs' --glob '!**/scripts/verify-manifest.mjs'` 0건, `pnpm --filter @csspicker/extension build`(`verify-manifest.mjs` 포함) Exit 0.
  - 롤백: `lib/hover-pin/` 제거·`background.ts` 등록 줄 복구.
- **Step 6 — A3 Portal 경계 + A4 디자인 토큰 힌트 (T-07)** — 선행: Step 1
  - 대상: `lib/main-world/`(HostPortal `fiber.tag === 4` 경계 탐지·`portalBoundaryIndexes`·경계별 `portalGroupId`, `:root`/다크 루트/조상 `--*` 최대 64개·`var(--...)` 역추적·`matchedToken`·`resolvedTokenValue`·CORS 폴백·자기 요소 제외), Breadcrumb `Portal` 배지, 편집 패널 토큰 힌트. spec FR-10·FR-11, E-02·E-06.
  - 검증: spec AC-07. ① `componentChain`이 Portal에서 끊기면 ② 보정 없이 ① 회귀 보고(B-05).
  - 롤백: 수집 함수·배지·힌트 제거.
- **Step 7 — 3단계 통합 검증 (T-02~T-07)** — 선행: Step 1~6, ① Step 3(T-04)
  - 대상: Extension ↔ 테스트 데몬 통합 테스트(페어링 저장 모의 → Pick 합성 결과 → 편집 → `draft` 6건 → 묶음 전송 → 모의 에이전트 `POST /changes/claim`(`change:claimed` 잠금) → `mark_changes_applied` 모의 → `change:applied`/`change:skipped` 프리뷰 해제), 정적 검사(NFR-06 공유 스키마 재선언 0건), 빌드 Extension 실브라우저 스모크.
  - 검증: 4개 명령 Exit 0 + spec AC-01~AC-07·AC-10, 브라우저 체인 `ego-browser` → `Aside MCP` → `Playwright`(③ Fixture 또는 가용 React dev 페이지 — 불가 시 미수행 사유 보고).
  - 롤백: 통합 테스트 파일 제거(제품 코드 무변경).
- **Step 8 — 3D 레이어 뷰 (T-08, P3·2D 작업과 분리된 4단계 후순위 별도)** — 선행: Step 3(T-03)·Step 6(T-07)·Step 7 통과
  - 대상: `lib/layer-3d/snapshot.ts`(Subtree Focus 10~40층, 전체 페이지 `maxNodes = 250`·`maxDepth = 40`·`truncated`, 0×0·`display: contents`·`React.Fragment` 보정, `isLibrarySource`), `wrapper-grouper.ts`(`±2px`·혼합 분할), `scene-math.ts`(`translateZ(depth * explodeGap)`·Portal Z-밴드·프리셋 3종·Billboard 역회전), `capture-sequence.ts`(숨김 → `rAF` 1프레임 → ① `captureVisibleTab` 라우팅 → `finally` 복원, 그리드 폴백, dirty `500ms` 디바운스), `components/layer-3d/`(`Scene3DStage`, `BillboardLabel`, `CameraControls`, `LayerInspectorPanel`), SidePanel 분할 + Shadow DOM Overlay 확대(`TOGGLE_OVERLAY_MODE`·`chrome.sidePanel` 부재 폴백), 3D 선택 → `HIGHLIGHT_2D_NODE`·동일 편집 패널/`PreviewEngine`/큐. spec FR-12~FR-15, §6.7, E-15~E-20.
  - 검증: spec AC-08·AC-09·AC-10(3D 렌더 콘솔 에러 0건 브라우저 확인 포함).
  - 롤백: `lib/layer-3d/`·`components/layer-3d/`·분할 영역 마운트 제거(3단계 기능 무영향).

## 3. Intent 태스크 매핑
| Intent 태스크 | 내용 | plan Step | spec 근거 |
| :--- | :--- | :--- | :--- |
| T-01 | `spec.md`·`plan.md` 산출(① spec 선행) | 본 문서 산출로 충족(구현 Step 없음, 120552 T-04 정합화 재작성 포함) | 전체, §6.1 ① 앵커 |
| T-02 | SidePanel 2D Pick·Shadow DOM 하이라이트·Breadcrumb·`scope`·CSS 선언 편집 UI | Step 1 | FR-01~FR-03·FR-16, AC-01 |
| T-03 | 프리뷰 엔진 `Map<changeId, { cssRule, enabled }>` + A1 | Step 3 | FR-06·FR-07, §6.3, AC-02·AC-03 |
| T-04 | A6 배치 편집 + `tabId` 격리 UI | Step 4 | FR-08, §6.6, AC-04 |
| T-05 | Diff·단위·Raw CSS·메모 + `instanceCount`·배지·확인 체크 | Step 2 | FR-04·FR-05, §6.5, E-08, AC-05 |
| T-06 | A2 컨텍스트 + `:hover` 고정(`chrome-debugger` 옵션 — 필수 `debugger` 권한) | Step 5 | FR-09, E-05, AC-06 |
| T-07 | A3 Portal(`portalGroupId`) + A4 토큰 힌트 | Step 6 | FR-10·FR-11, AC-07 |
| T-08 | 3D 레이어 뷰(P3·4단계) | Step 8 | FR-12~FR-15, §6.7, AC-08·AC-09 |
| (통합) | 3단계 통합 검증 | Step 7 | AC-10 |
- 의존: intent `depends` 그대로 — T-02 → {T-03 → T-04, T-05, T-06, T-07}, {T-03, T-07} → T-08. 추가 제약: T-06(Step 5)은 B-06(`__hover-pin__` 예약 키)으로 T-03(Step 3) 이후 수행(intent 의존보다 엄격, 위반 아님). Step 순서(T-05를 T-03보다 앞)는 편집 Diff가 프리뷰 규칙 입력이므로 선행 구현하는 것이며 intent 의존과 충돌하지 않는다.
- 롤백 경계: ② 신규 모듈(`lib/*`, `components/*`)·컴포넌트 삭제와 ① 엔트리 파일의 ② 마운트 줄 복구로 한정한다. `packages/shared`·데몬·`wxt.config.ts` 권한은 ②가 변경하지 않으므로 되돌릴 대상이 아니다.
- 인계 지시 반영: Spec/Plan Gate 통과 후 **사용자 명시 지시 + ① T-08(① plan Step 7) 실제 완료 확인** 후 T-02(Step 1)부터 착수, 3D는 별도 T-08(Step 8, 4단계).

## 4. 검증 계획 (DoD)
- **Tier 3 전수 확인**: 루트 `pnpm lint`(`oxlint`), `pnpm typecheck`(`pnpm -r typecheck`), `pnpm test`(`pnpm -r test`), `pnpm build`(`pnpm -r build`, WXT 빌드 + `verify-manifest.mjs`) 모두 Exit 0 + spec AC-01~AC-10 충족(T-08 착수 전 3단계 완료 판정은 AC-01~AC-07·AC-10).
- **정적 불변식**: `packages/extension`에서 ① 공유 스키마 동명 선언 0건(`rg -n "(PendingChange|StyleContext|CssDeclarationDiff|ReactTarget|Layer3D\w*)Schema\s*=" packages/extension` 0건), 데몬 직접 `fetch`/`WebSocket`이 `main-world` 경로에 0건(`rg -n "fetch\(|new WebSocket" packages/extension/entrypoints/main-world.content.ts packages/extension/lib/main-world` 0건), 프리뷰 `<style>` id 정의 0건(`rg -n "'__csspicker_preview__'" packages/extension --glob '!*.test.*'` 0건 — 생산 코드 정의 0건, ① `PREVIEW_STYLE_ID` import만), 런타임 권한 요청·선택 권한 표기 0건(`rg -n "chrome\.permissions|optional_permissions" packages/extension --glob '!scripts/verify-manifest.mjs' --glob '!**/scripts/verify-manifest.mjs'` 0건), TS `enum` 0건.
- **F-E 브라우저 검증**: `ego-browser`(PATH → WSL interop → `active_version_dir` 순 probe) → `Aside MCP` → `Playwright` 순 폴백으로 빌드 Extension 로드 후 페어링 입력·Pick·프리뷰 반영·Undo·콘솔 에러 0건 확인(대상: ③ Fixture `vite-react18-mui-v5` 등 가용 시, 아니면 가용 React dev 페이지). 실환경 E2E 하네스·OS 크로스는 ③ 소관. 모두 불가 시 미수행 사유 보고.
- **인코딩**: 변경 텍스트 파일 BOM 0건(`head -c3` ≠ `EF BB BF`)·CR 0건(`grep -c $'\r'` = 0)·파일 끝 개행.
- **고지**: 신규 외부 의존성 도입 시 `THIRD_PARTY_NOTICES.md` 갱신(`AGENTS.md:24`, DOM 테스트는 기도입 `happy-dom` 재사용).
- **정합성 게이트**: `게이트: 필수(하드) / 근거: ① Tier 3, ④ 보안·인증·자격증명(필수 debugger 권한 기반 chrome.debugger attach/detach, 페어링 토큰 입력·저장 UI, captureVisibleTab 데이터 URL 처리) / 방식: 2-pass / 미검증: 해당 없음`

## 5. 리스크 · 파급
- **문제·영향(②)**: 유령 프리뷰·광역 수정·토큰 오염이 사용자 코드에 잘못된 반영을 유발 → A1·`instanceCount` 확인 체크·`scope` 수정 위치 안내(D-13)·A4 힌트를 3단계 필수 AC로 고정.
- **제약(⑤)**: 단일 Unlayered `<style>`·선언 단위 `!important`(프리뷰 전용)·`claimed` 보호·변경 속성만 전송·`unresolved` → `null`·`stylesheet-clone` 기본·`debugger` 필수 권한(런타임 요청 없음)·`rawCss` 입력 거부는 규칙 탈출 구문만·3D 페이지 DOM 비침습·UTF-8 No BOM/LF — Step별 AC·정적 검사로 회귀 차단.
- **결정(⑥)·기각 접근(⑧)**: D-03(다중 `<style>` 기각), D-04(`chrome.debugger` 단독 기각), D-05(DOM 트리 순회 기각), D-08(computed 덤프·배지만 후 즉시 전송 기각), D-09(Three.js 기각), D-12(3D 별도 큐 기각), D-13(`instance`·`component` 모두 호출부 기각), D-14(JSX 전략 시 Raw CSS 비활성화 기각) 위반 시 FAIL.
- **범위 밖(⑦)**: ① 계약·데몬·MCP·연결 계층(포트 프로브·영속 토큰·`/pair` 페이지·`definitionLocation` 산출), ③ Fixture·E2E·스킬(`rawCss` 변환·`skipped` 판정)·배포, `.map()` 특정 행 단독 수정, 자유 캔버스·키프레임 에디터·3D 익스포트·비-React 3D·Firefox는 구현하지 않음.
- **미확정·가정(⑩)**: intent 미해결 질문 0건. ① A-01~A-16 전제, ② B-01~B-06 결정(spec §9.2 — B-03 기본 `scope`는 D-13 반영으로 `'instance'` **[확정: 2026-12-04 사용자 승인]** 정정). B-01은 ① §6.4.4 `clientChangeId` 짝짓기(응답 순서 비보장), B-02는 ① §6.8 `before` 수집 주체(② MAIN world 수집기)로 확정 — 이후 ① §6 변경 시 ① 선갱신 후 본 spec 재동기화.
- **기술 리스크**: 프리뷰 우선순위(인라인 `!important`), React 19 원시 키 청크 분할 과소 집계, `debugger` 설치 경고·디버깅 배너·CDP 충돌, ① 포트 프로브·`definitionLocation` 미구현 시 실환경 재현 지연(spec §9.3-4), `captureVisibleTab` 빈도 제한, ③ Fixture 산출 지연에 따른 브라우저 검증 대체.
- **파급 범위**: `packages/extension` 내 ② 모듈 신규 + ① 엔트리 파일의 ② 모듈 마운트 줄만 수정. `packages/shared`·`packages/daemon`·`packages/mcp-server`·`wxt.config.ts` 권한·루트 설정 무변경.

## 6. 실행 흐름
```mermaid
flowchart TD
  G[② Spec/Plan Gate 개방 + 사용자 명시 지시] --> P{① plan Step 2 T-03 · Step 7 T-08 완료?}
  P -- 아니오 --> W[대기: ① 선행 구현]
  W --> P
  P -- 예 --> S1[Step 1 T-02 SidePanel·연결 상태·페어링 입력·Pick·Breadcrumb·scope]
  S1 --> S2[Step 2 T-05 Diff·단위·Raw CSS·메모·instanceCount]
  S1 --> S3[Step 3 T-03 프리뷰 엔진 + A1]
  S1 --> S6[Step 6 T-07 A3 Portal + A4 토큰]
  S3 --> S4[Step 4 T-04 A6 배치 편집 + tabId 격리]
  S2 --> S4
  S3 --> S5[Step 5 T-06 A2 + hover 고정 필수 debugger 권한]
  S4 --> S7[Step 7 3단계 통합 검증]
  S5 --> S7
  S6 --> S7
  D[① plan Step 3 T-04 데몬 claim·페어링] --> S7
  S7 --> V{lint/typecheck/test/build Exit 0 + AC-01~AC-07·AC-10 + 브라우저}
  V -- 실패 --> R[zAgent-code-implementer 수정 루프 최대 3회]
  R --> S7
  V -- 통과 --> C["정합성 게이트 필수(하드) 2-pass"]
  C --> S8[Step 8 T-08 3D 레이어 뷰 P3 4단계]
  S8 --> V2{AC-08·AC-09·AC-10 + 3D 브라우저 확인}
  V2 -- 통과 --> C2["정합성 게이트 필수(하드) 2-pass"]
```
