# Plan: Next Webpack 인라인 eval 소스맵 자동 역매핑 및 RSC 서버 원본 라인 좌표 역매핑
- Intent: [INT-20261206-190005](intent.md) | Tier: 2 | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **산정 등급**: **Tier 2 (Standard)**
- **산정 근거**:
  - `packages/daemon`과 `packages/extension` 2개 패키지(신규 1개 + 수정 4~5개 파일 + 단위 테스트 + `014556/spec.md` §6.6.2 표 동기화)에 걸친 기능 구현으로 Tier 1 범위를 초과한다.
  - 기존 아키텍처 전면 개편이나 `packages/shared` 공개 스키마 브레이킹 체인지는 없어 Tier 3에 해당하지 않는다.
  - 단, 브라우저 입력 기반 `.next/` 로컬 파일 탐색에 `projectRoot` 경로 탈출·symlink 차단 및 루프백 전용 보안 경계가 수반되므로 정합성 게이트는 `~/.zAgentSet/prompts/AGENTS.md §A` 3호(④) `필수(하드)` 2-pass를 적용한다(보안 신호 우선 원칙).

## 2. 실행 순서 (Steps)
### Step 1: 로컬 `.next` eval·RSC 소스맵 리졸버 구현 (`packages/daemon`)
- **대상 파일**: `packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.ts` (신규), `packages/daemon/src/sourcemap/sourcemap-resolver.ts:48, 74-91` (필요 시 `MAX_TEXT_BYTES` 등 내부 헬퍼 재사용 export)
- **작업 내용**:
  - `createNextLocalSourceMapResolver` 구현: `webpack-internal:///(<ns>)/./<path>` 및 `about://React/Server/...` 원시 URL 파싱(쿼리/해시 제거, `?4` 토큰 라인 오인 방지).
  - Next 16(`.next/dev/`) 우선 → Next 15(`.next/`) 폴백, 네임스페이스별 디렉터리 우선순위(`server/` vs `static/chunks/`).
  - 청크 내 `//# sourceURL=<target>`와 동일 `eval(...)` 블록 직전 `//# sourceMappingURL=data:...` 추출 및 `decodeDataUrl` + `TraceMap`/`FlattenMap` 역매핑.
  - Turbopack RSC(`about://React/Server/file:///.../.next/.../server/...js`) 서버 청크 인라인/외부 `.js.map` 역매핑.
  - 보안 경계(`realpathSync` + `isWithinRoot`로 `projectRoot` 및 `.next` 내부 검증, `MAX_TEXT_BYTES` 50MB, `maxScanFiles` 200, `maxScanBytes` 100MB, `mtimeMs` 기반 캐시 60s/5s/200).
- **검증**: 신규 단위 테스트 `packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.test.ts` 작성 후 `pnpm --filter @csspicker/daemon test` 통과.
- **롤백**: 신규 파일 삭제 및 `sourcemap-resolver.ts` export 변경 원복.

### Step 2: 변경 파이프라인 2차 역매핑 연계 및 서버 DI (`packages/daemon`)
- **대상 파일**: `packages/daemon/src/pipeline/change-pipeline.ts:107, 115-148, 348-431, 433-458`, `packages/daemon/src/server.ts:196-207`, `packages/daemon/src/path/bundler-path-normalizer.ts:68-141` (필요 시 `.next` 이전 루트 힌트 헬퍼만 추가, `.next/` → `null` 불변 유지)
- **작업 내용**:
  - `ChangePipelineDeps['resolution']`에 `nextLocalSourceMap?: NextLocalSourceMapResolver` 추가 및 `server.ts` 주입.
  - `resolveLocations`에서 `projectRoot` 확정 직후(`:374`), 1차 HTTP `reverseMap`이 스킴 프레임(`webpack-internal://`·`about://React/Server/`·`rsc://React/Server/`)을 미해결로 남겼고 `local === true`이면 `nextLocalSourceMap.resolve`를 실행한다(`debugInfo` 스킴 프레임 포함).
  - 성공 시 `source: 'debugStack+sourcemap'`으로 갱신하고 `sourcemap-unresolved` 경고를 제거하며, 역매핑된 경로로 `normalizeLocationPath`·`resolveCandidates`·`anchor`·`attachDefinitionLocation`을 이어서 수행한다.
  - `resolveChainNode`(`:433-458`)에도 동일 로컬 역매핑 적용.
- **검증**: `packages/daemon/src/pipeline/change-pipeline.test.ts`에 Next 15/16 eval, Webpack RSC, Turbopack RSC, `?4` 미확보 좌표, 비루프백 차단, `componentChain` 노드 케이스 추가 후 `pnpm --filter @csspicker/daemon test` 통과.
- **롤백**: `change-pipeline.ts`·`server.ts`·`bundler-path-normalizer.ts` 변경 `git checkout`.

### Step 3: Extension RSC 서버 사용자 프레임 폴백 보완 (`packages/extension`)
- **대상 파일**: `packages/extension/lib/fiber/debug-stack-parser.ts:61, 64-65`, `packages/extension/lib/fiber/resolve-react-target.ts:62-97, 99-100`
- **작업 내용**:
  - `pickUserFrame`에서 클라이언트 사용자 프레임(`!SERVER_FRAME_URL && !isLibraryPath`) 우선 반환, 0건일 때 `SERVER_FRAME_URL` 래퍼 제거 후 `!isLibraryPath`인 첫 RSC 서버 사용자 프레임 폴백 반환.
  - `isUserLocation`이 `SERVER_FRAME_URL` 래퍼를 제거한 내부 경로로 `isLibraryPath`를 판정하도록 보완하고, `rawFile` 원문(`about://React/Server/...`)을 유지한다.
- **검증**: `packages/extension/lib/fiber/debug-stack-parser.test.ts` 및 `resolve-react-target.test.ts`에 순수 RSC 서버 프레임·혼합 프레임·라이브러리 서버 프레임 제외 케이스 추가 후 `pnpm --filter @csspicker/extension test` 통과.
- **롤백**: `debug-stack-parser.ts`·`resolve-react-target.ts` 변경 `git checkout`.

### Step 4: 코어 계약 문서 §6.6.2 동기화 (`docs/intent/done`)
- **대상 파일**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.6.2 좌표 획득 전략 표
- **작업 내용**:
  - §6.6.2 좌표 획득 전략 표의 Next Webpack 행과 RSC 서버 행을 본 spec(FR-01~FR-06)의 로컬 `.next` 자동 역매핑 및 미매핑 시 폴백(`sourcemap-unresolved`, `mapped` 표기 금지) 규약으로 갱신한다.
- **검증**: `git diff`로 §6.6.2 표 외 무관 섹션 무변경 확인.
- **롤백**: 해당 파일 `git checkout`.

### Step 5: 전체 검증 및 `INT-20261204-014558` 인계 준비
- **대상 범위**: 모노레포 전체 정적 분석·타입체크·포맷·테스트(`packages/daemon`·`packages/extension`) 및 `zAgent-conformance-reviewer` 2-pass 정합성 검증.
- **작업 내용**:
  - `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/extension test` 실행(Exit 0).
  - 구현 완료 후 `INT-20261204-014558`에 `e2e/tests/core/driver.resolution.spec.ts:18-26` X-14 `test.fail` 제거·E2E 확인을 인계한다(본 intent에서 `driver.resolution.spec.ts` 직접 수정 금지 — D-02).
- **검증**: 전 명령 Exit 0 + 정합성 검증 `PASS`(또는 비차단 근거 기재 `PASS_WITH_NOTES`).
- **롤백**: 실패 단계로 회귀(최대 3회 루프).

## 3. Intent 태스크 매핑
- 현재 `intent.md` `## 작업`의 T-01은 `- [ ] T-01 [P2] (착수 시 분해 예정)` 상태다. 착수(`active` 전이) 시 아래 원자적 태스크로 분해 매핑한다:
  - `T-01` → Step 1 (`next-eval-sourcemap-resolver` 구현 및 단위 테스트) — FR-01, FR-04, FR-05, NFR-01, NFR-02
  - `T-02` (분해 예정) → Step 2 (`change-pipeline` 2차 역매핑 연계·`componentChain`·`server.ts` DI 및 통합 테스트) — FR-02, FR-06, NFR-01
  - `T-03` (분해 예정) → Step 3 (`packages/extension` `pickUserFrame`·`isUserLocation` RSC 폴백 및 단위 테스트) — FR-03
  - `T-04` (분해 예정) → Step 4 (`014556/spec.md` §6.6.2 표 동기화) — FR-07
  - `T-05` (분해 예정) → Step 5 (전체 정적/타입/테스트 검증·2-pass 정합성 리뷰·`INT-20261204-014558` X-14 인계) — AC-01~AC-08

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A SSOT)**:
  `게이트: 필수(하드) / 근거: ④ 보안·인증·자격증명(브라우저 입력 기반 .next 로컬 파일 탐색의 projectRoot 경로 탈출·symlink 차단 및 루프백 전용 경계) / 방식: 2-pass`
- **필수 검증 명령 (저장소 루트 기준, 모두 Exit 0)**:
  1. `pnpm lint` (`oxlint`)
  2. `pnpm format:check` (`oxfmt`)
  3. `pnpm typecheck` (`pnpm -r typecheck`)
  4. `pnpm --filter @csspicker/daemon test` (`vitest`, 신규 `next-eval-sourcemap-resolver.test.ts` + `change-pipeline.test.ts` 확장 포함)
  5. `pnpm --filter @csspicker/extension test` (`vitest`, `debug-stack-parser.test.ts` + `resolve-react-target.test.ts` 확장 포함)
- **정합성 검증**: `zAgent-code-tester` Pass 이후 `zAgent-conformance-reviewer` 상시 2-pass(1차 순방향 대조 → 2차 반증 전용) 수행 후 `PASS` 또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES` 확보.
- **인계 완료 기준**: `INT-20261204-014558`이 X-14 `test.fail` 제거 후 `pnpm test:e2e:core`에서 `next-webpack` 실통과를 확인할 수 있도록 구현·테스트 증거를 `result.md`에 기록한다.

## 5. 리스크 · 파급
- **보안 경계 회귀 리스크**: 브라우저에서 전달되는 `rawFile`(`webpack-internal://`, `about://React/Server/file://...`)이 파일시스템 탐색 입력으로 사용되므로 `realpathSync` + `isWithinRoot` 누락 시 임의 파일 읽기 취약점이 발생할 수 있다 → `next-eval-sourcemap-resolver.test.ts`에서 `../` 탈출·외부 symlink·비루프백 Origin 차단을 필수 단위 테스트로 고정한다(AC-07).
- **기존 Vite / Next Turbopack 클라이언트 회귀 리스크**: `change-pipeline.ts` 2차 역매핑 추가 시 기존 HTTP 번들 역매핑 및 `pickUserFrame` 클라이언트 우선 규칙이 영향받을 수 있다 → 기존 `change-pipeline.test.ts`·`debug-stack-parser.test.ts` 전수 통과 + 클라이언트/서버 혼합 스택 테스트(E-07)로 방어한다.
- **결정 및 범위 경계(D-01·D-02)**: `e2e/tests/core/driver.resolution.spec.ts:18-26` X-14 `test.fail` 제거는 `INT-20261204-014558` 소유이므로 본 intent에서 직접 수정하지 않는다(폐기 대안: `014558`에서 처리 중으로 간주해 중복 착수 금지). 프로덕션 `next start`는 React가 `_debugStack`·`_debugInfo`를 제거하므로 범위 밖이다.
- **제약 준수**: `packages/shared` 스키마 변경 0건, 신규 외부 의존성 0건(`THIRD_PARTY_NOTICES.md` 변경 불필요), UTF-8 No BOM·순수 LF 유지.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: next-eval-sourcemap-resolver 구현 (daemon)"] --> S2["Step 2: change-pipeline 2차 역매핑 연계 및 server DI"]
  S2 --> S3["Step 3: Extension pickUserFrame RSC 서버 폴백 보완"]
  S3 --> S4["Step 4: 014556/spec.md §6.6.2 표 동기화"]
  S4 --> T["Step 5a: zAgent-code-tester (lint/format/typecheck/daemon+extension test)"]
  T -->|Fail| S1
  T -->|Pass| R1["Step 5b: zAgent-conformance-reviewer 1-pass (순방향)"]
  R1 --> R2["Step 5c: zAgent-conformance-reviewer 2-pass (반증 전용)"]
  R2 -->|FAIL| S1
  R2 -->|PASS| H["완료 보고 및 INT-20261204-014558 X-14 test.fail 제거 인계"]
```
