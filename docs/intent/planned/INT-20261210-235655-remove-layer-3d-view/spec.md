# Spec: 3D 레이어 뷰 기능 전면 삭제 — 코드·테스트·메시지 계약·별도 창·공유 스키마
- Intent: [INT-20261210-235655](intent.md) | Status: planned | 작성일: 2026-12-11
- Intent updated_at: 2026-12-10T23:56:55+09:00

## 1. 개요
- 3D 레이어 뷰는 실제로 사용하지 않는데 코드·테스트·메시지 계약·별도 창 관리 비용만 남아 있다. 기능 플래그로 숨기지 않고 코드·테스트·메시지 계약·별도 창·공유 스키마까지 저장소에서 완전히 제거한다(원 요구: 사용자 지시 2026-12-10, "3D 뷰 전체를 삭제하고, 3D 관련 intent는 done 상태 그대로 이력으로 둔다", 필요 시 git 이력(`41cfdbb` 등)에서 복원).
- 실측 규모: `packages/extension/components/layer-3d/` 12파일 3,414줄 · `packages/extension/lib/layer-3d/` 41파일 7,075줄 · `packages/extension/entrypoints/layer-3d-window/` 5파일 1,486줄 · `packages/extension/lib/main-world/snapshot-3d.ts` 518 · `snapshot-3d.test.ts` 438 · `node-props.ts` 115 · `node-props.test.ts` 167 = CORE 62파일/13,213줄.
- detached window·edit-store·testing 포함 삭제 총계는 69파일/14,799줄이다(`lib/background/detached-window.ts` 508 · `detached-window.test.ts` 474 · `detached-window-registry.ts` 191 · `detached-window-registry.test.ts` 97 · `lib/edit-store/layer-3d-select.ts` 124 · `.test.ts` 155 · `lib/testing/layer-3d.ts` 37). 여기에 `lib/main-world/dom-clone-snapshot.ts`(617줄)와 동반 테스트가 추가로 삭제된다(2D 소비처 0건).
- 유지보수자는 3D 전용 메시지 계약(캡처·별도 창 제어·NodeProps)과 별도 창 수명주기를 함께 덜어낸다. 사용자는 3D 레이어 뷰·별도 3D 창 진입점을 잃지만, 2D 편집·프리뷰·Playground·Breadcrumb·hover pin·symlink 판정은 그대로 유지된다.
- 인계 지시에 따라 이번 산출물은 `spec.md`·`plan.md`까지이며, 구현 착수는 사용자 명시 지시 후 `T-01`부터 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 계약 문서 선갱신: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7(`:278`~초안 주석 `:332`)에서 3D 스키마 정의를 제거하고, 2D가 계속 소비하는 `LayerRectSchema` 1줄만 남긴다(`AGENTS.md:18` "공유 계약 변경 순서" 선행).
- `packages/shared`의 3D 전용 스키마·export·테스트 삭제(D-02, 사용자 확인 2026-12-11).
- `packages/extension`의 3D 전용 디렉터리·파일·별도 창 entrypoint·main-world 3D 수집기·detached window 계층·edit-store 3D 셀렉터·testing 헬퍼 삭제.
- 3D 메시지 타입·payload·파서·라우터 필터·content 배선·install 계층 정리(2D 공유 심볼은 보존).
- SidePanel의 3D 컨트롤러·별도 창 제어·편집 위임·3D UI 섹션 제거(2D fiber 미감지 표시는 보존).
- 3D 단위 테스트·E2E 스펙·E2E 헬퍼 삭제 및 2D 스펙의 3D 단언 제거.
- `scripts/verify-invariants.mjs` allowlist 정리, `THIRD_PARTY_NOTICES.md` 차용 고지 정리, `lib/is-record.ts` 주석 교정, `lib/overlay/pick-guard.ts`의 `data-cp-3d-stage` 제거.
- 빌드 산출물(`output/chrome-mv3/layer-3d-window.html` 등) 정리와 전량 검증(테스트·타입·린트·빌드·E2E).

### Out-of-scope
- 스타일 결정 props(variant·size·sx 등)를 변경 내역 payload에 추가하는 작업 — D-04에 따라 `docs/intent/_ideas/INBOX.md` 아이디어 캡처로만 처리.
- 3D 기능 재설계·대체 뷰 신설, 3D 스테이지 렌더 방식 변경.
- `packages/daemon`·`packages/mcp-server` 변경 — `Layer3D*`/`ViewerContainerMode` import 0건(daemon·mcp-server 실측 0).
- 3D 전용 storage 키 `csspicker.layer3d.windowBounds`의 값 마이그레이션 — D-05에 따라 접근 코드만 삭제하고 잔존 값은 그대로 둔다.
- 3D 관련 완료 intent(`INT-20261210-003123`, `INT-20261209-165952`·`165953`·`165954`, `INT-20261206-005147`, `INT-20261204-014557` 등) 문서 수정 — D-03에 따라 `done` 이력 보존.
- 2D 기능 동작 변경(편집·프리뷰·Playground·Breadcrumb 층 재선택·hover pin·symlink 판정), `e2e/tests/ui/layer-cycling.spec.ts`(136줄, 2D Breadcrumb 테스트) 변경.
- `packages/extension/lib/main-world/install.ts:311-341`의 `EDIT_CONTEXT_REQUEST` 경로와 `snapshotBindings`(Element LRU) — 유지 대상이다.

## 3. 영향 시스템 · 모듈 · 데이터

### 3.1 경로 기준
- `packages/extension`에는 `src/`가 없다. 실제 경로는 `packages/extension/components/`·`lib/`·`entrypoints/`다(`packages/extension/package.json:6-12`·`packages/extension/wxt.config.ts:1-19`).
- 기준 브랜치 `main`, 기준 HEAD `006e54e`. 착수 전 워킹트리에 무관 변경이 남아 있으므로(intent `## 제약` 참조) 정리 후 시작한다.

### 3.2 공유 계약(`packages/shared`)·계약 문서
| 경로 | 실측 | 처리 |
| :--- | :--- | :--- |
| `packages/shared/src/schemas/layer-3d.ts` | 68줄 — `:11` `Layer3DModeSchema = z.enum(['subtree-focus', 'full-page'])`, `:12` `CameraPresetSchema`, `:13` `ViewerContainerModeSchema = z.enum(['sidepanel', 'window'])`, `:14` `Layer3DNodeSchema`(정의 `:15`)·`:15` `nodeId`, `:32` `WrapperClusterSchema`, `:38` `Layer3DSnapshotSchema`, `:50` `Layer3DViewStateSchema`·`:51` `containerMode: ViewerContainerModeSchema`, 타입 7종 `:62-68` | 3D 스키마 7종 삭제. `LayerRectSchema`(`:5`)·`LayerRect`(`:61`)는 2D 소비가 있어 **잔존** |
| `packages/shared/src/index.ts` | 234줄 — export 블록 `:133-150`(`:134` `CameraPresetSchema`, `:135` `Layer3DModeSchema`, `:136` `Layer3DNodeSchema`, `:137` `Layer3DSnapshotSchema`, `:138` `Layer3DViewStateSchema`, `:140` `ViewerContainerModeSchema`, `:141` `WrapperClusterSchema`, 타입 8종 `:142-149`) | 3D 항목 삭제, `:139` `LayerRectSchema`·`:147` `type LayerRect` 유지 |
| `packages/shared/src/schemas/layer-3d.test.ts` | 96줄 | 파일 삭제(3D 스키마 전용) |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | `:278` `#### 6.1.7 3D 레이어 스키마 (Layer3D* — ② 소비)`, 코드블록 `:279-330`(`:280` `LayerRectSchema`, `:281` `Layer3DModeSchema`, `:282` `CameraPresetSchema`, `:283` `ViewerContainerModeSchema`, `:285-301` `Layer3DNode` 표, `:302-307` `WrapperCluster`, `:308-319` `Layer3DSnapshot`, `:320-329` `Layer3DViewState`), 초안 주석 `:331-332`, 다음 절 `:333` `#### 6.1.8` | 3D 정의 제거·`LayerRectSchema` 1줄만 유지, 절 번호 `6.1.7`/`6.1.8` 유지(`:599`·`:728`이 `§6.1.8`을 참조) |

### 3.3 extension 3D 모듈·별도 창·detached window(삭제)
| 경로 | 실측 | 처리 |
| :--- | :--- | :--- |
| `packages/extension/components/layer-3d/` | 12파일 3,414줄 | 디렉터리 삭제(`Scene3DStage.tsx:283`의 `data-layer3d-stage` 포함) |
| `packages/extension/lib/layer-3d/` | 41파일 7,075줄 — `window-bounds.ts`(130줄): `:8` `DETACHED_3D_WINDOW_BOUNDS_KEY = 'csspicker.layer3d.windowBounds'`, `:9-10` 기본/최소 크기, `:93-98` `loadWindowBounds`, `:101-110` `saveWindowBounds` | 디렉터리 삭제 |
| `packages/extension/entrypoints/layer-3d-window/` | 5파일 1,486줄 — `DetachedLayer3DApp.tsx` 792 · `DetachedLayer3DApp.test.tsx` 636 · `main.tsx` 28 · `style.css` 18 · `index.html` 12 | 디렉터리 삭제(별도 창 entrypoint 폐지) |
| `packages/extension/lib/main-world/snapshot-3d.ts` / `snapshot-3d.test.ts` | 518 / 438 | 삭제 |
| `packages/extension/lib/main-world/node-props.ts` / `node-props.test.ts` | 115 / 167 | 삭제(`install.ts:292`의 `memoizedProps` 유일 소비) |
| `packages/extension/lib/main-world/dom-clone-snapshot.ts` | 617줄 — export `REACT_CLONE_MIN_VERSION`(`:12`)·`VISUAL_STYLE_PROPS`(`:155`)·`DomClonePlaneTarget`(`:164`)·`CollectDomCloneBundleDeps`(`:172`)·`parseReactSemver`(`:186`)·`isReactVersionSupportedForClone`(`:203`)·`utf8ByteLength`(`:365`)·`collectDomCloneBundle`(`:391`). 2D 소비처 0건(유일 import `lib/messages/install-content.ts:33`) | 파일 전체 삭제(동반 테스트 포함) |
| `packages/extension/lib/background/detached-window.ts` / `.test.ts` | 508 / 474 | 삭제 |
| `packages/extension/lib/background/detached-window-registry.ts` / `.test.ts` | 191 / 97 | 삭제 |
| `packages/extension/lib/edit-store/layer-3d-select.ts` / `.test.ts` | 124 / 155 — edit-store 내 3D 전용 파일은 이 2개뿐(`types.ts`·`reducer.ts`·`selectors.ts`에 3D 심볼 0) | 2파일 삭제 |
| `packages/extension/lib/testing/layer-3d.ts` | 37 — testing 11개 중 3D 전용 1개 | 1파일 삭제(`render.tsx`·`synthetic-portal.ts`·`trusted-event.ts`·`synthetic-style-sheets.ts`·`layer-chain-scenario.ts`·`edit-item.ts`·`memory-storage.ts`·`raf.ts`·`synthetic-fiber.ts`·`synthetic-mount-tree.ts`는 유지) |

### 3.4 메시지 계약·파서·라우터·배선(수정)
| 경로 | 실측 지점 | 처리 |
| :--- | :--- | :--- |
| `lib/messages/types.ts` | 383줄 — 3D import `:6-8`, `Layer3DCloneBundle` `:13`·`:226`, `CAPTURE_3D_SNAPSHOT`/`SNAPSHOT_3D_RESULT` `:33-34`, 별도 창 제어 `:45-53`, `SnapshotNodeRef` `:56-61`, `Capture3DSnapshotPayload`/`Snapshot3DResultPayload` `:214-226`, `:286-343`(Open/Focus/Close/Query/Status/Selected/ErrorCode/Response), NodeProps 계약 `:345-381` | 해당 심볼 삭제. `:36-39`(`RESTORE_AFTER_CAPTURE`·`HIGHLIGHT_2D_NODE`·`SNAPSHOT_DIRTY`·`LAYER_STACK_REQUEST`)는 3D 명명이 아니므로 삭제 대상에서 제외(D-08 조건부만 검토) |
| `lib/messages/schemas.ts` | 810줄 — import `:1`, `:7-8`, `:14-33`, `:52`(`parseAndSanitizeCloneBundle` from `../layer-3d/dom-sanitizer`), `:55`(`parseWorkArea` from `../layer-3d/window-bounds`), `:479-546`(`parseCapture3DSnapshot`·`parseSnapshot3DResult`, `:518` `Layer3DSnapshotSchema.safeParse`), `:633-705`(별도 창 파서 5종, `:648` `Layer3DViewStateSchema.safeParse`, `:699` `Layer3DSnapshotSchema.safeParse`), `:737-810`(NodeProps 파서 `:766`·`:784`) | 3D 파서·payload 검증 삭제. `LayerRectSchema` 검증(`:266`·`:563`, 2D) 보존 |
| `lib/messages/install-content.ts` | 1050줄 — `:1`, `:11`(`../layer-3d/capture-sequence`), `:21`·`:90`·`:94`·`:172`(`PortLike`), `:22`(`../layer-3d/direct-transport`), `:31`(`../layer-3d/node-props-transport`), `:33`(`../main-world/dom-clone-snapshot` `utf8ByteLength`), 사용 `:374`·`:466`, `:497`, `:797`(`CAPTURE_3D_SNAPSHOT`), `:849`(`handleDirectMessage`)·`:850`(`DIRECT_NODE_PROPS_MESSAGE_TYPE`)·`:887`(`DIRECT_CLONE_MESSAGE_TYPE`), `:916`(`handleDirectPort(port)`)·`:917`(`parseLayer3DWindowPortName(port.name)`)·`:934`(`port.name !== DIRECT_CLONE_PORT_NAME`) | 3D 캡처·clone·NodeProps 경로와 `PortLike` lifecycle 삭제. 수락 대상이 3D 전용(`csspicker-layer3d:<tabId>`·`csspicker-3d-clone`·`DIRECT_NODE_PROPS_MESSAGE_TYPE`)이라 2D 공유 없음 |
| `lib/messages/background-router.ts` | 396줄 — `:80`(TO_CONTENT_TYPES `CAPTURE_3D_SNAPSHOT`), `:94`(TO_SIDEPANEL_TYPES `SNAPSHOT_3D_RESULT`), `:232`(별도 3D 창 sender 바인딩 주석), `:256`(SidePanel·별도 3D 창 → content 주석) | 3D 필터·주석 정리 |
| `entrypoints/content.ts` | 87줄 — `:5`(`import type { PortLike }`), `:37`(`installContentFeatures`), `:51`(`handleDirectMessage`), `:71`(`handleDirectPort`) | `:5`·`:51`·`:71`의 direct 경로 제거, `:37` 호출은 유지 |
| `entrypoints/background.ts` | `:105`(`createDetachedWindowRegistry()`), `:106`(`detachedDeps`), `:115-119`(storage get/set/remove 주입), `:142`(`handleDetachedWindowMessage(...)`) | detached window 배선 일체 제거(동일 모듈의 탭 제거·갱신·attach·popup 제거·bounds 변경 배선 포함) |
| `lib/main-world/install.ts` | 422줄 — import `:15`·`:18`·`:23-27`·`:30`·`:31`, 바인딩 `:58-61`·`:149-156`, 3D 캡처 `:196-261`(`:205` collect 호출·`:244` `collectDomCloneBundle`·`:255` `SNAPSHOT_3D_RESULT` 응답), NodeProps `:263-301`(`:292` `memoizedProps`), 유지 대상 `:311-341`(`EDIT_CONTEXT_REQUEST`·`snapshotBindings`(Element LRU)·`:323` `'SNAPSHOT_NODE_EVICTED'`) | 3D 캡처·NodeProps·`snapshotFibers`/`memoizedProps` 삭제, `:311-341` 보존 |

### 3.5 SidePanel·edit-store·testing(수정/삭제)
| 경로 | 실측 지점 | 처리 |
| :--- | :--- | :--- |
| `entrypoints/sidepanel/App.tsx` | 1,343줄 — import `:7-8`·`:26`·`:29`·`:40`(`createLayer3DController`)·`:42`(`DEFAULT_3D_VIEW_STATE`)·`:44`(`draftFrom3DNode`), 상태 `:78-82`(`Pending3DEdit`)·`:127`·`:326`(`layer3dRef`)·`:331`(`handle3DEditRef`)·`:341`, 컨트롤러 `:439`·`:486-517`·`:520`·`:686`, 별도 창 `:454`·`:824-825`·`:837-839`·`:1115-1162`·`:1184`, 편집 위임 `:677-724`·`:852-871`·`:1056`(`handle3DEdit`)·`:1126`(`containerMode: 'window'`), UI 섹션 `:1306-1332`(`:1307` `aria-label="3D 레이어 뷰"`, `:1309` `data-layer3d-section=""`, `:1311` 제목, `:1323` 버튼, `:1325` `data-layer3d-window-button=""`, `:1326` `data-window-open`, `:1330` `'창으로 이동' / '3D 뷰 열기'`, `:1305`는 빈 줄) | 3D 상태·컨트롤러·별도 창 제어·UI 섹션 삭제. `:818`(`PREVIEW_SET_RESULT`의 `detachedTarget`)·`:1181`·`:1239`·`:1261`(2D fiber 미감지 표시)은 보존 |
| `lib/edit-store/*` | 3D 전용 파일 2개(`layer-3d-select.ts`·`.test.ts`) 외 3D 심볼 0 | 2파일 삭제, 나머지 무변경 |
| `lib/testing/layer-3d.ts` | 37줄 | 삭제(나머지 10개 유지) |

### 3.6 스크립트·고지·주석(수정)
| 경로 | 실측 지점 | 처리 |
| :--- | :--- | :--- |
| `scripts/verify-invariants.mjs` | 381줄 — `INNER_HTML_SCAN_DIRS` `:63`, `INNER_HTML_EXCLUDED_DIR` `:71`, `INNER_HTML_RE` `:72`, 주석 `:74`, `:75` `INNER_HTML_ALLOWLIST = new Set(['packages/extension/lib/layer-3d/stage-srcdoc.ts'])`, 호출 `:360` | `:75` allowlist 항목 제거(빈 Set 유지)·`:74` 주석 정리, `:360` 스캔 호출 유지 |
| `scripts/verify-invariants.test.mjs` | `:173`·`:176` allowlist 경로 단언 | 3D 경로 케이스 제거, 일반 경로 차단 케이스 유지 |
| `scripts/verify-docs.mjs` | 3D 문자열 검사 0건 | 무변경 |
| `THIRD_PARTY_NOTICES.md` | `:57-89`의 `charpeni/react-anatomy` `6738e2c` 고지 — 차용 범위 `lib/main-world/dom-clone-snapshot.ts`·`lib/layer-3d/stage-srcdoc.ts`·`components/layer-3d/Scene3DStage.tsx`, 3D 스테이지 CSP 문구 | 3D 차용분·MIT 블록·CSP 문구 제거(남는 차용분 0건) |
| `lib/overlay/pick-guard.ts` | 35줄 — `:5` 주석("3D 스테이지… Pick 할 수 없다"), `:8` `OWN_ATTRIBUTES = ['data-cp-overlay', 'data-cp-3d-stage']`, `:25-28` 판정 루프 | `data-cp-3d-stage` 항목·주석 문구만 제거, 루프 유지(`data-cp-3d-stage` 프로덕션 부여 지점 0건, 실제 스테이지 속성은 `data-layer3d-stage` — `components/layer-3d/Scene3DStage.tsx:283`) |
| `lib/is-record.ts` | `:1` 주석이 `layer-3d/dom-sanitizer.ts` 로컬 가드를 참조 | 외부 파일 참조 제거 문구 교정 |

### 3.7 E2E·단위 테스트(삭제/수정)
| 경로 | 실측 | 처리 |
| :--- | :--- | :--- |
| `e2e/support/layer-3d.ts` | 57줄 — export `:8` `pickNestedLeaf`·`:27` `collectDetachedWindowErrors`·`:49` `pickAndOpen3DWindow`, import 스펙 3개(`layer-3d-planes.spec.ts:2`·`layer-3d-panels.spec.ts:2`·`layer-3d-capture-focus.spec.ts:2`) | 삭제 |
| `e2e/tests/ui/layer-3d-planes.spec.ts` | 362줄(테스트 `:15`·`:117`·`:232`) | 삭제 |
| `e2e/tests/ui/layer-3d-panels.spec.ts` | 220줄(테스트 `:9`·`:85`·`:180`) | 삭제 |
| `e2e/tests/ui/layer-3d-capture-focus.spec.ts` | 236줄(테스트 `:40`) | 삭제 |
| `e2e/tests/ui/cdp-perf-guard.spec.ts` | 87줄 — 파일 전체가 3D: `:19-40` `pickNestedLeafAndWait3D`, `:37-38` `open3DWindow`+`[data-scene-root]`, `:42` 테스트 `3D 카메라 프리셋 10회 토글…(AC-7)`, `:58-65` `[data-camera-preset]` 토글 | 삭제 |
| `e2e/support/perf-cdp.ts` | 51줄 — `cdp-perf-guard` 단독 소비(`:10`) | 삭제(D-07) |
| `e2e/support/extension.ts` | 292줄 — `:7` `type Layer3DSnapshot`, `:19` `SNAPSHOT_3D_RESULT`, `:74-85` SW 스파이 수집 분기, `:113` `CapturedSnapshot = Layer3DSnapshot & {...}`, `:115-120` `listSnapshots`, `:123-138` `waitForSnapshot`, `:137` `'timed out waiting for a matching SNAPSHOT_3D_RESULT'` | 3D 스냅샷 수집·헬퍼 제거(`waitForSnapshot` 소비 스펙은 아래 2개뿐) |
| `e2e/support/ui.ts` | 325줄 — `:19-22` `RELAY_TYPES`의 `'CAPTURE_3D_SNAPSHOT'`(`:20`, 사용 스펙 0건), `:294` `DETACHED_3D_WINDOW_PATH = '/layer-3d-window.html'`, `:301` `open3DWindow` | 3D 항목·상수·헬퍼 제거 |
| `e2e/tests/ui/hover-portal.spec.ts` | 131줄 — 3D 블록 `:73-109`(`:75` `open3DWindow`, `:76` `[data-layer3d-stage]`, `:84` `CAPTURE_3D_SNAPSHOT`, `:92` `waitForSnapshot`, `:103-109` `[data-layer-inspector]`/`[data-node-id]`/`[data-inspector-kind="user"]`), 2D 검증 `:12-71`·`:111-130` | 3D 블록만 제거, 2D 검증 보존 |
| `e2e/tests/core/symlink.spec.ts` | 102줄 — 3D 블록 `:59-84`(`:64` `CAPTURE_3D_SNAPSHOT`, `:70` `waitForSnapshot`, `:76-79` `packages/ui/src/components/Button.tsx` 필터, `:80-84` `isLibrary`/`isLibrarySource` 단언), `:86` 이후 2D draft 검증 | 3D 블록만 제거, 2D 검증 보존 |
| `entrypoints/sidepanel/App.test.tsx` | 1,054줄 — `:632-713` `it('sends snapshotNode without point on a 3D window edit and recaptures via SW on SNAPSHOT_NODE_EVICTED (AC-05)'`, `:777-1054` `describe('App — detached 3D window (INT-20261206-005147)'`(하위 `:838`·`:865`·`:905`·`:923`·`:935`·`:967`·`:982`·`:1007`) | 3D 테스트 제거. `:524` 테스트·`:547`·`:560`·`:575`(`HIGHLIGHT_2D_NODE`, 2D breadcrumb) 보존 |
| `lib/messages/schemas.test.ts` | 556줄 — `:2`(`DEFAULT_3D_VIEW_STATE`), 3D 파서 import `:5`·`:6`·`:7`·`:13`·`:16-17`(NodeProps)·`:18`·`:26`, 3D 테스트 `:260-294`·`:296-316`·`:318-346`·`:395-477`·`:479-555` | 3D 케이스 제거. `:348-393`(`LAYER_STACK_REQUEST/RESULT`, 2D) 보존 |
| `lib/messages/install-content.test.ts` | 1,789줄 — `:4`·`:16`·`:20`·`:21`·`:1343`·`:1433-1438`, 3D 블록 `:571-1789`(`describe('installContentFeatures — 3D capture & dirty (FR-12·FR-14)')`, 중첩 `:1591` layer3d window lifecycle port·`:1673` node props direct request) | 3D 블록 제거, 2D 케이스 보존 |
| `lib/messages/background-router.test.ts` | 558줄 — `:87-101`, `:457-557`(`describe('detached 3D window senders (INT-20261206-005147 FR-08)')` — `:469`·`:482`·`:501`·`:517`·`:531`·`:543`) | 3D describe 제거. `:102-118`·`:517` 인접 `SNAPSHOT_DIRTY`(2D 계약) 케이스는 실측 후 보존 |
| `lib/overlay/pick-guard.test.ts`·`lib/overlay/controller.test.ts` | `pick-guard.test.ts:37`·`controller.test.ts:160,389` `data-cp-3d-stage` 단언 | 3D 속성 단언만 제거(2D 판정 테스트 유지) |

### 3.8 빌드 산출물
- `packages/extension/output/chrome-mv3/layer-3d-window.html`
- `packages/extension/output/chrome-mv3/chunks/layer-3d-window-G8wIr6WE.js`
- `packages/extension/output/chrome-mv3/assets/layer-3d-window-BBOI_ayY.css`
- `packages/extension/output/`은 `.gitignore:18`로 추적되지 않는다. 삭제 후 재빌드로 재생성 여부를 확인한다. `packages/extension/wxt.config.ts:10-15` manifest에는 `web_accessible_resources`가 없고(별도 창은 `browser.windows.create`로 확장 페이지 직접 로드) `layer-3d-window` entrypoint 선언도 없다.

### 3.9 보존 대상(삭제 금지)
- 2D 메시지 계약: `OVERLAY_PICK_MODE`·`PICK_STATE`·`EDIT_CONTEXT_REQUEST/RESULT`·`PREVIEW_*`·`SET_HOVER_PIN(_RESULT)`·`HIGHLIGHT_2D_NODE`·`SNAPSHOT_DIRTY`·`LAYER_STACK_REQUEST/RESULT`·`TAB_NAVIGATED`(`types.ts`).
- 2D 파서·payload: `parseEditContext*`·`parseHighlight2DNode`·`parseLayerStack*`·`parseOverlayPickMode`·`parsePickState`·`parsePreview*`·`parseSetHoverPin*`·`parseTabNavigated`(`schemas.ts`).
- `LayerRectSchema`(`layer-3d.ts:5`)·`LayerRect`(`:61`) — `types.ts:112`(`EditContextResult.rect`, FR-11 2D 하이라이트)·`types.ts:249`(`Highlight2DNodePayload.rect`)·`schemas.ts:266`·`:563` 소비.
- `lib/main-world/install.ts:311-341`(`EDIT_CONTEXT_REQUEST`·`snapshotBindings`·`'SNAPSHOT_NODE_EVICTED'`).
- `e2e/tests/ui/layer-cycling.spec.ts`(136줄, 2D), `e2e/tests/ui/hover-portal.spec.ts` 2D 구간, `e2e/tests/core/symlink.spec.ts` 2D 구간, `App.test.tsx` 2D 테스트, `lib/testing/` 10개.
- `packages/daemon/src`·`packages/mcp-server/src`(3D 참조 0건).

### 3.10 데이터
- `browser.storage.local` 키 `csspicker.layer3d.windowBounds`: 읽기/쓰기 코드(`lib/layer-3d/window-bounds.ts:93-98`·`:101-110`, 배선 `entrypoints/background.ts:115-119`)만 삭제. 기존 저장 값은 삭제·이관하지 않는다(D-05). 스키마·마이그레이션 파일 변경은 없다.

## 4. 기능 요구사항 (FR-n)
- **FR-01 계약 문서 선갱신**: `packages/shared` 변경 전에 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7(`:278`)에서 3D 정의(`:281-332`)를 제거하고 `LayerRectSchema`(`:280`) 1줄만 남긴다. 절 번호 `6.1.7`·`6.1.8`은 유지한다(`:599`·`:728`의 `§6.1.8` 참조 보존). 근거 규칙: `AGENTS.md:18`.
- **FR-02 shared 3D 스키마·export·테스트 삭제**: `Layer3DModeSchema`·`CameraPresetSchema`·`ViewerContainerModeSchema`·`Layer3DNodeSchema`·`WrapperClusterSchema`·`Layer3DSnapshotSchema`·`Layer3DViewStateSchema`와 대응 타입(`layer-3d.ts:62-68` 7종) 및 `index.ts:133-150`의 3D export를 삭제하고 `layer-3d.test.ts`(96줄)를 삭제한다. `LayerRectSchema`·`LayerRect`는 보존한다.
- **FR-03 extension 3D 모듈 삭제**: `components/layer-3d/`(12파일)·`lib/layer-3d/`(41파일)·`entrypoints/layer-3d-window/`(5파일)·`lib/main-world/snapshot-3d.ts`(+테스트)·`lib/main-world/node-props.ts`(+테스트)·`lib/main-world/dom-clone-snapshot.ts`(+테스트)를 삭제한다.
- **FR-04 detached window 계층 삭제**: `lib/background/detached-window.ts`(`:508`)·`detached-window-registry.ts`(`:191`)와 테스트를 삭제하고 `entrypoints/background.ts:105`·`:106`·`:115-119`·`:142` 및 같은 모듈의 탭·창 이벤트 배선을 제거한다.
- **FR-05 메시지 계약·파서 정리**: `types.ts`의 3D 심볼(import `:6-8`, `:13`, `:33-34`, `:42-43`, `:45-53`, `:56-61`, `:214-226`, `:286-343`, `:345-381`)과 `schemas.ts`의 3D import·파서(`:1`·`:7-8`·`:14-33`·`:52`·`:55`·`:479-546`·`:633-705`·`:737-810`)를 삭제한다. `types.ts:36-39`(`RESTORE_AFTER_CAPTURE`·`HIGHLIGHT_2D_NODE`·`SNAPSHOT_DIRTY`·`LAYER_STACK_REQUEST`)와 `:40`(`LAYER_STACK_RESULT`)은 2D 계약이므로 보존한다.
- **FR-06 라우터·content·install 배선 정리**: `background-router.ts:80`·`:94`·`:232`·`:256`, `content.ts:5`·`:51`·`:71`, `install-content.ts`의 3D 경로(`:1`·`:11`·`:21`·`:22`·`:31`·`:33`·`:90`·`:94`·`:172`·`:374`·`:466`·`:497`·`:797`·`:849-850`·`:887`·`:916-917`·`:934`), `main-world/install.ts`의 3D 경로(`:15`·`:18`·`:23-27`·`:30`·`:31`·`:58-61`·`:149-156`·`:196-261`·`:263-301`)를 제거하고 `:311-341`을 보존한다.
- **FR-07 SidePanel 정리**: `App.tsx`의 3D import·상태·컨트롤러·별도 창 제어·편집 위임(`:7-8`·`:26`·`:29`·`:40`·`:42`·`:44`·`:78-82`·`:127`·`:326`·`:331`·`:341`·`:439`·`:454`·`:486-517`·`:520`·`:686`·`:677-724`·`:824-825`·`:837-839`·`:852-871`·`:1056`·`:1115-1162`·`:1126`·`:1184`)과 3D UI 섹션(`:1306-1332`)을 제거한다. 2D fiber 미감지 표시(`:1181`·`:1239`·`:1261`)와 `:818`은 보존한다.
- **FR-08 NodeProps 경로 제거**: NodeProps 메시지 계약(`types.ts:345-381`, `types.ts:214-226`의 payload 중 해당분), 파서(`schemas.ts:737-810`), main-world 수집(`install.ts:263-301`, `install.ts:292` `memoizedProps`)과 direct 전송(`install-content.ts:849-850`·`:887`·`:916-934`, `lib/layer-3d/node-props-transport.ts`)을 제거한다.
- **FR-09 테스트·E2E 정리**: 3D E2E 4종(`layer-3d-planes`·`layer-3d-panels`·`layer-3d-capture-focus`·`cdp-perf-guard`)과 헬퍼(`e2e/support/layer-3d.ts`·`e2e/support/perf-cdp.ts`)를 삭제하고, `e2e/support/extension.ts`·`e2e/support/ui.ts`의 3D 수집·상수·헬퍼를 제거한다. `hover-portal.spec.ts:73-109`·`symlink.spec.ts:59-84`의 3D 블록만 제거하고 2D 구간을 보존한다. 3D 단위 테스트(`App.test.tsx:632-713`·`:777-1054`, `schemas.test.ts` 3D 케이스, `install-content.test.ts:571-1789`, `background-router.test.ts:457-557`)를 제거한다.
- **FR-10 스크립트·고지·주석 정리**: `verify-invariants.mjs:75` allowlist 항목과 `:74` 주석을 정리하고 `verify-invariants.test.mjs:173`·`:176`의 3D 경로 단언을 제거한다. `THIRD_PARTY_NOTICES.md:57-89`에서 3D 차용분·MIT 블록·CSP 문구를 제거한다. `pick-guard.ts:5`·`:8`의 `data-cp-3d-stage`와 `is-record.ts:1`의 3D 파일 참조 주석을 교정한다. `pick-guard.test.ts:37`·`controller.test.ts:160,389`의 3D 속성 단언을 정리한다.
- **FR-11 빌드 산출물 정리**: `output/chrome-mv3/layer-3d-window.html`·`chunks/layer-3d-window-G8wIr6WE.js`·`assets/layer-3d-window-BBOI_ayY.css`를 제거하고, 재빌드 후 3D 산출물이 재생성되지 않음을 확인한다.
- **FR-12 전량 검증**: 루트 `lint`/`lint:invariants`/`format:check`/`typecheck`/`test`/`build`/`test:e2e:core`/`typecheck:e2e`와 extension `build`(`wxt build && node scripts/verify-manifest.mjs`)·`typecheck`·`test`를 실행하고 결과를 기록한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 2D 무회귀**: 2D 편집·프리뷰·Playground·Breadcrumb 층 재선택·hover pin·symlink 판정 테스트가 삭제 후에도 통과해야 한다. `App.test.tsx`의 2D 테스트(예: `:524`), `schemas.test.ts:348-393`, `background-router.test.ts:102-118`, `hover-portal.spec.ts:12-71`·`:111-130`, `symlink.spec.ts:86` 이후, `layer-cycling.spec.ts`를 보존한다.
- **NFR-02 계약·타입 정합성**: 삭제 후 `@csspicker/shared`에서 3D 계약 심볼이 0건이고, `daemon`·`mcp-server`·`extension`에서 재정의 없이 import만 사용하는 단방향 의존(`AGENTS.md` §4.1)을 유지한다. `pnpm typecheck`(전 패키지) 통과가 조건이다.
- **NFR-03 인코딩·포맷 규약**: 모든 변경 파일은 UTF-8 No BOM·순수 LF·파일 끝 개행·2-space 들여쓰기를 유지한다(`.editorconfig`·`.gitattributes` SSOT). `format:check`(`oxfmt --check packages scripts`) 통과.
- **NFR-04 빌드 위생**: extension 빌드 산출물에 `layer-3d-window` entrypoint·chunk·asset·manifest 항목이 0건이어야 한다(`scripts/verify-manifest.mjs` 통과).
- **NFR-05 정적 검사 무손상**: `lint:invariants`(no-inner-html·sync-fs·중복 스키마·토큰 비교)와 `verify-docs.mjs`가 3D 파일 삭제 후에도 통과해야 한다.
- **NFR-06 잔존 참조 0**: 3D 식별자(`CAPTURE_3D_SNAPSHOT`·`SNAPSHOT_3D_RESULT`·`DETACHED_3D_WINDOW`·`LAYER3D_WINDOW_SELECTED`·`data-layer3d`·`data-cp-3d-stage`·`layer-3d`)가 소스·테스트·스크립트에서 0건이어야 한다(이력 문서 `docs/intent/done/**`는 제외).
- **NFR-07 검증 회귀 기준**: 직전 회차 테스트 수는 shared 160·daemon 519·extension 906·mcp-server 46(`INT-20261209-152129` 결과 기준)이며, 삭제로 인한 감소만 허용하고 실패 0건을 요구한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 확정 — 제거되는 공유 계약
- `Layer3DModeSchema = z.enum(['subtree-focus', 'full-page'])`(`layer-3d.ts:11`)
- `CameraPresetSchema = z.enum(['isometric-45', 'top-down-2d', 'side-explode'])`(`:12`)
- `ViewerContainerModeSchema = z.enum(['sidepanel', 'window'])`(`:13`) — `Layer3DViewStateSchema.containerMode`(`:51`)
- `Layer3DNodeSchema`(`:14`, `nodeId` `:15`) · `WrapperClusterSchema`(`:32`) · `Layer3DSnapshotSchema`(`:38`) · `Layer3DViewStateSchema`(`:50`)
- 타입 export: `Layer3DMode`·`CameraPreset`·`ViewerContainerMode`·`Layer3DNode`·`WrapperCluster`·`Layer3DSnapshot`·`Layer3DViewState`(`:62-68` 7종)
- `packages/shared/src/index.ts:133-150` export 블록 중 3D 항목
- 계약 문서 표기: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7(`:278`)의 3D 스키마 정의(초안 표기 `:331-332` 포함)

### 6.2 확정 — 제거되는 메시지 계약
- 타입: `CAPTURE_3D_SNAPSHOT`·`SNAPSHOT_3D_RESULT`(`types.ts:33-34`), `NODE_PROPS_REQUEST`·`NODE_PROPS_RESULT`(`:42-43`), `OPEN/FOCUS/CLOSE/QUERY_DETACHED_3D_WINDOW`·`DETACHED_3D_WINDOW_STATUS`·`LAYER3D_WINDOW_SELECTED`(`:45-53`), `SnapshotNodeRef`(`:56-61`), `Capture3DSnapshotPayload`/`Snapshot3DResultPayload`(`:214-226`), 별도 창 payload·상태·에러 코드(`:286-343`), NodeProps 계약(`:345-381`)
- 파서: `parseCapture3DSnapshot`·`parseSnapshot3DResult`(`schemas.ts:479-546`), 별도 창 파서 5종(`:633-705`), `parseNodePropsRequest`·`parseNodePropsResult`(`:737-810`)
- 직접 포트/메시지: `csspicker-layer3d:<tabId>`·`csspicker-3d-clone`·`DIRECT_NODE_PROPS_MESSAGE_TYPE`(`install-content.ts:850`·`:887`·`:917`·`:934`)

### 6.3 확정 — 유지되는 계약(2D)
- `LayerRectSchema`(`layer-3d.ts:5`)·`LayerRect`(`:61`)와 그 소비(`types.ts:112`·`:249`, `schemas.ts:266`·`:563`)
- 2D 메시지 타입·파서 목록은 §3.9 참조
- `lib/main-world/install.ts:311-341`의 `EDIT_CONTEXT_REQUEST` → `snapshotBindings`(Element LRU) 재수집 경로와 `'SNAPSHOT_NODE_EVICTED'`(`:323`)
- `SNAPSHOT_DIRTY`·`LAYER_STACK_REQUEST/RESULT` 계약(`types.ts:38-40`, `background-router.test.ts:102-118`) — D-08에 따라 `RESTORE_AFTER_CAPTURE`(`types.ts:36`)만 잔여 사용처 확인 후 조건부 제거

### 6.4 데이터 저장
- `browser.storage` 키 `csspicker.layer3d.windowBounds`(`lib/layer-3d/window-bounds.ts:8`): 접근 코드만 삭제, 값 무변경(D-05). 신규/변경 스키마·마이그레이션 없음.

### 6.5 빌드 entrypoint
- WXT entrypoint `entrypoints/layer-3d-window/`(html·main·style) 삭제로 빌드 entry `layer-3d-window.html`이 사라진다. `wxt.config.ts:10-15` manifest는 수정 없이도 성립한다(`web_accessible_resources` 미사용).

## 7. 예외 · 엣지 케이스
- **E-01 2D 공유 심볼 오삭제 방지**: `types.ts:36-39`·`LayerRectSchema`·`LayerRect`·`HIGHLIGHT_2D_NODE`·`SNAPSHOT_DIRTY`·`LAYER_STACK_*`는 2D 소비가 있으므로, 삭제 전 `rg`로 소비처를 재확인하고 컴파일 에러로 회귀를 감지한다.
- **E-02 D-08 조건부 제거**: `PREPARE_CAPTURE_HIDE`·`RESTORE_AFTER_CAPTURE`는 1차 삭제 범위에 넣지 않는다. 3D 제거 후 `rg "PREPARE_CAPTURE_HIDE|RESTORE_AFTER_CAPTURE"`로 잔여 사용처를 확인해 dead이면 같은 작업에서 제거하고, 2D 사용처가 있으면 유지한다. 판정 결과를 `result.md`에 1줄 기록한다.
- **E-03 storage 잔존 값**: `csspicker.layer3d.windowBounds` 값이 남아도 접근 코드가 없으므로 동작 영향 0(D-05). 삭제 마이그레이션을 추가하지 않는다.
- **E-04 `dom-clone-snapshot.ts` 2D 소비 0건 확인**: 유일한 비-3D import는 `install-content.ts:33`(`utf8ByteLength`, 3D 캡처 바이트 계산)뿐이고, `layer-3d` 모듈과 자체 테스트 외 소비가 없다. 삭제 전 `rg "dom-clone-snapshot"`으로 재확인한다.
- **E-05 E2E 고아화**: `e2e/support/perf-cdp.ts`는 `cdp-perf-guard.spec.ts:10` 단독 소비이므로 스펙과 함께 삭제한다(D-07). `waitForSnapshot` 소비 스펙은 `symlink.spec.ts:7`·`hover-portal.spec.ts:2` 2개뿐이므로 두 스펙의 3D 단언 제거 후 헬퍼·`CapturedSnapshot`·`SNAPSHOT_3D_RESULT` 수집 분기를 함께 제거한다.
- **E-06 `SNAPSHOT_DIRTY` 인접 케이스**: `background-router.test.ts:517`은 `detached 3D window senders` describe 안에 있으나 `SNAPSHOT_DIRTY`(2D 계약)를 검증한다. describe 제거 시 2D 검증을 상위 describe로 옮겨 보존한다.
- **E-07 SidePanel fiber 미감지 표시**: `App.tsx:1181` 정의는 `:1239`(2D 선택 요소 섹션)·`:1261`에서도 사용되므로 보존하고, 3D 섹션 내 사용 `:1313`만 제거한다. `:818`(`PREVIEW_SET_RESULT`의 `detachedTarget`)도 2D이므로 보존한다.
- **E-08 allowlist 공백화**: `verify-invariants.mjs:75` 항목 제거 후 allowlist가 빈 Set이 되므로 `INNER_HTML_ALLOWLIST.has(rel)` 판정(`:198`)은 그대로 두고 `verify-invariants.test.mjs:173`·`:176`의 해당 경로 단언만 제거한다. 대안(allowlist 인자 자체 제거)은 `:360` 호출부·테스트 시그니처까지 확산되므로 채택하지 않는다.
- **E-09 계약 절 번호 보존**: §6.1.7을 삭제하지 않고 `LayerRect` 1줄짜리 절로 축약하는 이유는 `core-contract spec.md:599`·`:728`이 `§6.1.8`을 참조하기 때문이다. `LayerRect`를 문서에서 지우면 shared에 남는 계약이 문서화되지 않는 드리프트가 생긴다.
- **E-10 워킹트리 오염**: 착수 시점에 `INT-20261210-222226` 진행분 등 미커밋 변경이 있다(기준 HEAD `006e54e`). 3D 삭제 커밋에 무관 변경이 섞이지 않도록 착수 전 정리·분리한다.
- **E-11 빌드 산출물 추적 여부**: `packages/extension/output/`은 `.gitignore:18`로 추적되지 않으므로 `git rm` 대상이 아니라 파일 삭제 후 재빌드 검증으로 처리한다.
- **E-12 3D 완료 intent 문서**: `done` 문서는 수정하지 않는다(D-03). 3D 삭제로 링크가 죽어도 이력 보존이 우선이다.
- **E-13 `data-cp-3d-stage` 프로덕션 부여 0건**: 실제 스테이지 속성은 `data-layer3d-stage`(`components/layer-3d/Scene3DStage.tsx:283`)이므로 `pick-guard.ts:8` 항목 제거는 판정 동작을 바꾸지 않는다. 테스트 단언(`pick-guard.test.ts:37`·`controller.test.ts:160,389`)만 정리한다.
- **E-14 import 순서·포맷**: 삭제 후 남는 import 블록의 정렬·후행 쉼표는 `oxfmt` 기준으로 정리하고 `format:check`로 확인한다.

## 8. 수용 기준 (AC-n)
- **AC-01 3D 모듈 부재**: `rg -l "layer-3d" packages/extension/components packages/extension/lib packages/extension/entrypoints` 결과 0건이고, `components/layer-3d`·`lib/layer-3d`·`entrypoints/layer-3d-window` 디렉터리가 존재하지 않는다.
- **AC-02 shared 3D 계약 부재**: `rg "Layer3D|ViewerContainerMode|CameraPreset|WrapperCluster" packages/shared/src` 0건이며 `LayerRectSchema`·`LayerRect` export는 유지된다. `pnpm --filter @csspicker/shared test`·`typecheck` 통과.
- **AC-03 계약 문서 선갱신**: `rg -n "Layer3D|ViewerContainerMode|WrapperCluster|CameraPreset" docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` 0건, `LayerRectSchema` 1건 이상, `^#### 6\.1\.8` 1건 유지.
- **AC-04 3D 메시지·파서 부재**: `rg "CAPTURE_3D_SNAPSHOT|SNAPSHOT_3D_RESULT|DETACHED_3D_WINDOW|LAYER3D_WINDOW_SELECTED|NODE_PROPS_REQUEST|NODE_PROPS_RESULT|data-layer3d|data-cp-3d-stage" packages/extension scripts e2e` 0건.
- **AC-05 2D 계약 보존**: `HIGHLIGHT_2D_NODE`·`SNAPSHOT_DIRTY`·`LAYER_STACK_REQUEST`·`EDIT_CONTEXT_REQUEST`가 `types.ts`에 남고, `parseHighlight2DNode`·`parseLayerStackRequest`·`parseEditContext*`가 `schemas.ts`에 남는다.
- **AC-06 단위 테스트 통과**: `pnpm test`(shared·daemon·extension·mcp-server) 실패 0건. 삭제로 인한 케이스 감소만 허용(직전 160·519·906·46 기준, NFR-07).
- **AC-07 타입·린트·포맷 통과**: `pnpm typecheck`·`pnpm lint`·`pnpm lint:invariants`·`pnpm format:check`가 Exit 0.
- **AC-08 빌드·manifest 통과**: `pnpm --filter @csspicker/extension build`(`wxt build && node scripts/verify-manifest.mjs`) Exit 0, `output/chrome-mv3/`에 `layer-3d-window.html`·`layer-3d-window-*.js`·`layer-3d-window-*.css` 0건.
- **AC-09 E2E 통과**: `pnpm typecheck:e2e`·`pnpm test:e2e:core` Exit 0. 3D 스펙 4종과 `e2e/support/layer-3d.ts`·`e2e/support/perf-cdp.ts` 삭제 후 잔여 스펙이 컴파일·실행된다.
- **AC-10 문서·고지 정리**: `rg -n "layer-3d|stage-srcdoc|Scene3DStage|snapshot-3d" THIRD_PARTY_NOTICES.md scripts/verify-invariants.mjs scripts/verify-invariants.test.mjs` 0건.
- **AC-11 D-08 판정 기록**: `PREPARE_CAPTURE_HIDE`·`RESTORE_AFTER_CAPTURE`의 잔여 사용처 `rg` 결과와 제거/유지 결정이 `result.md`에 1줄 이상 기록된다.
- **AC-12 삭제 규모 확인**: `git diff --stat` 기준 삭제 파일 69개/14,799줄 이상(CORE 62/13,213 + detached window·edit-store·testing 7/1,586)과 `dom-clone-snapshot.ts`(617줄)·동반 테스트가 포함되고, 예상 밖 파일 변경 0건.

## 9. 가정과 리스크
### 9.1 가정
- 3D 레이어 뷰를 실제로 사용하는 사용자가 없다(사용자 판단, intent `## 제약`).
- 3D 전용 계약의 소비처는 전부 삭제 대상 3D 코드·3D 메시지 파서뿐이다(`layer-3d.ts:51`·`messages/schemas.ts:7-8,518,648,699` 등).
- `packages/daemon`·`packages/mcp-server`는 `Layer3D*`/`ViewerContainerMode` import 0건이므로 무변경으로 성립한다.
- 기능은 git 이력(`41cfdbb` 등)에서 복원 가능하다.

### 9.2 리스크
| 리스크 | 영향 | 대응 |
| :--- | :--- | :--- |
| 2D 공유 심볼(`LayerRect`·`HIGHLIGHT_2D_NODE`·`SNAPSHOT_DIRTY`·`LAYER_STACK_*`) 오삭제 | 2D 하이라이트·breadcrumb·dirty 추적 회귀 | 삭제 전 `rg` 소비처 재확인, AC-05·NFR-01로 고정 |
| `dom-clone-snapshot.ts` 삭제로 2D 복제 경로 손실 | 2D 편집 컨텍스트 회귀 | 실측 2D 소비 0건(유일 import `install-content.ts:33`), E-04 재확인 |
| `PREPARE_CAPTURE_HIDE`·`RESTORE_AFTER_CAPTURE` 무조건 삭제 | 2D 캡처 가시성 처리 회귀 | D-08 조건부 처리, AC-11 판정 기록 |
| 계약 문서 절 번호 붕괴 | `:599`·`:728`의 `§6.1.8` 참조 드리프트 | E-09(절 번호 유지·`LayerRect` 1줄 잔존) |
| E2E 헬퍼 고아화(`perf-cdp.ts`) | `typecheck:e2e` 실패 | D-07 동반 삭제, AC-09 |
| `output/`이 gitignore라 산출물 삭제가 커밋에 안 남음 | 로컬에 3D 산출물 잔존 | E-11(파일 삭제 + 재빌드 검증), AC-08 |
| 워킹트리 오염(`INT-20261210-222226` 진행분) | 3D 삭제 커밋에 무관 변경 혼입 | E-10(착수 전 정리), AC-12 |
| `verify-invariants.test.mjs` allowlist 단언 잔존 | `lint:invariants` 실패 | FR-10 동반 수정, AC-10 |
| 3D 완료 intent 링크 손상 | 이력 추적성 저하 | D-03(done 문서 불변), 링크 수정은 범위 밖 |

### 9.3 11범주 인계 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 반영 |
| ② 문제·영향 | `## 문제`, `## 영향 사용자 및 시스템` | §1·§2 | §5 | 반영 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템`, `- 참조:` | §3 | §2 | 반영 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 반영 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-08:` | §9 | §5 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 반영 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-06:`, `- D-08:` 폐기 대안 | §6·§7 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문`, `## 제약` 가정 | §9·§10 | §5 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 | §3·§6 | 반영 |

### 9.4 인계 검증
- **인용 실측 대조(±0행)**: 제공된 `경로:라인` 전량을 실제 파일에서 재확인했다. 아래 6건은 실측에 맞춰 정정·보완했고, 나머지는 원문과 일치한다.
  1. `packages/shared/src/schemas/layer-3d.ts`는 파일 전체 삭제 대상이 아니다 — `LayerRectSchema`(`:5`)·`LayerRect`(`:61`)는 2D 소비(`messages/types.ts:112`·`:249`, `messages/schemas.ts:266`·`:563`)가 있어 잔존하고 3D 스키마 7종만 삭제한다(파일명 유지, FR-02).
  2. `entrypoints/sidepanel/App.tsx:818`은 `PREVIEW_SET_RESULT`의 `detachedTarget` 갱신(2D)이므로 삭제 대상에서 제외한다. 3D 블록은 `:824`부터 시작한다(E-07).
  3. `entrypoints/sidepanel/App.tsx:1181`·`:1239`·`:1261`은 2D 선택 요소 섹션의 fiber 미감지 표시에서도 사용되어 보존하고, 3D 섹션 내 사용 `:1313`만 제거한다(E-07).
  4. `scripts/verify-invariants.test.mjs:173`·`:176`이 allowlist 경로를 단언하므로 allowlist 항목 제거 시 동반 수정이 필요하다(제공 목록에 미기재).
  5. `ViewerContainerModeSchema`를 직접 타입으로 참조하는 곳은 `lib/layer-3d/controller.ts:5`·`:74`이고, 나머지 인용 지점(`lib/layer-3d/controller.ts:259-261`·`lib/layer-3d/view-state.ts:10`·`entrypoints/layer-3d-window/DetachedLayer3DApp.tsx:304`·`:387`·`entrypoints/sidepanel/App.tsx:1126`·`lib/messages/schemas.ts:648`)은 `containerMode` 값·`Layer3DViewStateSchema` 경유 소비다(삭제 대상 동일).
  6. `entrypoints/background.ts`의 detached window 배선은 `:105`·`:106`·`:115-119`·`:142` 외에 같은 모듈의 탭 제거·갱신·attach·popup 제거·bounds 변경 호출부(실측 `:150`·`:153`·`:156`·`:159`·`:162`)가 있어 함께 제거해야 잔존 참조가 0이 된다(FR-04).
- **원문 보존**: 수치(3,414·7,075·1,486·518·438·115·167·617·508·474·191·97·124·155·62·13,213·69·14,799·383·810·1050·396·87·1343·422·35·381·130·68·234·96·160·519·906·46), 명령(`wxt build && node scripts/verify-manifest.mjs`, `oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`, `pnpm -r typecheck`, `pnpm -r test`, `pnpm -r build`, `oxfmt --check packages scripts`), `경로:라인`, 버전(HEAD `006e54e`, 복원 지점 `41cfdbb`, react-anatomy `6738e2c`)을 원문 그대로 옮겼다.
- **모의 독해 판정**: 새 세션이 `spec.md`+`plan.md`만으로 9개 Step을 순서대로 실행해 계약 선갱신→shared→extension→메시지→SidePanel→테스트·E2E→스크립트→산출물→검증을 완주할 수 있다(실행 가능).

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
