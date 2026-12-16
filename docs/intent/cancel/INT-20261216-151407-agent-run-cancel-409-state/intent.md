---
id: INT-20261216-151407
title: 에이전트 실행 취소 시 409 run-not-active 응답의 run 상태 보정
status: cancel
priority: P2
created: 2026-12-16
updated: 2026-12-16
updated_at: 2026-12-16T15:14:07+09:00
---

# Intent: 에이전트 실행 취소 시 409 run-not-active 응답의 run 상태 보정

## 문제 (Problem)
- 사이드패널 [취소] 클릭 시 데몬이 409 run-not-active(history에 있으나 active 아님)를 반환하면, 확장은 run-not-found만 run/lost로 처리하고 그 외는 `error`로만 처리해 '이미 종료된 실행입니다.' 배너만 표시한다.
- run.status는 'running'으로 남아, WS 종료 이벤트나 재연결 동기화가 도착하기 전까지 사용자는 이미 끝난 실행을 실행 중으로 본다(보통 곧 보정되지만 방어 처리 미흡).

## 제안 결과 (Proposed outcome)
- 취소 시 409 run-not-active를 받으면 배너와 함께 run 상태가 실제 종료 상태로 즉시 보정되어 '실행 중'으로 남지 않는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 사이드패널에서 Headless 에이전트 실행을 취소하는 사용자.
- 시스템: `packages/extension/lib/agent-run/`(use-agent-run·agent-run-state), 데몬 `packages/daemon/src/runner/runner-service.ts`(응답 계약 참조).
- 참조: `packages/extension/lib/agent-run/use-agent-run.ts:159-174` cancel은 run-not-found만 run/lost, 그 외(409 포함) fail→`dispatch({type:'error'})`
- 참조: `packages/extension/lib/agent-run/use-agent-run.ts:49` `'이미 종료된 실행입니다.'`
- 참조: `packages/extension/lib/agent-run/agent-run-state.ts:143-144` error는 state.error만 설정
- 참조: `packages/extension/lib/agent-run/agent-run-state.ts:151-158` WS run:completed/run:failed/run:cancelled→run/updated(reducer `:117-124`)
- 참조: 데몬 409 `packages/daemon/src/runner/runner-service.ts:599-613`(history에 있으나 active 아님)

## 제약 (Constraints)
- `packages/extension` 수정이 기본이며 데몬 응답 계약·`packages/shared` runner 스키마는 변경하지 않는다(AGENTS.md §4-1·§4-2).
- 검증 범위: 단일 패키지 수정 시 `pnpm --filter @csspicker/extension test`(AGENTS.md §4-7).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [IDEA-20261216-113617] [취소] 클릭 시 409 run-not-active 응답을 받으면 '이미 종료된 실행' 오류 배너만 표시되고 run 상태는 '실행 중'으로 남음 — 보통 곧 도착하는 WS 종료 이벤트가 상태를 바로잡지만 방어 처리 미흡 — INT-20261215-140846 정합성 리뷰 후속 NOTE(비차단) (출처: IDEA-20261216-113617)
- D-01: INBOX 승격 1건 = 1 intent로 생성하고, 보정은 extension 측(409 수신 시 상태 재조회 또는 상태 전이)에서 수행한다(구체 기법은 spec에서 설계) — 근거: 데몬 409 응답은 정상 계약 / 폐기 대안: 데몬 응답 계약 변경.
- 참조: 현재는 배너만, run.status 'running' 유지, WS 종료 이벤트 또는 handleReconnect getRun 동기화(`packages/extension/lib/agent-run/use-agent-run.ts:183-197`)로 보정.
- 참조: 테스트 `packages/extension/lib/agent-run/use-agent-run.test.ts:128,202,220`(취소 경로 409 테스트 없음), `packages/extension/lib/agent-run/agent-run-state.test.ts`, `packages/daemon/src/runner/runner-service.test.ts:425,477,486`.
- 범위 밖·전제: INT-20261215-140844 후속 NOTE 7건(dom_move)은 무관. 데몬 409 판정 로직 자체는 정상으로 전제.
- 환경·재현: 런타임 재현 미수행 — 정적 코드 조사 기반(macOS, HEAD `66d6200`); 출처 `docs/intent/done/INT-20261215-140846-daemon-headless-cli-runner/` 정합성 리뷰 후속 NOTE(비차단).
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan 작성 → `use-agent-run.test.ts`에 취소 경로 409 회귀 테스트 추가 후 구현.
- 관련: INT-20261215-140846 (출처 intent)

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] (착수 시 분해 예정)

## 취소 (Cancelled)
- 사유: 커밋 c8595e9에서 Chrome Extension(packages/extension) 제거·inspector.js 주입(packages/embed) 단일화로 전제 소멸 — 결함 코드(lib/agent-run/use-agent-run.ts:159-173)는 남아 있으나 useAgentRun/AgentRunStatus가 embed UI 어디에도 연결되지 않아 도달 불가. agent run UI를 embed에 재연결할 때 신규 intent로 재검토.
- 처리: 사용자 요청(2026-12-16)으로 planned/ → cancel/ 이동(intent.md·spec.md·plan.md 동반), 코드 변경 없음
- 취소일: 2026-12-16
