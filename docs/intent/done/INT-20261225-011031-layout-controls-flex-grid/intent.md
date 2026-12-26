---
id: INT-20261225-011031
title: 배치 컨트롤과 로컬 배치 해석(flex·grid·gap)
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-27
updated_at: 2026-12-25T01:10:31+09:00
---

# Intent: 배치 컨트롤과 로컬 배치 해석(flex·grid·gap)

## 문제 (Problem)
- 배치 요청(`가로로 나란히`, `3×3배열`, `한 줄에 3개씩`, `간격 10px`, `가운데로 보내줘`)은 로컬 미리보기에서 전부 실패한다(파서 실행 확인).
- 원인 1: flex·gap·justify-content·align-items가 로컬 범위 밖 목록에 있다.
- 원인 2: 배치는 대부분 부모를 바꿔야 하는데 로컬 해석은 선택 요소만 바꾼다.
- 원인 3: 같은 말도 현재 배치 방향에 따라 CSS가 다르다. 가로 가운데는 row면 `justify-content`, column이면 `align-items`인데 파서는 문장만 본다.
- AI 미리보기는 부모·자식까지 바꿀 수 있으나 키와 토큰이 필요하고, 확정하면 self 선언만 저장된다.
- 영향: 요소를 나란히 놓거나 간격·정렬을 바꾸려는 사용자.

## 제안 결과 (Proposed outcome)
- 1차 범위는 가로/세로, 정렬, 간격(gap), 한 줄 개수 4가지다. gap은 그중 핵심 항목이다.
- ① 패널에 배치 컨트롤(가로/세로, 9칸 정렬판, 간격, 한 줄 개수)이 있다. 간격은 전체와 가로/세로 따로 조절할 수 있다. 토큰 0으로, 누르면 즉시 미리보기되고 취소하면 원복된다.
- ② 자주 쓰는 말은 로컬에서 같은 결과로 해석한다. 현재 computed `display`·`flex-direction`을 보고 축을 정한다.

| 요청(예상 문장) | 결과 |
| :--- | :--- |
| `가로로 나란히` | flex row |
| `세로로 쌓아줘` | flex column |
| `한 줄에 3개씩`·`3×3 배열` | `display: grid; grid-template-columns: repeat(3, minmax(0, 1fr))` |
| `간격 10px` | `gap: 10px` |
| `가로 간격 10px` | `column-gap: 10px` |
| `세로 간격 20px` | `row-gap: 20px` |
| `간격 없애줘` | `gap: 0` |
| `양쪽 끝으로 벌려줘` | `justify-content: space-between` |
| `세로 가운데 맞춰줘` | 방향에 맞는 축 |

- ③ gap은 flex/grid 컨테이너에서만 효과가 있다. 대상이 flex/grid가 아니면 적용됨으로 표시하지 않고, 먼저 가로/세로 배치를 고르도록 안내한다.
- ④ 그냥 `간격`은 gap으로 해석한다. `줄간격`·`자간`·`글자 간격`은 gap으로 해석하지 않으며 INT-20261225-011032에서 해당 속성으로 처리한다.
- ⑤ 바뀌는 대상(부모인지 선택 요소인지, 몇 개가 영향받는지)을 문구와 강조 표시로 보여 준다.
- ⑥ 부모 변경도 확정 시 CSS 값으로 저장되어 에이전트에 전달된다(문장만 전달하지 않음).

- 시나리오 27개: [scenarios.md](scenarios.md)

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널에서 배치를 바꾸려는 사람, 확정된 변경을 받아 소스에 반영하는 에이전트.
- 모듈: `packages/embed/lib/style-request/dictionary.ts`, `packages/embed/lib/style-request/parse-style-request.ts`, `packages/embed/lib/style-request/use-style-request-preview.ts`, `packages/embed/lib/preview/inline-style.ts`, `packages/embed/components/EditPanel.tsx`, `packages/embed/lib/plain-controls/`.
- 공유 계약(변경이 필요한 경우): `packages/shared/src/schemas/pending-change.ts`와 이를 쓰는 데몬·MCP 응답.

## 제약 (Constraints)
- html·body가 부모면 부모를 바꾸지 않는다. 기존 `packages/embed/lib/preview/inline-style.ts` `resolveRelatedTargets` 규칙을 재사용한다.
- 요소를 추가·삭제하지 않는다. 기존 안전 검증을 유지한다.
- embed 번들 상한 준수: `packages/embed/scripts/build-embed.mjs` `SIZE_LIMIT_BYTES = 720 * 1024`(737,280 bytes, 사용자 승인으로 583,680에서 올림).
- 공유 계약을 바꾸면 AGENTS.md §4.2 순서를 따른다: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 `packages/shared`에 반영하고 전체 `pnpm test`·`pnpm typecheck`를 실행한다.
- 가정: 부모 변경 저장 방식(부모를 별도 변경 항목으로 만들지, 기존 항목에 대상 필드를 더할지)은 spec에서 확정한다.
- 가정: 선택 요소가 컨테이너 자신일 때(목록 상자를 고른 경우) 대상 선택 방식은 spec에서 확정한다.
- 가정: 새 컨트롤은 좁은 패널에서도 넘치지 않아야 한다(INT-20261224-130822와 같은 기준).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데" / "어떤식으로 적으면 좋을지 placeholder문구를 잘 보여줘야겠네" / "그런거 다 고려해서 /z_skill_intent_create 해줘 너가 시나리오와 경우의수 고려해서" / "위험한거 빼고 있으면 좋고 시나리오 많이해서 intent만들어" (출처: 대화 요청, 2026-12-25) (공통 — INT-20261225-011027)
- D-01: 로컬 해석(토큰 0)을 최대한 넓히고 AI 호출은 사용자가 명시적으로 원할 때만 한다 — 근거: 제품 목적이 토큰 절약 / 폐기 대안: 해석 실패를 모두 AI 미리보기로 보완 (공통 — INT-20261225-011027)
- D-02: 분해 — 그룹 E, 5/16: 배치 컨트롤 분리(전체: A 잘못된 적용 수정 / B 해석 범위 확대 / C 입력 안내 / D AI 자동 호출 방지 / E 배치 컨트롤 / F 자주 쓰는 CSS·정도 선택 / G 배치 후속 / H 상태·화면 크기·위치 / J 반영 결과 확인 / K 실패 문장 로컬 수집 / L 스타일 복사 / M 글자 내용 변경 / N 토큰 이름 해석 / O 앞 요청 이어받기 / P 자동완성 / Q 낮은 대비 경고), 근거: ① 독립 결과·② 단독 완료 가능·⑤ 독립 검증 가능 / 폐기 대안: 단일 intent
- D-03: 위험한 동작은 이 그룹 전체의 범위 밖이다: 사용자 확인 없는 소스 파일 수정, 사용자가 요청하지 않은 외부 전송, 안전 검증 완화, 뜻이 애매한 요청의 추측 적용, 요소 추가·삭제 — 근거: 사용자 지시 "위험한거 빼고" / 폐기 대안: 위험한 동작을 옵션으로 제공 (공통 — INT-20261225-011027)
- 원 요구(추가분): "궁금한게 css 많이사용하는게 flex, grid잖아 이런건 어떻게 사용자들이 요청할거같고 넌 어떻게 이런 요소를 적용할거같아? justify-contents나 align 등 flex 관련 css도 많잖아" → 어시스턴트의 5번째 intent 등록 제안에 사용자 "어"(승인) / "ㅇㅇ gap도 많이쓰지않나" (출처: 대화 요청, 2026-12-25)
- D-04: 컨트롤을 먼저 만들고 문장 해석은 같은 로직 위에 얹는다 — 근거: 대상과 축을 정하는 규칙을 한 곳에 둠 / 폐기 대안: 문장 해석만 확대, AI에만 의존
- D-05: `보기 좋게 배치해줘` 같은 모호한 말은 AI 버튼(INT-20261225-011030)이나 에이전트로 보내고, `너무 붙어 있어`처럼 값이 없는 말은 추측 적용하지 않는다 — 근거: 잘못 적용 방지 / 폐기 대안: 임의 기본값 적용
- D-06: 부모 변경을 확정 시 저장한다. INT-20261224-123630 D-09(사용자 결정 2026-12-24, self 선언만 저장)를 부모에 대해 바꾸는 결정이다 — 근거: 배치는 대부분 부모 변경이라 문장만 전달하면 미리본 값이 사라짐 / 폐기 대안: self만 저장하는 기존 방식 유지. AI가 만든 부모 변경에도 적용할지는 spec에서 확정한다.
- 참조: `packages/embed/lib/style-request/dictionary.ts` `OUT_OF_SCOPE_KEYWORDS`에 `flex`·`gap`·`justify-content`·`align-items`·`간격`·`가로 정렬`·`세로 정렬`이 있다.
- 참조: `packages/embed/lib/style-request/dictionary.ts` `가로`는 `width`, `세로`는 `height` 키워드라 `가로 간격 10px`이 너비 값으로 읽혀 `invalid-value`가 된다(작성 중 파서 실행 확인).
- 참조: `packages/embed/lib/style-request/dictionary.ts` 로컬 속성 17종에 `display`는 있어 `display: flex`는 지금도 선택 요소에 적용된다. `flex-direction`·`gap`·정렬 속성은 없다.
- 참조: `packages/embed/lib/preview/inline-style.ts` 인라인 적용 단계도 로컬 속성 목록(`INLINE_PREVIEW_PROPERTY_SET`)에 없는 속성을 버리므로 목록 확장이 함께 필요하다.
- 참조: `packages/embed/lib/style-request/collect-preview-context.test.ts` 로컬 속성 수 17을 단언하므로 갱신 대상이다.
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts` FR-19 `self 선언만 저장한다. parent·children 은 styleRequest 원문으로 에이전트에 전달된다.`
- 참조: `packages/embed/lib/preview/inline-style.ts` `resolveRelatedTargets` 직계 부모와 직계 자식(최대 50개)을 구하고 html·body 부모는 `parentAllowed: false`
- 참조: `packages/shared/src/style-preview-safety.ts` `STYLE_PREVIEW_PROPERTIES`에 flex·grid·gap·정렬 속성이 이미 있고, `ALLOWED_FUNCTION_RE`에서 `repeat`·`minmax` 함수를 허용한다.
- 참조: `packages/shared/src/schemas/pending-change.ts` `PendingChangeBaseSchema`는 항목당 대상(`reactTarget`)이 하나이고 부모용 필드가 없다.
- 참조: `packages/embed/lib/plain-controls/catalog.ts` 기존 `필드 간격` 컨트롤은 `margin-bottom`을 바꾸므로 gap 컨트롤과 이름을 구분해야 한다.
- 참조: `packages/embed/lib/style-request/parse-style-request.test.ts` `버튼 왼쪽으로 3*3 배열로 해줘`가 로컬에서 실패함을 단언한다. `packages/embed/embed/style-preview-flow.test.tsx`·`e2e/tests/ui/style-preview-llm.spec.ts`·`README.md`도 배열 문장을 AI 호출 예로 쓰므로, 로컬에서 해석되기 시작하면 예문을 바꿔야 할 수 있다.
- 범위 밖·전제: `넘치면 다음 줄로`(flex-wrap), `이것만 오른쪽 끝으로`(margin-left: auto), `남는 공간 다 채워줘`(flex: 1), grid 칸 병합은 INT-20261225-011033에서 처리한다. 화면 크기별 배치는 INT-20261225-011034에서 처리한다. 자유 위치 이동은 범위 밖이다. 예로 든 요청 문장은 어시스턴트의 예상이며 실제 사용자 기록이 아니다.
- 환경·재현: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium). 1차 177문장: 온전 68 / 일부 2 / 잘못 적용 4 / 실패 103. 추가 66문장(기대값 없이 출력 확인): 온전 10 / 일부 1 / 잘못 적용 1 / 나머지 실패. 이 문장들은 어시스턴트가 만든 가상 문장이며 실제 사용자 로그가 아니다. (공통 — INT-20261225-011027)
- 인계 지시: spec에서 부모 변경 저장 방식을 가장 먼저 확정하고, 컨트롤 → 문장 해석 순으로 만든다. INT-20261225-011033가 이 결과에 의존한다. INT-20261225-003526의 `parse-style-request.ts` 분리는 이 그룹 뒤에 하는 것이 안전하다. 권장 순서는 A(INT-20261225-011027) → D(INT-20261225-011030) → C(INT-20261225-011029) → B(INT-20261225-011028) → J(INT-20261225-011035) → K(INT-20261225-011036) → L(INT-20261225-011037) → E(INT-20261225-011031) → F(INT-20261225-011032) → G(INT-20261225-011033) → H(INT-20261225-011034) → P(INT-20261225-011041) → O(INT-20261225-011040) → N(INT-20261225-011039) → M(INT-20261225-011038) → Q(INT-20261225-011042)이다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-011027, INT-20261225-011028, INT-20261225-011029, INT-20261225-011030, INT-20261225-011032, INT-20261225-011033, INT-20261225-011034, INT-20261225-011035, INT-20261225-011036, INT-20261225-011037, INT-20261225-011038, INT-20261225-011039, INT-20261225-011040, INT-20261225-011041, INT-20261225-011042, INT-20261224-123630, INT-20261224-130822, INT-20261225-003526

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 부모 변경 계약·저장·전달 (2026-12-27)
- [x] T-02 [P2] 배치 규칙과 컨트롤 (2026-12-27)
- [x] T-03 [P2] 바뀌는 대상 선택과 표시 (2026-12-27)
- [x] T-04 [P2] 배치 문장 해석과 안내 (2026-12-27)
- [x] T-05 [P2] 브라우저 검증과 문서 (2026-12-27)

## 결과
- 완료일: 2026-12-27. 배치 컨트롤과 문장 해석을 AI 없이 쓰고, 부모 변경도 CSS 값으로 저장해 에이전트에 전달한다(정합성 재판정 `PASS_WITH_NOTES`).
- 관련 E2E 18/18 통과. 번들은 628,405 bytes(상한 737,280)로 처음 추정 5,000보다 많은 약 25,000 bytes가 늘었다.
- 상세: [result.md](result.md)
