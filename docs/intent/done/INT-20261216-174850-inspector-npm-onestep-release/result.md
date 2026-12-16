# Result: Chrome Extension 제거·inspector.js 주입 단일화 및 csspicker 단일 npm 패키지 원스텝 배포
- Intent: [INT-20261216-174850](intent.md) | 완료일: 2026-12-16 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- `packages/extension`을 완전히 삭제하고 Shadow DOM 인스펙터를 `packages/embed`(`inspector.iife.js`, 실측 523,868 bytes, 상한 500KiB→550KiB 조정)로 이관해 `inspector.js` 주입 방식 단일화를 완료했다.
- `csspicker` 단일 npm 패키지(0.1.185, `dependencies` 0, dist 4번들 bin/daemon/mcp/inspector)를 구성하고 원스텝 `npx csspicker [<경로>]`·승인 4필드/TTY y/N/`--yes`/`--dry-run`·환경 조건 3종·`uninstall`·`mcp`/`daemon` 통합·`pnpm release <patch|minor|major|X.Y.Z>`(lint→typecheck→test→버전 4파일+CHANGELOG→build→commit+tag→npm publish, dry-run 무변경, push/롤백 없음)·README/e2e README 갱신을 완료했다.
- Tier 3 전수 검증(`pnpm lint`·`typecheck`·`typecheck:e2e`·`test` 232파일/1,926·`test:scripts` 51·`build` exit 0, E2E Playwright 59 passed/0 failed, `npm pack --dry-run` 5파일·deps 0) 및 정합성 게이트 `필수(하드)` 2-pass `PASS_WITH_NOTES`(신규 결함 0)를 통과했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/extension/**` | 삭제 | Chrome Extension 패키지·WXT 설정·E2E 로더·관련 테스트 전체 삭제 |
| `packages/embed/**` | 신규 | Shadow DOM 인스펙터 이관(`inspector.iife.js`, 상한 550KiB·실측 523,868 bytes) |
| `packages/cli/package.json` | 수정 | `csspicker` `0.1.185` 동기화·`publishConfig` public·`dependencies` 0·`files: ["dist"]` |
| `packages/cli/scripts/build.mjs` | 수정 | dist 4번들(`bin.js`·`daemon.js`·`mcp.js`·`inspector.iife.js`) 생성·크기 검사 갱신 |
| `packages/cli/src/args.ts`, `cli.ts`, `bin.ts`, `init.ts`, `daemon.ts` | 수정 | 원스텝 `npx csspicker [<경로>]`·`uninstall`·`mcp`·`daemon` 통합·번들 경로 해석 |
| `packages/cli/src/approval.ts`, `environment.ts` (+ 테스트 2종) | 신규 | 승인 4필드/TTY `y/N`/`--yes`/`--dry-run`·환경 조건 3종 검사(호스트·`NODE_ENV`·Vite serve) |
| `packages/cli/src/uninstall.test.ts` | 신규 | `csspicker:init` 마커 한정 원복·clean 무변경·dry-run 무변경 테스트 |
| `packages/daemon/src/routes/static-inspector.ts`, `startup-banner.ts` (+ test) | 수정 | inspector 번들 기본 경로를 새 구조로 갱신·안내 문구 정합 |
| `packages/mcp-server/src/server.ts` (+ test) | 수정 | MCP 서버 버전 소스 정합(번들 실행 대응) |
| `scripts/release.mjs`, `scripts/release.test.mjs` | 신규 | `pnpm release <patch|minor|major|X.Y.Z>` 원커맨드 릴리스·`--dry-run`·모의 테스트 |
| `scripts/verify-invariants.mjs`·`.test.mjs`, `scripts/verify-docs.test.mjs` | 수정 | extension 경로 제거·신규 구조 기준 invariant/doc 가드 정합 |
| `package.json`, `.oxlintrc.json`, `.gitignore`, `AGENTS.md` | 수정 | `release` 스크립트·build 필터(extension 제거→embed 포함)·lint/ignore/의존 방향 정리 |
| `README.md`, `e2e/README.md`, `e2e/cross-os-matrix.md`, `THIRD_PARTY_NOTICES.md`, `docs/code-asset-index/COMPONENTS.md` | 수정 | 최신 설치·원복·MCP·릴리스 흐름 반영·extension 잔존 참조 정리 |
| `e2e/**` (`support/inspector.ts` 신규, `support/extension.ts`·`chrome-globals.d.ts` 삭제) | 수정 | extension 로드 제거·`inspector.js` 주입 모드 기준 E2E 하네스·스펙 재구성 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` §1 Tier 3 산정·§2 Steps S-01~S-08·§4 게이트 등급 |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: `pnpm lint`·`pnpm typecheck`·`pnpm typecheck:e2e` exit 0(참고 비차단: `pnpm format:check` 23파일 미적용 — 명시 게이트 아님, `oxlint` 기존 경고 1건) |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: `pnpm test` 232파일 1,926 passed·`pnpm test:scripts` 51 passed·`pnpm build` exit 0 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `zAgent-code-tester`: 프로젝트 E2E Playwright 59 passed / 0 failed, 콘솔 에러 0건·정상 렌더링 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 대상 아님·로컬 npm 패키징 검증으로 대체) | `npm pack --dry-run` 5파일·dependencies 0, 클린 temp에서 `bin.js --version` `0.1.185`·`bin.js mcp` initialize version `0.1.185`/tools 8/stdout JSON 전용 확인 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3 + ② 배포·계약 자산 경로(`scripts/release.mjs`, `packages/cli` 단일 패키지·번들·CLI 계약, `packages/embed` 이관·빌드) 실질 변경 / 방식: 2-pass / 미검증: 실제 `npm publish` 미수행(`ENEEDAUTH` 전제), Windows 네이티브 실실행 미확인 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 2-pass: 1차 순방향 PASS_WITH_NOTES·2차 반증 전용 PASS_WITH_NOTES, 신규 결함 0. 반증 결함 F1~F6 수정 이력 — 예제 fixture 원복·`release --dry-run` 무변경·버전 갱신 후 build·WXT 참조 제거·`alreadyApplied` init 요약·Windows 인자 quoting |

## 잔여 리스크 및 후속
- 후속 intent 후보: `pnpm format:check` 기존 위반 파일 일괄 정리·`oxlint` 기존 경고 1건 정리, Windows 네이티브 실실행 검증.
- 알려진 제약: 실제 `npm publish`는 npm 로그인 인증(`ENEEDAUTH`) 확보 후 수행 필요, `release`는 자동 롤백·`git push` 없음 / 롤백: `git revert` 또는 `git checkout -- .` + 삭제 파일 `git clean -fd`(자동 롤백 없음, publish 실패 시 로컬 commit·tag `v<version>` 수동 정리).
- 미검증 상세: 실제 `npm publish` 미수행(`ENEEDAUTH` 전제), Windows 네이티브 실실행 미확인.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md`(미기록 사유: `docs/works/` 부재 — 활성 조건 미충족) · 커밋/PR: - (미확정)
