# Plan: 변경 대기열 초안 단건 전송 및 체크박스 기반 선택 전송
- Intent: [INT-20261231-135323](intent.md) | Tier: 2 | 작성일: 2026-12-31
- Intent updated_at: 2026-12-31T13:53:23+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier**: `2` (중간 규모 단일 패키지 기능 추가·상태/UI 다중 파일 변경)
- **근거**:
  - `packages/shared`·`packages/daemon`·`packages/mcp-server` 공개 계약 변경이 없는 단일 패키지(`packages/embed`) 범위이나, `edit-store`(타입·셀렉터·리듀서·이펙트·프로바이더), 패널 액션(`use-panel-actions.ts`), UI 컴포넌트(`QueueItemRow`·`BatchQueue`·`EditPanel`·`InspectorPanel`) 및 기존 단위·E2E 테스트까지 다중 파일에 걸쳐 상호 연동되는 동작을 변경한다.
  - `dom_move` 선행 순서 차단(D-08), `collectKeepMoveIds`·`sendRekeys`·`revertTextPreview` 부분 전송 정합성(D-03·D-09) 등 상태 불변식 검증이 필요하므로 Tier 2 및 조건부 1-pass 정합성 게이트를 적용한다.

## 2. 실행 순서 (Steps)

### Step 1: `edit-store` 선택 상태·셀렉터·리듀서 구현
- **대상 파일**:
  - `packages/embed/lib/edit-store/types.ts`
  - `packages/embed/lib/edit-store/selectors.ts`
  - `packages/embed/lib/edit-store/reducer.ts`
  - `packages/embed/lib/edit-store/store-context.ts`
  - `packages/embed/lib/edit-store/provider.tsx`
- **작업 내용**:
  - `EditState`에 `unselectedDraftIds: readonly string[]`(`INITIAL_EDIT_STATE` `[]`)와 `EditAction`에 `draft/toggleSelect`, `draft/selectAll` 추가.
  - `selectors.ts`에 `selectDomMoveOrderBlockReason`, `selectDraftCheckBlockReason`, `selectSingleSendBlockReason`, `isDraftSelected`, `selectSelectedSendable`, `selectItemWithDerivedDrafts` 구현(같은 `domMove.parentSelector` 선행 `dom_move` 미선택 차단 포함).
  - `reducer.ts`에서 `draft/toggleSelect`(선행 `dom_move` 해제 시 같은 부모 후속 `dom_move` 연쇄 해제), `draft/selectAll`, 그리고 `send/success`·`item/remove`·`draft/resetTab`·`tab/removed`·`tab/navigated` 시 `unselectedDraftIds` 정리 처리.
  - `store-context.ts`·`provider.tsx`에 `toggleDraftSelected`, `selectAllDrafts`, `sendPending(tabId?, targetIds?)` 노출.
- **검증**: `pnpm --filter @csspicker/embed test` (`edit-store` 관련 테스트 통과) 및 `pnpm --filter @csspicker/embed typecheck`.
- **롤백**: `git checkout -- packages/embed/lib/edit-store/`

### Step 2: `effects.ts` 및 `use-panel-actions.ts` 부분 전송(`targetIds`) 정합화
- **대상 파일**:
  - `packages/embed/lib/edit-store/effects.ts`
  - `packages/embed/embed/inspector-panel/use-panel-actions.ts`
- **작업 내용**:
  - `effects.ts`의 `sendPending(tabId?, targetIds?)`가 `targetIds` 지정 시 `selectSendable(current, tabId)` 중 해당 ID 집합만 `sendDrafts`로 전송하도록 확장.
  - `collectKeepMoveIds`·`sendRekeys`가 실제 전송 성공한 `pairs`에 대해서만 `PREVIEW_REKEY` 및 `DOM_MOVE_CLEAR_HISTORY`(`keepMoveIds`에 미전송 `dom_move` ID 보존)를 발송하는지 확인·고정.
  - `use-panel-actions.ts`의 `handleSend(targetIds?: readonly string[])`가 `targets`만 `verification.prepare(targets)`·`store.sendPending(EMBED_TAB_ID, targetIds)`에 전달하고, `result.pairs`에 현재 텍스트 미리보기 대상이 포함된 경우에만 `revertTextPreview`·`textRequest.clearState`를 호출하며, 성공(`ok`/`partial`) 후 결과 알림 표시 뒤 `setSelectedId(null)`로 편집 패널을 닫도록 구현.
- **검증**: `pnpm --filter @csspicker/embed test` (`effects.test.ts`·패널 액션 테스트 통과).
- **롤백**: `git checkout -- packages/embed/lib/edit-store/effects.ts packages/embed/embed/inspector-panel/use-panel-actions.ts`

### Step 3: `ui-terms.ts` 및 UI 컴포넌트(`QueueItemRow`·`BatchQueue`·`EditPanel`·`InspectorPanel`) 연동
- **대상 파일**:
  - `packages/embed/lib/ui-terms.ts`
  - `packages/embed/components/QueueItemRow.tsx`
  - `packages/embed/components/BatchQueue.tsx`
  - `packages/embed/components/EditPanel.tsx`
  - `packages/embed/embed/InspectorPanel.tsx`
- **작업 내용**:
  - `ui-terms.ts`에 `sendSingle: '이 항목만 전송'` 및 `sendSelected` 라벨 헬퍼 추가.
  - `QueueItemRow.tsx`에 `draft` 행 전용 체크박스, `이 항목만 전송` 버튼, 비활성화 상태 및 차단 사유(`title`·보조 안내) 추가(미리보기 토글과 완전 독립).
  - `BatchQueue.tsx` 헤더에 활성 탭 `draft` 전체 선택/해제 토글과 `선택한 N건 전송`(Headless 모드 시 `선택한 N건 적용`, `pending`-only 시 기존 `적용` 유지) 버튼 구현 및 각 행에 선택/단건 전송 props 전달.
  - `EditPanel.tsx` 하단 버튼 기본 라벨을 `이 항목만 전송`으로 변경하고 현재 요소+파생 초안 기준 전송 가능/차단 사유를 표시.
  - `InspectorPanel.tsx`에서 `<EditPanel>` 전송을 `selectItemWithDerivedDrafts` 기반 `handleSend(targetIds)`로, `<BatchQueue>` 헤더 전송을 `selectSelectedSendable` 기반 `handleSend(targetIds)`로, 행 단건 전송을 `handleSend([changeId])`로 연결하고 온보딩 안내 문구 동기화.
- **검증**: `pnpm --filter @csspicker/embed typecheck` 및 컴포넌트 단위 테스트.
- **롤백**: `git checkout -- packages/embed/lib/ui-terms.ts packages/embed/components/ packages/embed/embed/InspectorPanel.tsx`

### Step 4: 단위 테스트 추가 및 기존 테스트(단위·E2E) 라벨 동기화
- **대상 파일**:
  - `packages/embed/lib/edit-store/*.test.ts` (선택 상태·`dom_move` 선행 순서 차단·파생 초안 수집·`effects` 부분 전송 `keepMoveIds` 보존 테스트 추가)
  - `packages/embed/components/QueueItemRow.test.tsx`, `BatchQueue.test.tsx`, `EditPanel.test.tsx`
  - `packages/embed/embed/InspectorPanel.test.tsx`, `packages/embed/embed/testing/state-panel.tsx`
  - `e2e/support/ui.ts`, `e2e/support/inspector.ts`, `e2e/tests/ui/applied-verification.spec.ts`, `e2e/tests/ui/panel-keyboard.spec.ts`
- **작업 내용**:
  - AC-1~AC-7을 검증하는 신규 단위 테스트 작성.
  - 기존 `초안 모두 전송` 버튼 텍스트에 의존하는 단위·E2E 헬퍼/스펙을 새 라벨(`선택한 N건 전송` / `이 항목만 전송`)에 맞게 동기화.
- **검증**: `pnpm --filter @csspicker/embed test` 및 `pnpm typecheck:e2e`.
- **롤백**: `git checkout -- packages/embed/ e2e/`

### Step 5: 전체 게이트 검증(빌드·번들 상한·린트·포맷·정합성 리뷰)
- **대상 파일**: 변경 전체
- **작업 내용**:
  - `packages/embed` 테스트·타입체크·768KiB 번들 상한 빌드, E2E 타입체크, 루트 린트·포맷 체크 실행.
  - `git diff --stat`으로 `packages/shared`·`daemon`·`mcp-server` 무수정 확인.
  - Tier 2 권장(조건부) 1-pass 정합성 검증 수행.
- **검증**: §4 전체 명령 종료 코드 0.
- **롤백**: 실패 단계별 해당 Step 롤백 후 수정 재검증.

## 3. Intent 태스크 매핑
| Intent 태스크 | 대응 Step | 핵심 산출물 |
| :--- | :--- | :--- |
| `T-01` (`edit-store` 선택 상태·기본 체크·전체 선택·`dom_move` 차단·파생 수집·부분 전송) | Step 1 | `types.ts`, `selectors.ts`, `reducer.ts`, `store-context.ts`, `provider.tsx` |
| `T-02` (`effects.ts`·`use-panel-actions.ts` `targetIds` 정합화 및 미선택 유지) | Step 2 | `effects.ts`, `use-panel-actions.ts` |
| `T-03` (`QueueItemRow`·`BatchQueue`·`EditPanel`·`InspectorPanel` UI 연동) | Step 3 | `ui-terms.ts`, `QueueItemRow.tsx`, `BatchQueue.tsx`, `EditPanel.tsx`, `InspectorPanel.tsx` |
| `T-04` (`packages/embed` 단위 테스트 및 `test`·`typecheck`·번들 크기 검증) | Step 4, Step 5 | 단위 테스트, E2E 라벨 동기화, 전체 검증 통과 |

## 4. 검증 계획 (DoD)
- **정합성 게이트**: `게이트: 권장(조건부) / 근거: packages/embed 내 다중 파일 동작 변경(edit-store·effects·패널 액션·UI 컴포넌트) / 방식: 1-pass / 미검증: 해당 없음`
- **필수 검증 명령 및 기대 결과**:
  1. `pnpm --filter @csspicker/embed test` — 기대 결과: 종료 코드 0, 신규·기존 단위 테스트 전량 통과(실패 0건).
  2. `pnpm --filter @csspicker/embed typecheck` — 기대 결과: 종료 코드 0, TypeScript 오류 0건.
  3. `pnpm --filter @csspicker/embed build` — 기대 결과: 종료 코드 0, 번들 크기 `768KiB` 상한 통과.
  4. `pnpm typecheck:e2e` — 기대 결과: 종료 코드 0, E2E 테스트·헬퍼 타입 오류 0건.
  5. `pnpm lint` — 기대 결과: 종료 코드 0, 린트 위반 0건.
  6. `pnpm format:check` — 기대 결과: 종료 코드 0, 포맷 위반 0건.
- **수용 기준 (`spec.md §8`) 검증 매핑**:
  | AC | 검증 방법 | 실행 단계 |
  | :--- | :--- | :--- |
  | `AC-1` | `pnpm --filter @csspicker/embed test` (`edit-store`·`QueueItemRow.test.tsx`) | Step 4, Step 5 |
  | `AC-2` | `pnpm --filter @csspicker/embed test` (`selectors`·`QueueItemRow.test.tsx`) | Step 4, Step 5 |
  | `AC-3` | `pnpm --filter @csspicker/embed test` (`edit-store` `dom_move` 순서 차단 테스트) | Step 4, Step 5 |
  | `AC-4` | `pnpm --filter @csspicker/embed test` (`BatchQueue.test.tsx`·`InspectorPanel.test.tsx`) | Step 4, Step 5 |
  | `AC-5` | `pnpm --filter @csspicker/embed test` (`QueueItemRow.test.tsx`·`InspectorPanel.test.tsx`) | Step 4, Step 5 |
  | `AC-6` | `pnpm --filter @csspicker/embed test` (`EditPanel.test.tsx`·`InspectorPanel.test.tsx`) | Step 4, Step 5 |
  | `AC-7` | `pnpm --filter @csspicker/embed test` (`effects.test.ts`·`InspectorPanel.test.tsx`) | Step 4, Step 5 |
  | `AC-8` | `pnpm --filter @csspicker/embed typecheck && pnpm --filter @csspicker/embed build && pnpm typecheck:e2e && pnpm lint && pnpm format:check` | Step 5 |

## 5. 리스크 · 파급
- **기존 테스트·E2E 파급**: `EditPanel.test.tsx`(:60,134,154,188,412,451), `BatchQueue.test.tsx`(:86,108,137), `InspectorPanel.test.tsx`(:97), `state-panel.tsx`(:289-294), `e2e/support/ui.ts`(:119), `e2e/support/inspector.ts`(:472,479), `e2e/tests/ui/applied-verification.spec.ts`(:36), `e2e/tests/ui/panel-keyboard.spec.ts`(:17)가 기존 버튼 라벨을 참조하므로 Step 4에서 함께 갱신한다.
- **미선택 초안 미리보기 유실 리스크**: `use-panel-actions.ts`의 `revertTextPreview`가 무조건 호출되면 미선택 초안의 페이지 미리보기가 초기화될 수 있다. Step 2에서 `result.pairs` 포함 여부로 조건부 호출을 강제한다.
- **연속 `dom_move` 인덱스 꼬임 리스크**: 같은 `domMove.parentSelector`에서 후속 이동만 전송되면 DOM 인덱스가 어긋난다. Step 1의 연쇄 해제 리듀서와 `selectDomMoveOrderBlockReason` 셀렉터로 사전 차단한다.
- **Headless 모드 회귀 리스크**: `BatchQueue`의 `includePendingInSend`·`sendLabel` 확장 경로를 유지해 기존 Headless 적용 흐름이 깨지지 않도록 `BatchQueue.test.tsx`로 검증한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: edit-store 선택 상태 · 셀렉터 · 리듀서"] --> S2["Step 2: effects · use-panel-actions 부분 전송 정합화"]
  S2 --> S3["Step 3: QueueItemRow · BatchQueue · EditPanel · InspectorPanel UI 연동"]
  S3 --> S4["Step 4: 신규 단위 테스트 작성 및 기존 단위 · E2E 라벨 동기화"]
  S4 --> S5["Step 5: test · typecheck · build · lint · format:check · 1-pass 정합성 검증"]
```
