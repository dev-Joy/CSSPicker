---
id: INT-20261210-235655
title: 3D 레이어 뷰 기능 전면 삭제 — 코드·테스트·메시지 계약·별도 창·공유 스키마
status: done
priority: P2
created: 2026-12-10
updated: 2026-12-11
updated_at: 2026-12-10T23:56:55+09:00
---

# Intent: 3D 레이어 뷰 기능 전면 삭제 — 코드·테스트·메시지 계약·별도 창·공유 스키마

## 문제 (Problem)
- 3D 레이어 뷰는 사용하지 않는 기능인데 유지 비용(코드·테스트·메시지 계약·별도 창 관리)만 남아 있다.
- 실측 규모: `packages/extension/components/layer-3d/` 12파일 3,414줄 · `packages/extension/lib/layer-3d/` 41파일 7,075줄 · `packages/extension/entrypoints/layer-3d-window/` 5파일 1,486줄.
- `packages/extension/lib/main-world/snapshot-3d.ts` 518줄 · `snapshot-3d.test.ts` 438줄 · `packages/extension/lib/main-world/node-props.ts` 115줄 · `node-props.test.ts` 167줄.
- CORE 범위(3개 디렉터리 + 위 main-world 4파일) = 62파일 / 13,213줄(테스트 29파일 6,245줄, 비테스트 33파일 6,968줄).
- detached window 포함 범위 = 69파일 / 14,799줄: `packages/extension/lib/background/detached-window.ts` 508 · `detached-window.test.ts` 474 · `detached-window-registry.ts` 191 · `detached-window-registry.test.ts` 97 · `packages/extension/lib/edit-store/layer-3d-select.ts` 124 · `.test.ts` 155 · `packages/extension/lib/testing/layer-3d.ts` 37.
- 편집 모드·프롬프트 생성·playground는 3D 모듈 import 0건(`components/EditPanel.tsx`·`components/EditPromptPreview.tsx`·`components/PlaygroundPanel.tsx`·`components/PlainControlsSection.tsx`·`lib/playground/**`·`lib/plain-controls/**` grep 0건) → 핵심 기능 영향 없음.
- `packages/daemon/src`·`packages/mcp-server/src` 3D 참조 0건. `three`/`@react-three/*` 의존성 0건(3D 스테이지는 iframe `srcdoc` + CSS transform, `packages/extension/lib/layer-3d/stage-srcdoc.ts` 196줄).

## 제안 결과 (Proposed outcome)
- 3D 레이어 뷰·별도 3D 창 진입점이 저장소에서 완전히 사라진다(삭제 대상 인벤토리는 `## 영향 사용자 및 시스템`). 기능 플래그로 숨기지 않고 코드·테스트·메시지 계약·별도 창·공유 스키마까지 제거한다.
- 유지 대상 보존: `packages/extension/lib/main-world/install.ts:311-341`의 `EDIT_CONTEXT_REQUEST` 경로와 `snapshotBindings`(Element LRU)는 남고, `snapshotFibers`/`memoizedProps`만 제거된다.
- 3D 관련 완료 intent(`INT-20261210-003123`, `INT-20261209-165952`·`165953`·`165954`, `INT-20261206-005147`, `INT-20261204-014557` 등)는 `done` 상태 그대로 이력으로 보존된다(D-03).
- 검증: `pnpm test`·`pnpm typecheck`(shared 변경이므로 전체)·`pnpm --filter @csspicker/extension build`·`verify-manifest` 통과, 빌드 산출물에 `layer-3d-window.html` 미생성 확인(`packages/extension/output/chrome-mv3/layer-3d-window.html` 기존 산출물 정리).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 확장 사용자는 3D 레이어 뷰·별도 3D 창 진입점을 잃는다. 유지보수자는 69파일·14,799줄과 3D 전용 메시지 계약 유지 부담을 덜어낸다.
- 삭제 — 3D 전용 디렉터리·파일: `packages/extension/components/layer-3d/`·`packages/extension/lib/layer-3d/`·`packages/extension/entrypoints/layer-3d-window/`·`packages/extension/lib/main-world/snapshot-3d.ts`(+`.test.ts`)·`packages/extension/lib/main-world/node-props.ts`(+`.test.ts`)·`packages/extension/lib/background/detached-window*.ts`(+테스트)·`packages/extension/lib/edit-store/layer-3d-select.ts`(+`.test.ts`)·`packages/extension/lib/testing/layer-3d.ts`.
- 삭제 — 메시지 계약: `packages/extension/lib/messages/types.ts:33-34`(`CAPTURE_3D_SNAPSHOT`·`SNAPSHOT_3D_RESULT`)·`types.ts:36-39`(`NODE_PROPS_REQUEST/RESULT`)·`types.ts:45-53`(`OPEN/FOCUS/CLOSE/QUERY_DETACHED_3D_WINDOW`·`DETACHED_3D_WINDOW_STATUS`·`LAYER3D_WINDOW_SELECTED`)·`types.ts:56-61`(`SnapshotNodeRef`)·`types.ts:214-226`·`types.ts:286-343`·`types.ts:345-381`, `packages/extension/lib/messages/schemas.ts:479-546`·`schemas.ts:633-705`·`schemas.ts:737-810` 및 3D 모듈 import(`schemas.ts:1,7-8,14-33,52,55`).
- 수정 — 라우터: `packages/extension/lib/messages/install-content.ts:797`(`CAPTURE_3D_SNAPSHOT`)·`install-content.ts:852` 부근 직접 Port/NodeProps 처리, `packages/extension/lib/messages/background-router.ts:80,94`(SW 필터)·`background-router.ts:232,256`(sender 검증).
- 수정 — `packages/extension/entrypoints/content.ts`(87줄): `content.ts:5` `import type { PortLike } from '../lib/layer-3d/direct-transport'`, `content.ts:37`(`installContentFeatures`)·`content.ts:51`(`handleDirectMessage`)·`content.ts:71`(`handleDirectPort`).
- 수정 — `packages/extension/entrypoints/sidepanel/App.tsx`(1,343줄): `App.tsx:7-8`·`26,29`·`40`(`createLayer3DController`)·`42`(`DEFAULT_3D_VIEW_STATE`)·`44`(`draftFrom3DNode`)·`78-82`(`Pending3DEdit`)·`127`·`326-331`·`341`·`439`·`454`·`486-517`·`520`·`686`·`677-724`·`818`·`824-825`·`837-839`·`852-871`·`1056-1112`·`1115-1162`·`1184`·`1181,1239,1261,1313`·UI 섹션 `1305-1334`(`aria-label="3D 레이어 뷰"`·`data-layer3d-section`·`data-layer3d-window-button`).
- 수정 — `packages/extension/lib/main-world/install.ts`(422줄): `install.ts:15`·`18`·`30`(`collectNodeProps`)·`31`(`collectLayer3DSnapshotWithElements`)·`58-61`(`snapshotBindings`·`snapshotFibers`)·`149-155`·`196-261`(3D 캡처)·`263-301`(NodeProps, `memoizedProps`는 `install.ts:292` 단일 소비).
- 수정 — `packages/shared`: `packages/shared/src/schemas/layer-3d.ts`(11·13·14·15·38·50·51·62-68 — `ViewerContainerModeSchema` `z.enum(['sidepanel','window'])` 포함)·`packages/shared/src/index.ts:135-138`·`140`·`143-146`·`148` export, `packages/shared/src/schemas/layer-3d.test.ts` 96줄.
- 수정 — E2E: `e2e/tests/ui/layer-3d-capture-focus.spec.ts` 236줄 · `e2e/tests/ui/layer-3d-panels.spec.ts` 220줄 · `e2e/tests/ui/layer-3d-planes.spec.ts` 362줄 · `e2e/support/layer-3d.ts` 57줄 · `e2e/support/extension.ts:7`(`type Layer3DSnapshot`).
- 수정 — 스크립트: `scripts/verify-invariants.mjs:75` `INNER_HTML_ALLOWLIST`의 `packages/extension/lib/layer-3d/stage-srcdoc.ts` 항목(파일 삭제 시 잔존 참조 정리).
- 수정 — 2D Pick 예외: `packages/extension/lib/overlay/pick-guard.ts:8` `OWN_ATTRIBUTES = ['data-cp-overlay', 'data-cp-3d-stage']`에서 `data-cp-3d-stage` 제거(프로덕션 부여 지점 없음. 실제 3D 스테이지는 `data-layer3d-stage` — `components/layer-3d/Scene3DStage.tsx:283`).
- 수정 — 고지: `THIRD_PARTY_NOTICES.md:57-89`의 `charpeni/react-anatomy` 고지(차용 범위 `packages/extension/lib/main-world/dom-clone-snapshot.ts`·`packages/extension/lib/layer-3d/stage-srcdoc.ts`·`packages/extension/components/layer-3d/Scene3DStage.tsx`)에서 3D 차용분을 제거하고, `dom-clone-snapshot.ts`의 2D 사용 여부를 확인해 남는 차용분만 유지한다.

## 제약 (Constraints)
- 이 저장소 extension 패키지에는 `src/` 디렉터리가 없다. 실제 경로는 `packages/extension/components/`·`packages/extension/lib/`·`packages/extension/entrypoints/`다(`packages/extension/package.json:1-24`·`packages/extension/wxt.config.ts:1-17`). 요청서의 `packages/extension/src/**` 표기는 오기.
- `AGENTS.md §4.2`: 공유 계약 변경은 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 `packages/shared`에 반영한다. 3D 전용 스키마 삭제는 core-contract spec §6.1.7 갱신을 선행한다.
- `AGENTS.md §4.1`: `packages/shared` ← `daemon`·`mcp-server`·`extension` 단방향. 다른 패키지에서 계약 타입 재정의 금지.
- 삭제 금지(유지): `packages/extension/lib/main-world/install.ts:311-341`의 `EDIT_CONTEXT_REQUEST` 경로는 `snapshotBindings`(Element LRU)로 2D 재수집을 수행하므로 `snapshotBindings` 자체는 유지하고, `snapshotFibers`/`memoizedProps`(3D props 패널 전용)만 제거한다. `e2e/tests/ui/layer-cycling.spec.ts` 136줄은 2D Breadcrumb 층 재선택 테스트이므로 3D 아님(보존).
- 3D 제거는 `ViewerContainerModeSchema` 소비처 소멸을 포함한다: `packages/extension/lib/layer-3d/controller.ts:5,74`·`259-261`·`lib/layer-3d/view-state.ts:10`·`entrypoints/layer-3d-window/DetachedLayer3DApp.tsx:304,387`·`entrypoints/sidepanel/App.tsx:1126`·`lib/messages/schemas.ts:648`(전부 삭제 대상 파일).
- 착수 전 워킹트리 정리 필요: 현재 미커밋 변경이 존재한다(`M docs/code-asset-index/COMPONENTS.md`·`M docs/intent/INDEX.md`·`D e2e/tests/ui/slider-segment.spec.ts`·`M e2e/tests/ui/token-batch.spec.ts`·`M packages/extension/components/EditPanel.tsx` 외, `?? docs/intent/active/INT-20261210-222226-edit-mode-plain-language-controls/`·`?? packages/extension/lib/plain-controls/` 등 INT-20261210-222226 진행분). 기준 HEAD `006e54e`.
- 가정: 3D 레이어 뷰를 실제로 사용하는 사용자가 없다(사용자 판단).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 사용자 지시(2026-12-10): "3D 뷰 전체를 삭제하고, 3D 관련 intent는 done 상태 그대로 이력으로 둔다", 기능 플래그 숨김 비추천, "필요해지면 git 이력(41cfdbb 등)에서 되살리면 된다".
- D-01: 기능 플래그로 숨기지 않고 코드를 완전 삭제한다. 근거: 미사용 코드 유지 비용 제거·git 이력(`41cfdbb` 등)에서 복원 가능. 폐기 대안: 플래그 숨김(유지 비용 잔존).
- D-02: 3D 전용 shared 스키마(`Layer3DModeSchema`·`Layer3DNodeSchema`·`Layer3DSnapshotSchema`·`Layer3DViewStateSchema`·`ViewerContainerModeSchema`)까지 삭제하고 core-contract spec §6.1.7을 선갱신한다. 근거: 소비처가 전부 삭제 대상 3D 코드·3D 메시지 파서뿐이고(`packages/shared/src/schemas/layer-3d.ts:51`·`packages/extension/lib/messages/schemas.ts:7-8,518,648,699` 등), 남기면 소비자 0건인 죽은 계약이 된다. 사용자 진술("packages/shared 계약은 건드리지 않는다")과 사실이 다름. 폐기 대안: shared 유지(계약 변경 회피, 죽은 계약 잔존).
- D-03: 3D 관련 기존 intent(`INT-20261210-003123`, `INT-20261209-165952`·`165953`·`165954`, `INT-20261206-005147`, `INT-20261204-014557` 등)는 `done` 상태 그대로 이력 보존하고 문서를 수정하지 않는다. 근거: 이력 보존이 사용자 지시(2026-12-10)이고 삭제 작업의 근거 추적에 필요하다. 폐기 대안: `cancel`로 전환(이력 상태 왜곡).
- D-04: "변경 내역에 스타일 결정 props(variant·size·sx 등)를 실어 보내기"는 이번 범위 밖이며 `docs/intent/_ideas/INBOX.md`에 아이디어로만 캡처한다. 근거: 3D 삭제와 독립된 신규 요구. 폐기 대안: 같은 intent에 병합(요구 원자 2개 혼재).
- D-05: 3D 전용 저장 키 `csspicker.layer3d.windowBounds`(`packages/extension/lib/layer-3d/window-bounds.ts:8`·`93-98`·`101-110`, 배선 `packages/extension/entrypoints/background.ts:115-119`·`lib/background/detached-window.ts:208,247,505`)는 읽기/쓰기 코드만 삭제하고 잔존 storage 값은 마이그레이션하지 않는다(접근 경로 소멸로 무해). 근거: 잔존 값이 동작에 영향 0. 폐기 대안: 1회 cleanup 삭제.
- D-06: 경로 표기는 요청서의 `packages/extension/src/**`를 쓰지 않고 실제 경로(`components/`·`lib/`·`entrypoints/`)로 기록한다. 근거: extension 패키지에 `src/` 디렉터리가 존재하지 않는다(`packages/extension/package.json:1-24`·`packages/extension/wxt.config.ts:1-17`). 폐기 대안: 요청서 표기 그대로 유지(존재하지 않는 경로).
- 참조: `packages/extension/lib/messages/content-router.ts:3` — 3D 관련은 주석만 존재(라우터 본문 영향 0).
- 참조: `packages/extension/lib/overlay/pick-guard.test.ts:37`·`lib/overlay/controller.test.ts:160,389` — `data-cp-3d-stage` 잔존 사용처는 테스트뿐(프로덕션 부여 지점 0).
- 참조: `scripts/verify-docs.mjs` — 3D 문자열 검사 0건(스크립트 변경 불필요).
- 범위 밖·전제: 스타일 결정 props를 변경 내역 payload에 추가하는 작업(D-04), 3D 기능 재설계·대체 뷰 신설, `packages/daemon`·`packages/mcp-server` 변경(3D 참조 0건).
- 환경·재현: 저장소는 pnpm 모노레포 `packages/{shared,daemon,mcp-server,extension}` + 루트 `e2e/`. 브랜치 `main`, 기준 HEAD `006e54e`. 재현: `grep -rl "layer-3d" packages/extension` 및 `pnpm --filter @csspicker/extension test`.
- 인계 지시: 다음 단계는 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 산출. plan §1 Tier는 **Tier 3 예상**(69파일 삭제·공유 계약 변경, planner 교차 검증 필요), §A 게이트는 `필수(하드)` 예상(②`[배포·계약 자산 경로]` 실질 변경 + ③브레이킹 체인지).

## 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)

## 작업 (Tasks)
- [x] T-01 [P2] 계약 문서 선갱신 — core-contract `spec.md` §6.1.7에서 3D 스키마 정의 제거, `LayerRectSchema`만 유지(plan Step 1, FR-01) (2026-12-11)
- [x] T-02 [P2] `packages/shared` 3D 스키마·export·테스트 삭제, `LayerRect` 보존(plan Step 2, FR-02) (depends: T-01) (2026-12-11)
- [x] T-03 [P2] extension 3D 모듈·별도 창·detached window·main-world 3D 파일 삭제(plan Step 3, FR-03·FR-04) (depends: T-02) (2026-12-11)
- [x] T-04 [P2] 메시지 계약·라우터·content·background·install 정리, `EDIT_CONTEXT_REQUEST`·`snapshotBindings` 보존(plan Step 4, FR-05·FR-06·FR-08) (depends: T-03) (2026-12-11)
- [x] T-05 [P2] SidePanel `App.tsx` 3D 상태·컨트롤러·UI 섹션 제거(plan Step 5, FR-07) (depends: T-04) (2026-12-11)
- [x] T-06 [P2] 단위 테스트·E2E·헬퍼 3D 구간 삭제, 2D 구간 보존(plan Step 6, FR-09) (depends: T-05) (2026-12-11)
- [x] T-07 [P2] 스크립트 allowlist·`THIRD_PARTY_NOTICES.md`·pick-guard·주석 정리(plan Step 7, FR-10) (depends: T-06) (2026-12-11)
- [x] T-08 [P2] 빌드 산출물 정리·재빌드로 `layer-3d-window` 미생성 확인(plan Step 8, FR-11) (depends: T-07) (2026-12-11)
- [x] T-09 [P2] 전량 검증 — lint·invariants·format·typecheck·test·build·E2E, AC-01~AC-12 충족(plan Step 9, FR-12) (depends: T-08) (2026-12-11)

## 결과
- 3D 레이어 뷰·별도 창·main-world 3D·shared 3D 스키마 삭제 완료(삭제 78·수정 28파일, 전량 검증 Exit 0·E2E 47/47, 게이트 `필수(하드)` 2-pass + 재판정 1회 PASS). 완료일: 2026-12-11
- 상세: [result.md](result.md)
