# Result: 통합 Spec 동기화·보안/계약 보완·도구 채택 및 역매핑 스파이크
- Intent: [INT-20261204-120552](intent.md) | 완료일: 2026-12-05 | Tier: 2 (계획 판정 — 정합성 게이트 `필수(하드)` 적용) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- ①②③ spec/plan 정합화(T-03~T-05), 가드레일·문서 검사(T-06, `scripts/verify-invariants.mjs`·`scripts/verify-docs.mjs`), 6매트릭스 역매핑 스파이크(T-07, mapped 6/6·ground truth 6/6), ① §6.6.2·도구 채택 확정(T-08)을 커밋 `3e5138b`(main, v`0.1.9`)로 완료했다.
- `stacktrace-parser`·`css-tree`는 미채택(자체 파서 유지, `css-tree` gzip +55KB > 50KB), 프로덕션 `next start`는 `unmapped` 종결이며 ① `INT-20261204-014556` T-10(역매핑 갭 보정)도 완료했다.
- 검증: `pnpm lint`/`typecheck`/`test`(621건)/`build`/`format:check` Exit 0, `verify-invariants`·`verify-docs`(±`--include-done`) Exit 0, 정합성 게이트 `필수(하드)` 2-pass 최종 `PASS_WITH_NOTES`.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `scripts/verify-invariants.mjs` | 신규 | `no-process-cwd`(테스트 제외)·`no-duplicate-shared-schema`(테스트 포함) 불변식 검사 |
| `scripts/verify-docs.mjs` | 신규 | `updated_at` 동기·금지 패턴(ID 단위 allowlist)·교차 참조·줄번호·엔드포인트 레지스트리 검사 |
| `.oxlintrc.json` | 수정 | `overrides` 4종 `no-restricted-imports`(shared zod 전용·역방향 의존 금지·extension Node 내장 금지) |
| `package.json` | 수정 | `lint`=`oxlint && verify-invariants && verify-docs` 체인, `format`/`format:check`에 `scripts` 포함, `lint:docs` |
| `packages/daemon` | 수정 | Turbopack index map `FlattenMap`·`about://React/Server/` 래퍼·scheme 잔존 프레임 경고(014556 T-10) |
| `packages/extension` | 수정 | T-07 실측 스택 포맷 회귀 fixture 반영 |
| `docs/intent/` ①②③·`INDEX.md` | 수정 | 계약·현황 동기화, §6.6.2 확정, 도구 매트릭스 미채택 확정 |
| `spike-report.md` | 신규 | 6매트릭스 실측(설치 버전 고정·원시 샘플·mapped/ground truth·번들 수치) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | plan §1 Tier 2·§2 Step 0~6, Risk-First 순서 |
| 정적 분석·린트 | Pass | `pnpm lint` Exit 0 · `pnpm typecheck` Exit 0 · `pnpm format:check` Exit 0 · `verify-invariants` Exit 0 |
| 단위·통합 테스트 | Pass (621건) | `pnpm test` Exit 0 — shared 103 · daemon 352 · extension 132 · mcp-server 34 |
| 브라우저 검증(ego→Aside→Playwright) | Pass(T-07 스파이크) / 제품 E2E는 ③ 소관 | Playwright 1.65.2 6매트릭스 실측, `spike-report.md` |
| 전역 배포(sync/Status)·인코딩 | 미수행(전역 배포: ③ 소관) / Pass(인코딩) | 변경·신규 파일 BOM 0·CR 0·EOF 개행 |
| 정합성 게이트 | `필수(하드)` / 근거: ② `scripts/` 신규·`.oxlintrc.json` 실질 변경 · ④ 보안·인증(영속 토큰·`/pair` 1회용 코드) / 방식: 2-pass(1차 FAIL → 수정 → 2차 FAIL → 수정 → 최종 확인) / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES (범위 내 신규 결함 0, 비차단 NOTE는 `704eed6` 베이스라인 이력 인용) | 판정 리포트 |

## 잔여 리스크 및 후속
- 후속 intent 후보(F-1): Next Webpack 인라인 eval 맵 자동 연계, RSC 서버 라인 좌표, Turbopack 프로덕션 빌드. ②③ 작업은 `INT-20261204-014557`·`INT-20261204-014558` 소관.
- 알려진 제약: 프로덕션 `next start`는 React가 `_debugStack`을 제거해 역매핑 불가(`unmapped`) / 롤백: `git revert 3e5138b` 후 `pnpm install && pnpm build`.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/` 미존재) · 커밋: `3e5138b`
