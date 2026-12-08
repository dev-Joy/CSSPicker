# CSSPicker

CSSPicker는 React 앱의 브라우저 화면에서 CSS를 고르고, 로컬 데몬이 그 스타일을 소스 위치로 역매핑해 에이전트가 소스에 반영하도록 돕는 도구입니다. 현재 코어 브리지(데몬·공유 계약·MCP)와 SidePanel의 Pick·편집·프리뷰 UI·3D 레이어 뷰(`docs/intent/done/INT-20261204-014557-extension-picker-editor-ui/`)가 구현되어 있고, Fixture 4종·Playwright E2E 하네스가 추가되었습니다. `z_skill_csspicker` 연동, Windows/WSL 크로스 검증, `z_skill_domirror` 대체 배포는 `docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/` 계획입니다.

## 1. 요구사항

| 항목 | 요구사항 | 근거 |
| :--- | :--- | :--- |
| Node.js | `>=22.12` | 루트 `package.json` `engines.node` |
| pnpm | `10.26.1` | 루트 `package.json` `packageManager` |
| 브라우저 | Chrome (Manifest V3) | `packages/extension/wxt.config.ts` |
| 대상 앱 | 로컬 개발 서버의 React 앱 | Extension `host_permissions`·content script `matches` |

워크스페이스는 `pnpm-workspace.yaml`의 `packages/*`, `apps/*` 글롭을 사용하며, 현재 패키지는 `packages/` 아래 4개입니다(`apps/` 디렉터리는 아직 없습니다). Fixture 4종(`examples/`)과 Playwright E2E 하네스(`e2e/`)는 루트 워크스페이스 밖에 있으며 `pnpm e2e:setup`으로 별도 설치합니다(`e2e/README.md` 참조).

## 2. 빠른 시작

데몬은 별도 터미널에서 계속 실행해 둡니다.

1. 의존성 설치

   ```bash
   pnpm install
   ```

2. 전체 빌드

   ```bash
   pnpm build
   ```

3. 데몬 실행 (대화형 TTY)

   ```bash
   pnpm --filter @csspicker/daemon start
   ```

4. Extension 빌드 후 Chrome에 로드하고 페어링

   ```bash
   pnpm --filter @csspicker/extension build
   ```

   `chrome://extensions` → 개발자 모드 → "압축해제된 확장 프로그램을 로드"에서 `packages/extension/output/chrome-mv3`를 선택합니다. 페어링은 데몬이 TTY에 1회 출력하는 `http://127.0.0.1:<port>/pair?code=<one-time>`(60초 유효)를 열거나, 다른 터미널에서 `csspicker-daemon pair`를 실행해 받은 URL로 진행합니다. 페어링 토큰은 `~/.csspicker/pairing-token`(`0600`)에 영속 저장되며 문서·로그에 값을 기재하지 않습니다. Extension은 `/pair` 페이지에서 토큰을 자동 수령해 데몬에 연결하며, SidePanel에는 토큰 수동 입력 UI가 없습니다.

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

## 3. 동작 구조

```text
Chrome (로컬 React 앱)
  ├─ MAIN world content script      Fiber·스타일·소스 위치 수집
  ├─ ISOLATED world content script  nonce 검증 브리지
  └─ SidePanel                      장수명 WebSocket 호스트·Pick·편집·3D 뷰
                 │ HTTP / WS
                 ▼
        Daemon 127.0.0.1:19520~    인증·큐·Source Map 역매핑·프로젝트 루트
                 │ stdio (JSON-RPC)
                 ▼
          MCP server (csspicker)    도구 5종 프록시
                 │
                 ▼
               Agent
```

| 구성 요소 | 역할 |
| :--- | :--- |
| MAIN world content script | 페이지 JS 컨텍스트에서 React Fiber와 computed 스타일을 읽어 Pick 결과를 만듭니다. |
| ISOLATED world content script | 세션 nonce로 MAIN world 메시지를 검증하고 Extension 런타임으로 중계합니다. |
| SidePanel | 데몬과의 장수명 WebSocket 연결을 호스트하고, 연결 상태·재페어링 배너·Pick 토글·Breadcrumb·변경 범위(`scope`) 선택·CSS 편집·배치 큐·3D 레이어 뷰를 제공합니다. |
| Daemon | `127.0.0.1`에 바인딩되어 인증, 변경 큐, Source Map 역매핑, 프로젝트 루트 확정을 담당합니다. |
| MCP server | stdio로 에이전트에 도구 5종을 노출하고 데몬 HTTP API를 프록시합니다. |

## 4. 패키지 구성

| 패키지 | 책임 |
| :--- | :--- |
| `@csspicker/shared` | Zod 스키마, 큐 상태 머신, 상수, HTTP·WS·MCP 공유 타입 |
| `@csspicker/daemon` | 로컬 HTTP/WS 브리지, 인증, 변경 큐, Source Map 역매핑, 런타임 파일 |
| `@csspicker/mcp-server` | MCP stdio 서버, 데몬 HTTP 프록시, `runtime.json` 자동 탐색 |
| `@csspicker/extension` | WXT 기반 Chrome MV3 확장, content script·background·SidePanel |

의존 방향은 `@csspicker/shared` ← `daemon`·`mcp-server`·`extension` 단방향입니다. `mcp-server`는 데몬과 HTTP로만 통신하고 큐를 직접 조작하지 않습니다.

## 5. 사용법

### 5.1 데몬

빌드 후 다음 중 하나로 실행합니다.

```bash
pnpm --filter @csspicker/daemon start
node packages/daemon/dist/bin.js
```

bin 이름은 `csspicker-daemon`입니다. 데몬은 `127.0.0.1`에만 바인딩되며, 기본 포트는 `19520`입니다. 시작 포트가 `19520~19529` 범위 안이면 범위 끝까지 순서대로 시도해 빈 포트를 자동 할당하고, 범위 밖 포트를 지정하면 그 포트 하나만 시도합니다.

| 환경변수 | 기본값 | 설명 |
| :--- | :--- | :--- |
| `CSSPICKER_PORT` | `19520` | 시작 포트(`1~65535`). `19520~19529` 안이면 자동 할당 범위의 시작점이 됩니다. |
| `CSSPICKER_CLAIM_TIMEOUT_MS` | `7200000` | `claimed` 변경의 선점 만료 시간(ms, `1~2147483647`). |
| `CSSPICKER_EXTENSION_IDS` | 미지정 | 콤마로 구분한 Extension ID 목록(`[a-p]{32}`). 미지정 시 형식과 토큰만 검증합니다. |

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

페어링은 데몬이 발급한 60초 1회용 코드 URL(`http://127.0.0.1:<port>/pair?code=<one-time>`, 또는 `csspicker-daemon pair`)을 여는 방식입니다. Extension의 `/pair` 전용 content script가 페이지가 표시한 토큰을 Service Worker로 전달하고, SW는 메시지 출처가 같은 포트의 `http://127.0.0.1:<port>/pair`인지 확인한 뒤 같은 포트 `GET /health`가 `200` + `service: "csspicker-daemon"`일 때만 `{ port, token }`을 `chrome.storage.local` 키 `csspicker.pairing`에 저장합니다. 검증에 실패하면(다른 로컬 서버의 위조 `/pair`, `401`, `service` 불일치, 네트워크 오류) 저장하지 않고 기존 페어링을 유지하며, 페이지의 1회 복사 버튼으로 토큰을 복사해 수동으로 페어링할 수 있습니다. 연결 시 Extension은 마지막 성공 포트 → `19520~19529` 순서로 `GET /health`를 프로브해 `service: "csspicker-daemon"`인 포트를 찾고, `401`이면 `pairing: 'required'` 상태로 전환합니다. SidePanel(`entrypoints/sidepanel/App.tsx`)은 `pairing: 'required'`이거나 배치 전송이 재페어링을 요구하면 `PairingBanner`로 자동 페어링 대기(60초)·성공·실패를 표시하고, 실패 시에만 재시도 안내(복사 폴백)를 노출합니다. 토큰 수동 입력 UI는 없으며 토큰 원문은 표시하지 않습니다.

대상 앱 제약: `host_permissions`와 content script `matches`는 다음 로컬 Origin만 허용합니다.

- `http://127.0.0.1/*`
- `http://localhost/*`
- `http://[::1]/*`

따라서 대상 React 앱은 위 Origin 중 하나로 뜬 로컬 개발 서버여야 합니다.

필수 권한은 `sidePanel`, `activeTab`, `debugger`, `storage`이며 `optional_permissions`는 없습니다.

### 5.3 MCP 서버

```bash
pnpm --filter @csspicker/mcp-server build
node packages/mcp-server/dist/index.js
```

bin 이름은 `csspicker-mcp`입니다. stdio 전송을 사용하며 stdout은 JSON-RPC 전용입니다. 서버는 `~/.csspicker/runtime.json`에서 데몬 포트·`pid`를, `~/.csspicker/pairing-token`에서 토큰을 자동으로 읽으므로 실행 환경에 토큰을 넣을 필요가 없습니다. 데몬이 꺼져 있거나 런타임 파일이 오래되면 `daemon-not-running`, 연결이 거부되면 `daemon-unreachable`, 토큰이 맞지 않으면 `daemon-token-mismatch` 구조화 오류를 반환합니다.

`src/mcp/mcp-servers.json` 형식(하네스 중립 `command`/`args`/`env`) 등록 예:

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

`claimed` 항목에 대한 `mark_changes_applied`·`release_changes`·`renew_changes` 호출은 `list_pending_changes({ claim: true })`가 반환한 `claimToken`이 필요하며, 누락·불일치 시 요청 전체가 `409 claim-token-mismatch`로 거부됩니다(`pending` 항목을 직접 `applied`/`skipped` 처리할 때는 불필요). 선점 후 장기 작업 중에는 `CSSPICKER_CLAIM_TIMEOUT_MS`(기본 2시간)가 지나기 전에 `renew_changes`를 주기적으로 호출하세요.

### 5.4 HTTP API 요약

| 메서드 | 경로 | 용도 |
| :--- | :--- | :--- |
| `GET` | `/health` | 상태·버전·대기/선점 건수 (`service: "csspicker-daemon"` 포함) |
| `GET` | `/pair?code=` | 60초 1회용 코드로 페어링 토큰 교환 (Host·코드 검증만) |
| `POST` | `/pair/code` | `csspicker-daemon pair` 전용 1회용 코드 발급 |
| `POST` | `/changes` | 변경 초안 등록·파이프라인 처리 |
| `GET` | `/changes/pending` | 대기 변경 **읽기 전용** 조회 (`?limit&workspaceRoot&includeClaimed`) |
| `POST` | `/changes/claim` | `pending → claimed` 선점 (`{ ids?, limit?, workspaceRoot?, consumerId? }`, 응답에 `claimToken`·`claimedAt`) |
| `POST` | `/changes/applied` | `applied`/`skipped` 표시 (`claimed` 항목은 `claimToken` 필요) |
| `POST` | `/changes/release` | 선점 해제 (`claimToken`, Extension 강제 해제는 생략 가능) |
| `POST` | `/changes/renew` | 선점 만료 연장 (`{ ids, claimToken }`) |
| `DELETE` | `/changes/:id` | `pending` 변경 삭제 |
| `GET` | `/changes` | 변경 이력 조회 |
| `POST` | `/screenshots` | 스크린샷 업로드 |
| `GET` | `/screenshots/:id` | 스크린샷 조회 |
| `GET` | `/project-roots` | 수동 프로젝트 루트 바인딩 조회 |
| `PUT` | `/project-roots` | 수동 프로젝트 루트 바인딩 저장 |
| `DELETE` | `/project-roots` | 수동 프로젝트 루트 바인딩 삭제 |
| `WS` | `/ws` | Extension 실시간 이벤트 (서브프로토콜 `csspicker`) |

`GET /pair?code=`를 제외한 HTTP 요청은 `Host: 127.0.0.1:<port>`와 `X-CSSPicker-Token` 검증이 필요하고, WS 요청은 같은 Host 검증과 `Sec-WebSocket-Protocol: csspicker, csspicker.token.<token>` 검증이 필요합니다. Extension Origin(`chrome-extension://<id>`)이 있으면 허용 ID 목록도 검사합니다. 인증 헤더는 `X-CSSPicker-Token` 단일입니다.

## 6. 현재 구현 범위

| 구분 | 항목 |
| :--- | :--- |
| 구현됨 | `@csspicker/shared` 계약·큐 상태 머신(`draft → pending → claimed → applied \| skipped`) |
| 구현됨 | 데몬 HTTP/WS API, Host/Origin/토큰 인증, 포트 자동 할당, `runtime.json` `{ pid, port, version }` |
| 구현됨 | 영속 토큰 `~/.csspicker/pairing-token`, `--rotate-token`, `csspicker-daemon pair`, 1회용 코드 `/pair?code=` |
| 구현됨 | `POST /changes/claim`(읽기 전용 `GET /changes/pending`)·`claimToken` 선점 소유 검증·`POST /changes/renew`, MCP 도구 5종 |
| 구현됨 | Source Map 역매핑, 프로젝트 루트 확정, `workspaceRoot` 격리, `definitionLocation`·앵커 검증, 변경 큐 |
| 구현됨 | Extension MV3 manifest, background 라우팅, MAIN/ISOLATED 브리지, Fiber·스타일 수집 로직 |
| 구현됨 | Extension 포트 프로브(`/health` `service` 확인)·백오프 재프로브·재동기화, 페어링 저장 모듈(`chrome.storage.local`) |
| 구현됨 | SidePanel 2D Pick 트리거·Breadcrumb·`scope` 선택·CSS 편집(Diff·단위·Raw CSS·메모)·배치 전송 큐 |
| 구현됨 | 프리뷰 엔진·Shadow DOM Overlay·`:hover` 고정·3D 레이어 뷰 |
| 구현됨 | SidePanel 자동 페어링 대기·재페어링 배너(`PairingBanner`, 토큰 수동 입력 UI 없음) |
| 구현됨 | Fixture 4종(`examples/`)·Playwright E2E 하네스(`e2e/`, `test:e2e:core`·`test:e2e`) |
| 미구현 (③ 계획) | `z_skill_csspicker` 연동, Windows(네이티브·WSL) 실환경 크로스 검증, `z_skill_domirror` 대체 배포 |

`runtime.json`에는 토큰이 기록되지 않으며, 토큰은 `~/.csspicker/pairing-token`에서만 관리합니다.

## 7. 개발

| 목적 | 명령 |
| :--- | :--- |
| 린트 | `pnpm lint` (`oxlint` + `scripts/verify-invariants.mjs` + `scripts/verify-docs.mjs`) |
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

E2E는 `pnpm install` → `pnpm e2e:setup` → `pnpm e2e:install` → `pnpm build` 순으로 준비한 뒤 실행합니다. MV3 Extension은 headed Chromium에서만 로드되며, 자세한 내용은 `e2e/README.md`를 참조하세요.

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
```

`packages/shared`를 수정하면 전체 `pnpm test`와 `pnpm typecheck`를 실행합니다.

## 8. 문제 해결

### 모든 포트가 사용 중

데몬은 `19520~19529`가 모두 점유되면 `all ports 19520-19529 on 127.0.0.1 are in use` 오류로 종료합니다. 점유 프로세스를 정리하거나 `CSSPICKER_PORT`로 다른 포트를 지정하세요. 범위 밖 포트를 지정하면 해당 포트 하나만 시도합니다.

### MCP에서 `daemon-not-running`

데몬이 실행 중인지, `~/.csspicker/runtime.json`이 존재하고 PID가 살아 있는지 확인합니다. 런타임 파일이 없거나 손상·스키마 불일치·stale PID면 같은 오류가 반환됩니다. 저장소 루트에서 데몬을 먼저 실행하세요.

```bash
pnpm --filter @csspicker/daemon start
```

### `401` 또는 재페어링 필요

`--rotate-token`으로 토큰을 재발급했거나 저장된 페어링이 오래된 경우 `401`이 발생합니다. `csspicker-daemon pair`로 새 1회용 코드 URL을 받아 다시 페어링하세요. Extension 연결은 `401`을 받으면 `pairing: 'required'` 상태로 전환하고, SidePanel에 재페어링 배너를 표시합니다.

### `localhost`가 아닌 도메인에서 동작하지 않음

content script와 `host_permissions`는 `127.0.0.1`, `localhost`, `[::1]`의 HTTP Origin만 허용합니다. `https://`나 외부 도메인, 커스텀 호스트에서는 Pick이 동작하지 않습니다. 로컬 개발 서버를 허용된 Origin으로 띄우세요.

### `node_modules` 보호 영역이 `skipped`됨

역매핑된 소스가 실제 `node_modules` 안이거나 프로젝트 루트 밖이면 데몬은 `protected-area` 경고를 남기고 해당 변경을 건너뜁니다. 라이브러리 내부를 직접 수정하지 말고, 그 컴포넌트를 감싼 사용자 코드나 프로젝트 루트 바인딩을 조정하세요.

### 토큰이 보이지 않음 (비TTY)

비TTY 실행에서는 1회용 코드를 출력하지 않고 포트 URL과 `csspicker-daemon pair` 안내만 stderr에 남깁니다. 대화형 TTY에서 데몬을 실행하거나, `csspicker-daemon pair`로 페어링 URL을 발급받으세요.

### 이미 데몬이 실행 중임

`runtime.json`의 PID가 살아 있고 `/health`가 응답하면 새 데몬은 `csspicker daemon is already running` 오류로 종료합니다. 기존 데몬을 종료한 뒤 다시 실행하세요.

## 9. 보안

- 데몬은 `127.0.0.1`에만 바인딩되며 외부 인터페이스에 노출되지 않습니다.
- `Host`가 정확히 `127.0.0.1:<port>`가 아니면 `403`, 토큰이 없거나 틀리면 `401`입니다. Extension Origin이 있으면 `chrome-extension://<id>` 허용 목록도 검사합니다.
- 페어링 토큰은 로그·stdout·커밋·`mcp-servers.json`에 평문으로 남기지 않습니다. TTY에서도 토큰 원문은 출력하지 않으며, 60초 1회용 페어링 코드 URL만 1회 출력합니다.
- `~/.csspicker/`는 `0700`, `runtime.json`·`pairing-token`은 `0600`으로 생성됩니다. `pairing-token`에는 토큰이 들어 있으므로 내용을 출력·공유하지 마세요.
- `CSSPICKER_EXTENSION_IDS`를 지정하면 허용된 Extension ID만 데몬에 접근할 수 있습니다.

## 10. 라이선스·고지

이 저장소에는 `LICENSE` 파일이 없어 **라이선스 미정**입니다. 외부 오픈소스 의존성 고지는 `THIRD_PARTY_NOTICES.md`를 참조하세요.
