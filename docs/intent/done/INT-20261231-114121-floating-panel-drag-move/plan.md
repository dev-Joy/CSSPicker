# Plan: 플로팅 패널 마우스 드래그 이동
- Intent: [INT-20261231-114121](intent.md) | Tier: 2 | 작성일: 2026-12-31
- Intent updated_at: 2026-12-31T11:41:22+09:00
- Spec: [spec.md](spec.md)

## 1. Tier 산정
- **판정 등급**: **Tier 2 (Standard)**
- **산정 근거**:
  1. **단일 패키지 UI 기능 추가**: 프로덕션 코드 변경이 `packages/embed` 한 패키지에 국한되며(`packages/shared`·`packages/daemon`·`packages/mcp-server`·`packages/cli` 무변경), 공유 계약·보안 모델·배포 자산을 변경하지 않는다.
  2. **사용자 상호작용·영속 상태·회귀 검증 필요**: Shadow DOM 내 Pointer Events 드래그, `localStorage` 영속화, 뷰포트 리사이즈 클램핑, 픽 모드 패스스루 및 기존 E2E 3종 회귀 검증이 수반되므로 Tier 1(단순 수정)을 초과하며, 설계→구현→단위/E2E 테스트→1-pass 정합성 리뷰로 구성된 Tier 2 파이프라인이 적합하다.

## 2. 실행 순서 (Steps)

### Step 1. 플로팅 위치 상태·클램핑·`localStorage` 안전 유틸 및 단위 테스트 (`T-01`)
- **대상 파일**:
  - 신규: `packages/embed/embed/inspector-panel/floating-position.ts`
  - 신규: `packages/embed/embed/inspector-panel/floating-position.test.ts`
- **작업 내용**:
  - `FLOATING_POSITION_STORAGE_KEY = 'csspicker.floatingPanelPosition'`, `FLOATING_VIEWPORT_MARGIN_PX = 8`, `FLOATING_DRAG_THRESHOLD_PX = 4` 상수 및 `FloatingPanelPosition`·`ViewportSize`·`FloatingPositionStorageLike` 타입 정의.
  - `clampFloatingPosition()` 구현(`x ∈ [margin, Math.max(margin, viewportWidth - panelWidth - margin)]`, `y ∈ [margin, Math.max(margin, viewportHeight - panelHeight - margin)]`, 좁은 화면 역전 방지).
  - `loadFloatingPosition()`, `saveFloatingPosition()`, `clearFloatingPosition()` 구현(`readDefaultStorage()` + `try/catch`로 사설 모드·샌드박스 예외 방어, 손상 JSON·비유한 숫자 필터링).
  - 단위 테스트로 경계값·음수/초과 좌표·좁은 뷰포트·저장/복원/삭제 라운드트립·손상 JSON·예외 던지는 `StorageLike` 검증.
- **검증**: `pnpm --filter @csspicker/embed test -- floating-position`
- **롤백**: 신규 파일 2건 삭제 (`floating-position.ts`, `floating-position.test.ts`)

### Step 2. 플로팅 드래그 훅 구현 및 `InspectorPanel` 연동 (`T-02`)
- **대상 파일**:
  - 신규: `packages/embed/embed/inspector-panel/use-floating-drag.ts`
  - 수정: `packages/embed/embed/InspectorPanel.tsx` (`:70-71`, `:104-106`, `:465-506`)
- **작업 내용**:
  - `useFloatingDrag({ dock, open, panelRef })` 훅 구현:
    - 마운트 시 `loadFloatingPosition()`으로 초기 위치 복원, `dock === 'floating' && open` 시 패널 크기 측정 후 클램핑 보정.
    - 헤더 `onPointerDown`에서 주 버튼(`button === 0` 또는 비마우스) 확인 + 인터랙티브 요소(`button, a, input, select, textarea, [role="button"]`) 제외 후 시작 좌표 기록.
    - `4px` 임계값 초과 시 드래그 진입(`data-dragging="true"`), 안전 `setPointerCapture` 호출 + `window` `pointermove`/`pointerup`/`pointercancel`/`blur` 등록, 이동 중 실시간 클램핑, `pointerup` 시 `saveFloatingPosition()` 호출 및 정리.
    - 헤더 `onDoubleClick`(인터랙티브 요소 제외) 시 위치를 `null`로 초기화하고 `clearFloatingPosition()` 호출.
    - `window` `resize` 리스너로 플로팅 커스텀 위치가 있을 때 뷰포트 안으로 자동 보정 및 필요 시 저장 갱신.
  - `InspectorPanel.tsx` 연결:
    - `<section data-cp-embed-panel>`에 `data-dragging={dragging ? 'true' : undefined}` 및 `dock === 'floating' && position !== null`일 때만 인라인 `style={{ left, top, right: 'auto', bottom: 'auto' }}` 적용.
    - `<header>`에 `data-cp-embed-drag-handle={dock === 'floating' ? '' : undefined}`, `onPointerDown`, `onDoubleClick` 연결.
    - `dock === 'floating'`일 때만 `<h1>CSSPicker</h1>` 좌측에 시각적 그립 `<span data-cp-embed-drag-grip="" aria-hidden="true" className="cp-embed-drag-grip">` 렌더링.
    - `[data-cp-embed-fab]`은 변경하지 않음(`D-01`).
- **검증**: `pnpm --filter @csspicker/embed test -- InspectorPanel && pnpm --filter @csspicker/embed typecheck`
- **롤백**: `git checkout -- packages/embed/embed/InspectorPanel.tsx` 및 `use-floating-drag.ts` 삭제

### Step 3. 커스텀 CSS 스타일 반영 및 단위/E2E 테스트 작성·회귀 검증 (`T-03`)
- **대상 파일**:
  - 수정: `packages/embed/embed/styles.css` (`:132-163` 부근)
  - 수정: `packages/embed/embed/InspectorPanel.test.tsx`
  - 신규: `e2e/tests/ui/floating-panel-drag.spec.ts`
- **작업 내용**:
  - `styles.css`: `@source not inline('fixed');` 제약(`:9`)을 유지하면서 `.cp-embed-drag-handle`(`cursor: grab; touch-action: none; user-select: none`), `.cp-embed-panel[data-dragging='true']`·`.cp-embed-panel[data-dragging='true'] .cp-embed-drag-handle`(`cursor: grabbing; user-select: none`), `.cp-embed-drag-grip`(6점 도트 그리드 등 시각적 어포던스) 스타일 추가. `[data-dock='right']`·`[data-dock='bottom']`·`.cp-embed-fab` 규칙 무변경.
  - `InspectorPanel.test.tsx`: 플로팅 드래그 이동, 그립 표시/도킹 시 숨김, 버튼 클릭/더블클릭 제외, 더블클릭 기본 위치 복귀, `localStorage` 저장·복원, 접기/열기·도킹 전환 복원, `resize` 클램핑, FAB 고정 단위 테스트 추가.
  - `e2e/tests/ui/floating-panel-drag.spec.ts`: 실제 Chromium에서 ① 플로팅 패널 드래그 후 뒤쪽 페이지 요소 픽 성공, ② 새로고침 후 위치 유지, ③ 접기/열기·`right`/`bottom`→`floating` 전환 후 위치 유지, ④ 뷰포트 밖 드래그 및 창 축소 시 클램핑, ⑤ 헤더 더블클릭 기본 위치 복귀, ⑥ FAB 고정 및 도킹 모드 드래그 비활성 검증.
  - 기존 회귀 E2E 3종(`pick-panel-passthrough.spec.ts`, `panel-keyboard.spec.ts`, `panel-narrow.spec.ts`) 실행 확인.
- **검증**: `pnpm --filter @csspicker/embed test && pnpm typecheck:e2e && pnpm test:e2e -- e2e/tests/ui/floating-panel-drag.spec.ts e2e/tests/ui/pick-panel-passthrough.spec.ts e2e/tests/ui/panel-keyboard.spec.ts e2e/tests/ui/panel-narrow.spec.ts`
- **롤백**: `git checkout -- packages/embed/embed/styles.css packages/embed/embed/InspectorPanel.test.tsx` 및 `e2e/tests/ui/floating-panel-drag.spec.ts` 삭제

### Step 4. 최종 정적 검증·번들 크기 상한·정합성 리뷰 준비 (`T-04`)
- **대상 파일**: 변경 없음 (전체 검증 단계)
- **작업 내용**:
  - `@csspicker/embed` `typecheck`, 전체 단위 테스트, `build`(번들 크기 `< SIZE_LIMIT_BYTES = 768 * 1024` 확인), 워크스페이스 `lint` 실행.
  - 변경 파일의 UTF-8 No BOM·순수 LF·Node 내장 모듈 미사용·`erasableSyntaxOnly`/`verbatimModuleSyntax` 준수 확인.
- **검증**: `pnpm --filter @csspicker/embed typecheck && pnpm --filter @csspicker/embed test && pnpm --filter @csspicker/embed build && pnpm lint`
- **롤백**: 실패 발견 시 해당 Step으로 회귀해 최소 수정

## 3. Intent 태스크 매핑
| Intent 태스크 | 대응 Plan Steps | 대응 Spec FR / AC |
| :--- | :--- | :--- |
| `T-01` [P2] 플로팅 패널 위치 상태·뷰포트 클램핑·`localStorage` 안전 저장/복원 유틸 및 단위 테스트 구현 | Step 1 | FR-4, FR-5 / AC-1 |
| `T-02` [P2] `InspectorPanel` 플로팅 헤더 Pointer Events 드래그 이동·시각적 그립 표시·더블클릭 기본 위치 복귀·리사이즈 클램핑 연동 (depends: T-01) | Step 2 | FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-7 / AC-2, AC-3, AC-4, AC-5, AC-6 |
| `T-03` [P2] `styles.css` 커스텀 스타일·도킹 모드 전환 정합성 반영 및 단위/E2E 회귀 검증 (`pick-panel-passthrough`, `panel-keyboard`, `panel-narrow`) (depends: T-02) | Step 3 | FR-1, FR-2, FR-7, FR-8 / AC-2, AC-3, AC-4, AC-5, AC-6, AC-7 |
| `T-04` [P2] `@csspicker/embed` `typecheck`·`test`·번들 크기 상한(`SIZE_LIMIT_BYTES = 768 * 1024`) 검증 (depends: T-03) | Step 4 | NFR-1~NFR-5 / AC-8 |

## 4. 검증 계획 (DoD)
게이트: 조건부-실행 / 근거: Tier 2 단일 패키지(`packages/embed`) UI 기능 변경이지만 파일 3개 초과·FR 8건·AC 8건으로 저위험 생략 조건 미충족(공유 계약·보안·배포 자산 변경 없음) / 방식: 1-pass / 미검증: 해당 없음

| 검증 항목 | 실행 명령 | 기대 결과 | 대응 AC |
| :--- | :--- | :--- | :--- |
| **단위 테스트 (`@csspicker/embed`)** | `pnpm --filter @csspicker/embed test` | Exit 0 (`floating-position.test.ts`, `InspectorPanel.test.tsx`, `embed-app.test.tsx` 포함 전량 통과) | AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-8 |
| **타입체크 (`@csspicker/embed`)** | `pnpm --filter @csspicker/embed typecheck` | Exit 0 (`erasableSyntaxOnly`·`verbatimModuleSyntax` 위반 0건) | AC-8 |
| **IIFE 번들 빌드 및 크기 상한** | `pnpm --filter @csspicker/embed build` | Exit 0, `dist/inspector.iife.js` 크기 `< SIZE_LIMIT_BYTES (768 * 1024)` | AC-8 |
| **린트** | `pnpm lint` | Exit 0, 린트 경고·오류 0건 | AC-8 |
| **E2E 타입체크** | `pnpm typecheck:e2e` | Exit 0 | AC-7 |
| **Playwright E2E (신규 + 회귀 3종)** | `pnpm test:e2e -- e2e/tests/ui/floating-panel-drag.spec.ts e2e/tests/ui/pick-panel-passthrough.spec.ts e2e/tests/ui/panel-keyboard.spec.ts e2e/tests/ui/panel-narrow.spec.ts` | Exit 0, 콘솔 에러 0건, 4개 스펙 전량 통과 | AC-3, AC-4, AC-5, AC-6, AC-7 |
| **정합성 게이트 (`§A`)** | `zAgent-conformance-reviewer` 1-pass | `PASS` (또는 비차단 근거 기재 `PASS_WITH_NOTES`) | AC-1~AC-8 |

## 5. 리스크 · 파급
1. **픽 모드 패스스루 및 이벤트 전파 충돌**: 플로팅 헤더 드래그 중 `window` 레벨 `pointermove`/`pointerup` 리스너가 픽 오버레이 컨트롤러(`packages/embed/lib/overlay/controller.ts:116-127, 352-369`)와 경합할 수 있다 → 패널이 Shadow DOM 호스트(`#__csspicker_inspector_host__`, `data-cp-overlay=""`) 안에 있어 `isOwnEvent`/`isOwnOverlayElement`가 자체 UI 이벤트를 이미 무시하며, `pick-panel-passthrough.spec.ts`와 신규 `floating-panel-drag.spec.ts`로 교차 검증한다.
2. **좁은 화면(`panel-narrow.spec.ts`) 및 키보드 포커스(`panel-keyboard.spec.ts`) 회귀**: 헤더에 그립 요소를 추가하면 좁은 폭에서 헤더 줄바꿈이나 포커스 순서가 영향을 받을 수 있다 → 그립은 `aria-hidden="true"`, 비포커스(`tabIndex` 미부여), `shrink-0` 소형 아이콘으로 배치하고 두 E2E 스펙으로 회귀를 차단한다.
3. **도킹 모드 전환 시 인라인 스타일 잔류**: `floating`에서 `right`/`bottom`으로 전환할 때 `left`/`top`/`right: auto`/`bottom: auto` 인라인 스타일이 남으면 도킹 레이아웃이 깨진다 → `dock === 'floating' && position !== null` 조건부 적용으로 근본 차단한다.
4. **번들 크기 상한**: 신규 유틸·훅은 순수 브라우저 API 기반으로 약 2~3 KiB 수준으로 예상되며, Step 4의 `pnpm --filter @csspicker/embed build`에서 `SIZE_LIMIT_BYTES = 768 * 1024` 미만임을 실측 검증한다.
5. **범위 밖 고정**: FAB(`[data-cp-embed-fab]`) 이동, 패널 크기 조절, 도킹 모드 이동, 서버/데몬 동기화는 이번 변경에서 제외한다.

## 6. 실행 흐름
```mermaid
flowchart TD
    S0["Spec/Plan Gate 통과 확인"] --> S1["Step 1: floating-position.ts 유틸 및 단위 테스트 (T-01)"]
    S1 --> S2["Step 2: use-floating-drag.ts 훅 및 InspectorPanel 연동 (T-02)"]
    S2 --> S3["Step 3: styles.css 반영 및 단위/E2E 회귀 검증 (T-03)"]
    S3 --> S4["Step 4: typecheck · test · build(768KiB) · lint 검증 (T-04)"]
    S4 --> R1["정합성 게이트 1-pass 리뷰"]
    R1 -- "FAIL" --> S2
    R1 -- "PASS" --> D1["완료 보고 및 active 유지 (done 전이는 사용자 확인 후)"]
```
