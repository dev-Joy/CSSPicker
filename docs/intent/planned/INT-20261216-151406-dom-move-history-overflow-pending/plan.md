# Plan: 소스 해석 대기(≤300ms) 중 이동 이력 50건 초과 시 큐 누락 보정
- Intent: [INT-20261216-151406](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:14:06+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: `packages/extension/lib/overlay/` 2개 모듈(dom-move-history·dom-move-controller)의 상태 전이·비동기 타이밍 로직 변경 + 조합 회귀 테스트. `packages/shared` 상수 값 불변·메시지 스키마 변경 없음(Tier 3 아님), 비동기 경합 판단이 포함되어 Tier 1 아님.
- 하드 게이트 후보: 해당 없음(`[배포·계약 자산 경로]` 미포함, packages/shared 참조만).

## 2. 실행 순서 (Steps)
1. **Step 1 — 조합 회귀 테스트 선작성(재현)**: `packages/extension/lib/overlay/dom-move-controller.test.ts:184` describe 'pre-commit history changes (FR-09.4)'에 AC-01(해석 대기 중 50건 초과 → 첫 이동 onCommit 호출) 추가. 검증: 현재 코드에서 실패(누락 재현). 롤백: 테스트 삭제.
2. **Step 2 — 이력 evicted 기록**: `packages/extension/lib/overlay/dom-move-history.ts:160-164` trimUndoStack에서 shift 결과 moveId를 evicted 집합에 기록(push `:167-172`·redo `:213` 경로 공통), `:51` `MoveEntryState`에 `'evicted'` 추가, `:66` stateOf 반영, clear·revertAll에서 초기화, 크기 상한 `MAX_DOM_MOVE_HISTORY`. 테스트 AC-02(`dom-move-history.test.ts:120` 인접). 검증: history 테스트 통과. 롤백: 파일 되돌림.
3. **Step 3 — controller finish 분기**: `packages/extension/lib/overlay/dom-move-controller.ts:384-389`에서 `'absent'`만 return, `'evicted'`는 onCommit 진행 + evicted 소비. `stateOf` 호출처 전수 확인. 검증: Step 1·AC-03(`dom-move-controller.test.ts:224`) 통과. 롤백: 파일 되돌림.
4. **Step 4 — 패키지 검증**: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`. 검증: Exit 0(`install-content.test.ts:931-1020` 포함). 롤백: Step 2~3 되돌림.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); 50건 초과와 300ms 대기 조합 미실측 → Step 1로 재현. 원 요구 IDEA-20261216-100756.

## 3. Intent 태스크 매핑
| Intent 태스크 | Steps | FR/AC |
| :--- | :--- | :--- |
| `- [ ] T-01 [P2] (착수 시 분해 예정)` | Step 1~4 | FR-01~04 / AC-01~04 |
- 인계 지시 반영: 조합 회귀 테스트(Step 1) 선행 후 구현(Step 2~3).

## 4. 검증 계획 (DoD)
- `pnpm --filter @csspicker/extension test`
- `pnpm --filter @csspicker/extension typecheck`
- (보조) `pnpm lint`, `pnpm format:check`
- `packages/shared` 미수정 → 전체 `pnpm test`·`pnpm typecheck` 불요. 단, 상수 변경으로 범위가 바뀌면 AGENTS.md §4-2 순서와 전체 `pnpm test`·`pnpm typecheck` 필수(범위 밖).
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: 저위험 조건 ① 미충족(예상 변경 파일 4개: dom-move-history.ts·dom-move-controller.ts·각 테스트), ③ 미충족(FR 4건·AC 4건 = 8 > 3) / 방식: 1-pass`
  - 판정 경로: 1호 ✗(코드 diff) → 2호 ✗(Tier 2) → 3호 ✗(Tier 3·배포 자산·공개 계약(packages/shared 값 불변)·브레이킹·보안·사용자 요청 해당 없음) → 4호 Tier 2.

## 5. 리스크 · 파급
- **R-01 유니언 확장 누락**: `stateOf` 호출처가 `'evicted'`를 잘못 처리 → typecheck·호출처 전수 확인(Step 3).
- **R-02 clear 억제 회귀**: evicted 초기화 누락 시 clear된 이동이 커밋됨 → AC-03 유지 테스트.
- **R-03 메모리**: evicted 기록 누적 → 소비 시 제거·clear 초기화·상한(NFR-02).
- **파급**: 결정 D-01(extension 측 보정, 상수 변경 기각) 준수. 이력 상한 50·FIFO 의미 유지(제약). 범위 밖(shared 상수·다른 140844 NOTE) 미접촉. 미확정 0건.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1 조합 회귀 테스트 선작성 실패 확인] --> B[Step 2 trim evicted 기록·stateOf evicted]
  B --> C[Step 3 finish: absent만 억제 evicted는 onCommit]
  C --> D{Step 4 extension test/typecheck}
  D -- Fail --> B
  D -- Pass --> E[정합성 게이트 조건부-실행 1-pass]
```
