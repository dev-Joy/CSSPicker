# Spec: SPA 해시/URL 변경 시 dom_move DOM 순서 미원복 보정
- Intent: [INT-20261216-151401](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:19:38+09:00

## 1. 개요
- **배경 및 문제**: SPA 해시/URL 변경(탭 `status==='loading' || url!==undefined`) 시 dom_move 초안·이동 이력은 폐기되지만 페이지 DOM의 이동된 순서는 원복되지 않는다. content의 PREVIEW_CLEAR 핸들러는 `domMoveHistory?.clear()`·`clearPendingMoveResolves()`만 호출하고 `revertAll`을 호출하지 않으며, 원복 경로도 안내도 없어 사용자는 화면에 남은 이동 결과가 큐/이력에 없는 불일치 상태(이후 Undo 불가)를 인지하지 못한다.
- **원 요구**: [IDEA-20261216-100751] SPA 해시/URL 변경 시 dom_move 초안·이동 이력은 폐기되나 DOM 순서는 원복되지 않음 — 원복 또는 안내 표시 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단).
- **확정 해결 방식(사용자 결정, 2026-12-16)**: 이력 폐기 전 `revertAll`로 원복하되 문서에서 분리된(라우터 교체) 노드는 건너뛰고, 건너뛴 항목이 있을 때만 사이드패널에 안내를 표시한다.
- **현 동작과 결정의 차이**: 현 `revertAll`은 첫 undo 실패에서 중단(`dom-move-history.ts` 274-277)하고 되돌리지 못한 moveId 목록을 반환하지 않는다 → 건너뛰고 계속하는 동작이 필요(FR-2).
- **인계 지시(intent)**: `install-content.test.ts:267` 부근에 내비게이션 시 원복/안내 회귀 테스트를 추가한 뒤 구현한다(→ plan §2 Step 1).

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - content PREVIEW_CLEAR 처리 시 이력 폐기 전 DOM 순서 원복(분리 노드 건너뛰기).
  - `revertAll`의 분리 노드 건너뛰기 동작(옵션) 및 건너뛴 건수 반환.
  - 건너뛴 항목이 1건 이상일 때만 사이드패널 안내(기존 HISTORY_UPDATED warning → notice Banner 경로 재사용).
  - 회귀 테스트(install-content·dom-move-history).
- **Out-of-scope**
  - `packages/shared` 계약 변경.
  - 전체 페이지 리로드에서 사라진 DOM의 복원(원복 대상 아님 — 제약).
  - 기존 Reset 경로(DOM_MOVE_CLEAR_HISTORY revert===true)의 첫 실패 중단 동작 변경.
  - INT-20261215-140844 후속 NOTE 중 다른 6건(별도 intent). 출처 intent(done)는 재개하지 않는다.

## 3. 영향 시스템 · 모듈 · 데이터
- **내비게이션 감지·전파**
  - `packages/extension/lib/messages/background-router.ts:476-485` onTabUpdated(`status==='loading' || url!==undefined`)→onTabNavigated(476은 JSDoc, 함수 477부터), 리스너 `packages/extension/entrypoints/background.ts:92`.
  - `packages/extension/lib/messages/background-router.ts:396-428` PREVIEW_CLEAR 전송·TAB_NAVIGATED broadcast.
- **content 처리**
  - `packages/extension/lib/messages/install-content.ts:526-541` PREVIEW_CLEAR가 `domMoveHistory?.clear()`·`clearPendingMoveResolves()`만 호출, `revertAll` 미호출(핸들러 실제 526-543, 527 시작: `domMoveController?.disable()` 536, `domMoveHistory?.clear()` 537, `clearPendingMoveResolves()` 538).
  - 기존 revert 경로: `packages/extension/lib/messages/install-content.ts:411-430` DOM_MOVE_CLEAR_HISTORY 핸들러 revert===true면 revertAll(418) 후 warning 담아 HISTORY_UPDATED(419-423).
- **이력 모듈**
  - `revertAll`: `packages/extension/lib/overlay/dom-move-history.ts:63` `revertAll(expectedMoveIds?: readonly string[]): MoveHistoryResetOutcome`, 구현 `:265-286`. 반환 `:44-48` `{ ok; counts; warning? }` — 되돌리지 못한 moveId 목록 미반환. 첫 undo 실패에서 중단(274-277), 이후 두 스택 비움(280-281), 실패 시 `DOM_MOVE_RESET_PARTIAL_WARNING`(`:16-17`).
  - isConnected 검사 `:83-114` `resolveLivePair`(85-86, 99-100): 끊긴 노드 셀렉터 1회 재조회, 실패 시 null → undo가 `DOM_MOVE_DETACHED_WARNING`(`:7-8`) 반환(undo 179-189).
- **store·사이드패널**
  - `packages/extension/lib/edit-store/reducer.ts:305-309` tab/navigated가 draft·카운트 폐기(dispatch `packages/extension/entrypoints/sidepanel/App.tsx:873-886`; TAB_NAVIGATED 수신 `App.tsx:873`, resetSelection 경유 885 dispatch).
  - 안내: `App.tsx:251` `const [notice, setNotice] = useState<string | null>(null)`; HISTORY_UPDATED warning `:773-774` setNotice; 표시 `:1296-1300` `<Banner tone="neutral" role="status">{notice}</Banner>`. 토스트 없음.
- **데이터**: `MoveHistoryResetOutcome`(extension 내부 overlay 타입)에 선택 필드 추가 가능. 메시지 스키마·`packages/shared` 변경 없음.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (내비게이션 시 원복)**: content PREVIEW_CLEAR 처리에서 `domMoveHistory?.clear()`(537) 이전에 `revertAll`을 분리 노드 건너뛰기 모드로 호출해 이동된 DOM 순서를 원복한다. 순서: `domMoveController?.disable()` → revertAll(건너뛰기) → `domMoveHistory?.clear()` → `clearPendingMoveResolves()`.
- **FR-2 (분리 노드 건너뛰기)**: `revertAll`에 건너뛰기 옵션을 추가한다. 옵션 사용 시 개별 undo가 `DOM_MOVE_DETACHED_WARNING`(분리 노드, `resolveLivePair` null)으로 실패하면 해당 항목을 건너뛰고 나머지 항목 원복을 계속한다. 옵션 미사용(기존 Reset 경로 `install-content.ts:418`)은 첫 실패 중단(274-277) 동작을 그대로 유지한다.
- **FR-3 (건너뛴 건수 반환)**: 건너뛰기 모드의 결과(`MoveHistoryResetOutcome`)에 건너뛴 항목 수(선택 필드)를 포함한다. 완료 후 두 스택은 기존처럼 비운다(280-281).
- **FR-4 (조건부 안내)**: 건너뛴 항목이 1건 이상일 때만 content가 DOM_MOVE_HISTORY_UPDATED에 warning(신규 안내 문구 상수)을 담아 보내고, 사이드패널은 기존 `App.tsx:773-774` setNotice → `:1296-1300` Banner로 표시한다. 0건이면 warning을 보내지 않는다.
- **FR-5 (회귀 테스트)**: `install-content.test.ts:267` 부근에 (a) PREVIEW_CLEAR 시 DOM 순서 원복 (b) 분리 노드 포함 시 나머지 원복 + warning 발신 (c) 전부 원복 시 warning 미발신 케이스를, `dom-move-history.test.ts`에 건너뛰기 옵션 단위 테스트를 추가한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (패키지 경계)**: `packages/extension`만 수정, `packages/shared` 계약 변경 없음(AGENTS.md §4-1). 메시지 타입 추가가 필요하면 extension 내부 메시지 계층에서 처리한다.
- **NFR-2 (TS 제약)**: `enum` 금지·`as const` 유니언, `import type`, 상대 경로 import 규칙 준수(AGENTS.md §4-3), 단위 테스트 대상 옆 배치.
- **NFR-3 (무해성)**: content 스크립트·DOM이 이미 사라진 경우(전체 페이지 로드) 원복 시도는 예외 없이 무동작이어야 한다.
- **NFR-4 (환경)**: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`).

## 6. 인터페이스 · 데이터 스키마
- **확정**: `revertAll` 기존 호출(`revertAll(expectedMoveIds?)`) 의미·기본 동작 불변. HISTORY_UPDATED 메시지는 기존 `warning?` 필드 재사용(스키마 변경 없음).
- **초안**
  - `revertAll(expectedMoveIds?: readonly string[], options?: { skipDetached?: boolean })` 형태의 선택 옵션(구체 시그니처는 구현 설계에서 확정, 기존 호출부 무변경).
  - `MoveHistoryResetOutcome`에 `skipped?: number` 선택 필드.
  - 안내 문구 상수 `DOM_MOVE_NAV_REVERT_SKIPPED_WARNING`(`dom-move-history.ts:7-8`·`:16-17` 기존 warning 상수와 같은 위치·형식).
- **용어**: "분리 노드" = 문서에서 끊겨(`isConnected` false) 셀렉터 재조회로도 찾지 못한 노드(라우터 교체). 기각 접근: 원복 없이 안내만 표시(D-01 대안 중 사용자 결정으로 폐기).

## 7. 예외 · 엣지 케이스
- **E-1 (전체 리로드)**: `status==='loading'` 풀 페이지 로드면 DOM 자체가 사라져 원복 불요 — content가 살아있지 않으면 무동작(NFR-3).
- **E-2 (일부 분리)**: 라우터가 일부 컨테이너만 교체 → 연결된 항목만 원복, 분리 항목은 건너뛰고 안내 1회.
- **E-3 (전부 분리)**: 모든 항목 분리 → 원복 0건, 건너뜀 n건, 안내 표시.
- **E-4 (이력 없음)**: 이력 0건 → revertAll 무동작, 안내 없음.
- **E-5 (해석 대기 중 이동)**: pendingMoveResolves에 남은 이동은 원복 후 `clearPendingMoveResolves()`로 기존대로 폐기.
- **E-6 (Reset 경로)**: DOM_MOVE_CLEAR_HISTORY revert===true는 기존 첫 실패 중단 동작 유지(`install-content.test.ts:960`).

## 8. 수용 기준 (AC-n)
- **AC-1**: 이동 이력이 있는 상태에서 PREVIEW_CLEAR를 받으면 이동된 DOM 순서가 원래대로 원복되고 이력이 비워진다(`install-content.test.ts` 신규 케이스).
- **AC-2**: 분리 노드 1건 + 연결 노드 1건 상태에서 PREVIEW_CLEAR를 받으면 연결 노드는 원복되고, warning이 담긴 DOM_MOVE_HISTORY_UPDATED가 1회 발신된다.
- **AC-3**: 모든 항목이 원복되면 warning이 담긴 HISTORY_UPDATED는 발신되지 않는다.
- **AC-4**: `revertAll` 건너뛰기 옵션 단위 테스트 — 분리 항목 이후 항목도 원복되고 `skipped` 건수가 반환되며, 건너뛰기 모드에서도 비분리 실패는 중단된다. 옵션 미사용 시 첫 실패 중단이 유지된다(`dom-move-history.test.ts`).
- **AC-5**: 기존 `install-content.test.ts:267`('clears every preview rule… on PREVIEW_CLEAR (NFR-05)')·`:960`('reverts DOM order on CLEAR_HISTORY with revert: true (Reset)')·`reducer.test.ts:243`('removes only drafts on tab/navigated…')·`App.test.tsx:351`('…background tab navigation (E-07)')을 포함해 `pnpm --filter @csspicker/extension test`가 통과한다.
- **AC-6**: `pnpm --filter @csspicker/extension typecheck` 통과, `packages/shared` diff 0건.

## 9. 가정과 리스크
- **결정 기록**
  - D-01(intent): INBOX 승격 1건 = 1 intent, 원복 vs 안내는 미해결 질문으로 남김 — 근거: 원 요구가 두 대안 병기 / 폐기 대안: 추측으로 원복 확정.
  - 사용자 결정(2026-12-16, intent 미해결 질문 `[x]`): revertAll 원복 + 분리 노드 건너뛰기 + 건너뛴 경우만 안내.
- **가정**
  - A-1: 건너뛰기 대상은 undo가 `DOM_MOVE_DETACHED_WARNING`(분리 노드, `resolveLivePair` null)을 반환한 항목으로 한정한다. 그 외 실패 사유는 건너뛰기 모드에서도 기존처럼 중단하고 `DOM_MOVE_RESET_PARTIAL_WARNING`을 반환한다(원인 불명 실패 시 추가 DOM 조작 회피). (사용자 확정 2026-12-16)
  - A-2: 안내는 기존 HISTORY_UPDATED warning → notice Banner 경로를 재사용하고 신규 메시지 타입은 추가하지 않는다.
  - A-3: 안내 대상 탭은 content가 보내는 HISTORY_UPDATED의 기존 tabId 처리 경로를 따른다.
- **리스크(런타임 미확인)**
  - R-1: 내비게이션 시점(status 'loading')에 content 스크립트·DOM이 살아있는지는 런타임 동작으로 미확인(풀 페이지 로드면 DOM 자체가 사라져 원복 불요, SPA/hash면 유효).
  - R-2: TAB_NAVIGATED 수신(`App.tsx:873`) → resetSelection(885) 처리와 HISTORY_UPDATED warning 도착 순서에 따라 notice가 덮이거나 지워질 수 있음 — 미확인, 테스트로 순서 고정 필요.
  - R-3: SPA 라우터가 원복 직후 재렌더하면 원복 효과가 무의미할 수 있음(사용자 결정 범위 내 허용).
- **참고(드리프트 아님)**: intent `install-content.ts:526-541`은 재실존 일치로 보고되었으며, 핸들러 실제 범위는 526-543(527 시작)이다. `background-router.ts:476`은 JSDoc, 함수 477부터.
- **11범주 인계 대조표**

| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` IDEA-20261216-100751 | §1 원 요구 | §2 Step 1 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-1~4·§8 AC-1~3 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(extension 한정·리로드 구분) | §5 NFR-1·3·§7 E-1 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` + 미해결 질문 `[x]` | §9 결정 기록 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01: … 폐기 대안`, 안내만 표시 기각 | §6 용어·§7 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-4·§9 R-1 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(전부 `[x]`)·`## 제약` | §9 가정·리스크·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 기록 |

- **모의 독해 판정**: 통과 — 새 세션이 spec §1 현 동작 차이·§4 FR·plan §2 Step만으로 revertAll 건너뛰기 옵션 → PREVIEW_CLEAR 원복 → 조건부 안내 순서로 구현·검증할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
