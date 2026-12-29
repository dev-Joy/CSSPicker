# Plan: Chrome 내장 AI(Prompt API) 기반 스타일 요청 해석 전환 및 자연어 규칙 파서 정리
- Intent: [INT-20261229-215442](intent.md) | Tier: 3 | 작성일: 2026-12-29
- Intent updated_at: 2026-12-29T22:43:00+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **판정 등급**: **Tier 3 (Strict)**
- **산정 근거**:
  1. **다중 패키지 구조적 변경**: 모노레포 4개 패키지(`packages/shared`, `packages/daemon`, `packages/embed`, `packages/cli`)와 `e2e/` 및 공유 계약 SSOT 문서(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`)에 동시 파급된다.
  2. **공개 계약 변경 및 브레이킹 체인지**: `packages/shared`에서 `unparsed-log` 상수·Zod 스키마·타입을 제거하고, `packages/daemon`에서 `/style-previews/unparsed` 4개 HTTP 라우트와 로컬 스토어를 제거한다(`AGENTS.md §4.2` 공유 계약 선행 갱신 및 실행 규칙 4 사전 승인 대상).
  3. **신규 브라우저 AI 통합 + 대규모 모듈 삭제**: `window.LanguageModel` 온디바이스 추론·세션 수명주기·상태별 온보딩 UI를 신규 도입하면서 `packages/embed/lib/style-request/` 기존 20개 프로덕션 모듈(12,040줄) 중 자연어 규칙 파서·부가 모듈을 대거 정리하므로 전체 빌드·정적 분석·단위/통합 테스트·F-E Playwright 브라우저 검증이 필수다.

## 2. 실행 순서 (Steps)
> 착수 전 조건: Spec/Plan Gate 통과 확인 및 실행 규칙 4 사전 승인(`packages/shared` 계약 제거 + `unparsed-log` 브레이킹 체인지) 확보 후 `AGENTS.md §4.2` 순서대로 진행한다.

### Step 1. 공유 계약 SSOT 선행 갱신 (`AGENTS.md §4.2`)
- **대상 파일**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` (`:591,673-676,851-856`)
- **작업 내용**: §6.1.16의 `unparsed-requests.json` 상수·스키마 블록과 §6.4.4의 `GET/PUT/POST/DELETE /style-previews/unparsed` 4행 및 CLI 프록시 서술 내 `unparsed` 관련 표현을 폐기·제거(단, `POST /style-previews/generate`·`GET /style-previews/config` 및 루프백 근거 검증 규칙은 유지).
- **검증**: 문서 내 `unparsed` 잔여 계약 표기 부재 확인 및 마크다운 표 구조 점검.
- **롤백**: `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`

### Step 2. `packages/shared` 계약 정리 (`unparsed-log` 제거)
- **대상 파일**:
  - `packages/shared/src/constants.ts:76-90` (`UNPARSED_REQUESTS_FILE_NAME`, `MAX_UNPARSED_REQUESTS`, `MAX_UNPARSED_REQUESTS_PER_POST` 제거)
  - `packages/shared/src/schemas/style-preview.ts:115-145,158-160` (`UNPARSED_REQUEST_REASONS`, `UnparsedRequestInputSchema`, `PostUnparsedRequestsSchema`, `PutUnparsedRequestsSchema`, `UnparsedRequestsStateSchema` 및 파생 타입 제거; `StylePreviewPatchSchema` `:43`·`StylePreviewContextSchema` `:65` 유지)
  - `packages/shared/src/index.ts:45-46,72,425-452` (해당 export 제거)
  - 관련 `packages/shared` 단위 테스트 정비
- **검증**: `pnpm --filter @csspicker/shared test && pnpm --filter @csspicker/shared typecheck && node scripts/verify-invariants.mjs`
- **롤백**: `git checkout -- packages/shared`

### Step 3. `packages/daemon` `unparsed-log` 제거 (외부 LLM 폴백 유지)
- **대상 파일**:
  - 삭제: `packages/daemon/src/style-preview/unparsed-log-store.ts` 및 동반 테스트 파일
  - 수정: `packages/daemon/src/routes/style-previews.ts:36-150` (`/style-previews/unparsed` 4라우트·`unparsedLog` 의존 제거, `POST /style-previews/generate`·`GET /style-previews/config` 유지)
  - 수정: `packages/daemon/src/server.ts:83,316-323,399` (`createUnparsedLogStore` import·생성·주입 제거)
  - 수정: `packages/daemon` 라우트·서버 테스트에서 `unparsed` 케이스 제거 및 `generate`/`config` 회귀 확인
- **검증**: `pnpm --filter @csspicker/daemon test && pnpm --filter @csspicker/daemon typecheck`
- **롤백**: `git checkout -- packages/daemon`

### Step 4. `packages/embed` 비-`style-request` 공용 최소 유틸 분리 보존
- **대상 파일**:
  - 경량 공용 유틸 정리/보존: `INLINE_PREVIEW_PROPERTY_SET`, `isAllowedLocalValue`(`dictionary.ts:5,22,66,93,131,151,155,222`에서 자연어 사전 제거 후 분리), `sanitizeLlmDeclarations`/`withoutLocallyCovered`(`llm-declarations.ts:17,41` 유지), `isTransitionValue`/`mergeTransition`/`RequestState`, `HSL_NUMBERS`/`tokenNameOf`, `viewportLabelOf`/`RequestViewport`, `ConfirmedStructured`/`ConfirmedParent`/`ParsedStyleDeclaration`.
  - import 정합 확인 대상(비-`style-request` 소비자): `packages/embed/lib/preview/inline-style.ts:42-49`, `packages/embed/lib/preview/token-color.ts:1,37,46`, `packages/embed/lib/verify/verify-applied.ts:15,146`, `packages/embed/lib/plain-controls/generate-edit-prompt.ts:10,187`, `packages/embed/lib/messages/types.ts:19-20`, `packages/embed/lib/edit-store/types.ts:34-35`, `packages/embed/lib/edit-store/state-items.ts:3`, `packages/embed/lib/edit-store/confirmed-patch.ts:11-14`.
- **검증**: `pnpm --filter @csspicker/embed typecheck`
- **롤백**: `git checkout -- packages/embed/lib`

### Step 5. `packages/embed` Chrome 내장 AI 어댑터 및 프롬프트·안전 검증 구현
- **대상 파일**:
  - 신규: `packages/embed/lib/style-request/chrome-ai-prompt.ts` (시스템 프롬프트·`STYLE_PREVIEW_PROPERTIES` 60개·`responseConstraint` JSON Schema·`collectPreviewContext` 페이로드 조립 — Zod 스키마 중복 금지)
  - 신규: `packages/embed/lib/style-request/chrome-ai.ts` (`window.LanguageModel` 자체 최소 타입 선언, 4상태 판별 + `downloading` 처리, `ko`→`en`/생략 언어 유연 폴백, 기본 세션 1개 + `clone({ signal })` 단발 추론 + `finally` `destroy()`, `AbortController` 취소, `sanitizeLlmDeclarations` + `parentAllowed`/`childCount` 필터 + `droppedCount` 집계)
  - 신규 단위 테스트: `packages/embed/lib/style-request/chrome-ai.test.ts` (5상태 판별, `happy-dom` `21.0.4` 기본 `undefined` 안전성, `ko` 폴백, 세션 `clone`/`destroy` 수명주기, `AbortError` 취소, 위험 선언 100% 드롭 검증)
- **검증**: `pnpm --filter @csspicker/embed test -- chrome-ai`
- **롤백**: 신규 파일 제거

### Step 6. `packages/embed` CSS 직입력 최소 파서 및 통합 미리보기 훅(`useStyleRequestPreview`) 재편
- **대상 파일**:
  - 개편: `packages/embed/lib/style-request/parse-style-request.ts:88-170,1740` (자연어 규칙 분기 제거 → 순수 `property: value` CSS 직입력 최소 파서 + `safety-rejected` 차단 + `aiText` 분리)
  - 개편: `packages/embed/lib/style-request/use-style-request-preview.ts:90,103,109,149,568,585,588,1236-1253,1325-1336,1404-1485,1816`
    - 3단계 폴백 체인(`Chrome AI` → 키 설정 시 `데몬 외부 LLM` 수동 버튼 → `CSS 직입력 + 에이전트 원문 전달`)
    - `downloadable` 시 자동 `create()` 금지, `available` 시 `STYLE_REQUEST_DEBOUNCE_MS = 700`ms 디바운스 자동 실행 + Enter/버튼 즉시 실행 + `AbortController` 취소
    - `LayoutControls` 연동(`controlsRef`, `answersRef`, `applyLayout`, `choose`, `resetLayout`, `confirm`, `getAnswers`) 유지
    - Chrome AI 온보딩 상태·액션(`availability`, `progress`, `error`, `hidden`, `prepare`, `recheck`, `setHidden`) 노출
  - 수정: `packages/embed/lib/edit-store/daemon-adapter.ts:250-255,304-311,595-635` (`getUnparsed`/`setUnparsedEnabled`/`postUnparsed`/`clearUnparsed` 제거)
  - 단위 테스트 갱신: `parse-style-request.test.ts`, `use-style-request-preview.test.tsx`
- **검증**: `pnpm --filter @csspicker/embed test -- style-request`
- **롤백**: `git checkout -- packages/embed/lib/style-request packages/embed/lib/edit-store/daemon-adapter.ts`

### Step 7. `packages/embed` 온보딩 상태 칩 UI·컴포넌트 갱신 및 자연어·`unparsed-log` 모듈 삭제
- **대상 파일**:
  - 신규: `packages/embed/components/ChromeAiStatusChip.tsx` (+ 단위 테스트) — 입력란 하단 소형 상태 칩, 클릭 펼침 가이드(`no-api` 플래그 2종 원클릭 복사·`downloadable` 1클릭 다운로드/진행률·`unavailable` 사양 체크리스트 `22GB`/`VRAM 4GB`/`RAM 16GB`/`CPU 4코어`·`chrome://on-device-internals` 복사·`다시 확인`·`available` 준비 완료), `"이 브라우저에서 숨김"` `localStorage` 토글(`useClipboardCopy` 재사용).
  - 수정: `packages/embed/components/StyleRequestInput.tsx:34-49,53-79,81-114,379-520` (Chrome AI 상태 칩 배치, Chrome AI vs 외부 LLM 상태 문구 구분, 자동완성/이어받기/정도 선택 제거)
  - 수정: `packages/embed/components/StyleRequestChoices.tsx:30-47,78-162` (`StyleRequestChoices` 레이아웃 되묻기 유지, `StyleLevelChoices` 제거)
  - 수정: `packages/embed/components/EditPanel.tsx:66-81,216-255,311` (`unparsedLog`·`UnparsedLogSection`·`pick`·`replaceTextRef` 제거, `LayoutControls` 및 Chrome AI 온보딩 연결 유지)
  - 수정: `packages/embed/embed/InspectorPanel.tsx:239-348,1011-1013,1181-1224` (`useUnparsedLog`·`unparsedLog`·`follow-up` 연결 제거, `useLayoutState`·`LayoutControls` 유지)
  - 삭제: `packages/embed/components/UnparsedLogSection.tsx`, `packages/embed/lib/layout/parse-layout.ts`, `packages/embed/lib/layout/parse-layout.test.ts`, 및 `packages/embed/lib/style-request/` 폐기 자연어·부가 모듈(`rewrite-phrase.ts`, `normalize-request.ts`, `parse-common.ts`, `parse-scoped-request.ts`, `style-choice.ts`, `follow-up.ts`, `plan-follow-up.ts`, `suggestions.ts`, `style-request-guides.ts`, `loggable-text.ts`, `replace-textarea-text.ts`, `use-unparsed-log.ts` 및 동반 테스트 파일)
- **검증**: `pnpm --filter @csspicker/embed test && pnpm --filter @csspicker/embed typecheck && pnpm --filter @csspicker/embed build`
- **롤백**: `git checkout -- packages/embed`

### Step 8. `packages/cli` 테스트 및 `e2e/` 정비
- **대상 파일**:
  - 수정: `packages/cli/src/proxy.test.ts:289-303` (`unparsed` 케이스 제거; `packages/cli/src/proxy.ts:136` `/style-previews/` 보호 검증은 `generate`/`config`로 유지 확인)
  - 정리·갱신: `e2e/tests/ui/unparsed-log.spec.ts`, `style-request-autocomplete.spec.ts`, `style-request-follow-up.spec.ts`, `style-request-levels.spec.ts`, `token-name-request.spec.ts` 제거; `style-request.spec.ts`, `style-preview-llm.spec.ts`, `layout-controls.spec.ts`, `state-request.spec.ts` 점검 및 Chrome AI 모킹·온보딩 상태 칩·CSS 직입력·외부 LLM 폴백·`LayoutControls` E2E 검증 추가
- **검증**: `pnpm --filter @csspicker/cli test && pnpm test`
- **롤백**: `git checkout -- packages/cli e2e`

### Step 9. Tier 3 전체 검증 및 정합성 리뷰 준비
- **작업 내용**: 모노레포 전체 타입체크, 전체 단위·통합 테스트, `embed` IIFE 번들 빌드(`SIZE_LIMIT_BYTES = 768 * 1024` 미만 확인), 불변식 검사(`scripts/verify-invariants.mjs`), Playwright 브라우저 검증(콘솔 에러 0건·정상 렌더링), `unparsed`/삭제 모듈 잔여 참조 0건 grep 점검.
- **검증 명령**:
  - `pnpm typecheck`
  - `pnpm test`
  - `pnpm --filter @csspicker/embed build`
  - `node scripts/verify-invariants.mjs`
  - Playwright E2E/브라우저 검증(`e2e/tests/ui/{style-request,style-preview-llm,layout-controls}.spec.ts` 등)
- **롤백**: 결함 발견 시 해당 Step으로 회귀해 최소 수정.

## 3. Intent 태스크 매핑
`intent.md`(`status: active`)에 분해된 `T-01`~`T-05` 태스크와 본 계획 Step 1~9 및 `spec.md` FR/AC 매핑은 아래와 같다.

| Intent 태스크 | 대응 Plan Steps | 대응 Spec FR / AC |
| :--- | :--- | :--- |
| `T-01` [P2] 공유 계약 SSOT 선행 갱신 및 `shared`·`daemon` `unparsed-log` 제거 | Step 1, Step 2, Step 3 | FR-06 / AC-07 |
| `T-02` [P2] `embed` 공용 최소 유틸 분리 및 Chrome 내장 AI 어댑터 구현 | Step 4, Step 5 | FR-01, FR-05 / AC-01, AC-02, AC-06 |
| `T-03` [P2] `embed` CSS 직입력 최소 파서·`useStyleRequestPreview` 3단계 폴백 재편 | Step 6 | FR-02, FR-03, FR-05 / AC-03, AC-04, AC-06 |
| `T-04` [P2] 온보딩 상태 칩 UI 구현 및 자연어 규칙·`unparsed-log` 모듈 제거 | Step 7 | FR-04, FR-06 / AC-05, AC-07 |
| `T-05` [P2] `cli`·`e2e` 정비 및 Tier 3 전체 검증·정합성 리뷰 통과 | Step 8, Step 9 | FR-06 / AC-07, AC-08 |

## 4. 검증 계획 (DoD)
게이트: 필수(하드) / 근거: ① Tier 3 · ② 공개 계약 변경(packages/shared) · ③ 브레이킹 체인지(unparsed-log 제거) / 방식: 2-pass

| 검증 계층 | 실행 명령 / 확인 수단 | 통과 기준 (DoD) |
| :--- | :--- | :--- |
| **정적 분석 · 타입** | `pnpm typecheck` | 전 워크스페이스(`shared`·`daemon`·`embed`·`cli`·`mcp-server`·`vite-plugin`) Exit 0, `erasableSyntaxOnly`·`verbatimModuleSyntax`·`NodeNext` 위반 0건 |
| **불변식 검증** | `node scripts/verify-invariants.mjs` | Exit 0 (`no-duplicate-shared-schema` 포함 전 항목 통과) |
| **단위 · 통합 테스트** | `pnpm test` (`vitest`, `happy-dom` `21.0.4`) | 전 패키지 테스트 100% 통과(AC-01~AC-07 단위 커버리지 포함) |
| **IIFE 번들 빌드** | `pnpm --filter @csspicker/embed build` | `dist/inspector.iife.js` 생성 Exit 0 및 크기 `< SIZE_LIMIT_BYTES (768 * 1024)` |
| **브라우저 검증 (Playwright)** | Playwright MCP 또는 `e2e/tests/ui/` 실행 | 콘솔 에러 0건, 온보딩 상태 칩(4상태·복사·다운로드·숨김)·Chrome AI 모킹 미리보기·외부 LLM 폴백·CSS 직입력·`LayoutControls` 정상 렌더링·동작 |
| **정합성 게이트 (`§A`)** | `zAgent-conformance-reviewer` 2-pass | `PASS` 또는 비차단 근거 기재 `PASS_WITH_NOTES` |
| **인코딩 · 컨벤션** | UTF-8 No BOM · 순수 LF · CR 0건 · `unparsed`/폐기 모듈 잔여 참조 0건 | 위반 0건 |

## 5. 리스크 · 파급
1. **브레이킹 체인지 사전 승인 (실행 규칙 4)**: `packages/shared`의 `unparsed-log` 스키마·상수 및 `packages/daemon`의 `/style-previews/unparsed` 라우트 삭제는 공개 계약 제거이므로 구현 착수 전 사용자 사전 승인을 반드시 확보한다.
2. **비-`style-request` 결합 지점 회귀**: `inline-style.ts`, `token-color.ts`, `verify-applied.ts`, `generate-edit-prompt.ts`, `messages/types.ts`, `edit-store/`가 `style-request/` 내부 유틸·타입을 직접 참조하고 있어 무분별한 삭제 시 광범위 컴파일 오류가 발생한다 → Step 4에서 최소 유틸을 먼저 분리·고정한 뒤 Step 7에서 자연어 모듈을 삭제해 차단한다.
3. **`LayoutControls` 경로 보호**: `packages/embed/lib/layout/parse-layout.ts`만 `style-request/`에 의존하며 나머지 버튼 컨트롤 경로는 비의존이다 → `parse-layout.ts`만 제거하고 `useStyleRequestPreview`의 `controlsRef`/`answersRef`/`applyLayout`/`choose`/`resetLayout`/`confirm`/`getAnswers`와 `StyleRequestChoices`(레이아웃 되묻기) 계약을 유지한다.
4. **타 `active` intent(`INT-20261225-003526-oversized-files-split`) 연관**: `parse-style-request.ts`(2,030줄)·`use-style-request-preview.ts`(1,839줄)가 본 작업으로 대폭 축소·재편되므로 파일 크기 과대 문제가 상당 부분 해소된다. 본 작업에서는 해당 타 intent 문서를 수정하지 않고 완료 보고에 참고 사항으로만 남긴다.
5. **실기 Chrome Prompt API 부재 환경 검증 한계**: CI·Linux 헤드리스 Chromium은 Gemini Nano 모델이 없어 `window.LanguageModel`이 `undefined`이거나 `unavailable`이다 → 단위 테스트(`happy-dom` `21.0.4`) 및 Playwright E2E에서 `window.LanguageModel`을 정교하게 모킹해 5상태·`downloadprogress`·`clone()`/`destroy()`·`AbortController`·언어 폴백·안전 필터를 전수 자동 검증하고, 실제 Chrome Canary/데스크톱 실기 확인 항목은 완료 후 수동 테스트 체크리스트 대상으로 안내한다.

## 6. 실행 흐름
```mermaid
flowchart TD
    S0["Gate 확인 및 사전 승인 (Spec/Plan Gate + 실행 규칙 4)"] --> S1["Step 1: 공유 계약 SSOT §6 선행 갱신"]
    S1 --> S2["Step 2: packages/shared unparsed-log 제거"]
    S2 --> S3["Step 3: packages/daemon unparsed-log 제거 (외부 LLM 유지)"]
    S3 --> S4["Step 4: packages/embed 공용 최소 유틸 분리 보존"]
    S4 --> S5["Step 5: Chrome 내장 AI 어댑터 및 프롬프트 구현"]
    S5 --> S6["Step 6: CSS 직입력 최소 파서 및 useStyleRequestPreview 재편"]
    S6 --> S7["Step 7: ChromeAiStatusChip UI 구현 및 자연어·unparsed 모듈 삭제"]
    S7 --> S8["Step 8: packages/cli 테스트 및 e2e 정비"]
    S8 --> S9["Step 9: Tier 3 전체 검증 (typecheck · test · build · invariants · Playwright)"]
    S9 --> R1["정합성 게이트 필수(하드) 2-pass 리뷰"]
    R1 --> D1["완료 보고 및 active 유지 (done 전이는 사용자 확인 후)"]
```
