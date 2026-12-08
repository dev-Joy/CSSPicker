# Result: 경로 판정 하드닝 — `..` 거부·RealPath 브랜딩·NUL 거부

- Intent: [INT-20261208-235227](intent.md) | 완료일: 2026-12-09 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `isWithinRoot`에 `..` 세그먼트 거부를 추가하고 `RealPath` 브랜드·`asRealPath()`를 도입해 프로덕션 13행/14호출·테스트 51행을 타입 강제로 전환했다.
- `normalizeBundlerPath`가 NUL을 3지점(raw 선검사·`classify` 진입부·HTTP project-relative 분기)에서 `null`로 거부하고, 퍼징 NUL 단언을 조건부에서 상시로 전환했다.
- 전 패키지 1,402 passed·E2E core 31 passed·lint/typecheck/build/format:check Exit 0, 정합성 `필수(하드)` 2-pass `PASS_WITH_NOTES`(신규 결함 0건)로 종결했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/daemon/src/path/path-candidates.ts` | 수정 | `RealPath` 브랜드·`asRealPath()`·로컬 `hasParentSegment()` 추가, `isWithinRoot` `..` 거부 및 두 인자 `RealPath` 좁힘 |
| `packages/daemon/src/path/bundler-path-normalizer.ts` | 수정 | NUL 3지점(raw·`classify` 진입부·HTTP project-relative) 검출 시 `null` 반환 |
| `packages/daemon/src/pipeline/change-pipeline.ts` | 수정 | `isWithinRoot` 호출 인자 `asRealPath()` 래핑(분기·비교 순서 불변) |
| `packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.ts` | 수정 | 2호출 `asRealPath()` 래핑 |
| `packages/daemon/src/root/project-root-resolver.ts` | 수정 | 2호출 `asRealPath()` 래핑 |
| `packages/daemon/src/isolation/workspace-isolation-filter.ts` | 수정 | 7호출 `asRealPath()` 래핑 |
| `packages/daemon/src/path/path-candidates.test.ts` | 수정 | AC-1 `..` 거부 8케이스 추가 + 31호출 `asRealPath()` 기계 래핑(기대값 불변) |
| `packages/daemon/src/path/path-candidates.fuzz.test.ts` | 수정 | `..` 거부·`..` 미포함 불변 속성 2종 신규 + 20호출 래핑 |
| `packages/daemon/src/path/bundler-path-normalizer.fuzz.test.ts` | 수정 | NUL 조건부 단언 → 상시 단언 전환, `'a\u0000b'` → `null`, `%00` 5케이스 추가 |

- `packages/shared` 변경 0건 — 브랜드 타입은 daemon `path` 모듈 내부 정의(`D-04`).

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 3 산정·§2 Steps 1~10 |
| 정적 분석·린트 | Pass | `pnpm lint`·`pnpm typecheck`·`pnpm build`·`pnpm format:check` Exit 0 (`zAgent-code-tester` 원시 출력) |
| 단위·통합 테스트 | Pass | `pnpm test` 전 패키지 **1,402 passed**(shared 159 / daemon 51 files·508 / extension 690 / mcp-server 45), 실패 0 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm test:e2e:core` **31 passed**(데몬 경로 판정 파급 회귀 0) |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 데몬 내부 모듈 변경으로 전역 배포 자산(`scripts/`·`config/`·루트 래퍼) 변경 없음) | `plan.md` §1 — `[배포·계약 자산 경로]` 변경 0건 |
| 정합성 게이트 | 필수(하드) / 근거: ④ 보안 경계 함수(경로 탈출 판정) 강화 + ③ `isWithinRoot` 시그니처·동작 계약 변경(브레이킹) / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES (2-pass — 1차 `PASS_WITH_NOTES`, 2차 반증 전용 `PASS_WITH_NOTES`, 신규 결함 0건) | 판정 리포트: NOTE-1 `spec §3`·`plan §5` 호출 합계 수치 오차 → 본 전이에서 `64행/65호출`로 교정 완료 |

## 잔여 리스크 및 후속
- 후속 intent 후보: `asRealPath(value: string)`가 문자열을 브랜딩할 수 있어 타입 강제는 암묵 전달만 차단한다 — 실질 방어선은 런타임 `..` 거부이며, 필요 시 산출 지점 단위 브랜드 전용 팩토리 분리를 검토한다.
- 알려진 제약: ① `%2e%2e`·`.. `·`...`는 `..` 세그먼트가 아니므로 미거부(의도, `spec §9 R-4`) ② `normalizeNonExistent`의 win32 드라이브 초과 경로 축약 특성은 동작 불변 / 롤백: `git revert 4f186bb` 후 `pnpm test` 재실행(브랜드만 되돌릴 때는 `asRealPath()` 래핑 유지·시그니처만 `string` 복원 — `plan.md` §2 Step 10).

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(순수 intent 관리 완결·커밋 이력으로 갈음) · 커밋/PR: `4f186bb` (브랜치 `kjuhee-dev-20261209-0121/0121-path-verdict-hardening`)
