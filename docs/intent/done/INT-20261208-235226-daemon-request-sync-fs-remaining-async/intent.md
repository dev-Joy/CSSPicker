---
id: INT-20261208-235226
title: 요청 경로 동기 fs 잔여 2건 비동기화 (linux /proc·manual-bindings)
status: done
priority: P2
created: 2026-12-08
updated: 2026-12-09
updated_at: 2026-12-09T02:45:00+09:00
---

# Intent: 요청 경로 동기 fs 잔여 2건 비동기화 (linux /proc·manual-bindings)

## 문제 (Problem)
- 정적 가드 `no-daemon-request-sync-fs` allowlist 9개(`scripts/verify-invariants.mjs:44-71`) 중 2건이 실제 요청 경로에 남아 있다.
- `packages/daemon/src/root/os-adapters/linux.ts`가 `/proc` 기반 cwd 조회에 `readFileSync`/`readdirSync`/`readlinkSync`(`:57`, `:71`, `:81`, `:87`, `:100`)를 쓰고, `packages/daemon/src/root/manual-bindings.ts`가 `existsSync`/`statSync`/`realpathSync`(`:42`, `:45`, `:62`)를 `PUT /project-roots`·부팅 로드 경로에서 쓴다.
- `INT-20261206-130548`(done) 비동기 전환에서 누락된 잔여 부채이며(선행 `INT-20261206-145500` spec §7에 표로 기록), 이벤트 루프 블로킹으로 요청 지연·perf 가드 간섭 위험이 있다.
- 영향: 데몬 요청 지연에 민감한 클라이언트(Extension SidePanel·MCP)와 데몬 검증 담당자.

## 제안 결과 (Proposed outcome)
- 두 파일의 동기 fs 호출이 비동기로 전환되고(`FsDeps` async 계약 확장 또는 `node:fs/promises` 직접 사용), 호출부(`routes/project-roots.ts`·`pipeline/change-pipeline.ts` 경유 포함)가 `await`로 정합화된다.
- `scripts/verify-invariants.mjs` `SYNC_FS_ALLOWLIST`에서 2건이 제거되어 9→7이 되고, 가드 회귀 테스트(`scripts/verify-invariants.test.mjs:41-53`)의 allowlist 기대값도 7로 동기화된다.
- AC 초안: ① `pnpm lint` Exit 0(allowlist 7) ② `rg`상 두 파일 `*Sync(` 0건 ③ daemon 테스트·`test:e2e:core` 회귀 0건 ④ 해당 경로 p95 지연 실측 기록.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: SidePanel·MCP로 데몬을 호출하는 사용자(지연 체감), 데몬 유지보수 담당자.
- 시스템: `packages/daemon/src/root/os-adapters/linux.ts`, `packages/daemon/src/root/manual-bindings.ts`, `scripts/verify-invariants.mjs`, `scripts/verify-invariants.test.mjs`, `packages/daemon/src/routes/project-roots.ts`, `packages/daemon/src/pipeline/change-pipeline.ts`.

## 제약 (Constraints)
- `FsDeps`(`packages/daemon/src/fs-deps.ts`) 주입 경계를 유지한다 — 가드 allowlist에서 제거하되 동기 구현 래퍼 자체는 다른 부팅 경로 용도로 남는다(allowlist 7건 유지 — 단 `runtime-file.ts`는 `PUT /project-roots` 요청 경로에서도 동기 쓰기가 실행되는 범위 밖 잔여).
- `packages/shared` 계약 변경 금지, 신규 의존성 금지, 보안 불변 규칙(경로 위조 방어 `INT-20261206-011544` 불변식) 유지.
- 인코딩 UTF-8 No BOM·순수 LF·EOF 개행·2-space, Node 대상 패키지는 상대 경로 import에 `.js` 확장자.
- 검증은 단일 패키지(`pnpm --filter @csspicker/daemon test`) + 루트 `pnpm lint`, core E2E 회귀 확인.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: (BC-1 대화 요청) 선행 intent `INT-20261206-145500`(done)의 `result.md` 잔여 리스크를 후속 조치 — perf 가드 / 동기 fs 잔여 / 경로 판정 하드닝 3건으로 분리. (출처: 대화 요청 BC-1) (공통 — INT-20261208-235225)
- 원 요구(항목): 잔여 리스크 ① 요청 경로 잔여 동기 fs 부채 2건 비동기화 — `linux.ts`(`/proc` 동기 스캔)·`manual-bindings.ts`(`existsSync/statSync/realpathSync`, 사용자 승인 2026-12-08로 allowlist 유지).
- D-01: 선행 intent `INT-20261206-145500`은 `done` 종결 상태이므로 잔여 리스크를 신규 `planned` intent 3건으로 분리 추진 — 근거: 리스크별 변경 모듈·검증 명령이 서로 다름 / 폐기 대안: 기존 intent 재개(불가 — done 종결) (공통 — INT-20261208-235225)
- D-02: 분해 — 그룹 2/3: 원자 B(동기 fs 잔여 2건 비동기화) 단독, 근거: ③ 영향 경계(데몬 root 해석·가드 스크립트)·⑤ AC 독립 검증 / 폐기 대안: 잔여 3건 통합 intent
- D-03: `FsDeps` 비동기 계약 확장을 1순위로 하고 `node:fs/promises` 직접 사용은 주입이 불가한 지점에 한정 — 근거: 기존 주입·테스트 대역 구조를 재사용 / 폐기 대안: 두 파일 전면 `node:fs/promises` 직접 호출
- 참조: `packages/daemon/src/root/os-adapters/linux.ts:10` `readonly fs` 필드가 `FsDeps`의 `readFileSync`·`readdirSync`·`readlinkSync` 3개만 Pick
- 참조: `packages/daemon/src/root/os-adapters/linux.ts:57,71,81,87,100` `/proc` 순회·cwd 조회 동기 호출
- 참조: `packages/daemon/src/root/manual-bindings.ts:35,42,45,62` `existsSync`/`statSync`/`realpathSync` 기반 디렉터리 검증·바인딩 로드
- 참조: `scripts/verify-invariants.mjs:44-71` `SYNC_FS_ALLOWLIST` 9건(`:65` linux, `:69` manual-bindings), `:195` allowlist 통과 처리
- 참조: `scripts/verify-invariants.test.mjs:41-53` 'allowlist 9개 …' 음성 테스트(기대값 9)
- 참조: `docs/intent/done/INT-20261206-145500-automated-security-fuzzing-and-perf-guardrails/result.md` 잔여 리스크 및 후속 ①(원문)
- 참조: `docs/intent/done/INT-20261206-130548-daemon-request-path-load-guard/` 선행 비동기 전환 intent(done)
- 범위 밖·전제: 나머지 allowlist 7건(부팅·CLI·래퍼 경로)의 비동기화, `packages/shared` 계약 변경. 전제: 두 파일은 요청/부팅 경로에서 실제 호출되고, 7건 중 `runtime-file.ts`는 `set()`→`persist()` 경유로 `PUT /project-roots` 요청 경로에서 동기 쓰기가 실행되는 본 범위 밖 잔여이며 `fs-deps.ts`는 전역 공용 어댑터다.
- 환경·재현: macOS(darwin)·pnpm 워크스페이스, Node 내장 모듈(`node:fs`·`node:perf_hooks`)·vitest; 공통 검증 명령 `pnpm lint`·`pnpm typecheck`·`pnpm --filter @csspicker/daemon test` (공통 — INT-20261208-235225)
- 인계 지시: `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 후 착수 — 첫 행동은 `FsDeps` 확장 범위 확정(시그니처), 그다음 linux.ts → manual-bindings.ts 순 전환, 마지막에 allowlist 9→7과 회귀 테스트 기대값 동기화. 가드 제거 전 두 파일 `*Sync(` 0건을 먼저 확인한다.
- 관련 intent: INT-20261208-235225, INT-20261208-235227

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] `linux.ts` `/proc` 동기 fs(`readFileSync`/`readdirSync`/`readlinkSync`) 비동기 전환 (2026-12-09)
- [x] T-02 [P2] `manual-bindings.ts` `existsSync`/`statSync`/`realpathSync` 비동기 전환 + 호출부 `await` (2026-12-09)
- [x] T-03 [P2] `verify-invariants.mjs` allowlist 2건 제거(9→7) + `verify-invariants.test.mjs` 기대값 동기화 (2026-12-09)
- [x] T-04 [P2] 해당 경로 p95 지연 실측 + daemon·`test:e2e:core` 회귀 0건 확인 (2026-12-09)

## 결과 (Result)
- 두 파일 동기 fs 8종을 비동기로 전환하고 `FsDeps` 비동기 `readlink` 추가·호출부 `await` 정합화, allowlist 9→7 축소(커밋 `d17bb44`).
- 검증: `pnpm lint`/`typecheck`/`build`/`format:check` Exit 0, daemon 51 files/508 tests, 전 패키지 1,402 passed, `test:e2e:core` 31 passed, 가드 테스트 15 pass.
- 정합성 `필수(하드)` ②+③ 2-pass — 1차 `PASS_WITH_NOTES` → 2차 반증 `FAIL`(D-1·D-2) → 수정 2회차 재판정 `PASS`. `packages/shared` 변경 0건.
- 상세: [result.md](result.md)
