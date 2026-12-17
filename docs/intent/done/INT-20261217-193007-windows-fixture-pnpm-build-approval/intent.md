---
id: INT-20261217-193007
title: Windows fixture 설치 시 pnpm 버전·빌드 승인 미고정으로 e2e:setup 실패
status: done
priority: P2
created: 2026-12-17
updated: 2026-12-18
updated_at: 2026-12-17T20:24:37+09:00
---

# Intent: Windows fixture 설치 시 pnpm 버전·빌드 승인 미고정으로 e2e:setup 실패

## 문제 (Problem)
- Windows 전역 pnpm 12.5.1 환경에서 `e2e:setup`(fixture 설치)이 `ERR_PNPM_IGNORED_BUILDS`(esbuild@0.28.2, vite-react19-shadcn-tw4)로 exit 1 실패한다. README Setup Order를 그대로 따르면 실패한다.
- 원인: packageManager 필드가 없는 단일 앱 fixture 4종은 전역 pnpm 12.5.1로 설치되고, fixture별 `pnpm-workspace.yaml`에 빌드 승인 설정(onlyBuiltDependencies/allowBuilds)이 없다.
- 영향 사용자: Windows(및 전역 pnpm 버전이 다른 환경)에서 E2E를 준비하는 개발자·CI.

## 제안 결과 (Proposed outcome)
- 전역 pnpm 버전과 무관하게 README Setup Order 그대로 `e2e:setup`이 Windows에서 exit 0으로 완료된다(프로세스 한정 환경변수 우회 불필요).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: E2E 준비 개발자, CI.
- 시스템: `e2e/scripts/install-fixtures.mjs`, `examples/*/package.json`(packageManager), `examples/*/pnpm-workspace.yaml`(빌드 승인), 루트 `package.json`, README Setup Order.

## 제약 (Constraints)
- 기존 WSL/Linux 설치 경로 회귀 금지(대조군 59/59 Pass 유지).
- 신규 도구 도입 금지(사용자 승인 없이). 빌드 승인 대상은 필요한 패키지로 최소화한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: Windows·WSL E2E 크로스 검증(모 intent [INT-20261211-214414](../INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md) T-06)에서 발생한 Windows fixture 설치 실패를 하네스·환경 결함 intent로 분리 등록 (출처: 모 intent T-06·D-01 결함 분리, 대화 요청)
- D-01: 분해 — 결함 3건(A 루트 해석 / B pairing-token ACL 노출 창 / 본 건 C fixture pnpm 설치 실패)을 각각 별도 intent로 분리, 근거: 사용자 지시(①독립 결과·③영향 경계 분리) / 폐기 대안: 단일 "Windows E2E 결함" intent로 묶음
- 참조: `e2e/scripts/install-fixtures.mjs:13-19,28-33` 각 fixture cwd에서 `pnpm.cmd install --ignore-workspace`(shell) 실행
- 참조: 루트 `package.json:6`과 `examples/monorepo-pnpm-app/package.json:5`만 `pnpm@10.26.1` packageManager 지정, 단일 앱 fixture 4종(`examples/*/package.json`)은 미지정
- 참조: `examples/*/pnpm-workspace.yaml`에 onlyBuiltDependencies/allowBuilds 없음
- 범위 밖·전제: 루트 해석(INT-20261217-193005)·pairing-token ACL(INT-20261217-193006)은 범위 밖. 프로세스 한정 `pnpm_config_strict_dep_builds=false`는 실측 우회 수단이며 채택 결정 아님.
- 환경·재현: 실측 2026-12-17, HEAD 71a3a07, Windows 11 Home 10.0.26300 / Node v24.20.0, PowerShell 5.1 via WSL interop, clone `D:\e2e\csp-win`, 대조군 WSL Ubuntu-24.04 59/59 Pass (공통 — INT-20261217-193005)
- 환경·재현(개별): Windows 전역 pnpm 12.5.1 → `ERR_PNPM_IGNORED_BUILDS`(esbuild@0.28.2, vite-react19-shadcn-tw4) exit 1; 프로세스 한정 `pnpm_config_strict_dep_builds=false`로 재시도 시 통과
- 인계 지시: ① 미해결 질문(고정 방식) 확정 → ② `z_skill_intent_to_specplan` → Windows·WSL 양쪽 `e2e:setup` 재실측
- 관련 intent: INT-20261217-193005, INT-20261217-193006, 모 intent INT-20261211-214414

## 미해결 질문 (Open questions)
- [x] 고정 방식: fixture 4종 `package.json`에 `packageManager: pnpm@10.26.1` 추가 vs fixture `pnpm-workspace.yaml`에 빌드 승인(onlyBuiltDependencies/allowBuilds) 명시 vs `install-fixtures.mjs`에서 루트 pnpm 버전 강제(예: corepack) — 어느 것(또는 조합)을 채택할지? → 답변: packageManager + 빌드 승인 조합 — fixture 4종 `package.json`에 `packageManager: pnpm@10.26.1` 추가 및 각 `pnpm-workspace.yaml`에 esbuild 등 빌드 승인 명시(monorepo fixture와 구성 일치, 전역 pnpm 버전 무관) (2026-12-17) → 번복됨(2026-12-17): 단일 앱 4종은 `--ignore-workspace` 설치라 `pnpm-workspace.yaml` 설정을 pnpm이 읽지 않음(pnpm 10.26.1 `getWorkspaceDir`·12.x CHANGELOG 근거) → 빌드 승인은 각 fixture `package.json`의 `pnpm.allowBuilds`(10.26.1·12.x 공통 키)에 `packageManager: pnpm@10.26.1`과 함께 명시, `install-fixtures.mjs`는 무변경 (2026-12-17) → 범위 보강(2026-12-17, spec Q-1): `examples/monorepo-pnpm-app/package.json`에도 `pnpm.allowBuilds: { "esbuild": true }` 추가(단일 앱 4종과 동일 위치·방식); 승인 대상은 install script 실측 후 필요한 패키지만(spec Q-2) (2026-12-17)
- [x] README Setup Order에 Windows 전역 pnpm 버전 주의사항을 함께 기재할지? → 답변: 간단히 기재 — `e2e/README.md` Setup Order에 전역 pnpm 버전과 무관하게 packageManager 선언(10.26.1)이 쓰인다는 점과 전환 실패 시 확인 방법을 1~2줄 기재(Fixture 개수 등 기존 README 불일치 정리는 범위 밖) (2026-12-17)

## 작업 (Tasks)
- [x] T-01 [P2] install script 실측·fixture별 빌드 승인 목록 확정 (plan Step 1)
- [x] T-02 [P2] fixture 4종 `packageManager: pnpm@10.26.1` + fixture 5종(monorepo 포함) `pnpm.allowBuilds` 추가 (plan Step 2) (depends: T-01)
- [x] T-03 [P2] `e2e/README.md` 초기 설정 절 1~2줄 추가 (plan Step 3)
- [x] T-04 [P2] WSL 재설치·lock diff·보존 clone 회귀 확인 (plan Step 4~5) (depends: T-02)
- [x] T-05 [P2] Windows `e2e:setup` 재실측 + fixture별 `pnpm -v` 기록 (plan Step 6) (depends: T-02)
- [x] T-06 [P2] lint·인코딩·변경 파일 범위 정적 검증 (plan Step 7) (depends: T-02, T-03)

## 결과
- 완료일: 2026-12-18 — fixture 4종 `packageManager: pnpm@10.26.1` + esbuild 사용 fixture 3종 `pnpm.allowBuilds {esbuild:true}`·`e2e/README.md` 안내 2줄로 전역 pnpm 12.5.1 Windows에서도 `e2e:setup` EXIT=0(WSL 회귀 없음, lock diff 0).
- 정합성 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`(비차단 NOTE 2건, 사용자 결정으로 생략).
- 상세: [result.md](result.md)
