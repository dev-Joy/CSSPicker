---
id: INT-20261229-215442
title: Chrome 내장 AI(Prompt API) 기반 스타일 요청 해석 전환 및 자연어 규칙 파서 정리
status: done
priority: P2
created: 2026-12-29
updated: 2026-12-30
updated_at: 2026-12-29T22:43:00+09:00
---

# Intent: Chrome 내장 AI(Prompt API) 기반 스타일 요청 해석 전환 및 자연어 규칙 파서 정리

## 문제 (Problem)
- `packages/embed/lib/style-request/`에 20개 프로덕션 모듈(총 12,040줄, `parse-style-request.ts` 2,030줄·`use-style-request-preview.ts` 1,839줄 포함) 규모의 자연어 규칙 사전·정규식 파서가 누적되어 표현 확장 한계와 유지보수 비용이 크다.
- 로컬 규칙으로 해석 불가한 표현은 API 키가 필요한 외부 데몬 LLM(`Anthropic`/`Google`/`OpenAI`)에 의존해야 해 진입 장벽이 있다.

## 제안 결과 (Proposed outcome)
- 브라우저 내장 `window.LanguageModel`(Gemini Nano)을 주력 해석기로 도입해 API 키 없이 온디바이스로 한국어/영어 스타일 요청을 `StylePreviewPatch`(`self`/`parent`/`children`)로 변환하고 즉시 미리보기한다.
- 폴백 체인(`Chrome 내장 AI` → 키 설정 시 `기존 데몬 외부 LLM` → `CSS 직입력 최소 파서 + 에이전트 원문 전달`)으로 타 브라우저·저사양 환경에서도 끊김 없이 동작한다.
- 웹 패널 입력란 하단 소형 상태 칩 기반 온보딩으로 `API 없음`(`chrome://flags` 원클릭 복사)·`downloadable`(1클릭 모델 다운로드 + 진행률)·`unavailable`(사양 체크리스트 + 다시 확인)을 상태별로 안내한다.
- 자연어 규칙 파서·부가 모듈 및 `unparsed-log`를 1차에서 즉시 정리하고 순수 CSS 직입력 최소 파서 + `LayoutControls` 레이아웃 버튼 컨트롤만 유지한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 편집 패널에서 자연어/CSS 스타일 변경 요청을 입력하는 개발자·디자이너(Chrome 데스크톱 및 타 브라우저 사용자 포함)
- 시스템: `packages/embed`(스타일 요청 미리보기 훅·UI·Chrome AI 어댑터·직입력 최소 파서·인라인 스타일 유틸 경계), `packages/shared`(`unparsed-log` 스키마·상수 정리 및 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선행 갱신), `packages/daemon`(`unparsed-log` 라우트/스토어 제거, 기존 `POST /style-previews/generate`·`GET /style-previews/config` 외부 LLM 폴백 유지), `packages/cli`(`proxy.test.ts` unparsed 테스트 정리), `e2e/`(기존 자연어 파서/unparsed-log E2E 정비)

## 제약 (Constraints)
- `AGENTS.md §4.1`: `packages/shared` ← `daemon`·`mcp-server`·`embed` 단방향 의존, `shared`는 `zod` 외 런타임 의존 금지, `embed`는 Node 내장 모듈 import 금지(`dist/inspector.iife.js` 상한 `SIZE_LIMIT_BYTES = 768 * 1024`).
- `AGENTS.md §4.2`: `packages/shared` 계약 변경 전 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 선행 갱신하고, `scripts/verify-invariants.mjs`(`no-duplicate-shared-schema`)를 위반하지 않는다.
- `AGENTS.md §4.3`: `erasableSyntaxOnly`·`verbatimModuleSyntax`·`NodeNext`(`.js` 확장자) 준수, Chrome AI `@types` 외부 패키지 미설치(자체 최소 타입 선언 사용).
- 보안·프라이버시: `collectPreviewContext`(`packages/embed/lib/style-request/collect-preview-context.ts:46`)의 화면 텍스트·id·class·URL·소스 경로 비수집 원칙과 `validateStylePreviewDeclaration`(`packages/shared/src/style-preview-safety.ts:162-193`) + `sanitizeLlmDeclarations`(`packages/embed/lib/style-request/llm-declarations.ts:17`) 안전 검증을 Chrome AI 출력에도 동일하게 적용한다.
- 브라우저 보안 제약: 웹 JS는 `chrome://flags` 자동 변경 및 `chrome://` 링크 이동 불가(주소 복사 안내만 가능), `downloadable` 상태에서 `LanguageModel.create()` 호출은 반드시 사용자 제스처(클릭) 필요, 하드웨어 요건(여유 공간 22GB 이상·VRAM 4GB 초과 또는 RAM 16GB 이상·CPU 4코어 이상).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: `packages/embed/lib/style-request/parse-style-request.ts`의 자연어 규칙 파서를 보관·유지하지 않고, Chrome 내장 AI(`window.LanguageModel`, 온디바이스 Gemini Nano / Prompt API)를 사용해 스타일 요청을 처리하며 사용자 설치·활성화 온보딩까지 제공 (출처: 대화 요청 + 사전 `z_skill_grill_me` 8건 확정)
- D-01: Chrome 내장 AI(`window.LanguageModel`) 주력 + 최소 폴백 유지 — 근거: 일반 웹페이지에서 실행되는 `embed` 특성상 타 브라우저·저사양 환경 퇴로 필요 / 폐기 대안: 규칙 파서 완전 제거 단독, 기존 2단계 외부 LLM의 무료 옵션 추가.
- D-02: 폴백 체인은 `Chrome 내장 AI` → 설정된 경우 `기존 데몬 외부 LLM` → `CSS 직입력 최소 파서 + 에이전트 원문 전달` — 근거: 기존 데몬 외부 LLM 자산을 살리면서 키 미설정 환경도 끊김 없이 동작 / 폐기 대안: 외부 LLM 미연동, 데몬 외부 LLM 경로 제거.
- D-03: 실행 트리거는 `downloadable` 시 1회 준비 버튼(진행률 표시), `available` 후 입력 멈춤 자동 디바운스(`AbortController` 이전 요청 취소) + Enter/버튼 즉시 실행 — 근거: 최초 다운로드 User Gesture 필수 제약 해결 및 즉각 미리보기 UX 유지 / 폐기 대안: 항상 명시 실행, `available` 기기만 조용히 활성화.
- D-04: 출력 스키마는 기존 `StylePreviewPatch`(`self`/`parent`/`children`) JSON 스키마(`responseConstraint`) + `sanitizeLlmDeclarations` 재사용, 미해석·복잡 조건은 원문 에이전트 전달 — 근거: 경량 온디바이스 모델(Gemini Nano)에서 단순 스키마가 정확도·속도 최적 / 폐기 대안: 멀티턴 이어받기·변수 컨텍스트 통합, 기존 규칙 부가 기능 1:1 이관.
- D-05: 설치·활성화 온보딩은 웹 패널 내 상태별 가이드(`chrome://flags/#prompt-api-for-gemini-nano`·`chrome://flags/#optimization-guide-on-device-model` 원클릭 복사 + 1클릭 모델 다운로드·진행률 + `chrome://on-device-internals`·사양 체크리스트 + 다시 확인 버튼) — 근거: OS별 Chrome 경로·프로필 충돌 없이 웹 UI 안에서 상태별 정확 안내 / 폐기 대안: CLI 전용 Chrome 실행 명령 추가, README 링크 위임.
- D-06: 온보딩 UI는 스타일 요청 입력란 하단 소형 상태 칩으로만 표시하고 클릭 시 가이드/다운로드 펼침(+ 이 브라우저에서 숨김 토글) — 근거: 미지원/거부 사용자의 편집 화면 피로도 최소화 / 폐기 대안: 최초 1회 인라인 배너, 외부 LLM 설정 시 자동 숨김.
- D-07: Gemini Nano 세션은 시스템 프롬프트용 기본 세션 1개 유지 + 매 요청 `clone()` 단발 추론 후 `destroy()`, 출력 언어 `en`(CSS JSON) 기준 + 입력 `ko` 미지원 빌드 유연 폴백 — 근거: 프리필 속도·요소 간 맥락 오염 0·한국어 빌드 호환성 확보 / 폐기 대안: 매 요청 `create()`, 요소별 세션 유지.
- D-08: 기존 자연어 규칙 파서·부가 모듈(`parse-style-request.ts` 자연어 분기, `dictionary.ts` 자연어 사전, `rewrite-phrase.ts`, `normalize-request.ts`, `parse-common.ts`, `parse-scoped-request.ts`, `style-choice.ts`, `follow-up.ts`, `plan-follow-up.ts`, `suggestions.ts`, `parse-layout.ts`, `unparsed-log` 전역)을 1차에서 즉시 정리하고 순수 CSS 직입력 최소 파서 + `LayoutControls` 버튼 컨트롤 + 비-style-request 모듈 의존 최소 유틸만 유지 — 근거: 규칙 파서 보관·유지 부담 즉시 해소(git 복원 가능) / 폐기 대안: 2단계 전환, `token-names` 자연어 매칭 유지.
- 참조: `packages/embed/lib/style-request/parse-style-request.ts:1740` 자연어 규칙 파서 본체(`parseStyleRequest`, 2,030줄) 및 미리보기 상태 타입(`:88-170`)
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts:568` 로컬 해석·레이아웃 컨트롤·데몬 LLM 2단계 미리보기 통합 훅(`useStyleRequestPreview`, 1,839줄, `STYLE_REQUEST_DEBOUNCE_MS = 700` `:90`)
- 참조: `packages/embed/lib/style-request/collect-preview-context.ts:46` LLM용 구조·레이아웃 computed style 컨텍스트 수집(`collectPreviewContext`)
- 참조: `packages/embed/lib/style-request/llm-declarations.ts:17,41` LLM 선언 안전 검증(`sanitizeLlmDeclarations`) 및 로컬 우선 병합(`withoutLocallyCovered`)
- 참조: `packages/embed/components/StyleRequestInput.tsx:34-49,379-520` 스타일 요청 입력 UI·상태 문구·액션 버튼·되묻기 렌더
- 참조: `packages/embed/embed/InspectorPanel.tsx:239-348,1181-1224` `useStyleRequestPreview`·`useLayoutState`·`useUnparsedLog` 조합 및 `<EditPanel>` 연결
- 참조: `packages/embed/lib/preview/inline-style.ts:42-49` `dictionary`·`llm-declarations`·`state-phrases`·`token-names` 외부 의존 지점
- 참조: `packages/embed/lib/layout/parse-layout.ts:2-3` `layout/` 내 유일한 `style-request/` 의존 파일(레이아웃 버튼 컨트롤 경로 `LayoutControls`·`resolve-layout`은 `style-request/` 비의존)
- 참조: `packages/shared/src/schemas/style-preview.ts:43-160` `StylePreviewPatchSchema`·`StylePreviewContextSchema` 및 제거 대상 `unparsed-log` 스키마(`:115-145`)
- 참조: `packages/shared/src/style-preview-safety.ts:5-68,162-193` `STYLE_PREVIEW_PROPERTIES`(60개) 및 `validateStylePreviewDeclaration`
- 참조: `packages/daemon/src/style-preview/prompt.ts:8-51` 및 `packages/daemon/src/style-preview/provider.ts:44-69` 기존 외부 LLM 프롬프트 및 `STYLE_PREVIEW_JSON_SCHEMA`
- 참조: `packages/daemon/src/routes/style-previews.ts:36-150` 및 `packages/daemon/src/style-preview/unparsed-log-store.ts:54-138` `/style-previews/*` 라우트 및 제거 대상 `unparsed-log` 스토어
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.16·§6.4.4 공유 계약 SSOT(`unparsed-requests.json`·`/style-previews/*`)
- 참조: `packages/embed/scripts/build-embed.mjs:19` IIFE 번들 상한 `SIZE_LIMIT_BYTES = 768 * 1024`
- 범위 밖·전제: 기존 `LayoutControls` 버튼 UI 및 `lib/layout/{layout-intent,layout-target,resolve-layout,resolve-self-layout,use-layout-state}.ts` 기능 유지(자연어 배치 문장 파서 `parse-layout.ts`만 제거), 데몬 외부 LLM 경로(`POST /style-previews/generate`, `GET /style-previews/config`, `cli llm set`)는 Chrome AI 불가 환경 2차 폴백 유지, 현재 `active` 상태인 `INT-20261225-003526-oversized-files-split`은 `parse-style-request.ts`/`use-style-request-preview.ts` 분리를 다루므로 본 작업으로 파일 규모 축소·재편 참고(타 intent 상태 미변경), 멀티턴 이어받기·CSS 변수 자연어 매칭·클라우드 DevTools AI 연동·CLI 전용 Chrome 실행기 추가 제외.
- 환경·재현: Linux / Node / pnpm 모노레포(`packages/shared`, `packages/daemon`, `packages/embed`, `packages/cli`, `packages/mcp-server`, `packages/vite-plugin`), `packages/embed/tsconfig.json`(`target: "es2023"`, `lib: ["ESNext", "DOM", "DOM.Iterable"]`), 단위 테스트 `vitest` (`happy-dom` 21.0.4, `window.LanguageModel` 기본 `undefined`), 전체 검증 `pnpm test` · `pnpm typecheck` · `pnpm --filter @csspicker/embed build`.
- 인계 지시: 본 intent는 사전 `z_skill_grill_me` 8건 확정으로 미해결 질문 0건이므로 즉시 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 생성하고, Spec/Plan Gate 개방 및 실행 규칙 4 사전 승인 확인 후 `z_skill_intent_run`으로 구현 파이프라인(Tier 3, `§A` `필수(하드)` 2-pass)을 진행한다.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 공유 계약 SSOT 선행 갱신 및 `shared`·`daemon` `unparsed-log` 제거 (plan Step 1~3) (2026-12-30)
- [x] T-02 [P2] `embed` 공용 최소 유틸 분리 및 Chrome 내장 AI 어댑터 구현 (plan Step 4~5) (depends: T-01) (2026-12-30)
- [x] T-03 [P2] `embed` CSS 직입력 최소 파서·`useStyleRequestPreview` 3단계 폴백 재편 (plan Step 6) (depends: T-02) (2026-12-30)
- [x] T-04 [P2] 온보딩 상태 칩 UI 구현 및 자연어 규칙·`unparsed-log` 모듈 제거 (plan Step 7) (depends: T-03) (2026-12-30)
- [x] T-05 [P2] `cli`·`e2e` 정비 및 Tier 3 전체 검증·정합성 리뷰 통과 (plan Step 8~9) (depends: T-04) (2026-12-30)

## 결과
- 완료일: 2026-12-30. 브라우저 내장 `window.LanguageModel`(Gemini Nano) 어댑터·5상태 온보딩 상태 칩·3단계 폴백(`Chrome 내장 AI` → `데몬 외부 LLM` → `CSS 직입력 최소 파서 + 원문 전달`)을 구현하고 자연어 규칙 파서·부가 모듈 및 `unparsed-log` 계약을 전면 정리했다.
- `pnpm typecheck`·`typecheck:e2e`·`lint`·`build`(`inspector.iife.js` 639,369 bytes < 786,432 bytes) 및 Playwright `ui-shadcn` 53/53 통과, `zAgent-conformance-reviewer` 2-pass `PASS_WITH_NOTES`(Windows NTFS 기존 POSIX 16파일 환경 제약 예외 합의).
- 상세: [result.md](result.md)
