# Plan: Windows fixture 설치 시 pnpm 버전·빌드 승인 미고정으로 e2e:setup 실패
- Intent: [INT-20261217-193007](intent.md) | Tier: 2 | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T20:24:37+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)** — 근거: 코드 로직 변경은 없으나 설정 최대 5파일(`examples/*/package.json` — 단일 앱 4종 packageManager + allowBuilds, monorepo allowBuilds) + 문서 1파일(`e2e/README.md`) = 최대 6파일로 2개 최상위 디렉터리(`examples/`·`e2e/`)에 걸치고, 설치 동작(pnpm 버전 전환·네이티브 빌드 스크립트 실행 여부)을 바꾸는 의미 있는 설정 변경이며, 완료 판정에 install script 실측(FR-2)과 Windows·WSL 실측(AC-5·AC-6)이 필요하다. FR 7 + AC 8 규모.
- Tier 1 기각 근거: 정적 상수·오타·문구 수준이 아니라 설치 결과(빌드 실행·lock 영향)에 파급되는 설정 변경이고, 실측 기반 승인 대상 목록 결정이라는 설계 판단을 포함한다.
- Tier 3 기각 근거: 공개 계약·`packages/shared`·제품 코드 변경 없음, 전역 구조 영향 없음, 마이그레이션·브레이킹 체인지 없음.
- 하드 게이트 후보: 아니오 — `examples/*`·`e2e/README.md`·`e2e/scripts/`는 `[배포·계약 자산 경로]`(루트 `scripts/` 등) 비해당, 보안 신호 없음.
- 교차 검증: zAgent-code-planner가 FR-2 실측 결과로 재산정, zAgent-code-tester가 실제 diff(lock 변경 포함)로 교차 검증.

## 2. 실행 순서 (Steps)
- **Step 0 — 착수 전 확인** (spec §1·§10)
  - spec §10 미해결 `[ ]` 0건 확인. `git status --short -- examples e2e`로 대상 파일 동시 변경 없음 확인(근거 HEAD 9a948f0, 실측 당시 HEAD 71a3a07).
  - baseline: `pnpm lint` 결과 기록(verify-docs r4 기존 위반 — 본 diff 밖).
  - 검증: baseline 기록. 롤백: 해당 없음(쓰기 0).
- **Step 1 — install script 실측** (FR-2, AC-2; spec Q-2 답변)
  - 변경 전 상태로 작업 저장소(WSL, corepack pnpm 10.26.1)에서 `pnpm e2e:setup` 실행(10.26.1 strict-dep-builds 기본 false → 무시된 빌드 경고 출력 확인), fixture 5종 각각 `node_modules/.pnpm/<pkg>@<ver>/node_modules/<pkg>/package.json`의 `scripts.preinstall`/`install`/`postinstall` 존재 확인.
  - 대상: esbuild@0.28.2(shadcn·mui·monorepo), sharp@0.35.6(next16), @tailwindcss/oxide@4.3.5·lightningcss@1.33.0(shadcn·tanstack), rolldown@1.4.0(tanstack). fsevents@2.3.3은 현 OS 미설치로 실측 불가 → 미기재(spec E-11).
  - 산출: fixture별 승인 목록 표(패키지·script 유무·근거 명령/출력 요지). esbuild에 script 없으면 shadcn·mui·monorepo `pnpm` 필드 생략(spec E-9).
  - 검증: 5종 모두 목록 확정. 롤백: 설치 산출물(`node_modules`)은 git 비추적 — 해당 없음.
- **Step 2 — fixture 5종 package.json** (FR-1·FR-3·FR-4·FR-5, AC-1·AC-2·AC-3)
  - `examples/{vite-react19-shadcn-tw4,next16-react19-antd5,vite-react18-mui-v5,tanstack-start-react19-vite8}/package.json`에 `"packageManager": "pnpm@10.26.1"`(권장: `version` 다음) 추가.
  - Step 1 목록으로 5종(monorepo 포함) 최상위에 `"pnpm": { "allowBuilds": { "<pkg>": true } }` 추가(대상 없는 fixture는 `pnpm` 필드 생략). monorepo 기대값 `{ "esbuild": true }`, `package.json:5` packageManager 무변경. 기존 키 순서·2-space 들여쓰기 보존.
  - 검증: `node -e "JSON.parse(require('fs').readFileSync(p))"` 5파일 파싱, `rg -n '"packageManager": "pnpm@10.26.1"' examples/*/package.json` 5건, `rg -n 'onlyBuiltDependencies|ignoredBuiltDependencies' examples/*/package.json` 0건, `git diff --stat -- e2e/scripts examples/*/pnpm-workspace.yaml package.json` 0건. 롤백: `git checkout -- examples/<fixture>/package.json`.
- **Step 3 — README 초기 설정 절** (FR-6, AC-4)
  - `e2e/README.md` `## 초기 설정 (fresh clone)`(`:34`) 코드블록(`:36-42`) 뒤에 spec §6 문구 초안 1~2줄 추가. `:4`·`:82-83`·`:86` 무변경.
  - 검증: `git diff e2e/README.md` hunk 1개 확인. 롤백: `git checkout -- e2e/README.md`.
- **Step 4 — 로컬(WSL) 재설치·lock 확인** (NFR-1·NFR-5, AC-6·AC-7)
  - 작업 저장소에서 fixture `node_modules` 제거 후 `pnpm e2e:setup` exit 0(승인 패키지 빌드 실행·무시된 빌드 경고 소거 확인), 이어서 `git diff --stat -- 'examples/*/pnpm-lock.yaml'` 확인(무변경 기대, 변경 시 사유 기록·포함 여부 판단).
  - 검증: exit 0 + lock diff 기록. 롤백: lock 변경이 의도 외면 `git checkout -- examples/*/pnpm-lock.yaml` 후 원인 분석.
- **Step 5 — WSL 보존 clone 회귀** (NFR-1, AC-6)
  - WSL Ubuntu-24.04 `~/e2e/csp-wsl`에 변경 반영 → `pnpm e2e:setup` exit 0 확인(대조군 59/59 Pass 기준 유지; monorepo 승인 추가 영향(spec R-5) 포함, E2E 재실행은 선택).
  - 롤백: 해당 없음(측정만).
- **Step 6 — Windows 실측** (FR-7, AC-5; spec Q-3 답변)
  - 보존 clone `D:\e2e\csp-win`(전역 pnpm 12.5.1, `pnpm_config_strict_dep_builds` 등 우회 환경변수 없음)에 변경 반영 → PowerShell 5.1 via WSL interop에서 `pnpm e2e:setup` exit 0, 각 fixture cwd에서 `pnpm -v` = `10.26.1` 기록. Windows E2E 재실행은 범위 밖.
  - 장비 미가용 시: `미수행(사유: Windows 장비 미가용)` 보고 후 done 전이 보류(HITL).
  - 롤백: 해당 없음(측정만).
- **Step 7 — 정적 검증** (AC-3·AC-8)
  - `pnpm lint`(baseline 외 신규 위반 0), 변경 파일 BOM 0·CR 0(`grep -c $'\r'`·선두 3바이트 확인), `git diff --stat`의 변경 파일이 `examples/*/package.json`(최대 5) + `e2e/README.md`(+ 사유 기록 lock)로 한정되고 `e2e/scripts/install-fixtures.mjs`·`examples/*/pnpm-workspace.yaml`·루트 `package.json` 변경 0건 확인.
  - 실패 시 원인 보고 후 Step 2~3 루프(합산 3회 상한).

## 3. Intent 태스크 매핑
- intent `T-01 [P2] (착수 시 분해 예정)` → 착수 시 아래로 분해 권장:
  - Step 1 → install script 실측·fixture별 승인 목록 확정
  - Step 2 → fixture 4종 packageManager + fixture 5종(monorepo 포함) allowBuilds
  - Step 3 → README 초기 설정 절 1~2줄
  - Step 4~5 → WSL 설치·lock diff·회귀 확인
  - Step 6 → Windows `e2e:setup` 재실측 + `pnpm -v`
  - Step 7 → lint·인코딩·변경 파일 범위 확인
- 인계 지시(intent `- 인계 지시:`) ①(미해결 질문 확정)·②(`z_skill_intent_to_specplan`) 완료, ③ Windows·WSL 양쪽 `e2e:setup` 재실측은 Step 5~6 — 구현 착수는 사용자 명시 지시 후.

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 ① 미충족(변경 파일 최대 6개 — `examples/*/package.json` 5 + `e2e/README.md` 1, `examples/`·`e2e/` 2개 모듈), ③ 미충족(FR 7건·AC 8건) — 1호(설정 diff 존재)·2호(Tier 2)·3호(배포 경로·보안·브레이킹 비해당) 불일치로 4호 확정 / 방식: 1-pass
- install script 실측 결과 표 기록 + fixture 5종 allowBuilds 일치 (AC-2)
- `"packageManager": "pnpm@10.26.1"` 5건(monorepo `:5` 무변경) (AC-1)
- 변경 파일 범위: `examples/*/package.json`(최대 5) + `e2e/README.md` 1(+ 사유 기록 lock), `install-fixtures.mjs`·fixture `pnpm-workspace.yaml`·루트 `package.json` 무변경 (AC-3)
- README 초기 설정 절 1~2줄, 범위 밖 라인 무변경 (AC-4)
- Windows(`D:\e2e\csp-win`, 전역 pnpm 12.5.1) `pnpm e2e:setup` exit 0 + fixture cwd `pnpm -v` 10.26.1, E2E 재실행 없음 (AC-5)
- WSL(Ubuntu-24.04 `~/e2e/csp-wsl`) `pnpm e2e:setup` exit 0, 회귀 없음 (AC-6)
- fixture `pnpm-lock.yaml` diff 확인·기록 (AC-7)
- `pnpm lint` — baseline(verify-docs r4 기존 위반) 외 신규 위반 0, 변경 파일 BOM 0·CR 0, JSON 파싱 5/5 (AC-8·NFR-4)
- 단위 테스트: 해당 없음(install-fixtures 단위 테스트 없음, `packages/*` 무변경 — AGENTS.md §4-7 대상 아님)
- 정합성: zAgent-conformance-reviewer 1-pass `PASS` 또는 근거 있는 `PASS_WITH_NOTES`

## 5. 리스크 · 파급
- R-1 승인 목록 과소(spec §9 R-1): 전환 생략 환경(manage-package-manager-versions off)에서 12.x가 미승인 빌드로 재실패 가능 — Step 1 실측 + Step 6으로 차단.
- R-2 postinstall 실행 증가(spec §9 R-2): esbuild·sharp 승인으로 설치 시간·네트워크 의존 증가(monorepo 포함) — Step 4~6에서 관측.
- R-3 Windows 장비 의존: CI 없음, 미가용 시 done 보류.
- R-4 lock 변경: packageManager·pnpm 필드 반영으로 lock settings 변화 가능(spec §9 A-3) — Step 4에서 diff 기록.
- R-5 corepack shim(WSL) vs pnpm 자체 전환(Windows) 경로 상이: 양쪽 실측(Step 5·6)으로 각각 확인.
- R-6 monorepo 승인 추가로 WSL 대조군 동작 변화(spec §9 R-5): 기존 빌드 생략 → esbuild postinstall 실행 — Step 5로 확인.
- R-7 실측 결과가 기대값과 상이(spec §7 E-9): esbuild script 부재 시 3종 `pnpm` 필드 생략 — 근거 기록 후 진행(추가 HITL 불요, 규칙은 spec §6 확정).
- 파급: `e2e/global-setup.ts:20-30` REQUIRED_FIXTURES 검사 로직 무변경. 제품 코드·`@csspicker/shared` 무영향. 범위 밖: INT-20261217-193005·INT-20261217-193006, README 기존 불일치(`:4`·`:82-83`·`:86`), `pnpm_config_strict_dep_builds=false` 우회 채택, Windows E2E 재실행, fsevents 승인 판단.
- 결정 반영: 결정 ①(4종 package.json packageManager + allowBuilds, `install-fixtures.mjs` 무변경 — workspace yaml 안 번복; 범위 보강: monorepo `package.json` allowBuilds, 실측 후 필요한 것만)·②(README 1~2줄)·spec Q-3(Windows `e2e:setup`+`pnpm -v`만), intent D-01(결함별 분리).

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 0 착수 확인: spec §10 미해결 0건·baseline] --> S[Step 1 install script 실측: esbuild·sharp·oxide·lightningcss·rolldown → fixture별 승인 목록]
  S --> B[Step 2 fixture package.json: 4종 packageManager pnpm@10.26.1 + 5종 pnpm.allowBuilds]
  B --> C[Step 3 e2e/README.md 초기 설정 절 1~2줄]
  C --> D[Step 4 로컬 재설치 e2e:setup + lock diff]
  D -->|실패| B
  D -->|통과| E[Step 5 WSL ~/e2e/csp-wsl e2e:setup 회귀]
  E --> F[Step 6 Windows D:\e2e\csp-win e2e:setup + pnpm -v]
  F -->|장비 미가용| H[미수행 보고·done 보류]
  F -->|exit 0| G[Step 7 lint·BOM/CR·변경 파일 범위 확인]
  G -->|실패| B
  G -->|통과| I[정합성 1-pass → result.md]
```
