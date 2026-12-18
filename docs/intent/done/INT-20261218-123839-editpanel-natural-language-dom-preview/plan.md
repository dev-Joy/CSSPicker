# Plan: EditPanel 자연어 스타일 요청 → 선택 요소 DOM 즉시 미리보기
- Intent: [INT-20261218-123839](intent.md) | Tier: 3 | 작성일: 2026-12-18
- Intent updated_at: 2026-12-18T12:38:39+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정

- **산정 결과**: **Tier 3 (Strict)** — 자동 판정.
- **근거**
  - 신규 모듈 2계층(자연어 규칙 파서·한글 사전, DOM 인라인 미리보기 스냅샷/복원)을 신규 경로에 추가한다.
  - `packages/embed` 다중 모듈(컴포넌트 `StyleRequestInput`/`EditPanel`/`InspectorPanel`, 메시지 타입·스키마·라우터·content 핸들러, edit-store 연동)에 걸친 구조 변경이다.
  - DOM 인라인 스타일 직접 조작(스냅샷·복원·생명주기)과 편집 큐 확정 연동이 포함되어 회귀 위험이 크다.
  - F-E 특성상 단위 테스트(happy-dom)뿐 아니라 실제 브라우저 검증(ego-browser → Aside MCP → 프로젝트 E2E Playwright)이 필요하다.
  - 공유 계약(`packages/shared`) 변경은 없으나, 변경 필요가 판단되면 구현을 중단하고 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6(`## 6. 인터페이스 · 데이터 스키마`)·§6.1(`### 6.1 ...`) 선행 갱신·사용자 승인 절차를 밟아야 한다.
- **교차 검증**: `zAgent-code-planner` 설계 단계에서 실제 diff 범위를 재확인한다. 범위가 Tier 3 이상으로 확장(공유 계약 변경 등)되면 즉시 상향·중단 보고한다. 하향 조건은 없다.
- **설계 산출물 힌트**: 신규 파서(`lib/style-request/`)·인라인 미리보기(`lib/preview/inline-style.ts`)·embed 내부 메시지 3종(`INLINE_STYLE_PREVIEW_SET/CLEAR/RESULT`)·`EditPanel`/`StyleRequestInput` 선택적 props·확정 `updateDraft({ edits })`.

## 2. 실행 순서 (Steps)

각 Step은 원자적으로 구현·검증 가능하며 실패 시 해당 Step 변경분만 되돌린다. 공통 롤백은 변경 파일 대상 `git checkout`(신규 파일은 삭제)이며 영속 데이터·스키마 마이그레이션은 없다.

1. **Step 1 — 자연어 규칙 파서·사전 모듈 (T-01)**
   - 대상: `packages/embed/lib/style-request/dictionary.ts`, `parse-style-request.ts`, 동명 `*.test.ts`(신규).
   - 내용: D-03 허용 속성 화이트리스트, 한글/영문 속성·색상·단위 사전, 최상위 쉼표·줄바꿈 분리(괄호 내부 쉼표 보존), 명시적 값 파싱, 실패 사유 분류(`unsupported-property`/`unresolved-value`/`relative-or-ambiguous`/`invalid-value`/`safety-rejected`)와 `deferredToAgent` 플래그. 각 선언은 `validateSafePreviewDeclaration`(`css-safety.ts:122-130`)을 통과한 것만 declarations로 방출. `as const` 유니언·named export·`kebab-case.ts`.
   - 검증: 파서 단위 테스트로 AC-01~AC-03, AC-08의 파싱 부분 확인. `pnpm --filter @csspicker/embed test`(신규 테스트).
   - 롤백: 신규 디렉터리·파일 삭제.
2. **Step 2 — embed 내부 메시지 계약 (T-02, T-03 선행)**
   - 대상: `packages/embed/lib/messages/types.ts`, `lib/messages/schemas.ts`, `lib/messages/background-router.ts`, 관련 테스트.
   - 내용: `INLINE_STYLE_PREVIEW_SET`·`CLEAR`·`RESULT` 상수·페이로드 타입과 수동 파서 추가. `TO_CONTENT_TYPES`/`TO_SIDEPANEL_TYPES`(필요 시 탭 ID 보강) 등록. `packages/shared`는 무변경.
   - 검증: 메시지 스키마 단위 테스트·라우터 화이트리스트 테스트(AC-10), `pnpm --filter @csspicker/embed typecheck`.
   - 롤백: 메시지 타입·스키마·라우터 변경분 revert.
3. **Step 3 — StyleRequestInput·EditPanel 적용 UX (T-02)**
   - 대상: `packages/embed/components/StyleRequestInput.tsx`, `EditPanel.tsx`, `StyleRequestInput.test.tsx`(신규), `EditPanel.test.tsx`(추가 케이스).
   - 내용: `StyleRequestInput` 선택적 props(`onPreviewApply`/`onPreviewCancel`/`onPreviewConfirm`/`previewState`) 추가. 수정자 없는 Enter(`isComposing === false`) 트리거·Shift+Enter 줄바꿈 유지, "미리보기 적용/취소/확정" 버튼(`type="button"`), `aria-live="polite"` 실패·결과 표시. 기존 `onChange({ styleRequest })` 계약·`EditPanel`의 `selectSendBlockReason`·전송 버튼·체크박스 동작 무변경. `EditPanel`에서 props를 하위 컴포넌트로 전달.
   - 검증: 컴포넌트 테스트로 AC-04, AC-08 UI 부분 확인. 기존 `EditPanel.test.tsx`(`142-170` 포함) 통과.
   - 롤백: 두 컴포넌트·테스트 변경 revert.
4. **Step 4 — 인라인 미리보기 코어·스냅샷·복원 (T-03)**
   - 대상: `packages/embed/lib/preview/inline-style.ts`, `inline-style.test.ts`(신규).
   - 내용: 단일 대상 해석(`documentTarget.selector` 유일 매칭 우선 → `resolveTargetElements` 1개 요구, 0개 `detached`/2개 이상 `ambiguous`), 방어적 안전 검증 재수행, `style.setProperty(property, value, 'important')`, 속성별 원래 값·priority·`hadStyleAttribute` 스냅샷, 취소·교체·해제 시 복원(빈 `style` 속성 제거), 문서당 활성 1건 정책. 기존 `engine.ts`/`controller.ts`/`rule.ts`는 수정하지 않음.
   - 검증: happy-dom 단위 테스트로 AC-05~AC-07, detached/ambiguous/unsupported-target/연속 적용 확인.
   - 롤백: 신규 모듈·테스트 파일 삭제.
5. **Step 5 — content 핸들러·생명주기 정리 (T-03)**
   - 대상: `packages/embed/lib/messages/install-content.ts` 및 테스트.
   - 내용: top frame에서 `INLINE_STYLE_PREVIEW_SET/CLEAR` 처리, 결과 `INLINE_STYLE_PREVIEW_RESULT` 회신. `PREVIEW_CLEAR`(`530-547`) 처리 경로에 인라인 전체 해제 연결. 탭 네비게이션(`background-router.ts:396-414`)·`item/remove`·`draft/resetTab`·전송·선택 변경·언마운트 정리 트리거 연동. 스크립트 embed 공유 document(`embed/session.ts:70-80`) 경로에서도 동일 동작.
   - 검증: content 핸들러 테스트로 AC-07, AC-10 검증.
   - 롤백: content 핸들러 변경분 revert.
6. **Step 6 — EditPanel·InspectorPanel·스토어 확정 연동 (T-04)**
   - 대상: `packages/embed/embed/InspectorPanel.tsx`, `packages/embed/lib/edit-store/`(`effects.ts`/`provider.tsx`/`store-context.ts` 중 최소 범위) 및 테스트.
   - 내용: 미리보기 적용/취소 콜백이 content로 메시지를 보내도록 연결(확장 SidePanel·스크립트 embed 공통 경로). 확정 시 선택적 `store.updateDraft(selectedDraft.changeId, { edits: mergedEdits })`로 선언 병합 → `reducer.ts:34-46`의 `collectChanges` → `draft/update` 부수효과(`effects.ts:152-165`)의 기존 `<style>` 프리뷰 인계. 확정 후 인라인 스냅샷 복원. `styleRequest`·`note`·`rawCss`·`pseudoState` 보존, 새 큐 아이템 중복 생성·`'item/add'` 추가 금지, 기존 전송 버튼 동작 무변경.
   - 검증: 스토어·컴포넌트 통합 테스트로 AC-09 확인. `EditPanel.test.tsx:142-170`(styleRequest 단독 전송) 및 `effects.ts:72-76` 동작 회귀 없음 확인.
   - 롤백: InspectorPanel·스토어 변경분 revert(Step 1~5 독립 유지 가능).
7. **Step 7 — 엣지 케이스·회귀 테스트 보강 (T-05)**
   - 대상: 신규·기존 테스트 파일(`lib/style-request/*.test.ts`, `lib/preview/inline-style.test.ts`, `components/*.test.tsx`, `lib/messages/*.test.ts`, `lib/edit-store/*.test.ts`).
   - 내용: spec §7의 예외(빈 입력, 전체 실패, 부분 성공, 괄호 내부 쉼표, 상대·모호 위임, `!important`/위험 구문, detached/ambiguous, 선택 변경·언마운트·탭 네비게이션 복원, 원래 style 속성 부재, baseline 동일값 확정, rawCss 공존, previewEnabled 해제) 회귀 테스트 추가. 기존 preview engine·controller 테스트 회귀 확인.
   - 검증: `pnpm --filter @csspicker/embed test`, `pnpm --filter @csspicker/embed typecheck`.
   - 롤백: 테스트 변경분 revert.
8. **Step 8 — Tier 3 전체 검증·브라우저 검증 (T-05)**
   - 대상: 소스 변경 없음(검증 전용).
   - 내용: `pnpm --filter @csspicker/embed test`·`pnpm --filter @csspicker/embed typecheck`·`pnpm --filter @csspicker/embed build`, Tier 3에 따라 루트 `pnpm test`·`pnpm typecheck`·`pnpm lint`·`pnpm build` 실행(인프라 제약 시 사유 기록). 브라우저 검증은 우선순위 `ego-browser` → `Aside MCP` → 프로젝트 E2E(Playwright)로 수행하고 콘솔 에러 0건, 자연어 적용→시각 반영→취소 원복→확정 큐 등록을 확인.
   - 검증: 위 명령 Exit 0 및 브라우저 결과 기록. 실패 시 최대 3회 수정 루프(규칙 5).
   - 롤백: 원인 결함 Step으로 회귀·수정 후 재검증.
9. **Step 9 — 정합성 게이트 2-pass 검증·완료 보고 (T-05)**
   - 대상: 판정·리포트(코드 수정 없음, 결함 발견 시 수정 루프).
   - 내용: `zAgent-conformance-reviewer`를 `필수(하드)` 2-pass로 실행(spec/plan 요구·컨벤션 대조, 2차는 반증 전용). `PASS`/비차단 `PASS_WITH_NOTES` 확인. `intent.md` 본문·상태 무변경, `packages/shared` diff 0건, UTF-8 No BOM·순수 LF 확인.
   - 검증: 정합성 리포트 및 완료 조건 4필드 기록.
   - 롤백: `FAIL` 시 수정 요청 루프(합산 상한 3회).

## 3. Intent 태스크 매핑

| Intent 태스크 | 내용(intent.md 원문 유지) | 대응 Step | 완료 판정 기준 |
| :--- | :--- | :--- | :--- |
| T-01 [P1] | 한글 키워드→CSS 속성 사전·값/패턴 파서 모듈 및 단위 테스트 | Step 1 | 파서 단위 테스트 통과, D-03 속성·값·실패 분류·안전 검증 구현 |
| T-02 [P1] | EditPanel 스타일 요청 입력란 엔터/미리보기 버튼 적용 UX 및 다중 속성·실패 항목 표시 연동 | Step 2, Step 3 | Enter/버튼/IME/Shift+Enter·실패 `aria-live` 표시 컴포넌트 테스트 통과 |
| T-03 [P1] | 선택 요소 1개 인라인 스타일 DOM 미리보기 적용·원래 스타일 스냅샷 복원 구현 | Step 2, Step 4, Step 5 | apply/clear·스냅샷 복원·생명주기·target 단일성 테스트 통과 |
| T-04 [P1] | 확정 시 기존 편집 큐 변경 아이템 등록 연동 및 회귀 방지 | Step 6 | `updateDraft({ edits })`→`changes` 재계산·기존 `<style>` 프리뷰 인계·기존 테스트 회귀 0건 |
| T-05 [P2] | embed 패키지 단위 테스트·타입체크 검증 | Step 7, Step 8, Step 9 | embed test/typecheck/build·루트 검증·브라우저 검증·정합성 2-pass 통과 |

- **의존 관계**: T-02 UI는 T-01 파서와 T-03 메시지 계약에 의존한다(Step 2 선행). T-04는 T-01·T-03 이후. T-05는 전체 완료 후.
- **인계 원칙**: 구현 순서는 intent 인계 지시(파서·사전 → EditPanel 입력/적용 UI → DOM 인라인 미리보기 적용·스냅샷 복원 → 확정 편집 큐 등록 → 단위 테스트)를 따르되, UI·content 간 계약인 메시지 타입을 Step 2에서 선행 정의한다.

## 4. 검증 계획 (DoD)

- **게이트 근거(필수)**: `게이트: 필수(하드) / 근거: ① Tier 3 (다중 모듈 신규 파서·DOM 인라인 미리보기 신규 경로·편집 큐 연동 및 F-E 브라우저 검증 필요) / 방식: 2-pass`
- **Tier 3 완료 조건 (Definition of Done)**
  - 전체 빌드·정적 분석·테스트 통과:
    - `pnpm --filter @csspicker/embed test` (Exit 0)
    - `pnpm --filter @csspicker/embed typecheck` (Exit 0)
    - `pnpm --filter @csspicker/embed build` (Exit 0)
    - 루트 `pnpm test` · `pnpm typecheck` · `pnpm lint` · `pnpm build` (Tier 3 전체 검증; 실행 불가 인프라 제약은 사유 기록 후 조기 종료 예외)
  - 브라우저 검증(우선순위 `ego-browser` → `Aside MCP` → 프로젝트 E2E(Playwright)): 콘솔 에러 0건, 정상 렌더링, 자연어 입력("배경색 토마토, 모서리 8px") → 엔터/버튼 → 선택 요소 1개 인라인 적용 시각 확인 → 취소 시 원래 스타일 복원 → 확정 시 큐 `changes` 등록·기존 `<style id="__csspicker_preview__">` 프리뷰 인계 확인. 도구 3종 모두 불가 시 미수행 사유 보고.
  - 단위·통합 테스트: AC-01~AC-11 전 항목 대응 케이스 존재·통과. 기존 `EditPanel.test.tsx:142-170`(styleRequest 단독 전송)·preview 엔진/컨트롤러·effects 테스트 회귀 0건.
  - 계약·범위 확인: `packages/shared/**` diff 0건, `intent.md` 본문·상태 무변경, `'item/add'` 액션 미추가, `packages/embed` Node 내장 모듈 import 0건, 신규 외부 의존성 0건.
  - 정합성 게이트: `zAgent-conformance-reviewer` 상시 2-pass(1차 순방향 → 2차 반증 전용·1차 리포트 입력 배제), `PASS` 또는 비차단 근거 1줄이 있는 `PASS_WITH_NOTES`만 완료 인정.
  - 인코딩: 모든 변경 파일 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행·2-space.
- **롤백 검증**: 변경 파일 `git checkout`/신규 파일 삭제 후 기존 테스트·빌드 재통과 확인. 영속 마이그레이션 없음.

## 5. 리스크 · 파급

| 리스크 | 파급 범위 | 완화·대응 |
| :--- | :--- | :--- |
| R-01 한글 자연어 모호성·사전 누락 | 파서·UX·에이전트 위임 경계 | D-03 명시 속성/값만 해석, "가운데 정렬" 단독·상대·모호 표현은 `relative-or-ambiguous`로 위임(D-08). 경계 테스트 고정 |
| R-02 DOM 인라인 직접 조작이 페이지·기존 프리뷰와 충돌 | 선택 요소 1개 스타일, `<style>` 프리뷰 엔진 | 속성 단위 스냅샷·priority 보존 복원, 문서당 활성 1건, 기존 engine/controller/rule 무변경, `PREVIEW_CLEAR`·탭 네비게이션 정리 연동 |
| R-03 확장 SidePanel·스크립트 embed 경로 차이 | 메시지 라우팅·content 핸들러·UX | `Selection`은 DOM 참조 없음(`draft-from-context.ts:15-24`) → embed 내부 메시지로 통일, `background-router` 등록, 공유 `document` 모드(`embed/session.ts:70-80`) 테스트 병행 |
| R-04 공유 계약 변경 유혹·계약 드리프트 | `packages/shared`, 데몬·MCP 연쇄 | `DraftPatch.edits`·embed 내부 메시지만 사용. `packages/shared` diff 0건 검증, 변경 필요 시 `INT-20261204-014556` spec §6 선행 없이 진행 금지 |
| R-05 `styleRequest` 원문 유지로 에이전트 중복 해석 가능 | 전송 프롬프트·확정 흐름 | 기존 `styleRequest` 전달·단독 전송 동작 보존(D-02·D-08)을 우선, 실패·모호 항목의 위임 목적 유지. 후속 개선은 별도 intent |
| R-06 확정 시 기존 `edits`·`rawCss`·baseline 충돌 | 편집 큐 `changes`·`sendPreviewSet` | `edits` 병합만 수행, 기존 `collectChanges`·`effects.ts:72-76`·`sendPreviewSet` 무변경, rawCss 공존·동일값 확정 테스트 |
| R-07 참조 라인 드리프트(intent 2건) | 문서 정합성 | intent.md 무변경 유지, spec §3·§9.4에 검증된 실제 라인 기록(`EditPanel.tsx:236-244`/`245-253`/`74`, `effects.ts:195-211`/`213-234`) |
| R-08 브라우저 검증 도구 미가용 | Tier 3 DoD | `ego-browser` → `Aside MCP` → Playwright 순 폴백, 3종 불가 시 미수행 사유 보고 후 후속 재검증 |
| R-09 `previewEnabled` 해제·미확정 전송 시 사용자 기대 차이 | UX 일관성 | 인라인 미리보기는 명시적 요청으로 독립 동작, 확정 후 `<style>` 프리뷰는 기존 체크박스 따름, 미확정 전송은 인라인만 복원·암묵 등록 없음(테스트·문서화) |

- **기존 시스템 파급**: 기존 `styleRequest` 저장·프롬프트·전송 경로, `<style id="__csspicker_preview__">` 프리뷰 엔진, 편집 큐 reducer/effects/selectors의 계약 변경 없음. 신규 메시지 타입 3종과 신규 모듈·컴포넌트 선택적 props만 추가된다.
- **범위 밖·전제 반영**: 위치/정렬 레이아웃(`top`/`left`/`transform`, flex, 요소 가운데 정렬), hover/포커스, `transition`, `@media`, 클래스 인스턴스 일괄, LLM 에이전트 DOM 조작, 상대·모호 표현 로컬 규칙은 구현·테스트 대상에서 제외한다. 전제: EditPanel에서 대상 요소가 이미 선택되어 `selectedDraft`가 존재한다.
- **환경·재현**: Linux/WSL, pnpm 모노레포, `packages/embed/package.json:9` `"test": "vitest run"`, `packages/embed/package.json:8` `"typecheck": "tsc --noEmit"`, `packages/embed/package.json:7` `"build": "node scripts/build-embed.mjs"`. 테스트 환경 `happy-dom`(`vitest.config.ts:13-20`).
- **인계·후속**: 구현 착수는 사용자 명시 지시 후. 미해결 질문 0건(§10 `- 없음`).

## 6. 실행 흐름

```mermaid
flowchart TD
  A["EditPanel 자연어 입력<br/>(StyleRequestInput, D-02)"] --> B{"트리거: 수정자 없는 Enter<br/>또는 미리보기 버튼 (D-05)"}
  B -- "Shift+Enter / IME 조합 중" --> A
  B -- "적용" --> C["로컬 규칙 파서<br/>최상위 쉼표·줄바꿈 분리 (D-06)"]
  C --> D{"항목별 해석"}
  D -- "명시적 속성·값" --> E["validateSafePreviewDeclaration 검증"]
  D -- "미해석·상대·모호 (D-08)" --> F["실패/위임 목록 표시<br/>styleRequest 원문 유지"]
  E -- "실패" --> F
  E -- "통과" --> G["INLINE_STYLE_PREVIEW_SET<br/>embed 내부 메시지"]
  G --> H{"대상 요소 1개 해석 (D-04)"}
  H -- "0개 detached / 2개+ ambiguous" --> I["적용 안 함<br/>결과·실패 표시"]
  H -- "1개" --> J["기존 활성 미리보기 복원 후<br/>원래 인라인 스냅샷 캡처"]
  J --> K["element.style.setProperty(..., 'important')<br/>단일 요소 인라인 미리보기"]
  K --> L{"사용자 후속 동작"}
  L -- "취소 버튼" --> M["스냅샷 복원<br/>원래 값·priority / style 속성 제거"]
  L -- "재적용" --> C
  L -- "선택 변경·언마운트·item/remove·<br/>resetTab·PREVIEW_CLEAR·탭 이동" --> M
  L -- "확정 (D-07)" --> N["store.updateDraft(selectedDraft.changeId, { edits })"]
  N --> O["reducer collectChanges → changes 재계산"]
  O --> P["스냅샷 복원 후 기존 sendPreviewSet<br/>style#__csspicker_preview__ 엔진 인계"]
  F --> Q["기존 전송 경로로<br/>styleRequest 에이전트 전달"]
  K -. "시각 피드백" .-> R["사용자 시각 확인"]
```
