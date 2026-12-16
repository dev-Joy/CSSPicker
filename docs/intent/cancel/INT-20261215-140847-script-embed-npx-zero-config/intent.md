---
id: INT-20261215-140847
title: <script src> Shadow DOM 인스펙터 번들 주입 모드 및 npx 원커맨드 Zero-Config 배포
status: cancel
priority: P2
created: 2026-12-15
updated: 2026-12-16
updated_at: 2026-12-16T17:30:08+09:00
---

# Intent: <script src> Shadow DOM 인스펙터 번들 주입 모드 및 npx 원커맨드 Zero-Config 배포

## 문제 (Problem)
- 현재 CSSPicker는 모든 패키지가 `private: true`이며(`package.json:1-9`) Chrome Extension(`chrome.sidePanel`, `chrome.debugger`, `chrome.storage.session`, `chrome.tabs`/`chrome.runtime`)과 데몬·MCP를 개별 빌드·수동 로드·페어링·수동 MCP 호출까지 거쳐야 해서 다단계 절차가 사용성을 크게 떨어뜨리고(온보딩 마찰 심화), Chromium 외 브라우저(Safari·Firefox 등)에서는 사용할 수 없다.
- 또한 데몬이 `Origin: chrome-extension://...`만 허용하고 정적 JS 서빙 라우트가 없어(`<script src="http://127.0.0.1:.../inspector.js">` 불가) 설치·설정 과정을 최소화한 원커맨드 실행이 불가능하다.
- (2026-12-16 재정의) 현행 진입 절차(빌드·데몬 별도 실행·Extension 로드·60초 페어링·재페어링)는 실사용되지 않는다("아무도 안 쓴다"). 대안으로 구현된 `npx csspicker`는 npm 미배포(레지스트리 404)·전역 bin 부재로 README 안내대로 실행할 수 없고, `@csspicker/vite-plugin`은 `data-source` 변환만 수행해 인스펙터를 주입하지 않으며, 데몬 Host 검증은 `127.0.0.1:<port>`만 허용해 `http://localhost:49152/inspector.js`가 `403`이다.

## 제안 결과 (Proposed outcome)
- 설치·설정·적용 과정을 최소화해 누구나 즉시 쓸 수 있는 단순한 사용성(Zero-Config)을 최우선 목표로, `@csspicker/extension` 코어(`lib/overlay`, `lib/pick`, `lib/fiber`, `lib/preview`, `lib/diff`, `lib/plain-controls`, `lib/edit-store`, `components/*`)를 페이지 내 Shadow DOM 플로팅/도킹 패널 단일 IIFE 번들(`inspector.iife.js`)로 빌드하고 데몬 정적 서빙 + 루프백 Origin/CORS 허용으로 `<script src>` 한 줄 실행을 지원한다.
- 이를 단일 `npx` 패키지(tsup/esbuild, 목표 500KB 미만)로 묶어 Dev Server 래핑(`createServer` + `transformIndexHtml` 스크립트 자동 주입)·`/__csspicker/*` same-origin 프록시 서빙(서버 측 토큰 자동 첨부)·`init` 설정 자동 패치·단일 고정 포트 + `window.location.origin` 기반 멀티 프로젝트 라우팅을 제공한다.
- (2026-12-16 확정·보정, D-04) **누구나 쉽게 — script 한 줄**: 데몬을 명령 1개로 띄우고(기동 시 붙여넣을 `<script>` 스니펫 안내 출력), 대상 페이지 HTML에 프레임워크와 무관하게 `<script src="http://127.0.0.1:49152/inspector.js"></script>`(localhost 표기 허용) 한 줄만 넣으면 인스펙터 패널이 뜬다(Extension·페어링·토큰 입력 불필요, Vite/CRA/Next/정적 HTML 등 루프백 dev 서버 어디서나). 첫 검증 대상은 `/Users/dev-juhee/dev-Joy/teraplan`이며 teraplan `vite.config.ts`에 dev 전용(`apply: 'serve'`) 인라인 플러그인(`transformIndexHtml`로 `<script src="http://127.0.0.1:49152/inspector.js"></script>`를 `<head>`에 주입) 추가 방식으로 적용해 배포 산출물 잔존 0을 보장하고 검증 후에도 유지한다(D-07). `@csspicker/vite-plugin` 자동 주입은 보조(편의) 경로로 격하한다.

- (2026-12-16 추가, D-08) **다른 프로젝트도 원커맨드 온보딩**: CSSPicker 루트에서 `pnpm csspicker <project-dir>` 하나만 실행하면 대상 Vite 프로젝트의 `vite.config.*` 자동 패치(기존 `init` 패치 로직 재사용·멱등, `index.html` 미수정) → 데몬 자동 기동/재사용 → 대상 프로젝트 dev 서버 실행 → 브라우저에서 인스펙터 자동 표시까지 한 번에 처리한다. npm 미배포 상태에서 루트 로컬 실행이며 대상 프로젝트에 별도 패키지 설치가 필요 없다.

## 영향 사용자 및 시스템 (Affected users and systems)
- `@csspicker/extension`(IIFE 번들 엔트리·Shadow DOM 플로팅/도킹 패널·인메모리 메시징 어댑터), `@csspicker/daemon`(`packages/daemon/src/security.ts:36,46-70`, `packages/daemon/src/server.ts:234-240`, 정적 번들 서빙·루프백 CORS·origin 라우팅), `@csspicker/shared`(`packages/shared/src/constants.ts:2-4` 포트 정책), 신규 CLI/배포 번들 패키지.

## 제약 (Constraints)
- `chrome.debugger` 기반 기능(Light/Dark·Mobile 390 CDP 에뮬레이션, `packages/extension/lib/debugger/preview-emulation.ts:9-80`)은 일반 페이지 스크립트에서 동작 불가하므로 기능 미지원 안내 또는 숨김 처리하고 `:hover` 고정은 기존 `stylesheet-clone` 폴백(`packages/extension/components/EditPanel.tsx:41`)만 사용한다.
- 페이지 JS 컨텍스트에서는 `chrome.storage.session` 격리가 약화되므로, ① `npx` Dev 래퍼 기본 경로는 `/__csspicker/inspector.js`·`/__csspicker/api/*`·`/__csspicker/ws` same-origin 프록시에서 서버 측 페어링 토큰을 자동 첨부해 브라우저 토큰 노출·CORS·Mixed Content·CSP(`'self'`) 차단을 제거하고, ② 수동 `<script src="http://127.0.0.1:49152/inspector.js">` 단독 경로는 루프백 `Origin`/`Referer`/`Sec-Fetch-Site` 검증 후 단기 부트스트랩 토큰을 주입해 외부 사이트의 스크립트 로드 탈취를 차단한다.
- 기존 `127.0.0.1` 고정 바인딩 및 토큰 비노출 불변 규칙을 준수한다.
- (D-04) 수동 script 경로는 마스터 페어링 토큰을 브라우저에 노출하지 않고 기존 `/auth/bootstrap` 단기·Origin 귀속 토큰만 사용한다(만료 시 자동 재발급). 데몬 미기동으로 script 로드가 실패해도 대상 페이지를 깨뜨리지 않는다. 기동 안내 출력에 토큰을 포함하지 않는다(페어링 코드는 TTY에서 스니펫 뒤 보조 위치에만 — D-07 ③).
- (D-05) Host 허용 확장은 루프백 `localhost:<port>`·`[::1]:<port>`에 한정하며 비루프백 Host 차단·`127.0.0.1` 바인딩은 불변이다.
- 가능하면 `packages/shared` 공유 계약 변경 없이 구현한다(변경이 필요하면 `AGENTS.md §4-2` 순서로 `INT-20261204-014556` spec §6 선행 갱신).
- teraplan(`/Users/dev-juhee/dev-Joy/teraplan`)에는 `vite.config.ts` dev 전용 인라인 플러그인(`apply: 'serve'`, `transformIndexHtml` script 주입) 추가 외 변경을 하지 않고(`index.html` 직접 수정 금지, `vite build` 산출물에 script 잔존 0), 커밋하지 않으며(원복도 하지 않음), 변경 사실은 사용자에게 보고한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 브라우저에서 개발 중인 F-E DOM 선택·스타일 편집·드래그 이동 변경사항을 로컬 브릿지 경유로 코딩 에이전트에 전달하고, `data-source` 빌드 플러그인·Headless CLI 실행·`<script src>`/`npx` 원커맨드 배포까지 확장하려는 제안 중 CSSPicker 미구현 항목 전체를 분해해 intent로 등록한다. 현행 확장 로드·데몬 수동 실행·페어링·수동 MCP 호출 등 다단계 절차가 사용성을 크게 떨어뜨리므로("사용성이 너무 불편해.. 사용하기 쉽게"), 설치·설정·적용 과정을 최소화해 누구나 즉시 쓸 수 있는 단순한 사용성(Zero-Config)을 최우선 목표로 한다. (출처: 대화 요청) (공통 — INT-20261215-140844)
- D-01: 기존 CSSPicker 구현(Chrome Extension MV3, React 16~19 Fiber + Source Map 역매핑, Local Bridge Daemon `127.0.0.1` 포트 `19520~19529`, MCP stdio 서버 도구 5종, 스타일 편집 UI)은 이미 완료된 기반이므로 재구현하지 않고 미구현 4개 영역만 신규 intent로 분해한다 — 근거: 완료된 기반 기능 중복 구현 방지 및 미구현 영역 집중 / 폐기 대안: 기존 기능 포함 단일 초대형 intent 작성 또는 `<script src>` 단일 항목만 우선 등록. (공통 — INT-20261215-140844)
- D-02: 분해 — 그룹 4/4: `<script src>` 인스펙터 번들·데몬 정적 서빙·npx 원커맨드 래퍼 묶음, 근거: ① 독립 결과·④ 내부 의존(Dev 래퍼가 번들·정적 서빙에 의존) 및 타 그룹 대비 ①~⑤ 독립 / 폐기 대안: `<script src>` 모드와 npx 래퍼를 별도 intent로 분리하거나 전체 4그룹을 단일 intent로 묶음.
- D-03: same-origin 서빙 및 토큰 주입 경로 — `npx` Dev 래퍼는 `/__csspicker/*` same-origin 프록시 + 서버 측 토큰 자동 첨부를 기본으로 하고, 수동 `<script src>` 단독 삽입은 루프백 `Origin`/`Referer`/`Sec-Fetch-Site` 검증 + 단기 부트스트랩 토큰 주입을 병행 지원한다 — 근거: 첫 실행 시 `401`/CORS/Mixed Content/CSP(`'self'`) 차단 해소 및 외부 사이트 토큰 탈취 방어 / 폐기 대안: same-origin 프록시 단독(수동 `<script src>` 미지원) 또는 데몬 직접 서빙 단독(HTTPS/엄격한 CSP 앱 차단).
- 원 요구(2026-12-16 추가·보정): "아무도 안 쓴다" → "script 넣어서 누구나 사용하기 쉽게" — 데몬 1명령 + 프레임워크 무관 `<script src>` 한 줄로 페어링 없이 인스펙터 패널이 떠야 한다. teraplan 검증 삽입은 원복하지 않고 유지(사용자 계속 사용). (출처: 2026-12-16 대화, 사용자 승인·보정 지시)
- D-04 (2026-12-16 보정): 주 진입 경로를 프레임워크 무관 `<script src="http://127.0.0.1:49152/inspector.js"></script>`(localhost 표기 허용) 한 줄 삽입으로 확정 — 무페어링(`/auth/bootstrap` 단기 토큰·만료 자동 재발급), 데몬 1명령 기동(로컬 경로 실행) + 기동 시 script 스니펫 안내 출력(토큰 비노출), 데몬 미기동 시 페이지 무해·가능하면 콘솔 기동 안내 1줄, 루프백 Origin(`localhost`/`127.0.0.1`/`[::1]` 임의 포트) 어디서나 동작. `@csspicker/vite-plugin` `csspicker()` 자동 주입(데몬 자동 기동·same-origin 프록시)은 보조 편의 경로 T-10 [P2]로 격하 — 근거: Vite 외 프레임워크·정적 HTML까지 동일 1줄로 커버하고 npm 미배포 상태에서도 패키지 설치 없이 사용 가능 / 폐기 대안: vite-plugin 1줄을 주 경로로(1차 확정안, Vite 한정·패키지 참조 필요로 격하), CLI 래퍼만 유지(npm 미배포로 진입 불가).
- D-05: 데몬 Host 검증에 루프백 `localhost:<port>`·`[::1]:<port>` 허용(비루프백 차단 유지, `127.0.0.1` 바인딩 불변) — 근거: embed 측 config는 localhost를 루프백으로 허용해 데몬(`127.0.0.1:<port>`만)과 불일치, `http://localhost:49152/inspector.js` `403` / 폐기 대안: 클라이언트가 항상 `127.0.0.1`만 쓰도록 강제(사용자 입력 URL·`[::1]` dev 서버에서 재발).
- D-06: README 시작 안내를 원커맨드 `pnpm csspicker <project-dir>` 우선 + 수동/독립 흐름(`pnpm daemon` + script 한 줄 또는 dev 전용 인라인 플러그인) 병기 기준으로 재작성하고 npm 미배포 상태와 실제 가능한 로컬 실행법을 명시(vite-plugin은 보조 경로로 소개) (D-08에서 원커맨드 우선 + 수동 병기로 구체화) — 근거: 현 README `npx csspicker` 안내는 실행 불가 / 폐기 대안: README 유지 후 npm 배포 대기(배포 일정 미정), 플러그인 1줄 기준 안내(D-04 보정으로 격하).
- D-07 (2026-12-16 사용자 결정): ① teraplan 적용 = teraplan `vite.config.ts`에 dev 전용(`apply: 'serve'`) 인라인 플러그인(`transformIndexHtml`로 `<script src="http://127.0.0.1:49152/inspector.js"></script>`를 `<head>`에 주입) 추가, 배포 산출물 잔존 0·유지·커밋 금지 — 근거: `index.html` 직접 삽입은 `vite build` 산출물에 script가 남음(spec E-9) / 폐기 대안: `index.html` script 1줄(빌드 잔존). ② 데몬 1명령 = 루트 `pnpm daemon`(`scripts/daemon.mjs`). ③ TTY 페어링 코드 자동 발급은 Extension 호환을 위해 유지하되 배너에서 스니펫 뒤 보조 위치에 출력. ④ 기본 스니펫은 `defer` 없음(`<script src="http://127.0.0.1:49152/inspector.js"></script>`). ⑤ `onerror` 콘솔 안내 확장형은 README 선택 안내로만 제공 — 근거: 사용자 결정(2026-12-16) / 폐기 대안: 페어링 코드 발급 제거(Extension 회귀), `onerror` 확장형 기본 스니펫화.
- D-08 (2026-12-16 사용자 결정): 타 프로젝트 원커맨드 온보딩 `pnpm csspicker <project-dir>` — 대상 Vite 프로젝트 `vite.config.*` 자동 패치(기존 `init` 패치 로직 재사용·멱등, `index.html` 미수정) + 데몬 자동 기동/재사용(`ensureDaemon`) + 대상 프로젝트 dev 서버 실행 + 브라우저에서 인스펙터 자동 표시, 루트 `package.json` 스크립트로 npm 미배포 환경 로컬 실행, 대상 프로젝트 별도 패키지 설치 불필요 — 근거: 사용자 선택 A("csspicker에서 작동방법이 쉽고 다른 프로젝트에서도 vite.config.ts 설정 자동으로 하게 하는 방법같은거없나?", "사용성이 아주아주 쉬웠으면", "A로 해줘") / 폐기 대안: `pnpm csspicker init` + `pnpm daemon` + `npm run dev` 3단계 수동 실행, T-10 `@csspicker/vite-plugin` 정식 배포안(패키지 설치·npm 배포 필요).
- 참조: `README.md:65-73` `npx csspicker`·스크립트 모드 안내(npm 미배포로 실행 불가)
- 참조: `packages/cli/package.json:2-5` `"name": "csspicker"`·`bin` `./dist/bin.js`(레지스트리 404, 전역 bin 없음)
- 참조: `packages/vite-plugin/src/index.ts:34-68` `csspickerDataSourcePlugin` — `data-source` 변환만, `transformIndexHtml`/스크립트 주입 없음
- 참조: `packages/cli/src/init.ts:13,29-46` `__csspickerDevInject` 스니펫(init 생성 주입 경로)
- 참조: `packages/cli/src/vite-dev.ts:92-108` CLI 내부 `csspicker:embed` 플러그인(`transformIndexHtml` + `configureServer` 프록시 미들웨어 + WS 프록시) — 플러그인 추출 재사용 대상
- 참조: `packages/cli/src/init.ts:209` `runInit`·`:51` `patchViteConfigSource` — `vite.config.*` 멱등 패치(`csspicker:init` 마커, `index.html`은 별도 분기)
- 참조: `packages/cli/src/cli.ts:104,180` `runDev`·`runCli` — `ensureDaemon` → `startViteDev`/`startGenericDev` → `openBrowser` 기존 흐름
- 참조: `packages/cli/src/args.ts:155` `parseCliArgs` — 현행 `dev`·`init`만 파싱, positional 프로젝트 디렉터리 인자 없음
- 참조: `packages/cli/src/daemon.ts:81-127,221` `resolveDaemonBundlePath`·`resolveInspectorBundlePath`·`ensureDaemon`
- 참조: `packages/cli/src/proxy.ts:38,112,288` `isLoopbackProxyRequestAllowed`·`createCsspickerProxyHandler`·`attachCsspickerWsProxy`
- 참조: `packages/daemon/src/security.ts:51-52` `isAllowedHost` — `127.0.0.1:<port>`만 허용
- 참조: `packages/daemon/src/bin.ts:83-114` 데몬 기동·`formatStartupBanner` 출력(TTY 시 페어링 코드 발급) / `packages/daemon/package.json` `"start": "node dist/bin.js"`
- 참조: `packages/daemon/src/startup-banner.ts:19-41` 배너 — `Script mode: <base>/inspector.js` URL만 안내, 붙여넣기용 `<script>` 태그 스니펫 없음, 페어링 안내 병기
- 참조: `packages/extension/embed/config.ts:118-121` script src가 루프백 호스트 `/inspector.js`면 `authMode: 'bootstrap'` 자동 선택
- 참조: `packages/extension/embed/auth-client.ts:98-151` `refreshBootstrapToken` — 부트스트랩 토큰 클로저 보관·만료 검사·재발급
- 참조: 실측(2026-12-16) 데몬 `/inspector.js`·`/auth/bootstrap` GET/POST `200`, IIFE 번들 `chrome.*` 의존 0건, 포트 `49152` 정상, T-05/T-06 브라우저 실측 미수행
- 참조: `package.json:1-9` 루트 모노레포 `private: true`
- 참조: `packages/extension/entrypoints/background.ts:23-92` `chrome.sidePanel`·`tabs`·`runtime` 중계
- 참조: `packages/extension/entrypoints/sidepanel/App.tsx:96-150,358-360` SidePanel 메시징·`storage.session`
- 참조: `packages/extension/lib/overlay/host.ts:4-27` Shadow DOM 호스트
- 참조: `packages/extension/lib/debugger/preview-emulation.ts:9-80` CDP 에뮬레이션 제약
- 참조: `packages/extension/components/EditPanel.tsx:41` `stylesheet-clone` 폴백
- 참조: `packages/daemon/src/security.ts:36,46-70` 현행 `chrome-extension://` Origin 제한
- 참조: `packages/daemon/src/server.ts:234-240` 현행 API 5종 라우터, 정적 서빙 부재
- 참조: `packages/shared/src/constants.ts:2-4` 현행 동적 포트 `19520~19529`
- 범위 밖·전제: DOM 드래그 이동(그룹 1), `data-source` 플러그인 자체(그룹 2), Headless CLI 실행(그룹 3)은 형제 intent 범위이며, 본 intent는 기존 스타일 편집 + MCP 큐 기반으로 `<script src>` 및 `npx` 원커맨드 실행을 완성한다(향후 그룹 2 플러그인·그룹 3 CLI와 선택적 결합 가능).
- 환경·재현: 첫 검증 대상 `/Users/dev-juhee/dev-Joy/teraplan` — Vite 8(`"vite": "^8.3.5"`) + React 19(`"react": "^19.2.7"`), npm(`package-lock.json`), `npm run dev` → `[::1]:5173`, `vite.config.ts`에 `resolve.preserveSymlinks: true`.
- 환경·재현: CSSPicker pnpm 모노레포(`packages/shared`, `packages/daemon`, `packages/mcp-server`, `packages/extension`), NodeNext ESM, `packages/shared` ← `daemon`·`mcp-server`·`extension` 단방향 의존, 데몬 `127.0.0.1` 고정 바인딩. (공통 — INT-20261215-140844)
- 인계 지시(2026-12-16 보정): T-07(script 경로 무페어링 보장·데몬 1명령 기동 안내·실패 무해화)·T-08(Host 허용)을 먼저 구현하고 T-05 회귀 후 T-06에서 teraplan `vite.config.ts`에 dev 전용(`apply: 'serve'`) 인라인 플러그인(`transformIndexHtml`로 `<script src="http://127.0.0.1:49152/inspector.js"></script>`를 `<head>`에 주입) 추가해 브라우저 실측 후 **유지**(원복 금지, teraplan 커밋 금지, 변경 사실 보고), T-09로 README를 재작성한다. T-10(vite-plugin 자동 주입)은 P2 보조 경로로 후순위. 기존 T-01~T-06 체크 상태는 실측 근거 없이 변경하지 않는다.
- 인계 지시: specplan 작성 시 `<script src>` 단독 사용 시나리오(수동 태그 삽입)와 `npx` Dev 래퍼 자동 주입 시나리오를 모두 수용하는 번들/포트 계약을 설계하고, 기존 Chrome Extension과의 공존·공유 코드 분리 전략을 명확히 할 것.
- 관련 intent: INT-20261215-140844, INT-20261215-140845, INT-20261215-140846

## 미해결 질문 (Open questions)
- [x] 데몬의 루프백 웹 Origin(`http://localhost:*`, `http://127.0.0.1:*`) 허용 및 `<script src>` 정적 서빙을 기본 활성화할지, 명시적 CLI opt-in 플래그로 활성화할지? → 답변: 루프백 Origin(localhost/127.0.0.1) + <script src> 정적 서빙 기본 활성화 (비루프백 외부 Origin은 차단 유지) (2026-12-15)
- [x] 기존 Chrome Extension(`@csspicker/extension`)과 `<script src>`/`npx` 모드를 장기 공존 유지할지, `<script src>`/`npx` 모드를 주 배포 경로로 전환할지? → 답변: <script src>/npx 모드로 주 배포 경로 완전 전환 (Extension 유지보수 최소화/단계적 축소) (2026-12-15)
- [x] `<script src>` 고정 URL용 데몬 기본 포트를 현행 `19520`으로 고정 우선 사용할지, 제안의 `49152` 등 신규 포트를 도입할지? → 답변: 신규 포트 49152 도입 (2026-12-15)

## 작업 (Tasks)
- [x] T-01 [P1] 공유 계약(`INT-20261204-014556` §6) 및 `@csspicker/shared` 포트 `49152`·부트스트랩 스키마 갱신 (depends: 없음) (2026-12-16)
- [x] T-02 [P1] `@csspicker/daemon` 루프백 Origin 허용·정적 서빙(`/inspector.js`)·단기 부트스트랩 토큰(`/auth/bootstrap`) 구현 (depends: T-01) (2026-12-16)
- [x] T-03 [P1] `@csspicker/extension` Shadow DOM IIFE 번들(`inspector.iife.js`)·인메모리 어댑터·CDP 분기 구현 (depends: T-01) (2026-12-16)
- [x] T-04 [P1] `packages/cli`(`npx csspicker`) Dev 래퍼·`/__csspicker/*` same-origin 프록시·`init` 패치·번들 빌드 (depends: T-02, T-03) (2026-12-16)
- [x] T-05 [P1] 통합·보안·멀티 프로젝트 격리·MCP/Extension 회귀 테스트 (depends: T-04) (2026-12-16)
- [x] T-06 [P1] 브라우저 실측(`ego-browser → Aside MCP → Playwright`) 및 E2E 검증 — 실측 대상: `/Users/dev-juhee/dev-Joy/teraplan` `vite.config.ts`에 dev 전용(`apply: 'serve'`) 인라인 플러그인(`transformIndexHtml`로 `<script src="http://127.0.0.1:49152/inspector.js"></script>` `<head>` 주입) 추가 후 `pnpm daemon` + `npm run dev`(`[::1]:5173`)에서 무페어링 패널 표시·편집·큐 전달 확인, `vite build` 산출물 script 잔존 0 확인, 추가한 플러그인은 원복하지 않고 유지(teraplan 커밋 금지, 사용자에게 변경 사실 보고) (depends: T-05, T-07, T-08) (2026-12-16)
- [x] T-07 [P1] 수동 script 주 경로 완성 — 무페어링 보장(`/auth/bootstrap` 단기 토큰·만료 자동 재발급, 루프백 임의 포트 Origin), 데몬 1명령 기동(루트 `pnpm daemon` → `scripts/daemon.mjs`) + 기동 시 붙여넣을 `<script>` 스니펫 안내 출력(토큰 비노출, 페어링 코드는 TTY 보조 위치만), 데몬 미기동 시 로드 실패 무해화·가능하면 콘솔 기동 안내 1줄 (depends: T-02, T-03) (2026-12-16)
- [x] T-08 [P1] 데몬 Host 검증 루프백 `localhost:<port>`·`[::1]:<port>` 허용(비루프백 차단·`127.0.0.1` 바인딩 불변) (depends: T-02) (2026-12-16)
- [x] T-09 [P2] README 진입 안내를 원커맨드 `pnpm csspicker <project-dir>` 우선 + 수동(데몬 1명령 + script 한 줄) 병기 기준으로 재작성(npm 미배포·로컬 실행법 명시, vite-plugin은 보조 경로로 소개) (depends: T-07) (2026-12-16)
- [-] T-10 [P2] (보조 편의 경로) `@csspicker/vite-plugin` `csspicker()` — dev 서버 기동 시 데몬 자동 기동/재사용·`transformIndexHtml` `/__csspicker/inspector.js` 주입·`/__csspicker/*` same-origin 프록시(서버 측 토큰 첨부)·build no-op (depends: T-07) — 미착수 취소(P2 선택 경로, 사용자 착수 지시 없음; 현행 원커맨드 T-11로 주 경로 완결)
- [x] T-11 [P1] 타 프로젝트 원커맨드 온보딩 `pnpm csspicker <project-dir>` — 대상 Vite 프로젝트 `vite.config.*` 자동 패치(기존 `init` 패치 로직 재사용·멱등, `index.html` 미수정) + 데몬 자동 기동/재사용(`ensureDaemon`) + 대상 프로젝트 dev 서버 실행 + 브라우저에서 인스펙터 자동 표시, 루트 `package.json` `csspicker` 스크립트 제공·npm 미배포 로컬 실행·대상 프로젝트 별도 패키지 설치 0건 (depends: T-07, T-09) (2026-12-16)

## 취소 (Cancelled)
- 사유: 배포 방식 전환으로 전제가 폐기되어 obsolete 처리 — 커밋 c8595e9("Chrome Extension 제거·inspector.js 주입 단일화 및 csspicker 단일 npm 패키지 원스텝 배포")로 ① Extension 제거(packages/extension → packages/embed) ② `csspicker` 단일 npm 패키지 `npx csspicker` 원스텝이 주 경로가 되어, 본 intent의 전제였던 npm 미배포·`pnpm csspicker <project-dir>` 로컬 실행(D-08)·Extension 공존(D-04/D-06)이 더 이상 유효하지 않음. ③ 기존 구현 산출물(T-01~T-09·T-11: inspector.js 서빙, /auth/bootstrap, Host 루프백 허용, embed 번들 등)은 66d6200·c8595e9를 거쳐 새 구조에 흡수됐고, T-10은 기취소 상태. 후속 작업이 필요하면 새 배포 구조 기준의 신규 intent로 등록.
- 처리: 사용자 지시(2026-12-16)로 active/ → cancel/ 이동(intent.md·spec.md·plan.md 동반), 태스크 체크박스·코드 변경 없음
- 취소일: 2026-12-16
