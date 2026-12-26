---
id: INT-20261225-011032
title: 자주 쓰는 CSS 추가와 정도 선택 버튼
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-27
updated_at: 2026-12-25T01:10:32+09:00
---

# Intent: 자주 쓰는 CSS 추가와 정도 선택 버튼

## 문제 (Problem)
- 로컬 미리보기 속성은 17종뿐이라 자주 쓰는 `line-height`, `letter-spacing`, `text-decoration`, `margin-top`, `max-width`, `overflow`, `object-fit` 등을 처리하지 못한다.
- 파서 실행에서 `줄간격 넓게`·`자간 좁게`·`밑줄 그어줘`·`위쪽 여백 10px`·`위아래 여백 10px`·`그림자 넣어줘`·`여백 넓게`가 모두 실패했다. `그라데이션 배경`도 범위 밖 목록에 있어 실패한다.
- 영향: 줄간격·여백·그림자처럼 흔한 요소를 바꾸려는 사용자.

## 제안 결과 (Proposed outcome)
- ① 속성 추가: 줄간격(`line-height`), 자간(`letter-spacing`), 밑줄(`text-decoration`), 한쪽·양쪽 여백(`padding`/`margin`의 top·right·bottom·left), 최대 너비(`max-width`). `줄간격`·`자간`·`글자 간격`은 여기서 해석한다.
- ② 정도가 애매한 말(`그림자 살짝`, `여백 넓게`, `둥글게`)에는 `약하게 / 보통 / 강하게` 선택 버튼을 보여 주고 누르면 즉시 미리보기한다. 대상은 그림자, 여백, 둥글기다. 토큰 0.
- ③ 정해진 CSS 묶음을 적용한다.

| 요청(예상 문장) | 결과 |
| :--- | :--- |
| `길면 ... 처리해줘` | `overflow: hidden; text-overflow: ellipsis; white-space: nowrap` |
| `스크롤되게` | `overflow: auto` |
| `사진 안 찌그러지게` | `object-fit`(cover/contain 선택은 spec에서 확정) |
| `그라데이션 배경` | 방향(위아래/좌우/대각선)과 색 2개를 고르게 한 뒤 적용 |

- ④ 그라데이션의 색이나 방향을 말하지 않으면 추측 적용하지 않고 고르게 한다.

- 시나리오 25개: [scenarios.md](scenarios.md)

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널에서 자연어 스타일 요청을 쓰는 사람.
- 모듈: `packages/embed/lib/style-request/dictionary.ts`, `packages/embed/lib/style-request/parse-style-request.ts`, `packages/embed/lib/preview/inline-style.ts`, `packages/embed/components/StyleRequestInput.tsx`.
- 공유(변경이 필요한 경우): `packages/shared/src/style-preview-safety.ts`.

## 제약 (Constraints)
- 로컬 미리보기가 쓰는 `validateSafePreviewDeclaration`은 속성 이름 형식과 위험 구문만 보고 허용 목록은 쓰지 않는다(`packages/shared/src/css-safety.ts`). 로컬 허용 목록은 embed의 `INLINE_PREVIEW_PROPERTIES`다(`packages/embed/lib/style-request/parse-style-request.ts`, `packages/embed/lib/preview/inline-style.ts`).
- AI 선언용 `validateStylePreviewDeclaration`은 `packages/shared/src/style-preview-safety.ts` `STYLE_PREVIEW_PROPERTIES`를 먼저 보고 위 검증을 다시 거친다. 이 목록에 `line-height`·`letter-spacing`·`white-space`·`max-width`·한쪽 여백은 있고 `overflow`·`text-overflow`·`text-decoration`·`object-fit`·`background-image`는 없다.
- 기존 테스트가 로컬 속성은 모두 `STYLE_PREVIEW_PROPERTIES`에 있어야 한다고 단언한다(`packages/embed/lib/style-request/collect-preview-context.test.ts`). 없는 속성을 로컬에 더하려면 공유 목록을 넓히거나 이 단언을 바꿔야 하며 spec에서 확정한다.
- 공유 계약을 바꾸면 AGENTS.md §4.2 순서를 따른다: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 `packages/shared`에 반영하고 전체 `pnpm test`·`pnpm typecheck`를 실행한다.
- 안전 검증을 약화하지 않는다. `url()` 금지를 유지한다. `background-image`/`linear-gradient` 허용 방식은 spec에서 확정한다.
- 한쪽 여백을 추가할 때 기존 `padding`/`margin` 단축 속성을 덮어쓰지 않는다(INT-20261225-011027와 같은 원칙).
- embed 번들 상한 준수: `packages/embed/scripts/build-embed.mjs` `SIZE_LIMIT_BYTES = 720 * 1024`(737,280 bytes, 사용자 승인으로 583,680에서 올림).
- 가정: 약하게/보통/강하게의 실제 값은 spec에서 확정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데" / "어떤식으로 적으면 좋을지 placeholder문구를 잘 보여줘야겠네" / "그런거 다 고려해서 /z_skill_intent_create 해줘 너가 시나리오와 경우의수 고려해서" / "위험한거 빼고 있으면 좋고 시나리오 많이해서 intent만들어" (출처: 대화 요청, 2026-12-25) (공통 — INT-20261225-011027)
- D-01: 로컬 해석(토큰 0)을 최대한 넓히고 AI 호출은 사용자가 명시적으로 원할 때만 한다 — 근거: 제품 목적이 토큰 절약 / 폐기 대안: 해석 실패를 모두 AI 미리보기로 보완 (공통 — INT-20261225-011027)
- D-02: 분해 — 그룹 F, 6/16: 자주 쓰는 CSS·정도 선택 분리(전체: A 잘못된 적용 수정 / B 해석 범위 확대 / C 입력 안내 / D AI 자동 호출 방지 / E 배치 컨트롤 / F 자주 쓰는 CSS·정도 선택 / G 배치 후속 / H 상태·화면 크기·위치 / J 반영 결과 확인 / K 실패 문장 로컬 수집 / L 스타일 복사 / M 글자 내용 변경 / N 토큰 이름 해석 / O 앞 요청 이어받기 / P 자동완성 / Q 낮은 대비 경고), 근거: ① 독립 결과·② 단독 완료 가능·⑤ 독립 검증 가능 / 폐기 대안: 단일 intent
- D-03: 위험한 동작은 이 그룹 전체의 범위 밖이다: 사용자 확인 없는 소스 파일 수정, 사용자가 요청하지 않은 외부 전송, 안전 검증 완화, 뜻이 애매한 요청의 추측 적용, 요소 추가·삭제 — 근거: 사용자 지시 "위험한거 빼고" / 폐기 대안: 위험한 동작을 옵션으로 제공 (공통 — INT-20261225-011027)
- 원 요구(추가분): "그리고 웹 만들때 자주쓰는 css가 뭐가있지? 그리고 이런걸 어떻게 요청할거같아? 넌 어떻게 반영할거고" → 어시스턴트가 3가지를 묶어 6번째 intent로 제안, 사용자 "ㅇㅇ"(승인) / 그라데이션은 "더 추가해줘 너가 말한것들"로 추가 (출처: 대화 요청, 2026-12-25)
- D-04: 정도가 애매하면 추측 적용하지 않고 고르게 한다. INT-20261225-011028 D-04와 같은 원칙이다 — 근거: 잘못 적용 방지 / 폐기 대안: 임의 기본값 적용, AI 호출
- D-05: 이미 정해진 `둥글게` → 8px 같은 기존 동작은 유지하고, 선택 버튼은 추가로 조절할 수 있게 한다 — 근거: 기존 사용 흐름 보존 / 폐기 대안: `둥글게`도 고르기 전에는 적용하지 않음
- 참조: `packages/embed/lib/style-request/dictionary.ts` `INLINE_PREVIEW_PROPERTIES` 17종
- 참조: `packages/embed/lib/style-request/dictionary.ts` `OUT_OF_SCOPE_KEYWORDS`에 `그라데이션`·`background-image`·`줄간격`·`밑줄`·`line-height`·`letter-spacing`·`text-decoration`·`overflow`·`object-fit`·`max-width`·한쪽 여백 속성이 있다.
- 참조: `packages/embed/lib/style-request/dictionary.ts` `AMBIGUOUS_EXPRESSIONS`의 `넓게`·`좁게`가 `여백 넓게`를 막는다.
- 참조: `docs/intent/_ideas/INBOX.md` IDEA-20261208-232447(여러 선언을 한 번에 바꾸는 프리셋 버튼)과 비슷하지만, 이 intent는 문장에 이어 나오는 정도 선택만 다루며 그 아이디어를 대체하지 않는다.
- 범위 밖·전제: `:hover`·`transition`, `@media` 화면 크기별, `position`·`z-index`는 INT-20261225-011034에서 처리한다. 색 3개 이상·방사형 그라데이션과 배경 사진은 범위 밖이다. 예로 든 요청 문장은 어시스턴트의 예상이며 실제 사용자 기록이 아니다.
- 환경·재현: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium). 1차 177문장: 온전 68 / 일부 2 / 잘못 적용 4 / 실패 103. 추가 66문장(기대값 없이 출력 확인): 온전 10 / 일부 1 / 잘못 적용 1 / 나머지 실패. 이 문장들은 어시스턴트가 만든 가상 문장이며 실제 사용자 로그가 아니다. (공통 — INT-20261225-011027)
- 인계 지시: INT-20261225-011031의 `간격` 해석이 정해진 뒤 진행한다. 허용 목록 처리 방식을 spec에서 먼저 확정한다. 권장 순서는 A(INT-20261225-011027) → D(INT-20261225-011030) → C(INT-20261225-011029) → B(INT-20261225-011028) → J(INT-20261225-011035) → K(INT-20261225-011036) → L(INT-20261225-011037) → E(INT-20261225-011031) → F(INT-20261225-011032) → G(INT-20261225-011033) → H(INT-20261225-011034) → P(INT-20261225-011041) → O(INT-20261225-011040) → N(INT-20261225-011039) → M(INT-20261225-011038) → Q(INT-20261225-011042)이다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-011027, INT-20261225-011028, INT-20261225-011029, INT-20261225-011030, INT-20261225-011031, INT-20261225-011033, INT-20261225-011034, INT-20261225-011035, INT-20261225-011036, INT-20261225-011037, INT-20261225-011038, INT-20261225-011039, INT-20261225-011040, INT-20261225-011041, INT-20261225-011042

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 자주 쓰는 속성과 허용 목록 (2026-12-27)
- [x] T-02 [P2] 정도 선택 버튼 (2026-12-27)
- [x] T-03 [P2] 말줄임·스크롤·이미지 맞춤·그라데이션 (2026-12-27)
- [x] T-04 [P2] 브라우저 검증과 문서 (2026-12-27)

## 결과
- 완료일: 2026-12-27. 자주 쓰는 속성을 AI 없이 해석하고, 정도가 애매한 말은 버튼으로 고르게 한다(정합성 재판정 `PASS_WITH_NOTES`).
- 번들은 639,427 bytes(상한 737,280)로 11,022 bytes 늘었다(처음 추정 3,500). `그림자 넣고 배경 빨강` 같은 일부 문장은 적용 0건과 안내로 남는다.
- 상세: [result.md](result.md)
