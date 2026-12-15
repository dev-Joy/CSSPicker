# Spec: 개발 서버 빌드 타임 data-source 속성 주입 Vite 플러그인 및 1순위 소스 매핑 연동
- Intent: [INT-20261215-140845](intent.md) | Status: done | 작성일: 2026-12-15
- Intent updated_at: 2026-12-15T14:19:51+09:00

## 1. 개요
- **배경 및 문제**: 현재 CSSPicker는 브라우저에서 선택한 요소의 소스 위치를 런타임 React Fiber(`_debugSource`/`_debugStack`/`_debugInfo`)와 번들/Next.js Source Map 역매핑(`packages/extension/lib/fiber/resolve-react-target.ts:20-80`, `packages/daemon/src/sourcemap/sourcemap-resolver.ts:1-60`)에 의존한다. 이로 인해 React 19+ Source Map 역산 오차, Fragment/HOC 래핑 오차, 비-React 프레임워크(Vue/Svelte/일반 HTML) 정확한 라인 매핑 한계가 발생한다.
- **원 요구 요약**: 브라우저에서 개발 중인 F-E DOM 선택·스타일 편집·드래그 이동 변경사항을 로컬 브릿지 경유로 코딩 에이전트에 전달하고 `data-source` 빌드 플러그인·Headless CLI 실행·`<script src>`/`npx` 원커맨드 배포까지 확장하려는 요구 중, 미구현 4개 영역의 그룹 2/4(Zero-Config 사용성 최우선)를 독립 구현한다(출처: 대화 요청, 공통 — `INT-20261215-140844`).
- **목표**: 개발 서버 전용(`apply: 'serve'`, `enforce: 'pre'`) Vite 플러그인 패키지(`@csspicker/vite-plugin`)를 신설해 원본 `.tsx`/`.jsx` 파일을 수정하지 않고 메모리 변환 단계에서 JSX 여는 태그(Fragment 제외)에 `data-source="<relPath>:<line>:<column>"` 속성을 자동 주입한다. 확장 프로그램 인스펙터는 `el.closest('[data-source]')`를 1순위로 해석하고 미존재·부정형 시 기존 React Fiber/Source Map 경로로 폴백하며, 데몬 파이프라인은 기존 경로 방어·앵커 검증과 무결하게 연동한다.
- **인계 지시 반영**: `@babel/parser`·`@babel/traverse`·`magic-string` 도입 시 `THIRD_PARTY_NOTICES.md` 고지와 `scripts/verify-invariants.mjs` 및 `relPath` path traversal 방어 연동을 본 명세와 실행 계획에 명시한다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**:
  1. 신규 워크스페이스 패키지 `packages/vite-plugin`(`@csspicker/vite-plugin`): Vite 개발 서버 전용(`apply: 'serve'`, `enforce: 'pre'`) JSX `data-source="<relPath>:<line>:<column>"` 메모리 변환 플러그인 및 단위/통합 테스트.
  2. `@csspicker/shared` 계약 확장: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.1 선행 갱신 후 `SourceResolutionSchema`에 `'dataSource'` 추가.
  3. `@csspicker/extension` 1순위 소스 매핑 연동: `resolveReactTarget`의 `el.closest('[data-source]')` 최우선 조회·검증·기존 Fiber 폴백 및 `run-pick.ts`·`install.ts` 일관성 유지.
  4. `@csspicker/daemon` 파이프라인 연동 확인 및 회귀 테스트: `source: 'dataSource'`의 불필요한 SourceMap 역매핑 스킵, `normalizeBundlerPath`·`hasParentSegment`·`isProtected`·`isWithinRoot`·`resolveCandidates` 경로 방어 및 앵커/격리 모듈 호환성 검증.
  5. 모노레포 거버넌스 동기화: `THIRD_PARTY_NOTICES.md` 제3자 라이선스 고지 추가, `.oxlintrc.json` 패키지 override 추가, `scripts/verify-invariants.mjs` 스캔 대상 디렉터리 등록.
- **Out-of-scope**:
  - Babel/SWC 단독 플러그인, Vue(`.vue`)/Svelte(`.svelte`)/Angular 등 비-React 프레임워크 변환(1차 범위는 Vite + React `.tsx`/`.jsx`로 확정됨, `intent.md ## 미해결 질문`).
  - Dev Server 자동 래핑(`npx` Zero-Config 원커맨드 실행) — 그룹 4(`INT-20261215-140847`) 범위.
  - DOM 드래그 이동·Headless CLI 실행 등 다른 미구현 그룹(`INT-20261215-140844`, `INT-20261215-140846`) 범위.
  - 기존 완료 기반(Chrome Extension MV3, React 16~19 Fiber + Source Map 역매핑, Local Bridge Daemon `127.0.0.1` 포트 `19520~19529`, MCP stdio 서버 도구 5종, 스타일 편집 UI)의 재구현.

## 3. 영향 시스템 · 모듈 · 데이터
| 패키지 / 영역 | 파일 경로 (`경로:라인`) | 역할 및 변경 내용 |
| :--- | :--- | :--- |
| 신규 패키지 (`@csspicker/vite-plugin`) | `packages/vite-plugin/package.json`, `tsconfig.json`, `src/index.ts`, `src/transform-jsx.ts`, `src/*.test.ts` (신규) | Vite 플러그인 팩토리(`apply: 'serve'`, `enforce: 'pre'`), `@babel/parser`·`@babel/traverse`·`magic-string` 기반 JSX `data-source` 주입 및 `relPath` 방어 |
| 공유 계약 문서 | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.1 | `AGENTS.md §4.2` 규약에 따라 `SourceResolution` enum에 `'dataSource'` 선행 반영 |
| `@csspicker/shared` | `packages/shared/src/schemas/source-location.ts:7-26` | `SourceResolutionSchema`에 `'dataSource'` 추가 (`zod` 외 런타임 의존성 금지 유지) |
| `@csspicker/shared` | `packages/shared/src/schemas/react-target.test.ts:47-52` | `SourceResolutionSchema.options` 5종 검증으로 테스트 갱신 |
| `@csspicker/shared` (재사용) | `packages/shared/src/normalize/source-location-format.ts:13-35` | 기존 `formatSourceLocation`·`parseSourceLocation` 재사용 (신규 중복 구현 금지) |
| `@csspicker/extension` | `packages/extension/lib/fiber/resolve-react-target.ts:20-80,174-242` | `el.closest('[data-source]')` 1순위 조회·파싱·경로 방어 추가, 미존재/부정형 시 기존 `_debugSource` → `_debugStack` → `_debugInfo` → `unresolved` 폴백 |
| `@csspicker/extension` | `packages/extension/entrypoints/main-world.content.ts:21-36`, `packages/extension/lib/pick/run-pick.ts:72-91,106-155` | `resolveReactTarget` 반환값(`source: 'dataSource'`)의 `ReactTargetSchema.safeParse` 통과 및 `fiberKey === 'unknown'` 시 `collectDocumentTarget` 연동 검증 |
| `@csspicker/extension` | `packages/extension/lib/main-world/install.ts:223-224` | `EDIT_CONTEXT_REQUEST`의 `resolveReactTarget(element)` 호출 및 `fiberFound` 판정 일관성 확인 |
| `@csspicker/daemon` | `packages/daemon/src/pipeline/change-pipeline.ts:46-50,97-98,140,191,228-274,419-423,454-528` | `source: 'dataSource'` 유입 시 `reverseMap`/`remapLocal` 스킵 및 `normalizeLocationPath`·`hasParentSegment`·`judgeProtection`·`isWithinRoot` 다층 방어 통합 검증 |
| `@csspicker/daemon` (참조·검증) | `packages/daemon/src/sourcemap/sourcemap-resolver.ts:1-60,138-272` | 폴백 경로(`debugStack+sourcemap`) 회귀 없음 확인 |
| `@csspicker/daemon` (참조·검증) | `packages/daemon/src/path/bundler-path-normalizer.ts:37-61,71-149`, `packages/daemon/src/path/path-candidates.ts:92-113,198-214,222-252`, `packages/daemon/src/path/path-relative.ts:15-16` | 기존 경로 정규화·traversal 방어·POSIX 상대경로 유틸 연동 확인 |
| `@csspicker/daemon` (참조·검증) | `packages/daemon/src/anchor/code-anchor-verifier.ts:945`, `packages/daemon/src/anchor/definition-location-resolver.ts:169`, `packages/daemon/src/isolation/workspace-isolation-filter.ts:452` | `location.source === 'dataSource'` 전달 시 `sourceTag` 기록 및 `unresolved` 가드 정상 통과 확인 |
| 루트 거버넌스 | `THIRD_PARTY_NOTICES.md:1-57`, `.oxlintrc.json`, `scripts/verify-invariants.mjs:10-22,63-70`, `pnpm-workspace.yaml:1-3` | 제3자 라이선스 고지, `packages/vite-plugin/src/**/*.ts` 린트 override, 불변량 스캔 디렉터리 추가 |

## 4. 기능 요구사항 (FR-n)
- **FR-01 (개발 서버 전용 Vite 플러그인 제공)**: `packages/vite-plugin`(`@csspicker/vite-plugin`)은 named export `csspickerDataSourcePlugin(options?)`를 제공하며, 반환 Vite `Plugin` 객체는 `apply: 'serve'`와 `enforce: 'pre'`를 고정 선언한다. 프로덕션 빌드(`vite build`)에서는 변환이 전혀 실행되지 않으며 원본 소스 파일은 디스크에서 수정되지 않는다.
- **FR-02 (메모리 JSX AST 변환 및 속성 주입)**: 플러그인은 `configResolved(config)`에서 `config.root`를 저장하고(`process.cwd()` 호출 금지), `transform(code, id)`에서 쿼리 스트링(`?.*`)을 제거한 경로가 `.tsx` 또는 `.jsx`이고 기본 제외 대상(`node_modules`)이 아닌 경우 `@babel/parser`(`sourceType: 'module'`, `plugins: ['jsx', 'typescript']`)와 `@babel/traverse`로 AST를 순회해 `JSXOpeningElement`에 `data-source="<relPath>:<line>:<column>"` 속성을 `magic-string`으로 주입하고 `{ code, map }`(`hires: true`)을 반환한다. `line`과 `column`은 1-based 정수(`loc.start.line`, `loc.start.column + 1`)로 기록한다.
- **FR-03 (비-DOM 태그 및 기존 속성 제외)**: `Fragment`, `React.Fragment`, `<>`(`JSXFragment`)처럼 실제 DOM 노드를 생성하지 않는 태그에는 `data-source`를 주입하지 않는다. 또한 대상 JSX 여는 태그에 이미 `data-source` 속성이 선언되어 있으면 기존 속성을 보존하고 중복 주입하지 않는다.
- **FR-04 (플러그인 측 `relPath` 정규화 및 Path Traversal 방어)**: `relPath`는 `path.relative(root, cleanId)` 결과를 POSIX `/` 구분자로 정규화한다. `relPath`가 빈 문자열이거나, `path.isAbsolute(relPath)`가 참이거나, `..` 상위 세그먼트를 포함하거나(`\u0000` 포함) 프로젝트 루트 외부로 해석되면 해당 모듈의 속성 주입을 즉시 스킵하고 `null`을 반환한다.
- **FR-05 (`@csspicker/shared` `SourceResolutionSchema` 확장)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.1을 먼저 갱신한 뒤, `packages/shared/src/schemas/source-location.ts:7-26`의 `SourceResolutionSchema`에 `'dataSource'`를 추가한다(`z.enum(['dataSource', 'debugSource', 'debugStack+sourcemap', 'debugInfo', 'unresolved'])`). `packages/shared/src/schemas/react-target.test.ts:47-52`도 5종 열거형으로 갱신한다.
- **FR-06 (Extension 1순위 `data-source` 조회 및 Fiber 폴백)**: `packages/extension/lib/fiber/resolve-react-target.ts:20-80,174-242`의 `resolveReactTarget`은 최우선으로 `element.closest('[data-source]')`를 조회해 `getAttribute('data-source')` 값을 `@csspicker/shared`의 `parseSourceLocation`으로 파싱한다. 파싱 결과가 유효(`file` 비어있지 않음, `line >= 1`, `column >= 0`, `\u0000`·`..` 상위 세그먼트·절대 경로 미포함)하면 `location = { file, line, column, source: 'dataSource' }`를 채택한다. `data-source`가 없거나 부정형이면 기존 우선순위(`_debugSource` → `_debugStack` → `_debugInfo` → `unresolved`)로 무손실 폴백한다.
- **FR-07 (Extension Pick·EditContext 메타데이터 병행 및 경고 일관성)**: `resolveReactTarget`이 `data-source`로 `location`을 확정한 경우에도 React Fiber가 존재하면 기존과 동일하게 `componentName`·`ownerChain`·`fiberKey`를 보강한다. 비-Fiber 요소(예: 일반 HTML 또는 Fiber 미탐지 DOM)에서 `data-source`만으로 `location`이 확정된 경우 `location.source === 'dataSource'`를 유지하고 `packages/extension/lib/pick/run-pick.ts:72-91,106-155`의 `ReactTargetSchema.safeParse`를 통과해야 한다. `packages/extension/lib/main-world/install.ts:223-224`의 `fiberFound` 판정(`!warnings.some((w) => w.code === 'react-fiber-not-found')`)과 충돌하지 않도록 `data-source` 단독 성공 시의 경고 처리 규칙을 명시적으로 검증한다.
- **FR-08 (Daemon 파이프라인 연동 및 다층 경로 방어 검증)**: `packages/daemon/src/pipeline/change-pipeline.ts:140,191,228-274,419-423,454-528`에서 `location.source === 'dataSource'`가 전달되면 `reverseMap`·`remapLocal`이 불필요하게 호출되지 않고(non-unresolved 스킵 경로 유지), `normalizeLocationPath` → `hasParentSegment` → `judgeProtection` → `isWithinRoot` 다층 방어가 그대로 적용되어 프로젝트 루트 외부 경로는 `reason: 'path-outside-project-root'`로 차단된다. 후속 모듈(`code-anchor-verifier.ts:945`, `definition-location-resolver.ts:169`, `workspace-isolation-filter.ts:452`)에서도 `'dataSource'`가 정상 처리된다.
- **FR-09 (모노레포 거버넌스·라이선스·불변량 반영)**: `THIRD_PARTY_NOTICES.md`에 `@babel/parser`, `@babel/traverse`, `@types/babel__traverse`, `magic-string`의 라이선스 고지를 추가한다. `.oxlintrc.json`에 `packages/vite-plugin/src/**/*.ts` 제한 규칙을 추가하고, `scripts/verify-invariants.mjs`의 `CWD_SCAN_DIRS`(`:10-16`), `DUP_SCAN_DIRS`(`:17-22`), `INNER_HTML_SCAN_DIRS`(`:63-70`)에 `packages/vite-plugin/src`를 등록한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (아키텍처·의존성 불변 규약)**:
  - `packages/shared`는 `zod` 외 런타임 의존성을 두지 않는다(`AGENTS.md §4.1`).
  - `packages/extension`은 Node 내장 모듈을 import하지 않는다(`AGENTS.md §4.1`).
  - `packages/vite-plugin`은 모노레포 규칙(`NodeNext` ESM, 상대 경로 `.js` 확장자, `import type`, `erasableSyntaxOnly`, named export 기본)과 `tsconfig.base.json:1-13`(`target: "es2023"`, `strict: true`, `verbatimModuleSyntax: true`, `erasableSyntaxOnly: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noFallthroughCasesInSwitch: true`, `moduleDetection: "force"`)을 준수한다.
- **NFR-02 (개발 환경 성능 및 무해성)**:
  - 변환 대상이 아닌 파일(`.css`, `.json`, `.svg`, `node_modules/**`, `.ts` 비-JSX 등)은 AST 파싱 전 확장자/필터에서 즉시 `null`을 반환한다.
  - 파싱 오류가 있는 편집 중 파일(불완전 JSX 문법)은 플러그인이 예외를 던져 Vite 개발 서버 전체를 크래시시키지 않고 안전하게 `null`을 반환해 Vite 기본 에러 오버레이에 위임한다.
- **NFR-03 (보안 — 경로 탐색 방어 및 비밀 비노출)**:
  - 플러그인·확장·데몬 3계층 모두에서 `relPath`의 상위 경로 탐색(`..`), 절대 경로(`/...`, `C:\...`), NUL 바이트(`\u0000`)를 차단한다.
  - 플러그인 내부에서 `process.cwd()`를 사용하지 않는다(`scripts/verify-invariants.mjs` 준수).
  - 데몬 `127.0.0.1` 포트 `19520~19529` 고정 바인딩 및 `~/.csspicker/runtime.json` `0600` 권한 등 기존 보안 불변 규칙을 훼손하지 않는다.
- **NFR-04 (인코딩·포맷·런타임 호환)**:
  - 모든 파일은 UTF-8(No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 유지한다.
  - 모노레포 기준 런타임(`node >=22.12`, `pnpm@10.26.1`, `typescript: "^6.0.3"`, `vitest: "^5.1.2"`, `oxlint: "^1.96.0"`, `oxfmt: "^0.81.0"`, `@types/node: "^22.20.7"`)에서 전체 검증(`pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`)이 통과해야 한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 `@csspicker/vite-plugin` 공개 API (확정)
```ts
// packages/vite-plugin/src/index.ts
import type { Plugin } from 'vite';

export interface CsspickerDataSourceOptions {
  /** 주입할 HTML 속성명 (기본값: 'data-source') */
  attributeName?: string;
  /** 변환 제외 경로 패턴 (기본값: [/node_modules/]) */
  exclude?: readonly (string | RegExp)[];
  /** 추가 허용 확장자 (기본값: ['.tsx', '.jsx']) */
  extensions?: readonly string[];
}

export function csspickerDataSourcePlugin(
  options?: CsspickerDataSourceOptions,
): Plugin;
```
- 반환 `Plugin` 필수 속성: `name: 'csspicker:data-source'`, `apply: 'serve'`, `enforce: 'pre'`.
- `configResolved(config)`: `root = config.root` 저장.
- `transform(code, id)`: 변환 시 `{ code: string; map: SourceMap }` 반환, 비대상·스킵·파싱 실패 시 `null` 반환.

### 6.2 `data-source` 속성 포맷 (확정)
- 형식: `data-source="<relPath>:<line>:<column>"`
  - `<relPath>`: Vite `config.root` 기준 POSIX `/` 상대 경로(선행 `./`·`/` 없음, `..` 세그먼트 금지, `\u0000` 금지). 예: `src/components/Button.tsx`.
  - `<line>`: 1-based 정수(`>= 1`).
  - `<column>`: 1-based 정수(`>= 1`, `@babel/parser`의 `loc.start.column + 1`).
- 파싱: `@csspicker/shared`의 기존 `parseSourceLocation`(`packages/shared/src/normalize/source-location-format.ts:13-35`)을 재사용하며, Extension 측에서 `relPath` 안전성 검증(`isSafeRelativePath`)을 추가로 통과해야 채택한다.

### 6.3 `@csspicker/shared` `SourceResolutionSchema` 변경 (확정)
- 선행 갱신 대상: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.1 (`AGENTS.md §4.2`).
- 스키마 변경 (`packages/shared/src/schemas/source-location.ts:7-26`):
```ts
export const SourceResolutionSchema = z.enum([
  'dataSource',
  'debugSource',
  'debugStack+sourcemap',
  'debugInfo',
  'unresolved',
]);
```
- `SourceLocationSchema` 필드 구조(`{ file, line, column, source, rawFile? }`)는 기존과 동일하게 유지한다(브레이킹 체인지 없음).

### 6.4 Extension 해석 우선순위 계약 (확정)
- `packages/extension/lib/fiber/resolve-react-target.ts:20-80,174-242` 우선순위:
  1. `element.closest('[data-source]')` → `parseSourceLocation` + 안전성 검증 통과 시 `source: 'dataSource'`
  2. React Fiber `_debugSource` → `source: 'debugSource'`
  3. React Fiber `_debugStack` → `source: 'debugStack+sourcemap'`
  4. React Fiber `_debugInfo` → `source: 'debugInfo'`
  5. 미해석 → `UNRESOLVED_LOCATION` (`source: 'unresolved'`)
- `data-source`가 채택된 경우에도 `resolveReactTarget`은 Fiber 탐색을 수행해 `componentName`·`ownerChain`·`fiberKey`가 있으면 함께 채우고, Fiber가 없을 때는 `location`을 `dataSource`로 유지한 채 `fiberKey: 'unknown'`으로 반환한다.

## 7. 예외 · 엣지 케이스
| 시나리오 | 기대 동작 |
| :--- | :--- |
| `vite build` 프로덕션 빌드 실행 | `apply: 'serve'`로 인해 플러그인 미적용, 번들 결과에 `data-source` 0건 |
| `<>...</>`, `<Fragment>...</Fragment>`, `<React.Fragment>...</React.Fragment>` | 실제 DOM 노드가 없는 태그이므로 `data-source` 미주입 |
| 네임스페이스/멤버 표현식 Fragment(예: `import * as React from 'react'` 후 `<React.Fragment>`) | `JSXMemberExpression`의 `property.name === 'Fragment'` 및 `JSXIdentifier`의 `name === 'Fragment'` 모두 제외 |
| 커스텀 React 컴포넌트 태그(`<MyButton />`) vs 내장 DOM 태그(`<button />`) | JSX 여는 태그 중 Fragment 계열 제외 후 내장 소문자 HTML/SVG 태그(`^[a-z]`)에 주입해 커스텀 컴포넌트의 비-전달 prop 오염·React 경고 방지(컴포넌트 내부 실제 DOM 요소에 `data-source`가 정확히 기록됨) |
| 이미 `data-source="..."`가 선언된 JSX 태그 | 기존 속성 유지, 중복 속성 미주입 |
| 쿼리 파라미터가 붙은 Vite 모듈 ID(`src/App.tsx?t=123456`, `?v=...`) | `?` 이후 쿼리를 제거한 경로로 `.tsx`/`.jsx` 판별 및 `relPath` 계산 |
| 프로젝트 루트 외부 파일(`/etc/passwd`, `../outside/Foo.tsx`, symlink 탈출) | `path.relative(root, cleanId)`가 `..` 또는 절대 경로로 나오므로 플러그인에서 주입 스킵(`null` 반환) |
| 편집 중인 문법 오류 `.tsx`/`.jsx` 파일 | `@babel/parser` 예외를 catch해 `null` 반환(Vite 개발 서버 크래시 방지) |
| DOM에 악의적/오염된 `data-source` 값(`../../etc/passwd:1:1`, `/abs/path.tsx:1:1`, `foo\0bar.tsx:1:1`, `not-a-location`, `src/App.tsx:0:0`) | Extension 측 파싱·검증 실패 → `data-source` 무시하고 기존 React Fiber 경로로 안전 폴백 |
| 자식 요소(예: `<span>`)에 `data-source`가 없고 부모(`<button data-source="src/App.tsx:12:5">`)에만 존재 | `element.closest('[data-source]')`가 가장 가까운 조상의 `data-source`를 채택 |
| `data-source`가 존재하지만 React Fiber가 없는 요소(예: 일반 HTML 또는 커스텀 렌더 루트) | `location.source === 'dataSource'` 반환, `run-pick.ts`에서 `ReactTargetSchema` 통과 및 `collectDocumentTarget` 정상 동작 |
| 데몬에 조작된 `location = { file: '../secret.ts', line: 1, column: 1, source: 'dataSource' }` 전달 | `change-pipeline.ts:491-509`의 `hasParentSegment`/`judgeProtection`/`isWithinRoot`가 차단해 `reason: 'path-outside-project-root'` 반환 |
| Windows 역슬래시 경로(`src\App.tsx`) | 플러그인이 `/`로 정규화(`src/App.tsx`), 데몬 `normalizeBundlerPath`와 일관 유지 |

## 8. 수용 기준 (AC-n)
- **AC-01 (플러그인 메타·빌드 비동작)**: `csspickerDataSourcePlugin()` 반환 객체가 `apply === 'serve'`, `enforce === 'pre'`를 만족하고, Vite 프로덕션 빌드 테스트에서 출력 번들에 `data-source`가 주입되지 않으며 원본 `.tsx`/`.jsx` 파일의 해시/mtime이 변경되지 않는다.
- **AC-02 (JSX 주입 정확성)**: `.tsx`/`.jsx` 입력을 `transform(code, id)`에 통과시키면 내장 JSX 여는 태그에 `data-source="<relPath>:<line>:<column>"`이 정확한 1-based 행·열로 주입되고 유효한 SourceMap이 반환되며, `node_modules`·비-JSX 파일·쿼리 파라미터 ID가 규격대로 처리된다.
- **AC-03 (제외 규칙)**: `<>`, `<Fragment>`, `<React.Fragment>`, 커스텀 컴포넌트 태그, 기존 `data-source` 보유 태그에는 중복·오주입이 0건이다.
- **AC-04 (플러그인 경로 방어)**: 프로젝트 루트 외부 경로(`../outside.tsx`, 절대 경로 등)와 문법 오류 입력에서 플러그인이 예외 없이 `null`을 반환한다.
- **AC-05 (공유 스키마 동기화)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.1.1과 `packages/shared/src/schemas/source-location.ts`의 `SourceResolutionSchema`가 `'dataSource'`를 포함해 일치하고, `packages/shared/package.json`의 런타임 의존성이 `zod`만으로 유지된다.
- **AC-06 (Extension 1순위 조회 및 폴백)**: `resolveReactTarget` 단위 테스트에서 ① `data-source` 직접 보유 요소 ② 조상 `data-source` 보유 요소 ③ `data-source` + Fiber 동시 존재(위치=`dataSource`, 컴포넌트명/ownerChain 유지) ④ `data-source` 미존재 시 기존 Fiber(`_debugSource`/`_debugStack`/`_debugInfo`) 폴백 ⑤ 오염된 `data-source`(`../`, 절대경로, `\u0000`, 부정형) 시 Fiber 폴백 ⑥ 비-Fiber 요소 + `data-source` 단독 성공 및 `run-pick`/`install` 호환이 모두 통과한다.
- **AC-07 (Daemon 파이프라인 연동 및 방어)**: `change-pipeline` 단위 테스트에서 `location.source === 'dataSource'`가 `reverseMap`/`remapLocal`을 호출하지 않고 정상 해석되며, `../`·보호 경로·루트 이탈 경로가 `path-outside-project-root`로 차단되고 기존 `debugStack+sourcemap` 폴백 테스트가 회귀 없이 통과한다.
- **AC-08 (거버넌스·불변량·라이선스)**: `THIRD_PARTY_NOTICES.md`에 `@babel/parser`·`@babel/traverse`·`@types/babel__traverse`·`magic-string`이 등재되고, `.oxlintrc.json`과 `scripts/verify-invariants.mjs`에 `packages/vite-plugin/src`가 반영되어 `pnpm lint` (`oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`)와 `pnpm format:check`가 Exit 0으로 통과한다.
- **AC-09 (모노레포 전체 검증)**: `pnpm typecheck`, `pnpm test`, `pnpm build`가 전체 워크스페이스에서 Exit 0으로 통과한다.

## 9. 가정과 리스크
- **가정**:
  - `D-01`: 기존 CSSPicker 기반(Chrome Extension MV3, React 16~19 Fiber + Source Map 역매핑, Local Bridge Daemon `127.0.0.1` 포트 `19520~19529`, MCP stdio 서버 도구 5종, 스타일 편집 UI)은 이미 완료되어 있으므로 재구현하지 않는다(폐기 대안: 기존 기능 포함 단일 초대형 intent 작성 또는 `<script src>` 단일 항목만 우선 등록).
  - `D-02`: 그룹 2/4(빌드 타임 `data-source` Vite 플러그인 및 1순위 소스 매핑)는 독립 결과·단독 완료·영향 경계 분리·선후 의존 없음·AC 독립 검증 가능성을 기준으로 분리되었다(폐기 대안: DOM 이동 또는 `npx` 래퍼와 단일 intent로 묶음).
  - 1차 플러그인 지원 범위는 `intent.md ## 미해결 질문` 확정 답변(2026-12-15)에 따라 Vite + React(`.tsx`/`.jsx`)로 한정한다.
  - `@babel/traverse`의 ESM default export interop 차이(`traverse.default ?? traverse`)가 Node 22 ESM 환경에서 발생할 수 있으므로 구현 시 안전하게 정규화한다.
- **리스크 및 완화**:
  - **R-01 (`@babel/traverse` ESM/CJS interop 및 타입 제약)**: `tsconfig.base.json`의 `verbatimModuleSyntax`·`NodeNext` 환경에서 `@babel/traverse` import가 런타임/타입 불일치를 일으킬 수 있음 → 단위 테스트로 Node 22 ESM 실실행 검증 및 타입 가드 래퍼 적용.
  - **R-02 (커스텀 컴포넌트 vs 내장 DOM 태그 주입 범위)**: 커스텀 컴포넌트에 `data-source`를 주입하면 비-전달 prop 경고나 prop spreading 덮어쓰기가 발생함 → 내장 소문자 DOM 태그(`^[a-z]`)만 주입하고 Fragment 계열 제외로 DOM 노드 1:1 정확성 보장.
  - **R-03 (`packages/shared` 스키마 변경 파급)**: `SourceResolutionSchema`에 `'dataSource'` 추가 시 기존 exhaustiveness 테스트(`react-target.test.ts:47-52`)나 switch 분기 영향 가능 → `AGENTS.md §4.7`에 따라 전체 `pnpm typecheck`·`pnpm test`·`pnpm build` 실행으로 회귀 차단.
  - **R-04 (`install.ts:224` `fiberFound` 판정 결합)**: `EDIT_CONTEXT_REQUEST`가 `react-fiber-not-found` 경고 유무로 `fiberFound`를 판정하므로, 비-Fiber + `data-source` 성공 케이스에서 기존 호출부 동작이 깨지지 않도록 `install.ts` 및 테스트를 함께 점검한다.

### 인계 충실성 대조표 (11범주)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제 (Problem)` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과 (Proposed outcome)` | §4·§8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약 (Constraints)` | §5·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`, `- D-02:` | §9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:`, `- 관련 intent:` | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:`·`- D-02:` 폐기 대안, `data-source` 표기 | §6·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(확정 완료)·`## 제약` | §9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9(모의 독해) | §3·§6 | 통과 |

- 모의 독해 판정: 통과 — 새 세션이 본 `spec.md`와 `plan.md`만으로 `@csspicker/vite-plugin` 신설, `@csspicker/shared` 계약 확장, `@csspicker/extension` 1순위 조회/폴백, `@csspicker/daemon` 방어 검증, `THIRD_PARTY_NOTICES.md`·`verify-invariants.mjs`·`.oxlintrc.json` 반영까지 추가 탐색 없이 즉시 구현 및 검증 가능하다.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
