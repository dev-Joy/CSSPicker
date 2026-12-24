# Idea Inbox

> 상태가 결정되지 않은 미처리 아이디어 수집 풀입니다.
> 형식: `- [IDEA-YYYYMMDD-HHMMSS] 아이디어 한 줄 — 맥락/출처` (레거시 `IDEA-YYYYMMDD-NN`·`YYYY-MM-DD-NN` 병행 허용)
> 승격 시 DONE.md, 보류 시 HOLD.md, 취소 시 CANCEL.md로 이동합니다.

- [IDEA-20261218-030506] `npx serve` 등 npx 캐시 정적 서버의 리스닝 CommandLine이 `%LOCALAPPDATA%\npm-cache\_npx\...\node_modules\`를 가리켜 Windows `deriveRootFromCommandLine`이 프로젝트 루트를 npx 캐시로 오도출할 가능성 실측·방어(미실측) — planner 리스크 R-b, INT-20261217-193005 재실측(2026-12-18)
- [IDEA-20261224-114757] [P1] CLI 프록시 Host 헤더 미검증(DNS Rebinding 우회) 및 Origin 제거로 인한 데몬 권한 'mcp' 강등 수정, WS 프록시 pending 상한·종료 정리 추가 — packages/cli/src/proxy.ts, generic-dev.ts, packages/daemon/src/security.ts (2026-12-24 종합 진단)
- [IDEA-20261224-114758] [P1] packages/embed IIFE 번들 99.8% 포화(562,057/563,200B) 해소 및 미도달 Chrome Extension 레거시 코드 20파일(2,060줄) 정리·번들 경량화 — packages/embed/scripts/build-embed.mjs, lib/messages/schemas.ts (2026-12-24 종합 진단)
- [IDEA-20261224-114759] [P2] daemon·mcp-server·cli 간 중복 핵심 인프라 유틸(logger/비밀 마스킹, runtime-file/isPidAlive, sendJson) 단일 SSOT화 — packages/daemon, mcp-server, cli, shared (2026-12-24 종합 진단)
- [IDEA-20261224-114800] [P2] 1,000줄 초과 초대형 God 파일 5개(mcp-config.ts, parse-style-request.ts, code-anchor-verifier.ts, InspectorPanel.tsx, schemas.ts) 책임별 모듈 분리 — packages/cli, embed, daemon (2026-12-24 종합 진단)
- [IDEA-20261224-114801] [P2] 동기 FS 잔여 부채 해소(daemon SYNC_FS_ALLOWLIST 6파일 축소 및 mcp-server runtime-discovery.ts readFileSync 비동기 전환) — scripts/verify-invariants.mjs, packages/daemon, mcp-server (2026-12-24 종합 진단)
- [IDEA-20261224-114802] [P3] 보안 핵심 유틸(packages/shared/src/normalize/loopback.ts) 단위 테스트 및 csspicker dev 프록시 경유 핵심 흐름(강제 해제·에이전트 설정·Host 차단) E2E 테스트 보강 — packages/shared, e2e/tests/ui (2026-12-24 종합 진단)
