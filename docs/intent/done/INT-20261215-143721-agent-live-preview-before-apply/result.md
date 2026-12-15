# Result: 에이전트 주도 브라우저 라이브 프리뷰(소스 수정 전 DOM/CSS 임시 적용·확정 반영)
- Intent: [INT-20261215-143721](intent.md) | 완료일: 2026-12-15 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 에이전트가 소스 수정 전에 MCP 도구 3종(`preview_styles`, `get_preview_status`, `clear_preview`)으로 Daemon → WS → Extension 프리뷰 엔진에 단일/다중 시안(안 1~N)을 전달해 브라우저에 즉시 임시 적용하는 역방향 라이브 프리뷰 파이프라인을 구축했다.
- `@csspicker/shared` CSS 안전성 검증(`css-safety.ts`)·프리뷰 계약 스키마, `@csspicker/daemon` `AuthClient` 403 권한 경계·`/previews*` 라우트·`preview-store.ts`, `@csspicker/extension` `AGENT_PREVIEW_KEY_PREFIX` 키 격리·안전 셀렉터 가드·`AgentPreviewPanel.tsx` 다중 시안 UI를 구현했다.
- 전 패키지 단위 테스트(192 files / 1,584 tests), 정적/문서/불변식 검증, Playwright E2E(`test:e2e:core` 36/36·`agent-preview-ui.spec.ts` 1/1, 콘솔 에러 0건) 및 정합성 리뷰 2-pass PASS를 완료했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | 공유 계약 SSOT §6.4.4·§6.4.5·§6.5 프리뷰 HTTP·WS·MCP 계약 선행 갱신 |
| `scripts/verify-docs.test.mjs` | 수정 | 신규 `/previews*` 엔드포인트 레지스트리 검증 동기화 |
| `packages/shared/src/schemas/preview.ts` · `preview.test.ts` | 신규 | 프리뷰 요청·시안·상태·응답 Zod 스키마 및 단위 테스트 |
| `packages/shared/src/css-safety.ts` · `css-safety.test.ts` | 신규 | 에이전트 프리뷰 선언·rawCss·외부 URL 차단 검증기 및 단위 테스트 |
| `packages/shared/src/constants.ts` · `index.ts` · `schemas/{http,mcp,ws-events}.ts` | 수정 | `AGENT_PREVIEW_KEY_PREFIX` 상수, HTTP·WS·MCP 프리뷰 계약 export 통합 |
| `packages/daemon/src/preview-store.ts` · `preview-store.test.ts` | 신규 | 인메모리 프리뷰 스토어(시안 선택·확정·거절·정리·상한) 및 단위 테스트 |
| `packages/daemon/src/routes/previews.ts` · `previews.test.ts` | 신규 | `/previews*` HTTP 라우트, `AuthClient` 403 경계 및 WS 브로드캐스트 연동 |
| `packages/daemon/src/server.ts` | 수정 | 데몬 라우터에 프리뷰 스토어 및 `/previews*` 라우트 등록 |
| `packages/mcp-server/src/tools.ts` · `tools.test.ts` | 수정 | MCP 도구 3종(`preview_styles`, `get_preview_status`, `clear_preview`) 등록 및 테스트 |
| `packages/mcp-server/src/daemon-client.ts` · `daemon-client.test.ts` | 수정 | 데몬 `/previews*` HTTP 프록시 메서드 추가 및 단위 테스트 |
| `packages/extension/lib/preview/{engine,controller,rule,targets}.ts` (+ `*.test.ts`) | 수정 | `AGENT_PREVIEW_KEY_PREFIX` 키 격리, 안전 CSS 셀렉터 타깃 해석 및 회귀 테스트 |
| `packages/extension/lib/messages/{types,schemas,background-router,install-content}.ts` (+ `*.test.ts`) | 수정 | 에이전트 프리뷰 적용/제거 메시지 계약, Background SW·Content Script 라우팅 |
| `packages/extension/lib/daemon-client/connection.ts` · `lib/edit-store/daemon-adapter.ts` | 수정 | 프리뷰 WS 이벤트 수신 및 확장→데몬 확정/거절/시안 전환 HTTP POST 어댑터 |
| `packages/extension/lib/agent-preview/use-agent-previews.ts` | 신규 | SidePanel 에이전트 프리뷰 상태 관리 및 프리뷰 동기화 훅 |
| `packages/extension/components/AgentPreviewPanel.tsx` · `AgentPreviewPanel.test.tsx` | 신규 | 다중 시안 전환·확정·되돌리기 SidePanel UI 컴포넌트 및 단위 테스트 |
| `packages/extension/entrypoints/sidepanel/App.tsx` | 수정 | SidePanel에 `use-agent-previews` 및 `AgentPreviewPanel` 통합 |
| `e2e/tests/core/agent-preview.spec.ts` · `e2e/tests/ui/agent-preview-ui.spec.ts` | 신규 | MCP↔Daemon↔WS 코어 E2E 및 Chrome MV3 SidePanel 다중 시안 UI E2E |
| `e2e/fixtures/mcp-client.ts` · `e2e/playwright.config.ts` · `e2e/support/ui.ts` | 수정 | E2E MCP 클라이언트 프리뷰 도구 헬퍼 및 UI 테스트 설정 연동 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` Step 1~8 및 `spec.md` §1~§10 기반 Tier 3 설계 완료 |
| 정적 분석·린트 | Pass | `pnpm typecheck` · `pnpm typecheck:e2e` · `pnpm exec oxlint packages` (신규 경고 0건) · `pnpm lint:invariants` (16/16) · `pnpm test:scripts` (22/22) · `pnpm format:check` (456 files) · `pnpm build` (`[verify-manifest] ok`) — `zAgent-code-tester` 원시 출력 Exit 0 |
| 단위·통합 테스트 | Pass | `pnpm test` (192 files / 1,584 tests pass) — `zAgent-code-tester` 원시 출력 Exit 0 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm test:e2e:core` (36/36) · `agent-preview-ui.spec.ts` (1/1, Chrome MV3 SidePanel 콘솔 에러 0건) — `zAgent-code-tester` 원시 출력 Exit 0 |
| 전역 배포(sync/Status)·인코딩 | Pass | 대상 수정·신규 파일 UTF-8 (No BOM)·순수 LF(CR 0건) 확인 (전역 배포 대상 저장소 외부 분리) |
| 정합성 게이트 | `필수(하드)` / 근거: Tier 3 + 공유 계약·보안 경계 변경 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS | 2-pass 정합성 검증 PASS (요구 항목·보안 경계·키 격리·E2E 증거 일치) |

## 잔여 리스크 및 후속
- 후속 intent 후보: 외부 전역 스킬 `~/.gemini/config/skills/z_skill_csspicker/SKILL.md`에 `preview_styles` 우선 호출 워크플로우 반영(저장소 외부 자산이므로 별도 후속 작업으로 분리, R-04).
- 알려진 제약: 프리뷰 확정 후 소스 반영은 사용자가 에이전트에게 후속 요청(`get_preview_status` 조회 후 소스 수정 및 `clear_preview`)하는 비동기 2단계 흐름으로 동작 / 롤백: `git revert` 또는 대상 브랜치 원복.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` (커밋 단계에서 반영) · 커밋/PR: `- (미확정)`
