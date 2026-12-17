# Plan: Windows 네이티브 데몬 포트→프로젝트 루트 해석 실패(rootResolutionSource=unresolved)
- Intent: [INT-20261217-193005](intent.md) | Tier: 2 | 작성일: 2026-12-17
- Intent updated_at: 2026-12-17T19:54:30+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **기본 Tier 2 (Standard, 분기형)**: 수정 후보가 단일 패키지 내부(`packages/daemon/src/root/os-adapters/win32.ts`·`index.ts`+테스트) 또는 E2E 하네스(`e2e/fixtures/fixture-registry.ts`)로 국소적이고 공개 계약 변경이 없다(spec §6). 단 판정(Step 3) 전까지 실제 diff 규모가 미정이라 분기별로 재산정한다.
  - 분기 A(잔여 0건): 코드 diff 0, 변경은 `e2e/cross-os-matrix.md` 결과표뿐 → Tier 1 상당(문서).
  - 분기 B(하네스): `e2e/fixtures/fixture-registry.ts` 기동 인자 보정 → Tier 2.
  - 분기 C(제품): daemon root 어댑터(win32 도출·체인) 변경 → Tier 2.
- **상향 조건(Tier 3)**: resolver(`project-root-resolver.ts`)·shared 스키마 변경(새 `source` 값 등 공개 계약 변경)이 필요해지는 경우, 또는 다중 패키지 확산 시 — AGENTS.md §4-2 순서(core spec §6 선행) 준수 + 사용자 승인(규칙 4 ④) 후에만 진행.
- **배포·계약 자산 경로**: 비해당(`scripts/`·`config/`·`src/prompts|roles|skills|mcp/` 수정 없음). 하드 게이트 후보 아님.

## 2. 실행 순서 (Steps)
| Step | 내용 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- |
| **0. 선행 조건 (차단)** | INT-20261217-182318 `done` 전이·커밋 확인. spec §3 드리프트 표 라인(resolver `:332-344`, pipeline `:276-277`/`:604-607`/`:620-627`, anchor `:982-990`, QueueItemRow `:91`/`:142`, pipeline 힌트 `:115`/`:586-591`/`:787-804`)과 os-adapters 라인이 작업 HEAD에서 유효한지 재검증. 미충족 시 이후 Step 차단·보고 | `git merge-base --is-ancestor 61ede18 HEAD` exit 0, `ls -d docs/intent/done/INT-20261217-182318-*`, `git diff --stat 6dd6791 HEAD -- packages/daemon/src/root e2e/fixtures` | 쓰기 없음 |
| **1. E2E 재실행** | 보존 clone `D:\e2e\csp-win`(`/mnt/d/e2e/csp-win`, 현재 HEAD 71a3a07)을 182318 반영 HEAD로 갱신·`pnpm install`·빌드 후 Windows 네이티브 `CSSPICKER_E2E_OS=windows pnpm test:e2e` 1회, 실패분 단독 재실행 1회. 잔여 실패 목록화(spec FR-02 형식). WSL 대조군 Ubuntu-24.04 `~/e2e/csp-wsl`도 같은 HEAD로 갱신·`pnpm test:e2e` 기준 수치 확정(9a948f0 59건 → 신규 spec 포함 수치) | passed/failed·Exit·소요·HEAD 기록, `e2e/.artifacts` 보존 | clone은 `git checkout 71a3a07`으로 복귀 가능 |
| **2. CommandLine 실측 (결정 ②③)** | Windows 네이티브에서 `pnpm dev`·`npm run dev`·`npx vite`(vite fixture: shadcn) 및 `next dev`(turbopack 기본·`--webpack`, next16) 기동 → `Get-NetTCPConnection -LocalPort <port> -State Listen` 리스닝 PID → `Get-CimInstance Win32_Process`로 PID·`ParentProcessId` 트리의 Name·ExecutablePath·CommandLine 수집 → 리스닝 PID CommandLine에 `deriveRootFromCommandLine` 적용 결과 기록. E2E fixture 기동(`node node_modules/vite/bin/vite.js ...`) 대조군 1행. mui Pass 이유(R-05)·single-html 힌트 유무 함께 관찰 | spec AC-03 표 완비 | 프로세스 종료(`taskkill /T`), 쓰기 없음 |
| **3. 판정 분기** | spec FR-04 규칙으로 분기 A/B/C 판정·근거 기록(혼재 시 C). 판정 후 Tier·§4 게이트 재산정. 범위 밖 수정 필요(R-03) 감지 시 중단·보고 | spec AC-04 | 쓰기 없음 |
| **4A. 분기 A 종결** | 코드 diff 0. Step 6으로 이동 | AC-05 | — |
| **4B. 분기 B 보정** | §10 Q-1 확정안으로 `e2e/fixtures/fixture-registry.ts` 기동 인자만 보정(권장: 절대경로 인자). single-html은 FR-07 원인 기록 후 범위 내 보정 | `pnpm typecheck:e2e` exit 0, Windows 잔여 건 단독 재실행 Pass | `git checkout -- e2e/fixtures/fixture-registry.ts` |
| **4C. 분기 C 보정** | `win32.ts` 도출 로직 보강(실측 CommandLine 형태 지원) 및/또는 `index.ts` win32 체인 보강. `source:'port-process-cwd'` 유지, 가드·no-process-cwd 준수, 신규 외부 도구 금지. `win32.test.ts`(실측 형태 케이스 ≥1, `:97` 기존 null 케이스 의미 변경 시 갱신 사유 기록)·`index.test.ts`(체인 변경 시, §10 Q-2 확정안 반영) 추가 | `pnpm --filter @csspicker/daemon test`·`pnpm --filter @csspicker/daemon typecheck`·`pnpm lint:invariants` exit 0 | `git checkout -- packages/daemon/src/root/os-adapters` |
| **5. 통합 검증 (B·C)** | Windows 네이티브 `CSSPICKER_E2E_OS=windows pnpm test:e2e` 전체 1회 + WSL Ubuntu-24.04 `pnpm test:e2e` 전체 1회 | AC-06 (잔여 실패 0, WSL 회귀 0) | Step 4B/4C 롤백 |
| **6. 결과표·문서 위생** | `e2e/cross-os-matrix.md` windows 행(`:18-27`)·실행 요약 갱신, AC-07 주장 문구(`:53`)는 spec AC-08 조건으로만 갱신. `pnpm lint` 실행 | `pnpm lint` exit 0, verify-docs 신규 위반 0(baseline r4=14) | `git checkout -- e2e/cross-os-matrix.md` |

## 3. Intent 태스크 매핑
- intent `## 작업`은 `T-01 [P1] (착수 시 분해 예정)` 1건만 존재 → 착수(`planned`→`active`) 시 아래로 분해 권장:
  - T-01 [P1] Step 0 선행 조건 검증 (FR-01, AC-01)
  - T-02 [P1] Step 1 Windows 네이티브 E2E 재실행·잔여 목록화 + WSL 기준 수치 확정 (FR-02, AC-02) (depends: T-01)
  - T-03 [P1] Step 2 CommandLine·PID 트리 실측 (FR-03, AC-03) (depends: T-01)
  - T-04 [P1] Step 3 판정 기록 (FR-04, AC-04) (depends: T-02, T-03)
  - T-05 [P1] Step 4B 또는 4C 보정 (FR-05~07, AC-06~07) — 분기 A면 `[-]` (depends: T-04)
  - T-06 [P1] Step 5 통합 검증 (AC-05/06) (depends: T-05)
  - T-07 [P2] Step 6 결과표·AC-07 문구 재판정·lint (FR-08, AC-08~09) (depends: T-06)
- 인계 지시 대응: intent 인계 지시 ①(182318 흡수/별도 확정)은 결정 ①로 완료, ②(실사용 CommandLine 실측)는 T-03, ③(`z_skill_intent_to_specplan`)은 본 문서로 완료.

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: ③ 미충족(FR 8건·AC 9건 > 3, 공개 계약 변경 없음 전제 — §A 1호·2호·3호 비해당 → 4호) / 방식: 1-pass
  - 분기 A(코드 diff 0·`e2e/cross-os-matrix.md`만 변경)로 확정되면 Step 3에서 `생략(Tier1)`(2호: 비배포 문서 결과표 갱신)으로 재판정 가능.
  - resolver·shared 스키마 등 공개 계약 변경이 필요해지면 `필수(하드) / 근거: ② 공개 계약 변경 / 방식: 2-pass`로 상향(Tier 3 동반).
- DoD (공통):
  1. 182318 반영 HEAD에서 Windows 네이티브 `CSSPICKER_E2E_OS=windows pnpm test:e2e` 원 15건(또는 잔여분) Pass.
  2. WSL Ubuntu-24.04 전체 Pass 회귀 없음(9a948f0 기준 59/59, 182318 신규 spec 포함 수치는 Step 1 확정값).
  3. (분기 C) `pnpm --filter @csspicker/daemon test`·`pnpm --filter @csspicker/daemon typecheck` exit 0, `pnpm lint:invariants` exit 0. (분기 B) `pnpm typecheck:e2e` exit 0.
  4. `pnpm lint` exit 0, `verify-docs` 신규 위반 0(baseline 2026-12-17 `r4=14`, INT-20261217-230445 기존 위반).
  5. `e2e/cross-os-matrix.md` windows 행 갱신. AC-07(출처 INT-20261204-014558) 주장 문구 재판정은 **범위 내·조건부**(spec AC-08: windows 전 project Pass + 193006·193007 Windows Fail 부재 시에만 통과 주장).
- 브라우저 검증: E2E(Playwright) 자체가 브라우저 검증 — 콘솔 에러 0은 fixture-smoke로 확인.
- 인프라 제약: Windows 실장비 불가 시 `환경 미충족(<사유>)`로 기록하고 완료 보고 보류.

## 5. 리스크 · 파급
- **182318 드리프트**: 182318 커밋 후 라인·동작 재확인 필요(착수 Step 0에서 재검증) — spec §9 R-01.
- **범위 재산정**: resolver·shared 스키마 변경 필요 시 AGENTS.md §4-2 계약 변경 순서(core spec §6 선행) 준수 + Tier 3·게이트 3호 ② 상향 + 사용자 승인 — spec §9 R-03.
- **결정 근거(D-01·D-02·결정 ①)**: 182318과 동일 resolver 동시 수정 충돌 회피를 위해 182318 소관(resolver 힌트 단계·inspect·후보 route·revalidator·shared 스키마·embed UI)은 수정하지 않는다.
- **범위 밖**: INT-20261217-193006(ACL)·193007(fixture 설치)·230445(CLI 루트 자동 고정). 193007 재발 시 해당 project `환경 미충족` 분리(R-08).
- **미확정**: Node·WMI 타 프로세스 cwd 표준 수단(R-04), mui Pass 이유(R-05), Windows 페이지 절대 힌트 송신 여부·single-html 힌트 유무(A-01), WSL 미설치 bridge 동작(R-06, §10 Q-2), 하네스 보정 수단(§10 Q-1).
- **파급**: 분기 C 변경은 Windows 네이티브 데몬의 모든 포트 해석에 영향 — 오도출 시 잘못된 projectRoot 확정 위험 → 가드 테스트(E-08)·모노레포 기대값(E-06) 필수.

## 6. 실행 흐름
```mermaid
flowchart TD
  S0[Step 0 선행 조건: 182318 done·61ede18 조상·라인 재검증] -->|미충족| X[차단·보고]
  S0 -->|충족| S1[Step 1 Windows 네이티브 E2E 재실행 + WSL 기준 수치]
  S0 --> S2[Step 2 CommandLine·PID 트리 실측]
  S1 --> S3{Step 3 판정}
  S2 --> S3
  S3 -->|잔여 0건| A[분기 A: 코드 diff 0]
  S3 -->|실사용 절대경로| B[분기 B: fixture-registry 기동 인자 보정]
  S3 -->|실사용 도출 null| C[분기 C: win32.ts·index.ts 보강]
  S3 -->|resolver·shared 변경 필요| R[중단·범위 재산정·사용자 승인]
  B --> S5[Step 5 Windows·WSL 전체 E2E]
  C --> S5
  A --> S6[Step 6 cross-os-matrix 갱신·pnpm lint]
  S5 --> S6
  S6 --> G[§A 게이트 판정·완료 보고]
```
