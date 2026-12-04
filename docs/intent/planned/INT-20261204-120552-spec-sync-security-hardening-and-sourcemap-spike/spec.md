# Spec: 통합 Spec 동기화·보안/계약 보완·도구 채택 및 역매핑 스파이크
- Intent: [INT-20261204-120552](intent.md) | Status: planned | 작성일: 2026-12-04
- Intent updated_at: 2026-12-04T12:26:36+09:00

## 1. 개요
- **배경 및 목적**: `CSSPicker` 프로젝트의 기존 통합 intent/spec 3개 문서군(`INT-20261204-014556`, `INT-20261204-014557`, `INT-20261204-014558`) 간 드리프트(`A-11` `debugger` 필수 권한, MCP 4종 소급 누락, §3.1 "미존재" 서술 불일치)와 잔존 보안·프로토콜·계약 리스크를 코어 본구현 착수 전에 일괄 해소한다.
- **확정 전제**: `intent.md`의 미해결 질문 4건(`#4 scope`, `#5+#6 영속 토큰+/pair 1회용 코드`, `#8 rawCss+JSX`, `보완 도구 5종 채택 매트릭스`)은 모두 확정되었으며, 본 명세는 확정 결정을 반영한 **Step 0 문서 동기화·가드레일 구축**과 **Step 1 Vite 19 + Next 15 `_debugStack` 역매핑 스파이크(`#9`)**의 기술 규격 및 완료 기준을 정의한다.
- **원 요구 요약**: 3개 통합 spec(`014556`·`014557`·`014558`)의 최종 통합 보완 목록 `#1~#11`, 보완 도구 5종 채택 매트릭스, Risk-First 실행 순서(Step 0~5) 중 착수 전 단일 게이트(Step 0~1)를 완결한다(출처: 대화 요청).

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
1. **Step 0 문서 동기화 (`#1~#8`, `#10~#11`)**:
   - `INT-20261204-014556`·`014557`·`014558`의 `intent.md`·`spec.md`·`plan.md` 드리프트 해소 및 §3.1 스캐폴딩 현황 현행화.
   - 확정 4건(`scope`, 영속 토큰+`/pair?code=...`+포트 프로브, `rawCss` JSX 변환+프리뷰 `!important`, 보완 도구 5종 채택 매트릭스) 반영.
   - 무논쟁 보안·프로토콜 보완 3종(`SKILL.md` 프롬프트 인젝션 방어, WS `handleProtocols` `'csspicker'` 단독 에코, `POST /changes/claim` 분리) 및 운영/온보딩(`bin`, Windows `icacls`, `https://localhost`, `mcp-servers.json` 경로, README) 정리.
   - `AGENTS.md §4-2`에 따른 `014556/spec.md`(§2·§3.2·§6) 선갱신 및 신규 외부 오픈소스 `THIRD_PARTY_NOTICES.md` 고지.
2. **아키텍처 불변식 가드레일 구축**:
   - `.oxlintrc.json`에 `no-restricted-imports` 규칙 추가(패키지 의존 방향 및 `extension` Node 내장 모듈 import 금지).
   - 경량 `scripts/verify-invariants.mjs` 신규 작성(`process.cwd()` 오용 및 `@csspicker/shared` 계약 스키마 동명 재선언 탐지).
3. **Step 1 역매핑 스파이크 (`#9`)**:
   - 반나절~1일 스파이크로 Vite 19 + Next 15(Webpack `webpack-internal://`, Turbopack `[project]/`, RSC `rsc://React/Server/`)에서 `_debugStack → file:line:column` 역매핑을 실증.
   - 실측 결과로 `014556/spec.md §6.6.2`(경로 정규화) 및 `stacktrace-parser` 채택 여부 최종 확정.

### Out-of-scope
- 코어 본구현(Step 2: `packages/{shared,daemon,mcp-server}` 및 Extension 코어 브리지) — `INT-20261204-014556` 소관.
- 2D/3D 피커·에디터 UI 본구현(Step 3~4: Sidepanel, Inspector, Preview) — `INT-20261204-014557` 소관.
- 전체 Fixture E2E 테스트 및 `zAgentSet` `z_skill_csspicker` 실제 배포(Step 5) — `INT-20261204-014558` 소관.

## 3. 영향 시스템 · 모듈 · 데이터
> 아래 경로와 라인은 `zAgent-researcher`가 실측 확인한 ±0행 기준이다.

### 3.1 현재 루트 및 패키지 스캐폴딩 현황
- **루트 존재 파일**: `package.json`(25행), `pnpm-workspace.yaml`(3행: `packages/*`, `apps/*`), `.oxlintrc.json`(17행), `.oxfmtrc.json`(3행, `{"singleQuote": true}`), `tsconfig.base.json`(13행), `THIRD_PARTY_NOTICES.md`(33행), `AGENTS.md`(35행), `pnpm-lock.yaml`.
- **루트 미존재 디렉터리**: `scripts/`, `examples/`, `e2e/`.
- **`package.json:10-24`**:
  - `scripts`: `lint`:11 `oxlint`, `format`:12 `oxfmt packages`, `format:check`:13 `oxfmt --check packages`, `typecheck`:14 `pnpm -r typecheck`, `test`:15 `pnpm -r test`, `build`:16 `pnpm -r build`.
  - `devDependencies`: `@types/node`:19 `^22.20.7`, `oxfmt`:20 `^0.81.0`, `oxlint`:21 `^1.96.0`, `typescript`:22 `^6.0.3`, `vitest`:23 `^5.1.2`.
- **`.oxlintrc.json`**: `:3` `"plugins": ["react", "typescript", "oxc"]`, `:4-7` rules(`react/rules-of-hooks`:5, `react/only-export-components`:6), `:8-16` ignorePatterns.
- **`AGENTS.md`**: `:5-15` §1 검증 명령 표(`lint`:9, `format`:10, `typecheck`:11, `test`:12, `build`:13), `:17-19` §2 인코딩·LF, `:21-25` §3 작업 원칙(`THIRD_PARTY_NOTICES.md`:24, Spec/Plan Gate:25), `:29` §4-1 패키지 의존 방향(`shared` ← `daemon`·`mcp-server`·`extension`, `extension` Node 모듈 금지), `:30` §4-2 공유 계약 선갱신(`014556/spec.md §6`), `:31` §4-3 TS 문법 제약(`erasableSyntaxOnly`, `verbatimModuleSyntax`, `NodeNext`), `:34` §4-6 보안 불변 규칙, `:35` §4-7 검증 범위.
- **`packages/` 현황**:
  - `packages/shared/`: `src/{constants.ts,index.ts,normalize/,queue/,schemas/,testing/}`
  - `packages/daemon/`: `src/{bin.ts,index.ts,server.ts,config.ts,security.ts,token.ts,runtime-file.ts,port-allocator.ts,pair-page.ts,change-store.ts,ws-hub.ts,anchor/,http/,isolation/,path/,pipeline/,root/,routes/,sourcemap/}`
  - `packages/mcp-server/`: `src/{index.ts,server.ts,tools.ts,daemon-client.ts,runtime-discovery.ts,errors.ts}`
  - `packages/extension/`: `wxt.config.ts`, `scripts/verify-manifest.mjs`, `entrypoints/{background.ts,sidepanel/}`, `lib/{background/,bridge/,daemon-client/,fiber/,fingerprint/,pick/,selector/,style/}` (`content.ts`·`main-world.content.ts` 미존재)

### 3.2 기존 3개 Intent 문서군 수정 대상 앵커
1. **`docs/intent/planned/INT-20261204-014556-core-contract-bridge-daemon/`**:
   - `intent.md:4`(`status: planned`), `:8`(`updated_at: 2026-12-04T01:50:51+09:00`), `:23`·`:59`·`:88`(MCP 3종만 기재), `:62`(D-18 `optional_permissions: ['debugger']`).
   - `spec.md:16-23`(§2 도구 스택), `:32-33`(§3.1 미존재 서술), `:45-53`(§3.2 신규 구축 대상), `:296-304`(§6.1.9 판정 입력 규칙), `:344-349`(§6.4.3 포트·토큰 기동 재발급·`/pair` 무인증), `:350-366`(§6.4.4 HTTP 엔드포인트 `GET /changes/pending` `claim=true` `:356`), `:367-374`(§6.4.5 WS 서브프로토콜 `:368`), `:375-377`(§6.4.6 Extension 연결·포트), `:384`(§6.5-5 데몬 실행 명령), `:398-399`(§6.6.2 경로 정규화), `:416-421`(§6.7 Extension 코어 `A-11` `:417`), `:495-506`(§9.2 `A-06~A-11`).
2. **`docs/intent/planned/INT-20261204-014557-extension-picker-editor-ui/`**:
   - `intent.md:37`(제약 `optional_permissions: ['debugger']` + `chrome.permissions.request`), `:46`(D-04), `:74`(T-06).
   - `spec.md:36-37`(§3.1 미존재 서술), `:64`(FR-04 `rawCss`), `:69`(FR-09 `chrome.permissions.request`), `:83`(NFR-05), `:91-106`(§6.1 `:106` `optional_permissions: ['debugger']`), `:129-134`(§6.3 `:131` 프리뷰 `<rawCss 선언>`), `:201`(AC-06 `chrome.permissions.request`).
   - `plan.md:9`·`:35-36`·`:72`·`:80`(`optional_permissions`/`chrome.permissions.request`).
3. **`docs/intent/planned/INT-20261204-014558-fixture-e2e-and-csspicker-skill/`**:
   - `spec.md:30-31`(§3.1 미존재 서술), `:122-196`(§6.3 SKILL.md 정책), `:148-156`(§6.3.4 `scope`별 반영 `:149`, `rawCss` JSX 스킵 `:155`), `:198-210`(§6.4 `mcp-servers.json` 경로 전제 `:209`).

## 4. 기능 요구사항 (FR-n)
- **FR-01 (`#1` `A-11` `debugger` 필수 권한 드리프트 제거)**:
  - `014557`의 `intent.md:37,46,74`, `spec.md:69,83,91-106,201`, `plan.md:9,35-36,72,80`에서 `optional_permissions: ['debugger']` 및 `chrome.permissions.request` 잔존 서술을 제거하고, `014556/spec.md:417`(`A-11` `permissions: ['debugger']` 필수 권한)으로 통일한다.
  - `014556/intent.md:62`(D-18)도 `A-11` 필수 권한 결정으로 소급 정합화한다.
- **FR-02 (`#2` `014556` `intent.md` 소급 동기화)**:
  - `014556/intent.md:23,59,88`의 MCP 도구 3종 기재를 4종으로 갱신하고, `014556/spec.md:495-506`(`A-06~A-11`)의 확정 사항을 `014556/intent.md`에 반영한다.
- **FR-03 (`#3` 3개 문서군 §3.1 스캐폴딩 현황 현행화)**:
  - `014556/spec.md:32-33`, `014557/spec.md:36-37`, `014558/spec.md:30-31`의 루트·패키지 "미존재" 서술을 §3.1 실측 현황(루트 설정·`packages/{shared,daemon,mcp-server,extension}` 존재, `scripts/`·`examples/`·`e2e/`·`content.ts`·`main-world.content.ts` 미존재)으로 갱신한다.
- **FR-04 (`#4` `scope`별 수정 위치 정책 확정 반영)**:
  - `014558/spec.md:148-156`(§6.3.4 `:149`) 및 `014556/spec.md:296-304`(§6.1.9)에 확정된 `scope` 매핑(`instance`=JSX 호출부, `component`=컴포넌트 정의 파일, `slot`=`slotSelector` 내부 대상)을 명시적으로 통일한다.
- **FR-05 (`#5+#6` 영속 토큰·`/pair` 1회용 코드 보호·Extension 포트 프로브)**:
  - `014556/spec.md:344-349`(§6.4.3)·`:375-377`(§6.4.6)을 갱신하여 ① `~/.csspicker/pairing-token`(`0600`) 영속 토큰 ② `--rotate-token` 재발급 플래그 ③ 데몬 기동 시 TTY에 1회 출력되는 60초 유효 1회용 코드 기반 `GET /pair?code=<one-time>` 교환 ④ 영속 토큰 전제의 Extension `19520~19529` `/health` 포트 프로브를 명세한다.
- **FR-06 (`#7` 무논쟁 보안·프로토콜 보완 3종 및 `#10~#11` 운영/온보딩 정리)**:
  - `014558/spec.md:122-196`(§6.3 `SKILL.md` 정책)에 `PendingChange` 문자열(`note`·`rawCss`·`textSnippet`)은 순수 데이터로만 취급하고 에이전트 지시·명령으로 해석하지 않는 프롬프트 인젝션 방어 규칙을 추가한다.
  - `014556/spec.md:367-374`(§6.4.5 `:368`)에 WS 서버 `handleProtocols`가 토큰 프로토콜 문자열을 반사하지 않고 `'csspicker'`만 단독 에코하도록 명시한다.
  - `014556/spec.md:350-366`(§6.4.4 `:356`)에서 `GET /changes/pending`의 `claim=true` 부작용을 제거하고 `POST /changes/claim`으로 분리한다.
  - `014556/spec.md:384`(§6.5-5) 및 `014558/spec.md:198-210`(§6.4 `:209`)에 `bin` 실행 명령, Windows `icacls` 소유자 전용 ACL, `https://localhost` 매칭 범위, `mcp-servers.json` 경로 전제, README 온보딩 안내를 보완한다.
- **FR-07 (`#8` `rawCss` + JSX 전략 변환 및 프리뷰 `!important` 규약)**:
  - `014558/spec.md:148-156`(§6.3.4 `:155`) 및 `014557/spec.md:64,129-134`(FR-04·§6.3 `:131`)에 `rawCss` + JSX 전략(`mui-sx-or-slotprops`·`jsx-classname`) 시 MUI `sx` camelCase 및 Tailwind arbitrary(`[prop:val]`) 변환을 허용하고 변환 불가 구문만 `skipped` 처리하며, 브라우저 프리뷰 주입 시 `!important` 적용 규칙을 일관되게 명시한다.
- **FR-08 (보완 도구 5종 채택 매트릭스 선갱신 및 라이선스 고지)**:
  - `AGENTS.md §4-2`에 따라 `014556/spec.md:16-23`(§2 도구 스택)·`:45-53`(§3.2)에 보완 도구 5종 채택 매트릭스(`hono`+`@hono/node-server`+`ws` 채택, `css-tree` 번들 상한 조건부 채택, `@modelcontextprotocol/inspector` dev 전용 `npx`, `oxlint`+`scripts/verify-invariants.mjs` 하이브리드, `stacktrace-parser` 스파이크 후 결정)를 선갱신한다.
  - 신규 채택 외부 오픈소스(의존성 추가 대상, dev 전용 `npx` 제외)의 라이선스 고지를 루트 `THIRD_PARTY_NOTICES.md`에 반영한다.
- **FR-09 (아키텍처 불변식 가드레일 구축)**:
  - `.oxlintrc.json:4-7`에 `no-restricted-imports` 규칙을 구성하여 ① `packages/shared`의 `zod` 외 런타임 외부·타 패키지 import 금지 ② `packages/extension`의 Node 내장 모듈(`node:*` 및 주요 내장 모듈) import 금지 ③ 역방향 패키지 의존 금지를 강제한다.
  - `scripts/verify-invariants.mjs`를 작성하여 ① 허용 목록 외 `process.cwd()` 호출 탐지 ② `packages/shared` 외 패키지에서 계약 스키마 동명 재선언 탐지를 수행하고, 위반 시 `파일:라인`과 함께 비정상 종료(Exit 1)한다.
- **FR-10 (`#9` Vite 19 + Next 15 `_debugStack` 역매핑 스파이크 및 계약 확정)**:
  - Vite 19 및 Next 15(Webpack `webpack-internal://`, Turbopack `[project]/`, RSC `rsc://React/Server/`) 환경에서 React `_debugStack` 프레임 문자열을 수집하고 소스맵 역매핑(`_debugStack → file:line:column`)을 실증한다.
  - 실측 결과(성공률·경로 정규화 패턴·한계)를 근거로 `014556/spec.md:398-399`(§6.6.2 경로 정규화)를 확정하고 `stacktrace-parser` 채택 여부를 최종 결정한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (보안 불변식)**: `AGENTS.md:34`(§4-6) 준수 — 페어링 토큰은 로그·stdout·커밋에 절대 노출 금지(대화형 TTY 1회 출력만 허용), `~/.csspicker/pairing-token`·`~/.csspicker/runtime.json`은 `0600`(Windows는 `icacls` 소유자 전용 ACL), 데몬은 `127.0.0.1`에만 바인딩한다. `/pair`는 60초 1회용 코드 없이는 토큰을 반환하지 않으며, WS `handleProtocols`는 `'csspicker'`만 에코한다.
- **NFR-02 (선갱신·라이선스 고지 순서)**: `AGENTS.md:24,30`(§3·§4-2) 준수 — 공유 계약·도구 스택은 `014556/spec.md`를 먼저 갱신한 뒤 코드/의존성에 반영하고, 신규 외부 오픈소스는 `THIRD_PARTY_NOTICES.md`에 기록한다(`@modelcontextprotocol/inspector`는 dev 전용 `npx`로 의존성·고지 불요).
- **NFR-03 (번들 크기 조건부 상한)**: `css-tree` 채택 시 `packages/extension` content script 번들 증분을 실측 확인하며, 상한(content script 번들 크기 과대 판정 기준: gzip 후 50KB 또는 프로젝트 번들 예산 초과) 초과 시 경량 선언 파서로 폴백한다.
- **NFR-04 (파일 인코딩·줄바꿈·문법 제약)**: `AGENTS.md:17-19,31` 준수 — 모든 텍스트 파일은 UTF-8(No BOM)·순수 LF(CR 0건)·파일 끝 개행·2-space 들여쓰기를 유지하며, TS 파일은 `erasableSyntaxOnly`·`verbatimModuleSyntax`·Node 대상 `.js` 확장자(`NodeNext`)를 준수한다.
- **NFR-05 (문서 정합성 및 스테일 동기화)**: 기존 3개 문서군(`014556`·`014557`·`014558`) 수정 시 `intent.md` 요구 내용 변경분은 `updated_at`을 갱신하고 해당 `spec.md`·`plan.md` 헤더 `Intent updated_at`을 완전 일치시킨다. intent 관련 문서의 `.bak` 사본 생성을 금지하며, 수정 완료 후 `docs/intent/INDEX.md` 정합성을 유지한다.
- **NFR-06 (실행 환경 호환)**: macOS(`zsh`), `/Users/dev-juhee/dev-Joy/CSSPicker`, `pnpm` workspace + TypeScript `^6.0.3`, `oxlint` `^1.96.0`, `oxfmt` `^0.81.0`, `vitest` `^5.1.2`, Vite 19 · Next 15(Webpack·Turbopack·RSC) 환경에서 재현 가능해야 한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 `[확정]` HTTP `POST /changes/claim` 분리 (`014556/spec.md §6.4.4`)
- `GET /changes/pending`: 순수 읽기 전용 조회(상태 전이 부작용 제거, 기존 `claim=true` 쿼리 파라미터 폐기).
- `POST /changes/claim`:
  - Request Body (JSON): `{ "ids"?: string[], "limit"?: number, "consumerId"?: string }`
  - Response `200 OK` (JSON): `{ "claimed": PendingChange[], "claimedAt": string }`
  - 인증: `Authorization: Bearer <pairing-token>` 필수.

### 6.2 `[확정]` 영속 토큰 · `--rotate-token` · `GET /pair?code=<one-time>` (`014556/spec.md §6.4.3`)
- 영속 토큰 파일: `~/.csspicker/pairing-token` (권한 `0600`; Windows는 `icacls`로 현재 사용자 외 상속·접근 제거).
- 최초 기동 시 토큰이 없으면 CSPRNG 32바이트 hex 생성 후 저장, 재기동 시 기존 토큰 재사용.
- `--rotate-token` 플래그 전달 시 새 토큰 생성·덮어쓰기 후 기존 세션 무효화.
- 1회용 페어링 코드: 데몬 기동 시 CSPRNG 1회용 코드 생성(TTL 60초, 1회 소비 시 즉시 무효화) 후 대화형 TTY에만 `http://127.0.0.1:<port>/pair?code=<one-time>` 1회 출력(로그·파일 기록 금지).
- `GET /pair?code=<one-time>`:
  - 유효 코드: `200 OK`로 페어링 페이지/토큰 전달(Extension 자동 수령 또는 1회 복사) 후 해당 코드 즉시 폐기.
  - 누락·만료·이미 사용된 코드: `401 Unauthorized` 또는 `403 Forbidden` 반환(토큰 절대 미노출).

### 6.3 `[확정]` Extension 포트 프로브 (`014556/spec.md §6.4.6`)
- 전제: 영속 토큰이 Extension 스토리지에 저장된 상태에서 데몬 포트가 `19520~19529` 중 동적 할당될 수 있음.
- 프로브 절차: 마지막 성공 포트 우선 확인 → 실패 시 `19520`부터 `19529`까지 `GET http://127.0.0.1:<port>/health` 호출 → 응답에 `service: "csspicker-daemon"` 확인 시 해당 포트로 WS 연결 및 토큰 인증 수행.

### 6.4 `[확정]` WS 서브프로토콜 핸드셰이크 (`014556/spec.md §6.4.5`)
- 클라이언트 요청 헤더 예: `Sec-WebSocket-Protocol: csspicker, csspicker-token.<token>`
- 서버 `ws` `handleProtocols(protocols)`:
  - `protocols.has('csspicker')`이면 `'csspicker'`만 반환(단독 에코).
  - 토큰이 담긴 서브프로토콜 문자열(`csspicker-token.*`)은 검증에만 사용하고 응답 `Sec-WebSocket-Protocol` 헤더에 절대 에코하지 않는다.
  - `'csspicker'` 미포함 또는 토큰 검증 실패 시 `false` 반환으로 핸드셰이크 거부.

### 6.5 `[확정]` `scope`별 수정 위치 매핑 (`014558/spec.md §6.3.4` · `014556/spec.md §6.1.9`)
| `scope` 값 | 수정 대상 위치 | 적용 원칙 |
| :--- | :--- | :--- |
| `instance` | JSX 호출부 (사용처) | 해당 인스턴스 호출 위치의 props(`className`, `sx`, `style` 등)만 수정 |
| `component` | 컴포넌트 정의 파일 | 컴포넌트 정의 내부 스타일 선언을 수정해 전역/공통 반영 |
| `slot` | `slotSelector` 내부 대상 | 컴포넌트 내부 특정 슬롯(`slotProps`, 하위 선택자)에 한정 반영 |

### 6.6 `[확정]` `rawCss` + JSX 전략 변환 및 프리뷰 `!important` (`014558/spec.md §6.3.4` · `014557/spec.md §6.3`)
- **`mui-sx-or-slotprops`**: 일반 CSS 선언(`kebab-case: value`)을 MUI `sx` camelCase 키-값으로 변환 허용(예: `border-radius: 8px` → `borderRadius: '8px'`).
- **`jsx-classname` (Tailwind)**: 일반 CSS 선언을 Tailwind 유틸리티 또는 arbitrary property(`[prop:val]`)로 변환 허용.
- **변환 불가 구문**: 중첩 선택자, 의사 클래스/요소(`:hover`, `::before`), `@media`/`@keyframes` 등 인라인 JSX 매핑 불가 구문만 `skipped`로 분류하고 사유를 기록한다.
- **브라우저 프리뷰**: Extension 프리뷰 스타일 주입 시 기존 페이지 우선순위에 밀리지 않도록 선언 단위 `!important` 적용 규칙을 `014557/spec.md §6.3`에 명시한다.

### 6.7 `[초안 → Step 1 스파이크 후 확정]` `_debugStack` 역매핑 스파이크 입출력 (`#9`)
- **검증 대상 4매트릭스**:
  1. Vite 19 (ESM + Vite dev sourcemap)
  2. Next 15 — Webpack (`webpack-internal:///...`)
  3. Next 15 — Turbopack (`[project]/...`)
  4. Next 15 — RSC (`rsc://React/Server/...`)
- **입력**: React 19 요소의 `_debugStack` 원시 스택 문자열 및 해당 번들러 소스맵.
- **출력**: 정규화된 프로젝트 상대 경로 `file:line:column` + 원본 매핑 성공 여부(`mapped` / `fallback` / `unmapped`).
- **확정 기준**: 4매트릭스별 파싱·정규화 정규식/알고리즘 및 `stacktrace-parser` 도입 대비 자체 경량 파서 트레이드오프를 비교해 `014556/spec.md §6.6.2`에 확정 기재한다.

### 6.8 `[초안]` `scripts/verify-invariants.mjs` 검사 규칙
- **Rule 1 (`no-process-cwd`)**: `packages/{shared,daemon,mcp-server,extension}/src/**`에서 명시적 allowlist(CLI 진입점 `bin.ts` 등) 외 `process.cwd()` 직접 호출 검출 시 위반 보고.
- **Rule 2 (`no-duplicate-shared-schema`)**: `packages/{daemon,mcp-server,extension}/src/**`에서 `@csspicker/shared`가 export하는 계약 스키마/타입명(`PendingChangeSchema` 등)을 동명으로 재선언(`const ...Schema = z.object`, `type PendingChange =` 등) 시 위반 보고.
- **종료 코드**: 위반 0건 → `Exit 0`, 위반 1건 이상 → `파일:라인 [규칙명] 상세` 출력 후 `Exit 1`.

## 7. 예외 · 엣지 케이스
- **E-01 (`/pair` 1회용 코드 만료·재사용)**: 60초 TTL 초과 또는 이미 사용된 코드로 `/pair?code=...` 재요청 시 `401`/`403` 거부하고 토큰을 반환하지 않으며, TTY에서 데몬 재기동 또는 `--rotate-token`을 안내한다.
- **E-02 (Extension 포트 프로브 전체 실패)**: `19520~19529` 전 포트 `/health` 응답 실패 시 연결 끊김 상태를 UI에 표시하고 지수 백오프로 재시도한다(무한 고속 폴링 금지).
- **E-03 (`css-tree` 번들 크기 상한 초과)**: 실측 결과 content script 번들 상한 초과 시 `css-tree` 채택을 철회하고 경량 CSS 선언 파서로 폴백하며, `014556/spec.md §2`와 `THIRD_PARTY_NOTICES.md`에서 즉시 동기화 제거한다.
- **E-04 (`rawCss` 혼합 입력 — 변환 가능 + 불가 혼재)**: 단일 `rawCss` 블록에 변환 가능한 선언과 변환 불가 구문(`@media` 등)이 섞여 있을 때 전체를 버리지 않고 변환 가능 선언은 반영, 불가 구문만 `skipped` + 사유로 분리 보고한다.
- **E-05 (Next 15 `rsc://React/Server/` 역매핑 불가)**: 서버 컴포넌트 스택에 소스맵이 없거나 가상 URI가 로컬 파일과 1:1 매칭되지 않으면 예외를 삼키지 않고 `unmapped` 상태를 반환해 안전 강등하며, 스파이크 리포트에 제약과 폴백 전략을 기록한다.
- **E-06 (Windows `icacls` 권한 적용 실패)**: 권한 상속 제거 또는 소유자 ACL 설정이 실패할 경우 토큰 값을 로그에 남기지 않고 경고 + 수동 `icacls` 명령을 출력하며, 무방비 권한 상태의 조용한 성공을 금지한다.
- **E-07 (`https://localhost` 자체서명 인증서)**: `https://localhost:*` 페이지에서 `http://127.0.0.1:<port>` 루프백 통신 시 브라우저 혼합 콘텐츠 예외(W3C Secure Contexts 루프백 허용) 및 Extension `host_permissions` 매칭 범위를 문서에 명시한다.
- **E-08 (`verify-invariants.mjs` 정당한 예외)**: `packages/daemon/src/bin.ts`처럼 CLI 기본 경로 해석에 `process.cwd()`가 필수인 진입점은 스크립트 내부 명시적 allowlist로만 허용하며, `packages/extension`의 Node 내장 모듈 import는 예외를 두지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-01 (FR-01)**: `014557` 문서군(`intent.md`, `spec.md`, `plan.md`) 및 `014556/intent.md` 전역 검색 시 `optional_permissions`·`chrome.permissions.request` 잔존 0건이며 `debugger` 필수 권한(`A-11`)으로 일치한다.
- **AC-02 (FR-02)**: `014556/intent.md`에 MCP 4종과 `A-06~A-11` 결정 내역이 반영되어 `014556/spec.md`와 불일치가 없다.
- **AC-03 (FR-03)**: `014556/spec.md`, `014557/spec.md`, `014558/spec.md`의 §3.1이 §3.1 실측 스캐폴딩 현황과 일치하며 구 "미존재" 오류 서술이 0건이다.
- **AC-04 (FR-04)**: `014558/spec.md §6.3.4`와 `014556/spec.md §6.1.9`에 `instance`·`component`·`slot` 3종 수정 위치가 §6.5 표와 100% 일치한다.
- **AC-05 (FR-05)**: `014556/spec.md §6.4.3`·`§6.4.6`에 `~/.csspicker/pairing-token`(`0600`), `--rotate-token`, 60초 1회용 코드 `/pair?code=...`, `19520~19529` `/health` 프로브가 모두 명세된다.
- **AC-06 (FR-06)**: `014558/spec.md §6.3`에 `PendingChange` 순수 데이터 취급 방어 규칙이, `014556/spec.md §6.4.5`에 WS `'csspicker'` 단독 에코가, `014556/spec.md §6.4.4`에 `POST /changes/claim` 분리가, `014556/spec.md §6.5-5`·`014558/spec.md §6.4`에 운영/온보딩(`bin`, `icacls`, `https://localhost`, `mcp-servers.json`)이 모두 기재된다.
- **AC-07 (FR-07)**: `014558/spec.md §6.3.4`에 MUI `sx` camelCase·Tailwind `[prop:val]` 변환 허용 및 변환 불가 구문 `skipped` 규칙이, `014557/spec.md §6.3`에 프리뷰 `!important` 규약이 반영된다.
- **AC-08 (FR-08)**: `014556/spec.md §2`·`§3.2`에 보완 도구 5종 채택 매트릭스가 선갱신되고, 신규 채택 외부 오픈소스 고지가 `THIRD_PARTY_NOTICES.md`에 기록된다.
- **AC-09 (FR-09)**: `pnpm lint` 실행 시 `.oxlintrc.json` `no-restricted-imports`가 정상 동작(Exit 0)하고, `node scripts/verify-invariants.mjs`가 현재 코드베이스에서 Exit 0 및 의도적 위반 주입 테스트에서 Exit 1 + `파일:라인`을 반환한다.
- **AC-10 (FR-10)**: Vite 19 + Next 15(Webpack·Turbopack·RSC) 역매핑 스파이크 실측 결과(성공/한계/정규화 규칙)가 문서화되고, `014556/spec.md §6.6.2`와 `stacktrace-parser` 채택 여부가 최종 확정된다.

## 9. 가정과 리스크
### 9.1 확정 결정 (`D-01~D-04`) 및 폐기 대안
- **D-01**: 분해 — 그룹 1/1(Step 0 문서 동기화·보안/계약 보완·도구 채택 + Step 1 역매핑 스파이크) 묶음 (근거: ④ 의존 — Step 0 도구/계약 결정이 Step 1 스파이크 기준이 되고 Step 1 결과가 `014556/spec.md §6.6.2`·`stacktrace-parser` 채택을 확정해 코어 착수 전 단일 게이트 형성 / 폐기 대안: 문서 동기화와 역매핑 스파이크를 별도 intent로 분리).
- **D-02**: 무논쟁 보안·프로토콜 보완 3종(`SKILL.md` 순수 데이터 취급, WS `handleProtocols` `'csspicker'` 단독 에코, `POST /changes/claim` 분리 + Windows `icacls` + `https://localhost`)을 Step 0에 일괄 반영 (폐기 대안: 구현 단계로 미루거나 현행 유지).
- **D-03**: 코어 본격 구현(Step 2) 전에 Vite 19 + Next 15(`webpack-internal://`·Turbopack `[project]/`·`rsc://React/Server/`) `_debugStack` 역매핑 스파이크(반나절~1일, `#9`)를 선행 실증 (폐기 대안: 스파이크 없이 가정 기반으로 데몬 구현 착수).
- **D-04**: 아키텍처 불변식 검사는 `oxlint`(`no-restricted-imports`) + 경량 `scripts/verify-invariants.mjs` 하이브리드로 구성하고, `@modelcontextprotocol/inspector`는 dev 전용 `npx`(의존성·고지 불요)로 사용 (폐기 대안: 모든 규칙을 수동 리뷰 또는 무거운 별도 도구로만 검사).

### 9.2 주요 리스크
- **R-01 (문서 간 `updated_at` 스테일 연쇄)**: 기존 3개 문서군(`014556`·`014557`·`014558`)의 `intent.md`를 수정하면 각 문서군의 `spec.md`·`plan.md` `Intent updated_at`도 동시에 동기화해야 Spec/Plan Gate 무결성 #13을 위반하지 않는다.
- **R-02 (Next 15 Turbopack/RSC 스택 포맷 변동성)**: Next 15 패치 버전에 따라 `webpack-internal://`, `[project]/`, `rsc://React/Server/` 포맷이 달라질 수 있으므로 스파이크 시 실제 설치 버전과 원시 스택 샘플을 함께 기록한다.
- **R-03 (`css-tree` 번들 비대화)**: `css-tree`가 content script 번들 크기를 과도하게 증가시키면 즉시 경량 파서 폴백으로 전환해야 하므로, 도구 확정 전 실제 번들 크기를 측정한다.

### 9.3 11범주 인계 충실성 대조표
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (`intent.md:34`) | §1 (`원 요구 요약`) | §2 (Step 1~6) | 통과 |
| ② 문제·영향 | `## 문제` (`intent.md:13-15`) | §1·§2 (`배경·범위`) | §5 (리스크·파급) | 통과 |
| ③ 제안 결과 | `## 제안 결과` (`intent.md:17-19`) | §4 (`FR-01~FR-10`)·§8 (`AC-01~AC-10`) | §3 (태스크 매핑) | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` (`intent.md:21-25`) + `- 참조:` (`intent.md:39-42`) | §3 (`3.1~3.2` ±0행 전수 인용) | §2 (Step별 대상 파일) | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`intent.md:27-31`) | §5 (`NFR-01~NFR-06`)·§7 (`E-01~E-08`) | §5 (제약·파급) | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-04:` (`intent.md:35-38`) | §9 (`9.1 확정 결정 및 폐기 대안`) | §5 (결정 기반 리스크) | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (`intent.md:43`) | §2 (`Out-of-scope`) | §5 (범위 경계) | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01~D-04` 폐기 대안 + 확정 4건 (`intent.md:48-51`) | §6 (`6.1~6.8`)·§7 (`E-01~E-08`) | §5 (폴백·대안) | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (`intent.md:44`) | §5 (`NFR-06`)·§9 (`9.2`) | §2·§4 (검증 명령·환경) | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문` (`intent.md:47-51`, 4건 `[x]` 확정) · `## 제약` | §9 (`9.2`)·§10 (`- 없음`) | §5 (스파이크·번들 가정) | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (`intent.md:45`) | §1·§9 (모의 독해 판정) | §3·§6 (실행 흐름) | 통과 |

- **원문 보존 확인**: `intent.md`와 `zAgent-researcher`의 수치(`19520~19529`, `0600`, `60초`, `#1~#11`, `Step 0~5`), 명령(`pnpm lint`, `pnpm typecheck`, `pnpm test`, `--rotate-token`, `POST /changes/claim`, `GET /pair?code=<one-time>`, `icacls`, `npx`), `경로:라인`(§3 전 항목 ±0행), 버전(`Vite 19`, `Next 15`, `oxlint ^1.96.0`, `oxfmt ^0.81.0`, `typescript ^6.0.3`, `vitest ^5.1.2`, `@types/node ^22.20.7`) 원문 토큰 100% 보존 확인.
- **새 세션 모의 독해 판정**: 통과 — 새 세션이 본 `spec.md`와 `plan.md`만 읽고도 3개 기존 문서군 수정 앵커(±0행), 확정 4건 계약, 가드레일 규칙, Vite 19 + Next 15 스파이크 실행 및 검증 명령을 추가 질문 없이 즉시 수행 가능하다.

## 10. 미해결 질문 (Open questions)
- 없음
