# Spec: 변경 대기열 초안 단건 전송 및 체크박스 기반 선택 전송
- Intent: [INT-20261231-135323](intent.md) | 작성일: 2026-12-31
- Intent updated_at: 2026-12-31T13:53:23+09:00

## 1. 개요
- **목적**: CSSPicker 브라우저 패널(`packages/embed`)의 변경 대기열(`BatchQueue`)과 편집 패널(`EditPanel`)에서 기존 활성 탭 일괄 전송(`초안 모두 전송`) 외에, 항목별 단건 전송(`이 항목만 전송`)과 체크박스 기반 다건 선택 전송(`선택한 N건 전송` / Headless 확장 시 `선택한 N건 적용`)을 제공한다.
- **핵심 UX 변화**:
  - 대기열 각 `draft` 행에 전송 대상 선택 체크박스와 `이 항목만 전송` 단건 전송 버튼을 추가한다(D-01).
  - `EditPanel` 하단 전송 버튼은 현재 편집 중인 요소의 `draft` 및 해당 요소에서 파생된 초안(`isDerivedDraftOf`)을 묶어 보내는 `이 항목만 전송`으로 역할을 분리하고, `BatchQueue` 헤더 버튼은 `선택한 N건 전송`과 전체 선택/해제 토글로 다건 선택 전송을 담당한다(D-02, D-04, D-07).
  - 부분·단건 전송 후 미선택 초안은 대기열에 `draft` 상태와 페이지 미리보기를 그대로 유지하며, 전송 직후 결과 알림만 표시하고 편집 패널은 닫는다(D-03, D-09).
  - 같은 부모 요소(`domMove.parentSelector`)의 연속 `dom_move` 초안에서 앞선 이동이 미선택이면 후속 `dom_move`의 선택·전송을 차단해 인덱스 순서 꼬임을 방지한다(D-08).

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**:
  - `packages/embed/lib/edit-store/*`: `draft` 선택 상태(`selectedDraftIds` 또는 미선택 집합 관리), 새 `draft` 기본 체크, 전체 선택/해제, 전송 불가 `draft` 차단 사유 통합, 같은 부모(`domMove.parentSelector`) 선행 `dom_move` 미선택 차단 셀렉터, 파생 초안(`isDerivedDraftOf`) 수집 셀렉터, 부분 전송(`targetIds`) 지원.
  - `packages/embed/lib/edit-store/effects.ts` 및 `packages/embed/embed/inspector-panel/use-panel-actions.ts`: `collectKeepMoveIds`, `sendRekeys`, `revertTextPreview`, `textRequest.clearState`, `verification.prepare/rememberSent`, 전송 후 편집 패널 닫기(`setSelectedId(null)`)의 `targetIds` 기준 정합화.
  - `packages/embed/components/QueueItemRow.tsx`, `BatchQueue.tsx`, `EditPanel.tsx`, `packages/embed/embed/InspectorPanel.tsx`, `packages/embed/lib/ui-terms.ts`: 체크박스, 전체 선택/해제 토글, `선택한 N건 전송`(`선택한 N건 적용`), `이 항목만 전송`, 비활성화 사유 표시.
  - `packages/embed` 단위 테스트 신규/갱신 및 기존 버튼 라벨(`초안 모두 전송`)을 참조하는 단위·E2E 테스트 동기화.
- **Out-of-scope**:
  - `packages/shared` 스키마 변경, `packages/daemon` 및 `packages/mcp-server` API·엔드포인트 변경(`POST /changes`, `POST /runs`는 이미 임의 부분 배열을 수용).
  - `agy` Headless CLI 어댑터 추가.
  - 전송 완료된 `pending` 항목에 체크박스 제공(D-06).
  - 다중 탭/페이지 간 교차 초안 묶음 전송, 그룹 단위 공통 지시문 추가.

## 3. 영향 시스템 · 모듈 · 데이터
| 모듈 / 파일 | 검증된 위치 (`path:line`) | 변경 내용 |
| :--- | :--- | :--- |
| `packages/embed/lib/edit-store/types.ts` | `:46-119`, `:148-167`, `:216-267` | `EditState`에 초안 선택 상태 필드 추가(`INITIAL_EDIT_STATE` 포함), `EditAction`에 선택 토글·전체 선택/해제 액션 추가 |
| `packages/embed/lib/edit-store/selectors.ts` | `:36-39`, `:44-70`, `:72-78`, `:103` | 선택 가능·선행 `dom_move` 차단 사유, 선택된 전송 대상(`selectSelectedSendable`), 단건·요소 파생 묶음(`selectItemWithDerivedDrafts`), 전체 선택 상태 셀렉터 추가 |
| `packages/embed/lib/edit-store/state-items.ts` | `:35-36`, `:53-84`, `:110-143` | 기존 `isDerivedDraftOf` 재사용(변경 없음 또는 보조 export) |
| `packages/embed/lib/edit-store/reducer.ts` | `:460-482`, `:484-740` (`draft/add` `:486-497`, `draft/resetTab` `:512-517`, `send/success` `:519-521`, `tab/removed` `:606-611`, `tab/navigated` `:613-617`, `item/remove` `:632-635`, `domMove/historyUpdated` `:713-736`) | 선택 상태 전이 및 항목 생성·전송 성공·삭제·리셋·탭 제거/이동·`dom_move` Undo/Redo 시 선택 상태 정합성 유지 |
| `packages/embed/lib/edit-store/batch.ts` | `:71-112` | `sendDrafts` 시그니처 유지(전달된 부분 배열 전송 검증) |
| `packages/embed/lib/edit-store/effects.ts` | `:36`, `:107-125`, `:127-149`, `:302-322` | `sendPending(tabId?, targetIds?)` 확장, `collectKeepMoveIds`·`sendRekeys`의 부분 전송 정합성 보장 |
| `packages/embed/lib/edit-store/store-context.ts` | `:27` | `sendPending` 확장 및 선택 액션 메서드 타입 노출 |
| `packages/embed/lib/edit-store/provider.tsx` | `:331-332` | 컨텍스트에 `sendPending(tabId?, targetIds?)` 및 선택 토글/전체 선택 액션 연결 |
| `packages/embed/embed/inspector-panel/use-panel-actions.ts` | `:334-374` | `handleSend(targetIds?: readonly string[])` 확장, `verification.prepare/rememberSent`·`revertTextPreview`·`textRequest.clearState`의 `targetIds` 정합화 및 전송 완료 후 패널 닫기(`setSelectedId(null)`) |
| `packages/embed/embed/InspectorPanel.tsx` | `:107-115`, `:600`, `:626`, `:629-681`, `:684-715` | 안내 문구·`<EditPanel>`(`이 항목만 전송`, 요소+파생 초안 전송)·`<BatchQueue>`(체크박스 상태·전체 선택·선택 전송·행 단건 전송) 연결 |
| `packages/embed/lib/ui-terms.ts` | `:1-14` (`sendAll` `:11`) | `sendSingle: '이 항목만 전송'`, 선택 전송 라벨 헬퍼 또는 용어 추가 |
| `packages/embed/components/QueueItemRow.tsx` | `:16-43`, `:148-156`, `:303-315`, `:344-398` | `draft` 행 체크박스, `이 항목만 전송` 버튼, 비활성화 및 사유 안내 추가 |
| `packages/embed/components/BatchQueue.tsx` | `:19-52`, `:82-92`, `:97-138`, `:157-184` | 헤더 전체 선택/해제 토글, `선택한 N건 전송`(Headless 확장 시 `선택한 N건 적용`), 행별 선택/단건 전송 props 전달 |
| `packages/embed/components/EditPanel.tsx` | `:50-85`, `:97`, `:126-132`, `:134-174`, `:337-360` | 하단 전송 버튼 기본 라벨 `이 항목만 전송`, 현재 요소+파생 초안 기준 전송 가능/차단 사유 판정 |
| 참조 전용(수정 없음) | `packages/shared/src/schemas/dom-move.ts:20-52`, `packages/daemon/src/routes/runs.ts:26-61`, `packages/embed/lib/agent-run/use-agent-run.ts:35,134-152`, `packages/embed/lib/overlay/dom-move-history.ts:65,302-316`, `packages/embed/scripts/build-embed.mjs:19` | `domMove.parentSelector` 스키마, 데몬 실행 경로, Headless 실행 ID 전달, 768KiB 번들 상한 확인 |
| 기존 테스트(라벨·시그니처 동기화) | `packages/embed/components/EditPanel.test.tsx:60,134,154,188,412,451`, `packages/embed/components/BatchQueue.test.tsx:86,108,137`, `packages/embed/embed/InspectorPanel.test.tsx:97`, `packages/embed/embed/testing/state-panel.tsx:289-294`, `e2e/support/ui.ts:119`, `e2e/support/inspector.ts:472,479`, `e2e/tests/ui/applied-verification.spec.ts:36`, `e2e/tests/ui/panel-keyboard.spec.ts:17` | 버튼 라벨 변경(`초안 모두 전송` → `선택한 N건 전송` / `이 항목만 전송`) 반영 |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (`draft` 선택 상태 및 기본 체크 — D-04, D-06)**:
  - `edit-store`는 활성 탭의 `draft` 항목(`status === 'draft' && hiddenByUndo !== true`)에 대해 선택 여부를 관리한다.
  - 새로 생성되는 `draft`(`draft/add`)는 기본 선택(체크) 상태로 등록한다.
  - 선택 상태는 `item.previewEnabled`(미리보기 On/Off 토글)와 완전히 독립이며, 미리보기 토글은 선택 상태를 변경하지 않고 선택 토글도 미리보기 상태를 변경하지 않는다.
  - 전송 완료(`pending`·`claimed`·`applied`·`skipped`)된 항목에는 체크박스를 표시하지 않는다.
- **FR-2 (전송 불가 `draft` 비활성화 및 사유 표시 — D-05)**:
  - `selectSendBlockReason(item) !== null`인 `draft`(변경 없음·메모 단독·`rawCss` 거부·미확정 `textPhrase`·`instanceCount >= 2 && !instanceConfirmed` 등)는 전송 불가 상태로 판정한다.
  - 전송 불가 `draft`는 행 체크박스를 미체크·비활성화(`disabled`)하고, 행 `이 항목만 전송` 버튼도 비활성화하며, 사용자에게 차단 사유(`title`/보조 텍스트·`aria-describedby`)를 표시한다.
  - 해당 `draft`가 수정되어 전송 가능 상태로 바뀌면(예: `instanceConfirmed` 체크, `textPhrase` 확정, 유효 변경 추가) 사용자가 명시적으로 해제하지 않은 한 다시 선택 가능(기본 체크 복원 또는 선택 가능 전환) 상태가 된다.
- **FR-3 (같은 부모 연속 `dom_move` 순서 의존성 차단 — D-08)**:
  - 같은 탭 내에서 동일한 `domMove.parentSelector`를 가진 보이는 `dom_move` `draft`들이 순서대로 존재할 때, 선행 `dom_move` 초안이 미선택(또는 전송 불가) 상태이면 후속 `dom_move` 초안은 선택 및 단건 전송을 차단한다.
  - 선행 `dom_move` 초안을 선택 해제하면 같은 `parentSelector`의 후속 `dom_move` 초안도 함께 자동 해제(연쇄 해제)되어 미선택 선행 없이 후속만 체크된 상태가 발생하지 않도록 보장한다.
  - 차단된 후속 `dom_move` 초안에는 `같은 위치의 앞선 순서 변경을 먼저 선택해야 합니다`와 같은 명확한 차단 사유를 표시하고 체크박스·단건 전송 버튼을 비활성화한다.
  - 서로 다른 `domMove.parentSelector`를 가진 `dom_move` 초안이나 비-`dom_move` 초안은 독립적으로 선택·전송할 수 있다.
- **FR-4 (`BatchQueue` 헤더 전체 선택/해제 및 선택 전송 — D-02, D-04, D-06)**:
  - `BatchQueue` 헤더에 활성 탭의 전송 가능한 `draft`를 대상으로 하는 전체 선택/해제 토글(체크박스 또는 토글 컨트롤, 일부 선택 시 `indeterminate` 또는 명확한 상태 표시)을 제공한다.
  - 전체 선택 실행 시 활성 탭의 전송 가능한 `draft` 전부를 체크(연속 `dom_move` 포함)하고, 전체 해제 실행 시 활성 탭의 `draft` 선택을 전부 해제한다.
  - `BatchQueue` 헤더 전송 버튼 라벨은 기본 모드에서 `선택한 ${count}건 전송`(Headless 모드 `sendLabel` 확장 시 `선택한 ${count}건 적용`, `count === 0`이고 `includePendingInSend`로 `pending`만 전송 가능할 때는 기존 `적용` 유지)으로 표시한다.
  - 선택된 전송 가능 `draft`가 0건이고 `hasPending`도 거짓이면 헤더 전송 버튼을 비활성화한다.
- **FR-5 (`QueueItemRow` 행별 체크박스 및 단건 전송 — D-01, D-07)**:
  - `QueueItemRow`는 `item.status === 'draft'`인 행에 체크박스와 `이 항목만 전송` 단건 전송 버튼을 렌더링한다.
  - 행별 `이 항목만 전송` 클릭 시 파생 초안과 무관하게 **해당 1행(`item.changeId`)만** `targetIds: [item.changeId]`로 전송한다.
  - `sending === true` 또는 차단 사유가 존재할 때(전송 불가 또는 선행 `dom_move` 미선택 차단) 체크박스와 `이 항목만 전송` 버튼을 비활성화한다.
- **FR-6 (`EditPanel` 하단 `이 항목만 전송` 및 파생 초안 동반 전송 — D-02, D-07)**:
  - `EditPanel` 하단 전송 버튼의 기본 라벨을 `이 항목만 전송`으로 변경한다.
  - `EditPanel`에서 `이 항목만 전송` 클릭 시 현재 편집 중인 `item`과 같은 탭에서 `isDerivedDraftOf(candidate, item.changeId)`를 만족하는 보이는 `draft`(글자 변경·`:hover`/`:focus`/`:active` 상태 파생 초안)를 함께 수집해 `targetIds`로 전송한다.
  - 전송 대상 집합(본체 또는 파생 초안) 중 전송 불가 사유가 있거나(예: 미확정 `textPhrase`, 본체 `selectSendBlockReason !== null`), 본체와 전송 가능 파생 초안이 모두 없으면 전송을 차단하고 사유를 표시한다. (단, 본체가 `dom_move`가 아닌 일반 초안이고 파생 초안 중 전송 가능한 항목이 있으면 본체+전송 가능 파생을 묶어 보내며, 미확정 `textPhrase`가 본체나 파생에 있으면 기존과 동일하게 `UNCONFIRMED_TEXT_BLOCK_REASON`으로 차단한다.)
- **FR-7 (`edit-store` 부분 전송 및 `effects.ts` 정합화 — D-03, 인계 지시)**:
  - `sendPending(tabId?: number, targetIds?: readonly string[])`은 `targetIds`가 주어지면 `selectSendable(current, tabId)` 중 `targetIdSet.has(item.changeId)`에 해당하는 항목만 `sendDrafts`로 전송한다. `targetIds`가 생략되면 기존과 동일하게 `selectSendable(current, tabId)` 전체(또는 선택 전송 경로에서 명시 전달)를 전송한다.
  - `effects.ts`의 `collectKeepMoveIds(state, tabId, sentFromIds)`는 `sentFromIds`에 포함되지 않은 같은 탭의 미전송 `dom_move` `draft` ID를 모두 보존하여 `DOM_MOVE_CLEAR_HISTORY`의 `keepMoveIds`로 전달한다.
  - `effects.ts`의 `sendRekeys(state, pairs)`는 실제 전송 성공한 `pairs`에 대해서만 `PREVIEW_REKEY` 및 `DOM_MOVE_CLEAR_HISTORY`를 발송하며, 미전송 `draft`의 페이지 미리보기는 유지한다.
- **FR-8 (`use-panel-actions.ts` 부분 전송 정합화 및 패널 닫기 — D-03, D-09, 인계 지시)**:
  - `handleSend(targetIds?: readonly string[])`은 실제 전송 대상 집합(`targets`)만 대상으로 `verification.prepare(targets)`를 호출하고 `store.sendPending(EMBED_TAB_ID, targetIds)`를 실행한다.
  - 전송 성공(`ok` 또는 `partial`) 시 `verification.rememberSent(prepared, result.pairs)`로 실제 전송된 쌍만 기록한다.
  - `revertTextPreview(document, 'original')` 및 `textRequest.clearState()`는 현재 열린 편집 초안(`selectedDraft`) 또는 현재 텍스트 미리보기 대상 초안이 실제 전송된 `result.pairs`에 포함된 경우에만 호출한다. 미선택 상태로 남은 초안의 페이지 미리보기는 되돌리지 않는다.
  - 전송 완료(`ok` 또는 `partial`) 직후 기존처럼 결과 알림(`setNotice`)을 표시하고, `setSelectedId(null)`(및 편집 선택 해제)로 편집 패널을 닫는다(D-09).
- **FR-9 (미선택 초안 보존 — D-03)**:
  - 부분·단건 전송 완료 후 `result.pairs`에 포함되지 않은 `draft`는 `edit-store`에서 `status: 'draft'`, 기존 `previewEnabled`, 선택 상태(체크 여부), 페이지 내 미리보기 스타일/DOM 상태를 그대로 유지한다.
- **FR-10 (Headless 모드 연동 호환 — D-06)**:
  - `BatchQueue`가 `includePendingInSend` / Headless 적용 모드에서 선택 전송을 실행할 때, 체크된 `draft`만 서버로 전송하고 반환된 `serverId`(및 `includePendingInSend` 경로의 기존 활성 탭 `pending` 정책 유지 시 명시된 범위)를 에이전트 실행 대상으로 전달한다. 단, `draft`를 선택 전송한 경우 방금 전송된 항목 ID만 에이전트 실행 대상으로 전달할 수 있도록 `sendPending` 결과 `pairs`의 `toId`를 보존한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (번들 크기 상한)**: `packages/embed/scripts/build-embed.mjs:19`의 번들 상한 `768KiB`를 초과하지 않는다(`pnpm --filter @csspicker/embed build` 통과).
- **NFR-2 (패키지 경계 및 런타임 제약)**: `packages/embed`는 Node 내장 모듈을 import하지 않으며, `packages/shared`·`packages/daemon`·`packages/mcp-server` 파일은 일절 수정하지 않는다.
- **NFR-3 (불변식 및 동시성 안전)**: 전송 in-flight 동안 `selectMoveEditLocked(state)`가 `true`를 유지해 중복 전송, `dom_move` Undo/Redo, 삭제, Reset, 선택 토글 경쟁을 차단한다.
- **NFR-4 (접근성·키보드 조작)**: 체크박스·전체 선택 토글·단건 전송 버튼은 모두 고유 `aria-label`과 키보드 포커스/조작(`Space`/`Enter`)을 지원하며, 비활성화 사유는 `title` 및 보조 텍스트로 스크린 리더·마우스 사용자 모두에게 전달한다.
- **NFR-5 (코드 규약·인코딩)**: 모든 변경 파일은 UTF-8(No BOM)·순수 LF·2-space 들여쓰기, named export, `import type`(`verbatimModuleSyntax`), `as const` 유니언(`erasableSyntaxOnly`)을 준수한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 외부 공개 계약 — **확정 (변경 없음)**
- `packages/shared`: `POST /changes` 요청/응답 스키마, `domMove` 스키마(`domMove.parentSelector`), `POST /runs` 스키마 변경 없음.
- `packages/daemon`, `packages/mcp-server`: 엔드포인트·페이로드·큐 저장 구조 변경 없음.

### 6.2 내부 `packages/embed` 스토어 상태·액션·셀렉터 — **확정**
- **`EditState` (`packages/embed/lib/edit-store/types.ts`)**:
  - `readonly unselectedDraftIds: readonly string[];` (초기값 `[]` — 새 `draft`가 자동으로 기본 체크 상태가 되고, `draft/add`마다 ID를 추가할 필요 없이 명시적으로 해제한 `changeId`만 기록; 항목 삭제·전송 성공·탭 제거/이동·리셋 시 해당 ID를 정리).
  - *설계 근거*: 화이트리스트(`selectedDraftIds`) 대신 블랙리스트(`unselectedDraftIds`)를 사용하면 외부/복원 경로로 `draft`가 추가되어도 D-04(기본 체크) 불변식이 깨지지 않으며, `INITIAL_EDIT_STATE` 호환성과 테스트 픽스처 호환성이 유지된다.
- **`EditAction` (`packages/embed/lib/edit-store/types.ts`)**:
  - `{ readonly type: 'draft/toggleSelect'; readonly changeId: string; readonly selected: boolean }`
  - `{ readonly type: 'draft/selectAll'; readonly tabId: number; readonly selected: boolean }`
- **셀렉터 (`packages/embed/lib/edit-store/selectors.ts`)**:
  - `selectDomMoveOrderBlockReason(state: EditState, item: EditItem, mode: 'selection' | 'single'): string | null`
    - `item.kind !== 'dom_move'` 또는 `item.domMove === undefined`이면 `null`.
    - 같은 `tabId`의 보이는 `draft` 목록(`selectDraftsOfTab`)에서 `item`보다 앞선 항목 중 `entry.kind === 'dom_move' && entry.domMove?.parentSelector === item.domMove.parentSelector`인 선행 `dom_move`가 하나라도 존재하고:
      - `mode === 'single'`: 선행 `dom_move`가 남아 있으면 단건 전송 차단(`'같은 위치의 앞선 순서 변경을 먼저 전송해야 합니다'`).
      - `mode === 'selection'`: 선행 `dom_move`가 전송 불가이거나 `unselectedDraftIds`에 포함되어 있으면 선택 차단(`'같은 위치의 앞선 순서 변경을 먼저 선택해야 합니다'`).
  - `selectDraftCheckBlockReason(state: EditState, item: EditItem): string | null`: `selectSendBlockReason(item) ?? selectDomMoveOrderBlockReason(state, item, 'selection')`.
  - `selectSingleSendBlockReason(state: EditState, item: EditItem): string | null`: `selectSendBlockReason(item) ?? selectDomMoveOrderBlockReason(state, item, 'single')`.
  - `isDraftSelected(state: EditState, item: EditItem): boolean`: `selectDraftCheckBlockReason(state, item) === null && !state.unselectedDraftIds.includes(item.changeId)`.
  - `selectSelectedSendable(state: EditState, tabId?: number): EditItem[]`: `selectSendable(state, tabId)` 중 `isDraftSelected(state, item)`인 항목(순서 유지).
  - `selectItemWithDerivedDrafts(state: EditState, changeId: string): EditItem[]`: 기준 `draft`와 같은 탭의 보이는 `draft` 중 `isDerivedDraftOf(entry, changeId)`인 파생 초안을 원래 큐 순서대로 반환.
- **`EditStoreContextValue` / `effects.ts` (`store-context.ts`, `provider.tsx`, `effects.ts`)**:
  - `sendPending: (tabId?: number, targetIds?: readonly string[]) => Promise<SendOutcome>`
  - `toggleDraftSelected: (changeId: string, selected: boolean) => void`
  - `selectAllDrafts: (selected: boolean, tabId?: number) => void`

### 6.3 UI 컴포넌트 Props — **확정**
- **`QueueItemRowProps` (`packages/embed/components/QueueItemRow.tsx`)**:
  - `readonly selected?: boolean;`
  - `readonly selectDisabled?: boolean;`
  - `readonly selectBlockReason?: string | null;`
  - `readonly onToggleSelect?: (changeId: string, selected: boolean) => void;`
  - `readonly onSendSingle?: (changeId: string) => void;`
  - `readonly singleSendDisabled?: boolean;`
  - `readonly singleSendBlockReason?: string | null;`
- **`BatchQueueProps` (`packages/embed/components/BatchQueue.tsx`)**:
  - `readonly unselectedDraftIds?: readonly string[];`
  - `readonly onToggleSelect?: (changeId: string, selected: boolean) => void;`
  - `readonly onToggleSelectAll?: (selected: boolean) => void;`
  - `readonly onSendSingle?: (changeId: string) => void;`
  - `readonly onSend: () => void;` (기존 시그니처 유지 — 호출부에서 선택된 IDs 전송 연결)
- **`EditPanelProps` (`packages/embed/components/EditPanel.tsx`)**:
  - 기존 `sendLabel` 기본값을 `UI_TERMS.sendSingle`(`'이 항목만 전송'`)으로 변경.
  - `readonly derivedDraftCount?: number;` (선택적 안내용) / `readonly sendBlockReasonOverride?: string | null;` (파생 초안 포함 차단 사유 전달 시 사용).
- **`UI_TERMS` (`packages/embed/lib/ui-terms.ts`)**:
  - `sendSingle: '이 항목만 전송'` 추가, `sendSelected(count: number, verb?: string): string` 헬퍼(예: `선택한 ${count}건 전송` / `선택한 ${count}건 적용`) 제공.

## 7. 예외 · 엣지 케이스
- **E-1 (연속 `dom_move` 중 선행 항목 해제 시 연쇄 해제)**: 같은 `parentSelector`에 `M1`, `M2`, `M3`가 모두 체크된 상태에서 `M1`을 체크 해제하면 `draft/toggleSelect` 리듀서가 `M2`, `M3`도 `unselectedDraftIds`에 추가해 연쇄 해제한다. 반대로 `M1`이 해제된 상태에서 `M2` 단건 전송을 시도해도 `selectSingleSendBlockReason`이 차단한다.
- **E-2 (`dom_move` Undo/Redo 후 선택 상태 복원)**: `domMove/historyUpdated`로 `hiddenByUndo`가 토글될 때, 다시 보이는 `draft`로 복원된 `dom_move`가 선행 `dom_move` 미선택 상태 아래에 있으면 셀렉터가 자동으로 미선택/차단 판정한다.
- **E-3 (전송 불가 → 가능 전환)**: 다중 인스턴스 미확인(`instanceCount >= 2 && !instanceConfirmed`)이나 미확정 글자 변경으로 비활성화되어 있던 `draft`가 확정되면, `unselectedDraftIds`에 들어 있지 않으므로 자동으로 체크 가능한 활성 상태(기본 체크)가 된다.
- **E-4 (`EditPanel` 단건 전송 시 파생 초안에 미확정 `textPhrase` 존재)**: 본체 요소 `draft`는 유효하지만 파생 `text_edit` 초안에 미확정 `textPhrase`가 남아 있는 경우, 전송을 차단하고 `UNCONFIRMED_TEXT_BLOCK_REASON` 알림을 표시한다.
- **E-5 (부분 전송 시 현재 열린 `EditPanel`의 `selectedDraft`가 미전송인 경우)**: 대기열에서 다른 항목을 단건 전송하면 `selectedDraft`는 전송되지 않았으므로 `revertTextPreview`로 미전송 초안의 페이지 미리보기를 지우지 않되, D-09에 따라 편집 패널은 닫고(`setSelectedId(null)`) 결과 알림만 표시한다.
- **E-6 (부분 전송 `partial` 결과 — 일부 성공, 일부 실패)**: 서버 응답이 `partial`이면 성공한 `result.pairs`만 `pending`으로 전이·재키잉·`verification.rememberSent`·`unselectedDraftIds` 정리를 수행하고, 실패한 항목은 `draft` 상태와 선택 상태를 유지한다.
- **E-7 (`showAllTabs === true`에서 다른 탭 `draft` 표시)**: 다른 탭의 `draft`가 목록에 보이더라도 `BatchQueue` 헤더의 전체 선택/해제 및 `선택한 N건 전송` 카운트는 `activeTabId`의 `draft`만 대상으로 계산한다(비활성 탭 `draft`는 체크박스/단건 전송 비활성화 또는 활성 탭 기준 유지).
- **E-8 (전송 in-flight 중 조작 시도)**: `state.sending === true`인 동안 헤더 전송, 행 단건 전송, 체크박스 토글, 전체 선택/해제, Reset을 모두 비활성화하고 `sendPending` 재진입을 차단한다.
- **E-9 (Headless 모드에서 `draft` 0건 + `pending` 존재)**: `includePendingInSend === true`이고 체크된 `draft`가 0건이지만 활성 탭에 `pending` 항목이 있으면 헤더 버튼은 기존 `적용` 동작을 유지한다.

## 8. 수용 기준 (AC-n)
- **AC-1 (`draft` 행 체크박스·기본 체크·미리보기 독립 — D-01, D-04, D-06)**:
  - 기준: 새 `draft`는 기본 체크 상태로 `QueueItemRow`에 체크박스와 `이 항목만 전송` 버튼이 표시되며, `pending`·`claimed`·`applied`·`skipped` 행에는 체크박스가 없고, 미리보기 On/Off 토글과 체크 상태가 서로 영향을 주지 않는다.
  - 확인방법: `pnpm --filter @csspicker/embed test` (자동 — `edit-store`·`QueueItemRow.test.tsx` 단위 테스트 통과).
- **AC-2 (전송 불가 `draft` 비활성화 및 사유 표시 — D-05)**:
  - 기준: 변경 없음·다중 인스턴스 미확인·미확정 `textPhrase` 등 `selectSendBlockReason(item) !== null`인 `draft`는 체크박스와 단건 전송 버튼이 비활성화되고 사유가 표시된다.
  - 확인방법: `pnpm --filter @csspicker/embed test` (자동 — `QueueItemRow.test.tsx`·`selectors.test.ts` 단위 테스트 통과).
- **AC-3 (같은 부모 연속 `dom_move` 순서 의존성 차단 — D-08)**:
  - 기준: 같은 `domMove.parentSelector`에 연속 `dom_move` `draft`(`M1`, `M2`)가 있을 때 `M1` 미선택 시 `M2`의 선택·단건 전송이 차단되고 `M1` 해제 시 `M2`가 연쇄 해제되며, 다른 부모의 `dom_move`는 독립 선택·전송된다.
  - 확인방법: `pnpm --filter @csspicker/embed test` (자동 — `edit-store` `selectors`·`reducer` 단위 테스트 통과).
- **AC-4 (`BatchQueue` 헤더 전체 선택/해제 및 `선택한 N건 전송` — D-02, D-04)**:
  - 기준: `BatchQueue` 헤더에 전체 선택/해제 토글과 `선택한 N건 전송`(Headless 시 `선택한 N건 적용`) 버튼이 동작하며, 선택된 N건만 `sendPending(tabId, targetIds)`로 전송된다.
  - 확인방법: `pnpm --filter @csspicker/embed test` (자동 — `BatchQueue.test.tsx`·`InspectorPanel.test.tsx` 단위 테스트 통과).
- **AC-5 (`QueueItemRow` 행별 `이 항목만 전송` 단건 전송 — D-01, D-07)**:
  - 기준: 대기열 행의 `이 항목만 전송` 클릭 시 파생 초안과 무관하게 해당 1행(`item.changeId`)만 전송된다.
  - 확인방법: `pnpm --filter @csspicker/embed test` (자동 — `QueueItemRow.test.tsx`·`InspectorPanel.test.tsx` 단위 테스트 통과).
- **AC-6 (`EditPanel` 하단 `이 항목만 전송` 및 파생 초안 동반 전송 — D-02, D-07)**:
  - 기준: `EditPanel` 하단 버튼 라벨이 `이 항목만 전송`이며, 클릭 시 현재 편집 중인 요소 `draft`와 `isDerivedDraftOf` 파생 초안(글자·`:hover`/`:focus`/`:active`)만 함께 전송되고 다른 요소의 `draft`는 전송되지 않는다.
  - 확인방법: `pnpm --filter @csspicker/embed test` (자동 — `EditPanel.test.tsx`·`InspectorPanel.test.tsx` 단위 테스트 통과).
- **AC-7 (부분 전송 후 미선택 초안·미리보기·`keepMoveIds` 보존 및 패널 닫기 — D-03, D-09)**:
  - 기준: 부분·단건 전송 후 미선택 `draft`는 대기열에 `draft` 상태와 페이지 미리보기를 그대로 유지하고, `effects.ts`의 `collectKeepMoveIds`·`sendRekeys`가 미전송 `dom_move` ID를 보존하며, `use-panel-actions.ts`가 전송 대상만 `verification`·`revertTextPreview` 처리하고 결과 알림 표시 후 편집 패널을 닫는다.
  - 확인방법: `pnpm --filter @csspicker/embed test` (자동 — `effects.test.ts`·`use-panel-actions`·`InspectorPanel.test.tsx` 단위 테스트 통과).
- **AC-8 (타입·번들·린트·포맷 무결성 — NFR-1, NFR-2, NFR-5)**:
  - 기준: `packages/embed` 타입체크, 768KiB 번들 상한 빌드, E2E 타입체크, 린트, 포맷 체크가 모두 에러 0건으로 통과하고 `packages/shared`·`daemon`·`mcp-server` 파일은 변경되지 않는다.
  - 확인방법: `pnpm --filter @csspicker/embed typecheck && pnpm --filter @csspicker/embed build && pnpm typecheck:e2e && pnpm lint && pnpm format:check` (자동 — 모두 종료 코드 0).

## 9. 가정과 리스크
### 9.1 가정
- 데몬 `POST /changes`와 `POST /runs`는 이미 임의 부분 항목 배열을 수용하며 추가 서버 수정이 불필요하다.
- `dom_move` 항목의 큐 배열 순서는 `domMove` 생성/실행 순서와 일치한다(`draft/add` append 순서).

### 9.2 리스크 및 완화
- **리스크 1 (기존 테스트 라벨 의존성)**: `EditPanel.test.tsx`, `BatchQueue.test.tsx`, `InspectorPanel.test.tsx`, `e2e/support/ui.ts`, `e2e/support/inspector.ts`, `e2e/tests/ui/*.spec.ts`가 기존 `초안 모두 전송` 버튼 텍스트에 의존한다. → 완화: 구현 단계에서 영향 테스트를 일괄 동기화하고 `pnpm --filter @csspicker/embed test` 및 `pnpm typecheck:e2e`로 검증한다.
- **리스크 2 (부분 전송 시 `revertTextPreview` 오작동)**: 미전송 초안의 페이지 텍스트 미리보기를 전송 직후 일괄 되돌리면 D-03 위반이 발생한다. → 완화: 실제 전송된 `result.pairs`에 텍스트 미리보기 대상이 포함된 경우에만 `revertTextPreview`·`textRequest.clearState`를 호출하도록 단위 테스트로 고정한다.
- **리스크 3 (번들 크기 증가)**: UI/셀렉터 추가로 `packages/embed` 번들이 768KiB 상한에 근접할 수 있다. → 완화: 외부 의존성 추가 없이 순수 함수·기존 UI 프리미티브를 재사용하고 `pnpm --filter @csspicker/embed build`로 상한 통과를 확인한다.

### 9.3 11범주 인계 대조표 (`intent.md` → `spec.md` / `plan.md`)
| # | 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 원 요구·출처 | `## 배경 · 결정 · 참조` (`- 원 요구:`) | `§1 개요` | `§1 Tier 산정` | 통과 |
| 2 | 문제·제안 결과 | `## 문제`, `## 제안 결과` | `§1 개요`, `§4 FR-1~FR-10` | `§2 실행 순서` | 통과 |
| 3 | 확정 결정 (`D-01`~`D-09`) | `## 배경 · 결정 · 참조` (`D-01`~`D-09`) | `§4 FR-1~FR-10`, `§6`, `§7` | `§2 Step 1~5`, `§3` | 통과 |
| 4 | 폐기 대안·근거 | `## 배경 · 결정 · 참조` (`D-01`~`D-09` 폐기 대안) | `§2 Out-of-scope`, `§4`, `§6.2` | `§5 리스크 · 파급` | 통과 |
| 5 | 영향 사용자·시스템 | `## 영향 사용자 및 시스템` | `§2`, `§3 영향 시스템·모듈·데이터` | `§1`, `§5` | 통과 |
| 6 | 제약 조건 | `## 제약` | `§2`, `§5 NFR-1~NFR-5`, `§6.1` | `§4 검증 계획` | 통과 |
| 7 | 코드 참조 (`path:line`) | `## 배경 · 결정 · 참조` (`- 참조:`) | `§3` (±0행 검증 앵커 반영) | `§2 Step 1~5`, `§5` | 통과 |
| 8 | 범위 밖·전제 | `## 배경 · 결정 · 참조` (`- 범위 밖·전제:`) | `§2 Out-of-scope`, `§6.1`, `§9.1` | `§1`, `§5` | 통과 |
| 9 | 환경·재현 | `## 배경 · 결정 · 참조` (`- 환경·재현:`) | `§5 NFR-1`, `§8 AC-8` (신규 UX 기능 해당 없음 명시) | `§4 검증 계획` | 통과 |
| 10 | 인계 지시 | `## 배경 · 결정 · 참조` (`- 인계 지시:`) | `§4 FR-7`, `§4 FR-8`, `§7 E-5`, `§8 AC-7` | `§2 Step 2` | 통과 |
| 11 | 태스크·미해결 질문 | `## 작업 (T-01~T-04)`, `## 미해결 질문` | `§10 미해결 질문` (`- 없음`) | `§3 Intent 태스크 매핑` | 통과 |

- **모의 독해 판정**: 새 세션 독자가 `intent.md` 없이 `spec.md`·`plan.md`만 읽고도 D-01~D-09, `collectKeepMoveIds`·`sendRekeys`·`revertTextPreview`·`verification` 정합화 기준, `dom_move` 순서 차단 규칙, 테스트 동기화 범위까지 누락·모호함 없이 구현 가능하다(통과).

## 10. 미해결 질문 (Open questions)
- 없음
