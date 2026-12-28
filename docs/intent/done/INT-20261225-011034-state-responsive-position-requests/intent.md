---
id: INT-20261225-011034
title: 상태·화면 크기·위치 요청 처리
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-29
updated_at: 2026-12-25T01:10:34+09:00
---

# Intent: 상태·화면 크기·위치 요청 처리

## 문제 (Problem)
- `마우스 올리면 진하게`, `모바일에서는 세로로`, `위에 고정해줘`, `다른 거에 가려져`를 로컬에서 처리하지 못한다.
- 자연어 미리보기는 요소 인라인 스타일이라 `:hover`·`@media`를 표현할 수 없고, 상태 표현은 AI 후보에서도 제외된다.
- 결함(코드로 확인): 헤드리스 실행기의 `describeChange`가 `styleContext`를 프롬프트에 넣지 않는다. 패널에서 상태를 hover로 지정한 변경도 상태 정보 없이 전달되어 일반 상태 변경으로 반영될 수 있다. 복사해서 쓰는 편집 프롬프트(`generate-edit-prompt.ts`)에도 상태 정보가 없다.
- 영향: 호버 효과·모바일 화면·고정 위치를 바꾸려는 사용자, 프롬프트를 받는 에이전트.

## 제안 결과 (Proposed outcome)
- ① `마우스 올리면`·`클릭하면`(누르는 동안)·`포커스되면` + 해석 가능한 스타일은 해당 pseudoState의 변경으로 만들고 기존 규칙 방식으로 미리보기한다. 예: `마우스 올리면 배경 파란색`.
- ② `모바일에서는 ~`은 화면 크기 조건과 원하는 결과를 구조화해 에이전트에 전달한다. 기준 너비는 임의로 정하지 않고 에이전트가 프로젝트의 기존 breakpoint를 따르게 한다.
- ③ `위에 고정해줘`(sticky/fixed), `다른 거에 가려져`(z-index)는 후보와 확인 사항(화면 고정인지 스크롤 영역 안 고정인지)을 고르게 한 뒤 에이전트에 구조화해 전달한다. 자동 적용하지 않는다.
- ④ `부드럽게 바뀌게`는 `transition`을 상태 변경과 함께 전달한다.
- ⑤ 실행기 프롬프트와 편집 프롬프트에 상태 정보가 들어가, hover로 지정한 변경이 hover 변경으로 전달된다.

- 시나리오 24개: [scenarios.md](scenarios.md)

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 사용자, MCP·헤드리스 실행기로 변경을 받는 에이전트.
- 모듈: `packages/embed/lib/style-request/parse-style-request.ts`, `packages/embed/lib/style-request/use-style-request-preview.ts`, `packages/embed/components/EditPanel.tsx`, `packages/embed/lib/preview/rule.ts`, `packages/embed/lib/plain-controls/generate-edit-prompt.ts`, `packages/daemon/src/runner/prompt-builder.ts`.
- 공유 계약(변경이 필요한 경우): `packages/shared/src/schemas/style-context.ts`, `packages/shared/src/schemas/pending-change.ts`.

## 제약 (Constraints)
- 기존 상태 선택·상태별 미리보기 규칙·공유 스키마를 재사용하고 새 구조를 먼저 만들지 않는다.
- 공유 계약을 바꾸면 AGENTS.md §4.2 순서를 따른다: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 `packages/shared`에 반영하고 전체 `pnpm test`·`pnpm typecheck`를 실행한다.
- 프롬프트에 넣는 사용자 값은 기존처럼 `<csspicker-changes>` 데이터 블록 안에만 둔다.
- embed 번들 상한 준수: `packages/embed/scripts/build-embed.mjs:18` `SIZE_LIMIT_BYTES = 570 * 1024`(583,680 bytes), 현재 `packages/embed/dist/inspector.iife.js` 565473 bytes, 여유 18,207 bytes(이 그룹의 여러 intent가 함께 쓴다).
- 가정: `viewportWidth`는 지금 모든 변경에 선택 당시 창 너비로 자동 기록된다. "모바일에서만"이라는 조건으로 그대로 쓰면 뜻이 섞이므로 조건을 담을 방법은 spec에서 확정한다.
- 가정: 변경 항목 하나는 상태를 하나만 가진다. 기본 상태와 hover를 함께 요청할 때 항목을 나누는 방식은 spec에서 확정한다.
- 가정: 화면 크기 조건의 미리보기 가능 여부와 `prefers-reduced-motion` 고려는 spec에서 확정한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데" / "어떤식으로 적으면 좋을지 placeholder문구를 잘 보여줘야겠네" / "그런거 다 고려해서 /z_skill_intent_create 해줘 너가 시나리오와 경우의수 고려해서" / "위험한거 빼고 있으면 좋고 시나리오 많이해서 intent만들어" (출처: 대화 요청, 2026-12-25) (공통 — INT-20261225-011027)
- D-01: 로컬 해석(토큰 0)을 최대한 넓히고 AI 호출은 사용자가 명시적으로 원할 때만 한다 — 근거: 제품 목적이 토큰 절약 / 폐기 대안: 해석 실패를 모두 AI 미리보기로 보완 (공통 — INT-20261225-011027)
- D-02: 분해 — 그룹 H, 8/16: 상태·화면 크기·위치 분리(전체: A 잘못된 적용 수정 / B 해석 범위 확대 / C 입력 안내 / D AI 자동 호출 방지 / E 배치 컨트롤 / F 자주 쓰는 CSS·정도 선택 / G 배치 후속 / H 상태·화면 크기·위치 / J 반영 결과 확인 / K 실패 문장 로컬 수집 / L 스타일 복사 / M 글자 내용 변경 / N 토큰 이름 해석 / O 앞 요청 이어받기 / P 자동완성 / Q 낮은 대비 경고), 근거: ① 독립 결과·② 단독 완료 가능·⑤ 독립 검증 가능 / 폐기 대안: 단일 intent
- D-03: 위험한 동작은 이 그룹 전체의 범위 밖이다: 사용자 확인 없는 소스 파일 수정, 사용자가 요청하지 않은 외부 전송, 안전 검증 완화, 뜻이 애매한 요청의 추측 적용, 요소 추가·삭제 — 근거: 사용자 지시 "위험한거 빼고" / 폐기 대안: 위험한 동작을 옵션으로 제공 (공통 — INT-20261225-011027)
- 원 요구(추가분): "더 추가해줘 너가 말한것들" (출처: 대화 요청, 2026-12-25)
- D-04: 토큰을 쓰는 판단은 에이전트의 코드 수정 단계에서만 하고, 패널은 조건과 결과를 구조화해 재해석 비용을 줄인다 — 근거: 토큰 절약 / 폐기 대안: 원문 문장만 전달, AI 미리보기 호출
- 참조: `packages/daemon/src/runner/prompt-builder.ts:37-69` `describeChange`가 `id`·`pageUrl`·`source`·`componentChain`·`slotSelector`·`note`·`changes`·`rawCss`·요청 문장만 넣고 `styleContext`는 넣지 않는다. `packages/daemon/src/runner/`에 `pseudoState`·`viewportWidth` 참조가 없다. 프롬프트는 `packages/daemon/src/runner/runner-service.ts:495`에서 만든다.
- 참조: 취소된 INT-20261216-151407은 실행기 UI(`AgentRunStatus`)가 embed에 연결돼 있지 않다고 기록한다. 그래서 이 결함이 현재 패널 사용 흐름에서 실제로 드러나는지는 spec에서 확인한다.
- 참조: MCP 응답은 `packages/shared/src/schemas/mcp.ts:94` `McpStylePendingChangeSchema`가 `styleRequest`만 빼고 나머지를 유지하므로 `styleContext`가 전달된다. 결함은 실행기와 편집 프롬프트에 한정된다.
- 참조: `packages/embed/components/EditPanel.tsx:199` `상태(pseudoState)` 선택 UI
- 참조: `packages/embed/lib/preview/rule.ts:43` `selectorFor`가 hover·focus·active 선택자를 만든다.
- 참조: `packages/shared/src/schemas/style-context.ts:42` `viewportWidth`, `:44` `pseudoState`(`default`·`hover`·`focus`·`active`)
- 참조: `packages/embed/lib/main-world/edit-context.ts:217` `viewportWidth`에 `innerWidth`를 기록한다.
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts:107` `!hasStateModifier(failure.input)` 상태 표현을 AI 후보에서 제외, `packages/embed/lib/style-request/dictionary.ts:74` `STATE_MODIFIER_KEYWORDS`
- 참조: `packages/embed/lib/style-request/parse-style-request.test.ts:434`·`:647`·`:709`·`:727`·`:734`·`:741`·`:747`·`:1154` `호버 시 ~`가 로컬에서 실패함을 단언하므로 갱신 대상이다. 기본 상태에 잘못 적용하지 않는다는 뜻은 유지한다.
- 범위 밖·전제: 복잡한 키프레임 애니메이션, 부모 hover로 자식을 바꾸는 규칙. 위치·겹침은 자동 적용하지 않는다. 예로 든 요청 문장은 어시스턴트의 예상이며 실제 사용자 기록이 아니다.
- 환경·재현: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium). 1차 177문장: 온전 68 / 일부 2 / 잘못 적용 4 / 실패 103. 추가 66문장(기대값 없이 출력 확인): 온전 10 / 일부 1 / 잘못 적용 1 / 나머지 실패. 이 문장들은 어시스턴트가 만든 가상 문장이며 실제 사용자 로그가 아니다. (공통 — INT-20261225-011027)
- 인계 지시: INT-20261225-011033 다음에 진행한다. 상태 정보 누락 결함은 문장 해석과 관계없이 먼저 고칠 수 있으므로 plan에서 첫 단계로 둔다. 권장 순서는 A(INT-20261225-011027) → D(INT-20261225-011030) → C(INT-20261225-011029) → B(INT-20261225-011028) → J(INT-20261225-011035) → K(INT-20261225-011036) → L(INT-20261225-011037) → E(INT-20261225-011031) → F(INT-20261225-011032) → G(INT-20261225-011033) → H(INT-20261225-011034) → P(INT-20261225-011041) → O(INT-20261225-011040) → N(INT-20261225-011039) → M(INT-20261225-011038) → Q(INT-20261225-011042)이다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-011027, INT-20261225-011028, INT-20261225-011029, INT-20261225-011030, INT-20261225-011031, INT-20261225-011032, INT-20261225-011033, INT-20261225-011035, INT-20261225-011036, INT-20261225-011037, INT-20261225-011038, INT-20261225-011039, INT-20261225-011040, INT-20261225-011041, INT-20261225-011042, INT-20261224-123630, INT-20261216-151407

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 상태 정보 누락 수정 (2026-12-29)
- [x] T-02 [P2] 상태(hover 등) 요청 해석·미리보기·저장 (depends: T-01) (2026-12-29)
- [x] T-03 [P2] 화면 크기 조건·위치 요청 계약·전달 (2026-12-29)
- [x] T-04 [P2] 브라우저 검증과 번들 크기 확인 (depends: T-01, T-02, T-03) (2026-12-29)

## 결과
- 완료일: 2026-12-29. 상태 요청은 로컬에서 해석해 상태별 항목으로 저장하고, 화면 크기·위치 요청은 구조화해 에이전트에 전달한다. 빠져 있던 상태 정보도 프롬프트에 넣었다(2-pass `PASS_WITH_NOTES`).
- 상태를 붙인 배치 등 4가지는 처음 명세보다 좁아졌고, 번들은 694,678 bytes(상한 737,280)로 33,321 bytes 늘었다.
- 상세: [result.md](result.md)
