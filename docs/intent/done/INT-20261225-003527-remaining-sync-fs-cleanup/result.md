# Result: 동기 FS 잔여 호출 정리와 허용 목록 축소
- Intent: [INT-20261225-003527](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 데몬이 요청을 처리하는 중에 부르던 `icacls`를 비동기로 바꿨다. 임시 파일의 ACL 적용이 끝난 뒤에 rename한다.
- `pair-cli`의 토큰 읽기와 mcp-server의 런타임 파일 읽기도 비동기로 바꿨다.
- 동기 FS 가드가 mcp-server도 검사한다. 허용 목록은 데몬 6건에서 4건으로 줄고 mcp-server 1건이 더해져 5건이며, 사유를 실제 코드에 맞췄다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/daemon/src/file-permissions.ts` | 수정 | `execFile`을 Promise로 감싸고 ACL 함수가 `Promise<AclResult>`를 반환 |
| `packages/daemon/src/runtime-file.ts`·`server.ts` | 수정 | ACL 호출에 `await` 적용 |
| `packages/daemon/src/runner/agent-config-store.ts`·`style-preview/llm-config-store.ts` | 수정 | `restrictAcl`이 비동기를 받고, 저장은 그 완료를 기다림 |
| `packages/daemon/src/pair-cli.ts` | 수정 | 토큰을 `fs.readFile`로 읽음 |
| `packages/mcp-server/src/runtime-discovery.ts`·`daemon-client.ts` | 수정 | `loadRuntime`·`load` 비동기화 |
| `scripts/verify-invariants.mjs` | 수정 | mcp-server 스캔 추가, `/src/testing/` 제외, 허용 목록 5건과 사유 정정 |
| daemon 테스트 5파일(`file-permissions`·`runtime-file`·`server`·`agent-config-store`·`llm-config-store`) | 수정 | 비동기 대역으로 갱신, 비동기 실패와 ACL 완료 순서 테스트 추가 |
| `packages/mcp-server/src/runtime-discovery.test.ts` | 수정 | `await`와 비동기 `readFile` 대역으로 갱신 |
| `scripts/verify-invariants.test.mjs` | 수정 | 허용 목록 5건, 전환한 3파일의 재유입 차단, testing 헬퍼 제외 검사 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 정적 가드 | Pass | `node --test scripts/verify-invariants.test.mjs` 19건 통과, `node scripts/verify-invariants.mjs` 위반 0건 |
| 단위·통합 테스트 | Pass | daemon 844건 통과·2건 건너뜀(win32 전용), mcp-server 55건, csspicker 290건 통과 |
| Windows 실기 | Pass(부분) | Windows node 24에서 파일·폴더 `icacls` 적용 성공(상속 제거, 현재 사용자만 허용), 실패 시 `ok: false` 확인. 데몬 전체 기동은 미수행 |
| 통합 검증(전체 test·build·E2E) | 부분 Pass(부하 시 실패 이력 있음) | 오케스트레이터 실행 기록. `pnpm build`·`typecheck`·`typecheck:e2e`·`lint` exit 0, 가드 테스트 19/19. `pnpm test`는 3회 중 1회 통과: 1차 mcp-server stdio 15초 초과, 2차 daemon p99 66.6ms(예산 50ms)로 실패(다른 작업과 동시 실행 중), 다른 작업을 멈춘 3차 exit 0(shared 415, vite-plugin 10, daemon 844·skip 2, embed 1154, cli 290, mcp-server 55). 전체 E2E 1회 91/96: 실패 5건(next-webpack driver.resolution, isolation, panel-keyboard K-4, preview-release, style-preview-llm:388)은 PC 절전 직후 시간 초과 1건과 데몬 기동 15초 초과 4건이며, 조용한 상태의 5건 일괄 재실행은 5/5. 데몬 기동 중앙값(/mnt/d) 변경 전 8.6초, 후 8.8초. Windows `icacls`는 위 Windows 실기 행 참조 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 필수(하드) / 근거: ② 정적 가드 스크립트 규칙 변경 / 방식: 2-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 1차 순방향·2차 반증 모두 `PASS_WITH_NOTES`. 비차단 노트는 spec·plan 문구 정정과 아래 잔여 리스크에 반영 |

## 잔여 리스크 및 후속
- **가드가 못 잡는 호출**: 별칭으로 import한 동기 함수, `cpSync`·`opendirSync` 등 목록에 없는 함수, `execFileSync`는 검사하지 않는다.
- **`llm-config-store` 동시 저장**: `setKey`에는 직렬화 큐가 없어 동시에 부르면 한쪽 변경이 사라질 수 있다. 지금은 그렇게 부르는 경로가 없다.
- **종료 중 저장**: 데몬 `close()`는 진행 중인 저장 큐를 기다리지 않는다. 이번 변경 전부터 있던 동작이다.
- **Windows 데몬 전체 기동 미확인**: 실기에서는 ACL 함수만 확인했다. `icacls` 지연 시간도 재지 않았다.
- **부하에 민감한 테스트**: 이번 통합 검증에서 전체 E2E가 한 번에 96건 모두 통과한 적은 없다. PC에 부하가 있으면 `pnpm test`와 E2E가 시간 초과로 다시 실패할 수 있다.
- **후속 intent 후보**: 가드의 별칭 import·누락 함수·`child_process` 동기 호출 탐지 보강
- **롤백**: 커밋을 `git revert`한다. 데이터·공개 계약 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
