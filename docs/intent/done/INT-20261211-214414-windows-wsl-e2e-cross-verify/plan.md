# Plan: Windows·WSL 실환경 Playwright E2E 크로스 검증
- Intent: [INT-20261211-214414](intent.md) | Tier: 2 | 작성일: 2026-12-16
- Intent updated_at: 2026-12-11T21:44:14+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**
  - 근거: 코드 diff 0건, 변경 파일은 `e2e/cross-os-matrix.md` 1개(Q-2 (A) 시 `e2e/README.md` 추가)이나, 본 작업의 실질은 2개 OS 실장비 전체 E2E 실행·수동 사전 검증(X-04·icacls)과 그 결과를 AC-07 근거로 기록하는 것이다. 기록의 정확성(Pass 위장 금지)을 원시 출력과 대조할 독립 판정이 필요하다.
  - Tier 1 아님: 단순 문구·오타가 아니라 출처 intent AC-07 판정 근거(검증 결과)를 바꾸는 기록이며, 결함 분리 판단(FR-7)을 수반한다.
  - Tier 3 아님: 코드·공개 계약·브레이킹·보안 설정 변경 없음(하네스·패키지 diff 0건, D-01).
  - 하드 게이트 후보 경로: 없음(`e2e/` 문서는 `[배포·계약 자산 경로]` 비해당).
  - 상향 조건: 실행 중 하네스·코드 수정이 필요해지면 본 intent에서 수행하지 않고 결함 intent로 분리(D-01) — Tier 재산정 불요.

## 2. 실행 순서 (Steps)
0. **선행 조건(HITL·차단)** — Windows 네이티브·WSL 장비 확보(현재 macOS 단독, 확보 시점 미정). spec §10 Q-1~Q-4 확정. 원 요구 IDEA-20261211-213806(INT-20261204-014558 T-07 분리).
   - 미충족 시 착수 금지(planned 유지).
1. **초기 설정(OS별)** — fresh clone에서 `pnpm install` → `pnpm e2e:setup` → `pnpm e2e:install` → `pnpm build`(`e2e/README.md:34-42`, `package.json:26-27`). OS 버전·Node·pnpm·HEAD·WSL distro 기록(FR-1).
   - 검증: global-setup 조기 실패 없음(`e2e/README.md:44-46`). 롤백: 해당 없음(로컬 설정).
2. **X-04 사전 검증(수동)** — 각 OS에서 `examples/monorepo-pnpm-app` 워크스페이스 링크 realpath 해석 확인(FR-4, 출처 spec `:272`).
   - 실패 시 해당 OS `환경 미충족(X-04)`으로 확정하고 Step 3/4의 해당 OS 결과를 Pass로 기록하지 않음.
3. **Windows 네이티브 실행** — PowerShell `$env:CSSPICKER_E2E_OS='windows'; pnpm test:e2e`(matrix `:18` 원 명령 `CSSPICKER_E2E_OS=windows pnpm test:e2e`). 원시 출력(passed/failed/flaky·Exit·소요 시간) 보존, flaky는 단독 재실행 병기(FR-2, E-5). 실행 중 임시 `USERPROFILE` 하위 `pairing-token`/`runtime.json`에 `icacls <파일>` 확인(FR-5, `packages/daemon/src/file-permissions.ts:27-28`; 정리된 경우 E-7 절차).
   - 검증: 라벨 `stack.os = windows` 확인(E-1). 롤백: 해당 없음.
4. **WSL 실행** — WSL 셸 `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e`(`CSSPICKER_E2E_WSL_DISTRO` 선택), 토폴로지는 Q-4 결정(FR-3).
   - 검증: 라벨 `stack.os = wsl-hybrid`. 롤백: 해당 없음.
5. **결함 분리** — Fail·환경 미충족 중 결함 판단 건마다 `z_skill_intent_create`로 결함별 신규 intent 생성(FR-7, D-01). 원인 후보: 경로 구분자·포트 cwd 조회(`win32.ts:19`·`:23`, `wsl.ts:27`)·WSL 경로 변환(`wsl-path-bridge.ts:97`)·realpath(`path-candidates.ts:89`).
   - 검증: INT-ID 발급 확인. 롤백: 해당 없음(별도 intent).
6. **matrix 갱신** — `e2e/cross-os-matrix.md` `:18-19` 결과(Q-1 기준 행), 실행 요약 bullet(spec §6 초안 형식), `:25` AC-07 주장 문구 갱신, 결함 INT-ID 링크(FR-6). macOS 행 `:8-17`·열 `:6` 유지. UTF-8 No BOM·LF 유지(NFR-4).
   - 검증: §4 DoD. 롤백: `git checkout -- e2e/cross-os-matrix.md`(출처 plan Step 6 롤백 "결과표 갱신분 되돌림" 준용).

## 3. Intent 태스크 매핑
| intent 태스크 | spec 항목 | plan Step |
| :--- | :--- | :--- |
| `- [ ] T-01 [P2] (착수 시 분해 예정)` | FR-1~FR-7, AC-1~AC-7 | Step 0~6 |
- 인계 지시(intent) 매핑: "INT-20261204-014558 `plan.md` §2 Step 6 절차(symlink realpath X-04, icacls 확인, matrix 갱신) 기준 OS별 실행" → Step 2~4, "`e2e/cross-os-matrix.md:18-19,25` 갱신" → Step 6, "실패 결함별 신규 intent 분리" → Step 5.
- T-01은 착수 시 Step 단위(설정·X-04·Windows·WSL·결함 분리·matrix)로 분해한다.

## 4. 검증 계획 (DoD)
- **명령**
  - `pnpm test:e2e` (Windows: `CSSPICKER_E2E_OS=windows`, WSL: `CSSPICKER_E2E_OS=wsl-hybrid`) — 원시 출력 보존
  - `pnpm lint` (루트 문서 검증 포함)
  - `git diff --name-only` → `e2e/cross-os-matrix.md`(Q-2 (A) 시 `e2e/README.md`)만
  - BOM·CR 검사: 변경 문서 BOM 0, CR 0
- **완료 조건**: AC-1~AC-7 충족, 위 명령 결과 기록, 코드 diff 0건(AGENTS.md §4-7 패키지 테스트 대상 없음). Pass 미달 OS는 Fail/환경 미충족 + 결함 INT-ID로 기록되면 기록 작업으로서 완료(AC-07 통과 주장 여부는 AC-5).
- **정합성 게이트 (§A)**: `게이트: 조건부-실행 / 근거: 저위험 ③ 미충족(FR 7 + AC 7 = 14 > 3), ①·② 충족 예상(변경 파일 1~2개·단일 모듈 e2e/) / 방식: 1-pass`
  - 판정 경로: 1호 ✗(변경 파일이 `docs/intent/` 외 `e2e/`) → 2호 ✗(Tier 2) → 3호 ✗(Tier 3·배포 자산·공개 계약·브레이킹·보안·사용자 요청 해당 없음) → 4호 Tier 2.
  - 리뷰 초점: matrix 기록값 ↔ 원시 출력(Exit·카운트) 대조, X-04 실패 OS의 Pass 위장 여부, 토큰 비노출.

## 5. 리스크 · 파급
- **R-1 (잠재 회귀)**: 경로 구분자·포트 프로세스 cwd 조회·WSL 경로 변환·symlink/junction realpath 차이(출처 `result.md:32`) → Step 5 결함 분리.
- **R-2 (토폴로지 공백)**: WSL 내부 실행은 Windows 데몬 ↔ WSL dev 서버 브리지(`index.ts:34-38`)를 검증하지 못할 수 있음 → Q-4, matrix 비고.
- **R-3 (기준 불일치)**: "4종" vs "Fixture 5종" vs 현행 6종·10 projects → Q-1.
- **R-4 (일정)**: 장비 확보 시점 미정(HITL) → Step 0 차단.
- **R-5 (CRLF 유입)**: Windows 편집 시 → NFR-4·DoD BOM/CR 검사.
- **제약 준수**: 하네스·코드 변경 0건, macOS 재검증 없음(intent `## 제약`·`- 범위 밖·전제:`).
- **결정 파급**: D-01 → 결함은 별도 intent, 본 diff는 문서만. 출처 D-08 하네스 계약 그대로 사용.
- **범위 밖**: 결함 수정, README 보강(Q-2 결정 전), 하이브리드 수동 토폴로지(Q-4 (B) 미채택 시).
- **미확정**: spec §10 Q-1~Q-4 4건.

## 6. 실행 흐름
```mermaid
flowchart TD
  P[Step 0 장비 확보 HITL + Q-1~Q-4 확정] -->|미충족| W[planned 유지]
  P --> A[Step 1 fresh clone 설정 install → e2e:setup → e2e:install → build]
  A --> B[Step 2 X-04 realpath 사전 검증]
  B -->|실패| N[해당 OS 환경 미충족 기록]
  B -->|통과| C[Step 3 Windows: CSSPICKER_E2E_OS=windows pnpm test:e2e + icacls]
  B -->|통과| D[Step 4 WSL: CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e]
  C --> R{전부 Pass?}
  D --> R
  N --> E[Step 5 결함별 신규 intent 분리]
  R -->|Fail| E
  R -->|Pass| F[Step 6 matrix 갱신 + AC-07 주장]
  E --> G[Step 6 matrix 갱신 Fail/환경 미충족 + INT-ID 링크]
  F --> H[pnpm lint · diff · BOM/CR 확인]
  G --> H
  H --> I[조건부-실행 1-pass 정합성 검증]
```
