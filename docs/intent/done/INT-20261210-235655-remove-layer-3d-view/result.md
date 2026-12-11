# Result: 3D 레이어 뷰 기능 전면 삭제 — 코드·테스트·메시지 계약·별도 창·공유 스키마
- Intent: [INT-20261210-235655](intent.md) | 완료일: 2026-12-11 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 3D 레이어 뷰·별도 3D 창·main-world 3D 스냅샷·shared 3D 스키마를 기능 플래그 없이 저장소에서 제거했다(삭제 78파일, 수정 28파일, `git diff HEAD --stat` 110 files / +77 −20,749 — intent 문서 이동·INDEX 포함).
- 공유 계약 `core-contract` spec §6.1.7은 `LayerRect`만 남기도록 선갱신했고, `EDIT_CONTEXT_REQUEST`·`snapshotBindings`(EDIT_CONTEXT) 경로와 2D 하이라이트·LAYER_STACK은 보존했다.
- 전량 검증(lint·format·typecheck·test·build·E2E 47/47) Exit 0, 정합성 게이트 `필수(하드)` 2-pass + 재판정 1회 PASS.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/components/layer-3d/` | 삭제(12) | 3D 스테이지·카메라·패널·라벨 컴포넌트와 테스트 |
| `packages/extension/lib/layer-3d/` | 삭제(41) | 3D 캡처 시퀀스·평면 계산·srcdoc 스테이지 등 3D 라이브러리 |
| `packages/extension/entrypoints/layer-3d-window/` | 삭제(5) | 별도 3D 창 entrypoint(`DetachedLayer3DApp`·html·css·main) |
| `packages/extension/lib/main-world/` | 삭제(6) | `snapshot-3d`·`node-props`·`dom-clone-snapshot`(+테스트) |
| `packages/extension/lib/background/` | 삭제(4) | `detached-window`·`detached-window-registry`(+테스트) |
| `packages/extension/lib/edit-store/` · `lib/testing/` | 삭제(2+1) | `layer-3d-select`(+테스트)·`testing/layer-3d` 헬퍼 |
| `packages/shared/src/schemas/layer-3d.test.ts` | 삭제 | 3D 스키마 테스트 |
| `e2e/tests/ui/` · `e2e/support/` | 삭제(4+2) | 3D spec 3종·`cdp-perf-guard.spec.ts`, 헬퍼 `layer-3d.ts`·`perf-cdp.ts` |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.1.7 3D 스키마 정의 제거 → `LayerRect`만 유지(계약 선갱신) |
| `packages/shared/src/schemas/layer-3d.ts` · `packages/shared/src/index.ts` | 수정 | 3D 스키마·export 축소, `LayerRect` 보존 |
| `packages/extension/lib/messages/{types,schemas,install-content,background-router}.ts` | 수정 | 3D 메시지 계약·라우트 제거, `PREPARE_CAPTURE_HIDE`/`RESTORE_AFTER_CAPTURE` 제거(E-02), `isTabAllowedForSender` 파라미터 `_tabId` |
| `packages/extension/entrypoints/{content,background}.ts` · `lib/main-world/install.ts` | 수정 | 3D 핸들러·detached window 배선·`snapshotFibers`/`memoizedProps` 제거, `EDIT_CONTEXT_REQUEST`·`snapshotBindings` 보존 |
| `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 | 3D 상태·컨트롤러·UI 섹션 제거 |
| 단위 테스트(`App.test.tsx`·`install.test.ts`·`background-router.test.ts`·`install-content.test.ts`·`schemas.test.ts`·`controller.test.ts`·`pick-guard.test.ts`) | 수정 | 3D 구간 삭제·2D 회귀 2건 보존 이동·`data-cp-3d-stage`→`data-cp-overlay`·거부 분기 테스트 추가 |
| `e2e/support/{extension,ui}.ts` · `e2e/tests/core/symlink.spec.ts` · `e2e/tests/ui/hover-portal.spec.ts` · `e2e/cross-os-matrix.md` | 수정 | 3D 헬퍼·단언·문구 정리 |
| `scripts/verify-invariants.mjs` · `scripts/verify-invariants.test.mjs` | 수정 | 3D allowlist 비움 |
| `THIRD_PARTY_NOTICES.md` | 수정 | 3D 차용 고지 절 삭제 |
| `packages/extension/lib/overlay/pick-guard.ts` · `packages/extension/lib/is-record.ts` | 수정 | 3D 관련 주석 정리 |
| 빌드 산출물 | 정리 | 재빌드 결과 `layer-3d-window` 등 3D 산출물 0건 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) Step 1~9 · Tier 3 |
| 정적 분석·린트 | Pass | `zAgent-code-tester` 보고: `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm typecheck:e2e` Exit 0 |
| 단위·통합 테스트 | Pass | `zAgent-code-tester` 보고: `pnpm test` Exit 0 — shared 156 / daemon 519 / extension 754 / mcp-server 46, 실패 0 |
| 빌드 | Pass | `zAgent-code-tester` 보고: `pnpm build` Exit 0(verify-manifest ok), 3D 산출물 0건 |
| 브라우저 검증(ego→Aside→Playwright) | Pass(Playwright E2E로 갈음) | ego-browser: unpacked 확장 로드 불가 / Aside: 사용자 브라우저에 dev 빌드 미로드 → 확장 로드 Playwright E2E `test:e2e:core` 31/31·전체 47/47. SidePanel 콘솔 에러 0건(`daemon-429-notices.spec.ts`), LAYER_STACK 팝업·HIGHLIGHT_2D(`layer-cycling.spec.ts`), EDIT_CONTEXT(`edit-plain-controls.spec.ts`). '3D 섹션 부재'는 소스·번들 0건 기준(런타임 단언 없음) |
| AC-11 (D-08) 잔여 참조 | Pass | `rg -l "PREPARE_CAPTURE_HIDE\|RESTORE_AFTER_CAPTURE" packages e2e scripts` → 0건(exit 1, 2026-12-11 재실측). HEAD 기준 유일 발신자가 3D capture-sequence였으므로 spec E-02에 따라 제거 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 비배포 저장소 — `[배포·계약 자산 경로]` sync 대상 아님) | — |
| 정합성 게이트 | 필수(하드) / 근거: ② shared 계약 §6.1.7 실질 변경 · ③ 공개 export 삭제(브레이킹) / 방식: 2-pass + 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스). 수정 루프 1/3 사용 |
| zAgent-conformance-reviewer | PASS (1차 PASS_WITH_NOTES → 2차 FAIL 1건 → 재판정 PASS) | 2차 FAIL: `isTabAllowedForSender` 거부 분기 테스트 커버리지 상실 → `background-router.test.ts`에 'rejects tab-targeted commands from extension pages hosted in a tab' 추가(mutation 검증) → 재판정 PASS |

### spec 이탈 및 구현 중 조정
- 이탈 ① (FR-05 문구 대비): `SnapshotNodeRef`·`snapshotNode`·`snapshotBindings` 경로 보존 — intent 제약·spec §3.9·§6.3의 EDIT_CONTEXT 보존 요구를 우선(spec 내부 모순 해소).
- 이탈 ② (FR-05 문구 대비): `RESTORE_AFTER_CAPTURE`·`PREPARE_CAPTURE_HIDE` 제거 — spec E-02 조건부 제거 적용.
- `SNAPSHOT_DIRTY` 계약은 AC-05를 위해 유지했으나 생산자가 3D뿐이었으므로 생산 코드는 삭제.
- 조정: `install-content.test.ts`의 2D 회귀 2건 보존 이동, `isTabAllowedForSender` 파라미터 `_tabId`(noUnusedParameters), `controller.test.ts` `data-cp-3d-stage` → `data-cp-overlay`, `e2e/cross-os-matrix.md` 3D 문구 정리.

## 잔여 리스크 및 후속
- 후속 intent 후보: [IDEA-20261211-110352] 3D 삭제 후 문서 잔존 정리 · [IDEA-20261211-110353] 3D 삭제 후 도달 불가 코드 정리 (`docs/intent/_ideas/INBOX.md`)
- 알려진 제약: '3D 섹션 부재'는 런타임 단언 없이 소스·번들 0건으로만 확인, 공유 계약 spec·README·COMPONENTS.md에 3D 서술 잔존(후속 IDEA) / 롤백: 미커밋 상태이므로 `git checkout HEAD -- <경로>`·`git restore --staged --worktree`로 복원
- 범위 밖 분리: [IDEA-20261210-235826] 변경 내역에 스타일 결정 props 실어 보내기(D-04)

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재 — 기록 비활성 저장소) · 커밋/PR: - (미확정)
