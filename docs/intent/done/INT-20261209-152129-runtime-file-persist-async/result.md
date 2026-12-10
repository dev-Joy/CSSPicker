# Result: 요청 경로 동기 쓰기 잔존 — runtime-file.ts 영속 쓰기 비동기화

- Intent: [INT-20261209-152129](intent.md) | 완료일: 2026-12-10 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약

- `runtime-file.ts` 파일 전체를 `fs/promises`로 전환(원자성 순서 mkdir `0700` → chmod `0700` → tmp write `0600` → chmod `0600` → rename 유지, 실패 시 tmp 정리)하고 `SYNC_FS_ALLOWLIST`를 7→6으로 축소했다(Q-01).
- `loadOrCreatePairingToken`만 async 전환, `readPairingToken`은 동기 유지로 `token.ts`는 allowlist에 잔류했다(Q-02). `server.ts`·`pair-cli.ts` 호출부 `await` 반영.
- `project-roots` persist를 단일 Promise 체인 직렬화 큐(실행 시점 메모리 스냅샷, last-write-wins)로 바꾸고 실패는 `logger.warn` + 200 응답을 유지했다(Q-03). 커밋 `bdb5a08`(20 files +719/−125), 릴리스 `74409f5` v0.1.137, main 머지 2026-12-10.

## 변경 산출물

| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/daemon/src/fs-deps.ts` | 수정 | `FsDeps`에 비동기 `writeFile`·`rename`·`chmod`·`mkdir`·`unlink` 표면 추가 |
| `packages/daemon/src/runtime-file.ts` | 수정 | 파일 전체 `fs/promises` 전환(원자성 순서 유지, 실패 시 tmp 정리) |
| `packages/daemon/src/token.ts` | 수정 | `loadOrCreatePairingToken` async 전환, `readPairingToken` 동기 유지 |
| `packages/daemon/src/server.ts` · `packages/daemon/src/pair-cli.ts` | 수정 | runtime-file·토큰 생성 호출부 `await` 반영 |
| `packages/daemon/src/root/manual-bindings.ts` | 수정 | persist 단일 Promise 체인 직렬화 큐(실행 시점 스냅샷), `delete()` `Promise<boolean>` |
| `packages/daemon/src/routes/project-roots.ts` | 수정 | `DELETE /project-roots` 라우트 async·`await` |
| `scripts/verify-invariants.mjs` · `scripts/verify-invariants.test.mjs` | 수정 | `SYNC_FS_ALLOWLIST` 7→6(`runtime-file.ts` 제거) 및 가드 테스트 기대값 동기화 |
| `packages/daemon/src/runtime-file.test.ts` · `root/manual-bindings.test.ts` · `routes/project-roots.test.ts` | 수정 | 실패 주입·호출 순서 단언·persist 실패/인터리빙·라우트 200+warn 회귀 테스트 추가 |
| `packages/daemon/src/server.test.ts` · `token.test.ts` · `pair-cli.test.ts` · `root/project-root-resolver.test.ts` | 수정 | async 전환에 따른 테스트 정합화 |
| `docs/intent/.../{intent,spec,plan}.md` · `docs/intent/INDEX.md` | 신규/수정 | planned→active 전이, spec.md·plan.md 추가, INDEX 갱신 |

## 검증 결과

| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 3 상향 산정, Q-01~Q-03 확정 결정 반영 |
| 정적 분석·린트 | Pass | `pnpm lint`·`pnpm typecheck`·`pnpm build` Exit 0, `format:check` 통과 (`zAgent-code-tester`) |
| 단위·통합 테스트 | Pass | `pnpm test` Exit 0 — shared 160 / daemon 519 / extension 906 / mcp-server 46 전부 통과; `e2e:core` 31/31(`pnpm e2e:setup` 선행). 실패 주입 EACCES·EPERM·ENOSPC·EXDEV·unlink 실패·mkdir EACCES, persist 실패·인터리빙·라우트 200+warn, 호출 순서 단언 mkdir `0700`→chmod `0700`→tmp write `0600`→chmod `0600`→rename |
| 성능(AC-10, p99 ms 전→후) | 기록 | PUT-seq 1.09–1.37→1.08–1.55, DELETE-seq 0.50–0.71→0.68–0.88, PUT-conc10 3.07–3.82→3.58–3.72, `changes.perf` p99 12.47→11.89–12.62(예산 50ms). PUT/DELETE 0.1~0.3ms 증가는 응답이 쓰기 완료를 대기하기 때문. 환경 darwin·Node 22, 로컬 반복 측정(측정 스크립트는 세션 임시 경로로 저장소 미보존) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: 비F-E — daemon·scripts 변경, UI 변경 0건) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 저장소 내부 변경으로 전역 배포 대상 아님) | 해당 없음 |
| 정합성 게이트 | 필수(하드) / 근거: ② `scripts/verify-invariants.mjs` 실질 변경, ④ 페어링 토큰·`0600` 비밀 파일 경로 / 방식: 2-pass + 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1차 FAIL(테스트 라벨 FR-04 오참조 → FR-8·AC-7 교정, 수정 루프 1/3) → 재판정 PASS → 2차 반증 PASS_WITH_NOTES(비차단 N-1·N-2) |

## 잔여 리스크 및 후속

- 후속 intent 후보: N-1 tmp 파일명 `${fileName}.${pid}.tmp` 고정 → 큐 밖 동일 프로세스 동시 호출 시 충돌 가능, 무작위 접미사 권장(비차단).
- 후속 intent 후보: N-2 `.catch` 내 `logger.warn` 예외 시 큐 rejected 고착(내부 로거라 가능성 낮음, 비차단).
- 알려진 제약: Windows ACL 순서는 코드 검토만, win32 실측 미수행. / 롤백: `git revert bdb5a08`.

## 참조

- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 미존재) · 커밋/PR: `bdb5a08`(구현), `74409f5`(릴리스 v0.1.137)
