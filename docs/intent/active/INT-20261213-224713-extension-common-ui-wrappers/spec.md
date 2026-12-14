# Spec: 확장 공통 UI 컴포넌트 및 Wrapper 추출
- Intent: [INT-20261213-224713](intent.md) | Status: active | 작성일: 2026-12-13
- Intent updated_at: 2026-12-13T22:52:43+09:00

## 1. 개요
- **목적**: `@csspicker/extension` 사이드패널 UI 컴포넌트 전반에 중복 하드코딩된 Tailwind CSS 클래스를 `packages/extension/components/ui/` 공통 컴포넌트 + Wrapper 패턴으로 추출·통합하여 스타일 일관성과 유지보수성을 높인다.
- **원 요구**: "1. 중복 스타일을 공통 Button 컴포넌트로 추출하고 공통 Button Wrapper를만들어서 쓰는거지 tailwindcss랑 조합해서 이걸 /z_skill_intent_create 해줄래? 이런식으로 공통컴포넌트 만들고 wrapper해서 사용할수있게 다른 컴포넌트들도" (출처: 대화 요청)
- **해결 문제**:
  - 12개 파일의 `<button>`(intent 원문 21개 / 실측 22개)에 Primary(`rounded bg-slate-900 ... text-white`)·Secondary(`rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700`)·`aria-pressed` Toggle/Segment 클래스가 반복되고, `PreviewEmulationToggle.tsx:33-36`·`KeywordSegment.tsx:20-32`·`PlainControlsSection.tsx:138-151`에 `rounded`·패딩·`text-[11px]` 누락 등 미세 불일치가 존재한다.
  - `<textarea>`(4곳)·`<select>`(3곳)·`<input>`(intent 원문 7곳 / 실측 8개 파일 8곳 중 텍스트/숫자 2곳)·배지 `<span>`(intent 원문 6곳 / 실측 7개 파일 13곳)·패널 컨테이너(7곳)·안내/경고 배너(intent 원문 6곳 / 실측 6개 파일 9곳)에 동일 Tailwind 유틸리티가 분산 중복되어 있다.
- **확정 설계 방향**:
  - 외부 패키지(`clsx`, `tailwind-merge` 등) 없이 자체 경량 `cn` 유틸(`packages/extension/components/ui/cn.ts`) 사용.
  - 단일 Wrapper 컴포넌트 패턴(`components/ui/Button.tsx` + 필요 시 `ToggleButton.tsx` 파생, `Textarea.tsx`, `Select.tsx`, `Input.tsx`, `Badge.tsx`, `Panel.tsx`, `Banner.tsx`, 배럴 `index.ts`)으로 핵심 반복 UI 전체를 일괄 추출·마이그레이션.
- **인계 지시**: `intent.md` 미해결 질문 3건 확정 완료 → 본 `spec.md`·`plan.md` 산출로 Spec/Plan Gate 개방 → 사용자 명시 지시 후 Tier 2 구현 파이프라인 착수.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `packages/extension/components/ui/` 디렉터리 신설:
  - 경량 클래스 병합 유틸: `cn.ts`
  - 공통 UI Wrapper 컴포넌트: `Button.tsx`, `ToggleButton.tsx`(Button 파생), `Textarea.tsx`, `Select.tsx`, `Input.tsx`, `Badge.tsx`, `Panel.tsx`, `Banner.tsx`
  - 배럴 export: `index.ts`
  - 신설 공통 컴포넌트·유틸 단위 테스트(`*.test.ts` / `*.test.tsx`, 대상 파일 옆 배치)
- 기존 사이드패널 UI 컴포넌트 마이그레이션:
  - `<button>` 12개 파일 22개(미세 불일치 3곳 정규화 포함)
  - `<textarea>` 4개 파일 4곳
  - `<select>` 3개 파일 3곳
  - `<input>` 텍스트/숫자 입력 2개 파일 2곳(`DeclarationRow.tsx`, `PlaygroundNumberField.tsx`)
  - `Badge` 7개 파일 13개 `<span>`
  - `Panel` 7개 파일 7곳(시맨틱 태그 `as` prop 보존)
  - `Banner` 6개 파일 9곳
- 구현 완료 후 `docs/code-asset-index/COMPONENTS.md`에 신설 `components/ui/*` 자산 반영.

### Out-of-scope
- `packages/daemon`, `packages/mcp-server`, `packages/shared`, `examples/` (수정 금지; `examples/vite-react19-shadcn-tw4/src/lib/cn.ts:1-6` 및 `examples/vite-react19-shadcn-tw4/src/components/ui/Button.tsx:1-29`는 참고 전용).
- 외부 npm 패키지 신규 도입(`clsx`, `tailwind-merge` 등) 및 `THIRD_PARTY_NOTICES.md` 변경.
- 텍스트/숫자 입력이 아닌 원시 `<input>` 요소의 공통 `Input` 강제 치환:
  - `RangeInput.tsx:37-47`(`type="range"`)
  - checkbox 4곳(`EditPanel.tsx:194-199`, `QueueItemRow.tsx:126-132`, `InstanceImpactBadge.tsx:29-34`, `PlainControlsSection.tsx:105-110`)
  - radio 1곳(`ScopeSelector.tsx:80-89`)
- 신규 기능 추가, 사이드패널 레이아웃 전면 개편, 디자인 토큰/테마 시스템 도입.

## 3. 영향 시스템 · 모듈 · 데이터
- **대상 패키지**: `@csspicker/extension` (`packages/extension/`)
- **수량 보정 요약** (`intent.md` 원문 vs `zAgent-researcher` 실측):
  - `<button>`: 원문 12개 파일 21개 → **실측 12개 파일 22개** (`QueueItemRow` 7, `BatchQueue` 4, `PreviewEmulationToggle` 2개 map, 기타 9개 파일 각 1개)
  - `<textarea>`: 원문 4곳 → **실측 4개 파일 4곳**
  - `<select>`: 원문 3곳 → **실측 3개 파일 3곳**
  - `<input>`: 원문 7곳 → **실측 8개 파일 8곳** (공통 `Input` 대상 텍스트/숫자 2곳 + 비대상 range 1·checkbox 4·radio 1)
  - `Badge`: 원문 6곳 → **실측 7개 파일 13개 `<span>`** (`InstanceImpactBadge.tsx:23-40`은 실측상 warning `<div>` 배너이므로 `Banner`로 분류)
  - `Panel`: 원문 7곳 → **실측 7개 파일 7곳**
  - `Banner`: 원문 6곳 → **실측 6개 파일 9곳**

### 3.1 수정 대상 기존 파일 (실존 `경로:라인` 검증 완료)
| 분류 | 파일 `경로:라인` | 실측 세부 사항 및 주의점 |
| :--- | :--- | :--- |
| `<button>` | `packages/extension/components/BatchQueue.tsx:46-88` | 4개 버튼 |
| `<button>` | `packages/extension/components/EditPanel.tsx:202-209` | 1개 버튼 |
| `<button>` | `packages/extension/components/EditPromptPreview.tsx:39-45` | 1개 버튼 |
| `<button>` | `packages/extension/components/QueueItemRow.tsx:150-216` | 7개 버튼 |
| `<button>` | `packages/extension/components/PairingBanner.tsx:52-62` | 1개 버튼 |
| `<button>` | `packages/extension/components/PickToolbar.tsx:12-24` | 1개 버튼 |
| `<button>` | `packages/extension/components/HoverPinToggle.tsx:49-59` | 1개 버튼 |
| `<button>` | `packages/extension/components/PreviewEmulationToggle.tsx:33-36,52-60,69-81` | 2개 map; `33-36`에 `rounded` 누락(정규화 대상) |
| `<button>` | `packages/extension/components/KeywordSegment.tsx:20-32` | 1개(Toggle/Segment); `rounded`·패딩·`text-[11px]` 누락(정규화 대상) |
| `<button>` | `packages/extension/components/PlainControlsSection.tsx:138-151` | 1개; `rounded`·패딩·`text-[11px]` 누락(정규화 대상) |
| `<button>` | `packages/extension/components/Breadcrumb.tsx:45-54` | 1개; `Breadcrumb.test.tsx:54-55`에서 `bg-sky-50`·`bg-slate-100` 직접 단언 |
| `<button>` | `packages/extension/components/AdvancedOptions.tsx:21-40` | 1개(디스클로저 full-width ghost); `AdvancedOptions.tsx:41` `hidden` 요소에 display 유틸 금지 |
| `<textarea>` | `packages/extension/components/NoteInput.tsx:20-28` | 1곳 |
| `<textarea>` | `packages/extension/components/StyleRequestInput.tsx:20-29` | 1곳 |
| `<textarea>` | `packages/extension/components/RawCssInput.tsx:21-29` | 1곳 |
| `<textarea>` | `packages/extension/components/EditPromptPreview.tsx:31-38` | 1곳; `ref` 전달 필수 |
| `<select>` | `packages/extension/components/UnitSelect.tsx:15-31` | 1곳 |
| `<select>` | `packages/extension/components/EditPanel.tsx:132-148` | 1곳 |
| `<select>` | `packages/extension/components/HoverPinToggle.tsx:60-73` | 1곳 |
| `<input>` (대상) | `packages/extension/components/DeclarationRow.tsx:60-67` | `type="text"` |
| `<input>` (대상) | `packages/extension/components/PlaygroundNumberField.tsx:50-60` | `type="number"` |
| `<input>` (보존) | `packages/extension/components/RangeInput.tsx:37-47` | `type="range"`; `RangeInput.test.tsx:119` `toBe('w-full accent-slate-700 disabled:opacity-40')` 보존 |
| `<input>` (보존) | `packages/extension/components/EditPanel.tsx:194-199`, `QueueItemRow.tsx:126-132`, `InstanceImpactBadge.tsx:29-34`, `PlainControlsSection.tsx:105-110`, `ScopeSelector.tsx:80-89` | checkbox 4곳·radio 1곳(공통 `Input` 비대상) |
| `Badge` | `packages/extension/components/StatusBadge.tsx:42-83`, `DeclarationRow.tsx:46,49-53`, `AdvancedOptions.tsx:32-38`, `Breadcrumb.tsx:56-58`, `EditPanel.tsx:112-117`, `PlainControlsSection.tsx:36-38`, `PlaygroundNumberField.tsx:63-68` | 7개 파일 13개 `<span>` |
| `Panel` | `packages/extension/components/BatchQueue.tsx:43` (`<section>`), `EditPanel.tsx:99-102` (`<section>`), `HoverPinToggle.tsx:43-46` (`<section>`), `ScopeSelector.tsx:71` (`<fieldset>`, `ScopeSelector.test.tsx:135` `min-w-0` 단언), `QueueItemRow.tsx:64-67` (`<li>`), `DeclarationRow.tsx:42` (`<div>`), `AdvancedOptions.tsx:20` (`<div>` 패딩 없음) | 7개 파일 7곳; 시맨틱 `as` prop 필수 |
| `Banner` | `packages/extension/components/PairingBanner.tsx:17-22,28-36,41-63` (`<section>` bordered 3종), `packages/extension/entrypoints/sidepanel/App.tsx:905-912,969-971` (`<p role="status">`), `InstanceImpactBadge.tsx:23-40` (`<div>` warning; intent 원문 `:23` 참조), `ScopeSelector.tsx:102-112` (`<div>` warning; intent 원문 `:102` 참조), `HoverPinToggle.tsx:85-91` (`<p role="status">` compact), `PreviewEmulationToggle.tsx:88-90` (`<p role="status">` compact) | 6개 파일 9곳 |
| 문서(후속) | `docs/code-asset-index/COMPONENTS.md:26-50,57` | 구현 완료 후 `components/ui/*` 자산 목록 반영 |

### 3.2 참고·설정 파일 (읽기 전용, 수정 금지)
- `packages/extension/package.json:13-25` (`react: "^19.3.1"`, `react-dom: "^19.3.1"`, `tailwindcss: "^4.3.5"`, `@tailwindcss/vite: "^4.3.5"`)
- `packages/extension/wxt.config.ts:1,16-18` (WXT·Tailwind Vite 플러그인 설정)
- `packages/extension/entrypoints/sidepanel/style.css:1` (사이드패널 Tailwind v4 진입 CSS)
- `packages/extension/tsconfig.json:2` (TypeScript 설정 상속 위치)
- `examples/vite-react19-shadcn-tw4/src/lib/cn.ts:1-6` (경량 `cn` 패턴 참고)
- `examples/vite-react19-shadcn-tw4/src/components/ui/Button.tsx:1-29` (React 19 + Tailwind v4 Button 패턴 참고)
- `scripts/verify-invariants.mjs:62-75` (`innerHTML`/`dangerouslySetInnerHTML` 금지 정적 가드)

## 4. 기능 요구사항 (FR-n)
- **FR-1 (경량 `cn` 유틸리티 및 직교 클래스 규약)**:
  - `packages/extension/components/ui/cn.ts`에 외부 의존성 없는 `cn(...values)` 유틸리티를 구현해 falsy 값(`false | null | undefined | ''`)을 걸러 공백 결합한다.
  - 경량 `cn`은 동일 Tailwind 유틸리티 그룹 충돌을 자동 덮어쓰지 않으므로, 모든 `components/ui/*` 컴포넌트는 **직교 클래스 분리 규약**을 따른다: 레이아웃/포커스/트랜지션 등 비충돌 기반 클래스만 `BASE`에 두고, 색상(배경·테두리·텍스트)은 `variant`/`tone` 맵에만, 크기(패딩·폰트 크기·라운드)는 `size`/`padding`/`density` 맵에만 배치한다.
- **FR-2 (공통 `Button` · `ToggleButton` 및 12개 파일 22개 `<button>` 마이그레이션)**:
  - `packages/extension/components/ui/Button.tsx`는 `ComponentPropsWithRef<'button'>`를 확장하며 `type = 'button'`을 기본값으로 제공한다(명시적 `type` 전달 시 우선).
  - `variant`(예: `'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'subtle'`)·`size`(예: `'xs' | 'sm' | 'md' | 'none'`)·`className` 조합을 지원한다.
  - `packages/extension/components/ui/ToggleButton.tsx`는 `Button`을 래핑하여 `pressed: boolean`을 `aria-pressed={pressed}`로 매핑하고 활성/비활성 스타일 변형을 일관되게 제공한다(`Breadcrumb.tsx:45-54`의 `bg-sky-50`/`bg-slate-100` 등 테스트 단언 톤 포함).
  - 기존 12개 파일 22개 `<button>`을 `Button` 또는 `ToggleButton`으로 전환하고, 미세 불일치 3곳(`PreviewEmulationToggle.tsx:33-36` `rounded` 누락, `KeywordSegment.tsx:20-32` 및 `PlainControlsSection.tsx:138-151` `rounded`·패딩·`text-[11px]` 누락)을 공통 규격으로 정규화한다.
- **FR-3 (공통 폼 입력 `Textarea` · `Select` · `Input` 및 마이그레이션)**:
  - `packages/extension/components/ui/Textarea.tsx`(`ComponentPropsWithRef<'textarea'>`): `ref` 투명 전달(`EditPromptPreview.tsx:31-38` 필수) 및 4개 파일(`NoteInput.tsx:20-28`, `StyleRequestInput.tsx:20-29`, `RawCssInput.tsx:21-29`, `EditPromptPreview.tsx:31-38`) 마이그레이션.
  - `packages/extension/components/ui/Select.tsx`(`ComponentPropsWithRef<'select'>`): 3개 파일(`UnitSelect.tsx:15-31`, `EditPanel.tsx:132-148`, `HoverPinToggle.tsx:60-73`) 마이그레이션.
  - `packages/extension/components/ui/Input.tsx`(`ComponentPropsWithRef<'input'>`): 텍스트/숫자 입력 2개 파일(`DeclarationRow.tsx:60-67` `type="text"`, `PlaygroundNumberField.tsx:50-60` `type="number"`) 마이그레이션. `RangeInput.tsx:37-47` 및 checkbox 4곳·radio 1곳은 공통 `Input` 스타일을 강제 주입하지 않고 기존 마크업·스타일을 보존한다.
- **FR-4 (공통 표시·레이아웃 `Badge` · `Panel` · `Banner` 및 마이그레이션)**:
  - `packages/extension/components/ui/Badge.tsx`(`ComponentPropsWithRef<'span'>`): `tone`·`size` 변형을 제공하고 7개 파일 13개 `<span>` 마이그레이션.
  - `packages/extension/components/ui/Panel.tsx`: 시맨틱 태그 `as?: 'div' | 'section' | 'fieldset' | 'li'`(기본 `'div'`)와 `padding`(`'none' | 'sm' | 'md'`)·`tone`을 지원해 7개 파일 7곳 마이그레이션(`ScopeSelector.tsx:71` `<fieldset>` `min-w-0` 보존, `AdvancedOptions.tsx:20` 패딩 없음 보존).
  - `packages/extension/components/ui/Banner.tsx`: 시맨틱 태그 `as?: 'section' | 'div' | 'p'`(기본 `'div'`)와 `tone`·`density`(`'default' | 'compact'`)·bordered 변형을 지원해 6개 파일 9곳 마이그레이션(`role="status"` 등 접근성 속성 투명 전달).
- **FR-5 (배럴 export 및 네이티브 HTML 속성 투명 전달)**:
  - `packages/extension/components/ui/index.ts`에서 `cn`, `Button`, `ToggleButton`, `Textarea`, `Select`, `Input`, `Badge`, `Panel`, `Banner` 및 각 Props/변형 타입을 named export한다.
  - 모든 공통 컴포넌트는 `aria-*`, `data-*`, `disabled`, `id`, `name`, `role`, `title`, 이벤트 핸들러, `ref` 등 네이티브 HTML 속성을 루트 요소로 투명 전달한다.
- **FR-6 (단위 테스트 작성 및 공통 자산 인덱스 갱신)**:
  - 신설 `components/ui/` 유틸 및 컴포넌트에 대한 단위 테스트(`*.test.ts`/`*.test.tsx`)를 대상 파일 옆에 작성해 기본값(`type="button"`), 변형 클래스, `className` 병합, `ref` 전달, 시맨틱 `as` 태그 렌더링, `aria-pressed`를 검증한다.
  - 구현·검증 완료 후 `docs/code-asset-index/COMPONENTS.md`에 신설 `components/ui/*` 자산 항목을 반영한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (TypeScript 및 코드 컨벤션)**:
  - `AGENTS.md` §4 준수: `erasableSyntaxOnly: true`(`enum`·`namespace` 금지, `as const` 객체/유니언 사용), `verbatimModuleSyntax: true`(`import type` 필수), `noUncheckedIndexedAccess: true`, named export 기본, 컴포넌트 `PascalCase.tsx`·유틸 `kebab-case.ts`, 단위 테스트는 대상 옆 `*.test.tsx`.
  - 인코딩·포맷(`AGENTS.md` §2): UTF-8 (No BOM), 순수 LF, 파일 끝 개행, 2-space 들여쓰기.
- **NFR-2 (보안 및 불변 규칙)**:
  - `packages/extension` 내부에서 Node 내장 모듈 import 금지(`AGENTS.md` §4.1).
  - `innerHTML`·`dangerouslySetInnerHTML` 사용 금지(`scripts/verify-invariants.mjs:62-75`).
- **NFR-3 (외부 의존성 0건)**:
  - `package.json` 의존성 추가 없이 구현하며, 제3자 오픈소스 고지(`THIRD_PARTY_NOTICES.md`) 추가를 유발하지 않는다.
- **NFR-4 (기존 동작·테스트·접근성 무회귀)**:
  - 기존 사이드패널 단위 테스트 전체가 수정 없이(또는 정규화된 3개 미세 불일치 버튼과 무관한 기존 단언을 100% 보존하며) 통과해야 한다.
- **NFR-5 (실행·검증 환경)**:
  - 대상 환경: `@csspicker/extension` (`react: "^19.3.1"`, `react-dom: "^19.3.1"`, `tailwindcss: "^4.3.5"`, `@tailwindcss/vite: "^4.3.5"`).
  - 필수 검증 명령: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build`, `pnpm lint`, `pnpm format:check`.

## 6. 인터페이스 · 데이터 스키마
> 아래 시그니처는 모두 **확정** 계약이며, 구현 중 `noUncheckedIndexedAccess`·`verbatimModuleSyntax`·`erasableSyntaxOnly`를 위반하지 않는 범위에서 내부 스타일 상수명만 미세 조정할 수 있다.

### 6.1 `[확정]` 클래스 병합 유틸 (`packages/extension/components/ui/cn.ts`)
```ts
export type ClassValue = string | false | null | undefined;

export function cn(...values: ReadonlyArray<ClassValue>): string {
  return values.filter((v): v is string => Boolean(v)).join(' ');
}
```

### 6.2 `[확정]` 공통 컴포넌트 Props 인터페이스 (`packages/extension/components/ui/*.tsx`)
| 컴포넌트 | 기반 타입 | 핵심 Props (`as const` 유니언) | 기본값 / 특이사항 |
| :--- | :--- | :--- | :--- |
| `Button` | `ComponentPropsWithRef<'button'>` | `variant?: 'primary' \| 'secondary' \| 'ghost' \| 'danger' \| 'outline' \| 'subtle'`, `size?: 'xs' \| 'sm' \| 'md' \| 'none'` | `type = 'button'`, `variant = 'secondary'`, `size = 'sm'` |
| `ToggleButton` | `Omit<ButtonProps, 'aria-pressed'>` | `pressed: boolean`, `tone?: 'slate' \| 'sky'` | `aria-pressed={pressed}`, `pressed` 상태에 따른 활성/비활성 클래스 분리(`sky` 톤은 `bg-sky-50` / 비활성 `bg-slate-100` 지원) |
| `Textarea` | `ComponentPropsWithRef<'textarea'>` | `size?: 'sm' \| 'md'`, `mono?: boolean` | `ref` 투명 전달, 기본 `w-full rounded border border-slate-200` |
| `Select` | `ComponentPropsWithRef<'select'>` | `size?: 'xs' \| 'sm'` | 기본 `rounded border border-slate-200 bg-white` |
| `Input` | `ComponentPropsWithRef<'input'>` | `size?: 'xs' \| 'sm'`, `mono?: boolean` | 텍스트/숫자 입력 전용; `type="range"`·`checkbox`·`radio` 미사용 |
| `Badge` | `ComponentPropsWithRef<'span'>` | `tone?: 'neutral' \| 'info' \| 'success' \| 'warning' \| 'danger' \| 'sky'`, `size?: 'xs' \| 'sm'` | `inline-flex items-center rounded` 기반, `tone`과 `size` 직교 분리 |
| `Panel` | `ComponentPropsWithRef<T>` (`T extends 'div' \| 'section' \| 'fieldset' \| 'li' = 'div'`) | `as?: T`, `padding?: 'none' \| 'sm' \| 'md'`, `tone?: 'default' \| 'muted' \| 'transparent'` | 기본 `as = 'div'`, `padding = 'md'`, `tone = 'default'` |
| `Banner` | `ComponentPropsWithRef<T>` (`T extends 'section' \| 'div' \| 'p' = 'div'`) | `as?: T`, `tone?: 'info' \| 'warning' \| 'danger' \| 'success' \| 'neutral'`, `density?: 'default' \| 'compact'`, `bordered?: boolean` | 기본 `as = 'div'`, `tone = 'info'`, `density = 'default'`, `bordered = true` |

### 6.3 `[확정]` 직교 클래스 분리 규약
| 계층 | 허용 유틸리티 그룹 | 금지 유틸리티 그룹 |
| :--- | :--- | :--- |
| `BASE` | `inline-flex`, `items-center`, `justify-center`, `transition-*`, `focus-visible:*`, `disabled:*`, `cursor-*` | `bg-*`, `text-<color>`, `border-<color>`, `p-*`, `px-*`, `py-*`, `text-[*]`/`text-xs`/`text-sm` |
| `variant` / `tone` | `bg-*`, `text-<color>`, `border`, `border-<color>`, `hover:bg-*` | `p-*`, `px-*`, `py-*`, `text-xs`/`text-[11px]`, `rounded*` |
| `size` / `padding` / `density` | `px-*`, `py-*`, `p-*`, `text-[11px]`/`text-xs`/`text-sm`, `rounded*`, `gap-*` | `bg-*`, `text-<color>`, `border-<color>` |

## 7. 예외 · 엣지 케이스
- **경량 `cn` 동일 유틸리티 충돌**: `cn`은 `tailwind-merge`처럼 후행 클래스로 선행 클래스를 제거하지 않는다. 호출처에서 패딩·배경 등을 완전히 커스텀해야 하면 `size="none"`/`padding="none"` 또는 적절한 `variant`/`tone`을 사용해 중복 유틸리티가 DOM `class`에 공존하지 않도록 한다.
- **`Breadcrumb.tsx:45-54` 테스트 단언 보존**: `Breadcrumb.test.tsx:54-55`가 버튼 클래스에 `bg-sky-50`·`bg-slate-100`이 포함되는지 직접 단언한다. `ToggleButton`(또는 `Button` `tone="sky"`)이 활성 시 `bg-sky-50`, 비활성 시 `bg-slate-100`을 정확히 출력해야 한다.
- **`AdvancedOptions.tsx:21-41` 디스클로저 및 `hidden` 규칙**:
  - `AdvancedOptions.tsx:21-40`은 full-width ghost 디스클로저 버튼으로 `w-full justify-between` 레이아웃을 유지한다.
  - `AdvancedOptions.tsx:41`의 `hidden` 속성이 적용된 콘텐츠 컨테이너에는 display 유틸리티(`flex`, `grid`, `block`)를 추가하지 않는다(`hidden` 무력화 방지).
  - `AdvancedOptions.tsx:20`의 루트 컨테이너는 패딩 없는 `Panel padding="none"`으로 전환한다.
- **`EditPromptPreview.tsx:31-38` `ref` 전달**: `Textarea`는 React 19 `ComponentPropsWithRef<'textarea'>`를 통해 `ref`를 내부 `<textarea>`에 그대로 전달해 포커스/선택 동작이 깨지지 않아야 한다.
- **`RangeInput.tsx:37-47` 완전 일치 테스트 단언**: `RangeInput.test.tsx:119`가 `className`을 `toBe('w-full accent-slate-700 disabled:opacity-40')`로 완전 일치 검증한다. `RangeInput`은 공통 `Input` 전환 대상에서 제외해 기존 구현을 무변경 보존한다.
- **checkbox 4곳 · radio 1곳**: `EditPanel.tsx:194-199`, `QueueItemRow.tsx:126-132`, `InstanceImpactBadge.tsx:29-34`, `PlainControlsSection.tsx:105-110`, `ScopeSelector.tsx:80-89`는 브라우저 네이티브 체크/라디오 컨트롤이므로 텍스트 입력용 `Input` 스타일을 적용하지 않는다.
- **`ScopeSelector.tsx:71` `<fieldset>` 및 `min-w-0` 단언**: `ScopeSelector.test.tsx:135`가 `min-w-0` 클래스를 단언한다. `Panel as="fieldset"` 전환 시 `min-w-0`이 보존되어야 한다.
- **`<button>` 기본 `type="button"`**: 폼 내부에서 `type` 미지정 버튼이 의도치 않게 `submit`으로 동작하지 않도록 `Button` 기본값을 `type = 'button'`으로 고정하되, 호출처에서 `type="submit"`을 명시하면 그대로 전달한다.

## 8. 수용 기준 (AC-n)
- **AC-1 (공통 유틸·컴포넌트 구비)**: `packages/extension/components/ui/`에 `cn.ts`, `Button.tsx`, `ToggleButton.tsx`, `Textarea.tsx`, `Select.tsx`, `Input.tsx`, `Badge.tsx`, `Panel.tsx`, `Banner.tsx`, `index.ts`가 모두 존재하며 외부 npm 의존성 추가가 0건이다.
- **AC-2 (`<button>` 전수 전환 및 불일치 해소)**: 대상 12개 파일의 22개 `<button>`이 `Button` 또는 `ToggleButton`으로 전환되고, `PreviewEmulationToggle.tsx:33-36`·`KeywordSegment.tsx:20-32`·`PlainControlsSection.tsx:138-151`의 `rounded`·패딩·`text-[11px]` 누락이 공통 규격으로 해소된다.
- **AC-3 (폼 입력 전환 및 비대상 보존)**: `<textarea>` 4곳(`EditPromptPreview.tsx` `ref` 동작 포함), `<select>` 3곳, 텍스트/숫자 `<input>` 2곳이 각각 `Textarea`·`Select`·`Input`으로 전환되며, `RangeInput.tsx:37-47` 및 checkbox 4곳·radio 1곳에는 공통 `Input` 스타일이 주입되지 않는다.
- **AC-4 (`Badge` · `Panel` · `Banner` 전환 및 시맨틱 보존)**: `Badge` 7파일 13곳, `Panel` 7파일 7곳(`<section>`·`<fieldset>`·`<li>`·`<div>` 시맨틱 태그 및 `ScopeSelector` `min-w-0`·`AdvancedOptions` `padding="none"` 보존), `Banner` 6파일 9곳(`role="status"` 등 속성 보존)이 공통 컴포넌트로 전환된다.
- **AC-5 (단위 테스트 및 기존 테스트 전수 통과)**: 신설 `components/ui/*.test.ts(x)` 단위 테스트가 추가되고 `pnpm --filter @csspicker/extension test`가 Exit Code 0으로 통과한다(`Breadcrumb.test.tsx:54-55`, `RangeInput.test.tsx:119`, `ScopeSelector.test.tsx:135` 포함).
- **AC-6 (타입·빌드·린트·포맷·불변 규칙 통과)**: `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build`, `pnpm lint`, `pnpm format:check`가 모두 Exit Code 0으로 통과하며, Node 내장 모듈 import 및 `innerHTML`/`dangerouslySetInnerHTML` 위반이 0건이다.
- **AC-7 (범위 경계 준수)**: `packages/daemon`, `packages/mcp-server`, `packages/shared`, `examples/` 변경 파일이 0건이다.
- **AC-8 (공통 자산 인덱스 갱신)**: 구현 완료 후 `docs/code-asset-index/COMPONENTS.md`에 신설 `components/ui/*` 자산이 기록된다.

## 9. 가정과 리스크
### 확정 결정 (intent.md 승계)
- **D-01**: 공통 Button·Wrapper 및 Tailwind 조합 유틸 구축 + 기타 반복 UI 공통 컴포넌트화를 단일 intent(그룹 1/1)로 묶음 — 근거: ④ 의존 관계(기타 공통 컴포넌트 추출이 `components/ui/` 디렉터리·`cn` 유틸·Wrapper 패턴 규약에 의존) / 폐기 대안: Button과 기타 UI 컴포넌트를 별도 intent 2건으로 분리.
- **확정 1 (클래스 병합 유틸)**: 외부 의존성 없는 자체 경량 `cn` 유틸 사용 / 폐기 대안: `clsx` + `tailwind-merge` 외부 패키지 도입(`THIRD_PARTY_NOTICES.md` 고지 필요).
- **확정 2 (추출 범위)**: Button + 핵심 반복 UI 전체(`Textarea`·`Select`·`Input`·`Badge`·`Panel`·`Banner`) 일괄 추출 및 마이그레이션 / 폐기 대안: Button(+ Toggle/Segment)만 1차 선행 추출.
- **확정 3 (Wrapper 계층 구조)**: 단일 Wrapper 컴포넌트 패턴(`components/ui/Button.tsx`에 `variant`·`size`·`className` 조합 + 필요 시 `ToggleButton` 파생) / 폐기 대안: 저수준 `BaseButton` + 도메인별 Wrapper(`PrimaryButton` 등) 2계층 구조.

### 가정 및 리스크
- **리스크 1 (경량 `cn` 클래스 충돌)**: 호출처에서 `className`으로 배경/패딩을 덮어쓰려 할 때 Tailwind CSS 생성 순서에 따라 의도와 다른 스타일이 적용될 수 있음 → 직교 분리 규약(§6.3)과 `size="none"`/`padding="none"` 옵션으로 방지.
- **리스크 2 (기존 테스트 클래스 단언 깨짐)**: `Breadcrumb.test.tsx:54-55`, `RangeInput.test.tsx:119`, `ScopeSelector.test.tsx:135` 등 클래스명 직접 단언 테스트 실패 위험 → §7 예외 규칙을 설계·구현 체크리스트에 고정하고 단계별 테스트로 즉시 검증.
- **리스크 3 (폴리모픽 `as` prop 타입 복잡도)**: `Panel`·`Banner`의 제네릭 `as` prop이 `erasableSyntaxOnly`·`verbatimModuleSyntax`·React 19 `ref` 타입과 충돌할 위험 → 허용 태그를 고정 유니언(`'div' | 'section' | 'fieldset' | 'li'`, `'section' | 'div' | 'p'`)으로 제한하고 `pnpm --filter @csspicker/extension typecheck`로 즉시 검증.

### 11범주 인계 대조표
| # | 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ① | 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1 | §2 | 통과 |
| ② | 문제·영향 | `## 문제` | §1·§2 | §5 | 통과 |
| ③ | 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 통과 |
| ④ | 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` (34건) | §3 | §2 | 통과 |
| ⑤ | 제약·금지·불변 계약 | `## 제약` | §5·§7 | §5 | 통과 |
| ⑥ | 결정 `D-n`·근거·폐기 대안 | `- D-01:` + `## 미해결 질문` 확정 3건 | §9 | §5 | 통과 |
| ⑦ | 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 통과 |
| ⑧ | 용어·표기·선호·기각 접근 | `- D-01:` 폐기 대안 + `## 미해결 질문` 확정 3건 | §6·§7 | §5 | 통과 |
| ⑨ | 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 통과 |
| ⑩ | 미확정·가정 | `## 미해결 질문` (3건 확정 완료)·`## 제약` | §9·§10 | §5 | 통과 |
| ⑪ | 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9(모의 독해) | §3·§6 | 통과 |

- **충실성 3종 판정**: 재실존(`zAgent-researcher` 34건 `경로:라인` ±0행 확인 및 실측 수량 보정 병기 완료) · 원문 보존(수치·명령·`경로:라인`·버전 원문 일치) · 모의 독해(새 세션이 `spec.md`·`plan.md`만으로 7개 Step 구현 및 검증 착수 가능) — **3/3 통과**.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
