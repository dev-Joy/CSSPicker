---
id: INT-20261211-155031
title: 3D·Playground 삭제 후 도달 불가 코드 정리
status: done
priority: P2
created: 2026-12-11
updated: 2026-12-11
updated_at: 2026-12-11T15:50:31+09:00
---

# Intent: 3D·Playground 삭제 후 도달 불가 코드 정리

## 문제 (Problem)
- 3D 레이어 뷰 삭제(INT-20261210-235655, 커밋 8c95e84)와 Playground 모드 삭제(INT-20261211-002004) 후, 생산자·호출자가 없는 코드·계약·주석·테스트가 `packages/extension`과 `scripts/`에 남아 있다.
- 유지보수자는 실제로 쓰이지 않는 경로(snapshotNode·SNAPSHOT_DIRTY·CAPTURE_VISIBLE_TAB 등)를 살아 있는 계약으로 오인하고, 죽은 경로를 검증하는 테스트를 계속 유지해야 한다.

## 제안 결과 (Proposed outcome)
- 아래 `- 참조:`의 도달 불가 경로(snapshotNode·'snapshot-node' 선택·FR-15 point/includeTarget 분기·SNAPSHOT_DIRTY 계약·StatusBadge `snapshotDirty` prop·CAPTURE_VISIBLE_TAB 라우트·`Highlight.restore()`/`isVisible()`·Playground 미사용 export)와 그 전용 테스트가 제거된다.
- 3D 잔존 주석이 정리되고, `scripts/verify-invariants.test.mjs:170` 테스트명과 `scripts/verify-invariants.mjs:62` allowlist 주석이 실제 동작(빈 allowlist·차단만 검증)과 일치한다.
- 런타임 동작 변화 0이며, `pnpm --filter ./packages/extension typecheck && pnpm --filter ./packages/extension test && pnpm lint`가 통과한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 확장·검증 스크립트 유지보수자(최종 사용자 체감 동작 변화 없음).
- 시스템: `packages/extension`(SidePanel·content·main-world·SW 라우터), 루트 `scripts/verify-invariants`.
- 영향 없음: `packages/shared`·`packages/daemon`·`packages/mcp-server`.

## 제약 (Constraints)
- `AGENTS.md §4` 컨벤션 준수(`as const` 유니언·`import type`·named export·테스트 위치 규칙).
- 동작 변경 금지 — 제거 대상은 생산자·호출자 0건이 확인된 경로로 한정한다.
- SNAPSHOT_DIRTY는 확장 내부 계약(`packages/extension/lib/messages/types.ts`)이므로 공유 계약 spec §6 선행 갱신 대상이 아니다.
- 검증 명령: `pnpm --filter ./packages/extension typecheck && pnpm --filter ./packages/extension test && pnpm lint` (6번 항목은 `pnpm lint:invariants`).
- `PlaygroundValues`는 `lib/playground/catalog.ts` 내부에서 쓰이므로 외부 export 제거 시 내부 타입 유지 처리가 필요하다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: - [IDEA-20261211-110353] 3D 삭제 후 도달 불가 코드 정리 — `SnapshotNodeRef`·`snapshotNode`·`snapshotBindings`·`SNAPSHOT_NODE_EVICTED` 경로, 생산자 없는 `SNAPSHOT_DIRTY` 계약, 발신자 0건 `CAPTURE_VISIBLE_TAB` SW 라우트, 미사용 `Highlight.restore()`·`isVisible()`, 잔존 3D 주석(types.ts, install.ts, install-content.ts, layer-selection.ts, feature-router.ts:19, provider-bridges.ts), verify-invariants.test.mjs:170 테스트명 불일치 — 출처: INT-20261210-235655(2026-12-11) + Playground 미사용 export `PlaygroundSelection`·`PlaygroundValues`·`LABEL_MODE_LABELS` (출처 INT-20261211-002004)
- 원 요구(승격 지시): 사용자 승격 지시(2026-12-11, CANCEL 판단 질의에서 "충돌 아님, 승격" 합의).
- D-01: 조사 중 추가 발견된 FR-15 point/includeTarget 경로(SidePanel이 point 미전송 `App.tsx:173-176` → `install-content.ts:221,227` includeTarget 항상 false → `install.ts:211-225` else-if 분기 도달 불가)를 같은 성격으로 보고 범위에 포함 — 근거: 동일한 생산자 0건 도달 불가 경로 / 폐기 대안: 별도 아이디어 분리.
- D-02: SNAPSHOT_DIRTY 계약·StatusBadge `snapshotDirty` prop 제거 — INT-20261210-235655 AC-05/E-01 "2D 계약 유지" 결정을 번복, 근거: 생산자 0건 / 폐기 대안: 유지.
- 참조: `packages/extension/lib/messages/types.ts:39-43`(SnapshotNodeRef), `:52-53`, `:56,60,63`, `:100-101`(EDIT_CONTEXT_ERROR_CODES의 'SNAPSHOT_NODE_EVICTED'·'SNAPSHOT_NODE_UNMOUNTED') — snapshotNode 경로 정의.
- 참조: 파서 `packages/extension/lib/messages/schemas.ts:37,62-63,105-114,129-133,152-153`; 중계 `packages/extension/lib/messages/install-content.ts:201-208`; 소비 `packages/extension/lib/main-world/install.ts:48-49,135-138,185,190-210,282`.
- 참조: 생산자 0건 — 유일 발신자 `packages/extension/entrypoints/sidepanel/App.tsx:166-176`는 `{pickId, layerIndex?}`만 전송, `snapshotBindings.set` 프로덕션 0건. 테스트 `packages/extension/lib/main-world/install.test.ts:391-409,424-496`, `packages/extension/lib/messages/install-content.test.ts:702-740`.
- 참조: 동반 잔재 'snapshot-node' 선택 `packages/extension/lib/pick/layer-selection.ts:5-9,15,20,31,54-55,88-93`(resolveSnapshotNode를 `packages/extension/lib/pick/run-pick.ts:100-110`가 넘기지 않음, `packages/extension/lib/overlay/controller.ts:434`는 'chain'만 생성), 테스트 `packages/extension/lib/pick/layer-selection.test.ts:34-40,193,208`.
- 참조: SNAPSHOT_DIRTY 정의 `packages/extension/lib/messages/types.ts:33,225,227-230`(packages/shared 아님), 파서 `packages/extension/lib/messages/schemas.ts:36,510`(parseSnapshotDirty 호출자 0), SW 중계 `packages/extension/lib/messages/background-router.ts:93,102,306`, 생산자 0건.
- 참조: `packages/extension/components/StatusBadge.tsx:11,37,71-72` snapshotDirty prop 프로덕션 전달 0건(테스트 `StatusBadge.test.tsx:39`만); 테스트 `packages/extension/lib/messages/background-router.test.ts:96-107,635-640`.
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`에 SNAPSHOT_DIRTY 서술 0건 — 공유 계약 spec §6 선행 갱신 불필요.
- 참조: `docs/intent/done/INT-20261210-235655-remove-layer-3d-view/spec.md` §3.9 보존 대상·§4 FR-05·§6.3 유지 계약(2D)·§7 E-01·E-06·§8 AC-05·§9.2 리스크 — SNAPSHOT_DIRTY를 "2D 계약"으로 보고 의도적으로 유지(AC-05, E-01)한 기존 결정(D-02로 번복).
- 참조: CAPTURE_VISIBLE_TAB 상수 `packages/extension/lib/constants.ts:20`, 라우트 `packages/extension/lib/background/message-router.ts:236-237`→handleCapture(`:41,67,191,209`), `packages/extension/lib/messages/background-router.ts:67`, 주입 `packages/extension/entrypoints/background.ts:22,35-36`; 발신자 packages/·e2e/ 0건; 테스트 `packages/extension/lib/background/message-router.test.ts:49-142`(7건), `background-router.test.ts:134`.
- 참조: `packages/extension/lib/overlay/highlight.ts:13-15,89-93(restore),94(isVisible)` 프로덕션 호출 0, `packages/extension/lib/overlay/controller.test.ts:10-11` mock만.
- 참조: 3D 잔존 주석 `packages/extension/lib/messages/types.ts:39,50,52,56,63`, `packages/extension/lib/main-world/install.ts:48,135,191,215`, `packages/extension/lib/messages/install-content.ts:202`, `packages/extension/lib/pick/layer-selection.ts:12,15`, `packages/extension/lib/messages/content-router.ts:3` "(preview·hover·3D)".
- 참조: `packages/extension/lib/background/feature-router.ts:19` 3D 주석 — runtimeId·extensionOrigin 값은 `background-router.ts:225-227,379-383`에서 사용 중 → 주석만 정리.
- 참조: `packages/extension/entrypoints/sidepanel/provider-bridges.ts:12,24-25` 3D 주석 — filterActivatedByHostWindow는 `:81` 사용 중 → 주석만 정리.
- 참조: `scripts/verify-invariants.test.mjs:170` 테스트명 'D-04 allowlist 경로만 통과하고 동일 라인의 일반 경로는 차단한다 (F-5)' vs 본문 `:171-176` 차단만 검증; `scripts/verify-invariants.mjs:74-75` INNER_HTML_ALLOWLIST 빈 Set(8c95e84에서 stage-srcdoc.ts 제거), `:62` 주석 "(D-04 예외 1파일)" 불일치.
- 참조: Playground export `packages/extension/lib/playground/types.ts:109` PlaygroundSelection 참조 0 → 삭제; `types.ts:22` PlaygroundValues는 `packages/extension/lib/playground/catalog.ts:5,21`(DEFAULT_VALUES 타입)에서 사용; `catalog.ts:106` LABEL_MODE_LABELS는 `:111,129` 내부 사용·테스트 `catalog.test.ts:5,73,81`만 → export만 제거 검토.
- 범위 밖·전제: `packages/shared/src/schemas/layer-3d.ts`(LayerRect, `packages/shared/src/index.ts:133`)는 2D 하이라이트에 사용 중이라 이름 변경 후보일 뿐 이번 범위 밖; `CHANGELOG.md:468` 이력 보존; 문서 잔존 정리는 INT-20261211-140651 소관; 동작 변경 없음.
- 환경·재현: rg 기반 참조 수 판정(node_modules·dist·.output·docs 제외); 검증 `pnpm --filter ./packages/extension typecheck && pnpm --filter ./packages/extension test && pnpm lint`, 6번은 `pnpm lint:invariants`.
- 인계 지시: `z_skill_intent_to_specplan`에서 위 `경로:라인`의 현존·참조 0건을 재확인한 뒤 항목 1~7·D-01 경로별 제거 단위와 동반 테스트 삭제/수정 범위를 FR/AC로 확정하고, §A 게이트 등급을 산정한다.
- 관련 intent: INT-20261210-235655, INT-20261211-002004, INT-20261211-140651

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] Step A snapshotNode 경로 제거 — SnapshotNodeRef·snapshotNode 필드·isSnapshotNodeRef·snapshotBindings·EDIT_CONTEXT_ERROR_CODES 축소 및 전용 테스트 삭제 (FR-1, FR-11 / AC-1, AC-3) (완료: 2026-12-11)
- [x] T-02 [P2] Step B 'snapshot-node' 선택 제거 — SnapshotNodeSelection·resolveSnapshotNode·layer-selection.ts 분기 및 테스트 삭제 (FR-2 / AC-1) (depends: T-01) (완료: 2026-12-11)
- [x] T-03 [P2] Step C FR-15 point·includeTarget 도달 불가 분기 제거 — EditContextRequestPayload.point·includeTarget·install.ts else-if 제거, F-01 수정·F-02 재작성 (FR-3, FR-4, FR-11 / AC-1, AC-4, AC-5) (depends: T-02) (완료: 2026-12-11)
- [x] T-04 [P2] Step D SNAPSHOT_DIRTY 계약·StatusBadge `snapshotDirty` prop 제거 및 테스트 정리 (FR-5, FR-11 / AC-1, AC-6) (depends: T-03) (완료: 2026-12-11)
- [x] T-05 [P2] Step E CAPTURE_VISIBLE_TAB 상수·SW 라우트·handleCapture·background.ts 주입 제거 및 테스트 삭제(착수 전 getTab 재확인) (FR-6 / AC-1, AC-2) (depends: T-04) (완료: 2026-12-11)
- [x] T-06 [P2] Step F Highlight `restore()`·`isVisible()` 및 last·visible 상태 제거, controller.test.ts mock 정리 (FR-7 / AC-2) (depends: T-05) (완료: 2026-12-11)
- [x] T-07 [P2] Step G Playground 미사용 export 정리 — PlaygroundSelection 삭제·LABEL_MODE_LABELS export 제거·catalog.test.ts 공개 API 기준 수정 (FR-8, FR-11 / AC-1, AC-7) (depends: T-06) (완료: 2026-12-11)
- [x] T-08 [P2] Step H 3D 잔존 주석 정리(로직 무변경) (FR-9 / AC-1) (depends: T-07) (완료: 2026-12-11)
- [x] T-09 [P2] Step I scripts/verify-invariants 테스트명·allowlist 주석 실제 동작과 일치 (FR-10 / AC-8) (depends: T-08) (완료: 2026-12-11)
- [x] T-10 [P2] 최종 검증 — plan §4 DoD(extension typecheck·test, pnpm lint, lint:invariants) 통과 (전체 / AC-9, AC-10) (depends: T-09) (완료: 2026-12-11)

## 결과
- 3D·Playground 삭제 후 도달 불가 경로(snapshotNode·'snapshot-node'·FR-15 point/includeTarget·SNAPSHOT_DIRTY·CAPTURE_VISIBLE_TAB·Highlight restore/isVisible·Playground 미사용 export)·잔존 주석 제거 및 verify-invariants 주석·테스트명 정합화(29파일 +89/−733, 동작 변경 0). extension typecheck·test 685 passed·lint:invariants·format:check·build exit 0, 게이트 `필수(하드)` 2-pass PASS_WITH_NOTES(AC-9 `pnpm lint` verify-docs r4 기준선 실패 비귀속). 완료일: 2026-12-11
- 상세: [result.md](result.md)
