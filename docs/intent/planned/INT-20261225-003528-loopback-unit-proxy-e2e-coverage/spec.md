# Spec: loopback 단위 테스트와 CLI 프록시 경유 E2E 보강
- Intent: [INT-20261225-003528](intent.md) | Status: planned | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:28+09:00

## 1. 개요
- **원 요구**: `[P3] 보안 핵심 유틸(packages/shared/src/normalize/loopback.ts) 단위 테스트 및 csspicker dev 프록시 경유 핵심 흐름(강제 해제·에이전트 설정·Host 차단) E2E 테스트 보강 — packages/shared, e2e/tests/ui (2026-12-24 종합 진단)` (출처: `IDEA-20261224-114802`).
- **배경 및 문제**:
  - 보안 판정에 쓰이는 `packages/shared/src/normalize/loopback.ts`에 직접 단위 테스트(`loopback.test.ts`)가 없고 타 패키지 간접 검사만 존재한다.
  - `csspicker dev` 프록시를 거치는 E2E는 LLM 스타일 미리보기 1건(`e2e/tests/ui/style-preview-llm.spec.ts:344-409`)뿐이어서 강제 해제·Host 차단·에이전트 설정의 프록시 경유 회귀를 잡지 못한다.
  - 영향 대상: `shared`·`cli`·`daemon` 개발자·에이전트, 간접적으로 `csspicker dev` 사용자.
- **인계 실행 순서**: 독립적인 `loopback` 단위 테스트를 먼저 작성하고, `csspicker dev` 프록시 경유 E2E는 선행 의존 intent(`INT-20261225-003523`) 완료 후 추가한다.

## 2. 범위 (In-scope / Out-of-scope)
- **In-scope**:
  1. `packages/shared/src/normalize/loopback.test.ts` 신규 작성: `isLoopbackWebOrigin`·`isLoopbackReferer`의 허용·거부 경계 사례 직접 단위 테스트.
  2. `e2e/tests/ui/`에 `csspicker dev` 프록시 경유 핵심 흐름 E2E 보강(`INT-20261225-003523` 완료 의존):
     - 프록시 경유 강제 해제 E2E
     - 프록시 경유 Host 차단(`evil.example` → 403 등) E2E
     - 프록시 경유 에이전트 설정 HTTP 수준 검증 E2E
- **Out-of-scope**:
  - 런타임 제품 코드 수정: 프록시 Host/Origin/WS 강화 등 제품 코드 수정은 `INT-20261225-003523`에서 수행한다.
  - 에이전트 설정 패널 UI E2E: 에이전트 설정 UI가 `embed`에서 미도달(`INT-20261225-003524` 관련)이므로 패널 E2E는 만들지 않고 프록시 경유 HTTP 수준 검사로 한정한다.
  - Vite 래퍼 경유 E2E: `INT-20261224-123630` `result.md`에 미검증 환경으로 명시되어 있으나 원 요구에 없어 포함하지 않는다.
  - 기존 데몬 직접 연결 E2E(`force-release.spec.ts`·`security.spec.ts`·`agent-preview.spec.ts`) 삭제 또는 전면 개편.

## 3. 영향 시스템 · 모듈 · 데이터
- **단위 테스트 대상 및 참조 (`packages/shared`)**:
  - `packages/shared/src/normalize/loopback.ts:1-45` (`packages/shared/src/index.ts:86` re-export):
    - 내부 `parseLoopbackHttpUrl` (`:3-27`: 빈 문자열/공백 `:4-6`, http/https 스킴 `:7-10`, `new URL` `:11-16`, protocol `:17-19`, username/password `:20-22`, `isLoopbackHost` `:23-25`)
    - export `isLoopbackWebOrigin` (`:30-41`: `pathname !== '/' || search !== '' || hash !== ''` `:35-37`, authority `/[/\\?#]/` 검사 `:38-40`)
    - export `isLoopbackReferer` (`:44-45`: `parseLoopbackHttpUrl(referer) !== null`)
  - `packages/shared/src/normalize/origin-key.ts:3,8`: `LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])`
  - `packages/shared/src/normalize/loopback.test.ts` (신규 생성 대상, 현재 부재)
  - 기존 간접 테스트(참조 전용, 무수정):
    - `packages/daemon/src/security.test.ts:184-210` (단언 `:192-208`, 허용 5종 `:185-194`, 거부 Origin 8종 `:195-206`, 거부 Referer 2종 `:207-208`)
    - `packages/cli/src/proxy.test.ts:307-318` (`isLoopbackProxyRequestAllowed`)
    - `packages/shared/src/normalize/origin-key.test.ts:37-45` (단언 `:39-43`, `isLoopbackHost`)
- **프록시 E2E 대상 및 참조 (`e2e/tests/ui`, `packages/cli`)**:
  - `packages/cli/src/proxy.ts:23-25`: `EMBED_PROXY_API_PREFIX = '/__csspicker/api'`, `EMBED_SCRIPT_PROXY_PATH = '/__csspicker/inspector.js'`, `EMBED_PROXY_WS_PATH = '/__csspicker/ws'`
  - `e2e/tests/ui/style-preview-llm.spec.ts:344-409`: 유일한 `csspicker dev` 프록시 경유 E2E(generic 래퍼 — `allocatePort()` `:348-349`, `FIXTURES['single-html-static']` `:350`, `spawnManaged` `packages/cli/dist/bin.js` `dev --no-open --no-mcp` `:352-370`, `waitForHttp` `:372-386`, `finally { await wrapper.stop(); }` `:406-408`)
  - `e2e/tests/ui/force-release.spec.ts:14-67`: 강제 해제 데몬 직접 연결 E2E
  - `e2e/tests/ui/security.spec.ts:1-84`: `requestWithHost` `:6-27`, `evil.example` → 403 `:68-74` (데몬 직접 연결만 검사)
  - `e2e/tests/core/agent-preview.spec.ts:1-287`: 데몬 직접 연결만 검사(`/agents`·`/runs` 0건)
  - `e2e/playwright.config.ts:12-87`: `ui-shadcn` `:74-79`, `single-html` `:80-85`
  - 신규/보강 대상 위치: `e2e/tests/ui/` 하위 `*.spec.ts`

## 4. 기능 요구사항 (FR-n)
- **FR-1 (`isLoopbackWebOrigin` 직접 단위 테스트)**: `packages/shared/src/normalize/loopback.test.ts`에서 `isLoopbackWebOrigin`의 허용 사례(`http`/`https` + `localhost`·`127.0.0.1`·`[::1]`, 포트 유무, 대소문자 혼용)와 거부 사례(`parseLoopbackHttpUrl` `:3-27` 및 `isLoopbackWebOrigin` `:30-41`의 모든 거부 분기)를 직접 단언한다.
- **FR-2 (`isLoopbackReferer` 직접 단위 테스트)**: `packages/shared/src/normalize/loopback.test.ts`에서 `isLoopbackReferer`의 허용 사례(경로·쿼리·해시가 포함된 루프백 `http`/`https` URL)와 거부 사례(`parseLoopbackHttpUrl` `:3-27` 및 `isLoopbackReferer` `:44-45`의 모든 거부 분기)를 직접 단언한다.
- **FR-3 (프록시 경유 강제 해제 E2E)**: `INT-20261225-003523` 완료 후, `csspicker dev --no-open --no-mcp`로 기동한 프록시(`/__csspicker/api`·`/__csspicker/ws`)를 경유해 기존 점유 세션을 강제 해제하는 흐름이 정상 동작함을 `e2e/tests/ui/` E2E로 검증한다.
- **FR-4 (프록시 경유 Host 차단 E2E)**: `INT-20261225-003523` 완료 후, `csspicker dev` 프록시 포트에 비-루프백 `Host` 헤더(`evil.example`, `e2e/tests/ui/security.spec.ts:6-27,68-74` `requestWithHost` 패턴)로 요청 시 `403`으로 차단됨을 `e2e/tests/ui/` E2E로 검증한다.
- **FR-5 (프록시 경유 에이전트 설정 HTTP 검증 E2E)**: `INT-20261225-003523` 완료 후, 패널 UI 조작 없이 `csspicker dev` 프록시(`/__csspicker/api` 하위 에이전트 설정 엔드포인트) 경유 HTTP 요청·응답 수준에서 에이전트 설정 조회/갱신 흐름이 정상 동작함을 `e2e/tests/ui/` E2E로 검증한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (테스트 전용·제품 코드 무수정)**: 본 intent는 테스트 코드 추가·보강만 수행하며 런타임 제품 코드는 수정하지 않는다.
- **NFR-2 (파일 위치·컨벤션 준수)**: `AGENTS.md §4-5`에 따라 단위 테스트는 대상 옆 `packages/shared/src/normalize/loopback.test.ts`, E2E는 루트 `e2e/tests/ui/`에 둔다. `AGENTS.md §4-3`의 `import type`·NodeNext `.js` 상대 경로 확장자·`erasableSyntaxOnly`를 준수한다.
- **NFR-3 (인코딩·줄바꿈)**: 모든 신규·수정 파일은 UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기를 따른다.
- **NFR-4 (프로세스·포트 격리)**: 프록시 E2E는 `allocatePort()`로 동적 포트를 할당하고 `finally { await wrapper.stop(); }`로 자식 프로세스를 반드시 종료해 포트 충돌·잔류 프로세스를 방지한다.
- **NFR-5 (검증 명령 규약)**:
  - `packages/shared` 수정 시: `pnpm --filter @csspicker/shared test`, `pnpm test`, `pnpm typecheck`
  - 프록시 E2E 보강 시: `pnpm typecheck:e2e`, `pnpm build`, `pnpm exec playwright test --config=e2e/playwright.config.ts --project=ui-shadcn`, `pnpm test:e2e`

## 6. 인터페이스 · 데이터 스키마
- **확정 (기존 공개 인터페이스 — 변경 없음)**:
  - `packages/shared/src/normalize/loopback.ts:30-41`: `export function isLoopbackWebOrigin(origin: string): boolean`
  - `packages/shared/src/normalize/loopback.ts:44-45`: `export function isLoopbackReferer(referer: string): boolean`
  - `packages/shared/src/index.ts:86`: `@csspicker/shared`에서 두 함수 re-export
  - `packages/shared/src/normalize/origin-key.ts:3,8`: `LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])`
  - `packages/cli/src/proxy.ts:23-25`:
    - `EMBED_PROXY_API_PREFIX = '/__csspicker/api'`
    - `EMBED_SCRIPT_PROXY_PATH = '/__csspicker/inspector.js'`
    - `EMBED_PROXY_WS_PATH = '/__csspicker/ws'`
- **신규·변경 스키마**: 없음(테스트 전용).

## 7. 예외 · 엣지 케이스
- **`loopback.ts` 단위 테스트 경계 사례**:
  - 빈 문자열·공백 전용 문자열(`""`, `"   "`), 앞뒤 공백 포함 입력(`parseLoopbackHttpUrl` `:4-6`).
  - 스킴 검증(`:7-10`, `:17-19`): `http://`, `https://`, 대소문자 혼합(`HTTP://LOCALHOST:3000`) 허용 vs `file://localhost`, `ws://localhost:3000`, `ftp://127.0.0.1`, `javascript:alert(1)`, `null` 거부.
  - 파싱 실패(`:11-16`): 잘못된 포트(`http://localhost:99999`), 깨진 IPv6(`http://[::1`) 거부.
  - 자격 증명(`:20-22`): `http://user@localhost:3000`, `http://user:pass@127.0.0.1:3000` 거부.
  - 호스트 검증(`:23-25`): `localhost`, `127.0.0.1`, `[::1]` 허용 vs `evil.example`, `localhost.evil.example`, `127.0.0.2`, `0.0.0.0`, `[::2]` 거부.
  - `isLoopbackWebOrigin` 전용 거부(`:35-40`): 경로(`http://localhost:3000/app`), 후행 슬래시(`http://localhost:3000/`), 백슬래시(`http://localhost:3000\a`), 쿼리(`http://localhost:3000?a=1`), 해시(`http://localhost:3000#h`).
  - `isLoopbackReferer` 전용 허용(`:44-45`): 경로·쿼리·해시 포함 루프백 URL(`http://localhost:3000/path?q=1#top`, `https://[::1]:5173/a/b`).
- **프록시 E2E 경계 사례**:
  - `INT-20261225-003523` 미완료 상태에서 강제 해제·Host 차단 프록시 E2E 실행 시 실패 예상(선행 의존성 게이트 필요).
  - `packages/cli/dist/bin.js` 미빌드 시 `spawnManaged` 기동 실패 → 실행 전 `pnpm build` 선행 필수.
  - 에이전트 설정 UI는 `embed`에서 미도달이므로 UI 셀렉터에 의존하지 않고 HTTP 엔드포인트 수준으로만 검증.
  - 테스트 실패·예외 시 `wrapper` 자식 프로세스 잔류 방지(`try ... finally { await wrapper.stop(); }`).

## 8. 수용 기준 (AC-n)
- **AC-1**: `packages/shared/src/normalize/loopback.test.ts`가 생성되고 `isLoopbackWebOrigin`·`isLoopbackReferer`의 허용·거부 경계 사례(`loopback.ts:3-45` 전 분기)를 검증하며 `pnpm --filter @csspicker/shared test`가 통과한다.
- **AC-2**: `packages/shared` 변경 규약에 따라 `pnpm test`와 `pnpm typecheck`가 전체 통과한다.
- **AC-3**: `INT-20261225-003523` 완료 후 `e2e/tests/ui/`에 `csspicker dev` 프록시 경유 강제 해제 E2E가 추가되고 통과한다.
- **AC-4**: `INT-20261225-003523` 완료 후 `e2e/tests/ui/`에 `csspicker dev` 프록시 경유 Host 차단(`evil.example` → 403) E2E가 추가되고 통과한다.
- **AC-5**: `INT-20261225-003523` 완료 후 `e2e/tests/ui/`에 `csspicker dev` 프록시 경유 에이전트 설정 HTTP 수준 검증 E2E가 추가되고 통과한다.
- **AC-6**: `pnpm typecheck:e2e`, `pnpm build`, `pnpm exec playwright test --config=e2e/playwright.config.ts --project=ui-shadcn`, `pnpm test:e2e`가 통과하며 런타임 제품 코드 변경이 0건이다.

## 9. 가정과 리스크
- **확정 결정 (`D-01`)**: 독립적인 단위 테스트와 `INT-20261225-003523`에 의존하는 프록시 E2E를 태스크로 구분한다 — 근거: 의존성이 다름.
- **가정 및 환경 기준**:
  - 기준 환경: HEAD `06d96d3`, pnpm 모노레포. 기존 테스트 현황은 파일 기반으로 확인되었으며 실행 검증은 구현 단계에서 수행한다.
  - 선행 의존성: `INT-20261225-003523`(`cli-proxy-host-origin-ws-hardening`)은 현재 `planned` 상태이며, 해당 수정 전에는 강제 해제·Host 차단 프록시 E2E가 실패할 것으로 예상된다(미실행).
  - 관련 intent: `INT-20261225-003523`(선행 의존), `INT-20261225-003524`(`embed` 미도달 UI 정리 관련).
- **리스크 및 완화**:
  - `INT-20261225-003523` 구현 결과에 따라 프록시 응답 세부(상태 코드·에러 바디)가 달라질 수 있음 → 프록시 E2E 착수 직전 `INT-20261225-003523` `result.md` 및 `packages/cli/src/proxy.ts`를 확인해 단언을 정합화한다.
  - E2E 자식 프로세스 누수·포트 충돌 → `allocatePort()` 및 `finally { await wrapper.stop(); }` 패턴을 강제한다.
- **새 세션 모의 독해 판정**: 통과 — `spec.md`와 `plan.md`만으로 새 세션이 `loopback.test.ts` 독립 구현(T-01)과 `INT-20261225-003523` 완료 후 `csspicker dev` 프록시 E2E 3흐름(T-02)의 대상 경로·라인·검증 명령·제약을 추가 질의 없이 실행할 수 있다.

### 인계 충실성 11범주 대조표
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:` (`IDEA-20261224-114802`, `2026-12-24 종합 진단`) | §1 | §2 | 통과 |
| ② 문제·영향 | `## 문제` · `## 영향 사용자 및 시스템` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4·§8 | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향` + `- 참조:` 5건 | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` 4건 | §5·§7 | §5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` | §9 | §5 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (`INT-20261225-003523`, Vite 래퍼 `INT-20261224-123630`) | §2 | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `## 제약`(패널 E2E 불가 → HTTP 수준 한정) · `- 범위 밖·전제:` | §6·§7 | §5 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` (HEAD `06d96d3`, 검증 명령 4종) | §5·§9 | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`- 없음`) · `## 제약`(실패 예상·미실행) | §9·§10 | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` · `- 관련 intent:` | §1·§9(모의 독해) | §3·§6 | 통과 |

## 10. 미해결 질문 (Open questions)
- 없음
