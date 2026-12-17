---
id: INT-20261211-214414
title: Windows·WSL 실환경 Playwright E2E 크로스 검증
status: done
priority: P2
created: 2026-12-11
updated: 2026-12-17
updated_at: 2026-12-11T21:44:14+09:00
---

# Intent: Windows·WSL 실환경 Playwright E2E 크로스 검증

## 문제 (Problem)
- Windows 네이티브·WSL 환경에서 경로 구분자·포트 cwd 조회·WSL 경로 변환·junction/symlink realpath가 미검증 상태다(macOS만 Pass).
- 이 때문에 AC-07 통과를 주장할 수 없고, Windows·WSL 사용자 환경의 경로 정규화 결함이 잠재해 있을 수 있다.

## 제안 결과 (Proposed outcome)
- 장비 확보 시 `pnpm e2e:setup && pnpm test:e2e`를 `CSSPICKER_E2E_OS=windows` / `CSSPICKER_E2E_OS=wsl-hybrid`로 실행하고 결과를 `e2e/cross-os-matrix.md`에 반영한다.
- 실패 시 결함별로 별도 수정 intent를 분리한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Windows 네이티브·WSL(wsl-hybrid) 환경에서 CSSPicker를 사용하는 개발자.
- 시스템: `e2e/`(matrix·`support/paths.ts`), daemon 경로 정규화 계층(path-candidates, root/os-adapters).

## 제약 (Constraints)
- Windows 장비·WSL 환경 가용 필요(HITL, 현재 macOS 단독). 장비 확보 시점은 미정이다.
- 하네스 코드 변경이 목적이 아니다(검증 실행·기록 중심).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: Windows(네이티브)·WSL(wsl-hybrid) 실환경 Playwright E2E 크로스 검증(`pnpm test:e2e`) — 장비 가용 시 실행, macOS는 Pass — 출처: INT-20261204-014558 T-07 분리(2026-12-11) (출처: IDEA-20261211-213806)
- D-01: INBOX 승격 1건 = 1 intent로 생성하고, 발견 결함 수정은 본 intent에 포함하지 않고 결함별 별도 intent로 분리한다 — 근거: 원 요구가 검증 실행·기록 중심이며 결함 수정은 범위 밖으로 지정됨 / 폐기 대안: 검증과 결함 수정을 한 intent에서 수행.
- 참조: `package.json:20-24` (test:e2e:core, test:e2e, e2e:install, e2e:setup)
- 참조: `e2e/cross-os-matrix.md:18-19` windows·wsl-hybrid "Not run — hardware unavailable", :25 AC-07 미주장
- 참조: `e2e/support/paths.ts`, `e2e/tests/core/path-normalization.spec.ts`, `e2e/README.md` (CSSPICKER_E2E_OS)
- 참조: `docs/intent/done/INT-20261204-014558-fixture-e2e-and-csspicker-skill/intent.md §작업 T-07` T-07 분리, :50 D-08 하네스 계약
- 참조: 같은 폴더 `plan.md` §2 Step 6 절차(symlink realpath X-04, icacls 확인, matrix 갱신); `result.md:7,31-32` 잔여 리스크
- 범위 밖·전제: macOS는 이미 Pass; 발견 결함 수정은 별도 intent. 하네스 코드 변경은 목적이 아니다.
- 환경·재현: Windows 네이티브 `CSSPICKER_E2E_OS=windows`, WSL `CSSPICKER_E2E_OS=wsl-hybrid`에서 `pnpm e2e:setup && pnpm test:e2e` 실행(현재 장비 미가용, macOS 단독).
- 인계 지시: 장비 확보 후 `z_skill_intent_to_specplan`으로 spec/plan을 작성하고, INT-20261204-014558 `plan.md` §2 Step 6 절차(symlink realpath X-04, icacls 확인, matrix 갱신)를 기준으로 OS별 실행 → `e2e/cross-os-matrix.md:18-19,25` 갱신 → 실패 결함별 신규 intent 분리 순으로 진행한다.
- 관련: INT-20261204-014558 (출처 intent)

## 미해결 질문 (Open questions)
- 없음 (장비 확보 시점은 `## 제약`에 기록)

## 작업 (Tasks)
- [-] T-01 [P2] (착수 시 분해 예정) — 착수 시 plan §2 Step 1~6 기준 T-02~T-07로 분해(2026-12-17)
- [x] T-02 [P2] 초기 설정(OS별) — fresh clone `pnpm install` → `pnpm e2e:setup` → `pnpm e2e:install` → `pnpm build`, OS·Node·pnpm·HEAD·WSL distro 기록 (plan Step 1, FR-1) — 결과: Windows(`D:\e2e\csp-win`, `e2e:setup` 1차 `ERR_PNPM_IGNORED_BUILDS`→프로세스 한정 재시도 통과, →INT-20261217-193007)·WSL(Ubuntu-24.04 별도 배포판, `~/e2e/csp-wsl`) 완료 (2026-12-17)
- [x] T-03 [P2] X-04 사전 검증 — 각 OS `examples/monorepo-pnpm-app` 워크스페이스 링크 realpath 해석 확인, 실패 시 해당 OS `환경 미충족(X-04)` 확정 (plan Step 2, FR-4) (depends: T-02) — 결과: Windows Pass(Junction)·WSL Pass(symlink) (2026-12-17)
- [x] T-04 [P2] Windows 네이티브 실행 — `CSSPICKER_E2E_OS=windows pnpm test:e2e` 원시 출력 보존·flaky 단독 재실행·`icacls` 권한 확인 (plan Step 3, FR-2·FR-5) (depends: T-03) — 결과: Fail — 44 passed + 15 failed ×2회, 단독 재실행 15건 실패(→INT-20261217-193005); `icacls` 최종 단독 F이나 ~400ms 시점 상속 ACE 3(→INT-20261217-193006) (2026-12-17)
- [x] T-05 [P2] WSL 실행 — WSL 셸 `CSSPICKER_E2E_OS=wsl-hybrid pnpm test:e2e`, 하이브리드 토폴로지 미검증 비고(Q-4 (A)) (plan Step 4, FR-3) (depends: T-03) — 결과: Pass — 59/59 ×2회 (2026-12-17)
- [x] T-06 [P2] 결함 분리 — Fail·환경 미충족 중 결함 건마다 `z_skill_intent_create`로 결함별 신규 intent 생성 (plan Step 5, FR-7, D-01) (depends: T-04, T-05) — 결과: INT-20261217-193005·INT-20261217-193006·INT-20261217-193007 생성 (2026-12-17)
- [x] T-07 [P2] matrix 갱신 — `e2e/cross-os-matrix.md` `:18-19` 결과(Q-1 (A) project 단위)·실행 요약·`:25` AC-07 문구·결함 INT-ID 링크 (plan Step 6, FR-6) (depends: T-04, T-05, T-06) — 결과: `e2e/cross-os-matrix.md` 갱신 완료 (2026-12-17)

## 결과
- 완료일: 2026-12-17 — Windows 네이티브·WSL 실환경 `pnpm test:e2e` 검증 실행·`e2e/cross-os-matrix.md` 기록 완료; AC-07 미주장(windows Fail → INT-20261217-193005, wsl-hybrid·macos Pass).
- 발견 결함은 D-01에 따라 INT-20261217-193005·INT-20261217-193006·INT-20261217-193007(planned)로 분리, 정합성 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`(NOTE 6건 비차단).
- 상세: [result.md](result.md)
