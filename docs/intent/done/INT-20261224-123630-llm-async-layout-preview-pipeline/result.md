# Result: 경량 LLM 기반 2단계 비동기 복합·레이아웃 CSS 미리보기
- Intent: [INT-20261224-123630](intent.md) | 완료일: 2026-12-24 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 로컬 파서가 해석하지 못한 복합·레이아웃 요청을 데몬이 Anthropic·Google·OpenAI 중 활성 회사 1곳의 LLM으로 보내 CSS 미리보기로 바꾸는 2단계 구조를 구현했다(T-01~T-07). 입력을 멈추면 `700ms` 뒤 자동 실행되고, 선택 요소·부모·자식에 적용한 스타일은 취소하면 원복된다.
- lint·typecheck·build·typecheck:e2e Exit 0, `pnpm test` 2회 연속 2,626 통과·2 skip, `pnpm test:e2e` 69/69 통과. 정합성 게이트는 2-pass 모두 `PASS_WITH_NOTES`다.
- **세 회사 모두 실제 키로 호출해 보지 않았다.** 키를 가진 사용자의 수동 확인이 필요하다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | 공유 계약 §6.1.16 신설 등 선행 갱신 |
| `packages/shared/src/schemas/style-preview.ts`, `packages/shared/src/style-preview-safety.ts` | 신규 | 스타일 미리보기 스키마와 LLM 선언 검증기 |
| `packages/shared/src/constants.ts`, `schemas/http.ts`, `index.ts` | 수정 | 상수·429 사유·재수출 |
| `packages/daemon/src/llm-cli.ts`, `packages/daemon/src/style-preview/llm-config-store.ts` | 신규 | `llm set`·`use`·`status`·`clear` 명령과 회사별 키 저장 |
| `packages/daemon/src/style-preview/service.ts`, `provider.ts`, `prompt.ts`, `payload.ts`, `providers/*.ts` | 신규 | 공통 생성 서비스와 Anthropic·Google·OpenAI 어댑터 3개 |
| `packages/daemon/src/routes/style-previews.ts` | 신규 | 생성·상태 조회 라우트 2개 |
| `packages/daemon/src/server.ts`, `bin.ts`, `config.ts`, `runner/runner-service.ts` | 수정 | 라우트·명령·설정 연결, 에이전트 실행기의 키 처리 |
| `packages/cli/src/proxy.ts` | 수정 | 프록시 승격 조건 |
| `packages/embed/lib/style-request/`, `packages/embed/lib/preview/inline-style.ts`, `packages/embed/lib/messages/` | 신규/수정 | 자동 실행·중단, 컨텍스트 수집, 다중 요소 적용·원복 |
| `packages/embed/embed/InspectorPanel.tsx`, `auth-client.ts`, `packages/embed/components/StyleRequestInput.tsx`, `EditPanel.tsx`, `packages/embed/lib/edit-store/` | 수정 | 패널 연결, 중단 신호 전달, 상태 표시, 확정 처리 |
| `packages/mcp-server/src/index.test.ts` | 수정 | 사용자 승인으로 테스트 제한 시간 5초 → 20초(요청별 15초) |
| `e2e/tests/ui/style-preview-llm.spec.ts`, `e2e/fixtures/fake-llm-server.ts` | 신규 | LLM 미리보기 E2E와 가짜 LLM 서버 |
| `e2e/fixtures/daemon.ts`, `stack.ts`, `temp-home.ts`, `e2e/README.md` | 수정 | E2E 환경 연결과 안내 |
| `README.md`, `docs/code-asset-index/COMPONENTS.md` | 수정 | README 5.6·§9, 공통 자산 목록 |

- 위 소스에 대응하는 단위 테스트도 함께 추가·수정했다.

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3 명세·계획([spec.md](spec.md), [plan.md](plan.md) Step 1~13) |
| 정적 분석·린트 | Pass | `pnpm lint`, `pnpm typecheck`, `pnpm typecheck:e2e` Exit 0 (최종 검증 보고) |
| 빌드·번들 | Pass | `pnpm build` Exit 0, embed 번들 `582,836` / `583,680`바이트 (최종 검증 보고) |
| 단위·통합 테스트 | Pass | `pnpm test` 2회 연속 2,626 통과·2 skip: shared 357, vite-plugin 10, daemon 828, embed 1184, cli 192, mcp-server 55 (최종 검증 보고) |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `pnpm test:e2e` 69/69 통과, Playwright (최종 검증 보고) |
| 실제 LLM 호출 | 미수행(사유: 실제 키로 호출하지 않음) | Anthropic 실호출 미검증 / Google 실호출 미검증(일부 요청 형식은 문서로도 미확정) / OpenAI 실호출 미검증 |
| 전역 배포(sync/Status)·인코딩 | 배포 해당 없음 / 문서 인코딩 Pass | 이 폴더의 문서 4개 UTF-8 No BOM·LF 확인 |
| 정합성 게이트 | `필수(하드)` / 근거: ① Tier 3, ② 공개 계약 변경, ④ 자격증명 / 방식: `2-pass` / 미검증: 해당 없음 | 오케스트레이터 게이트 판정 기록 |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 1차 `PASS_WITH_NOTES`, 2차 `PASS_WITH_NOTES`(재판정 후) |

### 검증 중 고친 주요 결함
- 등록된 키로 비용이 발생할 수 있던 문제: 프록시가 출처 없는 요청을 승격했다.
- LLM 키와 같은 사용자 환경변수가 에이전트에서 제거되던 문제.
- 전송 고지 항목 누락.
- 회사를 바꾼 뒤 이전 회사 이름이 표시되던 문제.
- 한글 조합 중 자동 실행이 되지 않던 문제.
- 범위 변경·체인 선택·새 Pick 때 미리보기가 해제되지 않던 문제.
- 연속 확정 시 순서가 뒤집히던 문제, 확정 시 `100%`가 `100px`로 바뀌던 문제.
- 원복 뒤 빈 `style` 속성이 남던 문제.

### 테스트 시간 초과 경과
- 제한 시간을 늘리기 전에는 전체 테스트 6회 중 3회가 mcp-server 시간 초과로 실패했다. 변경 전 코드도 CPU 부하를 주면 실패함을 확인했으나 **원인은 완전히 확정하지 못했다**.
- 수정 요청 3회를 모두 쓴 뒤 사용자 승인으로 제한 시간을 5초 → 20초(요청별 15초)로 늘렸고, 이후 전체 테스트가 2회 연속 통과했다.

## 잔여 리스크 및 후속
- **미검증 환경**: 실제 OS 한글 IME, Windows 네이티브(ACL 포함), Vite 개발 서버 방식 프록시. 응답 시간 `0.5~1.5초`는 측정하지 않았다.
- **후속 intent 후보**:
  - 기존 프록시가 `/changes` 등에서 출처 없는 요청에도 토큰을 붙이는 문제
  - 프록시 경유 시 기존 extension 전용 라우트가 `403`일 가능성(코드 판독, 미실행)
  - shorthand 확정 뒤 슬라이더가 듣지 않는 문제
  - 일반 버튼을 선택해도 컴포넌트 루트가 대상이 되는 문제
  - 재입력 후 `700ms` 안에 확정하는 경우의 처리
- **알려진 제약**:
  - 헤더를 위조할 수 있는 로컬 프로그램은 막지 못한다(spec §9 R-3).
  - 번들 여유가 `844`바이트뿐이라 다음 embed 변경에서 상한을 넘을 수 있다.
  - npm 게시 전이라 패널이 안내하는 `npx` 명령은 아직 동작하지 않는다. `pnpm daemon llm`을 사용한다.
- **롤백**: 이 작업의 커밋을 되돌리고 `pnpm build`를 다시 실행한다. 등록한 키는 `pnpm daemon llm clear`로 지운다.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: `docs/works/`가 없는 저장소) · 커밋/PR: `- (미확정)`
