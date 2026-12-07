# Idea Inbox

> 상태가 결정되지 않은 미처리 아이디어 수집 풀입니다.
> 형식: `- [IDEA-YYYYMMDD-HHMMSS] 아이디어 한 줄 — 맥락/출처` (레거시 `IDEA-YYYYMMDD-NN`·`YYYY-MM-DD-NN` 병행 허용)
> 승격 시 DONE.md, 보류 시 HOLD.md, 취소 시 CANCEL.md로 이동합니다.
- [IDEA-20261208-011216] `e2e/tests/core/driver.resolution.spec.ts:17` next-webpack 프로젝트 `test.fail`(X-14, :18-21) 표기가 `edb2307`(Next Webpack eval 역매핑 구현) 이후 낡아 최신 빌드에서 "Expected to fail, but passed"로 `pnpm test:e2e:core` 실패 — `test.fail`·`x14` annotation 제거로 테스트 계약 갱신(`e2e/README.md:14-16`·`e2e/cross-os-matrix.md:21` 기대 실패 서술 동반 정정) — 출처: INT-20261207-213139 회귀 `test:e2e:core` 20 passed/1 failed (중복? INT-20261204-014558)
- [IDEA-20261208-011217] E2E 최신성 preflight stale 메시지 줄이 `(…시각)`으로 끝나 Playwright가 가짜 스택 프레임(`at - packages/daemon/dist/bin.js (built 2026-12-08T00:53:0)`)으로 재표시 — 메시지 형식 조정(예: `built at …`) 검토, 우선순위 낮음 — 출처: INT-20261207-213139 검증 출력
