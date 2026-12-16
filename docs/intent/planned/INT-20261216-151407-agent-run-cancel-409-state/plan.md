# Plan: 에이전트 실행 취소 시 409 run-not-active 응답의 run 상태 보정
- Intent: [INT-20261216-151407](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T15:14:07+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: 단일 모듈 `packages/extension/lib/agent-run/` 훅의 비동기 분기(취소→재조회→상태 반영) 추가 + 회귀 테스트. 데몬·`packages/shared` 계약 불변(Tier 3 아님), 비동기 경합(WS 이벤트·데몬 경계) 판단이 포함되어 Tier 1 아님.
- 하드 게이트 후보: 해당 없음(`[배포·계약 자산 경로]` 미포함).

## 2. 실행 순서 (Steps)
1. **Step 1 — 409 회귀 테스트 선작성**: `packages/extension/lib/agent-run/use-agent-run.test.ts:79` describe 'useAgentRun'의 `:202`('marks the run failed when cancel returns run-not-found') 인접에 AC-01·AC-02 케이스 추가(cancelRun → `{kind:'run-error', error:{code:'run-not-active'}}`, getRun 모킹). 검증: AC-01 실패(현재 status 'running' 유지). 롤백: 테스트 삭제.
2. **Step 2 — 취소 분기 구현**: `packages/extension/lib/agent-run/use-agent-run.ts:159-174` 취소 경로에 `run-not-active` 분기 추가(start 분기 `:146-149` 선례) → 배너(`:49`) 유지 + `getRun` 재조회(`packages/extension/lib/edit-store/daemon-adapter.ts:361-367`) → ok는 handleReconnect 동기화(`:183-197`) 방식 반영, run-not-found는 `run/lost`(`agent-run-state.ts:63`), 그 외 실패는 상태 유지. 검증: Step 1 테스트 통과. 롤백: `git checkout -- packages/extension/lib/agent-run/use-agent-run.ts`.
3. **Step 3 — 패키지 검증**: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`. 검증: Exit 0. 롤백: Step 2 되돌림.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`). 원 요구 IDEA-20261216-113617.

## 3. Intent 태스크 매핑
| Intent 태스크 | Steps | FR/AC |
| :--- | :--- | :--- |
| `- [ ] T-01 [P2] (착수 시 분해 예정)` | Step 1~3 | FR-01~02 / AC-01~03 |
- 인계 지시 반영: `use-agent-run.test.ts` 취소 경로 409 회귀 테스트(Step 1) 선행 후 구현(Step 2).

## 4. 검증 계획 (DoD)
- `pnpm --filter @csspicker/extension test`
- `pnpm --filter @csspicker/extension typecheck`
- (보조) `pnpm lint`, `pnpm format:check`
- 데몬 미수정 → `pnpm --filter @csspicker/daemon test` 불요(데몬 변경 발생 시에만 실행, 범위 밖). shared 미수정 → 전체 `pnpm test` 불요(AGENTS.md §4.7).
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: 저위험 조건 ③ 미충족(FR 2건·AC 3건 = 5 > 3) / 방식: 1-pass`
  - 판정 경로: 1호 ✗(코드 diff) → 2호 ✗(Tier 2) → 3호 ✗(Tier 3·배포 자산·공개 계약·브레이킹·보안·사용자 요청 해당 없음) → 4호 Tier 2. 저위험 ① 예상 변경 파일 2개(use-agent-run.ts·use-agent-run.test.ts)·단일 모듈 충족 예상, ② 테스트 Pass 착수 후 판정, ③ 미충족.

## 5. 리스크 · 파급
- **R-01 데몬 404/409 경계 미확정**: runner-service.ts 601에서 finished===true·history 미등록 순간 응답 미확정 → 재조회 비종료·404 분기(E-01·E-03)로 방어, 데몬 수정 범위 밖.
- **R-02 WS 이벤트 경합**: 재조회와 WS 종료 이벤트 동시 도착 → 둘 다 실제 종료 상태 반영으로 일관(E-02).
- **R-03 언마운트 후 dispatch**: 기존 훅 패턴 준수(NFR-02).
- **파급**: 결정 D-01(extension 측 보정, 데몬 계약 변경 기각) 준수. 범위 밖(140844 dom_move NOTE·shared 스키마) 미접촉. 미확정 0건.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1 취소 409 회귀 테스트 선작성] --> B[Step 2 run-not-active 분기]
  B --> C[배너 표시 + getRun 재조회]
  C --> D{재조회 결과}
  D -- ok --> E[handleReconnect 방식 상태 반영]
  D -- run-not-found --> F[run/lost status failed]
  D -- 기타 실패 --> G[상태 유지 WS 보정 위임]
  E --> H{Step 3 extension test/typecheck}
  F --> H
  G --> H
  H -- Fail --> B
  H -- Pass --> I[정합성 게이트 조건부-실행 1-pass]
```
