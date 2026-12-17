# Plan: 소스 해석 대기(≤300ms) 중 이동 이력 50건 초과 시 큐 누락 보정
- Intent: [INT-20261216-151406](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T22:33:55+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: `packages/embed/lib/overlay/` 2개 모듈(dom-move-history·dom-move-controller)의 상태 전이·비동기 타이밍 로직 변경 + 조합 회귀 테스트. `packages/shared`는 수정하지 않음(`MAX_DOM_MOVE_HISTORY` 참조만, 값 불변)·메시지 스키마 변경 없음(Tier 3 아님), 비동기 경합 판단과 151403 clear(keep) 상호작용이 포함되어 Tier 1 아님.
- 하드 게이트 후보: 해당 없음(`[배포·계약 자산 경로]` 미포함, packages/shared 참조만).

## 2. 실행 순서 (Steps)
0. **Step 0 — 선행 조건**: spec §10 Q-1 확정(HITL), 권장 순서상 INT-20261216-151403 완료 후 착수. 검증: 151403 상태·keep 의미 확인. 롤백: 해당 없음.
1. **Step 1 — 조합 회귀 테스트 선작성(재현)**: `packages/embed/lib/overlay/dom-move-controller.test.ts:184` describe 'pre-commit history changes (FR-09.4)'에 AC-01(해석 대기 중 50건 초과 → 첫 이동 onCommit 호출) 추가. 검증: 현재 코드에서 실패(누락 재현). 롤백: 테스트 삭제.
2. **Step 2 — 이력 evicted 기록**: `packages/embed/lib/overlay/dom-move-history.ts:160-164` trimUndoStack에서 shift 결과 moveId를 evicted 집합에 기록(push `:167-172`·redo `:213` 경로 공통), `:51` `MoveEntryState`에 `'evicted'` 추가, `:66`·`:303` stateOf 반영, keep 없는 clear·revertAll에서 초기화, clear(keep)(`:288-299`)는 Q-1 확정안 적용, 크기 상한 `MAX_DOM_MOVE_HISTORY`. 테스트 AC-02(`dom-move-history.test.ts:120` 인접). 검증: history 테스트 통과. 롤백: 파일 되돌림.
3. **Step 3 — controller finish 분기**: `packages/embed/lib/overlay/dom-move-controller.ts:384-389`에서 `'absent'`만 return, `'evicted'`는 onCommit 진행 + evicted 소비. `stateOf` 호출처(`:385` 유일) 확인. 검증: Step 1·AC-03(`dom-move-controller.test.ts:224`) 통과. 롤백: 파일 되돌림.
4. **Step 4 — 패키지 검증**: §4 DoD 명령. 검증: Exit 0(`install-content.test.ts:931-1020` 포함). 롤백: Step 2~3 되돌림.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); HEAD 8f83bd0 embed 기준 재매핑(c8595e9 이후); 50건 초과와 300ms 대기 조합 미실측 → Step 1로 재현. 원 요구 IDEA-20261216-100756.

## 3. Intent 태스크 매핑
| Intent 태스크 | Steps | FR/AC |
| :--- | :--- | :--- |
| `- [ ] T-01 [P2] (착수 시 분해 예정)` | Step 0~4 | FR-01~04 / AC-01~04 |
- 인계 지시 반영: 조합 회귀 테스트(Step 1) 선행 후 구현(Step 2~3).

## 4. 검증 계획 (DoD)
- `pnpm --filter @csspicker/embed test`
- `pnpm --filter @csspicker/embed typecheck`
- (보조) `pnpm lint`(루트 package.json:14), `pnpm format:check`(루트 package.json:18)
- `packages/shared` 미수정 → 전체 `pnpm test`·`pnpm typecheck` 불요(AGENTS.md §4-7). 단, 상수 변경으로 범위가 바뀌면 AGENTS.md §4-2 순서와 전체 `pnpm test`·`pnpm typecheck` 필수(범위 밖).
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: 저위험 ① 미충족(예상 변경 파일 4개 > 3: dom-move-history.ts·dom-move-controller.ts·각 테스트, 단일 모듈 packages/embed, packages/shared 미수정), ③ 미충족(FR 4건·AC 4건 = 8 > 3) / 방식: 1-pass`
  - 판정 경로: 1호 ✗(코드 diff) → 2호 ✗(Tier 2) → 3호 ✗(Tier 3·배포 자산·공개 계약(packages/shared 무수정)·브레이킹·보안·사용자 요청 해당 없음) → 4호 Tier 2.

## 5. 리스크 · 파급
- **R-01 유니언 확장 누락**: `stateOf` 호출처가 `'evicted'`를 잘못 처리 → typecheck·호출처 확인(Step 3).
- **R-02 clear 억제 회귀**: evicted 초기화 누락 시 clear된 이동이 커밋됨 → AC-03 유지 테스트.
- **R-03 메모리**: evicted 기록 누적 → 소비 시 제거·clear 초기화·상한(NFR-02).
- **공통 접점(근거 (d))**
  - INT-20261216-151403: 본 intent는 clear(288-299)·revertAll에서 evicted 집합을 비우고, 151403은 clear(keep) 의미에 의존 → keep 경로 evicted 처리 합의 필요(spec §10 Q-1, E-06). `install-content.ts` 실제 수정은 151403만(411-429), 본 intent는 참조만.
  - INT-20261216-151404: `dom-move-history.ts` 동일 파일(151404는 redo 비움 지점 168/241/281/291 참조만).
- **권장 실행 순서: 151403 → 151406 → 151404** — 151403 선행 이유: 151403이 `DOM_MOVE_CLEAR_HISTORY` keep(비전송 moveId ∪ 해석 대기분) 의미를 확정해야 본 intent의 clear(keep) evicted 처리(Q-1)를 그 의미에 맞춰 합의·테스트할 수 있다. 151404는 이력 카운트 정합이 끝난 뒤 정리 트리거를 얹으므로 마지막.
- **파급**: 결정 D-01(embed 측 보정, 상수 변경 기각)·D-02(embed 기준) 준수. 이력 상한 50·FIFO 의미 유지(제약). 범위 밖(shared 상수·다른 140844 NOTE) 미접촉. 미확정: spec §10 Q-1 1건.

## 6. 실행 흐름
```mermaid
flowchart TD
  P[Step 0 Q-1 확정 / 151403 선행 확인] --> A[Step 1 조합 회귀 테스트 선작성 실패 확인]
  A --> B[Step 2 trim evicted 기록·stateOf evicted·clear keep 처리]
  B --> C[Step 3 finish: absent만 억제 evicted는 onCommit]
  C --> D{Step 4 embed test/typecheck}
  D -- Fail --> B
  D -- Pass --> E[정합성 게이트 조건부-실행 1-pass]
  E --> F[후속: 151404]
```
