---
id: INT-20261204-014556
title: CSSPicker 코어 — 모노레포·공유 계약 SSOT·Local Bridge 데몬·Source Map·MCP 프록시
status: planned
priority: P2
created: 2026-12-04
updated: 2026-12-04
updated_at: 2026-12-04T01:50:51+09:00
---

# Intent: CSSPicker 코어 — 모노레포·공유 계약 SSOT·Local Bridge 데몬·Source Map·MCP 프록시

## 문제 (Problem)
- 기존 `z_skill_domirror`는 CSS 파일 위치(`source.file:line`) 중심 구조라 React(16.8~19+) + MUI·Ant Design·shadcn/ui(Tailwind)·CSS-in-JS 환경에서 `node_modules` 보호 영역(E-10) 또는 `before.authored === null`(E-3)에 귀결되어 자동 소스 반영이 대부분 `skipped`된다.
- React 19에서 `fiber._debugSource`가 제거되고 `fiber._debugStack`으로 대체되어 기존 Fiber 소스 위치 탐색이 깨지며, MUI v5/v6(unlayered Emotion) 환경에 `@layer`로 override하면 CSS Cascade Layers 스펙상 unlayered CSS가 모든 `@layer`보다 우선해 스타일이 적용되지 않는다.
- 데몬 `cwd`가 대상 앱 프로젝트 루트와 달라 경로를 잘못 찾고, 다중 dev 서버(`localhost:3000`/`localhost:5173`)·번들러별 경로 포맷·`pnpm` symlink·WSL 혼합 경로·HMR 라인 드리프트·모노레포 동명 파일(`Button.tsx`)로 잘못된 파일/라인을 수정하거나 타 프로젝트 `pending`을 오수신할 위험이 있다.
- 공유 계약이 intent별 스키마 버전 슬롯(`v1.1`~`v1.4`)으로 쪼개지고 `000207/spec.md §6` 마스터를 6개 intent가 순환 참조해 구현 단계에서 스키마·경로 충돌과 드리프트가 발생했다.

## 제안 결과 (Proposed outcome)
- `pnpm workspace + TypeScript` 모노레포(`packages/shared`, `packages/extension`[WXT], `packages/daemon`, `packages/mcp-server`)와 확정 도구 스택(`WXT`, `@jridgewell/trace-mapping`, `@modelcontextprotocol/sdk` `stdio`, `zod` in `packages/shared`, `React + Tailwind + 순수 CSS 3D`, `Playwright --load-extension`)이 구성되고 `pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build`가 Exit 0으로 통과한다.
- `packages/shared`(`zod`)가 **단일 스키마 버전**의 유일한 공유 계약 SSOT로 `PendingChange`·`ChangeStatus`·`ReactTarget`·`StyleContext`·`CssDeclarationDiff`·`SourceLocation`·`ProjectRootBinding`·`Layer3D*`·브리지 HTTP/WS·MCP 계약과 정규화 유틸(`normalizeOriginKey`, `file:line:column` 포맷터, `realpath` E-10 판정), 큐 상태 머신(`draft → pending → claimed → applied | skipped`)을 제공하고 ②·③ intent는 이를 참조만 한다.
- Extension `MAIN` world가 React 16.8~19+ Fiber에서 소유 사용자 컴포넌트 `file:line:column`(`_debugSource` / `_debugStack` + Source Map 역매핑 / `_debugOwner` 사용자 코드 스냅)과 `styleContext.recommendedEdit`를 산출해, CSS 파일 위치 중심이 아닌 **컴포넌트(Fiber 소유 컴포넌트 `file:line:column`) 중심 반영**의 입력 데이터를 제공한다.
- Local Bridge 데몬(`127.0.0.1:19520` 기본·`19520~19529` 자동 할당, `~/.csspicker/runtime.json`, `Host`/`Origin` + `X-CSSPicker-Token` 이중 검증, 1회 페어링)이 Source Map 역매핑·Origin↔`projectRoot` 3단 확정·경로 정규화·코드 앵커 `confidence` 판정·`workspaceRoot` 격리 큐를 수행하고, 경량 MCP `stdio` 프록시가 `list_pending_changes`·`mark_changes_applied`·`get_screenshot`(선택)을 노출한다.
- Extension 연결 계층이 MV3 30초 유휴 종료·엄격한 CSP(`script-src 'self'`)·`iframe`(Storybook) 환경에서도 장수명 WS(SidePanel/Offscreen)·지수 백오프 재연결·`list_pending_changes` 재동기화로 `applied`/`skipped` 이벤트를 유실 없이 전달한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Vite/Next.js dev 환경에서 React(16.8~19+) UI/CSS를 브라우저에서 수정해 `zAgentSet` 에이전트로 소스 반영하려는 개발자(다중 dev 서버·`pnpm` 모노레포·macOS/Windows(네이티브·WSL) 포함).
- 시스템: `/Users/dev-juhee/dev-Joy/CSSPicker` 루트(`pnpm-workspace.yaml` 패턴 `packages/*`·`apps/*`, `examples/*` 제외, 루트 `package.json` `lint`/`typecheck`/`test`/`build` + `oxlint`·`typescript`·`vitest` devDependencies).
- 시스템: `packages/shared`(`@csspicker/shared`, `zod` `src/schemas/`), `packages/daemon`(`@csspicker/daemon`, HTTP/WS 브리지·보안 미들웨어·`GET /pair`·Source Map 역매핑기·경로 해석기·앵커 검증기·큐 스토어), `packages/mcp-server`(`@csspicker/mcp-server`).
- 시스템: `packages/extension` 코어 계층 — `wxt.config.ts`, `entrypoints/main-world.content.ts`(Fiber 탐지·스타일 시스템 감지·코드 지문 수집), `entrypoints/content.ts`(ISOLATED nonce 중계), `entrypoints/background.ts`(단발 HTTP 라우팅·`captureVisibleTab` 라우팅), SidePanel/Offscreen WS 클라이언트·페어링 모듈(UI 화면은 ② 소관).
- 소비자: ② `INT-20261204-014557`(Extension UI·편집), ③ `INT-20261204-014558`(Fixture E2E·`z_skill_csspicker`)이 본 계약을 참조한다.

## 제약 (Constraints)
- React 16.8~19+ 전 버전 커버: React 16.x `__reactInternalInstance$`, React 17~19 `__reactFiber$`, React 16~18 `fiber._debugSource`, React 19+ `fiber._debugStack` + Source Map 역매핑(RSC `fiber._debugInfo`).
- UI/CSS 생태계 비종속: MUI(v5/v6 unlayered 및 v6.4+/v7 `enableCssLayer`), Ant Design v5(`@ant-design/cssinjs`·`StyleProvider layer`), shadcn/ui(Tailwind v3/v4), Mantine/Chakra/Styled-Components/CSS Modules/Plain CSS.
- 공유 계약은 `packages/shared` 단일 스키마 버전 하나로만 정의하며 intent별 버전 슬롯(`v1.1`~`v1.4`) 신설·타 intent 내 타입 재정의를 금지한다(`z.infer`로 TS 타입 파생).
- 공통 명명·정규화: 데몬 바인딩 `127.0.0.1` 고정(`localhost`·`0.0.0.0` 바인딩 금지), `normalizeOriginKey`는 `localhost:<port>`와 `127.0.0.1:<port>`를 `http://127.0.0.1:<port>` 동일 키로 취급, 소스 위치 표기는 `file:line:column`(1-based, `ownerFile:line` 금지), E-10 판정은 `fs.realpathSync()` 기준.
- 통신 경로 강제: `MAIN world → ISOLATED world (postMessage nonce 검증) → Service Worker / SidePanel → 127.0.0.1 로컬 데몬`(MAIN에서 데몬 직접 `fetch`/`WebSocket` 금지), MV3 Background Service Worker에 장수명 WebSocket 유지 금지.
- 인라인 `<script>` 동적 주입 금지 — WXT `wxt.config.ts`의 정식 `world: "MAIN"` + `all_frames: true` 등록만 사용, 수동 `manifest.json` 미사용.
- 데몬 `process.cwd()`를 대상 프로젝트 루트로 가정·사용 금지, 최종 파일은 `projectRoot` 내부 실존(`fs.existsSync()` + `fs.realpathSync()`) 검증 필수, 2순위 포트 조회는 로컬 dev 포트(`127.0.0.1`/`localhost`/`::1`) 읽기 전용 조회만 허용.
- `~/.csspicker/runtime.json`은 `0600`, `token`은 로그·표준출력·커밋·`mcp-servers.json`에 평문 노출 금지. 파일 인코딩 UTF-8 No BOM·순수 LF(CR 0건), 신규 외부 오픈소스 도입 시 `THIRD_PARTY_NOTICES.md` 고지.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: CSSPicker(React 16.8~19+ · MUI/AntD/shadcn/ui · Vite/Next dev용 Chrome Extension) 설계를 기존 7개 intent에서 3개(코어 / Extension UI·편집 / Fixture E2E·`z_skill_csspicker`)로 통합 재작성하고, `z_skill_domirror`를 `z_skill_csspicker`로 대체하며 domirror 실패 지점(E-3 `before.authored === null`, E-10 `node_modules` 보호 영역)을 보완한다. (출처: 대화 요청 — 사용자 지시, 이관 원본: 커밋 `4495a75` 스냅샷)
- D-01: 공통 실행 순서(5단계 로드맵): 1단계 3개 intent 재구성 및 spec/plan 작성 → 2단계 코어 Vertical Slice(`pnpm` 모노레포 + `packages/shared` `zod` 계약 + Local Bridge 데몬 + MCP `stdio` 프록시 + macOS + Windows(네이티브·WSL) 경로 탐색 코어 + 미니 Fixture 2개 Vite React 19/Next 15 검증) → 3단계 Chrome Extension 2D Pick & `zAgentSet` E2E 완성(`mcp-servers.json` + `z_skill_csspicker`) → 4단계 3D 레이어 뷰 얹기(`captureVisibleTab` 베이스 스크린샷 + 래퍼 접기 + Spotlight 딤 + 전체 Overlay 확대) → 5단계 Fixture 4종 + macOS·Windows(네이티브/WSL) 실환경 E2E 크로스 검증 및 사용자 승인 후 `zAgentSet` `update.sh` 배포 — 근거: 코어 계약·브리지·경로 탐색·Fixture 검증을 선행하고 3D 뷰와 배포를 단계적으로 적층해 회귀 리스크 최소화 / 폐기 대안: 3D 뷰부터 우선 구현하거나 Fixture 없이 실앱에서만 수동 디버깅
- D-02: 분해 — 그룹 1/3: 모노레포·도구 스택·공유 계약 SSOT·큐 상태 머신·명명/정규화·Fiber 소스 위치/스타일 시스템 감지·Local Bridge 데몬·보안/멀티탭·Source Map·경로 3단 확정/정규화·코드 앵커·`workspaceRoot` 격리·MCP 프록시·MV3 연결 복원력/CSP/iframe/디스커버리 묶음, 근거: 사용자 지시(3개 구조) + ③ 동일 변경 단위(`packages/shared`·`packages/daemon`·`packages/mcp-server` 공유 계약) ④ 의존(②③이 본 계약 없이 단독 완료 불가) / 폐기 대안: 기존 7개 분산 유지 또는 단일 intent
- D-03: 공유 계약은 `packages/shared` **단일 스키마 버전**으로 통합하고 기존 intent별 확장 슬롯(`v1.1` 경로·앵커, `v1.2` 3D, `v1.3` 엣지·보안, `v1.4` 에디터 Diff)을 폐지해 해당 필드(`fingerprint`·`verification`·`origin`·`rawFile`·`ProjectRootBinding`·`SourceConfidence` / `Layer3DSnapshot`·`Layer3DNode`·`WrapperCluster`·`Layer3DViewState`·`CameraPreset`·`slotSelector` / `viewportWidth`·`colorScheme`·`pseudoState`·`cssVariables`·`matchedToken`·`tabId`·`pageUrl` / `instanceCount`·`changes`·`rawCss`·`note`)를 본 intent 단일 정의로 이관한다 — 근거: `000207/spec.md §6` 마스터-6개 참조 순환과 버전 파편화 제거 / 폐기 대안: intent별 버전 슬롯 유지 또는 각 intent 독립 인터페이스 재정의
- D-04: 소스 위치 탐지는 `MAIN` world Fiber(`__reactFiber$`/`__reactInternalInstance$`) + `_debugSource`(React 16~18) / `_debugStack` + Source Map 역매핑(React 19+) + `_debugOwner` 사용자 코드 스냅으로 수행하고 CSS 파일 위치(`source.file:line`) 대신 Fiber 소유 컴포넌트 `file:line:column`을 반영 기준으로 삼으며, Fiber 미탐지 시 `fiberKey: 'unknown'`·`location.source: 'unresolved'`·`warning(code: 'react-fiber-not-found')`, 역매핑 실패(`.map` 미존재·CORS·`webpack-internal://`/`/@fs/...` 해석 실패) 시 크래시 없이 원본 번들 좌표 보존 + `warning(code: 'sourcemap-unresolved')` — 근거: React 19 `_debugSource` 제거 대응, 제로 설정 동작, domirror E-10·E-3 `skipped` 구조적 한계 해소 / 폐기 대안: `_debugSource` 단일 의존, 빌드 플러그인 필수 강제, CSS 파일 위치 중심 반영 유지
- D-05: 스타일 시스템 감지(`document.styleSheets`의 `CSSLayerStatementRule`/`CSSLayerBlockRule` + DOM 시그니처, 자기 `<style id="__csspicker_preview__">`·Shadow DOM Overlay 제외, CORS `SecurityError` try/catch 격리)로 `styleContext.recommendedEdit`를 분기한다: Tailwind/shadcn → JSX `className`, unlayered MUI → `sx`/`slotProps`(`'mui-sx-or-slotprops'` 강제, `'css-layer-override'` 금지), `@layer` 활성 라이브러리 → `@layer overrides`, CSS Modules → 원본 `.module.css`, Plain CSS → 원본 CSS — 근거: MUI v5/v6 unlayered Emotion이 모든 `@layer`보다 우선하는 Cascade Layers 스펙 / 폐기 대안: 모든 UI 라이브러리를 `@layer` 파일로 일괄 override
- D-06: `before.authored === null`(CSS-in-JS/Tailwind)이어도 `reactTarget.location`과 `styleContext.recommendedEdit`가 유효하면 skip하지 않고 JSX `className` 또는 `sx`/`slotProps` 편집으로 진행하며 둘 다 불충분할 때만 `skipped` — 근거: domirror E-3 한계 보완 / 폐기 대안: `null`이면 일괄 `skipped(판단 필요)`
- D-07: E-10 보호 영역은 `fs.realpathSync()` 기준 판정 — `node_modules/@scope/ui` → `packages/ui` 워크스페이스 symlink는 사용자 코드(`isUserCode: true`), `realpath`가 실제 `node_modules` 패키지이거나 외부 경로인 경우에만 `warning(code: 'protected-area')` 후 `skipped`(`node_modules` 직접 수정 금지) — 근거: `pnpm` symlink 오판 방지 + domirror E-10 정책 계승 / 폐기 대안: 경로 문자열 `node_modules` 포함 여부 단순 판정
- D-08: 큐 상태 머신 `draft`(Extension) → `pending`(데몬) → `claimed`(데몬+에이전트, SidePanel Undo 잠금, 타임아웃/명시 해제 시 `→ pending`) → `applied` | `skipped`(종결, WS `change:applied`/`change:skipped`(`reason` 포함) 푸시) — 근거: 유령 프리뷰·에이전트 처리 중 Undo 경쟁 방지 / 폐기 대안: `pending`/`applied` 2상태
- D-09: 별도 Local Bridge 데몬 + 경량 MCP `stdio` 프록시로 분리 — 데몬 `127.0.0.1:19520` 기본(`CSSPICKER_PORT` 재정의, 충돌 시 `19520~19529` 자동 할당) 후 `~/.csspicker/runtime.json` `{ pid, port, token }` `0600` 원자 기록 — 근거: Vite(`/@fs/...`)·Next(`/_next/static/...`, `webpack-internal://`) Source Map 해석 안정성과 Extension 로컬 파일 비접근 제약 / 폐기 대안: 브라우저 내 Source Map 파싱, MCP `stdio` 자동 기동 시 브리지 동시 오픈, 하드코딩 단일 포트
- D-10: 보안·인증(A5) — 1차 `Host: 127.0.0.1:<port>` 불일치 `403`(DNS rebinding 차단), 2차 구간별 토큰: ① MCP 프록시는 `runtime.json` 자동 로드 + `X-CSSPicker-Token` ② Extension은 최초 1회 페어링(데몬 출력 토큰 붙여넣기 또는 `http://127.0.0.1:<port>/pair` 원클릭 복사) → `chrome.storage.local` 저장 → `X-CSSPicker-Token` + `Origin: chrome-extension://<id>` + `Host` 이중 검증(WS는 핸드셰이크/서브프로토콜 인증), 비허용 `Origin` `403`·토큰 불일치/누락 `401`(재기동 `401` 시 "재페어링 필요" 배너 상태 반환), ISOLATED 브리지는 `__CSSPICKER_MSG__` 네임스페이스 + 세션 `nonce` + `event.source === window` + `event.origin` 불일치 메시지 폐기 — 근거: 악성 웹페이지의 로컬 데몬 무단 접근 차단 / 폐기 대안: `Origin` 단독 검증, MAIN world 직접 `fetch`, Extension의 `runtime.json` 직접 읽기 가정
- D-11: 멀티 탭 격리(A5) — 각 `PendingChange`에 `tabId`/`origin`/`pageUrl` 태그를 부여하고 `chrome.tabs.onRemoved` 시 해당 `tabId`의 미전송 `draft`·debugger 세션 정리 — 근거: 동일 Origin 다중 탭(`tabId: 101`/`102`) 혼선 방지 / 폐기 대안: Origin 단위 공유 큐
- D-12: Origin(`normalizeOriginKey`) ↔ `projectRoot` 3단 확정 — ① 절대경로(`_debugSource.fileName`·Vite Source Map `sources`) `fs.realpathSync()` 후 워크스페이스 루트(`pnpm-workspace.yaml`/`.git`/`workspaces` 선언 루트 `package.json`) 역산 ② 포트 리스닝 프로세스 `cwd` 조회(macOS + Windows[네이티브 PowerShell/CIM·WSL] 2단계 코어 필수 + Linux `lsof`/`ss` 공통 코드 경로 최소 지원) + `workspaceRoot` 교차 확인 ③ Extension UI 수동 바인딩(`Project: /Users/.../MyApp [변경]`) — 근거: 다중 dev 서버, Next 상대경로 포맷, `packages/ui/package.json` 조기 중단 방지 / 폐기 대안: 데몬 `process.cwd()` 단일 가정, 가장 가까운 `package.json` 중단, 프로젝트마다 데몬 수동 실행
- D-13: 경로 정규화기 — Query/Hash(`?t=...`, `?v=...`, `#...`), Vite `/@fs/` → `/`, Next Webpack `webpack-internal:///(app-pages-browser)/./`·`webpack://_N_E/./`, Next Turbopack `[project]/`, WSL 혼합(`/home/...`·`/mnt/c/...` ↔ `\\wsl$\<distro>\...`·`C:\...`), `\`↔`/` 혼용을 일괄 정제 후 `pnpm-workspace.yaml`/`workspaces`(`apps/*`·`packages/*`) 하위 후보 매칭, WSL distro 미식별 시 추측 금지(`rootResolutionSource: 'unresolved'` → 교차 확인/수동 바인딩 폴백), OS 조회 도구 실패·`EACCES`·타임아웃(2,000ms) 시 `null` 폴백(데몬 크래시 금지) — 근거: 번들러·WSL·모노레포 경로 포맷 불일치 해소 / 폐기 대안: 번들러별 하드코딩 단일 규칙, symlink 미정규화 단순 결합
- D-14: 코드 앵커 — Extension이 클릭 시점 지문(`ownerComponentName`, `jsxTagHint`, 정적 `className` 일부, 텍스트 스니펫)을 수집하고 데몬이 `line ± 5`(파일 경계 `[1, totalLines]` 클램핑)를 읽어 `confidence`를 `exact`/`anchored`(단일 유일 일치, `matchCount === 1`, `lineDelta`)/`ambiguous`(일치 0건·복수 일치·파일 미존재·`line-out-of-range`·`path-outside-project-root`·`non-local-origin`·지문 부족·동명 파일 복수 일치 시 `candidateFiles` 기록)로 산출 — 근거: HMR·이전 수정 라인 드리프트와 동명 파일 오수정 방지 / 폐기 대안: `file:line` 숫자만 신뢰한 무검증 덮어쓰기
- D-15: `list_pending_changes(args?: { limit?: number; workspaceRoot?: string; claim?: boolean })`의 `workspaceRoot`는 데몬 쿼리 단계의 프로젝트 단위 격리 필터 키로 동작(프로젝트 A 호출 시 `localhost:5173` 프로젝트 B 항목 완전 제외), `mark_changes_applied(args: { ids: string[]; skipped?: Array<{ id: string; reason: string }> })`, `get_screenshot(args: { screenshotId: string })`(선택) — 근거: 타 저장소 변경 오반영·오선점 차단 / 폐기 대안: 전체 `pending` 반환 후 에이전트 사후 필터링
- D-16: 데몬 HTTP/WS 엔드포인트 — `GET /health`(`{ ok, version, pendingCount, claimedCount }`), `GET /pair`, `POST /changes`(역매핑 후 `pending`), `GET /changes/pending`(`claim=true` 시 `claimed` 전이 + `change:claimed` 푸시), `POST /changes/applied`(요청 `{ ids, skipped? }` / 응답 `{ appliedIds, skippedIds, notFoundIds }`), `POST /screenshots`·`GET /screenshots/:id`(선택), `WS /ws` — 데몬 미기동 시 MCP 프록시는 `runtime.json` 미존재·`ECONNREFUSED`를 데몬 미기동 안내 + 실행 명령의 구조화 오류로 반환 — 근거: 원 `000207/spec.md §6.5~§6.6` 확정 계약 이관 / 폐기 대안: (해당 없음)
- D-17: MV3 연결 복원력 — 장수명 WS 호스트는 SidePanel 페이지(또는 Offscreen Document)로 두고 단절/재오픈 시 지수 백오프 재연결 + `list_pending_changes`(`GET /changes/pending`) 재동기화로 종결 항목을 복구하며, `runtime.json` 자동 디스커버리는 Node MCP 프록시↔데몬 구간에만 적용(Extension은 기본 포트 `19520`·UI 설정 포트 + 페어링 토큰) — 근거: MV3 30초 유휴 종료로 `applied` 푸시 유실 방지 / 폐기 대안: Background Service Worker 내 WS 유지
- D-18: WXT 구조 — `wxt.config.ts`(`permissions: ['sidePanel', 'activeTab']`, `optional_permissions: ['debugger']`, `side_panel`, `host_permissions`), `entrypoints/background.ts`, `entrypoints/sidepanel/`, `entrypoints/content.ts`, `entrypoints/main-world.content.ts`(`world: 'MAIN'`, `all_frames: true`) — 근거: 수동 `manifest.json` 드리프트 제거 및 CSP(`script-src 'self'`)·`iframe`(Storybook) 지원 / 폐기 대안: 수동 `manifest.json` + `src/background`·`src/sidepanel` 수동 번들, 인라인 `<script>` 주입
- D-19: 확정 답변 이관 — 패키지 매니저 `pnpm workspace + TypeScript`, Phase 1 MVP는 제로 설정(Chrome Extension + Source Map 역매핑) 완결·Vite/Next dev 플러그인(`data-cp-src` 주입)은 후속 분리, 2순위 `cwd` 조회 OS 범위는 macOS + Windows 필수·Linux 최소(2026-12-04 답변) — 근거: 기존 `000207`·`001332` 미해결 질문 확정분 / 폐기 대안: npm/bun workspace, MVP에 dev 플러그인 포함
- 참조: `/Users/dev-juhee/dev-Joy/CSSPicker/AGENTS.md` (`§1~§3`) 검증 명령 `pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build`, UTF-8 No BOM·LF, `THIRD_PARTY_NOTICES.md`, Spec/Plan Gate 규약
- 참조: `/Users/dev-juhee/dev-Joy/CSSPicker/tsconfig.base.json` `strict: true`, `erasableSyntaxOnly: true`, `verbatimModuleSyntax: true`
- 참조: `/Users/dev-juhee/dev-Joy/CSSPicker/.oxlintrc.json` `react`, `typescript`, `oxc` 플러그인
- 참조: `/Users/dev-juhee/dev-Joy/zAgentSet/src/mcp/mcp-servers.json` 하네스 중립 MCP 레지스트리(`command`/`args`/`env` 또는 `url`)
- 참조: `/Users/dev-juhee/dev-Joy/zAgentSet/src/roles/zAgent-code-implementer.md` 최소 수정·검증 루프 구현 계약
- 참조: `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_domirror/SKILL.md` CSS 파일 위치(`source.file:line`) 중심 반영 구조와 E-3·E-10 `skipped` 한계(보완 요구 원천)
- 참조: `git show 4495a75:docs/intent/planned/INT-20261204-000207-csspicker-initial-architecture/intent.md` (및 동 폴더 `spec.md §3.1·§4·§6·§7`, `plan.md`) 이관 출처 — 모노레포·WXT·공유 계약·큐·보안·MCP
- 참조: `git show 4495a75:docs/intent/planned/INT-20261204-001332-source-path-resolution-and-anchor-verification/intent.md` (및 `spec.md §6·§7`) 이관 출처 — 경로 3단 확정·정규화·앵커·`workspaceRoot` 격리
- 참조: `git show 4495a75:docs/intent/planned/INT-20261204-003704-runtime-edge-cases-and-bridge-security/intent.md` (A5) 및 `git show 4495a75:docs/intent/planned/INT-20261204-011547-mv3-connection-resilience-and-daemon-discovery/intent.md` 이관 출처 — 보안·멀티탭·MV3 복원력·CSP/iframe·디스커버리(DOMirror 공존 부분 폐기)
- 범위 밖·전제: 프로덕션 난독화 번들(Source Map 비활성) 역추적, 원격 서버(로컬 소스 없음) 자동 매핑, Non-React 프레임워크(Vue/Svelte/Angular), 크로스-오리진 sandboxed iframe, Chrome Web Store 배포 자동화, Vite/Next dev 플러그인은 범위 밖이며 로컬 소스가 있는 Vite/Next dev(Source Map 활성)를 전제한다. Extension UI 화면 동작은 ②, Fixture·E2E·스킬은 ③ 소관.
- 환경·재현: macOS(zsh), 작업 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`(루트 설정 파일·`docs/intent/`만 존재), 연동 저장소 `/Users/dev-juhee/dev-Joy/zAgentSet`, `node v22.22.0`, `pnpm 10.26.1`, Chrome Extension Manifest V3(`WXT`, `world: 'MAIN'`), React 16.8~19+ · Vite/Next.js dev, 검증 대상 OS macOS·Windows(네이티브/WSL)
- 인계 지시: 다음 세션은 `z_skill_intent_to_specplan`으로 본 intent의 `spec.md`·`plan.md`를 먼저 산출(②③보다 선행 — 계약 SSOT)하고, Spec/Plan Gate 통과 후 사용자 명시 지시로 2단계 T-02부터 착수한다. 원문 상세 스키마 필드 정의는 `git show 4495a75:.../INT-20261204-000207-csspicker-initial-architecture/spec.md §6.4`를 단일 버전으로 병합해 재사용한다.
- 관련 intent: INT-20261204-014557, INT-20261204-014558

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [ ] T-01 [P2] 1단계: `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 산출(단일 스키마 버전 계약 명세 포함)
- [ ] T-02 [P2] 2단계: 모노레포 초기화(`pnpm-workspace.yaml` `packages/*`·`apps/*`·`examples/*` 제외, 루트 `package.json` 스크립트·`oxlint`·`typescript`·`vitest`) (depends: T-01)
- [ ] T-03 [P2] 2단계: `packages/shared` 단일 버전 `zod` 스키마·`normalizeOriginKey`·`file:line:column` 포맷터·`realpath` E-10 판정·큐 상태 머신 + 단위 테스트 (depends: T-02)
- [ ] T-04 [P2] 2단계: `packages/daemon` 바인딩·포트 자동 할당·`runtime.json`·`Host`/`Origin`/토큰 보안·`/pair`·HTTP/WS 엔드포인트·큐 스토어·멀티탭 태그 (depends: T-03)
- [ ] T-05 [P2] 2단계: Source Map 역매핑기(`@jridgewell/trace-mapping`) + 경로 정규화기 + Origin↔`projectRoot` 3단 확정(macOS + Windows(네이티브·WSL) 필수, Linux 최소) (depends: T-04)
- [ ] T-06 [P2] 2단계: 코드 앵커 `line ± 5` `confidence` 판정 + `workspaceRoot` 격리 필터 (depends: T-05)
- [ ] T-07 [P2] 2단계: `packages/mcp-server` MCP `stdio` 프록시(`list_pending_changes`·`mark_changes_applied`·`get_screenshot`, `ECONNREFUSED` 진단) (depends: T-04)
- [ ] T-08 [P2] 2~3단계: Extension 코어 계층 — `wxt.config.ts`(`world: 'MAIN'`, `all_frames: true`), MAIN Fiber 소스 위치 탐지·스타일 시스템 감지·코드 지문 수집, ISOLATED nonce 중계, SidePanel/Offscreen WS 클라이언트(지수 백오프·재동기화)·1회 페어링 + React 16.8~19+·스타일 시스템 합성 Fixture 단위 테스트 (depends: T-03)
- [ ] T-09 [P2] 2단계: 코어 Vertical Slice 통합 검증(`pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build` Exit 0, `POST /changes` → `list_pending_changes` → `mark_changes_applied` 통합 테스트) (depends: T-06, T-07, T-08)
