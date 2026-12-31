# Spec: 플로팅 패널 마우스 드래그 이동
- Intent: [INT-20261231-114121](intent.md) | 작성일: 2026-12-31
- Intent updated_at: 2026-12-31T11:41:22+09:00

## 1. 개요
- **목적**: CSSPicker 임베드(`packages/embed`)의 띄우기(`floating`) 모드에서 인스펙터 패널(`[data-cp-embed-panel]`)이 우측 하단(`right: 16px; bottom: 64px`)에 고정되어 뒤쪽 페이지 컴포넌트를 가리는 문제를 해소한다.
- **핵심 변화**: 사용자가 플로팅 패널 상단 헤더(버튼 제외, 시각적 그립 표시)를 마우스로 드래그해 화면 안 원하는 위치로 이동하고, `localStorage` 영속화·창 리사이즈 시 뷰포트 클램핑·헤더 더블클릭 기본 위치 복귀를 제공한다. 우하단 `CSSPicker` FAB(`[data-cp-embed-fab]`)는 고정 유지하며 `right`/`bottom` 도킹 모드에서는 드래그 이동을 비활성화한다.
- **출처**: 대화 요청("플로팅일때 csspicker 위치 내맘대로 마우스로 움직일수있게 할 수 없나? 그래야 뒤에 가려진 컴포넌트 요소 선택할수잇게") 및 직전 `/z-grill-me` 확정 결정(`D-01`~`D-04`).

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 띄우기(`floating`) 모드에서 패널 상단 헤더 드래그 이동(Pointer Events, 버튼 등 인터랙티브 요소 제외)
- 플로팅 모드 전용 시각적 이동 손잡이(그립) 표시 및 드래그 커서(`grab` / `grabbing`) 스타일
- 마지막 플로팅 위치의 `localStorage` 안전 저장 및 복원(새로고침·접기/열기·`right`/`bottom` 도킹 전환 후 `floating` 복귀 시 유지)
- 패널 전체를 화면 안쪽 여백(`8px`) 안에 유지하는 뷰포트 클램핑(드래그 중·복원 시·`window` `resize` 시)
- 플로팅 헤더 더블클릭 시 기본 우하단 위치(`right: 16px; bottom: 64px`) 즉시 복귀 및 저장값 삭제
- 관련 단위 테스트(`packages/embed/embed/inspector-panel/`, `packages/embed/embed/InspectorPanel.test.tsx`) 및 E2E 테스트(신규 플로팅 드래그 검증 + 기존 3종 회귀)

### Out-of-scope
- 우하단 `CSSPicker` 버튼(FAB, `[data-cp-embed-fab]`, `right: 16px; bottom: 16px`) 드래그 이동 (`D-01`)
- 패널 크기 조절(리사이즈 핸들)
- `right`/`bottom` 도킹 모드의 드래그 이동 (`D-02`)
- 데몬(`packages/daemon`)·MCP 서버(`packages/mcp-server`)·공유 계약(`packages/shared`) 간 위치 동기화

## 3. 영향 시스템 · 모듈 · 데이터
### 수정·신규 대상 (`packages/embed`, `e2e`)
- **신규 유틸 및 테스트**:
  - `packages/embed/embed/inspector-panel/floating-position.ts` — `FloatingPanelPosition` 타입, `clampFloatingPosition()`, `loadFloatingPosition()`/`saveFloatingPosition()`/`clearFloatingPosition()` (`localStorage` 안전 접근), `StorageLike` DI 인터페이스
  - `packages/embed/embed/inspector-panel/floating-position.test.ts` — 클램핑·좁은 화면·손상 JSON·예외 저장소 단위 테스트
  - `packages/embed/embed/inspector-panel/use-floating-drag.ts` — Pointer Events 드래그 상태·캡처·더블클릭 복귀·`window` `resize` 클램핑 커스텀 훅
- **기존 수정 파일 (검증된 ±0행 기준)**:
  - `packages/embed/embed/InspectorPanel.tsx:64-813` — `open`/`dock` state(`:70-71`), `panelRef`/`fabRef`/`prevOpenRef`(`:104-106`), `<section data-cp-embed-panel>`(`:465-475`), `<header>`(`:476-506`), 도킹 토글(`[data-cp-embed-dock]`, `:480-492`), 접기 버튼(`[data-cp-embed-collapse]`, `:494-504`), FAB(`[data-cp-embed-fab]`, `:800-810`)
  - `packages/embed/embed/styles.css:9, 110-163` — `@source not inline('fixed');`(`:9`), `.cp-embed-root`(`:110-115`), `.cp-embed-fab`(`:117-130`), `.cp-embed-panel`(`:132-140`), `.cp-embed-panel[data-dock='floating']`(`:142-148`), `[data-dock='right']`(`:150-155`), `[data-dock='bottom']`(`:157-163`)
  - `packages/embed/embed/InspectorPanel.test.tsx:68` — `happy-dom` 환경 플로팅 드래그·그립·더블클릭 복귀·도킹 전환·FAB 고정 단위 테스트 보강
  - `e2e/tests/ui/floating-panel-drag.spec.ts` (신규) — 실제 브라우저(Chromium) 드래그 이동·뒤쪽 요소 픽·새로고침 복원·리사이즈 클램핑·더블클릭 복귀·도킹 전환 검증

### 참조·불변 계약 (수정 없음, 정합성 유지 대상)
- `packages/embed/embed/inspector-panel/panel-helpers.ts` (95줄), `use-panel-actions.ts`, `use-panel-messages.ts` — 기존 헬퍼 구조 참조
- `packages/embed/embed/embed-app.tsx:31-38, 80-89` — `HOST_STYLE`, `#__csspicker_inspector_host__`, `data-cp-overlay=""`, `pointer-events: none`, `z-index: 2147483647`
- `packages/embed/lib/overlay/pick-guard.ts:8-31` — `OWN_ATTRIBUTES`(`:8`), `isOwnOverlayElement`(`:13-31`)
- `packages/embed/lib/overlay/controller.ts:11, 116-127, 352-369` — `POINTER_MOVE_THRESHOLD_PX = 4`(`:11`), `isOwnEvent`(`:118-119`), `onPointerMove`(`:352-369`)
- `packages/embed/lib/overlay/layer-menu.ts:28, 76-79` — `VIEWPORT_MARGIN_PX = 8`(`:28`), `clampCoordinate`(`:76-79`, 모듈 내부 전용, 미export)
- `packages/embed/lib/style-request/use-style-request-preview.ts:56-62, 189-236` — `csspicker.*` `localStorage` 키 네이밍 및 `StorageLike`/`readDefaultStorage()` 안전 접근 패턴
- `packages/embed/scripts/build-embed.mjs:19` — `const SIZE_LIMIT_BYTES = 768 * 1024;`
- `packages/embed/embed/embed-app.test.tsx` — Shadow DOM 마운트 회귀
- `e2e/tests/ui/pick-panel-passthrough.spec.ts:47-106`, `e2e/tests/ui/panel-keyboard.spec.ts`, `e2e/tests/ui/panel-narrow.spec.ts` — 기존 UI E2E 회귀

## 4. 기능 요구사항 (FR-n)
- **FR-1 (이동 대상 및 도킹 모드 분리 — `D-01`, `D-02`)**:
  - 드래그 이동은 `dock === 'floating'`일 때만 활성화된다.
  - `dock === 'right'` 또는 `dock === 'bottom'`에서는 드래그 이벤트 처리·시각적 그립·인라인 위치 스타일이 모두 비활성화되어 기존 CSS 도킹 레이아웃이 그대로 적용된다.
  - 우하단 `CSSPicker` FAB(`[data-cp-embed-fab]`, `right: 16px; bottom: 16px`)는 드래그 이동 대상에서 제외되며 고정 유지된다.
- **FR-2 (드래그 핸들·인터랙티브 요소 제외·시각적 그립 — `D-02`)**:
  - 플로팅 모드에서 패널 상단 `<header>` 전체(`data-cp-embed-drag-handle=""`)를 드래그 핸들로 지정한다.
  - 플로팅 모드일 때 헤더 제목(`CSSPicker`) 좌측에 시각적 이동 손잡이 그립(`[data-cp-embed-drag-grip]`, `aria-hidden="true"`)을 표시하고 `cursor: grab`(드래그 중 `cursor: grabbing`)을 적용한다.
  - 헤더 내부 인터랙티브 요소(`button`, `a`, `input`, `select`, `textarea`, `[role="button"]` 및 그 하위 노드)에서 시작된 `pointerdown`/`dblclick`은 드래그·위치 초기화를 트리거하지 않는다. 도킹 토글(`[data-cp-embed-dock]`)과 접기 버튼(`[data-cp-embed-collapse]`) 클릭은 기존과 동일하게 동작한다.
- **FR-3 (Pointer Events 기반 드래그 이동 및 수명주기)**:
  - 주 포인터 버튼(`event.button === 0` 또는 `pointerType !== 'mouse'`)의 `pointerdown` 시 시작 포인터 좌표(`clientX`, `clientY`)와 패널의 `getBoundingClientRect()` 기준 현재 `(left, top)`을 기록한다.
  - 포인터 이동 거리(`Math.hypot(dx, dy)`)가 `FLOATING_DRAG_THRESHOLD_PX` (`4px`) 이상일 때 드래그 상태(`data-dragging="true"`)에 진입하고, 지원 시 핸들 요소에 `setPointerCapture(pointerId)`를 호출한다.
  - `pointermove`마다 `(startLeft + dx, startTop + dy)`를 FR-4의 클램핑 함수로 보정해 패널에 즉시 반영한다.
  - `pointerup`, `pointercancel`, `window` `blur`, 도킹 변경, 패널 접기(`open === false`), 언마운트 시 드래그 상태를 해제하고 포인터 캡처 및 전역 리스너를 정리한다.
  - 드래그 중 패널/헤더 내 텍스트가 오선택되지 않도록 `user-select: none`을 적용한다.
- **FR-4 (뷰포트 클램핑 및 리사이즈 자동 보정 — `D-03`, `D-04`)**:
  - `clampFloatingPosition(position, panelSize, viewportSize, margin = 8)`는 패널 전체가 뷰포트 안쪽 여백(`8px`) 내에 머물도록 `x ∈ [margin, Math.max(margin, viewportWidth - panelWidth - margin)]`, `y ∈ [margin, Math.max(margin, viewportHeight - panelHeight - margin)]`로 좌표를 고정한다.
  - 클램핑은 ① 드래그 이동 중(`pointermove`), ② 저장 위치 최초 복원 후 패널 크기 측정 시, ③ `window` `resize` 이벤트 발생 시, ④ 접기→열기 및 도킹→`floating` 복귀 시 수행한다.
- **FR-5 (`localStorage` 안전 저장 및 복원 — `D-03`)**:
  - 드래그가 임계값을 넘어 실제로 이동한 뒤 `pointerup`으로 종료될 때(및 `resize` 자동 보정으로 좌표가 변경될 때) 최종 `{ x, y }`를 `localStorage` 키 `csspicker.floatingPanelPosition`에 JSON으로 저장한다.
  - 마운트 시 `localStorage`에서 값을 읽어 유효한 유한 숫자 `{ x, y }`인 경우에만 복원하며, 값이 없거나 파싱 실패·비유한 값이면 기본 우하단 위치(`null` → CSS `right: 16px; bottom: 64px`)를 사용한다.
  - 모든 `localStorage` 읽기·쓰기·삭제는 `try/catch`로 감싸 사설 모드·샌드박스 iframe 예외 시에도 오류 없이 메모리 상태만으로 동작한다.
- **FR-6 (헤더 더블클릭 기본 위치 복귀 — `D-04`)**:
  - 플로팅 모드에서 헤더 드래그 영역(인터랙티브 요소 제외)을 더블클릭(`dblclick`)하면 커스텀 위치 상태를 `null`로 초기화해 기본 우하단 위치(`right: 16px; bottom: 64px`)로 즉시 복귀하고 `localStorage`의 `csspicker.floatingPanelPosition` 항목을 삭제한다.
- **FR-7 (접기/열기 및 도킹 전환 정합성 — `D-03`)**:
  - 플로팅 위치를 이동한 뒤 패널을 접었다가(`[data-cp-embed-collapse]` → `[data-cp-embed-fab]`) 다시 열거나, `right`/`bottom` 도킹 모드로 전환했다가 `floating`으로 복귀해도 저장된 위치가 유지(현재 뷰포트 기준 클램핑 적용)된다.
  - `position === null`이거나 `dock !== 'floating'`일 때 `<section data-cp-embed-panel>`에는 인라인 `left`/`top`/`right`/`bottom` 스타일을 부여하지 않는다.
- **FR-8 (Shadow DOM·픽 모드 패스스루 및 접근성 유지)**:
  - 플로팅 패널 이동 후 원래 패널 뒤에 가려져 있던 페이지 요소를 픽 모드로 클릭·선택할 수 있어야 한다.
  - 픽 모드 활성 중 패널 헤더를 드래그해도 Shadow DOM 호스트(`#__csspicker_inspector_host__`, `data-cp-overlay=""`) 및 `isOwnOverlayElement`에 의해 페이지 요소 선택·호버로 전파되지 않는다.
  - 기존 `[data-cp-embed-panel]`·`[data-cp-embed-fab]`·`[data-cp-embed-dock]`·`data-dock` 속성, 키보드 포커스 관리(`panel-keyboard.spec.ts`), 좁은 화면 레이아웃(`panel-narrow.spec.ts`) 계약을 유지한다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-1 (패키지 경계·무외부의존)**: `packages/embed`는 Node 내장 모듈을 import하지 않으며(`AGENTS.md §4.1`), 드래그 이동을 위해 외부 npm 패키지를 추가하지 않는다.
- **NFR-2 (번들 크기 상한)**: `pnpm --filter @csspicker/embed build` 산출물 `packages/embed/dist/inspector.iife.js`는 `SIZE_LIMIT_BYTES = 768 * 1024` (768 KiB, `packages/embed/scripts/build-embed.mjs:19`) 미만이어야 한다.
- **NFR-3 (CSS·Tailwind 제약)**: `packages/embed/embed/styles.css:9`의 `@source not inline('fixed');` 제약을 유지하고, 위치 지정·드래그 핸들·그립 스타일은 커스텀 CSS와 인라인 `style`만 사용한다.
- **NFR-4 (코드 컨벤션·인코딩)**: `erasableSyntaxOnly`(`enum`/`namespace` 금지, `as const` 유니언), `verbatimModuleSyntax`(`import type`), named export 기본, 파일 명명(`PascalCase.tsx` / `kebab-case.ts`), UTF-8 No BOM·순수 LF·2-space 들여쓰기를 준수한다.
- **NFR-5 (성능·리스너 정리)**: `localStorage` 쓰기는 `pointermove` 매 이벤트가 아닌 드래그 완료(`pointerup`)·리사이즈 보정 시점에만 수행한다. 드래그/리사이즈 이벤트 리스너는 언마운트·상태 전환 시 누수 없이 해제한다.

## 6. 인터페이스 · 데이터 스키마
### 6.1 플로팅 위치 데이터 및 저장소 계약 — [확정]
```typescript
export const FLOATING_POSITION_STORAGE_KEY = 'csspicker.floatingPanelPosition';
export const FLOATING_VIEWPORT_MARGIN_PX = 8;
export const FLOATING_DRAG_THRESHOLD_PX = 4;

export type FloatingPanelPosition = {
  readonly x: number;
  readonly y: number;
};

export type ViewportSize = {
  readonly width: number;
  readonly height: number;
};

export type FloatingPositionStorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};
```
- **직렬화 형식 (`localStorage`)**: `JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) })` (예: `{"x":120,"y":80}`).
- **역직렬화 검증**: 파싱 결과가 non-null 객체이고 `typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)`일 때만 유효 판정, 그 외에는 `null` 반환.

### 6.2 클램핑·저장 유틸 함수 시그니처 — [확정]
```typescript
export function clampFloatingPosition(
  position: FloatingPanelPosition,
  panelSize: ViewportSize,
  viewportSize: ViewportSize,
  margin?: number,
): FloatingPanelPosition;

export function loadFloatingPosition(
  storage?: FloatingPositionStorageLike | null,
): FloatingPanelPosition | null;

export function saveFloatingPosition(
  position: FloatingPanelPosition,
  storage?: FloatingPositionStorageLike | null,
): void;

export function clearFloatingPosition(
  storage?: FloatingPositionStorageLike | null,
): void;
```

### 6.3 DOM 속성 및 인라인 스타일 계약 — [확정]
- `<section data-cp-embed-panel="" data-dock={dock} data-dragging={dragging ? 'true' : undefined} style={panelStyle}>`:
  - `panelStyle`: `dock === 'floating' && position !== null`일 때 `{ left: `${position.x}px`, top: `${position.y}px`, right: 'auto', bottom: 'auto' }`, 그 외 `undefined`.
- `<header data-cp-embed-drag-handle={dock === 'floating' ? '' : undefined} className="...">`:
  - 플로팅 모드일 때만 `data-cp-embed-drag-handle=""` 부여 및 `.cp-embed-drag-handle` 커서/선택 방지 스타일 적용.
- `<span data-cp-embed-drag-grip="" aria-hidden="true" className="cp-embed-drag-grip">...</span>`:
  - 플로팅 모드일 때만 제목 좌측에 렌더링(도킹 모드에서는 미렌더링).

## 7. 예외 · 엣지 케이스
| ID | 시나리오 | 기대 동작 |
| :--- | :--- | :--- |
| **E-1** | `localStorage` 비활성·사설 모드·샌드박스 iframe으로 `getItem`/`setItem`/`removeItem`이 예외를 던짐 | 예외를 삼키고 메모리 상태만으로 드래그·복귀·클램핑이 정상 동작(런타임 에러 0건) |
| **E-2** | `localStorage`에 손상된 JSON(`"{bad"`), 배열, `null`, `{ x: "10", y: NaN }`, `{ x: Infinity, y: 0 }` 저장 | `loadFloatingPosition()`이 `null`을 반환해 기본 우하단 위치(`right: 16px; bottom: 64px`)로 안전 폴백 |
| **E-3** | 좁은 뷰포트(예: `320px`)에서 `panelWidth >= viewportWidth - 2 * margin` 또는 `panelHeight >= viewportHeight - 2 * margin` | `maxX = Math.max(margin, viewportWidth - panelWidth - margin)`으로 역전 방지(`x = margin`, `y = margin`), 패널 좌상단이 화면 안쪽 `8px`에 고정됨 |
| **E-4** | 드래그 도중 `pointercancel` 또는 `window` `blur` 발생, 혹은 Esc/단축키로 패널이 접히거나 도킹 전환 | 드래그 상태(`data-dragging`) 즉시 해제, 포인터 캡처 및 리스너 정리, 고착(stuck drag) 방지 |
| **E-5** | 헤더 내 도킹 버튼(`[data-cp-embed-dock]`)이나 접기 버튼(`[data-cp-embed-collapse]`)을 클릭·더블클릭하거나 미세하게 움직이며 클릭 | 인터랙티브 요소 제외 규칙(FR-2)으로 드래그·위치 초기화가 트리거되지 않고 버튼 동작만 정상 실행 |
| **E-6** | 헤더 빈 영역을 단순 클릭(이동 거리 `< 4px`) | 임계값(`FLOATING_DRAG_THRESHOLD_PX = 4`) 미만으로 드래그 미진입, 위치 불변 및 불필요한 `localStorage` 쓰기 없음 |
| **E-7** | 우클릭(`event.button === 2`)·휠 클릭(`event.button === 1`)으로 헤더 포인터 다운 | 드래그 미시작 |
| **E-8** | 픽 모드가 활성화된 상태에서 플로팅 패널 헤더를 드래그 이동 | Shadow DOM `data-cp-overlay=""` 및 `isOwnOverlayElement`에 의해 페이지 요소 픽/호버로 전파되지 않으며, 이동 후 드러난 페이지 요소는 정상 픽 가능 |
| **E-9** | 저장된 위치가 큰 모니터 기준(예: `{ x: 1600, y: 900 }`)인데 작은 창(예: `800×600`)에서 새로고침 또는 창 축소 | 복원 직후 측정 및 `window` `resize` 시 즉시 클램핑되어 패널 전체가 `800×600` 안쪽 여백(`8px`) 내에 표시됨 |
| **E-10** | `happy-dom` 등 `setPointerCapture`/`releasePointerCapture`가 미구현이거나 예외를 던지는 환경 | 존재 여부 확인 + `try/catch`로 안전 호출하고 `window` `pointermove`/`pointerup`/`pointercancel` 리스너로 드래그 완료 보장 |

## 8. 수용 기준 (AC-n)
- **AC-1 (위치 유틸·클램핑·안전 저장 단위 검증)**:
  - `clampFloatingPosition`이 정상 경계·음수 좌표·초과 좌표·좁은 화면(`panelSize >= viewportSize - 2 * margin`)을 `8px` 여백으로 정확히 보정한다.
  - `loadFloatingPosition`/`saveFloatingPosition`/`clearFloatingPosition`이 정상 라운드트립, 손상 JSON/`NaN`/`Infinity`, 예외 발생 `StorageLike`에서 안전 동작한다.
  - **확인방법**: `pnpm --filter @csspicker/embed test -- floating-position` → Exit 0, 모든 케이스 통과 (자동)
- **AC-2 (플로팅 드래그 이동·시각적 그립·인터랙티브 버튼 제외)**:
  - `dock === 'floating'`에서 `[data-cp-embed-drag-handle]`과 `[data-cp-embed-drag-grip]`이 렌더링되고, 헤더를 `4px` 이상 드래그하면 패널의 인라인 `left`/`top`이 이동한다.
  - 헤더 내 `[data-cp-embed-dock]`·`[data-cp-embed-collapse]` 클릭·드래그 시 드래그 이동이 시작되지 않고 버튼 동작이 실행된다.
  - **확인방법**: `pnpm --filter @csspicker/embed test -- InspectorPanel` → Exit 0, 관련 테스트 통과 (자동)
- **AC-3 (`localStorage` 영속화 및 접기/열기·도킹 전환 복원)**:
  - 플로팅 패널을 이동한 뒤 `localStorage` 키 `csspicker.floatingPanelPosition`에 좌표가 저장되며, 새로고침(재마운트)·접기 후 FAB로 다시 열기·`right`/`bottom` 도킹 전환 후 `floating` 복귀 시 저장된 위치가 유지된다.
  - **확인방법**: `pnpm --filter @csspicker/embed test -- InspectorPanel` 및 `pnpm test:e2e -- e2e/tests/ui/floating-panel-drag.spec.ts` → Exit 0 (자동)
- **AC-4 (뷰포트 경계 클램핑 및 창 리사이즈 보정)**:
  - 화면 바깥 방향으로 드래그해도 패널 4변이 뷰포트 안쪽 `8px` 여백을 벗어나지 않으며, 창 크기를 축소(`resize`)하면 패널 전체가 새 뷰포트 안으로 자동 보정된다.
  - **확인방법**: `pnpm --filter @csspicker/embed test -- InspectorPanel` 및 `pnpm test:e2e -- e2e/tests/ui/floating-panel-drag.spec.ts` → Exit 0 (자동)
- **AC-5 (더블클릭 기본 우하단 위치 복귀)**:
  - 이동된 플로팅 패널 헤더를 더블클릭하면 인라인 좌표가 제거되어 기본 위치(`right: 16px; bottom: 64px`)로 복귀하고 `localStorage`의 `csspicker.floatingPanelPosition`이 삭제된다.
  - **확인방법**: `pnpm --filter @csspicker/embed test -- InspectorPanel` 및 `pnpm test:e2e -- e2e/tests/ui/floating-panel-drag.spec.ts` → Exit 0 (자동)
- **AC-6 (FAB 고정 및 `right`/`bottom` 도킹 모드 비활성)**:
  - `[data-cp-embed-fab]`은 `right: 16px; bottom: 16px`에 고정되며 드래그 핸들이 없다. `right`/`bottom` 도킹 모드에서는 `[data-cp-embed-drag-grip]`이 숨겨지고 드래그가 동작하지 않으며 인라인 위치 스타일이 제거된다.
  - **확인방법**: `pnpm --filter @csspicker/embed test -- InspectorPanel` 및 `pnpm test:e2e -- e2e/tests/ui/floating-panel-drag.spec.ts` → Exit 0 (자동)
- **AC-7 (픽 모드 뒤쪽 요소 선택 및 기존 UI E2E 회귀 통과)**:
  - 플로팅 패널을 드래그해 치운 뒤 원래 패널 뒤에 가려져 있던 페이지 요소를 픽 모드로 정상 선택할 수 있다.
  - 기존 회귀 E2E 3종(`pick-panel-passthrough.spec.ts`, `panel-keyboard.spec.ts`, `panel-narrow.spec.ts`)과 신규 `floating-panel-drag.spec.ts`가 콘솔 에러 0건으로 모두 통과한다.
  - **확인방법**: `pnpm typecheck:e2e && pnpm test:e2e -- e2e/tests/ui/floating-panel-drag.spec.ts e2e/tests/ui/pick-panel-passthrough.spec.ts e2e/tests/ui/panel-keyboard.spec.ts e2e/tests/ui/panel-narrow.spec.ts` → Exit 0 (자동)
- **AC-8 (빌드·타입체크·린트·전체 embed 테스트·번들 크기 상한)**:
  - `@csspicker/embed`의 `typecheck`·`test`·`build` 및 워크스페이스 `lint`가 모두 Exit 0으로 통과하고, `dist/inspector.iife.js` 크기가 `SIZE_LIMIT_BYTES = 768 * 1024` 미만이다.
  - **확인방법**: `pnpm --filter @csspicker/embed typecheck && pnpm --filter @csspicker/embed test && pnpm --filter @csspicker/embed build && pnpm lint` → Exit 0 (자동)

## 9. 가정과 리스크
### 확정 결정 (`D-01`~`D-04`) 요약
- **D-01**: 플로팅 패널만 이동 가능, 우하단 `CSSPicker` FAB(`[data-cp-embed-fab]`, `right: 16px; bottom: 16px`) 고정 유지 (폐기 대안: 패널과 FAB 모두 드래그 이동).
- **D-02**: 패널 상단 헤더 전체(도킹·접기 등 버튼 제외) 드래그 + 시각적 그립 표시, `right`/`bottom` 도킹 시 비활성 (폐기 대안: 별도 손잡이 아이콘만 드래그 허용).
- **D-03**: `localStorage` 영속화(새로고침·접기/열기·도킹 전환 후 `floating` 복귀 시 유지) + 창 리사이즈 시 자동 보정 (폐기 대안: 현재 세션 동안만 임시 유지).
- **D-04**: 패널 전체를 화면 안쪽 여백 안에 클램핑 + 헤더 더블클릭 시 기본 우하단(`right: 16px; bottom: 64px`) 즉시 복귀 (폐기 대안: 헤더 일부만 화면에 남기고 바깥 밀어내기 허용).

### 가정 및 주요 리스크
1. **패널 높이 동적 변화**: 플로팅 패널은 `max-height: min(70vh, 640px)`로 콘텐츠(요소 선택·미리보기 펼침 등)에 따라 높이가 변한다. 드래그 시작·리사이즈·복원 시 `getBoundingClientRect()`로 최신 크기를 읽어 클램핑한다.
2. **Shadow DOM 내 Pointer Events 캡처**: 일부 테스트 환경(`happy-dom`)은 `setPointerCapture`를 부분 지원하거나 미지원하므로 기능 탐지 + `window` 리스너 폴백(E-10)으로 단위·브라우저 양쪽 동작을 보장한다.
3. **`InspectorPanel.tsx` 비대화 방지**: `InspectorPanel.tsx`가 이미 813줄이므로 순수 계산/저장 유틸(`floating-position.ts`)과 드래그 훅(`use-floating-drag.ts`)을 `packages/embed/embed/inspector-panel/`에 분리해 `InspectorPanel.tsx` 변경을 최소화한다.

### 인계 충실성 대조표 (11범주 × 기록·반영·판정)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `intent.md` `§배경 · 결정 · 참조` (`- 원 요구:`) | §1 | §1·§2 | 통과 |
| ② 문제·영향 | `intent.md` `§문제` | §1·§2 | §5 | 통과 |
| ③ 제안 결과 | `intent.md` `§제안 결과` | §4(FR-1~FR-8)·§8(AC-1~AC-8) | §3 | 통과 |
| ④ 영향 시스템·`경로:라인` | `intent.md` `§영향 사용자 및 시스템` + `§배경 · 결정 · 참조` (`- 참조:`) | §3 | §2 | 통과 |
| ⑤ 제약·금지·불변 계약 | `intent.md` `§제약` | §5(NFR-1~NFR-5)·§7(E-1~E-10) | §4·§5 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `intent.md` `§배경 · 결정 · 참조` (`D-01`~`D-04`) | §4·§9 | §2·§5 | 통과 |
| ⑦ 범위 밖·전제 | `intent.md` `§배경 · 결정 · 참조` (`- 범위 밖·전제:`) | §2(Out-of-scope)·§3·§4(FR-8) | §5 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `intent.md` `§배경 · 결정 · 참조` (`D-01`~`D-04` 폐기 대안) | §6·§9 | §5 | 통과 |
| ⑨ 환경·재현 | `intent.md` `§배경 · 결정 · 참조` (`- 환경·재현:`) | §1·§8(AC-7) | §2·§4 | 통과 |
| ⑩ 미확정·가정 | `intent.md` `§미해결 질문` (`- 없음`)·`§제약` | §9·§10(`- 없음`) | §5 | 통과 |
| ⑪ 다음 단계·인계 지시 | `intent.md` `§배경 · 결정 · 참조` (`- 인계 지시:`) | §1·§9(아래 모의 독해) | §3·§6 | 통과 |

- **`경로:라인` ±0행 재실존 확인**: 전 참조 파일·심볼 실존 확인 완료. `intent.md` 기재 라인 대비 3건의 미세 행 오차를 실제 디스크 기준 ±0행으로 교정해 `spec.md §3`에 반영함 — `packages/embed/lib/overlay/controller.ts:344-361` → `:352-369`, `packages/embed/lib/overlay/layer-menu.ts:73-76` → `:28, 76-79`, `packages/embed/scripts/build-embed.mjs:18` → `:19`.
- **원문 보존 검증**: 수치(`16px`·`64px`·`4`px·`8`px·`SIZE_LIMIT_BYTES = 768 * 1024`·`2147483647`), 셀렉터·속성(`[data-cp-embed-panel]`·`[data-cp-embed-fab]`·`[data-cp-embed-dock]`·`data-dock`·`#__csspicker_inspector_host__`·`data-cp-overlay=""`), 지시문(`@source not inline('fixed')`), 검증 파일(`pick-panel-passthrough.spec.ts:47-106`, `panel-keyboard.spec.ts`, `panel-narrow.spec.ts`) 전량 원문 보존 확인.
- **새 세션 모의 독해 판정**: 통과 — 이전 대화 맥락 없이 본 `spec.md`와 `plan.md`만으로 `floating-position.ts`·`use-floating-drag.ts`·`InspectorPanel.tsx`·`styles.css` 구현부터 단위/E2E/번들 검증까지 모호함 없이 실행 가능.

## 10. 미해결 질문 (Open questions)
- 없음
