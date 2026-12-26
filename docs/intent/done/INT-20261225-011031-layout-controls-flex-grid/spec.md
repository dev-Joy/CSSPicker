# Spec: 배치 컨트롤과 로컬 배치 해석(flex·grid·gap)
- Intent: [INT-20261225-011031](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T01:10:31+09:00

> CORE는 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`를 가리킨다.

## 1. 개요
- **문제**: 배치 요청은 로컬 미리보기에서 모두 실패한다. 배치 속성이 로컬 범위 밖이고, 로컬 해석은 선택 요소만 바꾸며, 파서는 현재 배치 방향을 모른다.
- **영향**: 요소를 나란히 놓거나 간격·정렬을 바꾸려는 사용자는 AI 키와 토큰이 필요하고, 확정해도 부모 변경은 문장으로만 전달된다.
- **결과**: 가로/세로, 정렬, 간격, 한 줄 개수를 컨트롤과 문장으로 토큰 없이 미리보고, 부모 변경도 CSS 값으로 저장해 에이전트에 전달한다.
- **핵심 결정**: 부모 변경은 별도 항목이 아니라 기존 스타일 항목의 선택 필드 `parentChange`에 저장한다(§9 S-1).
- **원 요구**: "궁금한게 css 많이사용하는게 flex, grid잖아 …", "ㅇㅇ gap도 많이쓰지않나", "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데", "위험한거 빼고 …"(대화 요청, 2026-12-25).

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 배치 컨트롤: 가로/세로, 9칸 정렬판, 간격(전체·가로·세로), 한 줄 개수
- 같은 규칙을 쓰는 문장 해석
- 바뀌는 대상 선택과 표시
- 부모 변경의 저장·전송·위치 검증·에이전트 전달. AI가 만든 부모 변경도 포함한다.

### Out-of-scope
- `넘치면 다음 줄로`, `이것만 오른쪽 끝으로`, `남는 공간 다 채워줘`, grid 칸 병합: INT-20261225-011033
- `줄간격`·`자간`·`글자 간격`의 해석: INT-20261225-011032
- 화면 크기·상태별 배치: INT-20261225-011034
- 자유 위치 이동, 요소 추가·삭제, 자식 변경의 저장
- 사용자 확인 없는 소스 수정, 요청하지 않은 외부 전송, 안전 검증 완화, 애매한 말의 추측 적용

## 3. 영향 시스템 · 모듈 · 데이터
| 영역 | 위치 | 바뀌는 점 |
| :--- | :--- | :--- |
| 공유 계약 | CORE §6.1.6·§6.1.8·§6.1.9·§6.4.5·§6.5 | `parentChange` 정의를 먼저 추가 |
| 공유 스키마 | `packages/shared/src/schemas/parent-change.ts`(신규), `pending-change.ts` `PendingChangeBaseSchema`·`hasAtLeastOneChange`, `mcp.ts` `McpStylePendingChangeSchema`, `ws-events.ts` `ChangeRevalidatedItemSchema` | 선택 필드, 최소 1건 계산, 재검증 이벤트 |
| 값 검사 | `packages/shared/src/style-preview-safety.ts` `validateStylePreviewDeclaration` | 배치 속성 8종은 CSS가 아는 값만 허용 |
| 데몬 위치 해석 | `packages/daemon/src/pipeline/change-pipeline.ts` `createChangePipeline` | 부모 위치의 역매핑과 앵커 검증 |
| 데몬 저장·재검증 | `packages/daemon/src/change-store.ts` `ChangeResolutionPatch`, `packages/daemon/src/root/project-root-revalidator.ts` `createProjectRootRevalidator` | 부모 해석 결과 갱신 |
| 프로젝트 격리 | `packages/daemon/src/isolation/workspace-isolation-filter.ts` `createWorkspaceIsolationFilter` | 부모 경로도 루트 밖 검사 |
| 에이전트 지시 | `packages/daemon/src/runner/prompt-builder.ts` `PROMPT_FIXED_RULES`·`describeChange`, `packages/mcp-server/src/tools.ts` `registerTools` | 부모 수정 위치와 건너뛰기 규칙. `pending-view.ts`는 나머지 필드를 그대로 넘기므로 바꾸지 않는다. |
| 파서·훅 | `packages/embed/lib/style-request/`의 `dictionary.ts` `INLINE_PREVIEW_PROPERTIES`, `parse-style-request.ts` `parseStyleRequest`, `use-style-request-preview.ts` `useStyleRequestPreview` | 배치 의도 반환, 부모 선언 확정 |
| 배치 규칙(신규) | `packages/embed/lib/layout/` | 대상 선택, 축 매핑, 선언 생성 |
| 미리보기 | `packages/embed/lib/preview/`의 `inline-style.ts` `applyInlineStylePreview`·`resolveRelatedTargets`·`withoutPreview`, `rule.ts`, `controller.ts` `createPreviewController` | 로컬 부모 선언, 확정 후 부모 규칙 |
| 메시지 | `packages/embed/lib/messages/`의 `types.ts`·`schemas.ts`·`install-content.ts` `installContentFeatures` | 배치 의도·결과, 부모 정보와 부모 규칙(§6.6) |
| 부모 소스 정보 | `packages/embed/lib/main-world/install.ts` `installMainWorldCollector`, `packages/embed/lib/main-world/edit-context.ts` `collectAuthoredDeclarations`, `packages/embed/lib/fiber/resolve-react-target.ts` `resolveReactTarget` | Pick 때 부모의 위치와 처음 값 수집 |
| 편집 저장소 | `packages/embed/lib/edit-store/`의 `types.ts` `EditItem`·`DraftPatch`, `reducer.ts` `editReducer`, `draft-from-context.ts`, `effects.ts`, `provider.tsx`, `packages/embed/lib/diff/`의 `draft.ts` `buildDraft`·`baseline.ts` `collectChanges` | `parentChange` 보관·전송·재전송 |
| 반영 결과 확인 | `packages/embed/lib/verify/verify-applied.ts`·`verify-storage.ts`(INT-20261225-011035가 만드는 파일) | `parentChange`를 `parentExpected`로 연결 |
| 화면 | `packages/embed/components/`의 `EditPanel.tsx`·`LayoutControls.tsx`(신규)·`StyleRequestChoices.tsx`(신규)·`StyleRequestInput.tsx`·`QueueItemRow.tsx`, `packages/embed/embed/InspectorPanel.tsx` | 컨트롤, 대상 표시, 문구, 큐 요약 |

- **데이터**: DB는 없다. 데몬 큐는 메모리이며 옮길 데이터가 없다. 새 필드는 모두 선택 필드다.
- **외부 전송**: 늘지 않는다. 배치 계산용 정보는 패널 안에서만 쓴다.

## 4. 기능 요구사항 (FR-n)
- **FR-1 배치 규칙 한 곳**: 컨트롤과 문장 해석은 모두 `LayoutIntent`를 만들고, 같은 순수 함수가 현재 배치 값으로 CSS 선언을 만든다. 축 규칙은 §6.4 표를 따른다.
- **FR-2 컨트롤**: 편집 패널에 `배치` 구역을 둔다. `가로`/`세로`, 9칸 정렬판, `간격`(전체)과 `가로 간격`/`세로 간격`, `한 줄 개수`가 있다. 누르면 바로 임시 미리보기되고 `미리보기 취소`·`확정`은 문장 요청과 같은 버튼을 쓴다. 기존 `필드 간격`과 구분되도록 이 구역의 이름은 `요소 사이 간격`으로 표시한다.
- **FR-3 대상 선택**: §6.3 표로 부모와 선택 요소 중 바꿀 대상을 정한다. 둘 다 가능하면 추측하지 않고 `함께 있는 요소들(부모)`과 `이 요소 안쪽` 중 고르게 한다. 고른 값은 그 편집 항목 동안 유지한다. `가운데로 보내줘`에서 고른 축도 같다. 바꾸려면 요소를 다시 선택한다.
- **FR-4 대상 표시**: `부모가 바뀝니다 · 함께 있는 요소 3개`처럼 대상과 영향 개수를 보여 주고 페이지에서 그 대상을 강조한다. 개수는 바뀌는 상자의 직계 자식 수다. 강조는 기존 `highlight`를 쓰고 취소·확정·선택 변경 때 지운다.
- **FR-5 로컬 배치 속성**: 로컬 목록에 `flex-direction`, `gap`, `row-gap`, `column-gap`, `justify-content`, `align-items`, `justify-items`, `grid-template-columns` 8종을 더한다. 모두 AI 허용 목록에 이미 있다.
- **FR-6 문장 해석**: §6.5의 말을 배치 의도로 해석한다. 이해하지 못한 말이 구절에 남으면 그 구절은 실패로 남긴다. `가로 간격`·`세로 간격`은 너비·높이보다 먼저 배치로 읽는다. 한 문장의 여러 의도는 앞에서부터 차례로 반영한 배치를 기준으로 계산한다.
- **FR-7 배치가 먼저 필요한 경우**: 간격·정렬은 대상이 flex나 grid일 때만 적용한다. 아니면 적용 0건으로 두고 `먼저 가로 또는 세로를 고르세요`를 안내한다. 같은 요청에서 배치가 먼저 정해졌으면 적용한다.
- **FR-8 애매한 말**: `가운데로 보내줘`는 `가로 가운데`/`세로 가운데`/`둘 다` 버튼을 보여 주고 고르기 전에는 적용하지 않는다. `너무 붙어 있어`는 적용 0건이고 간격 컨트롤을 안내한다. `보기 좋게 배치해줘`는 적용 0건이고 `AI로 미리보기` 버튼이나 에이전트 전달을 안내한다. AI는 자동으로 부르지 않는다.
- **FR-9 부모 보호**: 부모가 `html`·`body`거나 없으면 부모를 바꾸지 않고 이유를 안내한다. 선택 요소 안쪽을 바꿀 수 있으면 그 버튼만 제안한다.
- **FR-10 임시 적용과 원복**: 로컬 부모 선언도 기존 스냅샷 방식으로 적용한다. 한 요소라도 실패하면 전체를 되돌린다. 취소하면 부모와 선택 요소의 화면 값과 `style` 속성 유무가 처음과 같아진다(문자열은 브라우저가 정규화할 수 있다). 부모가 사라졌으면 오류 없이 대상을 찾지 못했다고 안내한다.
- **FR-11 확정과 저장**: 부모 선언은 `parentChange.changes`에, 선택 요소 선언은 기존 `changes`에 저장한다. 같은 부모 속성을 다시 확정하면 마지막 값만 남긴다. 처음 값과 같아진 속성은 뺀다. `parentChange.changes`가 비면 필드를 없앤다. AI가 만든 부모 선언도 같은 방법으로 저장하고, 자식 선언은 지금처럼 저장하지 않는다.
- **FR-12 부모 소스 정보**: Pick 때 부모에도 기존 `resolveReactTarget`과 작성 값 수집을 적용해 편집 컨텍스트의 선택 필드로 보낸다. React 정보가 없으면 `documentTarget`을 보낸다. 정보를 만들 수 없으면 미리보기는 되지만 확정 때 `부모 위치를 찾지 못해 값은 저장하지 않고 문장만 전달합니다`를 보여 준다.
- **FR-13 확정 후 미리보기**: 확정한 부모 변경은 선택 요소의 부모에 별도 표식으로 적용한다. 항목의 켜기·끄기, 삭제, 초기화, 전송 후 식별자 교체가 부모 규칙에도 함께 적용된다.
- **FR-14 큐와 실행 취소**: 큐 요약에 `부모: display: flex, gap: 10px`처럼 부모 변경을 표시한다. 실행 취소·삭제·선점·적용은 항목 하나로 처리한다. 배치 구역의 `처음 값으로`는 초안의 부모 변경만 지운다.
- **FR-15 데몬 해석**: 데몬은 부모 위치에도 기존 역매핑과 앵커 검증을 하고 결과를 `parentChange.verification`에 넣는다. 클라이언트가 보낸 검증 값은 버린다. 재검증 때도 갱신해 이벤트로 알린다. 부모 경로가 작업 폴더 밖이면 `dom_move`의 보조 위치처럼 항목 전체를 조회 결과에서 뺀다.
- **FR-16 에이전트 전달**: MCP 응답과 헤드리스 프롬프트에 부모의 파일·줄, 선택자, 변경 값, 영향 개수를 넣는다. 에이전트는 부모의 JSX 위치와 그 스타일 파일을 고칠 수 있다. 부모 위치가 확정되지 않으면 선택 요소도 고치지 않고 항목 전체를 `parent-target-unresolved`로 건너뛴다.
- **FR-17 문구 갱신**: `부모·자식 변경은 확정해도 저장되지 않고…`는 자식만 가리키게 고친다. 입력란의 상시 안내는 INT-20261225-011029가 정한 `여러 개는 쉼표(,)로 나눠 적어주세요` 1줄을 그대로 쓰고, 부모 배치 안내를 상시 문구로 더하지 않는다. 부모가 바뀐다는 것은 바뀌는 대상 표시로 알린다.
- **FR-18 반영 결과 확인 연결**: 전송한 항목에 `parentChange`가 있으면 `parentChange.changes`의 `property`·`after`를 INT-20261225-011035의 `parentExpected`로 넘긴다. 부모와 선택 요소의 값이 모두 맞아야 `반영됨`이다. 부모 변경만 있는 항목도 확인 대상이다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 토큰**: 컨트롤과 로컬 문장 해석은 AI 호출 0건이다.
- **NFR-2 안전**: 모든 부모 선언은 `validateSafePreviewDeclaration`과 로컬 속성 목록을 통과해야 한다. AI 부모 선언은 기존 `validateStylePreviewDeclaration`도 통과한다.
- **NFR-3 DOM**: 요소를 추가·삭제·이동하지 않는다. 강조 표시는 패널의 Shadow DOM 안에 그린다.
- **NFR-4 호환**: `parentChange`가 없는 항목의 결과는 지금과 같다. 새 필드는 선택 필드로만 추가한다.
- **NFR-5 번들**: embed 상한 737,280 bytes(720KiB)를 넘지 않는다. 처음 상한은 583,680 bytes였고 사용자 승인으로 올렸다. 구현 뒤 크기는 628,405 bytes다. 증가량은 처음에 5,000 bytes로 추정했으나 실제로는 약 25,000 bytes다.
- **NFR-6 좁은 패널**: 배치 구역이 가로로 넘치지 않는다. 기준은 INT-20261224-130822와 같다.
- **NFR-7 접근성**: 9칸 정렬판은 키보드로 고를 수 있고 각 칸에 `오른쪽 아래` 같은 이름이 있다. 상태 문구는 기존 `aria-live` 영역을 쓴다.
- **NFR-8 의존성**: 새 외부 의존성은 0건이다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 공유 계약 `parentChange` (확정)
```typescript
export const ParentChangeSchema = z.object({
  reactTarget: ReactTargetSchema,                       // 부모 요소의 위치
  documentTarget: DocumentTargetSchema.optional(),      // React 정보가 없는 문서
  changes: z.array(CssDeclarationDiffSchema).min(1).max(MAX_CHANGES_PER_ITEM),
  affectedCount: z.number().int().min(1),               // 확정 시점의 직계 자식 수
  verification: SourceAnchorVerificationSchema.optional(), // 데몬만 채운다
});
// PendingChangeBaseSchema 에 추가
parentChange: ParentChangeSchema.optional()
```
- 최소 1건 계산은 `changes.length + rawCss + styleRequest + (parentChange?.changes.length ?? 0) >= 1`로 바꾼다. 저장·초안·MCP 스키마와 embed의 `buildDraft`에 똑같이 적용한다.
- `dom_move` 항목에는 넣지 않는다.
- `ChangeRevalidatedItemSchema`와 `ChangeResolutionPatch`에는 부모의 `reactTarget`·`verification`만 담은 선택 필드 `parentResolution`을 더한다. 부모 `changes`는 재검증으로 바뀌지 않는다.
- 부모 변경은 항상 기본 상태의 스타일이다. 편집 항목이 `:hover` 같은 상태면 배치 구역을 막고 기본 상태에서 바꾸라고 안내한다. 상태·화면 크기 조건을 부모에 붙이는 일은 INT-20261225-011034가 정한다.
- reason `parent-target-unresolved`를 CORE §6.1.8에 등록한다.

### 6.2 에이전트의 위치 판정 (확정)
| 부모 위치 상태 | 처리 |
| :--- | :--- |
| `exact`, 또는 `anchored`이고 `matchCount === 1`, 파일이 작업 폴더 안 | 부모의 `verification.resolved*` 위치에 반영 |
| `documentTarget`이 있고 React 위치가 `unresolved` | CORE §6.1.11의 단일 HTML 규칙을 부모에 적용 |
| 그 밖 | 항목 전체를 `parent-target-unresolved`로 건너뜀 |

- 항목의 `scope`가 `component`·`slot`이어도 부모는 부모 자신의 JSX 위치만 고친다.
- `source`(선택 요소)와 `parentChange.source`(부모)는 프롬프트에서 다른 이름으로 구분한다.

### 6.3 대상 선택 (확정)
- **부모 후보**: 부모가 있고 `html`·`body`가 아니며 선택 요소를 포함한 직계 자식이 2개 이상
- **안쪽 후보**: 선택 요소의 직계 자식이 2개 이상

| 부모 후보 | 안쪽 후보 | 대상 |
| :---: | :---: | :--- |
| O | X | 부모 |
| X | O | 선택 요소. 단, 부모가 `html`·`body`면 이유를 알리고 `이 요소 안쪽` 버튼을 눌러야 적용 |
| O | O | 사용자가 고름 |
| X | X | 부모를 바꿀 수 있으면 부모로 적용하고 `함께 있는 요소 1개` 표시. 바꿀 수 없으면 적용 0건 |

- 선택 요소 안쪽의 배치는 부모 변경이 아니므로 기존 `changes`에 저장한다.
- CSS 표기 `display: flex`는 지금처럼 선택 요소에 적용한다.

### 6.4 축 매핑표 (확정)
| 현재 배치 | 가로 정렬 | 세로 정렬 | 양쪽 끝으로 벌리기 |
| :--- | :--- | :--- | :--- |
| flex `row` | `justify-content` | `align-items` | `justify-content: space-between` |
| flex `row-reverse` | `justify-content`, 시작과 끝을 바꿈 | `align-items` | 같음 |
| flex `column` | `align-items` | `justify-content` | 같음(세로로 벌어짐을 안내) |
| flex `column-reverse` | `align-items` | `justify-content`, 시작과 끝을 바꿈 | 같음 |
| grid | `justify-items` | `align-items` | `justify-content: space-between` |
| 그 밖 | 적용 안 함 | 적용 안 함 | 적용 안 함 |

- 값은 flex에서 `flex-start`/`center`/`flex-end`, grid에서 `start`/`center`/`end`다.
- 9칸 정렬판은 두 축을 함께 정한다. flex `row`의 오른쪽 아래는 `justify-content: flex-end; align-items: flex-end`다.
- `direction: rtl`이면 가로축의 시작과 끝을 한 번 더 바꾼다. `flex-wrap: wrap-reverse`면 교차축의 시작과 끝을 바꾼다. 세로쓰기(`writing-mode`가 `horizontal-tb`가 아님)면 정렬을 적용하지 않고 지원하지 않는다고 안내한다.
- Chromium 159부터 `flex-start`·`flex-end`의 계산값이 `flow-start`·`flow-end`로 온다. 계산값을 읽는 곳에서 `flexSideOf`로 원래 이름으로 되돌린 뒤 비교하고 전달한다.
- `inline-flex`·`inline-grid`는 이미 그 배치면 `display`를 유지한다.

| 의도 | 선언 |
| :--- | :--- |
| 가로로 | `display: flex; flex-direction: row` |
| 세로로 | `display: flex; flex-direction: column` |
| 한 줄에 N개 | `display: grid; grid-template-columns: repeat(N, minmax(0, 1fr))` |
| 간격 | 전체 `gap`, 가로 `column-gap`, 세로 `row-gap` |

### 6.5 문장과 의도 (확정)
```typescript
type LayoutIntent = { readonly source: string } & (
  | { readonly kind: 'direction'; readonly value: 'row' | 'column' | 'flex' }
  | { readonly kind: 'columns'; readonly count: number }
  | { readonly kind: 'gap'; readonly axis: 'both' | 'horizontal' | 'vertical'; readonly value: string }
  | { readonly kind: 'align'; readonly axis: 'horizontal' | 'vertical' | 'choose'; readonly value: 'start' | 'center' | 'end' }
  | { readonly kind: 'distribute' });
```
- `StyleRequestParseResult`에 `layoutIntents`를 더한다. 앞에서부터의 순서를 지킨다.
- 쉼표로 나눈 같은 종류의 의도는 뒤의 것이 이긴다(`한 줄에 2개, 한 줄에 3개`는 3개). 쉼표 없이 한 줄 개수를 두 번 말하면(`한 줄에 2개 한 줄에 3개`) 적용 0건이고 에이전트로 보낸다.

| 말 | 의도 |
| :--- | :--- |
| `가로로 나란히`, `옆으로 나란히` | `direction: row` |
| `세로로 쌓아줘`, `세로로 나란히` | `direction: column` |
| `flex로 하고` | `direction: flex`. `display: flex`만 넣고 방향은 유지. 뒤에 다른 요청이 이어질 때 읽는다(`flex로 하고 gap 12`) |
| `한 줄에 3개씩`, `한줄에세개씩`, `3×3 배열`, `3*3 배열로 해줘` | `columns: 3` |
| `간격 10px`, `gap 12` | `gap` 전체. 단위가 없으면 px |
| `가로 간격 10px`, `세로 간격 20px` | `gap` 한 방향 |
| `간격 없애줘` | `gap: 0` |
| `가로/세로 가운데 맞춰줘`, `가로/세로` + 왼쪽·오른쪽·위·아래 | `align` |
| `가운데로 보내줘` | `align`, 축은 사용자가 고름 |
| `양쪽 끝으로 벌려줘` | `distribute` |

- 한글 숫자는 한~열(하나·둘·세 같은 활용형 포함)만 읽는다. 읽지 못하는 수는 적용 0건이다.
- 한 줄 개수는 1~24다. 기존 검증기(`packages/shared/src/style-preview-safety.ts`)의 상한과 같다. 벗어나면 `invalid-value`로 `1~24 사이로 적어 주세요`를 안내한다.
- `N×M`은 두 수가 같을 때만 해석한다. `3×2 배열`은 줄과 칸 중 무엇이 먼저인지 알 수 없어 `한 줄에 3개씩`처럼 적도록 안내한다.
- 음수 간격은 `invalid-value`다.
- `가운데 정렬`은 배치가 아니라 글자 정렬이다. INT-20261225-011028부터 `text-align: center`로 해석하며 이 작업에서 바꾸지 않는다. `가로 가운데 정렬`처럼 축을 말하면 배치로 읽는다.
- `버튼 왼쪽으로 3*3 배열로 해줘`는 `버튼 왼쪽으로`를 이해하지 못하므로 계속 로컬 실패다.

### 6.6 embed 내부 메시지 (구현 기준)
| 메시지 | 추가 필드(모두 선택) |
| :--- | :--- |
| 편집 컨텍스트 결과 | `parent: { reactTarget, documentTarget?, authored, computed }`, `computed`(선택 요소의 처음 배치). `authored`는 작성 값, `computed`는 다른 항목의 미리보기를 걷고 읽은 계산값이다 |
| 임시 미리보기 설정 | `intents`(배치 의도 목록), `answers: { target?, axis? }`(사용자가 고른 답) |
| 임시 미리보기 결과 | `layout: { target, declarations, parentDeclarations, affectedCount, notes, failures, choices }`, `parentChildCount`(부모를 바꿨을 때 부모의 직계 자식 수) |
| 확정 미리보기 설정 | `parentCssRule` |

- 패널은 의도와 답을 보내고, 페이지 쪽이 현재 계산값으로 배치를 계산해 적용한 뒤 결과를 돌려준다. 읽는 계산값은 `resolve-layout.ts`의 `LAYOUT_BOX_PROPERTIES`다.
- 이 정보는 AI 요청에 쓰는 `context`와 분리한다. `context` 스키마는 바뀌지 않는다. 정렬 계산값만 원래 이름(`flex-end` 등)으로 바로잡아 보낸다.
- 부모의 확정 미리보기 표식은 `<changeId>::parent`다.

## 7. 예외 · 엣지 케이스
| 상황 | 처리 |
| :--- | :--- |
| 부모가 `html`·`body` | 부모 변경 0건, 이유 안내 |
| 부모가 block인데 간격·정렬만 요청 | 적용 0건, 가로/세로 먼저 고르기 안내 |
| 이미 요청한 값과 같음 | 새 선언을 만들지 않고 `이미 그렇게 되어 있습니다` 표시 |
| 미리보기 중 부모·선택 요소가 사라짐 | 남아 있는 요소만 원복, `대상 요소를 찾지 못했다` 안내 |
| 대상 요소가 여러 개로 해석됨 | 기존 `ambiguous` 처리 유지, 적용 0건 |
| Pick 뒤 이 요소를 DOM 이동 | 해당 없음. DOM 이동은 같은 부모 안에서만 하므로 부모가 달라지지 않는다 |
| 컨트롤과 문장이 같은 속성을 바꿈 | 마지막에 한 조작이 이긴다 |
| 미리보기 중 다시 계산 | 미리보기 전 계산값을 기준으로 계산한다. 적용된 미리보기 값을 현재 값으로 읽지 않는다. |
| 부모 소스가 여러 화면에서 쓰임 | 영향 개수는 현재 부모의 자식 수다. `이 부모가 다른 곳에서도 쓰이면 함께 바뀝니다`를 함께 보여 준다. |
| 한 항목에 같은 부모를 쓰는 형제 항목이 또 있음 | 각각 별도 항목으로 전달한다. 충돌하면 나중 항목을 따르며, 다른 항목과 자동으로 합치지 않는다. |
| `parentChange`를 모르는 이전 데몬 | embed와 데몬은 같은 패키지로 배포되므로 지원하지 않는다. 데몬을 다시 시작하지 않은 상태는 배포 안내에 적는다. |
| 형제 항목이 같은 부모 속성을 다르게 바꿈 | 반영 뒤 앞 항목이 `값 다름`으로 보일 수 있다(한계) |
| 형제 항목의 미리보기를 끈 채 처음 값을 요청 | `이미 그렇게 되어 있습니다`가 나온다(한계) |
| 형제 항목이 반영된 뒤 Pick 당시 값으로 되돌림 | 저장되지 않는 좁은 순서가 있다(한계) |
| 안쪽 배치에서 지금 걸리지 않은 `@media` | 처음 값 비교가 정확하지 않을 수 있다(한계) |
| 정렬 계산값의 이름 | 불일치 안내의 실제 값에 `flow-end`가 보일 수 있다. grid에서 `flex-end`와 `end`는 다른 값으로 비교한다(한계) |
| `flex로 하고` 단독, `세로로 쌓고 간격 8px` | 적용 0건이고 실패로 알린다(한계) |
| `gap: var(--g); row-gap: …` 인라인 | 첫 취소 뒤 원래 문자열을 잃는다(한계). 스크립트로 `var()` 단축 속성의 한쪽만 덮은 인라인도 잃을 수 있다(기존 동작) |
| flex로 확정한 부모의 inline 자식 | 처음 `display`가 `block`으로 읽힌다(한계) |
| 앞 항목의 미리보기가 켜진 채 전송 | `beforeComputed`에 그 미리보기 값이 실릴 수 있다(기존 동작) |
| 미리보기 중 Pick | 페이지에서 `transitioncancel` 이벤트가 날 수 있다(한계) |
| 요소가 아주 많은 페이지 | 모든 요소의 스크롤 위치를 저장하므로 느려진다. 요소 1.6만 개에서 미리보기 1회가 2ms에서 39ms로 늘었다(한계) |
| 확정 뒤 같은 숫자를 다시 입력 | 입력칸에 숫자가 남아 있어 바로 적용되지 않는다(한계) |
| 데몬만의 값 검사 | 잘못된 `calc`·`clamp` 일부가 통과한다. embed에서는 `CSS.supports`가 거른다 |
| `이 요소만` 범위에서 컴포넌트의 뿌리가 아닌 요소를 고름 | 뿌리가 바뀐다(기존 동작). 배치에서는 더 눈에 띈다 |

### 용어·표기
- **부모**: 선택 요소의 직계 부모 요소. **안쪽**: 선택 요소 자신이 상자가 되어 직계 자식을 배치하는 경우.
- **간격**은 `gap`이다. `줄간격`·`자간`·`글자 간격`은 간격이 아니다.

## 8. 수용 기준 (AC-n)
- **AC-1**: 형제 3개 중 하나를 고르고 `가로로 나란히`를 적용하면 부모가 flex row가 되고 `함께 있는 요소 3개`가 보인다. `세로로 쌓아줘`는 column이 된다.
- **AC-2**: `한 줄에 3개씩`, `3×3배열`, `3*3 배열로 해줘`, `한줄에세개씩`이 모두 `repeat(3, minmax(0, 1fr))`가 된다.
- **AC-3**: flex 부모에서 `간격 10px`는 `gap: 10px`, `간격 없애줘`는 `gap: 0`, `가로 간격 10px, 세로 간격 20px`는 `column-gap`·`row-gap`만 바꾸고 너비·높이는 그대로다.
- **AC-4**: block 부모에서 `간격 10px`는 적용 0건이고 배치를 먼저 고르라는 안내가 보인다. `가로로 나란히 하고 간격 10px`와 `flex로 하고 gap 12`는 두 결과가 함께 적용된다.
- **AC-5**: §6.4의 모든 행을 표 테스트로 확인한다. `세로 가운데 맞춰줘`는 row에서 `align-items`, column에서 `justify-content`를 바꾼다. 정렬판 오른쪽 아래는 두 축을 모두 끝으로 보낸다.
- **AC-6**: `양쪽 끝으로 벌려줄 수 있나요?`는 `justify-content: space-between`이 된다.
- **AC-7**: `가운데로 보내줘`는 선택 버튼 3개가 나오고 고르기 전 적용 0건이다. `너무 붙어 있어`·`보기 좋게 배치해줘`는 적용 0건과 각각의 안내가 나온다. 이 과정의 AI 호출은 0건이다.
- **AC-8**: `줄간격 넓게`·`글자 간격 2px`에서 gap 선언은 0건이다.
- **AC-9**: `한 줄에 0개`·`한 줄에 100개`는 적용 0건과 범위 안내가 나온다. 24개는 적용되고 25개는 거부된다.
- **AC-10**: 부모가 `body`면 `body`의 인라인 스타일이 바뀌지 않고 이유가 보인다.
- **AC-11**: 목록 상자처럼 부모와 안쪽이 모두 가능하면 고르기 전 적용 0건이다. `이 요소 안쪽`을 고르면 선택 요소에 적용되고 `changes`에 저장된다. 형제가 없고 안쪽도 비면 `함께 있는 요소 1개`로 적용된다.
- **AC-12**: 컨트롤을 여러 번 누른 뒤 취소하면 부모와 선택 요소의 화면 값과 `style` 속성 유무가 처음과 같다(문자열은 브라우저가 정규화할 수 있음). 부모가 사라진 경우 예외 0건이고 안내가 보인다.
- **AC-13**: 부모 배치를 확정·전송하면 데몬 저장 항목, MCP 응답, 헤드리스 프롬프트에 부모 위치와 CSS 값이 있다. 부모 변경만 있는 항목도 전송된다. AI 부모 선언도 같고 자식 선언은 없다.
- **AC-14**: 확정한 부모 미리보기는 항목 끄기·삭제·초기화 때 사라지고, 전송으로 식별자가 바뀐 뒤에도 유지된다. 실행 취소하면 항목과 부모 미리보기가 함께 사라진다.
- **AC-15**: 부모 위치가 `ambiguous`면 MCP 응답에 그 상태가 있고, 도구 설명과 프롬프트에 항목 전체를 `parent-target-unresolved`로 건너뛰라는 규칙이 있다. 부모가 작업 폴더 밖이면 조회 결과에 없다. 클라이언트가 보낸 부모 검증 값은 저장되지 않는다.
- **AC-16**: 프로젝트 루트가 바뀌어 재검증되면 부모 위치도 갱신되고 큐 화면에 반영된다.
- **AC-17**: `parentChange`가 없는 기존 요청의 스키마·응답·프롬프트 테스트가 그대로 통과한다. `display: flex` 입력은 선택 요소에 적용된다.
- **AC-18**: 폭이 좁은 패널에서 배치 구역이 넘치지 않고 키보드만으로 정렬판을 고를 수 있다. 번들은 737,280 bytes(720KiB) 이하다.
- **AC-19**: 부모 배치를 미리보면 바뀌는 대상이 보이고, 저장 안내는 자식만 저장되지 않는다고 말한다. 입력란의 상시 안내는 011029의 쉼표 안내 1줄뿐이다.
- **AC-20**: `parentChange`가 있는 항목이 반영 완료되면 부모의 값까지 비교한다. 부모 값만 다르면 `반영됨`이 아니며 다른 속성을 보인다. 부모 변경만 있는 항목과 새로고침 뒤에도 같다.

## 9. 가정과 리스크
### 확정된 결정
- **D-01**: 로컬 해석을 넓히고 AI는 사용자가 원할 때만 부른다. 근거: 토큰 절약. 폐기: 실패를 모두 AI로 보완
- **D-02**: 배치 컨트롤을 5/16 그룹 E로 분리한다. 근거: 독립 결과·검증. 폐기: 단일 intent
- **D-03**: 위험한 동작은 범위 밖이다. 근거: 사용자 지시. 폐기: 옵션 제공
- **D-04**: 컨트롤을 먼저 만들고 문장을 같은 규칙에 얹는다. 근거: 규칙을 한 곳에 둠. 폐기: 문장만 확대, AI에만 의존
- **D-05**: 모호한 말은 추측하지 않는다. 근거: 잘못 적용 방지. 폐기: 임의 기본값
- **D-06**: 부모 변경도 저장한다(사용자 확인 2026-12-25). INT-20261224-123630 D-09의 `self`만 저장을 부모에 대해 바꾼다. 폐기: 기존 방식 유지

### S-1 부모 변경 저장 방식 비교
| 비교 | A. 별도 변경 항목 | B. 기존 항목에 `parentChange` (채택) |
| :--- | :--- | :--- |
| 공유 계약 | 스키마 변경이 거의 없음 | 선택 필드 1개와 최소 1건 규칙 변경 |
| 데몬 큐 | 2건이라 하나만 선점·적용될 수 있음 | 1건이라 함께 움직임 |
| 위치 검증 | 기존 흐름 그대로 | 부모 검증을 추가해야 함 |
| MCP 응답 | 두 항목의 관계를 알 수 없음 | 한 항목에서 둘을 함께 봄 |
| 헤드리스 프롬프트 | 요청 문장을 어느 항목에 둘지 모호 | 문장 하나에 두 대상을 표시 |
| 큐 화면 | 요청 하나가 두 줄 | 한 줄에 `부모:` 표시 |
| 취소·실행 취소 | 두 번 눌러야 하고 반만 남을 수 있음 | 한 번 |
| 미리보기 | 부모를 토큰으로 가리킬 수 없음(`packages/embed/lib/main-world/stamp.ts`는 컴포넌트의 첫 요소에만 토큰을 찍음) | 선택 요소의 부모로 구함 |

- 선례는 `dom_move`의 `movedReactTarget`이다(`packages/shared/src/schemas/dom-move.ts`).
- 폐기한 다른 안: 요소마다 대상이 있는 `targets[]` 일반화. 지금 필요한 대상은 부모 하나뿐이다.

### 그 밖의 spec 결정
- **S-2**: 부모 위치는 Pick 때 브라우저가 수집하고 데몬이 검증한다. 폐기: 에이전트가 선택 요소 근처에서 부모를 찾기. 컴포넌트 경계를 넘으면 잘못 찾을 수 있다.
- **S-3**: 부모 위치가 불확실하면 항목 전체를 건너뛴다. 폐기: 선택 요소만 반영. 요청의 절반만 소스에 남는다.
- **S-4**: AI 부모 변경도 저장한다. 같은 부모를 바꿨는데 출처에 따라 저장이 달라지면 사용자가 알 수 없다.
- **S-5**: 부모와 안쪽이 모두 가능하면 고르게 한다. 폐기: 항상 부모. 목록 상자를 고른 사용자의 뜻과 다를 수 있다.
- **S-6**: `가운데로 보내줘`는 축을 고르게 한다. 폐기: 두 축 모두 적용
- **S-7**: 계산용 현재 값은 AI 컨텍스트에 넣지 않는다. 폐기: 공유 `StylePreviewContext` 확장. 요청하지 않은 전송 항목이 늘어난다.

### 가정과 리스크
- 가정: 앞 순서의 INT-20261225-011027이 한 구절에서 선언 여러 개를 내는 구조를, 011030이 `AI로 미리보기` 버튼을 만든 뒤 시작한다.
- R-1: Pick마다 부모 작성 값도 읽어 편집 컨텍스트 시간이 늘 수 있다. 구현 뒤에도 측정하지 않았다. 규칙 수 상한은 기존 수집기를 따른다.
- R-2: 아이콘과 글자가 든 버튼도 안쪽 후보라 고르기 화면이 나올 수 있다. 추측 적용보다 안전해 받아들인다.
- R-3: 세로 정렬은 상자 높이가 내용과 같으면 차이가 없다. 적용은 하고 `높이에 여유가 없으면 차이가 안 보일 수 있습니다`를 안내한다.
- R-4: 부모의 `!important` 규칙이 있으면 소스 반영 결과가 미리보기와 다를 수 있다. 기존 선택 요소 변경과 같은 한계다.
- 확인한 사실: 2026-12-25, HEAD `d527018`에서 파서를 직접 실행해 시나리오 1·3·4·5·12의 실패를 다시 확인했다. `가로 간격 10px, 세로 간격 20px`는 둘 다 `invalid-value`였다.
- 환경·재현: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium). 1차 177문장: 온전 68 / 일부 2 / 잘못 적용 4 / 실패 103. 추가 66문장: 온전 10 / 일부 1 / 잘못 적용 1 / 나머지 실패. 어시스턴트가 만든 가상 문장이며 실제 사용자 기록이 아니다.
- 인계: 저장 방식 → 컨트롤 → 문장 순으로 만든다. INT-20261225-011033이 대상 선택과 `parentChange`를 쓰고, 011034가 조건 전달을 정한다.

### 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | 배경 `원 요구`·추가분 | §1 | §2 공통 | 충족 |
| ② 문제·영향 | 문제 | §1 | §5 | 충족 |
| ③ 제안 결과 | 제안 결과 ①~⑥ | §4·§8 | §3 | 충족 |
| ④ 영향 시스템 | 영향·참조 | §3 | §2 | 충족 |
| ⑤ 제약·불변 계약 | 제약 | §5·§7 | §5 | 충족 |
| ⑥ 결정·폐기 대안 | D-01~D-06 | §9 | §5 | 충족 |
| ⑦ 범위 밖·전제 | 범위 밖 | §2 | §5 | 충족 |
| ⑧ 용어·표기 | 제안 결과 ④·참조 | §6·§7 | §5 | 충족 |
| ⑨ 환경·재현 | 환경·재현 | §9 | §4 | 충족 |
| ⑩ 미확정·가정 | 제약의 가정·시나리오 | §9·§10 | §5 | 충족 |
| ⑪ 다음 단계 | 인계 지시 | §9 | §2·§6 | 충족 |

- 새 세션 모의 독해: 저장 위치, 대상 선택, 축 매핑, 실패 처리를 이 문서만으로 정할 수 있다. 판정 통과.

## 10. 미해결 질문 (Open questions)
- 없음
