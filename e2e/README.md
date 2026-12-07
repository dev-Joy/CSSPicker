# CSSPicker E2E Harness

`pnpm test:e2e:core` = 2개 선행 Fixture(shadcn, Next 16 Turbopack/Webpack) + isolation + `fixture-smoke` + `path-normalization`(4 tests)의 빠른 회귀.
`pnpm test:e2e` = 4개 Fixture + MUI Portal + pnpm symlink + `ui-shadcn` UI 시나리오 전체.

## 알려진 X-14 — Next Webpack 소스 역매핑 (① F-1)

- 증상: `next-webpack`의 `driver.resolution.spec.ts`에서 `_debugStack`이
  `webpack-internal:///(app-pages-browser)/./src/app/plan-card.tsx:42:92`(변환 좌표)를 주고,
  데몬이 인라인 eval 소스맵을 조회하지 못해 `confidence=ambiguous`, `reason=line-out-of-range`,
  `warning=sourcemap-unresolved`가 된다.
- 소유/앵커: ① `F-1`, ① spec §6.6.2 (③ `AC-02`/`FR-04`와의 계약 긴장).
- 인코딩: `e2e/tests/core/driver.resolution.spec.ts`가
  `test.fail(testInfo.project.name === 'next-webpack', 'X-14: ① F-1 …')` + `x14` annotation으로 기대 실패 처리한다.
  파이프라인 경로(`driver.pipeline.spec.ts`)는 Webpack에서도 실제로 통과하므로 회귀는 가시적이다.
- 제거 조건: ① F-1 구현 후 `test.fail(...)` 호출과 annotation을 삭제한다. 그러면 Webpack 해석 단언이
  일반 단언으로 승격되고, 통과하지 못하면 스위트가 실패한다(기대 실패로 숨지 않음).

Next dev는 `webpack` 설정의 `config.devtool` 변경을 강제 원복하므로(`next/dist/build/webpack-config.js`
`improper-devtool` 가드) fixture devtool 우회는 사용하지 않는다. Webpack 외에는 X-14가 없으며,
② hover `@layer` clone은 수정되어 전체 스위트가 통과한다.

## ② Tailwind v4 `@layer` hover clone (수정 완료)

- shadcn Fixture의 `:hover` 유틸리티는 Tailwind v4 `@layer utilities` 안에 있다.
  `packages/extension/lib/hover-pin/stylesheet-clone.ts`가 `@layer` 블록도 그룹 규칙으로 재귀 복제하고
  레이어 헤더(`@layer utilities { … }`)를 보존하도록 수정했다(단, `@layer a, b;` 선언은 무시).
- `e2e/tests/ui/hover-portal.spec.ts`는 강제 selector, 프리뷰 CSS의 `@layer utilities` 헤더,
  토글 전후 대상 `background-color` 계산값 변화를 hard assertion으로 검증한다.
- 레이어 헤더/`@layer a, b;` statement 무시 동작은 `stylesheet-clone.test.ts` 단위 테스트가 담당한다.

## UI 하네스 제약 — sidepanel.html 을 일반 탭으로 연다

실제 Chrome side panel은 Playwright가 주소 지정할 수 없어 `chrome-extension://<id>/sidepanel.html`을
일반 탭으로 연다. 이 경우 브라우저가 `sender.tab`을 붙여 ② SW 라우터가 SidePanel→content 메시지를
content→SidePanel 방향으로 오판한다(실 side panel은 `sender.tab`이 없음). 하네스는 sidepanel 탭이 보낸
② 명령(OVERLAY/PREVIEW/EDIT_CONTEXT/SET_HOVER_PIN 등)만 fixture content로 1회 중계해 실제 역할을
복원한다(`e2e/support/ui.ts` `installSidePanelRelay`). 제품 코드 변경·테스트 훅 추가는 없다.

## 초기 설정 (fresh clone)

```bash
pnpm install          # 루트 워크스페이스
pnpm e2e:setup        # examples/ 4종 독립 설치 (--ignore-workspace 3종 + monorepo)
pnpm e2e:install      # Playwright Chromium
pnpm build            # shared/daemon/mcp-server/extension 산출물
# 이후: pnpm test:e2e:core / pnpm test:e2e
```

`e2e/global-setup.ts`는 위 산출물·Fixture `node_modules`/lockfile 이 없으면 같은 명령을 안내하며 조기 실패한다.
존재 검사 통과 후 산출물 mtime이 빌드 입력보다 오래되면(stale) 그룹별 빌드 명령을 안내하며 실패한다(자동 빌드 없음).
Fixture dev 서버와 Chromium persistent context 는 임시 HOME(`HOME`/`USERPROFILE`/`XDG_*`)을 상속한다.

## 빌드 최신성 preflight

`e2e/global-setup.ts`(`e2e/support/build-freshness.ts`)가 존재 검사 다음에 4개 그룹의 산출물 최신성을 검사한다.
`playwright.core.config.ts`도 같은 globalSetup을 쓰므로 `pnpm test:e2e:core`에도 적용된다.

| 그룹 | 산출물 | 입력(재귀) | 제외 |
| :--- | :--- | :--- | :--- |
| shared | `packages/shared/dist/index.js` | `src/**` + `tsconfig.json`·`tsconfig.build.json`·`package.json` | `*.test.ts`·`src/testing/**` |
| daemon | `packages/daemon/dist/bin.js` | 동일 | 동일 |
| mcp-server | `packages/mcp-server/dist/index.js` | 동일 | 동일 |
| extension | `<extensionPath>/manifest.json`·`background.js` | `entrypoints/**`·`lib/**`·`components/**` + `wxt.config.ts`·`package.json`·`tsconfig.json` + `packages/shared/dist/index.js` | `*.test.ts`·`*.test.tsx` |

- 비교 기준: `fs.stat().mtimeMs`. 가장 오래된 산출물 mtime < 가장 최신 입력 mtime이면 stale, 같으면 fresh.
  이름이 `.`으로 시작하는 파일·디렉터리(`.DS_Store` 등)와 `node_modules`·`dist`·`output`·`.wxt` 하위는 순회하지 않는다.
- 실패 시 명령: shared/daemon/mcp-server는 `pnpm build`, extension은 `pnpm --filter @csspicker/extension build`.
  shared가 stale이면 extension도 다시 빌드되도록 `pnpm build`를 실행한다. E2E는 자동 빌드·자동 재시도를 하지 않는다.
- `CSSPICKER_E2E_EXTENSION_PATH`를 지정하면 입력 소스를 알 수 없으므로 extension 최신성 검사만 건너뛰고 경고 1줄을 출력한다
  (존재 검사와 shared/daemon/mcp-server 최신성 검사는 유지). 별도 우회 env는 없다.
- 주의:
  - `git checkout`·브랜치 전환·worktree 생성 직후에는 내용이 같아도 소스 mtime이 갱신되어 stale로 판정될 수 있다(보수적 오탐, 재빌드로 해소).
  - 시계 오차·미래 시각 mtime, mtime을 보존하는 복사(`cp -p`·압축 해제 등)는 오판할 수 있다(단순 대소 비교).
  - preflight는 빌드 exit code를 보지 않는다. 빌드가 exit 0으로 끝났는지 직접 확인한다.

## 측정 절차 (baseline 재측정 포함)

1. 신규 빌드: `pnpm build`(필요 시 `pnpm --filter @csspicker/extension build`)가 exit 0으로 끝났는지 확인한다.
2. 산출물 mtime 기록: 4종 산출물(`shared`/`daemon`/`mcp-server` dist, extension `manifest.json`·`background.js`)의 mtime을 `stat`으로 남긴다.
3. 실행: 대상 project를 `--project`로 지정해 실행하고 pass/fail·소요를 기록한다.

baseline 비교는 작업 트리를 오염시키지 않도록 저장소 밖 분리 worktree(`git worktree add --detach`)에서 측정한다.
preflight가 없는 과거 커밋은 위 2단계 mtime을 수동으로 기록한다. `--retries` 지정이나 타임아웃 상향은 하지 않는다.

```bash
git worktree add --detach ../csspicker-baseline <commit>
cd ../csspicker-baseline
pnpm install --frozen-lockfile
pnpm e2e:setup
pnpm e2e:install
pnpm build                                        # exit 0 확인
pnpm --filter @csspicker/extension build          # exit 0 확인
stat -f '%Sm %N' -t '%FT%T' \
  packages/shared/dist/index.js packages/daemon/dist/bin.js packages/mcp-server/dist/index.js \
  packages/extension/output/chrome-mv3/manifest.json packages/extension/output/chrome-mv3/background.js
pnpm exec playwright test --config=e2e/playwright.config.ts --project <name> --reporter=list
cd - && git worktree remove ../csspicker-baseline
```

## WSL 경로 검증

`CSSPICKER_E2E_OS`/`detectOS()`는 **시나리오 라벨 전용**이다. 프로세스 종료·권한·`taskkill` 같은 실제 분기는
항상 `process.platform`(`isWindowsPlatform()`)을 따른다. `stack.os`로 현재 라벨을 테스트 annotation에서 관찰한다.

`e2e/support/paths.ts`가 `toWindowsPath`·`toWslPath`·`canonicalizeWslUnc`·`normalizePathForOs`·
`isProtectedAreaForOs`를 제공한다. `tests/core/path-normalization.spec.ts`가 드라이브·UNC·`/mnt/<drive>`·
`\\wsl$`↔`\\wsl.localhost` 왕복과 라벨/플랫폼 분리를 스택 없이 검증한다(실제 Windows/WSL 실행은 장비 미가용으로 Not run).

## 페어링 모드 (NFR-05)

`startStack({ pairing })` 세 가지:
- `inject` — 코어 프로젝트. tracing 전에 임시 홈 페어링을 SW storage 에 직접 주입.
- `code` — `ui-shadcn`. Node `POST /pair/code` → `/pair?code=` 페이지 → content script 저장 대기/health 검증. storage 직접 쓰기 없음.
- `none` — `pairing.spec.ts`. 하네스가 주입하지 않고 테스트가 운영 흐름을 직접 수행한다.

## 실행 메모

- MV3 Extension은 headed Chromium에서만 로드된다(macOS 로컬). 실패 시 `pnpm e2e:install` 필요.
- `pnpm test:e2e:core`/`test:e2e`는 Next 프로젝트를 순차 실행한다(`workers:1`). Next dev 서버를 병렬로
  띄우면 `.next` 캐시 경합으로 준비 타임아웃이 날 수 있다.
- 산출물은 `e2e/.artifacts/`(gitignored)에만 쓰며 trace는 off다. 페어링 토큰은 로그·리포트에 남기지 않는다.
