# Spec: CSSPicker 코어 — 모노레포·공유 계약 SSOT·Local Bridge 데몬·Source Map·MCP 프록시
- Intent: [INT-20261204-014556](intent.md) | Status: done | 작성일: 2026-12-04
- Intent updated_at: 2026-12-05T01:05:29+09:00

## 1. 개요
- **원 요구·출처**: CSSPicker(React 16.8~19+ · MUI/AntD/shadcn/ui · Vite/Next dev용 Chrome Extension) 설계를 기존 7개 intent에서 3개(① 코어 / ② Extension UI·편집 / ③ Fixture E2E·`z_skill_csspicker`)로 통합 재작성하고, `z_skill_domirror`를 `z_skill_csspicker`로 대체하며 domirror 실패 지점(domirror E-3 `before.authored === null`, domirror E-10 `node_modules` 보호 영역)을 보완한다. 본 문서는 그중 ① 코어를 명세한다. (출처: 대화 요청 — 사용자 지시, 이관 원본: 커밋 `4495a75` 스냅샷, [INT-20261204-014556](intent.md))
- **배경 및 문제**:
  - CSS 파일 위치(`source.file:line`) 중심의 `z_skill_domirror`는 React UI 라이브러리·CSS-in-JS 환경에서 domirror E-10(`warning(code: protected-area)`) 또는 domirror E-3(`before.authored === null`)으로 귀결되어 대부분 `skipped`된다.
  - React 19에서 `fiber._debugSource`가 제거되고 `fiber._debugStack`으로 대체되었고, MUI v5/v6(unlayered Emotion)에 `@layer` override를 쓰면 Cascade Layers 스펙상 적용되지 않는다.
  - 데몬 `cwd` ≠ 대상 앱 루트, 다중 dev 서버(`localhost:3000`/`localhost:5173`), 번들러별 경로 포맷, `pnpm` symlink, WSL 혼합 경로, HMR 라인 드리프트, 모노레포 동명 파일(`Button.tsx`)로 오수정·오수신 위험이 있다.
  - 공유 계약이 intent별 버전 슬롯(`v1.1`~`v1.4`)으로 쪼개지고 `000207/spec.md §6` 마스터를 6개 intent가 순환 참조해 드리프트가 발생했다.
- **목표**: `packages/shared`(`zod`)를 **단일 스키마 버전**의 유일한 공유 계약 SSOT로 두고(본 문서 §6이 그 명세), Extension 코어 계층(Fiber 소스 위치·스타일 시스템 감지·코드 지문·연결 계층) + Local Bridge 데몬(`node:http + ws`, 보안·영속 토큰·1회용 코드 페어링·큐·Source Map·경로 확정·앵커·격리) + MCP `stdio` 프록시를 구축해 **컴포넌트(Fiber 소유 컴포넌트 `file:line:column`) 중심 반영**의 입력 데이터를 제공한다.
- **②·③과의 관계**: ② `INT-20261204-014557`(Extension UI·편집·프리뷰)과 ③ `INT-20261204-014558`(Fixture E2E·`z_skill_csspicker`)은 본 §6 앵커(§6.1~§6.8)를 **참조만** 하며 타입 재정의·버전 슬롯 신설을 하지 않는다. 앵커 번호는 고정이며 신규 항목은 하위 번호(예: §6.1.10, §6.6.6)로만 추가한다.
- **이번 재작성 반영분(2026-12-04, intent `updated_at` `2026-12-04T22:37:14+09:00`)**: 직전판(D-09·D-10·D-15·D-16·D-17·D-21 변경 반영) 본문을 보존하고 intent 신규 결정 **D-22**(claimed 강제 해제 — Extension 출처 `POST /changes/release` 허용, §6.3·§6.4.4), **D-23**(`/pair?code=` 토큰 자동 수령 + 같은 포트 `/health` 검증 저장, §6.4.3·§6.7), **D-24**(역매핑 스파이크 선행 의존 — T-05 보류, §6.6.2)와 D-16·D-17 보강(`POST /pair/code`·`DELETE /changes/:id`·`GET /changes?ids=`·`includeClaimed` 재동기화)을 반영했다. 작업 트리 미커밋 WIP(58파일)는 사용자가 ① 구현 진행분으로 인정했으며(2026-12-04) 실측은 §3.2·§3.3, 남은 공백은 §3.3·§9.3, 보정은 `plan.md` Step 3·5·6·7에서 수행한다.
- **인계 요약**: 본 `spec.md`·`plan.md`로 Spec/Plan Gate를 개방한다(②③보다 선행 — 계약 SSOT). 구현은 사용자 명시 지시 후 `plan.md` 순서로 진행하며, WIP 구현 Step은 정합성 게이트(필수(하드) 2-pass) 통과 후에만 해당 T를 체크한다. Step 4(T-05)는 `INT-20261204-120552` T-07·T-08 완료 후 착수한다(D-24). 원문 스키마는 `git show 4495a75:docs/intent/planned/INT-20261204-000207-csspicker-initial-architecture/spec.md` `§6.4`를 단일 버전으로 병합해 §6.1에 재수록했다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope (① 소유)
1. **모노레포·도구 스택 (T-02)**: `pnpm workspace + TypeScript` 루트(`pnpm-workspace.yaml` 패턴 `packages/*`·`apps/*`, `examples/*` 제외), 루트 `package.json`(`lint`/`typecheck`/`test`/`build` 스크립트, `oxlint`·`typescript`·`vitest` devDependencies), 4개 패키지 골격, `THIRD_PARTY_NOTICES.md`. 확정 도구 스택: `WXT`, `@jridgewell/trace-mapping`, `@modelcontextprotocol/sdk` `stdio`, `zod` in `packages/shared`, `React + Tailwind + 순수 CSS 3D`, `Playwright --load-extension`(E2E 하네스 구축 자체는 ③), 데몬 HTTP `node:http + ws`(Hono 미채택), 포맷 `oxfmt`(`pnpm format`/`pnpm format:check`). 역매핑 파서는 `stacktrace-parser` 미채택(자체 파서 유지)·`css-tree` 미채택(gzip +55KB > 50KB 임계, T-07 실측 2026-12-05 / `INT-20261204-120552` T-08).
2. **공유 계약 SSOT (T-03)**: `packages/shared`(`@csspicker/shared`) `src/schemas/` 단일 버전 `zod` 스키마 전체(§6.1), 정규화 유틸(`normalizeOriginKey`, `file:line:column` 포맷터, `realpath` 보호 영역 판정 — §6.2), 큐 상태 머신(§6.3), 브리지 HTTP/WS·MCP 페이로드 스키마(§6.4·§6.5).
3. **Local Bridge 데몬 (T-04~T-06)**: `packages/daemon`(`@csspicker/daemon`) — `127.0.0.1` 바인딩·포트 자동 할당·`~/.csspicker/runtime.json`(`{ pid, port, version }`)·영속 토큰 `~/.csspicker/pairing-token`(`0600`)·`--rotate-token`·`csspicker-daemon pair` CLI·`GET /pair?code=<one-time>`·`Host`/`Origin`/`X-CSSPicker-Token` 보안·HTTP/WS 엔드포인트(`POST /changes/claim`·`POST /changes/release`·읽기 전용 `GET /changes/pending`)·큐 스토어·멀티탭 태그, Source Map 역매핑기, 경로 정규화기, Origin↔`projectRoot` 확정, 코드 앵커 `confidence` 판정, `ComponentNode.definitionLocation` 산출·검증, `workspaceRoot` 격리 필터.
4. **MCP 프록시 (T-07)**: `packages/mcp-server`(`@csspicker/mcp-server`) — `list_pending_changes`·`mark_changes_applied`·`get_screenshot`(선택)·`release_changes`·`renew_changes`(INT-20261206-185959) 도구 5종, `runtime.json`(포트·`pid`) + `~/.csspicker/pairing-token`(토큰) 자동 로드, `ECONNREFUSED` 진단.
5. **Extension 코어 계층 (T-08)**: `packages/extension` — `wxt.config.ts`(`world: 'MAIN'`, `all_frames: true`), `entrypoints/main-world.content.ts`(Fiber 탐지·스타일 시스템 감지·코드 지문 수집), `entrypoints/content.ts`(ISOLATED nonce 중계), `entrypoints/background.ts`(단발 HTTP 라우팅·`captureVisibleTab` 라우팅·탭 종료 이벤트), SidePanel/Offscreen WS 클라이언트(포트 프로브·지수 백오프·재동기화)·페어링 저장 모듈, 데몬 `/pair` 페이지 전용 content script(토큰 자동 수령)·SW 같은 포트 `/health` 검증 저장(D-23 — §6.4.3), Extension 출처 `POST /changes/release` 호출 경로(D-22 — 단발 HTTP 라우팅 재사용) + React 16.8~19+·스타일 시스템 **단위 테스트용 합성 Fixture**.
6. **코어 Vertical Slice 통합 검증 (T-09)**.

### Out-of-scope (범위 밖 · 전제)
- **② 소유(재정의 금지)**: SidePanel 화면(Pick·Breadcrumb·`scope` 선택·편집 패널·Diff/단위 선택기·Raw CSS·메모·배치 큐·배지·재페어링 배너·페어링 입력 화면 렌더링·`claimed` 항목 [강제 해제] 버튼·확인 1회 UI(D-22)), 단일 Unlayered `<style id="__csspicker_preview__">` `Map<changeId, …>` 프리뷰 엔진과 A1 유령 프리뷰 해제 UX, A2 `viewportWidth`/`colorScheme`/`pseudoState` 수집·`:hover` 고정(`stylesheet-clone`/`chrome-debugger`), A3 Portal 체인, A4 `:root` CSS 변수·`matchedToken` 수집, A6 배치 편집 UX, `instanceCount` 집계, 2D 하이라이트·Shadow DOM Overlay, 프리뷰 내부 메시지(`PREVIEW_*`, `SET_HOVER_PIN` 등).
- **③ 소유(재정의 금지)**: `examples/` 실앱 Fixture 4종(`vite-react18-mui-v5`, `vite-react19-shadcn-tw4`, `next15-react19-antd5`, `monorepo-pnpm-app`), `Playwright --load-extension` E2E 하네스(`pnpm test:e2e:core`, `pnpm test:e2e`, 임시 홈 `pairing-token`을 SW `chrome.storage.local`에 직접 주입하는 E2E 페어링 — 제품 코드 테스트 훅 없음), macOS·Windows(네이티브/WSL) 실환경 크로스 검증, `z_skill_csspicker/SKILL.md`·`mcp-servers.json` `csspicker` 엔트리·`z_skill_domirror` 대체·폐기, `update.sh` 배포.
- **제품 범위 밖**: 프로덕션 난독화 번들(Source Map 비활성) 역추적, 원격 서버(로컬 소스 없음) 자동 매핑, Non-React 프레임워크(Vue/Svelte/Angular)(단, 비React **단일 HTML**은 `documentTarget` 경로(§6.1.11)로 한정 지원 — INT-20261211-140648 [초안]), 크로스-오리진 sandboxed iframe, Chrome Web Store 배포 자동화, Vite/Next dev 플러그인(`data-cp-src` 주입 — 후속 분리), `.map()` 반복 리스트의 특정 행 단독 수정(intent D-21 ②), claim heartbeat/extend(intent D-21 ④).
- **전제**: 로컬 소스가 있는 Vite/Next dev(Source Map 활성) 환경; 단일 HTML은 projectRoot 내 `.html`을 로컬 http 서버(127.0.0.1/localhost)로 서빙(`file:` 미지원 — content script `LOCAL_MATCHES`).

## 3. 영향 시스템 · 모듈 · 데이터
### 3.1 저장소 현황 및 실존 참조 (`경로:라인` ±0 확인, 2026-12-04 `zAgent-researcher` 실측)
- **현황**: `/Users/dev-juhee/dev-Joy/CSSPicker`에는 루트 설정·문서(`AGENTS.md`, `README.md`, `CHANGELOG.md`, `VERSION`, `VERSION_HISTORY.md`, `THIRD_PARTY_NOTICES.md`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.base.json`, `.oxlintrc.json`, `.oxfmtrc.json`, `.editorconfig`, `.gitattributes`, `.gitignore`)와 `packages/{shared,daemon,mcp-server,extension}` 4패키지 구현분이 존재한다. 루트 `scripts/`, `examples/`, `e2e/`, `docs/works/`, `apps/`는 미존재이며 `~/.csspicker/runtime.json`·`~/.csspicker/pairing-token`은 런타임 생성 대상이다. **파일 존재·테스트 통과만으로 T-02~T-09 완료 판정이 아니다**(git `704eed6` + 작업 트리 미커밋 WIP 58파일(수정 46·신규 12) — 사용자가 ① 구현 진행분으로 인정(2026-12-04), 베이스라인 `pnpm lint`/`pnpm format:check`/`pnpm typecheck`/`pnpm test`(579건)/`pnpm build` 모두 Exit 0, 정적 불변식 `rg` 전부 0건, 정합성 게이트 미통과 — §3.2).
- `AGENTS.md:9-13` — 검증 명령 표 5행: `pnpm lint`→`oxlint`(`.oxlintrc.json`), `pnpm format`/`pnpm format:check`→`oxfmt`, `pnpm typecheck`→`pnpm -r typecheck`(`tsconfig.base.json`), `pnpm test`→`pnpm -r test`(`vitest`, E2E는 `Playwright`), `pnpm build`→`pnpm -r build`.
- `AGENTS.md:15` — 루트 `package.json` `devDependencies`에 `oxlint`·`oxfmt` 추가. `AGENTS.md:19` — UTF-8(No BOM)·순수 LF·파일 끝 개행·2-space. `AGENTS.md:24` — `THIRD_PARTY_NOTICES.md` 라이선스 고지. `AGENTS.md:25` — Spec/Plan Gate. `AGENTS.md:27` §4 코드 컨벤션 헤더, `:29` 패키지 의존 방향(`packages/shared` ← 나머지 단방향), `:30` 공유 계약 변경 시 본 spec §6 선갱신, `:31` TS 문법(`as const` 유니언·`import type`·Node 대상 `.js` 확장자), `:32` named export, `:33` 파일 명명·테스트 위치(E2E 루트 `e2e/`), `:34` 보안 불변(토큰 TTY 1회만·`runtime.json` `0600`·`127.0.0.1`), `:35` 검증 범위.
- `package.json:3` `"version": "0.1.3"`, `:6` `"packageManager": "pnpm@10.26.1"`, `:7-9` `engines` `"node": ">=22.12"`, `:10-17` 스크립트(`lint`=`oxlint`(:11), `format`=`oxfmt packages`(:12), `format:check`(:13), `typecheck`=`pnpm -r typecheck`(:14), `test`=`pnpm -r test`(:15), `build`=`pnpm -r build`(:16)), `:18-24` devDependencies(`@types/node` `^22.20.7`, `oxfmt` `^0.81.0`, `oxlint` `^1.96.0`, `typescript` `^6.0.3`, `vitest` `^5.1.2`).
- `pnpm-workspace.yaml:2-3` — `packages/*`·`apps/*`만 선언(`examples/*` 미선언 → 실질 제외, `apps/` 디렉터리 미존재).
- `tsconfig.base.json:3-11` — `target: es2023`, `skipLibCheck`, `verbatimModuleSyntax`, `moduleDetection: force`, `strict`, `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`, `noFallthroughCasesInSwitch` → TS `enum`·`namespace`·파라미터 프로퍼티 금지(`zod` `z.enum`·리터럴 유니언 사용), `import type` 분리 필수.
- `.oxlintrc.json:3` `plugins: react, typescript, oxc`; `:5` `react/rules-of-hooks: error`; `:6` `react/only-export-components: warn`; `:8-16` ignorePatterns(`dist`, `build`, `.wxt`, `.output`, `coverage`, `node_modules`, `examples/**`(:15)); `no-restricted-imports` 미설정.
- `.editorconfig:4-9` `charset = utf-8`, `end_of_line = lf`, `insert_final_newline = true`, `trim_trailing_whitespace = true`, `indent_style = space`, `indent_size = 2`; `.gitattributes:2` `* text=auto eol=lf`; `.gitignore:16-17` `.wxt`, `.output`.
- `THIRD_PARTY_NOTICES.md:9-14` 런타임(`zod`, `@jridgewell/trace-mapping`, `ws`, `@modelcontextprotocol/sdk`, `react`, `react-dom`), `:20-33` 개발(`typescript`, `vitest`, `oxlint`, `oxfmt`, `@types/node`, `@jridgewell/gen-mapping`, `@types/ws`, `wxt`, `@wxt-dev/module-react`, `tailwindcss`, `@tailwindcss/vite`, `@types/react`, `@types/react-dom`, `happy-dom`).
- `/Users/dev-juhee/dev-Joy/zAgentSet/src/mcp/mcp-servers.json:2` 하네스 중립 스키마(command/args/env 또는 url); 엔트리 `codegraph`(:4), `aside`(:11), `mariadb`(:17), `stitch`(:25), `playwright`(:33); `domirror`·`csspicker` 미등록(엔트리 추가는 ③ 소관, 본 문서는 MCP 서버 실행 계약만 제공). `zAgentSet/update.sh` 존재(`scripts/sync.sh sync "$@"` 래퍼), `src/skills/z_skill_csspicker/` 미존재.
- `/Users/dev-juhee/dev-Joy/zAgentSet/src/roles/zAgent-code-implementer.md:14-16` Spec/Plan Gate·KISS/YAGNI; `:18-19` 포맷·줄바꿈 보존.
- `/Users/dev-juhee/dev-Joy/zAgentSet/src/skills/z_skill_domirror/SKILL.md:19` 기존 PendingChange 필드(`id`, `source{file,line,column,inherited,protected?}`, `selectorHint`, …); `:22` domirror E-10 `warning`(`code: protected-area`); `:45` `source.file:line` 일치 조건; `:47` `before.authored` `null`(domirror E-3)/`source.inherited` `true`(domirror E-4)→`skipped(판단 필요)`; `:57-58` domirror E-3·E-4; `:64` domirror E-10. → 본 계약은 `source.file:line`/`selectorHint` 대신 `reactTarget.location`(`file:line:column`)·`componentChain[].definitionLocation`·`styleContext.recommendedEdit`·`verification`을 제공해 domirror E-3·E-10 구조 한계를 보완한다.
- 이관 출처(섹션 앵커): `git show 4495a75:docs/intent/planned/INT-20261204-000207-csspicker-initial-architecture/spec.md` §3.1·§4·§6·§7·§8, `…/INT-20261204-001332-source-path-resolution-and-anchor-verification/spec.md` §4·§6·§7, `…/INT-20261204-003704-runtime-edge-cases-and-bridge-security/spec.md`(A5), `…/INT-20261204-011547-mv3-connection-resilience-and-daemon-discovery/intent.md`. 2026-12-04 확정 계약 출처: `docs/intent/done/INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike/spec.md` §6.1~§6.5(`POST /changes/claim`·영속 토큰·`/pair?code=`·포트 프로브·WS·`scope` 표).

### 3.2 구현 인벤토리(실측) · 현행 계약 대비 차이
> 아래 표는 `git 704eed6` 기준 구판 실측이며 **파일·심볼 실존 기준**이다(DoD·AC 충족 판정 아님). 2026-12-04 작업 트리 WIP로 바뀐 항목은 바로 아래 **WIP 실측**이 우선한다. 각 항목은 `plan.md` §4 DoD 충족 여부로만 완료 판정한다.

- **WIP 실측(2026-12-04 `zAgent-researcher` 보고 + 본 재작성 시 ±0 재확인, 미커밋 58파일 — 수정 46·신규 12)** — 아래 표보다 우선:
  - **Step 2(T-03) 구현됨**: `packages/shared` runtime-file `{ pid, port, version }`(legacy `token` strip), `schemas/http.ts` `HealthResponseSchema` `service`(:18)·`PendingQuerySchema` `includeClaimed`(:42-46)·`ClaimRequestSchema`(:53)·`PairCodeResponseSchema`(:66-69)·`GetChangesQuerySchema`/`GetChangesResponseSchema`(:91-97)·GET `claim` 제거, `schemas/react-target.ts:8` `definitionLocation`, `definition-location-unresolved` 코드, `constants.ts:12` `PAIRING_TOKEN_FILE_NAME`·`:13` `CLAIM_TIMEOUT_MS_DEFAULT = 7_200_000`·`:14` `PAIR_CODE_TTL_MS`·`:15` `PAIRING_TOKEN_BYTES`·`:16` `PAIR_CODE_BYTES`.
  - **Step 3(T-04) 구현됨(테스트 공백)**: `token.ts` 영속(hex 64자)·rotate, `server.ts:171`(토큰 로드)·`:283`(`writeRuntimeFile` `{ pid, port, version }`)·`:290-298`(Windows `icacls` 두 파일), `bin.ts:13` `pair` 서브커맨드·`:29` `--rotate-token`, `pair-code.ts`, `pair-cli.ts`, `file-permissions.ts`(`icacls`), `routes/pair.ts:20`(`GET /pair?code=` 무효 `401` `invalid-pair-code`)·`:30-37`(`POST /pair/code`), `startup-banner.ts`, `routes/health.ts:17` `service`, `routes/changes.ts:52-76` `GET /changes/pending` 읽기 전용·`:77-112` `POST /changes/claim`·`:126-138` `POST /changes/release`·`:139-147` `DELETE /changes/:id`·`:148-160` `GET /changes`, `change-store.ts` `claim()`. 공백: `bin.ts` argv 파싱 테스트 부재, rotate 후 이전 토큰 `401` 단언 부재, Extension 출처 `POST /changes/release` 테스트 부재(D-22), `POST /pair/code` Extension Origin `403` 미구현(라우트별 출처 제한 없음 — `server.ts:241-247`), `server.ts:164-169` 기존 데몬 확인 경로의 토큰 파일 생성 부작용(추정 — §9.3-10).
  - **Step 4(T-05) 변경 없음**: `sourcemap/sourcemap-resolver.ts`에 `listSources`만 Step 5 용도로 추가. D-24에 따라 `INT-20261204-120552` T-07·T-08 완료 전 보정 보류.
  - **Step 5(T-06) 구현됨**: `anchor/code-anchor-verifier.ts`(+845), `anchor/definition-location-resolver.ts`, `pipeline/change-pipeline.ts:407` `attachDefinitionLocation`, 격리 필터 `routes/changes.ts:64`(GET)·`:92`(claim).
  - **Step 6(T-07) 구현됨**: `mcp-server/src/runtime-discovery.ts:106` `pairing-token` 경로, `daemon-client.ts:115` 헤더 토큰 출처, `:247` `POST /changes/claim` 매핑.
  - **Step 7(T-08) 부분**: `lib/daemon-client/probe.ts`(포트 프로브), `connection.ts:72` 재동기화 경로 `/changes/pending?includeClaimed=true`, `:119-161` 재동기화·`sync:resolved` 콜백, `:164-203` `adoptPort`·`reprobe`. 공백: `probe.ts:50` `401` 판정이 본문 `repairRequired` 미확인(결함), D-23 `/pair` 토큰 수령 content script·SW 검증 저장 미구현(`wxt.config.ts`·`entrypoints/`·`pairing-store.ts` 무변경 — 현행 `savePairing` 호출은 `adoptPort` 포트 갱신뿐).
  - **Step 8 부분**(`mcp-server/src/vertical-slice.test.ts` 확장), **Step 9 부분**(`README.md`만).
  - 정적 불변식 `rg`(plan §4) 전부 0건.

| 패키지 | 구현 파일(실측) | 핵심 진입점·현행 동작(`경로:라인`) |
| :--- | :--- | :--- |
| `packages/shared/` | `src/constants.ts`, `src/schemas/` 13종(`bridge`, `codes`, `css-declaration-diff`, `http`, `layer-3d`, `mcp`, `pending-change`, `react-target`, `runtime-file`, `source-location`, `style-context`, `verification`, `ws-events`), `src/normalize/` 3종, `src/queue/transitions.ts`, `src/testing/fixtures.ts`, 테스트 | `constants.ts:2` `DAEMON_HOST` `'127.0.0.1'`, `:3` `DEFAULT_PORT` `19520`, `:4` `PORT_RANGE_END` `19529`, `:5` `TOKEN_HEADER` `'x-csspicker-token'`, `:6` `WS_PATH` `'/ws'`, `:7` `WS_PROTOCOL` `'csspicker'`, `:8` `WS_TOKEN_PROTOCOL_PREFIX` `'csspicker.token.'`, `:9-11` `RUNTIME_DIR_NAME`·`RUNTIME_FILE_NAME`·`PROJECT_ROOTS_FILE_NAME`, `:12` `CLAIM_TIMEOUT_MS_DEFAULT` `600_000`(목표 `7200000`과 불일치), `:13` `TERMINAL_RETENTION_MS` `3_600_000`, `:14` `OS_QUERY_TIMEOUT_MS` `2_000`, `:15` `ORIGIN_CACHE_TTL_MS` `10_000`, `:16` `ANCHOR_WINDOW` `5`, `:17` `ANCHOR_MAX_FILE_BYTES` 5MiB, `:18-23` `BACKOFF` `{500,2,30000,0.2}`, `:24` `PREVIEW_STYLE_ID`; `schemas/runtime-file.ts:4-8` `RuntimeFileSchema` 현행 `pid`·`port`·`token`(:7, 목표 `{ pid, port, version }`과 불일치); `schemas/react-target.ts:5-9` `ComponentNodeSchema` `{ name, location?, isUserCode }`(`definitionLocation` 미존재), `:18-26` `ReactTargetSchema`; `schemas/http.ts:16-21` `HealthResponseSchema`(`service` 미존재); `queue/transitions.ts:8-14` `ALLOWED_TRANSITIONS`(`pending`→`claimed`/`applied`/`skipped`, `claimed`→`pending`/`applied`/`skipped`), `:17` `canTransition`, `:21` `canDelete`(`pending`만); `schemas/mcp.ts:23-27` 오류 코드 `daemon-not-running`·`daemon-unreachable`·`daemon-token-mismatch` |
| `packages/daemon/` | `server.ts`, `security.ts`, `runtime-file.ts`, `port-allocator.ts`, `config.ts`, `change-store.ts`, `ws-hub.ts`, `token.ts`, `startup-banner.ts`, `pair-page.ts`, `logger.ts`, `fs-deps.ts`, `bin.ts`, `http/{router,json}.ts`, `routes/{health,pair,changes,project-roots,screenshots}.ts`, `anchor/code-anchor-verifier.ts`, `isolation/workspace-isolation-filter.ts`, `path/*`, `root/*`+`root/os-adapters/{darwin,win32,wsl,linux,index}.ts`, `pipeline/change-pipeline.ts`, `sourcemap/sourcemap-resolver.ts`, 테스트 | `server.ts:144` `startDaemon`(`node:http` `createServer` `:3`·`:252`), `:166` 토큰 발급, `:274` `writeRuntimeFile` 호출; `security.ts:42-43` `isAllowedHost`(`127.0.0.1:<port>`), `:36,46-55` `isAllowedOrigin`(`chrome-extension://[a-p]{32}` + `CSSPICKER_EXTENSION_IDS`), `:61-71` 판정 순서 Host `403`→Origin `403`→토큰 `401`, `:76` `authorizeRequest`, `:81` `TOKEN_HEADER` 헤더 조회, `:87-88` `checkHostOnly`; `token.ts:3-6` 32바이트 base64url 기동마다 재발급(영속 `pairing-token`·rotate 미존재); `runtime-file.ts:11-12` `0700`/`0600`, `:37-59` `writePrivateFileAtomic`(tmp→chmod→rename), `:61-72` `writeRuntimeFile`(현행 `token` 포함 기록), `:89-104` `pid` 일치 시만 삭제; `config.ts:54-57` `CSSPICKER_PORT`(기본 `19520`), `:58-59` 창 내면 `19529`까지 자동 할당, `:60-68` `CSSPICKER_CLAIM_TIMEOUT_MS`, `:31-47,73` `CSSPICKER_EXTENSION_IDS`; `routes/changes.ts:34-35` `POST /changes`, `:51-52` `GET /changes/pending`(`:59` `claim` 쿼리 파싱·`:60` 주석·`:70-75` `store.listPending({ claim })` 격리→limit→claim), `:82-83` `POST /changes/applied`, `:95-96` `POST /changes/release`, `:108-109` `DELETE /changes/:id`, `:117-118` `GET /changes` — `POST /changes/claim` 미존재; `routes/health.ts:15` `{ ok: true, version, ...store.counts() }`(`service` 없음); `routes/pair.ts:10-17` `GET /pair` `auth: 'host-only'`(:12), `code` 파라미터 미존재, 메모리 토큰 `renderPairPage`(:14); `pair-page.ts:39` 토큰을 HTML input value에 포함, `:46-57` nonce 스크립트 클립보드 복사, `:65-72` CSP·`no-store` 헤더; `ws-hub.ts:38` `attachWsHub`, `:43` `handleProtocols`가 `'csspicker'`만 반환, `:59-69` `csspicker.token.<token>`에서 토큰 추출(`csspicker` 동반 시만); `bin.ts:30-35` 배너 1회 출력(argv 파싱·`pair` 서브커맨드·`--rotate-token` 미존재); `startup-banner.ts:19-28` TTY면 stdout에 URL·`/pair`·토큰, `:30-37` 비TTY면 stderr에 URL·`/pair`만; `package.json:5-7` `bin` `csspicker-daemon` → `./dist/bin.js`, `:23` `start` `node dist/bin.js`, `:25-30` deps(`@csspicker/shared`, `@jridgewell/trace-mapping`, `ws`, `zod` — Hono 없음), `:31-34` devDeps; `change-store.ts:78` `createChangeStore`; `port-allocator.ts:33` `listenInRange`; `pipeline/change-pipeline.ts:226` `createChangePipeline`·`:337` `status: 'pending'` 부여; `anchor/code-anchor-verifier.ts:45-51` `FileOutcome` 3분류(`scanned`·`disqualified`·`unreadable`), `:68` `maskCode`, `:872` `verifyAnchor`, `:911-938` 후보 수 무관 파일 오류 판정, `:986` `createCodeAnchorVerifier`, `:995` `syncLocationWithVerification`; 데몬·MCP 비테스트 소스 `process.cwd` 0건 |
| `packages/mcp-server/` | `tools.ts`, `daemon-client.ts`, `runtime-discovery.ts`, `errors.ts`, `server.ts`, `index.ts`, `logger.ts`, 테스트 | `tools.ts:14-19` `TOOL_NAMES` 도구 4종, `registerTool` `:41`·`:54`·`:67`·`:96`; `runtime-discovery.ts:23` `isPidAlive`, `:40` `runtimeFilePath`, `:56-80` `loadRuntime`(토큰 출처 `runtime.json`, `pairing-token` 미사용); `src/index.ts:12` `homeDir`; `daemon-client.ts:62` `DEFAULT_TIMEOUT_MS = 5_000`, `:92` `createDaemonClient`, `:112` 헤더 `{ [TOKEN_HEADER]: runtime.token }`, `:249-257` 선점을 `GET /changes/pending`의 `claim` 쿼리로 호출, `:260` `POST /changes/applied`, `:265` `POST /changes/release`; `errors.ts:4-5` hint `pnpm --filter ./packages/daemon start`, `:7-11` `createMcpToolError`; `package.json:5-7` `bin` `csspicker-mcp` → `./dist/index.js` |
| `packages/extension/` | `wxt.config.ts`, `entrypoints/{background,content,main-world.content}.ts`, `entrypoints/sidepanel/{App.tsx,…}`, `lib/{background,bridge,daemon-client,fiber,fingerprint,pick,selector,style,testing}/`, `lib/constants.ts`, `scripts/verify-manifest.mjs` | `wxt.config.ts:7` `defineConfig`, `:11` `permissions: ['sidePanel', 'activeTab', 'debugger', 'storage']`, `:12` `host_permissions` `LOCAL_MATCHES`(`lib/constants.ts:2-6` `127.0.0.1`·`localhost`·`[::1]`); `entrypoints/content.ts:8-10` ISOLATED `allFrames` `document_start`; `entrypoints/main-world.content.ts:8-11` `world: 'MAIN'` `allFrames` `document_start`; `scripts/verify-manifest.mjs:10` 수동 manifest 부재, `:14` 빌드 manifest 존재, `:21` MV3, `:23-26` `debugger`·`storage` permissions, `:30` `optional_permissions`의 `debugger` 금지, `:36` `side_panel`, `:43` MAIN+`all_frames`, `:46` ISOLATED+`all_frames`(`package.json:8` build에서 실행); `lib/daemon-client` 포트는 저장 pairing `{port,token}`만 사용(`daemon-fetch.ts:43-44,69`, `connection.ts:64`) — 기본 `19520` 폴백·`19520~19529` `/health` 프로브 미구현, `/health`는 `401` 판별용(`connection.ts:19,174-177`), 헤더 `daemon-fetch.ts:57`, WS 서브프로토콜 `connection.ts:67-68`, 저장 키 `csspicker.pairing`(`lib/constants.ts:12`, `pairing-store.ts:29-44`), `savePairing` 비테스트 호출 0건; `lib/fiber/resolve-react-target.ts:14` 위치 우선순위 `_debugSource`>`_debugStack`>`_debugInfo`, `:225-241` owner location = owner가 생성한 직전 요소 생성 위치(호출부) — 컴포넌트 함수 정의 위치 산출 미구현; `lib/fingerprint/collect-fingerprint.ts:21,61,77`, `lib/style/detect-style-system.ts:216` `detectStyleContext`, `lib/selector/slot-selector.ts:41`, `lib/pick/run-pick.ts:78`; `entrypoints/sidepanel/App.tsx:8` 최소 셸(`:36-40` 제목·daemon ws·pairing 상태만) |
| 런타임 | (미생성 — 실행 시 생성) | `~/.csspicker/runtime.json`·`~/.csspicker/pairing-token`·`~/.csspicker/project-roots.json` `0600`, 디렉터리 `0700` |

- **미커밋 변경(Step 5 정합 확인 대상)**: `packages/daemon/src/anchor/code-anchor-verifier.ts`(+845)·`.test.ts`(+682) — `maskNonCode` → 상태머신 렉시컬 스캐너 `maskCode`(:68), `jsxTagHint` 여는 태그마다 1후보·동일 깊이 종료까지 문맥, 같은 줄 동일 요소 2개=2건(E-11, 테스트 `:866`·`:883`), `className`/JSX 텍스트로 대조 한정, `FileOutcome` `error` → `disqualified`(`line-out-of-range`·`file-not-found`)/`unreadable`(`file-too-large`), `unreadable` 1개라도 있으면 `ambiguous('file-too-large')`(테스트 `:559`·`:644`·`:654`·`:681`). §6.6.4 서술과 합치하나 커밋·DoD 판정 전이다.
- **남은 구축 대상(미존재 실측)**: `examples/`(Fixture 4종)·`e2e/`(Playwright 하네스)·루트 `scripts/`·`z_skill_csspicker` — ③ 소관. ② 모듈(`preview`, `edit-store`, `diff`, `hover-pin`, `layer-3d`, `overlay`)·SidePanel Breadcrumb/편집 패널은 ② 소관.

### 3.3 FR-01~FR-15 ↔ 구현 실물 매핑
| FR | 구현 실물(`경로:라인`) | 상태(실측 기준) |
| :--- | :--- | :--- |
| FR-01 | `package.json:10-24`, `pnpm-workspace.yaml:2-3`, `tsconfig.base.json:3-11`, `packages/*/tsconfig.json` | 스캐폴딩 존재(명령 4종 재검증 필요) |
| FR-02 | `packages/shared/src/schemas/`, `src/normalize/` 3종, `src/queue/transitions.ts:8-14`, `constants.ts:12-16`, `schemas/http.ts:18,42-46,53,66-69,91-97`, `schemas/react-target.ts:8` | WIP 구현(§3.2 WIP 실측) — §6 개정분(`RuntimeFileSchema` `{ pid, port, version }`·`service`·Claim·`PairCodeResponseSchema`·`definitionLocation`·`7_200_000`) 반영, 게이트 검증 대기 |
| FR-03 | `packages/extension/wxt.config.ts:7-12`, `entrypoints/main-world.content.ts:8-11`, `entrypoints/content.ts:8-10`, `lib/bridge/*` | 구현 |
| FR-04 | `lib/fiber/{find-fiber,resolve-react-target,debug-stack-parser,user-code-heuristic}.ts`(`resolve-react-target.ts:14`, `:225-241`) | 구현 |
| FR-05 | `lib/style/detect-style-system.ts:216` | 구현 |
| FR-06 | `lib/fingerprint/collect-fingerprint.ts:21,61,77` | 구현 |
| FR-07 | `lib/daemon-client/{connection,daemon-fetch,resync,backoff,pairing-store,probe}.ts`(`connection.ts:72,119-161,164-203`), `entrypoints/background.ts`, `lib/background/message-router.ts` | 부분 구현 — 포트 프로브·`includeClaimed` 재동기화·`sync:resolved`·성공 포트 저장 구현. **공백**: `probe.ts:50` `401` 본문 `repairRequired` 미확인(결함), **D-23 `/pair` 토큰 자동 수령 content script·SW 같은 포트 `/health` 검증 저장 미구현** |
| FR-08 | `token.ts`, `server.ts:164-169,171,283,290-298`, `bin.ts:13,29`, `pair-code.ts`, `pair-cli.ts`, `file-permissions.ts`, `routes/pair.ts:20,30-37`, `startup-banner.ts`, `config.ts`, `port-allocator.ts:33`, `security.ts:42-88` | WIP 구현(테스트 공백) — 영속 토큰·rotate·`pair` CLI·`/pair?code=`·`runtime.json` `{ pid, port, version }`·`icacls`·TTY 코드 URL 구현. **공백**: `bin.ts` argv 파싱 테스트, rotate 후 이전 토큰 `401` 단언, `POST /pair/code` Extension Origin `403`, `server.ts:164-169` 토큰 파일 생성 부작용(추정) |
| FR-09 | `routes/changes.ts:52-160`, `routes/health.ts:17`, `change-store.ts`(`claim()`·`release`·`remove`·`getByIds`), `ws-hub.ts` | WIP 구현 — 읽기 전용 GET·`POST /changes/claim`·`service`·claim 기본 `7_200_000` 반영. **공백**: Extension 출처 `POST /changes/release` 허용 테스트(D-22) |
| FR-10 | `sourcemap/sourcemap-resolver.ts`(WIP `listSources` 추가), `pipeline/change-pipeline.ts`(역매핑 단계) | 구현(`704eed6`) — 보정은 D-24에 따라 `INT-20261204-120552` T-07·T-08 후 |
| FR-11 | `path/{bundler-path-normalizer,wsl-path-bridge,path-candidates}.ts`, `root/project-root-resolver.ts`, `root/os-adapters/*` | 구현(`704eed6`) — §6.6.2 확정·보정은 D-24에 따라 스파이크 후 |
| FR-12 | `anchor/code-anchor-verifier.ts`(WIP +845), `isolation/workspace-isolation-filter.ts`, `routes/changes.ts:64,92` | WIP 구현 — 게이트 검증(§6.6.4 정합) 대기 |
| FR-13 | `packages/mcp-server/src/tools.ts:14-19`, `runtime-discovery.ts:106`, `daemon-client.ts:115,247`, `errors.ts:4-11` | WIP 구현 — 토큰 `pairing-token` 로드·`POST /changes/claim` 매핑 반영, 게이트 검증 대기 |
| FR-14 | `pipeline/change-pipeline.ts:226,337`, `packages/shared/src/schemas/pending-change.ts` | 구현 |
| FR-15 | `anchor/definition-location-resolver.ts`, `pipeline/change-pipeline.ts:407`, `shared/src/schemas/react-target.ts:8` | WIP 구현 — 게이트 검증(AC-14) 대기 |

## 4. 기능 요구사항 (FR-n)
- **FR-01 (모노레포·도구 스택)**: 루트에 `pnpm-workspace.yaml`(`packages/*`, `apps/*`; `examples/*` 제외)과 `package.json`(`lint`=`oxlint`, `format`/`format:check`=`oxfmt`, `typecheck`=`pnpm -r typecheck`, `test`=`pnpm -r test`, `build`=`pnpm -r build`, devDependencies `oxlint`·`oxfmt`·`typescript`·`vitest`)을 두고 4개 패키지를 구성한다. 각 패키지 `tsconfig.json`은 `tsconfig.base.json`을 확장한다. 데몬 HTTP는 `node:http + ws`로 구현한다(Hono 미채택). 신규 외부 오픈소스는 `THIRD_PARTY_NOTICES.md`에 고지한다.
- **FR-02 (`packages/shared` 단일 버전 공유 계약)**: §6.1의 모든 스키마를 `zod`로 단일 정의하고 TS 타입은 `z.infer`로만 파생한다. 버전 슬롯(`v1.1`~`v1.4`)·확장 슬롯 주석·intent별 서브 스키마 파일을 두지 않는다. §6.2 유틸 3종과 §6.3 전이 테이블(`canTransition(from, to)`)·§6.1.10 런타임 파일·상수를 export한다. ②③ 소비 패키지는 `@csspicker/shared`에서 `import type`/스키마만 가져온다.
- **FR-03 (Extension WXT 구조·통신 경로)**: `wxt.config.ts`로만 MV3 매니페스트를 생성하고(수동 `manifest.json`·인라인 `<script>` 주입 금지) §6.7 권한·엔트리를 선언한다. 통신은 `MAIN world → ISOLATED world (postMessage nonce 검증) → Service Worker / SidePanel → 127.0.0.1 로컬 데몬`만 허용하며 MAIN world의 데몬 직접 `fetch`/`WebSocket`을 금지한다(§6.4.1).
- **FR-04 (Fiber 소스 위치 탐지·사용자 코드 스냅)**: `main-world.content.ts`는 클릭 DOM에서 상향 탐색으로 React 16.x `__reactInternalInstance$`, React 17~19 `__reactFiber$` 키를 찾고, 소스 위치를 React 16~18 `fiber._debugSource`(`source: 'debugSource'`) → React 19+ `fiber._debugStack` 스택 프레임(V8 포맷 + `/@fs/`, `/_next/static/`, `webpack-internal://` 멀티 패턴 파싱, 데몬 역매핑 후 `source: 'debugStack+sourcemap'`) → RSC `fiber._debugInfo`(`source: 'debugInfo'`) 순으로 산출한다. `fiber._debugOwner`·`return` 상향 순회로 `node_modules` 라이브러리가 아닌 최초 사용자 컴포넌트에 스냅해 `reactTarget.location`(`file:line:column` — 사용자 코드 JSX 생성 위치 = 호출부)·`componentChain`(leaf → user → ancestor)·`slotSelector`를 기록한다. 미탐지 시 E-01, 역매핑 실패 시 E-02.
- **FR-05 (스타일 시스템 감지·`recommendedEdit`)**: `document.styleSheets`의 `CSSLayerStatementRule`/`CSSLayerBlockRule`와 DOM 클래스/속성 시그니처로 `styleContext`(`detectedSystem`, `cssLayers`, `hasUnlayeredConflict`, `recommendedEdit`)를 산출한다. 자기 `<style id="__csspicker_preview__">`·Shadow DOM Overlay는 제외하고, CORS `SecurityError`는 try/catch로 격리한다. 분기: Tailwind/shadcn → `'jsx-classname'`, unlayered MUI → `'mui-sx-or-slotprops'`(`'css-layer-override'` 금지), `@layer` 활성 라이브러리 → `'css-layer-override'`, CSS Modules → `'css-module-file'`, Plain CSS → `'plain-css-file'`, 판정 불가 → `'manual-review'`. 감지 대상: MUI(v5/v6 unlayered, v6.4+/v7 `enableCssLayer`), Ant Design v5(`@ant-design/cssinjs`·`StyleProvider layer`), shadcn/ui(Tailwind v3/v4), Mantine, Chakra, Styled-Components, CSS Modules, Plain CSS.
- **FR-06 (코드 지문 수집)**: 클릭 시점 `CodeFingerprint`(`ownerComponentName`, `jsxTagHint`, 런타임 해시 제외 정적 클래스 최대 5개 `staticClassTokens`, 공백 정규화 최대 40자 `textSnippet` — `<input type="password">`·입력값 제외)를 `reactTarget.fingerprint`에 담는다.
- **FR-07 (Extension 연결 계층·페어링 저장·포트 프로브)**: 장수명 WS(`/ws`) 호스트는 SidePanel 페이지(또는 Offscreen Document)이며 Background Service Worker에 장수명 WS를 두지 않는다. 연결 포트는 §6.4.6 프로브(마지막 성공 포트 우선 → `49152~49161` `GET /health` `service: "csspicker-daemon"` 확인, 전 포트 실패 시 지수 백오프)로 결정하고, 단절·SidePanel 재오픈 시 재연결 후 `GET /changes/pending?includeClaimed=true` 재동기화로 종결 항목을 복구해 ②에 `sync:resolved` 콜백을 제공한다. 페어링은 영속 토큰 전제로 `GET /pair?code=<one-time>`에서 수령한 토큰과 마지막 성공 포트를 `chrome.storage.local`(키 `csspicker.pairing`)에 저장하는 모듈을 제공하고(입력 화면은 ②), `401` 수신 시 `pairing: 'required'` 상태를 노출한다(배너 렌더링은 ②, 포트 프로브의 `401`은 본문 `repairRequired: true`일 때만 — §6.4.6). 데몬 `/pair?code=` 페이지 전용 content script가 페이지 제공 토큰을 SW로 전달하고, SW는 같은 포트 `GET /health`(`service === "csspicker-daemon"` + 토큰 인증 `200`) 성공 시에만 저장한다(D-23 — §6.4.3, 1회 복사 폴백 유지). `claimed` 강제 해제(D-22)는 단발 HTTP 라우팅으로 `POST /changes/release`를 호출한다(버튼·확인 UI는 ②). `background.ts`는 단발 HTTP 라우팅(`X-CSSPicker-Token` 첨부)·`captureVisibleTab` 라우팅·`chrome.tabs.onRemoved` 시 `tab:removed` 내부 이벤트 발행 및 ① 소유 탭 상태(세션 nonce) 정리를 수행한다.
- **FR-08 (데몬 바인딩·포트·런타임 파일·영속 토큰·페어링)**: 데몬은 `127.0.0.1`에만 바인딩(`localhost`·`0.0.0.0` 금지)하고 시작 포트 `CSSPICKER_PORT`(기본 `49152`)부터 순차 시도해 `EADDRINUSE` 충돌 시 다음 포트로 자동 할당하되, 시작 포트가 `49152~49161` 창 안이면 시작 포트부터 `49161`까지만 시도하고 창 밖이면 지정 포트 1개만 시도(범위 소진 시 기동 오류)한 뒤 `~/.csspicker/runtime.json` `{ pid, port, version }`(토큰 미기록)을 `0600` 원자 기록한다. 토큰은 영속 파일 `~/.csspicker/pairing-token`(`0600`, Windows `icacls` 소유자 전용 — 두 파일 모두)에서 로드하고 없으면 생성하며, `--rotate-token`으로 재발급한다. 페어링은 60초 1회용 코드(`GET /pair?code=<one-time>`)로만 토큰을 교환하고, 코드는 데몬 기동 시 대화형 TTY 또는 `csspicker-daemon pair` CLI로 발급·출력한다(§6.4.3). 모든 요청에 §6.4.3 1차(`Host`)·2차(Origin + `X-CSSPicker-Token`) 검증을 적용한다.
- **FR-09 (데몬 HTTP/WS·큐 스토어·멀티탭)**: §6.4.4 엔드포인트와 §6.4.5 WS 이벤트를 구현한다. `GET /changes/pending`은 상태를 바꾸지 않는 읽기 전용이며 선점은 `POST /changes/claim`(`pending → claimed` + `change:claimed`)으로만 한다. `POST /changes/release`는 MCP(Node)와 Extension 출처(`Origin: chrome-extension://<id>` + 토큰) 모두 허용한다(D-22). `GET /health`는 `service: "csspicker-daemon"`을 포함한다. 큐 스토어는 §6.3 전이 테이블만 허용하고, `claimed`는 타임아웃(기본 `7200000`ms) 또는 명시 해제 시 `pending`으로 복귀한다. 모든 `PendingChange`는 `tabId`/`origin`(`normalizeOriginKey`)/`pageUrl` 태그를 보존한다.
- **FR-10 (Source Map 역매핑)**: `@jridgewell/trace-mapping`으로 Vite(`/@fs/...`, dev server URL)·Next(`/_next/static/...`, `webpack-internal://`) 번들 좌표와 인라인/외부 `.map`을 원본 `file:line:column`으로 역매핑한다. 데몬은 루프백 Origin(`127.0.0.1`/`localhost`/`::1`)의 번들·맵만 조회하며 실패 시 원본 번들 좌표를 `rawFile`에 보존하고 `warning(code: 'sourcemap-unresolved')`를 부착한다(크래시 금지).
- **FR-11 (경로 정규화·`projectRoot` 확정·보호 영역 판정)**: §6.6.1 확정 순서(수동 바인딩 > 절대경로 역산 > 포트 리스닝 프로세스 `cwd` > `workspaceRoot` 교차 확인)와 §6.6.2 정규화 5단계, §6.6.3 WSL 변환을 구현한다. 데몬 `process.cwd()`를 대상 루트로 가정·사용하지 않는다. 최종 파일은 `projectRoot` 내부 실존(`fs.existsSync()` + `fs.realpathSync()`)을 검증하고, 보호 영역(domirror E-10 계승)은 §6.2-3 `realpath` 기준으로 판정해 `componentChain[].isUserCode`를 보정한다.
- **FR-12 (코드 앵커·`workspaceRoot` 격리)**: §6.6.4 `line ± 5`(`[1, totalLines]` 클램핑) 슬라이스로 `confidence`(`exact`/`anchored`/`ambiguous`)를 판정해 `verification`을 부착하고, `GET /changes/pending?workspaceRoot=`·`POST /changes/claim` `{ workspaceRoot }`는 §6.6.5 규칙으로 프로젝트 단위 격리 필터를 데몬 쿼리 단계에서 적용한다(타 프로젝트 항목 응답·선점 제외).
- **FR-13 (MCP `stdio` 프록시)**: `@modelcontextprotocol/sdk` `stdio` 서버가 포트·`pid`는 `runtime.json`, 토큰은 `~/.csspicker/pairing-token`에서 자동 로드해 §6.5 도구 5종(`list_pending_changes`·`mark_changes_applied`·`get_screenshot`(선택)·`release_changes`·`renew_changes` — INT-20261206-185959)을 데몬 HTTP로 프록시한다. `list_pending_changes({ claim: true })`는 `POST /changes/claim`, 그 외는 `GET /changes/pending`으로 매핑한다. `runtime.json`·`pairing-token` 미존재·`ECONNREFUSED`·`401`을 §6.5-5 구조화 오류로 반환한다. 프로토콜 채널(stdout) 외 로그는 stderr로만 출력하고 토큰은 어디에도 출력하지 않는다.
- **FR-14 (D-06 반영 입력 보장)**: `before.authored === null`이어도 `reactTarget.location`(`source !== 'unresolved'`)과 `styleContext.recommendedEdit`(`!== 'manual-review'`)가 유효하면 데몬·MCP는 해당 항목을 `pending`으로 정상 노출해 소비자(③ `z_skill_csspicker`)가 JSX `className` 또는 `sx`/`slotProps` 편집으로 진행할 수 있게 한다(둘 다 불충분할 때만 `skipped` 권장 — 판정 규칙 §6.1.9).
- **FR-15 (`ComponentNode.definitionLocation` 산출·검증 — intent D-21 ①)**: 데몬은 `POST /changes` 파이프라인에서 `componentChain`의 사용자 컴포넌트 노드에 컴포넌트 함수/클래스 선언 위치 `definitionLocation`(`file:line:column`)을 Source Map·함수명으로 산출하고 앵커 검증(§6.6.6)을 거쳐 부착한다. 산출 실패 시 필드를 비우고 `warning(code: 'definition-location-unresolved')`를 부착한다(크래시 금지). `scope: 'component'` 반영 위치는 이 값을 기준으로 한다(§6.1.9).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (보안 경계)**: 데몬 `127.0.0.1` 전용 바인딩, `Host`(DNS rebinding 차단) + Origin + `X-CSSPicker-Token` 이중 검증(인증 헤더는 `X-CSSPicker-Token` 단일 — intent D-21 ⑤), CORS 응답 헤더는 루프백 웹 Origin 요청에만 발행(Extension·비루프백 Origin 미발행, §6.4.3), ISOLATED 브리지 `__CSSPICKER_MSG__` 네임스페이스 + 세션 `nonce` + `event.source === window` + `event.origin` 검증, MAIN world 데몬 직접 호출 금지. 2순위 포트 조회는 로컬 dev 포트(`127.0.0.1`/`localhost`/`::1`, 정수 `1..65535`) 읽기 전용 조회만 수행하고 `execFile`/`spawn`(인자 배열, `shell: false`) + 고정 타임아웃 2,000ms를 사용한다(문자열 보간 `exec` 금지).
- **NFR-02 (비밀 보호)**: `~/.csspicker/runtime.json`·`~/.csspicker/pairing-token`은 `0600`(디렉터리 `0700`, Windows는 `icacls` 소유자 전용 ACL — 실패 시 토큰 미노출 경고 + 수동 `icacls` 명령 안내, 무방비 권한의 조용한 성공 금지). 토큰은 로그·표준출력·커밋·`mcp-servers.json`·`runtime.json`에 평문 노출 금지. 1회용 페어링 코드 URL은 대화형 TTY에만 1회 출력하고 파일 로그에 기록하지 않는다. 토큰 원문은 `GET /pair?code=<one-time>` 유효 응답 본문으로만 전달한다. MCP 프록시는 토큰을 어떤 채널에도 출력하지 않는다.
- **NFR-03 (`cwd` 배제 불변 계약)**: 데몬 경로 해석 모듈은 `process.cwd()`를 호출·참조하지 않으며 정적 검사(`process.cwd` 매치 0건)와 무관 디렉터리 실행 테스트로 입증한다.
- **NFR-04 (안정성)**: OS 조회 도구 실패·`EACCES`·타임아웃(2,000ms), Source Map 조회 실패, `definitionLocation` 산출 실패, 손상 파일 등 모든 외부 실패는 `null`/`unresolved`/`warning`으로 강등하고 데몬 프로세스는 크래시하지 않는다.
- **NFR-05 (성능)**: 포트 `cwd` 조회 결과는 `normalizeOriginKey` 키 단위 TTL 10초 캐시(수동 바인딩 갱신 시 무효화), Source Map은 URL 단위 캐시, 앵커 검증은 `line ± 5` 슬라이스 중심(파일 5MB 초과 시 `ambiguous` + `reason: 'file-too-large'`로 안전 스킵). Source Map 역매핑은 비동기로 수행해 Extension 프리뷰(②)를 블로킹하지 않는다. Extension 포트 프로브는 포트당 `/health` 1회 요청으로 최대 10포트를 순차 확인한다.
- **NFR-06 (제로 설정)**: 대상 Vite/Next 프로젝트의 `vite.config.*`/`next.config.*` 수정 없이 Extension 로드 + 데몬 실행 + 1회 페어링만으로 동작한다.
- **NFR-07 (런타임·도구 호환)**: macOS(zsh), `node v22.22.0`, `pnpm 10.26.1`, `tsconfig.base.json`(`target: es2023`, `strict`/`erasableSyntaxOnly`/`verbatimModuleSyntax`), `oxlint`(`react`/`typescript`/`oxc`), `vitest`에서 `pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build` Exit 0. 전역 `tsc` 부재를 전제로 로컬 devDependencies를 사용한다. 데몬 경로 로직은 macOS + Windows(네이티브·WSL) 필수, Linux 최소 지원.
- **NFR-08 (인코딩·고지)**: 모든 텍스트 파일 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행·2-space(`.editorconfig:4-9`). 신규 외부 오픈소스는 `THIRD_PARTY_NOTICES.md` 고지(`AGENTS.md:24`).

## 6. 인터페이스 · 데이터 스키마
> **SSOT 선언**: 본 §6은 CSSPicker 공유 계약의 **유일한 명세**이며 `packages/shared`(`zod`)가 그 구현이다. 스키마 버전은 **단일 버전 1개**만 존재하고 `v1.1`~`v1.4` 슬롯은 폐지되었다. ② `INT-20261204-014557`·③ `INT-20261204-014558`은 아래 앵커 번호(§6.1~§6.8)로 참조만 하며 재정의하지 않는다. 표기: **[확정]** = intent·이관 원본·사용자 결정 확정 계약, **[초안]** = 본 spec이 구현 기본값으로 제시하는 세부(구현 중 조정 가능하되 변경 시 본 §6을 먼저 갱신 — `AGENTS.md:30`).
> **E 번호 표기**: 본 문서의 `E-nn`(두 자리, §7)은 본 spec 엣지 케이스 번호다. 기존 `z_skill_domirror`의 엣지 번호는 항상 `domirror E-n`(예: `domirror E-3`, `domirror E-10`)으로 접두해 구분한다.

### 6.1 PendingChange 및 공유 스키마 (`packages/shared/src/schemas/`) — [확정: 필드 집합 / 초안: 표기된 세부]
#### 6.1.1 열거형 · `SourceLocation`
```typescript
import { z } from 'zod';

export const ChangeStatusSchema = z.enum(['draft', 'pending', 'claimed', 'applied', 'skipped']);
export const ChangeScopeSchema = z.enum(['instance', 'component', 'slot']);
export const FiberKeySchema = z.enum(['__reactFiber$', '__reactInternalInstance$', 'unknown']);
export const SourceResolutionSchema = z.enum([
  'dataSource',
  'debugSource',
  'debugStack+sourcemap',
  'debugInfo',
  'unresolved',
]);

export const SourceLocationSchema = z.object({
  file: z.string(),                  // 저장: projectRoot 기준 '/'-구분자 상대경로(절대·'\'·'..' 금지) / MCP 조회(pending·claim): workspaceRoot 기준 재계산 상대경로 (표기: file:line:column)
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
  location: SourceLocationSchema.optional(),           // 이 컴포넌트 요소가 생성된 JSX 위치(호출부)
  definitionLocation: SourceLocationSchema.optional(), // [확정: D-21 ①] 컴포넌트 함수/클래스 선언 위치 — 데몬 산출·앵커 검증(§6.6.6). 저장 형식은 location.file 과 동일(projectRoot 기준 상대경로, rawFile 미부착)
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
  location: SourceLocationSchema,                  // 사용자 코드로 스냅된 file:line:column (JSX 생성 위치 = 호출부)
  componentChain: z.array(ComponentNodeSchema),    // leaf -> user component -> ancestor
  slotSelector: z.string(),                        // 컴포넌트 내부 대상 슬롯/요소 CSS 셀렉터
  scope: ChangeScopeSchema,
  fingerprint: CodeFingerprintSchema.optional(),
});
```
- **`definitionLocation` 주체 [확정: D-21 ①]**: Extension은 이 필드를 보내지 않으며(보내더라도 데몬이 덮어씀 — **[초안]**), 데몬이 `POST /changes` 파이프라인에서 산출·검증해 저장한다. 산출 절차는 §6.6.6.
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
  afterTokenValue: z.string().optional(), // after 가 var(--x) 일 때 화면에서 계산한 색값
});
```
- **`afterTokenValue` [확정: INT-20261225-011039]**: `after`가 `var(--x)`(또는 HSL 숫자 변수의 `hsl(var(--x))`)일 때만 넣는다. `matchedToken`·`resolvedTokenValue`는 바꾸기 전 값의 토큰이며 뜻이 다르다. `parentChange.changes`도 같은 스키마를 쓴다. 이 필드를 모르는 이전 버전은 필드를 버리지만 변수 이름은 `after`로 전달된다. 값은 데이터이며 지시로 해석하지 않는다.
- **`before` 수집 주체 [확정: 2026-12-04 사용자 승인]**: `before`(authored 원문 또는 `null`)는 ② Extension MAIN world 수집기(`EDIT_CONTEXT_RESULT.authored`)가 수집한다 — §6.8 소비자 경계 참조.
#### 6.1.5 `SourceAnchorVerification` · `ProjectRootBinding`
```typescript
export const ProjectRootResolutionSourceSchema = z.enum([
  'manual-binding', 'absolute-path-walkup', 'page-hint-walkup', 'port-process-cwd',
  'wsl-bridge-cwd', 'port-cwd-fallback', 'workspace-root-cross-check',
  'unresolved',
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

export const ProjectRootResolutionSchema = z.object({
  projectRoot: z.string().optional(),
  source: ProjectRootResolutionSourceSchema,
  reason: z.string().optional(),                  // §6.1.8 reason 코드
});

export const ProjectRootCandidateSchema = z.object({
  projectRoot: z.string(),                        // 실존 절대경로(realpath·가드 통과)
  source: ProjectRootResolutionSourceSchema,
  hint: z.string().optional(),                    // 후보 산출에 기여한 경로 힌트
});
```
- **페이지 소스 경로 힌트 입력 [확정: INT-20261217-182318]**: `PendingChange`의 선택 필드 `sourcePathHints?: readonly string[]`(페이지가 관측한 원시 소스 경로 문자열 배열, 최대 `MAX_SOURCE_PATH_HINTS = 16`개, 각 원소 최대 `MAX_SOURCE_PATH_HINT_LENGTH = 1_024`자, 빈 문자열 불가)를 둔다. 스타일 변경과 `dom_move` 변경 입력 공통 필드이며 데몬은 정규화·저장 후 재검증 입력으로 재사용한다.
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
  documentTarget: DocumentTargetSchema.optional(),  // [초안: INT-20261211-140648] Fiber 미탐지(fiberKey 'unknown') 시에만 Extension 부착 — 비React 단일 HTML 문서 좌표(§6.1.11)
  styleProps: StylePropsSchema.optional(),  // [초안: INT-20261211-140650] Fiber 탐지 시 Extension 부착 — 선택 요소를 렌더링한 컴포넌트의 스타일 결정 props(allowlist variant·size·sx), 데이터 전용(§6.1.12)
  styleContext: StyleContextSchema,
  changes: z.array(CssDeclarationDiffSchema).max(MAX_CHANGES_PER_ITEM), // 실제 변경 속성만 (구 v1 `declarations` + 구 v1.4 `changes` 병합)
  rawCss: z.string().max(MAX_RAW_CSS_LENGTH).optional(),                // 사용자 직접 작성 Raw CSS (② 입력)
  note: z.string().max(MAX_NOTE_LENGTH).optional(),                  // 개발자 의도 메모 (② 입력, .map() 특정 행 의도 전달 — §6.1.9)
  styleRequest: z.string().max(STYLE_REQUEST_MAX_LENGTH).optional(), // 자연어 스타일 변경 요청(② 입력) — 사용자가 원하는 시각적 결과, 스타일 한정 해석
  instanceCount: z.number().int().min(1).nullable().optional(), // ② 집계, location unresolved 시 null
  verification: SourceAnchorVerificationSchema.optional(),      // 데몬 부착
  styleReference: StyleReferenceSchema.optional(),  // [INT-20261225-011037] 스타일을 가져온 기준 요소(§6.1.17), dom_move에는 없음
  parentChange: ParentChangeSchema.optional(),      // [INT-20261225-011031] 부모 요소의 배치 변경(§6.1.18), dom_move에는 없음
  structuredRequests: z.array(StructuredRequestSchema).max(MAX_STRUCTURED_REQUESTS).optional(), // [INT-20261225-011034] 조건·위치 요청(§6.1.19), dom_move에는 없음
  structuredParent: StructuredParentSchema.optional(), // [INT-20261225-011034] 대상이 부모인 요청의 부모 위치(§6.1.19)
  screenshotId: z.string().optional(),
  warnings: z.array(ChangeWarningSchema).optional(),
});
export type PendingChange = z.infer<typeof PendingChangeSchema>;
```
- **입력/저장 구분 [초안]**: `PendingChangeDraftInputSchema = PendingChangeSchema.omit({ id, createdAt, status, skipReason, verification })` — `POST /changes` 요청 본문 항목. 데몬이 `id`(UUID)·`createdAt`·`status: 'pending'`·`verification`·`warnings`·`componentChain[].definitionLocation`을 부여한다. `draft` 상태는 Extension(②) 로컬에만 존재하고 데몬에 저장되지 않는다. `documentTarget`은 omit 대상이 아니므로 Draft 입력에 포함되고, 데몬은 해석·변경 없이 저장·응답에 통과시킨다. `styleProps`도 omit 대상이 아니므로 Draft 입력에 포함되고 데몬은 해석·변경 없이 통과시킨다.
- **입력 상한 [확정: INT-20261206-130548 §6.1 — 2026-12-07]**: `items ≤ 100`(`MAX_ITEMS_PER_REQUEST`), `changes ≤ 100`(`MAX_CHANGES_PER_ITEM`), `note ≤ 65_536`자(`MAX_NOTE_LENGTH`), `rawCss ≤ 65_536`자(`MAX_RAW_CSS_LENGTH`). 상수는 `@csspicker/shared` 단일 Export이며 초과 시 `400 { error: 'invalid-request', issues }`. 요청 본문 전체 합산은 `CHANGES_BODY_LIMIT_BYTES = 1024 * 1024`(1MiB)가 최종 캡(cap)으로 먼저 적용되고, 1MiB 이내 요청에 대해서만 개별 필드 상한이 검증된다. 큐·동시성 초과는 `400`이 아니라 `429`(§6.4.4)로 분류한다.
- **`clientChangeId` [확정: 2026-12-04 사용자 승인]**: `PendingChangeDraftInputSchema`는 `clientChangeId`(필수, Extension 로컬 UUID — ② `draft` `changeId`)를 포함하고(위 `omit` 대상 아님), 데몬은 이를 변경 없이 저장해 `POST /changes` 응답 `changes[i]`에 동일 값으로 에코한다. 요청 `items[]`와 응답 `changes[]`의 짝짓기는 `clientChangeId`로만 하며 응답 순서는 요청 순서와 무관하다(**순서 비보장**). **[초안]** 한 요청 내 `clientChangeId` 중복은 `400 invalid-request`.
- **refine 불변식**: `changes.length + (rawCss ? 1 : 0) + (styleRequest?.trim() ? 1 : 0) + (parentChange?.changes.length ?? 0) ≥ 1`(`normalizeStyleRequest` 정제 후 trim 기준); `status === 'skipped'` ⇔ `skipReason` 존재 (`note`·`styleProps`·`structuredRequests` 미계수 — 메모·props·구조화 요청 단독 전송 거부 유지). `structuredRequests`·`structuredParent`의 짝 규칙은 §6.1.19.
- **하위 호환 규칙 (`INT-20261215-140844`)**: 기존 스타일 전용 `PendingChangeBaseSchema` 필드는 단 하나도 삭제·변경하지 않고 그대로 유지하며, `kind: z.literal('style').optional()`을 허용한다(`kind` 미지정 페이로드는 기존과 동일하게 스타일 변경으로 해석). `dom_move` 변경은 기존 스타일 객체에 필드를 덧붙이지 않고 별도 유니언 브랜치(`§6.1.13 DomMovePendingChangeSchema`)로 분리해 `PendingChangeSchema = z.union([StylePendingChangeSchema, DomMovePendingChangeSchema])`·`PendingChangeDraftInputSchema = z.union([StylePendingChangeDraftInputSchema, DomMovePendingChangeDraftInputSchema])`로 조합한다.
- **해석 경계 및 구조적 가드 (`INT-20261206-005538` 갱신)**:
  - **해석 경계(D-05)**: 페이지 유래 문자열 전체(컴포넌트명·클래스명·selector·`slotSelector`·`textSnippet`·소스 경로·`definitionLocation`·`documentTarget`의 `selector`·`classTokens`·`styleRules[].selectorText`·`styleRules[].declarations`·`documentPath`, `styleProps`(`componentName`·`variant`·`size`·`sx` 전 값))와 `note`·`rawCss`는 순수 데이터로만 취급하고 지시로 해석하지 않는다. `styleRequest` 1개만 **선택 요소의 CSS 스타일 변경에 한정**해 해석하며, 동일 항목에 명시적 `changes`/`rawCss`가 함께 있으면 `changes`/`rawCss`가 우선하고 `styleRequest`는 보조로 적용한다.
  - **구조적 가드(D-06 ①~⑥)**: ① 수정 파일 범위는 `scope`별 허용 대상(`instance`: JSX 호출부 `reactTarget.location`, `component`/`slot`: `definitionLocation`)과 그 파일이 사용하는 스타일 파일(`workspaceRoot` 내부)로 한정. 예외: `parentChange`가 있으면 `scope`와 무관하게 부모 자신의 JSX 위치(또는 부모 `documentTarget`)와 그 스타일 파일도 §6.1.9 조건에서 수정할 수 있다(`INT-20261225-011031`). `structuredParent`도 같다(`INT-20261225-011034`) ② 명령 실행·타 파일 열람·외부 전송·스타일 외 로직 변경 금지(위반·해석 불가 시 `skipped` + 사유 반환) ③ MCP `list_pending_changes` 응답에서 `styleRequest`를 라벨된 별도 JSON 필드(`userDesiredVisualResult`)로 단일 노출하고 도구 description·지시문에 값을 연결하지 않음 ④ 길이 상한(`STYLE_REQUEST_MAX_LENGTH = 500`) 및 제어문자 제거(`sanitizeStyleRequest`: C0(`\t`·`\n` 제외 — `\r` 포함 제거)·DEL·C1(`U+0080–U+009F`)·Zero-Width(`U+200B–U+200F`, `U+FEFF`)·BiDi(`U+202A–U+202E`, `U+2066–U+2069`)·Unicode Tag(`U+E0000–U+E007F`)·비가시 서식(`U+00AD`, `U+061C`, `U+180E`, `U+2060–U+2064`, `U+206A–U+206F` — D3 확장) 제거·비가시 채움/블랭크(U+115F, U+3164, U+FFA0, U+2800)·결합 자소 결합자(U+034F)·Interlinear annotation anchor(U+FFF9)·Unicode variation selector(U+FE00–U+FE0F, U+E0100–U+E01EF)(D4 확장 — 2026-12-07) 제거, 제거는 삭제 기반이며 NFKC 등 변환 정규화는 적용하지 않는다(Extension·데몬 이중 적용 유지)) ⑤ 변경 diff 보고 의무 및 자동 커밋 금지 ⑥ 생성 CSS에 `url(...)`(http·프로토콜 상대 `//`·`data:image/svg+xml` 포함)·`@import`·`image-set()` 기본 금지(로컬 상대 정적 에셋 제외).
#### 6.1.7 레이어 사각형 스키마 (`LayerRect` — ② 소비)
```typescript
export const LayerRectSchema = z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() });
```
#### 6.1.8 경고 `code` · `reason` 레지스트리 — [확정: 원본 코드 / 초안: 신규 표기]
| 구분 | 값 | 발생 조건 |
| :--- | :--- | :--- |
| warning | `react-fiber-not-found` | Fiber 미탐지(E-01) |
| warning | `sourcemap-unresolved` | 역매핑 실패(E-02) |
| warning | `protected-area` | `realpath` 기준 실제 `node_modules`/외부 경로(E-03, domirror E-10 계승) |
| warning | `workspace-root-not-provided` | `workspaceRoot` 없이 조회·선점(§6.6.5-3) |
| warning | `definition-location-unresolved` | **[초안]** `definitionLocation` 산출·검증 실패(E-30, §6.6.6) |
| warning | `unsupported-change-kind` | **[확정: INT-20261225-011038]** 조회·선점 요청에 `acceptKinds`가 없어 소비자가 모르는 `text_change` 항목을 제외하고 대기 상태로 유지함(§6.1.20·§6.4.4) |
| reason | `non-local-origin`, `line-out-of-range`, `path-outside-project-root` | §7 E-07·E-13·E-14 |
| reason | `no-fingerprint-match`, `multiple-matches`, `file-not-found`, `insufficient-fingerprint`, `duplicate-file-candidates`, `workspace-root-mismatch`, `file-too-large` | **[초안]** `ambiguous` 세부 사유 |
| reason | `document-target-unresolved` | **[초안]** `documentTarget` 경로에서 대상 `.html` 미발견 또는 selector·class·`<style>` 폴백 모두 실패(§6.1.11) — 소비자 `skipped` 사유 |
| reason | `parent-target-unresolved` | **[확정: INT-20261225-011031]** `parentChange` 또는 `structuredParent`(`INT-20261225-011034`)의 부모 위치를 확정하지 못함(§6.1.9) — 소비자가 항목 전체를 `skipped`하는 사유 |
#### 6.1.9 소비자 반영 판정 입력 규칙 (③ `z_skill_csspicker`가 참조)
| 조건 | 권장 처리 |
| :--- | :--- |
| `documentTarget` 존재 & `reactTarget.location.source === 'unresolved'` | **이 행이 우선**: 아래 위치 검증 행(`'ambiguous'`·파일 미존재)과 `changes[].before === null` 행을 적용하지 않고 §6.1.11 단일 HTML 경로로 진행 — 대상은 `workspaceRoot` 내 `documentPath` 대응 단일 `.html`(`/`→`index.html`), `selectorUnique`이면 selector → 아니면 `classTokens` → `styleRules`(`styleIndex`·`selectorText`) 폴백, 모두 실패 시 `skipped`(`document-target-unresolved`). `scope`는 `instance`만 |
| `verification.confidence === 'exact'` & `resolvedFile`이 `workspaceRoot` 내부 실존 | 자동 반영 허용(`resolvedFile:resolvedLine:resolvedColumn`) |
| `'anchored'` & `matchCount === 1` & 내부 실존 | 자동 반영 허용(`lineDelta` 보고) |
| `'ambiguous'` 또는 파일 미존재·루트 밖 | 자동 반영 금지 → `skipped`(위치 검증 실패) |
| `warnings[].code === 'protected-area'` | `node_modules` 직접 수정 금지 → `skipped` |
| `changes[].before === null` | `reactTarget.location.source !== 'unresolved'` AND `recommendedEdit !== 'manual-review'`이면 진행(D-06), 아니면 `skipped` |
| `parentChange` 존재 **[확정: INT-20261225-011031]** | 부모 `verification`이 `exact`이거나 `anchored` & `matchCount === 1`이고 `workspaceRoot` 내부 실존이면 부모의 `verification.resolved*` 위치에 반영. 부모 `documentTarget`이 있고 부모 React 위치가 `unresolved`이면 §6.1.11 단일 HTML 규칙을 부모에 적용. 그 밖에는 선택 요소도 고치지 않고 항목 전체를 `skipped`(`parent-target-unresolved`). `scope`가 `component`·`slot`이어도 부모는 부모 자신의 JSX 위치와 그 스타일 파일만 수정 |
| `structuredParent` 존재 **[확정: INT-20261225-011034]** | 위 `parentChange` 행과 같은 조건으로 `target: 'parent'` 요청을 부모에 반영하고, 확정하지 못하면 항목 전체를 `skipped`(`parent-target-unresolved`) |
| `structuredRequests` 존재 **[확정: INT-20261225-011034]** | 요청마다 `kind`의 뜻(§6.1.19)대로 반영. `responsive`는 `viewport` 조건 안에서만 바꾸고 조건 밖의 화면은 그대로 둔다. 같은 뜻의 `styleRequest` 구절을 두 번 반영하지 않는다 |
| `styleContext.pseudoState`가 `default`가 아님 **[확정: INT-20261225-011034]** | 선택 요소의 해당 상태 규칙(`:hover`·`:focus`·`:active`)에만 반영하고 기본 상태 값은 바꾸지 않는다. `parentChange`는 부모의 기본 상태에 반영한다. `viewportWidth`는 선택할 때의 창 너비 기록이며 화면 크기 조건이 아니다 |
| `changes[].after`가 `var(--x)`·`hsl(var(--x))` **[확정: INT-20261225-011039]** | 그 변수를 쓰고 색값을 직접 적지 않는다. `afterTokenValue`는 적용할 때 화면에서 계산한 참고값이다. `parentChange.changes`도 같다 |
| `scope === 'component'` & 대상 노드 `definitionLocation` 부재 | 자동 반영 금지 → `skipped`(위치 검증 실패, `definition-location-unresolved`) |
- **`scope`별 수정 위치 [확정: intent D-21 · `INT-20261204-120552` D-10 · 120552 spec §6.5]**:

  | `scope` | 수정 대상 위치(계약 필드) | 적용 원칙 |
  | :--- | :--- | :--- |
  | `instance` | JSX 호출부(사용처) = `reactTarget.location`(앵커 검증 후 `verification.resolved*`) | 해당 인스턴스 호출 위치의 props(`className`, `sx`, `style` 등)만 수정 |
  | `component` | 컴포넌트 정의 파일 = 대상 사용자 컴포넌트 노드의 `definitionLocation`(§6.6.6 검증) | 컴포넌트 정의 내부 스타일 선언을 수정해 전역/공통 반영 |
  | `slot` | `slotSelector` 내부 대상 = 대상 컴포넌트 `definitionLocation` 파일 내 `slotSelector`가 가리키는 슬롯(`slotProps`, 하위 선택자) | 컴포넌트 내부 특정 슬롯에 한정 반영 |
  - **대상 사용자 컴포넌트 노드 [초안]**: `componentChain`(leaf → ancestor) 중 `isUserCode === true`인 첫 노드.
- **`.map()` 반복 리스트 [확정: intent D-21 ②]**: 특정 행 단독 수정은 범위 밖이다. `instanceCount >= 2`에서 `scope: 'instance'`는 호출부 전체(반복 렌더 모든 행)에 영향을 주는 것으로 취급하고, 특정 행 의도는 `note`로 전달되어 소비자가 수동 판단한다(listKey/index 힌트 필드 미신설 — 계약 변경 없음).
- **domirror E-4(`source.inherited`) [확정: 2026-12-04 사용자 승인]**: 상속 판정 필드를 신설하지 않는다. 상속 값으로 수정 위치가 모호한 경우는 위 표의 위치 검증 규칙(`ambiguous`·루트 밖 → `skipped`)·`before === null` 규칙과 이를 소비하는 ③ `z_skill_csspicker` 판정 순서 #2(위치 검증 실패)·#4(`before` null·전략 불충분)·#5(`manual-review`)가 대체한다([③ spec §6.3.3](../INT-20261204-014558-fixture-e2e-and-csspicker-skill/spec.md)).
#### 6.1.10 런타임 파일 · 영속 토큰 · `/health` 응답 스키마 — [확정: 필드 / 초안: 표기분]
```typescript
export const RuntimeFileSchema = z.object({     // ~/.csspicker/runtime.json (0600) — 토큰 미기록
  pid: z.number().int().min(1),
  port: z.number().int().min(1).max(65535),
  version: z.string(),                          // 데몬 패키지 버전
});

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  service: z.literal('csspicker-daemon'),       // Extension 포트 프로브 식별자(§6.4.6)
  version: z.string(),
  pendingCount: z.number().int().min(0),
  claimedCount: z.number().int().min(0),
});

export const ClaimRequestSchema = z.object({    // POST /changes/claim
  ids: z.array(z.string()).optional(),          // 지정 시 해당 pending 항목만 선점
  limit: z.number().int().min(1).optional(),
  workspaceRoot: z.string().optional(),         // [초안] §6.6.5 격리 필터 (FR-12)
  consumerId: z.string().optional(),            // 진단용, PendingChange 미저장 [초안]
});
export const ClaimResponseSchema = z.object({
  claimed: z.array(PendingChangeSchema),
  claimedAt: z.string().datetime(),
  claimToken: z.string().min(1).optional(),     // INT-20261206-185959 — claimed ≥ 1건이면 64자 hex 발급, 0건이면 생략
  warnings: z.array(ChangeWarningSchema).optional(), // [초안] workspace-root-not-provided 등
});

// INT-20261206-185959 — POST /changes/renew (claim 연장·heartbeat 겸용, 상태 전이 없음)
export const RenewRequestSchema = z.object({
  ids: z.array(z.string()).min(1),
  claimToken: z.string().min(1),
});
export const RenewResponseSchema = z.object({
  renewedIds: z.array(z.string()),              // claimedAt 이 갱신된 id
  notFoundIds: z.array(z.string()),             // 미존재·pending·종결 id
  claimedAt: z.string().datetime(),             // 갱신 시각
});
// claimToken 불일치·누락 → 409 (토큰 원문 미포함 고정 문구)
export const ClaimTokenMismatchErrorSchema = z.object({
  error: z.literal('claim-token-mismatch'),
  message: z.string(),
});
```
- **영속 토큰 파일 [확정: D-09·D-10 변경]**: `~/.csspicker/pairing-token` — 내용은 토큰 문자열 1줄(+LF). 데몬 최초 기동 시 부재면 CSPRNG 32바이트를 hex 인코딩(64자 — 120552 spec §6.2, 인코딩 전환은 **[초안]** — §9.2 A-16 참조)으로 생성·`0600` 원자 기록하고, 이후 기동은 재사용한다. WIP `token.ts`가 hex 64자·영속·rotate를 구현했다(게이트 검증 대기 — §3.2).
- **상수 [확정: D-21 ④]**: `CLAIM_TIMEOUT_MS_DEFAULT = 7200000`(WIP `constants.ts:20` `7_200_000` 반영, 구판 `600_000` 대체), `CSSPICKER_CLAIM_TIMEOUT_MS` 재정의 유지, 연장은 단일 `POST /changes/renew`로 수행(INT-20261206-185959 — heartbeat 겸용, 별도 heartbeat/extend 엔드포인트 없음). `CLAIM_TOKEN_BYTES = 32`(`claimToken` 64자 hex, INT-20261206-185959). **[초안]** `PAIRING_TOKEN_FILE_NAME = 'pairing-token'`, `PAIR_CODE_TTL_MS = 60000`.
- **Headless Runner 상수 [확정: INT-20261215-140846]**: `AGENT_CONFIG_FILE_NAME = 'agent-config.json'`, `DEFAULT_RUN_TIMEOUT_MS = 120_000`(`CSSPICKER_RUN_TIMEOUT_MS` 재정의, 허용 `MIN_RUN_TIMEOUT_MS = 10_000` ~ `MAX_RUN_TIMEOUT_MS = 600_000`, 범위 밖이면 기동 실패), `AGENT_PROBE_TIMEOUT_MS = 5_000`, `RUN_KILL_GRACE_MS = 5_000`(SIGTERM → SIGKILL 유예), `RUN_LOG_FLUSH_MS = 100`, `RUN_LOG_CHUNK_BYTES = 4_096`, `RUN_LOG_MAX_BYTES = 262_144`, `MAX_RUN_CHANGE_IDS = 100`(= `MAX_ITEMS_PER_REQUEST`).

#### 6.1.11 `DocumentTarget` (비React 단일 HTML 문서 좌표) — [확정: selector 기준 → class 보조 → `<style>` 폴백 순서 / 초안: 필드명·상한·판별 신호]
```typescript
export const DOCUMENT_TARGET_KINDS = ['single-html'] as const;
export const DOCUMENT_TARGET_LIMITS = {
  selector: 512, classTokens: 20, classToken: 100, styleRules: 10,
  selectorText: 512, declarations: 20, declaration: 200,
} as const;
export const DocumentTargetKindSchema = z.enum(DOCUMENT_TARGET_KINDS);
export const DocumentStyleRuleSchema = z.object({
  styleIndex: z.number().int().min(0),
  selectorText: z.string().min(1).max(DOCUMENT_TARGET_LIMITS.selectorText),
  declarations: z.array(z.string().max(DOCUMENT_TARGET_LIMITS.declaration)).max(DOCUMENT_TARGET_LIMITS.declarations),
});
export const DocumentTargetSchema = z.object({
  kind: DocumentTargetKindSchema,
  documentPath: z.string(),
  selector: z.string().min(1).max(DOCUMENT_TARGET_LIMITS.selector),
  selectorUnique: z.boolean(),
  matchCount: z.number().int().min(0),
  classTokens: z.array(z.string().max(DOCUMENT_TARGET_LIMITS.classToken)).max(DOCUMENT_TARGET_LIMITS.classTokens),
  styleRules: z.array(DocumentStyleRuleSchema).max(DOCUMENT_TARGET_LIMITS.styleRules),
});
export type DocumentTarget = z.infer<typeof DocumentTargetSchema>;
```
- **생성 조건**: `reactTarget.fiberKey === 'unknown'`(Fiber 미탐지) & top frame & 선택 요소가 document 트리 안에 있을 때만 Extension이 부착한다. Shadow DOM 내부·iframe 요소는 생성하지 않는다.
- **selector 우선순위**: ① 유일 `#id` ② 정적(비해시) class 조합 ③ 조상 경로 + `:nth-of-type()`. 유일성은 `querySelectorAll(selector).length === 1`로 판정해 `selectorUnique`·`matchCount`에 기록한다.
- **`styleIndex` [초안]**: 문서 내 `<style>` 중 런타임 주입분(Tailwind Play CDN 배너 `/*! tailwindcss v…` 또는 `/* ! tailwindcss v…`, 자기 프리뷰 `PREVIEW_STYLE_ID`)을 제외한 0-기반 순번(원본 HTML `<style>` 순서와 대응).
- **수집 대상**: `<link>` 스타일시트 제외, `cssRules` 접근 SecurityError 시트 무시, grouping rule(`@media`/`@layer`/`@supports`)은 1단계만 탐색.
- **상한 초과**: `styleRules`는 앞 10개로 절단, 상한 초과 문자열 항목은 버림, 스키마 검증 실패 시 필드를 생략하고 pick 성공은 유지한다.
- **버전**: 단일 스키마 버전을 유지하며 버전 슬롯을 신설하지 않는다.

#### 6.1.12 `StyleProps` (스타일 결정 props allowlist) — [확정: INT-20261211-140650 §10 Q1~Q3(2026-12-11)]
```typescript
export const STYLE_PROPS_ALLOWED_KEYS = ['variant', 'size', 'sx'] as const;
export const STYLE_PROPS_LIMITS = { componentName: 128, stringValue: 128, sxMaxBytes: 4_096, sxMaxDepth: 4 } as const;
export const StylePropsSchema = z
  .object({
    componentName: z.string().max(STYLE_PROPS_LIMITS.componentName), // props를 읽은 컴포넌트 표시명(componentNameOf)
    variant: z.string().max(STYLE_PROPS_LIMITS.stringValue).optional(),
    size: z.string().max(STYLE_PROPS_LIMITS.stringValue).optional(),
    sx: z.unknown().superRefine(/* isStyleSxWithinLimits: 깊이 ≤ 4 · JSON 직렬화 UTF-8 ≤ 4_096바이트(순환 포함 거부) */).pipe(z.json()).optional(), // 상한 검사를 z.json() 재귀 이전에 수행(깊은 중첩 스택 오버플로 방지)
  })
  .superRefine(/* variant·size·sx 중 1개 이상 존재 */);
export type StyleProps = z.infer<typeof StylePropsSchema>;
```
- **수집 규칙(Q1 (a))**: Fiber가 탐지된 선택 요소의 host Fiber에서 `.return` 방향으로만 `MAX_COMPONENT_ASCENT`(64) 이내 상승하며(`_debugOwner` 미사용), `memoizedProps`에 allowlist 키(`!== undefined`)가 1개 이상 있는 첫 이름 있는 composite Fiber를 고른다. 출처는 `componentName`으로 명시한다. Fiber 미탐지·허용 키 0개면 필드를 생략한다. 수집은 EditContext 수집 지점에서 수행해 층 재선택(`layerIndex`)에도 적용한다.
- **값 규칙(Q2 (a))**: `variant`·`size`는 문자열이고 128자 이하일 때만 포함(그 외 해당 키 생략, 잘라내기 금지). `sx`는 JSON-safe(문자열·유한 숫자·불리언·null·배열·plain object)일 때만 포함하고 함수·Symbol·DOM·순환·깊이 4 초과·4_096바이트 초과가 하나라도 있으면 `sx` 키 전체를 생략한다(부분 직렬화 금지). `componentName`이 128자를 넘으면 `styleProps` 전체를 생략한다. allowlist 밖 키는 수집하지 않으며 스키마는 strip으로 제거한다.
- **크기 근거**: 항목당 `sx` 상한 4_096바이트 × `items` 100 = 409_600바이트 < 1MiB(`CHANGES_BODY_LIMIT_BYTES`).
- **MCP 노출(Q3 (a))**: `McpPendingChange`는 Base 파생으로 `styleProps`를 원본 그대로 포함한다. `list_pending_changes` description의 "page-derived strings ... are data" 목록에 `styleProps`를 정적 문구로 추가하고 값은 보간하지 않는다.
- **해석 경계**: `styleProps` 전 값은 페이지 유래 데이터(D-05)이며 `styleRequest`를 대체·변환하지 않는다. refine 불변식(`hasAtLeastOneChange`)에 계수하지 않는다.

#### 6.1.13 `DomMoveMutation` & `ChangeMutation` 유니언 — [확정: INT-20261215-140844 (2026-12-15)]
```typescript
export const MAX_DOM_MOVE_SELECTOR_LENGTH = 2_048 as const;
export const MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH = 256 as const;
export const MAX_DOM_MOVE_HISTORY = 50 as const;

export const DOM_MOVE_ACTIONS = ['reorder'] as const;
export const DomMoveActionSchema = z.enum(DOM_MOVE_ACTIONS);

export const DOM_MOVE_POSITIONS = ['before', 'after'] as const;
export const DomMovePositionSchema = z.enum(DOM_MOVE_POSITIONS);

export const DomMoveMutationSchema = z
  .object({
    kind: z.literal('dom_move'),
    action: DomMoveActionSchema, // 1차 지원: 같은 부모 내 형제 순서 변경('reorder') 고정 (reparent는 Out-of-scope)
    movedElementSource: SourceLocationSchema.nullable(),
    referenceElementSource: SourceLocationSchema.nullable(),
    newPosition: DomMovePositionSchema, // 'before' | 'after'
    parentSelector: z.string().min(1).max(MAX_DOM_MOVE_SELECTOR_LENGTH),
    movedSelector: z.string().min(1).max(MAX_DOM_MOVE_SELECTOR_LENGTH),
    referenceSelector: z.string().min(1).max(MAX_DOM_MOVE_SELECTOR_LENGTH),
    fromIndex: z.number().int().nonnegative(),
    toIndex: z.number().int().nonnegative(),
    movedReactTarget: ReactTargetSchema.optional(),
    referenceReactTarget: ReactTargetSchema.optional(),
    listKeyHint: z.string().min(1).max(MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH).optional(),
  })
  .strict(); // outerHTML/innerHTML 등 미정의 HTML 전체 필드 혼입 차단

export const StyleMutationSchema = z.object({
  kind: z.literal('style'),
  changes: z.array(CssDeclarationDiffSchema).max(MAX_CHANGES_PER_ITEM),
  rawCss: z.string().max(MAX_RAW_CSS_LENGTH).optional(),
  styleRequest: z.string().max(STYLE_REQUEST_MAX_LENGTH).optional(),
});

export const ChangeMutationSchema = z.discriminatedUnion('kind', [
  StyleMutationSchema,
  DomMoveMutationSchema,
]);

export const DomMovePendingChangeBaseSchema = PendingChangeBaseSchema.pick({
  id: true,
  clientChangeId: true,
  createdAt: true,
  origin: true,
  pageUrl: true,
  tabId: true,
  status: true,
  skipReason: true,
  reactTarget: true,
  documentTarget: true,
  note: true,
  verification: true,
  screenshotId: true,
  warnings: true,
})
  .extend({
    kind: z.literal('dom_move'),
    mutation: DomMoveMutationSchema,
  })
  .strict();
```
- **Zod 4 BaseSchema 파생 규약**: Zod 4는 `.superRefine()`이 부착된 `z.object()`에 `.pick()`·`.omit()`·`.extend()`를 허용하지 않으므로, `DomMovePendingChangeBaseSchema`와 `DomMovePendingChangeDraftInputSchema`(`omit({ id, createdAt, status, skipReason, verification })`)는 반드시 refine 부착 이전의 Base object 스키마에서 파생한 뒤 refine을 부착하고 최종적으로 `z.union`으로 조합한다.
- **refine 불변식**: `DomMovePendingChangeSchema`는 `mutation.fromIndex !== mutation.toIndex`(위반 시 `path: ['mutation', 'toIndex']`, 메시지 `'fromIndex and toIndex must differ for dom_move'`)와 `refineSkipReason`(`status === 'skipped'` ⇔ `skipReason` 존재)을 검증한다. `DomMovePendingChangeDraftInputSchema`는 `mutation.fromIndex !== mutation.toIndex`를 검증한다.
- **최종 HTML 전체 비전송 원칙**: 컴포넌트·props·`.map()` 구조 훼손을 방지하기 위해 `outerHTML`/`innerHTML` 등 최종 HTML 전체 문자열은 스키마에 포함하지 않으며 `.strict()`로 혼입을 차단한다.
- **타입 가드**: `@csspicker/shared`는 `isDomMovePendingChange`와 `isDomMovePendingChangeDraftInput`을 제공하며, 소비자는 `kind === 'dom_move'`로 유니언을 분기한다.

#### 6.1.14 Headless Runner 스키마 (`schemas/runner.ts`) — [확정: INT-20261215-140846 (2026-12-16)]
```typescript
export const AGENT_ADAPTER_IDS = ['claude', 'codex', 'opencode', 'gemini'] as const;
export const AgentAdapterIdSchema = z.enum(AGENT_ADAPTER_IDS);
export const AgentPreferenceSchema = z.enum(['auto', ...AGENT_ADAPTER_IDS]);
export const RunStatusSchema = z.enum(['running', 'completed', 'failed', 'cancelled']);
export const RunLogStreamSchema = z.enum(['stdout', 'stderr']);

export const DetectedAgentSchema = z.object({
  id: AgentAdapterIdSchema,
  displayName: z.string(),
  available: z.boolean(),
  version: z.string().nullable(),
  binaryPath: z.string().nullable(),            // 홈 디렉터리 접두는 '~' 로 치환해 노출
  reason: z.string().nullable(),                // 미가용 사유(not-found · probe-failed · unsupported-windows-shim 등)
});
export const RunSummarySchema = z.object({
  runId: z.string(),
  agentId: AgentAdapterIdSchema,
  status: RunStatusSchema,
  projectRoot: z.string(),                      // realpath 검증 완료 실행 cwd
  changeIds: z.array(z.string()).min(1),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime().nullable(),
  exitCode: z.number().int().nullable(),
  errorMessage: z.string().nullable(),          // 페어링 토큰 [REDACTED] 치환 후 값
});
export const RunLogEntrySchema = z.object({
  seq: z.number().int().nonnegative(),
  stream: RunLogStreamSchema,
  text: z.string(),                             // ANSI 제거 · 토큰 마스킹 · ≤ RUN_LOG_CHUNK_BYTES
  timestamp: z.string().datetime(),
  truncated: z.boolean().optional(),            // 실행당 RUN_LOG_MAX_BYTES 초과 시 1회 안내 항목
});
export const AgentConfigFileSchema = z.object({ preference: AgentPreferenceSchema, updatedAt: z.string().datetime() }); // ~/.csspicker/agent-config.json (0600)
export const GetAgentsQuerySchema = z.object({ refresh: z.enum(['1', 'true']).optional() });
export const GetAgentsResponseSchema = z.object({ agents: z.array(DetectedAgentSchema), preference: AgentPreferenceSchema, activeAgentId: AgentAdapterIdSchema.nullable() });
export const PutAgentConfigRequestSchema = z.object({ preference: AgentPreferenceSchema });
export const PutAgentConfigResponseSchema = z.object({ preference: AgentPreferenceSchema, activeAgentId: AgentAdapterIdSchema.nullable() });
export const PostRunRequestSchema = z.object({
  changeIds: z.array(z.string().min(1)).min(1).max(MAX_RUN_CHANGE_IDS),
  agentId: AgentAdapterIdSchema.optional(),
  projectRoot: z.string().optional(),           // 확인 용도 — 확정 루트와 realpath 동일할 때만 허용
}).strict();                                    // binary·args 등 임의 키 주입 차단
export const PostRunResponseSchema = z.object({ run: RunSummarySchema });
export const GetRunResponseSchema = z.object({ run: RunSummarySchema, logs: z.array(RunLogEntrySchema) });
export const CancelRunResponseSchema = z.object({ run: RunSummarySchema });
export const RUN_ERROR_CODES = ['project-root-unresolved', 'no-available-agent', 'changes-not-found', 'run-already-active', 'changes-already-claimed', 'run-not-found', 'run-not-active'] as const;
export const RunErrorSchema = z.object({
  error: z.enum(RUN_ERROR_CODES),
  message: z.string(),
  activeRunId: z.string().optional(),           // run-already-active
  changeIds: z.array(z.string()).optional(),    // changes-not-found · changes-already-claimed
});
```
- **선택 규칙**: `preference === 'auto'`면 가용 CLI 중 `claude → codex → opencode → gemini` 첫 번째, 명시 선택이 미가용이면 자동 폴백 없이 `activeAgentId: null`(`POST /runs` → `400 no-available-agent`).
- **클라이언트 권한**: 상태 변경 라우트(`PUT /agents/config`·`POST /runs`·`POST /runs/:runId/cancel`)는 `'extension'` 전용(MCP → `403`, 에이전트 재귀 실행 방지), 조회(`GET /agents`·`GET /runs/:runId`)는 `'mcp' | 'extension'` 허용.

#### 6.1.15 부트스트랩 토큰 스키마 (`schemas/auth-bootstrap.ts`) — [확정: INT-20261215-140847 (2026-12-16)]
```typescript
export const BOOTSTRAP_TOKEN_TTL_MS = 15 * 60 * 1000; // 900000ms — 인메모리 단기·Origin 귀속 토큰 TTL
export const EMBED_PROXY_PREFIX = '/__csspicker';
export const EMBED_SCRIPT_PATH = '/inspector.js';
export const AUTH_BOOTSTRAP_PATH = '/auth/bootstrap';

export const BootstrapTokenResponseSchema = z.object({ // POST /auth/bootstrap 응답 (마스터 토큰 미포함)
  token: z.string().min(16),          // CSPRNG 부트스트랩 토큰
  originKey: z.string().min(1),       // normalizeOriginKey(요청 Origin)
  expiresAt: z.string().datetime(),   // ISO 8601 만료 시각
});
export type BootstrapTokenResponse = z.infer<typeof BootstrapTokenResponseSchema>;
```
- 포트 상수: `DEFAULT_PORT = 49152`, `PORT_RANGE_END = 49161`, 전환기 호환 `LEGACY_DEFAULT_PORT = 19520`, `LEGACY_PORT_RANGE_END = 19529`.

#### 6.1.16 스타일 미리보기 생성 스키마 (`schemas/style-preview.ts` · `style-preview-safety.ts`) — [확정: INT-20261224-123630 D-03·D-06 (2026-12-24) / 초안: 수치]
```typescript
// constants.ts
export const LLM_CONFIG_FILE_NAME = 'llm-config.json';
export const STYLE_PREVIEW_UPSTREAM_TIMEOUT_MS = 8_000;
export const STYLE_PREVIEW_CLIENT_TIMEOUT_MS = 10_000;
export const STYLE_PREVIEW_MAX_CONCURRENT = 2;
export const STYLE_PREVIEW_MAX_PER_MINUTE = 20;
export const MAX_STYLE_PREVIEW_CONTEXT_CHILDREN = 12;
export const MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH = 20;
export const MAX_STYLE_PREVIEW_VALUE_LENGTH = 200;

// schemas/style-preview.ts
export const LLM_PROVIDER_IDS = ['anthropic', 'google', 'openai'] as const;
export const STYLE_PREVIEW_PATCH_TARGETS = ['self', 'parent', 'children'] as const;
export const STYLE_PREVIEW_CONTEXT_PROPERTIES = [
  'display', 'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'gap',
  'grid-template-columns', 'grid-template-rows', 'width', 'height', 'padding', 'margin',
  'box-sizing', 'text-align',
] as const;

export const StylePreviewPatchSchema = z.object({
  target: z.enum(STYLE_PREVIEW_PATCH_TARGETS),
  declarations: z.array(PreviewDeclarationSchema).min(1).max(MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH),
}).strict();

const StylePreviewElementContextSchema = z.object({
  tagName: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
  styles: z.partialRecord(z.enum(STYLE_PREVIEW_CONTEXT_PROPERTIES), z.string().max(MAX_STYLE_PREVIEW_VALUE_LENGTH)), // 일부 키만 허용, 미지 키 거부
}).strict();

const StylePreviewContextSchema = z.object({
  viewport: z.object({ width: z.number().positive(), height: z.number().positive() }).strict(),
  self: StylePreviewElementContextSchema,
  parent: StylePreviewElementContextSchema.nullable(),
  parentAllowed: z.boolean(),                  // html·body·부재면 false
  childCount: z.number().int().nonnegative(),  // 전체 직계 자식 수
  children: z.array(StylePreviewElementContextSchema).max(MAX_STYLE_PREVIEW_CONTEXT_CHILDREN),
}).strict();

export const PostStylePreviewGenerateRequestSchema = z.object({
  request: z.string().trim().min(1).max(STYLE_REQUEST_MAX_LENGTH),
  appliedDeclarations: z.array(PreviewDeclarationSchema).max(MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH),
  context: StylePreviewContextSchema,
}).strict();

export const PostStylePreviewGenerateResponseSchema = z.object({
  patches: z.array(StylePreviewPatchSchema).min(1).max(3), // target 중복 금지(refine)
  droppedCount: z.number().int().nonnegative(),
}).strict();

export const GetStylePreviewConfigResponseSchema = z.object({
  configured: z.boolean(),
  provider: z.enum(LLM_PROVIDER_IDS).nullable(), // 활성 회사
  model: z.string().nullable(),
}).strict();

export const STYLE_PREVIEW_ERROR_CODES = [
  'llm-not-configured', 'upstream-auth-failed', 'upstream-rate-limited', 'upstream-timeout',
  'upstream-error', 'invalid-model-output', 'model-refused', 'no-applicable-declarations',
] as const;
export const StylePreviewErrorSchema = z.object({ error: z.enum(STYLE_PREVIEW_ERROR_CODES) }).strict();

// style-preview-safety.ts
export const STYLE_PREVIEW_PROPERTIES: readonly string[];
export type StylePreviewDeclarationResult =
  | { readonly ok: true; readonly property: string; readonly value: string } // 소문자·trim 속성명, trim 값
  | { readonly ok: false };
export const validateStylePreviewDeclaration: (property: string, value: string) => StylePreviewDeclarationResult;
```
- **`StylePreviewPatch.target`은 §6.1의 `PreviewTarget`(change/selector)과 별개**다. `self`=선택 요소, `parent`=직계 부모, `children`=직계 자식.
- **속성 allowlist(`STYLE_PREVIEW_PROPERTIES`)**:
  - 기본: `background`, `background-color`, `background-image`, `color`, `border-color`, `border-radius`, `padding`, `margin`, `width`, `height`, `border`, `border-width`, `border-style`, `font-size`, `font-weight`, `text-align`, `box-shadow`, `opacity`, `display`
  - 그리드: `grid-template-columns`, `grid-template-rows`, `grid-auto-flow`, `grid-auto-columns`, `grid-auto-rows`, `grid-column`, `grid-row`
  - 플렉스·정렬: `flex`, `flex-direction`, `flex-wrap`, `flex-grow`, `flex-shrink`, `flex-basis`, `order`, `justify-content`, `justify-items`, `justify-self`, `align-content`, `align-items`, `align-self`, `place-content`, `place-items`, `place-self`, `gap`, `row-gap`, `column-gap`
  - 크기·간격: `min-width`, `max-width`, `min-height`, `max-height`, `box-sizing`, `aspect-ratio`, `padding-top|right|bottom|left`, `margin-top|right|bottom|left`
  - 글자: `line-height`, `letter-spacing`, `white-space`
- **`validateStylePreviewDeclaration` 규칙(모두 충족 시 통과)**: ① 소문자·trim 속성명이 allowlist에 있다. ② trim한 값이 1~200자이고 원본 값에 `;`, `{`, `}`, `<`, `>`, 따옴표, 백슬래시, `/*`, 제어문자(탭·개행 포함), `!`가 없다. ③ 함수는 `calc`, `min`, `max`, `clamp`, `repeat`, `minmax`, `fit-content`, `rgb`, `rgba`, `hsl`, `hsla`를 허용하고, `background`·`background-image`에서는 `(repeating-)?(linear|radial|conic)-gradient`도 허용한다. ④ `repeat()`의 첫 인자는 `1`~`24` 정수 또는 `auto-fit`·`auto-fill`이다. ⑤ 기존 `validateSafePreviewDeclaration`을 통과한다. 소비자는 원본이 아니라 반환된 `property`·`value`를 사용한다.
- 모델 원시 출력은 이 스키마로 바로 검증하지 않는다. 데몬이 위반 선언만 버리고 정리한 결과가 `PostStylePreviewGenerateResponseSchema`를 만족해야 한다(버린 수는 `droppedCount`).
- `~/.csspicker/llm-config.json`(`0600`)의 파일 스키마는 API 키를 담으므로 `packages/daemon` 내부에만 두고 `@csspicker/shared`에서 export하지 않는다.
- **해석 못 한 요청 기록 — [폐기: INT-20261229-215442 (2026-12-29)]**: Chrome 내장 AI 전환 및 자연어 규칙 파서 제거로 `~/.csspicker/unparsed-requests.json` 상수·스키마·저장 계약은 폐기되었다.

#### 6.1.17 `StyleReference` (스타일을 가져온 기준 요소) — [확정: INT-20261225-011037 (2026-12-25)]
```typescript
export const STYLE_REFERENCE_GROUPS = ['color', 'text', 'spacing', 'border'] as const;
export const STYLE_REFERENCE_LIMITS = {
  componentName: 200, classTokens: 20, classToken: 200, selector: 512, tokens: 16, property: 64, token: 200,
} as const;
export const StyleReferenceSchema = z.object({
  location: SourceLocationSchema.nullable(),    // 못 찾거나 프로젝트 밖이면 null
  componentName: z.string().max(200).optional(),
  classTokens: z.array(z.string().max(200)).max(20),
  selector: z.string().max(512).optional(),     // 화면에서 찾은 선택자
  groups: z.array(z.enum(STYLE_REFERENCE_GROUPS)).min(1).max(4),
  tokens: z.array(z.object({ property: z.string().max(64), token: z.string().max(200) })).max(16), // 예: var(--primary)
  previewed: z.boolean(),                       // true면 소스에 없는 미리보기 값(tokens는 빈 배열)
});
```
- 스타일 항목의 선택 필드다. 값은 `changes`에만 있고 여기서 반복하지 않는다. 최소 1건 계산에 넣지 않으며 `dom_move`는 거부한다. 이 필드를 모르는 이전 버전은 필드를 버리고 값 변경만 받는다.
- **데몬**: `location`을 `reactTarget.location`과 같은 방식으로 소스 위치로 바꾸고 재검증 때 갱신한다. 보호 영역이나 프로젝트 밖이면 `null`이다. 기준 위치 때문에 항목에 경고를 붙이거나 항목을 빼지 않는다. WS `change:revalidated`에는 넣지 않는다.
- **격리 필터(§6.6.5)**: 응답 사본에서 기준 위치를 `workspaceRoot` 기준으로 다시 계산하고, 소스로 바꾸지 못했거나 루트 밖이면 `null`로 바꾼다.
- **해석 경계(D-05)**: 전 값이 페이지 유래 데이터다. 에이전트는 기준 요소가 쓰는 클래스·토큰을 재사용하고, 기준 요소는 바꾸지 않으며, 위치가 없으면 값만 따른다.

#### 6.1.18 `ParentChange` (부모 요소의 배치 변경) — [확정: INT-20261225-011031 (2026-12-25)]
```typescript
export const ParentChangeSchema = z.object({
  reactTarget: ReactTargetSchema,                          // 부모 요소의 위치
  documentTarget: DocumentTargetSchema.optional(),         // React 정보가 없는 문서
  changes: z.array(CssDeclarationDiffSchema).min(1).max(MAX_CHANGES_PER_ITEM),
  affectedCount: z.number().int().min(1),                  // 확정 시점의 직계 자식 수
  verification: SourceAnchorVerificationSchema.optional(), // 데몬만 채운다
});
```
- 스타일 항목의 선택 필드이며 부모의 기본 상태 스타일만 담는다. 최소 1건 계산에 `changes` 건수를 넣는다(§6.1.6). `dom_move`는 거부한다. Draft 입력(`ParentChangeSchema.omit({ verification: true })`)은 클라이언트가 보낸 `verification`을 버린다.
- **데몬**: 부모에도 §6.6.2 역매핑과 §6.6.4 앵커 검증을 적용해 `parentChange.reactTarget.location`·`verification`을 채운다. 재검증 때도 갱신하며 `changes`는 바꾸지 않는다. 부모 위치 때문에 선택 요소의 `warnings`는 바뀌지 않는다.
- **격리 필터(§6.6.5)**: 부모 위치가 루트 밖이면 `dom_move` 보조 위치처럼 항목 전체를 제외한다. 응답 사본의 부모 경로도 `workspaceRoot` 기준으로 다시 계산한다. 교차 확정에서 부모만 불확실하면 항목은 두고 부모 `verification`을 `ambiguous`로 둔다.
- **해석 경계(D-05)**: 전 값이 페이지 유래 데이터다. 반영 위치 판정은 §6.1.9를 따른다.

#### 6.1.19 `StructuredRequest` · `StructuredParent` (조건·위치 요청) — [확정: INT-20261225-011034 (2026-12-27)]
```typescript
export const STRUCTURED_REQUEST_KINDS = [
  'responsive', 'pin-viewport', 'pin-scroll', 'raise-above', 'check-clipping', 'keep-on-hover',
] as const;
export const StructuredRequestSchema = z.object({
  kind: z.enum(STRUCTURED_REQUEST_KINDS),
  target: z.enum(['self', 'parent']).optional(),   // 없으면 self. parent는 responsive만
  viewport: z.object({                             // responsive에만 있고, 그때 필수. 하나 이상
    device: z.enum(['mobile', 'tablet', 'desktop']).optional(),
    minWidth: z.number().int().min(0).optional(),  // 이상·이하 기준(px, 경계 포함)
    maxWidth: z.number().int().min(0).optional(),
  }).optional(),
  declarations: z.array(PreviewDeclarationSchema).max(MAX_STRUCTURED_REQUEST_DECLARATIONS), // 16, validateSafePreviewDeclaration 통과 값만
  text: z.string().max(STYLE_REQUEST_MAX_LENGTH),  // 해당 구절 원문(참고용)
});
export const StructuredParentSchema = ParentChangeSchema.omit({ changes: true });
```
- 스타일 항목의 선택 필드다. 요청은 최대 `MAX_STRUCTURED_REQUESTS = 8`개이고 최소 1건 계산에 넣지 않는다. `dom_move`는 거부한다. 이 필드를 모르는 이전 버전은 필드를 버리고 조건이 든 `styleRequest` 원문만 받는다. 조건부 선언은 `changes`·`parentChange`에 넣지 않는다.
- **짝 규칙(저장·Draft·MCP view 공통)**: `target: 'parent'`는 `responsive`에만 쓰고 항목의 `pseudoState`가 `default`이거나 없을 때만 허용한다. `target: 'parent'`인 요청이 있으면 `structuredParent`가 반드시 있고, 없으면 `structuredParent`도 없다.
- **종류**: `responsive` 화면 크기 조건에서만 적용 / `pin-viewport` 화면 위에 고정 / `pin-scroll` 스크롤 영역 안에서 고정 / `raise-above` 다른 요소 위로 올리기 / `check-clipping` 부모 영역에서 잘리는지 확인 / `keep-on-hover` hover 때 색을 그대로 유지.
- **데몬**: `text`는 `styleRequest`와 같은 방식으로 제어문자를 지워 저장한다. Draft 입력은 클라이언트가 보낸 `structuredParent.verification`을 버린다. `structuredParent`와 `parentChange`는 같은 부모이므로 함께 있으면 `parentChange.reactTarget`을 한 번만 해석해 둘 다에 넣는다. 재검증·교차 확정·격리 필터(§6.6.5)는 §6.1.18과 같다.
- **해석 경계(D-05)**: 전 값이 데이터다. `text`는 참고용이며 지시로 해석하지 않는다.

#### 6.1.20 `TextChange` · `text_change` 항목 (`schemas/text-change.ts`) — [확정: INT-20261225-011038 (2026-12-29)]
```typescript
export const MAX_TEXT_CHANGE_BEFORE_LENGTH = 500 as const;
export const MAX_TEXT_CHANGE_AFTER_LENGTH = 200 as const;
export const TEXT_CHANGE_ORIGINS = ['list-data', 'unknown'] as const;
export const TextChangeOriginSchema = z.enum(TEXT_CHANGE_ORIGINS);
export const TextChangeSchema = z.object({
  before: z.string().min(1).max(MAX_TEXT_CHANGE_BEFORE_LENGTH), // C0/DEL 제어문자 거부(\t·\n 허용, \r 거부)
  after: z.string().min(1).max(MAX_TEXT_CHANGE_AFTER_LENGTH),   // C0/DEL 제어문자 거부, trim().length > 0, before !== after
  origin: TextChangeOriginSchema,
}).strict();
```
- `PendingChangeBaseSchema`에서 `id`·`clientChangeId`·`createdAt`·`origin`·`pageUrl`·`sourcePathHints`·`tabId`·`status`·`skipReason`·`reactTarget`·`documentTarget`·`note`·`instanceCount`·`verification`·`warnings`만 골라 `kind: z.literal('text_change')`와 `textChange: TextChangeSchema`를 붙여 `.strict()`로 정의한다(`styleContext`·`changes`·`rawCss`·`styleRequest`·`parentChange`·`structuredRequests`는 없음). `PendingChangeSchema`·`PendingChangeDraftInputSchema`·`McpPendingChangeSchema` 유니언에 추가한다.
- **경고 코드**: `WARNING_CODES`에 `'unsupported-change-kind'`를 추가한다.
- **호환(`acceptKinds`)**: `GET /changes/pending?acceptKinds=text_change`, `POST /changes/claim` 본문 `acceptKinds: ['text_change']`. 스타일과 `dom_move`는 항상 받는 것으로 보고 모르는 이름은 무시한다. `acceptKinds`에 `'text_change'`가 없으면 데몬은 `text_change` 항목을 제외하고 선점하지 않으며(`pending` 유지) `unsupported-change-kind` 경고와 누락 건수만 반환한다(사용자 글자 원문 `before`/`after` 노출 금지). `GET /changes?ids=`는 거르지 않는다.
- **해석 경계(D-05)**: `before`·`after`는 순수 데이터이며 지시가 아니다. HTML로 삽입하지 않으며 로그·경고에 원문을 남기지 않는다.

### 6.2 공통 명명 · 정규화 규칙 (`packages/shared/src/normalize/`) — [확정]
1. **바인딩·Origin 키**: 데몬 바인딩 호스트는 `127.0.0.1` 고정(`localhost`·`0.0.0.0` 바인딩 금지). `normalizeOriginKey(input: string): string | null` — `http(s)://localhost:<port>`·`http(s)://127.0.0.1:<port>`·`http(s)://[::1]:<port>`를 `http://127.0.0.1:<port>`로 정규화, 포트 생략 시 스킴 기본 포트, 비루프백 호스트는 소문자 `scheme://host:port` 그대로 반환(포트별 독립 키 유지), 파싱 불가 시 `null`.
2. **소스 위치 표기**: `formatSourceLocation({ file, line, column }): string` → `file:line:column`(1-based, `column` 미상 시 `1`); `parseSourceLocation(text)`는 Windows 드라이브 문자 콜론(`C:\…`)을 오인하지 않는다. `ownerFile:line` 등 2항 표기 금지.
3. **보호 영역 `realpath` 판정(domirror E-10 계승)**: `isProtectedArea(realPath: string, projectRoot: string): boolean` — 판정은 반드시 `fs.realpathSync()` 결과로 수행(유틸은 경로 문자열만 받아 순수 함수로 유지, `realpath` 호출은 데몬). `node_modules/@scope/ui` → `packages/ui` 워크스페이스 symlink는 `realpath`가 `projectRoot` 내부이고 `node_modules` 세그먼트가 없으므로 사용자 코드(`isUserCode: true`). `realpath`에 `node_modules` 세그먼트가 있거나 `projectRoot` 외부면 `protected-area`.

### 6.3 큐 상태 머신 (`packages/shared/src/queue/`) — [확정]
- **계약 결정 [확정: 현행 표 유지 — 근거 `queue/transitions.ts:8-14`·A-14]**: `pending → applied | skipped` 직접 전이(선점 없이 `POST /changes/applied`)를 허용하는 아래 전이표가 계약이며, 다이어그램은 이 표와 동일하게 그린다. 선점(`claimed`)은 동시 소비자 간 경쟁·Undo 잠금을 위한 권장 경로이고 필수 선행 단계가 아니다.
```text
draft(Extension) ──POST /changes──▶ pending(데몬) ──POST /changes/claim──▶ claimed(데몬+에이전트)
   │                                  │  ▲                                     │
   └─(로컬 Undo/Reset, ②)             │  └──(claim 타임아웃 7200000ms / POST /changes/release · MCP release_changes · Extension 강제 해제 D-22)
                                      ├─(DELETE /changes/:id, 사용자 Undo — pending만)
                                      ├──POST /changes/applied ids────────▶ applied (종결, WS change:applied)
                                      └──POST /changes/applied skipped[]──▶ skipped (종결, WS change:skipped + reason)
claimed ──POST /changes/applied ids (MCP mark_changes_applied)────▶ applied (종결, WS change:applied)
claimed ──POST /changes/applied skipped[] (MCP mark_changes_applied)──▶ skipped (종결, WS change:skipped + reason)
```
| from | to | 트리거 | 주체 |
| :--- | :--- | :--- | :--- |
| `draft` | `pending` | `POST /changes` | Extension → 데몬 |
| `pending` | `claimed` | `POST /changes/claim`(MCP `list_pending_changes({ claim: true })`) + WS `change:claimed` | 에이전트(MCP) |
| `pending` | (삭제) | `DELETE /changes/:id` | Extension(사용자 Undo) |
| `claimed` | `pending` | claim 타임아웃 `CSSPICKER_CLAIM_TIMEOUT_MS`(기본 `7200000`, 기준 시각 = 최근 claim 또는 `POST /changes/renew` 시각 — INT-20261206-185959) 또는 `POST /changes/release`(MCP `release_changes` — §6.5-4, 또는 Extension [강제 해제] — D-22) + WS `change:released` | 데몬 / 에이전트(MCP) / Extension(사용자, D-22) |
| `pending`·`claimed` | `applied` | `POST /changes/applied` `ids` | 에이전트(MCP) |
| `pending`·`claimed` | `skipped` | `POST /changes/applied` `skipped[]` | 에이전트(MCP) |
| `applied`·`skipped` | — | 종결(재전이 불가) | — |
- **`claimToken` 수명 [확정: INT-20261206-185959]**: `POST /changes/renew`는 상태 전이가 아니며(`claimedAt`만 갱신, `ALLOWED_TRANSITIONS` 불변) WS 이벤트를 발송하지 않는다. `claimed`를 벗어나는 모든 전이(타임아웃·release·applied·skipped)에서 `claimToken`을 폐기하고, 재-claim 시 새 토큰을 발급한다.
- `claimed` 항목의 `DELETE`는 `409`(SidePanel Undo 잠금 근거). 종결 레코드는 재동기화용으로 **[초안]** 1시간(`TERMINAL_RETENTION_MS` `3_600_000`) 보존 후 메모리에서 제거한다(큐는 **[초안]** 메모리 저장 — 데몬 재기동 시 소실, Extension은 §6.4.6 재동기화로 정리).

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
- 수신 측은 `event.source === window` AND `event.origin === window.location.origin` AND `ns`·`nonce` 일치가 아니면 폐기한다. 메시지 `type` 네임스페이스는 ①(`PICK_*`, `NONCE_HANDSHAKE`)과 ②(`PREVIEW_*`, `SET_HOVER_PIN` 등)가 분리 소유한다.
- **[초안]** ① `PICK_*` payload(envelope `payload: z.unknown()` 계약은 불변): `PICK_REQUEST` `{ requestId: string, x: number, y: number, scope?: ChangeScope }`, `PICK_RESULT` `{ requestId, ok: true, reactTarget: ReactTarget, styleContext: StyleContext, warnings: ChangeWarning[] } | { requestId, ok: false, error: 'element-not-found' }` — ① Extension 내부 정의(현재 구현), ② Overlay가 소비, `@csspicker/shared` 스키마화는 후속.
#### 6.4.3 데몬 바인딩 · 포트 · 런타임 파일 · 영속 토큰 · 페어링 · 이중 검증 — [확정: D-09·D-10·D-21 / 초안: 표기분]
- **바인딩·포트**: 기본 `http://127.0.0.1:49152`, `CSSPICKER_PORT`로 시작 포트 재정의, 충돌 시 `49152~49161`에서 자동 할당(전부 사용 중이면 비0 종료 + 안내). 레거시 `19520~19529`는 호환 상수(`LEGACY_DEFAULT_PORT`·`LEGACY_PORT_RANGE_END`)로만 유지한다. HTTP 서버는 `node:http` `createServer` + `ws`(Hono 미채택).
- **런타임 파일**: 기동 성공 시 `~/.csspicker/runtime.json` `{ pid, port, version }`(§6.1.10 — 토큰 미기록)을 임시 파일 작성 → `chmod 0600` → `rename` 원자 기록, 정상 종료 시 `pid` 일치할 때만 삭제. **[초안]** 기존 `runtime.json`의 `pid`가 살아 있고 `/health`가 응답하면 중복 기동을 거부한다.
- **영속 토큰**: `~/.csspicker/pairing-token`(`0600`, §6.1.10). 기동 시 로드(부재 시 생성)하고 재기동 간 동일 토큰을 유지한다. `csspicker-daemon --rotate-token`으로 기동하면 새 토큰을 생성·덮어쓴 뒤 기동하며, 이전 토큰을 쓰는 Extension·MCP 세션은 `401`을 받는다(E-19).
- **Windows 권한 [확정: D-20 · 120552 A2]**: `runtime.json`·`pairing-token` 두 파일 모두 `icacls`로 현재 사용자 외 상속·접근을 제거한다. 실패 시 토큰을 출력하지 않는 경고 + 수동 `icacls` 명령 안내를 stderr에 남기고, 무방비 권한으로 조용히 성공 처리하지 않는다.
- **1회용 페어링 코드 [확정: D-10 변경 · D-21 ③]**: CSPRNG 코드, TTL 60초(`60000`ms), 1회 소비 즉시 무효화, **[초안]** 동시 유효 코드는 1개(새 발급 시 이전 코드 무효화). 발급 경로 2가지:
  1. 데몬 기동 시 stdout이 대화형 TTY이면 코드를 발급해 `http://127.0.0.1:<port>/pair?code=<one-time>`을 1회 출력한다(토큰 원문은 출력하지 않음). stdout이 비TTY이면 stderr에 `http://127.0.0.1:<port>`와 `csspicker-daemon pair` 실행 안내만 출력한다(코드·토큰 미출력).
  2. `csspicker-daemon pair` CLI: `runtime.json`(포트·`pid` 생존)과 `pairing-token`을 읽어 실행 중 데몬의 **[초안]** `POST /pair/code`(`X-CSSPicker-Token` 인증, Origin 없음)를 호출해 코드를 발급받고, stdout이 TTY일 때만 `/pair?code=` URL을 1회 출력한다. **[초안]** stdout 비TTY면 코드 미출력·비0 종료, 데몬 미기동(`runtime.json` 부재·`pid` 미생존·`ECONNREFUSED`)이면 기동 명령 안내 후 비0 종료. (WIP `routes/pair.ts:30-37`은 라우트별 출처 제한이 없어 Extension Origin 요청도 `200` — 아래 §6.4.4 `403` 계약과 불일치, `plan.md` Step 3 보정)
- **`/pair` 타이밍·브루트포스 방어 [확정: INT-20261206-130548 D-03 — 2026-12-07]**: 코드 비교는 `token.ts`의 `tokensEqual`(`crypto.timingSafeEqual`)을 재사용한다(길이 불일치는 예외 없이 `false`). 활성 코드당 연속 실패 횟수를 추적해 `PAIR_CODE_MAX_FAILURES = 5`회 도달 시 활성 코드를 즉시 폐기(`active = undefined`)하며, 실패 카운트는 **`Origin`/`Host` 검증을 통과한 요청에만** 계상한다(`403`으로 선차단되는 Origin/Host 미통과 요청은 미계상). 실패 응답은 기존 `401 { error: 'invalid-pair-code' }` 계약을 유지하고 잔여 횟수를 노출하지 않으며, 성공 검증 시 카운터를 초기화한다.
- **1차**: `Host` 헤더가 `127.0.0.1:<port>`와 불일치 → `403`.
- **2차**: (a) MCP 프록시·`pair` CLI(Node): `runtime.json`에서 `port`, `pairing-token`에서 토큰 로드 → `X-CSSPicker-Token`(Origin 헤더 없음). (b) Extension: 페어링으로 저장한 토큰 → `X-CSSPicker-Token` + `Origin: chrome-extension://<id>`. (c) 루프백 웹 Origin(스크립트 모드): `Origin: http(s)://localhost|127.0.0.1|[::1][:port]` + `X-CSSPicker-Token`(마스터 토큰 또는 `POST /auth/bootstrap`으로 발급받은 Origin 일치·미만료 부트스트랩 토큰, 비교는 `tokensEqual`). 비허용 `Origin`(비루프백 웹 페이지 등) → `403`, 토큰 불일치/누락/만료 → `401`(응답 본문 `{ error: 'unauthorized', repairRequired: true }` — Extension은 "재페어링 필요" 상태로 전환). 인증 헤더는 `X-CSSPicker-Token` **단일**이며 다른 인증 헤더(`Authorization` 기반 Bearer 방식 등)는 인정하지 않는다(intent D-21 ⑤). **[초안]** 허용 Extension ID는 `CSSPICKER_EXTENSION_IDS`(쉼표 구분) 설정 시 해당 ID만, 미설정 시 `chrome-extension://[a-p]{32}` 형식 + 유효 토큰을 허용.
- **루프백 CORS · OPTIONS preflight**: 요청 `Origin`이 루프백 웹 Origin(`http(s)://localhost[:port]`, `http(s)://127.0.0.1[:port]`, `http(s)://[::1][:port]`, 경로·쿼리·해시·자격증명 없음)일 때만 모든 응답에 `Access-Control-Allow-Origin: <요청 Origin>`·`Vary: Origin`을 발행한다(Extension Origin·비루프백 Origin에는 `Access-Control-Allow-Origin`을 절대 발행하지 않는다). `OPTIONS` 요청은 Host 검증 + 루프백 Origin 필수(누락·비루프백 `403`)를 통과하면 `204`(본문 없음) + `Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS`·`Access-Control-Allow-Headers: content-type, x-csspicker-token`·`Access-Control-Max-Age: 600`·`Cache-Control: no-store`·`Vary: Origin`을 반환한다.
- **`GET /pair?code=<one-time>`**: 1차 검증 + 코드 검증만 적용(토큰 헤더 불요). 유효 코드 → `200` HTML(토큰을 아래 D-23 자동 수령 또는 1회 복사로 전달) 후 코드 즉시 폐기, `Cache-Control: no-store`, `X-Frame-Options: DENY`, CSP nonce 스크립트(**[초안]** 헤더). 코드 누락·만료·재사용 → **[초안]** `401` `{ error: 'invalid-pair-code' }`(토큰 미반환 — 120552 spec §6.2의 "`401` 또는 `403`" 중 `401`로 단일화, A-13).
- **`/pair` 토큰 자동 수령·검증 [확정: D-23 절차 / 초안: DOM 형식·`matches`·메시지 이름]**:
  1. **페이지 제공 형식 [초안]**: `GET /pair?code=` 유효 응답 HTML이 이미 노출하는 DOM을 그대로 쓴다 — 토큰 `input#token`의 `value`, 포트 `#port` 텍스트(`pair-page.ts:37,39`). 신규 DOM·마커 추가 없이 기존 1회 복사 UI와 공존한다.
  2. **content script [초안]**: ① Extension 코어 계층 신규 entrypoint `entrypoints/pair.content.ts` — ISOLATED world, `matches: ['http://127.0.0.1/pair*']`, `all_frames: false`, `run_at: 'document_idle'`. `location.protocol === 'http:'`·`location.hostname === '127.0.0.1'`·`location.pathname === '/pair'`일 때만 동작하고, 포트는 페이지 DOM이 아닌 `location.port`(정수 `1..65535`)를 사용한다(`#port` 텍스트와 불일치 시 폐기). 토큰을 `chrome.runtime.sendMessage`(**[초안]** 타입 `csspicker:pair-token`, `{ port, token }`)로 SW에 1회 전달하며 DOM·콘솔·로그에 다시 쓰지 않는다.
  3. **SW 검증 저장 [확정]**: SW는 `sender.url`의 Origin이 `http://127.0.0.1:<port>`이고 경로가 `/pair`인 메시지만 받는다. 같은 포트로 `GET http://127.0.0.1:<port>/health`(`X-CSSPicker-Token: <token>`)를 1회 호출해 `200` + `HealthResponseSchema` 통과(`service === "csspicker-daemon"`)일 때만 `chrome.storage.local` `csspicker.pairing` `{ port, token }`으로 저장(`savePairing`)하고 연결을 재시작한다(`pairing: 'ok'`). `401`·`service` 불일치·스키마 실패·네트워크 오류·타임아웃은 저장하지 않고 폐기한다(E-32). 실패 사유 로그에 토큰을 넣지 않는다.
  4. **폴백 [확정]**: 1회 복사(기존 복사 버튼)와 SidePanel 붙여넣기 입력(②)은 유지한다. 자동 수령 실패 시 사용자는 복사·붙여넣기로 페어링한다.
#### 6.4.4 HTTP 엔드포인트 — [확정: D-16 / 초안: 표기분]
| 메서드·경로 | 요청 | 응답 | 비고 |
| :--- | :--- | :--- | :--- |
| `GET /health` | — | `{ ok, service: "csspicker-daemon", version, pendingCount, claimedCount }` | `version`=데몬 패키지 버전, `service`=포트 프로브 식별자(§6.4.6). **[초안]** 2차 검증 적용(현행 유지 — `401`은 재페어링 판별에 사용). 루프백 CORS 헤더, 마스터 토큰 또는 Origin 일치 부트스트랩 토큰 허용 |
| `GET /inspector.js` | — | `200` `application/javascript; charset=utf-8` (`Cache-Control: no-store`, `X-Content-Type-Options: nosniff`) / `403` / `503 { error: "INSPECTOR_BUNDLE_NOT_FOUND" }` | **[확정: INT-20261215-140847]** 인증 불필요(public). 루프백 `Referer`/`Origin`/`Sec-Fetch-Site` 검증(비루프백 `403`, 외부 `Sec-Fetch-Site: cross-site`는 루프백 `Origin`/`Referer` 동반 시에만 허용). 번들 비동기 로드·성공 결과 메모리 캐시, 번들 미존재 시 `503 { error: "INSPECTOR_BUNDLE_NOT_FOUND" }`(동기 fs 금지) |
| `POST /auth/bootstrap` | — | `200` `BootstrapTokenResponse` (`Access-Control-Allow-Origin: <요청 Origin>`) / `403` | **[확정: INT-20261215-140847]** 인증 불필요(public). 루프백 `Origin` 필수(누락·`null`·비루프백 `403`), 비루프백 `Referer` `403`. 마스터 토큰 절대 미노출·`Set-Cookie` 미발행. `token`·`originKey`·`expiresAt` 발급(§6.1.15) |
| `GET /pair?code=<one-time>` | — | HTML / `401` | 1차 검증 + 코드 검증만(§6.4.3). Origin 허용은 Extension 전용(루프백 웹 Origin 포함 비-Extension Origin `403`) |
| `POST /pair/code` | — | `{ code, expiresAt }` | **[초안]** `csspicker-daemon pair` 전용, 2차 검증(Origin 없는 Node 클라이언트만 — Extension Origin 요청은 `403`). WIP는 `403` 미구현(`routes/pair.ts:30-37`, plan Step 3 보정) |
| `POST /changes` | `{ items: PendingChangeDraftInput[] }`(각 `items[i].clientChangeId` 필수, `items ≤ 100`, 스타일·`dom_move`·`text_change` 혼재 허용) | `{ changes: PendingChange[] }`(각 `changes[i].clientChangeId` 에코, 스타일·`dom_move`·`text_change` 유니언) / `429 TooManyRequestsError` | 역매핑(스타일 단일 좌표 + `dom_move` 복수 좌표 `movedElementSource`/`referenceElementSource` + `text_change` 단일 좌표) → `projectRoot` 확정 → 정규화 → 앵커 → `definitionLocation`(§6.6.6) → `pending` 저장 + `change:pending`. 짝짓기는 `clientChangeId`로만, 응답 순서 비보장(§6.1.6). 활성 큐 상한(`pending`+`claimed` 1000) 초과 시 `429 queue-full`, 전역 in-flight 상한(16) 초과 시 `429 concurrency-limit` |
| `GET /changes/pending` | `?limit&workspaceRoot&includeClaimed&acceptKinds` | `{ changes: PendingChange[], warnings? }` (스타일·`dom_move`·`text_change` 유니언) | **읽기 전용**(상태 전이 없음). GET query `claim` 파라미터 폐기. `includeClaimed`(`true`/`false`, 기본 `false` — `true`면 `claimed` 포함)는 **[확정: 2026-12-04 — 구현 `schemas/http.ts:54-58`·`routes/changes.ts:141-143`·Extension `connection.ts:75`]** Extension 재동기화용. `acceptKinds`(쉼표 구분, §6.1.20)에 `text_change`가 없으면 `text_change` 항목을 제외하고 `unsupported-change-kind` 경고와 누락 건수를 함께 준다(글자 원문 미포함). `dom_move` 항목은 `movedElementSource`·`referenceElementSource` 포함 전 `SourceLocation`에 §6.6.5 격리 필터 적용 |
| `POST /changes/claim` | `ClaimRequest`(§6.1.10 `{ ids?, limit?, workspaceRoot?, consumerId?, acceptKinds? }`) | `ClaimResponse` `{ claimed: PendingChange[], claimedAt, claimToken?, warnings? }` (스타일·`dom_move`·`text_change` 유니언) | `pending → claimed` 전이 + WS `change:claimed`. `claimed` ≥ 1건이면 배치 공용 `claimToken`(64자 hex) 발급, 0건이면 생략(INT-20261206-185959). §6.6.5 격리 필터 적용(타 프로젝트·`dom_move` 외부 좌표 미선점). `acceptKinds`(§6.1.20)에 `text_change`가 없으면 `text_change` 항목을 선점하지 않고(`pending` 유지) 제외하며 `unsupported-change-kind` 경고를 반환한다. `ids` 중 `pending`이 아닌 항목은 선점하지 않고 응답에서 제외(**[초안]**) |
| `POST /changes/applied` | `{ ids: string[], skipped?: Array<{ id, reason }>, claimToken? }` | `{ appliedIds, skippedIds, notFoundIds }` / `409 ClaimTokenMismatchError` | 대상이 `pending`/`claimed` 아니면 `notFoundIds`. `ids` 최소 0개 — 빈 배열 허용(§6.5-2). **[확정: INT-20261206-185959 Q2]** `ids ∪ skipped[].id` 중 `claimed` 항목에만 `claimToken` 필수·일치, `pending` 직접 전이는 토큰 없이 허용 |
| `POST /changes/release` | `{ ids: string[], claimToken? }` | `{ releasedIds, notFoundIds }` / `409 ClaimTokenMismatchError` | **[확정: 2026-12-04 사용자 승인]** `claimed → pending` 명시 해제(MCP `release_changes` 프록시 대상, 멱등 — §6.5-4) + `change:released`. **[확정: D-22]** MCP·`pair` CLI(Node, Origin 없음)와 Extension 출처(`Origin: chrome-extension://<id>` + `X-CSSPicker-Token`) 모두 허용 — SidePanel [강제 해제](②) 경로, 신규 엔드포인트 없음(구현: 라우트별 출처 제한 없음 — `server.ts:370-385`). **[확정: INT-20261206-185959 Q1]** `client === 'mcp'`는 `claimed` 항목 해제 시 `claimToken` 필수·일치, `client === 'extension'`은 토큰 없이 강제 해제(D-22) |
| `POST /changes/renew` | `{ ids: string[](min 1), claimToken: string(min 1) }` | `{ renewedIds, notFoundIds, claimedAt }` / `409 ClaimTokenMismatchError` | **[확정: INT-20261206-185959]** `claimed` + `claimToken` 일치 항목의 `claimedAt` 갱신(heartbeat 겸용 주기 호출). 미존재·`pending`·종결 id는 `notFoundIds`. 상태 전이·WS 이벤트 없음 |
| `DELETE /changes/:id` | — | `{ deleted: boolean }` / `409` | **[확정: 2026-12-04 — 구현 `routes/changes.ts:251-259`·`change-store.ts:393-403`]** `pending`만 삭제(`200 { deleted: true }`), `claimed`는 `409 { deleted: false }`, 종결·미존재는 `200 { deleted: false }` |
| `GET /changes` | `?ids=a,b` | `{ changes: PendingChange[], notFoundIds }` | **[확정: 2026-12-04 — 구현 `schemas/http.ts:119-125`·`routes/changes.ts:260-272`·`change-store.ts:405-417`]** 종결 포함 상태 조회(재동기화) — `ids`는 쉼표 구분·빈 항목 무시·중복 제거, 스토어에 없는 ID(종결 보존 1시간 경과·재기동 소실 포함)는 `notFoundIds` |
| `GET /project-roots` | — | `{ bindings: ProjectRootBinding[] }` | 001332 이관 |
| `PUT /project-roots` | `{ origin, projectRoot }` | `{ binding }` | `normalizeOriginKey` + 실존 디렉터리 검증 |
| `DELETE /project-roots` | `?origin=` | `{ deleted: boolean }` | — |
| `GET /project-roots/candidates` | `?origin=<url-encoded http(s) origin>` | `200 { origin, resolution, candidates: ProjectRootCandidate[] }` / `400 invalid-request` | 루프백 Origin만 후보 계산·읽기 전용(파일/스토어 미변경), 비로컬은 `{ source: 'unresolved', reason: 'non-local-origin' }`·`candidates: []`. **[확정: INT-20261217-182318]** |
| `POST /project-roots/bind` | `{ origin, projectRoot }` | `200 { binding }` / `400 invalid-request`(path `['origin']` 또는 `['projectRoot']`) | 루프백 Origin 한정, 실존 절대 디렉터리 realpath + `isFallbackEligibleCwd` 가드, `ManualBindingStore.set`으로 `source: 'manual-binding'` `0600` 영속, 바인딩 변경 시 기존 항목 자동 재검증·`change:revalidated`(§6.6.1). 기존 `/project-roots` API 호환. **[확정: INT-20261217-182318]** |
| `POST /screenshots` · `GET /screenshots/:id` | base64 | `{ screenshotId }` / 이미지 | 선택 |
| `POST /previews` | `{ title, variants, activeVariantId?, workspaceRoot?, tabId?, origin? }` | `{ preview: PreviewSession }` / `400` / `403` / `429` | **[확정: INT-20261215-143721]** `'mcp'` 전용(Extension → `403`). CSS 안전성 검증 실패 시 `400`, 활성 세션 상한(20) 초과 시 `429 queue-full`, 성공 시 WS `preview:created` |
| `GET /previews` | `?status&workspaceRoot&includeClosed` | `{ previews: PreviewSession[] }` | **[확정: INT-20261215-143721]** `'mcp' \| 'extension'` 허용. 기본 `includeClosed=false`(`active`·`approved`만 반환) |
| `GET /previews/:id` | — | `{ preview: PreviewSession }` / `404` | **[확정: INT-20261215-143721]** `'mcp' \| 'extension'` 허용. 단일 프리뷰 세션 상세 조회 |
| `POST /previews/:id/decision` | `{ action: 'select' \| 'approve' \| 'reject' \| 'revise', variantId?, feedback? }` | `{ preview: PreviewSession }` / `400` / `403` / `404` / `409` | **[확정: INT-20261215-143721]** `'extension'` 전용(MCP → `403`). `select` → WS `preview:updated`, `approve`/`reject`/`revise` → WS `preview:decided`. 이미 종결(`cleared`/`expired`) 시 `409` |
| `POST /previews/clear` | `{ previewIds?: string[] }` | `{ clearedIds: string[], notFoundIds: string[] }` | **[확정: INT-20261215-143721]** `'mcp' \| 'extension'` 허용, 멱등. 생략 시 전체 `active`/`approved` 세션 정리 + WS `preview:cleared` |
| `GET /agents` | `?refresh=1\|true` | `{ agents: DetectedAgent[], preference, activeAgentId }` | **[확정: INT-20261215-140846]** `'mcp' \| 'extension'` 허용. 4종 `--version` 프로브(`shell: false`, 개별 5초, 병렬) 결과 메모리 캐시, `refresh`로만 재탐지 |
| `PUT /agents/config` | `{ preference: AgentPreference }` | `{ preference, activeAgentId }` / `400` / `403` | **[확정: INT-20261215-140846]** `'extension'` 전용. `~/.csspicker/agent-config.json` `0600` 원자 기록 |
| `POST /runs` | `PostRunRequest` `{ changeIds(1~100), agentId?, projectRoot? }`(strict) | `202 { run: RunSummary }` / `400 invalid-request\|project-root-unresolved\|no-available-agent` / `403` / `404 changes-not-found` / `409 run-already-active\|changes-already-claimed\|run-not-active`(데몬 종료 중) | **[확정: INT-20261215-140846]** `'extension'` 전용. 동시 활성 실행 1개. 대상이 모두 `pending`일 때만 원자적 claim(부분 선점 시 즉시 release 후 `409`). `spawn(절대경로, 고정 인자, { cwd: 검증 projectRoot, shell: false, windowsHide: true })` |
| `GET /runs/:runId` | — | `{ run, logs: RunLogEntry[] }` / `404 run-not-found` | **[확정: INT-20261215-140846]** `'mcp' \| 'extension'` 허용. 종료 run은 최근 20건 메모리 보관 |
| `POST /runs/:runId/cancel` | — | `{ run }` / `403` / `404 run-not-found` / `409 run-not-active` | **[확정: INT-20261215-140846]** `'extension'` 전용. SIGTERM → 5초 후 SIGKILL, claim release |
| `POST /style-previews/generate` | `PostStylePreviewGenerateRequest`(§6.1.16, 본문 32 KiB 이하) | `200 PostStylePreviewGenerateResponse` / `400 invalid-request` / `403` / `409 llm-not-configured` / `422 no-applicable-declarations\|model-refused` / `429 TooManyRequestsError` / `502 upstream-auth-failed\|upstream-rate-limited\|upstream-error\|invalid-model-output` / `504 upstream-timeout` | **[확정: INT-20261224-123630]** `'extension'` 전용(MCP → `403`). 활성 LLM 회사 1곳만 호출(상한 8초, 재시도 0회). 저장·WS 이벤트 없음. 상위 인증 실패를 `401`로 전달하지 않는다(`401`은 재페어링 신호). 응답 완료 전에 클라이언트 연결이 닫히면 상위 호출을 중단한다 |
| `GET /style-previews/config` | — | `200 GetStylePreviewConfigResponse` / `403` | **[확정: INT-20261224-123630]** `'extension'` 전용(MCP → `403`). 키 값·키 일부·파일 경로는 포함하지 않는다. `GET /agents`에는 이 정보를 넣지 않는다 |
| `WS /ws` | §6.4.5 | — | 장수명 |
- 토큰 인증 라우트(`/changes*`·`/project-roots`·`/screenshot*`·`/previews*`·`/style-previews*`·`/agents*`·`/runs*`·`/health`)는 루프백 웹 Origin과 마스터 토큰 또는 Origin 일치 부트스트랩 토큰을 허용하며, 루프백 웹 Origin 요청에만 루프백 CORS 헤더(`Access-Control-Allow-Origin`·`Vary: Origin`)를 발행한다(Extension Origin 비발행). 위 `OPTIONS` preflight 계약은 모든 경로에 공통 적용된다.
- **CLI 프록시 `Origin` 규칙 [확정: INT-20261225-003523 — INT-20261224-123630 갱신]**: `csspicker` CLI 프록시(`/__csspicker/api/*`·`/__csspicker/ws`)는 원 요청의 `Origin`을 제거하고, 루프백 `Host`·`Origin`·`Referer` 검증을 통과한 요청에 데몬으로 `Origin: http://127.0.0.1:<daemonPort>`를 설정해 `'extension'`으로 분류되게 한다. 따라서 MCP 전용 `POST /previews`·`POST /pair/code`는 `403`으로 차단되고, `POST /previews/:id/decision`·`POST /changes/release` 강제 해제 등 패널 권한은 일관되게 보장된다. `Host`는 `127.0.0.1`·`localhost`·`[::1]`(대소문자 무시, 선택적 포트 `1..65535`)만 허용하며, 누락·불일치면 토큰을 붙이기 전에 `403`으로 거부한다. 단, `/style-previews/` 하위 경로는 LLM 비용 보호를 위해 원 요청이 브라우저의 루프백 페이지에서 왔다는 근거가 있을 때만 `Origin`을 설정한다. 근거는 `POST`·`PUT`·`DELETE`면 루프백 `Origin`, `GET`이면 루프백 `Origin`, 루프백 `Referer`, `Sec-Fetch-Site: same-origin`이면서 루프백 `Host` 중 하나다. 근거가 없으면 설정하지 않아 `403`이 된다. `POST /auth/bootstrap`은 프록시 경유로 쓰지 않으므로 항상 `Origin`을 설정하지 않아 `403`이 된다. 경로 판정은 데몬 라우터와 같은 방식(URL 정규화 뒤 빈 세그먼트 무시)으로 해석한 pathname으로 하고, 데몬이 앞부분을 호스트로 오인하는 `//`로 시작하는 하위 경로와 http(s) 외 스킴의 절대 형식·해석할 수 없는 요청 대상은 데몬에 보내지 않고 `400 { error: 'invalid-request' }`으로 거부한다. 이 규칙은 INT-20261224-123630 AC-15의 "다른 경로에서 프록시가 보내는 헤더는 이전과 같다" 조항을 대체한다.
- 모든 요청·응답 본문은 §6.1 스키마로 `zod` 검증하며 실패 시 `400 { error: 'invalid-request', issues }`.
- **`claimToken` 소유 검증 [확정: INT-20261206-185959 Q3]**: `renew`·`applied`·`release`에서 `claimed` 항목의 `claimToken`이 불일치·누락이면 `409 { error: 'claim-token-mismatch', message }`. 다건 요청 중 1건이라도 불일치면 요청 전체를 원자적으로 거부한다(상태 변경 0건). 비교는 상수 시간(`tokensEqual`)이며 토큰 원문은 응답·로그·WS에 반향하지 않는다.
- **과부하·큐 초과 응답 (`429 Too Many Requests`) [확정: INT-20261206-130548 — 2026-12-07]**:
  ```typescript
  export const TOO_MANY_REQUESTS_REASONS = ['queue-full', 'concurrency-limit', 'rate-limit'] as const; // rate-limit: INT-20261224-123630
  export type TooManyRequestsReason = (typeof TOO_MANY_REQUESTS_REASONS)[number];

  export const TooManyRequestsErrorSchema = z.object({
    error: z.literal('too-many-requests'),
    reason: z.enum(TOO_MANY_REQUESTS_REASONS),
    retryAfterMs: z.number().int().positive(),
  });
  export type TooManyRequestsError = z.infer<typeof TooManyRequestsErrorSchema>;
  ```
  - 대상: `POST /changes`(큐 상한 1000 = `MAX_PENDING_QUEUE_SIZE` — `pending`+`claimed` 합산, `POST /changes/renew`는 항목 수 불변으로 상한 영향 없음 — INT-20261206-185959 FR-06), `POST /changes`·`GET /changes/pending`·`POST /changes/claim`(전역 in-flight 16 = `MAX_GLOBAL_INFLIGHT_REQUESTS`), `POST /style-previews/generate`(동시 2 = `STYLE_PREVIEW_MAX_CONCURRENT` 초과 → `concurrency-limit`, 최근 60초 20회 = `STYLE_PREVIEW_MAX_PER_MINUTE` 초과 → `rate-limit` — INT-20261224-123630).
  - HTTP 헤더 `Retry-After: Math.ceil(retryAfterMs / 1000)`를 함께 반환한다. 기본 `retryAfterMs`는 `concurrency-limit` = `1_000`, `queue-full` = `5_000`이며, `rate-limit`은 이동 구간에서 다음 호출이 가능해질 때까지 남은 시간(최소 1ms)이다.
  - `429`는 스키마 위반(`400`)·인증(`401`/`403`)과 분리된 분류이며 소비자(`extension`·`mcp-server`)는 자동 재시도하지 않고 전용 상태로 안내한다(§6.5).
#### 6.4.5 WS `/ws` — [확정: 이벤트명·에코 규칙 / 초안: 토큰 서브프로토콜 형식]
- 인증: 핸드셰이크 시 `Host`·`Origin` 검증 + 서브프로토콜 `Sec-WebSocket-Protocol: csspicker, csspicker.token.<token>`(`WS_PROTOCOL`·`WS_TOKEN_PROTOCOL_PREFIX` — `constants.ts:14-15`) — 불일치 시 업그레이드 거부(`401`/`403`). `Origin`은 `chrome-extension://<id>` 또는 루프백 웹 Origin(`http(s)://localhost|127.0.0.1|[::1][:port]`)을 허용하고, 토큰은 마스터 페어링 토큰 또는 요청 `Origin`의 `originKey`와 일치하는 미만료 부트스트랩 토큰(둘 다 `tokensEqual` 비교)을 허용한다(INT-20261215-140847). 서버 `handleProtocols`는 `'csspicker'`만 에코하고 토큰 서브프로토콜은 검증에만 쓰며 응답 헤더에 에코하지 않는다(구현 기충족 — `ws-hub.ts:57,80-90`, intent D-10).
- **연결·백프레셔·하트비트 상한 [확정: INT-20261206-130548 — 2026-12-07]**: 동시 WS 클라이언트 연결 수는 `MAX_WS_CONNECTIONS = 32`로 제한하고 초과 시 `rejectUpgrade`가 `429 Too Many Requests`로 업그레이드를 거절한다(`rejectUpgrade` 허용 상태 코드 `401 | 403 | 404 | 429`). `broadcast` 시 각 클라이언트의 `bufferedAmount > WS_MAX_BUFFERED_BYTES`(1MiB)이면 전송을 중단하고 즉시 `terminate()` 후 연결 목록에서 제거한다. `WS_HEARTBEAT_INTERVAL_MS = 30_000` 주기로 `ping()`을 보내고 다음 주기까지 `pong` 미응답 좀비 연결을 `terminate()`하며 `close()` 시 타이머를 해제한다.
- 서버 → 클라이언트 이벤트(`{ type, payload }`):
  - `change:claimed` `{ ids: string[], tabId?: number }` (`POST /changes/claim` 성공 시)
  - `change:applied` `{ ids: string[], tabId?: number }`
  - `change:skipped` `{ items: Array<{ id: string; reason: string; tabId?: number }> }`
  - `change:released` `{ ids: string[] }` (**[초안]** `claimed → pending` 복귀)
  - `change:pending` `{ ids: string[], tabId?: number }` (**[초안]** `POST /changes` 적재 알림)
  - `change:revalidated` 항목의 선택 필드 `parentResolution` `{ reactTarget: ReactTarget, verification?: SourceAnchorVerification }` (**[확정: INT-20261225-011031]** 부모 위치 재검증 결과. 부모 `changes`는 포함하지 않음. `structuredParent`만 있는 항목에도 넣으며 받는 쪽은 `parentChange`와 `structuredParent`에 함께 적용 — `INT-20261225-011034`)
  - `preview:created` `{ previewId: string, tabId?: number }` (**[확정: INT-20261215-143721]** `POST /previews` 성공 시)
  - `preview:updated` `{ previewId: string, activeVariantId: string, tabId?: number }` (**[확정: INT-20261215-143721]** `POST /previews/:id/decision` `select` 성공 시)
  - `preview:decided` `{ previewId: string, status: 'approved' | 'rejected', approvedVariantId?: string, tabId?: number }` (**[확정: INT-20261215-143721]** `approve`·`reject`·`revise` 성공 시)
  - `preview:cleared` `{ previewIds: string[], tabId?: number }` (**[확정: INT-20261215-143721]** `POST /previews/clear` 또는 TTL 만료 정리 시)
  - `run:started` `{ run: RunSummary }` (**[확정: INT-20261215-140846]** `POST /runs` 성공 직후)
  - `run:log` `{ runId: string, entry: RunLogEntry }` (**[확정: INT-20261215-140846]** stdout/stderr 100ms 배칭·4KiB 분할·토큰 마스킹)
  - `run:completed` · `run:failed` · `run:cancelled` `{ run: RunSummary }` (**[확정: INT-20261215-140846]** 종료 코드 0 / 비0·spawn 오류·타임아웃 / 취소). 순서: `change:claimed` → `run:started` → `run:log*` → `change:applied|released` → `run:completed|failed|cancelled`
    - 외부 force-release 후 종료 코드 0: `run:completed` + `errorMessage: 'claims released externally'`, 변경은 `pending` 유지(`change:applied` 미발행)
    - 데몬 종료(close) 시 활성 run: 클레임 해제(`change:released`) 후 `run:cancelled` + `errorMessage: 'daemon shutting down'`
#### 6.4.6 Extension 연결 복원력 · 포트 프로브 — [확정: 방식 D-17 / 초안: 수치]
- **포트 프로브 [확정: D-17 변경 · 120552 spec §6.3 · INT-20261215-140847 갱신]**: Extension은 `runtime.json`을 읽지 않는다(자동 디스커버리는 Node MCP 프록시·`pair` CLI ↔ 데몬 구간에만 적용). 저장된 페어링 토큰을 전제로 ① 마지막 성공 포트(`chrome.storage.local` `csspicker.pairing`의 `port`) → ② `49152`부터 `49161`까지(①에서 시도한 포트 제외) 순서로 `GET http://127.0.0.1:<port>/health`를 호출해 `200` + `service === "csspicker-daemon"`인 첫 포트로 WS 연결·토큰 인증을 수행하고, 성공 포트를 저장한다. `401` 응답은 본문 `repairRequired: true`를 확인한 경우에만 "데몬 발견·재페어링 필요"로 판정해 `pairing: 'required'`를 노출하고, 본문이 없거나 `repairRequired`가 `true`가 아닌 `401`은 다른 서비스로 보고 다음 포트로 넘어간다(**[확정: D-17 보강 2026-12-04]** — WIP `probe.ts:50`은 상태 코드만 확인하는 결함, `plan.md` Step 7 보정). 전 포트 실패 시 아래 지수 백오프로 프로브 주기를 반복한다.
- **지수 백오프**: 초기 `500ms`, 배수 `2`, 상한 `30000ms`, ±20% 지터(**[초안]** — `constants.ts:31-36` `BACKOFF`). 재연결 성공 시 `GET /changes/pending?includeClaimed=true`(+ 로컬 미종결 ID에 대해 `GET /changes?ids=`) 재동기화 → 응답에 없는 로컬 미종결 ID는 종결로 간주해 ②에 `sync:resolved { appliedIds, skipped: [{id, reason}], unknownIds }` 전달 — **[확정: 2026-12-04 — 구현 `resync.ts:5-10,21-40`·`connection.ts:54,122-163`]** 전달 수단은 `createDaemonConnection` 옵션 콜백 `onSyncResolved`(3배열 합계 0이면 미호출), `GET /changes?ids=` 결과 `applied`→`appliedIds`, `skipped`→`skipped[{ id, reason: skipReason }]`, 미존재→`unknownIds`, `pending`·`claimed`(조회 사이 경합)는 미종결 유지.

### 6.5 MCP `stdio` 도구 계약 (`packages/mcp-server`) — [확정]
1. `list_pending_changes(args?: { limit?: number; workspaceRoot?: string; claim?: boolean })` → `{ changes: McpPendingChange[], warnings?: Array<{ code: string; message: string }>, workflowHint?: McpWorkflowHint }` JSON 객체(`@csspicker/shared` `McpListPendingResultSchema`). 매핑 [확정: D-15 변경]: `claim`이 `true`가 아니면 `GET /changes/pending?limit&workspaceRoot` 응답(`PendingResponseSchema`)의 `changes`를, `claim: true`이면 `POST /changes/claim` `{ limit, workspaceRoot }` 응답의 `claimed`를 각각 `McpPendingChange` view로 변환해 `changes`로, `warnings`는 그대로 옮겨 반환한다(claim 전용 도구 미신설). `claim: true` 결과에는 `claimToken?`(0건이면 생략)·`claimedAt?`을 함께 반환한다(INT-20261206-185959). 각 `McpPendingChange`는 `verification`·항목별 `warnings`·`componentChain[].definitionLocation` 포함, 최상위 `warnings`는 §6.6.5 격리 필터 경고 전달용(예: `workspaceRoot` 생략 시 `code: 'workspace-root-not-provided'`). `McpPendingChangeSchema`는 `z.union([McpStylePendingChangeSchema, McpDomMovePendingChangeSchema])` 유니언이다(`INT-20261215-140844`): 스타일 항목(`McpStylePendingChangeSchema`)은 `PendingChange`에서 `styleRequest` 키를 제거하고 `userDesiredVisualResult: { label: "user's desired visual result", text }`로 단일 노출하며(`INT-20261206-005538` D-S6), `dom_move` 항목(`McpDomMovePendingChangeSchema = DomMovePendingChangeSchema`)은 `kind: 'dom_move'`와 `mutation`(`action`, `movedElementSource`, `referenceElementSource`, `newPosition`, 셀렉터, `fromIndex`, `toIndex`, 선택적 `movedReactTarget`/`referenceReactTarget`/`listKeyHint`)을 구조화 노출한다(최종 HTML 전체 문자열 비전송).
   - **`parentChange` 전달 [확정: INT-20261225-011031]**: 스타일 항목은 `parentChange`(부모 위치·선택자·`changes`·`affectedCount`·`verification`)를 그대로 포함하고, 도구 설명에 §6.1.9의 부모 위치 판정과 `parent-target-unresolved` 건너뛰기 규칙을 둔다. 헤드리스 프롬프트는 부모 위치를 `parentChange.source`로 내보내 선택 요소의 `source`와 구분한다.
   - **상태·구조화 요청 전달 [확정: INT-20261225-011034]**: 스타일 항목은 `structuredRequests`·`structuredParent`를 그대로 포함하고, 도구 설명에 §6.1.9의 상태·구조화 요청 규칙과 `viewportWidth`의 뜻을 둔다. 헤드리스 프롬프트는 `default`가 아닌 상태를 `state`로, 부모 위치를 `structuredParent.source`로 내보내고 `viewportWidth`는 넣지 않는다.
   - **`afterTokenValue` 전달 [확정: INT-20261225-011039]**: `changes[]`·`parentChange.changes[]`의 값을 MCP 응답과 헤드리스 프롬프트에 그대로 포함하고, 도구 설명과 고정 규칙에 §6.1.9의 변수 사용 규칙을 둔다.
   - **zLoom 확인 우선 힌트(`workflowHint?`) [확정: INT-20261231-155156]**: 대상 프로젝트 루트에 `.zloom/config.json` 일반 파일이 존재하고 반환 `changes.length >= 1`일 때만 최상위 `workflowHint: { confirmBeforeApply: true, detectedWorkflow: 'zloom', suggestedSkill: 'z-intent-create', skipReasonPrefix: 'intent:' }`를 조건부 노출한다(비-zLoom 프로젝트 또는 0건 시 키 생략). `confirmBeforeApply === true`이면 에이전트는 즉시 소스를 수정하지 말고 사용자에게 바로 코드 수정 vs `/z-intent-create`로 intent 생성 중 선택을 먼저 확인해야 하며, intent 생성 완료 시 `mark_changes_applied`에 `ids: []`, `skipped: [{ id, reason: "intent:<INT-ID>" }]`(선점 시 `claimToken` 포함)로 큐를 마감한다.
2. `mark_changes_applied(args: { ids: string[]; skipped?: Array<{ id: string; reason: string }>; claimToken?: string })` → `{ appliedIds, skippedIds, notFoundIds }`. `ids`는 **최소 0개**(`z.array(z.string())`, `.min(1)` 금지) — `ids: []`는 `applied` 전이 없이 성공하고(`skipped[]`가 있으면 그것만 처리), `ids: []`이고 `skipped`가 없거나 빈 배열이면 상태 변경 0건의 no-op 성공 `{ appliedIds: [], skippedIds: [], notFoundIds: [] }`을 반환한다(멱등, **[확정: 2026-12-04 사용자 승인]**). `claimed` 항목이 포함되면 `claimToken` 필수(INT-20261206-185959 Q2).
3. `get_screenshot(args: { screenshotId: string })` (선택) → 스크린샷 메타/이미지.
4. `release_changes(args: { ids: string[]; claimToken?: string })` → `{ releasedIds, notFoundIds }` (**[확정: 2026-12-04 사용자 승인]**) — `POST /changes/release` 프록시로 `claimed → pending` 명시 해제(§6.3, 성공 id마다 WS `change:released`). **멱등**: `claimed`가 아닌 id(이미 `pending`·종결·미존재)는 상태 변경 없이 `notFoundIds`로 반환하므로 재호출이 안전하다. `ids: []`는 no-op 성공 `{ releasedIds: [], notFoundIds: [] }`. 용도: 소비자(③)가 선점 후 반영 포기·중단 시 claim 타임아웃(`7200000`ms)을 기다리지 않고 즉시 해제. `claimed` 항목 해제 시 `claimToken` 필수(INT-20261206-185959 Q1).
   - **`renew_changes(args: { ids: string[]; claimToken: string })` [확정: INT-20261206-185959]** → `{ renewedIds, notFoundIds, claimedAt }` — `POST /changes/renew` 프록시. 장기 작업 중 claim 타임아웃 이전에 주기 호출해 선점을 연장한다.
   - **`preview_styles(args: { title: string; variants: PreviewVariant[]; activeVariantId?: string; workspaceRoot?: string; tabId?: number; origin?: string })` [확정: INT-20261215-143721]** → `{ preview: PreviewSession }` — `POST /previews` 프록시. 소스 수정 전 브라우저 라이브 프리뷰(1~5개 시안)를 생성해 WS `preview:created`로 전달한다.
   - **`get_preview_status(args?: { previewId?: string; workspaceRoot?: string; includeClosed?: boolean })` [확정: INT-20261215-143721]** → `{ previews: PreviewSession[] }` — `GET /previews/:id` 또는 `GET /previews` 프록시. 확정·거절·피드백 상태 및 패치를 조회한다.
   - **`clear_preview(args?: { previewIds?: string[] })` [확정: INT-20261215-143721]** → `{ clearedIds, notFoundIds }` — `POST /previews/clear` 프록시. 지정 또는 전체 활성/확정 프리뷰를 정리하고 WS `preview:cleared`를 브로드캐스트한다.
5. **구조화 오류 [확정: 조건 / 초안: 코드명·hint 문자열]**: `runtime.json` 미존재·`pid` 미생존 또는 `pairing-token` 미존재 → `{ code: 'daemon-not-running', message, hint: '<데몬 실행 명령>' }`, `ECONNREFUSED`·무응답 → `daemon-unreachable`(동일 hint), `401` → `daemon-token-mismatch`(`pairing-token`·`runtime.json` 재로드 1회 재시도 후 반환 — 토큰 회전 `--rotate-token` 대응). 실행 명령은 데몬 패키지 `bin` `csspicker-daemon`(`packages/daemon/package.json:5-7`)으로 확정하며 hint 문자열은 **[초안]** 현행 `pnpm --filter ./packages/daemon start`(`errors.ts:4-5`).
   - **`429` 전파 [확정: INT-20261206-130548 D-03 — 2026-12-07]**: `daemon-client.ts`는 `429` 응답 본문을 `TooManyRequestsErrorSchema`로 파싱해 `reason`·`retryAfterMs`를 `DaemonRequestError` 메시지에 명시해 전파한다. **자동 재시도·지수 백오프는 수행하지 않으며**, `401` 재로드·재시도 경로(`daemon-token-mismatch`)와 분리 유지한다.
   - **`409` 전파 [확정: INT-20261206-185959]**: `claim-token-mismatch` 응답은 `DaemonRequestError`(토큰 원문 미포함 고정 문구)로 전파한다.
6. 서버 실행 계약(③의 `mcp-servers.json` 엔트리 근거): `command: "node"`, `args: ["<CSSPicker>/packages/mcp-server/dist/index.js"]`(`bin` `csspicker-mcp`), 비밀값 `env` 기재 금지(포트는 `runtime.json`, 토큰은 `~/.csspicker/pairing-token` 런타임 로드).

### 6.6 경로 확정 · 앵커 (`packages/daemon`) — [확정]
#### 6.6.1 Origin ↔ `projectRoot` 확정 ("3단 확정" = 3개 출처 + 폴백)
- **평가 우선순위 [확정 — "3단 확정"의 실제 순서]**: **수동 바인딩 > ① 포트 리스닝 프로세스 `cwd`(루트 내부 절대경로 힌트 정밀화 포함) > ② 페이지 소스 경로 힌트 상향 탐색(`page-hint-walkup`) > ③ `workspaceRoot` 교차 확인 > unresolved**. 수동 바인딩은 사용자가 명시한 값이므로 존재하면 ①·②·③보다 먼저 적용한다. 포트 `cwd`를 1순위 신뢰 소스로 삼으며, 절대경로 힌트 정밀화(`absolute-path-walkup`)는 포트 `cwd` 루트 `R`이 확정된 경우에 한해 `R` 내부로 제한 적용한다. 페이지 소스 경로 힌트 상향 탐색은 ①이 실패하거나 표식 루트가 없는 경우에만 적용하고, `workspaceRoot` 교차 확인은 수동 바인딩·①·②가 모두 실패한 항목에만 조회 시점에 적용하는 폴백이다.
1. **포트 리스닝 프로세스 `cwd`(`port-process-cwd`/`wsl-bridge-cwd`) — 1순위 신뢰 소스**: 로컬 Origin 포트만 대상.
   - macOS: `lsof -nP -iTCP:<port> -sTCP:LISTEN -Fp` → `lsof -a -d cwd -Fn -p <pid>`.
   - Windows 네이티브: `powershell.exe -NoProfile -Command` + `Get-NetTCPConnection -LocalPort <port> -State Listen` → `Get-CimInstance Win32_Process -Filter "ProcessId=<pid>"` 기반 `cwd`/명령줄.
   - WSL 혼합: Windows 데몬은 리스너가 `wslrelay.exe`이거나 `cwd` 미해결 시 `wsl.exe`(`ss -ltnp`/`lsof` + `/proc/<pid>/cwd` + `wslpath -w`) 브리지; WSL 데몬은 Linux 조회 우선 + `powershell.exe` interop + `wslpath -u`.
   - Linux(최소): `lsof` → `ss -ltnp` / `/proc/net/tcp*` → `/proc/<pid>/cwd` `fs.readlinkSync()`.
   - **루트 내부 절대경로 힌트 정밀화(`absolute-path-walkup`)**: 포트 `cwd`로 워크스페이스 루트 `R`이 확정된 경우에만 `_debugSource.fileName`·Vite Source Map `sources`의 절대경로 힌트를 §6.6.2로 정제 → `fs.realpathSync()` → 상위 순회로 워크스페이스 루트 `H`(`pnpm-workspace.yaml` / `.git` / `workspaces` 선언 루트 `package.json`, 마커가 없는 단일 패키지 저장소는 가장 가까운 `package.json`/`.git`)를 산출하고, 힌트 `realpath`와 `findWorkspaceRoot` 결과 `H`가 **모두 `R` 내부(`isWithinRoot`)일 때만** `H`를 `absolute-path-walkup`으로 채택한다. 포트 `cwd` 조회가 불가하면 절대경로 힌트는 사용하지 않으며, 어떤 경우에도 `R` 밖으로 루트를 확장하지 않는다.
- **페이지 소스 경로 힌트 상향 탐색(`page-hint-walkup`) — ② [확정: INT-20261217-182318]**: 루프백 Origin 한정. ① `CwdQuery`가 실패(`null`)했거나 표식 루트가 없는 경우에만 적용한다. 각 원시 힌트(`sourcePathHints`)를 `wslToWindows`/`windowsToWsl`/`toRuntimePath`(+`wslDistro`)로 데몬 런타임 경로로 변환한다. 상대경로·변환 실패·distro 미식별 Linux 루트는 `null`로 버리고 추측하지 않는다(E-15). 실존 경로에서 `findWorkspaceRoot` 표식 루트를 산출하고 `isFallbackEligibleCwd` 가드 통과 후 realpath 기준 중복 제거한 후보가 **정확히 1개일 때만** 자동 확정한다(0개·2개 이상은 자동 선택 금지, E-04). 자동 추론 결과는 영속하지 않고 `portCache` TTL `ORIGIN_CACHE_TTL_MS = 10_000`만 사용하며 `manual.onChange`/수동 바인딩 set·delete 시 무효화한다.
2. **수동 바인딩(`manual-binding`)**: `PUT /project-roots`로 저장된 Origin 키별 `projectRoot`(**[초안]** `~/.csspicker/project-roots.json` `0600` 영속). 평가는 최우선(위 우선순위).
- **폴백 — `workspaceRoot` 교차 확인(`workspace-root-cross-check`)**: 조회·선점 시 전달된 `workspaceRoot` 하위에 정규화 상대경로가 실존하고 앵커 재검증(§6.6.4) 결과가 `exact`/`anchored`일 때만 확정(`ambiguous`는 제외·스토어 불변 — §6.6.5-2).
- **폴백 2 — 포트 cwd 자체(`port-cwd-fallback`)**: ①에서 표식 루트(pnpm-workspace.yaml·workspaces·.git·package.json)를 전혀 찾지 못한 경우 포트 리스닝 프로세스 cwd 디렉터리 자체를 확정하되, 파일시스템 루트·홈 디렉터리·홈의 조상은 제외한다(추측 금지 유지).
- **§6.6.5 정합**: `port-cwd-fallback` 확정 항목은 확정 항목으로 취급해 `isWithinRoot(projectRoot, workspaceRoot)` 동일 규칙을 적용한다(교차 확정 규칙 완화 아님).
- 모두 실패 → `rootResolutionSource: 'unresolved'`(추측 금지).
- **후보 조회·후보 고정 API [확정: INT-20261217-182318]**:
  - `GET /project-roots/candidates?origin=<url-encoded>` → `200 { origin, resolution, candidates: ProjectRootCandidate[] }`(`resolution`은 `ProjectRootResolutionSchema`, `candidates`는 `ProjectRootCandidateSchema` 배열). 루프백 대상 Origin만 계산하며 비로컬 Origin은 `resolution: { source: 'unresolved', reason: 'non-local-origin' }`, `candidates: []`를 반환한다. 읽기 전용으로 `project-roots.json`을 변경하지 않는다.
  - `POST /project-roots/bind` 요청 `{ origin, projectRoot }` → `{ binding }`(성공 `ProjectRootBinding`). 대상 Origin 루프백 한정으로 비로컬 Origin은 `400 invalid-request` path `['origin']`을 반환한다. `projectRoot`는 절대·실존 디렉터리 realpath + `isFallbackEligibleCwd` 가드를 통과해야 하며 실패 시 `400 invalid-request` path `['projectRoot']`를 반환한다. 성공 시 `ManualBindingStore.set`으로 `source: 'manual-binding'` 영속(`0600`)한다. 기존 `PUT /project-roots` API와 비로컬 수동 바인딩 호환은 유지한다.
  - 바인딩 set/delete·후보 고정 시 해당 Origin의 기존 pending/claimed 항목을 재등록 없이 전체 재검증해 `projectRoot`·`rootResolutionSource`·`verification`·`warnings`·`definitionLocation`·`dom_move` mutation을 갱신하고 `change:revalidated` WS 이벤트를 탭 그룹으로 발행한다. payload는 `{ tabId?: number, updates: Array<{ id, reactTarget, verification?, warnings: ChangeWarning[], mutation? }> }`(`ChangeRevalidatedItemSchema`, `warnings`는 빈 배열 허용, `updates`는 최소 1건)이다. Pending 자동 전송·에이전트 자동 실행은 하지 않으며 종결 항목은 불변, claimed 상태·`claimToken`·`claimedAt`도 불변이다.
#### 6.6.2 번들러·경로 정규화 (순서 고정) — [확정: T-07 실측 2026-12-05]
- **실측 근거 [확정: T-07 실측 2026-12-05]**: `INT-20261204-120552` T-07 6매트릭스(vite 8.4.1 + react 19.3.1, next 15.5.29 / 16.5.0, Playwright 1.65.2). 클라이언트 `_debugStack` mapped 6/6·ground truth 6/6, RSC 서버 프레임은 경로만 5/5(좌표 `unverified`). 상세: 120552 `spike-report.md`.
- **적용 범위 [확정]**: dev 서버(소스맵 존재) 한정. 프로덕션 `next start`는 React가 `_debugStack`·`_debugInfo`를 제거해 역매핑 입력이 없으므로 `unmapped`로 종결한다(E-02·E-07).
1. **Query/Hash 제거** — `?t=`·`?v=`·`#...`. RSC `?4`·`?5` 토큰은 라인으로 입증되지 않았으므로 **경로 복원에만** 절단하고 좌표로 사용하지 않는다.
2. **2단 URI 래퍼 선제거** — `about://React/Server/`(+방어적 `rsc://React/Server/`)를 먼저 제거한 뒤 결과에 3단계를 재적용한다. 실측 프리픽스는 `about://`이며 literal `rsc://`는 0건이다.
3. **Prefix 제거(반복 적용)** — Vite `/@fs/` → `/`; Next Webpack `webpack-internal:///(<ns>)/./`(`<ns>` = `(app-pages-browser)`·`(rsc)`·`(pages-browser)` 등)·`webpack://_N_E/./`·`webpack://<ns>/./`; `file://`; `turbopack://`·`[project]/`(실측 0건 — 방어 유지); `decodeURIComponent`.
4. **좌표 획득 전략(파일 경로와 분리) — [확정: T-07 실측]**
   | 프레임 | 경로 출처 | 좌표 |
   | :--- | :--- | :--- |
   | Vite `http://…/src/…` | URI pathname | 인라인 `data:` 맵(모듈별) |
   | Next Webpack `webpack-internal:///…` | 스킴 제거 후 `./path` | projectRoot(및 워크스페이스 패키지) `.next/dev/`→`.next/` 청크에서 `sourceURL`과 쌍인 인라인 eval 맵 **자동 역매핑**(루프백 한정, `INT-20261206-190005`). 실패 시 `sourcemap-unresolved` |
   | Next Turbopack `http://127.0.0.1:<port>/_next/static/chunks/*.js` | 청크 URL | 청크 `sourceMappingURL` 외부 **index map(`sections`) → `FlattenMap`** |
   | RSC 서버 `about://React/Server/…` | 래퍼 제거(webpack: 원본 경로, Turbopack: `.next` 서버 청크) | Webpack `(rsc)` eval 맵 / Turbopack `.next` 내부 서버 청크 인라인·외부 맵 역매핑(루프백 한정, `INT-20261206-190005`). 유효 좌표 없거나 실패 시 경로 폴백 + `sourcemap-unresolved` 유지·`mapped` 표기 금지, `.next`는 후보 `null` |
5. **인라인 `data:` 맵 디코드** — base64 페이로드 뒤 webpack eval 이스케이프가 붙으므로 `^[A-Za-z0-9+/]+={0,2}` 구간만 잘라 디코드한다.
6. **WSL 양방향 변환(§6.6.3)** + `\`↔`/`·드라이브 문자 대문자 캐노니컬화(distro 미식별 시 `null`).
7. **경로 확정** — 절대경로 `realpath` → `projectRoot` 포함 검증; 상대경로 `path.resolve(projectRoot, p)` → 미존재 시 `pnpm-workspace.yaml`/`workspaces` 후보 수집. 최종 후보는 `fs.existsSync()`+`fs.realpathSync()` 기준 `projectRoot` 내부(`../`·외부 symlink 차단), 복수 후보는 추측 없이 앵커 단계 전달.
8. **번들 산출물 차단** — `/_next/`·`.next/`(서버 청크 포함)·scheme 잔존 URL은 원본 소스 후보가 아니다(`null`). 추측 좌표·`path.resolve` 오염 금지.
9. **미관측 패턴** — `/@fs/`·`[project]/`·`rsc://`·`turbopack://`는 6매트릭스 0건이므로 규칙만 유지하고 회귀 fixture로 고정한다(`unverified(패턴 미관측)`).
#### 6.6.3 WSL 변환 표
| 방향 | 입력 | 결과 | 수단 |
| :--- | :--- | :--- | :--- |
| WSL → Windows(드라이브) | `/mnt/c/Users/dev/app/src/App.tsx` | `C:\Users\dev\app\src\App.tsx` | 규칙 / `wslpath -w` |
| WSL → Windows(Linux 루트) | `/home/dev/app/src/App.tsx` | `\\wsl$\<distro>\home\dev\app\src\App.tsx`(또는 `\\wsl.localhost\<distro>\...`) | `wslpath -w` / distro 매핑 |
| Windows → WSL(드라이브) | `C:\Users\dev\app\src\App.tsx` | `/mnt/c/Users/dev/app/src/App.tsx` | `wslpath -u` / 규칙 |
| Windows → WSL(UNC) | `\\wsl$\Ubuntu\home\dev\app\src\App.tsx` | `/home/dev/app/src/App.tsx` | `wslpath -u` / UNC prefix 제거 |
#### 6.6.4 코드 앵커 `confidence`
- 슬라이스 `[max(1, line - 5), min(totalLines, line + 5)]`; 지문(`jsxTagHint` `<Tag`/`</Tag`/컴포넌트명, `staticClassTokens`, `textSnippet`, `ownerComponentName` 선언 컨텍스트) 대조. 대조 전 주석·문자열 리터럴 등 비코드 영역은 렉시컬 스캐너로 마스킹하고 `staticClassTokens`는 `className` 값, `textSnippet`은 JSX 텍스트로 대조를 한정한다. `jsxTagHint`가 있을 때 여는 태그마다 1후보이며 지문 대조 문맥은 그 여는 태그부터 동일 태그 깊이 종료 지점까지(중첩 self-closing 무시, 최대 `앵커 줄 + 10`줄)이고, 같은 줄의 동일 요소 2개는 2건으로 센다(E-11). 슬라이스는 앵커 후보 탐색 범위다. `jsxTagHint`가 없으면 후보 줄 단위로 `staticClassTokens`·`textSnippet`을 대조한다.
- `exact`: `targetLine`(드리프트 0)에서 일치 + 파일 후보 단일. `anchored`: `±1~5`줄 보정 위치에서 동일 파일 내 단일 유일 일치(`matchCount === 1`, `lineDelta` 기록). 동명 파일 후보가 여럿이고 그중 정확히 1개만 드리프트 0(`targetLine`)에서 일치하면 `anchored`(`lineDelta` 0). `ambiguous`: 일치 0건·`line ± 5` 내 복수 일치·파일 미존재·`line-out-of-range`·`path-outside-project-root`·`non-local-origin`·지문 부족·동명 파일 복수 일치(`candidateFiles`)·`workspaceRoot` 경계 불일치.
- 확정 시 `SourceLocation.file`·`line`·`column`을 `resolved*`와 동기화하고 원시 경로는 `rawFile`에 보존한다.
- 후보 파일 오류 처리는 후보 수와 무관하게 적용한다. 5MB 초과(`file-too-large`) 후보가 1개라도 있으면 검증 불가로 보고 `exact`·`anchored`로 확정하지 않으며 `ambiguous` + `file-too-large`(+`candidateFiles`)를 반환한다. `line-out-of-range`·`file-not-found` 후보는 확정 대상에서 제외하고, 검증 가능 후보가 0개일 때 사유 우선순위는 `file-too-large` > `line-out-of-range` > `file-not-found`로 정한다(구현 `code-anchor-verifier.ts:60-66,970-997` — 미커밋, Step 5 정합 확인).
- **검증 결과 캐시 [확정: INT-20261206-130548 — 2026-12-07]**: 데몬은 앵커 검증 결과 LRU 캐시(최대 `1024` 엔트리)를 운용한다. 키는 `${realpath}\0${mtimeMs}\0${size}\0${ino}\0${locationKey}`(`locationKey`는 line·column·컴포넌트명·지문 등 검증 입력 결정 요소 직렬화)이며, 파일 메타(`mtimeMs`/`size`/`ino`) 변경 시 자연 무효화된다. 파일 내용·`maskCode` 결과는 별도 LRU(최대 `256` 엔트리·총 `50MiB`, 키 `${realpath}\0${mtimeMs}\0${size}\0${ino}`)로 캐시하고 동일 키 동시 요청은 in-flight `Promise`를 공유(Single-flight)한다. `stat.size > ANCHOR_MAX_FILE_BYTES`(5MiB)이면 읽지 않고 `file-too-large`로 처리한다.
#### 6.6.5 `workspaceRoot` 격리 필터 (`GET /changes/pending` · `POST /changes/claim`)
1. `workspaceRoot`를 `realpath`(+ WSL 동치 정규화) 후, `projectRoot` 확정 항목은 `projectRoot`가 `workspaceRoot`와 같거나 하위(`isWithinRoot(projectRoot, root)`)일 때만 반환·선점한다(상위 루트 포함 금지, 타 프로젝트 완전 제외 — 응답·선점 모두). 또한 루트 밖 경로 항목(`verification.reason === 'path-outside-project-root'` 또는 확정 항목 중 `location.file`이 `projectRoot` 밖 절대경로·`..` 탈출)은 응답·선점에서 제외하며, `location.file`은 정상이나 보조 필드(`rawFile`·`componentChain[].location`·`componentChain[].definitionLocation`·`verification.candidateFiles`)에만 루트 밖 경로(절대경로·`..` 탈출·symlink realpath 탈출)가 섞인 경우 해당 보조 필드 경로만 strip/redact해 반환한다(스토어 원본 불변).
   - **응답 경로 재계산 [INT-20261206-190003 D-02]**: 위 조건을 통과한 항목의 응답 사본에서 `reactTarget.location.file`·`componentChain[].location.file`·`componentChain[].definitionLocation.file`·`verification.resolvedRelativeFile`을 `workspaceRoot` 기준 `/`-구분자 상대경로로 재계산한다(`prefix = relative(workspaceRoot, projectRoot)`). `verification.resolvedFile`(절대 realpath)은 재계산하지 않고 유지하며, 재계산은 응답 사본에만 적용해 스토어 원본(저장된 `projectRoot` 기준 상대경로)을 변이시키지 않는다.

2. `projectRoot` 미확정 항목은 `workspaceRoot` 하위 실존 + 앵커 재검증 결과가 `exact`/`anchored`일 때만 교차 확정해 포함하고, 하위 미실존·`ambiguous`·비로컬 Origin(E-07)·경로 정규화 실패는 이 `workspaceRoot` 응답·선점에서 제외하며 스토어는 변경하지 않는다(미확정 유지 — 근거: FR-12 타 프로젝트 제외 우선, 추측 금지). 고아 방지: 제외되어 소비되지 않는 `pending` 항목은 Extension(사용자 Undo, §6.3)에서 `DELETE /changes/:id`로 삭제 정리할 수 있다(`claimed`는 `409`).
3. `workspaceRoot` 생략 시에도 루트 밖 경로 항목(`verification.reason === 'path-outside-project-root'` · 확정 항목의 루트 밖 절대경로 `location.file` · 미확정 항목의 절대경로 `location.file`)은 제외하고 보조 필드의 루트 밖 경로(절대경로·`..` 탈출·symlink realpath 탈출)는 strip/redact한 뒤 반환·선점 대상 + `warning(code: 'workspace-root-not-provided')`. 이때 `workspaceRoot` 기준 재계산은 수행하지 않고 저장된 `projectRoot` 기준 `/`-구분자 상대경로를 그대로 반환한다.
4. **차단 항목 TTL·큐 상한 우선 축출 [확정: INT-20261206-130548 D-04 — 2026-12-07]**: `path-outside-project-root` 차단 항목은 일반 종결 보존(1시간)과 별도로 `OUTSIDE_ROOT_TTL_MS`(`600_000`ms = 10분) 경과 시 스토어 `sweep()`에서 자동 정리한다(현행 저장·MCP 차단·사이드패널 Undo 안내 유지 — `INT-20261206-011544`). 활성(`pending`+`claimed`) 항목 총 상한은 `MAX_PENDING_QUEUE_SIZE`(`1_000`)이며, `POST /changes` 적재로 상한을 넘으면 차단 항목을 오래된 순(FIFO)으로 우선 축출한다. 축출 후에도 수용 불가하면 부분 삽입 없이 배치 전체를 `429 { error: 'too-many-requests', reason: 'queue-full', retryAfterMs }`로 원자적 거부한다.
- **격리 필터 불변 [확정: INT-20261217-182318]**: `applyIsolation` 기존 동작(교차 확정 결과 반영 포함)은 불변이다. 재검증 오케스트레이터의 `change:revalidated`·캐시 무효화는 GET/claim 교차 확정과 분리되며, 격리 필터의 루트 밖 경로 제외·보조 필드 redact·`workspaceRoot` 경계 규칙도 변경하지 않는다.
#### 6.6.6 `definitionLocation` 산출 · 앵커 검증 — [확정: D-21 ① 주체·필드 / 초안: 알고리즘]
1. **대상**: `projectRoot` 확정 및 보호 영역 판정(§6.2-3) 후 `isUserCode === true`인 `componentChain` 노드.
2. **후보 파일**: 해당 노드가 소유(owner)한 요소의 역매핑·정규화된 원본 좌표 파일(대상 사용자 컴포넌트 노드는 `reactTarget.location`의 파일), 없으면 Source Map `sources`·`names`에서 노드 `name`을 포함하는 원본 파일(§6.6.2 정규화·`projectRoot` 내부 한정).
3. **선언 탐색**: 후보 파일에서 `function <name>`, `const|let <name> =`, `class <name>`, `export default function <name>` 선언을 탐색한다(소유 요소 좌표가 있으면 그 줄에서 위쪽으로 가장 가까운 선언 우선). 비코드 영역 마스킹은 §6.6.4 스캐너를 재사용한다.
4. **앵커 검증**: 선언 줄에 `name`이 정확히 1회 유일 일치하면 `definitionLocation`(`file:line:column`, `source`는 원 좌표의 `source` 계승)으로 부착한다. 부착 전 `isWithinRoot(resolved.file, projectRoot)`를 재확인하고, `file`은 `projectRoot` 기준 `/`-구분자 상대경로로 저장하며 `rawFile`은 부착하지 않는다. 0건·복수 일치·익명/HOC(`memo`·`forwardRef` 래핑으로 선언명 불일치)·5MB 초과·`projectRoot` 밖이면 필드를 비우고 `warning(code: 'definition-location-unresolved')`를 부착한다(추측 금지, 크래시 금지).

### 6.7 Extension 코어 구조 (`packages/extension`, WXT) — [확정: D-18 / 초안: 패턴]
- `wxt.config.ts` `manifest`: `permissions: ['sidePanel', 'activeTab', 'debugger', 'storage']`(`debugger`는 필수 권한 — A-11, `attach`/사용 로직은 ②; `storage`는 FR-07 페어링 저장 필수 — A-12), `optional_permissions` 미선언, `side_panel`(`entrypoints/sidepanel/`), `host_permissions`(**[초안]** `http://127.0.0.1/*`, `http://localhost/*`, `http://[::1]/*` — `lib/constants.ts:2-6`). `https://localhost:*` 페이지에서도 Extension은 `http://127.0.0.1:<port>` 루프백으로 데몬과 통신한다(D-20).
- `entrypoints/main-world.content.ts`: `world: 'MAIN'`, `all_frames: true`, `matches` = 로컬 dev Origin(**[초안]** host_permissions와 동일) — 동일 출처·로컬 Storybook `iframe` 포함.
- `entrypoints/content.ts`(ISOLATED): nonce 생성·중계·검증(§6.4.2), ② 프리뷰/Overlay 모듈 마운트 지점 제공.
- `entrypoints/background.ts`: 단발 HTTP(`X-CSSPicker-Token` 첨부 — D-22 `POST /changes/release` 포함), `captureVisibleTab` 라우팅, `chrome.tabs.onRemoved` → `tab:removed { tabId }` 내부 이벤트, D-23 `/pair` 토큰 메시지 수신 → 같은 포트 `/health` 검증 → 저장(§6.4.3).
- `entrypoints/pair.content.ts`(**[초안]** 파일명·`matches: ['http://127.0.0.1/pair*']`·ISOLATED·`all_frames: false`·`run_at: 'document_idle'`): 데몬 `/pair` 페이지 전용 토큰 수령(D-23 — §6.4.3). 기존 MAIN/ISOLATED content script(`LOCAL_MATCHES`)와 독립이며 인라인 `<script>` 주입 없음.
- `entrypoints/sidepanel/`: ①은 `lib/daemon-client`(포트 프로브·WS 호스트·백오프·재동기화·페어링 저장(`csspicker.pairing` `{ port, token }`)·`pairing` 상태)만 제공, 화면(페어링 입력 포함)은 ②.

### 6.8 소비자 경계 (②·③ 참조 앵커 요약)
| 소비자 | 참조 앵커 | 소비자 소유(① 비소유) |
| :--- | :--- | :--- |
| ② `INT-20261204-014557` | §6.1(전 스키마), §6.3, §6.4.2 envelope, §6.4.3(페어링 흐름·D-23 자동 수령), §6.4.4~§6.4.6(D-22 Extension 출처 release), §6.7 | 프리뷰 엔진·UI(페어링 입력·재페어링 배너·`claimed` [강제 해제] 버튼·확인 1회 포함)·A1~A4·A6·`instanceCount`·② 메시지 타입·`CssDeclarationDiff.before` 수집(MAIN world 수집기 `EDIT_CONTEXT_RESULT.authored`)·`clientChangeId` 발급(`draft` 로컬 UUID)·`scope` 선택 UI |
| ③ `INT-20261204-014558` | §6.1.2·§6.1.6·§6.1.8·§6.1.9(`scope` 위치·`.map()` 규칙), §6.1.10, §6.3, §6.5, §6.6, §6.4.3(테스트용 임시 홈 `runtime.json`·`pairing-token`) | Fixture 4종·E2E(임시 홈 `pairing-token`을 SW `chrome.storage.local`에 직접 주입 — 제품 코드 테스트 훅 없음, intent D-21 ③ 운영 경로와 분리)·`z_skill_csspicker`(`PendingChange` 문자열 필드 `note`·`rawCss`·`textSnippet`은 순수 데이터로 취급)·`mcp-servers.json` 엔트리·배포 |
- **`before` 수집 주체 [확정: 2026-12-04 사용자 승인]**: `CssDeclarationDiff.before`(§6.1.4 — authored 원문 또는 `null`)는 ① 비소유이며 ② Extension MAIN world 수집기(`EDIT_CONTEXT_RESULT.authored`)가 수집해 `POST /changes` 항목에 담는다. 데몬은 `before`를 생성·보정하지 않고 저장·전달만 한다.

## 7. 예외 · 엣지 케이스
> 본 절의 `E-nn`은 본 spec 번호다. domirror 번호는 `domirror E-n`으로 표기한다.
- **E-01 (Fiber 미탐지·Non-React)**: `fiberKey: 'unknown'`, `location.source: 'unresolved'`, `warning(code: 'react-fiber-not-found')`.
- **E-02 (React 19 `_debugStack` 역매핑 실패)**: `.map` 미존재·CORS/네트워크·`webpack-internal://`/`/@fs/...` 해석 실패 시 크래시 없이 원본 번들 좌표를 `rawFile`에 보존, `location.source: 'unresolved'`, `warning(code: 'sourcemap-unresolved')`.
- **E-03 (보호 영역 vs `pnpm` symlink — domirror E-10 계승)**: `realpath`가 실제 `node_modules` 또는 외부 경로면 `warning(code: 'protected-area')`(소비자 `skipped`, `node_modules` 직접 수정 금지). `node_modules/@scope/ui` → `packages/ui` symlink는 사용자 코드.
- **E-04 (`before.authored === null` — domirror E-3 보완)**: §6.1.9 규칙으로 진행/`skipped` 분기(D-06).
- **E-05 (`document.styleSheets` CORS `SecurityError`·자기 요소)**: try/catch 격리, `<style id="__csspicker_preview__">`·Shadow DOM Overlay 제외.
- **E-06 (Unlayered MUI)**: `mui-unlayered`면 `recommendedEdit`는 `'mui-sx-or-slotprops'` 강제(스키마 refine으로 차단).
- **E-07 (비로컬 Origin)**: 2순위 포트 조회·Source Map 조회 미실행, 수동 바인딩만 확인, 미바인딩 시 `ambiguous` + `reason: 'non-local-origin'`.
- **E-08 (다중 dev 서버)**: `localhost:3000`·`127.0.0.1:3000`은 동일 키, `:3000`·`:5173`은 독립 바인딩·독립 격리.
- **E-09 (OS 조회 도구 부재·`EACCES`·타임아웃 2,000ms)**: 예외 삼킴 → `null` → 교차 확인/수동 바인딩 폴백, 데몬 크래시 금지.
- **E-10 (모노레포 동명 파일)**: 후보별 앵커 검증. `line-out-of-range`·`file-not-found` 후보는 확정 대상에서 제외하고, 남은 검증 가능 후보 중 정확히 1개 파일만 일치 시 확정, 0개·2개 이상이면 `ambiguous` + `candidateFiles`. 5MB 초과(`file-too-large`) 후보가 1개라도 있으면 일치 수와 무관하게 확정하지 않고 `ambiguous`(`file-too-large`, `+candidateFiles`).
- **E-11 (`line ± 5` 내 복수 일치)**: `matchCount >= 2`면 `anchored` 승격 금지 → `ambiguous`(같은 줄 동일 요소 2개도 2건).
- **E-12 (지문 부족)**: `staticClassTokens`·`textSnippet` 모두 비고 `jsxTagHint`만으로 유일 식별 불가 → `ambiguous`.
- **E-13 (경계 클램핑·범위 초과)**: 슬라이스 `[1, totalLines]` 클램핑, `originalLine > totalLines`인 후보는 부적격으로 제외하며 검증 가능 후보 0개면 후보 수 무관 `ambiguous` + `line-out-of-range`.
- **E-14 (경로 탈출)**: `../` 포함 또는 `realpath`가 `projectRoot` 밖 → `ambiguous` + `path-outside-project-root`.
- **E-15 (WSL distro 미식별·UNC 접근 불가)**: 추측 금지 → `rootResolutionSource: 'unresolved'` → 교차 확인/수동 바인딩.
- **E-16 (복합 번들러 경로)**: `/@fs/C:/Users/dev/app/src/App.tsx?t=1733240000&v=abc#hash`, `webpack-internal:///(app-pages-browser)/./src/app/page.tsx?rsc=1`, `webpack://_N_E/./src/components/Button.tsx`, `[project]/apps/web/src/app/page.tsx`, `\`↔`/` 혼용을 손실 없이 정규화.
- **E-17 (데몬 미기동 MCP 호출)**: `runtime.json` 미존재·`ECONNREFUSED` → §6.5-5 구조화 오류(미기동 안내 + 실행 명령).
- **E-18 (보안 거부)**: 비허용 `Host` `403`, 비허용 `Origin` `403`, 토큰 불일치/누락 `401`(Extension "재페어링 필요" 상태), `X-CSSPicker-Token` 외 인증 헤더만 보낸 요청은 토큰 누락 `401`, ISOLATED nonce·`event.source`·`event.origin` 불일치 메시지 폐기.
- **E-19 (토큰 회전·파일 교체)**: 토큰은 `pairing-token` 영속으로 데몬 재기동만으로는 바뀌지 않는다. `--rotate-token` 기동 또는 `pairing-token` 파일 교체 후: Extension `401` → `pairing: 'required'`(새 1회용 코드로 재페어링); MCP `401` → `pairing-token`·`runtime.json` 재로드 1회 재시도 후 `daemon-token-mismatch`.
- **E-20 (포트 범위 소진·중복 기동)**: `49152~49161` 전부 사용 중 → 비0 종료 + 안내; 살아 있는 기존 데몬 감지 시 중복 기동 거부(**[초안]**).
- **E-21 (stale `runtime.json`)**: `runtime.json` 미존재·읽기 실패·JSON/스키마 불일치 또는 `pid` 미생존 → MCP는 `daemon-not-running`; `pid` 생존이나 연결 거부(`ECONNREFUSED` 등)·무응답(타임아웃) → `daemon-unreachable`(`runtime.json` 재로드 결과가 달라진 경우=데몬 재기동에만 1회 재시도, 재로드 시 `pid` 미생존이면 `daemon-not-running`) — AC-10과 일치. 데몬 기동 시 `runtime.json` 덮어쓰기.
- **E-22 (WS 단절·SidePanel 닫힘 중 종결 이벤트 누락)**: §6.4.6 재동기화로 복구, 데몬 재기동으로 큐 소실 시 `unknownIds`로 ②에 통지(프리뷰 정리 판단은 ②).
- **E-23 (claim 고아)**: 에이전트가 `claimed` 후 보고 없이 종료 → 타임아웃(기본 `7200000`ms) 후 `pending` 복귀 + `change:released`(정상 중단 경로는 MCP `release_changes`로 즉시 해제 — §6.5-4, 에이전트 크래시 시 사용자는 SidePanel [강제 해제]로 Extension 출처 `POST /changes/release` 즉시 해제 — D-22, 타임아웃은 폴백, 장기 작업은 `POST /changes/renew`(MCP `renew_changes`)로 연장 가능 — INT-20261206-185959).
- **E-24 (잘못된 상태 전이 요청)**: 종결·미존재 ID는 `notFoundIds`, `claimed` 삭제 요청은 `409`, 스키마 위반 본문은 `400`, `POST /changes/claim` `ids` 중 `pending`이 아닌 항목은 선점·응답 제외.
- **E-25 (CSP `script-src 'self'`·`iframe`)**: 인라인 `<script>` 주입 없이 WXT `world: 'MAIN'` + `all_frames: true`로 동작, 크로스-오리진 sandboxed iframe은 범위 밖(탐지 실패 시 E-01).
- **E-26 (멀티 탭 동일 Origin)**: `tabId: 101`/`102` 태그로 WS 이벤트 `tabId` 라우팅, 탭 종료 시 `tab:removed` 발행(② 드래프트·debugger 정리 트리거).
- **E-27 (페어링 코드 누락·만료·재사용)**: `GET /pair` 코드 누락, 발급 후 60초 경과, 이미 소비된 코드, 새 코드 발급으로 무효화된 코드 → `401` `{ error: 'invalid-pair-code' }`, 토큰 미반환(**[초안]** 상태 코드).
- **E-28 (`csspicker-daemon pair` 실패 경로)**: 데몬 미기동(`runtime.json` 부재·`pid` 미생존·`ECONNREFUSED`) → 기동 명령 안내 + 비0 종료; `pairing-token` 부재·`401` → 토큰 불일치 안내 + 비0 종료; stdout 비TTY → 코드 미출력 + 비0 종료(**[초안]**).
- **E-29 (포트 프로브 전 포트 실패)**: 마지막 성공 포트·`49152~49161` 모두 연결 실패 또는 `service` 불일치(타 서비스 점유) → 미연결 상태 유지 + 지수 백오프 재프로브, 타 서비스 포트에는 토큰을 보내 WS 연결하지 않는다(`/health` 응답 `service` 확인 전 WS 미연결).
- **E-30 (`definitionLocation` 산출 실패)**: 선언 미발견·복수 일치·익명/HOC·5MB 초과·`projectRoot` 밖 → 필드 비움 + `warning(code: 'definition-location-unresolved')`; `scope: 'component'`/`'slot'` 소비자는 `skipped`(위치 검증 실패), `instance`는 영향 없음.
- **E-32 (위조 `/pair` 페이지·자동 수령 검증 실패 — D-23)**: 다른 로컬 서버의 `/pair` 경로, `location.port` 불일치, 같은 포트 `/health`가 `401`·`service` 불일치·스키마 실패·네트워크 오류·타임아웃 → 토큰 미저장·기존 페어링 불변·토큰 비로그, 사용자는 1회 복사 폴백 사용.
- **E-33 (강제 해제 경합 — D-22)**: 사용자가 [강제 해제]한 항목을 처리 중이던 에이전트가 이후 `mark_changes_applied`를 보내면 §6.3 `pending → applied | skipped` 직접 전이로 수락되고, 해제 직후 다른 소비자가 재선점할 수 있다(동시 반영 경합은 확인 1회 UI(②)로 완화 — 데몬은 추가 잠금 없음). 이미 `pending`·종결·미존재 ID의 해제는 `notFoundIds`(멱등).
- **E-31 (`.map()` 반복 리스트)**: `instanceCount >= 2`에서 특정 행만 바꾸려는 의도는 계약으로 표현하지 않는다 — `instance`는 호출부 전체 영향, 특정 행 의도는 `note`로 전달되어 소비자 수동 판단(D-21 ②).

## 8. 수용 기준 (AC-n)
- **AC-01 (모노레포 검증)**: 루트에서 `pnpm install` 후 `pnpm lint`(`oxlint`), `pnpm typecheck`(`pnpm -r typecheck`), `pnpm test`(`pnpm -r test`), `pnpm build`(`pnpm -r build`, WXT 빌드 포함)가 모두 Exit 0, `pnpm format:check` Exit 0. `pnpm-workspace.yaml`에 `examples/*` 미포함, 루트 devDependencies에 `oxlint`·`oxfmt`·`typescript`·`vitest` 존재, 데몬 의존성에 Hono 0건(`node:http + ws`), `THIRD_PARTY_NOTICES.md`에 도입 라이브러리 고지.
- **AC-02 (단일 버전 공유 계약)**: `packages/shared` 단위 테스트로 §6.1 전 스키마(§6.1.10 `RuntimeFileSchema` `{ pid, port, version }`·`HealthResponseSchema` `service`·`ClaimRequestSchema`/`ClaimResponseSchema`·`ComponentNode.definitionLocation` 포함) parse 성공/실패 케이스, refine 불변식(`mui-unlayered`·`skipped`⇔`skipReason`·`changes`/`rawCss` ≥ 1), §6.3 전이 테이블(표의 허용 전이만 수락·종결 상태 재전이 등 금지 전이 거부)을 검증하고, `CLAIM_TIMEOUT_MS_DEFAULT === 7200000`, `rg -n "v1\.[1-4]" packages/shared/src` 0건, TS 타입은 `z.infer` 파생만 존재.
- **AC-03 (정규화 유틸)**: `normalizeOriginKey`(`localhost:<port>`·`127.0.0.1:<port>`·`[::1]:<port>` 동일 키, 포트별 분리, 비루프백 보존), `formatSourceLocation`/`parseSourceLocation`(1-based, Windows 드라이브), `isProtectedArea`(`pnpm` symlink 허용·실제 `node_modules`/외부 차단) 단위 테스트 통과.
- **AC-04 (데몬 보안·영속 토큰·페어링)**: `127.0.0.1` 바인딩, `49152` 충돌 시 `49152~49161` 자동 할당, `runtime.json` 키가 정확히 `pid`·`port`·`version`(토큰 문자열 0건)·권한 `0600`·원자 기록, `pairing-token` `0600`·재기동 간 동일 토큰 유지·`--rotate-token` 시 변경(rotate 기동 후 **이전 토큰으로 보낸 HTTP 요청·WS 핸드셰이크가 `401`/거부됨을 단언**하는 테스트 포함), `bin.ts` argv 파싱 테스트(`pair` 서브커맨드 → `runPairCli` 분기·`--rotate-token` → `rotateToken: true` 전달·플래그 부재 시 `false`), 기존 데몬 생존 확인 경로가 `pairing-token` 파일을 생성·변경하지 않음(§9.3-10), 비허용 `Host` `403`·비허용 `Origin` `403`·토큰 불일치/누락 `401`(+`repairRequired`)·`X-CSSPicker-Token` 외 인증 헤더 불인정·유효 MCP/Extension 요청 수락, `GET /pair?code=` 유효 코드 1회만 `200`(재사용·만료(60초 경과, 시계 주입)·누락 `401`·토큰 미포함), TTY 배너에 코드 URL만(토큰 0건)·비TTY 출력에 코드·토큰 0건, `csspicker-daemon pair`가 실행 중 데몬에서 코드를 발급(TTY 모의)하고 데몬 미기동 시 비0 종료, `POST /pair/code`에 Extension `Origin` 요청 `403`, Windows `icacls` 호출 인자(두 파일)·실패 경고를 모의 실행으로 입증, 루프백 웹 Origin 외 CORS 헤더 0건(Extension·비루프백), 로그·stdout(비TTY) 토큰 문자열 0건을 테스트로 입증.
- **AC-05 (큐·엔드포인트·WS·멀티탭)**: §6.4.4 엔드포인트별 정상/오류 응답, `GET /changes/pending` 호출 전후 상태 불변(읽기 전용), `POST /changes/claim` → `claimed` + `change:claimed`(`ids`·`limit`·`workspaceRoot` 경로), `GET /health` `service === "csspicker-daemon"`, `POST /changes/applied` → `change:applied`/`change:skipped`(`reason`)(`pending` 직접 전이 포함), `ids: []` 허용(no-op 성공), claim 타임아웃(기본 `7200000`, 테스트는 `CSSPICKER_CLAIM_TIMEOUT_MS` 단축) 및 `POST /changes/release` → `pending` 복귀 + `change:released`, `POST /changes` 응답 `changes[i].clientChangeId` 에코(응답 순서를 섞어도 `clientChangeId` 짝짓기 성립)·요청 내 중복 `400`, `claimed` `DELETE` `409`(`pending` 삭제 `{ deleted: true }`·종결/미존재 `{ deleted: false }`), `GET /changes?ids=` 종결 포함 조회·`notFoundIds`, `GET /changes/pending?includeClaimed=true` `claimed` 포함, **D-22: `Origin: chrome-extension://<id>` + 유효 토큰 `POST /changes/release` → `200` `releasedIds` + `change:released`(비허용 Origin `403`·토큰 누락 `401`)**, WS 서브프로토콜 인증 거부·`'csspicker'`만 에코, `tabId`/`origin`/`pageUrl` 보존을 통합 테스트로 입증.
- **AC-06 (Source Map 역매핑)**: Vite(`/@fs/...`)·Next(`/_next/static/...`, `webpack-internal://`) 샘플 맵(인라인/외부)에서 정확한 원본 `file:line:column` 반환, `.map` 미존재·fetch 실패 시 `unresolved` + `sourcemap-unresolved` + `rawFile` 보존(크래시 0).
- **AC-07 (경로 정규화·`projectRoot` 확정)**: E-16 복합 경로 전 케이스·§6.6.3 WSL 4방향·`pnpm` symlink 허용 vs `../`/외부 symlink 차단 테스트 통과; 확정 우선순위(수동 > 절대경로 > 포트 `cwd` > 교차 확인)와 `packages/ui/package.json` 조기 중단 방지 입증; macOS·Windows 네이티브·WSL·Linux 어댑터의 `execFile`(`shell: false`) 인자·출력 파싱·비로컬 차단·도구 부재/`EACCES`/타임아웃 2,000ms `null` 폴백을 모의 실행으로 입증; 경로 해석 모듈 `process.cwd` 매치 0건 + 무관 디렉터리 실행 테스트 통과.
- **AC-08 (코드 앵커)**: `exact`(드리프트 0), `anchored`(1~5줄 + `matchCount === 1`, `lineDelta`), `ambiguous`(6줄 이상, 일치 0, 복수 일치(같은 줄 동일 요소 2개 포함), 파일 미존재, `line-out-of-range`, 동명 `Button.tsx` 복수, 지문 부족, 5MB 초과) 전 시나리오와 `file:line:column` 동기화 단위 테스트 통과. 추가로 `동명 후보 중 1개 5MB 초과 + 나머지 1개 일치 → ambiguous(file-too-large, candidateFiles)`, `후보 전원 line-out-of-range → line-out-of-range` 2케이스를 포함한다.
- **AC-09 (`workspaceRoot` 격리)**: 프로젝트 A(`localhost:3000`)·B(`localhost:5173`) 항목 적재 후 `list_pending_changes({ workspaceRoot: projectA, claim: true })`(→ `POST /changes/claim`)가 A만 반환·선점하고 B는 응답·상태 모두 불변; 미확정 항목 교차 확정 규칙과 생략 시 `workspace-root-not-provided` 경고를 `GET`·`POST /changes/claim` 양 경로에서 통합 테스트로 입증.
- **AC-10 (MCP 프록시)**: `@modelcontextprotocol/sdk` 클라이언트로 `list_pending_changes`·`mark_changes_applied`·`get_screenshot`·`release_changes` 호출 성공(도구 목록 5종 — `renew_changes` 포함, INT-20261206-185959), `list_pending_changes({ claim: true })`가 `POST /changes/claim`을 호출하고 GET 요청에 `claim` 쿼리 0건, 토큰을 `pairing-token`에서 로드(`runtime.json`에 토큰 없음), `mark_changes_applied({ ids: [] })` no-op 성공(`{ appliedIds: [], skippedIds: [], notFoundIds: [] }`), `release_changes({ ids })` → `claimed → pending` + `releasedIds`, 동일 호출 재실행 시 상태 변경 없이 `notFoundIds`(멱등), `runtime.json`/`pairing-token` 미존재 → `daemon-not-running`, `ECONNREFUSED` → `daemon-unreachable`, `401` → 재로드 1회 후 `daemon-token-mismatch`, stdout에 MCP 프로토콜 외 출력 0건·토큰 문자열 0건.
- **AC-11 (Extension 코어)**: 빌드된 매니페스트에 `permissions: ['sidePanel', 'activeTab', 'debugger', 'storage']`(`optional_permissions`에 `debugger` 0건), `side_panel`, MAIN world content script `world: 'MAIN'`·`all_frames: true` 존재, 수동 `manifest.json`·인라인 `<script>` 주입 코드 0건. 단위 테스트용 합성 Fixture로 React 16.x(`__reactInternalInstance$` + `_debugSource`), 17~18(`__reactFiber$` + `_debugSource`), 19+(`__reactFiber$` + `_debugStack` + `_debugInfo`), `node_modules` 경유 `_debugOwner` 스냅, Fiber 미탐지(E-01)를 검증하고, 스타일 시스템 합성 Fixture(MUI v5/v6 unlayered, MUI v6.4+/v7 `enableCssLayer`, AntD v5 `StyleProvider layer`, shadcn/ui Tailwind v3/v4, CSS Modules, Plain CSS)로 `detectedSystem`·`recommendedEdit`·자기 요소 제외를 검증; `CodeFingerprint` 수집(password 제외, 40자·5개 상한), nonce/`event.source`/`event.origin` 불일치 폐기, 포트 프로브 순서(마지막 성공 포트 → `19520~19529`, `service` 불일치 포트 건너뜀, 성공 포트 저장, 전 포트 실패 시 백오프), **프로브 `401` 판정은 본문 `repairRequired: true` 확인 시에만 `repair-required`(본문 없음·`repairRequired` 부재/`false`인 `401`은 다음 포트)**, **D-23 수령·검증(`/pair` 외 경로·`127.0.0.1` 외 호스트·`location.port` 불일치는 미전송, SW는 같은 포트 `/health` `200`+`service` 일치 시에만 `csspicker.pairing` 저장, `401`·`service` 불일치·네트워크 오류 시 미저장·기존 페어링 불변, 토큰 로그 0건; 빌드 매니페스트에 `/pair` content script `matches` 존재)**, WS 백오프 수열·재동기화 `sync:resolved` 산출, `401` → `pairing: 'required'` 전환 단위 테스트 통과.
- **AC-12 (Vertical Slice)**: 테스트 데몬(임시 홈·동적 포트·임시 `runtime.json`·`pairing-token` `0600`) 기동 → `POST /changes`(`pending`) → MCP `list_pending_changes({ workspaceRoot, claim: true })`(`claimed`) → `mark_changes_applied({ ids, skipped })`(`applied`/`skipped` + WS 이벤트) 통합 테스트와 데몬 미기동 시 `ECONNREFUSED` 진단 통합 테스트 통과, 이후 `pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build` Exit 0.
- **AC-13 (인코딩)**: 신규 텍스트 파일 전부 UTF-8 No BOM·CR 0건·파일 끝 개행.
- **AC-14 (`definitionLocation`·`scope` 위치)**: 합성 소스(함수 선언·`const` 화살표·`export default function`·`class` 컴포넌트·`memo`/`forwardRef` 래핑·동명 선언 2개·5MB 초과)로 `POST /changes` 파이프라인이 사용자 컴포넌트 노드에 유일 선언 위치를 `definitionLocation`(`file:line:column`)으로 부착하고, 선언 미발견·복수 일치·익명/HOC·5MB 초과·`projectRoot` 밖에서는 필드 부재 + `definition-location-unresolved` 경고(크래시 0)를 단위·통합 테스트로 입증. 응답 `PendingChange`가 §6.1.2 스키마를 통과한다.

## 9. 가정과 리스크
### 9.1 핵심 결정 요약 (intent `D-01`~`D-24` — 원문은 intent.md)
- **D-01** 5단계 로드맵 중 본 intent는 2단계 코어 Vertical Slice(+3단계 Extension 코어 계층) 담당 — 폐기: 3D 우선·Fixture 없는 실앱 디버깅.
- **D-02** 그룹 1/3(코어) 묶음 — 폐기: 7개 분산 유지·단일 intent.
- **D-03** 단일 스키마 버전(§6.1), `v1.1`~`v1.4` 슬롯 폐지 — 폐기: 버전 슬롯 유지·intent별 재정의.
- **D-04** Fiber + `_debugSource`/`_debugStack`+Source Map/`_debugOwner` 스냅, 실패 시 `react-fiber-not-found`/`sourcemap-unresolved` — 폐기: `_debugSource` 단일 의존·빌드 플러그인 강제·CSS 파일 위치 중심.
- **D-05** `styleContext.recommendedEdit` 분기, unlayered MUI `'mui-sx-or-slotprops'` 강제 — 폐기: 일괄 `@layer` override.
- **D-06** `before.authored === null`이어도 위치·전략 유효 시 진행(§6.1.9) — 폐기: `null` 일괄 `skipped(판단 필요)`.
- **D-07** 보호 영역(domirror E-10) `fs.realpathSync()` 판정 — 폐기: 경로 문자열 `node_modules` 포함 판정.
- **D-08** 큐 `draft → pending → claimed → applied | skipped`(§6.3) — 폐기: 2상태.
- **D-09** 데몬 + MCP `stdio` 프록시 분리, `127.0.0.1:49152`·`CSSPICKER_PORT`·`49152~49161`(INT-20261215-140847 갱신), `runtime.json` `{ pid, port, version }`(토큰 미기록) `0600`, 데몬 HTTP `node:http + ws`(Hono 미채택), 영속 `~/.csspicker/pairing-token`(`0600`), MCP 토큰은 `pairing-token` 로드, Windows `icacls` 두 파일(§6.1.10·§6.4.3) — 폐기: 브라우저 내 Source Map 파싱·MCP 기동 시 브리지 동시 오픈·하드코딩 단일 포트.
- **D-10** `Host` + 구간별 토큰 + Origin 이중 검증, 영속 토큰 + `--rotate-token` + 60초 1회용 코드 `GET /pair?code=<one-time>`(누락·만료·재사용 시 토큰 미반환), WS `handleProtocols` `'csspicker'`만 에코(구현 기충족), ISOLATED nonce(§6.4.2·§6.4.3·§6.4.5) — 폐기: Origin 단독·MAIN 직접 `fetch`·Extension `runtime.json` 직접 읽기.
- **D-11** `tabId`/`origin`/`pageUrl` 태그 + `chrome.tabs.onRemoved` 정리 — 폐기: Origin 단위 공유 큐.
- **D-12** Origin↔`projectRoot` 3단 확정(§6.6.1, 평가 순서 수동 > 절대경로 > 포트 `cwd` > 교차 확인) — 폐기: `process.cwd()`·가장 가까운 `package.json`·프로젝트별 데몬.
- **D-13** 경로 정규화기(§6.6.2·§6.6.3), 실패 시 `null` — 폐기: 번들러별 하드코딩·symlink 미정규화.
- **D-14** 코드 앵커 `line ± 5` `confidence`(§6.6.4) — 폐기: `file:line` 무검증 덮어쓰기.
- **D-15** `workspaceRoot` 데몬 쿼리 단계 격리(§6.6.5), MCP 도구 4종(`release_changes` 포함, INT-20261206-185959에서 `renew_changes` 추가로 5종), 선점은 `POST /changes/claim`·MCP `list_pending_changes({ claim: true })`는 프록시가 `POST /changes/claim`으로 매핑(§6.5-1) — 폐기: 에이전트 사후 필터링, claim 전용 도구 신설.
- **D-16** 데몬 HTTP/WS 엔드포인트(§6.4.4): `GET /health` `service: "csspicker-daemon"`, `GET /pair?code=<one-time>`, `POST /pair/code`, 읽기 전용 `GET /changes/pending`(`includeClaimed`), `POST /changes/claim` + `change:claimed`, `POST /changes/release`(Extension 출처 허용 — D-22), `DELETE /changes/:id`, `GET /changes?ids=` — 폐기: GET query `claim` 유지, Hono 도입.
- **D-17** WS 호스트 SidePanel/Offscreen + 지수 백오프 + 재동기화, Extension 포트는 마지막 성공 포트 → `49152~49161` `/health` 프로브(`service` 확인, `401`은 본문 `repairRequired` 확인), 재동기화 `includeClaimed=true` + `GET /changes?ids=` → `sync:resolved`(§6.4.6) — 폐기: SW 내 WS.
- **D-18** WXT 구조, `permissions: ['sidePanel', 'activeTab', 'debugger', 'storage']`·`optional_permissions` 없음(§6.7, A-11·A-12) — 폐기: 수동 `manifest.json`·인라인 `<script>`.
- **D-19** `pnpm workspace + TypeScript`, MVP 제로 설정(dev 플러그인 후속), 2순위 OS 범위 macOS + Windows 필수·Linux 최소(2026-12-04 답변) — 폐기: npm/bun workspace·MVP에 dev 플러그인.
- **D-20** 운영·온보딩 — 포맷 `pnpm format`/`pnpm format:check`(`oxfmt`), Windows 토큰 파일 `icacls` 소유자 전용 ACL(실패 시 토큰 미노출 경고 + 수동 명령 안내), `https://localhost:*` → `http://127.0.0.1:<port>` 루프백 통신·`host_permissions` 매칭 범위 명시, `bin` 실행 명령·README 온보딩 — 폐기: OS별 권한·매칭 범위 미정의.
- **D-21** 설계 공백 확정(G1~G5): ① `ComponentNode.definitionLocation` 데몬 산출·앵커 검증 → `scope: component` 기준(§6.1.2·§6.1.9·§6.6.6) ② `.map()` 특정 행 단독 수정 범위 밖(§6.1.9·E-31) ③ 비TTY 페어링은 `csspicker-daemon pair` CLI 60초 1회용 코드(§6.4.3) ④ claim 타임아웃 기본 `7200000`ms(heartbeat/extend 미도입, §6.1.10·§6.3) ⑤ 인증 헤더 `X-CSSPicker-Token` 단일(§6.4.3) — 폐기: 에이전트 탐색으로 정의 파일 추정, listKey/index 힌트, TTY 전용 페어링, 짧은 타임아웃+heartbeat, `Authorization` 기반 Bearer 방식.
- **D-22** claimed 강제 해제 — SidePanel [강제 해제](확인 1회, ②) → Extension 출처 `POST /changes/release` → `change:released`, 신규 엔드포인트 없음(§6.3·§6.4.4·E-23·E-33) — 폐기: 현행 유지(2시간 대기), 타임아웃 단축.
- **D-23** `/pair?code=` 토큰 자동 수령 + 같은 포트 `/health` 검증 후 저장, 1회 복사 폴백 유지, 위조 페이지 미저장(§6.4.3·§6.7·E-32) — 폐기: 복사·붙여넣기 전용.
- **D-24** 역매핑 스파이크 선행 — `INT-20261204-120552` T-07·T-08 전 T-05 보류, 스파이크 매트릭스에 Next 최신 메이저(Turbopack 기본) 추가·기존 유지(§6.6.2) — 폐기: 스파이크 없이 T-05 선행, Next 15 한정.

### 9.2 가정 (본 spec 작성 시 확정한 세부 — §6 [초안] 표기와 연동)
- **A-01**: 구 v1 `declarations`와 구 v1.4 `changes`를 `PendingChange.changes: CssDeclarationDiff[]` 단일 필드로 병합한다(D-03 단일화의 귀결, ② 편집 Diff = 실제 변경 속성만).
- **A-02**: 큐는 메모리 저장, 종결 레코드 1시간 보존. claim 타임아웃 기본값은 **`7200000`ms**(intent D-21 ④ 확정으로 기존 `600000` 대체). 재기동 시 큐 소실은 §6.4.6 `unknownIds`로 흡수한다.
- **A-03**: 데몬의 `ambiguous`·`protected-area`·`definition-location-unresolved` 판정은 항목을 `pending`으로 적재하고 `verification`/`warnings`로 표시하며, `skipped` 전이는 에이전트의 `mark_changes_applied` `skipped`로 수행한다(데몬 자동 skip 없음 — 판단 주체 일원화).
- **A-04**: 대화형 TTY에는 1회용 코드 URL만 1회 출력하고 토큰 원문은 출력하지 않는다(intent 제약의 "TTY 1회 출력 허용"은 상한이며, 영속 토큰 + 코드 교환 도입으로 토큰 출력 불요 — D-10 변경). 토큰은 `GET /pair?code=` 유효 응답으로만 전달.
- **A-05**: Extension ID 허용은 `CSSPICKER_EXTENSION_IDS` 선택 설정 + 형식 검증 + 토큰 필수(웹 페이지는 `chrome-extension://` Origin 위조 불가).
- **A-06 — 확정(2026-12-04 사용자 승인)**: `POST /changes` 요청 `items[i].clientChangeId`(Extension 로컬 UUID) ↔ 응답 `changes[i].clientChangeId` 에코로만 짝짓고 응답 순서는 비보장(§6.1.6·§6.4.4) — ② B-01 긴장 해소.
- **A-07 — 확정(2026-12-04 사용자 승인)**: `CssDeclarationDiff.before`는 ② MAIN world 수집기(`EDIT_CONTEXT_RESULT.authored`)가 수집(§6.1.4·§6.8) — ② B-02 긴장 해소.
- **A-08 — 확정(2026-12-04 사용자 승인)**: MCP `release_changes({ ids })` → `{ releasedIds, notFoundIds }`, 멱등, `POST /changes/release`와 동일 의미(§6.5-4·§6.3) — ③ B-04 긴장 해소. claim 타임아웃(A-02)은 폴백으로 유지.
- **A-09 — 확정(2026-12-04 사용자 승인)**: `mark_changes_applied`의 `ids` 최소 0개, 빈 배열은 no-op 성공(멱등, §6.5-2) — ③ B-05 긴장 해소.
- **A-10 — 확정(2026-12-04 사용자 승인)**: domirror E-4 `source.inherited` 대응 필드 미신설, §6.1.9 위치 검증·`before === null` 규칙 + ③ 판정 #2·#4·#5로 대체 — ③ B-02 긴장 해소.
- **A-11 — 확정(2026-12-04 사용자 결정)**: Chrome은 `debugger`를 선택 권한으로 선언할 수 없으므로 §6.7 manifest의 `debugger`를 필수 `permissions`로 두고, 설치 시 디버거 권한 경고 표시를 수용한다(intent D-18 변경 반영, `optional_permissions` 미선언).
- **A-12 — 확정(2026-12-04 검증 결함 반영)**: FR-07의 `chrome.storage.local` 페어링 저장은 `storage` 권한이 필수이며, 미선언 시 실브라우저(Chromium 145)에서 `chrome.storage`가 `undefined`가 되어 페어링·WS·단발 HTTP가 전부 동작하지 않음이 확인되어 §6.7 manifest·AC-11 `permissions`에 `storage`를 포함한다.
- **A-13 [초안]**: 페어링 코드 누락·만료·재사용 응답 상태 코드는 `401`로 단일화한다 — 근거: 120552 spec §6.2는 "`401` 또는 `403`"만 정하고 사용자 결정이 없으므로, 코드는 자격 증명 성격이며 기존 토큰 불일치 `401`과 의미를 맞춘다(`403`은 `Host`/`Origin` 출처 거부 전용 유지). 변경 시 본 §6.4.3 선갱신.
- **A-14 — 계약 결정(현행 표 유지)**: §6.3에서 다이어그램(구판: `claimed → applied`만 표기)과 전이표(`pending → applied`/`skipped` 허용)가 불일치했다. 사용자 결정 근거가 없으므로 현행 구현(`queue/transitions.ts:8-14`)·기존 표를 계약으로 유지하고 다이어그램을 표에 맞췄다(선점은 권장 경로, 필수 아님).
- **A-15**: WS 토큰 서브프로토콜 형식은 현행 `csspicker.token.<token>`(`constants.ts:15`, intent D-10 "구현 기충족")을 계약으로 유지한다. 120552 spec §6.4 예시의 `csspicker-token.` 표기는 예시 드리프트로 보고 본 §6.4.5가 SSOT다.
- **A-17 [초안]**: D-23 토큰 전달 형식은 기존 `/pair` 페이지 DOM(`input#token` value·`#port` — `pair-page.ts:37,39`) 재사용, content script는 `entrypoints/pair.content.ts`·`matches: ['http://127.0.0.1/pair*']`·ISOLATED·`all_frames: false`, SW 메시지 타입 `csspicker:pair-token`을 구현 기본값으로 둔다(변경 시 §6.4.3·§6.7 선갱신).
- **A-18 — 확정(2026-12-04 사용자 결정, D-22)**: 강제 해제는 기존 `POST /changes/release` 재사용으로 충분하며(멱등·`change:released`), 데몬은 호출 주체(MCP/Extension)를 구분하지 않는다. `DELETE /changes/:id`·`GET /changes?ids=`·`includeClaimed`·`sync:resolved` 형태는 WIP 구현과 일치 확인 후 [확정] 전환했다(②가 하드 의존).
- **A-16 [초안]**: `definitionLocation` 알고리즘(§6.6.6)·`POST /pair/code` 엔드포인트·`pair` CLI 비TTY 동작·토큰 hex 인코딩 전환은 구현 기본값이며, 변경 시 본 §6 선갱신.

### 9.3 리스크
1. React 19 `_debugStack` 포맷이 마이너·번들러(Vite/Next Turbopack/Webpack)별로 상이 → 멀티 패턴 파서 + 합성 Fixture 케이스 확보(AC-11).
2. 호스트 페이지 위조 `postMessage` → `__CSSPICKER_MSG__` + 세션 `nonce` + `event.source`/`event.origin` 검증(E-18).
3. Windows/WSL 어댑터·`icacls`는 macOS 개발 환경에서 실행 불가 → 2단계는 `execFile` 모의 기반 단위 테스트로 입증하고 실환경 크로스 검증은 ③ 5단계로 위임.
4. 데몬의 dev 서버 번들·맵 HTTP 조회는 대형 번들에서 지연 → URL 캐시 + 2,000ms 타임아웃 + 비동기 처리(NFR-05).
5. §6 [초안] 세부를 ②③이 먼저 소비하면 드리프트 → 변경은 반드시 본 §6 갱신 후 반영(앵커 번호 고정, 신규는 하위 번호).
6. 신규 외부 의존성 버전 업데이트로 빌드 파손 → `pnpm-lock.yaml` 고정 + `THIRD_PARTY_NOTICES.md` 동기화.
7. 영속 토큰은 기동마다 재발급하던 현행보다 유출 시 노출 기간이 길다 → `0600`/`icacls`, 토큰 비출력(코드 교환), `--rotate-token` 회전 경로로 완화.
8. `definitionLocation` 선언 탐색은 HOC·`memo`·`forwardRef`·재-export에서 실패할 수 있다 → 추측 없이 `definition-location-unresolved` + 소비자 `skipped`(E-30), 오반영보다 미반영 우선.
9. 계약 본문(§6)은 2026-12-04 intent 변경(D-22~D-24 포함)을 반영했고 작업 트리 WIP가 대부분을 구현했으나 정합성 게이트 미통과다(§3.2·§3.3 공백: `bin.ts` argv 테스트, rotate 후 이전 토큰 `401` 단언, Extension 출처 release 테스트, `probe.ts:50` 본문 미확인 결함, D-23 수령·검증 미구현, `POST /pair/code` Extension Origin `403` 미구현) → `plan.md` Step 3·5·6·7에서 보정하고 게이트(필수(하드) 2-pass) 통과 후에만 T 체크.
10. **(추정)** `server.ts:164-169` 기존 데몬 생존 확인 경로가 `loadOrCreatePairingToken`을 호출하므로, `pairing-token`이 부재·읽기 실패인 상태에서 기존 데몬이 살아 있으면 새 토큰 파일이 생성·덮어써져(`token.ts` 읽기 실패 → 재생성 폴백) 실행 중 데몬 메모리 토큰과 파일이 어긋나 MCP·`pair` CLI가 `401`을 받을 수 있다 → Step 3에서 확인 경로를 읽기 전용 로드로 바꾸고 회귀 테스트 추가.
11. D-23 검증은 "같은 포트 `/health`가 `csspicker-daemon`을 자칭"하는지만 확인하므로 `/health`를 의도적으로 모방하는 악성 로컬 프로세스는 통과할 수 있다(잔여 리스크) → `127.0.0.1`·`/pair` 경로·`sender.url` 한정, 저장 후 WS 토큰 인증 실패 시 `pairing: 'required'` 전환, 1회 복사 폴백 유지로 완화(추가 강화는 후속 결정 대상).
12. D-24 의존으로 Step 4(T-05)가 `INT-20261204-120552` T-07·T-08에 막히며 T-09(Vertical Slice) 완료도 지연된다 → Step 3·5·6·7 게이트 검증을 먼저 진행하고 §6.6.2는 스파이크 결과로 일괄 보정.

### 9.4 환경
- macOS(zsh), 작업 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`(루트 설정·문서 + `packages/{shared,daemon,mcp-server,extension}` 구현 존재, 작업 트리 미커밋 WIP 58파일 — 베이스라인 `pnpm lint`/`pnpm format:check`/`pnpm typecheck`/`pnpm test`(579건)/`pnpm build` Exit 0; `scripts/`·`examples/`·`e2e/`·`docs/works/` 미존재, 파일 존재·테스트 통과만으로 T 완료 판정 아님), 연동 저장소 `/Users/dev-juhee/dev-Joy/zAgentSet`, `node v22.22.0`, `pnpm 10.26.1`, Chrome Extension Manifest V3(`WXT`, `world: 'MAIN'`), React 16.8~19+ · Vite/Next.js dev, 검증 대상 OS macOS·Windows(네이티브/WSL).

### 9.5 인계 충실성 대조표 (맥락 인벤토리 11범주)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1 원 요구·출처 | §2 Step 1~9 | 통과 |
| ② 문제·영향 | `## 문제`, `## 영향 사용자 및 시스템` | §1 배경 및 문제, §2 범위, §3 | §5 리스크·파급 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-01~FR-15, §8 AC-01~AC-14 | §3 태스크 매핑 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` | §3.1(±0 확인 `경로:라인`), §3.2(구현 인벤토리·미커밋 변경), §3.3(FR↔구현 상태) | §2 Step별 대상 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-01~NFR-08, §6.2·§6.4, §7 | §4 정적 검사, §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-24:` | §9.1(D-01~D-24 요약), §6 본문(D-09·D-10·D-15·D-16·D-17·D-21 변경 + D-22 §6.3·§6.4.4, D-23 §6.4.3·§6.7, D-24 §6.6.2 반영), §9.2 A-13~A-18 | §2 Step 3·4·5·6·7, §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope(`.map()` 특정 행·heartbeat 포함) | §5 리스크·파급 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `D-n` 폐기 대안, `## 제약` 명명·정규화 | §6 E 번호 표기 규칙, §6.2(명명), §6.1.8(코드), §7, §9.1 폐기 대안 | §4 정적 검사, §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:`(WIP 58파일·베이스라인 579건 Exit 0) | §3.1, §3.2 WIP 실측, §5 NFR-07, §9.4 | §2 공통·선행 상태, §4 검증 계획 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`- 없음`), D-21~D-24 확정분 | §9.2 A-01~A-18(초안 A-13·A-16·A-17 명시), §9.3-10·11(추정·잔여 리스크), §10 | §5 리스크·파급 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`(WIP 인정·게이트 통과 후 T 체크·T-05 D-24 보류) | §1 인계 요약·재작성 반영분, §9.5 모의 독해 | §2 선행 상태, §3 태스크 매핑, §6 실행 흐름 | 통과 |

- **원문 보존 확인**: 수치(`579`건, 58파일(수정 46·신규 12), `7_200_000`, `19520`, `19520~19529`, `0600`, `0700`, `7200000`, `600_000`, 60초, `line ± 5`, `2,000ms`, `5_000`, `maxNodes = 250`, `maxDepth = 40`, 40자·5개, 32바이트, `500ms`/`2`/`30000ms`/±20%), 명령·식별자(`pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build`, `pnpm format`/`pnpm format:check`, `csspicker-daemon pair`, `--rotate-token`, `GET /pair?code=<one-time>`, `POST /changes/claim`, `X-CSSPicker-Token`, `service: "csspicker-daemon"`, `lsof`/`Get-NetTCPConnection`/`wslpath`/`icacls`), `경로:라인`(§3.1~§3.3 `zAgent-researcher` 실측값 사용·주요 심볼 ±0 재확인), 버전(`0.1.3`, `node v22.22.0`, `pnpm 10.26.1`, `pnpm@10.26.1`, `>=22.12`, `^6.0.3`, `^1.96.0`, `^0.81.0`, `^5.1.2`, React 16.8~19+, `es2023`) 원문 유지.
- **모의 독해 판정**: 통과 — 새 세션이 본 `spec.md`(§3.2 WIP 실측·§3.3 공백 목록, §6 단일 계약·§6.4.3 D-23 수령 절차·§6.4.4 [확정] 전환분·§6.4.6 프로브 `401` 본문 확인·§6.6.2 D-24 보류, §8 AC 보강분)와 `plan.md`(Step 1~9 — WIP 게이트 검증 + 공백 보정, Step 4 선행 의존)만 읽고 추가 질의 없이 WIP 게이트 검증과 공백 보정을 수행할 수 있으며, ②③ 범위(강제 해제 버튼 UI·페어링 입력 화면 등)는 §2·§6.8로 명확히 배제된다.

## 10. 미해결 질문 (Open questions)
- 없음
