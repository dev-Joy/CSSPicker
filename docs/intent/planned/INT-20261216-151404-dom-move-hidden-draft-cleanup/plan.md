# Plan: Undo로 숨긴 dom_move 초안의 Redo 불가 후 메모리 정리
- Intent: [INT-20261216-151404](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:14:04+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: 단일 패키지(`packages/extension/lib/edit-store/`) 리듀서 상태 로직 변경 + 회귀 테스트. 메시지 스키마·`packages/shared` 계약 변경 없음(Tier 3 아님), 상태 제거 조건 판단이 포함되어 자명 변경(Tier 1) 아님.
- 하드 게이트 후보: 해당 없음(`[배포·계약 자산 경로]` 미포함).

## 2. 실행 순서 (Steps)
1. **Step 1 — 카운트 반영 경로 확인**: `packages/extension/entrypoints/sidepanel/App.tsx:740-745`(COMMITTED historyCounts)·HISTORY_UPDATED 수신부에서 리듀서로 카운트가 반영되는 액션(`packages/extension/lib/edit-store/types.ts:158` `'domMove/historyUpdated'`)을 확인한다. 검증: 반영 지점 1곳 이상 식별. 롤백: 해당 없음(읽기).
2. **Step 2 — 회귀 테스트 선작성(실패 확인)**: `packages/extension/lib/edit-store/dom-move.test.ts:47` describe 'edit-store dom_move integration'에 AC-01(redoCount 0 → 숨김 초안 제거)·AC-02(redoCount ≥ 1 보존, 다른 탭 불변) 케이스 추가. 검증: 신규 AC-01 실패, AC-02 통과. 롤백: 테스트 케이스 삭제.
3. **Step 3 — 리듀서 정리 로직 구현**: 카운트 반영 case에서 `redoCount === 0`이면 해당 탭 `hiddenByUndo: true` dom_move 초안 제거(`packages/extension/lib/edit-store/reducer.ts`, 토글부 `:357-366` 인접). 제거 대상 0건이면 기존 상태 반환(NFR-02). 검증: Step 2 테스트 전부 통과. 롤백: reducer.ts 변경 되돌림(`git checkout -- packages/extension/lib/edit-store/reducer.ts`).
4. **Step 4 — 패키지 검증**: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`. 검증: Exit 0. 롤백: Step 3 되돌림.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`). 원 요구 IDEA-20261216-100754.

## 3. Intent 태스크 매핑
| Intent 태스크 | Steps | FR/AC |
| :--- | :--- | :--- |
| `- [ ] T-01 [P2] (착수 시 분해 예정)` | Step 1~4 | FR-01~03 / AC-01~03 |
- 인계 지시 반영: 회귀 테스트(Step 2) 선행 후 구현(Step 3).

## 4. 검증 계획 (DoD)
- `pnpm --filter @csspicker/extension test`
- `pnpm --filter @csspicker/extension typecheck`
- (보조) `pnpm lint`, `pnpm format:check`
- daemon·shared 변경 없음 → `pnpm --filter @csspicker/daemon test`·전체 `pnpm test` 불요(AGENTS.md §4.7).
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: 저위험 조건 ③ 미충족(FR 3건·AC 3건 = 6 > 3) / 방식: 1-pass`
  - 판정 경로: 1호(코드 diff 있음) ✗ → 2호(Tier 2) ✗ → 3호(Tier 3·배포 자산·브레이킹·보안·사용자 요청 해당 없음) ✗ → 4호 Tier 2. 저위험 ① 예상 변경 파일 ≤3(reducer.ts·dom-move.test.ts 등)·단일 모듈 `packages/extension` 충족 예상, ② 테스트 Pass 착수 후 판정, ③ 미충족.

## 5. 리스크 · 파급
- **R-01 메시지 순서**: 늦게 도착한 `redoCount: 0`이 Redo 가능 초안을 제거할 위험 → 기존 카운트 반영 순서에 의존, Undo→카운트 순서 회귀 테스트로 고정.
- **R-02 제약 위반 위험**: Redo 가능 초안 제거 금지(intent 제약) → AC-02로 차단.
- **파급**: 화면(`selectors.ts:15`)·전송 경로 불변. 결정 D-01(정리 시점 추가) 준수, 범위 밖(다른 140844 후속 NOTE·shared 계약) 미접촉.
- 미확정 0건(spec §10 없음), 가정 A-01·A-02는 spec §9.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1 카운트 반영 경로 확인] --> B[Step 2 회귀 테스트 선작성]
  B --> C[Step 3 redoCount 0 시 숨김 초안 제거]
  C --> D{Step 4 extension test/typecheck}
  D -- Pass --> E[정합성 게이트 조건부-실행 1-pass]
  D -- Fail --> C
  E --> F[완료 보고]
```
