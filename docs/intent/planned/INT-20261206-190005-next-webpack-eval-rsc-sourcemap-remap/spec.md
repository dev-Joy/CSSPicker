# Spec: Next Webpack 인라인 eval 소스맵 자동 역매핑 및 RSC 서버 원본 라인 좌표 역매핑
- Intent: [INT-20261206-190005](intent.md) | Status: planned | 작성일: 2026-12-06
- Intent updated_at: 2026-12-06T19:48:28+09:00

## 1. 개요
- **원 요구·출처**: `[IDEA-20261206-184012]` Next Webpack 인라인 eval 소스맵 자동 역매핑 및 RSC 서버 원본 라인 좌표 역매핑 지원(`INT-20261204-120552` F-1 잔여 후속 범위) — 출처: `docs/intent/_ideas/INBOX.md` (`docs/intent/done/` 검증 2026-12-06, 승격 2026-12-06).
- **문제 배경**:
  - Next.js dev(Webpack, Next 15.5.29 / 16.5.0) 환경에서 클라이언트 `_debugStack` 프레임이 `webpack-internal:///(app-pages-browser)/./app/widget.tsx:29:95`(M2)·`:28:95`(M6) 형태로 보고되나, 데몬 `reverseMap`(`packages/daemon/src/pipeline/change-pipeline.ts:124-131`)이 `http(s)://` 번들 URL만 수용하고 `SCHEME_FRAME`을 즉시 실패(`sourcemap-unresolved`)로 종료해 자동 역매핑이 수행되지 않는다.
  - RSC 서버 컴포넌트 요소의 `_debugStack`/`_debugInfo` 프레임은 실제 프리픽스 `about://React/Server/`(literal `rsc://` 0건)로 보고되나, Extension `pickUserFrame`(`packages/extension/lib/fiber/debug-stack-parser.ts:64-65`)이 `SERVER_FRAME_URL`을 전면 제외해 순수 RSC 서버 요소에서 `null`을 반환하고, 데몬도 Webpack RSC(`about://React/Server/webpack-internal:///(rsc)/./...`) 및 Turbopack RSC(`about://React/Server/file:///.../.next/server/chunks/ssr/....js`)의 서버 청크 소스맵을 역매핑하지 못한다.
- **목표**: Next.js dev(Webpack·RSC) 프로젝트에서 `webpack-internal://` 인라인 `eval` 소스맵과 RSC 서버 프레임(`about://React/Server/...`)의 원본 소스 파일·라인·컬럼 좌표를 자동 역매핑해 `source: 'debugStack+sourcemap'` 및 `verification.confidence`(`exact`/`anchored`)를 안정적으로 확보하고, 후속 `INT-20261204-014558`의 X-14 `test.fail` 제거·E2E 확인으로 인계한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- **Next Webpack 인라인 `eval` 소스맵 자동 역매핑**:
  - `projectRoot` 하위 `.next/dev/`(Next 16) 및 `.next/`(Next 15)의 클라이언트(`static/chunks/**/*.js`)·서버(`server/**/*.js`) 청크에서 `//# sourceURL=<webpack-internal:///...>`와 쌍을 이루는 인라인 `//# sourceMappingURL=data:...` 블록을 추출·디코드(`^[A-Za-z0-9+/]+={0,2}`)하여 `@jridgewell/trace-mapping`(`TraceMap`/`FlattenMap`)으로 원본 좌표를 역매핑한다.
  - `change-pipeline.ts`에서 `projectRoot` 확정 이후 단계에 로컬 `.next` 소스맵 역매핑을 연계하고, `target.location`뿐 아니라 `componentChain` 각 노드(`resolveChainNode`)에도 동일 역매핑을 적용한다.
- **RSC 서버 원본 라인 좌표 역매핑 (`about://React/Server/...`)**:
  - Extension `pickUserFrame`에서 클라이언트 사용자 프레임이 없을 때 RSC 서버 사용자 프레임으로 폴백하고, `fromDebugInfo`·`fromStack`이 서버 프레임의 원시 URL(`rawFile`)과 좌표를 보존하도록 보완한다.
  - 데몬에서 Webpack RSC(`about://React/Server/webpack-internal:///(rsc)/./...`)와 Turbopack RSC(`about://React/Server/file:///.../.next/.../server/...js`)의 유효 변환 좌표가 존재할 때 `.next` 서버 청크의 인라인/외부 소스맵으로 원본 좌표를 역매핑한다.
  - 유효 변환 좌표가 없거나(예: `?4`/`?5`/`?6` 불명 토큰만 존재) 맵 조회에 실패한 경우 좌표를 추측·조작하지 않고 기존 경로 폴백 + `sourcemap-unresolved` 경고를 유지한다(`mapped` 표기 금지).
- **계약 문서 동기화**: `packages/shared` 스키마 변경 없이 내부 구현으로 수용하며, `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`(§6.6.2 좌표 획득 전략 표)의 Next Webpack·RSC 행을 실제 구현 계약에 맞게 갱신한다.
- **단위·통합 테스트**: `packages/daemon` 및 `packages/extension` 단위 테스트에 Next 15(`.next/`)/Next 16(`.next/dev/`) eval 블록, Webpack RSC, Turbopack RSC, 보안 경계(루프백·경로 탈출·symlink·크기/스캔 상한) 케이스를 추가한다.

### Out-of-scope
- **`INT-20261204-014558` 소유 E2E 수정(D-02)**: `e2e/tests/core/driver.resolution.spec.ts:18-26`의 `next-webpack` X-14 `test.fail` 및 annotation 제거와 최종 E2E 실행 확인은 `INT-20261204-014558` 소유이며 본 intent에서는 수정하지 않고 구현 완료 후 인계한다.
- **프로덕션 빌드(`next start`) 역매핑**: React가 프로덕션 빌드에서 `_debugStack`·`_debugInfo`를 제거하므로 역매핑 불가(`unmapped`) 전제를 유지한다(`INT-20261204-120552/result.md:33-34`, `014556/spec.md` §6.6.2 적용 범위).
- **`packages/shared` 공개 스키마 브레이킹/추가 변경**: 기존 `SourceLocationSchema`·`SourceResolutionSchema`·`WarningCodeSchema`를 그대로 사용한다.
- **신규 외부 npm 의존성 도입**: 이미 설치된 `@jridgewell/trace-mapping: ^0.3.31`을 재사용한다(`THIRD_PARTY_NOTICES.md` 변경 0건).

## 3. 영향 시스템 · 모듈 · 데이터
### 3.1 코드베이스 영향 모듈 (실존 `경로:라인`)
| 패키지 | 파일 (`경로:라인`) | 현재 동작 | 변경 내용 |
| :--- | :--- | :--- | :--- |
| `packages/daemon` | `packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.ts` (신규) | 없음 | `.next/dev/`·`.next/` 하위 청크에서 `webpack-internal://` 인라인 eval 맵 및 Turbopack RSC 서버 청크 맵 추출·역매핑·캐싱·보안 검증 |
| `packages/daemon` | `packages/daemon/src/sourcemap/sourcemap-resolver.ts:48, 51-62, 65-71, 74-91, 120-260` | `http(s)` 루프백 단일 번들 마지막 `sourceMappingURL`만 지원, `decodeDataUrl`(:86 base64 절단) 보유 | `MAX_TEXT_BYTES`·`decodeDataUrl`·`TraceMap`/`FlattenMap` 유틸 재사용(필요 시 `SourceMapResolver` 인터페이스에 선택적 로컬 `.next` 해석 메서드 확장 또는 별도 resolver 주입) |
| `packages/daemon` | `packages/daemon/src/pipeline/change-pipeline.ts:107, 115-148, 154-166, 348-431, 433-458` | `reverseMap`(:120-131)이 `projectRoot` 이전에 실행되어 `SCHEME_FRAME`을 즉시 `failed: true` 처리, `debugInfo` 스킴 프레임 미처리 | `projectRoot` 확정 후(`:374` 직후) 로컬 `.next` 역매핑 2차 패스 수행(`local === true` 한정), `debugInfo` 스킴 프레임 역매핑 허용, `resolveChainNode`(:433-458) 동일 적용 |
| `packages/daemon` | `packages/daemon/src/path/bundler-path-normalizer.ts:12, 17, 23, 25, 68-141` | `about://React/Server/`·`webpack-internal:///` 제거, `.next/`는 `null` 반환(:121, :137-139) | 기존 `.next/` 차단 불변 규칙 유지(원본 소스 후보 `null`), Turbopack RSC `file:///.../.next/...` 경로에서 `projectRoot` 힌트 추출 헬퍼만 분리 제공(선택) |
| `packages/daemon` | `packages/daemon/src/server.ts:196-207` | `createChangePipeline`에 `sourceMap`·`rootResolver`·`fs`·`runtime`·`anchor` 주입 | 로컬 `.next` 소스맵 리졸버 의존성 연결 |
| `packages/extension` | `packages/extension/lib/fiber/debug-stack-parser.ts:32-58, 61, 64-65` | `pickUserFrame`이 `!SERVER_FRAME_URL.test(frame.url)`로 서버 프레임 전면 제외 | 클라이언트 사용자 프레임 우선 탐색 → 없을 때 `SERVER_FRAME_URL` 래퍼 제거 후 `!isLibraryPath`인 RSC 서버 사용자 프레임 폴백 |
| `packages/extension` | `packages/extension/lib/fiber/resolve-react-target.ts:62-73, 75-93, 96-97` | `fromDebugInfo`가 `source: 'debugInfo'`로 반환, `isUserLocation`(:99-100)이 원시 URL 검사 | RSC 서버 프레임(`about://React/Server/...`)의 라이브러리 판정 시 래퍼 제거 후 검사, `rawFile` 원문 보존 |
| `docs/intent/done` | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.6.2 | §6.6.2 좌표 획득 전략 표(Next Webpack·RSC 서버 행)에 Next Webpack 자동 역매핑 보류·RSC 미지원 명시 | §6.6.2 표 2개 행을 본 spec의 자동 역매핑 및 미매핑 시 폴백 규약으로 동기화 |

### 3.2 테스트 및 참조 자산
- 데몬 테스트: `packages/daemon/src/sourcemap/sourcemap-resolver.test.ts`, `packages/daemon/src/pipeline/change-pipeline.test.ts:184-232`, `packages/daemon/src/path/bundler-path-normalizer.test.ts:14-48, 82-90`, `packages/daemon/src/testing/sourcemap-server.ts:1-89`
- 익스텐션 테스트: `packages/extension/lib/fiber/debug-stack-parser.test.ts:71-114`, `packages/extension/lib/fiber/resolve-react-target.test.ts`
- 실측 Fixture 참조: `examples/next16-react19-antd5/src/app/page.tsx:1-24` (RSC `HomePage`), `examples/next16-react19-antd5/src/app/plan-card.tsx:1-17` (`'use client'` `PlanCard`), `.next/dev/static/chunks/app/page.js:5094-5101`, `.next/dev/server/app/page.js:120-127`
- 연관 E2E(수정 대상 아님, 인계 대상): `e2e/tests/core/driver.resolution.spec.ts:17-62` (`:18-26` X-14 `test.fail`, `:43-61` 단언)
- 공통 자산 카탈로그: `docs/code-asset-index/COMPONENTS.md:48-55, 143-148`

## 4. 기능 요구사항 (FR-n)
- **FR-01 (Next Webpack 인라인 `eval` 소스맵 추출 및 역매핑)**:
  - 데몬은 `webpack-internal:///(<ns>)/./<path>` 형식의 프레임(예: `webpack-internal:///(app-pages-browser)/./src/app/plan-card.tsx:28:95`)에 대해 확정된 `projectRoot` 하위 `.next/dev/`(Next 16 우선) 및 `.next/`(Next 15 폴백) 청크 파일에서 `//# sourceURL=<정규화된 webpack-internal URL>`을 찾아 동일 `eval(...)` 블록 직전의 `//# sourceMappingURL=data:...` 페이로드를 `decodeDataUrl`(`^[A-Za-z0-9+/]+={0,2}`)로 디코드하고, `@jridgewell/trace-mapping`(`TraceMap`/`FlattenMap`)의 `originalPositionFor(map, { line, column: column - 1 })`로 1-based 원본 `(source, line, column)`을 반환해야 한다.
  - 네임스페이스별 탐색 우선순위를 적용한다: `(rsc)`·`(ssr)`·`(action-browser)` 등 서버 네임스페이스는 `server/` 우선 → `static/chunks/` 폴백, `(app-pages-browser)`·`(pages-browser)` 등 클라이언트 네임스페이스는 `static/chunks/` 우선 → `server/` 폴백.
- **FR-02 (파이프라인 `projectRoot` 연계 2차 역매핑 및 `componentChain` 적용)**:
  - `change-pipeline.ts`는 1차 HTTP `reverseMap`이 스킴 프레임(`webpack-internal://`, `about://React/Server/`, `rsc://React/Server/`)을 해석하지 못한 경우, `normalizeLocationPath`로 얻은 상대/절대 경로 힌트와 `origin`으로 `projectRoot`를 확정한 뒤(`local === true`인 루프백 요청에 한해) 로컬 `.next` 역매핑을 수행해야 한다.
  - 역매핑 성공 시 `location`을 `{ file: mapped.source, line: mapped.line, column: mapped.column, source: 'debugStack+sourcemap', rawFile }`로 갱신하고 `sourcemap-unresolved` 경고를 제거(또는 미발행)하며, 후속 후보 해석(`resolveCandidates`)·앵커 검증(`anchor`)·정의 위치 탐색(`attachDefinitionLocation`)이 역매핑된 원본 좌표 기준으로 동작해야 한다.
  - `resolveChainNode`(`change-pipeline.ts:433-458`)도 동일한 로컬 `.next` 역매핑을 수행해야 한다.
- **FR-03 (Extension RSC 서버 사용자 프레임 폴백 보존)**:
  - `pickUserFrame`(`packages/extension/lib/fiber/debug-stack-parser.ts:64-65`)은 기존과 동일하게 클라이언트 사용자 프레임(`!SERVER_FRAME_URL && !isLibraryPath`)을 최우선 선택하되, 클라이언트 사용자 프레임이 0건일 때 `SERVER_FRAME_URL` 래퍼(`about://React/Server/`·`rsc://React/Server/`)를 벗긴 내부 경로가 `!isLibraryPath`인 첫 RSC 서버 사용자 프레임을 반환해야 한다.
  - `fromStack`·`fromDebugInfo`(`packages/extension/lib/fiber/resolve-react-target.ts:62-93`)는 서버 프레임의 원시 URL을 `rawFile`에 보존하고, `isUserLocation`이 서버 래퍼 내부 경로를 기준으로 라이브러리 여부를 정확히 판정해야 한다.
- **FR-04 (Webpack RSC 서버 원본 라인 좌표 역매핑)**:
  - `about://React/Server/webpack-internal:///(rsc)/./<path>` 프레임이 유효한 변환 좌표(`line >= 1, column >= 1`, 쿼리 토큰 `?4` 제외)를 포함하는 경우, 데몬은 `about://React/Server/` 래퍼와 쿼리/해시를 제거한 `webpack-internal:///(rsc)/./<path>`를 키로 `.next/dev/server` 또는 `.next/server` 청크의 인라인 `eval` 소스맵을 조회해 원본 `(file, line, column)`을 `source: 'debugStack+sourcemap'`으로 역매핑해야 한다.
  - `location.source === 'debugInfo'`이더라도 `rawFile`이 `SCHEME_FRAME`이면 동일하게 역매핑 대상에 포함해야 한다.
- **FR-05 (Turbopack RSC 서버 청크 소스맵 역매핑)**:
  - `about://React/Server/file:///.../.next/.../server/...js` 프레임이 유효한 변환 좌표를 포함하는 경우, 데몬은 해당 서버 청크 파일이 `projectRoot` 내부 `.next/` 하위에 실존하는지 검증한 뒤 청크 내 `//# sourceMappingURL=`(인라인 `data:` 또는 동일 `.next/` 내부 외부 `.js.map`)을 로드해 `FlattenMap`/`TraceMap`으로 원본 소스 좌표를 역매핑해야 한다.
  - 역매핑 결과가 `.next/` 외부의 프로젝트 원본 소스일 때만 `source: 'debugStack+sourcemap'`으로 채택하고, 여전히 `.next/` 내부이거나 맵 부재/미매핑이면 `014556/spec.md` §6.6.2 8단계 번들 산출물 차단 규칙에 따라 번들 산출물을 원본 후보에서 제외(`null`)하고 `sourcemap-unresolved` 경고를 유지해야 한다.
- **FR-06 (좌표 미확보 RSC 프레임의 안전한 폴백 — `mapped` 표기 금지)**:
  - RSC 서버 프레임에 변환 라인/컬럼 없이 불명 토큰(`?4`/`?5`/`?6`)만 있거나 소스맵 역매핑이 실패한 경우, 데몬은 임의 라인을 추측하거나 `source: 'debugStack+sourcemap'`으로 표기하지 않고 `sourcemap-unresolved` 경고를 유지한 채 기존 경로 정규화 폴백(Webpack RSC는 `project-relative` 경로, Turbopack RSC `.next/`는 `null`)으로 안전하게 종결해야 한다.
- **FR-07 (계약 문서 §6.6.2 동기화)**:
  - `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.6.2의 좌표 획득 전략 표에서 Next Webpack과 RSC 서버 행을 본 명세의 자동 역매핑 및 미매핑 시 폴백 규약과 일치하도록 갱신한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (보안 — 루프백 전용 및 경로 탈출·symlink 차단)**:
  - 비루프백 Origin(`local === false`)에서는 HTTP 소스맵뿐 아니라 로컬 `.next` 파일시스템 탐색도 절대 수행하지 않는다(E-07 불변).
  - 로컬 `.next` 디렉터리·청크 `.js`·외부 `.js.map` 경로는 모두 `realpathSync` + `isWithinRoot`로 `projectRoot` 및 `<projectRoot>/.next` 내부임을 검증하며, `..` 세그먼트·외부 symlink·임의 파일 경로 접근을 전면 차단한다.
  - `parseLoopbackUrl`·`redirect: 'error'` 등 기존 SSRF 가드(`sourcemap-resolver.ts:51-62, 135`)를 회귀시키지 않는다.
- **NFR-02 (성능 및 리소스 상한)**:
  - 단일 청크/맵 파일 크기 상한은 기존 `MAX_TEXT_BYTES = 50 * 1024 * 1024`(50MB, `sourcemap-resolver.ts:48`)를 준수한다.
  - 디렉터리 탐색은 폭주 방지를 위해 스캔 파일 수 상한(기본 `200`개) 및 누적 읽기 바이트 상한(기본 `100MB`)을 적용하며, `static/chunks`·`server` 하위의 `.js` 파일만 대상으로 한다(`node_modules`·미디어 자산 제외).
  - 추출·파싱된 `TraceMap`/`FlattenMap` 및 `(chunkRealPath, mtimeMs, sourceUrl)` 매핑은 캐시(성공 TTL `60_000ms`, 실패 TTL `5_000ms`, 최대 `200` 엔트리, 기존 `sourcemap-resolver.ts:126-129` 정책과 정합)하여 동일 세션 반복 클릭 시 청크 재스캔을 회피한다.
- **NFR-03 (호환성 · 의존성 · 인코딩)**:
  - Next.js 15.5.29(`.next/`)와 Next.js 16.5.0(`.next/dev/`) 디렉터리 레이아웃 및 macOS/Linux/Windows 경로 구분자를 모두 지원한다.
  - 신규 외부 의존성을 도입하지 않는다(`@jridgewell/trace-mapping: ^0.3.31` 재사용).
  - 모든 수정·신규 파일은 UTF-8 (No BOM)·순수 LF·2-space 들여쓰기(`AGENTS.md §2`) 및 TS 제약(`erasableSyntaxOnly`, `verbatimModuleSyntax`, NodeNext `.js` 확장자, named export — `AGENTS.md §4.3~4.4`)을 준수한다.
- **NFR-04 (환경·재현 전제)**:
  - `intent.md` `- 환경·재현:` 기준 원본 intent에는 재현 명령이 미기록이나, 코드 근거 실측 환경은 Next 16.5.0 + React 19.3.1(`examples/next16-react19-antd5`) 및 검증 명령 `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/extension test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`를 사용한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 공유 스키마 (`packages/shared`) — [확정: 변경 없음]
- `SourceResolutionSchema`(`packages/shared/src/schemas/source-location.ts:7-12`): `'debugSource' | 'debugStack+sourcemap' | 'debugInfo' | 'unresolved'` 그대로 유지.
- `SourceLocationSchema`(`packages/shared/src/schemas/source-location.ts:14-20`): `{ file, line, column, source, rawFile? }` 그대로 유지.
- `WarningCodeSchema`(`packages/shared/src/schemas/codes.ts:3-25`): `'sourcemap-unresolved'` 그대로 유지.

### 6.2 내부 모듈 인터페이스 — [확정]
```ts
// packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.ts (신규, named export)
export type NextLocalSourceMapResolver = {
  /**
   * `webpack-internal://...` 또는 `about://React/Server/...` 원시 URL의
   * 변환 좌표(1-based line, column)를 projectRoot/.next(.next/dev) 로컬 소스맵으로 역매핑한다.
   * 보안 경계 위반·맵 미발견·좌표 미매핑 시 null.
   */
  resolve(
    rawUrl: string,
    line: number,
    column: number,
    projectRoot: string,
  ): Promise<ResolvedSourcePosition | null>;
};

export type NextLocalSourceMapResolverOptions = {
  readonly fs?: NextEvalFs; // 테스트 DI용 (realpathSync, statSync, readdirSync, readFileSync)
  readonly now?: () => number;
  readonly successTtlMs?: number; // 기본 60_000
  readonly failureTtlMs?: number; // 기본 5_000
  readonly maxEntries?: number; // 기본 200
  readonly maxScanFiles?: number; // 기본 200
  readonly maxScanBytes?: number; // 기본 100 * 1024 * 1024
};

export const createNextLocalSourceMapResolver = (
  options?: NextLocalSourceMapResolverOptions,
): NextLocalSourceMapResolver;
```
- `ChangePipelineDeps['resolution']`(`packages/daemon/src/pipeline/change-pipeline.ts`)에 선택적 `nextLocalSourceMap?: NextLocalSourceMapResolver` 필드를 추가하고 `packages/daemon/src/server.ts:196-207`에서 기본 인스턴스를 주입한다(미주입 시 로컬 `.next` 역매핑 생략 — 기존 단위 테스트 하위 호환).
- **eval 블록 추출 규약**:
  - 청크 텍스트 내 `//# sourceURL=<target>`(또는 JS 문자열 리터럴 내부 `\\n//# sourceURL=<target>`) 위치를 찾고, 직전 `eval(` 경계~해당 `sourceURL` 구간에서 마지막 `//# sourceMappingURL=(data:[^\s'"\\*]+)`을 추출한 뒤 `decodeDataUrl`로 디코드한다.
  - `target` 비교 시 쿼리/해시(`?4` 등)를 제거하고, `about://React/Server/` 래퍼가 있으면 제거한 `webpack-internal://...` 문자열과 일치시킨다.

## 7. 예외 · 엣지 케이스
- **E-01 (Webpack eval 이스케이프 후행 문자)**: base64 페이로드 뒤에 `\n`, `\\n`, `")` 등 webpack eval 이스케이프가 붙어도 `decodeDataUrl`(`sourcemap-resolver.ts:86`)의 `^[A-Za-z0-9+/]+={0,2}` 절단으로 정상 디코드한다. 손상된 base64/JSON은 `null` 반환(예외 전파 금지).
- **E-02 (다중 eval 블록 청크)**: 단일 청크에 190~211개 eval 블록이 공존할 때(`spike-report.md:56, 60`) 타 모듈의 `sourceMappingURL`을 잘못 매칭하지 않도록 반드시 대상 `//# sourceURL=<target>`과 같은 `eval` 블록 직전의 `sourceMappingURL`만 추출한다.
- **E-03 (RSC `?4`·`?5`·`?6` 쿼리 토큰)**: 쿼리 토큰은 라인 번호가 아니므로 절대 라인으로 파싱하지 않는다(`014556/spec.md` §6.6.2 1단계 Query/Hash 제거). 프레임에 유효한 `:line:column`이 없으면 역매핑을 건너뛰고 `sourcemap-unresolved` + 경로 폴백만 유지한다.
- **E-04 (Next 15 `.next/` vs Next 16 `.next/dev/` 공존/단독)**: `.next/dev/`가 존재하면 우선 탐색하고, 없거나 해당 모듈을 찾지 못하면 `.next/`로 폴백한다. `.next` 자체가 없으면 즉시 `null` 반환(에러 없음).
- **E-05 (Turbopack RSC `.next` 서버 청크 경로 탈출 / symlink)**: `about://React/Server/file:///etc/passwd` 또는 `.next/server/../../outside.js` 또는 `projectRoot` 밖을 가리키는 symlink는 `realpathSync` + `isWithinRoot`에서 차단해 `null` 반환한다. 외부 `.js.map` 참조 역시 동일 `.next/` 내부 실존 파일만 허용한다(`http://` 비루프백·`../` 차단).
- **E-06 (비루프백 Origin)**: `local === false`이면 로컬 `.next` 스캔을 전혀 실행하지 않고 `sourcemap-unresolved` 유지.
- **E-07 (클라이언트 + 서버 프레임 혼합 스택)**: 클라이언트 컴포넌트가 RSC 자식으로 렌더링되어 스택에 클라이언트 프레임과 `about://React/Server/` 프레임이 함께 있을 때, `pickUserFrame`은 반드시 클라이언트 사용자 프레임을 우선 선택해 기존 동작을 깨뜨리지 않는다.
- **E-08 (HMR 재빌드 후 청크 갱신)**: 파일 `mtimeMs`가 변경되면 캐시 키 불일치로 새 청크를 재로드해 stale 라인 좌표를 방지한다.
- **E-09 (대형 청크 / 대량 파일)**: 단일 파일 `> 50MB` 건너뜀, 스캔 파일 수 `> 200` 또는 누적 바이트 `> 100MB` 초과 시 탐색 중단 후 `null` 반환(데몬 응답 지연 방지).
- **E-10 (프로덕션 `next start`)**: `_debugStack`·`_debugInfo` 부재로 입력 좌표가 없으므로 기존 `unmapped` 동작을 유지한다.

## 8. 수용 기준 (AC-n)
- **AC-01**: Next 16(`.next/dev/static/chunks/**/*.js`) 및 Next 15(`.next/static/chunks/**/*.js`) 형식의 다중 `eval(...)` 청크(≥2개 모듈 포함)에 대해 `webpack-internal:///(app-pages-browser)/./src/app/plan-card.tsx:<genLine>:<genCol>`을 `createChangePipeline`에 입력하면, `reactTarget.location.source === 'debugStack+sourcemap'`, `file === 'src/app/plan-card.tsx'`, 원본 `line`/`column`이 복원되고 `verification.confidence`가 `'exact'` 또는 `'anchored'`이며 `sourcemap-unresolved` 경고가 없어야 한다.
- **AC-02**: `componentChain` 내 사용자 컴포넌트 노드 중 `location`이 `webpack-internal://` 또는 `about://React/Server/`인 노드도 동일하게 원본 파일·라인·컬럼과 `source: 'debugStack+sourcemap'`으로 역매핑되어야 한다.
- **AC-03**: 순수 RSC 서버 요소의 스택(클라이언트 사용자 프레임 0건, `about://React/Server/webpack-internal:///(rsc)/./src/app/page.tsx:...` 포함)에서 `pickUserFrame`이 해당 RSC 서버 사용자 프레임을 반환하고, 클라이언트 프레임이 함께 있는 스택에서는 기존대로 클라이언트 프레임을 우선 반환해야 한다.
- **AC-04**: Webpack RSC 프레임(`about://React/Server/webpack-internal:///(rsc)/./src/app/page.tsx:<genLine>:<genCol>`) 입력 시 `.next/dev/server/`(또는 `.next/server/`) 인라인 eval 맵에서 원본 라인 좌표가 역매핑되어 `source: 'debugStack+sourcemap'` 및 `file === 'src/app/page.tsx'`가 반환되어야 한다.
- **AC-05**: Turbopack RSC 프레임(`about://React/Server/file:///<projectRoot>/.next/dev/server/chunks/ssr/<chunk>.js:<genLine>:<genCol>`) 입력 시 해당 서버 청크의 인라인 또는 외부 `.js.map`(`sections` index map 포함)으로 원본 소스 파일·라인·컬럼이 `source: 'debugStack+sourcemap'`으로 역매핑되고, 맵이 없거나 미매핑이면 `.next/` 경로가 원본 후보로 누출되지 않고(`resolvedFile` 미확정) `sourcemap-unresolved` 경고가 유지되어야 한다.
- **AC-06**: `?4` 토큰만 존재하고 유효 변환 좌표가 없거나 맵 조회가 실패한 RSC 프레임은 `source !== 'debugStack+sourcemap'`(`mapped` 표기 금지)과 `sourcemap-unresolved` 경고를 유지해야 한다.
- **AC-07 (보안)**: 비루프백 Origin(`local === false`), `projectRoot` 외부 경로(`../`·절대경로), `.next` 외부 symlink 청크/맵에 대해 로컬 파일 읽기가 차단되고 `null`/`sourcemap-unresolved`로 안전 종결되어야 한다.
- **AC-08 (정적·테스트 회귀 0건)**: `pnpm --filter @csspicker/daemon test`, `pnpm --filter @csspicker/extension test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`가 모두 Exit 0으로 통과해야 한다.

## 9. 가정과 리스크
### 가정
- Next.js dev(Webpack)는 `eval-source-map`으로 각 모듈을 `eval("...\n//# sourceMappingURL=data:...\n//# sourceURL=webpack-internal:///...\n")` 형태로 출력한다(`examples/next16-react19-antd5/.next/dev/` 실측 확인).
- `INT-20261204-014558`이 본 intent 구현 완료 후 `e2e/tests/core/driver.resolution.spec.ts:18-26`의 X-14 `test.fail` 제거 및 실 E2E 확인을 담당한다(D-02).

### 결정 반영 및 리스크
- **D-01 반영**: INBOX `IDEA-20261206-184012` 1건 = 1 intent로 승격(폐기 대안: 없음).
- **D-02 반영**: Next Webpack 인라인 eval 소스맵 자동 역매핑 수정 소유를 본 intent로 확정하고 RSC 서버 원본 라인 역매핑과 함께 범위로 포함, `INT-20261204-014558`은 해소 후 `test.fail` 제거·E2E 확인만 소유(폐기 대안: `014558`에서 처리 중으로 간주해 중복 착수 금지).
- **리스크 1 (`.next` 청크 스캔 지연)**: 대형 Next 프로젝트에서 `.next/dev/static/chunks` 파일 수가 많을 수 있음 → 완화: 네임스페이스별 디렉터리 우선순위, `mtimeMs` 기반 캐시, 스캔 파일 수(200)·바이트(100MB) 상한 적용.
- **리스크 2 (React 19 Flight RSC 스택 좌표 부재 변형)**: 일부 RSC 프레임이 `:line:col` 없이 `?4` 토큰만 전달할 수 있음 → 완화: FR-06·E-03에 따라 좌표를 추측하지 않고 `sourcemap-unresolved` + 경로 폴백으로 안전 종결.
- **리스크 3 (Turbopack RSC `projectRoot` 미확정 시점)**: `normalizeBundlerPath`가 `.next/`에 대해 `null`을 반환하므로 `origin` 기반 `rootResolver`가 실패할 수 있음 → 완화: `file:///.../.next/...` 경로에서 `/.next/` 이전 접두를 `absolutePathHints`로만 전달해 `rootResolver`가 `projectRoot`를 식별하도록 하되, `normalizeBundlerPath` 자체의 `.next/` → `null` 불변 규칙(`014556/spec.md` §6.6.2 8단계 번들 산출물 차단)은 유지.

### 인계 충실성 대조표 (11범주 — `z_skill_intent_create` 맥락 인벤토리)
| 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (`intent.md`) | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제` (`intent.md`) | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` (`intent.md`) | §4·§8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` (`intent.md`) + `- 참조:` (`intent.md`) | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`intent.md`) | §5·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`·`- D-02:` (`intent.md`) | §9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (`intent.md`) | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-02: … 폐기 대안` (`intent.md`) | §6·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (`intent.md`, 해당 사항 없음 — 코드 근거 실측 환경 보강) | §5·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문` (`intent.md`, 없음) · `## 제약` (`intent.md`) | §9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (`intent.md`) | §1·§9(모의 독해) | §3·§6 | 통과 |

- **새 세션 모의 독해 판정**: 통과 — `spec.md`와 `plan.md`만으로 대상 모듈(`경로:라인`), `next-eval-sourcemap-resolver` 인터페이스, 파이프라인 실행 순서, 보안 경계(루프백·`projectRoot`/`.next` containment), 수용 기준(AC-01~08), 검증 명령 및 `INT-20261204-014558` 인계 경계가 모두 자족적으로 복원되어 추가 대화 없이 구현 착수 가능.

## 10. 미해결 질문 (Open questions)
- 없음
