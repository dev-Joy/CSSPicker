---
id: INT-20261208-211543
title: MCP 도구 description에 호출 시점·예시 입력 추가(라우팅 개선)
status: done
priority: P2
created: 2026-12-08
updated: 2026-12-10
updated_at: 2026-12-08T21:15:43+09:00
---

# Intent: MCP 도구 description에 호출 시점·예시 입력 추가(라우팅 개선)

## 문제 (Problem)
- `packages/mcp-server/src/tools.ts` 도구 5개(`list_pending_changes`·`mark_changes_applied`·`release_changes`·`renew_changes`·`get_screenshot`)의 description이 "무엇을 하는지"만 있고 "언제 부르는지"가 없어, 에이전트가 자연어 UI 수정 요청에서 도구를 선택하는 라우팅이 약하다.
- 영향: CSSPicker MCP를 쓰는 에이전트(z_skill_csspicker 포함)와 그 사용자.

## 제안 결과 (Proposed outcome)
- 각 도구 description 첫 문장이 호출 시점으로 시작한다(예: "사용자가 브라우저 CSSPicker에서 고친 스타일을 소스에 반영해 달라고 할 때 먼저 호출").
- 각 description에 예시 입력이 추가된다.
- 기존 D-06 보안 문구(styleRequest 값 보간 금지 등)는 그대로 유지된다.
- `npx @modelcontextprotocol/inspector`로 5개 도구의 스키마·설명이 의도대로 노출됨을 확인한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker MCP 도구를 호출하는 에이전트·오케스트레이터.
- 시스템: `packages/mcp-server/src/tools.ts`(도구 5종 description), MCP 클라이언트의 도구 목록 노출.

## 제약 (Constraints)
- 기존 D-06 보안 문구(styleRequest 값 보간 금지 등)와 claimToken 전달·`409 claim-token-mismatch` 안내 문구는 삭제·약화하지 않는다.
- 입력 스키마(zod)·도구 이름·동작은 변경하지 않는다(description 텍스트만 대상).
- 계약 타입은 `@csspicker/shared`에서 import하며 재정의하지 않는다(AGENTS.md §4-2).
- 선행: INT-20261206-185959(tools.ts 변경 보유) 완료 후 착수.
- 인코딩 UTF-8 No BOM·순수 LF·EOF 개행·2-space.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: MCP 도구 description에 호출 시점·예시 입력 추가 — 각 description 첫 문장을 호출 시점으로 시작하고 예시 입력 추가, D-06 보안 문구 유지 (출처: 대화 요청, 2026-12-08 grill)
- D-01: description 첫 문장 = 호출 시점, 이어서 기능·예시 입력 — 근거: "언제 부르는지" 부재로 라우팅 약함 / 폐기 대안: 기능 설명만 유지
- D-02: 검증은 `npx @modelcontextprotocol/inspector`로 스키마·설명 확인 — 근거: 클라이언트에 실제 노출되는 문구 확인 / 폐기 대안: 단위 테스트 문자열 비교만
- 참조: `packages/mcp-server/src/tools.ts:46-47` `list_pending_changes` description — 기능·claimToken 보관 안내만 있고 호출 시점 없음
- 참조: `packages/mcp-server/src/tools.ts:63-64` `mark_changes_applied` description — claimToken 누락·불일치 시 `409 claim-token-mismatch` 전체 거부 문구
- 참조: `packages/mcp-server/src/tools.ts:105-106` `release_changes` description, `:118-119` `renew_changes` description(기본 2h claim 타임아웃 전 주기 호출), `:76-77` `get_screenshot` description("Fetch a screenshot uploaded by the extension (GET /screenshots/:id). Optional; returns the image.")
- 참조: tools.ts 최종 변경 커밋 `ca341c5`(v0.1.81, INT-20261206-185959) — 2026-12-08 기준 tools.ts 미커밋 변경 없음, INT-20261206-185959는 done 전이(작업트리)
- 범위 밖·전제: zAgentSet `src/skills/z_skill_csspicker/SKILL.md` 개편(zAgentSet INT-20261208-211542 담당), 도구 스키마·동작·데몬 API 변경
- 환경·재현: macOS(darwin)·zsh, pnpm 모노레포, `npx @modelcontextprotocol/inspector`
- 인계 지시: 미해결 질문(description 언어) 확정 → `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 → tools.ts description 5건 수정 → `pnpm --filter @csspicker/mcp-server test` 및 inspector 확인
- 관련 intent: zAgentSet INT-20261208-211542(z_skill_csspicker 라우팅·실행 순서 개편), INT-20261206-185959

## 미해결 질문 (Open questions)
- [x] description 언어: 영문 유지 vs 한/영 병기 → 답변: 영문 유지 (2026-12-08 확정, spec.md §10 참조)

## 작업 (Tasks)
- [x] T-01 [P2] S0 — 선행 확인·언어 확정: spec §10 Q1(description 언어: 영문 유지 vs 한/영 병기) 확정, `git status --short -- packages/mcp-server packages/shared` 0줄 확인, INT-20261206-185959 `docs/intent/done/` 존재 확인
- [x] T-02 [P2] S1 — 5개 description 최종 문구·FR-09 마커 확정 및 예시 5건 스키마 대조표 작성 (depends: T-01)
- [x] T-03 [P2] S2 — `packages/mcp-server/src/tools.ts` description 5건(`:47`·`:64`·`:77`·`:106`·`:119`) 문자열만 수정, `:48`·`:49` 원문 불변 (FR-01~08) (depends: T-02)
- [x] T-04 [P2] S3 — `packages/mcp-server/src/tools.test.ts`에 tools/list 5도구 description 마커 검사 it 1건 추가, 기존 `:95-135`·`:234-237`·`:241-260` 무수정 (FR-09) (depends: T-03)
- [x] T-05 [P2] S4·S5 — `pnpm --filter @csspicker/mcp-server test`·`typecheck`·`pnpm lint`·`pnpm format:check`·인코딩(BOM 0·CR 0·EOF 개행) 통과 + shared/mcp-server build 후 `npx @modelcontextprotocol/inspector`로 tools/list 5도구 확인 (AC-01·AC-07~AC-10) (depends: T-04)
- [x] T-06 [P2] S6 — `zAgent-conformance-reviewer` 2-pass(1차 순방향 → 2차 반증 전용)로 `PASS` 또는 근거 있는 `PASS_WITH_NOTES` 확보 (depends: T-05)
- [x] T-07 [P2] S7 — 진행 기록·`done` 전이(result.md)는 사용자 확인 후, 커밋은 사용자 지시 시 (depends: T-06)

## 결과
- 완료일: 2026-12-10 — MCP 도구 5종 description에 호출 시점(`Call ...`)·`Example input` 추가, FR-09 테스트 1건(구현 `40ed19a`, 릴리스 `22d6a47` v0.1.131), 게이트 `필수(하드)` 2-pass PASS_WITH_NOTES.
- 상세: [result.md](result.md)
