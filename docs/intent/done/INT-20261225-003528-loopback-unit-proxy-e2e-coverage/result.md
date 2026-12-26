# Result: loopback 단위 테스트와 CLI 프록시 경유 E2E 보강
- Intent: [INT-20261225-003528](intent.md) | 완료일: 2026-12-25 | Tier: 2 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 보안 판정에 쓰이는 `loopback.ts`에 직접 단위 테스트 42건을 추가했다.
- `csspicker dev` 프록시를 거치는 강제 해제, Host 차단, 에이전트 설정을 E2E 3건으로 검증한다.
- 테스트만 추가했다. 제품 코드 변경은 0줄이다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/shared/src/normalize/loopback.test.ts` | 신규 | `isLoopbackWebOrigin`·`isLoopbackReferer`의 허용·거부 경계 사례 42건 |
| `e2e/fixtures/cli-wrapper.ts` | 신규 | `csspicker dev` 기동·준비 대기·종료를 맡는 `startCliWrapper` |
| `e2e/tests/ui/cli-proxy.spec.ts` | 신규 | 프록시 경유 강제 해제, Host 차단(HTTP·WebSocket `403`), 에이전트 설정 조회·변경 |
| `e2e/tests/ui/style-preview-llm.spec.ts` | 수정 | 래퍼 기동 코드를 `startCliWrapper`로 교체 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 2 명세·계획([spec.md](spec.md), [plan.md](plan.md)) |
| 단위·통합 테스트 | Pass | loopback 42건 포함 shared 415건 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | Playwright `cli-proxy` 3건 통과 |
| 정적 분석·타입·린트 | Pass | `pnpm typecheck`·`pnpm typecheck:e2e`·`pnpm lint` exit 0 |
| 전체 빌드(`pnpm build`) | Pass | 빌드 로그에 오류 없음, 마지막 `csspicker` 번들 4개까지 생성(종료 코드는 로그에 없음). 2차 E2E의 빌드 최신성 검사도 통과 |
| 전체 단위 테스트(`pnpm test`) | Pass (3회 중 3차만 통과) | 1차 실패: mcp-server 15초 초과. 2차 실패: daemon p99 66.6ms. 두 번 모두 다른 작업과 동시에 실행했다. 다른 작업이 없을 때 돌린 3차는 exit 0(shared 415, vite-plugin 10, daemon 844·skip 2, embed 1154, cli 290, mcp-server 55) |
| 전체 E2E(`pnpm test:e2e`) | Pass (2회 중 2차 통과) | 1차 91/96: 절전 직후 시간 초과 1건, 데몬 기동 15초 초과 4건. 2차는 `b8362df`에 이 변경을 더한 상태에서 96/96(27.5분). AC-6 충족 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | 조건부-실행 / 근거: 저위험 조건 ① 미충족 / 방식: 1-pass / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 비차단 노트는 spec·plan 문구 정정과 아래 잔여 리스크에 반영 |

## 잔여 리스크 및 후속
- **빠진 단위 사례**: 비밀번호만 있는 자격증명(`http://:pass@…`)은 테스트에 없다. 사용자 이름만 있는 경우와 둘 다 있는 경우는 있다.
- **도달할 수 없는 분기**: `parseLoopbackHttpUrl`의 `protocol` 재검사는 앞의 스킴 검사 때문에 실행되지 않아 테스트하지 않았다.
- **부하에 민감한 테스트**: 시간 제한이 있는 단위 테스트와 E2E는 장비 부하가 크면 다시 실패할 수 있다.
- **범위 밖**: Vite 래퍼(`vite-dev`) 경유 E2E는 여전히 없다.
- **후속 intent 후보**: (해당 사항 없음)
- **롤백**: 커밋을 `git revert`한다. 제품 코드·데이터 변경은 없다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
