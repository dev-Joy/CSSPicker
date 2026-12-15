# Plan: 에이전트 주도 브라우저 라이브 프리뷰(소스 수정 전 DOM/CSS 임시 적용·확정 반영)
- Intent: [INT-20261215-143721](intent.md) | Tier: 3 | 작성일: 2026-12-15
- Intent updated_at: 2026-12-15T14:47:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)**: 모노레포 4개 전 패키지(`@csspicker/shared`·`@csspicker/daemon`·`@csspicker/mcp-server`·`@csspicker/extension`)에 걸친 신규 공개 계약(HTTP 5종·WS 4종·MCP 3종), 보안·인증 경계(`AuthClient` 권한 분기·CSS 안전성 이중 검증), Content `PreviewEngine` 키 공간 격리 및 SidePanel 신규 UI를 포함하므로 최고 등급(Tier 3)을 적용한다.

## 2. 실행 순서 (Steps)
1. **Step 1 — 계약 SSOT 및 문서 검증 레지스트리 선행 갱신**
   - 대상: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` (`§6.4.4`, `§6.4.5`, `§6.5`), `scripts/verify-docs.mjs:17,114-149,298-316` (필요 시 테스트 `scripts/verify-docs.test.mjs`).
   - 작업: `POST /previews`, `GET /previews`, `GET /previews/:id`, `POST /previews/:id/decision`, `POST /previews/clear` 및 WS 이벤트 4종, MCP 도구 3종을 §6에 선행 등록한다(`AGENTS.md` §4-2).
   - 검증: `pnpm lint:docs` · `pnpm test:scripts`.
   - 롤백: `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md scripts/`.

2. **Step 2 — `@csspicker/shared` 스키마·상수·CSS 안전성 검증기 신설**
   - 대상: `packages/shared/src/constants.ts:2-8,30,33-37`, `packages/shared/src/schemas/ws-events.ts:9-28`, `packages/shared/src/schemas/http.ts:17-150`, `packages/shared/src/schemas/mcp.ts:13-49`, `packages/shared/src/schemas/preview.ts` (신규), `packages/shared/src/css-safety.ts` (신규), `packages/shared/src/index.ts:1-236`, 단위 테스트 `*.test.ts`.
   - 작업: `AGENT_PREVIEW_KEY_PREFIX` 및 상한 상수, `PreviewSession`/`PreviewVariant`/`PreviewPatch` 스키마, WS 이벤트 4종, HTTP·MCP 입출력 스키마, 순수 TS `validateSafePreviewCss`·`validateSafePreviewDeclaration` 구현 및 re-export(`zod` 외 런타임 의존성 0).
   - 검증: `pnpm --filter @csspicker/shared test` · `pnpm typecheck` · `pnpm lint:invariants`.
   - 롤백: `git checkout -- packages/shared/`.

3. **Step 3 — `@csspicker/daemon` 프리뷰 스토어 및 `/previews*` 라우트 구현**
   - 대상: `packages/daemon/src/preview-store.ts` (신규), `packages/daemon/src/routes/previews.ts` (신규), `packages/daemon/src/server.ts:184,234-240,251-278,299`, `packages/daemon/src/security.ts:17,57-72`, 단위·통합 테스트 `*.test.ts`.
   - 작업: 인메모리 `createPreviewStore`(상한 20·TTL 30분·`sweepTimer` 만료 시 `preview:cleared` 브로드캐스트), `/previews*` HTTP 5종 등록, `AuthClient` 경계(`POST /previews`=`mcp` 전용, `POST /previews/:id/decision`=`extension` 전용, 위반 시 `403`), `validateSafePreviewCss` 검증(`400`), `WsHub.broadcast` 단방향 이벤트 발행(`ws-hub.ts:159-173` 무변경).
   - 검증: `pnpm --filter @csspicker/daemon test` · `pnpm typecheck`.
   - 롤백: `git checkout -- packages/daemon/`.

4. **Step 4 — `@csspicker/mcp-server` 도구 3종 및 프록시 클라이언트 확장**
   - 대상: `packages/mcp-server/src/tools.ts:16-22,37-127`, `packages/mcp-server/src/daemon-client.ts:47-53,106-355`, 단위 테스트 `*.test.ts`.
   - 작업: `TOOL_NAMES`에 `preview_styles`·`get_preview_status`·`clear_preview` 추가, `DaemonClient`에 HTTP 프록시 메서드 3종(`POST /previews`, `GET /previews*`, `POST /previews/clear`) 추가, 기존 오류 전파(`daemon-not-running`·`daemon-unreachable`·`daemon-token-mismatch`·`429`) 일관 유지.
   - 검증: `pnpm --filter @csspicker/mcp-server test` · `pnpm typecheck`.
   - 롤백: `git checkout -- packages/mcp-server/`.

5. **Step 5 — `@csspicker/extension` 프리뷰 엔진 키 격리 및 안전 타깃 해석**
   - 대상: `packages/extension/lib/preview/engine.ts:48,55-159`, `packages/extension/lib/preview/controller.ts:51-132`, `packages/extension/lib/preview/rule.ts:8,32-94`, `packages/extension/lib/preview/targets.ts:75-147`, `packages/extension/lib/diff/raw-css.ts:35-81,170-199` (검증기 연동), 단위 테스트 `*.test.ts`.
   - 작업: `AGENT_PREVIEW_KEY_PREFIX` (`'__agent-preview__:'`) 격리(`clear()`에서 에이전트 키 보존, `clearAgentPreview()`에서 사용자 draft·`HOVER_PIN_KEY` 보존, 직렬화 순서에서 에이전트 키 후배치), `changeId`(`mountTokens`) 및 `cssSelector`(안전 가드: 문법 오류·루트/위험 태그 차단·50개 상한) 타깃 해석, `validateSafePreviewCss` 이중 검증.
   - 검증: `pnpm --filter @csspicker/extension test`.
   - 롤백: `git checkout -- packages/extension/lib/preview/ packages/extension/lib/diff/`.

6. **Step 6 — `@csspicker/extension` 메시지 라우터·WS 연결·스토어 연동**
   - 대상: `packages/extension/lib/messages/types.ts:16-37,116-136`, `packages/extension/lib/messages/schemas.ts:44-45,265-301`, `packages/extension/lib/messages/background-router.ts:74-100,277-392,368-392`, `packages/extension/lib/messages/install-content.ts:77-396`, `packages/extension/lib/daemon-client/connection.ts:74-315,252-266`, `packages/extension/lib/edit-store/provider.tsx:200-205`, `packages/extension/lib/edit-store/reducer.ts:192-229`, `packages/extension/lib/edit-store/effects.ts:40-75,170-186`.
   - 작업: `AGENT_PREVIEW_SET`/`AGENT_PREVIEW_CLEAR`/`AGENT_PREVIEW_RESULT` 메시지 및 수기 타입가드(`zod` 미의존) 추가, WS `preview:*` 이벤트 수신 및 `resync` 시 `GET /previews` 복원, Content Script 핸들러 및 SidePanel 상태 동기화 effect 구현.
   - 검증: `pnpm --filter @csspicker/extension test` · `pnpm typecheck`.
   - 롤백: `git checkout -- packages/extension/lib/messages/ packages/extension/lib/daemon-client/ packages/extension/lib/edit-store/`.

7. **Step 7 — `@csspicker/extension` SidePanel 다중 시안 비교·결정 UI 구현**
   - 대상: `packages/extension/components/AgentPreviewPanel.tsx` (신규), `packages/extension/entrypoints/sidepanel/App.tsx:352-374,873-971`, `packages/extension/components/EditPanel.tsx:46-215`, `packages/extension/components/BatchQueue.tsx:24-109`, `packages/extension/components/QueueItemRow.tsx:45-200`, 컴포넌트 테스트 `*.test.tsx`.
   - 작업: 기존 `components/ui` 프리미티브(`Panel`·`Button`·`Badge`·`Banner`·`ToggleButton`·`Textarea`)를 재사용해 `AgentPreviewPanel` 구현 — 다중 시안 클릭 즉시 전환(낙관적 적용 + `select` 회신), `[마음에 듦 → 소스 반영]`(`approve` + 후속 안내 배너), `[되돌리기]`(`reject` + 즉시 원복), `[조금만 더 수정]`(`revise` + 피드백 입력), 미매칭/절단 경고 배너 표시.
   - 검증: `pnpm --filter @csspicker/extension test` · `pnpm build`.
   - 롤백: `git checkout -- packages/extension/components/ packages/extension/entrypoints/sidepanel/`.

8. **Step 8 — E2E·브라우저 검증 및 전수 품질 게이트**
   - 대상: `e2e/` 라이브 프리뷰 시나리오 테스트(신규 또는 기존 확장), 로컬 React/HTML 앱(`127.0.0.1`/`localhost`) + 데몬(`127.0.0.1:19520~19529`) + Chrome MV3 SidePanel.
   - 작업: 다중 시안 전달→클릭 전환→확정→`get_preview_status` 조회→`clear_preview` 정리→사용자 draft 격리 E2E 및 브라우저 렌더링(콘솔 에러 0건) 검증.
   - 검증: `pnpm lint` · `pnpm lint:invariants` · `pnpm lint:docs` · `pnpm format:check` · `pnpm typecheck` · `pnpm test` · `pnpm test:scripts` · `pnpm build` · `pnpm test:e2e:core`.
   - 롤백: 실패 단계 원인 수정 후 재검증(최대 3회 루프).

## 3. Intent 태스크 매핑
- 현재 `intent.md` 태스크는 `T-01 [P2] (착수 시 분해 예정)` 1건으로 미분해 상태이며, `planned → active` 착수 시 아래와 같이 분해 매핑한다.

| Intent 태스크 | Plan Steps | 산출물 요약 |
| :--- | :--- | :--- |
| `T-01` (착수 시 분해: 계약·shared) | Step 1, Step 2 | §6 SSOT 갱신, `shared` 스키마·상수·CSS 안전성 검증기 |
| `T-02` (착수 시 분해: daemon·mcp) | Step 3, Step 4 | 데몬 `/previews*`·`AuthClient` 분기, MCP 도구 3종 |
| `T-03` (착수 시 분해: extension 엔진·연동) | Step 5, Step 6 | `PreviewController` 키 격리·타깃 가드, WS·메시지 라우팅 |
| `T-04` (착수 시 분해: SidePanel UI·검증) | Step 7, Step 8 | `AgentPreviewPanel` 다중 시안 UI, E2E 및 전체 품질 게이트 |

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A)**: `게이트: 필수(하드) / 근거: ① Tier 3 · ② 공개 계약(§6·@csspicker/shared)·스크립트(scripts/verify-docs.mjs) 변경 · ④ 보안·인증 경계(AuthClient·CSS 검증) / 방식: 2-pass`
- **패키지별 단위·통합 테스트**:
  - `pnpm --filter @csspicker/shared test` (CSS 안전성 검증기·스키마)
  - `pnpm --filter @csspicker/daemon test` (스토어 상한·TTL·`AuthClient` `403`·HTTP 5종·WS 브로드캐스트)
  - `pnpm --filter @csspicker/mcp-server test` (도구 3종 프록시·오류 전파)
  - `pnpm --filter @csspicker/extension test` (키 격리·타깃 가드·메시지·SidePanel UI)
- **모노레포 전수 게이트 (Tier 3 DoD)**:
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm lint:invariants`
  - `pnpm lint:docs`
  - `pnpm format:check`
  - `pnpm test`
  - `pnpm test:scripts`
  - `pnpm build`
  - `pnpm test:e2e:core` (및 가능 시 `pnpm typecheck:e2e`, `pnpm test:e2e`)
- **브라우저 검증 (F-E Tier 3)**: `ego-browser → Aside MCP → Playwright` 우선순위로 로컬 개발 앱 + Chrome SidePanel에서 콘솔 에러 0건, 다중 시안 전환·확정·되돌리기·사용자 draft 격리 실측 확인.

## 5. 리스크 · 파급
| 리스크 | 영향 | 대응 전략 |
| :--- | :--- | :--- |
| `intent.md` 기존 r4(`no-line-ref`) 위반 | `pnpm lint:docs`가 `intent.md` 줄번호 참조로 실패할 수 있음 | `spec.md`·`plan.md`는 섹션 앵커만 사용해 신규 위반 0건 유지; 구현 착수 시 `intent.md` 줄번호를 섹션 앵커로 정리할지 사용자 확인 |
| `@csspicker/shared` 변경의 전 패키지 파급 | 타입·스키마 불일치 또는 심볼 중복 선언(`verify-invariants`) | Step 2 직후 전체 `pnpm typecheck` 및 `pnpm lint:invariants` 선행 확인 |
| `PreviewEngine` 키 충돌 및 특이성 역전 | 사용자 draft Reset이 에이전트 프리뷰를 지우거나 반대 현상 발생 | `AGENT_PREVIEW_KEY_PREFIX` 격리 + 직렬화 후배치 + 격리 회귀 단위 테스트 필수 |
| `cssSelector` 광범위 매칭·오류 | `body`/`*` 등으로 페이지 전체 깨짐 또는 예외 발생 | 루트/위험 태그 차단, `MAX_PREVIEW_SELECTOR_MATCHES = 50` 절단, `try/catch` + SidePanel 경고 배너 |
| 외부 전역 스킬 `z_skill_csspicker` 미동기화 | 에이전트가 자연어 요청 시 `preview_styles` 우선 호출 규칙을 모를 수 있음 | 본 저장소 구현 완료 후 별도 후속 작업으로 `~/.gemini/config/skills/z_skill_csspicker/SKILL.md` 갱신 안내 |

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: §6 SSOT & verify-docs 동기화"] --> S2["Step 2: @csspicker/shared 스키마·CSS 안전성 검증기"]
  S2 --> S3["Step 3: @csspicker/daemon /previews* & AuthClient 경계"]
  S2 --> S5["Step 5: @csspicker/extension 키 격리·타깃 가드"]
  S3 --> S4["Step 4: @csspicker/mcp-server 도구 3종"]
  S3 --> S6["Step 6: @csspicker/extension WS·메시지·스토어 연동"]
  S5 --> S6
  S6 --> S7["Step 7: SidePanel AgentPreviewPanel 다중 시안 UI"]
  S4 --> S8["Step 8: E2E·브라우저 검증 & 전수 게이트"]
  S7 --> S8
```
