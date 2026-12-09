---
id: INT-20261209-152451
title: 화면 단위 Playground 컨트롤로 자연어 구현 프롬프트 우선 생성
status: done
priority: P2
created: 2026-12-09
updated: 2026-12-09
updated_at: 2026-12-09T15:28:24+09:00
---

# Intent: 화면 단위 Playground 컨트롤로 자연어 구현 프롬프트 우선 생성

## 문제 (Problem)
- 현재 CSSPicker는 변경 요청을 JSON으로 에이전트에 전달한다(`list_pending_changes` 결과 = `content: [{ type: 'text', text: JSON.stringify(result) }]`, `styleRequest`·`reactTarget`·`styleContext`·`changes`·`verification` 구조).
- 사용자는 원하는 디자인을 자유 문장 1개(`styleRequest`, 최대 500자)로만 표현해야 하고, 결과물이 사람이 읽고 검토·수정할 수 있는 구현 프롬프트 형태가 아니다.
- 실제 사례: `styleRequest` "버튼은 salmon색하고 글자는 검은색 하고 싶어", `pageUrl` `http://localhost:5173/user/login`, `changes: []`, `verification.confidence` "ambiguous" / `reason` "no-fingerprint-match" / `matchCount` 0.
- 영향 대상: CSSPicker 사용자(개발자)와 소비 에이전트(`z_skill_csspicker`).

## 제안 결과 (Proposed outcome)
- Claude playground 플러그인처럼 화면(예: "Login 화면 Playground — src/pages/user/Login.tsx")에 대해 프리셋과 그룹별 컨트롤을 조작하면 자연어 구현 프롬프트가 먼저 생성된다.
- 프리셋: 현재 (기본) / Modern Minimal / Compact Admin / Soft Elevated / Placeholder Only.
- 예시 컨트롤값(원문 보존):
  - 카드 — 폭 430px, 패딩 38px, 모서리 20px, 그림자 강함, 테두리 표시, 상단 브랜드 헤더(로고·제목·안내문)
  - 필드 — 라벨 방식 상단 라벨(세로), 필드 간격 25px, 입력 높이 40px, 입력 모서리 15px
  - 버튼·링크 — 로그인 버튼 전체 폭, 버튼 모서리 14px, 강조색 Hue 266, 하단 링크 세로 나열, 링크 상단 여백 22px
  - 미리보기 상태(프롬프트 미포함) — pwChanged=1 안내, 로그인 실패 메시지, 제출 중(submitting)
- 생성 프롬프트 예시 요지(원문 핵심 토큰 보존):
  - 도입: "src/pages/user/Login.tsx 로그인 화면의 시각 디자인을 다음과 같이 조정해줘."
  - ■ 카드(`ZBCCard variant="popup"`): 최대 폭 430px(`--zbc-card-variant-popup-width` 재정의), 패딩 38px, 반경 20px, `box-shadow: 0 20px 48px -8px rgba(15,23,42,0.22)`, 브랜드 헤더(로고 마크 + "TeraPlan 로그인" + "계정 정보를 입력해 주세요", 가운데 정렬)
  - ■ 입력 필드(`ZBCFieldWrapper` / `ZBCUserId`·`ZBCUserPassword`): `ZBCFieldWrapper` vertical, `.fieldRow` margin-bottom 25px, 입력 높이 40px, 입력 반경 15px
  - ■ 버튼·링크: 반경 14px, primary hue 266 계열(`#8c48e5` 근처) — 전역 테마 토큰이 아닌 인증 화면 범위 적용 여부 먼저 확인, 하단 링크(회원가입 / 홈으로 돌아가기) 세로 텍스트 링크, `.footerRow` margin-top 22px
  - 제약 문단: 변경은 `src/pages/user/user.module.css`(`@layer pages`)와 `Login.tsx` 범위 한정, 공용 ZBC 컴포넌트·테마 토큰(`themes/default.css`) 계약 변경 시 Join·PwChange 등 영향 설명 후 승인, 로그인 action·pwChanged 안내·에러 메시지·submitting 동작 유지.
- 생성 프롬프트는 대상 파일·컴포넌트·CSS 변수/셀렉터·수치·범위 제약·불변 동작을 포함한 구조화 자연어여야 하며, 미리보기 상태 토글은 프롬프트에 포함하지 않는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 사용자(개발자), 소비 에이전트 `z_skill_csspicker`.
- 시스템: `packages/mcp-server`(`list_pending_changes` 출력·pending view), `packages/daemon`(changes 라우트·change-store), `packages/shared`(pending-change·mcp 스키마·상수), `packages/extension`(SidePanel EditPanel·StyleRequestInput·edit-store), 외부 `z_skill_csspicker` SKILL.md(소비 경로) — 세부 `경로:라인`은 `## 배경 · 결정 · 참조`의 `- 참조:` 참조.

## 제약 (Constraints)
- `AGENTS.md:18` 공유 계약 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6(`:118`) 선행 갱신 후 `packages/shared` 반영.
- `shared`는 `zod` 외 런타임 의존 금지, `extension`은 Node 내장 모듈 import 금지, `mcp-server`는 데몬과 HTTP로만 통신.
- `styleRequest` 500자 상한·MCP 지시 가드 D-06 유지.
- 페어링 토큰 비노출·`127.0.0.1` 바인딩 불변.
- 기존 `list_pending_changes` JSON 경로·claim/`mark_changes_applied` 흐름 호환 유지(미확정 시 `## 미해결 질문` 참조).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "지금은 이렇게 json으로 보내는데 이렇게 말고 claude playground 플러그인처럼 나도 우선 프롬프트가 만들어졌으면 좋겠어" + Login 화면 Playground 컨트롤 예시 및 예시 프롬프트 제시. (출처: 대화 요청)
- D-01: 요구 원자 1개(화면 단위 컨트롤→자연어 프롬프트 생성)로 단일 intent — 근거: 단일 관찰 가능 결과 / 폐기 대안: JSON 필드 단순 서식화(사용자가 명시적으로 "json 말고" 요청).
- 참조: `packages/mcp-server/src/tools.ts:43-58` `list_pending_changes` 등록
- 참조: `packages/mcp-server/src/tools.ts:27` `JSON.stringify` text 출력
- 참조: `packages/mcp-server/src/tools.ts:48` MCP 지시 가드 D-06
- 참조: `packages/mcp-server/src/pending-view.ts:21` `toMcpListPendingResult` (`styleRequest` → `userDesiredVisualResult {label,text}`, `:11-19`)
- 참조: `packages/mcp-server/src/daemon-client.ts:286-318` `GET /changes/pending`, `claim:true`면 `POST /changes/claim`
- 참조: `packages/daemon/src/routes/changes.ts:108-133` changes 라우트
- 참조: `packages/daemon/src/change-store.ts:138` 메모리 Map 저장(데몬 재시작 시 소멸)
- 참조: `packages/shared/src/schemas/pending-change.ts:22-42` (`styleRequest` `:36`, `note` `:35`), `:44-53` `styleRequest` 단독 전송 불변식
- 참조: `packages/shared/src/constants.ts:31` `STYLE_REQUEST_MAX_LENGTH`(500)
- 참조: `packages/shared/src/schemas/mcp.ts:59-90` MCP 스키마
- 참조: `packages/extension/entrypoints/sidepanel/App.tsx:1286` EditPanel, `:1292`/`:1313` handleSend
- 참조: `packages/extension/components/EditPanel.tsx:108` StyleRequestInput, `:219-225` Pending 일괄 전송
- 참조: `packages/extension/components/StyleRequestInput.tsx:11-30` (textarea maxLength 500)
- 참조: `lib/edit-store/batch.ts:76` → `lib/edit-store/daemon-adapter.ts:86-87` `POST /changes {items}`
- 참조: 편집 UI에 프리셋·슬라이더 없음(`PRESETS`는 `components/layer-3d/CameraControls.tsx:152-173` 3D 카메라 전용)
- 참조: 소비 측 `z_skill_csspicker`(`/Users/dev-juhee/.zAgentSet/skills/z_skill_csspicker/SKILL.md` `:11`·`:26` `list_pending_changes({workspaceRoot, claim:false})` 고정, `:27` `userDesiredVisualResult.text`·`note`·`pageUrl` 대조) — 생성 프롬프트 소비 경로 없음
- 범위 밖·전제: 대상 앱(teraplan, `/Users/dev-juhee/dev-Joy/teraplan`)의 실제 Login 화면 수정은 범위 밖(예시 데이터일 뿐); 기존 change-store 영속화 범위 밖.
- 환경·재현: `includeClaimed=true` 직접 조회 시 change id `2cbdc66b-5659-45a4-8df0-4e99ba0647e7` status "claimed", createdAt `2026-12-09T01:27:44.185Z`, `reactTarget.location` `src/components/ZBCButton.tsx:238:9` (debugStack+sourcemap), `styleContext.detectedSystem` "plain-css" / `recommendedEdit` "plain-css-file", cssVariables 64개(`--zbc-primary-bg=#4F46E5`, `--zbc-primary-fg=#ffffff` 등); 원본 `/tmp/csstmp.json` (`python3 -m json.tool /tmp/csstmp.json`). 일반 `list_pending_changes`는 pending만 반환해 빈 결과.
- 인계 지시: 미해결 질문 확정 후 `z_skill_intent_to_specplan`으로 spec/plan 산출, 계약 변경 시 spec §6 선행.
- 관련 intent: INT-20261208-232345 (planned, "SidePanel 인라인 슬라이더·세그먼트 조작 컨트롤 (playground UX 접목)" — 해당 intent D-01이 "변경→자연어 의도 요약"·"playground HTML 생성"을 폐기 대안으로, D-03이 프리셋 제외, shared 계약 변경 없음 전제 → 본 요구와 방향 일부 충돌), IDEA-20261208-232447 (INBOX, SidePanel 프리셋 버튼), INT-20261206-005538 (done, styleRequest 신설), INT-20261206-185956 (done, styleRequest 중심 EditPanel UX), INT-20261204-014558 (active, z_skill_csspicker 연동)

## 미해결 질문 (Open questions)
- [x] Playground 위치: 확장 SidePanel 내 신규 탭/모드 vs playground 플러그인처럼 독립 HTML 생성 vs 둘 다? → 답변: SidePanel 신규 모드 (packages/extension 대상) (2026-12-09)
- [x] 생성 프롬프트 전달 경로: 기존 styleRequest(500자 상한)에 담기 vs shared 계약에 신규 필드(spec §6 선행) vs 클립보드 복사만(데몬 미경유)? → 답변: 클립보드 복사만 (데몬 미경유, shared 계약 변경 없음) (2026-12-09)
- [x] 컨트롤·프리셋 구성 방식: 선택 요소의 컴포넌트·styleContext(cssVariables·detectedSystem)로부터 화면별 동적 도출 vs 범용 고정 카탈로그(카드·필드·버튼·링크)? → 답변: 혼합 — 범용 고정 카탈로그(카드·필드·버튼·링크) + 선택 요소 현재 계산값·CSS 변수로 초기값·대상 명칭 채움 (2026-12-09)
- [x] INT-20261208-232345(인라인 슬라이더, 프리셋 제외·계약 불변 전제)와의 관계: 본 intent로 흡수(해당 intent cancel) vs 병행(선후 의존) vs 본 intent 보류? → 답변: 병행 — 독립 진행, 슬라이더·세그먼트 UI 부품 중복 시 선구현 쪽 재사용 (2026-12-09)

## 작업 (Tasks)
- [x] T-01 [P2] Step 0 — 착수 전 확인: `ValueSlider`·`KeywordSegment` 존재 재확인 후 재사용/최소 신설 판정 (FR-2 / AC-2 선행) (2026-12-09)
- [x] T-02 [P2] Step 1 — 카탈로그·프리셋 정의: 신규 `lib/playground/catalog.ts`·`presets.ts`(+tests), 프리셋 5종 수치표 (FR-2·FR-3 / AC-2·AC-3) (2026-12-09)
- [x] T-03 [P2] Step 2 — hue→hex 유틸: 신규 `lib/playground/hue-to-hex.ts`(+test), 기본 S=75%·L=59% (FR-6 / AC-7) (2026-12-09)
- [x] T-04 [P2] Step 3 — 프롬프트 생성 순수 함수: 신규 `generate-prompt.ts`(+test)·도입/3그룹/제약 문단·previewState 미포함·FR-9 정제 (FR-5·FR-9 / AC-5·AC-6·AC-10) (2026-12-09)
- [x] T-05 [P2] Step 4·4a — 초기값 도출: 신규 `initial-values.ts`(+test), `Selection`·baseline·cssVariables → `PlaygroundTarget`·`PlaygroundValues` (FR-4 / AC-4) + main-world 계산값 수집 확장(edit-context·messages types, Tier 재산정) (2026-12-09)
- [x] T-06 [P2] Step 5 — Playground UI: 신규 `components/PlaygroundPanel.tsx`(+test), 4그룹 컨트롤·프리셋·"기본값" 표시·읽기 전용 미리보기·"프롬프트 복사" 폴백 (FR-2·FR-3·FR-7·FR-8 / AC-2·AC-3·AC-4·AC-8) (2026-12-09)
- [x] T-07 [P2] Step 6 — SidePanel 모드 전환 통합: `entrypoints/sidepanel/App.tsx` 모드 state·분기, 기존 편집 트리 불변 (FR-1 / AC-1·AC-9) (2026-12-09)
- [x] T-08 [P2] Step 7 — E2E(브라우저): 신규 `e2e/tests/ui/playground-prompt.spec.ts`, 모드 전환·프리셋·복사·클립보드 가정 실측 (AC-1·AC-3·AC-8 / NFR-6) (2026-12-09)
- [x] T-09 [P2] Step 8 — 전체 검증: extension test·typecheck·루트 lint/format·`packages/shared`·`daemon`·`mcp-server` diff 0줄 (AC-9·AC-11 / NFR-1) (2026-12-09)

## 결과 (Result)
- SidePanel "Playground" 모드·카탈로그 4그룹·프리셋 5종·프롬프트 미리보기/클립보드 복사 구현 완료(Tier 2, 테스트 110 files/767 pass·E2E `ui-shadcn` 통과·정합성 재판정 PASS).
- 상세: [result.md](result.md)
