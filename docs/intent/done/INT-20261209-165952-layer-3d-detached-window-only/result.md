# Result: 3D 레이어 뷰 별도 창 전용화 (SidePanel 3D·Overlay 모드 제거)
- Intent: [INT-20261209-165952](intent.md) | 완료일: 2026-12-09 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- SidePanel 3D 섹션을 [3D 뷰 열기]/[창으로 이동] 버튼 전용으로 바꾸고, Overlay 3D 경로(overlay-stage·overlay-sync·TOGGLE_OVERLAY 메시지)와 SidePanel 3D 렌더·containerMode 배타 로직을 제거해 3D 레이어 뷰를 별도 창 전용으로 전환했다.
- spec 결정: Q1=(A) `ViewerContainerModeSchema`는 `['sidepanel','window']` 2값 유지(`'overlay'` 제거, 계약 문서 §6.1.7 선갱신 후 `packages/shared` 반영), Q2=(A) e2e는 별도 창 대상으로 재작성.
- 변경 규모: 34 files, +647/−2606 (커밋 `9fa42d6`, 삭제 파일 5건 포함).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | 계약 §6.1.7 `ViewerContainerModeSchema` 2값으로 선갱신 |
| `packages/shared/src/schemas/layer-3d.ts` | 수정 | `ViewerContainerModeSchema`에서 `'overlay'` 제거 |
| `packages/shared/src/schemas/layer-3d.test.ts` | 수정 | 2값 계약·`'overlay'` 거부 테스트 |
| `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 | SidePanel 3D 렌더·Overlay 진입점·재QUERY 로직 제거, 버튼 전용화 |
| `packages/extension/entrypoints/sidepanel/App.test.tsx` | 수정 | 버튼 전용 SidePanel 동작 테스트로 갱신 |
| `packages/extension/entrypoints/layer-3d-window/DetachedLayer3DApp.tsx` | 수정 | 정리된 controller/view-state와 정합 |
| `packages/extension/components/layer-3d/CameraControls.tsx` | 수정 | Overlay/Window props·버튼 제거 |
| `packages/extension/components/layer-3d/CameraControls.test.tsx` | 수정 | props 제거 반영 |
| `packages/extension/lib/layer-3d/controller.ts` | 수정 | setContainerMode·toggleOverlay·reset 'window' 보존 정리 |
| `packages/extension/lib/layer-3d/controller.test.ts` | 수정 | controller 정리 반영 |
| `packages/extension/lib/layer-3d/active-view.ts` | 수정 | shouldConsumeSnapshot skip 제거, `Layer3DViewHost` 타입 삭제(FR-13) |
| `packages/extension/lib/layer-3d/active-view.test.ts` | 수정 | active-view 정리 반영 |
| `packages/extension/lib/layer-3d/view-state.ts` | 수정 | containerMode 관련 상태 정리 |
| `packages/extension/lib/layer-3d/overlay-sync.ts` | 삭제 | Overlay 동기화 제거 |
| `packages/extension/lib/layer-3d/overlay-sync.test.ts` | 삭제 | 대상 삭제에 따른 테스트 제거 |
| `packages/extension/lib/overlay/overlay-stage.ts` | 삭제 | Overlay 3D 스테이지 제거 |
| `packages/extension/lib/overlay/overlay-stage.test.ts` | 삭제 | 대상 삭제에 따른 테스트 제거 |
| `packages/extension/lib/chrome/sidepanel-api.ts` | 삭제 | 미사용 SidePanel API 래퍼 제거 |
| `packages/extension/lib/messages/install-content.ts` | 수정 | TOGGLE_OVERLAY 처리 제거 |
| `packages/extension/lib/messages/install-content.test.ts` | 수정 | Overlay 메시지 테스트 제거 |
| `packages/extension/lib/messages/schemas.ts` | 수정 | Overlay 메시지 스키마 제거 |
| `packages/extension/lib/messages/schemas.test.ts` | 수정 | Overlay 스키마 테스트 제거 |
| `packages/extension/lib/messages/types.ts` | 수정 | Overlay 메시지 타입 제거 |
| `packages/extension/lib/messages/background-router.ts` | 수정 | Overlay 라우팅 제거·주석 1줄 수정(AC-04) |
| `packages/extension/lib/messages/background-router.test.ts` | 수정 | Overlay 라우팅 테스트 제거 |
| `packages/extension/lib/main-world/install.test.ts` | 수정 | 변수 rename(spec §2 In-scope 4) |
| `e2e/support/ui.ts` | 수정 | 별도 창 대상 헬퍼로 갱신 |
| `e2e/tests/ui/layer-3d-planes.spec.ts` | 수정 | 별도 창 대상 3D e2e 재작성(Q2=(A)) |
| `e2e/tests/ui/hover-portal.spec.ts` | 수정 | SidePanel 3D 제거 반영(spec 미명시 갱신) |
| `e2e/tests/ui/cdp-perf-guard.spec.ts` | 수정 | SidePanel 3D 제거 반영(spec 미명시 갱신) |
| `docs/intent/active/INT-20261209-165952-layer-3d-detached-window-only/{spec,plan}.md` | 신규 | Spec/Plan 산출(plan.md 줄번호 참조 1건 §n 교정 — verify-docs r4) |
| `docs/intent/INDEX.md`·`intent.md` | 수정 | planned → active 전이 기록 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 — Tier 3 | `plan.md` §1 Tier 산정 |
| 정적 분석·린트 | Pass — `pnpm typecheck`·`pnpm typecheck:e2e`·`pnpm lint`·`pnpm lint:invariants`·`pnpm format:check` exit 0 / extension build exit 0(verify-manifest ok, 권한 정확히 4개) / AC-04 `rg` 잔존 검색 0건 | `zAgent-code-tester` 원시 출력 |
| 단위·통합 테스트 | Pass — `pnpm test` exit 0 (shared 160, daemon 508, extension 858, mcp-server 45) | `zAgent-code-tester` 원시 출력 |
| 브라우저 검증(ego→Aside→Playwright) | Pass — Playwright 폴백(ego-browser·Aside는 unpacked 확장 로드 불가): SidePanel 버튼만 표시·별도 창 3D 렌더·라벨 전환·콘솔 오류 0건 / e2e 전체 49 passed, `ui-shadcn` 14 passed(문구 수정 후 재실행) | `zAgent-code-tester` 원시 출력 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 배포·계약 자산 경로(`src/**`·`config/`·`scripts/`·루트 래퍼) 변경 0건) / 인코딩: Pass(UTF-8 No BOM·순수 LF) | 오케스트레이터 실행 로그 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경(ViewerContainerModeSchema), ③ 브레이킹 체인지 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 3호) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES — 1차: N-1 계약 선갱신 순서(실행 기록으로 확인, 해소), N-2 안내 문구 부정확(수정 완료) / 2차(반증 전용): PASS_WITH_NOTES, 신규 결함 0건 / 수정 루프 1/3 사용 | 판정 리포트 요약 |

### 설계 편차 (plan 대비)
- `active-view`의 `Layer3DViewHost` 타입 삭제(FR-13 근거).
- `background-router` 주석 1줄 수정(AC-04 잔존 검색 대응).
- spec 미명시 e2e `hover-portal`·`cdp-perf-guard` 갱신 및 `install.test.ts` 변수 rename(spec §2 In-scope 4 근거).
- `plan.md` 줄번호 참조 1건을 §n 참조로 교정(verify-docs r4).

## 잔여 리스크 및 후속
- 후속 intent 후보: INT-20261209-165953(3D 화면 텍스처 스택 재설계) → INT-20261209-165954(다중 모니터 bounds 복원) 순. 2차 리뷰 선택 개선(e2e 재클릭 시 FOCUS 메시지 단언·SidePanel/SW 콘솔 오류 검사)은 사용자 결정으로 INT-20261209-165953에서 함께 처리한다.
- 알려진 제약: `ViewerContainerModeSchema` 값 축소는 브레이킹 체인지(`'overlay'` 값 수신 시 거부). `docs/code-asset-index/COMPONENTS.md`에 삭제 파일 등 노후 행이 남아 있어 `z_skill_code_asset_indexer` 실행을 권고한다. / 롤백: `git revert 9fa42d6`(main 머지 후 release 커밋 `cd01acf`와 무관하게 기능 커밋만 되돌림).

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 디렉터리 부재 — 기록 활성 조건 미충족) · 커밋/PR: `9fa42d6` feat(extension): 3D 레이어 뷰 별도 창 전용화 — SidePanel 3D·Overlay 모드 제거 (작업 브랜치 `kjuhee-dev-20261209-2225/2225-layer-3d-window-only`), main 머지 후 release 커밋 `cd01acf` (v0.1.124)
