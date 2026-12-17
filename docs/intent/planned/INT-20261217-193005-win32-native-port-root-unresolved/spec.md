# Spec: Windows 네이티브 데몬 포트→프로젝트 루트 해석 실패(rootResolutionSource=unresolved)
- Intent: [INT-20261217-193005](intent.md) | Status: planned | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T19:54:30+09:00

## 1. 개요
- **원 요구**: Windows·WSL E2E 크로스 검증(모 intent [INT-20261211-214414](../../done/INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md) T-06)에서 발견된 Windows 네이티브 15건 결정적 실패를 결함 intent로 분리 등록한 건이다.
- **문제**: Windows 네이티브에서 데몬이 데브서버 리스닝 포트로부터 프로젝트 루트를 도출하지 못해 `rootResolutionSource=unresolved`가 되고, Windows 네이티브 `pnpm test:e2e` 59건 중 15건이 결정적으로 실패한다(1회차·단독 재실행·2회차 동일, HEAD 71a3a07 실측).
- **근본 가설(미판정)**: `win32.ts`는 Win32_Process에 cwd가 없어 CommandLine의 `\node_modules\` 포함 절대경로 인자에서만 루트를 도출한다. E2E fixture는 `node node_modules/vite/bin/vite.js` 등 상대경로 인자 + cwd로 기동하므로 null → (HEAD 9a948f0 기준) UNRESOLVED. 실사용 기동(`pnpm dev` 등)에서도 상대경로인지(제품 결함) 아닌지(하네스 문제)는 실측 전이다.
- **확정 결정(intent 미해결 질문 답변, 2026-12-17)**:
  - 결정 ①: INT-20261217-182318 완료 후 별도 진행 — 182318 완료 시점에 Windows 네이티브 E2E를 재실행해 **잔여 실패만** 본 intent에서 수정(동일 resolver 동시 수정 충돌 회피).
  - 결정 ②: 착수 첫 태스크에서 Windows `pnpm dev`·`npm run dev`·`npx vite`·`next dev`로 기동한 리스닝 프로세스 CommandLine 수집 → 절대경로면 하네스 문제, 상대경로면 제품 결함.
  - 결정 ③: 같은 태스크에서 next-turbopack·next-webpack 리스닝 PID와 부모-자식 트리 CommandLine 수집.
- **현재 상태(spec 작성 시점 확인)**: INT-20261217-182318은 커밋 `61ede18`(feat: 프로젝트 루트 자동 확정 …)·`a50688c`(완료 전이)로 `docs/intent/done/`에 있으며 HEAD는 `6dd6791`이다. 단, 182318 `result.md`는 "Windows/WSL 실제 OS 경계 E2E 미실행(Linux 환경)"을 알려진 제약으로 기록했으므로 Windows 잔여 실패 여부는 본 intent Step 1 재실행으로만 판정한다.
- **인계 지시(새 세션 첫 행동)**: plan Step 0(선행 조건 재검증) → Step 1(182318 반영 HEAD에서 Windows 네이티브 E2E 재실행·잔여 실패 목록화) → Step 2(CommandLine 실측) → Step 3(판정 분기) 순서. 잔여 실패 0건이면 코드 diff 0으로 종결한다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - 선행 조건 확인: 182318 `done` 전이·커밋이 HEAD 조상에 포함됐는지 검증.
  - 182318 반영 HEAD에서 Windows 네이티브 `CSSPICKER_E2E_OS=windows pnpm test:e2e` 재실행(보존 clone `D:\e2e\csp-win`(=`/mnt/d/e2e/csp-win`) 갱신) 및 잔여 실패 목록화.
  - 실사용 기동 CommandLine·PID 트리 실측(결정 ②③) 및 판정 기록(하네스 / 제품 / 잔여 0건).
  - 판정 분기별 수정 — 후보는 **182318이 건드리지 않는 영역**으로 한정:
    - `packages/daemon/src/root/os-adapters/win32.ts` 도출 로직(+ `win32.test.ts`)
    - `packages/daemon/src/root/os-adapters/index.ts` win32 체인(+ `index.test.ts`)
    - `e2e/fixtures/fixture-registry.ts` 기동 인자
  - `e2e/cross-os-matrix.md` windows 행 갱신(및 AC-07 주장 문구 조건부 갱신 — §8 AC-08).
- **Out-of-scope**
  - pairing-token ACL 노출 창(INT-20261217-193006), fixture pnpm 설치 실패(INT-20261217-193007).
  - 182318 소관 영역 재설계: resolver 힌트 단계·inspect·후보 route, `project-root-revalidator.ts`, shared 스키마(`page-hint-walkup`·`ProjectRootCandidateSchema`), embed 배지·후보 UI. 필요 시 §9 리스크(범위 재산정)로 처리.
  - INT-20261217-182318 문서 수정, `intent.md`·`INDEX.md` 수정.
  - CLI dev 실행 시 루트 자동 고정(INT-20261217-230445, planned) — 별 intent.
  - 원시 증거 scratchpad(`win-run1.json`, `win-run2.json`, `win-rerun-1..15.log`)는 휘발성 — 요약만, 아티팩트는 `D:\e2e\csp-win\e2e\.artifacts\`.

## 3. 영향 시스템 · 모듈 · 데이터
> 인용 기준: 변경 없는 파일은 HEAD 9a948f0 = HEAD 6dd6791 동일 라인. 182318 커밋(61ede18)으로 드리프트한 파일은 아래 드리프트 표의 6dd6791 라인을 본문에서 사용한다.

**드리프트 표 (HEAD 9a948f0 → HEAD 6dd6791, 커밋 61ede18 반영)**

| 파일 | 9a948f0 | 6dd6791 | 비고 |
| :--- | :--- | :--- | :--- |
| `packages/daemon/src/root/project-root-resolver.ts` | `:214-220` resolve 포트 → `fromAbsoluteHints`(`:215-217`) → `:220` cross-check or UNRESOLVED | `:332-344` (`:332` fromPortQuery, `:333-337` fromAbsoluteHints, `:338-343` 힌트 단계 신규, `:344` cross-check or UNRESOLVED) | 포트 null 시 `page-hint-walkup` 단계 삽입 |
| 동 파일 우선순위 주석 | `:17-18` | `:19-20` | `page-hint-walkup` 추가 |
| `packages/daemon/src/pipeline/change-pipeline.ts` | `:258-259` / `:578-581` / `:594-601` | `:276-277` / `:604-607` / `:620-627` | 내용 동일·라인 이동 |
| `packages/daemon/src/anchor/code-anchor-verifier.ts` | `:981-989` | `:982-990` | 1줄 추가로 이동 |
| `packages/embed/components/QueueItemRow.tsx` | `:73` rootUnresolved | `:91` rootUnresolved, `:142` `data-warning="project-root-unresolved"` | 배지 data-warning 추가 |
| `packages/shared/src/schemas/verification.ts` | `:4-12` 7값 enum | `:4` enum 시작, `:7` `'page-hint-walkup'`(8값) | 182318 계약 변경 |
| intent 내 `wsl.ts:37-50` 인용 | — | 실제 함수 `:27-57` 내부 | 인용 범위 보정 |
| 변경 없음 | `root/os-adapters/*`, `root/cwd-root-guard.ts`, `isolation/workspace-isolation-filter.ts`, `path/*`, `e2e/fixtures/*`, `e2e/tests/core/*`, `e2e/tests/single-html/*`, `e2e/tests/ui/project-root-unresolved.spec.ts`, `scripts/*`, `e2e/cross-os-matrix.md` | 동일 | `git diff --quiet 9a948f0 HEAD` 확인 |

**OS 어댑터 (수정 후보)**
- `packages/daemon/src/root/os-adapters/index.ts:31-44` `switch(runtime)`; win32 `:34-39` — `:35` `native=createWin32CwdQuery(base)`, `:36` `bridge=createWslBridgeCwdQuery(base)`, `:38` `(await native(port)) ?? bridge(port)`; `:41` wsl→`createWslDaemonCwdQuery`; `:43` linux→`createLinuxCwdQuery`; `:47-58` `createCwdQuery`(isValidPort, 예외→null).
- `packages/daemon/src/root/os-adapters/win32.ts`: `:4-6` 주석(Win32_Process cwd 없음, CommandLine `\node_modules\` 경로, 실패 null, wslrelay null); `:8-9` `powershell.exe -NoProfile -NonInteractive -Command`; `:19-20` listeningPidScript `Get-NetTCPConnection -LocalPort -State Listen` OwningProcess; `:23-24` processInfoScript `Get-CimInstance Win32_Process` Name/ExecutablePath/CommandLine `ConvertTo-Json`; `:50-59` splitCommandLine(큰따옴표만); `:61` `ABSOLUTE_WINDOWS_PATH` `/^(?:[A-Za-z]:[\\/]|[\\/]{2}[^\\/]+[\\/])/`; `:64-76` deriveRootFromCommandLine(`:66` `--x=` 제거, `:67-69` 비절대 skip, `:70-73` node_modules 앞 slice, `:75` null); `:85-110` queryWin32Listener(execFile `:95`,`:102`, 예외 null `:107-108`); `:112-121` createWin32CwdQuery(`:116-117` info null/wslrelay → null, `:119-120` `{cwd, source:'port-process-cwd'}`).
- `packages/daemon/src/root/os-adapters/wsl.ts:27-57` createWslBridgeCwdQuery(`wsl.exe -e` ss→lsof→`readlink /proc/<pid>/cwd`→`wslpath -w`; null `:38-39`,`:47-48`,`:51-52`,`:55`); `:67-89` createWslDaemonCwdQuery.
- `packages/daemon/src/root/os-adapters/linux.ts:114-131`(lsof→ss→/proc/net/tcp `:121-124`), `:102-112` readProcCwd, `:129` source `port-process-cwd`.
- 테스트: `win32.test.ts:15`, `:45` wslrelay, `:54` node_modules 없음, `:68` 주입 가드, `:89-98` derive(`:97` `deriveRootFromCommandLine('node node_modules\\vite\\bin\\vite.js')` → null); `index.test.ts:27` win32→bridge 폴백; `wsl.test.ts:18,:40,:64,:73,:97`; `linux.test.ts:40-100`.

**Resolver (182318 소관 — 읽기 전용 참조, HEAD 6dd6791)**
- `packages/daemon/src/root/project-root-resolver.ts`: `:35` `sourcePathHints`; `:103-116` sourceHintToRuntimePath(`:109` project-relative 힌트 drop); `:166-175` 수동 바인딩; `:177` fromAbsoluteHints; `:204` fromPortQuery(`:222` isFallbackEligibleCwd); `:237-285` fromSourcePathHints(`:268` isFallbackEligibleCwd); `:286-293` resolutionFromHintCandidates(후보 1개일 때만 `page-hint-walkup`); `:295` fromWorkspaceCrossCheck; `:318-345` resolve; `:346-392` inspect.
- 결과: win32 네이티브 포트 null 시 힌트 단계(`:338-343`)가 실행된다(코드 경로상). `packages/daemon/src/path/wsl-path-bridge.ts:67-70` win32 런타임은 abs-win·unc 통과, abs-posix만 변환 → 페이지가 `C:/...` 또는 `/@fs/C:/...` 절대 힌트를 보낼 때만 유효(`bundler-path-normalizer.ts:52-54`, `:89-90`; 비 `/@fs/` HTTP URL은 상대화 `:92-95`).
- 힌트 생성: `packages/embed/lib/edit-store/types.ts:227-259`, `:264-265`; shared `pending-change.ts:33-36`, `constants.ts:47-48`(16개·1024자); `change-pipeline.ts`(HEAD 6dd6791) `:115` 입력 `sourcePathHints`, `:586-591` resolve 호출에 힌트 전달, `:787-804` revalidate 경로 힌트 전달.
- `packages/daemon/src/root/project-root-revalidator.ts`(신규 137줄, 수동 바인딩 변경 시 재검증 `:12-13`, `:37-90`) — 자동 해석 개선 아님.

**하위 증상 위치 (HEAD 6dd6791)**
- `packages/daemon/src/pipeline/change-pipeline.ts:276-277`(projectRoot undefined → `'unknown'`), `:604-607`(projectRoot 없으면 후보 `[]`), `:620-627`(file-not-found 판정).
- `packages/daemon/src/anchor/code-anchor-verifier.ts:982-990` 앵커 file-not-found/ambiguous.
- `packages/daemon/src/isolation/workspace-isolation-filter.ts:577-579,602-604,653-679` workspaceRoot 지정 list 제외; 모호 자동 선택 금지 `:601-605`.
- `packages/embed/components/QueueItemRow.tsx:91`, `:142` '루트 미확정' 배지.

**E2E fixture (수정 후보)**
- `e2e/fixtures/fixture-registry.ts:19` program `'node'`; `:24-31` viteArgs `node_modules/vite/bin/vite.js --host 127.0.0.1 --port N --strictPort`(상대경로); `:33-41` nextArgs `node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port N` + webpack 시 `--webpack`(`:40`), turbopack 기본(`e2e/fixtures/fixture-server.ts:33`); 엔트리 shadcn `:44-50`, next16 `:51-57`, mui `:58-64`, tanstack `:65-71`, monorepo `:72-78`(cwd `apps/web` `:74`), single-html `:80-92`(args `join(repoRoot,'e2e/scripts/serve-static.mjs')` 절대·node_modules 없음 → null, `:84-90`).
- spawn: `e2e/fixtures/fixture-server.ts:31-34` spawnManaged; `e2e/fixtures/process-group.ts:54-62` `spawn(command,args,{cwd,env,stdio,detached:!windows})` shell 미지정(false); `:114` `taskkill /T`. `e2e/scripts/serve-static.mjs:15` `resolve(process.cwd())`(e2e 스크립트).
- `e2e/support/paths.ts:17-19` `CSSPICKER_E2E_OS`.

**실패 15건 위치 (HEAD 9a948f0 = 6dd6791)**
- `e2e/tests/core/dom-move.spec.ts:100`; `e2e/tests/core/domirror-gaps.spec.ts:84,105,159,225,264,414`; `e2e/tests/core/driver.pipeline.spec.ts:37`(next-webpack); `e2e/tests/core/driver.resolution.spec.ts:33` ×3; `e2e/tests/core/symlink.spec.ts:49`(`rootResolutionSource=unresolved reason=file-not-found candidateFiles=[]`); `e2e/tests/core/tanstack-resolution.spec.ts:58`; `e2e/tests/ui/project-root-unresolved.spec.ts:92`; `e2e/tests/single-html/document-target.spec.ts:36`.
- project별: shadcn, next-turbopack, next-webpack, monorepo, tanstack-start, ui-shadcn, single-html Fail / isolation·path-normalization·mui Pass.
- 182318이 `e2e/tests/ui/project-root-candidates.spec.ts`(196줄) 신규 추가 → 전체 E2E 건수 기준 59 → 60(Step 1에서 Windows·WSL 기준 수치 재확정).

**가드·불변 규칙**
- `packages/daemon/src/root/cwd-root-guard.ts:20-60`(드라이브 bare `:26-29`, UNC 루트 `:31`, 비절대 `:34`, FS·드라이브 루트 `:41-46`, 홈·조상 `:48-55`).
- `scripts/verify-invariants.mjs:316` 스캐너, `:327-328`·`:346-347` no-process-cwd, `:337` 테스트 제외, `:35` CLI 예외.

**명령·환경**
- `packages/daemon/package.json:19-25`(typecheck `tsc --noEmit`, test `vitest run`); 루트 `package.json` lint `:14`, lint:invariants `:15`, typecheck `:19`, test `:20`, test:e2e:core `:23`, test:e2e `:24`, typecheck:e2e `:25`.
- 보존 clone `/mnt/d/e2e/csp-win`(=`D:\e2e\csp-win`) HEAD 71a3a07, `e2e/.artifacts` 보존, shadcn node_modules 설치됨. WSL 대조군 clone: Ubuntu-24.04 `~/e2e/csp-wsl`.
- 결과표 `e2e/cross-os-matrix.md:18-27` windows 행(Fail → INT-20261217-193005 7행·Pass 3행), `:53` AC-07 미주장 문구.

## 4. 기능 요구사항 (FR-n)
- **FR-01 (선행 조건 검증)**: 착수 시 INT-20261217-182318이 `docs/intent/done/`에 있고 구현 커밋(61ede18)이 작업 HEAD의 조상임을 확인한다. 미충족이면 이후 Step을 차단한다.
- **FR-02 (E2E 재실행·잔여 목록화)**: 182318 반영 HEAD로 보존 clone `D:\e2e\csp-win`을 갱신(의존성 재설치 포함)하고 Windows 네이티브 `CSSPICKER_E2E_OS=windows pnpm test:e2e`를 실행한다. 실패 건은 단독 재실행 1회로 결정성을 확인하고, 잔여 실패마다 `spec:line`·project·`rootResolutionSource`·`reason`·관측 힌트 유무를 목록화한다.
- **FR-03 (CommandLine 실측, 결정 ②③)**: Windows 네이티브에서 `pnpm dev`·`npm run dev`·`npx vite`·`next dev`(turbopack 기본·`--webpack`)로 기동한 데브서버의 **리스닝 PID**(`Get-NetTCPConnection -LocalPort -State Listen`)와 해당 PID 및 부모-자식 트리(Win32_Process `ParentProcessId`) 각 노드의 `Name`·`ExecutablePath`·`CommandLine`을 수집하고, 리스닝 PID CommandLine에 대한 `deriveRootFromCommandLine` 결과(루트/null)를 함께 기록한다. E2E fixture 기동(`node node_modules/...` 상대경로) CommandLine도 대조군으로 기록한다.
- **FR-04 (판정 분기)**: FR-02·FR-03 결과로 아래 중 하나를 판정·기록한다.
  - **분기 A (잔여 0건)**: 182318 반영으로 15건 모두 Pass → 코드 diff 0으로 종결(결과표만 갱신).
  - **분기 B (하네스 문제)**: 잔여 실패가 있고 실사용 기동 리스닝 PID CommandLine이 `\node_modules\` 포함 절대경로(=`deriveRootFromCommandLine` 루트 도출 성공)
  - **분기 C (제품 결함)**: 잔여 실패가 있고 실사용 기동 리스닝 PID CommandLine이 상대경로 등으로 도출 null
  - 혼재(기동 방식별로 결과가 다름) 시 하나라도 실사용 도출 null이면 분기 C로 판정한다.
- **FR-05 (분기 B 보정)**: 잔여 실패 project의 fixture 기동을 실사용 형태와 동일한 CommandLine(절대경로 인자)이 되도록 `e2e/fixtures/fixture-registry.ts` 기동 인자만 보정한다(보정 수단은 §10 Q-1). 데몬 코드는 변경하지 않는다.
- **FR-06 (분기 C 보정)**: `win32.ts` 도출 로직 및/또는 `index.ts` win32 체인을 보강해, 실사용 기동에서 리스닝 포트→프로젝트 루트를 확정한다(`source`는 기존 `'port-process-cwd'` 유지 — 신규 source 값 금지, §6). 보강은 가드(`cwd-root-guard.ts`)·no-process-cwd 불변 규칙을 통과해야 하며, `win32.test.ts`에 실측 CommandLine 형태별 케이스를 추가한다(`:97` 기존 null 케이스는 의미 변경 시 사유와 함께 갱신).
- **FR-07 (single-html 등 node_modules 없는 기동)**: `single-html`(serve-static.mjs, node_modules 없음)이 잔여 실패로 남으면 분기 판정과 별도로 원인(힌트 부재 vs 포트 도출 null)을 기록하고, 분기 B/C의 허용 수정 범위 안에서만 해결한다. 범위 밖 수정이 필요하면 §9 범위 재산정 리스크로 중단·보고한다.
- **FR-08 (결과표 갱신)**: `e2e/cross-os-matrix.md` windows 행(`:18-27`) 결과를 재실행 결과로 갱신하고 실행 요약(일시·HEAD·passed/failed·Exit·소요)을 추가한다. AC-07 주장 문구(`:53`)는 AC-08 조건에 따라서만 갱신한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (회귀 금지)**: WSL Ubuntu-24.04 대조군 전체 Pass 유지(9a948f0 기준 59/59; 182318 신규 spec 포함 기준은 Step 1에서 재확정).
- **NFR-02 (우선순위·가드 불변)**: 루트 해석 우선순위(수동 바인딩 > 포트 cwd > 페이지 힌트 상향 탐색 > workspaceRoot 교차 확인 > unresolved, resolver `:19-20`)와 182318 가드(데몬 `process.cwd()` 사용 금지, 홈·파일시스템 루트·홈 조상 확정 금지, 모호 후보 자동 선택 금지)를 위반하지 않는다.
- **NFR-03 (의존 방향·계약)**: AGENTS.md §4-1 패키지 의존 방향, §4-2 공유 계약 변경 순서(core spec §6 선행 → `packages/shared`)를 따른다. 본 intent는 계약 변경 없음을 전제한다.
- **NFR-04 (지연·안전)**: win32 쿼리 추가 시 PowerShell 호출 수·타임아웃을 기존 `queryWin32Listener` 수준으로 유지하고 실패는 null(예외 전파 금지) 동작을 보존한다. 신규 외부 도구(handle.exe 등) 도입 금지(도입 필요 시 사용자 승인 + `THIRD_PARTY_NOTICES.md`).
- **NFR-05 (환경 재현)**: 실측 환경 원문 — 2026-12-17, Windows 11 Home 10.0.26300 / Node v24.20.0, PowerShell 5.1 via WSL interop, clone `D:\e2e\csp-win`, 대조군 WSL Ubuntu-24.04. 재실행 시 실제 HEAD·버전을 결과표에 기록한다.
- **NFR-06 (문서 위생)**: `pnpm lint`의 `verify-docs` 신규 위반 0(baseline: 2026-12-17 측정 `r4=14`, 전부 INT-20261217-230445 소속 기존 위반).

## 6. 인터페이스 · 데이터 스키마
- **확정**: 공개 계약(shared 스키마·HTTP·WS 이벤트) 변경 없음. `CwdQuery` 반환 형태 `{cwd, source:'port-process-cwd'}`(`win32.ts:119-120`)와 `ProjectRootResolutionSourceSchema`(HEAD `verification.ts:4`, 8값)를 그대로 사용한다.
- **확정**: 실측 기록 형식(Step 2 산출, plan 산출 경로에 기록) — 행 단위 `기동 방식 | fixture | 리스닝 PID | 노드(PID·Name·ExecutablePath·CommandLine) 트리 | derive 결과 | 판정`.
- **초안(분기 C 한정)**: `win32.ts` 내부 export 함수 시그니처(예: `deriveRootFromCommandLine`) 확장 또는 내부 헬퍼 추가는 패키지 내부 변경으로 한정한다. 새 `source` 값·shared 타입 변경이 필요해지면 §9 R-03에 따라 중단·범위 재산정.
- **용어**: 하네스 문제 = E2E fixture 기동 방식이 실사용과 달라 생긴 실패. 제품 결함 = 실사용 기동에서도 루트 미확정. 잔여 실패 = 182318 반영 HEAD에서의 Windows 실패.

## 7. 예외 · 엣지 케이스
- **E-01**: 리스닝 프로세스가 `wslrelay`(WSL 데브서버)면 기존대로 native null → bridge 폴백(`index.ts:38`, `win32.ts:116-117`).
- **E-02**: next-turbopack/webpack은 리스닝 PID가 부모(`next dev`)가 아닌 자식 프로세스일 수 있음 — 리스닝 PID의 CommandLine만 1차 근거, 트리는 판정 보조(결정 ③).
- **E-03**: pnpm `.cmd` 셸 경유 시 `cmd.exe`→`node` 다단 트리 — 리스닝 노드 CommandLine 형태가 판정 기준.
- **E-04**: CommandLine에 공백·따옴표·`--x=` 형태 인자 — `splitCommandLine`(큰따옴표만, `:50-59`)·`:66` 처리 한계 확인.
- **E-05**: node_modules 없는 기동(single-html, serve-static.mjs 절대경로) — 포트 도출 null이 정상일 수 있음(FR-07).
- **E-06**: 모노레포(`apps/web` cwd, `fixture-registry.ts:74`) — 도출 루트가 워크스페이스 루트인지 앱 루트인지(symlink.spec 기대값과 대조).
- **E-07**: WSL 미설치 Windows에서 bridge(`wsl.exe`) 지연·오탐 — §10 Q-2.
- **E-08**: 도출 루트가 드라이브 루트·홈·홈 조상이면 가드가 거부해야 함(`cwd-root-guard.ts:41-55`).
- **E-09**: 잔여 실패가 Windows 특유 비결정(flaky)으로 보이면 단독 재실행 1회 결과로 결정성 판정, 비결정 건은 본 intent 범위 밖으로 기록.

## 8. 수용 기준 (AC-n)
- **AC-01 (Step 0)**: `git merge-base --is-ancestor 61ede18 HEAD` exit 0, `docs/intent/done/INT-20261217-182318-*/` 존재 — 증거 기록.
- **AC-02 (Step 1)**: 182318 반영 HEAD(해시 기록)에서 Windows 네이티브 `CSSPICKER_E2E_OS=windows pnpm test:e2e` 1회 + 실패분 단독 재실행 결과(passed/failed·Exit·소요)와 잔여 실패 목록(FR-02 형식)이 산출됨.
- **AC-03 (Step 2)**: FR-03 실측 표가 `pnpm dev`·`npm run dev`·`npx vite`·`next dev`(turbopack·webpack) 각 1행 이상 + E2E fixture 대조군을 포함함.
- **AC-04 (Step 3)**: 분기 A/B/C 중 정확히 1개 판정과 근거(FR-04 규칙)가 기록됨.
- **AC-05 (분기 A)**: Windows 네이티브 E2E 전체 Pass(원 15건 포함, 9a948f0 기준 59/59 — 182318 신규 spec 포함 시 재확정 수치) + WSL Ubuntu-24.04 전체 Pass 회귀 없음, 코드 diff 0.
- **AC-06 (분기 B·C)**: 잔여 실패 전건이 Windows 네이티브에서 Pass(전체 실행 1회, 실패 0) + WSL Ubuntu-24.04 전체 Pass 회귀 없음.
- **AC-07 (분기 C)**: `pnpm --filter @csspicker/daemon test`·`pnpm --filter @csspicker/daemon typecheck` exit 0, `win32.test.ts`에 실측 CommandLine 형태 신규 케이스 ≥1 및 가드 거부 케이스(E-08) 유지, `pnpm lint:invariants` exit 0. (분기 B) `pnpm typecheck:e2e` exit 0.
- **AC-08 (결과표)**: `e2e/cross-os-matrix.md` windows 행이 재실행 결과로 갱신됨. AC-07(출처 intent INT-20261204-014558) 주장 문구(`:53`) 재판정은 **범위 내·조건부**: windows 전 project Pass이고 INT-20261217-193006·193007 관련 Windows Fail이 남지 않은 경우에만 "통과 주장"으로 갱신, 아니면 미주장 유지 + 잔여 사유(남은 intent ID)로 갱신.
- **AC-09 (공통)**: `pnpm lint` exit 0이며 `verify-docs` 신규 위반 0(baseline `r4=14` 대비 증가 0).

## 9. 가정과 리스크
- **결정 기록**:
  - D-01(intent): 결함 3건(A 루트 해석 / B pairing-token ACL / C fixture pnpm 설치)을 각각 별도 intent로 분리 — 근거: 사용자 지시(독립 결과·영향 경계 분리) / 폐기 대안: 단일 "Windows E2E 결함" intent.
  - D-02(intent): INT-20261217-182318과 부분 중복이나 별도 등록·상호 참조는 본 intent 쪽에만 — 근거: 182318은 WSL↔Windows 크로스 OS 한정, AC-02(182318 spec §8)는 크로스 OS 픽스처만 검증 / 폐기 대안: 182318 범위 직접 확장.
  - 결정 ①②③: §1 참조(intent 미해결 질문 답변, 2026-12-17).
- **가정**
  - A-01: 182318 FR-02(page-hint-walkup)가 Windows 페이지 절대 힌트(`C:/...`·`/@fs/C:/...`)를 받으면 일부 실패가 해소된다 — Windows 페이지가 절대 힌트를 보내는지는 미확인(Step 1로 판정).
  - A-02: 공개 계약 변경 없이 해결 가능하다.
- **리스크**
  - R-01: **182318 커밋 후 라인·동작 재확인 필요(착수 Step 0에서 재검증)** — spec 인용은 9a948f0·6dd6791 기준이며 이후 커밋 시 드리프트 가능.
  - R-02: 182318 완료 후 잔여 실패 예상 조건 — 힌트 상대/HTTP URL, 힌트 없음(single-html 추정), 후보 2+, 마커 미발견. E2E 재실행으로만 판정(결정 ①).
  - R-03: **범위 재산정** — resolver·shared 스키마 변경(새 `source` 값 등)이 필요해지면 AGENTS.md §4-2 순서(core spec §6 선행) 준수 + Tier 3·§A 3호 ② 상향 + 사용자 승인(규칙 4 ④) 필요. 착수 중 감지 시 중단·보고.
  - R-04: Node·WMI에서 타 프로세스 cwd를 얻는 표준 수단은 미확인(저장소 내 NtQueryInformationProcess/handle.exe/PEB 흔적 없음; core spec에 'Win32_Process 기반 cwd/커맨드라인' 언급). 분기 C에서 cwd 대체 수단 필요 시 외부 확인 필요.
  - R-05: mui가 동일 viteArgs인데 Windows Pass인 이유 미설명 — 판정 오류 가능성, Step 1·2에서 대조.
  - R-06: WSL 미설치 Windows에서 bridge 지연/오탐 미검증(§10 Q-2).
  - R-07: INT-20261217-230445(CLI dev 루트 자동 고정, planned)가 실사용 경로를 우회 해결할 수 있음 — 본 intent는 포트 해석 경로만 다루며 상호 영향은 완료 시 기록.
  - R-08: 보존 clone 갱신 시 Windows fixture 설치 실패(INT-20261217-193007) 재발 가능 — 해당 project는 `환경 미충족`으로 분리 기록.
- **intent 결함 기록**: (intent 링크 드리프트 — 모 intent done 이동) intent의 모 intent 링크 `../../active/INT-20261211-214414-...`는 실제 `docs/intent/done/`에 있음(본 spec은 done 경로 사용, intent 수정 금지). intent `wsl.ts:37-50` 인용은 실제 함수 `:27-57` 내부.

**인계 충실성 대조표 (11범주)**

| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` | §1 | §2 Step 0·1 | 반영 |
| ② 문제·영향 | `## 문제` | §1·§3 실패 15건·project별 | §5 | 반영 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-04~06·§8 AC-05~06 | §3 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3(드리프트 표 포함) | §2 | 반영 |
| ⑤ 제약·불변 계약 | `## 제약` | §5 NFR-01~03·§7 E-08 | §5 | 반영 |
| ⑥ 결정 D-n·근거·폐기 대안 | `- D-01`·`- D-02`·미해결 답변 | §9 결정 기록·§1 | §5 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 | 반영 |
| ⑧ 용어·기각 접근 | D-01·D-02 폐기 대안 | §6 용어·§9 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` 2줄 | §5 NFR-05·§3 명령·환경 | §2 Step 1·§4 | 반영 |
| ⑩ 미확정·가정 | `## 미해결 질문`(3건 답변) | §9 가정·리스크·§10 | §5 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1 인계 지시 | §3·§6 | 반영 |

- 원문 보존: 수치(59·15·16개·1024자)·명령·`경로:라인`·버전(Windows 11 Home 10.0.26300, Node v24.20.0, PowerShell 5.1)·해시(71a3a07, 9a948f0, 61ede18, 6dd6791) 원문 유지.
- 모의 독해: 새 세션이 spec/plan만으로 Step 0부터 실행·분기 판정 가능 — 통과.

## 10. 미해결 질문 (Open questions)
- [x] Q-1: 분기 B(하네스 문제) 판정 시 보정 수단은? — 선택지: (A) `fixture-registry.ts` 기동 인자를 절대경로(`join(fixtureDir,'node_modules/...')`)로 변경(실사용 CommandLine과 일치, 데몬 무변경) / (B) fixture를 실사용과 같이 `pnpm`/`npm run dev` 셸 경유로 기동(재현성 높으나 Windows `.cmd`·taskkill 트리 처리 복잡) / (C) win32 도출에 cwd 대체 수단 도입(하네스 문제인데 제품을 바꾸는 과잉 수정). 권장안: (A) — 최소 diff·결정 ② 판정 규칙과 정합, 플랫폼 공통 동작 변화 없음. → 답변: (A) `fixture-registry.ts` 기동 인자를 절대경로로 변경 — 실사용 CommandLine과 일치, 데몬 무변경, 최소 diff (2026-12-17)
- [x] Q-2: WSL 미설치 Windows에서 bridge(`wsl.exe`) 폴백 동작(지연·오탐) 검증을 본 intent 범위에 넣을까? — 선택지: (A) 범위 외 — 별 intent 후보로 기록만 / (B) 범위 내 — 분기 C에서 `index.ts` 체인을 수정하는 경우에만 단위 테스트(주입 execFile 실패)로 검증. 권장안: (B) — 체인을 건드릴 때만 회귀 보장, 실장비 검증은 범위 외. → 답변: (B) 범위 내 조건부 — 분기 C에서 `index.ts` 체인을 수정하는 경우에만 주입 execFile 실패 단위 테스트로 검증, 실장비 검증은 범위 외 (2026-12-17)
