---
id: INT-20261215-140847
title: <script src> Shadow DOM 인스펙터 번들 주입 모드 및 npx 원커맨드 Zero-Config 배포
status: active
priority: P2
created: 2026-12-15
updated: 2026-12-16
updated_at: 2026-12-15T14:23:11+09:00
---

# Intent: <script src> Shadow DOM 인스펙터 번들 주입 모드 및 npx 원커맨드 Zero-Config 배포

## 문제 (Problem)
- 현재 CSSPicker는 모든 패키지가 `private: true`이며(`package.json:1-9`) Chrome Extension(`chrome.sidePanel`, `chrome.debugger`, `chrome.storage.session`, `chrome.tabs`/`chrome.runtime`)과 데몬·MCP를 개별 빌드·수동 로드·페어링·수동 MCP 호출까지 거쳐야 해서 다단계 절차가 사용성을 크게 떨어뜨리고(온보딩 마찰 심화), Chromium 외 브라우저(Safari·Firefox 등)에서는 사용할 수 없다.
- 또한 데몬이 `Origin: chrome-extension://...`만 허용하고 정적 JS 서빙 라우트가 없어(`<script src="http://127.0.0.1:.../inspector.js">` 불가) 설치·설정 과정을 최소화한 원커맨드 실행이 불가능하다.

## 제안 결과 (Proposed outcome)
- 설치·설정·적용 과정을 최소화해 누구나 즉시 쓸 수 있는 단순한 사용성(Zero-Config)을 최우선 목표로, `@csspicker/extension` 코어(`lib/overlay`, `lib/pick`, `lib/fiber`, `lib/preview`, `lib/diff`, `lib/plain-controls`, `lib/edit-store`, `components/*`)를 페이지 내 Shadow DOM 플로팅/도킹 패널 단일 IIFE 번들(`inspector.iife.js`)로 빌드하고 데몬 정적 서빙 + 루프백 Origin/CORS 허용으로 `<script src>` 한 줄 실행을 지원한다.
- 이를 단일 `npx` 패키지(tsup/esbuild, 목표 500KB 미만)로 묶어 Dev Server 래핑(`createServer` + `transformIndexHtml` 스크립트 자동 주입)·`/__csspicker/*` same-origin 프록시 서빙(서버 측 토큰 자동 첨부)·`init` 설정 자동 패치·단일 고정 포트 + `window.location.origin` 기반 멀티 프로젝트 라우팅을 제공한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- `@csspicker/extension`(IIFE 번들 엔트리·Shadow DOM 플로팅/도킹 패널·인메모리 메시징 어댑터), `@csspicker/daemon`(`packages/daemon/src/security.ts:36,46-70`, `packages/daemon/src/server.ts:234-240`, 정적 번들 서빙·루프백 CORS·origin 라우팅), `@csspicker/shared`(`packages/shared/src/constants.ts:2-4` 포트 정책), 신규 CLI/배포 번들 패키지.

## 제약 (Constraints)
- `chrome.debugger` 기반 기능(Light/Dark·Mobile 390 CDP 에뮬레이션, `packages/extension/lib/debugger/preview-emulation.ts:9-80`)은 일반 페이지 스크립트에서 동작 불가하므로 기능 미지원 안내 또는 숨김 처리하고 `:hover` 고정은 기존 `stylesheet-clone` 폴백(`packages/extension/components/EditPanel.tsx:41`)만 사용한다.
- 페이지 JS 컨텍스트에서는 `chrome.storage.session` 격리가 약화되므로, ① `npx` Dev 래퍼 기본 경로는 `/__csspicker/inspector.js`·`/__csspicker/api/*`·`/__csspicker/ws` same-origin 프록시에서 서버 측 페어링 토큰을 자동 첨부해 브라우저 토큰 노출·CORS·Mixed Content·CSP(`'self'`) 차단을 제거하고, ② 수동 `<script src="http://127.0.0.1:49152/inspector.js">` 단독 경로는 루프백 `Origin`/`Referer`/`Sec-Fetch-Site` 검증 후 단기 부트스트랩 토큰을 주입해 외부 사이트의 스크립트 로드 탈취를 차단한다.
- 기존 `127.0.0.1` 고정 바인딩 및 토큰 비노출 불변 규칙을 준수한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 브라우저에서 개발 중인 F-E DOM 선택·스타일 편집·드래그 이동 변경사항을 로컬 브릿지 경유로 코딩 에이전트에 전달하고, `data-source` 빌드 플러그인·Headless CLI 실행·`<script src>`/`npx` 원커맨드 배포까지 확장하려는 제안 중 CSSPicker 미구현 항목 전체를 분해해 intent로 등록한다. 현행 확장 로드·데몬 수동 실행·페어링·수동 MCP 호출 등 다단계 절차가 사용성을 크게 떨어뜨리므로("사용성이 너무 불편해.. 사용하기 쉽게"), 설치·설정·적용 과정을 최소화해 누구나 즉시 쓸 수 있는 단순한 사용성(Zero-Config)을 최우선 목표로 한다. (출처: 대화 요청) (공통 — INT-20261215-140844)
- D-01: 기존 CSSPicker 구현(Chrome Extension MV3, React 16~19 Fiber + Source Map 역매핑, Local Bridge Daemon `127.0.0.1` 포트 `19520~19529`, MCP stdio 서버 도구 5종, 스타일 편집 UI)은 이미 완료된 기반이므로 재구현하지 않고 미구현 4개 영역만 신규 intent로 분해한다 — 근거: 완료된 기반 기능 중복 구현 방지 및 미구현 영역 집중 / 폐기 대안: 기존 기능 포함 단일 초대형 intent 작성 또는 `<script src>` 단일 항목만 우선 등록. (공통 — INT-20261215-140844)
- D-02: 분해 — 그룹 4/4: `<script src>` 인스펙터 번들·데몬 정적 서빙·npx 원커맨드 래퍼 묶음, 근거: ① 독립 결과·④ 내부 의존(Dev 래퍼가 번들·정적 서빙에 의존) 및 타 그룹 대비 ①~⑤ 독립 / 폐기 대안: `<script src>` 모드와 npx 래퍼를 별도 intent로 분리하거나 전체 4그룹을 단일 intent로 묶음.
- D-03: same-origin 서빙 및 토큰 주입 경로 — `npx` Dev 래퍼는 `/__csspicker/*` same-origin 프록시 + 서버 측 토큰 자동 첨부를 기본으로 하고, 수동 `<script src>` 단독 삽입은 루프백 `Origin`/`Referer`/`Sec-Fetch-Site` 검증 + 단기 부트스트랩 토큰 주입을 병행 지원한다 — 근거: 첫 실행 시 `401`/CORS/Mixed Content/CSP(`'self'`) 차단 해소 및 외부 사이트 토큰 탈취 방어 / 폐기 대안: same-origin 프록시 단독(수동 `<script src>` 미지원) 또는 데몬 직접 서빙 단독(HTTPS/엄격한 CSP 앱 차단).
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
- 환경·재현: CSSPicker pnpm 모노레포(`packages/shared`, `packages/daemon`, `packages/mcp-server`, `packages/extension`), NodeNext ESM, `packages/shared` ← `daemon`·`mcp-server`·`extension` 단방향 의존, 데몬 `127.0.0.1` 고정 바인딩. (공통 — INT-20261215-140844)
- 인계 지시: specplan 작성 시 `<script src>` 단독 사용 시나리오(수동 태그 삽입)와 `npx` Dev 래퍼 자동 주입 시나리오를 모두 수용하는 번들/포트 계약을 설계하고, 기존 Chrome Extension과의 공존·공유 코드 분리 전략을 명확히 할 것.
- 관련 intent: INT-20261215-140844, INT-20261215-140845, INT-20261215-140846

## 미해결 질문 (Open questions)
- [x] 데몬의 루프백 웹 Origin(`http://localhost:*`, `http://127.0.0.1:*`) 허용 및 `<script src>` 정적 서빙을 기본 활성화할지, 명시적 CLI opt-in 플래그로 활성화할지? → 답변: 루프백 Origin(localhost/127.0.0.1) + <script src> 정적 서빙 기본 활성화 (비루프백 외부 Origin은 차단 유지) (2026-12-15)
- [x] 기존 Chrome Extension(`@csspicker/extension`)과 `<script src>`/`npx` 모드를 장기 공존 유지할지, `<script src>`/`npx` 모드를 주 배포 경로로 전환할지? → 답변: <script src>/npx 모드로 주 배포 경로 완전 전환 (Extension 유지보수 최소화/단계적 축소) (2026-12-15)
- [x] `<script src>` 고정 URL용 데몬 기본 포트를 현행 `19520`으로 고정 우선 사용할지, 제안의 `49152` 등 신규 포트를 도입할지? → 답변: 신규 포트 49152 도입 (2026-12-15)

## 작업 (Tasks)
- [ ] T-01 [P1] 공유 계약(`INT-20261204-014556` §6) 및 `@csspicker/shared` 포트 `49152`·부트스트랩 스키마 갱신 (depends: 없음)
- [ ] T-02 [P1] `@csspicker/daemon` 루프백 Origin 허용·정적 서빙(`/inspector.js`)·단기 부트스트랩 토큰(`/auth/bootstrap`) 구현 (depends: T-01)
- [ ] T-03 [P1] `@csspicker/extension` Shadow DOM IIFE 번들(`inspector.iife.js`)·인메모리 어댑터·CDP 분기 구현 (depends: T-01)
- [ ] T-04 [P1] `packages/cli`(`npx csspicker`) Dev 래퍼·`/__csspicker/*` same-origin 프록시·`init` 패치·번들 빌드 (depends: T-02, T-03)
- [ ] T-05 [P1] 통합·보안·멀티 프로젝트 격리·MCP/Extension 회귀 테스트 (depends: T-04)
- [ ] T-06 [P1] 브라우저 실측(`ego-browser → Aside MCP → Playwright`) 및 E2E 검증 (depends: T-05)
