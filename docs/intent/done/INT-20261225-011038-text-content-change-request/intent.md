---
id: INT-20261225-011038
title: 글자 내용 변경 요청
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-30
updated_at: 2026-12-29T22:57:14+09:00
---

# Intent: 글자 내용 변경 요청

## 문제 (Problem)
- `"로그인"을 "시작하기"로 바꿔줘` 같은 글자 내용 변경을 요청할 수 없다. 입력란의 문장은 CSS로만 바뀐다.
- INT-20261229-215442가 넣는 Chrome 내장 AI도 CSS만 만든다. 따옴표가 든 부분은 안전 거부된다.
- 영향: 버튼·제목 문구를 바꾸려는 사용자.

## 제안 결과 (Proposed outcome)
- 바꿀 글자를 따옴표로 묶어 적으면 글자 변경으로 읽어 미리보고, 별도 종류의 변경으로 이전/이후 문자열을 에이전트에 전달한다. 글자 해석과 미리보기에는 AI를 쓰지 않는다(토큰 0).
- 따옴표 속 글자는 Chrome 내장 AI와 외부 AI 미리보기에 보내지 않는다.
- 텍스트만 다루고 HTML로 해석하지 않는다(텍스트 노드의 내용만 바꾼다).
- 데이터로 그려지는 문구와 다국어 키(i18n)는 소스가 다를 수 있으므로 표시해 전달한다.
- 글자에 붙은 조건을 말없이 버리지 않고, 이미 확정한 다른 요청을 지우지 않는다.
- 글자만 바꾸면 대비 경고를 표시하지 않고, 글자와 색을 함께 바꾸면 색만 알린다.

- 시나리오 33개: [scenarios.md](scenarios.md)

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: embed 패널 사용자, 변경을 받는 에이전트.
- 모듈: `packages/embed/embed/InspectorPanel.tsx`, `packages/embed/components/StyleRequestInput.tsx`, `packages/embed/lib/style-request/`, `packages/embed/lib/text-request/`(신규), `packages/embed/lib/preview/`, `packages/embed/lib/edit-store/`, `packages/mcp-server/src/`, `packages/daemon/src/`.
- 공유 계약: `packages/shared/src/schemas/pending-change.ts`, `http.ts`, `mcp.ts`.

## 제약 (Constraints)
- 공유 계약을 바꾸면 AGENTS.md §4.2 순서를 따른다: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 `packages/shared`에 반영하고 전체 `pnpm test`·`pnpm typecheck`를 실행한다.
- 글자를 HTML로 넣지 않는다. 프롬프트에는 기존처럼 데이터 블록 안에만 넣는다. 로그에 글자를 남기지 않는다.
- 요소를 추가·삭제하지 않는다. 미리보기 취소 시 원래 글자로 되돌린다.
- 스타일 값에 대한 안전 거부는 약화하지 않는다.
- 고른 요소는 INT-20261225-011042가 소유한 `packages/embed/lib/pick/picked-element.ts`로 읽는다. 요소 기록을 따로 만들지 않는다.
- embed 번들 상한 786,432 bytes(`packages/embed/scripts/build-embed.mjs` `SIZE_LIMIT_BYTES = 768 * 1024`)를 지킨다. 크기는 새 구조가 끝난 뒤 다시 잰다.
- 데이터·다국어 문구인지는 화면만 보고 확실히 알 수 없다. 단정하지 않는다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "나는 이거만든 목적이 토큰 낭비줄여서 css 수정인건데" / "어떤식으로 적으면 좋을지 placeholder문구를 잘 보여줘야겠네" / "그런거 다 고려해서 /z_skill_intent_create 해줘 너가 시나리오와 경우의수 고려해서" / "위험한거 빼고 있으면 좋고 시나리오 많이해서 intent만들어" (출처: 대화 요청, 2026-12-25) (공통 — INT-20261225-011027)
- D-01: 로컬 해석(토큰 0)을 최대한 넓히고 AI 호출은 사용자가 명시적으로 원할 때만 한다 — 근거: 제품 목적이 토큰 절약 / 폐기 대안: 해석 실패를 모두 AI 미리보기로 보완 (공통 — INT-20261225-011027)
- D-02: 분해 — 그룹 M, 12/16: 글자 내용 변경 분리(전체: A 잘못된 적용 수정 / B 해석 범위 확대 / C 입력 안내 / D AI 자동 호출 방지 / E 배치 컨트롤 / F 자주 쓰는 CSS·정도 선택 / G 배치 후속 / H 상태·화면 크기·위치 / J 반영 결과 확인 / K 실패 문장 로컬 수집 / L 스타일 복사 / M 글자 내용 변경 / N 토큰 이름 해석 / O 앞 요청 이어받기 / P 자동완성 / Q 낮은 대비 경고), 근거: ① 독립 결과·② 단독 완료 가능·⑤ 독립 검증 가능 / 폐기 대안: 단일 intent
- D-03: 위험한 동작은 이 그룹 전체의 범위 밖이다: 사용자 확인 없는 소스 파일 수정, 사용자가 요청하지 않은 외부 전송, 안전 검증 완화, 뜻이 애매한 요청의 추측 적용, 요소 추가·삭제 — 근거: 사용자 지시 "위험한거 빼고" / 폐기 대안: 위험한 동작을 옵션으로 제공 (공통 — INT-20261225-011027)
- 원 요구(추가분): "더!! 생각나는거 없어?" → 어시스턴트가 추가 기능을 제안 → "5,6,7,8,9도 해줘" (출처: 대화 요청, 2026-12-25)
- 원 요구(개정): INT-20261229-215442로 인해 active 문서를 고쳐야 하는지 판단해 달라는 요청과 "수정할거있으면 수정해" (출처: 대화 요청, 2026-12-29)
- D-04: 스타일 요청과 섞지 않고 별도 종류의 변경으로 만든다 — 근거: 기존 스타일 요청은 스타일로만 해석한다는 계약이 있음 / 폐기 대안: 스타일 요청 문장에 글자 변경을 함께 담음
- D-05: (2026-12-29, D-01의 단서) 외부 전송과 비용이 없는 Chrome 내장 AI는 자동 실행을 허용하고, 유료 외부 AI만 버튼으로 실행한다. 글자 해석에는 어떤 AI도 쓰지 않는다 — 근거: INT-20261229-215442가 Chrome 내장 AI를 주력으로 정했고 D-01의 목적(토큰 절약·외부 전송 방지)과 어긋나지 않음 / 폐기 대안: Chrome 내장 AI도 버튼으로만 실행
- D-06: (2026-12-29) 바꿀 글자가 짝이 맞는 따옴표로 묶였을 때만 글자 변경으로 읽는다. 나머지 문장은 스타일로 넘긴다 — 근거: 글자와 스타일을 가르던 사전이 없어졌고, 이전 구현의 검증에서 `글자를 굵은 글씨로 바꿔줘`를 글자로 잘못 읽음 / 폐기 대안: 따옴표 없는 A→B를 현재 글자와 같을 때 읽기, 사전으로 스타일을 먼저 가리기
- D-07: (2026-12-29) 순서는 INT-20261229-215442 → INT-20261225-011042 → 이 intent → INT-20261225-003526 Phase 2다. 고른 요소는 011042의 함수를 다시 쓰고, 글자 변경과 대비 경고가 겹치는 기준은 이 intent가 맡는다 — 근거: 스타일 입력 구조가 먼저 정해져야 연결 지점이 정해짐 / 폐기 대안: 이 intent를 011042보다 먼저 하기, 요소 기록을 따로 만들기
- 참조: `packages/embed/lib/style-request/parse-style-request.ts` `DANGEROUS_CHAR_RE`는 곧은 따옴표만 조각 단위로 거부한다. 둥근 따옴표와 쉼표로 나뉜 조각은 AI 후보가 된다(2026-12-29 미커밋 코드).
- 참조: `packages/embed/lib/style-request/use-style-request-preview.ts` 700ms 자동 실행·Enter 즉시 실행·늦은 응답 버리기가 이 훅에 있다.
- 참조: `packages/mcp-server/src/tools.ts` `list_pending_changes` 설명은 요청 문장을 선택 요소의 CSS 스타일 변경으로만 해석하라고 한다.
- 참조: `packages/shared/src/schemas/pending-change.ts` `PendingChangeSchema`는 `style`과 `dom_move` 두 종류뿐이며, `dom_move`가 별도 종류를 더한 선례다.
- 참조: `packages/shared/src/schemas/react-target.ts` `textSnippet`은 최대 40자의 앵커 확인용 값이라 이전 문자열 전체를 담을 수 없다.
- 참조: 이전 구현과 결함 기록은 `~/.claude/projects/-mnt-d-dev-Joy-CSSPicker/wip-20261225/`의 `011038-main.patch`(옛 구조 기준, 최종 `633c5d6`), `verdicts.md`, `038-refute/`에 있다.
- 범위 밖·전제: 따옴표 없는 글자 변경, HTML·링크·이미지 넣기, 번역 파일 자동 수정, 여러 화면의 같은 문구 일괄 변경, 상태별·화면 크기별 글자. 이 기능은 어시스턴트의 제안이며 실제 사용자 데이터에 근거한 것이 아니다.
- 환경·재현: CSSPicker 0.1.189, 2026-12-25 빌드, 파서 직접 실행 + teraplan `http://localhost:5173/user/login` 로그인 버튼(Playwright headless Chromium). 1차 177문장: 온전 68 / 일부 2 / 잘못 적용 4 / 실패 103. 추가 66문장(기대값 없이 출력 확인): 온전 10 / 일부 1 / 잘못 적용 1 / 나머지 실패. 이 문장들은 어시스턴트가 만든 가상 문장이며 실제 사용자 로그가 아니다. (공통 — INT-20261225-011027)
- 인계 지시: INT-20261229-215442와 INT-20261225-011042가 끝난 뒤 plan Step 1(착수 확인)부터 시작한다. 줄번호와 심볼이 바뀔 수 있으니 spec §3을 최신 코드에서 다시 확인한다. 공유 계약을 먼저 확정하고, MCP 도구 설명과 실행기 프롬프트를 함께 고친다. 이전 구현 patch는 통째로 적용하지 않고 plan §2의 표대로 나눠 쓴다. 끝나면 INT-20261225-003526 Phase 2로 넘어간다.
- 관련 intent: INT-20261225-011027, INT-20261225-011028, INT-20261225-011029, INT-20261225-011030, INT-20261225-011031, INT-20261225-011032, INT-20261225-011033, INT-20261225-011034, INT-20261225-011035, INT-20261225-011036, INT-20261225-011037, INT-20261225-011039, INT-20261225-011040, INT-20261225-011041, INT-20261225-011042, INT-20261229-215442(선행), INT-20261225-003526(후속)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 공유 계약과 데몬·MCP·실행기의 글자 변경 받기(plan Step 1~4) (2026-12-30)
- [x] T-02 [P2] 따옴표 글자 구절 해석과 AI 차단(plan Step 5) (depends: T-01) (2026-12-30)
- [x] T-03 [P2] 글자 미리보기와 되돌리기(plan Step 6) (depends: T-01) (2026-12-30)
- [x] T-04 [P2] 저장·전송·화면 연결(plan Step 7) (depends: T-02, T-03) (2026-12-30)
- [x] T-05 [P2] 대비 경고 겹침·브라우저 검증과 번들 크기 확인(plan Step 8) (depends: T-04) (2026-12-30)

## 결과
- 완료일: 2026-12-30. 공유 계약 SSOT(§6.1.8·§6.1.20·§6.4.4) 선행 갱신 후 `shared`·`daemon`·`mcp-server`·`embed` 전역에 `text_change` 종류(따옴표 구절 로컬 해석·AI 미전송·텍스트 노드 미리보기/원복·대비 경고 겹침 제어·React 19 `key` 리마운트 `canonicalHostRootOf` 보정)를 구현하고 `COMPONENTS.md`(959건)를 동기화했다.
- `pnpm lint`·`typecheck` 6/6·`typecheck:e2e`·`build` 6/6(`inspector.iife.js` 673,118 bytes < 786,432 bytes), 패키지별 테스트(`shared` 485·`mcp-server` 49·`embed` 2,125·`csspicker` 290·`vite-plugin` 10·`daemon` 대상 46) 및 Playwright 23/23 통과, `zAgent-conformance-reviewer` 2-pass `PASS` + `PASS`(신규 결함 0건).
- 상세: [result.md](result.md)
