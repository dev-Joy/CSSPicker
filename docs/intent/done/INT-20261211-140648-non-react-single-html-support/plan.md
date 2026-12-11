# Plan: 비React 단일 HTML 지원
- Intent: [INT-20261211-140648](intent.md) | Tier: 3 | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T15:36:22+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거: ① `packages/shared` 공개 계약(`PendingChangeBaseSchema`, `packages/shared/src/schemas/pending-change.ts:22-41`) 변경이 `McpPendingChangeSchema`(`packages/shared/src/schemas/mcp.ts:74`)·daemon·extension 전반에 파급 ② 다중 패키지(shared·extension·mcp-server, daemon 회귀) ③ F-E(extension content/sidepanel) 동작 변경으로 브라우저 검증 필요 ④ 저장소 밖 스킬 자산 연계.
- 하드 게이트 후보: 저장소 밖 `~/.zAgentSet/skills/z_skill_csspicker/`는 zAgentSet 배포 자산 성격(`src/skills/` 계열) — 수정 시 해당 저장소 규칙(§A 3호②) 별도 적용 대상.

## 2. 실행 순서 (Steps)
| Step | 내용 | 대상 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **코어 spec §6 선행 갱신**(원 요구 IDEA-20261208-211425 반영): §6.1.6 PendingChange에 `documentTarget` optional 행, 신규 `DocumentTarget` 앵커(spec §6.1 [초안]), §6.1.8 사유 `document-target-unresolved` [초안], §6.1.9 판정 행(spec §6.3), §2 제품 범위 밖 주석 1줄. 단일 버전 유지(§6 SSOT 선언) | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | `rg -n "documentTarget" docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` ≥1건, `node scripts/verify-docs.mjs` exit 0 | `git checkout -- <파일>` |
| 2 | **shared 스키마**: `document-target.ts` 신설(`as const` 유니언), `PendingChangeBaseSchema`에 `documentTarget: DocumentTargetSchema.optional()`, index named export, `pending-change.test.ts`·신규 `document-target.test.ts` | `packages/shared/src/schemas/pending-change.ts:22-41`, `packages/shared/src/schemas/document-target.ts`(신규), `packages/shared/src/index.ts` | `pnpm --filter @csspicker/shared test`, `pnpm typecheck`(shared 변경 → 전체) | 신규 파일 삭제 + `git checkout` |
| 3 | **extension 수집 유틸**: 유일 selector 빌더(id → 정적 class → nth-of-type, `querySelectorAll` 유일성 검증, `CSS.escape`), class 토큰(`isHashedClassToken` 재사용, `collect-fingerprint.ts:18`), `<style>` 규칙 수집(ownerNode `<style>`만, Tailwind Play CDN 주입 제외, SecurityError 무시, 상한 절단) → `collectDocumentTarget(element, doc)` | `packages/extension/lib/document-target/`(신규, kebab-case) + `*.test.ts`(happy-dom) | `pnpm --filter @csspicker/extension test` (AC-3·AC-4) | 신규 디렉터리 삭제 |
| 4 | **pick 연결**: `run-pick.ts:128` `resolveReactTarget` 결과 `fiberKey === 'unknown'`일 때만 `documentTarget` 생성·`:134` 반환에 포함, `PickResultPayload`(`:28-40`)·`isPickResultPayload`(`:78-83`) optional 검증 | `packages/extension/lib/pick/run-pick.ts`, `run-pick.test.ts` | extension test (AC-2), 기존 `resolve-react-target.test.ts:127` E-01 회귀 | `git checkout` |
| 5 | **전파**: content 캐시(`lib/messages/install-content.ts:61`, `:377`)·메시지 타입/스키마(`lib/messages/types.ts`, `schemas.ts`)·sidepanel 수신(`entrypoints/sidepanel/App.tsx:509-527`)·EditItem(`lib/edit-store/types.ts:32`)·`draftInputOf`(`:129-145`)·resend(`lib/edit-store/provider.tsx:35`). 착수 시 `rg -n "reactTarget" packages/extension --glob '!*.test.*'`로 누락 지점 전수 확인 | extension 다수 파일 | extension test (AC-5 draft), `pnpm --filter @csspicker/extension typecheck` | `git checkout` |
| 6 | **mcp-server description**: `packages/mcp-server/src/tools.ts:49`에 documentTarget 사용 안내·data 취급 목록 추가, `pending-view.test.ts`에 documentTarget 통과 케이스. daemon은 로직 무변경 — `change-pipeline.test.ts`·`workspace-isolation-filter.test.ts`에 documentTarget 보존 회귀 1건 | `packages/mcp-server/src/tools.ts`, `pending-view.test.ts`, daemon 테스트 | `pnpm --filter @csspicker/mcp-server test`, `pnpm --filter @csspicker/daemon test` (AC-5·AC-6) | `git checkout` |
| 7 | **E2E fixture**(spec §10 Q1 결정 후): 권장안 (a) — CDN 없는 로컬 단일 HTML fixture 1종 + `e2e/fixtures/fixture-registry.ts:43-65` 등록 + pick → documentTarget 생성 시나리오 | `examples/<신규>/index.html`, `e2e/` | `pnpm test:e2e` (해당 spec 지정), 콘솔 에러 0건 | fixture·등록 삭제 |
| 8 | **스킬 갱신**(spec §10 Q2 결정 후, 저장소 밖): `SKILL.md:14,16,29`, `references/judgement.md:12,14,57`, `edit-rules.md:8,11`, `write-guard.md:21`, `contracts.md:16`에 단일 HTML 경로(selector → class → `<style>` 폴백, 대상 = projectRoot 단일 `.html`) 추가 후 `~/.claude/skills/z_skill_csspicker/` 사본 동기화 | `~/.zAgentSet/skills/z_skill_csspicker/` | `diff -r ~/.zAgentSet/skills/z_skill_csspicker ~/.claude/skills/z_skill_csspicker` 차이 0, `rg -n "documentTarget"` ≥1건/파일 (AC-7) | zAgentSet 저장소 git으로 복구 |
| 9 | **전체 DoD 검증** | 전체 | plan §4 명령 일괄 | 실패 Step으로 회귀 |

## 3. Intent 태스크 매핑
| Intent 태스크 | Steps | 비고 |
| :--- | :--- | :--- |
| T-01 [P2] Spec/Plan Gate 통과·단일 HTML 지원 범위·계약·폴백 기준 명세 | Step 1~9 전부 | 명세는 본 spec/plan으로 충족, 구현 Step은 사용자 명시 지시 후 착수(인계 지시: core-contract spec §6 선행 → Step 1 고정) |

## 4. 검증 계획 (DoD)
- 게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경(packages/shared PendingChange) / 방식: 2-pass
- **정적·단위**: `pnpm test` (루트 `"test": "pnpm -r test"`) exit 0, `pnpm typecheck` (`"typecheck": "pnpm -r typecheck"`, extension은 `wxt prepare && tsc --noEmit`) exit 0, `pnpm lint` (`"lint": "oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs"`) exit 0.
- **E2E**: `pnpm test:e2e` (`"test:e2e": "playwright test --config=e2e/playwright.config.ts"`) — §10 Q1 결정 범위의 단일 HTML 시나리오 포함.
- **브라우저 검증**(Tier 3 F-E): 단일 HTML 페이지에서 pick → `documentTarget` 포함 PendingChange 생성(MCP `list_pending_changes` 응답에서 확인), 콘솔 에러 0건. 도구 우선순위 ego-browser → Aside MCP → 프로젝트 E2E(Playwright).
- **회귀**: React fixture(`examples/` 4종) pick 결과에 `documentTarget` 키 미출현(NFR-1).
- **환경**: pnpm 모노레포 로컬, 재현 입력 `index.html`·Tailwind CDN·`<style>`(spec NFR-7).

## 5. 리스크 · 파급
- **문제·영향(②)**: 단일 HTML 사용자의 편집 요청이 현재 전량 skip — 본 변경 전까지 가치 0.
- **계약 순서(제약)**: 코어 spec §6 선행 갱신 → shared → extension → mcp → 스킬 순서 고정(AGENTS.md §4-2). 단일 스키마 버전 유지(코어 spec §6 SSOT 선언).
- **결정 D-01·범위 밖**: 비React 프레임워크·다중 HTML·외부 CSS·빌드 도구 경유 HTML 제외 — 구현 중 확장 시도 시 중단·재명세.
- **기각 접근**: `reactTarget` optional화(브레이킹), 소스 라인 좌표 우선, class 우선 — 채택하지 않음(spec §9).
- **파급**: `McpPendingChangeSchema` 자동 파생으로 MCP 응답 스키마 확장(추가 optional 키 — 소비자 하위 호환). daemon 저장소 크기 증가(상한 NFR-2로 제한).
- **가정 리스크**: Tailwind Play CDN 주입 `<style>` 판별 신호(spec §9 A-2)는 구현 시 실측 확정 필요 — 오판 시 CDN 생성 CSS를 편집 대상으로 제시할 위험.
- **저장소 밖 자산**: Step 8은 본 저장소 diff·CI·§A 리뷰 범위 밖 → 완료 보고에 별도 명시, zAgentSet 저장소 규칙 적용.
- **lint 선행 위반(본 intent 밖 수정 금지 범위)**: `node scripts/verify-docs.mjs` r4(no-line-ref)가 `intent.md`(26·36행 코어 spec 줄번호 표기) 및 타 planned intent 4건에서 기존 위반을 보고해 `pnpm lint` exit 1 — DoD 전 intent 문서 표기 보정(zAgent-intent-manager 소관, `updated_at` 갱신 수반 시 spec/plan 스테일 주의) 필요.
- **미해결**: spec §10 Q1(E2E fixture)·Q2(스킬 포함 여부) 결정 전에는 Step 7·8 범위가 권장안으로 잠정.

## 6. 실행 흐름
```mermaid
flowchart TD
  G[Spec/Plan Gate 통과 + §10 Q1·Q2 결정] --> S1[Step 1 코어 spec §6 선행 갱신]
  S1 --> S2[Step 2 shared DocumentTarget 스키마]
  S2 --> S3[Step 3 extension 수집 유틸]
  S3 --> S4[Step 4 pick 연결 fiberKey unknown 시]
  S4 --> S5[Step 5 EditItem·draftInputOf 전파]
  S5 --> S6[Step 6 mcp description·daemon 회귀]
  S6 --> Q1{Q1 E2E fixture?}
  Q1 -- 추가 --> S7[Step 7 로컬 단일 HTML fixture]
  Q1 -- 생략 --> Q2
  S7 --> Q2{Q2 스킬 포함?}
  Q2 -- 포함 --> S8[Step 8 z_skill_csspicker 갱신·사본 동기화]
  Q2 -- 분리 --> S9
  S8 --> S9[Step 9 DoD: pnpm test·typecheck·lint·브라우저]
  S9 --> R[zAgent-conformance-reviewer 2-pass]
```
