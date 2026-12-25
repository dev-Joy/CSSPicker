# Plan: CLI 프록시 Host 검증·요청 출처 권한·WS 상한과 종료 정리
- Intent: [INT-20261225-003523](intent.md) | Tier: 3 | 작성일: 2026-12-25
- Intent updated_at: 2026-12-25T00:35:23+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **Tier 3 (Strict)**
- **근거**:
  1. 보안 경계 직접 변경: DNS Rebinding 방어(`Host` 검증), 데몬 클라이언트 권한 분류(`'extension'` vs `'mcp'`), WS 프록시 메모리·payload DoS 상한(`maxPayload`·`pending`), 소켓 종료 정리.
  2. 공유 계약 SSOT 갱신(`docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.4.4 `:756`) 및 선행 수용 기준(`INT-20261224-123630` AC-15) 대체.
  3. `packages/cli` 변경이 `packages/daemon` 라우트 권한 계약과 결합되므로 양 패키지 테스트·타입체크·린트 전수 검증 및 2-pass 정합성 리뷰 필요.

## 2. 실행 순서 (Steps)
### Step 1. 현행 증상 재현 확인 (인계 첫 행동)
- **목적**: 코드 판독·최소 재현 상태인 프록시 경유 `403`(`POST /previews/:id/decision`)·`409`(`POST /changes/release` `{ids}`) 및 `generic-dev` WS 연결 중 `close()` 멈춤을 테스트로 먼저 재현해 기준선을 확보한다.
- **대상**: 임시 검증 또는 `packages/cli/src/proxy.test.ts`·`generic-dev.test.ts` 실패 케이스 작성 전 재현 확인.
- **검증**: 수정 전 상태에서 3가지 증상(또는 해당 테스트 실패) 관측 기록.
- **롤백**: 읽기/임시 재현만 수행하므로 롤백 불필요.

### Step 2. 공유 계약 SSOT 선행 갱신 (FR-3, AGENTS.md §4-2)
- **대상**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.4.4(`:756`).
- **작업**: `CLI 프록시 Origin 예외 [확정: INT-20261224-123630]` 문구를 `spec.md` §6.2 내용으로 갱신한다(`/__csspicker/api/*`·`/__csspicker/ws` 전체 루프백 `Origin` 설정, `/style-previews/`의 `isFromLoopbackPage` 조건 유지, `INT-20261224-123630` AC-15 대체 명시).
- **검증**: `git diff`로 §6.4.4 변경 내용과 인코딩(UTF-8 No BOM, LF) 확인.
- **롤백**: `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`.

### Step 3. `packages/cli/src/proxy.ts` 보안·권한·WS 상한·종료 핸들 구현 (FR-1·4·5·6·7)
- **대상**: `packages/cli/src/proxy.ts` (`:38-55`, `:197-267`, `:321-409`).
- **작업**:
  1. `isLoopbackHost(host: string | undefined): boolean` 추가 및 export(`spec.md` §6.1 규칙 준수).
  2. `isLoopbackProxyRequestAllowed(req)`(`:38-55`) 선두에 `if (!isLoopbackHost(headerValue(headers.host))) return false;` 추가.
  3. `proxyApi`(`:213-215`)에서 `rest.startsWith(STYLE_PREVIEWS_PATH_PREFIX)`이면 `isFromLoopbackPage(req)`일 때만, 그 외 경로는 항상 `headers.origin = http://${DAEMON_HOST}:${target.daemonPort}` 설정.
  4. 상수 `WS_PROXY_MAX_PAYLOAD_BYTES = 16 * 1024`, `WS_PROXY_MAX_PENDING_MESSAGES = 64`, `WS_PROXY_MAX_PENDING_BYTES = 64 * 1024` 및 `CsspickerWsProxyHandle` 타입 export.
  5. `attachCsspickerWsProxy`의 `WebSocketServer`에 `maxPayload: WS_PROXY_MAX_PAYLOAD_BYTES` 설정, 업스트림 `WebSocket` 옵션에 `origin: http://${DAEMON_HOST}:${target.daemonPort}` 추가.
  6. `pending`에 개수·바이트 상한 검사 추가(초과 시 `pending` 비우고 클라이언트 `1009` `'pending-limit-exceeded'` 종료 + 업스트림 `terminate()`), `open`/`close`/`error` 시 버퍼·카운터 초기화.
  7. 활성 클라이언트·업스트림 WS 집합 추적 및 `{ close }` 핸들 반환(`close()` 시 `closing` 플래그로 신규 업그레이드 거부, 모든 활성 소켓 `terminate()`, `wss.close()` 호출, 멱등).
- **검증**: `pnpm --filter csspicker test`, `pnpm typecheck`.
- **롤백**: `git checkout -- packages/cli/src/proxy.ts`.

### Step 4. `packages/cli/src/generic-dev.ts` 및 `vite-dev.ts` Host 검증·종료 정리 연동 (FR-2·7)
- **대상**: `packages/cli/src/generic-dev.ts` (`:245-397`), `packages/cli/src/vite-dev.ts` (`:83-157`).
- **작업**:
  1. `generic-dev.ts`에서 `isLoopbackHost`를 `proxy.ts`에서 import.
  2. `handleUpstreamHttp`(`:249` 앞)에서 `Host`가 `isLoopbackHost` 미통과 시 `sendJson(res, 403, { error: 'forbidden' }); req.resume(); return;` 처리.
  3. `generic-dev.ts` 일반 WS `server.on('upgrade')`(`:332-375`)에서 `isLoopbackHost` 미통과 시 `403 Forbidden` 응답 후 `socket.destroy()`.
  4. `generic-dev.ts:330`에서 `const wsProxy = attachCsspickerWsProxy(server, options.proxyTarget);`를 저장하고, `close()`(`:382-397`)에서 `wsProxy.close()`를 `server.closeAllConnections()`·`server.close()` 전에 호출.
  5. `vite-dev.ts:88-93`에서 `wsProxy = attachCsspickerWsProxy(httpServer, options.proxyTarget)`를 저장하고, `close()`(`:151-157`)에서 `wsProxy?.close()` 호출.
- **검증**: `pnpm --filter csspicker test`, `pnpm typecheck`.
- **롤백**: `git checkout -- packages/cli/src/generic-dev.ts packages/cli/src/vite-dev.ts`.

### Step 5. 단위·통합 테스트 갱신 및 신규 케이스 추가 (AC-1·2·4·5·6·7)
- **대상**: `packages/cli/src/proxy.test.ts`, `packages/cli/src/generic-dev.test.ts`.
- **작업**:
  1. 기존 고정 테스트 3건 갱신:
     - `proxy.test.ts:91` (`:123` `expect(apiRequest?.headers.origin).toBe(\`http://127.0.0.1:${daemon.port}\`)`).
     - `proxy.test.ts:189` (`:210-216` 비-`/style-previews/` 경로에도 루프백 `Origin` 설정 + `/style-previews/`에 헤더 없는 요청은 `origin === undefined` 유지 검증).
     - `proxy.test.ts:321` (`:354` `expect(daemon.wsConnections[0]?.origin).toBe(\`http://127.0.0.1:${daemon.port}\`)`).
  2. 신규 테스트 추가:
     - `Host` 누락·비루프백·스머글링 차단(`403`, 데몬 도달 0건) 및 `LOCALHOST`/`[::1]` 허용(AC-1).
     - 실제 데몬 보안/라우트 결합 테스트: 프록시 경유 `POST /previews/:id/decision` 허용, `POST /changes/release` `{ids}` 강제 해제 성공(`200`), `POST /previews`·`POST /pair/code` `403` 차단, `/style-previews/` 근거 없음 `403` 유지(AC-4).
     - WS `maxPayload` 초과(`16 * 1024 + 1` → `1009`) 및 `pending` 65건/64 KiB 초과(`1009` + 업스트림 정리) 검증(AC-6).
     - `generic-dev` 비루프백 `Host` HTTP/WS `403` 차단(AC-2) 및 `/__csspicker/ws` 연결 중 `close()`가 `1초` 이내 완료됨 검증(AC-7).
- **검증**: `pnpm --filter csspicker test`, `pnpm --filter @csspicker/daemon test`.
- **롤백**: `git checkout -- packages/cli/src/proxy.test.ts packages/cli/src/generic-dev.test.ts`.

### Step 6. 전체 검증 및 정합성 리뷰 (AC-8)
- **작업**: 전체 정적 분석·테스트·빌드 실행 및 2-pass 정합성 리뷰 수행.
- **검증 명령**:
  - `pnpm --filter csspicker test`
  - `pnpm --filter @csspicker/daemon test`
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm test`
  - `pnpm build`
- **롤백**: 실패 Step으로 회귀.

## 3. Intent 태스크 매핑
> `intent.md` 현재 상태: `T-01 [P1] (착수 시 분해 예정)` — `active` 전이 시 아래 매핑으로 분해한다.

| Intent 태스크 (착수 시 분해안) | 대응 Plan Step | 대응 Spec FR/AC |
| :--- | :--- | :--- |
| T-01 (현행 403·409·종료 멈춤 재현) | Step 1 | 인계 지시 |
| T-02 (공유 계약 §6.4.4 선행 갱신) | Step 2 | FR-3, AC-3 |
| T-03 (`proxy.ts` Host·Origin·WS 상한·종료 핸들) | Step 3 | FR-1·4·5·6·7, AC-1·4·5·6 |
| T-04 (`generic-dev.ts`·`vite-dev.ts` Host 검증 및 종료 정리) | Step 4 | FR-2·7, AC-2·7 |
| T-05 (기존 테스트 3건 갱신 + 보안/권한/WS/종료 테스트) | Step 5 | AC-1·2·4·5·6·7 |
| T-06 (전체 검증 및 정합성 리뷰) | Step 6 | AC-8, NFR-1~5 |

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A SSOT)**:
  `게이트: 필수(하드) / 근거: ① 보안 경계(Host·Origin 권한·WS 상한) 변경 및 공유 계약 SSOT(§6.4.3) 갱신 / 방식: 2-pass`
- **테스트·정적 분석 검증 명령** (CLI 패키지명은 `@csspicker/cli`가 아닌 **`csspicker`**, `packages/cli/package.json:2`):
  1. `pnpm --filter csspicker test` (Exit 0)
  2. `pnpm --filter @csspicker/daemon test` (Exit 0)
  3. `pnpm typecheck` (Exit 0)
  4. `pnpm lint` (Exit 0)
  5. `pnpm test` 및 `pnpm build` (Tier 3 전수 확인, Exit 0)
- **브라우저 검증**: 본 작업은 Node CLI 프록시(`packages/cli`) 및 계약 문서 한정(F-E UI 변경 없음)이므로 브라우저 검증은 비F-E 사유로 미수행 처리한다(프록시 E2E는 후속 `INT-20261225-003528` 담당).
- **보안·품질 완료 기준**:
  - 토큰 원문이 로그·stdout·응답 본문·헤더에 0건 노출(NFR-1).
  - 모든 수정 파일 UTF-8 (No BOM)·순수 LF·파일 끝 개행(NFR-4).
  - 2-pass `zAgent-conformance-reviewer` `PASS` 또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES`.

## 5. 리스크 · 파급
| 리스크 / 파급 | 대응 |
| :--- | :--- |
| 기존 고정 테스트 3건(`proxy.test.ts:91,189,321`) 실패 | Step 5에서 새 계약(`Origin` 일관 설정 + `/style-previews/` 근거 없음 예외 유지)으로 동시 갱신 |
| `attachCsspickerWsProxy` 반환형 변경(`void` → `CsspickerWsProxyHandle`) | 호출부(`generic-dev.ts:330`, `vite-dev.ts:88`, `proxy.test.ts`)만 확인·갱신; 반환값 무시 호출도 TS 호환되어 하위 호환성 유지 |
| `generic-dev` 일반 경로 Host 차단으로 커스텀 로컬 도메인 거부 가능성 | `127.0.0.1` 바인딩 및 루프백 전용 전제와 일치(§9 R-1) |
| 선행 `INT-20261224-123630` AC-15와의 불일치 오해 | Step 2에서 `INT-20261204-014556` spec §6.4.4에 AC-15 대체 명시 |
| 후속 `INT-20261225-003528`(프록시 E2E 보강) 선후 관계 | 본 intent 완료·검증 후 `INT-20261225-003528` 진행 |

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: 403/409 및 WS 종료 멈춤 재현 확인"] --> S2["Step 2: 공유 계약 spec §6.4.4 선행 갱신"]
  S2 --> S3["Step 3: proxy.ts Host 검증·Origin 일반화·WS 상한·close 핸들"]
  S3 --> S4["Step 4: generic-dev.ts·vite-dev.ts Host 검증 및 wsProxy.close 연동"]
  S4 --> S5["Step 5: 기존 테스트 3건 갱신 + 권한/보안/WS/종료 테스트 추가"]
  S5 --> S6["Step 6: csspicker·daemon test, typecheck, lint, build + 2-pass 리뷰"]
```
