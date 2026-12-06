# Plan: claim heartbeat·연장 API 도입 검토(장기 작업 중복 claim 방지)
- Intent: [INT-20261206-185959](intent.md) | Tier: 3 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **산정 등급**: **Tier 3 (Strict)**
- **근거**:
  1. **다중 패키지 구조 변경**: 공유 계약 SSOT(`core-contract` spec §6) 및 3개 핵심 패키지(`packages/shared` → `packages/daemon` → `packages/mcp-server`)를 연쇄 수정하며, `packages/extension` 강제 해제 경로와의 하위 호환 검증이 필요하다.
  2. **공개 공유 계약 변경**: HTTP 엔드포인트 신규 추가(`POST /changes/renew`), 기존 `POST /changes/claim`·`applied`·`release` 스키마 확장, MCP 도구 추가(`renew_changes`, 4종 → 5종)로 계약 파급이 크다.
  3. **보안·인증 요소**: `claimToken` 암호학적 난수 발급, `timingSafeEqual`(`tokensEqual`) 상수 시간 비교, 데몬·MCP 로그 및 에러 응답 비노출 불변 규칙 검증이 포함된다.

## 2. 실행 순서 (Steps)
> 사전 전제: `spec.md §10` 미해결 질문 Q1~Q3 확정 완료 및 사용자 구현 명시 지시 후 착수한다.

| Step | 작업 내용 | 대상 파일 | 검증 방법 | 롤백 방법 |
| :--- | :--- | :--- | :--- | :--- |
| **Step 1** | **공유 계약 SSOT 선 갱신 (`AGENTS.md §4.2`)**: `POST /changes/renew`, `claimToken` 필드·에러 계약(Q1~Q3 확정 반영), `renew_changes` MCP 도구, 활성 큐 상한 1000(`pending`+`claimed`) 정합성 반영 | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` (`§6.1.10`, `§6.4.4`, `§6.5`) | 스키마·엔드포인트 표 정합성 육안/리뷰 대조, UTF-8/LF 확인 | `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` |
| **Step 2** | **`packages/shared` 상수·스키마·타입 갱신**: `CLAIM_TOKEN_BYTES = 32` 추가(`CLAIM_TIMEOUT_MS_DEFAULT = 7_200_000` 불변), `ClaimResponseSchema`·`AppliedRequestSchema`·`ReleaseRequestSchema` 확장, `RenewRequestSchema`·`RenewResponseSchema`·`RenewChangesArgsSchema` 추가 및 `index.ts` re-export, 단위 테스트 추가 | `packages/shared/src/constants.ts`, `packages/shared/src/schemas/http.ts`, `packages/shared/src/schemas/mcp.ts`, `packages/shared/src/index.ts`, `packages/shared/src/schemas/*.test.ts` | `pnpm --filter @csspicker/shared test` 및 `pnpm typecheck` | `git checkout -- packages/shared/` |
| **Step 3** | **`packages/daemon` `ChangeStore` 소유권·연장 구현**: `Entry`에 `claimToken?: string` 추가, `claim()`(`:151`) 시 토큰 발급·저장, `transition()` 비-claimed 전이 및 `sweep()`(`:288-292`) 만료 시 `claimToken` 삭제, `renew()` 추가(`claimedAt = now()`), `markApplied()`/`release()`에 `tokensEqual` 소유 검증 적용 및 결정론적 단위 테스트(시계 주입) 작성 | `packages/daemon/src/change-store.ts`, `packages/daemon/src/change-store.test.ts` | `pnpm --filter @csspicker/daemon test` (`change-store.test.ts` 집중 확인) | `git checkout -- packages/daemon/src/change-store*` |
| **Step 4** | **`packages/daemon` HTTP 라우트·보안 연동**: `POST /changes/renew` 라우트 추가, `POST /changes/claim` 응답에 `claimToken` 포함, `POST /changes/applied`·`POST /changes/release`에 `claimToken` 및 `ctx.client` 전달(Q1~Q3 반영), 에러 응답·로거 `claimToken` 비노출 확인 및 라우트/서버 통합 테스트 갱신 | `packages/daemon/src/routes/changes.ts`, `packages/daemon/src/routes/changes.test.ts`, `packages/daemon/src/server.test.ts` | `pnpm --filter @csspicker/daemon test` | `git checkout -- packages/daemon/src/routes/ packages/daemon/src/server.test.ts` |
| **Step 5** | **`packages/mcp-server` 클라이언트·도구 확장**: `DaemonClient`에 `renew()` 추가, `listPending(claim: true)` 반환에 `claimToken`·`claimedAt` 포함, `markApplied()`/`release()`에 `claimToken` 전달, `tools.ts`에 `renew_changes` 등록, `describeFailure`·로거 토큰 비노출 검증 및 단위/수직 슬라이스 테스트 갱신 | `packages/mcp-server/src/daemon-client.ts`, `packages/mcp-server/src/tools.ts`, `packages/mcp-server/src/{daemon-client,tools,vertical-slice}.test.ts` | `pnpm --filter @csspicker/mcp-server test` | `git checkout -- packages/mcp-server/` |
| **Step 6** | **Extension 하위 호환 검증 및 전체 모노레포 검증**: `packages/extension/lib/edit-store/provider.test.tsx:287` 등 기존 강제 해제 테스트 회귀 확인(Q1 결과 반영 시 필요 범위만 최소 수정), 전체 린트·포맷·타입·테스트·빌드 실행 | `packages/extension/lib/edit-store/provider.test.tsx` (필요 시 `daemon-adapter.ts`), 저장소 루트 | `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build` | `git checkout -- packages/extension/` |

## 3. Intent 태스크 매핑
> `intent.md`의 `## 작업 (Tasks)`는 현재 `- [ ] T-01 [P2] (착수 시 분해 예정)` 단일 플레이스홀더 상태이다. 구현 착수(`planned` → `active`) 시 아래 분해안으로 `T-01`~`T-06`을 매핑한다.

| Intent 태스크 (착수 시 분해 예정) | 대응 Step | 대응 Spec FR / AC |
| :--- | :--- | :--- |
| `T-01` (현 미분해) → 착수 시 `T-01` `core-contract` spec §6 선 갱신 | Step 1 | FR-06, FR-07 / AC-01 |
| 착수 시 `T-02` `packages/shared` 상수·스키마·테스트 갱신 | Step 2 | FR-01, FR-03, FR-04, FR-05 / AC-01, AC-08 |
| 착수 시 `T-03` `packages/daemon` `ChangeStore` `claimToken`·`renew` 구현 | Step 3 | FR-01, FR-02, FR-03, FR-04, FR-06 / AC-02, AC-03, AC-04, AC-05 |
| 착수 시 `T-04` `packages/daemon` HTTP 라우트·보안·통합 테스트 | Step 4 | FR-01, FR-03, FR-04 / AC-02, AC-03, AC-04, AC-07 |
| 착수 시 `T-05` `packages/mcp-server` `DaemonClient`·`renew_changes` 도구·테스트 | Step 5 | FR-05 / AC-06, AC-07 |
| 착수 시 `T-06` Extension 호환 확인 및 모노레포 전수 검증 | Step 6 | 전체 FR / AC-08 |

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A SSOT)**: `게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경(core-contract spec §6 · packages/shared), ④ 보안·인증(claimToken 소유 검증·로그 비노출) / 방식: 2-pass`
- **정적 분석 · 포맷 · 타입 · 테스트 · 빌드 (`AGENTS.md §1, §4.7`)**:
  - `pnpm lint` (Exit Code 0)
  - `pnpm format:check` (Exit Code 0)
  - `pnpm typecheck` (Exit Code 0, `packages/shared` 변경에 따른 전 패키지 타입 검증)
  - `pnpm test` (Exit Code 0, `shared`·`daemon`·`mcp-server`·`extension` 전체 단위·통합 테스트)
  - `pnpm build` (Exit Code 0)
- **핵심 기능·보안 검증 항목**:
  - 시계 주입 기반 `ChangeStore` 테스트: `claim` → `claimTimeoutMs - 1` 시점 `renew` → `claimTimeoutMs + 1` 시점 `sweep()` 미해제 → 추가 `claimTimeoutMs` 경과 후 `sweep()` 해제 및 `claimToken` 삭제 확인.
  - 보안 테스트: `tokensEqual` 불일치 시 `renew`·`applied`·`release` 상태 무변경 거부, 데몬·MCP stderr/에러 메시지에서 `claimToken` 원문 0건 확인.
  - 브라우저 검증: 본 intent는 백엔드/프로토콜(`shared`·`daemon`·`mcp-server`) 중심이며 Extension UI 변경이 없는 경우 비F-E로 분류해 생략 사유를 명시(단, Q1에서 Extension UI/어댑터 수정이 확정되면 Tier 3 브라우저 검증 체인 수행).
- **인코딩**: 수정 파일 전체 UTF-8 (No BOM)·순수 LF(`CR` 0건)·파일 끝 개행 확인.

## 5. 리스크 · 파급
| 리스크 / 파급 항목 | 출처 | 대응 전략 |
| :--- | :--- | :--- |
| 기존 MCP 호출자·테스트의 `claimToken` 미전달 회귀 | `spec.md §9`, `D-02` | `packages/mcp-server` 단위·수직 슬라이스 테스트를 Step 5에서 동시 갱신하고, Q2(`pending` 직접 전이) 하위 호환 정책을 확정 후 반영 |
| Extension D-22 `[강제 해제]`(`daemon-adapter.ts:132-145`) 깨짐 | `spec.md §10 Q1` | 구현 착수 전 Q1을 확정해 `RouteContext.client === 'extension'` 예외 또는 전용 경로를 명세에 고정한 뒤 `provider.test.tsx:287` 회귀 검증 |
| `claimToken` 로그·에러 응답 유출 | `D-02`, `daemon-client.ts:198-208` | 데몬 에러 응답에 토큰 미반향, 로거에 `claimToken` 필드 미출력, 테스트에서 stderr·에러 문자열에 발급 토큰 미포함 단언 |
| `INT-20261206-130548` 큐 상한(1000)과의 충돌 | `D-02`, `130548 D-03` | `pending + claimed <= 1_000` 합산 기준을 `spec.md` FR-06으로 상호 확정 완료; `renew`는 항목 수 불변이므로 충돌 없음 |
| `CLAIM_TIMEOUT 2시간` 기본값 임의 변경 우려 | `intent.md` 범위 밖·전제 | `CLAIM_TIMEOUT_MS_DEFAULT = 7_200_000` 불변 유지, 테스트는 주입 시계/`CSSPICKER_CLAIM_TIMEOUT_MS`만 사용 |
| 기각 대안 재도입 방지 | `D-02`, 미해결 질문 확정 | 선점자 검증 없는 `renew` 및 heartbeat 별도 엔드포인트 분리 금지 — 단일 `POST /changes/renew` + `claimToken` 검증 고정 |

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["사전 게이트: spec.md §10 Q1~Q3 확정 + 사용자 구현 지시"] --> S1["Step 1: core-contract spec §6 선 갱신"]
  S1 --> S2["Step 2: packages/shared 상수·스키마·테스트"]
  S2 --> S3["Step 3: packages/daemon ChangeStore claimToken·renew"]
  S3 --> S4["Step 4: packages/daemon HTTP 라우트·보안 테스트"]
  S4 --> S5["Step 5: packages/mcp-server DaemonClient·renew_changes 도구"]
  S5 --> S6["Step 6: Extension 호환 확인 및 모노레포 전수 검증"]
  S6 --> S7["zAgent-code-tester Tier 3 전수 검증"]
  S7 --> S8["zAgent-conformance-reviewer 필수(하드) 2-pass"]
```
