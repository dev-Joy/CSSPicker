# Plan: 전송 중 커밋된 dom_move 이동의 이력 보존(전송 성공 후 Undo 불가 보정)
- Intent: [INT-20261216-151403](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T22:33:53+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**
  - 근거: `packages/embed` 단일 패키지 내 수정(embed 내부 메시지 `lib/messages` types·schemas, `install-content.ts`, `lib/edit-store` effects 및 Q-1 결정에 따라 reducer 또는 provider + 테스트). `packages/shared` 계약 변경 없음(embed 내부 메시지 스키마이며 shared 계약 아님).
  - Tier 1 아님: 내부 메시지 페이로드 확장·파서·발신/수신 양측 변경과 중첩 dispatch 카운트 정합 판단이 필요.
  - Tier 3 아님: 선택 필드 추가로 하위 호환, 공개 계약·브레이킹 체인지 없음. 단 Q-1에서 (B) provider dispatch 순서 조정 선택 시 store 공용 동작 변경이므로 착수 시 `zAgent-code-planner`가 Tier 재산정.
  - 하드 게이트 후보 경로: 없음(`[배포·계약 자산 경로]` 비해당).

## 2. 실행 순서 (Steps)
0. **선행 조건** — spec §10 Q-1 확정(HITL). 원 요구 IDEA-20261216-100753. 환경: macOS, HEAD 8f83bd0 embed 기준 재매핑(c8595e9 이후), 런타임 재현 미수행.
1. **회귀 테스트 선행(실패 확인)** — `packages/embed/lib/edit-store/effects.test.ts`(AC-1, 기존 `:439` 인접), `packages/embed/lib/messages/install-content.test.ts:1001` 인접(AC-2), 파서 상한 케이스(AC-4), provider 경유 send/success 최종 카운트 케이스(AC-5, `packages/embed/lib/edit-store/dom-move.test.ts:335` 인접) 추가.
   - 검증: 현 코드에서 신규 케이스 실패. 롤백: 테스트 변경 되돌림.
2. **페이로드·파서** — `packages/embed/lib/messages/types.ts:319-323`에 `keepMoveIds?: readonly string[]`(FR-1), `packages/embed/lib/messages/schemas.ts:738` `parseDomMoveClearHistory`에 검증·상한(FR-2). `background-router.ts:89`는 embed 런타임 미사용으로 수정 불요.
   - 검증: AC-4, typecheck. 롤백: types·schemas checkout.
3. **content 보존** — `packages/embed/lib/messages/install-content.ts:426-428`에서 `keepMoveIds` ∪ `pendingMoveResolves` 키로 `clear(keep)`(FR-4), 428 통지 유지.
   - 검증: AC-2·AC-3. 롤백: install-content checkout.
4. **effects keep 계산** — `packages/embed/lib/edit-store/effects.ts:100-122`(sendRekeys, send/success `:212-213` 경유)에서 공용 함수로 탭별 비전송 moveId(`pair.fromId` 제외, hiddenByUndo 포함, 이전 state `:126` 기준) 계산·전달(FR-3, R-2).
   - 검증: AC-1, `effects.test.ts:439` 통과. 롤백: effects checkout.
5. **최종 카운트 정합** — Q-1 결정 방식으로 `reducer.ts:217-227` 또는 `provider.tsx:101-104` 보정(FR-5).
   - 검증: AC-5, `dom-move.test.ts:335` 유지 또는 기대값 갱신. 롤백: 해당 파일 checkout.
6. **전체 검증** — §4 DoD 명령(AC-6).

## 3. Intent 태스크 매핑
| intent 태스크 | spec 항목 | plan Step |
| :--- | :--- | :--- |
| `- [ ] T-01 [P2] 보존 회귀 테스트 선행(실패 확인)` | FR-6, AC-1·AC-2·AC-4·AC-5 | Step 1 |
| `- [ ] T-02 [P2] keepMoveIds 페이로드·파서 추가` | FR-1·FR-2, AC-4 | Step 2 |
| `- [ ] T-03 [P2] content keep 보존` | FR-4, AC-2·AC-3 | Step 3 |
| `- [ ] T-04 [P2] effects keep 목록 계산·전달` | FR-3, AC-1, R-2 | Step 4 |
| `- [ ] T-05 [P2] 최종 카운트 정합` | FR-5, AC-5 (Q-1 (A) 확정) | Step 5 |
| `- [ ] T-06 [P2] 전체 검증` | AC-6, NFR-5 | Step 6 |
- 인계 지시(intent) 매핑: "전송 중 커밋 이동의 이력 보존 회귀 테스트(`effects.test.ts`·`install-content.test.ts`) 추가 후 구현" → Step 1 선행 후 Step 2~5.
- Step 0 선행 조건(Q-1 확정)은 spec §10 Q-1 `[x]` (A) `reducer.ts:217-227` 답변으로 충족되어 태스크에서 제외한다.

## 4. 검증 계획 (DoD)
- **명령**
  - `pnpm --filter @csspicker/embed test`
  - `pnpm --filter @csspicker/embed typecheck`
  - `pnpm lint` (루트 package.json:14 `oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`)
  - `pnpm format:check` (루트 package.json:18 `oxfmt --check packages scripts`)
- **완료 조건**: AC-1~AC-6 충족, 위 명령 Exit 0, `packages/shared` diff 0건(AGENTS.md §4-7: 단일 패키지 수정은 `pnpm --filter <pkg> test`).
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: 저위험 ① 미충족(예상 변경 파일 6개 이상 > 3 — types·schemas·install-content·effects·reducer|provider·테스트, 단일 모듈 packages/embed), ③ 미충족(FR 6 + AC 6 = 12 > 3) / 방식: 1-pass`
  - 판정 경로: 1호 ✗(코드 diff) → 2호 ✗(Tier 2) → 3호 ✗(Tier 3·배포 자산·공개 계약(packages/shared 무변경)·브레이킹·보안·사용자 요청 해당 없음) → 4호 Tier 2.

## 5. 리스크 · 파급
- **R-1 (최종 카운트 불일치)**: `provider.tsx:101-104` 중첩 dispatch로 send/success가 HISTORY_UPDATED 반영을 덮어써 탭 카운트 최종 0 가능(코드 판독 추론, 미실행) → Step 5·AC-5, Q-1.
- **R-2 (중복 발신)**: rekey·send/success가 같은 탭에 CLEAR_HISTORY 중복 발신 시 keep 불일치 → 계산 함수 공용화.
- **R-3 (런타임 미검증)**: 정적 조사(HEAD `66d6200` → 8f83bd0 embed 재매핑).
- **R-4 (내부 계약 파급)**: `DomMoveClearHistoryPayload` 변경은 embed 내부 한정 — 선택 필드로 하위 호환(NFR-3).
- **공통 접점(근거 (d))**
  - INT-20261216-151404: 151404는 `redoCount === 0`이면 숨김 초안 정리. 본 intent 미선행 시 send/success 후 `install-content.ts:428` HISTORY_UPDATED의 redoCount 0이 E-2(hiddenByUndo 미전송 항목 Redo용 보존)와 충돌. 두 intent 모두 `reducer.ts` setTabMoveCounts 주변(151404 352-367, 151403 217-227)·`dom-move.test.ts`(151403 335, 151404 48) 수정.
  - INT-20261216-151406: 151406은 `dom-move-history.ts` clear(288-299)·revertAll에서 evicted 집합을 비움, 본 intent는 clear(keep) 의미에 의존 → keep 경로 evicted 처리 합의 필요(151406 spec §10).
- **권장 실행 순서: 151403 → 151406 → 151404** — 151403 선행 이유: ① keep 보존으로 send/success 후 redoCount가 실제 Redo 가능 항목을 반영해야 151404의 `redoCount === 0` 정리가 E-2를 깨지 않음 ② 151406의 clear(keep) evicted 처리는 151403이 확정한 keep 의미 위에서 합의 ③ 중첩 dispatch 카운트 정합(FR-5)이 151404 정리 트리거의 정확성 전제.
- **제약 준수**: `packages/embed`만, `MAX_DOM_MOVE_HISTORY = 50`·FIFO 유지.
- **결정 파급**: D-01 → `keepMoveIds` + 기존 `clear(keep)` 재사용. D-02 → embed 경로 기준.
- **범위 밖**: 다른 140844 후속 NOTE, background-router 수정.
- **미확정**: spec §10 Q-1 1건.

## 6. 실행 흐름
```mermaid
flowchart TD
  Q[Step 0 Q-1 확정 HITL] --> A[Step 1 보존 회귀 테스트 - 실패 확인]
  A --> B[Step 2 keepMoveIds 페이로드 + 파서]
  B --> C[Step 3 content clear keep ∪ pending]
  C --> D[Step 4 effects 비전송 moveId 계산 전달]
  D --> E[Step 5 중첩 dispatch 최종 카운트 정합]
  E --> F[Step 6 embed test / typecheck / lint / format:check]
  F -->|Pass| G[조건부-실행 1-pass 정합성 검증]
  F -->|Fail| C
  G --> H[후속: 151406 → 151404]
```
