---
id: INT-20261206-145500
title: 자동화 보안 퍼징·정적 가드 및 성능 회귀 계측 가드레일 도입
status: done
priority: P2
created: 2026-12-06
updated: 2026-12-08
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: 자동화 보안 퍼징·정적 가드 및 성능 회귀 계측 가드레일 도입

## 문제 (Problem)
- 경로 위조 방어(`INT-20261206-011544`), 자연어 스타일 요청 정제(`INT-20261206-005538`), 데몬 요청 경로 비동기화·부하 방어(`INT-20261206-130548`), Playwright E2E(`INT-20261204-014558`)가 수동 예제 기반 단위 테스트에만 의존하면 엣지 유니코드·경로 정규화 우회·동기 fs 회귀·이벤트 루프/메모리 회귀를 지속적·자동적으로 차단하기 어렵다.
- 결과: 향후 리팩토링·기능 추가 시 `*Sync` fs 호출 재유입, `innerHTML` 오용, 비정수/비상수 시간 토큰 비교, 이벤트 루프 지연·JSHeap 누수 회귀가 코드 리뷰만으로 누락될 위험이 있다.
- 영향: CSSPicker 저장소 개발자, 데몬·공유 유틸·Extension·E2E 검증 파이프라인.

## 제안 결과 (Proposed outcome)
- **Property-based 퍼징 테스트(`fast-check`)**: `isWithinRoot`, `bundler-path-normalizer`, `sanitizeStyleRequest`, INT-20261206-005146 복제 DOM allowlist 정제 함수 대상으로 랜덤 유니코드·`..`·UNC·대소문자·Zero-Width·제어문자 수천 건을 자동 검증하는 테스트 스위트를 추가한다(`THIRD_PARTY_NOTICES.md` 라이선스 고지 포함).
- **정적 보안·성능 가드 강화**: `oxlint` `no-restricted-syntax` 또는 `scripts/verify-invariants.mjs`를 확장해 ① 데몬 요청 경로 내 `*Sync` fs 호출 금지, ② `innerHTML` 금지, ③ 토큰/코드 비교 시 `crypto.timingSafeEqual` 강제를 `pnpm lint` 단계에서 자동 차단한다.
- **성능 회귀 계측 가드**: ① 데몬 부하 테스트 내 Node `perf_hooks.monitorEventLoopDelay()` p99 임계 단언을 추가하고, ② `INT-20261204-014558` E2E 확장용 Playwright CDP `Performance.getMetrics` 기반 JSHeap/LayoutDuration 계측 가드를 구축한다.
- AC: `pnpm lint`에서 금지 패턴(`*Sync` fs 요청 경로·`innerHTML`·비상수 시간 토큰 비교) 주입 시 Exit ≠ 0으로 차단되고, `fast-check` 퍼징 테스트가 고정 시드/재현 가능 설정으로 수천 건 입력을 통과하며, 데몬 이벤트 루프 p99·Playwright CDP 메트릭 단언이 CI/로컬 테스트에서 자동 검증된다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: CSSPicker 개발자 및 CI·검증 파이프라인.
- 루트 검증·설정: `.oxlintrc.json`, `scripts/verify-invariants.mjs`, `package.json`, `THIRD_PARTY_NOTICES.md`.
- `packages/shared`: `src/schemas/pending-change.test.ts` 인근 `sanitizeStyleRequest` 퍼징 테스트.
- `packages/daemon`: `src/path/path-candidates.test.ts`, `src/path/bundler-path-normalizer.test.ts`, 부하 테스트(`perf_hooks.monitorEventLoopDelay()` p99 단언).
- `e2e/`: `INT-20261204-014558` E2E 하네스 확장(Playwright CDP `Performance.getMetrics` JSHeap/LayoutDuration 계측).

## 제약 (Constraints)
- 신규 개발 의존성(`fast-check`) 도입 시 루트 `THIRD_PARTY_NOTICES.md`에 라이선스 고지 필수(AGENTS.md §3). `packages/shared` 런타임 의존성은 `zod` 외 추가 금지 유지(AGENTS.md §4-1).
- 정적 가드(`scripts/verify-invariants.mjs` 또는 `.oxlintrc.json`)는 Node 내장 모듈·기존 `oxlint`만 사용하며, 데몬 초기화 경로(예: 부팅 시 `runtime.json` 1회 읽기 등)와 요청 경로를 정확히 구분해 오탐을 방지한다.
- 퍼징 테스트와 성능 계측은 로컬·CI 실행 시간 예산을 과도하게 늘리지 않도록 반복 횟수·시드 재현성·임계 여유치를 spec에서 확정한다.
- `innerHTML` 금지 가드 예외 경로: INT-20261206-005146 `srcdoc`(HTML 문자열) 복제 DOM과 충돌하므로 단일 정제·직렬화 함수(예: `lib/layer-3d` 정제 모듈)만 허용하는 예외 경로를 spec에서 정의한다(D-04).
- CDP 메트릭 가드는 초기 경고 모드로 도입하고 통계 축적 후 차단 모드로 전환하는 2단계로 운영한다(D-04).
- 선행 의존: `INT-20261206-011544`(경로 위조 방어)·`INT-20261206-005538`(`sanitizeStyleRequest`)·`INT-20261206-130548`(데몬 비동기화·`timingSafeEqual`) 구현 완료 이후 각 대응 가드를 단계적으로 활성화한다(Playwright CDP 계측은 `INT-20261204-014558` E2E 하네스 구축 후 연계).
- 인코딩 UTF-8 No BOM·순수 LF·2-space(AGENTS.md §2).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 전문가 검증 파이프라인 보강 일환으로 보안 퍼징(`fast-check`)·정적 보안/성능 가드·이벤트 루프 및 Playwright CDP 성능 회귀 계측 자동화 가드레일을 신규 P2 intent로 등록 (출처: 대화 요청, 2026-12-06)
- D-01: 자동화 가드레일 3축(Property-based 퍼징·정적 가드·성능 회귀 계측)을 단일 P2 intent로 묶어 관리 — 근거: 선행 보안/성능 intent(`011544`·`130548`·`005538`·`014558`) 구현의 회귀 방지라는 단일 목표와 검증 파이프라인 영향 경계 공유 / 폐기 대안: 각 선행 intent에 분산 포함(스코프 비대화) 또는 3개 별도 intent 분리
- D-02: `fast-check`는 devDependency로만 도입하고 `THIRD_PARTY_NOTICES.md`에 고지 — 근거: AGENTS.md §3 오픈소스 고지 및 §4-1 `shared` 런타임 무의존 유지 / 폐기 대안: 자체 랜덤 생성기 작성(축소(shrinking) 부재)
- D-03: 정적 가드는 `oxlint` `no-restricted-syntax` 또는 `scripts/verify-invariants.mjs` 확장 중 오탐·유지보수 비용이 낮은 방식을 spec에서 확정 — 근거: 기존 `pnpm lint` 파이프라인(`oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs`) 재사용 / 폐기 대안: 별도 ESLint 도입
- D-04: INT-20261206-005146 정합 — `innerHTML` 금지 가드에 단일 정제·직렬화 함수(예: `lib/layer-3d` 정제 모듈) 예외 경로를 spec에서 정의하고 퍼징 대상에 005146 복제 DOM allowlist 정제 함수 추가, CDP 메트릭 가드는 경고 모드 → 통계 축적 후 차단 2단계 도입 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), 005146 `srcdoc` HTML 문자열 복제 DOM과 정적 가드 충돌·초기 임계값 미확정 상태의 오탐 차단 방지 / 폐기 대안: 예외 없는 전면 금지, CDP 가드 즉시 차단 모드
- 참조: `package.json` `lint` 스크립트(`oxlint && node scripts/verify-invariants.mjs && node scripts/verify-docs.mjs`)
- 참조: `scripts/verify-invariants.mjs` 기존 불변식 검사 스크립트
- 참조: `.oxlintrc.json` 린트 규칙 설정
- 참조: `THIRD_PARTY_NOTICES.md` 오픈소스 라이선스 고지 파일
- 범위 밖·전제: 선행 보안/성능 기능 자체의 구현(`011544`·`130548`·`005538`·`014558`)은 각 해당 intent 소관이며, 본 intent는 회귀 방지 자동화 가드레일 구축만 담당한다.
- 환경·재현: macOS(zsh), Node `>=22.12`, `pnpm@10.26.1`, 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`.
- 인계 지시: 선행 intent(`011544`·`005538`·`130548`·`014558`) 구현 상태 확인 후 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 산출하고, 퍼징 → 정적 가드 → 성능 회귀 계측 순으로 구현한다. Tier 산정은 `zAgent-code-planner`.
- 관련 intent: INT-20261206-011544, INT-20261206-130548, INT-20261206-005538, INT-20261204-014558, INT-20261206-005146

## 미해결 질문 (Open questions)
- [x] 정적 보안·성능 가드(데몬 요청 경로 `*Sync` fs 금지·`innerHTML` 금지·토큰/코드 `timingSafeEqual` 강제)의 구현 위치 — `oxlint` `no-restricted-syntax` vs `scripts/verify-invariants.mjs` AST/패턴 검사(spec에서 확정). → 답변: spec §10 (2026-12-06)
- [x] 데몬 이벤트 루프 지연 p99 임계값(ms)과 Playwright CDP `Performance.getMetrics` JSHeap/LayoutDuration 회귀 임계값 — 로컬/CI 기준 실측 후 spec에서 확정. → 답변: spec §10 (2026-12-06)

## 작업 (Tasks)
- [x] T-01 [P2] `fast-check` 도입(`THIRD_PARTY_NOTICES.md` 고지) 및 `isWithinRoot`·`bundler-path-normalizer`·`sanitizeStyleRequest` Property-based 퍼징 테스트 추가 (2026-12-08)
- [x] T-02 [P2] 정적 보안·성능 가드 강화(요청 경로 `*Sync` fs 금지·`innerHTML` 금지·`timingSafeEqual` 강제) (2026-12-08)
- [x] T-03 [P2] 성능 회귀 계측 가드(데몬 `monitorEventLoopDelay()` p99 단언 + `014558` E2E 확장용 Playwright CDP `Performance.getMetrics` 계측) (2026-12-08)

## 결과
- `fast-check@4.11.0`(MIT) 도입 + Property-based 퍼징 4종(대상당 1,000건·고정 시드 `20261206`)과 정적 가드 3종(`scripts/verify-invariants.mjs` 단일 확장, 가드 테스트 15건)을 `pnpm lint`에 연결.
- 테스트 1,399건·퍼징 4,000건·E2E(core 31·ui-shadcn 13) 통과, 데몬 p99 `9.7~10.5ms`(예산 50ms)·CDP warn `heapDelta≈2.0MB`/`layoutDelta≈0.001s` 실측, 정합성 `필수(하드)` 2-pass `PASS_WITH_NOTES`(차단 결함 0건, 커밋 `6f83e64`).
- 상세: [result.md](result.md)
