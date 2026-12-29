# Spec: Chrome 내장 AI(Prompt API) 기반 스타일 요청 해석 전환 및 자연어 규칙 파서 정리
- Intent: [INT-20261229-215442](intent.md) | Status: active | 작성일: 2026-12-29
- Intent updated_at: 2026-12-29T22:43:00+09:00

## 1. 개요
- **배경 및 문제**: `packages/embed/lib/style-request/`에 20개 프로덕션 모듈(총 12,040줄, `parse-style-request.ts` 2,030줄·`use-style-request-preview.ts` 1,839줄 포함) 규모의 자연어 규칙 사전·정규식 파서가 누적되어 표현 확장 한계와 유지보수 비용이 크다. 로컬 규칙으로 해석하지 못한 표현은 API 키가 필요한 외부 데몬 LLM(`Anthropic`/`Google`/`OpenAI`)에 의존해야 해 진입 장벽이 있다.
- **목표**: 브라우저 내장 `window.LanguageModel`(온디바이스 Gemini Nano / Prompt API)을 주력 스타일 요청 해석기로 도입해 API 키 없이 한국어·영어 요청을 `StylePreviewPatch`(`self`/`parent`/`children`)로 변환·즉시 미리보기하고, 상태별 웹 패널 온보딩을 제공한다. 동시에 기존 자연어 규칙 파서·부가 모듈과 `unparsed-log` 계약을 1차에서 즉시 정리하고, 폴백 체인(`Chrome 내장 AI` → 키 설정 시 `기존 데몬 외부 LLM` → `CSS 직입력 최소 파서 + 에이전트 원문 전달`)과 `LayoutControls` 레이아웃 버튼 컨트롤을 유지한다.
- **원 요구 출처**: 대화 요청 + 사전 `z_skill_grill_me` 8건 확정(`D-01`~`D-08`, 미해결 질문 0건). 본 명세와 [plan.md](plan.md)는 Spec/Plan Gate 개방 및 실행 규칙 4 사전 승인 확인 후 `z_skill_intent_run`(Tier 3, `§A` `필수(하드)` 2-pass)의 단일 입력 기준이 된다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
1. **Chrome 내장 AI(`window.LanguageModel`) 어댑터**: 자체 최소 타입 선언(외부 `@types` 미설치), 4상태 판별(`no-api`·`unavailable`·`downloadable`/`downloading`·`available`), 기본 세션 1개 + `clone()` 단발 추론 후 `destroy()`, 출력 `en`(CSS JSON)·입력 `ko` 유연 폴백, `responseConstraint` JSON Schema, `AbortController` 취소, `sanitizeLlmDeclarations` + `validateStylePreviewDeclaration` 안전 검증.
2. **3단계 폴백 체인**: `Chrome 내장 AI` → 키 설정 시 `기존 데몬 외부 LLM`(`POST /style-previews/generate`·`GET /style-previews/config`) → `CSS 직입력 최소 파서 + 에이전트 원문 전달`.
3. **실행 트리거**: `downloadable` 시 1회 준비 버튼(User Gesture) + `downloadprogress` 진행률 표시, `available` 후 `STYLE_REQUEST_DEBOUNCE_MS = 700`ms 디바운스 자동 실행 + Enter/버튼 즉시 실행.
4. **웹 패널 온보딩 UI**: 입력란 하단 소형 상태 칩 1개 → 클릭 시 상태별 가이드/다운로드 패널 펼침(`API 없음` 플래그 주소 원클릭 복사, `downloadable` 1클릭 다운로드·진행률, `unavailable` 하드웨어 사양 체크리스트·`chrome://on-device-internals` 복사·다시 확인) + "이 브라우저에서 숨김" 토글.
5. **CSS 직입력 최소 파서 및 의존 경계 보존**: 순수 `property: value` CSS 직입력 최소 파서 유지, `LayoutControls` 버튼 UI 및 `lib/layout/` 버튼 경로 유지, 비-`style-request` 모듈이 참조하는 최소 유틸·타입 분리 보존.
6. **자연어 규칙 파서·부가 모듈 및 `unparsed-log` 전역 제거**: 공유 계약 SSOT(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6) 선행 갱신 → `packages/shared` → `packages/daemon` → `packages/embed` → `packages/cli` 테스트 → `e2e/` 정비.

### Out-of-scope
- 기존 `LayoutControls` 버튼 UI 및 `packages/embed/lib/layout/{layout-intent,layout-target,resolve-layout,resolve-self-layout,use-layout-state}.ts` 기능 제거·재설계(자연어 배치 문장 파서 `parse-layout.ts`만 제거).
- 기존 데몬 외부 LLM 경로(`POST /style-previews/generate`, `GET /style-previews/config`, `cli llm set`) 제거(Chrome AI 불가 환경의 2차 폴백으로 유지).
- 현재 `active` 상태인 `INT-20261225-003526-oversized-files-split`의 상태·문서 변경(본 작업으로 `parse-style-request.ts`/`use-style-request-preview.ts` 규모가 축소·재편되는 점만 참고).
- 멀티턴 이어받기(`follow-up`), CSS 변수 자연어 매칭(`token-names` 자연어 파싱), 클라우드 DevTools AI 연동, CLI 전용 Chrome 실행기(`chrome --enable-features=...`) 추가.
- 외부 `@types` 패키지(Chrome AI 타입 패키지 등) 신규 설치.

## 3. 영향 시스템 · 모듈 · 데이터
| 영역 | 대상 경로 (실존 `경로:라인`) | 변경 유형 | 역할 및 변경 요지 |
| :--- | :--- | :--- | :--- |
| **공유 계약 SSOT** | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.16·§6.4.4 | 수정(선행) | §6.1.16 `unparsed-requests.json` 상수·스키마 및 §6.4.4 `/style-previews/unparsed` 4개 엔드포인트 폐기 반영(`AGENTS.md §4.2` 선행 필수) |
| **공유 패키지 (`shared`)** | `packages/shared/src/schemas/style-preview.ts:43,65,115-145,158-160` | 수정 | `StylePreviewPatchSchema`(`:43`)·`StylePreviewContextSchema`(`:65`) 유지, `UNPARSED_REQUEST_REASONS`·`UnparsedRequest*Schema`·타입(`:115-145,158-160`) 제거 |
| **공유 패키지 (`shared`)** | `packages/shared/src/constants.ts:76-90` | 수정 | LLM 미리보기 상수(`:76-84`) 유지, `UNPARSED_REQUESTS_FILE_NAME`·`MAX_UNPARSED_REQUESTS`·`MAX_UNPARSED_REQUESTS_PER_POST`(`:88-90`) 제거 |
| **공유 패키지 (`shared`)** | `packages/shared/src/style-preview-safety.ts:5-68,162-193` | 참조(유지) | `STYLE_PREVIEW_PROPERTIES`(60개) 및 `validateStylePreviewDeclaration` — Chrome AI 출력 안전 검증에 그대로 재사용 |
| **공유 패키지 (`shared`)** | `packages/shared/src/index.ts:45-46,72,87-91,425-452` | 수정 | `unparsed-log` 상수·스키마·타입 re-export 제거 |
| **데몬 (`daemon`)** | `packages/daemon/src/style-preview/unparsed-log-store.ts:18-25,54-138` | 삭제 | `~/.csspicker/unparsed-requests.json` 스토어 및 동반 단위 테스트 삭제 |
| **데몬 (`daemon`)** | `packages/daemon/src/routes/style-previews.ts:36-150` | 수정 | `POST /style-previews/generate`·`GET /style-previews/config` 유지, `GET/PUT/POST/DELETE /style-previews/unparsed` 4라우트 및 `unparsedLog` 의존 제거 |
| **데몬 (`daemon`)** | `packages/daemon/src/server.ts:83,316-323,399` | 수정 | `createUnparsedLogStore` import·생성·라우터 주입 제거 |
| **데몬 (`daemon`)** | `packages/daemon/src/style-preview/prompt.ts:8-51`, `packages/daemon/src/style-preview/provider.ts:37-69`, `packages/daemon/src/style-preview/service.ts:74-82,115-156,165-297` | 참조(유지) | 외부 LLM 2차 폴백 유지; `prompt.ts`·`STYLE_PREVIEW_JSON_SCHEMA`(`provider.ts:44-69`)와 동등한 규약을 Chrome AI 어댑터 프롬프트·`responseConstraint` 기준으로 정렬 |
| **임베드 (`embed` 신규)** | `packages/embed/lib/style-request/chrome-ai.ts` (신규), `packages/embed/lib/style-request/chrome-ai-prompt.ts` (신규) | 신규 | `window.LanguageModel` 자체 최소 타입, 4상태 판별, 기본 세션 1개 + `clone()` 단발 추론·`destroy()`, 언어 폴백, `responseConstraint` JSON Schema, `AbortController` 취소, 안전 검증 |
| **임베드 (`embed` 신규)** | `packages/embed/components/ChromeAiStatusChip.tsx` (신규) | 신규 | 입력란 하단 소형 상태 칩 + 클릭 펼침 상태별 온보딩/다운로드 가이드 + 숨김 토글(`useClipboardCopy` 재사용) |
| **임베드 (`embed` 개편)** | `packages/embed/lib/style-request/parse-style-request.ts:88-170,640,1278,1740` | 축소 개편 | 자연어 규칙 파서(2,030줄) 제거 → 순수 CSS 직입력(`property: value`) 최소 파서 + 미리보기 상태 타입 유지 |
| **임베드 (`embed` 개편)** | `packages/embed/lib/style-request/use-style-request-preview.ts:90,103,109,149,568,585,588,1236-1253,1325-1336,1404-1485,1816` | 축소 개편 | 1,839줄 통합 훅을 Chrome AI 주력 + 데몬 외부 LLM 폴백 + CSS 직입력 + `LayoutControls`(`controlsRef`/`answersRef`/`applyLayout`/`choose`/`resetLayout`/`confirm`/`getAnswers`) 구조로 재편(`STYLE_REQUEST_DEBOUNCE_MS = 700` 유지) |
| **임베드 (`embed` 유지)** | `packages/embed/lib/style-request/collect-preview-context.ts:46`, `packages/embed/lib/style-request/llm-declarations.ts:17,41` | 유지 | 구조·레이아웃 computed style 비민감 컨텍스트 수집(`collectPreviewContext`) 및 선언 안전 검증·로컬 우선 병합(`sanitizeLlmDeclarations`, `withoutLocallyCovered`) |
| **임베드 (`embed` 유틸 분리)** | `packages/embed/lib/style-request/dictionary.ts:5,22,66,93,131,151,155,222` 외 비-`style-request` 의존 지점 | 분리·유지 | 자연어 키워드 사전 제거, 비-`style-request` 모듈(`inline-style.ts:42-49`, `token-color.ts:1,37,46`, `verify-applied.ts:15,146`, `generate-edit-prompt.ts:10,187`, `messages/types.ts:19-20`, `edit-store/types.ts:34-35`, `edit-store/state-items.ts:3`, `edit-store/confirmed-patch.ts:11-14`)이 참조하는 최소 유틸·타입 보존 |
| **임베드 (`embed` 제거)** | `packages/embed/lib/style-request/{rewrite-phrase,normalize-request,parse-common,parse-scoped-request,style-choice,follow-up,plan-follow-up,suggestions,style-request-guides,loggable-text,replace-textarea-text,use-unparsed-log}.ts`, `packages/embed/lib/layout/parse-layout.ts:2-3`, `packages/embed/components/UnparsedLogSection.tsx:1-82` | 삭제 | 자연어 규칙·부가 모듈, 자연어 배치 파서, `unparsed-log` 훅·UI 및 관련 단위 테스트 삭제 |
| **임베드 (`embed` UI)** | `packages/embed/components/StyleRequestInput.tsx:34-49,53-79,81-114,379-520`, `packages/embed/components/StyleRequestChoices.tsx:30-47,78-162`, `packages/embed/components/EditPanel.tsx:66-81,216-255,311`, `packages/embed/embed/InspectorPanel.tsx:239-348,1011-1013,1181-1224`, `packages/embed/lib/edit-store/daemon-adapter.ts:250-255,304-311,595-635` | 수정 | Chrome AI 상태 칩·진행 상태·폴백 안내 통합, `StyleLevelChoices`(`StyleRequestChoices.tsx:78-162`)·자동완성·이어받기·`unparsedLog` 배선 및 `daemon-adapter` unparsed 메서드 제거 |
| **CLI · E2E** | `packages/cli/src/proxy.ts:136`, `packages/cli/src/proxy.test.ts:289-303`, `e2e/tests/ui/*.spec.ts` | 수정·정리 | `proxy.ts:136` `/style-previews/` 보호 로직은 유지, `proxy.test.ts:289-303`의 `unparsed` 케이스 제거, 폐기 기능 E2E 제거 및 Chrome AI(모킹)·외부 LLM 폴백·직입력·온보딩·`LayoutControls` E2E 정비 |
| **빌드·설정** | `packages/embed/scripts/build-embed.mjs:19`, `packages/embed/tsconfig.json:1-12` | 검증 | IIFE 상한 `SIZE_LIMIT_BYTES = 768 * 1024`, `target: "es2023"`, `lib: ["ESNext", "DOM", "DOM.Iterable"]` 준수 검증 |

## 4. 기능 요구사항 (FR-n)
### FR-01: Chrome 내장 AI(`window.LanguageModel`) 어댑터 및 세션 생명주기 (D-01, D-04, D-07)
1. `packages/embed` 내부에 `window.LanguageModel` 자체 최소 타입을 선언한다(외부 `@types` 패키지 미설치, `erasableSyntaxOnly`·`verbatimModuleSyntax` 준수).
2. 가용성 판별 함수는 다음 상태를 반환한다:
   - `no-api`: `typeof globalThis.LanguageModel === 'undefined'` (또는 `window.LanguageModel` 부재·`availability` 함수 미존재).
   - `unavailable`: `LanguageModel.availability(options)`가 `'unavailable'` 반환(또는 호출 시 환경 미지원 오류).
   - `downloadable`: `LanguageModel.availability(options)`가 `'downloadable'`(레거시 `'after-download'` 방어 정규화 포함) 반환.
   - `downloading`: `LanguageModel.availability(options)`가 `'downloading'` 반환 또는 모델 다운로드 진행 중.
   - `available`: `LanguageModel.availability(options)`가 `'available'`(레거시 `'readily'` 방어 정규화 포함) 반환.
3. **세션 관리 (D-07)**:
   - 시스템 프롬프트(`STYLE_PREVIEW_PROPERTIES` 60개·허용 함수·`self`/`parent`/`children` 규칙·JSON 데이터 격리 지시)가 `initialPrompts`로 프리필된 **기본 세션(base session) 1개**만 유지한다.
   - 매 스타일 요청 추론 시 `baseSession.clone({ signal })`으로 격리된 단발 세션을 생성해 `prompt(userPayload, { responseConstraint, signal })`를 1회 실행하고, 성공·실패·취소 여부와 무관하게 `finally`에서 클론 세션 `destroy()`를 호출한다.
   - 요소 전환 간 대화 맥락 오염을 0으로 유지하고, 훅 언마운트·패널 종료·세션 손상 시 기본 세션 `destroy()` 후 참조를 해제한다.
4. **언어 옵션 및 유연 폴백 (D-07)**:
   - 출력은 CSS JSON이므로 `expectedOutputs: [{ type: 'text', languages: ['en'] }]`를 기본으로 한다.
   - 입력은 `expectedInputs: [{ type: 'text', languages: ['ko', 'en'] }]`를 우선 시도하되, `ko` 미지원 빌드에서 `NotSupportedError` 등 옵션 거부 오류 또는 `unavailable`이 반환되면 `expectedInputs: [{ type: 'text', languages: ['en'] }]` 또는 `expectedInputs` 생략으로 1회 폴백 판별·생성을 시도한다.
5. **출력 스키마 및 안전 검증 (D-04)**:
   - `responseConstraint`에 `StylePreviewPatch` JSON Schema(`{ type: 'object', additionalProperties: false, required: ['patches'], properties: { patches: { type: 'array', items: { ... } } } }`, `packages/daemon/src/style-preview/provider.ts:44-69`와 동등 구조)를 전달한다.
   - 컨텍스트는 기존 `collectPreviewContext`(`packages/embed/lib/style-request/collect-preview-context.ts:46`)로 수집한다(화면 텍스트·`id`·`class`·URL·소스 경로 비수집).
   - 모델 출력 JSON을 파싱한 뒤 `target` 중복 제거, `parentAllowed === false`일 때 `parent` 패치 제외, `childCount === 0`일 때 `children` 패치 제외, `MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH`(20) 상한 적용, 모든 선언에 `sanitizeLlmDeclarations` + `validateStylePreviewDeclaration`을 통과시켜 안전한 선언만 반환하고 버려진 선언 수를 `droppedCount`로 집계한다.

### FR-02: 3단계 폴백 체인 오케스트레이션 (D-01, D-02)
1. 스타일 요청 해석 우선순위는 다음 3단계로 고정한다:
   - **1순위 — 순수 CSS 직입력 로컬 최소 파서**: 입력에 유효한 `property: value` 선언이 포함되면 모델 호출 없이 즉시 인라인 미리보기에 적용한다. 입력 전체가 순수 CSS 직입력으로 해석되면 AI를 호출하지 않는다.
   - **2순위 — Chrome 내장 AI (`window.LanguageModel`)**: 로컬 직입력으로 해석되지 않은 자연어 요청이 남았고 Chrome AI 상태가 `available`이면 온디바이스 추론을 실행한다. 로컬 직입력 선언과 Chrome AI 선언이 함께 존재하면 `withoutLocallyCovered`로 로컬 선언을 우선 유지한다.
   - **3순위 — 기존 데몬 외부 LLM (`POST /style-previews/generate`)**: Chrome AI가 `available`이 아니거나(`no-api`/`unavailable`/`downloadable`) 일시 추론 실패(사용자 취소 `AbortError` 제외)한 상태에서 `GET /style-previews/config`가 `configured: true`이면 기존 데몬 외부 LLM 폴백 경로를 제공한다. 단, 외부 LLM은 유료 API 과금 가능성이 있으므로 기존과 동일하게 비용 고지와 명시적 AI 실행 버튼(`onPreviewAi`)을 통해서만 호출한다.
   - **최종 퇴로 — CSS 직입력 + 에이전트 원문 전달**: Chrome AI·외부 LLM 모두 사용 불가이거나 적용 가능한 선언이 0건이면, 로컬 직입력 적용분(있는 경우)만 유지하고 미해석 원문은 확정 시 기존 `styleRequest` 필드로 에이전트에 그대로 전달한다.

### FR-03: 실행 트리거 및 요청 취소 제어 (D-03)
1. `downloadable` 상태에서는 모델 다운로드에 사용자 제스처(User Gesture)가 필수이므로 입력만으로 `LanguageModel.create()`를 자동 호출하지 않는다. 온보딩 상태 칩/가이드의 `[모델 다운로드]`(1회 준비) 버튼 클릭 시에만 `create({ monitor })`를 실행하고 `downloadprogress` 이벤트(`loaded` 0..1)로 진행률을 표시한다.
2. `available` 상태에서 자연어 요청이 입력되면:
   - 입력이 멈춘 뒤 `STYLE_REQUEST_DEBOUNCE_MS = 700`ms 디바운스로 Chrome 내장 AI 추론을 자동 실행한다(IME 조합 중 스케줄링 및 디바운스 재설정 유지).
   - `Enter` 키 입력 또는 미리보기 적용 버튼 클릭 시 디바운스를 즉시 취소하고 Chrome 내장 AI 추론을 즉시 실행한다.
3. 새 입력, 요소(`changeId`) 전환, 미리보기 취소(`cancel`), 확정(`confirm`), 패널 닫힘 시 즉시 진행 중인 `AbortController.abort()`를 호출하고 요청 순번(`requestSeqRef`)을 증가시켜 늦게 도착한 이전 응답을 폐기한다.
4. 직전과 동일한 문장·동일한 요소 상태에서는 불필요한 중복 Chrome AI 호출을 억제한다.

### FR-04: 웹 패널 온보딩 상태 칩 및 상태별 가이드 UI (D-05, D-06)
1. `StyleRequestInput` 입력란 하단에 소형 상태 칩(`ChromeAiStatusChip`) 1개만 표시한다(상시 배너 미노출).
2. 상태 칩 클릭 시 인라인 가이드 패널을 펼치거나 접는다(`aria-expanded` 연동).
3. 상태별 칩 라벨 및 펼침 가이드 내용:
   - **`no-api`**(API 미감지):
     - 안내: Chrome 데스크톱에서 아래 플래그 2개를 활성화한 뒤 Chrome을 재시작해야 함을 안내하고 `chrome://` 주소는 브라우저 보안 제약으로 직접 열 수 없음을 명시한다.
     - 원클릭 복사 버튼 2개(`useClipboardCopy` 재사용): `chrome://flags/#prompt-api-for-gemini-nano`, `chrome://flags/#optimization-guide-on-device-model`.
     - `[다시 확인]` 버튼으로 가용성 재조회.
   - **`downloadable` / `downloading`**:
     - `downloadable`: 1클릭 `[모델 다운로드]` 버튼(클릭 시 User Gesture로 `LanguageModel.create` 실행).
     - `downloading`: `downloadprogress` 기반 진행률(`0%`~`100%`) 및 상태 문구 표시. 완료 시 `available`로 자동 전환하고 기본 세션을 준비한다.
   - **`unavailable`**:
     - 하드웨어 사양 체크리스트 표시: 디스크 여유 공간 `22GB` 이상, GPU VRAM `4GB` 초과 또는 시스템 RAM `16GB` 이상, CPU `4`코어 이상.
     - 진단 페이지 주소 `chrome://on-device-internals` 원클릭 복사 버튼 + `[다시 확인]` 버튼.
   - **`available`**:
     - 준비 완료 상태 칩(예: `Chrome AI 준비됨`) 표시, 펼침 시 온디바이스 로컬 실행 안내 및 상태 재확인 제공.
4. **브라우저별 숨김 토글 (D-06)**:
   - 가이드 내부에 `"이 브라우저에서 숨김"` 토글/버튼을 제공하고 `localStorage`(예: `csspicker.chromeAiOnboardingHidden`)에 저장한다(`localStorage` 접근 불가 시 메모리 상태 폴백).
   - 숨김 활성화 시 하단 상태 칩과 가이드를 감추고, 입력란 보조 액션(예: 소형 재표시 링크/아이콘)으로 언제든 다시 켤 수 있게 한다.

### FR-05: CSS 직입력 최소 파서 및 기존 `LayoutControls`·공용 유틸 보존 (D-08)
1. `packages/embed/lib/style-request/parse-style-request.ts`는 자연어 규칙·사전·정규식 분기를 제거하고 **순수 CSS 직입력(`property: value`, `;` 또는 개행 구분)**만 파싱하는 최소 파서로 축소한다.
2. 최소 파서는 위험 구문(`url()`, `expression()`, `@import`, 제어문자·주석·중괄호 등)을 `safety-rejected`로 차단하고, 유효한 선언(`INLINE_PREVIEW_PROPERTY_SET`·`isAllowedLocalValue`·`validateStylePreviewDeclaration` 기준)만 `declarations`로 반환한다. CSS `property: value` 형식이 아닌 일반 텍스트 구절은 AI 해석 대상(`aiText`) 및 에이전트 원문 전달 대상으로 남긴다.
3. `LayoutControls` 버튼 UI(`packages/embed/components/LayoutControls.tsx`)와 `packages/embed/lib/layout/{layout-intent,layout-target,resolve-layout,resolve-self-layout,use-layout-state}.ts` 및 `useStyleRequestPreview`의 `applyLayout`/`choose`/`resetLayout`/`confirm`/`getAnswers`/`controlsRef`/`answersRef` 연동, 그리고 레이아웃 되묻기 컴포넌트 `StyleRequestChoices`(`packages/embed/components/StyleRequestChoices.tsx:30-47`)를 그대로 유지한다.
4. 비-`style-request` 모듈이 의존하는 최소 유틸·타입을 자연어 사전·규칙과 분리해 보존한다:
   - `INLINE_PREVIEW_PROPERTY_SET`, `isAllowedLocalValue` (`inline-style.ts:42`)
   - `sanitizeLlmDeclarations`, `withoutLocallyCovered` (`llm-declarations.ts:17,41`, `inline-style.ts:43`, `confirmed-patch.ts:11-14`)
   - `isTransitionValue`, `mergeTransition`, `RequestState` (`inline-style.ts:44-48`, `messages/types.ts:20`)
   - `HSL_NUMBERS`, `tokenNameOf` (`inline-style.ts:49`, `token-color.ts:1,37,46`, `verify-applied.ts:15,146`)
   - `viewportLabelOf`, `RequestViewport` (`generate-edit-prompt.ts:10,187`, `messages/types.ts:19`)
   - `ConfirmedStructured`, `ConfirmedParent`, `ParsedStyleDeclaration` (`edit-store/types.ts:34-35`, `edit-store/state-items.ts:3`)

### FR-06: 자연어 규칙 파서·부가 모듈 및 `unparsed-log` 전역 제거 (D-08)
1. **공유 계약 SSOT 선행 갱신 (`AGENTS.md §4.2`)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.16(`:673-676`) 및 §6.4.4(`:851-856`)에서 `unparsed-requests.json` 상수·스키마·`/style-previews/unparsed` 엔드포인트 계약을 제거(폐기 표기)한다.
2. **`packages/shared` 정리**:
   - `constants.ts:88-90` (`UNPARSED_REQUESTS_FILE_NAME`, `MAX_UNPARSED_REQUESTS`, `MAX_UNPARSED_REQUESTS_PER_POST`) 제거.
   - `schemas/style-preview.ts:115-145,158-160` (`UNPARSED_REQUEST_REASONS`, `UnparsedRequestInputSchema`, `PostUnparsedRequestsSchema`, `PutUnparsedRequestsSchema`, `UnparsedRequestsStateSchema` 및 파생 타입) 제거.
   - `index.ts:45-46,72,425-452`에서 해당 심볼 re-export 제거.
3. **`packages/daemon` 정리**:
   - `packages/daemon/src/style-preview/unparsed-log-store.ts` 및 관련 테스트 파일 삭제.
   - `packages/daemon/src/routes/style-previews.ts`에서 `GET/PUT/POST/DELETE /style-previews/unparsed` 4라우트와 `unparsedLog` 의존성 제거(`POST /style-previews/generate`·`GET /style-previews/config` 유지).
   - `packages/daemon/src/server.ts:83,316-323,399`에서 `unparsedLog` 생성·주입 제거.
4. **`packages/embed` 정리**:
   - 자연어 규칙·부가 모듈 삭제: `rewrite-phrase.ts`, `normalize-request.ts`, `parse-common.ts`, `parse-scoped-request.ts`, `style-choice.ts`, `follow-up.ts`, `plan-follow-up.ts`, `suggestions.ts`, `style-request-guides.ts`, `loggable-text.ts`, `replace-textarea-text.ts`, `use-unparsed-log.ts`, `packages/embed/lib/layout/parse-layout.ts`, `packages/embed/components/UnparsedLogSection.tsx`, `StyleRequestChoices.tsx`의 `StyleLevelChoices`(및 동반 단위 테스트).
   - `dictionary.ts`의 자연어 사전 제거(필요 최소 상수/함수만 보존 또는 전용 경량 유틸로 이관).
   - `daemon-adapter.ts:250-255,304-311,595-635`에서 unparsed 4메서드 제거.
   - `EditPanel.tsx:66-81,216-255,311`, `InspectorPanel.tsx:239-348,1011-1013,1181-1224`, `StyleRequestInput.tsx:34-49,379-520`에서 `unparsedLog`, `UnparsedLogSection`, `suggestions`, `follow-up`, `pick` 연결 제거.
5. **`packages/cli` 및 `e2e/` 정리**:
   - `packages/cli/src/proxy.ts:136`의 `/style-previews/` 루프백 근거 검증 로직은 유지하되, `packages/cli/src/proxy.test.ts:289-303`의 `unparsed` 테스트 케이스를 제거한다.
   - `e2e/tests/ui/`의 폐기 기능 전용 테스트(`unparsed-log.spec.ts`, `style-request-autocomplete.spec.ts`, `style-request-follow-up.spec.ts`, `style-request-levels.spec.ts`, `token-name-request.spec.ts`, 구 자연어 파서 전제 케이스)를 제거·갱신하고 Chrome AI·폴백·직입력·온보딩·`LayoutControls` E2E를 검증한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (번들 크기 상한)**: `packages/embed/dist/inspector.iife.js` 번들 크기는 `packages/embed/scripts/build-embed.mjs:19`의 `SIZE_LIMIT_BYTES = 768 * 1024` 미만이어야 하며, 자연어 규칙 파서 제거로 기존 대비 번들 크기가 유의미하게 감소해야 한다.
- **NFR-02 (패키지 의존 방향 및 불변식)**: `AGENTS.md §4.1`~`§4.3`을 준수한다 — `packages/shared` ← `daemon`·`mcp-server`·`embed` 단방향, `shared`는 `zod` 외 런타임 의존 0, `embed`는 Node 내장 모듈 import 0, `erasableSyntaxOnly`·`verbatimModuleSyntax`·`NodeNext`(`.js` 확장자), `scripts/verify-invariants.mjs`(`no-duplicate-shared-schema`) 통과.
- **NFR-03 (프라이버시 및 보안)**:
  - Chrome AI 프롬프트 컨텍스트는 `collectPreviewContext`(`packages/embed/lib/style-request/collect-preview-context.ts:46`)만 사용해 화면 텍스트·`id`·`class`·URL·소스 경로를 절대 포함하지 않는다.
  - Chrome AI 응답 선언은 모두 `validateStylePreviewDeclaration`(`packages/shared/src/style-preview-safety.ts:162-193`) + `sanitizeLlmDeclarations`(`packages/embed/lib/style-request/llm-declarations.ts:17`)를 통과해야 하며, `url()`·`!important`·따옴표·세미콜론·중괄호·허용 외 속성/함수는 100% 차단·드롭한다.
  - 외부 LLM API 키·페어링 토큰·사용자 입력 원문은 로그·stdout에 노출하지 않는다.
- **NFR-04 (메모리 및 리소스 누수 방지)**: Chrome AI 추론 클론 세션은 모든 종료 경로(정상·오류·`AbortError`)에서 `destroy()`를 호출하고, 훅 언마운트 시 기본 세션 `destroy()` 및 진행 중 `AbortController.abort()`를 보장한다.
- **NFR-05 (테스트 환경 호환)**: `packages/embed/tsconfig.json`(`target: "es2023"`, `lib: ["ESNext", "DOM", "DOM.Iterable"]`)과 `vitest` + `happy-dom` `21.0.4`(`window.LanguageModel === undefined` 기본 환경)에서 전역 객체 부재 시 예외 없이 `no-api`로 안전하게 동작해야 한다.
- **NFR-06 (인코딩 및 파일 규약)**: 모든 텍스트 파일은 UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 준수한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 Chrome 내장 AI 최소 타입 선언 (`packages/embed/lib/style-request/chrome-ai.ts`) — [확정]
```typescript
export type ChromeAiAvailability =
  | 'no-api'
  | 'unavailable'
  | 'downloadable'
  | 'downloading'
  | 'available';

export type ChromeAiExpectedIo = {
  readonly type: 'text';
  readonly languages?: readonly string[];
};

export type ChromeAiDownloadProgressEvent = {
  readonly loaded: number; // 0..1
};

export type ChromeAiCreateMonitor = {
  addEventListener(
    type: 'downloadprogress',
    listener: (event: ChromeAiDownloadProgressEvent) => void,
  ): void;
};

export type ChromeAiLanguageModelSession = {
  prompt(
    input: string,
    options?: {
      readonly responseConstraint?: Readonly<Record<string, unknown>>;
      readonly signal?: AbortSignal;
    },
  ): Promise<string>;
  clone(options?: { readonly signal?: AbortSignal }): Promise<ChromeAiLanguageModelSession>;
  destroy(): void;
};

export type ChromeAiLanguageModelCreateOptions = {
  readonly initialPrompts?: readonly { readonly role: 'system' | 'user' | 'assistant'; readonly content: string }[];
  readonly expectedInputs?: readonly ChromeAiExpectedIo[];
  readonly expectedOutputs?: readonly ChromeAiExpectedIo[];
  readonly signal?: AbortSignal;
  readonly monitor?: (monitor: ChromeAiCreateMonitor) => void;
};

export type ChromeAiLanguageModelStatic = {
  availability(options?: Pick<ChromeAiLanguageModelCreateOptions, 'expectedInputs' | 'expectedOutputs'>): Promise<string>;
  create(options?: ChromeAiLanguageModelCreateOptions): Promise<ChromeAiLanguageModelSession>;
};
```
- `enum`·`namespace` 금지(`erasableSyntaxOnly`), 전역 `Window` 인터페이스 확장 대신 런타임 가드 함수(`getLanguageModelApi(globalThis)`)로 안전 접근해 `happy-dom` 및 타 브라우저와 충돌하지 않는다.

### 6.2 Chrome AI `responseConstraint` JSON Schema 및 응답 파싱 계약 — [확정]
- JSON Schema는 `packages/daemon/src/style-preview/provider.ts:44-69`의 `STYLE_PREVIEW_JSON_SCHEMA`와 동등 구조를 사용한다(`target: 'self' | 'parent' | 'children'`, `declarations: Array<{ property: string; value: string }>`).
- **불변식 주의**: `scripts/verify-invariants.mjs`(`no-duplicate-shared-schema`)는 Zod 공유 스키마 중복 정의를 금지한다. Chrome AI는 JSON Schema 일반 객체만 사용하며 Zod 스키마는 `@csspicker/shared`의 `StylePreviewPatchSchema`·`PostStylePreviewGenerateResponseSchema`를 import한다(재정의 금지).
- 수신된 문자열은 `JSON.parse` → `patches` 배열 추출 → `target`별 1건 병합 + `parentAllowed`/`childCount` 제약 검증 + `MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH`(20) 절삭 + `sanitizeLlmDeclarations` 통과분만 `StylePreviewPatch[]`로 확정한다.

### 6.3 스타일 미리보기 상태 계약 (`StyleRequestLlmState` 확장) — [확정]
```typescript
export type StyleRequestAiSource = 'chrome-ai' | 'daemon-llm';

export type StyleRequestLlmState = {
  readonly source: StyleRequestAiSource;
  readonly phase: 'available' | 'generating' | 'applied' | 'failed' | 'not-configured';
  readonly provider?: LlmProviderId | null;
  readonly reason?: StyleRequestLlmFailureReason;
  readonly counts?: InlineStyleLlmResult;
};
```
- `source: 'chrome-ai'`일 때 UI는 온디바이스 Chrome AI 적용/실패 문구를 표시하며 외부 API 과금 문구를 표시하지 않는다.
- `source: 'daemon-llm'`일 때 기존 `Anthropic`/`Google`/`OpenAI` 비용 고지 및 `cli llm set` 안내를 유지한다.

### 6.4 온보딩 상태 칩 컨트롤러 인터페이스 (`ChromeAiOnboardingState`) — [확정]
```typescript
export type ChromeAiOnboardingState = {
  readonly availability: ChromeAiAvailability;
  readonly progress: number | null; // 0..1 (downloading 시)
  readonly error: string | null;
  readonly hidden: boolean;
  readonly prepare: () => Promise<void>; // User Gesture 버튼에서 호출
  readonly recheck: () => Promise<void>; // [다시 확인] 버튼에서 호출
  readonly setHidden: (hidden: boolean) => void;
};
```

### 6.5 제거되는 공유 계약 (Breaking Change — `packages/shared` & `packages/daemon`) — [확정]
- 제거 상수: `UNPARSED_REQUESTS_FILE_NAME`, `MAX_UNPARSED_REQUESTS`, `MAX_UNPARSED_REQUESTS_PER_POST`
- 제거 스키마·타입: `UNPARSED_REQUEST_REASONS`, `UnparsedRequestInputSchema`, `PostUnparsedRequestsSchema`, `PutUnparsedRequestsSchema`, `UnparsedRequestsStateSchema`, `UnparsedRequestReason`, `UnparsedRequestInput`, `UnparsedRequestsState`
- 제거 HTTP 라우트: `GET /style-previews/unparsed`, `PUT /style-previews/unparsed`, `POST /style-previews/unparsed`, `DELETE /style-previews/unparsed`
- 유지 HTTP 라우트: `POST /style-previews/generate`, `GET /style-previews/config`

## 7. 예외 · 엣지 케이스
| ID | 시나리오 | 기대 동작 |
| :--- | :--- | :--- |
| **E-01** | `window.LanguageModel` 미존재(Firefox·Safari·구형 Chrome·플래그 미활성·`happy-dom`) | 예외 없이 `no-api` 반환. 상태 칩에 플래그 2개 원클릭 복사 가이드 제공. 외부 LLM 설정 시 기존 AI 버튼 폴백, 미설정 시 CSS 직입력 + 에이전트 원문 전달 |
| **E-02** | `availability()`가 `ko` 입력 지정 시 `NotSupportedError` 또는 `unavailable` 반환 | `expectedInputs`를 `['en']` 또는 생략으로 1회 완화 재조회·생성. 완화에서도 불가하면 `unavailable` 확정 |
| **E-03** | `downloadable` 상태에서 사용자 클릭 없이 텍스트 입력 | `LanguageModel.create()`를 호출하지 않음(User Gesture 제약 위반 방지). 상태 칩으로 모델 다운로드 유도 |
| **E-04** | 모델 다운로드(`downloadprogress`) 도중 실패(디스크 부족·네트워크 단절·권한 거부) | `downloading`에서 해제하고 오류 메시지 + `[다시 확인]`/`[모델 다운로드]` 재시도 버튼 제공, 상태 고착 방지 |
| **E-05** | Chrome AI 추론 진행 중 사용자가 추가 입력·요소 전환·취소·확정 수행 | `AbortController.abort()` 즉시 호출 + `requestSeqRef` 증가. `AbortError`는 실패 메시지로 표시하지 않고 조용히 폐기, 클론 세션 `destroy()` 보장 |
| **E-06** | Chrome AI가 유효하지 않은 JSON·빈 `patches`·위험 CSS(`url()`, `!important`, 미허용 속성)를 출력 | `JSON.parse` 실패·유효 선언 0건 시 실패 사유 표시 + 외부 LLM 설정 시 폴백 제공 / 미설정 시 원문 에이전트 전달. 위험 선언은 `sanitizeLlmDeclarations`가 100% 드롭하고 `droppedCount` 집계 |
| **E-07** | 기본 세션(`baseSession`)이 Chrome 메모리 회수/크래시로 `clone()` 실패 | 파괴된 기본 세션을 정리(`destroy()` best-effort)한 뒤 1회 재생성 재시도, 재실패 시 오류 상태로 전환 및 폴백 허용 |
| **E-08** | 순수 CSS 직입력(`padding: 16px;`)과 자연어(`그림자 살짝`)가 한 문장에 혼재 | `padding: 16px`은 로컬 최소 파서로 즉시 적용하고, 남은 구절은 AI에 전달하며 병합 시 `withoutLocallyCovered`로 로컬 선언 우선 |
| **E-09** | `localStorage` 접근이 보안 정책(iframe/sandbox)으로 예외 발생 | 숨김 토글 저장 실패를 삼키고 메모리 상태 폴백으로 UI가 깨지지 않게 유지 |
| **E-10** | `parentAllowed === false`(선택 요소가 `html`/`body` 또는 부모 없음) 또는 `childCount === 0`인데 모델이 `parent`/`children` 패치 반환 | 해당 타깃 패치를 적용 전 제거하고 기존 `parentRejected`·제외 카운트로 안내 |
| **E-11** | 기존 사용자 로컬에 `~/.csspicker/unparsed-requests.json` 잔존 | 데몬이 해당 파일을 더 이상 읽거나 쓰지 않으며, 잔존 파일이 데몬 기동·정상 동작을 방해하지 않음 |

## 8. 수용 기준 (AC-n)
- **AC-01 (Chrome AI 상태 판별 및 세션 격리)**: 모킹된 `window.LanguageModel` 환경에서 `no-api`·`unavailable`·`downloadable`·`downloading`·`available` 5개 상태가 정확히 판별되고, `available` 시 기본 세션 1회 생성 후 연속 2회 요청에서 `clone()` 2회 및 각 클론 `destroy()` 2회가 호출되며 언마운트 시 기본 세션 `destroy()`가 호출된다.
- **AC-02 (언어 폴백 및 `responseConstraint` 안전 검증)**: `ko` `expectedInputs`가 거부되는 모킹 빌드에서 `expectedInputs` 완화 폴백으로 세션 생성이 성공한다. 또한 모델이 위험 선언(`url(...)`, `!important`, 미허용 속성)과 정상 선언을 섞어 반환하면 정상 선언만 미리보기 적용되고 위험 선언은 100% 드롭(`droppedCount` 정확 집계)된다.
- **AC-03 (실행 트리거 및 취소)**: `downloadable` 상태에서 입력만으로는 `LanguageModel.create()`가 호출되지 않고 `[모델 다운로드]` 클릭 시에만 호출되어 `downloadprogress` 진행률이 표시된다. `available` 상태에서는 `700`ms 디바운스 자동 실행·`Enter`/버튼 즉시 실행이 동작하며, 진행 중 재입력/요소 전환 시 `AbortController`가 abort되고 이전 응답이 무시된다.
- **AC-04 (3단계 폴백 체인)**: (a) Chrome AI `available` 시 온디바이스 추론이 우선 실행되고, (b) Chrome AI 비가용(`no-api`/`unavailable`) + 데몬 외부 LLM 설정(`configured: true`) 시 기존 데몬 외부 LLM 경로(`POST /style-previews/generate`)로 폴백하며, (c) 외부 LLM 미설정 시 CSS 직입력(`color: #ff0000; padding: 12px`)은 로컬 즉시 미리보기되고 자연어 원문은 확정 시 `styleRequest`로 에이전트에 전달된다.
- **AC-05 (온보딩 상태 칩 UI)**: 입력란 하단에 소형 상태 칩 1개가 표시되고 클릭 시 상태별 가이드(`no-api`: `chrome://flags/#prompt-api-for-gemini-nano`·`chrome://flags/#optimization-guide-on-device-model` 원클릭 복사, `downloadable`: 1클릭 다운로드·진행률, `unavailable`: `22GB`·`VRAM 4GB`/`RAM 16GB`·`CPU 4코어` 체크리스트·`chrome://on-device-internals` 복사·`다시 확인`)가 펼쳐진다. `"이 브라우저에서 숨김"` 토글이 `localStorage`에 저장·복원된다.
- **AC-06 (`LayoutControls` 및 비-`style-request` 의존 무결성)**: 자연어 규칙 파서 및 `parse-layout.ts` 제거 후에도 `LayoutControls` 버튼 클릭·되묻기(`StyleRequestChoices`)·확정·초기화, 인라인 스타일 미리보기(`inline-style.ts`), 토큰 색 읽기(`token-color.ts`), 적용 검증(`verify-applied.ts`), 편집 프롬프트 생성(`generate-edit-prompt.ts`)이 모두 정상 통과한다.
- **AC-07 (자연어 규칙 파서·`unparsed-log` 전역 제거 및 계약 일치)**:
  - `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6에서 `unparsed-log` 계약이 제거되고, `packages/shared`·`packages/daemon`·`packages/embed`·`packages/cli` 테스트에서 `unparsed-log` 및 삭제 대상 자연어 규칙 모듈 참조가 0건이다.
  - 데몬의 `POST /style-previews/generate`·`GET /style-previews/config`는 정상 유지되고 `/style-previews/unparsed`는 404를 반환한다.
- **AC-08 (전체 빌드·타입·불변식·테스트·브라우저 검증)**: `pnpm typecheck`, `pnpm test`, `pnpm --filter @csspicker/embed build`(번들 `< 768 * 1024` bytes), `node scripts/verify-invariants.mjs`가 모두 Exit 0으로 통과하고, Playwright 브라우저 검증에서 콘솔 에러 0건·온보딩 칩·직입력·Chrome AI 모킹·`LayoutControls`가 정상 렌더링·동작한다.

## 9. 가정과 리스크
### 확정 결정 (`D-01`~`D-08`) 및 폐기 대안 요약
- **D-01**: Chrome 내장 AI 주력 + 최소 폴백 유지 (폐기: 규칙 파서 완전 제거 단독, 기존 2단계 외부 LLM의 무료 옵션 추가).
- **D-02**: 폴백 체인 `Chrome 내장 AI` → 키 설정 시 `기존 데몬 외부 LLM` → `CSS 직입력 최소 파서 + 에이전트 원문 전달` (폐기: 외부 LLM 미연동, 데몬 외부 LLM 경로 제거).
- **D-03**: `downloadable` 시 1회 준비 버튼(진행률), `available` 후 700ms 디바운스 자동 + Enter/버튼 즉시 실행 + `AbortController` 취소 (폐기: 항상 명시 실행, `available` 기기만 조용히 활성화).
- **D-04**: 기존 `StylePreviewPatch` JSON 스키마(`responseConstraint`) + `sanitizeLlmDeclarations` 재사용, 미해석·복잡 조건은 원문 에이전트 전달 (폐기: 멀티턴 이어받기·변수 컨텍스트 통합, 기존 규칙 부가 기능 1:1 이관).
- **D-05**: 웹 패널 내 상태별 온보딩 가이드(`chrome://flags` 2종 복사 + 1클릭 다운로드·진행률 + `chrome://on-device-internals`·사양 체크리스트 + 다시 확인) (폐기: CLI 전용 Chrome 실행 명령 추가, README 링크 위임).
- **D-06**: 입력란 하단 소형 상태 칩 → 클릭 펼침 + 브라우저별 숨김 토글 (폐기: 최초 1회 인라인 배너, 외부 LLM 설정 시 자동 숨김).
- **D-07**: 시스템 프롬프트 기본 세션 1개 + 매 요청 `clone()` 단발 추론 후 `destroy()`, 출력 `en` 기준 + 입력 `ko` 미지원 빌드 유연 폴백 (폐기: 매 요청 `create()`, 요소별 세션 유지).
- **D-08**: 자연어 규칙 파서·부가 모듈 및 `unparsed-log` 전역 1차 즉시 정리 + CSS 직입력 최소 파서·`LayoutControls`·비-`style-request` 최소 유틸 유지 (폐기: 2단계 전환, `token-names` 자연어 매칭 유지).

### 가정 및 주요 리스크
1. **Chrome Prompt API 세부 시그니처 변동 리스크**: Chrome 버전별 `LanguageModel.availability` 반환값(`downloadable`/`after-download`, `available`/`readily`)이나 `expectedInputs: ['ko']` 지원 여부가 다를 수 있음 → 방어적 문자열 정규화와 옵션 완화 폴백(FR-01.4, E-02)으로 완화.
2. **경량 온디바이스 모델(Gemini Nano) 품질 편차**: 복잡한 다중 조건·반응형·CSS 변수 참조는 Gemini Nano가 정확히 생성하지 못할 수 있음 → 단순 `StylePreviewPatch` 스키마 + `sanitizeLlmDeclarations` 엄격 필터 + 미해석 원문 에이전트 전달(D-04)로 안전하게 퇴로 확보.
3. **대규모 삭제에 따른 회귀 및 타 intent 연관**: `style-request/`·`unparsed-log` 삭제로 `embed`·`daemon`·`shared`·`cli`·`e2e` 전역에 걸친 import·테스트 정비가 필요하며, 현재 `active`인 `INT-20261225-003526-oversized-files-split`의 대상 파일(`parse-style-request.ts`, `use-style-request-preview.ts`)이 대폭 축소·재편됨 → 공용 유틸 선행 분리 + 전 패키지 `pnpm typecheck`·`pnpm test`·`verify-invariants.mjs`·E2E로 회귀 차단(타 intent 문서 상태는 건드리지 않음).
4. **사전 승인 필요 (실행 규칙 4)**: `packages/shared` 공개 계약(`unparsed-log` 스키마·상수) 및 데몬 `/style-previews/unparsed` 엔드포인트 제거는 브레이킹 체인지이므로 구현 착수 전 사용자 사전 승인 확인 필요.

### 인계 충실성 대조표 (11범주 × 기록·반영·판정)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `intent.md` `§배경 · 결정 · 참조` (`- 원 요구:`) | §1 | §2 | 통과 |
| ② 문제·영향 | `intent.md` `§문제` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `intent.md` `§제안 결과` | §4(FR-01~06)·§8(AC-01~08) | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `intent.md` `§영향 사용자 및 시스템` + `§배경 · 결정 · 참조` (`- 참조:`) | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `intent.md` `§제약` | §5(NFR-01~06)·§7(E-01~11) | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `intent.md` `§배경 · 결정 · 참조` (`D-01`~`D-08`) | §4·§9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `intent.md` `§배경 · 결정 · 참조` (`- 범위 밖·전제:`) | §2(Out-of-scope) | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `intent.md` `§배경 · 결정 · 참조` (`D-01`~`D-08` 폐기 대안) | §6·§7·§9 | §5 | 통과 |
| ⑨ 환경·재현 | `intent.md` `§배경 · 결정 · 참조` (`- 환경·재현:`) | §5(NFR-05)·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `intent.md` `§미해결 질문` (`- 없음`)·`§제약` | §9·§10(`- 없음`) | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `intent.md` `§배경 · 결정 · 참조` (`- 인계 지시:`) | §1·§9(아래 모의 독해) | §3·§6 | 통과 |

- **원문 보존 검증**: 수치(`20`개 모듈·`12,040`줄·`2,030`줄·`1,839`줄·`STYLE_REQUEST_DEBOUNCE_MS = 700`·`SIZE_LIMIT_BYTES = 768 * 1024`·`60`개·`22GB`·`VRAM 4GB`·`RAM 16GB`·`4`코어·사전 `8`건), 명령·URL(`pnpm test`·`pnpm typecheck`·`pnpm --filter @csspicker/embed build`·`scripts/verify-invariants.mjs`·`cli llm set`·`POST /style-previews/generate`·`GET /style-previews/config`·`chrome://flags/#prompt-api-for-gemini-nano`·`chrome://flags/#optimization-guide-on-device-model`·`chrome://on-device-internals`), 버전·설정(`happy-dom` `21.0.4`·`target: "es2023"`·`lib: ["ESNext", "DOM", "DOM.Iterable"]`), 실존 `경로:라인` 전량 원문 보존 및 ±0행 대조 완료.
- **새 세션 모의 독해 판정**: 통과 — 이전 대화 기록 없이 본 `spec.md`와 `plan.md`만으로 공유 계약 선행 갱신(`AGENTS.md §4.2`)부터 `shared`→`daemon`→`embed`→`cli`/`e2e` 구현 및 Tier 3 전체 검증까지 모호함 없이 착수·완결 가능.

## 10. 미해결 질문 (Open questions)
- 없음
