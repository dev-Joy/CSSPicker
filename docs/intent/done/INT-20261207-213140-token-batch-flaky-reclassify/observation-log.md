# 관측 기록: token-batch E2E flaky 재발 관측 (INT-20261207-213140)

- Intent: [INT-20261207-213140](intent.md) | Spec: [spec.md](spec.md) §4 FR-2~FR-5
- 절차: `e2e/README.md` 「token-batch flaky 재발 관측 (INT-20261207-213140)」
- 종료 조건: 전체 스위트(`pnpm test:e2e`) 회차에서 token-batch **연속 5회(N=5)** 통과 시 종료 → `result.md`에 "flaky 미재현 종료(5회 연속 통과, 회차 범위·증거)" 기록. 재발 시 카운트 0 초기화 후 spec FR-6·FR-7 진입.
- `카운트` 값: `카운트 n/5` | `무효(stale)` | `참고(단독)` | `재발` (회차 0은 `사전 기록`, 카운트 대상 아님)
- 원시 로그·스크린샷은 커밋하지 않고 저장소 밖 보관 경로만 기록한다(spec D-S1). 발췌 전 페어링 토큰 유사 문자열 부재를 확인한다.

## 회차 기록

| 회차 | 일시 | 명령(전체/단독) | HEAD·dirty | 빌드 최신성 | token-batch 결과(소요) | 실패 지점·Received | 증거 보관 경로 | 카운트 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 0-1 | 2026-12-07 20:54 | `pnpm test:e2e`(전체), 실행 번호 36 | 미기록 | 미기록 | ✘ (11.7s) / 스위트 31 passed / 5 failed (2.3m) | `token-batch.spec.ts:26:65` `Error: expect(locator).toBeVisible() failed`, `Error: element(s) not found` / 원인: 미분류 | 로그 `/private/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/opencode/verify-e2e-full.log`(임시, 영속 미보장) / 아티팩트: 유실(2차 실행이 덮어씀) | 사전 기록 |
| 0-2 | 2026-12-07 21:03 | `pnpm test:e2e`(전체), 실행 번호 36 | 미기록 | 미기록 | ✘ (11.6s) / 스위트 34 passed / 2 failed (1.5m) | `token-batch.spec.ts:27:65` `Received string:    "기존 토큰 유지 권장: var(--container-3xl) (48rem)"`, locator resolved to `<p data-authored-token-hint="true" ...>` / 원인: 미분류 | 로그 `/private/var/folders/wn/nwdc6w8s6jvdlddhdrgq9clw0000gn/T/opencode/verify-e2e-full-run2.log`(임시, 영속 미보장) / 아티팩트: `e2e/.artifacts/ui-token-batch-토큰-힌트와-2건-배치-전송이-동작한다-ui-shadcn/`(다음 실행 시 덮어쓰기 대상) | 사전 기록 |
| 1 | 2026-12-08 12:45 | `pnpm test:e2e`(전체), 실행 번호 36(직전 35 `security.spec.ts:31`) | `5cb3abc` · clean(0) | fresh — `pnpm build` exit 0(12:45:16~18) 후 globalSetup preflight 통과 | ✓ (1.9s) / 스위트 36 passed / 0 failed (1.1m) | — | 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124522.log`(임시, 영속 미보장) | 카운트 1/5 |
| 2 | 2026-12-08 12:46 | `pnpm test:e2e`(전체), 실행 번호 36(직전 35 `security.spec.ts:31`) | `5cb3abc` · dirty 1(`observation-log.md`만, 빌드 입력 아님) | fresh — 회차 1과 동일 산출물, globalSetup preflight 통과 | ✓ (2.0s) / 스위트 36 passed / 0 failed (1.1m) | — | 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124645.log`(임시, 영속 미보장) | 카운트 2/5 |
| 3 | 2026-12-08 12:48 | `pnpm test:e2e`(전체), 실행 번호 36(직전 35 `security.spec.ts:31`) | `5cb3abc` · dirty 1(`observation-log.md`만, 빌드 입력 아님) | fresh — 회차 1과 동일 산출물, globalSetup preflight 통과 | ✓ (1.9s) / 스위트 35 passed / 1 failed (1.1m) — 동반 실패(카운트 무관): 17 `[isolation] isolation.spec.ts:82:12` `AssertionError: The expression evaluated to a falsy value` (`claimedBItem.verification?.resolvedFile !== undefined`) | — | 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124758.log` / isolation 아티팩트 사본 `${TMPDIR}csspicker-flaky/obs/isolation-r3/`(임시, 영속 미보장) | 카운트 3/5 |
| 4 | 2026-12-08 12:49 | `pnpm test:e2e`(전체), 실행 번호 36(직전 35 `security.spec.ts:31`) | `5cb3abc` · dirty 1(`observation-log.md`만, 빌드 입력 아님) | fresh — 회차 1과 동일 산출물, globalSetup preflight 통과 | ✓ (1.9s) / 스위트 34 passed / 2 failed (1.3m) — 동반 실패(카운트 무관): 25 `[monorepo] symlink.spec.ts:72:33` `Error: expect(received).toContain(expected)` Expected `"ambiguous"` / Received array `["exact", "anchored"]`; 26 `[ui-shadcn] daemon-429-notices.spec.ts:40` `hoverPickTarget`(`e2e/support/ui.ts:278:6`) `Timeout 10000ms exceeded while waiting on the predicate` | — | 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-124917.log` / 동반 실패 아티팩트 사본 `${TMPDIR}csspicker-flaky/obs/r4/`(임시, 영속 미보장) | 카운트 4/5 |
| 5 | 2026-12-08 12:50 | `pnpm test:e2e`(전체), 실행 번호 36(직전 35 `security.spec.ts:31`) | `5cb3abc` · dirty 1(`observation-log.md`만, 빌드 입력 아님) | fresh — 회차 1과 동일 산출물, globalSetup preflight 통과 | ✓ (1.9s) / 스위트 36 passed / 0 failed (1.1m) | — | 로그 `${TMPDIR}csspicker-flaky/obs/e2e-20261208-125045.log`(임시, 영속 미보장) | 카운트 5/5 |

- 불일치 병기(spec §7 E-7): intent.md는 "전체 2회 중 1회 실패(:27)·1회 통과"로 기록하나, 보존 로그 2건은 모두 실패(1차 `:26`, 2차 `:27`)다. 위 회차 0은 로그 원문 기준으로 등재했다.
