# Spec: CSSPicker Extension UI·편집 — 2D Pick·프리뷰 엔진·엣지케이스 UX·편집 Diff·3D 레이어 뷰
- Intent: [INT-20261204-014557](intent.md) | Status: planned | 작성일: 2026-12-04
- Intent updated_at: 2026-12-04T01:50:58+09:00

## 1. 개요
- **원 요구·출처**: CSSPicker(React 16.8~19+ · MUI/AntD/shadcn/ui · Vite/Next dev용 Chrome Extension) 설계를 기존 7개 intent에서 3개(① 코어 / ② Extension UI·편집 / ③ Fixture E2E·`z_skill_csspicker`)로 통합 재작성하고, `z_skill_domirror`를 `z_skill_csspicker`로 대체하며 domirror 실패 지점(E-3 `before.authored === null`, E-10 `node_modules` 보호 영역)을 보완한다. 본 문서는 그중 ② Extension UI·편집을 명세한다. (출처: 대화 요청 — 사용자 지시, 이관 원본: 커밋 `4495a75` 스냅샷, [INT-20261204-014557](intent.md))
- **배경 및 문제**:
  - 중첩 컴포넌트(`Page > Card > MuiPaper > CustomButton > MuiButtonBase > span`)에서 2D 클릭은 가장 안쪽 `span`만 찍혀 수정 대상 층·라이브러리 내부 슬롯(`.MuiOutlinedInput-notchedOutline` 등) 선택이 어렵다.
  - A1: 에이전트 반영·HMR 후에도 `<style id="__csspicker_preview__">` 임시 스타일이 남거나 `skipped` 항목 프리뷰가 해제되지 않아 실제 반영 결과를 검증할 수 없다(유령 프리뷰).
  - A2: `background: before → after`만 전달하면 `:hover`·`:focus`·`dark:`·`md:` 조건부 스타일 대신 기본 스타일을 덮어쓴다. A3: Portal(MUI Dialog·AntD Modal·shadcn Popover/Tooltip)은 DOM `parentElement`가 `document.body` 끝단에서 단절된다. A4: computed 값(`rgb(59, 130, 246)`, `16px`)만 전달하면 디자인 토큰(`--primary`, `--radius`, `theme.spacing`, `--ant-*`)이 하드코딩으로 오염된다.
  - A6: 한 화면 `4~6군데` 일괄 편집 흐름(원본 비교·개별 취소·전체 초기화)이 없다. `.map()` 반복 리스트에서 3번째 행 버튼 1개 수정이 동일 `file:line:column`을 공유하는 20개 인스턴스 전체에 반영되고, computed 픽셀(`342.5px`)·미수정 속성까지 전송돼 반응형 레이아웃이 깨진다.
  - 2D 클릭 + Breadcrumb 텍스트만으로는 5~10개 중첩 층을 추측해야 하고, 단순 3D 와이어프레임 나열은 실제 UI와 매칭이 어렵다.
- **목표**: `packages/extension`(WXT) UI 계층에 SidePanel(`React + Tailwind`) 2D Pick → Breadcrumb(`componentChain`) → `scope` 선택 → CSS 선언 편집(Diff·단위·Raw CSS·메모) → 배치 편집(`draft` → `pending` 전송) 흐름, 단일 Unlayered 프리뷰 엔진, A1~A4·A6 UX, `instanceCount` 영향 경고, (후순위) 3D Exploded Component Layer View를 구축한다.
- **SSOT 경계 (필독)**: 공유 스키마·큐 상태 머신·통신 경로·WS 이벤트·Fiber 소스 위치·`styleContext` 기본 필드의 **유일한 SSOT는 ① [INT-20261204-014556 spec.md §6](../INT-20261204-014556-core-contract-bridge-daemon/spec.md)**이다. 본 §6은 ① 앵커를 **링크 참조만** 하며 스키마를 재정의하지 않는다. ②가 소유하는 것은 ① §6.8에 배정된 범위(프리뷰 엔진·UI·A1~A4·A6·`instanceCount`·3D 수집/렌더·② 메시지 타입)뿐이다.
- **인계 요약**: ① spec/plan이 선행 산출되어 있으며(계약 SSOT), 본 `spec.md`·`plan.md`로 ②의 Spec/Plan Gate를 개방한다. 구현은 사용자 명시 지시 후, ① T-08(Extension 코어 계층, ① plan Step 7) 완료 뒤 3단계 T-02(본 plan Step 1)부터 착수하며, 3D(T-08)는 4단계 후순위다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope (② 소유 — ① §6.8 배정 범위와 일치)
1. **SidePanel 화면 (T-02)**: `entrypoints/sidepanel/`(`index.html`, `main.tsx`, `App.tsx`) + `components/` — Pick 토글, Breadcrumb(`componentChain`), `scope`(`instance`/`component`/`slot`) 선택, CSS 선언 편집 패널, 배치 큐 목록, 상태·사유 배지, 재페어링 배너 렌더링(`pairing` 상태는 ① 제공).
2. **2D Pick·하이라이트 (T-02)**: `entrypoints/content.ts`에 마운트되는 Shadow DOM Overlay·2D 호버/선택 하이라이트·Pick 모드 입력 가로채기(Fiber 탐지 자체는 ① `PICK_REQUEST`/`PICK_RESULT`).
3. **프리뷰 엔진 + A1 (T-03)**: 단일 Unlayered `<style id="__csspicker_preview__">` + `Map<changeId, { cssRule: string; enabled: boolean }>` 재직렬화, `change:applied`/`change:skipped`·① `sync:resolved` 수신 시 정리, `skipped` 사유 배지.
4. **A6 배치 편집 + `tabId` 격리 UI (T-04)**: 항목별 프리뷰 On/Off·개별 `Undo`(`claimed` 잠금)·전체 `Reset`(`draft`만)·`Pending` 묶음 전송, 활성 탭 기준 필터.
5. **편집 Diff·단위·Raw CSS·메모 + `instanceCount` (T-05)**: 변경 속성만 `changes`, `px / rem / % / auto` 단위 선택기, `rawCss`, `note`, `instanceCount` 집계·`영향 인스턴스: N개` 배지·`instanceCount >= 2` 전송 전 1회 확인 체크.
6. **A2 (T-06)**: `viewportWidth`/`colorScheme`/`pseudoState` 수집, `:hover` 고정(`stylesheet-clone` 기본, `chrome-debugger` 옵션·폴백).
7. **A3·A4 (T-07)**: Portal 경계 식별·Breadcrumb Portal 표시·`portalGroupId` 산출 규칙, `:root` CSS 변수·`matchedToken` 역추적.
8. **3D 레이어 뷰 (T-08, P3 후순위·4단계)**: 3D 스냅샷 수집(`MAIN`), 독립 CSS 3D Scene 렌더, `captureVisibleTab` 베이스·캡처 시퀀스, 래퍼 접기·컬러 코딩/Spotlight·카메라 프리셋·Billboard·dirty 재캡처, SidePanel 분할 + Overlay 확대, 3D 선택 → 2D 프리뷰·큐 적재.
9. **② 메시지 타입**: `PREVIEW_*`, `SET_HOVER_PIN`, `EDIT_CONTEXT_*`, `CAPTURE_3D_SNAPSHOT` 등(§6.4, ① §6.4.2 네임스페이스 분리 규약 준수).

### Out-of-scope (범위 밖 · 전제)
- **① 소유(참조만, 재정의 금지)**: `packages/shared` 스키마·정규화·큐 상태 머신, 데몬·MCP, `wxt.config.ts` 권한 선언, MAIN↔ISOLATED nonce 브리지, `PICK_*`/`NONCE_HANDSHAKE`, Fiber 탐지·소스 위치·`componentChain`·`slotSelector`·`fingerprint`·`styleContext`(`detectedSystem`/`cssLayers`/`hasUnlayeredConflict`/`recommendedEdit`) 산출, WS 호스트·백오프·재동기화·페어링 저장, `background.ts` 단발 HTTP·`captureVisibleTab` 라우팅·`tab:removed` 발행.
- **③ 소유**: `examples/` 실앱 Fixture 4종, `Playwright --load-extension` E2E 하네스(`pnpm test:e2e`), macOS·Windows(네이티브/WSL) 실환경 크로스 검증, `z_skill_csspicker`·`mcp-servers.json`·배포.
- **제품 범위 밖**: Figma 수준 자유 캔버스 드래그 리사이즈, CSS 애니메이션 키프레임 타임라인 에디터, PR/문서용 3D 다이어그램 자동 익스포트, 비-React 순수 HTML 3D 뷰어, Firefox 지원, Three.js WebGL 렌더링.
- **전제**: Chrome MV3 + React 16.8~19+, 로컬 Vite/Next dev(Source Map 활성), ① T-08 Extension 코어 계층 완료.

## 3. 영향 시스템 · 모듈 · 데이터
### 3.1 저장소 현황 및 실존 참조 (`경로:라인` ±0 확인)
- **현황**: CSSPicker 소스 전무 — `packages/extension/entrypoints/sidepanel/{index.html,main.tsx,App.tsx}`, `entrypoints/content.ts`, `entrypoints/main-world.content.ts`, `components/`, `lib/` 모두 미존재(① T-08이 엔트리 골격을 생성한 뒤 ②가 모듈을 추가 — 신규).
- `AGENTS.md:9-12` — `pnpm lint`→`oxlint`, `pnpm typecheck`→`pnpm -r typecheck`, `pnpm test`→`pnpm -r test`, `pnpm build`→`pnpm -r build`. `AGENTS.md:26` — 신규 외부 오픈소스는 루트 `THIRD_PARTY_NOTICES.md` 고지.
- `.oxlintrc.json:3` `"plugins": ["react", "typescript", "oxc"]`; `.oxlintrc.json:5-6` `react/rules-of-hooks: error`, `react/only-export-components` warn(`allowConstantExport: true`) → SidePanel 컴포넌트 파일은 컴포넌트만 export(상수 허용), 훅 규칙 위반 0건.
- `tsconfig.base.json:3` `"target": "es2023"`, `:5` `"verbatimModuleSyntax": true`, `:7` `"strict": true`, `:10` `"erasableSyntaxOnly": true` → TS `enum`·`namespace` 금지, `@csspicker/shared` 타입은 `import type`.
- `.gitignore:16-17` `.wxt`, `.output`(WXT 생성물 비추적).
- ① 계약: [① spec §6](../INT-20261204-014556-core-contract-bridge-daemon/spec.md), ① plan Step 7(T-08 Extension 코어 계층).
- 이관 출처(섹션 앵커): `git show 4495a75:docs/intent/planned/INT-20261204-003704-runtime-edge-cases-and-bridge-security/spec.md` §2·§4(FR-01~FR-06)·§6.2·§7(E-01~E-07)·§8, `…/INT-20261204-002044-3d-component-layer-view/spec.md` §2·§4(FR-01~FR-06)·§5·§6.2·§7(E-01~E-11)·§8, `…/INT-20261204-011548-editor-panel-diff-units-and-instance-impact/intent.md`(spec 없음 — D-02·D-03·확정 답변), `…/INT-20261204-000207-csspicker-initial-architecture/spec.md:78`(FR-03 프리뷰 엔진)·`:86`(FR-05 Breadcrumb·`scope`).
- 외부 참고: `https://github.com/charpeni/react-anatomy` — 3D 컴포넌트 레이어 시각화·Subtree Focus 레퍼런스(외부 참고, 미검증).

### 3.2 신규 구축 대상 (`packages/extension`, ② 소유 모듈)
| 경로 | 주요 모듈(예정) | 담당 태스크 |
| :--- | :--- | :--- |
| `entrypoints/sidepanel/` | `index.html`, `main.tsx`, `App.tsx`(① 셸에 ② 화면 장착) | T-02 |
| `components/` | `PickToolbar`, `Breadcrumb`, `ScopeSelector`, `EditPanel`(`DeclarationRow`, `UnitSelect`, `RawCssInput`, `NoteInput`), `InstanceImpactBadge`, `BatchQueue`(`QueueItemRow`), `StatusBadge`, `PairingBanner`, `HoverPinToggle`, `layer-3d/`(`Scene3DStage`, `BillboardLabel`, `CameraControls`, `LayerInspectorPanel`) | T-02~T-08 |
| `lib/overlay/` | Shadow DOM Overlay 호스트·2D 하이라이트·Pick 입력 가로채기(content.ts 마운트) | T-02 |
| `lib/preview/` | `PreviewEngine`(`set`/`toggle`/`delete`/`clear`/`serialize`), 타깃 마킹(`data-cp-preview`) | T-03 |
| `lib/edit-store/` | SidePanel 편집 항목 상태(탭별), 상태 전이 반영(① `canTransition` 사용), WS·`sync:resolved` 리듀서 | T-03·T-04 |
| `lib/diff/` | 변경 속성 Diff 추출, 단위 파싱·변환, `rawCss` 검증 | T-05 |
| `lib/main-world/` | `MAIN` 수집기: `instanceCount`, authored `before`, A2 컨텍스트, A3 Portal 경계, A4 CSS 변수·`matchedToken`, 3D 스냅샷 | T-05~T-08 |
| `lib/hover-pin/` | `stylesheet-clone` 규칙 복제기(content), `chrome-debugger` 핸들러(background 등록) | T-06 |
| `lib/layer-3d/` | `snapshot.ts`, `wrapper-grouper.ts`, `scene-math.ts`(투영·Z밴드·역회전), `capture-sequence.ts` | T-08 |
| `lib/messages/` | ② 메시지 타입 `zod` 스키마(② 네임스페이스 한정, §6.4) | T-02~T-08 |

## 4. 기능 요구사항 (FR-n)
- **FR-01 (SidePanel 셸·레이아웃)**: `App.tsx`는 상단 연결 상태(① `pairing` 상태가 `'required'`이면 `PairingBanner` — 토큰 붙여넣기 입력 + `http://127.0.0.1:<port>/pair` 안내, 저장은 ① 모듈 호출), Pick 토글, Breadcrumb, `scope` 선택, 편집 패널, 배치 큐(활성 탭 필터 / 전체 탭 보기 전환)를 배치하고, T-08 완료 시 상시 분할 3D 영역을 표시한다. 활성 탭 변경은 `chrome.tabs.onActivated`로 추적한다.
- **FR-02 (2D Pick·Shadow DOM 하이라이트)**: Pick 모드 ON 시 `content.ts`의 `lib/overlay`가 캡처 단계 `pointermove`/`click` 리스너로 호버 요소를 Shadow DOM Overlay(`z-index: 2147483647`, `pointer-events: none`) 사각형·라벨로 표시하고, 클릭은 `preventDefault`+`stopPropagation`으로 페이지 동작을 차단한 뒤 ① `PICK_REQUEST`를 발행한다. `Escape`로 Pick 모드를 취소한다. Overlay 호스트·프리뷰 `<style>`은 Pick 대상에서 제외한다. ① `PICK_RESULT` 수신 후 ② `EDIT_CONTEXT_REQUEST`(§6.4)로 ② 수집 필드를 보강한다.
- **FR-03 (Breadcrumb·`scope`)**: Breadcrumb은 ① `reactTarget.componentChain`(leaf → user → ancestor)을 조상 → leaf 순으로 표시하고, `isUserCode`(사용자/라이브러리)를 색으로 구분하며 Portal 경계(FR-10)에 `Portal` 배지를 둔다. 항목 클릭 시 해당 층을 편집 대상으로 재선택(그 층의 `location`이 없으면 선택 불가 + 사유 툴팁). `scope` 기본값은 `'component'`(**[초안]**), `'slot'`은 `slotSelector`가 비어 있지 않을 때만 활성화한다.
- **FR-04 (편집 패널 Diff·단위·Raw CSS·메모)**: 편집 시작 시점의 값(authored `before` 또는 `null`, `beforeComputed`)을 기준선으로 고정하고, 사용자가 실제로 바꾼 속성만 `changes: CssDeclarationDiff[]`(① §6.1.4)에 넣는다(값을 원래대로 되돌리면 항목에서 제거, 미수정 computed 값 `342.5px` 전송 금지). 수치형 속성은 `px / rem / % / auto` 단위 선택기를 제공하고 결과를 `after`(단위 포함 문자열)·`unit`에 기록한다. 자유 Raw CSS 입력은 `rawCss`, 자연어 메모(예: `"모바일에서만 세로 배치"`)는 `note`로 전송한다. 전송 가능 조건은 ① §6.1.6 refine(`changes.length + (rawCss ? 1 : 0) ≥ 1`)을 UI에서 선검증한다.
- **FR-05 (`instanceCount` 집계·영향 경고)**: Pick 시 `MAIN` world가 활성 React 루트의 마운트된 Fiber 트리를 읽기 전용으로 1회 순회해 동일 소스 키(§6.5)를 공유하는 마운트 인스턴스 수를 집계한다. 소스 위치가 `unresolved`면 `instanceCount = null`(추정 금지). `instanceCount >= 2`면 편집 패널 상단에 `영향 인스턴스: N개` 경고 배지를 표시하고, 해당 항목은 큐 전송 전 1회 확인 체크(`영향 인스턴스 N개에 반영될 수 있음을 확인`)가 체크되어야 전송 가능하다.
- **FR-06 (프리뷰 엔진)**: `content.ts`의 `PreviewEngine`은 탭당 단일 Unlayered `<style id="__csspicker_preview__">` 1개만 `document.head` 마지막 자식으로 유지하고(`@layer` 밖), `Map<changeId, { cssRule: string; enabled: boolean }>`의 `enabled === true` 규칙만 삽입 순서대로 `textContent`에 재직렬화한다. API: `set(changeId, cssRule)`, `toggle(changeId, enabled)`, `delete(changeId)`, `clear()`. 규칙 생성 규약은 §6.3.
- **FR-07 (A1 유령 프리뷰 해제)**: WS `change:applied`(`ids`) 수신 시 해당 `changeId` 규칙을 즉시 `delete`, `change:skipped`(`items[].reason`) 수신 시 즉시 `delete` + SidePanel `skipped` 상태 표시 + 실패 사유 배지(`reason` 원문, 예: `위치 검증 실패`, `protected-area`). WS 단절로 이벤트를 놓친 경우 ① `sync:resolved { appliedIds, skipped, unknownIds }`로 동일 정리를 수행한다(`unknownIds` 처리 §7 E-04). 라우팅은 이벤트의 `tabId`(없으면 항목에 저장된 `tabId`) 탭에만 적용한다.
- **FR-08 (A6 배치 편집·`tabId` 격리)**: 항목은 `draft`로 누적되고(`4~6군데` 이상), 각 항목에 ① 프리뷰 On/Off(원본 비교 — `toggle`), ② 개별 `Undo`(`draft`: 로컬 삭제 + `delete` / `pending`: `DELETE /changes/:id` 성공 시 삭제 + `delete`, `409`면 `claimed`로 전환·잠금 / `claimed`: 버튼 disabled + `"에이전트 반영 중"`), ③ 전체 `Reset`(현재 탭 `draft`만 일괄 삭제·프리뷰 정리, `pending`/`claimed` 보호), ④ `[Pending 일괄 전송]`(현재 탭 `draft` 전부를 `POST /changes` `{ items }` 1회로 전송 — 각 `items[i].clientChangeId` = 해당 `draft`의 로컬 `changeId`, 응답 `changes[]`는 `clientChangeId`로만 짝지어 데몬 `id`로 재키잉하고 응답 순서에 의존하지 않음, ① §6.1.6·§6.4.4)을 제공한다. 프리뷰·목록·WS 해제는 `tabId`(예: `101`/`102`, 같은 Origin)로 격리하고, ① `tab:removed { tabId }` 수신 시 그 탭의 `draft`·프리뷰 상태·debugger 세션을 정리한다.
- **FR-09 (A2 컨텍스트·`:hover` 고정)**: `EDIT_CONTEXT_RESULT`에 `viewportWidth`(`window.innerWidth` 정수 px), `colorScheme`(`html.dark` / `[data-theme="dark"]` / `color-scheme` / `matchMedia('(prefers-color-scheme: dark)')` 순 판정 → `'light' | 'dark'`)를 담고, `pseudoState`(`'default' | 'hover' | 'focus' | 'active'`)는 편집 패널 선택값으로 정해 `styleContext`의 해당 선택 필드(① §6.1.3)에 기록한다. `:hover` 고정 토글은 기본 `stylesheet-clone`(대상에 `data-cp-force-hover="true"` 부여 + 접근 가능한 `document.styleSheets`의 `:hover` 선택자 규칙을 `[data-cp-force-hover="true"]`로 치환 복제해 프리뷰 `<style>`의 별도 예약 키 `__hover-pin__`으로 주입)이며, 사용자가 고급 옵션을 명시 활성화한 경우에만 `chrome.permissions.request({ permissions: ['debugger'] })` 승인 후 `background.ts`가 `chrome.debugger.attach` → `CSS.forcePseudoState({ nodeId, forcedPseudoClasses: ['hover'] })`를 호출한다. 사용 모드는 `hoverPinMode`에 기록한다. 거부·`attach` 실패·Playwright CDP 충돌 시 `stylesheet-clone` 폴백 + 비차단 경고 배지. SidePanel에 `"JS hover 미재현 시 debugger 옵션 사용"` 안내(`C-8`)를 표시한다.
- **FR-10 (A3 Portal 연결)**: `MAIN` 수집기는 ① `componentChain`이 Fiber `return`/`_debugOwner` 기준으로 Portal을 건너 원래 컴포넌트(`OrdersPage > DeleteModal`)에 연결되어 있음을 전제로, 체인 경로상의 `HostPortal`(`fiber.tag === 4`) 경계를 탐지해 Breadcrumb Portal 배지 위치(`portalBoundaryIndexes`, UI 로컬)와 3D `portalGroupId`를 산출한다. 중첩 Portal(Modal 안 Popover)은 끝까지 순회해 경계마다 고유 `portalGroupId`를 부여한다. ① 체인이 Portal에서 끊기면 ②가 체인을 재구성하지 않고 결함으로 ①에 회귀한다(§9.2 B-05).
- **FR-11 (A4 디자인 토큰 힌트)**: `MAIN` 수집기는 `:root`(및 `html.dark`, `[data-theme="dark"]` 다크 루트, 대상 조상)에 선언된 `--*` 변수를 최대 64개(① §6.1.3 `max(64)`) 수집해 `styleContext.cssVariables`에 넣고, 대상에 매칭되는 규칙 선언 원문이 `var(--token)`이면 해당 `CssDeclarationDiff.matchedToken`(예: `"var(--primary)"`)·`resolvedTokenValue`를 부착한다. 편집 `after`가 기존 토큰 값과 일치하면 편집 패널에 토큰 사용 힌트(`bg-primary` / `p-4` / `theme.spacing(2)` 유지 권장)를 표시한다. CORS 외부 스타일시트 `SecurityError`는 try/catch 후 `getComputedStyle(document.documentElement)` 폴백, 자기 `<style id="__csspicker_preview__">`·Overlay는 제외한다.
- **FR-12 (3D 스냅샷 수집 — T-08)**: 2D 1클릭(또는 Breadcrumb 선택) 후 `CAPTURE_3D_SNAPSHOT`으로 `MAIN`이 Fiber `return`/`_debugOwner` 기준 Subtree Focus(조상~자손 10~40층) `Layer3DSnapshot`(① §6.1.7)을 생성한다. 각 노드는 `getBoundingClientRect()`·`depth`·`isLibrary`(1차 휴리스틱 `isLibrarySource: 'heuristic'`, ① 데몬 `realpath` 보정 반영 시 `'realpath-verified'`)·`slotSelector`·`portalGroupId`를 가진다. 전체 페이지 3D는 명시 토글로만 수행하고 `maxNodes = 250`·`maxDepth = 40`에서 절단(`truncated: true` + `"일부 노드 생략됨 — Subtree Focus 사용 권장"` 배너). 실제 페이지 DOM에는 `preserve-3d`·`perspective`·`transform`을 주입하지 않는다.
- **FR-13 (3D 렌더·가독성 — T-08)**: 독립 CSS 3D Scene(`perspective` + `transform-style: preserve-3d` + `translateZ(depth * explodeGap)`)에 ① 베이스 레이어(`z = 0`) 스크린샷 투영 ② 동일 `rect(±2px)` 연속 라이브러리 래퍼 `+N wrappers` 아코디언 접기(사용자 컴포넌트가 끼면 앞뒤 별도 `WrapperCluster`) + 래퍼 필터 토글 ③ 사용자/라이브러리/슬롯/Portal 컬러 코딩 + Spotlight 딤(비관련 층 `opacity` 0.15~0.25) ④ 카메라 프리셋(`Isometric 45°`, `Top-Down 2D`, `Side Explode`)·드래그 회전/휠 줌/Shift+드래그 팬·`Explode Gap`(`0px`~`60px`)·`Depth Range` 슬라이더 ⑤ 정면 지향 Billboard 라벨(역회전 `rotateZ(-rotateZ) rotateX(-rotateX)`, `file:line:column` 표기)/리더선 콜아웃을 적용한다. Portal 그룹은 일반 최대 깊이 위 별도 Z-오프셋 밴드에 배치한다.
- **FR-14 (3D 컨테이너·캡처·dirty — T-08)**: 기본 컨테이너는 SidePanel 상시 분할 뷰, `[전체 화면 Overlay로 확대]` 토글 시 `content.ts`가 Shadow DOM 전체 Overlay(`z-index: 2147483647`, `Escape`/닫기로 복귀)를 마운트하고 `Layer3DViewState`(① §6.1.7)·스냅샷·편집 초안을 유실 없이 동기화한다. `chrome.sidePanel` 부재 시 Overlay로 폴백한다. 캡처 시퀀스: `PREPARE_CAPTURE_HIDE`(프리뷰 `<style>`·Overlay·2D 하이라이트 숨김) → `requestAnimationFrame` 1프레임 대기 → ① `background.ts` `captureVisibleTab` 라우팅 → `finally`에서 `RESTORE_AFTER_CAPTURE`. 실패 시 그리드 패턴 폴백 + 안내 배지. 편집·스크롤·리사이즈로 `rect`가 `±2px` 이상 변하면 `snapshotDirty = true` + `"레이아웃 변경됨 [스냅샷 갱신]"`, `autoRecaptureOnEdit`이면 `500ms` 디바운스 재캡처. `isOffscreen === true` 노드는 와이어프레임 + `"뷰포트 밖"` 배지.
- **FR-15 (3D 선택 → 2D 프리뷰·큐 — T-08)**: 3D에서 층 또는 펼쳐진 내부 슬롯(`.MuiOutlinedInput-notchedOutline` 등)을 선택하면 2D 하이라이트를 동기 표시(`HIGHLIGHT_2D_NODE`)하고, 편집은 2D와 동일한 편집 패널·`PreviewEngine`·큐(FR-04~FR-08)를 사용해 `file:line:column` + `slotSelector`로 적재한다(별도 3D 큐 금지). 사용자 코드 스냅 실패·실제 `node_modules`인 경우 데몬이 부착하는 `warning(code: 'protected-area')`(① §6.1.8)를 항목 배지로 표시한다.
- **FR-16 (② 메시지 타입)**: ② 메시지는 §6.4 표의 `type`만 사용하고 `lib/messages/`에 `zod` 스키마로 정의한다. MAIN↔ISOLATED 구간은 ① `BridgeEnvelopeSchema`(① §6.4.2) envelope에 실어 보내며 nonce·`event.source`·`event.origin` 검증은 ① 브리지를 그대로 사용한다. MAIN world의 데몬 직접 `fetch`/`WebSocket`은 금지(① §6.4.1).

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 (프리뷰 성능)**: `Map` 재직렬화는 20개 이하 항목 기준 `5ms` 이내. 편집 입력은 프리뷰에 즉시 반영하고 데몬 Source Map 역매핑(①) 완료를 기다리지 않는다.
- **NFR-02 (`instanceCount`·수집 성능)**: Fiber 순회는 Pick 1회당 1번, 읽기 전용(Fiber·DOM 속성 쓰기 0건), 렌더 사이클에 개입하지 않는다. **[초안]** 순회 상한 `20000` Fiber(초과 시 집계 중단 + 집계값 유지 + UI `N개 이상` 표기).
- **NFR-03 (3D 성능)**: 카메라·슬라이더 조작은 `transform`/`opacity`만 갱신(`will-change: transform`)해 Subtree Focus에서 60fps 체감 반응성 유지, 전체 페이지 모드는 `maxNodes = 250` 상한.
- **NFR-04 (DOM 비침습·자기 요소 격리)**: 페이지에 대한 ② 쓰기는 단일 프리뷰 `<style>`, Shadow DOM Overlay 호스트 1개, `data-cp-*` 속성(`data-cp-preview`, `data-cp-force-hover`)으로 한정한다. 스타일시트 순회·`:root` 스캔·Pick 대상에서 자기 요소를 제외한다. 프리뷰·Overlay 해제 시 `data-cp-*` 속성을 제거한다.
- **NFR-05 (보안)**: ② 코드는 토큰을 로그·콘솔·화면(입력 필드 외)에 노출하지 않는다. `chrome.debugger`는 명시 옵트인 시에만 요청하고 토글 해제·탭 닫힘·네비게이션·Extension 언로드에서 예외 없이 `detach`한다. `captureVisibleTab` 데이터 URL은 메모리 내 3D 베이스 렌더링에만 사용하고 디스크·외부 네트워크로 전송하지 않는다. `rawCss`는 선언 블록 외 구문(`}`·`{`·`@`·`<`)을 거부한다(§7 E-08).
- **NFR-06 (계약 비재정의)**: `packages/extension`에서 ① 공유 스키마(`PendingChangeSchema`, `StyleContextSchema`, `CssDeclarationDiffSchema`, `Layer3D*Schema` 등)와 동명 스키마·타입을 재선언하지 않고 `@csspicker/shared`에서 `import type`/스키마만 가져온다(정적 검사 §4 plan).
- **NFR-07 (런타임·도구 호환)**: macOS(zsh), `node v22.22.0`, `pnpm 10.26.1`, `tsconfig.base.json`(`target: es2023`, `strict`/`erasableSyntaxOnly`/`verbatimModuleSyntax`), `oxlint`(`react`/`typescript`/`oxc`), `vitest` 기준 `pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build` Exit 0. DOM 단위 테스트 환경(`jsdom` 또는 `happy-dom`)은 ① T-08 도입분 재사용 우선, 신규 도입 시 `THIRD_PARTY_NOTICES.md` 고지(`AGENTS.md:26`).
- **NFR-08 (인코딩)**: 모든 텍스트 파일 UTF-8 No BOM·순수 LF(CR 0건)·파일 끝 개행·2-space.

## 6. 인터페이스 · 데이터 스키마
> **SSOT 참조 선언**: 공유 스키마의 유일한 명세는 ① [INT-20261204-014556 spec.md §6](../INT-20261204-014556-core-contract-bridge-daemon/spec.md)이다. 본 절은 ① 앵커를 **링크 참조만** 하고, ②가 소유하는 UI 로컬 상태·프리뷰 엔진·② 메시지·UX 규칙만 정의한다. ② 로컬 타입은 `packages/extension` 내부 전용이며 데몬·MCP·③으로 전달되지 않는다. 표기: **[확정]** = intent·이관 원본 확정, **[초안]** = 구현 기본값(변경 시 본 §6 선갱신).

### 6.1 ① 참조 앵커 (② 소비 목록) — [확정]
| ① 앵커 | 소비 대상 | ② 사용처 |
| :--- | :--- | :--- |
| ① §6.1.1 `ChangeStatusSchema`·`ChangeScopeSchema`·`SourceLocation` | `draft`/`pending`/`claimed`/`applied`/`skipped`, `instance`/`component`/`slot`, `file:line:column` | FR-03·FR-08, 배지·라벨 |
| ① §6.1.2 `ReactTarget`·`ComponentNode` | `componentChain`, `slotSelector`, `scope`, `location` | FR-02·FR-03·FR-15 |
| ① §6.1.3 `StyleContext` | `viewportWidth`, `colorScheme`, `pseudoState`, `hoverPinMode`, `cssVariables`(② 수집 필드), `recommendedEdit`(표시) | FR-09·FR-11 |
| ① §6.1.4 `CssDeclarationDiff`·`CssValueUnitSchema` | `property`/`before`/`beforeComputed`/`after`/`unit`/`matchedToken`/`resolvedTokenValue` | FR-04·FR-11 |
| ① §6.1.6 `PendingChange`·`PendingChangeDraftInputSchema`·refine | `changes`(A-01 단일 필드), `rawCss`, `note`, `instanceCount`, `tabId`/`origin`/`pageUrl`, `warnings`, `skipReason` | FR-04·FR-05·FR-08 |
| ① §6.1.7 `Layer3D*`·`WrapperCluster`·`CameraPreset` | 3D 스냅샷·뷰 상태 | FR-12~FR-14 |
| ① §6.1.8 경고 레지스트리 | `protected-area`, `sourcemap-unresolved`, `react-fiber-not-found` 등 | 항목 배지 |
| ① §6.3 큐 상태 머신·`canTransition` | 전이 허용 판정, `claimed` `DELETE` `409` | FR-08 |
| ① §6.4.2 `BridgeEnvelopeSchema` | ② MAIN↔ISOLATED 메시지 envelope | FR-16 |
| ① §6.4.4 `POST /changes`·`DELETE /changes/:id` | 묶음 전송·Undo | FR-08 |
| ① §6.4.5 WS `change:claimed`/`change:applied`/`change:skipped`/`change:released`/`change:pending` | 상태 반영 | FR-07·FR-08 |
| ① §6.4.6 재동기화 `sync:resolved`·`pairing` 상태 | 유령 프리뷰 정리·재페어링 배너 | FR-01·FR-07 |
| ① §6.7 Extension 코어 구조 | 엔트리 파일·`optional_permissions: ['debugger']`·`tab:removed`·`captureVisibleTab` 라우팅 | FR-01·FR-09·FR-14 |

### 6.2 SidePanel 로컬 상태 모델 (`lib/edit-store/`) — [초안]
```typescript
import type { PendingChange } from '@csspicker/shared';
// 아래는 ② 로컬 UI 상태 (공유 계약 아님, 데몬 전송 불가)
type ChangeStatus = PendingChange['status'];
type DraftInput = Omit<PendingChange, 'id' | 'createdAt' | 'status' | 'skipReason' | 'verification'>; // ① §6.1.6 PendingChangeDraftInputSchema와 동형 — 실제 코드는 z.infer<typeof PendingChangeDraftInputSchema> 사용

interface EditItem {
  changeId: string;            // 프리뷰 Map 키. draft는 로컬 UUID(= 전송 시 clientChangeId), 전송 성공 시 응답을 clientChangeId로 짝지어 데몬 id로 재키잉(§9.2 B-01)
  serverId?: string;           // POST /changes 응답 id
  tabId: number;
  status: ChangeStatus;        // 전이는 ① canTransition으로만 반영
  input: DraftInput;           // 전송 페이로드 원본
  previewEnabled: boolean;     // A6 On/Off
  instanceConfirmed: boolean;  // instanceCount >= 2 확인 체크
  instanceCountTruncated?: boolean; // NFR-02 상한 초과 표시용
  skipReason?: string;         // change:skipped reason
  warnings?: PendingChange['warnings'];
  unknownAfterSync?: boolean;  // sync:resolved unknownIds (§7 E-04)
}
```
### 6.3 프리뷰 엔진 규칙 생성 — [확정: 단일 Unlayered `<style>` + `Map` / 초안: 셀렉터·우선순위]
- 타깃 마킹: `scope`별 대상 DOM 집합에 `data-cp-preview~="<changeId>"` 토큰을 부여한다 — `instance`: Pick한 요소 1개, `component`: 동일 소스 키 인스턴스(FR-05 순회 결과)의 호스트 루트 요소 전부, `slot`: 그 집합 내부 `slotSelector` 매칭 요소.
- `cssRule` = `[data-cp-preview~="<changeId>"]<pseudo> { <prop>: <after> !important; …; <rawCss 선언> }` — `<pseudo>`는 `pseudoState`가 `hover`/`focus`/`active`이면 `:hover, [data-cp-preview~="<changeId>"][data-cp-force-hover="true"]` 형태(hover만 고정 선택자 병기)로 생성. `!important`는 Emotion·cssinjs 등 런타임 삽입 스타일 대비 프리뷰 가시성 보장 목적(프리뷰 전용, 전송 데이터에는 미포함).
- 조건부 컨텍스트(`viewportWidth`·`colorScheme`)는 프리뷰에서 현재 상태에 무조건 적용하며, `md:`/`dark:` 등 조건 매핑은 소비자(③ `z_skill_csspicker`)가 `styleContext`로 수행한다.
- 예약 키 `__hover-pin__`: `stylesheet-clone` 복제 규칙 전용(A6 On/Off·Reset 대상 아님, 토글 해제 시 `delete`).
- `<style>` 노드가 페이지 스크립트로 제거·이동되면 `MutationObserver`로 재삽입하고 `Map`에서 재직렬화한다.

### 6.4 ② 메시지 타입 (`lib/messages/`) — [확정: 네임스페이스 / 초안: 페이로드 구조]
| 구간 | `type` | 페이로드 요약 |
| :--- | :--- | :--- |
| SidePanel → SW → ISOLATED | `OVERLAY_PICK_MODE` | `{ tabId, enabled: boolean }` |
| ISOLATED → MAIN (envelope) / MAIN → ISOLATED | `EDIT_CONTEXT_REQUEST` / `EDIT_CONTEXT_RESULT` | 요청 `{ pickId }` / 결과 `{ pickId, viewportWidth, colorScheme, cssVariables, instanceCount: number \| null, instanceCountTruncated, authored: Array<{ property, before: string \| null, matchedToken?, resolvedTokenValue? }>, portalBoundaryIndexes: number[], targetKeySet: string[] }` |
| SidePanel → SW → ISOLATED | `PREVIEW_SET` | `{ tabId, changeId, cssRule, targets: { scope, slotSelector? } }` |
| SidePanel → SW → ISOLATED | `PREVIEW_TOGGLE_ITEM` | `{ tabId, changeId, enabled }` |
| SidePanel → SW → ISOLATED | `PREVIEW_REMOVE_ITEM` / `PREVIEW_RESET_TAB` | `{ tabId, changeId }` / `{ tabId, changeIds: string[] }`(draft만) |
| SidePanel → SW → ISOLATED | `PREVIEW_REKEY` | `{ tabId, fromId, toId }` — `fromId` = 로컬 `changeId`(= `clientChangeId`), `toId` = 응답에서 같은 `clientChangeId`를 가진 항목의 데몬 `id`(B-01, 순서 비의존) |
| SidePanel → SW → ISOLATED/debugger | `SET_HOVER_PIN` | `{ tabId, enabled, mode: 'stylesheet-clone' \| 'chrome-debugger' }` → 결과 `{ appliedMode, fallbackReason? }` |
| SidePanel → SW → ISOLATED → MAIN | `CAPTURE_3D_SNAPSHOT` | `{ mode: 'subtree-focus' \| 'full-page', targetPoint?: { x, y }, maxDepth?, maxNodes? }` |
| MAIN → ISOLATED → SW → SidePanel | `SNAPSHOT_3D_RESULT` | `{ snapshot: Layer3DSnapshot }`(SW가 `baseScreenshotDataUrl` 주입) |
| SW → ISOLATED | `PREPARE_CAPTURE_HIDE` / `RESTORE_AFTER_CAPTURE` | `{ tabId }` |
| SidePanel → SW → ISOLATED | `HIGHLIGHT_2D_NODE` | `{ tabId, nodeId: string \| null, rect?: LayerRect }` |
| ISOLATED → SW → SidePanel | `SNAPSHOT_DIRTY` | `{ tabId, reason: 'css-edit-rect-changed' \| 'scroll' \| 'resize' }` |
| SidePanel → SW → ISOLATED | `TOGGLE_OVERLAY_MODE` | `{ tabId, open, syncedState: Layer3DViewState, snapshot: Layer3DSnapshot, editDraft?: DraftInput }` |
- 모든 수신 측은 `zod` parse 실패 메시지를 폐기한다. 이관 원본 `APPLY_PREVIEW_CSS`의 `declarations`는 ① A-01에 따라 `changes` 기반 `PREVIEW_SET`으로 대체한다.

### 6.5 `instanceCount` 소스 키 — [초안]
- React 16~18: `fiber._debugSource`의 `fileName:lineNumber:columnNumber`. React 19+: `fiber._debugStack` 최상위 사용자 프레임의 원시 번들 좌표(`url:line:column`, 역매핑 전). 같은 JSX 호출 지점은 같은 원시 키를 가지므로 데몬 역매핑 없이 집계한다.
- 집계 단위: Pick 대상이 스냅된 사용자 컴포넌트(① `reactTarget.location`)와 동일 키를 가진 **마운트된 컴포넌트 Fiber 수**(`current` 트리, `HostRoot`부터 순회, 다중 루트 합산). 키 미산출(`unresolved`)이면 `null`.

### 6.6 UX 규칙 표 — [확정: 잠금·보호 규칙 / 초안: 라벨]
| 상태 | 프리뷰 On/Off | Undo | Reset 대상 | 전송 | 배지 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `draft` | 가능 | 로컬 삭제 | 예 | 일괄 전송 대상(`instanceCount >= 2`면 확인 체크 필수) | `영향 인스턴스: N개`(N ≥ 2) |
| `pending` | 가능 | `DELETE /changes/:id`(`409` → `claimed` 잠금) | 아니오 | — | `대기` |
| `claimed` | 가능 | disabled `"에이전트 반영 중"` | 아니오(보호) | — | `반영 중` |
| `applied` | 해제됨(규칙 삭제) | — | — | — | `반영 완료` |
| `skipped` | 해제됨(규칙 삭제) | 목록에서 닫기 | — | — | 실패 사유(`reason` 원문) |

### 6.7 3D 렌더 파라미터 — [확정: 프리셋 3종·범위 / 초안: 각도·색]
- 카메라: `isometric-45` = `rotateX(55deg) rotateZ(-45deg)`, `top-down-2d` = `rotateX(0deg) rotateZ(0deg)`, `side-explode` = `rotateX(75deg) rotateZ(-15deg)`.
- `explodeGap` `0`~`60`(px), `depthRange` `[minDepth, maxDepth]`, Spotlight 딤 `opacity` `0.15~0.25`, Portal 밴드 Z-오프셋 = `(maxBaseDepth + 2 + portalIndex) * explodeGap`.
- 색: 사용자 컴포넌트 시안/블루 실선, 라이브러리 슬레이트/퍼플 반투명·점선, 슬롯 앰버, Portal 마젠타/인디고 테두리 + `Portal` 배지.

## 7. 예외 · 엣지 케이스
- **E-01 (WS 단절 중 `applied`/`skipped` 누락)**: ① §6.4.6 재연결 후 `sync:resolved`로 종결 항목 프리뷰 삭제·상태 반영(재기동 `401`이면 재페어링 배너 후 재동기화).
- **E-02 (CORS 스타일시트)**: `:hover` 복제·`:root` 스캔·authored `before` 추출 시 `SecurityError` try/catch 격리, `getComputedStyle(document.documentElement)` 폴백. 접근 불가 시트의 `:hover` 규칙은 복제 불가 → 안내 배지.
- **E-03 (JS hover 미재현 — `C-8`)**: `onMouseEnter`/`onPointerEnter` 기반 스타일은 `stylesheet-clone`으로 재현되지 않음 → `"JS hover 미재현 시 debugger 옵션 사용"` 안내.
- **E-04 (`sync:resolved` `unknownIds` — 데몬 재기동 큐 소실 또는 종결 보존 1시간 초과)**: 반영 여부를 알 수 없으므로 프리뷰를 비활성(`enabled = false`, 유령 프리뷰 방지)하고 `unknownAfterSync` 배지 + `[재전송]`(새 `draft`로 복제) / `[삭제]` 선택지를 제공한다(자동 재전송 금지 — 중복 반영 방지).
- **E-05 (`chrome.debugger` 거부·`attach` 실패·CDP 충돌)**: 예외를 삼키고 `stylesheet-clone` 폴백 + 비차단 경고 배지, `hoverPinMode: 'stylesheet-clone'` 기록.
- **E-06 (중첩 Portal·다중 Dialog)**: 경계마다 고유 `portalGroupId`, Breadcrumb에 경계별 `Portal` 배지, 3D Z-밴드 순서 유지.
- **E-07 (같은 Origin 2개 탭 `tabId: 101`/`102`)**: 프리뷰·목록·WS 해제·hover pin을 `tabId` 단위로 격리, `tab:removed` 시 해당 탭 `draft`·debugger 세션 정리(`pending`/`claimed`는 데몬 큐에 유지, 목록의 `전체 탭 보기`에서 확인 가능).
- **E-08 (`rawCss` 검증)**: 선언 블록만 허용(`prop: value;` 반복). `{`·`}`·`@`·`<` 포함 또는 분리된 요소 `style.cssText` 대입 후 파싱 결과 선언 0건이면 인라인 오류 + 전송 불가. 프리뷰 규칙 탈출(규칙 주입) 차단.
- **E-09 (메모만 입력)**: `changes` 0건·`rawCss` 없음·`note`만 있으면 ① refine 위반 → 전송 버튼 비활성 + `"속성 변경 또는 Raw CSS가 1개 이상 필요"` 안내.
- **E-10 (`claimed` 항목 Undo/Reset)**: 잠금 유지, Reset은 `draft`만 정리. `pending` Undo 중 `claimed` 전이 경합 → `DELETE` `409` 수신 시 `claimed`로 표시·잠금.
- **E-11 (`change:released`)**: `claimed → pending` 복귀 시 Undo 잠금 해제.
- **E-12 (단위 전환)**: `px`↔`rem`은 `getComputedStyle(document.documentElement).fontSize` 기준 환산, `%` 전환은 자동 환산 없이 숫자 입력 대기, `auto` 선택 시 `after = 'auto'`·`unit: 'auto'`. 원래 값으로 되돌리면 Diff에서 제거(FR-04).
- **E-13 (`instanceCount` 미확정·상한)**: 소스 키 미산출 → `null`(배지 미표시, 확인 체크 불요). 순회 상한 초과 → 집계값 + `N개 이상` 표기, `>= 2`면 확인 체크 필수.
- **E-14 (프리뷰 `<style>` 제거·HMR)**: `MutationObserver`로 재삽입. HMR로 DOM이 교체되어 `data-cp-preview` 마킹이 사라지면 다음 `PREVIEW_SET`/재Pick 시 재마킹(타깃 미발견 항목은 `타깃 분리됨` 배지).
- **E-15 (Fiber 미탐지·비-React)**: ① `react-fiber-not-found` 경고 시 Pick 결과 편집 불가 안내, 3D 뷰는 `"React 16.8+ 앱이 감지되지 않았습니다"` 표시(크래시 금지).
- **E-16 (`captureVisibleTab` 실패 — `chrome://`·비활성 탭·쿼터 `MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND`)**: `baseScreenshotDataUrl = undefined`, 그리드 폴백 + 안내 배지, `finally` 복원 보장.
- **E-17 (0×0·`display: contents`·`React.Fragment`)**: 자손 union bounding box 보정, `rect` 없는 Provider/Context는 3D 스택 제외하고 `componentChain`에만 보존.
- **E-18 (래퍼 클러스터 혼합)**: 동일 `rect(±2px)`라도 사용자 컴포넌트가 끼면 앞뒤 라이브러리 층만 별도 `WrapperCluster`로 분할(사용자 층은 접지 않음).
- **E-19 (Billboard 극각도)**: 역회전 적용, 좁은 간격 라벨은 리더선으로 좌/우 외곽 슬롯 분산.
- **E-20 (`chrome.sidePanel` 부재·Overlay 충돌)**: Overlay 자동 폴백, `z-index: 2147483647`, `Escape` 복귀.
- **E-21 (전송 실패 — `401`/`400`/네트워크)**: 항목은 `draft` 유지·프리뷰 유지, `401`은 재페어링 배너, `400`은 `issues` 요약 표시.

## 8. 수용 기준 (AC-n)
- **AC-01 (SidePanel·Pick·Breadcrumb·`scope` — T-02)**: 컴포넌트 테스트로 Pick 토글 → 합성 `PICK_RESULT` 수신 시 Breadcrumb이 `Page > Card > MuiPaper > CustomButton > MuiButtonBase > span` 체인을 조상 → leaf 순·사용자/라이브러리 구분으로 렌더하고, 층 클릭 재선택, `slotSelector` 빈 값이면 `slot` 비활성, `pairing: 'required'` 시 재페어링 배너 표시를 검증. Overlay 단위 테스트로 캡처 단계 클릭 차단·`Escape` 취소·자기 요소 Pick 제외 검증.
- **AC-02 (프리뷰 엔진 — T-03)**: `set`/`toggle`/`delete`/`clear` 후 문서 내 `#__csspicker_preview__`가 항상 1개·`@layer` 밖이고 `enabled` 규칙만 직렬화됨, 20개 항목 재직렬화 `5ms` 이내(벤치 테스트), `<style>` 제거 시 재삽입, `scope` 3종 타깃 마킹 검증.
- **AC-03 (A1 — T-03)**: 합성 WS `change:applied` → 규칙 삭제, `change:skipped` → 규칙 삭제 + `reason` 배지, `sync:resolved`(`appliedIds`/`skipped`/`unknownIds`) → 동일 정리 + `unknownIds` 프리뷰 비활성·`[재전송]`/`[삭제]` 표시, 타 `tabId` 무영향을 단위·통합 테스트로 입증.
- **AC-04 (A6·탭 격리 — T-04)**: `draft` 6건 누적 → 항목 On/Off(원본 비교) → 개별 Undo(`draft` 로컬 / `pending` `DELETE` / `409` → 잠금) → `claimed` Undo disabled → Reset 시 `draft`만 삭제 → `[Pending 일괄 전송]` 1회 `POST /changes` `{ items }`(각 `clientChangeId` 포함, 모의 응답 순서를 섞어도 `clientChangeId`로 정확히 재키잉), 동일 Origin `tabId: 101`/`102` 상호 간섭 0건, `tab:removed` 정리를 테스트로 입증.
- **AC-05 (Diff·단위·Raw CSS·메모·`instanceCount` — T-05)**: 미수정 속성·`342.5px` computed 값이 `changes`에 0건, 원복 시 Diff 제거, 단위 4종·`px`↔`rem` 환산, `rawCss` 허용/거부(E-08), 메모 단독 전송 차단(E-09), `.map()` 20행 합성 Fiber에서 `instanceCount = 20`·배지 `영향 인스턴스: 20개`·확인 체크 전 전송 불가, `unresolved` → `null`, 순회 중 Fiber/DOM 쓰기 0건을 검증.
- **AC-06 (A2 — T-06)**: `viewportWidth`·`colorScheme`(판정 순서 4단)·`pseudoState` 기록, `stylesheet-clone` 복제 규칙 주입·해제, `chrome-debugger` 모드 `chrome.permissions.request` → `attach` → `CSS.forcePseudoState` → 해제·탭 닫힘 시 `detach`, 거부/`attach` 실패 시 폴백·경고 배지(E-05)를 `chrome` API 모의 테스트로 통과.
- **AC-07 (A3·A4 — T-07)**: Portal 모의 Fiber(`document.body` 끝단 MUI Dialog, Modal 안 Popover)에서 `OrdersPage > DeleteModal` 체인 표시·`portalBoundaryIndexes`·경계별 고유 `portalGroupId` 산출, shadcn(`--primary`, `--radius`)·AntD(`--ant-*`) 모의 스타일시트에서 `cssVariables`(≤ 64)·`matchedToken`·`resolvedTokenValue` 추출, CORS `SecurityError`·자기 `<style>` 격리를 검증.
- **AC-08 (3D 수집·렌더 — T-08)**: 합성 Fiber에서 원본 DOM 스타일 변경 0건, Subtree Focus 10~40층, 전체 페이지 `maxNodes = 250`·`maxDepth = 40` 절단·`truncated`, `WrapperCluster` 병합·혼합 분할(E-18), `translateZ(depth * explodeGap)`·Portal Z-밴드·프리셋 3종·`Depth Range`·Spotlight `opacity`·Billboard 역회전·`file:line:column` 라벨 단위 테스트 통과.
- **AC-09 (3D 캡처·컨테이너·연동 — T-08)**: 숨김 → `rAF` 1프레임 → 캡처 → `finally` 복원 순서, 캡처 실패 그리드 폴백, `rect ±2px` 변화 시 `snapshotDirty` + `500ms` 디바운스 재캡처, 오프스크린 와이어프레임, SidePanel ↔ Overlay `Layer3DViewState`·편집 초안 동기화, 3D 슬롯 선택 편집이 2D `PreviewEngine`·동일 큐에 `file:line:column` + `slotSelector`로 적재됨을 테스트로 입증.
- **AC-10 (정적·빌드·브라우저·인코딩)**: 루트 `pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build` Exit 0, ① 공유 스키마 동명 재선언 0건(NFR-06), F-E 브라우저 검증(`ego-browser` → `Aside MCP` → `Playwright`)으로 빌드 Extension 로드·Pick·프리뷰 반영·콘솔 에러 0건 확인(③ Fixture 또는 가용 React dev 페이지, 불가 시 미수행 사유 보고), 변경 텍스트 파일 BOM 0건·CR 0건.

## 9. 가정과 리스크
### 9.1 핵심 결정 요약 (intent `D-01`~`D-12` — 원문은 intent.md)
- **D-01** 5단계 로드맵: ②는 3단계(2D Pick·편집) + 4단계(3D) 담당 — 폐기: 3D 우선·Fixture 없는 실앱 디버깅.
- **D-02** 그룹 2/3(Extension UI 계층) 묶음 — 폐기: 7개 분산 유지·단일 intent.
- **D-03** 단일 `<style id="__csspicker_preview__">` + `Map<changeId, { cssRule: string; enabled: boolean }>` 재직렬화, 재연결 `GET /changes/pending` 재동기화로 유령 프리뷰 정리 — 폐기: 변경마다 다중 `<style>`·실패 후 프리뷰 잔존.
- **D-04** A2 `viewportWidth`·`colorScheme(light|dark)`·`pseudoState(default|hover|focus|active)`, `:hover`는 `stylesheet-clone` 기본 + `chrome.debugger` `CSS.forcePseudoState` 옵션(`C-8`) — 폐기: `chrome.debugger` 단독 강제.
- **D-05** A3 Fiber `return`/`_debugOwner` 연결, 중첩 Portal 끝까지 순회, 경계별 `portalGroupId` — 폐기: DOM 트리 단순 순회.
- **D-06** A4 `:root` 변수 + `var(--...)` 역추적, CORS 폴백 `getComputedStyle(document.documentElement)` — 폐기: computed 값만 전달.
- **D-07** A6 On/Off·`Undo`(`claimed` 잠금)·`Reset`·묶음 전송 + `tabId` 격리 — 폐기: 항목 단건 즉시 전송.
- **D-08** 변경 속성만 Diff, `px / rem / % / auto`, Raw CSS, 메모, `instanceCount >= 2` 전송 전 1회 확인 체크 — 폐기: computed 덤프·px 고정 슬라이더·배지만 표시 후 즉시 전송.
- **D-09** 3D는 4단계 후순위 별도 태스크, 독립 CSS 3D Scene, SidePanel 분할 + Overlay 확대(`chrome.sidePanel` 부재 시 Overlay 폴백) — 폐기: Three.js WebGL·Overlay 모달 단독.
- **D-10** 3D 흐름: 2D 1클릭 → Subtree Focus 10~40층, Portal 독립 Z-그룹, 비-React 안내, 0×0·`display: contents`·`React.Fragment` 보정 — 폐기: 원본 DOM 3D 변환·항상 전체 페이지.
- **D-11** 3D 가독성 6항(베이스 스크린샷·래퍼 접기·컬러/Spotlight·카메라/슬라이더·Billboard·dirty 재캡처 `500ms`) — 폐기: 배경 없는 와이어프레임·무보정 1회 캡처.
- **D-12** 3D 선택 편집 = 2D 프리뷰·Pending 큐 단일 파이프라인(`file:line:column` + `slotSelector`, `protected-area`) — 폐기: 3D 전용 별도 편집 큐.

### 9.2 가정 (① §9.2 A-01~A-05 전제 + ② 신규 결정)
- **① 전제**: A-01 `PendingChange.changes` 단일 필드(구 `declarations` 폐기) · A-02 메모리 큐·종결 1시간 보존·claim 타임아웃 `600000`ms · A-03 데몬 자동 skip 없음(`ambiguous`/`protected-area`도 `pending` 적재 + `warnings` → ②는 배지 표시만, `skipped`는 에이전트 판정으로만 수신) · A-04 TTY 1회 토큰 안내(②는 토큰 미표시) · A-05 Extension ID 허용 방식(② 무관).
- **B-01 (draft ID 재키잉) — ① §6.4.4에서 확정**: 데몬이 `id`를 부여하므로(① §6.1.6 입력/저장 구분) `draft`는 로컬 UUID를 `changeId`로 쓰고 전송 시 이를 `items[i].clientChangeId`로 싣는다. `POST /changes` 응답 `changes[]`는 각 항목의 에코된 `clientChangeId`로만 요청 항목과 짝지어 `PREVIEW_REKEY`로 재키잉한다(응답 순서 비보장 — 인덱스 대응 금지). 근거: [① spec §6.1.6·§6.4.4](../INT-20261204-014556-core-contract-bridge-daemon/spec.md), ① §9.2 A-06(2026-12-04 사용자 승인).
- **B-02 (authored `before` 수집 주체) — ① §6.8에서 확정**: `CssDeclarationDiff.before`(authored 원문 또는 `null`)는 ②의 `MAIN` 수집기(`EDIT_CONTEXT_RESULT.authored`)가 산출한다(A4 매칭 규칙 스캔과 동일 경로). 근거: [① spec §6.8·§6.1.4](../INT-20261204-014556-core-contract-bridge-daemon/spec.md), ① §9.2 A-07(2026-12-04 사용자 승인).
- **B-03 (`scope` 기본값)**: `'component'` — 소스 편집은 같은 JSX 위치의 전 인스턴스에 영향을 주므로 기본값을 실제 영향과 일치시킨다(`instance` 선택 시에도 `instanceCount` 경고 유지).
- **B-04 (`unknownIds` 처리)**: 프리뷰 비활성 + 사용자 선택(E-04), 자동 재전송 금지.
- **B-05 (A3 책임 분리)**: Portal을 건너는 `componentChain` 생성은 ① FR-04, 경계 탐지·표시·`portalGroupId`는 ②. ① 체인 결함은 ②에서 보정하지 않고 ① 회귀.
- **B-06 (`:hover` 고정 주입 위치)**: `stylesheet-clone` 규칙은 프리뷰 `<style>` 예약 키 `__hover-pin__`에 넣어 "단일 `<style>`" 제약을 유지한다.

### 9.3 리스크
1. 프리뷰 `!important`·속성 셀렉터 우선순위가 인라인 `style`/`!important` 런타임 스타일에 밀릴 수 있음 → 미반영 감지 시 `프리뷰 미반영(인라인 우선)` 배지(전송 데이터에는 무영향).
2. `instanceCount` React 19 원시 키는 번들러 청크 분할 시 동일 컴포넌트가 다른 URL로 로드될 수 있음 → 키는 Pick 대상과 같은 청크 기준, 오차는 과소 집계 방향으로만 발생(경고 누락 리스크 수용, ③ Fixture로 검증).
3. `chrome.debugger` 경고 배너·Playwright CDP 충돌(`C-8`) → 기본 `stylesheet-clone`, 옵트인·자동 폴백·`detach` 보장.
4. ① §6 [초안] 세부(`sync:resolved` 형태, `pairing` 상태 이름 — B-01 짝짓기는 ① §6.4.4 `clientChangeId`로 확정됨) 변경 시 ② 드리프트 → ① §6 선갱신 후 ② spec 스테일 게이트로 재동기화.
5. 3D CSS `preserve-3d` 서브픽셀 흐림·`captureVisibleTab` 호출 빈도 제한 → Billboard 분리·`500ms` 디바운스·수동 `[스냅샷 갱신]`.
6. F-E 실브라우저 검증이 ③ Fixture 산출 시점에 의존 → 미가용 시 단위·컴포넌트 테스트 + 가용 React dev 페이지 스모크로 대체, 사유 보고.

### 9.4 환경
- macOS(zsh), 작업 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`(루트 설정 파일·`docs/intent/`만 존재), 연동 저장소 `/Users/dev-juhee/dev-Joy/zAgentSet`, `node v22.22.0`, `pnpm 10.26.1`, Chrome Extension Manifest V3(`WXT`, `world: 'MAIN'`), React 16.8~19+ · Vite/Next.js dev, 검증 대상 OS macOS·Windows(네이티브/WSL).

### 9.5 인계 충실성 대조표 (맥락 인벤토리 11범주)
| 범주 | `intent.md` 기록 위치 | `spec.md` 반영 | `plan.md` 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `## 배경 · 결정 · 참조` `- 원 요구:` | §1 원 요구·출처 | §2 Step 1~8 | 통과 |
| ② 문제·영향 | `## 문제` | §1 배경 및 문제, §2 범위 | §5 리스크·파급 | 통과 |
| ③ 제안 결과 | `## 제안 결과` | §4 FR-01~FR-16, §8 AC-01~AC-10 | §3 태스크 매핑 | 통과 |
| ④ 영향 시스템·`경로:라인` | `## 영향 사용자 및 시스템` + `- 참조:` | §3.1(±0 확인 `경로:라인`, 이관 출처), §3.2 | §2 Step별 대상 | 통과 |
| ⑤ 제약·금지·불변 계약 | `## 제약` | §5 NFR-01~NFR-08, §6.3·§6.6, §7 | §5 리스크·파급 | 통과 |
| ⑥ 결정 `D-n`·근거·폐기 대안 | `- D-01:`~`- D-12:` | §9.1 | §5 리스크·파급 | 통과 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` | §2 Out-of-scope | §5 리스크·파급 | 통과 |
| ⑧ 용어·표기·선호·기각 접근 | `D-n` 폐기 대안, `## 제약` 필드명 | §6.1(① 앵커 표기), §6.4(메시지 명명), §7 | §5 리스크·파급 | 통과 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-07, §9.4 | §2 공통 전제, §4 검증 계획 | 통과 |
| ⑩ 미확정·가정 | `## 미해결 질문`(`- 없음`), `## 제약` | §9.2 ① A-01~A-05 전제 + B-01~B-06(B-01·B-02는 ① §6.4.4·§6.8 확정 반영), §10 | §5 리스크·파급 | 통과 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1 인계 요약, §9.5 모의 독해 | §3 태스크 매핑(① 선행), §6 실행 흐름 | 통과 |

- **원문 보존 확인**: 수치(`4~6군데`, `342.5px`, `rgb(59, 130, 246)`, `16px`, `maxNodes = 250`, `maxDepth = 40`, `10~40층`, `±2px`, `500ms`, `z = 0`, `z-index: 2147483647`, `5ms`, `0px`~`60px`, `max(64)`, `tabId: 101`/`102`), 명령(`pnpm lint`/`pnpm typecheck`/`pnpm test`/`pnpm build`), `경로:라인`(`AGENTS.md:9-12`·`:26`, `.oxlintrc.json:3`·`:5-6`, `.gitignore:16-17`, `tsconfig.base.json:3`·`:5`·`:7`·`:10` — ±0 재확인), 버전(`node v22.22.0`, `pnpm 10.26.1`, React 16.8~19+, `es2023`), 이관 앵커(`000207/spec.md:78`·`:86`) 원문 유지.
- **모의 독해 판정**: 통과 — 새 세션이 본 `spec.md`(§6.1 ① 앵커 표·§6.2~§6.7 ② 소유 규약·§8 AC)와 `plan.md`(Step 1~8·① 선행 의존·검증·롤백)만 읽고, ① T-08 완료 확인 후 T-02부터 SidePanel·프리뷰 엔진·A1~A4·A6·Diff/`instanceCount`·3D를 ① 계약 재정의 없이 구현·검증할 수 있다. ①과의 긴장 지점이던 §9.2 B-01(`clientChangeId` 짝짓기)·B-02(`before` 수집 주체)는 ① §6.4.4·§6.8에서 확정되었다.

## 10. 미해결 질문 (Open questions)
- 없음
