# Spec: Windows·WSL 실환경 Playwright E2E 크로스 검증
- Intent: [INT-20261211-214414](intent.md) | Status: planned | 작성일: 2026-12-16
- Intent updated_at: 2026-12-11T21:44:14+09:00

## 1. 개요
- **원 요구**: Windows(네이티브)·WSL(wsl-hybrid) 실환경 Playwright E2E 크로스 검증(`pnpm test:e2e`) — 장비 가용 시 실행, macOS는 Pass — 출처: INT-20261204-014558 T-07 분리(2026-12-11) (출처: IDEA-20261211-213806).
- **문제**: Windows 네이티브·WSL 환경에서 경로 구분자·포트 cwd 조회·WSL 경로 변환·junction/symlink realpath가 미검증 상태다(macOS만 Pass). 이 때문에 출처 intent AC-07 통과를 주장할 수 없고(`e2e/cross-os-matrix.md:25`), Windows·WSL 사용자 환경의 경로 정규화 결함이 잠재할 수 있다.
- **목표**: 장비 확보 후 `CSSPICKER_E2E_OS=windows` / `CSSPICKER_E2E_OS=wsl-hybrid`로 전체 E2E를 실행하고, 사전 검증(X-04 realpath·`icacls` 권한)과 결과를 `e2e/cross-os-matrix.md`에 원시 출력 근거와 함께 기록한다. 실패는 결함별 별도 intent로 분리한다(D-01).
- **성격**: 검증 실행·기록 전용. 하네스·제품 코드 변경 0건(intent `## 제약`).
- **인계 지시(intent)**: 장비 확보 후 INT-20261204-014558 `plan.md` §2 Step 6 절차(symlink realpath X-04, icacls 확인, matrix 갱신)를 기준으로 OS별 실행 → `e2e/cross-os-matrix.md:18-19,25` 갱신 → 실패 결함별 신규 intent 분리 순(→ plan §2 Step 0~6).

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - Windows 네이티브·WSL 장비에서 fresh clone 초기 설정(`e2e/README.md:34-42` 순서) 후 `pnpm test:e2e` 실행(OS 라벨별 1회 이상, flaky 시 단독 재실행 포함).
  - X-04 junction/symlink `realpath` 사전 검증(수동), Windows 임시 홈 `pairing-token`/`runtime.json` `icacls` 권한 확인(수동).
  - `e2e/cross-os-matrix.md` 갱신: `:18-19` windows·wsl-hybrid 행 결과, `:25` AC-07 주장 문구, 실행 요약(일시·HEAD·passed/failed·Exit·소요 시간) 추가.
  - 실패 결함별 신규 intent 생성 요청(본 intent는 생성된 INT-ID 링크만 matrix에 기록).
- **Out-of-scope**
  - 하네스(`e2e/` TS·스크립트)·daemon·shared 등 코드 변경 일체(D-01·intent `## 제약`).
  - 발견 결함 수정(결함별 별도 intent).
  - macOS 재검증(이미 Pass, `e2e/cross-os-matrix.md:8-17`).
  - `e2e/README.md` Windows/WSL 사전 조건 문서 보강(§10 Q-2 결정 전까지 범위 밖).

## 3. 영향 시스템 · 모듈 · 데이터
| 구분 | 경로:라인 | 사실 |
| :--- | :--- | :--- |
| 실행 스크립트 | `package.json:23-27` | `:23` `"test:e2e:core": "playwright test --config=e2e/playwright.core.config.ts"`, `:24` `"test:e2e": "playwright test --config=e2e/playwright.config.ts"`, `:25` `typecheck:e2e`, `:26` `"e2e:install": "playwright install chromium"`, `:27` `"e2e:setup": "node e2e/scripts/install-fixtures.mjs"` |
| 결과표 | `e2e/cross-os-matrix.md` (26줄) | `:3` 기준 2026-12-08 macOS, `:6` 열 `\| OS (CSSPICKER_E2E_OS) \| Fixture / project \| 시나리오 묶음 \| 결과 \| 실행 명령 \|`, `:8-17` macos 행, `:18` windows `4종` `core·isolation·symlink·ui` **Not run — hardware unavailable** `CSSPICKER_E2E_OS=windows pnpm test:e2e`, `:19` wsl-hybrid `4종` `동일 + /mnt/c·\\wsl$ 변환` Not run `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e`, `:21-24` 실행 요약, `:25` "`windows`/`wsl-hybrid`는 실제 장비가 없어 AC-07(3 OS × 4 Fixture)을 통과로 주장하지 않는다." — 갱신 지침 없음 |
| OS 라벨 감지 | `e2e/support/paths.ts:12`, `:18-30` | `E2EOS = 'macos' \| 'windows' \| 'wsl-hybrid'`; `detectOS()` — 유효 env 우선(`:19-21`), `win32`→windows(`:23`), `linux`+`WSL_DISTRO_NAME`→wsl-hybrid(`:26`), 기본 macos(`:29`); 무효 env 값은 무시됨 |
| WSL distro | `e2e/support/paths.ts:53` | `CSSPICKER_E2E_WSL_DISTRO ?? WSL_DISTRO_NAME ?? 'Ubuntu'` 폴백 |
| 경로 정규화 | `e2e/support/paths.ts:103` | `normalizePathForOs` |
| 순수 경로 테스트 | `e2e/tests/core/path-normalization.spec.ts:15`, `:51`, `:60`, `:78` | 4 tests, OS 독립(스택 없음) |
| 초기 설정 순서 | `e2e/README.md:34-42` | `pnpm install` → `pnpm e2e:setup` → `pnpm e2e:install` → `pnpm build` → `pnpm test:e2e` |
| global-setup | `e2e/README.md:44-46` | 산출물·Fixture 의존성 없으면 조기 실패, stale 시 실패(자동 빌드 없음), 임시 HOME(`HOME`/`USERPROFILE`/`XDG_*`) 상속 |
| 라벨 vs 플랫폼 | `e2e/README.md:94-101` | `CSSPICKER_E2E_OS`는 **시나리오 라벨 전용**, `taskkill` 등 실제 분기는 `process.platform` |
| macOS 전용 명령 | `e2e/README.md:86` | `stat -f` (Windows/WSL 비호환) |
| Playwright 구성 | `e2e/playwright.config.ts:15`, `:19`, `:25-86` | `workers: 1`, `globalSetup`, 10 projects(shadcn·next-turbopack·next-webpack·isolation·path-normalization·mui·monorepo·tanstack-start·ui-shadcn·single-html); OS env는 구성에 영향 없음 |
| core 구성 | `e2e/playwright.core.config.ts:4-11` | `CORE_PROJECTS` 6종 |
| Fixture 목록 | `e2e/fixtures/fixture-registry.ts:4-10` | `FixtureName` 6종(`vite-react19-shadcn-tw4`·`next16-react19-antd5`·`vite-react18-mui-v5`·`tanstack-start-react19-vite8`·`monorepo-pnpm-app`·`single-html-static`) |
| Fixture 설치 | `e2e/scripts/install-fixtures.mjs:11`, `:31` | win32에서 `pnpm.cmd`, `shell: process.platform === 'win32'`; Fixture 의존성만 설치 |
| 프로세스 정리 | `e2e/fixtures/process-group.ts:17`, `:55`, `:114` | `isWindows()` 분기, `taskkill /pid <pid> /T /F` |
| symlink 단언 | `e2e/tests/core/symlink.spec.ts:9-13`, `:52-70` | `realpathSync` 기반 공용/로컬 Button·projectRoot 단언(명시적 X-04 환경 사전 검사 없음) |
| 권한 설정 | `packages/daemon/src/file-permissions.ts:27-28` | `buildIcaclsCommand` → `icacls "${filePath}" /inheritance:r /grant:r "${user}:F"`; e2e에 icacls 검사 없음 → 수동 |
| daemon 경로 | `packages/daemon/src/path/path-candidates.ts:21`, `:89`, `:96`, `:222` | `canonicalizeWslUnc`, `asRealPath`, `isWithinRoot`, `resolveCandidates` |
| WSL 브리지 | `packages/daemon/src/path/wsl-path-bridge.ts:97`, `:125` | `createWslpath`(`wslpath -w/-u`), `detectRuntimeEnv` |
| cwd 조회 | `packages/daemon/src/root/os-adapters/index.ts:47`, `:34-38` | `createCwdQuery`; win32는 native 후 WSL 브리지 폴백(`wslrelay.exe`·cwd 미해결 시) |
| win32 어댑터 | `packages/daemon/src/root/os-adapters/win32.ts:19`, `:23` | `listeningPidScript`(`Get-NetTCPConnection -LocalPort ${port} -State Listen`), `processInfoScript`(`Get-CimInstance Win32_Process`) |
| wsl 어댑터 | `packages/daemon/src/root/os-adapters/wsl.ts:19`, `:27`, `:40-45` | `WSL_EXE = 'wsl.exe'`, `createWslBridgeCwdQuery`(`ss -ltnpH`), lsof 폴백 |
| 어댑터 테스트 | `packages/daemon/src/testing/mock-exec-file.ts` | 어댑터는 mock 단위 테스트만 존재(실장비 미검증) |
| 출처 intent | `docs/intent/done/INT-20261204-014558-fixture-e2e-and-csspicker-skill/` | intent.md `:50` D-08, `:75` T-07 분리; plan.md `:39-42` Step 6; result.md `:7`, `:31`, `:32`; spec.md `:91` FR-09, `:272` X-04, `:292` AC-07 |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (사전 조건)**: 장비 확보(HITL) 후 OS별로 fresh clone에서 `pnpm install` → `pnpm e2e:setup` → `pnpm e2e:install` → `pnpm build` 순서(`e2e/README.md:34-42`)로 초기 설정하고, 실행 환경(OS 버전·Node·pnpm·HEAD·WSL distro)을 기록한다.
- **FR-2 (Windows 네이티브 실행)**: Windows 네이티브 셸에서 `CSSPICKER_E2E_OS=windows`로 `pnpm test:e2e`를 실행한다(PowerShell 표기: `$env:CSSPICKER_E2E_OS='windows'; pnpm test:e2e`). 원시 출력(passed/failed/flaky·Exit·소요 시간)을 보존한다.
- **FR-3 (WSL 실행)**: WSL 셸에서 `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e`를 실행한다(`CSSPICKER_E2E_WSL_DISTRO` 선택, 미지정 시 `WSL_DISTRO_NAME ?? 'Ubuntu'` — `e2e/support/paths.ts:53`). 실행 토폴로지는 §10 Q-4 결정을 따른다.
- **FR-4 (X-04 사전 검증, 수동)**: 각 OS에서 실행 전 `examples/monorepo-pnpm-app` 워크스페이스 링크(junction/symlink)의 `realpath`가 실제 패키지 경로로 해석되는지 확인한다. 실패 시 해당 OS 결과를 **환경 미충족**으로 기록하고 Pass로 기록하지 않는다(출처 spec `:272` X-04 "Pass 위장 금지").
- **FR-5 (icacls 권한 확인, 수동, Windows)**: 임시 홈(`USERPROFILE`) 하위 `pairing-token`/`runtime.json`에 `icacls <파일>`을 실행해 `buildIcaclsCommand`(`packages/daemon/src/file-permissions.ts:27-28`) 의도(상속 제거 `/inheritance:r`, 현재 사용자 `:F`만)와 일치하는지 기록한다. 토큰 값은 기록하지 않는다(AGENTS.md §4-6).
- **FR-6 (결과표 갱신)**: `e2e/cross-os-matrix.md`의 `:18-19` 행 결과를 `Pass` / `Fail(→ <INT-ID>)` / `환경 미충족(<사유>)` 중 하나로 갱신하고, 실행 요약(일시·HEAD·passed/failed·Exit·소요 시간·X-04·icacls 결과)을 추가하며, `:25` AC-07 주장 문구를 결과에 맞게 갱신한다(Fixture 행 기준은 §10 Q-1). 기존 macOS 행(`:8-17`)·열 형식(`:6`)은 유지한다.
- **FR-7 (결함 분리)**: 실패·환경 미충족 원인 중 결함으로 판단된 건은 결함별 신규 intent(`z_skill_intent_create`)로 분리하고 matrix에 INT-ID를 링크한다. 본 intent diff에는 코드 수정을 포함하지 않는다(D-01).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (무코드 변경)**: 본 intent의 변경 파일은 `e2e/cross-os-matrix.md`로 한정한다(Q-2 (A) 채택 시 `e2e/README.md` 추가). 하네스·패키지 코드 diff 0건.
- **NFR-2 (증거 기반 기록)**: matrix의 모든 결과는 원시 출력(명령·Exit·카운트)에 근거한다. 추측·부분 실행으로 Pass 기록 금지.
- **NFR-3 (보안)**: 페어링 토큰·`runtime.json` 내용을 matrix·로그·커밋에 남기지 않는다(권한 출력만 기록, AGENTS.md §4-6).
- **NFR-4 (인코딩)**: 문서는 UTF-8(No BOM)·순수 LF·파일 끝 개행(AGENTS.md §2). Windows 장비에서 편집 시 CRLF 유입 금지.
- **NFR-5 (환경·재현)**: Windows 네이티브 `CSSPICKER_E2E_OS=windows`, WSL `CSSPICKER_E2E_OS=wsl-hybrid`에서 `pnpm e2e:setup && pnpm test:e2e` 실행(intent 원문). 현재 장비 미가용(macOS 단독), 확보 시점 미정 — HITL 선행 조건.
- **NFR-6 (시간 예산)**: 출처 AC-07 "전체 `pnpm test:e2e` 8분 이내"의 적용 여부는 §10 Q-3 결정을 따른다(결정 전에는 소요 시간 기록만 필수).

## 6. 인터페이스 · 데이터 스키마
- **확정**: matrix 열 형식 `| OS (CSSPICKER_E2E_OS) | Fixture / project | 시나리오 묶음 | 결과 | 실행 명령 |`(`e2e/cross-os-matrix.md:6`) 유지. 결과 값 어휘: `Pass` / `Fail(→ <INT-ID>)` / `환경 미충족(<사유>)` / `Not run — hardware unavailable`(기존).
- **초안**: 실행 요약 bullet 형식 — `` - `<OS 라벨>` `pnpm test:e2e`: **N passed + M failed**, Exit <n>, <소요>(YYYY-MM-DD, HEAD <sha>, <OS 버전>/Node <ver>/pnpm <ver>[, distro <name>]) — X-04 <결과>, icacls <결과>. `` (기존 `:21-23` 표기 준용).
- **용어**: `wsl-hybrid` = `detectOS()` 라벨(`e2e/support/paths.ts:26`), 실제 분기는 `process.platform`(`e2e/README.md:94-96`). "환경 미충족" = 사전 조건(X-04·권한·설치) 실패로 단언 실행 전 중단 또는 결과 무효.
- **기각 접근(intent D-01 폐기 대안)**: 검증과 결함 수정을 한 intent에서 수행.

## 7. 예외 · 엣지 케이스
- **E-1**: `CSSPICKER_E2E_OS` 오타 등 무효 값은 `detectOS()`가 조용히 무시하고 플랫폼 기본값을 쓴다(`e2e/support/paths.ts:19-21`) → 실행 로그/annotation `stack.os`로 라벨 확인 후 기록.
- **E-2**: Windows에서 POSIX `VAR=value cmd` 구문 불가(matrix `:18` 실행 명령) → PowerShell `$env:` 또는 cmd `set` 사용, matrix에는 원 명령과 실제 사용 셸 표기를 함께 기록.
- **E-3**: Windows symlink 권한 제한(개발자 모드 비활성) 시 pnpm junction/symlink 생성·realpath 차이 → FR-4에 따라 환경 미충족 기록(Pass 위장 금지).
- **E-4**: `e2e/README.md:86` `stat -f`는 macOS 전용 → Windows/WSL에서 stale 진단 시 대체 명령 사용(문서 수정은 Q-2).
- **E-5**: flaky(기존 `INT-20261208-125714`·`125715`·`125716` hold) 재현 시 단독 재실행 통과 여부를 macOS 기록(`:22-23`) 방식으로 병기, 신규 시그니처면 결함 후보.
- **E-6**: global-setup 조기 실패(빌드·Fixture 누락·stale, `e2e/README.md:44-46`) → 설정 오류로 재설정 후 재실행, 결과로 기록하지 않음.
- **E-7**: 임시 HOME이 실행 후 정리되어 `icacls` 대상 파일이 없을 수 있음 → 실행 중 확인 또는 동일 임시 `USERPROFILE`로 데몬을 수동 기동해 확인(방법을 기록).
- **E-8**: 소요 시간 8분 초과 → Q-3 결정에 따라 Fail 또는 비고 기록.

## 8. 수용 기준 (AC-n)
- **AC-1**: `e2e/cross-os-matrix.md` windows 행이 `Not run`이 아닌 `Pass` / `Fail(→ <INT-ID>)` / `환경 미충족(<사유>)`로 갱신되고 실행 요약(일시·HEAD·passed/failed·Exit·소요 시간)이 추가된다.
- **AC-2**: wsl-hybrid 행이 AC-1과 동일 기준으로 갱신되고 distro·실행 토폴로지(Q-4)가 기록된다.
- **AC-3**: OS별 X-04 realpath 사전 검증 결과가 기록되며, 실패한 OS는 `Pass`로 기록되지 않는다.
- **AC-4**: Windows `icacls` 확인 결과(상속 제거·현재 사용자 F 여부)가 기록되고 토큰 값은 기록되지 않는다.
- **AC-5**: `:25` 문구가 결과와 일치한다 — 두 OS 전부 Pass일 때만 AC-07 통과를 주장하고(기준 Fixture 범위는 Q-1), 그 외에는 미주장 사유를 기록한다.
- **AC-6**: 실패·결함 건마다 신규 intent INT-ID가 matrix에 링크되고, 본 intent `git diff`는 `e2e/cross-os-matrix.md`(Q-2 (A) 시 `e2e/README.md` 포함) 외 변경 0건이다.
- **AC-7**: 변경 문서가 UTF-8(No BOM)·CR 0건이며 `pnpm lint` Exit 0이다.

## 9. 가정과 리스크
- **결정 기록**
  - D-01(intent): INBOX 승격 1건 = 1 intent, 발견 결함 수정은 결함별 별도 intent — 근거: 원 요구가 검증 실행·기록 중심 / 폐기 대안: 검증과 결함 수정을 한 intent에서 수행.
  - 출처 D-08(`INT-20261204-014558/intent.md:50`): 하네스 계약 — `CSSPICKER_E2E_OS`(`macos` | `windows` | `wsl-hybrid`, 미지정 시 자동 감지)·`CSSPICKER_E2E_WSL_DISTRO`(선택)·동적 포트·`SIGINT`/`SIGTERM` 프로세스 그룹 정리·Windows symlink 권한 제한 시 pnpm junction/symlink `realpath` 정규화 사전 검증. (`CSSPICKER_E2E_EXTENSION_PATH`는 c8595e9 Extension 제거로 현행 무관.)
  - 본 spec 확정: 초기 설정은 intent 원문 `pnpm e2e:setup && pnpm test:e2e`가 아닌 `e2e/README.md:34-42` 전체 순서(`pnpm install` → `pnpm e2e:setup` → `pnpm e2e:install` → `pnpm build`)를 따른다 — 근거: global-setup이 빌드 산출물 없으면 조기 실패(`e2e/README.md:44-46`). X-04·icacls는 e2e 자동화가 없어 수동 절차(FR-4·FR-5)로 확정.
- **가정**
  - A-1: 장비 확보 시 Windows 네이티브와 WSL이 동일 호스트에서 가용(아니면 OS별 별도 일정으로 Step 분리 실행).
  - A-2: OS 라벨은 시나리오 라벨 전용이며 Windows 전용 분기(`taskkill` — `e2e/fixtures/process-group.ts:114`)는 `process.platform`으로 결정된다(`e2e/README.md:94-96`).
  - A-3: daemon OS 어댑터(`win32.ts:19`·`:23`, `wsl.ts:27`)는 mock 단위 테스트만 존재 → 실장비 실행이 첫 실검증.
- **리스크**
  - R-1: Windows 경로 구분자·포트 프로세스 cwd 조회·WSL 경로 변환·symlink/junction realpath 차이로 회귀 잠재(출처 `result.md:32` 알려진 제약) → 결함은 FR-7로 분리.
  - R-2: `wsl-hybrid` 라벨 실행이 실제 Windows 데몬 ↔ WSL dev 서버 토폴로지(`index.ts:34-38` 브리지 폴백, 출처 FR-09 `spec.md:91`)를 검증하지 못할 수 있음 → Q-4.
  - R-3: Fixture 기준 불일치(matrix "4종"·"3 OS × 4 Fixture" vs 출처 AC-07 "Fixture 5종" vs 현행 `FixtureName` 6종·10 projects) → Q-1.
  - R-4: 장비 확보 시점 미정으로 착수 지연(HITL).
  - R-5: Windows 편집 시 CRLF 유입 → NFR-4.
- **스테일 참조 정정(intent 원문 대비, 사실 기록)**
  - intent `- 참조: package.json:20-24` → 현행 `package.json:23-27`(드리프트 +3).
  - 출처 plan Step 6 `e2e/cross-os-matrix.md`(`1-27`줄) → 현행 26줄.
  - intent `- 참조: 같은 폴더 plan.md` = 출처 intent 폴더 `docs/intent/done/INT-20261204-014558-fixture-e2e-and-csspicker-skill/plan.md`(`:39-42` Step 6), 본 폴더 plan.md 아님.
  - intent `intent.md §작업 T-07` → 출처 `intent.md:75`.
  - 출처 plan Step 6 "macOS는 Pass 완료(:21·:23)"는 현행 matrix `:21`·`:23`과 일치.

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` IDEA-20261211-213806 / INT-20261204-014558 T-07 | §1 | §2 Step 0 | 일치 |
| ② 문제·영향 | `## 문제`·`## 영향` | §1·§2 | §5 | 일치 |
| ③ 제안 결과 | `## 제안 결과`(실행·matrix 반영·결함 분리) | §4 FR-2·3·6·7·§8 AC-1·2·5·6 | §3 | 일치 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` 5줄 | §3(재실존 ±0행, 드리프트 §9 정정) | §2 | 일치 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(HITL 장비·하네스 코드 변경 비목적) | §5 NFR-1·5·§7 | §5 | 일치 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` | §9 결정 기록 | §5 | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:`(macOS Pass·결함 별도·코드 변경 비목적) | §2 Out-of-scope | §5 | 일치 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01: … 폐기 대안` | §6 용어·기각 접근·§7 E-1·E-2 | §5 | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-5·§9 A-1·R-4 | §2 Step 0~1·§4 | 일치 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음)·`## 제약`(확보 시점 미정) | §9 A-1~3·R-2·R-3·§10 Q-1~Q-4 | §5 | 일치(spec에서 Q-1~Q-4 신규 도출) |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1·§9 모의 독해 | §3·§6 | 일치 |

- **`경로:라인` 재실존**: zAgent-researcher 반환 사실(HEAD 98cd9d6)을 작성 전 디스크에서 ±0행 재확인 후 인용(`package.json:23-27`, `e2e/cross-os-matrix.md:3,6,18,19,25`, `e2e/support/paths.ts:12,18-30,53,103`, `e2e/README.md:34-42,86,94-101`, 출처 intent/plan/result/spec 라인, daemon·fixture 라인 포함).
- **원문 보존**: `CSSPICKER_E2E_OS=windows pnpm test:e2e`, `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e`, `pnpm e2e:setup && pnpm test:e2e`, `icacls "${filePath}" /inheritance:r /grant:r "${user}:F"`, `taskkill /pid <pid> /T /F`, `Get-NetTCPConnection -LocalPort ${port} -State Listen`, `Get-CimInstance Win32_Process`, `ss -ltnpH`, "AC-07(3 OS × 4 Fixture)", "Fixture 5종", "8분 이내", `IDEA-20261211-213806`, `98cd9d6`, `c8595e9` 원문 보존.
- **새 세션 모의 독해 판정**: 통과(조건부) — spec §3·§4와 plan §2만으로 장비 확보 후 설정·실행·수동 사전 검증·matrix 갱신을 수행할 수 있으나, matrix 행 기준(Q-1)·WSL 토폴로지(Q-4)는 §10 확정 후 착수.

## 10. 미해결 질문 (Open questions)
- [x] Q-1: AC-07 판정·matrix 행 기준 Fixture 범위 — matrix `:18-19`·`:25`는 "4종"/"3 OS × 4 Fixture", 출처 spec `:292` AC-07은 "Fixture 5종", 현행 `e2e/fixtures/fixture-registry.ts:4-10`은 6종·`e2e/playwright.config.ts:25-86`은 10 projects(tanstack-start·single-html 행은 matrix에 없음). (A) 현행 전체 `pnpm test:e2e` 10 projects / Fixture 6종 기준으로 windows·wsl-hybrid 행을 project 단위로 확장 기록 / (B) 레거시 "4종" 기준 유지(신규 project 결과는 요약에만 기록). 권장: (A) — 실행 명령 `pnpm test:e2e`가 어차피 10 projects 전체를 실행하며, 현행 하네스 기준이 AC-07 실질 판정에 부합. → 답변: (A) 현행 전체 `pnpm test:e2e` 10 projects / Fixture 6종 기준으로 windows·wsl-hybrid 행을 project 단위로 확장 기록 (2026-12-16)
- [x] Q-2: `e2e/README.md` Windows/WSL 사전 조건(개발자 모드·symlink 권한, distro 지정, PowerShell env 구문, `:86` macOS 전용 `stat -f` 대체) 보강을 본 intent 범위에 포함할지. (A) 문서 전용 최소 보강을 포함(NFR-1 변경 파일에 README 추가) / (B) 범위 밖 — matrix 비고에 발견 사항만 기록하고 필요 시 별도 intent. 권장: (B) — intent 제안 결과가 matrix 반영만 명시하고 "검증 실행·기록 중심" 제약을 유지. → 답변: (B) 범위 밖 — matrix 비고에 발견 사항만 기록, 필요 시 별도 intent (2026-12-16)
- [x] Q-3: 출처 AC-07의 "전체 `pnpm test:e2e` 8분 이내" 예산을 Windows/WSL에도 합격 조건으로 적용할지. (A) 적용 — 초과 시 해당 OS Fail 및 성능 결함 intent 분리 / (B) 소요 시간 기록만 하고 비차단(초과 시 비고 + 후속 intent 후보). 권장: (B) — Windows 파일시스템·WSL 경계 I/O 특성상 macOS 기준 예산이 기능 정합 판정을 왜곡할 수 있음. → 답변: (B) 소요 시간 기록만 하고 비차단(초과 시 비고 + 후속 intent 후보) (2026-12-16)
- [x] Q-4: `wsl-hybrid` 실행 토폴로지 — `detectOS()`는 WSL 내부(`process.platform === 'linux'`+`WSL_DISTRO_NAME`, `e2e/support/paths.ts:26`) 실행을 wsl-hybrid로 보지만, 출처 FR-09(`spec.md:91`)의 "Windows 데몬 ↔ WSL dev 서버"와 daemon win32→WSL 브리지 폴백(`packages/daemon/src/root/os-adapters/index.ts:34-38`)은 Windows 측 실행에서만 동작한다. (A) WSL 셸 내부에서 `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` 실행을 기준으로 하고, 하이브리드 토폴로지 미검증을 matrix 비고·R-2로 명시 / (B) Windows 데몬 + WSL 위치 Fixture 하이브리드 구성을 수동 구성해 추가 검증(하네스 미지원 시 별도 intent). 권장: (A) — 현행 하네스 계약 그대로 실행 가능하며 코드 변경 0건 제약 유지, 하이브리드 실검증 필요성은 결과에 따라 별도 intent로 분리. → 답변: (A) WSL 셸 내부 `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` 실행 기준, 하이브리드 토폴로지 미검증은 matrix 비고·R-2로 명시 (2026-12-16)
