---
id: INT-20261225-011040
title: 앞 요청 이어받기
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-29
updated_at: 2026-12-25T01:10:40+09:00
---

# Intent: 앞 요청 이어받기

## 문제 (Problem)
- `조금 더`, `너무 커 조금만 줄여`, `아까 걸로`, `방금 거 취소`처럼 바로 앞 변경을 가리키는 말을 알아듣지 못한다. 사용자는 속성과 값을 처음부터 다시 적어야 한다.
- 영향: 미리보기를 보며 조금씩 조정하는 사용자.

## 제안 결과 (Proposed outcome)
- 위 표현을 직전에 적용한 속성 기준으로 해석한다. 토큰 0.
- 같은 요소에서만 이어받고 요소를 바꾸면 초기화한다.
- 직전 변경이 없으면 적용 0건과 안내를 보여 준다.

- 시나리오 25개: [scenarios.md](scenarios.md)

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널에서 자연어 스타일 요청을 쓰는 사람.
- 모듈: `packages/embed/lib/style-request/parse-style-request.ts`, `packages/embed/lib/style-request/use-style-request-preview.ts`, `packages/embed/components/StyleRequestInput.tsx`.

## 제약 (Constraints)
- `packages/embed/lib/style-request/parse-style-request.ts`의 `parseStyleRequest`는 문장만 받는 함수이고 `packages/embed/lib/style-request/dictionary.ts` 해석은 결정적이다. 직전 변경은 훅에서 다루고, 문장만으로 결과가 정해지는 기존 해석은 바꾸지 않는다.
- embed 번들 상한 준수: `packages/embed/scripts/build-embed.mjs:18` `SIZE_LIMIT_BYTES = 570 * 1024`(583,680 bytes), 현재 `packages/embed/dist/inspector.iife.js` 565473 bytes, 여유 18,207 bytes(이 그룹의 여러 intent가 함께 쓴다).
- 검증: `pnpm --filter @csspicker/embed test`(AGENTS.md §4.7).
- 가정: 속성별 증감 폭은 spec에서 표로 확정한다.
- 가정: 색처럼 "조금 더"의 뜻이 정해지지 않는 속성의 처리는 spec에서 확정한다.
- 가정: 직전 변경은 메모리에만 두고 새로고침하면 초기화한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데" / "어떤식으로 적으면 좋을지 placeholder문구를 잘 보여줘야겠네" / "그런거 다 고려해서 /z_skill_intent_create 해줘 너가 시나리오와 경우의수 고려해서" / "위험한거 빼고 있으면 좋고 시나리오 많이해서 intent만들어" (출처: 대화 요청, 2026-12-25) (공통 — INT-20261225-011027)
- D-01: 로컬 해석(토큰 0)을 최대한 넓히고 AI 호출은 사용자가 명시적으로 원할 때만 한다 — 근거: 제품 목적이 토큰 절약 / 폐기 대안: 해석 실패를 모두 AI 미리보기로 보완 (공통 — INT-20261225-011027)
- D-02: 분해 — 그룹 O, 14/16: 앞 요청 이어받기 분리(전체: A 잘못된 적용 수정 / B 해석 범위 확대 / C 입력 안내 / D AI 자동 호출 방지 / E 배치 컨트롤 / F 자주 쓰는 CSS·정도 선택 / G 배치 후속 / H 상태·화면 크기·위치 / J 반영 결과 확인 / K 실패 문장 로컬 수집 / L 스타일 복사 / M 글자 내용 변경 / N 토큰 이름 해석 / O 앞 요청 이어받기 / P 자동완성 / Q 낮은 대비 경고), 근거: ① 독립 결과·② 단독 완료 가능·⑤ 독립 검증 가능 / 폐기 대안: 단일 intent
- D-03: 위험한 동작은 이 그룹 전체의 범위 밖이다: 사용자 확인 없는 소스 파일 수정, 사용자가 요청하지 않은 외부 전송, 안전 검증 완화, 뜻이 애매한 요청의 추측 적용, 요소 추가·삭제 — 근거: 사용자 지시 "위험한거 빼고" / 폐기 대안: 위험한 동작을 옵션으로 제공 (공통 — INT-20261225-011027)
- 원 요구(추가분): "더!! 생각나는거 없어?" → 어시스턴트가 추가 기능을 제안 → "5,6,7,8,9도 해줘" (출처: 대화 요청, 2026-12-25)
- D-04: 직전에 여러 속성이 바뀌었으면 추측하지 않고 어떤 속성인지 고르게 한다 — 근거: 잘못 적용 방지 / 폐기 대안: 마지막 속성만 이어받기
- 참조: `packages/embed/lib/style-request/dictionary.ts:150` `AMBIGUOUS_EXPRESSIONS`에 `조금 더`·`더 크게`가 있어 지금은 실패로 처리한다. `packages/embed/lib/style-request/parse-style-request.test.ts:67`·`:1127`이 이를 단언한다. 직전 변경이 없을 때의 실패는 유지한다.
- 참조: 기존 되돌리기 기능은 두 가지다. `packages/embed/lib/edit-store/dom-move.ts:84-90` Ctrl/Cmd+Z는 DOM 이동 전용이고, `packages/embed/lib/edit-store/selectors.ts:70` `canUndoItem`은 큐 항목 단위 취소다.
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts` `cancel`은 현재 미리보기 전체를 취소한다. 확정 전 스타일 미리보기의 단계별 이력은 없으므로 `아까 걸로`에는 새 이력이 필요하고, `방금 거 취소`는 이 취소 동작과 겹치는지 spec에서 정한다.
- 범위 밖·전제: DOM 이동·전송된 큐 항목 되돌리기(기존 기능 유지), 여러 요소에 걸친 이어받기, 긴 대화 이력. 이 기능은 어시스턴트의 제안이며 실제 사용자 데이터에 근거한 것이 아니다.
- 환경·재현: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium). 1차 177문장: 온전 68 / 일부 2 / 잘못 적용 4 / 실패 103. 추가 66문장(기대값 없이 출력 확인): 온전 10 / 일부 1 / 잘못 적용 1 / 나머지 실패. 이 문장들은 어시스턴트가 만든 가상 문장이며 실제 사용자 로그가 아니다. (공통 — INT-20261225-011027)
- 인계 지시: INT-20261225-011028의 상대 표현(유형 9) 뒤에 진행한다. 이어받을 수 있는 속성과 증감 폭 표를 spec에서 먼저 확정한다. 권장 순서는 A(INT-20261225-011027) → D(INT-20261225-011030) → C(INT-20261225-011029) → B(INT-20261225-011028) → J(INT-20261225-011035) → K(INT-20261225-011036) → L(INT-20261225-011037) → E(INT-20261225-011031) → F(INT-20261225-011032) → G(INT-20261225-011033) → H(INT-20261225-011034) → P(INT-20261225-011041) → O(INT-20261225-011040) → N(INT-20261225-011039) → M(INT-20261225-011038) → Q(INT-20261225-011042)이다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-011027, INT-20261225-011028, INT-20261225-011029, INT-20261225-011030, INT-20261225-011031, INT-20261225-011032, INT-20261225-011033, INT-20261225-011034, INT-20261225-011035, INT-20261225-011036, INT-20261225-011037, INT-20261225-011038, INT-20261225-011039, INT-20261225-011041, INT-20261225-011042

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 이어받기 판정·값 계산 (2026-12-29)
- [x] T-02 [P2] 요청 이력 관리와 미리보기 훅 연결 (depends: T-01) (2026-12-29)
- [x] T-03 [P2] 고르기 버튼·안내 화면과 번들·실화면 확인 (depends: T-02) (2026-12-29)

## 결과
- 완료일: 2026-12-29. `조금 더`·`아까 걸로`·`방금 거 말고 X` 같은 말을 AI 없이 바로 앞 변경에 이어서 해석하고, 결과를 뜻이 분명한 문장으로 전달한다(1-pass `FAIL` 2건 수정 뒤 재판정 `PASS_WITH_NOTES`).
- 번들은 705,891 bytes(상한 737,280)로 17,564 bytes 늘었다. 거절된 이어받는 말이 전달 문장에 섞일 수 있는 한계가 남는다.
- 상세: [result.md](result.md)
