# Result: 로컬 브릿지 데몬 Headless 코딩 에이전트 CLI 자동 탐지·실행 및 로그 스트리밍
- Intent: [INT-20261215-140846](intent.md) | 완료일: 2026-12-16 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `@csspicker/shared`에 runner 스키마·상수·WS `run:*` 5종을 추가하고 코어 계약 SSOT §6.1.14를 선행 갱신했다.
- `@csspicker/daemon`에 4종 CLI 어댑터·Auto-Discovery·`agent-config.json`(`0600`)·프롬프트 빌더·`RunnerService`(`shell: false`·락·타임아웃·취소·배칭·토큰 마스킹)·HTTP 라우트 5종을 구현하고, `@csspicker/extension`에 `lib/agent-run/` 훅·`AgentRunStatus`·원클릭 `[적용]`·MCP 폴백을 추가했다.
- 전체 검증(`pnpm lint`·`typecheck`·`format:check`·`test` 211파일/1,758테스트·`build`·`test:e2e:core` 39 passed·Playwright 일회성 브라우저 검증 4 passed) 및 정합성 게이트 `필수(하드)` 2-pass `PASS_WITH_NOTES`(신규 결함 0건)를 통과했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.1.14 Headless Runner 스키마·상수·WS `run:*` 5종·HTTP 5종 계약 선행 갱신 |
| `packages/shared/src/schemas/runner.ts` (+ `runner.test.ts`) | 신규 | 어댑터·설정·실행 요청/상태/로그/오류 zod 스키마·상수·유니언 |
| `packages/shared/src/constants.ts` | 수정 | `AGENT_CONFIG_FILE_NAME`·타임아웃·로그 상수 추가 |
| `packages/shared/src/schemas/ws-events.ts` | 수정 | `WsServerEventSchema`에 `run:started`·`run:log`·`run:completed`·`run:failed`·`run:cancelled` 5종 추가 |
| `packages/shared/src/index.ts` | 수정 | runner 스키마·타입·상수 named export |
| `packages/daemon/src/config.ts` (+ `config.test.ts`) | 수정 | `CSSPICKER_RUN_TIMEOUT_MS` 파싱·허용 범위 검증 |
| `packages/daemon/src/runner/adapters.ts` (+ `adapters.test.ts`) | 신규 | `claude`·`codex`·`opencode`·`gemini` 4종 고정 인자 어댑터 |
| `packages/daemon/src/runner/discovery.ts` (+ `discovery.test.ts`) | 신규 | `PATH`/`PATHEXT` Auto-Discovery·병렬 `--version` 프로브·메모리 캐시 |
| `packages/daemon/src/runner/agent-config-store.ts` (+ `agent-config-store.test.ts`) | 신규 | `~/.csspicker/agent-config.json` `0600` 원자 영속화 |
| `packages/daemon/src/runner/prompt-builder.ts` (+ `prompt-builder.test.ts`) | 신규 | 인라인 `style` 금지·기존 스타일링 시스템 변환·`projectRoot` 범위 제한 고정 프롬프트 |
| `packages/daemon/src/runner/runner-service.ts` (+ `runner-service.test.ts`) | 신규 | `spawn`(`shell: false`)·단일 활성 락·타임아웃·취소·`ChangeStore` claim/renew/applied/release·배칭·토큰 마스킹 |
| `packages/daemon/src/runner/log-stream.ts` (+ `log-stream.test.ts`) | 신규 | `100ms`/`4_096`바이트 배칭·`256KiB` 상한·페어링 토큰 `[REDACTED]` 마스킹 |
| `packages/daemon/src/runner/process-control.ts` (+ `process-control.test.ts`) | 신규 | `SIGTERM` → `5_000ms` → `SIGKILL` 프로세스 트리 정리 |
| `packages/daemon/src/routes/agents.ts`, `packages/daemon/src/routes/runs.ts` (+ `runs.test.ts`) | 신규 | HTTP 라우트 5종(`/agents`·`/agents/config`·`/runs`·`/runs/:runId`·`/runs/:runId/cancel`)·인증·extension 전용 변경 권한 |
| `packages/daemon/src/server.ts` | 수정 | DiscoveryService·RunnerService 조립, `close()` 시 활성 실행 정리 |
| `packages/daemon/src/testing/fake-agent-cli.mjs`, `packages/daemon/src/testing/mock-spawn.ts` | 신규 | 테스트용 mock CLI·spawn 유틸리티 |
| `packages/extension/lib/agent-run/agent-run-state.ts`, `use-agent-run.ts` (+ 테스트 2종) | 신규 | 전용 실행 상태 훅·`run:*` WS 상태 전이·재연결 시 종료 상태 보존(`mergeSameRun`)·`run/lost` failed 전이 |
| `packages/extension/components/AgentRunStatus.tsx` (+ `AgentRunStatus.test.tsx`) | 신규 | 실행 상태 배지·로그 스트림·`[취소]` 버튼 |
| `packages/extension/lib/edit-store/daemon-adapter.ts` (+ `daemon-adapter.test.ts`) | 수정 | agents/config/runs/cancel HTTP API 연동 |
| `packages/extension/components/EditPanel.tsx`, `BatchQueue.tsx`, `QueueItemRow.tsx` (+ 테스트), `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 | 원클릭 `[적용]`·에이전트 상태/선택 UI·CLI 미탐지 MCP 폴백 연결 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 (Strict) 설계·계약 SSOT §6.1.14 선행 갱신 |
| 정적 분석·린트 | Pass | `pnpm lint` exit 0, `pnpm typecheck` exit 0, `pnpm format:check` exit 0 |
| 단위·통합 테스트 | Pass | `pnpm test` 211파일/1,758테스트 pass(shared 211·daemon 613·extension 870·mcp-server 54·vite-plugin 10), `pnpm build` exit 0(`verify-manifest` ok) |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm test:e2e:core` 39 passed, Playwright 일회성 브라우저 검증 4 passed(성공/실패/취소/CLI 미탐지 MCP 폴백, 콘솔·페이지 오류 0건) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 경로 미포함 — CSSPicker 저장소 로컬 변경) | 변경 intent 문서 UTF-8 No BOM·순수 LF 확인 |
| 정합성 게이트 | `필수(하드)` / 근거: ① Tier 3, ② 공개 계약 변경(`@csspicker/shared`·계약 SSOT §6.1.14), ④ 보안·인증·자격증명(`spawn`·`shell: false`·페어링 검증·`projectRoot` 격리) / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES (2-pass, 신규 결함 0건) | 비차단 근거: lint·typecheck·1,758 테스트 실측 통과 및 tester가 build·E2E·브라우저 검증 원시 출력 제출 |

## 잔여 리스크 및 후속
- 후속 intent 후보: `[취소]` 클릭 시 `409 run-not-active` 응답 시 run 상태 방어 처리 미흡(`docs/intent/_ideas/INBOX.md` `IDEA-20261216-113617` 기록)
- 알려진 제약: 수정 루프 3회 소진 후 정합성 비차단 지적 N-1(재연결 시 종료 상태 보존 `mergeSameRun`)·N-2(404 `run-not-found` 시 `run/lost` failed 전이)·N-3(데몬 종료 중 `409 run-not-active` spec·계약 반영 및 UI 안내) 수정·해소 / 롤백: `git checkout`으로 변경 파일 복구 및 신규 파일 제거

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md`(미기록 — 문서 전용 후속 작업, 커밋 단계에서 정리) · 커밋/PR: `- (미확정)`
