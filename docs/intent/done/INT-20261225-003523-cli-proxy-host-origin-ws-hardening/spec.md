# Spec: CLI 프록시 Host 검증·요청 출처 권한·WS 상한과 종료 정리
- Intent: [INT-20261225-003523](intent.md) | Status: done | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:23+09:00

## 1. 개요
- **원 요구·출처**: `[P1] CLI 프록시 Host 헤더 미검증(DNS Rebinding 우회) 및 Origin 제거로 인한 데몬 권한 'mcp' 강등 수정, WS 프록시 pending 상한·종료 정리 추가 — packages/cli/src/proxy.ts, generic-dev.ts, packages/daemon/src/security.ts (2026-12-24 종합 진단)` (출처: `IDEA-20261224-114757`).
- **배경 및 문제**:
  1. **(a) Host 헤더 미검증(DNS Rebinding 우회)**: CLI 프록시(`packages/cli/src/proxy.ts`)가 `Host` 헤더를 검증하지 않은 채 `Host`를 `127.0.0.1:<port>`로 덮어쓰고 마스터 토큰을 부착해 데몬으로 전달한다(`proxy.ts`). 데몬(`packages/daemon/src/security.ts`)은 `Host`를 검증하지만 프록시가 덮어쓰므로 방어가 무력화된다. 실제 우회 범위는 코드 판독 기준, `Origin`이 없고 `no-referrer`로 `Referer`도 제거한 same-origin GET(`/changes` 조회 등)이며, 리바인딩 페이지의 POST·WS는 비루프백 또는 `null` Origin으로 `403` 차단된다. 또한 `generic-dev` 경로의 `rewriteUpstreamHeaders`(`packages/cli/src/generic-dev.ts`)가 사용자 개발 서버로 가는 요청의 `Host`·`Origin`도 업스트림 값으로 치환해 사용자 개발 서버 자체의 Host 검사까지 우회된다.
  2. **(b) Origin 제거에 따른 데몬 권한 `'mcp'` 분류 및 권한 역전**: `FORBIDDEN_REQUEST_HEADERS`(`proxy.ts`)가 `origin`을 제거하고 `/style-previews/` 경로만 예외적으로 루프백 `Origin`을 설정한다(`proxy.ts`). 데몬(`security.ts`)은 `origin !== undefined ? 'extension' : 'mcp'`로 클라이언트를 분류하므로, 나머지 모든 프록시 경유 패널 요청이 `'mcp'`로 분류된다. 결과적으로 `POST /previews/:id/decision`(`previews.ts`)·`PUT /agents/config`(`agents.ts`)·`POST /runs`·`POST /runs/:runId/cancel`(`runs.ts`)은 `403`으로 거부되고, `POST /changes/release`(`changes.ts`)는 `force=false`가 되어 `{ids}`만 보내는 패널(`daemon-adapter.ts`)이 `claimToken` 검증에 걸려 `409`가 예상되며, 반대로 MCP 전용 `POST /previews`(`previews.ts`)와 `POST /pair/code`(`pair.ts`)는 통과하는 권한 역전이 발생한다.
  3. **(c) WS 프록시 payload·`pending` 상한 부재**: `attachCsspickerWsProxy`(`proxy.ts`)의 `WebSocketServer`에 `maxPayload`가 없고, 업스트림 연결 대기(`CONNECTING`) 중 메시지를 쌓는 `pending` 배열에 개수·바이트 상한이 없다(데몬 `ws-hub.ts`에는 `MAX_CLIENT_PAYLOAD_BYTES = 16 * 1024`가 설정돼 있음).
  4. **(d) generic 경로 WS 종료 정리 부재**: `attachCsspickerWsProxy`의 반환형이 `void`여서 `generic-dev.ts` `close()`가 HMR용 `tunnels`만 파괴하고 `/__csspicker/ws` 업그레이드 소켓은 닫지 못한다. Node `v24.22.2` 최소 재현에서 업그레이드 소켓이 열려 있으면 `closeAllConnections()` 뒤에도 `server.close()` 콜백이 `3초` 안에 호출되지 않았다(Vite `8.4.1`은 자체 Host 검사가 먼저 등록되고(`chunks/node.js:26090` → `:26096`) 소켓을 직접 파괴하므로(`node.js:26143-26154`) (d)는 Vite 경로에 해당하지 않음).
- **선행 계약 대체 선언**: 본 명세는 `docs/intent/done/INT-20261224-123630-llm-async-layout-preview-pipeline/spec.md` §8의 **AC-15("다른 경로에서 프록시가 보내는 헤더는 이전과 같다")**와 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.4.4의 **CLI 프록시 `Origin` 예외** 문구를 일반화된 규칙으로 대체한다(선행 문서 §2 Out-of-scope의 "일반 해결은 별도 intent 후보", §9 `R-2`의 후속 해결).
- **관련 후속 intent**: 본 작업은 프록시 E2E 보강(`INT-20261225-003528`)보다 먼저 처리한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- **(a) Host 헤더 검증**:
  - `packages/cli/src/proxy.ts`의 `isLoopbackProxyRequestAllowed`에 루프백 `Host` 필수 검증 추가(HTTP `/__csspicker/*` 및 WS `/__csspicker/ws` 업그레이드 공통 적용, 토큰 부착 전 `403` 차단).
  - `packages/cli/src/generic-dev.ts`의 일반 HTTP 프록시(`handleUpstreamHttp`) 및 WS 터널(`server.on('upgrade')`)에서 `rewriteUpstreamHeaders` 호출 전 루프백 `Host` 검증 추가(비루프백·누락 시 `403` 차단).
- **(b) CLI 프록시 요청 출처(`Origin`) 일반화**:
  - 공유 계약 SSOT `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.4.4 선행 갱신(AGENTS.md §4-2).
  - `packages/cli/src/proxy.ts` `proxyApi`에서 `/style-previews/` 외 모든 `/__csspicker/api/*` 요청(`/auth/bootstrap` 제외, 해석 불가 대상은 `400` — FR-4)에도 루프백 `Origin: http://127.0.0.1:<daemonPort>`를 설정해 데몬이 `'extension'`으로 분류하도록 통일(`/style-previews/`의 기존 `isFromLoopbackPage` 가드는 D-01에 따라 그대로 유지).
  - `packages/cli/src/proxy.ts` `attachCsspickerWsProxy`에서 업스트림 데몬 WS 연결 시에도 루프백 `Origin: http://127.0.0.1:<daemonPort>`를 전달.
  - 기존 동작을 고정한 단위 테스트 3건(`packages/cli/src/proxy.test.ts`의 API 프록시·AC-15·WS 브리지 테스트) 갱신 및 실제 데몬 라우트(`POST /previews/:id/decision`, `POST /changes/release`, `POST /previews`, `POST /pair/code`) 연동 검증 테스트 추가.
- **(c) WS 프록시 `maxPayload` 및 `pending` 상한**:
  - `attachCsspickerWsProxy`의 `WebSocketServer`에 `maxPayload` 상한 설정(`16 * 1024` bytes, 데몬 `ws-hub.ts` 일치).
  - `pending` 큐에 메시지 개수 상한(`64`건) 및 누적 바이트 상한(`64 * 1024` bytes) 적용, 초과 시 연결 종료(`1009`) 및 업스트림 즉시 정리.
- **(d) WS 프록시 종료 핸들 및 `generic-dev`·`vite-dev` 정리**:
  - `attachCsspickerWsProxy`가 `{ close: () => void }` 핸들을 반환해 활성 클라이언트·업스트림 WS 소켓을 모두 종료하고 `wss.close()` 수행.
  - `packages/cli/src/generic-dev.ts` `close()`에서 `wsProxy.close()` 호출 후 `server.close()`가 즉시 완료되도록 보장(`vite-dev.ts`도 방어적으로 `wsProxy?.close()` 호출).
- **재현 확인(인계 첫 행동)**: 구현 착수 시 프록시 경유 `403`·`409` 및 `generic-dev` WS 연결 중 종료 멈춤을 실제 테스트/실행으로 재현 확인한다.

### Out-of-scope
- `/style-previews/` 경로의 `isFromLoopbackPage` 기반 `Origin` 처리 변경(D-01: `INT-20261224-123630` FR-8에서 해결됨, 기존 동작 유지).
- 에이전트 설정(`PUT /agents/config`)·실행(`POST /runs`) UI의 `embed` 재연결(`use-agent-run.ts` 미도달 해소).
- 프록시 E2E 테스트 스위트 확장(`INT-20261225-003528` 범위).
- `packages/daemon/src/security.ts`의 `'extension'`/`'mcp'` 2분류 인증 계약 변경 또는 새 헤더 도입(기존 `Origin` 기반 분류를 유지).
- Vite `8.4.1` 외 버전의 내부 Host 검사 순서 전수 조사(CLI 프록시 자체 Host 검증으로 버전 무관 방어).

## 3. 영향 시스템 · 모듈 · 데이터
### 3.1 대상 모듈 및 심볼 (`HEAD 0679905` 기준, 줄 번호 대신 심볼명으로 표기)
| 파일 경로 | 심볼 | 현재 동작 / 변경 요약 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | §6.4.3(2차 인증), §6.4.4(D-22, CLI 프록시 `Origin` 규칙) | 계약 변경 선행 갱신(AGENTS.md §4-2): §6.4.4 CLI 프록시 `Origin` 규칙을 전체 `/__csspicker/api/*`·`/__csspicker/ws`로 일반화(`/style-previews/`의 `isFromLoopbackPage` 조건 유지) |
| `packages/cli/src/proxy.ts` | `isLoopbackProxyRequestAllowed` | `origin`·`referer`·`sec-fetch-site: cross-site`만 검사 → 루프백 `Host` 필수 검사(`isLoopbackHost`) 추가 |
| `packages/cli/src/proxy.ts` | `FORBIDDEN_REQUEST_HEADERS`, `STYLE_PREVIEWS_PATH_PREFIX`, `isFromLoopbackPage` | `FORBIDDEN_REQUEST_HEADERS`·`isFromLoopbackPage` 유지(`/style-previews/` 보호) |
| `packages/cli/src/proxy.ts` | `createCsspickerProxyHandler`, `proxyApi`, Host/Token/Origin | `/style-previews/`는 `isFromLoopbackPage(req)` 통과 시만, 그 외 모든 API 경로(`/auth/bootstrap` 제외, 해석 불가 대상은 `400` — FR-4)는 `isLoopbackProxyRequestAllowed` 통과 후 항상 `headers.origin = http://127.0.0.1:<daemonPort>` 설정 |
| `packages/cli/src/proxy.ts` | `attachCsspickerWsProxy`, `WebSocketServer`, `pending` | `maxPayload: 16 * 1024`, `pending` 개수(64)·바이트(64 KiB) 상한, 업스트림 WS `origin` 전달, 반환형 `CsspickerWsProxyHandle` (`{ close() }`) 및 활성 소켓 추적·종료 |
| `packages/cli/src/generic-dev.ts` | `rewriteUpstreamHeaders`, `createCsspickerProxyHandler`, `tunnels`, `rewriteUpstreamHeaders` 호출부, `attachCsspickerWsProxy`, `close`, `server.close` | 일반 HTTP·WS 업그레이드에도 루프백 `Host` 검증 선행, `attachCsspickerWsProxy` 반환 핸들을 `close()`에서 종료 |
| `packages/cli/src/vite-dev.ts` | `createCsspickerProxyHandler`, `attachCsspickerWsProxy`, `close()` | `attachCsspickerWsProxy` 반환 핸들 보관 후 `close()`에서 방어적 호출 |
| `packages/cli/src/proxy.test.ts` | API 프록시 테스트(`origin` undefined), AC-15 테스트, WS 브리지 테스트(WS `origin` undefined) | 기존 3건 기대값 갱신 + Host 차단·권한 통합·WS 상한·종료 정리 테스트 추가 |
| `packages/cli/src/generic-dev.test.ts` | (존재 시 확장 또는 신규 테스트) | `generic-dev` Host 차단 및 WS 연결 중 `close()` 즉시 완료 검증 |

### 3.2 참조(읽기·검증 대상, 무수정 원칙)
| 파일 경로 | 심볼 | 참조 사실 |
| :--- | :--- | :--- |
| `packages/daemon/src/security.ts` | `LOOPBACK_HOST_NAMES`, `isAllowedHost`, `authorizeCredentials` | `origin !== undefined ? 'extension' : 'mcp'` 분류 SSOT |
| `packages/daemon/src/routes/previews.ts` | (`POST /previews` `'mcp'` 전용), (`POST /previews/:id/decision` `'extension'` 전용) | 프록시 경유 권한 검증 대상 |
| `packages/daemon/src/routes/changes.ts` | (`POST /changes/release` `force: client === 'extension'`) | 패널 호출 `packages/embed/lib/edit-store/daemon-adapter.ts`와 연동 |
| `packages/daemon/src/routes/agents.ts` | (`PUT /agents/config` `'extension'` 전용) | 프록시 경유 `'extension'` 분류 대상 |
| `packages/daemon/src/routes/runs.ts` | (`POST /runs`, `POST /runs/:runId/cancel` `'extension'` 전용) | 프록시 경유 `'extension'` 분류 대상 |
| `packages/daemon/src/routes/pair.ts` | (`POST /pair/code` `origin !== undefined` → `403`) | 프록시 경유 차단 확인 대상 |
| `packages/daemon/src/routes/style-previews.ts` | `/style-previews/*` 핸들러 (`'extension'` 전용) | D-01에 따라 기존 `isFromLoopbackPage` 동작 유지 |
| `packages/daemon/src/ws-hub.ts` | `MAX_CLIENT_PAYLOAD_BYTES = 16 * 1024`, `maxPayload` | CLI WS 프록시 `maxPayload` 기준치 |
| `packages/cli/package.json` | `"name": "csspicker"` | pnpm 필터명(`--filter csspicker`) |

## 4. 기능 요구사항 (FR-n)
- **FR-1 (CLI 프록시 루프백 Host 검증)**: `isLoopbackProxyRequestAllowed(req)`(`packages/cli/src/proxy.ts`)는 `req.headers.host`가 존재하고 루프백 호스트(`127.0.0.1`, `localhost`, `[::1]`, 대소문자 무시, 선택적 유효 포트 `1..65535`, 경로·쿼리·해시·자격증명·공백 불가)인지 검증한다. 누락되거나 비루프백 `Host`이면 HTTP `/__csspicker/*` 요청은 데몬에 토큰을 붙이기 전 `403 { error: 'forbidden' }`으로, WS `/__csspicker/ws` 업그레이드는 `403 Forbidden`으로 즉시 거부한다(HTTP/1.1 `Host` 누락은 Node가 먼저 `400`으로 거부).
- **FR-2 (`generic-dev` 일반 프록시 Host 검증)**: `packages/cli/src/generic-dev.ts`는 `/__csspicker/*` 외 사용자 개발 서버로 전달되는 HTTP 요청(`handleUpstreamHttp`)과 WS 업그레이드에서도 `rewriteUpstreamHeaders` 실행 전 루프백 `Host`를 검증한다. 누락·비루프백 `Host`이면 업스트림 연결을 열지 않고 HTTP는 `403 { error: 'forbidden' }`, WS는 `403 Forbidden`으로 거부한다.
- **FR-3 (공유 계약 SSOT 선행 갱신)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.4.4의 `CLI 프록시 Origin 예외` 문구를 코드 변경 전에 먼저 갱신한다. 변경된 계약은 `/__csspicker/api/*`·`/__csspicker/ws` 프록시가 루프백 `Host`·`Origin`·`Referer` 검증 통과 후 데몬으로 `Origin: http://127.0.0.1:<daemonPort>`를 설정해 `'extension'` 권한으로 분류되도록 명시하되, `/style-previews/`는 기존 `isFromLoopbackPage` 조건을 유지한다.
- **FR-4 (CLI API 프록시 `Origin` 일반화 및 `/style-previews/` 보존)**: `proxyApi`(`packages/cli/src/proxy.ts`)는 데몬과 같은 방식으로 해석한 pathname이 `/style-previews/` 하위인 경우 기존대로 `isFromLoopbackPage(req)`가 참일 때만 `headers.origin = http://${DAEMON_HOST}:${target.daemonPort}`를 설정한다(D-01). `/auth/bootstrap`에는 항상 `Origin`을 설정하지 않는다(`403` 유지). `//`로 시작하는 하위 경로와 http(s) 외 스킴의 절대 형식(`foo://h/...`)·해석할 수 없는 요청 대상은 데몬에 보내지 않고 `400 { error: 'invalid-request' }`으로 거부하며, 어떤 요청 대상도 프로세스를 종료시키지 않는다. 그 외 모든 `/__csspicker/api/*` 경로는 `isLoopbackProxyRequestAllowed(req)`를 통과한 요청에 대해 항상 `headers.origin = http://${DAEMON_HOST}:${target.daemonPort}`를 설정한다(이 때문에 `GET /pair`도 프록시 경유로는 데몬이 `403`으로 거부한다). 응답의 `access-control-*` 헤더 제거는 기존대로 유지한다.
- **FR-5 (CLI WS 프록시 업스트림 `Origin` 전달)**: `attachCsspickerWsProxy`(`packages/cli/src/proxy.ts`)는 업스트림 데몬 WS 연결 생성 시 `origin: http://${DAEMON_HOST}:${target.daemonPort}` 옵션을 전달해 데몬 WS가 프록시 연결을 루프백 패널 출처로 인식하게 한다.
- **FR-6 (WS 프록시 `maxPayload` 및 `pending` 상한)**:
  - `WebSocketServer`에 `maxPayload: WS_PROXY_MAX_PAYLOAD_BYTES` (`16 * 1024`, 데몬 `ws-hub.ts`와 동일)를 설정한다.
  - 업스트림 `CONNECTING` 동안 `pending` 배열에 적재하는 메시지는 개수 `WS_PROXY_MAX_PENDING_MESSAGES = 64` 및 누적 바이트 `WS_PROXY_MAX_PENDING_BYTES = 64 * 1024` 이하로 제한한다.
  - 어느 한 상한이라도 초과하는 메시지가 도착하면 `pending`을 즉시 비우고 클라이언트 WS를 `1009`(`'pending-limit-exceeded'`)로 닫으며 업스트림 WS를 `terminate()`한다.
  - `upstream` `open` 플러시 완료 시와 `client`/`upstream` `close`·`error` 시 `pending` 배열과 누적 바이트 카운터를 초기화한다.
- **FR-7 (WS 프록시 종료 핸들 및 `generic-dev`·`vite-dev` 정리)**:
  - `attachCsspickerWsProxy`는 `CsspickerWsProxyHandle` (`{ readonly close: () => void }`)를 반환한다.
  - `close()` 호출 시 신규 `/__csspicker/ws` 업그레이드를 거부(`503 Service Unavailable`)하고, 추적 중인 모든 클라이언트·업스트림 WS 연결을 `terminate()`한 뒤 `wss.close()`를 호출한다(멱등).
  - `packages/cli/src/generic-dev.ts`는 반환된 `wsProxy`를 저장해 `close()`에서 `server.closeAllConnections()`·`server.close()` 전에 `wsProxy.close()`를 호출한다.
  - `packages/cli/src/vite-dev.ts`도 반환된 `wsProxy`를 저장해 `close()`에서 `wsProxy?.close()`를 호출한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (보안 불변 규칙 — AGENTS.md §4-6)**: 페어링 토큰을 로그·stdout·stderr·오류 응답·커밋에 절대 노출하지 않는다. 데몬과 `generic-dev`는 `127.0.0.1`에만 바인딩한다.
- **NFR-2 (종료 응답성)**: 활성 `/__csspicker/ws` 연결이 열려 있는 상태에서 `generic-dev`의 `close()` 호출 후 `1초` 이내에 Promise가 완료된다(기존 Node `v24.22.2` 재현에서 `3초` 초과 멈춤 해소).
- **NFR-3 (의존성·문법 제약 — AGENTS.md §4-1, §4-3)**: 신규 외부 런타임 의존성 0개. `enum`·`namespace` 미사용, `import type` 준수, 상대 경로 `.js` 확장자 유지(`NodeNext`), named export 기본.
- **NFR-4 (인코딩·줄바꿈 — AGENTS.md §2)**: 수정·신규 파일 모두 UTF-8 (No BOM)·순수 LF·파일 끝 개행·2-space 들여쓰기.
- **NFR-5 (환경 기준)**: Node `v24.22.2`, `pnpm@10.26.1`, Vite `^8.4.1`, 기준 HEAD `0679905`(intent.md 작성 시점 `06d96d3`).

## 6. 인터페이스 · 데이터 스키마
### 6.1 신규/변경 Export 시그니처 (`packages/cli/src/proxy.ts`, [확정])
```typescript
export const WS_PROXY_MAX_PAYLOAD_BYTES = 16 * 1024;
export const WS_PROXY_MAX_PENDING_MESSAGES = 64;
export const WS_PROXY_MAX_PENDING_BYTES = 64 * 1024;

export type CsspickerWsProxyHandle = {
  readonly close: () => void;
};

/** `127.0.0.1`, `localhost`, `[::1]`(대소문자 무시, 선택적 유효 포트 1..65535)만 허용. */
export const isLoopbackHost = (host: string | undefined): boolean => ...;

export const attachCsspickerWsProxy = (
  server: Server,
  target: ProxyTarget,
): CsspickerWsProxyHandle => ...;
```
- `isLoopbackHost` 판별 규칙 [확정]:
  1. `host`가 `undefined`이거나 정규식 `/^(?:127\.0\.0\.1|localhost|\[::1\])(?::([1-9]\d{0,4}))?$/i`에 일치하지 않으면 `false`(빈 문자열·공백·제어문자·경로·쿼리·해시·자격증명·다른 호스트명 포함).
  2. 포트가 있으면 `Number(port) <= 65535`일 때만 `true`, 포트가 없으면 `true`. 빈 포트(`127.0.0.1:`)·`0`·앞자리 0 포트는 정규식에서 거부된다.
  3. `new URL()`로 판별하지 않는다. URL 파서는 `127.1`·`2130706433`·`0x7f.1`·`localhos%74`를 루프백으로 정규화해 FR-1의 허용 목록보다 넓어진다.
- `generic-dev.ts`는 `proxy.ts`의 `isLoopbackHost`를 import해 재사용한다(중복 구현 금지).

### 6.2 공유 계약 갱신 (`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.4.4, [확정])
- 기존 `CLI 프록시 Origin 예외 [확정: INT-20261224-123630]` 문구를 다음 규칙으로 갱신한다:
  - `csspicker` CLI 프록시(`/__csspicker/api/*`·`/__csspicker/ws`)는 루프백 `Host`·`Origin`·`Referer` 검증을 통과한 요청에 대해 데몬으로 `Origin: http://127.0.0.1:<daemonPort>`를 설정해 데몬이 `'extension'`으로 분류하게 한다(MCP 전용 `POST /previews`·`POST /pair/code` 차단, `POST /previews/:id/decision`·`POST /changes/release` 강제 해제 등 패널 권한 일관 보장).
  - 단, `/style-previews/` 하위 경로는 LLM 비용 보호를 위해 원 요청이 브라우저 루프백 페이지에서 왔다는 근거(`isFromLoopbackPage`)가 있을 때만 `Origin`을 설정하며, 근거가 없으면 미설정(`403`)을 유지한다(D-01).
  - `POST /auth/bootstrap`은 프록시 모드 패널이 쓰지 않는 공개 경로이므로 항상 `Origin`을 설정하지 않아 `403`을 유지한다(공유 계약의 "루프백 `Origin` 필수, 누락 `403`").
  - 경로 판정은 데몬 라우터와 같은 방식(URL 정규화 뒤 빈 세그먼트 무시)으로 해석한 pathname으로 한다. `//`로 시작하는 하위 경로는 데몬이 앞부분을 호스트로 오인해 다른 라우트에 닿으므로, http(s) 외 스킴의 절대 형식·해석할 수 없는 요청 대상과 함께 데몬에 보내지 않고 `400 { error: 'invalid-request' }`으로 거부한다.
  - 본 변경은 `INT-20261224-123630` AC-15의 `"다른 경로에서 프록시가 보내는 헤더는 이전과 같다"` 조항을 대체한다.

## 7. 예외 · 엣지 케이스
| # | 시나리오 | 기대 동작 |
| :--- | :--- | :--- |
| E-1 | `Host` 헤더 누락(`undefined`) 또는 빈 문자열 | `isLoopbackHost` `false` → HTTP `403 { error: 'forbidden' }`, WS `403 Forbidden`(HTTP/1.1 `Host` 누락은 Node가 먼저 `400`으로 거부) |
| E-2 | DNS Rebinding `Host: evil.example:3000` + same-origin GET(`Origin` 없음, `no-referrer`로 `Referer` 없음) | `isLoopbackHost` `false` → 데몬 요청 0건, 토큰 미부착, `403` 반환 |
| E-3 | Host 스머글링(`127.0.0.1@evil.com:3000`, `localhost.evil.com:3000`, `127.0.0.1:99999`, `127.0.0.1:3000/x`, `[::1]:3000 extra`) | `isLoopbackHost` `false` → `403` 반환 |
| E-4 | 대소문자·IPv6 루프백(`LOCALHOST:3000`, `[::1]:3000`, `127.0.0.1`) | `isLoopbackHost` `true` → 정상 허용 |
| E-5 | `/style-previews/config` 또는 `/style-previews/generate`에 헤더 없는 로컬 스크립트 호출(`Host: 127.0.0.1:3000`, `Origin`/`Referer`/`Sec-Fetch-Site` 없음) | `isLoopbackProxyRequestAllowed` 통과, `isFromLoopbackPage` `false` → `Origin` 미설정 → 데몬이 `'mcp'`로 분류해 `403` 반환(D-01 유지) |
| E-6 | 비-`/style-previews/` 경로에 헤더 없는 로컬 스크립트 호출(`POST /__csspicker/api/previews`, `Host: 127.0.0.1:3000`, `Origin` 없음) | `headers.origin` 설정 → 데몬이 `'extension'`으로 분류해 `403` 반환(MCP 전용 경로 우회 차단) |
| E-7 | `POST /__csspicker/api/pair/code` 호출 | `headers.origin` 설정 → 데몬 `routes/pair.ts`가 `403` 반환 |
| E-8 | WS 클라이언트가 `16 * 1024 + 1` bytes 단일 프레임 전송 | `WebSocketServer` `maxPayload`가 즉시 `1009`로 연결 종료, 업스트림 전달 0건 |
| E-9 | 업스트림이 `CONNECTING`인 동안 클라이언트가 65번째 메시지 또는 누적 `64 * 1024` bytes 초과 메시지 전송 | `pending` 즉시 비움, 클라이언트 `1009` 종료, 업스트림 `terminate()` |
| E-10 | `generic-dev`에 `/__csspicker/ws` 연결이 열린 상태에서 `close()` 호출(또는 중복 `close()` 호출) | `wsProxy.close()`가 활성 소켓 즉시 `terminate()`, `close()`가 `1초` 내 완료(멱등), 종료 중 신규 업그레이드 거부 |
| E-11 | `generic-dev` 일반 경로(`GET /` 또는 HMR WS)에 `Host: evil.example:3000` 요청 | `rewriteUpstreamHeaders` 전 `403` 차단, 사용자 개발 서버로 전달 0건 |

## 8. 수용 기준 (AC-n)
- **AC-1 (프록시 Host 검증 — DNS Rebinding 차단)**: `Host` 누락, `evil.example:3000`, `localhost.evil.com:3000`, `127.0.0.1@evil.com:3000`으로 `/__csspicker/api/changes`(Origin·Referer 없는 GET 포함), `/__csspicker/inspector.js`, `/__csspicker/ws`에 요청하면 데몬에 요청이 0건 도달하고 모두 `403`으로 거부된다(HTTP/1.1 `Host` 누락은 Node가 먼저 `400`으로 거부). `127.0.0.1:<port>`, `localhost:<port>`, `LOCALHOST:<port>`, `[::1]:<port>`는 허용된다. (FR-1, E-1~E-4)
- **AC-2 (`generic-dev` 일반 경로 Host 검증)**: `generic-dev`의 비-`/__csspicker/*` HTTP 요청과 WS 업그레이드에 비루프백 `Host`를 보내면 사용자 개발 서버로 전달되지 않고 `403`으로 거부된다. (FR-2, E-11)
- **AC-3 (공유 계약 선행 갱신 및 AC-15 대체)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.4.4가 새 CLI 프록시 `Origin` 규칙과 `INT-20261224-123630` AC-15 대체 사실을 반영한다. (FR-3)
- **AC-4 (프록시 경유 데몬 권한 일관성)**: 실제 데몬 핸들러와 결합한 프록시 경유 테스트에서:
  - `POST /__csspicker/api/previews/:id/decision`이 `403`이 아니라 정상 동작한다(시안 선택·확정·되돌리기·수정).
  - `POST /__csspicker/api/changes/release`가 `{ ids }`만으로(`claimToken` 없이) `409`가 아니라 `200` 강제 해제된다.
  - `POST /__csspicker/api/previews`와 `POST /__csspicker/api/pair/code`는 `403`으로 차단된다.
  - `/style-previews/` 경로는 루프백 페이지 근거가 없으면 `Origin` 미설정으로 `403`이 유지된다(D-01). (FR-4, E-5~E-7)
- **AC-5 (기존 고정 테스트 3건 갱신)**: `packages/cli/src/proxy.test.ts`의 API 프록시 테스트(`/changes` 상위 `origin === http://127.0.0.1:<daemonPort>`), AC-15 테스트(비-`/style-previews/` 포함 루프백 `Origin` 설정 + `/style-previews/`의 근거 없는 요청 `origin === undefined` 검증), WS 브리지 테스트(WS 업스트림 `origin === http://127.0.0.1:<daemonPort>`)가 새 계약으로 통과한다. (FR-4·5)
- **AC-6 (WS `maxPayload` 및 `pending` 상한)**:
  - `16 * 1024 + 1` bytes WS 프레임 전송 시 연결이 `1009`로 종료되고 업스트림에 전달되지 않는다.
  - 업스트림이 `CONNECTING`으로 지연된 상태에서 65번째 메시지 또는 누적 `64 * 1024` bytes 초과 메시지 전송 시 클라이언트 연결이 `1009`로 종료되고 업스트림이 정리된다. (FR-6, E-8·E-9)
- **AC-7 (`generic-dev` WS 연결 중 종료 정리)**: `/__csspicker/ws` 연결이 열려 있는 `generic-dev` 인스턴스에서 `close()`를 호출하면 `1초` 이내에 정상 완료되고 클라이언트·업스트림 WS가 모두 닫힌다. (FR-7, NFR-2, E-10)
- **AC-8 (전체 검증 통과 및 토큰 비노출)**: `pnpm --filter csspicker test`, `pnpm --filter @csspicker/daemon test`, `pnpm typecheck`, `pnpm lint`가 모두 Exit 0이며, 오류 응답·로그에 페어링 토큰이 0건 노출된다. (NFR-1·3·4)

## 9. 가정과 리스크
### 확정 결정
- **D-01** (`intent.md`): `/style-previews/` 경로의 `Origin` 처리는 제외하고 남은 (a)~(d)만 다룬다 — 근거: `INT-20261224-123630` FR-8에서 이미 해결됨.

### 명세 단계 가정
| # | 가정 | 근거 |
| :--- | :--- | :--- |
| A-1 | CLI 프록시 `isLoopbackHost`는 포트 고정 없이 루프백 호스트명 + 유효 포트(`1..65535` 또는 생략)를 허용한다 | `vite-dev.ts`는 `server.listen()` 전에 `createCsspickerProxyHandler`를 생성해 실제 포트가 미확정(`strictPort: false`). DNS Rebinding의 공격 벡터는 비루프백 호스트명(`evil.com`)이므로 루프백 호스트명 검증으로 방어가 완결된다 |
| A-2 | `WS_PROXY_MAX_PAYLOAD_BYTES = 16 * 1024`, `WS_PROXY_MAX_PENDING_MESSAGES = 64`, `WS_PROXY_MAX_PENDING_BYTES = 64 * 1024`, 초과 종료 코드 `1009` | `maxPayload`는 데몬 `ws-hub.ts`(`MAX_CLIENT_PAYLOAD_BYTES = 16 * 1024`)와 일치. `pending`은 `CONNECTING` 과도기 버퍼이므로 64건/64 KiB면 정상 패널 초기 메시지에 충분하고 메모리 남용을 차단한다 |
| A-3 | `packages/daemon/src/security.ts` 자체 로직은 수정하지 않는다 | `security.ts`의 `origin !== undefined ? 'extension' : 'mcp'` 계약을 그대로 활용하면 데몬·Extension·MCP 호환성을 깨지 않고 프록시 권한을 일치시킬 수 있다 |

### 리스크
| # | 리스크 | 영향 | 대응 |
| :--- | :--- | :---: | :--- |
| R-1 | `generic-dev`에 `/etc/hosts` 커스텀 도메인(예: `myapp.local:3000`)으로 접속하던 사용자가 있으면 `Host` 검증에서 `403` 발생 | 낮음 | `generic-dev`는 `127.0.0.1`에만 바인딩(`generic-dev.ts`)하고 데몬·부트스트랩도 루프백만 허용하므로 기존 전제와 일치. 필요 시 후속 intent에서 허용 호스트 옵션 검토 |
| R-2 | 프록시 경유 403·409와 CLI 종료 멈춤은 현재 코드 판독·최소 재현 기반(실제 CLI 미확인) | 중간 | Plan Step 1에서 테스트/재현 스크립트로 먼저 확인 후 구현 착수 |
| R-3 | Vite `8.4.1` 외 버전에서 Vite 자체 Host 검사 순서가 다를 수 있음 | 낮음 | FR-1이 `proxy.ts` 내부에서 직접 `Host`를 검증하므로 Vite 버전과 무관하게 `/__csspicker/*`는 보호됨 |
| R-4 | 선행 문서 `INT-20261204-014556` spec 갱신 누락 시 AGENTS.md §4-2 위반 | 중간 | Plan Step 2를 코드 수정(Step 3)보다 앞에 배치 |

### 환경 · 재현
- 기준 HEAD: `0679905` (`intent.md` 기재 `06d96d3`), pnpm 모노레포 (`pnpm@10.26.1`), Node `v24.22.2`, Vite `^8.4.1`.
- 최소 재현 사실: Node `v24.22.2`에서 업그레이드된 소켓이 열려 있으면 `closeAllConnections()` 뒤에도 `server.close()` 콜백이 `3초` 안에 오지 않았다.
- 미확인(Step 1 선행 확인 대상): 프록시 경유 `403`·`409`와 CLI 종료 멈춤의 실제 실행 결과, Vite `8.4.1` 외 버전의 Host 검사 순서.

### 맥락 인벤토리 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :---: |
| ① 원 요구·출처 | `- 원 요구:` (`IDEA-20261224-114757`) | §1 | §2 | 기록 |
| ② 문제·영향 | `## 문제` (a)~(d)·영향 | §1·§2 | §1·§5 | 기록 |
| ③ 제안 결과 | `## 제안 결과` | §4(FR-1~7)·§8(AC-1~8) | §2·§4 | 기록 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` | §3.1·§3.2 (심볼명 표기) | §2 | 기록 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (AC-15 대체·테스트 3건·§6.4.3·AGENTS.md §4-2/§4-6) | §1·§2·§4(FR-3)·§5(NFR-1)·§6.2·§8(AC-3·5·8) | §2·§4·§5 | 기록 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (`/style-previews/` 제외) | §2 Out-of-scope·§4(FR-4)·§9 확정 결정 | §2·§5 | 기록 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (style-previews, 에이전트 UI 재연결) | §2 Out-of-scope | §5 | 기록 |
| ⑧ 용어·표기·기각 접근 | `## 제약`·`- 참조:` (`'mcp'`/`'extension'`, `no-referrer`, `isFromLoopbackPage`, `tunnels`) | §1·§3·§6·§9(A-3) | §2 | 기록 |
| ⑨ 환경·재현 | `- 환경·재현:` (`06d96d3`/`0679905`, Node `v24.22.2`, `3초`, Vite `8.4.1`) | §5(NFR-5)·§9 환경·재현 | §2(Step 1)·§4 | 기록 |
| ⑩ 미확정·가정 | `## 미해결 질문`(없음), `- 환경·재현:` 미확인 2건 | §9 가정(A-1~3)·리스크(R-2~3)·§10 | §2(Step 1)·§5 | 기록 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (`403`·`409`·종료 멈춤 재현 우선, `INT-20261225-003528` 선행) | §1·§2 In-scope | §2(Step 1)·§3·§6 | 기록 |

- **새 세션 모의 독해**: 통과. 미해결 질문 0건이며 계약 갱신 대상(`INT-20261204-014556` `spec.md` §6.4.4), `isLoopbackHost`·`proxyApi`·`attachCsspickerWsProxy` 시그니처·상수, `generic-dev.ts`·`vite-dev.ts` 종료 연결, 기존 테스트 3건과 검증 명령(`pnpm --filter csspicker test` 등)이 완결 기재되어 이 두 문서만으로 Step 1부터 바로 실행할 수 있다.

## 10. 미해결 질문 (Open questions)
- 없음
