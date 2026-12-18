# Plan: Windows 네이티브 single-html 정적 서버(node_modules 없음) 프로젝트 루트 해석 불가 처리
- Intent: [INT-20261218-030507](intent.md) | Tier: 2 | 작성일: 2026-12-18
- Intent updated_at: 2026-12-18T16:05:33+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 2 (Standard)**: 변경 파일 3개(`e2e/tests/single-html/document-target.spec.ts`, `e2e/cross-os-matrix.md`, `e2e/README.md`), e2e 단일 모듈, 제품 코드(`packages/**`)·공유 계약 무변경. 코드 변경은 테스트 1건 조건 skip으로 국소적이나, 결과 판정에 Windows 네이티브 실측·WSL 회귀가 필요하므로 Tier 1 Fast-path 대상 아님.
- **규칙 4 비해당**: 아키텍처 개편·파괴적 변경·공용 모듈 계약/DB 스키마 변경 없음. 신규 의존성·도구 없음.
- **배포·계약 자산 경로**: 비해당(`scripts/`·`config/`·`src/prompts|roles|skills|mcp/`·루트 래퍼 수정 없음). 하드 게이트 후보 아님.
- **상향 조건**: Windows 실측에서 skip 외 원인(제품 결함)이 드러나 `packages/**` 변경이 필요하면 중단 → 사용자 보고·방침 재확인(본 intent 확정 방침 (b) 범위 이탈).

## 2. 실행 순서 (Steps)
> 원 요구: 모 intent INT-20261217-193005 잔여 원인 ③을 (b) Windows 제약 문서화 + E2E win32 조건부 처리로 해소(spec §1).

| Step | 작업 | 대상 | 검증 | 롤백 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `document-target.spec.ts` `:3` 인근에 `import { isWindows } from '../../support/paths'` 추가, `:15` 테스트 본문 첫 줄에 `test.skip(isWindows(), '<원인 + INT-20261218-030507 + 수동 바인딩 우회>')` 추가(spec §6 형식) | `e2e/tests/single-html/document-target.spec.ts` | `pnpm typecheck:e2e` Exit 0 | `git checkout -- <파일>` |
| 2 | `e2e/README.md` `:121` 절 형식으로 `### 알려진 제약 — Windows 네이티브 …` 항목 추가(원인 1줄 + 우회 3종: UI 후보 고정 / `POST /project-roots/bind` / CLI `csspicker <path>` 자동 고정 + E2E skip 사실) | `e2e/README.md` | `pnpm lint` Exit 0 | `git checkout -- <파일>` |
| 3 | Windows clone `D:\e2e\csp-win`(=`/mnt/d/e2e/csp-win`) HEAD 갱신 → Step 1 패치 적용 → `CSSPICKER_E2E_OS=windows pnpm test:e2e --project=single-html` → 전체 `CSSPICKER_E2E_OS=windows pnpm test:e2e` 실측(passed/skipped/failed·Exit·소요 기록) → 패치 원복 | Windows 네이티브(Win11 10.0.26300, Node v24.20.0, pnpm 10.26.1) | single-html skipped 1·failed 0; 전체 Fail은 030506 소관 건만 | clone `git checkout -- .` 원복 확인 |
| 4 | WSL Ubuntu-24.04 `/home/e2e/e2e/csp-wsl`(user e2e) HEAD 갱신·패치 적용 → `pnpm test:e2e` 회귀 → 원복 | WSL | 60 passed, single-html 1 passed(skipped 0), Exit 0 | clone 원복 |
| 5 | `e2e/cross-os-matrix.md` 갱신: `:4` 범례 `Skip(제약 → INT-…)` 정의, `:27` windows single-html 행 → `Skip(제약 → INT-20261218-030507)`, windows 실행 기록에 Step 3 실측 수치 추가, `:57` AC-07 문구(single-html 문서화된 제약 반영, 전 project Pass 주장은 030506 완료 시에만) | `e2e/cross-os-matrix.md` | 수치가 Step 3·4 원시 출력과 일치 | `git checkout -- <파일>` |
| 6 | 최종 정적 검증 + diff 범위 확인 | 저장소 | `pnpm typecheck:e2e`·`pnpm lint` Exit 0, `git diff --stat` 변경 3파일·`packages/**`·루트 `README.md` 0건 | — |

## 3. Intent 태스크 매핑
| Intent 태스크 | Step | 비고 |
| :--- | :--- | :--- |
| T-01 [P2] Windows 네이티브 single-html 실패 원인 재확인(힌트 유무·reason) | 3(실측 시 skip 외 Fail 부재 확인) | 모 intent 실패 기록(`single-html/document-target.spec.ts:36`)·spec §3 resolver 흐름으로 원인 확정, 실측으로 재확인 |
| T-02 [P2] 처리 방침 확정 후 구현 또는 조건부 처리 | 1·2·5 | 방침 (b) 확정(2026-12-18) |
| T-03 [P2] Windows 네이티브·WSL 60/60 검증 | 3·4·6 | — |

## 4. 검증 계획 (DoD)
- **정적**: `pnpm typecheck:e2e`, `pnpm lint`(oxlint + lint:invariants + `node scripts/verify-docs.mjs`) Exit 0 (AC-5).
- **Windows 네이티브**: `CSSPICKER_E2E_OS=windows pnpm test:e2e --project=single-html` → skipped 1·failed 0 (AC-1); 전체 `CSSPICKER_E2E_OS=windows pnpm test:e2e` → single-html Fail 0 (AC-2).
- **WSL 회귀**: `pnpm test:e2e` 60/60 passed, single-html 1 passed (AC-3).
- **diff 확인**: skip 조건 `isWindows()`·사유에 `INT-20261218-030507` (AC-4); 결과표·README 갱신 (AC-6); `git diff --stat` 제품 코드·루트 README 0건 (AC-7).
- **게이트**: `게이트: 조건부-실행 / 근거: ③ 미충족(FR 4건·AC 7건 = 11건 > 3; ① 파일 3개·단일 모듈 e2e 충족, ② tester Pass 전제) / 방식: 1-pass`

## 5. 리스크 · 파급
- **R-1 첫 skip 선례**: 사유 문자열 intent ID 필수 + 결과표 범례 "Pass 미주장"으로 남용 억제(spec §9 R-1).
- **R-2 제품 한계 은폐**: README 알려진 제약·수동 바인딩 안내로 노출(spec §9 R-2). 루트 README 보강은 후속 F-01.
- **R-3 verify-docs 교차 영향**: 030506 동시 작성 문서가 `pnpm lint` 결과에 영향 가능 — 본 변경 원인과 분리 보고.
- **R-4 clone 원복 누락**: Step 3·4 원복 확인 필수.
- **결정 근거**: (a) 제품 보강은 INT-20261217-182318 가드·npx 캐시 오도출(IDEA-20261218-030506) 위험으로 기각, (c) 수동 바인딩 검증만은 E2E Fail 잔류로 기각, 부분 skip·`CSSPICKER_E2E_OS` 라벨 기준 기각(spec §6·§9).
- **범위 밖**: 원인 ①②(193005)·④(030506), 루트 `README.md`(사용자 미커밋 편집 중), `packages/**`.
- **파급**: macOS·WSL·Linux 동작 무변경. Windows E2E 집계에 skipped 1 신규 표기.

## 6. 실행 흐름
```mermaid
flowchart TD
  A[Step 1: spec 파일 isWindows skip 추가] --> B[Step 2: e2e README 알려진 제약 추가]
  B --> C[Step 3: Windows clone 실측 single-html·전체]
  C --> D{single-html skipped 1, failed 0?}
  D -- 아니오 --> X[중단: 원인 재조사·방침 재확인 보고]
  D -- 예 --> E[Step 4: WSL 회귀 60/60]
  E --> F{60 passed?}
  F -- 아니오 --> X
  F -- 예 --> G[Step 5: cross-os-matrix 범례·행·기록·AC-07 갱신]
  G --> H[Step 6: typecheck:e2e·lint·diff 범위 확인]
  H --> I[§A 조건부-실행 1-pass 정합성 검증]
```
