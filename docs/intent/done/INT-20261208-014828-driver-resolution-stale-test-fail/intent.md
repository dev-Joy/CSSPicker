---
id: INT-20261208-014828
title: driver.resolution.spec.ts next-webpack stale test.fail(X-14) 표식 제거
status: done
priority: P3
created: 2026-12-08
updated: 2026-12-08
updated_at: 2026-12-08T12:44:12+09:00
---

# Intent: driver.resolution.spec.ts next-webpack stale test.fail(X-14) 표식 제거

## 문제 (Problem)
- `e2e/tests/core/driver.resolution.spec.ts:18` `test.fail(testInfo.project.name === 'next-webpack', 'X-14: ① F-1 webpack-internal eval map (① spec §6.6.2)')` 기대 실패 표식이 `edb2307`(`INT-20261206-190005`, Next Webpack eval 역매핑 F-1 구현) 이후 낡았다.
- 테스트가 실제로 통과하므로 Playwright가 "Expected to fail, but passed."로 처리해 `pnpm test:e2e`·`pnpm test:e2e:core`가 매 실행 1 failed(Exit 1)로 끝난다. E2E 결과를 릴리스 판단에 쓰는 개발자·후속 세션이 실제 회귀와 구분해야 하는 노이즈가 된다.

## 제안 결과 (Proposed outcome)
- next-webpack 프로젝트의 `driver.resolution.spec.ts:17` 테스트가 일반 단언으로 통과하고, `pnpm test:e2e`에서 해당 "Expected to fail, but passed." 실패가 0건이 된다.
- `e2e/README.md`·`e2e/cross-os-matrix.md`의 X-14 기대 실패 서술이 현재 상태(F-1 구현 완료·기대 실패 제거)로 정정된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: E2E 결과를 확인하는 개발자·후속 세션.
- 시스템: `e2e/tests/core/driver.resolution.spec.ts`(`test.fail`·`x14` annotation), `e2e/README.md`(「알려진 X-14」 절), `e2e/cross-os-matrix.md`(기대 실패 집계 서술).

## 제약 (Constraints)
- E2E 범위만 수정한다(제품 코드 `packages/**` 변경 0건).
- 단언 텍스트는 유지하고 기대 실패 표식(`test.fail`)과 `x14` annotation만 제거한다(retry·타임아웃 변경 금지).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: `e2e/tests/core/driver.resolution.spec.ts:17` next-webpack 프로젝트 `test.fail`(X-14, :18-21) 표기가 `edb2307`(Next Webpack eval 역매핑 구현) 이후 낡아 최신 빌드에서 "Expected to fail, but passed"로 `pnpm test:e2e:core` 실패 — `test.fail`·`x14` annotation 제거로 테스트 계약 갱신(`e2e/README.md:14-16`·`e2e/cross-os-matrix.md:21` 기대 실패 서술 동반 정정). (출처: `IDEA-20261208-011216` 승격, `INT-20261207-213139` 회귀 `test:e2e:core` 20 passed/1 failed, `INT-20261207-213138` result.md 「기존 실패 분리」, 사용자 결정 2026-12-08)
- D-01: 우선순위 P3 — 근거: 기능 결함이 아닌 테스트 표식 노후화이며 실패 원인이 명확 / 폐기 대안: `INT-20261204-014558` 잔여 작업에 흡수(해당 intent는 OS 크로스 검증 중심으로 착수 시점이 불확정).
- 참조: `e2e/tests/core/driver.resolution.spec.ts:14-15` 주석(제거 조건은 `e2e/README.md` 참조), `:18-21` `test.fail(...)`, `:22-26` `x14` annotation push.
- 참조: `e2e/README.md:6-17` 「알려진 X-14 — Next Webpack 소스 역매핑 (① F-1)」 — `:16` 제거 조건 "① F-1 구현 후 `test.fail(...)` 호출과 annotation을 삭제한다".
- 참조: `e2e/cross-os-matrix.md:21-22` "20 passed + 1 expected failure = 21 tests"·"30 passed + 1 expected failure = 31 tests" 집계 서술.
- 참조: `INT-20261204-014558` intent의 T-07 문구에 "Next Webpack X-14(① F-1) 잔여"가 남아 있다(이번 intent에서 수정하지 않음).
- 범위 밖·전제: `INT-20261204-014558`(planned) 문서 정정, Windows/WSL 크로스 검증, 제품 소스맵 역매핑 로직 변경은 범위 밖. 전제: F-1은 `edb2307`로 구현 완료.
- 환경·재현: macOS 26.7.3, headed Chromium, Playwright 1.65.2, HEAD `dadaa21`·작업트리 수정분(`7e15bf5`) 기준 `pnpm test:e2e` 3회 각 35 passed / 1 failed — 실패 1건 `[next-webpack] e2e/tests/core/driver.resolution.spec.ts:17` "Expected to fail, but passed."; `INT-20261207-213139` 회귀 `pnpm test:e2e:core` 20 passed / 1 failed 동일.
- 인계 지시: `z_skill_intent_to_specplan`으로 spec/plan 작성 후 `test.fail`·annotation 제거 → `pnpm test:e2e:core`(`--project next-webpack` 포함)에서 해당 테스트 일반 pass 확인 → README·cross-os-matrix 서술 정정 순으로 진행한다.

## 미해결 질문 (Open questions)
- [x] `INT-20261204-014558` T-07 문구의 "Next Webpack X-14(① F-1) 잔여"를 이번 intent 완료 시 함께 정정할지, 014558 착수 시 반영하도록 인계만 할지 → 답변: (b) 014558 착수 시 반영하도록 본 intent result.md에 인계만 기록(spec §10 Q1 확정, intent `- 범위 밖·전제:` 유지) (2026-12-08)

## 결과
- 완료일: 2026-12-08 — `e2e/tests/core/driver.resolution.spec.ts` next-webpack `test.fail`·`x14` annotation 제거, `e2e/README.md`·`e2e/cross-os-matrix.md` X-14 서술 정정(`packages/**`·Playwright 설정 변경 0건).
- 검증: `test:e2e:core` 21 passed·`test:e2e` 36 passed(0 failed, "Expected to fail, but passed" 0건), AC-1~AC-7 충족, 게이트 `조건부-실행` 재판정 PASS_WITH_NOTES; 014558 X-14 잔여 서술은 인계(Q1 (b)).
- 상세: [result.md](result.md)

## 작업 (Tasks)
- [x] T-01 [P3] `driver.resolution.spec.ts` `test.fail`·`x14` annotation 제거 및 정적 검증(typecheck:e2e·lint) — plan S-01~S-03 (2026-12-08)
- [x] T-02 [P3] next-webpack 단독·core·전체 E2E 실측(Expected to fail, but passed 0건) (depends: T-01) — plan S-04~S-06 (2026-12-08)
- [x] T-03 [P3] `e2e/README.md`·`e2e/cross-os-matrix.md` X-14 기대 실패 서술 정정 (depends: T-02) — plan S-07 (2026-12-08)
- [x] T-04 [P3] 최종 정적·범위 검증 및 `INT-20261204-014558` X-14 잔여 서술 인계 기록(spec Q1 (b)) (depends: T-03) — plan S-08~S-09 (2026-12-08)
