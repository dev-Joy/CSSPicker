# Plan: daemon·mcp-server·cli 중복 인프라 유틸 단일화
- Intent: [INT-20261225-003525](intent.md) | Tier: 3 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:25+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 3 (Strict)**
- **근거**:
  1. 공용 기반 패키지 `packages/shared`를 수정하며 `packages/daemon`, `packages/mcp-server`, `packages/cli` 3개 패키지의 핵심 인프라(로거·비밀 마스킹·PID/런타임·HTTP JSON 응답)를 동시에 전환하고 `packages/embed` 번들 무결성까지 검증해야 한다.
  2. `AGENTS.md §4-7`에 따라 `packages/shared` 수정 시 모노레포 전체 `pnpm test` 및 `pnpm typecheck`가 필수이며, `.oxlintrc.json`·`scripts/verify-invariants.mjs`(`no-duplicate-shared-schema`) 전역 불변성 검증이 수반된다.
  3. 보안 민감 경로(비밀 마스킹, `X-Content-Type-Options: nosniff`, `headersSent` 방어)가 포함되므로 2-pass 정합성 리뷰(`필수(하드)`)가 요구된다.

## 2. 실행 순서 (Steps)
> 착수 전 선행 확인: 관련 intent `INT-20261225-003527`이 `packages/mcp-server/src/runtime-discovery.ts`를 수정 중(active)인지 확인하고, 작업 중이면 완료 후 본 intent를 착수한다.

1. **Step 1 — 기존 구현·호출부 정밀 대조 및 `shared` 시그니처 확정 (`zAgent-code-planner`)**
   - 대상: `packages/daemon/src/logger.ts`, `packages/daemon/src/runner/log-stream.ts`, `packages/daemon/src/runner/runner-service.ts`, `packages/daemon/src/token.ts`, `packages/mcp-server/src/logger.ts`, `packages/cli/src/redact.ts`, `packages/daemon/src/runtime-file.ts`, `packages/mcp-server/src/runtime-discovery.ts`, `packages/cli/src/daemon.ts`, `packages/cli/src/generic-dev.ts`, `packages/daemon/src/http/json.ts`, `packages/cli/src/http-utils.ts`, `scripts/verify-invariants.mjs`의 `scanDuplicateSharedSchema`.
   - 내용: 각 패키지의 기존 공개 시그니처·에러 동작·`no-duplicate-shared-schema` 정규식 검사 조건을 확인해 `packages/shared` 신규 export 명칭(`checkPidAlive`·`SharedLogger` 등 `spec.md` §6 확정안)이 충돌하지 않는지 확인한다.
   - 검증: 설계 명세 산출 및 `spec.md §6` 대조 완료.
   - 롤백: 코드 변경 없음.

2. **Step 2 — `packages/shared` 순수 주입식 인프라 유틸 구현 및 단위 테스트 추가**
   - 대상: `packages/shared/src/redact.ts`, `packages/shared/src/logger.ts`, `packages/shared/src/runtime-util.ts`, `packages/shared/src/http-json.ts`, 각 `*.test.ts`, `packages/shared/src/index.ts`.
   - 내용: FR-1~FR-5의 순수 유틸(`REDACTED`, `redactSecrets`, `redactTokenShapes`, `LOG_LEVELS`, `SharedLogger`, `createSharedLogger`, `KillFn`, `checkPidAlive`, `resolveRuntimeDirPath`/`resolveRuntimeFilePath`/`resolvePairingTokenFilePath`, `parseRuntimeFileContent`, `BASE_RESPONSE_HEADERS`, `JsonResponseTarget`, `sendJson`)을 `node:`/`process.`/`Buffer` 0건으로 구현하고 단위 테스트(E-1~E-5 포함)를 작성한다.
   - 검증: `pnpm --filter @csspicker/shared test` 및 `pnpm --filter @csspicker/shared typecheck` Exit 0.
   - 롤백: `git checkout -- packages/shared/src/index.ts` 및 신규 파일 삭제.

3. **Step 3 — `packages/daemon` 전환 (로거·마스킹·런타임/PID·`sendJson`)**
   - 대상: `packages/daemon/src/logger.ts`, `packages/daemon/src/index.ts` (re-export 유지 확인), `packages/daemon/src/runner/log-stream.ts`, `packages/daemon/src/runner/runner-service.ts`, `packages/daemon/src/runtime-file.ts`, `packages/daemon/src/token.ts`, `packages/daemon/src/http/json.ts` 및 관련 테스트.
   - 내용: 중복 로직을 `@csspicker/shared` import로 전환하고 로컬 동명 선언을 제거한다. `[csspicker-daemon]` 접두어, `debug`/`secrets`, 비동기 `FsDeps`·`null` 반환, `kill` DI, `headersSent` 방어(`destroy()` 후 반환) + `no-store` + `nosniff` + 핵심 헤더 보호를 유지·보강한다.
   - 검증: `pnpm --filter @csspicker/daemon test` Exit 0.
   - 롤백: `git checkout -- packages/daemon`.

4. **Step 4 — `packages/mcp-server` 전환 (로거·런타임/PID)**
   - 대상: `packages/mcp-server/src/logger.ts`, `packages/mcp-server/src/runtime-discovery.ts` 및 관련 테스트.
   - 내용: 중복 로거·`isPidAlive`·런타임 경로/파싱을 `@csspicker/shared`로 전환하고 로컬 동명 선언을 제거한다. `[csspicker-mcp]` 접두어와 동기 읽기·사유별 `McpToolError` 반환 계약을 유지한다.
   - 검증: `pnpm --filter @csspicker/mcp-server test` Exit 0.
   - 롤백: `git checkout -- packages/mcp-server`.

5. **Step 5 — `packages/cli` 전환 (마스킹·PID/런타임·`sendJson`)**
   - 대상: `packages/cli/src/redact.ts`, `packages/cli/src/daemon.ts`, `packages/cli/src/http-utils.ts` 및 관련 테스트(`redact.ts`·`http-utils.ts`는 shared re-export 한 줄로 바꾸므로 `generic-dev.ts`·`proxy.ts`는 수정하지 않는다).
   - 내용: `redactTokenShapes`, 비공개 `isPidAlive`, `readLocalDaemon`의 경로/파싱, `sendJson`을 `@csspicker/shared`로 전환하고 로컬 동명 선언을 제거한다. `sendJson`에 `nosniff` 및 핵심 헤더 보호가 적용됨을 테스트로 검증한다.
   - 검증: `pnpm --filter csspicker test` Exit 0. (현재 코드 기준 교정(회귀 방지): CLI 패키지 이름은 `csspicker`다. `@csspicker/cli`로 필터하면 테스트를 하나도 돌리지 않고 Exit 0이 나온다.)
   - 롤백: `git checkout -- packages/cli`.

6. **Step 6 — 전체 워크스페이스 검증 · 불변성 · 번들 · 정합성 2-pass 리뷰**
   - 대상: 모노레포 전체(`shared`, `daemon`, `mcp-server`, `cli`, `embed`).
   - 내용:
     - `pnpm typecheck` 및 `pnpm test` (`AGENTS.md §4-7`)
     - 린트(oxlint) 및 `scripts/verify-invariants.mjs`(`no-duplicate-shared-schema` 포함)
     - `embed`·`cli` 빌드(`packages/embed/scripts/build-embed.mjs`, `packages/cli/scripts/build.mjs`)로 `/^@csspicker\/shared$/` 번들 무결성 확인
     - `zAgent-conformance-reviewer` 2-pass 정합성 검증.
   - 검증: 전 명령 Exit 0 + `PASS` 또는 비차단 근거 기재 `PASS_WITH_NOTES`.
   - 롤백: 단계별 `git checkout` 또는 브랜치 리셋.

## 3. Intent 태스크 매핑
- `intent.md` 현재 상태: `active` 전이 시 아래 매핑대로 `T-01`~`T-06`으로 분해 완료(2026-12-25).

| Intent 태스크 | Plan Step | 매핑 내용 |
| :--- | :--- | :--- |
| `T-01` | Step 1 | 기존 구현·호출부 대조 및 `shared` 비충돌 심볼 시그니처 확정 |
| `T-02` | Step 2 | `packages/shared` 순수 유틸 4모듈 구현 및 단위 테스트 |
| `T-03` | Step 3 | `packages/daemon` 어댑터 전환 및 중복 선언 제거 |
| `T-04` | Step 4 | `packages/mcp-server` 어댑터 전환 및 중복 선언 제거 (`INT-20261225-003527` 순차 확인) |
| `T-05` | Step 5 | `packages/cli` 어댑터 전환 및 중복 선언 제거 |
| `T-06` | Step 6 | 전체 `pnpm typecheck` · `pnpm test` · 불변성 · `embed`/`cli` 빌드 · 2-pass 정합성 검증 |

## 4. 검증 계획 (DoD)
- **정합성 게이트**: `게이트: 필수(하드) / 근거: ① 다중 패키지(shared·daemon·mcp-server·cli) 공용 인프라 단일화 및 공유 패키지 수정 / 방식: 2-pass`
- **필수 검증 명령 및 통과 기준** (환경: `node >=22.12`, `pnpm@10.26.1`, 기준 커밋 `0679905`, `package.json` `0.1.234`):
  1. **타입 검사**: `pnpm typecheck` → Exit 0.
  2. **전체 테스트**: `pnpm test` → Exit 0 (신규 `shared` 단위 테스트 + `daemon`/`mcp-server`/`cli` 보안·회귀 테스트 포함).
  3. **정적 분석·불변성**: 프로젝트 린트(oxlint, `.oxlintrc.json` 무변경) 및 `node scripts/verify-invariants.mjs`(`no-duplicate-shared-schema` 포함) → Exit 0, 위반 0건. 이 가드는 한 줄 export 이름을 검사하지 않으므로 아래 grep을 함께 실행해 `packages/shared`만 나오는지 확인한다(현재 코드 기준 교정(회귀 방지)).
     ```bash
     grep -rnE "^(export )?(const|type|function|interface) (REDACTED|redactSecrets|redactTokenShapes|sendJson|BASE_RESPONSE_HEADERS|KillFn|LOG_LEVELS|LogSink|LogMeta)\b" packages/*/src
     ```
  4. **번들 호환성**: `embed`·`cli` 빌드(`packages/embed/scripts/build-embed.mjs`, `packages/cli/scripts/build.mjs`) 성공 및 `packages/shared/src` 내 `node:`/`process.` 참조 0건 확인.
  5. **정합성 리뷰**: `zAgent-conformance-reviewer` 2-pass 실행 → `PASS` 또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`.
  6. **인코딩·포맷**: 수정·신규 파일 전체 UTF-8 No BOM, 순수 LF(CR 0건), 파일 끝 개행, 2-space 들여쓰기.

## 5. 리스크 · 파급
| 리스크 | 파급 범위 | 완화·대응 전략 |
| :--- | :--- | :--- |
| `INT-20261225-003527`과 `packages/mcp-server/src/runtime-discovery.ts` 동시 수정 충돌 | `mcp-server` 런타임 탐색 로직 | 착수 전 `INT-20261225-003527` 상태 확인, 한쪽 완료 후 다른 쪽 착수 |
| `no-duplicate-shared-schema` 위반(`scripts/verify-invariants.mjs`의 `scanDuplicateSharedSchema`) | 5개 패키지 소스 및 테스트 전체 | `shared` 코어 심볼 비충돌 명명(`checkPidAlive`·`SharedLogger`)과 직접 re-export 적용, 동명 선언 grep 병행, 테스트 파일 로컬 선언까지 동시 정리 |
| `packages/shared`에 Node 전용 API 유입 시 `embed` 번들 실패 | `packages/embed` 브라우저 번들 | `node:`/`process.`/`Buffer` 사용 금지(`TextEncoder`·DI·구조적 인터페이스만 사용), `embed` 빌드 검증 필수 |
| `cli` `sendJson`에 `nosniff`·핵심 헤더 보호 도입 시 기존 테스트 불일치 | `packages/cli/src/http-utils.ts` 호출부·테스트 | Step 1에서 호출부 전수 확인, 보안 상향에 맞춰 테스트 기대값 정리 |
| 로거 통합 시 `daemon`/`mcp-server` 접두어·포맷 회귀 | 양 패키지 로그 출력 및 로그 파싱 테스트 | `prefix`·`sink` 주입으로 기존 `[csspicker-daemon]`·`[csspicker-mcp]` 출력 100% 보존 |

## 6. 실행 흐름
```mermaid
flowchart TD
  S0["선행 확인: INT-20261225-003527 순차 여부 확인"] --> S1["Step 1: 호출부 대조 및 shared 시그니처 확정"]
  S1 --> S2["Step 2: packages/shared 순수 유틸 및 단위 테스트"]
  S2 --> S3["Step 3: packages/daemon 어댑터 전환"]
  S3 --> S4["Step 4: packages/mcp-server 어댑터 전환"]
  S4 --> S5["Step 5: packages/cli 어댑터 전환"]
  S5 --> S6["Step 6: pnpm typecheck · pnpm test · verify-invariants · 빌드"]
  S6 --> S7["정합성 리뷰: 필수(하드) 2-pass"]
```
