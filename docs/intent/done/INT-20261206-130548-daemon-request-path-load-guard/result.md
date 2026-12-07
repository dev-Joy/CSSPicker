# Result: 데몬 요청 경로 부하 방어 — 동기 파일 I/O 비동기화·캐시 및 입력 상한
- Intent: [INT-20261206-130548](intent.md) | 완료일: 2026-12-07 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 요청 경로 7개 모듈의 동기 fs 호출을 비동기화(AC-01)하고 파일+`maskCode` LRU(256 엔트리/50MiB)·앵커 결과 LRU(1024) 캐시를 도입해 pending 폴링 p50 57.9ms → 4.3~4.4ms(약 13배)·p95 66.6ms → 5.2~5.5ms로 개선했다.
- 입력·큐·동시성 상한을 계약화해 스키마 초과는 `400`, 큐 상한(1000)은 `429 queue-full`, 전역 in-flight(16) 초과는 `429 concurrency-limit`+`Retry-After`로 거부하고 outside-root 항목 TTL·축출, WS 연결·백프레셔, `pair-code` 타이밍 방어를 적용했다.
- extension·MCP까지 `429`(rate limited) 처리와 안내 문구 정합을 완료하고, 커밋 `d2fea99`(main)·버전 `0.1.52 → 0.1.53`로 마무리했다(작업 트리 clean).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `packages/shared/src/constants.ts` | 수정 | `MAX_ITEMS_PER_REQUEST`(100)·`MAX_CHANGES_PER_ITEM`(100)·`MAX_NOTE_LENGTH`/`MAX_RAW_CSS_LENGTH`(65,536)·`MAX_PENDING_QUEUE_SIZE`(1,000)·`OUTSIDE_ROOT_TTL_MS`(600,000) 단일 Export |
| `packages/shared/src/schemas/http.ts`·`pending-change.ts`·`index.ts` | 수정 | `items`·`changes`·`note`·`rawCss` Zod `.max()` 상한(초과 `400`) 및 `TooManyRequestsErrorSchema` Export |
| `packages/daemon/src/fs-deps.ts` 및 파이프라인·앵커·경로·루트·격리 필터 7개 모듈 | 수정 | 동기 fs → 비동기화(AC-01), `FsStatsLike`에 `mtimeMs`·`ino` 추가, `readdir` 스캔 상한 |
| `packages/daemon/src/cache/file-content-cache.ts`·`anchor-result-cache.ts` | 신규 | 파일+`maskCode` LRU(256 엔트리/50MiB, 키 `realpath+mtimeMs+size+ino`, Single-flight) 및 앵커 결과 LRU(1024) |
| `packages/daemon/src/http/in-flight-limiter.ts`·`json.ts` | 신규/수정 | 데몬 전역 in-flight 16 초과 시 `429 concurrency-limit` + `Retry-After`, 본문 상한 응답 정합 |
| `packages/daemon/src/routes/changes.ts`·`change-store.ts` | 수정 | 활성 큐 1000 초과 시 `429 queue-full`, outside-root 10분 TTL·FIFO 우선 축출·원자 거부 |
| `packages/daemon/src/ws-hub.ts`·`server.ts` | 수정 | WS 동시 연결 32·`bufferedAmount` 1MiB 초과 `terminate()`·30s `ping/pong` 하트비트 |
| `packages/daemon/src/pair-code.ts`·`routes/pair.ts` | 수정 | `tokensEqual`(`crypto.timingSafeEqual`)·Origin/Host 통과 요청 한정 5회 실패 시 활성 코드 폐기 |
| `packages/extension/lib/daemon-client/*`·`lib/edit-store/*`·`components/QueueItemRow.tsx`·`App.tsx` | 수정 | `rate_limited` 표시·재시도/백오프 처리, outside-root TTL 자동 정리 안내 문구 정합 |
| `packages/mcp-server/src/daemon-client.ts` | 수정 | `429` 응답 전파·처리 |
| `packages/daemon/src/**/*.test.ts`(캐시·큐·in-flight·비동기 파이프라인·부하 재현) | 신규/수정 | `changes.load.test.ts`·`change-store.queue.test.ts`·`change-pipeline.async.test.ts` 등 상한·캐시·동시성 회귀 가드 |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6 공유 계약(상한·`429` 스키마·WS·pair-code) 선행 갱신 |
| `e2e/tests/ui/daemon-429-notices.spec.ts` | 신규 | 429 안내(extension) 회귀 E2E — 검증 하네스 산출물(소스 로직 변경 0) |
| `package.json`·`VERSION`·`VERSION_HISTORY.md`·`CHANGELOG.md` | 수정 | 버전 `0.1.52 → 0.1.53` 및 변경 이력 기록 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | [plan.md](plan.md) §1 Tier 3 산정(공개 계약 변경·4개 패키지 파급·요청 경로 아키텍처 전환·보안 경로 변경) |
| 정적 분석·린트 | Pass | `pnpm format:check`·`pnpm typecheck`·`oxlint`·`node scripts/verify-invariants.mjs` Exit 0 (`pnpm lint` Exit 1은 기존 `docs/intent/planned/INT-20261207-165904-.../spec.md` 11건으로 본 diff 기여 0 — 비차단) |
| 단위·통합 테스트 | Pass | `pnpm test` 166 files / 1,283 tests (shared 147·daemon 423·extension 673·mcp-server 40) 전건 통과 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | `e2e/tests/ui/daemon-429-notices.spec.ts` 2회 연속 통과, 콘솔 에러 0건 |
| 전역 배포(sync/Status)·인코딩 | 해당 없음(전역 배포 대상 아님) | 저장소 내 `pnpm build` Exit 0, 텍스트 파일 UTF-8 No BOM·LF 유지 |
| 정합성 게이트 | `필수(하드)` / 근거: ① Tier 3 · ② 공개 계약 변경(`packages/shared` 스키마·`core-contract` spec §6) / 방식: 2-pass + 재판정 1회 / 미검증: 해당 없음 | 오케스트레이터 `§A` 판정 기록 — 최종 `PASS_WITH_NOTES`, 신규 결함 0건 |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 2-pass + 재판정 1회 결과 최종 `PASS_WITH_NOTES`, 신규 결함 0건(수정 루프 2회: FR-02 `file-too-large` 캐시 미적재, DoD 증거 보존) |

## 잔여 리스크 및 후속
- 후속 intent 후보: `pnpm lint`의 `verify-docs` 기존 11건(`docs/intent/planned/INT-20261207-165904-.../spec.md`) 정리 — 본 diff 기여 0건으로 별건 처리 필요
- 알려진 제약: `pnpm lint`(verify-docs 포함)는 기존 위반으로 Exit 1, 5MiB 상수 중복 정의·`MAX_WORKSPACE_SCAN_DEPTH<1` 죽은 분기·로드 테스트 콘솔 라벨 잔존은 비차단 노트로 유지 / 롤백: `git revert d2fea99` 후 `pnpm build`·데몬 재기동

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/WORKS_HISTORY.md` 미기록(사유: 저장소에 `docs/works/` 디렉터리 없음) · 커밋/PR: `d2fea99` (main, 버전 `0.1.53`)
