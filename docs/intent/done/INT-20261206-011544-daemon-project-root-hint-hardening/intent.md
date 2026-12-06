---
id: INT-20261206-011544
title: 페이지 유래 절대경로 힌트로 projectRoot 조작 가능 — 경로 위조 방어 보강
status: done
priority: P1
created: 2026-12-06
updated: 2026-12-06
updated_at: 2026-12-06T14:55:00+09:00
---

# Intent: 페이지 유래 절대경로 힌트로 projectRoot 조작 가능 — 경로 위조 방어 보강

## 문제 (Problem)
- 페이지(React 디버그 정보)가 보낸 절대경로 힌트가 데몬의 projectRoot 결정에 최우선 적용된다.
- 격리 필터가 projectRoot ⊇ workspaceRoot(projectRoot가 상위)인 항목도 포함한다.
- 루트 밖 경로는 거부되지 않고 경고(`reason: 'path-outside-project-root'`)만 붙은 채 원본 절대경로가 MCP까지 전달된다.
- 결과: 에이전트(Claude Code 등)가 프로젝트 밖 파일(예: ~/.ssh/config)을 편집 대상으로 받을 수 있다.
- 영향: CSSPicker 사용자의 로컬 파일시스템, MCP로 변경 목록을 소비하는 에이전트.

## 제안 결과 (Proposed outcome)
- projectRoot는 페이지 힌트가 아닌 신뢰 소스(dev 서버 포트 cwd 조회·workspace cross-check)로 결정하거나, 힌트를 신뢰 소스로 검증한 뒤에만 사용한다.
- 격리 필터는 projectRoot가 workspaceRoot 하위 또는 동일일 때만 항목을 포함한다(상위 루트 포함 규칙 제거).
- 루트 밖 경로 항목은 MCP 노출을 차단한다(`location.file`이 루트 밖이면 항목 전체 MCP 차단 유지, 반면 `location.file`은 정상이고 `componentChain[].file`·`rawFile` 등 보조 필드에만 루트 밖 절대경로가 섞인 경우 항목 차단이 아닌 해당 보조 필드의 루트 밖 경로만 strip/redact해 오탐 방지와 유출 0을 동시 달성 — D-05). 스토어 `pending` 영구 방치를 막기 위해 `QueueItemRow.tsx`에 `verification.reason === 'path-outside-project-root'` 기반 "루트 밖 경로 — MCP 전달 차단됨(Undo로 정리)" 안내 표시를 본 intent 소형 UI 범위로 포함하고, `INT-20261206-130548`의 pending 큐 상한(1000개) 영구 점유(큐 DoS) 방지를 위해 짧은 TTL(예: 10분) 자동 정리 또는 큐 상한 도달 시 우선 축출(evict)을 연계하며, `INT-20261204-014558` E-9 계약과 정합한다.
- AC: 공격 시나리오 재현 테스트(홈 디렉터리 .git/package.json 조건 + `file:///Users/v/.ssh/config` 힌트)에서 projectRoot가 홈으로 결정되지 않고, 해당 항목이 다른 workspaceRoot 조회에 노출되지 않으며, 루트 밖 원본 절대경로가 MCP 응답(`location.file`·`rawFile`·`componentChain[].file` 포함)에 포함되지 않음을 확인한다. Windows/macOS 대소문자 비구분 파일시스템·UNC/WSL 경로에서도 `isWithinRoot` 오판이 없음을 검증한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker로 브라우저 편집 결과를 MCP 에이전트에 전달하는 개발자, 해당 에이전트(Claude Code 등).
- `packages/daemon`: `src/root/project-root-resolver.ts`, `src/root/workspace-root.ts`, `src/isolation/workspace-isolation-filter.ts`, `src/routes/changes.ts`, `src/pipeline/change-pipeline.ts`, `src/path/bundler-path-normalizer.ts`.
- `packages/extension`: `components/QueueItemRow.tsx` (`verification.reason === 'path-outside-project-root'` 차단 항목 안내 표시).
- `packages/shared`: `src/schemas/mcp.ts`(계약 변경 시).
- `packages/mcp-server`: `src/daemon-client.ts`(workspaceRoot 전달 경로).

## 제약 (Constraints)
- AGENTS.md §4.6 보안 불변 규칙(127.0.0.1 바인딩, 토큰 비노출, runtime.json 0600 등) 유지.
- AGENTS.md §4.2 공유 계약(`packages/shared/src/schemas/mcp.ts`) 변경 시 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 shared에 반영.
- 데몬·MCP 계약 변경 가능성 → 구현 시 §A `필수(하드)` ④(보안) 예상.
- 검증: shared 수정 시 `pnpm test`·`pnpm typecheck`, 단일 패키지 수정은 `pnpm --filter <pkg> test`.
- 인코딩 UTF-8 No BOM·LF.
- 착수 순서: 본 intent를 INT-20261206-005538(styleRequest)보다 먼저 구현·완료한다(005538 구현 착수의 선행 조건 — D-02).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "내가 보안이나 프롬프트인젝션 등 미쳐 생각하지 못하거나 보완하거나 그런부분이 있을까?" → 보안 점검 결과 승인 "너가 말한 내가 놓친 부분도 반영해줄래?" (출처: 대화 요청, 2026-12-06)
- 원 요구: 보안 점검 항목 2(파일 경로 위조)가 '부분' 판정 → 별도 intent 분리 합의.
- D-01: 별도 intent 분리 — 근거: INT-20261206-005538(styleRequest)과 독립 결과·별도 모듈(daemon root/isolation) / 폐기 대안: 005538에 포함
- D-02: 우선순위 P1·INT-20261206-005538보다 먼저 구현 — 근거: 005538 styleRequest(에이전트 편집 트리거)는 경로 위조 차단이 선행돼야 안전 / 사용자 HITL 답변(2026-12-06) / 폐기 대안: P2 유지
- D-03: 힌트 처리 = 포트 cwd 일치 시에만 허용 / 폐기 대안: 힌트 완전 제거(cwd 조회 실패 환경 기능 상실)
- D-04: `path-outside-project-root` MCP 차단 유지 + `QueueItemRow.tsx` 안내 UI 편입·`INT-20261206-130548` 큐 DoS 연계·014558 E-9 정합 — 근거: MCP 사전 차단 시 스토어 `pending` 영구 방치·안내 UI 오너십 공백을 해소(`QueueItemRow.tsx`에 "루트 밖 경로 — MCP 전달 차단됨(Undo로 정리)" 소형 UI 표시를 본 intent In-scope로 편입)하고, 스토어 잔존 차단 항목이 `INT-20261206-130548` pending 큐 상한(1000개)을 영구 점유하지 않도록 짧은 TTL(예: 10분) 자동 정리 또는 큐 상한 도달 시 우선 축출(evict)을 연계하며 `INT-20261204-014558` E-9 단언과 정합 / 폐기 대안: 스토어 자동 삭제(사용자 원인 인지 불가), 안내 UI 외부 방치, 또는 MCP 노출 유지
- D-05: 보조 필드(`componentChain[].file`·`rawFile`) 루트 밖 절대경로 strip/redact — `location.file`이 루트 밖이면 항목 전체 MCP 차단을 유지하되, `location.file`은 정상이고 `componentChain[].file`·`rawFile` 등 보조 필드에만 루트 밖 절대경로(모노레포/pnpm 스토어/외부 패키지 조상)가 섞인 경우 항목 전체 차단이 아닌 해당 보조 필드의 루트 밖 경로만 strip/redact — 근거: 모노레포·외부 패키지 조상 포함 정상 항목의 오탐 차단 방지와 루트 밖 절대경로 유출 0을 동시 달성 / 폐기 대안: 보조 필드 루트 밖 경로 발견 시 항목 전체 차단
- 참조: `packages/daemon/src/root/project-root-resolver.ts:195` `fromAbsoluteHints(input.absolutePathHints ?? []) ?? (await fromPortQuery(...))`
- 참조: `packages/daemon/src/root/project-root-resolver.ts:114-131` 힌트로 projectRoot 결정
- 참조: `packages/daemon/src/root/project-root-resolver.ts:157-176` fromWorkspaceCrossCheck(우선순위 최하)
- 참조: `packages/daemon/src/root/workspace-root.ts:46-83` 상향 탐색(pnpm-workspace.yaml → package.json workspaces → .git → 최근접 package.json)
- 참조: `packages/daemon/src/isolation/workspace-isolation-filter.ts:147` `if (isWithinRoot(projectRoot, root) || isWithinRoot(root, projectRoot))`
- 참조: `packages/daemon/src/isolation/workspace-isolation-filter.ts:60-80` normalizeWorkspaceRoot
- 참조: `packages/daemon/src/isolation/workspace-isolation-filter.ts:130-135` workspaceRoot 미지정 시 전체 반환+경고
- 참조: `packages/shared/src/schemas/mcp.ts:9` `workspaceRoot: z.string().optional()`
- 참조: `packages/mcp-server/src/daemon-client.ts:264` workspaceRoot 그대로 전달
- 참조: `packages/daemon/src/routes/changes.ts:46-47` `pipeline.process(item)` → `store.add(changes)` 거부 분기 없음
- 참조: `packages/daemon/src/pipeline/change-pipeline.ts:221` `: normalized.path`(원본 절대경로 유지)
- 참조: `packages/daemon/src/pipeline/change-pipeline.ts:383-385`·`:396-399` protected-area 경고·`reason: 'path-outside-project-root'`
- 참조: `packages/daemon/src/pipeline/change-pipeline.ts:286-289` stripDefinitionLocation(보호됨)
- 참조: `packages/daemon/src/pipeline/change-pipeline.ts:362` 소스맵 루프백 한정(보호됨)
- 참조: `packages/daemon/src/path/path-candidates.ts:122-129` realpath isWithinRoot(보호됨 — 파일 읽기 후보)
- 참조: `packages/daemon/src/path/bundler-path-normalizer.ts:74-90`, `:81` safeDecode, `:85-86` `/@fs/` 절대경로
- 참조: 보호 확인됨(범위 밖 근거) — `security.ts:36`·`:42-43`·`:65-68`(Origin·Host·토큰), `server.ts:237-249`, `ws-hub.ts:63-76`, `port-allocator.ts:29`, shared `constants.ts:2` DAEMON_HOST; extension innerHTML 계열 0건.
- 참조: 관련 INT-20261206-005538(메모 단독 전송 styleRequest), INT-20261206-130548(데몬 요청 경로 부하 방어 — `path-outside-project-root` 잔존 항목 TTL/우선 축출 큐 DoS 방어 연계) — 독립 결과, 참조용 기록.
- 범위 밖·전제: Origin/Host/토큰 인증·렌더링 이스케이프는 이미 보호됨(변경 없음).
- 범위 밖·전제: extensionIds 기본 null(`server.ts:158`) 시 임의 확장 Origin 통과(토큰은 필요) — 범위 밖, 참고 기록.
- 범위 밖·전제: 공격 시나리오(추정, 미재현) — 홈에 .git/package.json 존재 시 악성 dev 페이지가 `file:///Users/v/.ssh/config` 힌트 → projectRoot=~ → 정상 후보·경고 없음 → 상위 루트 포함 규칙으로 모든 workspaceRoot 조회에 노출.
- 환경·재현: 실제 공격 재현 미수행 — 착수 시 홈 디렉터리 .git 조건으로 재현 테스트 작성.
- 인계 지시: 착수 시 먼저 공격 시나리오 재현 테스트(실패 확인)를 작성한 뒤 미해결 질문 결정에 따라 resolver·격리 필터·MCP 노출 차단 순으로 수정.
- 인계 지시: `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 후 구현, Tier 산정은 `zAgent-code-planner`(보안·계약 변경 가능 → §A `필수(하드)` ④ 예상).

## 미해결 질문 (Open questions)
- [x] projectRoot 결정 시 페이지 절대경로 힌트를 완전 제거할지 vs 포트 cwd 결과와 일치할 때만 허용할지. → 답변: 포트 cwd 일치 시에만 허용 — dev 서버 포트 cwd 조회 결과를 기준 루트로 삼고, 페이지 절대경로 힌트는 그 루트 내부일 때만 채택(cwd 조회 불가 환경에서는 힌트를 루트 결정에 쓰지 않고 workspace cross-check로 대체 — spec에서 확정) (2026-12-06)

## 작업 (Tasks)
- [x] T-01 [P1] (착수 시 분해 예정 — INT-20261206-005538 구현보다 먼저 완료, D-02) — 구현·검증·커밋 완료(`a864f82`, v0.1.32) (2026-12-06)

## 결과 (Outcome)
- `project-root-resolver` 우선순위 재정렬(포트 cwd 내부 힌트만 이중 검증 채택), `workspace-isolation-filter` 상위 루트 포함 제거 및 루트 밖 MCP 노출 차단·보조 필드 strip/redact, `path-candidates` OS/UNC/WSL 정규화 보강, `QueueItemRow` 차단 안내 UI를 구현해 커밋 `a864f82`(v0.1.32)로 반영 완료(완료일: 2026-12-06).
- `core-contract` spec §6.6.1·§6.6.5 행동 기술 동기화 및 단위·공격 시나리오 회귀 테스트를 함께 반영했으며 `packages/shared` 변경은 0건.
- 상세: [result.md](result.md)
