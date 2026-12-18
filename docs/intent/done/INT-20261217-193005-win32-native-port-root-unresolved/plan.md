# Plan: Windows 네이티브 데몬 포트→프로젝트 루트 해석 실패(rootResolutionSource=unresolved)
- Intent: [INT-20261217-193005](intent.md) | Tier: 2 | 작성일: 2026-12-18
- Intent updated_at: 2026-12-18T03:05:06+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**: 변경 파일 6개 — 하네스 2파일(`e2e/fixtures/fixture-registry.ts`, `e2e/fixtures/daemon.ts`) + daemon os-adapters 2파일(`packages/daemon/src/root/os-adapters/win32.ts`, `index.ts`) + 테스트 2파일(`win32.test.ts`, `index.test.ts`), 결과표 `e2e/cross-os-matrix.md`는 문서 갱신. 단일 패키지 내부 + E2E 하네스로 국소적이며 공개 계약 변경 없음(shared 상수·CwdQuery 반환형·source 값 무변경, spec §6).
- **규칙 4 비해당**: 아키텍처 개편·파괴적 변경·공용 모듈 계약/DB 스키마 변경 없음. 신규 export(`WIN32_QUERY_TIMEOUT_MS`, `listenerProcessScript`)는 패키지 내부 어댑터 범위.
- **상향 조건(Tier 3)**: resolver(`project-root-resolver.ts`)·shared 스키마·`OS_QUERY_TIMEOUT_MS` 변경이 필요해지면 중단 → AGENTS.md §4-2 순서 + 사용자 승인(규칙 4 ④) 후 Tier 3·§A 3호 ②로 재산정(spec §9 R-03).
- **배포·계약 자산 경로**: 비해당(`scripts/`·`config/`·`src/prompts|roles|skills|mcp/` 수정 없음). 하드 게이트 후보 아님.

## 2. 실행 순서 (Steps)
> Step 0~3(T-01~T-04)은 2026-12-18 완료: HEAD e875c38, Windows 44 passed/16 failed(결정적, 7.6m), WSL 60/60(3.8m), 분기 B(D-05), 원인 ①~④ 분류. 아래는 남은 Step.
> Windows·WSL 검증은 커밋 없이 패치 적용→실행→원복(Windows clone `D:\e2e\csp-win`=`/mnt/d/e2e/csp-win`, WSL Ubuntu-24.04 `/home/e2e/e2e/csp-wsl` user e2e; 신규 파일 생성 회피 권장).

| Step | 내용 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- |
| **4B. fixture 절대경로 (T-05, FR-05)** | `fixture-registry.ts` `viteArgs`(`:24-31`)·`nextArgs`(`:33-41`)가 cwd를 받아 첫 인자를 `join(cwd, 'node_modules/vite/bin/vite.js')`·`join(cwd, 'node_modules/next/dist/bin/next')`로 생성. 각 엔트리 `args` 클로저에서 해당 cwd 전달. `FixtureEntry.args` 시그니처(`:20`) 무변경, single-html(`:79-92`) 무변경 | `pnpm typecheck:e2e` exit 0, oxlint 통과 | `git checkout -- e2e/fixtures` |
| **4B-env. 하네스 env (T-08, FR-09)** | `daemon.ts` env(`:32-40`)에 `isWindows()`(`e2e/support/paths.ts:36`) && `process.env.LOCALAPPDATA` 정의 시 `PSModuleAnalysisCachePath: process.env.PSModuleAnalysisCachePath ?? join(LOCALAPPDATA, 'Microsoft', 'Windows', 'PowerShell', 'ModuleAnalysisCache')` 추가 + 근거 주석(임시 `USERPROFILE`→PS 5.1 모듈 분석 캐시 무효화 +1s) | `pnpm typecheck:e2e` exit 0, 비 Windows 경로 env 키 미추가 확인 | `git checkout -- e2e/fixtures` |
| **4C. win32 제품 보강 (T-09, FR-06)** | `win32.ts`: `export const WIN32_QUERY_TIMEOUT_MS = 5_000`, `export const listenerProcessScript = (port: number): string`(Get-NetTCPConnection→Get-CimInstance 1회 파이프라인, `ProcessId, Name, ExecutablePath, CommandLine` JSON), `queryWin32Listener` execFile 1회·`isValidPid`(`types.ts:34`) 검증·기본 timeout `deps.timeoutMs ?? WIN32_QUERY_TIMEOUT_MS`, `Win32ListenerInfo`(`:78-82`) 무변경. 기존 `listeningPidScript`/`processInfoScript` 제거·유지는 implementer 판단. `index.ts:34-38` win32 case native에만 `timeoutMs: options.timeoutMs ?? WIN32_QUERY_TIMEOUT_MS`(bridge 무변경, `:21` base 기본 2s 주의). 테스트: `win32.test.ts:15-43` 1회·5000 갱신, pnpm vite 형태·next 자식 형태 → `D:\\x\\app` 신규, `:97` null·주입 방지 유지; `index.test.ts:27-51` powershell 1회로 갱신 + Q-2(B) 주입 execFile 실패→bridge 폴백→null 신규 | `pnpm --filter @csspicker/daemon test`·`pnpm --filter @csspicker/daemon typecheck`·`pnpm lint:invariants` exit 0 | `git checkout -- packages/daemon/src/root/os-adapters` |
| **5. 통합 검증 (T-06, AC-06·AC-10)** | Windows clone에 Step 4B·4B-env·4C 패치 적용 → 빌드 → `CSSPICKER_E2E_OS=windows pnpm test:e2e` 전체 1회(실패분 단독 재실행 1회로 결정성 확인) → WSL clone 동일 패치 `pnpm test:e2e` 전체 1회 → 두 clone 원복 | Windows 잔여 16건 중 14건 Pass·실패는 원인 ③④ 2건만(`single-html/document-target.spec.ts`, `ui/project-root-candidates.spec.ts`), WSL 60/60, passed/failed·Exit·소요·HEAD 기록 | clone `git checkout -- .`(커밋 없음), 저장소는 `git checkout -- e2e/fixtures packages/daemon/src/root/os-adapters` |
| **6. 결과표·문서 위생 (T-07, FR-07·08)** | `e2e/cross-os-matrix.md` windows 행(`:18-27`)을 Step 5 결과로 갱신(③④ 해당 행은 `Fail (→ INT-20261218-030507)`·`Fail (→ INT-20261218-030506)`), 실행 기록(`:43` 뒤)에 일시·HEAD·passed/failed·Exit·소요 추가, `:53` AC-07 문구는 미주장 유지 + 잔여 사유 후속 ID 기재. `pnpm lint` 실행 | `pnpm lint` exit 0, verify-docs 신규 위반 0 | `git checkout -- e2e/cross-os-matrix.md` |

## 3. Intent 태스크 매핑
| intent 태스크 | 상태 | Step | spec 근거 |
| :--- | :--- | :--- | :--- |
| T-01 Step 0 선행 조건 검증 | 완료 (2026-12-18) | 0 | FR-01·AC-01 |
| T-02 Step 1 Windows E2E 재실행·WSL 기준 수치 | 완료 (2026-12-18) — 44/16, WSL 60/60 | 1 | FR-02·AC-02 |
| T-03 Step 2 CommandLine·PID 트리 실측 | 완료 (2026-12-18) — 실사용 4종 절대경로 | 2 | FR-03·AC-03 |
| T-04 Step 3 판정 기록 | 완료 (2026-12-18) — 분기 B(D-05) | 3 | FR-04·AC-04 |
| T-05 vite fixture 기동 인자 절대경로 (원인 ①) | 미착수 (depends: T-04) | 4B | FR-05·AC-07(typecheck:e2e) |
| T-08 `daemon.ts` win32 `PSModuleAnalysisCachePath` (원인 ②) | 미착수 (depends: T-04) | 4B-env | FR-09·AC-10 |
| T-09 `win32.ts` 1회 병합 + `index.ts` 5s + 테스트 (원인 ②) | 미착수 (depends: T-04) | 4C | FR-06·AC-07·NFR-04 |
| T-06 통합 검증 — Windows 14건·WSL 60/60 | 미착수 (depends: T-05, T-08, T-09) | 5 | AC-06 (AC-05 비해당) |
| T-07 결과표·AC-07 문구·lint — ③④ 후속 ID | 미착수 (depends: T-06) | 6 | FR-07·FR-08·AC-08·AC-09 |

- 인계 지시 대응: intent 인계 지시 ①(spec/plan 재생성)은 본 문서로 완료, ②(T-05·T-08·T-09 구현)는 Step 4B·4B-env·4C, ③(T-06 통합 검증)은 Step 5.

## 4. 검증 계획 (DoD)
- 게이트: 조건부-실행 / 근거: 저위험 ①(파일 6개·e2e·packages 2개 모듈)·③(FR·AC > 3) 미충족 / 방식: 1-pass
  - 공개 계약 변경 없음 → §A 3호 ②(필수(하드)) 비해당. 범위 재산정(spec §9 R-03) 시 `필수(하드) / 근거: ② 공개 계약 변경 / 방식: 2-pass`로 상향.
- DoD:
  1. `pnpm --filter @csspicker/daemon test`·`pnpm --filter @csspicker/daemon typecheck` exit 0 (AC-07 테스트 케이스 포함).
  2. `pnpm lint:invariants` exit 0, `pnpm typecheck:e2e` exit 0.
  3. Windows 네이티브 `CSSPICKER_E2E_OS=windows pnpm test:e2e` 잔여 14건 Pass(원인 ③④ 2건은 INT-20261218-030507·INT-20261218-030506 후속).
  4. WSL Ubuntu-24.04 `pnpm test:e2e` 60/60 회귀 없음.
  5. `pnpm lint` exit 0 — verify-docs baseline(2026-12-18, 본 spec/plan 재작성 후 전 규칙 0) 대비 신규 위반 0.
  6. `e2e/cross-os-matrix.md` windows 행·실행 기록 갱신, AC-07 문구 미주장 유지 + 후속 ID(spec AC-08).
- 브라우저 검증: E2E(Playwright) 자체가 브라우저 검증 — fixture-smoke로 정상 렌더링 확인.
- 인프라 제약: Windows 실장비 불가 시 `환경 미충족(<사유>)`으로 기록하고 완료 보고 보류.

## 5. 리스크 · 파급
- **결정 근거(D-03·D-04·D-05)**: 원인 ①은 하네스(분기 B), 원인 ②는 하네스 env + 제품 1회 병합·win32 전용 5s 병행(A2; A1 env만·A3 shared 전역 상향 기각), 원인 ③④는 후속 intent 분리(B2; B1 전건 해결 기각).
- **공개 계약 보호**: `OS_QUERY_TIMEOUT_MS`(2s)·CwdQuery 반환형·source 무변경. `index.ts:21` base가 항상 2s를 넣으므로 native 전달값을 별도로 지정해야 5s가 적용됨(누락 시 효과 없음 — 테스트로 고정).
- **파급**: win32 native 실패 경로 최대 대기 2s×2 → 5s×1(spec §9 R-02). WSL 데몬 interop(`wsl.ts:75`)은 timeout 명시 전달로 2s 유지.
- **범위 밖**: null 캐시 TTL 10s(`project-root-resolver.ts:145,233`, 182318 소관, R-04), npx 캐시 정적 서버 오도출(IDEA-20261218-030506, R-05), INT-20261217-193006·193007·230445, 182318 소관 resolver·shared·embed.
- **환경**: clone 재설치 시 fixture 설치 실패(193007) 재발 가능 → `환경 미충족` 분리(R-06). 하네스 env 주입이 실사용 차이를 가릴 위험은 제품 보강으로 상쇄(R-07).

## 6. 실행 흐름
```mermaid
flowchart TD
  D[Step 0~3 완료: e875c38 Win 44/16 · WSL 60/60 · 분기 B] --> B4[Step 4B T-05 fixture 절대경로]
  D --> E4[Step 4B-env T-08 PSModuleAnalysisCachePath]
  D --> C4[Step 4C T-09 win32 1회 병합·5s·테스트]
  B4 --> V1[typecheck:e2e]
  E4 --> V1
  C4 --> V2[daemon test·typecheck·lint:invariants]
  V1 --> S5[Step 5 T-06 Windows 14건 Pass · WSL 60/60]
  V2 --> S5
  S5 -->|실패| L[수정 루프 최대 3회 · 롤백]
  L --> S5
  S5 -->|resolver·shared 변경 필요| R[중단·범위 재산정·사용자 승인]
  S5 -->|통과| S6[Step 6 T-07 cross-os-matrix 갱신 · pnpm lint]
  S6 --> G[§A 조건부-실행 1-pass · 완료 보고]
```
