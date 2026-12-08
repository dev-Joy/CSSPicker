# Spec: SidePanel 인라인 슬라이더·세그먼트 조작 컨트롤 (playground UX 접목)
- Intent: [INT-20261208-232345](intent.md) | Status: planned | 작성일: 2026-12-08
- Intent updated_at: 2026-12-08T23:23:45+09:00

## 1. 개요
- 원 요구: claude-plugins-official의 playground 플러그인(https://github.com/anthropics/claude-plugins-official/tree/main/plugins/playground)의 슬라이더·세그먼트 조작 UX를 CSSPicker SidePanel에 접목한다. CSSPicker 강점(실제 앱 대상·소스 역매핑)은 유지한다(D-01).
- 문제: EditPanel 선언 편집이 텍스트 입력 + UnitSelect뿐이라 수치를 키보드로 반복 입력해야 하고 값 탐색(시행착오)이 느리다. 영향: Chrome SidePanel에서 선언 값을 조정하는 사용자.
- 목표: `DeclarationRow` 같은 행에 인라인으로 숫자 선언은 슬라이더, 키워드 선언은 세그먼트 컨트롤을 추가하고(D-02), 텍스트 입력·UnitSelect와 양방향 동기화한다. 드래그 중에는 페이지 미리보기만 실시간 반영하며, pending 큐에는 "Pending 일괄 전송" 시 최종값 1건만 기록된다(D-04, 드래그 중 데몬 호출 증가 0건).
- 다음 단계(인계 지시): 본 spec §10 미해결 질문(빈도 제어·슬라이더 min/max/step·키워드 선택지·노출 위치·음수 허용)을 `z_skill_grill_me -s INT-20261208-232345`로 확정한 뒤, 사용자 명시 지시 시 plan.md Step 순서로 구현한다. 관련 intent 없음.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 숫자 값 선언(padding, margin, gap, border-radius, font-size, width 등 — `parseNumeric(before ?? beforeComputed) !== null`인 선언)에 네이티브 `<input type="range">` 슬라이더 인라인 추가.
- 키워드 값 선언(display, flex-direction, align-items, justify-content, text-align)에 세그먼트 컨트롤 인라인 추가(extension 내부 신규 상수 목록).
- 텍스트 입력 ↔ 슬라이더 ↔ UnitSelect 양방향 동기화(단위 변경 시 슬라이더 범위 재설정), `'auto'` 단위 시 슬라이더 비활성.
- 드래그 중 미리보기 실시간 반영(기존 `draft/update` → PREVIEW_SET 경로 재사용) 및 PREVIEW_SET 빈도 제어(§10 Q1 확정안).
- 키보드 접근성(range 기본 화살표 키·`aria-label`, 세그먼트 `aria-pressed`) 및 범위 밖 값 처리.
### Out-of-scope (범위 밖·전제)
- 프리셋(내장/사용자 저장) — D-03으로 INBOX 아이디어로 분리.
- 별도 '컨트롤' 탭(D-02 폐기 대안), 에이전트용 playground HTML 생성, 변경→자연어 의도 요약, 컴포넌트 상태(에러/로딩) 전환 프리뷰(D-01 폐기 대안).
- 드래그 종료 시 pending 자동 기록(D-04 폐기 대안).
- `packages/shared` 계약·데몬 변경(전제: 변경 없음). pending 전송 경로(`lib/edit-store/batch.ts`·`lib/edit-store/daemon-adapter.ts`) 동작 변경.
- 값 편집 undo 스택 신설(현재 항목 단위 undo만 존재 — `lib/edit-store/selectors.ts:51-52`, `lib/edit-store/batch.ts:134`).

## 3. 영향 시스템 · 모듈 · 데이터
경로는 `packages/extension` 기준(별도 표기 제외). 모든 `경로:라인`은 `zAgent-researcher` 반환 및 작성 시 ±0행 재확인 사실이다.

| 구분 | 경로:라인 | 사실 | 본 intent 영향 |
| :--- | :--- | :--- | :--- |
| 행 컴포넌트 | `components/DeclarationRow.tsx:7-18` | props(property, before, beforeComputed, after, unit: CssValueUnit, numeric, modified, matchedToken?, onChange(value), onUnitChange(unit)) | 슬라이더·세그먼트 삽입 대상(props 계약 유지 — §6) |
| 행 컴포넌트 | `components/DeclarationRow.tsx:53-60` | 제어형 `<input type="text">`, 키 입력마다 onChange(:58) | 텍스트 ↔ 컨트롤 동기화 기준값(`after`) |
| 행 컴포넌트 | `components/DeclarationRow.tsx:61` | `{numeric ? <UnitSelect .../> : null}` | 슬라이더 표시 조건과 동일 축 |
| 단위 선택 | `components/UnitSelect.tsx:5` | `UNIT_OPTIONS = ['px','rem','%','auto']` | 단위별 슬라이더 범위 키 |
| 편집 패널 | `components/EditPanel.tsx:114` | AdvancedOptions 렌더 | 노출 위치(§10 Q4) |
| 편집 패널 | `components/EditPanel.tsx:164-192` | `item.baseline.entries()` 순회로 DeclarationRow 렌더 | 변경 최소(필요 시 props 전달만) |
| 편집 패널 | `components/EditPanel.tsx:165-166` | numeric = `parseNumeric(before ?? beforeComputed) !== null` | 슬라이더 대상 판정 재사용 |
| 편집 패널 | `components/EditPanel.tsx:26-27` | unitOf = `item.units[property] ?? parseNumericWithUnit(value)?.unit ?? 'px'` | 슬라이더 단위 |
| 편집 패널 | `components/EditPanel.tsx:178-183` | onChange({edits, units?}) — units는 numeric일 때만(:181) | 슬라이더 값 반영 경로 |
| 편집 패널 | `components/EditPanel.tsx:184-189` | onUnitChange | 단위 변경 → 범위 재설정 |
| 편집 패널 | `components/EditPanel.tsx:211-216` / `:219-226` | onPreviewToggle / "Pending 일괄 전송" onSend | 불변 |
| 편집 패널 | `components/EditPanel.tsx:60`, `:61-65` | AdvancedOptions `useState(false)` 기본 접힘, changeId 변경 시 재접힘 | 노출 위치(§10 Q4) |
| 편집 패널 | `components/EditPanel.tsx:108-111`, `:112`, `:198-207`, `:209-227`, `:228-232` | AdvancedOptions 밖: StyleRequestInput, NoteInput, InstanceImpactBadge, 프리뷰·전송, 전송 불가 사유 | 불변 |
| 접힘 | `components/AdvancedOptions.tsx:18`, `:26`, `:41` | `hidden={!open}`(:41) | 불변 |
| 숫자 파싱 | `lib/diff/units.ts:6` | NUMERIC 정규식(원문은 표 아래 각주) | 슬라이더 현재값 파싱 재사용 |
| 숫자 파싱 | `lib/diff/units.ts:8`, `:23`, `:32`, `:44-45` | ParsedNumeric, parseNumeric, parseNumericWithUnit; 단위 없음/auto → unit null | 재사용 |
| 단위 적용 | `lib/diff/units.ts:58` | `applyUnit(input, unit, rootFontSizePx)` — auto면 `'auto'`, 소수 4자리 반올림 | reducer가 이미 적용(`lib/edit-store/reducer.ts:20`) |
| 공유 계약 | `packages/shared/src/schemas/css-declaration-diff.ts:4`, `:15` | `z.enum(['px','rem','%','auto'])`, CssValueUnit | 변경 없음(전제) |
| 키워드 상수 | (부재) | 키워드 옵션 UI 상수 없음. `lib/main-world/dom-clone-snapshot.ts:94` DEFAULT_STYLE_VALUES는 스냅샷용 기본값 맵이라 재사용 부적합 | 신규 상수 파일 |
| 상태 | `lib/edit-store/types.ts:87`, `:106-109` | DraftPatch, 액션 유니온 | 불변 |
| 상태 | `lib/edit-store/reducer.ts:175-177` | draft/update → applyDraftPatch, 매 onChange 상태 갱신 | 드래그 시 매 input 이벤트 상태 갱신 |
| 상태 | `lib/edit-store/provider.tsx:66`, `:70` | useReducer, stateRef | 불변 |
| 미리보기 | `lib/edit-store/effects.ts:39-69` | sendPreviewSet(sendFeature :64) | 빈도 제어 후보 지점(§10 Q1 대안) |
| 미리보기 | `lib/edit-store/effects.ts:70-76` | previewEnabled false면 PREVIEW_TOGGLE_ITEM(enabled:false) 추가 전송 — 프리뷰 OFF여도 PREVIEW_SET은 매번 나감 | 빈도 증가 영향 대상 |
| 미리보기 | `lib/edit-store/effects.ts:110-116` | draft/update·item/update → sendPreviewSet(previewEnabled 검사 없음) | 드래그 → 미리보기 경로 |
| 미리보기 | `lib/edit-store/effects.ts:136-141`, `:222-228` | 토글, sendPending | 불변 |
| 미리보기 | `lib/edit-store/provider.tsx:80-92`, `:161-163`; `lib/edit-store/reducer.ts:288-294` | sendFeature(runtime.sendMessage, await 안 함), togglePreview, item/togglePreview | 불변 |
| 미리보기 | `lib/preview/controller.ts:51`, `lib/preview/engine.ts:52`, `lib/messages/install-content.ts:599` | 콘텐츠 측 미리보기 적용 | 불변 |
| 데몬 전송 | `entrypoints/sidepanel/App.tsx:1025` → `lib/edit-store/batch.ts:76` → `lib/edit-store/daemon-adapter.ts:61` | `await store.sendPending()` → `deps.postChanges` → postChanges (버튼 클릭 시에만) | 불변(드래그 중 호출 0건 검증 대상) |
| 데몬 | `packages/daemon/src/http/in-flight-limiter.ts:3` | `MAX_GLOBAL_INFLIGHT_REQUESTS = 16`(초과 시 /changes 429) | 미리보기 경로는 데몬 미경유 — 변경 없음 |
| 테스트 | `components/DeclarationRow.test.tsx`(3건), `components/EditPanel.test.tsx`(21건), `components/UnitSelect.test.tsx`, `lib/edit-store/effects.test.ts:12`(postChanges mock), `:37`(sendFeature 주입) | vitest + happy-dom, testing-library 미사용(`lib/testing/render.tsx`) | 신규 테스트 추가 위치 |
| 의존성 | `packages/extension/package.json` | react/react-dom ^19.3.1, @csspicker/shared, Tailwind v4(^4.3.5), wxt ^0.21.5, happy-dom; UI 라이브러리 없음; throttle/debounce 0건 | 신규 의존성 0건 |

- NUMERIC 원문(`lib/diff/units.ts:6`): `/^\s*(-?(?:\d+\.?\d*|\.\d+))\s*(px|rem|%)?\s*$/i`
- 데이터: `EditItem.edits[property]`(문자열)·`EditItem.units[property]`(CssValueUnit) 기존 필드만 사용. 신규 저장 데이터 없음.

## 4. 기능 요구사항 (FR-n)
- **FR-1 숫자 슬라이더**: `numeric === true`인 DeclarationRow에 네이티브 `<input type="range">`를 텍스트 입력·UnitSelect와 같은 행에 렌더한다. 외부 라이브러리 도입 없음. 슬라이더 값은 `after`(비어 있으면 `before ?? beforeComputed`)를 `parseNumeric`으로 파싱한 수치다.
- **FR-2 슬라이더 → 값 반영**: 슬라이더 `input`(드래그·키보드) 이벤트마다 `onChange(\`${value}${unit}\`)`를 호출한다(예: 24, px → `"24px"`; 1.5, rem → `"1.5rem"`; 50, % → `"50%"`). 기존 `onChange` → `draft/update` 경로를 그대로 사용한다.
- **FR-3 양방향 동기화**: 텍스트 입력 변경 시 슬라이더 위치가 파싱 값으로 따라가고, 슬라이더 변경 시 텍스트 입력 값이 갱신된다(제어형 단일 소스 `after`). UnitSelect로 단위 변경 시 슬라이더 범위(min/max/step)를 새 단위 기본값으로 재설정한다.
- **FR-4 'auto' 단위**: `unit === 'auto'`이면 슬라이더를 `disabled`로 렌더한다(값 변경 이벤트 미발생).
- **FR-5 키워드 세그먼트**: `numeric === false`이고 property가 키워드 상수 목록(display, flex-direction, align-items, justify-content, text-align)에 있으면 선택지별 버튼 그룹을 렌더한다. 클릭 시 `onChange(<키워드>)`를 호출하고, 현재값(`after` 또는 `before ?? beforeComputed`)과 일치하는 버튼은 `aria-pressed="true"`다. 목록에 없는 property는 세그먼트를 렌더하지 않는다.
- **FR-6 드래그 중 반영 정책(D-04)**: 드래그 중에는 기존 `draft/update` → `sendPreviewSet`(`lib/edit-store/effects.ts:110-116`) 경로로 페이지 미리보기만 실시간 반영하며, 데몬 `postChanges`는 "Pending 일괄 전송"(`components/EditPanel.tsx:219-226` → `entrypoints/sidepanel/App.tsx:1025`) 클릭 시에만 최종값 1건으로 호출된다(드래그 중 데몬 호출 증가 0건).
- **FR-7 PREVIEW_SET 빈도 제어**: 연속 슬라이더 입력 시 PREVIEW_SET 전송을 제어한다. [초안 — §10 Q1] 권장안: rAF 1프레임 1회로 합치기(컴포넌트/EditPanel 국소, 마지막 값 보존).
- **FR-8 키보드 접근성**: 슬라이더는 `aria-label`(`${property} 슬라이더`)을 가지며 range 기본 화살표/Home/End 키로 조작 가능하다. 세그먼트 그룹은 `role="group"`·`aria-label`(`${property} 선택지`)을 가지고 각 버튼은 `<button type="button">`이다.
- **FR-9 범위 밖 값**: 현재값이 단위 기본 범위를 벗어나면 범위를 현재값을 포함하도록 확장한다([초안 — §10 Q2]). 텍스트가 숫자로 파싱되지 않으면(예: `calc(...)`, `var(...)`) 슬라이더를 비활성화하고 텍스트를 덮어쓰지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 의존성**: 신규 외부 라이브러리 0건(`packages/extension/package.json` dependencies diff 0건). 도입 시에는 `THIRD_PARTY_NOTICES.md` 고지 필수(AGENTS.md §3).
- **NFR-2 코드 컨벤션(AGENTS.md §4)**: extension은 Node 내장 모듈 import 금지, React 컴포넌트 `PascalCase.tsx`, 그 외 `kebab-case.ts`, 테스트는 대상 옆 `*.test.ts(x)`, `enum`·`namespace` 대신 `as const` 유니언, 타입 전용 `import type`, named export.
- **NFR-3 계약 불변**: `packages/shared`·`packages/daemon` diff 0건. 계약 타입은 `@csspicker/shared`에서 import(재정의 금지).
- **NFR-4 성능**: 드래그 중 PREVIEW_SET은 FR-7 확정 방식 기준(권장안 시 애니메이션 프레임당 최대 1회). 드래그 중 데몬 HTTP 요청 0건(`MAX_GLOBAL_INFLIGHT_REQUESTS = 16` 한도와 무관 유지).
- **NFR-5 인코딩**: UTF-8 No BOM·순수 LF·파일 끝 개행·2-space 들여쓰기(`.editorconfig`·`.gitattributes` SSOT).
- **NFR-6 환경·재현**: Chrome 114+ SidePanel, 로컬 데몬 + React 개발 서버, EditPanel의 AdvancedOptions 펼침 후 선언 편집.
- **NFR-7 검증**: `pnpm --filter @csspicker/extension test` 통과(단일 패키지, AGENTS.md §4-7).

## 6. 인터페이스 · 데이터 스키마
- **[확정] `DeclarationRowProps`(`components/DeclarationRow.tsx:7-18`)**: 기존 필드·시그니처 유지(`onChange: (value: string) => void`, `onUnitChange: (unit: CssValueUnit) => void`). 슬라이더·세그먼트는 기존 props(`property`·`after`·`before`·`beforeComputed`·`unit`·`numeric`)만으로 구동한다.
- **[확정] 공유 계약**: `CssValueUnit = 'px' | 'rem' | '%' | 'auto'`(`packages/shared/src/schemas/css-declaration-diff.ts:4`, `:15`) 변경 없음.
- **[초안] 슬라이더 컴포넌트** `components/ValueSlider.tsx`(이름은 planner 확정):
  ```ts
  export type ValueSliderProps = {
    readonly property: string;
    readonly value: number | null; // null이면 disabled
    readonly unit: CssValueUnit;    // 'auto'면 disabled
    readonly onChange: (value: string) => void; // `${n}${unit}`
  };
  ```
- **[초안] 세그먼트 컴포넌트** `components/KeywordSegment.tsx`:
  ```ts
  export type KeywordSegmentProps = {
    readonly property: string;
    readonly options: readonly string[];
    readonly value: string;
    readonly onSelect: (keyword: string) => void;
  };
  ```
- **[초안] 키워드 상수** `lib/diff/keyword-options.ts`(kebab-case, 위치는 §10 Q3):
  ```ts
  export const KEYWORD_OPTIONS = {
    display: ['block', 'inline', 'inline-block', 'flex', 'grid', 'none'],
    'flex-direction': ['row', 'row-reverse', 'column', 'column-reverse'],
    'align-items': ['stretch', 'flex-start', 'center', 'flex-end', 'baseline'],
    'justify-content': ['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'],
    'text-align': ['left', 'center', 'right', 'justify'],
  } as const satisfies Readonly<Record<string, readonly string[]>>;
  ```
- **[초안] 슬라이더 범위** `lib/diff/slider-range.ts`: `sliderRangeOf(property, unit, current): { min; max; step }` — 단위별 기본 px 0–200 step 1, rem 0–10 step 0.125, % 0–100 step 1; 현재값이 범위 밖이면 포함하도록 확장; margin 계열은 음수 허용(§10 Q2·Q5).
- 메시지 스키마(PREVIEW_SET 등)·DraftPatch(`lib/edit-store/types.ts:87`) 변경 없음.

## 7. 예외 · 엣지 케이스
- **E-1 'auto' 단위**: 슬라이더 disabled(FR-4). UnitSelect에서 auto → px 전환 시 슬라이더 재활성·px 기본 범위 적용.
- **E-2 비숫자 텍스트**: `after`가 `calc(...)`·`var(...)`·빈 문자열이 아닌 비숫자이면 슬라이더 disabled, 텍스트 유지(FR-9). `after`가 빈 문자열이면 `before ?? beforeComputed` 파싱값을 표시만 하고 onChange는 호출하지 않는다.
- **E-3 범위 밖 값**: 예 `350px`(기본 max 200) → max를 350 이상으로 확장, 슬라이더 값 350(FR-9).
- **E-4 음수**: margin 계열 외 속성에 음수 텍스트 입력 시 텍스트는 유지하고 슬라이더 min을 현재값 포함으로 확장(§10 Q5 확정에 따름).
- **E-5 목록 밖 키워드**: display: `contents` 등 상수 밖 값이면 어떤 세그먼트도 `aria-pressed="true"`가 아니며 텍스트 유지.
- **E-6 rem 부동소수 정밀도**: step 0.125 누적 시 `applyUnit` 소수 4자리 반올림(`lib/diff/units.ts:58`)으로 문자열 정규화.
- **E-7 프리뷰 OFF**: previewEnabled false여도 PREVIEW_SET은 매번 나가고 PREVIEW_TOGGLE_ITEM(enabled:false)이 추가 전송된다(`lib/edit-store/effects.ts:70-76`, 기존 동작 — 본 intent에서 변경하지 않음, 빈도 제어 적용 대상에는 포함).
- **E-8 AdvancedOptions 접힘·changeId 변경**: 접힘 상태(`hidden={!open}`)에선 컨트롤 비노출, changeId 변경 시 재접힘(`components/EditPanel.tsx:61-65`) 유지. rAF 대기 중 changeId 변경·언마운트 시 대기 콜백 취소.
- **E-9 draft 아닌 항목**: reducer가 draft 외 상태는 무시(`lib/edit-store/reducer.ts:175-177`) — 슬라이더 조작은 상태 변화 없음.
- **E-10 matchedToken(토큰 매칭) 선언**: 슬라이더·세그먼트 조작은 텍스트 직접 입력과 동일하게 값 문자열을 대체한다(기존 동작 동일).

## 8. 수용 기준 (AC-n)
모든 AC는 `pnpm --filter @csspicker/extension test`(vitest + happy-dom, `lib/testing/render.tsx`)로 검증한다.
- **AC-1 (FR-1)**: `DeclarationRow`(property `padding`, numeric true, unit px, after `''`, before `12px`) 렌더 시 `input[type="range"][aria-label="padding 슬라이더"]`가 1개 존재하고 value가 `12`다.
- **AC-2 (FR-2)**: AC-1 상태에서 range 값을 24로 바꾸고 `input` 이벤트 발생 → `onChange`가 `"24px"`로 1회 호출된다.
- **AC-3 (FR-3)**: unit rem, after `1rem` → range min `0`·max `10`·step `0.125`; 값 1.5 input 이벤트 → `onChange("1.5rem")`. unit을 px로 rerender하면 max `200`·step `1`.
- **AC-4 (FR-3)**: after를 `40px`로 rerender하면 range value가 `40`이 된다(텍스트 → 슬라이더).
- **AC-5 (FR-4)**: unit auto → range가 `disabled`다.
- **AC-6 (FR-9)**: after `350px`(unit px) → range max ≥ `350`, value `350`. after `calc(1px + 2px)` → range disabled이고 onChange 미호출.
- **AC-7 (FR-5, FR-8)**: property `display`, numeric false, before `block` → `role="group"`·`aria-label="display 선택지"` 안에 버튼 6개(block·inline·inline-block·flex·grid·none), `block` 버튼 `aria-pressed="true"`; `flex` 클릭 → `onChange("flex")` 1회.
- **AC-8 (FR-5)**: property `color`(numeric false, 목록 밖) → range·세그먼트 모두 0개(기존 텍스트 입력만).
- **AC-9 (FR-6)**: `lib/edit-store/effects.test.ts` 하네스(postChanges mock `:12`, sendFeature 주입 `:37`)에서 동일 changeId로 `draft/update` 10회 연속 디스패치 → `postChanges` 호출 0건, PREVIEW_SET ≥ 1건; 이어서 sendPending 1회 → `postChanges` 1회, 전송 drafts 중 해당 항목 1건·최종 값(10회차 값).
- **AC-10 (FR-7)**: [Q1 확정안 기준] 권장안 채택 시 같은 프레임 내 슬라이더 input 5회 → PREVIEW_SET(또는 상위 onChange 경로) 1회, 마지막 값 전달(fake rAF/timers). 대안("제어 없음") 채택 시 본 AC는 삭제하고 AC-9로 갈음.
- **AC-11 (NFR-1·3)**: `git diff --stat -- packages/shared packages/daemon packages/extension/package.json THIRD_PARTY_NOTICES.md` 출력 0행.
- **AC-12 (회귀)**: 기존 `components/DeclarationRow.test.tsx`(3건)·`components/EditPanel.test.tsx`(21건)·`components/UnitSelect.test.tsx` 전부 통과, `pnpm typecheck`·`pnpm lint`·`pnpm format:check` exit 0.

## 9. 가정과 리스크
### 결정 기록 (intent D-n 승계)
- D-01: 접목 핵심 = SidePanel 컨트롤 편집 — 근거: 실제 앱 대상·소스 역매핑 강점 유지하며 값 탐색 속도 개선 / 폐기 대안: 변경→자연어 의도 요약, 에이전트용 playground HTML 생성, 컴포넌트 상태 전환 프리뷰
- D-02: 배치 = DeclarationRow 인라인 — 근거: 텍스트 입력·UnitSelect와 같은 행에서 양방향 동기화 / 폐기 대안: 별도 '컨트롤' 탭, 둘 다
- D-03: 프리셋 버튼 이번 범위 제외 → INBOX 아이디어로 분리 — 근거: 범위 축소 / 폐기 대안: 내장 프리셋만, 사용자 프리셋 저장
- D-04: 반영 시점 = 미리보기만 실시간, pending은 "Pending 일괄 전송" 시 최종값 1건 — 근거: 드래그 중 데몬 호출 증가 0건 / 폐기 대안: 드래그 종료 시 pending 자동 기록
- D-05: 분해 — 그룹 1/1: 원자 A(인라인 슬라이더·세그먼트, 양방향 동기화)·원자 B(드래그 중 미리보기만 실시간·pending 최종값 1건) 묶음, 근거: ④ 의존 / 폐기 대안: 2개 intent 분리
### 가정
- A-1: 미리보기 경로에 throttle·debounce가 0건이라 슬라이더 드래그 시 PREVIEW_SET 빈도가 키 입력보다 크게 늘어난다 — 빈도 제어 방식은 §10 Q1에서 확정.
- A-2: 슬라이더 범위(min/max/step)·키워드 선택지 목록은 §10 Q2·Q3에서 확정(§6 초안).
- A-3: 미리보기 경로(`lib/preview/controller.ts:51`, `lib/preview/engine.ts:52`, `lib/messages/install-content.ts:599`)는 데몬을 경유하지 않는다 — 데몬 부하 영향 0.
- A-4: pending은 사용자가 "Pending 일괄 전송"을 누를 때만 `postChanges`가 호출된다(`entrypoints/sidepanel/App.tsx:1025` → `lib/edit-store/batch.ts:76` → `lib/edit-store/daemon-adapter.ts:61`).
### 리스크
- R-1: 고빈도 PREVIEW_SET으로 콘텐츠 스크립트 재적용 부하·SidePanel 렌더 지연 → FR-7 빈도 제어 + 상태 갱신은 매 이벤트 유지(텍스트 동기화 정확성).
- R-2: 매 input마다 `draft/update` reducer 재계산(`lib/edit-store/reducer.ts:175-177`) → 항목 수가 적어 영향 낮음, 체감 지연 시 Q1 대안(store 레벨 throttle) 재검토.
- R-3: 값 편집 undo 스택 부재 — 드래그로 값을 크게 바꾼 뒤 되돌리기 어려움(범위 밖, 텍스트 재입력·항목 undo로 대응).
- R-4: AdvancedOptions 기본 접힘 유지 시 기능 발견성 낮음(§10 Q4).
### 인계 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1 | §2 Step 0 | 반영 |
| ② 문제·영향 | `## 문제` | §1·§2 | §5 | 반영 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-1~9·§8 AC-1~12 | §3 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` 11줄 | §3 표(±0행 재확인) | §2 | 반영 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-1~7·§7 | §5 | 반영 |
| ⑥ 결정 `D-n` | `- D-01`~`- D-05` | §9 결정 기록 | §5 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 반영 |
| ⑧ 용어·표기·기각 접근 | `D-01`~`D-05` 폐기 대안 | §6(확정/초안)·§7·§2 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-6·§9 | §2 Step 6·§4 | 반영 |
| ⑩ 미확정·가정 | `## 제약` 가정 2줄(`## 미해결 질문`은 없음) | §9 A-1·A-2·§10 Q1~Q5 | §5 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 반영 |

- 재실존: §3 인용 `경로:라인` 전부 researcher 반환과 ±0행 일치(작성 시 표본 재확인 포함, 드리프트 0건).
- 원문 보존: 수치(`16`, `0.125`, `200`, `^19.3.1`, `^4.3.5`, `^0.21.5`, `Chrome 114+`)·명령(`pnpm --filter @csspicker/extension test`)·`경로:라인`·URL 원문 그대로.
- 모의 독해: 새 세션은 spec §3·§6·§8과 plan §2만으로 §10 확정 후 Step 1~6을 실행할 수 있음 — 통과.

## 10. 미해결 질문 (Open questions)
- [x] Q1 드래그 중 PREVIEW_SET 빈도 제어 — 선택지: (A, 권장) rAF 1프레임 1회로 합치기(컴포넌트/EditPanel 국소, 마지막 값 보존) / (B) 제어 없음(현행 매 input 전송) / (C) store 레벨 throttle(`lib/edit-store/effects.ts` sendPreviewSet) → 답변: (A) rAF 1프레임 1회로 합치기 (자동승인: 권장안 — 근거: 미리보기 메시지 폭주를 국소 변경으로 억제, 마지막 값 보존) (2026-12-08)
- [x] Q2 슬라이더 기본 범위 — 선택지: (A, 권장) 단위별 기본(px 0–200 step 1, rem 0–10 step 0.125, % 0–100 step 1) + 현재값이 범위 밖이면 현재값 포함하도록 확장 / (B) 속성별 개별 범위표 → 답변: (A) 단위별 기본 범위 + 현재값 포함 확장 (자동승인: 권장안 — 근거: 속성별 표 없이 모든 숫자 선언에 일관 적용) (2026-12-08)
- [x] Q3 키워드 선택지 — 선택지: (A, 권장) 5개 속성(display·flex-direction·align-items·justify-content·text-align) 고정 목록(§6 초안)을 lib 하위 신규 kebab-case 상수 파일로 / (B) 더 많은 속성(position·flex-wrap 등) 포함 → 답변: (A) 5개 속성 고정 목록 신규 상수 파일 (자동승인: 권장안 — 근거: grill_me 일반 모드에서 합의한 대상 속성과 일치) (2026-12-08)
- [x] Q4 노출 위치 — 선택지: (A, 권장) AdvancedOptions 기본 접힘 유지(최소 변경) / (B) 슬라이더 도입과 함께 AdvancedOptions 기본 펼침 → 답변: (A) AdvancedOptions 기본 접힘 유지 (2026-12-08)
- [x] Q5 음수 허용 — 선택지: (A, 권장) margin 계열만 음수 허용(min = -max) / (B) 전부 0 이상(현재값이 음수면 범위 확장만) → 답변: (A) margin 계열만 음수 허용(min = -max) (자동승인: 권장안 — 근거: CSS상 음수가 유효한 속성만 허용해 잘못된 값 입력 방지) (2026-12-08)
