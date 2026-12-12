# Spec: 루트 표식 없는 폴더의 단일 HTML projectRoot 미확정 보강
- Intent: [INT-20261211-214413](intent.md) | Status: planned | 작성일: 2026-12-12
- Intent updated_at: 2026-12-11T21:47:57+09:00

## 1. 개요
- **원 요구 (IDEA-20261211-205305)**: 루트 표식(.git·package.json·pnpm-workspace.yaml)이 없는 폴더에서 정적 서빙한 단일 HTML은 daemon이 projectRoot를 확정하지 못해 `unresolved`가 되고, workspaceRoot 지정 조회(workspace-isolation-filter)에서 제외된다(R-N1). 출처: 비React 단일 HTML 지원 intent의 정합성 리뷰(2026-12-11).
- **문제**: `findWorkspaceRoot`는 표식 4종만 상향 탐색해 전무하면 null을 반환하고(`packages/daemon/src/root/workspace-root.ts:90`), `fromPortQuery`는 cwd와 표식 루트가 **둘 다** non-null일 때만 확정한다(`packages/daemon/src/root/project-root-resolver.ts:151-153`). 그 결과 `UNRESOLVED`(`:51`)가 되어 격리 필터의 `isConfirmed`(`packages/daemon/src/isolation/workspace-isolation-filter.ts:55-62`)와 `crossConfirm`(`:452-454`)에서 모두 제외된다.
- **목표 (D-02 확정: ③ 둘 다)**: ① 표식 부재 시 **포트 리스닝 프로세스 cwd 디렉터리 자체**를 루트로 쓰는 제한적 폴백(신뢰 소스 기반 — 추측 금지 원칙과 양립) ② 폴백 불가(홈 디렉터리·파일시스템 루트 및 그 상위 cwd) 시 확장/`z_skill_csspicker`에 "루트 표식(git init 등) 필요" 안내 노출.
- **설계 원칙**: 신뢰 소스는 `CwdQuery`(포트 리스닝 프로세스 cwd) 하나뿐이며 데몬 `process.cwd()`는 어떤 단계에서도 사용하지 않는다(NFR-03, `packages/daemon/src/root/project-root-resolver.ts:16`). 폴백은 "표식 루트가 **없을 때만**" 발동해 기존 확정 결과를 바꾸지 않는다(회귀 0).
- **인계 지시 반영**: intent 인용 라인 재실존 정정 3건(§3.1), 폴백 도입 시 기대값 갱신 대상 4건(§3.2), 미확정 설계 선택 3건은 §10 Q1~Q3 답변(2026-12-12)으로 **확정**했다 — Q1=(b) 신규 값 `'port-cwd-fallback'`, Q2=(c) (a)+(b) 병행 가드, Q3=(d) 항목 배지 + 스킬 문서(전역 notice 제외). 인용 오기는 **사실 기록만** 남기고 `intent.md`는 수정하지 않는다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - **계약 SSOT 선행 갱신(Q1=b)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.6.1(확정 순서 절 — "3단 확정" 목록과 "모두 실패 → unresolved" 서술, 536~546행 구간)에 폴백 1줄을 **먼저** 기재하고 §6.6.5 교차 확정 절과의 정합 1줄을 병기한다(AGENTS.md §4.2). 함께 §6.1.5 `ProjectRootResolutionSource` 코드 블록(§6.1.5 + 216행, 6종→7종)의 enum 목록도 `packages/shared/src/schemas/verification.ts`와 **순서까지 일치**하도록 동기화한다 — 코드 블록만 6종으로 남으면 계약 SSOT가 실제 스키마와 드리프트한다. 본 단계(문서 갱신)에서는 수정하지 않고 **plan Step 1**로 이관한다.
  - `packages/shared` 계약: `ProjectRootResolutionSource`(`packages/shared/src/schemas/verification.ts:4-11`)에 **`'port-cwd-fallback'`** 추가(6종 → 7종). 계약 SSOT 갱신 이후에만 반영(FR-4).
  - daemon 루트 해석: 폴백 가드 유틸(`packages/daemon/src/root/cwd-root-guard.ts` 신규) + `fromPortQuery` 폴백 확정 분기 + `rootResolutionSource = 'port-cwd-fallback'` 표기(§4 FR-1~FR-4).
  - daemon 격리 필터: **로직 변경 없음** — 폴백 확정 항목이 기존 `isConfirmed`/`isWithinRoot` 경로로 포함되는지 회귀 테스트로 고정한다(기존 (b)는 `projectRoot` 부재라 제외 기대 유지 + 제목 완화, 포함 경로는 신규 (c) 케이스로 추가 — §3.2). 신규 값은 `isConfirmed`의 `!== 'unresolved'` 판정을 자동 통과한다.
  - 확장 안내 UI: `packages/extension/components/`의 **항목 단위** 배지·안내문(`QueueItemRow`·`StatusBadge` 패턴) 및 해당 컴포넌트 테스트. 판별은 `verification.rootResolutionSource === 'unresolved'`(신규 데몬 필드 0). **전역 notice는 채택하지 않는다**(Q3=d).
  - `z_skill_csspicker` 문서 1줄: **이 저장소 커밋 대상이 아니다** — 사용자 전역 자산(`~/.zAgentSet/skills/z_skill_csspicker/`)이며 별도 zAgentSet 자산 규약(인코딩·배포 `sync`)을 따른다. plan Step 7로 분리하고 검증은 `git status` 무영향 확인 수준으로 한정한다.
- **Out-of-scope (범위 밖·전제)**
  - React/빌드 프로젝트의 경로 해석 로직·우선순위(수동 바인딩 > 포트 cwd > workspaceRoot 교차 확인) 변경.
  - 데몬 `process.cwd()` 사용, "가장 가까운 `package.json`" 추정 범위 확대, 홈 디렉터리·파일시스템 루트 폴백(차단 대상).
  - 다중 HTML·외부 CSS 파일 지원, `crossConfirm`의 `ambiguous` 제외 규칙(§6.6.5) 완화.
  - win32 명령줄 유도 루트(`deriveRootFromCommandLine`)를 포트 cwd와 동급 신뢰 소스로 승격하는 것.
  - 전역 `notice` 기반 안내(`packages/extension/entrypoints/sidepanel/App.tsx:962-966` 패턴) — Q3에서 제외.
- **전제**: 사용자는 daemon 페어링을 마쳤고, 대상은 확장이 큐잉한 항목의 `origin`으로 포트 리스닝 프로세스 cwd를 조회할 수 있는 로컬 루프백 환경이다. 이 전제가 깨지면(조회 실패 = null) 폴백도 발동하지 않는다.

## 3. 영향 시스템 · 모듈 · 데이터
| 영역 | 경로:라인 | 현재 사실 | 영향 |
| :--- | :--- | :--- | :--- |
| 계약 SSOT | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.6.1(536~546행 구간), §6.6.5 | 3단 확정(수동 > ① 포트 cwd > ② 교차 확인), "모두 실패 → `unresolved`(추측 금지)" | **선행 갱신(plan Step 1)** — 폴백 1줄 + 교차 확정 절 정합 1줄. 본 문서 갱신 단계에서는 미수정 |
| shared 계약 | `packages/shared/src/schemas/verification.ts:4-11` | `ProjectRootResolutionSource` 6종 enum SSOT(`manual-binding`·`absolute-path-walkup`·`port-process-cwd`·`wsl-bridge-cwd`·`workspace-root-cross-check`·`unresolved`) | **`'port-cwd-fallback'` 추가(7종)** — 계약 SSOT 갱신 후 반영 |
| shared 계약 | `packages/shared/src/schemas/verification.ts:16-17` | `projectRoot: z.string().optional()` + `rootResolutionSource` 필수 | 변경 없음(폴백은 `projectRoot` 채움) |
| 루트 해석 | `packages/daemon/src/root/workspace-root.ts:47-50` | `findWorkspaceRoot(absRealPath, fs): Promise<string \| null>` | 시그니처 유지 — 폴백은 호출부(`fromPortQuery`)에서 판정 |
| 루트 해석 | `packages/daemon/src/root/workspace-root.ts:90` | `pnpmRoot ?? workspacesRoot ?? gitRoot ?? nearestPackageJson`, 표식 전무 시 null, cwd 폴백 없음 | 변경 없음(폴백의 근거 조건) |
| 루트 해석 | `packages/daemon/src/root/workspace-root.ts:55-58`, `:60-89`, `:78-80`, `:81-83`, `:84-87` | 수집 변수 4개, 상향 루프, exists 예외 catch, `.git` break, 파일시스템 루트 break | 변경 없음 |
| 루트 해석 | `packages/daemon/src/root/project-root-resolver.ts:14-16` | 우선순위 주석(수동 > ① 포트 cwd > ② workspaceRoot 교차 확인 > unresolved), 데몬 cwd 미사용(NFR-03) | 주석에 폴백 1줄 추가 |
| 루트 해석 | `packages/daemon/src/root/project-root-resolver.ts:138-159` | `fromPortQuery`: `:148` `cwdQuery(port)`, `:149` `realDirectory`, `:150` `findWorkspaceRoot`, `:151-153` **둘 다 non-null일 때만** 확정, `:142-145` origin 캐시·TTL·실패 캐시 | **폴백 분기 추가 지점**(plan Step 4) |
| 루트 해석 | `packages/daemon/src/root/project-root-resolver.ts:51` | `const UNRESOLVED = Object.freeze({ source: 'unresolved' })` | 변경 없음 |
| 루트 해석 | `packages/daemon/src/root/project-root-resolver.ts:184-205` | `resolve()`: `:187`·`:196` 비로컬 reason `non-local-origin`, `:198-203` 실패 경로, `:204` `(await fromWorkspaceCrossCheck(...)) ?? UNRESOLVED` | 변경 없음 |
| 루트 해석 | `packages/daemon/src/root/project-root-resolver.ts:67-80` | `realDirectory`(realpath + 디렉터리 판정, fs 주입) | **가드에 동일 fs 주입 형태 재사용** |
| 가드(신규) | `packages/daemon/src/root/cwd-root-guard.ts`(신규) | 없음 | **신규 모듈** — `isFallbackEligibleCwd`(§6.2) |
| cwd 소스 | `packages/daemon/src/root/os-adapters/types.ts:20-27` | `CwdQueryResult = { cwd; source: 'port-process-cwd'\|'wsl-bridge-cwd' }`, `CwdQuery = (port) => Promise<CwdQueryResult\|null>`, `:21` 절대경로(데몬 런타임 형식), `:26` 실패는 null | 변경 없음(가드 입력 계약) |
| cwd 소스 | `packages/daemon/src/root/os-adapters/index.ts:31-44`, `:47-58` | 런타임 디스패치(darwin/win32 네이티브→WSL 브리지/wsl/linux), 예외 null 강등 | 변경 없음 |
| cwd 소스 | `packages/daemon/src/root/os-adapters/darwin.ts:38-46` | `lsof -a -d cwd -Fn -p <pid>`, `:45` `startsWith('/')`만 채택 | 변경 없음 |
| cwd 소스 | `packages/daemon/src/root/os-adapters/linux.ts:102-112` | `readProcCwd` → `readlink /proc/<pid>/cwd`, `:108` `startsWith('/')`만 | 변경 없음 |
| cwd 소스 | `packages/daemon/src/root/os-adapters/wsl.ts:50-55`, `:77-88` | `readlink /proc/<pid>/cwd` → `wslpath -w` 변환, 로컬 실패 시 원격 어댑터 위임 | 변경 없음 |
| cwd 소스 | `packages/daemon/src/root/os-adapters/win32.ts:5-6`, `:61`, `:64-76`, `:70-72`, `:116` | Win32_Process에 cwd 없음(주석), `ABSOLUTE_WINDOWS_PATH`(`/^(?:[A-Za-z]:[\\/]\|[\\/]{2}[^\\/]+[\\/])/`), `deriveRootFromCommandLine`이 `\node_modules\` 앞부분 반환 → `C:\node_modules\...` 형태에서 `index = 2`라 **`'C:'` 반환 가능**, `wslrelay.exe` → null | 가드에서 `'C:'`·UNC 단독 처리 + `ABSOLUTE_WINDOWS_PATH` 준용(§6.2, §7 E-4·E-5) |
| 경로 형식 선례 | `packages/daemon/src/isolation/workspace-isolation-filter.ts:67`, `:68` | `WINDOWS_DRIVE_PREFIX = /^[A-Za-z]:[\\/]/`, `UNC_PATH_PREFIX = /^[\\/]{2}[^\\/]/` | 가드 정규식 재사용(Q2=b) |
| 경로 형식 선례 | `packages/daemon/src/path/wsl-path-bridge.ts:59-86` | `toRuntimePath` (WSL↔Windows 경로 변환, `abs-posix`·`abs-win`·`unc`) | 가드의 런타임 경로 정규화 근거(Q2=b) |
| 홈 주입 선례 | `packages/daemon/src/bin.ts:42` | `const homeDir = deps.homeDir ?? homedir();` (테스트 주입 가능) | 가드 `homeDir` 의존성 주입 형태 근거 |
| 격리 필터 | `packages/daemon/src/isolation/workspace-isolation-filter.ts:16-22` | 헤더 4규칙(확정 항목 포함 관계·미확정 교차 확정·생략 시 전체·루트 밖 제거) | 주석 1줄(폴백 확정 항목 = 확정 취급) |
| 격리 필터 | `packages/daemon/src/isolation/workspace-isolation-filter.ts:55-62` | `isConfirmed` = `projectRoot` 존재 + 비어있지 않음 + `rootResolutionSource !== 'unresolved'` | **변경 없음** — `'port-cwd-fallback'`은 `!== 'unresolved'`라 자동 통과 |
| 격리 필터 | `packages/daemon/src/isolation/workspace-isolation-filter.ts:443-488` | `crossConfirm`: `:448-450` `non-local-origin` → null, `:452-454` `source === 'unresolved'` → null, `:455-462` 정규화, `:463-466` 후보 0건 null, `:468-474` `options.verify`, `:477-479` `ambiguous` → null | 변경 없음 |
| 격리 필터 | `packages/daemon/src/isolation/workspace-isolation-filter.ts:492-556` | `:494` 생략 → 전부 포함, `:510-514` `workspace-root-not-provided` 경고, `:516-519` normalize null → 빈 결과, `:523` 확정 분기, `:526-539` `isWithinRoot`, `:541-555` 미확정 `crossConfirm` 필수 | 변경 없음(회귀 대상) |
| 파급 | `packages/daemon/src/pipeline/change-pipeline.ts:459-464`, `:476-479`, `:493-500`, `:501-509` | resolve → `projectRoot`(undefined 허용), 후보는 둘 다일 때만, reason 산정, anchor 입력 | 변경 없음(회귀) |
| 파급 | `packages/daemon/src/anchor/code-anchor-verifier.ts:891-896`, `:917-919`, `:1027` | `projectRoot === undefined` 또는 후보 0건 → `ambiguous('file-not-found')` | 변경 없음 |
| 파급 | `packages/daemon/src/cache/anchor-result-cache.ts:31`, `:40` | 캐시 키에 `projectRoot ?? ''` 포함 | 변경 없음(폴백 루트별 키 분리) |
| 파급 | `packages/daemon/src/routes/changes.ts:80-94`, `:139-146`, `:163-166`; `packages/daemon/src/change-store.ts:30-36`, `:85`, `:280` | `applyIsolation` → `updateResolution`, `ListPendingOptions.predicate` | 변경 없음 |
| 소비자 | `packages/mcp-server/src/tools.ts:47-49`, `packages/mcp-server/src/daemon-client.ts:291`, `:309-310` | MCP description·workspaceRoot 전달 | 변경 없음(신규 enum 값은 통과 전달) |
| 소비자 | `packages/shared/src/schemas/http.ts:45`, `:57`; `packages/shared/src/schemas/mcp.ts:15`; `packages/daemon/src/server.ts:201-206`, `:223` | workspaceRoot optional 전달·resolver 조립 | **resolver 옵션(`homeDir`·`runtime`) 주입 지점** — 호출부 8곳 동시 수정(plan Step 4) |
| 확장 UI | `packages/extension/components/QueueItemRow.tsx:56-59`, `:94-99`, `:101-109` | 경고 플래그 계산, fuchsia 안내문, rose + `data-warning` + `role="status"` | **항목 안내문 추가 지점**(Q3=d) |
| 확장 UI | `packages/extension/components/StatusBadge.tsx:48-55`, `:56-60`, `:61-68`, `:69-73` | skip 사유·`definition-location-unresolved`·`protected-area`·`unknown-after-sync`·`detached-target` 배지 | **배지 추가 지점**(Q3=d) |
| 확장 데이터 | `packages/extension/lib/edit-store/types.ts:59`, `:89`; `packages/extension/lib/edit-store/batch.ts:104`; `packages/extension/lib/edit-store/reducer.ts:156` | EditItem이 `verification?: SourceAnchorVerification`를 이미 보유 | `rootResolutionSource === 'unresolved'`로 UI 판별 가능 — 신규 데몬 필드 불필요 |
| 스킬(저장소 밖) | `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md:28`, `:39`, `:69-79`; `~/.zAgentSet/skills/z_skill_csspicker/references/exceptions.md:15`, `:16` | S2b/E-11 안내 슬롯·경고 배지 1줄 목록·E-11/E-12 | **저장소 밖 자산** — plan Step 7(본 문서 단계에서는 위치만 인용, 파일 수정 금지) |
| 테스트 | `packages/daemon/src/root/project-root-resolver.test.ts:142-153` | "표식 없는 cwd → unresolved" 단언 2건 | **기대값 갱신**(§3.2-1) |
| 테스트 | `packages/daemon/src/isolation/workspace-isolation-filter.test.ts:27-55`, `:69-80`, `:187-202`, `:204-242`, `:244-257` | 임시 트리 세팅, `unresolved()` 헬퍼, `documentTarget` describe·`singleHtml` 헬퍼, (a) 확정 포함, **(b) `projectRoot` 부재 항목 제외(필터 레벨 동작)** | `:244-257` **(b) 제외 기대값 유지 + 제목만 완화**, 신규 (c) `'port-cwd-fallback'` 확정 케이스 추가(§3.2-2) |
| 테스트 | `packages/daemon/src/routes/changes.test.ts:848-860` | 바인딩 없는 Origin + cwd null → unresolved, claim 시 교차 확정 | cwd null 경로는 폴백 미발동 — 유지 확인 |
| 테스트(신규) | `packages/daemon/src/root/cwd-root-guard.test.ts`(신규) | 없음 | **신규 테스트** — 차단 3형태·경계 허용(§6.2) |

### 3.1 intent 인용 라인 정정 (사실 기록, `intent.md` 미수정)
| # | intent 기록 | 실측 정답 | 근거 |
| :--- | :--- | :--- | :--- |
| 1 | core 계약 spec "모두 실패 → unresolved(추측 금지)"를 525행으로 인용 | **546행** (§6.6.1) | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.6.1 확정 순서 절 |
| 2 | core 계약 spec "미확정 항목은 exact/anchored일 때만 교차 확정 … 추측 금지"를 561행으로 인용 | **582행** (§6.6.5) | 같은 문서 §6.6.5 격리 필터 절 |
| 3 | 비React 단일 HTML spec 41행을 "daemon 로직 변경 없음" 서술문으로 인용 | 41행은 **변경 파일 표 행**이며, 같은 취지 문장은 `plan.md` 18행 | `docs/intent/done/INT-20261211-140648-non-react-single-html-support/` |

- 정정 사유: `scripts/verify-docs.mjs` r4(`no-line-ref`)가 `.md:NNN` 표기를 금지하므로 라인 번호는 "§n + N행" 형식으로만 기록한다(본 문서 r4 위반 0건 유지).
- `intent.md`는 본 단계에서 수정 금지이므로 정정 내용은 본 spec에만 남긴다(후속 갱신 시 반영 후보).

### 3.2 폴백 도입 시 후속 갱신 대상 (필수)
1. `packages/daemon/src/root/project-root-resolver.test.ts:142-153` — 표식 없는 cwd를 `unresolved`로 단언하는 2건이 폴백 채택 시 **확정으로 바뀐다**. "차단 대상(홈·루트)은 여전히 unresolved", "일반 디렉터리는 `'port-cwd-fallback'`으로 확정" 2케이스로 분리한다.
2. `packages/daemon/src/isolation/workspace-isolation-filter.test.ts:244-257` — 기존 (b) 케이스는 `projectRoot`가 없어 `isConfirmed`(`packages/daemon/src/isolation/workspace-isolation-filter.ts:55-62`)의 3조건 중 첫 조건 `projectRoot !== undefined`(`:60`)에서 먼저 탈락하므로 **포함으로 바꿀 수 없다** → (b)는 **제외 기대값 유지 + 제목만 완화**(`'(b) excludes an item without a confirmed projectRoot (filter-level behavior)'`)하고, **신규 (c) 케이스**로 `rootResolutionSource: 'port-cwd-fallback'` + `projectRoot: <root>` 항목이 해당 root 조회에 포함되고 형제 root(`projectB`) 조회에서 제외되는 경계를 고정한다(필터 **로직 무변경** — `'port-cwd-fallback'`은 `:62`의 `!== 'unresolved'`를 자동 통과).
3. `packages/daemon/src/routes/changes.test.ts:848-860` — cwd null 경로는 폴백 미발동이므로 기대값 유지 확인(변경 시 사유 기록).
4. `packages/shared/src/schemas/verification.ts:4-11`(Q1=b 확정) 및 코어 계약 spec §6.6.1(536~546행 구간)·§6.6.5 정합 1줄(Q1=b 선행 갱신 → plan Step 1·2).
5. (신규) `packages/daemon/src/root/cwd-root-guard.test.ts` — 가드 판정 8단계(§6.2) 전 케이스 고정.
6. (신규) `packages/extension/components/` 항목 안내 테스트 — `unresolved`만 노출, 확정 항목 미노출(AC-6).

## 4. 기능 요구사항 (FR-n)
- **FR-1 (폴백 확정)**: `fromPortQuery`에서 `cwdQuery(port)` 결과가 non-null이고 `findWorkspaceRoot(cwd)`가 null이며 **FR-2 가드를 통과**하면 `projectRoot = realDirectory(cwd)`(realpath 검증 완료 절대경로), `source = 'port-cwd-fallback'`으로 확정한다. 세 조건 중 하나라도 불충족이면 기존과 동일하게 `null`을 반환해 `UNRESOLVED` 유지 경로를 보존한다.
- **FR-2 (차단 가드 · 신규 모듈)**: `packages/daemon/src/root/cwd-root-guard.ts`(순수 함수·fs 주입)에 `isFallbackEligibleCwd(cwd, { fs, homeDir, runtime }): Promise<boolean>`를 신설하고, §6.2 판정 순서대로 다음 cwd는 `false`(폴백 금지)를 반환한다 — ① 빈·공백 문자열 ② win32 드라이브 상대 표기 `C:`(구분자 없음) ③ UNC 루트 단독(`\\server\share`, `\\wsl$\<distro>`) ④ **비절대 경로**·realpath 실패·비디렉터리 ⑤ 파일시스템 루트(`/`, `C:\`, `\\wsl$\<distro>\`) ⑥ 홈 디렉터리와 동일 ⑦ **홈 디렉터리의 조상**(`/Users`, `/home`, `C:\Users` 등 = 홈보다 상위 cwd). 그 외 실존 일반 디렉터리는 `true`.
- **FR-3 (source 표기 · 확정)**: 폴백 확정 항목의 `rootResolutionSource`는 **신규 값 `'port-cwd-fallback'`**으로 기록한다(Q1=b). 기존 `'port-process-cwd'`는 "표식 루트를 cwd에서 찾은 경우"의 의미를 유지해 재사용하지 않는다.
- **FR-4 (계약 SSOT 선행 갱신)**: `'port-cwd-fallback'` 추가는 공개 계약 변경이므로 ① 코어 계약 spec §6.6.1(536~546행 구간) 확정 순서 절에 폴백 1줄 + §6.6.5 정합 1줄을 **먼저** 기재하고, 같은 문서 §6.1.5(§6.1.5 + 216행) `ProjectRootResolutionSource` 코드 블록의 enum 목록을 6종→7종으로 동기화한다(**`'wsl-bridge-cwd'` 다음·`'workspace-root-cross-check'` 앞**으로 넣어 `packages/shared/src/schemas/verification.ts`와 순서까지 일치, plan Step 1) → ② `ProjectRootResolutionSourceSchema`(`packages/shared/src/schemas/verification.ts:4-11`)에 값을 추가(plan Step 2) 순서를 지킨다(AGENTS.md §4.2). §6.1.5 코드 블록 동기화 누락은 계약 SSOT 드리프트이므로 순서 위반과 동일하게 완료로 인정하지 않는다.
- **FR-5 (격리 필터 정합)**: 폴백 확정 항목은 `isConfirmed` 3조건(`:55-62`)을 만족하고(신규 값은 `!== 'unresolved'`로 자동 통과 — 필터 코드 변경 0건), workspaceRoot 지정 조회에서는 `isWithinRoot(projectRoot, root)`인 경우에만 포함되며, 그 외에는 기존과 동일하게 제외된다. 격리 필터 로직은 변경하지 않고 회귀 테스트로만 고정한다 — 기존 (b) 케이스는 `projectRoot` 부재라 제외 기대값을 **유지**하고 제목만 완화하며, 포함 경로는 신규 (c) `'port-cwd-fallback'` 확정 케이스로 검증한다.
- **FR-6 (확장 항목 안내)**: `unresolved`가 유지된 큐 항목에 **항목 단위 배지 + 안내문**을 노출한다(Q3=d). 판별은 `item.verification?.rootResolutionSource === 'unresolved'`, 배지는 `StatusBadge` 패턴(`data-badge="project-root-unresolved"`), 안내문은 `QueueItemRow` 패턴(`data-warning="project-root-unresolved"` + `role="status"`)을 사용한다. 전역 notice는 사용하지 않는다.
- **FR-7 (스킬 문서 안내 · 저장소 밖)**: `~/.zAgentSet/skills/z_skill_csspicker/SKILL.md` E-11 슬롯과 `references/exceptions.md`에 "루트 표식 필요" 1줄을 추가한다. 이 자산은 **본 저장소 커밋 대상이 아니며** zAgentSet 자산 규약(인코딩 No BOM·LF, 별도 배포 `sync`)을 따른다.
- **FR-8 (불변)**: 표식 있는 프로젝트의 해석 결과, React 경로 `verification`, `crossConfirm` 규칙(`ambiguous` 제외), 포트 캐시 TTL 동작은 변경 전과 동일하다. 안내로 인해 추측 확정이 발생해서는 안 된다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (신뢰 소스)**: 폴백 근거는 `CwdQuery` 결과만 사용한다. 데몬 `process.cwd()`·"가장 가까운 package.json" 확대는 금지(NFR-03, `packages/daemon/src/root/project-root-resolver.ts:16`). 홈 경로는 **주입된 `homeDir`**(`packages/daemon/src/bin.ts:42` 선례)만 비교에 사용하고 데몬 실행 위치 추정에 쓰지 않는다.
- **NFR-2 (보안·노출 방지)**: 홈 디렉터리·파일시스템 루트 및 **그 상위 cwd(홈의 조상)**를 projectRoot로 확정하지 않아 홈 트리 전체가 MCP 격리 대상으로 노출되는 것을 차단한다. 차단 시 동작은 현재와 동일(제외)하다. 차단 판정은 **문자열 경로(a) + 런타임 정규화(b) 양쪽**에서 수행해 win32·WSL 표기 우회를 막는다.
- **NFR-3 (성능)**: 폴백 판정은 추가 프로세스 조회 0건·realpath 1~2회·문자열 비교 O(1) 수준이며, `realDirectory` 1회와 기존 포트 캐시(TTL)를 그대로 사용한다. 가드는 네트워크·자식 프로세스를 호출하지 않는다.
- **NFR-4 (호환성)**: enum **추가 값**이므로 기존 6종 값의 의미·직렬화 결과는 불변(하위 호환). 소비자(`isConfirmed`·MCP 응답)는 `'unresolved'`만 특별 취급하므로 코드 변경 0건. 계약 SSOT → shared 순서를 준수한다.
- **NFR-5 (의존·문법)**: `enum`·`namespace` 대신 `as const` 유니언, 타입 전용 `import type`, Node 대상 패키지 상대 import `.js` 확장자(AGENTS.md §4.3). `shared`는 `zod` 외 런타임 의존 추가 금지. 가드 모듈은 `node:path`·`node:os` 타입만 사용하고 `os.homedir()`는 **직접 호출하지 않고 주입**받는다(순수 함수 유지).
- **NFR-6 (인코딩·줄바꿈)**: 신규·수정 파일 UTF-8 No BOM·순수 LF·파일 끝 개행·2-space. 저장소 밖 스킬 문서도 zAgentSet 규약(No BOM·LF)을 따른다.
- **NFR-7 (환경·재현)**: 표식 없는 임시 폴더에 `index.html`을 두고 `npx serve` 등으로 정적 서빙 → 확장에서 변경 큐잉 → workspaceRoot 지정 조회 시 해당 항목 미포함이 현재 재현이다. 런타임별 cwd 소스가 다르다(darwin `lsof`, linux `/proc`, wsl `wslpath`, win32 CommandLine 유도) — win32는 cwd가 아닌 유도값이라 §7 E-4 리스크를 동반한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 `fromPortQuery` 폴백 분기 — [확정: "표식 루트 우선, 없을 때만 cwd 폴백, 가드 실패 시 unresolved"]
```ts
// packages/daemon/src/root/project-root-resolver.ts (fromPortQuery 내부) — [초안: 구현 형태]
const result = await options.cwdQuery(port);
const cwd = result === null ? null : await realDirectory(fs, result.cwd);
const markerRoot = cwd === null ? null : await findWorkspaceRoot(cwd, fs);
if (result !== null && markerRoot !== null) {
  value = { projectRoot: markerRoot, source: result.source }; // 기존 경로 — 의미 불변
} else if (
  result !== null &&
  cwd !== null &&
  (await isFallbackEligibleCwd(cwd, { fs, homeDir: options.homeDir, runtime: options.runtime }))
) {
  value = { projectRoot: cwd, source: 'port-cwd-fallback' };  // 신규 폴백(FR-1)
}
// 그 외: value = null (기존과 동일하게 UNRESOLVED 유지)
```
- 가드 입력 `cwd`는 **`realDirectory` 결과**(realpath 검증 완료)를 넘긴다 — 가드 내부 realpath 재호출은 방어적 1회 허용(멱등).
- `homeDir`·`runtime`은 resolver 옵션으로 주입한다(`packages/daemon/src/server.ts:201-206` 조립부, `packages/daemon/src/bin.ts:42` 선례). 미주입 시 테스트 주입 가능성을 위해 **필수 옵션**으로 둔다 — 필수화로 `createProjectRootResolver` 호출부 8곳(`server.ts:201-206` + `project-root-resolver.test.ts:37·233·312` + `change-pipeline.test.ts:116·296·464·897`)을 동시에 갱신해야 한다(plan Step 4).

### 6.2 차단 판정 표 — [확정: Q2=(c) (a)+(b) 병행, 8단계 순차 판정]
| # | 단계(방식) | 입력 cwd | 판정 | 근거 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | 형식 전처리 (b) | 빈 문자열·공백만 | 차단(`false`) | 경로 해석 불가 |
| 2 | 드라이브 상대 (b) | `C:` (`^[A-Za-z]:$`, 구분자 없음) | 차단 | win32 `deriveRootFromCommandLine`이 반환 가능(`packages/daemon/src/root/os-adapters/win32.ts:70-72`), 실경로 아님 |
| 3 | UNC 루트 단독 (b) | `\\server\share`, `\\wsl$\<distro>` (공유/배포판 레벨, 하위 경로 없음) | 차단 | 원격·배포판 전체 노출. `UNC_PATH_PREFIX`(`packages/daemon/src/isolation/workspace-isolation-filter.ts:68`) 준용 |
| 4 | 실경로 해석 (a) | **비절대 경로(먼저 거부)** 또는 `fs.realpath` 실패·디렉터리 아님 | 차단 | NFR-03(상대 경로는 데몬 `process.cwd()` 기준 해석), E-7·E-8, `realDirectory` 선례(`packages/daemon/src/root/project-root-resolver.ts:67-80`) |
| 5 | 파일시스템 루트 (a) | `/`, `C:\`, `D:\`, `\\wsl$\<distro>\` | 차단 | `path.parse(real).root === real`(런타임 형식 정규화 후) |
| 6 | 홈 동일 (a) | `realpath(cwd)` === `realpath(homeDir)` (win32는 대소문자 무시) | 차단 | 홈 트리 전체 노출 방지 |
| 7 | 홈의 조상 (a) | cwd가 홈의 상위(`/Users`, `/home`, `C:\Users`) | 차단 | `isWithinRoot(asRealPath(homeReal), asRealPath(cwd), { caseInsensitive: runtime === 'win32' })`가 `true`(= 홈이 cwd 하위 = cwd가 홈의 조상) |
| 8 | 그 외 (a+b 통과) | 실존 일반 디렉터리(예: `/Users/me/work/demo`) | 허용(`true`) | FR-1 |
- **병행 필요성(1줄)**: win32의 cwd는 실제 cwd가 아니라 명령줄 유도값이며 `C:\node_modules\...`에서 `'C:'` 단독이 반환될 수 있어(`packages/daemon/src/root/os-adapters/win32.ts:64-76`, 특히 `:70-72`), 문자열 정규화(b)만으로는 런타임 경로 형식 혼용(WSL↔Windows)을, realpath 비교(a)만으로는 실경로가 아닌 유도 표기를 각각 놓치므로 **양쪽 병행**이 필요하다.
- **(b) 구현 요소**: `toRuntimePath`(`packages/daemon/src/path/wsl-path-bridge.ts:59-86`)로 cwd·homeDir를 동일 런타임 형식으로 맞춘 뒤 `WINDOWS_DRIVE_PREFIX`(`packages/daemon/src/isolation/workspace-isolation-filter.ts:67`)·`UNC_PATH_PREFIX`(`:68`)·`ABSOLUTE_WINDOWS_PATH`(`packages/daemon/src/root/os-adapters/win32.ts:61`)를 재사용/준용해 단계 2·3·5를 판정한다.
- **(a) 구현 요소**: `isWithinRoot`·`asRealPath`(`packages/daemon/src/path/path-candidates.ts:89`, `:96-110`)를 재사용해 `path.relative` 직접 구현을 대체한다 — 단계 6은 `cwdReal === homeReal`, 단계 7은 `isWithinRoot(asRealPath(homeReal), asRealPath(cwd), { caseInsensitive: runtime === 'win32' })`가 `true`일 때 차단(`caseInsensitive`는 런타임 `'win32'`에서만 `true`). 단계 5는 `path.parse(real).root === real` 기반이며 daemon 내 `path.parse().root` 사용 선례는 0건이므로 신규 도입하되, 형식 일관성(구분자 `\`/`/` 혼용, `C:` 대소문자)을 테스트로 고정한다.
- **입력 계약**: 가드 입력은 `realDirectory`(`packages/daemon/src/root/project-root-resolver.ts:67-80`) 산출 realpath 값이어야 한다. 단계 4에서 **비절대 경로 거부를 먼저** 수행한다(근거: raw cwd를 그대로 넘겨 `fs.realpath`를 호출하면 상대 경로가 데몬 `process.cwd()` 기준으로 해석되어 NFR-03 위반).

### 6.3 신규 모듈 계약 — `packages/daemon/src/root/cwd-root-guard.ts` [초안]
```ts
// 순수 함수 · 부수효과 없음(fs·homeDir·runtime 전부 주입)
// import type { FsDeps } from '../fs-deps.js';
// import type { RuntimeEnv } from '../path/wsl-path-bridge.js';

export type CwdGuardDeps = {
  readonly fs: Pick<FsDeps, 'realpath' | 'stat'>; // resolver와 동일 주입 규약(테스트 모의 동일 형태)
  readonly homeDir: string;      // os.homedir() 주입 — bin.ts:42 선례
  readonly runtime: RuntimeEnv;  // 기존 타입 재사용(신규 별칭 0건)
};

/** true = 폴백 허용, false = 차단(홈·루트·홈 조상·비실경로). */
export const isFallbackEligibleCwd = async (
  cwd: string,
  deps: CwdGuardDeps,
): Promise<boolean>;
```
- `runtime`은 `RuntimeEnv`(`packages/daemon/src/path/wsl-path-bridge.ts:9`, `RUNTIME_ENVS = ['darwin','win32','linux','wsl']`)를 그대로 재사용한다(전용 별칭 신설 금지). `fs`도 `Pick<FsDeps, 'realpath' | 'stat'>`로 좁혀 프로젝트 주입 규약을 유지한다.
- 판정 재사용(1줄): 8단계 순서는 그대로 두되, 경로 비교는 `isWithinRoot`·`asRealPath`(`packages/daemon/src/path/path-candidates.ts:89`, `:96-110`) 재사용으로 `path.relative` 직접 구현을 대체한다(`caseInsensitive: runtime === 'win32'` 명시 — §6.2).
- 반환 의미는 **"허용 여부"**로 고정한다(`isTooWideRoot` 같은 부정 명칭 사용 금지 — 호출부 조건문 가독성).
- 예외는 던지지 않고 `false`로 강등한다(가드 실패 = 폴백 미발동 = 기존 `unresolved` 유지).

### 6.4 `rootResolutionSource` 표기 — [확정: Q1=(b) 신규 값]
| 항목 | 값 | 변경 범위 | 소비자 영향 |
| :--- | :--- | :--- | :--- |
| 폴백 확정 | **`'port-cwd-fallback'`** | `packages/shared/src/schemas/verification.ts:4-11` + 코어 계약 spec §6.6.1(536~546행 구간) 선행 갱신 | `isConfirmed`(`packages/daemon/src/isolation/workspace-isolation-filter.ts:55-62`)는 `!== 'unresolved'`이므로 **자동 통과** — 필터 코드 변경 0건 |
| 표식 루트 확정 | `'port-process-cwd'`·`'wsl-bridge-cwd'`(기존) | 변경 없음 | 의미 불변("cwd에서 표식 루트를 찾은 경우") |
| 미확정 | `'unresolved'`(기존) | 변경 없음 | 차단·조회 실패 시 유지 |
- 신규 값 노출 지점: MCP·HTTP 응답의 `verification.rootResolutionSource`(`packages/shared/src/schemas/http.ts:45`, `:57`, `packages/shared/src/schemas/mcp.ts:15`). 값 열거를 문서화한 곳(`z_skill_csspicker`)은 FR-7에서 1줄 보강.

### 6.5 안내 데이터 — [확정: Q3=(d) 항목 배지 + 문구, 전역 notice 제외]
| 항목 | 값 |
| :--- | :--- |
| 판별 신호(확장) | `item.verification?.rootResolutionSource === 'unresolved'` — `packages/extension/lib/edit-store/types.ts:59`, `:89`, `lib/edit-store/batch.ts:104`, `lib/edit-store/reducer.ts:156`로 이미 전달됨 |
| 신규 데몬 필드 | 불필요(0건) — 확장은 루트 조회 API를 새로 호출하지 않는다 |
| 배지 | `StatusBadge` 패턴(`packages/extension/components/StatusBadge.tsx:56-73`) — `data-badge="project-root-unresolved"`, 문구 [초안] `루트 미확정` |
| 안내문 | `QueueItemRow` 패턴(`packages/extension/components/QueueItemRow.tsx:101-109`) — `data-warning="project-root-unresolved"`, `role="status"` |
| 문구(1줄, [초안]) | "이 항목의 프로젝트 루트를 확정하지 못했습니다. 폴더에 `git init` 또는 `package.json`(또는 `pnpm-workspace.yaml`)을 두면 워크스페이스 조회에 포함됩니다." |
| 제외 | 전역 `notice`(`packages/extension/entrypoints/sidepanel/App.tsx:962-966`) — 일시적이라 재확인 불가하여 채택하지 않음 |

## 7. 예외 · 엣지 케이스
- **E-1 홈 디렉터리 cwd**: 홈에서 정적 서버를 띄운 경우 §6.2 단계 6으로 차단 → `unresolved` 유지 + 배지·안내(FR-6).
- **E-2 파일시스템 루트 cwd**: `/`·`C:\`·`D:\`에서 서빙 → §6.2 단계 5로 차단.
- **E-3 홈의 조상 경로**: `/Users`·`/home`·`C:\Users` 등(= 홈보다 상위 cwd) → §6.2 단계 7로 차단(동일 리스크). 실질 상한은 파일시스템 루트이므로 "홈의 조상" 판정으로 충분하다.
- **E-4 win32 드라이브 상대 `C:`**: `deriveRootFromCommandLine`이 `C:\node_modules\...`에서 `'C:'` 반환 가능 → §6.2 단계 2로 **결정적 차단**(realpath 단계 4 이전). 어느 단계에서 막히는지 테스트로 고정한다.
- **E-5 win32 UNC/WSL 배포판 루트**: `\\wsl$\Ubuntu`·`\\server\share` 단독 → 단계 3 차단. 하위 프로젝트 경로(`\\wsl$\Ubuntu\home\me\demo`)는 허용 대상(단계 8).
- **E-6 cwd 조회 실패**: 도구 부재·EACCES·타임아웃·미발견은 `null`(`packages/daemon/src/root/os-adapters/types.ts:26`, `packages/daemon/src/root/os-adapters/index.ts:47-58`) → 폴백 미발동, 기존 unresolved. `packages/daemon/src/routes/changes.test.ts:848-860` 케이스가 이 경로다.
- **E-7 realpath 실패·symlink**: `realDirectory`가 null이면(`packages/daemon/src/root/project-root-resolver.ts:67-80`) 폴백 불가. symlink는 realpath 결과로 판정하므로 홈 symlink 우회를 차단한다(가드도 realpath 결과를 재검증).
- **E-8 cwd가 파일**: `realDirectory`가 디렉터리만 반환 → 폴백 불가(§6.2 단계 4).
- **E-9 표식 저장소 내부의 루트 밖 cwd**: 표식 루트가 존재하면 기존 경로(우선순위 불변)를 타므로 폴백이 개입하지 않는다.
- **E-10 캐시·TTL**: `packages/daemon/src/root/project-root-resolver.ts:142-145` origin 단위 캐시에 폴백 결과도 저장된다. 같은 origin의 cwd가 바뀌어도 TTL 만료 전에는 이전 결과가 유지되는 기존 특성 그대로다(별도 무효화 없음, 계약 변경 아님).
- **E-11 WSL 경로 형식 혼용**: cwd가 `wsl-bridge-cwd`(Windows 형식)일 때 홈·루트 비교는 `toRuntimePath`(`packages/daemon/src/path/wsl-path-bridge.ts:59-86`) 정규화 후 수행한다(§6.2 (b) 단계).
- **E-12 폴백 루트 vs workspaceRoot 관계**: 폴백 루트가 workspaceRoot의 하위가 아니면 `isWithinRoot` 실패로 제외된다(현재와 동일) — 폴백은 "같은 디렉터리를 workspaceRoot로 지정한 경우"에만 이득을 준다.
- **E-13 비로컬 Origin**: `non-local-origin`(`packages/daemon/src/root/project-root-resolver.ts:187`·`:196`, `packages/daemon/src/isolation/workspace-isolation-filter.ts:448-450`)은 폴백·교차 확정 모두 대상 아님(불변).
- **E-14 다중 포트 동일 cwd**: 서로 다른 origin이 같은 cwd를 가리키면 각각 동일 projectRoot로 확정된다(무해).
- **E-15 신규 enum 값 소비자 미인지**: `'port-cwd-fallback'`을 모르는 외부 소비자는 값을 문자열로만 전달하므로 동작 불변(기본 분기 = 확정 취급). `'unresolved'`만 특수 처리한다.
- **E-16 홈 상위를 workspaceRoot로 지정**: 폴백이 차단돼도 `workspaceRoot` 교차 확정 경로(E-12)는 그대로 동작한다 — 폴백 금지가 기존 확정 수단을 막지 않는다.

## 8. 수용 기준 (AC-n)
- **AC-1 (FR-1)**: 표식 없는 임시 디렉터리에서 `cwdQuery`가 그 디렉터리를 반환하면 `resolve()`가 `projectRoot = realpath(cwd)`, `source = 'port-cwd-fallback'`을 반환한다(`pnpm --filter @csspicker/daemon test` exit 0).
- **AC-2 (FR-2)**: 홈 디렉터리·홈의 조상·`/`·`C:\`·`C:`·`\\wsl$\<distro>` 단독을 cwd로 주입한 케이스가 모두 `{ source: 'unresolved' }`를 반환하고, `isFallbackEligibleCwd`가 해당 입력에서 `false`를 반환한다(가드 단위 테스트).
- **AC-3 (FR-1·FR-8)**: 표식(`.git`/`package.json`)이 있는 트리에서 기존 `project-root-resolver.test.ts` 단언이 전부 그대로 통과한다(회귀 0).
- **AC-4 (FR-5)**: 신규 (c) 케이스(`rootResolutionSource: 'port-cwd-fallback'` + `projectRoot: <root>`)가 `workspaceRoot` 지정 조회에서 포함되고, 다른 `workspaceRoot`(형제 디렉터리) 조회에서는 제외된다 — `packages/daemon/src/isolation/workspace-isolation-filter.test.ts:244-257`에 (c) 케이스 추가 + (b) 제외 기대값 유지로 검증(필터 로직 무변경).
- **AC-5 (FR-3·FR-4)**: `ProjectRootResolutionSourceSchema`에 `'port-cwd-fallback'`이 존재하고(`rg -n "port-cwd-fallback" packages/shared/src`), 코어 계약 spec §6.6.1(536~546행 구간) 확정 순서 절에 폴백 1줄이 기재되어 있다(`rg -n "port-cwd-fallback" docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` ≥1건, `pnpm test`·`pnpm typecheck` exit 0). 추가로 코어 계약 spec §6.1.5 enum 목록이 `packages/shared/src/schemas/verification.ts`와 **순서까지 일치**한다(6종→7종, `'port-cwd-fallback'` 위치 포함).
- **AC-6 (FR-6)**: `rootResolutionSource === 'unresolved'` 항목에만 배지(`data-badge="project-root-unresolved"`)·안내문(`data-warning="project-root-unresolved"` + `role="status"`)이 렌더되고, 확정 항목(`'port-cwd-fallback'`·`'port-process-cwd'` 등)에는 노출되지 않는다(확장 컴포넌트 테스트 + 브라우저 확인).
- **AC-7 (FR-7)**: `~/.zAgentSet/skills/z_skill_csspicker/`에 "루트 표식 필요" 1줄이 존재하고(`rg -n "git init" ~/.zAgentSet/skills/z_skill_csspicker/` ≥1건), 본 저장소 `git status --porcelain`에 해당 경로가 나타나지 않는다(저장소 밖 자산).
- **AC-8 (NFR-2)**: 가드 도입 전후로 홈·파일시스템 루트·홈의 조상이 projectRoot로 확정되는 경로 0건임을 단위 테스트로 고정한다.
- **AC-9 (NFR-6)**: 신규·수정 파일 UTF-8 No BOM·CRLF 0건.
- **AC-10 (DoD)**: `pnpm --filter @csspicker/daemon test`·`pnpm --filter @csspicker/extension test`·`pnpm test`·`pnpm typecheck`·`pnpm lint`(baseline `r1=0 r2=0 r3=1 r4=6 r5=0` 대비 증가 0)·`pnpm format:check` exit 0, 확장 UI 변경 브라우저에서 안내 노출·콘솔 에러 0건.

## 9. 가정과 리스크
- **결정 (intent)**: D-01 — INBOX 승격 1건 = 1 intent, 해결 방식 미확정으로 생성. D-02 — **③ 둘 다**(제한적 cwd 폴백 + 안내), 홈·파일시스템 루트 및 그 상위 차단. 근거: grill_me 답변(2026-12-11) / 폐기 대안: cwd 폴백만, 안내만, 넓은 cwd 무차단.
- **결정 (본 spec, 2026-12-12 답변 반영)**:
  - **S-1** 폴백은 `findWorkspaceRoot` **실패 시에만** 발동(표식 루트 우선순위 불변). 폐기 대안: cwd를 항상 우선(기존 표식 프로젝트 루트가 상위로 밀려 회귀 위험).
  - **S-2 (Q1=b)** 신규 값 `'port-cwd-fallback'` 추가 — 근거: 폴백은 신뢰 등급·원인이 다른 경로라 소비자·운영이 구분해야 하고, enum 추가는 하위 호환이 유지된다. 폐기 대안: `'port-process-cwd'` 재사용(의미 오독), `'absolute-path-walkup'` 재사용(의미 불일치).
  - **S-3 (Q2=c)** `realpath` 동일·조상 판정(a) + 런타임 정규화 접두 검사(b) 병행 — 근거: win32 cwd가 명령줄 유도값(`'C:'` 가능)이라 단일 방식으로 우회 여지가 남는다. 폐기 대안: (a)만(형식 혼용 미탐), (b)만(실경로 비교 미탐).
  - **S-4 (Q3=d)** 항목 배지 + 스킬 문서, 전역 notice 제외 — 근거: 사용자는 큐에서 즉시 원인을 보고, 에이전트는 스킬 문서로 같은 안내를 재현한다(전역 notice는 일시적). 폐기 대안: 전역 notice만, 문서만.
- **가정 A-1**: `cwdQuery`가 반환하는 `cwd`는 실존 디렉터리 경로이며 `realDirectory`로 검증 가능하다(`packages/daemon/src/root/os-adapters/types.ts:21` — 데몬 런타임 경로 형식).
- **가정 A-2**: 격리 필터는 `rootResolutionSource !== 'unresolved'` + `projectRoot` 존재만으로 확정 취급하므로(`packages/daemon/src/isolation/workspace-isolation-filter.ts:55-62`) 신규 값도 필터 로직 변경 없이 통과한다.
- **가정 A-3**: 확장 EditItem이 `verification`을 이미 보유해(`packages/extension/lib/edit-store/types.ts:59`, `:89`) 안내 판별에 신규 데몬 응답 필드가 필요 없다.
- **가정 A-4**: `homeDir`는 resolver 옵션으로 주입 가능하며(`packages/daemon/src/bin.ts:42` 선례) 테스트에서 임의 홈을 대입할 수 있다.
- **리스크 R-1 (보안)**: 가드 누락 시 홈 트리 전체가 projectRoot로 확정되어 MCP 격리 경계가 홈으로 확대된다 — AC-2·AC-8로 고정. 완화: 동일/조상 경로 비교를 기본으로 하고 win32·UNC 표기를 명시 차단.
- **리스크 R-2 (win32 유도값)**: `deriveRootFromCommandLine`은 실제 cwd가 아닌 명령줄 유도 후보이며 `'C:'`를 반환할 수 있다(§3 `:70-72`). 폴백이 이 값을 루트로 승격하면 오확정 위험이 있다 → §6.2 단계 2에서 **realpath 이전에 결정적으로 차단**하고 테스트로 고정한다.
- **리스크 R-3 (계약 순서)**: `'port-cwd-fallback'` 추가는 공개 계약 변경이므로 코어 계약 spec §6.6.1 선행 갱신 누락은 AGENTS.md §4.2 위반 → plan Step 1 → Step 2 순서 고정(AC-5).
- **리스크 R-4 (테스트 의미 변경)**: `packages/daemon/src/root/project-root-resolver.test.ts:142-153`은 현재 "표식 없는 cwd → unresolved"를 의도적으로 고정한 단언이다. 폴백은 이 계약을 바꾸므로 기대값 갱신 diff가 리뷰에서 명시적으로 승인돼야 한다.
- **리스크 R-5 (getcwd vs realpath)**: macOS `/var`→`/private/var`, WSL 경로 변환 등으로 cwd와 workspaceRoot·homeDir 문자열이 달라 비교가 실패할 수 있다 → 가드·`isWithinRoot` 모두 realpath 정규화 후 비교.
- **리스크 R-6 (문서 린트)**: `scripts/verify-docs.mjs` r4가 `.md:NNN` 표기를 금지하므로 본 spec·plan은 "§n + N행" 형식만 사용한다(baseline `r1=0 r2=0 r3=1 r4=6 r5=0`에서 증가 0 유지).
- **리스크 R-7 (저장소 밖 자산)**: FR-7 스킬 문서는 본 저장소 diff·CI·`§A` 리뷰 범위 밖이라 검증이 `rg` 1건 + `git status` 무영향으로 제한된다. 배포(`sync`)는 zAgentSet 규약 절차를 별도 수행한다.
- **리스크 R-8 (확장 F-E)**: 항목 안내는 확장 번들 변경이므로 Tier 3 DoD의 브라우저 검증 대상이다. 도구 미가용 시 컴포넌트 단위 테스트(AC-6)로 대체하고 사유를 기록한다.
- **환경·재현**: pnpm 모노레포, macOS 기준 재현(표식 없는 임시 폴더 + `index.html` + `npx serve`). win32·WSL 실측은 별도 환경 필요.

### 11범주 인계 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (IDEA-20261211-205305) | §1 | §2 Step 4 | 통과 |
| ② 문제·영향 | `## 문제` | §1·§3 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과`(D-02 ③) | §4 FR-1~8·§8 AC-1~10 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` 6건 | §3 표(±0행 재확인) + 신규 3행(가드·홈 주입·가드 테스트) | §2 Step별 대상 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` 4건 | §5 NFR-1·2·4·§7 | §5 | 통과 |
| ⑥ 결정 `D-n` | `- D-01:`·`- D-02:` | §9 (D-01·D-02 + S-1~S-4) | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope·전제(스킬 문서 저장소 밖 명시) | §2 Step 7·§5 | 통과 |
| ⑧ 용어·표기·기각 접근 | D-02 폐기 대안(폴백만·안내만·무차단) | §6.4·§7·§9 S-2~S-4 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-7·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문` 2건(답변 완료)·`## 제약` 3번째 | §9 A-1~A-4·§10 Q1~Q3(답변 기록) | §5 | 통과 |
| ⑪ 인계 지시 | `- 인계 지시:` | §1·§3.1·§3.2·§9 모의 독해 | §3·§6 | 통과 |

- **모의 독해 (새 세션 1줄 판정)**: 본 spec·plan만으로 폴백 분기 위치(`fromPortQuery`는 `packages/daemon/src/root/project-root-resolver.ts:151-153`)·가드 8단계(§6.2)·신규 모듈 시그니처(§6.3)·source 값(`'port-cwd-fallback'`)·갱신 테스트 6건(§3.2)·검증 명령(plan §4)을 재구성해 착수 가능하다. §10 Q1~Q3가 모두 확정되어 잠정 항목은 0건이다.
- **인계 충실성 재확인 (2026-12-12)**: intent `경로:라인` 13건 + `D-01`·`D-02` + 환경·재현 원문을 ±0행·원문 토큰 보존으로 재독 대조 — 누락 0건, 변형 0건(§3.1 정정 3건은 사실 기록으로만 남김).

## 10. 미해결 질문 (Open questions)
- [x] Q1. 폴백 확정 시 `rootResolutionSource`를 어떻게 표기할까요? — 선택지: (a) 기존 `'port-process-cwd'` 재사용 / (b) 신규 값 `'port-cwd-fallback'` 추가 / (c) 기존 `'absolute-path-walkup'` 재사용 → 답변: (b) 신규 값 `'port-cwd-fallback'` 추가 — `packages/shared/src/schemas/verification.ts:4-11` 확장 + 코어 계약 spec §6.6.1(536~546행 구간) 선행 갱신, 소비자 `isConfirmed`는 `!== 'unresolved'`라 자동 통과, Tier 3 근거에 "shared 공개 계약 변경" 반영 (2026-12-12)
- [x] Q2. 홈·파일시스템 루트 차단 판정 알고리즘의 구체안은? — 선택지: (a) `realpath` 동일 비교 + 조상 판정 / (b) 정규식 접두 검사 + 런타임 `toRuntimePath` 정규화 / (c) (a)+(b) 병행 → 답변: (c) (a)+(b) 병행 — (a) `realpath` 동일 비교 + 조상 판정(구현은 `path.relative` 직접 작성 대신 `isWithinRoot` 재사용 — §6.2 (a)), (b) `toRuntimePath`(`packages/daemon/src/path/wsl-path-bridge.ts:59-86`) 정규화 + `WINDOWS_DRIVE_PREFIX`·`UNC_PATH_PREFIX`(`packages/daemon/src/isolation/workspace-isolation-filter.ts:67-68`)·`ABSOLUTE_WINDOWS_PATH`(`packages/daemon/src/root/os-adapters/win32.ts:61`) 준용 + 홈(`os.homedir()` — `packages/daemon/src/bin.ts:42` 주입 선례) 대조. win32 cwd가 명령줄 유도값(`'C:'` 단독 가능)이라 병행 필요. 신규 모듈 `packages/daemon/src/root/cwd-root-guard.ts`(`isFallbackEligibleCwd(cwd, {fs, homeDir, runtime})`) + `cwd-root-guard.test.ts`, 차단 대상 = 파일시스템 루트·홈·홈의 조상(판정 순서 §6.2 표) (2026-12-12)
- [x] Q3. 안내 노출 위치는 어디로 할까요? — 선택지: (a) 항목 단위 배지/안내문 / (b) 전역 `notice` / (c) `z_skill_csspicker` 문서 1줄 / (d) (a)+(c) → 답변: (d) 항목 배지 + 스킬 문서(전역 notice 제외) — 확장은 `QueueItemRow` 안내문 패턴(`packages/extension/components/QueueItemRow.tsx:94-109`, `data-warning` + `role="status"`)·`StatusBadge` 배지 패턴(`:48-73`)으로 `verification.rootResolutionSource === 'unresolved'` 판별, 문구 [초안]은 §6.5. `z_skill_csspicker` 문서는 저장소 밖 전역 자산(`~/.zAgentSet/skills/z_skill_csspicker/SKILL.md:28`, `references/exceptions.md:15`)이라 커밋 대상 아님 — 별도 Step·`git status` 무영향 검증. 확장 F-E 변경이므로 브라우저 검증(또는 최소 확장 단위 테스트) 대상 (2026-12-12)
