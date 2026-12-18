---
id: INT-20261218-123839
title: EditPanel 자연어 스타일 요청 → 선택 요소 DOM 즉시 미리보기
status: done
priority: P2
created: 2026-12-18
updated: 2026-12-18
updated_at: 2026-12-18T12:38:39+09:00
---

# Intent: EditPanel 자연어 스타일 요청 → 선택 요소 DOM 즉시 미리보기

## 문제 (Problem)
- EditPanel의 자연어 스타일 요청 입력란(`aria-label="스타일 변경 요청"`)은 현재 텍스트를 저장해 에이전트 프롬프트로만 직렬화하며, 로컬에서 즉시 시각 미리보기를 제공하지 않는다(`styleRequest` 단독 항목은 프리뷰 규칙 0건이라 `PREVIEW_SET`을 보내지 않음).
- 사용자가 "배경색 토마토", "모서리 8px" 같은 자연어로 빠르게 시안을 확인하려면 매번 에이전트 왕복(소스 반영)이 필요해 즉시성이 떨어진다.
- 영향 사용자: CSSPicker 인스펙터의 EditPanel에서 편집 중인 개발자/디자이너.

## 제안 결과 (Proposed outcome)
- EditPanel 기존 스타일 요청 입력란에서 엔터/미리보기 버튼 시 로컬 규칙 파서가 자연어를 CSS 선언으로 해석해 선택 요소 1개의 DOM 인라인 스타일에 즉시 적용·미리보기하고, 취소 시 원래 스타일 스냅샷으로 복원한다.
- 한 문장에 쉼표·줄바꿈으로 여러 속성을 지원하고, 파싱 실패 항목은 별도 표시하며, 확정 시 기존 편집 큐에 변경 아이템으로 등록된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 인스펙터의 EditPanel에서 편집 중인 개발자/디자이너.
- 시스템: `packages/embed` (EditPanel, StyleRequestInput, edit-store, preview 계층), `packages/shared`(기존 preview/css-safety·normalize 스키마 재사용 여부 검토).

## 제약 (Constraints)
- `packages/embed`는 Node 내장 모듈을 import하지 않는다.
- TypeScript: `enum`/`namespace` 대신 `as const` 유니언, 타입 전용 import는 `import type`, `packages/shared`·Node 대상 패키지는 상대 import `.js` 확장자.
- 공유 계약 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신 후 `packages/shared` 반영, 다른 패키지에서 계약 타입 재정의 금지.
- 기존 `styleRequest` 에이전트 프롬프트 전달 동작·기존 `<style id="__csspicker_preview__">` 프리뷰 엔진 회귀 금지.
- 미리보기 CSS는 기존 `css-safety.ts` 검증(위험 구문 `url(`, `@import`, `expression(` 등 차단)을 우회하지 않는다.
- 기존 프리뷰는 `<style>` 규칙 삽입/삭제 방식이며 요소 인라인 style 스냅샷·복원 코드는 없음(신규 경로 필요).
- 파일 인코딩 UTF-8 No BOM·순수 LF·파일 끝 개행·2-space.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "css미리보기 만들고 싶은데 내가 배경색 토마토 뭐 이런식으로 하면 미리보기 만드는 방법 없나?" (출처: 대화 요청)
- 원 요구: "모서리, 색상, 위치, 테두리 등등 이렇게 말하면 미리보기로 바꿀수있나? 자연어로 디자인 바꾸는 경우의 수와 시나리오 뭐가 더 있을까?" (출처: 대화 요청)
- 원 요구: "이걸 @z_skill_grill_me 해서 자연어로 물을 수 있는 디자인 경우 더 추가해서 너가 DOM에서 바로 조작해서 미리보기로 보여줄수있게 하는 기능 만들수있어?" (출처: 대화 요청)
- 요구 범위: 단일 기능·단일 intent로 확정(요구 원자 1개이므로 분해 D-n 생략) (출처: 대화 요청)
- D-01: 요청 성격은 CSSPicker 기능 추가 — 근거: 저장소 맥락·사용자 확인 / 폐기 대안: 일반 구현 방법 문의.
- D-02: 입력 진입점은 EditPanel의 기존 스타일 요청 입력란(`StyleRequestInput`, `aria-label="스타일 변경 요청"`) 재사용 — 근거: UI·상태 계약 변경 최소 / 폐기 대안: 별도 미리보기 입력창·단축 명령.
- D-03: 1차 지원 범위는 기본 스타일 속성 전반(색상(배경/글자/테두리), 모서리 `border-radius`, 여백 `padding`/`margin`, 크기 `width`/`height`, 테두리 `border`, 글자(크기/굵기/정렬), 그림자 `box-shadow`, 투명도, 숨김/표시) — 근거: 인라인 스타일로 즉시 적용 가능한 명시적 수치·키워드 / 폐기 대안: 색상 키워드만·전체 속성(hover/반응형 포함).
- D-04: 해석·DOM 조작 주체는 브라우저 내 로컬 규칙 기반 파서이며 선택 요소 1개만 인라인 스타일 직접 적용, 취소 시 원래 스타일 스냅샷 복원 — 근거: 입력 즉시·오프라인·결정적 / 폐기 대안: 에이전트 LLM MCP 도구 조작·하이브리드, 동일 클래스 인스턴스 전체 적용.
- D-05: 미리보기 적용 시점은 엔터/미리보기 버튼 시 — 근거: 부분 입력 오적용·깜박임 방지 / 폐기 대안: 입력 중 실시간(디바운스) 적용.
- D-06: 한 문장 다중 속성 지원(쉼표·줄바꿈 구분, 해석 가능 속성 모두 적용, 실패 항목 별도 표시) — 근거: 사용성·구현 난이도 균형 / 폐기 대안: 한 번에 한 속성만·전체 실패 시 롤백.
- D-07: 확정 시 기존 편집 큐에 변경 아이템 등록 — 근거: 기존 미리보기→확정→큐 흐름 재사용, 취소·복원·에이전트 연계 일관 / 폐기 대안: 미리보기만·소스 직접 반영.
- D-08: 미해석·상대·모호 표현("더 크게", "조금 어둡게", "예쁘게")은 로컬 미리보기하지 않고 기존 에이전트 자연어 요청(`styleRequest`)으로 전달 — 근거: 명시적 표현만 로컬 처리해 예측 가능성 확보 / 폐기 대안: 기본 증감 규칙·모호 표현 프리셋·LLM 폴백.
- 참조: `packages/embed/components/StyleRequestInput.tsx:12-26` — `value`/`onChange`만 받는 controlled `Textarea`(`id="edit-style-request"`, `aria-label="스타일 변경 요청"`), 내부 상태·파싱 없음.
- 참조: `packages/embed/components/EditPanel.tsx:166-169` — `<StyleRequestInput value={item.styleRequest ?? ''} onChange={(styleRequest) => onChange({ styleRequest })} />`.
- 참조: `packages/embed/components/EditPanel.tsx:133-145` — `editPromptOf(...)`에 `styleRequest: item.styleRequest ?? null`을 전달해 프롬프트 생성.
- 참조: `packages/embed/components/EditPanel.tsx:170` — 참고 메모는 별도 `<NoteInput ... />`.
- 참조: `packages/embed/components/EditPanel.tsx:240-253` — 프리뷰 체크박스(`onPreviewToggle`)와 전송 버튼(`onSend`, `selectSendBlockReason` + `sendDisabled`).
- 참조: `packages/embed/lib/edit-store/types.ts:56` — `EditItem.styleRequest?: string`.
- 참조: `packages/embed/lib/edit-store/types.ts:151` — `DraftPatch.styleRequest?: string`.
- 참조: `packages/embed/lib/edit-store/types.ts:283-296` — `draftInputOf`가 `normalizeStyleRequest(item.styleRequest)`를 `PendingChangeDraftInput.styleRequest`로 포함.
- 참조: `packages/shared/src/normalize/style-request.ts:9-16` — `sanitizeStyleRequest` + `normalizeStyleRequest`(trim 후 빈 값 `undefined`)만 존재, 자연어 해석 없음.
- 참조: `packages/embed/lib/edit-store/reducer.ts:80-82` — `applyDraftPatch`에서 `patch.styleRequest` 반영만 함.
- 참조: `packages/embed/lib/edit-store/effects.ts:52-90` — `sendPreviewSet(item)`이 `validateRawCss`·`buildPreviewRule` 후 `PREVIEW_SET` 전송, 0건이면 `PREVIEW_REMOVE_ITEM`.
- 참조: `packages/embed/lib/edit-store/effects.ts:73` — "changes·rawCss 파싱 선언이 0건이면 PREVIEW_SET 을 보내지 않는다(메모 단독·스타일 요청 단독(프리뷰 없음, D-02)".
- 참조: `packages/embed/lib/edit-store/effects.ts:152-165` — `draft/add`·`draft/update`·`item/update` 시 `sendPreviewSet` 호출.
- 참조: `packages/embed/lib/edit-store/effects.ts:195-210` — `item/remove`·`draft/resetTab`에서 `PREVIEW_REMOVE_ITEM`/`PREVIEW_RESET_TAB`.
- 참조: `packages/embed/lib/preview/engine.ts:3-5`, `119-141` — 탭당 단일 `<style id="__csspicker_preview__">`에 `Map<changeId, { cssRule, enabled }>` 직렬화.
- 참조: `packages/embed/lib/preview/controller.ts:78-84`, `100-118` — `set`은 대상 요소를 `[data-cp-preview~="<changeId>"]`로 마킹 후 규칙 등록, `remove`는 규칙·마크 제거.
- 참조: `packages/embed/lib/preview/rule.ts:43-55`, `61-86` — `buildPreviewRule`이 `[data-cp-preview~="<changeId>"]`(+pseudo) 셀렉터와 `property: value !important;` 생성.
- 참조: `packages/shared/src/css-safety.ts:23`, `57-130` — 속성명 정규식 및 `validateSafePreviewCss`/`validateSafePreviewDeclaration`(위험 구문 차단, 속성 allowlist 없음).
- 참조: `packages/embed/embed/InspectorPanel.tsx:855-877` — `EditPanel`은 `selection !== null` 및 `selectedDraft !== null`일 때 렌더, `onChange={(patch) => store.updateDraft(selectedDraft.changeId, patch)}`.
- 참조: `packages/embed/lib/edit-store/provider.tsx:185-197`, `347-348` — `updateDraft`→`draft/update`, `togglePreview`→`item/togglePreview`, `sendPending`→`effects.sendPending`.
- 참조: `packages/embed/vitest.config.ts:13-20` — `environment: 'happy-dom'`, include `lib/**/*.test.{ts,tsx}`, `components/**/*.test.{ts,tsx}`, `embed/**/*.test.{ts,tsx}`; `@csspicker/shared` alias.
- 참조: `packages/embed/package.json:9` — `"test": "vitest run"`; `packages/embed/package.json:8` — `tsc --noEmit`.
- 참조: `packages/embed/components/EditPanel.test.tsx:142-170` — `styleRequest` 단독 전송 가능·`textarea[aria-label="스타일 변경 요청"]` 입력 시 `onChange({ styleRequest })` 검증 관례.
- 참조: 자연어 한글 색상/스타일 파서·색상 사전 없음(테스트 픽스처 제외).
- 범위 밖·전제: 1차 제외: 위치/정렬 레이아웃(`top`/`left`/`transform`, flex 방향·간격, 가운데 정렬), hover/포커스 의사 클래스, `transition`, `@media` 반응형, 동일 클래스 인스턴스 전체 일괄 적용, LLM 에이전트가 직접 DOM 조작하는 경로, 상대·모호 표현 로컬 규칙. 전제: 사용자가 EditPanel에서 대상 요소를 이미 선택해 `selectedDraft`가 존재하는 상태.
- 환경·재현: Linux/WSL, pnpm 모노레포, `packages/embed/package.json:9` `"test": "vitest run"`, `packages/embed/package.json:8` `tsc --noEmit`.
- 인계 지시: 다음 단계로 `z_skill_intent_to_specplan` 실행 전 Spec/Plan Gate 미통과 상태이며, 구현 시 파서·사전 모듈 → EditPanel 입력/적용 UI → DOM 인라인 미리보기 적용·스냅샷 복원 → 확정 시 편집 큐 등록 → 단위 테스트 순서로 설계할 것.

## 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)

## 작업 (Tasks)
- [x] T-01 [P1] 한글 키워드→CSS 속성 사전·값/패턴 파서 모듈 및 단위 테스트 (2026-12-18)
- [x] T-02 [P1] EditPanel 스타일 요청 입력란 엔터/미리보기 버튼 적용 UX 및 다중 속성·실패 항목 표시 연동 (2026-12-18)
- [x] T-03 [P1] 선택 요소 1개 인라인 스타일 DOM 미리보기 적용·원래 스타일 스냅샷 복원 구현 (2026-12-18)
- [x] T-04 [P1] 확정 시 기존 편집 큐 변경 아이템 등록 연동 및 회귀 방지 (2026-12-18)
- [x] T-05 [P2] embed 패키지 단위 테스트·타입체크 검증 (2026-12-18)

## 결과
- EditPanel 자연어 스타일 요청을 로컬 파서·단일 요소 인라인 스타일 미리보기로 즉시 적용·취소 복원·확정 시 편집 큐 `edits` 병합까지 구현했다(`packages/embed` 21파일, `packages/shared` diff 0건).
- embed test 126 files/988 tests·typecheck·build(`inspector.iife.js` 562,057 bytes)·루트 test/typecheck/lint/build·Playwright E2E 통과, §A `필수(하드)` 2-pass `PASS`.
- 상세: [result.md](result.md)
