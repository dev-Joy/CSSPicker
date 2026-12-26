# Result: daemon·mcp-server·cli 중복 인프라 유틸 단일화
- Intent: [INT-20261225-003525](intent.md) | 완료일: 2026-12-25 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 비밀 마스킹, 로거, 런타임 경로·파싱과 PID 확인, `sendJson`의 구현을 `packages/shared` 한 곳으로 모았다.
- daemon·mcp-server·cli는 shared에 위임하거나 re-export한다. 로그 접두어, 반환값, 오류 계약은 그대로다.
- `sendJson`은 daemon의 `nosniff`·핵심 헤더 보호와 CLI의 `headersSent` 방어(`destroy()` 후 반환)를 합쳤다. CLI 응답에 `nosniff`가 추가된 것은 의도한 변화다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/shared/src/redact.ts`·`redact.test.ts` | 신규 | `REDACTED`, `redactSecrets`, `redactTokenShapes` |
| `packages/shared/src/logger.ts`·`logger.test.ts` | 신규 | `LOG_LEVELS`, `SharedLogger`, `createSharedLogger`(접두어·출력 주입) |
| `packages/shared/src/runtime-util.ts`·`runtime-util.test.ts` | 신규 | `checkPidAlive`, 런타임 경로 3종, `parseRuntimeFileContent` |
| `packages/shared/src/http-json.ts`·`http-json.test.ts` | 신규 | `BASE_RESPONSE_HEADERS`, `sendJson` |
| `packages/shared/src/index.ts` | 수정 | 위 심볼 named export |
| `packages/daemon/src/logger.ts` | 수정 | `[csspicker-daemon]` 접두어와 stderr만 바인딩 |
| `packages/daemon/src/runner/log-stream.ts`·`runner-service.ts` | 수정 | `redactSecrets`를 shared에서 import |
| `packages/daemon/src/runtime-file.ts`·`token.ts` | 수정 | 절대경로 검사는 남기고 경로·파싱·PID 확인을 위임 |
| `packages/daemon/src/http/json.ts` | 수정 | 로컬 정의를 지우고 shared re-export |
| `packages/mcp-server/src/logger.ts` | 수정 | `[csspicker-mcp]` 접두어와 stderr만 바인딩 |
| `packages/mcp-server/src/runtime-discovery.ts` | 수정 | 경로·파싱·PID 확인을 위임, `runtimeDirPath`는 `assertAbsoluteHome`으로 대체 |
| `packages/cli/src/daemon.ts` | 수정 | 비공개 `isPidAlive`를 지우고 경로·파싱·PID 확인을 위임 |
| `packages/cli/src/redact.ts`·`http-utils.ts` | 수정 | shared re-export 한 줄로 교체(호출부 무수정) |
| `packages/cli/src/http-utils.test.ts` | 신규 | CLI `sendJson`의 헤더 테스트 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 단위·통합 테스트 | Pass | shared 373, mcp-server 55, embed 1,152, vite-plugin 10, csspicker 290, daemon 839건 통과. daemon은 병렬 실행에서 2건이 부하로 실패했고 단독 재실행에서 모두 통과 |
| 변이 검사 | Pass | 변이 6종을 모두 테스트가 검출 |
| 실제 데몬 확인 | Pass | 런타임 파일 권한 `0600`, `127.0.0.1` 바인딩, 토큰 노출 0건 |
| 통합 검증(전체 test·build·E2E) | 부분 Pass(부하 시 실패 이력 있음) | 오케스트레이터 실행 기록. `pnpm build`·`typecheck`·`typecheck:e2e`·`lint` exit 0, 가드 테스트 19/19. `pnpm test`는 3회 중 1회 통과: 1차 mcp-server stdio 15초 초과, 2차 daemon p99 66.6ms(예산 50ms)로 실패(다른 작업과 동시 실행 중), 다른 작업을 멈춘 3차 exit 0(shared 415, vite-plugin 10, daemon 844·skip 2, embed 1154, cli 290, mcp-server 55). 전체 E2E 1회 91/96: 실패 5건(next-webpack driver.resolution, isolation, panel-keyboard K-4, preview-release, style-preview-llm:388)은 PC 절전 직후 시간 초과 1건과 데몬 기동 15초 초과 4건이며, 조용한 상태의 5건 일괄 재실행은 5/5. 데몬 기동 중앙값(/mnt/d) 변경 전 8.6초, 후 8.8초 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 필수(하드) / 근거: ① Tier 3 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 1차 순방향 `FAIL`(코드가 아니라 spec §6.3의 `runtimeDirPath` 문구 불일치) → 문구 정정, 2차 반증 `PASS_WITH_NOTES`(비차단 노트는 아래에 기록) |

## 잔여 리스크 및 후속
- **`sendJson(undefined)` 동작 변화**: 본문이 `undefined`이면 전에는 예외가 났지만 지금은 본문이 빈 `200` 응답이 나간다. 이렇게 부르는 곳은 없다.
- **중복 가드의 한계**: `no-duplicate-shared-schema`는 여러 줄 export의 이름만 읽는다. 한 줄 export는 [plan.md](plan.md) §4의 grep으로 따로 확인해야 한다.
- **부하에 민감한 테스트**: 이번 통합 검증에서 전체 E2E가 한 번에 96건 모두 통과한 적은 없다. PC에 부하가 있으면 `pnpm test`와 E2E가 시간 초과로 다시 실패할 수 있다.
- **후속 intent 후보**: (해당 사항 없음)
- **롤백**: 커밋을 `git revert`한다. 데이터 변경은 없다. 뒤이은 INT-20261225-003527이 같은 파일을 고치므로 그 커밋을 먼저 되돌린다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
