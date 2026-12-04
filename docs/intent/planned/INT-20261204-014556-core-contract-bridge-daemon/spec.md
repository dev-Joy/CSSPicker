# Spec: CSSPicker 코어 — 모노레포·공유 계약 SSOT·Local Bridge 데몬·Source Map·MCP 프록시
- Intent: [INT-20261204-014556](intent.md) | Status: planned | 작성일: 2026-12-04
- Intent updated_at: 2026-12-04T17:56:36+09:00

## 1. 개요
- **원 요구·출처**: CSSPicker(React 16.8~19+ · MUI/AntD/shadcn/ui · Vite/Next dev용 Chrome Extension) 설계를 기존 7개 intent에서 3개(① 코어 / ② Extension UI·편집 / ③ Fixture E2E·`z_skill_csspicker`)로 통합 재작성하고, `z_skill_domirror`를 `z_skill_csspicker`로 대체하며 domirror 실패 지점(E-3 `before.authored === null`, E-10 `node_modules` 보호 영역)을 보완한다. 본 문서는 그중 ① 코어를 명세한다. (출처: 대화 요청 — 사용자 지시, 이관 원본: 커밋 `4495a75` 스냅샷, [INT-20261204-014556](intent.md))
- **배경 및 문제**:
  - CSS 파일 위치(`source.file:line`) 중심의 `z_skill_domirror`는 React UI 라이브러리·CSS-in-JS 환경에서 E-10(`warning(code: protected-area)`) 또는 E-3(`before.authored === null`)으로 귀결되어 대부분 `skipped`된다.
  - React 19에서 `fiber._debugSource`가 제거되고 `fiber._debugStack`으로 대체되었고, MUI v5/v6(unlayered Emotion)에 `@layer` override를 쓰면 Cascade Layers 스펙상 적용되지 않는다.
  - 데몬 `cwd` ≠ 대상 앱 루트, 다중 dev 서버(`localhost:3000`/`localhost:5173`), 번들러별 경로 포맷, `pnpm` symlink, WSL 혼합 경로, HMR 라인 드리프트, 모노레포 동명 파일(`Button.tsx`)로 오수정·오수신 위험이 있다.
  - 공유 계약이 intent별 버전 슬롯(`v1.1`~`v1.4`)으로 쪼개지고 `000207/spec.md §6` 마스터를 6개 intent가 순환 참조해 드리프트가 발생했다.
- **목표**: `packages/shared`(`zod`)를 **단일 스키마 버전**의 유일한 공유 계약 SSOT로 두고(본 문서 §6이 그 명세), Extension 코어 계층(Fiber 소스 위치·스타일 시스템 감지·코드 지문·연결 계층) + Local Bridge 데몬(보안·큐·Source Map·경로 3단 확정·앵커·격리) + MCP `stdio` 프록시를 구축해 **컴포넌트(Fiber 소유 컴포넌트 `file:line:column`) 중심 반영**의 입력 데이터를 제공한다.
- **②·③과의 관계**: ② `INT-20261204-014557`(Extension UI·편집·프리뷰·3D)과 ③ `INT-20261204-014558`(Fixture E2E·`z_skill_csspicker`)은 본 §6 앵커(§6.1~§6.8)를 **참조만** 하며 타입 재정의·버전 슬롯 신설을 하지 않는다.
- **인계 요약**: 본 `spec.md`·`plan.md`로 Spec/Plan Gate를 개방한다(②③보다 선행 — 계약 SSOT). 구현은 사용자 명시 지시 후 `plan.md` Step 1(T-02)부터 착수한다. 원문 스키마는 `git show 4495a75:docs/intent/planned/INT-20261204-000207-csspicker-initial-architecture/spec.md` `§6.4`를 단일 버전으로 병합해 §6.1에 재수록했다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope (① 소유)
1. **모노레포·도구 스택 (T-02)**: `pnpm workspace + TypeScript` 루트(`pnpm-workspace.yaml` 패턴 `packages/*`·`apps/*`, `examples/*` 제외), 루트 `package.json`(`lint`/`typecheck`/`test`/`build` 스크립트, `oxlint`·`typescript`·`vitest` devDependencies), 4개 패키지 골격, `THIRD_PARTY_NOTICES.md`. 확정 도구 스택: `WXT`, `@jridgewell/trace-mapping`, `@modelcontextprotocol/sdk` `stdio`, `zod` in `packages/shared`, `React + Tailwind + 순수 CSS 3D`, `Playwright --load-extension`(E2E 하네스 구축 자체는 ③).
2. **공유 계약 SSOT (T-03)**: `packages/shared`(`@csspicker/shared`) `src/schemas/` 단일 버전 `zod` 스키마 전체(§6.1), 정규화 유틸(`normalizeOriginKey`, `file:line:column` 포맷터, `realpath` E-10 판정 — §6.2), 큐 상태 머신(§6.3), 브리지 HTTP/WS·MCP 페이로드 스키마(§6.4·§6.5).
3. **Local Bridge 데몬 (T-04~T-06)**: `packages/daemon`(`@csspicker/daemon`) — `127.0.0.1` 바인딩·포트 자동 할당·`~/.csspicker/runtime.json`·`Host`/`Origin`/`X-CSSPicker-Token` 보안·`GET /pair`·HTTP/WS 엔드포인트·큐 스토어·멀티탭 태그, Source Map 역매핑기, 경로 정규화기, Origin↔`projectRoot` 3단 확정, 코드 앵커 `confidence` 판정, `workspaceRoot` 격리 필터.
4. **MCP 프록시 (T-07)**: `packages/mcp-server`(`@csspicker/mcp-server`) — `list_pending_changes`·`mark_changes_applied`·`get_screenshot`(선택)·`release_changes`(2026-12-04 사용자 승인 추가), `runtime.json` 자동 디스커버리, `ECONNREFUSED` 진단.
5. **Extension 코어 계층 (T-08)**: `packages/extension` — `wxt.config.ts`(`world: 'MAIN'`, `all_frames: true`), `entrypoints/main-world.content.ts`(Fiber 탐지·스타일 시스템 감지·코드 지문 수집), `entrypoints/content.ts`(ISOLATED nonce 중계), `entrypoints/background.ts`(단발 HTTP 라우팅·`captureVisibleTab` 라우팅·탭 종료 이벤트), SidePanel/Offscreen WS 클라이언트(지수 백오프·재동기화)·1회 페어링 모듈 + React 16.8~19+·스타일 시스템 **단위 테스트용 합성 Fixture**.
6. **코어 Vertical Slice 통합 검증 (T-09)**.

### Out-of-scope (범위 밖 · 전제)
- **② 소유(재정의 금지)**: SidePanel 화면(Pick·Breadcrumb·`scope` 선택·편집 패널·Diff/단위 선택기·Raw CSS·메모·배치 큐·배지·재페어링 배너 렌더링), 단일 Unlayered `<style id="__csspicker_preview__">` `Map<changeId, …>` 프리뷰 엔진과 A1 유령 프리뷰 해제 UX, A2 `viewportWidth`/`colorScheme`/`pseudoState` 수집·`:hover` 고정(`stylesheet-clone`/`chrome-debugger`), A3 Portal 체인, A4 `:root` CSS 변수·`matchedToken` 수집, A6 배치 편집 UX, `instanceCount` 집계, 3D 레이어 뷰(스냅샷 수집·렌더·캡처 시퀀스), 2D 하이라이트·Shadow DOM Overlay, 프리뷰/3D 내부 메시지(`PREVIEW_*`, `SET_HOVER_PIN`, `CAPTURE_3D_SNAPSHOT` 등).
- **③ 소유(재정의 금지)**: `examples/` 실앱 Fixture 4종(`vite-react18-mui-v5`, `vite-react19-shadcn-tw4`, `next15-react19-antd5`, `monorepo-pnpm-app`), `Playwright --load-extension` E2E 하네스(`pnpm test:e2e:core`, `pnpm test:e2e`), macOS·Windows(네이티브/WSL) 실환경 크로스 검증, `z_skill_csspicker/SKILL.md`·`mcp-servers.json` `csspicker` 엔트리·`z_skill_domirror` 대체·폐기, `update.sh` 배포.
- **제품 범위 밖**: 프로덕션 난독화 번들(Source Map 비활성) 역추적, 원격 서버(로컬 소스 없음) 자동 매핑, Non-React 프레임워크(Vue/Svelte/Angular), 크로스-오리진 sandboxed iframe, Chrome Web Store 배포 자동화, Vite/Next dev 플러그인(`data-cp-src` 주입 — 후속 분리).
- **전제**: 로컬 소스가 있는 Vite/Next dev(Source Map 활성) 환경.

## 3. 영향 시스템 · 모듈 · 데이터
### 3.1 저장소 현황 및 실존 참조 (`경로:라인` ±0 확인)
- **현황**: `/Users/dev-juhee/dev-Joy/CSSPicker`에는 루트 설정 파일과 `docs/intent/`만 존재하며 `package.json`, `pnpm-workspace.yaml`, `packages/`, `examples/`, `e2e/`, `THIRD_PARTY_NOTICES.md`, `~/.csspicker/runtime.json`은 모두 미존재(신규 작성 대상).
- `AGENTS.md:9-12` — `pnpm lint`→`oxlint`, `pnpm typecheck`→`pnpm -r typecheck`, `pnpm test`→`pnpm -r test`, `pnpm build`→`pnpm -r build`.
- `AGENTS.md:14` — `strict: true`·`erasableSyntaxOnly: true`·`verbatimModuleSyntax: true` 기준 타입 검사. `AGENTS.md:15` — `react`,`typescript`,`oxc` 플러그인. `AGENTS.md:16` — 루트 `package.json` devDependencies에 `oxlint` 추가.
- `AGENTS.md:20-21` — UTF-8(No BOM)·순수 LF, `.gitattributes`·`.editorconfig` 준수. `AGENTS.md:26` — `THIRD_PARTY_NOTICES.md` 라이선스 고지. `AGENTS.md:27` — Spec/Plan Gate.
- `tsconfig.base.json:3` `"target": "es2023"`, `:5` `"verbatimModuleSyntax": true`, `:7` `"strict": true`, `:10` `"erasableSyntaxOnly": true` → TS `enum`·`namespace`·파라미터 프로퍼티 금지(`zod` `z.enum`·리터럴 유니온 사용), `import type` 분리 필수.
- `.oxlintrc.json:3` `"plugins": ["react", "typescript", "oxc"]`; `:5-6` `react/rules-of-hooks: error`, `react/only-export-components` warn; `:8-16` ignorePatterns(`.wxt/**`, `.output/**`, `examples/**` 포함).
- `.editorconfig:4-9` `charset = utf-8`, `end_of_line = lf`, `indent_size = 2`; `.gitattributes:2` `* text=auto eol=lf`; `.gitignore:16-17` `.wxt`, `.output`; `VERSION:1` `0.1.0`; `CHANGELOG.md:5` `## [0.1.0] - 2026-12-04`.
- `/Users/dev-juhee/dev-Joy/zAgentSet/src/mcp/mcp-servers.json:2` 하네스 중립 스키마(command/args/env 또는 url); `:3-40` `mcpServers` = `codegraph`(:4), `aside`(:11), `mariadb`(:17), `stitch`(:25), `playwright`(:33), 항목 형태 `{command, args}`; `domirror`·`csspicker` 미등록(엔트리 추가는 ③ 소관, 본 문서는 MCP 서버 실행 계약만 제공).
- `/Users/dev-juhee/dev-Joy/zAgentSet/src/roles/zAgent-code-implementer.md:14-16` Spec/Plan Gate·KISS/YAGNI; `:18-19` 포맷·줄바꿈 보존(CSS 전용 규칙 없음).
- `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_domirror/SKILL.md:19` 기존 PendingChange 필드(`id`, `source{file,line,column,inherited,protected?}`, `selectorHint`, `property`, `before{authored: string|null, computed}`, `after`, `createdAt`, `instanceCount?`, `status`, `warning?`); `:22` E-10 `warning`(`code: protected-area`)→`skipped`; `:45` `source.file:line` 일치 조건; `:47` `before.authored` `null`(E-3)/`source.inherited` `true`(E-4)→`skipped(판단 필요)`; `:57-58` E-3·E-4; `:64` E-10. → 본 계약은 `source.file:line`/`selectorHint` 대신 `reactTarget.location`(`file:line:column`)·`styleContext.recommendedEdit`·`verification`을 제공해 E-3·E-10 구조 한계를 보완한다.
- 이관 출처(섹션 앵커): `git show 4495a75:docs/intent/planned/INT-20261204-000207-csspicker-initial-architecture/spec.md` §3.1·§4·§6·§7·§8, `…/INT-20261204-001332-source-path-resolution-and-anchor-verification/spec.md` §4·§6·§7, `…/INT-20261204-003704-runtime-edge-cases-and-bridge-security/spec.md`(A5), `…/INT-20261204-011547-mv3-connection-resilience-and-daemon-discovery/intent.md`.

### 3.2 신규 구축 대상 (계획 SSOT)
| 경로 | 패키지 | 주요 모듈(예정) |
| :--- | :--- | :--- |
| 루트 | — | `pnpm-workspace.yaml`, `package.json`, `THIRD_PARTY_NOTICES.md`, 패키지별 `tsconfig.json`(`tsconfig.base.json` 확장) |
| `packages/shared/` | `@csspicker/shared` | `src/schemas/`(§6.1·§6.4·§6.5 `zod`), `src/normalize/`(`normalizeOriginKey`, `formatSourceLocation`, `isProtectedArea`), `src/queue/`(상태 전이 테이블 §6.3) |
| `packages/daemon/` | `@csspicker/daemon` | `server`(HTTP/WS), `security`(Host/Origin/Token 미들웨어), `runtime-file`(`runtime.json`), `pair-page`, `change-store`·`ws-hub`, `sourcemap-resolver`, `bundler-path-normalizer`·`wsl-path-bridge`, `project-root-resolver`(OS 어댑터), `code-anchor-verifier`, `workspace-isolation-filter` |
| `packages/mcp-server/` | `@csspicker/mcp-server` | `stdio` 서버, `runtime-discovery`, 데몬 HTTP 클라이언트 |
| `packages/extension/` | `@csspicker/extension` (WXT) | `wxt.config.ts`, `entrypoints/main-world.content.ts`, `entrypoints/content.ts`, `entrypoints/background.ts`, `entrypoints/sidepanel/`(① 연결 모듈만 — 화면은 ②), `lib/bridge/`(메시지 envelope·nonce), `lib/daemon-client/`(HTTP·WS·백오프·재동기화·페어링 저장) |
| `~/.csspicker/` | 런타임 | `runtime.json`(`{ pid, port, token }`, `0600`), `project-roots.json`(수동 바인딩 영속, `0600` — 초안) |

## 4. 기능 요구사항 (FR-n)
- **FR-01 (모노레포·도구 스택)**: 루트에 `pnpm-workspace.yaml`(`packages/*`, `apps/*`; `examples/*` 제외)과 `package.json`(`lint`=`oxlint`, `typecheck`=`pnpm -r typecheck`, `test`=`pnpm -r test`, `build`=`pnpm -r build`, devDependencies `oxlint`·`typescript`·`vitest`)을 두고 4개 패키지를 구성한다. 각 패키지 `tsconfig.json`은 `tsconfig.base.json`을 확장한다. 신규 외부 오픈소스(`zod`, `wxt`, `@jridgewell/trace-mapping`, `@modelcontextprotocol/sdk`, `react`, `tailwindcss` 등)는 `THIRD_PARTY_NOTICES.md`에 고지한다.
- **FR-02 (`packages/shared` 단일 버전 공유 계약)**: §6.1의 모든 스키마를 `zod`로 단일 정의하고 TS 타입은 `z.infer`로만 파생한다. 버전 슬롯(`v1.1`~`v1.4`)·확장 슬롯 주석·intent별 서브 스키마 파일을 두지 않는다. §6.2 유틸 3종과 §6.3 전이 테이블(`canTransition(from, to)`)을 export한다. ②③ 소비 패키지는 `@csspicker/shared`에서 `import type`/스키마만 가져온다.
- **FR-03 (Extension WXT 구조·통신 경로)**: `wxt.config.ts`로만 MV3 매니페스트를 생성하고(수동 `manifest.json`·인라인 `<script>` 주입 금지) §6.7 권한·엔트리를 선언한다. 통신은 `MAIN world → ISOLATED world (postMessage nonce 검증) → Service Worker / SidePanel → 127.0.0.1 로컬 데몬`만 허용하며 MAIN world의 데몬 직접 `fetch`/`WebSocket`을 금지한다(§6.4.1).
- **FR-04 (Fiber 소스 위치 탐지·사용자 코드 스냅)**: `main-world.content.ts`는 클릭 DOM에서 상향 탐색으로 React 16.x `__reactInternalInstance$`, React 17~19 `__reactFiber$` 키를 찾고, 소스 위치를 React 16~18 `fiber._debugSource`(`source: 'debugSource'`) → React 19+ `fiber._debugStack` 스택 프레임(V8 포맷 + `/@fs/`, `/_next/static/`, `webpack-internal://` 멀티 패턴 파싱, 데몬 역매핑 후 `source: 'debugStack+sourcemap'`) → RSC `fiber._debugInfo`(`source: 'debugInfo'`) 순으로 산출한다. `fiber._debugOwner`·`return` 상향 순회로 `node_modules` 라이브러리가 아닌 최초 사용자 컴포넌트에 스냅해 `reactTarget.location`(`file:line:column`)·`componentChain`(leaf → user → ancestor)·`slotSelector`를 기록한다. 미탐지 시 E-01, 역매핑 실패 시 E-02.
- **FR-05 (스타일 시스템 감지·`recommendedEdit`)**: `document.styleSheets`의 `CSSLayerStatementRule`/`CSSLayerBlockRule`와 DOM 클래스/속성 시그니처로 `styleContext`(`detectedSystem`, `cssLayers`, `hasUnlayeredConflict`, `recommendedEdit`)를 산출한다. 자기 `<style id="__csspicker_preview__">`·Shadow DOM Overlay는 제외하고, CORS `SecurityError`는 try/catch로 격리한다. 분기: Tailwind/shadcn → `'jsx-classname'`, unlayered MUI → `'mui-sx-or-slotprops'`(`'css-layer-override'` 금지), `@layer` 활성 라이브러리 → `'css-layer-override'`, CSS Modules → `'css-module-file'`, Plain CSS → `'plain-css-file'`, 판정 불가 → `'manual-review'`. 감지 대상: MUI(v5/v6 unlayered, v6.4+/v7 `enableCssLayer`), Ant Design v5(`@ant-design/cssinjs`·`StyleProvider layer`), shadcn/ui(Tailwind v3/v4), Mantine, Chakra, Styled-Components, CSS Modules, Plain CSS.
- **FR-06 (코드 지문 수집)**: 클릭 시점 `CodeFingerprint`(`ownerComponentName`, `jsxTagHint`, 런타임 해시 제외 정적 클래스 최대 5개 `staticClassTokens`, 공백 정규화 최대 40자 `textSnippet` — `<input type="password">`·입력값 제외)를 `reactTarget.fingerprint`에 담는다.
- **FR-07 (Extension 연결 계층·페어링)**: 장수명 WS(`/ws`) 호스트는 SidePanel 페이지(또는 Offscreen Document)이며 Background Service Worker에 장수명 WS를 두지 않는다. 단절·SidePanel 재오픈 시 지수 백오프 재연결(§6.4.6) 후 `GET /changes/pending`(`includeClaimed=true`) 재동기화로 종결 항목을 복구해 ②에 `sync:resolved` 콜백을 제공한다. 1회 페어링(토큰 붙여넣기 또는 `http://127.0.0.1:<port>/pair` 원클릭 복사)으로 토큰·포트를 `chrome.storage.local`에 저장하고, `401` 수신 시 `pairing: 'required'` 상태를 노출한다(배너 렌더링은 ②). `background.ts`는 단발 HTTP 라우팅(토큰 첨부)·`captureVisibleTab` 라우팅·`chrome.tabs.onRemoved` 시 `tab:removed` 내부 이벤트 발행 및 ① 소유 탭 상태(세션 nonce) 정리를 수행한다.
- **FR-08 (데몬 바인딩·포트·`runtime.json`·보안)**: 데몬은 `127.0.0.1`에만 바인딩(`localhost`·`0.0.0.0` 금지)하고 시작 포트 `CSSPICKER_PORT`(기본 `19520`)부터 순차 시도해 `EADDRINUSE` 충돌 시 다음 포트로 자동 할당하되, 시작 포트가 `19520~19529` 창 안이면 시작 포트부터 `19529`까지만 시도하고 창 밖이면 지정 포트 1개만 시도(범위 소진 시 기동 오류)한 뒤 `~/.csspicker/runtime.json` `{ pid, port, token }`을 `0600` 원자 기록한다. 모든 요청에 §6.4.3 1차(`Host`)·2차(Origin + `X-CSSPicker-Token`) 검증을 적용하고, `GET /pair` 페어링 페이지를 제공한다.
- **FR-09 (데몬 HTTP/WS·큐 스토어·멀티탭)**: §6.4.4 엔드포인트와 §6.4.5 WS 이벤트를 구현하고, 큐 스토어는 §6.3 전이 테이블만 허용한다. 모든 `PendingChange`는 `tabId`/`origin`(`normalizeOriginKey`)/`pageUrl` 태그를 보존한다. `claimed`는 타임아웃 또는 명시 해제 시 `pending`으로 복귀한다.
- **FR-10 (Source Map 역매핑)**: `@jridgewell/trace-mapping`으로 Vite(`/@fs/...`, dev server URL)·Next(`/_next/static/...`, `webpack-internal://`) 번들 좌표와 인라인/외부 `.map`을 원본 `file:line:column`으로 역매핑한다. 데몬은 루프백 Origin(`127.0.0.1`/`localhost`/`::1`)의 번들·맵만 조회하며 실패 시 원본 번들 좌표를 `rawFile`에 보존하고 `warning(code: 'sourcemap-unresolved')`를 부착한다(크래시 금지).
- **FR-11 (경로 정규화·`projectRoot` 3단 확정·E-10 판정)**: §6.6.1 3단(① 절대경로 `fs.realpathSync()` + 워크스페이스 루트 역산 ② 포트 리스닝 프로세스 `cwd`(macOS·Windows 네이티브 PowerShell/CIM·WSL 필수, Linux `lsof`/`ss` 최소) + `workspaceRoot` 교차 확인 ③ 수동 바인딩)과 §6.6.2 정규화 5단계, §6.6.3 WSL 변환을 구현한다. 수동 바인딩이 있으면 최우선 적용한다. 데몬 `process.cwd()`를 대상 루트로 가정·사용하지 않는다. 최종 파일은 `projectRoot` 내부 실존(`fs.existsSync()` + `fs.realpathSync()`)을 검증하고, E-10은 §6.2-3 `realpath` 기준으로 판정해 `componentChain[].isUserCode`를 보정한다.
- **FR-12 (코드 앵커·`workspaceRoot` 격리)**: §6.6.4 `line ± 5`(`[1, totalLines]` 클램핑) 슬라이스로 `confidence`(`exact`/`anchored`/`ambiguous`)를 판정해 `verification`을 부착하고, `GET /changes/pending?workspaceRoot=`는 §6.6.5 규칙으로 프로젝트 단위 격리 필터를 데몬 쿼리 단계에서 적용한다(타 프로젝트 항목 응답·선점 제외).
- **FR-13 (MCP `stdio` 프록시)**: `@modelcontextprotocol/sdk` `stdio` 서버가 `runtime.json`을 자동 로드해 §6.5 도구 4종(`list_pending_changes`·`mark_changes_applied`·`get_screenshot`(선택)·`release_changes`)을 데몬 HTTP로 프록시하고, `runtime.json` 미존재·`ECONNREFUSED`·`401`을 §6.5-5 구조화 오류로 반환한다. 프로토콜 채널(stdout) 외 로그는 stderr로만 출력하고 토큰은 어디에도 출력하지 않는다.
- **FR-14 (D-06 반영 입력 보장)**: `before.authored === null`이어도 `reactTarget.location`(`source !== 'unresolved'`)과 `styleContext.recommendedEdit`(`!== 'manual-review'`)가 유효하면 데몬·MCP는 해당 항목을 `pending`으로 정상 노출해 소비자(③ `z_skill_csspicker`)가 JSX `className` 또는 `sx`/`slotProps` 편집으로 진행할 수 있게 한다(둘 다 불충분할 때만 `skipped` 권장 — 판정 규칙 §6.1.9).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (보안 경계)**: 데몬 `127.0.0.1` 전용 바인딩, `Host`(DNS rebinding 차단) + Origin + `X-CSSPicker-Token` 이중 검증, CORS 응답 헤더 미발행, ISOLATED 브리지 `__CSSPICKER_MSG__` 네임스페이스 + 세션 `nonce` + `event.source === window` + `event.origin` 검증, MAIN world 데몬 직접 호출 금지. 2순위 포트 조회는 로컬 dev 포트(`127.0.0.1`/`localhost`/`::1`, 정수 `1..65535`) 읽기 전용 조회만 수행하고 `execFile`/`spawn`(인자 배열, `shell: false`) + 고정 타임아웃 2,000ms를 사용한다(문자열 보간 `exec` 금지).
- **NFR-02 (비밀 보호)**: `~/.csspicker/runtime.json`은 `0600`(디렉터리 `0700`), `token`은 로그·표준출력·커밋·`mcp-servers.json`에 평문 노출 금지. 예외: 데몬 기동 시 stdout이 TTY일 때만 1회 페어링 안내(토큰·`/pair` URL)를 출력하며 파일 로그에는 기록하지 않는다. MCP 프록시는 토큰을 어떤 채널에도 출력하지 않는다.
- **NFR-03 (`cwd` 배제 불변 계약)**: 데몬 경로 해석 모듈은 `process.cwd()`를 호출·참조하지 않으며 정적 검사(`process.cwd` 매치 0건)와 무관 디렉터리 실행 테스트로 입증한다.
- **NFR-04 (안정성)**: OS 조회 도구 실패·`EACCES`·타임아웃(2,000ms), Source Map 조회 실패, 손상 파일 등 모든 외부 실패는 `null`/`unresolved`/`warning`으로 강등하고 데몬 프로세스는 크래시하지 않는다.
- **NFR-05 (성능)**: 포트 `cwd` 조회 결과는 `normalizeOriginKey` 키 단위 TTL 10초 캐시(수동 바인딩 갱신 시 무효화), Source Map은 URL 단위 캐시, 앵커 검증은 `line ± 5` 슬라이스 중심(파일 5MB 초과 시 `ambiguous` + `reason: 'file-too-large'`로 안전 스킵). Source Map 역매핑은 비동기로 수행해 Extension 프리뷰(②)를 블로킹하지 않는다.
- **NFR-06 (제로 설정)**: 대상 Vite/Next 프로젝트의 `vite.config.*`/`next.config.*` 수정 없이 Extension 로드 + 데몬 실행만으로 동작한다.
- **NFR-07 (런타임·도구 호환)**: macOS(zsh), `node v22.22.0`, `pnpm 10.26.1`, `tsconfig.base.json`(`target: es2023`, `strict`/`erasableSyntaxOnly`/`verbatimModuleSyntax`), `oxlint`(`react`/`typescript`/`oxc`), `vitest`에서 `pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build` Exit 0. 전역 `tsc` 부재를 전제로 로컬 devDependencies를 사용한다. 데몬 경로 로직은 macOS + Windows(네이티브·WSL) 필수, Linux 최소 지원.
- **NFR-08 (인코딩·고지)**: 모든 텍스트 파일 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행·2-space(`.editorconfig:4-9`). 신규 외부 오픈소스는 `THIRD_PARTY_NOTICES.md` 고지(`AGENTS.md:26`).

## 6. 인터페이스 · 데이터 스키마
> **SSOT 선언**: 본 §6은 CSSPicker 공유 계약의 **유일한 명세**이며 `packages/shared`(`zod`)가 그 구현이다. 스키마 버전은 **단일 버전 1개**만 존재하고 `v1.1`~`v1.4` 슬롯은 폐지되었다. ② `INT-20261204-014557`·③ `INT-20261204-014558`은 아래 앵커 번호(§6.1~§6.8)로 참조만 하며 재정의하지 않는다. 표기: **[확정]** = intent·이관 원본 확정 계약, **[초안]** = 본 spec이 구현 기본값으로 제시하는 세부(구현 중 조정 가능하되 변경 시 본 §6을 먼저 갱신).

### 6.1 PendingChange 및 공유 스키마 (`packages/shared/src/schemas/`) — [확정: 필드 집합 / 초안: 표기된 세부]
#### 6.1.1 열거형 · `SourceLocation`
```typescript
import { z } from 'zod';

export const ChangeStatusSchema = z.enum(['draft', 'pending', 'claimed', 'applied', 'skipped']);
export const ChangeScopeSchema = z.enum(['instance', 'component', 'slot']);
export const FiberKeySchema = z.enum(['__reactFiber$', '__reactInternalInstance$', 'unknown']);
export const SourceResolutionSchema = z.enum(['debugSource', 'debugStack+sourcemap', 'debugInfo', 'unresolved']);

export const SourceLocationSchema = z.object({
  file: z.string(),                  // 프로젝트 기준 정규화 경로 (표기: file:line:column)
  line: z.number().int().min(1),     // 1-based
  column: z.number().int().min(1),   // 1-based (미상 시 1)
  source: SourceResolutionSchema,
  rawFile: z.string().optional(),    // 정규화 이전 원시 번들 경로/URL 보존
});
```
#### 6.1.2 `ComponentNode` · `CodeFingerprint` · `ReactTarget`
```typescript
export const ComponentNodeSchema = z.object({
  name: z.string(),
  location: SourceLocationSchema.optional(),
  isUserCode: z.boolean(),           // Extension 휴리스틱 → 데몬 realpath(§6.2-3)로 최종 보정
});

export const CodeFingerprintSchema = z.object({
  ownerComponentName: z.string().optional(),
  jsxTagHint: z.string().optional(),
  staticClassTokens: z.array(z.string()).max(5),   // 런타임 해시 제외 정적 클래스 최대 5개
  textSnippet: z.string().max(40).optional(),      // 최대 40자, password/입력값 제외
});

export const ReactTargetSchema = z.object({
  reactVersion: z.string().optional(),
  fiberKey: FiberKeySchema,
  location: SourceLocationSchema,                  // 사용자 코드로 스냅된 file:line:column
  componentChain: z.array(ComponentNodeSchema),    // leaf -> user component -> ancestor
  slotSelector: z.string(),                        // 컴포넌트 내부 대상 슬롯/요소 CSS 셀렉터 (3D 공유)
  scope: ChangeScopeSchema,
  fingerprint: CodeFingerprintSchema.optional(),
});
```
#### 6.1.3 `StyleContext` (A2·A4 필드 통합)
```typescript
export const DetectedStyleSystemSchema = z.enum([
  'tailwind-v3', 'tailwind-v4', 'shadcn-ui', 'mui-unlayered', 'mui-layered',
  'antd-v5', 'antd-v5-layered', 'mantine', 'chakra', 'styled-components',
  'css-modules', 'plain-css', 'unknown',
]);
export const RecommendedEditStrategySchema = z.enum([
  'jsx-classname', 'mui-sx-or-slotprops', 'css-layer-override',
  'css-module-file', 'plain-css-file', 'manual-review',
]);
export const ColorSchemeSchema = z.enum(['light', 'dark']);
export const PseudoStateSchema = z.enum(['default', 'hover', 'focus', 'active']);
export const HoverPinModeSchema = z.enum(['stylesheet-clone', 'chrome-debugger']);
export const CssVariableEntrySchema = z.object({
  name: z.string(),                                // 예: "--primary", "--ant-color-primary"
  value: z.string(),
  scope: z.enum(['root', 'dark-root', 'ancestor']),
});

export const StyleContextSchema = z.object({
  detectedSystem: DetectedStyleSystemSchema,
  cssLayers: z.array(z.string()),                  // @layer 순서 (자기 주입 요소 제외)
  hasUnlayeredConflict: z.boolean(),
  recommendedEdit: RecommendedEditStrategySchema,  // mui-unlayered 이면 css-layer-override 금지
  viewportWidth: z.number().int().min(1).optional(),      // ② 수집
  colorScheme: ColorSchemeSchema.optional(),              // ② 수집
  pseudoState: PseudoStateSchema.optional(),              // ② 수집
  hoverPinMode: HoverPinModeSchema.optional(),            // ② 수집
  cssVariables: z.array(CssVariableEntrySchema).max(64).optional(), // ② 수집
});
```
- `superRefine` 불변식: `detectedSystem === 'mui-unlayered'`이면 `recommendedEdit !== 'css-layer-override'`.
#### 6.1.4 `CssDeclarationDiff` (A4·에디터 Diff 통합)
```typescript
export const CssValueUnitSchema = z.enum(['px', 'rem', '%', 'auto']);  // [초안] 단위 선택 메타
export const CssDeclarationDiffSchema = z.object({
  property: z.string(),
  before: z.string().nullable(),        // 기존 authored 값 또는 null(computed만 존재 — domirror E-3 상황), 수집 주체 §6.8
  beforeComputed: z.string(),
  after: z.string(),                    // 단위 포함 최종 값 문자열
  unit: CssValueUnitSchema.optional(),  // [초안] ② 단위 선택기 결과 메타
  matchedToken: z.string().optional(),  // 예: "var(--primary)" (② 수집)
  resolvedTokenValue: z.string().optional(),
});
```
- **`before` 수집 주체 [확정: 2026-12-04 사용자 승인]**: `before`(authored 원문 또는 `null`)는 ② Extension MAIN world 수집기(`EDIT_CONTEXT_RESULT.authored`)가 수집한다 — §6.8 소비자 경계 참조.
#### 6.1.5 `SourceAnchorVerification` · `ProjectRootBinding`
```typescript
export const ProjectRootResolutionSourceSchema = z.enum([
  'manual-binding', 'absolute-path-walkup', 'port-process-cwd',
  'wsl-bridge-cwd', 'workspace-root-cross-check', 'unresolved',
]);
export const SourceConfidenceSchema = z.enum(['exact', 'anchored', 'ambiguous']);

export const SourceAnchorVerificationSchema = z.object({
  confidence: SourceConfidenceSchema,
  projectRoot: z.string().optional(),
  rootResolutionSource: ProjectRootResolutionSourceSchema,
  resolvedFile: z.string().optional(),            // realpath 검증 완료 projectRoot 내부 절대경로
  resolvedRelativeFile: z.string().optional(),
  originalLine: z.number().int().min(1),
  originalColumn: z.number().int().min(1),
  resolvedLine: z.number().int().min(1).optional(),
  resolvedColumn: z.number().int().min(1).optional(),
  lineDelta: z.number().int().min(-5).max(5).optional(),
  matchCount: z.number().int().min(0),
  candidateFiles: z.array(z.string()).optional(), // 동명 파일 충돌 시 후보
  reason: z.string().optional(),                  // §6.1.8 reason 코드
});

export const ProjectRootBindingSchema = z.object({
  origin: z.string(),                             // normalizeOriginKey 적용 값
  projectRoot: z.string(),                        // 실존 절대경로
  source: ProjectRootResolutionSourceSchema,
  updatedAt: z.string().datetime(),
});
```
#### 6.1.6 `PendingChange` (단일 버전 통합)
```typescript
export const ChangeWarningSchema = z.object({ code: z.string(), message: z.string() });

export const PendingChangeSchema = z.object({
  id: z.string(),
  clientChangeId: z.string().uuid(),            // Extension(②) 로컬 UUID — POST /changes 요청·응답 짝짓기 키(§6.4.4), 데몬 저장·에코
  createdAt: z.string().datetime(),             // ISO 8601
  origin: z.string(),                           // normalizeOriginKey 적용
  pageUrl: z.string(),
  tabId: z.number().int().optional(),           // 멀티 탭 격리
  status: ChangeStatusSchema,
  skipReason: z.string().optional(),            // status === 'skipped' 시 필수(refine)
  reactTarget: ReactTargetSchema,
  styleContext: StyleContextSchema,
  changes: z.array(CssDeclarationDiffSchema),   // 실제 변경 속성만 (구 v1 `declarations` + 구 v1.4 `changes` 병합)
  rawCss: z.string().optional(),                // 사용자 직접 작성 Raw CSS (② 입력)
  note: z.string().optional(),                  // 개발자 의도 메모 (② 입력)
  instanceCount: z.number().int().min(1).nullable().optional(), // ② 집계, location unresolved 시 null
  verification: SourceAnchorVerificationSchema.optional(),      // 데몬 부착
  screenshotId: z.string().optional(),
  warnings: z.array(ChangeWarningSchema).optional(),
});
export type PendingChange = z.infer<typeof PendingChangeSchema>;
```
- **입력/저장 구분 [초안]**: `PendingChangeDraftInputSchema = PendingChangeSchema.omit({ id, createdAt, status, skipReason, verification })` — `POST /changes` 요청 본문 항목. 데몬이 `id`(UUID)·`createdAt`·`status: 'pending'`·`verification`·`warnings`를 부여한다. `draft` 상태는 Extension(②) 로컬에만 존재하고 데몬에 저장되지 않는다.
- **`clientChangeId` [확정: 2026-12-04 사용자 승인]**: `PendingChangeDraftInputSchema`는 `clientChangeId`(필수, Extension 로컬 UUID — ② `draft` `changeId`)를 포함하고(위 `omit` 대상 아님), 데몬은 이를 변경 없이 저장해 `POST /changes` 응답 `changes[i]`에 동일 값으로 에코한다. 요청 `items[]`와 응답 `changes[]`의 짝짓기는 `clientChangeId`로만 하며 응답 순서는 요청 순서와 무관하다(**순서 비보장**). **[초안]** 한 요청 내 `clientChangeId` 중복은 `400 invalid-request`.
- **refine 불변식**: `changes.length + (rawCss ? 1 : 0) ≥ 1`; `status === 'skipped'` ⇔ `skipReason` 존재.
#### 6.1.7 3D 레이어 스키마 (`Layer3D*` — ② 소비)
```typescript
export const LayerRectSchema = z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() });
export const Layer3DModeSchema = z.enum(['subtree-focus', 'full-page']);
export const CameraPresetSchema = z.enum(['isometric-45', 'top-down-2d', 'side-explode']);
export const ViewerContainerModeSchema = z.enum(['sidepanel', 'overlay']);

export const Layer3DNodeSchema = z.object({
  nodeId: z.string(),
  componentName: z.string(),
  depth: z.number().int().min(0),
  rect: LayerRectSchema,                        // getBoundingClientRect() viewport 좌표
  isOffscreen: z.boolean(),
  isLibrary: z.boolean(),
  isLibrarySource: z.enum(['heuristic', 'realpath-verified']),
  isHost: z.boolean(),
  portalGroupId: z.string().optional(),
  isPortalRoot: z.boolean().optional(),
  slotSelector: z.string().optional(),
  sourceHint: z.string().optional(),            // "src/components/Button.tsx:42:5" (file:line:column)
  reactTarget: ReactTargetSchema.optional(),
  parentId: z.string().nullable(),
  childIds: z.array(z.string()),
});
export const WrapperClusterSchema = z.object({
  clusterId: z.string(),
  nodeIds: z.array(z.string()).min(2),          // 동일 rect(±2px) 연속 라이브러리 층
  rect: LayerRectSchema,
  expanded: z.boolean(),
});
export const Layer3DSnapshotSchema = z.object({
  mode: Layer3DModeSchema,
  nodes: z.array(Layer3DNodeSchema),
  wrapperClusters: z.array(WrapperClusterSchema),
  portalGroupIds: z.array(z.string()),
  viewport: z.object({ width: z.number(), height: z.number(), devicePixelRatio: z.number() }),
  baseScreenshotDataUrl: z.string().optional(), // SW가 captureVisibleTab 결과 주입
  viewportOnlyBase: z.literal(true),
  truncated: z.boolean(),                       // maxNodes = 250 · maxDepth = 40 절단 여부
  snapshotDirty: z.boolean(),
  dirtyReason: z.enum(['css-edit-rect-changed', 'scroll', 'resize']).optional(),
});
export const Layer3DViewStateSchema = z.object({
  containerMode: ViewerContainerModeSchema,
  cameraPreset: CameraPresetSchema,
  selectedNodeId: z.string().nullable(),
  explodeGap: z.number().min(0).max(60),        // px
  depthRange: z.tuple([z.number().int(), z.number().int()]),
  wrapperFilter: z.enum(['collapsed', 'expanded']),
  autoRecaptureOnEdit: z.boolean(),
  showOffscreenNodes: z.boolean(),
});
```
- 위 필드 집합은 이관 원본(`002044` FR-01·§6.1, `003704` A3)의 확정 필드를 단일 정의로 병합한 것이며, `clusterId`·`viewport`·`containerMode`·`wrapperFilter`·`depthRange` 등 원본이 이름만 정한 부분의 구조는 **[초안]**이다(렌더·수집 동작은 ② 소유).
#### 6.1.8 경고 `code` · `reason` 레지스트리 — [확정: 원본 코드 / 초안: 신규 표기]
| 구분 | 값 | 발생 조건 |
| :--- | :--- | :--- |
| warning | `react-fiber-not-found` | Fiber 미탐지(E-01) |
| warning | `sourcemap-unresolved` | 역매핑 실패(E-02) |
| warning | `protected-area` | `realpath` 기준 실제 `node_modules`/외부 경로(E-03) |
| warning | `workspace-root-not-provided` | `workspaceRoot` 없이 조회(§6.6.5-3) |
| reason | `non-local-origin`, `line-out-of-range`, `path-outside-project-root` | §7 E-07·E-13·E-14 |
| reason | `no-fingerprint-match`, `multiple-matches`, `file-not-found`, `insufficient-fingerprint`, `duplicate-file-candidates`, `workspace-root-mismatch`, `file-too-large` | **[초안]** `ambiguous` 세부 사유 |
#### 6.1.9 소비자 반영 판정 입력 규칙 (③ `z_skill_csspicker`가 참조)
| 조건 | 권장 처리 |
| :--- | :--- |
| `verification.confidence === 'exact'` & `resolvedFile`이 `workspaceRoot` 내부 실존 | 자동 반영 허용(`resolvedFile:resolvedLine:resolvedColumn`) |
| `'anchored'` & `matchCount === 1` & 내부 실존 | 자동 반영 허용(`lineDelta` 보고) |
| `'ambiguous'` 또는 파일 미존재·루트 밖 | 자동 반영 금지 → `skipped`(위치 검증 실패) |
| `warnings[].code === 'protected-area'` | `node_modules` 직접 수정 금지 → `skipped` |
| `changes[].before === null` | `reactTarget.location.source !== 'unresolved'` AND `recommendedEdit !== 'manual-review'`이면 진행(D-06), 아니면 `skipped` |
- **domirror E-4(`source.inherited`) [확정: 2026-12-04 사용자 승인]**: 상속 판정 필드를 신설하지 않는다. 상속 값으로 수정 위치가 모호한 경우는 위 표의 위치 검증 규칙(`ambiguous`·루트 밖 → `skipped`)·`before === null` 규칙과 이를 소비하는 ③ `z_skill_csspicker` 판정 순서 #2(위치 검증 실패)·#4(`before` null·전략 불충분)·#5(`manual-review`)가 대체한다([③ spec §6.3.3](../INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md)).

### 6.2 공통 명명 · 정규화 규칙 (`packages/shared/src/normalize/`) — [확정]
1. **바인딩·Origin 키**: 데몬 바인딩 호스트는 `127.0.0.1` 고정(`localhost`·`0.0.0.0` 바인딩 금지). `normalizeOriginKey(input: string): string | null` — `http(s)://localhost:<port>`·`http(s)://127.0.0.1:<port>`·`http(s)://[::1]:<port>`를 `http://127.0.0.1:<port>`로 정규화, 포트 생략 시 스킴 기본 포트, 비루프백 호스트는 소문자 `scheme://host:port` 그대로 반환(포트별 독립 키 유지), 파싱 불가 시 `null`.
2. **소스 위치 표기**: `formatSourceLocation({ file, line, column }): string` → `file:line:column`(1-based, `column` 미상 시 `1`); `parseSourceLocation(text)`는 Windows 드라이브 문자 콜론(`C:\…`)을 오인하지 않는다. `ownerFile:line` 등 2항 표기 금지.
3. **E-10 `realpath` 판정**: `isProtectedArea(realPath: string, projectRoot: string): boolean` — 판정은 반드시 `fs.realpathSync()` 결과로 수행(유틸은 경로 문자열만 받아 순수 함수로 유지, `realpath` 호출은 데몬). `node_modules/@scope/ui` → `packages/ui` 워크스페이스 symlink는 `realpath`가 `projectRoot` 내부이고 `node_modules` 세그먼트가 없으므로 사용자 코드(`isUserCode: true`). `realpath`에 `node_modules` 세그먼트가 있거나 `projectRoot` 외부면 `protected-area`.

### 6.3 큐 상태 머신 (`packages/shared/src/queue/`) — [확정]
```text
draft(Extension) ──POST /changes──▶ pending(데몬) ──claim=true──▶ claimed(데몬+에이전트)
   │                                  │  ▲                              │
   └─(로컬 Undo/Reset, ②)             │  └──(claim 타임아웃 / POST /changes/release · MCP release_changes)
                                      └─(DELETE /changes/:id, 사용자 Undo)
claimed ──mark_changes_applied ids──▶ applied (종결, WS change:applied)
claimed ──mark_changes_applied skipped──▶ skipped (종결, WS change:skipped + reason)
```
| from | to | 트리거 | 주체 |
| :--- | :--- | :--- | :--- |
| `draft` | `pending` | `POST /changes` | Extension → 데몬 |
| `pending` | `claimed` | `GET /changes/pending?claim=true` | 에이전트(MCP) |
| `pending` | (삭제) | `DELETE /changes/:id` | Extension(사용자 Undo) |
| `claimed` | `pending` | claim 타임아웃 `CSSPICKER_CLAIM_TIMEOUT_MS`(**[초안]** 기본 `600000`) 또는 `POST /changes/release`(MCP `release_changes` — §6.5-4) | 데몬 / 에이전트(MCP) |
| `pending`·`claimed` | `applied` | `POST /changes/applied` `ids` | 에이전트(MCP) |
| `pending`·`claimed` | `skipped` | `POST /changes/applied` `skipped[]` | 에이전트(MCP) |
| `applied`·`skipped` | — | 종결(재전이 불가) | — |
- `claimed` 항목의 `DELETE`는 `409`(SidePanel Undo 잠금 근거). 종결 레코드는 재동기화용으로 **[초안]** 1시간 보존 후 메모리에서 제거한다(큐는 **[초안]** 메모리 저장 — 데몬 재기동 시 소실, Extension은 §6.4.6 재동기화로 정리).

### 6.4 브리지 프로토콜 · 보안
#### 6.4.1 통신 경로 — [확정]
`MAIN world (entrypoints/main-world.content.ts)` → `ISOLATED world (entrypoints/content.ts)` → `Service Worker / SidePanel (entrypoints/background.ts · entrypoints/sidepanel/, chrome.runtime 메시지)` → `127.0.0.1 로컬 데몬`. MAIN world의 데몬 직접 `fetch`/`WebSocket` 금지, Background Service Worker 장수명 WS 금지.
#### 6.4.2 MAIN↔ISOLATED 메시지 envelope — [확정: 검증 조건 / 초안: 필드 구조]
```typescript
export const BridgeEnvelopeSchema = z.object({
  ns: z.literal('__CSSPICKER_MSG__'),
  nonce: z.string().min(16),        // 세션 nonce (ISOLATED가 생성해 MAIN에 1회 전달)
  type: z.string(),                 // ① 소유: PICK_RESULT, PICK_REQUEST, NONCE_HANDSHAKE / ② 소유 타입은 ②가 정의
  payload: z.unknown(),
});
```
- 수신 측은 `event.source === window` AND `event.origin === window.location.origin` AND `ns`·`nonce` 일치가 아니면 폐기한다. 메시지 `type` 네임스페이스는 ①(`PICK_*`, `NONCE_HANDSHAKE`)과 ②(`PREVIEW_*`, `SET_HOVER_PIN`, `CAPTURE_3D_SNAPSHOT` 등)가 분리 소유한다.
- **[초안]** ① `PICK_*` payload(envelope `payload: z.unknown()` 계약은 불변): `PICK_REQUEST` `{ requestId: string, x: number, y: number, scope?: ChangeScope }`, `PICK_RESULT` `{ requestId, ok: true, reactTarget: ReactTarget, styleContext: StyleContext, warnings: ChangeWarning[] } | { requestId, ok: false, error: 'element-not-found' }` — ① Extension 내부 정의(현재 구현), ② Overlay가 소비, `@csspicker/shared` 스키마화는 후속.
#### 6.4.3 데몬 바인딩 · 포트 · 토큰 · 이중 검증 — [확정]
- 기본 `http://127.0.0.1:19520`, `CSSPICKER_PORT`로 시작 포트 재정의, 충돌 시 `19520~19529`에서 자동 할당(전부 사용 중이면 비0 종료 + 안내). 기동 성공 시 `~/.csspicker/runtime.json` `{ pid, port, token }`을 임시 파일 작성 → `chmod 0600` → `rename` 원자 기록, 정상 종료 시 삭제. **[초안]** 기존 `runtime.json`의 `pid`가 살아 있고 `/health`가 응답하면 중복 기동을 거부한다. 토큰은 32바이트 CSPRNG base64url(**[초안]**), 기동마다 재발급.
- **1차**: `Host` 헤더가 `127.0.0.1:<port>`와 불일치 → `403`.
- **2차**: (a) MCP 프록시(Node): `runtime.json`에서 `port`·`token` 로드 → `X-CSSPicker-Token`(Origin 헤더 없음). (b) Extension: 1회 페어링 → `chrome.storage.local` 저장 → `X-CSSPicker-Token` + `Origin: chrome-extension://<id>`. 비허용 `Origin`(웹 페이지 `http(s)://…` 등) → `403`, 토큰 불일치/누락 → `401`(응답 본문 `{ error: 'unauthorized', repairRequired: true }` — Extension은 "재페어링 필요" 상태로 전환). **[초안]** 허용 Extension ID는 `CSSPICKER_EXTENSION_IDS`(쉼표 구분) 설정 시 해당 ID만, 미설정 시 `chrome-extension://[a-p]{32}` 형식 + 유효 토큰을 허용.
- 데몬은 어떤 응답에도 `Access-Control-Allow-Origin`을 발행하지 않는다(Extension은 `host_permissions`로 접근).
- `GET /pair`는 1차 검증만 적용(토큰 불요)하고 토큰·포트 원클릭 복사 페이지를 반환하며 `Cache-Control: no-store`, `X-Frame-Options: DENY`를 설정한다(**[초안]** 헤더).
#### 6.4.4 HTTP 엔드포인트 — [확정: D-16 / 초안: 표기분]
| 메서드·경로 | 요청 | 응답 | 비고 |
| :--- | :--- | :--- | :--- |
| `GET /health` | — | `{ ok, version, pendingCount, claimedCount }` | `version`=데몬 패키지 버전 |
| `GET /pair` | — | HTML | 1차 검증만 |
| `POST /changes` | `{ items: PendingChangeDraftInput[] }`(각 `items[i].clientChangeId` 필수) | `{ changes: PendingChange[] }`(각 `changes[i].clientChangeId` 에코) | 역매핑 → 3단 확정 → 정규화 → 앵커 → `pending` 저장. 짝짓기는 `clientChangeId`로만, 응답 순서 비보장(§6.1.6) |
| `GET /changes/pending` | `?limit&workspaceRoot&claim&includeClaimed` | `{ changes: PendingChange[], warnings? }` | `claim=true` 시 `claimed` 전이 + `change:claimed`; `includeClaimed`는 **[초안]** Extension 재동기화용 |
| `POST /changes/applied` | `{ ids: string[], skipped?: Array<{ id, reason }> }` | `{ appliedIds, skippedIds, notFoundIds }` | 대상이 `pending`/`claimed` 아니면 `notFoundIds`. `ids` 최소 0개 — 빈 배열 허용(§6.5-2) |
| `POST /changes/release` | `{ ids: string[] }` | `{ releasedIds, notFoundIds }` | **[확정: 2026-12-04 사용자 승인]** `claimed → pending` 명시 해제(MCP `release_changes` 프록시 대상, 멱등 — §6.5-4) + `change:released` |
| `DELETE /changes/:id` | — | `{ deleted: boolean }` / `409` | **[초안]** `pending`만 삭제, `claimed`는 `409` |
| `GET /changes` | `?ids=a,b` | `{ changes: PendingChange[], notFoundIds }` | **[초안]** 종결 포함 상태 조회(재동기화) |
| `GET /project-roots` | — | `{ bindings: ProjectRootBinding[] }` | 001332 이관 |
| `PUT /project-roots` | `{ origin, projectRoot }` | `{ binding }` | `normalizeOriginKey` + 실존 디렉터리 검증 |
| `DELETE /project-roots` | `?origin=` | `{ deleted: boolean }` | — |
| `POST /screenshots` · `GET /screenshots/:id` | base64 | `{ screenshotId }` / 이미지 | 선택 |
| `WS /ws` | §6.4.5 | — | 장수명 |
- 모든 요청·응답 본문은 §6.1 스키마로 `zod` 검증하며 실패 시 `400 { error: 'invalid-request', issues }`.
#### 6.4.5 WS `/ws` — [확정: 이벤트명 / 초안: 인증 형식]
- 인증: 핸드셰이크 시 `Host`·`Origin` 검증 + 서브프로토콜 `Sec-WebSocket-Protocol: csspicker, csspicker.token.<token>`(**[초안]**) — 불일치 시 업그레이드 거부(`401`/`403`).
- 서버 → 클라이언트 이벤트(`{ type, payload }`):
  - `change:claimed` `{ ids: string[], tabId?: number }`
  - `change:applied` `{ ids: string[], tabId?: number }`
  - `change:skipped` `{ items: Array<{ id: string; reason: string; tabId?: number }> }`
  - `change:released` `{ ids: string[] }` (**[초안]** `claimed → pending` 복귀)
  - `change:pending` `{ ids: string[], tabId?: number }` (**[초안]** `POST /changes` 적재 알림)
#### 6.4.6 Extension 연결 복원력 — [확정: 방식 / 초안: 수치]
- 지수 백오프: 초기 `500ms`, 배수 `2`, 상한 `30000ms`, ±20% 지터(**[초안]**). 재연결 성공 시 `GET /changes/pending?includeClaimed=true`(+ 로컬 미종결 ID에 대해 `GET /changes?ids=`) 재동기화 → 응답에 없는 로컬 미종결 ID는 종결로 간주해 ②에 `sync:resolved { appliedIds, skipped: [{id, reason}], unknownIds }` 전달.
- 포트·토큰: Extension은 `runtime.json`을 읽지 않으며 기본 포트 `19520` 또는 UI 설정 포트 + 페어링 토큰만 사용한다(자동 디스커버리는 Node MCP 프록시 ↔ 데몬 구간에만 적용).

### 6.5 MCP `stdio` 도구 계약 (`packages/mcp-server`) — [확정]
1. `list_pending_changes(args?: { limit?: number; workspaceRoot?: string; claim?: boolean })` → `{ changes: PendingChange[], warnings?: Array<{ code: string; message: string }> }` JSON 객체(`GET /changes/pending` 응답 `PendingResponseSchema` 그대로 프록시; 각 `PendingChange`는 `verification`·항목별 `warnings` 포함, 최상위 `warnings`는 §6.6.5 격리 필터 경고 전달용 — 예: `workspaceRoot` 생략 시 `code: 'workspace-root-not-provided'`).
2. `mark_changes_applied(args: { ids: string[]; skipped?: Array<{ id: string; reason: string }> })` → `{ appliedIds, skippedIds, notFoundIds }`. `ids`는 **최소 0개**(`z.array(z.string())`, `.min(1)` 금지) — `ids: []`는 `applied` 전이 없이 성공하고(`skipped[]`가 있으면 그것만 처리), `ids: []`이고 `skipped`가 없거나 빈 배열이면 상태 변경 0건의 no-op 성공 `{ appliedIds: [], skippedIds: [], notFoundIds: [] }`을 반환한다(멱등, **[확정: 2026-12-04 사용자 승인]**).
3. `get_screenshot(args: { screenshotId: string })` (선택) → 스크린샷 메타/이미지.
4. `release_changes(args: { ids: string[] })` → `{ releasedIds, notFoundIds }` (**[확정: 2026-12-04 사용자 승인]**) — `POST /changes/release` 프록시로 `claimed → pending` 명시 해제(§6.3, 성공 id마다 WS `change:released`). `mark_changes_applied` 결과 스타일(`<동작>Ids` + `notFoundIds`)을 따른다. **멱등**: `claimed`가 아닌 id(이미 `pending`·종결·미존재)는 상태 변경 없이 `notFoundIds`로 반환하므로 재호출이 안전하다. `ids: []`는 no-op 성공 `{ releasedIds: [], notFoundIds: [] }`. 용도: 소비자(③)가 선점 후 반영 포기·중단 시 claim 타임아웃을 기다리지 않고 즉시 해제.
5. **구조화 오류 [확정: 조건 / 초안: 코드명]**: `runtime.json` 미존재 → `{ code: 'daemon-not-running', message, hint: '<데몬 실행 명령>' }`, `ECONNREFUSED` → `daemon-unreachable`(동일 hint), `401` → `daemon-token-mismatch`(데몬 재기동 후 `runtime.json` 재로드 1회 재시도 후 반환). 실행 명령은 데몬 패키지 `bin`으로 확정한다(예: `pnpm --filter @csspicker/daemon start` — **[초안]**).
6. 서버 실행 계약(③의 `mcp-servers.json` 엔트리 근거): `command: "node"`, `args: ["<CSSPicker>/packages/mcp-server/dist/index.js"]`, 비밀값 `env` 기재 금지(포트·토큰은 `runtime.json` 런타임 로드).

### 6.6 경로 확정 · 앵커 (`packages/daemon`) — [확정]
#### 6.6.1 Origin ↔ `projectRoot` 3단 확정 (수동 바인딩 존재 시 최우선)
1. **절대경로 역산(`absolute-path-walkup`)**: `_debugSource.fileName`·Vite Source Map `sources`의 절대경로를 §6.6.2로 정제 → `fs.realpathSync()` → 상위 순회로 가장 가까운 `package.json`에서 멈추지 않고 워크스페이스 루트(`pnpm-workspace.yaml` / `.git` / `workspaces` 선언 루트 `package.json`)까지 탐색. 마커가 없는 단일 패키지 저장소만 가장 가까운 `package.json`/`.git`.
2. **포트 리스닝 프로세스 `cwd`(`port-process-cwd`/`wsl-bridge-cwd`)**: 로컬 Origin 포트만 대상.
   - macOS: `lsof -nP -iTCP:<port> -sTCP:LISTEN -Fp` → `lsof -a -d cwd -Fn -p <pid>`.
   - Windows 네이티브: `powershell.exe -NoProfile -Command` + `Get-NetTCPConnection -LocalPort <port> -State Listen` → `Get-CimInstance Win32_Process -Filter "ProcessId=<pid>"` 기반 `cwd`/명령줄.
   - WSL 혼합: Windows 데몬은 리스너가 `wslrelay.exe`이거나 `cwd` 미해결 시 `wsl.exe`(`ss -ltnp`/`lsof` + `/proc/<pid>/cwd` + `wslpath -w`) 브리지; WSL 데몬은 Linux 조회 우선 + `powershell.exe` interop + `wslpath -u`.
   - Linux(최소): `lsof` → `ss -ltnp` / `/proc/net/tcp*` → `/proc/<pid>/cwd` `fs.readlinkSync()`.
   - 실패 시 `workspaceRoot` 교차 확인(`workspace-root-cross-check`): 조회 시 전달된 `workspaceRoot` 하위에 정규화 상대경로가 실존하고 앵커 재검증(§6.6.4) 결과가 `exact`/`anchored`일 때만 확정(`ambiguous`는 제외·스토어 불변 — §6.6.5-2).
3. **수동 바인딩(`manual-binding`)**: `PUT /project-roots`로 저장된 Origin 키별 `projectRoot`(**[초안]** `~/.csspicker/project-roots.json` `0600` 영속).
- 모두 실패 → `rootResolutionSource: 'unresolved'`(추측 금지).
#### 6.6.2 번들러·경로 정규화 (순서 고정)
1. Query/Hash 제거(`?t=...`, `?v=...`, `#...`). 2. Prefix 제거: Vite `/@fs/` → `/`(`/@fs/C:/...` → `C:/...`), Next Webpack `webpack-internal:///(app-pages-browser)/./`·`webpack-internal:///(...)/./`·`webpack://_N_E/./`·`webpack://[^/]+/./`, Next Turbopack `[project]/`, `file://` 제거 + `decodeURIComponent`. 3. WSL 양방향 변환(§6.6.3), `\`↔`/`·드라이브 문자 대소문자 캐노니컬화(distro 미식별 시 `null`). 4. 절대경로면 `realpath` 후 `projectRoot` 포함 검증; 상대경로면 `path.resolve(projectRoot, p)` → 미존재 시 `pnpm-workspace.yaml`/`workspaces`(`apps/*`·`packages/*`) 패키지 루트별 후보 수집. 5. 최종 후보는 `fs.existsSync()` + `fs.realpathSync()` 기준 `projectRoot` 내부(`../`·외부 symlink 차단), 복수 후보는 추측 없이 앵커 단계로 전달.
#### 6.6.3 WSL 변환 표
| 방향 | 입력 | 결과 | 수단 |
| :--- | :--- | :--- | :--- |
| WSL → Windows(드라이브) | `/mnt/c/Users/dev/app/src/App.tsx` | `C:\Users\dev\app\src\App.tsx` | 규칙 / `wslpath -w` |
| WSL → Windows(Linux 루트) | `/home/dev/app/src/App.tsx` | `\\wsl$\<distro>\home\dev\app\src\App.tsx`(또는 `\\wsl.localhost\<distro>\...`) | `wslpath -w` / distro 매핑 |
| Windows → WSL(드라이브) | `C:\Users\dev\app\src\App.tsx` | `/mnt/c/Users/dev/app/src/App.tsx` | `wslpath -u` / 규칙 |
| Windows → WSL(UNC) | `\\wsl$\Ubuntu\home\dev\app\src\App.tsx` | `/home/dev/app/src/App.tsx` | `wslpath -u` / UNC prefix 제거 |
#### 6.6.4 코드 앵커 `confidence`
- 슬라이스 `[max(1, line - 5), min(totalLines, line + 5)]`; 지문(`jsxTagHint` `<Tag`/`</Tag`/컴포넌트명, `staticClassTokens`, `textSnippet`, `ownerComponentName` 선언 컨텍스트) 대조.
- `exact`: `targetLine`(드리프트 0)에서 일치 + 파일 후보 단일. `anchored`: `±1~5`줄 보정 위치에서 동일 파일 내 단일 유일 일치(`matchCount === 1`, `lineDelta` 기록). 동명 파일 후보가 여럿이고 그중 정확히 1개만 드리프트 0(`targetLine`)에서 일치하면 `anchored`(`lineDelta` 0). `ambiguous`: 일치 0건·`line ± 5` 내 복수 일치·파일 미존재·`line-out-of-range`·`path-outside-project-root`·`non-local-origin`·지문 부족·동명 파일 복수 일치(`candidateFiles`)·`workspaceRoot` 경계 불일치.
- 확정 시 `SourceLocation.file`·`line`·`column`을 `resolved*`와 동기화하고 원시 경로는 `rawFile`에 보존한다.
#### 6.6.5 `workspaceRoot` 격리 필터 (`GET /changes/pending`)
1. `workspaceRoot`를 `realpath`(+ WSL 동치 정규화) 후, `projectRoot` 확정 항목은 동일 또는 상위-하위 포함 관계만 반환(타 프로젝트 완전 제외 — 응답·선점 모두).
2. `projectRoot` 미확정 항목은 `workspaceRoot` 하위 실존 + 앵커 재검증 결과가 `exact`/`anchored`일 때만 교차 확정해 포함하고, 하위 미실존·`ambiguous`·비로컬 Origin(E-07)·경로 정규화 실패는 이 `workspaceRoot` 응답에서 제외하며 스토어는 변경하지 않는다(미확정 유지 — 근거: FR-12 타 프로젝트 제외 우선, 추측 금지). 고아 방지: 제외되어 소비되지 않는 `pending` 항목은 Extension(사용자 Undo, §6.3)에서 `DELETE /changes/:id`로 삭제 정리할 수 있다(`claimed`는 `409`).
3. `workspaceRoot` 생략 시에만 전체 반환 + `warning(code: 'workspace-root-not-provided')`.

### 6.7 Extension 코어 구조 (`packages/extension`, WXT) — [확정: D-18 / 초안: 패턴]
- `wxt.config.ts` `manifest`: `permissions: ['sidePanel', 'activeTab', 'debugger', 'storage']`(`debugger`는 필수 권한 — A-11, `attach`/사용 로직은 ②; `storage`는 FR-07 페어링 저장 필수 — A-12), `side_panel`(`entrypoints/sidepanel/`), `host_permissions`(**[초안]** `http://127.0.0.1/*`, `http://localhost/*`, `http://[::1]/*`).
- `entrypoints/main-world.content.ts`: `world: 'MAIN'`, `all_frames: true`, `matches` = 로컬 dev Origin(**[초안]** host_permissions와 동일) — 동일 출처·로컬 Storybook `iframe` 포함.
- `entrypoints/content.ts`(ISOLATED): nonce 생성·중계·검증(§6.4.2), ② 프리뷰/Overlay 모듈 마운트 지점 제공.
- `entrypoints/background.ts`: 단발 HTTP(토큰 첨부), `captureVisibleTab` 라우팅, `chrome.tabs.onRemoved` → `tab:removed { tabId }` 내부 이벤트.
- `entrypoints/sidepanel/`: ①은 `lib/daemon-client`(WS 호스트·백오프·재동기화·페어링 저장·`pairing` 상태)만 제공, 화면은 ②.

### 6.8 소비자 경계 (②·③ 참조 앵커 요약)
| 소비자 | 참조 앵커 | 소비자 소유(① 비소유) |
| :--- | :--- | :--- |
| ② `INT-20261204-014557` | §6.1(전 스키마), §6.3, §6.4.2 envelope, §6.4.4~§6.4.6, §6.7 | 프리뷰 엔진·UI·A1~A4·A6·`instanceCount`·3D 수집/렌더·② 메시지 타입·`CssDeclarationDiff.before` 수집(MAIN world 수집기 `EDIT_CONTEXT_RESULT.authored`)·`clientChangeId` 발급(`draft` 로컬 UUID) |
| ③ `INT-20261204-014558` | §6.1.6·§6.1.8·§6.1.9, §6.5, §6.6, §6.4.3(테스트용 임시 `runtime.json`) | Fixture 4종·E2E·`z_skill_csspicker`·`mcp-servers.json` 엔트리·배포 |
- **`before` 수집 주체 [확정: 2026-12-04 사용자 승인]**: `CssDeclarationDiff.before`(§6.1.4 — authored 원문 또는 `null`)는 ① 비소유이며 ② Extension MAIN world 수집기(`EDIT_CONTEXT_RESULT.authored`)가 수집해 `POST /changes` 항목에 담는다. 데몬은 `before`를 생성·보정하지 않고 저장·전달만 한다.

## 7. 예외 · 엣지 케이스
- **E-01 (Fiber 미탐지·Non-React)**: `fiberKey: 'unknown'`, `location.source: 'unresolved'`, `warning(code: 'react-fiber-not-found')`.
- **E-02 (React 19 `_debugStack` 역매핑 실패)**: `.map` 미존재·CORS/네트워크·`webpack-internal://`/`/@fs/...` 해석 실패 시 크래시 없이 원본 번들 좌표를 `rawFile`에 보존, `location.source: 'unresolved'`, `warning(code: 'sourcemap-unresolved')`.
- **E-03 (보호 영역 vs `pnpm` symlink)**: `realpath`가 실제 `node_modules` 또는 외부 경로면 `warning(code: 'protected-area')`(소비자 `skipped`, `node_modules` 직접 수정 금지). `node_modules/@scope/ui` → `packages/ui` symlink는 사용자 코드.
- **E-04 (`before.authored === null`)**: §6.1.9 규칙으로 진행/`skipped` 분기(D-06).
- **E-05 (`document.styleSheets` CORS `SecurityError`·자기 요소)**: try/catch 격리, `<style id="__csspicker_preview__">`·Shadow DOM Overlay 제외.
- **E-06 (Unlayered MUI)**: `mui-unlayered`면 `recommendedEdit`는 `'mui-sx-or-slotprops'` 강제(스키마 refine으로 차단).
- **E-07 (비로컬 Origin)**: 2순위 포트 조회·Source Map 조회 미실행, 수동 바인딩만 확인, 미바인딩 시 `ambiguous` + `reason: 'non-local-origin'`.
- **E-08 (다중 dev 서버)**: `localhost:3000`·`127.0.0.1:3000`은 동일 키, `:3000`·`:5173`은 독립 바인딩·독립 격리.
- **E-09 (OS 조회 도구 부재·`EACCES`·타임아웃 2,000ms)**: 예외 삼킴 → `null` → 교차 확인/수동 바인딩 폴백, 데몬 크래시 금지.
- **E-10 (모노레포 동명 파일)**: 후보별 앵커 검증, 정확히 1개 파일만 일치 시 확정, 0개·2개 이상이면 `ambiguous` + `candidateFiles`.
- **E-11 (`line ± 5` 내 복수 일치)**: `matchCount >= 2`면 `anchored` 승격 금지 → `ambiguous`.
- **E-12 (지문 부족)**: `staticClassTokens`·`textSnippet` 모두 비고 `jsxTagHint`만으로 유일 식별 불가 → `ambiguous`.
- **E-13 (경계 클램핑·범위 초과)**: 슬라이스 `[1, totalLines]` 클램핑, `originalLine > totalLines` → `ambiguous` + `line-out-of-range`.
- **E-14 (경로 탈출)**: `../` 포함 또는 `realpath`가 `projectRoot` 밖 → `ambiguous` + `path-outside-project-root`.
- **E-15 (WSL distro 미식별·UNC 접근 불가)**: 추측 금지 → `rootResolutionSource: 'unresolved'` → 교차 확인/수동 바인딩.
- **E-16 (복합 번들러 경로)**: `/@fs/C:/Users/dev/app/src/App.tsx?t=1733240000&v=abc#hash`, `webpack-internal:///(app-pages-browser)/./src/app/page.tsx?rsc=1`, `webpack://_N_E/./src/components/Button.tsx`, `[project]/apps/web/src/app/page.tsx`, `\`↔`/` 혼용을 손실 없이 정규화.
- **E-17 (데몬 미기동 MCP 호출)**: `runtime.json` 미존재·`ECONNREFUSED` → §6.5-5 구조화 오류(미기동 안내 + 실행 명령).
- **E-18 (보안 거부)**: 비허용 `Host` `403`, 비허용 `Origin` `403`, 토큰 불일치/누락 `401`(Extension "재페어링 필요" 상태), ISOLATED nonce·`event.source`·`event.origin` 불일치 메시지 폐기.
- **E-19 (데몬 재기동으로 토큰 변경)**: Extension `401` → `pairing: 'required'`; MCP `401` → `runtime.json` 재로드 1회 재시도 후 `daemon-token-mismatch`.
- **E-20 (포트 범위 소진·중복 기동)**: `19520~19529` 전부 사용 중 → 비0 종료 + 안내; 살아 있는 기존 데몬 감지 시 중복 기동 거부(**[초안]**).
- **E-21 (stale `runtime.json`)**: `runtime.json` 미존재·읽기 실패·JSON/스키마 불일치 또는 `pid` 미생존 → MCP는 `daemon-not-running`; `pid` 생존이나 연결 거부(`ECONNREFUSED` 등)·무응답(타임아웃) → `daemon-unreachable`(`runtime.json` 재로드 결과가 달라진 경우=데몬 재기동에만 1회 재시도, 재로드 시 `pid` 미생존이면 `daemon-not-running`) — AC-10과 일치. 데몬 기동 시 `runtime.json` 덮어쓰기.
- **E-22 (WS 단절·SidePanel 닫힘 중 종결 이벤트 누락)**: §6.4.6 재동기화로 복구, 데몬 재기동으로 큐 소실 시 `unknownIds`로 ②에 통지(프리뷰 정리 판단은 ②).
- **E-23 (claim 고아)**: 에이전트가 `claimed` 후 보고 없이 종료 → 타임아웃 후 `pending` 복귀 + `change:released`(정상 중단 경로는 MCP `release_changes`로 즉시 해제 — §6.5-4, 타임아웃은 폴백).
- **E-24 (잘못된 상태 전이 요청)**: 종결·미존재 ID는 `notFoundIds`, `claimed` 삭제 요청은 `409`, 스키마 위반 본문은 `400`.
- **E-25 (CSP `script-src 'self'`·`iframe`)**: 인라인 `<script>` 주입 없이 WXT `world: 'MAIN'` + `all_frames: true`로 동작, 크로스-오리진 sandboxed iframe은 범위 밖(탐지 실패 시 E-01).
- **E-26 (멀티 탭 동일 Origin)**: `tabId: 101`/`102` 태그로 WS 이벤트 `tabId` 라우팅, 탭 종료 시 `tab:removed` 발행(② 드래프트·debugger 정리 트리거).

## 8. 수용 기준 (AC-n)
- **AC-01 (모노레포 검증)**: 루트에서 `pnpm install` 후 `pnpm lint`(`oxlint`), `pnpm typecheck`(`pnpm -r typecheck`), `pnpm test`(`pnpm -r test`), `pnpm build`(`pnpm -r build`, WXT 빌드 포함)가 모두 Exit 0. `pnpm-workspace.yaml`에 `examples/*` 미포함, 루트 devDependencies에 `oxlint`·`typescript`·`vitest` 존재, `THIRD_PARTY_NOTICES.md`에 도입 라이브러리 고지.
- **AC-02 (단일 버전 공유 계약)**: `packages/shared` 단위 테스트로 §6.1 전 스키마 parse 성공/실패 케이스, refine 불변식(`mui-unlayered`·`skipped`⇔`skipReason`·`changes`/`rawCss` ≥ 1), §6.3 전이 테이블(표의 허용 전이만 수락·종결 상태 재전이 등 금지 전이 거부)을 검증하고, `rg -n "v1\.[1-4]" packages/shared/src` 0건, TS 타입은 `z.infer` 파생만 존재.
- **AC-03 (정규화 유틸)**: `normalizeOriginKey`(`localhost:<port>`·`127.0.0.1:<port>`·`[::1]:<port>` 동일 키, 포트별 분리, 비루프백 보존), `formatSourceLocation`/`parseSourceLocation`(1-based, Windows 드라이브), `isProtectedArea`(`pnpm` symlink 허용·실제 `node_modules`/외부 차단) 단위 테스트 통과.
- **AC-04 (데몬 보안)**: `127.0.0.1` 바인딩, `19520` 충돌 시 `19520~19529` 자동 할당, `runtime.json` `{ pid, port, token }` 권한 `0600`·원자 기록, 비허용 `Host` `403`·비허용 `Origin` `403`·토큰 불일치/누락 `401`(+`repairRequired`)·유효 MCP/Extension 요청 수락, CORS 헤더 0건, 로그·stdout(비TTY) 토큰 문자열 0건을 테스트로 입증.
- **AC-05 (큐·엔드포인트·WS·멀티탭)**: §6.4.4 엔드포인트별 정상/오류 응답, `claim=true` → `claimed` + `change:claimed`, `POST /changes/applied` → `change:applied`/`change:skipped`(`reason`), `ids: []` 허용(no-op 성공), claim 타임아웃 및 `POST /changes/release` → `pending` 복귀 + `change:released`, `POST /changes` 응답 `changes[i].clientChangeId` 에코(응답 순서를 섞어도 `clientChangeId` 짝짓기 성립)·요청 내 중복 `400`, `claimed` `DELETE` `409`, WS 서브프로토콜 인증 거부, `tabId`/`origin`/`pageUrl` 보존을 통합 테스트로 입증.
- **AC-06 (Source Map 역매핑)**: Vite(`/@fs/...`)·Next(`/_next/static/...`, `webpack-internal://`) 샘플 맵(인라인/외부)에서 정확한 원본 `file:line:column` 반환, `.map` 미존재·fetch 실패 시 `unresolved` + `sourcemap-unresolved` + `rawFile` 보존(크래시 0).
- **AC-07 (경로 정규화·3단 확정)**: E-16 복합 경로 전 케이스·§6.6.3 WSL 4방향·`pnpm` symlink 허용 vs `../`/외부 symlink 차단 테스트 통과; 3단 우선순위(수동 > ① > ② > 교차 확인)와 `packages/ui/package.json` 조기 중단 방지 입증; macOS·Windows 네이티브·WSL·Linux 어댑터의 `execFile`(`shell: false`) 인자·출력 파싱·비로컬 차단·도구 부재/`EACCES`/타임아웃 2,000ms `null` 폴백을 모의 실행으로 입증; 경로 해석 모듈 `process.cwd` 매치 0건 + 무관 디렉터리 실행 테스트 통과.
- **AC-08 (코드 앵커)**: `exact`(드리프트 0), `anchored`(1~5줄 + `matchCount === 1`, `lineDelta`), `ambiguous`(6줄 이상, 일치 0, 복수 일치, 파일 미존재, `line-out-of-range`, 동명 `Button.tsx` 복수, 지문 부족, 5MB 초과) 전 시나리오와 `file:line:column` 동기화 단위 테스트 통과.
- **AC-09 (`workspaceRoot` 격리)**: 프로젝트 A(`localhost:3000`)·B(`localhost:5173`) 항목 적재 후 `list_pending_changes({ workspaceRoot: projectA, claim: true })`가 A만 반환·선점하고 B는 응답·상태 모두 불변; 미확정 항목 교차 확정 규칙과 생략 시 `workspace-root-not-provided` 경고를 통합 테스트로 입증.
- **AC-10 (MCP 프록시)**: `@modelcontextprotocol/sdk` 클라이언트로 `list_pending_changes`·`mark_changes_applied`·`get_screenshot`·`release_changes` 호출 성공(도구 목록 4종), `mark_changes_applied({ ids: [] })` no-op 성공(`{ appliedIds: [], skippedIds: [], notFoundIds: [] }`), `release_changes({ ids })` → `claimed → pending` + `releasedIds`, 동일 호출 재실행 시 상태 변경 없이 `notFoundIds`(멱등), `runtime.json` 미존재 → `daemon-not-running`, `ECONNREFUSED` → `daemon-unreachable`, `401` → 재로드 1회 후 `daemon-token-mismatch`, stdout에 MCP 프로토콜 외 출력 0건·토큰 문자열 0건.
- **AC-11 (Extension 코어)**: 빌드된 매니페스트에 `permissions: ['sidePanel', 'activeTab', 'debugger', 'storage']`(`optional_permissions`에 `debugger` 0건), `side_panel`, MAIN world content script `world: 'MAIN'`·`all_frames: true` 존재, 수동 `manifest.json`·인라인 `<script>` 주입 코드 0건. 단위 테스트용 합성 Fixture로 React 16.x(`__reactInternalInstance$` + `_debugSource`), 17~18(`__reactFiber$` + `_debugSource`), 19+(`__reactFiber$` + `_debugStack` + `_debugInfo`), `node_modules` 경유 `_debugOwner` 스냅, Fiber 미탐지(E-01)를 검증하고, 스타일 시스템 합성 Fixture(MUI v5/v6 unlayered, MUI v6.4+/v7 `enableCssLayer`, AntD v5 `StyleProvider layer`, shadcn/ui Tailwind v3/v4, CSS Modules, Plain CSS)로 `detectedSystem`·`recommendedEdit`·자기 요소 제외를 검증; `CodeFingerprint` 수집(password 제외, 40자·5개 상한), nonce/`event.source`/`event.origin` 불일치 폐기, WS 백오프 수열·재동기화 `sync:resolved` 산출, `401` → `pairing: 'required'` 전환 단위 테스트 통과.
- **AC-12 (Vertical Slice)**: 테스트 데몬(임시 홈·동적 포트·임시 `runtime.json` `0600`) 기동 → `POST /changes`(`pending`) → MCP `list_pending_changes({ workspaceRoot, claim: true })`(`claimed`) → `mark_changes_applied({ ids, skipped })`(`applied`/`skipped` + WS 이벤트) 통합 테스트와 데몬 미기동 시 `ECONNREFUSED` 진단 통합 테스트 통과, 이후 `pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build` Exit 0.
- **AC-13 (인코딩)**: 신규 텍스트 파일 전부 UTF-8 No BOM·CR 0건·파일 끝 개행.

## 9. 가정과 리스크
### 9.1 핵심 결정 요약 (intent `D-01`~`D-19` — 원문은 intent.md)
- **D-01** 5단계 로드맵 중 본 intent는 2단계 코어 Vertical Slice(+3단계 Extension 코어 계층) 담당 — 폐기: 3D 우선·Fixture 없는 실앱 디버깅.
- **D-02** 그룹 1/3(코어) 묶음 — 폐기: 7개 분산 유지·단일 intent.
- **D-03** 단일 스키마 버전(§6.1), `v1.1`~`v1.4` 슬롯 폐지 — 폐기: 버전 슬롯 유지·intent별 재정의.
- **D-04** Fiber + `_debugSource`/`_debugStack`+Source Map/`_debugOwner` 스냅, 실패 시 `react-fiber-not-found`/`sourcemap-unresolved` — 폐기: `_debugSource` 단일 의존·빌드 플러그인 강제·CSS 파일 위치 중심.
- **D-05** `styleContext.recommendedEdit` 분기, unlayered MUI `'mui-sx-or-slotprops'` 강제 — 폐기: 일괄 `@layer` override.
- **D-06** `before.authored === null`이어도 위치·전략 유효 시 진행(§6.1.9) — 폐기: `null` 일괄 `skipped(판단 필요)`.
- **D-07** E-10 `fs.realpathSync()` 판정 — 폐기: 경로 문자열 `node_modules` 포함 판정.
- **D-08** 큐 `draft → pending → claimed → applied | skipped`(§6.3) — 폐기: 2상태.
- **D-09** 데몬 + MCP `stdio` 프록시 분리, `127.0.0.1:19520`·`CSSPICKER_PORT`·`19520~19529`·`runtime.json` `0600` — 폐기: 브라우저 내 Source Map 파싱·MCP 기동 시 브리지 동시 오픈·하드코딩 단일 포트.
- **D-10** `Host` + 구간별 토큰 + Origin 이중 검증, `/pair`, ISOLATED nonce(§6.4.2·§6.4.3) — 폐기: Origin 단독·MAIN 직접 `fetch`·Extension `runtime.json` 직접 읽기.
- **D-11** `tabId`/`origin`/`pageUrl` 태그 + `chrome.tabs.onRemoved` 정리 — 폐기: Origin 단위 공유 큐.
- **D-12** Origin↔`projectRoot` 3단(§6.6.1) — 폐기: `process.cwd()`·가장 가까운 `package.json`·프로젝트별 데몬.
- **D-13** 경로 정규화기(§6.6.2·§6.6.3), 실패 시 `null` — 폐기: 번들러별 하드코딩·symlink 미정규화.
- **D-14** 코드 앵커 `line ± 5` `confidence`(§6.6.4) — 폐기: `file:line` 무검증 덮어쓰기.
- **D-15** `workspaceRoot` 데몬 쿼리 단계 격리(§6.6.5) — 폐기: 에이전트 사후 필터링.
- **D-16** 데몬 HTTP/WS 엔드포인트(§6.4.4) — 원 `000207/spec.md §6.5~§6.6` 이관.
- **D-17** WS 호스트 SidePanel/Offscreen + 지수 백오프 + 재동기화, `runtime.json` 디스커버리는 MCP↔데몬 구간만(§6.4.6) — 폐기: SW 내 WS.
- **D-18** WXT 구조(§6.7) — 폐기: 수동 `manifest.json`·인라인 `<script>`.
- **D-19** `pnpm workspace + TypeScript`, MVP 제로 설정(dev 플러그인 후속), 2순위 OS 범위 macOS + Windows 필수·Linux 최소(2026-12-04 답변) — 폐기: npm/bun workspace·MVP에 dev 플러그인.

### 9.2 가정 (본 spec 작성 시 확정한 세부 — §6 [초안] 표기와 연동)
- **A-01**: 구 v1 `declarations`와 구 v1.4 `changes`를 `PendingChange.changes: CssDeclarationDiff[]` 단일 필드로 병합한다(D-03 단일화의 귀결, ② 편집 Diff = 실제 변경 속성만).
- **A-02**: 큐는 메모리 저장, 종결 레코드 1시간 보존, claim 타임아웃 기본 `600000`ms. 재기동 시 큐 소실은 §6.4.6 `unknownIds`로 흡수한다.
- **A-03**: 데몬의 `ambiguous`·`protected-area` 판정은 항목을 `pending`으로 적재하고 `verification`/`warnings`로 표시하며, `skipped` 전이는 에이전트의 `mark_changes_applied` `skipped`로 수행한다(데몬 자동 skip 없음 — 판단 주체 일원화).
- **A-04**: `/pair`·토큰 출력은 TTY 1회 안내만 예외로 허용(NFR-02) — intent 제약(토큰 표준출력 노출 금지)과 D-10(데몬 출력 토큰 붙여넣기)을 동시에 만족시키는 해석.
- **A-05**: Extension ID 허용은 `CSSPICKER_EXTENSION_IDS` 선택 설정 + 형식 검증 + 토큰 필수(웹 페이지는 `chrome-extension://` Origin 위조 불가).
- **A-06 — 확정(2026-12-04 사용자 승인)**: `POST /changes` 요청 `items[i].clientChangeId`(Extension 로컬 UUID) ↔ 응답 `changes[i].clientChangeId` 에코로만 짝짓고 응답 순서는 비보장(§6.1.6·§6.4.4) — ② B-01 긴장 해소.
- **A-07 — 확정(2026-12-04 사용자 승인)**: `CssDeclarationDiff.before`는 ② MAIN world 수집기(`EDIT_CONTEXT_RESULT.authored`)가 수집(§6.1.4·§6.8) — ② B-02 긴장 해소.
- **A-08 — 확정(2026-12-04 사용자 승인)**: MCP `release_changes({ ids })` → `{ releasedIds, notFoundIds }`, 멱등, `POST /changes/release`와 동일 의미(§6.5-4·§6.3) — ③ B-04 긴장 해소. claim 타임아웃(A-02)은 폴백으로 유지.
- **A-09 — 확정(2026-12-04 사용자 승인)**: `mark_changes_applied`의 `ids` 최소 0개, 빈 배열은 no-op 성공(멱등, §6.5-2) — ③ B-05 긴장 해소.
- **A-10 — 확정(2026-12-04 사용자 승인)**: domirror E-4 `source.inherited` 대응 필드 미신설, §6.1.9 위치 검증·`before === null` 규칙 + ③ 판정 #2·#4·#5로 대체 — ③ B-02 긴장 해소.
- **A-11 — 확정(2026-12-04 사용자 결정)**: Chrome은 `debugger`를 `optional_permissions`로 선언할 수 없으므로(선택 권한 불가 목록) §6.7 manifest의 `debugger`를 필수 `permissions`로 이동하고, 설치 시 디버거 권한 경고 표시를 수용한다(intent D-18의 `optional_permissions: ['debugger']` 기술을 대체).
- **A-12 — 확정(2026-12-04 검증 결함 반영)**: FR-07의 `chrome.storage.local` 페어링 저장은 `storage` 권한이 필수이며, 미선언 시 실브라우저(Chromium 145)에서 `chrome.storage`가 `undefined`가 되어 페어링·WS·단발 HTTP가 전부 동작하지 않음이 확인되어 §6.7 manifest·AC-11 `permissions`에 `storage`를 추가한다.

### 9.3 리스크
1. React 19 `_debugStack` 포맷이 마이너·번들러(Vite/Next Turbopack/Webpack)별로 상이 → 멀티 패턴 파서 + 합성 Fixture 케이스 확보(AC-11).
2. 호스트 페이지 위조 `postMessage` → `__CSSPICKER_MSG__` + 세션 `nonce` + `event.source`/`event.origin` 검증(E-18).
3. Windows/WSL 어댑터는 macOS 개발 환경에서 실행 불가 → 2단계는 `execFile` 모의 기반 단위 테스트로 입증하고 실환경 크로스 검증은 ③ 5단계로 위임.
4. 데몬의 dev 서버 번들·맵 HTTP 조회는 대형 번들에서 지연 → URL 캐시 + 2,000ms 타임아웃 + 비동기 처리(NFR-05).
5. §6 [초안] 세부를 ②③이 먼저 소비하면 드리프트 → 변경은 반드시 본 §6 갱신 후 반영(앵커 번호 고정).
6. 신규 외부 의존성(`wxt`, `zod`, `@jridgewell/trace-mapping`, `@modelcontextprotocol/sdk`, React/Tailwind) 버전 업데이트로 빌드 파손 → `pnpm-lock.yaml` 고정 + `THIRD_PARTY_NOTICES.md` 동기화.

### 9.4 환경
- macOS(zsh), 작업 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`(루트 설정 파일·`docs/intent/`만 존재), 연동 저장소 `/Users/dev-juhee/dev-Joy/zAgentSet`, `node v22.22.0`, `pnpm 10.26.1`, Chrome Extension Manifest V3(`WXT`, `world: 'MAIN'`), React 16.8~19+ · Vite/Next.js dev, 검증 대상 OS macOS·Windows(네이티브/WSL).

### 9.5 인계 충실성 대조표 (맥락 인벤토리 11범주)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1 원 요구·출처 | §2 Step 1~9 | 통과 |
| ② 문제·영향 | `## 문제` | §1 배경 및 문제, §2 범위 | §5 리스크·파급 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-01~FR-14, §8 AC-01~AC-13 | §3 태스크 매핑 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` | §3.1(±0 확인 `경로:라인`), §3.2 | §2 Step별 대상 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-01~NFR-08, §6.2·§6.4, §7 | §5 리스크·파급 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-19:` | §9.1 | §5 리스크·파급 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 리스크·파급 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `D-n` 폐기 대안, `## 제약` 명명·정규화 | §6.2(명명), §6.1.8(코드), §7 | §5 리스크·파급 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-07, §9.4 | §2 Step 1, §4 검증 계획 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`- 없음`), `## 제약` | §9.2 가정 A-01~A-05 + 확정 A-06~A-12(2026-12-04 사용자 승인·결정·검증 결함 반영), §10 | §5 리스크·파급 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1 인계 요약, §9.5 모의 독해 | §3 태스크 매핑, §6 실행 흐름 | 통과 |

- **원문 보존 확인**: 수치(`19520`, `19520~19529`, `0600`, `line ± 5`, `2,000ms`, `maxNodes = 250`, `maxDepth = 40`, 40자·5개), 명령(`pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build`, `lsof`/`Get-NetTCPConnection`/`wslpath`), `경로:라인`(§3.1 ±0 재확인), 버전(`node v22.22.0`, `pnpm 10.26.1`, React 16.8~19+, `es2023`) 원문 유지.
- **모의 독해 판정**: 통과 — 새 세션이 본 `spec.md`(§6 단일 계약·§6.6 경로 알고리즘·§8 AC)와 `plan.md`(Step 1~9·검증·롤백)만 읽고 T-02부터 모노레포·`@csspicker/shared`·데몬·MCP·Extension 코어를 추가 질의 없이 구현·검증할 수 있으며, ②③ 범위는 §2·§6.8로 명확히 배제된다.

## 10. 미해결 질문 (Open questions)
- 없음
