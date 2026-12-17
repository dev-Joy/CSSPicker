# Spec: Windows fixture 설치 시 pnpm 버전·빌드 승인 미고정으로 e2e:setup 실패
- Intent: [INT-20261217-193007](intent.md) | Status: planned | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T20:24:37+09:00

## 1. 개요
- **문제**: Windows 전역 pnpm 12.5.1 환경에서 `e2e:setup`(fixture 설치)이 `ERR_PNPM_IGNORED_BUILDS`(esbuild@0.28.2, vite-react19-shadcn-tw4)로 exit 1 실패한다. README 초기 설정 절차(`e2e/README.md:34` `## 초기 설정 (fresh clone)`, `:38` `pnpm e2e:setup`)를 그대로 따르면 실패한다.
- **원인**: packageManager 필드가 없는 단일 앱 fixture 4종은 전역 pnpm(12.5.1)으로 설치되고, 빌드 승인 설정(onlyBuiltDependencies/allowBuilds)이 어디에도 없다. 단일 앱 4종은 `pnpm install --ignore-workspace`로 설치되므로(`e2e/scripts/install-fixtures.mjs:14-17`) fixture `pnpm-workspace.yaml`의 설정은 pnpm이 읽지 않는다(pnpm 10.26.1 번들 `pnpm.cjs:192499-192501` getWorkspaceDir — ignore-workspace면 void 0, `:19790-19794` workspace yaml 설정은 workspaceDir != null일 때만 병합; 12.x CHANGELOG `:3330`).
- **확정 방향(2026-12-17 미해결 질문 답변 — 첫 답변 번복 후 최신 채택 + spec Q-1~Q-3 범위 보강)**:
  - ① 단일 앱 fixture 4종(`next16-react19-antd5`, `tanstack-start-react19-vite8`, `vite-react18-mui-v5`, `vite-react19-shadcn-tw4`)의 `package.json`에 `"packageManager": "pnpm@10.26.1"` + `pnpm.allowBuilds`(빌드 승인)를 명시한다. `e2e/scripts/install-fixtures.mjs`는 무변경. 번복 사유: `--ignore-workspace` 설치라 `pnpm-workspace.yaml` 설정 미적용(첫 답변 "각 `pnpm-workspace.yaml`에 빌드 승인 명시"는 폐기).
  - ①-보강(spec Q-1): `examples/monorepo-pnpm-app/package.json`에도 `pnpm.allowBuilds: { "esbuild": true }`를 추가한다(단일 앱 4종과 동일 위치·방식). monorepo는 이미 `"packageManager": "pnpm@10.26.1"`(`package.json:5`)이므로 packageManager는 변경 없음, 설치 경로는 `['install']`(`install-fixtures.mjs:18`, `--ignore-workspace` 아님). 결과적으로 fixture 5종 전체가 **packageManager + `pnpm.allowBuilds`(package.json)** 두 축에서 구성이 일치한다.
  - ①-보강(spec Q-2): 승인 대상은 구현 시 install script 실측 후 필요한 패키지만 기재한다(후보 esbuild·sharp; @tailwindcss/oxide·lightningcss·rolldown은 루트 사본에 install script 없음). monorepo의 `{ "esbuild": true }`도 이 실측 결과를 따른다(esbuild에 script 없으면 기재 제외).
  - ② `e2e/README.md` 초기 설정 절에 전역 pnpm 버전과 무관하게 packageManager 선언(10.26.1)이 쓰인다는 점과 전환 실패 시 확인 방법을 1~2줄 기재한다. 기존 README 불일치(Fixture 개수 등) 정리는 범위 밖.
  - ③ Windows 검증(spec Q-3): 전역 pnpm 12.5.1 상태로 `D:\e2e\csp-win`에서 `pnpm e2e:setup` Exit 0 재측정 + fixture cwd `pnpm -v` 10.26.1 확인. Windows E2E 재실행은 범위 밖.
- **출처**: 모 intent [INT-20261211-214414](../../done/INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md) T-06(결함 분리)·D-01, 대화 요청. 인계 지시: ① 미해결 질문(고정 방식) 확정(완료) → ② 본 spec/plan(`z_skill_intent_to_specplan`) → Windows·WSL 양쪽 `e2e:setup` 재실측.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**
  - 구현 착수 시 install script 실측(esbuild@0.28.2·sharp@0.35.6 등 후보) → allowBuilds 대상 목록 확정·기록.
  - 단일 앱 fixture 4종 `examples/<fixture>/package.json`에 `"packageManager": "pnpm@10.26.1"` 추가.
  - 동일 4종 `package.json`에 `"pnpm": { "allowBuilds": { ... } }` 추가(실측 결과 기준, 대상 없는 fixture는 `pnpm` 필드 생략).
  - `examples/monorepo-pnpm-app/package.json`에 `"pnpm": { "allowBuilds": { "esbuild": true } }` 추가(실측 결과 esbuild에 install script가 없으면 기재 제외). packageManager는 기존 `:5` 유지.
  - `e2e/README.md` `## 초기 설정 (fresh clone)` 절(`:34`~`:45`)에 packageManager 선언 사용·전환 실패 확인 방법 1~2줄 추가.
  - 설치 후 fixture `pnpm-lock.yaml` diff 확인(변경 발생 시 커밋 대상에 포함 여부 기록).
  - Windows(`D:\e2e\csp-win`, 전역 pnpm 12.5.1)·WSL(Ubuntu-24.04 `~/e2e/csp-wsl`) `pnpm e2e:setup` 재실측, Windows는 fixture cwd `pnpm -v` 10.26.1 확인 포함.
- **Out-of-scope**
  - `e2e/scripts/install-fixtures.mjs` 변경(결정 ①: 무변경). corepack 강제·`--frozen-lockfile` 도입 없음.
  - 루트 `package.json` 변경 — intent `## 영향 사용자 및 시스템`에 기재되어 있으나 이미 `package.json:6` `"packageManager": "pnpm@10.26.1"`이며 본 결함과 무관하므로 변경 대상 아님.
  - fixture `pnpm-workspace.yaml` 변경(단일 앱 4종은 `--ignore-workspace` 설치에서 미적용 — 번복 사유; monorepo는 Q-1 답변으로 `package.json` 쪽에 기재하므로 `pnpm-workspace.yaml:1-3` 무변경).
  - monorepo `packageManager` 변경(이미 `pnpm@10.26.1`).
  - Windows E2E 재실행(44/59 대비 변화 확인) — Q-3 답변으로 범위 밖(잔여 실패는 INT-20261217-193005·193006 범위).
  - 기존 README 불일치 정리: `e2e/README.md:4` "4개 Fixture", `:86` `stat -f`, `:82-83` baseline 절차.
  - 루트 해석(INT-20261217-193005)·pairing-token ACL(INT-20261217-193006).
  - 프로세스 한정 `pnpm_config_strict_dep_builds=false` 우회의 채택(실측 우회 수단일 뿐 채택 결정 아님).
  - `single-html-static`(package.json 없음, 설치 대상 아님).
  - macOS 전용 optional 패키지(fsevents@2.3.3)의 승인 판단 — 실측 환경(Windows·Linux)에 설치되지 않아 실측 불가, 기재하지 않음.

## 3. 영향 시스템 · 모듈 · 데이터
- **설치 스크립트(무변경, 동작 근거)**: `e2e/scripts/install-fixtures.mjs:11` `pnpm.cmd`(win32)/`pnpm`; `:13-19` targets(`:14-17` 단일 앱 4종 `['install', '--ignore-workspace']`, `:18` monorepo `['install']`); `:7-8` 분리 설치 출처 주석; `:23-26` package.json 부재 시 exit 1; `:28-33` spawnSync(cwd, `stdio: 'inherit'`, `shell: process.platform === 'win32'`, `env: process.env`); `:34-37` 첫 실패 즉시 exit; `:40` 완료 로그. `--frozen-lockfile` 미지정.
- **변경 대상 fixture(5종, package.json만)**:
  - 단일 앱 4종 — 현재 packageManager·pnpm 필드·`.npmrc` 없음:
    - `examples/next16-react19-antd5/package.json:1-4`(name·private·version) 다음 `:5` scripts.
    - `examples/tanstack-start-react19-vite8/package.json:5` type, `:6-8` engines.
    - `examples/vite-react18-mui-v5/package.json:5` type.
    - `examples/vite-react19-shadcn-tw4/package.json:5` type.
    - 각 `pnpm-workspace.yaml:1-2` `packages: ['.']`만(승인 키 없음, `--ignore-workspace`로 미적용, 무변경).
  - monorepo — `examples/monorepo-pnpm-app/package.json:5` `"packageManager": "pnpm@10.26.1"`(유지), `:6-9` scripts, `:10` 닫는 괄호, pnpm 필드 없음 → `pnpm.allowBuilds`만 추가. `pnpm-workspace.yaml:1-3` packages만(승인 키 없음, 무변경). 설치 `['install']`(`install-fixtures.mjs:18`)이므로 workspaceDir = fixture 루트, 루트 manifest `pnpm.*` 필드가 적용된다(`pnpm.cjs:19783-19788`).
  - 루트 `package.json:6` packageManager pnpm@10.26.1(pnpm 필드 없음), 루트 `pnpm-workspace.yaml:1-3` packages만 — 비교 기준, 무변경.
- **빌드 스크립트 후보(lock v9은 requiresBuild 표기 없음 — 이름 기반, fixture `pnpm-lock.yaml` 라인)**:
  - shadcn: esbuild@0.28.2 `:587`/`:1258`, @tailwindcss/oxide@4.3.5 `:510`/`:1164`, lightningcss@1.33.0 `:700`/`:1341`, fsevents@2.3.3 `:605`.
  - mui: esbuild@0.28.2 `:671`/`:1479`, fsevents `:696`.
  - next16: sharp@0.35.6 `:776`/`:1639`.
  - tanstack: @tailwindcss/oxide `:332`/`:1156`, lightningcss `:684`/`:1524`, rolldown@1.4.0 `:747`/`:1584`, fsevents `:581`(esbuild 패키지 항목 없음 — `:809`·`:824`·`:855`·`:870` 등 optional peer 참조만).
  - monorepo: esbuild `:501`/`:1010`, fsevents `:519`.
  - 루트 node_modules의 @tailwindcss/oxide@4.3.5·lightningcss@1.33.0·rolldown@1.3.4에는 install script 없음(fixture rolldown은 1.4.0으로 버전 상이). esbuild@0.28.2·sharp@0.35.6 install script 존재 여부 미확인(로컬 사본 없음 — fixture `node_modules` 5종 모두 미설치) → 구현 Step 1에서 실측.
  - lock 헤더 `lockfileVersion: '9.0'`, settings는 autoInstallPeers·excludeLinksFromLockfile만 → lockfile 재생성 불필요 가능성 높음(install 후 diff로 확인).
- **pnpm 동작 근거(10.26.1 번들 `~/.cache/node/corepack/v1/pnpm/10.26.1/dist/pnpm.cjs`)**: `:19783-19788` package.json packageManager·`pnpm.*` 필드는 workspaceDir 무관 적용; `:18818-18842` package.json pnpm 필드 키에 allowBuilds·onlyBuiltDependencies·ignoredBuiltDependencies·neverBuiltDependencies·onlyBuiltDependenciesFile; `:14653-14659` DEPS_BUILD_CONFIG_KEYS; `:18882-18895` allowBuilds(`{pkg: true|false}`) → onlyBuilt/ignoredBuilt 변환; `:19643` strict-dep-builds 기본 false; `:160036`·`:160126`·`:160456`·`:160476` strictDepBuilds 참일 때만 무시 빌드 에러; `:19622` manage-package-manager-versions 기본 true; `:19630` package-manager-strict = `COREPACK_ENABLE_STRICT !== "0"`; `:193622-193627` corepack 외 실행 + managePackageManagerVersions + pnpm이면 switchCliVersion, 그 외 checkPackageManager(`:193821-193840`, BAD_PM_VERSION).
- **pnpm 12.x 근거(`~/.cache/node/corepack/v1/pnpm/12.18.0/CHANGELOG.md`)**: `:3330`(12.0.0-rc.9) `--ignore-workspace`면 pnpm-workspace.yaml이 설정·형제 프로젝트 기여 안 함; `:3483`(12.0.0-rc.8) onlyBuiltDependencies·ignoredBuiltDependencies는 pnpm 11에서 allowBuilds로 대체, 이후 silently ignored → 10.26.1·12 공통 유효 키는 `allowBuilds`; `:1110`·`:1271` packageManager 버전 전환(11 미만으로 전환 포함); `:1269` Windows 동시 실행 시 고정 버전 설치; `:4266-4272` 고정 버전 불충족 시 `ERR_PNPM_BAD_PM_VERSION`, pmOnFail, manage-package-manager-versions off 시 생략; `:2500` `--ignore-workspace`는 packageManager 검사 시 workspace 설정 생략; `:1759` CI·비대화형은 allowBuilds placeholder 미사용.
- **문서**: `e2e/README.md:34` `## 초기 설정 (fresh clone)`, 코드블록 `:36-42`, `:38` `pnpm e2e:setup        # examples/ 5종 독립 설치 (--ignore-workspace 4종 + monorepo)`, `:44-45` global-setup 조기 실패 안내. README에 "Setup Order" 섹션은 없음('Setup order' 문자열은 `e2e/global-setup.ts:118`) — intent의 "README Setup Order"는 본 `## 초기 설정 (fresh clone)` 절을 가리킨다.
- **검증 연계**: `e2e/global-setup.ts:20-30` REQUIRED_FIXTURES 5종 × (package.json, pnpm-lock.yaml, node_modules), `:108-120` 조기 실패(`:116-119` throw). 루트 `package.json:26` `e2e:install`, `:27` `e2e:setup`, `:14` lint(oxlint + invariants + verify-docs). `.oxlintrc.json:14` `examples/**` 무시, format 대상 아님, `scripts/verify-docs.mjs:18` DOC_NAMES(intent/spec/plan만). install-fixtures 단위 테스트 없음.
- **데이터**: 영속 데이터·공유 계약(`@csspicker/shared`) 변경 없음. 신규 의존성 없음(THIRD_PARTY_NOTICES `:41-52` 직접 의존만 — 영향 없음).
- **변경 파일 예상**: `examples/*/package.json` 최대 5개(실측 결과에 따라 pnpm 필드 생략 fixture도 packageManager 추가로 단일 앱 4종은 반드시 변경, monorepo는 esbuild script 존재 시 변경) + `e2e/README.md` 1개 = 최대 6개(+ AC-7 사유 기록된 `pnpm-lock.yaml`).
- **WSL 참고**: WSL 전역 pnpm은 corepack shim(corepack 0.36.0) → corepack이 packageManager 고정을 처리하며, `pnpm.cjs:193622` 자체 전환은 corepack 밖 실행(Windows 전역 pnpm 12.5.1 등) 시만 동작.

## 4. 기능 요구사항 (FR-n)
- **FR-1**: 단일 앱 fixture 4종 `package.json`에 `"packageManager": "pnpm@10.26.1"`을 추가한다(루트·monorepo fixture와 동일 문자열). monorepo `package.json:5`는 변경하지 않는다.
- **FR-2 (실측 단계)**: 구현 착수 시 각 fixture에 설치된 빌드 후보 패키지(esbuild@0.28.2·sharp@0.35.6 우선, @tailwindcss/oxide@4.3.5·lightningcss@1.33.0·rolldown@1.4.0 포함)의 install script(`preinstall`/`install`/`postinstall`) 존재 여부를 실측하고, fixture별 승인 대상 목록을 확정·기록한다. 실측 불가(현 OS 미설치) 패키지(fsevents@2.3.3)는 기재하지 않는다.
- **FR-3**: fixture 5종(단일 앱 4종 + monorepo) `package.json` 최상위에 `pnpm.allowBuilds` 객체를 추가하되, FR-2 실측에서 install script가 확인되고 해당 fixture lock에 패키지 항목이 존재하는 것만 `true`로 기재한다. 대상이 없는 fixture는 `pnpm` 필드를 생략한다. monorepo는 기대값 `{ "esbuild": true }`이며 esbuild에 script가 없으면 기재 제외(=`pnpm` 필드 생략).
- **FR-4**: `onlyBuiltDependencies`·`ignoredBuiltDependencies` 등 pnpm 11+에서 무시되는 키를 사용하지 않는다(10.26.1·12 공통 유효 키 `allowBuilds`만).
- **FR-5**: `e2e/scripts/install-fixtures.mjs`·fixture `pnpm-workspace.yaml`(5종)·루트 `package.json`은 변경하지 않는다.
- **FR-6**: `e2e/README.md` `## 초기 설정 (fresh clone)` 절에 ① fixture 설치는 전역 pnpm 버전과 무관하게 각 fixture `packageManager`(pnpm@10.26.1)로 전환된다는 점 ② 전환 실패 시 확인 방법(예: fixture 디렉터리에서 `pnpm -v`가 `10.26.1`인지, `ERR_PNPM_BAD_PM_VERSION` 시 manage-package-manager-versions 설정 확인)을 1~2줄로 기재한다.
- **FR-7**: 변경 후 Windows 전역 pnpm 12.5.1 환경(`D:\e2e\csp-win`)에서 프로세스 한정 환경변수 우회 없이 `pnpm e2e:setup`이 exit 0으로 완료되고, fixture cwd `pnpm -v`가 `10.26.1`이다(Windows E2E 재실행은 요구하지 않음).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (무회귀)**: WSL/Linux 설치 경로 회귀 금지 — WSL `e2e:setup` exit 0 유지, 대조군 59/59 Pass 기준 유지.
- **NFR-2 (최소화)**: 빌드 승인 대상은 필요한 패키지로 최소화한다(intent `## 제약`) — install script 실측(FR-2)으로 확인된 패키지만, monorepo 포함 5종 동일 기준.
- **NFR-3 (신규 도구 금지)**: 사용자 승인 없이 신규 도구·의존성 도입 금지(corepack 강제·추가 스크립트 없음).
- **NFR-4 (인코딩)**: UTF-8 No BOM·순수 LF·파일 끝 개행·2-space 들여쓰기(`AGENTS.md §2`) — package.json 기존 들여쓰기·키 순서 보존, 신규 키만 추가.
- **NFR-5 (lock 안정성)**: fixture `pnpm-lock.yaml`은 의도치 않은 변경이 없어야 하며, 변경 시 diff 사유(설정 반영 등)를 기록한다.
- **NFR-6 (구성 일치)**: fixture 5종 모두 packageManager(`pnpm@10.26.1`)와 빌드 승인 위치(`package.json` `pnpm.allowBuilds`)가 동일 방식이다(승인 목록 자체는 fixture별 lock·실측에 따름).

## 6. 인터페이스 · 데이터 스키마
- **확정**: 키 위치 — fixture `package.json` 최상위 `"packageManager": "pnpm@10.26.1"`(단일 앱 4종, 권장 배치: `version` 다음, 기존 키 순서 보존; monorepo는 기존 `:5` 유지), 최상위 `"pnpm": { "allowBuilds": { "<pkg>": true } }`(pnpm `:18882-18895` allowBuilds `{pkg: true|false}` → onlyBuilt/ignoredBuilt 변환; 권장 배치: 기존 마지막 키 다음).
- **확정(목록 결정 규칙)**: FR-2 실측 → install script 보유 + fixture lock 항목 존재 → `true`. 그 외 미기재(`false` 명시 안 함). 대상 0건 fixture는 `pnpm` 필드 생략.
- **초안(실측 전 기대값)**:
  - `vite-react19-shadcn-tw4`: `{ "esbuild": true }`
  - `vite-react18-mui-v5`: `{ "esbuild": true }`
  - `next16-react19-antd5`: `{ "sharp": true }`
  - `tanstack-start-react19-vite8`: 실측 결과에 따름(esbuild 없음; oxide·lightningcss·rolldown은 루트 사본상 script 없음 → 대상 없으면 `pnpm` 필드 생략).
  - `monorepo-pnpm-app`: `{ "esbuild": true }`(Q-1 답변, 실측에서 esbuild script 없으면 제외).
- **README 문구 초안**(코드블록 `:36-42` 뒤, `:44` 앞 1~2줄): "fixture 설치(pnpm e2e:setup)는 전역 pnpm 버전과 무관하게 각 fixture package.json의 packageManager(pnpm@10.26.1)로 전환되어 실행된다. 전환 실패(ERR_PNPM_BAD_PM_VERSION 등) 시 fixture 디렉터리에서 pnpm -v 가 10.26.1인지 확인한다." — 명령·키는 구현 시 인라인 코드로 표기.
- **용어**: "README Setup Order"(intent 표기) = `e2e/README.md` `## 초기 설정 (fresh clone)` 절. "빌드 승인" = pnpm `allowBuilds`. "단일 앱 fixture 4종" = `--ignore-workspace` 설치 대상 4종. "fixture 5종" = 단일 앱 4종 + `monorepo-pnpm-app`. "install script 실측" = 설치된 패키지 `package.json`의 `scripts.preinstall`/`install`/`postinstall` 확인(또는 pnpm 설치 출력의 무시된 빌드 목록).
- **기각 접근**: fixture `pnpm-workspace.yaml`에 빌드 승인(첫 답변, `--ignore-workspace`로 미적용 — 번복), `install-fixtures.mjs`에서 corepack 등으로 루트 pnpm 버전 강제, 프로세스 한정 `pnpm_config_strict_dep_builds=false`, `onlyBuiltDependencies`(pnpm 11+ 무시), monorepo 승인 미추가(Q-1 (A) — 구성 불일치), 이름 기반 후보 전체 승인(Q-2 (B)), `false` 명시 거부(Q-2 (C)), Windows E2E 재실행 포함(Q-3 (B)).

## 7. 예외 · 엣지 케이스
- **E-1**: packageManager 전환 실패(오프라인·레지스트리 불가) → pnpm이 `ERR_PNPM_BAD_PM_VERSION` 또는 다운로드 오류로 종료. README FR-6 확인 방법으로 진단, 스크립트 변경 없음.
- **E-2**: 사용자가 `manage-package-manager-versions=false` 설정 → 전환 생략, 전역 pnpm(12.5.1)으로 설치. 이때도 `allowBuilds`는 12.x에서 유효하므로 `ERR_PNPM_IGNORED_BUILDS`는 발생하지 않아야 한다(FR-4).
- **E-3**: corepack shim 환경(WSL) → corepack이 packageManager를 처리. `COREPACK_ENABLE_STRICT`(`:19630`) 영향은 기존과 동일.
- **E-4**: Windows 동시 실행 시 고정 버전 설치 경합(12.x CHANGELOG `:1269`) — install-fixtures는 순차 실행(`:21-38`)이므로 해당 없음.
- **E-5**: CI·비대화형에서 allowBuilds placeholder 미사용(`:1759`) — 명시 값(true)만 기재.
- **E-6**: 승인 목록 누락 패키지가 존재 → 10.26.1은 strict-dep-builds 기본 false(`:19643`)로 경고만, 12.x 전역 실행은 전환 성공 시 10.26.1로 동작. 전환이 생략된 경우만 에러 가능 → Windows 실측(FR-7)으로 확인.
- **E-7**: 빌드 생략돼도 dev 서버 기동은 됨(Windows 재시도에서 strict-dep-builds=false로 빌드 생략된 채 E2E 44/59 통과) — 승인 true 시 postinstall 실행으로 동작 변화 가능성은 WSL 회귀(NFR-1)로 확인.
- **E-8**: lock diff 발생(packageManager·pnpm 설정 반영) → NFR-5에 따라 사유 기록 후 포함 여부 판단.
- **E-9 (실측 결과 분기)**: esbuild@0.28.2에 install script가 없다고 실측되면 shadcn·mui·monorepo 3종은 `pnpm` 필드를 생략한다(Q-1 기대값 `{ "esbuild": true }`도 제외). 단 Windows 실패 로그가 esbuild@0.28.2를 무시된 빌드로 보고했으므로 script 존재가 기대값이며, 불일치 시 실측 근거(명령·출력)를 기록한다.
- **E-10 (monorepo workspace)**: monorepo는 `['install']`로 workspace 루트에서 설치되므로 루트 manifest `pnpm.allowBuilds`가 `apps/*`·`packages/*` 하위 의존 빌드에도 적용된다. `pnpm-workspace.yaml`에 승인 키를 추가하지 않는다(위치 일원화).
- **E-11 (실측 불가 패키지)**: fsevents@2.3.3은 macOS 전용 optional이라 Windows·Linux에서 설치되지 않음 → 기재하지 않음(macOS 경로는 범위 밖, 10.26.1 기본 strict false로 경고만).

## 8. 수용 기준 (AC-n)
- **AC-1**: `rg -n '"packageManager": "pnpm@10.26.1"' examples/*/package.json` 5건(단일 앱 4종 신규 + monorepo `:5` 기존), monorepo `:5` 라인 diff 0.
- **AC-2**: FR-2 실측 결과(패키지별 install script 유무·명령·출력 요지)가 구현 보고에 기록되고, fixture 5종 `package.json`의 `pnpm.allowBuilds`가 실측 목록과 일치하며 각 패키지가 해당 fixture lock에 존재한다. `onlyBuiltDependencies`·`ignoredBuiltDependencies` 키 0건.
- **AC-3**: `git diff --stat`의 변경 파일이 `examples/*/package.json`(최대 5개) + `e2e/README.md` 1개(+ AC-7 사유 기록된 lock)로 한정되고, `e2e/scripts/install-fixtures.mjs`·`examples/*/pnpm-workspace.yaml`·루트 `package.json` 변경 0건.
- **AC-4**: `e2e/README.md` 초기 설정 절에 packageManager(10.26.1) 사용·전환 실패 확인 방법 1~2줄이 존재하고, 범위 밖 라인(`:4`, `:82-83`, `:86`) 무변경.
- **AC-5**: Windows(`D:\e2e\csp-win`, 전역 pnpm 12.5.1, 우회 환경변수 없음) `pnpm e2e:setup` exit 0, fixture cwd에서 `pnpm -v` = `10.26.1`(E2E 재실행 없음).
- **AC-6**: WSL(Ubuntu-24.04 `~/e2e/csp-wsl`) `pnpm e2e:setup` exit 0(회귀 없음).
- **AC-7**: 설치 후 fixture `pnpm-lock.yaml` diff 결과(무변경 또는 사유) 기록.
- **AC-8**: `pnpm lint` 신규 위반 0(baseline: verify-docs r4 기존 위반), 변경 파일 BOM 0·CR 0, 변경 `package.json` 5종 JSON 파싱 성공.

## 9. 가정과 리스크
- **결정 기록**
  - intent D-01: 결함 3건(A 루트 해석 / B pairing-token ACL 노출 창 / 본 건 C fixture pnpm 설치 실패)을 각각 별도 intent로 분리 — 근거: 사용자 지시(①독립 결과·③영향 경계 분리) / 폐기 대안: 단일 "Windows E2E 결함" intent로 묶음.
  - 미해결 질문 ①(고정 방식, 2026-12-17): 첫 답변(packageManager + 각 `pnpm-workspace.yaml` 빌드 승인) → 번복(`--ignore-workspace` 미적용, `getWorkspaceDir`·12.x CHANGELOG 근거) → 최신: 4종 `package.json`에 `packageManager: pnpm@10.26.1` + `pnpm.allowBuilds`, `install-fixtures.mjs` 무변경 → 범위 보강(spec Q-1): `examples/monorepo-pnpm-app/package.json`에도 `pnpm.allowBuilds: { "esbuild": true }`(동일 위치·방식), 승인 대상은 install script 실측 후 필요한 패키지만(spec Q-2).
  - 미해결 질문 ②(README, 2026-12-17): 간단히 기재 — 1~2줄, 기존 불일치 정리는 범위 밖.
  - spec Q-3(2026-12-17): Windows 검증 = 전역 pnpm 12.5.1 상태로 `D:\e2e\csp-win` `pnpm e2e:setup` Exit 0 + fixture cwd `pnpm -v` 10.26.1, E2E 재실행은 범위 밖.
- **가정**
  - A-1: Windows 전역 pnpm 12.5.1(corepack 밖 실행)은 fixture `packageManager`를 읽어 10.26.1로 전환한다(12.x CHANGELOG `:1110`·`:1271` — 11 미만 전환 포함). AC-5로 확인.
  - A-2: `--ignore-workspace`에서도 package.json `pnpm.*` 필드는 적용된다(`pnpm.cjs:19783-19788`). monorepo(`['install']`)는 workspace 루트 manifest로 동일 적용.
  - A-3: lock v9 settings가 autoInstallPeers·excludeLinksFromLockfile만이므로 lockfile 재생성은 불필요할 가능성이 높다(AC-7로 확인).
  - A-4: 실측 근거는 esbuild@0.28.2(shadcn) 1건뿐이며 이후 fixture(next16 sharp) 도달 여부는 미확인 → FR-2 실측으로 보완.
- **리스크**
  - R-1: 승인 목록 과소(sharp 등 미포함) 시 전환 미동작 환경에서 재실패 — FR-2 실측·AC-5로 차단.
  - R-2: 승인 true로 esbuild·sharp postinstall이 실행되어 기존(빌드 생략) 대비 설치 시간·네트워크 의존 증가 — WSL·Windows 실측으로 확인. monorepo 승인 추가로 monorepo 설치에도 동일 영향.
  - R-3: Windows 장비 의존 검증(CI 없음) — 미가용 시 done 보류.
  - R-4: 관측 HEAD 혼재 — 실측은 HEAD 71a3a07(당시), 본 spec 근거는 HEAD 9a948f0(대상 파일 HEAD=작업트리, 재작성 시 ±0행 재확인). 동시 세션 변경은 packages/daemon·embed·shared로 대상 파일 겹침 0건(`examples`·`e2e` 추적 파일 변경 0, 미추적 `e2e/tests/ui/project-root-candidates.spec.ts`는 범위 밖).
  - R-5: monorepo 승인 추가가 WSL 대조군(59/59) 동작을 바꿀 가능성 — 기존 10.26.1 strict false에서 빌드 생략되던 esbuild postinstall이 실행됨. AC-6·NFR-1로 확인.
- **(intent 링크 드리프트 — 모 intent done 이동)**: intent.md `## 배경 · 결정 · 참조`의 모 intent 링크가 `../../active/INT-20261211-214414-…`를 가리키나 실제 위치는 `docs/intent/done/INT-20261211-214414-windows-wsl-e2e-cross-verify/`이다. intent.md는 수정하지 않고 본 spec은 done 경로로 링크한다.
- **(intent 영향 시스템 정정)**: intent `## 영향 사용자 및 시스템`의 `e2e/scripts/install-fixtures.mjs`·`examples/*/pnpm-workspace.yaml`·루트 `package.json`은 결정 ① 번복으로 변경 대상 아님(§2 Out-of-scope). `examples/*/package.json`은 5종 모두(monorepo는 allowBuilds만) 변경 대상.
- **(번호 체계 주석)**: §10 Q-1 답변 원문의 "FR-4·AC-3 예외"는 직전 spec 번호 기준이며, 재작성 후에는 monorepo `package.json`이 FR-3(변경 대상)·AC-3(허용 변경 파일)에 본문 편입되어 예외가 아니다(무변경 목록은 FR-5).

### 인계 충실성 대조표 (11범주)
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` 모 intent T-06·D-01 결함 분리 | §1 출처 | §2 Step 0 | 일치 |
| ② 문제·영향 | `## 문제`·`## 영향 사용자 및 시스템` | §1·§3 | §5 | 일치(영향 시스템 정정 §9) |
| ③ 제안 결과 | `## 제안 결과`(전역 pnpm 무관 exit 0, 우회 불필요) | §4 FR-7·§8 AC-5 | §3·§4 | 일치 |
| ④ 영향 시스템·`경로:라인` | `- 참조:` 3줄(install-fixtures `:13-19,28-33`, packageManager `package.json:6`·monorepo `:5`, workspace yaml) | §3(HEAD 9a948f0 ±0행 재확인) | §2 | 일치 |
| ⑤ 제약·금지·불변 계약 | `## 제약`(WSL 무회귀 59/59, 신규 도구 금지, 승인 최소화) | §5 NFR-1~3·NFR-6·§4 FR-5 | §4·§5 | 일치 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`·미해결 질문 답변 2건(①번복 + 범위 보강 Q-1·Q-2 포함) | §1·§9 결정 기록·§6 기각 접근 | §1·§5 | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:`(193005·193006, `pnpm_config_strict_dep_builds=false` 비채택) | §2 Out-of-scope | §5 | 일치 |
| ⑧ 용어·표기·선호·기각 접근 | "README Setup Order", onlyBuiltDependencies/allowBuilds, 대안 3안 | §6 용어·기각 접근 | §5 | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:`·`- 환경·재현(개별):`(HEAD 71a3a07, Win11 10.0.26300, Node v24.20.0, PS 5.1, `D:\e2e\csp-win`, 12.5.1) | §1·§3·§8 AC-5·AC-6·§9 R-4 | §2 Step 5~6·§4 | 일치 |
| ⑩ 미확정·가정 | 미해결 질문(2건 확정, ① 범위 보강), 승인 대상 실측 후 확정 | §9 A-1~4·R-1~5·§4 FR-2·§7 E-9·§10 | §2 Step 1·§5 | 일치 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` ①→②→Windows·WSL 재실측 | §1·§9 모의 독해 | §3·§6 | 일치 |

- **`경로:라인` 재실존**: zAgent-researcher 반환 사실(HEAD 9a948f0, 대상 파일 HEAD=작업트리)을 인용하고 재작성 시 `e2e/scripts/install-fixtures.mjs:7-8,11,13-19,23-26,28-33,34-37,40`, `e2e/README.md:4,34,36-42,38,44-45,82-83,86`, fixture 4종 `package.json:1-9`·`pnpm-workspace.yaml:1-2`, `examples/monorepo-pnpm-app/package.json:1-10`·`pnpm-workspace.yaml:1-3`, fixture lock 후보 라인 전부(tanstack esbuild peer 참조 `:809,824,855,870` 포함), 루트 `package.json:6,14,26,27`, `e2e/global-setup.ts:20-30,108-120`, `.oxlintrc.json:14`, `scripts/verify-docs.mjs:18`, `pnpm.cjs`·12.18.0 CHANGELOG 인용 라인을 ±0행 재확인.
- **원문 보존**: `pnpm@10.26.1`, pnpm 12.5.1, 12.18.0, `ERR_PNPM_IGNORED_BUILDS`, `ERR_PNPM_BAD_PM_VERSION`, esbuild@0.28.2, sharp@0.35.6, @tailwindcss/oxide@4.3.5, lightningcss@1.33.0, rolldown@1.4.0/1.3.4, fsevents@2.3.3, `['install', '--ignore-workspace']`, `['install']`, `pnpm.allowBuilds: { "esbuild": true }`, `pnpm.cmd`, `pnpm_config_strict_dep_builds=false`, `COREPACK_ENABLE_STRICT !== "0"`, corepack 0.36.0, lockfileVersion '9.0', HEAD 71a3a07·9a948f0, Windows 11 Home 10.0.26300, Node v24.20.0, PowerShell 5.1, `D:\e2e\csp-win`, `~/e2e/csp-wsl`, 59/59, 44/59.
- **새 세션 모의 독해 판정**: 통과 — spec §2·§4·§6·§7과 plan §2만으로 install script 실측 → fixture 5종 package.json·README 수정 → WSL·Windows 재실측을 수행할 수 있다(승인 목록은 FR-2 실측 규칙으로 결정되며 추가 HITL 불필요).

## 10. 미해결 질문 (Open questions)
- [x] Q-1 monorepo-pnpm-app에도 빌드 승인을 추가할지: (A) 추가하지 않음 — 이미 `packageManager: pnpm@10.26.1`(`package.json:5`)이고 실측 실패는 shadcn에서 발생, 10.26.1은 strict-dep-builds 기본 false / (B) `package.json`에 `pnpm.allowBuilds: { "esbuild": true }` 추가 — 단일 앱 4종과 구성 일치, 설치 경로가 `['install']`(`--ignore-workspace` 아님)이므로 package.json·workspace yaml 어느 쪽이든 적용 가능. 권장: (B) package.json — 4종과 동일 위치로 일관성 확보, esbuild 보유(`pnpm-lock.yaml:501`·`:1010`), 1파일 추가 비용. 영향: (B) 시 FR-4·AC-3 예외에 monorepo `package.json` 포함. → 답변: (B) `package.json`에 `pnpm.allowBuilds: { "esbuild": true }` 추가 — 단일 앱 4종과 동일 위치로 일관성 확보, FR-4·AC-3 예외에 monorepo `package.json` 포함 (2026-12-17)
- [x] Q-2 allowBuilds 대상 패키지 확정 방식: (A) install script 실측 후 필요한 것만(esbuild·sharp 후보) / (B) 이름 기반 후보 전체(oxide·lightningcss·rolldown·fsevents 포함, 일부는 script 없음) / (C) 승인 거부(`false`)로 명시해 경고만 제거. 근거: Windows 재시도에서 strict-dep-builds=false로 빌드 생략된 채 E2E 44/59 통과 — 빌드 생략돼도 dev 서버 기동은 됨. 권장: (A) — NFR-2(최소화) 충족, esbuild·sharp는 네이티브 바이너리 선택 로직 보유 가능성이 있어 `true`로 기존 정상 동작(WSL 59/59)과 일치시키고, script 없는 패키지는 기재 불필요. 영향: (C)는 설치 산출물 변화 최소이나 sharp 등 런타임 바이너리 누락 위험, (B)는 불필요 항목 증가. → 답변: (A) install script 실측 후 필요한 것만 — 구현 시 esbuild·sharp 등 실제 install script 보유 패키지만 `true`로 승인, script 없는 패키지는 기재하지 않음 (2026-12-17)
- [x] Q-3 Windows 검증 방식: (A) 전역 pnpm 12.5.1 상태에서 보존 clone `D:\e2e\csp-win`으로 `pnpm e2e:setup` Exit 0 재측정 + fixture cwd `pnpm -v` 10.26.1 확인 / (B) (A) + Windows E2E 재실행(44/59 대비 변화 확인). 권장: (A) — 본 intent 범위는 설치(e2e:setup) 성공이며 E2E 잔여 실패는 INT-20261217-193005·193006 범위. 영향: (B)는 소요 증가, 타 결함과 결과 혼재. → 답변: (A) 전역 pnpm 12.5.1 상태에서 `D:\e2e\csp-win` `pnpm e2e:setup` Exit 0 재측정 + fixture cwd `pnpm -v` 10.26.1 확인(E2E 재실행은 범위 밖) (2026-12-17)
