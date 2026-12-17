# Plan: 인스펙터 패널 컴포넌트·글자 크기 전반 확대
- Intent: [INT-20261217-230925](intent.md) | Tier: 2 | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T23:09:25+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거:
  1. 단일 패키지 `packages/embed` 내 UI 유틸리티 클래스·CSS 원시 값·관련 단위 테스트 수정으로 국소 범위다.
  2. `packages/shared` 계약 변경 없음, 공개 계약·브레이킹 체인지 없음, 아키텍처·구조 변경 없음(Tier 3 아님).
  3. 자명한 단일 지점 변경이 아니라 20개+ 파일에 걸친 다수 클래스·테스트 수정이므로 Tier 1 Fast-path는 아니다.
- **하드 게이트 후보 경로**: 없음(`[배포·계약 자산 경로]` 미해당; `packages/embed/scripts/build-embed.mjs`는 검증 기준으로만 참조하고 수정하지 않는다).
- **원 요구·출처**: "@z_skill_grill_me 버튼들 크기나 이런게 너무 작은데 글자 크기도 그렇고 전반적으로 컴포넌트들 크기를 키울 수 없나?" (출처: 대화 요청). 환경·재현: OS Linux, 작업 디렉터리 `/mnt/d/dev-Joy/CSSPicker`(pnpm 모노레포), `@tailwindcss/vite ^4.3.5`·`tailwindcss ^4.3.5`, 검증은 `AGENTS.md §4.7`에 따라 단일 패키지 `pnpm --filter <pkg> test` 및 F-E 브라우저 검증.
- **영향 경로**: `packages/embed/components/ui/*`(8 프리미티브 + 테스트 3파일), `packages/embed/embed/styles.css`, `packages/embed/embed/InspectorPanel.tsx` 및 패널 내부 렌더 컴포넌트(전이 렌더 포함). 범위 밖: `.cp-embed-fab`(`styles.css:24-36`), `PickToolbar`(`InspectorPanel.tsx:796-806`, `PickToolbar.tsx:85`), `packages/embed/lib/overlay/highlight.ts:16-39`·`layer-menu.ts:32-53`·`55-69`·`drop-indicator.ts:19-31`, `@source not` 5컴포넌트(`AgentRunStatus`, `DeclarationRow`, `PairingBanner`, `UnitSelect`, `ValueSlider`).

## 2. 실행 순서 (Steps)
- **Step 1 — 기준선·범위 가드 확인**
  - 착수: `git status --short`로 기존 변경분 확인 후, 패널 사용 파일 목록(§3 spec §3 텍스트 크기 분포)과 범위 밖 파일(`styles.css:24-36`, `InspectorPanel.tsx:796-806`, `PickToolbar.tsx`, `lib/overlay/*`, `@source not` 5컴포넌트)을 기록한다.
  - 검증: 범위 밖 파일 목록과 현행 `styles.css:19-21`·`:46-52`·`:54-59`·`:61-67` 값 확인.
  - 롤백: 읽기 전용이므로 불필요.
- **Step 2 — `packages/embed/embed/styles.css` 원시 값 확대**
  - 착수: `.cp-embed-root`(`styles.css:19-21` 3줄 중 `14px system-ui,` → `15px system-ui,`), `[data-dock='floating']`(`:49`)·`[data-dock='right']`(`:58`) `width: min(380px, calc(100vw - 24px));` → `width: min(420px, calc(100vw - 24px));`. `.cp-embed-fab`(`:24-36`), `[data-dock='bottom']`(`:61-67`), `:host`(`:12-15`) 불변.
  - 검증: `grep -n "15px\|420px\|380px\|14px" packages/embed/embed/styles.css`로 대상 3곳 외 변경 0건 확인.
  - 롤백: `git checkout -- packages/embed/embed/styles.css`.
- **Step 3 — 프리미티브 버튼·입력·셀렉트 확대 및 최소 높이 32px**
  - 착수: `Button.tsx:19-21`(`xs`/`sm`/`md`, 기본 `:35`), `Input.tsx:8-9`(기본 `:19`), `Select.tsx:8-9`, `ToggleButton.tsx:21-23`(Button 래퍼) 유틸리티를 한 단계 확대하고 최소 높이 32px 클래스(`min-h-*` 또는 동등 패딩)를 전 크기 프리셋에 적용한다. 패딩·간격은 약 1.15~1.2배.
  - 검증: `rg -n "text-\[1[0-3]px\]|text-xs|min-h-|py-" packages/embed/components/ui/{Button,Input,Select,ToggleButton}.tsx`로 전 프리셋 확인.
  - 롤백: `git checkout -- packages/embed/components/ui/Button.tsx packages/embed/components/ui/Input.tsx packages/embed/components/ui/Select.tsx packages/embed/components/ui/ToggleButton.tsx`.
- **Step 4 — 프리미티브 Textarea·Badge·Banner·Panel 확대**
  - 착수: `Textarea.tsx:8` `sm: 'p-1 text-[10px]',` → 11px(FR-5, `mono` `:22` 유지), `:9` `md` → 13px, `Badge.tsx:20-21` → 11px(기본 `:32`), `Banner.tsx:21-22` default 13px·compact 12px, `Panel.tsx:14-15` 패딩 1.15~1.2배(기본 `:30`).
  - 검증: `rg -n "text-\[10px\]|text-\[11px\]|text-xs" packages/embed/components/ui/{Textarea,Badge,Banner,Panel}.tsx` 및 `font-mono`(`Textarea.tsx:22`) 잔존 확인.
  - 롤백: `git checkout -- packages/embed/components/ui/Textarea.tsx packages/embed/components/ui/Badge.tsx packages/embed/components/ui/Banner.tsx packages/embed/components/ui/Panel.tsx`.
- **Step 5 — 패널 컨테이너·패널 내부 컴포넌트 클래스 확대**
  - 착수: `InspectorPanel.tsx:735`(`space-y-3 p-3 text-sm`), 헤더 버튼 `:751,:766`(`px-1.5 py-0.5 text-[10px]`), `NoteInput.tsx:19`·`:16`, `StatusBadge.tsx:42`, `PreviewEmulationToggle.tsx:108`, `AgentPreviewPanel.tsx:85`·`:135`·`:112`·`:215-216`, `HoverPinToggle.tsx:92,127`·`:58`, `EditPanel.tsx`, `QueueItemRow.tsx`, `PlainControlsSection.tsx`, `StyleRequestInput.tsx`, `RawCssInput.tsx`, `BatchQueue.tsx`, `EditPromptPreview.tsx:31-39`(`size="sm"` `:32-38`, `mono` `:39`), `AdvancedOptions.tsx:24,29`(`size="none"` `px-2 py-1 text-[11px]`), `ScopeSelector.tsx:72-73`, `PlaygroundNumberField.tsx:48`, `Breadcrumb.tsx:22,27`, `ConnectionStatus.tsx:58`의 텍스트·패딩·간격을 FR-2·FR-3·FR-4 기준으로 일괄 확대한다. 범위 밖(`PickToolbar`, `.cp-embed-fab`, `lib/overlay/*`)은 손대지 않는다.
  - 검증: `git diff --name-only`가 범위 내 파일만 포함하고, `rg -n "text-\[10px\]|text-\[11px\]|text-xs" packages/embed/components packages/embed/embed/InspectorPanel.tsx`에서 범위 밖 파일·`AgentRunStatus`·`DeclarationRow` 0건 확인.
  - 롤백: `git checkout -- packages/embed/components packages/embed/embed/InspectorPanel.tsx`.
- **Step 6 — 단위 테스트 단언 3파일 동반 갱신**
  - 착수: `Button.test.tsx:19-21,35-36,49`(JSX `:42` 주의), `form-controls.test.tsx:22-24,40,54-55`, `display-layout.test.tsx:23,37,47-48,62,72`의 기대 클래스 문자열을 새 프리미티브 클래스에 맞춘다.
  - 검증: `pnpm --filter @csspicker/embed test` 통과.
  - 롤백: `git checkout -- packages/embed/components/ui/Button.test.tsx packages/embed/components/ui/form-controls.test.tsx packages/embed/components/ui/display-layout.test.tsx`.
- **Step 7 — 정적·단위·빌드 가드 검증**
  - 착수: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`, `pnpm --filter @csspicker/embed build`(상한 `550 * 1024` bytes, `build-embed.mjs:18,102-111`), 루트 `pnpm lint`, `pnpm format:check`. `packages/embed` Node 내장 모듈 import 0건(`AGENTS.md §4.1`, `.oxlintrc.json:71-96`) 확인.
  - 검증: 전 명령 Exit Code 0, 빌드 크기 가드 통과.
  - 롤백: 실패 시 해당 Step 2~6 수정분 `git checkout -- <경로>` 후 재적용.
- **Step 8 — F-E 브라우저·E2E 검증 및 정합성 게이트**
  - 착수: `ego-browser → Aside MCP → Playwright` 순으로 패널 렌더링·콘솔 에러 0건 확인. E2E는 사전 `pnpm build` 후 `pnpm exec playwright test --config=e2e/playwright.config.ts --project ui-shadcn e2e/tests/ui/layer-cycling.spec.ts`(`e2e/README.md:90`, 사전 `pnpm build` `e2e/README.md:63,85`) 등으로 420px 확장 시 좌표 클릭(`layer-cycling.spec.ts:34,60,83,94,131`, `dom-move-ui.spec.ts:59-67`) 패널 겹침 회귀를 확인한다. 이후 `§A` 정합성 게이트(`조건부-실행` 1-pass)를 수행한다.
  - 검증: 콘솔 에러 0건·정상 렌더링, E2E 결과 기록, 정합성 `PASS`/`PASS_WITH_NOTES`.
  - 롤백: 회귀 시 원인 Step 수정분 `git checkout -- <경로>` 후 Step 7 재실행.

## 3. Intent 태스크 매핑
- **(intent.md에 태스크 미분해)** — `intent.md` `## 작업`은 `- [ ] T-01 [P2] (착수 시 분해 예정)` 1건뿐이므로 아래처럼 Step에 매핑한다.

  | Intent 태스크 | 우선순위 | Plan Step | 제안 결과 대응 |
  | :--- | :--- | :--- | :--- |
  | T-01 `(착수 시 분해 예정)` | P2 | Step 1~8 | spec §8 AC-1~AC-10 |

- 인계 지시: 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 산출하고 Spec/Plan Gate 통과 후 구현 파이프라인(planner → implementer → tester → §A 정합성 게이트)을 진행한다.

## 4. 검증 계획 (DoD)
- **게이트**: `게이트: 조건부-실행 / 근거: 저위험 ① 미충족(예상 변경 파일 20개+ > 3, 단일 모듈 packages/embed) · ③ 미충족(FR+AC > 3) / 방식: 1-pass`
- **단위·타입·린트**: `pnpm --filter @csspicker/embed test`(`vitest.config.ts:13-19` include `lib/**/*.test.{ts,tsx}`, `components/**/*.test.{ts,tsx}`, `embed/**/*.test.{ts,tsx}`), `pnpm --filter @csspicker/embed typecheck`, 루트 `pnpm lint`, `pnpm format:check` 통과.
- **빌드**: `pnpm --filter @csspicker/embed build` 통과 및 JS 번들 `550 * 1024` bytes 상한 가드(`build-embed.mjs:18,102-111`) 충족.
- **F-E 브라우저**: `ego-browser → Aside MCP → 프로젝트 E2E(Playwright)` 순 폴백, 콘솔 에러 0건·정상 렌더링 확인. E2E 예: `pnpm exec playwright test --config=e2e/playwright.config.ts --project ui-shadcn e2e/tests/ui/layer-cycling.spec.ts`(사전 `pnpm build`; `ui-shadcn` project `**/ui/**/*.spec.ts`, timeout 180s).
- **범위·불변 검증**: 범위 밖 파일(`.cp-embed-fab`, `PickToolbar`, `lib/overlay/*`, `@source not` 5컴포넌트) diff 0건, `packages/shared` 무변경, `packages/embed` Node 내장 모듈 import 0건, `@theme`·CSS 변수·폰트 토큰 신설 0건, UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행·2-space.
- **DoD**: spec §8 AC-1~AC-10 충족 + `zAgent-code-tester` Pass + `§A` `조건부-실행` 1-pass `PASS`/`PASS_WITH_NOTES`.
- **환경·재현**: OS Linux, 작업 디렉터리 `/mnt/d/dev-Joy/CSSPicker`(pnpm 모노레포), `@tailwindcss/vite ^4.3.5`·`tailwindcss ^4.3.5`.

## 5. 리스크 · 파급
- **결정·폐기 대안**: D-01 패널 내부만(폐기: 패널+오버레이 전체) / D-02 한 단계 확대(폐기: 대폭 확대 본문 16px·버튼 36~40px, 사용자 조절 스케일 100/115/130%) / D-03 클릭 최소 32px(폐기: 비례 확대만, 최소 36px) / D-04 10px 모노 → 11px(폐기: 12px 통일, 10px 유지) / D-05 도킹 폭 380px→420px(폐기: 380px 유지, 440px).
- **제약·불변 계약**: Tailwind v4 `@import 'tailwindcss' source(none);`·`@theme`/CSS 변수 없음 → `styles.css` 원시 값·유틸리티 클래스 개별 수정. `packages/embed` Node 내장 모듈 import 금지(`AGENTS.md §4.1`). `packages/shared` 계약 변경 없음. UTF-8 No BOM·순수 LF·파일 끝 개행·2-space.
- **범위 밖·전제**: FAB 런처·`PickToolbar`·페이지 오버레이 인라인 CSS(`lib/overlay/highlight.ts:16-39`, `layer-menu.ts:32-53`·`55-69`, `drop-indicator.ts:19-31`) 미변경. 미사용 5컴포넌트(`@source not` 제외) 미변경. `KeywordSegment`·`RangeInput`·`PlaygroundNumberField`는 사용 중이라 제외 대상 아님.
- **리스크**:
  1. 다수 파일(20개+) 유틸리티 클래스 누락·불일치 — spec §3 분포·§6 전이표로 대조.
  2. `Button.test.tsx:42` JSX와 실제 단언 `:49` `toContain('px-2 py-1.5')` 혼동 방지.
  3. 참조 경로 보정: `Textarea`는 `packages/embed/components/ui/Textarea.tsx:8,22`, `Badge`는 `packages/embed/components/ui/Badge.tsx`, `EditPromptPreview.tsx:32-38`은 `size="sm"`까지·`mono`는 `:39`, 오버레이 범위는 `highlight.ts:16-39`·`layer-menu.ts:32-53`·`55-69`·`drop-indicator.ts:19-31`로 읽는다.
  4. 420px 확장 시 E2E `boundingBox()` 좌표 클릭(`layer-cycling.spec.ts:34,60,83,94,131`, `dom-move-ui.spec.ts:59-67`) 패널 겹침 회귀는 E2E에서 검출.
  5. JS 번들 `550 * 1024` bytes 가드 초과 가능성 — Step 7 빌드 검증.
  6. `size="none"` 호출(`AdvancedOptions.tsx:24,29`)·헤더 버튼(`InspectorPanel.tsx:751,766`)은 프리미티브만으로 확대되지 않으므로 개별 클래스 확인.
- **미확정·가정**: `@theme`·CSS 변수·폰트 토큰 없음 전제, 420px 확장은 글자·컴포넌트 확대 시 줄바꿈·가로 스크롤 방지 목적.

## 6. 실행 흐름
```mermaid
flowchart TD
  A["Step 1 기준선·범위 가드 확인"] --> B["Step 2 styles.css 폰트 15px·도킹 폭 420px"]
  B --> C["Step 3 Button/Input/Select/ToggleButton 확대·최소 높이 32px"]
  C --> D["Step 4 Textarea/Badge/Banner/Panel 확대"]
  D --> E["Step 5 InspectorPanel·패널 내부 컴포넌트 확대"]
  E --> F["Step 6 단위 테스트 3파일 단언 갱신"]
  F --> G["Step 7 test·typecheck·build·lint·format:check"]
  G -->|실패| R["해당 Step 수정분 git checkout 후 재적용"]
  R --> G
  G -->|통과| H["Step 8 F-E 브라우저·E2E·§A 정합성 게이트 1-pass"]
  H -->|회귀| R
  H -->|통과| I["DoD 충족 — 완료 보고"]
```
