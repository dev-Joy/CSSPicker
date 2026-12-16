# Plan: 드래그 기반 DOM 이동(순서 변경·컨테이너 이동) 편집 및 계약 확장
- Intent: [INT-20261215-140844](intent.md) | Tier: 3 | 작성일: 2026-12-15
- Intent updated_at: 2026-12-15T14:19:25+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **판정 등급**: **Tier 3 (Strict)**
- **산정 근거**:
  1. **공개 계약 변경**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 공유 계약 SSOT 갱신 및 `@csspicker/shared`의 별도 mutation 유니언 스키마(`DomMoveMutationSchema`, `PendingChangeSchema`, HTTP/MCP 스키마) 확장이 수반된다.
  2. **모노레포 전 패키지 전역 파급**: `packages/shared` ← `packages/daemon` · `packages/mcp-server` · `packages/extension` 4개 패키지 모두에 걸쳐 스키마, 파이프라인, 격리 필터, MCP 응답, 오버레이·스토어·UI를 수정한다.
  3. **신규 F-E 인터랙션 및 상태 관리 도입**: Pointer Events 기반 드래그 이동·Drop Indicator(Shadow DOM)·DOM 미리보기 및 Undo/Redo 히스토리 스택을 신규 구현하므로 전체 빌드·정적 분석·단위 테스트·브라우저 검증이 필수다.

## 2. 실행 순서 (Steps)
> 각 Step은 원자적 단위로 수행하며, 선행 Step 검증 통과 후 다음 Step으로 진행한다. 기존 완료 기반(MV3, 데몬 바인딩, MCP 5종 도구, 스타일 편집 UI)은 재구현하지 않는다.

### Step 1: 공유 계약 SSOT 선행 갱신 (`014556` §6)
- **대상**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 (§6.1, §6.4, §6.5)
- **작업**:
  - 기존 스타일 전용 `PendingChange` 하위 호환 불변 규칙 명시.
  - `DomMoveMutationSchema`(`kind: 'dom_move'`, `action: 'reorder'`, `movedElementSource`, `referenceElementSource`, `newPosition`, 셀렉터·인덱스·선택적 `ReactTarget`/`listKeyHint`), `ChangeMutationSchema` 별도 유니언, HTTP/MCP 응답 확장 계약 반영.
  - 최종 HTML 전체 비전송 원칙 및 Zod 4 BaseSchema 파생 규약 명기.
- **검증**: 문서 diff 검토(기존 §6.1.6 스타일 필드 무삭제 확인, UTF-8 No BOM·순수 LF 확인).
- **롤백**: `git checkout -- docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md`

### Step 2: `@csspicker/shared` 별도 Mutation 유니언 스키마 및 타입 확장
- **대상**:
  - `packages/shared/src/schemas/dom-move.ts` (신규) 또는 `mutation.ts`
  - `packages/shared/src/schemas/pending-change.ts:18-96`
  - `packages/shared/src/schemas/http.ts:25-182`
  - `packages/shared/src/schemas/mcp.ts:13-98`
  - `packages/shared/src/constants.ts:1-38`
  - `packages/shared/src/index.ts:1-236`
  - 단위 테스트 `packages/shared/src/schemas/*.test.ts`
- **작업**:
  - Zod 4 제약(`pending-change.ts:21-22`, `superRefine` 부착 스키마에 `omit`/`pick`/`extend` 불가)을 준수해 Base object 스키마에서 Draft 입력 스키마를 파생하고, 스타일 전용 브랜치와 `dom_move` 브랜치를 유니언으로 조합.
  - `isDomMovePendingChange` 타입 가드 및 `McpPendingChangeSchema` 확장 구현.
  - `zod` (`^4.6.7`) 외 신규 런타임 의존성 추가 금지, NodeNext `.js` 확장자·`import type`·`as const` 유니언 준수.
  - 하위 호환성 회귀 테스트(기존 스타일 페이로드 100% 통과) + `dom_move` 정상/오류(`fromIndex === toIndex`, 금지 `action`, 누락 필드) 단위 테스트 작성.
- **검증**: `pnpm --filter @csspicker/shared test && pnpm typecheck && pnpm lint:invariants`
- **롤백**: `git checkout -- packages/shared` 및 신규 스키마 파일 삭제.

### Step 3: `@csspicker/daemon` 파이프라인 · 스토어 · 워크스페이스 격리 확장
- **대상**:
  - `packages/daemon/src/routes/changes.ts:96-271`
  - `packages/daemon/src/pipeline/change-pipeline.ts:430-590`
  - `packages/daemon/src/change-store.ts:79-449`
  - `packages/daemon/src/isolation/workspace-isolation-filter.ts:97-560`
  - 단위 테스트 `packages/daemon/src/**/*.test.ts`
- **작업**:
  - `change-pipeline.ts` (`resolveLocations` `443-529`, `process` `566-588`)에서 `dom_move` 항목의 `movedElementSource`와 `referenceElementSource` 복수 좌표를 모두 Source Map 역매핑하고 `change-store.ts` (`updateResolution` `280-292`)에 반영(`null` 좌표 안전 스킵).
  - `workspace-isolation-filter.ts` (`shouldExclude` `278-299`, `sanitizeForMcp` `355-418`)에서 `dom_move` 항목의 모든 `SourceLocation`을 전수 검사해 단 하나라도 워크스페이스 루트 밖이면 차단하고, MCP 노출 전 상대 경로 정제.
  - 동기 FS 호출 금지(`no-daemon-request-sync-fs`), `127.0.0.1` 바인딩·기존 큐 상한(`MAX_ITEMS_PER_REQUEST = 100`, `MAX_PENDING_QUEUE_SIZE = 1_000`) 유지.
  - 복수 좌표 역매핑·비React `null` 좌표·루트 탈출 차단 단위 테스트 작성.
- **검증**: `pnpm --filter @csspicker/daemon test && pnpm lint:invariants`
- **롤백**: `git checkout -- packages/daemon`

### Step 4: `@csspicker/mcp-server` `dom_move` 페이로드 노출 확장
- **대상**:
  - `packages/mcp-server/src/pending-view.ts:11-26`
  - `packages/mcp-server/src/daemon-client.ts:285-354`
  - `packages/mcp-server/src/tools.ts:16-127`
  - 단위 테스트 `packages/mcp-server/src/**/*.test.ts`
- **작업**:
  - `toMcpPendingChange`(`pending-view.ts:11-26`)가 기존 스타일 항목은 동일 형식으로, `dom_move` 항목은 `McpPendingChangeSchema`의 `dom_move` 구조(`movedElementSource`, `referenceElementSource`, `newPosition`, `action`, `fromIndex`, `toIndex`, 셀렉터, 선택적 `listKeyHint`)로 변환하도록 확장(최종 HTML 전체 문자열 미포함).
  - `daemon-client.ts` (`listPending` `286-318`)가 유니언 변경 응답을 정상 파싱하도록 검증.
  - 기존 MCP 도구 5종(`TOOL_NAMES`) 인터페이스 및 HTTP 전용 통신 규칙 유지.
  - 스타일 + `dom_move` 혼재 응답 단위 테스트 작성.
- **검증**: `pnpm --filter @csspicker/mcp-server test`
- **롤백**: `git checkout -- packages/mcp-server`

### Step 5: `@csspicker/extension` Pointer Events 드래그 이동 · Drop Indicator · Undo/Redo · UI 연동
- **대상**:
  - 오버레이·드래그: `packages/extension/lib/overlay/host.ts:4-36`, `highlight.ts:10-85`, `controller.ts:21-560`, 신규 `packages/extension/lib/overlay/dom-move-controller.ts` · `dom-move-history.ts` · `drop-indicator.ts`
  - 좌표 수집: `packages/extension/lib/fiber/resolve-react-target.ts:197-266`, `packages/extension/lib/pick/run-pick.ts:106-155`, `packages/extension/lib/main-world/install.ts:119-247`
  - 메시지: `packages/extension/lib/messages/types.ts:16-37`, `background-router.ts:74-100`, `install-content.ts:77-396`
  - 스토어·전송: `packages/extension/lib/edit-store/types.ts:26-156`, `reducer.ts:162-303`, `selectors.ts:25-60`, `effects.ts:32-254`, `batch.ts:68-152`, `daemon-adapter.ts:60-163`, `packages/extension/lib/diff/draft.ts:25-70`
  - UI: `packages/extension/components/PickToolbar.tsx:5-29`, `EditPanel.tsx:30-215`, `BatchQueue.tsx:9-109`, `QueueItemRow.tsx:12-200`
  - 단위 테스트 `packages/extension/**/*.test.ts(x)`
- **작업**:
  1. **오버레이 & Drop Indicator**: 기존 단일 Shadow DOM 호스트(`OVERLAY_HOST_ID`) 내부에 삽입선(`drop-indicator.ts`)을 `document.createElement` + CSSOM만으로 구현(`no-inner-html` 준수).
  2. **Pointer Events 드래그 이동(`reorder`)**: `pointerdown` → `4px` 임계 이동 → `pointermove`(`rAF` 스로틀, 같은 부모 형제만 대상, 축 판별 및 `before`/`after` 계산) → `pointerup` 시 `insertBefore` 미리보기 반영, `movedElementSource`/`referenceElementSource`/`listKeyHint`/셀렉터 수집. `fromIndex === toIndex`·형제 1개·`pointercancel`/`Escape` 시 no-op/취소.
  3. **Undo/Redo 히스토리 스택(`dom-move-history.ts`)**: 최대 50건 스택, `isConnected` 및 부모 일치 검증(React reconciliation 분리 시 안전 무효화 + 경고), 새 커밋 시 Redo 스택 초기화.
  4. **메시지·스토어·UI 연동**: `FEATURE_MESSAGE_TYPES`·`background-router.ts` 확장, `edit-store`에 이동 모드·히스토리 카운트·`dom_move` 드래프트 연동, `PickToolbar` 이동 모드/Undo/Redo 컨트롤 및 `QueueItemRow`(`summaryOf`) 이동 요약 렌더링.
  5. **단위 테스트**: `dom-move-history`(Undo/Redo, `!el.isConnected` 분리 복원 실패 처리), `dom-move-controller`(같은 부모 한정, `fromIndex === toIndex` no-op, 축/삽입 위치 판별), `edit-store` reducer·`QueueItemRow` 테스트 작성.
- **검증**: `pnpm --filter @csspicker/extension test && pnpm lint:invariants`
- **롤백**: `git checkout -- packages/extension` 및 신규 파일 삭제.

### Step 6: 전 패키지 통합 빌드 · 정적 분석 · 브라우저/E2E 검증
- **대상**: 워크스페이스 전체 및 `e2e/`(드래그 이동 + Undo/Redo + 데몬/MCP 라운드트립 E2E 케이스 추가)
- **작업**:
  - 드래그 순서 변경 → Undo/Redo → 데몬 전송 → `list_pending_changes` 구조화 응답 확인 E2E 시나리오 추가 및 실행.
  - 브라우저 검증(`ego-browser → Aside MCP → 프로젝트 E2E(Playwright)` 우선순위)으로 콘솔 에러 0건·Drop Indicator 정상 렌더링 확인.
- **검증**:
  - `pnpm lint`
  - `pnpm lint:invariants`
  - `pnpm format:check`
  - `pnpm typecheck`
  - `pnpm test`
  - `pnpm build`
  - `pnpm typecheck:e2e`
  - `pnpm test:e2e:core`
- **롤백**: `git checkout -- e2e/` (문제가 있는 E2E 케이스만 원복 후 수정 루프 재진입).

## 3. Intent 태스크 매핑
> `intent.md` 현재 상태는 `- [ ] T-01 [P2] (착수 시 분해 예정)` 1건이다. 착수(`planned` → `active`) 시 아래 매핑에 따라 `T-01`~`T-06`으로 분해하여 추적한다.

| Intent 태스크 | 대응 Plan Step | 주요 산출물 |
| :--- | :--- | :--- |
| `T-01` (착수 시 분해 예정) → `T-01` | Step 1 | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 갱신 |
| `T-01` 분해 후보 → `T-02` | Step 2 | `@csspicker/shared` 별도 mutation 유니언 스키마·하위 호환 테스트 |
| `T-01` 분해 후보 → `T-03` | Step 3 | `@csspicker/daemon` 복수 좌표 역매핑·워크스페이스 격리 확장 |
| `T-01` 분해 후보 → `T-04` | Step 4 | `@csspicker/mcp-server` `dom_move` 응답 매핑 및 테스트 |
| `T-01` 분해 후보 → `T-05` | Step 5 | `@csspicker/extension` Pointer Events 드래그 이동·Drop Indicator·Undo/Redo·UI |
| `T-01` 분해 후보 → `T-06` | Step 6 | 전체 빌드·불변식·단위·E2E/브라우저 통합 검증 |

## 4. 검증 계획 (DoD)
- **정합성 게이트 (§A)**: `게이트: 필수(하드) / 근거: ① Tier 3, ② 공개 계약 변경 / 방식: 2-pass`
- **정적 분석 · 불변식 · 포맷**:
  - `pnpm lint` (Exit 0)
  - `pnpm lint:invariants` (`scripts/verify-invariants.mjs`: shared 중복 선언 0건, `no-daemon-request-sync-fs` 0건, `no-inner-html` 0건, Exit 0)
  - `pnpm format:check` (Exit 0)
  - `pnpm typecheck` 및 `pnpm typecheck:e2e` (Exit 0)
- **단위 · 통합 · 빌드**:
  - `pnpm test` (전 4개 패키지 단위 테스트 전체 통과, 기존 스타일 전용 하위 호환 테스트 단언 보존 통과 — 유니언 타입 좁히기 보정(타입 가드·Style* 타입 치환)만 허용, spec NFR-01)
  - `pnpm build` (전 패키지 빌드 성공, Exit 0)
- **브라우저 · E2E 검증 (Tier 3 F-E 필수)**:
  - `pnpm test:e2e:core` (및 드래그 이동·Undo/Redo·MCP 라운드트립 E2E 통과)
  - 브라우저 검증 도구 우선순위: `ego-browser` → `Aside MCP` → `Playwright` 순으로 실제 렌더링·Drop Indicator·Undo/Redo·콘솔 에러 0건 확인.
- **정합성 리뷰 (`zAgent-conformance-reviewer` 2-pass)**:
  - `spec.md` FR-01~FR-09 / AC-01~AC-08 및 `AGENTS.md` 컨벤션 대조 `PASS` 또는 비차단 근거 1줄 기재 `PASS_WITH_NOTES` 확보.

## 5. 리스크 · 파급
| 리스크 / 파급 항목 | 영향 범위 | 완화 및 대응 전략 |
| :--- | :--- | :--- |
| 기존 스타일 전용 `PendingChange` 하위 호환성 파손 | 전 4개 패키지 및 기존 테스트 | `PendingChangeBaseSchema`·`hasAtLeastOneChange` 무수정 유지, 별도 mutation 유니언 브랜치로 분리 + `isDomMovePendingChange` 가드 적용 |
| Zod 4 `superRefine` 객체 파생 제약(`pending-change.ts:21-22`) | `@csspicker/shared` | refine 부착 전 Base 스키마에서 `omit`/`pick` 파생 후 최종 유니언 조합 |
| React Reconciliation으로 인한 DOM 분리(`!el.isConnected`) | `@csspicker/extension` Undo/Redo | Undo/Redo 전 `isConnected`·부모 일치 검증, 불일치 시 안전 무효화 및 사용자 경고(크래시 방지) |
| `.map()` 반복 목록 형제의 동일 `SourceLocation` | `@csspicker/extension` → `@csspicker/mcp-server` | `fromIndex`/`toIndex`·셀렉터·`listKeyHint`(Fiber `key`) 병기로 에이전트 오판 방지 |
| 복수 `SourceLocation` 워크스페이스 루트 탈출 누락 | `@csspicker/daemon` (`workspace-isolation-filter.ts`) | `source`·`movedElementSource`·`referenceElementSource` 전수 검사 및 상대 경로 정제 단위 테스트 의무화 |
| 형제 intent(`INT-20261215-140845`, `140846`, `140847`)와의 경계 침범 | 모노레포 전반 | `reparent`, 빌드 타임 `data-source`, Headless CLI, `npx` 배포는 엄격히 Out-of-scope 유지, 기존 Fiber+Source Map 좌표 해석에만 의존 |

## 6. 실행 흐름
```mermaid
flowchart TD
  S1["Step 1: 014556 §6 공유 계약 SSOT 선행 갱신"] --> S2["Step 2: @csspicker/shared 별도 Mutation 유니언 스키마 구현"]
  S2 --> S3["Step 3: @csspicker/daemon 복수 좌표 역매핑 및 격리 필터 확장"]
  S2 --> S4["Step 4: @csspicker/mcp-server dom_move 응답 노출 확장"]
  S2 --> S5["Step 5: @csspicker/extension Pointer Events 이동 · Drop Indicator · Undo/Redo · UI"]
  S3 --> S6["Step 6: 전체 빌드 · 정적 분석 · 불변식 · E2E/브라우저 검증"]
  S4 --> S6
  S5 --> S6
  S6 --> R1["zAgent-conformance-reviewer 2-pass 정합성 검증"]
```
