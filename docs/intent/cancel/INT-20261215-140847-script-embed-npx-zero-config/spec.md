# Spec: <script src> Shadow DOM 인스펙터 번들 주입 모드 및 npx 원커맨드 Zero-Config 배포
- Intent: [INT-20261215-140847](intent.md) | Status: active | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T17:30:08+09:00

## 1. 개요
- **원 요구 및 출처**:
  - (최초, 2026-12-15) 미구현 4개 영역(그룹 1~4) 중 **그룹 4/4** — `<script src>` 인스펙터 번들·데몬 정적 서빙·`npx` 원커맨드 래퍼. 다단계 온보딩 마찰을 없애는 Zero-Config 사용성이 최우선 목표다(출처: 대화 요청, 공통 — `INT-20261215-140844`).
  - (재정의·보정, 2026-12-16, 사용자 승인) 현행 진입 절차(빌드·데몬 별도 실행·Extension 로드·60초 페어링·재페어링)는 "아무도 안 쓴다". "script 넣어서 누구나 사용하기 쉽게" — **데몬 1명령 + 프레임워크 무관 `<script src>` 한 줄**로 페어링·Extension·토큰 입력 없이 인스펙터 패널이 떠야 한다. 첫 검증 대상은 `/Users/dev-juhee/dev-Joy/teraplan`이며, 사용자 결정(D-07)에 따라 `vite.config.ts`에 dev 전용(`apply: 'serve'`) 인라인 플러그인(`transformIndexHtml`로 `<script src="http://127.0.0.1:49152/inspector.js"></script>`를 `<head>`에 주입)을 추가해 `vite build` 산출물 잔존 0으로 적용하고 검증 후 **원복하지 않고 유지**한다(커밋 금지).
- **현재 상태(배경 사실)**:
  - T-01~T-05 범위 코드(포트 `49152`, 데몬 `/inspector.js`·`/auth/bootstrap`, `inspector.iife.js`, `packages/cli`)는 커밋 `66d6200`으로 반영되었으나 intent 체크박스는 실측 근거 미확인으로 `[ ]` 유지 중이다.
  - `npx csspicker`는 npm 미배포(레지스트리 404)·전역 bin 없음 → `README.md:65-73` 안내대로 실행 불가(`packages/cli/package.json:2-5`).
  - `packages/vite-plugin/src/index.ts:34-68`은 `data-source` 변환만 하고 스크립트 주입이 없다. 주입은 CLI `init`의 `__csspickerDevInject`(`packages/cli/src/init.ts:13,29-46`) 또는 CLI 래퍼(`packages/cli/src/vite-dev.ts`, `proxy.ts`, `daemon.ts`)만 담당한다.
  - 데몬 Host 검증이 `127.0.0.1:<port>`만 허용해 `http://localhost:49152/inspector.js` → `403`(`packages/daemon/src/security.ts:51-52`). embed 측 config는 localhost를 루프백으로 허용해 불일치한다.
  - 데몬 기동 배너(`packages/daemon/src/startup-banner.ts:19-41`)는 `Script mode: <base>/inspector.js` URL만 안내하고 붙여넣기용 `<script>` 태그가 없으며 TTY에서 페어링 코드를 발급·안내한다(`packages/daemon/src/bin.ts:83-114`).
  - embed는 script src가 루프백 호스트 `/inspector.js`면 `authMode: 'bootstrap'`을 자동 선택하고(`packages/extension/embed/config.ts:118-121`), 부트스트랩 토큰을 클로저에 보관·만료 검사·재발급한다(`packages/extension/embed/auth-client.ts:98-151`).
  - 실측(2026-12-16): 데몬 `/inspector.js`·`/auth/bootstrap` GET/POST `200`, IIFE 번들 `chrome.*` 의존 0건, 포트 `49152` 정상. T-05/T-06 브라우저 실측 미수행.
- **목표**:
  1. (D-04, 주 진입 경로) 수동 `<script src="http://127.0.0.1:49152/inspector.js"></script>`(localhost 표기 허용) 한 줄로 무페어링 동작을 보장하고, 데몬 1명령 기동 + 스니펫 안내 출력 + 데몬 미기동 시 무해화를 완성한다(T-07).
  2. (D-05) 데몬 Host 검증에 루프백 `localhost:<port>`·`[::1]:<port>`를 허용한다(T-08).
  3. (D-06, D-08에서 구체화) README를 원커맨드 `pnpm csspicker <project-dir>` 우선 + 수동/독립 흐름(데몬 1명령 + script 한 줄 또는 dev 전용 인라인 플러그인) 병기 기준으로 재작성한다(T-09).
  4. teraplan `vite.config.ts` dev 전용 인라인 플러그인(script `<head>` 주입, build 잔존 0)으로 브라우저 실측을 통과시키고 유지한다(T-06, D-07).
  5. (보조, T-10 [P2]) `@csspicker/vite-plugin` `csspicker()` 자동 주입은 주 경로 완료 후 편의 경로로 진행한다.
  6. (기존 유지) Shadow DOM IIFE·데몬 정적 서빙·루프백 Origin/CORS·부트스트랩 토큰·`packages/cli`·Chrome Extension은 회귀시키지 않는다.
  7. (D-08, T-11) 루트 `pnpm csspicker <project-dir>` 하나로 대상 Vite 프로젝트 `vite.config.*` 자동 패치(멱등·`index.html` 미수정)·데몬 자동 기동/재사용·대상 dev 서버 실행·브라우저 인스펙터 자동 표시를 묶는다(대상 프로젝트 별도 패키지 설치 0).
- **인계 지시 요약**: T-07·T-08 구현 → T-05 통합·보안 회귀 → T-06 teraplan 실측(script 유지, teraplan 커밋 금지, 변경 사실 보고) → T-09 README → T-11 루트 원커맨드 온보딩 → (선택) T-10.

## 2. 범위 (In-scope / Out-of-scope)

### In-scope
- **수동 script 주 경로 완성 (T-07, D-04)**:
  - **무페어링 보장**: 마스터 페어링 토큰·페어링 코드·Extension 없이 `/auth/bootstrap` 단기·Origin 귀속 토큰만으로 HTTP·WS가 동작. 만료·데몬 재시작(`401`) 시 자동 재발급 후 재시도/재연결(기존 `refreshBootstrapToken` 경로 검증·보완).
  - **루프백 임의 포트 Origin**: 대상 앱 Origin `http(s)://localhost|127.0.0.1|[::1]:<임의 포트>`에서 `/inspector.js` 로드·`/auth/bootstrap`·API·WS가 모두 통과.
  - **데몬 1명령 기동**: CSSPicker 체크아웃 루트에서 `pnpm daemon`(루트 `package.json` 스크립트 → 신규 `scripts/daemon.mjs`, D-07 ②) 제공. 인스펙터 번들 경로는 기본값으로 자동 해석.
  - **기동 안내 출력**: 기동 시 붙여넣을 `<script src="http://127.0.0.1:<실제포트>/inspector.js"></script>` 스니펫을 출력(토큰 미포함). TTY 페어링 코드 자동 발급은 Extension 호환을 위해 유지하되 스니펫 뒤 보조 위치에 출력(D-07 ③).
  - **실패 무해화**: 데몬 미기동 시 script 로드 실패가 페이지 렌더·앱 JS에 영향 0. 가능하면 콘솔 기동 안내 1줄(스니펫의 `onerror` 속성 또는 로드 후 데몬 연결 실패 시 인스펙터 자체 안내).
- **데몬 Host 루프백 허용 (T-08, D-05)**: `packages/daemon/src/security.ts:51-52` `isAllowedHost`가 `127.0.0.1:<port>`·`localhost:<port>`·`[::1]:<port>`를 허용, 그 외 `403`. 바인딩 `127.0.0.1` 불변.
- **README (T-09, D-06·D-08)**: 시작 절차를 원커맨드 우선("① `pnpm install && pnpm build`(1회) ② 프로젝트 적용·실행 `pnpm csspicker <project-dir>`")으로 안내하고 수동/독립 흐름("① 1회 빌드 ② 데몬 1명령 ③ HTML에 script 한 줄" 또는 Vite dev 전용 인라인 플러그인)을 함께 병기, npm 미배포·로컬 실행법 명시, `npx csspicker`·vite-plugin은 보조 경로로 소개, Extension·페어링은 고급/레거시 섹션으로 이동(삭제 금지).
- **teraplan 실측·유지 (T-06, D-07 ①)**: `/Users/dev-juhee/dev-Joy/teraplan/vite.config.ts`에 dev 전용(`apply: 'serve'`) 인라인 플러그인(`transformIndexHtml`로 `<script src="http://127.0.0.1:49152/inspector.js"></script>`를 `<head>`에 주입) 추가(`index.html` 수정 금지) → `pnpm daemon` + `npm run dev`(`[::1]:5173`) 실측 → `vite build` 산출물 script 잔존 0 확인 → 유지(원복 금지), teraplan 커밋 금지, 변경 사실 보고.
- **기존 기반 회귀 (T-01~T-05)**: 포트·정적 서빙·부트스트랩·IIFE·CLI·Extension 테스트 회귀 0건.
- **보조 편의 경로 (T-10 [P2])**: `@csspicker/vite-plugin` `csspicker()` — dev 서버 기동 시 데몬 자동 기동/재사용, `transformIndexHtml` `/__csspicker/inspector.js` 주입, `/__csspicker/*` same-origin 프록시(서버 측 토큰), build no-op. CLI `packages/cli/src/vite-dev.ts:92-108` 로직 재사용. 주 경로 수용 기준과 독립이며 T-07~T-09 완료 후 진행(intent 완료 전 취소 가능).
- **타 프로젝트 원커맨드 온보딩 (T-11 [P1], D-08)**: 루트 `pnpm csspicker <project-dir>` — 대상 Vite 프로젝트 `vite.config.*` 자동 패치(기존 `init` 로직 재사용·멱등, `index.html` 미수정) + `ensureDaemon` 자동 기동/재사용 + 대상 프로젝트 dev 서버 실행 + 브라우저에서 인스펙터 자동 표시, 루트 `package.json` `csspicker` 스크립트 제공·npm 미배포 로컬 실행, 대상 프로젝트 별도 패키지 설치 0건·`package.json`/의존성 변경 0건.

### Out-of-scope
- npm 레지스트리 퍼블리시·CI 배포(로컬 체크아웃 실행까지).
- 데몬의 OS 서비스 등록·로그인 시 자동 기동(1명령 수동 기동까지).
- HTTPS 대상 앱의 Mixed Content 우회(해당 환경은 `npx csspicker` same-origin 프록시 또는 T-10 안내).
- DOM 드래그(그룹 1: `INT-20261215-140844`), `data-source` 변환 로직 변경(그룹 2: `INT-20261215-140845`), Headless CLI(그룹 3: `INT-20261215-140846`), 완료 기반 재구현(D-01), Extension 코드 삭제.
- teraplan 커밋·script 1줄 외 teraplan 수정.
- `packages/shared` 공유 계약 변경(설계상 불필요 — §6.6).

## 3. 영향 시스템 · 모듈 · 데이터

| 구분 | 실존 경로:라인 (±0행 검증, 2026-12-16) | 역할 및 변경 내용 |
| :--- | :--- | :--- |
| **데몬 Host 검증** | `packages/daemon/src/security.ts:51-52` (`isAllowedHost` — `host === \`${DAEMON_HOST}:${port}\``), `:104` (`authorizeCredentials` 1차 Host 검증), `:135-136` (`checkHostOnly` — `GET /pair`), `:67-68` (`isAllowedOrigin`) | Host 허용 집합 확장, Origin 정책 불변 |
| **데몬 기동·배너** | `packages/daemon/src/bin.ts:83-114` (`resolveDaemonConfig` → `startDaemon` → TTY 시 `issuePairCode` → `formatStartupBanner`), `packages/daemon/src/startup-banner.ts:19-41` (`Script mode: ${base}/inspector.js`, 페어링 안내), `packages/daemon/package.json` (`"start": "node dist/bin.js"`), `packages/daemon/src/config.ts:104` (`CSSPICKER_INSPECTOR_BUNDLE`), `packages/daemon/src/server.ts:115` (`inspectorBundlePath` 미지정 시 모노레포 기본 경로) | 배너에 붙여넣기 `<script>` 스니펫 추가·페어링 안내 격하, 1명령 진입 정리 |
| **데몬 기존 라우트** | `packages/daemon/src/routes/static-inspector.ts:46` (`createStaticInspectorRoutes`), `packages/daemon/src/routes/auth-bootstrap.ts:8` (`createAuthBootstrapRoutes`), `packages/daemon/src/server.ts:326` (`createRouter`), `packages/daemon/src/bootstrap-tokens.ts:35` (`createBootstrapTokenStore`) | 계약 유지, 루프백 임의 포트·`[::1]` Origin 회귀 테스트 |
| **embed (bootstrap 모드)** | `packages/extension/embed/config.ts:118-121` (루프백 호스트 `/inspector.js` → `authMode: 'bootstrap'`), `packages/extension/embed/auth-client.ts:98-151` (`refreshBootstrapToken`), `packages/extension/embed/connection.ts`, `packages/extension/embed/main.ts` | 만료·`401`·데몬 재시작 시 자동 재발급/재연결 검증·보완, 데몬 연결 실패 시 콘솔 안내 1줄·페이지 무해 |
| **공유 상수** | `packages/shared/src/constants.ts:2-11` (`DAEMON_HOST = '127.0.0.1'`, `DEFAULT_PORT = 49152`, `PORT_RANGE_END = 49161`, `EMBED_SCRIPT_PATH = '/inspector.js'`, `AUTH_BOOTSTRAP_PATH = '/auth/bootstrap'`, `BOOTSTRAP_TOKEN_TTL_MS = 15 * 60 * 1000`), `packages/shared/src/normalize/loopback.ts:30` (`isLoopbackWebOrigin` — `http(s)://localhost|127.0.0.1|[::1][:port]`) | **변경 없음**(import만) |
| **루트 스크립트** | `package.json`, `scripts/daemon.mjs`(신규) (`"build"`: `shared → extension → daemon → mcp-server → vite-plugin → csspicker` 순, `"lint"`: `oxlint && pnpm lint:invariants && node scripts/verify-docs.mjs`) | 루트 `"daemon": "node scripts/daemon.mjs"` 추가(D-07 ②), T-11 `"csspicker": "node packages/cli/dist/bin.js"` 추가(D-08), README 변경은 `verify-docs.mjs` 통과 필요 |
| **원커맨드 온보딩 (T-11)** | `packages/cli/src/args.ts:62,155` (`parseDev`·`parseCliArgs` — positional `<project-dir>` 없음), `packages/cli/src/cli.ts:104,180` (`runDev`·`runCli`), `packages/cli/src/init.ts:51,209` (`patchViteConfigSource`·`runInit` 재사용), `packages/cli/src/daemon.ts:221` (`ensureDaemon`), `packages/cli/src/vite-dev.ts:81` (`startViteDev`), `packages/cli/src/open-browser.ts:9` (`openBrowser`), `packages/cli/src/*.test.ts` | positional `<project-dir>` 파싱·대상 `vite.config.*` 멱등 패치(`index.html` 미수정)·데몬 자동 기동/재사용·대상 dev 기동·브라우저 열기·테스트 |
| **문서** | `README.md:65-73` (`npx csspicker`·2.1 스크립트 모드 안내) | 원커맨드 `pnpm csspicker <project-dir>` 우선 + 수동/독립 흐름(데몬 1명령 + script 한 줄 또는 dev 전용 인라인 플러그인) 병기 기준 재작성 |
| **외부 검증 대상** | `/Users/dev-juhee/dev-Joy/teraplan/vite.config.ts:6-14` (`defineConfig`, 7행 `plugins: [react()]`, `resolve.preserveSymlinks: true`), `/Users/dev-juhee/dev-Joy/teraplan/index.html:3-9` (`<head>` … `</head>`, 수정 금지), `/Users/dev-juhee/dev-Joy/teraplan/package.json` (`"dev": "vite"`, `"vite": "^8.3.5"`, `"react": "^19.2.7"`), `package-lock.json`(npm) | `vite.config.ts` `plugins`에 dev 전용 인라인 플러그인 추가·유지, 커밋 금지 |
| **보조 경로 (T-10)** | `packages/vite-plugin/src/index.ts:34-68` (`csspickerDataSourcePlugin`), `packages/vite-plugin/package.json` (`dependencies` `"@csspicker/shared": "workspace:*"`, peer `"vite": ">=5.0.0"`), `packages/cli/src/vite-dev.ts:92-108` (`csspicker:embed` 플러그인), `packages/cli/src/daemon.ts:81-127,221` (`resolveDaemonBundlePath`·`resolveInspectorBundlePath`·`ensureDaemon`), `packages/cli/src/proxy.ts:38,112,288`, `packages/cli/src/html-inject.ts:1-4`, `packages/cli/scripts/build.mjs` (SSR `noExternal` 번들 선례) | `csspicker()` 추가(P2) |
| **CLI 메타** | `packages/cli/package.json:2-5` (`"name": "csspicker"`, `bin` `./dist/bin.js`), `packages/cli/src/init.ts:13,29-46` | 동작 불변(미배포 사실 근거) |
| **불변식/고지** | `scripts/verify-invariants.mjs`, `THIRD_PARTY_NOTICES.md` | 5대 불변식 준수, 신규 외부 의존 시 고지 |

## 4. 기능 요구사항 (FR-n)

- **FR-1~FR-9 (기존 기반 유지)**: 포트 `49152`(`49152~49161`), Shadow DOM 단일 IIFE `inspector.iife.js`, CDP 미지원 분기·`:hover` `stylesheet-clone` 폴백, 루프백 Origin 허용·`GET /inspector.js`, `POST /auth/bootstrap` 단기 토큰, `npx csspicker` Dev 래퍼·same-origin 프록시, `init` 멱등 패치, 단일 포트 + `originKey` 멀티 프로젝트 격리, Extension 공존은 커밋 `66d6200` 계약을 유지하며 회귀시키지 않는다(§6.2·§6.4).
- **FR-10 (script 한 줄 무페어링 동작, D-04)**:
  - 대상 페이지 HTML에 `<script src="http://127.0.0.1:49152/inspector.js"></script>` 또는 `<script src="http://localhost:49152/inspector.js"></script>` 한 줄만 있으면(`defer`/`async` 유무 무관) Shadow DOM 인스펙터 패널(FAB)이 표시된다.
  - 인증은 `authMode: 'bootstrap'` — `POST /auth/bootstrap`으로 받은 단기 토큰만 클로저 메모리에 보관하며, 사용자 입력(페어링 코드·토큰)·Extension·`localStorage` 의존 0건.
  - 토큰 만료 임박·`401`·데몬 재시작 시 자동 재발급 후 실패 요청 1회 재시도·WS 재연결(무한 루프 방지: 연속 실패 시 백오프 후 패널에 "데몬 연결 끊김" 상태 표시).
  - 대상 앱 Origin이 `localhost`/`127.0.0.1`/`[::1]`의 임의 포트이면 프레임워크(Vite·CRA·Next·정적 HTML 서버 등)와 무관하게 동작한다.
  - script src가 `localhost` 표기여도 데몬 요청 기준 URL은 script src의 origin을 따르며, 이 경우 데몬 Host 검증은 FR-12로 통과한다.
- **FR-11 (데몬 1명령 기동·스니펫 안내, D-04)**:
  - CSSPicker 체크아웃 루트에서 단일 명령으로 데몬이 기동한다(1회 빌드 후). 명령은 루트 `pnpm daemon`(→ `scripts/daemon.mjs`가 `packages/daemon/dist/bin.js`를 실행, 미빌드 시 빌드 안내 1줄)이며 README·배너 표기와 일치한다(D-07 ②).
  - 기동 성공 시 stdout(비TTY는 stderr)에 다음을 출력: 리슨 주소, **붙여넣기용** `<script src="http://127.0.0.1:<실제포트>/inspector.js"></script>` 1줄, "HTML `<head>`에 붙여넣으세요" 안내 1줄. 포트 폴백 시 실제 포트 반영.
  - 출력·로그에 마스터 토큰·부트스트랩 토큰 0건. TTY 페어링 코드 자동 발급은 Extension 호환을 위해 유지하되 출력 위치는 스니펫 블록 뒤 보조 위치로 한다(D-07 ③, 기존 TTY 1회 출력 허용 범위 — `AGENTS.md §4-6`).
  - 이미 실행 중이면 기존 `DaemonAlreadyRunningError` 메시지와 함께 동일 스니펫(실행 중 포트 기준)을 안내한다.
- **FR-12 (데몬 Host 루프백 허용, D-05)**:
  - `isAllowedHost(host, port)`는 `127.0.0.1:<port>`, `localhost:<port>`(호스트명 대소문자 무시), `[::1]:<port>`만 `true`. 포트 불일치·생략·기타 호스트(`evil.example:49152`, `127.0.0.2:49152`, `0.0.0.0:49152`)는 `false`.
  - `authorizeCredentials`·`checkHostOnly`·정적/부트스트랩 라우트 Host 검증 전부에 적용. Origin·토큰 규칙 불변. 리슨 주소 `127.0.0.1` 고정.
- **FR-13 (데몬 미기동 무해화, D-04)**:
  - 데몬 미기동으로 `inspector.js` 요청이 실패해도 대상 페이지 렌더·앱 스크립트 실행·콘솔 오류 외 부작용 0(브라우저 기본 네트워크 오류 1건은 허용).
  - 가능하면 콘솔에 기동 안내 1줄: 기본 스니펫은 `onerror` 없이 유지하고, README에 `onerror` 속성(예: `onerror="console.info('[CSSPicker] daemon is not running — start it with: pnpm daemon')"`) 확장형을 **선택 안내**로만 제공한다(D-07 ⑤). 로드 후 데몬 연결 실패 시 인스펙터가 `console.info` 1줄로 안내(반복 출력 금지).
  - 인스펙터가 로드된 뒤 데몬이 종료되어도 예외 전파·페이지 오류 없이 패널만 연결 끊김 상태로 둔다.
- **FR-14 (README, D-06·D-08)**: 시작 섹션의 첫 절차를 "① `pnpm install && pnpm build`(1회) ② 프로젝트 적용·실행 원커맨드 `pnpm csspicker <project-dir>`"(대상 `vite.config.*` 자동 패치·데몬 자동 기동/재사용·대상 dev 서버 실행·브라우저 인스펙터 자동 표시, D-08/T-11)로 안내하고, 수동/독립 실행 흐름("② `pnpm daemon` ③ HTML `<head>`에 script 한 줄" 또는 `vite.config.*` dev 전용 인라인 플러그인)도 함께 안내한다. npm 미배포·`npx csspicker` 레지스트리 실행 불가 명시, 로컬 실행법(`node packages/cli/dist/bin.js`) 정정, vite-plugin(T-10)·`npx` 래퍼는 보조 경로, Extension·페어링은 고급/레거시 섹션. 정적 HTML 직접 삽입 시 프로덕션 배포 전 제거 주의 1줄 + Vite 사용자는 dev 전용 인라인 플러그인 예시(`apply: 'serve'` + `transformIndexHtml`)로 build 잔존 0 안내(§7 E-9), `onerror` 확장형 선택 안내(D-07 ⑤).
- **FR-15 (teraplan 실측·유지, D-07 ①)**: `/Users/dev-juhee/dev-Joy/teraplan/vite.config.ts` `plugins`에 dev 전용 인라인 플러그인 `{ name: 'csspicker-inspector', apply: 'serve', transformIndexHtml: () => [{ tag: 'script', attrs: { src: 'http://127.0.0.1:49152/inspector.js' }, injectTo: 'head' }] }`(동등 형태 허용)을 추가한다. `index.html`·기타 teraplan 파일 수정 0, 패키지 설치 0. `npm run dev`에서 `<head>`에 script 1회 주입, `vite build` 산출물(`dist/`)에 `inspector.js` 문자열 0건. 실측 후 원복하지 않으며 teraplan 커밋 0건, 변경 파일(`vite.config.ts` 1개) 보고.
- **FR-16 (보조: `csspicker()` Vite 플러그인, T-10 [P2])**: `import { csspicker } from '@csspicker/vite-plugin'` + `plugins: [csspicker()]` — `apply: 'serve'`, `configureServer`에서 `ensureDaemon` 재사용 데몬 자동 기동/재사용, `transformIndexHtml`로 `/__csspicker/inspector.js` 1회 주입(이미 `/inspector.js` 포함 시 미주입), `/__csspicker/api/*`·`/__csspicker/ws` 프록시 서버 측 토큰 첨부(`isLoopbackProxyRequestAllowed` 유지), build no-op, 데몬 실패 시 dev 서버 비차단. `file:` 참조용 자기완결 dist(`index.js`·`daemon.js`·`inspector.iife.js`, 런타임 `workspace:` 의존 0). CLI 로직 복제 금지.
- **FR-17 (타 프로젝트 원커맨드 온보딩 `pnpm csspicker <project-dir>`, T-11 [P1], D-08)**:
  - 루트 `package.json`에 `"csspicker": "node packages/cli/dist/bin.js"` 스크립트를 추가해 npm 레지스트리 미배포·전역 설치 상태에서도 체크아웃 루트에서 로컬 실행할 수 있다(1회 `pnpm install && pnpm build` 전제).
  - 루트에서 `pnpm csspicker <project-dir>` 하나로 실행한다. `<project-dir>`는 cwd 기준 또는 절대 경로이며 필수 인자다(미지정 시 usage 오류·Exit 2, 디렉터리 부재 시 오류 메시지 1줄·Exit 1). 기존 dev 옵션(`--port`·`--daemon-port`·`--no-open`·`-- <dev-command>`)은 함께 전달할 수 있다.
  - 실행 순서: ① 대상 프로젝트 `vite.config.*`(`vite.config.ts`·`.js`·`.mts`·`.mjs`) 자동 패치 — 기존 `runInit`·`patchViteConfigSource`(`packages/cli/src/init.ts`) 로직을 재사용해 `apply: 'serve'` dev 전용 인라인 플러그인(`__csspickerDevInject`, `csspicker:init` 마커)을 멱등하게 1회 삽입한다. 이미 적용된 경우 파일을 변경하지 않고 기존 안내(`already initialized`) 후 다음 단계로 진행한다. `index.html`은 수정하지 않는다. ② 데몬 자동 기동/재사용 — 기존 `ensureDaemon`으로 미기동 시 기동하고 이미 실행 중이면 재사용한다(마스터 토큰은 stdout·로그·오류 메시지에 0건). ③ 대상 프로젝트 dev 서버 실행 — 대상 디렉터리를 기준으로 기존 `startViteDev` 래퍼(또는 전달된 `--` dev 명령)를 실행하고 `/__csspicker/*` same-origin 프록시·인스펙터 주입을 사용한다. ④ 준비되면 OS 기본 브라우저로 대상 dev URL을 열어(`openBrowser`, `--no-open` 시 생략) 브라우저에서 인스펙터 패널이 자동 표시되게 한다.
  - 대상 프로젝트에 `vite.config.*`가 없으면 `index.html` 자동 패치로 대체하지 않고 기존 안내 1줄 출력 후 비파괴 종료(Exit 1)한다. 대상 프로젝트 `package.json`·의존성은 변경하지 않으며 별도 패키지 설치가 필요 없다.
  - 기존 `csspicker init`·`csspicker dev`(및 인자 없는 `csspicker`)의 동작·출력 계약은 불변이다. 내부 로직은 기존 함수를 재사용하며 복제 구현을 만들지 않는다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (보안 불변식)**: 데몬 `127.0.0.1` 바인딩(`AGENTS.md §4-6`), Host 허용은 루프백 이름 3종 + 정확한 포트, 마스터 페어링 토큰은 브라우저(HTML·JS·응답 바디·콘솔·`window`·스토리지)·기동 배너·로그·stdout에 0건, 부트스트랩 토큰도 클로저 외 노출 0건, 비루프백 Origin/Referer의 `/inspector.js`·`/auth/bootstrap`·API·WS는 `403`, 토큰 비교 `tokensEqual`.
- **NFR-2 (누구나 쉽게)**: 사용자 조작은 1회 빌드·데몬 1명령·script 1줄뿐. 페어링 코드·Extension·토큰·환경변수·대상 프로젝트 패키지 설치 0건.
- **NFR-3 (대상 페이지 무간섭)**: 데몬 유무와 무관하게 대상 앱 동작·레이아웃·전역 변수 오염 0(Shadow DOM 격리, 싱글톤 가드 외 전역 추가 금지). 데몬 연결 실패 안내는 세션당 1회.
- **NFR-4 (정적 불변식·코드 규약)**: `scripts/verify-invariants.mjs` 5종 준수, `as const` 유니언·`import type`·NodeNext `.js`·named export(`AGENTS.md §4-3·§4-4`).
- **NFR-5 (호환·환경)**: Node `>=22.12`, Chrome·Safari·Firefox 최신(Shadow DOM v1), macOS(darwin) 실측, teraplan Vite 8(`^8.3.5`)·React 19(`^19.2.7`).
- **NFR-6 (인코딩·고지)**: UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space(`AGENTS.md §2`), 신규 외부 의존 시 `THIRD_PARTY_NOTICES.md`(`AGENTS.md §3`).

## 6. 인터페이스 · 데이터 스키마

### 6.1 사용자 계약 — script 한 줄 (확정)
```html
<!-- 기본 -->
<script src="http://127.0.0.1:49152/inspector.js"></script>
<!-- localhost 표기 허용 -->
<script src="http://localhost:49152/inspector.js"></script>
```
- 기본 스니펫은 `defer`/`onerror` 없음(D-07 ④). 선택 확장형(README 선택 안내 전용, FR-13·D-07 ⑤): `<script src="http://127.0.0.1:49152/inspector.js" onerror="console.info('[CSSPicker] daemon is not running — start it with: pnpm daemon')"></script>`.
- Vite 프로젝트 build 잔존 0 형태(teraplan 적용 방식, D-07 ①): `vite.config.ts` `plugins`에 `{ name: 'csspicker-inspector', apply: 'serve', transformIndexHtml: () => [{ tag: 'script', attrs: { src: 'http://127.0.0.1:49152/inspector.js' }, injectTo: 'head' }] }`.

### 6.2 데몬 HTTP / WS 계약 (기존 유지 + Host 확장 — 확정)
| 경로 | 메서드 | 인증 | 보안 검증 | 응답 |
| :--- | :--- | :--- | :--- | :--- |
| `/inspector.js` | `GET` | 불필요 | Host(§6.3) + 비루프백 `Origin`/`Referer`·외부 `cross-site` 차단 | `200` JS / 번들 부재 `503` |
| `/auth/bootstrap` | `POST` | 불필요 | Host + 루프백 `Origin` 필수 | `200` `BootstrapTokenResponse`(`token`·`originKey`·`expiresAt`) |
| `/changes` 등 기존 API, `/ws` | 기존 | 마스터 또는 Origin 일치 부트스트랩 토큰 | Host + 루프백/Extension Origin | 기존 계약 |

### 6.3 데몬 Host 허용 (확정)
| Host 헤더 | 결과 |
| :--- | :--- |
| `127.0.0.1:<port>` | 허용(기존) |
| `localhost:<port>` (대소문자 무시) | 허용(신규) |
| `[::1]:<port>` | 허용(신규) |
| 포트 불일치·포트 생략·기타 호스트 | `403` |

### 6.4 데몬 기동 출력 (확정 형식, 문구 세부는 구현 시 확정)
```text
CSSPicker daemon listening on http://127.0.0.1:<port>
Paste this into your page's <head>:
  <script src="http://127.0.0.1:<port>/inspector.js"></script>
(Chrome Extension) Pair once (the code expires in 60 seconds):   # TTY만, 보조 위치
  http://127.0.0.1:<port>/pair?code=<one-time-code>
```
- **예외(D-07 ③)**: Extension 호환을 위해 TTY 페어링 코드 자동 발급·1회 출력은 유지하되 반드시 스니펫 블록 **뒤** 보조 위치에 둔다(비TTY는 `csspicker-daemon pair` 안내만, 코드 0건). 토큰 원문은 어떤 경우에도 0건. 기존 CLI(`packages/cli`) 출력 계약은 불변.

### 6.5 데몬 1명령 (확정, D-07 ②)
- 전제: CSSPicker 루트에서 `pnpm install && pnpm build` 1회.
- 기동: 루트 `pnpm daemon` — 루트 `package.json` `"daemon": "node scripts/daemon.mjs"`, 신규 `scripts/daemon.mjs`는 `packages/daemon/dist/bin.js`를 실행(stdio 상속, 종료 코드 전달, 미빌드 시 `pnpm build` 안내 1줄·exit 1). 인스펙터 번들은 `server.ts:115` 기본 모노레포 경로로 자동 해석(환경변수 불필요). README·배너 표기 동일. `scripts/daemon.mjs`도 `scripts/verify-invariants.mjs` 대상(`process.cwd()` 대신 `import.meta.url` 기준 경로).

### 6.6 공유 계약 영향 (확정)
- `packages/shared` 스키마·상수 변경 **없음**(import만). Host 허용 목록은 데몬 내부 구현 상수.
- 불가피한 변경 시 `AGENTS.md §4-2`에 따라 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선행 갱신 + 범위 밖 공용 계약 변경으로 사용자 승인 선행.

### 6.7 보조 경로 `csspicker()` (T-10, 초안 → 착수 시 확정)
```ts
export interface CsspickerPluginOptions {
  readonly dataSource?: boolean | CsspickerDataSourceOptions; // 기본 true
  readonly daemonPort?: number; // 기본 DEFAULT_PORT = 49152
  readonly enabled?: boolean; // 기본 true
}
export function csspicker(options?: CsspickerPluginOptions): Plugin[];
```
- same-origin 경로: `/__csspicker/inspector.js`·`/__csspicker/api/*`·`/__csspicker/ws`(기존 CLI 계약), 인스펙터는 `authMode: 'proxy'` 자동 선택.
- 참조 방식(teraplan 등): `npm install -D ../CSSPicker/packages/vite-plugin` → `"@csspicker/vite-plugin": "file:../CSSPicker/packages/vite-plugin"`(형제 디렉터리 상대 경로, 재빌드 시 링크로 즉시 반영). teraplan의 주 검증·유지 방식은 §FR-15 script 1줄이며 T-10 적용은 별도 사용자 지시 시에만.

### 6.8 용어 · 기각 접근
- **주 진입 경로**: 데몬 1명령 + `<script src>` 한 줄. 타 프로젝트는 루트 원커맨드 `pnpm csspicker <project-dir>`(T-11, D-08). 보조: `csspicker()` Vite 플러그인(T-10), `npx csspicker`(로컬 빌드), Chrome Extension(레거시).
- **기각/격하**: vite-plugin 1줄 주 경로(1차 확정안 — Vite 한정·패키지 참조 필요로 보조 격하), CLI 래퍼만 유지(npm 미배포), 클라이언트 `127.0.0.1` 강제(Host 불일치 재발), README 유지 후 배포 대기, D-01~D-03 기각안.

### 6.9 루트 원커맨드 온보딩 (T-11, D-08 — 착수 시 확정)
```sh
pnpm csspicker ../teraplan            # 루트 package.json "csspicker": "node packages/cli/dist/bin.js"
pnpm csspicker ../teraplan --no-open  # 브라우저 자동 열기 생략
```
- CLI 문법: `csspicker <project-dir> [dev 옵션...]` — `--port <n>`·`--daemon-port <n>`·`--no-open`·`-- <dev-command...>` 전달 허용.
- 실행 계약: ① 대상 `vite.config.*` 멱등 패치(기존 `patchViteConfigSource`·`csspicker:init` 마커, `index.html` 미수정) → ② `ensureDaemon` 자동 기동/재사용 → ③ 대상 디렉터리 기준 `startViteDev`(또는 `--` dev 명령) → ④ `openBrowser(handle.url)`.
- 대상 프로젝트 `package.json`·의존성 변경 0건·별도 패키지 설치 0건·`packages/shared` 변경 0건. 기존 `csspicker init`·`csspicker dev` 계약 불변.

## 7. 예외 · 엣지 케이스
- **E-1 (데몬 미기동)**: script 로드 실패 → 페이지 정상, 브라우저 네트워크 오류 1건 + (확장형 스니펫 시) `console.info` 안내 1줄(FR-13).
- **E-2 (로드 후 데몬 종료·재시작)**: API/WS 실패 → 백오프 재연결, 재시작 후 `401`이면 부트스트랩 재발급 1회 → 성공 시 정상 복귀, 패널만 상태 표시(예외 전파 0).
- **E-3 (토큰 만료 TTL 15분)**: 만료 전/후 자동 재발급, 연속 실패 시 무한 루프 금지.
- **E-4 (포트 폴백 `49153~49161`)**: 고정 스니펫(`49152`)은 실패 → 배너가 실제 포트 스니펫을 출력하고 경고 1줄(“기본 포트 점유: 스니펫 포트를 바꾸세요”).
- **E-5 (IPv6 dev 서버 `[::1]:5173`)**: Origin `http://[::1]:5173` → `isLoopbackWebOrigin` 통과, 부트스트랩 `originKey` 귀속 정상.
- **E-6 (LAN 노출·비루프백 Origin)**: `http://192.168.0.10:5173` 등에서 로드 시 `/inspector.js`·`/auth/bootstrap` `403` → 패널 미표시, 페이지 무해.
- **E-7 (HTTPS 대상 앱)**: `https://localhost:*`에서 `http://127.0.0.1` script는 Mixed Content로 차단될 수 있음 → 범위 밖, README에 `npx csspicker`/T-10 대안 1줄.
- **E-8 (엄격 CSP `script-src 'self'`)**: 외부 script 차단 → README에 CSP 예외(`http://127.0.0.1:49152`) 또는 same-origin 대안 안내.
- **E-9 (script가 프로덕션 빌드에 포함)**: 정적 `index.html`에 직접 넣은 script는 `vite build` 산출물에도 남는다(배포 페이지에서는 데몬 `403`(E-6)·연결 불가로 기능 0이나 방문자 브라우저에 실패 요청 1건). → **teraplan은 D-07 ①(dev 전용 `apply: 'serve'` 인라인 플러그인)으로 해소**해 산출물 잔존 0을 AC-9로 검증한다. 일반 사용자에게는 README에 "정적 HTML 직접 삽입은 개발 전용 — 배포 전 제거, Vite는 dev 전용 인라인 플러그인 또는 T-10" 안내.
- **E-10 (중복 로드)**: script 2회·CLI `init` 스니펫·T-10 주입 공존 시 싱글톤 가드로 1회만 마운트.
- **E-11 (Host 확장과 `/pair`)**: `checkHostOnly`도 `localhost`/`[::1]` 허용되지만 `/pair`의 기존 코드·Origin 검증 불변, DNS rebinding 시 Host는 공격자 도메인이라 `403` 유지.
- **E-12 (데몬 이미 실행 중에서 1명령 재실행)**: `DaemonAlreadyRunningError` 안내 + 실행 중 포트 스니펫 재출력, 종료 코드 규칙은 기존 유지.
- **E-13 (원커맨드 대상 예외, T-11)**: `<project-dir>` 미지정 → usage·Exit 2 / 대상 디렉터리 부재·`vite.config.*` 미존재 → 파일 수정 0·안내 1줄·Exit 1(`index.html` 자동 패치 대체 금지) / 이미 `csspicker:init` 패치됨 → 재패치 0(diff 0) 후 dev 기동 계속 / 데몬 이미 실행 중 → `ensureDaemon` 재사용 / 대상 프로젝트에 `vite` 미설치 → `startViteDev` 오류 메시지 1줄·Exit 1.

## 8. 수용 기준 (AC-n)
- **AC-1 (기존 기반 회귀 0)**: `pnpm lint`·`pnpm typecheck`·`pnpm test`·`pnpm build`가 Exit 0, CLI·데몬·embed·Extension 기존 테스트 무변경 통과(`packages/shared` 무변경 확인).
- **AC-2 (script 한 줄 무페어링)**: 정적 HTML 테스트 페이지(임의 루프백 포트)에 `<script src="http://127.0.0.1:49152/inspector.js"></script>` 1줄 → 패널 표시, 요소 선택 → 스타일 편집 → 데몬 변경 큐(`list_pending_changes`) 전달 성공. 페어링 코드 입력·Extension 0건. `localhost:49152` 표기도 동일 결과.
- **AC-3 (자동 재발급)**: 단위/통합 테스트로 토큰 만료·`401`·데몬 재시작 시 `/auth/bootstrap` 재호출 후 요청 재시도·WS 재연결 성공, 연속 실패 시 재시도 횟수 상한 준수.
- **AC-4 (데몬 1명령·스니펫 안내)**: README의 1명령 실행 시 출력에 붙여넣기 `<script src="http://127.0.0.1:<port>/inspector.js"></script>`(기본형: `defer`·`onerror` 없음)가 페어링 안내보다 **먼저** 출력되고 토큰 원문 0건, TTY 페어링 코드는 스니펫 뒤 보조 위치에만·비TTY 0건(D-07 ③, 배너 단위 테스트 + 출력 순서·문자열 검사). README의 1명령은 `pnpm daemon`.
- **AC-5 (데몬 Host 허용)**: Host `127.0.0.1:<port>`·`localhost:<port>`·`LOCALHOST:<port>`·`[::1]:<port>` 허용(`GET http://localhost:49152/inspector.js` → `200`), `evil.example:<port>`·`127.0.0.2:<port>`·`localhost:<다른포트>`·포트 생략 `403`(단위 테스트). 리슨 `127.0.0.1` 유지.
- **AC-6 (미기동 무해화)**: 데몬 정지 상태에서 script 포함 페이지 로드 시 앱 정상 렌더·앱 콘솔 오류 0(네트워크 오류 1건 제외), 확장형 스니펫이면 `console.info` 안내 1줄. 로드 후 데몬 종료 시 uncaught 예외 0.
- **AC-7 (보안)**: 비루프백 Origin(`https://evil.example`)의 `/inspector.js`·`/auth/bootstrap`·API·WS `403`, 마스터 토큰이 브라우저 응답·DOM·콘솔·`window`·스토리지·배너에 0건.
- **AC-8 (README)**: 첫 시작 절차가 원커맨드 우선("1회 빌드 → `pnpm csspicker <project-dir>`")으로 안내되고 수동 3단계("1회 빌드 → `pnpm daemon` → script 한 줄" 또는 Vite dev 전용 인라인 플러그인)가 함께 병기되며 npm 미배포·로컬 실행법·프로덕션 제거 주의·HTTPS/CSP 대안이 기재되고 실행 불가한 `npx csspicker` 단독 안내 0건, `node scripts/verify-docs.mjs` Exit 0.
- **AC-9 (teraplan 실측·유지)**: teraplan `vite.config.ts`에 dev 전용 인라인 플러그인 추가(`index.html` 무변경), `pnpm daemon` + `npm run dev`(`[::1]:5173`)에서 패널 표시·요소 선택·스타일 편집·큐 전달·앱 콘솔 에러 0건을 브라우저(`ego-browser → Aside MCP → Playwright`)로 확인. `npm run build` 산출물 `dist/`에 `inspector.js` 문자열 0건. 검증 후 플러그인 유지(`git -C /Users/dev-juhee/dev-Joy/teraplan status`에 `vite.config.ts`만 변경 잔존), teraplan 커밋 0건, 변경 사실 사용자 보고.
- **AC-10 (보조 T-10, 착수 시에만 적용)**: `csspicker()` 1줄로 `/__csspicker/inspector.js` 1회 주입·데몬 자동 기동/재사용·프록시 토큰 비노출·`vite build` 산출물 `__csspicker` 0건·`file:` 설치 Exit 0. 미착수 시 intent 완료 판정에서 제외(`[-]` 취소 사유 기록).
- **AC-11 (원커맨드 온보딩, T-11)**: 루트 `package.json` `csspicker` 스크립트와 CLI positional `<project-dir>`로 ① 대상 `vite.config.ts`가 `__csspickerDevInject` dev 전용 플러그인으로 1회 패치되고 `index.html`은 무변경 ② 재실행 시 `vite.config.ts` diff 0(멱등) ③ 데몬 자동 기동 및 이미 실행 중이면 재사용 ④ 대상 dev 서버 기동 후 `/__csspicker/inspector.js` 주입 경로와 `openBrowser` 호출 URL이 대상 URL임을 단위/통합 테스트로 확인(가능 시 브라우저 실측으로 패널 자동 표시 확인) ⑤ 대상 프로젝트 `package.json`·의존성 변경 0건 ⑥ 인자 미지정 Exit 2·대상 부재/`vite.config.*` 미존재 Exit 1·`index.html` 미수정 ⑦ 기존 `csspicker init`·`dev` 회귀 0·마스터 토큰 stdout/로그 0건.

## 9. 가정과 리스크

### 가정 및 확정 결정
- **D-01~D-03 (기존)**: 완료 기반 재구현 제외, 그룹 4/4 단일 intent, 프록시 + 수동 `<script src>` 부트스트랩 이중 경로.
- **확정 답변 3건(2026-12-15)**: 루프백 Origin·정적 서빙 기본 활성화, `<script src>`/`npx` 주 배포 전환, 포트 `49152`.
- **D-04 (2026-12-16 보정)**: 주 진입 = 프레임워크 무관 script 한 줄(무페어링·데몬 1명령 + 스니펫 안내·미기동 무해화·루프백 임의 포트), vite-plugin 자동 주입은 보조 T-10 [P2].
- **D-05**: 데몬 Host 루프백 `localhost`·`[::1]` 허용, 비루프백 차단·`127.0.0.1` 바인딩 불변.
- **D-06 (보정, D-08에서 구체화)**: README 원커맨드 `pnpm csspicker <project-dir>` 우선 + 수동/독립 흐름(데몬 1명령 + script 한 줄 또는 dev 전용 인라인 플러그인) 병기 기준.
- **D-07 (2026-12-16 사용자 결정)**: ① teraplan = `vite.config.ts` dev 전용 인라인 플러그인(`transformIndexHtml` script `<head>` 주입), build 잔존 0·유지·커밋 금지 ② 데몬 1명령 = 루트 `pnpm daemon`(`scripts/daemon.mjs`) ③ TTY 페어링 코드 자동 발급 유지·스니펫 뒤 보조 출력 ④ 기본 스니펫 `defer` 없음 ⑤ `onerror` 확장형은 README 선택 안내.
- **D-08 (2026-12-16 사용자 결정)**: 타 프로젝트 원커맨드 온보딩 `pnpm csspicker <project-dir>` — 대상 Vite 프로젝트 `vite.config.*` 자동 패치(기존 `init` 로직 재사용·멱등, `index.html` 미수정) + 데몬 자동 기동/재사용 + 대상 dev 서버 실행 + 브라우저 인스펙터 자동 표시, 루트 `package.json` `csspicker` 스크립트·npm 미배포 로컬 실행·대상 프로젝트 별도 패키지 설치 0건.
- **가정**: 사용자는 CSSPicker 체크아웃(`/Users/dev-juhee/dev-Joy/CSSPicker`)에서 1회 빌드 후 데몬을 실행한다(npm 배포 없음).

### 리스크 및 대응
- **R-1 (Host 확장 — 보안)**: Host 검증은 DNS rebinding 방어선 → 루프백 이름 3종 + 정확 포트 한정, Origin·토큰 불변, 비루프백 Host `403` 단위 테스트 고정.
- **R-2 (부트스트랩 토큰 발급의 남용)**: 루프백 Origin이면 누구나 단기 토큰을 받을 수 있음(로컬 다른 dev 앱 포함) → 기존 Origin 귀속(`originKey`)·TTL 15분·비루프백 차단 유지, 로컬 루프백 신뢰 모델을 README 보안 절에 명시.
- **R-3 (프로덕션 포함 — E-9)**: 정적 HTML 직접 삽입 시 배포물 포함 → teraplan은 D-07 ① dev 전용 인라인 플러그인으로 해소(AC-9 검증), 일반 사용자는 README 안내·T-10(build no-op).
- **R-4 (포트 폴백 시 고정 스니펫 실패)**: 배너 실제 포트 안내·경고(E-4).
- **R-5 (HTTPS/CSP 환경)**: 범위 밖, 대안 안내(E-7·E-8).
- **R-6 (기존 체크박스 미갱신)**: T-01~T-05는 T-05/T-06 검증 결과로만 체크 전환(근거 없는 일괄 체크 금지).
- **R-7 (원커맨드 대상 설정 자동 패치, T-11)**: 대상 프로젝트 `vite.config.*` 직접 수정·`index.html` 오염 위험 → 기존 `patchViteConfigSource` 멱등 마커(`csspicker:init`)·`vite.config.*`만 패치·`index.html` 무수정·`unsupported`/미존재 시 무수정 안내·Exit 1, 대상 `package.json`·의존성 변경 0건.

### 인계 충실성 대조표 (11범주 × intent / spec / plan)

| 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:`(공통) + `- 원 요구(2026-12-16 추가·보정):` | §1 원 요구 2건 | §2 Step 개요 | 통과 |
| ② 문제·영향 | `## 문제` (2026-12-16 재정의) | §1 현재 상태, §2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` (D-04 script 한 줄 + D-08 원커맨드 온보딩) | §1 목표, §4 FR-10~FR-17, §8 AC-1~AC-11 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `- 참조:` (`README.md:65-73`, `packages/cli/package.json:2-5`, `packages/vite-plugin/src/index.ts:34-68`, `packages/cli/src/init.ts:13,29-46,51,209`, `packages/cli/src/cli.ts:104,180`, `packages/cli/src/args.ts:155`, `packages/cli/src/vite-dev.ts:92-108`, `packages/cli/src/daemon.ts:81-127,221`, `packages/cli/src/proxy.ts:38,112,288`, `packages/daemon/src/security.ts:51-52`, `packages/daemon/src/bin.ts:83-114`, `packages/daemon/src/startup-banner.ts:19-41`, `packages/extension/embed/config.ts:118-121`, `packages/extension/embed/auth-client.ts:98-151` 등) | §3 (±0행 재확인) | §2 Step 대상 파일 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (토큰 비노출, 무페어링, 미기동 무해, Host 한정, shared 무변경 지향, teraplan dev 전용 플러그인·build 잔존 0·커밋·원복 금지, `index.html` 미수정·대상 패키지 설치 0) | §5 NFR-1~NFR-6, §6.6, §7 | §4, §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-08:` (D-04 보정, D-07 사용자 결정 5건, D-08 사용자 선택 A) | §6.8, §9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` + 제약(teraplan) | §2 Out-of-scope | §5 | 통과 |
| ⑧ 용어·표기·기각 접근 | D-04~D-06 폐기/격하 대안, 확정 답변 3건 | §6.8 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (teraplan Vite 8·React 19·npm·`[::1]:5173`; 모노레포) | §3, §5 NFR-5, §7 E-5 | §2 Step 5, §4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(3건 확정), 참조 실측(T-05/T-06 미수행) | §9, §10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시(2026-12-16 보정):` + 기존 인계 지시 + `T-11 [P1]` | §1 인계 지시 요약 | §2·§3·§6 | 통과 |

- **새 세션 모의 독해 판정**: 통과 — spec/plan만으로 script 한 줄 무페어링 보장·데몬 1명령/스니펫 배너·미기동 무해화·Host 허용·README·teraplan 실측/유지 절차와 검증 기준, T-11 원커맨드 온보딩(`pnpm csspicker <project-dir>` 대상 `vite.config.*` 멱등 패치·`index.html` 미수정·데몬 재사용·dev 기동·브라우저 열기)을 추가 질의 없이 착수할 수 있다(1명령 `pnpm daemon`·배너 순서·스니펫 기본형·teraplan 적용 형태·원커맨드 인자/예외 Exit 코드 확정, 배너 문구 세부만 구현 시 확정).

## 10. 미해결 질문 (Open questions)
- 없음
