---
id: INT-20261206-130548
title: 데몬 요청 경로 부하 방어 — 동기 파일 I/O 비동기화·캐시 및 입력 상한
status: planned
priority: P2
created: 2026-12-06
updated: 2026-12-06
updated_at: 2026-12-06T14:55:00+09:00
---

# Intent: 데몬 요청 경로 부하 방어 — 동기 파일 I/O 비동기화·캐시 및 입력 상한

## 문제 (Problem)
- `POST /changes`·`GET /changes/pending`·`POST /changes/claim` 경로에서 동기 fs 호출(파일당 최대 5MiB 읽기 + maskCode 전체 처리)이 캐시 없이 요청마다 반복된다.
- 입력 상한이 본문 1MiB뿐이라 items 수·note·rawCss·전체 큐 크기 제한이 없고, `Promise.all`로 전 항목을 동시 처리한다.
- 결과: 대량 전송·잦은 폴링 시 이벤트 루프가 차단되어 WS·HTTP 응답이 지연된다(추정, 미측정).
- 영향: 데몬, extension 사이드패널(전송·WS 갱신), MCP 에이전트(pending 조회·claim).

## 제안 결과 (Proposed outcome)
- 요청 경로의 fs 호출을 비동기화하고, 파일 내용 캐시(엔트리 수 + 총 바이트 상한 예: 50MiB LRU, 키 `mtimeMs + size + ino` 조합으로 atomic rename 대응)·**Single-flight(in-flight coalescing, 동일 파일 다건 동시 요청 시 캐시 스탬피드/Thundering Herd 방지를 위해 진행 중 파일 읽기·마스크 `Promise` 공유)** 및 `GET /changes/pending` 폴링 부하 완화용 앵커 검증 결과 캐시(`(file, mtimeMs, size, ino, location)`)를 도입해 반복 읽기·maskCode·앵커 재검증을 줄인다.
- items·changes·note·rawCss·전체 pending 큐에 상한을 도입하고, 스키마 검증 초과는 `400`, 큐·동시성 초과는 `429`와 명확한 에러를 반환한다. `INT-20261206-011544` 연계 큐 DoS 방어로 스토어에 잔존하는 `path-outside-project-root` 차단 항목은 짧은 TTL(예: 10분) 자동 정리 또는 pending 큐 상한(1000개) 도달 시 우선 축출(evict)한다.
- 단일 요청 내 무제한 `Promise.all` 제한에 더해 **데몬 전역 in-flight 동시 처리 상한(초과 시 `429`)**과 `ws-hub` 동시 연결 수 상한·**WebSocket 백프레셔(`broadcast` 시 `client.bufferedAmount` 상한 초과 연결 `terminate()`) 및 좀비 연결 회수용 주기적 `ping/pong` 하트비트**를 도입한다.
- `GET /pair?code=` 타이밍·브루트포스 방어를 위해 `packages/daemon/src/pair-code.ts`에 `crypto.timingSafeEqual` 적용 및 연속 실패 상한(예: 5회 실패 시 활성 코드 즉시 폐기)을 추가한다.
- `path-candidates.ts` `readdir` 스캔 시 엔트리 수·재귀 깊이 상한을 점검·강제해 대형 디렉터리 폭주를 방지한다.
- AC: 부하 재현 테스트(1MiB 내 소형 항목 다수 POST, pending 폴링 반복, 동시 요청·WS 연결 초과)에서 개선 전 대비 응답 지연 감소를 수치로 확인하고, 스키마 상한 초과는 `400`·큐/전역 동시성 초과는 `429`로 거부되며 기존 정상 일괄 전송은 회귀 없이 통과한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 사이드패널에서 변경을 일괄 전송하는 개발자, MCP로 pending 조회·claim하는 에이전트.
- `packages/daemon`: `src/fs-deps.ts`, `src/pipeline/change-pipeline.ts`, `src/anchor/code-anchor-verifier.ts`, `src/anchor/definition-location-resolver.ts`, `src/path/path-candidates.ts`, `src/root/workspace-root.ts`, `src/root/project-root-resolver.ts`, `src/isolation/workspace-isolation-filter.ts`, `src/routes/changes.ts`, `src/http/json.ts`, `src/change-store.ts`, `src/ws-hub.ts`, `src/pair-code.ts`, `src/routes/pair.ts`.
- `packages/shared`: `src/schemas/http.ts`, `src/schemas/pending-change.ts`, `src/constants.ts`(상한 상수 추가 시).
- `packages/extension`·`packages/mcp-server`: 400/429 에러 응답 처리 경로(계약 변경 파급 확인).

## 제약 (Constraints)
- shared 스키마 상한 추가는 공유 계약 변경 → AGENTS.md §4.2에 따라 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 먼저 갱신한 뒤 `packages/shared`에 반영.
- shared 수정 시 `pnpm test`·`pnpm typecheck` 실행(AGENTS.md §4.7), 단일 패키지 수정은 `pnpm --filter <pkg> test`.
- 기존 정상 사용(일괄 전송) 회귀 금지.
- 선행 의존: `INT-20261206-011544`(P1, projectRoot 경로 위조 방어) 완료 후 착수한다(동일 데몬 6개 파일 충돌 방지 — `project-root-resolver.ts`·`workspace-root.ts`·`workspace-isolation-filter.ts`·`routes/changes.ts`·`change-pipeline.ts`·`path-candidates.ts`).
- 상한 체계 정합: `INT-20261206-005538`의 `STYLE_REQUEST_MAX_LENGTH`와 상수 배치 위치(`@csspicker/shared` 단일 Export)·에러 코드 분류(`400` 스키마 검증 실패 vs `429` 큐·전역 동시성 초과)를 통일한다. 본문 1MiB(`CHANGES_BODY_LIMIT_BYTES`)와 개별 필드 상한(`items 100 × (note/rawCss 64KB)`)은 "소형 항목 다수(≤100건)" vs "대형 단건(≤64KB)" 각각의 상한이며, 전체 합산 상한은 기존 본문 1MiB가 최종 캡(cap) 역할을 한다.
- AGENTS.md §4.6 보안 불변 규칙 유지, 인코딩 UTF-8 No BOM·LF.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: 사용자 "내가 성능, 보안,최적화에서 놓친 부분이 더 있을까?" → 점검 결과 "반영해주세요." (출처: 대화 요청, 2026-12-06)
- D-01: 분해 — 그룹 1/1: P6 동기 I/O·S3 상한 묶음, 근거: ③ 동일 요청 경로·① 결합 시 이벤트 루프 차단이라는 결과 공유 / 폐기 대안: 2개 분리
- D-02: 착수 순서 및 상한·캐시 보강 기준 — `INT-20261206-011544`(P1) 완료 후 착수, 상한 상수는 `INT-20261206-005538` `STYLE_REQUEST_MAX_LENGTH`와 `@csspicker/shared` 위치·에러 코드(`400` 스키마 vs `429` 큐/전역 동시성) 통일, 캐시는 파일 내용(엔트리 수+총 바이트 예: 50MiB LRU, 키 `mtimeMs+size+ino`, **Single-flight in-flight `Promise` 공유로 캐시 스탬피드 방지**)과 앵커 검증 결과(`(file, mtimeMs, size, ino, location)`) 분리 운영, 전역 in-flight 동시 처리 상한(`429`)·`ws-hub` 동시 연결 상한·**`broadcast` `client.bufferedAmount` 초과 `terminate()` + 주기적 `ping/pong` 하트비트**·`readdir` 엔트리/깊이 상한·**`011544` 연계 `path-outside-project-root` 차단 항목 짧은 TTL(예: 10분) 자동 정리 또는 큐 상한 도달 시 우선 축출(evict)**·**`pair-code.ts` `crypto.timingSafeEqual` + 연속 실패 상한(예: 5회 실패 시 활성 코드 즉시 폐기)** 포함 — 근거: 파일 충돌 방지·메모리 폭주 및 atomic rename 스테일 차단·캐시 스탬피드/느린 WS 클라이언트/큐 DoS/페어링 코드 타이밍·브루트포스 방어 / 폐기 대안: 단일 요청 `Promise.all` 제한 및 mtime/size 단일 키 캐시만 적용
- 참조: `packages/daemon/src/fs-deps.ts:30-42` 동기 fs 주입
- 참조: `packages/daemon/src/pipeline/change-pipeline.ts:195-196` existsSync/realpathSync
- 참조: `packages/daemon/src/anchor/code-anchor-verifier.ts:832-835` statSync→readFileSync
- 참조: `packages/daemon/src/anchor/definition-location-resolver.ts:129-132` readFileSync
- 참조: `packages/daemon/src/path/path-candidates.ts:66,83-84,101,124-127,150` readdirSync/realpathSync
- 참조: `packages/daemon/src/root/workspace-root.ts:16,36,58-68` 동기 fs 상향 탐색
- 참조: `packages/daemon/src/root/project-root-resolver.ts:75-79,120-123` 동기 fs 호출
- 참조: `packages/daemon/src/isolation/workspace-isolation-filter.ts:72-76,105` 조회마다 앵커 재검증
- 참조: `packages/daemon/src/routes/changes.ts:64,92` 격리 필터 호출(pending·claim 경로)
- 참조: `packages/shared/src/constants.ts:21` 파일 최대 5MiB
- 참조: `packages/daemon/src/http/json.ts:7` `CHANGES_BODY_LIMIT_BYTES = 1024 * 1024`, `:42-45` too_big
- 참조: `packages/daemon/src/routes/changes.ts:40` 본문 상한 적용, `:46` `await Promise.all(parsed.data.items.map((item) => pipeline.process(item)))`
- 참조: `packages/shared/src/schemas/http.ts:25` `items: z.array(PendingChangeDraftInputSchema)` .max 없음
- 참조: `packages/shared/src/schemas/pending-change.ts:26-28` changes/rawCss/note .max 없음
- 참조: `packages/daemon/src/change-store.ts:118-120` 큐 상한 없음
- 참조: 보호 확인(범위 밖) — 소스맵 캐시 `sourcemap-resolver.ts:126-129`·`:188`·`:194-209`(60s TTL·200개), 종결 항목 1시간 정리 `change-store.ts:295-296`·`constants.ts:17`
- 참조: 관련 INT-20261206-005538(메모 단독 전송 styleRequest — 500자 상한 초안 정합 대상)
- 참조: 관련 INT-20261206-011544(projectRoot 경로 위조 방어 — 동일 resolver·격리 필터 파일 수정, 충돌 주의)
- 범위 밖·전제: 소스맵 캐시·종결 항목 1시간 정리는 이미 보호됨(변경 없음). 이벤트 루프 차단은 코드 분석 기반 추정이며 실측 전.
- 환경·재현: 미측정 — 착수 시 부하 테스트(예: 1MiB 내 소형 항목 다수 POST, pending 폴링 반복)로 기준 지연 측정.
- 인계 지시: `INT-20261206-011544` 완료 확인 후 착수한다. 먼저 부하 재현 테스트로 기준 지연을 측정한 뒤, 상한 수치 확정 → core-contract spec §6 갱신 → shared 상한(005538 상수 위치·400/429 분류 통일) → daemon 비동기화·파일/앵커 캐시(`mtimeMs+size+ino`, 50MiB LRU, Single-flight coalescing)·전역 in-flight/WS 연결(`bufferedAmount` terminate·`ping/pong` 하트비트)/`readdir` 상한·`011544` 연계 `path-outside-project-root` TTL/우선 축출·`pair-code.ts` `timingSafeEqual` 및 연속 실패 폐기 순으로 진행.
- 인계 지시: `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 후 구현, Tier 산정은 `zAgent-code-planner`(공유 계약 변경 → §A `필수(하드)` ② 예상).

## 미해결 질문 (Open questions)
- [x] 상한 수치(items 개수·note·rawCss 길이·전체 pending 큐 개수) — 권장 초안을 spec에서 제시할지, 실사용 데이터 측정 후 정할지. → 답변: spec에서 권장 초안 확정 — 넉넉한 기본값(예: 요청당 items 100개, note·rawCss 각 64KB, pending 큐 1000개)을 상수로 두고 실사용 후 조정, 최종 수치는 spec §6에서 확정 (2026-12-06)

## 작업 (Tasks)
- [ ] T-01 [P2] (착수 시 분해 예정)
