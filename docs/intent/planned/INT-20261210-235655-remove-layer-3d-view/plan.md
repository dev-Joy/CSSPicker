# Plan: 3D 레이어 뷰 기능 전면 삭제 — 코드·테스트·메시지 계약·별도 창·공유 스키마
- Intent: [INT-20261210-235655](intent.md) | Tier: 3 | 작성일: 2026-12-11
- Intent updated_at: 2026-12-10T23:56:55+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 자동 판정. 근거 3가지(교차 검증 필요):
  - **대량 삭제(69파일/14,799줄+)**: `components/layer-3d/` 12파일 3,414줄 · `lib/layer-3d/` 41파일 7,075줄 · `entrypoints/layer-3d-window/` 5파일 1,486줄 · `lib/main-world/` 4파일(518+438+115+167) = CORE 62파일/13,213줄에 detached window 4파일·edit-store 2파일·testing 1파일(7파일/1,586줄)을 더한 69파일/14,799줄과 `dom-clone-snapshot.ts`(617줄)·동반 테스트까지 삭제한다. 단일 모듈이 아닌 5개 영역(shared·extension·e2e·scripts·docs)에 걸친다.
  - **공유 계약 변경(브레이킹)**: `packages/shared/src/schemas/layer-3d.ts`의 3D 스키마 7종·`packages/shared/src/index.ts:133-150`의 공개 export 삭제로 계약이 바뀐다. `AGENTS.md:18`에 따라 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7(`:278`)을 선갱신해야 한다.
  - **E2E·테스트 파급**: 3D E2E 3종(`layer-3d-planes`·`layer-3d-panels`·`layer-3d-capture-focus`) + `cdp-perf-guard.spec.ts`(파일 전체가 3D)와 헬퍼 2종 삭제, `hover-portal.spec.ts:73-109`·`symlink.spec.ts:59-84`의 3D 블록 제거, 단위 테스트 5파일의 3D 블록 제거가 필요하다. 메시지 계약·라우터·SidePanel·스크립트·고지까지 파급된다.
- 게이트 등급은 §4에 고정 기재한다(`필수(하드)` — ②·③). 기준 HEAD `006e54e`, 착수 전 워킹트리 정리(E-10) 후 시작한다.

## 2. 실행 순서 (Steps)
> 공통 규칙: 각 Step은 파일 단위로 원자적이며, 삭제 전 `rg`로 잔존 참조를 재확인한다. 롤백은 파일 단위 git 복원(`git restore --source=HEAD --staged --worktree <경로>`)으로 하고, 신규 산출물은 재빌드로 복원한다.

### Step 1 — 계약 문서 §6.1.7 선갱신
- 대상: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md:278-332`(`:278` 제목, `:279-330` 코드블록, `:331-332` 초안 주석).
- 작업: 3D 스키마 정의(`Layer3DMode`·`CameraPreset`·`ViewerContainerMode`·`Layer3DNode`·`WrapperCluster`·`Layer3DSnapshot`·`Layer3DViewState`와 표)를 제거하고 `LayerRectSchema`(`:280`) 1줄만 남긴다. 절 번호 `6.1.7`은 유지하고 `6.1.8`(`:333`)을 당기지 않는다(`:599`·`:728` 참조 보존).
- 검증: `rg -n "Layer3D|ViewerContainerMode|WrapperCluster|CameraPreset" <대상 파일>` → 0건, `rg -c "^#### 6\.1\.8" <대상 파일>` → 1, `rg -n "LayerRectSchema" <대상 파일>` → 1건 이상.
- 롤백: `git restore --source=HEAD --staged --worktree <대상 파일>`.

### Step 2 — `packages/shared` 3D 스키마·export·테스트 삭제
- 대상: `packages/shared/src/schemas/layer-3d.ts`(`:11`·`:12`·`:13`·`:14-15`·`:32`·`:38`·`:50-51`, 타입 `:62-68` 7종), `packages/shared/src/index.ts:133-150`, `packages/shared/src/schemas/layer-3d.test.ts`(96줄).
- 작업: 3D 스키마·타입·export를 삭제하고 `LayerRectSchema`(`layer-3d.ts:5`)·`LayerRect`(`:61`)·`index.ts:139`·`:147`은 보존한다. 파일명은 유지한다(2D `LayerRect` 잔존, E-09).
- 검증: `rg "Layer3D|ViewerContainerMode|CameraPreset|WrapperCluster" packages/shared/src` → 0건, `pnpm --filter @csspicker/shared typecheck`·`pnpm --filter @csspicker/shared test` Exit 0, `rg -n "LayerRectSchema|type LayerRect" packages/shared/src/index.ts` → 2건.
- 롤백: 삭제 파일은 `git restore --source=HEAD --staged --worktree <경로>`(신규 파일이 없으므로 재생성 불필요), 수정 파일은 동일 명령.

### Step 3 — extension 3D 모듈·별도 창·detached window 삭제
- 대상: `packages/extension/components/layer-3d/`(12파일 3,414줄) · `lib/layer-3d/`(41파일 7,075줄, `window-bounds.ts:8`·`:9-10`·`:93-98`·`:101-110` 포함) · `entrypoints/layer-3d-window/`(5파일 1,486줄) · `lib/main-world/snapshot-3d.ts`(518)·`snapshot-3d.test.ts`(438)·`node-props.ts`(115)·`node-props.test.ts`(167)·`dom-clone-snapshot.ts`(617)·동반 테스트 · `lib/background/detached-window.ts`(508)·`detached-window.test.ts`(474)·`detached-window-registry.ts`(191)·`detached-window-registry.test.ts`(97) · `lib/edit-store/layer-3d-select.ts`(124)·`.test.ts`(155) · `lib/testing/layer-3d.ts`(37).
- 작업: 디렉터리·파일 삭제. `lib/testing/` 10개, `lib/edit-store/` 나머지 파일, `entrypoints/background.ts` 본문은 이 Step에서 건드리지 않는다(Step 4).
- 검증: `find`/`ls`로 대상 부재 확인, `rg -l "layer-3d" packages/extension` 결과를 Step 4 대상 목록으로 캡처, `git status --porcelain` 삭제 건수 ≥ 70.
- 롤백: `git restore --source=HEAD --staged --worktree packages/extension` (Step 3 대상 경로 한정).

### Step 4 — 메시지 계약·라우터·content·install 정리
- 대상: `lib/messages/types.ts`(`:6-8`·`:13`·`:33-34`·`:45-53`·`:56-61`·`:214-226`·`:226`·`:286-343`·`:345-381`), `lib/messages/schemas.ts`(`:1`·`:7-8`·`:14-33`·`:52`·`:55`·`:479-546`·`:518`·`:633-705`·`:648`·`:699`·`:737-810`·`:766`·`:784`), `lib/messages/install-content.ts`(`:1`·`:11`·`:21`·`:22`·`:31`·`:33`·`:90`·`:94`·`:172`·`:374`·`:466`·`:497`·`:797`·`:849-850`·`:887`·`:916-917`·`:934`), `lib/messages/background-router.ts`(`:80`·`:94`·`:232`·`:256`), `entrypoints/content.ts`(`:5`·`:51`·`:71`, `:37` 호출 유지), `entrypoints/background.ts`(`:105`·`:106`·`:115-119`·`:142` + 동일 모듈 탭·창 이벤트 배선), `lib/main-world/install.ts`(`:15`·`:18`·`:23-27`·`:30`·`:31`·`:58-61`·`:149-156`·`:196-261`·`:263-301`).
- 작업: 3D 타입·payload·파서·라우터 필터·direct port/message·detached window 배선·3D 캡처·NodeProps를 제거한다. `types.ts:36-39`(`RESTORE_AFTER_CAPTURE`·`HIGHLIGHT_2D_NODE`·`SNAPSHOT_DIRTY`·`LAYER_STACK_REQUEST`)와 `install.ts:311-341`(`EDIT_CONTEXT_REQUEST`·`snapshotBindings`·`:323` `'SNAPSHOT_NODE_EVICTED'`)는 보존한다.
- 검증: `pnpm --filter @csspicker/extension typecheck` Error 0, `rg "CAPTURE_3D_SNAPSHOT|SNAPSHOT_3D_RESULT|DIRECT_NODE_PROPS_MESSAGE_TYPE|DIRECT_CLONE|Layer3DSnapshot" packages/extension` 0건(Step 5 대상 제외분 확인), `rg -n "EDIT_CONTEXT_REQUEST|SNAPSHOT_NODE_EVICTED|snapshotBindings" packages/extension/lib/main-world/install.ts` 유지 확인.
- 롤백: Step 4 대상 파일 `git restore --source=HEAD --staged --worktree <경로>`.

### Step 5 — SidePanel·edit-store·testing 정리
- 대상: `entrypoints/sidepanel/App.tsx`(`:7-8`·`:26`·`:29`·`:40`·`:42`·`:44`·`:78-82`·`:127`·`:326`·`:331`·`:341`·`:439`·`:454`·`:486-517`·`:520`·`:686`·`:677-724`·`:824-825`·`:837-839`·`:852-871`·`:1056`·`:1115-1162`·`:1126`·`:1184`·UI 섹션 `:1306-1332`).
- 작업: 3D import·상태·컨트롤러·별도 창 제어·편집 위임·3D UI 섹션(`:1305` 빈 줄 포함 블록)을 제거한다. `:818`(`PREVIEW_SET_RESULT` `detachedTarget`)·`:1181`·`:1239`·`:1261`(2D fiber 미감지)은 보존하고 `:1313`만 제거한다(E-07). edit-store 2파일·testing 1파일은 Step 3에서 이미 삭제됐으므로 import 잔존만 정리한다.
- 검증: `rg "layer3d|Layer3D|3D 레이어 뷰|data-layer3d" packages/extension/entrypoints/sidepanel/App.tsx` 0건(2D 문구 `선택한 요소`·`data-fiber-missing` 유지), `pnpm --filter @csspicker/extension typecheck` Error 0.
- 롤백: `git restore --source=HEAD --staged --worktree packages/extension/entrypoints/sidepanel/App.tsx`.

### Step 6 — 테스트·E2E 정리
- 대상(삭제): `e2e/support/layer-3d.ts`(57) · `e2e/support/perf-cdp.ts`(51, D-07) · `e2e/tests/ui/layer-3d-planes.spec.ts`(362) · `layer-3d-panels.spec.ts`(220) · `layer-3d-capture-focus.spec.ts`(236) · `e2e/tests/ui/cdp-perf-guard.spec.ts`(87).
- 대상(수정): `e2e/support/extension.ts`(`:7`·`:19`·`:74-85`·`:113`·`:115-120`·`:123-138`·`:137`), `e2e/support/ui.ts`(`:20`·`:294`·`:301`), `e2e/tests/ui/hover-portal.spec.ts`(`:73-109`)·`e2e/tests/core/symlink.spec.ts`(`:59-84`), `App.test.tsx`(`:632-713`·`:777-1054`), `lib/messages/schemas.test.ts`(`:2`·`:5`·`:6`·`:7`·`:13`·`:16-17`·`:18`·`:26`·`:260-294`·`:296-316`·`:318-346`·`:395-477`·`:479-555`), `lib/messages/install-content.test.ts`(`:4`·`:16`·`:20`·`:21`·`:571-1789`·`:1343`·`:1433-1438`), `lib/messages/background-router.test.ts`(`:87-101`·`:457-557`, `:517` `SNAPSHOT_DIRTY`는 상위로 이동 보존), `lib/overlay/pick-guard.test.ts:37`·`lib/overlay/controller.test.ts:160,389`.
- 작업: 3D 테스트·E2E·헬퍼를 삭제하고 2D 구간(`hover-portal.spec.ts:12-71`·`:111-130`, `symlink.spec.ts:86` 이후, `App.test.tsx:524`·`:547`·`:560`·`:575`, `schemas.test.ts:348-393`)을 보존한다.
- 검증: `pnpm typecheck:e2e` Exit 0, `rg "waitForSnapshot|CapturedSnapshot|SNAPSHOT_3D_RESULT" e2e` 0건, `pnpm --filter @csspicker/extension test` Exit 0.
- 롤백: 삭제 파일 `git restore --source=HEAD --staged --worktree <경로>`, 수정 파일 동일.

### Step 7 — 스크립트·고지·주석 정리
- 대상: `scripts/verify-invariants.mjs`(`:63`·`:71`·`:72`·`:74`·`:75`·`:360`), `scripts/verify-invariants.test.mjs`(`:173`·`:176`), `THIRD_PARTY_NOTICES.md:57-89`, `lib/overlay/pick-guard.ts`(`:5`·`:8`·`:25-28`), `lib/is-record.ts:1`.
- 작업: allowlist 항목(`:75`) 제거 후 빈 Set 유지·`:74` 주석 정리, 테스트의 3D 경로 단언 제거(E-08), react-anatomy 3D 차용분·MIT 블록·CSP 문구 제거, `data-cp-3d-stage`·관련 주석 제거, `is-record.ts:1`의 `layer-3d/dom-sanitizer.ts` 참조 문구 교정(E-13).
- 검증: `pnpm lint:invariants` Exit 0, `pnpm lint` Exit 0, `rg -n "layer-3d|stage-srcdoc|Scene3DStage|snapshot-3d|data-cp-3d-stage" THIRD_PARTY_NOTICES.md scripts packages/extension/lib/overlay packages/extension/lib/is-record.ts` 0건.
- 롤백: Step 7 대상 파일 `git restore --source=HEAD --staged --worktree <경로>`.

### Step 8 — 빌드 산출물 정리
- 대상: `packages/extension/output/chrome-mv3/layer-3d-window.html`, `output/chrome-mv3/chunks/layer-3d-window-G8wIr6WE.js`, `output/chrome-mv3/assets/layer-3d-window-BBOI_ayY.css`.
- 작업: 파일 삭제(`output/`은 `.gitignore:18`로 미추적이므로 `git rm` 아님, E-11). extension 재빌드로 3D 산출물 미생성을 확인한다.
- 검증: `pnpm --filter @csspicker/extension build`(`wxt build && node scripts/verify-manifest.mjs`) Exit 0, `ls packages/extension/output/chrome-mv3 | rg "layer-3d"` 0건, `rg -n "layer-3d" packages/extension/output/chrome-mv3/manifest.json` 0건.
- 롤백: 산출물은 재빌드로 복원(코드 롤백 후 `pnpm --filter @csspicker/extension build`).

### Step 9 — 전량 검증
- 대상: 저장소 전체(§4 DoD 명령).
- 작업: 루트·extension 검증 명령을 순차 실행하고 결과(명령·종료 코드)를 수집한다. D-08 잔여 사용처 판정도 여기서 확정한다.
- 검증: `pnpm lint`·`pnpm lint:invariants`·`pnpm format:check`·`pnpm typecheck`·`pnpm test`·`pnpm build`·`pnpm typecheck:e2e`·`pnpm test:e2e:core` Exit 0, AC-01~AC-12 전 항목 충족.
- 롤백: 실패 Step의 대상 파일만 `git restore --source=HEAD --staged --worktree <경로>` 후 재검증(루프 상한 3회).

## 3. Intent 태스크 매핑
- (intent.md에 태스크 미분해 — T-01 착수 시 분해 예정)
- 참고: `intent.md`의 `T-01 [P2] (착수 시 분해 예정)` 1건이 유일한 태스크이며, 착수 시 Step 1~9를 `T-01`~`T-09`로 분해하고 우선순위는 `P2`를 상속한다. FR↔Step 매핑은 FR-01→Step 1, FR-02→Step 2, FR-03·FR-04→Step 3, FR-05·FR-06·FR-08→Step 4, FR-07→Step 5, FR-09→Step 6, FR-10→Step 7, FR-11→Step 8, FR-12→Step 9다.

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ② 배포·계약 자산 경로 실질 변경(shipped shared 스키마·계약 §6.1.7) + ③ 브레이킹 체인지(3D 기능 제거·공개 export 삭제) / 방식: 2-pass
- **루트 명령(원문)**: `lint`(`oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`), `lint:invariants`, `format:check`(`oxfmt --check packages scripts`), `typecheck`(`pnpm -r typecheck`), `test`(`pnpm -r test`), `build`(`pnpm -r build`), `test:e2e:core`, `test:e2e`, `typecheck:e2e`.
- **extension 명령(원문)**: `build`(`wxt build && node scripts/verify-manifest.mjs`), `typecheck`(`wxt prepare && tsc --noEmit`), `test`(`vitest run`).
- **완료 조건(AC 대응)**
  | 항목 | 완료 기준 | 대응 AC |
  | :--- | :--- | :--- |
  | 3D 모듈·식별자 제거 | `rg` 0건, 디렉터리 부재 | AC-01·AC-04 |
  | shared 계약 정리 | 3D 심볼 0건·`LayerRect` 유지·shared 테스트 통과 | AC-02 |
  | 계약 문서 선갱신 | §6.1.7 3D 정의 0건·`6.1.8` 번호 유지 | AC-03 |
  | 2D 계약 보존 | `HIGHLIGHT_2D_NODE`·`SNAPSHOT_DIRTY`·`LAYER_STACK_*`·2D 파서 유지 | AC-05·NFR-01 |
  | 단위 테스트 | `pnpm test` 실패 0(직전 shared 160·daemon 519·extension 906·mcp-server 46 기준, 감소만 허용) | AC-06·NFR-07 |
  | 타입·린트·포맷 | `pnpm typecheck`·`pnpm lint`·`pnpm lint:invariants`·`pnpm format:check` Exit 0 | AC-07 |
  | 빌드·manifest | extension build Exit 0, 3D 산출물 0건 | AC-08 |
  | E2E | `pnpm typecheck:e2e`·`pnpm test:e2e:core` Exit 0 | AC-09 |
  | 문서·고지·스크립트 | `rg` 0건 | AC-10 |
  | D-08 판정 | `PREPARE_CAPTURE_HIDE`·`RESTORE_AFTER_CAPTURE` 잔여 사용처 `rg` 결과·결정 기록 | AC-11 |
  | 삭제 규모 | 69파일/14,799줄 이상 + `dom-clone-snapshot.ts`(617줄)·동반 테스트, 예상 밖 변경 0건 | AC-12 |
- **정합성 게이트**: 위 `게이트:` 1줄 고정. `필수(하드)`이므로 `zAgent-code-tester` 이후 `zAgent-conformance-reviewer`를 단독 실행하고 상시 2-pass(1차 순방향 → 2차 반증 전용)로 판정한다. `PASS`/`PASS_WITH_NOTES` 없이는 완료 보고·`done` 전이를 보류한다.
- **브라우저 검증**: F-E 변경이므로 `ego-browser` → `Aside MCP` → `프로젝트 E2E(Playwright)` 순으로 시도하고, 2D SidePanel 렌더·Pick·프리뷰에 콘솔 에러 0건을 확인한다(3D 진입점 부재 확인 포함). 3경로 모두 불가하면 미수행 사유를 보고한다.
- **롤백 계획**: 파일 단위 `git restore --source=HEAD --staged --worktree <경로>`, 계약 문서·shared는 Step 1·2 순서 역행 금지(문서 롤백 후 shared 롤백). 빌드 산출물은 재빌드로 복원.

## 5. 리스크 · 파급
| # | 리스크 | 파급 | 대응 |
| :--- | :--- | :--- | :--- |
| R-01 | 2D 공유 심볼(`LayerRect`·`HIGHLIGHT_2D_NODE`·`SNAPSHOT_DIRTY`·`LAYER_STACK_*`) 오삭제 | 2D 하이라이트·breadcrumb·dirty 추적 회귀 | 삭제 전 `rg` 재확인, AC-05·NFR-01 |
| R-02 | `PREPARE_CAPTURE_HIDE`·`RESTORE_AFTER_CAPTURE` 무조건 삭제(D-08 위반) | 2D 캡처 가시성 회귀 | 3D 제거 후 `rg` 판정, dead일 때만 제거, 결과 기록(AC-11) |
| R-03 | 계약 문서 절 번호 붕괴 | `core-contract spec.md:599`·`:728`의 `§6.1.8` 참조 드리프트 | 절 번호 유지·`LayerRect` 1줄 잔존(E-09) |
| R-04 | `dom-clone-snapshot.ts` 2D 소비 오판 | 2D 편집 컨텍스트 복제 경로 손실 | 실측 2D 소비 0건(유일 import `install-content.ts:33`) 재확인 |
| R-05 | E2E 헬퍼 고아화(`perf-cdp.ts`) | `typecheck:e2e` 실패 | D-07 동반 삭제, AC-09 |
| R-06 | `verify-invariants.test.mjs` allowlist 단언 잔존 | `lint:invariants` 실패 | FR-10 동반 수정(E-08), AC-10 |
| R-07 | `output/` 미추적 산출물 잔존 | 로컬 3D 산출물 잔존·오검증 | 파일 삭제 + 재빌드 확인(E-11), AC-08 |
| R-08 | 워킹트리 오염(`INT-20261210-222226` 진행분) | 3D 삭제 커밋에 무관 변경 혼입 | 착수 전 정리(E-10), AC-12 `git status` 확인 |
| R-09 | 3D 완료 intent 문서 링크 손상 | 이력 추적성 저하 | D-03(done 문서 불변), 링크 수정은 범위 밖 |
| R-10 | 삭제 범위 초과(요청 밖 2D 리팩터링) | 2D 회귀·리뷰 비용 증가 | 최소 변경 원칙, Step별 대상 목록 외 파일 무변경 |

- **파급 요약**: `packages/shared`(계약 축소) → `packages/extension`(3D 코드·메시지·UI 제거) → `e2e`(스펙·헬퍼 정리) → `scripts`(allowlist·테스트) → `docs`(계약 문서). `packages/daemon`·`packages/mcp-server`는 무변경(3D 참조 0건).

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1 계약 문서 §6.1.7 선갱신] --> B[Step 2 shared 3D 스키마·export·테스트 삭제]
  B --> C[Step 3 extension 3D 모듈·별도 창·detached window 삭제]
  C --> D[Step 4 메시지 계약·라우터·content·install 정리]
  D --> E[Step 5 SidePanel·edit-store·testing 정리]
  E --> F[Step 6 테스트·E2E 정리]
  F --> G[Step 7 스크립트·고지·주석 정리]
  G --> H[Step 8 빌드 산출물 정리]
  H --> I[Step 9 전량 검증]
  I --> J{AC-01~AC-12 충족}
  J -- 예 --> K[정합성 게이트 2-pass 판정]
  J -- 아니오 --> L[실패 Step 롤백·재수정 최대 3회]
  L --> I
  K --> M[완료 보고·done 전이 보류(사용자 확인)]
```
