---
id: INT-20261231-155156
title: MCP 대기 변경 조회 시 zLoom 자동 감지 및 적용 전 확인·intent 연계
status: done
priority: P2
created: 2026-12-31
updated: 2026-12-31
updated_at: 2026-12-31T15:51:56+09:00
---

# Intent: MCP 대기 변경 조회 시 zLoom 자동 감지 및 적용 전 확인·intent 연계

## 문제 (Problem)
- CSSPicker와 MCP로 연결된 에이전트 세션에서 사용자가 브라우저(`embed`)에서 변경을 확정·전송한 뒤 `list_pending_changes`로 변경 사항을 요청하면, zLoom을 사용하는 프로젝트에서도 에이전트가 확인 없이 곧바로 코드를 수정해 `/z-intent-create` 기반 Spec/Plan Gate 워크플로로 분기할 수 없다.

## 제안 결과 (Proposed outcome)
- `list_pending_changes` 응답 시 `workspaceRoot`(미지정 시 각 항목 `verification.projectRoot`) 아래 `.zloom/config.json` 존재를 읽기 전용으로 자동 감지한다(`enabled: false`여도 수동 `/z-intent-create` 가능하므로 파일 존재 기준).
- zLoom 프로젝트가 감지되고 대기 변경(`changes`)이 1건 이상이면, MCP 서버 `instructions`와 구조화된 응답 메타로 에이전트가 코드를 바로 수정하지 않고 채팅 질문 카드로 "바로 코드 수정 vs `/z-intent-create`로 intent 생성"을 먼저 확인하도록 유도한다.
- 사용자가 intent 생성을 선택해 `intent.md`가 생성되면 기존 `mark_changes_applied`의 `skipped` 상태 + `skipReason: "intent:INT-YYYYMMDD-HHMMSS"`로 큐 항목을 마감해 중복 조회와 "코드 적용 완료" 오해를 방지한다.
- `.zloom/config.json`이 없는 비-zLoom 프로젝트에서는 zLoom 관련 문구·메타를 노출하지 않고 기존 동작을 유지한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: zLoom·비-zLoom 프로젝트의 CSSPicker MCP 사용자.
- 시스템: `packages/mcp-server`, `packages/shared`.

## 제약 (Constraints)
- `D-06③` 보안 불변식: 페이지 유래 문자열·`note`·`styleRequest`는 순수 데이터로만 전달하며 MCP `instructions`·도구 `description`·워크플로 메타에 보간·연결 금지.
- 패키지 의존 방향: `packages/shared` ← `daemon`·`mcp-server`·`embed` 단방향, `shared`는 `zod` 외 런타임 의존성 금지, `mcp-server`는 데몬과 HTTP로만 통신.
- 공유 계약 변경 순서(`AGENTS.md` §4.2): `McpListPendingResultSchema` 등 스키마 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선갱신 후 `packages/shared` 반영.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: `MCP list_pending_changes에서 .zloom/config.json 자동 감지 시 적용 전 확인 질문 및 /z-intent-create 연계, intent 생성 시 skipped(skipReason: intent:INT-ID) 마감` (출처: 대화 요청)
- D-01: 질의 시점은 에이전트가 MCP `list_pending_changes`로 변경 목록을 받은 직후 채팅에서 질문 카드로 확인 — 근거: 기존 MCP 흐름과 현재 채팅 세션 맥락을 유지하면서 최소 범위로 분기 가능 / 폐기 대안: 브라우저 전송 시점 UI 선택(4개 패키지 수정 필요), 데몬 Headless Runner 자동 실행(현재 채팅 세션 맥락 단절)
- D-02: 책임 분리는 MCP 서버가 중립적인 적용 전 확인 구조와 자동 감지 기반 워크플로 메타/`instructions`를 제공하며 비-zLoom 프로젝트에서는 미노출 — 근거: 비-zLoom 프로젝트 결합을 피하면서 스킬 미로드 세션 누락 방지 / 폐기 대안: MCP 서버에 `/z-intent-create` 비조건 하드코딩(비-zLoom 결합), 스킬·`AGENTS.md`만 수정(스킬 미로드 세션 누락)
- D-03: 감지 기준은 `workspaceRoot`(미지정 시 `verification.projectRoot`) 아래 `.zloom/config.json` 파일 존재 여부(읽기 전용) — 근거: 프로젝트별 zLoom 사용 여부를 정확히 판별(`enabled: false`여도 수동 `/z-intent-create` 가능) / 폐기 대안: PC 전역 `~/.zloom` 설치 기준(비-zLoom 프로젝트에도 불필요한 질문 발생)
- D-04: 큐 마감 방식은 기존 `mark_changes_applied`의 `skipped` 상태 + `skipReason: "intent:INT-YYYYMMDD-HHMMSS"` 재사용 — 근거: 상태 머신·UI 변경 없이 중복 조회와 "코드 적용 완료" 오해 방지 / 폐기 대안: 전용 상태(`deferred`/`intent_created`) 신규 추가(4개 패키지 상태 머신·UI 수정 필요), `release_changes`로 `pending` 유지(후속 호출마다 중복 노출)
- 참조: `packages/mcp-server/src/index.ts:9-19` MCP 서버 진입점(기동 시 `homedir()`만 전달)
- 참조: `packages/mcp-server/src/server.ts:34-41` MCP 서버 생성 및 `instructions` 구성 위치
- 참조: `packages/mcp-server/src/tools.ts:19-28` MCP 도구 정의 및 description 영역
- 참조: `packages/mcp-server/src/tools.ts:44-186` `list_pending_changes`·`mark_changes_applied` 도구 핸들러
- 참조: `packages/mcp-server/src/pending-view.ts:11-33` 대기 변경 응답 뷰 매핑
- 참조: `packages/mcp-server/src/daemon-client.ts:321-355` 데몬 HTTP 클라이언트 대기 변경 조회·마감 호출
- 참조: `packages/shared/src/schemas/mcp.ts:16-54` `McpListPendingResultSchema` 등 MCP 조회 응답 스키마
- 참조: `packages/shared/src/schemas/mcp.ts:119-130` `mark_changes_applied`(`skipped`·`skipReason`) 스키마
- 참조: `packages/shared/src/schemas/verification.ts:16-30` `verification.projectRoot` 스키마
- 참조: `packages/daemon/src/isolation/workspace-isolation-filter.ts:23-34` 워크스페이스 격리 필터 및 `workspaceRoot` 처리
- 참조: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` 공유 계약 SSOT(§6 선갱신 대상)
- 범위 밖·전제: 범위 밖 — `packages/embed` UI 변경, `packages/daemon` 상태 머신 신규 상태 추가, Headless Runner(`/runs`) 경로 변경, 브라우저 전송 시 채팅 세션 강제 깨우기(MCP 프로토콜 제약). 전제 — `packages/mcp-server`는 기동 시 `homedir()`만 받으며 프로젝트 경로는 `list_pending_changes` 호출 시 `workspaceRoot` 인자 또는 각 `change.verification.projectRoot`로 전달된다.
- 환경·재현: `CSSPicker` pnpm 모노레포(NodeNext, TS `erasableSyntaxOnly`·`verbatimModuleSyntax`), 검증 명령 `pnpm --filter @csspicker/mcp-server test` (`packages/shared` 수정 시 `pnpm test` 및 `pnpm typecheck`).
- 인계 지시: `z-intent-specplan` 작성 시 응답 메타 필드 스키마·MCP `instructions` 문구·복수 `projectRoot` 혼재 시 판정 규칙을 `spec.md` §4·§6에 구체화하고, `packages/shared` 스키마 변경 포함 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선갱신 단계를 `plan.md`에 반영할 것.

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 공유 계약 문서 §6.5 선갱신 (`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`) (2026-12-31)
- [x] T-02 [P2] `@csspicker/shared` MCP 응답 스키마(`McpWorkflowHintSchema`·`McpListPendingResultSchema`) 확장 및 단위 테스트 (depends: T-01) (2026-12-31)
- [x] T-03 [P2] `packages/mcp-server` zLoom 감지기(`zloom-detector.ts`) 신규 구현 및 단위 테스트 (depends: T-02) (2026-12-31)
- [x] T-04 [P2] `pending-view.ts`·`tools.ts`·`server.ts` zLoom 워크플로 메타·`instructions` 연계 및 테스트 보강 (depends: T-03) (2026-12-31)
- [x] T-05 [P2] 모노레포 전체 검증(`pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`) 실행 (depends: T-04) (2026-12-31)

## 결과 (Result)
- 공유 계약 SSOT §6.5 선갱신·`@csspicker/shared` `McpWorkflowHintSchema` 확장·`packages/mcp-server` `zloom-detector.ts` 및 `instructions`/`description`/`workflowHint` 연계를 완료했다(2026-12-31).
- `shared`(487)·`mcp-server`(76)·`daemon`(887)·`vite-plugin`(10)·`cli`(290) 테스트, `pnpm typecheck`, `pnpm lint`, 변경 12파일 `oxfmt --check` exit 0 및 정합성 2-pass `PASS`를 확인했다(미변경 `@csspicker/embed` 기존 1건·기존 포맷 28건 분리 기록).
- 상세: [result.md](result.md)
