---
id: INT-20261225-011029
title: 스타일 요청 입력란 안내·실패 문구 개선
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-26
updated_at: 2026-12-25T01:10:29+09:00
---

# Intent: 스타일 요청 입력란 안내·실패 문구 개선

## 문제 (Problem)
- 입력란 예시가 `예: 배경색을 토마토색으로` 하나뿐이라 여러 개를 어떻게 적는지 알 수 없다.
- 실패 문구가 `해석하지 못한 값`·`상대·모호한 표현`·`안전 검증 거부`처럼 이유만 말하고 다음에 할 일을 알려 주지 않는다.
- 사용자가 적은 `왼쪽으로 이동하고 3×3배열에 글자 좀 크게하고 글자색은 파랗고 버튼색 초록색이고`는 통째로 실패했다. 쉼표로 나누고 `글자 크게`로 줄이자 3개가 적용됐다(실화면).
- 영향: 자연어 스타일 요청을 처음 쓰는 사용자.

## 제안 결과 (Proposed outcome)
- placeholder가 `예: 글자색 파란색, 배경색 초록색, 글자 크게`이다.
- 입력란 아래에 `여러 개는 쉼표(,)로 나눠 적어주세요`가 항상 보인다.
- 실패 이유마다 고쳐 쓰는 예시를 보여 준다. 예: `이 표현은 바로 미리보기할 수 없어요. "글자 크게"처럼 짧게 적어보세요`
- 미리보기에 실패해도 전송하면 문장이 에이전트에 전달된다는 점을 쉬운 말로 알린다. 전달되지 않는 경우에는 그렇게 표시하지 않는다.
- 화면에는 실제로 되는 예시만 나오며, 예시 문장은 파서 테스트로 보장한다.

- 시나리오 15개: [scenarios.md](scenarios.md)

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널에서 자연어 스타일 요청을 쓰는 사람, 특히 첫 사용자.
- 모듈: `packages/embed/components/StyleRequestInput.tsx`, `packages/embed/components/StyleRequestInput.test.tsx`, `packages/embed/components/EditPanel.test.tsx`, `packages/embed/embed/InspectorPanel.test.tsx`, `packages/embed/lib/style-request/parse-style-request.test.ts`.

## 제약 (Constraints)
- 예시 문장은 현재 파서에서 되는 것만 쓴다. INT-20261225-011028에 의존하지 않는다.
- embed 번들 상한 준수: `packages/embed/scripts/build-embed.mjs` `SIZE_LIMIT_BYTES = 570 * 1024`(583,680 bytes), 현재 `packages/embed/dist/inspector.iife.js` 565473 bytes, 여유 18,207 bytes(이 그룹의 여러 intent가 함께 쓴다).
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- 가정: 눌러서 넣는 예시 버튼은 spec에서 필요한지 검토한다.
- 가정: README 5.5(`README.md`) 설명 갱신이 필요한지는 spec에서 정한다.
- 가정: 안전 거부(`safety-rejected`)와 잘못된 값(`invalid-value`)은 `deferredToAgent: false`이고 README도 안전 거부는 에이전트에 전달하지 않는다고 적는다. 입력 원문이 실제 전송 항목에 남는지는 확인하지 않았으므로 spec에서 확인한 뒤 전달 안내의 적용 대상을 정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데" / "어떤식으로 적으면 좋을지 placeholder문구를 잘 보여줘야겠네" / "그런거 다 고려해서 /z_skill_intent_create 해줘 너가 시나리오와 경우의수 고려해서" / "위험한거 빼고 있으면 좋고 시나리오 많이해서 intent만들어" (출처: 대화 요청, 2026-12-25) (공통 — INT-20261225-011027)
- D-01: 로컬 해석(토큰 0)을 최대한 넓히고 AI 호출은 사용자가 명시적으로 원할 때만 한다 — 근거: 제품 목적이 토큰 절약 / 폐기 대안: 해석 실패를 모두 AI 미리보기로 보완 (공통 — INT-20261225-011027)
- D-02: 분해 — 그룹 C, 3/16: 입력 안내 분리(전체: A 잘못된 적용 수정 / B 해석 범위 확대 / C 입력 안내 / D AI 자동 호출 방지 / E 배치 컨트롤 / F 자주 쓰는 CSS·정도 선택 / G 배치 후속 / H 상태·화면 크기·위치 / J 반영 결과 확인 / K 실패 문장 로컬 수집 / L 스타일 복사 / M 글자 내용 변경 / N 토큰 이름 해석 / O 앞 요청 이어받기 / P 자동완성 / Q 낮은 대비 경고), 근거: ① 독립 결과·② 단독 완료 가능·⑤ 독립 검증 가능 / 폐기 대안: 단일 intent
- D-03: 위험한 동작은 이 그룹 전체의 범위 밖이다: 사용자 확인 없는 소스 파일 수정, 사용자가 요청하지 않은 외부 전송, 안전 검증 완화, 뜻이 애매한 요청의 추측 적용, 요소 추가·삭제 — 근거: 사용자 지시 "위험한거 빼고" / 폐기 대안: 위험한 동작을 옵션으로 제공 (공통 — INT-20261225-011027)
- D-04: 별도 사용자 설명서는 만들지 않는다 — 근거: 입력 중 설명서를 찾아보지 않음 / 폐기 대안: 사용자 설명서
- 참조: `packages/embed/components/StyleRequestInput.tsx` `placeholder="예: 배경색을 토마토색으로"`
- 참조: `packages/embed/components/StyleRequestInput.tsx` 착수 전 `FAILURE_REASON_LABELS`에 실패 이유 5종 문구, 실패 문장 옆에 이유와 ` (에이전트 전달)` 표시
- 참조: `packages/embed/components/StyleRequestInput.tsx` 적용된 속성이 없으면 `확정` 버튼이 비활성이다. 전부 실패한 경우의 안내에는 "확정"이 아니라 "전송"을 써야 한다.
- 참조: `packages/embed/components/StyleRequestInput.tsx` 현재 항상 보이는 안내는 `선택한 요소의 스타일 변경만 요청할 수 있어요`
- 참조: 파서 실행 확인 — `글자색 파란색, 배경색 초록색, 글자 크게` → `color: blue; background-color: green; font-size: 1.25em`, 실패 0건
- 참조: 문구를 단언하는 테스트 `packages/embed/components/StyleRequestInput.test.tsx`, `packages/embed/components/EditPanel.test.tsx`, `packages/embed/embed/InspectorPanel.test.tsx`
- 참조: INT-20261224-130819(용어·첫 사용 안내)와 INT-20261224-130820(오류 메시지)의 대상 파일에 `StyleRequestInput.tsx`가 없어 같은 줄을 고치지 않는다. 다만 130819의 용어집과 130820의 "실패 문구에 다음 행동 1줄" 원칙에 문구를 맞춘다.
- 범위 밖·전제: 파서가 알아듣는 문장을 늘리는 일(INT-20261225-011028), `AI로 미리보기` 버튼(INT-20261225-011030), 입력 중 추천(INT-20261225-011041), 다른 화면의 용어·오류 문구(INT-20261224-130819·INT-20261224-130820).
- 환경·재현: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium). 1차 177문장: 온전 68 / 일부 2 / 잘못 적용 4 / 실패 103. 추가 66문장(기대값 없이 출력 확인): 온전 10 / 일부 1 / 잘못 적용 1 / 나머지 실패. 이 문장들은 어시스턴트가 만든 가상 문장이며 실제 사용자 로그가 아니다. (공통 — INT-20261225-011027)
- 인계 지시: INT-20261225-011030가 같은 파일에 버튼과 안내를 더하므로 그 뒤에 진행한다. 예시 문장을 파서 테스트로 고정한 뒤 문구를 바꾼다. 권장 순서는 A(INT-20261225-011027) → D(INT-20261225-011030) → C(INT-20261225-011029) → B(INT-20261225-011028) → J(INT-20261225-011035) → K(INT-20261225-011036) → L(INT-20261225-011037) → E(INT-20261225-011031) → F(INT-20261225-011032) → G(INT-20261225-011033) → H(INT-20261225-011034) → P(INT-20261225-011041) → O(INT-20261225-011040) → N(INT-20261225-011039) → M(INT-20261225-011038) → Q(INT-20261225-011042)이다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-011027, INT-20261225-011028, INT-20261225-011030, INT-20261225-011031, INT-20261225-011032, INT-20261225-011033, INT-20261225-011034, INT-20261225-011035, INT-20261225-011036, INT-20261225-011037, INT-20261225-011038, INT-20261225-011039, INT-20261225-011040, INT-20261225-011041, INT-20261225-011042, INT-20261224-130819, INT-20261224-130820, INT-20261224-130822

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 화면 예시를 파서 테스트로 고정 (2026-12-26)
- [x] T-02 [P2] 쉼표 안내와 이유별 실패 묶음 표시 (2026-12-26)
- [x] T-03 [P2] README 변경과 320px·번들 확인 (2026-12-26)

## 결과
- 완료일: 2026-12-26. 입력란에 쉼표 안내를 항상 보이고, 실패를 이유별로 묶어 고쳐 쓰는 예시와 에이전트 전달 여부를 알린다.
- 스크린리더의 실제 낭독은 확인하지 않았다.
- 상세: [result.md](result.md)
