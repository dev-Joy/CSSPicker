---
id: INT-20261217-230925
title: 인스펙터 패널 컴포넌트·글자 크기 전반 확대
status: done
priority: P2
created: 2026-12-17
updated: 2026-12-18
updated_at: 2026-12-17T23:09:25+09:00
---

# Intent: 인스펙터 패널 컴포넌트·글자 크기 전반 확대

## 문제 (Problem)
- CSSPicker 인스펙터 패널의 버튼·입력·셀렉트 등 공통 UI와 글자(본문 14px, 보조 11~12px, 일부 10px)가 작아 사용자가 조작·판독에 불편을 겪는다.

## 제안 결과 (Proposed outcome)
- 인스펙터 패널 내부 전체를 한 단계 확대: 본문 14px→15px, 보조 11px→12px·12px→13px, 버튼 패딩·아이콘·간격 약 1.15~1.2배.
- 버튼·입력·셀렉트 클릭 영역 최소 높이 32px 보장.
- 10px 모노스페이스 로그·코드 블록은 10px→11px로 소폭 확대.
- floating/right 도킹 패널 폭 380px→420px 확대.

## 영향 사용자 및 시스템 (Affected users and systems)
- CSSPicker 사용자(개발자), `packages/embed` 인스펙터 패널 공통 UI 프리미티브(`components/ui/*`), `embed/styles.css`, `embed/InspectorPanel.tsx` 및 패널 내 컴포넌트, 관련 단위 테스트.

## 제약 (Constraints)
- 범위는 인스펙터 패널 내부만. FAB 런처(`.cp-embed-fab`)·요소 선택 툴바(PickToolbar·`[data-cp-embed-panel]` 내부 `InspectorPanel.tsx:796`에 렌더되더라도 사용자 선택으로 제외)·페이지 오버레이(하이라이트/레이어 메뉴/드롭 인디케이터)는 변경하지 않는다.
- 패널 미사용 컴포넌트(`AgentRunStatus`, `DeclarationRow`, `PairingBanner`, `UnitSelect`, `ValueSlider`)는 제외.
- Tailwind v4 `@import 'tailwindcss' source(none);` 사용, `@theme`·CSS 변수·폰트 토큰 없음 → `embed/styles.css` 원시 값과 컴포넌트 유틸리티 클래스를 개별 수정해야 한다.
- `packages/embed`는 Node 내장 모듈을 import하지 않는다(`AGENTS.md §4.1`). `packages/shared` 계약 변경 없음.
- 프리미티브 크기 클래스 문자열을 단언하는 단위 테스트 3파일(`Button.test.tsx`, `form-controls.test.tsx`, `display-layout.test.tsx`)은 동반 수정이 필요하다.
- JS 번들 크기 상한 `550 * 1024` bytes(`packages/embed/scripts/build-embed.mjs:18`, `packages/embed/scripts/build-embed.mjs:72` define) 가드 존재.
- 모든 텍스트 파일은 UTF-8 No BOM·순수 LF·파일 끝 개행·2-space.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "@z_skill_grill_me 버튼들 크기나 이런게 너무 작은데 글자 크기도 그렇고 전반적으로 컴포넌트들 크기를 키울 수 없나?" (출처: 대화 요청)
- D-01: 적용 범위 — 인스펙터 패널 전체 내부(공통 UI + 버튼·글자 크기·여백 일관 확대), FAB 런처·요소 선택 툴바·페이지 오버레이 제외 — 근거: 사용자 선택(패널만 확대) / 폐기 대안: 패널+오버레이 전체 확대
- D-02: 확대 수준 — 한 단계 확대(본문 14px→15px, 보조 11px→12px·12px→13px, 버튼 패딩·아이콘·간격 약 1.15~1.2배) — 근거: 기존 레이아웃을 유지하며 가독성·조작감 개선 / 폐기 대안: 대폭 확대(본문 16px, 버튼 최소 36~40px), 사용자 조절 스케일(100/115/130%)
- D-03: 클릭 영역 최소 높이 32px 보장(버튼·입력·셀렉트) — 근거: 비례 확대만 하면 xs/sm 버튼이 24~28px 수준으로 남는 문제 방지 / 폐기 대안: 비례 확대만, 최소 36px 보장
- D-04: 10px 모노스페이스 로그·코드 블록은 10px→11px로 소폭 확대 — 근거: 가독성을 높이되 밀도 높은 출력 영역 특성 유지 / 폐기 대안: 12px까지 통일, 10px 그대로 유지
- D-05: floating/right 도킹 패널 폭 380px→420px 확대 — 근거: 글자·컴포넌트 확대 시 줄바꿈·가로 스크롤 방지 / 폐기 대안: 380px 유지, 440px 확대
- 참조: `packages/embed/components/ui/Button.tsx:19` xs=`px-1.5 py-0.5 text-[11px]`
- 참조: `packages/embed/components/ui/Button.tsx:20` sm(기본값 `Button.tsx:35`)=`px-2 py-1 text-[11px]`
- 참조: `packages/embed/components/ui/Button.tsx:21` md=`px-3 py-1 text-xs`
- 참조: `packages/embed/components/ui/Input.tsx:8` xs=`px-1 py-0.5 text-[11px]` / `Input.tsx:9` sm(기본값 `Input.tsx:19`)=`px-1.5 py-0.5 text-xs`
- 참조: `packages/embed/components/ui/Select.tsx:8-9` xs=`px-1 py-0.5 text-[11px]`, sm(기본)=`px-1 py-0.5 text-xs`
- 참조: `packages/embed/components/ui/Textarea.tsx:8-9` sm=`p-1 text-[10px]`, md(기본)=`px-2 py-1 text-xs`; `Textarea.tsx:22` mono 시 `font-mono`
- 참조: `packages/embed/components/ui/Badge.tsx:20-21` xs=`px-1 text-[10px]`(기본 `Badge.tsx:32`), sm=`px-1.5 py-0.5 text-[10px]`
- 참조: `packages/embed/components/ui/Banner.tsx:21-22` default=`p-2 text-xs`, compact=`px-1.5 py-0.5 text-[11px]`
- 참조: `packages/embed/components/ui/Panel.tsx:14-15` sm=`p-1.5`, md(기본)=`p-2`
- 참조: `packages/embed/components/ui/ToggleButton.tsx:21-23` Button 래퍼(자체 크기 클래스 없이 `size` 전달)
- 참조: `packages/embed/embed/styles.css:17-22` `.cp-embed-root` `font: 14px system-ui, sans-serif`
- 참조: `packages/embed/embed/styles.css:24-36` `.cp-embed-fab` `padding: 8px 14px; font: 600 12px system-ui` (범위 밖)
- 참조: `packages/embed/embed/styles.css:46-52` `[data-dock='floating']` `width: min(380px, calc(100vw - 24px)); max-height: min(70vh, 640px)`
- 참조: `packages/embed/embed/styles.css:54-59` `[data-dock='right']` `width: min(380px, calc(100vw - 24px))`
- 참조: `packages/embed/embed/styles.css:61-67` `[data-dock='bottom']` 전폭 `max-height: 60vh`
- 참조: `packages/embed/embed/styles.css:1-10` `@import 'tailwindcss' source(none);` + `@source`/`@source not`; `styles.css:12-15` `:host { all: initial; display: block; }`; `@theme`·CSS 변수·폰트 토큰 없음
- 참조: `packages/embed/embed/InspectorPanel.tsx:732` 최상위 `cp-embed-root` / `InspectorPanel.tsx:734-740` 패널 `<section className="cp-embed-panel space-y-3 p-3 text-sm" data-cp-embed-panel ...>`
- 참조: `packages/embed/embed/InspectorPanel.tsx:745-770` 헤더 dock/접기 버튼 `px-1.5 py-0.5 text-[10px]`(`:751`, `:766`)
- 참조: `packages/embed/components/Badge.tsx` 등 10px 사용: `InspectorPanel.tsx:751`, `:766`, `NoteInput.tsx:19`, `StatusBadge.tsx:42`, `PreviewEmulationToggle.tsx:108`, `AgentPreviewPanel.tsx:85`, `HoverPinToggle.tsx:92,127`
- 참조: `packages/embed/components/Textarea.tsx:8,22` 10px 모노 호출: `EditPromptPreview.tsx:32-38`(프롬프트 미리보기 `size="sm" mono`), `AgentPreviewPanel.tsx:215-216`(`size="sm"`)
- 참조: `packages/embed/components/EditPanel.tsx:81-200` 등 다수 `text-[11px]` 사용 15개+ 파일(EditPanel, QueueItemRow, PlainControlsSection, StyleRequestInput, RawCssInput, BatchQueue, EditPromptPreview, HoverPinToggle, AdvancedOptions, ScopeSelector, PlaygroundNumberField, NoteInput, AgentPreviewPanel, InspectorPanel, ui 프리미티브)
- 참조: `packages/embed/components/ui/Button.test.tsx:19-21,35-36,42,49` 크기 클래스 단언 / `form-controls.test.tsx:22-24,40,54-55` / `display-layout.test.tsx:23,37,47-48,62,72`
- 참조: `packages/embed/embed/embed-app.tsx:85` `applyShadowStyles(doc, shadow, readEmbedCss())` / `shadow-styles.ts:4-23` adoptedStyleSheets 우선, `<style>` 폴백
- 참조: `packages/embed/embed/embed-app.test.tsx:170-199` `[data-cp-embed-panel]`·`data-dock`·`[data-cp-embed-fab]` 존재만 단언(폭·폰트 단언 없음); `e2e/tests/ui/layer-cycling.spec.ts:34,83` 및 `e2e/tests/ui/dom-move-ui.spec.ts:59-66` 대상 `boundingBox` 기반 클릭(420px 확장 시 패널 겹침 가능성)
- 참조: `packages/embed/package.json:17,23` `@tailwindcss/vite ^4.3.5`·`tailwindcss ^4.3.5`; `packages/embed/scripts/build-embed.mjs:4,9,18,39-47,72` Vite tailwindcss 플러그인 빌드, JS 번들 상한 `550 * 1024` bytes
- 참조: `packages/embed/lib/overlay/highlight.ts:17-36`, `layer-menu.ts:33-68`, `drop-indicator.ts:22-25` 페이지 오버레이 인라인 CSS(범위 밖)
- 범위 밖·전제: FAB 런처(`.cp-embed-fab`)·요소 선택 툴바(PickToolbar)·페이지 오버레이(하이라이트/레이어 메뉴/드롭 인디케이터) 미변경; 패널 미사용 5컴포넌트는 Tailwind `@source not` 제외 대상이며 변경 불필요; 패널 폭 확대(420px)로 E2E 대상 좌표 클릭이 패널과 겹칠 가능성 검증 필요.
- 환경·재현: OS Linux, 작업 디렉터리 `/mnt/d/dev-Joy/CSSPicker`(pnpm 모노레포), `@tailwindcss/vite ^4.3.5`·`tailwindcss ^4.3.5`, 검증은 `AGENTS.md §4.7`에 따라 단일 패키지 `pnpm --filter <pkg> test` 및 F-E 브라우저 검증.
- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 산출하고 Spec/Plan Gate 통과 후 구현 파이프라인(planner → implementer → tester → §A 정합성 게이트)을 진행한다.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 기준선·범위 가드 확인 (plan Step 1) (2026-12-18)
- [x] T-02 [P2] `styles.css` 원시 값 확대 — `.cp-embed-root` 15px·floating/right 도킹 폭 420px (plan Step 2) (2026-12-18)
- [x] T-03 [P2] Button·Input·Select·ToggleButton 확대 및 최소 높이 32px 적용 (plan Step 3) (2026-12-18)
- [x] T-04 [P2] Textarea·Badge·Banner·Panel 확대 (plan Step 4) (2026-12-18)
- [x] T-05 [P2] InspectorPanel·패널 내부 컴포넌트 텍스트·패딩·간격 확대 (plan Step 5) (2026-12-18)
- [x] T-06 [P2] 단위 테스트 3파일 크기 클래스 단언 갱신 (plan Step 6) (2026-12-18)
- [x] T-07 [P2] test·typecheck·build·lint·format:check 및 번들 상한 가드 검증 (plan Step 7) (2026-12-18)
- [x] T-08 [P2] F-E 브라우저·E2E 420px 겹침 검증 및 §A 정합성 게이트 1-pass (plan Step 8) (2026-12-18)

## 결과
- 인스펙터 패널 내부를 한 단계 확대(본문 15px·보조 12/13px·10px 모노 11px·버튼/입력/셀렉트 최소 높이 32px·floating/right 도킹 폭 420px)하고 `packages/embed` 31파일을 수정했다(범위 밖 diff 0건).
- embed test 123 files/928 tests·typecheck·build(536,330 bytes)·`pnpm build`·`pnpm lint`·`pnpm format:check`·Playwright E2E 3 passed, §A `조건부-실행` 1-pass `PASS`.
- 상세: [result.md](result.md)
