# Result: MCP 도구 description에 호출 시점·예시 입력 추가(라우팅 개선)
- Intent: [INT-20261208-211543](intent.md) | 완료일: 2026-12-10 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- MCP 도구 5종(`list_pending_changes`·`mark_changes_applied`·`release_changes`·`renew_changes`·`get_screenshot`) description을 `Call ...` 호출 시점 첫 문장 + 기존 원문 보존 + `Example input: {...}` 구조로 개편하고 FR-09 회귀 테스트 1건을 추가했다(입력 스키마·도구 이름·동작 변경 0건, 언어는 영문 유지).
- 구현 커밋 `40ed19a`, 릴리스 반영 `22d6a47`(v0.1.131 CHANGELOG·VERSION_HISTORY). inspector `tools/list`로 데몬 없이 5도구 노출·문구 확인(가정 A-1 실측 확인).
- 정합성 게이트 `필수(하드)` 2-pass PASS_WITH_NOTES(신규 결함 0).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/mcp-server/src/tools.ts` | 수정 | description 5행(`:47`·`:64`·`:77`·`:106`·`:119`) — `Call ...` 호출 시점 첫 문장 + 기존 원문(D-06 보안·claimToken·`409 claim-token-mismatch` 문구) 보존 + `Example input: {...}` |
| `packages/mcp-server/src/tools.test.ts` | 수정 | FR-09 tools/list 5도구 description 마커 검사 `it` 1건 추가(`:328-336`) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | spec §6 초안 → 최종 문구 확정(plan §1 Tier 2), 언어 결정: 영문 유지 |
| 정적 분석·린트 | Pass | `typecheck`·`pnpm lint`·`pnpm format:check` exit 0; 인코딩 BOM 0·CR 0·EOF LF; 문자열 실측 `Example input:`=5·`claim-token-mismatch`=3·`claimToken`=14·`default 2h`=1·`${`=1(`:39`); D-06/D-S5 ± 행 0; `packages/shared` diff 0 |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/mcp-server test` exit 0(8 files/46 tests); 예시 입력 5건 zod `safeParse` true |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(비F-E — MCP 서버 문자열 변경) | 대체: `npx -y @modelcontextprotocol/inspector --cli node packages/mcp-server/dist/index.js --method tools/list` exit 0 — 데몬 없이 5도구 노출, description `Call ` 시작·`Example input` 포함·inputSchema 표시 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: CSSPicker에 `[배포·계약 자산 경로]` 없음) / 인코딩 Pass | 인코딩 BOM 0·CR 0·EOF LF |
| 정합성 게이트 | 필수(하드) / 근거: ② 공개 계약 변경(MCP tools/list description·D-06 보안 문구) / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스, plan §4) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1차 순방향 PASS_WITH_NOTES, 2차 반증 PASS_WITH_NOTES·신규 결함 0. 비차단 NOTE: ① `mark_changes_applied` 예시가 `ids`·`skipped`에 같은 `<id>` 사용 — 스키마 유효·데몬 applied 우선(`packages/daemon/src/change-store.ts:312`), 사용자 결정으로 유지(2026-12-10) ② 일부 문구가 spec §6 [초안]과 미세 상이(초안 범위 내) |

## 잔여 리스크 및 후속
- 후속 intent 후보: - (해당 사항 없음)
- 경위: 2026-12-10 opencode 세션과 Claude Code 세션이 동시에 같은 intent를 실행해 `tools.ts`/`tools.test.ts`를 교차 덮어씀. opencode 중단 후 최종 작업 트리(opencode 작성 버전)를 기준으로 테스트·2-pass 검증을 통과해 확정.
- 잔여 사항: `intent.md` 미해결 질문(description 언어)은 opencode가 `[x]` 기록했으나 `updated_at` 미갱신 — spec/plan 스테일 회피로 유지(요구 내용 변경 아님, 결정: 영문 유지).
- 알려진 제약: `mark_changes_applied` 예시의 `ids`·`skipped` 동일 `<id>` 표기(NOTE ①, 사용자 결정 유지) / 롤백: `git revert 40ed19a`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: 저장소에 `docs/works/` 부재) · 커밋/PR: `40ed19a`(구현) · `22d6a47`(릴리스 v0.1.131 CHANGELOG·VERSION_HISTORY 반영)
