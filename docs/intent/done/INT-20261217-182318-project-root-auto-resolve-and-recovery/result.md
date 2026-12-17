# Result: 프로젝트 루트 자동 확정 및 기존 '루트 미확정' 항목 자동 복구
- Intent: [INT-20261217-182318](intent.md) | 완료일: 2026-12-17 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 루프백 페이지 경로 힌트와 WSL↔Windows 경로 브리지를 기반으로 `page-hint-walkup` 자동 확정(유일 후보만)과 TTL 메모리 캐시를 구현했다.
- 후보 조회·1클릭 고정·직접 경로 입력·`InspectorPanel` 바인딩 표시/해제/재선택 UI를 추가했다.
- 루트 확정 시 기존 pending/claimed 항목을 재등록 없이 전체 재검증해 `change:revalidated`로 반영한다(Pending 자동 전송·에이전트 자동 실행 없음).

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | §6.1.5·§6.4.4·§6.6.1·§6.6.5 계약 선행 갱신 |
| `packages/shared/src/{constants.ts,index.ts,schemas/verification.ts,schemas/pending-change.ts,schemas/http.ts,schemas/ws-events.ts}` 및 대응 테스트 | 수정 | 루트 후보·바인딩·페이지 경로 힌트·재검증 패치·WS 이벤트 스키마·상수 확장 |
| `packages/daemon/src/root/project-root-resolver.ts` | 수정 | `page-hint-walkup` 확정·`hintCache` TTL·후보 inspect |
| `packages/daemon/src/root/project-root-revalidator.ts` | 신규 | 바인딩 변경 시 기존 항목 재검증 오케스트레이터 |
| `packages/daemon/src/routes/project-roots.ts` | 수정 | 후보 조회·고정 라우트 추가 |
| `packages/daemon/src/pipeline/change-pipeline.ts` | 수정 | `sourcePathHints` 수집·`revalidate` 계산 공유 |
| `packages/daemon/src/change-store.ts` | 수정 | `warnings` 패치·`change:revalidated` 발행 |
| `packages/daemon/src/anchor/code-anchor-verifier.ts` | 수정 | 앵커 캐시 키 `reason` 포함 |
| `packages/daemon/src/server.ts` | 수정 | resolver/revalidator·라우트 조립 및 dispose |
| `packages/embed/lib/edit-store/{daemon-adapter.ts,types.ts,reducer.ts,batch.ts,store-context.ts,provider.tsx}` | 수정 | `/project-roots` 클라이언트·후보/바인딩 상태·`change:revalidated` 반영 |
| `packages/embed/components/{QueueItemRow.tsx,BatchQueue.tsx}`·`packages/embed/embed/InspectorPanel.tsx` | 수정 | 후보 목록·1클릭 고정·직접 경로 입력·바인딩 표시/해제/재선택 UI |
| `e2e/tests/ui/project-root-candidates.spec.ts` | 신규 | 후보 표시·1클릭 고정·기존 항목 자동 복구 E2E |
| 대응 단위·통합·E2E 테스트 다수 | 수정/신규 | shared·daemon·embed 단위/통합 및 기존 E2E 회귀 보강 |
| `docs/intent/done/INT-20261217-182318-project-root-auto-resolve-and-recovery/**` | 신규/이동 | `intent.md`·`spec.md`·`plan.md`·`result.md` 완료 전이(`active/` → `done/`) |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | Tier 3·§A `필수(하드)` 2-pass 설계 명세 |
| 정적 분석·린트 | Pass | `pnpm lint` exit 0 (oxlint 기존 경고 1건 `RangeInput.test.tsx:98`, `lint:invariants` 18 tests pass, `verify-docs` r1~r5=0), `pnpm typecheck`·`pnpm typecheck:e2e`·`pnpm format:check`(548 files) exit 0 |
| 단위·통합 테스트 | Pass | `pnpm test` exit 0 (2013 tests: shared 227·daemon 687·embed 928·cli 106·mcp-server 55·vite-plugin 10), `pnpm build` exit 0 |
| 브라우저 검증(ego→Aside→Playwright) | Pass(프로젝트 Playwright 폴백) | `ego-browser`/`Aside MCP` 미가용 → Playwright: `ui-shadcn` 15 passed(4.1m), 루트 `pnpm test:e2e` 60 passed/27 files(19.6m), 콘솔 에러 0 |
| 전역 배포(sync/Status)·인코딩 | 해당 없음(배포 경로 변경 0) · 인코딩 Pass | 변경·신규 텍스트 파일 UTF-8 No BOM·CR 0·EOF LF, `.bak` 0, 신규 외부 의존성 0 |
| 정합성 게이트 | `필수(하드)` / 근거: ① Tier 3 · ② 공개 계약 변경(shared 스키마·HTTP/WS 이벤트·코어 계약 §6 선행 갱신) / 방식: 2-pass(재판정 1회차 포함) / 미검증: AC-10 편집 시각 선후는 단일 워킹트리로 입증 불가 — 비차단(계약 내용·shared 스키마 일치·전체 2013 테스트/typecheck 통과) — 최종 `PASS_WITH_NOTES` | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | `PASS_WITH_NOTES` | 1차(순방향)·2차(반증 전용, 1차 리포트 배제) 모두 `PASS_WITH_NOTES`, 신규 결함 0건, 중복 0건, 컨벤션 13종 PASS |

## 잔여 리스크 및 후속
- 후속 intent 후보: Windows/WSL 실환경 E2E 검증(현재 Linux fake fs·경로 정규화 E2E로 대체 검증, 비차단)
- 알려진 제약: Windows/WSL 실제 OS 경계 E2E 미실행(Linux 환경) / `ego-browser`·`Aside MCP` 미가용으로 Playwright 폴백 / 기존 `RangeInput.test.tsx:98` oxlint 경고(비차단) / 비차단 관찰(코어 계약 §6.6.1 문구 미세 중복·`spec.md` §6.2 초안 경로명) / 롤백: `git revert 61ede18` 및 본 전이 커밋 revert

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: `docs/works/` 미사용(미기록 사유: 활성 조건 미충족) · 커밋/PR: `61ede18` (51 files changed, 5240 insertions(+), 77 deletions(-))
