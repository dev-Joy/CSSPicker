# Result: E2E stale preflight 메시지 형식 개선
- Intent: [INT-20261208-135602](intent.md) | 완료일: 2026-12-08 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- stale 산출물 줄 표기를 `- <경로> (built <시각>)` → `- <경로> — built at <시각> (local)`로 1줄 변경해 Playwright가 해당 줄을 가짜 스택 프레임으로 재표시하는 혼동을 줄였다.
- 경로·시각 값과 stale 판정, 나머지 진단 문구(`newer source`·`build`·shared note)는 그대로 보존했고 코드·의존성·스크립트 추가 변경은 0건이다.
- 요구 FR-1~3 / AC-1~AC-5 / NFR-1~3은 전부 PASS이며, §A 정합성 게이트는 `조건부-실행` 1-pass `PASS_WITH_NOTES`(NOTE 3건 전부 비차단)다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `e2e/support/build-freshness.ts:138` | 수정 (1줄) | `` `- ${artifacts} (built ${formatLocalIso(...)})` `` → `` `- ${artifacts} — built at ${formatLocalIso(...)} (local)` `` |
| `docs/intent/active/INT-20261208-135602-e2e-stale-preflight-message-format/spec.md` §3·§6 | 수정 | 표기 초안을 구현 최종형(`— built at <시각> (local)`)으로 동기(정합성 NOTE-1 후속 조치) |
| 그 외 | 변경 없음 | 코드·의존성·스크립트·`packages/` 변경 0건 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 2 산정·§2 Step 1~6(설계 산출물 기록 기준) |
| 정적 분석·린트 | Pass | `pnpm typecheck:e2e` exit 0 / `npx oxfmt --check` 통과 / `grep -rn "(built " e2e/` → 0건 |
| 단위·통합 테스트 | Pass | `pnpm test:e2e:core` 21 passed (43.4s / 42.5s, 2회 — 1회는 stale 유도 복구 후) / formatter 단언(경로·시각 보존, `newer source`·`build`·shared note 불변) 통과 |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: Playwright 실제 러너/리포터의 표시 동작은 독립 확인되지 않아 저장소 내 파서 모델 정규식 실측으로 대체) | Playwright 1.65.2 프레임 정규식 실측: 산출물 줄 **NO MATCH**(개선), `newer source` 줄 MATCH(범위 밖) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 자산(`src/`·`scripts/`·`config/`·루트 래퍼) 변경 0건) | 변경 파일 `e2e/support/build-freshness.ts`·`spec.md` 2건 |
| 정합성 게이트 | 게이트 등급: `조건부-실행` / 판정 근거: 저위험 조건 ③ 미충족(FR 3건 + AC 5건 = 8건 > 3, `docs/intent/` 연계) / 검증 방식: `1-pass` / 미검증: 해당 없음 | 오케스트레이터 §A 판정 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES (NOTE 3건 전부 비차단·근거 기재) | 판정 리포트 요약 |

**AC-3 대체 검증 사유**: `e2e/support/**`를 실행하는 테스트 경로가 없다(루트 `test` = `pnpm -r test`는 패키지 4개만 실행, e2e에 vitest 설정 없음, `e2e/tsconfig.json` include는 타입체크 전용). 신규 루트 스크립트/Playwright `testMatch` 변경은 NFR-1(최소 변경·신규 의존성 금지)과 충돌하므로, Node 22 타입 스트리핑으로 실제 모듈을 import한 문자열 단언 + 실제 E2E 출력 관찰로 대체했다.

**실측 기록**
- 실제 stale 출력 원문: `- packages/daemon/dist/bin.js — built at 2026-12-08T15:03:47 (local)`
- 복구 확인: `git status --porcelain -- packages/` 무출력, daemon dist mtime > src mtime

## 잔여 리스크 및 후속
- 후속 intent 후보(등록하지 않음): `newer source:` 줄 말단 괄호 표기 정리(P3) · `e2e/support/*.test.ts` 실행 runner 배선 검토
- 알려진 제약: 프레임 오인 현상이 `newer source:` 줄로 이동(spec §2가 명시적으로 제외한 범위) — 혼동 완전 해소 아님
- 알려진 제약: Playwright 실제 러너/리포터의 표시 동작 미확인(저장소 내 파서 모델 기준 판정)
- 알려진 제약: 산출물 줄이 여전히 `(`…`)`로 끝나는 형태라 파서 휴리스틱 가정에 의존
- 롤백: `git revert 1098956`(해당 1줄 원복)

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(`docs/works/` 미존재) · 커밋/PR: 코드·spec `10989562ccd85b52fc8edc1fac433ce8ac9f91aa` (브랜치 `kjuhee-dev-20261208-1540/1540-e2e-stale-preflight-message`, 머지 커밋은 result.md 작성 시점 기준 미생성)
