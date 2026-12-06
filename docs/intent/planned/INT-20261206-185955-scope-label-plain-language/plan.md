# Plan: scope 선택·영향 인스턴스 확인·skip 사유 라벨 문구 쉬운 말 개편
- Intent: [INT-20261206-185955](intent.md) | Tier: 2 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: ① 단일 패키지(`packages/extension`) 내 UI 표시 문구 및 단위 테스트 수정으로 `packages/shared` 공개 계약·데몬·MCP·보안 경계 변경 없음, ② 단, 변경 대상이 핵심 컴포넌트 3개 + (Q2 시) 보조 모듈 2개 + 대응 단위 테스트 4~6개(총 7~11개 파일)로 Tier 1 기준을 초과하며 `docs/intent/` 연계 FR 6건·AC 6건 검증이 필요.
- **교차 검증**: 구현 착수 시 `zAgent-code-planner`가 Q1~Q3 확정 결과(특히 Q1 (B) 선택 시 `App.tsx` prop 배선 추가 여부)에 따라 Tier 2 유지 여부를 교차 검증한다.
- **하드 게이트 후보 신규 경로**: 없음(`[배포·계약 자산 경로]` 변경 0건).

## 2. 실행 순서 (Steps)
- **Step 0 (사전 확정 확인, 읽기 전용)**: 원 요구(`[IDEA-20261206-010025]`)와 `spec.md §10` Q1~Q3의 사용자 확정 답변을 확인하고 최종 문구 대응표를 고정한다. `git status`로 작업 트리(`QueueItemRow.tsx` 등 `INT-20261206-005538` 관련 미커밋 변경 여부)를 확인한다. 검증: `git status`. 롤백: 해당 없음.
- **Step 1 (`ScopeSelector.tsx` 문구 개편 및 필요 시 공통 scope 라벨 맵 분리)**:
  - Q2 (A) 확정 시 `packages/extension` 내부에 `Record<ChangeScope, string>` 라벨 상수(named export)를 정의하거나 재사용해 `ScopeSelector.tsx`와 `QueueItemRow.tsx` 간 용어 드리프트를 방지한다.
  - `packages/extension/components/ScopeSelector.tsx:34,36-66,70,71-98,99-111`의 `fiberMissingReason`, legend, 3종 옵션 라벨·위치·설명·툴팁, 영향 배너 문구를 확정 대응표대로 수정한다(`:93` `[overflow-wrap:anywhere]`, `data-scope-option`, `data-instance-impact`, `input[value]` 불변).
  - Q1 (B) 확정 시에만 `App.tsx:1161-1168`에서 선택 요소 라벨 prop을 전달하도록 최소 배선한다.
  - 검증: `pnpm --filter @csspicker/extension test -- ScopeSelector.test.tsx` (Step 4 테스트 갱신과 함께 통과). 롤백: `git checkout -- packages/extension/components/ScopeSelector.tsx`.
- **Step 2 (`InstanceImpactBadge.tsx` · `StatusBadge.tsx` 문구 개편)**:
  - `packages/extension/components/InstanceImpactBadge.tsx:24-27,35-38`의 배지·체크박스 라벨을 확정 대응표대로 수정한다(`data-instance-badge="true"`, `:17-19` `null` 반환 조건, `:20` `suffix` 불변).
  - `packages/extension/components/StatusBadge.tsx:45-49`의 `"실패:"` 앞 라벨만 Q3 확정 문구로 교체한다(`data-skip-reason="true"`, `{skipReason}` 원문 무가공, `:15-21` 상태 라벨 맵 불변).
  - 검증: `pnpm --filter @csspicker/extension test -- InstanceImpactBadge.test.tsx StatusBadge.test.tsx` (Step 4와 연동). 롤백: `git checkout -- packages/extension/components/InstanceImpactBadge.tsx packages/extension/components/StatusBadge.tsx`.
- **Step 3 (보조 문구 통일 — Q2 (A) 확정 시 실행, Q2 (B) 시 생략)**:
  - `packages/extension/components/QueueItemRow.tsx:73,84-85`의 scope 표시와 권장 안내 문구를 확정 쉬운 말로 통일한다(`summaryOf(item)`은 절대 수정하지 않음).
  - `packages/extension/lib/edit-store/selectors.ts:28,47`의 `selectSendBlockReason` 반환 문구와 `selectImpact` 반환 문구를 확정 쉬운 말로 통일한다.
  - 검증: `pnpm --filter @csspicker/extension test -- QueueItemRow.test.tsx selectors.test.ts EditPanel.test.tsx`. 롤백: `git checkout -- packages/extension/components/QueueItemRow.tsx packages/extension/lib/edit-store/selectors.ts`.
- **Step 4 (단위 테스트 단언 갱신)**:
  - `ScopeSelector.test.tsx:20-22,42,60-62,75,86,105-106`(긴 `slotSelector` `:109-131` `[overflow-wrap:anywhere]` 회귀 유지), `InstanceImpactBadge.test.tsx:37-38,54`, `EditPanel.test.tsx:124`, `StatusBadge.test.tsx:16,27` 및 (Q2 (A) 시) `QueueItemRow.test.tsx:96,133`, `selectors.test.ts:98-101`의 문구 단언을 확정 문구에 맞게 갱신한다.
  - 검증: `pnpm --filter @csspicker/extension test`. 롤백: 대상 `*.test.ts(x)` `git checkout`.
- **Step 5 (패키지·루트 정적·테스트·빌드 검증 및 정합성 검증)**:
  - `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build`, `pnpm lint`, `pnpm format:check` 전부 Exit 0 확인.
  - `git diff --stat`으로 `packages/extension/` 외 파일 무변경 확인.
  - `zAgent-conformance-reviewer` 1-pass 정합성 검증 실행.

## 3. Intent 태스크 매핑
- `intent.md` 현행 태스크: `T-01 [P2] (착수 시 분해 예정)` → 본 계획 Step 1~5 전체.
- 착수(`planned` → `active`) 시 아래 원자적 태스크로 분해 권장:
  - `T-01 [P2]` `ScopeSelector.tsx` 쉬운 말 개편(+ 공통 scope 라벨 맵, Step 1)
  - `T-02 [P2]` `InstanceImpactBadge.tsx`·`StatusBadge.tsx` 쉬운 말 개편 (Step 2)
  - `T-03 [P2]` 보조 문구(`QueueItemRow.tsx`·`selectors.ts`) 통일 — Q2 (A) 확정 시 (Step 3)
  - `T-04 [P2]` `packages/extension` 단위 테스트 단언 갱신 (Step 4)
  - `T-05 [P2]` 테스트·타입·빌드·린트·포맷 및 정합성 검증 (Step 5)
- `intent.md` `- 인계 지시:` 순서(`specplan` 산출 → `zAgent-researcher` 위치 확인 → 문구 대응표 확정 → 구현) = 완료(선행 2단계) → Step 0(문구 확정) → Step 1~5(구현·검증).

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 미충족 저위험 조건 ①(변경 파일 7~11개 > 3개) · ③(docs/intent/ 연계, FR 6건·AC 6건 > 3건) / 방식: 1-pass
- **Tier 2 DoD**:
  - `pnpm --filter @csspicker/extension test` Exit 0 (AC-1~AC-4 전원 통과, 긴 `slotSelector` `[overflow-wrap:anywhere]` 회귀 포함)
  - `pnpm --filter @csspicker/extension typecheck` Exit 0
  - `pnpm --filter @csspicker/extension build` Exit 0 (`wxt build && node scripts/verify-manifest.mjs`)
  - `pnpm lint` 및 `pnpm format:check` Exit 0 (AC-6)
  - `git diff` 범위가 `packages/extension/`에 한정되고 `ChangeScopeSchema`·`data-*`·`input[value]`·`skipReason` 원문 무가공 불변식 유지 (AC-5)
  - `zAgent-conformance-reviewer` 1-pass `PASS` 또는 비차단 근거 기재 `PASS_WITH_NOTES`

## 5. 리스크 · 파급
- **R-1 (비버튼 요소 오안내)**: `"버튼"` 하드코딩 시 `div`·`span`·카드 등에서 오안내 → Step 0에서 Q1 확정(범용 쉬운 말 고정 권장)으로 차단.
- **R-2 (화면 내 용어 불일치)**: `QueueItemRow.tsx:73,84-85`·`selectors.ts:28,47` 미개편 시 기존 전문 용어 잔존 → Step 0에서 Q2 확정(일괄 통일 권장)으로 제어.
- **R-3 (좁은 사이드패널 줄바꿈 깨짐)**: 문구 길이 증가 시 오버플로 위험 → 간결한 문구 유지 및 `ScopeSelector.tsx:93` `[overflow-wrap:anywhere]` 보존 + `ScopeSelector.test.tsx:109-131` 회귀 확인.
- **R-4 (`INT-20261206-005538` 병행 충돌)**: `QueueItemRow.tsx`의 `summaryOf(item)`은 `005538` 수정 예정 → Step 3에서 `:73,84-85`만 최소 수정하고 `summaryOf` 무변경.
- **결정·제약 반영**: D-01(1건=1 intent), D-02(`StatusBadge.tsx:45-49` `"실패:"` 라벨 개편 통합 / 폐기 대안: `005538` 환원), `AGENTS.md §2`(UTF-8 No BOM·LF)·`§3`(Surgical Changes)·`§4.5`·`§4.7`.
- **범위 밖·미확정**: scope 동작·계약(`ChangeScopeSchema`·영향 계산)·`packages/shared`·`daemon`·`mcp-server`·`e2e/`·`StatusBadge` 상태 라벨(`:15-21`)·`summaryOf(item)` 변경 금지. `spec.md §10` Q1~Q3는 구현 착수 전 HITL 확정 필수.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["Step 0: spec §10 Q1~Q3 확정 · 작업 트리 확인"] --> S1["Step 1: ScopeSelector 문구 개편 (+ 공통 라벨 맵)"]
  S1 --> S2["Step 2: InstanceImpactBadge · StatusBadge 문구 개편"]
  S2 --> Q2{"Q2: 보조 문구 포함?"}
  Q2 -->|"(A) 포함"| S3["Step 3: QueueItemRow · selectors 보조 문구 통일"]
  Q2 -->|"(B) 제외"| S4["Step 4: extension 단위 테스트 단언 갱신"]
  S3 --> S4
  S4 --> S5["Step 5: test · typecheck · build · lint · format:check"]
  S5 --> G{"정합성 게이트 조건부-실행 (1-pass)"}
  G -->|PASS| DONE["완료 보고 (Spec/Plan 구현 완료)"]
  G -->|FAIL| S1
```
