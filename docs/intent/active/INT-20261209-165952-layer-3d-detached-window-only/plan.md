# Plan: 3D 레이어 뷰 별도 창 전용화 (SidePanel 3D·Overlay 모드 제거)
- Intent: [INT-20261209-165952](intent.md) | Tier: 3 | 작성일: 2026-12-09
- Intent updated_at: 2026-12-09T16:59:52+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거: ① `packages/shared` 공개 계약 변경(`ViewerContainerModeSchema` 값 축소, 브레이킹), ② extension 다중 모듈 변경(sidepanel·layer-3d·messages·overlay·background-router·e2e support, 파일 삭제 포함), ③ F-E UI 변경(SidePanel 3D 섹션 재구성)으로 브라우저 검증 필요.
- 착수 전제: spec §10 Q1·Q2 확정(미확정 시 권장안 (A)로 진행 불가 — HITL 확인 후 착수).

## 2. 실행 순서 (Steps)
원 요구(spec §1): 3D 레이어 뷰를 별도 창 전용으로 바꾸고 SidePanel 3D·Overlay 3D 모드를 제거한다. 각 Step은 원자적이며 Step 단위로 커밋 가능하다.

| Step | 작업 | 대상 (`경로:라인`, spec §3) | 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | 계약 문서 §6.1.7 갱신: ViewerContainerModeSchema 값 목록에서 `'overlay'` 제거(Q1 결정 반영), §6.1.7 말미 [초안] 서술에 Overlay 3D 폐지 1줄 | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.7 | `rg -n "overlay" <계약 문서> -C1`로 §6.1.7 내 잔존 0건 확인(§2 Out-of-scope의 ② 소유 범위의 "Shadow DOM Overlay"는 Pick·2D용이라 유지) | `git checkout -- <계약 문서>` |
| 2 | shared 스키마·테스트: `layer-3d.ts:13`에서 `'overlay'` 제거, `layer-3d.test.ts`에 `'overlay'` 거부 검사 추가 | `packages/shared/src/schemas/layer-3d.ts:13`, `packages/shared/src/schemas/layer-3d.test.ts:76-81` | `pnpm --filter @csspicker/shared test`, `pnpm --filter @csspicker/shared typecheck` | `git checkout -- packages/shared` |
| 3 | extension 상태: controller overlayOpen·toggleOverlay 제거, reset 'window' 보존 분기 단순화(FR-08), active-view shouldConsumeSnapshot 정리(FR-13), view-state 기본값 Q1 반영 | `packages/extension/lib/layer-3d/controller.ts:39`,`:71-73`,`:97`,`:251-260`,`:274-295`; `active-view.ts:4-23`; `view-state.ts:10` | `pnpm --filter @csspicker/extension test -- controller active-view view-state` | `git checkout -- packages/extension/lib/layer-3d` |
| 4 | Overlay 3D 제거: install-content Overlay 3D 경로(FR-10), `overlay-stage.ts`·테스트 삭제, `overlay-sync.ts`·테스트 삭제(FR-09), messages types/schemas/router 항목 제거(FR-11), `e2e/support/ui.ts:23` 제거 | `install-content.ts:32`,`:64`,`:156-160`,`:481-488`,`:733-840`,`:992-993`; `lib/overlay/overlay-stage.ts`; `lib/layer-3d/overlay-sync.ts`; `types.ts:40-42`,`:258-273`; `schemas.ts:575`,`:591`,`:607`; `background-router.ts:85`,`:97-98`,`:108-109`; `e2e/support/ui.ts:23` | `pnpm --filter @csspicker/extension test -- install-content schemas background-router`; `install-content.test.ts` `:122`/`:523`/`:607` 유지 통과; `host.ts`·`highlight.ts` 존재 확인 | `git checkout -- packages/extension/lib e2e/support` (삭제 파일 포함 복원) |
| 5 | CameraControls: Overlay/Window props·버튼·폴백 안내 제거(FR-07) | `packages/extension/components/layer-3d/CameraControls.tsx:38-44`,`:73-77`,`:312-340` | `pnpm --filter @csspicker/extension test -- CameraControls` (`:107`·`:128` 케이스 갱신) | `git checkout -- packages/extension/components/layer-3d/CameraControls*` |
| 6 | SidePanel App: 3D 섹션 → [3D 뷰 열기]/[창으로 이동] 버튼만(FR-01·FR-02), focus/visibility 재QUERY 제거(FR-03), 3D 스냅샷 소비·requestCapture 제거(FR-04), Overlay 핸들러·B5 effect·hasSidePanel 제거(FR-06), LAYER3D_WINDOW_SELECTED 유지(FR-05); 사용처 0이면 `sidepanel-api.ts` 삭제 | `packages/extension/entrypoints/sidepanel/App.tsx` (spec §3.2 전체), `packages/extension/lib/chrome/sidepanel-api.ts:1-8` | `pnpm --filter @csspicker/extension typecheck` | `git checkout -- packages/extension/entrypoints/sidepanel packages/extension/lib/chrome` |
| 7 | DetachedLayer3DApp 정합: shouldConsumeSnapshot 변경·containerMode 축소 반영(`:9`,`:159`,`:194`,`:229-246`) | `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx` | `pnpm --filter @csspicker/extension test -- DetachedLayer3DApp` | `git checkout -- packages/extension/entrypoints/layer-3d-window` |
| 8 | 단위 테스트 갱신: App.test.tsx(`:832` Overlay→창, `:893` focus 재조회 → 미전송 검증으로 변경, `:927`, `:632`/`:678` SidePanel '이 층 편집' 삭제·대체(E-06), FOCUS 실패→OPEN 폴백 신규), controller.test.ts `:144`/`:160`/`:174`, background-router.test.ts `:439`, schemas.test.ts:381, install-content.test.ts `:936`/`:992`/`:1483` | spec §9 R-02·AC-01~03 | `pnpm --filter @csspicker/extension test` exit 0 | `git checkout -- <테스트 파일>` |
| 9 | e2e 갱신(Q2 결정): `e2e/tests/ui/layer-3d-planes.spec.ts` 재작성(권장 A: SidePanel [3D 뷰 열기] → 새 창 페이지에서 `[data-scene-root]`·노드 선택·'이 층 편집') 또는 축소. 환경: 프로젝트 E2E stack fixture(vite-react19-shadcn-tw4), 사이드패널은 일반 탭(sidepanel.html) | `e2e/tests/ui/layer-3d-planes.spec.ts:26`,`:39`,`:155`,`:165`,`:171-179` | `pnpm test:e2e -- layer-3d-planes` | `git checkout -- e2e/tests/ui/layer-3d-planes.spec.ts` |
| 10 | 전체 검증(§4 DoD) + AC-04 잔존 검색 | 저장소 전체 | §4 명령 전부 exit 0 | 실패 Step으로 회귀 |

## 3. Intent 태스크 매핑
- intent `## 작업`은 `T-01 [P2] (착수 시 분해 예정)` 1건뿐이므로 Step 1~10을 모두 T-01 하위로 매핑한다(intent.md는 수정하지 않음).

| Intent 태스크 | Step | 산출(spec) |
| :--- | :--- | :--- |
| T-01 [P2] | 1~2 | FR-12, AC-06 (계약 선갱신 → shared) |
| T-01 [P2] | 3, 7 | FR-08, FR-13 |
| T-01 [P2] | 4 | FR-09, FR-10, FR-11, AC-04, AC-05 |
| T-01 [P2] | 5 | FR-07 |
| T-01 [P2] | 6 | FR-01~FR-06, AC-01~AC-03 |
| T-01 [P2] | 8~10 | AC-07~AC-10 |

- 인계 지시(intent): 본 intent(그룹 1) 완료 후 INT-20261209-165953(그룹 2) → INT-20261209-165954(그룹 3) 순으로 진행한다.

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경(ViewerContainerModeSchema), ③ 브레이킹 체인지 / 방식: 2-pass
- 정적·단위(packages/shared 수정 → 전체, 루트 `AGENTS.md` §4-7):
  - `pnpm test` (= `pnpm -r test`) exit 0
  - `pnpm typecheck` (= `pnpm -r typecheck`) exit 0
  - `pnpm --filter @csspicker/extension build` (= `wxt build && node scripts/verify-manifest.mjs`) exit 0 — 권한 정확히 4개(`sidePanel`,`activeTab`,`debugger`,`storage`)
  - `pnpm lint`·`pnpm lint:invariants` exit 0(루트 스크립트 존재 시)
- AC-04 잔존 검색: `rg -n "TOGGLE_OVERLAY_MODE|LAYER3D_OVERLAY_|toggleOverlay|overlayOpen|overlaySyncSignatureOf|createOverlayStage|hasSidePanel" packages e2e` 0건
- e2e: `pnpm test:e2e -- layer-3d-planes`(Step 9 재작성분) 통과, 기존 Pick·2D 하이라이트 e2e(`#__csspicker_overlay_host__` 의존) 회귀 없음
- 브라우저 검증(F-E, Tier 3): `ego-browser` → `Aside MCP` → 프로젝트 E2E(Playwright) 순 폴백. 확인: SidePanel 3D 섹션 버튼 1개, [3D 뷰 열기] → 별도 창 3D 렌더, 재클릭 시 [창으로 이동] 포커스, 창 닫힘 후 라벨 복귀, 콘솔 에러 0건. 환경: 프로젝트 E2E stack fixture(vite-react19-shadcn-tw4), 사이드패널은 일반 탭(sidepanel.html).
- 정합성: `zAgent-conformance-reviewer` 2-pass(1차 순방향 → 2차 반증), `PASS`/근거 있는 `PASS_WITH_NOTES`만 완료.

## 5. 리스크 · 파급
- 문제·영향(intent): SidePanel 협소로 3D 실사용 불가 + 3모드 배타 로직 유지보수 부담 → 본 변경으로 3D 진입점이 별도 창 하나로 단일화.
- 불변 제약(intent `## 제약`): 권한 4개 `["sidePanel","activeTab","debugger","storage"]`(tabs·windows 추가 금지), storage는 창 bounds 4필드(`packages/extension/lib/layer-3d/window-bounds.ts:109` 단일 쓰기), sender.id·tabId 바인딩 검증(`packages/extension/lib/background/detached-window.ts:139-166`, `packages/extension/lib/messages/background-router.ts:236-249`) — Step 4·6에서 diff 0건 유지.
- 결정(D-01~D-04): Overlay 유지·3모드 유지·①② 분리 대안은 폐기됨 — 재도입 금지. D-02(층 쌓기 렌더)는 INT-20261209-165953 소관.
- 범위 밖·전제: 렌더 재설계·캡처 안정화(INT-20261209-165953), 다중 모니터 위치 복원(INT-20261209-165954). intent 전제 "선행 브랜치 main 미머지"는 해소(`d19919d` main 머지 확인).
- 기각 접근(⑧): Overlay 폴백(hasSidePanel) 유지 — D-01로 폐기.
- 미확정(⑩): spec §10 Q1(enum 'sidepanel' 유지 여부)·Q2(e2e 재작성 vs 축소) — 확정 전 Step 1·3·9 착수 금지.
- 리스크: R-01 Overlay host 과삭제(Pick 회귀) / R-02 e2e SidePanel 3D 전제 실패 / R-03 공개 계약 브레이킹(extension 전역 typecheck) / R-04 재QUERY 제거로 라벨 스테일(FOCUS 실패→OPEN 폴백으로 완화) — 상세 spec §9.
- 파급: shared 소비자는 extension뿐(daemon·mcp-server 참조 0건).

## 6. 실행 흐름
```mermaid
flowchart TD
  Q[spec §10 Q1·Q2 HITL 확정] --> S1[Step 1 계약 문서 §6.1.7 갱신]
  S1 --> S2[Step 2 shared 스키마·테스트]
  S2 --> S3[Step 3 controller·active-view·view-state]
  S3 --> S4[Step 4 Overlay 3D 제거 content·messages·router·overlay-stage·overlay-sync]
  S4 --> S5[Step 5 CameraControls]
  S5 --> S6[Step 6 SidePanel App 3D 섹션 → 버튼]
  S6 --> S7[Step 7 DetachedLayer3DApp 정합]
  S7 --> S8[Step 8 단위 테스트 갱신]
  S8 --> S9[Step 9 e2e 갱신]
  S9 --> S10[Step 10 전체 검증 DoD]
  S10 -->|실패| S3
  S10 -->|통과| R[conformance 2-pass → 완료 보고]
  R --> N[다음: INT-20261209-165953 → INT-20261209-165954]
```
