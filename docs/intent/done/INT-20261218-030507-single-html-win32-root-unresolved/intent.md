---
id: INT-20261218-030507
title: Windows 네이티브 single-html 정적 서버(node_modules 없음) 프로젝트 루트 해석 불가 처리
status: done
priority: P2
created: 2026-12-18
updated: 2026-12-18
updated_at: 2026-12-18T16:05:33+09:00
---

# Intent: Windows 네이티브 single-html 정적 서버(node_modules 없음) 프로젝트 루트 해석 불가 처리

## 문제 (Problem)
- Windows 네이티브에서 `single-html-static` fixture(`e2e/scripts/serve-static.mjs`, node_modules 없음)를 서빙하는 리스닝 프로세스의 CommandLine에 `\node_modules\` 절대경로가 없어 `deriveRootFromCommandLine`이 null을 반환하고 루트가 `unresolved`가 된다(Win32_Process에 cwd 없음 — 제품 한계 R-04).
- Windows 네이티브 E2E 잔여 16건 중 1건(원인 ③, `single-html/document-target.spec.ts`)을 차지한다.
- 영향: node_modules 없는 정적 서버로 페이지를 서빙하는 Windows 네이티브 사용자, Windows E2E 회귀 검증.

## 제안 결과 (Proposed outcome)
- Windows 네이티브 single-html 시나리오에 대해 다음 중 하나가 확정·구현된다: (a) 제품에서 루트를 확정할 대체 수단 제공, (b) Windows 제약으로 문서화하고 E2E를 win32 조건부 처리(skip/기대값 분기), (c) 사용자 수동 바인딩 경로로 해소됨을 검증.
- 처리 후 Windows 네이티브 E2E에서 해당 건이 Fail로 남지 않고(Pass 또는 근거 있는 조건부 처리), WSL 60/60 유지.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: Windows 네이티브에서 정적 서버를 쓰는 개발자, MCP 소비 에이전트.
- 시스템: `packages/daemon/src/root/os-adapters/win32.ts`(CommandLine 기반 도출), `project-root-resolver.ts`, `e2e/fixtures/fixture-registry.ts:80-85`(single-html-static), `e2e/scripts/serve-static.mjs`, single-html E2E 스펙.

## 제약 (Constraints)
- INT-20261217-182318 가드(데몬 `process.cwd()` 사용 금지, 홈·파일시스템 루트·홈 조상 확정 금지, 모호 후보 자동 선택 금지) 위반 금지.
- 신규 외부 도구(handle.exe 등) 도입 금지(필요 시 사용자 승인 + `THIRD_PARTY_NOTICES.md`).
- 공유 계약 변경 필요 시 코어 계약 spec §6 선행 갱신(AGENTS.md §4-2). WSL 60/60 회귀 금지.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 모 intent INT-20261217-193005 재실측에서 분류된 잔여 원인 ③(single-html: node_modules 없는 정적 서버 → derive null, 제품 한계 R-04)을 별도 후속 intent로 분리 (출처: 사용자 결정 D-B=B2, 2026-12-18, 대화 요청)
- D-01: 원인 ④(테스트 선택자 결함)와 분리해 독립 intent로 등록 — 근거: ③은 제품 한계로 처리 방침(제품 보강 vs 제약 문서화) 결정이 필요, ④는 테스트 코드만 수정 / 폐기 대안: ③④를 1건으로 묶음
- 참조: `packages/daemon/src/root/os-adapters/win32.ts:4-6,61,64-75,120` Win32_Process에 cwd 없음 → CommandLine의 `\node_modules\` 포함 절대경로 인자에서만 루트 도출(193005 기록 기준, HEAD 71a3a07)
- 참조: `e2e/fixtures/fixture-registry.ts:80-85` single-html-static을 `e2e/scripts/serve-static.mjs`로 기동(node_modules 없음)
- 참조: INT-20261217-193005 spec R-04 — Node·WMI에서 타 프로세스 cwd를 얻는 표준 수단 미확인
- 범위 밖·전제: 원인 ①②는 INT-20261217-193005, 원인 ④는 INT-20261218-030506 소관. `npx serve` 등 npx 캐시 정적 서버 루트 오도출 가능성(IDEA-20261218-030506)은 미실측 아이디어로 별도 캡처.
- 환경·재현: 2026-12-18, HEAD e875c38, Windows 네이티브 E2E 44 passed/16 failed(결정적), WSL 60/60 (공통 — INT-20261217-193005)
- 인계 지시: ① single-html 실패의 페이지 힌트 유무·`reason` 재확인 → ② 처리 방침(미해결 질문) 확정 → ③ `z_skill_intent_to_specplan`
- 관련 intent: 모 intent [INT-20261217-193005](../../done/INT-20261217-193005-win32-native-port-root-unresolved/intent.md), INT-20261218-030506

## 미해결 질문 (Open questions)
- [x] 처리 방침: (a) 제품 보강(타 프로세스 cwd 대체 수단·serve 스크립트 경로 기반 도출 등) / (b) Windows 제약 문서화 + E2E win32 조건부 처리 / (c) 수동 바인딩 경로 검증으로 대체 중 무엇을 택할지? → 답변: (b) Windows 제약 문서화 + E2E win32 조건부 처리(사유 명시 skip·결과표 표기); 실사용은 수동 바인딩으로 우회 (2026-12-18)
- [x] (a) 선택 시 node_modules 없는 스크립트 경로(`serve-static.mjs` 절대경로)로부터 루트를 도출하는 것이 182318 가드·오도출 위험(IDEA-20261218-030506 npx 캐시 사례)과 충돌하지 않는지? → 답변: 해당 없음 — (b) 선택으로 제품 보강 미수행(오도출·182318 가드 충돌 위험 없음) (2026-12-18)

## 작업 (Tasks)
- [x] T-01 [P2] Windows 네이티브 single-html 실패 원인 재확인(힌트 유무·reason)
- [x] T-02 [P2] 처리 방침 확정 후 구현 또는 조건부 처리 (depends: T-01)
- [x] T-03 [P2] Windows 네이티브·WSL 60/60 검증 (depends: T-02)

## 결과
- 완료일: 2026-12-18 — 방침 (b): Windows 네이티브(`isWindows()`)에서 single-html document-target 테스트를 사유 명시 skip + `e2e/README.md` 알려진 제약·`e2e/cross-os-matrix.md` 갱신(e2e 3파일, 제품 코드 변경 0건), Windows 네이티브 59 passed + 1 skipped + 0 failed·WSL 60 passed.
- 정합성 게이트 `조건부-실행` 1-pass `PASS_WITH_NOTES`(비차단 NOTE 1건); 잔여: Windows 정적 서버 자동 루트 해석은 제품 제약(수동 바인딩 우회).
- 상세: [result.md](result.md)
