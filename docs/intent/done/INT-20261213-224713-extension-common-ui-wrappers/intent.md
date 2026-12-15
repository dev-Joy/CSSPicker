---
id: INT-20261213-224713
title: 확장 공통 UI 컴포넌트 및 Wrapper 추출
status: done
priority: P2
created: 2026-12-13
updated: 2026-12-15
updated_at: 2026-12-15T14:28:21+09:00
---

# Intent: 확장 공통 UI 컴포넌트 및 Wrapper 추출

## 문제 (Problem)
- `packages/extension/components/` 하위 12개 컴포넌트(총 21개 `<button>`)에 `rounded bg-slate-900 ... text-white`(Primary)·`rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700`(Secondary)·`aria-pressed` Toggle/Segment 등 Tailwind CSS 클래스가 반복 하드코딩되어 있으며, `KeywordSegment.tsx:20-32`·`PlainControlsSection.tsx:138-151`에는 패딩/라운드 누락 등 미세 불일치가 존재한다.
- `<button>` 외에도 `<textarea>`(4곳)·`<select>`(3곳)·`<input>`(7곳)·배지 `<span>`(6곳)·패널 컨테이너(7곳)·안내/경고 배너(6곳) 등 원시 HTML UI 요소에 동일 Tailwind 클래스가 분산 중복되어 일관성 유지와 재사용이 어렵다.

## 제안 결과 (Proposed outcome)
- `packages/extension/components/ui/`(신설)에 Tailwind CSS와 조합해 사용할 수 있는 공통 `Button` 컴포넌트 및 Wrapper 패턴을 구축하고, 기존 12개 컴포넌트의 `<button>`(21개)을 공통 컴포넌트로 전환한다.
- 동일한 공통 컴포넌트 + Wrapper 패턴을 다른 반복 UI 요소(`Textarea`, `Select`, `Input`, `Badge`, `Panel`, `Banner` 등 확정 범위)에도 적용할 수 있도록 일관된 구조·스타일 병합 규약을 확립한다.
- 네이티브 HTML 속성(`type="button"` 기본값, `aria-*`, `data-*`, `disabled`, `ref`)을 투명하게 전달하고 기존 단위 테스트·동작을 100% 보존한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 대상 패키지: `@csspicker/extension` (`packages/extension/`) — 사이드패널 UI 컴포넌트 및 유지보수 개발자.
- 대상 컴포넌트 범위: `<button>` 사용 12개 파일(21개), `<textarea>` 4곳, `<select>` 3곳, `<input>` 7곳, 배지/패널/배너 UI 요소 및 신설 예정 `packages/extension/components/ui/`.

## 제약 (Constraints)
- TS 컨벤션(`AGENTS.md` §4): `erasableSyntaxOnly: true`(`enum`·`namespace` 금지, `as const` 사용), `verbatimModuleSyntax: true`(`import type` 필수), `noUncheckedIndexedAccess: true`, named export 기본, 컴포넌트 `PascalCase.tsx`·유틸 `kebab-case.ts`, 단위 테스트는 대상 옆 `*.test.tsx`.
- 보안/불변 규칙: `packages/extension`은 Node 내장 모듈 import 금지(`AGENTS.md` §4.1), `innerHTML`/`dangerouslySetInnerHTML` 금지(`scripts/verify-invariants.mjs:62-75`).
- 제3자 오픈소스 고지(`AGENTS.md` §3): `tailwind-merge`·`clsx` 등 외부 패키지 신규 도입 시 사용자 승인 및 루트 `THIRD_PARTY_NOTICES.md` 라이선스 고지 필수.
- React 19(`^19.3.1`) 환경이므로 `forwardRef` 없이 `ComponentPropsWithRef<'button'>` 패턴 사용 가능.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "1. 중복 스타일을 공통 Button 컴포넌트로 추출하고 공통 Button Wrapper를만들어서 쓰는거지 tailwindcss랑 조합해서 이걸 /z_skill_intent_create 해줄래? 이런식으로 공통컴포넌트 만들고 wrapper해서 사용할수있게 다른 컴포넌트들도" (출처: 대화 요청)
- D-01: 분해 — 그룹 1/1(공통 Button·Wrapper 및 Tailwind 조합 유틸 구축 + 기타 반복 UI 공통 컴포넌트화) 묶음, 근거: ④ 의존 관계(기타 공통 컴포넌트 추출이 Button에서 확정되는 components/ui/ 디렉터리·클래스 병합 유틸·Wrapper 패턴 규약에 의존) / 폐기 대안: Button과 기타 UI 컴포넌트를 별도 intent 2건으로 분리
- 참조: `packages/extension/components/BatchQueue.tsx:46-88` `<button>` 중복 스타일 사용처(12개 파일·총 21개 중 일부)
- 참조: `packages/extension/components/EditPanel.tsx:202-209` `<button>` 중복 스타일 사용처
- 참조: `packages/extension/components/EditPromptPreview.tsx:39-45` `<button>` 중복 스타일 사용처
- 참조: `packages/extension/components/QueueItemRow.tsx:150-216` `<button>` 중복 스타일 사용처
- 참조: `packages/extension/components/PairingBanner.tsx:52-62` `<button>` 중복 스타일 사용처
- 참조: `packages/extension/components/PickToolbar.tsx:12-24` `<button>` 중복 스타일 사용처
- 참조: `packages/extension/components/HoverPinToggle.tsx:49-59` `<button>` 중복 스타일 사용처
- 참조: `packages/extension/components/PreviewEmulationToggle.tsx:33-36,52-60,69-81` `<button>` 중복 스타일 사용처
- 참조: `packages/extension/components/KeywordSegment.tsx:20-32` `<button>` Toggle/Segment 사용처(패딩/라운드 누락 등 미세 불일치 존재)
- 참조: `packages/extension/components/PlainControlsSection.tsx:138-151` `<button>` 사용처(패딩/라운드 누락 등 미세 불일치 존재)
- 참조: `packages/extension/components/Breadcrumb.tsx:45-54` `<button>` 중복 스타일 사용처
- 참조: `packages/extension/components/AdvancedOptions.tsx:21-40` `<button>` 중복 스타일 사용처
- 참조: `packages/extension/components/NoteInput.tsx:20-28` `<textarea>` 중복 스타일 사용처(4곳 중 1)
- 참조: `packages/extension/components/StyleRequestInput.tsx:20-29` `<textarea>` 중복 스타일 사용처(4곳 중 2)
- 참조: `packages/extension/components/RawCssInput.tsx:21-29` `<textarea>` 중복 스타일 사용처(4곳 중 3)
- 참조: `packages/extension/components/EditPromptPreview.tsx:31-38` `<textarea>` 중복 스타일 사용처(4곳 중 4)
- 참조: `packages/extension/components/UnitSelect.tsx:15-31` `<select>` 중복 스타일 사용처(3곳 중 1)
- 참조: `packages/extension/components/EditPanel.tsx:132-148` `<select>` 중복 스타일 사용처(3곳 중 2)
- 참조: `packages/extension/components/HoverPinToggle.tsx:60-73` `<select>` 중복 스타일 사용처(3곳 중 3)
- 참조: `packages/extension/components/DeclarationRow.tsx:60-67` `<input>` 중복 스타일 사용처(텍스트/숫자 2곳 외 포함 총 7곳)
- 참조: `packages/extension/components/PlaygroundNumberField.tsx:50-60` `<input>` 중복 스타일 사용처
- 참조: `packages/extension/components/RangeInput.tsx:37-47` `<input>` 중복 스타일 사용처
- 참조: `packages/extension/components/StatusBadge.tsx:42-83` 배지 `<span>` 중복 스타일 사용처(6곳 중 일부)
- 참조: `packages/extension/components/InstanceImpactBadge.tsx:23` 배지 `<span>` 중복 스타일 사용처
- 참조: `packages/extension/components/ScopeSelector.tsx:71,102` 배지/패널/배너 스타일 사용처
- 참조: `packages/extension/entrypoints/sidepanel/App.tsx:905-912,969-971` 패널 컨테이너(7곳)·안내/경고 배너(6곳) 스타일 사용처
- 참조: `packages/extension/package.json:13-25` 의존성 버전(`react: "^19.3.1"`, `react-dom: "^19.3.1"`, `tailwindcss: "^4.3.5"`, `@tailwindcss/vite: "^4.3.5"`)
- 참조: `packages/extension/wxt.config.ts:1,16-18` WXT·Tailwind Vite 플러그인 설정
- 참조: `packages/extension/entrypoints/sidepanel/style.css:1` 사이드패널 Tailwind v4 진입 CSS
- 참조: `packages/extension/tsconfig.json:2` TypeScript 설정 상속 위치
- 참조: `docs/code-asset-index/COMPONENTS.md:26-50,57` 기존 확장 UI 컴포넌트 자산 인덱스
- 참조: `examples/vite-react19-shadcn-tw4/src/lib/cn.ts:1-6` 참고용 클래스 병합 유틸 패턴(수정 대상 아님)
- 참조: `examples/vite-react19-shadcn-tw4/src/components/ui/Button.tsx:1-29` 참고용 React 19 + Tailwind v4 공통 Button 패턴(수정 대상 아님)
- 참조: `scripts/verify-invariants.mjs:62-75` `innerHTML`/`dangerouslySetInnerHTML` 금지 정적 가드
- 범위 밖·전제: `packages/daemon`·`packages/mcp-server`·`packages/shared` 및 `examples/`는 수정 대상이 아니며, `docs/code-asset-index/COMPONENTS.md` 갱신은 구현 완료 후 반영한다.
- 환경·재현: `@csspicker/extension` (`react: "^19.3.1"`, `react-dom: "^19.3.1"`, `tailwindcss: "^4.3.5"`, `@tailwindcss/vite: "^4.3.5"`) — 검증 명령: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`, `pnpm format:check`
- 인계 지시: `## 미해결 질문` 3건(`z_skill_grill_me -i INT-20261213-224713`) 확정 후 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 산출해 Spec/Plan Gate를 통과시킨 뒤 구현에 착수한다.

## 미해결 질문 (Open questions)
- [x] Tailwind 클래스 병합 유틸 방식: 외부 패키지(clsx + tailwind-merge, THIRD_PARTY_NOTICES.md 고지 필요) 도입 vs 의존성 없는 자체 경량 cn 유틸 사용 중 어느 방식을 채택할 것인가? → 답변: 외부 의존성 없는 자체 경량 cn 유틸 사용 (2026-12-13)
- [x] 1차 공통 컴포넌트 추출 범위: Button(+ Toggle/Segment 변형)만 먼저 구축·마이그레이션할 것인가, 아니면 Textarea·Select·Input·Badge·Panel·Banner까지 한 번에 추출·마이그레이션할 것인가? → 답변: Button + 핵심 반복 UI 전체(Textarea·Select·Input·Badge·Panel·Banner) 일괄 추출 및 마이그레이션 (2026-12-13)
- [x] 공통 Button Wrapper 계층 구조: 단일 컴포넌트(components/ui/Button.tsx에 variant·size·className 조합 + 선택적 ToggleButton) vs 저수준 BaseButton과 도메인별 Wrapper(PrimaryButton 등) 2계층 구조 중 어느 쪽으로 설계할 것인가? → 답변: 단일 Wrapper 컴포넌트 패턴 (components/ui/Button.tsx에 variant·size·className 조합 + 필요 시 ToggleButton 파생) (2026-12-13)

## 작업 (Tasks)
- [x] T-01 [P2] 경량 `cn` 유틸 및 공통 UI Wrapper 컴포넌트 신설 (`packages/extension/components/ui/` 10개 파일) (2026-12-14) — 검증: 커밋 `981643c`에 `cn.ts`·`Button`·`ToggleButton`·`Textarea`·`Select`·`Input`·`Badge`·`Panel`·`Banner`·`index.ts` 10개 실재, `packages/extension/package.json`·`pnpm-lock.yaml` 무변경(외부 의존성 0건)
- [x] T-02 [P2] 공통 UI 단위 테스트 작성 (`packages/extension/components/ui/*.test.ts(x)`) (depends: T-01) (2026-12-14) — 검증: `cn.test.ts`·`Button.test.tsx`·`ToggleButton.test.tsx`·`form-controls.test.tsx`·`display-layout.test.tsx` 5개 파일 신설, `pnpm --filter @csspicker/extension test` 108 files / 749 tests Pass
- [x] T-03 [P2] `<button>` 12개 파일(22개) `Button`·`ToggleButton` 마이그레이션 및 미세 불일치 3곳 정규화 (depends: T-02) (2026-12-14) — 검증: `components/*.tsx`·`entrypoints/sidepanel/*.tsx` 원시 `<button>` 0건, `<Button>` 14 + `<ToggleButton>` 8 = 22건
- [x] T-04 [P2] 폼 입력 `Textarea`(4곳)·`Select`(3곳)·`Input`(2곳) 마이그레이션 및 비대상(`<input>` range/checkbox/radio) 보존 (depends: T-02) (2026-12-14) — 검증: 원시 `<textarea>`·`<select>` 0건, `<Textarea>` 4·`<Select>` 3·`<Input>` 2건, 잔존 원시 `<input>` 6건은 비대상(range 1: `RangeInput.tsx`, checkbox 4, radio 1: `ScopeSelector.tsx`)
- [x] T-05 [P2] 표시·레이아웃 `Badge`(7파일 13곳)·`Panel`(7파일 7곳)·`Banner`(6파일 9곳) 마이그레이션 (depends: T-02) (2026-12-14) — 검증: `<Badge>` 7파일 14건(명세 13곳 대비 +1)·`<Panel>` 7파일 7건·`<Banner>` 6파일 9건, `Breadcrumb.test.tsx`·`RangeInput.test.tsx`·`ScopeSelector.test.tsx` 단언 포함 전 테스트 Pass
- [x] T-06 [P2] 전체 품질 게이트 검증 (`test`·`typecheck`·`build`·`lint`·`format:check`·범위/불변 규칙) (depends: T-03, T-04, T-05) (2026-12-15 재검증) — 검증: HEAD `981643c`에서 extension `test`(108/749)·`typecheck`·`build`·`pnpm lint`(oxlint 0 errors/1 warning 기존 `RangeInput.test.tsx:98`, invariants 16/16, verify-docs r1~r5=0)·`pnpm format:check` 모두 exit 0, 커밋 변경 파일 중 `packages/daemon`·`packages/mcp-server`·`packages/shared`·`examples/`·`THIRD_PARTY_NOTICES.md` 0건
- [x] T-07 [P2] 공통 자산 인덱스 갱신 (`docs/code-asset-index/COMPONENTS.md`) (depends: T-06) (2026-12-14) — 검증: 커밋 `981643c`에서 `COMPONENTS.md` 갱신(생성일시 2026-12-14 09:45:36, 672건, `components/ui/*` 9개 컴포넌트·유틸 및 Props 타입 행 추가)
