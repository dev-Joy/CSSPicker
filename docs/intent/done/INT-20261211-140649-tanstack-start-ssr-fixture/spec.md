# Spec: TanStack Start SSR fixture 및 좌표 역매핑 검증
- Intent: [INT-20261211-140649](intent.md) | Status: active | 작성일: 2026-12-11
- Intent updated_at: 2026-12-11T15:37:26+09:00

## 1. 개요
- 현행 E2E 하네스는 `examples/` 실앱 Fixture **4종**을 고정 목록으로 검증한다. TanStack Start(SSR) 앱은 저장소에 존재하지 않으므로(코드·의존성·`examples/` 0건), CSSPicker의 React 좌표 역매핑이 TanStack Start SSR 렌더에서도 원본 소스 파일로 복원되는지 검증된 적이 없다.
- 본 명세는 ① `examples/` 하위에 TanStack Start SSR Fixture 1종을 독립 설치 구조로 신설하고, ② fixture 등록·설치·필수 산출물 검사·Playwright project 4개 지점에 5번째 Fixture로 배선하며, ③ 대상 요소 클릭 → `reactTarget.location`의 `file`이 **원본 소스 파일과 파일 단위로 일치**하는지 E2E로 판정한다.
- 정답 비교 기준은 intent 미해결 질문 답변(2026-12-11)에 따라 **호환 최신 버전·파일 단위**다. 즉 AC는 파일 일치까지를 요구하고, 매핑된 `line`/`column`은 **필수 판정 대상이 아니라 실측 기록 대상**으로 둔다.
- Next 16 RSC 역매핑(`INT-20261206-190005`)은 이미 완료된 별개 결과이며 본 명세는 이를 재수행·대체하지 않는다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 신규 Fixture `examples/tanstack-start-react19-vite8`(잠정명, §6.1) 스캐폴딩: `package.json`·`pnpm-lock.yaml`·`node_modules` 독립 보유, 루트 워크스페이스 미포함, `pnpm install --ignore-workspace` 설치.
- Fixture UI 계약(§6.3) 충족: SSR 렌더 + hydration 마커 + `구독하기` 버튼 + Tailwind 기반 스타일 시스템. 기존 코어 스펙(`fixture-smoke.spec.ts`·`driver.resolution.spec.ts`)이 **수정 없이** 재사용되도록 하는 것이 목적이다.
- 하네스 배선 4지점: `FixtureName` 유니언·`FIXTURES` 등록, `global-setup.ts` `REQUIRED_FIXTURES`, `install-fixtures.mjs` `targets`, `playwright.config.ts` project.
- 파일 단위 역매핑 판정용 신규 스펙 1건과 그 project `testMatch` 등록.
- `docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md`의 "4종" 고정 문구를 5종으로 갱신(문구 한정, 요구 의미 변경 없음).
- **조건부**: 실측에서 TanStack Start 프레임이 기존 역매핑 경로(`change-pipeline.ts:126-127` `LOCAL_REMAP_FRAME`)에 매치되지 않을 때만, 필요 최소 범위의 로컬 리졸버 확장.

### Out-of-scope
- Next 16 RSC 검증 재수행 및 그 결과(`INT-20261206-190005`) 변경.
- TanStack Start 이외 프레임워크 Fixture 추가, 기존 4종 Fixture의 구조·버전 변경.
- fixture와 무관한 CSSPicker 기능(extension UI·MCP 도구·큐·3D) 변경.
- `z_skill_csspicker` 문서의 지원 fixture 목록 갱신: 대상 파일이 **zAgentSet 저장소**(`~/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/references/edit-rules.md:26`)이므로 본 저장소 브랜치에서 수정하지 않고 후속 후보로만 남긴다(§9 R-06).
- `playwright.core.config.ts`의 `CORE_PROJECTS`에 신규 project 추가(코어 실행 시간 예산 보호, §5 NFR-01).

## 3. 영향 시스템 · 모듈 · 데이터
> 아래 `경로:줄번호`는 2026-12-11 구현 시점 실측 기준이다.
### 3.1 Fixture 등록·기동 (E2E 하네스)
- `e2e/fixtures/fixture-registry.ts:4-9` — `FixtureName` 유니언 4종 고정. 신규 이름 추가 지점.
- `e2e/fixtures/fixture-registry.ts:13-21` — `FixtureEntry` 타입(`dir`·`cwd`·`program`·`args`·`readyTimeoutMs`).
- `e2e/fixtures/fixture-registry.ts:23-40` — 기동은 `package.json` dev 스크립트가 아니라 **바이너리 직접 실행**(`node_modules/vite/bin/vite.js`, `node_modules/next/dist/bin/next`)이며 `--host 127.0.0.1`·`--port`·`--strictPort`를 인자로 받는다.
- `e2e/fixtures/fixture-registry.ts:42-78` — `FIXTURES` 등록. readyTimeout은 Vite 45s(`:48,62,69,76`), Next 120s(`:55`). monorepo는 cwd가 `examples/monorepo-pnpm-app/apps/web`(`:73`).
- `e2e/fixtures/fixture-registry.ts:80` — `fixtureRoot(name)`가 `examples/<dir>` 절대경로를 만든다.
- `e2e/fixtures/fixture-server.ts:27-29` — 기본 데몬 포트(`DEFAULT_PORT`) 사용 금지 가드.
- `e2e/fixtures/fixture-server.ts:31-48` — `spawnManaged`로 프로세스 기동, `BROWSER: 'none'`·선택적 격리 `HOME` 주입.
- `e2e/fixtures/fixture-server.ts:51-54` — `waitForHttp`로 `readyTimeoutMs`까지 HTTP 2xx 폴링(고정 sleep 없음).
- `e2e/fixtures/ports.ts:3,25-33` — 데몬 포트 창 19520~19529 회피 동적 할당(19520 금지 가드).
- `e2e/fixtures/ports.ts:43-70` — `waitForHttp`(100ms 간격 폴링, 마지막 오류 메시지 포함 타임아웃).

### 3.2 필수 산출물·설치·project 필터
- `e2e/global-setup.ts:7-13` — 제품 산출물 `REQUIRED` 목록.
- `e2e/global-setup.ts:15-24` — `REQUIRED_FIXTURES` 4종 고정 목록 각각의 `package.json`·`pnpm-lock.yaml`·`node_modules` 존재 검사(`setup: 'pnpm e2e:setup'` 안내).
- `e2e/global-setup.ts:70` — `[...REQUIRED, ...REQUIRED_FIXTURES]` 순회 접근 검사.
- `e2e/scripts/install-fixtures.mjs:13-19` — `targets` 4종 고정. 단일 앱은 `install --ignore-workspace`, monorepo는 일반 `install`.
- `e2e/scripts/install-fixtures.mjs:21-26` — `package.json` 부재 시 exit 1.
- `e2e/playwright.config.ts:14-26` — `testDir: './tests'`, `fullyParallel: false`, `workers: 1`, `timeout: 120_000`, `globalSetup: './global-setup.ts'`. **`baseURL`·`webServer` 없음**(서버는 fixture별 in-process 기동).
- `e2e/playwright.config.ts:27-81` — projects는 `use.fixtureName`/`nextMode`/`pairingMode` + `testMatch` 배열 방식(`shadcn` `:28-38`, `next-turbopack` `:39-44`, `next-webpack` `:45-50`, `mui` `:59-63`, `monorepo` `:64-68`, `tanstack-start` `:69-73`, `ui-shadcn` `:74-79`).
- `e2e/playwright.core.config.ts:4-10` — `CORE_PROJECTS` 5개(`shadcn`·`next-turbopack`·`next-webpack`·`isolation`·`path-normalization`)만 코어 실행.

### 3.3 역매핑 경로 (조건부 확장 대상)
- `packages/daemon/src/pipeline/change-pipeline.ts:135-168` — 1차 원격 소스맵 역매핑(`reverseMap`): `source === 'unresolved'` + http(s) 번들 URL일 때 `deps.sourceMap.resolve(bundleUrl, line, column)`, 성공 시 `source: 'debugStack+sourcemap'`.
- `packages/daemon/src/pipeline/change-pipeline.ts:122-127` — `SCHEME_FRAME`(`webpack-internal|webpack|about|rsc|turbopack`)과 `LOCAL_REMAP_FRAME`(`webpack-internal://`, `about|rsc://React/Server/`, `file://.../.next/`만 허용).
- `packages/daemon/src/pipeline/change-pipeline.ts:180-222` — 2차 로컬 `.next` 역매핑(`remapLocal`): `source`가 `unresolved|debugInfo`이고 raw가 `LOCAL_REMAP_FRAME`에 매치할 때만 리졸버 호출, 진입 조건 미충족·실패는 경고 대상.
- `packages/daemon/src/pipeline/change-pipeline.ts:466` — 노드 파이프라인에서 `remapLocal` 호출(1차 `reverseMap` 직후).
- `packages/daemon/src/pipeline/change-pipeline.ts:542` — 컴포넌트 체인 노드별 `remapLocal` 호출.
- `packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.ts:19-24` — 보안 경계 주석: 모든 디렉터리·청크·맵은 realpath + `isWithinRoot`로 projectRoot·`.next` 내부만 허용, 실패는 null.
- `packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.ts:30-36` — `NextLocalSourceMapResolver.resolve(rawUrl, line, column, projectRoot, budget?)` 시그니처(1-based line, column).
- `packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.ts:66-70` — 스캔 상한 `DEFAULT_MAX_SCAN_FILES = 200`·`DEFAULT_MAX_SCAN_BYTES = 100 * 1024 * 1024`·`DEFAULT_MAX_SCAN_ENTRIES = 5_000`·`MAX_SCAN_DEPTH = 8`.
- `packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.ts:197-198` — TTL 성공 60s·실패 5s(`:52,54` 기본값 주석).
- `packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.ts:216` — 캐시 `getMap`(삽입순 퇴출·로딩 중 중복 요청 공유).
- `packages/daemon/src/sourcemap/sourcemap-resolver.ts:49,98,120,138` — 맵 텍스트 상한 50MB, 루프백 URL 판별, source 스킴/절대경로 보존, `FlattenMap` 평탄화.
- `packages/daemon/src/server.ts:44-45,67,212` — `createNextLocalSourceMapResolver`·`createSourceMapResolver` import 및 `resolution` DI 주입.

### 3.4 extension 프레임 선택 (조건부 확장 시 회귀 대상)
- `packages/extension/lib/fiber/debug-stack-parser.ts:32,66,70` — 스택 프레임 파싱, RSC 서버 프레임(`about|rsc://React/Server/`) 제외, `pickClientUserFrame`.
- `packages/extension/lib/main-world/source-key.ts:2,29` — `parseStack`/`pickClientUserFrame` 기반 소스 키(`url:line:column`).
- `packages/extension/lib/fiber/resolve-react-target.ts:77` — `unresolved` + `rawFile=번들 URL` 반환(데몬 역매핑 전제).

### 3.5 좌표 계약
- `packages/shared/src/schemas/source-location.ts:7-12` — `SourceResolution` = `debugSource` | `debugStack+sourcemap` | `debugInfo` | `unresolved`.
- `packages/shared/src/schemas/source-location.ts:14-20` — `SourceLocation` = `{file, line(1-based), column(1-based), source, rawFile?}`. `file`은 projectRoot 기준 `/` 구분 상대경로.

### 3.6 기존 검증·문서
- `e2e/tests/core/fixture-smoke.spec.ts:4-11` — `document.documentElement.dataset.fixtureHydrated === 'true'` + `stack.consoleErrors` 0건 단언(AC-01).
- `e2e/tests/core/driver.resolution.spec.ts:13-48` — `formatSourceLocation` 결과 `^.+:\d+:\d+$`, `location.source !== 'unresolved'`, `isAbsolute(location.file) === false`, `isInsideRoot(workspaceRoot, verification.resolvedFile)`, `confidence ∈ {exact, anchored}`, `styleContext.detectedSystem.length > 0`.
- `e2e/tests/core/driver.resolution.spec.ts:14-17` — 대상 버튼: `next16-react19-antd5`는 `업그레이드`, 그 외는 `구독하기`(신규 Fixture가 `구독하기` 계약을 지켜야 하는 직접 근거).
- `e2e/tests/core/driver.pipeline.spec.ts:9-25` — 클릭 → pending → claim → applied 파이프라인 회귀 스펙.
- `e2e/support/ui.ts:103,170,277,291` — 사이드패널 릴레이 대기·native setter·`pickFromSidePanel`·`sendPending` 헬퍼.
- `docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md` §2 In-scope 첫 항목 — "**Fixture 4종 (`examples/`)**" 고정 문구.
- `docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md` §4 FR-01 — "`examples/` 4종은 루트 워크스페이스 … 포함되지 않고 각자 `package.json`·`pnpm-lock.yaml`로 버전을 고정한다". 추가 반복 지점 `:1,:10,:11,:110,:117,:127,:283,:289,:303,:332`.
- `docs/intent/done/INT-20261206-190005-next-webpack-eval-rsc-sourcemap-remap/result.md:5-7,29,30,39` — Next 16 RSC 역매핑 실측(클라이언트 `plan-card.tsx` 13:10·9:10, RSC `page.tsx` 6:6·20:8·21:8·16:8), 브라우저 E2E는 X-14로 `014558` 인계, 게이트 `필수(하드)` ④ 보안 2-pass. 본 명세는 이 결과를 재사용·대체하지 않는다.
- `~/dev-Joy/zAgentSet/src/skills/z_skill_csspicker/references/edit-rules.md:26` — 지원 fixture 3종 + monorepo 언급. TanStack 추가 시 갱신 후보(저장소 외부, §2 Out-of-scope).

### 3.7 명령·환경
- 루트 `package.json:10-24` — `typecheck`, `test`, `test:e2e:core`, `test:e2e`, `typecheck:e2e`, `e2e:install`, `e2e:setup` 스크립트.
- 루트 `package.json:6,7-9` — `packageManager: pnpm@10.26.1`, `engines.node >= 22.12`. 실측 런타임 Node `v22.22.0`.

### 3.8 변경 데이터
- 신규 데이터 스키마·DB 변경 **없음**. 추가되는 것은 ① `examples/` 정적 예제 앱 ② E2E 등록 상수 ③ (조건부) 리졸버 분기이며, `packages/shared` 계약(`SourceLocation`·`SourceResolution`)은 **불변**이다.

## 4. 기능 요구사항 (FR-n)
- **FR-01 (Fixture 독립 스캐폴딩)**: `examples/tanstack-start-react19-vite8`를 신설하고 자체 `package.json`·`pnpm-lock.yaml`을 두며 루트 워크스페이스에 포함하지 않는다. 설치 명령은 `pnpm install --ignore-workspace`, `node_modules`는 커밋하지 않는다.
- **FR-02 (SSR + UI 계약)**: Fixture는 TanStack Start SSR로 초기 HTML을 렌더하고, 클라이언트 hydration 후 `document.documentElement.dataset.fixtureHydrated = 'true'`를 설정하며, 라벨이 정확히 `구독하기`인 버튼 1개를 제공한다. 버튼은 Tailwind 유틸리티로 스타일링되어 `styleContext.detectedSystem`(`tailwind-v4`)·`recommendedEdit`(`jsx-classname`)가 비어 있지 않아야 한다.
- **FR-03 (registry 등록)**: `FixtureName` 유니언에 신규 이름을 추가하고 `FIXTURES`에 `{dir, cwd, program: 'node', args, readyTimeoutMs}` 항목을 등록한다. `args`는 `package.json` 스크립트가 아니라 저장소 내 바이너리(`node_modules/vite/bin/vite.js`) 직접 실행 + `--host 127.0.0.1`·`--port <n>`·`--strictPort` 형태를 유지한다. `readyTimeoutMs`는 실측 콜드 스타트 + 여유로 확정하되 초기값 45_000으로 시작한다.
- **FR-04 (하네스 배선)**: `global-setup.ts` `REQUIRED_FIXTURES`에 `examples/tanstack-start-react19-vite8`, `install-fixtures.mjs` `targets`에 `{ dir: 'examples/tanstack-start-react19-vite8', args: ['install', '--ignore-workspace'] }`을 추가한다. 두 목록의 항목 수는 5로 일치해야 한다.
- **FR-05 (Playwright project)**: `playwright.config.ts` projects에 `name: 'tanstack-start'`, `use: { fixtureName: 'tanstack-start-react19-vite8' }`, `testMatch` = 신규 스펙 + `**/fixture-smoke.spec.ts`를 추가한다. `playwright.core.config.ts` `CORE_PROJECTS`는 변경하지 않는다.
- **FR-06 (파일 단위 역매핑 판정)**: 신규 스펙 `e2e/tests/core/tanstack-resolution.spec.ts`를 추가해 `구독하기` 버튼 클릭 → pending `reactTarget.location`에 대해 (a) `file` 정규화 경로가 `examples/tanstack-start-react19-vite8/src/components/SubscribeButton.tsx`와 **파일 단위 일치**, (b) `source !== 'unresolved'`, (c) `verification.resolvedFile`이 `workspaceRoot` 내부, (d) `confidence ∈ {exact, anchored}`를 단언한다. `line`/`column` 값은 단언하지 않고 `testInfo.annotations`(또는 콘솔 로그)로 **실측 기록**만 남긴다.
- **FR-07 (조건부 로컬 리졸버 최소 확장)**: FR-06 실행 결과 raw 프레임이 `LOCAL_REMAP_FRAME`(`change-pipeline.ts:126-127`)·`SCHEME_FRAME`(`:124`) 어디에도 매치되지 않아 역매핑이 불가능한 경우에만, ① `LOCAL_REMAP_FRAME` 허용 목록에 해당 스킴을 **최소 추가**하거나 ② 기존 `next-eval-sourcemap-resolver`를 TanStack/Vite SSR 청크 형태에 맞게 **일반화**한다. 신규 리졸버 클래스·공통 추상화 계층 신설은 금지하고, 확장 시에도 realpath + `isWithinRoot` + 루프백 전용 + 스캔 예산을 그대로 유지한다.
- **FR-08 (4종 → 5종 문구 동기화)**: `docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md`에서 Fixture 개수를 고정한 문구(`:1,:10,:11,:16,:82,:110,:117,:127,:283,:289,:303,:332`)를 5종으로 갱신하고, 목록에 신규 Fixture를 추가한다. FR/AC 번호·요구 의미·검증 방법은 변경하지 않는다.
- **FR-09 (실측 기록)**: Fixture 기동 명령·실제 포트 할당·콜드 스타트 시간·매핑된 `file:line:column`·`source`·`confidence`를 구현 결과(plan §4 DoD 실측 기록 표, 완료 전이 시 `result.md`)에 기록한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (실행 시간 예산)**: 신규 Fixture는 `playwright.core.config.ts` 코어 실행에 포함하지 않는다. 코어 스위트(`pnpm test:e2e:core`)의 기존 통과 시간을 늘리지 않으며, TanStack project는 `pnpm test:e2e`(전체) 또는 `--project=tanstack-start` 선택 실행으로 검증한다.
- **NFR-02 (보안 경계 불변)**: (조건부) 리졸버 확장 시에도 루프백 요청 한정, `projectRoot` 밖 경로·symlink 탈출 차단, 파일/바이트/엔트리/깊이 스캔 상한(200·100MB·5000·8) 유지. 신규 파일 시스템 접근 경로를 만들지 않는다.
- **NFR-03 (재현성)**: Fixture 의존성은 `pnpm-lock.yaml`으로 고정하고, 버전은 구현 시 lockfile로 확정한다. 작성 시점 레지스트리 값은 "호환 최신 확인 시점" 기록으로만 사용한다(§6.2).
- **NFR-04 (최소 수정)**: 기존 4종 Fixture 파일, `packages/shared` 계약, `playwright.core.config.ts` `CORE_PROJECTS`는 변경하지 않는다. `packages/daemon` 변경은 FR-07 조건 충족 시에만 발생한다.
- **NFR-05 (문서 규약)**: 신규·수정 텍스트 파일은 UTF-8 No BOM·순수 LF·파일 끝 개행을 유지하고 `pnpm format:check`·`pnpm lint` 대상 규약을 따른다.
- **NFR-06 (격리)**: Fixture 서버는 기본 데몬 포트(19520)와 데몬 포트 창(19520~19529)을 사용하지 않는다(`ports.ts:3,25-33`).

## 6. 인터페이스 · 데이터 스키마
### 6.1 [확정] Fixture 명명·경로 (S-02 실측 2026-12-11)
| 항목 | 값 | 상태 |
| :--- | :--- | :--- |
| FixtureName | `tanstack-start-react19-vite8` | 확정(lockfile Vite `8.4.2`·React `19.3.1` — `vite8`/`react19` 접미 일치) |
| 디렉터리 | `examples/tanstack-start-react19-vite8` | 확정 |
| cwd | `examples/tanstack-start-react19-vite8`(모노레포 아님) | 확정 |
| 기동 | `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port <n> --strictPort` | 확정(실측: 포트 4331 수동 기동, 콜드 스타트 1.85s) |
| readyTimeoutMs | 45_000 | 확정(실측 1.85s 대비 충분한 여유) |

### 6.2 [기록] 작성 시점 레지스트리 확인값 (2026-12-11)
| 패키지 | 확인 버전 | 용도 |
| :--- | :--- | :--- |
| `@tanstack/react-start` | 1.170.1 | "호환 최신 확인 시점" 기록 |
| `@tanstack/react-router` | 1.171.0 | 동일 |
| `vite` | 8.4.2 | 동일 |
| `react` | 19.3.1 | 동일 |
- 위 값은 **채택 확정값이 아니다**. 실제 채택 버전은 구현 시 `examples/tanstack-start-react19-vite8/pnpm-lock.yaml`로 확정하고, 이름의 `vite8`/`react19` 접미가 lockfile 메이저와 일치하는지 확인한다(불일치 시 §7 E-06).

### 6.3 [확정] Fixture UI 계약 (기존 스펙 재사용 전제)
| 계약 | 값 | 소비자 |
| :--- | :--- | :--- |
| hydration 마커 | `document.documentElement.dataset.fixtureHydrated = 'true'` | `e2e/tests/core/fixture-smoke.spec.ts:4-11` |
| 대상 버튼 라벨 | `구독하기` (정확히 1개, 접근 가능 role=button) | `e2e/tests/core/driver.resolution.spec.ts:14-17` |
| 스타일 시스템 | Tailwind 유틸리티 클래스(감지 결과 비어 있지 않음) | `driver.resolution.spec.ts:37-39` `styleContext.detectedSystem` |
| 대상 원본 파일 | `src/components/SubscribeButton.tsx` | FR-06 파일 단위 판정 기준 |
| 콘솔 오류 | 0건 | `fixture-smoke.spec.ts:9-11` |

### 6.4 [확정] E2E project 정의 형태
```ts
{
  name: 'tanstack-start',
  use: { fixtureName: 'tanstack-start-react19-vite8' },
  testMatch: ['**/tanstack-resolution.spec.ts', '**/fixture-smoke.spec.ts'],
}
```

### 6.5 [불변] 좌표 계약
- `SourceLocation`(`packages/shared/src/schemas/source-location.ts:14-20`)의 필드·의미·`SourceResolution` 4값(`:7-12`)은 변경하지 않는다. 본 작업은 **기존 계약의 소비자 검증**이며 스키마 확장을 요구하지 않는다.

## 7. 예외 · 엣지 케이스
- **E-01 (기동 경로 미확인)**: TanStack Start의 dev 진입점(스크립트명·바이너리 경로·포트 인자 전달 방식)은 저장소 내 근거가 0건이다. 실측으로 확인되지 않으면 추측 구현하지 않고 **중단·보고**한다.
- **E-02 (스킴 프레임 미매치)**: raw 프레임이 `LOCAL_REMAP_FRAME`·`SCHEME_FRAME` 어디에도 매치되지 않으면 역매핑은 `unresolved`로 남고 `sourcemap-unresolved` 경고 대상이 된다. 이 경우 FR-07 조건부 확장으로 분기하며, 확장 없이 AC를 완화하지 않는다.
- **E-03 (SSR/hydration 미완료)**: `fixtureHydrated`가 `'true'`가 아니면 스모크 스펙이 실패한다. hydration 트리거는 클라이언트 엔트리에서 1회 설정하고 SSR 단계에서 마커를 미리 넣지 않는다(위조 금지).
- **E-04 (포트 충돌)**: 동적 할당이 데몬 창(19520~19529)에 걸리면 `allocatePort`가 재시도한다. 50회 실패 시 하네스가 예외를 던지며 fixture 문제로 오인하지 않는다.
- **E-05 (Node/pnpm 요건)**: `engines.node >= 22.12`·`pnpm@10.26.1` 기준. Vite 8 계열이 더 높은 Node를 요구하면 Fixture `engines`에 명시하고 루트 요건과 충돌하지 않는 선에서 확정한다.
- **E-06 (명명-버전 불일치)**: lockfile 확정 결과 Vite/React 메이저가 이름(`vite8`·`react19`)과 다르면 구현 단계에서 이름을 조정하고 4개 등록 지점을 동시 갱신한다(부분 개명 금지).
- **E-07 (Tailwind 감지 실패)**: `styleContext.detectedSystem`이 비면 `driver.resolution.spec.ts`가 실패한다. Tailwind v4 플러그인 구성 또는 유틸리티 사용을 먼저 확인하고, 감지기 규칙을 바꾸지 않는다.
- **E-08 (RSC 혼동)**: TanStack Start는 RSC 프레임(`about|rsc://React/Server/`)을 생성하지 않는다. RSC 관련 분기가 신규 Fixture에서 관측되면 Next Fixture와 로그가 섞인 것이므로 실행 명령·project를 확인한다.
- **E-09 (조건부 확장의 회귀)**: FR-07 수행 시 기존 4종 fixture의 역매핑 결과(`INT-20261206-190005` 실측: `plan-card.tsx` 13:10·9:10, `page.tsx` 6:6·20:8·21:8·16:8)가 변하지 않아야 한다.
- **E-10 (문서 문구 일괄 치환 위험)**: `014558/spec.md` 갱신은 "4종"이 Fixture 개수를 뜻하는 지점만 대상으로 한다. 다른 수량(도구 4종·MCP 4종 등)을 함께 바꾸지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-01 (Fixture 독립 설치·SSR 기동)**: `pnpm e2e:setup` 후 `examples/tanstack-start-react19-vite8`이 `package.json`·`pnpm-lock.yaml`·`node_modules`를 보유하고, 루트 `pnpm install`이 해당 디렉터리를 설치하지 않으며, `pnpm test:e2e --project=tanstack-start`에서 `fixture-smoke.spec.ts`가 통과한다(hydration 마커 `true`·콘솔 오류 0건).
- **AC-02 (등록 5종 일관)**: `FixtureName` 유니언·`FIXTURES` 키·`global-setup.ts` `REQUIRED_FIXTURES`·`install-fixtures.mjs` `targets`의 항목 수가 모두 5이고 이름이 동일하며, `pnpm typecheck:e2e`가 Exit 0이다.
- **AC-03 (파일 단위 역매핑 일치)**: `tanstack-resolution.spec.ts`에서 `reactTarget.location.file`의 정규화 경로가 `examples/tanstack-start-react19-vite8/src/components/SubscribeButton.tsx`와 파일 단위로 일치하고, `location.source !== 'unresolved'`, `isAbsolute(location.file) === false`, `isInsideRoot(workspaceRoot, verification.resolvedFile) === true`, `verification.confidence ∈ {exact, anchored}`이다.
- **AC-04 (실측 좌표 기록)**: 매핑된 `file:line:column`·`source`·`confidence`·콜드 스타트 시간이 plan §4 DoD 실측 기록 표(완료 전이 시 `result.md`)에 기록되어 있다(값 자체의 line/column 일치는 판정하지 않는다).
- **AC-05 (기존 회귀 0)**: `pnpm test:e2e:core`가 **변경 전 직전 실행 기준선**과 동일한 통과 결과(신규 실패 0건·통과 수 불감소)를 보이며, `pnpm typecheck`·`pnpm test`가 통과한다. FR-07 수행 시 `INT-20261206-190005` 실측 좌표가 재현된다(E-09).
- **AC-06 (4종→5종 문서 동기화)**: `docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md`의 Fixture 개수 고정 문구가 5종으로 일관되며, FR/AC 번호와 요구 의미가 변하지 않았다.
- **AC-07 (조건부 확장의 안전성)**: FR-07이 수행된 경우에만 적용한다. 루프백 한정·`projectRoot` 내부 제한·스캔 상한(200·100MB·5000·8) 유지가 단위 테스트로 확인되고, 신규 추상화 계층이 추가되지 않았다.
- **AC-08 (Surgical diff)**: 변경 경로가 `examples/tanstack-start-react19-vite8/**`, `e2e/fixtures/fixture-registry.ts`, `e2e/global-setup.ts`, `e2e/scripts/install-fixtures.mjs`, `e2e/playwright.config.ts`, `e2e/tests/core/**`(신규 스펙), `THIRD_PARTY_NOTICES.md`(AGENTS.md §3 서드파티 고지 의무), `docs/intent/INDEX.md`·`docs/intent/active/INT-20261211-140649-tanstack-start-ssr-fixture/intent.md`(planned→active 전이 산출물), `docs/intent/active/INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md`(문구 동기화 및 파생 참조 갱신) (+ 조건부 `packages/daemon/src/**`)로 한정된다.

## 9. 가정과 리스크
### 9.1 가정
- A-01: TanStack Start 1.170.x 계열은 Vite 기반 dev 서버를 제공하므로 기존 `viteArgs` 형태(`fixture-registry.ts:22-29`)를 재사용할 수 있다(실측 확인 필요, E-01).
- A-02: TanStack Start dev의 React 스택 프레임은 http(s) 번들 URL 또는 `file://` 로컬 URL 중 하나로 노출되어 기존 `reverseMap`(`change-pipeline.ts:135-168`) 또는 조건부 확장으로 해소 가능하다(미확인, E-02).
- A-03: 기존 코어 스펙이 요구하는 UI 계약(§6.3)을 Fixture가 그대로 제공하면 스펙 수정 없이 재사용된다.
- A-04: 정답 비교를 파일 단위로 두므로, SSR/hydration 시 라인 오프셋 변동이 AC 실패로 이어지지 않는다(intent 답변 반영).

### 9.2 리스크
- **R-01 (기동 경로 불확실)**: TanStack Start의 dev 진입점이 `vite` 바이너리가 아닐 수 있다. 완화: S-02에서 실측하고 `args`만 교체(구조 변경 금지).
- **R-02 (역매핑 불가 프레임)**: 스킴이 허용 목록 밖이면 FR-07 확장이 필요해 Tier·게이트가 상향될 수 있다(§4 plan 게이트 상향 규칙).
- **R-03 (버전 드리프트)**: 레지스트리 최신값과 lockfile 채택값이 달라질 수 있다. 완화: 이름·lockfile·기록 3자 일치 검증(E-06).
- **R-04 (실행 시간 증가)**: 전체 `pnpm test:e2e` 시간이 늘어난다. 완화: 코어 미포함(NFR-01)·project 선택 실행.
- **R-05 (기존 4종 오염)**: `LOCAL_REMAP_FRAME` 확장이 광범위하면 Next 프레임 해석이 바뀔 수 있다. 완화: 최소 허용 추가 + E-09 회귀 확인.
- **R-06 (외부 저장소 문서 미동기화)**: `z_skill_csspicker` `edit-rules.md:26`은 zAgentSet 저장소 파일이라 본 브랜치에서 갱신하지 않는다. 완화: 후속 후보로 명시(별도 intent).

### 9.3 인계 충실성 대조표 (11범주)
| # | 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 문제 | `intent.md` §문제 | §1 | §1 | 반영 |
| 2 | 제안 결과 | `intent.md` §제안 결과 | §1·§8 AC-01·AC-03 | §4 DoD | 반영 |
| 3 | 영향 사용자·시스템 | `intent.md` §영향 사용자 및 시스템 | §3 | §2 S-03~S-06 | 반영 |
| 4 | 제약 | `intent.md` §제약 | §2·§5 NFR-01·NFR-04 | §1·§5 R-05 | 반영 |
| 5 | 원 요구 | `intent.md` §배경 · 결정 · 참조 "원 요구" | §1 | §3 T-01 | 반영 |
| 6 | 결정 (D-01) | `intent.md` §배경 · 결정 · 참조 D-01 | §1·§2 Out-of-scope(Next RSC 재수행 금지) | §5 R-05·E-09 | 반영 |
| 7 | 참조 (`경로:라인`) | `intent.md` §배경 · 결정 · 참조 "참조" | §3 전체 | §2 각 Step 검증 | 반영 |
| 8 | 범위 밖·전제 | `intent.md` §배경 · 결정 · 참조 "범위 밖·전제" | §2 Out-of-scope | §2 S-09·§5 R-06 | 반영 |
| 9 | 환경·재현 | `intent.md` §배경 · 결정 · 참조 "환경·재현" | §3.7 | §4 DoD 명령 | 반영 |
| 10 | 인계 지시 | `intent.md` §배경 · 결정 · 참조 "인계 지시" | §10 | §6 실행 흐름 | 반영 |
| 11 | 미해결 질문·우선순위 | `intent.md` §미해결 질문(frontmatter `priority: P2`) | §10 | §1 | 반영(`[x]` 확정, 미해결 0건) |
- 원문 보존: §3의 `경로:라인`·명령·버전(`1.170.1`·`1.171.0`·`8.4.2`·`19.3.1`·`pnpm@10.26.1`·`v22.22.0`)·수치(45s·120s·200·100MB·5000·8·19520~19529)를 원문 그대로 인용했다.
- 모의 독해: 새 세션이 본 spec §3·§6·§8 + plan §2만으로 등록 지점·계약·판정 기준을 재현 가능(1줄 판정: **가능**).
- 인용 라인 드리프트 기록: `intent.md` 제약·참조 절은 `014558/spec.md`의 개수 고정 지점을 `:16,83`으로 적었으나 실측 "4종" 고정 지점은 §2 In-scope 첫 항목(`:16`)·§4 FR-01(`:82`)이다. spec은 실측 위치를 인용했고 `intent.md`는 무변경으로 둔다.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
- 잔여 확인은 HITL 질문이 아니라 구현 1단계 실측 항목이다: ① TanStack Start dev 진입점·포트 인자(§7 E-01) ② 노출 소스맵 스킴과 `LOCAL_REMAP_FRAME` 매치 여부(§7 E-02) ③ lockfile 확정 버전과 Fixture 명명 일치(§6.2·§7 E-06).
