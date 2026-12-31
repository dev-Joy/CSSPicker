<div align="center">

# 🎯 CSSPicker

**브라우저에서 클릭·편집하면, AI 에이전트가 실제 React 소스를 수정합니다.**

[![Node](https://img.shields.io/badge/node-%3E%3D22.12-339933?logo=node.js&logoColor=white)](package.json)
[![pnpm](https://img.shields.io/badge/pnpm-12.30.1-F69220?logo=pnpm&logoColor=white)](package.json)
[![MCP](https://img.shields.io/badge/MCP-stdio%20%C2%B7%208%20tools-111827)](#53-mcp-서버)
[![Stack](https://img.shields.io/badge/React%20%C2%B7%20Vite%20%C2%B7%20Next.js-61DAFB?logo=react&logoColor=black)](#-빠른-시작)
[![Zero deps](https://img.shields.io/badge/Zero%20runtime%20deps-brightgreen)](packages/cli/package.json)

[빠른 시작](#-빠른-시작) · [주요 기능](#-주요-기능) · [Chrome 내장 AI](#-chrome-내장-ai-미리보기) · [동작 원리](#-동작-원리) · [MCP 연동 (§5.3)](#53-mcp-서버) · [레퍼런스](#-레퍼런스) · [보안](#-보안)

<br>

<img src="docs/assets/demo.gif" alt="CSSPicker 데모: 버튼 Pick → 자연어 스타일 편집·미리보기 → 대기열 전송 → MCP를 통한 소스 반영" width="880">

<sub>예제 앱(<code>examples/vite-react19-shadcn-tw4</code>) 실제 녹화 — Pick·자연어 스타일 편집·미리보기·전송 후 MCP로 <code>UpgradeButton.tsx</code>가 수정되는 전체 흐름</sub>

</div>

---

## ✨ 주요 기능

|     | 기능 | 설명 |
| :-: | :--- | :--- |
| 🎯 | **원스텝 실행 · 정밀 소스 매핑** | `csspicker` 한 번으로 dev 전용 패치·데몬·프록시·브라우저 열기까지 실행합니다(런타임 `dependencies` 0건). 클릭·`Alt+휠`/`↑↓`·Breadcrumb로 겹친 레이어까지 고르고, `@csspicker/vite-plugin`의 `data-source` 주입과 React Fiber/Source Map으로 실제 파일·라인을 역추적합니다(`workspaceRoot` 격리). |
| 🎨 | **스타일 · 글자 · DOM 이동 · 스타일 복사** | 쉬운말 자연어 요청(자동완성·`"조금 더 크게"`/`"방금 거 취소"` 이어받기·`var(--x)` 디자인 토큰 유지), 텍스트만 안전 치환(`text_change`), 드래그 순서 이동(`dom_move`, `Ctrl/Cmd+Z`·`Shift+Z` Undo/Redo), 다른 기준 요소 스타일 복사(`styleReference`)를 Shadow DOM 패널에서 제공합니다. |
| 🛡️ | **실전 안전장치 & 반영 자동 검증** | 변경 범위(`이 요소만`/`같은 컴포넌트 전부`/`안쪽 세부 영역`)·다중 인스턴스 영향 확인, `:hover` 고정·상태 편집·반응형/위치 요청, WCAG 색상 대비 경고, 에이전트 반영 후 실제 computed 값 자동 검증(`N건 중 M건 반영됨`)을 지원합니다. |
| 👀 | **Chrome 내장 AI · 시안 미리보기** | 자연어 스타일 요청을 로컬 파서 + **Chrome 내장 AI(Gemini Nano, `window.LanguageModel`)**로 API 키·비용·외부 전송 없이 즉시 미리보고, 에이전트가 제안한 1~5개 시안도 라이브로 비교·확정할 수 있습니다. |
| 🤖 | **MCP 연동 + 프롬프트 복사 단독 모드** | `OpenCode` · `Claude Code` · `Codex` · `Antigravity` 4종은 `csspicker` MCP 서버(8 tools)를 자동 등록합니다(기타 클라이언트는 수동 JSON 등록). MCP 없이도 구조화 프롬프트 원클릭 복사로 웹 ChatGPT·Claude 등에 바로 활용할 수 있습니다. |
| 🧭 | **zLoom 자동 감지 · `/z-intent-create` 연계** | 대상 프로젝트에 `.zloom/config.json`이 있으면 `workflowHint`를 반환해 즉시 코드 수정 전 사용자 확인(바로 수정 vs `/z-intent-create`)을 유도하고, intent 생성 후 `skipped`(`intent:<INT-ID>`)로 큐를 마감합니다. |
| 🔒 | **로컬 퍼스트 보안** | 데몬은 `127.0.0.1`에만 바인딩되고, 브라우저는 15분 Origin 귀속 단기 토큰만 사용하며 마스터 페어링 토큰은 브라우저·로그에 노출되지 않습니다. |

> **검증된 지원 환경 (E2E 6종)** — `Vite + React 18/19 (Tailwind v4 · shadcn/ui · MUI v5)` · `Next.js 16 + React 19 + Ant Design 5` · `TanStack Start SSR (Vite 8)` · `pnpm 모노레포` · `비React 단일 HTML`. Vite 프로젝트는 `@csspicker/vite-plugin`(serve 전용 JSX `data-source` 자동 주입)으로 소스 매핑 정확도를 높일 수 있습니다.

---

## 🚀 빠른 시작

> [!IMPORTANT]
> **게시 전 로컬 실행 안내** — `csspicker`는 아직 npm 레지스트리에 게시되지 않아 `npx csspicker`는 동작하지 않습니다.
> 아래처럼 이 저장소를 빌드해 **한 번만 전역 연결(`npm install -g ./packages/cli`)**하면 어느 프로젝트에서나 `csspicker`로 바로 실행할 수 있습니다. 전역 연결 없이 실행하려면 저장소 루트에서 `pnpm csspicker <프로젝트-경로>` 또는 `node packages/cli/dist/bin.js <인자>`를 사용하세요.

### Step 1. 실행하기

```bash
# 처음 한 번만 (CSSPicker 저장소 루트)
pnpm install && pnpm build
npm install -g ./packages/cli

# 대상 프로젝트 디렉터리에서 실행
csspicker                 # 현재 디렉터리
csspicker ../my-project   # 다른 경로 지정
```

- 실행 전 승인 요약(대상 경로·변경 파일·감지 환경·조건)을 확인하고 `y`로 승인하면 `vite.config.*` dev 전용 패치 → 데몬 기동 → dev 서버 실행 → 브라우저 열기까지 자동으로 진행됩니다(비대화형 `--yes`, 미리보기 `--dry-run`, 브라우저 생략 `--no-open`, MCP 등록 생략 `--no-mcp`).
- CSSPicker 코드를 수정한 뒤에는 저장소 루트에서 `pnpm build`만 다시 실행하면 전역 명령에 즉시 반영됩니다(연결 해제: `npm uninstall -g csspicker`).

### Step 2. 브라우저에서 Pick · 편집 · 전송

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="docs/assets/pick-element.png" alt="요소 선택(Pick) 오버레이" width="100%"><br>
      <sub><b>1. Pick</b> — 요소를 클릭하면 셀렉터·컴포넌트 경로·소스 위치가 표시됩니다.</sub>
    </td>
    <td width="33%" valign="top">
      <img src="docs/assets/style-edit.png" alt="스타일 편집 및 즉시 미리보기" width="100%"><br>
      <sub><b>2. 편집 · 미리보기</b> — 슬라이더·자연어·CSS로 수정하며 페이지에서 즉시 확인합니다.</sub>
    </td>
    <td width="33%" valign="top">
      <img src="docs/assets/hero-inspector.png" alt="인스펙터 패널에서 대기열 전송 완료" width="100%"><br>
      <sub><b>3. 대기열 전송</b> — 체크박스로 고른 항목을 <b>선택한 N건 전송</b>하거나 <b>이 항목만 전송</b>으로 바로 적재합니다.</sub>
    </td>
  </tr>
</table>

- MCP를 쓰지 않는 환경에서는 패널의 **프롬프트 복사** 버튼으로 구조화된 프롬프트를 복사해 웹 ChatGPT · Claude 등에 바로 붙여넣을 수 있습니다.

### Step 3. 에이전트에게 "반영해줘"

`OpenCode` · `Claude Code` · `Codex` · `Antigravity` 4종 클라이언트는 `csspicker` MCP 서버가 자동 등록됩니다(기타 클라이언트는 [§5.3 수동 등록](#53-mcp-서버)). 채팅에서 변경 반영을 요청하면 에이전트가 MCP 도구로 대기 변경을 가져가 소스에 적용하며, 반영 후 패널에서 실제 computed 값을 자동 검증해 **`N건 중 M건 반영됨`** 결과를 바로 보여 줍니다.

```text
list_pending_changes({ workspaceRoot, claim: true })   → 대기 변경 + claimToken 수신
(에이전트가 소스 파일 수정)
mark_changes_applied({ ids, claimToken })              → applied 마감 (또는 skipped 사유 기록)
```

> [!TIP]
> **zLoom 프로젝트(`.zloom/config.json`)**에서는 `list_pending_changes` 응답에 `workflowHint`가 포함되어, 에이전트가 바로 코드를 수정하지 않고 **"바로 코드 수정 vs `/z-intent-create`로 intent 생성"**을 먼저 확인합니다. intent를 생성하면 `mark_changes_applied`에 `ids: []`, `skipped: [{ id, reason: "intent:<INT-ID>" }]`로 큐를 마감합니다.

<details>
<summary><b>프로젝트 설정을 건드리지 않고 수동 <code>&lt;script&gt;</code> 한 줄로 쓰기</b></summary>

```bash
csspicker daemon            # 로컬 체크아웃: pnpm daemon
```

대상 페이지 HTML `<head>`에 한 줄을 추가합니다(Vite는 `apply: 'serve'` 플러그인 권장).

```html
<script src="http://127.0.0.1:49152/inspector.js"></script>
```

</details>

---

## 🧠 Chrome 내장 AI 미리보기

CSSPicker는 **Chrome 내장 AI(Gemini Nano · `window.LanguageModel`)**를 활용해 **API 키·비용·외부 전송 없이** 브라우저 안에서 자연어 스타일 요청을 즉시 미리보기합니다.

### 3단계 미리보기 동작 순서

1. **로컬 규칙 파서** — 색상·여백·배치·CSS 변수 등 명시적 표현을 즉시 DOM에 미리보기 적용합니다.
2. **Chrome 내장 AI 자동 실행** — 로컬 파서가 해석하지 못한 모호한 표현이 남으면 온디바이스 Gemini Nano가 자동 실행됩니다(무료 · 오프라인 · 외부 전송 없음).
3. **외부 LLM 수동 폴백 (선택)** — Chrome 내장 AI가 미지원·미준비·실패이고 데몬에 외부 LLM 키(Anthropic · Google · OpenAI)가 등록된 경우, 자동 호출하지 않고 **`AI로 미리보기` 버튼**을 표시해 사용자가 직접 클릭할 때만 호출합니다.

> [!NOTE]
> Chrome 내장 AI는 **브라우저 내 스타일 미리보기 전용**이며, 실제 소스 코드 수정은 MCP 에이전트가 수행합니다. Chrome 내장 AI가 없는 환경에서도 로컬 규칙 파서와 MCP 소스 반영은 정상 동작합니다.

### 활성화 방법 (Chrome 데스크톱)

- **플래그 미활성(`no-api`)**: 주소창에 아래 플래그 2개를 열어 활성화한 뒤 Chrome을 재시작하세요(인스펙터 패널의 복사 버튼으로 바로 복사 가능).
  - `chrome://flags/#prompt-api-for-gemini-nano`
  - `chrome://flags/#optimization-guide-on-device-model`
- **모델 미설치(`downloadable`)**: 인스펙터 패널 상단 배너·상태 칩에서 바로 다운로드를 시작하고 진행률(`%`)을 확인할 수 있습니다.

### 공식 설치 사양 (Chrome for Developers 기준)

| 항목 | 최소 사양 |
| :--- | :--- |
| **OS** | Windows 10/11, macOS 13+ (Ventura 이상), Linux, ChromeOS (Chromebook Plus, Platform `16389.0.0+`) *(모바일 Android/iOS 미지원)* |
| **저장공간** | Chrome 프로필 볼륨에 **22 GB 이상** 여유 공간 |
| **GPU** | 전용 VRAM **4 GB 초과** |
| **CPU** *(GPU 미충족 시 폴백)* | RAM **16 GB 이상** + CPU **4코어 이상** |

---

## 🧭 동작 원리

```mermaid
flowchart LR
  Panel["Shadow DOM 인스펙터 패널 (브라우저)"]
  Proxy["/__csspicker/* 프록시 (원스텝/Dev 래퍼)"]
  Daemon["Daemon 127.0.0.1:49152~ (인증 · 큐 · Source Map · /inspector.js)"]
  MCP["MCP Server stdio (csspicker · 8 tools)"]
  Agent["AI Agent (Claude Code · Codex · OpenCode · Antigravity)"]

  Panel -->|"HTTP / WS (단기 토큰)"| Daemon
  Panel -.->|"원스텝/Dev 래퍼"| Proxy
  Proxy -.-> Daemon
  MCP -->|"HTTP"| Daemon
  Agent <-->|"stdio JSON-RPC"| MCP
```

| 구성 요소 | 역할 |
| :--- | :--- |
| **Shadow DOM 인스펙터** | `<script src>`로 로드되어 요소 선택·스타일/배치/텍스트 편집·순서 바꾸기·미리보기(로컬 규칙·에이전트 시안)를 제공합니다. |
| **CLI (`csspicker`)** | 승인·환경 검사, `vite.config.*` dev 전용 패치, 데몬 기동/재사용, `/__csspicker/*` 프록시, MCP 자동 등록, `init`/`dev`/`uninstall`/`mcp`/`daemon`을 담당합니다. |
| **Daemon** | `127.0.0.1` 고정 바인딩으로 인증, 변경 큐, Source Map 역매핑, 프로젝트 루트 확정, `/inspector.js` 서빙을 수행합니다. |
| **MCP Server** | stdio로 8개 도구를 노출하고 데몬 HTTP API를 프록시하며, `.zloom/config.json` 감지 시 `workflowHint`를 첨부합니다. |

**큐 상태 전이**: `draft → pending → claimed → applied | skipped`

---

## 📚 레퍼런스

> 요구사항: Node.js `>=22.12`, pnpm `12.30.1`(체크아웃 개발 기준), 최신 Chrome · Safari · Firefox, 루프백 개발 서버(`localhost`/`127.0.0.1`/`[::1]`) React 앱 또는 정적 단일 HTML.

### 5.3 MCP 서버

```bash
csspicker mcp            # npm 게시 후: npx csspicker mcp
```

`csspicker` 패키지에 번들된 MCP stdio 서버(`dist/mcp.js`)를 실행합니다(로컬 체크아웃 직접 실행: `node packages/cli/dist/bin.js mcp`). `~/.csspicker/runtime.json`과 `~/.csspicker/pairing-token`을 자동 탐색하므로 설정 파일에 토큰을 넣을 필요가 없습니다.

#### MCP 도구 8종

| 도구 | 용도 | 주요 인자 |
| :--- | :--- | :--- |
| `list_pending_changes` | 대기 변경 조회(`claim: true`면 선점 및 `claimToken` 반환, zLoom 프로젝트는 `workflowHint` 포함) | `limit?`, `workspaceRoot?`, `claim?` |
| `mark_changes_applied` | 변경을 `applied` 또는 `skipped`(예: `intent:<INT-ID>`)로 마감 (`ids: []` 허용) | `ids`, `skipped?`, `claimToken?` |
| `get_screenshot` | 업로드된 스크린샷 조회 | `screenshotId` |
| `release_changes` | 선점(`claimed`)을 `pending`으로 해제 (멱등) | `ids`, `claimToken?` |
| `renew_changes` | 선점(`claimed`) 만료 연장 heartbeat | `ids`, `claimToken` |
| `preview_styles` | 브라우저 라이브 미리보기 시안 생성 (1~5개) | `title`, `variants`, `workspaceRoot?` |
| `get_preview_status` | 미리보기 확정/거절/피드백 상태 조회 | `previewId?`, `workspaceRoot?`, `includeClosed?` |
| `clear_preview` | 열린 미리보기 세션 정리 | `previewIds?` |

<details>
<summary><b>MCP 자동 등록 대상 · 수동 등록 JSON · zLoom 확인 우선 규칙</b></summary>

#### 자동 등록 대상 (`csspicker` / `csspicker dev`, `--no-mcp`로 생략)

| 클라이언트 | 감지 env (우선) | 기록 위치 |
| :--- | :--- | :--- |
| **OpenCode** | `OPENCODE` | `opencode.json` / `opencode.jsonc` (`mcp.csspicker` 또는 `mcp.servers.csspicker`) |
| **Claude Code** | `CLAUDECODE` | 프로젝트 `.mcp.json` (`mcpServers.csspicker`) |
| **Codex CLI** | `CODEX` / `CODEX_HOME` | 프로젝트 `.codex/config.toml` (`[mcp_servers.csspicker]`) |
| **Antigravity** | `ANTIGRAVITY` / `ANTIGRAVITY_AGENT` | `~/.gemini/config/mcp_config.json` (`mcpServers.csspicker`, 수정 전 `.bak_*` 생성) |

#### 수동 등록 예시

```json
{
  "mcpServers": {
    "csspicker": {
      "command": "node",
      "args": ["<CSSPicker-저장소-절대경로>/packages/cli/dist/bin.js", "mcp"]
    }
  }
}
```

- npm 게시 후에는 `"command": "npx"`, `"args": ["csspicker", "mcp"]`를 사용합니다.
- `claimed` 항목에 대한 `mark_changes_applied`·`release_changes`·`renew_changes`는 `claimToken`이 필수입니다(누락·불일치 시 `409 claim-token-mismatch`).
- **zLoom `workflowHint` 규칙**: 대상 프로젝트 루트에 `.zloom/config.json` 일반 파일이 존재하고 반환 변경이 1건 이상이면 `workflowHint: { confirmBeforeApply: true, detectedWorkflow: "zloom", suggestedSkill: "z-intent-create", skipReasonPrefix: "intent:" }`가 응답에 포함됩니다. `confirmBeforeApply === true`일 때 에이전트는 즉시 수정하지 않고 사용자에게 바로 코드 수정 vs `/z-intent-create`를 먼저 확인하며, intent 생성 완료 시 `mark_changes_applied({ ids: [], skipped: [{ id, reason: "intent:<INT-ID>" }], claimToken })`로 마감합니다.

</details>

<details>
<summary><b>CLI 보조 명령 (<code>init</code> · <code>dev</code> · <code>uninstall</code> · <code>daemon</code>) 및 환경 조건</b></summary>

```bash
csspicker init [<프로젝트-경로>] [--mode <vite|html>] [--yes] [--dry-run]
csspicker dev [<프로젝트-경로>] [--yes] [--dry-run] [--no-mcp] [--no-open] [--port <n>] [--daemon-port <n>] [--target-port <n>] [-- <dev-command...>]
csspicker uninstall [<프로젝트-경로>] [--yes] [--dry-run]
csspicker mcp
csspicker daemon [--rotate-token | pair | llm <set|use|status|clear>]
csspicker --help | --version
```

- **환경 조건 (dev 실행 경로 전용)**: ① dev URL 호스트가 `localhost`/`127.0.0.1`/`[::1]` ② `NODE_ENV !== production` ③ Vite serve 대상(`apply: 'serve'`). 미충족 시 파일 변경 0건으로 중단(Exit 1).
- **비-Vite 프로젝트**: `package.json`의 `dev`/`start` 자동 감지 또는 `csspicker dev -- <dev-command>`로 generic 래퍼(`/ __csspicker/*` 프록시·스크립트 주입) 실행.
- **`uninstall`**: `csspicker:init` 마커 블록·`index.html` 스니펫·프로젝트 로컬 MCP 항목만 제거합니다(데몬·`~/.csspicker`·전역 MCP 설정은 수동 정리).

</details>

<details>
<summary><b>수동 실행 · 프로덕션 빌드 · HTTPS/CSP · 데몬 환경변수</b></summary>

- **프로덕션 빌드 잔존 방지**: 정적 `index.html` 대신 Vite `apply: 'serve'` 플러그인(`transformIndexHtml`)을 사용하면 배포 빌드에 스크립트가 남지 않습니다.
- **HTTPS / 엄격 CSP**: `https://localhost:*`의 Mixed Content 또는 `script-src 'self'` 차단 시 `csspicker` / `csspicker dev`의 same-origin `/__csspicker/*` 프록시를 사용하세요.
- **데몬 기본 포트 & 환경변수**: `127.0.0.1:49152~49161` 자동 할당.

| 환경변수 | 기본값 | 설명 |
| :--- | :--- | :--- |
| `CSSPICKER_PORT` | `49152` | 시작 포트 (`49152~49161` 범위 내 자동 탐색) |
| `CSSPICKER_CLAIM_TIMEOUT_MS` | `7200000` | `claimed` 선점 만료 시간(ms) |
| `CSSPICKER_RUN_TIMEOUT_MS` | `120000` | Headless 실행 타임아웃(ms) |
| `CSSPICKER_INSPECTOR_BUNDLE` | 미지정 | 인스펙터 번들 경로 override |
| `CSSPICKER_LLM_BASE_URL` | 미지정 | 테스트 전용 루프백 LLM 주소 override |

</details>

<details>
<summary><b>데몬 HTTP / WS API 요약</b></summary>

| 구분 | 주요 엔드포인트 |
| :--- | :--- |
| **상태 · 부트스트랩** | `GET /health`, `GET /inspector.js`, `POST /auth/bootstrap`, `GET /pair?code=`, `POST /pair/code` |
| **변경 큐** | `POST /changes`, `GET /changes/pending`, `POST /changes/claim`, `POST /changes/applied`, `POST /changes/release`, `POST /changes/renew`, `DELETE /changes/:id`, `GET /changes?ids=` |
| **루트 · 스크린샷** | `GET/PUT/DELETE /project-roots`, `GET /project-roots/candidates`, `POST /project-roots/bind`, `POST /screenshots`, `GET /screenshots/:id` |
| **미리보기 · AI · 실행기** | `POST/GET /previews`, `POST /previews/:id/decision`, `POST /previews/clear`, `GET /style-previews/config`, `POST /style-previews/generate`, `GET/PUT/POST/DELETE /style-previews/unparsed`, `GET /agents`, `PUT /agents/config`, `POST /runs`, `GET /runs/:runId`, `POST /runs/:runId/cancel` |
| **WebSocket** | `WS /ws` (서브프로토콜 `csspicker, csspicker.token.<token>`) |

</details>

<details>
<summary><b>미리보기 · Chrome 내장 AI · 선택적 외부 LLM (키 등록 · 전송 정보)</b></summary>

- **로컬 즉시 미리보기**: 자연어 스타일 요청(한글 색상·여백·배치·CSS 변수·앞 요청 이어받기·다른 요소 스타일 가져오기)을 외부 호출 없이 즉시 미리보기하고, 에이전트 라이브 시안(`preview_styles`, 1~5개)을 비교·확정할 수 있습니다.
- **Chrome 내장 AI (온디바이스, 기본 우선)**: 로컬 파서가 해석하지 못한 모호한 표현이 남으면 브라우저 내 Gemini Nano(`window.LanguageModel`)가 외부 전송·API 키·비용 없이 자동 실행됩니다(사양·활성화는 [Chrome 내장 AI 미리보기](#-chrome-내장-ai-미리보기) 참조).
- **선택적 외부 LLM 폴백**: Chrome 내장 AI가 미지원·미준비·실패이고 키가 등록된 경우에만 `AI로 미리보기` 버튼을 표시하며, 사용자가 직접 클릭할 때만 호출합니다(Anthropic `claude-haiku-5-5` · Google `gemini-3.5-flash-lite` · OpenAI `gpt-6-luna`, 분당 20회·동시 2건 제한).
  - 키 관리(터미널 전용 입력): `pnpm daemon llm set [anthropic|google|openai]` · `use <회사>` · `status` · `clear [<회사>]`
  - **전송함 (외부 LLM 클릭 시 한정)**: 요청 문장, 이미 적용된 선언, 요소·부모·직계 자식(최대 12개) 태그/크기/배치 스타일 14종, 뷰포트 크기.
  - **전송하지 않음**: 화면 텍스트, URL, `id`/`class`/`data-*`, 소스 코드·파일 경로, 스크린샷.

</details>

<details>
<summary><b>모노레포 패키지 구성 (6종) · 개발 / 테스트 / 릴리스 명령</b></summary>

| 패키지 | 책임 |
| :--- | :--- |
| `@csspicker/shared` | Zod 스키마, 큐 상태 머신, 상수, HTTP·WS·MCP 공유 계약 |
| `@csspicker/embed` | Shadow DOM 인스펙터 UI 및 `inspector.iife.js` IIFE 번들 |
| `@csspicker/daemon` | 로컬 HTTP/WS 브리지, 인증, 큐, Source Map 역매핑, Headless 실행기 |
| `@csspicker/mcp-server` | MCP stdio 서버, 데몬 HTTP 프록시, zLoom 감지기 |
| `@csspicker/vite-plugin` | Vite serve 전용 JSX `data-source` 자동 주입 플러그인 (`vite >=5`) |
| `csspicker` (`packages/cli`) | 공개 단일 CLI 패키지(런타임 `dependencies` 0건, CLI·데몬·MCP·인스펙터 번들 내장) |

의존 방향: `@csspicker/shared` ← `daemon` · `mcp-server` · `embed` · `vite-plugin` 단방향(`mcp-server`는 데몬과 HTTP로만 통신).

```bash
pnpm install && pnpm build     # 전체 빌드
pnpm test                      # 전체 단위·통합 테스트
pnpm typecheck                 # 전체 타입 검사
pnpm lint                      # oxlint + 불변식 + 문서 검증
pnpm format:check              # oxfmt 포맷 검사
pnpm e2e:setup && pnpm e2e:install && pnpm test:e2e:core   # E2E 핵심 회귀
pnpm release <patch|minor|major|X.Y.Z> [--dry-run]         # 로컬 릴리스 파이프라인
```

</details>

<details>
<summary><b>🩺 자주 겪는 문제 해결 (Q&A)</b></summary>

- **인스펙터 패널이 안 보임**: 데몬이 실행 중인지(`csspicker daemon`), 배너의 실제 포트와 `<script>` 포트가 일치하는지 확인하세요. HTTPS/엄격 CSP는 `csspicker dev` 프록시를 사용하세요.
- **MCP에서 `daemon-not-running`**: 데몬이 실행 중인지와 `~/.csspicker/runtime.json`의 PID 생존 여부를 확인하고 `csspicker` 또는 `csspicker daemon`을 먼저 띄우세요.
- **루프백 외 도메인에서 `403`**: 보안 정책상 `localhost` · `127.0.0.1` · `[::1]` 로컬 개발 서버에서만 동작합니다.
- **승인/환경 조건 중단**: 비대화형 환경은 `--yes`가 필요하며, `NODE_ENV=production`·비루프백 호스트는 강제 우회 없이 중단됩니다.
- **`node_modules` 항목이 `skipped`**: 보호 영역은 직접 수정하지 않도록 건너뜁니다. 래퍼 컴포넌트나 프로젝트 루트 바인딩을 확인하세요.
- **Windows 단일 HTML 프로젝트 루트 미확정**: 패널의 프로젝트 폴더 후보 고정, `POST /project-roots/bind`, 또는 `csspicker <프로젝트-경로>` 실행으로 고정할 수 있습니다(`e2e/README.md` 참조).

</details>

---

## 🔐 보안

- **루프백 고정 & DNS Rebinding 방어**: 데몬은 `127.0.0.1`에만 리슨하며 `Host` 헤더가 루프백 3종(`127.0.0.1`·`localhost`·`[::1]`) + 정확한 데몬 포트인 요청만 허용합니다(그 외 `403`).
- **Origin 귀속 단기 토큰**: 브라우저는 `POST /auth/bootstrap`의 15분 TTL·Origin 귀속 토큰만 클로저 메모리에 보관합니다. 마스터 페어링 토큰은 HTML·JS·콘솔·로그·MCP 설정에 절대 노출되지 않습니다.
- **파일 권한 `0600`**: `~/.csspicker/`는 `0700`, `runtime.json`·`pairing-token`·`llm-config.json`·`unparsed-requests.json`은 `0600`으로 생성됩니다(`runtime.json`에는 토큰 미기록).
- **same-origin 프록시 주의**: `csspicker` / `csspicker dev` 프록시는 서버 측에서 토큰을 첨부하므로 실행 중 dev 서버를 LAN(`--host`)에 공개하지 마세요.
- **온디바이스 vs 외부 LLM 전송 & 원복 범위**: Chrome 내장 AI는 온디바이스로 실행되어 외부로 데이터를 전송하지 않습니다. 외부 LLM API 키는 등록 후 사용자가 **`AI로 미리보기` 버튼을 명시적으로 클릭할 때만** 전송되며, 미사용 시 `llm clear`로 삭제하세요. `csspicker uninstall`은 프로젝트 패치와 로컬 MCP 항목만 제거하고 `~/.csspicker` 파일은 건드리지 않습니다.

---

## 📄 라이선스·고지

이 저장소에는 `LICENSE` 파일이 없어 **라이선스 미정**입니다. 제3자 오픈소스 라이선스 고지는 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)를 참조하세요.
