# CSSPicker

CSSPicker는 React 앱의 브라우저 화면에서 CSS를 고르고, 로컬 데몬이 그 스타일을 소스 위치로 역매핑해 에이전트가 소스에 반영하도록 돕는 도구입니다. 현재 코어 브리지(데몬·공유 계약·MCP)와 SidePanel의 Pick·편집·프리뷰 UI(`docs/intent/done/INT-20261204-014557-extension-picker-editor-ui/`), Fixture 6종·Playwright E2E 하네스, `z_skill_csspicker` 연동·`z_skill_domirror` 대체 배포(`docs/intent/done/INT-20261204-014558-fixture-e2e-and-csspicker-skill/`)가 완료되어 있고, DOM 이동(`docs/intent/done/INT-20261215-140844-dom-drag-move-edit/`), 에이전트 라이브 프리뷰(`docs/intent/done/INT-20261215-143721-agent-live-preview-before-apply/`), Headless CLI 실행기(`docs/intent/done/INT-20261215-140846-daemon-headless-cli-runner/`), Vite `data-source` 플러그인(`docs/intent/done/INT-20261215-140845-vite-data-source-plugin/`)도 구현되어 있습니다. `<script src>` Shadow DOM 인스펙터·`npx csspicker` CLI(`docs/intent/active/INT-20261215-140847-script-embed-npx-zero-config/`)는 진행 중(active)이며, Windows/WSL 실환경 크로스 검증만 `docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/`에서 계획 중입니다.

## 1. 요구사항

| 항목 | 요구사항 | 근거 |
| :--- | :--- | :--- |
| Node.js | `>=22.12` | 루트 `package.json` `engines.node` |
| pnpm | `10.26.1` | 루트 `package.json` `packageManager` |
| 브라우저 | Chrome 114+ (Manifest V3, Side Panel API) | Side Panel API 최소 지원 버전 (코드에 `minimum_chrome_version` 선언 없음) |
| 대상 앱 | 로컬 개발 서버의 React 앱 | Extension `host_permissions`·content script `matches` |

워크스페이스는 `pnpm-workspace.yaml`의 `packages/*`, `apps/*` 글롭을 사용하며, 현재 패키지는 `packages/` 아래 6개(`@csspicker/shared`, `@csspicker/daemon`, `@csspicker/mcp-server`, `@csspicker/extension`, `@csspicker/vite-plugin`, `csspicker`)입니다(`apps/` 디렉터리는 아직 없습니다). Fixture 6종(`examples/`, 이 중 단일 HTML 1종은 설치 불필요하므로 `pnpm e2e:setup` 설치 대상은 5종)과 Playwright E2E 하네스(`e2e/`)는 루트 워크스페이스 밖에 있으며 `pnpm e2e:setup`으로 별도 설치합니다(`e2e/README.md` 참조).

## 2. 빠른 시작

데몬은 별도 터미널에서 계속 실행해 둡니다.

1. 의존성 설치

   ```bash
   pnpm install
   ```

2. 전체 빌드 (`shared → extension → daemon → mcp-server → vite-plugin → csspicker` 순서)

   ```bash
   pnpm build
   ```

3. 데몬 실행 (대화형 TTY)

   ```bash
   pnpm --filter @csspicker/daemon start
   ```

4. Extension 로드·페어링·SidePanel 열기

   `pnpm build`에 Extension 빌드가 포함되어 있으므로 보통은 다시 빌드하지 않아도 됩니다. Extension만 다시 빌드하려면 다음을 실행합니다.

   ```bash
   pnpm --filter @csspicker/extension build
   ```

   `chrome://extensions` → 개발자 모드 → "압축해제된 확장 프로그램을 로드"에서 `packages/extension/output/chrome-mv3`를 선택합니다. 로드 후 툴바의 **CSSPicker 아이콘**을 클릭하면 SidePanel이 열립니다(아이콘이 보이지 않으면 퍼즐 조각 메뉴에서 고정). 코드를 다시 빌드했다면 `chrome://extensions`의 CSSPicker 카드를 새로고침하고, 대상 앱 탭도 새로고침해야 새 content script가 적용됩니다.

   페어링은 데몬이 TTY에 1회 출력하는 `http://127.0.0.1:<port>/pair?code=<one-time>`(60초 유효)를 열거나, 다른 터미널에서 `pnpm --filter @csspicker/daemon pair`(전역 설치 시 `csspicker-daemon pair`)를 실행해 받은 URL로 진행합니다. 페어링 토큰은 `~/.csspicker/pairing-token`(`0600`)에 영속 저장되며 문서·로그에 값을 기재하지 않습니다. Extension은 `/pair` 페이지에서 토큰을 자동 수령해 데몬에 연결하며, SidePanel에는 토큰 수동 입력 UI가 없습니다.

5. MCP 서버 등록 (에이전트 설정)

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

   포트·`pid`는 `~/.csspicker/runtime.json`에서, 토큰은 `~/.csspicker/pairing-token`에서 자동으로 읽으므로 `env`에 토큰을 넣지 않습니다.

   또는 `npx csspicker`로 로컬 데몬 기동과 `/__csspicker/inspector.js` 자동 주입을 함께 실행할 수 있습니다(진행 중, 2.1 참조).

### 2.1 스크립트 모드 (`npx csspicker` / `<script src>`)

Extension 설치 없이 Shadow DOM 인스펙터 번들(`/inspector.js`)을 페이지에 주입하는 방식입니다. 현재 `docs/intent/active/INT-20261215-140847-script-embed-npx-zero-config/`에서 구현 진행 중(active)입니다.

- **Dev 래퍼** — `npx csspicker`는 로컬 데몬을 자동 감지·기동한 뒤 Vite/일반 dev 서버를 실행하고, `/__csspicker/*` same-origin 프록시로 `/__csspicker/inspector.js`를 자동 주입합니다. 옵션은 `--port`, `--daemon-port`(기본 `49152`), `--target-port`, `--no-open`, `-- <dev-command...>`입니다.
- **설정 패치** — `npx csspicker init [--dry-run] [--mode <vite|html>]`는 Vite 설정 또는 `index.html`에 dev 전용 스크립트 스니펫을 멱등 패치합니다.
- **수동 삽입** — `<script src="http://127.0.0.1:49152/inspector.js" defer></script>`를 직접 넣어 사용할 수도 있습니다.

## 3. 동작 구조

```text
Chrome (로컬 React 앱)
  ├─ MAIN world content script      Fiber·스타일·소스 위치 수집
  ├─ ISOLATED world content script  nonce 검증 브리지
  └─ SidePanel                      장수명 WebSocket 호스트·Pick·편집
                 │ HTTP / WS
                 ▼
        Daemon 127.0.0.1:49152~    인증·큐·Source Map 역매핑·프로젝트 루트
                 │ stdio (JSON-RPC)
                 ▼
          MCP server (csspicker)    도구 8종 프록시
                 │
                 ▼
               Agent
```

| 구성 요소 | 역할 |
| :--- | :--- |
| MAIN world content script | 페이지 JS 컨텍스트에서 React Fiber와 computed 스타일을 읽어 Pick 결과를 만듭니다. |
| ISOLATED world content script | 세션 nonce로 MAIN world 메시지를 검증하고 Extension 런타임으로 중계합니다. |
| SidePanel | 데몬과의 장수명 WebSocket 연결을 호스트하고, 연결 상태·재페어링 배너·Pick 토글·DOM 이동·Breadcrumb·변경 범위(`scope`) 선택·CSS 편집·배치 큐·미리보기 에뮬레이션·에이전트 라이브 프리뷰·Headless 실행 상태를 제공합니다. |
| Daemon | `127.0.0.1`에 바인딩되어 인증, 변경 큐, Source Map 역매핑, 프로젝트 루트 확정을 담당합니다. |
| MCP server | stdio로 에이전트에 도구 8종을 노출하고 데몬 HTTP API를 프록시합니다. |

## 4. 패키지 구성

| 패키지 | 책임 |
| :--- | :--- |
| `@csspicker/shared` | Zod 스키마, 큐 상태 머신, 상수, HTTP·WS·MCP 공유 타입 |
| `@csspicker/daemon` | 로컬 HTTP/WS 브리지, 인증, 변경 큐, Source Map 역매핑, 런타임 파일 |
| `@csspicker/mcp-server` | MCP stdio 서버, 데몬 HTTP 프록시, `runtime.json` 자동 탐색 |
| `@csspicker/extension` | WXT 기반 Chrome MV3 확장, content script·background·SidePanel |
| `@csspicker/vite-plugin` | Vite serve 전용 JSX `data-source` 자동 주입 플러그인(peerDependency `vite >=5`) |
| `csspicker` (`packages/cli`) | CLI, bin `csspicker`, `npx csspicker` Zero-Config Dev 래퍼·`init` 설정 패치 |

의존 방향은 `@csspicker/shared` ← `daemon`·`mcp-server`·`extension`·`vite-plugin` 단방향입니다. `mcp-server`는 데몬과 HTTP로만 통신하고 큐를 직접 조작하지 않습니다.

## 5. 사용법

### 5.1 데몬

빌드 후 다음 중 하나로 실행합니다.

```bash
pnpm --filter @csspicker/daemon start
node packages/daemon/dist/bin.js
```

bin 이름은 `csspicker-daemon`입니다. 데몬은 `127.0.0.1`에만 바인딩되며, 기본 포트는 `49152`입니다. 시작 포트가 `49152~49161` 범위 안이면 범위 끝까지 순서대로 시도해 빈 포트를 자동 할당하고, 범위 밖 포트를 지정하면 그 포트 하나만 시도합니다.

| 환경변수 | 기본값 | 설명 |
| :--- | :--- | :--- |
| `CSSPICKER_PORT` | `49152` | 시작 포트(`1~65535`). `49152~49161` 안이면 자동 할당 범위의 시작점이 됩니다. |
| `CSSPICKER_CLAIM_TIMEOUT_MS` | `7200000` | `claimed` 변경의 선점 만료 시간(ms, `1~2147483647`). |
| `CSSPICKER_EXTENSION_IDS` | 미지정 | 콤마로 구분한 Extension ID 목록(`[a-p]{32}`). 미지정 시 형식과 토큰만 검증합니다. |
| `CSSPICKER_RUN_TIMEOUT_MS` | `120000` | Headless CLI 실행 타임아웃(ms, `10000~600000`). |
| `CSSPICKER_INSPECTOR_BUNDLE` | 미지정 | Shadow DOM 인스펙터 번들 경로의 선택적 override(빈 값·미지정 시 기본 번들 경로 사용). |

- 페어링 토큰은 32바이트 CSPRNG(hex)로 생성해 `~/.csspicker/pairing-token`(`0600`)에 영속 저장하며 재기동해도 유지됩니다. 재발급은 `csspicker-daemon --rotate-token`으로 수행합니다(이전 토큰 사용 세션은 `401`).
- TTY에서 실행하면 60초 유효 1회용 코드가 포함된 `http://127.0.0.1:<port>/pair?code=<one-time>` URL을 1회 출력합니다. 비TTY에서는 포트 URL과 `csspicker-daemon pair` 실행 안내만 stderr에 출력하며 토큰·코드는 출력하지 않습니다.
- `csspicker-daemon pair`는 실행 중인 데몬에서 1회용 코드를 발급받아 TTY에 페어링 URL을 1회 출력합니다(비TTY·데몬 미기동 시 비0 종료).
- 런타임 파일은 `~/.csspicker/runtime.json`(`0600`, 디렉터리 `0700`)이고 내용은 `{ pid, port, version }`입니다(토큰 미기록).
- 종료는 `Ctrl+C`(SIGINT) 또는 SIGTERM이며, PID가 일치하는 런타임 파일을 정리합니다.

### 5.2 확장 프로그램

```bash
# 개발 모드
pnpm --filter @csspicker/extension dev

# 배포용 빌드 (wxt build + manifest 검증)
pnpm --filter @csspicker/extension build
```

빌드 산출물은 `packages/extension/output/chrome-mv3`입니다. Chrome `chrome://extensions`의 개발자 모드에서 "압축해제된 확장 프로그램을 로드"로 이 디렉터리를 선택합니다.

페어링은 데몬이 발급한 60초 1회용 코드 URL(`http://127.0.0.1:<port>/pair?code=<one-time>`, 또는 `csspicker-daemon pair`)을 여는 방식입니다. Extension의 `/pair` 전용 content script가 페이지가 표시한 토큰을 Service Worker로 전달하고, SW는 메시지 출처가 같은 포트의 `http://127.0.0.1:<port>/pair`인지 확인한 뒤 같은 포트 `GET /health`가 `200` + `service: "csspicker-daemon"`일 때만 `{ port, token }`을 `chrome.storage.session` 키 `csspicker.pairing`에 저장합니다(이전 버전의 `chrome.storage.local` 값은 기동 시 best-effort로 정리). 검증에 실패하면(다른 로컬 서버의 위조 `/pair`, `401`, `service` 불일치, 네트워크 오류) 저장하지 않고 기존 페어링을 유지하며, SidePanel의 재페어링 배너가 실패를 알리고 재시도 안내를 표시합니다. **`chrome.storage.session`은 브라우저 세션 단위**이므로 Chrome을 재시작하면 다시 페어링해야 합니다(아래 5.3 참조). 연결 시 Extension은 마지막 성공 포트 → `49152~49161` 순서로 `GET /health`를 프로브해 `service: "csspicker-daemon"`인 포트를 찾고, `401`이면 `pairing: 'required'` 상태로 전환합니다. SidePanel(`entrypoints/sidepanel/App.tsx`)은 `pairing: 'required'`이거나 배치 전송이 재페어링을 요구하면 `PairingBanner`로 자동 페어링 대기(60초)·성공·실패를 표시하고, 실패 시에만 재시도 안내(`/pair` 페이지 다시 열기·`csspicker-daemon pair` 재실행)를 노출합니다. 토큰 수동 입력 UI는 없으며 토큰 원문은 표시하지 않습니다.

대상 앱 제약: `host_permissions`와 content script `matches`는 다음 로컬 Origin만 허용합니다.

- `http://127.0.0.1/*`
- `http://localhost/*`
- `http://[::1]/*`

따라서 대상 React 앱은 위 Origin 중 하나로 뜬 로컬 개발 서버여야 합니다.

필수 권한은 `sidePanel`, `activeTab`, `debugger`, `storage`이며 `optional_permissions`는 없습니다. 툴바 `action` 아이콘은 `sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`로 SidePanel 열기에 연결됩니다.

### 5.3 확장 사용 흐름

툴바의 CSSPicker 아이콘으로 SidePanel을 열고, 데몬이 켜져 있으며 연결 상태가 `연결됨`일 때 다음 순서로 사용합니다. 연결 상태가 `재페어링 필요`이면 먼저 새 `/pair` URL로 페어링하세요.

1. **요소 선택·DOM 이동** — `Pick 시작`을 누르고 페이지에서 요소를 클릭합니다(`Escape`로 취소). React Fiber를 찾지 못한 페이지는 컴포넌트 편집 대신 Raw CSS만 사용할 수 있다는 안내가 표시됩니다. `DOM 이동` 모드에서는 같은 부모 안 요소를 드래그해 순서를 바꾸며(Undo/Redo 최대 50건), 이동은 `dom_move` 변경으로 큐에 등록됩니다.
2. **범위 선택** — Breadcrumb에서 컴포넌트 계층을 확인하고 `이 요소만`·`같은 컴포넌트 전부`·`안쪽 세부 영역` 중 하나를 고릅니다. 함께 바뀌는 요소가 2개 이상이면 영향 확인 체크가 필요합니다.
3. **변경 입력** — 상단의 `스타일 변경 요청(자연어)`에 "배경색을 토마토색으로"처럼 작성하거나 `참고 메모`를 남깁니다. 세부 조정은 `고급 옵션 (CSS 속성 편집)`을 펼쳐 상태(`:hover` 등)·CSS 선언·단위·Raw CSS로 입력합니다.
4. **프리뷰 확인** — `프리뷰` 체크로 페이지에 즉시 적용해 확인하고, `Light/Dark`·`Desktop/Mobile(390px)` 미리보기 토글로 배경과 뷰포트를 바꿔 볼 수 있습니다. 선택을 바꾸면 초안은 배치 큐에 남습니다.
5. **전송·적용** — 설치된 Headless 코딩 에이전트 CLI(`claude`·`codex`·`opencode`·`gemini`)가 감지되면 버튼이 `적용`으로 바뀌어 즉시 소스 반영을 실행합니다. `AgentRunStatus`에서 실행 모드(자동 선택·개별 CLI·MCP 큐)를 고르고 실시간 로그·취소를 다루며, 설정은 `~/.csspicker/agent-config.json`(`0600`)에 저장됩니다. CLI가 없으면 기존처럼 `Pending 일괄 전송`을 누르면 현재 탭의 전송 가능한 초안이 데몬으로 전송되고 상태가 `초안 → 대기`로 바뀝니다. 큐에서 `프리뷰`·`Undo`·`강제 해제`·`동기화 불확실` 재전송을 관리하고, `전체 탭 보기`로 다른 탭 초안까지 볼 수 있습니다.
6. **에이전트 반영·라이브 프리뷰** — 에이전트가 MCP `preview_styles`로 보낸 시안은 `AgentPreviewPanel`에서 여러 시안을 라이브로 비교·확정·되돌리기·수정 피드백할 수 있습니다. 큐 반영은 에이전트가 MCP `list_pending_changes({ claim: true })`로 항목을 선점하고 소스에 반영한 뒤 `mark_changes_applied`로 종료하며, 장기 작업은 `renew_changes`로 선점을 연장합니다(5.4 참조).

> **팁**: 데몬을 재시작해도 토큰은 `~/.csspicker/pairing-token`에 유지되므로 Extension 재페어링 없이 다시 연결됩니다. 반대로 Chrome을 재시작하면 `chrome.storage.session`이 비워지므로 재페어링이 필요합니다.

### 5.4 MCP 서버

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

### 5.5 HTTP API 요약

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
| `WS` | `/ws` | Extension 실시간 이벤트 (서브프로토콜 `csspicker`) |

`GET /pair?code=`, `GET /inspector.js`, `POST /auth/bootstrap`을 제외한 HTTP 요청은 `Host: 127.0.0.1:<port>`와 `X-CSSPicker-Token` 검증이 필요하고, WS 요청은 같은 Host 검증과 `Sec-WebSocket-Protocol: csspicker, csspicker.token.<token>` 검증이 필요합니다. `/inspector.js`·`/auth/bootstrap`은 공개 경로이지만 루프백 웹 Origin으로 제한되며, 부트스트랩 토큰은 15분 유효·Origin 귀속입니다. Extension Origin(`chrome-extension://<id>`)이 있으면 허용 ID 목록도 검사하고, CORS는 루프백 웹 Origin에 한해 허용됩니다. 인증 헤더는 `X-CSSPicker-Token` 단일입니다.

## 6. 현재 구현 범위

| 구분 | 항목 |
| :--- | :--- |
| 구현됨 | `@csspicker/shared` 계약·큐 상태 머신(`draft → pending → claimed → applied \| skipped`) |
| 구현됨 | 데몬 HTTP/WS API, Host/Origin/토큰 인증, 포트 자동 할당, `runtime.json` `{ pid, port, version }` |
| 구현됨 | 영속 토큰 `~/.csspicker/pairing-token`, `--rotate-token`, `csspicker-daemon pair`, 1회용 코드 `/pair?code=` |
| 구현됨 | `POST /changes/claim`(읽기 전용 `GET /changes/pending`)·`claimToken` 선점 소유 검증·`POST /changes/renew`, MCP 도구 8종 |
| 구현됨 | Source Map 역매핑, 프로젝트 루트 확정, `workspaceRoot` 격리, `definitionLocation`·앵커 검증, 변경 큐 |
| 구현됨 | Extension MV3 manifest, background 라우팅, MAIN/ISOLATED 브리지, Fiber·스타일 수집 로직 |
| 구현됨 | Extension 포트 프로브(`/health` `service` 확인)·백오프 재프로브·재동기화, 페어링 저장 모듈(`chrome.storage.session` + `TRUSTED_CONTEXTS`) |
| 구현됨 | SidePanel 2D Pick 트리거·Breadcrumb·`scope` 선택·자연어 스타일 요청(`styleRequest`)·CSS 편집(Diff·단위·Raw CSS·메모·고급 옵션)·배치 전송 큐 |
| 구현됨 | 프리뷰 엔진·Shadow DOM Overlay·`:hover` 고정 |
| 구현됨 | SidePanel 자동 페어링 대기·재페어링 배너(`PairingBanner`, 토큰 수동 입력 UI 없음) |
| 구현됨 | 툴바 `action` 아이콘 클릭 → SidePanel 열기(`openPanelOnActionClick`) |
| 구현됨 | DOM 이동(`dom_move`) — 같은 부모 안 요소 드래그 순서 변경·Undo/Redo(최대 50건), MCP `list_pending_changes` 전달 |
| 구현됨 | 미리보기 에뮬레이션 토글(`PreviewEmulationToggle`: Light/Dark·Desktop/Mobile 390px) |
| 구현됨 | 에이전트 라이브 프리뷰(`AgentPreviewPanel`, MCP `preview_styles`·`get_preview_status`·`clear_preview`) |
| 구현됨 | Headless 코딩 에이전트 CLI(`claude`·`codex`·`opencode`·`gemini`) 자동 탐지·실행·취소(`AgentRunStatus`, `~/.csspicker/agent-config.json` `0600`) |
| 구현됨 | `@csspicker/vite-plugin` — Vite serve 전용 JSX `data-source` 자동 주입(peerDependency `vite >=5`) |
| 구현됨 | Fixture 6종(`examples/`)·Playwright E2E 하네스(`e2e/`, `test:e2e:core`·`test:e2e`) |
| 진행 중 (`active`) | `<script src>` Shadow DOM 인스펙터 번들(`GET /inspector.js`)·`npx csspicker` Dev 래퍼·`init` 설정 패치 (`docs/intent/active/INT-20261215-140847-script-embed-npx-zero-config/`) |
| 계획 (`planned`) | Windows(네이티브·WSL) 실환경 크로스 검증 (`docs/intent/planned/INT-20261211-214414-windows-wsl-e2e-cross-verify/`) |

`runtime.json`에는 토큰이 기록되지 않으며, 토큰은 `~/.csspicker/pairing-token`에서만 관리합니다.

## 7. 개발

| 목적 | 명령 |
| :--- | :--- |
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

### 모든 포트가 사용 중

데몬은 `49152~49161`가 모두 점유되면 `all ports 49152-49161 on 127.0.0.1 are in use` 오류로 종료합니다. 점유 프로세스를 정리하거나 `CSSPICKER_PORT`로 다른 포트를 지정하세요. 범위 밖 포트를 지정하면 해당 포트 하나만 시도합니다.

### MCP에서 `daemon-not-running`

데몬이 실행 중인지, `~/.csspicker/runtime.json`이 존재하고 PID가 살아 있는지 확인합니다. 런타임 파일이 없거나 손상·스키마 불일치·stale PID면 같은 오류가 반환됩니다. 저장소 루트에서 데몬을 먼저 실행하세요.

```bash
pnpm --filter @csspicker/daemon start
```

### `401` 또는 재페어링 필요

`--rotate-token`으로 토큰을 재발급했거나 저장된 페어링이 오래된 경우 `401`이 발생합니다. `pnpm --filter @csspicker/daemon pair`(전역 설치 시 `csspicker-daemon pair`)로 새 1회용 코드 URL을 받아 다시 페어링하세요. Extension 연결은 `401`을 받으면 `pairing: 'required'` 상태로 전환하고, SidePanel에 재페어링 배너를 표시합니다.

```bash
pnpm --filter @csspicker/daemon pair
```

1회용 코드는 60초 동안만 유효하므로 만료·재사용·직접 붙여넣기 실패 시 `GET /pair?code=`가 `401 invalid-pair-code`(JSON)만 반환합니다. 이때는 위 명령으로 새 코드를 다시 발급받아 진행하세요.

### SidePanel이 보이지 않음

툴바의 CSSPicker 아이콘이 보이지 않으면 Chrome 우측 상단의 퍼즐 조각(확장 프로그램) 메뉴에서 CSSPicker를 고정하세요. 아이콘을 클릭하면 SidePanel이 열리며, Chrome 사이드 패널 버튼의 패널 목록에서도 선택할 수 있습니다. 개발자 모드에서 로드한 Extension은 `chrome://extensions` 카드에서 ID를 확인할 수 있습니다.

### Extension을 새로 빌드했는데 변경이 반영되지 않음

`pnpm build`(또는 `pnpm --filter @csspicker/extension build`) 후에는 `chrome://extensions`에서 CSSPicker 카드의 새로고침을 누르고, 대상 앱 탭도 새로고침해야 새 content script가 주입됩니다. SidePanel은 닫았다 다시 열면 새 빌드가 로드됩니다.

### Chrome 재시작 후 `재페어링 필요`

페어링 정보는 보안을 위해 `chrome.storage.session`에만 저장되므로 Chrome을 재시작하면 사라집니다. 데몬은 계속 실행 중이므로 `pnpm --filter @csspicker/daemon pair`(전역 설치 시 `csspicker-daemon pair`)로 새 1회용 코드 URL을 발급받아 다시 페어링하세요.

### `localhost`가 아닌 도메인에서 동작하지 않음

content script와 `host_permissions`는 `127.0.0.1`, `localhost`, `[::1]`의 HTTP Origin만 허용합니다. `https://`나 외부 도메인, 커스텀 호스트에서는 Pick이 동작하지 않습니다. 로컬 개발 서버를 허용된 Origin으로 띄우세요.

### `node_modules` 보호 영역이 `skipped`됨

역매핑된 소스가 실제 `node_modules` 안이거나 프로젝트 루트 밖이면 데몬은 `protected-area` 경고를 남기고 해당 변경을 건너뜁니다. 라이브러리 내부를 직접 수정하지 말고, 그 컴포넌트를 감싼 사용자 코드나 프로젝트 루트 바인딩을 조정하세요.

### 토큰이 보이지 않음 (비TTY)

비TTY 실행에서는 1회용 코드를 출력하지 않고 포트 URL과 `csspicker-daemon pair` 안내만 stderr에 남깁니다. 대화형 TTY에서 데몬을 실행하거나, `pnpm --filter @csspicker/daemon pair`(전역 설치 시 `csspicker-daemon pair`)로 페어링 URL을 발급받으세요.

### 이미 데몬이 실행 중임

`runtime.json`의 PID가 살아 있고 `/health`가 응답하면 새 데몬은 `csspicker daemon is already running` 오류로 종료합니다. 기존 데몬을 종료한 뒤 다시 실행하세요.

## 9. 보안

- 데몬은 `127.0.0.1`에만 바인딩되며 외부 인터페이스에 노출되지 않습니다.
- `Host`가 정확히 `127.0.0.1:<port>`가 아니면 `403`, 토큰이 없거나 틀리면 `401`입니다. Extension Origin이 있으면 `chrome-extension://<id>` 허용 목록도 검사합니다.
- 페어링 토큰은 로그·stdout·커밋·`mcp-servers.json`에 평문으로 남기지 않습니다. TTY에서도 토큰 원문은 출력하지 않으며, 60초 1회용 페어링 코드 URL만 1회 출력합니다.
- `~/.csspicker/`는 `0700`, `runtime.json`·`pairing-token`은 `0600`으로 생성됩니다. `pairing-token`에는 토큰이 들어 있으므로 내용을 출력·공유하지 마세요.
- `CSSPICKER_EXTENSION_IDS`를 지정하면 허용된 Extension ID만 데몬에 접근할 수 있습니다.
- `GET /inspector.js`·`POST /auth/bootstrap`은 공개 경로이지만 루프백 웹 Origin 요청으로 제한되며, 부트스트랩 토큰은 15분 유효·Origin 귀속입니다. CORS도 루프백 웹 Origin에 한해 허용됩니다.

## 10. 라이선스·고지

이 저장소에는 `LICENSE` 파일이 없어 **라이선스 미정**입니다. 외부 오픈소스 의존성 고지는 `THIRD_PARTY_NOTICES.md`를 참조하세요.
