---
id: INT-20261225-003523
title: CLI 프록시 Host 검증·요청 출처 권한·WS 상한과 종료 정리
status: done
priority: P1
created: 2026-12-25
updated: 2026-12-25
updated_at: 2026-12-25T00:35:23+09:00
---

# Intent: CLI 프록시 Host 검증·요청 출처 권한·WS 상한과 종료 정리

## 문제 (Problem)
- (a) CLI 프록시가 Host 헤더를 검증하지 않는다. 데몬은 검증하지만 프록시가 Host를 `127.0.0.1:<port>`로 바꾸고 마스터 토큰을 붙이므로 DNS Rebinding 방어가 무력해진다.
- (b) 프록시가 Origin을 지우고 데몬은 Origin 없는 요청을 `'mcp'`로 분류한다. 그래서 프록시 경유 패널 요청이 거부되거나 권한이 낮아지고, 반대로 MCP 전용 라우트가 통과한다(코드 판독, 실행 확인 없음).
- (c) WS 프록시의 `pending` 배열에 개수·바이트 상한이 없고 `maxPayload`도 없다.
- (d) generic 경로에서 `/__csspicker/ws` 소켓을 닫을 방법이 없어, 패널이 연결된 채 Ctrl+C를 누르면 종료가 멈출 수 있다(실제 CLI로는 미확인).
- 영향: `csspicker dev`로 패널을 쓰는 모든 사용자.

## 제안 결과 (Proposed outcome)
- 허용되지 않은 Host로 온 프록시 요청은 토큰이 붙기 전에 거부된다.
- 프록시 경유 패널에서 시안 선택·확정·되돌리기·수정과 강제 해제가 데몬 직접 연결과 같은 권한으로 동작한다.
- 패널 출처 요청이 MCP 전용 `POST /previews`를 통과하지 못한다.
- WS 대기 메시지는 정해진 상한을 넘지 않는다.
- 패널이 연결된 상태에서도 CLI 종료가 멈추지 않는다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: `csspicker dev` 사용자(generic 래퍼·Vite 래퍼).
- 모듈: `packages/cli/src/proxy.ts`, `packages/cli/src/generic-dev.ts`, `packages/daemon/src/security.ts` 및 각 테스트.

## 제약 (Constraints)
- 실제 우회 범위는 아이디어 문구보다 좁다(코드 판독): 리바인딩 페이지의 POST와 WS는 비루프백 또는 `null` Origin 때문에 403이고, 통과하는 것은 Origin이 없고 `no-referrer`로 Referer도 뺀 same-origin GET이다. `/changes` 같은 조회가 노출될 수 있다.
- INT-20261224-123630 AC-15("다른 경로에서 프록시가 보내는 헤더는 이전과 같다")를 대체하는 변경이므로, spec에 그 결정을 대체한다고 적는다.
- 현재 동작을 고정한 기존 테스트 3건을 함께 바꿔야 한다: `packages/cli/src/proxy.test.ts`의 API 프록시 테스트(`/changes`의 상위 Origin은 undefined), AC-15 테스트(Origin 설정은 style-previews만), WS 브리지 테스트(WS에 Origin 없음).
- 권한 계약 원문은 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6.4.3(2차 인증)과 §6.4.4(D-22)이다. 계약을 바꾸면 이 문서를 먼저 갱신한다(AGENTS.md §4-2).
- 페어링 토큰을 로그·stdout·커밋에 남기지 않고, 데몬은 `127.0.0.1`에만 바인딩한다(AGENTS.md §4-6).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: [P1] CLI 프록시 Host 헤더 미검증(DNS Rebinding 우회) 및 Origin 제거로 인한 데몬 권한 'mcp' 강등 수정, WS 프록시 pending 상한·종료 정리 추가 — packages/cli/src/proxy.ts, generic-dev.ts, packages/daemon/src/security.ts (2026-12-24 종합 진단) (출처: IDEA-20261224-114757)
- D-01: `/style-previews/` 경로의 Origin 처리는 제외하고 남은 (a)~(d)만 다룬다 — 근거: INT-20261224-123630 FR-8에서 이미 해결됨
- 참조: `packages/cli/src/proxy.ts` `isLoopbackProxyRequestAllowed` — Origin, Referer, `sec-fetch-site: cross-site`만 검사. Host를 보는 곳은 `isFromLoopbackPage`의 style-previews GET 분기뿐
- 참조: `packages/cli/src/proxy.ts` `FORBIDDEN_REQUEST_HEADERS`가 origin 제거, `packages/daemon/src/security.ts` Origin이 없으면 `'mcp'`로 분류, 같은 파일 `isAllowedHost`가 데몬 Host 검증
- 참조: `packages/daemon/src/routes/previews.ts` `POST /previews/:id/decision` → 프록시 경유 403(시안 선택·확정·되돌리기·수정 실패)
- 참조: `packages/daemon/src/routes/changes.ts` `POST /changes/release` → `force=false`. 패널은 `{ids}`만 보내므로(`packages/embed/lib/edit-store/daemon-adapter.ts`) 강제 해제가 토큰 검증에 걸림(예상 409)
- 참조: `packages/daemon/src/routes/agents.ts` `PUT /agents/config`, `packages/daemon/src/routes/runs.ts` `/runs` → 403. 이를 쓰는 `use-agent-run.ts`는 현재 embed에서 미도달
- 참조: `packages/daemon/src/routes/previews.ts` `POST /previews` → MCP 전용인데 프록시 요청이 통과
- 참조: `packages/cli/src/proxy.ts` `attachCsspickerWsProxy` — `pending` 상한 없음(누적은 업스트림이 CONNECTING인 동안만), `void` 반환으로 연결을 닫을 방법 없음. 데몬은 `packages/daemon/src/ws-hub.ts`에 `maxPayload` 있음
- 참조: `packages/cli/src/generic-dev.ts` `close()`는 HMR용 `tunnels`만 파괴. `rewriteUpstreamHeaders`가 Host와 Origin을 업스트림 값으로 바꿔 사용자 개발 서버의 자체 Host 검사도 우회됨
- 참조: Vite 8.4.1은 자체 Host 검사가 플러그인 훅보다 먼저 등록되고(`chunks/node.js:26090` → `:26096`) 소켓을 직접 파괴한다(`node.js:26143-26154`). 따라서 (d)는 Vite 경로에 해당하지 않음
- 참조: `docs/intent/done/INT-20261224-123630-llm-async-layout-preview-pipeline/spec.md` §2 Out-of-scope "일반 해결"은 범위 밖·"별도 intent 후보", §9 R-2
- 범위 밖·전제: `/style-previews/` Origin 처리, 에이전트 설정·실행 UI의 재연결은 다루지 않는다.
- 환경·재현: HEAD `06d96d3`, pnpm 모노레포. Node v24.22.2 최소 재현에서 업그레이드된 소켓이 열려 있으면 `closeAllConnections()` 뒤에도 `server.close()` 콜백이 3초 안에 오지 않았다. 미확인: 프록시 경유 403·409와 CLI 종료 멈춤의 실제 실행 결과, Vite 8.4.1 외 버전의 Host 검사 순서
- 인계 지시: 첫 행동은 `csspicker dev` 프록시 경유로 403·409와 종료 멈춤을 재현하는 것이다. 프록시 E2E 보강(INT-20261225-003528)보다 먼저 처리한다. 구현 착수 전 `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md`를 작성한다(Spec/Plan Gate 선행).
- 관련 intent: INT-20261225-003528

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P1] 프록시 경유 403·409와 WS 연결 중 종료 멈춤 재현 (plan Step 1) (2026-12-25)
- [x] T-02 [P1] 공유 계약 §6.4.4 선행 갱신 (plan Step 2, FR-3) (depends: T-01) (2026-12-25)
- [x] T-03 [P1] `proxy.ts` Host 검증·Origin 설정·WS 상한·종료 핸들 구현 (plan Step 3, FR-1·4·5·6·7) (depends: T-02) (2026-12-25)
- [x] T-04 [P1] `generic-dev.ts`·`vite-dev.ts` Host 검증 및 종료 정리 연동 (plan Step 4, FR-2·7) (depends: T-03) (2026-12-25)
- [x] T-05 [P1] 기존 테스트 3건 갱신 및 보안·권한·WS·종료 테스트 추가 (plan Step 5, AC-1·2·4·5·6·7) (depends: T-04) (2026-12-25)
- [x] T-06 [P1] 전체 검증 및 2-pass 정합성 리뷰 (plan Step 6, AC-8) (depends: T-05) (2026-12-25)

## 결과
- 완료일: 2026-12-25. 프록시의 `Host` 검증, 패널 요청의 `'extension'` 권한, WS 상한, 연결 중 종료를 고쳤다(`csspicker` 단위 289건 통과, 정합성 2-pass `PASS_WITH_NOTES`).
- 프록시 경유로 에이전트 설정·실행과 강제 해제가 이제 허용된다. INT-20261225-011036은 착수 전에 재검토한다.
- 상세: [result.md](result.md)
