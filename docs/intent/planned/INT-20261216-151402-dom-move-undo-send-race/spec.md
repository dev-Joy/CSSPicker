# Spec: dom_move Undo 직후 Send 경합으로 되돌린 이동 전송 방지
- Intent: [INT-20261216-151402](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:14:02+09:00

## 1. 개요
- **배경 및 문제**: 사이드패널 Undo는 content에 DOM_MOVE_UNDO를 fire-and-forget으로 보내고 store는 즉시 바뀌지 않는다. content 응답(DOM_MOVE_HISTORY_UPDATED) 도착 시에야 초안에 `hiddenByUndo: true`가 설정된다. 따라서 Undo 직후 1 메시지 왕복 내에 Send하면 되돌린 이동이 전송 대상에 포함되고, 전송 시점의 Undo 상태 재확인도 없다. 사용자가 취소한 이동이 에이전트 큐에 들어가 소스에 반영될 수 있다.
- **원 요구**: [IDEA-20261216-100752] Undo 직후 1 메시지 왕복 내 Send 시 되돌린 이동이 전송될 수 있는 경합 — 전송 시점 Undo 상태 재확인 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단).
- **해결 방향(D-01)**: "전송 시점 Undo 상태 재확인"을 출발점으로, store에 Undo/Redo 응답 대기 상태를 두고 대기 중에는 Send를 차단·재확인한다(구체 기법 본 spec §4·§6에서 확정).
- **목표**: Undo 직후 즉시 Send해도 되돌린 이동은 전송되지 않는다.
- **인계 지시(intent)**: Undo 요청 중(응답 대기) Send 경합 회귀 테스트 추가 후 구현(→ plan §2 Step 1).

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - store에 탭별 Undo/Redo 응답 대기 상태 추가, 요청 시 설정·응답/내비게이션/안전 타임아웃 시 해제.
  - 대기 중 Send 차단(전송 불가 사유 표시) 및 `sendPending` 진입 시 대기 상태 재확인.
  - 경합 회귀 테스트.
- **Out-of-scope**
  - `packages/shared` 계약 변경, content 메시지 스키마 변경.
  - 전송 잠금 boolean 조기 해제(INT-20261216-151400) — 같은 sendPending 경로를 다루나 별도 intent. 다른 후속 NOTE도 별도.
  - Undo/Redo 50 FIFO·`hiddenByUndo` 표시 의미 변경.

## 3. 영향 시스템 · 모듈 · 데이터
- **사이드패널**
  - `packages/extension/entrypoints/sidepanel/App.tsx:903-916` sendDomMoveUndo는 DOM_MOVE_UNDO fire-and-forget, store 즉시 변경 없음. `sendDomMoveUndo`/`Redo` `App.tsx:903`/`918`은 selectMoveEditLocked만 확인, fire-and-forget.
- **content**
  - `packages/extension/lib/messages/install-content.ts:363-376` content 처리 후 DOM_MOVE_HISTORY_UPDATED(revertedMoveId).
  - 메시지 `packages/extension/lib/messages/types.ts:46` DOM_MOVE_UNDO, `:51` DOM_MOVE_HISTORY_UPDATED.
- **store**
  - `EditState` `packages/extension/lib/edit-store/types.ts:82-91` 필드 items, activeTabId, showAllTabs, moveMode, moveHistoryByTab, sending — Undo 응답 대기 상태 없음.
  - 액션 `types.ts:158` `'domMove/historyUpdated'`.
  - `packages/extension/lib/edit-store/reducer.ts:352-360` 응답 시 `hiddenByUndo: true`.
  - `packages/extension/lib/edit-store/effects.ts:271`·`packages/extension/lib/edit-store/selectors.ts:22-25,32` sendPending은 selectSendable로 수집, hiddenByUndo만 제외.
  - `selectSendable` `packages/extension/lib/edit-store/selectors.ts:52-58`, selectDraftsOfTab·selectSendBlockReason(hiddenByUndo 검사 32-34) 사용.
- **데이터**: `EditState`에 store 내부 필드 1개 추가(영속·메시지 스키마 변경 없음).

## 4. 기능 요구사항 (FR-n)
- **FR-1 (대기 상태 설정)**: 사이드패널이 DOM_MOVE_UNDO/REDO를 보낼 때(`App.tsx:903`/`918`) 해당 탭의 Undo/Redo 응답 대기 상태를 store에 설정하는 액션을 dispatch한다.
- **FR-2 (대기 상태 해제)**: 대기 상태는 (a) 같은 탭의 `domMove/historyUpdated`(`types.ts:158`) 처리 시 (b) 해당 탭 `tab/navigated` 시 (c) 안전 타임아웃 경과 시 해제한다(§9 A-1).
- **FR-3 (Send 차단)**: 대기 상태가 설정된 탭이 전송 범위에 포함되면 `selectSendBlockReason`이 Undo 응답 대기 사유를 반환해 Send 진입점이 비활성/차단된다.
- **FR-4 (전송 시점 재확인)**: `sendPending` 진입 시 최신 state의 대기 상태를 재확인해, 전송 범위에 대기 중 탭이 있으면 전송하지 않고 "전송 0건" 결과로 반환한다(버튼 비활성 반영 전 클릭 대비).
- **FR-5 (회귀 테스트)**: Undo 요청 직후(응답 전) `sendPending` 호출 시 해당 이동이 전송되지 않고, 응답(`domMove/historyUpdated`) 반영 후에는 `hiddenByUndo` 제외 규칙대로 전송되는 시나리오를 `dom-move.test.ts`·`reducer.test.ts`에 추가한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (패키지 경계)**: `packages/extension`만 수정, `packages/shared` 계약 변경 없음(AGENTS.md §4-1).
- **NFR-2 (TS 제약)**: 액션 타입은 기존 유니언에 `as const` 스타일로 추가, `enum` 금지, `import type`(AGENTS.md §4-3).
- **NFR-3 (의미 유지)**: 기존 Undo/Redo(50 FIFO)·`hiddenByUndo` 표시 의미, `selectMoveEditLocked` 잠금 의미 유지.
- **NFR-4 (가용성)**: 응답 유실 시에도 Send가 영구 차단되지 않아야 한다(FR-2(c)).
- **NFR-5 (환경)**: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`).

## 6. 인터페이스 · 데이터 스키마
- **확정**: content↔사이드패널 메시지(DOM_MOVE_UNDO `types.ts:46`, DOM_MOVE_HISTORY_UPDATED `:51`) 스키마 변경 없음. `sendPending` 시그니처 변경 없음.
- **초안**
  - `EditState`에 탭별 대기 표시 필드(예: `domMoveUndoPendingByTab: Readonly<Record<number, true>>`) 추가, `INITIAL_EDIT_STATE`는 빈 객체.
  - 액션 `{ type: 'domMove/undoRequested'; tabId: number }`(Undo·Redo 공용) 및 타임아웃 해제 액션(또는 동일 해제 액션) 추가.
  - `selectSendBlockReason`에 대기 사유 추가(기존 hiddenByUndo 검사 32-34 인접).
- **용어**: "응답 대기" = DOM_MOVE_UNDO/REDO 발신 후 같은 탭의 DOM_MOVE_HISTORY_UPDATED 미수신 구간. 폐기 대안(intent D-01): 없음.

## 7. 예외 · 엣지 케이스
- **E-1**: Undo 연타 — 대기 상태는 탭 단위 표시이며 마지막 응답 수신 시 해제(응답 순서 역전 시 조기 해제 가능 — §9 R-2).
- **E-2**: content 부재로 응답 미도착 — 안전 타임아웃으로 해제(NFR-4).
- **E-3**: Redo 직후 Send — 재적용 이동이 누락 전송되지 않도록 Undo와 동일 대기 처리.
- **E-4**: 다른 탭 Undo 대기 중 현재 탭만 전송 — 전송 범위에 대기 탭이 없으면 차단하지 않는다.
- **E-5**: 전송 중(`sending`) Undo는 기존대로 무시(`dom-move.test.ts:378`) — 대기 상태 미설정.
- **E-6**: 50 FIFO·`hiddenByUndo` 의미 유지(제약).

## 8. 수용 기준 (AC-n)
- **AC-1**: Undo 요청 dispatch 후 응답 전에 `sendPending`을 호출하면 되돌린 이동을 포함한 전송이 발생하지 않는다(`dom-move.test.ts` 신규).
- **AC-2**: 대기 상태에서 `selectSendBlockReason`이 대기 사유를 반환하고, 같은 탭 `domMove/historyUpdated` 처리 후 해제된다(`reducer.test.ts`/selectors 테스트 신규).
- **AC-3**: `tab/navigated` 또는 안전 타임아웃 경과 시 대기 상태가 해제된다.
- **AC-4**: 응답 반영 후 Send 시 `hiddenByUndo` 항목만 제외되고 나머지는 전송된다.
- **AC-5**: 기존 `dom-move.test.ts:378`('ignores dom_move undo while sending')·`install-content.test.ts:931`('reports a pre-commit undone move…')을 포함해 `pnpm --filter @csspicker/extension test` 통과, `pnpm --filter @csspicker/extension typecheck` 통과, `packages/shared` diff 0건.

## 9. 가정과 리스크
- **결정 기록**
  - D-01(intent): INBOX 승격 1건 = 1 intent, 해결 방향은 "전송 시점 Undo 상태 재확인" 출발 — 근거: 원 요구에 방향 명시 / 폐기 대안: 없음.
  - 본 spec 확정 설계: store 응답 대기 상태 + Send 차단 + sendPending 재확인(대기 후 자동 전송 방식은 복잡도 대비 이득이 낮아 채택하지 않음).
- **가정**
  - A-1: 안전 타임아웃은 extension 내부 상수로 두며 권장값 1000ms(1 메시지 왕복 대비 여유), 테스트에서 fake timer로 고정한다.
  - A-2: Undo/Redo 버튼은 sidepanel `App.tsx`에만 존재한다고 보고 대기 설정은 sidepanel 경로에 둔다. 차단·재확인은 store 레벨이므로 embed 진입점도 커버한다.
  - A-3: content 응답 HISTORY_UPDATED는 기존 경로로 `domMove/historyUpdated`에 tabId가 매핑된다.
- **리스크**
  - R-1: INT-20261216-151400이 같은 sendPending 진입부에 가드를 추가 예정 → 순차 착수·머지 권장.
  - R-2: Undo 연타 시 응답 순서·건수 불일치로 대기 조기 해제 가능 — 탭 단위 표시로 단순화(카운트 필요 시 후속).
  - R-3: 런타임 재현 미수행(정적 조사) — 실제 메시지 왕복 지연은 미측정.
- **11범주 인계 대조표**

| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` IDEA-20261216-100752 | §1 원 요구 | §2 Step 1 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-3·4·§8 AC-1 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-1·3·§7 E-6 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` | §9 결정 기록 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01: … 폐기 대안: 없음` | §6 용어·§7 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-5·§9 R-3 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·`## 제약` | §9 가정·§10 | §5 | 해당 없음(질문 0) · 가정 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 기록 |

- **모의 독해 판정**: 통과 — 새 세션이 spec §3 경로·§6 초안 필드/액션·plan §2 Step만으로 테스트 선행 후 대기 상태·차단·재확인을 구현·검증할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
