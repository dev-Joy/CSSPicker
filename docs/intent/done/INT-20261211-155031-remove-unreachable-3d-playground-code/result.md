# Result: 3D·Playground 삭제 후 도달 불가 코드 정리
- Intent: [INT-20261211-155031](intent.md) | 완료일: 2026-12-11 | Tier: 2 (자동 판정, `zAgent-code-planner`·`zAgent-code-tester` 교차검증 유지) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 3D 레이어 뷰·Playground 모드 삭제 후 남은 도달 불가 경로(snapshotNode·'snapshot-node' 선택·FR-15 point/includeTarget 분기·SNAPSHOT_DIRTY 계약·StatusBadge `snapshotDirty` prop·CAPTURE_VISIBLE_TAB 라우트·`Highlight.restore()`/`isVisible()`·Playground 미사용 export)와 전용 테스트·3D 잔존 주석을 제거했다(plan Step A~I 전부 반영, 런타임 동작 변경 0).
- `scripts/verify-invariants.mjs:62` allowlist 주석·`scripts/verify-invariants.test.mjs:170` 테스트명을 실제 동작(빈 allowlist·차단만 검증)과 일치시켰다. `packages/shared`·`daemon`·`mcp-server` 변경 0건.
- `git diff --stat -- packages scripts` 실측: 29 files changed, +89 / −733 (packages/extension 27파일 + scripts 2파일). 정합성 게이트 `필수(하드)` 2-pass PASS_WITH_NOTES.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/lib/messages/types.ts` · `schemas.ts` (+`schemas.test.ts`) | 수정 | SnapshotNodeRef·snapshotNode 필드·point/includeTarget·SNAPSHOT_DIRTY 계약·EDIT_CONTEXT_ERROR_CODES 축소, 파서 제거 (+5/−72, 테스트 −3) |
| `packages/extension/lib/main-world/install.ts` (+`install.test.ts`) | 수정 | snapshotBindings·snapshotNode 소비·FR-15 else-if 분기 제거, F-01 수정·F-02 재작성 (+3/−47, 테스트 +53/−174) |
| `packages/extension/lib/messages/install-content.ts` (+`.test.ts`) | 수정 | snapshotNode 중계·includeTarget 제거 및 전용 테스트 삭제 (+1/−12, 테스트 −66) |
| `packages/extension/lib/pick/layer-selection.ts` (+`.test.ts`) | 수정 | SnapshotNodeSelection·resolveSnapshotNode 분기 제거 (+2/−24, 테스트 −50) |
| `packages/extension/lib/messages/background-router.ts` (+`.test.ts`) | 수정 | SNAPSHOT_DIRTY 중계 제거, sender 테스트 PREVIEW_SET_RESULT로 교체(D-06) (+1/−4, 테스트 +7/−21) |
| `packages/extension/components/StatusBadge.tsx` (+`.test.tsx`) | 수정 | `snapshotDirty` prop 제거 (−7, 테스트 −3) |
| `packages/extension/lib/background/message-router.ts` (+`.test.ts`) · `lib/constants.ts` · `entrypoints/background.ts` | 수정 | CAPTURE_VISIBLE_TAB 상수·라우트·handleCapture·주입 제거 (+1/−92, 테스트 −113, −1, +1/−7) |
| `packages/extension/lib/overlay/highlight.ts` · `controller.test.ts` | 수정 | `restore()`·`isVisible()`·last/visible 상태 제거, mock 정리 (−15, −2) |
| `packages/extension/lib/playground/types.ts` · `catalog.ts` (+`catalog.test.ts`) | 수정 | PlaygroundSelection 삭제·LABEL_MODE_LABELS export 제거, 공개 API 기준 테스트 수정 (−8, +1/−1, +6/−3) |
| `packages/extension/lib/background/feature-router.ts` · `lib/messages/content-router.ts` · `lib/selector/slot-selector.ts` · `entrypoints/sidepanel/provider-bridges.ts` (+`.test.tsx`) | 수정 | 3D 잔존 주석 정리(로직 무변경) |
| `scripts/verify-invariants.mjs` · `scripts/verify-invariants.test.mjs` | 수정 | `:62` allowlist 주석·`:170` 테스트명 실제 동작과 일치 (각 +1/−1) |

### 설계 이탈 및 구현 중 조정
- D-05: F-02 테스트를 point 하위호환 경로로 재작성(E-4 미발생).
- D-06: background-router sender 테스트를 PREVIEW_SET_RESULT로 교체.
- 조정: `highlight.ts` 연속 빈 줄 1줄 추가 삭제.
- 조정: oxfmt 포맷 반영(따옴표·줄바꿈).
- spec 사실 오류 기록: FR-11의 "install.test.ts의 createLruMap·EditContextErrorResult 고아" 예시는 사실 아님(계속 사용) — 구현은 유지함.
- 수치 기록: 위임 지시의 추정치(33파일, 약 +70/−740)와 달리 `git diff --stat -- packages scripts` 실측은 29파일 +89/−733이며 본 문서는 실측값을 기준으로 한다.

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) Step A~I · Tier 2 (planner·tester 교차검증 유지) |
| 정적 분석·린트 | Pass (AC-9 `pnpm lint` 기준선 NOTE) | `zAgent-code-tester` 보고: `pnpm --filter ./packages/extension typecheck` exit 0 · `pnpm lint:invariants` 16/16 pass·위반 0 · `pnpm format:check` exit 0 · `pnpm lint` exit 1(oxlint·lint:invariants 통과, verify-docs r4=6 기준선 실패 — 아래 NOTE) |
| 단위·통합 테스트 | Pass | `zAgent-code-tester` 보고: `pnpm --filter ./packages/extension test` 97 files / 685 passed |
| 빌드 | Pass | `zAgent-code-tester` 보고: `pnpm --filter ./packages/extension build` exit 0 (wxt build·verify-manifest ok) |
| AC 정적 확인 | Pass | AC-1·2·7·8 `rg` 0건, AC-10 diff 0줄 |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: Tier 2 동작 불변 리팩토링 — wxt build·verify-manifest ok로 대체) | — |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 비배포 저장소 — sync 대상 아님) | — |
| 정합성 게이트 | 필수(하드) / 근거: ② `[배포·계약 자산 경로]` `scripts/` 하위 스크립트(주석·테스트명) 변경 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스). 수정 루프 1/3 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES (1차 FAIL → 수정 루프 1/3 → 2차 반증 PASS_WITH_NOTES, 신규 결함 0) | 1차 FAIL: AC-4 단언 결손 → 수정: `install.test.ts:221` `toBeUndefined` + layerIndex+fromLayerSelection 동시 케이스 `it` 추가. 2차 비차단 근거: AC-9 기준선 |

### AC-9 NOTE (사용자 결정: 비귀속 처리)
- `pnpm lint` exit 1 — oxlint·lint:invariants 통과, verify-docs r4=6 (docs/intent/planned/INT-20261211-140648 ×2, -140649 ×2, -140650 ×1, -140651 ×1 intent.md 줄 번호 참조) 기준선 실패, 이 intent 기인 0건.
- 이 intent 문서의 r4 2건은 §참조로 교정.

## 잔여 리스크 및 후속
- 후속 intent 후보: `docs/code-asset-index/COMPONENTS.md` 노후 항목(isActiveTabPermissionError·summarizeCaptureError, layer-3d) → `z_skill_code_asset_indexer` · `background-router.ts:22` "popup" 주석 · `message-router.ts:12` `MessageSenderLike.tab.windowId` 미사용 · 다른 intent 4건(INT-20261211-140648·140649·140650·140651) verify-docs r4 교정
- 알려진 제약: 루트 `pnpm lint`는 다른 planned intent 문서의 r4 기준선 실패로 exit 1 유지(이 intent 비귀속) / 롤백: 미커밋 상태이므로 `git checkout HEAD -- <경로>`로 복원

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재 — 기록 비활성 저장소) · 커밋/PR: - (미확정)
