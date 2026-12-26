---
id: INT-20261225-011030
title: AI 미리보기를 사용자가 요청할 때만 호출
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-26
updated_at: 2026-12-25T01:10:49+09:00
---

# Intent: AI 미리보기를 사용자가 요청할 때만 호출

## 문제 (Problem)
- API 키를 등록하면 입력을 0.7초 멈출 때마다 AI가 자동 호출된다. 문장 하나를 쓰는 동안 여러 번 과금될 수 있어 토큰을 아끼려는 제품 목적과 어긋난다.
- 요청 1건 크기: system 1998자 + user 약 386자(측정), 응답 상한 2048 토큰. 중단한 호출도 분당 20회 한도에 포함된다(README 5.6).
- 영향: AI 미리보기 키를 등록한 사용자. 현재 키 미등록 상태라 실제 과금은 없었다.

## 제안 결과 (Proposed outcome)
- 입력을 멈추면 로컬 해석만 하고 AI를 호출하지 않는다.
- AI는 `AI로 미리보기` 버튼을 눌렀을 때만 호출된다. Enter와 `미리보기 적용`은 로컬 해석만 한다.
- 로컬에서 못 알아들은 표현이 있고 키가 등록돼 있으면 `AI로 미리보기`를 안내한다.

- 시나리오 17개: [scenarios.md](scenarios.md)

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: AI 미리보기 키를 등록한 embed 패널 사용자.
- 모듈: `packages/embed/lib/style-request/use-style-request-preview.ts`, `packages/embed/components/StyleRequestInput.tsx`, `packages/embed/components/EditPanel.tsx`, `packages/embed/embed/InspectorPanel.tsx`.
- 문서: `README.md` 5.5·5.6, 보안 절의 AI 미리보기 비용 남용 위험.
- 테스트: `packages/embed/embed/style-preview-flow.test.tsx`, `e2e/tests/ui/style-preview-llm.spec.ts`.

## 제약 (Constraints)
- 데몬 API와 공유 계약은 변경하지 않는다.
- embed 번들 상한 준수: `packages/embed/scripts/build-embed.mjs` `SIZE_LIMIT_BYTES = 570 * 1024`(583,680 bytes), 현재 `packages/embed/dist/inspector.iife.js` 565473 bytes, 여유 18,207 bytes(이 그룹의 여러 intent가 함께 쓴다).
- 안전 거부·잘못된 값·의사 상태 표현을 AI에 보내지 않는 기존 규칙(`packages/embed/lib/style-request/use-style-request-preview.ts` `isLlmCandidate`)을 유지한다.
- 가정: 키 등록 여부는 지금 AI 호출 직전에 데몬에 물어본다(`packages/embed/lib/style-request/use-style-request-preview.ts` `getStylePreviewConfig`). 이 조회는 AI를 호출하지 않으므로 안내 표시에 쓸 수 있으며, 조회 시점은 spec에서 확정한다.
- 가정: 같은 문장·같은 대상을 다시 요청할 때 중복 호출을 막는 방법은 spec에서 검토한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데" / "어떤식으로 적으면 좋을지 placeholder문구를 잘 보여줘야겠네" / "그런거 다 고려해서 /z_skill_intent_create 해줘 너가 시나리오와 경우의수 고려해서" / "위험한거 빼고 있으면 좋고 시나리오 많이해서 intent만들어" (출처: 대화 요청, 2026-12-25) (공통 — INT-20261225-011027)
- D-01: 로컬 해석(토큰 0)을 최대한 넓히고 AI 호출은 사용자가 명시적으로 원할 때만 한다 — 근거: 제품 목적이 토큰 절약 / 폐기 대안: 해석 실패를 모두 AI 미리보기로 보완 (공통 — INT-20261225-011027)
- D-02: 분해 — 그룹 D, 4/16: AI 자동 호출 방지 분리(전체: A 잘못된 적용 수정 / B 해석 범위 확대 / C 입력 안내 / D AI 자동 호출 방지 / E 배치 컨트롤 / F 자주 쓰는 CSS·정도 선택 / G 배치 후속 / H 상태·화면 크기·위치 / J 반영 결과 확인 / K 실패 문장 로컬 수집 / L 스타일 복사 / M 글자 내용 변경 / N 토큰 이름 해석 / O 앞 요청 이어받기 / P 자동완성 / Q 낮은 대비 경고), 근거: ① 독립 결과·② 단독 완료 가능·⑤ 독립 검증 가능 / 폐기 대안: 단일 intent
- D-03: 위험한 동작은 이 그룹 전체의 범위 밖이다: 사용자 확인 없는 소스 파일 수정, 사용자가 요청하지 않은 외부 전송, 안전 검증 완화, 뜻이 애매한 요청의 추측 적용, 요소 추가·삭제 — 근거: 사용자 지시 "위험한거 빼고" / 폐기 대안: 위험한 동작을 옵션으로 제공 (공통 — INT-20261225-011027)
- D-04: 명시적 동작은 전용 `AI로 미리보기` 버튼으로 한정하고 Enter·`미리보기 적용`은 로컬만 실행 — 근거: 토큰을 쓰는 동작을 사용자가 구분할 수 있어야 함 / 폐기 대안: Enter·`미리보기 적용`에서도 호출, 대기 시간만 늘리기
- D-05: INT-20261224-123630의 D-04(입력 멈춤 자동 호출, 폐기 대안 "수동 AI 미리보기 버튼 클릭 전용(흐름 단절)")를 번복한다 — 근거: 토큰 절약이 흐름의 매끄러움보다 우선 / 폐기 대안: 기존 자동 호출 유지
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts` `STYLE_REQUEST_DEBOUNCE_MS = 700`
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts` `schedule` → `apply(value)` → `apply` → `needsLlm` → `runLlm` 자동 호출. Enter와 `미리보기 적용`도 같은 `apply`를 쓴다.
- 참조: `packages/daemon/src/style-preview/service.ts` `MAX_OUTPUT_TOKENS = 2_048`, `packages/daemon/src/style-preview/prompt.ts` `SYSTEM_PROMPT`
- 참조: `docs/intent/done/INT-20261224-123630-llm-async-layout-preview-pipeline/spec.md`의 FR-11(자동 실행)·AC-3(디바운스·IME)이 바뀌는 기존 요구다.
- 참조: 착수 전 `packages/embed/embed/style-preview-flow.test.tsx`가 입력을 멈춘 뒤 자동 호출 1회를 단언
- 참조: `e2e/tests/ui/style-preview-llm.spec.ts` 자동 호출을 전제로 한 시나리오
- 참조: 착수 전 `README.md` 5.6의 실제 호출 확인 절차가 "입력한 뒤 Enter를 누릅니다"라고 안내한다.
- 범위 밖·전제: 데몬의 호출 한도·모델·프롬프트 변경, 키 등록 방식 변경.
- 환경·재현: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium). 1차 177문장: 온전 68 / 일부 2 / 잘못 적용 4 / 실패 103. 추가 66문장(기대값 없이 출력 확인): 온전 10 / 일부 1 / 잘못 적용 1 / 나머지 실패. 이 문장들은 어시스턴트가 만든 가상 문장이며 실제 사용자 로그가 아니다. (공통 — INT-20261225-011027)
- 인계 지시: INT-20261225-011027 다음에 진행한다. 자동 호출이 0건임을 확인하는 테스트를 먼저 바꾼 뒤 훅에서 로컬 실행과 AI 실행을 나눈다. 권장 순서는 A(INT-20261225-011027) → D(INT-20261225-011030) → C(INT-20261225-011029) → B(INT-20261225-011028) → J(INT-20261225-011035) → K(INT-20261225-011036) → L(INT-20261225-011037) → E(INT-20261225-011031) → F(INT-20261225-011032) → G(INT-20261225-011033) → H(INT-20261225-011034) → P(INT-20261225-011041) → O(INT-20261225-011040) → N(INT-20261225-011039) → M(INT-20261225-011038) → Q(INT-20261225-011042)이다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-011027, INT-20261225-011028, INT-20261225-011029, INT-20261225-011031, INT-20261225-011032, INT-20261225-011033, INT-20261225-011034, INT-20261225-011035, INT-20261225-011036, INT-20261225-011037, INT-20261225-011038, INT-20261225-011039, INT-20261225-011040, INT-20261225-011041, INT-20261225-011042, INT-20261224-123630, INT-20261224-130822

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 자동 호출 0건을 단언하는 테스트로 변경 (2026-12-26)
- [x] T-02 [P2] 훅에서 로컬 실행과 AI 실행 분리 (2026-12-26)
- [x] T-03 [P2] `AI로 미리보기` 버튼과 안내 연결 (2026-12-26)
- [x] T-04 [P2] E2E를 버튼 클릭으로 변경하고 키보드·320px 확인 추가 (2026-12-26)
- [x] T-05 [P2] README 변경과 번들 측정 (2026-12-26)

## 결과
- 완료일: 2026-12-26. AI 미리보기는 `AI로 미리보기` 버튼을 눌렀을 때만 호출된다. 입력 멈춤·Enter·`미리보기 적용`에서는 생성 요청이 0건이다.
- INT-20261224-123630 D-04(자동 호출)를 번복했다. 회사별 실제 호출은 확인하지 않았다.
- 상세: [result.md](result.md)
