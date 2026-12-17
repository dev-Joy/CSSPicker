# Result: pnpm csspicker 원스텝 실행 시 에이전트 MCP 설정 자동 등록
- Intent: [INT-20261217-230021](intent.md) | 완료일: 2026-12-18 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 원스텝(`pnpm csspicker [path]`)·`dev` 실행 시 세션 env 지표·프로젝트 설정 파일로 OpenCode·Claude Code·Codex·Antigravity 클라이언트를 감지해 `csspicker` MCP 서버 항목을 자동 등록·멱등 갱신한다.
- `--no-mcp` 옵트아웃, 승인 요약·`--yes`·`--dry-run` 통합, 프로젝트 로컬 원자적 쓰기·홈 전역 `.bak_YYYYMMDD_HHMMSS` 백업, `uninstall` 프로젝트 로컬 항목 제거·실패 시 경고 후 dev 계속 진행을 T-01~T-09 전부 구현 완료했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `README.md` | 수정 | 개요(`:57`)·§5.3 MCP 자동 등록·`--no-mcp`·`uninstall` 안내 갱신 |
| `packages/cli/src/args.ts` | 수정 | `DevCommand`·`parseDev`에 `--no-mcp` 옵션 추가(원스텝·dev 공통) |
| `packages/cli/src/approval.ts` | 수정 | 승인 요약(`formatChangeSummary`)에 MCP 설정 변경 항목 통합 |
| `packages/cli/src/cli.ts` | 수정 | `runDev`에 클라이언트 감지·MCP 설정 계획/쓰기·경고 후 계속 흐름 연결 |
| `packages/cli/src/init.ts` | 수정 | `uninstall`에서 프로젝트 로컬 설정의 `csspicker` 항목 제거 |
| `packages/cli/src/args.test.ts` | 수정 | `--no-mcp` 파싱·passthrough 비충돌 테스트 추가 |
| `packages/cli/src/approval.test.ts` | 수정 | 승인 요약 MCP 변경 항목 테스트 추가 |
| `packages/cli/src/cli.test.ts` | 수정 | `runDev` 자동 등록·dry-run·`--no-mcp`·쓰기 실패 계속 진행 테스트 추가·SIGINT 플레이크 안정화 |
| `packages/cli/src/uninstall.test.ts` | 수정 | 프로젝트 로컬 `csspicker` 항목 제거·전역 수동 안내 테스트 추가 |
| `packages/cli/src/mcp-config.ts` | 신규 | JSON/JSONC/TOML 편집 유틸(주석·타 서버 보존, TOML dotted key·inline table·배열 테이블·`mcp_servers` 충돌 parse-error 거부) |
| `packages/cli/src/mcp-clients.ts` | 신규 | 4클라이언트 env/파일 감지·설정 위치·command 결정·변경 계획 |
| `packages/cli/src/atomic-write.ts` | 신규 | 프로젝트 로컬 원자적 쓰기(임시 파일+rename)·홈 전역 `.bak_YYYYMMDD_HHMMSS` 백업 |
| `packages/cli/src/mcp-config.test.ts` | 신규 | JSON/JSONC/TOML 편집·보존·파싱 실패 무수정·TOML 미지원 구조 거부 테스트 |
| `packages/cli/src/mcp-clients.test.ts` | 신규 | 클라이언트 감지 우선순위·4클라이언트 경로·command 결정·계획 테스트 |
| `packages/cli/src/atomic-write.test.ts` | 신규 | 원자적 쓰기·홈 백업 생성·실패 처리 테스트 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 설계 명세(FR 11건·AC 12건, 신규 모듈 3개·수정 6파일) |
| 정적 분석·린트 | Pass | `zAgent-code-tester`: `pnpm --filter csspicker typecheck` Exit 0, `pnpm typecheck` Exit 0, `pnpm lint:invariants` Exit 0, `pnpm format:check` Exit 0, `pnpm lint` Exit 0 |
| 단위·통합 테스트 | Pass | `zAgent-code-tester`: `pnpm --filter csspicker test` Exit 0(15 files/180 tests passed), `pnpm build` Exit 0(`dist/bin.js` 220,887 bytes ≤ 500KB). `pnpm test:scripts` Exit 1은 본 diff 무관 기존 baseline 실패(`scripts/verify-docs.test.mjs:67` 28 기대 vs `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` 30 추출, commit `61ede18`; `git diff --quiet HEAD -- scripts docs/intent/done` Exit 0) |
| 브라우저 검증(ego→Aside→Playwright) | 해당 없음(CLI 변경) | - |
| 전역 배포(sync/Status)·인코딩 | 인코딩 Pass / 전역 배포 해당 없음 | 15파일 UTF-8 No BOM·CR 0·끝 LF, `packages/cli` 런타임 의존성 0건, 배포 자산 경로 변경 0건 |
| 정합성 게이트 | `조건부-실행` / 근거: 미충족 저위험 조건 ①(변경 파일 15개 > 3개) / 방식: 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 1차 FAIL(TOML 미지원 구조 미거부) → 수정 루프 1회(TOML dotted key·inline table·배열 테이블·`mcp_servers` 충돌 parse-error 거부, `README.md:57` 문구 교정, `cli.test.ts` SIGINT 플레이크 안정화) → 새 세션 재판정 `PASS_WITH_NOTES`(신규 결함 0). 비차단 NOTE: `pnpm test:scripts` 기존 baseline 실패·OpenCode v2.5.1 A-1 실측 이력 없음 |

## 잔여 리스크 및 후속
- 후속 intent 후보: `- (해당 사항 없음)`
- 알려진 제약: `pnpm test:scripts` 기존 baseline 실패(본 diff 무관)·OpenCode v2.5.1 A-1 실측 이력 미보유(잔여 리스크) / 롤백: `git checkout -- <변경 파일>` 및 `docs/intent/` `active/` 경로 복원

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/` 미사용(활성 조건 미충족) · 커밋/PR: `- (미확정)`
