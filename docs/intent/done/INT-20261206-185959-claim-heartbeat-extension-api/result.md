# Result: claim heartbeat·연장 API 도입 검토(장기 작업 중복 claim 방지)
- Intent: [INT-20261206-185959](intent.md) | 완료일: 2026-12-08 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- claim 응답에 `claimToken`(32바이트 hex)을 발급하고 `tokensEqual`(상수 시간) 소유 검증을 도입했으며, `POST /changes/renew` + MCP `renew_changes`(도구 5종)로 장기 작업 claim 연장을 지원한다. claimed 이탈 시 토큰을 폐기하고, 토큰 불일치·누락은 `409 claim-token-mismatch`로 원자 거부한다.
- Q1 Extension 강제 해제는 토큰 불요, Q2 pending 직접 전이는 토큰 불요로 확정했다. core-contract spec §6·README·E2E 하네스를 동기화했다.
- 커밋 `ca341c5`(feat, 26 files) → main 머지, 릴리스 `f901925` v0.1.81. T-01~T-06 전건 완료.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/shared/src/constants.ts`·`constants.test.ts` | 수정 | claimToken 바이트 상수 추가 및 테스트 |
| `packages/shared/src/schemas/http.ts`·`http.test.ts` | 수정 | Claim/Applied/Release 스키마 `claimToken` 확장·Renew 스키마 신설 |
| `packages/shared/src/schemas/mcp.ts`·`mcp.test.ts` | 수정 | `RenewChangesArgsSchema`·MCP 결과 `claimToken` 필드 |
| `packages/shared/src/index.ts` | 수정 | 신규 상수·스키마 re-export |
| `packages/daemon/src/token.ts` | 수정 | `tokensEqual` 상수 시간 비교 재사용 |
| `packages/daemon/src/change-store.ts`·`change-store.test.ts` | 수정 | `claimToken` 발급·claimed 이탈 시 폐기·`renew()`·소유 검증·다건 원자 거부 |
| `packages/daemon/src/routes/changes.ts`·`changes.test.ts` | 수정 | `POST /changes/renew`·applied/release 토큰 검증·`409 claim-token-mismatch` |
| `packages/mcp-server/src/daemon-client.ts`·`daemon-client.test.ts` | 수정 | `renew()`·`claimToken` 전달 |
| `packages/mcp-server/src/pending-view.ts` | 수정 | claim 응답 `claimToken` 노출 |
| `packages/mcp-server/src/tools.ts`·`tools.test.ts`·`vertical-slice.test.ts` | 수정 | `renew_changes` 도구 등록(도구 5종)·토큰 전달 테스트 |
| `e2e/fixtures/mcp-client.ts`, `e2e/tests/core/domirror-gaps.spec.ts`, `e2e/tests/core/driver.pipeline.spec.ts`, `e2e/tests/ui/preview-release.spec.ts` | 수정 | E2E 하네스 `claimToken` 전달 동기화 |
| `README.md` | 수정 | claimToken·`renew_changes` 계약 안내 동기화 |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6 `POST /changes/renew`·`claimToken`·에러 계약·`renew_changes` 선 갱신(AGENTS.md §4.2) |
| `VERSION`·`package.json`·`CHANGELOG.md`·`VERSION_HISTORY.md` | 수정 | 릴리스 커밋 `f901925` v0.1.81 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 3 산정·Step 1~6 |
| 정적 분석·린트 | Pass | `zAgent-code-tester` 원시 출력: `pnpm lint` exit 0 · `pnpm format:check` exit 0 · `pnpm typecheck` exit 0 · e2e `tsc` exit 0 |
| 단위·통합 테스트 | Pass | `pnpm test` exit 0 — shared 155 · daemon 497 · extension 682 · mcp-server 45 |
| 브라우저 검증(ego→Aside→Playwright) | Pass(Playwright 대체) | Extension 무변경 비F-E — Playwright E2E로 대체: core 21/21 · ui-shadcn 11/11 · mui+monorepo 4/4 |
| 전역 배포(sync/Status)·인코딩 | Pass | `pnpm build` exit 0 |
| 정합성 게이트 | `필수(하드)` / 근거: ① Tier 3, ② 공개 계약 변경(core-contract spec §6·`packages/shared`), ④ 보안(claimToken) / 방식: 2-pass + 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 `§A` 판정 기록, 수정 루프 2/3(E2E 하네스 누락, README 계약 미동기화) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 최종 판정 — 비차단 NOTE: README "선점 ≥1건일 때 claimToken" 조건 미기재 · renew 토큰 누락은 409가 아닌 400(스키마 검증) · spec §6.2 `[초안]` 라벨 4건 잔존 · `ChangeStore` 옵션명 `force`(spec 표기 `allowForceRelease`) · `McpListPendingResultSchema.claimToken` `.min(1)` 없음(출력 전용) |

## 잔여 리스크 및 후속
- 후속 intent 후보: `z_skill_csspicker` 스킬 claimToken·`renew_changes` 동기화(INT-20261208-210352 등록) · e2e가 `pnpm typecheck`/`format:check` 범위 밖인 검증 공백 · `docs/code-asset-index/COMPONENTS.md` 인덱스 노후(daemon·mcp-server 미스캔).
- 알려진 제약: 위 비차단 NOTE 5건 미정정 / 롤백: 커밋 `ca341c5` `git revert` 후 재빌드(shared·daemon·mcp-server·계약 문서 동반 원복).

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 디렉터리 없음) · 커밋/PR: `ca341c5`(작업 브랜치 `kjuhee-dev-20261208-1839/1839-claim-heartbeat-renew`), 릴리스 `f901925` v0.1.81
- 관련 intent: INT-20261204-014556(공유 계약 SSOT), INT-20261206-130548(pending 큐 상한), INT-20261208-210352(스킬 동기화 후속)
