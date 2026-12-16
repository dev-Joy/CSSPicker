---
id: INT-20261215-140846
title: 로컬 브릿지 데몬 Headless 코딩 에이전트 CLI 자동 탐지·실행 및 로그 스트리밍
status: done
priority: P2
created: 2026-12-15
updated: 2026-12-16
updated_at: 2026-12-15T14:21:00+09:00
---

# Intent: 로컬 브릿지 데몬 Headless 코딩 에이전트 CLI 자동 탐지·실행 및 로그 스트리밍

## 문제 (Problem)
- 현재 CSSPicker는 `@csspicker/mcp-server`(`packages/mcp-server/src/server.ts:8-32`, `packages/mcp-server/src/tools.ts:16-22`)를 통해 기존 에이전트 세션에서 수동으로 변경 큐를 당겨오는 방식만 지원하므로, 현행 확장 로드·데몬 수동 실행·페어링·수동 MCP 호출 등 다단계 절차가 사용성을 크게 떨어뜨리고 브라우저에서 [적용] 클릭 즉시 코드 수정 → HMR 반영까지 원스톱으로 끝내는 비주얼 편집 워크플로우를 지원하지 못한다.

## 제안 결과 (Proposed outcome)
- `@csspicker/daemon`에 로컬 코딩 에이전트 CLI(`claude -p`, `opencode run`, `codex exec`, `gemini` 등) 자동 탐지(Auto-Discovery, 설정 저장)와 Headless 자식 프로세스(`spawn`) 실행기를 추가해, 수동 MCP 호출 없이 브라우저 [적용] 클릭 한 번으로 즉시 코드 수정까지 이어지는 단순한 사용성을 제공한다.
- 실행 중 stdout/stderr 진행 상태와 결과를 WebSocket(`/ws`, `packages/daemon/src/ws-hub.ts:14-80`)으로 브라우저 UI 상태 배지에 실시간 스트리밍하면서 기존 MCP 큐 연동과 하이브리드로 공존하게 한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- `@csspicker/daemon`(`packages/daemon/src/server.ts:79,234-240`, `packages/daemon/src/ws-hub.ts:14-80`), `@csspicker/shared`(실행 상태/로그 이벤트 스키마), `@csspicker/extension`(적용 트리거·실시간 실행 상태 배지 UI).

## 제약 (Constraints)
- 데몬은 `127.0.0.1` 고정 바인딩 및 페어링 토큰 인증 불변 규칙을 유지하며, CLI 실행 대상 작업 디렉터리는 검증된 `projectRoot` 내부로 제한해야 한다.
- 프롬프트 템플릿에 "인라인 `style` 속성 직접 삽입 금지, 프로젝트 기존 스타일링 시스템(Tailwind·디자인 토큰·CSS 변수)으로 변환 적용" 규칙을 고정한다.
- 기존 MCP 도구 5종 동작을 깨뜨리지 않는다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 브라우저에서 개발 중인 F-E DOM 선택·스타일 편집·드래그 이동 변경사항을 로컬 브릿지 경유로 코딩 에이전트에 전달하고, `data-source` 빌드 플러그인·Headless CLI 실행·`<script src>`/`npx` 원커맨드 배포까지 확장하려는 제안 중 CSSPicker 미구현 항목 전체를 분해해 intent로 등록한다. 현행 확장 로드·데몬 수동 실행·페어링·수동 MCP 호출 등 다단계 절차가 사용성을 크게 떨어뜨리므로("사용성이 너무 불편해.. 사용하기 쉽게"), 설치·설정·적용 과정을 최소화해 누구나 즉시 쓸 수 있는 단순한 사용성(Zero-Config)을 최우선 목표로 한다. (출처: 대화 요청) (공통 — INT-20261215-140844)
- D-01: 기존 CSSPicker 구현(Chrome Extension MV3, React 16~19 Fiber + Source Map 역매핑, Local Bridge Daemon `127.0.0.1` 포트 `19520~19529`, MCP stdio 서버 도구 5종, 스타일 편집 UI)은 이미 완료된 기반이므로 재구현하지 않고 미구현 4개 영역만 신규 intent로 분해한다 — 근거: 완료된 기반 기능 중복 구현 방지 및 미구현 영역 집중 / 폐기 대안: 기존 기능 포함 단일 초대형 intent 작성 또는 `<script src>` 단일 항목만 우선 등록. (공통 — INT-20261215-140844)
- D-02: 분해 — 그룹 3/4: 데몬 Headless CLI 자동 탐지·실행 및 로그 스트리밍 분리, 근거: ① 독립 결과·② 단독 완료 가능·③ 영향 경계 분리·④ 선후 의존 없음·⑤ AC 독립 검증 가능 / 폐기 대안: DOM 이동 또는 npx 배포와 단일 intent로 묶음.
- 참조: `packages/daemon/src/server.ts:79,234-240` 데몬 HTTP 라우터 및 현행 `child_process` 사용처
- 참조: `packages/daemon/src/ws-hub.ts:14-80` WebSocket `/ws` 허브
- 참조: `packages/mcp-server/src/server.ts:8-32` 현행 MCP stdio 서버
- 참조: `packages/mcp-server/src/tools.ts:16-22` 현행 MCP 도구 5종
- 범위 밖·전제: `<script src>` 번들 주입이나 `npx` 패키징은 그룹 4 범위이며, 본 intent는 기존 Extension + Daemon 환경에서 단독 동작·검증 가능해야 한다.
- 환경·재현: CSSPicker pnpm 모노레포(`packages/shared`, `packages/daemon`, `packages/mcp-server`, `packages/extension`), NodeNext ESM, `packages/shared` ← `daemon`·`mcp-server`·`extension` 단방향 의존, 데몬 `127.0.0.1` 고정 바인딩. (공통 — INT-20261215-140844)
- 인계 지시: specplan 작성 시 명령 인젝션 방지(`shell: false` 고정 인자 배열), 동시 실행 락/취소, 타임아웃 및 페어링 권한 검증을 보안 필수 항목으로 다룰 것.
- 관련 intent: INT-20261215-140844, INT-20261215-140845, INT-20261215-140847

## 미해결 질문 (Open questions)
- [x] 브라우저에서 [적용] 클릭 시 Headless CLI의 파일 수정 권한 정책을 어떻게 둘지(예: 기본 자동 적용 vs 데몬 실행 시 opt-in 플래그 필요)? → 답변: 기본 활성화(브라우저 [적용] 클릭 시 검증된 projectRoot 내 즉시 적용) (2026-12-15)
- [x] 1차로 지원하는 Headless CLI 어댑터 대상을 어디까지로 할지(`claude`, `codex`, `opencode`, `gemini` 중 우선순위)? → 답변: 4종 모두 자동 탐지·어댑터 지원 (claude, codex, opencode, gemini) (2026-12-15)

## 작업 (Tasks)
- [x] T-01 [P2] 공유 계약 SSOT §6 선행 갱신 및 `@csspicker/shared` runner 스키마·상수·WS `run:*` 이벤트 확장 (plan Step 1, FR-01~07 / AC-01, AC-04) (2026-12-16)
- [x] T-02 [P2] `@csspicker/daemon` 4종 CLI 어댑터(claude·codex·opencode·gemini)·Auto-Discovery·`agent-config.json`(`0600`) 영속화 (plan Step 2, FR-01·02 / AC-01) (depends: T-01) (2026-12-16)
- [x] T-03 [P2] 고정 프롬프트 빌더(인라인 style 금지) 및 `RunnerService`(`shell: false`·락·타임아웃·취소·배칭·토큰 마스킹) 구현 (plan Step 3, FR-03~07 / AC-02~05) (depends: T-02) (2026-12-16)
- [x] T-04 [P2] 데몬 HTTP 라우트 5종(`/agents`·`/agents/config`·`/runs`·`/runs/:runId`·`/runs/:runId/cancel`) 등록·`server.ts` 조립·MCP 도구 5종 회귀 검증 (plan Step 4, FR-01~07 / AC-01·02·04·05·06) (depends: T-03) (2026-12-16)
- [x] T-05 [P2] `@csspicker/extension` 원클릭 `[적용]`·실시간 상태 배지·로그 스트림·`[취소]` UI 및 MCP 폴백 (plan Step 5, FR-08 / AC-07) (depends: T-04) (2026-12-16)
- [x] T-06 [P2] 전체 lint·typecheck·test·build·E2E(`test:e2e:core`)·브라우저 검증 및 정합성 2-pass 리뷰 (plan Step 6, 전체 / AC-08) (depends: T-05) (2026-12-16)

## 결과
- 완료일: 2026-12-16 — `@csspicker/shared` runner 스키마·상수·WS `run:*` 5종(계약 SSOT §6.1.14 선행 갱신), `@csspicker/daemon` 4종 CLI 어댑터·Auto-Discovery·`agent-config.json`(`0600`)·프롬프트 빌더·`RunnerService`·HTTP 라우트 5종, `@csspicker/extension` `lib/agent-run/`·`AgentRunStatus`·원클릭 `[적용]`·MCP 폴백을 구현했다.
- Tier 3 전수 검증(`pnpm lint`·`typecheck`·`format:check`·`test` 211 files/1,758 tests·`build`·`test:e2e:core` 39 passed·Playwright 일회성 브라우저 검증 4 passed) 및 정합성 게이트 `필수(하드)` 2-pass `PASS_WITH_NOTES`(수정 루프 3회 소진 후 N-1~N-3 해소, 신규 결함 0건)를 통과했다.
- 상세: [result.md](result.md)
