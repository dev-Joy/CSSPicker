# Spec: 인스펙터 패널 컴포넌트·글자 크기 전반 확대
- Intent: [INT-20261217-230925](intent.md) | Status: planned | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T23:09:25+09:00

## 1. 개요
- **원 요구·출처**: "@z_skill_grill_me 버튼들 크기나 이런게 너무 작은데 글자 크기도 그렇고 전반적으로 컴포넌트들 크기를 키울 수 없나?" (출처: 대화 요청)
- **문제·영향**: CSSPicker 인스펙터 패널의 버튼·입력·셀렉트 등 공통 UI와 글자(본문 14px, 보조 11~12px, 일부 10px)가 작아 사용자가 조작·판독에 불편을 겪는다.
- **목표**: 인스펙터 패널 내부 전체를 한 단계 확대하고(본문 14px→15px, 보조 11px→12px·12px→13px, 버튼 패딩·아이콘·간격 약 1.15~1.2배, 10px 모노 10px→11px, floating/right 도킹 폭 380px→420px) 버튼·입력·셀렉트 클릭 영역 최소 높이 32px를 보장한다.
- **인계 지시**: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 산출하고 Spec/Plan Gate 통과 후 구현 파이프라인(planner → implementer → tester → §A 정합성 게이트)을 진행한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `packages/embed/components/ui/*` 공통 UI 프리미티브 8개(`Badge`, `Banner`, `Button`, `Input`, `Panel`, `Select`, `Textarea`, `ToggleButton`)의 크기·패딩·텍스트 유틸리티 클래스 확대.
- `packages/embed/embed/styles.css` 원시 값 수정: `.cp-embed-root` 본문 폰트 14px→15px(`styles.css:19-21`), floating/right 도킹 폭 380px→420px(`styles.css:46-52`, `:54-59`).
- `packages/embed/embed/InspectorPanel.tsx` 및 패널 내부에서 렌더되는 컴포넌트(전이 렌더 포함: `EditPanel`, `AdvancedOptions`, `EditPromptPreview`, `HoverPinToggle`, `InstanceImpactBadge`, `NoteInput`, `PlainControlsSection`, `KeywordSegment`, `PlaygroundNumberField`, `BatchQueue`, `QueueItemRow`, `StatusBadge`, `RawCssInput`, `StyleRequestInput`, `AgentPreviewPanel`, `Breadcrumb`, `ScopeSelector`, `ConnectionStatus`, `PreviewEmulationToggle`)의 텍스트 크기·패딩·간격 유틸리티 클래스 확대.
- 관련 단위 테스트 3파일(`packages/embed/components/ui/Button.test.tsx`, `packages/embed/components/ui/form-controls.test.tsx`, `packages/embed/components/ui/display-layout.test.tsx`)의 크기 클래스 단언 동반 갱신.
### Out-of-scope
- FAB 런처(`.cp-embed-fab`, `styles.css:24-36`, `InspectorPanel.tsx:1009-1018`) 미변경.
- 요소 선택 툴바 `PickToolbar`(`InspectorPanel.tsx:796-806`에 패널 내부 렌더되더라도 사용자 선택으로 제외)·`PickToolbar.tsx:85` 미변경.
- 페이지 오버레이 인라인 CSS(`packages/embed/lib/overlay/highlight.ts:16-39`, `packages/embed/lib/overlay/layer-menu.ts:32-53`·`55-69`, `packages/embed/lib/overlay/drop-indicator.ts:19-31`) 미변경.
- 패널 미사용 5컴포넌트(`AgentRunStatus`, `DeclarationRow`, `PairingBanner`, `UnitSelect`, `ValueSlider`, `styles.css:3-8` `@source not` 제외 대상) 미변경.
- `packages/shared` 계약 변경 없음.
- Tailwind v4 `@theme`·CSS 변수·폰트 토큰 신설 금지 — `embed/styles.css` 원시 값과 컴포넌트 유틸리티 클래스를 개별 수정한다.

## 3. 영향 시스템 · 모듈 · 데이터
- **빌드·스타일 주입 경로**: `packages/embed/embed/embed-app.tsx:85` `const detachStyles = applyShadowStyles(doc, shadow, readEmbedCss());` / `packages/embed/embed/shadow-styles.ts:4-23` adoptedStyleSheets 우선, `<style>` 폴백. `styles.css`는 `packages/embed/scripts/build-embed.mjs:39-47` Vite build(`:40` `plugins: [tailwindcss()],`)에서 `:72` `__CSSPICKER_EMBED_CSS__: JSON.stringify(css),`로 번들에 인라인된다.
- **Tailwind 설정**: `packages/embed/embed/styles.css:1` `@import 'tailwindcss' source(none);` / `:2` `@source '../components';` / `@source not`(`:3` `@source not '../components/**/*.test.{ts,tsx}';`, `:4` `AgentRunStatus.tsx`, `:5` `DeclarationRow.tsx`, `:6` `PairingBanner.tsx`, `:7` `UnitSelect.tsx`, `:8` `ValueSlider.tsx`, `:9` `@source './**/*.{ts,tsx}';`, `:10` `@source not './**/*.test.{ts,tsx}';`), `:12-15` `:host { all: initial; display: block; }`. `@theme`·CSS 변수(`--*`)·폰트 토큰 없음. `packages/embed/package.json:17` `"@tailwindcss/vite": "^4.3.5",` / `:23` `"tailwindcss": "^4.3.5",`.
- **루트 폰트**: `packages/embed/embed/styles.css:19-21` `.cp-embed-root` `font:` / `14px system-ui,` / `sans-serif;`(3줄 분할).
- **도킹 폭/높이**: `styles.css:46-52` `[data-dock='floating']`(`:49` `width: min(380px, calc(100vw - 24px));`, `:50` `max-height: min(70vh, 640px);`) / `:54-59` `[data-dock='right']`(`:58` `width: min(380px, calc(100vw - 24px));`) / `:61-67` `[data-dock='bottom']`(`:65` `max-height: 60vh;`).
- **패널 컨테이너**: `packages/embed/embed/InspectorPanel.tsx:732` `<div className="cp-embed-root">` / `:734-740` `<section className="cp-embed-panel space-y-3 p-3 text-sm" data-cp-embed-panel="" data-dock={dock}>`. `text-sm`은 `:735` 1곳뿐이며 `text-base`/`text-lg` 없음. 헤더 dock 버튼 `:745-760`(`:751` `px-1.5 py-0.5 text-[10px]`), collapse 버튼 `:762-770`(`:766` `px-1.5 py-0.5 text-[10px]`).
- **프리미티브 크기 클래스(현재 값)**:
  - `packages/embed/components/ui/Button.tsx:19` `xs: 'inline-flex items-center justify-center rounded px-1.5 py-0.5 text-[11px]',` / `:20` `sm: 'inline-flex items-center justify-center rounded px-2 py-1 text-[11px]',` / `:21` `md: 'inline-flex items-center justify-center rounded px-3 py-1 text-xs',` / `:35` `size = 'sm',`
  - `packages/embed/components/ui/Input.tsx:8` `xs: 'px-1 py-0.5 text-[11px]',` / `:9` `sm: 'px-1.5 py-0.5 text-xs',` / `:19` `export function Input({ size = 'sm', mono = false, className, ...props }: InputProps) {`
  - `packages/embed/components/ui/Select.tsx:8` `xs: 'px-1 py-0.5 text-[11px]',` / `:9` `sm: 'px-1 py-0.5 text-xs',`
  - `packages/embed/components/ui/Textarea.tsx:8` `sm: 'p-1 text-[10px]',` / `:9` `md: 'px-2 py-1 text-xs',` / `:22` `className={cn(BASE, TEXTAREA_SIZES[size], mono && 'font-mono', className)}`
  - `packages/embed/components/ui/Badge.tsx:20` `xs: 'rounded px-1 text-[10px]',` / `:21` `sm: 'rounded px-1.5 py-0.5 text-[10px]',` / `:32` `export function Badge({ tone = 'neutral', size = 'xs', className, ...props }: BadgeProps) {`
  - `packages/embed/components/ui/Banner.tsx:21` `default: 'rounded p-2 text-xs',` / `:22` `compact: 'rounded px-1.5 py-0.5 text-[11px]',`
  - `packages/embed/components/ui/Panel.tsx:14` `sm: 'p-1.5',` / `:15` `md: 'p-2',` (기본 `md`는 `:30`)
  - `packages/embed/components/ui/ToggleButton.tsx:21-23` Button 래퍼(자체 크기 클래스 없이 `size` 전달)
  - 프리미티브에 명시적 min-height/높이 클래스 없음. `packages/embed/components/ui/index.ts:1-21` 8개 named export.
- **패널 내 렌더 컴포넌트**: `InspectorPanel.tsx:4-12` import, 렌더 `ConnectionStatus`(`:774`), `PreviewEmulationToggle`(`:776-782`, `cdpAvailable={false}`), `Banner`(`:785,790,833,1002`), `PickToolbar`(`:796-806`, 범위 밖), `AgentPreviewPanel`(`:808-822`), `Breadcrumb`(`:838-843`), `ScopeSelector`(`:844-851`), `EditPanel`(`:855-877`), `BatchQueue`(`:882-913`), `Button`(`:946,975` size=xs), `Input`(`:962`), `NoteInput.tsx:19`, `StatusBadge.tsx:42`, `HoverPinToggle.tsx:92,127`.
- **텍스트 크기 분포**: 10px 비테스트 9파일(`InspectorPanel.tsx:751,766`, `NoteInput.tsx:19`, `StatusBadge.tsx:42`, `PreviewEmulationToggle.tsx:108`, `AgentPreviewPanel.tsx:85`, `HoverPinToggle.tsx:92,127`, `ui/Badge.tsx:20,21`, `ui/Textarea.tsx:8`; 제외 `AgentRunStatus.tsx:115`), 11px 20파일(패널 사용 17파일 — `ui/Button.tsx:19,20`, `ui/Input.tsx:8`, `ui/Select.tsx:8`, `ui/Banner.tsx:22`, `EditPanel.tsx:81,82,86,90,110,150,173,194,200,236,256`, `QueueItemRow.tsx:96,99,112,123,131,141,152,262,323`, `PlainControlsSection.tsx:48,105,135,153`, `StyleRequestInput.tsx:16,31,32`, `RawCssInput.tsx:19,31,33`, `BatchQueue.tsx:112,131`, `EditPromptPreview.tsx:31,45`, `HoverPinToggle.tsx:58`, `AdvancedOptions.tsx:29`, `ScopeSelector.tsx:73`, `PlaygroundNumberField.tsx:48`, `NoteInput.tsx:16`, `AgentPreviewPanel.tsx:135`, `InspectorPanel.tsx:921,923,928`; 제외 `AgentRunStatus.tsx:91,98,104,110`, `DeclarationRow.tsx:54,84`), 12px(`text-xs`) `InspectorPanel.tsx:825,853,917`, `ui/Button.tsx:21`, `ui/Input.tsx:9`, `ui/Select.tsx:9`, `ui/Textarea.tsx:9`, `ui/Banner.tsx:21`, `EditPanel.tsx:79,148`, `QueueItemRow.tsx:93`, `BatchQueue.tsx:85`, `ScopeSelector.tsx:72`, `Breadcrumb.tsx:22,27`, `ConnectionStatus.tsx:58`, `AgentPreviewPanel.tsx:112`(범위 밖 `PickToolbar.tsx:85`), 14px(`text-sm`) `InspectorPanel.tsx:735` 1곳뿐.
- **10px 모노 호출**: `EditPromptPreview.tsx:32-38`(`size="sm"`까지, `mono`는 `:39`), `AgentPreviewPanel.tsx:215-216`(`size="sm"`).
- **원시 컨트롤**: `EditPanel.tsx:237-242` 체크박스, `ScopeSelector.tsx:81-90` 라디오(`className="mt-0.5"`), `PlainControlsSection.tsx:106` 체크박스, `InstanceImpactBadge.tsx:31` 체크박스, `QueueItemRow.tsx:263` 체크박스, `AdvancedOptions.tsx:24,29` Button `size="none"`+`px-2 py-1 text-[11px]`, `RangeInput.tsx:18` 높이/패딩 클래스 없음. `h-*`/`min-h-*`는 `ConnectionStatus.tsx:59` `h-2 w-2`(점)뿐.
- **단위 테스트 단언(동반 수정 대상)**: `packages/embed/components/ui/Button.test.tsx:19` `px-2`, `:20` `py-1`, `:21` `text-[11px]`(sm) / `:35` `px-3`, `:36` `text-xs`(md) / `:42` JSX `className="... px-2 py-1.5"`, `:49` `toContain('px-2 py-1.5')`, `:50` `inline-flex` 미포함 / `form-controls.test.tsx:22` `p-1`, `:23` `text-[10px]`, `:24` `font-mono`(Textarea sm) / `:40` `text-[11px]`(Select xs) / `:54` `text-[11px]`, `:55` `font-mono`(Input xs) / `display-layout.test.tsx:23` `px-1.5`(Badge sm), `:37` `p-2`(Panel 기본 md), `:47` `not.toContain('p-2')`, `:48` `not.toContain('p-1.5')`(Panel none), `:62` `p-2`(Banner default), `:72` `px-1.5`(Banner compact). `ToggleButton.test.tsx`에 크기 클래스 단언 없음.
- **빌드 가드**: `packages/embed/scripts/build-embed.mjs:18` `const SIZE_LIMIT_BYTES = 550 * 1024;` / `:102-111` `statSync(outFile).size` 후 `bytes >= SIZE_LIMIT_BYTES`이면 `process.exit(1)`.
- **기존 테스트·E2E**: `packages/embed/vitest.config.ts:13-19` environment `happy-dom`, include `lib/**/*.test.{ts,tsx}`, `components/**/*.test.{ts,tsx}`, `embed/**/*.test.{ts,tsx}`. `packages/embed/embed/embed-app.test.tsx:170-199` `[data-cp-embed-panel]`·`data-dock`·`[data-cp-embed-fab]` 존재만 단언(폭·폰트 단언 없음). E2E 좌표 클릭 `e2e/tests/ui/layer-cycling.spec.ts:34,60,83,94,131`, `e2e/tests/ui/dom-move-ui.spec.ts:59-67` `boundingBox()` 기반 `mouse.click/down/move`.

## 4. 기능 요구사항 (FR-n)
- **FR-1 (루트 본문 폰트)**: `packages/embed/embed/styles.css:19-21` `.cp-embed-root`의 `14px system-ui, sans-serif` 중 `14px`를 `15px`로 확대한다(본문 14px→15px). `:host { all: initial; display: block; }`(`:12-15`)는 유지한다.
- **FR-2 (컴포넌트 텍스트 한 단계 확대)**: 패널 내부에서 사용하는 텍스트 크기 유틸리티를 한 단계 확대한다 — 보조 11px(`text-[11px]`)→12px(`text-xs`), 12px(`text-xs`)→13px(`text-[13px]` 또는 동등), 10px(`text-[10px]`)→11px(`text-[11px]`). 14px(`text-sm`, `InspectorPanel.tsx:735` 1곳)는 본문 15px에 준해 확대한다. 범위는 §3 텍스트 크기 분포의 패널 사용 파일(17개 11px 파일·12px/10px 패널 파일·`InspectorPanel.tsx`·`ui/*` 프리미티브)에 한정한다.
- **FR-3 (패딩·아이콘·간격 약 1.15~1.2배)**: 버튼·입력·셀렉트·배지·배너·패널 등 프리미티브 크기 프리셋과 패널 컨테이너(`cp-embed-panel space-y-3 p-3`), 헤더 dock/collapse 버튼(`InspectorPanel.tsx:751,766` `px-1.5 py-0.5 text-[10px]`), 아이콘·간격 유틸리티를 약 1.15~1.2배로 확대한다.
- **FR-4 (클릭 영역 최소 높이 32px)**: 버튼·입력·셀렉트의 클릭 영역 최소 높이 32px를 보장한다. 프리미티브에 명시적 min-height/높이 클래스가 없으므로 유틸리티 클래스 수정(패딩·`min-h-*` 등)으로 보장하며, `Button`(`xs`/`sm`/`md`)·`Input`(`xs`/`sm`)·`Select`(`xs`/`sm`) 전 크기 프리셋과 `ToggleButton`(Button 래퍼)에 적용한다. `AdvancedOptions.tsx:24,29`의 `size="none"`+`px-2 py-1 text-[11px]` 호출과 헤더 dock/collapse 버튼도 32px 기준에 맞춘다.
- **FR-5 (10px 모노스페이스 10px→11px)**: 10px 모노스페이스 로그·코드 블록(`EditPromptPreview.tsx:32-38` `size="sm"` + `:39` `mono`, `AgentPreviewPanel.tsx:215-216` `size="sm"`)은 `Textarea.tsx:8` `sm: 'p-1 text-[10px]',`을 `10px→11px`로 소폭 확대한다. 10px 일반 UI(`Badge.tsx:20,21`, 나머지 10px 패널 텍스트)는 FR-2에 따라 11px로 확대한다.
- **FR-6 (floating/right 도킹 패널 폭 380px→420px)**: `styles.css:46-52` `[data-dock='floating']`(`:49` `width: min(380px, calc(100vw - 24px));`)와 `:54-59` `[data-dock='right']`(`:58` `width: min(380px, calc(100vw - 24px));`)의 `width: min(380px, calc(100vw - 24px));`를 `420px` 기준(`width: min(420px, calc(100vw - 24px));`)으로 확대한다. `[data-dock='bottom']`(`:61-67`, 전폭 `max-height: 60vh`)은 폭 변경 없이 유지한다.
- **FR-7 (범위 외 미변경)**: FAB 런처(`.cp-embed-fab` `styles.css:24-36`), `PickToolbar`(`InspectorPanel.tsx:796-806`, `PickToolbar.tsx:85`), 페이지 오버레이 인라인 CSS(`lib/overlay/highlight.ts:16-39`, `layer-menu.ts:32-53`·`55-69`, `drop-indicator.ts:19-31`), 미사용 5컴포넌트(`AgentRunStatus`, `DeclarationRow`, `PairingBanner`, `UnitSelect`, `ValueSlider`) 일체를 변경하지 않는다.
- **FR-8 (테스트·가드 동반 준수)**: 크기 클래스 문자열을 단언하는 단위 테스트 3파일(`Button.test.tsx`, `form-controls.test.tsx`, `display-layout.test.tsx`)의 단언을 확대된 클래스에 맞춰 갱신하고, JS 번들 크기 상한 `550 * 1024` bytes(`build-embed.mjs:18`, `:102-111`) 가드를 통과해야 한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (제약·불변 계약)**: `packages/embed`는 Node 내장 모듈을 import하지 않는다(`AGENTS.md §4.1`; `.oxlintrc.json:71-96` `no-restricted-imports`). `packages/shared` 계약 변경 없음. Tailwind v4 `@import 'tailwindcss' source(none);` 구조 유지, `@theme`·CSS 변수·폰트 토큰 신설 금지 — `embed/styles.css` 원시 값과 컴포넌트 유틸리티 클래스를 개별 수정한다.
- **NFR-2 (표기·인코딩)**: 모든 텍스트 파일은 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행·2-space 들여쓰기. TS는 `enum`/`namespace` 대신 `as const` 유니언, 타입 전용 import `import type`, Node 대상 상대 import `.js` 확장자(`NodeNext`), named export 기본(`AGENTS.md §4.1~§4.6`).
- **NFR-3 (빌드 크기)**: `pnpm --filter @csspicker/embed build` 결과 JS 번들이 `550 * 1024` bytes 미만이어야 한다(`build-embed.mjs:18`, `:102-111`).
- **NFR-4 (환경·재현)**: OS Linux, 작업 디렉터리 `/mnt/d/dev-Joy/CSSPicker`(pnpm 모노레포), `@tailwindcss/vite ^4.3.5`·`tailwindcss ^4.3.5`, 검증은 `AGENTS.md §4.7`에 따라 단일 패키지 `pnpm --filter <pkg> test` 및 F-E 브라우저 검증. 루트 스크립트(`package.json:14,17-25`): `lint`, `format`/`format:check`, `typecheck`, `test`, `build`, `test:e2e:core`, `test:e2e`, `typecheck:e2e`.
- **NFR-5 (접근성·회귀)**: 420px 도킹 확장 시 E2E 좌표 클릭(`e2e/tests/ui/layer-cycling.spec.ts:34,60,83,94,131`, `e2e/tests/ui/dom-move-ui.spec.ts:59-67`)과의 패널 겹침 회귀가 없어야 하며, 브라우저 검증에서 콘솔 에러 0건·정상 렌더링을 확인한다.

## 6. 인터페이스 · 데이터 스키마
- **확정 — CSS·클래스 인터페이스(외부 API 신설 없음)**: 컴포넌트 props·`@csspicker/shared` 타입·데몬/MCP HTTP 계약 변경 없음. 변경은 ① `embed/styles.css` 원시 값(`.cp-embed-root` `font: 15px system-ui, sans-serif;`, `[data-dock='floating']`/`[data-dock='right']` `width: min(420px, calc(100vw - 24px));`) ② 각 컴포넌트의 Tailwind 유틸리티 클래스 문자열(크기 프리셋 상수 `SIZES`·`TEXTAREA_SIZES` 등)뿐이다.
- **확정 — 크기 프리셋 전이표(현재 → 목표 상한)**:

  | 프리미티브 | 현재 클래스 | 목표 텍스트 | 목표 클릭 높이 |
  | :--- | :--- | :--- | :--- |
  | `Button` `xs` (`Button.tsx:19`) | `px-1.5 py-0.5 text-[11px]` | 12px | ≥ 32px |
  | `Button` `sm` (`Button.tsx:20`, 기본 `:35`) | `px-2 py-1 text-[11px]` | 12px | ≥ 32px |
  | `Button` `md` (`Button.tsx:21`) | `px-3 py-1 text-xs` | 13px | ≥ 32px |
  | `Input` `xs` (`Input.tsx:8`) | `px-1 py-0.5 text-[11px]` | 12px | ≥ 32px |
  | `Input` `sm` (`Input.tsx:9`, 기본 `:19`) | `px-1.5 py-0.5 text-xs` | 13px | ≥ 32px |
  | `Select` `xs`/`sm` (`Select.tsx:8-9`) | `px-1 py-0.5 text-[11px]` / `px-1 py-0.5 text-xs` | 12px / 13px | ≥ 32px |
  | `Textarea` `sm`/`md` (`ui/Textarea.tsx:8-9`) | `p-1 text-[10px]` / `px-2 py-1 text-xs` | 11px / 13px | — |
  | `Badge` `xs`/`sm` (`ui/Badge.tsx:20-21`, 기본 `:32`) | `px-1 text-[10px]` / `px-1.5 py-0.5 text-[10px]` | 11px | — |
  | `Banner` default/compact (`Banner.tsx:21-22`) | `p-2 text-xs` / `px-1.5 py-0.5 text-[11px]` | 13px / 12px | — |
  | `Panel` `sm`/`md` (`Panel.tsx:14-15`, 기본 `:30`) | `p-1.5` / `p-2` | — | — |

- **초안 — 패널 내 인라인 클래스**: `InspectorPanel.tsx:735` `space-y-3 p-3 text-sm`, 헤더 버튼 `:751,:766` `px-1.5 py-0.5 text-[10px]`, 각 컴포넌트의 `text-[11px]`/`text-xs`/`text-[10px]`·패딩·간격 클래스는 구현 단계에서 위 1.15~1.2배 기준을 일관 적용해 확정한다.

## 7. 예외 · 엣지 케이스
- **큰 수치 확대 금지**: 본문 16px·버튼 최소 36~40px·사용자 조절 스케일(100/115/130%)·10px 모노 12px 통일·패널 폭 440px은 폐기 대안이므로 채택하지 않는다(D-02~D-05).
- **좁은 뷰포트**: 도킹 폭은 `min(420px, calc(100vw - 24px))` 형태를 유지해 420px 이하 뷰포트에서 뷰포트 폭 범위를 넘지 않도록 한다.
- **bottom 도킹**: `[data-dock='bottom']`(`styles.css:61-67`)은 전폭 유지·`max-height: 60vh` 유지가 요구사항이며 폭·높이를 변경하지 않는다.
- **10px 모노 vs 10px UI 구분**: `Textarea` `sm`(`:8`)은 10px→11px(FR-5)이나 `EditPromptPreview.tsx:32-38` `size="sm"` 호출과 `AgentPreviewPanel.tsx:215-216`의 `mono` 경로(:39, `Textarea.tsx:22` `mono && 'font-mono'`)가 대상이다. `Badge` 등 일반 10px UI도 11px로 결과 일치하되 모노스페이스 서체 유지(`font-mono`)를 훼손하지 않는다.
- **`size="none"` 호출**: `AdvancedOptions.tsx:24,29`는 Button `size="none"`에 자체 `px-2 py-1 text-[11px]`를 결합하므로 프리미티브 변경만으로 확대되지 않는다 — 개별 클래스도 확대 대상이다.
- **원시 체크박스·라디오·RangeInput**: `EditPanel.tsx:237-242`, `ScopeSelector.tsx:81-90`, `PlainControlsSection.tsx:106`, `InstanceImpactBadge.tsx:31`, `QueueItemRow.tsx:263` 체크박스와 `RangeInput.tsx:18`은 프리미티브 min-height 32px 규칙(FR-4) 대상 외이며 레이아웃 정렬(`mt-0.5` 등)만 1.15~1.2배 간격에 맞춘다.
- **`@source not` 제외 5컴포넌트**: `AgentRunStatus`, `DeclarationRow`, `PairingBanner`, `UnitSelect`, `ValueSlider`(`styles.css:4-8`)는 미사용·범위 밖이므로 수정하지 않는다. `KeywordSegment`(`PlainControlsSection.tsx:14,85`), `RangeInput`(`PlaygroundNumberField.tsx:3,71`), `PlaygroundNumberField`(`PlainControlsSection.tsx:15,59`)는 사용 중이므로 제외 대상이 아니다.
- **E2E 패널 겹침**: 420px 확장 시 `boundingBox()` 기반 좌표 클릭(`layer-cycling.spec.ts:34,60,83,94,131`, `dom-move-ui.spec.ts:59-67`)이 패널과 겹칠 수 있으므로 E2E에서 검출·확인한다.
- **`text-sm` 유일 지점**: `InspectorPanel.tsx:735` 1곳만 `text-sm`이며 `text-base`/`text-lg`는 없다. 확대 적용 시 중복 클래스 충돌이 없도록 한다.

## 8. 수용 기준 (AC-n)
- **AC-1**: `packages/embed/embed/styles.css:19-21` `.cp-embed-root` 폰트가 `15px system-ui, sans-serif`로 변경되어 있다.
- **AC-2**: 패널 내부 사용 파일의 텍스트 크기가 10px→11px, 11px→12px, 12px→13px, 본문 14px→15px 규칙에 맞게 갱신되고 범위 밖 파일(`AgentRunStatus`, `DeclarationRow`, `PairingBanner`, `UnitSelect`, `ValueSlider`, `PickToolbar`, `.cp-embed-fab`, `lib/overlay/*`)에 diff가 0건이다.
- **AC-3**: `Button`·`Input`·`Select` 전 크기 프리셋(`xs`/`sm`/`md`)과 `ToggleButton`, `size="none"` 호출(`AdvancedOptions.tsx:24,29`), 헤더 dock/collapse 버튼에 최소 높이 32px를 보장하는 클래스가 적용되어 있다.
- **AC-4**: `ui/Textarea.tsx:8` `sm` 및 `mono` 호출(`EditPromptPreview.tsx:32-38`·`:39`, `AgentPreviewPanel.tsx:215-216`)이 10px→11px로 확대되고 `font-mono`(`Textarea.tsx:22`)가 유지된다.
- **AC-5**: `styles.css:46-52`와 `:54-59`의 `[data-dock='floating']`·`[data-dock='right']` 폭이 `min(420px, calc(100vw - 24px))` 기준으로 380px→420px 확대되었고 `[data-dock='bottom']`(`:61-67`)은 불변이다.
- **AC-6**: 패딩·아이콘·간격 유틸리티가 약 1.15~1.2배 기준으로 확대되어 있고 `@theme`·CSS 변수·폰트 토큰 신설 0건이다.
- **AC-7**: `Button.test.tsx`, `form-controls.test.tsx`, `display-layout.test.tsx`의 크기 클래스 단언이 갱신되고 `pnpm --filter @csspicker/embed test` 및 `pnpm --filter @csspicker/embed typecheck`가 통과한다.
- **AC-8**: `pnpm --filter @csspicker/embed build`가 `550 * 1024` bytes 상한 가드(`build-embed.mjs:18,102-111`)를 통과한다.
- **AC-9**: F-E 브라우저 검증에서 패널 렌더링·콘솔 에러 0건을 확인하고, 420px 확장에 따른 E2E 좌표 클릭(`layer-cycling.spec.ts`, `dom-move-ui.spec.ts`) 패널 겹침 회귀 여부를 확인한다.
- **AC-10**: 변경 파일 전체가 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행·2-space를 준수하고 `packages/embed`에 Node 내장 모듈 import 0건, `packages/shared` 무변경이다.

## 9. 가정과 리스크
- **가정**:
  - Tailwind v4 `@import 'tailwindcss' source(none);` 사용, `@theme`·CSS 변수·폰트 토큰 없음 → `embed/styles.css` 원시 값과 컴포넌트 유틸리티 클래스를 개별 수정해야 한다.
  - 본문 14px→15px, 보조 11px→12px·12px→13px, 10px 모노 10px→11px, 버튼 패딩·아이콘·간격 약 1.15~1.2배, 클릭 최소 높이 32px, floating/right 폭 380px→420px가 확정 목표다.
  - 패널 폭 확대(420px)로 E2E 대상 좌표 클릭이 패널과 겹칠 가능성이 있으며 검증이 필요하다.
- **결정(D-n)·폐기 대안**:
  - D-01 적용 범위 — 인스펙터 패널 전체 내부(공통 UI + 버튼·글자 크기·여백 일관 확대), FAB 런처·요소 선택 툴바·페이지 오버레이 제외 / 폐기 대안: 패널+오버레이 전체 확대.
  - D-02 확대 수준 — 한 단계 확대(본문 14px→15px, 보조 11px→12px·12px→13px, 버튼 패딩·아이콘·간격 약 1.15~1.2배) / 폐기 대안: 대폭 확대(본문 16px, 버튼 최소 36~40px), 사용자 조절 스케일(100/115/130%).
  - D-03 클릭 영역 최소 높이 32px 보장(버튼·입력·셀렉트) / 폐기 대안: 비례 확대만, 최소 36px 보장.
  - D-04 10px 모노스페이스 로그·코드 블록 10px→11px 소폭 확대 / 폐기 대안: 12px까지 통일, 10px 그대로 유지.
  - D-05 floating/right 도킹 패널 폭 380px→420px 확대 / 폐기 대안: 380px 유지, 440px 확대.
- **리스크**:
  - 유틸리티 클래스 개별 수정이 다수 파일(20개+)에 걸쳐 누락·불일치가 발생할 수 있다 — §3 텍스트 크기 분포·프리미티브 전이표로 점검한다.
  - `Button.test.tsx:42`은 JSX 내 `className="... px-2 py-1.5"`이고 실제 단언은 `:49` `toContain('px-2 py-1.5')`이므로 테스트 파일 보정 시 해당 라인을 주의한다.
  - 참조 경로 보정: `Textarea` 실제 경로는 `packages/embed/components/ui/Textarea.tsx:8,22`(`components/Textarea.tsx` 없음), `Badge` 실제 경로는 `packages/embed/components/ui/Badge.tsx`, `EditPromptPreview.tsx:32-38`은 `size="sm"`까지이고 `mono`는 `:39`, 페이지 오버레이 실제 배열 범위는 `highlight.ts:16-39`·`layer-menu.ts:32-53`·`55-69`·`drop-indicator.ts:19-31`이다.
  - 420px 확장 시 E2E 좌표 클릭 패널 겹침 회귀는 E2E에서만 검출 가능하다.
  - JS 번들 `550 * 1024` bytes 상한 가드가 있어 클래스 추가가 상한을 초과하지 않아야 한다.
- **인계 11범주 대조표**:

  | 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
  | :--- | :--- | :--- | :--- | :--- |
  | ① 원 요구·출처 | `- 원 요구:` | §1 | §2 | 반영 |
  | ② 문제·영향 | `## 문제` | §1·§2 | §5 | 반영 |
  | ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 반영 |
  | ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` | §3 | §2 | 반영 |
  | ⑤ 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 반영 |
  | ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-0n:` | §9 | §5 | 반영 |
  | ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 반영 |
  | ⑧ 용어·표기·선호·기각 접근 | `- D-0n: … 폐기 대안` | §6·§7 | §5 | 반영 |
  | ⑨ 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 반영 |
  | ⑩ 미확정·가정 | `## 미해결 질문`·`## 제약` | §9·§10 | §5 | 반영 |
  | ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9(모의 독해) | §3·§6 | 반영 |

- **모의 독해**: 새 세션이 spec/plan만으로 `packages/embed` 대상 파일·수치·검증 명령을 재구성해 구현·검증할 수 있음(통과).

## 10. 미해결 질문 (Open questions)
- 없음
