# Plan: embed 미도달 레거시 코드 정리
- Intent: [INT-20261225-003524](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:42:12+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 2 (Standard)**
- **산정 근거**:
  - `@csspicker/embed` 단일 패키지 내 다중 파일 삭제(프로덕션 17파일 1,554줄 + 전용 테스트 15파일 2,284줄)와 3개 파일 국소 수정(`styles.css`, `schemas.ts`, `schemas.test.ts`)이 포함되므로 Tier 1(단순/경미)을 초과한다.
  - 반면 `@csspicker/shared` 공개 계약, 데몬/MCP 통신, 번들 상한(`build-embed.mjs:18` `570 * 1024`), 런타임 패널 UI 동작은 일체 변경하지 않으므로 Tier 3(구조적·전역 변경)에는 해당하지 않는다.
  - `AGENTS.md §4.7`에 따라 단일 패키지 수정 검증(`pnpm --filter @csspicker/embed typecheck`, `test`, `build`)으로 무결성을 입증할 수 있다.

## 2. 실행 순서 (Steps)
원 요구(`IDEA-20261224-114758`, `99.8%` `562,057/563,200B` 번들 포화는 `D-01` 제외, 미도달 20파일 중 `D-02` 3파일 유지)와 기준 HEAD `0679905`(`intent.md` 기재 `06d96d3`) 사실을 바탕으로 아래 6단계로 원자 실행한다.

### Step 1: 착수 직전 정적 import 추적 재확인
- **작업**: `packages/embed/embed/main.ts` 기준 정적 import 추적(테스트·`testing/`·`env.d.ts` 제외)을 재실행해 `spec.md §3.1` 17파일의 살아있는 프로덕션 참조가 0건이고, `§3.3` 테스트 15파일에 살아있는 코드 혼재가 0건인지 재확인한다.
- **검증**: 미도달 목록이 20파일(유지 3 + 삭제 17)과 일치하고 신규 참조가 0건임을 확인.
- **롤백**: 읽기 전용 단계(롤백 불필요).

### Step 2: 미도달 프로덕션 17파일(1,554줄) 삭제
- **대상**:
  - `packages/embed/components/`: `DeclarationRow.tsx`(88), `PairingBanner.tsx`(58), `UnitSelect.tsx`(33), `ValueSlider.tsx`(68)
  - `packages/embed/lib/background/`: `feature-router.ts`(36), `message-router.ts`(169), `pairing-storage-init.ts`(33)
  - `packages/embed/lib/bridge/`: `isolated-bridge.ts`(68), `main-world-bridge.ts`(73)
  - `packages/embed/lib/chrome/`: `pairing-auto.ts`(72), `sidepanel-action.ts`(15), `tabs-activity.ts`(13)
  - `packages/embed/lib/debugger/`: `preview-emulation.ts`(202)
  - `packages/embed/lib/diff/`: `keyword-options.ts`(22), `slider-range.ts`(47)
  - `packages/embed/lib/messages/`: `background-router.ts`(498)
  - `packages/embed/lib/pairing/`: `read-pair-token.ts`(59)
- **주의**: `D-02` 3파일(`AgentRunStatus.tsx`, `agent-run-state.ts`, `use-agent-run.ts`)은 절대 삭제하지 않는다.
- **검증**: `git status --short packages/embed/`로 17파일 삭제 및 `D-02` 3파일 무변경 확인.
- **롤백**: `git checkout -- packages/embed/`

### Step 3: 전용 테스트 15파일(2,284줄) 삭제
- **대상**:
  - `packages/embed/components/`: `DeclarationRow.test.tsx`(280), `PairingBanner.test.tsx`(44), `UnitSelect.test.tsx`(31), `ValueSlider.test.tsx`(97)
  - `packages/embed/lib/background/`: `feature-router.test.ts`(72), `message-router.test.ts`(238), `pairing-storage-init.test.ts`(67)
  - `packages/embed/lib/bridge/`: `world-bridges.test.ts`(129)
  - `packages/embed/lib/chrome/`: `pairing-auto.test.ts`(62), `sidepanel-action.test.ts`(25)
  - `packages/embed/lib/debugger/`: `preview-emulation.test.ts`(207)
  - `packages/embed/lib/diff/`: `keyword-options.test.ts`(48), `slider-range.test.ts`(41)
  - `packages/embed/lib/messages/`: `background-router.test.ts`(838)
  - `packages/embed/lib/pairing/`: `read-pair-token.test.ts`(105)
- **주의**: `D-02` 테스트 3파일(`AgentRunStatus.test.tsx`, `agent-run-state.test.ts`, `use-agent-run.test.ts`)은 절대 삭제하지 않는다.
- **검증**: `git status --short packages/embed/`로 15파일 삭제 및 `D-02` 테스트 3파일 무변경 확인.
- **롤백**: `git checkout -- packages/embed/`

### Step 4: `packages/embed/embed/styles.css:5-8` `@source not` 4줄 제거
- **작업**: `packages/embed/embed/styles.css`(166줄)에서 `:5-8`의 4줄(`DeclarationRow.tsx`, `PairingBanner.tsx`, `UnitSelect.tsx`, `ValueSlider.tsx`)만 제거한다.
- **주의**: `:4`의 `@source not '../components/AgentRunStatus.tsx';`는 `D-02` 유지 대상이므로 반드시 보존한다.
- **검증**: `git diff packages/embed/embed/styles.css`로 삭제 4줄·`:4` 유지·UTF-8 No BOM/LF 확인.
- **롤백**: `git checkout -- packages/embed/embed/styles.css`

### Step 5: `packages/embed/lib/messages/schemas.ts` 미사용 export 2개 및 테스트 정리
- **작업**:
  - `packages/embed/lib/messages/schemas.ts`(1,071줄)에서 `parseTabNavigated`(`:656-657`)와 `parsePreviewEmulationResult`(`:755-769`)를 제거한다.
  - 위 제거로 미사용이 되는 `type PreviewEmulationResult`(`:54`), `type TabNavigatedPayload`(`:67`), `PREVIEW_EMULATION_ERRORS`(`:731-736`)를 함께 제거한다.
  - `parseSetPreviewEmulation`(`:738-753`) 및 나머지 살아있는 export는 유지한다.
  - `packages/embed/lib/messages/schemas.test.ts`(`:23`, `:29`, `:230-231`, `:311`, `:318`, `:328`, `:335`)에서 제거된 export 2개의 import와 테스트 케이스만 삭제한다(`:28,308,315,325` `parseSetPreviewEmulation` 테스트는 유지).
- **검증**: `pnpm --filter @csspicker/embed typecheck` 및 `pnpm --filter @csspicker/embed test`로 컴파일·테스트 통과 확인.
- **롤백**: `git checkout -- packages/embed/lib/messages/schemas.ts packages/embed/lib/messages/schemas.test.ts`

### Step 6: 패키지 전체 검증 및 최종 무결성 대조
- **작업**: `pnpm --filter @csspicker/embed typecheck`, `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed build`를 순서대로 실행하고, `embed/main.ts` 정적 import 추적을 재실행해 `D-02` 3파일 외 미도달 0건 및 `inspector.iife.js` 상한(`570 * 1024` = `583,680` bytes) 내 빌드를 확인한다.
- **검증**: 3개 명령 모두 Exit Code 0, `spec.md §8` AC-1~AC-6 전 항목 충족, 인코딩(UTF-8 No BOM·순수 LF) 확인.
- **롤백**: 문제 발견 시 `git checkout -- packages/embed/` 또는 해당 Step별 개별 복원.

## 3. Intent 태스크 매핑
`intent.md` 현재 상태는 `- [ ] T-01 [P1] (착수 시 분해 예정)` 단일 플레이스홀더 상태이므로, `active` 전이 시 아래 매핑대로 분해한다.

| 계획 Step | `intent.md` 태스크 매핑 (`active` 전이 시 분해안) | 대응 AC |
| :--- | :--- | :--- |
| Step 1 | `T-01 [P1]` 착수 전 `embed/main.ts` 정적 import 추적 재확인 | AC-5 |
| Step 2 | `T-02 [P1]` 미도달 프로덕션 17파일(1,554줄) 삭제 (`D-02` 3파일 유지) | AC-1, AC-2 |
| Step 3 | `T-03 [P1]` 전용 테스트 15파일(2,284줄) 삭제 (`D-02` 3파일 유지) | AC-1, AC-2 |
| Step 4 | `T-04 [P1]` `packages/embed/embed/styles.css:5-8` `@source not` 4줄 제거 (`:4` 유지) | AC-3 |
| Step 5 | `T-05 [P1]` `schemas.ts` 미사용 export 2개·보조 심볼 3건 및 `schemas.test.ts` 정리 | AC-4 |
| Step 6 | `T-06 [P1]` `@csspicker/embed` typecheck·test·build 및 최종 도달성 검증 | AC-5, AC-6 |

## 4. 검증 계획 (DoD)
- **정적 분석 · 타입체크**: `pnpm --filter @csspicker/embed typecheck` (Exit Code 0)
- **단위 테스트**: `pnpm --filter @csspicker/embed test` (Exit Code 0, 살아있는 모듈 테스트 및 `D-02` 테스트 3파일 전체 통과)
- **패키지 빌드**: `pnpm --filter @csspicker/embed build` (Exit Code 0, `packages/embed/dist/inspector.iife.js` ≤ `570 * 1024` = `583,680` bytes; 번들 크기 감소는 완료 기준 아님)
- **브라우저 검증**: 비대상 (Tier 2 및 런타임 UI·번들 동작 무변경, `spec.md NFR-1`)
- **도달성·보존 대조**: `embed/main.ts` 정적 import 추적 결과 `D-02` 3파일 외 미도달 0건, `styles.css:4` 보존, `build-embed.mjs:18` 및 `done/INT-20261224-125449-embed-state-feedback-clarity/` 무변경 확인
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: Tier 2 embed 미도달 레거시 파일 17건·전용 테스트 15건 삭제(공개 계약·번들 동작 무변경) / 방식: 1-pass`

## 5. 리스크 · 파급
- **결정 및 범위 경계 (`D-01`·`D-02`)**: 번들 포화 해소(`ab96c68`, `565,211B` / `583,680B`)·번들 상한 변경(`570 * 1024`)·의존성 교체·UI 변경은 범위 밖이다. `D-02` 기각 대안(헤드리스 실행 UI 3파일 함께 삭제 / 패널에 다시 연결)을 혼동해 `AgentRunStatus.tsx`·`agent-run-state.ts`·`use-agent-run.ts` 또는 `styles.css:4`를 건드리지 않는다.
- **`schemas.ts` 파급**: `packages/embed/lib/messages/schemas.ts`(1,071줄)는 `InspectorPanel`·`main-world/install.ts`·`use-style-request-preview.ts`가 사용하므로 파일 삭제가 아니라 명시된 2개 export(`parseTabNavigated`, `parsePreviewEmulationResult`)와 미사용 심볼 3건만 국소 제거한다. `parseSetPreviewEmulation`(`:738-753`)은 `background-router.ts` 삭제 후 프로덕션 0건이 되나 최소 변경 원칙에 따라 유지하고 후속 정리 후보로 남긴다.
- **`INT-20261224-125449` 파급 해소**: 이미 `docs/intent/done/INT-20261224-125449-embed-state-feedback-clarity/`로 완료 전이(`plan.md:105`·`result.md:60`에서 `AgentRunStatus`·`ValueSlider` 미마운트 제외 완료)되었으므로 `ValueSlider.tsx` 삭제에 따른 타 intent 수정 파급은 없다.
- **롤백 전략**: 전 변경이 `packages/embed/` 단일 패키지에 국한되므로 이상 발생 시 `git checkout -- packages/embed/`로 즉시 원복 가능하다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: embed/main.ts 정적 import 추적 재확인"] --> S2["Step 2: 미도달 프로덕션 17파일 삭제 (D-02 3파일 유지)"]
  S2 --> S3["Step 3: 전용 테스트 15파일 삭제 (D-02 3파일 유지)"]
  S3 --> S4["Step 4: styles.css:5-8 4줄 제거 (:4 유지)"]
  S4 --> S5["Step 5: schemas.ts 미사용 export 2개 및 schemas.test.ts 정리"]
  S5 --> S6["Step 6: @csspicker/embed typecheck · test · build 실행"]
  S6 --> G["정합성 검증 (조건부-실행 1-pass)"]
  G --> D["완료 보고 및 사용자 확인 후 done 전이"]
```
