# Plan: CSSPicker 코어 — 모노레포·공유 계약 SSOT·Local Bridge 데몬·Source Map·MCP 프록시
- Intent: [INT-20261204-014556](intent.md) | Tier: 3 | 작성일: 2026-12-04
- Intent updated_at: 2026-12-04T17:56:36+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)** — 근거:
  1. 신규 `pnpm` 모노레포 4개 패키지(`shared`·`daemon`·`mcp-server`·`extension`) 전역 신설(전체 빌드·정적 분석·테스트 대상 전부 신규).
  2. 보안·인증 경계 신설: `127.0.0.1` 바인딩, `Host`/`Origin` + `X-CSSPicker-Token` 이중 검증, `~/.csspicker/runtime.json` `0600`, 1회 페어링, ISOLATED `nonce` 브리지, OS 프로세스 조회(`execFile` `shell: false`).
  3. 공개 공유 계약 신설: `packages/shared` 단일 스키마 버전(spec §6)을 ② `INT-20261204-014557`·③ `INT-20261204-014558`이 참조(계약 파급).
  4. 크로스 플랫폼(macOS + Windows 네이티브·WSL 필수, Linux 최소) 경로 로직과 Chrome MV3 Extension(F-E) 빌드 포함.
- 하드 게이트 후보 경로: 본 저장소는 `[배포·계약 자산 경로]`(zAgentSet 기준)에 해당하지 않으나, `packages/shared`는 공개 계약 자산으로 취급한다(§4 ② 근거).

## 2. 실행 순서 (Steps)
> 공통 검증 명령(저장소 루트, `AGENTS.md:9-12`): `pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm build`. 공통 롤백: 각 Step은 독립 커밋 단위로 수행하고 실패 시 해당 Step 신규 파일 삭제 또는 `git restore`/`git clean`으로 직전 Step 상태 복귀(intent 문서 무변경). 환경: macOS(zsh), `node v22.22.0`, `pnpm 10.26.1`.

- **Step 1 — 모노레포 초기화 (T-02)**
  - 대상: 루트 `pnpm-workspace.yaml`(`packages/*`, `apps/*`; `examples/*` 제외), `package.json`(스크립트 `lint`=`oxlint`, `typecheck`=`pnpm -r typecheck`, `test`=`pnpm -r test`, `build`=`pnpm -r build`; devDependencies `oxlint`·`typescript`·`vitest`), `packages/{shared,daemon,mcp-server,extension}` 골격(`package.json`, `tsconfig.json` ← `tsconfig.base.json` 확장, 빈 `src/index.ts` + 스모크 테스트), `THIRD_PARTY_NOTICES.md`.
  - 검증: `pnpm install` 성공, 4개 명령 Exit 0, `.oxlintrc.json:8-16` ignorePatterns 유지 확인, BOM/CR 0건.
  - 롤백: 신규 루트 파일·`packages/`·`node_modules`·`pnpm-lock.yaml` 삭제.
- **Step 2 — 공유 계약 SSOT (T-03)**
  - 대상: `packages/shared/src/schemas/`(spec §6.1.1~§6.1.8, §6.4.2 envelope, §6.4.4 요청/응답, §6.4.5 WS 이벤트, §6.5 도구 인자/결과), `src/normalize/`(spec §6.2 `normalizeOriginKey`·`formatSourceLocation`/`parseSourceLocation`·`isProtectedArea`), `src/queue/`(spec §6.3 `canTransition`). `zod` 도입 + 고지.
  - 검증: spec AC-02·AC-03 단위 테스트, `rg -n "v1\.[1-4]" packages/shared/src` 0건, `pnpm typecheck`(`erasableSyntaxOnly` — TS `enum` 0건).
  - 롤백: `packages/shared/src` 변경분 되돌림(소비 패키지 미존재로 파급 없음).
- **Step 3 — 데몬 보안·큐·엔드포인트 (T-04)**
  - 대상: `packages/daemon` `server`(`127.0.0.1` 바인딩, `CSSPICKER_PORT`/`19520~19529` 자동 할당), `runtime-file`(임시 파일→`0600`→`rename`, 종료 시 삭제, 중복 기동 거부), `security`(Host `403`/Origin `403`/Token `401`, CORS 미발행), `pair-page`(`GET /pair`), `change-store`(§6.3 전이·claim 타임아웃·종결 보존), `ws-hub`(§6.4.5 서브프로토콜 인증·이벤트), `GET /health`·`/changes*`·`/project-roots`·`/screenshots`(선택) 라우트, `tabId`/`origin`/`pageUrl` 보존. `POST /changes`는 이 단계에서 역매핑·앵커를 no-op 스텁으로 연결.
  - 검증: spec AC-04·AC-05 테스트(임시 `HOME`·동적 포트), 토큰 문자열 로그 grep 0건.
  - 롤백: `packages/daemon` 신규분 삭제(`~/.csspicker`는 테스트 시 임시 홈만 사용하므로 실홈 무영향).
- **Step 4 — Source Map·경로 정규화·`projectRoot` 3단 확정 (T-05)**
  - 대상: `sourcemap-resolver`(`@jridgewell/trace-mapping`, 루프백 한정 fetch, URL 캐시, 2,000ms 타임아웃), `bundler-path-normalizer`(spec §6.6.2), `wsl-path-bridge`(§6.6.3), `project-root-resolver`(§6.6.1: 수동 바인딩 > 절대경로 역산 > OS 어댑터[macOS `lsof`, Windows `powershell.exe` `Get-NetTCPConnection`+`Get-CimInstance Win32_Process`, WSL `wsl.exe`/`wslpath`, Linux `lsof`/`ss`/`/proc`] > `workspaceRoot` 교차 확인, TTL 10초 캐시), `isUserCode`/`protected-area` `realpath` 보정, `POST /changes` 파이프라인 연결.
  - 검증: spec AC-06·AC-07(OS 어댑터는 `execFile` 모의), `rg -n "process\.cwd" packages/daemon/src` 0건, 무관 디렉터리 실행 테스트.
  - 롤백: 해당 모듈 제거 후 Step 3 스텁 복귀.
- **Step 5 — 코드 앵커·`workspaceRoot` 격리 (T-06)**
  - 대상: `code-anchor-verifier`(spec §6.6.4, 5MB 상한), `workspace-isolation-filter`(§6.6.5), `GET /changes/pending` 쿼리 단계 적용, `verification`·`file:line:column` 동기화.
  - 검증: spec AC-08·AC-09.
  - 롤백: 필터·검증기 제거(앵커 스텁 복귀).
- **Step 6 — MCP `stdio` 프록시 (T-07, Step 3 이후 Step 4~5와 병행 가능)**
  - 대상: `packages/mcp-server`(`@modelcontextprotocol/sdk` `stdio`), `runtime-discovery`(`runtime.json` 로드·stale 판정), 도구 4종(spec §6.5: `list_pending_changes`·`mark_changes_applied`(`ids: []` no-op 허용)·`get_screenshot`(선택)·`release_changes`(`POST /changes/release` 프록시, 멱등)), 구조화 오류(`daemon-not-running`/`daemon-unreachable`/`daemon-token-mismatch`), stderr 로깅, `bin`/`dist/index.js` 빌드.
  - 검증: spec AC-10(SDK 클라이언트 기반 테스트, stdout 오염 0건).
  - 롤백: `packages/mcp-server` 신규분 삭제.
- **Step 7 — Extension 코어 계층 (T-08, Step 2 이후 Step 3~6과 병행 가능)**
  - 대상: `packages/extension` `wxt.config.ts`(spec §6.7), `entrypoints/main-world.content.ts`(Fiber 탐지 spec FR-04, 스타일 감지 FR-05, 지문 FR-06), `entrypoints/content.ts`(nonce 브리지 §6.4.2), `entrypoints/background.ts`(단발 HTTP·`captureVisibleTab` 라우팅·`tab:removed`), `lib/daemon-client`(SidePanel/Offscreen WS 호스트·지수 백오프·재동기화 `sync:resolved`·페어링 저장·`pairing` 상태), 최소 `entrypoints/sidepanel/` 셸(화면은 ②). React 16.x/17~18/19+·스타일 시스템 **단위 테스트용 합성 Fixture**. `wxt`·`react`·`tailwindcss` 도입 + 고지.
  - 검증: spec AC-11(빌드 산출 매니페스트 검사 + `vitest` 합성 Fixture), `rg -n "createElement\(['\"]script" packages/extension` 0건(인라인 `<script>` 주입 금지).
  - 롤백: `packages/extension` 신규분 삭제.
- **Step 8 — 코어 Vertical Slice 통합 (T-09)**
  - 대상: 루트 또는 `packages/daemon` 통합 테스트(임시 홈·동적 포트·임시 `runtime.json` `0600`): `POST /changes` → MCP `list_pending_changes({ workspaceRoot, claim: true })` → `mark_changes_applied({ ids, skipped })` + WS 이벤트 수신, 데몬 미기동 `ECONNREFUSED` 진단.
  - 검증: spec AC-12 + 4개 명령 Exit 0 + AC-13 인코딩 검사.
  - 롤백: 통합 테스트 파일 제거(제품 코드 무변경).
- **Step 9 — 완료 정리**
  - 대상: `THIRD_PARTY_NOTICES.md` 최종 대조(도입 라이브러리 전수), `docs/works/` 활성 시 기록, ②③에 §6 앵커 확정 통지(문서 링크만).
  - 검증: `git status`로 변경 범위 확인(`packages/`·루트 설정·`THIRD_PARTY_NOTICES.md`·`pnpm-lock.yaml` 한정), intent 문서 무변경.
  - 롤백: 해당 없음(문서·고지 정리).

## 3. Intent 태스크 매핑
| Intent 태스크 | 내용 | plan Step | spec 근거 |
| :--- | :--- | :--- | :--- |
| T-01 | `spec.md`·`plan.md` 산출(단일 스키마 버전 계약 명세 포함) | 본 문서 산출로 충족(구현 Step 없음) | 전체, §6 |
| T-02 | 모노레포 초기화 | Step 1 | FR-01, AC-01 |
| T-03 | `packages/shared` 단일 버전 `zod`·정규화 유틸·큐 상태 머신 + 단위 테스트 | Step 2 | FR-02, §6.1~§6.3, AC-02·AC-03 |
| T-04 | 데몬 바인딩·포트·`runtime.json`·보안·`/pair`·HTTP/WS·큐 스토어·멀티탭 | Step 3 | FR-08·FR-09, §6.3·§6.4, AC-04·AC-05 |
| T-05 | Source Map 역매핑 + 경로 정규화 + 3단 확정 | Step 4 | FR-10·FR-11, §6.6.1~§6.6.3, AC-06·AC-07 |
| T-06 | 코드 앵커 `confidence` + `workspaceRoot` 격리 | Step 5 | FR-12, §6.6.4·§6.6.5, AC-08·AC-09 |
| T-07 | MCP `stdio` 프록시 | Step 6 | FR-13·FR-14, §6.5, AC-10 |
| T-08 | Extension 코어 계층 + 합성 Fixture 단위 테스트 | Step 7 | FR-03~FR-07, §6.4.1·§6.4.2·§6.4.6·§6.7, AC-11 |
| T-09 | 코어 Vertical Slice 통합 검증 | Step 8 (+ Step 9 정리) | AC-12·AC-13 |
- 의존: T-02 → T-03 → {T-04 → T-05 → T-06, T-04 → T-07, T-03 → T-08} → T-09 (intent `depends` 그대로).
- 인계 지시 반영: Spec/Plan Gate 통과 후 **사용자 명시 지시로 T-02(Step 1)부터** 착수하며, ②③ spec/plan은 본 §6 앵커를 참조해 작성한다.

## 4. 검증 계획 (DoD)
- **Tier 3 전수 확인**: 루트에서 `pnpm lint`(`oxlint`), `pnpm typecheck`(`pnpm -r typecheck`), `pnpm test`(`pnpm -r test`), `pnpm build`(`pnpm -r build`) 모두 Exit 0 + spec AC-01~AC-13 전부 충족.
- **정적 불변식 검사**: `rg -n "v1\.[1-4]" packages/shared/src` 0건, `rg -n "process\.cwd" packages/daemon/src` 0건, 인라인 `<script>` 주입 0건(범위: `packages/extension`이 호스트 페이지에 주입하는 스크립트 — 데몬 자체 `GET /pair` 페이지의 CSP nonce 스크립트는 FR-08 요구로 대상 외), 토큰 문자열 로그/stdout 0건(테스트 내 캡처 검사), CORS 헤더 0건.
- **인코딩**: 변경 텍스트 파일 BOM 0건(`head -c3` ≠ `EF BB BF`)·CR 0건(`grep -c $'\r'` = 0).
- **F-E 브라우저 검증**: Extension 실브라우저 E2E(`Playwright --load-extension`)·실앱 Fixture는 ③ 소관. 본 intent는 `pnpm build` 산출 매니페스트 검사 + 합성 Fixture 단위 테스트로 대체하고, 브라우저 체인(`ego-browser` → `Aside MCP` → `Playwright`) 가용 시 빌드 산출 Extension 로드 스모크(콘솔 에러 0건)를 추가 수행한다(불가 시 미수행 사유 보고).
- **OS 크로스**: macOS 실행 + Windows/WSL/Linux 어댑터 모의 테스트(실환경 크로스는 ③ 5단계).
- **정합성 게이트**: `게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 신설(packages/shared 공유 계약 — ②③ 참조), ④ 보안·인증(X-CSSPicker-Token·Host/Origin 검증·runtime.json 0600) / 방식: 2-pass`

## 5. 리스크 · 파급
- **문제·영향(②)**: 계약 결함은 ②③ 전체에 파급 → spec §6 앵커 번호 고정, 변경 시 §6 선갱신 후 ②③ spec 재동기화(스테일 게이트).
- **제약(⑤)**: `127.0.0.1` 고정·`process.cwd()` 금지·MAIN 직접 호출 금지·SW 장수명 WS 금지·인라인 `<script>` 금지·토큰 비노출·UTF-8 No BOM/LF — Step별 정적 검사로 회귀 차단.
- **결정(⑥)·기각 접근(⑧)**: D-03(버전 슬롯 폐지), D-05(unlayered MUI `@layer` 금지), D-07(`realpath` 판정), D-12(`cwd` 단일 가정 기각), D-17(SW WS 기각) 위반 시 FAIL로 간주.
- **범위 밖(⑦)**: UI·프리뷰·3D(②), Fixture·E2E·스킬·배포(③), 프로덕션 번들·원격 서버·Non-React·sandboxed iframe·Web Store·dev 플러그인은 구현하지 않음.
- **미확정·가정(⑩)**: intent 미해결 질문 0건. spec §9.2 A-01~A-05(병합 필드명·메모리 큐·자동 skip 없음·TTY 토큰 안내·Extension ID 허용 방식)는 구현 기본값이며 변경 시 spec §6 갱신.
- **기술 리스크**: React 19 `_debugStack` 포맷 편차, Windows/WSL 실환경 미검증(③ 위임), dev 서버 맵 조회 지연, 외부 의존성 버전 드리프트(`pnpm-lock.yaml` 고정), 포트 범위 소진(`19520~19529`).
- **파급 범위**: 신규 파일만 생성(기존 루트 설정 `tsconfig.base.json`·`.oxlintrc.json`·`.editorconfig`·`.gitattributes` 무변경 원칙), 사용자 홈 `~/.csspicker/`는 런타임에만 생성(테스트는 임시 홈).

## 6. 실행 흐름
```mermaid
flowchart TD
  G[Spec/Plan Gate 개방 + 사용자 명시 지시] --> S1[Step 1 T-02 모노레포 초기화]
  S1 --> S2[Step 2 T-03 packages/shared 단일 계약]
  S2 --> S3[Step 3 T-04 데몬 보안·큐·엔드포인트]
  S2 --> S7[Step 7 T-08 Extension 코어 계층]
  S3 --> S4[Step 4 T-05 Source Map·경로·3단 확정]
  S3 --> S6[Step 6 T-07 MCP stdio 프록시]
  S4 --> S5[Step 5 T-06 앵커·workspaceRoot 격리]
  S5 --> S8[Step 8 T-09 Vertical Slice 통합]
  S6 --> S8
  S7 --> S8
  S8 --> V{lint/typecheck/test/build Exit 0 + AC-01~AC-13}
  V -- 실패 --> R[zAgent-code-implementer 수정 루프 최대 3회]
  R --> S8
  V -- 통과 --> C["정합성 게이트 필수(하드) 2-pass"]
  C --> S9[Step 9 정리 + ②③ 앵커 참조 통지]
```
