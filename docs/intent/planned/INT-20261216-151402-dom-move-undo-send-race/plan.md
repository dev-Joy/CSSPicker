# Plan: dom_move Undo 직후 Send 경합으로 되돌린 이동 전송 방지
- Intent: [INT-20261216-151402](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:14:02+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**
  - 근거: `packages/extension` 단일 패키지 내 store(types·reducer·selectors·effects)와 sidepanel `App.tsx` Undo/Redo 발신부 수정 + 테스트. `packages/shared` 계약 변경 없음, content 메시지 스키마 변경 없음.
  - Tier 1 아님: store 상태·액션 추가와 비동기 경합 테스트 설계가 필요.
  - Tier 3 아님: 공개 계약·아키텍처·브레이킹 체인지 없음.
  - 하드 게이트 후보 경로: 없음(`[배포·계약 자산 경로]` 비해당).

## 2. 실행 순서 (Steps)
1. **회귀 테스트 선행(실패 확인)** — 원 요구 IDEA-20261216-100752 경합(Undo 응답 전 Send)을 `packages/extension/lib/edit-store/dom-move.test.ts`(`:378` 인접)에 AC-1로, 대기 설정/해제를 `reducer.test.ts`에 AC-2·AC-3로 추가.
   - 검증: 현 코드에서 실패. 롤백: 테스트 변경 되돌림.
2. **상태·액션 추가** — `packages/extension/lib/edit-store/types.ts:82-91` `EditState`에 탭별 대기 필드, `INITIAL_EDIT_STATE` 초기값, 액션 유니언(`types.ts:158` 인접)에 `domMove/undoRequested`·해제 액션 추가(spec §6 초안).
   - 검증: typecheck. 롤백: 해당 파일 checkout.
3. **reducer 설정·해제** — 요청 시 설정, `domMove/historyUpdated`(같은 탭)·`tab/navigated`·타임아웃 해제 액션에서 해제(FR-1·FR-2). `reducer.ts:352-360` hiddenByUndo 처리 무변경.
   - 검증: AC-2·AC-3. 롤백: reducer checkout.
4. **차단·재확인** — `selectors.ts:32-34` 인접 `selectSendBlockReason`에 대기 사유 추가(FR-3), `effects.ts:271` sendPending 진입 시 최신 state 대기 재확인 후 "전송 0건" 반환(FR-4).
   - 검증: AC-1·AC-4, `effects.test.ts` 기존 케이스 통과. 롤백: selectors·effects checkout.
5. **발신부 연결** — `App.tsx:903`/`918` sendDomMoveUndo/Redo에서 대기 액션 dispatch + 안전 타임아웃(spec §9 A-1) 설정.
   - 검증: `App.test.tsx` 기존 케이스 통과. 롤백: App.tsx checkout.
6. **전체 검증** — §4 DoD 명령(AC-5). 환경: macOS, 런타임 재현 미수행이므로 단위 테스트로 판정.

## 3. Intent 태스크 매핑
| intent 태스크 | spec 항목 | plan Step |
| :--- | :--- | :--- |
| `- [ ] T-01 [P2] (착수 시 분해 예정)` | FR-1~FR-5, AC-1~AC-5 | Step 1~6 |
- 인계 지시(intent) 매핑: "Undo 요청 중(응답 대기) Send 경합 회귀 테스트 추가 후 구현" → Step 1 선행 후 Step 2~5.
- T-01은 착수 시 Step 단위로 분해한다.

## 4. 검증 계획 (DoD)
- **명령**
  - `pnpm --filter @csspicker/extension test`
  - `pnpm --filter @csspicker/extension typecheck`
  - `pnpm lint` (루트: `oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`)
  - `pnpm format:check` (루트: `oxfmt --check packages scripts`)
- **완료 조건**: AC-1~AC-5 충족, 위 명령 Exit 0, `packages/shared` diff 0건(AGENTS.md §4.7).
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: ① 미충족(변경 예상 파일 6개 이상 > 3, 단일 모듈 packages/), ③ 미충족(FR 5 + AC 5 = 10 > 3) / 방식: 1-pass`

## 5. 리스크 · 파급
- **R-1 (151400 충돌)**: 같은 sendPending 진입부 수정 → 순차 착수·머지 권장(151400 선행 시 그 가드 뒤에 재확인 추가).
- **R-2 (Undo 연타)**: 응답 순서 역전 시 대기 조기 해제 가능 — 탭 단위 표시로 단순화, 필요 시 후속.
- **R-3 (응답 유실)**: content 부재 시 Send 영구 차단 위험 → 안전 타임아웃·`tab/navigated` 해제(NFR-4).
- **R-4 (런타임 미검증)**: 정적 조사(HEAD `66d6200`) — 실제 왕복 지연 미측정.
- **제약 준수**: `packages/extension`만, 50 FIFO·`hiddenByUndo` 의미 유지.
- **결정 파급**: D-01(전송 시점 재확인 출발) → store 대기 상태 + 차단 + 재확인으로 확정, 대기 후 자동 전송은 비채택.
- **범위 밖**: INT-20261216-151400 및 다른 후속 NOTE.
- **미확정**: 없음(A-1 타임아웃 권장값 1000ms는 spec §9 가정).

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1 경합 회귀 테스트 - 실패 확인] --> B[Step 2 EditState 대기 필드 + 액션]
  B --> C[Step 3 reducer 설정/해제]
  C --> D[Step 4 selectSendBlockReason 사유 + sendPending 재확인]
  D --> E[Step 5 App.tsx Undo/Redo 발신부 dispatch + 타임아웃]
  E --> F[Step 6 test / typecheck / lint / format:check]
  F -->|Pass| G[조건부-실행 1-pass 정합성 검증]
  F -->|Fail| C
```
