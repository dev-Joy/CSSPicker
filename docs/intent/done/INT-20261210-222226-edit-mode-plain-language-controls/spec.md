# Spec: Edit 모드 CSS 속성명 행을 쉬운말 묶음 컨트롤로 교체하고 생성된 프롬프트·복사 제공
- Intent: [INT-20261210-222226](intent.md) | Status: planned | 작성일: 2026-12-10
- Intent updated_at: 2026-12-10T22:25:20+09:00

## 1. 개요
- **문제**: 기본 Edit 모드(`PANEL_MODES = ['edit','playground']` `packages/extension/entrypoints/sidepanel/App.tsx:65-66`, 기본값 `'edit'` `:308`)는 선택 요소의 authored 선언을 CSS 속성명 그대로 노출한다 — `DeclarationRow.tsx:44` `<code>{property}</code>`, `:62` `aria-label={`${property} 값`}`. 행은 `App.tsx:223` `createBaseline(context.authored, [])`에서만 생성되므로(`lib/diff/baseline.ts:22-46`) CSS 속성명을 모르는 일반 사용자는 무엇을 조정하는지 이해할 수 없고, 조정 결과를 구현 지시문으로 복사할 수단도 없다.
- **제안 결과**: (A) 선택 요소의 스타일을 카드/필드/버튼 류 **쉬운말 묶음 컨트롤**(한글 라벨 슬라이더·px 숫자, 그림자 4단계 세그먼트, 테두리 표시 토글)로 조정한다. (B) CSS 속성명 행을 Edit 모드 화면에서 **완전 제거**한다(고급 접힘에도 잔존 금지). (D) 조정값을 "생성된 프롬프트"(대상 파일·요소 + 묶음별 `CSS 속성명: 값`)로 실시간 표시하고 `프롬프트 복사` 버튼으로 클립보드에 복사한다. 기존 프리뷰·데몬 전송은 그대로 병행한다.
- **확정 결정 반영**: D-01 쉬운말화 + 속성명 행 완전 제거(Light/Dark·뷰포트 토글은 `INT-20261210-222227` 소관, 범위 밖) / D-02 카탈로그 미매핑 authored 속성은 컨트롤로 노출하지 않음 / D-03 A·B·D 단일 묶음 / D-04 프롬프트·복사는 데몬 전송을 대체하지 않고 병행(`changes`/`rawCss`/`styleRequest` 계약 변경 0건) / D-05 쉬운말↔CSS 변환 책임은 확장 — 화면은 쉬운말, 프롬프트와 `changes[].property`는 실제 CSS 속성명.
- **설계 확정(질문 아님, 근거 기록)**:
  - SD-1 컨트롤 가시성은 **baseline(authored) 기준**이다. `createBaseline(context.authored, [])`가 computed를 받지 않으므로(`App.tsx:223`) authored 선언이 없는 속성은 컨트롤로 만들지 않는다(D-02와 일치, `DeclarationRow` 루프와 동일 모집단).
  - SD-2 참고 이미지의 **프리셋 5종은 제외**한다. 프리셋은 `PlaygroundValues`(card·field·action 동시) 전체를 덮어쓰는 모델(`lib/playground/presets.ts:18-30`, `types.ts:56-62`)이라 요소 1개 편집·미매핑 속성 비노출(D-02)과 충돌하고, authored 값 무단 덮어쓰기를 유발한다.
  - SD-3 쓰기 대상 속성은 **baseline에 이미 존재하는 속성을 우선**하고(예: `border-radius` 존재 시 `border-radius`, longhand만 있으면 `border-top-left-radius`), 없으면 카탈로그 첫 후보(shorthand)를 신규 추가한다. 값이 기준선과 같아지면 `collectChanges`가 원복으로 제외한다(`lib/diff/baseline.ts:56-88`).
  - SD-4 프롬프트는 **노출된 컨트롤 전체의 유효값**을 나열한다(변경분 한정 아님). 복사본 하나로 요소 스타일 전체를 재현할 수 있고, 변경/미변경 혼합 시에도 결과가 결정적이다.
  - SD-5 Playground의 `generatePrompt`(`lib/playground/generate-prompt.ts:88`)는 **변경하지 않고**, 동일 파일에 `generateEditPrompt`를 추가해 `sanitizeSegment`·`PROMPT_FIELD_MAX`(`:14-26`)를 재사용한다(Playground 회귀 0건).
  - SD-6 위험 최소화를 위해 `DeclarationRow.tsx`·`UnitSelect.tsx`·`ValueSlider.tsx` 파일은 삭제하지 않고 **Edit 모드에서 미사용 전환**만 한다(원복·후속 재사용 대비). dead code 정리는 후속 후보로 §9에 남긴다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `packages/extension/components/EditPanel.tsx` 구조 개편: 쉬운말 컨트롤 섹션 신설, AdvancedOptions에서 선언 행 루프(`:163-193`) 제거, 생성 프롬프트 블록 추가.
- 신규 `packages/extension/lib/plain-controls/` 모듈: 컨트롤 카탈로그, baseline 파생, `DraftPatch` 변환, `generateEditPrompt`.
- 신규 컴포넌트: `PlainControlsSection`(그룹 탭 + 컨트롤), `PlainNumberControl`/`PlainShadowControl`/`PlainBorderControl`(또는 단일 파일 내부 컴포넌트), `EditPromptPreview`, `use-clipboard-copy` 훅.
- `PlaygroundPanel`의 복사 로직을 훅으로 치환(동작 불변, 중복 제거).
- 단위 테스트 신규·갱신, Edit 모드 E2E 재작성, `docs/code-asset-index/COMPONENTS.md` 신규 자산 등재.
### Out-of-scope
- Playground 모드 UI·`generatePrompt` 동작 변경(`e2e/tests/ui/playground-prompt.spec.ts`는 그대로 통과해야 한다).
- Light/Dark·Desktop/Mobile 390 토글, 배경 미리보기 — `INT-20261210-222227` 소관.
- 프리셋 5종(SD-2), 브랜드 헤더 입력, 라벨 방식/링크 배치 등 화면 단위 컨트롤.
- 데몬·`mcp-server`·`packages/shared` 스키마 변경(계약 불변), `POST /changes` 경로 변경.
- CSS 속성명 행을 고급 접힘에 남기는 대안(D-01에서 폐기).

## 3. 영향 시스템 · 모듈 · 데이터
| 경로 | 확인된 사실(`경로:라인` ±0) | 변경 성격 |
| :--- | :--- | :--- |
| `packages/extension/components/EditPanel.tsx` | `:29-43` `EditPanelProps`(`item`·`selectionLabel?`·`onChange(DraftPatch)`·`onPreviewToggle`·`onConfirmInstance`·`onSend`·`sendDisabled?`·hoverPin 3종·`onHoverPinToggle?`) / `:60-65` `advancedOpen`(기본 false)·`openFor` / `:108-111` `StyleRequestInput` / `:112` `NoteInput` / `:114-196` `AdvancedOptions`(pseudoState `:115-134`, 토큰 힌트 `:136-151`, `HoverPinToggle` `:153-161`, 선언 행 루프 `:163-193`, `RawCssInput` `:195`) / `:198-207` `InstanceImpactBadge` / `:209-227` 프리뷰 체크박스+`Pending 일괄 전송` / `:228-232` 전송 차단 안내 | 수정 |
| `packages/extension/components/DeclarationRow.tsx` | `:42` 루트 `data-property` / `:44` `<code>{property}</code>` / `:62` `aria-label={`${property} 값`}` / `:68` `UnitSelect` / `:69-73` `ValueSlider` / `:74-83` `KeywordSegment` / `:85-87` matchedToken 안내 | 미사용 전환 |
| `packages/extension/components/ValueSlider.tsx` | `:8-13` props(`property`,`value`,`unit`,`onChange`) / `:15-19` `sliderRangeOf` 기반 범위 | 미사용 전환 |
| `packages/extension/components/UnitSelect.tsx` | `:5` `UNIT_OPTIONS: readonly CssValueUnit[] = ['px', 'rem', '%', 'auto']` | 미사용 전환 |
| `packages/extension/components/KeywordSegment.tsx` | `:3-8` props(`property`,`options`,`value`,`onSelect`) / `:14-17` `role="group"`·`aria-label={`${property} 선택지`}`·`aria-pressed` | 재사용 |
| `packages/extension/components/PlaygroundNumberField.tsx` | `:8-18` props(`label`,`value`,`min`,`max`,`step?`,`unit?`,`fallback?`,`onChange`) / `:30-32` clamp·round | 재사용 |
| `packages/extension/components/RangeInput.tsx` | 슬라이더 공통 마크업(`PlaygroundNumberField`·`ValueSlider` 공용) | 재사용 |
| `packages/extension/components/PlaygroundPanel.tsx` | `:183` `const prompt = generatePrompt(target, values)` / `:272-286` `handleCopy`(`:274` `navigator.clipboard.writeText`, 실패 시 `preview.focus(); preview.select()`) / `:520-537` `aria-label="생성 프롬프트"` textarea + `프롬프트 복사` 버튼 | 복사 훅 공유 |
| `packages/extension/lib/playground/catalog.ts` | `:14-19` `SHADOW_VALUE_OF`(강함=`0 20px 48px -8px rgba(15,23,42,0.22)`) / `:21-39` `DEFAULT_VALUES` / `:41-57` `PlaygroundNumberControlKey`+`NumberControlSpec` / `:60-70` `NUMBER_CONTROLS` 9종 / `:73-89` `CONTROL_LABELS` / `:92-104` `SHADOW_LABELS`+`SHADOW_BY_LABEL` / `:152-174` `shadowLevelOf` | 재사용 |
| `packages/extension/lib/playground/computed-mapping.ts` | `:38-68` `GROUP_COMPUTED_MAPPINGS`(card→`width`·`padding-top`·`border-top-left-radius`·`box-shadow`·`border-top-width`, field→`margin-bottom`·`height`·`border-top-left-radius`, action→`border-top-left-radius`) / `:70-77` `mappedControlKeysOf` | 재사용(읽기 매핑 근거) |
| `packages/extension/lib/playground/generate-prompt.ts` | `:14-26` `PROMPT_FIELD_MAX=120`·`sanitizeSegment` / `:28-49` `groupHeadingOf`(`■ 카드 — 화면의 카드 컨테이너`) / `:75-86` `introOf` / `:88` `generatePrompt` / `:144-151` 블록 조립(`\n\n`) | 재사용(불변) |
| `packages/extension/lib/playground/hue-to-hex.ts` | `hueToHex` — 강조색 hue→hex 변환 | 재사용 |
| `packages/extension/lib/diff/baseline.ts` | `:12-19` `BaselineEntry`/`Baseline`(`ReadonlyMap`) / `:22-46` `createBaseline`(authored 우선) / `:56-88` `collectChanges`(원복 값 제외) | 재사용(불변) |
| `packages/extension/lib/edit-store/reducer.ts` | `:23-35` `applyDraftPatch`(edits/units → `collectChanges` 재계산) / `:63-71` rawCss·note·styleRequest 반영 | 재사용(불변) |
| `packages/extension/lib/edit-store/effects.ts` | `:46-81` `sendPreviewSet`(rawCss/선언 규칙 탈출 시 제거) / `:140-151` `item/togglePreview` / `:220-230` `sendPending` | 재사용(불변) |
| `packages/extension/lib/edit-store/batch.ts` | `:68-76` `sendDrafts`(draft만 `draftInputOf`→`postChanges`) | 재사용(불변) |
| `packages/extension/lib/edit-store/daemon-adapter.ts` | `:86-87` `POST /changes {items}` / `:94-118` 401/400/429 매핑 | 재사용(불변) |
| `packages/extension/lib/edit-store/types.ts` | `:129-148` `draftInputOf`(changes·rawCss·note·styleRequest·instanceCount) | 재사용(불변) |
| `packages/extension/lib/edit-store/selectors.ts` | `:25-39` `selectSendBlockReason`(초안·refine·인스턴스 확인) | 재사용(불변) |
| `packages/extension/lib/edit-store/store-context.ts` | `:10-30` `EditStore` 계약(`updateDraft`·`togglePreview`·`sendPending` 등) | 재사용(불변) |
| `packages/extension/lib/edit-store/provider.tsx` | `:149-155` `updateDraft` → `draft/update` dispatch | 재사용(불변) |
| `packages/extension/entrypoints/sidepanel/App.tsx` | `:65-66` `PANEL_MODES`/`PanelMode` / `:223` `createBaseline(context.authored, [])` / `:308` `useState<PanelMode>('edit')` / `:1193-1209` 모드 전환 버튼 / `:1266-1286` `EditPanel` props 배선 | 무변경(배선 유지) |
| `packages/shared/src/schemas/css-declaration-diff.ts` | `:4-13` `CssValueUnitSchema=['px','rem','%','auto']`·`CssDeclarationDiffSchema` | 무변경(계약) |
| `packages/shared/src/schemas/pending-change.ts` | `:33` `changes` max / `:34` `rawCss?` / `:36` `styleRequest?` / `:43-54` 전송 가능 refine(합계 ≥ 1) | 무변경(계약) |
| `docs/code-asset-index/COMPONENTS.md` | `:30-47` `DeclarationRow`·`EditPanel`·`KeywordSegment`·`PlaygroundNumberField`·`PlaygroundPanel`·`UnitSelect`·`ValueSlider` 등재, `:337` `generatePrompt` 등재 | 갱신(신규 자산 등재) |

- **데이터**: 영속 스키마 변경 없음. 신규 모듈은 순수 함수 + 로컬 컴포넌트 상태(활성 그룹)만 가진다. `DraftPatch`(`edits`/`units`) 기존 계약만 사용한다.

## 4. 기능 요구사항 (FR-n)
- **FR-1 쉬운말 컨트롤 카탈로그**: `lib/plain-controls/catalog.ts`에 12개 컨트롤 스펙을 `as const satisfies`로 정의한다 — 키·한글 라벨·그룹·종류(`number`|`shadow`|`boolean`)·CSS 대상 후보(우선순위 배열)·단위·범위·프롬프트 문구. 라벨/그림자 값/범위는 `lib/playground/catalog.ts`(`:60-70`, `:73-89`, `:92-104`, `:14-19`)를 재사용하고 문자열을 중복 정의하지 않는다. §6 표가 SSOT다.
- **FR-2 대상 그룹 결정**: baseline에서 그룹별 "매칭된 컨트롤 수"를 계산하고, 최다 매칭 그룹을 기본 활성으로 둔다(동률 시 `card`→`field`→`action` 순). 사용자는 그룹 탭으로 전환할 수 있고, 매칭 0인 그룹은 탭에서 제외한다. 모든 그룹이 0이면 §7 빈 상태 문구를 표시한다(§10 질문 1의 확정 시 조정 가능).
- **FR-3 컨트롤 값 도출**: `derive.ts`가 `Baseline`에서 컨트롤별 유효값을 계산한다 — 수치는 `parseNumeric`(`lib/diff/units.ts`), 그림자는 `shadowLevelOf`(`catalog.ts:152-174`, 미일치 시 `null`+`기본값` 배지), 테두리는 `parseNumeric(width) > 0`, 불리언(전체 폭)은 값 문자열 비교. authored 단위가 `px`(또는 무단위 0)가 아니면 해당 컨트롤을 비활성화하고 §7 안내를 노출한다.
- **FR-4 컨트롤 → `DraftPatch` 변환**: `draft-patch.ts`가 변경을 `onChange({ edits, units })` 형태로 변환한다. 대상 속성은 SD-3 규칙으로 결정하고, 수치는 `units[property]='px'`를 함께 보낸다(강조색은 `hueToHex` 결과를 `units` 없이 `edits`로 전달). 기존 `reducer.ts:23-35` 경로를 그대로 타므로 원복 값은 자동 제외된다.
- **FR-5 Edit 패널 구조 개편**: `EditPanel` 본문 순서를 `헤더 → 쉬운말 컨트롤 섹션 → StyleRequestInput → NoteInput → AdvancedOptions(상태·토큰 힌트·hoverPin·RawCss) → InstanceImpactBadge → 프리뷰/전송 → 생성 프롬프트`로 재구성한다. `AdvancedOptions` 내부의 `item.baseline.entries()` 선언 행 루프(`EditPanel.tsx:163-193`)와 `DeclarationRow` import를 제거하고, `unitOf` 헬퍼 등 미사용 심볼을 함께 정리한다. `RawCssInput`(`:195`)·`StyleRequestInput`(`:108-111`)·`NoteInput`(`:112`)·pseudoState·hoverPin은 유지한다.
- **FR-6 생성 프롬프트 생성기**: `lib/plain-controls/generate-edit-prompt.ts`에 `generateEditPrompt(input): string`을 추가한다. 순수·결정적이며 `sanitizeSegment`로 페이지 유래 문자열을 120자 절단하고, 블록 구분 `\n\n`, 블록 내부 `\n`, **후행 개행 없음** 규약을 `generate-prompt.ts:10-11`과 동일하게 지킨다. 프롬프트 본문에는 반드시 실제 CSS 속성명과 값이 들어간다(D-05). 포맷은 §6 확정안을 따른다.
- **FR-7 프롬프트 미리보기·복사**: `EditPromptPreview`가 `readOnly` textarea(`aria-label="생성 프롬프트"`, `rows={14}`)로 프롬프트를 실시간 표시하고 `프롬프트 복사` 버튼을 제공한다. 복사 성공/실패는 상위 `onNotice`로 알리고, 실패 시 textarea `focus()`+`select()` 폴백을 수행한다(Playground `:272-286` 동작 등가).
- **FR-8 복사 로직 단일화**: `components/use-clipboard-copy.ts` 훅을 신설해 `PlaygroundPanel`과 `EditPromptPreview`가 공유한다. `PlaygroundPanel.handleCopy`는 훅 호출로 치환하되 문구·폴백·`onNotice` 인자 형태를 유지한다(동작 불변).
- **FR-9 데몬 전송 병행**: 프롬프트 생성·복사는 `store.updateDraft`/`prepareSend`/`POST /changes` 경로에 어떤 변경도 가하지 않는다. `changes`/`rawCss`/`styleRequest` 계약(`packages/shared/src/schemas/*`)과 `draftInputOf`(`types.ts:129-148`)는 불변이다.
- **FR-10 속성명 비노출 강제**: Edit 모드 렌더 트리에서 `data-property` 속성과 `<code>{property}</code>` 텍스트를 제거한다. 쉬운말 컨트롤의 `aria-label`·가시 텍스트는 한글 라벨만 사용하고, CSS 속성명은 프롬프트 텍스트와 `changes[].property`에만 등장한다.
- **FR-11 접근성**: 각 컨트롤은 `aria-label="{한글 라벨}"`을 갖고, 그룹 컨테이너는 `role="group"` + `aria-label="쉬운말 스타일"`, 그룹 탭은 `aria-pressed`로 활성 상태를 노출한다. 슬라이더·세그먼트는 키보드 조작 가능해야 한다(`RangeInput`·`KeywordSegment` 기본 동작 활용).
- **FR-12 자산 인덱스 갱신**: 신규 공용 자산(`PlainControlsSection`·`EditPromptPreview`·`useClipboardCopy`·`generateEditPrompt`·`plain-controls` 유틸)을 `docs/code-asset-index/COMPONENTS.md`에 등재한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 결정성·부작용 없음**: `generateEditPrompt`는 동일 입력에 동일 출력, `previewState`·시각·랜덤·DOM 접근을 사용하지 않는다. React/DOM/chrome API 비의존.
- **NFR-2 성능**: 프롬프트는 렌더 시 O(노출 컨트롤 수 ≤ 12)로 재계산한다(Playground `:183`과 동일 전략). 슬라이더는 기존 `PlaygroundNumberField`·`RangeInput` 경로를 쓰므로 입력당 추가 렌더 비용이 없다.
- **NFR-3 접근성**: FR-11 충족, 색상 대비는 기존 slate 팔레트 유지, 라벨 없는 입력 0건.
- **NFR-4 보안**: 클립보드 실패 시 textarea 선택 폴백으로 값 유실 방지, 페이지 유래 문자열은 `sanitizeSegment`로 제어문자·개행 제거 + 120자 절단. 페어링 토큰·데몬 응답 원문을 프롬프트/로그에 넣지 않는다.
- **NFR-5 타입·문법 규약**: `enum`·`namespace` 금지(`as const` 유니언), named export, 타입 전용 `import type`, 브라우저 대상이므로 Node 내장 모듈 import 금지.
- **NFR-6 의존성**: 신규 런타임 의존성 0건(기존 React·`@csspicker/shared`만 사용).

## 6. 인터페이스 · 데이터 스키마
### 6.1 컨트롤 카탈로그(확정) — 쉬운말 키 → CSS 속성 → 단위/범위 → 프롬프트 문구 예
| 그룹 | 키 | 화면 라벨 | 종류 | CSS 대상 후보(우선순위) | 단위·범위(step) | 프롬프트 문구 예 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| card | `card.widthPx` | 폭 | number | `width` → `max-width` | px 240~960 (10) | `- 폭: width: 430px` |
| card | `card.paddingPx` | 패딩 | number | `padding` → `padding-top` | px 0~80 (1) | `- 패딩: padding: 38px` |
| card | `card.radiusPx` | 모서리 | number | `border-radius` → `border-top-left-radius` | px 0~60 (1) | `- 모서리: border-radius: 20px` |
| card | `card.shadow` | 그림자 | shadow | `box-shadow` | 없음/약함/보통/강함 | `- 그림자: box-shadow: 0 20px 48px -8px rgba(15,23,42,0.22)` |
| card | `card.border` | 테두리 표시 | boolean | `border` → `border-width` | `1px solid` / `none` | `- 테두리: border: 1px solid` |
| field | `field.gapPx` | 필드 간격 | number | `margin-bottom` | px 0~60 (1) | `- 필드 간격: margin-bottom: 25px` |
| field | `field.inputHeightPx` | 입력 높이 | number | `height` → `min-height` | px 24~80 (1) | `- 입력 높이: height: 40px` |
| field | `field.inputRadiusPx` | 입력 모서리 | number | `border-radius` → `border-top-left-radius` | px 0~40 (1) | `- 입력 모서리: border-radius: 15px` |
| action | `action.buttonRadiusPx` | 버튼 모서리 | number | `border-radius` → `border-top-left-radius` | px 0~60 (1) | `- 버튼 모서리: border-radius: 14px` |
| action | `action.accentHue` | 강조색 | number | `background-color` → `color` | 0~360° (1) → hex | `- 강조색: background-color: #8c48e5` |
| action | `action.linkTopMarginPx` | 링크 상단 여백 | number | `margin-top` | px 0~80 (1) | `- 링크 상단 여백: margin-top: 22px` |
| action | `action.buttonFullWidth` | 버튼 전체 폭 | boolean | `width` | `100%` / `auto` | `- 버튼 폭: width: 100%` |

- 범위 값 출처: `lib/playground/catalog.ts:60-70`(`NUMBER_CONTROLS`)·`:73-89`(`CONTROL_LABELS`)·`:92-104`(`SHADOW_LABELS`)·`:14-19`(`SHADOW_VALUE_OF`).
- 속성 후보의 1순위는 신규 추가 시 쓰는 속성, 2순위는 baseline에 1순위가 없을 때 쓰는 기존 속성이다(SD-3).
- 그룹은 요소 1개에 대해 **상호 배타**로 활성화한다(동일 `border-radius`·`width` 매핑 중복 해소).
- 라벨 문자열은 이 표가 SSOT이며 `CONTROL_LABELS`는 재사용하지 않는다(범위·step·그림자 값·폴백 값만 Playground 카탈로그에서 재사용).
- 위 표의 프롬프트 문구 예시 값은 비규범이며, 구현은 `hueToHex` 결과(예: hue 266 → `#8c48e5`)를 쓴다.

### 6.2 타입 시그니처(확정)
```ts
// lib/plain-controls/catalog.ts
export type PlainControlKind = 'number' | 'shadow' | 'boolean';
export type PlainControlKey =
  | 'card.widthPx' | 'card.paddingPx' | 'card.radiusPx' | 'card.shadow' | 'card.border'
  | 'field.gapPx' | 'field.inputHeightPx' | 'field.inputRadiusPx'
  | 'action.buttonRadiusPx' | 'action.accentHue' | 'action.linkTopMarginPx' | 'action.buttonFullWidth';
export type PlainControlSpec = {
  readonly group: PlaygroundTargetGroup;      // 'card' | 'field' | 'action' (types.ts:10-11 재사용)
  readonly label: string;                     // 화면·프롬프트 공통 한글 라벨
  readonly kind: PlainControlKind;
  readonly properties: readonly string[];     // 쓰기 대상 후보(우선순위)
  readonly unit: 'px' | '°' | null;
  readonly range: NumberControlSpec | null;   // catalog.ts:52-57 재사용
};
export const PLAIN_CONTROLS: Readonly<Record<PlainControlKey, PlainControlSpec>>;

// lib/plain-controls/derive.ts
export type PlainControlValue = {
  readonly key: PlainControlKey;
  readonly property: string;                  // 실제 쓰기 대상 속성
  readonly value: number | ShadowLevel | boolean | null;  // null = 도출 불가(폴백/비활성)
  readonly fallback: boolean;                 // 카탈로그 기본값 표시 여부
  readonly unsupportedReason: string | null;  // 예: '%(으)로 지정되어 직접 조정 불가'
};
export const groupMatchCountsOf: (baseline: Baseline) => Readonly<Record<PlaygroundTargetGroup, number>>;
export const activeGroupOf: (baseline: Baseline) => PlaygroundTargetGroup | null;
export const plainValuesOf: (baseline: Baseline, group: PlaygroundTargetGroup, edits?: DraftPatch['edits']) => readonly PlainControlValue[];

// lib/plain-controls/draft-patch.ts
export const patchOfPlainChange: (
  key: PlainControlKey,
  next: number | ShadowLevel | boolean,
  baseline: Baseline,
) => DraftPatch;

// lib/plain-controls/generate-edit-prompt.ts
export type EditPromptGroup = { readonly group: PlaygroundTargetGroup; readonly lines: readonly { readonly label: string; readonly property: string; readonly value: string }[] };
export type EditPromptInput = {
  readonly fileName: string | null;      // item.reactTarget.location.file
  readonly screenLabel: string | null;   // 선택 라벨(선택)
  readonly componentName: string | null; // componentChain leaf
  readonly groups: readonly EditPromptGroup[];
};
export const generateEditPrompt: (input: EditPromptInput) => string;
```

### 6.3 프롬프트 출력 포맷(확정)
```text
<파일> <화면 라벨>의 `<컴포넌트명>` 요소 스타일을 다음과 같이 조정해줘.

■ 카드 — `<컴포넌트명>` (<파일>)
- 폭: `width: 430px`
- 패딩: `padding: 38px`
- 모서리: `border-radius: 20px`
- 그림자: `box-shadow: 0 20px 48px -8px rgba(15,23,42,0.22)`
- 테두리: `border: 1px solid`

■ 제약
- 변경은 <파일> 와 해당 화면의 스타일 파일 범위로 한정해줘.
- 공용 컴포넌트·전역 테마 토큰 계약을 바꿔야 하면 영향 범위(다른 화면 동작)를 먼저 설명하고 승인을 받아줘.
- 기존 동작과 위에 적지 않은 다른 속성 값은 그대로 유지해줘.
```
- 블록 구분 `\n\n`, 블록 내부 `\n`, **후행 개행 없음**(`generate-prompt.ts:10-11` 동일 규약).
- 첫 줄: `fileName`·`screenLabel`이 모두 null이면 `선택한 요소 스타일을 다음과 같이 조정해줘.`, `componentName` null이면 백틱 없이 표현.
- 그룹 헤더: `■ <그룹 한글> — <컴포넌트명> (<파일>)`(프롬프트에서는 컴포넌트명을 백틱으로 감싼다), 컴포넌트명·파일 null 시 `■ 카드 — 화면의 카드 컨테이너`식 폴백(`generate-prompt.ts:28-49` 톤).
- 값 표기: 수치는 `${value}${unit}`(강조색은 hex, 그림자는 `SHADOW_VALUE_OF`, 테두리는 `1px solid`/`none`, 전체 폭은 `100%`/`auto`).
- 노출 컨트롤 0건이면 프롬프트 블록 자체를 렌더하지 않는다(§7).
- 값 도출 불가(`value === null`) 컨트롤은 프롬프트 라인에서 제외한다(카탈로그 기본값을 넣지 않는다).
- 동일 CSS 속성은 card→field→action 순 1회만 기재한다.

### 6.4 `DraftPatch` 매핑(확정, 기존 계약)
| 컨트롤 종류 | `edits[property]` | `units[property]` |
| :--- | :--- | :--- |
| number(px) | `String(next)` | `'px'` |
| action.accentHue | `hueToHex(next)` | 생략 |
| shadow | `SHADOW_VALUE_OF[level]` | 생략 |
| border | `checked ? '1px solid' : 'none'` | 생략 |
| buttonFullWidth | `checked ? '100%' : 'auto'` | 생략 |

- `reducer.ts:23-35`가 `applyUnit`·`collectChanges`로 `changes`를 재계산하므로 신규 스키마가 필요 없다. `%`/`auto` 값은 `unit` 메타 없이 `after` 문자열에 그대로 담긴다(`css-declaration-diff.ts:4-13`).
- 동일 CSS 속성을 공유하는 컨트롤을 순차 조작해도 이전 컨트롤의 `units`가 남아 값을 변환해서는 안 된다 — `%`·`auto`·`none`·hex·그림자처럼 단위가 무의미한 값은 잔존 단위를 중화한 뒤 기록한다(최종 `after` 문자열이 그대로 유지).

## 7. 예외 · 엣지 케이스
| 상황 | 기대 동작 |
| :--- | :--- |
| 카탈로그에 매핑되지 않은 속성만 있는 요소 | 컨트롤 0건. `이 요소에서 쉬운말로 조정할 수 있는 항목이 없습니다 — 스타일 변경 요청 또는 원시 CSS를 사용하세요.` 안내 + StyleRequestInput/RawCssInput 사용(D-02). 프롬프트 블록 미렌더 |
| authored 값이 `%`/`rem`/`auto` 등 px 아님 | 해당 컨트롤 비활성 + `unsupportedReason` 표시(예: `%(으)로 지정되어 직접 조정할 수 없습니다`). 값 임의 변환·덮어쓰기 금지 |
| authored 선언이 없고 computed만 존재 | `createBaseline(context.authored, [])`(`App.tsx:223`)로 baseline에 항목이 없으므로 컨트롤 미노출(현행 행 동작과 동일). computed 기반 노출은 범위 밖 |
| 여러 요소가 함께 바뀌는 경우(`instanceCount ≥ 2`) | 기존 `InstanceImpactBadge` 확인 체크 유지, 미확인 시 `selectSendBlockReason`(`selectors.ts:35-37`)이 전송 차단. 프롬프트는 현재 요소 기준으로만 생성 |
| 동일 CSS 속성에 여러 그룹 컨트롤 매핑(`border-radius`×3, `width`×2) | 활성 그룹 1개만 렌더해 중복 조정 불가. 그룹 탭 전환 시 이전 그룹 컨트롤은 사라짐(값은 `edits`에 유지) |
| 그림자 authored 값이 4단계와 불일치(예: 다중 그림자) | `shadowLevelOf` → `null`이면 카탈로그 기본값 + `기본값` 배지, 변경 전까지 `edits`를 만들지 않음(원본 보존) |
| 테두리 색상 미지정 | `border: 1px solid`는 `currentColor`를 쓰므로 색이 바뀔 수 있음 — 프롬프트에 `border: 1px solid`만 기재하고 색상은 사용자가 원시 CSS/요청으로 지정 |
| `border` 토글 값 판정 | `none`/`0`/`0px` → 미표시(false), 그 외(예 `1px solid red`) → 표시(true) |
| 클립보드 권한 거부·비보안 컨텍스트 | `navigator.clipboard.writeText` 실패 → textarea `focus()`+`select()` + 안내 문구(Playground `:272-286` 등가) |
| 대상 파일 경로 미상(`reactTarget.location` 부재) | 프롬프트 첫 줄·제약 줄에서 파일 언급 생략, 컴포넌트명만 사용 |
| 페이지 유래 문자열이 120자 초과·제어문자 포함 | `sanitizeSegment`로 치환·절단(`generate-prompt.ts:14-26`) |
| `rawCss`에 같은 속성 재정의 존재 | 프롬프트에는 컨트롤 값만 기재하고 `rawCss`는 언급하지 않음(전송은 기존 경로가 rawCss를 함께 전달) |
| detached target(`item.detachedTarget === true`) | 컨트롤·프롬프트는 그대로 동작(편집 대상은 유지), 배지(`EditPanel.tsx:98-105`) 유지 |
| 타깃 요소가 React Fiber 미탐지 | 기존 안내(`App.tsx:1239-1248`) 유지, Edit 패널 자체가 열리지 않으므로 영향 없음 |
| 그룹 매칭 0 + 그룹 탭 | 탭 미노출, 빈 상태 문구만 표시(§10 질문 1 확정 시 조정) |

## 8. 수용 기준 (AC-n)
| # | 기준 | 검증 방법(파일·명령) |
| :--- | :--- | :--- |
| AC-1 | Edit 모드 렌더 트리에 CSS 속성명이 노출되지 않는다(`data-property` 0건, `<code>{property}</code>` 0건) | `rg -n "data-property" packages/extension/components/EditPanel.tsx` → 0건 / 신규 `EditPanel.test.tsx` 단언 |
| AC-2 | 12개 컨트롤 카탈로그가 §6.1 표와 일치하고, 라벨·범위·그림자 값이 Playground 카탈로그와 동일 문자열이다 | 신규 `packages/extension/lib/plain-controls/catalog.test.ts` |
| AC-3 | baseline에 `border-radius`·`box-shadow`·`padding`이 있는 요소에서 card 그룹 3개 컨트롤이 렌더되고, `width`만 있는 요소는 폭 1개만 렌더된다 | 신규 `derive.test.ts` |
| AC-4 | 슬라이더 조작이 `onChange({ edits: { '<property>': '<n>' }, units: { '<property>': 'px' } })`를 1회 발생시킨다 | `EditPanel.test.tsx`(갱신) + `PlainControlsSection.test.tsx` |
| AC-5 | 그림자 `강함` 선택 시 `box-shadow: 0 20px 48px -8px rgba(15,23,42,0.22)`가 `edits`로 전달되고, 테두리 토글 해제 시 `border: none`이 전달된다 | `PlainControlsSection.test.tsx` |
| AC-6 | `generateEditPrompt`가 §6.3 포맷을 따르고, 실제 CSS 속성명(`border-radius` 등)을 포함하며, 동일 입력에 동일 출력·후행 개행 없음·`previewState` 미사용 | 신규 `generate-edit-prompt.test.ts`(`generate-prompt.test.ts:73-89` 스타일) |
| AC-7 | 프롬프트 textarea가 `aria-label="생성 프롬프트"`로 렌더되고, 편집값 변경 시 텍스트가 갱신되며, 복사 실패 시 textarea가 선택된다 | 신규 `EditPromptPreview.test.tsx` |
| AC-8 | 컨트롤 조작·프롬프트 복사가 데몬 전송 계약을 바꾸지 않는다(`changes`/`rawCss`/`styleRequest` 스키마·`draftInputOf` 무변경), styleRequest 단독 전송이 여전히 `changes: []`로 저장된다 | `e2e/tests/ui/style-request.spec.ts:9-47` 유지 + `packages/shared` diff 0건 |
| AC-9 | Edit 모드 E2E에서 슬라이더 조작 → 페이지 미리보기 computed 변화, 전송 시 최종값 1건, 프롬프트 텍스트 갱신·복사 성공 | 신규 `e2e/tests/ui/edit-plain-controls.spec.ts`(기존 `slider-segment.spec.ts:203-350` 대체) |
| AC-10 | Playground 모드 회귀 0건(프롬프트 결정성·복사·프리셋) | `e2e/tests/ui/playground-prompt.spec.ts:6-48`, `PlaygroundPanel.test.tsx` 통과 |
| AC-11 | 정적 검사·타입·빌드 통과 | `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm lint`, `pnpm --filter @csspicker/extension build` |
| AC-12 | 신규 공용 자산이 자산 인덱스에 등재된다 | `docs/code-asset-index/COMPONENTS.md`에 `PlainControlsSection`·`EditPromptPreview`·`useClipboardCopy`·`generateEditPrompt` 존재 |

> AC-2의 "라벨·범위·그림자 값이 Playground 카탈로그와 동일 문자열" 문구는 §6.1 표 기준으로 해석한다(라벨 문자열은 §6.1 표가 SSOT, 범위·step·그림자 값·폴백 값만 Playground 카탈로그 재사용).
> AC-4 각주: 동일 `property`를 공유하는 컨트롤(card 폭 ↔ 버튼 전체 폭)을 순차 조작한 뒤 최종 `changes[].after`가 `'100%'`/`'500px'`로 각각 유지되는지 함께 검증한다(단위 잔존 회귀 방지).

## 9. 가정과 리스크
### 9.1 가정
- Edit 모드의 편집 단위는 선택 요소 1개이며, 그룹(card/field/action)은 그 요소에 존재하는 authored 속성으로 판별한다(SD-1·FR-2).
- 사용자는 프롬프트를 외부 AI/에이전트에 붙여 넣어 구현하므로, 프롬프트에는 CSS 속성명이 반드시 필요하다(D-05).
- `createBaseline`의 입력이 authored 전용이라는 현행 배선(`App.tsx:223`)은 이번 범위에서 바꾸지 않는다.
### 9.2 리스크
| 리스크 | 영향 | 대응 |
| :--- | :--- | :--- |
| 그룹 판별 휴리스틱(매칭 수 최다)이 실제 역할과 어긋남 | 사용자가 엉뚱한 그룹 라벨(예: 카드 모서리)을 봄 | 매칭 0 그룹 비노출 + 탭 전환 허용, §10 질문 1로 확정 예정 |
| `border-radius`·`width`가 여러 그룹에 중복 매핑 | 동시 노출 시 같은 속성을 두 라벨로 조정 | 그룹 상호 배타 렌더(§7) |
| `border: 1px solid`가 색상을 `currentColor`로 재설정 | 의도와 다른 테두리 색 | 프롬프트·§7에 명시, 색상은 원시 CSS/요청 사용 |
| 기존 Edit 테스트·E2E가 선언 행에 의존 | 회귀 실패 | `EditPanel.test.tsx` 갱신, `slider-segment.spec.ts` 대체, `DeclarationRow.test.tsx`는 컴포넌트 존치로 그대로 통과 |
| `DeclarationRow`·`UnitSelect`·`ValueSlider` 미사용 잔존 | dead code | SD-6대로 파일 유지, 후속 정리 후보로 기록 |
| Playground 복사 로직 리팩터로 회귀 | 복사 실패 폴백 문구 변화 | 훅 치환 시 문구·동작 등가 유지 + `PlaygroundPanel.test.tsx`·E2E로 검증 |
| 미매핑 속성만 있는 요소에서 조정 수단이 원시 CSS뿐 | 비개발자 사용자 이탈 | 빈 상태 안내문에 자연어 요청 우선 안내(FR-3·§7) |
### 9.3 인계 충실성 — 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:`, `- 원 요구(추가):`, `- 원 요구(추가 2):` (`## 배경 · 결정 · 참조`) | §1 | §2 Step-8 | 반영 |
| ② 문제·영향 | `## 문제`, `## 영향 사용자 및 시스템` | §1·§2 | §5 | 반영 |
| ③ 제안 결과 | `## 제안 결과` (A/B/D 3항) | §4·§8 | §3 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` 4줄 | §3 | §2 | 반영(±0 재확인) |
| ⑤ 제약·금지·불변 계약 | `## 제약` (shared 계약·`as const`·named export·RawCssInput/StyleRequestInput 유지) | §5·§7 | §5 | 반영 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-05:` | §1·§9 | §5 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (Playground 모드·Light/Dark·뷰포트 토글·데몬/mcp) | §2 | §5 | 반영 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:` 폐기 대안(속성명 고급 접힘 유지 등)·`- D-05:` 폐기 대안(프롬프트에 쉬운말만) | §6·§7 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` (`pnpm --filter @csspicker/extension test`, 모드 `'edit'` 기본) | §5·§9 | §2·§4 | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`- 없음`)·`## 제약` | §9·§10 | §5 | 반영(신규 1건 §10) |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (spec/plan 선행, catalog·generate-prompt·복사 로직 재사용 우선) | §1·§9 | §3·§6 | 반영 |
### 9.4 모의 독해(새 세션 1줄 판정)
- spec §3·§6·§8과 plan §2만으로 신규 세션이 파일 생성 순서(카탈로그→파생→패치→프롬프트→컴포넌트→EditPanel→테스트)와 검증 명령을 재현할 수 있음 — **판정: 통과**.

## 10. 미해결 질문 (Open questions)
- [x] Edit 모드에서 쉬운말 컨트롤의 대상 그룹을 어떻게 노출할까요? (Playground는 card/field/action 3그룹 동시 노출이지만 Edit 모드 대상은 요소 1개) → 답변: 탭 방식 — baseline 매칭 최다 그룹 기본 활성 + 매칭 ≥1 그룹만 탭으로 노출·전환 (2026-12-10)
  - 권장: baseline 매칭이 가장 많은 그룹을 기본 활성으로 두고 매칭 ≥1 그룹만 탭으로 노출(속성명 비노출·요소 1개 전제 유지, 오분류 시 사용자가 탭으로 교정) — 대안: 3그룹 전체 상시 노출(오조작 위험) / 컴포넌트 체인 추정만(교정 불가)
