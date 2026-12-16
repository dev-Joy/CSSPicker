# Plan: <script src> Shadow DOM 인스펙터 번들 주입 모드 및 npx 원커맨드 Zero-Config 배포
- Intent: [INT-20261215-140847](intent.md) | Tier: 3 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-16T17:30:08+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **등급**: **Tier 3 (Strict)**
- **산정 근거**:
  1. **보안 신호(최우선)**: 데몬 Host 검증(`packages/daemon/src/security.ts:51-52`, DNS rebinding 방어선) 허용 집합 확장, 무페어링 부트스트랩 토큰 경로를 주 진입으로 승격, 기동 배너의 토큰·페어링 코드 출력 정책 변경 — 인증·자격증명 경계 변경이다.
  2. **다중 패키지**: `packages/daemon`(security·bin·startup-banner), `packages/extension/embed`(auth-client·connection·main), 루트 `package.json`·신규 `scripts/daemon.mjs`(`pnpm daemon`, D-07 ②), `README.md`, 외부 저장소 teraplan(`vite.config.ts` dev 전용 인라인 플러그인), 보조 T-10 시 `packages/vite-plugin`·`packages/cli`까지 걸친다.
  3. **F-E 브라우저 실측 필수**: script 한 줄 패널 표시·편집·큐 전달·미기동 무해화를 실제 브라우저(teraplan `[::1]:5173`)로 입증해야 한다.
  4. **공유 계약 무변경 설계**: `packages/shared` 변경 0건이 목표이나, 변경 발생 시 `AGENTS.md §4-7` 전체 검증 + `§4-2` 선행 절차·사용자 승인으로 상향 관리한다.
- **T-11 (D-08) 추가 영향 없음**: 루트 `package.json` `csspicker` 스크립트·`packages/cli` 수정은 기존 Tier 3 범위 내이며 등급 유지. 대상 프로젝트 `vite.config.*` 자동 패치는 기존 `init` 로직 재사용·`index.html` 미수정·보안/인증 계약 변경 0건이다.

## 2. 실행 순서 (Steps)

| Step | 작업 내용 및 대상 파일 | 선행 조건 | 단계별 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- |
| **Step 1** | **데몬 Host 루프백 허용 (T-08, FR-12)**<br>- `packages/daemon/src/security.ts:51-52` `isAllowedHost`: `127.0.0.1:<port>`·`localhost:<port>`(대소문자 무시)·`[::1]:<port>` 허용, 그 외 `false`<br>- 단위 테스트: 허용 4종·거부(`evil.example`·`127.0.0.2`·다른 포트·포트 생략)·`checkHostOnly`(`:135-136`)·`authorizeCredentials`(`:104`) 경유 | 없음 | `pnpm --filter @csspicker/daemon test` | `git checkout -- packages/daemon/src/security.ts packages/daemon/src/*.test.ts` |
| **Step 2** | **데몬 1명령·스니펫 배너 (T-07, FR-11)**<br>- `packages/daemon/src/startup-banner.ts:19-41`: 붙여넣기 `<script src="http://127.0.0.1:<port>/inspector.js"></script>`(기본형 `defer`·`onerror` 없음, D-07 ④) + `<head>` 안내 우선 출력, TTY 페어링 코드 자동 발급은 유지하되 스니펫 뒤 보조 위치로 이동(D-07 ③), 토큰 원문 비노출<br>- `packages/daemon/src/bin.ts:83-114`: 이미 실행 중(`DaemonAlreadyRunningError`) 시 실행 중 포트 스니펫 안내, 포트 폴백 경고<br>- 루트 `package.json` `"daemon": "node scripts/daemon.mjs"` + 신규 `scripts/daemon.mjs`(`import.meta.url` 기준 `packages/daemon/dist/bin.js` 실행, 미빌드 시 안내·exit 1) (D-07 ②) | 없음 | `pnpm --filter @csspicker/daemon test`(배너: 스니펫이 페어링 안내보다 먼저·토큰 0건·비TTY 코드 0건 단언) + `pnpm lint`(`scripts/daemon.mjs` 불변식) | `git checkout -- packages/daemon/src/startup-banner.ts packages/daemon/src/bin.ts package.json && rm -f scripts/daemon.mjs` |
| **Step 3** | **embed 무페어링·자동 재발급·무해화 (T-07, FR-10·FR-13)**<br>- `packages/extension/embed/auth-client.ts:98-151` `refreshBootstrapToken`, `connection.ts`, `main.ts`: 만료·`401`·데몬 재시작 시 재발급 → 요청 1회 재시도·WS 재연결, 연속 실패 백오프·상한, 연결 실패 `console.info` 세션당 1회, uncaught 예외 0<br>- `config.ts:118-121`: `localhost`/`[::1]` 표기 script src도 bootstrap 모드 확인(테스트 보강)<br>- 데몬 연결 실패 시 인스펙터 `console.info` 1줄(세션당 1회) — `onerror` 확장형은 README 선택 안내 전용(D-07 ⑤) | 없음 | `pnpm --filter @csspicker/extension test && pnpm --filter @csspicker/extension build` | `git checkout -- packages/extension/embed` |
| **Step 4** | **통합·보안 회귀 (T-05)**<br>- 루프백 임의 포트·`[::1]` Origin에서 `/inspector.js`·`/auth/bootstrap`·API·WS 통과, 비루프백 `403`, 토큰 비노출<br>- 기존 CLI·Extension·MCP·멀티 Origin 격리 회귀 | Step 1~3 | `pnpm lint && pnpm typecheck && pnpm test && pnpm build` | 결함 수정 루프 회귀 |
| **Step 5** | **teraplan 브라우저 실측·유지 (T-06, FR-15)**<br>- `/Users/dev-juhee/dev-Joy/teraplan/vite.config.ts` `plugins`에 dev 전용 인라인 플러그인 `{ name: 'csspicker-inspector', apply: 'serve', transformIndexHtml: () => [{ tag: 'script', attrs: { src: 'http://127.0.0.1:49152/inspector.js' }, injectTo: 'head' }] }` 추가(`index.html` 수정 금지, D-07 ①)<br>- `pnpm daemon` 기동 → teraplan `npm run dev`(`[::1]:5173`) → `ego-browser → Aside MCP → Playwright` 순으로 패널 표시·요소 선택·스타일 편집·큐 전달·앱 콘솔 에러 0·데몬 정지 시 무해화 확인<br>- **원복 금지·teraplan 커밋 금지**, teraplan `npm run build` 산출물 `dist/`에 `inspector.js` 0건 확인(빌드 산출물은 커밋·유지 대상 아님), `git -C /Users/dev-juhee/dev-Joy/teraplan status`로 `vite.config.ts`만 변경 잔존 확인 후 사용자 보고 | Step 4 | 브라우저 실측 결과 + `pnpm test:e2e:core && pnpm typecheck:e2e` | teraplan은 원복하지 않음(사용자 지시). CSSPicker 결함은 수정 루프 회귀 |
| **Step 6** | **README 재작성 (T-09, FR-14)**<br>- `README.md:65-73` 포함 시작 섹션을 원커맨드 우선("① `pnpm install && pnpm build` ② `pnpm csspicker <project-dir>`", D-08/T-11)으로 안내하고 수동/독립 실행("① 1회 빌드 ② `pnpm daemon` ③ script 한 줄" 또는 Vite dev 전용 인라인 플러그인)을 함께 병기, npm 미배포·로컬 실행법·프로덕션 제거 주의·Vite dev 전용 인라인 플러그인 예시·`onerror` 확장형 선택 안내·HTTPS/CSP 대안·루프백 신뢰 모델, 보조 경로(`npx` 래퍼·T-10)·Extension 레거시 섹션 | Step 2·Step 5(명령·문구 확정) | `node scripts/verify-docs.mjs && pnpm lint` | `git checkout -- README.md` |
| **Step 7 (P2, 선택)** | **보조 `csspicker()` Vite 플러그인 (T-10, FR-16)**<br>- `packages/vite-plugin/src/index.ts:34-68`에 `csspicker()` 추가, `packages/cli/src/vite-dev.ts:92-108`·`daemon.ts:81-127,221`·`proxy.ts:38,112,288`·`html-inject.ts:1-4` 재사용(복제 금지), 자기완결 dist(`packages/cli/scripts/build.mjs` 패턴), 런타임 `workspace:` 의존 제거<br>- 주 경로(Step 1~6) 완료·사용자 지시 후 착수, 미착수 시 `[-]` 취소 사유 기록 | Step 6 + 사용자 지시 | `pnpm --filter @csspicker/vite-plugin test && pnpm --filter csspicker test && pnpm build` | `git checkout -- packages/vite-plugin packages/cli` |
| **Step 8** | **타 프로젝트 원커맨드 온보딩 (T-11, FR-17, D-08)**<br>- 루트 `package.json`에 `"csspicker": "node packages/cli/dist/bin.js"` 스크립트 추가(npm 미배포 로컬 실행)<br>- `packages/cli/src/args.ts:62,155` positional `<project-dir>` 파싱(+기존 dev 옵션 전달), `packages/cli/src/cli.ts:104,180` 실행 경로: ① 대상 `vite.config.*` 자동 패치 — 기존 `runInit`·`patchViteConfigSource`(`init.ts:51,209`) 재사용·멱등(`csspicker:init` 마커)·`index.html` 미수정 ② `ensureDaemon`(`daemon.ts:221`) 자동 기동/재사용 ③ 대상 디렉터리 기준 `startViteDev`(`vite-dev.ts:81`, 또는 `--` dev 명령) ④ `openBrowser`(`open-browser.ts:9`)로 대상 dev URL 열기(`--no-open` 시 생략)<br>- `packages/cli/src/*.test.ts`: 신규 인자·멱등 패치·`index.html` 무변경·미존재/부재 Exit 코드·데몬 재사용·`openBrowser` URL·토큰 비노출·기존 `init`/`dev` 회귀 테스트 | Step 6 | `pnpm --filter csspicker test && pnpm --filter csspicker typecheck && pnpm build && pnpm lint` | `git checkout -- package.json packages/cli` |

## 3. Intent 태스크 매핑
- `T-01` [P1] 공유 계약·포트 `49152`·부트스트랩 스키마 → 기존 구현(`66d6200`) 유지, Step 4 회귀로 검증 (`FR-1`, `AC-1`)
- `T-02` [P1] 데몬 루프백 Origin·`/inspector.js`·`/auth/bootstrap` → 기존 구현 유지, Step 4 회귀 (`FR-4`, `FR-5`, `AC-1`, `AC-7`)
- `T-03` [P1] Shadow DOM IIFE·인메모리 어댑터·CDP 분기 → 기존 구현 유지, Step 3 보완·Step 4 회귀 (`FR-2`, `FR-3`)
- `T-04` [P1] `packages/cli` Dev 래퍼·프록시·`init` → 기존 구현 유지, Step 4 회귀 (`FR-6`, `FR-7`)
- `T-05` [P1] 통합·보안·멀티 프로젝트·MCP/Extension 회귀 → **Step 4** (`FR-8`, `FR-9`, `AC-1`, `AC-3`, `AC-5`, `AC-7`)
- `T-06` [P1] 브라우저 실측 — teraplan `vite.config.ts` dev 전용 인라인 플러그인 추가·build 잔존 0·유지 → **Step 5** (`FR-15`, `AC-2`, `AC-6`, `AC-9`)
- `T-07` [P1] 수동 script 주 경로(무페어링·데몬 1명령 안내·실패 무해화) → **Step 2·Step 3** (`FR-10`, `FR-11`, `FR-13`, `AC-2`, `AC-3`, `AC-4`, `AC-6`)
- `T-08` [P1] 데몬 Host `localhost`/`[::1]` 허용 → **Step 1** (`FR-12`, `AC-5`)
- `T-09` [P2] README "원커맨드 우선 + 수동(데몬 1명령 + script 한 줄)" → **Step 6** (`FR-14`, `AC-8`)
- `T-10` [P2] 보조 `csspicker()` Vite 플러그인 → **Step 7(선택)** (`FR-16`, `AC-10`)
- `T-11` [P1] 타 프로젝트 원커맨드 온보딩 `pnpm csspicker <project-dir>` → **Step 8** (`FR-17`, `AC-11`)
- 체크박스 전환은 각 Step 검증 근거(`zAgent-code-tester` 원시 출력) 확보 시에만 수행한다.

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A SSOT)**:
  `게이트: 필수(하드) / 근거: ① Tier 3, ② `scripts/` 실행 스크립트 신규(`scripts/daemon.mjs`), ④ 보안·인증·자격증명(데몬 Host 검증 확장·무페어링 부트스트랩 토큰 주 경로화·배너 토큰/페어링 코드 출력 정책) 해당, ② 공개 계약 변경(데몬 HTTP Host 허용 계약·기동 출력 계약) / 방식: 2-pass / 미검증: 해당 없음`
- **§A 3호 ④ 해당 판단 근거**: `isAllowedHost`는 DNS rebinding 차단용 인증 전단 검증이며 그 허용 집합을 넓히고, 사용자 토큰 입력 없이 루프백 Origin에 단기 자격증명을 발급하는 경로를 주 진입으로 삼으므로 보안·인증·자격증명 변경에 해당한다.
- **정적·단위·빌드 (`zAgent-code-tester`, Tier 3 전수)**:
  1. `pnpm lint` (`oxlint` + `lint:invariants`(`scripts/verify-invariants.mjs` 5종) + `scripts/verify-docs.mjs`) Exit 0
  2. `pnpm typecheck` 및 `pnpm typecheck:e2e` Exit 0
  3. `pnpm test` Exit 0 (Host 허용/거부·배너 스니펫/토큰 0건·자동 재발급·무해화 테스트 포함)
  4. `pnpm build` Exit 0 (`inspector.iife.js` 포함)
  5. `pnpm test:e2e:core` Exit 0
  6. 변경 파일 UTF-8 (No BOM)·순수 LF(CR 0건)
  7. `packages/shared` diff 0건 확인(변경 시 `§4-2` 절차·사용자 승인 기록)
- **T-11 원커맨드 검증**: `pnpm --filter csspicker test && pnpm --filter csspicker typecheck && pnpm build && pnpm lint` Exit 0. 단위/통합 테스트로 대상 `vite.config.ts` 멱등 패치(diff 0)·`index.html` 무변경·`vite.config.*` 미존재/대상 부재 Exit 1·인자 미지정 Exit 2·데몬 자동 기동/재사용·`openBrowser` 대상 URL 호출·토큰 0건·기존 `init`/`dev` 회귀 0 확인(브라우저 패널 자동 표시는 가능 시 teraplan 대상 실측).
- **브라우저 실측 (Tier 3 F-E)**: `ego-browser` → `Aside MCP` → `Playwright`. ① teraplan `[::1]:5173` script 1줄 패널 표시·요소 선택·스타일 편집·`list_pending_changes` 수신 ② 정적 HTML 임의 루프백 포트 + `localhost:49152` 표기 동작 ③ 데몬 정지 시 앱 정상·uncaught 0·안내 1줄 ④ 콘솔 에러 0(네트워크 오류 제외)·마스터 토큰 비노출.
- **teraplan 사후 확인**: `vite.config.ts` dev 전용 인라인 플러그인 유지·`index.html` 무변경·`npm run build` 산출물 `inspector.js` 0건·teraplan 커밋 0건·변경 사실 사용자 보고.
- **정합성 리뷰 (`zAgent-conformance-reviewer` 2-pass)**: `zAgent-code-tester` Pass 이후 1차 순방향 → 2차 반증 전용(1차 리포트 입력 배제), `PASS` 또는 비차단 근거 `PASS_WITH_NOTES` 시 완료. T-10 착수 시 동일 게이트 재적용.

## 5. 리스크 · 파급
- **보안 경계(Host 확장·무페어링)**: DNS rebinding·외부 사이트 토큰 탈취 → Host는 루프백 3종 + 정확 포트, Origin 귀속 단기 토큰·TTL 15분·비루프백 `403`·`tokensEqual` 유지, 로컬 루프백 신뢰 모델 README 명시.
- **프로덕션 포함(E-9)**: 정적 HTML 직접 삽입 시 배포물 잔존 → teraplan은 D-07 ① dev 전용 인라인 플러그인으로 해소(build 산출물 검사), 일반 사용자는 README 안내·T-10.
- **포트 폴백·HTTPS/CSP**: 고정 스니펫 실패 가능 → 배너 실제 포트 안내, HTTPS/CSP는 범위 밖·대안 안내.
- **기존 경로 회귀**: 배너 변경이 CLI(`packages/cli/src/daemon.ts` 데몬 spawn·stderr 요약)·Extension 페어링 흐름에 영향 가능 → CLI·Extension 테스트 무변경 통과로 확인.
- **외부 저장소 변경(teraplan)**: 원복 금지·커밋 금지 지시 → 변경은 `vite.config.ts` dev 전용 인라인 플러그인 1건으로 한정, 사용자 보고.
- **결정 재유입 방지**: vite-plugin을 주 경로로 되돌리거나 페어링 필수 경로를 기본으로 두지 않는다(D-04 보정).
- **원커맨드 대상 설정 자동 패치(T-11)**: 대상 프로젝트 `vite.config.*` 직접 수정·`index.html` 오염 위험 → 기존 `patchViteConfigSource` 멱등 마커(`csspicker:init`)·`vite.config.*`만 패치·`index.html` 무수정·`unsupported`/미존재 시 무수정 안내·Exit 1, 대상 `package.json`·의존성 변경 0건.

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: T-08 데몬 Host localhost/[::1] 허용"]
  S2["Step 2: T-07 데몬 1명령 + script 스니펫 배너"]
  S3["Step 3: T-07 embed 무페어링·자동 재발급·무해화"]
  S4["Step 4: T-05 통합·보안 회귀 (lint/typecheck/test/build)"]
  S5["Step 5: T-06 teraplan vite.config.ts dev 전용 플러그인 실측 → build 잔존 0 → 유지(커밋 금지)"]
  S6["Step 6: T-09 README 원커맨드 우선 + 수동(데몬 1명령 + script 한 줄)"]
  S8["Step 8: T-11 타 프로젝트 원커맨드 온보딩 (vite.config 자동 패치·데몬·dev·브라우저 자동 표시)"]
  R1["zAgent-conformance-reviewer 2-pass (필수 하드)"]
  S7["Step 7 (P2·선택): T-10 csspicker() Vite 플러그인"]

  S1 --> S4
  S2 --> S4
  S3 --> S4
  S4 --> S5
  S5 --> S6
  S6 --> S8
  S8 --> R1
  R1 -.사용자 지시 시.-> S7
```
