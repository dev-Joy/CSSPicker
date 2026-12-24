---
id: INT-20261225-011033
title: 배치 후속(줄바꿈·한쪽 밀기·채우기·칸 병합)
status: planned
priority: P2
created: 2026-12-25
updated: 2026-12-25
updated_at: 2026-12-25T01:10:33+09:00
---

# Intent: 배치 후속(줄바꿈·한쪽 밀기·채우기·칸 병합)

## 문제 (Problem)
- INT-20261225-011031의 1차 4종만으로는 `넘치면 다음 줄로`, `이것만 오른쪽 끝으로`, `남는 공간 다 채워줘`, `이건 두 칸 차지하게`, `이것만 가운데로`를 처리하지 못한다.
- 영향: 여러 요소 중 하나만 다르게 배치하려는 사용자.

## 제안 결과 (Proposed outcome)
- 아래 요청을 컨트롤과 문장 해석 모두에서 지원한다. 토큰 0.

| 요청(예상 문장) | 바뀌는 대상 | 결과 |
| :--- | :--- | :--- |
| `넘치면 다음 줄로` | 부모 | `flex-wrap: wrap` |
| `이것만 오른쪽 끝으로` | 선택 요소(가로 flex 안) | `margin-left: auto` |
| `남는 공간 다 채워줘` | 선택 요소(가로 flex 안) | `flex: 1` |
| `두 칸 차지하게` | 선택 요소(grid 안) | `grid-column: span 2` |
| `이것만 위/가운데/아래로` | 선택 요소 | 방향에 맞게 `align-self` |

- 부모가 flex/grid가 아니면 적용됨으로 표시하지 않고 먼저 배치를 고르도록 안내한다.

- 시나리오 23개: [scenarios.md](scenarios.md)

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널에서 배치를 세밀하게 바꾸려는 사람.
- 모듈: INT-20261225-011031가 만드는 배치 컨트롤·해석 로직, `packages/embed/lib/style-request/dictionary.ts`, `packages/embed/lib/style-request/parse-style-request.ts`, `packages/embed/lib/preview/inline-style.ts`.

## 제약 (Constraints)
- INT-20261225-011031의 대상 선택과 부모 변경 저장 구조에 의존한다. 먼저 구현할 수 없다.
- html·body 부모는 바꾸지 않는다(`packages/embed/lib/preview/inline-style.ts:146` `resolveRelatedTargets`).
- 한쪽 여백(`margin-left`)을 바꿀 때 기존 `margin` 단축 속성을 덮어쓰지 않는다.
- embed 번들 상한 준수: `packages/embed/scripts/build-embed.mjs:18` `SIZE_LIMIT_BYTES = 570 * 1024`(583,680 bytes), 현재 `packages/embed/dist/inspector.iife.js` 565473 bytes, 여유 18,207 bytes(이 그룹의 여러 intent가 함께 쓴다).
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- 가정: 부모 방향이 세로일 때의 매핑은 spec에서 표로 확정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데" / "어떤식으로 적으면 좋을지 placeholder문구를 잘 보여줘야겠네" / "그런거 다 고려해서 /z_skill_intent_create 해줘 너가 시나리오와 경우의수 고려해서" / "위험한거 빼고 있으면 좋고 시나리오 많이해서 intent만들어" (출처: 대화 요청, 2026-12-25) (공통 — INT-20261225-011027)
- D-01: 로컬 해석(토큰 0)을 최대한 넓히고 AI 호출은 사용자가 명시적으로 원할 때만 한다 — 근거: 제품 목적이 토큰 절약 / 폐기 대안: 해석 실패를 모두 AI 미리보기로 보완 (공통 — INT-20261225-011027)
- D-02: 분해 — 그룹 G, 7/16: 배치 후속 분리(전체: A 잘못된 적용 수정 / B 해석 범위 확대 / C 입력 안내 / D AI 자동 호출 방지 / E 배치 컨트롤 / F 자주 쓰는 CSS·정도 선택 / G 배치 후속 / H 상태·화면 크기·위치 / J 반영 결과 확인 / K 실패 문장 로컬 수집 / L 스타일 복사 / M 글자 내용 변경 / N 토큰 이름 해석 / O 앞 요청 이어받기 / P 자동완성 / Q 낮은 대비 경고), 근거: ① 독립 결과·⑤ 결과별 검증 가능. INT-20261225-011031의 저장·대상 선택 구조에 의존하지만 E만으로 가치가 완결되고 E의 1차 범위를 작게 유지하려고 분리 / 폐기 대안: 단일 intent
- D-03: 위험한 동작은 이 그룹 전체의 범위 밖이다: 사용자 확인 없는 소스 파일 수정, 사용자가 요청하지 않은 외부 전송, 안전 검증 완화, 뜻이 애매한 요청의 추측 적용, 요소 추가·삭제 — 근거: 사용자 지시 "위험한거 빼고" / 폐기 대안: 위험한 동작을 옵션으로 제공 (공통 — INT-20261225-011027)
- 원 요구(추가분): "더 추가해줘 너가 말한것들" (출처: 대화 요청, 2026-12-25)
- D-04: 순서 변경은 새로 만들지 않고 기존 DOM 이동 기능을 쓴다 — 근거: 이미 있는 기능 / 폐기 대안: `order` 속성으로 순서 바꾸기
- 참조: `packages/shared/src/style-preview-safety.ts:30`·`:33`·`:35`·`:45`·`:66`에 `grid-column`·`flex`·`flex-wrap`·`align-self`·`margin-left`가 이미 허용돼 있다.
- 참조: `packages/embed/lib/style-request/dictionary.ts:4` 로컬 속성 17종에는 위 속성이 없고 `:72` 범위 밖 목록에 `flex`·`flex-wrap`·`margin-left`가 있다.
- 참조: `packages/embed/lib/overlay/dom-move-controller.ts` 기존 DOM 이동 기능(순서 변경 담당)
- 범위 밖·전제: 자유 위치 드래그 이동, grid 영역 이름 지정, 요소 순서 변경(기존 DOM 이동 기능 사용). 예로 든 요청 문장은 어시스턴트의 예상이며 실제 사용자 기록이 아니다.
- 환경·재현: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium). 1차 177문장: 온전 68 / 일부 2 / 잘못 적용 4 / 실패 103. 추가 66문장(기대값 없이 출력 확인): 온전 10 / 일부 1 / 잘못 적용 1 / 나머지 실패. 이 문장들은 어시스턴트가 만든 가상 문장이며 실제 사용자 로그가 아니다. (공통 — INT-20261225-011027)
- 인계 지시: INT-20261225-011031 완료 뒤에만 시작한다. 방향별 매핑 표를 spec에서 먼저 확정한다. 권장 순서는 A(INT-20261225-011027) → D(INT-20261225-011030) → C(INT-20261225-011029) → B(INT-20261225-011028) → J(INT-20261225-011035) → K(INT-20261225-011036) → L(INT-20261225-011037) → E(INT-20261225-011031) → F(INT-20261225-011032) → G(INT-20261225-011033) → H(INT-20261225-011034) → P(INT-20261225-011041) → O(INT-20261225-011040) → N(INT-20261225-011039) → M(INT-20261225-011038) → Q(INT-20261225-011042)이다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-011027, INT-20261225-011028, INT-20261225-011029, INT-20261225-011030, INT-20261225-011031, INT-20261225-011032, INT-20261225-011034, INT-20261225-011035, INT-20261225-011036, INT-20261225-011037, INT-20261225-011038, INT-20261225-011039, INT-20261225-011040, INT-20261225-011041, INT-20261225-011042, INT-20261224-130822

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] (착수 시 분해 예정)
