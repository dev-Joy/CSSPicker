# Spec: 3D·Playground 삭제 후 도달 불가 코드 정리
- Intent: [INT-20261211-155031](intent.md) | Status: planned | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T15:50:31+09:00

## 1. 개요
- 원 요구: [IDEA-20261211-110353] 3D 삭제 후 도달 불가 코드 정리(출처 INT-20261210-235655, 2026-12-11) + Playground 미사용 export `PlaygroundSelection`·`PlaygroundValues`·`LABEL_MODE_LABELS`(출처 INT-20261211-002004). 사용자 승격 지시(2026-12-11, "충돌 아님, 승격").
- 3D 레이어 뷰 삭제(INT-20261210-235655, 커밋 8c95e84)와 Playground 모드 삭제(INT-20261211-002004) 뒤 `packages/extension`·`scripts/`에 남은, 생산자·호출자 0건인 코드·내부 계약·주석·테스트를 제거한다.
- 목표: 유지보수자가 죽은 경로(snapshotNode·SNAPSHOT_DIRTY·CAPTURE_VISIBLE_TAB 등)를 살아 있는 계약으로 오인하지 않게 하고, 죽은 경로 전용 테스트를 걷어낸다. **런타임 동작 변화 0**.
- 인계 지시(intent): `경로:라인` 현존·참조 0건 재확인 후 항목 1~7·D-01 경로별 제거 단위와 동반 테스트 범위를 FR/AC로 확정하고 §A 게이트를 산정한다 → 본 spec §4·§8, plan §4에서 확정.
- 경로 표기: 이하 별도 표기 없으면 `packages/extension/` 기준.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - (A) snapshotNode 경로: `SnapshotNodeRef`·`snapshotNode`·`snapshotBindings`·`SNAPSHOT_NODE_EVICTED`·`SNAPSHOT_NODE_UNMOUNTED` 및 동반 고아 `isSnapshotNodeRef`(D-04).
  - (B) 'snapshot-node' 선택: `SnapshotNodeSelection`·`resolveSnapshotNode`·`lib/pick/layer-selection.ts:1` `isNonEmptyString` import 고아(D-04).
  - (C) FR-15 point/includeTarget 분기(D-01): SidePanel→content `point`, ISOLATED→MAIN `includeTarget`, `install.ts` else-if 분기.
  - (D) SNAPSHOT_DIRTY 계약·`SnapshotDirtyPayload`/`SnapshotDirtyReason`·`parseSnapshotDirty`·StatusBadge `snapshotDirty` prop(D-02).
  - (E) CAPTURE_VISIBLE_TAB 라우트 + 부속 고아(D-03): `CAPTURE_ERROR_CODES`·`CaptureErrorCode`·`CaptureResult`·`isActiveTabPermissionError`·`CAPTURE_ERROR_DETAIL_MAX_LENGTH`·`summarizeCaptureError`·`handleCapture`, `BackgroundDeps.captureVisibleTab`·`getTab`, `entrypoints/background.ts:35-38`·`:43-44` 주입, 관련 주석·테스트.
  - (F) `Highlight.restore()`·`isVisible()` + 내부 `last`/`visible` 상태(D-04).
  - (G) Playground: `PlaygroundSelection` 삭제(+`lib/playground/types.ts:1` import 고아), `LABEL_MODE_LABELS` export 제거(D-07).
  - (H) 3D 잔존 주석(intent 기재분 + D-09 추가분).
  - (I) `scripts/verify-invariants.test.mjs:170` 테스트명, `scripts/verify-invariants.mjs:62` 주석.
  - 각 단위의 동반 테스트 삭제·수정·재작성(D-05·D-06).
- **Out-of-scope (무변경)**
  - `packages/shared`·`packages/daemon`·`packages/mcp-server` 전체(`packages/shared/src/schemas/layer-3d.ts` LayerRect, `packages/shared/src/index.ts:133` 포함 — 2D 하이라이트 사용 중, 이름 변경 후보일 뿐).
  - `wxt.config.ts:13` `'activeTab'` 권한, `e2e/support/chrome-globals.d.ts:43-46` `captureVisibleTab` 전역 타입 선언(D-03).
  - `PlaygroundValues`(`lib/playground/types.ts:22`)·`DEFAULT_VALUES` export(D-07).
  - `scripts/verify-invariants.mjs:74-75`(이미 정합).
  - `CHANGELOG.md:468` 이력 보존, `docs/` 문서 잔존 정리(INT-20261211-140651 소관).
  - `feature-router.ts:20` runtimeId·`background-router.ts:225-227,379-383` 사용 값, `provider-bridges.ts:81` `filterActivatedByHostWindow` 로직(주석만 정리).

## 3. 영향 시스템 · 모듈 · 데이터
(근거: zAgent-researcher 반환 사실, 재실존 ±0행. 드리프트 2건은 실제 라인으로 교정 기재)

| 단위 | 프로덕션 `경로:라인` | 테스트 `경로:라인` |
| :--- | :--- | :--- |
| A | `lib/messages/types.ts:39-43`(SnapshotNodeRef 정의, 참조 :40,53,60), `:52-53`, `:56,60,63`, `:100-101`(EDIT_CONTEXT_ERROR_CODES 'SNAPSHOT_NODE_EVICTED'·'SNAPSHOT_NODE_UNMOUNTED'), `:106` 주석; `lib/messages/schemas.ts:37,62-63`(isSnapshotNodeRef),`105-114,129-133,152-153`; `lib/messages/install-content.ts:201-208`; `lib/main-world/install.ts:48-49,135-138,185,190-210,282` (snapshotBindings `.set` 프로덕션 0건, :49,136,137,192) | `lib/main-world/install.test.ts:373-422`(it, 내부 :391-409), `:424-512`(드리프트 교정: intent :424-496 → 실제 :424-512); `lib/messages/install-content.test.ts:702-755`(드리프트 교정: intent :702-740 → 실제 :702-755) |
| B | `lib/pick/layer-selection.ts:1`(isNonEmptyString import, 유일 사용 :55), `:5-9,15,20,31,54-55,88-93`; 주입처 0 — `lib/pick/run-pick.ts:100-110` 미전달, `lib/overlay/controller.ts:434` 'chain'만 생성 | `lib/pick/layer-selection.test.ts:30-41`, `:177-212` |
| C | `lib/messages/types.ts:50-51`(point), `:63-64`(includeTarget); `lib/messages/schemas.ts:101-102,112`(point 파싱), `:140,156`(includeTarget); `lib/messages/install-content.ts:211` `parsed.value.point ?? cached?.point`, `:221` `const includeTarget = parsed.value.point !== undefined;`, `:227`; `lib/main-world/install.ts:186,211-225`(else-if 분기), `:282`. 발신자: `entrypoints/sidepanel/App.tsx:166-176`는 `{pickId, ...layerIndex?}`만 전송(:173-176), `e2e/support/extension.ts:190`은 `{pickId}`만 전송 | `lib/main-world/install.test.ts:98-120`(NEW-03), `:122-163`(F-01, :145-150 includeTarget 요청), `:165-203`(F-02, :183,:192); `lib/messages/install-content.test.ts:149-158`; `lib/messages/schemas.test.ts:98-100` |
| D | `lib/messages/types.ts:33`, `:225-230`(SnapshotDirtyReason/Payload); `lib/messages/schemas.ts:36`(import), `:510`(parseSnapshotDirty 정의, 호출 0); `lib/messages/background-router.ts:93`(TO_SIDEPANEL_TYPES), `:102`(TAB_ID_ENRICHED_TYPES), `:306` 주석; `components/StatusBadge.tsx:11,37,71-72`(`data-badge="snapshot-dirty"`) | `lib/messages/background-router.test.ts:96-112`(it, researcher "96-~111" 블록 끝 미확인 → 실제 끝 :112 확인), `:630-642`; `components/StatusBadge.test.tsx:39-40` |
| E | `lib/constants.ts:20`; `lib/background/message-router.ts:6`(주석), `:41`(BackgroundDeps.captureVisibleTab), `:45-51`(getTab, 사용 :177-179뿐), `:55-58`(CAPTURE_ERROR_CODES, 사용 :182,:199), `:60`(CaptureErrorCode), `:62-64`(CaptureResult), `:66-74`(isActiveTabPermissionError, 사용 :196), `:67` 주석, `:164-204`(handleCapture 정의), `:206`(CAPTURE_ERROR_DETAIL_MAX_LENGTH), `:208-221`(summarizeCaptureError, 사용 :194), `:236-237`(라우트·호출 :237); `lib/messages/background-router.ts:67`; `entrypoints/background.ts:22`(주석), `:35-38`(captureVisibleTab 주입), `:43-44`(getTab 주석·주입). 드리프트 교정: intent "handleCapture(:41,67,191,209)"는 captureVisibleTab 문자열 위치(:41 deps 필드, :67 주석, :191 호출, :209 주석) — handleCapture 정의는 `:164-204`, 호출 `:237` | `lib/background/message-router.test.ts:9`(import), `:16`(createDeps captureVisibleTab), it 6건 `:46,:57,:69,:79,:112,:128-144` + summarizeCaptureError it `:146-155` = 7건; `lib/messages/background-router.test.ts:134` |
| F | `lib/overlay/highlight.ts:13-15`, `:59`(let last, 대입 :85, 사용 :90-91), `:60`(let visible, 대입 :63,:69, 읽기 :94), `:89-93`(restore), `:94`(isVisible) — 프로덕션 호출 0 | `lib/overlay/controller.test.ts:10-11`(mock) |
| G | `lib/playground/types.ts:1`(import type { ReactTarget, StyleContext }, 사용 :110-111뿐), `:109`(PlaygroundSelection, 참조 0); `lib/playground/catalog.ts:106`(LABEL_MODE_LABELS, 내부 사용 :111,129). 유지: `types.ts:22` PlaygroundValues ← `catalog.ts:5`(import),`:21`(DEFAULT_VALUES 타입) ← `lib/plain-controls/catalog.ts:1,140-151` 외부 사용 | `lib/playground/catalog.test.ts:5,73,81` |
| H | `lib/messages/types.ts:39,50,52,56,63,106`; `lib/main-world/install.ts:48,135,191,215`; `lib/messages/install-content.ts:202`; `lib/pick/layer-selection.ts:12,15`; `lib/messages/content-router.ts:3` "(preview·hover·3D)"; `lib/background/feature-router.ts:19`; `entrypoints/sidepanel/provider-bridges.ts:12,24-25`; `lib/selector/slot-selector.ts:3` "(3D 공유)" | `entrypoints/sidepanel/provider-bridges.test.tsx:102`; `lib/main-world/install.test.ts:122`(it 이름 "3D point request"), `:144` |
| I | `scripts/verify-invariants.mjs:62` `/** no-inner-html: 프로덕션 소스 innerHTML/outerHTML 금지(D-04 예외 1파일). */`; 참조 `:74` `// D-04 — innerHTML 계열 예외 허용 경로(현재 없음).`, `:75` `const INNER_HTML_ALLOWLIST = new Set();`, 사용 `:198` | `scripts/verify-invariants.test.mjs:170` `it('D-04 allowlist 경로만 통과하고 동일 라인의 일반 경로는 차단한다 (F-5)', () => {` — 본문 `:171-176`은 `packages/extension/lib/overlay/other.ts`의 innerHTML 차단만 검증 |

- 공유 계약 영향 없음: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`에 SNAPSHOT_DIRTY 서술 0건 → spec §6 선행 갱신 불필요.
- 번복 대상 기존 결정: `docs/intent/done/INT-20261210-235655-remove-layer-3d-view/spec.md` §3.9 보존 대상·§4 FR-05·§6.3 유지 계약(2D)·§7 E-01·E-06·§8 AC-05·§9.2 리스크(SNAPSHOT_DIRTY "2D 계약" 유지, AC-05·E-01) → D-02로 번복.
- 데이터: 영속 데이터·스토리지 스키마 변경 없음.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (A)** snapshotNode 경로 제거: `SnapshotNodeRef` 타입, `EditContextRequestPayload.snapshotNode`·`EditContextBridgeRequest.snapshotNode`, 파서의 snapshotNode 분기와 `isSnapshotNodeRef`(`schemas.ts:62-63`), `install-content.ts:201-208` 중계 분기, `install.ts`의 `snapshotBindings`(:48-49,135-138)·snapshotNode 해석 분기(:190-210)를 제거한다. `schemas.ts:133` 조건은 `!isPoint(point)`만 남긴다. `EDIT_CONTEXT_ERROR_CODES`에서 'SNAPSHOT_NODE_EVICTED'·'SNAPSHOT_NODE_UNMOUNTED'를 제거해 `EditContextErrorCode`를 `'PICK_EXPIRED'` 단일로 축소하고, 소비처 `isEditContextErrorCode`(`schemas.ts:259-260,269`)는 그대로 정합 동작해야 한다(D-04).
- **FR-2 (B)** `layer-selection.ts`의 'snapshot-node' 선택 변형(`SnapshotNodeSelection`, `resolveSnapshotNode`, :88-93 분기)과 고아 `isNonEmptyString` import(:1)를 제거한다. 'chain' 선택 동작은 불변.
- **FR-3 (C, D-01)** FR-15 point/includeTarget 경로 제거: `EditContextRequestPayload.point`(types.ts:50-51)와 그 파싱(schemas.ts:101-102,112), `EditContextBridgeRequest.includeTarget`(types.ts:63-64)과 그 파싱(schemas.ts:140,156), `install-content.ts:211`을 `cached?.point` 기반으로, `:221,227` includeTarget 산출·전송 제거, `install.ts:186` includeTarget 변수와 `:211-225` else-if 분기 제거. `EditContextBridgeRequest.point`(Pick 캐시 좌표)는 유지한다.
- **FR-4 (D-08)** `install.ts:282` reactTarget 포함 조건을 `layerIndex === undefined ? {} : { reactTarget }`로 축소하되, 도달 가능한 모든 요청 조합(layerIndex 유/무 × fromLayerSelection 유/무 × point 유/무)에서 결과의 reactTarget 포함 여부가 변경 전과 동일해야 한다(fromLayerSelection 단독 요청은 변경 전에도 reactTarget 미포함).
- **FR-5 (D, D-02)** `FEATURE_MESSAGE_TYPES.SNAPSHOT_DIRTY`(types.ts:33), `SnapshotDirtyReason`·`SnapshotDirtyPayload`(types.ts:225-230), `parseSnapshotDirty`(schemas.ts:510)와 import(:36), `background-router.ts:93,102`의 목록 원소를 제거하고 `:306` 주석을 잔존 보강 타입 기준으로 수정한다. `StatusBadge`의 `snapshotDirty` prop(:11,37)과 `data-badge="snapshot-dirty"` 렌더(:71-72)를 제거한다.
- **FR-6 (E, D-03)** `CAPTURE_VISIBLE_TAB` 상수(constants.ts:20)·라우트(message-router.ts:236-237)·`background-router.ts:67` 원소와 부속 고아(`CAPTURE_ERROR_CODES`·`CaptureErrorCode`·`CaptureResult`·`isActiveTabPermissionError`·`CAPTURE_ERROR_DETAIL_MAX_LENGTH`·`summarizeCaptureError`·`handleCapture`, `BackgroundDeps.captureVisibleTab`·`getTab`), `entrypoints/background.ts:35-38`·`:43-44` 주입, 주석(background.ts:22, message-router.ts:6,67,209)을 제거한다. 단, 제거 직전 `getTab`이 `:177-179` 외 사용 0건임을 rg로 재확인한다.
- **FR-7 (F)** `Highlight`의 `restore()`(:89-93)·`isVisible()`(:94), 인터페이스 선언(:13-15), 고아 내부 상태 `last`(:59,:85)·`visible`(:60,:63,:69)을 제거한다. `show`/`hide` 등 잔존 메서드 동작 불변.
- **FR-8 (G, D-07)** `PlaygroundSelection`(types.ts:109)과 고아 import(types.ts:1)를 삭제하고, `LABEL_MODE_LABELS`(catalog.ts:106)는 `export` 키워드만 제거해 모듈 내부 상수로 유지한다. `PlaygroundValues`·`DEFAULT_VALUES`는 무변경.
- **FR-9 (H, D-09)** §3 H행의 3D 잔존 주석을 삭제(제거 코드와 함께) 또는 현재 동작 기준 문구로 수정한다. `feature-router.ts:19`·`provider-bridges.ts:12,24-25`는 값·로직이 사용 중이므로 주석 문구만 정리한다.
- **FR-10 (I)** `scripts/verify-invariants.test.mjs:170` 테스트명을 실제 검증 내용(일반 경로 innerHTML 차단)과 일치하게 바꾸고, `scripts/verify-invariants.mjs:62` 주석의 "(D-04 예외 1파일)"을 빈 allowlist(`:74-75`) 실제와 일치하게 수정한다. 테스트 본문·스크립트 로직은 무변경.
- **FR-11 (테스트, D-05·D-06)** 각 단위 전용 테스트를 삭제하되 커버리지를 유지한다:
  - `install.test.ts:165-203` F-02(overlay host 제외)는 삭제하지 않고 잔존 경로(includeTarget 없는 Pick 좌표 요청 → `resolveElement` 하위 호환 경로, 필요 시 후속 `layerIndex` 요청으로 reactTarget 확인)로 재작성한다. 동등 경로가 없음이 설계 단계에서 확인되면 근거를 result.md에 남기고 삭제한다.
  - `install.test.ts:122-163` F-01은 includeTarget 부분(:145-150)만 제거·수정하고 pickId 범위 fiber 보존 검증은 유지한다.
  - `background-router.test.ts:630-642` sender 검사 테스트는 SNAPSHOT_DIRTY 대신 잔존 content 결과 타입(예: TAB_ID_ENRICHED_TYPES 잔존 원소)으로 교체해 의도를 유지한다.
  - `catalog.test.ts:5,73,81`은 공개 API(`LABEL_MODE_OPTIONS` 등) 기준 단언으로 수정한다.
  - 그 외 §3 테스트 열의 전용 it 블록·mock·import는 삭제하고, 삭제 후 고아가 된 테스트 import(예: install.test.ts의 `createLruMap`·`EditContextErrorResult`)도 정리한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 동작 불변**: 최종 사용자 체감 동작·메시지 프로토콜의 도달 가능 경로 변화 0. 제거 대상은 생산자·호출자 0건 확인 경로로 한정.
- **NFR-2 컨벤션**: `AGENTS.md §4` 준수 — `as const` 유니언(enum·namespace 금지), `import type`, named export, 테스트는 대상 옆 `*.test.ts(x)`.
- **NFR-3 의존 방향**: `packages/shared`·`daemon`·`mcp-server` 무변경. extension은 Node 내장 모듈 import 금지 유지.
- **NFR-4 인코딩**: 수정 파일 UTF-8(No BOM)·LF·파일 끝 개행·2-space 유지.
- **NFR-5 환경·재현**: 참조 수 판정은 rg 기반(node_modules·dist·.output·docs 제외). 검증 명령 원문(루트 실행): `pnpm --filter ./packages/extension typecheck && pnpm --filter ./packages/extension test && pnpm lint`, scripts는 `pnpm lint:invariants`. 참고 스크립트 정의: 루트 `package.json:11` lint = `"oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs"`, `:12` lint:invariants = `"node --test scripts/verify-invariants.test.mjs && node scripts/verify-invariants.mjs"`; `packages/extension/package.json:9` typecheck = `"wxt prepare && tsc --noEmit"`, `:10` test = `"vitest run"`(extension에 lint 스크립트 없음).

## 6. 인터페이스 · 데이터 스키마
- **확정 (확장 내부 계약, `packages/extension/lib/messages/types.ts` — packages/shared 아님)**
  - `EditContextRequestPayload` → `{ pickId: string; layerIndex?: number }` (point·snapshotNode 제거).
  - `EditContextBridgeRequest` → `{ pickId; point?; reactTarget?; layerIndex?; fromLayerSelection? }` (snapshotNode·includeTarget 제거).
  - `EDIT_CONTEXT_ERROR_CODES = ['PICK_EXPIRED'] as const` → `EditContextErrorCode = 'PICK_EXPIRED'`.
  - `FEATURE_MESSAGE_TYPES`에서 `SNAPSHOT_DIRTY` 제거, `SnapshotDirtyReason`·`SnapshotDirtyPayload`·`SnapshotNodeRef` 삭제.
  - `lib/constants.ts`에서 `CAPTURE_VISIBLE_TAB` 제거, `BackgroundDeps`에서 `captureVisibleTab`·`getTab` 제거.
  - `StatusBadge` props에서 `snapshotDirty` 제거.
  - `Highlight` 인터페이스에서 `restore`·`isVisible` 제거.
  - `lib/playground/types.ts` `PlaygroundSelection` 삭제, `catalog.ts` `LABEL_MODE_LABELS` 비공개화.
- **초안**: 없음(공유 계약 `@csspicker/shared` 변경 0건).

## 7. 예외 · 엣지 케이스
- **E-1 파서 관용성 변화**: 제거 후 브리지 요청의 `includeTarget`·`snapshotNode` 키는 검증 없이 무시된다(이전엔 형식 오류 시 fail). 해당 키 생산자 0건이므로 실동작 변화 없음 — 회귀 아님.
- **E-2 reactTarget 포함 조건(D-08)**: fromLayerSelection 단독(layerIndex 없음) 요청은 변경 전후 모두 reactTarget 미포함이어야 한다. 차이가 생기면 FR-4 위반.
- **E-3 getTab 재사용**: `BackgroundDeps.getTab`이 캡처 외 경로에서 사용되는 것이 발견되면 getTab은 유지하고 result에 근거를 남긴다(D-03 범위 축소).
- **E-4 F-02 등가 경로 부재**: D-05 규칙대로 근거 기록 후 삭제.
- **E-5 'activeTab' 권한**: 캡처 제거 후에도 `wxt.config.ts:13` 무변경(다른 용도 미확인 — 범위 밖).
- **E-6 테스트 문자열 '3d-'**: 잔존 테스트의 pickId 리터럴('3d-1' 등)은 동작 무관 — 삭제 대상 테스트에 포함되지 않으면 유지 허용.
- **E-7 동시 진행 intent**: INT-20261211-140651(문서 잔존 정리)과 파일 중복 없음(`docs/` 미수정).

## 8. 수용 기준 (AC-n)
- **AC-1** 루트에서 아래 rg 결과 0건(FR-1~FR-9):
  `rg -n "SnapshotNodeRef|snapshotNode|snapshotBindings|SNAPSHOT_NODE_EVICTED|SNAPSHOT_NODE_UNMOUNTED|SnapshotNodeSelection|resolveSnapshotNode|snapshot-node|includeTarget|SNAPSHOT_DIRTY|SnapshotDirty|snapshotDirty|snapshot-dirty|CAPTURE_VISIBLE_TAB|captureVisibleTab|CAPTURE_ERROR|CaptureErrorCode|CaptureResult|isActiveTabPermissionError|summarizeCaptureError|handleCapture|PlaygroundSelection|3D" packages/extension -g '!node_modules' -g '!.output' -g '!dist' -g '!.wxt'`
- **AC-2** `rg -n "restore\(|isVisible" packages/extension/lib/overlay` 결과에 Highlight 관련 정의·mock 0건, `rg -n "getTab" packages/extension/lib/background packages/extension/entrypoints/background.ts` 0건(E-3 예외 시 근거 기록).
- **AC-3** `EDIT_CONTEXT_ERROR_CODES`가 `['PICK_EXPIRED']`만 포함하고, `isEditContextErrorCode('PICK_EXPIRED') === true`·기타 문자열 false가 기존 테스트로 통과.
- **AC-4 (D-08)** `install.ts` reactTarget 조건 축소 후, layerIndex 유/무 × fromLayerSelection 유/무 조합에서 결과의 reactTarget 포함 여부가 변경 전과 동일함을 planner가 확인하고 기존/재작성 테스트로 단언한다.
- **AC-5 (D-05)** F-02(overlay host 제외) 검증이 재작성되어 존재하고 통과한다(또는 E-4 근거가 result.md에 기록). F-01 테스트는 includeTarget 없이 유지·통과한다.
- **AC-6 (D-06)** `background-router.test.ts`의 "keeps relaying content results when sender checks are enabled" 테스트가 잔존 content 결과 타입으로 유지·통과한다.
- **AC-7 (D-07)** `LABEL_MODE_LABELS`가 export되지 않고(`rg -n "export const LABEL_MODE_LABELS" packages/extension` 0건), `catalog.test.ts`가 공개 API 단언으로 통과하며, `PlaygroundValues`·`DEFAULT_VALUES` export는 존재한다.
- **AC-8 (FR-10)** `scripts/verify-invariants.test.mjs`에 `'D-04 allowlist 경로만 통과하고 동일 라인의 일반 경로는 차단한다 (F-5)'` 문자열 0건이며 새 테스트명이 차단 검증을 서술하고, `scripts/verify-invariants.mjs`에 `D-04 예외 1파일` 0건. `pnpm lint:invariants` Exit 0.
- **AC-9** 루트에서 `pnpm --filter ./packages/extension typecheck && pnpm --filter ./packages/extension test && pnpm lint` Exit 0.
- **AC-10** 범위 밖 무변경: `git diff --stat -- packages/shared packages/daemon packages/mcp-server packages/extension/wxt.config.ts e2e/support/chrome-globals.d.ts CHANGELOG.md docs/intent/done` 출력 0줄.

## 9. 가정과 리스크
### 결정 기록
- **D-01** (intent) FR-15 point/includeTarget 경로를 범위에 포함 — 근거: 생산자 0건 동일 성격(App.tsx:173-176 point 미전송 → install-content.ts:221,227 includeTarget 항상 false → install.ts:211-225 도달 불가) / 폐기 대안: 별도 아이디어 분리.
- **D-02** (intent) SNAPSHOT_DIRTY·StatusBadge `snapshotDirty` 제거 — INT-20261210-235655 AC-05/E-01 "2D 계약 유지" 번복, 근거: 생산자 0건 / 폐기 대안: 유지.
- **D-03** CAPTURE_VISIBLE_TAB 제거 범위를 부속 고아 심볼·주입·주석·테스트까지 확장. `wxt.config.ts` 'activeTab'·`e2e/support/chrome-globals.d.ts`는 범위 밖 무변경.
- **D-04** snapshotNode·includeTarget/point 제거 시 동반 고아(isSnapshotNodeRef, layer-selection.ts isNonEmptyString import, SnapshotNodeSelection, SnapshotDirtyPayload/Reason, Highlight last/visible, playground/types.ts:1 import)도 제거. EditContextErrorCode는 'PICK_EXPIRED' 단일로 축소(isEditContextErrorCode 정합 유지).
- **D-05** F-02(install.test.ts:165-203)는 잔존 경로로 재작성해 커버리지 유지(등가 경로 부재 시 근거 기록 후 삭제), F-01(:122-163)은 includeTarget 부분만 수정.
- **D-06** background-router.test.ts:630-642 sender 검사 테스트는 잔존 content 결과 타입으로 교체.
- **D-07** PlaygroundValues는 catalog.ts 실사용·DEFAULT_VALUES 외부 사용으로 "미사용 export" 아님 → 무변경(intent `## 제약` "외부 export 제거 시 내부 타입 유지" 조항은 제거하지 않으므로 해당 없음). PlaygroundSelection 삭제, LABEL_MODE_LABELS export만 제거.
- **D-08** install.ts:282 reactTarget 조건 축소 후 기존 동작(fromLayerSelection 포함) 동일 — AC-4로 고정, planner 확인.
- **D-09** intent 미기재 3D 잔존 주석(types.ts:106, slot-selector.ts:3, provider-bridges.test.tsx:102, install.test.ts:122 it 이름·:144)도 정리.
- **D-10** scripts: verify-invariants.test.mjs:170 테스트명을 실제(일반 경로 차단 검증)로, verify-invariants.mjs:62 "(D-04 예외 1파일)"을 빈 allowlist와 일치하게 수정, :74-75 무변경.

### 가정
- researcher 집계(rg, node_modules·dist·.output·docs 제외) 이후 구현 착수 전까지 대상 파일의 추가 변경이 없다(착수 시 planner가 라인 재확인).
- `getTab`은 캡처 전용(message-router.ts:177-179)이라는 researcher 사실이 유효하다(E-3로 대비).

### 리스크
- R-1 테스트 커버리지 유실(F-02·sender 검사) → D-05·D-06 재작성으로 완화.
- R-2 reactTarget 포함 조건 미세 변화 → AC-4로 차단.
- R-3 scripts 주석 변경이 `[배포·계약 자산 경로]` 실질 변경 → §A 3호② 필수(하드) 2-pass(plan §4).
- R-4 대규모 삭제로 인한 고아 import 잔존 → typecheck·oxlint(AC-9)로 검출.

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:`·`- 원 요구(승격 지시):` | §1 | §2(Step 단위 A~I 출처) | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-1~11·§8 AC-1~10 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3(드리프트 2건 교정) | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-1~5·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`·`- D-02:` | §9 D-01~D-10 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | D-01·D-02 폐기 대안 | §6·§7 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-5·§9 가정 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·`## 제약` | §9 가정·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9(모의 독해) | §3·§6 | 기록 |

- 재실존(②): researcher 반환 `경로:라인` 인용, 드리프트 2건(handleCapture 위치, install.test.ts:424-512·install-content.test.ts:702-755) 실제 라인으로 교정, 추가 ±0행 확인(install.ts:186,191,211-225,282 / background.ts:35-38,43-44 / background-router.ts:93,102,306 / background-router.test.ts:96-112,630-642 / schemas.ts:129-156 / install.test.ts:98-203 / verify-invariants.mjs:62 / verify-invariants.test.mjs:170) — 통과.
- 원문 보존(③): 검증 명령·테스트명·주석 원문·커밋 8c95e84·IDEA/INT ID 원문 유지 — 통과.
- 모의 독해(④): 새 세션이 spec §3 표·§4 FR·§8 AC와 plan Step A~I만으로 제거 대상·동반 테스트·검증 명령을 추가 조사 없이 실행 가능 — 통과.

## 10. 미해결 질문 (Open questions)
- 없음
