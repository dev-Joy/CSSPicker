# Plan: <script src> Shadow DOM 인스펙터 번들 주입 모드 및 npx 원커맨드 Zero-Config 배포
- Intent: [INT-20261215-140847](intent.md) | Tier: 3 | 작성일: 2026-12-15
- Intent updated_at: 2026-12-15T14:23:11+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 3 (Strict)**
- **산정 근거**:
  1. **다중 패키지 전역 구조 변경**: `packages/shared`, `packages/daemon`, `packages/extension`, `packages/mcp-server`(회귀), 신규 `packages/cli` 및 루트 `package.json`까지 모노레포 전 계층에 걸쳐 변경이 발생한다.
  2. **공개·공유 계약 변경**: `INT-20261204-014556` §6 공유 계약 및 `@csspicker/shared` 기본 포트(`19520` → `49152`), HTTP/WS 정적 서빙·부트스트랩 토큰 스키마가 변경된다.
  3. **보안·인증 경계 확장**: 데몬 Origin 정책이 `chrome-extension://` 전용에서 루프백 웹 Origin 기본 허용으로 확장되며, 단기 부트스트랩 토큰 발급 및 same-origin 프록시 서버 측 토큰 자동 첨부 로직이 추가된다.
  4. **F-E UI + 브라우저 실측 필수**: Shadow DOM 플로팅/도킹 패널 렌더링, 요소 선택·스타일 편집, 비-Chromium/표준 DOM 동작을 브라우저 검증(`ego-browser → Aside MCP → Playwright`)으로 입증해야 한다.

## 2. 실행 순서 (Steps)

| Step | 작업 내용 및 대상 파일 | 선행 조건 | 단계별 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- |
| **Step 1** | **공유 계약 SSOT 및 `@csspicker/shared` 포트·스키마 갱신**<br>- `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선행 갱신(`AGENTS.md §4.2`)<br>- `packages/shared/src/constants.ts:2-11`: `DEFAULT_PORT = 49152`, `PORT_RANGE_END = 49161`, 레거시 포트 및 프록시/부트스트랩 경로 상수 추가<br>- `packages/shared/src/schemas/auth-bootstrap.ts` 신규 작성 및 barrel export | 없음 | `pnpm --filter @csspicker/shared test && pnpm typecheck` | `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md packages/shared` |
| **Step 2** | **데몬 루프백 Origin 허용 · 단기 부트스트랩 토큰 · 정적 서빙 구현**<br>- `packages/daemon/src/security.ts:45,67-120`, `packages/daemon/src/bootstrap-tokens.ts:35-93`: 루프백 웹 Origin 기본 허용, `Referer`/`Sec-Fetch-Site` 검증, 메모리 기반 Origin 귀속 단기 부트스트랩 토큰 저장/만료/`tokensEqual` 검증<br>- `packages/daemon/src/routes/static-inspector.ts:46-73`(`createStaticInspectorRoutes`), `packages/daemon/src/routes/auth-bootstrap.ts:8-30`(`createAuthBootstrapRoutes`) 신규 작성(비동기 로드·`*Sync` 금지)<br>- `packages/daemon/src/server.ts:326-337`(`createRouter` 라우트 등록), `ws-hub.ts:52-178`: 라우트 등록, 루프백 CORS, WS 부트스트랩 토큰·Origin 연동<br>- `packages/daemon/src/port-allocator.ts:33-58`, `config.ts:72-106`(`resolveDaemonConfig`) 단위 테스트 갱신 | Step 1 | `pnpm --filter @csspicker/daemon test && pnpm --filter @csspicker/daemon typecheck` | `git checkout -- packages/daemon` |
| **Step 3** | **Shadow DOM 인스펙터 어댑터 · 플로팅/도킹 패널 · IIFE 번들 빌드**<br>- `packages/extension/embed/` 신규(인메모리 메시징 어댑터, `authMode` 자동 감지 `proxy`/`bootstrap` 클라이언트, Shadow DOM 플로팅/도킹 패널 셸, `adoptedStyleSheets`/`style.textContent` 스타일 주입)<br>- `packages/extension/components/EditPanel.tsx:46-47,210-219`, `PreviewEmulationToggle.tsx:15-16,39-122`: 스크립트 모드 CDP 에뮬레이션 숨김/비활성화 분기 및 `:hover` `stylesheet-clone` 폴백 연결<br>- `packages/extension/lib/daemon-client/probe.ts:28-39`: `49152~49161` 우선 탐색<br>- IIFE 빌드 설정 추가(`dist/inspector.iife.js`, 500KB 미만 확인) | Step 1 | `pnpm --filter @csspicker/extension test && pnpm --filter @csspicker/extension build` + 번들 크기 < 500KB 확인 | `git checkout -- packages/extension` |
| **Step 4** | **신규 `packages/cli` (`npx csspicker`) Dev 래퍼 · same-origin 프록시 · `init` 패치 구현**<br>- 루트 `package.json:1-9` `"name": "csspicker-monorepo"` 정비 및 `packages/cli/package.json` (`"name": "csspicker"`, `bin`, `tsup`/`esbuild` 번들)<br>- `packages/cli/src/`: 데몬 자동 기동/재사용(`runtime.json`·`pairing-token` 읽기), Vite `createServer`+`transformIndexHtml` 주입, 범용 HTTP/WS 리버스 프록시(`/__csspicker/inspector.js`·`/__csspicker/api/*`·`/__csspicker/ws`, 서버 측 토큰 자동 첨부), `init` 멱등 설정 패치(`--dry-run` 지원)<br>- `scripts/verify-invariants.mjs:10-90`: `packages/cli` bin 진입점 `process.cwd()` allowlist 등록<br>- 신규 외부 의존성 도입 시 `THIRD_PARTY_NOTICES.md` 갱신 | Step 2, Step 3 | `pnpm --filter csspicker test && pnpm --filter csspicker build` + CLI 번들 < 500KB + `node scripts/verify-invariants.mjs` | `rm -rf packages/cli && git checkout -- package.json scripts/verify-invariants.mjs THIRD_PARTY_NOTICES.md` |
| **Step 5** | **통합 테스트 · 멀티 프로젝트 격리 · MCP/Extension 회귀 검증**<br>- 수동 `<script src="http://127.0.0.1:49152/inspector.js">` 및 `npx csspicker` same-origin 프록시 통합 테스트 작성<br>- 외부 Origin `403` 차단·토큰 비노출·멀티 Origin(`localhost:3001`/`3002`) 격리 테스트<br>- `packages/mcp-server`(`runtime-discovery.ts:73-114`, `daemon-client.ts:119-402`) 및 기존 Chrome Extension 빌드/테스트 회귀 확인 | Step 4 | `pnpm lint && pnpm typecheck && pnpm test && pnpm build` | 실패 Step으로 국소 원복 |
| **Step 6** | **브라우저 실측 검증 및 E2E 검증**<br>- `ego-browser → Aside MCP → Playwright` 순으로 수동 `<script src>` 페이지와 `npx csspicker` 프록시 페이지에서 Shadow DOM 패널 렌더링·요소 피킹·스타일 편집·데몬 큐 전달·콘솔 에러 0건·토큰 비노출 검증<br>- `pnpm test:e2e:core && pnpm typecheck:e2e` 실행 | Step 5 | 전체 테스트·빌드·브라우저 검증 Exit Code 0 | 결함 수정 루프 회귀 |

## 3. Intent 태스크 매핑
- `intent.md`에는 `active` 전환 시 분해된 `T-01`~`T-06` (`[P1]`) 태스크 6건이 기재되어 있으며, 아래 매핑 목록과 1:1로 대응한다.
  - `T-01`~`T-06` (분해 완료):
    - `T-01` [P1] 공유 계약(`INT-20261204-014556` §6) 및 `@csspicker/shared` 포트 `49152`·부트스트랩 스키마 갱신 → **Step 1** (`FR-1`)
    - `T-02` [P1] `@csspicker/daemon` 루프백 Origin 허용·정적 서빙(`/inspector.js`)·단기 부트스트랩 토큰(`/auth/bootstrap`) 구현 → **Step 2** (`FR-4`, `FR-5`, `FR-8`)
    - `T-03` [P1] `@csspicker/extension` Shadow DOM IIFE 번들(`inspector.iife.js`)·인메모리 어댑터·CDP 분기 구현 → **Step 3** (`FR-2`, `FR-3`, `FR-9`)
    - `T-04` [P1] `packages/cli`(`npx csspicker`) Dev 래퍼·`/__csspicker/*` same-origin 프록시·`init` 패치·번들 빌드 → **Step 4** (`FR-6`, `FR-7`)
    - `T-05` [P1] 통합·보안·멀티 프로젝트 격리·MCP/Extension 회귀 테스트 → **Step 5** (`FR-8`, `FR-9`, `AC-1`~`AC-8`)
    - `T-06` [P1] 브라우저 실측(`ego-browser → Aside MCP → Playwright`) 및 E2E 검증 → **Step 6** (`AC-2`, `AC-4`, `AC-7`, `AC-8`)

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A SSOT)**:
  `게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경(@csspicker/shared 포트·HTTP/WS 계약), ④ 보안·인증·자격증명(루프백 Origin·단기 부트스트랩 토큰·프록시 토큰 자동 첨부) / 방식: 2-pass / 미검증: 해당 없음`
- **필수 정적·단위·빌드 검증 (`zAgent-code-tester`)**:
  1. `node scripts/verify-invariants.mjs` (5대 불변식 위반 0건: `process.cwd()` allowlist, `@csspicker/shared` 스키마 단일화, daemon `*Sync` 금지, `no-inner-html`, `tokensEqual`).
  2. `pnpm lint` (Exit Code 0).
  3. `pnpm typecheck` 및 `pnpm typecheck:e2e` (Exit Code 0).
  4. `pnpm test` (모노레포 전체 패키지 단위·통합 테스트 Exit Code 0 — `@csspicker/shared` 수정 포함).
  5. `pnpm build` (전체 패키지 및 `inspector.iife.js`·CLI 번들 빌드 Exit Code 0, 번들 크기 < 500KB 실측).
  6. `pnpm test:e2e:core` (Exit Code 0).
  7. 인코딩·줄바꿈 검증: 변경 파일 전체 UTF-8 (No BOM)·순수 LF(CR 0건).
- **브라우저 실측 검증 (Tier 3 F-E 필수)**:
  - 우선순위: `ego-browser` → `Aside MCP` → `Playwright`.
  - 확인 항목: ① 수동 `<script src="http://127.0.0.1:49152/inspector.js">` 페이지 Shadow DOM 패널 렌더링·요소 선택·스타일 편집·데몬 큐 수신 ② `npx csspicker` same-origin 프록시 페이지 자동 주입·서버 측 토큰 첨부·CSP 통과 ③ 콘솔 에러 0건·마스터 토큰 비노출 ④ CDP 에뮬레이션 미지원 처리 및 `:hover` `stylesheet-clone` 동작.
- **정합성 리뷰 (`zAgent-conformance-reviewer` 2-pass)**:
  - `zAgent-code-tester` Pass 이후 독립 2-pass(1차 순방향 대조 → 2차 반증 전용, 1차 리포트 입력 배제) 수행, `PASS` 또는 비차단 근거 기재 `PASS_WITH_NOTES` 확보 시 완료.

## 5. 리스크 · 파급
- **공유 계약 및 포트 전환 파급 (`19520` → `49152`)**: `packages/shared` 상수 변경은 `daemon`·`extension`·`mcp-server`·`e2e` 전체에 파급된다. `AGENTS.md §4.7`에 따라 전체 `pnpm test`·`pnpm typecheck`를 필수 실행하며, 하드코딩된 `19520` 참조를 전수 점검한다.
- **보안 경계 확장 리스크**: 루프백 Origin 허용과 정적 JS 서빙이 기본 활성화되므로 외부 웹페이지의 로컬 데몬 침투(CSRF/XSSI/DNS Rebinding)를 차단해야 한다. 비루프백 `Origin`/`Referer`/`Sec-Fetch-Site` 차단 + 단기 Origin 귀속 부트스트랩 토큰 + `tokensEqual` + `npx` 서버 측 토큰 첨부로 다층 방어한다.
- **Extension 공존 및 유지보수 최소화**: 주 배포 경로를 `<script src>`/`npx`로 전환하되, `@csspicker/extension` 코어를 복제하지 않고 어댑터만 분리해 유지보수 비용을 최소화한다. 기존 WXT 빌드/테스트가 깨지지 않도록 Step 3·Step 5에서 회귀를 확인한다.
- **형제 Intent 연동 경계**: `INT-20261215-140844`(DOM 드래그), `INT-20261215-140845`(`packages/vite-plugin` `data-source`, active), `INT-20261215-140846`(Headless CLI)와 파일 충돌을 피하기 위해 본 계획은 `packages/vite-plugin`을 수정하지 않으며 향후 선택적 결합 지점(Vite 플러그인 배열)만 열어 둔다.
- **폐기 대안 재유입 방지 (D-01~D-03)**: same-origin 프록시 단독(수동 `<script src>` 포기)이나 데몬 직접 서빙 단독(HTTPS/CSP 차단)으로 단순화하지 않고 두 경로를 단일 번들 계약으로 동시 수용한다.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: 공유 계약(§6) 및 @csspicker/shared 포트 49152·스키마 갱신"]
  S2["Step 2: @csspicker/daemon 루프백 CORS·/inspector.js·/auth/bootstrap"]
  S3["Step 3: @csspicker/extension Shadow DOM IIFE 번들(500KB 미만)·CDP 분기"]
  S4["Step 4: packages/cli(npx csspicker) Dev 래퍼·same-origin 프록시·init"]
  S5["Step 5: 통합·보안·멀티 Origin·MCP/Extension 회귀 검증"]
  S6["Step 6: 브라우저 실측(ego→Aside→Playwright) 및 E2E"]
  R1["zAgent-conformance-reviewer 2-pass (필수 하드)"]

  S1 --> S2
  S1 --> S3
  S2 --> S4
  S3 --> S4
  S4 --> S5
  S5 --> S6
  S6 --> R1
```
