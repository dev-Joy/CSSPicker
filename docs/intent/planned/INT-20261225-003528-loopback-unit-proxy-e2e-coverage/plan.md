# Plan: loopback 단위 테스트와 CLI 프록시 경유 E2E 보강
- Intent: [INT-20261225-003528](intent.md) | Tier: 2 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**: `packages/shared` 단위 테스트 신규 작성과 `e2e/tests/ui` 프록시 경유 E2E 보강으로 다중 영역 테스트 코드를 추가하지만, 공유 계약·런타임 제품 코드·아키텍처 변경은 없다.
- `packages/shared` 변경이 포함되므로 `AGENTS.md §4-7`에 따라 전체 `pnpm test`·`pnpm typecheck`를 수행하고, 프록시 E2E 추가 시 `pnpm typecheck:e2e`, `pnpm build`, `pnpm test:e2e`를 수행한다.

## 2. 실행 순서 (Steps)
1. **Step 1 (독립 선행) — `packages/shared/src/normalize/loopback.test.ts` 신규 작성**:
   - 대상: `packages/shared/src/normalize/loopback.test.ts` (기준: `packages/shared/src/normalize/loopback.ts:1-45`, `packages/shared/src/index.ts:86`, `packages/shared/src/normalize/origin-key.ts:3,8`; 기존 간접 테스트 참고: `packages/daemon/src/security.test.ts:184-210`, `packages/cli/src/proxy.test.ts:307-318`, `packages/shared/src/normalize/origin-key.test.ts:37-45`).
   - 작업: `isLoopbackWebOrigin`·`isLoopbackReferer`의 허용·거부 경계 사례(`parseLoopbackHttpUrl` `:3-27`, `isLoopbackWebOrigin` `:30-41`, `isLoopbackReferer` `:44-45` 전 분기)를 직접 검증하는 단위 테스트 작성(FR-1, FR-2).
   - 검증: `pnpm --filter @csspicker/shared test` → `pnpm test` → `pnpm typecheck`.
   - 롤백: `packages/shared/src/normalize/loopback.test.ts` 삭제(`git clean` 또는 `rm`).
2. **Step 2 (의존 게이트) — `INT-20261225-003523` 완료 확인**:
   - 대상: `docs/intent/`에서 `INT-20261225-003523`의 `done` 상태 및 `packages/cli/src/proxy.ts:23-25` 프록시 변경 사항 확인.
   - 조건: `INT-20261225-003523`이 미완료(`planned` 등)이면 Step 3~5를 보류하고 Step 1 완료분만 유지한다.
3. **Step 3 — `csspicker dev` 프록시 경유 강제 해제 E2E 작성**:
   - 대상: `e2e/tests/ui/` (`e2e/tests/ui/style-preview-llm.spec.ts:344-409`의 `allocatePort()` `:348-349`, `FIXTURES['single-html-static']` `:350`, `spawnManaged` `packages/cli/dist/bin.js` `dev --no-open --no-mcp` `:352-370`, `waitForHttp` `:372-386`, `finally { await wrapper.stop(); }` `:406-408` 패턴 + `e2e/tests/ui/force-release.spec.ts:14-67` 시나리오 결합).
   - 작업: `csspicker dev` 프록시(`/__csspicker/api`·`/__csspicker/ws`) 경유 강제 해제 흐름 E2E 추가(FR-3).
   - 검증: `pnpm build` → `pnpm typecheck:e2e` → `pnpm exec playwright test --config=e2e/playwright.config.ts --project=ui-shadcn`.
   - 롤백: 추가·수정된 `e2e/tests/ui/*.spec.ts` 원복(`git checkout`).
4. **Step 4 — `csspicker dev` 프록시 경유 Host 차단 E2E 작성**:
   - 대상: `e2e/tests/ui/` (`e2e/tests/ui/security.spec.ts:1-84`의 `requestWithHost` `:6-27`, `evil.example` → 403 `:68-74` 패턴을 `csspicker dev` 프록시 포트에 적용).
   - 작업: 비-루프백 `Host: evil.example` 요청 시 프록시가 `403`으로 차단함을 검증하는 E2E 추가(FR-4).
   - 검증: `pnpm typecheck:e2e` → `pnpm exec playwright test --config=e2e/playwright.config.ts --project=ui-shadcn`.
   - 롤백: 해당 E2E 테스트 원복(`git checkout`).
5. **Step 5 — `csspicker dev` 프록시 경유 에이전트 설정 HTTP 검증 E2E 작성 및 최종 검증**:
   - 대상: `e2e/tests/ui/` (`packages/cli/src/proxy.ts:23-25` `EMBED_PROXY_API_PREFIX = '/__csspicker/api'` 경유, 참고: `e2e/tests/core/agent-preview.spec.ts:1-287`).
   - 작업: `embed` UI 미도달 제약에 따라 패널 UI 없이 프록시 경유 HTTP 수준(`/agents` 등)에서 에이전트 설정 흐름을 검증하는 E2E 추가(FR-5).
   - 검증: `pnpm typecheck:e2e` → `pnpm build` → `pnpm exec playwright test --config=e2e/playwright.config.ts --project=ui-shadcn` → `pnpm test:e2e`.
   - 롤백: 해당 E2E 테스트 원복(`git checkout`).

## 3. Intent 태스크 매핑
- 현재 `intent.md` 태스크: `- [ ] T-01 [P3] (착수 시 분해 예정)` (`intent.md` 무변경 유지).
- `D-01` 및 `- 인계 지시:`에 따른 착수 시 분해 매핑:

| 권장 태스크 | 대응 Step | 대응 FR / AC | 선행 의존성 |
| :--- | :--- | :--- | :--- |
| T-01: `packages/shared/src/normalize/loopback.test.ts` 단위 테스트 작성 및 검증 | Step 1 | FR-1, FR-2 / AC-1, AC-2 | 없음 (독립 수행) |
| T-02: `csspicker dev` 프록시 경유 강제 해제·Host 차단·에이전트 설정 HTTP E2E 보강 | Step 2~5 | FR-3, FR-4, FR-5 / AC-3, AC-4, AC-5, AC-6 | `INT-20261225-003523` 완료 |

## 4. 검증 계획 (DoD)
- `게이트: 조건부-실행 / 근거: Tier 2 테스트·E2E 보강(공유 계약·런타임 미수정) / 방식: 1-pass`
- **검증 명령 목록 (기준 HEAD `06d96d3`, pnpm 모노레포)**:
  - 단위 테스트(Step 1): `pnpm --filter @csspicker/shared test`
  - 전체 단위·타입 검증(`packages/shared` 수정 시 필수): `pnpm test`, `pnpm typecheck`
  - E2E 타입·빌드·실행(Step 3~5): `pnpm typecheck:e2e`, `pnpm build`, `pnpm exec playwright test --config=e2e/playwright.config.ts --project=ui-shadcn`, `pnpm test:e2e`
- **완료 판정 기준**:
  - AC-1~AC-6 전 항목 통과 및 런타임 제품 코드 변경 0건.
  - 모든 추가·수정 파일 UTF-8 (No BOM)·순수 LF·파일 끝 개행 충족.
  - `zAgent-conformance-reviewer` 1-pass 판정 `PASS`(또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`).

## 5. 리스크 · 파급
- **선행 의존성 블로커 (`D-01`)**: `INT-20261225-003523`이 현재 `planned` 상태이므로 프록시 E2E(Step 3~5)는 선행 수정 완료 전 실패가 예상된다(미실행) → Step 1을 독립 완료한 뒤 Step 2 게이트 통과 시 Step 3~5를 수행한다.
- **에이전트 설정 UI 미도달 제약**: `embed` UI 미도달(`INT-20261225-003524` 관련)로 패널 UI E2E를 기각하고 프록시 경유 HTTP 수준 검증으로 한정해 깨지기 쉬운 UI 셀렉터 의존을 방지한다.
- **범위 외 혼입 차단**: 제품 코드 수정(`INT-20261225-003523`) 및 Vite 래퍼 E2E(`INT-20261224-123630` `result.md` 미검증 명시, 원 요구 없음)는 제외 범위를 유지한다.
- **E2E 프로세스·포트 누수**: `spawnManaged`로 기동한 `csspicker dev` 프로세스가 예외 시 잔류할 수 있음 → `allocatePort()` 및 `finally { await wrapper.stop(); }`로 격리·정리를 보장한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["시작: INT-20261225-003528 착수"] --> S1["Step 1: loopback.test.ts 작성 (FR-1, FR-2)"]
  S1 --> V1["검증: shared test · pnpm test · pnpm typecheck"]
  V1 --> G1{"Step 2: INT-20261225-003523 완료?"}
  G1 -- "미완료" --> H1["T-01 완료 유지 · T-02 대기"]
  G1 -- "완료" --> S3["Step 3: 프록시 경유 강제 해제 E2E (FR-3)"]
  S3 --> S4["Step 4: 프록시 경유 Host 차단 E2E (FR-4)"]
  S4 --> S5["Step 5: 프록시 경유 에이전트 설정 HTTP E2E (FR-5)"]
  S5 --> V2["최종 검증: typecheck:e2e · build · ui-shadcn · test:e2e"]
  V2 --> R1["정합성 검증: 조건부-실행 1-pass"]
```
