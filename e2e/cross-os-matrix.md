# E2E Cross-OS 결과표

기준: 2026-12-08, macOS(zsh), Chromium headed, `pnpm test:e2e` 2회 실행(1회차 47 passed + 1 failed → flaky 단독 재실행 통과, 2회차 48 passed) + 프로젝트 단위 재확인.
`Pass` = 단언 통과(최종 판정), `Fail (→ INT-…)` = 결정적 실패·결함 intent 분리, `환경 미충족(<사유>)` = 실행 전제 미충족(결과로 Pass 미주장), `Skip(제약 → INT-…)` = 문서화된 플랫폼 제약으로 사유 명시 skip(Pass 미주장).

| OS (`CSSPICKER_E2E_OS`) | Fixture / project | 시나리오 묶음 | 결과 | 실행 명령 |
| :--- | :--- | :--- | :--- | :--- |
| `macos` | `vite-react19-shadcn-tw4` (shadcn) | driver.pipeline·driver.resolution·read-only·domirror-gaps | Pass | `pnpm test:e2e:core` |
| `macos` | `next16-react19-antd5` (next-turbopack) | driver.pipeline·driver.resolution | Pass | `pnpm test:e2e:core` |
| `macos` | `next16-react19-antd5` (next-webpack) | driver.pipeline / driver.resolution | Pass | `pnpm test:e2e:core` |
| `macos` | `vite-react19-shadcn-tw4` + `vite-react18-mui-v5` (isolation) | workspaceRoot 격리 | Pass | `pnpm test:e2e:core` |
| `macos` | 4종 (fixture-smoke) | 수화 + 콘솔/페이지 오류 0 | Pass | `pnpm test:e2e:core` / `pnpm test:e2e` |
| `macos` | path-only (path-normalization) | WSL↔Windows 드라이브·UNC·`/mnt`·protected 비교 | Pass | `pnpm test:e2e:core` |
| `macos` | `vite-react18-mui-v5` (mui) | mui-portal (mui-sx-or-slotprops·Dialog Portal·outline) | Pass | `pnpm test:e2e --project=mui` |
| `macos` | `monorepo-pnpm-app` (monorepo) | symlink (공용/로컬 Button realpath·projectRoot) | Pass | `pnpm test:e2e --project=monorepo` |
| `macos` | `vite-react19-shadcn-tw4` (ui-shadcn) | pairing / preview-release / force-release / security / token-batch | Pass | `pnpm test:e2e --project=ui-shadcn` |
| `macos` | `vite-react19-shadcn-tw4` (ui-shadcn) | hover-portal (`@layer` clone·Popover Portal) | Pass | `pnpm test:e2e --project=ui-shadcn` |
| `windows` | `vite-react19-shadcn-tw4` (shadcn) | driver.pipeline·driver.resolution·read-only·domirror-gaps·agent-preview·dom-move·fixture-smoke | Pass | `CSSPICKER_E2E_OS=windows pnpm test:e2e` |
| `windows` | `next16-react19-antd5` (next-turbopack) | driver.pipeline·driver.resolution·fixture-smoke | Pass | `CSSPICKER_E2E_OS=windows pnpm test:e2e` |
| `windows` | `next16-react19-antd5` (next-webpack) | driver.pipeline·driver.resolution·fixture-smoke | Pass | `CSSPICKER_E2E_OS=windows pnpm test:e2e` |
| `windows` | Fixture 미지정 (isolation) | workspaceRoot 격리 | Pass | `CSSPICKER_E2E_OS=windows pnpm test:e2e` |
| `windows` | path-only (path-normalization) | WSL↔Windows 드라이브·UNC·`/mnt`·protected 비교 | Pass | `CSSPICKER_E2E_OS=windows pnpm test:e2e` |
| `windows` | `vite-react18-mui-v5` (mui) | mui-portal·fixture-smoke | Pass | `CSSPICKER_E2E_OS=windows pnpm test:e2e` |
| `windows` | `monorepo-pnpm-app` (monorepo) | symlink·fixture-smoke | Pass | `CSSPICKER_E2E_OS=windows pnpm test:e2e` |
| `windows` | `tanstack-start-react19-vite8` (tanstack-start) | tanstack-resolution·fixture-smoke | Pass | `CSSPICKER_E2E_OS=windows pnpm test:e2e` |
| `windows` | `vite-react19-shadcn-tw4` (ui-shadcn) | `ui/**` (pairing·preview-release·force-release·security·token-batch·hover-portal·project-root-unresolved 등) | Pass | `CSSPICKER_E2E_OS=windows pnpm test:e2e` |
| `windows` | `single-html-static` (single-html) | `single-html/**` (document-target) | Skip(제약 → INT-20261218-030507) | `CSSPICKER_E2E_OS=windows pnpm test:e2e` |
| `wsl-hybrid` | `vite-react19-shadcn-tw4` (shadcn) | driver.pipeline·driver.resolution·read-only·domirror-gaps·agent-preview·dom-move·fixture-smoke | Pass | `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` |
| `wsl-hybrid` | `next16-react19-antd5` (next-turbopack) | driver.pipeline·driver.resolution·fixture-smoke | Pass | `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` |
| `wsl-hybrid` | `next16-react19-antd5` (next-webpack) | driver.pipeline·driver.resolution·fixture-smoke | Pass | `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` |
| `wsl-hybrid` | Fixture 미지정 (isolation) | workspaceRoot 격리 | Pass | `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` |
| `wsl-hybrid` | path-only (path-normalization) | WSL↔Windows 드라이브·UNC·`/mnt`·protected 비교 | Pass | `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` |
| `wsl-hybrid` | `vite-react18-mui-v5` (mui) | mui-portal·fixture-smoke | Pass | `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` |
| `wsl-hybrid` | `monorepo-pnpm-app` (monorepo) | symlink·fixture-smoke | Pass | `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` |
| `wsl-hybrid` | `tanstack-start-react19-vite8` (tanstack-start) | tanstack-resolution·fixture-smoke | Pass | `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` |
| `wsl-hybrid` | `vite-react19-shadcn-tw4` (ui-shadcn) | `ui/**` (pairing·preview-release·force-release·security·token-batch·hover-portal·project-root-unresolved 등) | Pass | `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` |
| `wsl-hybrid` | `single-html-static` (single-html) | `single-html/**` (document-target) | Pass | `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` |

- `pnpm test:e2e:core`: **31 passed**, Exit 0(2026-12-08 재실행, HEAD 9327ab2 + 작업트리).
- `pnpm test:e2e` 전체 1회차: **47 passed + 1 failed**, Exit 1 — `ui/token-batch.spec.ts` hoverPredicate 타임아웃(기존 flaky `INT-20261208-125716`과 동일 시그니처, 단독 재실행 3.2s 통과).
- `pnpm test:e2e` 전체 2회차: **48 passed**, Exit 0(flaky·skip 0).
- 코어에는 `fixture-smoke`(shadcn·next 2모드·mui), `path-normalization`(4 tests), `domirror-gaps`(16 tests), E-5 ambiguous 1건이 포함된다.
- `windows` (2026-12-17, HEAD 71a3a07, Windows 11 Home 10.0.26300, Node v24.20.0, 저장소 pnpm 10.26.1·전역 pnpm 12.5.1, PowerShell 5.1 via WSL interop, 별도 clone `D:\e2e\csp-win`): `pnpm test:e2e` 1회차 **44 passed + 15 failed**, Exit 1, 8m13s / 실패 15건 단독 재실행 15건 모두 실패(Exit 1) / 2회차 **44 passed + 15 failed**, Exit 1, 8m14s(flaky 0·테스트 타임아웃 0).
  - project별 passed/total: shadcn 18/26·next-turbopack 2/3·next-webpack 1/3·monorepo 1/2·tanstack-start 2/3·ui-shadcn 13/14·single-html 0/1 Fail, isolation 1/1·path-normalization 4/4·mui 2/2 Pass. 실패 원인은 win32 CommandLine 기반 루트 도출이 상대경로 기동 fixture에서 null → `rootResolutionSource=unresolved`(→ `INT-20261217-193005`).
  - X-04: Pass(Junction, `@scope/ui`·`Button.tsx` realpath 일치, Exit 0).
  - icacls(E-7 수동 기동): 최종 `pairing-token`·`runtime.json` 모두 현재 사용자 `(F)` 단독·상속 ACE 0. 단 기동 직후(파일 생성 감지 ~400ms) `pairing-token`에 상속 ACE 3개(`(I)(F)`) 관측, +2s 후 단독으로 전환 → `INT-20261217-193006`.
  - setup: `pnpm e2e:setup` 1차 `ERR_PNPM_IGNORED_BUILDS`(전역 pnpm 12.5.1, `packageManager` 미지정 fixture) → 프로세스 한정 `strict-dep-builds=false` 재시도 통과(→ `INT-20261217-193007`).
  - 소요 8m13s·8m14s는 출처 AC-07 8분 예산 초과(Q-3 (B): 비차단, 기록만).
- `windows` (2026-12-18, 기준 e875c38 + `INT-20261217-193005` 변경, Windows 11 10.0.26300, Node v24.20.0, pnpm 10.26.1): `CSSPICKER_E2E_OS=windows pnpm test:e2e` **58 passed + 2 failed**(총 60), Exit 1(예정 Fail 2건), 6.3m / `--last-failed` 재실행 동일 2건 실패(결정적).
  - project별 passed/total: shadcn 26/26·ui-shadcn 14/15·path-normalization 4/4·next-turbopack 3/3·next-webpack 3/3·tanstack-start 3/3·mui 2/2·monorepo 2/2·isolation 1/1 Pass(ui-shadcn 제외), single-html 0/1 Fail.
  - 잔여 Fail: `e2e/tests/ui/project-root-candidates.spec.ts:24`(→ `INT-20261218-030506`)·`e2e/tests/single-html/document-target.spec.ts:15`(→ `INT-20261218-030507`).
- `windows` (2026-12-18, HEAD 35da9be + `INT-20261218-030506` 변경, Windows 11 10.0.26300, Node v24.20.0, pnpm 10.26.1): `CSSPICKER_E2E_OS=windows pnpm test:e2e` **59 passed + 1 failed**, Exit 1, 6.7m.
  - ui-shadcn 15/15 Pass(`project-root-candidates` 포함).
  - 잔여 Fail: `e2e/tests/single-html/document-target.spec.ts`(→ `INT-20261218-030507`).
  - 직전 1회차 **57 passed + 3 failed**, Exit 1, 13.5m(WSL E2E 직후 고부하) 중 `core/dom-move.spec.ts:59`[shadcn]·`core/symlink.spec.ts:37`[monorepo]는 `--last-failed` 재실행 통과 → 플레이크로 관찰 대상 기록.
- `windows` (2026-12-18, HEAD 3f047fe + `INT-20261218-030507` 변경, Windows 11 10.0.26300, Node v24.20.0, pnpm 10.26.1): `CSSPICKER_E2E_OS=windows pnpm test:e2e` **59 passed + 1 skipped + 0 failed**, Exit 0, 5.9m.
  - `--project=single-html`: 1 skipped, Exit 0(skip 사유 annotation에 `INT-20261218-030507` 포함 확인).
  - 유일 skip: `e2e/tests/single-html/document-target.spec.ts`(Skip(제약 → `INT-20261218-030507`)). 플레이크 0건.
- `wsl-hybrid` (2026-12-17, HEAD 71a3a07, Ubuntu-24.04(24.04 LTS), 커널 5.15.153.1-microsoft-standard-WSL2, Node v24.22.2, pnpm 10.26.1, ext4 clone `~/e2e/csp-wsl`): `pnpm test:e2e` 1회차 **59 passed**, Exit 0, 204s / 2회차 **59 passed**, Exit 0, 205s(flaky 0). 10 projects 전부 Pass.
  - X-04: Pass(symlink, `readlink -f`·node realpath 일치, Exit 0).
  - 환경: 기본 배포판 Ubuntu 20.04는 Playwright 1.65.2 chromium 미지원(EOL)이라 Ubuntu-24.04 별도 배포판 사용, chromium 시스템 의존성 `install-deps` 수행.
  - 토폴로지(Q-4 (A)): WSL 셸 내부 실행만 검증 — Windows 데몬↔WSL dev 서버 하이브리드 토폴로지(`packages/daemon/src/root/os-adapters/index.ts:34-38`)는 미검증(관련 `INT-20261217-182318`).
- `wsl-hybrid` (2026-12-18, 기준 e875c38 + `INT-20261217-193005` 변경, Ubuntu-24.04): `pnpm test:e2e` **60 passed**(총 60), Exit 0, 3.6m.
- `wsl-hybrid` (2026-12-18, HEAD 35da9be + `INT-20261218-030506` 변경, Ubuntu 24.04 LTS, Node v24.22.2, pnpm 10.26.1): `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` **60 passed**, Exit 0, 7.2m.
- `wsl-hybrid` (2026-12-18, HEAD 3f047fe + `INT-20261218-030507` 변경, Ubuntu 24.04 LTS, Node v24.22.2, pnpm 10.26.1): `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e` **60 passed**(single-html 1 passed·skipped 0), Exit 0, 3.4m.
- AC-07(3 OS × 현행 10 projects/Fixture 6종) 전 project Pass를 주장하지 않음 — windows는 single-html이 문서화된 제약(Skip → `INT-20261218-030507`) (원인 ①② 루트 도출 결함은 `INT-20261217-193005`, ④는 `INT-20261218-030506`에서 수정 완료), 그 외 windows project·wsl-hybrid·macos Pass.
- UI 하네스는 fixture 문서에 `inspector.js`를 주입해 같은 페이지 Shadow DOM 패널을 조작한다(`e2e/README.md`).
- 문서 발견 사항(Q-2 (B), README 미수정): `e2e/README.md`의 "4개 Fixture" 기술 ↔ 실제 Fixture 6종, README의 `stat -f`는 macOS 전용, Windows 전역 pnpm 12.x 환경에서 Setup Order 실패(→ `INT-20261217-193007`).
