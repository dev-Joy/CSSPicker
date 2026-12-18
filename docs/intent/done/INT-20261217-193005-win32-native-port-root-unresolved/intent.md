---
id: INT-20261217-193005
title: Windows 네이티브 데몬 포트→프로젝트 루트 해석 실패(rootResolutionSource=unresolved)
status: done
priority: P1
created: 2026-12-17
updated: 2026-12-18
updated_at: 2026-12-18T03:05:06+09:00
---

# Intent: Windows 네이티브 데몬 포트→프로젝트 루트 해석 실패(rootResolutionSource=unresolved)

## 문제 (Problem)
- Windows 네이티브에서 데몬이 데브서버 리스닝 포트로부터 프로젝트 루트를 도출하지 못해 `rootResolutionSource=unresolved`가 되고, Windows 네이티브 `pnpm test:e2e` 59건 중 15건이 결정적으로 실패한다(1회차·단독 재실행·2회차 동일).
- project별: shadcn, next-turbopack, next-webpack, monorepo, tanstack-start, ui-shadcn, single-html Fail / isolation·path-normalization·mui Pass.
- 실패 목록: `dom-move.spec.ts:100`; `domirror-gaps.spec.ts:84,105,159,225,264,414`; `driver.pipeline.spec.ts:37`(next-webpack); `driver.resolution.spec.ts:33` ×3; `symlink.spec.ts:49`(`rootResolutionSource=unresolved reason=file-not-found candidateFiles=[]`); `tanstack-resolution.spec.ts:58`; `ui/project-root-unresolved.spec.ts:92`; `single-html/document-target.spec.ts:36`.
- 재실측(2026-12-18, HEAD e875c38, 182318 반영 후): Windows 네이티브 E2E 44 passed/16 failed(결정적), WSL 60/60. 잔여 16건 원인 4종 — ① vite 계열 4 fixture 상대경로 인자 ② Windows PowerShell 2회 호출 지연이 per-call timeout 2,000ms 초과(next 3건 단독 원인) ③ single-html 정적 서버 node_modules 부재 → derive null ④ `project-root-candidates.spec.ts` 선택자 Windows 경로 무이스케이프. 본 intent는 ①② 해당 14건만 해결(③④는 후속 intent 분리, D-04).
- 하위 증상: 코드 앵커 file-not-found/ambiguous, projectRoot 의존 판정 누락, workspaceRoot 지정 list에서 항목 제외, 큐 UI '루트 미확정' 배지.
- 영향 사용자: Windows 네이티브(동일 OS)에서 데몬·데브서버를 함께 실행하는 개발자, MCP로 변경을 소비하는 에이전트, Windows E2E 회귀 검증.

## 제안 결과 (Proposed outcome)
- Windows 네이티브(동일 OS)에서 데브서버가 상대경로 인자+cwd로 기동되어도 데몬이 포트→프로젝트 루트를 확정해 `rootResolutionSource`가 `unresolved`가 아니게 된다.
- Windows 네이티브 `pnpm test:e2e`에서 잔여 16건 중 원인 ①② 해당 14건이 Pass하고(원인 ③④ 2건은 후속 INT-20261218-030507·INT-20261218-030506 소관으로 제외) WSL 대조군 60/60 Pass가 유지된다.
- Windows 실사용 환경에서 PowerShell 리스너 조회가 1회 호출로 병합되고 win32 전용 타임아웃 5s 안에서 루트가 확정된다(부하 시 2s 초과 → null 캐시 연쇄 실패 해소).
- 하네스 판정(분기 B) 부분은 실사용 경로(pnpm `.cmd` 셸)에서 루트가 확정됨을 실측으로 입증했으므로 E2E fixture 기동 인자와 데몬 하네스 env만 보정한다(D-03·D-04).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Windows 네이티브 개발자, MCP 소비 에이전트.
- 시스템: `packages/daemon` 루트 해석(`root/os-adapters/index.ts`, `root/os-adapters/win32.ts`, `root/os-adapters/wsl.ts`, `project-root-resolver.ts`), 변경 파이프라인·앵커 검증(`change-pipeline.ts`, `code-anchor-verifier.ts`), 격리 필터(`isolation/workspace-isolation-filter.ts`), `packages/embed` 큐 UI(`components/QueueItemRow.tsx`), E2E fixture 레지스트리(`e2e/fixtures/fixture-registry.ts`), E2E 데몬 하네스(`e2e/fixtures/daemon.ts`).
- 범위 추가 대상 파일(D-03, 2026-12-18): `e2e/fixtures/daemon.ts`, `packages/daemon/src/root/os-adapters/win32.ts`, `packages/daemon/src/root/os-adapters/index.ts`, `packages/daemon/src/root/os-adapters/win32.test.ts`, `packages/daemon/src/root/os-adapters/index.test.ts`.

## 제약 (Constraints)
- 기존 루트 해석 우선순위(수동 바인딩 > 포트 cwd > workspaceRoot 교차 확인)와 INT-20261217-182318의 가드(데몬 `process.cwd()` 사용 금지, 홈·파일시스템 루트·홈 조상 확정 금지, 모호 후보 자동 선택 금지)를 위반하지 않는다.
- 패키지 의존 방향·공유 계약 변경 순서(AGENTS.md §4-1·§4-2)를 따른다. 계약 스키마 변경이 필요하면 코어 계약 spec §6 선행 갱신.
- WSL 대조군 60/60 Pass 회귀 금지(2026-12-18 기준 수치).
- 공개 계약 무변경: `packages/shared/src/constants.ts:27` `OS_QUERY_TIMEOUT_MS`(2,000ms)·CwdQuery 반환형·`source` 값은 변경하지 않는다. win32 타임아웃은 `os-adapters/index.ts` win32 case 기본값에 win32 전용 `WIN32_QUERY_TIMEOUT_MS = 5_000`으로만 적용한다(NFR-04 "타임아웃 기존 수준 유지"를 win32 한정 5s로 수정 — D-03).
- win32 리스너 조회 PowerShell 호출은 1회(`listenerProcessScript` 병합)로 줄이며, 실패 시 null(예외 전파 금지)·신규 외부 도구 금지는 유지한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: Windows·WSL E2E 크로스 검증(모 intent [INT-20261211-214414](../../done/INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md) T-06)에서 발견된 Windows 네이티브 15건 결정적 실패를 결함 intent로 분리 등록 (출처: 모 intent T-06·D-01 결함 분리, 대화 요청)
- D-01: 분해 — 결함 3건(본 건 A 루트 해석 / B pairing-token ACL 노출 창 / C fixture pnpm 설치 실패)을 각각 별도 intent로 분리, 근거: 사용자 지시(①독립 결과·③영향 경계 분리) / 폐기 대안: 단일 "Windows E2E 결함" intent로 묶음
- D-02: INT-20261217-182318과 부분 중복이나 본 intent를 별도로 등록하고 상호 참조는 본 intent 쪽에만 기록한다 — 근거: 182318은 WSL↔Windows 크로스 OS 한정(182318 intent `## 문제`·`## 배경 · 결정 · 참조` 환경·재현 줄, spec §1 개요)이며 win32 네이티브 동일 OS CommandLine 도출 한계는 미언급, AC-02(182318 spec §8)는 크로스 OS 픽스처만 검증 / 폐기 대안: 182318 intent 범위 직접 확장(기존 intent 수정 금지 지시로 기각, 흡수 여부는 미해결 질문)
- D-03 (2026-12-18, 사용자 결정 D-A=A2): 원인 ② 대응은 하네스+제품 병행 — `e2e/fixtures/daemon.ts`가 win32일 때 데몬 env에 `PSModuleAnalysisCachePath` 주입 + `packages/daemon/src/root/os-adapters/win32.ts` PowerShell 호출 2회→1회 병합(`listenerProcessScript`) + win32 전용 `WIN32_QUERY_TIMEOUT_MS = 5_000`을 `os-adapters/index.ts` win32 case 기본값으로 적용(shared 상수·CwdQuery 반환형·source 값 무변경 → 공개 계약 변경 없음), NFR-04 문구는 win32 한정 5s로 수정 — 근거: 하네스 단독은 실사용 부하 시 4,066ms 관측 지연을 해소하지 못하고, shared 상수 상향은 전 OS 계약 파급 / 폐기 대안: A1 하네스 env 주입만, A3 shared `OS_QUERY_TIMEOUT_MS` 전역 상향
- D-04 (2026-12-18, 사용자 결정 D-B=B2): 원인 ③(single-html 정적 서버 derive null, 제품 한계 R-04)·④(`project-root-candidates.spec.ts` Windows 경로 무이스케이프, 182318 소관 테스트 결함)는 별도 후속 intent(INT-20261218-030507·INT-20261218-030506)로 분리, 본 intent는 잔여 14건 해결. spec AC-06·AC-08 문구는 "③④ 제외·후속 intent ID 기재"로 조정 — 근거: 원인·수정 경계가 달라 독립 검증 가능 / 폐기 대안: B1 본 intent에서 16건 전건 해결
- D-05 (2026-12-18): Step 3 판정 = 분기 B(실사용 `pnpm dev`·`npm run dev`·`npx vite`·`next dev` 리스닝 CommandLine 모두 절대경로 → `deriveRootFromCommandLine` 성공) — 근거: planner 실측(FR-03) / 폐기 대안: 분기 C(제품 도출 로직 보강) — 원인 ②의 제품 보강은 D-03으로 별도 채택
- 참조: `packages/daemon/src/root/os-adapters/index.ts:34-38` win32는 `native(port) ?? bridge(port)`
- 참조: `packages/daemon/src/root/os-adapters/win32.ts:4-6,61,64-75,120` Win32_Process에 cwd 없음 → CommandLine의 `\node_modules\` 포함 절대경로 인자에서만 루트 도출, 상대경로면 null
- 참조: `packages/daemon/src/root/os-adapters/win32.test.ts:97` 상대경로 시 null 동작을 테스트로 명시
- 참조: `e2e/fixtures/fixture-registry.ts:24-41` fixture를 `node node_modules/vite/bin/vite.js` 등 상대경로+cwd로 기동, single-html(`:84-90`)은 node_modules 없음
- 참조: `packages/daemon/src/root/os-adapters/wsl.ts:37-50` WSL 브리지도 null 반환
- 참조: `project-root-resolver.ts:214-220` 포트 루트 null → UNRESOLVED; `fromAbsoluteHints`(`:215-217`)는 포트 루트 성공 시에만 적용
- 참조: `change-pipeline.ts:578-581`, `code-anchor-verifier.ts:981-989` 앵커 file-not-found/ambiguous
- 참조: `change-pipeline.ts:258-259,594-601` projectRoot 의존 판정 누락
- 참조: `isolation/workspace-isolation-filter.ts:577-579,602-604,653-679` workspaceRoot 지정 list 제외
- 참조: `packages/embed/components/QueueItemRow.tsx:73` '루트 미확정' UI 배지
- 참조: `packages/shared/src/constants.ts:27` `OS_QUERY_TIMEOUT_MS` per-call timeout 2,000ms(무변경 대상)
- 참조: `e2e/tests/ui/project-root-candidates.spec.ts:128-129,138` CSS 속성 선택자에 Windows 경로 무이스케이프(원인 ④, 후속 INT-20261218-030506)
- 참조: INT-20261217-182318 FR-02(182318 spec §4) 'CwdQuery null 시 페이지 힌트 상향 탐색 자동 확정'이 구현되면 본 증상 우회 가능
- 범위 밖·전제: pairing-token ACL(INT-20261217-193006)·fixture 설치(INT-20261217-193007)는 범위 밖. 원인 ③ single-html(INT-20261218-030507)·원인 ④ 선택자 이스케이프(INT-20261218-030506)는 범위 밖(D-04). `npx serve` 등 npx 캐시 정적 서버 루트 오도출 가능성(planner 리스크 R-b, 미실측)은 IDEA-20261218-030506으로 캡처, 범위 밖. INT-20261217-182318 문서는 수정하지 않는다. 원시 증거 scratchpad(`win-run1.json`, `win-run2.json`, `win-rerun-1..15.log`)는 휘발성이라 요약만 기록, 아티팩트는 `D:\e2e\csp-win\e2e\.artifacts\`.
- 환경·재현: 실측 2026-12-17, HEAD 71a3a07, Windows 11 Home 10.0.26300 / Node v24.20.0, PowerShell 5.1 via WSL interop, clone `D:\e2e\csp-win`, 대조군 WSL Ubuntu-24.04 59/59 Pass
- 환경·재현(개별): Windows 네이티브 `pnpm test:e2e` 59건 중 15건 Fail(1회차·단독 재실행 15건·2회차 동일)
- 환경·재현(재실측): 2026-12-18, HEAD e875c38, Windows 네이티브 E2E 44 passed/16 failed(결정적), WSL 60/60. Step 3 분기 B(실사용 리스닝 CommandLine 모두 절대경로 → derive 성공)
- 환경·재현(원인 ②): E2E 데몬 임시 `USERPROFILE`이 PS 5.1 모듈 분석 캐시를 무효화(+1s, `PSModuleAnalysisCachePath` 주입 시 복구), 부하 시 정상 환경도 4,066ms 관측, null 결과 10s 캐시로 연쇄 실패(next 3건의 단독 원인)
- 인계 지시: (2026-12-18 갱신) T-01~T-04 완료·분기 B 확정. 요구 변경(D-03·D-04)으로 spec/plan 스테일 → ① `z_skill_intent_to_specplan` 재생성(FR-05 fixture 보정 + D-03 하네스 env·win32 1회 병합·`WIN32_QUERY_TIMEOUT_MS` 반영, NFR-04·AC-06·AC-08 문구 조정) → ② T-05·T-08·T-09 구현 → ③ T-06 통합 검증(14건 Pass·WSL 60/60)
- 관련 intent: INT-20261217-182318(부분 중복), INT-20261217-193006, INT-20261217-193007, 모 intent INT-20261211-214414, 후속 INT-20261218-030506(원인 ④), 후속 INT-20261218-030507(원인 ③)

## 미해결 질문 (Open questions)
- [x] INT-20261217-182318 범위 확장으로 흡수할지(FR-02 구현으로 우회), 본 intent로 별도 수행할지? → 답변: 182318 완료 후 별도 진행 — 182318 완료 시점에 Windows 네이티브 E2E를 재실행해 잔여 실패만 본 intent에서 수정(동일 resolver 동시 수정 충돌 회피) (2026-12-17)
- [x] 실사용(pnpm `.cmd` 셸 경유 기동)에서 데브서버 프로세스 CommandLine이 `\node_modules\` 포함 절대경로인지 미확인 — 하네스 문제(fixture 상대경로 기동)와 제품 결함의 경계 판정 필요 → 답변: 착수 시 실측 — 첫 태스크에서 Windows `pnpm dev`·`npm run dev`·`npx vite`·`next dev`로 기동한 리스닝 프로세스의 CommandLine을 수집해 절대경로면 하네스 문제, 상대경로면 제품 결함으로 판정 (2026-12-17)
- [x] next-turbopack 자식 프로세스(실제 리스닝 프로세스)의 CommandLine 미수집 — 리스닝 PID와 CommandLine 형태 확인 필요 → 답변: 질문 2 실측에 포함 — 동일 태스크에서 next-turbopack·next-webpack의 리스닝 PID와 부모-자식 프로세스 트리 CommandLine을 함께 수집 (2026-12-17)

## 작업 (Tasks)
- [x] T-01 [P1] Step 0 선행 조건 검증 (FR-01, AC-01) (2026-12-18)
- [x] T-02 [P1] Step 1 Windows 네이티브 E2E 재실행·잔여 목록화 + WSL 기준 수치 확정 (FR-02, AC-02) (depends: T-01) (2026-12-18) — 44 passed/16 failed, WSL 60/60
- [x] T-03 [P1] Step 2 CommandLine·PID 트리 실측 (FR-03, AC-03) (depends: T-01) (2026-12-18) — 실사용 4종 절대경로·derive 성공
- [x] T-04 [P1] Step 3 판정 기록 (FR-04, AC-04) (depends: T-02, T-03) (2026-12-18) — 분기 B(D-05), 원인 4종 분류
- [x] T-05 [P1] Step 4B fixture 기동 인자 절대경로 보정 — vite 계열 4 fixture, 원인 ① (FR-05, `e2e/fixtures/fixture-registry.ts`) (depends: T-04) (2026-12-18)
- [x] T-08 [P1] 하네스 env 보정 — `e2e/fixtures/daemon.ts` win32 시 `PSModuleAnalysisCachePath` 주입, 원인 ② (D-03) (depends: T-04) (2026-12-18)
- [x] T-09 [P1] 제품 보강 — `win32.ts` PowerShell 호출 1회 병합(`listenerProcessScript`) + `index.ts` win32 case 기본값 `WIN32_QUERY_TIMEOUT_MS = 5_000` + `win32.test.ts`·`index.test.ts` 케이스, 원인 ② (D-03, NFR-04 win32 5s) (depends: T-04) (2026-12-18)
- [x] T-06 [P1] Step 5 통합 검증 — Windows 잔여 14건 Pass·WSL 60/60 (AC-05/06, ③④ 제외) (depends: T-05, T-08, T-09) (2026-12-18) — Windows 58/60(잔여 2건 ③④ 후속), WSL 60/60
- [x] T-07 [P2] Step 6 결과표·AC-07 문구 재판정·lint — ③④ 잔여는 후속 intent ID 기재 (FR-08, AC-08~09) (depends: T-06) (2026-12-18)

## 결과
- 완료일: 2026-12-18 — 분기 B+C: fixture 인자 절대경로화(원인 ①)·하네스 `PSModuleAnalysisCachePath` 주입·win32 PowerShell 1회 병합 + win32 전용 `WIN32_QUERY_TIMEOUT_MS = 5_000`(원인 ②)으로 Windows 네이티브 E2E 44/16 → 58 passed/2 failed(잔여 2건은 원인 ③④ 후속 INT-20261218-030507·INT-20261218-030506), WSL 60/60 유지, 공개 계약 무변경.
- 정합성 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`(31/31, 비차단 NOTE 3건), 수정 루프 1/3.
- 상세: [result.md](result.md)
