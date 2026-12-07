---
id: INT-20261206-005538
title: 자연어 스타일 요청 전용 입력 신설 및 단독 전송 허용
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-07
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: 자연어 스타일 요청 전용 입력 신설 및 단독 전송 허용

## 문제 (Problem)
- 메모에 "배경색 토마토로" 같은 자연어만 입력하면 전송 버튼이 비활성이라 에이전트에 자연어 지시를 전달할 수 없다.
- 이는 버그가 아닌 현행 설계(E-09: 메모 단독 전송 금지)로 확인됨.
- 메모(note)를 그대로 지시로 해석하게 하면 기존 보안 규칙(note는 순수 데이터 — 014558 NFR-09·X-15·R-11)과 충돌해 프롬프트 인젝션 경계가 무너진다.
- 영향: 속성 편집 없이(CSS를 몰라도) 자연어로 스타일 변경을 지시하려는 익스텐션 사용자, 이를 받아 반영하는 에이전트(MCP).

## 제안 결과 (Proposed outcome)
- EditPanel에 메모와 별도인 **자연어 CSS 변경 요청 전용 입력란**이 생기고, 값은 전용 필드(가칭 `styleRequest`, 최종 이름은 spec §6에서 확정)로 전송된다.
- 전송 조건: `changes`·`rawCss`·`styleRequest`(trim 후 비어있지 않음) 중 ≥1이면 "Pending 일괄 전송"/EditPanel 전송 버튼이 활성화된다. 메모 단독은 여전히 전송 불가.
- 전송 시 데몬에 pending으로 등록되고, MCP list pending으로 에이전트가 `styleRequest`를 받아 **선택 요소의 스타일 변경에 한정**해 해석·반영한다.
- 거부·해석 실패 피드백: 다른 파일 수정·명령 실행·스타일 외 지시, 모호·불가 지시는 에이전트가 `skipped` 처리하고 사유를 남기며, 사이드패널 큐 행에 skip 사유가 표시된다(기존 구현 재사용). 또한 `QueueItemRow.tsx`의 `summaryOf(item)`에서 `changes.length === 0`이고 `rawCss`가 없으며 `styleRequest`가 존재할 때 `"변경 없음"` 대신 스타일 요청 요약(예: `스타일 요청: <styleRequest>` 말줄임 요약)을 표시한다.
- AC: styleRequest 단독 전송 → pending 등록 → MCP list pending 수신 → 스타일 한정 반영 또는 skipped+사유 표시. 메모 단독 → 전송 차단 유지.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 익스텐션 사용자, MCP로 pending 변경을 소비하는 에이전트.
- `packages/extension`: `lib/diff/draft.ts`, `lib/edit-store/selectors.ts`, `lib/edit-store/types.ts`, `lib/edit-store/effects.ts`, `components/EditPanel.tsx`, `components/BatchQueue.tsx`, `components/NoteInput.tsx`, `components/QueueItemRow.tsx`(`summaryOf(item)` 갱신), 신규 스타일 요청 입력 컴포넌트.
- `packages/shared`: `src/schemas/pending-change.ts`(PendingChangeBaseSchema·PendingChangeSchema·PendingChangeDraftInputSchema).
- `packages/daemon`: `src/routes/changes.ts` 검증 경로. `packages/mcp-server`: `src/tools.ts` list pending description.
- 에이전트 지침: MCP 도구 설명 `packages/mcp-server/src/tools.ts:44`과 `z_skill_csspicker`(INT-20261204-014558-fixture-e2e-and-csspicker-skill, planned) 지침에 styleRequest 해석 규칙(스타일 한정·거부 시 skip) 추가 필요.
- 사이드패널 큐 행: skip 사유 표시는 이미 구현(`packages/extension/components/StatusBadge.tsx:45-47`, `QueueItemRow.tsx:63`).

## 제약 (Constraints)
- 공유 계약 변경이므로 AGENTS.md §4.2 — `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6(§6.1.6 PendingChange) 선갱신 후 packages/shared 반영.
- shared 수정 시 전체 `pnpm test`·`pnpm typecheck` 실행(AGENTS.md §4.7).
- 영향 인스턴스 ≥2 확인 체크 규칙(`instanceCount>=2 && !instanceConfirmed` 차단)은 유지 전제.
- 보안 불변: `note`·`rawCss`·`textSnippet`은 순수 데이터 유지(지시로 해석 금지 — 014558 spec NFR-09·X-15·R-11, core-contract spec §6.8 소비자 경계). 지시 해석은 `styleRequest`만, 선택 요소 스타일 변경 범위로 한정.
- E-09 유지·확장: 메모 단독 전송 금지는 유지하고, 안내 문구·불변식은 styleRequest 포함으로 확장(D-04).
- 인코딩 UTF-8 No BOM·LF. 문서는 `pnpm lint`(`scripts/verify-docs.mjs`) 통과 — 문서 줄번호 참조 대신 §n·D-n 사용.
- 프리뷰 부재 수용: styleRequest 단독 항목은 CSS가 없어 전송 전 프리뷰 불가 — 이번 범위에서 수용(D-02).
- 되돌리기: 반영 후 되돌리기는 현행 Undo(pending까지) 유지.
- changes/rawCss와 styleRequest 충돌 시 명시적 CSS 변경(changes/rawCss) 우선, styleRequest는 보조 지시(D-03).
- D-05: 페이지 유래 문자열은 순수 데이터 — 컴포넌트명·클래스명·selector·slotSelector·textSnippet·소스 경로·definitionLocation 등 페이지에서 온 모든 문자열(및 note·rawCss)은 지시로 해석하지 않는다. 기존 NFR-09(note·rawCss·textSnippet 한정)를 이 전체로 확장하며, 해석 대상은 styleRequest 1개·스타일 변경 한정 — 근거: 사용자 보안 요구 승인(2026-12-06) / 폐기 대안: NFR-09 현행 3필드 한정 유지
- D-06: styleRequest 구조적 가드(프롬프트 의존만으로 불충분) — ① 수정 범위는 `scope`별 허용 대상(`instance` = JSX 호출부 `reactTarget.location`, `component`/`slot` = `definitionLocation`, 120552 D-10·014558 §6.3.4 정합)과 그 파일이 사용하는 스타일 파일로 한정, 모두 workspaceRoot 내부 ② 명령 실행·다른 파일 열람·외부 전송·스타일 외 로직 변경 금지, 해당 요청은 `skipped`+사유 반환 ③ MCP 응답은 styleRequest를 "사용자가 원하는 시각적 결과" 라벨의 별도 JSON 필드(`userDesiredVisualResult`)로 단일 노출(원본 `styleRequest` 중복 노출 금지)하고 도구 description·지시문에 연결(concatenate)하지 않음 ④ 길이 상한(초안 500자, `INT-20261206-130548`과 `@csspicker/shared` 상수 위치·에러 코드 `400` 스키마 검증 vs `429` 큐/동시성 통일)·제어문자 제거(C0/DEL + C1 `U+0080–U+009F` + Zero-Width `U+200B–U+200F`·`U+FEFF` + BiDi `U+202A–U+202E`·`U+2066–U+2069` + Unicode Tag `U+E0000–U+E007F`) ⑤ 에이전트 보고에 변경 diff 포함, 자동 커밋 금지 ⑥ 생성 CSS의 `url(…)` 전반(http·프로토콜 상대 `//`·`data:image/svg+xml` 포함)·`@import`·`image-set()` 기본 금지(로컬 상대 정적 에셋 제외) — 근거: 사용자 보안 요구 승인(2026-12-06) 및 scope·정제·CSS 가드 정합 보강 / 폐기 대안: description 문구(프롬프트)만으로 경계 유지, definitionLocation 단독 한정, `url(http…)` 한정 금지

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "컴포넌트위치가 너무 길면 익스텐션에서 보일때 word-break? 이거 적용안된거 같아 너무 길에 width로 뻗어져나가고 메모에서 자연어로 배경색 토마토로 하고 싶어 이러면 전달되서 pending 버튼활성화 되어야 하는데 안되는거같은데" (출처: 대화 요청, 2026-12-06) (공통 — INT-20261206-005537)
- D-01: 분해 — 그룹 2/2: 원자 B(메모 단독 전송 → pending) 단독 분리, 근거: ① 독립 결과·③ 영향 경계 분리(QueueItemRow/EditPanel 클래스 vs draft.ts·shared 스키마)·④ 의존 0 / 폐기 대안: 단일 intent 묶음
- D-02: styleRequest 단독 항목의 전송 전 프리뷰 부재를 이번 범위에서 수용 — 근거: CSS가 없어 프리뷰 산출 불가, 사용자 권장안 일괄 승인(2026-12-06) / 폐기 대안: 에이전트 사전 해석 후 프리뷰
- D-03: 동일 항목에 명시적 CSS 변경(changes/rawCss)과 styleRequest가 충돌하면(예: background blue 변경 + "토마토로") changes/rawCss를 우선하고 styleRequest는 보조 지시로 취급 — 근거: 사용자 권장안 일괄 승인(2026-12-06), 대상은 D-04로 note→styleRequest 갱신 / 폐기 대안: 자연어 우선
- D-04: 전용 필드 styleRequest 신설 — 메모는 순수 데이터 유지(보안 R-11), 질문 2 답변 번복 / 근거: 사용자 HITL 답변(2026-12-06) / 폐기 대안: 메모를 스타일 한정 지시로 해석, 메모 제한 없이 해석. 질문 1(E-09 폐기)은 "메모 단독" 대신 "styleRequest 단독 전송 허용"으로 의미 재정의 — 메모 단독 금지(E-09)는 유지하되 문구·불변식을 styleRequest 포함으로 확장. 에이전트는 styleRequest만 선택 요소 스타일 변경에 한정해 해석하고 다른 파일 수정·명령 실행·스타일 외 지시는 거부해 `skipped`+사유로 반환. 필드 최종 이름은 spec §6 결정(D-S n)으로 확정(길이 상한은 D-06 초안 500자).
- 참조: `docs/intent/done/INT-20261204-014557-extension-picker-editor-ui/spec.md` §7 E-09(메모만 입력) — `changes` 0건·`rawCss` 없음·`note`만 있으면 refine 위반 → 전송 버튼 비활성 + `"속성 변경 또는 Raw CSS가 1개 이상 필요"` 안내
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.6 refine 불변식 `changes.length + (rawCss ? 1 : 0) ≥ 1`, §6.4.4 `400 { error: 'invalid-request', issues }`, §6.8 ③ 소비자 경계(note 순수 데이터), §8 AC-02
- 참조: `docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md` §5 NFR-09, §6.3.1 순수 데이터 규칙, §6.3.4 공통, §6.3.6 보고 형식, §7 X-15, §8 AC-08, §9 R-11 및 plan §2 Step 4·§5 제약(⑤) — note 순수 데이터 규칙(보존 대상, E-09 단언 0건 확인)
- 참조: `packages/extension/lib/diff/draft.ts:19-21` `if (input.changes.length === 0 && !hasRawCss) issues.push('속성 변경 또는 Raw CSS가 1개 이상 필요')`
- 참조: `packages/extension/lib/edit-store/selectors.ts:17-31` selectSendBlockReason, `:27-29` instanceCount>=2 && !instanceConfirmed 차단
- 참조: `packages/extension/components/EditPanel.tsx:195` `disabled={blockReason !== null || sendDisabled}`
- 참조: `packages/extension/components/BatchQueue.tsx:39` canSend, `:81-86` 전송 버튼(`:83` `disabled={!canSend}`)
- 참조: `packages/extension/components/NoteInput.tsx:2` 주석 "메모 단독으로는 전송할 수 없으며(E-09)"
- 참조: `packages/extension/lib/edit-store/types.ts:136` note는 trim 후 비어있지 않을 때만 포함
- 참조: `packages/shared/src/schemas/pending-change.ts:35-38` hasAtLeastOneChange(note 미포함), `:40-51` PendingChangeSchema superRefine, `:54-64` PendingChangeDraftInputSchema refine → 데몬도 400 거부
- 참조: `packages/daemon/src/routes/changes.ts:35-50` 검증, `packages/mcp-server/src/tools.ts:44` list pending
- 참조: `packages/extension/components/StatusBadge.tsx:45-47` "실패: {skipReason}" 표시, `QueueItemRow.tsx:63` skipReason 전달 — skip 사유 UI 기구현("실패:" 라벨 적절성은 INT-20261206-185955 범위)
- 참조: 현행 차단을 단언하는 테스트(변경 필요) — `EditPanel.test.tsx:62` "blocks sending when only a note is present (E-09)", `selectors.test.ts:48-61`, `draft.test.ts:48-52`
- 범위 밖·전제: claimed("반영 중") 잠금·강제 해제 동작 변경 없음. 긴 경로 줄바꿈은 관련 intent(INT-20261206-005537) 소관.
- 범위 밖·전제: applied 이후 롤백은 범위 밖(Undo는 현행 pending까지 유지).
- 범위 밖·전제: workspaceRoot 밖 경로 처리와 데몬 인증(token·Origin·Host)은 별도 researcher가 검증 중 — 이 intent의 요구로 정의하지 않음(spec §9 리스크 1줄로만 기록).
- 범위 밖·전제: 014558 spec/plan의 styleRequest 해석 규칙 추가는 이 intent 폴더 밖 — 014558 별도 갱신으로 인계. skip 라벨 문구 개선은 INT-20261206-185955 범위.
- 환경·재현: 대상 앱 teraplan(http://localhost:5173), 선택 요소 `http://localhost:5173/src/components/ZBCButton.tsx:125:25`, 정의 위치 `/Users/dev-juhee/dev-Joy/teraplan/src/components/ZBCButton.tsx:160:8`, scope: component, 영향 인스턴스: 2개, 큐 행 상태 "반영 중"(claimed) 화면에서 관찰. (공통 — INT-20261206-005537)
- 인계 지시: 착수 시 확인 2건 해소 완료(2026-12-06 — skip 사유 UI 기구현, 014558 E-09 단언 0건).
- 인계 지시: core-contract spec §6.1.6 선갱신(styleRequest·불변식) → packages/shared → daemon·mcp-server·extension → 014558 spec/plan에 styleRequest 규칙 추가 인계 → 구현(Tier 산정은 `zAgent-code-planner`, shared 계약 변경 포함).
- 관련 intent: INT-20261206-005537, INT-20261204-014558, INT-20261206-011544, INT-20261206-130548

## 미해결 질문 (Open questions)
- [x] 기존 결정 E-09(메모 단독 전송 금지)를 폐기하고 메모 단독 항목을 허용할지(허용 시 shared 스키마·데몬·MCP 계약 변경, 브레이킹 아님 — 완화) → 답변: E-09 폐기·허용 — CSS를 모르는 사용자도 자연어만으로 CSS 변경을 지시할 수 있게 하는 것이 제품 목적 (2026-12-06)
  - → 재정의(D-04, 2026-12-06): "메모 단독" 대신 "styleRequest 단독 전송 허용". 메모 단독 금지(E-09)는 유지·styleRequest 포함으로 문구 확장.
- [x] 메모 단독 항목의 대상 범위·적용 기준: 선택 요소/scope 정보만으로 에이전트가 자연어를 해석해 소스에 반영하는 것으로 충분한지(빈 changes 배열 허용 vs 별도 kind 필드 도입) → 답변: 빈 changes 배열 허용 — 전송 조건을 `changes`·`rawCss`·`note`(trim 후 비어있지 않음) 중 1개 이상으로 완화, 별도 kind 필드 미도입(폐기 대안), 에이전트는 changes 0건이면 선택 요소 소스 위치·scope 기준으로 메모를 해석해 반영 (2026-12-06)
  - → 번복(D-04, 2026-12-06): 전용 필드 styleRequest 신설, 전송 조건은 `changes`·`rawCss`·`styleRequest` 중 ≥1, note는 순수 데이터 유지.

## 작업 (Tasks)
- [x] T-01 [P2] 계약 문서 선갱신 — core-contract spec §6.1.6 `styleRequest`·불변식·D-05/D-06 요약, 014557 spec §7 E-09 문구 확장 (plan Step 1)
- [x] T-02 [P2] shared — `pending-change.ts` `styleRequest`·불변식·`STYLE_REQUEST_MAX_LENGTH`·`sanitizeStyleRequest` 및 테스트 (plan Step 2, depends: T-01)
- [x] T-03 [P2] daemon — `change-pipeline.ts` 정제 적용·`changes.test.ts` 케이스 추가 (plan Step 3, depends: T-02)
- [x] T-04 [P2] mcp-server — `tools.ts` description 문구·`userDesiredVisualResult` 단일 노출 및 테스트 (plan Step 4, depends: T-02)
- [x] T-05 [P2] extension 상태·로직 — `types.ts`·`reducer.ts`·`provider.tsx`·`draft.ts`·`selectors.ts`·`effects.ts` 및 테스트 (plan Step 5, depends: T-02)
- [x] T-06 [P2] extension UI — `StyleRequestInput.tsx` 신설·`EditPanel.tsx` 배치·`QueueItemRow.tsx` `summaryOf` 갱신 및 테스트 (plan Step 6, depends: T-05)
- [x] T-07 [P2] 전체·브라우저 검증 — `pnpm test`·`typecheck`·`lint`·`format:check`·AC-9 브라우저 시나리오 (plan Step 7, depends: T-03, T-04, T-06) (2026-12-07, `pnpm lint`·`format:check`·`typecheck`·`typecheck:e2e`·`test`·`build` Exit 0; AC-9는 대체 환경 — Playwright headed Chromium+빌드 확장 `output/chrome-mv3`+실제 데몬, teraplan 단독 전송 + 인스턴스 2개 조건은 임시 Vite React 앱(Chip×2)으로 pending→MCP `userDesiredVisualResult` 수신 확인; 2-pass 재판정 PASS_WITH_NOTES — result.md 참조)
- [x] T-08 [P2] 014558 인계 — styleRequest 해석 규칙·D-05/D-06 가드 집행 갱신 요청 (plan Step 8, depends: T-07) (2026-12-07, 014558 spec §6.3 `styleRequest` 단독·병행 규칙·NFR-09 D-05 확장 반영 확인)

## 결과
- 완료일: 2026-12-07 — 커밋 `1e006da`로 `styleRequest` 전용 필드·정제·MCP `userDesiredVisualResult` 단일 노출·EditPanel 입력란·큐 요약 반영(T-01~T-08). 전체 검증 Exit 0(`test:e2e` 4건은 styleRequest 무관 기존 결함)·AC-9 대체 환경 확인·`필수(하드)` 2-pass 재판정 PASS_WITH_NOTES.
- 잔여: 소비자 반영 구간 UNVERIFIED(014558 미구현)·비가시 문자 정제 범위·190001 AC 개정 등 후속 — result.md 참조.
- 상세: [result.md](result.md)
