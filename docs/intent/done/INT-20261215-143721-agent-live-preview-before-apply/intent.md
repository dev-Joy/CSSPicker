---
id: INT-20261215-143721
title: 에이전트 주도 브라우저 라이브 프리뷰(소스 수정 전 DOM/CSS 임시 적용·확정 반영)
status: done
priority: P2
created: 2026-12-15
updated: 2026-12-15
updated_at: 2026-12-15T14:47:28+09:00
---

# Intent: 에이전트 주도 브라우저 라이브 프리뷰(소스 수정 전 DOM/CSS 임시 적용·확정 반영)

## 문제 (Problem)
- 현재 CSSPicker는 에이전트가 소스 파일을 직접 수정한 뒤에야 HMR로 변경 결과를 확인할 수 있어, "그림자 은은하게" 같은 자연어 스타일 요청을 여러 번 미세 조정할 때마다 소스 읽기·수정·HMR 왕복이 반복되어 LLM 토큰 낭비, 대기 시간 증가, 소스 파일 오염(`git diff` 누적)이 발생한다.

## 제안 결과 (Proposed outcome)
- 에이전트가 소스 코드를 수정하기 전에 MCP 도구(예: `preview_styles` / `clear_preview`)로 Daemon → WS → Extension 프리뷰 엔진에 임시 스타일(및 시안 비교)을 전달해 브라우저 화면에 즉시 반영하고, 사용자가 SidePanel에서 확인·되돌리기·확정한 뒤 확정된 변경만 실제 소스에 1회 반영하고 프리뷰를 정리하는 역방향 라이브 프리뷰 워크플로우를 제공한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- CSSPicker 사용자(자연어 스타일 편집 워크플로우), `@csspicker/shared`, `@csspicker/daemon`, `@csspicker/mcp-server`, `@csspicker/extension`(SidePanel·프리뷰 엔진), `z_skill_csspicker` 워크플로우, 계약 SSOT 문서 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6, `scripts/verify-docs.mjs`.

## 제약 (Constraints)
- 공유 계약 스키마 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` (§6, §6.4.4, §6.4.5, §6.5) 선행 갱신 필수(`AGENTS.md` §4-2), 신규 HTTP 엔드포인트 추가 시 `scripts/verify-docs.mjs` 레지스트리 동기화 필수.
- 패키지 의존 방향 단방향(`@csspicker/shared` ← `daemon`·`mcp-server`·`extension`), `shared`는 `zod` 외 런타임 의존성 금지, `mcp-server`는 데몬 HTTP 프록시 전용(`AGENTS.md` §4-1).
- `packages/daemon/src/ws-hub.ts:159-173`은 서버→클라이언트 `broadcast` 단방향이므로 확장→데몬 확정/되돌리기 회신은 기존 HTTP `POST` 패턴을 유지해 보안 표면을 최소화한다.
- 보안: `packages/daemon/src/security.ts:17,57-72`의 `AuthClient ('mcp' | 'extension')` 경계로 에이전트 프리뷰 제안과 확장 확정/거절 권한을 구분하고, `127.0.0.1` 바인딩·`X-CSSPicker-Token`·`validateRawCss`/외부 URL 차단을 유지한다.
- 프리뷰 키 격리: `packages/extension/lib/preview/engine.ts:48,55-159`의 단일 `<style id="__csspicker_preview__">` (`PREVIEW_STYLE_ID = '__csspicker_preview__'`, `packages/shared/src/constants.ts:30`)에서 사용자 draft Reset/Undo·`PREVIEW_CLEAR`(`packages/extension/lib/messages/background-router.ts:368-392`)와 충돌하지 않도록 에이전트 프리뷰 전용 키 공간(예약 prefix)을 격리해야 한다.
- 타깃 해석: 현행 `packages/extension/lib/preview/controller.ts:51-132`·`packages/extension/lib/preview/targets.ts:75-147`은 `data-cp-mount` 토큰(`i-`/`c-`) 기반이므로, 에이전트 프리뷰는 기존 Pick/Pending 항목의 `changeId`/`mountTokens` 재사용 또는 일반 CSS 셀렉터 타깃 해석을 안전 가드와 함께 지원해야 한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 사용자 요청 — "LLM에 보내기전에 미리보기하고 너가 직접 DOM 조작해서 조정한거 먼저 보여주고 하면 안되나?" / "자연어로 그림자 은은하게 하면 미리보기로 한번 보고 그 다음에 수정해야 토큰 낭비도 줄어들거아니야" (출처: 대화 요청)
  핵심 흐름: 요소 Pick + 자연어 요청 → 에이전트가 소스 수정 전 MCP로 프리뷰 전달 → Daemon → WS → Extension이 브라우저 DOM/CSS에 즉시 임시 적용 → 사용자 화면 확인 후 `[마음에 듦 → 소스 반영] / [되돌리기] / [조금만 더 수정]` → 확정 시에만 실제 소스 1회 반영 및 프리뷰 정리.
- D-01: 역방향 프리뷰 전달은 신규 프로토콜 대신 기존 `MCP → Daemon HTTP → WsHub.broadcast → SidePanel → Background SW → Content PreviewEngine` 파이프라인을 재사용한다 — 근거: 기존 양방향 인프라 및 `PreviewEngine` 재사용으로 변경 범위 최소화 / 폐기 대안: 별도 WS 서버 또는 외부 브라우저 자동화 도구 단독 사용(SidePanel UX·세션 단절).
- D-02: 확장→데몬 사용자 확정/되돌리기 회신은 WS 업스트림 추가 대신 기존 HTTP `POST` 패턴을 사용한다 — 근거: `ws-hub.ts` 단방향 구조 유지로 보안 표면·복잡도 최소화 / 폐기 대안: `ws-hub.ts` 클라이언트 메시지 핸들러 신설.
- 참조: `packages/shared/src/constants.ts:2-8,30,33-37` (`DAEMON_HOST`, `DEFAULT_PORT`, `PORT_RANGE_END`, `TOKEN_HEADER`, `WS_PATH`, `WS_PROTOCOL`, `PREVIEW_STYLE_ID = '__csspicker_preview__'`)
- 참조: `packages/shared/src/schemas/ws-events.ts:9-28` (`WsServerEventSchema`)
- 참조: `packages/shared/src/schemas/http.ts:17-150` (HTTP 요청/응답·오류 스키마)
- 참조: `packages/shared/src/schemas/mcp.ts:13-49` (MCP 도구 5종 스키마·`MCP_ERROR_CODES`)
- 참조: `packages/daemon/src/server.ts:184,234-240,251-278,299` (`emit`, `createRouter`, `attachWsHub`)
- 참조: `packages/daemon/src/ws-hub.ts:15-21,52-178` (`WsHub`, `broadcast`)
- 참조: `packages/daemon/src/security.ts:17,57-72` (`AuthClient = 'mcp' | 'extension'`, `authorizeCredentials`)
- 참조: `packages/mcp-server/src/tools.ts:16-22,37-127` (`TOOL_NAMES`, `registerTools`)
- 참조: `packages/mcp-server/src/daemon-client.ts:47-53,106-355` (`DaemonClient`, `createDaemonClient`)
- 참조: `packages/extension/lib/daemon-client/connection.ts:74-315` (`createDaemonConnection`, `ws.onmessage :252-266`)
- 참조: `packages/extension/lib/edit-store/provider.tsx:200-205` (edit-store provider WS 이벤트 연동)
- 참조: `packages/extension/lib/edit-store/reducer.ts:192-229` (edit-store reducer 상태 전이)
- 참조: `packages/extension/lib/edit-store/effects.ts:40-75,170-186` (edit-store effects 프리뷰 동기화)
- 참조: `packages/extension/lib/messages/types.ts:16-37,116-136` (확장 메시지 계약 타입)
- 참조: `packages/extension/lib/messages/background-router.ts:74-100,277-392` (Background SW 메시지 라우터·`PREVIEW_CLEAR`)
- 참조: `packages/extension/lib/messages/install-content.ts:77-396` (Content Script 메시지 핸들러)
- 참조: `packages/extension/lib/preview/engine.ts:48,55-159` (`PreviewEngine` 단일 `<style>` 주입 엔진)
- 참조: `packages/extension/lib/preview/controller.ts:51-132` (프리뷰 컨트롤러·`data-cp-mount` 해석)
- 참조: `packages/extension/lib/preview/rule.ts:8,32-94` (프리뷰 CSS 규칙 생성)
- 참조: `packages/extension/lib/preview/targets.ts:75-147` (`data-cp-mount` 타깃 조회)
- 참조: `packages/extension/entrypoints/sidepanel/App.tsx:352-374,873-971` (SidePanel 메인 앱)
- 참조: `packages/extension/components/EditPanel.tsx:46-215` (편집 패널 UI)
- 참조: `packages/extension/components/BatchQueue.tsx:24-109` (대기 큐 UI)
- 참조: `packages/extension/components/QueueItemRow.tsx:45-200` (큐 항목 행 UI)
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` (§6, §6.4.4, §6.4.5, §6.5 — 공유 계약 SSOT)
- 범위 밖·전제: 범위 밖 — 데몬 상시 실행(`launchd`/auto-start)·Chrome Native Messaging 페어링 제거(별도 사용성 intent 후보), `INT-20261215-140844-dom-drag-move-edit`(드래그 DOM 이동), `INT-20261215-140846-daemon-headless-cli-runner`(Headless CLI 실행) / 전제 — `INT-20261204-014556`(코어 브리지), `INT-20261204-014557`(Extension SidePanel·프리뷰 엔진) 완료 기반.
- 환경·재현: 로컬 개발 환경(macOS/Linux/Windows), Chrome MV3 SidePanel + 로컬 React/HTML 앱(`127.0.0.1` / `localhost` / `[::1]`), `packages/daemon` (`127.0.0.1:19520~19529`), `packages/mcp-server` (stdio).
- 인계 지시: 미해결 질문 3건을 `z_skill_grill_me`로 확정한 뒤 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 산출한다.

## 미해결 질문 (Open questions)
- [x] 미리보기 조작 범위: A(CSS/스타일 중심 — 기존 `PreviewEngine` 재사용, React 리렌더링 안전)로 시작할지, B(CSS + 텍스트/클래스/DOM 구조 변경까지)를 함께 포함할지? → 답변: A. CSS/스타일 중심 (색·여백·그림자·폰트·레이아웃·:hover 등, 기존 PreviewEngine 재사용) (2026-12-15)
- [x] 다중 시안 비교(안 1 / 안 2 / 안 3): 에이전트가 여러 시안을 한 번에 보내 SidePanel에서 클릭 전환 비교하는 기능을 1차 버전에 포함할지, 단일 프리뷰 적용·되돌리기부터 먼저 구현할지? → 답변: 다중 시안 비교(안 1 / 안 2 / 안 3) 1차 포함 (에이전트가 여러 시안을 한 번에 전달하고 SidePanel에서 클릭 전환 비교) (2026-12-15)
- [x] 확정 후 소스 반영 연계 방식: 사용자가 SidePanel에서 `[마음에 듦 → 소스 반영]`을 누른 뒤 ① 에이전트가 대기(long-poll/도구 재호출)해 자동 반영할지, ② 확정 상태만 데몬에 기록하고 사용자가 에이전트에게 "확정한 거 반영해줘"로 이어갈지? → 답변: ② 데몬에 확정 상태 기록 후 사용자가 에이전트에게 "반영해줘" 요청 (MCP 도구 타임아웃 회피 및 안정적 검토) (2026-12-15)

## 작업 (Tasks)
- [x] T-01 [P2] 계약 SSOT(§6) · verify-docs 동기화 및 @csspicker/shared 스키마·상수·CSS 안전성 검증기 구현 (Plan Step 1~2) (2026-12-15)
- [x] T-02 [P2] @csspicker/daemon 프리뷰 스토어·/previews* 라우트·AuthClient 경계 및 @csspicker/mcp-server 도구 3종 구현 (Plan Step 3~4) (2026-12-15)
- [x] T-03 [P2] @csspicker/extension 프리뷰 엔진 키 격리·안전 타깃 해석 및 WS·메시지·스토어 연동 (Plan Step 5~6) (2026-12-15)
- [x] T-04 [P2] @csspicker/extension SidePanel AgentPreviewPanel 다중 시안 UI 및 E2E·전수 품질 게이트 검증 (Plan Step 7~8) (2026-12-15)

## 결과
- 계약 SSOT(§6.4.4/§6.4.5/§6.5) 선행 갱신 및 `@csspicker/shared` 프리뷰 스키마·상수·`css-safety.ts`, `@csspicker/daemon` `preview-store.ts`·`/previews*` 라우트·`AuthClient` 403 경계, `@csspicker/mcp-server` 도구 3종(`preview_styles`, `get_preview_status`, `clear_preview`)을 구현했다.
- `@csspicker/extension` 프리뷰 엔진 키 격리(`AGENT_PREVIEW_KEY_PREFIX`), 안전 셀렉터 가드, WS·메시지·스토어 연동(`use-agent-previews.ts`) 및 SidePanel `AgentPreviewPanel.tsx` 다중 시안 전환·확정·되돌리기 UI를 구현했다.
- `pnpm typecheck`·`typecheck:e2e`·`oxlint`·`lint:invariants`(16/16)·`test:scripts`(22/22)·`format:check`(456 files)·`build`·`pnpm test`(192 files/1,584 tests)·`test:e2e:core`(36/36)·`agent-preview-ui.spec.ts`(1/1, 콘솔 에러 0건) 및 `zAgent-conformance-reviewer` 2-pass PASS를 완료했다.
- 상세: [result.md](result.md)
