# Result: 요청 경로 동기 fs 잔여 2건 비동기화 (linux /proc·manual-bindings)

- Intent: [INT-20261208-235226](intent.md) | 완료일: 2026-12-09 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약

- `linux.ts`의 `/proc` 스캔·`readProcCwd`와 `manual-bindings.ts`의 디렉터리 검증·부팅 로드·`set()`을 비동기로 전환하고, 호출부(`PUT /project-roots`·`startDaemon` 팩토리)를 `await`로 정합화했다.
- `FsDeps`에 비동기 `readlink`를 추가하고(`AsyncFsDeps` 6종) `SYNC_FS_ALLOWLIST`를 9→7로 축소, `verify-invariants.test.mjs` 기대 목록·테스트명을 7건으로 동기화했다.
- AC-6 p95 실측: `set()` 300회 기준 변경 후 p95 0.357~0.416ms(절대 1ms 미만, `await` 경계 hop 비용 +0.04~0.10ms) — 목표치 신설 없음(NFR-4).

## 변경 산출물

| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/daemon/src/fs-deps.ts` | 수정 | 비동기 `readlink` 추가(`nodeFsDeps`는 `node:fs/promises`), `AsyncFsDeps` Pick 6종 확장, 동기 11종 표면 유지 |
| `packages/daemon/src/fs-deps.test.ts` | 수정 | `nodeFsDeps.readlink` 심볼릭 링크 실측 단언 추가 |
| `packages/daemon/src/root/os-adapters/linux.ts` | 수정 | `procScanPid`·`readProcCwd` async 전환, fs Pick을 `readFile`·`readdir`·`readlink` 비동기 3종으로 교체, 호출부 `await` |
| `packages/daemon/src/root/os-adapters/linux.test.ts` | 수정 | fs mock을 async 함수로 전환 |
| `packages/daemon/src/root/os-adapters/index.ts` | 수정 | `CreateCwdQueryOptions.fs` Pick을 비동기 3종으로 동기화 |
| `packages/daemon/src/root/os-adapters/index.test.ts` | 수정 | 예외 강등 mock을 async 함수로 전환 |
| `packages/daemon/src/root/os-adapters/wsl.ts` | 수정 | WSL 데몬 cwd 조회 의존성 Pick을 비동기 3종으로 동기화 |
| `packages/daemon/src/root/os-adapters/wsl.test.ts` | 수정 | `noProcFs`·`readlink` mock을 async 함수로 전환 |
| `packages/daemon/src/root/manual-bindings.ts` | 수정 | `resolveExistingDirectory`·부팅 로드·`set()` async 전환, `createManualBindingStore` async 팩토리 |
| `packages/daemon/src/root/manual-bindings.test.ts` | 수정 | 팩토리·`set` 호출 `await` 정합화 |
| `packages/daemon/src/root/project-root-resolver.test.ts` | 수정 | 팩토리 2곳·`manual.set` 3곳 `await` 정합화 |
| `packages/daemon/src/pipeline/change-pipeline.test.ts` | 수정 | 팩토리 3곳·`manual.set` 4곳 `await` 정합화 |
| `packages/daemon/src/cache/file-content-cache.test.ts` | 수정 | `AsyncFsDeps` mock에 `readlink` 추가(타입 오류 해소) |
| `packages/daemon/src/routes/project-roots.ts` | 수정 | `deps.projectRoots.set(...)`에 `await` 추가, `null` 400 분기 유지 |
| `packages/daemon/src/server.ts` | 수정 | `createManualBindingStore(...)`에 `await` 추가 |
| `scripts/verify-invariants.mjs` | 수정 | `SYNC_FS_ALLOWLIST`에서 `linux.ts`·`manual-bindings.ts` 제거(9→7) |
| `scripts/verify-invariants.test.mjs` | 수정 | 테스트명·기대 목록·단언을 7건으로 동기화 |

## 검증 결과

| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 3 산정·§2 Steps 1–10 (오케스트레이터 Tier 판정 근거) |
| 정적 분석·린트 | Pass | `pnpm lint` Exit 0 · `pnpm typecheck` Exit 0 · `pnpm build` Exit 0 · `pnpm format:check` Exit 0(407 files) · `node scripts/verify-invariants.mjs` 위반 0건·allowlist 7건 · `rg -n "Sync" packages/daemon/src/root/os-adapters/linux.ts packages/daemon/src/root/manual-bindings.ts` 0건 (`zAgent-code-tester` 원시 출력) |
| 단위·통합 테스트 | Pass | `pnpm --filter @csspicker/daemon test` Exit 0 (51 files / 508 tests) · `pnpm test` Exit 0 (1,402: shared 159 / daemon 508 / extension 690 / mcp 45) · `node --test scripts/verify-invariants.test.mjs` 15 pass 0 fail · `pnpm test:e2e:core` 31 passed (1.1m) (`zAgent-code-tester` 원시 출력) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: 비F-E — 데몬 내부 fs 계층·가드 스크립트 변경으로 브라우저 UI 무영향) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: `~/.zAgentSet` 배포 자산 sync 단계 없음) / 인코딩: 대상 문서 CR 0·UTF-8 No BOM 확인 | 오케스트레이터 실행 로그·본 회차 `grep -c $'\r'` 결과 |
| 정합성 게이트 | `필수(하드)` / 근거: ② `scripts/verify-invariants.mjs` allowlist 9→7 실질 규칙 변경 + ③ Tier 3 / 방식: 2-pass + 수정 2회차 재판정(1차 `PASS_WITH_NOTES`, 2차 반증 `FAIL` → 수정 → 최종 `PASS`) / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS(최종) — 1차 `PASS_WITH_NOTES` → 2차 반증 `FAIL`(D-1 spec §7 오서술, D-2 `result.md` 부재) → 수정 2회차 후 재판정 `PASS` | 판정 리포트 요약 |

- 정합성 2차 지적 해소: D-1 → spec §2·§7·§9·intent 전제 문구 정정 및 가드 주석 교정, D-2 → 본 문서 생성과 `## AC-6 실측 기록` 수록으로 해소(수정 2회차).

## AC-6 실측 기록 (p95)

- **절차**: `packages/daemon/dist`를 직접 import → 임시 home 디렉터리 + 디렉터리 20개 + origin 20개 준비 → `ManualBindingStore.set()` 300회(워밍업 50회 폐기, `persist()` 포함 = `PUT /project-roots` 코어 경로) → p50/p95/max 산출, 3회 반복.
- **baseline** (HEAD 원문 재현, 3회): p50 0.211 / 0.227 / 0.237ms, p95 0.314 / 0.315 / 0.316ms, max 0.548 / 0.694 / 0.786ms.
- **변경 후** (3회): p50 0.238 / 0.248 / 0.265ms, p95 **0.357 / 0.369 / 0.416ms**, max 0.520 / 0.827 / 0.860ms.
- **해석**: 절대 1ms 미만이며 `await` 경계 hop 비용(+0.04~0.10ms)에 해당한다. NFR-4에 따라 목표치를 신설하지 않았다(처리량 개선이 아니라 이벤트 루프 블로킹 제거가 목적 — spec §9).
- **`/proc` 스캔 p95 미측정**: 검증 환경(darwin)에 `/proc` 부재(`ENOENT: /proc/net/tcp`)로 실측 불가 — 인프라 제약 사유 기록. 대체 증거는 `linux.test.ts` mock 기반 스캔·예산 분기 테스트.

## 잔여 리스크 및 후속

- 후속 intent 후보: `runtime-file.ts`의 동기 쓰기 5종(`ensureRuntimeDir`의 `mkdirSync`·`chmodSync` + `writeFileSync`·`chmodSync`·`renameSync`)이 `set()`(`manual-bindings.ts:122`)→`persist()`(`:78-90`) 경유로 `PUT /project-roots` 요청 경로에 잔존 — 본 intent Out-of-scope(spec §2·§7).
- 알려진 제약:
  - async `set()`의 `await` 창에서 동시 `DELETE`가 끼면 set/DELETE 순서가 역전될 수 있다(파일은 항상 원자적·유효하며 동시성 순서 계약은 없음).
  - TOCTOU 창이 wall-clock 기준 소폭 확대된다(실패는 모두 `catch→null` 수렴, 해석 시점 `project-root-resolver.ts` `realDirectory()` 재검증).
  - 가드 정규식 한계(변수 별칭·개행 분리 호출 미탐)는 변경 전과 동일(spec §9 R-2).
- 롤백: `git checkout -- packages/daemon/src scripts/verify-invariants.mjs scripts/verify-invariants.test.mjs`(가드 축소가 마지막 단계이므로 allowlist 9건 복원이 최소 롤백).

## 참조

- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 부재) · 커밋/PR: `d17bb44`
- 브랜치·커밋: `kjuhee-dev-20261209-0121/0312-daemon-request-sync-fs-async` / `d17bb44`
