---
id: INT-20261204-014557
title: CSSPicker Extension UI·편집 — 2D Pick·프리뷰 엔진·엣지케이스 UX·편집 Diff·3D 레이어 뷰
status: planned
priority: P2
created: 2026-12-04
updated: 2026-12-04
updated_at: 2026-12-04T18:56:04+09:00
---

# Intent: CSSPicker Extension UI·편집 — 2D Pick·프리뷰 엔진·엣지케이스 UX·편집 Diff·3D 레이어 뷰

## 문제 (Problem)
- 중첩 컴포넌트(`Page > Card > MuiPaper > CustomButton > MuiButtonBase > span`)에서 2D 클릭은 가장 안쪽 `span`만 찍혀 수정 대상 컴포넌트 층·라이브러리 내부 슬롯(`.MuiOutlinedInput-notchedOutline` 등)을 고르기 어렵다.
- 에이전트 반영·HMR 후에도 `<style id="__csspicker_preview__">` 임시 스타일이 남거나 `skipped` 항목 프리뷰가 해제되지 않아 실제 반영 결과를 눈으로 검증할 수 없다(A1 유령 프리뷰).
- `background: before → after`만 전달하면 `:hover`·`:focus`·`dark:`·`md:` 조건부 스타일 대신 기본 스타일을 덮어쓰고(A2), Portal(MUI Dialog·AntD Modal·shadcn Popover/Tooltip)은 DOM `parentElement` 트리가 `document.body` 끝단에서 단절되며(A3), computed 값(`rgb(59, 130, 246)`, `16px`)만 전달하면 디자인 토큰(`--primary`, `--radius`, `theme.spacing`, `--ant-*`)이 하드코딩으로 오염된다(A4).
- 한 화면 `4~6군데` 일괄 편집 흐름(원본 비교·개별 취소·전체 초기화)이 없고(A6), `.map()` 반복 리스트에서 3번째 행 버튼 1개 수정이 동일 `file:line:column`을 공유하는 20개 인스턴스 전체에 반영되며, computed 픽셀(`342.5px`)·미수정 속성까지 전송돼 반응형 레이아웃이 깨진다.
- 2D 클릭 + Breadcrumb 텍스트만으로는 5~10개 중첩 층을 추측해야 하고, 단순 3D 와이어프레임 나열은 실제 UI와 매칭이 어렵다.

## 제안 결과 (Proposed outcome)
- SidePanel(`React + Tailwind`)에서 2D Pick → 컴포넌트 Breadcrumb(`componentChain`) → 적용 범위 `scope`(`instance` / `component` / `slot`) 선택 → CSS 선언 편집 → 배치 편집(`draft` → `pending` 전송)이 동작한다.
- 단일 Unlayered `<style id="__csspicker_preview__">`를 `Map<changeId, { cssRule: string; enabled: boolean }>`로 관리·`textContent` 재직렬화하는 프리뷰 엔진이 `changeId`별 `set`/`toggle`/`delete`/`clear`를 제공하고, WS `change:applied`/`change:skipped` 수신 시 해당 규칙을 즉시 제거하며 `skipped`는 SidePanel 실패 사유 배지를 표시한다(A1).
- A2 상태·반응형·다크 컨텍스트(`viewportWidth`, `colorScheme`, `pseudoState`)와 `:hover` 강제 고정 토글, A3 Portal Fiber 연결, A4 디자인 토큰 힌트(`cssVariables`, `matchedToken`), A6 항목별 프리뷰 On/Off·개별 `Undo`(`claimed` 잠금)·전체 `Reset`·묶음 전송이 동작한다.
- 편집 패널이 변경 속성만 Diff(`changes`)로 전송하고 `px / rem / % / auto` 단위 선택기·Raw CSS(`rawCss`)·자연어 메모(`note`, 예: `"모바일에서만 세로 배치"`)를 제공하며, `instanceCount >= 2`면 `영향 인스턴스: N개` 경고 배지 + 큐 전송 전 1회 확인 체크를 요구한다.
- (후순위) `charpeni/react-anatomy` 스타일 3D Exploded Component Layer View가 SidePanel 상시 분할 뷰(+ 전체 Overlay 확대 토글)에서 Subtree Focus·래퍼 접기·컬러 코딩·카메라 프리셋으로 층/슬롯 선택과 2D 실시간 프리뷰를 연동한다.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: MUI·AntD·shadcn/ui 등 다층 중첩 React UI·`.map()` 반복 리스트·반응형/다크 모드 화면을 브라우저에서 시각 편집해 에이전트에 전달하려는 프론트엔드 개발자.
- 시스템: `packages/extension`(WXT) UI 계층 — `entrypoints/sidepanel/`(`index.html`, `main.tsx`, `App.tsx`: Pick·Breadcrumb·`scope`·편집 패널·배치 큐·배지·3D 뷰어), `entrypoints/content.ts`(프리뷰 엔진·Shadow DOM Overlay·2D 하이라이트), `entrypoints/main-world.content.ts`의 UI 전용 수집(Portal 체인·`:root` CSS 변수·`instanceCount`·3D 스냅샷), `components/`, `lib/`.
- 의존: 공유 계약·큐 상태 머신·WS 이벤트·통신 경로·Fiber 소스 위치·`styleContext`는 ① `INT-20261204-014556` 소유(참조만).

## 제약 (Constraints)
- 공유 스키마 필드(`scope`, `componentChain`, `slotSelector`, `viewportWidth`, `colorScheme`(`'light' | 'dark'`), `pseudoState`(`'default' | 'hover' | 'focus' | 'active'`), `cssVariables`, `matchedToken`, `instanceCount`, `changes`, `rawCss`, `note`, `Layer3D*`)는 ① 단일 스키마 버전을 참조만 하며 본 intent에서 재정의·버전 슬롯 신설을 금지한다.
- 프리뷰는 항상 `@layer` 밖 단일 Unlayered `<style id="__csspicker_preview__">` 1개만 사용한다(변경마다 다중 `<style>` 생성 금지).
- `claimed` 상태 항목은 Undo/Reset 대상에서 보호(잠금)하고 `draft` 항목만 정리한다.
- `changes`에는 실제 변경 속성만 포함(미수정 computed 값 `342.5px` 전송 금지), `instanceCount` 집계는 활성 React 루트 마운트 Fiber 트리 읽기 전용 순회로 렌더링 성능에 지장이 없어야 하며 `file:line:column` 미확정(`unresolved`) 시 추정하지 않고 `null`로 둔다.
- `:hover` 고정은 스타일시트 규칙 복제 주입(`stylesheet-clone`) 기본, `chrome-debugger` 옵션은 `wxt.config.ts` 필수 `permissions`의 `debugger`(① spec A-11 — `optional_permissions`·런타임 `chrome.permissions.request` 미사용)로 `chrome.debugger.attach`해 사용(거부·`chrome.debugger.attach` 실패·Playwright CDP 충돌 시 `stylesheet-clone` 폴백 + 비차단 경고 배지).
- `scope`별 수정 위치: `instance`=JSX 호출부, `component`=컴포넌트 정의 파일, `slot`=`slotSelector` 내부 대상(`INT-20261204-120552` D-10) — `scope` 선택 UI·안내는 이 의미를 따른다.
- `rawCss`는 JSX 전략(`mui-sx-or-slotprops`·`jsx-classname`)에서도 입력을 허용한다(소비자가 MUI `sx` camelCase·Tailwind arbitrary `[prop:val]`로 변환, 중첩 선택자·의사 클래스/요소·`@media`/`@keyframes` 등 변환 불가 구문만 `skipped` — `INT-20261204-120552` `#8`). 프리뷰 주입 시 기존 페이지 우선순위에 밀리지 않도록 선언 단위 `!important`를 적용한다(프리뷰 전용, 전송 데이터 미포함 — `INT-20261204-120552` spec §6.6).
- 3D 뷰는 실제 페이지 DOM에 `preserve-3d` 직접 적용 금지(독립 Extension 스테이지), 기본 Subtree Focus(10~40층), 전체 페이지 3D는 명시 토글 + `maxNodes = 250`·`maxDepth = 40` 절단(`truncated: true` 배너).
- 파일 인코딩 UTF-8 No BOM·순수 LF(CR 0건).

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: CSSPicker(React 16.8~19+ · MUI/AntD/shadcn/ui · Vite/Next dev용 Chrome Extension) 설계를 기존 7개 intent에서 3개(코어 / Extension UI·편집 / Fixture E2E·`z_skill_csspicker`)로 통합 재작성하고, `z_skill_domirror`를 `z_skill_csspicker`로 대체하며 domirror 실패 지점(E-3 `before.authored === null`, E-10 `node_modules` 보호 영역)을 보완한다. (출처: 대화 요청 — 사용자 지시, 이관 원본: 커밋 `4495a75` 스냅샷) (공통 — INT-20261204-014556)
- D-01: 공통 실행 순서(5단계 로드맵): 1단계 3개 intent 재구성 및 spec/plan 작성 → 2단계 코어 Vertical Slice(`pnpm` 모노레포 + `packages/shared` `zod` 계약 + Local Bridge 데몬 + MCP `stdio` 프록시 + macOS + Windows(네이티브·WSL) 경로 탐색 코어 + 미니 Fixture 2개 Vite React 19/Next 15 검증) → 3단계 Chrome Extension 2D Pick & `zAgentSet` E2E 완성(`mcp-servers.json` + `z_skill_csspicker`) → 4단계 3D 레이어 뷰 얹기(`captureVisibleTab` 베이스 스크린샷 + 래퍼 접기 + Spotlight 딤 + 전체 Overlay 확대) → 5단계 Fixture 4종 + macOS·Windows(네이티브/WSL) 실환경 E2E 크로스 검증 및 사용자 승인 후 `zAgentSet` `update.sh` 배포 — 근거: 코어 계약·브리지·경로 탐색·Fixture 검증을 선행하고 3D 뷰와 배포를 단계적으로 적층해 회귀 리스크 최소화 / 폐기 대안: 3D 뷰부터 우선 구현하거나 Fixture 없이 실앱에서만 수동 디버깅 (공통 — INT-20261204-014556)
- D-02: 분해 — 그룹 2/3: 2D Pick·Breadcrumb·`scope`·프리뷰 엔진·A1~A4·A6·편집 Diff/단위/Raw CSS/메모/`instanceCount`·3D 레이어 뷰 묶음, 근거: 사용자 지시(3개 구조) + ③ 영향 경계(`packages/extension` UI 계층 — SidePanel·프리뷰 엔진) ④ 의존(① 계약·WS 이벤트 위에 적층, A1·A6이 같은 프리뷰 Map 공유) / 폐기 대안: 기존 7개 분산 유지 또는 단일 intent
- D-03: 프리뷰 엔진은 단일 `<style id="__csspicker_preview__">` + `Map<changeId, { cssRule: string; enabled: boolean }>` 재직렬화로 `changeId`별 제거·On/Off·개별 Undo·전체 Reset을 원자 지원하고(A1·A6), WS 단절로 이벤트를 놓치면 재연결 후 `GET /changes/pending` 재동기화 결과로 종결 항목 유령 프리뷰를 자동 정리한다 — 근거: Unlayered 우선권 확보와 배치 편집 정합성 동시 달성 / 폐기 대안: 변경마다 다중 `<style>` 태그, 실패 후 프리뷰 잔존
- D-04: A2 — 편집 payload에 `viewportWidth`·`colorScheme(light|dark)`·`pseudoState(default|hover|focus|active)`를 포함해 Tailwind(`hover:`, `dark:`, `md:`)·MUI(`'&:hover'`)로 매핑하고, `:hover` 고정은 `stylesheet-clone` 기본 + 필요 시 `chrome.debugger` `CSS.forcePseudoState` 옵션(`C-8` 트레이드오프: JS `onMouseEnter` 호버는 `stylesheet-clone`으로 미재현 → SidePanel `"JS hover 미재현 시 debugger 옵션 사용"` 안내) — 근거: 2026-12-04 확정 답변(스타일시트 규칙 복제 주입 기본 + 필요 시 `chrome.debugger` 옵션) / 폐기 대안: `chrome.debugger` 단독 강제 — 변경(2026-12-04): `debugger`는 필수 `permissions`(① spec A-11, 구현 `packages/extension/wxt.config.ts:9-13`·`scripts/verify-manifest.mjs:18-30` 기충족)로 선언하며 선택 권한·런타임 권한 요청은 쓰지 않는다
- D-05: A3 — Portal은 DOM `parentElement`가 아닌 React Fiber `return`/`_debugOwner`로 원래 컴포넌트(`OrdersPage > DeleteModal`)에 연결하고, 중첩 Portal(Modal 안 Popover)은 끝까지 순회해 논리 체인을 보존하며 Portal 경계마다 고유 `portalGroupId` 부여(3D 최상위 독립 Z-그룹 순서 유지) — 근거: Portal 트리 단절·3D Z-좌표 꼬임 방지 / 폐기 대안: DOM 트리 기반 단순 순회
- D-06: A4 — `:root` CSS 변수 테이블과 `matchedRule`의 `var(--...)` 원문을 역추적해 `cssVariables`·`matchedToken` 힌트를 부착, `bg-primary` / `p-4` / `theme.spacing(2)` 등 기존 토큰 유지 수정을 유도(CORS 외부 스타일시트 `SecurityError`는 try/catch 후 `getComputedStyle(document.documentElement)` 폴백) — 근거: 하드코딩 수정으로 인한 디자인 시스템 오염 방지 / 폐기 대안: computed 값만 전달
- D-07: A6·멀티탭 UI — 항목별 프리뷰 On/Off(원본 비교)·개별 `Undo`(`claimed` 잠금)·전체 `Reset`·`Pending` 묶음 전송을 SidePanel과 프리뷰 Map에 통합하고, 같은 Origin 2개 탭(`tabId: 101`/`102`)은 `tabId` 기준으로 프리뷰·목록·WS 해제를 격리 — 근거: 한 화면 `4~6군데` 편집 후 일괄 전송 실무 흐름 / 폐기 대안: 항목 단건 즉시 전송
- D-08: 편집 패널은 변경 속성만 Diff(`changes`)로 전송하고 `px / rem / % / auto` 단위 선택기·자유 Raw CSS·자연어 메모를 기본 제공, `instanceCount`(동일 `file:line:column` 공유 마운트 인스턴스 수)는 `영향 인스턴스: N개` 경고 배지로 표시하며 `instanceCount >= 2`면 큐 전송 전 1회 확인 체크(2026-12-04 확정 답변) — 근거: computed 픽셀 일괄 전송 반응형 파괴 및 `.map()` 광역 수정 사고 예방 / 폐기 대안: 전체 computed 스타일 덤프·px 고정 슬라이더, 경고 배지만 표시 후 즉시 전송
- D-09: 3D 레이어 뷰는 4단계 후순위 별도 태스크로 분리 — 렌더 엔진은 독립 CSS 3D Scene(`perspective` + `preserve-3d` + `translateZ`), 컨테이너는 Chrome SidePanel 상시 분할 뷰 + 필요 시 전체 Overlay 확대 토글(`chrome.sidePanel` 부재 시 Shadow DOM 전체 Overlay 폴백, `z-index: 2147483647`, `Escape` 복귀)(2026-12-04 확정 답변) — 근거: 2D Pick·편집 완성 후 시각 층 선택을 적층해 회귀 리스크 최소화 / 폐기 대안: Three.js WebGL 캔버스, 페이지 위 Overlay 모달 단독
- D-10: 3D 흐름 — 2D 1클릭 → Fiber `return`/`_debugOwner` 기준 Subtree Focus 3D 전개(조상~자손 10~40층, + 전체 페이지 3D 토글), Portal은 최상위 독립 Z-그룹, `MAIN` world에서 Fiber + `getBoundingClientRect()`·`depth`·`isLibrary`(① `realpath` 판정 연계)·`slotSelector` 스냅샷 추출 후 독립 스테이지에 투영, 비-React 페이지는 크래시 없이 `"React 16.8+ 앱이 감지되지 않았습니다"` 안내, 0×0·`display: contents`·`React.Fragment` 노드는 자손 union bounding box 보정 또는 `componentChain`에만 보존 — 근거: MUI/AntD `overflow: hidden`·`transform`·`z-index` stacking context로 인한 3D 깨짐 차단 / 폐기 대안: 원본 페이지 DOM에 CSS 3D 변환 주입, 항상 전체 페이지 전수 렌더링
- D-11: 3D 가독성 — ① 베이스 레이어(`z = 0`) `chrome.tabs.captureVisibleTab()` 스크린샷 투영(캡처 직전 `<style id="__csspicker_preview__">`·Shadow DOM Overlay·2D 하이라이트 숨김 → `requestAnimationFrame` 1프레임 대기 → 캡처 → `finally` 복원, 실패 시 그리드 패턴 폴백 + 안내 배지) ② 동일 `rect(±2px)` 라이브러리 래퍼 `+N wrappers` 아코디언 접기(사용자 컴포넌트가 끼면 앞뒤 별도 `WrapperCluster`) ③ 사용자/라이브러리 컬러 코딩 + Spotlight 딤(`opacity` 감쇄) ④ 카메라 프리셋(`Isometric 45°`, `Top-Down 2D`, `Side Explode`)·Explode Gap·Depth Range 슬라이더 ⑤ 정면 지향 Billboard 라벨(역회전 `rotateZ(-rotateZ) rotateX(-rotateX)`)/리더선 콜아웃 ⑥ `rect` `±2px` 이상 변경 시 `snapshotDirty = true` + `"레이아웃 변경됨 [스냅샷 갱신]"`, 자동 재캡처 `500ms` 디바운스, 뷰포트 밖(`isOffscreen === true`) 노드는 와이어프레임 + `"뷰포트 밖"` 배지 — 근거: 와이어프레임 나열 시 실제 UI 대응 파악 불가·텍스트 겹침 해소 / 폐기 대안: 배경 없는 반투명 와이어프레임 박스 나열, 무보정 1회성 캡처
- D-12: 3D에서 층 또는 내부 슬롯(`.MuiOutlinedInput-notchedOutline` 등) 선택 후 편집하면 2D 원본 페이지 `<style id="__csspicker_preview__">`에 즉시 반영하고 Pending 큐에 `file:line:column` + `slotSelector`로 적재(사용자 코드 스냅 실패·실제 `node_modules`면 `warning(code: 'protected-area')`) — 근거: 3D 선택과 2D 편집 파이프라인 단일화 / 폐기 대안: 3D 전용 별도 편집 큐
- D-13: `scope`별 수정 위치는 `instance`=JSX 호출부, `component`=컴포넌트 정의 파일, `slot`=`slotSelector` 내부 대상으로 고정 — 근거: `INT-20261204-120552` 미해결 질문 `#4` 확정 답변·spec §6.5 / 폐기 대안: `instance`·`component` 모두 호출부 우선
- D-14: `rawCss` + JSX 전략은 MUI `sx` camelCase·Tailwind arbitrary(`[prop:val]`) 변환 허용 + 변환 불가 구문만 `skipped`, 프리뷰는 선언 단위 `!important` 주입 — 근거: `INT-20261204-120552` `#8` 확정 답변·spec §6.6 / 폐기 대안: JSX 전략 시 Raw CSS 입력 비활성화 + 배지 안내
- 참조: `packages/extension/wxt.config.ts:9-13` `permissions: ['sidePanel', 'activeTab', 'debugger', 'storage']`(필수, `optional_permissions` 없음), `packages/extension/scripts/verify-manifest.mjs:18-30` 검증
- 참조: `docs/intent/planned/INT-20261204-120552-spec-sync-security-hardening-and-sourcemap-spike/spec.md:122-133` `scope` 표·`rawCss`+JSX 변환·프리뷰 `!important` 확정
- 참조: `git show 4495a75:docs/intent/planned/INT-20261204-003704-runtime-edge-cases-and-bridge-security/intent.md` (및 `spec.md §4·§6.1·§7`) 이관 출처 — A1~A4·A6
- 참조: `git show 4495a75:docs/intent/planned/INT-20261204-011548-editor-panel-diff-units-and-instance-impact/intent.md` 이관 출처 — 변경 Diff·단위·Raw CSS·메모·`instanceCount`
- 참조: `git show 4495a75:docs/intent/planned/INT-20261204-002044-3d-component-layer-view/intent.md` (및 `spec.md §6.1·§7`) 이관 출처 — 3D 레이어 뷰
- 참조: `git show 4495a75:docs/intent/planned/INT-20261204-000207-csspicker-initial-architecture/spec.md` (`§4 FR-03·FR-05`) 이관 출처 — 프리뷰 엔진·SidePanel Breadcrumb·`scope`
- 참조: `https://github.com/charpeni/react-anatomy` 3D 컴포넌트 레이어 시각화·Subtree Focus 레퍼런스
- 범위 밖·전제: Figma 수준 자유 캔버스 드래그 리사이즈, CSS 애니메이션 키프레임 타임라인 에디터, PR/문서용 3D 다이어그램 자동 익스포트, 비-React 순수 HTML 3D 뷰어, Firefox 지원은 범위 밖. 공유 계약·데몬·보안·연결 복원력은 ①, Fixture E2E·스킬은 ③ 소관이며 Chrome MV3 + React 16.8~19+를 전제한다.
- 환경·재현: macOS(zsh), 작업 저장소 `/Users/dev-juhee/dev-Joy/CSSPicker`(스캐폴딩 진행 중 — 루트 `package.json`·`pnpm-workspace.yaml`·`.oxfmtrc.json`·`THIRD_PARTY_NOTICES.md`·`packages/{shared,daemon,mcp-server,extension}` 존재, `scripts/`·`examples/`·`e2e/` 미존재, 파일 존재만으로 ① T-08 완료 판정 아님), 연동 저장소 `/Users/dev-juhee/dev-Joy/zAgentSet`, `node v22.22.0`, `pnpm 10.26.1`, Chrome Extension Manifest V3(`WXT`, `world: 'MAIN'`), React 16.8~19+ · Vite/Next.js dev, 검증 대상 OS macOS·Windows(네이티브/WSL) (공통 — INT-20261204-014556)
- 인계 지시: `spec.md`·`plan.md`는 존재하나 이번 요구 변경(`updated_at` 갱신)으로 스테일이다. `INT-20261204-120552` T-03(① spec/plan 정합화) 후 T-04에서 `z_skill_intent_to_specplan` 재실행으로 본 intent spec/plan을 정합화하고, 구현은 Spec/Plan Gate 통과·① T-08 Extension 코어 계층 완료 뒤 사용자 명시 지시로 3단계 T-02부터 착수(3D는 T-08, 4단계).
- 관련 intent: INT-20261204-014556, INT-20261204-014558, INT-20261204-120552

## 미해결 질문 (Open questions)
- 없음

## 작업 (Tasks)
- [x] T-01 [P2] 1단계: `z_skill_intent_to_specplan`으로 `spec.md`·`plan.md` 산출(① spec 선행) (2026-12-04)
- [ ] T-02 [P2] 3단계: SidePanel 2D Pick·Shadow DOM 하이라이트·Breadcrumb(`componentChain`)·`scope`(`instance`/`component`/`slot`)·CSS 선언 편집 UI (depends: T-01; 선행: ① `INT-20261204-014556` T-08)
- [ ] T-03 [P2] 3단계: 프리뷰 엔진 `Map<changeId, { cssRule, enabled }>` + A1 유령 프리뷰 해제(`change:applied`/`change:skipped`·재동기화 정리·`skipped` 사유 배지) (depends: T-02)
- [ ] T-04 [P2] 3단계: A6 배치 편집(On/Off·개별 `Undo`·`claimed` 잠금·전체 `Reset`·묶음 전송) + `tabId` 격리 UI (depends: T-03)
- [ ] T-05 [P2] 3단계: 편집 패널 Diff(`changes`)·`px / rem / % / auto` 단위·Raw CSS·메모 + `instanceCount` 집계·`영향 인스턴스: N개` 배지·전송 전 확인 체크 (depends: T-02)
- [ ] T-06 [P2] 3단계: A2 `viewportWidth`/`colorScheme`/`pseudoState` 수집 + `:hover` 고정(`stylesheet-clone` 기본, `chrome-debugger` 옵션(필수 `debugger` 권한)·폴백) (depends: T-02)
- [ ] T-07 [P2] 3단계: A3 Portal Fiber 연결(`portalGroupId`) + A4 디자인 토큰 힌트(`cssVariables`, `matchedToken`) (depends: T-02)
- [ ] T-08 [P3] 4단계(후순위·별도): 3D 레이어 뷰 — CSS 3D Scene·Subtree Focus·`captureVisibleTab` 베이스·래퍼 접기·컬러 코딩/Spotlight·카메라 프리셋·Billboard·dirty 재캡처·Portal Z-그룹·SidePanel 분할 + Overlay 확대 (depends: T-03, T-07)
