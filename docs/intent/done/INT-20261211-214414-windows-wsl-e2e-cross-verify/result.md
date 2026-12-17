# Result: Windows·WSL 실환경 Playwright E2E 크로스 검증
- Intent: [INT-20261211-214414](intent.md) | 완료일: 2026-12-17 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- Windows 네이티브(`CSSPICKER_E2E_OS=windows`)·WSL(`CSSPICKER_E2E_OS=wsl-hybrid`) 실환경에서 `pnpm test:e2e`를 각 2회 실행하고 결과를 `e2e/cross-os-matrix.md`에 project 단위(Q-1 (A), 10 projects)로 기록했다(검증 실행·기록 완료, 하네스·패키지 코드 diff 0건).
- AC-07은 **미주장**: windows Fail(44 passed + 15 failed, → INT-20261217-193005), wsl-hybrid Pass(59/59), macos Pass.
- 발견 결함 3건은 D-01에 따라 결함별 신규 intent INT-20261217-193005·INT-20261217-193006·INT-20261217-193007(planned)로 분리했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `e2e/cross-os-matrix.md` | 수정 | windows·wsl-hybrid 각 10 project 행 결과, 실행 요약(일시·HEAD·passed/failed·Exit·소요 시간·X-04·icacls), AC-07 미주장 문구, 범례 갱신 |
| `docs/intent/done/INT-20261211-214414-windows-wsl-e2e-cross-verify/**` | 이동/수정/신규 | `intent.md`(태스크 결과·`## 결과`·`status: done`)·`spec.md`·`plan.md` 이동, `result.md` 신규 (`planned/` → `active/` → `done/`) |
| `docs/intent/planned/INT-20261217-193005-win32-native-port-root-unresolved/intent.md` | 신규 | Windows 네이티브 데몬 포트→프로젝트 루트 해석 실패(`rootResolutionSource=unresolved`) 결함 intent |
| `docs/intent/planned/INT-20261217-193006-windows-pairing-token-acl-window/intent.md` | 신규 | pairing-token ACL 적용 전 상속 ACE 노출 창(보안) 결함 intent |
| `docs/intent/planned/INT-20261217-193007-windows-fixture-pnpm-build-approval/intent.md` | 신규 | fixture 설치 시 pnpm 버전·빌드 승인 미고정으로 `e2e:setup` 실패 결함 intent |
| `docs/intent/INDEX.md` | 수정 | 폴더 스캔 기준 재작성 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 2 산정·§2 Step 1~6·§4 게이트 근거 |
| 정적 분석·린트 | 조건부 Pass | `zAgent-code-tester`: 인코딩·민감정보·코드 diff 0·표 구조·링크·json 대조 Pass. `pnpm lint` Exit 1은 HEAD 기존 위반 4건 + 동시 세션 2건(이 작업 비귀속); 이 작업 기인 `[no-line-ref]` 2건은 수정 루프 1회로 0건 |
| 단위·통합 테스트 | 미수행(사유: 코드 diff 0건 — 검증 실행·기록 intent) | 본 intent의 검증 대상인 E2E 실행 결과는 아래 행 참조 |
| 브라우저 검증(ego→Aside→Playwright) | Windows Fail / WSL Pass | **Windows 네이티브**(2026-12-17, HEAD `71a3a07`, Windows 11 Home 10.0.26300, Node v24.20.0, 저장소 pnpm 10.26.1/전역 12.5.1, PowerShell 5.1 via WSL interop, clone `D:\e2e\csp-win`): 44 passed + 15 failed ×2회(Exit 1, 8m13s/8m14s), 단독 재실행 15건 전부 실패(결정적), flaky 0, 테스트 타임아웃 0. Pass: isolation·path-normalization·mui; Fail 7 project → INT-20261217-193005(win32 CommandLine 기반 루트 도출이 상대경로 기동 fixture에서 null → `rootResolutionSource=unresolved`). X-04 Pass(Junction). **WSL**(Ubuntu-24.04 별도 배포판, Node v24.22.2, pnpm 10.26.1, clone `~/e2e/csp-wsl`): 59/59 ×2회 Exit 0, 204s/205s, X-04 Pass(symlink) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 대상 아님) · 인코딩 Pass | `zAgent-code-tester` 인코딩 검사 Pass(UTF-8 No BOM·LF) |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 ①(변경 파일 8 > 3)·③(FR 7 + AC 7 = 14 > 3) 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | NOTE 6건 비차단: lint 기존 위반, 스코프(intent 수명주기 산출물), INT-20261217-193005 라인 드리프트 위험(동시 세션 resolver 수정), 원인 서술 수위, 실제 셸 표기, 범례 표기 |

## 잔여 리스크 및 후속
- 후속 intent 후보: INT-20261217-193005·INT-20261217-193006·INT-20261217-193007 → `z_skill_grill_me` → `z_skill_intent_to_specplan`; 수정 후 보존된 clone(`D:\e2e\csp-win`, Ubuntu-24.04 `~/e2e/csp-wsl`)으로 재검증해 `e2e/cross-os-matrix.md` 갱신.
- 알려진 제약: Windows 네이티브 사용자 환경 결함(INT-20261217-193005) 미해결; Q-4 (A) 하이브리드 토폴로지 미검증(INT-20261217-182318 관련); pairing-token ACL 노출 창(E-7 수동 기동 `icacls`: ~400ms 시점 상속 ACE 3개, +2s 후 현재 사용자 F 단독 → INT-20261217-193006); `e2e:setup` 1차 `ERR_PNPM_IGNORED_BUILDS`(전역 pnpm 12.5.1) → 프로세스 한정 재시도 통과(→ INT-20261217-193007). 편차(사용자 승인·지시): Windows는 WSL interop 경유 실행, WSL은 기본 Ubuntu 20.04가 Playwright 1.65.2 chromium 미지원이라 Ubuntu-24.04 사용, 메모리 확보를 위해 opencode·agy 종료. 원시 증거는 세션 scratchpad(휘발)에 있었으며 수치는 `e2e/cross-os-matrix.md`에 기록됨. / 롤백: `git checkout -- e2e/cross-os-matrix.md` 및 intent 문서 이동 원복(`git mv`)

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/` 부재(미기록 사유: 활성 조건 미충족) · 커밋/PR: - (미확정)
- 출처: INT-20261204-014558(done) T-07 분리 · `IDEA-20261211-213806`
