# Spec: EditPanel 자연어 다중 속성 스타일 요청 미리보기 파싱 지원
- Intent: [INT-20261218-171327](intent.md) | Status: active | 작성일: 2026-12-19
- Intent updated_at: 2026-12-19T11:22:11+09:00

## 1. 개요
- 원 요구(원문): `@z_skill_grill_me 글자색 빨간색 바꿔줘 이런거는 미리보기 적용이 되는데     글자색 흰색 버튼색 파랗게 모서리 각지게 이런식으로 여러게 요청하면 미리보기 적용이 안되던데` (출처: 사용자 대화 요청)
- 원 요구 후속(원문): `질문 더해봐` / `이걸 하는데 더 질문할것 없어? 미리보기시에 저렇게 다중으로 수정하는거 적용하는게 대해서?` / `더 고려해야하거나 너가 질문할거없어?` (출처: 사용자 대화 요청)
- 요구 갱신 1(2026-12-18, 출처: 사용자 대화 "이번에 포함"): 확정 12(상태·의사클래스 수식어 이후 구간 흡수·에이전트 위임, D-14)를 이번 범위에 포함.
- 요구 갱신 2(2026-12-19, 출처: 사용자 대화 "1번, 2번 2개다"): 정합성 2-pass 재판정 FAIL(상태 수식어를 목록으로만 막아 목록 밖/변형 형태 — `빨강:hover`, `a:hover`, `&:hover`, `빨강(hover)`, `[hover]`, `*hover*`, `/hover`, `「호버」`, `‘호버’`, `：hover`(전각 콜론), `ｈｏｖｅｒ`(전각), `mouseover`, `mouse over`, `on-hover`, `onhover`, `pressed`, `visited`, `disabled`, `누를 때`, `누를때`, `터치하면`, `탭하면`, `오버 시`, `비활성 시`, `선택되면`, `커서 올리면` — 뒤 속성이 상시 적용되고 last-wins로 앞 값을 덮어씀, HEAD 대비 회귀·R-A 재발)에 대해 두 대책 모두 채택: (1) 미지 토큰 fail-closed(확정 13, D-15), (2) 상태 수식어 인식 보강 — NFKC·문장부호 일반화·어휘 추가(확정 14, D-16).
- 문제: EditPanel 자연어 스타일 요청 미리보기에서 `글자색 빨간색` 같은 단일 구절은 적용되지만, `글자색 흰색 버튼색 파랗게 모서리 각지게`처럼 쉼표 없이 공백으로 이어 말한 다중 속성 요청은 미리보기가 적용되지 않는다.
- 원인(코드 근거): `splitTopLevel`은 최상위 쉼표·줄바꿈만 분리(`parse-style-request.ts:124-150`)하고, `버튼색` 키워드·색상 활용형·`각지게` 값 매핑이 없었으며, 끝맺음 동사/조사/연결어/끝 문장부호가 값에 남고, 모호·범위 외 구절이 섞이면 앞의 명시적 속성까지 한 구절로 실패하며, 위험 구문 검사가 구절 단위여서 안전 구절이 부분 적용될 수 있었다. 또한 상태 수식어(호버 등)가 문장 중간에 섞이면 수식어만 분리되고 뒤 속성이 상시 적용됨. 상태 수식어 목록 밖 어휘·붙임/전각 변형에서 의미 역전 재발(현 작업트리: `STATE_MODIFIER_KEYWORDS`(`dictionary.ts:120-133`) 12개 항목과 `matchStateModifierAt`(`parse-style-request.ts:487-517`)의 선행 `:`·`(` 제거(`473`)·ASCII 경계(`475-485`)만으로 판정해 목록 밖 토큰은 일반 값 토큰으로 넘어가고, 다음 속성 키워드에서 새 구절이 시작되어 상시 적용됨).
- 목표: 공백·조사·연결어가 포함된 다중 속성 자연어 요청을 로컬 규칙 파서(`packages/embed/lib/style-request/`)가 분리·해석해 현재 선택된 요소 1개에 인라인 스타일 미리보기로 적용하되, 상태 수식어 또는 해석 불가(미지) 토큰 이후 구간은 상시 적용하지 않고 에이전트에 위임한다.
- 현 진행 상태(작업트리, 미커밋): 확정 1~12(FR-1~FR-11) 구현 완료 + 수정 루프 1회차(선행 `:`·`(` 제거, ASCII 경계, `눌렀을때`/`누르면`) 반영, embed 126 files/1032 tests pass, typecheck 0, oxlint 신규 0(오케스트레이터 전달 보고 기준). 정합성 2-pass 재판정 FAIL → 본 갱신으로 **수정 루프 2회차(합산 상한 3회 중 2회째)**. **남은 구현 = FR-12(확정 13) + FR-13(확정 14) + AC-15~AC-17 테스트**.
- 인계 지시(원문): ① 3파일 범위에서 사전·파서 규칙 확장 → ② `parse-style-request.test.ts`에 다중 요청·자연문·안전 검증·회귀 테스트 추가 → ③ `parse-style-request.test.ts` vitest·`typecheck` 실행 → ④ `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출. (④는 본 문서로 완료, ①·②는 확정 13·14 분량만 잔여)

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- `packages/embed/lib/style-request/dictionary.ts`: `버튼색` 계열 키워드·색상 활용형·`각지게` 계열·`STATE_MODIFIER_KEYWORDS`(반영 완료) + **상태 수식어 어휘 추가(FR-13, 잔여)**.
- `packages/embed/lib/style-request/parse-style-request.ts`: 공백 다중 속성 분리, 조사·연결어·끝맺음 동사·끝 문장부호 제거, 경계 후보 분리(prefix 성공 조건), 전체 입력 위험 구문 선검사, last-wins, 상태 수식어 이후 구간 흡수(반영 완료) + **미지 토큰 fail-closed(FR-12)·수식어 NFKC/문장부호 일반화/토큰 내부 붙임 인식(FR-13), 잔여**.
- `packages/embed/lib/style-request/parse-style-request.test.ts`: 기존 테스트(AC-1~AC-14, 반영 완료) 회귀 유지 + **AC-15~AC-17 테스트(잔여)**.
- 동작 유지 확인(수정 없음): `components/StyleRequestInput.tsx`, `lib/style-request/use-style-request-preview.ts`, `lib/preview/inline-style.ts`, `embed/InspectorPanel.tsx`, `packages/shared/src/css-safety.ts`.

### Out-of-scope (intent 원문 보존)
- 입력 중 실시간(디바운스) 미리보기, 다중 요소·자식 요소별 적용, 실패 항목 자동 에이전트 전송, shorthand 병합, README/UI 문구 변경, `packages/shared` 계약 변경은 범위 밖.
- 기존 미커밋 `README.md`·`docs/intent/planned/INT-20261218-030506-*`·`INT-20261218-030507-*` 건드리지 않음.
- 상태 수식어 구절의 로컬 의사클래스(`:hover` 등) 미리보기 적용은 범위 밖(에이전트 위임만).
- 상태 표현 어휘의 완결 열거는 목표가 아님(FR-12 fail-closed가 안전망).
- 전제: EditPanel에서 대상 요소가 선택되어 `selectedDraft` 존재.

## 3. 영향 시스템 · 모듈 · 데이터
| 경로:라인 | 심볼 | 역할 | 변경 |
| :--- | :--- | :--- | :--- |
| `packages/embed/lib/style-request/dictionary.ts:37-50` | background-color 키워드 그룹 (`버튼색상` 44 ~ `버튼 색` 47) | `버튼색` → `background-color` | 반영 완료 |
| `packages/embed/lib/style-request/dictionary.ts:102-104` | `PROPERTY_KEYWORDS` | 긴 키워드 우선 정렬 | 유지 |
| `packages/embed/lib/style-request/dictionary.ts:106-116` | `DISPLAY_IMPLICIT_KEYWORDS` | 암묵 display 구절 | 유지(FR-12 사전 판정 원천) |
| `packages/embed/lib/style-request/dictionary.ts:118` | `OUT_OF_SCOPE_KEYWORDS` (`커서`·`마우스`·`호버`·`포커스`·`클릭`·`hover`·`focus`·`active` 포함) | 범위 외 경계 후보 | 유지(FR-12 사전 판정 원천) |
| `packages/embed/lib/style-request/dictionary.ts:120-133` | `STATE_MODIFIER_KEYWORDS` (`as const`, 12항목: 호버~누르면) | 상태 수식어 목록 | **FR-13 어휘 추가 대상** |
| `packages/embed/lib/style-request/dictionary.ts:135-225` | `KOREAN_COLOR_KEYWORDS` | 색상·활용형 | 유지(FR-12 사전 판정 원천) |
| `packages/embed/lib/style-request/dictionary.ts:250-252` | `BORDER_RADIUS_KEYWORDS` (`각지게=0px\|각진=0px\|각진게=0px\|직각=0px`) | `각지게` → `0px` | 반영 완료 |
| `packages/embed/lib/style-request/dictionary.ts:270` | `AMBIGUOUS_EXPRESSIONS` | 모호 표현 | 유지(FR-12 사전 판정 원천) |
| `packages/embed/lib/style-request/parse-style-request.ts:24-31` | `STYLE_REQUEST_FAILURE_REASONS` | 실패 사유 유니언 | 변경 금지 |
| `packages/embed/lib/style-request/parse-style-request.ts:105-122` | `DANGEROUS_PATTERN`(105)·`DANGEROUS_KEYWORDS`(106-)·`hasDangerousSyntax`(117-122) | 위험 구문 판정 | 재사용(정규화 전 원문 선검사 유지) |
| `packages/embed/lib/style-request/parse-style-request.ts:124-150` | `splitTopLevel` | 최상위 `,` `\n` `\r` 분리(= "현재 최상위 구간" 경계) | 유지 |
| `packages/embed/lib/style-request/parse-style-request.ts:151-163` | `stripLeadingParticles` | 선행 조사 제거 | 유지 |
| `packages/embed/lib/style-request/parse-style-request.ts:165-173` | `TRAILING_REQUEST_VERB_PATTERN`(165)·`TRAILING_CONNECTOR_PATTERN`(168)·`TRAILING_SENTENCE_PUNCTUATION_PATTERN`(170)·`stripTrailingSentencePunctuation`(172) | 끝맺음 동사·연결어·끝 문장부호 | 유지 |
| `packages/embed/lib/style-request/parse-style-request.ts:175-200` | `stripTrailingParticles` | 후행 조사·동사·연결어 제거 | 유지 |
| `packages/embed/lib/style-request/parse-style-request.ts:208-219` | `isRelativeOrAmbiguous` | 모호 판정(부분 문자열 포함) | 유지 |
| `packages/embed/lib/style-request/parse-style-request.ts:221-228` | `matchesOutOfScope` | 범위 외 판정 | 유지 |
| `packages/embed/lib/style-request/parse-style-request.ts:296-300` | `SpaceToken` (`text`·`start`·`end`) | 토큰·원문 오프셋 | 유지(FR-13 토큰 내부 오프셋 계산 기반) |
| `packages/embed/lib/style-request/parse-style-request.ts:302-329` | `tokenizeSpaceOutsideParensWithOffsets` | 괄호 깊이 0 공백 토큰화(`빨강(hover)`·`(호버 시)`는 1토큰) | 유지 |
| `packages/embed/lib/style-request/parse-style-request.ts:333-351` | `stripTokenTrailingPunctuation`(333-334)·`matchesTokenPrefix`(336-351) | 토큰 끝 문장부호·prefix 매칭 | 유지 |
| `packages/embed/lib/style-request/parse-style-request.ts:357-396` | `matchPropertyKeywordAt` | 다중 단어 속성 키워드 매칭 | 유지 |
| `packages/embed/lib/style-request/parse-style-request.ts:403-418` | `buildKeywordCandidates` | 후보 정렬(토큰 수·길이 내림차순) | 재사용 |
| `packages/embed/lib/style-request/parse-style-request.ts:420-428` | `BOUNDARY_CANDIDATE_KEYWORDS` | 모호·범위 외·암묵 display 경계 후보 | 유지(FR-12 "사전 등록 후보" 판정 원천) |
| `packages/embed/lib/style-request/parse-style-request.ts:430-431` | `STATE_MODIFIER_CANDIDATES` | 상태 수식어 후보 | FR-13 영향(어휘 추가 반영) |
| `packages/embed/lib/style-request/parse-style-request.ts:433-471` | `matchBoundaryCandidateAt` | 경계 후보 매칭 | 유지 |
| `packages/embed/lib/style-request/parse-style-request.ts:473` | `stripStateModifierLeadingPunctuation` (`/^[:(]+/u`) | 수식어 선행 문장부호 제거 | **FR-13 일반화 대상** |
| `packages/embed/lib/style-request/parse-style-request.ts:475-485` | `matchesStateModifierPrefix` | 수식어 prefix·ASCII 경계 | **FR-13 대상(NFKC·소문자 비교)** |
| `packages/embed/lib/style-request/parse-style-request.ts:487-517` | `matchStateModifierAt` | 수식어 토큰 매칭 | **FR-13 대상(앞뒤 문장부호·토큰 내부 `:`/`(` 붙임)** |
| `packages/embed/lib/style-request/parse-style-request.ts:519-522` | `SplitPropertyPhrasesResult` (`phrases`·`absorbedStateTail`) | 분할 결과 | FR-12·13 확장 가능(내부 타입) |
| `packages/embed/lib/style-request/parse-style-request.ts:524-601` | `splitPropertyPhrases` (532-534 첫 토큰 가드, 548 `matchStateModifierAt` 호출, 549-558 흡수, 573-582 property 경계, 583-592 candidate 경계 prefix 조건) | 공백 다중 분할 | **FR-12·FR-13 구현 대상** |
| `packages/embed/lib/style-request/parse-style-request.ts:872-878` | `border-radius` case | `BORDER_RADIUS_KEYWORDS` → `parseMultiLengths` 폴백 | 유지 |
| `packages/embed/lib/style-request/parse-style-request.ts:941-1013` | `evaluatePhrase` | CSS 표기→모호→범위외→암묵 display→키워드 | 유지(FR-12 reason은 기존 분류 재사용 가능, `deferredToAgent: true` 강제) |
| `packages/embed/lib/style-request/parse-style-request.ts:1015-1073` | `parseStyleRequest` (1016-1021 전체 입력 위험 선검사, 1042-1062 분할·흡수 failure push, 1064-1067 last-wins) | 진입점 | FR-12 failure push 확장 |
| `packages/embed/lib/style-request/parse-style-request.test.ts:474-490` | AC-8 테스트(`글자색 흰색 모서리 -4px`·`글자색 흰색 버튼색 무지개`) | 마지막 구절 단독 실패 | 회귀 유지 |
| `packages/embed/lib/style-request/parse-style-request.test.ts:492-527` | 경계 후보 분리(`글자색 흰색 예쁘게 모서리 8px`·`top 10px` 등) | FR-6 | 회귀 유지 |
| `packages/embed/lib/style-request/parse-style-request.test.ts:646-732` | AC-13 테스트(712-718 `글자색 흰색 hovered` → declarations `[]`, `unresolved-value`) | FR-11 | 회귀 유지 |
| `packages/embed/lib/style-request/parse-style-request.test.ts:734-757` | AC-14 테스트(describe 종료 758) | FR-11·FR-1·FR-6 | 회귀 유지, AC-15~17 추가 위치(758 이전) |
| `packages/embed/lib/style-request/use-style-request-preview.ts:100-156`·`163-189` | `apply`/`cancel`/`confirm`/changeId effect | 재적용·해제 | 유지 확인 |
| `packages/embed/lib/preview/inline-style.ts:112-183` | `applyInlineStylePreview`/`clearInlineStylePreview` | 스냅샷·복원 | 유지 확인 |
| `packages/embed/embed/InspectorPanel.tsx:181-202` | `useStyleRequestPreview` 호출·edits 병합 | 확정 연결 | 유지 확인 |
| `packages/embed/components/StyleRequestInput.tsx:92` | `placeholder` | UI 문구 | 변경 금지 |
| `packages/shared/src/css-safety.ts:122-130` | `validateSafePreviewDeclaration` | 선언 안전 검증 | 재사용(계약 변경 없음) |

- 데이터: 영속 데이터·스키마 변경 없음. 입력은 자유 문자열, 출력은 기존 `StyleRequestParseResult`(declarations·failures) 형식 유지.
- 라인 출처: 2026-12-19 작업트리 `sed -n` ±0행 확인(미커밋 3파일 기준, 수정 루프 1회차 반영 후).

## 4. 기능 요구사항 (FR-n)
- **FR-1 (확정 1·6, D-01)**: 쉼표 없이 공백으로 나열된 다중 속성 요청을 속성 키워드 경계에서 분리한다. 괄호 깊이 0에서만 공백 토큰을 나누고 각 구절은 원문 `source` 슬라이스를 보존한다. 다중 단어 키워드(`글자 크기`, `모서리 둥글기`, `테두리 스타일` 등) 내부 공백에서 오분할하지 않으며, 첫 토큰이 속성 키워드가 아니면 기존처럼 단일 구절을 유지한다.
- **FR-2 (확정 2, D-02)**: `버튼색`/`버튼 색`/`버튼색상`/`버튼 색상` → `background-color`.
- **FR-3 (확정 3, D-03)**: `각지게`/`각진`/`각진게`/`직각` → `border-radius: 0px`.
- **FR-4 (확정 4)**: 색상 활용형 — 파랗게/파랗다/파래→blue, 빨갛게/빨갛다/빨개→red, 노랗게/노랗다→yellow, 하얗게/하얗다/하얀/하얀색→white, 까맣게/까맣다/까만색/검게/검다→black.
- **FR-5 (확정 5, D-04, D-13)**: 끝맺음 요청 동사(바꿔줘/바꿔주세요/바꿔/변경해줘/변경해주세요/변경해 등), 연결어(하고/이고/이며/이랑/와/과/그리고/및), 선행 조사(은/는/이/가/을/를/의/도/으로/로), 끝 문장부호(`. ! ? ~`)를 값 해석 전에 제거한다. 내부 소수점(`0.5`)은 보존한다.
- **FR-6 (확정 7, D-10)**: 모호·범위 외·암묵 display 구절(`예쁘게`, `가운데 정렬`, `top 10px`, `숨기기` 등)도 분리하되, "현재 구간 시작부터 후보 직전까지 phrase가 선언 1개 이상으로 성공 파싱될 때만" 분리해 `표시 방식 flex`의 `flex` 값 오분할을 방지한다.
- **FR-7 (확정 8, D-06, D-08)**: 부분 실패(모호·미해석·잘못된 값) 시 해석 가능한 속성만 부분 적용하고 실패 항목은 failures로 표시·에이전트 위임 대상으로 남긴다. 동일 속성 중복은 last-wins를 유지한다. 단, FR-12 fail-closed 구간은 부분 적용 대상에서 제외(D-06 보완: D-15).
- **FR-8 (확정 9, D-09)**: 위험 CSS 구문(`;{}<>'"`, 제어문자, `!important`, `url(`, `@import`, `@media`, `expression(` 등)이 입력 전체 어디에라도 있으면 요청 전체를 차단한다(declarations `[]`, `safety-rejected`, `deferredToAgent: false`; 안전 구절 혼재 시에도 부분 적용 금지). 모든 생성 선언은 `validateSafePreviewDeclaration`으로 검증한다. 이 판정은 FR-13 정규화 전 원문 전체에 대해 가장 먼저 수행한다.
- **FR-9 (확정 10, D-07, D-11, D-12)**: 다중 요청도 현재 선택 요소 1개에 모두 적용한다. 재적용 시 이전 인라인 미리보기 스냅샷 복원 후 새 요청만 교체 적용하고, 새 요청이 전부 실패하면 기존 미리보기를 복원·해제한다(기존 `use-style-request-preview`·`inline-style` 동작 유지 확인, 코드 변경 없음).
- **FR-10 (확정 11, D-05)**: UI placeholder/안내 문구는 변경하지 않는다.
- **FR-11 (확정 12, D-14)**: 상태·의사클래스 수식어가 구절 중간(토큰 인덱스 > 0)에 나오면 그 수식어 토큰부터 현재 최상위 구간(`splitTopLevel`의 쉼표·줄바꿈 경계) 끝까지를 단일 구절로 흡수해 failure `{ input: <수식어~구간 끝 원문 슬라이스>, reason: 'unsupported-property', deferredToAgent: true }`로 에이전트 위임하고, 수식어 앞의 명시적 속성 구절만 부분 적용한다. 흡수 구간 안에서는 재분리하지 않는다. 첫 토큰이 수식어이면 FR-1에 따라 전체 단일 구절로 위임한다. 상태 수식어가 아닌 경계 후보는 FR-6 동작을 유지한다. (반영 완료)
- **FR-12 (확정 13, D-15) 미지 토큰 fail-closed**: 공백 다중 분리 중 속성 구절의 값 뒤에 사전(속성 키워드·값·색상·모호/범위 외/암묵 display 후보·상태 수식어)으로 해석되지 않는 토큰이 붙어 그 구절이 선언으로 해석되지 않으면, 해당 구절 시작부터 현재 최상위 구간(쉼표·줄바꿈 경계) 끝까지를 단일 구절로 묶어 에이전트 위임(`deferredToAgent: true`)하고, 그 앞에서 이미 성공한 구절만 부분 적용한다. 사전에 등록된 모호·범위 외·암묵 display 후보(`예쁘게`, `top 10px` 등)는 FR-6대로 분리한다. 단, 구간의 마지막 구절이 단독으로 실패하는 경우(`글자색 흰색 버튼색 무지개`, `글자색 흰색 모서리 -4px`)는 기존 AC-8 동작(앞 구절 적용 + 해당 구절 failure)을 유지한다.
  - 판정 순서: 상태 수식어(FR-11·FR-13) 매칭이 미지 토큰 판정보다 우선한다(D-16: 명시 수식어는 수식어 앞 구절 부분 적용 유지). 따라서 FR-13 어휘에 포함된 토큰(`터치하면`→`터치` 등)은 FR-11 흡수 경로를 따른다.
  - 묶인 구절 failure의 `input`은 원문 슬라이스(구절 시작~구간 끝), `deferredToAgent: true` 강제. `reason`은 planner 재량(기존 분류 재사용 또는 `unsupported-property`/`unresolved-value`; 신규 reason 추가 금지).
  - 구현 재량(planner): "미지 토큰" 판정 방식(예: 실패한 비마지막 속성 구절 전체를 fail-closed로 묶는 보수적 방식, 또는 토큰 단위 사전 조회). 단 AC-8·AC-15·AC-17과 기존 FR-6 회귀를 모두 만족해야 하며, 값 자리 미지어(`버튼색 무지개`)가 비마지막 구절이면 AC-17 불변식에 따라 뒤 속성 구절이 적용되지 않아야 한다.
- **FR-13 (확정 14, D-16) 상태 수식어 인식 보강**: 입력 토큰을 상태 수식어와 비교할 때 NFKC 정규화(전각→반각)·소문자화하고, 토큰 앞뒤의 문장부호(`: ( ) [ ] * / & 「 」 ‘ ’ " '` 등 문자·숫자가 아닌 문자)를 제거하며, 토큰 내부에 `:`·`(`로 붙은 수식어(`빨강:hover`, `a:hover`, `빨강(hover)`)도 그 토큰을 수식어 시작으로 인식한다(흡수 source는 원문 슬라이스). 어휘 추가: mouseover, mouse over, on-hover, onhover, pressed, visited, disabled, checked, 누를 때, 누를때, 터치, 탭하면, 오버 시, 비활성, 선택되면, 선택 시, 활성화, 커서. 위험 구문 판정(FR-8)은 정규화 전 원문 전체에 대해 기존대로 먼저 수행한다.
  - 정규화는 비교 전용이다(원문 `chunk`·토큰 오프셋·`source`/`input` 슬라이스는 변경하지 않음 — NFKC는 길이를 바꿀 수 있으므로 원문 오프셋 계산에 사용 금지).
  - 구현 재량(planner): 토큰 내부 붙임(`빨강:hover`)의 처리 방식 — (a) 붙임 위치에서 원문을 잘라 앞부분(`배경색 빨강`)을 prefix 구절로, `:hover ...`를 흡수 구절로 나누거나, (b) 붙임 토큰 전체를 흡수 시작으로 보고 prefix를 직전 토큰까지로 두는 방식 등. 단 AC-16(blue 미적용·앞 선언 안전성)을 만족해야 한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1**: `packages/embed`는 Node 내장 모듈 import 금지, 신규 외부 의존성 금지(`String.prototype.normalize('NFKC')`는 표준 내장으로 허용).
- **NFR-2**: TypeScript strict, `enum`/`namespace` 금지(`as const` 유니언), `import type`, named export, UTF-8 No BOM·순수 LF·2-space·파일 끝 개행.
- **NFR-3**: `packages/shared` 계약·스키마 변경 금지, `validateSafePreviewDeclaration` 안전 검증 우회 금지.
- **NFR-4**: 파일 수정 범위는 3파일(`dictionary.ts`·`parse-style-request.ts`·`parse-style-request.test.ts`)만. 기존 미커밋 `README.md`·`INT-20261218-030506-*`·`INT-20261218-030507-*` 미변경.
- **NFR-5**: 로컬 규칙 기반 동기 파싱(네트워크·LLM 호출 없음), 기존 테스트 회귀 0건(현 embed 126 files/1032 tests 기준선 유지 + 신규 테스트 통과), oxlint 신규 경고 0.
- **NFR-6 (환경)**: Linux/WSL, pnpm 모노레포, Node >=22.12.

## 6. 인터페이스 · 데이터 스키마
- **확정**: 공개 진입점 `parseStyleRequest(input: string): StyleRequestParseResult`(`parse-style-request.ts:1015`) 시그니처·반환 형식 변경 없음. 실패 사유는 `STYLE_REQUEST_FAILURE_REASONS`(`parse-style-request.ts:24-31`) 기존 값만 사용, 신규 reason 추가 없음.
- **확정**: `packages/shared/src/css-safety.ts:122-130` `validateSafePreviewDeclaration(property, value): CssSafetyResult` 재사용, 계약 변경 없음.
- **확정(내부)**: 사전 export는 항목 추가만 하며 타입 변경 없음(`STATE_MODIFIER_KEYWORDS`는 `as const` 배열 유지·항목 추가). 파서 내부 헬퍼(`SpaceToken`, `matchStateModifierAt`, `SplitPropertyPhrasesResult`, `splitPropertyPhrases` 등)는 모듈 비공개이며 시그니처 변경 허용.
- **초안(planner 재량)**: FR-12 fail-closed 결과 전달 방식(예: `SplitPropertyPhrasesResult`에 `absorbedStateTail`과 별도/통합 필드 추가 또는 `deferred` 표시 구절 목록), 정규화 헬퍼 이름(예: `normalizeModifierToken`).

## 7. 예외 · 엣지 케이스
- 첫 토큰이 속성 키워드가 아닌 입력 → 단일 구절 유지(`parse-style-request.ts:532-534`).
- 첫 토큰이 상태 수식어(`호버 시 배경색 빨강`) → 단일 구절 failure `unsupported-property`·`deferredToAgent: true`(테스트 734-757 회귀).
- 상태 수식어가 구간 중간 → 수식어~구간 끝 흡수(FR-11). 흡수 구간 내부 재분리 금지.
- 상태 수식어 앞 prefix가 성공 파싱되지 않음(`배경색 호버 시 파랑`) → 구간 시작~끝 단일 failure(테스트 727-732 회귀).
- 미지 토큰이 비마지막 구절 값 뒤(`글자색 흰색 배경색 빨강 뿅뿅 배경색 파랑`) → `배경색 빨강 뿅뿅 배경색 파랑` 단일 failure, `color: white`만 적용(FR-12).
- 미지 토큰이 마지막 구절(`글자색 흰색 hovered`, `글자색 흰색 버튼색 무지개`, `글자색 흰색 모서리 -4px`) → 기존 AC-8·AC-13(712-718) 결과 불변.
- 미지 토큰이 첫 구절(`배경색 빨강 뿅뿅 배경색 파랑`) → declarations `[]`, 입력 전체 failure 1건.
- 값 자리 미지어가 비마지막 구절(`글자색 흰색 버튼색 무지개 모서리 각지게`) → AC-17에 따라 `모서리 각지게` 미적용(fail-closed 묶음). 잘못된 형식 값(`-4px`)이 비마지막인 경우의 묶음 여부는 planner 재량(보수 방향 허용, 단 AC-17 위반 금지).
- 사전 등록 후보(`예쁘게`, `top 10px`, `숨기기`, `가운데 정렬`) → FR-6 분리 유지(`글자색 흰색 예쁘게 모서리 8px`·`글자색 흰색 top 10px 모서리 8px` 결과 불변).
- `표시 방식 flex` → `display: flex` 단일 선언(`flex`는 OUT_OF_SCOPE 사전 등록어 — 미지 토큰 아님).
- 확정 13 예시 `글자색 흰색 배경색 빨강 터치하면 배경색 파랑`: 확정 14 어휘 `터치`가 수식어로 우선 매칭되므로 `color: white`·`background-color: red` 적용 + failure `터치하면 배경색 파랑`이 된다(§4 FR-12 판정 순서). 어느 경로든 `background-color: blue` 미적용 불변.
- 수식어 앞뒤·내부 문장부호: `빨강:hover`(토큰 내부 `:`), `a:hover`, `&:hover`, `빨강(hover)`(토큰 내부 `(`, 괄호 깊이로 1토큰), `[hover]`, `*hover*`, `/hover`, `「호버」`, `‘호버’` → 수식어 인식(FR-13).
- ASCII 따옴표 `"hover"`·`'hover'`, `<hover>` → `DANGEROUS_PATTERN`(`parse-style-request.ts:105`)에 걸려 전체 `safety-rejected`(FR-8 우선, 정규화 이전).
- 전각: `：hover`, `ｈｏｖｅｒ` → NFKC로 `:hover`/`hover` 비교. 원문 슬라이스는 전각 그대로.
- ASCII 단어 경계: `hovered`처럼 수식어로 시작만 하는 ASCII 단어는 수식어 아님(기존 유지) — 단 FR-12로 비마지막이면 fail-closed.
- `커서`: OUT_OF_SCOPE와 STATE_MODIFIER 양쪽 등록 → 중간 위치에서 수식어 흡수가 우선(`커서 올리면 ...` 흡수).
- 다중 단어 수식어(`마우스 오버`, `mouse over`, `누를 때`, `오버 시`, `선택 시`) → 긴 후보 우선(`buildKeywordCandidates` 정렬, 403-418).
- 쉼표·줄바꿈 이후 다음 최상위 구간은 흡수·fail-closed 대상 아님(독립 파싱).
- 괄호 내부 공백(`rgb(0, 0, 0)`)·다중 단어 키워드 내부 공백 → 분할 금지.
- 내부 소수점 `0.5` 보존, 끝 문장부호만 제거.
- 모든 구절 실패 → 선언 0·실패 ≥1 → 이전 미리보기 clear 후 `failed`(`use-style-request-preview.ts:100-156`).
- 동일 속성 중복 → last-wins(`parse-style-request.ts:1064-1067`). 흡수·fail-closed 구간 속성은 후보가 아니므로 last-wins 대상에서 제외.
- `selectedDraft` 부재 → 범위 밖(전제 위반).

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-1·2·3·4)**: `parseStyleRequest('글자색 흰색 버튼색 파랗게 모서리 각지게')` → `color: white`, `background-color: blue`, `border-radius: 0px`, failures 0.
- **AC-2 (FR-2)**: `버튼색`/`버튼 색`/`버튼색상`/`버튼 색상` 각각 + 색상 값이 `background-color` 선언 1개로 해석된다.
- **AC-3 (FR-3)**: `모서리 각지게`/`각진`/`각진게`/`직각` 각각이 `border-radius: 0px`로 해석된다.
- **AC-4 (FR-4)**: FR-4의 모든 활용형이 지정 색상(blue/red/yellow/white/black)으로 해석된다.
- **AC-5 (FR-5)**: 끝맺음 동사·연결어·선행 조사·끝 문장부호가 포함된 자연문(예: `글자색을 흰색으로 바꿔줘.`, `글자색 흰색이고 버튼색 파랗게 해줘!`)이 동일 선언으로 해석되며 `0.5` 같은 내부 소수점은 보존된다.
- **AC-6 (FR-1)**: 다중 단어 키워드·괄호 내부 공백에서 오분할이 없고, 첫 토큰이 속성 키워드가 아니면 단일 구절로 처리되며(`예쁘게 모서리 8px` → 단일 failure `relative-or-ambiguous`), 각 구절의 `source`가 원문 슬라이스와 일치한다.
- **AC-7 (FR-6)**: `표시 방식 flex`는 `display: flex` 단일 선언이고, `글자색 흰색 예쁘게` 류 혼합 입력은 앞 명시 속성이 성공·모호 구절만 실패로 분리된다.
- **AC-8 (FR-7)**: 부분 실패 입력에서 성공 선언과 failures가 함께 반환되고(`글자색 흰색 모서리 -4px` → `color: white` + `모서리 -4px` `invalid-value`; `글자색 흰색 버튼색 무지개` → `color: white` + `버튼색 무지개` `unresolved-value`), 동일 속성 중복 입력은 마지막 값만 남는다.
- **AC-9 (FR-8)**: 위험 구문 포함 입력(안전 구절 혼재 포함)은 declarations `[]`, failures에 `safety-rejected`, `deferredToAgent: false` 단일 failure를 반환한다.
- **AC-10 (FR-8)**: 공백 다중 요청에서 생성된 모든 선언이 `validateSafePreviewDeclaration` 통과.
- **AC-11 (NFR-5)**: `pnpm --filter @csspicker/embed exec vitest run lib/style-request/parse-style-request.test.ts`, `pnpm --filter @csspicker/embed typecheck`, `pnpm --filter @csspicker/embed test` 모두 Exit 0(기존 테스트 회귀 0건), `pnpm exec oxlint packages/embed/lib/style-request` 신규 경고 0.
- **AC-12 (FR-9·FR-10, NFR-3·4)**: `use-style-request-preview.ts`·`inline-style.ts`·`InspectorPanel.tsx`·`StyleRequestInput.tsx`·`packages/shared`·`README.md` diff 0건(작업 시작 기준선 대비), 변경 파일은 3파일로 한정.
- **AC-13 (FR-11, 중간 수식어 흡수)**: `배경색 빨강 호버 시 배경색 파랑` → declarations `[{ property: 'background-color', value: 'red', source: '배경색 빨강' }]`, failures `[{ input: '호버 시 배경색 파랑', reason: 'unsupported-property', deferredToAgent: true }]`; `글자색 흰색 hover 배경색 파랑 모서리 각지게` → `color: white`만 + failure `hover 배경색 파랑 모서리 각지게`(unsupported-property, deferred). (반영 완료, 회귀 유지)
- **AC-14 (FR-11·FR-1·FR-6)**: `호버 시 배경색 빨강` 단일 failure; `배경색 빨강 호버 시 글자색 흰색, 모서리 각지게` → `background-color: red`·`border-radius: 0px` + failure `호버 시 글자색 흰색`; `글자색 흰색 top 10px 모서리 8px` → `color: white`·`border-radius: 8px` + failure `top 10px`. (반영 완료, 회귀 유지)
- **AC-15 (FR-12, fail-closed)**:
  - `parseStyleRequest('글자색 흰색 배경색 빨강 뿅뿅 배경색 파랑')` → declarations `[{ property: 'color', value: 'white', source: '글자색 흰색' }]`, failures `[{ input: '배경색 빨강 뿅뿅 배경색 파랑', deferredToAgent: true, reason: <planner 재량> }]`.
  - `parseStyleRequest('글자색 흰색 배경색 빨강 터치하면 배경색 파랑')` → declarations에 `color: white`(source `글자색 흰색`) 포함·`background-color: blue` 미포함, `배경색 파랑`을 포함하는 failure(`deferredToAgent: true`) 존재. FR-12 판정 순서(수식어 우선)에 따라 기대값은 `color: white`·`background-color: red`(source `배경색 빨강`) + failure `{ input: '터치하면 배경색 파랑', reason: 'unsupported-property', deferredToAgent: true }`.
  - `parseStyleRequest('배경색 빨강 disabled 배경색 파랑')` → declarations `[{ property: 'background-color', value: 'red', source: '배경색 빨강' }]`, failures `[{ input: 'disabled 배경색 파랑', reason: 'unsupported-property', deferredToAgent: true }]`(FR-13 어휘 추가분 흡수).
  - `parseStyleRequest('배경색 빨강 뿅뿅 배경색 파랑')` → declarations `[]`, failures 1건(`input`: 입력 전체 `배경색 빨강 뿅뿅 배경색 파랑`, `deferredToAgent: true`).
  - 회귀 유지(결과 불변): `글자색 흰색 예쁘게 모서리 8px`, `글자색 흰색 top 10px 모서리 8px`, `표시 방식 flex`, AC-8 두 예시(`글자색 흰색 모서리 -4px`, `글자색 흰색 버튼색 무지개`), `글자색 흰색 hovered`(declarations `[]`, failure 전체 `unresolved-value`·deferred).
- **AC-16 (FR-13, 정규화)**: 다음 입력 각각에서 `background-color: blue`가 declarations에 없다(상시 적용 금지 — 핵심 불변). 각 입력에서 생성되는 선언이 있다면 `background-color: red` 외 다른 선언이 없고 `validateSafePreviewDeclaration`을 통과하며, `파랑`을 포함하는 failure(`deferredToAgent: true`)가 존재한다.
  - `배경색 빨강:hover 배경색 파랑`, `배경색 빨강 [hover] 배경색 파랑`, `배경색 빨강 ：hover 배경색 파랑`, `배경색 빨강 ｈｏｖｅｒ 배경색 파랑`, `배경색 빨강 「호버」 시 배경색 파랑`, `배경색 빨강 mouseover 배경색 파랑`, `배경색 빨강 누를 때 배경색 파랑`.
  - 분리 토큰형(`[hover]`, `：hover`, `ｈｏｖｅｒ`, `「호버」 시`, `mouseover`, `누를 때`)은 `background-color: red`(source `배경색 빨강`) 적용 + failure `input`이 수식어 원문(전각 그대로)부터 구간 끝까지인 `unsupported-property`.
  - `:` 붙임 토큰(`빨강:hover`)의 `source`·failure 분할 방식은 planner 재량(FR-13 구현 재량 (a)/(b)) — blue 미적용과 앞 선언 안전성만 고정.
- **AC-17 (FR-12·FR-13 불변식, 속성 기반)**: 어떤 입력이든 "상태 수식어 또는 미지 토큰 뒤에 오는 속성 구절은 declarations에 포함되지 않는다". 테스트는 배경 목록 전체(`빨강:hover`, `a:hover`, `&:hover`, `빨강(hover)`, `[hover]`, `*hover*`, `/hover`, `「호버」`, `‘호버’`, `：hover`, `ｈｏｖｅｒ`, `mouseover`, `mouse over`, `on-hover`, `onhover`, `pressed`, `visited`, `disabled`, `누를 때`, `누를때`, `터치하면`, `탭하면`, `오버 시`, `비활성 시`, `선택되면`, `커서 올리면`) + 임의 미지어(`뿅뿅`, `무지개`)를 `배경색 빨강 <X> 배경색 파랑` 형태로 넣어 `background-color: blue` 부재와 `background-color` 선언이 최대 1개(`red`)임을 일괄 단언한다(`it.each`).

## 9. 가정과 리스크
### 가정
- 작업트리의 미커밋 3파일 수정분(FR-1~FR-11 + 수정 루프 1회차)이 기준선이며, 실행은 FR-12·FR-13만 추가 구현한다(재구현 아님).
- 기준선 embed 126 files/1032 tests pass·typecheck 0·oxlint 신규 0은 오케스트레이터 전달 보고 기준이며 S1에서 재실측한다.
- EditPanel에서 대상 요소가 선택되어 `selectedDraft`가 존재한다.
- FR-9는 기존 `use-style-request-preview.ts`·`inline-style.ts` 동작으로 충족(코드 변경 없음).
- 확정 13 예시(`터치하면`)와 확정 14 어휘(`터치`)의 기대값 차이는 D-16 근거(명시 수식어는 앞 구절 부분 적용 유지)에 따라 "수식어 우선"으로 해석한다. 두 해석 모두 `background-color: blue` 미적용(R-A 방지)은 동일하다.

### 리스크
- R-A: 상태 표현이 목록 밖이면 뒤 속성이 상시 적용되어 last-wins 의미 역전 → FR-12 fail-closed(안전망) + FR-13 보강 + AC-17 불변식 테스트.
- R-1: 경계 분리 휴리스틱이 값 토큰을 경계로 오인 → prefix 성공 조건·회귀 테스트.
- R-2: 조사·연결어 정규식 과잉 제거 → 경계 테스트.
- R-3: 전체 입력 위험 검사로 정상 입력 오차단 → 기존 안전 테스트 회귀.
- R-4: 미커밋 구현분 롤백 시 `git restore` 전체 복원으로 소실 → hunk 단위 롤백만.
- R-5: 무관 미커밋 변경 혼입 → 3파일 한정.
- R-8 (신규): fail-closed 과잉으로 정상 다중 요청이 묶임(예: 값 파서가 인정하는 다중 토큰 값 `1px solid red`, `rgb(...)`, 다중 길이 `8px 4px`가 미지 토큰으로 오판) → 미지 판정은 "구절이 선언으로 해석되지 않을 때"에만 적용, AC-1·기존 다중 값 테스트 회귀.
- R-9 (신규): NFKC 결과로 원문 오프셋 계산 시 source 불일치 → 정규화는 비교 전용(FR-13 단서), AC-6 source 단언.
- R-10 (신규): 문장부호 일반화가 값 토큰(`#fff`, `50%`, `-4px`, `0.5`)을 수식어로 오인 → 수식어 비교에서만 strip, 값 파싱 경로 무변경.
- R-11 (신규): 짧은 비ASCII 어휘(`터치`, `커서`, `비활성`, `활성화`)의 prefix 매칭 과잉 → 해당 어휘로 시작하는 값 토큰은 현 사전에 없음(색상·길이 사전과 충돌 0) — 테스트로 확인.

### 환경·재현 (intent 원문)
- Linux/WSL, pnpm 모노레포, Node >=22.12. 검증 명령 예: `pnpm --filter @csspicker/embed exec vitest run lib/style-request/parse-style-request.test.ts`, `pnpm --filter @csspicker/embed typecheck`.

### 결정 기록 (intent D-01~D-16 원문 보존)
- D-01: 공백 구분 다중 속성 지원 — 근거: 요청 원문이 쉼표 없이 공백으로 속성을 나열함 / 폐기 대안: 기존 쉼표·줄바꿈만 유지.
- D-02: `버튼색` → `background-color` — 근거: 버튼의 색은 배경색이라는 요청 의미 / 폐기 대안: `color` 해석 또는 미지원.
- D-03: `각지게` → `0px` — 근거: 각진 모서리는 border-radius 0 / 폐기 대안: 에이전트 위임.
- D-04: 조사·연결어까지 확장 — 근거: `글자색 흰색 ... 모서리 각지게` 같은 자연문 나열 대응 / 폐기 대안: 간결한 나열만 지원.
- D-05: UI placeholder 유지 — 근거: 요청 범위를 파서·사전·테스트 3파일로 한정 / 폐기 대안: 다중 예시 문구로 변경.
- D-06: 부분 실패 시 해석 가능한 속성만 부분 적용 — 근거: 명시적으로 해석된 속성까지 전부 실패하지 않도록 함 / 폐기 대안: 하나라도 실패하면 전체 미적용. (보완: D-15 — 미지 토큰 이후 구간은 부분 적용 대상에서 제외)
- D-07: 재적용 시 이전 미리보기 복원 후 교체 — 근거: 이전 요청 잔여 스타일 누적 방지 / 폐기 대안: 이전 미리보기 위 누적.
- D-08: 동일 속성 중복 last-wins — 근거: 기존 `parseStyleRequest` 동작 유지 / 폐기 대안: first-wins.
- D-09: 위험 구문 존재 시 요청 전체 차단 — 근거: 안전 구절 부분 적용도 허용하지 않는 보안 불변 / 폐기 대안: 위험 구절만 차단·부분 적용.
- D-10: 모호·범위 외·암묵 display 구절 분리(단, prefix 성공 파싱 조건) — 근거: 섞인 구절이 앞의 명시적 속성까지 실패시키지 않도록 하되 `표시 방식 flex` 값 오분할 방지 / 폐기 대안: 속성 키워드 경계만 분리.
- D-11: 다중 요청도 현재 선택 요소 1개에 모두 적용 — 근거: 기존 EditPanel 미리보기 대상 계약 유지 / 폐기 대안: 문장 속 요소별 DOM 탐색.
- D-12: 전체 실패 시 기존 미리보기 복원·해제 — 근거: 실패 요청이 이전 미리보기를 덮어쓰지 않도록 함 / 폐기 대안: 기존 미리보기 유지.
- D-13: 끝 문장부호 무시 — 근거: `. ! ? ~`로 끝나는 자연문 요청 수용 / 폐기 대안: 문장부호를 실패 값으로 처리.
- D-14: 상태 수식어 이후 구간 흡수·에이전트 위임 — 근거: 수식어만 떼고 뒤 속성을 상시 적용하면 last-wins로 의미가 뒤바뀌는 회귀(설계 리스크 R-A) 방지 / 폐기 대안: 수식어 직후 속성 구절 1개만 흡수, 또는 범위 밖 노트 처리.
- D-15: 미지 토큰 fail-closed — 근거: 상태 표현 블랙리스트는 열거가 완결될 수 없어 목록 밖 어휘에서 의미 역전(R-A)이 반복 재발(정합성 2-pass 재판정 FAIL) / 폐기 대안: 목록 보강만 수행.
- D-16: 상태 수식어 인식 보강(NFKC·문장부호 일반화·어휘 추가) 병행 — 근거: fail-closed로 막히는 경우에도 명시 수식어는 수식어 앞 구절을 부분 적용할 수 있게 해 D-06 부분 적용 가치를 유지 / 폐기 대안: fail-closed 단독.

### intent 참조 라인 드리프트 정정 (intent 기재 → 실제, intent.md 미수정)
| intent 기재 | 실제(작업트리, ±0행 확인) | 대상 |
| :--- | :--- | :--- |
| `dictionary.ts:120-210` | `dictionary.ts:135-225` | `KOREAN_COLOR_KEYWORDS` |
| `dictionary.ts:235-237` | `dictionary.ts:250-252` | `BORDER_RADIUS_KEYWORDS` |
| `dictionary.ts:255` | `dictionary.ts:270` | `AMBIGUOUS_EXPRESSIONS` |
| `parse-style-request.ts:123-148` | `parse-style-request.ts:124-150` | `splitTopLevel` |
| `parse-style-request.ts:150-190` | `parse-style-request.ts:151-200` (stripLeadingParticles 151-163, stripTrailingParticles 175-200) | 조사·동사·연결어·문장부호 제거 |
| `parse-style-request.ts:292-422` | `parse-style-request.ts:296-601` | 토큰 오프셋·키워드 매칭·공백 다중 분할 |
| `parse-style-request.ts:402-420` | `parse-style-request.ts:420-428` | `BOUNDARY_CANDIDATE_KEYWORDS` |
| `parse-style-request.ts:422-459` | `parse-style-request.ts:433-471` | `matchBoundaryCandidateAt` |
| `parse-style-request.ts:461-526` | `parse-style-request.ts:524-601` (548 `matchStateModifierAt` 호출) | `splitPropertyPhrases` |
| (신규) | `parse-style-request.ts:473`·`475-485`·`487-517` | `stripStateModifierLeadingPunctuation`·`matchesStateModifierPrefix`·`matchStateModifierAt` |
| `parse-style-request.ts:693-699` | `parse-style-request.ts:872-878` | border-radius 키워드 처리 |
| `parse-style-request.ts:758-764` | `parse-style-request.ts:1016-1021` | 전체 입력 위험 구문 선검사 |
| `parse-style-request.ts:772-862` | `parse-style-request.ts:941-1073` (evaluatePhrase 941-1013, parseStyleRequest 1015-1073) | 분기·last-wins |
| `parse-style-request.test.ts:230-490` | `parse-style-request.test.ts:230-757` (describe 종료 758) | 신규 테스트 |
| `InspectorPanel.tsx:181-203` | `InspectorPanel.tsx:181-202` (203은 빈 줄) | 확정 시 edits 병합 |
- 무드리프트: `dictionary.ts:37-50`·`102-104`·`106-116`·`118`, `use-style-request-preview.ts:100-156`·`163-189`, `inline-style.ts:112-183`, `css-safety.ts:122-130`.

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:`·`- 원 요구 후속:` + 요구 갱신 1("이번에 포함")·2("1번, 2번 2개다") | §1 | §2·§3 | 통과 |
| ② 문제·영향 | `## 문제`(상태 수식어 목록 밖 어휘·붙임/전각 변형 의미 역전 재발 구절 포함) | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` 확정 1~14 | §4(FR-1~13)·§8(AC-1~17) | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` 22건 | §3(실제 라인, ±0행 확인) | §2 | 통과(드리프트 15건 §9 정정표) |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5(NFR-1~5)·§6·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01`~`D-16`(D-06 보완 포함) | §9 결정 기록 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | D-n 폐기 대안(D-15 목록 보강만, D-16 fail-closed 단독 포함)·제약 표기 | §6·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5(NFR-6)·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·전제·확정 13/14 예시 차이 해석 | §9 가정·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` ①~④ + 현 진행(루프 1회차 반영·재판정 FAIL → 루프 2회차) | §1·§9 | §1·§3·§6 | 통과 |

- 원문 보존: 확정 13·14·D-15·D-16 원문, 배경 변형 26종, 수치(`0px`, `0.5`, `-4px`, Node `>=22.12`, 126 files/1032 tests, 루프 2/3)·명령·`경로:라인`·어휘 18종을 원문 그대로 옮김.
- 모의 독해 판정: 새 세션이 spec/plan만으로 "기준선 재실측 → `STATE_MODIFIER_KEYWORDS`(120-133) 어휘 추가 → `matchStateModifierAt`(487-517) NFKC·문장부호·내부 붙임 인식 → `splitPropertyPhrases`(524-601) 미지 토큰 fail-closed → AC-15~17 테스트 → vitest·typecheck·test·oxlint → 보호 파일 diff 0 → 정합성 2-pass"를 실행 가능 — 통과.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
