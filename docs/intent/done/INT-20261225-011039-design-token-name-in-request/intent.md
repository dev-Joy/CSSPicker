---
id: INT-20261225-011039
title: 프로젝트 색·토큰 이름 해석
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-29
updated_at: 2026-12-25T01:10:39+09:00
---

# Intent: 프로젝트 색·토큰 이름 해석

## 문제 (Problem)
- `메인 색으로`, `기본 글자색으로`처럼 프로젝트에서 정한 이름으로 요청할 수 없다. 사용자가 색값을 직접 적으면 코드에 토큰 대신 임의 색값이 들어갈 수 있다.
- 영향: 디자인 토큰이나 CSS 변수를 쓰는 프로젝트의 사용자.

## 제안 결과 (Proposed outcome)
- 요청에 나온 이름을 프로젝트에 정의된 CSS 변수로 해석해 미리보기한다. 토큰 사용(AI) 0.
- 에이전트에는 색값과 함께 변수 이름을 넘겨 임의 색값이 코드에 들어가지 않게 한다.
- 후보가 여럿이면 고르게 하고 추측 적용하지 않는다.

- 시나리오 22개: [scenarios.md](scenarios.md)

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 사용자, 변경을 받는 에이전트.
- 모듈: `packages/embed/lib/style-request/parse-style-request.ts`, `packages/embed/lib/main-world/css-variables.ts`, `packages/embed/lib/diff/`, `packages/embed/components/EditPanel.tsx`, `packages/daemon/src/runner/prompt-builder.ts`.

## 제약 (Constraints)
- 이미 있는 것은 다시 만들지 않는다. CSS 변수 수집, 값이 같은 토큰을 알려 주는 힌트, 기존 값의 토큰 전달은 구현돼 있다. 이 intent는 부족한 부분인 "이름 → 토큰" 해석과 "바꿀 값의 토큰" 전달만 다룬다.
- 안전 검증을 약화하지 않는다. AI 미리보기의 `var()` 금지는 유지한다.
- 공유 계약을 바꾸면 AGENTS.md §4.2 순서를 따른다: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 `packages/shared`에 반영하고 전체 `pnpm test`·`pnpm typecheck`를 실행한다.
- embed 번들 상한 준수: `packages/embed/scripts/build-embed.mjs:18` `SIZE_LIMIT_BYTES = 570 * 1024`(583,680 bytes), 현재 `packages/embed/dist/inspector.iife.js` 565473 bytes, 여유 18,207 bytes(이 그룹의 여러 intent가 함께 쓴다).
- 가정: 한국어 이름(`메인 색`)과 변수 이름(`--primary`)의 대응표와 수집 상한을 넘는 프로젝트의 처리는 spec에서 확정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데" / "어떤식으로 적으면 좋을지 placeholder문구를 잘 보여줘야겠네" / "그런거 다 고려해서 /z_skill_intent_create 해줘 너가 시나리오와 경우의수 고려해서" / "위험한거 빼고 있으면 좋고 시나리오 많이해서 intent만들어" (출처: 대화 요청, 2026-12-25) (공통 — INT-20261225-011027)
- D-01: 로컬 해석(토큰 0)을 최대한 넓히고 AI 호출은 사용자가 명시적으로 원할 때만 한다 — 근거: 제품 목적이 토큰 절약 / 폐기 대안: 해석 실패를 모두 AI 미리보기로 보완 (공통 — INT-20261225-011027)
- D-02: 분해 — 그룹 N, 13/16: 토큰 이름 해석 분리(전체: A 잘못된 적용 수정 / B 해석 범위 확대 / C 입력 안내 / D AI 자동 호출 방지 / E 배치 컨트롤 / F 자주 쓰는 CSS·정도 선택 / G 배치 후속 / H 상태·화면 크기·위치 / J 반영 결과 확인 / K 실패 문장 로컬 수집 / L 스타일 복사 / M 글자 내용 변경 / N 토큰 이름 해석 / O 앞 요청 이어받기 / P 자동완성 / Q 낮은 대비 경고), 근거: ① 독립 결과·② 단독 완료 가능·⑤ 독립 검증 가능 / 폐기 대안: 단일 intent
- D-03: 위험한 동작은 이 그룹 전체의 범위 밖이다: 사용자 확인 없는 소스 파일 수정, 사용자가 요청하지 않은 외부 전송, 안전 검증 완화, 뜻이 애매한 요청의 추측 적용, 요소 추가·삭제 — 근거: 사용자 지시 "위험한거 빼고" / 폐기 대안: 위험한 동작을 옵션으로 제공 (공통 — INT-20261225-011027)
- 원 요구(추가분): "더!! 생각나는거 없어?" → 어시스턴트가 추가 기능을 제안 → "5,6,7,8,9도 해줘" (출처: 대화 요청, 2026-12-25)
- D-04: 바꿀 값의 토큰 이름은 기존 `matchedToken`과 구분해 전달한다 — 근거: 지금의 `matchedToken`은 바꾸기 전 값이 쓰던 토큰이라 뜻이 다름 / 폐기 대안: `matchedToken`에 새 토큰을 덮어씀. 전달 방식(`after`에 `var(--x)`를 쓰거나 새 필드 추가)은 spec에서 확정한다.
- 참조: `packages/embed/lib/main-world/css-variables.ts:260-276` `authoredTokenOf` 작성된 값이 `var(--x)`일 때 토큰을 붙인다. 이어지는 `matchDesignToken`(`:279`)은 값이 같은 토큰을 찾는다.
- 참조: `packages/embed/lib/diff/baseline.ts:81` 변경의 `matchedToken`은 기존 값(`base`)에서 온다.
- 참조: `packages/shared/src/schemas/css-declaration-diff.ts:11` `matchedToken`, `packages/shared/src/schemas/style-context.ts:46` `cssVariables` 최대 64개
- 참조: `packages/daemon/src/runner/prompt-builder.ts:60` 실행기 프롬프트에 `matchedToken`을 전달하지만 `cssVariables`는 전달하지 않는다.
- 참조: `packages/embed/components/EditPanel.tsx:218-233` `기존 토큰 유지 권장` 힌트 표시. 바꾼 값이 변수 값과 문자열로 같을 때만 나온다(`packages/embed/lib/diff/token-hint.ts`)
- 참조: `packages/daemon/src/style-preview/prompt.ts:21` AI에게 `var()`를 쓰지 말라고 지시한다. `packages/shared/src/style-preview-safety.ts:80` 허용 함수 목록에도 `var`가 없다.
- 참조: 로컬 미리보기가 쓰는 `validateSafePreviewDeclaration`은 `var()`를 따로 막지 않는다(`packages/shared/src/css-safety.ts:122`). 다만 로컬 파서의 색 해석이 `var()` 값을 받지 않는다(`packages/embed/lib/style-request/parse-style-request.ts` `parseColorValue`).
- 범위 밖·전제: 새 토큰 만들기, 토큰 값 자체를 바꾸기, 소스 파일을 읽어 토큰 찾기. 이 기능은 어시스턴트의 제안이며 실제 사용자 데이터에 근거한 것이 아니다.
- 환경·재현: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium). 1차 177문장: 온전 68 / 일부 2 / 잘못 적용 4 / 실패 103. 추가 66문장(기대값 없이 출력 확인): 온전 10 / 일부 1 / 잘못 적용 1 / 나머지 실패. 이 문장들은 어시스턴트가 만든 가상 문장이며 실제 사용자 로그가 아니다. (공통 — INT-20261225-011027)
- 인계 지시: INT-20261225-011028의 색 이름 해석 뒤에 진행한다. 이름 대응표와 바꿀 값의 토큰 전달 방식을 spec에서 먼저 확정한다. 권장 순서는 A(INT-20261225-011027) → D(INT-20261225-011030) → C(INT-20261225-011029) → B(INT-20261225-011028) → J(INT-20261225-011035) → K(INT-20261225-011036) → L(INT-20261225-011037) → E(INT-20261225-011031) → F(INT-20261225-011032) → G(INT-20261225-011033) → H(INT-20261225-011034) → P(INT-20261225-011041) → O(INT-20261225-011040) → N(INT-20261225-011039) → M(INT-20261225-011038) → Q(INT-20261225-011042)이다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-011027, INT-20261225-011028, INT-20261225-011029, INT-20261225-011030, INT-20261225-011031, INT-20261225-011032, INT-20261225-011033, INT-20261225-011034, INT-20261225-011035, INT-20261225-011036, INT-20261225-011037, INT-20261225-011038, INT-20261225-011040, INT-20261225-011041, INT-20261225-011042

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 공유 계약과 에이전트 전달(plan 0~3단계) (2026-12-29)
- [x] T-02 [P2] 토큰 이름 해석과 적용·저장(plan 4·5단계) (depends: T-01) (2026-12-29)
- [x] T-03 [P2] 고르기 화면과 전체 확인(plan 6·7단계) (depends: T-02) (2026-12-29)

## 결과
- 완료일: 2026-12-29. `배경 메인 색으로`처럼 말한 이름을 프로젝트의 CSS 변수로 해석해 AI 없이 미리보고, 에이전트에 `var(--이름)`과 색값(`afterTokenValue`)을 함께 전달한다(2-pass `PASS_WITH_NOTES`).
- 후보가 여럿이면 고르게 한다. 화면 크기 요청에는 색값 없이 변수 이름만 전달한다(spec S-6). 번들은 717,580 bytes(상한 786,432)로 11,689 bytes 늘었다.
- 상세: [result.md](result.md)
