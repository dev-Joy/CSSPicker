# Spec: EditPanel 자연어 스타일 요청 → 선택 요소 DOM 즉시 미리보기
- Intent: [INT-20261218-123839](intent.md) | Status: planned | 작성일: 2026-12-18
- Intent updated_at: 2026-12-18T12:38:39+09:00

## 1. 개요

- **목적**: EditPanel의 기존 자연어 스타일 요청 입력란(`aria-label="스타일 변경 요청"`)에 로컬 규칙 기반 파서와 DOM 인라인 스타일 즉시 미리보기(적용·취소·확정)를 추가한다.
- **사용자 관찰 결과**: 사용자가 "배경색 토마토, 모서리 8px"처럼 명시적 자연어를 입력하고 엔터 또는 미리보기 버튼을 누르면, 에이전트 왕복 없이 현재 선택된 요소 1개의 DOM 인라인 스타일에 즉시 반영된다. 취소하면 원래 인라인 스타일 스냅샷으로 복원되고, 확정하면 해석된 선언이 기존 편집 큐 아이템의 `edits`에 반영된다.
- **핵심 원칙**
  - 해석·DOM 조작 주체는 브라우저 내 로컬 규칙 기반 파서이며 오프라인·결정적이다(D-04).
  - 명시적 속성·값만 로컬 해석하고, 미해석·상대·모호 표현은 로컬에서 적용하지 않고 기존 `styleRequest` 에이전트 전달 경로로 남긴다(D-08).
  - 기존 `styleRequest` 에이전트 프롬프트 전달 동작과 기존 `<style id="__csspicker_preview__">` 프리뷰 엔진은 변경하지 않는다(회귀 금지).
  - 공유 계약(`packages/shared`)은 변경하지 않는다. 확정 시 기존 `DraftPatch.edits` 경로를 재사용한다.
- **인계 순서**: 파서·사전 모듈 → EditPanel 입력/적용 UI → DOM 인라인 미리보기 적용·스냅샷 복원 → 확정 시 편집 큐 등록 → 단위 테스트.

## 2. 범위 (In-scope / Out-of-scope)

### 2.1 In-scope

- **입력 진입점(D-02)**: EditPanel의 기존 `StyleRequestInput`(`aria-label="스타일 변경 요청"`) 재사용. 별도 입력창·단축 명령을 신설하지 않는다.
- **1차 지원 속성(D-03)**: 인라인 스타일로 즉시 적용 가능한 명시적 수치·키워드에 한정한다.
  - 색상: `background-color`(배경색), `color`(글자색), `border-color`(테두리 색)
  - 모서리: `border-radius`
  - 여백: `padding`, `margin` (1~4값 축약 포함)
  - 크기: `width`, `height`
  - 테두리: `border` (두께·스타일·색상 명시 조합), `border-width`/`border-style`/`border-color`는 명시적 표현에 한해 해석 가능
  - 글자: `font-size`, `font-weight`, `text-align`(명시적 "글자/텍스트 정렬" 표현만)
  - 그림자: `box-shadow`
  - 투명도: `opacity`
  - 숨김/표시: `display` (`숨김`/`숨기기` → `none`, `표시`/`보이기` → `block`)
- **다중 속성(D-06)**: 한 문장에 쉼표(,)·줄바꿈으로 구분된 여러 속성을 지원한다. 괄호 내부의 쉼표(`rgba(0, 0, 0, 0.2)` 등)는 구분자로 취급하지 않는다. 해석 가능한 속성은 모두 적용하고 실패 항목은 별도 표시한다.
- **적용 시점(D-05)**: 엔터(수정자 없는 Enter, 한글 IME 조합 중 제외) 또는 미리보기 버튼 클릭 시 적용한다. 입력 중 실시간(디바운스) 적용은 하지 않는다. Shift+Enter는 줄바꿈 입력으로 유지한다.
- **DOM 조작(D-04)**: 선택 요소 1개에만 인라인 스타일을 직접 적용하고, 취소 시 원래 인라인 스타일 스냅샷으로 복원한다. 동일 클래스 인스턴스 전체 일괄 적용은 하지 않는다.
- **확정(D-07)**: 확정 시 해석된 선언을 기존 편집 큐(선택된 draft 아이템)의 `edits`에 병합 등록하고 인라인 스냅샷을 복원해 기존 `<style>` 프리뷰·편집 큐 흐름으로 인계한다.
- **에이전트 위임(D-08)**: 미해석·상대·모호 표현은 로컬 미리보기하지 않으며 입력 원문은 기존 `styleRequest` 상태·전송 경로로 그대로 전달된다.

### 2.2 Out-of-scope

- 위치/정렬 레이아웃: `top`/`left`/`right`/`bottom`/`transform`, flex 방향·간격·정렬(`justify-content`, `align-items`, `gap` 등), 요소 자체의 가운데 정렬·`margin: auto`.
  - 경계 명확화: D-03의 "글자(크기/굵기/정렬)"는 `text-align`만 의미한다. 명시적으로 "글자 정렬"/"텍스트 정렬"을 포함한 표현만 로컬 해석한다. "가운데 정렬" 단독 표현은 글자 정렬인지 레이아웃 정렬인지 모호하므로 로컬 해석하지 않고 에이전트로 전달한다.
- hover/포커스 등 의사 클래스(`:hover`, `:focus`, `:active` 등)
- `transition`/애니메이션
- `@media` 반응형 규칙
- 동일 클래스/컴포넌트 인스턴스 전체 일괄 적용
- LLM 에이전트가 직접 DOM을 조작하는 경로
- 상대·모호 표현 로컬 규칙("더 크게/작게", "조금 어둡게/밝게", "예쁘게", "적당히" 등)
- 신규 외부 의존성 추가, `packages/shared` 계약 변경(불가피 판단 시 별도 승인·선행 절차 필요)
- 신규 서버·데몬 API 또는 소스 코드 직접 반영
- 중첩 iframe 내부 요소의 인라인 미리보기(기존 프리뷰와 동일하게 top frame 우선)

## 3. 영향 시스템 · 모듈 · 데이터

### 3.1 실존 코드 근거 (검증된 `경로:라인`)

| 영역 | 경로:라인 | 확인된 사실 |
| :--- | :--- | :--- |
| 입력 UI | `packages/embed/components/StyleRequestInput.tsx:7-10` | `StyleRequestInputProps`는 `value`/`onChange`만 보유 |
| 입력 UI | `packages/embed/components/StyleRequestInput.tsx:12-26` | controlled `Textarea`(`id="edit-style-request"`, `aria-label="스타일 변경 요청"`), 내부 상태·파싱 없음 |
| EditPanel | `packages/embed/components/EditPanel.tsx:30-48` | `EditPanelProps` 정의 |
| EditPanel | `packages/embed/components/EditPanel.tsx:50-264` | `EditPanel` 컴포넌트 본문 |
| EditPanel | `packages/embed/components/EditPanel.tsx:74` | `const blockReason = selectSendBlockReason(item);` |
| EditPanel | `packages/embed/components/EditPanel.tsx:133-145` | `editPromptOf(..., { changedProperties, styleRequest: item.styleRequest ?? null })` |
| EditPanel | `packages/embed/components/EditPanel.tsx:166-169` | `<StyleRequestInput value={item.styleRequest ?? ''} onChange={(styleRequest) => onChange({ styleRequest })} />` |
| EditPanel | `packages/embed/components/EditPanel.tsx:170` | `<NoteInput ... />` 별도 렌더 |
| EditPanel | `packages/embed/components/EditPanel.tsx:236-244` | 프리뷰 체크박스(`checked={item.previewEnabled}`, `onPreviewToggle`) |
| EditPanel | `packages/embed/components/EditPanel.tsx:245-253` | 전송 버튼(`onSend`, `disabled={blockReason !== null || sendDisabled}`) |
| 모델 | `packages/embed/lib/edit-store/types.ts:56` | `EditItem.styleRequest?: string` |
| 모델 | `packages/embed/lib/edit-store/types.ts:34-81` | `EditItem` 정의 |
| 모델 | `packages/embed/lib/edit-store/types.ts:151` | `DraftPatch.styleRequest?: string` |
| 모델 | `packages/embed/lib/edit-store/types.ts:146-161` | `DraftPatch` 정의(`edits?`·`units?`·`rawCss?`·`note?`·`styleRequest?` 등) |
| 모델 | `packages/embed/lib/edit-store/types.ts:262` | `draftInputOf` |
| 모델 | `packages/embed/lib/edit-store/types.ts:283-296` | `draftInputOf`가 `normalizeStyleRequest(item.styleRequest)`를 `PendingChangeDraftInput.styleRequest`로 포함 |
| 모델 | `packages/embed/lib/edit-store/types.ts:163` | `EditAction` 유니언(`draft/add`·`draft/update`·`item/update`·`item/togglePreview` 등, `'item/add'` 없음) |
| 리듀서 | `packages/embed/lib/edit-store/reducer.ts:34-46` | `applyDraftPatch`가 `edits`/`units` 병합 후 `collectChanges`로 `changes` 재계산 |
| 리듀서 | `packages/embed/lib/edit-store/reducer.ts:74-76` | `patch.rawCss` 직접 반영 |
| 리듀서 | `packages/embed/lib/edit-store/reducer.ts:80-82` | `patch.styleRequest` 반영 |
| 리듀서 | `packages/embed/lib/edit-store/reducer.ts:252` | `editReducer` |
| 프리뷰 효과 | `packages/embed/lib/edit-store/effects.ts:42-50` | `removePreview` → `PREVIEW_REMOVE_ITEM { tabId, changeId }` |
| 프리뷰 효과 | `packages/embed/lib/edit-store/effects.ts:52-90` | `sendPreviewSet(item)`: `validateRawCss` → `buildPreviewRule` → `PREVIEW_SET` |
| 프리뷰 효과 | `packages/embed/lib/edit-store/effects.ts:72-76` | `cssRule.length === 0`이면 `removePreview` 후 반환 |
| 프리뷰 효과 | `packages/embed/lib/edit-store/effects.ts:73` | "changes·rawCss 파싱 선언이 0건이면 PREVIEW_SET 을 보내지 않는다(메모 단독·스타일 요청 단독(프리뷰 없음, D-02)…" |
| 프리뷰 효과 | `packages/embed/lib/edit-store/effects.ts:152-165` | `draft/add`·`draft/update`·`item/update` 시 `sendPreviewSet` 호출 |
| 프리뷰 효과 | `packages/embed/lib/edit-store/effects.ts:182-193` | `item/togglePreview` → `PREVIEW_TOGGLE_ITEM` |
| 프리뷰 효과 | `packages/embed/lib/edit-store/effects.ts:195-211` | `item/remove` 처리(비 dom_move는 `removePreview(item)`) |
| 프리뷰 효과 | `packages/embed/lib/edit-store/effects.ts:213-234` | `draft/resetTab` 처리, `216-220`이 `PREVIEW_RESET_TAB` |
| 프리뷰 효과 | `packages/embed/lib/edit-store/effects.ts:294-315` | `sendPending` |
| 프리뷰 엔진 | `packages/embed/lib/preview/engine.ts:3-5` | 탭당 단일 `<style id="__csspicker_preview__">`, `Map<changeId, { cssRule, enabled }>` 직렬화 |
| 프리뷰 엔진 | `packages/embed/lib/preview/engine.ts:13` | `PreviewEngine` 타입 |
| 프리뷰 엔진 | `packages/embed/lib/preview/engine.ts:48` | `PREVIEW_STYLE_SELECTOR` |
| 프리뷰 엔진 | `packages/embed/lib/preview/engine.ts:55` | `createPreviewEngine` |
| 프리뷰 엔진 | `packages/embed/lib/preview/engine.ts:119-141` | 반환 `{ set, toggle, delete ... }` |
| 프리뷰 컨트롤러 | `packages/embed/lib/preview/controller.ts:49` | `PreviewController` 타입 |
| 프리뷰 컨트롤러 | `packages/embed/lib/preview/controller.ts:75` | `createPreviewController` |
| 프리뷰 컨트롤러 | `packages/embed/lib/preview/controller.ts:78-84` | `removeRule`: `engine.delete` + `clearPreviewMarks` |
| 프리뷰 컨트롤러 | `packages/embed/lib/preview/controller.ts:100-112` | `set`: 대상 해석 → `markPreviewElements` → `engine.set` |
| 프리뷰 컨트롤러 | `packages/embed/lib/preview/controller.ts:113-118` | `toggle`/`remove` |
| 타깃 해석 | `packages/embed/lib/preview/targets.ts:79-101` | `resolveTargetElements`(`doc.querySelectorAll('[data-cp-mount]')` + 토큰 필터) |
| 타깃 해석 | `packages/embed/lib/preview/targets.ts:104-115` | `markPreviewElements`(`data-cp-preview` 토큰 부여) |
| 타깃 해석 | `packages/embed/lib/preview/targets.ts:117-128` | `clearPreviewMarks` |
| 규칙 생성 | `packages/embed/lib/preview/rule.ts:14` | `PREVIEW_ATTR = 'data-cp-preview'` |
| 규칙 생성 | `packages/embed/lib/preview/rule.ts:38` | `withImportant` |
| 규칙 생성 | `packages/embed/lib/preview/rule.ts:43-55` | `selectorFor`(`[data-cp-preview~="<changeId>"]` + pseudo) |
| 규칙 생성 | `packages/embed/lib/preview/rule.ts:61-86` | `buildPreviewRule`(`property: value !important;`) |
| CSS 안전 | `packages/shared/src/css-safety.ts:5-15` | `CSS_SAFETY_VIOLATIONS` |
| CSS 안전 | `packages/shared/src/css-safety.ts:23` | `CSS_PROPERTY_NAME_RE` |
| CSS 안전 | `packages/shared/src/css-safety.ts:57` | `validateSafePreviewCss` |
| CSS 안전 | `packages/shared/src/css-safety.ts:122-130` | `validateSafePreviewDeclaration`(속성 정규식 검사 후 `validateSafePreviewCss(\`${property}: ${value}\`)`, 속성 allowlist 없음) |
| 스타일 요청 정규화 | `packages/shared/src/normalize/style-request.ts:9-10` | `sanitizeStyleRequest` |
| 스타일 요청 정규화 | `packages/shared/src/normalize/style-request.ts:13-17` | `normalizeStyleRequest`(trim 후 빈 값 `undefined`) |
| 스타일 요청 상수 | `packages/shared/src/constants.ts:38` | `STYLE_REQUEST_MAX_LENGTH = 500 as const` |
| 스타일 요청 상수 | `packages/shared/src/index.ts:57` | `STYLE_REQUEST_MAX_LENGTH` export |
| InspectorPanel | `packages/embed/embed/InspectorPanel.tsx:117` | `export function InspectorPanel(...)` |
| InspectorPanel | `packages/embed/embed/InspectorPanel.tsx:128` | `selection` state |
| InspectorPanel | `packages/embed/embed/InspectorPanel.tsx:631-638` | `selectedDraft` 계산 |
| InspectorPanel | `packages/embed/embed/InspectorPanel.tsx:711-721` | `handleSend` |
| InspectorPanel | `packages/embed/embed/InspectorPanel.tsx:830` | `selection` 조건 렌더 |
| InspectorPanel | `packages/embed/embed/InspectorPanel.tsx:852-854` | `selectedDraft` 조건 렌더 |
| InspectorPanel | `packages/embed/embed/InspectorPanel.tsx:855-877` | `<EditPanel ... onChange={(patch) => store.updateDraft(selectedDraft.changeId, patch)} ... />` |
| 스토어 | `packages/embed/lib/edit-store/provider.tsx:185-197` | `updateDraft`→`draft/update`, `togglePreview`→`item/togglePreview` |
| 스토어 | `packages/embed/lib/edit-store/provider.tsx:239-244` | `draft/add` 사용 예 |
| 스토어 | `packages/embed/lib/edit-store/provider.tsx:347-348` | `sendPending`→`effects.sendPending` |
| 선택자 | `packages/embed/lib/edit-store/selectors.ts:28` | `selectSendBlockReason` |
| 선택자 | `packages/embed/lib/edit-store/selectors.ts:52-58` | `selectSendable` |
| 배치 | `packages/embed/lib/edit-store/batch.ts:71-114` | `sendDrafts`(→`draftInputOf`→`postChanges`) |
| 선택 직렬화 | `packages/embed/lib/edit-store/draft-from-context.ts:15-24` | `Selection`은 직렬화 데이터만 보유(DOM Element 참조 없음, `documentTarget?` 포함) |
| 선택 직렬화 | `packages/embed/lib/edit-store/draft-from-context.ts:69-73` | `previewTargets: { scope, slotSelector?, mountTokens: context.targetKeySet }` |
| 메시지 타입 | `packages/embed/lib/messages/types.ts:19-55` | `FEATURE_MESSAGE_TYPES` 상수(`24` `PREVIEW_SET`, `26` `PREVIEW_TOGGLE_ITEM`, `27` `PREVIEW_REMOVE_ITEM`, `28` `PREVIEW_RESET_TAB`, `29` `PREVIEW_REKEY`, `30` `PREVIEW_CLEAR`) |
| 메시지 타입 | `packages/embed/lib/messages/types.ts:134-139` | `PreviewTargets { scope, slotSelector?, mountTokens? }` |
| 메시지 타입 | `packages/embed/lib/messages/types.ts:141-146` | `PreviewSetPayload { tabId, changeId, cssRule, targets }` |
| 메시지 타입 | `packages/embed/lib/messages/types.ts:162-165` | `PreviewRemoveItemPayload { tabId, changeId }` |
| content 처리 | `packages/embed/lib/messages/install-content.ts:181` | `const lastContext: PreviewContext = {};` |
| content 처리 | `packages/embed/lib/messages/install-content.ts:238-243` | `createPreviewEngine` + `createPreviewController` |
| content 처리 | `packages/embed/lib/messages/install-content.ts:303` | `lastContext.mountTokens = parsed.value.targetKeySet;` |
| content 처리 | `packages/embed/lib/messages/install-content.ts:463-488` | `PREVIEW_SET` 처리(→`preview.set`) |
| content 처리 | `packages/embed/lib/messages/install-content.ts:490-498` | `PREVIEW_TOGGLE_ITEM` 처리 |
| content 처리 | `packages/embed/lib/messages/install-content.ts:500-508` | `PREVIEW_REMOVE_ITEM` 처리(→`preview.remove(changeId)`) |
| content 처리 | `packages/embed/lib/messages/install-content.ts:510-518` | `PREVIEW_RESET_TAB` 처리 |
| content 처리 | `packages/embed/lib/messages/install-content.ts:520-528` | `PREVIEW_REKEY` 처리 |
| content 처리 | `packages/embed/lib/messages/install-content.ts:530-547` | `PREVIEW_CLEAR` 처리 |
| 라우터 | `packages/embed/lib/messages/background-router.ts:74-90` | SidePanel→content 명령 화이트리스트 `TO_CONTENT_TYPES` |
| 라우터 | `packages/embed/lib/messages/background-router.ts:93-103` | content→SidePanel 중계 화이트리스트 `TO_SIDEPANEL_TYPES` |
| 라우터 | `packages/embed/lib/messages/background-router.ts:396-414` | 탭 네비게이션 시 `PREVIEW_CLEAR`·`AGENT_PREVIEW_CLEAR` 전송 |
| 세션 | `packages/embed/embed/session.ts:42-80` | 스크립트 embed 모드에서 `installContentFeatures`가 UI와 같은 `doc` 공유(`70-80`) |
| 인라인 부재 | `packages/embed/embed/embed-app.tsx:83` | `host.style.cssText = HOST_STYLE;`는 overlay 자체 UI용. embed 내 선택 요소 `getAttribute('style')`/`setAttribute('style')` 0건, 스냅샷·복원 코드 전무 |
| 테스트 설정 | `packages/embed/vitest.config.ts:6-11` | alias `@csspicker/shared` → `../shared/src/index.ts` |
| 테스트 설정 | `packages/embed/vitest.config.ts:13-20` | `environment: 'happy-dom'`, include `lib/**/*.test.{ts,tsx}`, `components/**/*.test.{ts,tsx}`, `embed/**/*.test.{ts,tsx}` |
| 패키지 | `packages/embed/package.json:7` | `"build": "node scripts/build-embed.mjs"` |
| 패키지 | `packages/embed/package.json:8` | `"typecheck": "tsc --noEmit"` |
| 패키지 | `packages/embed/package.json:9` | `"test": "vitest run"` |
| 테스트 관례 | `packages/embed/components/EditPanel.test.tsx:1-6` | `lib/testing/render.tsx:1-43`의 `act`+`createRoot` 렌더 유틸(`@testing-library` 미도입, 신규 의존성 금지) |
| 테스트 관례 | `packages/embed/components/EditPanel.test.tsx:8-11` | `afterEach(cleanupDom + vi.unstubAllGlobals)` |
| 테스트 관례 | `packages/embed/components/EditPanel.test.tsx:142-170` | `styleRequest` 단독 전송 테스트, `159-169` textarea 값 설정 + `input` 이벤트 후 `onChange({ styleRequest: '글자색 흰색' })` 검증 |
| 공유 스키마 | `packages/shared/src/schemas/pending-change.ts:27-53` | `PendingChangeBaseSchema`(`changes`, `rawCss?`, `note?`, `styleRequest?`, `kind?: 'style'` 등, 인라인 스타일 필드 없음) |
| 공유 스키마 | `packages/shared/src/schemas/pending-change.ts:106-116` | `StylePendingChangeDraftInputSchema` |
| 공유 스키마 | `packages/shared/src/schemas/dom-move.ts:38-43` | `StyleMutationSchema` |
| 공유 스키마 | `packages/shared/src/schemas/preview.ts:25-45` | `PreviewDeclarationSchema`/`PreviewPatchSchema`(인라인 스타일 필드 없음) |
| 계약 브리지 | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 | `## 6. 인터페이스 · 데이터 스키마` |
| 계약 브리지 | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1 | `### 6.1 ...` |

### 3.2 영향 모듈

- **신규(제안)**: `packages/embed/lib/style-request/` 계열 파서·사전 모듈(예: `dictionary.ts`, `parse-style-request.ts` + 동명 `*.test.ts`).
- **신규(제안)**: `packages/embed/lib/preview/inline-style.ts` + `inline-style.test.ts`(인라인 적용·스냅샷 복원·타깃 단일 해석).
- **수정**: `packages/embed/components/StyleRequestInput.tsx`, `packages/embed/components/EditPanel.tsx`(선택적 props 하위 호환), `packages/embed/embed/InspectorPanel.tsx`(콜백·확정 연결).
- **수정**: `packages/embed/lib/messages/types.ts`, `packages/embed/lib/messages/schemas.ts`, `packages/embed/lib/messages/install-content.ts`, `packages/embed/lib/messages/background-router.ts`(인라인 미리보기 전용 embed 내부 메시지).
- **수정**: `packages/embed/lib/edit-store/`(`effects.ts`/`provider.tsx`/`store-context.ts` 중 인라인 미리보기 명령 전달·확정 연동에 필요한 최소 범위).
- **비변경**: `packages/shared/**`, `packages/embed/lib/preview/engine.ts`, `rule.ts`, `controller.ts`의 기존 `<style>` 프리뷰 동작, `packages/embed/lib/edit-store/effects.ts`의 `styleRequest` 단독 0규칙 처리(`72-76`), 기존 `sendPreviewSet`/`sendPending` 계약.

### 3.3 데이터 영향

- **영속·전송 데이터**: 공유 스키마 변경 없음. 확정 시 선택 draft 아이템의 `edits`(기존 필드)에 속성·값이 병합되고 `reducer.ts:34-46`의 `collectChanges`가 `changes`를 재계산한다.
- **일시 데이터**: content script 내 인라인 미리보기 스냅샷(탭/문서당 활성 1건)은 DOM 메모리(맵)에만 존재하며 영속화하지 않는다.
- **메시지 데이터**: 확장 SidePanel 모드에서는 `Selection`에 DOM 참조가 없으므로(`draft-from-context.ts:15-24`) 새 embed 내부 메시지로 content의 top frame에 대상·선언을 전달한다. 스크립트 embed 모드는 UI와 content가 같은 `document`를 공유한다(`embed/session.ts:70-80`).

## 4. 기능 요구사항 (FR-n)

- **FR-01 (자연어 규칙 파서·사전)**: 입력 문자열을 최상위 쉼표·줄바꿈으로 분리(괄호 내부 쉼표 보존)하고, 한글/영문 속성 키워드 사전과 색상·길이·키워드 값 사전으로 D-03의 명시적 속성·값만 CSS 선언(`{ property, value }`)으로 변환한다. 해석된 선언 목록과 실패 항목 목록(`원문 구절`, `사유`)을 함께 반환한다.
  - 길이 단위 생략 숫자는 길이 속성에서 `px`로 간주한다. `%`/`px`/`em`/`rem`/`vw`/`vh` 등 명시 단위와 `auto`(width/height 등) 허용 여부는 속성별 화이트리스트로 제한한다.
  - 색상은 한글 색상명 사전(예: 토마토→`tomato`), CSS 표준 named color, `#rgb`/`#rrggbb`, `rgb()`/`rgba()`, `hsl()`/`hsla()` 명시값만 허용한다.
  - 속성 키워드 없이 색상만 단독 입력된 경우, 상대·모호 수식어(예: "조금 어두운", "더 진한"), 미등록 표현은 로컬 선언으로 만들지 않고 실패/에이전트 위임 항목으로 분류한다(D-08).
- **FR-02 (CSS 안전 검증 우회 금지)**: 파서가 생성한 모든 선언은 적용 전에 `validateSafePreviewDeclaration(property, value)`(`packages/shared/src/css-safety.ts:122-130`)로 검증한다. 속성명은 D-03 허용 목록 이외를 거부하고, 값에 `;`·`{`·`}`·`!important`·제어문자·위험 구문(`url(`, `@import`, `expression(` 등 `CSS_SAFETY_VIOLATIONS`)이 있으면 거절한다. content 측 인라인 적용 핸들러도 메시지 수신 시 동일 검증을 재수행한다(방어적 이중 검증).
- **FR-03 (EditPanel 입력·적용 UX)**: 기존 `StyleRequestInput`에 선택적 미리보기 관련 props(적용/취소/확정 콜백, 표시 상태)를 하위 호환으로 추가하고, `EditPanel`에서 연결한다.
  - 수정자 없는 Enter(`keydown`, `isComposing === false`, Shift 미포함)는 기본 줄바꿈을 막고 미리보기를 적용한다. Shift+Enter는 줄바꿈을 삽입한다.
  - "미리보기 적용"·"미리보기 취소"·"확정" 버튼을 추가한다(모두 `type="button"`). 기존 전송 버튼("Pending 일괄 전송" 등) 라벨·동작과 `selectSendBlockReason` 로직은 변경하지 않는다.
  - 해석 결과(적용된 선언 수, 실패 항목별 원문·사유)를 `aria-live="polite"` 영역에 별도 표시한다. 실패 항목 중 D-08 위임 대상은 에이전트 전달 대상임을 표시한다.
  - 입력 이벤트마다 기존과 동일하게 `onChange({ styleRequest: value })`를 호출한다(기존 테스트 관례 보존).
- **FR-04 (단일 요소 인라인 미리보기 적용)**: 미리보기 적용 시 새 embed 내부 메시지(`INLINE_STYLE_PREVIEW_SET`)로 content의 top frame에 선언과 대상을 전달한다. content는 대상 요소 1개만 해석해 적용한다.
  - 대상 해석은 `documentTarget.selector`가 `selectorUnique === true`이고 정확히 1개 매칭이면 그 요소를, 아니면 기존 `PreviewTargets`(`scope`·`mountTokens`·`slotSelector`) 기반 `resolveTargetElements`(`targets.ts:79-101`) 결과가 정확히 1개일 때 그 요소만 쓴다. 0개면 `detached`, 2개 이상이면 `ambiguous`로 적용하지 않는다(D-04: 1개만).
  - 적용은 검증된 각 선언에 대해 `element.style.setProperty(property, value, 'important')`로 수행한다. DOM 구조·`<style id="__csspicker_preview__">`·기존 프리뷰 마크(`data-cp-preview`)는 변경하지 않는다.
  - 문서/탭당 활성 인라인 미리보기는 1건만 허용한다. 새 미리보기 적용 시 기존 활성 인라인 미리보기가 있으면 먼저 원래 스냅샷으로 복원한 뒤 새 스냅샷을 캡처·적용한다.
  - 결과(`applied`, `reason` 등)를 `INLINE_STYLE_PREVIEW_RESULT`로 회신한다.
- **FR-05 (원래 인라인 스타일 스냅샷·복원)**: 첫 적용 전에 대상 요소의 영향 속성별 원래 값·우선순위(`!important` 포함 여부)와 `style` 속성 존재 여부(`hadStyleAttribute`)를 스냅샷으로 저장한다.
  - 취소·확정·재적용(교체)·새 미리보기 시작 시 저장된 원래 값/우선순위로 각 속성을 복원한다. 원래 없던 속성은 `removeProperty`, 원래 없던 `style` 속성이 빈 문자열이 되면 `removeAttribute('style')`로 제거한다.
  - 미리보기가 건드리지 않은 다른 인라인 속성·외부 스크립트가 수정한 무관 속성은 보존한다(속성 단위 복원).
  - 재적용 시 자기 자신이 적용한 값을 원래 값으로 재캡처하지 않는다.
- **FR-06 (미리보기 생명주기 정리)**: 취소 버튼, 확정, 선택 요소 변경(`selectedDraft`/`changeId` 변경), EditPanel 언마운트, `item/remove`, `draft/resetTab`, 전송 시작/완료, 탭 네비게이션(`PREVIEW_CLEAR` 처리 경로) 시 인라인 미리보기를 복원·해제한다. 기존 `PREVIEW_CLEAR` 처리(`install-content.ts:530-547`)에도 인라인 미리보기 전체 해제를 연결한다.
- **FR-07 (확정 시 기존 편집 큐 등록)**: "확정" 시 해석된 선언을 선택된 `selectedDraft`의 기존 `edits`에 병합해 `store.updateDraft(selectedDraft.changeId, { edits: mergedEdits })`로 반영한다(`provider.tsx:185-197` → `reducer.ts:34-46` → `collectChanges`로 `changes` 재계산). 새 큐 아이템을 중복 생성하지 않고 `'item/add'` 액션도 추가하지 않는다.
  - 확정 후 인라인 스냅샷을 복원하고, 기존 `draft/update` 부수효과(`effects.ts:152-165`)가 `sendPreviewSet`을 통해 기존 `<style>` 프리뷰 엔진으로 인계한다(`previewEnabled` 상태는 기존 체크박스 로직을 따른다).
  - `styleRequest`·`note`·`rawCss`·`pseudoState` 등 기존 필드는 삭제·변경하지 않는다. 기존 큐·전송 계약(`DraftPatch`, `PendingChange`)은 변경하지 않는다.
  - 실패 항목은 큐에 등록하지 않는다(유효 선언만 등록).
- **FR-08 (D-08 에이전트 위임 경로 보존)**: 미해석·상대·모호 표현은 로컬 미리보기·큐 등록 대상에서 제외하고 실패/위임 목록에 표시한다. 입력 원문은 기존 `styleRequest` 값으로 유지되며, 기존 `normalizeStyleRequest`·`editPromptOf`·전송 경로를 통해 에이전트에 전달된다. `styleRequest` 단독 항목이 전송 가능(`EditPanel.test.tsx:142-170`)하고 `PREVIEW_SET`을 보내지 않는 기존 동작(`effects.ts:72-76`)을 유지한다.
- **FR-09 (기존 프리뷰 엔진·메시지 회귀 방지)**: 기존 `PREVIEW_SET`/`PREVIEW_TOGGLE_ITEM`/`PREVIEW_REMOVE_ITEM`/`PREVIEW_RESET_TAB`/`PREVIEW_REKEY`/`PREVIEW_CLEAR` 메시지와 `<style id="__csspicker_preview__">` 직렬화·마킹·제거 동작을 변경하지 않는다. 인라인 미리보기는 별도 모듈·별도 메시지 타입으로 격리한다. 기존 테스트(`EditPanel.test.tsx`, preview 관련 테스트)가 모두 통과해야 한다.
- **FR-10 (embed 내부 메시지 계약·라우팅)**: `FEATURE_MESSAGE_TYPES`(`types.ts:19-55`)와 기존 파서 스타일의 `lib/messages/schemas.ts`에 `INLINE_STYLE_PREVIEW_SET`·`INLINE_STYLE_PREVIEW_CLEAR`·`INLINE_STYLE_PREVIEW_RESULT`를 추가한다. `background-router.ts`의 `TO_CONTENT_TYPES`/`TO_SIDEPANEL_TYPES`(필요 시 탭 ID 보강 목록)에 등록하고, `install-content.ts`에서 top frame만 처리한다. 스크립트 embed 모드(`embed/session.ts:70-80`)와 확장 SidePanel 모드 모두 같은 메시지 경로를 사용한다.

## 5. 비기능 요구사항 (NFR-n)

- **NFR-01 (의존성·경계)**: 신규 외부 라이브러리를 추가하지 않는다. `packages/embed`는 Node 내장 모듈을 import하지 않는다. `packages/shared`는 수정하지 않는다(`shared` ← `embed` 단방향 유지).
- **NFR-02 (TypeScript·파일 규약)**: `enum`/`namespace` 대신 `as const` 유니언, 타입 전용 import는 `import type`, named export, React 컴포넌트 `PascalCase.tsx`·그 외 `kebab-case.ts`, 단위 테스트는 대상 옆 `*.test.ts(x)`를 따른다. 파일은 UTF-8 No BOM·순수 LF·파일 끝 개행·2-space.
- **NFR-03 (성능·결정성)**: 파서는 동기·결정적이며 입력 길이 `STYLE_REQUEST_MAX_LENGTH`(`packages/shared/src/constants.ts:38`) 범위에서 선형 처리한다. 미리보기 적용은 대상 요소 1개의 속성 설정만 수행하고 레이아웃 강제 읽기·대량 DOM 순회를 추가하지 않는다.
- **NFR-04 (접근성·키보드)**: 새 버튼은 접근 가능한 이름과 `type="button"`을 가지며, 결과·실패 메시지는 `aria-live="polite"`로 알린다. 한글 IME 조합 중 Enter로 미리보기가 오작동하지 않는다.
- **NFR-05 (보안)**: 위험 CSS 구문·속성 주입을 파서와 content 핸들러 양쪽에서 차단한다. `eval`/동적 함수 실행/외부 URL 로딩을 도입하지 않는다. 페어링 토큰 등 비밀 정보를 로그·출력에 남기지 않는다.
- **NFR-06 (테스트 가능성)**: happy-dom 환경(`vitest.config.ts:13-20`)에서 파서·스냅샷·메시지 핸들러·컴포넌트 단위 테스트가 가능하도록 DOM 조작을 순수 모듈로 분리한다. 기존 `render` 유틸(`lib/testing/render.tsx:1-43`)과 `@testing-library` 미도입 관례를 따른다.

## 6. 인터페이스 · 데이터 스키마

### 6.1 기존 확정 인터페이스 (변경 없음)

- `StyleRequestInputProps` — `value: string`, `onChange: (value: string) => void` (`StyleRequestInput.tsx:7-10`). 기존 필수 props는 그대로 유지한다.
- `DraftPatch` — `edits?: Readonly<Record<string, string>>`, `units?`, `rawCss?`, `note?`, `styleRequest?`, `pseudoState?`, `scope?` 등 (`types.ts:146-161`). 확정은 `edits`만 사용한다.
- `EditAction` — `draft/update` 존재, `item/add` 없음 (`types.ts:163`).
- `PreviewTargets` — `{ scope: ChangeScope; slotSelector?: string; mountTokens?: readonly string[] }` (`types.ts:134-139`).
- `FEATURE_MESSAGE_TYPES` — 기존 프리뷰 메시지 6종 유지 (`types.ts:19-55`).
- `validateSafePreviewCss(input: string): CssSafetyResult`, `validateSafePreviewDeclaration(property: string, value: string): CssSafetyResult` (`css-safety.ts:57`, `122-130`).
- `resolveTargetElements(doc: Document, options: TargetOptions): Element[]` (`targets.ts:79-101`).
- `StyleRequestInput` 렌더 위치 및 `onChange({ styleRequest })` 계약 (`EditPanel.tsx:166-169`).

### 6.2 신규/초안 인터페이스 (embed 내부 전용, 구현 시 확정)

- **파서 API (초안)** — `packages/embed/lib/style-request/parse-style-request.ts`
  ```ts
  export type ParsedStyleDeclaration = {
    readonly property: string;
    readonly value: string;
    readonly source: string;
  };
  export type StyleRequestFailure = {
    readonly input: string;
    readonly reason: 'unsupported-property' | 'unresolved-value' | 'relative-or-ambiguous' | 'invalid-value' | 'safety-rejected';
    readonly deferredToAgent: boolean;
  };
  export type StyleRequestParseResult = {
    readonly declarations: readonly ParsedStyleDeclaration[];
    readonly failures: readonly StyleRequestFailure[];
  };
  export function parseStyleRequest(input: string): StyleRequestParseResult;
  ```
  - `as const` 유니언 사용(`enum` 금지), `*_REASONS = [...] as const` 형태 허용.
- **StyleRequestInput 확장 props (초안, 하위 호환 선택 필드)**
  ```ts
  export type StyleRequestPreviewState = {
    readonly active: boolean;
    readonly status: 'idle' | 'applied' | 'partial' | 'failed' | 'detached' | 'ambiguous';
    readonly appliedCount: number;
    readonly failures: readonly StyleRequestFailure[];
  };
  export type StyleRequestInputProps = {
    readonly value: string;
    readonly onChange: (value: string) => void;
    readonly onPreviewApply?: (value: string) => void;
    readonly onPreviewCancel?: () => void;
    readonly onPreviewConfirm?: () => void;
    readonly previewState?: StyleRequestPreviewState;
  };
  ```
  - 미지정 시 기존 동작(텍스트 입력·개수 표시)만 수행해 기존 호출부·테스트와 호환한다.
- **인라인 스타일 미리보기 코어 (초안)** — `packages/embed/lib/preview/inline-style.ts`
  ```ts
  export type InlineStyleDeclarationInput = {
    readonly property: string;
    readonly value: string;
  };
  export type InlineStyleApplyResult = {
    readonly applied: boolean;
    readonly appliedCount: number;
    readonly reason?: 'detached' | 'ambiguous' | 'safety-rejected' | 'unsupported-target';
  };
  export function applyInlineStylePreview(
    doc: Document,
    input: { readonly changeId: string; readonly declarations: readonly InlineStyleDeclarationInput[]; readonly target: InlineStylePreviewTarget; readonly documentTarget?: DocumentTarget },
  ): InlineStyleApplyResult;
  export function clearInlineStylePreview(doc: Document, changeId?: string): void;
  ```
- **신규 embed 내부 메시지 (초안)** — `lib/messages/types.ts` + `lib/messages/schemas.ts`
  - `INLINE_STYLE_PREVIEW_SET`: `{ tabId: number; changeId: string; declarations: readonly { property: string; value: string }[]; target: PreviewTargets; documentTarget?: DocumentTarget }`
  - `INLINE_STYLE_PREVIEW_CLEAR`: `{ tabId: number; changeId?: string }` (`changeId` 미지정 시 해당 탭/문서 전체 해제)
  - `INLINE_STYLE_PREVIEW_RESULT`: `{ tabId?: number; changeId: string; applied: boolean; appliedCount: number; reason?: 'detached' | 'ambiguous' | 'safety-rejected' | 'unsupported-target' }`
  - 위 타입은 embed 내부 `FeatureMessage` 계약이며 `packages/shared` 스키마나 `PendingChange` 스키마에는 추가하지 않는다. 수동 파서는 기존 `schemas.ts` 관례(외부 zod 의존 없이 검증)를 따른다.
- **스냅샷 내부 자료구조 (초안, 비공개)**
  - `Map<changeId, { element: Element; hadStyleAttribute: boolean; properties: Map<property, { value: string; priority: string } | undefined> }>` (문서/탭당 활성 1건).
  - 적용 우선순위는 `'important'`; 복원 시 원래 priority(빈 문자열 포함)를 그대로 사용한다.

## 7. 예외 · 엣지 케이스

- **빈 입력/공백만 입력**: 파서 선언 0·실패 0, 적용 요청은 no-op(인라인 미리보기 상태 변경 없음).
- **전체 파싱 실패**: 적용 가능한 선언이 0건이면 기존 활성 인라인 미리보기를 먼저 복원하고, 실패 목록만 표시하며 큐·DOM을 변경하지 않는다.
- **부분 성공(D-06)**: 유효 선언 모두 적용, 실패 항목은 별도 표시. 확정 시 유효 선언만 `edits`에 등록하고 실패 항목은 `styleRequest` 원문 유지로 에이전트 전달 대상에 남긴다.
- **괄호 내부 쉼표**: `rgba(0, 0, 0, 0.2)`, `rgb(...)`, `hsl(...)` 내부 쉼표는 구분자로 분리하지 않는다. 문자열 따옴표·중괄호·세미콜론이 포함된 입력은 위험/무효 값으로 거절한다.
- **상대·모호 표현(D-08)**: "더 크게", "조금 어둡게", "예쁘게", "적당히 둥글게", 단독 "가운데 정렬"은 로컬 적용·큐 등록하지 않고 `relative-or-ambiguous` 실패(위임 대상)로 표시한다. 입력 원문은 `styleRequest`에 그대로 남아 기존 전송 경로로 전달된다.
- **색상/속성 미등록 표현**: 오타·미등록 한글 색상명·미지원 속성은 조용히 무시하지 않고 실패 목록에 표시한다.
- **안전 검증 실패**: `url(`, `@import`, `expression(`, `;`, `{`, `}`, `!important`, 허용 외 속성(`position`, `z-index`, `--custom` 등)은 `safety-rejected`로 거절하고 DOM·큐에 반영하지 않는다.
- **대상 요소 분리(detached)**: 대상 0개 매칭 시 `INLINE_STYLE_PREVIEW_RESULT { applied: false, reason: 'detached' }`, 스냅샷 미생성·기존 상태 복원. UI에 대상 없음 상태 표시.
- **대상 모호(ambiguous)**: 1개 초과 매칭 시 `applied: false, reason: 'ambiguous'`, 일부 요소에도 부분 적용하지 않는다(D-04 단일 요소 원칙). `documentTarget.selector`가 유일 매칭이면 우선 사용한다.
- **스타일 적용 불가 요소**: `style` 속성을 지원하지 않는 Element는 `unsupported-target`으로 거절한다.
- **미리보기 중 선택 변경/패널 종료**: `selectedDraft.changeId` 변경·언마운트 시 이전 미리보기 스냅샷 복원 후 상태 폐기.
- **미리보기 중 큐 조작**: `item/remove`, `draft/resetTab`, 탭 네비게이션, 전송 시 인라인 스냅샷 복원·해제. 이미 DOM에서 제거된 요소면 `isConnected === false` 감지 후 복원 시도 없이 스냅샷만 폐기.
- **연속 적용/재적용**: 기존 활성 미리보기 복원 → 새 스냅샷 캡처 → 적용 순서. 이전에 적용한 값을 원래 값으로 오인하지 않는다.
- **기존 인라인 값·`!important` 페이지 규칙**: 원래 속성 값·priority를 정확히 복원한다. 페이지에 `!important` 규칙이 있어도 미리보기는 `!important` 인라인으로 우선 표시된다.
- **원래 `style` 속성 부재**: 복원 후 빈 `style` 속성이 남지 않도록 `removeAttribute('style')` 처리한다.
- **확정 결과가 baseline과 동일**: `collectChanges`가 변화 0건으로 계산할 수 있으며, 이 경우 큐에 불필요한 변경이 추가되지 않고 기존 필드·전송 가능성 규칙을 따른다.
- **기존 `rawCss`/`styleRequest` 공존**: 확정은 `edits`만 병합하고 `rawCss`·`styleRequest`·`note`를 보존한다. `styleRequest` 단독 전송 가능·`PREVIEW_SET` 0규칙 규칙(`effects.ts:72-76`)은 변하지 않는다.
- **미확정 상태에서 기존 전송 버튼 클릭**: 인라인 미리보기만 복원·해제되고 기존 `onSend`/전송 로직은 변경 없이 실행된다(암묵적 큐 등록 없음).
- **previewEnabled 체크 해제 상태**: 인라인 미리보기는 사용자의 명시적 미리보기 요청이므로 적용되지만, 확정 후 기존 `<style>` 프리뷰는 기존 체크박스(`item.previewEnabled`) 동작을 따른다.
- **확장 모드/스크립트 embed 모드 차이**: 확장 SidePanel은 메시지 경유, 스크립트 embed는 동일 `document` 공유(`embed/session.ts:70-80`). 두 경로 모두 top frame 처리, content 미설치/no preview 컨텍스트에서는 조용히 무시.
- **탭 네비게이션·늦게 도착한 메시지**: 탭 네비게이션 시 일괄 해제(`background-router.ts:396-414` → `PREVIEW_CLEAR`). 이미 해제된 `changeId`에 대한 중복 CLEAR/RESULT는 무해하게 무시.
- **동시 다중 draft 미리보기**: 활성 1건 정책으로 새 미리보기가 이전 미리보기를 복원·교체하므로 스냅샷 중첩을 허용하지 않는다.
- **`packages/shared` 변경 필요 발견**: 이 설계는 공유 계약 무변경을 전제로 한다. 구현 중 불가피하다고 판단되면 임의 변경하지 않고 중단·보고 후 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6·§6.1 선행 갱신 절차를 밟는다.

## 8. 수용 기준 (AC-n)

- **AC-01 (파서 기본·다중 속성)**: "배경색 토마토" → `{ property: 'background-color', value: 'tomato' }`, "모서리 8px" → `{ property: 'border-radius', value: '8px' }`. "배경색 토마토, 모서리 8px" 및 줄바꿈 구분 입력이 선언 2건으로 해석되고, `rgba(0,0,0,0.2)` 내부 쉼표는 분리되지 않는다.
- **AC-02 (범위 경계)**: "더 크게", "조금 어둡게", "예쁘게", 단독 "가운데 정렬"은 로컬 선언 0건 + 위임 실패 항목으로 반환된다. "글자 정렬 가운데" 등 명시적 텍스트 정렬 표현은 `text-align: center`로 해석된다. `top`/`left`/`transform`/`hover`/`@media` 요청은 로컬 적용되지 않는다.
- **AC-03 (안전 검증)**: `background-image: url(...)`, `@import`, `expression(` 및 `;`·`{`·`}`·`!important` 포함 입력은 `safety-rejected`가 되고 DOM 인라인 스타일과 큐가 변경되지 않는다. `validateSafePreviewDeclaration`이 모든 적용 선언에 대해 호출된다(단위 테스트 스파이/결과 검증).
- **AC-04 (트리거·IME·기존 onChange)**: `textarea[aria-label="스타일 변경 요청"]`에서 수정자 없는 Enter는 미리보기를 적용하고 기본 줄바꿈을 막으며, Shift+Enter는 줄바꿈을 삽입한다. `isComposing` 중 Enter는 트리거하지 않는다. "미리보기 적용" 버튼 클릭도 동일하게 동작한다. 입력 이벤트 시 `onChange({ styleRequest: 입력값 })`가 기존 테스트(`EditPanel.test.tsx:142-170`)와 동일하게 호출된다.
- **AC-05 (단일 요소 인라인 적용)**: happy-dom에서 대상 요소 1개에 `background-color: tomato`·`border-radius: 8px` 적용 시 해당 요소의 `style.getPropertyValue(...)`가 반영되고, 같은 클래스의 다른 요소와 `<style id="__csspicker_preview__">` 내용은 변경되지 않는다. 대상 0개는 `detached`, 2개 이상은 `ambiguous`로 `applied: false`이며 DOM에 아무 변화가 없다.
- **AC-06 (스냅샷 복원)**: 원래 인라인 값·priority가 있는 요소와 `style` 속성이 없던 요소 모두에서 취소 시 원래 값·priority로 복원되고, 속성 부재 요소는 `style` 속성이 제거된다. 재적용 시 이전 미리보기의 원래 스냅샷이 유지되며(자기 적용값 재캡처 없음), 새 미리보기 시작 시 이전 스냅샷이 먼저 복원된다.
- **AC-07 (생명주기 정리)**: 취소, 확정, 선택 변경, EditPanel 언마운트, `item/remove`, `draft/resetTab`, `PREVIEW_CLEAR`(탭 네비게이션 경로 포함) 각각에서 인라인 스냅샷이 복원·해제된다. DOM에서 요소가 제거된 경우에도 예외 없이 정리된다.
- **AC-08 (부분 실패 표시·확정 범위)**: "배경색 토마토, 예쁘게" 입력 시 `background-color`만 적용되고 실패 항목이 `aria-live` 영역에 별도 표시된다. 확정 시 유효 선언 1건만 `edits`에 반영되고 실패항목은 `styleRequest` 원문 유지로 남는다.
- **AC-09 (편집 큐 등록·기존 프리뷰 인계)**: 확정 시 `store.updateDraft(selectedDraft.changeId, { edits: ... })`가 호출되고, `reducer.ts:34-46` 경로로 `changes`가 재계산되며, 기존 `sendPreviewSet`이 `PREVIEW_SET`을 전송한다(유효 changes 존재 시). 인라인 스냅샷은 복원되고 `styleRequest`·`note`·`rawCss`는 보존된다. `packages/shared` 스키마 diff 0건이다. `styleRequest` 단독 전송 테스트(`EditPanel.test.tsx:142-170`)와 기존 preview 엔진 테스트가 통과한다.
- **AC-10 (메시지·모드)**: `INLINE_STYLE_PREVIEW_SET`/`CLEAR` 핸들러 단위 테스트가 top frame 처리·검증 실패 거절·중복 CLEAR 무해성을 검증하고, background-router 화이트리스트 테스트가 확장 모드 전달을 검증한다. 스크립트 embed 모드(`embed/session.ts:70-80`)에서도 동일 메시지로 같은 `document` 대상에 적용·복원된다.
- **AC-11 (검증 명령·브라우저)**: `pnpm --filter @csspicker/embed test`와 `pnpm --filter @csspicker/embed typecheck`가 Exit 0이고, Tier 3에 따라 전체 테스트·빌드·브라우저 검증(ego-browser → Aside MCP → 프로젝트 E2E Playwright)에서 콘솔 에러 0건, 자연어 적용→시각 반영→취소 복원→확정 큐 등록 흐름이 확인된다(도구 미가용 시 사유 보고).

## 9. 가정과 리스크

### 9.1 가정

- 사용자가 EditPanel에서 대상 요소를 이미 선택해 `selectedDraft`와 `previewTargets`가 존재하는 상태다(intent.md `범위 밖·전제`).
- 인라인 미리보기는 단일 문서 top frame 대상이며, 확장 모드에서는 기존 feature 메시지 채널(SidePanel → SW → content)이 동작한다.
- 확정은 공유 계약 변경 없이 `DraftPatch.edits` 병합만으로 충분하다. `collectChanges`가 기존 baseline 대비 변경을 계산한다.
- 기존 `styleRequest` 입력·전송 의미(원문 유지, 단독 전송 가능)를 깨지 않는다.
- 로컬 파서의 한글 사전은 명시적·결정적 표현만 포함하며, 사전에 없는 표현은 안전하게 에이전트로 위임된다.

### 9.2 리스크 및 대응

- **R-01 한글 표현 모호성·사전 누락**: "가운데 정렬", "밝게" 등 다의 표현을 잘못 로컬 적용하면 예측 불가 결과가 된다. 대응: 명시적 속성 키워드+값 문법만 해석, 모호·상대는 `relative-or-ambiguous`로 위임, 파서 단위 테스트로 경계 고정.
- **R-02 DOM 인라인 직접 조작 충돌**: 페이지 스크립트·기존 `<style id="__csspicker_preview__">` 규칙과의 상호작용. 대응: 영향 속성 단위 스냅샷, 활성 미리보기 1건, 기존 엔진·메시지 무변경, 복원 시 우선순위 보존.
- **R-03 확장/스크립트 모드 경로 차이**: SidePanel은 DOM 참조가 없어 메시지 경유가 필수다(`draft-from-context.ts:15-24`). 대응: 새 embed 내부 메시지 + `background-router` 등록 + content 핸들러 테스트, 스크립트 embed 공유 document 경로 테스트.
- **R-04 공유 계약 변경 유혹**: 인라인 스타일 메시지를 `packages/shared`에 넣고 싶어질 수 있으나 불필요하다. 대응: embed 내부 메시지·기존 `DraftPatch.edits` 재사용, `packages/shared` diff 0건을 AC로 검증. 변경 필요 시 선행 절차(`INT-20261204-014556` spec §6) 없이 진행 금지.
- **R-05 `styleRequest` 중복 전달**: 확정 후에도 원문 `styleRequest`가 남아 에이전트가 같은 변경을 다시 해석할 수 있다. 대응: 기존 프롬프트·전송 계약 회귀 방지(D-02·D-08) 우선, 위임 실패 항목은 원문 유지가 요구사항임을 명시. 필요 시 후속 intent로 분리 검토.
- **R-06 참조 라인 드리프트**: intent.md의 참조 2건이 실제 코드와 어긋난다(아래 9.4). 대응: spec/plan은 검증된 실제 라인을 인용하고 intent.md는 무변경 유지(원문 우선).
- **R-07 브라우저 검증 환경 제약**: ego-browser/Aside/Playwright 미가용 시 Tier 3 DoD 미충족. 대응: 미수행 사유 보고, 환경 확보 후 재검증.
- **R-08 롤백**: 신규 모듈·메시지는 추가형이며 영속 데이터·DB 변경이 없어 `git checkout`으로 변경 파일 원복 시 기존 동작으로 완전 복귀한다. 인라인 스냅샷은 메모리 한정으로 탭 네비게이션·해제 시 소거된다.

### 9.3 결정·제약 반영 원문 (D-01 ~ D-08)

- D-01: 요청 성격은 CSSPicker 기능 추가 — 근거: 저장소 맥락·사용자 확인 / 폐기 대안: 일반 구현 방법 문의.
- D-02: 입력 진입점은 EditPanel의 기존 스타일 요청 입력란(`StyleRequestInput`, `aria-label="스타일 변경 요청"`) 재사용 — 근거: UI·상태 계약 변경 최소 / 폐기 대안: 별도 미리보기 입력창·단축 명령.
- D-03: 1차 지원 범위는 기본 스타일 속성 전반(색상(배경/글자/테두리), 모서리 `border-radius`, 여백 `padding`/`margin`, 크기 `width`/`height`, 테두리 `border`, 글자(크기/굵기/정렬), 그림자 `box-shadow`, 투명도, 숨김/표시) — 근거: 인라인 스타일로 즉시 적용 가능한 명시적 수치·키워드 / 폐기 대안: 색상 키워드만·전체 속성(hover/반응형 포함).
- D-04: 해석·DOM 조작 주체는 브라우저 내 로컬 규칙 기반 파서이며 선택 요소 1개만 인라인 스타일 직접 적용, 취소 시 원래 스타일 스냅샷 복원 — 근거: 입력 즉시·오프라인·결정적 / 폐기 대안: 에이전트 LLM MCP 도구 조작·하이브리드, 동일 클래스 인스턴스 전체 적용.
- D-05: 미리보기 적용 시점은 엔터/미리보기 버튼 시 — 근거: 부분 입력 오적용·깜박임 방지 / 폐기 대안: 입력 중 실시간(디바운스) 적용.
- D-06: 한 문장 다중 속성 지원(쉼표·줄바꿈 구분, 해석 가능 속성 모두 적용, 실패 항목 별도 표시) — 근거: 사용성·구현 난이도 균형 / 폐기 대안: 한 번에 한 속성만·전체 실패 시 롤백.
- D-07: 확정 시 기존 편집 큐에 변경 아이템 등록 — 근거: 기존 미리보기→확정→큐 흐름 재사용, 취소·복원·에이전트 연계 일관 / 폐기 대안: 미리보기만·소스 직접 반영.
- D-08: 미해석·상대·모호 표현("더 크게", "조금 어둡게", "예쁘게")은 로컬 미리보기하지 않고 기존 에이전트 자연어 요청(`styleRequest`)으로 전달 — 근거: 명시적 표현만 로컬 처리해 예측 가능성 확보 / 폐기 대안: 기본 증감 규칙·모호 표현 프리셋·LLM 폴백.

### 9.4 참조 드리프트 및 보정 내역 (intent.md 원문 무변경)

- intent.md 52행 참조 `packages/embed/components/EditPanel.tsx:240-253` → 실제 체크박스 블록은 `236-244`(그중 `240`은 `checked={item.previewEnabled}`), 전송 버튼 블록은 `245-253`, `selectSendBlockReason` 계산은 `74`행(`const blockReason = selectSendBlockReason(item);`). 사실 관계는 유효하며 spec §3은 검증된 라인(`74`, `236-244`, `245-253`)을 인용했다.
- intent.md 61행 참조 `packages/embed/lib/edit-store/effects.ts:195-210` → 실제 `case 'item/remove'`는 `195-211`, `case 'draft/resetTab'`은 `213-234`(그중 `216-220`이 `PREVIEW_RESET_TAB`). spec §3은 검증된 라인을 인용했다.

### 9.5 맥락 인벤토리 11범주 대조표

| 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (36-38행, 출처: 대화 요청) | §1 | §2, §6 | 반영 |
| ② 문제·영향 | `## 문제 (Problem)` (13-16행) | §1, §2 | §5 | 반영 |
| ③ 제안 결과 | `## 제안 결과 (Proposed outcome)` (18-20행) | §4, §8 | §3 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` (22-24행), `- 참조:` (48-71행) | §3 | §2 | 반영 |
| ⑤ 제약·금지·불변 계약 | `## 제약 (Constraints)` (26-33행) | §5, §7 | §5 | 반영 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01`~`- D-08` (40-47행) | §9.3 | §5 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (72행) | §2 | §5 | 반영 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-0n` 폐기 대안 (40-47행), `## 제약` TS·구문 규약 (28행) | §6, §7 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` (73행) | §5, §9 | §2, §4 | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문` (76-77행), `## 제약` | §9, §10 | §5 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (74행) | §1, §9 | §3, §6 | 반영 |

### 9.6 인계 충실성 재독 대조 결과

- **6요소 6/6**: 원 요구(`intent.md` `## 배경 · 결정 · 참조` 원 요구) · `D-01`~`D-08`(동 섹션 `D-01`~`D-08`) · `경로:라인` 참조(동 섹션 `- 참조:`, 실검증 라인 보정 포함) · 범위 밖·전제(동 섹션 `- 범위 밖·전제:`) · 환경·재현(동 섹션 `- 환경·재현:`) · 인계 지시(동 섹션 `- 인계 지시:`) 모두 spec/plan에 반영됨.
- **11범주 대조표**: 11/11 반영(위 9.5 표), 누락 0건.
- **경로:라인 ±0 재실존**: spec §3에 인용한 모든 `경로:라인`을 디스크에서 재확인(±0행 일치). 드리프트 2건은 9.4에 기록하고 실제 라인으로 보정함.
- **원문 보존**: 수치·명령(`"test": "vitest run"`, `tsc --noEmit`), `경로:라인`, D-01~D-08 문구, 환경(Linux/WSL, pnpm 모노레포)을 원문 그대로 보존함.
- **모의 독해**: 새 세션이 spec/plan만으로 파서·UI·인라인 미리보기·스냅샷·큐 확정·테스트 범위와 경계(범위 밖·D-08 위임)를 실행 가능하게 복원할 수 있음 — 판정: 통과.

## 10. 미해결 질문 (Open questions)

- 없음 (미확인 질문이 없습니다)
