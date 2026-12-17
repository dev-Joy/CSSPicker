---
id: INT-20261217-193006
title: Windows에서 pairing-token ACL 적용 전 상속 ACE 노출 창 제거
status: done
priority: P1
created: 2026-12-17
updated: 2026-12-18
updated_at: 2026-12-17T19:56:00+09:00
---

# Intent: Windows에서 pairing-token ACL 적용 전 상속 ACE 노출 창 제거

## 문제 (Problem)
- Windows에서 데몬 기동 직후(~400ms) pairing-token 파일이 소유자 전용 ACL이 아닌 상속 ACE 3개(`NT AUTHORITY\SYSTEM:(I)(F)`, `BUILTIN\Administrators:(I)(F)`, `<HOST>\<USER>:(I)(F)`) 상태로 존재한다. 같은 시점 runtime.json은 이미 `<HOST>\<USER>:(F)` 단독이며, +2s 후에는 둘 다 사용자 F 단독이 된다.
- 데몬이 이미 리슨 중인데 토큰이 상속 ACL 상태인 시간 창이 존재한다. `.csspicker` 디렉터리 자체는 ACL 미적용(상속 `(OI)(CI)`)이다.
- 관측 환경에서는 타 일반 사용자 노출은 미확인이며, 상위 디렉터리 상속 범위가 넓은 환경에서만 영향이 있다. AGENTS.md §4-6 보안 불변 규칙(페어링 토큰 보호·runtime 파일 0600) 관련.
- 영향 사용자: Windows에서 데몬을 실행하는 개발자(공유 PC·넓은 상속 ACL 환경).

## 제안 결과 (Proposed outcome)
- Windows에서 pairing-token이 디스크에 나타나는 시점부터(또는 데몬이 리슨을 시작하기 전에) 소유자 전용 ACL 상태가 되어, 기동 직후 icacls 관측 시에도 상속 ACE가 보이지 않는다.
- runtime.json·pairing-token 모두 기동 직후부터 `<USER>:(F)` 단독임을 테스트·실측으로 확인할 수 있다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Windows 데몬 사용자.
- 시스템: `packages/daemon` 서버 기동 순서(`server.ts`), 토큰 생성(`token.ts`), 원자적 파일 쓰기(`runtime-file.ts`), Windows ACL 적용(`file-permissions.ts`).

## 제약 (Constraints)
- AGENTS.md §4-6: 페어링 토큰을 로그·stdout·커밋에 남기지 않음, `~/.csspicker/runtime.json` 권한 0600, 데몬 `127.0.0.1` 전용 바인딩 유지.
- POSIX(Linux/WSL/macOS) 기존 동작(writeFile mode 0600→chmod→rename) 회귀 금지.
- 기록 시 사용자명·호스트명은 `<HOST>\<USER>`로 마스킹한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: Windows·WSL E2E 크로스 검증(모 intent [INT-20261211-214414](../INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md) T-06)에서 관측된 pairing-token ACL 노출 창을 보안 결함 intent로 분리 등록 (출처: 모 intent T-06·D-01 결함 분리, 대화 요청)
- D-01: 분해 — 결함 3건(A 루트 해석 / 본 건 B pairing-token ACL 노출 창 / C fixture pnpm 설치 실패)을 각각 별도 intent로 분리, 근거: 사용자 지시(①독립 결과·③영향 경계 분리) / 폐기 대안: 단일 "Windows E2E 결함" intent로 묶음
- 참조: `server.ts:233` 토큰 생성 호출 → `token.ts:46-47` → `runtime-file.ts:41-53`(writeFile mode 0600 → chmod → rename; Windows는 chmod가 ACL을 변경하지 않음)
- 참조: `server.ts:416` listen → `:420` runtime.json 쓰기 → `server.ts:428-436` [runtime.json, pairing-token] 순 `applyOwnerOnlyAcl` 적용
- 참조: `file-permissions.ts:22-24,34-53` `applyOwnerOnlyAcl` = execFileSync `icacls /inheritance:r /grant:r USER:F`
- 범위 밖·전제: 루트 해석(INT-20261217-193005)·fixture 설치(INT-20261217-193007)는 범위 밖. `.csspicker` 디렉터리 ACL 적용 여부는 미해결 질문으로 남긴다. 관측 환경에서 타 일반 사용자 노출은 미확인.
- 환경·재현: 실측 2026-12-17, HEAD 71a3a07, Windows 11 Home 10.0.26300 / Node v24.20.0, PowerShell 5.1 via WSL interop, clone `D:\e2e\csp-win`, 대조군 WSL Ubuntu-24.04 59/59 Pass (공통 — INT-20261217-193005)
- 환경·재현(개별): 데몬 기동 직후(~400ms) icacls로 pairing-token 상속 ACE 3개, runtime.json `<HOST>\<USER>:(F)` 단독; +2s 후 둘 다 사용자 F 단독; `.csspicker` 디렉터리는 상속 `(OI)(CI)`
- 인계 지시: ① 미해결 질문 확정 → ② `z_skill_intent_to_specplan` → 구현 시 토큰 쓰기 직후(listen 이전) ACL 적용 또는 디렉터리 ACL 선적용 방안 비교
- 관련 intent: INT-20261217-193005, INT-20261217-193007, 모 intent INT-20261211-214414

## 미해결 질문 (Open questions)
- [x] 수정 방식: 토큰·runtime 파일 쓰기 직후(listen 이전) 즉시 ACL 적용 vs `.csspicker` 디렉터리에 소유자 전용 ACL 선적용(상속 차단) vs 임시 파일에 ACL 적용 후 rename — 어느 것을 채택할지? → 답변: 임시 파일에 ACL 적용 후 rename — runtime-file 원자적 쓰기에서 rename 전 소유자 전용 ACL을 적용해 최종 경로에 상속 ACE 파일이 나타나지 않게 함(노출 창 0) (2026-12-17)
- [x] `.csspicker` 디렉터리 자체에도 소유자 전용 ACL을 적용할지(현재 상속 `(OI)(CI)`)? → 답변: 적용 — 디렉터리 생성·데몬 기동 시 소유자 전용 ACL을 적용해 임시 파일 단계까지 이중 방어(디렉터리 내 다른 파일 영향 확인 포함) (2026-12-17)
- [x] 상속 범위가 넓은 환경(타 일반 사용자 읽기 허용)에서의 실제 노출 재현이 필요한지, 현재 관측(SYSTEM·Administrators·사용자)만으로 결함 확정할지? → 답변: 현 관측·코드 순서로 결함 확정(재현 생략) — 대신 AC에 rename 후 최종 파일 상속 ACE 0건을 확인하는 Windows 테스트와 icacls 재측정을 포함 (2026-12-17)

## 작업 (Tasks)
- [x] T-01 [P1] 디렉터리 소유자 전용 ACL 함수(`file-permissions.ts`)·단위 테스트 추가 (plan Step 1) (2026-12-18)
- [x] T-02 [P1] `writePrivateFileAtomic` 임시 파일 ACL 적용 후 rename·단위 테스트 (plan Step 2) (depends: T-01) (2026-12-18)
- [x] T-03 [P1] `server.ts` 기동 시 listen 이전 디렉터리 ACL·pairing-token 재사용 경로 ACL 적용 (plan Step 3) (depends: T-01, T-02) (2026-12-18)
- [x] T-04 [P2] mode 단정 3곳 win32 가드·win32 조건부 실기 icacls 테스트 신설 (plan Step 4) (depends: T-02) (2026-12-18)
- [x] T-05 [P1] 정적·전체 검증 및 Windows 실기 icacls 재측정·기록 (plan Step 5~6) (depends: T-03, T-04) (2026-12-18)

## 결과
- 완료일: 2026-12-18 — `.csspicker` 디렉터리 소유자 전용 ACL(listen 이전)·`writePrivateFileAtomic` rename 전 tmp ACL·pairing-token 재사용 경로 ACL로 Windows 기동 직후(T0 422ms)부터 pairing-token·runtime.json `<HOST>\<USER>:(F)` 단독, `(I)` 0건(AC-1~AC-9 Pass, POSIX 회귀 없음).
- 정합성 게이트 `필수(하드)`(④ 보안) 2-pass `PASS_WITH_NOTES`(비차단 NOTE 6건), 수정 루프 0회.
- 상세: [result.md](result.md)
