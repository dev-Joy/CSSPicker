---
id: INT-20261208-235227
title: 경로 판정 하드닝 — `..` 거부·RealPath 브랜딩·NUL 거부
status: done
priority: P2
created: 2026-12-08
updated: 2026-12-09
updated_at: 2026-12-08T23:55:27+09:00
---

# Intent: 경로 판정 하드닝 — `..` 거부·RealPath 브랜딩·NUL 거부

## 문제 (Problem)
- `isWithinRoot`(`packages/daemon/src/path/path-candidates.ts:84-98`)는 realpath 결과 비교 계약에만 의존해 `..` 세그먼트를 해석하지 않는다 — `isWithinRoot('/root/proj/../../../etc/passwd', '/root/proj') === true`가 실측 재현된다.
- 현재 호출처는 모두 정규화 결과를 넘기지만, 신규 호출자가 원문 경로를 넘기면 루트 밖 경로가 `true`로 판정되어 경로 탈출 방어가 무력화된다.
- `normalizeBundlerPath`(`packages/daemon/src/path/bundler-path-normalizer.ts:68`)는 NUL을 보존한다(`'a\0b'` → `'a\0b'`, `%00`도 디코드 후 잔존). 소비처 `fs`가 `ERR_INVALID_ARG_VALUE`로 거부해 현재는 후보에서 제외되지만, 비-fs 소비처(로그·키)가 생기면 위험하다.
- 영향: 경로 판정을 사용하는 데몬 요청 경로(project-root 바인딩·격리 필터·sourcemap 해석)와 신규 호출자를 추가하는 개발자.

## 제안 결과 (Proposed outcome)
- `isWithinRoot`가 `..` 세그먼트 포함 입력을 거부하고(`false`), `RealPath` 브랜드 타입 도입으로 정규화된 realpath만 인자로 받도록 호출처 타입이 강제된다.
- `normalizeBundlerPath`의 3지점(`raw` 선검사, `classify` 내부, HTTP project-relative 분기)에서 NUL 검출 시 `null`을 반환한다.
- 퍼징 테스트의 NUL 조건부 단언이 상시 단언으로 전환되고(`result.path.includes('\u0000') === false`, `normalizeBundlerPath('a\u0000b') === null`), `..` 거부 회귀 테스트가 추가된다.
- AC 초안: ① `isWithinRoot('/root/proj/../evil','/root/proj') === false` ② NUL 입력 `null` ③ 퍼징 상시 단언 통과 ④ 기존 전체 테스트(1,399건 기준) 회귀 0건 ⑤ `pnpm lint`·`pnpm typecheck`·`pnpm test` Exit 0.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 데몬 경로 판정을 신뢰하는 개발자, SidePanel/MCP 경유 프로젝트 루트 바인딩 사용자.
- 시스템: `packages/daemon/src/path/path-candidates.ts`, `packages/daemon/src/path/bundler-path-normalizer.ts`, `packages/daemon/src/path/path-candidates.fuzz.test.ts`, `packages/daemon/src/path/bundler-path-normalizer.fuzz.test.ts`, `isWithinRoot` 호출처(요청 기준 11곳 — 현재 워킹트리 `rg -n 'isWithinRoot\('` 테스트 제외 13행: project-root-resolver·workspace-isolation-filter·next-eval-sourcemap-resolver·change-pipeline 등).

## 제약 (Constraints)
- `INT-20261206-011544`(done) 경로 위조 방어 불변식 유지 — 검증 완화·우회 금지, 거부 방향으로만 강화한다.
- `packages/shared` 계약 변경 금지(브랜드 타입은 daemon 내부 정의).
- 반환 계약 유지: `isWithinRoot`는 `boolean`(throw 금지), `normalizeBundlerPath`는 `null` 반환(예외 던지기 금지) — 호출처 분기 로직 불변.
- 인코딩 UTF-8 No BOM·순수 LF·EOF 개행·2-space, Node 대상 패키지는 상대 경로 import에 `.js` 확장자, `enum` 대신 `as const` 유니언.
- 검증: `packages/daemon` 테스트 + 루트 `pnpm lint`·`pnpm typecheck`·`pnpm test`.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: (BC-1 대화 요청) 선행 intent `INT-20261206-145500`(done)의 `result.md` 잔여 리스크를 후속 조치 — perf 가드 / 동기 fs 잔여 / 경로 판정 하드닝 3건으로 분리. (출처: 대화 요청 BC-1) (공통 — INT-20261208-235225)
- 원 요구(항목): 잔여 리스크 ② `isWithinRoot` 계약 강화(`..` 거부/`RealPath` 브랜딩)·③ `normalizeBundlerPath` NUL 거부(현재 NUL 보존, 소비처 `fs`가 `ERR_INVALID_ARG_VALUE`로 거부).
- D-01: 선행 intent `INT-20261206-145500`은 `done` 종결 상태이므로 잔여 리스크를 신규 `planned` intent 3건으로 분리 추진 — 근거: 리스크별 변경 모듈·검증 명령이 서로 다름 / 폐기 대안: 기존 intent 재개(불가 — done 종결) (공통 — INT-20261208-235225)
- D-02: 분해 — 그룹 3/3: 원자 C(경로 판정 하드닝: `..` 거부·RealPath 브랜딩·NUL 거부) 단독, 근거: ③ 영향 경계(path 모듈 내부·타 리스크와 파일 비중첩)·⑤ AC 독립 검증 / 폐기 대안: 잔여 3건 통합 intent
- D-03: `..` 포함 입력은 예외 없이 `false`로 거부(throw 미도입) — 근거: 기존 boolean 계약·호출처 13행 분기 로직 보존 / 폐기 대안: 명시 throw 후 호출처 try/catch 전환
- D-04: `RealPath` 브랜드 타입은 daemon `path` 모듈에서 정의해 호출처에 적용하되 `packages/shared`는 건드리지 않는다 — 근거: 공유 계약 무변경 제약 / 폐기 대안: shared 계약으로 승격
- 참조: `packages/daemon/src/path/path-candidates.ts:84-98` `isWithinRoot` 접두 비교(`normalizeForCompare` 후 `startsWith`) — `..` 해석 로직 없음
- 참조: `packages/daemon/src/path/path-candidates.fuzz.test.ts:9` "`..` 해석·NUL 거부 등 계약 밖 입력 하드닝은 후속 과제로 둔다(spec §9 R-4)" 주석
- 참조: `packages/daemon/src/path/bundler-path-normalizer.ts:68` `normalizeBundlerPath` — NUL 검출 분기 없음(`raw.trim()` 후 스킴·쿼리 처리만)
- 참조: `packages/daemon/src/path/bundler-path-normalizer.fuzz.test.ts:100-103` NUL 조건부 단언(`/\u0000|%00/i.test(raw)`일 때만 검사)
- 참조: `packages/daemon/src/path/bundler-path-normalizer.fuzz.test.ts:131-132` `normalizeBundlerPath('a\u0000b')` NUL 보존을 `true`로 단언(현 계약)
- 참조: `packages/daemon/src/path/path-candidates.test.ts:148-160` `isWithinRoot` 기존 케이스(포함·형제·드라이브·UNC)
- 참조: `docs/intent/done/INT-20261206-145500-automated-security-fuzzing-and-perf-guardrails/result.md` 잔여 리스크 및 후속 ②③(원문)
- 범위 밖·전제: `spec §9 R-4`에 기록된 그 밖의 계약 밖 입력(유니코드 정규화·대소문자 등), `packages/shared` 계약 변경, 퍼징 `numRuns`·시드 변경. 전제: 현재 호출처는 모두 정규화 경로를 넘기므로 본 변경은 신규 호출자·비-fs 소비처 대비 하드닝이다.
- 환경·재현: macOS(darwin)·pnpm 워크스페이스, Node 내장 모듈(`node:fs`·`node:perf_hooks`)·vitest; 공통 검증 명령 `pnpm lint`·`pnpm typecheck`·`pnpm --filter @csspicker/daemon test` (공통 — INT-20261208-235225)
- 인계 지시: `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 후 착수 — 첫 행동은 `RealPath` 브랜드 정의 위치·시그니처 확정, 이어 `isWithinRoot` `..` 거부 → 회귀 테스트, 그다음 NUL 3지점 → 퍼징 상시 단언 전환 순. 착수 전 `isWithinRoot('/root/proj/../../../etc/passwd','/root/proj')` 재현으로 회귀 테스트 기준선을 고정한다.
- 관련 intent: INT-20261208-235225, INT-20261208-235226

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] `isWithinRoot` `..` 세그먼트 거부 + 회귀 테스트 추가 (2026-12-09)
- [x] T-02 [P2] `RealPath` 브랜드 타입 정의·호출처 적용(타입 강제) (2026-12-09)
- [x] T-03 [P2] `normalizeBundlerPath` 3지점 NUL 검출 시 `null` 반환 (2026-12-09)
- [x] T-04 [P2] 퍼징 조건부 NUL 단언 → 상시 단언 전환, 전체 테스트(1,399건 기준) 회귀 0건 (2026-12-09)

## 결과 (Result)
- `..` 거부·`RealPath` 브랜딩(프로덕션 13행/14호출·테스트 51행)·`normalizeBundlerPath` NUL 3지점·퍼징 상시 단언 전환 완료(커밋 `4f186bb`), 전 패키지 1,402 passed·E2E core 31 passed.
- 정합성 `필수(하드)` ④+③ 2-pass `PASS_WITH_NOTES`(신규 결함 0건), NOTE-1 호출 합계 수치(`64행/65호출`) 교정 반영. `packages/shared` 변경 0건.
- 상세: [result.md](result.md)

