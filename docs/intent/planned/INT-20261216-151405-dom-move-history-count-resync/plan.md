# Plan: 사이드패널 재오픈 시 dom_move Undo/Redo 카운트 재동기화
- Intent: [INT-20261216-151405](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:14:05+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: 단일 패키지 `packages/extension` 안에서 메시지 계층(types·schemas·background-router)·content(install-content)·사이드패널(App.tsx) 3개 계층에 걸친 기능 추가. extension 내부 메시지이며 `packages/shared` 계약 변경·브레이킹 체인지 없음(Tier 3 아님).
- 하드 게이트 후보: 해당 없음(`[배포·계약 자산 경로]` 미포함, packages/shared 미변경).

## 2. 실행 순서 (Steps)
1. **Step 1 — 재현 실측(intent 인계 지시)**: 사이드패널에서 dom_move 후 패널을 닫았다 재오픈해 카운트 0 표시를 확인(재현 실패 시 중단·보고). 대상 표시 `packages/extension/entrypoints/sidepanel/App.tsx:1183-1184`. 검증: 재현 기록 1줄. 롤백: 해당 없음.
2. **Step 2 — 요청 메시지 추가**: `packages/extension/lib/messages/types.ts`에 `DOM_MOVE_HISTORY_REQUEST`·payload 타입, `packages/extension/lib/messages/schemas.ts`에 파서, `packages/extension/lib/messages/background-router.ts:89` TO_CONTENT_TYPES 등록. `DOM_MOVE_HISTORY_UPDATED`의 `:105-115`·`:117-127` 등록 여부 확인(미등록 시 등록). 검증: typecheck. 롤백: 3파일 되돌림.
3. **Step 3 — content 핸들러**: `packages/extension/lib/messages/install-content.ts`에 EDIT_CONTEXT_REQUEST 핸들러(`:286-306`)와 같은 형태로 요청 핸들러 추가 → 이력 `counts()`(`packages/extension/lib/overlay/dom-move-history.ts:65`)를 `DOM_MOVE_HISTORY_UPDATED`로 브로드캐스트, 이력 없음 시 0/0. 테스트 AC-01(`install-content.test.ts`). 검증: 해당 테스트 통과. 롤백: 핸들러·테스트 삭제.
4. **Step 4 — 사이드패널 송신**: `App.tsx:475` 활성 탭 확정·tabs.onActivated 경로에서 요청 송신. 테스트 AC-02(`App.test.tsx`). 검증: 해당 테스트 통과. 롤백: App.tsx 변경 되돌림.
5. **Step 5 — reducer 회귀 테스트**: `packages/extension/lib/edit-store/reducer.test.ts`에 AC-03(초기 `{}` → 응답 반영 후 카운트) 추가. 검증: 통과. 롤백: 테스트 삭제.
6. **Step 6 — 패키지 검증**: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`. 검증: Exit 0. 롤백: Step 2~4 되돌림.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`), 재마운트 초기화는 정적 추론(미실행) → Step 1에서 실측. 원 요구 IDEA-20261216-100755.

## 3. Intent 태스크 매핑
| Intent 태스크 | Steps | FR/AC |
| :--- | :--- | :--- |
| `- [ ] T-01 [P2] (착수 시 분해 예정)` | Step 1~6 | FR-01~04 / AC-01~04 |
- 인계 지시 반영: 실측(Step 1) → 메시지·핸들러(Step 2~4) → reducer 회귀 테스트(Step 5).

## 4. 검증 계획 (DoD)
- `pnpm --filter @csspicker/extension test`
- `pnpm --filter @csspicker/extension typecheck`
- (보조) `pnpm lint`, `pnpm format:check`
- daemon·shared 변경 없음 → `pnpm --filter @csspicker/daemon test`·전체 `pnpm test` 불요(AGENTS.md §4.7).
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: 저위험 조건 ① 미충족(예상 변경 파일 >3: types.ts·schemas.ts·background-router.ts·install-content.ts·App.tsx·테스트), ③ 미충족(FR 4건·AC 4건 = 8 > 3) / 방식: 1-pass`
  - 판정 경로: 1호 ✗(코드 diff) → 2호 ✗(Tier 2) → 3호 ✗(Tier 3·배포 자산·공개 계약(packages/shared)·브레이킹·보안·사용자 요청 해당 없음) → 4호 Tier 2.

## 5. 리스크 · 파급
- **R-01 응답 유실**: sendResponse 미지원 라우터라 재시도 없음 → 다음 커밋·Undo로 자연 보정.
- **R-02 HISTORY_UPDATED 재사용 부작용**: `App.tsx:752-775` warning 분기가 동기화 응답에 반응할 위험 → E-05 테스트로 확인, 부작용 시 신규 결과 메시지로 전환(spec A-01).
- **R-03 실측 결과 상이**: 재마운트 시 카운트 0이 재현되지 않으면 Step 2 이후 착수 보류·보고.
- **파급**: 결정 D-01(재동기화, 영속화 비채택) 준수. 범위 밖(embed·shared 계약·다른 140844 NOTE) 미접촉. 미확정 0건.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1 재오픈 카운트 0 실측] --> B{재현됨?}
  B -- 아니오 --> X[중단·보고]
  B -- 예 --> C[Step 2 DOM_MOVE_HISTORY_REQUEST 추가]
  C --> D[Step 3 content counts 브로드캐스트]
  D --> E[Step 4 사이드패널 요청 송신]
  E --> F[Step 5 reducer 회귀 테스트]
  F --> G{Step 6 extension test/typecheck}
  G -- Fail --> C
  G -- Pass --> H[정합성 게이트 조건부-실행 1-pass]
```
