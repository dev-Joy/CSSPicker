# Plan: 사이드패널 긴 소스 경로 줄바꿈 미적용으로 가로 넘침
- Intent: [INT-20261206-005537](intent.md) | Tier: 2 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T01:00:17+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- Tier 2 (Standard) — 근거: 3개 이내 컴포넌트(`QueueItemRow`·`EditPanel`·`ScopeSelector`) className 변경 + 회귀 테스트 추가, 단일 패키지(`packages/extension`), 공유 계약 무변경, `[배포·계약 자산 경로]` 변경 0건.
- 교차 검증: 로직 변경 0이나 F-E 레이아웃 회귀 가능성과 테스트 추가가 있어 Tier 1(자명 변경) 하향 불가 — 오케스트레이터 사전 등급 Tier 2와 일치.
- 하드 게이트 후보 신규 경로: 없음.

## 2. 실행 순서 (Steps)
- Step 0 (재현·기준 확인): 원 요구("컴포넌트위치가 너무 길면 … width로 뻗어져나가고") 재현 조건 확인 — 환경 teraplan(http://localhost:5173), 정의 위치 `/Users/dev-juhee/dev-Joy/teraplan/src/components/ZBCButton.tsx:160:8`, 큐 행 "반영 중"(claimed). 검증: 대상 라인 `QueueItemRow.tsx:71-78`·`EditPanel.tsx:73-78`·`ScopeSelector.tsx:69` 현 상태 확인. 롤백: 해당 없음(읽기 전용).
- Step 1 (FR-1): `packages/extension/components/QueueItemRow.tsx:71-78` 정의 위치 `<code>`(또는 감싼 `<span>`)에 `[overflow-wrap:anywhere]`(대체: `break-all`) 추가, 필요 시 상위 flex 체인에 `min-w-0`. 검증: `QueueItemRow.test.tsx`에 200자 이상 경로 테스트 추가(클래스 존재·`truncate` 부재·전체 텍스트 노출). 롤백: 해당 파일 `git checkout`.
- Step 2 (FR-2): `packages/extension/components/EditPanel.tsx:75` `<span className="ml-1 text-slate-400">`에 동일 클래스 추가. 검증: `EditPanel.test.tsx`에 동일 형식 테스트 추가. 롤백: 해당 파일 `git checkout`.
- Step 3 (FR-3, 조건부): `ScopeSelector.test.tsx` 또는 브라우저에서 200자 이상 slotSelector로 `ScopeSelector.tsx:69` `<fieldset>` 폭 확장 재현 → 재현 시 `<fieldset>`에 `min-w-0`, `:93` 설명 `<span>`에 동일 줄바꿈 클래스 추가 + 테스트 추가 / 미재현 시 무변경·보고 1줄. 롤백: 해당 파일 `git checkout`.
- Step 4 (검증): `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`, `pnpm format:check` exit 0 + `git diff --stat packages/shared` 0건.
- Step 5 (브라우저 확인, AC-2): 실브라우저에서 200자 이상 경로 표시 시 `scrollWidth <= clientWidth` 확인(`ego-browser → Aside MCP → 프로젝트 E2E(Playwright)` 순 폴백, 불가 시 사유 보고).

## 3. Intent 태스크 매핑
- T-01 [P2] (착수 시 분해 예정) → Step 0~5 전체(FR-1·FR-2·FR-3, AC-1·AC-2·AC-3). 태스크 세분화는 착수(`planned`→`active`) 시 `zAgent-intent-manager`가 수행.
- 인계 지시 매핑: "`ScopeSelector.tsx:69` `<fieldset>` 폭 확장 여부 먼저 재현 확인" → Step 3 / "spec·plan 산출 후 구현, Tier 산정은 `zAgent-code-planner`" → §1·§6.

## 4. 검증 계획 (DoD)
- 단위: `pnpm --filter @csspicker/extension test` exit 0 (AC-1 신규 테스트 포함).
- 타입·린트·포맷: `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`, `pnpm format:check` exit 0 (AC-3).
- 브라우저: 200자 이상 경로에서 `scrollWidth <= clientWidth` (AC-2), 재현 환경은 spec §9 환경·재현.
- 계약 불변: `packages/shared` diff 0건.
- 게이트: 조건부-실행 / 근거: 저위험 ③ 미충족(FR 3건·AC 3건 = 6 > 3; ① 파일 ≤3·단일 모듈 `packages/extension`은 구현 후 실제 수치 확정 — 테스트 파일 포함 시 최대 6개로 ①도 미충족 가능, ② tester Pass는 구현 후 확정) / 방식: 1-pass

## 5. 리스크 · 파급
- 문제·영향: 사이드패널 가로 넘침으로 가독성 저하·가로 스크롤 — 해결 실패 시 사용자 체감 결함 지속.
- 제약: shared 계약·`formatSourceLocation` 출력 불변, `AGENTS.md §4` 준수, UTF-8 No BOM·LF.
- 결정: D-01(원자 A 단독 분리), D-02(`break-all`/`[overflow-wrap:anywhere]`, 기각 truncate), D-S1(전역 style.css 대신 국소 클래스).
- 범위 밖: 메모 단독 전송(INT-20261206-005538), `QueueItemRow.tsx:56` 기존 truncate.
- R-1: jsdom 레이아웃 미계산 → 단위 테스트는 클래스 단언, 수치는 실브라우저(AC-2).
- R-2: flex 부모 `min-w-0` 누락 시 줄바꿈 미동작 → Step 1~3에서 부모 체인 확인.
- R-3: `break-all` 가독성 저하 → `[overflow-wrap:anywhere]` 우선.
- 가정: A-1(상단 truncate 유지), A-2(AC 분리 해석) — spec §9.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0[Step 0 재현·기준 확인] --> S1[Step 1 QueueItemRow 정의 위치 줄바꿈 + 테스트]
  S1 --> S2[Step 2 EditPanel 소스 위치 줄바꿈 + 테스트]
  S2 --> S3{Step 3 ScopeSelector fieldset 폭 확장 재현?}
  S3 -- 예 --> S3a[fieldset min-w-0 + 설명 줄바꿈 + 테스트]
  S3 -- 아니오 --> S3b[무변경·보고 1줄]
  S3a --> S4[Step 4 test·typecheck·lint·format:check]
  S3b --> S4
  S4 --> S5[Step 5 브라우저 scrollWidth <= clientWidth]
  S5 --> G[§A 조건부-실행 1-pass 정합성 검증]
```
