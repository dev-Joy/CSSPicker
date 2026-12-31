<div align="center">

# 🎯 CSSPicker

**브라우저에서 CSS를 고르면, AI 에이전트가 소스에 반영합니다.**

React 앱(및 비React 단일 HTML) 화면에서 요소를 클릭해 스타일을 바꾸면, 로컬 데몬이 그 변경을 소스 위치로 역매핑하고<br>
Claude Code·Codex·OpenCode 같은 에이전트가 MCP로 가져가 실제 코드에 적용합니다.

[![csspicker](https://img.shields.io/badge/csspicker-0.1.189-0ea5e9)](packages/cli/package.json)
[![Node](https://img.shields.io/badge/node-%3E%3D22.12-339933?logo=node.js&logoColor=white)](package.json)
[![pnpm](https://img.shields.io/badge/pnpm-10.26.1-F69220?logo=pnpm&logoColor=white)](package.json)
[![React](https://img.shields.io/badge/React-dev%20server-61DAFB?logo=react&logoColor=black)](#-빠른-시작)
[![Vite](https://img.shields.io/badge/Vite-%3E%3D5-646CFF?logo=vite&logoColor=white)](packages/vite-plugin)
[![MCP](https://img.shields.io/badge/MCP-stdio%20%C2%B7%208%20tools-000000)](#53-mcp-서버)
[![runtime deps](https://img.shields.io/badge/runtime%20deps-0-brightgreen)](packages/cli/package.json)

[빠른 시작](#-빠른-시작) · [동작 원리](#-동작-원리) · [MCP 서버](#53-mcp-서버) · [문제 해결](#-문제-해결) · [레퍼런스](#-레퍼런스)

<br>

<img src="docs/assets/demo.gif" alt="CSSPicker 데모: '구독하기' 버튼을 Pick으로 선택하고 자연어로 '배경색 토마토로, 글자색 흰색으로'를 적어 토마토색 버튼을, 이어서 '모서리 0으로'를 적어 각진 모서리를 미리본 뒤 대기열로 전송하면, MCP 호출로 UpgradeButton.tsx가 수정되고 새로고침 후에도 스타일이 유지되는 과정" width="900">

<sub>예제 앱(<code>examples/vite-react19-shadcn-tw4</code>) 실제 녹화. 대기 시간은 줄였고, 에이전트가 할 MCP 호출과 소스 수정은 녹화 스크립트가 대신 실행했습니다.</sub>

</div>

---

## 🤔 왜 CSSPicker?

개발자도구에서 이리저리 바꿔 본 스타일을 다시 소스 파일에서 찾아 옮겨 적는 일은 번거롭습니다. CSSPicker는 **"화면에서 고르고 → 에이전트가 반영"** 하는 흐름을 만들어 줍니다.

|     | 기능                         | 설명                                                                                                                                         |
| :-: | :--------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| ⚡  | **원스텝 실행**              | `npx csspicker` 1회 실행으로 Vite 설정 dev 전용 스크립트 주입 패치 → 데몬 기동 → dev 서버 실행 → 브라우저 열기까지 진행합니다.               |
| 📦  | **대상 프로젝트 설치 불필요** | 대상 프로젝트에 패키지를 설치하지 않습니다. `csspicker` 단일 패키지는 런타임 `dependencies` 0건이며 CLI·데몬·MCP·인스펙터 번들을 자체 포함합니다. |
| 🧩  | **`<script>` 한 줄 인스펙터** | Shadow DOM 인스펙터 패널이 `<script src>` 한 줄로 로드되어 앱 스타일과 충돌하지 않습니다. 띄우기/우측/하단 도킹을 지원합니다.                  |
| 🎯  | **소스 위치 역매핑**         | 데몬이 Source Map으로 선택한 요소를 소스 파일·줄·열로 역매핑하고, `workspaceRoot`로 프로젝트를 격리합니다.                                    |
| 🤖  | **에이전트 연동 (MCP)**      | MCP 도구 8종(`list_pending_changes`·`mark_changes_applied`·`preview_styles` 등)으로 에이전트가 변경을 가져가 소스에 반영합니다.               |
| 🪄  | **MCP 자동 등록**            | OpenCode·Claude Code·Codex·Antigravity를 감지해 `csspicker` MCP 서버를 자동 등록·갱신합니다.                                                 |
| 👀  | **미리보기·순서 바꾸기**     | 편집 결과를 페이지에서 즉시 미리보고, 에이전트가 제안한 1~5개 시안을 라이브로 비교·확정할 수 있습니다. 순서 바꾸기·되돌리기/다시 실행도 제공합니다.        |
| 🔒  | **루프백 전용 보안**         | 데몬은 `127.0.0.1`에만 바인딩되고, 브라우저는 Origin 귀속 단기 토큰만 사용합니다. 마스터 페어링 토큰은 브라우저에 노출되지 않습니다.          |

> [!IMPORTANT]
> **게시 전 실행 안내** — `csspicker`는 아직 npm 레지스트리에 게시되지 않아 `npx csspicker`가 동작하지 않습니다(`npm view csspicker` → 404).
> 게시 전까지는 [전역 명령으로 한 번만 연결](#-빠른-시작)해 어디서든 `csspicker <인자>`로 쓰는 방법이 가장 간단합니다. 연결하지 않으려면 이 저장소에서 `pnpm install && pnpm build` 후 `node packages/cli/dist/bin.js <명령|프로젝트-경로>`로 실행하거나(저장소 루트에서는 `pnpm csspicker <프로젝트-경로>`), 아래 문서의 `npx csspicker <인자>` 명령을 `node packages/cli/dist/bin.js <인자>`로 바꿔 실행하세요. npm 게시 후에는 README의 `npx csspicker` 명령을 그대로 사용하면 됩니다.

---

## 🚀 빠른 시작

> 요구사항: Node.js `>=22.12`, 최신 Chrome·Safari·Firefox, 로컬 개발 서버(`localhost`/`127.0.0.1`/`[::1]`)에서 동작하는 React 앱 또는 정적 단일 HTML. 자세한 내용은 [요구사항](#요구사항)을 참고하세요.

### 1️⃣ 실행하기

**처음 한 번만** — 이 저장소 루트에서 빌드한 뒤 `csspicker` 명령을 전역으로 연결합니다.

```bash
pnpm install && pnpm build
npm install -g ./packages/cli
```

**평소에 쓸 때** — 대상 프로젝트 디렉터리에서 실행합니다.

```bash
csspicker                               # 현재 디렉터리가 대상
csspicker ../my-project                 # 다른 경로 지정
```

**CSSPicker 코드를 고쳤을 때** — 저장소 루트에서 다시 빌드합니다. 전역 명령이 이 저장소를 직접 가리키므로 재설치는 필요 없고, 실행 중인 `csspicker`(데몬 포함)만 재시작합니다.

```bash
pnpm build
```

- 저장소 폴더를 옮기거나 지우면 명령이 동작하지 않습니다. 옮겼다면 새 위치에서 `npm install -g ./packages/cli`를 다시 실행하세요.
- nvm으로 Node 버전을 바꾸면 그 버전에서 전역 연결을 다시 실행해야 합니다.
- 연결 해제: `npm uninstall -g csspicker`

전역 연결 없이 저장소 루트에서 `pnpm csspicker ../my-project`로 실행할 수도 있습니다. npm 게시 후에는 저장소 없이 대상 프로젝트 디렉터리에서 `npx csspicker`로 실행합니다.

### 2️⃣ 승인 요약 확인

실행 전 ① 대상 경로 ② 변경 파일 ③ 감지 환경 ④ 조건 충족 여부가 요약으로 출력됩니다.

- 대화형 TTY에서는 `y/N` 프롬프트에서 `y`일 때만 진행합니다(기본 거부, 거부 시 파일 변경 없음).
- CI 등 비대화형 환경에서는 `--yes`가 필수이며, `--dry-run`은 요약만 출력합니다.

승인하면 `vite.config.*`에 dev 전용(`apply: 'serve'`) 플러그인을 멱등 패치하고, 데몬 기동(또는 재사용) → dev 서버 실행 → 브라우저 열기까지 한 번에 진행합니다. 준비되면 다음이 출력됩니다.

```text
CSSPicker ready: <url>
CSSPicker script: http://127.0.0.1:<daemonPort>/inspector.js
```

### 3️⃣ 브라우저에서 요소 고르기

패널의 **요소 선택 시작**을 누르고 페이지에서 바꾸고 싶은 요소를 클릭합니다. 마우스를 올리면 셀렉터와 크기가 표시되고, 선택하면 컴포넌트 경로(`App › UpgradeButton`)와 소스 위치가 패널에 나타납니다.

<img src="docs/assets/pick-element.png" alt="Pick 모드에서 '구독하기' 버튼에 마우스를 올려 button.inline-flex.items-center 80x36 오버레이가 표시된 화면" width="820">

### 4️⃣ 스타일 편집 & 미리보기

변경 범위(**이 요소만** / **같은 컴포넌트 전부** / **안쪽 세부 영역**)를 고른 뒤, 쉬운말 스타일 슬라이더·자연어 스타일 요청·고급 옵션(CSS 속성·직접 CSS 입력)으로 편집합니다. 변경은 페이지에 즉시 미리보기로 반영됩니다. `마우스 올리면 배경 빨간색`은 그 상태에만 미리보이고, `모바일에서는 글자 14px`처럼 화면 크기나 위치 고정을 말한 요청은 미리보지 않고 확정한 뒤 에이전트에 전달합니다.

<img src="docs/assets/style-edit.png" alt="Raw CSS에 background-color, border-radius, padding을 입력하자 '구독하기' 버튼이 주황색 둥근 버튼으로 미리보기 반영된 화면" width="820">

편집을 마치면 **초안 모두 전송**으로 변경을 데몬 대기열에 보냅니다. 전송되면 패널 아래에 "1건을 전송했습니다"가 표시됩니다.

<img src="docs/assets/hero-inspector.png" alt="예제 앱 위에 CSSPicker 인스펙터 패널이 우측에 도킹되어 있고, 선택한 버튼의 스타일 변경이 미리보기로 반영되어 대기열에 1건 전송된 화면" width="820">

### 5️⃣ 에이전트에게 "반영해줘"

Claude Code 등 에이전트에게 반영을 요청하면, 에이전트가 MCP 도구로 대기 변경을 가져가 소스를 수정합니다.

```text
list_pending_changes({ claim: true })   → 대기 변경 + claimToken 수신
(에이전트가 소스 파일 수정)
mark_changes_applied({ ids, claimToken }) → applied 처리 (필요 시 skipped 사유 전달)
```

`npx csspicker` 실행 시 감지된 클라이언트에는 `csspicker` MCP 서버가 자동 등록됩니다(`--no-mcp`로 생략). 수동 등록은 [5.3 MCP 서버](#53-mcp-서버)를 참고하세요.

### 🛠️ 수동 모드 — 데몬 + `<script>` 한 줄

프로젝트 설정을 건드리지 않으려면 데몬만 띄우고 스크립트 한 줄을 붙여넣습니다.

```bash
npx csspicker daemon        # 로컬 체크아웃: pnpm daemon
```

```html
<script src="http://127.0.0.1:49152/inspector.js"></script>
```

Vite 프로젝트는 dev 전용 인라인 플러그인으로 배포 빌드에 스크립트가 남지 않게 할 수 있습니다.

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

자세한 흐름과 주의 사항은 [2.2 수동·독립 실행](#22-수동독립-실행-데몬--script-한-줄)·[2.3 프로덕션 빌드·HTTPS/CSP 주의](#23-프로덕션-빌드httpscsp-주의)를 참고하세요.

---

## 🧭 동작 원리

```mermaid
flowchart LR
  subgraph Browser["브라우저 (로컬 React 앱/단일 HTML)"]
    Panel["Shadow DOM 인스펙터 패널<br/>(script src 로드)"]
  end
  Proxy["/__csspicker/* same-origin 프록시<br/>(원스텝/Dev 래퍼, 서버 측 토큰 첨부)"]
  Daemon["Daemon 127.0.0.1:49152~<br/>인증 · 큐 · Source Map 역매핑<br/>프로젝트 루트 · /inspector.js 서빙"]
  MCP["MCP server (csspicker, stdio)<br/>npx csspicker mcp"]
  Agent["Agent<br/>(Claude Code · Codex · OpenCode · Antigravity)"]

  Panel -- "HTTP / WS (루프백 Origin)<br/>/auth/bootstrap 단기 토큰" --> Daemon
  Panel -. "원스텝/Dev 래퍼" .-> Proxy -.-> Daemon
  MCP -- HTTP --> Daemon
  Agent <-- "stdio (JSON-RPC)" --> MCP
```

| 구성 요소                                 | 역할                                                                                                                                                                                                                    |
| :---------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shadow DOM 인스펙터(`inspector.iife.js`) | `<script src>`로 페이지에 로드되어 띄우기/도킹 패널·요소 선택·스타일 편집·순서 바꾸기·미리보기(자연어 즉시 미리보기·에이전트 라이브 시안·미리보기 On/Off)를 제공합니다. `/auth/bootstrap` 단기 토큰으로 데몬에 연결합니다.                        |
| CLI(`csspicker`)                          | 대상 프로젝트 `vite.config.*` dev 전용 플러그인 패치, 승인·환경 조건 검사, 데몬 자동 기동/재사용, 대상 dev 서버 실행, `/__csspicker/*` same-origin 프록시·스크립트 주입, 브라우저 열기, `init`·`uninstall`·`mcp`·`daemon`을 담당합니다. |
| Daemon                                    | `127.0.0.1`에 바인딩되어 인증, 변경 큐, Source Map 역매핑, 프로젝트 루트 확정, 인스펙터 번들 정적 서빙을 담당합니다.                                                                                                       |
| MCP server                                | stdio로 에이전트에 도구 8종을 노출하고 데몬 HTTP API를 프록시합니다(`csspicker` 패키지 빌드에 번들).                                                                                                                      |

변경 큐 상태는 `draft → pending → claimed → applied | skipped` 순으로 전이합니다.

<details>
<summary><b>텍스트 다이어그램 보기</b></summary>

```text
브라우저 (로컬 React 앱/단일 HTML)
  └─ 스크립트 모드 — <script src>로 로드된 Shadow DOM 인스펙터 패널
       · /auth/bootstrap 단기·Origin 귀속 토큰 자동 발급·재발급, 무페어링
       · (원스텝/Dev 래퍼) /__csspicker/* same-origin 프록시 + 서버 측 토큰 자동 첨부
              │ HTTP / WS (루프백 Origin)
              ▼
        Daemon 127.0.0.1:49152~   인증·큐·Source Map 역매핑·프로젝트 루트·/inspector.js 정적 서빙
              ▲ HTTP
              │
        MCP server (csspicker, stdio) ── stdio (JSON-RPC) ── Agent
          (`npx csspicker mcp`)
```

</details>

---

## 📚 레퍼런스

> 아래 항목은 접혀 있습니다. 제목을 눌러 펼치세요. CLI 안내 문구의 `README §5.3`은 [5.3 MCP 서버](#53-mcp-서버)를 가리킵니다.

### 요구사항

| 항목     | 요구사항                                                               | 근거                                                                                         |
| :------- | :--------------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| Node.js  | `>=22.12`                                                              | 루트 `package.json`·`packages/cli/package.json` `engines.node`                               |
| pnpm     | `10.26.1`                                                              | 루트 `package.json` `packageManager` (체크아웃 개발 기준, `npx csspicker` 실행에는 불필요) |
| 브라우저 | 최신 Chrome·Safari·Firefox (스크립트 모드, Shadow DOM v1)              | Shadow DOM 인스펙터 번들                                                                     |
| 대상 앱  | 로컬 개발 서버의 React 앱 또는 정적 단일 HTML (`localhost`/`127.0.0.1`/`[::1]` 임의 포트) | 루프백 웹 Origin 정책                                                                        |

워크스페이스는 `pnpm-workspace.yaml`의 `packages/*`, `apps/*` 글롭을 사용하며, 현재 패키지는 `packages/` 아래 6개(`@csspicker/shared`, `@csspicker/embed`, `@csspicker/daemon`, `@csspicker/mcp-server`, `@csspicker/vite-plugin`, `csspicker`)입니다(`apps/` 디렉터리는 아직 없습니다). Fixture 6종(`examples/`, 이 중 단일 HTML 1종은 설치 불필요하므로 `pnpm e2e:setup` 설치 대상은 5종)과 Playwright E2E 하네스(`e2e/`)는 루트 워크스페이스 밖에 있으며 `pnpm e2e:setup`으로 별도 설치합니다(`e2e/README.md` 참조).

### 2.1 `npx csspicker` 원스텝 적용 (권장)

<details>
<summary><b>원스텝 흐름 전체 보기</b> — 승인·패치·데몬·dev 서버·환경 조건·MCP 자동 등록</summary>

대상 프로젝트에는 `csspicker` 또는 다른 패키지를 설치할 필요가 없습니다. `csspicker` 단일 npm 패키지는 런타임 `dependencies` 0건(Node 내장 모듈만 사용)이며, tarball에 CLI(`dist/bin.js`)·데몬(`dist/daemon.js`)·MCP(`dist/mcp.js`)·인스펙터(`dist/inspector.iife.js`) 번들을 자체 포함합니다.

1. 대상 프로젝트 디렉터리에서 `npx csspicker`를 실행하거나 `<프로젝트-경로>`를 지정합니다(경로는 상대 경로 또는 절대 경로이며, 생략 시 현재 디렉터리가 대상입니다).

   ```bash
   # 대상 프로젝트 디렉터리에서
   npx csspicker

   # 다른 경로 지정
   npx csspicker ../my-project
   ```

2. 실행 전 요약을 확인하고 승인합니다. 요약에는 ① 대상 경로 ② 변경 파일 ③ 감지 환경 ④ 조건 충족 여부가 출력됩니다.
   - 대화형 TTY: `y/N` 프롬프트에서 `y`일 때만 진행합니다(기본 거부이며, 거부 시 파일을 변경하지 않습니다).
   - 비대화형(CI 등): 승인 요약만으로는 진행하지 않으며 `--yes`가 필수입니다(`--yes` 없이 실행하면 파일을 변경하지 않고 중단합니다).
   - `--dry-run`: 요약만 출력하고 파일 변경·데몬 기동·dev 서버 시작을 수행하지 않습니다.

3. 승인 후 한 번에 다음을 수행합니다.
   - 대상 `vite.config.*`에 dev 전용(`apply: 'serve'`) 인라인 플러그인을 멱등 패치합니다(`csspicker:init` 마커). `index.html`은 수정하지 않으며, 이미 패치된 프로젝트는 파일을 바꾸지 않고 `already initialized` 안내 후 다음 단계를 진행합니다.
   - 로컬 데몬을 자동 기동하거나 이미 실행 중이면 재사용합니다(기본 포트 `49152`, 포트 범위 `49152~49161`).
   - 대상 프로젝트의 dev 서버를 in-process Vite 래퍼로 실행하고 `/__csspicker/*` same-origin 프록시와 스크립트 자동 주입을 제공합니다.
   - dev 서버가 루프백 호스트로 준비되면 대상 프로젝트 경로를 데몬 `POST /project-roots/bind`로 자동 고정합니다(실패 시 경고 1줄 후 dev 서버·브라우저는 계속 진행).
   - 준비되면 `CSSPicker ready: <url>`·`CSSPicker script: http://127.0.0.1:<daemonPort>/inspector.js`를 출력하고 OS 기본 브라우저로 대상 dev URL을 엽니다. 브라우저 열기를 생략하려면 `--no-open`을 붙입니다.

   ```bash
   npx csspicker ../my-project --yes --no-open
   npx csspicker ../my-project --dry-run
   ```

4. **dev 실행 경로 환경 조건**: 다음 3가지를 모두 만족해야 진행하며, 하나라도 미충족하면 강제 우회 플래그 없이 조건·사유를 출력하고 중단합니다(파일 변경 0건, Exit 1).
   - 대상 dev URL 호스트가 `localhost`/`127.0.0.1`/`[::1]`
   - `NODE_ENV !== production`
   - Vite 설정이 serve(개발) 대상(`apply: 'serve'`)인 경우

   환경 조건 검사는 dev 실행 경로에만 적용하며 `init`·`uninstall`에는 적용하지 않습니다.

5. 브라우저 인스펙터 패널에서 요소를 선택해 스타일을 편집하면 변경이 데몬 큐에 쌓이고, 에이전트는 MCP 도구(`list_pending_changes` 등)로 그 변경을 조회해 소스에 반영합니다. 이때 실행 세션 env 지표와 프로젝트 설정 파일로 OpenCode·Claude Code·Codex·Antigravity 클라이언트를 감지해 `csspicker` MCP 서버 등록을 승인 요약에 포함하고 자동으로 갱신합니다(`--no-mcp`로 생략 가능). 클라이언트가 감지되지 않으면 경고 없이 수동 설정 안내(5.3)만 출력하고, 파싱·쓰기에 실패하면 경고와 함께 수동 설정 안내(5.3)를 출력한 뒤 dev 기동은 계속 진행합니다. npm 게시 전 로컬 체크아웃에서 실행하면 `npx csspicker mcp` 대신 `node packages/cli/dist/bin.js mcp`(저장소 절대경로 기준)가 자동 등록됩니다.

6. 대상 디렉터리가 없거나, `vite.config.*`(`vite.config.ts`·`.js`·`.mts`·`.mjs`)가 없거나, 지원하지 않는 Vite 설정 형식이면 파일을 변경하지 않고 오류 안내 후 종료합니다(Exit 1; 알 수 없는 옵션·잘못된 인자는 Exit 2). 경로를 생략하면 현재 디렉터리가 대상이 됩니다. `vite.config.*`가 없는 프로젝트는 2.2의 수동 삽입, `npx csspicker init --mode html`, 또는 2.4의 `dev -- <dev-command>`를 사용하세요.

</details>

### 2.2 수동·독립 실행 (데몬 + script 한 줄)

<details>
<summary><b>수동 실행 흐름 보기</b> — 데몬 배너·스니펫·IPv6 루프백·데몬 미기동 시 동작</summary>

특정 프로젝트 설정을 건드리지 않고 데몬만 띄워 두려면 다음 흐름을 사용합니다.

1. 별도 터미널에서 데몬을 실행합니다(로컬 체크아웃에서는 `pnpm daemon`도 동일합니다).

   ```bash
   npx csspicker daemon
   ```

   기동 배너에 `<head>`에 붙여넣을 `<script>` 스니펫과 안내가 출력됩니다(실제 포트 반영). TTY에서는 선택적 60초 1회용 페어링 코드 URL이 스니펫 뒤 보조 위치에 1회 표시되며, 토큰 원문은 어떤 경우에도 출력되지 않습니다.

2. 프레임워크와 무관하게 대상 페이지 HTML의 `<head>`에 한 줄을 붙여넣습니다(기본형, `defer` 없음).

   ```html
   <script src="http://127.0.0.1:49152/inspector.js"></script>
   ```

   `http://localhost:49152/inspector.js` 표기도 허용됩니다. Vite 프로젝트는 정적 HTML 대신 `vite.config.ts`에 dev 전용 인라인 플러그인을 추가해 배포 빌드 산출물에 스크립트가 남지 않게 할 수 있습니다.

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

3. 대상 dev 서버를 평소처럼 실행하고 브라우저에서 엽니다. 페어링·토큰 입력 없이 인스펙터 패널이 표시됩니다. 데몬 포트가 기본 `49152`가 아닌 포트로 폴백되면 배너에 표시된 실제 포트로 스니펫을 바꾸세요.

- **데몬 미기동 시**: script 로드가 실패해도 페이지 렌더·앱 동작에는 영향이 없고, 인스펙터가 데몬 연결 실패 시 콘솔에 기동 안내 1줄만 남깁니다(세션당 1회). 기본 스니펫은 `onerror` 없이 유지하며, 로드 실패 순간 바로 콘솔 안내를 보고 싶다면 다음 확장형을 선택적으로 사용할 수 있습니다.

  ```html
  <script src="http://127.0.0.1:49152/inspector.js" onerror="console.info('[CSSPicker] daemon is not running — start it with: npx csspicker daemon')"></script>
  ```

</details>

### 2.3 프로덕션 빌드·HTTPS/CSP 주의

<details>
<summary><b>배포 빌드 잔존·Mixed Content·엄격한 CSP 대응</b></summary>

- **프로덕션 빌드 제거**: 정적 `index.html`에 스크립트를 직접 넣으면 `vite build` 등 배포 산출물에도 그대로 남습니다. 개발 전용으로만 사용하고 배포 전에 제거하거나, Vite 프로젝트에서는 위처럼 `apply: 'serve'` dev 전용 인라인 플러그인(`transformIndexHtml`)을 사용해 빌드 산출물 잔존을 0으로 만드세요. `npx csspicker`·`npx csspicker init`이 패치하는 설정도 동일한 dev 전용 플러그인입니다.
- **HTTPS 대상 앱**: `https://localhost:*` 같은 HTTPS dev 서버에서는 `http://127.0.0.1:49152/inspector.js` 로드가 Mixed Content로 차단될 수 있습니다. 이 경우 아래 보조 경로(same-origin `/__csspicker` 프록시)를 사용하거나, 데몬을 신뢰하는 로컬 개발 환경에서만 HTTPS 예외를 두세요.
- **엄격한 CSP(`script-src 'self'`)**: 외부 스크립트가 차단되면 CSP에 `http://127.0.0.1:49152`(또는 `localhost`/`[::1]` 해당 표기)를 예외로 추가하거나, same-origin 프록시 경로(`/__csspicker/inspector.js` 주입)를 사용하세요.

</details>

### 2.4 보조 명령 (`init`·`dev`·`uninstall`·`mcp`·`daemon`)

<details>
<summary><b>CLI 명령·옵션 전체 보기</b></summary>

```bash
npx csspicker init [<프로젝트-경로>] [--mode <vite|html>] [--yes] [--dry-run]
npx csspicker dev [<프로젝트-경로>] [--yes] [--dry-run] [--no-mcp] [--no-open] [--port <n>] [--daemon-port <n>] [--target-port <n>] [-- <dev-command...>]
npx csspicker uninstall [<프로젝트-경로>] [--yes] [--dry-run]
npx csspicker mcp
npx csspicker daemon [args...]
npx csspicker --help | -h
npx csspicker --version | -v
```

- **`init`**: Vite 설정 또는 `index.html`에 dev 전용 스니펫을 멱등 패치합니다. `--mode <vite|html>`로 대상을 강제할 수 있고, 공통 승인 요약·`y/N`·`--yes`·`--dry-run`이 적용됩니다(환경 조건 검사 없음).
- **`dev`**: in-process Vite 래퍼·`/__csspicker/*` same-origin 프록시·스크립트 자동 주입을 제공하는 Dev 래퍼를 실행합니다. `<프로젝트-경로>`를 지정하면 승인 후 `vite.config.*`를 자동 패치하고, 생략하면 패치 없이 래퍼만 실행합니다. `--port`(프론트 포트; generic 경로 기본값은 `3000`, Vite 래퍼는 Vite 기본값 사용)·`--daemon-port`·`--target-port`·`--no-open`·`--no-mcp`(MCP 클라이언트 자동 등록 생략)·`-- <dev-command...>`를 지원합니다. dev 서버가 루프백 호스트로 준비되면 ready 출력 전에 대상 프로젝트 경로를 데몬 `POST /project-roots/bind`로 자동 고정합니다(실패 시 경고 1줄 후 계속).
- **비 Vite 대상(`dev -- <dev-command>`)**: Vite가 아닌 프로젝트는 `package.json`의 `dev`/`start` 스크립트를 자동 감지(lockfile 기준 `pnpm`→`yarn`→`bun`→`npm`)하거나 `npx csspicker dev -- <dev-command>`로 명령을 직접 지정해 generic 래퍼로 실행합니다. generic 래퍼는 명령을 실행하며 HTML 응답에 인스펙터 스크립트를 주입하고 `/__csspicker/*` 프록시를 제공하지만, HTML 응답을 거치지 않는 dev 서버·비표준 호스트/포트를 쓰는 프로젝트는 `--port`·`--target-port` 조정이 필요할 수 있고 정적 HTML이 아닌 스트리밍 SSR 등에서는 주입이 제한될 수 있습니다.
- **`uninstall`**: 대상 프로젝트의 `csspicker:init` 마커 블록(Vite 설정)과 `index.html` 스니펫만 제거합니다. 실행 전 요약과 승인(`y/N` 또는 `--yes`)·`--dry-run`을 지원하고, 이미 깨끗하면 무변경을 안내합니다. 데몬·`~/.csspicker` 런타임 파일·페어링 토큰은 정리하지 않습니다. 데몬은 포그라운드(`npx csspicker daemon`·`pnpm daemon`)이면 `Ctrl+C`로, `npx csspicker`가 백그라운드로 자동 기동한 데몬이면 `~/.csspicker/runtime.json`의 `pid`를 종료해 중지하세요.
- **`mcp`**: `npx csspicker mcp`는 번들된 MCP 서버를 stdio로 실행합니다(5.3 참조). 별도 `@csspicker/mcp-server` npm 공개 배포는 없습니다.
- **`daemon`**: 내부/디버그용으로 번들된 데몬을 실행합니다. `npx csspicker daemon --rotate-token`·`npx csspicker daemon pair`·`npx csspicker daemon llm status`처럼 데몬 인자를 전달할 수 있습니다(`llm`은 5.6 참조).

</details>

### 5.1 데몬

<details>
<summary><b>포트·환경변수·토큰·런타임 파일</b></summary>

배포 패키지에서는 `npx csspicker daemon [args...]`로, 로컬 체크아웃에서는 `pnpm daemon` 또는 빌드 후 `node packages/daemon/dist/bin.js`로 실행합니다(내부 daemon 패키지 bin 이름은 `csspicker-daemon`입니다). 데몬은 `127.0.0.1`에만 바인딩되며, 기본 포트는 `49152`입니다. 시작 포트가 `49152~49161` 범위 안이면 범위 끝까지 순서대로 시도해 빈 포트를 자동 할당하고, 범위 밖 포트를 지정하면 그 포트 하나만 시도합니다.

| 환경변수                     | 기본값    | 설명                                                                                        |
| :--------------------------- | :-------- | :------------------------------------------------------------------------------------------ |
| `CSSPICKER_PORT`             | `49152`   | 시작 포트(`1~65535`). `49152~49161` 안이면 자동 할당 범위의 시작점이 됩니다.                |
| `CSSPICKER_CLAIM_TIMEOUT_MS` | `7200000` | `claimed` 변경의 선점 만료 시간(ms, `1~2147483647`).                                        |
| `CSSPICKER_RUN_TIMEOUT_MS`   | `120000`  | Headless CLI 실행 타임아웃(ms, `10000~600000`).                                             |
| `CSSPICKER_INSPECTOR_BUNDLE` | 미지정    | Shadow DOM 인스펙터 번들 경로의 선택적 override(빈 값·미지정 시 기본 번들 경로 사용).       |
| `CSSPICKER_LLM_BASE_URL`     | 미지정    | **테스트 전용**. AI 미리보기가 호출할 세 회사 주소를 한꺼번에 대체합니다. 루프백 `http` 주소만 허용하며, 그 외 값이면 데몬이 기동하지 않습니다. API 키는 환경변수로 받지 않습니다. |

- 페어링 토큰은 32바이트 CSPRNG(hex)로 생성해 `~/.csspicker/pairing-token`(`0600`)에 영속 저장하며 재기동해도 유지됩니다. 재발급은 `npx csspicker daemon --rotate-token`(로컬 체크아웃: `node packages/daemon/dist/bin.js --rotate-token`)으로 수행합니다(이전 토큰 사용 세션은 `401`). 스크립트 모드는 페어링이 필요하지 않습니다.
- 기동 배너는 리슨 주소, `<head>`에 붙여넣을 `<script src="http://127.0.0.1:<실제포트>/inspector.js"></script>` 스니펫(기본형, `defer`·`onerror` 없음), 붙여넣기 안내를 먼저 출력합니다. TTY에서는 선택적 60초 1회용 코드 URL(`http://127.0.0.1:<port>/pair?code=<one-time>`)이 스니펫 뒤 보조 위치에 1회 출력되고, 비TTY에서는 포트·스니펫과 `npx csspicker daemon pair` 안내만 stderr에 출력하며 토큰·코드는 출력하지 않습니다.
- 이미 데몬이 실행 중이면 `csspicker daemon is already running (pid <pid>, port <port>)` 오류와 함께 실행 중 포트 기준 스니펫을 안내하고 종료합니다.
- `npx csspicker daemon pair`(로컬 체크아웃: `pnpm --filter @csspicker/daemon pair` 또는 `node packages/daemon/dist/bin.js pair`)는 실행 중인 데몬에서 1회용 코드를 발급받아 TTY에 페어링 URL을 1회 출력합니다(비TTY·데몬 미기동 시 비0 종료).
- 런타임 파일은 `~/.csspicker/runtime.json`(`0600`, 디렉터리 `0700`)이고 내용은 `{ pid, port, version }`입니다(토큰 미기록).
- 종료는 `Ctrl+C`(SIGINT) 또는 SIGTERM이며, PID가 일치하는 런타임 파일을 정리합니다.

</details>

### 5.2 스크립트 모드 동작

<details>
<summary><b>무페어링·루프백 Origin·same-origin 프록시</b></summary>

- **무페어링**: `<script src>`가 로드되면 인스펙터는 `POST /auth/bootstrap`으로 받은 Origin 귀속 단기 토큰을 클로저 메모리에만 보관하고, 만료·`401`·데몬 재시작 시 자동 재발급합니다. 마스터 페어링 토큰은 브라우저에 노출되지 않습니다.
- **루프백 Origin**: `http(s)://localhost|127.0.0.1|[::1]:<임의 포트>` Origin의 대상 앱에서 동작하며, 대상 페이지가 아니라 데몬 `/inspector.js`·`/auth/bootstrap`·API·WS 요청의 Host가 루프백 3종 + 정확한 데몬 포트여야 합니다.
- **데몬 미기동/종료**: 데몬이 꺼져 있어도 페이지는 정상 동작하고, 인스펙터는 콘솔 기동 안내 1줄만 남깁니다. 로드 후 데몬이 종료되면 패널만 연결 끊김 상태로 표시됩니다.
- **same-origin 프록시**: `npx csspicker`·`npx csspicker dev` 래퍼는 대상 dev 서버에 `/__csspicker/inspector.js`·`/__csspicker/api/*`·`/__csspicker/ws` same-origin 프록시를 붙여 서버 측에서 토큰을 자동 첨부합니다. HTTPS·엄격 CSP 환경의 대안 경로입니다.

</details>

### 5.3 MCP 서버

```bash
npx csspicker mcp
```

<details>
<summary><b>자동 등록 대상·수동 등록 JSON·MCP 도구 8종</b></summary>

`npx csspicker mcp`는 `csspicker` 패키지에 번들된 MCP 서버(`dist/mcp.js`)를 stdio로 실행합니다. `@csspicker/mcp-server`는 비공개 워크스페이스 패키지이며 별도 npm 공개 배포는 없습니다. 로컬 체크아웃에서는 `pnpm build` 후 `node packages/cli/dist/bin.js mcp`로 실행할 수 있습니다.

stdio 전송을 사용하며 stdout은 JSON-RPC 전용이고 로그는 stderr로 출력합니다. 서버는 `~/.csspicker/runtime.json`에서 데몬 포트·`pid`를, `~/.csspicker/pairing-token`에서 토큰을 자동으로 읽으므로 실행 환경에 토큰을 넣을 필요가 없습니다. 데몬이 꺼져 있거나 런타임 파일이 오래되면 `daemon-not-running`, 연결이 거부되면 `daemon-unreachable`, 토큰이 맞지 않으면 `daemon-token-mismatch` 구조화 오류를 반환합니다. 서버 이름은 `csspicker`이며 버전은 번들 빌드 시점의 루트 `package.json` 버전을 주입받습니다.

#### 자동 등록

`npx csspicker [<project-dir>]`·`npx csspicker dev` 실행 시 MCP 설정을 자동 등록·갱신합니다. `--no-mcp`를 붙이면 감지·계획·쓰기를 모두 생략합니다. 기존 `csspicker` 항목은 최신 명령으로 멱등 갱신하며 다른 서버 항목·최상위 키·주석·들여쓰기·줄바꿈은 보존합니다. 파싱할 수 없는 파일은 수정하지 않고 안내만 출력하며, 쓰기 실패 시에도 경고와 수동 설정 안내 후 dev 서버 기동은 계속 진행합니다.

| 클라이언트  | 감지 지표(세션 env 우선)            | 기록 위치(프로젝트 로컬 우선)                                                                                           |
| :---------- | :---------------------------------- | :---------------------------------------------------------------------------------------------------------------------- |
| OpenCode    | `OPENCODE`                          | `opencode.json` → `opencode.jsonc`(없으면 `opencode.json` 생성), 기존 `mcp.csspicker` 위치 또는 `mcp.servers.csspicker` 보존 |
| Claude Code | `CLAUDECODE`                        | 프로젝트 `.mcp.json`의 `mcpServers.csspicker`                                                                           |
| Codex CLI   | `CODEX`/`CODEX_HOME`                | 프로젝트 `.codex/config.toml`의 `[mcp_servers.csspicker]`                                                              |
| Antigravity | `ANTIGRAVITY`/`ANTIGRAVITY_AGENT`   | 홈 전역 `~/.gemini/config/mcp_config.json`의 `mcpServers.csspicker`                                                    |

- env 지표로 클라이언트가 특정되면 해당 클라이언트 설정만 갱신하고, env 지표 없이 프로젝트 파일로 추정한 경우에는 감지된 설정 전부를 갱신합니다.
- 감지된 클라이언트가 없으면 어떤 파일도 쓰지 않고 수동 설정 안내 1회만 출력합니다.
- 프로젝트 로컬 설정 파일은 백업 없이 임시 파일 + rename으로 원자적 교체합니다. 홈 전역 설정은 수정 전 같은 디렉터리에 `.bak_YYYYMMDD_HHMMSS` 백업을 생성합니다.
- `npx csspicker uninstall`은 프로젝트 로컬 설정의 `csspicker` 항목만 제거하고 다른 항목·주석은 보존합니다. 홈 전역 설정은 자동 제거하지 않으며 존재 시 수동 정리 안내만 출력합니다.

#### 수동 등록

수동 등록 예시(`mcpServers` 항목):

```json
{
  "mcpServers": {
    "csspicker": {
      "command": "npx",
      "args": ["csspicker", "mcp"]
    }
  }
}
```

클라이언트 설정 형식이 `mcpServers`가 아니면 해당 클라이언트의 서버 등록 항목에 `command: "npx"`, `args: ["csspicker", "mcp"]`를 동일하게 넣습니다(OpenCode는 `mcp.csspicker`에 `type: "local"`과 `command` 배열 형식을 사용합니다).

npm 게시 전에는 위 예시의 `command`를 `"node"`, `args`를 `["<저장소-절대경로>/packages/cli/dist/bin.js", "mcp"]`로 바꿔 사용합니다(자동 등록은 실행 중인 CLI 번들이 `packages/cli/dist/bin.js`이면 이 형식을 자동 선택합니다).

#### MCP 도구 8종

| 도구                   | 용도                                                                                                                                  | 인자 요약                                                                  |
| :--------------------- | :------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------- |
| `list_pending_changes` | 반영 대기 변경 목록 조회 (`GET /changes/pending`, `claim: true`면 `POST /changes/claim`으로 선점하고 `claimToken`·`claimedAt` 반환) | `limit?`, `workspaceRoot?`, `claim?`                                       |
| `mark_changes_applied` | 변경을 `applied`로 표시하고 필요 시 `skipped` 사유 전달 (`POST /changes/applied`)                                                    | `ids: string[]`, `skipped?: { id, reason }[]`, `claimToken?`              |
| `get_screenshot`       | 업로드된 스크린샷 조회 (`GET /screenshots/:id`)                                                                                       | `screenshotId`                                                             |
| `release_changes`      | 선점(`claimed`)을 해제해 `pending`으로 되돌림 (`POST /changes/release`)                                                               | `ids: string[]`, `claimToken?`                                             |
| `renew_changes`        | 선점(`claimed`) 만료 연장(heartbeat) (`POST /changes/renew`)                                                                          | `ids: string[]`, `claimToken`                                              |
| `preview_styles`       | 라이브 스타일 미리보기 세션 생성 (`POST /previews`, 1~5개 명명 시안)                                                                  | `title`, `variants`, `activeVariantId?`, `workspaceRoot?`, `tabId?`, `origin?` |
| `get_preview_status`   | 미리보기 상태·확정/피드백 조회 (`GET /previews/:id` 또는 `GET /previews`)                                                             | `previewId?`, `workspaceRoot?`, `includeClosed?`                           |
| `clear_preview`        | 열린 미리보기 정리 (`POST /previews/clear`)                                                                                           | `previewIds?`                                                              |

`claimed` 항목에 대한 `mark_changes_applied`·`release_changes`·`renew_changes` 호출은 `list_pending_changes({ claim: true })`가 반환한 `claimToken`이 필요하며, 누락·불일치 시 요청 전체가 `409 claim-token-mismatch`로 거부됩니다(`pending` 항목을 직접 `applied`/`skipped` 처리할 때는 불필요). 선점 후 장기 작업 중에는 `CSSPICKER_CLAIM_TIMEOUT_MS`(기본 2시간)가 지나기 전에 `renew_changes`를 주기적으로 호출하세요.

</details>

### 5.4 HTTP API 요약

<details>
<summary><b>데몬 HTTP/WS 엔드포인트 전체와 인증 규칙</b></summary>

| 메서드   | 경로                     | 용도                                                                                         |
| :------- | :----------------------- | :------------------------------------------------------------------------------------------- |
| `GET`    | `/health`                | 상태·버전·대기/선점 건수 (`service: "csspicker-daemon"` 포함)                                |
| `GET`    | `/pair?code=`            | 60초 1회용 코드로 페어링 토큰 교환 (Host·코드 검증만)                                       |
| `POST`   | `/pair/code`             | `npx csspicker daemon pair` 전용 1회용 코드 발급                                            |
| `GET`    | `/inspector.js`          | Shadow DOM 인스펙터 IIFE 번들 정적 서빙 (공개, 루프백 웹 Origin만)                          |
| `POST`   | `/auth/bootstrap`        | 15분 유효·Origin 귀속 부트스트랩 토큰 발급 (공개, 루프백 웹 Origin만)                       |
| `POST`   | `/changes`               | 변경 초안 등록·파이프라인 처리                                                               |
| `GET`    | `/changes/pending`       | 대기 변경 **읽기 전용** 조회 (`?limit&workspaceRoot&includeClaimed`)                         |
| `POST`   | `/changes/claim`         | `pending → claimed` 선점 (`{ ids?, limit?, workspaceRoot?, consumerId? }`, 응답에 `claimToken`·`claimedAt`) |
| `POST`   | `/changes/applied`       | `applied`/`skipped` 표시 (`claimed` 항목은 `claimToken` 필요)                                |
| `POST`   | `/changes/release`       | 선점 해제 (`claimToken`; 루프백 웹 Origin 요청은 강제 해제 가능)                             |
| `POST`   | `/changes/renew`         | 선점 만료 연장 (`{ ids, claimToken }`)                                                       |
| `DELETE` | `/changes/:id`           | `pending` 변경 삭제                                                                          |
| `GET`    | `/changes`               | id 목록(`?ids=a,b`)으로 종결 포함 상태 조회(재동기화)                                        |
| `POST`   | `/screenshots`           | 스크린샷 업로드                                                                              |
| `GET`    | `/screenshots/:id`       | 스크린샷 조회                                                                                |
| `GET`    | `/project-roots`         | 수동 프로젝트 루트 바인딩 조회                                                               |
| `PUT`    | `/project-roots`         | 수동 프로젝트 루트 바인딩 저장                                                               |
| `DELETE` | `/project-roots`         | 수동 프로젝트 루트 바인딩 삭제                                                               |
| `GET`    | `/project-roots/candidates` | 루프백 Origin의 프로젝트 루트 해석 상태·후보 조회 (읽기 전용)                                         |
| `POST`   | `/project-roots/bind`       | 루프백 Origin의 프로젝트 루트 고정 (실존 허용 디렉터리, 영속 저장)                                      |
| `POST`   | `/previews`              | 미리보기 세션 생성 (MCP 전용)                                                                |
| `GET`    | `/previews`              | 미리보기 세션 목록 조회                                                                      |
| `GET`    | `/previews/:id`          | 미리보기 세션 단건 조회                                                                      |
| `POST`   | `/previews/:id/decision` | 미리보기 시안 확정·거절·수정 피드백 (인스펙터 전용)                                          |
| `POST`   | `/previews/clear`        | 미리보기 세션 정리                                                                           |
| `GET`    | `/style-previews/config` | AI 미리보기 설정 여부·사용 중인 회사·모델 조회 (인스펙터 전용, 키 미포함)                                        |
| `POST`   | `/style-previews/generate` | 요청 문장을 CSS 선언으로 변환 (인스펙터 전용, 5.6 참조)                                                 |
| `GET`    | `/style-previews/unparsed` | 해석 못 한 요청 기록의 켜기 상태·목록 조회 (인스펙터 전용, 5.5 참조)                                   |
| `PUT`    | `/style-previews/unparsed` | 해석 못 한 요청 기록 켜기·끄기 (인스펙터 전용)                                                         |
| `POST`   | `/style-previews/unparsed` | 해석 못 한 구절·이유 저장 (인스펙터 전용, 꺼짐이면 저장 안 함)                                         |
| `DELETE` | `/style-previews/unparsed` | 모은 구절 전체 삭제 (인스펙터 전용, 켜기 상태 유지)                                                    |
| `GET`    | `/agents`                | 감지된 Headless 에이전트 목록·설정 조회                                                      |
| `PUT`    | `/agents/config`         | 에이전트 실행 모드 설정 저장 (인스펙터 전용)                                                 |
| `POST`   | `/runs`                  | Headless 에이전트 실행 시작 (인스펙터 전용)                                                  |
| `GET`    | `/runs/:runId`           | 실행 상태·로그 조회                                                                          |
| `POST`   | `/runs/:runId/cancel`    | 실행 취소 (인스펙터 전용)                                                                    |
| `WS`     | `/ws`                    | 인스펙터 실시간 이벤트 (서브프로토콜 `csspicker`)                                            |

`GET /pair?code=`, `GET /inspector.js`, `POST /auth/bootstrap`을 제외한 HTTP 요청은 루프백 Host(`127.0.0.1:<port>`·`localhost:<port>`·`[::1]:<port>` 중 정확히 데몬 포트)와 `X-CSSPicker-Token` 검증이 필요하고, WS 요청은 같은 Host 검증과 `Sec-WebSocket-Protocol: csspicker, csspicker.token.<token>` 검증이 필요합니다. `/inspector.js`·`/auth/bootstrap`은 공개 경로이지만 루프백 웹 Origin으로 제한되며, 부트스트랩 토큰은 15분 유효·Origin 귀속입니다. CORS는 루프백 웹 Origin에 한해 허용됩니다. 인증 헤더는 `X-CSSPicker-Token` 단일입니다.

</details>

### 5.5 미리보기

<details>
<summary><b>자연어 즉시 미리보기·On/Off·에이전트 시안·배경/뷰포트</b></summary>

인스펙터 패널의 미리보기는 ① EditPanel 자연어 스타일 요청 즉시 미리보기 ② 편집 큐 미리보기 On/Off ③ 에이전트 미리보기(다중 시안) ④ 미리보기 배경·뷰포트 토글(스크립트 삽입 모드에서는 비활성 안내)로 구성됩니다.

- **자연어 스타일 요청 즉시 미리보기**: EditPanel의 "스타일 변경 요청(자연어)" 입력란에 입력하고 0.7초 멈추면(한글 조합 중 포함) 자동으로, Enter 또는 `미리보기 적용` 버튼을 누르면 즉시 로컬 규칙 파서가 명시적 속성·값(쉼표·줄바꿈·공백 다중 속성 포함)을 CSS 선언으로 해석해 선택한 요소 1개의 DOM 인라인 스타일에 즉시 적용합니다. 입력하는 동안 바로 해석되는 표현을 최대 5개 추천하며, 위아래 화살표와 Enter 또는 클릭으로 넣을 수 있습니다. 지원 범위 예시는 배경/글자/테두리 색상(한글 색상명 포함), `border-radius`, `padding`/`margin`, `width`/`height`, `border`, 글자 크기·굵기·정렬, `box-shadow`, 투명도, 숨김/표시, 줄간격·자간·밑줄, 한쪽 여백(`패딩 위쪽 5px`), 최대 너비, 말줄임, 스크롤입니다. `미리보기 취소`는 원래 인라인 스타일 스냅샷으로 복원하고, `확정`은 기존 편집 큐에 변경 아이템으로 병합합니다. 적용하지 못한 구절은 이유별로 묶어 고쳐 쓰는 예시와 함께 표시하고, 요청 문장은 전송할 때 기존 자연어 요청(`styleRequest`) 경로로 에이전트에 전달됩니다. API 키를 등록했다면 해석하지 못했거나 모호한 표현이 남았을 때 `AI로 미리보기` 버튼이 나타나고, 누르면 AI 미리보기(5.6)로 보여 줍니다. 안전 검증에 걸린 입력은 미리보기를 적용하지 않습니다. 다만 입력란에 적은 요청 문장은 안전 검증 결과와 관계없이 전송할 때 에이전트에 전달되므로, 전달하고 싶지 않으면 전송 전에 지우세요. 대상 요소가 1개가 아니거나 사라진 경우에는 적용하지 않고 안내를 표시합니다. 미리보기 CSS는 기존 안전 검증(`validateSafePreviewDeclaration`)을 거칩니다.
- **실패한 문장 모으기(선택, 기본 꺼짐)**: `고급 옵션` 맨 아래의 `실패한 문장 모으기(이 컴퓨터에만 저장)`를 켜면 바로 미리보기하지 못한 구절과 이유·횟수만 `~/.csspicker/unparsed-requests.json`에 최대 200개까지 모읍니다. Enter·`미리보기 적용`·`AI로 미리보기`·전송을 하거나 해석 뒤 5초 동안 입력이 없을 때 저장합니다. 안전 검증에 걸린 문장과 따옴표가 든 문장은 통째로 저장하지 않으며, 페이지 텍스트·URL·소스 경로·프로젝트 이름·시각도 저장하지 않습니다. AI 요청이나 MCP 응답에 넣지 않고 외부로 보내지 않습니다. `모은 문장 보기`로 확인하고 `전체 삭제`로 지울 수 있으며, 꺼도 모은 목록은 지울 때까지 남습니다. 문장에 직접 적은 개인정보는 걸러지지 않으니 적지 마세요.
- **다른 요소 스타일 가져오기**: 편집 컨트롤 아래의 `다른 요소 스타일 가져오기`를 누르고 기준 요소를 클릭한 뒤 마우스를 떼면, 두 요소에서 서로 다른 `색`·`글자`·`여백`·`테두리·모서리·그림자`만 현재 선택 요소에 미리보기로 적용됩니다. 묶음별로 끄거나 `가져오기 취소`로 되돌릴 수 있습니다. 크기·위치·배치·바깥 여백은 가져오지 않습니다. 전송하면 기준 요소의 소스 위치·클래스·토큰도 에이전트에 전달됩니다. AI는 호출하지 않습니다.
- **앞 요청 이어받기**: 미리보기한 뒤 `조금 더`, `너무 커 조금만 줄여`, `5px만 더`, `두 배로`, `한 번 더`를 적고 Enter를 누르면 바로 앞 변경의 값을 이어서 바꿉니다. `아까 걸로`·`방금 거 취소`는 한 단계 되돌리고, `방금 거 말고 배경 노란색`은 앞 변경을 새 요청으로 바꾸며, `다 취소`는 미리보기를 모두 지웁니다. 바꿀 값이 둘 이상이면 버튼으로 고릅니다. 실행하면 입력란의 문장이 `font-size: 1.375em`처럼 결과로 바뀌고 이 문장이 에이전트에 전달됩니다. 이력은 최대 10단계이며 다른 요소·층·적용 범위로 바꾸거나 취소·전송하면 지워집니다. AI는 호출하지 않습니다.
- **프로젝트 색 이름으로 요청하기**: `배경 메인 색으로`, `배경 primary로`, `글자색 기본 글자색으로`, `배경 var(--primary)`처럼 적으면 화면에서 모은 CSS 변수(최대 64개) 중 이름이 같은 것을 찾아 `var(--primary)`로 미리보기하고, 변수 이름과 지금 화면의 색을 에이전트에 전달합니다. 맞는 변수가 둘 이상이거나 배경·글자·테두리 중 어디인지 말하지 않았으면 버튼으로 고르며 고르기 전에는 적용하지 않습니다. 맞는 변수가 없거나 색이 아닌 변수면 비슷한 색을 추측하지 않고 안내합니다. `255 0 0`처럼 RGB 숫자만 담은 변수와 그라데이션·그림자 안의 변수는 지원하지 않고, 조상 요소에만 정의된 변수는 찾지 못합니다. AI는 호출하지 않습니다.
- **정도 고르기**: `그림자 넣어줘`, `여백 넓게`, `위쪽 여백 10px`, `사진 안 찌그러지게`, `그라데이션 배경`처럼 값이 정해지지 않은 말은 추측하지 않고 버튼으로 고르게 합니다. 그림자·여백·둥글기는 `약하게`/`보통`/`강하게`, 여백은 안쪽/바깥쪽, 이미지는 채우기/전체 보이기, 그라데이션은 방향과 색 2개 중 빠진 것을 고릅니다. 고르기 전에는 적용하지 않으며(`둥글게`는 8px을 바로 적용), 고르면 바로 미리보기되고 마지막에 고른 값만 남습니다. 입력을 바꾸면 고른 값도 지워집니다. AI는 호출하지 않습니다.
- **배치 바꾸기**: 편집 패널의 `배치` 구역에서 `가로`/`세로`, 9칸 정렬판, `요소 사이 간격`, `한 줄 개수`를 누르거나 `가로로 나란히`, `한 줄에 3개씩`, `간격 10px`처럼 적으면 AI 호출 없이 바로 미리보기됩니다. `넘치면 다음 줄로`로 줄바꿈을 켜고, `이 요소만` 줄에서 선택한 요소 하나를 한쪽으로 밀거나(`이것만 오른쪽 끝으로`) 남는 공간을 채우거나(`남는 공간 다 채워줘`) 격자 칸을 합칠 수 있습니다(`두 칸 차지하게`). 지금 배치에서 쓸 수 없는 컨트롤은 흐리게 표시하고 이유를 알립니다. 요소 순서는 바꾸지 않으며, 순서가 필요한 요청은 순서 바꾸기 기능을 안내합니다. `줄바꿈 안 되게`는 요소 배치와 글자 중에서 고릅니다. 함께 있는 요소를 배치하려면 부모가 바뀌어야 하므로 바뀌는 대상과 요소 개수를 표시하며, 부모와 안쪽 중 어느 쪽인지 애매하면 버튼으로 고릅니다. `확정`하면 부모 변경도 같은 큐 항목에 저장되고, 전송하면 부모의 소스 위치와 CSS 값이 에이전트에 함께 전달됩니다. 부모 위치를 확정하지 못한 항목은 에이전트가 건너뜁니다. 이 기능을 처음 쓰기 전에는 실행 중인 데몬을 다시 시작하세요. 이전 데몬은 부모 변경을 저장하지 않습니다.
- **편집 큐 미리보기 On/Off**: EditPanel과 각 큐 항목의 `미리보기` 체크박스로 탭당 단일 `<style id="__csspicker_preview__">` 규칙 적용 여부를 즉시 켜고 끌 수 있습니다.
- **에이전트 미리보기(다중 시안)**: 에이전트가 소스 코드를 수정하기 전에 MCP `preview_styles`로 1~5개 명명 시안을 보내면 패널의 "에이전트 미리보기" 영역에 표시됩니다. 시안 버튼으로 전환 비교하고 `마음에 듦 → 소스 반영`(확정 상태를 데몬에 기록하며 이후 사용자가 에이전트에게 "확정한 시안 반영해줘"라고 요청), `되돌리기`(거절), `조금만 더 수정`(수정 피드백 기록), `미리보기 닫기`(미리보기 정리)를 사용합니다. 매칭 실패·과다 매칭 경고를 표시하며, 상태 조회·정리는 `get_preview_status`·`clear_preview` MCP 도구를 사용합니다. 데몬 미리보기 세션은 인메모리로 최대 20개·TTL 30분(`PREVIEW_SESSION_TTL_MS=1_800_000`)이며 WS 이벤트(`preview:created`·`preview:updated`·`preview:decided`·`preview:cleared`)로 실시간 동기화됩니다.
- **미리보기 배경·뷰포트**: `밝게`/`어둡게`와 `PC 화면`/`모바일 390` 토글이 표시되지만, CDP를 사용할 수 없는 현재 스크립트 삽입 모드에서는 비활성 안내만 표시됩니다.

</details>

### 5.6 AI 미리보기 (선택)

<details>
<summary><b>키 등록·동작·전송되는 정보·비용·수동 확인</b></summary>

`버튼 왼쪽으로 3*3 배열로 해줘`처럼 로컬 규칙이 해석하지 못한 요청을 LLM이 CSS로 바꿔 미리보기로 보여 줍니다. `AI로 미리보기` 버튼을 누를 때만 호출하며, 입력을 멈추거나 Enter·`미리보기 적용`을 눌러도 호출하지 않습니다. Anthropic·Google·OpenAI 중 한 곳의 API 키를 등록해야 동작하며, 등록하지 않으면 외부로 아무것도 보내지 않고 로컬 규칙만 사용합니다.

#### 키 등록·전환·삭제

키는 터미널에서만 입력받으며 화면에 표시되지 않습니다. 명령 인자·환경변수·인스펙터 패널로는 받지 않습니다.

| 목적 | npm 게시 후 | 게시 전(저장소 루트, `pnpm build` 후) |
| :--- | :--- | :--- |
| 등록 | `npx csspicker daemon llm set [anthropic\|google\|openai]` | `pnpm daemon llm set [anthropic\|google\|openai]` |
| 회사 전환 | `npx csspicker daemon llm use <회사>` | `pnpm daemon llm use <회사>` |
| 상태 확인 | `npx csspicker daemon llm status` | `pnpm daemon llm status` |
| 삭제(회사 생략 시 전부) | `npx csspicker daemon llm clear [<회사>]` | `pnpm daemon llm clear [<회사>]` |

- 패널은 CSSPicker 저장소 폴더에서 실행하는 `pnpm daemon llm set`을 안내합니다. `csspicker`는 아직 npm에 게시되지 않았으므로 오른쪽 명령을 사용하세요. 저장소 밖에서는 `node <저장소-절대경로>/packages/cli/dist/bin.js daemon llm set`으로 실행합니다.
- 마지막에 등록한 회사가 사용 회사가 되고, 먼저 등록한 회사의 키는 남습니다. 호출이 실패해도 다른 회사로 자동 전환하지 않습니다.
- 사용 중인 회사의 키를 삭제하면 AI 미리보기가 꺼집니다. 다른 회사를 쓰려면 `llm use`를 실행하세요.
- 데몬을 재시작할 필요는 없습니다. 이미 열린 패널에서는 `미리보기 적용`을 누르면 바뀐 키와 회사가 반영됩니다.
- **Anthropic은 워크스페이스 범위 키만 지원합니다.** 조직 범위 키는 호출이 실패합니다.

| 회사 | 모델 |
| :--- | :--- |
| Anthropic | `claude-haiku-5-5` |
| Google | `gemini-3.5-flash-lite` |
| OpenAI | `gpt-6-luna` |

#### 동작

- 로컬 규칙으로 해석하지 못한 표현이 남으면 보낼 회사와 요금 안내, `AI로 미리보기` 버튼이 나타납니다. 버튼을 누르면 1회 호출하고, 로컬에서 해석한 값은 그대로 유지합니다.
- AI 결과가 적용된 상태에서 같은 문장으로 다시 눌러도 결과를 유지하고 추가로 호출하지 않습니다.
- 부모·선택 요소·직계 자식(최대 50개)의 스타일만 바꾸며 요소를 추가·삭제하지 않습니다. `미리보기 취소`를 누르면 모두 원래대로 돌아갑니다.
- `확정`하면 **선택 요소와 부모의 변경**이 편집 큐에 저장됩니다. 자식 변경은 저장되지 않고 요청 문장으로 에이전트에 전달됩니다.
- 생성 중에 다시 입력하거나 취소하면 진행 중인 호출을 중단합니다. 응답이 8초를 넘거나 실패하면 원인을 표시하고 로컬 결과를 유지하며, 자동으로 재시도하지 않습니다. 다시 시도하려면 버튼을 한 번 더 누르세요.

#### 전송되는 정보

키를 등록할 때 아래 내용을 안내하고 동의를 받습니다. 정보는 사용 중인 회사 한 곳에만 전송됩니다.

| 전송함 | 전송하지 않음 |
| :--- | :--- |
| 입력한 요청 문장(그대로), 이미 적용한 CSS 선언 | 화면 텍스트 |
| 선택 요소·직계 부모·직계 자식(최대 12개)의 태그 이름과 크기 | 페이지 URL·링크 주소 |
| 위 요소의 배치 관련 스타일 값(`display`·`gap`·`padding` 등 14종) | `id`·`class`·`data-*` 등 속성값 |
| 브라우저 화면 크기, 직계 자식 수 | 소스 코드·파일 경로, 스크린샷 |

- 요청 문장은 입력한 그대로 전송되므로 개인정보나 비밀 값을 적지 마세요.
- **회사 자체 보관 정책**: Google·OpenAI 요청에는 저장하지 않도록 `store: false`를 넣습니다. Anthropic 요청에는 이런 설정을 넣지 않습니다. 어느 회사든 자체 정책에 따라 요청을 일정 기간 보관할 수 있으므로 사용할 회사의 정책을 확인하세요.

#### 비용

호출마다 등록한 키의 계정에 API 요금이 발생할 수 있습니다. `AI로 미리보기`를 누를 때만 호출하며, 로컬 규칙만으로 끝나는 요청에는 버튼이 나타나지 않습니다. 데몬은 분당 20회·동시 2건까지만 호출하며, 중단하거나 실패한 호출도 횟수에 포함됩니다.

#### 실제 호출 수동 확인

자동 테스트는 가짜 서버만 사용하므로 회사별 실제 호출은 검증되지 않았습니다. 키가 있다면 회사마다 다음을 확인하세요(요금이 발생할 수 있습니다).

1. `pnpm daemon llm set <회사>`로 키를 등록하고 `pnpm daemon llm status`에 `사용 중`으로 나오는지 확인합니다.
2. 대상 페이지에서 버튼을 선택하고 `버튼 왼쪽으로 3*3 배열로 해줘`를 입력합니다. 잠시 뒤 회사 이름과 요금 안내가 나오면 `AI로 미리보기`를 누릅니다.
3. `AI 미리보기 적용됨`이 표시되고 부모 요소의 배치가 바뀌는지, `미리보기 취소`로 원래대로 돌아오는지 확인합니다.
4. 실패하면 패널 문구를 확인합니다. `API 키를 거부했습니다`는 키 문제이고, `AI 서비스 오류`는 회사 측 오류나 지원하지 않는 키 종류(Anthropic 조직 범위 키 등)일 수 있습니다. 데몬 로그에는 회사·오류 코드·HTTP 상태만 남고 키와 응답 본문은 남지 않습니다.
5. 확인이 끝나면 필요에 따라 `pnpm daemon llm clear <회사>`로 키를 삭제합니다.

</details>

### 현재 구현 범위

<details>
<summary><b>구현된 항목 보기</b></summary>

| 구분              | 항목                                                                                                                                                                                                                       |
| :---------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 구현됨            | `@csspicker/shared` 계약·큐 상태 머신(`draft → pending → claimed → applied \| skipped`)                                                                                                                                    |
| 구현됨            | 데몬 HTTP/WS API, 루프백 Host(`127.0.0.1`·`localhost`·`[::1]` + 정확 포트)/Origin/토큰 인증, 포트 자동 할당, `runtime.json` `{ pid, port, version }`                                                                      |
| 구현됨            | 영속 토큰 `~/.csspicker/pairing-token`, `npx csspicker daemon --rotate-token`·`pair`, 1회용 코드 `/pair?code=`                                                                                                             |
| 구현됨            | `POST /changes/claim`(읽기 전용 `GET /changes/pending`)·`claimToken` 선점 소유 검증·`POST /changes/renew`, MCP 도구 8종                                                                                                    |
| 구현됨            | Source Map 역매핑, 프로젝트 루트 확정, `workspaceRoot` 격리, `definitionLocation`·앵커 검증, 변경 큐                                                                                                                       |
| 구현됨            | `<script src>` Shadow DOM 인스펙터 번들(`GET /inspector.js`)·`POST /auth/bootstrap`(15분 TTL·Origin 귀속)·무페어링 자동 재발급·데몬 미기동 무해화·기동 배너 스니펫                                                       |
| 구현됨            | `csspicker` 단일 npm 패키지(`packages/cli`) — 런타임 `dependencies` 0건, tarball에 `dist/{bin.js,daemon.js,mcp.js,inspector.iife.js}` 자체 포함, `engines.node >=22.12`, `publishConfig.access public`                   |
| 구현됨            | 원스텝 `npx csspicker [<프로젝트-경로>]` — 승인 요약·TTY `y/N`·비TTY `--yes`·`--dry-run`, 대상 `vite.config.*` dev 전용 플러그인 멱등 패치(`index.html` 미수정), 데몬 자동 기동/재사용, in-process Vite 래퍼(`/__csspicker/*` 프록시·스크립트 주입), 브라우저 열기(`--no-open` 생략) |
| 구현됨            | dev 경로 환경 조건 검사(dev URL 호스트 `localhost`/`127.0.0.1`/`[::1]`, `NODE_ENV !== production`, Vite serve 대상; 강제 우회 플래그 없음)                                                                                |
| 구현됨            | `npx csspicker init`·`uninstall`(마커/스니펫만 제거, 승인·`--dry-run`, 런타임·토큰 미정리)·`dev`(generic dev 감지·래핑, 비 Vite `dev -- <dev-command>`, dev 실행 시 대상 프로젝트 루트 자동 고정)                                       |
| 구현됨            | `npx csspicker mcp` stdio 통합(별도 MCP 서버 npm 공개 배포 없음), `npx csspicker daemon [args...]`, `--help`/`-h`·`--version`/`-v`                                                                                        |
| 구현됨            | 원스텝·dev 실행 시 OpenCode·Claude Code·Codex·Antigravity MCP 설정 자동 감지·등록(`--no-mcp` 생략, 프로젝트 로컬 원자적 쓰기·홈 전역 백업, `uninstall` 프로젝트 로컬 정리)                                                                            |
| 구현됨            | `pnpm release <patch\|minor\|major\|X.Y.Z> [--dry-run]` — `lint`·`typecheck`·`test`·`build` 검증, 버전·`CHANGELOG.md` 갱신, 로컬 commit + tag `v<version>`, `npm publish --access public` (`git push`·자동 롤백 없음)     |
| 구현됨            | `@csspicker/embed` Shadow DOM 인스펙터 번들(`inspector.iife.js`) 및 `@csspicker/vite-plugin` — Vite serve 전용 JSX `data-source` 자동 주입(peerDependency `vite >=5`)                                                    |
| 구현됨            | EditPanel 자연어 스타일 요청 로컬 파서(쉼표·줄바꿈·공백 다중 속성)·선택 요소 DOM 인라인 즉시 미리보기·취소 스냅샷 복원·확정 시 편집 큐 병합 |
| 구현됨            | AI 미리보기(Anthropic·Google·OpenAI) — 터미널 키 등록·전환, 부모·선택 요소·직계 자식 적용과 원복, 로컬 결과 폴백(5.6). 회사별 실제 호출은 미검증 |
| 구현됨            | 에이전트 미리보기(MCP `preview_styles`/`get_preview_status`/`clear_preview`, 데몬 인메모리 세션 스토어 최대 20개·TTL 30분, WS 이벤트, 인스펙터 `AgentPreviewPanel` 다중 시안 전환·확정·되돌리기·수정 피드백) |
| 구현됨            | 편집 큐 미리보기 On/Off(`<style id="__csspicker_preview__">`)·미리보기 배경(밝게/어둡게)·뷰포트(PC 화면/모바일 390) 토글(CDP 미지원 스크립트 모드에서는 비활성 안내) |
| 구현됨            | Fixture 6종(`examples/`)·Playwright E2E 하네스(`e2e/`, 스크립트 주입 모드, `test:e2e:core`·`test:e2e`)                                                                                                                    |
| 구현됨            | Windows(네이티브·WSL) 실환경 Playwright E2E 크로스 검증 완료(`e2e/cross-os-matrix.md`) — Windows 네이티브 단일 HTML 정적 서버 프로젝트 루트 자동 해석 1건은 알려진 제약으로 skip(`e2e/README.md`)                                                        |

`runtime.json`에는 토큰이 기록되지 않으며, 토큰은 `~/.csspicker/pairing-token`에서만 관리합니다.

CSSPicker는 Shadow DOM 인스펙터·코어 브리지(데몬·공유 계약·MCP)·순서 바꾸기·에이전트 미리보기·Headless CLI 실행기·Vite `data-source` 플러그인을 함께 제공합니다. Windows(네이티브·WSL) 실환경 Playwright E2E 크로스 검증을 완료했으며, Windows 네이티브의 단일 HTML 정적 서버 프로젝트 루트 자동 해석 1건은 알려진 제약으로 skip됩니다(`e2e/cross-os-matrix.md`·`e2e/README.md`).

</details>

### 패키지 구성

<details>
<summary><b>모노레포 패키지 6종과 의존 방향</b></summary>

| 패키지                        | 책임                                                                                                                                         |
| :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| `@csspicker/shared`           | Zod 스키마, 큐 상태 머신, 상수, HTTP·WS·MCP 공유 타입                                                                                        |
| `@csspicker/embed`            | Shadow DOM 인스펙터 UI와 `inspector.iife.js` IIFE 번들 빌드(비공개, `packages/embed/dist/inspector.iife.js` 생성)                           |
| `@csspicker/daemon`           | 로컬 HTTP/WS 브리지, 인증, 변경 큐, Source Map 역매핑, `/inspector.js`·`/auth/bootstrap`, 런타임 파일, Headless 실행기                       |
| `@csspicker/mcp-server`       | MCP stdio 서버, 데몬 HTTP 프록시, `runtime.json` 자동 탐색(비공개, `csspicker` 빌드에 번들)                                                  |
| `@csspicker/vite-plugin`      | Vite serve 전용 JSX `data-source` 자동 주입 플러그인(peerDependency `vite >=5`)                                                              |
| `csspicker` (`packages/cli`)  | 공개 단일 npm 패키지. CLI(`bin.js`)·데몬(`daemon.js`)·MCP(`mcp.js`)·인스펙터(`inspector.iife.js`) 번들을 tarball에 포함하며 런타임 `dependencies` 0건 |

의존 방향은 `@csspicker/shared` ← `daemon`·`mcp-server`·`embed` 단방향이며, `@csspicker/vite-plugin`도 `@csspicker/shared`를 사용합니다. `mcp-server`는 데몬과 HTTP로만 통신하고 큐를 직접 조작하지 않습니다. `csspicker` 패키지는 이들을 빌드 시점에 번들해 외부 런타임 의존성 없이 실행됩니다.

</details>

### 개발

<details>
<summary><b>개발 명령·E2E·패키지 단위 명령</b></summary>

체크아웃에서 최초 1회 설치·빌드합니다.

```bash
pnpm install
pnpm build
```

| 목적                    | 명령                                                                                                         |
| :---------------------- | :----------------------------------------------------------------------------------------------------------- |
| 데몬 실행               | `pnpm daemon`                                                                                                |
| 로컬 CLI(원스텝)        | `pnpm csspicker <프로젝트-경로>` (내부: `node packages/cli/dist/bin.js`)                                     |
| 릴리스                  | `pnpm release <patch\|minor\|major\|X.Y.Z>` (`--dry-run` 미리보기)                                          |
| 린트                    | `pnpm lint` (`oxlint` + `scripts/verify-invariants.mjs` + `scripts/verify-invariants.test.mjs` + `scripts/verify-docs.mjs`) |
| 불변식만 검사           | `pnpm lint:invariants`                                                                                       |
| 문서만 검사             | `pnpm lint:docs`                                                                                             |
| 스크립트 가드 테스트    | `pnpm test:scripts` (`scripts/verify-invariants.test.mjs` + `scripts/verify-docs.test.mjs` + `scripts/release.test.mjs`) |
| 포맷 검사               | `pnpm format:check`                                                                                          |
| 포맷 적용               | `pnpm format`                                                                                                |
| 타입 검사               | `pnpm typecheck`                                                                                             |
| 테스트                  | `pnpm test`                                                                                                  |
| 전체 빌드               | `pnpm build` (`shared` → `@csspicker/embed` → `daemon` → `mcp-server` → `vite-plugin` → `csspicker`)         |
| E2E 타입 검사           | `pnpm typecheck:e2e`                                                                                         |
| E2E 빠른 회귀           | `pnpm test:e2e:core`                                                                                         |
| E2E 전체                | `pnpm test:e2e`                                                                                              |
| Fixture 설치            | `pnpm e2e:setup`                                                                                             |
| Playwright Chromium 설치 | `pnpm e2e:install`                                                                                          |

E2E는 `pnpm install` → `pnpm e2e:setup` → `pnpm e2e:install` → `pnpm build` 순으로 준비한 뒤 실행합니다(실행 전 빌드 산출물 최신성 preflight 포함). E2E 하네스는 스크립트 주입 모드로 동작하며 자세한 내용은 `e2e/README.md`를 참조하세요.

패키지 단위 명령:

```bash
pnpm --filter @csspicker/shared test
pnpm --filter @csspicker/shared typecheck
pnpm --filter @csspicker/embed build
pnpm --filter @csspicker/embed typecheck
pnpm --filter @csspicker/embed test
pnpm --filter @csspicker/daemon build
pnpm --filter @csspicker/daemon typecheck
pnpm --filter @csspicker/daemon test
pnpm --filter @csspicker/mcp-server build
pnpm --filter @csspicker/mcp-server typecheck
pnpm --filter @csspicker/mcp-server test
pnpm --filter @csspicker/vite-plugin build
pnpm --filter @csspicker/vite-plugin typecheck
pnpm --filter @csspicker/vite-plugin test
pnpm --filter csspicker build
pnpm --filter csspicker typecheck
pnpm --filter csspicker test
```

`packages/shared`를 수정하면 전체 `pnpm test`와 `pnpm typecheck`를 실행합니다.

</details>

### 릴리스 (`pnpm release`)

<details>
<summary><b>로컬 릴리스 파이프라인 5단계</b></summary>

`pnpm release <patch|minor|major|X.Y.Z> [--dry-run]`는 저장소 루트에서 로컬 릴리스 파이프라인을 순서대로 실행합니다.

1. **전제 검사**: git 저장소 내부, 작업 트리 clean, 브랜치 체크아웃 상태(detached HEAD 거부; `main`/`master`가 아니면 경고 후 진행), 현재 버전(`루트 package.json`) 유효, 대상 태그 `v<next>` 미존재. `X.Y.Z`는 현재 버전보다 커야 하며 `v` 접두사·prerelease는 거부합니다.
2. **검증**: `pnpm lint` → `pnpm typecheck` → `pnpm test` → `pnpm build`를 순서대로 실행하며, 실패한 단계에서 즉시 중단합니다.
3. **버전·CHANGELOG 갱신**: 루트 `package.json`·`VERSION`·`packages/cli/package.json`(`csspicker`) 버전을 다음 버전으로 동기화하고 `CHANGELOG.md`에 `## [<next>] - <YYYY-MM-DD>` 항목을 추가합니다. 세 파일의 버전이 현재 서로 다르면 경고하고 다음 버전으로 함께 맞춥니다.
4. **로컬 git commit + tag**: `package.json`·`VERSION`·`packages/cli/package.json`·`CHANGELOG.md`를 스테이징해 `chore(release): v<next>` 커밋을 만들고 `v<next>` 태그를 생성합니다.
5. **npm publish**: `packages/cli`에서 `npm publish --access public`을 실행합니다. `npm` 인증이 필요하며, 첫 게시 버전은 현재 루트 버전에서 계산된 `<next>`이고 `packages/cli`도 이 버전으로 동기화되어 게시됩니다.

- `--dry-run`은 전제 검사와 검증 단계를 수행하되 파일·git commit/tag·npm 상태를 변경하지 않고 계획된 버전·파일·커밋·태그·게시 내용만 출력합니다.
- `git push`는 포함하지 않습니다(필요 시 수동 푸시). 어느 단계든 실패하면 해당 단계에서 중단하며 자동 롤백을 수행하지 않습니다. 특히 `npm publish`가 인증 오류 등으로 실패하면 앞서 생성한 로컬 커밋·태그가 남을 수 있으므로 수동으로 정리한 뒤 인증된 환경에서 다시 실행하세요.

</details>

---

## 🩺 문제 해결

<details>
<summary><b>인스펙터 패널이 보이지 않음</b></summary>

- 대상 페이지 HTML `<head>`에 스니펫이 있는지, 브라우저에서 `http://127.0.0.1:49152/inspector.js`(또는 `localhost`)가 열리는지 확인합니다.
- 데몬이 실행 중인지 `npx csspicker`·`npx csspicker daemon`·`pnpm daemon` 배너로 확인합니다. 배너가 출력한 실제 포트가 `49152`가 아니면 스니펫 포트도 맞춰야 합니다.
- 대상 앱이 `https://`거나 엄격한 CSP를 쓰면 2.3의 대안(same-origin 프록시·CSP 예외)을 확인합니다.
- 데몬이 꺼져 있다면 페이지는 정상 동작하고 콘솔 기동 안내 1줄만 남습니다. 데몬을 실행한 뒤 페이지를 새로고침하세요.
- 원스텝으로 실행 중이라면 대상 프로젝트에 `vite`가 설치되어 있는지, `npx csspicker`가 `already initialized` 또는 `CSSPicker ready` 안내까지 도달했는지 확인합니다.

</details>

<details>
<summary><b>승인 없이 중단되거나 환경 조건으로 중단됨</b></summary>

- 대화형 TTY에서 `n`을 입력하면 `Cancelled. No files were changed.`와 함께 파일 변경 0건으로 Exit 1 종료합니다.
- 비대화형(CI 등)에서 `--yes` 없이 실행하면 `Refusing to modify files without approval in non-interactive mode. Re-run with --yes or --dry-run.`를 출력하고 중단합니다.
- `--dry-run`은 `[csspicker] dry-run: no files changed.`만 출력하고 파일·서버 상태를 변경하지 않습니다.
- `[csspicker] Environment check failed:`가 출력되면 dev URL 호스트(`localhost`/`127.0.0.1`/`[::1]`), `NODE_ENV !== production`, Vite serve 대상 조건을 확인하세요. 강제 우회 플래그는 없으며, 환경 조건 검사는 dev 실행 경로에만 적용됩니다.

</details>

<details>
<summary><b>모든 포트가 사용 중</b></summary>

데몬은 `49152~49161`가 모두 점유되면 `all ports 49152-49161 on 127.0.0.1 are in use` 오류로 종료합니다. 점유 프로세스를 정리하거나 `CSSPICKER_PORT`로 다른 포트를 지정하세요. 범위 밖 포트를 지정하면 해당 포트 하나만 시도합니다.

</details>

<details>
<summary><b>MCP에서 <code>daemon-not-running</code></b></summary>

데몬이 실행 중인지, `~/.csspicker/runtime.json`이 존재하고 PID가 살아 있는지 확인합니다. 런타임 파일이 없거나 손상·스키마 불일치·stale PID면 같은 오류가 반환됩니다. 먼저 `npx csspicker` 또는 `npx csspicker daemon`으로 데몬을 실행하세요(로컬 체크아웃에서는 `pnpm daemon`).

</details>

<details>
<summary><b><code>localhost</code>·<code>127.0.0.1</code>·<code>[::1]</code>이 아닌 도메인에서 동작하지 않음</b></summary>

스크립트 모드의 부트스트랩·API·WS는 `localhost`, `127.0.0.1`, `[::1]`의 로컬 HTTP Origin만 허용합니다. `https://`나 외부 도메인, LAN IP(`192.168.x.x` 등), 커스텀 호스트에서는 동작하지 않습니다(비루프백 요청은 `403`). 로컬 개발 서버를 허용된 루프백 Origin으로 띄우세요.

</details>

<details>
<summary><b><code>node_modules</code> 보호 영역이 <code>skipped</code>됨</b></summary>

역매핑된 소스가 실제 `node_modules` 안이거나 프로젝트 루트 밖이면 데몬은 `protected-area` 경고를 남기고 해당 변경을 건너뜁니다. 라이브러리 내부를 직접 수정하지 말고, 그 컴포넌트를 감싼 사용자 코드나 프로젝트 루트 바인딩을 조정하세요.

</details>

<details>
<summary><b>페어링 코드가 보이지 않음 (비TTY)</b></summary>

비TTY 실행에서는 1회용 코드를 출력하지 않고 스니펫과 `npx csspicker daemon pair` 안내만 stderr에 남깁니다. 대화형 TTY에서 `npx csspicker daemon`을 실행하거나 `npx csspicker daemon pair`(로컬 체크아웃: `pnpm --filter @csspicker/daemon pair`)로 페어링 URL을 발급받으세요. 스크립트 모드는 페어링 코드가 필요하지 않습니다.

</details>

<details>
<summary><b>이미 데몬이 실행 중임</b></summary>

`runtime.json`의 PID가 살아 있고 `/health`가 응답하면 새 데몬은 `csspicker daemon is already running (pid <pid>, port <port>)` 오류와 함께 실행 중 포트 기준 스니펫 안내를 출력하고 종료합니다. 실행 중인 데몬을 재사용하거나, 종료한 뒤 다시 실행하세요.

</details>

<details>
<summary><b><code>uninstall</code> 후 변경 사항이 없음</b></summary>

`csspicker:init` 마커 블록·HTML 스니펫이 없으면 `Nothing to remove` 안내만 출력하고 파일을 변경하지 않습니다. `uninstall`은 데몬·`~/.csspicker` 런타임 파일·페어링 토큰을 정리하지 않으며, 데몬 중지는 2.4의 방법을 따릅니다.

</details>

<details>
<summary><b>대상 프로젝트를 찾지 못하거나 패치할 수 없음</b></summary>

`npx csspicker`는 경로를 생략하면 현재 디렉터리를 대상으로 하며, 자동 패치를 위해서는 대상 디렉터리에 `vite.config.*`(`vite.config.ts`·`.js`·`.mts`·`.mjs`)가 있어야 합니다. 디렉터리 부재·`vite.config.*` 미존재·지원하지 않는 설정 형식은 파일 수정 0건·안내 출력·Exit 1이며, 알 수 없는 옵션·잘못된 인자는 Exit 2입니다. 필요하면 `npx csspicker init --mode html` 또는 2.2의 수동 삽입을 사용하세요.

</details>

<details>
<summary><b>Windows에서 정적 단일 HTML의 프로젝트 루트가 미확정</b></summary>

Windows 네이티브는 다른 프로세스의 cwd를 조회할 수 없어 `node_modules` 없이 뜨는 정적 서버의 프로젝트 루트를 자동 해석하지 못합니다. 패널의 프로젝트 폴더 후보 고정, `POST /project-roots/bind`, 또는 `npx csspicker <프로젝트-경로>` 실행(자동 고정)으로 해결할 수 있습니다. 상세 내용은 `e2e/README.md`를 참조하세요.

</details>

<details>
<summary><b>릴리스가 중단됨</b></summary>

`pnpm release`는 실패한 단계에서 즉시 종료하며 자동 롤백·`git push`를 수행하지 않습니다. dirty worktree·detached HEAD·기존 태그·잘못된 버전 인자는 전제 검사에서 거부됩니다. `npm publish` 단계가 인증 오류로 실패하면 앞서 생성된 로컬 커밋·태그가 남으므로 수동으로 정리하고 npm 로그인 후 다시 실행하세요.

</details>

---

## 🔐 보안

- **루프백 신뢰 모델**: 데몬은 `127.0.0.1`에만 바인딩되며 외부 인터페이스에 노출되지 않습니다. 로컬 개발 머신의 루프백 Origin(`localhost`/`127.0.0.1`/`[::1]` 임의 포트)은 개발 도구를 신뢰하는 경계로 간주합니다. 같은 머신의 다른 로컬 앱도 단기 토큰을 요청할 수 있으므로, 신뢰할 수 없는 웹 페이지나 앱이 함께 실행되는 환경에서는 데몬을 꺼 두세요.
- **DNS rebinding 방어**: `Host` 헤더는 루프백 이름 3종(`127.0.0.1`·`localhost`·`[::1]`) + 정확한 데몬 포트만 허용합니다. 그 외 Host·포트 불일치·포트 생략은 `403`이며, 토큰이 없거나 틀리면 `401`입니다. 리슨은 `127.0.0.1` 고정입니다.
- **부트스트랩 토큰**: `POST /auth/bootstrap`은 루프백 웹 Origin 요청에만 15분 TTL·해당 Origin 귀속(`originKey`) 단기 토큰을 발급하며, 브라우저는 이를 클로저 메모리에만 보관하고 만료 시 자동 재발급합니다. 마스터 페어링 토큰은 HTML·JS·응답 바디·콘솔·`window`·스토리지·기동 배너·로그에 노출되지 않습니다. 비루프백 Origin·`Referer`·외부 `cross-site` 요청은 `403`입니다.
- **same-origin 프록시**: CLI 래퍼의 `/__csspicker/*` 프록시는 서버 측에서 토큰을 자동 첨부합니다. `Host`가 루프백 이름(`127.0.0.1`·`localhost`·`[::1]`)이 아니면 `403`으로 거부합니다. `Origin`·`Referer`가 루프백이 아니면 `403`으로 거부하지만, 두 헤더가 모두 없는 요청은 외부 `cross-site` 표시가 없는 한 통과시킵니다. 브라우저가 아닌 프로그램은 헤더를 생략하거나 위조할 수 있으므로, 래퍼 실행 중에는 dev 서버를 LAN에 공개하지 마세요(`--host` 등).
- **페어링 토큰**: 로그·stdout·커밋·MCP 클라이언트 설정에 평문으로 남기지 않습니다. TTY에서도 토큰 원문은 출력하지 않으며, 선택적 60초 1회용 페어링 코드 URL만 스니펫 뒤 보조 위치에 1회 출력합니다.
- **파일 권한**: `~/.csspicker/`는 `0700`, `runtime.json`·`pairing-token`·`llm-config.json`·`unparsed-requests.json`은 `0600`으로 생성됩니다. `pairing-token`에는 토큰이, `llm-config.json`에는 등록한 LLM API 키가 암호화되지 않은 채 들어 있으므로 내용을 출력·공유하지 마세요. `unparsed-requests.json`(실패한 문장 모으기를 켰을 때만 생성)도 암호화되지 않으며, 이 컴퓨터의 다른 루프백 페이지에서 실행되는 스크립트가 데몬에 인증해 읽는 것까지 막지는 못합니다.
- **외부 전송(AI 미리보기)**: API 키를 등록한 경우에만 데몬이 사용 중인 회사로 요청을 보냅니다. 화면 텍스트·URL·속성값·소스 경로는 보내지 않습니다(5.6). 키는 HTTP 응답·로그·패널에 나타나지 않습니다.
- **AI 미리보기 비용 남용 위험**: 키를 등록해 두면 작업 중인 페이지뿐 아니라 **다른 루프백 페이지의 스크립트도 등록된 키로 AI 미리보기를 호출해 비용을 쓸 수 있습니다**. CLI 래퍼 프록시는 루프백 페이지에서 온 근거(`Origin` 등)가 없는 호출을 `403`으로 거부하지만, 같은 PC의 프로그램이나 dev 서버를 LAN에 공개한 경우의 LAN 기기는 헤더를 위조할 수 있어 완전히 막지는 못합니다. 데몬은 분당 20회·동시 2건까지만 호출합니다. 위험을 줄이려면 쓰지 않을 때 `llm clear`로 키를 삭제하고, 회사 콘솔에서 사용 한도를 설정하세요.
- **원복 범위**: `npx csspicker uninstall`은 `csspicker:init` 마커 블록·HTML 스니펫만 제거하며 데몬·`~/.csspicker` 런타임 파일·페어링 토큰·LLM API 키·모은 문장(`unparsed-requests.json`)을 정리하지 않습니다. 키는 `llm clear`로, 모은 문장은 패널의 `전체 삭제`로 삭제하세요.
- `GET /inspector.js`·`POST /auth/bootstrap`은 공개 경로이지만 루프백 웹 Origin 요청으로 제한되며, CORS도 루프백 웹 Origin에 한해 허용됩니다.

---

## 📄 라이선스·고지

이 저장소에는 `LICENSE` 파일이 없어 **라이선스 미정**입니다. 외부 오픈소스 의존성 고지는 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)를 참조하세요.
