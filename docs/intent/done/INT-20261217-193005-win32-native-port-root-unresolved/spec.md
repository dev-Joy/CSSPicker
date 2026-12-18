# Spec: Windows 네이티브 데몬 포트→프로젝트 루트 해석 실패(rootResolutionSource=unresolved)
- Intent: [INT-20261217-193005](intent.md) | Status: active | 작성일: 2026-12-18
- Intent updated_at: 2026-12-18T03:05:06+09:00

## 1. 개요
- **원 요구**: Windows·WSL E2E 크로스 검증(모 intent [INT-20261211-214414](../../done/INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md)의 T-06)에서 발견된 Windows 네이티브 15건 결정적 실패를 결함 intent로 분리 등록한 건이다.
- **문제**: Windows 네이티브에서 데몬이 데브서버 리스닝 포트로부터 프로젝트 루트를 도출하지 못해 `rootResolutionSource=unresolved`가 되고, Windows 네이티브 `pnpm test:e2e` 59건 중 15건이 결정적으로 실패했다(2026-12-17, HEAD 71a3a07, 1회차·단독 재실행·2회차 동일).
- **재실측(2026-12-18, HEAD e875c38, INT-20261217-182318 반영 후, Step 0~3 = T-01~T-04 완료)**:
  - Windows 네이티브 E2E **44 passed / 16 failed**(결정적), 7.6m. WSL Ubuntu-24.04 대조군 **60/60**, 3.8m.
  - 잔여 16건 원인 4종: ① vite 계열 4 fixture 상대경로 인자(`node_modules/vite/bin/vite.js`) → `deriveRootFromCommandLine` null ② Windows PowerShell 2회 호출 지연이 per-call timeout 2,000ms 초과(next 3건의 단독 원인) ③ single-html 정적 서버 node_modules 부재 → derive null ④ `e2e/tests/ui/project-root-candidates.spec.ts` 선택자 Windows 경로 무이스케이프.
  - 원인 ②의 세부: E2E 데몬 임시 `USERPROFILE`이 PS 5.1 모듈 분석 캐시를 무효화(+1s, `PSModuleAnalysisCachePath` 주입 시 복구), 부하 시 정상 환경도 4,066ms 관측, null 결과는 10s 캐시로 연쇄 실패.
- **Step 3 판정(D-05)**: **분기 B** — 실사용 `pnpm dev`·`npm run dev`·`npx vite`·`next dev` 리스닝 CommandLine이 모두 `\node_modules\` 포함 절대경로 → `deriveRootFromCommandLine` 성공. 즉 원인 ①은 하네스 문제. 단 원인 ②는 제품 경로(PowerShell 지연)에도 존재하므로 D-03(A2)으로 하네스+제품 병행 보강을 채택했다.
- **본 intent 해결 범위(D-03·D-04)**: 원인 ①② 해당 **14건**. 원인 ③(→ INT-20261218-030507)·④(→ INT-20261218-030506)는 후속 intent로 분리.
- **확정 결정 이력(intent 미해결 질문 답변, 2026-12-17)**: 결정 ① 182318 완료 후 별도 진행(잔여 실패만 수정) / 결정 ② 실사용 CommandLine 실측으로 하네스·제품 경계 판정 / 결정 ③ next 리스닝 PID·부모-자식 트리 함께 수집 — 셋 모두 T-01~T-04로 이행 완료.
- **인계 지시(새 세션 첫 행동)**: plan Step 4B(T-05 fixture 절대경로) + Step 4B-env(T-08 하네스 env) + Step 4C(T-09 win32 1회 병합·5s) → Step 5(T-06 Windows 14건·WSL 60/60 통합 검증) → Step 6(T-07 결과표·lint). 검증은 Windows clone에 커밋 없이 패치 적용→실행→원복.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - (완료) Step 0~3: 선행 조건·E2E 재실행·CommandLine 실측·판정(T-01~T-04).
  - FR-05 `e2e/fixtures/fixture-registry.ts` viteArgs/nextArgs를 fixture cwd 기반 절대경로로 보정(원인 ①).
  - FR-09 `e2e/fixtures/daemon.ts` win32 시 데몬 env에 `PSModuleAnalysisCachePath` 주입(원인 ②, 하네스).
  - FR-06 `packages/daemon/src/root/os-adapters/win32.ts` PowerShell 호출 2회→1회 병합(`listenerProcessScript`) + win32 전용 `WIN32_QUERY_TIMEOUT_MS = 5_000`, `os-adapters/index.ts` win32 case native에만 적용(원인 ②, 제품).
  - 테스트: `win32.test.ts`·`index.test.ts` 갱신·추가(Q-2(B) 주입 execFile 실패 케이스 포함).
  - `e2e/cross-os-matrix.md` windows 행·실행 기록 갱신(FR-08).
- **Out-of-scope**
  - 원인 ③ single-html 정적 서버 derive null(INT-20261218-030507), 원인 ④ 선택자 Windows 경로 이스케이프(INT-20261218-030506) — D-04.
  - pairing-token ACL(INT-20261217-193006), fixture pnpm 설치(INT-20261217-193007), CLI dev 루트 자동 고정(INT-20261217-230445).
  - `packages/shared/src/constants.ts` `OS_QUERY_TIMEOUT_MS`(2,000ms)·`CwdQuery` 반환형·`source` 값 변경(공개 계약 무변경).
  - null 캐시 TTL 10s(`project-root-resolver.ts` `ORIGIN_CACHE_TTL_MS` 사용처, 182318 소관) 수정.
  - npx 캐시 정적 서버(`npx serve` 등) 루트 오도출 가능성(planner 리스크 R-b, 미실측) — IDEA-20261218-030506으로 캡처.
  - 182318 소관 영역(resolver 힌트 단계·inspect·후보 route·revalidator·shared 스키마·embed UI) 및 INT-20261217-182318 문서 수정, `intent.md`·`INDEX.md` 수정.
  - 원시 증거 scratchpad(`win-run1.json`, `win-run2.json`, `win-rerun-1..15.log`)는 휘발성 — 요약만, 아티팩트는 `D:\e2e\csp-win\e2e\.artifacts\`.

## 3. 영향 시스템 · 모듈 · 데이터
> 인용 기준: HEAD e875c38, researcher ±0행 재실존 확인(드리프트 0).

**E2E fixture 레지스트리 — `e2e/fixtures/fixture-registry.ts` (수정)**
- `:14-22` `FixtureEntry` 타입 — `:18` `cwd`(dev 서버 프로세스 cwd, 절대경로), `:19` `program: 'node'`, `:20` `args: (port: number, nextMode: NextMode) => string[]`(**시그니처 무변경**).
- `:24-31` `viteArgs` — `:25` `'node_modules/vite/bin/vite.js'`(상대경로, 원인 ①).
- `:33-41` `nextArgs` — `:34` `'node_modules/next/dist/bin/next'`(상대경로).
- `:43-93` `FIXTURES` — cwd 정의 `:46,:53,:60,:67,:74`(monorepo는 `apps/web`), single-html `:79-92`(`:85` `join(repoRoot, 'e2e/scripts/serve-static.mjs')` 절대·node_modules 없음 → 원인 ③, 범위 밖).

**E2E 데몬 하네스 — `e2e/fixtures/daemon.ts` (수정)**
- `:31` `startDaemon`, `:32-40` env 객체(`:34` `HOME: options.home`, `:35` `USERPROFILE: options.home`), `:45` spawn `cwd: repoRoot`.
- `e2e/support/paths.ts:36` `isWindows()`.

**OS 어댑터 — `packages/daemon/src/root/os-adapters/` (수정)**
- `win32.ts`: `:8-9` `POWERSHELL_FILE`·`POWERSHELL_BASE_ARGS`(`-NoProfile -NonInteractive -Command`); `:11-16` `Win32CwdQueryDeps`(execFile·timeoutMs?·powershellFile?); `:19-24` `listeningPidScript`·`processInfoScript`(사용처 `win32.ts`·`win32.test.ts`뿐); `:64-76` `deriveRootFromCommandLine`; `:78-82` `Win32ListenerInfo`(pid·name·commandLine, 무변경); `:85-110` `queryWin32Listener`(`:92` `deps.timeoutMs ?? OS_QUERY_TIMEOUT_MS`, `:95`·`:102` execFile 2회); `:112-121` `createWin32CwdQuery`.
- `types.ts:34` `isValidPid`.
- `index.ts`: `:21` `const timeoutMs = options.timeoutMs ?? OS_QUERY_TIMEOUT_MS`(base에 항상 2s 주입 — win32 native 기본값 적용 시 주의), `:22-25` base, `:34-38` win32 case(`native(port) ?? bridge(port)`), `:47-59` `createCwdQuery`(isValidPort, 예외→null).
- `wsl.ts:75` `createWslDaemonCwdQuery`가 `createWin32CwdQuery({ execFile, timeoutMs })`로 timeout을 **명시 전달**(WSL 데몬 interop 경로는 기존 2s 유지됨).
- 테스트: `win32.test.ts:15-43`(`:31`·`:36` `timeout: 2000`, `:39-41` 스크립트 원문 단정), `:97` 상대경로 `deriveRootFromCommandLine('node node_modules\\vite\\bin\\vite.js')` → null; `index.test.ts:17` describe, `:27-51` win32 wslrelay→bridge 폴백(호출 수 `powershell.exe` 2회 + `wsl.exe` 3회 단정), `:53-61` 도구 부재/EACCES/timeout → null.

**계약·resolver (읽기 전용 참조)**
- `packages/shared/src/constants.ts:27` `OS_QUERY_TIMEOUT_MS = 2_000`(무변경), `:28` `ORIGIN_CACHE_TTL_MS`.
- `packages/daemon/src/root/project-root-resolver.ts:145` ttl 기본(`ORIGIN_CACHE_TTL_MS`), `:233` portCache 저장(null 포함 캐시), `:332-344` resolve(포트 → 절대 힌트 → 힌트 상향 탐색 → workspace 교차 확인 → UNRESOLVED).

**결과표 — `e2e/cross-os-matrix.md` (수정)**
- `:18-27` windows 행(현재 7행 `Fail (→ INT-20261217-193005)`·3행 Pass), `:43` windows 실행 기록, `:52` wsl-hybrid 토폴로지 기록, `:53` AC-07 미주장 문구.

**관련 E2E spec(검증 대상)**
- `e2e/tests/core/{dom-move,domirror-gaps,driver.resolution,driver.pipeline,symlink,tanstack-resolution}.spec.ts`, `e2e/tests/ui/project-root-unresolved.spec.ts`, `e2e/tests/single-html/document-target.spec.ts`(원인 ③, 범위 밖), `e2e/tests/ui/project-root-candidates.spec.ts:128-133,138`(원인 ④, 범위 밖).

**명령·환경**
- `packages/daemon` test `vitest run`·typecheck `tsc --noEmit`; 루트 `pnpm lint`(oxlint + lint:invariants + `scripts/verify-docs.mjs`), `pnpm lint:invariants`, `pnpm typecheck:e2e`, `pnpm test:e2e`.
- Windows 실측 clone `D:\e2e\csp-win`(=`/mnt/d/e2e/csp-win`, HEAD e875c38, Win11 10.0.26300, Node v24.20.0, pnpm 10.26.1). WSL Ubuntu-24.04 `/home/e2e/e2e/csp-wsl`(user e2e).

## 4. 기능 요구사항 (FR-n)
- **FR-01 (선행 조건 검증, 완료 T-01)**: INT-20261217-182318 `done`·구현 커밋이 작업 HEAD 조상임을 확인 — 충족.
- **FR-02 (E2E 재실행·잔여 목록화, 완료 T-02)**: HEAD e875c38에서 Windows 네이티브 44 passed/16 failed(결정적), WSL 60/60 기준 수치 확정.
- **FR-03 (CommandLine 실측, 완료 T-03)**: 실사용 `pnpm dev`·`npm run dev`·`npx vite`·`next dev`(turbopack·webpack) 리스닝 PID·트리 CommandLine 수집 — 4종 모두 절대경로·derive 성공.
- **FR-04 (판정 분기, 완료 T-04)**: 분기 B 판정(D-05), 잔여 16건 원인 ①~④ 분류.
- **FR-05 (fixture 기동 인자 절대경로, 원인 ①)**: `fixture-registry.ts`의 `viteArgs`·`nextArgs`가 첫 인자를 각 fixture `cwd` 기준 절대경로(예: `join(cwd, 'node_modules/vite/bin/vite.js')`, `join(cwd, 'node_modules/next/dist/bin/next')`)로 생성하도록 보정한다. `FixtureEntry.args` 시그니처(`:20`)는 변경하지 않으며, 각 엔트리 `args` 클로저가 자신의 cwd를 헬퍼에 전달한다. 나머지 인자(`--host`/`--hostname`·`--port`·`--strictPort`·`--webpack`)는 무변경. single-html 엔트리는 변경하지 않는다.
- **FR-06 (win32 제품 보강, 원인 ②)**:
  - `win32.ts`에 `export const listenerProcessScript = (port: number): string`을 신설해 `Get-NetTCPConnection -LocalPort <port> -State Listen` → `Get-CimInstance Win32_Process`를 **1회 PowerShell 파이프라인**으로 실행하고 `ProcessId, Name, ExecutablePath, CommandLine`을 JSON(`ConvertTo-Json -Compress`)으로 출력한다. `port`는 `isValidPort` 검증 후에만 삽입(정수만).
  - `queryWin32Listener`는 execFile을 **1회**만 호출하고, 결과의 `ProcessId`를 `isValidPid`(`types.ts:34`)로 검증한다(무효 → null). 반환형 `Win32ListenerInfo`(`:78-82`) 무변경, 예외·파싱 실패는 null(예외 전파 금지).
  - 신규 `export const WIN32_QUERY_TIMEOUT_MS = 5_000`을 `win32.ts`에 두고 `queryWin32Listener` 기본 timeout을 `deps.timeoutMs ?? WIN32_QUERY_TIMEOUT_MS`로 한다.
  - `index.ts:34-38` win32 case에서 **native에만** `timeoutMs: options.timeoutMs ?? WIN32_QUERY_TIMEOUT_MS`를 전달한다(`:21` base는 항상 2s가 들어 있으므로 base를 그대로 넘기면 5s가 적용되지 않음). bridge(`createWslBridgeCwdQuery(base)`) timeout은 무변경.
  - 기존 `listeningPidScript`·`processInfoScript`(사용처 `win32.ts`·`win32.test.ts`뿐)는 제거 또는 유지 중 implementer 판단에 맡긴다(유지 시 미사용 export 허용, 제거 시 테스트 동반 정리).
  - `source`는 기존 `'port-process-cwd'` 유지, wslrelay.exe → null(bridge 위임) 동작 유지.
- **FR-07 (범위 제외 기록, 원인 ③④)**: single-html(`document-target.spec.ts`)·`project-root-candidates.spec.ts` 실패 2건은 수정하지 않고, 통합 검증·결과표에서 후속 ID(INT-20261218-030507·INT-20261218-030506)를 사유로 기록한다.
- **FR-08 (결과표 갱신)**: `e2e/cross-os-matrix.md` windows 행(`:18-27`)을 Step 5 결과로 갱신하고 실행 기록(`:43`)에 일시·HEAD·passed/failed·Exit·소요를 추가한다. AC-07 주장 문구(`:53`)는 windows 전 project Pass가 아니므로 **미주장 유지** + 잔여 사유에 후속 ID 기재.
- **FR-09 (하네스 env 보정, 원인 ②)**: `daemon.ts` `startDaemon` env(`:32-40`)에 `isWindows()`(`e2e/support/paths.ts:36`)이고 `process.env.LOCALAPPDATA`가 정의된 경우에만 `PSModuleAnalysisCachePath: process.env.PSModuleAnalysisCachePath ?? join(LOCALAPPDATA, 'Microsoft', 'Windows', 'PowerShell', 'ModuleAnalysisCache')`를 추가하고, 임시 `USERPROFILE`이 PS 5.1 모듈 분석 캐시를 무효화(+1s)한다는 근거 주석을 단다. 비 Windows·`LOCALAPPDATA` 미정의 시 env 무변경.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (회귀 금지)**: WSL Ubuntu-24.04 대조군 60/60 Pass 유지(2026-12-18 기준).
- **NFR-02 (우선순위·가드 불변)**: 루트 해석 우선순위(수동 바인딩 > 포트 cwd > 페이지 힌트 상향 탐색 > workspaceRoot 교차 확인 > unresolved)와 182318 가드(데몬 `process.cwd()` 사용 금지, 홈·파일시스템 루트·홈 조상 확정 금지, 모호 후보 자동 선택 금지)를 위반하지 않는다.
- **NFR-03 (의존 방향·계약)**: AGENTS.md §4-1·§4-2 준수. 본 intent는 공개 계약 변경 없음(shared 무수정).
- **NFR-04 (지연·안전, D-03 수정 문구)**: win32 네이티브 쿼리 타임아웃 5s(`WIN32_QUERY_TIMEOUT_MS`), 그 외 OS·bridge는 기존 `OS_QUERY_TIMEOUT_MS` 2s 유지; shared 상수(`packages/shared/src/constants.ts:27`)·CwdQuery 반환형·source 값 무변경(공개 계약 변경 없음). win32 리스너 조회 PowerShell 호출은 1회, 실패는 null(예외 전파 금지), 신규 외부 도구(handle.exe 등) 도입 금지.
- **NFR-05 (환경 재현)**: 원 실측 2026-12-17, HEAD 71a3a07, Windows 11 Home 10.0.26300 / Node v24.20.0, PowerShell 5.1 via WSL interop, clone `D:\e2e\csp-win`, 대조군 WSL Ubuntu-24.04 59/59. 재실측 2026-12-18, HEAD e875c38, Windows 44 passed/16 failed(7.6m), WSL 60/60(3.8m), pnpm 10.26.1. 재실행 시 실제 HEAD·버전을 결과표에 기록.
- **NFR-06 (문서 위생)**: `pnpm lint`의 `verify-docs` 신규 위반 0(baseline 2026-12-18 측정: 본 spec/plan 재작성 전 r1=2(본 intent 스테일분)·r2~r5=0 → 재작성 후 전 규칙 0 기대).
- **NFR-07 (검증 방식)**: Windows·WSL 검증은 clone에 커밋 없이 패치 적용→실행→원복(신규 파일 생성 회피 권장).

## 6. 인터페이스 · 데이터 스키마
- **확정**: 공개 계약(shared 스키마·HTTP·WS 이벤트·`OS_QUERY_TIMEOUT_MS`) 변경 없음. `CwdQuery` 반환 `{cwd, source:'port-process-cwd'}`, `Win32ListenerInfo { pid; name; commandLine }` 무변경.
- **확정(패키지 내부 export 추가)**: `win32.ts` — `export const WIN32_QUERY_TIMEOUT_MS = 5_000`, `export const listenerProcessScript = (port: number): string`.
- **확정(스크립트 출력 형태)**: 단일 객체 JSON `{"ProcessId":<int>,"Name":"...","ExecutablePath":"...","CommandLine":"..."}`(첫 리스너 1건; 정확한 PowerShell 문구는 implementer 결정, 단 `-ErrorAction Stop`·`Select-Object -First 1`로 단일화하고 `ConvertTo-Json -Compress` 사용 권장).
- **확정(fixture 인자 형태)**: vite `[<cwd>\node_modules\vite\bin\vite.js, --host, 127.0.0.1, --port, N, --strictPort]`, next `[<cwd>\node_modules\next\dist\bin\next, dev, --hostname, 127.0.0.1, --port, N, (--webpack)]`.
- **확정(테스트 기대 CommandLine 형태, pnpm 실측)**:
  - vite: `node   "D:\\x\\app\\node_modules\\.bin\\\\..\\vite\\bin\\vite.js" "--port" "5173"` → `D:\\x\\app`
  - next 자식: `"C:\\Program Files\\nodejs\\node.exe" D:\\x\\app\\node_modules\\.pnpm\\next@16\\node_modules\\next\\dist\\server\\lib\\start-server.js` → `D:\\x\\app`
- **용어**: 하네스 문제 = E2E fixture 기동·환경이 실사용과 달라 생긴 실패. 제품 결함 = 실사용에서도 루트 미확정. 잔여 실패 = HEAD e875c38 Windows 16건.

## 7. 예외 · 엣지 케이스
- **E-01**: 리스너가 `wslrelay.exe`면 native null → bridge 폴백 유지(`index.ts:34-38`). 병합 후 `index.test.ts:27-51` 호출 수는 `powershell.exe` 1회 + `wsl.exe` 3회.
- **E-02**: next 리스닝 PID는 자식(`start-server.js`) — 실측상 `.pnpm\next@16\node_modules\next\...` 경로의 첫 `\node_modules\` 앞이 루트(`D:\x\app`).
- **E-03**: pnpm `.bin\\..` 이중 백슬래시·연속 공백 CommandLine — `splitCommandLine`(큰따옴표 묶음)·`deriveRootFromCommandLine`가 처리해야 함(테스트로 고정).
- **E-04**: PowerShell 결과가 빈 출력·배열·`ProcessId` 비정수/0/음수 → null.
- **E-05**: 주입 execFile 실패(ENOENT/EACCES/ETIMEDOUT) → native null → bridge 시도 → bridge도 실패 시 null, 예외 미전파(Q-2(B) 케이스).
- **E-06**: WSL 데몬 interop 경로(`wsl.ts:75`)는 timeout을 명시 전달하므로 2s 유지 — 5s 기본값 변경의 파급 없음.
- **E-07**: `LOCALAPPDATA` 미정의 Windows 또는 사용자 지정 `PSModuleAnalysisCachePath` 존재 → 각각 미주입 / 기존 값 우선.
- **E-08**: 모노레포 cwd `apps/web` — 절대경로 인자 루트가 앱 디렉터리로 도출됨(symlink.spec 기대값과 대조).
- **E-09**: 도출 루트가 드라이브 루트·홈·홈 조상이면 `cwd-root-guard.ts` 가드 거부 유지.
- **E-10**: null 결과 10s 캐시(`project-root-resolver.ts:233`) — 5s 타임아웃 내 성공 시 null 캐시 연쇄 해소, 캐시 정책 자체는 범위 밖.
- **E-11**: Windows 비결정(flaky) 실패는 단독 재실행 1회로 판정, 비결정 건은 범위 밖으로 기록.

## 8. 수용 기준 (AC-n)
- **AC-01 (Step 0, 충족)**: 182318 done·커밋 조상 확인 증거 기록(T-01).
- **AC-02 (Step 1, 충족)**: HEAD e875c38 Windows 44 passed/16 failed·WSL 60/60·잔여 목록(T-02).
- **AC-03 (Step 2, 충족)**: 실사용 4종 + next 2모드 + fixture 대조군 CommandLine 실측 표(T-03).
- **AC-04 (Step 3, 충족)**: 분기 B 판정·원인 ①~④ 근거 기록(T-04, D-05).
- **AC-05 (분기 A)**: 비해당 — D-05로 분기 B 확정.
- **AC-06 (통합 검증)**: Windows 네이티브 `CSSPICKER_E2E_OS=windows pnpm test:e2e` 전체 1회에서 잔여 16건 중 원인 ①② **14건 Pass**(실패는 원인 ③④ 2건만 — INT-20261218-030507·INT-20261218-030506 기재) + WSL Ubuntu-24.04 `pnpm test:e2e` **60/60** 회귀 없음.
- **AC-07 (정적·단위 검증)**: `pnpm --filter @csspicker/daemon test`·`pnpm --filter @csspicker/daemon typecheck`·`pnpm lint:invariants`·`pnpm typecheck:e2e` exit 0. 테스트 내용:
  - `win32.test.ts:15-43` 갱신: execFile **1회**·`timeout: 5000`·`listenerProcessScript(5173)` 원문 단정.
  - 신규: pnpm 실측 vite 형태 → `D:\\x\\app`, next 자식 형태 → `D:\\x\\app`.
  - 유지: `:97` 상대경로 null, 주입(스크립트 삽입) 방지·wslrelay·node_modules 없음·가드 케이스.
  - `index.test.ts:27-51` 호출 수 갱신(`powershell.exe` 1회), 신규 Q-2(B) "주입 execFile 실패 → bridge 폴백 → null" 케이스.
- **AC-08 (결과표)**: `e2e/cross-os-matrix.md` windows 행(`:18-27`)·실행 기록(`:43`) 갱신, `:53` AC-07 문구는 미주장 유지 + 잔여 사유 후속 ID(INT-20261218-030507·INT-20261218-030506) 기재.
- **AC-09 (문서 위생)**: `pnpm lint` exit 0, `verify-docs` 신규 위반 0.
- **AC-10 (하네스 env)**: `daemon.ts` 변경이 FR-09 조건부 주입·근거 주석을 충족하고 비 Windows에서 env 키 미추가(코드 리뷰 + `pnpm typecheck:e2e` exit 0), Windows next 3건(`driver.pipeline`·`driver.resolution` next-turbopack/webpack) Pass로 효과 확인.

## 9. 가정과 리스크
- **결정 기록**:
  - D-01: 결함 3건(A 루트 해석 / B pairing-token ACL / C fixture pnpm 설치) 별도 intent 분리 — 근거: 사용자 지시 / 폐기 대안: 단일 intent.
  - D-02: INT-20261217-182318과 부분 중복이나 별도 등록·상호 참조는 본 intent 쪽에만 — 근거: 182318은 크로스 OS 한정 / 폐기 대안: 182318 범위 확장.
  - D-03(A2): 원인 ② 하네스+제품 병행 — `daemon.ts` `PSModuleAnalysisCachePath` 주입 + `win32.ts` 1회 병합 + win32 전용 5s — 근거: 하네스 단독은 실사용 부하 4,066ms 미해소, shared 상수 상향은 전 OS 계약 파급 / 폐기 대안: A1 env 주입만, A3 shared `OS_QUERY_TIMEOUT_MS` 전역 상향.
  - D-04(B2): 원인 ③④는 후속 intent(INT-20261218-030507·INT-20261218-030506) 분리, 본 intent 14건 — 근거: 원인·수정 경계 상이 / 폐기 대안: B1 16건 전건 해결.
  - D-05: Step 3 분기 B — 근거: planner 실측(FR-03) / 폐기 대안: 분기 C(제품 도출 로직 보강).
  - 결정 ①②③: §1 참조(2026-12-17 답변, 이행 완료).
- **가정**
  - A-01: 원인 ①② 보정만으로 14건이 Pass한다(원인 분류는 T-04 실측 기반, Step 5로 확인).
  - A-02: 공개 계약 변경 없이 해결 가능하다(D-03으로 확정).
  - A-03: 1회 병합 스크립트가 2회 호출 대비 지연을 줄이며 5s 안에서 완료된다(부하 4,066ms 관측 기준).
- **리스크**
  - R-01: 라인 드리프트 — HEAD e875c38 기준 인용, 이후 커밋 시 재확인.
  - R-02: 5s 타임아웃은 null 판정까지 최대 지연을 늘림(실패 경로 지연 2s×2 → 5s×1). 허용 범위로 판단(D-03).
  - R-03: **범위 재산정** — resolver·shared 스키마 변경이 필요해지면 AGENTS.md §4-2 순서 + Tier 3·§A 3호 ② 상향 + 사용자 승인(규칙 4 ④). 착수 중 감지 시 중단·보고.
  - R-04: null 캐시 TTL 10s(`project-root-resolver.ts:145,233`, 182318 소관)는 무수정 — 일시 실패 시 10s 연쇄는 잔존 가능.
  - R-05: npx 캐시 정적 서버 루트 오도출(R-b, 미실측) — IDEA-20261218-030506, 범위 밖.
  - R-06: Windows clone 재설치 시 fixture 설치 실패(INT-20261217-193007) 재발 가능 — 해당 project `환경 미충족` 분리 기록.
  - R-07: `PSModuleAnalysisCachePath` 주입이 실사용 환경과 하네스 차이를 숨길 수 있음 — 제품 측 1회 병합·5s로 실사용 경로를 별도 보강(D-03)해 상쇄.
- **intent 결함 기록**: intent `- 참조:`의 `fixture-registry.ts:24-41`·single-html `:84-90`은 HEAD e875c38에서 각각 `:24-41`(유효)·`:79-92`(엔트리 범위, `:85` 인자)로 확인. `wsl.ts:37-50` 인용은 실제 함수 `:27-57` 내부. intent 수정 금지로 본 spec 라인을 사용.

**인계 충실성 대조표 (11범주)**

| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 Step 표 머리 | 반영 |
| ② 문제·영향 | `## 문제`(재실측·원인 ①~④) | §1·§3 | §5 | 반영 |
| ③ 제안 결과 | `## 제안 결과`(14건·5s·1회 병합) | §4 FR-05·06·09·§8 AC-06 | §3·§4 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·범위 추가 대상 파일·`- 참조:` | §3(researcher ±0행) | §2 | 반영 |
| ⑤ 제약·불변 계약 | `## 제약`(공개 계약 무변경·1회 호출) | §5 NFR-01~04·§6 | §1·§5 | 반영 |
| ⑥ 결정 D-n·근거·폐기 대안 | `- D-01`~`- D-05` | §9 결정 기록·§1 | §5 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope·§9 R-04·R-05 | §5 | 반영 |
| ⑧ 용어·기각 접근 | D-03 A1/A3·D-04 B1·D-05 분기 C | §6 용어·§9 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` 4줄 | §1·§5 NFR-05·§3 명령·환경 | §2 Step 5·§4 | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문`(3건 답변) | §9 가정·리스크·§10 | §5 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:`(2026-12-18 갱신) | §1 인계 지시 | §3·§6 | 반영 |

- 원문 보존: 수치(59·15·16·14·44·60·2,000ms·4,066ms·5_000·10s·7.6m·3.8m)·명령(`CSSPICKER_E2E_OS=windows pnpm test:e2e` 등)·`경로:라인`(researcher ±0행)·버전(Windows 11 Home 10.0.26300, Node v24.20.0, pnpm 10.26.1, PowerShell 5.1)·해시(71a3a07, e875c38) 원문 유지.
- 모의 독해: 새 세션이 spec/plan만으로 T-05·T-08·T-09 구현 → Step 5 통합 검증 → Step 6 결과표까지 실행 가능 — 통과.

## 10. 미해결 질문 (Open questions)
- [x] Q-1: 분기 B(하네스 문제) 판정 시 보정 수단은? — 선택지: (A) `fixture-registry.ts` 기동 인자를 절대경로로 변경 / (B) `pnpm`/`npm run dev` 셸 경유 기동 / (C) win32 도출에 cwd 대체 수단 도입. 권장안: (A). → 답변: (A) `fixture-registry.ts` 기동 인자를 절대경로로 변경 — 실사용 CommandLine과 일치, 최소 diff (2026-12-17). 2026-12-18 보정: 원인 ①은 (A)로 처리하되 "데몬 무변경" 전제는 D-03(원인 ② 제품 보강)으로 대체됨.
- [x] Q-2: WSL 미설치 Windows에서 bridge(`wsl.exe`) 폴백 동작 검증을 범위에 넣을까? — 선택지: (A) 범위 외 / (B) `index.ts` 체인을 수정하는 경우에만 주입 execFile 실패 단위 테스트로 검증. 권장안: (B). → 답변: (B) 범위 내 조건부 — 실장비 검증은 범위 외 (2026-12-17). 2026-12-18 적용: D-03으로 `index.ts` win32 case를 수정하므로 AC-07의 "주입 execFile 실패 → bridge 폴백 → null" 케이스가 발동됨.
- 없음 (신규 미해결 질문 없음 — `listeningPidScript`/`processInfoScript` 제거·유지는 implementer 판단 허용 사항)
