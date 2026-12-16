# Plan: 전송 중 커밋된 dom_move 이동의 이력 보존(전송 성공 후 Undo 불가 보정)
- Intent: [INT-20261216-151403](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:14:03+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**
  - 근거: `packages/extension` 단일 패키지 내 수정(extension 내부 메시지 `lib/messages` types·schemas, `install-content.ts`, `lib/edit-store` effects 및 필요 시 reducer + 테스트). `packages/shared` 계약 변경 없음(extension 내부 메시지 스키마이며 shared 계약 아님).
  - Tier 1 아님: 내부 메시지 페이로드 확장·파서·발신/수신 양측 변경과 카운트 정합 확인이 필요.
  - Tier 3 아님: 선택 필드 추가로 하위 호환, 공개 계약·브레이킹 체인지 없음.
  - 하드 게이트 후보 경로: 없음(`[배포·계약 자산 경로]` 비해당).

## 2. 실행 순서 (Steps)
1. **회귀 테스트 선행(실패 확인)** — 원 요구 IDEA-20261216-100753 시나리오를 `packages/extension/lib/edit-store/effects.test.ts`(AC-1)와 `packages/extension/lib/messages/install-content.test.ts:1001` 인접(AC-2)에 추가, 파서 상한 케이스(AC-4) 추가.
   - 검증: 현 코드에서 실패. 롤백: 테스트 변경 되돌림.
2. **페이로드·파서** — `packages/extension/lib/messages/types.ts:319-323`에 `keepMoveIds?: readonly string[]`(FR-1), `packages/extension/lib/messages/schemas.ts:738` `parseDomMoveClearHistory`에 검증·상한(FR-2). `background-router.ts:89` 포워딩 무수정 확인(A-1).
   - 검증: AC-4, typecheck. 롤백: types·schemas checkout.
3. **content 보존** — `packages/extension/lib/messages/install-content.ts:426-428`에서 `keepMoveIds` ∪ `pendingMoveResolves` 키로 `clear(keep)`(FR-4). 미통지 시 처리 후 HISTORY_UPDATED(counts) 발신(A-2).
   - 검증: AC-2·AC-3. 롤백: install-content checkout.
4. **effects keep 계산** — `effects.ts:100-122`(sendRekeys)·`:212-214`(send/success)에서 공용 함수로 탭별 비전송 moveId(`pair.fromId` 제외, hiddenByUndo 포함) 계산·전달(FR-3, R-2).
   - 검증: AC-1, `effects.test.ts:439` 통과. 롤백: effects checkout.
5. **카운트 정합** — `reducer.ts:217-227` send/success 0 리셋 이후 content 카운트 반영 경로 확인·보완(FR-5).
   - 검증: AC-5, `dom-move.test.ts:334` 통과. 롤백: reducer checkout.
6. **전체 검증** — §4 DoD 명령(AC-6). 환경: macOS, 런타임 재현 미수행이므로 단위 테스트로 판정.

## 3. Intent 태스크 매핑
| intent 태스크 | spec 항목 | plan Step |
| :--- | :--- | :--- |
| `- [ ] T-01 [P2] (착수 시 분해 예정)` | FR-1~FR-6, AC-1~AC-6 | Step 1~6 |
- 인계 지시(intent) 매핑: "전송 중 커밋 이동의 이력 보존 회귀 테스트(`effects.test.ts`·`install-content.test.ts`) 추가 후 구현" → Step 1 선행 후 Step 2~5.
- T-01은 착수 시 Step 단위로 분해한다.

## 4. 검증 계획 (DoD)
- **명령**
  - `pnpm --filter @csspicker/extension test`
  - `pnpm --filter @csspicker/extension typecheck`
  - `pnpm lint` (루트: `oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`)
  - `pnpm format:check` (루트: `oxfmt --check packages scripts`)
- **완료 조건**: AC-1~AC-6 충족, 위 명령 Exit 0, `packages/shared` diff 0건(AGENTS.md §4.7).
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: ① 미충족(변경 예상 파일 6개 이상 > 3, 단일 모듈 packages/), ③ 미충족(FR 6 + AC 6 = 12 > 3) / 방식: 1-pass`

## 5. 리스크 · 파급
- **R-1 (카운트 깜빡임)**: send/success 0 리셋과 content 카운트 통지 사이 순간 불일치 가능.
- **R-2 (중복 발신)**: rekey·send/success가 같은 탭에 CLEAR_HISTORY 중복 발신 시 keep 불일치 → 계산 함수 공용화.
- **R-3 (런타임 미검증)**: 정적 조사(HEAD `66d6200`).
- **R-4 (내부 계약 파급)**: `DomMoveClearHistoryPayload` 변경은 extension 내부 한정 — 선택 필드로 하위 호환(NFR-3).
- **제약 준수**: `packages/extension`만, `MAX_DOM_MOVE_HISTORY = 50`·FIFO 유지.
- **결정 파급**: D-01(전송 대상 외 이동 보존) → `keepMoveIds` + 기존 `clear(keep)` 재사용으로 확정.
- **범위 밖**: 사이드패널 재오픈 카운트·50건 초과 누락 등 다른 후속 NOTE.
- **미확정**: 없음(A-1~A-3은 착수 시 확인 후 확정, spec §9).

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1 보존 회귀 테스트 - 실패 확인] --> B[Step 2 keepMoveIds 페이로드 + 파서]
  B --> C[Step 3 content clear keep ∪ pending]
  C --> D[Step 4 effects 비전송 moveId 계산 전달]
  D --> E[Step 5 store 카운트 정합]
  E --> F[Step 6 test / typecheck / lint / format:check]
  F -->|Pass| G[조건부-실행 1-pass 정합성 검증]
  F -->|Fail| C
```
