# Result: Windows 네이티브 데몬 포트→프로젝트 루트 해석 실패(rootResolutionSource=unresolved)
- Intent: [INT-20261217-193005](intent.md) | 완료일: 2026-12-18 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 분기 B+C(D-05 분기 B 판정, D-03 A2 하네스+제품 보강, D-04 B2 원인 ③④ 후속 분리): vite/next fixture 인자를 fixture cwd 기반 절대경로로 보정(원인 ①), E2E 데몬 하네스 win32 `PSModuleAnalysisCachePath` 주입 + `win32.ts` PowerShell 1회 파이프라인(`listenerProcessScript`) + win32 native 전용 `WIN32_QUERY_TIMEOUT_MS = 5_000`(원인 ②).
- Windows 네이티브 E2E HEAD e875c38 44 passed/16 failed(결정적) → 58 passed/2 failed(60, 잔여 2건은 원인 ③④ 후속 intent 소관·`--last-failed` 동일 결정적), WSL Ubuntu-24.04 60/60 유지. AC-01~AC-04·AC-06~AC-10 Pass, AC-05 비해당.
- 파이프라인: 설계(실측·판정) → 사용자 결정 2건 → intent 갱신·spec/plan 재작성(G3(b) 승인) → 구현 → 테스트 → 수정 루프 1회(domirror-gaps 테스트 escape 결함) → 재테스트 → 결과표 기입 → 정합성. 수정 루프 1/3. 공개 계약(shared `OS_QUERY_TIMEOUT_MS`·CwdQuery·source) 무변경.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `e2e/fixtures/fixture-registry.ts` | 수정 | vite/next 인자를 fixture cwd 기반 절대경로로 변경(cwd 상수 5개), `FixtureEntry.args` 형태 무변경 |
| `e2e/fixtures/daemon.ts` | 수정 | win32 && `LOCALAPPDATA` 시 데몬 env에 `PSModuleAnalysisCachePath` 주입 |
| `packages/daemon/src/root/os-adapters/win32.ts` | 수정 | `listenerProcessScript` PowerShell 1회 파이프라인, `WIN32_QUERY_TIMEOUT_MS = 5_000`, ProcessId `isValidPid` 검증, 기존 `listeningPidScript`/`processInfoScript` 제거 |
| `packages/daemon/src/root/os-adapters/index.ts` | 수정 | win32 native에만 5s 적용, bridge·WSL interop 2s 유지 |
| `packages/daemon/src/root/os-adapters/win32.test.ts` | 수정 | 1회 파이프라인·타임아웃·PID 검증 케이스 |
| `packages/daemon/src/root/os-adapters/index.test.ts` | 수정 | timeouts `[5000,2000,2000,2000]`, Q-2(B) bridge 폴백→null |
| `packages/daemon/src/root/os-adapters/wsl.test.ts` | 수정 | FR-06 단일 JSON에 따른 mock 갱신, 단정 무변경(spec 목록 밖 이탈, 정당 판정) |
| `e2e/tests/core/domirror-gaps.spec.ts` | 수정 | `:416-428` Windows 백슬래시 JSON escape 대조값 보정(spec 목록 밖 이탈, AC-06 충족용, `not.toContain` 거짓 통과 해소) |
| `e2e/cross-os-matrix.md` | 수정 | windows 행·실행 기록 갱신, AC-07 미주장 유지 + 후속 ID 기재 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 설계·실측 판정(D-05 분기 B; HEAD e875c38 Windows 44/16 결정적, 실사용 `pnpm dev`·`npm run dev`·`npx vite`·`next dev` 리스닝 CommandLine 절대경로 → derive 성공; 원인 ①~④ 분류), plan.md §1 |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: typecheck·typecheck:e2e·lint:invariants·`pnpm lint` exit 0(verify-docs r1~r5 0) |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: WSL daemon test 703 passed/2 skipped; Windows os-adapters vitest 46 passed; Windows dist `queryWin32Listener` 실호출 2348ms(5s 근거) |
| 브라우저 검증(ego→Aside→Playwright) | Pass(범위 내) | `zAgent-code-tester`: Windows(`D:\e2e\csp-win`, e875c38+patch, 패치 적용→원복) Playwright 58 passed/2 failed(60) 6.3m — shadcn 26/26, ui-shadcn 14/15, path-normalization 4/4, next-turbopack 3/3, next-webpack 3/3, tanstack-start 3/3, mui 2/2, monorepo 2/2, isolation 1/1, single-html 0/1; 잔여 Fail `e2e/tests/ui/project-root-candidates.spec.ts:24`(→ INT-20261218-030506), `e2e/tests/single-html/document-target.spec.ts:15`(→ INT-20261218-030507), `--last-failed` 동일. WSL Ubuntu-24.04 60/60 3.6m |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 배포 자산 경로 변경 없음) | 해당 없음 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 ①(파일 9개·e2e·packages 2개 모듈)·③(FR 9·AC 10) 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A-4) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES (31/31) | NOTE(비차단) N-1 spec E-04 "배열→null" 문구와 `parseProcessInfo` 배열 첫 요소 사용(기존 동작, 스크립트가 단일 객체만 출력해 실경로 무영향); N-2 오케스트레이터 위임 문구 파일 수 표기 오기(실제 9); N-3 matrix 환경 값(Win11 10.0.26300·Node v24.20.0·pnpm 10.26.1)은 E2E 로그 외 이전 실측 출처 |

## 잔여 리스크 및 후속
- 후속 intent 후보: INT-20261218-030506(원인 ④ 선택자 Windows 경로 무이스케이프), INT-20261218-030507(원인 ③ single-html 정적 서버 루트 해석 불가), IDEA-20261218-030506(npx 캐시 정적 서버 루트 오도출, 미실측).
- 알려진 제약: null 캐시 TTL 10s(INT-20261217-182318 소관) 무수정, AC-07 미주장 유지 / 롤백: 변경 9파일 `git checkout`(커밋 전) 또는 해당 커밋 revert.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재 프로젝트) · 커밋/PR: - (미확정)
