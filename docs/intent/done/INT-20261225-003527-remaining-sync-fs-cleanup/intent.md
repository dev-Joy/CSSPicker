---
id: INT-20261225-003527
title: 동기 FS 잔여 호출 정리와 허용 목록 축소
status: done
priority: P2
created: 2026-12-25
updated: 2026-12-25
updated_at: 2026-12-25T00:35:27+09:00
---

# Intent: 동기 FS 잔여 호출 정리와 허용 목록 축소

## 문제 (Problem)
- daemon의 동기 FS 허용 목록(`SYNC_FS_ALLOWLIST`)에 6파일이 남아 있고, 일부 허용 사유는 실제 코드와 맞지 않는다.
- `file-permissions.ts`는 동기 `execFileSync`(icacls)를 `PUT /project-roots` 저장 경로에서도 부르므로, Windows에서 요청 처리 중 이벤트 루프를 막을 수 있다(지연은 미실측).
- mcp-server는 `runtime-discovery.ts`에서 `readFileSync`를 쓰지만 가드 검사 대상이 아니다.
- 영향: Windows 데몬 사용자, daemon·mcp-server 개발자.

## 제안 결과 (Proposed outcome)
- 요청 처리 경로에 동기 파일·프로세스 호출이 남지 않는다.
- 허용 목록에는 필요한 항목만 남고 사유가 실제 코드와 일치한다.
- mcp-server의 runtime 파일 읽기가 비동기로 바뀐다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Windows 데몬 사용자, 개발자·에이전트.
- 모듈: `scripts/verify-invariants.mjs`, `scripts/verify-invariants.test.mjs`, `packages/daemon/src`, `packages/mcp-server/src/runtime-discovery.ts`, `packages/mcp-server/src/daemon-client.ts`.

## 제약 (Constraints)
- 허용 목록을 줄이면 `scripts/verify-invariants.test.mjs`의 "allowlist 6개" 테스트도 바꿔야 한다.
- 가드 규칙 변경은 INT-20261208-235226에서 하드 게이트로 처리했다.
- `RuntimeDiscoveryDeps.readFile`은 동기 시그니처라 테스트 대역도 함께 바뀐다.
- `~/.csspicker/runtime.json`의 권한 `0600`과 소유자 전용 ACL 보장을 유지한다(AGENTS.md §4-6).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [P2] 동기 FS 잔여 부채 해소(daemon SYNC_FS_ALLOWLIST 6파일 축소 및 mcp-server runtime-discovery.ts readFileSync 비동기 전환) — scripts/verify-invariants.mjs, packages/daemon, mcp-server (2026-12-24 종합 진단) (출처: IDEA-20261224-114801)
- D-01: 요청 경로로 확인된 `file-permissions.ts`를 우선 대상으로 삼는다 — 근거: `token`, `pair-cli`, `server`, `wsl-path-bridge`의 호출은 부팅·CLI 경로로 보임
- 참조: `packages/daemon/src/fs-deps.ts` `nodeFsDeps` 공통 어댑터, 동기 11종 래퍼
- 참조: `packages/daemon/src/token.ts` `readPairingToken`의 `existsSync`·`readFileSync` / `packages/daemon/src/pair-cli.ts` `runPairCli`의 `readFileSync`
- 참조: `packages/daemon/src/server.ts` 허용 사유는 "TLS/소켓 준비"지만 실제로는 `readDaemonVersion`의 `package.json` 읽기(사유 불일치)
- 참조: `packages/daemon/src/file-permissions.ts` `defaultExecFile`은 fs가 아니라 `execFileSync`(icacls). 가드 정규식에 걸리지 않아 허용 항목 자체가 불필요해 보임(사유 불일치)
- 참조: `packages/daemon/src/runtime-file.ts` `writePrivateFileAtomic`이 `applyOwnerOnlyAcl`을 동기로 호출. win32에서만 실제로 실행됨
- 참조: `packages/daemon/src/path/wsl-path-bridge.ts` `detectRuntimeEnv`의 `readFileSync('/proc/version')`
- 참조: `packages/mcp-server/src/runtime-discovery.ts`의 `readFileSync`를 동기 함수 `loadRuntime`이 쓰고 `packages/mcp-server/src/daemon-client.ts` `load`가 호출. `packages/mcp-server/src/server.ts` `readMcpServerVersion`에도 `package.json`용 `readFileSync`가 있음
- 참조: `docs/intent/done/INT-20261208-235226-daemon-request-sync-fs-remaining-async/intent.md` `## 배경 · 결정 · 참조`의 범위 밖·전제에서 "나머지 allowlist 7건(부팅·CLI·래퍼 경로)의 비동기화"를 범위 밖으로 둠. `docs/intent/done/INT-20261209-152129-runtime-file-persist-async/intent.md` `## 범위 (Scope)`도 `runtime-discovery.ts`와 나머지 6건을 제외함(7→6으로 축소)
- 범위 밖·전제: 6파일 모두를 없애는 것이 목표는 아니다. 부팅·CLI 경로의 어느 항목을 남길지는 spec에서 근거와 함께 정한다.
- 환경·재현: HEAD `06d96d3`, pnpm 모노레포. 미확인: Windows에서 icacls 호출의 실제 지연. 검증 `pnpm --filter @csspicker/daemon test`와 mcp-server 패키지 테스트, `scripts/verify-invariants.mjs`
- 인계 지시: 첫 행동은 허용 목록 6건의 호출 경로를 확정하는 것이다. `runtime-discovery.ts`를 INT-20261225-003525과 함께 건드리므로 동시에 진행하지 않는다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-003525

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] `file-permissions.ts`와 데몬 ACL 호출처 비동기 전환 (2026-12-25)
- [x] T-02 [P2] `pair-cli.ts` 토큰 읽기 비동기 전환 (2026-12-25)
- [x] T-03 [P2] mcp-server `runtime-discovery.ts`·`daemon-client.ts` 비동기 전환 (2026-12-25)
- [x] T-04 [P2] `verify-invariants.mjs` 스캔 범위·허용 목록 갱신과 최종 검증 (depends: T-01, T-02, T-03) (2026-12-25)

## 결과
- 완료일: 2026-12-25. 데몬 요청 경로의 `icacls` 실행과 mcp-server의 런타임 파일 읽기를 비동기로 바꾸고, 동기 FS 가드를 mcp-server까지 넓혔다. 허용 목록은 5건이며 사유가 코드와 맞는다(정합성 2-pass `PASS_WITH_NOTES`).
- Windows 실기에서 파일·폴더 ACL 적용과 실패 처리를 확인했다. Windows에서 데몬 전체를 띄워 보지는 않았다.
- 상세: [result.md](result.md)
