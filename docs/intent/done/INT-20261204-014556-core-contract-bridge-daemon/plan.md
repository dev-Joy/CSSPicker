# Plan: CSSPicker 코어 — 모노레포·공유 계약 SSOT·Local Bridge 데몬·Source Map·MCP 프록시
- Intent: [INT-20261204-014556](intent.md) | Tier: 3 | 작성일: 2026-12-04
- Intent updated_at: 2026-12-05T01:05:29+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거:
  1. `pnpm` 모노레포 4개 패키지(`shared`·`daemon`·`mcp-server`·`extension`) 전역 구축·보정(전체 빌드·정적 분석·테스트 대상).
  2. 보안·인증 경계 변경: `127.0.0.1` 바인딩, `Host`/`Origin` + `X-CSSPicker-Token` 이중 검증, 영속 토큰 `~/.csspicker/pairing-token`(`0600`, Windows `icacls`)·`--rotate-token`·60초 1회용 코드 `GET /pair?code=<one-time>`·`csspicker-daemon pair`, `runtime.json` 토큰 제거, ISOLATED `nonce` 브리지, OS 프로세스 조회(`execFile` `shell: false`).
  3. 공개 공유 계약 변경: `packages/shared` 단일 스키마 버전(spec §6 — `RuntimeFileSchema`·`HealthResponseSchema`·`ClaimRequest/Response`·`ComponentNode.definitionLocation`·`CLAIM_TIMEOUT_MS_DEFAULT`)을 ② `INT-20261204-014557`·③ `INT-20261204-014558`이 참조(계약 파급), HTTP 계약 변경(`POST /changes/claim` 신설·`GET /changes/pending` 읽기 전용화 — 브레이킹).
  4. 크로스 플랫폼(macOS + Windows 네이티브·WSL 필수, Linux 최소) 경로 로직과 Chrome MV3 Extension(F-E) 빌드 포함.
- 하드 게이트 후보 경로: 본 저장소는 `[배포·계약 자산 경로]`(zAgentSet 기준)에 해당하지 않으나, `packages/shared`는 공개 계약 자산으로 취급한다(§4 ② 근거).

## 2. 실행 순서 (Steps)
> 공통 검증 명령(저장소 루트, `AGENTS.md:9-13`): `pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm build`(`pnpm format`/`pnpm format:check`는 포맷 전용). 단일 패키지 수정 중간 검증은 `pnpm --filter <pkg> test`, `packages/shared` 수정은 전체 `pnpm test`·`pnpm typecheck`(`AGENTS.md:35`). 공통 롤백: 각 Step은 독립 커밋 단위로 수행하고 실패 시 `git restore`/`git clean`으로 직전 Step 상태 복귀(intent 문서 무변경). 환경: macOS(zsh), `node v22.22.0`, `pnpm 10.26.1`.
> **선행 상태(2026-12-04 실측 — git `704eed6` + 작업 트리 미커밋 WIP 58파일(수정 46·신규 12), 사용자가 ① 구현 진행분으로 인정)**: 베이스라인 `pnpm lint`/`pnpm format:check`/`pnpm typecheck`/`pnpm test`(579건)/`pnpm build` 모두 Exit 0, 정적 불변식 `rg` 전부 0건이나 정합성 게이트는 미통과다. Step 2·3·5·6은 WIP 구현됨, Step 7·8·9는 부분, Step 4는 변경 없음(`spec.md §3.2` WIP 실측). 각 Step은 **WIP 게이트 검증 + `spec.md §3.3`·`§9.3` 공백 보정**으로 수행하고, Step별 정합성 게이트(필수(하드) 2-pass) 통과 후에만 intent 해당 T를 체크한다(파일 존재·테스트 통과만으로 완료 판정 금지). 계약 변경은 `AGENTS.md:30`에 따라 spec §6(본 재작성으로 선갱신 완료) → `packages/shared` → 소비 패키지 순서로 반영한다.

- **Step 1 — 모노레포 확인·보정 (T-02)** — 이번 재작성(D-22~D-24)으로 **변경 없음**, WIP 베이스라인(5개 명령 Exit 0) 재확인만 수행.
  - 대상: 루트 `pnpm-workspace.yaml:2-3`(`packages/*`, `apps/*`; `examples/*` 제외), `package.json:10-24`(스크립트·devDependencies `oxlint`·`oxfmt`·`typescript`·`vitest`), `packages/*/tsconfig.json` ← `tsconfig.base.json` 확장, `THIRD_PARTY_NOTICES.md:9-14,20-33`, 데몬 deps에 Hono 0건(`packages/daemon/package.json:25-30`).
  - 검증: `pnpm install` 성공, 4개 명령 + `pnpm format:check` Exit 0, `.oxlintrc.json:8-16` ignorePatterns 유지, BOM/CR 0건.
  - 롤백: 보정한 루트 설정 파일 `git restore`.
- **Step 2 — 공유 계약 SSOT 보정 (T-03)**
  - 대상: `packages/shared/src/schemas/`(spec §6.1.1~§6.1.10): `runtime-file.ts:4-8` → `{ pid, port, version }`(토큰 필드 제거), `http.ts:16-21` `HealthResponseSchema`에 `service: 'csspicker-daemon'`, `ClaimRequestSchema`/`ClaimResponseSchema` 신설, `react-target.ts:5-9` `ComponentNodeSchema.definitionLocation` 추가, `GET /changes/pending` 쿼리 스키마에서 `claim` 제거; `constants.ts:12` `CLAIM_TIMEOUT_MS_DEFAULT` → `7200000`, **[초안]** `PAIRING_TOKEN_FILE_NAME`·`PAIR_CODE_TTL_MS` 추가; `src/normalize/`(spec §6.2), `src/queue/transitions.ts:8-14`(spec §6.3 표 — 변경 없음 확인).
  - 검증: spec AC-02·AC-03 단위 테스트, `rg -n "v1\.[1-4]" packages/shared/src` 0건, 전체 `pnpm typecheck`(`erasableSyntaxOnly` — TS `enum` 0건)·`pnpm test`(소비 패키지 컴파일 파급 확인 — 이후 Step에서 소비 측 보정).
  - 롤백: `packages/shared/src` 변경분 되돌림.
- **Step 3 — 데몬 보안·영속 토큰·페어링·큐·엔드포인트 (T-04)** — **WIP 구현됨 — 게이트 검증 + 공백 보정**
  - WIP(검증 대상): `token.ts` 영속(hex 64자)·rotate, `server.ts:171` 토큰 로드·`:283` `runtime.json` `{ pid, port, version }`·`:290-298` Windows `icacls` 두 파일, `bin.ts:13` `pair`·`:29` `--rotate-token`, `pair-code.ts`(TTL `60000`ms·1회 소비·동시 1개), `pair-cli.ts`, `file-permissions.ts`, `routes/pair.ts:20` `GET /pair?code=`(무효 `401` `invalid-pair-code`)·`:30-37` `POST /pair/code`, `startup-banner.ts`(TTY 코드 URL만·비TTY `pair` 안내), `routes/health.ts:17` `service`, `routes/changes.ts:52-76` 읽기 전용 GET·`:77-112` `POST /changes/claim`·`:126-138` release·`:139-147` DELETE·`:148-160` `GET /changes`, `change-store.ts` `claim()`, `security.ts` `X-CSSPicker-Token` 단일, `ws-hub` 기충족.
  - 공백 보정: ① `bin.ts` argv 파싱 테스트 신설(`pair` 분기·`--rotate-token` 전달·부재 시 `false`) ② rotate 기동 후 **이전 토큰 HTTP·WS `401`/거부 단언** 테스트 ③ **D-22** Extension 출처(`Origin: chrome-extension://<id>` + 토큰) `POST /changes/release` → `200`·`change:released`, 비허용 Origin `403` 테스트(코드 변경 없음 예상 — 라우트별 출처 제한 없음 `server.ts:241-247`) ④ `POST /pair/code` Extension Origin `403`(spec §6.4.4 — 라우트 `client === 'extension'` 거부) ⑤ `server.ts:164-169` 기존 데몬 확인 경로를 토큰 파일 생성 없는 읽기 전용 로드로 수정 + 회귀 테스트(spec §9.3-10, 추정 — 먼저 재현 테스트로 확인).
  - 검증: spec AC-04·AC-05 테스트(임시 `HOME`·동적 포트·시계 주입), `rg -n "claim=" packages/daemon/src` 0건, `rg -n "runtime\.token|token:" packages/daemon/src/runtime-file.ts` 0건, 토큰 문자열 로그·stdout grep 0건, `pnpm --filter @csspicker/daemon test`.
  - 롤백: `packages/daemon` 변경분 되돌림(`~/.csspicker`는 테스트 시 임시 홈만 사용하므로 실홈 무영향).
- **Step 4 — Source Map·경로 정규화·`projectRoot` 확정 (T-05)** — **T-08에서 확정 완료(2026-12-05), Next Webpack 인라인 eval 자동 연계·RSC 서버 라인은 후속(F-1)**. WIP 변경 없음(`sourcemap-resolver.ts` `listSources`만 Step 5 용도 추가), 확정 §6.6.2 대비 보정은 T-10에서 수행.
  - 착수 조건: `INT-20261204-120552` T-08이 spec §6.6.2를 확정(2026-12-05)했으므로 해제됐고, 그 결과와 현행 정규화기의 차이만 T-10에서 보정한다.
  - 대상: `sourcemap/sourcemap-resolver.ts`(`@jridgewell/trace-mapping`, 루프백 한정 fetch, URL 캐시, 2,000ms 타임아웃), `path/{bundler-path-normalizer,wsl-path-bridge,path-candidates}.ts`(spec §6.6.2·§6.6.3), `root/project-root-resolver.ts`(spec §6.6.1 평가 순서 **수동 바인딩 > 절대경로 역산 > 포트 `cwd`(OS 어댑터: macOS `lsof`, Windows `powershell.exe` `Get-NetTCPConnection`+`Get-CimInstance Win32_Process`, WSL `wsl.exe`/`wslpath`, Linux `lsof`/`ss`/`/proc`) > `workspaceRoot` 교차 확인**, TTL 10초 캐시), `isUserCode`/`protected-area` `realpath` 보정, `POST /changes` 파이프라인(`pipeline/change-pipeline.ts:226`) 정합 확인.
  - 검증: spec AC-06·AC-07(OS 어댑터는 `execFile` 모의), `rg -n "process\.cwd" packages/daemon/src` 0건(테스트 제외), 무관 디렉터리 실행 테스트.
  - 롤백: 해당 모듈 변경분 되돌림.
- **Step 5 — 코드 앵커·`definitionLocation`·`workspaceRoot` 격리 (T-06)** — **WIP 구현됨 — 게이트 검증 + 공백 보정**(WIP: `code-anchor-verifier.ts` +845, `anchor/definition-location-resolver.ts`, `change-pipeline.ts:407` `attachDefinitionLocation`, 격리 `routes/changes.ts:64`·`:92`; 공백은 게이트 리뷰 결과로만 보정)
  - 대상: **미커밋 `anchor/code-anchor-verifier.ts`(+845)·`.test.ts`(+682) 정합 확인** — `maskCode`(:68) 렉시컬 스캐너, `jsxTagHint` 여는 태그별 후보·동일 깊이 문맥, 같은 줄 동일 요소 2건(E-11), `FileOutcome` `disqualified`/`unreadable`(:45-51)·후보 수 무관 오류 판정(:911-938)이 spec §6.6.4·E-10·E-11·E-13과 일치하는지 대조 후 커밋; `definitionLocation` 산출기(spec §6.6.6 — 후보 파일·선언 탐색·`maskCode` 재사용·유일 일치 검증·실패 시 `definition-location-unresolved`)를 `POST /changes` 파이프라인에 연결; `isolation/workspace-isolation-filter.ts`(§6.6.5)를 `GET /changes/pending`·`POST /changes/claim` 양 경로에 적용; `verification`·`file:line:column` 동기화.
  - 검증: spec AC-08·AC-09·AC-14(후보 수 무관 파일 오류 처리 — `file-too-large` > `line-out-of-range` > `file-not-found`, 5MB 초과 후보 1개 + 나머지 1개 일치 → `ambiguous`(`file-too-large`, `candidateFiles`); `definitionLocation` 선언 형태별·HOC·복수 선언·5MB).
  - 롤백: 산출기·필터 연결 되돌림(미커밋 verifier 변경은 별도 커밋 단위로 분리해 되돌림 가능하게 유지).
- **Step 6 — MCP `stdio` 프록시 보정 (T-07, Step 3 이후 Step 4~5와 병행 가능)** — **WIP 구현됨 — 게이트 검증 + 공백 보정**(WIP: `runtime-discovery.ts:106` `pairing-token`, `daemon-client.ts:115` 헤더, `:247` `POST /changes/claim`; 공백은 AC-10 대조·게이트 리뷰 결과로만 보정)
  - 대상(검증 기준): 포트·`pid`는 `runtime.json`, 토큰은 `~/.csspicker/pairing-token`(미존재 시 `daemon-not-running`); 헤더 토큰 출처 `pairing-token`; 선점 → `POST /changes/claim` `{ limit, workspaceRoot }` 호출·`claimed`→`changes` 매핑; `401` 시 `pairing-token`·`runtime.json` 재로드 1회 재시도 후 `daemon-token-mismatch`; 도구 4종(`tools.ts:14-19`)·`release_changes`·`mark_changes_applied`(`ids: []` no-op) 유지; stderr 로깅, `bin` `csspicker-mcp`.
  - 검증: spec AC-10(SDK 클라이언트 기반 테스트, stdout 오염 0건), `rg -n "claim=" packages/mcp-server/src` 0건, `rg -n "runtime\.token" packages/mcp-server/src` 0건.
  - 롤백: `packages/mcp-server` 변경분 되돌림.
- **Step 7 — Extension 코어 계층 보정 (T-08, Step 2 이후 Step 3~6과 병행 가능)** — **WIP 부분 구현 — 게이트 검증 + 공백 보정**
  - WIP(검증 대상): `lib/daemon-client/probe.ts` 포트 프로브(마지막 성공 포트 → `19520~19529` `/health` `service` 확인), `connection.ts:72` 재동기화 `includeClaimed=true`·`:119-161` `GET /changes?ids=` → `sync:resolved`(`onSyncResolved`)·`:164-203` 성공 포트 저장·백오프 재프로브. 기존 `wxt.config.ts:7-12`(permissions 4종·`optional_permissions` 미선언), MAIN/ISOLATED content script(FR-03~FR-06), `background.ts`(단발 HTTP·`captureVisibleTab`·`tab:removed`) 정합 확인.
  - 공백 보정: ① **`probe.ts:50` 결함 수정** — `401`은 본문 `repairRequired: true` 확인 시에만 `repair-required`, 그 외 `401`은 다음 포트(spec §6.4.6) ② **D-23 `/pair` 페이지 전용 content script** 신설(**[초안]** `entrypoints/pair.content.ts`, `matches: ['http://127.0.0.1/pair*']`, ISOLATED, `all_frames: false`, `document_idle`; `input#token`·`location.port` 읽기 → `csspicker:pair-token` 메시지) ③ **SW 검증 저장** — `background.ts`에서 `sender.url`(`http://127.0.0.1:<port>/pair`) 확인 → 같은 포트 `GET /health`(토큰 헤더) `200` + `service === "csspicker-daemon"` 시에만 `savePairing`(`pairing-store.ts:35-40`) → 연결 재시작, 실패 시 미저장·토큰 비로그 ④ **D-22** 강제 해제 호출 경로 — 단발 HTTP 라우팅으로 `POST /changes/release` `{ ids }` 호출 가능 확인(버튼·확인 UI는 ②) ⑤ `scripts/verify-manifest.mjs`에 `/pair` content script `matches` 검사 추가. 1회 복사 폴백·입력 화면(②) 유지.
  - 검증: spec AC-11(빌드 산출 매니페스트 `scripts/verify-manifest.mjs` + `vitest` 합성 Fixture·포트 프로브 모의 `fetch`), `rg -n "createElement\(['\"]script" packages/extension` 0건(인라인 `<script>` 주입 금지), `rg -n "claim=" packages/extension/lib` 0건.
  - 롤백: `packages/extension` 변경분 되돌림.
- **Step 8 — 코어 Vertical Slice 통합 (T-09)** — WIP 부분(`mcp-server/src/vertical-slice.test.ts` 확장). Step 4 확정(T-08)·T-10 보정(2026-12-05) 완료 후 최종 판정.
  - 대상: 루트 또는 `packages/daemon` 통합 테스트(임시 홈·동적 포트·임시 `runtime.json`·`pairing-token` `0600`): `POST /changes` → MCP `list_pending_changes({ workspaceRoot, claim: true })`(`POST /changes/claim`) → `mark_changes_applied({ ids, skipped })` + WS 이벤트 수신, 데몬 미기동 `ECONNREFUSED` 진단.
  - 검증: spec AC-12 + 4개 명령 Exit 0 + AC-13 인코딩 검사.
  - 롤백: 통합 테스트 파일 제거(제품 코드 무변경).
- **Step 9 — 완료 정리** — WIP 부분(`README.md`만).
  - 대상: `THIRD_PARTY_NOTICES.md` 최종 대조(도입 라이브러리 전수), README 온보딩(`csspicker-daemon`·`pair`·`--rotate-token`·`bin` 실행 명령 — D-20), `docs/works/` 활성 시 기록, ②③에 §6 앵커 확정 통지(문서 링크만).
  - 검증: `git status`로 변경 범위 확인(`packages/`·루트 설정·`README.md`·`THIRD_PARTY_NOTICES.md`·`pnpm-lock.yaml` 한정), intent 문서 무변경.
  - 롤백: 해당 없음(문서·고지 정리).

## 3. Intent 태스크 매핑
| Intent 태스크 | 내용 | plan Step | spec 근거 |
| :--- | :--- | :--- | :--- |
| T-01 | `spec.md`·`plan.md` 산출(단일 스키마 버전 계약 명세 포함) | 본 문서 산출로 충족(구현 Step 없음, 2026-12-04 재작성) | 전체, §6 |
| T-02 | 모노레포 초기화 | Step 1 | FR-01, AC-01 |
| T-03 | `packages/shared` 단일 버전 `zod`·정규화 유틸·큐 상태 머신 + 단위 테스트 | Step 2 | FR-02, §6.1~§6.3·§6.1.10, AC-02·AC-03 |
| T-04 | 데몬 바인딩·포트 자동 할당·`runtime.json`·영속 토큰(`pairing-token` `0600`·`--rotate-token`)·`Host`/`Origin`/토큰 보안·`/pair?code=<one-time>`·HTTP/WS 엔드포인트(`POST /changes/claim`·`POST /changes/release`(Extension 출처 허용 — D-22)·읽기 전용 `GET /changes/pending`)·큐 스토어·멀티탭 태그 | Step 3(WIP 게이트 검증 + 공백 보정) | FR-08·FR-09, §6.3·§6.4, AC-04·AC-05 |
| T-05 | Source Map 역매핑 + 경로 정규화 + Origin↔`projectRoot` 3단 확정 | Step 4(선행: `INT-20261204-120552` T-07·T-08 — D-24, 2026-12-05 해제) → T-10 보정 | FR-10·FR-11, §6.6.1~§6.6.3, AC-06·AC-07 |
| T-06 | 코드 앵커 `confidence` + `workspaceRoot` 격리 (+ `definitionLocation` 산출·검증 — intent D-21 ①) | Step 5(WIP 게이트 검증) | FR-12·FR-15, §6.6.4~§6.6.6, AC-08·AC-09·AC-14 |
| T-07 | MCP `stdio` 프록시 도구 4종(`ECONNREFUSED` 진단) | Step 6(WIP 게이트 검증) | FR-13·FR-14, §6.5, AC-10 |
| T-08 | Extension 코어 계층(포트 프로브·1회 페어링 저장·`/pair` 토큰 자동 수령·검증 — D-23 포함) + 합성 Fixture 단위 테스트 | Step 7(WIP 부분 + 공백 보정) | FR-03~FR-07, §6.4.1·§6.4.2·§6.4.6·§6.7, AC-11 |
| T-09 | 코어 Vertical Slice 통합 검증 | Step 8 (+ Step 9 정리) | AC-12·AC-13 |
| T-10 [P1] | T-07 실측 반영 §6.6.2 확정 + 역매핑 갭 보정(FlattenMap·about/rsc 래퍼·scheme 프레임 경고) | Step 4·7 (T-05·T-08) | FR-09·FR-12·FR-15 (depends: T-05) |
- 의존: T-02 → T-03 → {T-04 → T-05 → T-06, T-04 → T-07, T-03 → T-08} → T-09 + T-05 → T-10 (intent `depends` 그대로) + T-05는 `INT-20261204-120552` T-07·T-08 선행(D-24, 2026-12-05 해제). WIP 구현으로 T-06 검증은 T-05와 독립 진행 가능하나 T-06 체크는 의존 순서를 따른다.
- 인계 지시 반영: Spec/Plan Gate 통과 후 **사용자 명시 지시로** 착수한다. 작업 트리 WIP는 ① 구현 진행분(사용자 인정 2026-12-04)이며, Step별 정합성 게이트(필수(하드) 2-pass) 통과 후에만 해당 T를 체크한다(2026-12-04 완료 시점 T-01~T-09 전부 `[x]`). ②③ spec/plan은 본 §6 앵커를 참조해 정합화한다(`INT-20261204-120552` T-04·T-05).
- intent 태스크 문구에 없는 구현 항목(`csspicker-daemon pair`·포트 프로브·`/health` `service`·claim 기본값·`definitionLocation`·Extension 출처 release(D-22)·`/pair` 토큰 자동 수령(D-23))은 intent D-16·D-17·D-21~D-23 결정에서 도출되어 위 T-04·T-06·T-08 Step에 포함했다.

## 4. 검증 계획 (DoD)
- **Step 단위 게이트**: WIP 구현 Step(3·5·6·7)은 Step별로 아래 검증 + 정합성 게이트 2-pass를 통과해야 intent T를 체크한다(통과 전 `[ ]` 유지).
- **Tier 3 전수 확인**: 루트에서 `pnpm lint`(`oxlint`), `pnpm typecheck`(`pnpm -r typecheck`), `pnpm test`(`pnpm -r test`), `pnpm build`(`pnpm -r build`), `pnpm format:check` 모두 Exit 0 + spec AC-01~AC-14 전부 충족.
- **정적 불변식 검사**: `rg -n "v1\.[1-4]" packages/shared/src` 0건, `rg -n "process\.cwd" packages/daemon/src packages/mcp-server/src`(테스트 제외) 0건, `rg -n "claim=" packages/*/src packages/extension/lib`(테스트 포함) 0건, `runtime.json` 스키마·기록 경로 토큰 필드 0건, 인증 헤더 `X-CSSPicker-Token` 외 인증 헤더 처리 코드 0건, 데몬 의존성 Hono 0건, 인라인 `<script>` 주입 0건(범위: `packages/extension`이 호스트 페이지에 주입하는 스크립트 — 데몬 자체 `GET /pair` 페이지의 CSP nonce 스크립트는 FR-08 요구로 대상 외), 토큰 문자열 로그/stdout 0건(테스트 내 캡처 검사), CORS 헤더 0건.
- **인코딩**: 변경 텍스트 파일 BOM 0건(`head -c3` ≠ `EF BB BF`)·CR 0건(`grep -c $'\r'` = 0).
- **F-E 브라우저 검증**: Extension 실브라우저 E2E(`Playwright --load-extension`)·실앱 Fixture는 ③ 소관. 본 intent는 `pnpm build` 산출 매니페스트 검사 + 합성 Fixture 단위 테스트로 대체하고, 브라우저 체인(`ego-browser` → `Aside MCP` → `Playwright`) 가용 시 빌드 산출 Extension 로드 스모크(콘솔 에러 0건)를 추가 수행한다(불가 시 미수행 사유 보고).
- **OS 크로스**: macOS 실행 + Windows/WSL/Linux 어댑터·`icacls` 모의 테스트(실환경 크로스는 ③ 5단계).
- **정합성 게이트**: `게이트 등급: 필수(하드) | 판정 근거: ① Tier 3 · ② 공개 계약 변경(packages/shared 단일 스키마 — ②③ 참조, POST /changes/claim·GET /changes/pending 읽기 전용) · ④ 보안·인증(X-CSSPicker-Token·Host/Origin 검증·pairing-token/runtime.json 0600·1회용 페어링 코드) | 검증 방식: 2-pass | 미검증: 해당 없음`

## 5. 리스크 · 파급
- **문제·영향(②)**: 계약 결함은 ②③ 전체에 파급 → spec §6 앵커 번호 고정(신규는 하위 번호 §6.1.10·§6.6.6), 변경 시 §6 선갱신 후 ②③ spec 재동기화(스테일 게이트).
- **제약(⑤)**: `127.0.0.1` 고정·`process.cwd()` 금지·MAIN 직접 호출 금지·SW 장수명 WS 금지·인라인 `<script>` 금지·토큰 비노출(코드 URL만 TTY 1회)·`0600`/`icacls`·UTF-8 No BOM/LF — Step별 정적 검사로 회귀 차단.
- **결정(⑥)·기각 접근(⑧)**: D-03(버전 슬롯 폐지), D-05(unlayered MUI `@layer` 금지), D-07(`realpath` 판정), D-12(`cwd` 단일 가정 기각), D-16(GET query `claim`·Hono 기각), D-17(SW WS 기각), D-21(정의 파일 추측·listKey/index 힌트·TTY 전용 페어링·heartbeat·`Authorization` 기반 Bearer 방식 기각) 위반 시 FAIL로 간주.
- **범위 밖(⑦)**: UI·프리뷰·3D·페어링 입력 화면(②), Fixture·E2E(임시 홈 토큰 주입 포함)·스킬·배포(③), 프로덕션 번들·원격 서버·Non-React·sandboxed iframe·Web Store·dev 플러그인·`.map()` 특정 행 단독 수정·claim heartbeat/extend는 구현하지 않음.
- **미확정·가정(⑩)**: intent 미해결 질문 0건. spec §9.2 [초안] A-13(페어링 코드 무효 `401`)·A-16(`definitionLocation` 알고리즘·`POST /pair/code`·`pair` 비TTY 동작·hex 인코딩)과 A-01~A-05는 구현 기본값이며 변경 시 spec §6 선갱신.
- **기술 리스크**: React 19 `_debugStack` 포맷 편차, Windows/WSL·`icacls` 실환경 미검증(③ 위임), dev 서버 맵 조회 지연, 외부 의존성 버전 드리프트(`pnpm-lock.yaml` 고정), 포트 범위 소진(`19520~19529`), `definitionLocation` HOC/재-export 미해결(→ 경고·소비자 `skipped`), 영속 토큰 노출 기간 증가(→ `--rotate-token`), HTTP 계약 브레이킹(`GET /changes/pending` 선점 제거)으로 구현 중 MCP·Extension·테스트가 일시 불일치 → Step 2→3→6→7 순서로 같은 사이클 내 보정.
- **D-22~D-24 리스크**: 강제 해제 경합(spec E-33 — 데몬 추가 잠금 없음, 확인 1회 UI로 완화), D-23 `/health` 모방 악성 로컬 프로세스 잔여 리스크(spec §9.3-11), D-24로 Step 4·Step 8 완료가 120552 스파이크에 종속(spec §9.3-12), `server.ts:164-169` 토큰 파일 생성 부작용(추정 — spec §9.3-10, Step 3에서 재현 후 수정), `POST /pair/code` Extension Origin `403` 미구현(Step 3).
- **T-05 잔여 리스크(2026-12-05)**: §6.6.2는 T-08에서 확정 완료(T-07 실측 2026-12-05, T-10 보정). Next Webpack 인라인 eval 자동 연계·RSC 서버 라인은 후속.
- **파급 범위**: 실존 `packages/*` 구현 보정 + 잔여 신규 파일(기존 루트 설정 `tsconfig.base.json`·`.oxlintrc.json`·`.editorconfig`·`.gitattributes` 무변경 원칙, `packages/shared` 계약 변경은 `spec.md §6` 선갱신 후 반영), 사용자 홈 `~/.csspicker/`는 런타임에만 생성(테스트는 임시 홈), 미커밋 `code-anchor-verifier.ts` 변경은 Step 5에서 정합 확인 후 커밋.

## 6. 실행 흐름
```mermaid
flowchart TD
  G[Spec/Plan Gate 개방 + 사용자 명시 지시] --> S1[Step 1 T-02 모노레포 확인·보정]
  S1 --> S2[Step 2 T-03 packages/shared 계약 보정]
  S2 --> S3[Step 3 T-04 WIP 게이트 검증·공백 보정]
  S2 --> S7[Step 7 T-08 프로브 401 본문·/pair 자동 수령·검증 저장]
  SP[INT-20261204-120552 T-07·T-08 스파이크·§6.6.2 확정] --> S4
  S3 --> S4[Step 4 T-05 Source Map·경로·projectRoot 확정]
  S3 --> S6[Step 6 T-07 MCP 프록시 토큰·claim 매핑]
  S4 --> S5[Step 5 T-06 앵커 정합·definitionLocation·격리]
  S5 --> S8[Step 8 T-09 Vertical Slice 통합]
  S6 --> S8
  S7 --> S8
  S8 --> V{lint/typecheck/test/build/format:check Exit 0 + AC-01~AC-14}
  V -- 실패 --> R[zAgent-code-implementer 수정 루프 최대 3회]
  R --> S8
  V -- 통과 --> C["정합성 게이트 필수(하드) 2-pass"]
  C --> S9[Step 9 정리 + ②③ 앵커 참조 통지]
```
