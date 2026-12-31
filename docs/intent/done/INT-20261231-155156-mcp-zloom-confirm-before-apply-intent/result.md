# Result: MCP 대기 변경 조회 시 zLoom 자동 감지 및 적용 전 확인·intent 연계
- Intent: [INT-20261231-155156](intent.md) | 완료일: 2026-12-31 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 공유 계약 SSOT(`INT-20261204-014556` §6.5)를 선갱신하고 `@csspicker/shared`의 `McpWorkflowHintSchema`·`McpListPendingResultSchema`를 확장했다.
- `packages/mcp-server`에 읽기 전용 zLoom 감지기(`zloom-detector.ts`)를 신설해 `.zloom/config.json` 존재 및 `changes >= 1` 조건에서만 `workflowHint`를 반환하고, 비-zLoom·0건·경로/symlink 이상 시 fail-safe로 키를 생략한다.
- MCP 서버 `instructions`와 `list_pending_changes` `description`에 적용 전 확인 및 `mark_changes_applied` `skipped`(`intent:<INT-ID>`) 마감 규칙을 `D-06③` 불변식을 준수해 반영했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.5 `list_pending_changes` 계약에 `workflowHint?: McpWorkflowHint` 및 확인·`skipped`(`intent:<INT-ID>`) 마감 규칙 선갱신 |
| `packages/shared/src/schemas/mcp.ts` | 수정 | `MCP_DETECTED_WORKFLOWS`, `McpWorkflowHintSchema` 정의 및 `McpListPendingResultSchema.workflowHint` optional 확장 |
| `packages/shared/src/index.ts` | 수정 | `MCP_DETECTED_WORKFLOWS`, `McpWorkflowHintSchema`, `type McpDetectedWorkflow`, `type McpWorkflowHint` re-export |
| `packages/shared/src/schemas/mcp.test.ts` | 수정 | `workflowHint` 유효/무효/생략 파싱 및 `MarkChangesAppliedArgsSchema` `ids: []` + `skipped`(`intent:<INT-ID>`) 단위 테스트 추가 |
| `packages/mcp-server/src/zloom-detector.ts` | 신규 | `ZLOOM_WORKFLOW_HINT`, `isSafeAbsoluteRoot`, `hasZloomConfig`, `detectZloomWorkflowHint` 구현(symlink·`..`·권한 오류 fail-safe) |
| `packages/mcp-server/src/zloom-detector.test.ts` | 신규 | 임시 디렉터리(`mkdtemp`) + DI mock 기반 E-1~E-8 전 엣지 케이스 단위 테스트 작성 |
| `packages/mcp-server/src/pending-view.ts` | 수정 | `toMcpListPendingResult(value, workflowHint?)` 선택 매핑 추가(미지정 시 키 생략) |
| `packages/mcp-server/src/tools.ts` | 수정 | `list_pending_changes` 핸들러에 감지기 연동 및 `description` 정적 확인·`skipped` 마감 안내 추가(`D-06③` 준수) |
| `packages/mcp-server/src/server.ts` | 수정 | `MCP_SERVER_INSTRUCTIONS` 상수 정의·`McpServer` `instructions` 주입 및 `zloomDetector` DI 옵션 추가 |
| `packages/mcp-server/src/pending-view.test.ts` | 수정 | `workflowHint` 포함/키 생략 검증 테스트 보강 |
| `packages/mcp-server/src/server.test.ts` | 수정 | MCP `initialize` 응답 `instructions` 노출 검증 테스트 보강 |
| `packages/mcp-server/src/tools.test.ts` | 수정 | zLoom/비-zLoom/0건/`description`·`D-06③` 비보간 검증 테스트 보강 |
| `packages/mcp-server/src/vertical-slice.test.ts` | 수정 | `list_pending_changes` → `workflowHint` 확인 → `mark_changes_applied` `ids: []` + `skipped`(`intent:INT-20261231-155156`) 왕복 테스트 추가 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` Tier 2 5-Step 설계 및 계약 선갱신 순서 준수 |
| 정적 분석·린트 | Pass | `pnpm typecheck` exit 0 (6개 패키지 전체), `pnpm lint` exit 0 (`oxlint` 0 errors, `lint:invariants` 19/19 OK, `verify-docs.mjs` r1~r5=0), 변경 12개 TS 파일 `pnpm exec oxfmt --check` exit 0 (`All matched files use the correct format. (12 files)`) |
| 단위·통합 테스트 | Pass (변경 범위 전 패키지) | `pnpm --filter @csspicker/shared test` exit 0 (`31 passed (31)`, `487 passed (487)`), `pnpm --filter @csspicker/mcp-server test` exit 0 (`9 passed (9)`, `76 passed (76)`), `pnpm --filter @csspicker/daemon test` exit 0 (`73 passed (73)`, `887 passed \| 2 skipped (889)`), `@csspicker/vite-plugin` exit 0 (`2/2`, `10/10`), `@csspicker/cli` exit 0 (`16/16`, `290/290`); 범위 밖 미변경 `@csspicker/embed` 기존 테스트 1건(`packages/embed/lib/style-request/collect-preview-context.test.ts:84`)으로 전체 `pnpm test` exit 1 및 미변경 기존 28파일로 전체 `pnpm format:check` exit 1은 별도 베이스라인 이슈로 분리 기록 |
| 브라우저 검증(Playwright) | 미수행(비F-E) | UI/브라우저 변경 없음(`packages/embed` 무수정) |
| 배포·인코딩 검증 | Pass | `docs/intent/` UTF-8 No BOM·순수 LF(CR 0건)·`.bak` 0건 검증 통과 |
| 정합성 게이트 | 필수(하드) / 근거: 공용 계약(packages/shared) 스키마 확장 및 보안 불변식(D-06③)·경로 경계 검증 포함 / 방식: 2-pass / 미검증: 해당 없음 (범위 밖 기존 `@csspicker/embed` 테스트 1건·기존 포맷 28건 분리 기록) | 오케스트레이터 게이트 판정 기록(`base.md §A` 매트릭스) |
| zAgent-conformance-reviewer | PASS | Pass 1 `PASS_WITH_NOTES`, Pass 2 `PASS` (결함·보안 허점 0건, 무결성 `#14` 충족) |

### 수용 기준 (AC-n) 검증 매핑
| AC | 충족 여부 | 증거 (실행 명령 · 결과) |
| :--- | :--- | :--- |
| AC-1 | 충족 | `pnpm --filter @csspicker/mcp-server test` → exit 0 (`zloom-detector.test.ts`·`tools.test.ts`·`vertical-slice.test.ts`에서 `.zloom/config.json` 및 `enabled: false` 감지 시 `workflowHint` 반환 검증) |
| AC-2 | 충족 | `pnpm --filter @csspicker/mcp-server test` → exit 0 (`zloom-detector.test.ts`·`pending-view.test.ts`·`tools.test.ts`에서 비-zLoom·`changes: []` 시 `workflowHint` 키 생략 및 I/O 0회 검증) |
| AC-3 | 충족 | `pnpm --filter @csspicker/mcp-server test` → exit 0 (`zloom-detector.test.ts`에서 `workspaceRoot` 우선 단일 검사·복수 `projectRoot` 혼재 fail-safe 감지·중복 경로 dedupe 검증) |
| AC-4 | 충족 | `pnpm --filter @csspicker/mcp-server test` → exit 0 (`zloom-detector.test.ts`·`tools.test.ts`에서 `..`/상대경로·symlink 탈출·디렉터리·`EACCES` fail-safe 및 `D-06③` `note`/`styleRequest` 비보간 검증) |
| AC-5 | 충족 | `pnpm --filter @csspicker/mcp-server test` → exit 0 (`server.test.ts`·`tools.test.ts`에서 `initialize` `instructions` 노출 및 `list_pending_changes` `description` 정적 안내 검증) |
| AC-6 | 충족 | `pnpm --filter @csspicker/shared test && pnpm --filter @csspicker/mcp-server test` → exit 0 (`mcp.test.ts` 스키마 파싱 및 `vertical-slice.test.ts` `ids: []` + `skipped: [{ id, reason: 'intent:INT-20261231-155156' }]` 왕복 검증) |
| AC-7 | 충족 (범위 밖 기존 이슈 분리) | `pnpm typecheck` exit 0, `pnpm lint` exit 0, 변경 5개 패키지 테스트 exit 0, 변경 12개 TS 파일 `pnpm exec oxfmt --check` exit 0 (범위 밖 미변경 `@csspicker/embed` 기존 테스트 1건 및 미변경 기존 28파일 포맷 이슈 분리 기록) |

## 잔여 리스크 및 후속
- 후속 intent 후보: 미변경 `@csspicker/embed` 기존 테스트 1건(`packages/embed/lib/style-request/collect-preview-context.test.ts:84`) 수정 및 미변경 기존 28개 파일 `pnpm format:check` 일괄 정리.
- 알려진 제약: MCP 호스트별 `instructions` 반영 강도 편차는 `instructions` + `list_pending_changes` `description` + `workflowHint` 3중 신호로 완화함 / 롤백: `git revert <commit>` 또는 `plan.md` §2 Step 1~4별 `git checkout`·`rm -f`.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` (커밋 단계에서 반영 여부 확인) · 커밋/PR: `- (미확정)`
