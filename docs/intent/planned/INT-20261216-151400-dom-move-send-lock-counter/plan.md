# Plan: dom_move 전송 잠금(sending) boolean 조기 해제 보정
- Intent: [INT-20261216-151400](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:19:37+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**
  - 근거: `packages/extension` 단일 패키지 내 국소 수정(이펙트 가드 1곳 + Send 버튼 비활성 4개 진입점 + 테스트). `packages/shared` 계약 변경 없음, 메시지 스키마·영속 데이터 변경 없음.
  - Tier 1 아님: 다중 파일(effects·BatchQueue·App·InspectorPanel·테스트)에 걸친 동작 변경이며 이중 전송 회귀 테스트 설계가 필요.
  - Tier 3 아님: 전역 아키텍처·공개 계약·브레이킹 체인지 없음.
  - 하드 게이트 후보 경로: 없음(`[배포·계약 자산 경로]` 비해당).

## 2. 실행 순서 (Steps)
1. **회귀 테스트 선행(실패 확인)** — 원 요구 IDEA-20261216-100750의 이중 전송 시나리오를 `packages/extension/lib/edit-store/dom-move.test.ts`(기존 `:353` 인접)에 추가: 첫 `sendPending` 미완료 중 두 번째 호출 → `send/start` 1회·전송 1회·`sending` 유지(AC-1). `BatchQueue.test.tsx`(`:31` describe 'BatchQueue')에 `sending` 시 Send 비활성(AC-2) 추가.
   - 검증: 신규 케이스가 현 코드에서 실패함을 확인. 롤백: 테스트 파일 변경 되돌림.
2. **sendPending 진입 가드** — `packages/extension/lib/edit-store/effects.ts:270-286` 진입부에 최신 state `sending === true`면 즉시 "전송 0건" 결과 반환(FR-1, spec §9 A-1·NFR-3).
   - 검증: AC-1 통과, 기존 `dom-move.test.ts:353`·`effects.test.ts:439` 통과. 롤백: `git checkout -- packages/extension/lib/edit-store/effects.ts`.
3. **BatchQueue Send 비활성** — `packages/extension/components/BatchQueue.tsx:103` Send `disabled`에 `sending` 포함(FR-2).
   - 검증: AC-2·`BatchQueue.test.tsx:104` 통과. 롤백: 해당 파일 checkout.
4. **EditPanel Send 비활성(호스트 결합)** — sidepanel `App.tsx` 1214·1251 및 embed `InspectorPanel.tsx` 598 부근 EditPanel `sendDisabled`에 전송 중 상태 OR 결합(FR-2, A-2). EditPanel 비활성 테스트 추가(AC-3).
   - 검증: AC-3 통과. 롤백: 두 호스트 파일 checkout.
5. **잠금 의미 유지 확인** — `reducer.ts:343-347`·`selectors.ts:86`·`BatchQueue.tsx:97,126` 무변경 확인(FR-3).
   - 검증: `git diff --stat`에 해당 라인 변경 0. 롤백: 해당 없음.
6. **전체 검증** — §4 DoD 명령 실행(AC-4·AC-5). 환경: macOS, 런타임 재현 미수행이므로 단위 테스트로 판정.

## 3. Intent 태스크 매핑
| intent 태스크 | spec 항목 | plan Step |
| :--- | :--- | :--- |
| `- [ ] T-01 [P2] (착수 시 분해 예정)` | FR-1~FR-4, AC-1~AC-5 | Step 1~6 |
- 인계 지시(intent) 매핑: "`dom-move.test.ts`에 이중 전송 회귀 테스트 추가 후 구현" → Step 1 선행 후 Step 2~4.
- T-01은 착수 시 Step 단위로 분해한다(intent.md 수정은 착수 시점에 수행).

## 4. 검증 계획 (DoD)
- **명령**
  - `pnpm --filter @csspicker/extension test`
  - `pnpm --filter @csspicker/extension typecheck`
  - `pnpm lint` (루트: `oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`)
  - `pnpm format:check` (루트: `oxfmt --check packages scripts`)
- **완료 조건**: AC-1~AC-5 충족, 위 명령 Exit 0, `packages/shared` diff 0건(AGENTS.md §4.7 단일 패키지 수정 범위).
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: ① 미충족(변경 예상 파일 6개 이상 > 3, 단일 모듈 packages/), ③ 미충족(FR 4 + AC 5 = 9 > 3) / 방식: 1-pass`

## 5. 리스크 · 파급
- **R-1 (오래된 state)**: 가드가 클로저 state를 읽으면 동일 프레임 이중 클릭 미차단 → 최신 state 판정(NFR-3) + AC-1 테스트.
- **R-2 (151402 충돌)**: INT-20261216-151402가 같은 sendPending 진입부 수정 예정 → 순차 착수·머지 권장.
- **R-3 (런타임 미검증)**: 정적 조사 기반(HEAD `66d6200`) — 브라우저 체감은 미검증, 필요 시 후속 수동 확인.
- **제약 준수**: `packages/extension`만 수정, `enum` 금지·`import type`(AGENTS.md §4-3), 기존 잠금 의미 유지.
- **결정 파급**: D-01 및 사용자 결정(Send 비활성 + 가드, boolean 유지) — 카운터화는 기각되어 reducer 변경 없음.
- **범위 밖**: 다른 후속 NOTE 6건·출처 intent 재개.
- **미확정**: 없음(가정 A-1·A-2는 착수 시 타입·props 확인으로 확정).

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1 회귀 테스트 추가 - 실패 확인] --> B[Step 2 sendPending 진입 가드]
  B --> C[Step 3 BatchQueue Send 비활성]
  C --> D[Step 4 EditPanel 호스트 sendDisabled 결합]
  D --> E[Step 5 잠금 의미 무변경 확인]
  E --> F[Step 6 test / typecheck / lint / format:check]
  F -->|Pass| G[조건부-실행 1-pass 정합성 검증]
  F -->|Fail| B
```
