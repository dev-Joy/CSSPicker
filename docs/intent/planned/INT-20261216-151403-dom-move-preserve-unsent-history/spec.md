# Spec: 전송 중 커밋된 dom_move 이동의 이력 보존(전송 성공 후 Undo 불가 보정)
- Intent: [INT-20261216-151403](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:14:03+09:00

## 1. 개요
- **배경 및 문제**: 전송 성공(send/success)·rekey 시 dom_move가 포함된 탭마다 `DOM_MOVE_CLEAR_HISTORY {tabId}`를 keep 목록 없이 보내, content 이력이 해석 대기분만 남기고 모두 삭제된다. 그 결과 전송 진행 중에 커밋된(전송 대상이 아닌) 드래그도 이력에서 사라지고, 이후 해당 항목을 삭제하면 revertById가 `DOM_MOVE_HISTORY_MISSING_WARNING`을 반환해 사용자는 그 이동을 Undo할 수 없다.
- **원 요구**: [IDEA-20261216-100753] 전송 중 커밋된 드래그가 전송 성공 후 이력 초기화로 Undo 불가 — 전송 대상 외 이동의 이력 보존 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단).
- **해결 방향(D-01)**: "전송 대상 외 이동의 이력 보존". 본 spec은 `DOM_MOVE_CLEAR_HISTORY` 페이로드에 보존 목록(keep)을 추가하고 content가 기존 `clear(keepMoveIds?)` keep 지원을 사용하도록 확정한다.
- **목표**: 전송 성공 후에도 전송 대상이 아니었던 이동은 content 이력에 남아 Undo/항목 삭제(원복)가 정상 동작한다.
- **인계 지시(intent)**: 전송 중 커밋 이동의 이력 보존 회귀 테스트(`effects.test.ts`·`install-content.test.ts`) 추가 후 구현(→ plan §2 Step 1).

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `DomMoveClearHistoryPayload`에 선택 필드 keep 목록 추가 및 파서 검증.
  - effects의 send/success·rekey 경로에서 탭별 비전송 dom_move moveId keep 목록 계산·전달.
  - content의 CLEAR_HISTORY 처리에서 keep 목록과 해석 대기분을 합쳐 `clear(keep)` 호출.
  - 보존 후 store 이력 카운트 정합.
  - 회귀 테스트.
- **Out-of-scope**
  - `packages/shared` 계약 변경(본 스키마는 extension 내부 메시지 `lib/messages`이며 shared 계약 아님).
  - 이력 상한 `MAX_DOM_MOVE_HISTORY = 50`·FIFO 의미 변경.
  - 다른 INT-20261215-140844 후속 NOTE(사이드패널 재오픈 카운트·50건 초과 누락 등)는 별도 intent.

## 3. 영향 시스템 · 모듈 · 데이터
- **effects(발신)**
  - `packages/extension/lib/edit-store/effects.ts:100-122`(sendRekeys)·`:212-214`(send/success) dom_move 포함 탭마다 `DOM_MOVE_CLEAR_HISTORY {tabId}`, keep 목록 없음.
  - 전송 moveId: `effects.ts:100` `sendRekeys(state, pairs)`의 `pair.fromId` = dom_move changeId = moveId(`packages/extension/lib/edit-store/dom-move.ts:47` `changeId: moveId`). 전송 시작 목록 `effects.ts:271` selectSendable 결과.
- **reducer**: `packages/extension/lib/edit-store/reducer.ts:217-227`(send/success case) 탭 카운트 0.
- **메시지 계층(extension 내부)**
  - 스키마 `packages/extension/lib/messages/types.ts:319-323` `DomMoveClearHistoryPayload { tabId: number; revert?: boolean; expectedMoveIds?: readonly string[] }` — keep 필드 없음. 상수 `types.ts:49`.
  - 파서 `packages/extension/lib/messages/schemas.ts:738` `parseDomMoveClearHistory`(배열 상한 MAX_PENDING_QUEUE_SIZE 검증).
  - SW 포워딩 `packages/extension/lib/messages/background-router.ts:89`(TO_CONTENT_TYPES).
- **content·이력**
  - `packages/extension/lib/messages/install-content.ts:426-428` `domMoveHistory.clear(new Set(pendingMoveResolves.keys()))` 해석 대기분만 보존(`install-content.ts:427`에서 pendingMoveResolves 키만 전달).
  - `packages/extension/lib/overlay/dom-move-history.ts:288-299` clear; `dom-move-history.ts:64` `clear(keepMoveIds?: ReadonlySet<string>): void` keep 지원(294-298).
  - `packages/extension/lib/overlay/dom-move-history.ts:226-228` revertById가 `DOM_MOVE_HISTORY_MISSING_WARNING` 반환.
- **데이터**: extension 내부 메시지 페이로드 선택 필드 1개 추가(하위 호환). 영속 데이터 변경 없음.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (페이로드 확장)**: `DomMoveClearHistoryPayload`에 선택 필드 `keepMoveIds?: readonly string[]`를 추가한다. 필드 부재 시 현재 동작(해석 대기분만 보존)과 동일하다.
- **FR-2 (파서 검증)**: `parseDomMoveClearHistory`(`schemas.ts:738`)가 `keepMoveIds`를 문자열 배열로 검증하고 `expectedMoveIds`와 같은 상한(MAX_PENDING_QUEUE_SIZE)을 적용한다. 위반 시 기존 파서 실패 처리와 동일하게 거부한다.
- **FR-3 (keep 목록 계산·전달)**: send/success(`effects.ts:212-214`)·rekey(`effects.ts:100-122`) 경로에서 탭별로 "store에 남은 해당 탭 dom_move 항목의 moveId 중 이번 전송 pair의 `fromId`에 포함되지 않은 것"(hiddenByUndo 항목 포함)을 keep 목록으로 계산해 `DOM_MOVE_CLEAR_HISTORY {tabId, keepMoveIds}`로 보낸다.
- **FR-4 (content 보존)**: content CLEAR_HISTORY 처리(`install-content.ts:426-428`)는 `keepMoveIds`와 `pendingMoveResolves` 키의 합집합으로 `domMoveHistory.clear(keep)`을 호출한다.
- **FR-5 (카운트 정합)**: 보존 후 store `moveHistoryByTab` 카운트가 content 이력 실제 건수와 일치해야 한다(send/success가 `reducer.ts:217-227`에서 0으로 만든 뒤, content 이력 카운트 갱신이 반영되는 경로 확보 — §9 A-2).
- **FR-6 (회귀 테스트)**: `effects.test.ts`에 전송 중 커밋된 비전송 이동의 keep 전달 케이스, `install-content.test.ts:1001` 인접에 keepMoveIds 보존 케이스, `schemas` 파서 상한 케이스를 추가한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (패키지 경계)**: `packages/extension`만 수정, `packages/shared` 계약 변경 없음(AGENTS.md §4-1). `DOM_MOVE_CLEAR_HISTORY` 페이로드 확장은 extension 내부 메시지 계층에서 처리한다.
- **NFR-2 (불변)**: 이력 상한 `MAX_DOM_MOVE_HISTORY = 50`·FIFO 의미 유지.
- **NFR-3 (하위 호환)**: `keepMoveIds` 미포함 메시지는 기존 동작과 동일(Reset 경로 `revert`·`expectedMoveIds` 처리 무변경).
- **NFR-4 (TS 제약)**: `enum` 금지·`import type`(AGENTS.md §4-3), 단위 테스트 대상 옆 배치.
- **NFR-5 (환경)**: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`).

## 6. 인터페이스 · 데이터 스키마
- **확정**: `clear(keepMoveIds?: ReadonlySet<string>)`(`dom-move-history.ts:64`) 기존 API 재사용(시그니처 변경 없음). `packages/shared` 스키마 무변경.
- **초안**
  - `DomMoveClearHistoryPayload { tabId: number; revert?: boolean; expectedMoveIds?: readonly string[]; keepMoveIds?: readonly string[] }`.
  - `keepMoveIds`는 `revert !== true`(일반 clear) 경로에서만 의미를 가진다.
- **용어**: "비전송 이동" = 전송 시작 시 selectSendable 결과에 없었거나 이번 전송 pair `fromId`에 포함되지 않은 해당 탭 dom_move moveId. 폐기 대안(intent D-01): 없음. 비채택: 전송분만 지우는 신규 이력 API(기존 `clear(keep)` 재사용으로 충분).

## 7. 예외 · 엣지 케이스
- **E-1**: 전송 중 추가 드래그 1건 → 전송 성공 후 해당 이동 Undo/항목 삭제 시 `DOM_MOVE_HISTORY_MISSING_WARNING` 없이 원복.
- **E-2**: Undo로 숨겨진(`hiddenByUndo`) 미전송 항목 → keep에 포함되어 Redo 가능 유지.
- **E-3**: keep 대상 0건 → `keepMoveIds` 생략 또는 빈 배열, 현재 동작과 동일.
- **E-4**: keep 수가 상한 초과 → 파서 거부를 피하도록 발신 측에서 이력 상한(50) 이내만 전달(상한 MAX_PENDING_QUEUE_SIZE 이하 전제).
- **E-5**: 해석 대기분과 keep 중복 → 합집합 처리.
- **E-6**: 50 FIFO 축출은 기존 의미 유지(제약).

## 8. 수용 기준 (AC-n)
- **AC-1**: 전송 진행 중 커밋된 비전송 이동이 있을 때 send/success 후 발신되는 `DOM_MOVE_CLEAR_HISTORY`에 해당 moveId가 `keepMoveIds`로 포함된다(`effects.test.ts` 신규).
- **AC-2**: content가 `keepMoveIds`를 받은 CLEAR_HISTORY 처리 후 해당 이동이 이력에 남아 revertById가 `DOM_MOVE_HISTORY_MISSING_WARNING` 없이 원복한다(`install-content.test.ts` 신규).
- **AC-3**: `keepMoveIds` 미포함 CLEAR_HISTORY는 기존 동작과 동일하다(`install-content.test.ts:1001` 'keeps DOM on plain CLEAR_HISTORY and preserves moves still pending resolve' 통과).
- **AC-4**: 파서가 `keepMoveIds` 비문자열·상한 초과를 거부한다.
- **AC-5**: 보존 후 store 탭 이력 카운트가 보존 건수와 일치한다(`dom-move.test.ts:334` 'zeroes only the sent tab counts on send/success' 기존 의미와 함께 검증).
- **AC-6**: 기존 `dom-move-history.test.ts:457`('clear(keep) keeps entries…') 포함 `pnpm --filter @csspicker/extension test`·`pnpm --filter @csspicker/extension typecheck` 통과, `packages/shared` diff 0건.

## 9. 가정과 리스크
- **결정 기록**
  - D-01(intent): INBOX 승격 1건 = 1 intent, 해결 방향은 "전송 대상 외 이동의 이력 보존"(keep 목록 전달 등 기법은 spec에서 설계) — 근거: 원 요구에 방향 명시 / 폐기 대안: 없음.
  - 본 spec 확정 설계: 페이로드 `keepMoveIds` 추가 + 기존 `clear(keep)` 재사용.
- **가정**
  - A-1: SW 포워딩(`background-router.ts:89` TO_CONTENT_TYPES)은 페이로드를 그대로 전달한다(필드 추가에 라우터 수정 불요 — 착수 시 확인).
  - A-2: 일반 CLEAR_HISTORY 처리 후 content가 이력 카운트를 사이드패널에 통지하는지는 착수 시 확인하고, 미통지면 처리 후 DOM_MOVE_HISTORY_UPDATED(counts)를 발신해 store가 반영하도록 한다(FR-5).
  - A-3: `clear(keep)`의 keep은 undo·redo 두 스택 모두에 적용된다(294-298 keep 지원 근거, 착수 시 확인).
- **리스크**
  - R-1: send/success 0 리셋과 content 카운트 통지 사이 순간 불일치(표시 깜빡임) 가능.
  - R-2: rekey 경로와 send/success 경로가 같은 탭에 CLEAR_HISTORY를 중복 발신하면 두 번째 호출의 keep 목록도 동일해야 함 — 계산 함수 공용화.
  - R-3: 런타임 재현 미수행(정적 조사).
- **intent 기록 드리프트(intent 미수정)**
  - intent 기록 드리프트: `packages/extension/lib/overlay/dom-move-history.ts:283-294` → `packages/extension/lib/overlay/dom-move-history.ts:288-299`(clear)
  - intent 기록 드리프트: `packages/extension/lib/edit-store/reducer.ts:216-225` → `packages/extension/lib/edit-store/reducer.ts:217-227`(send/success case)
  - 참고: intent의 `install-content.test.ts:1005` 부근 it는 1001에서 시작한다.
- **11범주 인계 대조표**

| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` IDEA-20261216-100753 | §1 원 요구 | §2 Step 1 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-3·4·§8 AC-1·2 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3(드리프트 2건 실제 라인) | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(extension 내부·50 FIFO) | §5 NFR-1·2·§7 E-6 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` | §9 결정 기록 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01: … 폐기 대안: 없음` | §6 용어·§7 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-5·§9 R-3 | §2·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·`## 제약` | §9 가정·§10 | §5 | 해당 없음(질문 0) · 가정 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 기록 |

- **모의 독해 판정**: 통과 — 새 세션이 spec §3 실제 라인·§6 페이로드 초안·plan §2 Step만으로 테스트 선행 후 keep 전달·보존·카운트 정합을 구현·검증할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
