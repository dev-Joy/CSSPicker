---
id: INT-20261217-193005
title: Windows 네이티브 데몬 포트→프로젝트 루트 해석 실패(rootResolutionSource=unresolved)
status: planned
priority: P1
created: 2026-12-17
updated: 2026-12-17
updated_at: 2026-12-17T19:54:30+09:00
---

# Intent: Windows 네이티브 데몬 포트→프로젝트 루트 해석 실패(rootResolutionSource=unresolved)

## 문제 (Problem)
- Windows 네이티브에서 데몬이 데브서버 리스닝 포트로부터 프로젝트 루트를 도출하지 못해 `rootResolutionSource=unresolved`가 되고, Windows 네이티브 `pnpm test:e2e` 59건 중 15건이 결정적으로 실패한다(1회차·단독 재실행·2회차 동일).
- project별: shadcn, next-turbopack, next-webpack, monorepo, tanstack-start, ui-shadcn, single-html Fail / isolation·path-normalization·mui Pass.
- 실패 목록: `dom-move.spec.ts:100`; `domirror-gaps.spec.ts:84,105,159,225,264,414`; `driver.pipeline.spec.ts:37`(next-webpack); `driver.resolution.spec.ts:33` ×3; `symlink.spec.ts:49`(`rootResolutionSource=unresolved reason=file-not-found candidateFiles=[]`); `tanstack-resolution.spec.ts:58`; `ui/project-root-unresolved.spec.ts:92`; `single-html/document-target.spec.ts:36`.
- 하위 증상: 코드 앵커 file-not-found/ambiguous, projectRoot 의존 판정 누락, workspaceRoot 지정 list에서 항목 제외, 큐 UI '루트 미확정' 배지.
- 영향 사용자: Windows 네이티브(동일 OS)에서 데몬·데브서버를 함께 실행하는 개발자, MCP로 변경을 소비하는 에이전트, Windows E2E 회귀 검증.

## 제안 결과 (Proposed outcome)
- Windows 네이티브(동일 OS)에서 데브서버가 상대경로 인자+cwd로 기동되어도 데몬이 포트→프로젝트 루트를 확정해 `rootResolutionSource`가 `unresolved`가 아니게 된다.
- Windows 네이티브 `pnpm test:e2e`에서 위 15건이 Pass하고 WSL 대조군 59/59 Pass가 유지된다.
- 대안으로 하네스 문제로 판정될 경우, 실사용 경로(pnpm `.cmd` 셸)에서 루트가 확정됨을 실측으로 입증하고 E2E fixture 기동 방식만 보정한다(미해결 질문 참조).

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Windows 네이티브 개발자, MCP 소비 에이전트.
- 시스템: `packages/daemon` 루트 해석(`root/os-adapters/index.ts`, `root/os-adapters/win32.ts`, `root/os-adapters/wsl.ts`, `project-root-resolver.ts`), 변경 파이프라인·앵커 검증(`change-pipeline.ts`, `code-anchor-verifier.ts`), 격리 필터(`isolation/workspace-isolation-filter.ts`), `packages/embed` 큐 UI(`components/QueueItemRow.tsx`), E2E fixture 레지스트리(`e2e/fixtures/fixture-registry.ts`).

## 제약 (Constraints)
- 기존 루트 해석 우선순위(수동 바인딩 > 포트 cwd > workspaceRoot 교차 확인)와 INT-20261217-182318의 가드(데몬 `process.cwd()` 사용 금지, 홈·파일시스템 루트·홈 조상 확정 금지, 모호 후보 자동 선택 금지)를 위반하지 않는다.
- 패키지 의존 방향·공유 계약 변경 순서(AGENTS.md §4-1·§4-2)를 따른다. 계약 스키마 변경이 필요하면 코어 계약 spec §6 선행 갱신.
- WSL 대조군 59/59 Pass 회귀 금지.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: Windows·WSL E2E 크로스 검증(모 intent [INT-20261211-214414](../../active/INT-20261211-214414-windows-wsl-e2e-cross-verify/intent.md) T-06)에서 발견된 Windows 네이티브 15건 결정적 실패를 결함 intent로 분리 등록 (출처: 모 intent T-06·D-01 결함 분리, 대화 요청)
- D-01: 분해 — 결함 3건(본 건 A 루트 해석 / B pairing-token ACL 노출 창 / C fixture pnpm 설치 실패)을 각각 별도 intent로 분리, 근거: 사용자 지시(①독립 결과·③영향 경계 분리) / 폐기 대안: 단일 "Windows E2E 결함" intent로 묶음
- D-02: INT-20261217-182318과 부분 중복이나 본 intent를 별도로 등록하고 상호 참조는 본 intent 쪽에만 기록한다 — 근거: 182318은 WSL↔Windows 크로스 OS 한정(182318 intent `## 문제`·`## 배경 · 결정 · 참조` 환경·재현 줄, spec §1 개요)이며 win32 네이티브 동일 OS CommandLine 도출 한계는 미언급, AC-02(182318 spec §8)는 크로스 OS 픽스처만 검증 / 폐기 대안: 182318 intent 범위 직접 확장(기존 intent 수정 금지 지시로 기각, 흡수 여부는 미해결 질문)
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
- 참조: INT-20261217-182318 FR-02(182318 spec §4) 'CwdQuery null 시 페이지 힌트 상향 탐색 자동 확정'이 구현되면 본 증상 우회 가능
- 범위 밖·전제: pairing-token ACL(INT-20261217-193006)·fixture 설치(INT-20261217-193007)는 범위 밖. INT-20261217-182318 문서는 수정하지 않는다. 원시 증거 scratchpad(`win-run1.json`, `win-run2.json`, `win-rerun-1..15.log`)는 휘발성이라 요약만 기록, 아티팩트는 `D:\e2e\csp-win\e2e\.artifacts\`.
- 환경·재현: 실측 2026-12-17, HEAD 71a3a07, Windows 11 Home 10.0.26300 / Node v24.20.0, PowerShell 5.1 via WSL interop, clone `D:\e2e\csp-win`, 대조군 WSL Ubuntu-24.04 59/59 Pass
- 환경·재현(개별): Windows 네이티브 `pnpm test:e2e` 59건 중 15건 Fail(1회차·단독 재실행 15건·2회차 동일)
- 인계 지시: ① 미해결 질문 1(182318 흡수/별도) 확정 → ② 실사용 pnpm `.cmd` 셸 기동 시 데브서버 CommandLine 절대경로 여부 실측(하네스 vs 제품 결함 판정) → ③ `z_skill_intent_to_specplan`
- 관련 intent: INT-20261217-182318(부분 중복), INT-20261217-193006, INT-20261217-193007, 모 intent INT-20261211-214414

## 미해결 질문 (Open questions)
- [x] INT-20261217-182318 범위 확장으로 흡수할지(FR-02 구현으로 우회), 본 intent로 별도 수행할지? → 답변: 182318 완료 후 별도 진행 — 182318 완료 시점에 Windows 네이티브 E2E를 재실행해 잔여 실패만 본 intent에서 수정(동일 resolver 동시 수정 충돌 회피) (2026-12-17)
- [x] 실사용(pnpm `.cmd` 셸 경유 기동)에서 데브서버 프로세스 CommandLine이 `\node_modules\` 포함 절대경로인지 미확인 — 하네스 문제(fixture 상대경로 기동)와 제품 결함의 경계 판정 필요 → 답변: 착수 시 실측 — 첫 태스크에서 Windows `pnpm dev`·`npm run dev`·`npx vite`·`next dev`로 기동한 리스닝 프로세스의 CommandLine을 수집해 절대경로면 하네스 문제, 상대경로면 제품 결함으로 판정 (2026-12-17)
- [x] next-turbopack 자식 프로세스(실제 리스닝 프로세스)의 CommandLine 미수집 — 리스닝 PID와 CommandLine 형태 확인 필요 → 답변: 질문 2 실측에 포함 — 동일 태스크에서 next-turbopack·next-webpack의 리스닝 PID와 부모-자식 프로세스 트리 CommandLine을 함께 수집 (2026-12-17)

## 작업 (Tasks)
- [ ] T-01 [P1] (착수 시 분해 예정)
