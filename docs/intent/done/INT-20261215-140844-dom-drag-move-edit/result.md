# Result: 드래그 기반 DOM 이동(순서 변경·컨테이너 이동) 편집 및 계약 확장
- Intent: [INT-20261215-140844](intent.md) | 완료일: 2026-12-16 | Tier: 3 (자동 판정) | Spec/Plan: [spec.md](spec.md) · [plan.md](plan.md)

## 결과 요약
- 브라우저에서 요소를 드래그해 같은 부모 내 순서를 바꾸는(`reorder`) `dom_move` 편집을 공유 계약 `DomMoveMutationSchema`(`014556` §6.1.13 선행 갱신)로 구조화하고, `@csspicker/daemon` 복수 좌표(이동 대상·기준 요소) 역매핑·워크스페이스 격리와 `@csspicker/mcp-server` `dom_move` 뷰까지 에이전트 전달 경로를 완성했다.
- `@csspicker/extension`에 Pointer Events 드래그·Shadow DOM Drop Indicator·Undo/Redo(50건 FIFO)와 FR-09 상호작용 규칙(Reset LIFO 원복+경고, 전송 in-flight 잠금, 탭별 카운트·이동 모드, 커밋 전 Undo 숨김, UUID v4 `clientChangeId`)을 구현했다.
- Tier 3 전수 검증(lint·불변식·format·typecheck·`pnpm test` 1659/0·build·E2E core 39/39·`ui-shadcn` 14/14, 모두 exit 0)과 정합성 게이트 `필수(하드)` 2-pass PASS_WITH_NOTES(신규 차단 결함 0)를 완료했다.

## 변경 산출물
| 경로 | 변경 | 핵심 내용 1줄 |
| :--- | :--- | :--- |
| `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` | 수정 | 공유 계약 SSOT §6.1.13 `DomMoveMutationSchema` 선행 갱신 |
| `packages/shared/src/schemas/dom-move.ts` · `dom-move.test.ts` | 신규 | `dom_move` mutation 유니언 스키마(`movedElementSource`·`referenceElementSource`·`newPosition`·`action`) 및 테스트 |
| `packages/shared/src/schemas/{pending-change,mcp}.ts` · `constants.ts` · `index.ts` · `testing/fixtures.ts` (+ `{pending-change,mcp,http}.test.ts`) | 수정 | PendingChange·MCP 계약에 mutation 연결, 상수·export·fixture 및 하위 호환 테스트 |
| `packages/daemon/src/{change-store,pipeline/change-pipeline,routes/changes,isolation/workspace-isolation-filter,testing/fixtures}.ts` (+ `*.test.ts`) | 수정 | 복수 좌표 역매핑, `dom_move` 워크스페이스 격리·큐 통과 |
| `packages/mcp-server/src/{pending-view,tools}.ts` (+ `*.test.ts`) | 수정 | `dom_move` 응답 뷰 매핑 및 도구 description 반영 |
| `packages/extension/lib/overlay/{dom-move-controller,dom-move-history,drop-indicator}.ts` (+ `*.test.ts`) | 신규 | Pointer Events 드래그 컨트롤러, Undo/Redo 히스토리(50 FIFO), Shadow DOM Drop Indicator |
| `packages/extension/lib/edit-store/dom-move.ts` · `dom-move.test.ts` | 신규 | `dom_move` draft·Reset LIFO 원복·전송 잠금 스토어 로직 |
| `packages/extension/lib/edit-store/{effects,provider,reducer,selectors,types}.ts(x)` (+ `effects.test.ts`·`types.test.ts`) | 수정 | 탭별 카운트·이동 모드·in-flight 잠금 상태 연동 |
| `packages/extension/lib/{diff/draft,fiber/find-fiber,fiber/resolve-react-target,main-world/install,ids/uuid,testing/edit-item}.ts` (+ `draft.test.ts`·`uuid.test.ts` 신규) | 수정 | draft mutation 직렬화, 대상·기준 요소 좌표 해석, 비React 폴백 위치, UUID v4 `clientChangeId` |
| `packages/extension/lib/messages/{background-router,install-content,schemas,types}.ts` (+ `*.test.ts`) | 수정 | DOM 이동·Undo/Redo·원복 메시지 계약 및 라우팅 |
| `packages/extension/components/{BatchQueue,EditPanel,PickToolbar,QueueItemRow}.tsx` · `entrypoints/sidepanel/App.tsx` (+ `BatchQueue.test.tsx`·`PickToolbar.test.tsx`·`QueueItemRow.dom-move.test.tsx` 신규) | 수정 | 이동 모드 토글·Undo/Redo·카운트·`dom_move` 큐 항목 UI |
| `e2e/tests/core/dom-move.spec.ts` · `e2e/tests/ui/dom-move-ui.spec.ts` | 신규 | `dom_move` 코어 E2E 및 Chrome MV3 SidePanel 드래그 UI E2E |
| `e2e/playwright.config.ts` · `e2e/support/{csspicker-policy,draft,driver-flow,ui}.ts` · `e2e/tests/{core,ui}/*.spec.ts`(기존 6건) | 수정 | E2E 헬퍼·설정 연동 및 계약 변경 반영 |

## 검증 결과
| 항목 | 결과 | 증거(출처) |
| :--- | :--- | :--- |
| 설계 (`zAgent-code-planner`) | 완료 | `plan.md` 및 `spec.md` §1~§10 기반 Tier 3 설계(FR-09 규칙은 사용자 결정 1안으로 spec 추가) |
| 정적 분석·린트 | Pass | `pnpm lint`(기존 경고 1건 `RangeInput.test.tsx:98`, 신규 0) · `pnpm lint:invariants`(16/0) · `pnpm format:check`(468 files) · `pnpm typecheck` · `pnpm typecheck:e2e` · `pnpm build` — `zAgent-code-tester` 원시 출력 Exit 0 |
| 단위·통합 테스트 | Pass | `pnpm test` 1659 pass / 0 fail(shared 204·vite-plugin 10·daemon 560·extension 831·mcp-server 54) — `zAgent-code-tester` 원시 출력 Exit 0 |
| 브라우저 검증(ego→Aside→Playwright) | Pass | 프로젝트 Playwright E2E로 수행: `pnpm test:e2e:core` 39/39 · `ui-shadcn` 14/14(`dom-move-ui.spec.ts` 포함, 콘솔 에러 0건) — Exit 0. ego-browser는 페어링이 필요한 unpacked 확장 로드 불가로 Playwright 폴백 |
| 전역 배포(sync/Status)·인코딩 | 미수행(사유: 전역 배포 대상 `[배포·계약 자산 경로]` 변경 없음) / 인코딩 Pass | intent 문서 UTF-8(No BOM)·순수 LF 확인, 소스는 `pnpm format:check` 468 files Exit 0 |
| 정합성 게이트 | `필수(하드)` / 근거: ① Tier 3, ② 공개 계약 변경(`@csspicker/shared` `DomMoveMutationSchema`) / 방식: 2-pass / 미검증: 없음 | 오케스트레이터 게이트 판정 기록(§A 매트릭스) |
| zAgent-conformance-reviewer | PASS_WITH_NOTES | 1차 순방향 PASS_WITH_NOTES · 2차 반증 전용 PASS_WITH_NOTES, 신규 차단 결함 0(NOTE는 아래 후속 항목, 모두 비차단) |

### 반복 이력
- 정합성 리뷰 1~4회차 FAIL 수정: NFR-01 spec 문구(사용자 결정 A) · Undo/Redo 재조회 식별성 · 비React 폴백 위치 · E2E 포맷 churn · `revertById` 비최상단/redo/누락 경고 · Reset 시 히스토리 초기화 · FR-09 규칙 spec 추가(사용자 결정 1안) 및 E1~E6 구현.
- 수정 예산(규칙 5 합산 3회)은 사용자 승인으로 연장했다.

## 잔여 리스크 및 후속
- 후속 intent 후보(최종 정합성 리뷰 비차단 NOTE):
  - 이중 전송 시 잠금이 조기 해제됨(boolean 잠금, 카운터 아님; 전송 중 Send 버튼 비활성화 미적용).
  - SPA hash/URL 변경 시 `dom_move` draft가 DOM 원복 없이 폐기됨(기존 동작).
  - 단일 왕복 내 Undo 후 Send 시 이론적 경합.
  - 전송 in-flight 중 커밋된 드래그는 전송 완료 clear 후 Undo 히스토리를 잃음.
  - 숨겨진 undone draft가 Reset/내비게이션 전까지 메모리에 잔존.
  - 사이드패널 재오픈 시 다음 커밋 전까지 카운트 0 표시.
  - 300ms 창 내 히스토리 상한 초과 시 이동 1건 유실 가능(가능성 매우 낮음).
- 알려진 제약: 1차 지원 범위는 같은 부모 내 순서 변경(`reorder`)만 해당(다른 컨테이너로 옮기는 `reparent`는 범위 밖) / 롤백: `git revert` 또는 대상 브랜치 원복.

## 참조
- 요구: [intent.md](intent.md) · 명세: [spec.md](spec.md) · 계획: [plan.md](plan.md)
- 워크로그: 미기록(사유: 저장소에 `docs/works/` 부재) · 커밋/PR: `- (미확정)`
