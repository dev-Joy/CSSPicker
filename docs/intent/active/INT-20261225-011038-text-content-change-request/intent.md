---
id: INT-20261225-011038
title: 글자 내용 변경 요청
status: active
priority: P2
created: 2026-12-25
updated: 2026-12-29
updated_at: 2026-12-25T01:10:38+09:00
---

# Intent: 글자 내용 변경 요청

## 문제 (Problem)
- `"로그인"을 "시작하기"로 바꿔줘` 같은 글자 내용 변경을 요청할 수 없다. 입력란은 스타일 변경만 받고, MCP 도구 설명도 요청 문장을 스타일로만 해석하라고 한다.
- 따옴표가 들어간 입력은 로컬 파서에서 안전 거부된다.
- 영향: 버튼·제목 문구를 바꾸려는 사용자.

## 제안 결과 (Proposed outcome)
- 글자 내용 변경을 별도 종류의 변경으로 받아 미리보기하고, 에이전트에 이전/이후 문자열로 전달한다. 토큰 0(미리보기).
- 텍스트만 다루고 HTML로 해석하지 않는다(`textContent`).
- 자식 요소가 섞인 노드, 데이터로 그려지는 문구, 다국어 키(i18n)는 소스가 다를 수 있으므로 구분해 전달한다.

- 시나리오 24개: [scenarios.md](scenarios.md)

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 사용자, 변경을 받는 에이전트.
- 모듈: `packages/embed/components/StyleRequestInput.tsx`, `packages/embed/lib/style-request/parse-style-request.ts`, `packages/embed/lib/preview/`, `packages/mcp-server/src/tools.ts`, `packages/daemon/src/runner/prompt-builder.ts`.
- 공유 계약: `packages/shared/src/schemas/pending-change.ts`.

## 제약 (Constraints)
- 공유 계약을 바꾸면 AGENTS.md §4.2 순서를 따른다: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 `packages/shared`에 반영하고 전체 `pnpm test`·`pnpm typecheck`를 실행한다.
- 글자를 HTML로 넣지 않는다. 프롬프트에는 기존처럼 데이터 블록 안에만 넣는다.
- 요소를 추가·삭제하지 않는다. 미리보기 취소 시 원래 글자로 되돌린다.
- embed 번들 상한 준수: `packages/embed/scripts/build-embed.mjs:18` `SIZE_LIMIT_BYTES = 570 * 1024`(583,680 bytes), 현재 `packages/embed/dist/inspector.iife.js` 565473 bytes, 여유 18,207 bytes(이 그룹의 여러 intent가 함께 쓴다).
- 가정: 새 변경 종류의 이름과 필드, 글자 길이 상한은 spec에서 확정한다.
- 가정: 따옴표 허용은 INT-20261225-011028 유형 7과 함께 검토한다. 스타일 값에 대한 안전 거부는 약화하지 않는다.
- 가정: 데이터·다국어 문구인지 화면만 보고 확실히 알 수 없으므로 판단 방법과 표시 문구는 spec에서 확정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데" / "어떤식으로 적으면 좋을지 placeholder문구를 잘 보여줘야겠네" / "그런거 다 고려해서 /z_skill_intent_create 해줘 너가 시나리오와 경우의수 고려해서" / "위험한거 빼고 있으면 좋고 시나리오 많이해서 intent만들어" (출처: 대화 요청, 2026-12-25) (공통 — INT-20261225-011027)
- D-01: 로컬 해석(토큰 0)을 최대한 넓히고 AI 호출은 사용자가 명시적으로 원할 때만 한다 — 근거: 제품 목적이 토큰 절약 / 폐기 대안: 해석 실패를 모두 AI 미리보기로 보완 (공통 — INT-20261225-011027)
- D-02: 분해 — 그룹 M, 12/16: 글자 내용 변경 분리(전체: A 잘못된 적용 수정 / B 해석 범위 확대 / C 입력 안내 / D AI 자동 호출 방지 / E 배치 컨트롤 / F 자주 쓰는 CSS·정도 선택 / G 배치 후속 / H 상태·화면 크기·위치 / J 반영 결과 확인 / K 실패 문장 로컬 수집 / L 스타일 복사 / M 글자 내용 변경 / N 토큰 이름 해석 / O 앞 요청 이어받기 / P 자동완성 / Q 낮은 대비 경고), 근거: ① 독립 결과·② 단독 완료 가능·⑤ 독립 검증 가능 / 폐기 대안: 단일 intent
- D-03: 위험한 동작은 이 그룹 전체의 범위 밖이다: 사용자 확인 없는 소스 파일 수정, 사용자가 요청하지 않은 외부 전송, 안전 검증 완화, 뜻이 애매한 요청의 추측 적용, 요소 추가·삭제 — 근거: 사용자 지시 "위험한거 빼고" / 폐기 대안: 위험한 동작을 옵션으로 제공 (공통 — INT-20261225-011027)
- 원 요구(추가분): "더!! 생각나는거 없어?" → 어시스턴트가 추가 기능을 제안 → "5,6,7,8,9도 해줘" (출처: 대화 요청, 2026-12-25)
- D-04: 스타일 요청과 섞지 않고 별도 종류의 변경으로 만든다 — 근거: 기존 스타일 요청은 스타일로만 해석한다는 계약이 있음 / 폐기 대안: 스타일 요청 문장에 글자 변경을 함께 담음
- 참조: `packages/embed/components/StyleRequestInput.tsx:242` `선택한 요소의 스타일 변경만 요청할 수 있어요`
- 참조: `packages/mcp-server/src/tools.ts:55` 요청 문장을 선택 요소의 CSS 스타일 변경으로만 해석하라는 도구 설명
- 참조: `packages/shared/src/schemas/pending-change.ts:52` `kind: 'style'`, `:137` `kind: 'dom_move'` 두 종류뿐이며, `dom_move`가 별도 종류를 더한 선례다.
- 참조: `packages/shared/src/schemas/react-target.ts:16` `textSnippet`은 최대 40자의 앵커 확인용 값이라 이전 문자열 전체를 담는 용도로 쓸 수 없다.
- 참조: `packages/embed/lib/style-request/parse-style-request.ts:156` `DANGEROUS_PATTERN`이 따옴표를 거부한다.
- 범위 밖·전제: HTML·링크·이미지 넣기, 번역 파일 자동 수정, 여러 화면의 같은 문구 일괄 변경. 이 기능은 어시스턴트의 제안이며 실제 사용자 데이터에 근거한 것이 아니다.
- 환경·재현: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium). 1차 177문장: 온전 68 / 일부 2 / 잘못 적용 4 / 실패 103. 추가 66문장(기대값 없이 출력 확인): 온전 10 / 일부 1 / 잘못 적용 1 / 나머지 실패. 이 문장들은 어시스턴트가 만든 가상 문장이며 실제 사용자 로그가 아니다. (공통 — INT-20261225-011027)
- 인계 지시: 새 변경 종류의 공유 계약을 먼저 확정한다. MCP 도구 설명과 실행기 프롬프트를 함께 고쳐야 에이전트가 글자 변경을 스타일로 오해하지 않는다. 권장 순서는 A(INT-20261225-011027) → D(INT-20261225-011030) → C(INT-20261225-011029) → B(INT-20261225-011028) → J(INT-20261225-011035) → K(INT-20261225-011036) → L(INT-20261225-011037) → E(INT-20261225-011031) → F(INT-20261225-011032) → G(INT-20261225-011033) → H(INT-20261225-011034) → P(INT-20261225-011041) → O(INT-20261225-011040) → N(INT-20261225-011039) → M(INT-20261225-011038) → Q(INT-20261225-011042)이다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-011027, INT-20261225-011028, INT-20261225-011029, INT-20261225-011030, INT-20261225-011031, INT-20261225-011032, INT-20261225-011033, INT-20261225-011034, INT-20261225-011035, INT-20261225-011036, INT-20261225-011037, INT-20261225-011039, INT-20261225-011040, INT-20261225-011041, INT-20261225-011042

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] 공유 계약과 데몬·MCP·실행기의 글자 변경 받기(plan Step 1~4)
- [ ] T-02 [P2] 글자 변경 문장 해석(plan Step 5) (depends: T-01)
- [ ] T-03 [P2] 글자 미리보기와 되돌리기(plan Step 6) (depends: T-01)
- [ ] T-04 [P2] 저장·전송·화면 연결(plan Step 7) (depends: T-02, T-03)
- [ ] T-05 [P2] 브라우저 검증과 번들 크기 확인(plan Step 8) (depends: T-04)
