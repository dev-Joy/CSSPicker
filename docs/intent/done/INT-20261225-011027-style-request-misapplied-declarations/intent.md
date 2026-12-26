---
id: INT-20261225-011027
title: 테두리·상대 크기 요청이 잘못 적용되는 문제 수정
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-26
updated_at: 2026-12-25T01:10:27+09:00
---

# Intent: 테두리·상대 크기 요청이 잘못 적용되는 문제 수정

## 문제 (Problem)
- 테두리의 색·두께·모양 중 하나만 바꿔 달라고 하면 나머지 값까지 바뀌거나 테두리가 사라진다. 패널은 모두 "미리보기 적용됨: 1개 속성"으로 표시해 사용자는 요청대로 된 것으로 안다.
- 실화면 측정(적용 전 `1px solid rgb(8, 145, 178)`):

| 요청 | 파서 출력 | 적용 후 | 결과 |
| :--- | :--- | :--- | :--- |
| `테두리 빨간색으로 해줘`(및 `테두리 빨간색`) | `border: red` | `0px none` | 있던 테두리가 사라짐 |
| `테두리 두껍게` | `border: thick` | `0px none` | 사라짐 |
| `테두리 점선으로` | `border: dotted` | `3px dotted rgb(15, 23, 42)` | 두께와 색이 바뀜 |
| `테두리색 빨간색`(비교) | `border-color: red` | `1px solid rgb(255, 0, 0)` | 정상 |

- `글자 2px 크게`는 `font-size: 1.25em`이 된다(2px 키우기가 아님, 파서 출력 확인).
- `패딩 5px 크게`는 `padding: 5px; font-size: 1.25em`이 된다. 말하지 않은 글자 크기까지 바뀐다(작성 중 파서 출력 확인).
- 영향: 자연어 스타일 요청을 쓰는 사용자. 확정하면 잘못된 값이 편집 큐에 저장된다.

## 제안 결과 (Proposed outcome)
- 색만, 두께만, 모양만 말하면 각각 `border-color`, `border-width`, `border-style`만 바뀐다.
- 두께·모양·색을 모두 말하면 지금처럼 `border`로 적용된다.
- 알아들은 말의 일부를 버리고 적용하지 않는다. 버리는 말이 있으면 실패로 표시한다.
- 시나리오에서 잘못 적용이 0건이다.

- 시나리오 15개: [scenarios.md](scenarios.md)

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널에서 자연어 스타일 요청을 쓰는 사람.
- 모듈: `packages/embed/lib/style-request/parse-style-request.ts`, `packages/embed/lib/style-request/parse-style-request.test.ts`.

## 제약 (Constraints)
- 기존 안전 검증(`validateSafePreviewDeclaration`)을 그대로 거친다. 외부 의존성은 추가하지 않는다.
- embed 번들 상한 준수: `packages/embed/scripts/build-embed.mjs` `SIZE_LIMIT_BYTES = 570 * 1024`(583,680 bytes), 현재 `packages/embed/dist/inspector.iife.js` 565473 bytes, 여유 18,207 bytes(이 그룹의 여러 intent가 함께 쓴다).
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- 가정: 두 값만 있는 경우(`1px 회색`)의 출력은 spec에서 확정한다.
- 가정: 원래 테두리가 없던 요소에서도 보이는 결과를 내는 방식은 spec에서 확정한다. `border-color`만 바꾸면 테두리가 없는 요소에서는 아무것도 보이지 않는다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데" / "어떤식으로 적으면 좋을지 placeholder문구를 잘 보여줘야겠네" / "그런거 다 고려해서 /z_skill_intent_create 해줘 너가 시나리오와 경우의수 고려해서" / "위험한거 빼고 있으면 좋고 시나리오 많이해서 intent만들어" (출처: 대화 요청, 2026-12-25)
- D-01: 로컬 해석(토큰 0)을 최대한 넓히고 AI 호출은 사용자가 명시적으로 원할 때만 한다 — 근거: 제품 목적이 토큰 절약 / 폐기 대안: 해석 실패를 모두 AI 미리보기로 보완
- D-02: 분해 — 그룹 A, 1/16: 잘못된 적용 수정 분리(전체: A 잘못된 적용 수정 / B 해석 범위 확대 / C 입력 안내 / D AI 자동 호출 방지 / E 배치 컨트롤 / F 자주 쓰는 CSS·정도 선택 / G 배치 후속 / H 상태·화면 크기·위치 / J 반영 결과 확인 / K 실패 문장 로컬 수집 / L 스타일 복사 / M 글자 내용 변경 / N 토큰 이름 해석 / O 앞 요청 이어받기 / P 자동완성 / Q 낮은 대비 경고), 근거: ① 독립 결과·② 단독 완료 가능·⑤ 독립 검증 가능 / 폐기 대안: 단일 intent
- D-03: 위험한 동작은 이 그룹 전체의 범위 밖이다: 사용자 확인 없는 소스 파일 수정, 사용자가 요청하지 않은 외부 전송, 안전 검증 완화, 뜻이 애매한 요청의 추측 적용, 요소 추가·삭제 — 근거: 사용자 지시 "위험한거 빼고" / 폐기 대안: 위험한 동작을 옵션으로 제공
- 참조: `packages/embed/lib/style-request/parse-style-request.ts` `parseBorderValue` — 두께·스타일·색 중 일부만 있어도 이어 붙여 `border` 값으로 돌려준다. 단축 속성은 빠진 값을 초기값(style none)으로 되돌린다.
- 참조: `packages/embed/lib/style-request/parse-style-request.ts` 구절 나누기에서 정성 표현(`크게`)을 만나면 앞부분을 별도 구절로 나눈다. `글자 2px 크게`는 `글자 2px`(`font-size: 2px`)과 `크게`(`font-size: 1.25em`)로 갈라진다.
- 참조: `packages/embed/lib/style-request/parse-style-request.ts` `parseStyleRequest`의 `byProperty` — 같은 속성이 두 번 나오면 마지막 값만 남긴다. 그래서 `2px`가 사라지고 `1.25em`만 적용된다.
- 참조: `packages/embed/lib/style-request/parse-style-request.test.ts` 테두리 단축 값 단언은 `테두리 2px solid 빨강` → `2px solid red`(세 값 모두)뿐이다. `border: red`·`border: thick`·`border: dotted`를 단언하는 기존 테스트는 찾지 못했다.
- 범위 밖·전제: 문장을 더 많이 알아듣게 하는 일은 INT-20261225-011028 소관이다. `글자색 빨강, 글자색 파랑`처럼 같은 속성을 일부러 두 번 말하면 마지막 값을 쓰는 현재 동작을 유지한다.
- 환경·재현: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium). 1차 177문장: 온전 68 / 일부 2 / 잘못 적용 4 / 실패 103. 추가 66문장(기대값 없이 출력 확인): 온전 10 / 일부 1 / 잘못 적용 1 / 나머지 실패. 이 문장들은 어시스턴트가 만든 가상 문장이며 실제 사용자 로그가 아니다.
- 인계 지시: 이 intent를 가장 먼저 구현한다. 위 표의 문장과 `글자 2px 크게`·`패딩 5px 크게`를 실패하는 단위 테스트로 먼저 추가한다. 권장 순서는 A(INT-20261225-011027) → D(INT-20261225-011030) → C(INT-20261225-011029) → B(INT-20261225-011028) → J(INT-20261225-011035) → K(INT-20261225-011036) → L(INT-20261225-011037) → E(INT-20261225-011031) → F(INT-20261225-011032) → G(INT-20261225-011033) → H(INT-20261225-011034) → P(INT-20261225-011041) → O(INT-20261225-011040) → N(INT-20261225-011039) → M(INT-20261225-011038) → Q(INT-20261225-011042)이다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-011028, INT-20261225-011029, INT-20261225-011030, INT-20261225-011031, INT-20261225-011032, INT-20261225-011033, INT-20261225-011034, INT-20261225-011035, INT-20261225-011036, INT-20261225-011037, INT-20261225-011038, INT-20261225-011039, INT-20261225-011040, INT-20261225-011041, INT-20261225-011042, INT-20261225-003526

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 파서의 테두리 나누기와 숫자+크기 표현 실패 처리(잘못된 적용 0건) (2026-12-26)
- [x] T-02 [P2] 테두리가 없는 요소의 적용 제외와 안내 (2026-12-26)

## 결과
- 완료일: 2026-12-26. 테두리는 말한 값만 바꾸고, 숫자에 크기 표현이 붙은 모호한 말은 실패로 안내한다. 177문장의 잘못 적용은 4건에서 0건이 됐다.
- 상세: [result.md](result.md)
