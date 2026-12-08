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

- 불일치 병기(spec §7 E-7): intent.md는 "전체 2회 중 1회 실패(:27)·1회 통과"로 기록하나, 보존 로그 2건은 모두 실패(1차 `:26`, 2차 `:27`)다. 위 회차 0은 로그 원문 기준으로 등재했다.
