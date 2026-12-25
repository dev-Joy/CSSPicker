# Spec: npx 캐시 실행 서버의 프로젝트 루트 오도출 방어(Windows)
- Intent: [INT-20261225-003522](intent.md) | Status: planned | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:22+09:00

## 1. 개요
- **배경 및 원 요구**: `npx serve` 등 npx 캐시 정적 서버의 리스닝 CommandLine이 `%LOCALAPPDATA%\npm-cache\_npx\...\node_modules\`를 가리켜 Windows `deriveRootFromCommandLine`이 프로젝트 루트를 npx 캐시로 오도출할 가능성을 실측·방어한다(미실측 — planner 리스크 R-b, `INT-20261217-193005` 재실측 `2026-12-18`, 출처: `IDEA-20261218-030506`).
- **문제 핵심**:
  1. `packages/daemon/src/root/os-adapters/win32.ts:74-86`의 `deriveRootFromCommandLine`은 첫 절대경로 인자에서 `\node_modules\` 앞부분을 그대로 반환한다. 코드 판독상 `...\npm-cache\_npx\<hash>\node_modules\serve\build\main.js`가 입력되면 `...\npm-cache\_npx\<hash>`를 반환하며, `packages/daemon/src/` 전체에 `_npx`·`npm-cache` 필터는 `0건`이다.
  2. `packages/daemon/src/root/project-root-resolver.ts:312-340`의 `resolve`는 `fromManual` (`:317`) > `loopbackPortOf` (`:321`) > `fromPortQuery` (`:326`) > `fromSourcePathHints` (`:333`) > `fromWorkspaceCrossCheck` (`:338`) 순서로 실행된다. 따라서 포트 해석이 npx 캐시 경로를 채택하면 `fromSourcePathHints` 단계로 복구할 기회가 사라진다.
  3. `fromPortQuery` (`packages/daemon/src/root/project-root-resolver.ts:201-235`)는 폴백 경로 이중성을 가진다: `_npx\<hash>`에 `package.json` 등 표식이 있으면 `markerRoot !== null` 분기(`:213-215`)가 `isFallbackEligibleCwd` 가드를 거치지 않고 즉시 채택하며, 표식이 없더라도 `isFallbackEligibleCwd` (`packages/daemon/src/root/cwd-root-guard.ts:20-60`)는 홈·홈의 조상·드라이브/UNC 루트·비실경로만 차단하고 홈의 자손인 `npm-cache`/`_npx`는 통과시켜 `'port-cwd-fallback'`(`:216-226`)으로 채택한다.
- **선행 절차 (`D-01`)**: 오도출은 코드 판독으로만 확인됐고 실제 Windows CommandLine은 미확인이므로, Windows에서 `npx serve`를 실행해 실제 CommandLine 문자열과 도출 루트, `_npx\<hash>` 내 `package.json` 존재 여부를 먼저 실측한 뒤 방어 규칙을 확정·구현한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- Windows 환경에서 `npx serve`(및 필요 시 로컬 미설치 `npx vite`) 리스닝 프로세스의 실제 `Win32_Process.CommandLine` 문자열 및 `_npx\<hash>\package.json` 존재 여부 실측·기록(`D-01`).
- `@csspicker/daemon` Windows 어댑터(`packages/daemon/src/root/os-adapters/win32.ts`)의 `deriveRootFromCommandLine` 단계에서 npx 캐시 경로가 프로젝트 루트 후보로 도출되지 않도록 차단(`null` 반환으로 포트 해석을 종료해 `fromSourcePathHints` 단계로 위임).
- 실측된 실제 Windows CommandLine 문자열을 `packages/daemon/src/root/os-adapters/win32.test.ts` 단위 테스트 사례로 추가 및 기존 `pnpm dev`·`npm run dev`·`npx vite`·`next dev` 회귀 검증.
- `createWslDaemonCwdQuery` (`packages/daemon/src/root/os-adapters/wsl.ts:75`)가 `createWin32CwdQuery`를 재사용하므로 WSL interop 경로에도 동일 방어가 일관 적용됨을 확인.

### Out-of-scope
- Linux·macOS 전용 OS 어댑터의 프로젝트 루트 해석 로직 변경.
- `packages/shared` 공유 계약·스키마 변경 및 `fromManual` 최우선 해석 순서 변경.
- `docs/intent/done/INT-20261218-030506`(ID가 유사한 선택자 이스케이프 건 — 본 intent와 무관).
- `docs/intent/done/INT-20261218-030507-single-html-win32-root-unresolved/plan.md` §5 결정 근거에서 npx 오도출 위험 때문에 기각된 제품 보강안 `(a)`의 재도입.
- npx 외 타 패키지 매니저 캐시(`pnpm dlx`, `yarn dlx` 등)의 신규 실측·지원 확대(별도 intent 범위).

## 3. 영향 시스템 · 모듈 · 데이터
| 경로 : 라인 | 역할 / 확인된 사실 | 변경 여부 |
| :--- | :--- | :--- |
| `packages/daemon/src/root/os-adapters/win32.ts:74-86` | `deriveRootFromCommandLine`: `splitCommandLine` (`:59-69`)·`ABSOLUTE_WINDOWS_PATH` (`:71`)로 `\node_modules\` 포함 첫 절대경로 앞부분을 그대로 반환. `_npx`·`npm-cache` 필터 `0건`. | **수정 (핵심)** |
| `packages/daemon/src/root/os-adapters/win32.ts:21`, `:95-116`, `:118-127` | `WIN32_QUERY_TIMEOUT_MS = 5_000` (`:21`), `queryWin32Listener` (`:95-116`), `createWin32CwdQuery` (`:118-127` — `wslrelay.exe` 제외 `:122`, `deriveRootFromCommandLine(info.commandLine)` `:125`, `{ cwd, source: 'port-process-cwd' }` `:126`). | 참조 / 동작 유지 |
| `packages/daemon/src/root/os-adapters/win32.test.ts:47-56`, `:106-115` | `:47-56` `PNPM_VITE_CMD`, `NEXT_CHILD_CMD`; `:106-115` `deriveRootFromCommandLine` 4케이스(`VITE_CMD`, `next`, `--require=`, 상대경로). npx 사례 없음. | **수정 (테스트 추가)** |
| `packages/daemon/src/root/project-root-resolver.ts:166-173`, `:175-199`, `:201-235`, `:237-280`, `:312-340` | `fromManual` (`:166-173`), `fromAbsoluteHints` (`:175-199`), `fromPortQuery` (`:201-235`: `markerRoot !== null` 즉시 채택 `:213-215`, 미발견 시 `isFallbackEligibleCwd` 통과 후 `'port-cwd-fallback'` `:216-226`), `fromSourcePathHints` (`:237-280`), `resolve` (`:312-340`: `fromManual` `:317` > `loopbackPortOf` `:321` > `fromPortQuery` `:326` > `fromSourcePathHints` `:333` > `fromWorkspaceCrossCheck` `:338`). | 참조 (필요 시 연계 테스트만 보강) |
| `packages/daemon/src/root/cwd-root-guard.ts:20-60` | `isFallbackEligibleCwd`: 홈, 홈의 조상, 드라이브·UNC 루트, 비실경로만 차단하며 홈 자손인 `npm-cache`/`_npx`는 미차단. | 참조 (변경 불요) |
| `packages/daemon/src/root/os-adapters/index.ts:34-43` | `selectAdapter` `case 'win32'` 분기. | 참조 (변경 불요) |
| `packages/daemon/src/root/os-adapters/wsl.ts:67-89` | `createWslDaemonCwdQuery` (`:75`에서 `createWin32CwdQuery` 재사용 → WSL interop 경로 자동 파급). | 참조 (변경 불요) |
| `docs/intent/done/INT-20261217-193005-win32-native-port-root-unresolved/spec.md` §2 Out-of-scope, §9 | `R-05` "미실측, 범위 밖" 기록 및 `D-05` 정상 도출 기준선. | 참조 문서 |
| `docs/intent/done/INT-20261218-030507-single-html-win32-root-unresolved/intent.md` `## 배경 · 결정 · 참조`, `plan.md` §5 | "미실측 아이디어로 별도 캡처"(`intent.md` 범위 밖·전제), 제품 보강안 `(a)` 기각 근거(`plan.md` §5 결정 근거). | 참조 문서 |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (Windows 실측 선행, `D-01`)**: 구현 전 Windows 환경에서 `npx serve`(및 로컬 미설치 `npx vite` 가능 시) 실행 프로세스의 실제 `Win32_Process.CommandLine` 문자열, 기존 `deriveRootFromCommandLine` 반환값, `_npx\<hash>` 디렉터리 내 `package.json` 존재 여부를 실측해 기록한다.
- **FR-2 (npx 캐시 경로 차단)**: `deriveRootFromCommandLine` (`packages/daemon/src/root/os-adapters/win32.ts:74-86`)은 `...\node_modules\...` 앞부분에서 도출된 후보 루트가 npx 캐시 경로(예: `_npx` 세그먼트를 포함하는 npm-cache 하위 경로, FR-1 실측 결과로 패턴 최종 확정)에 해당하면 해당 후보를 프로젝트 루트로 채택하지 않는다. 다른 유효한 프로젝트 `node_modules` 인자가 없으면 `null`을 반환한다.
- **FR-3 (포트 해석 null 종료 및 힌트 폴백 유지)**: FR-2로 `deriveRootFromCommandLine`이 `null`을 반환하면 `createWin32CwdQuery` (`win32.ts:118-127`)가 `null`을 반환하고, `fromPortQuery` (`project-root-resolver.ts:201-235`)가 `null`로 끝나 `resolve` (`project-root-resolver.ts:312-340`)가 `fromSourcePathHints` (`:333`) 단계로 자연스럽게 넘어간다.
- **FR-4 (기존 정상 도출 및 수동 바인딩 불변)**: 이미 실측된 `pnpm dev`·`npm run dev`·`npx vite`(로컬 설치)·`next dev`의 프로젝트 루트 정상 도출(`INT-20261217-193005` `D-05`)과 `fromManual` (`project-root-resolver.ts:317`) 최우선 해석 순서를 깨지 않는다.
- **FR-5 (실측 사례 단위 테스트 반영)**: FR-1에서 확보한 실제 Windows CommandLine 문자열(개인 사용자명 등 민감 경로가 있다면 구조·구분자·세그먼트 형태를 유지한 익명화 경로로 치환)을 `packages/daemon/src/root/os-adapters/win32.test.ts`에 단위 테스트로 추가하고, `deriveRootFromCommandLine`과 `createWin32CwdQuery` 양쪽에서 `null` 반환을 검증한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (성능 · 타임아웃 불변)**: npx 캐시 판별은 순수 문자열·정규식 연산으로 수행하며 추가 파일시스템 I/O나 PowerShell 호출을 발생시키지 않는다. `WIN32_QUERY_TIMEOUT_MS = 5_000` (`win32.ts:21`) 및 WSL interop `timeoutMs: 2000` 동작을 변경하지 않는다.
- **NFR-2 (Windows 경로 대소문자 및 구분자 호환)**: Windows 경로는 대소문자 비구분(`/i`)과 역슬래시(`\`)·슬래시(`/`) 혼용을 모두 동일하게 처리한다.
- **NFR-3 (최소 변경 및 컨벤션 준수)**: `@csspicker/shared` 계약 변경·외부 런타임 의존성 추가 없이 `@csspicker/daemon` 내부에서만 최소 수정한다. `AGENTS.md §2` UTF-8(No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기 및 `AGENTS.md §4`(named export, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `.js` 상대 import)를 준수한다.
- **NFR-4 (환경 기준선)**: `intent.md` 작성 시점 HEAD `06d96d3`, 현재 HEAD `0679905`(`packages/daemon/src/root/**` 변경 없음). 검증은 `pnpm --filter @csspicker/daemon test` 및 `pnpm --filter @csspicker/daemon typecheck` 통과를 필수 조건으로 한다.

## 6. 인터페이스 · 데이터 스키마
- **확정(변경 없음)**:
  - `packages/shared` 스키마 및 `@csspicker/daemon` 외부 HTTP/MCP 인터페이스 변경 없음.
  - `deriveRootFromCommandLine(commandLine: string): string | null` (`packages/daemon/src/root/os-adapters/win32.ts:74`) 함수 시그니처 불변.
  - `createWin32CwdQuery(deps: Win32CwdQueryDeps): CwdQuery` (`win32.ts:118`) 시그니처 및 반환 계약(`{ cwd: string; source: 'port-process-cwd' } | null`) 불변.
- **초안(FR-1 실측 후 확정)**:
  - `packages/daemon/src/root/os-adapters/win32.ts` 내부 판별 헬퍼(예: `const isNpxCacheRoot = (candidate: string): boolean` 또는 정규식 상수 `NPX_CACHE_PATH`).
  - 후보 매칭 기준 초안: Windows 경로 세그먼트 단위로 `[\\/]npm-cache[\\/]_npx(?:[\\/]|$)` 및/또는 `[\\/]_npx[\\/][^\\/]+$` 형태를 대소문자 무시(`/i`)로 판별. **최종 정규식은 FR-1 Windows 실측 결과(기본 `%LOCALAPPDATA%\npm-cache\_npx\<hash>` 외 변형 여부) 확인 후 확정한다.**

## 7. 예외 · 엣지 케이스
- **E-1 (사용자 지정 `npm_config_cache` 경로)**: 사용자가 `npm_config_cache`를 기본 `%LOCALAPPDATA%\npm-cache`가 아닌 `D:\cache` 등으로 변경한 경우 `npm-cache` 세그먼트 없이 `D:\cache\_npx\<hash>\node_modules\...` 형태가 될 수 있다. 세그먼트 기반 `_npx` 패턴 설계 시 일반 프로젝트 폴더명 오탐(예: `my_npx_app`은 세그먼트 경계 `[\\/]_npx(?:[\\/]|$)`로 배제)과 균형을 맞춘다.
- **E-2 (대소문자 및 구분자 변형)**: `NPM-CACHE`, `_NPX`, 또는 슬래시(`/`)가 섞인 CommandLine(예: Git Bash/WSL interop 조합)에서도 동일하게 차단되어야 한다.
- **E-3 (큰따옴표 및 `--flag=` 접두 인자)**: `splitCommandLine` (`win32.ts:59-69`)이 큰따옴표를 제거하고 `arg.replace(/^--?[^=]+=/, '')` (`:76`)가 플래그 접두를 제거한 뒤의 `value`에 대해 npx 캐시 판별이 적용되어야 한다.
- **E-4 (로컬 미설치 `npx vite` vs 로컬 설치 `npx vite`)**:
  - 로컬 `node_modules`에 설치된 `npx vite`는 `<project>\node_modules\vite\bin\vite.js`를 실행하므로 정상 도출을 유지해야 한다(`FR-4`).
  - 로컬 설치 없이 npx 캐시에서 내려받은 `npx vite`는 `...\_npx\<hash>\node_modules\vite\...`를 실행하므로 차단(`null`)되어야 한다.
- **E-5 (복수 `node_modules` 인자 공존)**: CommandLine에 첫 번째 절대경로가 npx 캐시 경로이고 두 번째 인자에 실제 프로젝트 `node_modules` 경로가 공존하는 경우, 루프에서 `return null`로 조기 종료하지 않고 `continue`로 다음 인자를 검사하면 실제 프로젝트 루트를 구제할 수 있고, 다른 유효 인자가 없으면 최종 `null`을 반환한다.
- **E-6 (`fromPortQuery` 이중 우회 방어)**: `_npx\<hash>`에 `package.json`이 존재해 `markerRoot !== null` (`project-root-resolver.ts:213-215`)로 `isFallbackEligibleCwd`를 우회하든, 부재해 홈 자손 허용(`cwd-root-guard.ts:20-60`)으로 `'port-cwd-fallback'` (`:216-226`)을 타든, `deriveRootFromCommandLine` 단계에서 `null`을 반환하면 두 경로 모두 원천 차단된다.
- **E-7 (WSL interop 경로)**: `createWslDaemonCwdQuery` (`packages/daemon/src/root/os-adapters/wsl.ts:75`)가 `createWin32CwdQuery`를 재사용하므로, WSL 데몬이 Windows 네이티브 `npx serve` 포트를 조회할 때도 동일하게 `null`로 폴백한다.
- **E-8 (일반 프로젝트명에 `npx` 부분 문자열 포함)**: `C:\Users\dev\npx-demo\node_modules\vite\bin\vite.js` 또는 `D:\work\my_npx_app\node_modules\...` 같은 정상 프로젝트 경로는 오차단하지 않아야 한다.

## 8. 수용 기준 (AC-n)
- **AC-1 (실측 완료)**: Windows 환경에서 `npx serve` 실행 시 `Win32_Process.CommandLine` 원문과 `_npx\<hash>` 내 `package.json` 존재 여부가 실측·기록되어 있다(`FR-1`).
- **AC-2 (npx 캐시 오도출 차단)**: 실측된 `npx serve` CommandLine(및 `...\npm-cache\_npx\<hash>\node_modules\serve\build\main.js` 패턴, 대소문자/슬래시 변형 포함)을 `deriveRootFromCommandLine`과 `createWin32CwdQuery`에 입력했을 때 모두 `null`을 반환한다(`FR-2`, `FR-3`).
- **AC-3 (힌트 폴백 연계)**: `createWin32CwdQuery`가 `null`을 반환할 때 `fromPortQuery`가 `null`로 종료되어 `resolve`가 `fromSourcePathHints` 단계로 진행하고, `fromManual`이 존재하면 여전히 최우선 채택된다(`FR-3`, `FR-4`).
- **AC-4 (기존 정상 사례 무회귀)**: `PNPM_VITE_CMD`, `NEXT_CHILD_CMD`, `VITE_CMD`, 로컬 `npx vite`, `next`, `--require=`, 그리고 일반 프로젝트명(`npx-demo`, `my_npx_app`)에 대해 `deriveRootFromCommandLine` 및 `createWin32CwdQuery`가 기존과 동일한 프로젝트 루트를 반환한다(`FR-4`, `E-8`).
- **AC-5 (테스트 및 타입체크 통과)**: 실측 CommandLine 사례가 `packages/daemon/src/root/os-adapters/win32.test.ts`에 추가되고 `pnpm --filter @csspicker/daemon test` 및 `pnpm --filter @csspicker/daemon typecheck`가 Exit Code 0으로 통과한다(`FR-5`, `NFR-4`).

## 9. 가정과 리스크
- **확정 결정 (`D-01`)**: Windows 실측을 먼저 하고 방어를 정한다 — 근거: 오도출은 코드 판독으로만 확인됐고 실제 CommandLine은 미확인.
- **가정**:
  - 로컬 설치가 없는 `npx vite`도 npx 캐시(`_npx\<hash>`)에서 실행될 수 있다(추정, 미확인).
  - Windows 실측 환경(PowerShell + Node/npx)이 구현 착수 시점에 접근 가능하다.
- **리스크 및 대응**:
  - **R-1 (실측 결과 가설과 상이)**: 실제 Windows `npx serve`의 리스닝 프로세스 CommandLine이 `npm-cache\_npx`를 포함하지 않거나 다른 형태(예: 전역 설치/래퍼 프로세스)일 수 있다 → `D-01`에 따라 Step 1 실측 직후 CommandLine 원문을 확인하고, 오도출이 재현되지 않거나 패턴이 다르면 방어 조건을 실측 근거에 맞춰 조정(또는 불필요 시 범위 재판단)한다.
  - **R-2 (오탐으로 정상 프로젝트 경로 차단)**: 느슨한 문자열 검사(`includes('npx')`)를 쓰면 `npx-demo` 등 정상 프로젝트가 차단될 수 있다 → 경로 세그먼트 경계 기반 정규식(`[\\/]_npx(?:[\\/]|$)` 등)을 사용하고 `E-8` 단위 테스트로 방어한다.
  - **R-3 (WSL interop 회귀)**: `wsl.ts:75`가 `createWin32CwdQuery`를 재사용하므로 win32 변경이 WSL 테스트에 영향을 줄 수 있다 → `pnpm --filter @csspicker/daemon test` 전체 실행으로 `wsl.test.ts`·`project-root-resolver.test.ts` 동시 검증한다.

### 인계 충실성 대조표 (11범주)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (`IDEA-20261218-030506`, planner 리스크 R-b, `INT-20261217-193005` 재실측 `2026-12-18`) | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제` (`%LOCALAPPDATA%\npm-cache\_npx\...\node_modules\`, `fromSourcePathHints` 복구 불가, Windows npx 사용자) | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` (npx 캐시 미채택, 포트 해석 null → 힌트 단계, 실제 CommandLine 기록·단위 테스트) | §4·§8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` (`win32.ts:74-86`, `win32.test.ts:106-115`, `project-root-resolver.ts`, `cwd-root-guard.ts`, `INT-20261217-193005` `spec.md` §2/§9 R-05, `INT-20261218-030507` `intent.md` 범위 밖·전제/`plan.md` §5) | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`pnpm dev`·`npm run dev`·`npx vite`·`next dev` 정상 도출 유지, `INT-20261217-193005 D-05`, 수동 바인딩 최우선) | §5·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (Windows 실측 선행, 근거: 코드 판독만 확인·실제 CommandLine 미확인) | §1·§9 | §2·§5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (`done/INT-20261218-030506` 선택자 이스케이프 건 별개, Linux·macOS 미대상) | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `- 참조:` (`INT-20261218-030507` `plan.md` §5 제품 보강안 `(a)` npx 오도출 위험으로 기각) | §2·§6·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (HEAD `06d96d3`/현재 `0679905`, `...\npm-cache\_npx\<hash>\node_modules\serve\build\main.js` → `...\npm-cache\_npx\<hash>`, 미확인 2건, `pnpm --filter @csspicker/daemon test`) | §1·§5·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 제약`(로컬 미설치 `npx vite` 캐시 실행 추정) · `## 미해결 질문`(`- 없음`) | §7·§9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (첫 행동: Windows에서 `npx serve` CommandLine·도출 루트 실측, Spec/Plan Gate 선행) | §1·§9(모의 독해) | §2·§3·§6 | 통과 |

- **새 세션 모의 독해 판정**: 통과 — 본 `spec.md`와 `plan.md`만으로 별도 대화 이력 없이 Step 1(Windows `npx serve` CommandLine 실측)부터 `win32.ts` 방어 구현, `win32.test.ts` 테스트 추가, `pnpm --filter @csspicker/daemon test`·`typecheck` 검증까지 즉시 실행 가능하다.

## 10. 미해결 질문 (Open questions)
- 없음
