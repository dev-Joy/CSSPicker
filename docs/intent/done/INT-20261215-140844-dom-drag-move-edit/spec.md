# Spec: 드래그 기반 DOM 이동(순서 변경·컨테이너 이동) 편집 및 계약 확장
- Intent: [INT-20261215-140844](intent.md) | Status: active | 작성일: 2026-12-15
- Intent updated_at: 2026-12-15T14:19:25+09:00

## 1. 개요
- **배경 및 문제**: 현재 CSSPicker는 `PendingChangeBaseSchema`(`packages/shared/src/schemas/pending-change.ts:37-40`)와 `EditPanel`(`packages/extension/components/EditPanel.tsx:19-26`), `StyleRequestInput`(`packages/extension/components/StyleRequestInput.tsx:4-31`)가 CSS 스타일 변경(`changes`, `rawCss`)과 자연어 스타일 요청(`note`, `styleRequest`)에만 한정되어 있다. 이로 인해 사용자가 브라우저 화면에서 DOM 요소를 드래그해 순서를 변경한 내역을 구조화된 변경(mutation)으로 코딩 에이전트에 전달할 수 없다.
- **원 요구 맥락**: 브라우저에서 개발 중인 F-E DOM 선택·스타일 편집·드래그 이동 변경사항을 로컬 브릿지 경유로 코딩 에이전트에 전달하고, `data-source` 빌드 플러그인·Headless CLI 실행·`<script src>`/`npx` 원커맨드 배포까지 확장하려는 제안 중 미구현 4개 영역을 분해(그룹 1/4)한 첫 번째 독립 intent이다. 기존 완료 기반(Chrome Extension MV3, React 16~19 Fiber + Source Map 역매핑, Local Bridge Daemon `127.0.0.1` 포트 `19520~19529`, MCP stdio 서버 도구 5종, 스타일 편집 UI)을 재구현하지 않고 그 위에 드래그 기반 DOM 이동 편집과 계약 확장을 추가한다.
- **목표**:
  1. HTML5 기본 Drag & Drop API 대신 **Pointer Events(`pointerdown`, `pointermove`, `pointerup`) + 위치 계산 기반 Drop Indicator(삽입선)**로 브라우저 상에서 같은 부모 컨테이너 내 형제 요소 순서 변경(`reorder`) 미리보기와 **Undo/Redo 히스토리 스택**을 제공한다.
  2. 공유 계약(`@csspicker/shared`)을 **별도 mutation 유니언 스키마**로 확장하여, 기존 스타일 전용 `PendingChange`의 하위 호환성을 100% 보존하면서 `dom_move` 변경(`movedElementSource`, `referenceElementSource`, `newPosition`, `action`)을 데몬·MCP 서버를 통해 코딩 에이전트에 구조화해 전달한다.
  3. 최종 HTML 전체 문자열을 전달하지 않고 소스 좌표 + 변경 전/후 Diff(mutation)만 전달해 기존 컴포넌트·props·`.map()` 구조 훼손을 방지한다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- **공유 계약 SSOT 선행 갱신 및 스키마 확장**:
  - `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 선행 갱신(기존 스타일 전용 `PendingChange` 무파괴 하위 호환 명시 + 별도 `dom_move` mutation 유니언 계약 추가).
  - `@csspicker/shared`에 별도 mutation 유니언 스키마(`DomMoveMutationSchema` 등) 및 HTTP/MCP 스키마 확장 추가.
- **브라우저 확장(`@csspicker/extension`) 드래그 기반 DOM 순서 변경(`reorder`) 편집**:
  - Pointer Events(`pointerdown`, `pointermove`, `pointerup`, `pointercancel`) 기반 드래그 이동 모드 전환 및 형제 요소 대상 위치 계산 + Drop Indicator(삽입선) 렌더링(기존 Shadow DOM 오버레이 호스트 1개 재사용).
  - 드래그 완료 시 대상 페이지 DOM의 실제 형제 순서 즉시 미리보기 반영 및 **Undo/Redo 히스토리 스택** 관리.
  - 이동 대상 요소와 기준 형제 요소 각각의 React Fiber + Source Map 소스 좌표(`movedElementSource`, `referenceElementSource`) 및 폴백 셀렉터·인덱스 수집.
  - 확장 편집 스토어(`edit-store`), `QueueItemRow`, `BatchQueue`, `PickToolbar`, `EditPanel` 및 데몬 전송 어댑터에 `dom_move` 변경 생성·미리보기·취소·Undo/Redo·배치 전송 연동.
- **데몬(`@csspicker/daemon`) 파이프라인 및 격리 필터 확장**:
  - `dom_move` 변경의 복수 `SourceLocation`(`movedElementSource`, `referenceElementSource`)에 대한 Source Map 역매핑 및 저장(`change-store`, `change-pipeline`).
  - `workspace-isolation-filter`에서 복수 `SourceLocation` 모두에 대한 워크스페이스 루트 탈출 차단(`shouldExclude`) 및 MCP 경로 정규화(`sanitizeForMcp`).
- **MCP 서버(`@csspicker/mcp-server`) 응답 노출 확장**:
  - `list_pending_changes` 등 기존 도구 응답(`McpPendingChangeSchema`)에서 `dom_move` mutation 페이로드를 에이전트가 소비할 수 있도록 구조화 노출(기존 스타일 전용 항목 응답 형태 불변).

### Out-of-scope
- **다른 부모 컨테이너로의 이동(`reparent`)**: `intent.md` 미해결 질문 확정 답변에 따라 1차 범위는 **같은 부모 컨테이너 내 형제 순서 변경(`reorder`)**으로 한정하며, `reparent`는 후속 intent로 분리한다.
- **형제 intent 영역**: 빌드 타임 `data-source` 플러그인(`INT-20261215-140845`), Headless CLI 실행(`INT-20261215-140846`), `<script src>`/`npx` 원커맨드 배포(`INT-20261215-140847`). 본 intent는 기존 React Fiber + Source Map 좌표 해석을 기반으로 단독 동작한다.
- **기존 완료 기반 재구현**: Chrome Extension MV3 뼈대, Local Bridge Daemon `127.0.0.1` 포트 `19520~19529` 바인딩·페어링, MCP stdio 서버 5종 도구 구조, 기존 스타일 편집 기능(`EditPanel`, `StyleRequestInput`)의 변경·대체.
- **최종 HTML 전체 직렬화 전송**: 컴포넌트·props·`.map()` 구조를 훼손할 위험이 있는 HTML 스냅샷 전달은 금지한다.
- **HTML5 Drag & Drop API(`draggable`, `dragstart`/`drop`) 사용**: Pointer Events + Drop Indicator 방식만 사용한다.

## 3. 영향 시스템 · 모듈 · 데이터
모든 인용 경로와 라인은 `zAgent-researcher`가 실제 파일에서 ±0행 재실존 확인한 근거에 기반한다.

| 패키지 / 영역 | 파일 경로 및 라인 | 역할 및 변경 영향 |
| :--- | :--- | :--- |
| 계약 SSOT | `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6 (§6.1, §6.1.1, §6.1.6, §6.4, §6.5) | 공유 계약 선행 갱신 대상(하위 호환 규칙 + `dom_move` mutation 유니언 명세 추가) |
| `@csspicker/shared` | `packages/shared/package.json:21-23` | `zod` (`^4.6.7`) 단일 런타임 의존성 유지 제약 |
| `@csspicker/shared` | `packages/shared/src/schemas/source-location.ts:4-27` (`SourceResolutionSchema` `7-13`, `SourceLocationSchema` `15-21`) | `movedElementSource`, `referenceElementSource` 타입 재사용 |
| `@csspicker/shared` | `packages/shared/src/schemas/react-target.ts:5-31` (`ReactTargetSchema` `19-27`) | 이동·기준 요소의 React 대상 정보 재사용 |
| `@csspicker/shared` | `packages/shared/src/schemas/pending-change.ts:18-96` (`PendingChangeBaseSchema` `24-45`, `changes`/`rawCss`/`note`/`styleRequest` `37-40`, `hasAtLeastOneChange` `50-58`, `PendingChangeSchema` `74-79`, `PendingChangeDraftInputSchema` `82-92`, Zod 4 `superRefine` 제약 `21-22`) | 기존 스타일 전용 스키마 보존 + 별도 mutation 유니언 스키마 분리 확장 |
| `@csspicker/shared` | `packages/shared/src/schemas/http.ts:25-182` (`PostChangesRequestSchema` `25-40`, `PostChangesResponseSchema` `41`, `PendingResponseSchema` `48-51`, `ClaimResponseSchema` `60-65`, `GetChangesResponseSchema` `111-114`) | 요청·응답 스키마가 확장된 유니언 변경 항목을 수용하도록 갱신 |
| `@csspicker/shared` | `packages/shared/src/schemas/mcp.ts:13-98` (`McpPendingChangeSchema` `74-87`, `McpListPendingResultSchema` `89-94`) | MCP 도구 응답에 `dom_move` mutation 구조 노출 |
| `@csspicker/shared` | `packages/shared/src/constants.ts:1-38` (`MAX_ITEMS_PER_REQUEST = 100` `33`, `MAX_CHANGES_PER_ITEM = 100` `34`, `MAX_NOTE_LENGTH = 65_536` `35`, `MAX_RAW_CSS_LENGTH = 65_536` `36`, `MAX_PENDING_QUEUE_SIZE = 1_000` `37`) | 기존 한도 상수 유지 및 `dom_move` 관련 상수(필요 시 히스토리/셀렉터 길이 상한) 정의 |
| `@csspicker/shared` | `packages/shared/src/index.ts:1-236` | 단일 named export 창구(신규 스키마·타입 export 추가) |
| `@csspicker/daemon` | `packages/daemon/src/routes/changes.ts:96-271` (`createChangesRoutes`) | `POST /changes`, `GET /changes/pending`, `POST /changes/claim` 등에서 `dom_move` 항목 수용·통과 |
| `@csspicker/daemon` | `packages/daemon/src/pipeline/change-pipeline.ts:430-590` (`createChangePipeline`, `resolveLocations` `443-529`, `process` `566-588`) | `dom_move` 항목의 `movedElementSource`·`referenceElementSource` 복수 소스 좌표 역매핑 |
| `@csspicker/daemon` | `packages/daemon/src/change-store.ts:79-449` (`createChangeStore`, `updateResolution` `280-292`) | 큐 저장 및 복수 소스 좌표 해석 결과 갱신 |
| `@csspicker/daemon` | `packages/daemon/src/isolation/workspace-isolation-filter.ts:97-560` (`createWorkspaceIsolationFilter`, `shouldExclude` `278-299`, `sanitizeForMcp` `355-418`) | 복수 `SourceLocation` 루트 탈출 차단 및 MCP 출력 경로 정제 |
| `@csspicker/mcp-server` | `packages/mcp-server/src/tools.ts:16-127` (`TOOL_NAMES` 5종, `list_pending_changes` `43-58`) | 기존 5종 도구 인터페이스 유지, `list_pending_changes` 응답 스키마 연동 |
| `@csspicker/mcp-server` | `packages/mcp-server/src/pending-view.ts:11-26` (`toMcpPendingChange`) | `dom_move` 변경 항목을 `McpPendingChangeSchema`로 매핑 |
| `@csspicker/mcp-server` | `packages/mcp-server/src/daemon-client.ts:285-354` (`listPending` `286-318`) | 데몬 응답의 유니언 변경 항목 파싱 통과 |
| `@csspicker/extension` | `packages/extension/lib/overlay/host.ts:4-36` (`OVERLAY_HOST_ID` `4`, `OVERLAY_Z_INDEX` `5`, `OverlayHost` `7-11`, `HOST_STYLE` `13-19`, `createOverlayHost` `21-36`) | 단일 Shadow DOM 호스트 재사용(NFR-04 준수) |
| `@csspicker/extension` | `packages/extension/lib/overlay/highlight.ts:10-85` (`createHighlight`) | 드래그 대상·Drop Indicator(삽입선) 시각 요소 렌더링 확장 또는 병행 모듈 |
| `@csspicker/extension` | `packages/extension/lib/overlay/controller.ts:21-560` (`createPickController`, `496-514` 캡처 리스너) | Pointer Events 드래그 이동 모드·형제 경계 계산·미리보기·Undo/Redo DOM 제어 |
| `@csspicker/extension` | `packages/extension/lib/fiber/resolve-react-target.ts:197-266` (`resolveReactTarget`), `packages/extension/lib/pick/run-pick.ts:106-155` (`runPick`), `packages/extension/lib/main-world/install.ts:119-247` (`installMainWorldCollector`, `pickBindings` LRU 기본 20건) | 이동 요소·기준 요소 각각의 React Fiber/Source 좌표 추출 및 DOM 참조 바인딩 |
| `@csspicker/extension` | `packages/extension/lib/messages/types.ts:16-37` (`FEATURE_MESSAGE_TYPES` 19종), `packages/extension/lib/messages/background-router.ts:74-100` (`TO_CONTENT_TYPES`, `TO_SIDEPANEL_TYPES`, `TAB_ID_ENRICHED_TYPES`), `packages/extension/lib/messages/install-content.ts:77-396` | 드래그 이동 모드·미리보기·Undo/Redo·커밋 메시지 계약 및 라우팅 확장 |
| `@csspicker/extension` | `packages/extension/components/PickToolbar.tsx:5-29`, `EditPanel.tsx:19-215` (상단 주석 `19-26`, 본문 `46-215`), `StyleRequestInput.tsx:4-38` (`StyleRequestInputProps` `7-10`, `StyleRequestInput` `12-38`, 안내 문구 `31`), `BatchQueue.tsx:9-109`, `QueueItemRow.tsx:12-200` (`summaryOf` `25-43`) | 이동 모드 토글·Undo/Redo 버튼·`dom_move` 큐 항목 요약 표시 UI 연동 |
| `@csspicker/extension` | `packages/extension/lib/edit-store/types.ts:26-156` (`draftInputOf` `135-156`), `reducer.ts:162-303`, `selectors.ts:25-60`, `effects.ts:32-254`, `batch.ts:68-152`, `daemon-adapter.ts:60-163`, `packages/extension/lib/diff/draft.ts:25-70` (`buildDraft`) | `dom_move` 드래프트 생성, Undo/Redo 히스토리 스택 상태, 데몬 배치 전송 연동 |
| 불변식·자산 | `scripts/verify-invariants.mjs:18-32` (shared 중복 선언 차단), `40-62` (`no-daemon-request-sync-fs`), `64-78` (`no-inner-html`), `docs/code-asset-index/COMPONENTS.md` (672건 인덱싱) | 코드 불변식 검증 및 기존 공통 자산 재사용 기준 |

## 4. 기능 요구사항 (FR-n)
- **FR-01 (드래그 이동 모드 진입 및 종료)**: 사용자는 사이드패널 `PickToolbar`에서 기존 요소 선택(스타일 편집) 모드와 구분되는 **DOM 이동(순서 변경) 모드**를 켜고 끌 수 있어야 한다. 이동 모드가 켜지면 선택 모드와 상호 배타적으로 동작하며, `Escape` 키 또는 토글 재클릭으로 종료할 수 있다.
- **FR-02 (Pointer Events 기반 형제 드래그 및 Drop Indicator)**: 이동 모드에서 사용자가 페이지 요소를 `pointerdown`으로 잡은 뒤 임계 거리(예: `4px`) 이상 `pointermove`하면 드래그 세션이 시작된다.
  - 드래그 가능 대상은 **이동 대상 요소와 동일한 부모(`parentElement`)를 공유하는 형제 요소들**로 한정된다(`reorder`).
  - 포인터 좌표에 따라 부모의 주 배치 축(수평 flex/inline/grid 행 vs 수직 블록/열)을 판별하고, 가장 가까운 형제 요소의 앞(`before`) 또는 뒤(`after`) 위치에 **Drop Indicator(삽입선)**를 기존 Shadow DOM 호스트(`OVERLAY_HOST_ID`) 내부에 렌더링한다.
  - HTML5 Drag & Drop API(`draggable`, `dragstart`, `dragover`, `drop`)는 일절 사용하지 않는다.
- **FR-03 (드롭 시 즉시 DOM 미리보기 반영 및 구조화 diff 생성)**: 유효한 형제 위치(`fromIndex !== toIndex`)에서 `pointerup`이 발생하면:
  1. 대상 페이지 DOM에서 `parentElement.insertBefore(movedEl, anchorNode)`로 형제 순서를 즉시 미리보기 반영한다.
  2. 이동 대상 요소와 기준 형제 요소 각각의 React Fiber + Source Map 소스 좌표(`movedElementSource`, `referenceElementSource`), `newPosition`(`'before' | 'after'`), `action: 'reorder'`, `fromIndex`, `toIndex`, CSS 셀렉터(`movedSelector`, `referenceSelector`, `parentSelector`), 선택적 React 대상(`movedReactTarget`, `referenceReactTarget`) 및 반복 목록 키 힌트(`listKeyHint`)를 수집한다.
  3. 최종 HTML 전체 문자열은 절대 직렬화·전송하지 않는다.
- **FR-04 (Undo/Redo 히스토리 스택 및 DOM 동기화)**:
  - 브라우저 DOM 이동 미리보기는 **Undo/Redo 히스토리 스택**을 유지한다(기존 코드에 히스토리 스택 구현이 없으므로 신규 도입).
  - **Undo 실행 시**: 가장 최근 이동 엔트리를 pop하여 DOM을 원래 형제 위치로 되돌리고(`redoStack`에 push), 확장 스토어의 대응 `dom_move` 대기 항목도 동기화(제거 또는 비활성)한다.
  - **Redo 실행 시**: `redoStack`에서 pop하여 DOM 이동을 재적용하고(`undoStack`에 push), 확장 스토어의 대응 `dom_move` 대기 항목을 복원한다.
  - **새 드래그 커밋 시**: 기존 `redoStack`은 비운다.
  - **단축키 및 UI**: 사이드패널에 Undo/Redo 버튼(활성/비활성 상태 표시)과 단축키(`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z` 또는 `Ctrl+Y`)를 제공한다.
- **FR-05 (별도 Mutation 유니언 공유 계약 및 하위 호환성)**:
  - `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6을 선행 갱신한 뒤 `@csspicker/shared`에 별도 mutation 유니언 스키마를 구현한다.
  - 기존 스타일 전용 `PendingChange` 페이로드(필드 구성, `hasAtLeastOneChange` 규칙, HTTP 요청/응답, MCP 응답)는 **단 하나의 필드 파손 없이** 100% 하위 호환을 유지해야 한다.
  - 신규 `dom_move` 변경은 별도 유니언 브랜치로 구분되어 스타일 전용 변경과 동일한 배치 전송(`POST /changes`)·대기 큐(`GET /changes/pending`)·클레임(`POST /changes/claim`)·적용 완료(`mark_changes_applied`) 수명주기를 따른다.
- **FR-06 (확장 대기 큐 UI 및 배치 전송 연동)**:
  - `BatchQueue`와 `QueueItemRow`(`summaryOf`)는 스타일 변경 항목과 `dom_move` 항목을 시각적으로 구분해 요약 표시한다(예: `[이동] <요소> → <기준 요소> 앞/뒤 (index A→B)`).
  - 사용자는 선택적 메모(`note`)를 덧붙이거나 개별 `dom_move` 항목을 삭제(삭제 시 가능하면 DOM 원복 또는 안내)한 뒤 기존 전송 버튼으로 데몬에 전송할 수 있다.
- **FR-07 (데몬 파이프라인 복수 좌표 역매핑 및 워크스페이스 격리)**:
  - `@csspicker/daemon`의 `change-pipeline`은 `dom_move` 항목의 `movedElementSource`와 `referenceElementSource` **둘 다** Source Map 역매핑(`resolveLocations`)하고 `change-store`에 결과를 반영한다.
  - `workspace-isolation-filter`는 `dom_move` 항목에 포함된 모든 `SourceLocation`에 대해 워크스페이스 루트 탈출 여부를 검사(`shouldExclude`)하고, MCP 응답 직전 모든 파일 경로를 워크스페이스 상대 경로로 정제(`sanitizeForMcp`)한다.
- **FR-08 (MCP 서버 `dom_move` 응답 노출)**:
  - `@csspicker/mcp-server`의 `list_pending_changes`(`pending-view.ts`, `daemon-client.ts`)는 대기 중인 `dom_move` 항목을 `McpPendingChangeSchema` 규격으로 반환하여 코딩 에이전트가 이동 대상·기준 요소의 파일/라인 좌표와 `newPosition`/`action`/`fromIndex`/`toIndex`를 즉시 판독할 수 있게 한다.
- **FR-09 (dom_move 상호작용 경계 규칙)**:
  1. **Reset(탭 일괄 초기화)**: 해당 탭의 `dom_move` 이동 기록을 LIFO로 Undo하여 DOM 순서를 원복한다. 원복할 수 없는 항목(분리 노드·기록 없음·FIFO로 밀려남 등)이 있으면 새로고침 안내 경고를 표시한다. 이후 이동 기록은 비운다.
  2. **전송 중(send in-flight)**: Undo·Redo·`dom_move` 항목 개별 삭제·Reset을 비활성화(버튼 `disabled`, 단축키 무시)한다.
  3. **탭 전환**: Undo/Redo 카운트와 이동 모드는 탭별 상태로 관리한다. 탭 전환 시 활성 탭의 카운트를 표시하며, 이전 탭의 이동 모드는 종료하거나 탭별로 유지·표시가 일치해야 한다(표시와 실제 동작 불일치 금지).
  4. **커밋 확정 전(소스 해석 대기 ≤300ms) Undo**: 되돌려진 이동이 큐에 가시 항목으로 남지 않아야 하며, 카운트는 최신 값만 반영한다.
  5. **이동 ID**: `dom_move`의 `clientChangeId`는 비보안 컨텍스트(`crypto.randomUUID` 부재)에서도 UUID v4 형식이어야 한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (하위 호환성 무파괴)**: 기존 스타일 전용 `PendingChange` 클라이언트 페이로드는 계약 확장 후에도 런타임에서 수정 없이 100% 통과해야 하며, 기존 테스트 스위트는 단언(검증 내용)을 보존한 채 통과해야 한다. 유니언 타입(§6.1.3) 도입에 따른 타입 좁히기 보정(`isDomMovePendingChange` 타입 가드·Style* 타입 치환) 추가는 허용한다.
- **NFR-02 (단일 Shadow DOM 호스트 및 DOM 오염 방지)**: Drop Indicator와 드래그 하이라이트는 `packages/extension/lib/overlay/host.ts:4-36`의 기존 단일 Shadow DOM 호스트(`OVERLAY_HOST_ID`, `OVERLAY_Z_INDEX`) 내부에만 렌더링하며, 호스트 페이지 DOM에 추가 스타일시트나 `innerHTML`을 주입하지 않는다(`scripts/verify-invariants.mjs:64-78` `no-inner-html` 준수).
- **NFR-03 (패키지 의존 방향 및 번들 규약)**:
  - `packages/shared` ← `daemon`·`mcp-server`·`extension` 단방향 의존을 유지한다.
  - `packages/shared`는 `zod` (`^4.6.7`) 외 런타임 의존성을 추가하지 않는다(`packages/shared/package.json:21-23`).
  - `packages/extension`은 Node 내장 모듈을 import하지 않는다.
  - `packages/mcp-server`는 데몬과 HTTP로만 통신하며 큐를 직접 조작하지 않는다.
  - Node 대상 패키지(`shared`·`daemon`·`mcp-server`)는 NodeNext ESM 상대 경로 `.js` 확장자, `import type`(`verbatimModuleSyntax`), `as const` 유니언(`erasableSyntaxOnly`, `enum`/`namespace` 금지)을 준수한다.
- **NFR-04 (보안 및 워크스페이스 격리)**:
  - 데몬은 `127.0.0.1` 고정 바인딩(포트 `19520~19529`)과 페어링 토큰 비노출 규약을 유지한다.
  - `dom_move` 항목의 `movedElementSource` 또는 `referenceElementSource` 중 하나라도 워크스페이스 루트 밖 경로를 가리키면 `workspace-isolation-filter`가 차단(`shouldExclude`)한다.
  - 데몬 요청 처리 경로에서 동기 파일 시스템 API(`fs.*Sync`)를 사용하지 않는다(`scripts/verify-invariants.mjs:40-62` `no-daemon-request-sync-fs`).
- **NFR-05 (성능 및 응답성)**:
  - `pointermove` 중 형제 BoundingRect 계산 및 Drop Indicator 위치 갱신은 `requestAnimationFrame` 스로틀링과 드래그 시작 시 형제 목록 캐싱을 적용해 60fps 체감 지연을 방지한다.
  - Undo/Redo 히스토리 스택 최대 깊이는 기본 `50`건(FIFO 초과분 자동 정리)으로 제한해 메모리 누수를 방지한다.
- **NFR-06 (인코딩 및 포맷)**: 모든 변경 파일은 UTF-8 (No BOM), 순수 LF, 파일 끝 개행, 2-space 들여쓰기를 따른다.

## 6. 인터페이스 · 데이터 스키마
> `AGENTS.md §4.2`에 따라 본 §6의 확정 계약을 `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6에 먼저 반영한 뒤 `packages/shared`에 구현한다. 다른 패키지에서 계약 타입을 재정의하지 않고 `@csspicker/shared`에서 `import type`한다(`scripts/verify-invariants.mjs:18-32`).

### 6.1 [확정] 공유 계약 — 별도 Mutation 유니언 스키마 (`@csspicker/shared`)

#### 설계 제약 (Zod 4)
- `packages/shared/src/schemas/pending-change.ts:21-22`에 기록된 Zod 4 제약에 따라, `.superRefine()`이 부착된 `z.object()`에는 `.omit()`/`.pick()`/`.extend()`를 호출할 수 없다.
- 따라서 모든 파생(`PendingChangeDraftInputSchema` 등)은 반드시 refine 부착 이전의 Base object 스키마(`PendingChangeBaseSchema`, `DomMovePendingChangeBaseSchema`)에서 수행한 뒤, 최종적으로 `z.union` 또는 `z.discriminatedUnion`으로 조합한다.

#### 1) `DomMoveMutationSchema` (신규, `packages/shared/src/schemas/dom-move.ts` 또는 `mutation.ts`)
```ts
export const DOM_MOVE_ACTIONS = ['reorder'] as const;
export const DomMoveActionSchema = z.enum(DOM_MOVE_ACTIONS);

export const DOM_MOVE_POSITIONS = ['before', 'after'] as const;
export const DomMovePositionSchema = z.enum(DOM_MOVE_POSITIONS);

export const DomMoveMutationSchema = z.object({
  kind: z.literal('dom_move'),
  action: DomMoveActionSchema, // 1차 지원: 'reorder' 고정 (reparent는 Out-of-scope)
  movedElementSource: SourceLocationSchema.nullable(),
  referenceElementSource: SourceLocationSchema.nullable(),
  newPosition: DomMovePositionSchema, // 'before' | 'after'
  parentSelector: z.string().min(1).max(2_048),
  movedSelector: z.string().min(1).max(2_048),
  referenceSelector: z.string().min(1).max(2_048),
  fromIndex: z.number().int().nonnegative(),
  toIndex: z.number().int().nonnegative(),
  movedReactTarget: ReactTargetSchema.optional(),
  referenceReactTarget: ReactTargetSchema.optional(),
  listKeyHint: z.string().min(1).max(256).optional(), // .map() 반복 목록 Fiber key 힌트
});
```

#### 2) `ChangeMutationSchema` (별도 Mutation 유니언)
- 향후 추가 mutation 유형(예: `reparent`, `text_edit` 등)을 수용할 수 있도록 `kind` 판별자 기반의 별도 유니언 스키마로 분리한다.
```ts
export const StyleMutationSchema = z.object({
  kind: z.literal('style'),
  changes: z.array(StylePropertyChangeSchema).max(MAX_CHANGES_PER_ITEM),
  rawCss: z.string().max(MAX_RAW_CSS_LENGTH).optional(),
  styleRequest: z.string().max(MAX_NOTE_LENGTH).optional(),
});

export const ChangeMutationSchema = z.discriminatedUnion('kind', [
  StyleMutationSchema,
  DomMoveMutationSchema,
]);
```

#### 3) `PendingChange` 하위 호환 유니언 전략 (`packages/shared/src/schemas/pending-change.ts`)
- **기존 스타일 전용 브랜치 (무파괴 유지)**:
  - `PendingChangeBaseSchema`(`24-45`) 및 `hasAtLeastOneChange`(`50-58`)는 필드 삭제·타입 변경·필수화 없이 그대로 유지한다.
  - 기존 페이로드에는 `mutation` 필드가 없어도 유효하며, `kind` 미지정 시 스타일 변경으로 해석된다(`kind: z.literal('style').optional()`).
- **신규 DOM 이동 브랜치 (`DomMovePendingChangeBaseSchema`)**:
  - 공통 메타 필드(`id`, `createdAt`, `status`, `url`, `title`, `selector`, `elementSummary`, `source`, `reactTarget`, `note`, `screenshotId` 등 기존 `PendingChangeBaseSchema`의 공통 메타 부분 재사용) + `kind: z.literal('dom_move')` + `mutation: DomMoveMutationSchema`를 가진다.
  - `hasAtLeastOneChange`의 스타일 전용 제약(`changes`/`rawCss`/`note`/`styleRequest` 중 1개 이상) 대신, `mutation.fromIndex !== mutation.toIndex` 불변식을 `.superRefine()`으로 검증한다.
- **통합 유니언 및 Draft 입력 파생**:
  - `PendingChangeSchema`: `z.union([StylePendingChangeSchema, DomMovePendingChangeSchema])` (기존 `PendingChange` 타입 사용처는 `kind === 'dom_move'` 타입 가드 `isDomMovePendingChange(item)`로 분기).
  - `PendingChangeDraftInputSchema`: Base 스키마들(`StylePendingChangeDraftBaseSchema`, `DomMovePendingChangeDraftBaseSchema`)에서 서버 발급 필드(`id`, `createdAt`, `status` 등)를 `omit`한 뒤 `z.union`으로 조합하여 Zod 4 제약을 준수한다.

#### 4) HTTP 및 MCP 스키마 확장
- **HTTP (`packages/shared/src/schemas/http.ts:25-182`)**:
  - `PostChangesRequestSchema`(`25-40`)의 `items`는 확장된 `PendingChangeDraftInputSchema` 배열(`max(MAX_ITEMS_PER_REQUEST)`)을 수용한다.
  - `PendingResponseSchema`(`48-51`), `ClaimResponseSchema`(`60-65`), `GetChangesResponseSchema`(`111-114`)는 확장된 `PendingChangeSchema`를 반환한다.
- **MCP (`packages/shared/src/schemas/mcp.ts:13-98`)**:
  - `McpPendingChangeSchema`(`74-87`)는 기존 스타일 항목 필드를 그대로 유지하면서 `dom_move` 항목에 대해 `kind: 'dom_move'`와 `mutation: McpDomMoveMutationSchema`(`action`, `movedElementSource`, `referenceElementSource`, `newPosition`, `parentSelector`, `movedSelector`, `referenceSelector`, `fromIndex`, `toIndex`, `movedReactTarget?`, `referenceReactTarget?`, `listKeyHint?`)를 노출한다.
  - **금지**: `outerHTML` / `innerHTML` 등 최종 HTML 전체 문자열 필드는 스키마에 포함하지 않는다.

### 6.2 [확정] 확장 내부 메시지 · Undo/Redo 히스토리 계약 (`@csspicker/extension`)
> 아래 세부 메시지 명칭과 내부 상태 구조는 구현 단계(`zAgent-code-planner`)에서 기존 `FEATURE_MESSAGE_TYPES`(`packages/extension/lib/messages/types.ts:16-37`) 컨벤션에 맞춰 최종 확정한다.

- **확장 메시지 추가 후보 (`FEATURE_MESSAGE_TYPES` 및 `background-router.ts:74-100`)**:
  - `TO_CONTENT_TYPES`:
    - `DOM_MOVE_MODE_SET`: `{ enabled: boolean }` — 이동 모드 활성/비활성 전환(활성 시 기존 선택 모드 자동 해제).
    - `DOM_MOVE_UNDO`: `{ entryId?: string }` — Content Script에 최상단 이동 엔트리 DOM 원복 지시.
    - `DOM_MOVE_REDO`: `{ entryId?: string }` — Content Script에 Redo 스택 최상단 이동 엔트리 DOM 재적용 지시.
    - `DOM_MOVE_REVERT_ITEM`: `{ moveId: string }` — 큐에서 특정 `dom_move` 항목 삭제 시 DOM 원복 시도.
  - `TO_SIDEPANEL_TYPES` (+ `TAB_ID_ENRICHED_TYPES`):
    - `DOM_MOVE_COMMITTED`: `{ moveId: string; mutation: DomMoveMutation; selector: string; elementSummary: ...; url: string; title: string; historyCounts: { undo: number; redo: number } }` — 드롭 완료 및 미리보기 반영 결과 보고.
    - `DOM_MOVE_HISTORY_UPDATED`: `{ undoCount: number; redoCount: number; revertedMoveId?: string; reappliedMoveId?: string; warning?: string }` — Undo/Redo 실행 또는 DOM 분리 무효화 결과 동기화.
- **Undo/Redo 히스토리 스택 설계 (Content Script 메모리 + Sidepanel 스토어 동기화)**:
  - **DOM 원복의 진실 공급원(Content Script)**: 실제 `HTMLElement` 참조(`WeakRef` 또는 직접 참조 + `isConnected` 검사)는 Content Script(또는 Main World 바인딩)에만 존재하므로, 물리적 DOM 이동·Undo·Redo 실행과 스택 보관(`undoStack: MoveHistoryEntry[]`, `redoStack: MoveHistoryEntry[]`, 최대 50건)은 Content Script의 `dom-move-history.ts` 모듈이 담당한다.
  - **`MoveHistoryEntry` 구조**:
    ```ts
    interface MoveHistoryEntry {
      moveId: string;
      parentEl: Element;
      movedEl: Element;
      previousNextSibling: ChildNode | null; // 원래 위치 복원용 앵커
      appliedNextSibling: ChildNode | null;  // Redo 재적용용 앵커
      mutation: DomMoveMutation;
      createdAt: number;
    }
    ```
  - **Sidepanel 스토어 동기화(`edit-store`)**: `EditState`에 `moveMode: boolean`, `moveHistory: { undoCount: number; redoCount: number }`를 추가하고, `DOM_MOVE_COMMITTED` 수신 시 `moveId`로 매핑된 `dom_move` `EditItem`을 추가한다. Undo 시 대응 `moveId`의 `EditItem`을 대기 목록에서 숨기거나 제거하고, Redo 시 동일 `moveId`의 `EditItem`을 복원한다. 페이지 새로고침·네비게이션·배치 전송 완료(`POST /changes` 성공) 시 Content Script 히스토리 스택을 초기화한다.

## 7. 예외 · 엣지 케이스
1. **React Reconciliation 충돌 및 DOM 분리(`!el.isConnected`) 복원 정책**:
   - 대상 페이지의 React 상태 갱신·HMR·리렌더링으로 인해 미리보기 이동된 `movedEl` 또는 `parentEl`이 DOM에서 분리(`!el.isConnected`)되거나 부모가 변경된 상태에서 Undo/Redo를 실행할 수 있다.
   - **처리**: 실행 직전 `entry.parentEl.isConnected && entry.movedEl.isConnected && entry.movedEl.parentElement === entry.parentEl`을 검사한다. 불일치 시 `parentSelector`/`movedSelector`로 1회 안전 재조회를 시도하되, 재조회도 실패하거나 형제 수가 어긋나면 **DOM 강제 조작을 중단**하고 해당 엔트리를 무효화(스택 정리)한 뒤 사이드패널에 `"페이지가 다시 렌더링되어 DOM 원복을 건너뛰었습니다"` 경고를 표시한다(예외 throw 금지).
2. **`.map()` 반복 목록에서 형제 요소가 동일한 `SourceLocation`을 가지는 경우**:
   - React에서 `items.map((item) => <Row key={item.id} />)`로 렌더된 형제들은 `movedElementSource`와 `referenceElementSource`가 동일한 `file:line:column`을 가리킬 수 있다.
   - **처리**: 동일 좌표여도 오류로 차단하지 않고 정상 기록한다. 대신 `fromIndex`, `toIndex`, `newPosition`, `movedSelector`, `referenceSelector`, 그리고 Fiber에서 추출 가능한 경우 `listKeyHint`(React `fiber.key`)를 함께 전달해, 코딩 에이전트가 JSX 마크업 순서가 아니라 데이터 배열/정렬 기준 또는 키 순서 변경임을 판별할 수 있게 한다.
3. **비React DOM(`documentTarget` / `SourceLocation === null`) 경계**:
   - 순수 HTML/바닐라 DOM 또는 React Fiber 해석 실패 요소에서 드래그 이동이 발생한 경우 `movedElementSource`와 `referenceElementSource`는 `null`이 될 수 있다.
   - **처리**: `SourceLocationSchema.nullable()`로 허용하고 `parentSelector`, `movedSelector`, `referenceSelector`, `fromIndex`, `toIndex`를 필수 기록해 최소한의 구조화 정보를 보장한다. 데몬 `change-pipeline`은 `null` 좌표에 대해 Source Map 역매핑을 안전하게 건너뛴다.
4. **`workspace-isolation-filter` 복수 `SourceLocation` 루트 탈출 차단**:
   - `dom_move` 항목은 `source`(기존 단일 좌표) 외에 `mutation.movedElementSource`, `mutation.referenceElementSource`까지 최대 3개의 `SourceLocation`을 가질 수 있다.
   - **처리**: `packages/daemon/src/isolation/workspace-isolation-filter.ts:278-299` (`shouldExclude`)는 항목 내 존재하는 **모든** `SourceLocation`을 순회 검사하여 단 하나라도 워크스페이스 루트 외부를 가리키면 해당 항목을 제외한다. `sanitizeForMcp`(`355-418`)도 모든 `SourceLocation`의 절대 경로를 워크스페이스 상대 경로로 일괄 정제한다.
5. **무변화 드롭 및 자기 자신 대상 드롭**:
   - 드래그한 요소를 원래 자기 위치 바로 앞/뒤로 놓아 실제 순서 변화가 없는 경우(`fromIndex === toIndex`) 또는 포인터 이동 거리가 임계치(`4px`) 미만인 클릭은 DOM을 변경하지 않고 히스토리·대기 큐에도 추가하지 않는다(no-op).
   - 형제가 1개뿐인 요소(`parentElement.children.length <= 1`)나 `html`/`body`/`head`·Shadow Host(`OVERLAY_HOST_ID`) 자체는 드래그 시작을 무시한다.
6. **스크롤·리사이즈·포인터 취소(`pointercancel`)**:
   - 드래그 도중 `pointercancel`, `Escape` 키, 창 `blur`가 발생하면 Drop Indicator를 즉시 제거하고 DOM 변경 없이 세션을 취소한다.
   - 드래그 중 페이지 스크롤 시 `getBoundingClientRect()` 기준 좌표를 재계산해 삽입선 위치가 어긋나지 않도록 한다.
7. **불변식 스크립트(`scripts/verify-invariants.mjs`) 준수**:
   - `no-inner-html`(`64-78`): Drop Indicator·드래그 고스트·오버레이 UI 생성 시 `innerHTML`/`outerHTML`/`insertAdjacentHTML` 사용을 전면 금지하고 `document.createElement`·`textContent`·`style` 속성만 사용한다.
   - `no-daemon-request-sync-fs`(`40-62`): 데몬 라우트·파이프라인·격리 필터 확장 시 동기 FS 호출을 금지한다.
   - shared 심볼 중복 선언 차단(`18-32`): `DomMoveMutation` 등 공유 타입/스키마는 `@csspicker/shared` 단일 정의만 존재해야 하며 타 패키지에서 재선언하지 않는다.
8. **배치 크기 및 큐 상한 초과**:
   - 기존 상수(`MAX_ITEMS_PER_REQUEST = 100`, `MAX_PENDING_QUEUE_SIZE = 1_000`, `packages/shared/src/constants.ts:33-37`)를 그대로 적용하며, 스타일 변경과 `dom_move` 변경이 한 배치에 혼재해도 동일 상한 내에서 검증·처리한다.

## 8. 수용 기준 (AC-n)
- **AC-01 (SSOT 선행 갱신 및 공유 계약 단위 테스트)**: `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6에 `dom_move` mutation 유니언 계약과 하위 호환 규칙이 반영되어 있고, `@csspicker/shared` 테스트에서 (a) 기존 스타일 전용 `PendingChange` 페이로드 파싱 100% 통과, (b) 유효한 `dom_move` (`action: 'reorder'`, `fromIndex !== toIndex`) 통과, (c) 무효한 `dom_move` (`fromIndex === toIndex`, 허용되지 않은 `action`, HTML 전체 필드 혼입 등) 거부가 검증된다.
- **AC-02 (Pointer Events 드래그 이동 및 Drop Indicator)**: 이동 모드에서 같은 부모 내 형제 요소를 Pointer Events로 드래그하면 Shadow DOM 단일 호스트(`OVERLAY_HOST_ID`) 내부에 Drop Indicator(삽입선)가 표시되고, 드롭 시 대상 페이지 DOM 형제 순서가 즉시 변경되며 HTML5 Drag & Drop API 이벤트 리스너는 등록되지 않는다.
- **AC-03 (Undo/Redo 히스토리 스택 및 React 분리 안전성)**: 드래그 이동 후 Undo 실행 시 DOM 순서가 원래 위치로 복원되고 대응 대기 큐 항목이 동기화되며, Redo 실행 시 이동과 대기 큐 항목이 재적용된다. 이동된 요소가 `!el.isConnected` 상태일 때 Undo 실행 시 예외 없이 안전 중단 및 경고 안내가 동작한다.
- **AC-04 (같은 부모 한정 및 무변화 필터링)**: 다른 부모 영역으로 포인터가 벗어나도 `reparent`는 수행되지 않으며, `fromIndex === toIndex` 드롭이나 형제 1개뿐인 요소 드래그는 no-op으로 처리되어 큐에 항목이 쌓이지 않는다.
- **AC-05 (데몬 복수 좌표 역매핑 및 워크스페이스 격리)**: `POST /changes`로 전송된 `dom_move` 항목의 `movedElementSource`와 `referenceElementSource`가 모두 데몬 파이프라인에서 역매핑되며, 둘 중 하나라도 워크스페이스 외부 경로이면 `workspace-isolation-filter`가 MCP 노출에서 제외한다.
- **AC-06 (MCP 도구 구조화 응답 및 HTML 전체 비전송)**: `@csspicker/mcp-server`의 `list_pending_changes` 호출 결과에 `dom_move` 항목이 `kind: 'dom_move'`, `action: 'reorder'`, `movedElementSource`, `referenceElementSource`, `newPosition`, `fromIndex`, `toIndex` 구조로 포함되고 최종 HTML 전체 문자열은 포함되지 않는다.
- **AC-07 (전체 품질 게이트 및 불변식 통과)**: `pnpm lint`, `pnpm lint:invariants`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm typecheck:e2e`, `pnpm test:e2e:core`(및 브라우저 드래그 이동 E2E)가 모두 Exit Code 0으로 통과한다.
- **AC-08 (dom_move 상호작용 경계 규칙)**: (a) Reset 시 해당 탭의 이동이 LIFO Undo로 DOM 순서가 원복되고 원복 불가 항목이 있으면 새로고침 안내 경고가 표시되며 이동 기록이 비워진다, (b) 전송 중에는 Undo·Redo·`dom_move` 개별 삭제·Reset 버튼이 `disabled`이고 단축키가 무시된다, (c) 탭 전환 시 활성 탭의 Undo/Redo 카운트가 표시되고 이동 모드 표시와 실제 동작이 일치한다, (d) 커밋 확정 전(≤300ms) Undo된 이동은 큐에 가시 항목으로 남지 않고 카운트는 최신 값만 반영된다, (e) `crypto.randomUUID` 부재 환경에서도 `dom_move` `clientChangeId`가 UUID v4 형식임이 단위 테스트로 검증된다.

## 9. 가정과 리스크
### 가정
- **A-01**: 기존 완료 기반(Chrome Extension MV3, React 16~19 Fiber + Source Map 역매핑, Local Bridge Daemon `127.0.0.1` 포트 `19520~19529`, MCP stdio 서버 도구 5종, 스타일 편집 UI)이 정상 동작하며, 본 intent는 이를 재구현하지 않고 확장한다(`intent.md` D-01).
- **A-02**: 1차 지원은 같은 부모 컨테이너 내 형제 순서 변경(`reorder`)으로 확정되었으며, 다른 부모 이동(`reparent`)은 후속 범위로 분리한다(`intent.md` 미해결 질문 확정 1번).
- **A-03**: 공유 계약 확장은 `PendingChangeBaseSchema`에 필드를 덧붙이지 않고 별도 mutation 유니언 스키마로 분리한다(`intent.md` 미해결 질문 확정 2번).
- **A-04**: 형제 intent(`INT-20261215-140845`, `INT-20261215-140846`, `INT-20261215-140847`)와 선후 의존 없이 기존 React Fiber + Source Map 좌표 해석만으로 단독 완료·검증 가능하다(`intent.md` D-02).

### 리스크 및 완화
- **R-01 (Zod 4 `superRefine` 파생 제약 위반)**: `PendingChangeSchema`에 직접 `.omit()`/`.extend()`를 호출하면 Zod 4 런타임 오류가 발생한다(`packages/shared/src/schemas/pending-change.ts:21-22`). → Base object 스키마 단계에서 파생 후 유니언 조합으로 구조 고정.
- **R-02 (기존 소비자 하위 호환성 파손)**: 스타일 전용 `PendingChange`를 가정하는 기존 데몬/MCP/확장 코드가 `dom_move` 유니언 브랜치에서 타입 에러나 런타임 undefined 오류를 낼 수 있다. → `isDomMovePendingChange` 타입 가드 도입 및 전체 `pnpm typecheck`·`pnpm test`로 회귀 차단.
- **R-03 (React Reconciliation과의 DOM 충돌)**: 미리보기 DOM 이동 후 React가 상태를 재조정하면 DOM 트리가 틀어질 수 있다. → §7.1의 `isConnected`·부모 일치 검증 및 안전 무효화 정책으로 크래시 차단.
- **R-04 (`.map()` 반복 목록 동일 좌표 오판)**: 반복 렌더링된 형제는 동일 `SourceLocation`을 가진다. → `fromIndex`/`toIndex`/`listKeyHint`/셀렉터를 병기해 에이전트에 맥락 제공.
- **R-05 (복수 `SourceLocation` 워크스페이스 격리 누락)**: `source`만 검사하고 `movedElementSource`/`referenceElementSource`를 누락하면 외부 경로가 MCP로 유출될 수 있다. → `workspace-isolation-filter` 전수 검사 및 단위 테스트 의무화.

### 인계 충실성 대조표 (11범주)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` (출처: 대화 요청) | §1 (원 요구 맥락·Zero-Config 및 4개 영역 분해 배경) | §2 (실행 목표·범위 전제) | 일치 |
| ② 문제·영향 | `## 문제` (`PendingChangeBaseSchema`, `EditPanel`, `StyleRequestInput` 스타일 한정) | §1 (배경 및 문제), §2 (In/Out-of-scope) | §5 (리스크·파급) | 일치 |
| ③ 제안 결과 | `## 제안 결과` (Pointer Events + Drop Indicator, Undo/Redo, `dom_move` 계약) | §4 (FR-01~FR-09), §8 (AC-01~AC-08) | §3 (T-01 태스크 매핑) | 일치 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` 5건 | §3 (전 패키지 실존 `경로:라인` 매핑표) | §2 (Step 1~6 대상 경로) | 일치 |
| ⑤ 제약·금지·불변 계약 | `## 제약` (`014556` §6 선행 갱신, 최종 HTML 비전송, Pointer Events 사용) | §5 (NFR-01~NFR-06), §7 (예외·불변식) | §5 (제약·불변식 리스크) | 일치 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:` (기반 재구현 금지), `- D-02:` (그룹 1/4 분리) | §9 (A-01, A-04 가정) | §5 (형제 intent 경계 파급) | 일치 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` (형제 intent 3건, 기존 Fiber+Source Map 단독 동작) + 확정 답변 1번(`reparent` 제외) | §2 (Out-of-scope) | §5 (범위 경계) | 일치 |
| ⑧ 용어·표기·선호·기각 접근 | `- D-01`/`D-02` 폐기 대안, HTML5 DnD 기각, `PendingChangeBaseSchema` 필드 추가 기각(별도 mutation 유니언 채택) | §6 (확정/초안 스키마), §7 (엣지 케이스) | §5 (계약 설계 리스크) | 일치 |
| ⑨ 환경·재현 | `- 환경·재현:` (pnpm 모노레포 4패키지, NodeNext ESM, 단방향 의존, `127.0.0.1`) | §5 (NFR-03, NFR-04), §9 | §2 (패키지별 Step), §4 (검증 명령) | 일치 |
| ⑩ 미확정·가정 | `## 미해결 질문` 2건 `[x]` 확정 완료 (`reorder` 1차 한정, 별도 mutation 유니언 분리) | §9 (A-02, A-03), §10 (미확인 0건) | §5 (후속 확장 리스크) | 일치 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` (`014556` §6 하위 호환성 + Undo/Redo 히스토리 스택) + `- 관련 intent:` 3건 | §1, §4 (FR-04, FR-05), §6, §9 (모의 독해) | §3, §6 (Mermaid 실행 흐름) | 일치 |

- **`경로:라인` 재실존 검증**: `intent.md` 인용 5건(`packages/shared/src/schemas/pending-change.ts:37-40`, `packages/extension/components/EditPanel.tsx:19-26`, `packages/extension/components/StyleRequestInput.tsx:4-31`, `packages/extension/lib/overlay/host.ts:4-27`, `docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md` §6) 및 `zAgent-researcher` 수집 전 경로 ±0행 재실존 확인 완료.
- **원문 보존 검증**: 수치(`127.0.0.1`, `19520~19529`, `MAX_ITEMS_PER_REQUEST = 100`, `MAX_CHANGES_PER_ITEM = 100`, `MAX_NOTE_LENGTH = 65_536`, `MAX_RAW_CSS_LENGTH = 65_536`, `MAX_PENDING_QUEUE_SIZE = 1_000`, `^4.6.7`), 명령(`pnpm lint`, `pnpm lint:invariants`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:e2e:core`, `pnpm typecheck:e2e`), 식별자(`INT-20261215-140844`, `INT-20261215-140845`, `INT-20261215-140846`, `INT-20261215-140847`, `movedElementSource`, `referenceElementSource`, `newPosition`, `action`, `dom_move`, `reorder`, `reparent`) 원문 그대로 보존 확인 완료.
- **새 세션 모의 독해 판정**: 통과 — 본 `spec.md`와 `plan.md`만으로 `014556` §6 SSOT 갱신 → `@csspicker/shared` 별도 mutation 유니언 구현 → 데몬/MCP/확장 연동 및 Undo/Redo·검증까지 외부 대화 맥락 없이 즉시 실행 가능함.

## 10. 미해결 질문 (Open questions)
- 없음 (미확인 질문이 없습니다)
- [x] NFR-01 "수정 없이 100% 통과"와 §6.1.3 `PendingChangeSchema` 유니언 전환 간 충돌 처리 → 답변: 런타임 페이로드 무수정 + 테스트 단언 보존, 타입 좁히기 보정(타입 가드·Style* 타입 치환) 허용 (2026-12-15, 정합성 리뷰 NFR-01 충돌 해소·사용자 결정 A안)
- [x] dom_move 상호작용 경계(Reset·전송 중·탭 전환·커밋 확정 전 Undo·이동 ID) 규칙 누락 처리 → 답변: FR-09·AC-08 신설로 명시(Reset은 LIFO Undo 원복+원복 불가 시 새로고침 경고 후 기록 비움, 전송 중 Undo/Redo/개별 삭제/Reset 비활성, 탭별 카운트·이동 모드 표시-동작 일치, 커밋 확정 전 Undo 항목 큐 비노출·카운트 최신화, 비보안 컨텍스트에서도 UUID v4 `clientChangeId`) (2026-12-15, 정합성 리뷰 4차 결함 해소·사용자 결정 1안)
