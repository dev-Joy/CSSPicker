# Plan: 확장 공통 UI 컴포넌트 및 Wrapper 추출
- Intent: [INT-20261213-224713](intent.md) | Tier: 2 | 작성일: 2026-12-13
- Intent updated_at: 2026-12-13T22:52:43+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 2 (Standard)**
- **산정 근거**:
  - 단일 패키지(`@csspicker/extension`) 내 UI 레이어 리팩토링이며 `packages/shared` 공유 계약·데몬·MCP 서버·DB 스키마·빌드 파이프라인 변경이 없다(Tier 3 전역/아키텍처 변경 비해당).
  - 신설 공통 UI 모듈(`components/ui/*` 10개 파일) 및 기존 17+개 UI 컴포넌트 마이그레이션, 단위 테스트 작성·실행을 포함하므로 Tier 1 자명 수정 범위를 초과한다.

## 2. 실행 순서 (Steps)
### Step 1: 경량 `cn` 유틸 및 공통 UI Wrapper 컴포넌트 신설
- **대상**: `packages/extension/components/ui/` (`cn.ts`, `Button.tsx`, `ToggleButton.tsx`, `Textarea.tsx`, `Select.tsx`, `Input.tsx`, `Badge.tsx`, `Panel.tsx`, `Banner.tsx`, `index.ts`)
- **작업**:
  - `examples/vite-react19-shadcn-tw4/src/lib/cn.ts:1-6`·`Button.tsx:1-29` 패턴을 참고하되 `spec.md §6` 확정 시그니처와 직교 클래스 분리 규약(§6.3)을 적용해 신설.
  - `erasableSyntaxOnly` (`as const`), `verbatimModuleSyntax` (`import type`), `noUncheckedIndexedAccess`, React 19 `ComponentPropsWithRef`, named export 준수.
- **검증**: `pnpm --filter @csspicker/extension typecheck` (Exit Code 0)
- **롤백**: `packages/extension/components/ui/` 디렉터리 삭제(`git clean -fd packages/extension/components/ui`)

### Step 2: 공통 UI 단위 테스트 작성
- **대상**: `packages/extension/components/ui/*.test.ts` 및 `*.test.tsx`
- **작업**:
  - `cn` falsy 필터링·공백 결합, `Button` 기본 `type="button"`·`variant`/`size`/`className` 조합·`ref` 전달, `ToggleButton` `aria-pressed`·`sky`/`slate` 톤, `Textarea`/`Select`/`Input` `ref`·속성 전달, `Badge` `tone`/`size`, `Panel`/`Banner` 시맨틱 `as` 태그 및 `padding`/`density` 렌더링 테스트 작성.
- **검증**: `pnpm --filter @csspicker/extension test` (Exit Code 0)
- **롤백**: 신설 `packages/extension/components/ui/*.test.ts(x)` 삭제

### Step 3: `<button>` 12개 파일(22개) 마이그레이션
- **대상**: `BatchQueue.tsx:46-88`, `EditPanel.tsx:202-209`, `EditPromptPreview.tsx:39-45`, `QueueItemRow.tsx:150-216`, `PairingBanner.tsx:52-62`, `PickToolbar.tsx:12-24`, `HoverPinToggle.tsx:49-59`, `PreviewEmulationToggle.tsx:33-36,52-60,69-81`, `KeywordSegment.tsx:20-32`, `PlainControlsSection.tsx:138-151`, `Breadcrumb.tsx:45-54`, `AdvancedOptions.tsx:21-40`
- **작업**:
  - 22개 `<button>`을 `Button` 또는 `ToggleButton`으로 치환.
  - `PreviewEmulationToggle.tsx:33-36`(`rounded` 누락), `KeywordSegment.tsx:20-32`·`PlainControlsSection.tsx:138-151`(`rounded`·패딩·`text-[11px]` 누락) 정규화.
  - `Breadcrumb.tsx:45-54`(`bg-sky-50`·`bg-slate-100` 단언) 및 `AdvancedOptions.tsx:21-41`(full-width ghost, `hidden` 컨테이너에 display 유틸 금지) 보존 확인.
- **검증**: `pnpm --filter @csspicker/extension test` && `pnpm --filter @csspicker/extension typecheck`
- **롤백**: `git checkout -- packages/extension/components/` (Step 3 수정 파일 원복)

### Step 4: 폼 입력(`Textarea` 4곳 · `Select` 3곳 · `Input` 2곳) 마이그레이션
- **대상**:
  - `Textarea`: `NoteInput.tsx:20-28`, `StyleRequestInput.tsx:20-29`, `RawCssInput.tsx:21-29`, `EditPromptPreview.tsx:31-38` (`ref` 전달 필수)
  - `Select`: `UnitSelect.tsx:15-31`, `EditPanel.tsx:132-148`, `HoverPinToggle.tsx:60-73`
  - `Input`: `DeclarationRow.tsx:60-67` (`type="text"`), `PlaygroundNumberField.tsx:50-60` (`type="number"`)
- **작업**:
  - 대상 9곳을 공통 `Textarea`·`Select`·`Input`으로 치환.
  - `RangeInput.tsx:37-47`(`RangeInput.test.tsx:119` 단언), checkbox 4곳(`EditPanel.tsx:194-199`, `QueueItemRow.tsx:126-132`, `InstanceImpactBadge.tsx:29-34`, `PlainControlsSection.tsx:105-110`), radio 1곳(`ScopeSelector.tsx:80-89`) 무변경 확인.
- **검증**: `pnpm --filter @csspicker/extension test` && `pnpm --filter @csspicker/extension typecheck`
- **롤백**: Step 4 수정 파일 `git checkout -- <files>`

### Step 5: 표시·레이아웃(`Badge` 7파일 13곳 · `Panel` 7파일 7곳 · `Banner` 6파일 9곳) 마이그레이션
- **대상**:
  - `Badge`: `StatusBadge.tsx:42-83`, `DeclarationRow.tsx:46,49-53`, `AdvancedOptions.tsx:32-38`, `Breadcrumb.tsx:56-58`, `EditPanel.tsx:112-117`, `PlainControlsSection.tsx:36-38`, `PlaygroundNumberField.tsx:63-68`
  - `Panel`: `BatchQueue.tsx:43` (`<section>`), `EditPanel.tsx:99-102` (`<section>`), `HoverPinToggle.tsx:43-46` (`<section>`), `ScopeSelector.tsx:71` (`<fieldset>`, `min-w-0` 보존), `QueueItemRow.tsx:64-67` (`<li>`), `DeclarationRow.tsx:42` (`<div>`), `AdvancedOptions.tsx:20` (`<div>`, `padding="none"`)
  - `Banner`: `PairingBanner.tsx:17-22,28-36,41-63`, `entrypoints/sidepanel/App.tsx:905-912,969-971`, `InstanceImpactBadge.tsx:23-40`, `ScopeSelector.tsx:102-112`, `HoverPinToggle.tsx:85-91`, `PreviewEmulationToggle.tsx:88-90`
- **작업**: 각 사용처를 `Badge`·`Panel`·`Banner`로 치환하고 시맨틱 태그·`role="status"`·`min-w-0`·`padding="none"`을 보존한다.
- **검증**: `pnpm --filter @csspicker/extension test` && `pnpm --filter @csspicker/extension typecheck`
- **롤백**: Step 5 수정 파일 `git checkout -- <files>`

### Step 6: 전체 품질 게이트 검증
- **대상**: `@csspicker/extension` 전체 및 저장소 린트/포맷/불변 규칙
- **작업**: 단위 테스트·타입체크·확장 빌드·린트·포맷 검사 및 범위 밖 패키지(`packages/daemon`, `packages/mcp-server`, `packages/shared`, `examples/`) 무변경 확인.
- **검증**:
  - `pnpm --filter @csspicker/extension test`
  - `pnpm --filter @csspicker/extension typecheck`
  - `pnpm --filter @csspicker/extension build`
  - `pnpm lint`
  - `pnpm format:check`
- **롤백**: 결함 발견 시 해당 Step으로 회귀 수정(최대 3회 루프)

### Step 7: 공통 자산 인덱스 갱신
- **대상**: `docs/code-asset-index/COMPONENTS.md`
- **작업**: 신설 `packages/extension/components/ui/*` 자산(`cn`, `Button`, `ToggleButton`, `Textarea`, `Select`, `Input`, `Badge`, `Panel`, `Banner`)의 경로·역할·주요 Props를 카탈로그에 반영.
- **검증**: `docs/code-asset-index/COMPONENTS.md` 경로·심볼 대조 및 UTF-8 No BOM·순수 LF 확인
- **롤백**: `git checkout -- docs/code-asset-index/COMPONENTS.md`

## 3. Intent 태스크 매핑
> 현재 `intent.md`에는 `- [ ] T-01 [P2] (착수 시 분해 예정)`만 등록되어 있으며, `planned` → `active` 전이(착수) 시 아래 매핑대로 `T-01`~`T-07`로 분해한다.

| Intent 태스크 | Plan Step | 관련 FR / AC |
| :--- | :--- | :--- |
| `T-01` (착수 시 `T-01`~`T-02` 분해) | Step 1 ~ Step 2 | FR-1, FR-2, FR-3, FR-4, FR-5, FR-6 / AC-1, AC-5 |
| `T-01` (착수 시 `T-03` 분해) | Step 3 | FR-2 / AC-2, AC-5 |
| `T-01` (착수 시 `T-04` 분해) | Step 4 | FR-3 / AC-3, AC-5 |
| `T-01` (착수 시 `T-05` 분해) | Step 5 | FR-4 / AC-4, AC-5 |
| `T-01` (착수 시 `T-06` 분해) | Step 6 | NFR-1~NFR-5 / AC-5, AC-6, AC-7 |
| `T-01` (착수 시 `T-07` 분해) | Step 7 | FR-6 / AC-8 |

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A 기록 4필드)**:
  `게이트: 조건부-실행 / 근거: 다중 컴포넌트 공통 UI 추출 및 기존 17+개 컴포넌트 마이그레이션(FR/AC 전수 대조) / 방식: 1-pass / 미검증: 해당 없음`
- **검증 명령어 및 통과 기준**:

| 검증 항목 | 실행 명령 | 통과 기준 |
| :--- | :--- | :--- |
| 단위 테스트 (신규 + 기존 회귀) | `pnpm --filter @csspicker/extension test` | Exit Code 0 (`Breadcrumb.test.tsx:54-55`, `RangeInput.test.tsx:119`, `ScopeSelector.test.tsx:135` 포함 전수 통과) |
| 타입 체크 | `pnpm --filter @csspicker/extension typecheck` | Exit Code 0 (`erasableSyntaxOnly`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess` 위반 0건) |
| 확장 빌드 | `pnpm --filter @csspicker/extension build` | Exit Code 0 (WXT + Tailwind v4 번들 정상 생성) |
| 린트 | `pnpm lint` | Exit Code 0 |
| 포맷 검사 | `pnpm format:check` | Exit Code 0 |
| 범위·불변 규칙 점검 | `git diff --name-only` 및 `scripts/verify-invariants.mjs:62-75` 기준 확인 | `packages/daemon`·`mcp-server`·`shared`·`examples/` 변경 0건, Node 내장 모듈 import 0건, `innerHTML`/`dangerouslySetInnerHTML` 0건 |

- **완료 조건 (DoD)**:
  - `zAgent-code-tester` 위 표 전 항목 Pass 보고 수신.
  - `zAgent-conformance-reviewer` 1-pass `PASS` 또는 비차단 근거 1줄이 기재된 `PASS_WITH_NOTES` 판정.
  - `docs/code-asset-index/COMPONENTS.md` 갱신 완료.

## 5. 리스크 · 파급
- **경량 `cn` 충돌 파급**: `tailwind-merge` 미도입(폐기 대안)으로 인해 동일 Tailwind 유틸리티 그룹이 중복 전달될 경우 CSS 우선순위 충돌 가능 → `spec.md §6.3` 직교 클래스 분리 규약 준수 및 `size="none"`/`padding="none"`으로 해결.
- **기존 테스트 클래스 문자열 단언 파급**:
  - `Breadcrumb.test.tsx:54-55` (`bg-sky-50`, `bg-slate-100`)
  - `RangeInput.test.tsx:119` (`toBe('w-full accent-slate-700 disabled:opacity-40')`)
  - `ScopeSelector.test.tsx:135` (`min-w-0`)
  - 대응: `RangeInput`·checkbox 4곳·radio 1곳은 공통 `Input` 비대상으로 보존하고, `Breadcrumb`·`ScopeSelector`는 Step 3·Step 5 직후 즉시 테스트 실행으로 회귀 차단.
- **범위 밖 침범 방지**: `packages/daemon`, `packages/mcp-server`, `packages/shared`, `examples/` 및 `THIRD_PARTY_NOTICES.md`는 변경하지 않는다(확정 결정: 외부 의존성 0건, 단일 Wrapper 패턴, 핵심 반복 UI 일괄 추출).
- **시맨틱·접근성 파급**: `Panel`(`<section>`/`<fieldset>`/`<li>`/`<div>`)·`Banner`(`<section>`/`<div>`/`<p>`, `role="status"`)·`AdvancedOptions.tsx:41`(`hidden` 요소 display 유틸 금지)을 각 Step 검증 항목으로 강제.

## 6. 실행 흐름
```mermaid
flowchart TD
    S0["Spec/Plan Gate 통과 (본 문서)"] --> S1["Step 1: components/ui/* 신설 (cn + 8개 Wrapper + index)"]
    S1 --> S2["Step 2: components/ui/*.test.ts(x) 작성 및 테스트"]
    S2 --> S3["Step 3: button 12파일 22개 마이그레이션"]
    S3 --> S4["Step 4: Textarea 4 / Select 3 / Input 2 마이그레이션"]
    S4 --> S5["Step 5: Badge 13 / Panel 7 / Banner 9 마이그레이션"]
    S5 --> S6["Step 6: test / typecheck / build / lint / format:check"]
    S6 -->|실패 시 최대 3회 루프| S3
    S6 -->|Pass| S7["Step 7: docs/code-asset-index/COMPONENTS.md 갱신"]
    S7 --> S8["zAgent-conformance-reviewer 1-pass (조건부-실행)"]
    S8 -->|PASS| S9["완료 보고 및 사용자 확인 후 done 전이"]
```
