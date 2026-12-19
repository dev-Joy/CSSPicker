---
id: INT-20261218-171327
title: EditPanel 자연어 다중 속성 스타일 요청 미리보기 파싱 지원
status: done
priority: P2
created: 2026-12-18
updated: 2026-12-19
updated_at: 2026-12-19T11:22:11+09:00
---

# Intent: EditPanel 자연어 다중 속성 스타일 요청 미리보기 파싱 지원

## 문제 (Problem)
- EditPanel 자연어 스타일 요청 미리보기에서 `글자색 빨간색` 같은 단일 구절은 적용되지만, `글자색 흰색 버튼색 파랗게 모서리 각지게`처럼 쉼표 없이 공백으로 이어 말한 다중 속성 요청은 미리보기가 적용되지 않는다.
- 원인(검증된 코드 근거): `splitTopLevel`은 최상위 쉼표·줄바꿈만 분리(`parse-style-request.ts:123-148`)하고, `버튼색` 키워드·색상 활용형(`파랗게` 등)·`각지게` 값 매핑이 없으며(`dictionary.ts:37-50`, `120-210`, `235-237`), 끝맺음 동사/조사/연결어/끝 문장부호가 값에 남고, 모호·범위 외 구절이 섞이면 앞의 명시적 속성까지 한 구절로 실패하며, 위험 구문 검사가 구절 단위여서 안전 구절이 부분 적용될 수 있다. 또한 상태 수식어(호버 등)가 문장 중간에 섞이면 수식어만 분리되고 뒤 속성이 상시 적용됨. 상태 수식어 목록 밖 어휘·붙임/전각 변형에서 의미 역전 재발.
- 영향 사용자: CSSPicker 인스펙터 EditPanel에서 자연어 스타일 미리보기를 사용하는 개발자·디자이너.

## 제안 결과 (Proposed outcome)
- 공백·조사·연결어가 포함된 다중 속성 자연어 요청을 로컬 규칙 파서가 분리·해석해 현재 선택된 요소 1개에 인라인 스타일 미리보기로 적용한다.
- 확정 사항:
  1. `글자색 흰색 버튼색 파랗게 모서리 각지게` → `color: white`, `background-color: blue`, `border-radius: 0px`, failures 0.
  2. `버튼색`/`버튼 색`/`버튼색상`/`버튼 색상` → `background-color`.
  3. `각지게`/`각진`/`각진게`/`직각` → `border-radius: 0px`.
  4. 색상 활용형: 파랗게/파랗다/파래→blue, 빨갛게/빨갛다/빨개→red, 노랗게/노랗다→yellow, 하얗게/하얗다/하얀/하얀색→white, 까맣게/까맣다/까만색/검게/검다→black.
  5. 끝맺음 요청 동사(바꿔줘/바꿔주세요/바꿔/변경해줘/변경해주세요/변경해 등), 연결어(하고/이고/이며/이랑/와/과/그리고/및), 선행 조사(은/는/이/가/을/를/의/도/으로/로), 끝 문장부호(. ! ? ~)를 값 해석 전에 제거(내부 소수점 0.5는 보존).
  6. 공백 다중 속성 분리는 괄호 깊이 0에서만 공백 토큰을 나누고 원문 `source` 슬라이스 보존. 다중 단어 키워드(`글자 크기`, `모서리 둥글기`, `테두리 스타일` 등) 내부 공백에서 오분할 금지. 첫 토큰이 속성 키워드가 아니면 기존처럼 단일 구절 유지.
  7. 모호·범위 외·암묵 display 구절(`예쁘게`, `가운데 정렬`, `top 10px`, `숨기기` 등)도 분리하되, "현재 구간 시작부터 후보 직전까지 phrase가 선언 1개 이상으로 성공 파싱될 때만" 분리해 `표시 방식 flex`의 `flex` 값 오분할을 방지.
  8. 부분 실패(모호·미해석·잘못된 값)는 해석 가능한 속성만 부분 적용하고 실패 항목은 표시·에이전트 위임. 동일 속성 중복은 last-wins 유지.
  9. 위험 CSS 구문(`;{}<>'"`, 제어문자, `!important`, `url(`, `@import`, `@media`, `expression(` 등)이 입력 전체 어디에라도 있으면 요청 전체를 차단(declarations `[]`, `safety-rejected`, `deferredToAgent: false`; 안전 구절 혼재 시에도 부분 적용 금지). 모든 생성 선언은 `validateSafePreviewDeclaration` 검증.
  10. 재적용 시 이전 인라인 미리보기 스냅샷 복원 후 새 요청만 교체 적용. 새 요청이 전부 실패하면 기존 미리보기 복원·해제(기존 `use-style-request-preview`·`inline-style` 동작 유지 확인).
  11. UI placeholder/안내 문구는 변경하지 않는다.
  12. 상태·의사클래스 수식어(호버/hover/마우스 오버/마우스오버/포커스/focus/active/클릭/눌렀을 때 등)가 구절 중간에 나오면 그 수식어 토큰부터 현재 최상위 구간(쉼표·줄바꿈 경계) 끝까지를 단일 구절로 흡수해 `unsupported-property`(deferredToAgent: true)로 에이전트 위임하고, 수식어 앞의 명시적 속성 구절만 부분 적용한다(예: `배경색 빨강 호버 시 배경색 파랑` → `background-color: red` 적용 + failure `호버 시 배경색 파랑`). 첫 토큰이 수식어이면 확정 6에 따라 전체 단일 구절로 위임한다(예: `호버 시 배경색 빨강`).
  13. 미지 토큰 fail-closed: 공백 다중 분리 중 속성 구절의 값 뒤에 사전(속성 키워드·값·색상·모호/범위 외/암묵 display 후보·상태 수식어)으로 해석되지 않는 토큰이 붙어 그 구절이 선언으로 해석되지 않으면, 해당 구절 시작부터 현재 최상위 구간(쉼표·줄바꿈 경계) 끝까지를 단일 구절로 묶어 에이전트 위임(deferredToAgent: true)하고, 그 앞에서 이미 성공한 구절만 부분 적용한다(예: `글자색 흰색 배경색 빨강 터치하면 배경색 파랑` → `color: white`만 적용, failure `배경색 빨강 터치하면 배경색 파랑`). 사전에 등록된 모호·범위 외·암묵 display 후보(`예쁘게`, `top 10px` 등)는 확정 7대로 분리한다. 단, 구간의 마지막 구절이 단독으로 실패하는 경우(`글자색 흰색 버튼색 무지개`, `글자색 흰색 모서리 -4px`)는 기존 AC-8 동작(앞 구절 적용 + 해당 구절 failure)을 유지한다.
  14. 상태 수식어 인식 보강: 입력 토큰을 상태 수식어와 비교할 때 NFKC 정규화(전각→반각)·소문자화하고, 토큰 앞뒤의 문장부호(`: ( ) [ ] * / & 「 」 ‘ ’ " ' ` 등 문자·숫자가 아닌 문자)를 제거하며, 토큰 내부에 `:`·`(`로 붙은 수식어(`빨강:hover`, `a:hover`, `빨강(hover)`)도 그 토큰을 수식어 시작으로 인식한다(흡수 source는 원문 슬라이스). 어휘 추가: mouseover, mouse over, on-hover, onhover, pressed, visited, disabled, checked, 누를 때, 누를때, 터치, 탭하면, 오버 시, 비활성, 선택되면, 선택 시, 활성화, 커서. 위험 구문 판정(확정 9)은 정규화 전 원문 전체에 대해 기존대로 먼저 수행한다.
- 구현 대상 3파일: `packages/embed/lib/style-request/dictionary.ts`, `parse-style-request.ts`, `parse-style-request.test.ts` (+ 기존 테스트 회귀 유지). `packages/shared` 변경 없음.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 인스펙터 EditPanel에서 자연어 스타일 미리보기를 사용하는 개발자·디자이너.
- 시스템: `packages/embed`의 `lib/style-request/` 파서·사전·단위 테스트. 기존 미리보기 연결(`components/StyleRequestInput.tsx`, `lib/style-request/use-style-request-preview.ts`, `lib/preview/inline-style.ts`, `embed/InspectorPanel.tsx`)은 동작 유지 확인 대상이며 UI 문구 미변경. `packages/shared/src/css-safety.ts` 안전 검증 재사용(계약 변경 없음).

## 제약 (Constraints)
- `packages/embed`는 Node 내장 모듈 import 금지, 신규 외부 의존성 금지.
- TypeScript strict, `enum`/`namespace` 금지, `import type`, named export, UTF-8 No BOM·순수 LF·2-space·파일 끝 개행.
- `packages/shared` 계약·스키마 변경 금지, `validateSafePreviewDeclaration` 안전 검증 우회 금지.
- 기존 미커밋 `README.md`·`docs/intent/planned/INT-20261218-030506-*`·`INT-20261218-030507-*` 건드리지 않음.
- 파일 수정 범위: 위 3파일(파서·사전·테스트)만.
- EditPanel에서 대상 요소가 선택되어 `selectedDraft` 존재 전제.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: `@z_skill_grill_me 글자색 빨간색 바꿔줘 이런거는 미리보기 적용이 되는데     글자색 흰색 버튼색 파랗게 모서리 각지게 이런식으로 여러게 요청하면 미리보기 적용이 안되던데` (출처: 사용자 대화 요청)
- 원 요구 후속: `질문 더해봐` / `이걸 하는데 더 질문할것 없어? 미리보기시에 저렇게 다중으로 수정하는거 적용하는게 대해서?` / `더 고려해야하거나 너가 질문할거없어?` (출처: 사용자 대화 요청)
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
- 참조: `packages/embed/lib/style-request/dictionary.ts:37-50` background-color·버튼색 키워드
- 참조: `packages/embed/lib/style-request/dictionary.ts:102-104` `PROPERTY_KEYWORDS` 긴 키워드 우선 정렬
- 참조: `packages/embed/lib/style-request/dictionary.ts:106-116` `DISPLAY_IMPLICIT_KEYWORDS`
- 참조: `packages/embed/lib/style-request/dictionary.ts:118` `OUT_OF_SCOPE_KEYWORDS`
- 참조: `packages/embed/lib/style-request/dictionary.ts:120-210` `KOREAN_COLOR_KEYWORDS` 활용형
- 참조: `packages/embed/lib/style-request/dictionary.ts:235-237` `BORDER_RADIUS_KEYWORDS`
- 참조: `packages/embed/lib/style-request/dictionary.ts:255` `AMBIGUOUS_EXPRESSIONS`
- 참조: `packages/embed/lib/style-request/parse-style-request.ts:123-148` `splitTopLevel`
- 참조: `packages/embed/lib/style-request/parse-style-request.ts:150-190` `stripLeadingParticles`/`stripTrailingParticles`
- 참조: `packages/embed/lib/style-request/parse-style-request.ts:292-422` 토큰 오프셋·키워드 매칭·공백 다중 분할
- 참조: `packages/embed/lib/style-request/parse-style-request.ts:693-699` border-radius 키워드 처리
- 참조: `packages/embed/lib/style-request/parse-style-request.ts:758-764` 전체 입력 위험 구문 선검사
- 참조: `packages/embed/lib/style-request/parse-style-request.ts:772-862` `parseStyleRequest` 분기·last-wins
- 참조: `packages/embed/lib/style-request/parse-style-request.ts:402-420` `BOUNDARY_CANDIDATE_KEYWORDS` (확정 12 구현 대상)
- 참조: `packages/embed/lib/style-request/parse-style-request.ts:422-459` `matchBoundaryCandidateAt` (확정 12 구현 대상)
- 참조: `packages/embed/lib/style-request/parse-style-request.ts:461-526` `splitPropertyPhrases` (확정 12 구현 대상, 현재 작업트리 기준)
- 참조: `packages/embed/lib/style-request/parse-style-request.test.ts:230-490` 신규 다중 요청·자연문·안전 검증 테스트
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts:100-156` apply·이전 clear·부분 상태
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts:163-189` cancel/confirm/changeId 해제
- 참조: `packages/embed/lib/preview/inline-style.ts:112-183` 인라인 적용·스냅샷 복원
- 참조: `packages/embed/embed/InspectorPanel.tsx:181-203` 확정 시 edits 병합
- 참조: `packages/shared/src/css-safety.ts:122-130` `validateSafePreviewDeclaration`
- 범위 밖·전제: 입력 중 실시간(디바운스) 미리보기, 다중 요소·자식 요소별 적용, 실패 항목 자동 에이전트 전송, shorthand 병합, README/UI 문구 변경, `packages/shared` 계약 변경은 범위 밖. 전제: EditPanel에서 대상 요소가 선택되어 `selectedDraft` 존재.
- 환경·재현: Linux/WSL, pnpm 모노레포, Node >=22.12. 검증 명령 예: `pnpm --filter @csspicker/embed exec vitest run lib/style-request/parse-style-request.test.ts`, `pnpm --filter @csspicker/embed typecheck`.
- 인계 지시: ① 3파일 범위에서 사전·파서 규칙 확장 → ② `parse-style-request.test.ts`에 다중 요청·자연문·안전 검증·회귀 테스트 추가 → ③ `parse-style-request.test.ts` vitest·`typecheck` 실행 → ④ `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출.

## 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)

## 작업 (Tasks)
- [x] T-01 [P2] `dictionary.ts`·`parse-style-request.ts` 사전 키워드·색상 활용형·공백 다중 분리·조사/연결어/문장부호 제거·전체 입력 위험 구문 선검사 규칙 확장·상태 수식어 이후 구간 흡수·미지 토큰 fail-closed·수식어 정규화/어휘 보강
- [x] T-02 [P2] `parse-style-request.test.ts`에 다중 속성·자연문·부분 실패·last-wins·안전 차단·상태 수식어 흡수·미지 토큰 fail-closed·수식어 정규화/어휘 보강 테스트 추가(기존 테스트 회귀 유지) (depends: T-01)
- [x] T-03 [P2] `packages/embed` 대상 테스트·`typecheck` 및 기존 미리보기 연결 동작 유지 검증 (depends: T-02)

## 결과
- 완료일: 2026-12-19 — 공백 다중 속성 분리·버튼색/각지게/색상 활용형·조사/연결어/문장부호 제거·입력 전체 위험 구문 선차단·상태 수식어 흡수(정규화)·미지 토큰 fail-closed를 `packages/embed/lib/style-request/` 3파일로 구현(`packages/shared` diff 0).
- embed `Tests 1098 passed (1098)`·typecheck exit 0, §A `필수(하드)` 2-pass 최종 `PASS`/`PASS_WITH_NOTES`(신규 결함 0).
- 상세: [result.md](result.md)
