# Result: 개발 서버 빌드 타임 data-source 속성 주입 Vite 플러그인 및 1순위 소스 매핑 연동
- Intent: [INT-20261215-140845](intent.md) | 완료일: 2026-12-15 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `@csspicker/shared` `SourceResolutionSchema`에 `'dataSource'` 및 `isSafeRelativeSourcePath`를 추가(`INT-20261204-014556` §6.1.1 선행 갱신)하고, 신규 `@csspicker/vite-plugin`(`packages/vite-plugin`, `apply: 'serve'`, `enforce: 'pre'`, `@babel/parser@7.29.17`·`@babel/traverse@7.29.18`·`magic-string@1.4.5`)으로 원본 무수정 메모리 JSX `data-source` 속성 주입을 구현했다.
- `@csspicker/extension` `resolveReactTarget`에 `el.closest('[data-source]')` 1순위 조회 및 기존 React Fiber 폴백을 연동하고, `@csspicker/daemon` `change-pipeline` 4종 회귀 테스트와 루트 거버넌스(`THIRD_PARTY_NOTICES.md`·`.oxlintrc.json`·`scripts/verify-invariants.mjs`)를 동기화했다.
- 전체 모노레포 검증(`oxlint`·`lint:invariants` 16/16·`format:check` 444 files·`typecheck` 5/5·`test` 186 files / 1,540 tests·`build` 5/5·Playwright Chromium Vite 8.4.1 dev + React 19.3.1 실브라우저 DOM 7/7) 및 정합성 게이트 `필수(하드)` 2-pass(Pass 1 `PASS_WITH_NOTES` + Pass 2 `PASS`)를 통과했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.1.1 `SourceResolution` enum에 `'dataSource'` 선행 반영 |
| `packages/shared/src/schemas/source-location.ts` | 수정 | `SourceResolutionSchema`에 `'dataSource'` 추가 |
| `packages/shared/src/normalize/source-location-format.ts` | 수정 | `isSafeRelativeSourcePath` 경로 방어 유틸 추가 |
| `packages/shared/src/index.ts` | 수정 | `isSafeRelativeSourcePath` 재export |
| `packages/shared/src/schemas/react-target.test.ts` | 수정 | `SourceResolutionSchema` 5종 옵션 검증 갱신 |
| `packages/shared/src/normalize/source-location-format.test.ts` | 수정 | `isSafeRelativeSourcePath` 경로 방어 단위 테스트 추가 |
| `packages/vite-plugin/package.json` | 신규 | `@csspicker/vite-plugin` 패키지 매니페스트(`@babel/parser@7.29.17`, `@babel/traverse@7.29.18`, `magic-string@1.4.5`) |
| `packages/vite-plugin/tsconfig.json`, `tsconfig.build.json`, `vitest.config.ts` | 신규 | TypeScript(NodeNext) 및 Vitest 설정 |
| `packages/vite-plugin/src/index.ts`, `src/transform-jsx.ts` | 신규 | Vite 플러그인(`apply: 'serve'`, `enforce: 'pre'`) 및 JSX `data-source` AST 메모리 변환·`relPath` 방어 |
| `packages/vite-plugin/src/index.test.ts`, `src/transform-jsx.test.ts` | 신규 | 플러그인 훅·JSX 변환·Fragment 제외·경로 방어 단위 테스트 |
| `packages/extension/lib/fiber/resolve-react-target.ts` | 수정 | `el.closest('[data-source]')` 1순위 조회·파싱·경로 방어 및 기존 Fiber 폴백 연동 |
| `packages/extension/lib/fiber/resolve-react-target.test.ts` | 수정 | `data-source` 1순위 매핑 및 부정형/미존재 폴백 단위 테스트 추가 |
| `packages/extension/lib/main-world/install.test.ts`, `lib/pick/run-pick.test.ts` | 수정 | `source: 'dataSource'` pick·edit-context 연동 회귀 테스트 추가 |
| `packages/daemon/src/pipeline/change-pipeline.test.ts` | 수정 | `source: 'dataSource'` 유입·SourceMap 스킵·경로 방어 4종 회귀 테스트 추가 |
| `THIRD_PARTY_NOTICES.md` | 수정 | `@babel/parser`, `@babel/traverse`, `magic-string` 제3자 라이선스 고지 추가 |
| `.oxlintrc.json` | 수정 | `packages/vite-plugin/src/**/*.ts` 린트 규칙 동기화 |
| `scripts/verify-invariants.mjs` | 수정 | `packages/vite-plugin` 불변량 스캔 대상 디렉터리 등록 |
| `pnpm-lock.yaml` | 수정 | `@csspicker/vite-plugin` 의존성 락파일 갱신 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 (Strict) 설계·계약 선행 갱신 및 다층 `relPath` 방어 명세 수립 |
| 정적 분석·린트 | Pass | `oxlint` Exit 0, `pnpm lint:invariants` Exit 0 (16/16), `pnpm format:check` Exit 0 (444 files), `pnpm typecheck` Exit 0 (5/5) |
| 단위·통합 테스트 | Pass | `pnpm test` Exit 0 (186 files / 1,540 tests), `pnpm build` Exit 0 (5/5, `[verify-manifest] ok`) |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Playwright Chromium(`@playwright/test@1.65.2`) Vite 8.4.1 dev + React 19.3.1 실브라우저 DOM 7개 요소 100% 일치·콘솔/페이지/네트워크 오류 0건 |
| 전역 배포(sync/Status)·인코딩 | Pass | 26개 파일 UTF-8 No BOM·순수 LF 확인 (전역 배포 경로 미포함) |
| 정합성 게이트 | 게이트: 필수(하드) / 근거: ① Tier 3 · ② 공개 계약 변경(@csspicker/shared SourceResolutionSchema) · ④ 보안(path traversal relPath 방어) / 방식: 2-pass (Pass 1 PASS_WITH_NOTES + Pass 2 PASS, 신규 결함 0건) / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS (2-pass: Pass 1 PASS_WITH_NOTES + Pass 2 PASS, 신규 결함 0건) | 비차단 NOTE: `node scripts/verify-docs.mjs`는 본 intent 및 `INT-20261204-014556` 위반 0건이며, 무관한 기존 `planned` intent 4건의 `r4` 8건은 범위 밖으로 미수정 유지 |

## 잔여 리스크 및 후속
- 후속 intent 후보: `INT-20261215-140847`(Dev Server 자동 래핑 `npx` Zero-Config 배포), 기존 `planned` intent 4건의 `verify-docs` `r4` 8건 별도 정리
- 알려진 제약: 1차 범위는 Vite + React(`.tsx`/`.jsx`) 개발 서버(`apply: 'serve'`)로 한정되며 비-React 프레임워크 및 프로덕션 빌드는 범위 밖 / 롤백: `git checkout`으로 변경 파일 복구 및 `packages/vite-plugin` 제거

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` (미기록 — 커밋 단계에서 정리) · 커밋/PR: `- (미확정)`
