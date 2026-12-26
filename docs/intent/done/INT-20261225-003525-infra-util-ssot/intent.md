---
id: INT-20261225-003525
title: daemon·mcp-server·cli 중복 인프라 유틸 단일화
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-25
updated_at: 2026-12-25T00:35:25+09:00
---

# Intent: daemon·mcp-server·cli 중복 인프라 유틸 단일화

## 문제 (Problem)
- logger·비밀 마스킹, runtime 파일 읽기·isPidAlive, sendJson이 패키지마다 따로 정의되어 있고 동작도 조금씩 다르다.
- 한쪽만 고치면 보안 관련 동작(마스킹, `nosniff`, `headersSent` 방어)이 어긋날 수 있다.
- 영향: daemon·mcp-server·cli를 유지하는 개발자와 에이전트.

## 제안 결과 (Proposed outcome)
- 같은 역할의 유틸은 정의가 한 곳에만 있고 각 패키지는 그것을 가져다 쓴다.
- 합친 뒤에도 각 패키지의 기존 동작과 출력(로그 접두어 등)이 유지된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 개발자·에이전트(최종 사용자 동작 변화 없음).
- 모듈: `packages/daemon`, `packages/mcp-server`, `packages/cli`, `packages/shared`.

## 제약 (Constraints)
- 공유 위치는 spec에서 정할 설계 사항이다. 후보: 주입식 순수 함수(마스킹 등은 충돌 없음) / shared의 Node 전용 하위 export / 새 패키지.
- AGENTS.md §4-1: shared는 `zod` 외 런타임 의존성을 두지 않고, embed는 Node 내장 모듈을 import하지 않는다. embed 빌드가 shared 소스를 alias로 직접 묶으므로 `node:http`·`node:path`·`process`를 쓰는 유틸을 shared 루트 export에 넣으면 부딪힌다.
- `mcp-server`·`cli`가 daemon 코드를 직접 import하는 방식은 단방향 의존 규칙과 맞지 않는다.
- `verify-invariants`의 `no-duplicate-shared-schema`가 shared `index.ts` export와 같은 이름의 재선언을 위반으로 잡으므로, 옮길 때 옛 선언을 한꺼번에 지운다.
- shared를 수정하면 전체 `pnpm test`·`pnpm typecheck`를 실행한다(AGENTS.md §4-7).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [P2] daemon·mcp-server·cli 간 중복 핵심 인프라 유틸(logger/비밀 마스킹, runtime-file/isPidAlive, sendJson) 단일 SSOT화 — packages/daemon, mcp-server, cli, shared (2026-12-24 종합 진단) (출처: IDEA-20261224-114759)
- D-01: 아이디어 문구의 전제를 바로잡는다: cli에는 logger가 없고(마스킹만 있음), mcp-server에는 sendJson이 없다 — 근거: 코드 조사 2026-12-25
- 참조: logger — `packages/daemon/src/logger.ts`(68줄), `packages/mcp-server/src/logger.ts`(58줄). 거의 같고 daemon만 `debug`와 `secrets` 옵션이 있으며 접두어가 다름
- 참조: 비밀 마스킹 — 위 두 logger의 `redact`, `packages/daemon/src/runner/log-stream.ts` `redactSecrets`는 등록값 치환, `packages/cli/src/redact.ts` `redactTokenShapes`는 64자 hex 패턴 치환
- 참조: isPidAlive — `packages/daemon/src/runtime-file.ts`, `packages/mcp-server/src/runtime-discovery.ts`, `packages/cli/src/daemon.ts`. 로직 동일, daemon만 `kill` 주입 가능
- 참조: runtime 경로·읽기 — `packages/daemon/src/runtime-file.ts` `runtimeFilePath`·`readRuntimeFile`(비동기, null 반환), `packages/mcp-server/src/runtime-discovery.ts` `runtimeFilePath`·`loadRuntime`(동기, 오류 결과 반환)
- 참조: sendJson — `packages/daemon/src/http/json.ts` `sendJson`(`nosniff` 있음, `headersSent` 방어 없음), `packages/cli/src/http-utils.ts` `sendJson`(반대)
- 참조: `RuntimeFileSchema`, `RUNTIME_FILE_NAME` 등 스키마·상수는 이미 shared에 있음. `packages/shared/src`의 `node:` import와 `process.` 사용은 0건, export는 `.` 하나뿐
- 범위 밖·전제: 유틸의 기능 추가, 공개 API 변경.
- 환경·재현: HEAD `06d96d3`, pnpm 모노레포. 정적 확인만 했고 테스트는 실행하지 않음. 검증 `pnpm test` · `pnpm typecheck`
- 인계 지시: spec에서 공유 위치를 먼저 정한다. `packages/mcp-server/src/runtime-discovery.ts`를 INT-20261225-003527과 함께 건드리므로 둘 중 하나를 끝낸 뒤 다른 쪽을 시작한다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-003527

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 기존 구현·호출부 대조와 `packages/shared` export 이름·시그니처 확정 (2026-12-25)
- [x] T-02 [P2] `packages/shared` 순수 유틸 4모듈 구현과 단위 테스트 (depends: T-01) (2026-12-25)
- [x] T-03 [P2] `packages/daemon` 전환과 중복 선언 제거 (depends: T-02) (2026-12-25)
- [x] T-04 [P2] `packages/mcp-server` 전환과 중복 선언 제거 (depends: T-02) (2026-12-25)
- [x] T-05 [P2] `packages/cli` 전환과 중복 선언 제거 (depends: T-02) (2026-12-25)
- [x] T-06 [P2] 전체 typecheck·test·불변성·빌드와 2-pass 정합성 검증 (depends: T-03, T-04, T-05) (2026-12-25)

## 결과
- 완료일: 2026-12-25. 비밀 마스킹·로거·런타임 경로와 파싱·PID 확인·`sendJson`의 정의를 `packages/shared` 한 곳으로 모았고, daemon·mcp-server·cli는 위임이나 re-export만 한다(정합성 2-pass `PASS_WITH_NOTES`).
- 로그 접두어와 오류 계약은 그대로다. CLI의 JSON 응답에는 `nosniff`가 추가됐다.
- 상세: [result.md](result.md)
