---
id: INT-20261210-222226
title: Edit 모드 CSS 속성명 행을 쉬운말 묶음 컨트롤로 교체하고 생성된 프롬프트·복사 제공
status: done
priority: P2
created: 2026-12-10
updated: 2026-12-11
updated_at: 2026-12-10T22:25:20+09:00
---

# Intent: Edit 모드 CSS 속성명 행을 쉬운말 묶음 컨트롤로 교체하고 생성된 프롬프트·복사 제공

## 문제 (Problem)
- 기본 Edit 모드는 선택 요소의 authored 선언을 CSS 속성명 그대로 표시한다 — `DeclarationRow.tsx:44` `<code>{property}</code>`, `:62` `aria-label={`${property} 값`}`.
- 행은 `createBaseline(context.authored, [])` (`App.tsx:219`, `lib/diff/baseline.ts:22`)에서만 생성되어, `border-radius` 같은 속성명을 모르는 일반 사용자는 무엇을 조정하는지 이해할 수 없다.
- Edit 모드에는 조정 결과를 사람이 읽을 수 있는 구현 지시문(프롬프트)으로 보여주거나 복사하는 수단이 없다.
- 영향: 비개발자 사용자.

## 제안 결과 (Proposed outcome)
- (A) Edit 모드에서 선택 요소 스타일을 카드/필드/버튼 류 묶음의 한글 컨트롤(슬라이더+px값·그림자 없음/약함/보통/강함·테두리 표시 토글 등)로 조정한다.
- (B) 기존 CSS 속성명 행(DeclarationRow)을 완전 제거해 Edit 모드에서 CSS 속성명이 화면에 노출되지 않는다.
- (D) 쉬운말 컨트롤로 조정한 값을 바탕으로 이미지 하단처럼 "생성된 프롬프트"(자연어 구현 지시문, 파일·요소 대상 + 묶음별 변경 내용)를 실시간 표시하고 "프롬프트 복사" 버튼으로 클립보드에 복사한다. 화면 라벨은 쉬운말("모서리")이지만 생성된 프롬프트에는 AI가 바로 구현할 수 있도록 CSS 속성명·값으로 변환해 넣는다(예: 모서리 20px → `border-radius: 20px`, 그림자 강함 → `box-shadow: 0 20px 48px -8px rgba(15,23,42,0.22)`).
- 기존처럼 페이지 프리뷰(`lib/edit-store/effects.ts:63-74` PREVIEW_SET/PREVIEW_TOGGLE_ITEM)와 데몬 전송(`lib/edit-store/daemon-adapter.ts:86-87` POST /changes)은 유지하며, 프롬프트 복사와 병행한다.
- 컨트롤 값은 내부에서 `CssDeclarationDiff`(property 기반, `packages/shared/src/schemas/css-declaration-diff.ts:5-13`)로 매핑한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 사이드패널을 쓰는 비개발자·일반 사용자.
- `packages/extension/components/EditPanel.tsx` (AdvancedOptions `:114`, DeclarationRow 루프 `:164-190`, RawCssInput `:195`, StyleRequestInput `:108`), `components/DeclarationRow.tsx`, `ValueSlider`·`KeywordSegment`·`UnitSelect`.
- 재사용 후보: `packages/extension/lib/playground/catalog.ts` (CONTROL_LABELS `:74-90`, SHADOW_LABELS `:93-98`, NUMBER_CONTROLS `:61-71`), `lib/playground/computed-mapping.ts:38-75` (GROUP_COMPUTED_MAPPINGS 컨트롤→CSS 속성 표, 현재 초기값 읽기용).
- 프롬프트 재사용 후보: `packages/extension/lib/playground/generate-prompt.ts:88` (`generatePrompt(target, values)`), 복사 `components/PlaygroundPanel.tsx:282` (`navigator.clipboard.writeText`) 및 폴백 `:285-291`.
- 테스트: `components/EditPanel.test.tsx`, `DeclarationRow.test.tsx`, `entrypoints/sidepanel/App.test.tsx`, `lib/playground/generate-prompt.test.ts`, E2E `e2e/tests/ui/slider-segment.spec.ts`, `style-request.spec.ts`, `e2e/tests/ui/playground-prompt.spec.ts`.

## 제약 (Constraints)
- shared 계약(`pending-change.ts:22,32-35,44-56`) 변경 없이 기존 `changes`/`rawCss`/`styleRequest`로 전송한다(변경 필요 시 AGENTS.md §4.2 순서: INT-20261204-014556 spec §6 선갱신).
- `as const` 유니언·named export·kebab-case/PascalCase 규칙을 따른다.
- RawCssInput·StyleRequestInput은 유지한다(사용자 선택 설명: "자연어 요청과 원시 CSS 입력만 남긴다").

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "익스텐션.png 참고해서 저렇게 구성되어야지.. border-radius 이런거 알겠냐고 모를거아니야 일반인들 사용할때" (참고 이미지: /Users/dev-juhee/Desktop/익스텐션.png — 좌측 "카드/필드/버튼·링크" 묶음 + 한글 라벨 슬라이더(폭 430px·패딩 38px·모서리 20px, 필드 간격 25px·입력 높이 40px·입력 모서리 15px, 버튼 모서리 14px·강조색 Hue 266·링크 상단 여백 22px)·그림자 드롭다운(강함)·테두리 표시 체크박스·프리셋 5종, 상단 배경 Light/Dark·뷰포트 Desktop/Mobile 390 토글, 하단 생성된 프롬프트 + Copy Prompt) (출처: 대화 요청)
- 원 요구(추가): "아니 왜 프롬프트 만드는건없어?" (출처: 대화 요청)
- 원 요구(추가 2): "내가 말한거는 모서리 둥글게 하면 프롬프트로 너가 border-radius 이렇게 프롬프트로 변환될거아니야?" (출처: 대화 요청)
- D-01 (공통): 사용자 선택 — 이번 범위는 Edit 모드 쉬운말화 + 미리보기 Light/Dark·Desktop/Mobile 390 토글 포함, 원시 CSS 속성명 행은 완전 제거. 근거: 일반 사용자는 border-radius 같은 CSS 속성명을 모름. 폐기 대안: Playground를 기본 모드로 승격(기존 "클립보드 복사만" 결정 INT-20261209-152451 번복 필요), 속성명을 고급 접힘에 유지, 한글 라벨 옆 속성명 병기.
- D-02: 쉬운말 카탈로그에 매핑되지 않은 authored 속성은 화면 컨트롤로 노출하지 않고 자연어 요청·원시 CSS 입력으로 처리 — 근거: 속성명 행 완전 제거 결정 / 폐기 대안: 미매핑 속성만 속성명 행으로 잔존.
- D-03: 분해 — 그룹 1/2: A·B·D 묶음, 근거: ④ 의존(B는 A 없이 단독 완료 불가 — 편집 수단 상실, D는 A의 컨트롤 값에 의존) / 폐기 대안: 원자별 단일 intent.
- D-04: 생성된 프롬프트·복사는 데몬 전송을 대체하지 않고 병행한다 — 근거: 사용자 정정("아니 왜 프롬프트 만드는건없어?")·기존 데몬 전송 유지 / 폐기 대안: 프롬프트 복사만 남기고 데몬 전송 제거.
- D-05: 쉬운말 ↔ CSS 변환 책임은 확장에 있다 — 화면에는 CSS 속성명을 노출하지 않고, 생성된 프롬프트와 데몬 전송 `CssDeclarationDiff.property`에는 실제 CSS 속성명(`border-radius` 등)으로 변환해 기록 — 근거: 사용자 정정("모서리 둥글게 하면 프롬프트로 너가 border-radius 이렇게 프롬프트로 변환될거아니야?") / 폐기 대안: 프롬프트에도 쉬운말만 기재(구현 에이전트가 속성을 추정해야 함).
- 참조: `packages/extension/components/DeclarationRow.tsx:44` `<code>{property}</code>`로 속성명 노출.
- 참조: `packages/extension/entrypoints/sidepanel/App.tsx:219` `createBaseline(context.authored, [])`로만 행 생성(`lib/diff/baseline.ts:22`).
- 참조: `packages/extension/lib/playground/generate-prompt.ts:88` `generatePrompt(target, values)` — Playground 프롬프트 생성기.
- 참조: `packages/extension/components/PlaygroundPanel.tsx:282` `navigator.clipboard.writeText` 복사, `:285-291` 폴백.
- 범위 밖·전제: Playground 모드 자체 변경, Light/Dark·뷰포트 토글(관련 intent INT-20261210-222227), 데몬·mcp-server 변경.
- 환경·재현: pnpm 모노레포 `packages/extension`(WXT·React 사이드패널). 사이드패널 모드 `PANEL_MODES = ['edit','playground']` (`packages/extension/entrypoints/sidepanel/App.tsx:61`), 기본 `'edit'` (`App.tsx:304`). 검증: `pnpm --filter @csspicker/extension test` (packages/shared 수정 시 `pnpm test`·`pnpm typecheck`).
- 인계 지시: 착수 전 z_skill_intent_to_specplan으로 spec/plan 산출; 컨트롤 카탈로그는 Playground catalog 재사용 우선 검토, 프롬프트 생성·복사는 `generate-prompt.ts`·`PlaygroundPanel.tsx` 복사 로직 재사용 우선 검토.
- 이전 관련: INT-20261209-152451(Playground), INT-20261206-185956(styleRequest 중심 UX·속성 편집 고급 옵션화), INT-20261208-232345(인라인 슬라이더·세그먼트).
- 관련 intent: INT-20261210-222227

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 쉬운말 컨트롤 카탈로그·그룹 매칭·`DraftPatch` 변환 모듈 (2026-12-11)
- [x] T-02 [P2] Edit 모드 프롬프트 생성기 `generateEditPrompt` (2026-12-11)
- [x] T-03 [P2] 프롬프트 미리보기·복사 훅 공유 (2026-12-11)
- [x] T-04 [P2] `EditPanel` 쉬운말 섹션 도입 + 선언 행(DeclarationRow·`data-property`) 제거 (2026-12-11)
- [x] T-05 [P2] 회귀 정리·E2E·자산 인덱스·최종 검증 (2026-12-11)

## 결과
- Edit 모드 선언 행을 쉬운말 컨트롤 12종·그룹 탭·생성 프롬프트·복사로 교체 완료(커밋 `050557e`, 게이트 `필수(하드)` 2-pass PASS_WITH_NOTES).
- 상세: [result.md](result.md)
