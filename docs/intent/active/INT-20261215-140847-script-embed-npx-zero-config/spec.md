# Spec: <script src> Shadow DOM 인스펙터 번들 주입 모드 및 npx 원커맨드 Zero-Config 배포
- Intent: [INT-20261215-140847](intent.md) | Status: active | 작성일: 2026-12-15
- Intent updated_at: 2026-12-15T14:23:11+09:00

## 1. 개요
- **원 요구 및 출처**: 브라우저에서 개발 중인 F-E DOM 선택·스타일 편집·드래그 이동 변경사항을 로컬 브릿지 경유로 코딩 에이전트에 전달하고, `data-source` 빌드 플러그인·Headless CLI 실행·`<script src>`/`npx` 원커맨드 배포까지 확장하려는 제안 중 미구현 4개 영역(그룹 1~4)을 분해한 **그룹 4/4**이다(출처: 대화 요청, 공통 — `INT-20261215-140844`). 현행 Chrome Extension 수동 로드·데몬 수동 실행·페어링·수동 MCP 호출 등 다단계 온보딩 마찰을 해소하고, 설치·설정·적용 과정을 최소화한 Zero-Config 사용성을 최우선 목표로 한다.
- **목표**:
  1. `@csspicker/extension`의 순수 코어(`lib/overlay`, `lib/pick`, `lib/fiber`, `lib/preview`, `lib/diff`, `lib/plain-controls`, `lib/edit-store`, `components/*`)를 페이지 내 Shadow DOM 플로팅/도킹 패널 단일 IIFE 번들(`inspector.iife.js`)로 빌드한다.
  2. `@csspicker/daemon`에 신규 기본 포트 `49152`(`49152~49161`), 루프백 웹 Origin(`http://localhost:*`, `http://127.0.0.1:*`, `http://[::1]:*`) 기본 허용, `GET /inspector.js` 정적 서빙, 루프백 단기 부트스트랩 토큰 발급을 도입한다.
  3. 단일 `npx` CLI 패키지(`packages/cli`, `tsup`/`esbuild` 번들, 목표 500KB 미만)를 신설해 Dev Server 래핑(`createServer` + `transformIndexHtml` 자동 주입)·`/__csspicker/*` same-origin 프록시(서버 측 토큰 자동 첨부)·`init` 설정 자동 패치·단일 고정 포트 + `window.location.origin` 기반 멀티 프로젝트 라우팅을 제공한다.
  4. `<script src>`/`npx` 모드를 **주 배포 경로로 완전 전환**하고 기존 Chrome Extension(`@csspicker/extension` WXT 엔트리포인트)은 유지보수 최소화/단계적 축소 상태로 공존·관리한다.
- **인계 지시 요약**: `<script src>` 단독 수동 삽입 경로와 `npx` Dev 래퍼 자동 주입 경로를 모두 수용하는 단일 번들/포트 계약을 정의하고, 기존 Chrome Extension과의 공존·공유 코드 분리 전략을 명확히 한다.

## 2. 범위 (In-scope / Out-of-scope)

### In-scope
- **공유 계약 및 포트 정책 갱신 (`@csspicker/shared`, `INT-20261204-014556` §6)**:
  - `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 공유 계약 선행 갱신(`AGENTS.md §4.2`).
  - 기본 포트 `DEFAULT_PORT = 49152`, 포트 범위 `PORT_RANGE_END = 49161` 도입(전환기 호환용 `LEGACY_DEFAULT_PORT = 19520`, `LEGACY_PORT_RANGE_END = 19529` 상수 유지).
  - 단기 부트스트랩 토큰 응답 스키마(`BootstrapTokenResponse`) 및 정적 서빙/프록시 경로 상수 정의.
- **Shadow DOM 인스펙터 IIFE 번들 (`@csspicker/extension`)**:
  - 기존 순수 코어와 `components/*`를 재사용하는 `embed/` 엔트리포인트, 인메모리 메시징 어댑터, 플로팅/도킹 Shadow DOM 패널 셸 구현.
  - `chrome.debugger` 기반 CDP 에뮬레이션(Light/Dark·Mobile 390) 기능의 스크립트 모드 비활성화/숨김 처리 및 `:hover` 고정 `stylesheet-clone` 폴백 전용 연결.
  - Tailwind v4(`tailwindcss ^4.3.5`) 스타일을 `no-inner-html` 불변식을 준수해 Shadow DOM에 주입하는 단일 `inspector.iife.js` 빌드 파이프라인 구축.
  - 기존 WXT 엔트리포인트(`entrypoints/*`)는 공유 코어를 그대로 참조하되 신규 기능 추가를 중단하는 유지보수 최소화 모드 유지.
- **데몬 정적 서빙 · 루프백 CORS · 단기 부트스트랩 토큰 (`@csspicker/daemon`)**:
  - 루프백 웹 Origin(`http://localhost:*`, `http://127.0.0.1:*`, `http://[::1]:*`) + 기존 `chrome-extension://<32자>` Origin 기본 허용(비루프백 외부 Origin 차단 유지).
  - `GET /inspector.js` 정적 서빙 라우트(기본 활성화, 비동기 로드/기동 시 메모리 캐시, `Referer`/`Sec-Fetch-Site` 루프백 검증).
  - `POST /auth/bootstrap` 단기·Origin 귀속 부트스트랩 토큰 발급 및 `authorizeCredentials`/`ws-hub` 검증 연동(`tokensEqual` 상수 시간 비교).
  - `127.0.0.1:49152` 단일 고정 포트 + `window.location.origin` (`normalizeOriginKey`) 기반 멀티 프로젝트 라우팅 검증.
- **단일 `npx` Zero-Config CLI 패키지 (`packages/cli`)**:
  - `npx csspicker`(Dev 래퍼 실행) 및 `npx csspicker init`(설정 자동 패치) 서브커맨드 구현.
  - Vite Dev Server 래핑(`createServer` + `transformIndexHtml` 스크립트 자동 주입) 및 범용 Dev Server HTTP/WS 리버스 프록시 래핑(`text/html` 응답 자동 주입).
  - `/__csspicker/inspector.js` · `/__csspicker/api/*` · `/__csspicker/ws` same-origin 프록시 마운트 및 서버 측 페어링 토큰 자동 첨부.
  - `tsup`/`esbuild` 기반 단일 CLI 번들 빌드(목표 500KB 미만) 및 루트/워크스페이스 배포 메타 정비.

### Out-of-scope
- DOM 드래그 이동 기능(그룹 1: `INT-20261215-140844`).
- `data-source` 빌드 플러그인 자체 구현(그룹 2: `INT-20261215-140845`, `packages/vite-plugin` — 향후 선택적 결합 가능).
- Headless CLI 실행 모드(그룹 3: `INT-20261215-140846`).
- 기존 완료 기반 재구현(Chrome Extension MV3 기반, React 16~19 Fiber + Source Map 역매핑, Local Bridge Daemon `127.0.0.1` 기본 아키텍처, MCP stdio 서버 도구 5종, 스타일 편집 UI 자체 — D-01).
- npm 레지스트리 실제 퍼블리시 실행 및 CI 배포 파이프라인 구축(로컬 `npm pack`/`npx` 실행 검증까지 포함).
- Chrome Extension 코드 즉시 삭제(유지보수 최소화/단계적 축소 정책에 따라 기존 테스트·빌드 회귀 방지 유지).

## 3. 영향 시스템 · 모듈 · 데이터

| 구분 | 실존 경로:라인 (±0행 검증) | 역할 및 변경 내용 |
| :--- | :--- | :--- |
| **루트 모노레포** | `package.json:1-9` (`"name": "csspicker"`, `"version": "0.1.182"`, `"private": true`, `"type": "module"`, `"packageManager": "pnpm@10.26.1"`, `"engines": { "node": ">=22.12" }`), `pnpm-workspace.yaml:1-3`, `tsconfig.base.json:1-13` | 신규 `packages/cli` 추가(패키지명 `csspicker` 확보 시 루트 `"name"`을 `"csspicker-monorepo"`로 정비), 루트 빌드/테스트 스크립트 연동 |
| **공유 계약 SSOT** | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 | `AGENTS.md §4.2`에 따라 포트(`49152~49161`)·정적 서빙·부트스트랩 토큰 스키마를 코드 수정 전 선행 갱신 |
| **공유 상수/스키마** | `packages/shared/src/constants.ts:2-11` (`DAEMON_HOST = '127.0.0.1'`, `DEFAULT_PORT = 49152`, `PORT_RANGE_END = 49161`, `LEGACY_DEFAULT_PORT = 19520`, `LEGACY_PORT_RANGE_END = 19529`, `EMBED_PROXY_PREFIX = '/__csspicker'`, `EMBED_SCRIPT_PATH = '/inspector.js'`, `AUTH_BOOTSTRAP_PATH = '/auth/bootstrap'`, `BOOTSTRAP_TOKEN_TTL_MS = 15 * 60 * 1000`), `packages/shared/src/normalize/origin-key.ts:16-32` (`normalizeOriginKey`) | `DEFAULT_PORT = 49152`, `PORT_RANGE_END = 49161`, 레거시 포트 상수 및 부트스트랩 토큰/프록시 경로 상수·Zod 스키마 추가 |
| **데몬 보안/인증** | `packages/daemon/src/security.ts:45,67-120` (intent 인용 `36,46-70` 사전 기준선 보정; `45` `EXTENSION_ORIGIN_PATTERN`, `67-68` `isAllowedOrigin`, `71-88` `isStaticInspectorRequestAllowed`, `91-98` `isBootstrapRequestAllowed`, `100-120` `authorizeCredentials`), `packages/daemon/src/bootstrap-tokens.ts:35-93` (`createBootstrapTokenStore`) | 루프백 웹 Origin(`localhost`/`127.0.0.1`/`[::1]`) 기본 허용, `Referer`/`Sec-Fetch-Site` 검증 헬퍼, 단기 부트스트랩 토큰 저장·만료·`tokensEqual` 검증 추가 |
| **데몬 라우터/WS/포트** | `packages/daemon/src/server.ts:326-337` (`createRouter`, `createStaticInspectorRoutes`·`createAuthBootstrapRoutes` 등록), `packages/daemon/src/routes/static-inspector.ts:46-73` (`createStaticInspectorRoutes`), `packages/daemon/src/routes/auth-bootstrap.ts:8-30` (`createAuthBootstrapRoutes`), `packages/daemon/src/port-allocator.ts:33-58`, `packages/daemon/src/config.ts:72-106` (`resolveDaemonConfig`), `packages/daemon/src/runtime-file.ts:10-116`, `packages/daemon/src/ws-hub.ts:52-178` | `createStaticInspectorRoutes`(`GET /inspector.js`) 및 `createAuthBootstrapRoutes`(`POST /auth/bootstrap`) 등록, `ws-hub` 부트스트랩 토큰·루프백 Origin 검증 연동, `DEFAULT_PORT = 49152` 반영 |
| **MCP 서버** | `packages/mcp-server/src/runtime-discovery.ts:73-114`, `packages/mcp-server/src/daemon-client.ts:119-402` | `runtime.json` 동적 포트 읽기 유지(하드코딩 없음), 신규 포트 `49152` 호환 회귀 확인 |
| **인스펙터 코어 & Extension** | `packages/extension/entrypoints/background.ts:24-95` (intent 인용 `23-92` 보정), `packages/extension/entrypoints/sidepanel/App.tsx:95-148,420-440`, `packages/extension/lib/overlay/host.ts:4-36`, `packages/extension/lib/debugger/preview-emulation.ts:9-202` (intent 인용 `9-80` 보정), `packages/extension/components/EditPanel.tsx:46-47,210-219` (intent 인용 `41` 보정), `packages/extension/components/PreviewEmulationToggle.tsx:15-16,39-122`, `packages/extension/lib/daemon-client/probe.ts:28-39` | `embed/` IIFE 엔트리·인메모리 메시징 어댑터·Shadow DOM 플로팅/도킹 패널·`authMode`(`proxy`/`bootstrap`) 클라이언트 추가; `EditPanel`/`PreviewEmulationToggle`의 CDP 미지원 분기 연결; `probe.ts` 신규 포트 `49152~49161` 우선 탐색 |
| **신규 CLI 패키지** | `packages/cli/` (신규) | `csspicker` CLI 진입점(`dev` 래퍼·`init` 자동 패치·데몬 자동 기동·`/__csspicker/*` same-origin HTTP/WS 프록시·Vite `createServer`/`transformIndexHtml` 주입·`tsup`/`esbuild` 번들) |
| **정적 불변식 스크립트** | `scripts/verify-invariants.mjs:10-90` | `packages/cli` CLI 진입점 `process.cwd()` allowlist 등록 및 신규 패키지 대상 5대 불변식 검증 유지 |
| **공통 자산/라이선스** | `docs/code-asset-index/COMPONENTS.md`, `THIRD_PARTY_NOTICES.md` | 신규 외부 의존성(`tsup`/`esbuild` 등) 도입 시 `THIRD_PARTY_NOTICES.md` 고지 갱신 |

## 4. 기능 요구사항 (FR-n)

- **FR-1 (공유 계약 및 포트 `49152` 전환)**:
  - `INT-20261204-014556` §6과 `@csspicker/shared`의 기본 데몬 포트를 `49152` (`PORT_RANGE_END = 49161`)로 전환한다.
  - `packages/daemon`의 포트 할당(`port-allocator.ts`)과 `packages/extension/lib/daemon-client/probe.ts`는 `49152~49161`을 우선 사용하고, `packages/mcp-server`는 `~/.csspicker/runtime.json`을 통해 동적 포트를 자동 발견한다.
- **FR-2 (Shadow DOM 인스펙터 단일 IIFE 번들 `inspector.iife.js`)**:
  - `@csspicker/extension`의 순수 코어(`lib/overlay`, `lib/pick`, `lib/fiber`, `lib/main-world`, `lib/preview`, `lib/diff`, `lib/plain-controls`, `lib/edit-store`, `lib/daemon-client`, `lib/document-target`, `lib/fingerprint`, `lib/selector`, `lib/style`, `lib/hover-pin/stylesheet-clone.ts`, `components/*`)를 재사용해 단일 IIFE 번들 `inspector.iife.js`를 빌드한다.
  - 페이지 DOM과 완전히 격리된 Shadow DOM(`attachShadow({ mode: 'open' })`, `OVERLAY_Z_INDEX = 2_147_483_647`)에 토글 버튼(FAB)과 플로팅/도킹 전환 가능 패널을 마운트하며, 패널 호스트 요소는 요소 피킹 대상에서 제외한다.
  - `chrome.runtime`/`chrome.tabs`/`chrome.sidePanel`/`chrome.storage.session` 의존을 대체하는 인메모리 메시징 어댑터를 구현해 Chrome·Safari·Firefox 등 표준 브라우저에서 동일하게 동작하도록 한다.
- **FR-3 (CDP 미지원 기능 분기 및 `:hover` 폴백)**:
  - 스크립트 주입 모드에서는 `chrome.debugger` 기반 에뮬레이션(`preview-emulation.ts`, `PreviewEmulationToggle.tsx`의 Light/Dark·Mobile 390)을 숨김 또는 비활성화(미지원 안내 툴팁) 처리한다.
  - `:hover` 고정은 기존 `packages/extension/lib/hover-pin/stylesheet-clone.ts` 폴백만 사용한다.
- **FR-4 (데몬 루프백 Origin 허용 및 정적 번들 서빙 — 기본 활성화)**:
  - `packages/daemon/src/security.ts`의 `isAllowedOrigin`은 기존 `chrome-extension://<32자>` 외에 루프백 웹 Origin(`http://localhost[:port]`, `http://127.0.0.1[:port]`, `http://[::1][:port]`, 개발용 `https://localhost[:port]`, `https://127.0.0.1[:port]`)을 기본 허용한다. 비루프백 외부 Origin은 기존과 동일하게 거부(`403`)한다.
  - `packages/daemon/src/server.ts`에 `GET /inspector.js` 정적 서빙 라우트를 기본 활성화로 추가한다. 요청 헤더(`Referer`, `Sec-Fetch-Site`, `Origin`)가 비루프백 외부 출처이면 `403`으로 차단하고, 정상 요청에는 `application/javascript; charset=utf-8`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`로 `inspector.iife.js`를 반환한다.
- **FR-5 (수동 `<script src>` 단기 부트스트랩 토큰 인증)**:
  - 데몬에 `POST /auth/bootstrap` 라우트를 추가한다. 요청 `Origin`이 루프백 웹 Origin이고 `Sec-Fetch-Site`가 외부 `cross-site`가 아닌 경우에만 단기(기본 TTL 15분)·Origin 귀속(`originKey`) 부트스트랩 토큰을 메모리에 발급한다(마스터 `~/.csspicker/pairing-token`은 절대 노출하지 않음).
  - `authorizeCredentials`와 `ws-hub`는 마스터 페어링 토큰 외에 유효한(미만료 + 요청 `Origin`의 `originKey` 일치) 부트스트랩 토큰을 `tokensEqual`로 검증해 허용한다.
  - `inspector.iife.js`가 수동 `<script src="http://127.0.0.1:49152/inspector.js">` 경로(`authMode: 'bootstrap'`)로 로드되면 클로저 메모리에만 부트스트랩 토큰을 보관하고 만료 전 자동 갱신한다(`localStorage`/`sessionStorage`/`window` 전역 노출 금지).
- **FR-6 (`npx` Dev 래퍼 · same-origin 프록시 · 자동 주입)**:
  - `packages/cli`는 `npx csspicker` 실행 시 로컬 데몬(`127.0.0.1:49152`)을 자동 감지·기동하고 `~/.csspicker/runtime.json`과 `~/.csspicker/pairing-token`을 읽어 서버 측 메모리에 보관한다.
  - 프로젝트가 Vite 기반이면 Vite `createServer` + `transformIndexHtml` 훅으로 `<script src="/__csspicker/inspector.js" defer></script>`를 자동 주입하고, 기타 Dev Server(`-- <cmd>` 또는 자동 감지)는 로컬 리버스 프록시에서 `text/html` 응답의 `</head>`(없으면 `</body>`) 직전에 동일 `<script>` 태그를 자동 주입한다.
  - Dev Server/프록시에 `/__csspicker/inspector.js`, `/__csspicker/api/*`, `/__csspicker/ws` same-origin 프록시를 마운트하고, `/__csspicker/api/*` 요청과 `/__csspicker/ws` 업그레이드 시 **서버 측에서 마스터 페어링 토큰을 자동 첨부**해 데몬으로 전달한다(브라우저에 토큰 미노출).
- **FR-7 (`npx csspicker init` 설정 자동 패치)**:
  - `npx csspicker init` 실행 시 대상 프로젝트의 프레임워크·빌드 설정(`vite.config.{ts,js,mts,mjs}` 또는 정적 `index.html`)을 감지해 개발 전용 `<script src>` 또는 dev 미들웨어 스니펫을 멱등(중복 삽입 방지) 패치한다.
  - `--dry-run` 플래그로 실제 파일 쓰기 전 변경 예정 내역을 확인할 수 있으며, 대상 설정을 자동 판별할 수 없는 경우 1줄 `<script src="http://127.0.0.1:49152/inspector.js" defer></script>` 수동 안내를 출력한다.
- **FR-8 (단일 고정 포트 + 멀티 프로젝트 Origin 라우팅)**:
  - 서로 다른 로컬 포트(예: `http://localhost:3000`, `http://localhost:5173`)에서 실행 중인 복수 프로젝트가 단일 데몬(`127.0.0.1:49152`)에 동시 연결되어도 `window.location.origin` → `normalizeOriginKey` 기반으로 변경 큐(`ChangeStore`)와 `ProjectRootResolver`·`WorkspaceIsolationFilter`가 충돌 없이 격리 동작한다.
- **FR-9 (Extension 공존 및 공유 코드 분리 전략)**:
  - `@csspicker/extension`의 순수 코어(`lib/*`, `components/*`)를 단일 소스로 유지하고, 브라우저 확장 전용 코드(`entrypoints/*`)와 스크립트 주입 전용 코드(`embed/*`)를 어댑터 계층으로 명확히 분리한다.
  - 주 배포 경로를 `<script src>`/`npx`로 전환하되, 기존 Extension 빌드(`pnpm --filter @csspicker/extension build`)와 기존 테스트는 깨지지 않도록 회귀 무결성을 유지한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (번들 크기)**: `inspector.iife.js` 및 `packages/cli` 단일 배포 번들(tsup/esbuild)은 **500KB 미만**(minified 기준)을 목표로 하며 빌드 단계에서 번들 크기를 측정·보고한다.
- **NFR-2 (보안 불변식)**:
  - 데몬은 반드시 `127.0.0.1`에만 바인딩한다(`AGENTS.md §4.6`).
  - `~/.csspicker/runtime.json` 및 `~/.csspicker/pairing-token`은 권한 `0600`을 유지하며, 마스터 페어링 토큰은 로그·stdout·브라우저 JS·DOM·응답 바디·커밋에 절대 노출하지 않는다.
  - 비루프백 외부 Origin의 HTTP/WS/정적 서빙/부트스트랩 요청은 모두 `403 Forbidden`으로 차단한다.
  - 데몬·MCP 서버의 모든 토큰 비교는 `tokensEqual`(상수 시간 비교)을 사용한다(`scripts/verify-invariants.mjs` 규칙 5).
- **NFR-3 (정적 불변식 5종 준수 — `scripts/verify-invariants.mjs:10-90`)**:
  1. `process.cwd()` 호출 금지(`packages/cli` bin 진입점만 allowlist 예외 등록).
  2. `@csspicker/shared` 스키마 중복 선언 금지.
  3. `packages/daemon/src` 요청 경로 `*Sync` fs 호출 금지(`inspector.iife.js`는 기동 시 비동기 로드 또는 `fs/promises` 캐시 사용).
  4. 프로덕션 코드에서 `innerHTML`·`outerHTML`·`dangerouslySetInnerHTML`·`insertAdjacentHTML` 사용 금지(Shadow DOM CSS 주입은 `adoptedStyleSheets` 또는 `document.createElement('style')` + `textContent` 사용).
  5. 토큰 직접 동등 비교(`===`/`!==`) 금지.
- **NFR-4 (브라우저 호환성 및 환경)**:
  - 인스펙터 IIFE 번들은 Chrome·Safari·Firefox 최신 표준 브라우저(Shadow DOM v1, ES2023)에서 `chrome.*`/`browser.*` API 없이 동작해야 한다.
  - Node.js `>=22.12`, `pnpm@10.26.1`, `NodeNext` ESM(`.js` 확장자), `strict: true`, `verbatimModuleSyntax: true`, `erasableSyntaxOnly: true`(`enum`/`namespace` 금지, `as const` 유니언 사용)를 준수한다.
- **NFR-5 (인코딩 및 제3자 고지)**:
  - 모든 텍스트 파일은 UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 준수한다(`AGENTS.md §2`).
  - `tsup`/`esbuild` 등 신규 외부 의존성 추가 시 `THIRD_PARTY_NOTICES.md`에 라이선스를 고지한다(`AGENTS.md §3`).

## 6. 인터페이스 · 데이터 스키마

### 6.1 공유 상수 및 스키마 (`@csspicker/shared` — 확정)
```ts
// packages/shared/src/constants.ts
export const DAEMON_HOST = '127.0.0.1';
export const DEFAULT_PORT = 49152;
export const PORT_RANGE_END = 49161;
export const LEGACY_DEFAULT_PORT = 19520;
export const LEGACY_PORT_RANGE_END = 19529;

export const EMBED_PROXY_PREFIX = '/__csspicker' as const;
export const EMBED_SCRIPT_PATH = '/inspector.js' as const;
export const AUTH_BOOTSTRAP_PATH = '/auth/bootstrap' as const;
export const BOOTSTRAP_TOKEN_TTL_MS = 15 * 60 * 1000;
```

```ts
// packages/shared/src/schemas/auth-bootstrap.ts (확정)
export const BootstrapTokenResponseSchema = z.object({
  token: z.string().min(16),
  originKey: z.string().min(1),
  expiresAt: z.string().datetime(),
});
export type BootstrapTokenResponse = z.infer<typeof BootstrapTokenResponseSchema>;
```

### 6.2 데몬 HTTP / WS 계약 (확정)
| 경로 | 메서드 / 프로토콜 | 인증 | 보안 검증 | 응답 |
| :--- | :--- | :--- | :--- | :--- |
| `/inspector.js` | `GET` | 불필요 | 비루프백 `Origin`/`Referer` 및 외부 `Sec-Fetch-Site: cross-site` 차단(`403`) | `200` `application/javascript; charset=utf-8` (`Cache-Control: no-store`, `X-Content-Type-Options: nosniff`) |
| `/auth/bootstrap` | `POST` | 불필요 | 루프백 `Origin` 필수 + 외부 `cross-site` 차단(`403`) | `200` `BootstrapTokenResponse` JSON (`Access-Control-Allow-Origin: <req.origin>`) |
| `/changes`, `/project-roots`, `/screenshot`, `/health` | 기존 라우트 | 마스터 토큰 또는 Origin 일치 부트스트랩 토큰 | 루프백 Origin 또는 `chrome-extension://` 허용 | 기존 계약 유지 + 루프백 CORS 헤더 |
| `/ws` | `WebSocket` | `Sec-WebSocket-Protocol: csspicker, csspicker.token.<token>` (마스터 또는 부트스트랩) | 루프백 Origin 또는 `chrome-extension://` 허용 | 기존 WS 프로토콜 유지 |

### 6.3 인스펙터 IIFE 런타임 설정 인터페이스 (초안 → 구현 시 확정)
```ts
export const EmbedAuthMode = {
  PROXY: 'proxy',
  BOOTSTRAP: 'bootstrap',
} as const;
export type EmbedAuthMode = (typeof EmbedAuthMode)[keyof typeof EmbedAuthMode];

export interface InspectorEmbedConfig {
  readonly authMode: EmbedAuthMode;
  readonly apiBase: string; // proxy: '/__csspicker/api', bootstrap: 'http://127.0.0.1:49152'
  readonly wsUrl: string;   // proxy: 'ws(s)://<location.host>/__csspicker/ws', bootstrap: 'ws://127.0.0.1:49152/ws'
  readonly defaultDock?: 'floating' | 'right' | 'bottom';
}
```
- **자동 감지 규칙**: `<script>` 태그의 `document.currentScript.src` 경로가 `/__csspicker/inspector.js`이면 `authMode: 'proxy'`(same-origin), `http://127.0.0.1:<port>/inspector.js`이면 `authMode: 'bootstrap'`(direct loopback)으로 자동 초기화한다.

### 6.4 CLI 인터페이스 (`packages/cli` — 확정)
- `npx csspicker` / `npx csspicker dev [--port <n>] [--daemon-port <49152>] [--no-open] [-- <dev-command...>]`
  - 데몬 기동/재사용 + same-origin 프록시(`/__csspicker/*`) + `<script>` 자동 주입 실행.
- `npx csspicker init [--dry-run] [--mode <vite|html>]`
  - 프로젝트 설정 감지 후 개발 모드 주입 스니펫 멱등 패치.

### 6.5 용어 · 기각 접근 정리
- **주 배포 경로**: `<script src>` / `npx` 모드(Chrome Extension은 유지보수 최소화/단계적 축소).
- **기각 접근 (D-01~D-03)**: ① 기존 완료 기능 포함 초대형 단일 intent(기각) ② `<script src>`와 `npx` 래퍼 별도 intent 분리(기각 — 내부 의존) ③ same-origin 프록시 단독(수동 `<script src>` 미지원으로 기각) ④ 데몬 직접 서빙 단독(HTTPS·엄격 CSP 차단으로 기각).

## 7. 예외 · 엣지 케이스
- **E-1 (포트 `49152` 점유 충돌)**: `49152`가 타 프로세스에 점유된 경우 데몬은 `49153~49161` 범위로 순차 폴백하고 `~/.csspicker/runtime.json`에 실제 포트를 기록한다. `npx` 래퍼는 `runtime.json`에서 실제 포트를 읽어 프록시 대상을 자동 연결하며, 수동 `<script src>` 사용자를 위해 기동 로그에 실제 URL(`http://127.0.0.1:<actualPort>/inspector.js`)을 안내한다.
- **E-2 (비루프백 외부 사이트의 `<script src>` 로드 시도)**: 외부 도메인(예: `https://evil.example`)이 `http://127.0.0.1:49152/inspector.js` 또는 `POST /auth/bootstrap`을 호출하면 데몬이 `Origin`/`Referer`/`Sec-Fetch-Site` 검증에서 즉시 `403 Forbidden`을 반환하고 부트스트랩 토큰을 발급하지 않는다.
- **E-3 (엄격한 CSP / HTTPS 로컬 앱)**: `script-src 'self'`·`connect-src 'self'` 또는 HTTPS 로컬 개발 서버에서는 수동 `http://127.0.0.1:49152` 직접 호출이 Mixed Content/CSP에 차단될 수 있다. 이 경우 `npx csspicker`의 `/__csspicker/*` same-origin 프록시 경로를 사용하면 동일 출처로 서빙되어 차단이 발생하지 않는다.
- **E-4 (부트스트랩 토큰 만료 / 데몬 재시작)**: 수동 `<script src>` 세션 중 15분 TTL 만료 또는 데몬 재시작으로 `401`이 반환되면 인스펙터 클라이언트는 1회에 한해 `POST /auth/bootstrap`을 재호출해 토큰을 갱신하고 실패한 요청/WS를 재연결한다(무한 루프 방지).
- **E-5 (중복 `<script>` 삽입)**: 동일 페이지에 `inspector.iife.js`가 2회 로드되어도 `document.getElementById(OVERLAY_HOST_ID)` 또는 전역 싱글톤 가드(`__csspicker_inspector_mounted__`)로 중복 마운트를 차단하고 기존 인스턴스를 재사용한다.
- **E-6 (Shadow DOM 내 호스트 페이지 CSS 오염 및 피킹 자가 선택)**: 호스트 페이지의 전역 CSS reset이 패널을 깨뜨리지 않도록 Shadow DOM 내부에 격리된 스타일시트를 주입하고, 요소 피커는 Shadow Host(`__csspicker_overlay_host__`, 패널 호스트) 내부 클릭/호버를 무시한다.
- **E-7 (CDP 에뮬레이션 호출 시도)**: 스크립트 모드에서 Light/Dark·Mobile 390 에뮬레이션 API가 호출되어도 `chrome.debugger`에 접근하지 않고 안전하게 no-op + 미지원 상태를 유지한다.
- **E-8 (데몬 번들 파일 미빌드 상태에서 `/inspector.js` 요청)**: `inspector.iife.js` 자산이 디스크에 없으면 `503 Service Unavailable` + 명확한 JSON 에러(`INSPECTOR_BUNDLE_NOT_FOUND`)를 반환하며, 동기 `fs.*Sync` 호출을 사용하지 않는다.
- **E-9 (`npx csspicker init` 미지원 설정 파일)**: 복잡한 커스텀 번들러 설정이거나 이미 CSSPicker 스니펫이 존재하면 파일을 손상시키지 않고 멱등 종료(이미 적용됨 안내 또는 수동 `<script>` 1줄 안내)한다.

## 8. 수용 기준 (AC-n)
- **AC-1 (신규 포트 `49152` 및 계약 정합)**: `INT-20261204-014556` §6과 `packages/shared/src/constants.ts`가 `DEFAULT_PORT = 49152`, `PORT_RANGE_END = 49161`로 일치하고, 데몬 기본 기동 시 `127.0.0.1:49152`에 바인딩되며 `mcp-server`가 `runtime.json`을 통해 정상 통신한다.
- **AC-2 (수동 `<script src>` 단독 실행 및 비-Chromium 호환)**: 테스트 HTML 페이지에 `<script src="http://127.0.0.1:49152/inspector.js" defer></script>` 1줄만 추가해 열었을 때 Shadow DOM 플로팅/도킹 패널이 렌더링되고, 요소 선택 → 스타일 편집 → 데몬 변경 큐(`list_pending_changes`) 전달이 `chrome.*` API 없이 동작한다(콘솔 에러 0건).
- **AC-3 (루프백 Origin 허용 및 외부 Origin 차단 보안)**:
  - `Origin: http://localhost:5173`의 `GET /inspector.js`, `POST /auth/bootstrap`, `GET /changes`, `WS /ws`는 정상 동작한다.
  - `Origin: https://evil.example` 또는 비루프백 `Referer` 요청은 모두 `403 Forbidden`으로 차단되며 토큰이 발급되지 않는다.
  - 마스터 페어링 토큰 문자열이 브라우저 네트워크 응답·DOM·콘솔·`window`·스토리지에 0건 노출된다.
- **AC-4 (`npx` Dev 래퍼 same-origin 프록시 자동 주입)**: `npx csspicker`로 샘플 Vite(및 일반 HTTP) 앱을 기동하면 수동 코드 수정 없이 `/__csspicker/inspector.js`가 HTML에 자동 주입되고, `/__csspicker/api/*`·`/__csspicker/ws`를 통해 서버 측 토큰 자동 첨부로 편집·전달이 동작한다(엄격 CSP `default-src 'self'` 환경 포함).
- **AC-5 (`npx csspicker init` 멱등 패치)**: 샘플 Vite 프로젝트에서 `npx csspicker init` 실행 시 설정이 정상 패치되고, 재실행 시 중복 삽입 없이 멱등 종료하며 `--dry-run` 시 파일 변경이 0건이다.
- **AC-6 (멀티 프로젝트 Origin 격리)**: `localhost:3001`과 `localhost:3002` 두 페이지가 단일 데몬(`127.0.0.1:49152`)에 동시 연결해 각각 스타일을 편집했을 때 `originKey`별로 변경 큐가 상호 오염 없이 격리 조회된다.
- **AC-7 (CDP 기능 분기 및 `:hover` 폴백)**: 스크립트 모드 패널에서 Light/Dark·Mobile 390 CDP 에뮬레이션 버튼이 숨김 또는 미지원 비활성 상태이며, `:hover` 고정 토글은 `stylesheet-clone` 폴백으로 정상 동작한다.
- **AC-8 (번들 크기 · 불변식 · 전체 검증 통과)**: `inspector.iife.js` 및 CLI 번들이 500KB 미만이며, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `scripts/verify-invariants.mjs`, 기존 Extension 빌드 및 E2E(`pnpm test:e2e:core`, `pnpm typecheck:e2e`)가 모두 Exit Code 0으로 통과한다.

## 9. 가정과 리스크

### 가정 및 확정 결정 (D-01~D-03 + 미해결 질문 확정)
- **D-01 (기반 재구현 제외)**: 기존 Chrome Extension MV3, React 16~19 Fiber + Source Map 역매핑, Local Bridge Daemon `127.0.0.1` 아키텍처, MCP stdio 서버 도구 5종, 스타일 편집 UI는 완료된 기반이므로 재구현하지 않는다.
- **D-02 (분해 단위)**: 그룹 4/4(`<script src>` 인스펙터 번들·데몬 정적 서빙·`npx` 원커맨드 래퍼)를 단일 intent로 묶어 내부 의존을 일괄 해결한다.
- **D-03 (이중 서빙·토큰 경로)**: `npx` Dev 래퍼는 `/__csspicker/*` same-origin 프록시 + 서버 측 토큰 자동 첨부를 기본으로 하고, 수동 `<script src>`는 루프백 검증 + 단기 부트스트랩 토큰을 병행 지원한다.
- **확정 1 (기본 활성화)**: 루프백 Origin(`localhost`/`127.0.0.1`) 허용 및 `<script src>` 정적 서빙은 기본 활성화하며 비루프백 외부 Origin은 차단 유지한다.
- **확정 2 (주 배포 경로 전환)**: `<script src>`/`npx` 모드로 주 배포 경로를 완전 전환하고 기존 Chrome Extension은 유지보수 최소화/단계적 축소로 관리한다.
- **확정 3 (신규 포트 `49152`)**: `<script src>` 고정 URL용 데몬 기본 포트로 `49152`(`49152~49161`)를 도입한다.

### 리스크 및 대응
- **R-1 (번들 크기 초과 — React 19 + Tailwind v4)**: `inspector.iife.js`에 React 19·Tailwind v4 전체가 포함되면 500KB를 초과할 수 있다. → **대응**: tree-shaking + `NODE_ENV=production` minification + 패널에서 실제 사용하는 Tailwind 유틸리티만 추출해 Shadow DOM 스타일 문자열로 인라인한다.
- **R-2 (루트 `package.json` `"name": "csspicker"` 충돌)**: `packages/cli`가 `npx csspicker`용 패키지명 `"csspicker"`를 사용할 때 루트 `package.json:2`의 `"name": "csspicker"`와 pnpm workspace 이름 충돌이 발생한다. → **대응**: 루트(`private: true`)의 `"name"`을 `"csspicker-monorepo"`로 변경하고 `packages/cli/package.json`을 `"name": "csspicker"`로 설정한다.
- **R-3 (`packages/daemon`의 `inspector.iife.js` 빌드 순서 의존)**: 데몬이 정적 서빙할 `inspector.iife.js`가 `@csspicker/extension` 빌드 산출물에 의존한다. → **대응**: 모노레포 빌드 순서를 `shared → extension(embed IIFE 포함) → daemon → mcp-server → cli`로 정렬하고, 데몬은 환경변수/상대경로에서 번들을 비동기 로드하되 미존재 시 `503` 안내를 반환한다.
- **R-4 (포트 `19520` → `49152` 전환 시 기존 테스트·Extension 회귀)**: 하드코딩된 `19520`이 기존 단위/E2E 테스트에 잔존할 수 있다. → **대응**: `packages/shared` 상수 참조로 통일하고 전환기 호환 상수(`LEGACY_DEFAULT_PORT = 19520`) 및 전수 검색으로 테스트 기대값을 일괄 동기화한다.

### 인계 충실성 대조표 (11범주 × intent / spec / plan)

| 범주 | intent.md 기록 위치 | spec.md 반영 | plan.md 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` (공통 — `INT-20261215-140844`) | §1 개요 | §2 실행 순서 | 통과 |
| ② 문제·영향 | `## 문제 (Problem)` | §1 개요, §2 범위 | §5 리스크 · 파급 | 통과 |
| ③ 제안 결과 | `## 제안 결과 (Proposed outcome)` | §4 FR-1~FR-9, §8 AC-1~AC-8 | §3 Intent 태스크 매핑 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` 9건 | §3 영향 시스템 · 모듈 · 데이터 (±0행 실존 보정 포함) | §2 Step 1~6 대상 파일 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약 (Constraints)` | §5 NFR-2~NFR-5, §7 E-2~E-8 | §4 검증 계획, §5 리스크 · 파급 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` ~ `- D-03:` | §6.5, §9 가정 및 확정 결정 | §5 리스크 · 파급 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (형제 `INT-20261215-140844`~`140846`) | §2 Out-of-scope | §5 리스크 · 파급 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01:` ~ `- D-03:` 폐기 대안 및 확정 답변 3건 | §6.5 용어 · 기각 접근, §7 | §5 리스크 · 파급 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (pnpm 모노레포, NodeNext ESM, `127.0.0.1`) | §3, §5 NFR-4~NFR-5, §9 | §2, §4 검증 계획 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문` (3건 확정 완료) · `## 제약` | §9 가정과 리스크, §10 미해결 질문 | §5 리스크 · 파급 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (수동 `<script src>` + `npx` 래퍼 수용, Extension 공존/분리) | §1, §4 FR-2·FR-5·FR-6·FR-9, §9 모의 독해 | §3 태스크 매핑, §6 실행 흐름 | 통과 |

- **새 세션 모의 독해 판정**: 통과 — `spec.md`와 `plan.md`만으로 공유 계약 갱신(`49152`), Shadow DOM IIFE 번들, 데몬 정적 서빙·루프백 부트스트랩 토큰, `packages/cli` same-origin 프록시·`init` 패치, 검증·불변식 기준을 추가 질의 없이 즉시 구현·검증할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
