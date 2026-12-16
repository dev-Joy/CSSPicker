# Spec: 소스 해석 대기(≤300ms) 중 이동 이력 50건 초과 시 큐 누락 보정
- Intent: [INT-20261216-151406](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T22:33:55+09:00

## 1. 개요
- **원 요구**: [IDEA-20261216-100756] 소스 해석 대기(≤300ms) 창 내 이동 이력 50건 초과 시 가장 오래된 이동이 큐에 누락될 수 있음 — INT-20261215-140844 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-100756).
- **문제**: dom_move는 이력 push가 소스 해석(최대 300ms)보다 먼저 일어나고, 해석 완료(finish) 시 이력에서 moveId가 `absent`면 onCommit 없이 return한다. 대기 창 안에서 이력이 `MAX_DOM_MOVE_HISTORY = 50`을 넘으면 FIFO shift로 가장 오래된 이동이 빠져, DOM엔 적용됐는데 큐(InspectorPanel 초안)에는 누락된다.
- **목표**: 해석 대기 중 이력 상한을 넘어도 DOM에 적용된 이동은 큐에 누락되지 않는다.
- **설계 요지(권장안 확정, 기존 결정 보존)**: embed 측 absent 처리 보정. 이력이 FIFO로 밀어낸(evicted) moveId를 별도로 기록하고 `stateOf`가 `'evicted'`를 반환하게 하여, controller `finish`는 `'absent'`(clear·revert로 제거)일 때만 커밋을 억제하고 `'evicted'`일 때는 onCommit을 진행한다. `MAX_DOM_MOVE_HISTORY` 상수 값 변경은 범위 밖(D-01).
- **대상 패키지(D-02)**: c8595e9 Extension 제거에 따라 `packages/embed` 기준(HEAD 8f83bd0 embed 기준 재매핑). `packages/shared`는 수정하지 않는다(상수 참조만).
- **인계 지시(intent 원문)**: `z_skill_intent_to_specplan`으로 spec/plan 작성 → 해석 대기 중 50건 초과 조합 회귀 테스트 먼저 추가(재현) 후 구현. 권장 실행 순서 151403 → 151406 → 151404 중 두 번째.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - `packages/embed/lib/overlay/dom-move-history.ts`: trim 시 밀려난 moveId 기록, `stateOf` 반환에 `'evicted'` 추가, clear·revertAll 시 기록 처리(keep 경로는 §10 Q-1).
  - `packages/embed/lib/overlay/dom-move-controller.ts`: finish에서 `'evicted'`면 onCommit 진행.
  - 조합 회귀 테스트(해석 대기 중 50건 초과) 선작성.
- **Out-of-scope**
  - `packages/shared/src/constants.ts:60` `export const MAX_DOM_MOVE_HISTORY = 50 as const;` 값 변경(변경 시 AGENTS.md §4-2 계약 변경 순서(014556 spec §6 선행)와 전체 `pnpm test`·`pnpm typecheck` 필요).
  - 이력 상한 50·FIFO 의미 변경, 밀려난 이동의 Undo 지원.
  - `DOM_MOVE_RESOLVE_TIMEOUT_MS = 300` 변경, `install-content.ts` 수정(참조만), 다른 INT-20261215-140844 후속 NOTE(별도 intent).

## 3. 영향 시스템 · 모듈 · 데이터
| 구분 | 경로:라인 | 사실 |
| :--- | :--- | :--- |
| 상한 상수(참조만) | `packages/shared/src/constants.ts:60` | `export const MAX_DOM_MOVE_HISTORY = 50 as const;` |
| 상수 사용 | `packages/embed/lib/overlay/dom-move-history.ts:1`, `:151` | import / `const limit = Math.max(1, deps.maxDepth ?? MAX_DOM_MOVE_HISTORY)` |
| trim | `packages/embed/lib/overlay/dom-move-history.ts:160-164` | `const trimUndoStack = (): void => {` / `undoStack.shift();`(162) — shift 결과 버림 |
| push | `packages/embed/lib/overlay/dom-move-history.ts:167-172` | `trimUndoStack();`(170), 시그니처 `:59` `push(entry: MoveHistoryEntry): MoveHistoryCounts;` |
| redo trim | `packages/embed/lib/overlay/dom-move-history.ts:213` | `trimUndoStack();` |
| 상태 타입·조회 | `packages/embed/lib/overlay/dom-move-history.ts:51`, `:66`, `:303` | `export type MoveEntryState = 'applied' \| 'undone' \| 'absent';` / `stateOf(moveId: string): MoveEntryState;` / 구현 `stateOf(moveId) {` |
| clear | `packages/embed/lib/overlay/dom-move-history.ts:288-299` | `clear(keepMoveIds) {` — keep 295-298 undo·redo 양 스택 |
| 해석 타임아웃 | `packages/embed/lib/messages/install-content.ts:80` | `const DOM_MOVE_RESOLVE_TIMEOUT_MS = 300;` |
| 소스 해석 | `packages/embed/lib/messages/install-content.ts:152-180` | `const resolveDomMoveSources = (` — `pendingMoveResolves` Map 140-145, `clearPendingMoveResolves` 146-151 |
| plain clear keep | `packages/embed/lib/messages/install-content.ts:427` | `domMoveHistory.clear(new Set(pendingMoveResolves.keys()));` (151403이 keep 확장) |
| controller finish | `packages/embed/lib/overlay/dom-move-controller.ts:372-395` | `deps.history.push({`(372), `const finish`(384), `stateOf(moveId)`(385), `if (state === 'absent') {`/`return;`(386-388), `deps.onCommit({`(389), 닫힘 395 |
| stateOf 호출처 | `packages/embed/lib/overlay/dom-move-controller.ts:385` | 비테스트 호출처 유일(preview-emulation의 stateOf는 동명 별개 API) |
| 테스트 | `packages/embed/lib/overlay/dom-move-history.test.ts:120` | `'evicts oldest entries FIFO when exceeding maxDepth (default 50)'` |
| 테스트 | `packages/embed/lib/overlay/dom-move-controller.test.ts:184`, `:224` | `describe('pre-commit history changes (FR-09.4)'` / `'suppresses the commit when history was cleared before resolve'` |
| 테스트 | `packages/embed/lib/messages/install-content.test.ts:931-1020` | it 931·947·960·981·1001, 1020 `});` |
- **데이터**: content 이력 클로저 내부 evicted moveId 집합(신규, embed 내부 상태).

## 4. 기능 요구사항 (FR-n)
- **FR-01**: `trimUndoStack`이 상한 초과로 밀어낸 항목의 moveId를 이력 내부 evicted 집합에 기록한다(push·redo 경로 모두).
- **FR-02**: `stateOf(moveId)`는 evicted 집합에 있으면 `'evicted'`를 반환한다(`MoveEntryState`에 `'evicted'` 추가, `as const` 유니언 계열 문자열 리터럴).
- **FR-03**: controller `finish`는 `'evicted'`면 onCommit을 진행하고, `'absent'`면 기존처럼 커밋을 억제한다.
- **FR-04**: keep 없는 `clear()`·`revertAll()` 시 evicted 집합을 비워, 해석 대기 중 clear된 이동은 기존처럼 커밋이 억제된다. `clear(keep)` 경로의 evicted 처리는 §10 Q-1 확정안을 따른다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01**: 이력 상한 50·FIFO 의미 유지, `packages/embed`만 수정, `packages/shared` 무수정·상수 값 불변(intent 제약, AGENTS.md §4-1·§4-2).
- **NFR-02**: evicted 집합은 무한 증가하지 않는다 — finish에서 조회·소비 시 해당 moveId 제거, clear·revertAll 시 초기화, 크기 상한 `MAX_DOM_MOVE_HISTORY`(초과 시 가장 오래된 기록 제거).
- **NFR-03**: TS 문법 제약(`as const`·`import type`) 준수(AGENTS.md §4-3), embed 내부 타입만 변경.
- **NFR-04 (환경)**: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); HEAD 8f83bd0 embed 기준 재매핑(c8595e9 이후). 50건 초과와 300ms 대기 조합은 실측되지 않았다.

## 6. 인터페이스 · 데이터 스키마
- **확정**: 메시지 스키마·`packages/shared` 변경 없음. `push(entry: MoveHistoryEntry): MoveHistoryCounts` 시그니처 유지. `stateOf` 비테스트 호출처는 `dom-move-controller.ts:385` 1곳.
- **초안**: `MoveEntryState = 'applied' | 'undone' | 'absent' | 'evicted'`(`dom-move-history.ts:51`). evicted 소비 방식(조회 시 제거 vs 별도 `consumeEvicted(moveId)`)은 구현 시 확정하되 FR-03·NFR-02를 만족해야 한다.
- **기각 접근**: `MAX_DOM_MOVE_HISTORY` 상향(D-01), push가 밀려난 entry를 반환하고 install-content가 처리(호출 계층 확산).

## 7. 예외 · 엣지 케이스
- **E-01**: 해석 대기 중 이력 상한 초과로 밀려남 → `'evicted'` → 큐 커밋(본 요구).
- **E-02**: 밀려난 뒤 keep 없는 clear 발생 → evicted 초기화 → `'absent'` → 커밋 억제(`dom-move-controller.test.ts:224` 동작 유지).
- **E-03**: 해석 완료 후(이미 커밋된 이동)가 나중에 밀려남 → evicted 기록이 남아도 finish 재호출이 없으므로 영향 없음; NFR-02 상한으로 누적 제한.
- **E-04**: 밀려난 이동은 이력에 없으므로 Undo 대상이 아니다(기존 FIFO 의미와 동일).
- **E-05**: 해석 타임아웃(300ms) 경과로 finish가 소스 없이 진행되는 기존 경로도 동일 규칙 적용.
- **E-06 (공통 접점, 151403)**: send/success 경로의 plain CLEAR_HISTORY는 `install-content.ts:427`에서 해석 대기분을 keep으로 `clear(keep)`을 호출한다(151403이 비전송 moveId를 keep에 추가). 해석 대기 중 이미 evicted된 moveId가 이때 evicted 집합에서 지워지면 `'absent'`로 판정돼 커밋이 억제되어 본 요구(누락 방지)가 다시 깨질 수 있다 → §10 Q-1 합의 필요.

## 8. 수용 기준 (AC-n)
- **AC-01**: 조합 회귀 테스트 — 소스 해석 대기 중 이력이 50건을 넘어 첫 이동이 밀려나도, 해석 완료 시 해당 이동의 onCommit이 호출된다(`dom-move-controller.test.ts:184` describe 인접).
- **AC-02**: `dom-move-history.test.ts:120` FIFO 테스트 유지 + 밀려난 moveId의 `stateOf`가 `'evicted'`, keep 없는 clear 후 `'absent'`(keep 경로 기대값은 Q-1 확정안).
- **AC-03**: `dom-move-controller.test.ts:224` 'suppresses the commit when history was cleared before resolve' 통과 유지.
- **AC-04**: `pnpm --filter @csspicker/embed test`·`pnpm --filter @csspicker/embed typecheck` Exit 0(`install-content.test.ts:931-1020` 포함), `packages/shared` diff 0건.

## 9. 가정과 리스크
- **A-01 (권장안 확정)**: evicted 상태 도입으로 absent 원인을 구분한다. 폐기 대안: `MAX_DOM_MOVE_HISTORY` 상향(D-01 — shared 계약 파급), push가 밀려난 entry를 반환하고 install-content가 처리(호출 계층 확산).
- **A-02**: finish는 해석 성공·타임아웃 모두에서 1회 호출된다고 전제(`DOM_MOVE_RESOLVE_TIMEOUT_MS = 300`).
- **R-01**: `stateOf` 반환 유니언 확장으로 기존 분기 누락 위험 → typecheck·호출처(`dom-move-controller.ts:385` 유일) 확인.
- **R-02**: 조합 시나리오 실측 없음 → AC-01 재현 테스트 선행.
- **R-03 (공통 접점, 151403)**: E-06 — 151403은 clear(keep) 의미에 의존, 본 intent는 clear(288-299)·revertAll에서 evicted 집합을 비움 → keep 경로 evicted 처리 합의 필요(Q-1). 151403 선행 권장.
- **R-04 (공통 접점, 151404)**: `dom-move-history.ts` 동일 파일(151404는 redo 비움 지점 168/241/281/291 참조만) → 병합 충돌 낮음.
- **D-01 (intent)**: 수정은 embed 측 처리 순서·absent 처리 보정 우선, 상수 변경은 기본 대안 아님 / 폐기 대안: `MAX_DOM_MOVE_HISTORY` 상향.
- **D-02 (intent)**: c8595e9 Extension 제거에 따라 대상 패키지를 packages/embed로 재기준화(2026-12-16 사용자 요청).
- **embed 재매핑(intent 반영 완료)**: `dom-move-history.ts:163-167,174-178` → `:160-164`(trimUndoStack)·`:167-172`(push), `install-content.ts:144-174` → `:152-180`, `install-content.test.ts:936-1005` → `:931-1020`, `dom-move-controller.ts:372-394` → `:372-395`; 경로 접두어 `packages/extension/` → `packages/embed/`.

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` IDEA-20261216-100756 | §1 | §2 | 일치 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 일치 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-01~04·§8 AC-01~04 | §3 | 일치 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3(embed 경로:라인) | §2 | 일치 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(embed만·shared 불변·50·FIFO 유지) | §5 NFR-01·§7 E-04 | §5 | 일치 |
| ⑥ 결정 `D-n` | `- D-01:`·`- D-02:` | §9 D-01·D-02·A-01 | §5 | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:`(다른 NOTE 별도, 조합 미실측) | §2 Out-of-scope·§5 NFR-04 | §5 | 일치 |
| ⑧ 용어·기각 접근 | `- D-01` 폐기 대안 `MAX_DOM_MOVE_HISTORY` 상향 | §6 기각 접근·§7·§9 A-01 | §5 | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:` 2줄 | §5 NFR-04·§9 R-02 | §2·§4 | 일치 |
| ⑩ 미확정·가정 | `## 미해결 질문` 없음·`- 관련:` 151403 합의 필요 | §9 A-01·A-02·R-03·§10 Q-1 | §5 | 일치(spec에서 Q-1 신규 도출) |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`(재현 테스트 선행)·`- 관련:` | §1·§9 모의 독해 | §3·§6 | 일치 |

- **`경로:라인` 재실존**: zAgent-researcher 반환(HEAD 8f83bd0, ±0행) 사실만 인용, 작성 전 인용 라인 실존 재확인 완료.
- **원문 보존**: `MAX_DOM_MOVE_HISTORY = 50`, `DOM_MOVE_RESOLVE_TIMEOUT_MS = 300`, `'applied' | 'undone' | 'absent'`, `undoStack.shift();`, `IDEA-20261216-100756`, `66d6200`, `8f83bd0`, `c8595e9`, 검증 명령 원문 보존.
- **새 세션 모의 독해 판정**: 통과(조건부) — spec/plan만으로 재현 테스트→evicted 상태 도입→finish 분기→검증까지 실행 가능하나, clear(keep) 경로 evicted 처리는 Q-1 확정 후.

## 10. 미해결 질문 (Open questions)
- [x] Q-1: `clear(keepMoveIds)`(`dom-move-history.ts:288-299`) 호출 시 evicted 집합 처리 — (A) keep에 포함된 moveId의 evicted 기록은 보존하고 나머지만 삭제(해석 대기 중 evicted 이동의 커밋 유지, E-06 해소) / (B) keep과 무관하게 전체 초기화(기존 spec FR-04 의미, send/success 시 해석 대기 evicted 이동 누락 재발 가능). INT-20261216-151403의 keep 의미와 합의해 확정 필요. → 답변: (A) keep에 포함된 moveId의 evicted 기록은 보존하고 나머지만 삭제(INT-20261216-151403 keep 의미와 합의) (2026-12-16)
