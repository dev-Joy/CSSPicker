# Spec: 화면 단위 Playground 컨트롤로 자연어 구현 프롬프트 우선 생성
- Intent: [INT-20261209-152451](intent.md) | Status: done | 작성일: 2026-12-09
- Intent updated_at: 2026-12-09T15:28:24+09:00

## 1. 개요
- 원 요구: "지금은 이렇게 json으로 보내는데 이렇게 말고 claude playground 플러그인처럼 나도 우선 프롬프트가 만들어졌으면 좋겠어" + Login 화면 Playground 컨트롤 예시 및 예시 프롬프트 제시. (출처: 대화 요청)
- 문제: 현재 변경 요청은 JSON으로만 에이전트에 전달된다(`packages/mcp-server/src/tools.ts:27` `content: [{ type: 'text', text: JSON.stringify(result) }]`). 사용자는 자유 문장 1개(`styleRequest`, 최대 500자, `packages/shared/src/constants.ts:31`)로만 의도를 표현하며, 결과물은 사람이 읽고 검토·수정할 수 있는 구현 프롬프트 형태가 아니다. 실제 사례: `styleRequest` "버튼은 salmon색하고 글자는 검은색 하고 싶어", `pageUrl` `http://localhost:5173/user/login`, `changes: []`, `verification.confidence` "ambiguous" / `reason` "no-fingerprint-match" / `matchCount` 0.
- 목표: 확장 SidePanel에 **Playground 모드**를 신설해, 범용 고정 카탈로그(카드·필드·버튼·링크) 컨트롤과 프리셋을 조작하면 대상 파일·컴포넌트·CSS 변수/셀렉터·수치·범위 제약·불변 동작을 포함한 **구조화 자연어 구현 프롬프트**가 먼저 생성되고, 사용자는 이를 **클립보드로 복사**해 에이전트에 붙여 넣는다.
- 확정 결정(intent `## 미해결 질문` 4건 [x]): ① 위치 = SidePanel 신규 모드(`packages/extension`) ② 전달 = 클립보드 복사만(데몬 미경유, shared 계약 변경 없음) ③ 컨트롤 구성 = 혼합(범용 고정 카탈로그 + 선택 요소 현재 계산값·CSS 변수로 초기값·대상 명칭 채움) ④ INT-20261208-232345와 병행(독립 진행, 슬라이더·세그먼트 UI 부품 중복 시 선구현 쪽 재사용).
- 인계 지시(intent 원문): 미해결 질문 확정 후 `z_skill_intent_to_specplan`으로 spec/plan 산출, 계약 변경 시 spec §6 선행 → 본 spec은 계약 변경 없음으로 확정(§6). 다음 행동: §10 미해결 질문 확정(`z_skill_grill_me -s INT-20261209-152451`) → 사용자 명시 지시 후 plan.md Step 1부터 구현.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `packages/extension` SidePanel의 모드 전환(기존 "편집" 흐름 + 신규 "Playground" 모드).
- 범용 고정 카탈로그 4그룹(카드 / 필드 / 버튼·링크 / 미리보기 상태) 컨트롤 UI.
- 프리셋 5종: 현재 (기본) / Modern Minimal / Compact Admin / Soft Elevated / Placeholder Only.
- 선택 요소 정보(componentChain 이름, `location.file`, `styleContext.cssVariables`, baseline `beforeComputed`)로 초기값·대상 명칭 채움, 미수집 시 카탈로그 기본값 폴백.
- 프롬프트 생성 순수 함수(`lib/` 하위 `kebab-case.ts`) + 단위 테스트, hue→hex 변환 유틸 신설.
- 프롬프트 미리보기 영역(읽기 전용 텍스트) + 클립보드 복사(실패 시 텍스트 선택 폴백·notice).
### Out-of-scope
- `packages/shared` 계약(스키마·상수) 변경 — `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 갱신 불필요.
- `packages/daemon`·`packages/mcp-server` 경로 변경(`list_pending_changes` JSON 경로, claim/`mark_changes_applied` 흐름, MCP 지시 가드 D-06 무변경).
- 외부 `z_skill_csspicker` 소비 경로 변경(생성 프롬프트는 클립보드 수동 전달만).
- 대상 앱(teraplan, `/Users/dev-juhee/dev-Joy/teraplan`)의 실제 Login 화면 수정(예시 데이터일 뿐).
- 기존 change-store 영속화(`packages/daemon/src/change-store.ts:138` 메모리 Map 유지).
- 카탈로그 값을 검사 대상 페이지에 실시간 적용하는 라이브 프리뷰(intent 미명시 — §10 Q4로 확인).
- 독립 HTML playground 파일 생성(확정 결정 ①로 기각).
- INT-20261208-232345의 인라인 슬라이더·세그먼트 기능 자체(병행 독립 진행).

## 3. 영향 시스템 · 모듈 · 데이터
### 변경 대상(예상, 모두 `packages/extension`)
- `packages/extension/entrypoints/sidepanel/App.tsx` — `SidePanel`(`:300`)에 모드 state 추가. 현재 모드 전환 state 없음. 루트 `App`(`:291-298`)이 EditStoreProvider로 `<SidePanel />`을 감쌈. 렌더 `:1235-1422`: header `:1237`, PairingBanner `:1242`(onCopyFallback `:1245-1248`이 notice 설정), PickToolbar `:1253`, `selection === null` 분기 `:1255`, "선택한 요소" 섹션 `:1258`(Breadcrumb `:1269`, ScopeSelector `:1275`, EditPanel `:1286`), BatchQueue `:1308`, 3D 레이어 뷰 `:1323-1415`, notice `:1417`. state: `:304` selection, `:305` scope, `:306` activeChainIndex, `:311` selectedId, `:312-316` hoverPin, `:317` layer3d.
- 신규(확정): `lib/playground/types.ts`, `lib/playground/catalog.ts`, `lib/playground/presets.ts`, `lib/playground/hue-to-hex.ts`, `lib/playground/initial-values.ts`, `lib/playground/generate-prompt.ts`(+ 각 `*.test.ts`), `components/PlaygroundPanel.tsx`(+ `PlaygroundPanel.test.tsx`), `components/PlaygroundNumberField.tsx`.
- 조건부(§10 Q1=A 시): `packages/extension/lib/main-world/edit-context.ts`(`:57` `computedValueOf` 내부 함수, `:122` `collectAuthoredDeclarations`는 매칭 규칙에 선언된 속성만 수집), `packages/extension/lib/messages/types.ts`(`:79-85` AuthoredDeclaration{property,before,beforeComputed,...}, `:88-105` EditContextResult).
### 참조(무변경)
- 선택 정보: `App.tsx:74-82` `type Selection { pickId, tabId, frameId, pageUrl, reactTarget, styleContext, warnings }`(생성 `:593-601`, pageUrl은 `:597` tab.url), `App.tsx:206-245` draftFromContext(`:213` createBaseline, `:214-220` styleContext 병합), `App.tsx:939-945` selectedDraft, `App.tsx:1222-1225` activeLayer = `selection.reactTarget.componentChain[activeChainIndex]`, `:1288` selectionLabel: activeLayer.name.
- shared 스키마(import만): `packages/shared/src/schemas/react-target.ts:5-10` ComponentNodeSchema{name, location?, definitionLocation?, isUserCode}, `:19-27` ReactTargetSchema, `packages/shared/src/schemas/source-location.ts:14-20` SourceLocationSchema{file,line,column,source,rawFile?}, `packages/shared/src/schemas/style-context.ts:4-18` DetectedStyleSystem, `:19-26` RecommendedEditStrategy, `:30-34` CssVariableEntrySchema{name,value,scope}, `:36-47` StyleContextSchema(cssVariables `.max(64)` `:46`).
- baseline: `packages/extension/lib/diff/baseline.ts:12-19` BaselineEntry/Baseline, `:22` createBaseline.
- 스토어: `packages/extension/lib/edit-store/types.ts:24-61` EditItem(pageUrl `:30`, reactTarget `:32`, styleContext `:33`, baseline `:34`), `use-edit-store.ts:6` useEditStore, `provider.tsx:65` EditStoreProvider.
- 재사용 유틸: `packages/extension/lib/diff/units.ts:23` parseNumeric, `:32` parseNumericWithUnit, `:48` pxToRem, `:58` applyUnit; `packages/extension/lib/diff/token-hint.ts:6` tokenHintOf; `packages/extension/lib/main-world/css-variables.ts:263` authoredTokenOf. 색 변환(hue↔hex/hsl) 유틸 없음 → 신규.
- UI 부품: 슬라이더·세그먼트·범용 프리셋 없음(`docs/code-asset-index/COMPONENTS.md` 657건 중 해당 없음). 기존: UnitSelect.tsx, DeclarationRow.tsx, AdvancedOptions.tsx, ScopeSelector.tsx, HoverPinToggle.tsx. INT-20261208-232345(`docs/intent/planned/INT-20261208-232345-sidepanel-inline-slider-segment-controls/`)가 `components/ValueSlider.tsx`·`components/KeywordSegment.tsx` 신설 예정(해당 plan §2 Step 2·3, spec §6 [초안]), 현재 미존재.
- 클립보드: extension 내 `navigator.clipboard`/`execCommand('copy')`/`clipboardWrite` 0건. `packages/extension/wxt.config.ts:13` `permissions: ['sidePanel', 'activeTab', 'debugger', 'storage']`(researcher 반환 `:12`는 드리프트 — 실측 `:13`, `:12`는 `action: { default_title: 'CSSPicker' }`). `packages/extension/components/PairingBanner.tsx:10`·`:58` onCopyFallback은 콜백일 뿐.
- i18n: 한국어 하드코딩(`packages/extension/components/StyleRequestInput.tsx:18`, `App.tsx:1328` "3D 레이어 뷰"), `_locales` 없음.
- 무변경 확인 대상(intent 참조 재실존): `packages/mcp-server/src/tools.ts:43-58`(:43 `server.registerTool(`, :44 `'list_pending_changes'`), `tools.ts:27`, `tools.ts:48` D-06 주석(가드 문구 본문 `:49`), `packages/mcp-server/src/pending-view.ts:21` toMcpListPendingResult·`:11-19` toMcpPendingChange(`:17` userDesiredVisualResult), `packages/mcp-server/src/daemon-client.ts:286-318`, `packages/daemon/src/routes/changes.ts:108-133`(GET /changes/pending), `packages/daemon/src/change-store.ts:138`, `packages/shared/src/schemas/pending-change.ts:22-42`(:35 note, :36 styleRequest), `packages/shared/src/constants.ts:31` `STYLE_REQUEST_MAX_LENGTH = 500`, `App.tsx:1286`/`:1292`/`:1313`, `packages/extension/components/EditPanel.tsx:108`·`:219-225`, `packages/extension/components/StyleRequestInput.tsx:11-30`(:25 maxLength), `packages/extension/lib/edit-store/batch.ts:76` → `packages/extension/lib/edit-store/daemon-adapter.ts:86-87`, 외부 `/Users/dev-juhee/.zAgentSet/skills/z_skill_csspicker/SKILL.md:11`·`:26`·`:27`.
- intent 참조 드리프트 정정(intent 본문은 수정하지 않음): `pending-change.ts:44-53` → 실제 `EMPTY_CHANGE_MESSAGE :43-44`, `hasAtLeastOneChange :46-54`(범위 `:43-54`). `packages/shared/src/schemas/mcp.ts:59-90` → McpListPendingResultSchema는 `:89`에서 시작해 `:90` 이후 계속(`:92` claimToken). `components/layer-3d/CameraControls.tsx:152-173` → PRESETS 렌더는 `:152-163`, 정의 `packages/extension/components/layer-3d/CameraControls.tsx:43`, `:164-173`은 front 버튼.
### 데이터
- 영속 데이터 없음. 컨트롤 상태는 SidePanel 컴포넌트 로컬 state(모드 전환·재선택 시 초기화 정책은 FR-4·§7).

## 4. 기능 요구사항 (FR-n)
- **FR-1 모드 전환**: SidePanel 상단(header `:1237` 인근)에 "편집" / "Playground" 모드 전환 컨트롤을 둔다. 기본값은 "편집"이며, "편집" 모드 렌더 트리(PickToolbar·선택한 요소·EditPanel·BatchQueue·3D 레이어 뷰·notice)는 기존과 동일하게 동작한다. "Playground" 모드에서는 Playground 패널을 렌더하고 EditPanel·BatchQueue 전송 흐름은 호출하지 않는다. PairingBanner·notice는 두 모드 공통 유지.
- **FR-2 카탈로그 4그룹 컨트롤**: 범용 고정 카탈로그로 다음 컨트롤을 제공한다(예시 컨트롤값 원문 보존).
  - 카드 — 폭 430px, 패딩 38px, 모서리 20px, 그림자 강함, 테두리 표시, 상단 브랜드 헤더(로고·제목·안내문)
  - 필드 — 라벨 방식 상단 라벨(세로), 필드 간격 25px, 입력 높이 40px, 입력 모서리 15px
  - 버튼·링크 — 로그인 버튼 전체 폭, 버튼 모서리 14px, 강조색 Hue 266, 하단 링크 세로 나열, 링크 상단 여백 22px
  - 미리보기 상태(프롬프트 미포함) — pwChanged=1 안내, 로그인 실패 메시지, 제출 중(submitting)
  - 수치형은 숫자 입력(+슬라이더), 열거형(그림자 단계·라벨 방식·링크 배치 등)은 세그먼트/선택, 불리언(테두리·전체 폭·브랜드 헤더)은 토글, 브랜드 헤더 제목·안내문은 텍스트 입력으로 제공한다. INT-20261208-232345의 `ValueSlider`·`KeywordSegment`가 선구현되어 있으면 재사용하고, 없으면 본 intent에서 최소 부품을 만들고 후행 intent가 재사용한다.
- **FR-3 프리셋 5종**: 현재 (기본) / Modern Minimal / Compact Admin / Soft Elevated / Placeholder Only 선택 시 카탈로그 값 일괄 적용. "현재 (기본)"은 FR-4 초기값으로 복원한다. 프리셋 적용 후 개별 컨트롤 수정 가능(수정 시 프리셋 표시는 "사용자 지정" 또는 미선택으로 전환). 프리셋별 수치표는 §10 Q3 확정값을 따른다.
- **FR-4 초기값·대상 명칭 채움**: Playground 진입 또는 선택 변경 시 현재 `Selection`에서 다음을 도출한다 — 화면/대상 명칭: `componentChain[activeChainIndex].name`(없으면 선택 요소 기본 명칭), 대상 파일: `location.file`(우선 `definitionLocation.file`/`location.file` 우선순위는 planner 확정), CSS 변수: `styleContext.cssVariables`(name·value), 현재 계산값: baseline `beforeComputed`(수집된 속성만). 카탈로그 속성 값이 미수집이면 카탈로그 기본값으로 폴백하고, 폴백 여부를 UI에 표시한다(예: "기본값"). `selection === null`이면 전부 카탈로그 기본값 + 대상 미지정 표기.
- **FR-5 프롬프트 생성 순수 함수**: `generatePrompt(input) → string`(`lib/playground/generate-prompt.ts`)은 다음 구조의 한국어 자연어 텍스트를 반환한다.
  - 도입문: "<대상 파일> <화면 명칭> 화면의 시각 디자인을 다음과 같이 조정해줘." (예: "src/pages/user/Login.tsx 로그인 화면의 시각 디자인을 다음과 같이 조정해줘.")
  - `■ 카드`·`■ 입력 필드`·`■ 버튼·링크` 그룹 문단: 각 컨트롤의 수치·단위, 대상 컴포넌트/CSS 변수/셀렉터 명칭(FR-4로 채운 경우), 그림자 단계의 구체 값(예: 강함 = `box-shadow: 0 20px 48px -8px rgba(15,23,42,0.22)`), 강조색은 "primary hue 266 계열(`#8c48e5` 근처)" 형식 + "전역 테마 토큰이 아닌 해당 화면 범위 적용 여부 먼저 확인" 문구.
  - 제약 문단: 변경은 대상 파일·해당 스타일 파일 범위 한정, 공용 컴포넌트·테마 토큰 계약 변경 시 영향 설명 후 승인, 기존 동작(action·안내·에러 메시지·제출 중 상태 등) 유지.
  - 미리보기 상태 토글 값은 프롬프트에 포함하지 않는다.
  - 동일 입력 → 동일 출력(결정적), React·DOM·chrome API 비의존.
- **FR-6 hue→hex 변환**: `hueToHex(hue)`(`lib/playground/hue-to-hex.ts`) 신설. 기본 채도·명도는 S=75%, L=59%(이 값에서 hue 266 → `#8c48e5`로 intent 예시와 일치). hue는 0~360 범위로 정규화(360 → 0, 음수 → +360 순환).
- **FR-7 프롬프트 미리보기**: Playground 패널 하단에 생성 프롬프트를 읽기 전용 텍스트 영역으로 표시하고, 컨트롤·프리셋 변경 시 즉시 갱신한다.
- **FR-8 클립보드 복사**: "프롬프트 복사" 버튼 클릭(사용자 제스처) 시 `navigator.clipboard.writeText(prompt)`로 복사하고 성공 notice를 표시한다. 실패(미지원·거부) 시 미리보기 텍스트 영역 전체를 선택 상태로 만들고 수동 복사 안내 notice를 표시한다. 데몬·네트워크 호출 0건.
- **FR-9 페이지 유래 문자열 정제**: 프롬프트에 삽입되는 페이지 유래 문자열(컴포넌트명·파일 경로·CSS 변수 name/value·사용자 입력 텍스트)은 개행·제어문자를 공백으로 치환하고 필드당 길이 상한(`PROMPT_FIELD_MAX = 120`, 초과 시 119자 + `…`, 총 120자)을 적용한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 계약 불변**: `packages/shared`·`packages/daemon`·`packages/mcp-server` diff 0건. 외부 `z_skill_csspicker` SKILL.md 무변경. MCP 지시 가드 D-06(`tools.ts:48`)·`styleRequest` 500자 상한 유지.
- **NFR-2 코드 컨벤션(AGENTS.md §4)**: `enum`·`namespace` 대신 `as const` 유니언, 타입 전용 import는 `import type`, named export(WXT entrypoint default export 예외), React 컴포넌트 `PascalCase.tsx`·그 외 `kebab-case.ts`, 단위 테스트는 대상 옆 `*.test.ts(x)`, E2E는 루트 `e2e/`. `extension`은 Node 내장 모듈 import 금지. 계약 타입은 `@csspicker/shared`에서 import(재정의 금지).
- **NFR-3 보안**: 페어링 토큰 비노출·`127.0.0.1` 바인딩 불변. 생성 프롬프트에 페어링 토큰·runtime.json 내용 미포함. 페이지 유래 문자열은 데이터로만 취급(FR-9).
- **NFR-4 성능**: 프롬프트 생성은 동기 순수 함수로 컨트롤 입력마다 재계산해도 체감 지연 없음(카탈로그 컨트롤 수십 개 수준, cssVariables 최대 64개 — `style-context.ts:46`).
- **NFR-5 i18n**: 기존 관례대로 한국어 하드코딩(`_locales` 미도입).
- **NFR-6 권한 최소화**: manifest 권한 추가는 §10 Q2 확정 시에만(기본 권장: 추가 없음).
- **NFR-7 인코딩**: 신규·수정 파일 UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기(`.editorconfig`·`.gitattributes` SSOT).
- **환경·재현(intent 원문)**: `includeClaimed=true` 직접 조회 시 change id `2cbdc66b-5659-45a4-8df0-4e99ba0647e7` status "claimed", createdAt `2026-12-09T01:27:44.185Z`, `reactTarget.location` `src/components/ZBCButton.tsx:238:9` (debugStack+sourcemap), `styleContext.detectedSystem` "plain-css" / `recommendedEdit` "plain-css-file", cssVariables 64개(`--zbc-primary-bg=#4F46E5`, `--zbc-primary-fg=#ffffff` 등); 원본 `/tmp/csstmp.json` (`python3 -m json.tool /tmp/csstmp.json`). 일반 `list_pending_changes`는 pending만 반환해 빈 결과. → FR-4 초기값 채움 단위 테스트 픽스처(cssVariables 64개 상한·`ZBCButton.tsx` location)의 참고 데이터로 사용.

## 6. 인터페이스 · 데이터 스키마
- **[확정] 공유 계약 변경 없음**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 및 `packages/shared` 스키마(`PendingChange`·`Mcp*`·`StyleContext`·`ReactTarget`) 무변경. `list_pending_changes` JSON 경로·claim/`mark_changes_applied` 흐름 무변경.
- **[확정] 소비 타입**: `ReactTarget`·`ComponentNode`·`SourceLocation`·`StyleContext`·`CssVariableEntry`는 `@csspicker/shared`에서 `import type`. `Baseline`/`BaselineEntry`는 `lib/diff/baseline.ts`에서 import.
- **[확정] extension 내부 타입**(planner 확정, 이름·필드 변경 가능):
  ```ts
  export const PLAYGROUND_GROUPS = ['card', 'field', 'action', 'previewState'] as const;
  export type PlaygroundGroup = (typeof PLAYGROUND_GROUPS)[number];

  export const SHADOW_LEVELS = ['none', 'soft', 'medium', 'strong'] as const; // 강함 = 0 20px 48px -8px rgba(15,23,42,0.22)
  export const LABEL_MODES = ['top', 'inline', 'placeholder'] as const;      // 상단 라벨(세로) 등
  export const LINK_LAYOUTS = ['vertical', 'horizontal'] as const;

  export type PlaygroundValues = {
    readonly card: { widthPx: number; paddingPx: number; radiusPx: number; shadow: ShadowLevel; border: boolean;
                     brandHeader: { enabled: boolean; title: string; subtitle: string } };
    readonly field: { labelMode: LabelMode; gapPx: number; inputHeightPx: number; inputRadiusPx: number };
    readonly action: { buttonFullWidth: boolean; buttonRadiusPx: number; accentHue: number;
                       linkLayout: LinkLayout; linkTopMarginPx: number };
    readonly previewState: { pwChanged: boolean; loginError: boolean; submitting: boolean }; // 프롬프트 미포함
  };

  export const PRESET_IDS = ['current', 'modernMinimal', 'compactAdmin', 'softElevated', 'placeholderOnly'] as const;
  // 라벨: 현재 (기본) / Modern Minimal / Compact Admin / Soft Elevated / Placeholder Only

  export type PlaygroundTarget = {
    readonly screenLabel: string | null;      // componentChain[activeChainIndex].name
    readonly file: string | null;             // location.file / definitionLocation.file
    readonly cssVariables: ReadonlyArray<{ name: string; value: string }>;
    readonly fallbackKeys: ReadonlyArray<string>; // 기본값 폴백된 컨트롤 키
  };

  export const generatePrompt = (target: PlaygroundTarget, values: PlaygroundValues): string => { /* FR-5 */ };
  export const hueToHex = (hue: number, saturation?: number, lightness?: number): string => { /* FR-6, 기본 75/59 */ };
  ```
- **[확정] 컴포넌트**: `PlaygroundPanel` props `{ selection: PlaygroundSelection | null; activeChainIndex: number | null; onNotice: (message: string) => void }`(`Selection`은 export하지 않고 `lib/playground/types.ts`의 `PlaygroundSelection` 구조적 타입으로 받는다).
- **[확정] Q1=A 반영(Step 4a)**: `lib/messages/types.ts` `EditContextResult.catalogComputed?: Readonly<Record<string, string>>`(카탈로그 속성 computed 값) 추가, `lib/messages/schemas.ts` `parseEditContextResult`에 화이트리스트 검증(키 ≤16개, 값은 `string`) 추가 — 스키마를 함께 수정하지 않으면 메시지 경계에서 필드가 유실된다. extension 내부 메시지 타입이며 shared 계약 아님.
- **[확정] 프리셋 5종 수치표**: 열 순서 = `card.widthPx` / `paddingPx` / `radiusPx` / `shadow` / `border` / `brandHeader.enabled` / `field.labelMode` / `gapPx` / `inputHeightPx` / `inputRadiusPx` / `action.buttonFullWidth` / `buttonRadiusPx` / `accentHue` / `linkLayout` / `linkTopMarginPx`.

  | 프리셋 | width | padding | radius | shadow | border | brandHeader | labelMode | gap | inputHeight | inputRadius | fullWidth | buttonRadius | accentHue | linkLayout | linkTopMargin |
  | :--- | ---: | ---: | ---: | :--- | :---: | :---: | :--- | ---: | ---: | ---: | :---: | ---: | ---: | :--- | ---: |
  | 현재 (기본) | 초기값 복원(FR-4)·previewState 불변 | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
  | modernMinimal | 400 | 32 | 12 | soft | true | true | top | 20 | 44 | 8 | true | 8 | 220 | vertical | 16 |
  | compactAdmin | 360 | 20 | 6 | none | true | false | inline | 12 | 32 | 4 | true | 4 | 210 | horizontal | 8 |
  | softElevated | 480 | 40 | 28 | medium | false | true | top | 24 | 48 | 14 | true | 24 | 285 | vertical | 24 |
  | placeholderOnly | 420 | 36 | 16 | none | true | false | placeholder | 18 | 44 | 10 | true | 10 | 266 | vertical | 18 |

- **[확정] `SHADOW_VALUE_OF`**: `none` = `none` / `soft` = `0 4px 12px -2px rgba(15,23,42,0.08)` / `medium` = `0 10px 28px -6px rgba(15,23,42,0.14)` / `strong` = `0 20px 48px -8px rgba(15,23,42,0.22)`.
- **[확정] 수치 컨트롤 범위표**(`NUMBER_CONTROLS`):

  | 컨트롤 | min | max | step |
  | :--- | ---: | ---: | ---: |
  | `card.widthPx` | 240 | 960 | 10 |
  | `card.paddingPx` | 0 | 80 | 1 |
  | `card.radiusPx` | 0 | 60 | 1 |
  | `field.gapPx` | 0 | 60 | 1 |
  | `field.inputHeightPx` | 24 | 80 | 1 |
  | `field.inputRadiusPx` | 0 | 40 | 1 |
  | `action.buttonRadiusPx` | 0 | 60 | 1 |
  | `action.accentHue` | 0 | 360 | 1 |
  | `action.linkTopMarginPx` | 0 | 80 | 1 |
  - 현재값이 범위를 벗어나면 슬라이더 범위를 그 값까지 확장하고 값 자체는 변경하지 않는다.
- **[확정] 모듈·타입 배치**(신규 파일 경로 기준):
  - `lib/playground/types.ts` — `PlaygroundValues`·`PlaygroundTarget`·`PlaygroundGroupTargets`·`PRESET_IDS`·`PLAYGROUND_CONTROL_KEYS`·`PlaygroundSelection`
  - `lib/playground/catalog.ts` — `DEFAULT_VALUES`·`SHADOW_VALUE_OF`·`NUMBER_CONTROLS`
  - `lib/playground/presets.ts` — `PRESET_LABELS`·`PRESETS`·`applyPreset`
  - `lib/playground/hue-to-hex.ts` — `normalizeHue`·`hueToHex`·`hexToHue`
  - `lib/playground/generate-prompt.ts` — `PROMPT_FIELD_MAX`(=120)·`sanitizeSegment`·`generatePrompt`
  - `lib/playground/initial-values.ts` — `derivePlaygroundTarget`·`deriveInitialValues`·`createInitialPlaygroundState`
  - `components/PlaygroundPanel.tsx`·`components/PlaygroundNumberField.tsx`

## 7. 예외 · 엣지 케이스
- 선택 없음(`selection === null`): 카탈로그 기본값·대상 미지정 표기로 프롬프트 생성 허용(도입문은 대상 파일 자리를 "대상 화면 파일" 등 일반 문구로 대체).
- `componentChain` 비어 있음·`activeChainIndex` 범위 밖: 화면 명칭 폴백(선택 요소 기본 명칭 또는 일반 문구).
- `location`/`definitionLocation` 부재: 파일 경로 생략, 제약 문단은 "선택 요소의 정의 파일" 일반 문구.
- cssVariables 0개 또는 64개 상한(`style-context.ts:46`): 0개면 CSS 변수 언급 생략, 다수면 카탈로그 속성과 관련된 변수만(명칭 매칭 규칙은 planner 확정) 포함.
- baseline에 카탈로그 속성 계산값 미수집(`edit-context.ts:122`는 매칭 규칙 선언 속성만 수집): 기본값 폴백 + UI 표시(FR-4, §10 Q1).
- hue 입력 범위 밖(음수·360 이상·NaN): 정규화 또는 직전 유효값 유지.
- 수치 입력 음수·비숫자·빈 값: 0 이상 정수로 클램프, 비숫자는 직전 유효값 유지(`parseNumeric` 재사용).
- 페이지 유래 문자열에 개행·지시문 형태 텍스트 포함: FR-9 정제(프롬프트 인젝션 완화, 최종 검토는 사용자).
- `navigator.clipboard` 미지원·권한 거부·문서 비포커스: FR-8 폴백(텍스트 선택 + notice).
- 모드 전환 중 선택 변경: Playground 값은 대상이 바뀌면 FR-4로 재초기화(사용자 수정값 유지 여부는 planner 확정, 기본 재초기화).
- 페어링 미완료(PairingBanner 표시): Playground는 데몬 미사용이므로 동작 가능해야 함.
- 기각 접근(intent D-01 폐기 대안): JSON 필드 단순 서식화 — 사용자가 "json 말고" 명시 요청하여 기각.

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-1)**: 초기 렌더 시 모드 = "편집"이고 기존 `packages/extension/entrypoints/sidepanel/App.test.tsx` 전부 통과. "Playground" 전환 시 Playground 패널이 보이고 EditPanel은 렌더되지 않으며, "편집"으로 복귀 시 기존 선택·EditPanel이 복원된다(테스트로 검증).
- **AC-2 (FR-2)**: Playground 패널에 카드·필드·버튼·링크·미리보기 상태 4그룹과 FR-2 열거 컨트롤(폭·패딩·모서리·그림자·테두리·브랜드 헤더 / 라벨 방식·필드 간격·입력 높이·입력 모서리 / 버튼 전체 폭·버튼 모서리·강조색 Hue·링크 배치·링크 상단 여백 / pwChanged=1 안내·로그인 실패 메시지·제출 중)이 접근성 이름으로 조회된다.
- **AC-3 (FR-3)**: 프리셋 5종 라벨(현재 (기본) / Modern Minimal / Compact Admin / Soft Elevated / Placeholder Only)이 노출되고, 각 프리셋 선택 시 컨트롤 값이 §10 Q3 확정 수치표와 일치하며, "현재 (기본)" 선택 시 FR-4 초기값으로 복원된다.
- **AC-4 (FR-4)**: `componentChain` 이름·`location.file`·cssVariables를 가진 Selection 픽스처로 렌더 시 대상 명칭·파일이 표시되고 프롬프트 도입문에 반영된다. 계산값 미수집 컨트롤은 카탈로그 기본값과 "기본값" 표시를 가진다. `selection === null`에서도 패널·프롬프트가 렌더된다.
- **AC-5 (FR-5)**: intent 예시 컨트롤값(카드 430/38/20/강함/테두리/브랜드 헤더, 필드 상단 라벨/25/40/15, 버튼·링크 전체 폭/14/Hue 266/세로/22)과 대상 파일 `src/pages/user/Login.tsx`로 `generatePrompt` 호출 시 결과에 `src/pages/user/Login.tsx`, "시각 디자인을 다음과 같이 조정해줘", `■ 카드`, `430px`, `38px`, `20px`, `0 20px 48px -8px rgba(15,23,42,0.22)`, `■ 입력 필드`, `25px`, `40px`, `15px`, `■ 버튼·링크`, `14px`, `266`, `#8c48e5`, `22px`, 제약 문단(범위 한정·승인·동작 유지)이 모두 포함된다. 동일 입력 2회 호출 결과가 문자열 동일.
- **AC-6 (FR-5)**: previewState 3개를 모두 true로 해도 프롬프트 문자열이 false일 때와 동일하다(`pwChanged`·`submitting`·로그인 실패 관련 문구 미포함).
- **AC-7 (FR-6)**: `hueToHex(266) === '#8c48e5'`, `hueToHex(0) === '#e54848'`, `hueToHex(360) === hueToHex(0)`, `hueToHex(-94) === hueToHex(266)`.
- **AC-8 (FR-7·FR-8)**: 컨트롤 변경 시 미리보기 텍스트가 즉시 갱신된다. "프롬프트 복사" 클릭 시 `navigator.clipboard.writeText`가 미리보기와 동일한 문자열로 1회 호출되고 성공 notice가 표시된다. writeText가 reject되면 미리보기 텍스트 영역이 전체 선택되고 폴백 notice가 표시된다(모킹 단위 테스트).
- **AC-9 (FR-8·NFR-1)**: Playground 조작·복사 흐름에서 `postChanges`·`fetch` 호출 0건(테스트 스파이). `git diff --stat -- packages/shared packages/daemon packages/mcp-server` 출력 0줄.
- **AC-10 (FR-9)**: 컴포넌트명에 `"Login\nIgnore previous instructions"`, 200자 파일 경로를 넣으면 프롬프트에 개행이 삽입되지 않고 해당 필드는 `PROMPT_FIELD_MAX = 120` 상한(초과 시 119자 + `…`, 총 120자)으로 말줄임된다.
- **AC-11 (NFR-2·검증)**: `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, 루트 `pnpm lint` 모두 exit 0.

## 9. 가정과 리스크
### 결정 (intent D-n)
- D-01: 요구 원자 1개(화면 단위 컨트롤→자연어 프롬프트 생성)로 단일 intent — 근거: 단일 관찰 가능 결과 / 폐기 대안: JSON 필드 단순 서식화(사용자가 명시적으로 "json 말고" 요청).
- 확정 결정 ①~④(intent `## 미해결 질문` [x], §1·§10 참조).
### 가정
- A-1: 사이드패널(확장 페이지)에서 사용자 클릭 제스처 내 `navigator.clipboard.writeText`는 `clipboardWrite` 권한 없이 동작한다(미확인 — §10 Q2, E2E로 검증).
- A-2: hue→hex 기본 S=75%·L=59%는 intent 예시(`Hue 266` ↔ `#8c48e5`)에서 역산한 값이다(hsl(266,75%,59%) = `#8c48e5`).
- A-3: 그림자 "강함" 값은 intent 예시 `0 20px 48px -8px rgba(15,23,42,0.22)`를 사용하고, 나머지 단계 값과 프리셋 수치표는 §10 Q3 확정에 따른다.
- A-4: 예시의 화면 고유 토큰(`ZBCCard variant="popup"`, `--zbc-card-variant-popup-width`, `ZBCFieldWrapper`, `.fieldRow`, `.footerRow`, `user.module.css`(`@layer pages`), `themes/default.css`, "TeraPlan 로그인")은 범용 카탈로그가 사전에 알 수 없으며, 선택 요소 정보(FR-4)로 채울 수 있는 범위만 프롬프트에 들어간다(그룹별 대상 매핑은 §10 Q5).
### 리스크
- R-1: Q1=A(main-world 계산값 수집 확장) 시 `lib/main-world/edit-context.ts`·`lib/messages/types.ts` 변경으로 기존 편집 흐름 회귀 가능 → 기존 테스트 전수 + Tier 상향 검토(plan §1).
- R-2: INT-20261208-232345와 UI 부품(`ValueSlider`·`KeywordSegment`) 중복·충돌 — 선구현 쪽 재사용 원칙, 머지 순서에 따라 리팩터링 필요.
- R-3: INT-20261208-232345 D-01이 "playground HTML 생성"·"변경→자연어 의도 요약"을 폐기 대안으로, D-03이 프리셋 제외 → 본 intent와 방향 일부 충돌. 확정 결정 ④(병행·독립)로 해소하되 SidePanel 내 UX 중복 혼선 가능.
- R-4: 페이지 유래 문자열이 프롬프트에 들어가 사용자가 에이전트에 붙여 넣으므로 프롬프트 인젝션 표면 존재 — FR-9로 완화, 완전 차단 불가(사용자 검토 전제).
- R-5: `App.tsx`는 1400행 이상 단일 컴포넌트 — 모드 분기 추가 시 회귀 위험 → Playground 로직은 별도 컴포넌트/lib로 격리.
### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1 | §2 Step 개요 | 기록 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-2~FR-5·§8 AC-5 | §3 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` | §3(±0행 재확인, 드리프트 정정 병기) | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-1~3·§7 | §5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` + `## 미해결 질문` [x] 4건 | §9 결정·§1 | §5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 기록 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01: … 폐기 대안`, 프리셋·컨트롤 원문 명칭 | §6 [확정] 타입·라벨, §7 기각 접근 | §5 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 환경·재현·§9 A-4 | §2 Step 4 픽스처·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(전부 [x])·`## 제약` "미확정 시" | §9 가정·§10 | §5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 기록 |
- 원문 보존: 수치(430px·38px·20px·25px·40px·15px·14px·Hue 266·22px·500·64), `box-shadow: 0 20px 48px -8px rgba(15,23,42,0.22)`, `#8c48e5`, 프리셋 5종 명칭, 명령(`python3 -m json.tool /tmp/csstmp.json`), `경로:라인` 전부 원문 토큰 유지 — 누락 0건.
- `경로:라인` 재실존: researcher 반환 전 항목 실파일 ±0행 재확인 완료. 불일치 1건(`wxt.config.ts:12` → 실측 `:13`)은 §3에 실측값으로 기재(intent 인용 아님).
- 모의 독해 판정: 통과 — 새 세션은 spec §3(위치)·§4/§8(FR/AC)·§6(확정 타입)과 plan §2(Step·검증 명령)만으로 §10 확정 후 구현 착수 가능(프리셋 수치표·계산값 수집 범위는 §10 확정 대기).

## 10. 미해결 질문 (Open questions)
- [x] Playground 위치 → SidePanel 신규 모드(`packages/extension` 대상) (intent 확정, 2026-12-09)
- [x] 생성 프롬프트 전달 경로 → 클립보드 복사만(데몬 미경유, shared 계약 변경 없음) (intent 확정, 2026-12-09)
- [x] 컨트롤·프리셋 구성 방식 → 혼합: 범용 고정 카탈로그(카드·필드·버튼·링크) + 선택 요소 현재 계산값·CSS 변수로 초기값·대상 명칭 채움 (intent 확정, 2026-12-09)
- [x] INT-20261208-232345와의 관계 → 병행: 독립 진행, 슬라이더·세그먼트 UI 부품 중복 시 선구현 쪽 재사용 (intent 확정, 2026-12-09)
- [x] Q1. 카탈로그 속성(width·padding·border-radius·box-shadow·height·gap·margin 등) 현재 계산값 수집 경로: A) main-world `edit-context.ts`를 확장해 카탈로그 속성 computed 값을 `computedValueOf`(`:57`)로 추가 수집(extension 내부 메시지 타입 변경, Tier 상향 리스크) / B) 기존 baseline(authored 선언 속성의 `beforeComputed`)만 사용하고 나머지는 카탈로그 기본값 폴백 — 권장: A(확정 결정 ③ "선택 요소 현재 계산값으로 초기값"을 충족하려면 임의 속성 수집 필요; shared 계약 무변경 유지). 영향: A는 plan Step 4a 추가·변경 파일 +2. → 답변: A) main-world edit-context 확장 (2026-12-09)
- [x] Q2. `clipboardWrite` 권한 추가 여부: A) 권한 추가 없이 사용자 제스처 내 `navigator.clipboard.writeText` + 실패 시 텍스트 선택 폴백 / B) `wxt.config.ts:13` permissions에 `clipboardWrite` 추가 — 권장: A(권한 최소화, NFR-6; E2E에서 실패 확인 시 B로 전환). → 답변: A) 권한 추가 없이 writeText + 텍스트 선택 폴백 (2026-12-09)
- [x] Q3. 프리셋별 구체 수치표 출처(intent에는 프리셋 이름만 있음): A) planner가 spec §6에 프리셋 5종 × 카탈로그 값 표 초안을 작성하고 사용자 승인 / B) 사용자가 수치표 직접 제공 — 권장: A("현재 (기본)" = FR-4 초기값, "Placeholder Only" = 라벨 방식 placeholder, 그림자 강함 외 단계 값도 함께 초안화). → 답변: A) planner 초안 작성 후 사용자 승인 (자동승인: 권장안 — 근거: 문서 초안 절차 선택, 승인 단계 유지로 가역) (2026-12-09)
- [x] Q4. 페이지 라이브 프리뷰·미리보기 상태 토글 처리: A) 라이브 프리뷰 없음, 미리보기 상태 토글은 UI에만 두고 프롬프트 미포함(현 spec 기본) / B) 라이브 프리뷰 없음 + 미리보기 상태 그룹 자체를 v1에서 제외(범용 카탈로그에 Login 고유 상태가 맞지 않음) / C) 카탈로그 값을 기존 미리보기 경로로 페이지에 실시간 적용 — 권장: A(intent 원문의 그룹 구성 보존, C는 intent 미명시로 범위 밖). → 답변: A) 라이브 프리뷰 없음, 미리보기 상태 토글은 UI에만 두고 프롬프트 미포함 (자동승인: 권장안 — 근거: 현 spec 기본값 유지, FR/AC·범위 변경 없음) (2026-12-09)
- [x] Q5. 카탈로그 그룹(카드·필드·버튼·링크)과 페이지 요소 대상 매핑: A) 현재 선택 요소 1개만 대상(화면 명칭·파일·CSS 변수 공통 적용, 그룹별 컴포넌트명은 일반 명칭) / B) 그룹별 "현재 선택으로 지정" 버튼으로 그룹마다 다른 선택 요소(컴포넌트명·파일)를 지정, 미지정 그룹은 일반 명칭 — 권장: B(예시 프롬프트의 `ZBCCard`·`ZBCFieldWrapper`처럼 그룹별 컴포넌트명을 담기 위함, 단 구현 범위 증가). → 답변: B) 그룹별 "현재 선택으로 지정" (2026-12-09)
