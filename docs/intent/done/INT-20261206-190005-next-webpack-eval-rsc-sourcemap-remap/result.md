# Result: Next Webpack 인라인 eval 소스맵 자동 역매핑 및 RSC 서버 원본 라인 좌표 역매핑
- Intent: [INT-20261206-190005](intent.md) | 완료일: 2026-12-07 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 데몬에 `next-eval-sourcemap-resolver`를 신설해 Next Webpack 인라인 eval 소스맵과 RSC 서버 청크 소스맵을 `.next` 로컬 파일에서 자동 역매핑하고(projectRoot 경로 탈출·symlink 차단·루프백 전용 경계·요청 단위 공유 스캔 예산), `change-pipeline`에 2차 로컬 역매핑(`remapLocal`)을 연계했다.
- extension은 `pickClientUserFrame`·`stripServerFrameWrapper`·서버 프레임 폴백으로 RSC 서버 사용자 프레임을 선택하고, `014556` spec §6.6.2 좌표 획득 전략 표 2행을 동기화했다.
- 실 fixture `examples/next16-react19-antd5/.next/dev`에서 클라이언트·RSC 좌표 역매핑 일치를 확인하고 커밋 `edb2307`(main, v0.1.56)로 마무리했다. X-14 `test.fail` 제거는 `INT-20261204-014558`로 인계했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.ts` | 신규 | Next 15/16 eval·Webpack/Turbopack RSC 소스맵 로컬 역매핑, projectRoot 경로 탈출·symlink 차단, 스캔 예산(`budget?`·`maxScanEntries`), 캐시 값 `{map,mapFile}` |
| `packages/daemon/src/sourcemap/next-eval-sourcemap-resolver.test.ts` | 신규 | 역매핑·보안 경계·순환 symlink·예산·캐시 단위 테스트(478줄) |
| `packages/daemon/src/pipeline/change-pipeline.ts`·`change-pipeline.test.ts` | 수정 | `remapLocal` 2차 로컬 역매핑, `SCHEME_FRAME`에 `rsc` 추가, 요청 단위 공유 스캔 예산, debugInfo 실패·진입 조건 미충족 경고(AC-06·E-06) |
| `packages/daemon/src/server.ts` | 수정 | resolver DI |
| `packages/daemon/src/sourcemap/sourcemap-resolver.ts` | 수정 | `MAX_TEXT_BYTES` export·`parseSourceMapJson` 추출 |
| `packages/daemon/src/testing/sourcemap-server.ts` | 수정 | 테스트 헬퍼 `buildEvalChunk` 추가 |
| `packages/extension/lib/fiber/debug-stack-parser.ts`·`.test.ts` | 수정 | `pickClientUserFrame`·`stripServerFrameWrapper`·서버 프레임 폴백 |
| `packages/extension/lib/fiber/resolve-react-target.ts`·`.test.ts` | 수정 | `isUserLocation` 래퍼 제거 |
| `packages/extension/lib/main-world/source-key.ts` | 수정 | `pickClientUserFrame` 사용(기존 의미 보존) |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.6.2 좌표 획득 전략 표 2행(Next Webpack·RSC 서버) 동기화 |
| `package.json`·`VERSION`·`VERSION_HISTORY.md`·`CHANGELOG.md` | 수정 | 버전 v0.1.56 및 변경 이력 기록 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 2 산정 |
| 정적 분석·린트 | Pass | `pnpm typecheck`·`pnpm format:check`·`oxlint`·`node scripts/verify-invariants.mjs`(위반 0) Exit 0 (`pnpm lint` Exit 1은 범위 밖 `docs/intent/planned/INT-20261207-213140-token-batch-flaky-reclassify/spec.md:123 [no-line-ref]` 1건 기인, 본 intent 위반 0 — 비차단) |
| 단위·통합 테스트 | Pass | `@csspicker/daemon` 47 files / 458 tests pass, `@csspicker/extension` 98 files / 676 tests pass; 실 fixture `examples/next16-react19-antd5/.next/dev` 역매핑 일치(클라이언트 `plan-card.tsx` 13:10·9:10, RSC `page.tsx` 6:6·20:8·21:8·16:8) |
| 브라우저 검증(ego→Aside→Playwright) | 미수행(사유: Tier 2 — 브라우저 E2E는 Tier 3 전수 확인 대상, X-14 E2E는 `INT-20261204-014558` 인계) | 해당 없음 |
| 전역 배포(sync/Status)·인코딩 | 해당 없음(전역 배포 대상 아님) | 텍스트 파일 UTF-8 No BOM·LF 유지(`format:check` Exit 0) |
| 정합성 게이트 | `필수(하드)` / 근거: ④ 보안(브라우저 입력 기반 `.next` 로컬 파일 탐색의 projectRoot 경로 탈출·symlink 차단·루프백 전용 경계) / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 `§A` 판정 기록 — 수정 루프 2/3회 사용 후 3회차 1차·2차 모두 `PASS_WITH_NOTES` |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1회차 FAIL(AC-06 debugInfo 실패 경고 누락·순환 symlink 스캔 상한 우회 DoS·resolve 단위 예산·realpath 선호출) → 수정 / 2회차 FAIL(진입 조건 미충족 debugInfo 경고 누락 E-06·주석/테스트명 D-1/2/3 죽은 참조) → 수정 / 3회차 PASS_WITH_NOTES |

### spec 편차(승인)
- 비동기 `NextEvalFs`(요청 경로 비동기 규약), `sourceURL=[module]` React Refresh 예외, 캐시 값 `{map,mapFile}`, 2차 진입 조건 정리, Turbopack projectRoot 힌트 헬퍼 미구현(spec 선택 항목), `source-key.ts` `pickClientUserFrame`(기존 의미 보존), resolve 선택 인자 `budget?`·`maxScanEntries`(추가형), `bundler-path-normalizer.ts` 무수정.

## 잔여 리스크 및 후속
- 후속 intent 후보: `INT-20261204-014558` — X-14 `test.fail` 제거 필수(미제거 시 next-webpack E2E가 "예상 실패 통과"로 실패), 실제 dev 서버에서 RSC 좌표·체인 10노드 예산 실측. `e2e/tests/core/driver.resolution.spec.ts`는 본 intent에서 무수정. 권고: `z_skill_code_asset_indexer`로 daemon 인덱싱.
- 알려진 제약(비차단 NOTE): 공유 예산 소진 시 뒤쪽 체인 노드 5초 negative 캐시; 거대 단일 디렉터리 `readdir`는 예산 전 실행; 외부 `.js.map`만 갱신 시 TTL 60s 동안 이전 맵; 커스텀 `distDir` 미지원; 맨 `file://.next` unresolved 프레임 경고 비대칭(실입력 미도달); `readWorkspacePackageDirs` resolve마다 재실행; RSC 서버 좌표 이중 매핑은 정적 근거상 아님·런타임 미확정 / 롤백: `git revert edb2307` 후 `pnpm build`·데몬 재기동

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 디렉터리 없음) · 커밋/PR: `edb2307` (main, 버전 `0.1.56`)
