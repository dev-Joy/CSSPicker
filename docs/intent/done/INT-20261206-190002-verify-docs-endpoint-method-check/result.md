# Result: verify-docs 규칙 5(endpoint-registry) METHOD /path 비교 보강
- Intent: [INT-20261206-190002](intent.md) | 완료일: 2026-12-06 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `scripts/verify-docs.mjs` 규칙 5(`endpoint-registry`)의 기준 레지스트리 등록 및 대조 키를 `/path`에서 `METHOD /path`로 보강하고, 순수 헬퍼 4종(`normalizePath`, `normalizeEndpoint`, `extractRegisteredEndpoints`, `findEndpointViolations`) named export 및 `main()`·CLI 진입 가드를 적용했다(T-01~T-03 완료).
- Node 내장 `node:test` 기반 회귀 테스트 `scripts/verify-docs.test.mjs`(5개 테스트 케이스)를 신설해 동일 경로 미등재 메서드 검출·쿼리스트링 정규화·경로 파라미터·한 줄 다중 엔드포인트·`WS /ws` 제외·끝 구두점 제거를 자동 검증했다.
- `node --test`(5/5 Pass)·`verify-docs`(`r5=0`)·`oxlint`(381파일 0 errors)·`verify-invariants`(OK)·대상 2파일 `oxfmt --check`(Exit 0) 및 정합성 게이트 `필수(하드)` `2-pass` `PASS_WITH_NOTES`(Pass 1·Pass 2 신규 결함 0건)를 통과했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `scripts/verify-docs.mjs` | 수정 | 순수 헬퍼 4종 named export, 규칙 5 `METHOD /path` 비교 보강, `main()` 래핑 및 CLI 진입 가드 적용 |
| `scripts/verify-docs.test.mjs` | 신규 | `node:test` 기반 5개 회귀 테스트 케이스 작성 |
| `docs/intent/` | 수정/이동 | `INT-20261206-190002` 완료 전이(`active/` → `done/`), `result.md` 생성, `INDEX.md` 재작성 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 2 산정 · §2 Step 1~4 · §4 DoD |
| 정적 분석·린트 | Pass | `oxlint` 전체 381파일 0 errors, `verify-invariants` OK, `node scripts/verify-docs.mjs` `r5=0`, `--help`/`--warn-only`/절대경로 실행 Exit 0, 대상 2파일(`scripts/verify-docs.mjs`·`scripts/verify-docs.test.mjs`) `oxfmt --check` Exit 0 (전체 `verify-docs`/`pnpm lint` `r4=28` 및 `pnpm format:check` `packages/extension` 21건은 미수정 기존 베이스라인 기인 비차단) (`zAgent-code-tester` 원시 출력) |
| 단위·통합 테스트 | Pass | `node --test scripts/verify-docs.test.mjs` 5/5 Pass(Exit 0) (`zAgent-code-tester` 원시 출력) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: 비F-E — Node 문서 검증 스크립트 변경) | `plan.md` §4 DoD |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 대상 아님 — 저장소 `scripts/` 및 `docs/intent/` 변경) / Pass(인코딩 UTF-8 No BOM·순수 LF) | 오케스트레이터 실행 로그 |
| 정합성 게이트 | `필수(하드)` / 근거: ② `[배포·계약 자산 경로](scripts/verify-docs.mjs)` 실질 스크립트 변경 / 방식: `2-pass` / 미검증: 해당 없음 | 오케스트레이터 §A 게이트 판정 기록 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 2-pass 판정 — Pass 1·Pass 2 모두 신규 결함 0건; 비차단 근거: 전체 `verify-docs`/`pnpm lint` `r4=28` 및 `pnpm format:check` `packages/extension` 21건은 미수정 기존 베이스라인 기인 |

## 잔여 리스크 및 후속
- 후속 intent 후보: - (해당 사항 없음)
- 알려진 제약: 본 Intent 외 기존 문서의 `verify-docs` `r4=28` 베이스라인 경고 및 미수정 `packages/extension` 21건의 `pnpm format:check` 이슈가 별도 존재함 / 롤백: `git checkout -- scripts/verify-docs.mjs && rm -f scripts/verify-docs.test.mjs`

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재) · 커밋/PR: - (미확정)
