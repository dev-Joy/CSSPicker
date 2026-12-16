# CSSPicker

CSSPicker는 React 앱의 브라우저 화면에서 CSS를 고르고, 로컬 데몬이 그 스타일을 소스 위치로 역매핑해 에이전트가 소스에 반영하도록 돕는 도구입니다. 현재 주 진입 경로는 Chrome Extension 없이 `<script src>` 한 줄로 Shadow DOM 인스펙터 패널을 띄우는 **스크립트 모드**이며, 타 프로젝트는 CSSPicker 체크아웃 루트에서 `pnpm csspicker <프로젝트-경로>` 원커맨드로 설정 패치·데몬·dev 서버·브라우저 열기까지 한 번에 시작할 수 있습니다(`docs/intent/active/INT-20261215-140847-script-embed-npx-zero-config/`). 기존 코어 브리지(데몬·공유 계약·MCP)와 SidePanel Pick·편집·프리뷰 UI(`docs/intent/done/INT-20261204-014557-extension-picker-editor-ui/`), Fixture 6종·Playwright E2E 하네스, `z_skill_csspicker` 연동·`z_skill_domirror` 대체 배포(`docs/intent/done/INT-20261204-014558-fixture-e2e-and-csspicker-skill/`), DOM 이동(`docs/intent/done/INT-20261215-140844-dom-drag-move-edit/`), 에이전트 라이브 프리뷰(`docs/intent/done/INT-20261215-143721-agent-live-preview-before-apply/`), Headless CLI 실행기(`docs/intent/done/INT-20261215-140846-daemon-headless-cli-runner/`), Vite `data-source` 플러그인(`docs/intent/done/INT-20261215-140845-vite-data-source-plugin/`)은 유지·공존하며, Chrome Extension은 레거시/유지보수 최소화 경로로 남아 있습니다. Windows/WSL 실환경 크로스 검증만 `docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/`에서 계획 중입니다.

> **npm 미배포 안내**: 이 저장소의 패키지는 아직 npm 레지스트리에 배포되지 않았습니다(레지스트리 404). 따라서 `npx csspicker`는 실행할 수 없고, 아래 안내의 모든 명령은 로컬 CSSPicker 체크아웃에서 실행합니다.

## 1. 요구사항

| 항목 | 요구사항 | 근거 |
| :--- | :--- | :--- |
| Node.js | `>=22.12` | 루트 `package.json` `engines.node` |
| pnpm | `10.26.1` | 루트 `package.json` `packageManager` |
| 브라우저 | 최신 Chrome·Safari·Firefox (스크립트 모드, Shadow DOM v1) / Chrome 114+ (레거시 Extension, Manifest V3·Side Panel API) | 스크립트 모드는 Shadow DOM v1, Extension은 Side Panel API 최소 지원 버전(코드에 `minimum_chrome_version` 선언 없음) |
| 대상 앱 | 로컬 개발 서버의 React 앱 (`localhost`/`127.0.0.1`/`[::1]` 임의 포트) | 루프백 웹 Origin 정책 |

워크스페이스는 `pnpm-workspace.yaml`의 `packages/*`, `apps/*` 글롭을 사용하며, 현재 패키지는 `packages/` 아래 6개(`@csspicker/shared`, `@csspicker/daemon`, `@csspicker/mcp-server`, `@csspicker/extension`, `@csspicker/vite-plugin`, `csspicker`)입니다(`apps/` 디렉터리는 아직 없습니다). Fixture 6종(`examples/`, 이 중 단일 HTML 1종은 설치 불필요하므로 `pnpm e2e:setup` 설치 대상은 5종)과 Playwright E2E 하네스(`e2e/`)는 루트 워크스페이스 밖에 있으며 `pnpm e2e:setup`으로 별도 설치합니다(`e2e/README.md` 참조).

## 2. 빠른 시작

### 2.1 타 프로젝트 원커맨드 적용 (권장)

1. CSSPicker 체크아웃에서 최초 1회만 설치·빌드합니다.

   ```bash
   cd <CSSPicker 경로>
   pnpm install && pnpm build
   ```

2. 대상 프로젝트를 적용하고 실행합니다. 프로젝트 경로는 상대 경로 또는 절대 경로이며, 대상 프로젝트에는 별도 패키지 설치가 필요 없습니다.

   ```bash
   cd <CSSPicker 경로>
   pnpm csspicker <프로젝트-경로>
   ```

   루트 `pnpm csspicker`는 로컬 빌드된 `node packages/cli/dist/bin.js`를 실행하며 한 번에 다음을 수행합니다.

   - 대상 `vite.config.*`에 dev 전용(`apply: 'serve'`) 인라인 플러그인을 자동으로 멱등 패치합니다(`csspicker:init` 마커). 이미 패치된 프로젝트는 재실행 시 파일을 바꾸지 않고 `already initialized` 안내 후 다음 단계를 그대로 진행합니다. `index.html`은 수정하지 않습니다.
   - 로컬 데몬을 자동 기동하거나 이미 실행 중이면 재사용합니다(기본 포트 `49152`).
   - 대상 프로젝트의 dev 서버를 실행합니다(기존 CLI 래퍼가 in-process Vite로 기동하고 `/__csspicker/*` same-origin 프록시·스크립트 주입을 제공).
   - 준비되면 OS 기본 브라우저로 대상 dev URL을 열어 인스펙터 패널이 자동 표시되게 합니다. 브라우저 열기를 생략하려면 `--no-open`을 붙입니다.

   ```bash
   pnpm csspicker ../teraplan --no-open
   ```

   그 밖의 dev 옵션(`--port <n>`, `--daemon-port <n>`, `-- <dev-command...>`)도 함께 전달할 수 있습니다. `<프로젝트-경로>`가 없거나 `vite.config.*`가 없는 프로젝트는 파일을 수정하지 않고 오류 안내 후 종료합니다(인자 미지정 Exit 2, 대상 부재·`vite.config.*` 미존재 Exit 1).

### 2.2 수동·독립 실행 (데몬 + script 한 줄)

특정 프로젝트 설정을 건드리지 않고 데몬만 띄워 두려면 다음 흐름을 사용합니다.

1. CSSPicker 체크아웃에서 최초 1회 빌드합니다.

   ```bash
   pnpm install && pnpm build
   ```

2. 별도 터미널에서 데몬을 실행합니다.

   ```bash
   pnpm daemon
   ```

   기동 배너에 `<head>`에 붙여넣을 `<script>` 스니펫과 안내가 출력됩니다. TTY에서는 Extension 호환용 60초 1회용 페어링 코드가 스니펫 뒤 보조 위치에만 표시되며, 토큰 원문은 어떤 경우에도 출력되지 않습니다.

3. 프레임워크와 무관하게 대상 페이지 HTML의 `<head>`에 한 줄을 붙여넣습니다(기본형, `defer` 없음).

   ```html
   <script src="http://127.0.0.1:49152/inspector.js"></script>
   ```

   `http://localhost:49152/inspector.js` 표기도 허용됩니다. Vite 프로젝트는 정적 HTML 대신 `vite.config.ts`에 dev 전용 인라인 플러그인을 추가해 배포 빌드 산출물에 스크립트가 남지 않게 할 수 있습니다(예: teraplan 적용 방식).

   ```ts
   // vite.config.ts — plugins 예시
   {
     name: 'csspicker-inspector',
     apply: 'serve',
     transformIndexHtml: () => [
       {
         tag: 'script',
         attrs: { src: 'http://127.0.0.1:49152/inspector.js' },
         injectTo: 'head',
       },
     ],
   }
   ```

   Vite dev 서버가 `http://[::1]:5173`처럼 IPv6 루프백으로 뜨더라도 루프백 Origin(`localhost`/`127.0.0.1`/`[::1]` 임의 포트)이면 동작합니다.

4. 대상 dev 서버를 평소처럼 실행하고 브라우저에서 엽니다. Extension·페어링·토큰 입력 없이 인스펙터 패널이 표시됩니다. 데몬 포트가 기본 `49152`가 아닌 포트로 폴백되면 배너에 표시된 실제 포트로 스니펫을 바꾸세요.

- **데몬 미기동 시**: script 로드가 실패해도 페이지 렌더·앱 동작에는 영향이 없고, 인스펙터가 데몬 연결 실패 시 콘솔에 기동 안내 1줄만 남깁니다(세션당 1회). 기본 스니펫은 `onerror` 없이 유지하며, 로드 실패 순간 바로 콘솔 안내를 보고 싶다면 다음 확장형을 선택적으로 사용할 수 있습니다.

  ```html
  <script src="http://127.0.0.1:49152/inspector.js" onerror="console.info('[CSSPicker] daemon is not running — start it with: pnpm daemon')"></script>
  ```

### 2.3 프로덕션 빌드·HTTPS/CSP 주의

- **프로덕션 빌드 제거**: 정적 `index.html`에 스크립트를 직접 넣으면 `vite build` 등 배포 산출물에도 그대로 남습니다. 개발 전용으로만 사용하고 배포 전에 제거하거나, Vite 프로젝트에서는 위처럼 `apply: 'serve'` dev 전용 인라인 플러그인(`transformIndexHtml`)을 사용해 빌드 산출물 잔존을 0으로 만드세요. `pnpm csspicker <프로젝트-경로>`가 패치하는 설정도 동일한 dev 전용 플러그인입니다.
- **HTTPS 대상 앱**: `https://localhost:*` 같은 HTTPS dev 서버에서는 `http://127.0.0.1:49152/inspector.js` 로드가 Mixed Content로 차단될 수 있습니다. 이 경우 아래 보조 경로(same-origin `/__csspicker` 프록시)를 사용하거나, 데몬을 신뢰하는 로컬 개발 환경에서만 HTTPS 예외를 두세요.
- **엄격한 CSP(`script-src 'self'`)**: 외부 스크립트가 차단되면 CSP에 `http://127.0.0.1:49152`(또는 `localhost`/`[::1]` 해당 표기)를 예외로 추가하거나, same-origin 프록시 경로(`/__csspicker/inspector.js` 주입)를 사용하세요.

### 2.4 보조 경로와 예정 기능

- **CLI 로컬 실행 (`init`·`dev`)**: npm 미배포 상태이므로 전역 `csspicker` 명령 대신 로컬 빌드 CLI를 직접 실행합니다.

  ```bash
  node packages/cli/dist/bin.js init [--dry-run] [--mode <vite|html>]
  node packages/cli/dist/bin.js dev [--port <n>] [--daemon-port <n>] [--target-port <n>] [--no-open] [-- <dev-command...>]
  ```

  `init`은 Vite 설정 또는 `index.html`에 dev 전용 스크립트 스니펫을 멱등 패치하고, `dev`는 데몬 자동 기동·`/__csspicker/*` same-origin 프록시·스크립트 자동 주입을 포함한 Dev 래퍼를 실행합니다. `node packages/cli/dist/bin.js --help`로 전체 옵션을 확인할 수 있습니다.
- **`@csspicker/vite-plugin` `csspicker()` (예정, T-10 [P2])**: 데몬 자동 기동·`/__csspicker/inspector.js` 주입·same-origin 프록시를 제공하는 `csspicker()` 플러그인은 아직 예정 기능입니다. 현행 `@csspicker/vite-plugin`은 `csspickerDataSourcePlugin`으로 Vite serve 전용 JSX `data-source` 속성 주입만 수행합니다.

## 3. 동작 구조

```text
브라우저 (로컬 React 앱)
  ├─ 스크립트 모드 — <script src>로 로드된 Shadow DOM 인스펙터 패널
  │    · /auth/bootstrap 단기·Origin 귀속 토큰 자동 발급·재발급, 무페어링
  │    · (원커맨드/Dev 래퍼) /__csspicker/* same-origin 프록시 + 서버 측 토큰 자동 첨부
  └─ 레거시 Extension — MAIN/ISOLATED content script + SidePanel (유지보수 최소화)
                 │ HTTP / WS (루프백 Origin)
                 ▼
        Daemon 127.0.0.1:49152~    인증·큐·Source Map 역매핑·프로젝트 루트·/inspector.js 정적 서빙
                 │ stdio (JSON-RPC)
                 ▼
          MCP server (csspicker)    도구 8종 프록시
                 │
                 ▼
               Agent
```

| 구성 요소 | 역할 |
| :--- | :--- |
| Shadow DOM 인스펙터(`inspector.iife.js`) | `<script src>`로 페이지에 로드되어 플로팅/도킹 패널·요소 선택·스타일 편집·DOM 이동·미리보기를 제공합니다. Extension 없이 `/auth/bootstrap` 단기 토큰으로 데몬에 연결합니다. |
| CLI Dev 래퍼/원커맨드(`csspicker`) | 대상 프로젝트 `vite.config.*` dev 전용 플러그인 패치, 데몬 자동 기동/재사용, 대상 dev 서버 실행, `/__csspicker/*` same-origin 프록시·스크립트 주입, 브라우저 열기를 담당합니다. |
| MAIN world content script (레거시) | 페이지 JS 컨텍스트에서 React Fiber와 computed 스타일을 읽어 Pick 결과를 만듭니다. |
| ISOLATED world content script (레거시) | 세션 nonce로 MAIN world 메시지를 검증하고 Extension 런타임으로 중계합니다. |
| SidePanel (레거시) | 데몬과의 장수명 WebSocket 연결을 호스트하고, 연결 상태·재페어링 배너·Pick 토글·DOM 이동·Breadcrumb·변경 범위(`scope`) 선택·CSS 편집·배치 큐·미리보기 에뮬레이션·에이전트 라이브 프리뷰·Headless 실행 상태를 제공합니다. |
| Daemon | `127.0.0.1`에 바인딩되어 인증, 변경 큐, Source Map 역매핑, 프로젝트 루트 확정, 인스펙터 번들 정적 서빙을 담당합니다. |
| MCP server | stdio로 에이전트에 도구 8종을 노출하고 데몬 HTTP API를 프록시합니다. |

## 4. 패키지 구성

| 패키지 | 책임 |
| :--- | :--- |
| `@csspicker/shared` | Zod 스키마, 큐 상태 머신, 상수, HTTP·WS·MCP 공유 타입 |
| `@csspicker/daemon` | 로컬 HTTP/WS 브리지, 인증, 변경 큐, Source Map 역매핑, `/inspector.js`·`/auth/bootstrap`, 런타임 파일 |
| `@csspicker/mcp-server` | MCP stdio 서버, 데몬 HTTP 프록시, `runtime.json` 자동 탐색 |
| `@csspicker/extension` | Shadow DOM IIFE 인스펙터 번들 엔트리(스크립트 모드) 및 WXT 기반 Chrome MV3 확장(content script·background·SidePanel, 레거시) |
| `@csspicker/vite-plugin` | Vite serve 전용 JSX `data-source` 자동 주입 플러그인(peerDependency `vite >=5`, `csspicker()` 자동 주입은 T-10 [P2] 예정) |
| `csspicker` (`packages/cli`) | CLI(`<project-dir>` 원커맨드·`dev`·`init`), 데몬 자동 기동, same-origin 프록시·스크립트 주입 |

의존 방향은 `@csspicker/shared` ← `daemon`·`mcp-server`·`extension`·`vite-plugin` 단방향입니다. `mcp-server`는 데몬과 HTTP로만 통신하고 큐를 직접 조작하지 않습니다.

## 5. 사용법

### 5.1 데몬

빌드 후 CSSPicker 루트에서 다음 중 하나로 실행합니다.

```bash
pnpm daemon
node packages/daemon/dist/bin.js
```

루트 `pnpm daemon`은 `scripts/daemon.mjs`가 `packages/daemon/dist/bin.js`를 실행하며, 미빌드 상태면 `pnpm build` 안내를 출력하고 종료합니다. bin 이름은 `csspicker-daemon`입니다. 데몬은 `127.0.0.1`에만 바인딩되며, 기본 포트는 `49152`입니다. 시작 포트가 `49152~49161` 범위 안이면 범위 끝까지 순서대로 시도해 빈 포트를 자동 할당하고, 범위 밖 포트를 지정하면 그 포트 하나만 시도합니다.

| 환경변수 | 기본값 | 설명 |
| :--- | :--- | :--- |
| `CSSPICKER_PORT` | `49152` | 시작 포트(`1~65535`). `49152~49161` 안이면 자동 할당 범위의 시작점이 됩니다. |
| `CSSPICKER_CLAIM_TIMEOUT_MS` | `7200000` | `claimed` 변경의 선점 만료 시간(ms, `1~2147483647`). |
| `CSSPICKER_EXTENSION_IDS` | 미지정 | 콤마로 구분한 Extension ID 목록(`[a-p]{32}`). 미지정 시 형식과 토큰만 검증합니다. |
| `CSSPICKER_RUN_TIMEOUT_MS` | `120000` | Headless CLI 실행 타임아웃(ms, `10000~600000`). |
| `CSSPICKER_INSPECTOR_BUNDLE` | 미지정 | Shadow DOM 인스펙터 번들 경로의 선택적 override(빈 값·미지정 시 기본 번들 경로 사용). |

- 페어링 토큰은 32바이트 CSPRNG(hex)로 생성해 `~/.csspicker/pairing-token`(`0600`)에 영속 저장하며 재기동해도 유지됩니다. 재발급은 `csspicker-daemon --rotate-token`으로 수행합니다(이전 토큰 사용 세션은 `401`).
- 기동 배너는 리슨 주소, `<head>`에 붙여넣을 `<script src="http://127.0.0.1:<실제포트>/inspector.js"></script>` 스니펫(기본형, `defer`·`onerror` 없음), 붙여넣기 안내를 먼저 출력합니다. TTY에서는 Extension 호환용 60초 1회용 코드 URL(`http://127.0.0.1:<port>/pair?code=<one-time>`)이 스니펫 뒤 보조 위치에 1회 출력되고, 비TTY에서는 포트·스니펫과 `csspicker-daemon pair` 안내만 stderr에 출력하며 토큰·코드는 출력하지 않습니다.
- 이미 데몬이 실행 중이면 `DaemonAlreadyRunningError` 메시지와 함께 실행 중 포트 기준 스니펫을 다시 안내합니다.
- `csspicker-daemon pair`는 실행 중인 데몬에서 1회용 코드를 발급받아 TTY에 페어링 URL을 1회 출력합니다(비TTY·데몬 미기동 시 비0 종료).
- 런타임 파일은 `~/.csspicker/runtime.json`(`0600`, 디렉터리 `0700`)이고 내용은 `{ pid, port, version }`입니다(토큰 미기록).
- 종료는 `Ctrl+C`(SIGINT) 또는 SIGTERM이며, PID가 일치하는 런타임 파일을 정리합니다.

### 5.2 스크립트 모드 동작

- **무페어링**: `<script src>`가 로드되면 인스펙터는 `POST /auth/bootstrap`으로 받은 Origin 귀속 단기 토큰을 클로저 메모리에만 보관하고, 만료·`401`·데몬 재시작 시 자동 재발급합니다. 마스터 페어링 토큰은 브라우저에 노출되지 않습니다.
- **루프백 Origin**: `http(s)://localhost|127.0.0.1|[::1]:<임의 포트>` Origin의 대상 앱에서 동작하며, 대상 페이지가 아니라 데몬 `/inspector.js`·`/auth/bootstrap`·API·WS 요청의 Host가 루프백 3종 + 정확한 데몬 포트여야 합니다.
- **데몬 미기동/종료**: 데몬이 꺼져 있어도 페이지는 정상 동작하고, 인스펙터는 콘솔 기동 안내 1줄만 남깁니다. 로드 후 데몬이 종료되면 패널만 연결 끊김 상태로 표시됩니다.
- **same-origin 프록시**: `pnpm csspicker <프로젝트-경로>`·`dev` 래퍼는 대상 Vite dev 서버에 `/__csspicker/inspector.js`·`/__csspicker/api/*`·`/__csspicker/ws` same-origin 프록시를 붙여 서버 측에서 토큰을 자동 첨부합니다. HTTPS·엄격 CSP 환경의 대안 경로입니다.

### 5.3 MCP 서버

```bash
pnpm --filter @csspicker/mcp-server build
node packages/mcp-server/dist/index.js
```

bin 이름은 `csspicker-mcp`입니다. stdio 전송을 사용하며 stdout은 JSON-RPC 전용입니다. 서버는 `~/.csspicker/runtime.json`에서 데몬 포트·`pid`를, `~/.csspicker/pairing-token`에서 토큰을 자동으로 읽으므로 실행 환경에 토큰을 넣을 필요가 없습니다. 데몬이 꺼져 있거나 런타임 파일이 오래되면 `daemon-not-running`, 연결이 거부되면 `daemon-unreachable`, 토큰이 맞지 않으면 `daemon-token-mismatch` 구조화 오류를 반환합니다.

MCP 클라이언트 설정(`mcpServers` 항목, 예: `src/mcp/mcp-servers.json`) 등록 예:

```json
{
  "mcpServers": {
    "csspicker": {
      "command": "node",
      "args": ["<repo>/packages/mcp-server/dist/index.js"]
    }
  }
}
```

| 도구 | 용도 | 인자 요약 |
| :--- | :--- | :--- |
| `list_pending_changes` | 반영 대기 변경 목록 조회 (`GET /changes/pending`, `claim: true`면 `POST /changes/claim`으로 선점하고 `claimToken`·`claimedAt` 반환) | `limit?`, `workspaceRoot?`, `claim?` |
| `mark_changes_applied` | 변경을 `applied`로 표시하고 필요 시 `skipped` 사유 전달 (`POST /changes/applied`) | `ids: string[]`, `skipped?: { id, reason }[]`, `claimToken?` |
| `get_screenshot` | Extension이 업로드한 스크린샷 조회 (`GET /screenshots/:id`) | `screenshotId` |
| `release_changes` | 선점(`claimed`)을 해제해 `pending`으로 되돌림 (`POST /changes/release`) | `ids: string[]`, `claimToken?` |
| `renew_changes` | 선점(`claimed`) 만료 연장(heartbeat) (`POST /changes/renew`) | `ids: string[]`, `claimToken` |
| `preview_styles` | 라이브 스타일 미리보기 세션 생성 (`POST /previews`, 1~5개 명명 시안) | `title`, `variants`, `activeVariantId?`, `workspaceRoot?`, `tabId?`, `origin?` |
| `get_preview_status` | 미리보기 상태·확정/피드백 조회 (`GET /previews/:id` 또는 `GET /previews`) | `previewId?`, `workspaceRoot?`, `includeClosed?` |
| `clear_preview` | 열린 미리보기 정리 (`POST /previews/clear`) | `previewIds?` |

`claimed` 항목에 대한 `mark_changes_applied`·`release_changes`·`renew_changes` 호출은 `list_pending_changes({ claim: true })`가 반환한 `claimToken`이 필요하며, 누락·불일치 시 요청 전체가 `409 claim-token-mismatch`로 거부됩니다(`pending` 항목을 직접 `applied`/`skipped` 처리할 때는 불필요). 선점 후 장기 작업 중에는 `CSSPICKER_CLAIM_TIMEOUT_MS`(기본 2시간)가 지나기 전에 `renew_changes`를 주기적으로 호출하세요.

### 5.4 HTTP API 요약

| 메서드 | 경로 | 용도 |
| :--- | :--- | :--- |
| `GET` | `/health` | 상태·버전·대기/선점 건수 (`service: "csspicker-daemon"` 포함) |
| `GET` | `/pair?code=` | 60초 1회용 코드로 페어링 토큰 교환 (Host·코드 검증만) |
| `POST` | `/pair/code` | `csspicker-daemon pair` 전용 1회용 코드 발급 |
| `GET` | `/inspector.js` | Shadow DOM 인스펙터 IIFE 번들 정적 서빙 (공개, 루프백 웹 Origin만) |
| `POST` | `/auth/bootstrap` | 15분 유효·Origin 귀속 부트스트랩 토큰 발급 (공개, 루프백 웹 Origin만) |
| `POST` | `/changes` | 변경 초안 등록·파이프라인 처리 |
| `GET` | `/changes/pending` | 대기 변경 **읽기 전용** 조회 (`?limit&workspaceRoot&includeClaimed`) |
| `POST` | `/changes/claim` | `pending → claimed` 선점 (`{ ids?, limit?, workspaceRoot?, consumerId? }`, 응답에 `claimToken`·`claimedAt`) |
| `POST` | `/changes/applied` | `applied`/`skipped` 표시 (`claimed` 항목은 `claimToken` 필요) |
| `POST` | `/changes/release` | 선점 해제 (`claimToken`, Extension 강제 해제는 생략 가능) |
| `POST` | `/changes/renew` | 선점 만료 연장 (`{ ids, claimToken }`) |
| `DELETE` | `/changes/:id` | `pending` 변경 삭제 |
| `GET` | `/changes` | id 목록(`?ids=a,b`)으로 종결 포함 상태 조회(재동기화) |
| `POST` | `/screenshots` | 스크린샷 업로드 |
| `GET` | `/screenshots/:id` | 스크린샷 조회 |
| `GET` | `/project-roots` | 수동 프로젝트 루트 바인딩 조회 |
| `PUT` | `/project-roots` | 수동 프로젝트 루트 바인딩 저장 |
| `DELETE` | `/project-roots` | 수동 프로젝트 루트 바인딩 삭제 |
| `POST` | `/previews` | 미리보기 세션 생성 (MCP 전용) |
| `GET` | `/previews` | 미리보기 세션 목록 조회 |
| `GET` | `/previews/:id` | 미리보기 세션 단건 조회 |
| `POST` | `/previews/:id/decision` | 미리보기 시안 확정·거절·수정 피드백 (Extension 전용) |
| `POST` | `/previews/clear` | 미리보기 세션 정리 |
| `GET` | `/agents` | 감지된 Headless 에이전트 목록·설정 조회 |
| `PUT` | `/agents/config` | 에이전트 실행 모드 설정 저장 (Extension 전용) |
| `POST` | `/runs` | Headless 에이전트 실행 시작 (Extension 전용) |
| `GET` | `/runs/:runId` | 실행 상태·로그 조회 |
| `POST` | `/runs/:runId/cancel` | 실행 취소 (Extension 전용) |
| `WS` | `/ws` | Extension·인스펙터 실시간 이벤트 (서브프로토콜 `csspicker`) |

`GET /pair?code=`, `GET /inspector.js`, `POST /auth/bootstrap`을 제외한 HTTP 요청은 루프백 Host(`127.0.0.1:<port>`·`localhost:<port>`·`[::1]:<port>` 중 정확히 데몬 포트)와 `X-CSSPicker-Token` 검증이 필요하고, WS 요청은 같은 Host 검증과 `Sec-WebSocket-Protocol: csspicker, csspicker.token.<token>` 검증이 필요합니다. `/inspector.js`·`/auth/bootstrap`은 공개 경로이지만 루프백 웹 Origin으로 제한되며, 부트스트랩 토큰은 15분 유효·Origin 귀속입니다. Extension Origin(`chrome-extension://<id>`)이 있으면 허용 ID 목록도 검사하고, CORS는 루프백 웹 Origin에 한해 허용됩니다. 인증 헤더는 `X-CSSPicker-Token` 단일입니다.

### 5.5 레거시: Chrome Extension (유지보수 최소화)

> 스크립트 모드·원커맨드 도입 이후 Extension은 레거시/유지보수 최소화 경로입니다. 새 사용은 2.1~2.2의 스크립트 모드를 권장합니다.

```bash
# 개발 모드
pnpm --filter @csspicker/extension dev

# 배포용 빌드 (wxt build + manifest 검증)
pnpm --filter @csspicker/extension build
```

빌드 산출물은 `packages/extension/output/chrome-mv3`입니다. Chrome `chrome://extensions`의 개발자 모드에서 "압축해제된 확장 프로그램을 로드"로 이 디렉터리를 선택합니다. 빌드·로드 후 툴바의 **CSSPicker 아이콘**을 클릭하면 SidePanel이 열립니다(아이콘이 보이지 않으면 퍼즐 조각 메뉴에서 고정).

페어링은 데몬이 발급한 60초 1회용 코드 URL(`http://127.0.0.1:<port>/pair?code=<one-time>`, 또는 `csspicker-daemon pair`)을 여는 방식입니다. Extension의 `/pair` 전용 content script가 페이지가 표시한 토큰을 Service Worker로 전달하고, SW는 메시지 출처가 같은 포트의 `http://127.0.0.1:<port>/pair`인지 확인한 뒤 같은 포트 `GET /health`가 `200` + `service: "csspicker-daemon"`일 때만 `{ port, token }`을 `chrome.storage.session` 키 `csspicker.pairing`에 저장합니다(이전 버전의 `chrome.storage.local` 값은 기동 시 best-effort로 정리). 검증에 실패하면(다른 로컬 서버의 위조 `/pair`, `401`, `service` 불일치, 네트워크 오류) 저장하지 않고 기존 페어링을 유지하며, SidePanel의 재페어링 배너가 실패를 알리고 재시도 안내를 표시합니다. **`chrome.storage.session`은 브라우저 세션 단위**이므로 Chrome을 재시작하면 다시 페어링해야 합니다. 연결 시 Extension은 마지막 성공 포트 → `49152~49161` 순서로 `GET /health`를 프로브해 `service: "csspicker-daemon"`인 포트를 찾고, `401`이면 `pairing: 'required'` 상태로 전환합니다. SidePanel(`entrypoints/sidepanel/App.tsx`)은 `pairing: 'required'`이거나 배치 전송이 재페어링을 요구하면 `PairingBanner`로 자동 페어링 대기(60초)·성공·실패를 표시하고, 실패 시에만 재시도 안내(`/pair` 페이지 다시 열기·`csspicker-daemon pair` 재실행)를 노출합니다. 토큰 수동 입력 UI는 없으며 토큰 원문은 표시하지 않습니다.

대상 앱 제약: `host_permissions`와 content script `matches`는 다음 로컬 Origin만 허용합니다.

- `http://127.0.0.1/*`
- `http://localhost/*`
- `http://[::1]/*`

따라서 Extension으로 대상 UI를 조작하려면 대상 React 앱은 위 Origin 중 하나로 뜬 로컬 개발 서버여야 합니다.

필수 권한은 `sidePanel`, `activeTab`, `debugger`, `storage`이며 `optional_permissions`는 없습니다. 툴바 `action` 아이콘은 `sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`로 SidePanel 열기에 연결됩니다.

#### 5.5.1 레거시 Extension 사용 흐름

툴바의 CSSPicker 아이콘으로 SidePanel을 열고, 데몬이 켜져 있으며 연결 상태가 `연결됨`일 때 다음 순서로 사용합니다. 연결 상태가 `재페어링 필요`이면 먼저 새 `/pair` URL로 페어링하세요.

1. **요소 선택·DOM 이동** — `Pick 시작`을 누르고 페이지에서 요소를 클릭합니다(`Escape`로 취소). React Fiber를 찾지 못한 페이지는 컴포넌트 편집 대신 Raw CSS만 사용할 수 있다는 안내가 표시됩니다. `DOM 이동` 모드에서는 같은 부모 안 요소를 드래그해 순서를 바꾸며(Undo/Redo 최대 50건), 이동은 `dom_move` 변경으로 큐에 등록됩니다.
2. **범위 선택** — Breadcrumb에서 컴포넌트 계층을 확인하고 `이 요소만`·`같은 컴포넌트 전부`·`안쪽 세부 영역` 중 하나를 고릅니다. 함께 바뀌는 요소가 2개 이상이면 영향 확인 체크가 필요합니다.
3. **변경 입력** — 상단의 `스타일 변경 요청(자연어)`에 "배경색을 토마토색으로"처럼 작성하거나 `참고 메모`를 남깁니다. 세부 조정은 `고급 옵션 (CSS 속성 편집)`을 펼쳐 상태(`:hover` 등)·CSS 선언·단위·Raw CSS로 입력합니다.
4. **프리뷰 확인** — `프리뷰` 체크로 페이지에 즉시 적용해 확인하고, `Light/Dark`·`Desktop/Mobile(390px)` 미리보기 토글로 배경과 뷰포트를 바꿔 볼 수 있습니다. 선택을 바꾸면 초안은 배치 큐에 남습니다.
5. **전송·적용** — 설치된 Headless 코딩 에이전트 CLI(`claude`·`codex`·`opencode`·`gemini`)가 감지되면 버튼이 `적용`으로 바뀌어 즉시 소스 반영을 실행합니다. `AgentRunStatus`에서 실행 모드(자동 선택·개별 CLI·MCP 큐)를 고르고 실시간 로그·취소를 다루며, 설정은 `~/.csspicker/agent-config.json`(`0600`)에 저장됩니다. CLI가 없으면 기존처럼 `Pending 일괄 전송`을 누르면 현재 탭의 전송 가능한 초안이 데몬으로 전송되고 상태가 `초안 → 대기`로 바뀝니다. 큐에서 `프리뷰`·`Undo`·`강제 해제`·`동기화 불확실` 재전송을 관리하고, `전체 탭 보기`로 다른 탭 초안까지 볼 수 있습니다.
6. **에이전트 반영·라이브 프리뷰** — 에이전트가 MCP `preview_styles`로 보낸 시안은 `AgentPreviewPanel`에서 여러 시안을 라이브로 비교·확정·되돌리기·수정 피드백할 수 있습니다. 큐 반영은 에이전트가 MCP `list_pending_changes({ claim: true })`로 항목을 선점하고 소스에 반영한 뒤 `mark_changes_applied`로 종료하며, 장기 작업은 `renew_changes`로 선점을 연장합니다(5.3 참조).

> **팁**: 데몬을 재시작해도 토큰은 `~/.csspicker/pairing-token`에 유지되므로 Extension 재페어링 없이 다시 연결됩니다. 반대로 Chrome을 재시작하면 `chrome.storage.session`이 비워지므로 재페어링이 필요합니다.

## 6. 현재 구현 범위

| 구분 | 항목 |
| :--- | :--- |
| 구현됨 | `@csspicker/shared` 계약·큐 상태 머신(`draft → pending → claimed → applied \| skipped`) |
| 구현됨 | 데몬 HTTP/WS API, 루프백 Host(`127.0.0.1`·`localhost`·`[::1]` + 정확 포트)/Origin/토큰 인증, 포트 자동 할당, `runtime.json` `{ pid, port, version }` |
| 구현됨 | 영속 토큰 `~/.csspicker/pairing-token`, `--rotate-token`, `csspicker-daemon pair`, 1회용 코드 `/pair?code=` |
| 구현됨 | `POST /changes/claim`(읽기 전용 `GET /changes/pending`)·`claimToken` 선점 소유 검증·`POST /changes/renew`, MCP 도구 8종 |
| 구현됨 | Source Map 역매핑, 프로젝트 루트 확정, `workspaceRoot` 격리, `definitionLocation`·앵커 검증, 변경 큐 |
| 구현됨 | `<script src>` Shadow DOM 인스펙터 번들(`GET /inspector.js`)·`POST /auth/bootstrap`(15분 TTL·Origin 귀속)·무페어링 자동 재발급·데몬 미기동 무해화·루트 `pnpm daemon` 배너 스니펫 |
| 구현됨 | 루트 원커맨드 `pnpm csspicker <프로젝트-경로>` — 대상 `vite.config.*` dev 전용 인라인 플러그인 멱등 패치(`index.html` 미수정)·데몬 자동 기동/재사용·대상 dev 서버(same-origin `/__csspicker/*` 프록시·스크립트 주입)·브라우저 자동 열기(`--no-open` 생략) |
| 구현됨 | 로컬 CLI `node packages/cli/dist/bin.js init [--dry-run] [--mode <vite|html>]`·`dev` 옵션(`--port`·`--daemon-port`·`--target-port`·`--no-open`·`-- <dev-command...>`) |
| 구현됨 | `@csspicker/vite-plugin` — Vite serve 전용 JSX `data-source` 자동 주입(peerDependency `vite >=5`) |
| 레거시 유지 | Extension MV3 manifest, background 라우팅, MAIN/ISOLATED 브리지, Fiber·스타일 수집 로직, SidePanel 2D Pick·Breadcrumb·`scope`·CSS 편집·배치 큐·프리뷰 엔진·`:hover` 고정·`dom_move`·미리보기 에뮬레이션·에이전트 라이브 프리뷰·Headless CLI 실행 |
| 구현됨 | Fixture 6종(`examples/`)·Playwright E2E 하네스(`e2e/`, `test:e2e:core`·`test:e2e`) |
| 예정 (`planned`) | `@csspicker/vite-plugin` `csspicker()` 자동 주입(T-10 [P2], `docs/intent/active/INT-20261215-140847-script-embed-npx-zero-config/`) |
| 계획 (`planned`) | Windows(네이티브·WSL) 실환경 크로스 검증 (`docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/`) |

`runtime.json`에는 토큰이 기록되지 않으며, 토큰은 `~/.csspicker/pairing-token`에서만 관리합니다.

## 7. 개발

| 목적 | 명령 |
| :--- | :--- |
| 데몬 실행 | `pnpm daemon` |
| 원커맨드 CLI | `pnpm csspicker <프로젝트-경로>` (내부: `node packages/cli/dist/bin.js`) |
| 린트 | `pnpm lint` (`oxlint` + `scripts/verify-invariants.test.mjs` + `scripts/verify-invariants.mjs` + `scripts/verify-docs.mjs`) |
| 불변식만 검사 | `pnpm lint:invariants` |
| 불변식 가드 테스트 | `pnpm test:scripts` (`scripts/verify-invariants.test.mjs` + `scripts/verify-docs.test.mjs`) |
| 문서만 검사 | `pnpm lint:docs` |
| 포맷 검사 | `pnpm format:check` |
| 포맷 적용 | `pnpm format` |
| 타입 검사 | `pnpm typecheck` |
| 테스트 | `pnpm test` |
| 전체 빌드 | `pnpm build` |
| E2E 타입 검사 | `pnpm typecheck:e2e` |
| E2E 빠른 회귀 | `pnpm test:e2e:core` |
| E2E 전체 | `pnpm test:e2e` |
| Fixture 설치 | `pnpm e2e:setup` |
| Playwright Chromium 설치 | `pnpm e2e:install` |

E2E는 `pnpm install` → `pnpm e2e:setup` → `pnpm e2e:install` → `pnpm build` 순으로 준비한 뒤 실행합니다(실행 전 빌드 산출물 최신성 preflight 포함). MV3 Extension은 headed Chromium에서만 로드되며, 자세한 내용은 `e2e/README.md`를 참조하세요.

패키지 단위 명령:

```bash
pnpm --filter @csspicker/shared test
pnpm --filter @csspicker/shared typecheck
pnpm --filter @csspicker/daemon build
pnpm --filter @csspicker/daemon test
pnpm --filter @csspicker/mcp-server build
pnpm --filter @csspicker/mcp-server test
pnpm --filter @csspicker/extension build
pnpm --filter @csspicker/extension typecheck
pnpm --filter @csspicker/extension test
pnpm --filter @csspicker/vite-plugin build
pnpm --filter @csspicker/vite-plugin typecheck
pnpm --filter @csspicker/vite-plugin test
pnpm --filter csspicker build
pnpm --filter csspicker typecheck
pnpm --filter csspicker test
```

`packages/shared`를 수정하면 전체 `pnpm test`와 `pnpm typecheck`를 실행합니다.

## 8. 문제 해결

### 인스펙터 패널이 보이지 않음

- 대상 페이지 HTML `<head>`에 스니펫이 있는지, 브라우저에서 `http://127.0.0.1:49152/inspector.js`(또는 `localhost`)가 열리는지 확인합니다.
- 데몬이 실행 중인지 `pnpm daemon` 배너로 확인합니다. 배너가 출력한 실제 포트가 `49152`가 아니면 스니펫 포트도 맞춰야 합니다.
- 대상 앱이 `https://`거나 엄격한 CSP를 쓰면 2.3의 대안(same-origin 프록시·CSP 예외)을 확인합니다.
- 데몬이 꺼져 있다면 페이지는 정상 동작하고 콘솔 기동 안내 1줄만 남습니다. 데몬을 실행한 뒤 페이지를 새로고침하세요.
- 원커맨드로 실행 중이라면 대상 프로젝트에 `vite`가 설치되어 있는지, 루트 `pnpm csspicker <프로젝트-경로>`가 `already initialized` 또는 `CSSPicker ready` 안내까지 도달했는지 확인합니다.

### 모든 포트가 사용 중

데몬은 `49152~49161`가 모두 점유되면 `all ports 49152-49161 on 127.0.0.1 are in use` 오류로 종료합니다. 점유 프로세스를 정리하거나 `CSSPICKER_PORT`로 다른 포트를 지정하세요. 범위 밖 포트를 지정하면 해당 포트 하나만 시도합니다.

### MCP에서 `daemon-not-running`

데몬이 실행 중인지, `~/.csspicker/runtime.json`이 존재하고 PID가 살아 있는지 확인합니다. 런타임 파일이 없거나 손상·스키마 불일치·stale PID면 같은 오류가 반환됩니다. 저장소 루트에서 데몬을 먼저 실행하세요.

```bash
pnpm daemon
```

### `401` 또는 재페어링 필요 (레거시 Extension)

`--rotate-token`으로 토큰을 재발급했거나 저장된 페어링이 오래된 경우 `401`이 발생합니다. `pnpm --filter @csspicker/daemon pair`(전역 설치 시 `csspicker-daemon pair`)로 새 1회용 코드 URL을 받아 다시 페어링하세요. Extension 연결은 `401`을 받으면 `pairing: 'required'` 상태로 전환하고, SidePanel에 재페어링 배너를 표시합니다.

```bash
pnpm --filter @csspicker/daemon pair
```

1회용 코드는 60초 동안만 유효하므로 만료·재사용·직접 붙여넣기 실패 시 `GET /pair?code=`가 `401 invalid-pair-code`(JSON)만 반환합니다. 이때는 위 명령으로 새 코드를 다시 발급받아 진행하세요.

### SidePanel이 보이지 않음 (레거시 Extension)

툴바의 CSSPicker 아이콘이 보이지 않으면 Chrome 우측 상단의 퍼즐 조각(확장 프로그램) 메뉴에서 CSSPicker를 고정하세요. 아이콘을 클릭하면 SidePanel이 열리며, Chrome 사이드 패널 버튼의 패널 목록에서도 선택할 수 있습니다. 개발자 모드에서 로드한 Extension은 `chrome://extensions` 카드에서 ID를 확인할 수 있습니다.

### Extension을 새로 빌드했는데 변경이 반영되지 않음

`pnpm build`(또는 `pnpm --filter @csspicker/extension build`) 후에는 `chrome://extensions`에서 CSSPicker 카드의 새로고침을 누르고, 대상 앱 탭도 새로고침해야 새 content script가 주입됩니다. SidePanel은 닫았다 다시 열면 새 빌드가 로드됩니다.

### Chrome 재시작 후 `재페어링 필요`

페어링 정보는 보안을 위해 `chrome.storage.session`에만 저장되므로 Chrome을 재시작하면 사라집니다. 데몬은 계속 실행 중이므로 `pnpm --filter @csspicker/daemon pair`(전역 설치 시 `csspicker-daemon pair`)로 새 1회용 코드 URL을 발급받아 다시 페어링하세요.

### `localhost`·`127.0.0.1`·`[::1]`이 아닌 도메인에서 동작하지 않음

스크립트 모드의 부트스트랩·API·WS와 Extension의 content script·`host_permissions`는 `localhost`, `127.0.0.1`, `[::1]`의 로컬 HTTP Origin만 허용합니다. `https://`나 외부 도메인, LAN IP(`192.168.x.x` 등), 커스텀 호스트에서는 동작하지 않습니다(비루프백 요청은 `403`). 로컬 개발 서버를 허용된 루프백 Origin으로 띄우세요.

### `node_modules` 보호 영역이 `skipped`됨

역매핑된 소스가 실제 `node_modules` 안이거나 프로젝트 루트 밖이면 데몬은 `protected-area` 경고를 남기고 해당 변경을 건너뜁니다. 라이브러리 내부를 직접 수정하지 말고, 그 컴포넌트를 감싼 사용자 코드나 프로젝트 루트 바인딩을 조정하세요.

### 페어링 코드가 보이지 않음 (비TTY)

비TTY 실행에서는 1회용 코드를 출력하지 않고 스니펫과 `csspicker-daemon pair` 안내만 stderr에 남깁니다. 대화형 TTY에서 데몬을 실행하거나, `pnpm --filter @csspicker/daemon pair`(전역 설치 시 `csspicker-daemon pair`)로 페어링 URL을 발급받으세요. 스크립트 모드는 페어링 코드가 필요하지 않습니다.

### 이미 데몬이 실행 중임

`runtime.json`의 PID가 살아 있고 `/health`가 응답하면 새 데몬은 `csspicker daemon is already running` 오류와 함께 실행 중 포트 기준 스니펫 안내를 출력하고 종료합니다. 실행 중인 데몬을 재사용하거나, 종료한 뒤 다시 실행하세요.

### 원커맨드가 대상 프로젝트를 찾지 못함

`pnpm csspicker <프로젝트-경로>`는 `<프로젝트-경로>`가 필수이며 대상 디렉터리에 `vite.config.*`(`vite.config.ts`·`.js`·`.mts`·`.mjs`)가 있어야 합니다. 인자 미지정은 Exit 2, 디렉터리 부재·`vite.config.*` 미존재는 파일 수정 0건·안내 출력·Exit 1입니다. 이때 `index.html` 자동 패치로 대체하지 않으므로, 필요하면 `init --mode html` 또는 2.2의 수동 삽입을 사용하세요.

## 9. 보안

- **루프백 신뢰 모델**: 데몬은 `127.0.0.1`에만 바인딩되며 외부 인터페이스에 노출되지 않습니다. 로컬 개발 머신의 루프백 Origin(`localhost`/`127.0.0.1`/`[::1]` 임의 포트)은 개발 도구를 신뢰하는 경계로 간주합니다. 같은 머신의 다른 로컬 앱도 단기 토큰을 요청할 수 있으므로, 신뢰할 수 없는 웹 페이지나 앱이 함께 실행되는 환경에서는 데몬을 꺼 두세요.
- **DNS rebinding 방어**: `Host` 헤더는 루프백 이름 3종(`127.0.0.1`·`localhost`·`[::1]`) + 정확한 데몬 포트만 허용합니다. 그 외 Host·포트 불일치·포트 생략은 `403`이며, 토큰이 없거나 틀리면 `401`입니다. 리슨은 `127.0.0.1` 고정입니다. Extension Origin이 있으면 `chrome-extension://<id>` 허용 목록도 검사합니다.
- **부트스트랩 토큰**: `POST /auth/bootstrap`은 루프백 웹 Origin 요청에만 15분 TTL·해당 Origin 귀속(`originKey`) 단기 토큰을 발급하며, 브라우저는 이를 클로저 메모리에만 보관하고 만료 시 자동 재발급합니다. 마스터 페어링 토큰은 HTML·JS·응답 바디·콘솔·`window`·스토리지·기동 배너·로그에 노출되지 않습니다. 비루프백 Origin·`Referer`·외부 `cross-site` 요청은 `403`입니다.
- **same-origin 프록시**: CLI 래퍼의 `/__csspicker/*` 프록시는 서버 측에서 토큰을 자동 첨부하며 루프백 요청만 허용합니다.
- **페어링 토큰**: 로그·stdout·커밋·`mcp-servers.json`에 평문으로 남기지 않습니다. TTY에서도 토큰 원문은 출력하지 않으며, Extension 호환용 60초 1회용 페어링 코드 URL만 스니펫 뒤 보조 위치에 1회 출력합니다.
- **파일 권한**: `~/.csspicker/`는 `0700`, `runtime.json`·`pairing-token`은 `0600`으로 생성됩니다. `pairing-token`에는 토큰이 들어 있으므로 내용을 출력·공유하지 마세요.
- `CSSPICKER_EXTENSION_IDS`를 지정하면 허용된 Extension ID만 데몬에 접근할 수 있습니다.
- `GET /inspector.js`·`POST /auth/bootstrap`은 공개 경로이지만 루프백 웹 Origin 요청으로 제한되며, CORS도 루프백 웹 Origin에 한해 허용됩니다.

## 10. 라이선스·고지

이 저장소에는 `LICENSE` 파일이 없어 **라이선스 미정**입니다. 외부 오픈소스 의존성 고지는 `THIRD_PARTY_NOTICES.md`를 참조하세요.
