# Result: 자동화 보안 퍼징·정적 가드 및 성능 회귀 계측 가드레일 도입
- Intent: [INT-20261206-145500](intent.md) | 완료일: 2026-12-08 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- Property-based 퍼징 4종(대상당 `numRuns 1000`·고정 시드 `20261206`)과 정적 가드 3종(`scripts/verify-invariants.mjs` 단일 확장, 가드 자체 회귀 테스트 15건)을 `pnpm lint` 파이프라인에 연결했다.
- 데몬 이벤트 루프 p99 예산 가드(50ms×`CSSPICKER_PERF_BUDGET_SCALE`)와 Playwright CDP `Performance.getMetrics` 2단계(경고 기본 / `CSSPICKER_CDP_PERF_ENFORCE=1` 차단) 가드를 추가해 성능 회귀를 자동 계측한다.
- 전수 검증(테스트 1,399건·퍼징 4,000건·E2E)과 정합성 게이트 `PASS_WITH_NOTES`로 마감하고 커밋 `6f83e64`로 기록했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `package.json` | 수정 | 루트 devDependency `fast-check@4.11.0` 추가, `lint:invariants` 체인에 가드 테스트(`node --test`) 선행 연결 |
| `pnpm-lock.yaml` | 수정 | `fast-check` 및 전이 의존성 잠금 반영 |
| `THIRD_PARTY_NOTICES.md` | 수정 | `fast-check`(MIT) 라이선스 고지 1줄 추가 |
| `packages/shared/src/testing/fuzz.ts` | 신규 | 퍼징 공통 러너(고정 시드 `20261206`·`CSSPICKER_FUZZ_RUNS`/`CSSPICKER_FUZZ_SEED` 오버라이드) |
| `packages/shared/src/normalize/style-request.fuzz.test.ts` | 신규 | `sanitizeStyleRequest` 제어·Zero-Width·유니코드 퍼징 |
| `packages/daemon/src/path/path-candidates.fuzz.test.ts` | 신규 | `isWithinRoot` 경로 탈출·UNC·대소문자 퍼징 |
| `packages/daemon/src/path/bundler-path-normalizer.fuzz.test.ts` | 신규 | `normalizeBundlerPath` 구분자·`..`·NUL 퍼징 |
| `packages/extension/lib/layer-3d/dom-sanitizer.fuzz.test.ts` | 신규 | allowlist 정제 3함수 복제 DOM 퍼징(D-04 예외 모듈) |
| `scripts/verify-invariants.mjs` | 수정 | 정적 가드 3종 추가 — `no-daemon-request-sync-fs`(allowlist 9)·`no-inner-html`(`stage-srcdoc.ts` 1파일 예외)·`require-timing-safe-token-compare` |
| `scripts/verify-invariants.test.mjs` | 신규 | 가드 양성/음성 회귀 테스트 15건 |
| `packages/daemon/src/routes/changes.perf.test.ts` | 신규 | `monitorEventLoopDelay` p99 ≤ 50ms×`CSSPICKER_PERF_BUDGET_SCALE` 단언 |
| `e2e/support/perf-cdp.ts` | 신규 | Playwright CDP `Performance.getMetrics` 계측 헬퍼(JSHeap 15MB·LayoutDuration 0.5s) |
| `e2e/tests/ui/cdp-perf-guard.spec.ts` | 신규 | CDP 성능 가드 2단계(경고 기본 / `CSSPICKER_CDP_PERF_ENFORCE=1` 차단) 스펙 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 (Tier 3 산정·교차 검증) | plan.md §1 Tier 3 근거, spec.md §6 구현 방식 확정 |
| 정적 분석·린트 | Pass | `pnpm lint`·`format:check`·`typecheck`·`typecheck:e2e`·`verify-docs` 전부 Exit 0(`zAgent-code-tester` 원시 출력) |
| 단위·통합 테스트 | Pass | `pnpm test` 1,399건 통과(shared 159 / daemon 505 / extension 690 / mcp-server 45), 퍼징 4,000건(4대상×1,000)·시드 재현 확인, `build` Exit 0 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `test:e2e:core` 31 passed(CDP 스펙 0건 수집), `--project=ui-shadcn` 13 passed(CDP 1건 수집), CDP warn `heapDelta≈2.0MB`/`layoutDelta≈0.001s`, enforce 재실행 통과·임계 초과 음성 Exit 1 |
| 전역 배포(sync/Status)·인코딩 | 해당 없음 | zAgentSet 배포 자산(`src/prompts/`·`scripts/sync.*` 등) 미변경 — 저장소 내부 변경 한정 |
| 정합성 게이트 | 필수(하드) / 근거: ② `scripts/` 실질 규칙 변경 + ④ 보안 퍼징·정적 가드 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) — 최종 `PASS_WITH_NOTES`, 차단 결함 0건 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 판정 리포트 요약(차단 결함 0건, 비차단 NOTE만 잔존) |

## 잔여 리스크 및 후속
- 후속 intent 후보: ① 요청 경로 잔여 동기 fs 부채 2건 비동기화 — `packages/daemon/src/root/os-adapters/linux.ts`(`/proc` 동기 스캔)·`packages/daemon/src/root/manual-bindings.ts`(`existsSync/statSync/realpathSync`, 사용자 승인 2026-12-08로 allowlist 유지) ② `isWithinRoot` 계약 강화(`..` 거부/`RealPath` 브랜딩 — 현재 realpath 문자열 비교 계약이라 `..` 미해석 입력 유입 시 위험) ③ `normalizeBundlerPath` NUL 거부(현재 NUL 보존, 소비처 `fs`가 `ERR_INVALID_ARG_VALUE`로 거부) ④ perf 가드 표본 하한·부하 구간 연장(`samples=1~2`로 p99 분해능 낮음 — 병렬 CPU 경합 시 `p99=75ms` 실패 관측, 격리 실행 5/5 통과).
- 알려진 제약: 정적 가드 최소 스캔 시간이 NFR-2 목표(≤1초) 미달(실측 약 3.7~4.2초, HEAD 베이스라인 3.6~3.7초로 본 변경 기인 아님)이며, 가드 미탐 한계(별칭 `const f = fs.readFileSync`, 호출명/`(` 개행, 문자열 조립, `Object.assign(el,{innerHTML})`)는 spec.md §9 R-2에 명문화했다. 롤백: `git revert 6f83e64`(또는 `git checkout 7990b09 -- package.json pnpm-lock.yaml THIRD_PARTY_NOTICES.md scripts/ packages/ e2e/`) 후 `pnpm install`.
- 경미 문서 드리프트 2건(plan.md §4 `15 tests`, spec.md §6.2 `.oxlintrc.json:1-98`)은 본 완료 전이에서 정정했다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: 저장소에 `docs/works/` 미운영 — `docs/intent/INDEX.md`로 완결) · 커밋/PR: `6f83e64` (브랜치 `kjuhee-dev-20261208-2336/2336-security-fuzz-guardrails`)
