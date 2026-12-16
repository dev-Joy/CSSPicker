# Plan: SPA 해시/URL 변경 시 dom_move DOM 순서 미원복 보정
- Intent: [INT-20261216-151401](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:19:38+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**
  - 근거: `packages/extension` 단일 패키지 내 수정(overlay `dom-move-history.ts` revertAll 옵션, content `install-content.ts` PREVIEW_CLEAR, 필요 시 사이드패널 안내 확인 + 테스트). `packages/shared` 계약 변경 없음, 메시지 스키마는 기존 `warning?` 재사용.
  - Tier 1 아님: 이력 모듈 동작 옵션 추가와 content 처리 순서 변경이 함께 필요하며 런타임 미확인 리스크가 있음.
  - Tier 3 아님: 공개 계약·아키텍처·브레이킹 체인지 없음(기존 Reset 경로 동작 유지).
  - 하드 게이트 후보 경로: 없음(`[배포·계약 자산 경로]` 비해당).

## 2. 실행 순서 (Steps)
1. **회귀 테스트 선행(실패 확인)** — 원 요구 IDEA-20261216-100751 기준으로 `packages/extension/lib/messages/install-content.test.ts:267` 부근에 AC-1~AC-3 케이스, `packages/extension/lib/overlay/dom-move-history.test.ts`에 AC-4 케이스 추가.
   - 검증: 신규 케이스가 현 코드에서 실패. 롤백: 테스트 변경 되돌림.
2. **revertAll 건너뛰기 옵션** — `packages/extension/lib/overlay/dom-move-history.ts:265-286`에 옵션 추가: 옵션 시 undo `DOM_MOVE_DETACHED_WARNING`(`:7-8`) 실패 항목 건너뛰고 계속, `MoveHistoryResetOutcome`(`:44-48`)에 `skipped?` 반환, 옵션 미사용 시 274-277 중단 유지(FR-2·FR-3). 안내 문구 상수 추가(`:16-17` 인접).
   - 검증: AC-4, 기존 `dom-move-history.test.ts` 통과. 롤백: 해당 파일 checkout.
3. **PREVIEW_CLEAR 원복** — `packages/extension/lib/messages/install-content.ts:526-543` 핸들러에서 `domMoveController?.disable()`(536) 다음, `domMoveHistory?.clear()`(537) 이전에 revertAll(건너뛰기) 호출(FR-1).
   - 검증: AC-1, 기존 `install-content.test.ts:267` 통과. 롤백: 해당 파일 checkout.
4. **조건부 안내 발신** — skipped ≥ 1일 때만 DOM_MOVE_HISTORY_UPDATED에 warning 담아 발신(기존 `:411-430` 발신 패턴 재사용, FR-4). 사이드패널 `App.tsx:773-774`·`:1296-1300` 경로로 표시되는지 확인(R-2 순서 확인 포함).
   - 검증: AC-2·AC-3, `App.test.tsx:351` 통과. 롤백: Step 3·4 변경 checkout.
5. **Reset 경로 무변경 확인** — `install-content.ts:418` revertAll 호출은 옵션 없이 유지(E-6).
   - 검증: `install-content.test.ts:960` 통과.
6. **전체 검증** — §4 DoD 명령(AC-5·AC-6). 환경: macOS, 런타임 재현 미수행이므로 단위 테스트로 판정하고 R-1은 후속 수동 확인 후보로 보고.

## 3. Intent 태스크 매핑
| intent 태스크 | spec 항목 | plan Step |
| :--- | :--- | :--- |
| `- [ ] T-01 [P2] (착수 시 분해 예정)` | FR-1~FR-5, AC-1~AC-6 | Step 1~6 |
- 인계 지시(intent) 매핑: "`install-content.test.ts:267` 부근에 내비게이션 시 원복/안내 회귀 테스트 추가 후 구현" → Step 1 선행 후 Step 2~4.
- T-01은 착수 시 Step 단위로 분해한다.

## 4. 검증 계획 (DoD)
- **명령**
  - `pnpm --filter @csspicker/extension test`
  - `pnpm --filter @csspicker/extension typecheck`
  - `pnpm lint` (루트: `oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`)
  - `pnpm format:check` (루트: `oxfmt --check packages scripts`)
- **완료 조건**: AC-1~AC-6 충족, 위 명령 Exit 0, `packages/shared` diff 0건(AGENTS.md §4.7).
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: ① 미충족(변경 예상 파일 4개 이상 > 3, 단일 모듈 packages/), ③ 미충족(FR 5 + AC 6 = 11 > 3) / 방식: 1-pass`

## 5. 리스크 · 파급
- **R-1 (런타임 미확인)**: 내비게이션 시점(status 'loading')에 content·DOM 생존 여부 미확인 — 풀 페이지 로드면 무동작(NFR-3), SPA/hash면 유효.
- **R-2 (안내 순서)**: TAB_NAVIGATED → resetSelection(`App.tsx:885`)과 HISTORY_UPDATED warning 도착 순서로 notice가 덮일 수 있음 → Step 4에서 확인, 필요 시 테스트로 고정.
- **R-3 (라우터 재렌더)**: 원복 직후 SPA 재렌더로 효과가 사라질 수 있음 — 사용자 결정 범위 내 허용.
- **R-4 (Reset 회귀)**: revertAll 기본 동작 변경 시 Reset 경로 회귀 → 옵션 방식으로 격리, `install-content.test.ts:960`로 고정.
- **제약 준수**: `packages/extension`만, 메시지 추가 시 extension 내부 계층(AGENTS.md §4-1), 전체 리로드와 SPA 구분.
- **결정 파급**: D-01 및 사용자 결정(원복 + 건너뛰기 + 조건부 안내) — "안내만 표시" 대안 기각.
- **범위 밖**: 다른 후속 NOTE 6건·출처 intent 재개.
- **미확정**: 없음(가정 A-1~A-3은 spec §9).

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1 회귀 테스트 추가 - 실패 확인] --> B[Step 2 revertAll 건너뛰기 옵션 + skipped]
  B --> C[Step 3 PREVIEW_CLEAR에서 clear 이전 revertAll]
  C --> D{skipped >= 1?}
  D -->|예| E[Step 4 HISTORY_UPDATED warning 발신 → notice Banner]
  D -->|아니오| F[안내 없음]
  E --> G[Step 5 Reset 경로 무변경 확인]
  F --> G
  G --> H[Step 6 test / typecheck / lint / format:check]
  H -->|Pass| I[조건부-실행 1-pass 정합성 검증]
  H -->|Fail| B
```
