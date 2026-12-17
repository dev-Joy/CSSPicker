# Plan: Undo로 숨긴 dom_move 초안의 Redo 불가 후 메모리 정리
- Intent: [INT-20261216-151404](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T22:33:54+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: 단일 패키지(`packages/embed/lib/edit-store/`) 리듀서 상태 로직 변경 + 회귀 테스트. 메시지 스키마·`packages/shared` 계약 변경 없음(Tier 3 아님), 상태 제거 조건 판단과 151403 상호작용이 포함되어 자명 변경(Tier 1) 아님.
- 하드 게이트 후보: 해당 없음(`[배포·계약 자산 경로]` 미포함).

## 2. 실행 순서 (Steps)
0. **Step 0 — 선행 조건 확인**: spec §10 Q-1 확정(HITL). 권장안대로면 INT-20261216-151403 완료(그리고 151406) 후 착수. 검증: 151403 상태 확인. 롤백: 해당 없음.
1. **Step 1 — 카운트 반영 경로 확인(확정 사실 대조)**: `packages/embed/embed/InspectorPanel.tsx:437-442`(COMMITTED, 422 분기)·`:449, 454-465`(HISTORY_UPDATED)가 `packages/embed/lib/edit-store/types.ts:158` `'domMove/historyUpdated'`로 수렴함을 확인한다(A-02). 검증: 반영 지점 1곳(reducer case 352). 롤백: 해당 없음(읽기).
2. **Step 2 — 회귀 테스트 선작성(실패 확인)**: `packages/embed/lib/edit-store/dom-move.test.ts:48` describe 'edit-store dom_move integration'에 AC-01(redoCount 0 → 숨김 초안 제거)·AC-02(redoCount ≥ 1 보존, 다른 탭 불변) 케이스 추가. 검증: 신규 AC-01 실패, AC-02 통과. 롤백: 테스트 케이스 삭제.
3. **Step 3 — 리듀서 정리 로직 구현**: `packages/embed/lib/edit-store/reducer.ts:352-367` `domMove/historyUpdated` case(토글부 `:357-366` 인접)에서 `redoCount === 0`이면 해당 탭 `hiddenByUndo: true` dom_move 초안 제거. 제거 대상 0건이면 기존 상태 반환(NFR-02). 검증: Step 2 테스트 전부 통과. 롤백: `git checkout -- packages/embed/lib/edit-store/reducer.ts`.
4. **Step 4 — 패키지 검증**: §4 DoD 명령. 검증: Exit 0. 롤백: Step 3 되돌림.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); HEAD 8f83bd0 embed 기준 재매핑(c8595e9 이후). 원 요구 IDEA-20261216-100754.

## 3. Intent 태스크 매핑
| Intent 태스크 | Steps | FR/AC |
| :--- | :--- | :--- |
| `- [ ] T-01 [P2] (착수 시 분해 예정)` | Step 0~4 | FR-01~03 / AC-01~03 |
- 인계 지시 반영: 회귀 테스트(Step 2) 선행 후 구현(Step 3).

## 4. 검증 계획 (DoD)
- `pnpm --filter @csspicker/embed test`
- `pnpm --filter @csspicker/embed typecheck`
- (보조) `pnpm lint`(루트 package.json:14), `pnpm format:check`(루트 package.json:18)
- `packages/shared` 변경 없음 → 전체 `pnpm test`·`pnpm typecheck` 불요(AGENTS.md §4-7).
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: 저위험 ③ 미충족(FR 3건·AC 3건 = 6 > 3) / 방식: 1-pass`
  - 판정 경로: 1호 ✗(코드 diff) → 2호 ✗(Tier 2) → 3호 ✗(Tier 3·배포 자산·공개 계약·브레이킹·보안·사용자 요청 해당 없음) → 4호 Tier 2. 저위험 ① 예상 변경 파일 2개(reducer.ts·dom-move.test.ts)·단일 모듈 `packages/embed` 충족 예상, ② 테스트 Pass 착수 후 판정, ③ 미충족.

## 5. 리스크 · 파급
- **R-01 메시지 순서**: embed 동기 인메모리 체인으로 비동기 역전 위험은 낮으나 `provider.tsx:101-104` 중첩 dispatch 순서 존재 → Undo→카운트 순서 회귀 테스트로 고정.
- **R-02 제약 위반 위험**: Redo 가능 초안 제거 금지(intent 제약) → AC-02로 차단.
- **공통 접점(근거 (d))**
  - INT-20261216-151403: 151403 send/success 후 `install-content.ts:428` HISTORY_UPDATED는 keep 없으면 redoCount 0 → 151403 E-2(hiddenByUndo 미전송 항목 Redo용 보존)와 충돌. `reducer.ts` setTabMoveCounts 주변(151404 352-367, 151403 217-227)·`dom-move.test.ts`(151404 48, 151403 335) 동시 수정 → 병합 충돌 주의. 중첩 dispatch 순서 문제도 양쪽 영향.
  - INT-20261216-151406: `dom-move-history.ts` 동일 파일(본 intent 수정 없음, redo 비움 지점 168/241/281/291 참조만).
- **권장 실행 순서: 151403 → 151406 → 151404** — 151403 선행 이유: 151403이 send/success 시 비전송 이동(숨김 초안 포함)을 keep으로 보존해야 HISTORY_UPDATED의 redoCount가 실제 Redo 가능 여부를 반영하고, 그래야 본 intent의 `redoCount === 0` 정리가 Redo 가능 숨김 초안을 지우지 않는다(E-06). 151406은 151403의 clear(keep) 의미 위에서 evicted 처리를 합의하므로 그 사이에 둔다.
- **파급**: 화면(`selectors.ts:15`)·전송 경로 불변. 결정 D-01(정리 시점 추가)·D-02(embed 기준) 준수, 범위 밖(다른 140844 후속 NOTE·shared 계약·tabs 연결) 미접촉.
- 미확정: spec §10 Q-1 1건, 가정 A-01·A-02는 spec §9(확정).

## 6. 실행 흐름
```mermaid
flowchart TD
  P[Step 0 Q-1 확정 / 151403 선행 확인] --> A[Step 1 카운트 반영 경로 확인]
  A --> B[Step 2 회귀 테스트 선작성]
  B --> C[Step 3 redoCount 0 시 숨김 초안 제거]
  C --> D{Step 4 embed test/typecheck}
  D -- Pass --> E[정합성 게이트 조건부-실행 1-pass]
  D -- Fail --> C
  E --> F[완료 보고]
```
