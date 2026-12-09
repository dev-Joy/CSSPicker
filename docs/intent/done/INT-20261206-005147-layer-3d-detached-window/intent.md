---
id: INT-20261206-005147
title: 3D 레이어 뷰 별도 데스크탑 창 모드
status: done
priority: P3
created: 2026-12-06
updated: 2026-12-09
updated_at: 2026-12-06T19:48:28+09:00
---

# Intent: 3D 레이어 뷰 별도 데스크탑 창 모드

## 문제 (Problem)
- 3D 뷰가 좁은 SidePanel 분할 뷰 또는 페이지 위 Overlay로만 열려 데스크탑 큰 화면에서 독립적으로 볼 수 없다.
- 영향: 다층 React UI를 시각 편집하는 프론트엔드 개발자(데스크탑 큰 화면·다중 모니터 사용자).

## 제안 결과 (Proposed outcome)
- 툴바/SidePanel 버튼으로 3D 레이어 뷰를 별도 창(react-anatomy 툴바 inspector 창과 유사)으로 열어 크기 조절·다른 모니터 배치가 가능하고, 대상 탭의 선택·프리뷰와 동기화된다.
- AC 성격(검증은 INT-20261204-014558 fixture로 수행): 3D 창을 연 뒤에도 원본 탭에서 캡처·Pick·2D 프리뷰가 정상 동작, 대상 탭 닫힘 시 창 안내 표시, 같은 탭으로 재실행 시 창 1개 유지.

## 영향 사용자 및 시스템 (Affected users and systems)
- 사용자: 다층 React UI를 시각 편집하는 프론트엔드 개발자.
- `packages/extension`: 신규 창 entrypoint, `wxt.config.ts:11` 권한, `view-state.ts` containerMode('sidepanel' 외 모드 추가), `overlay-sync.ts` 동기화 서명, background 메시지 라우터(`lib/background/message-router.ts`).

## 제약 (Constraints)
- 기존 SidePanel·Overlay 모드 유지.
- 권한 최소화.
- 창과 대상 tabId 격리(D-07 tabId 격리 계약 준수).
- 인코딩 UTF-8 No BOM·LF.
- 대상 탭 고정: 현재 Pick 가드·캡처는 활성 탭 기준(커밋 `90663a3`, `captureVisibleTab(WINDOW_ID_CURRENT)` entrypoints/background.ts:28-30) → popup 창이 열리면 현재 창/활성 탭이 3D 창 자신이 되므로, 창 생성 시 대상 `tabId`·`windowId`를 고정 전달하고 사용자가 대상 탭을 다른 브라우저 창으로 드래그 이동(`tabs.onAttached`/`tabs.onDetached`)할 때 고정 `windowId`가 스테일해져 타 창 오캡처·캡처 실패가 나지 않도록 `tabs.onAttached` 이벤트로 `windowId`를 동적 갱신한다. 캡처는 최신 대상 `windowId`로 호출하되 **`captureVisibleTab(targetWindowId)` 호출 전 대상 `tabId`가 해당 창의 현재 활성 탭인지 확인**(타 탭 오캡처 방지), Pick 가드도 고정 tabId 기준으로 판정.
- 창 수명주기: 대상 탭 닫힘·네비게이션(origin 변경) 시 창에 안내 후 스냅샷 무효화(`tabs` 권한 없이 비로컬 origin 이동 시 `tabs.onUpdated` `changeInfo.url` 미노출 가능 → URL 부재·권한 이탈 감지 시 스냅샷 무효화 및 재연결 안내), 대상 탭당 창 1개(중복 열기 시 기존 창 포커스), 창 위치·크기는 `storage`에 기억(기존 권한 wxt.config.ts:11 `storage` 사용, 신규 권한 최소화)하되 **저장된 창 위치(`left`/`top`) 복원 시 외장 모니터 분리 등으로 화면 밖 좌표가 되지 않도록 경계 클램핑/유효성 검사** 적용.
- `activeTab` 권한 소멸: `activeTab` 권한은 대상 탭 네비게이션 시 소멸하므로 이후 `captureVisibleTab` 실패 경로(창 안내·폴백)를 정의한다(D-05).
- 메모리 전용·메시지 검증: 복제 DOM·스크린샷은 메모리 전용(`storage` 저장 금지, `storage`는 창 위치·크기만), 탭·창 종료 시 폐기, 데몬·MCP 큐 페이로드에서 제외, 창 발신 메시지의 `sender.id`·대상 `tabId` 검증(2026-12-06 사용자 지시(보안·최적화 보강)).
- 스냅샷 구독·전송 최적화: SidePanel·Overlay·별도 창 중 표시 중인 뷰만 스냅샷을 구독하고(2026-12-06 사용자 지시(보안·최적화 보강)), `INT-20261206-005146`과 정합해 Background SW 중계(`MAIN → ISOLATED → Background → UI`) 대신 별도 창에서 `chrome.tabs.sendMessage` 또는 `chrome.tabs.connect` Port로 콘텐츠 스크립트와 직접 통신하는 경로를 spec에서 우선 검토한다.

## 배경 · 결정 · 참조 (Context handoff)
- 원 요구: "데스크탑에서 3d참고 이미지처럼 보이고 싶은데 어떻게 해야 그렇게 할 수 있지? react-anatomy 깃허브주소도 가르쳐줬었잖아." (출처: 대화 요청, 2026-12-06) + 인터뷰 답변: '데스크탑' = "별도 데스크탑 앱/창", 참고 이미지 = "react-anatomy README 이미지", 차이점 = "직관적으로 보이지가 않고 실제 컴포넌트 3d가 아님". (공통 — INT-20261206-005146)
- D-01: 분해 — 그룹 2/2: SidePanel/Overlay 외 독립 창 컨테이너 분리, 근거: ① 독립 결과(실제 컴포넌트 층 렌더 vs 독립 창 컨테이너) ③ 영향 경계(A: components/layer-3d·lib/layer-3d·main-world 스냅샷 / B: 창 entrypoint·wxt.config.ts 권한·컨테이너 모드) ② 단독 완료 가능 / 폐기 대안: 단일 intent 묶음
- D-02: 참고 레퍼런스는 https://github.com/charpeni/react-anatomy (MIT, 최신 커밋 6738e2c 2026-11-25, 데모 GIF https://raw.githubusercontent.com/charpeni/react-anatomy/main/packages/extension/assets/extension.gif)이며 기존 done intent INT-20261204-014557의 CSS 3D 독립 스테이지·Subtree Focus·maxNodes 250·maxDepth 40 계약 위에 개선으로 적층 — 근거: 사용자 지정 참고 이미지 / 폐기 대안: Three.js WebGL 재작성 (공통 — INT-20261206-005146)
- D-03: 기본안은 Chrome 확장 `chrome.windows.create({type:'popup'})` 확장 페이지 창 — 근거: 기존 Extension 스테이지·메시지 경로 재사용, react-anatomy 선례 / 폐기 대안: Electron·Tauri 네이티브 앱(배포·보안 부담) (2026-12-06 사용자 확정)
- D-04: 우선순위 P3 하향 — 근거: 큰 화면은 편의 기능, 선택 정확도와 직접 무관(2026-12-06 사용자 지시) / 폐기 대안: P2 유지
- D-05: `activeTab` 권한 소멸 후 `captureVisibleTab` 실패 경로(창 안내·폴백)를 창 수명주기 제약에 포함 — 근거: 2026-12-06 planned 교차 검토 반영(사용자 승인), `activeTab`은 대상 탭 네비게이션 시 소멸 / 폐기 대안: `tabs` 권한 추가로 상시 캡처
- 참조: 별도 창 코드 없음(windows.create·electron·tauri 0건)
- 참조: `wxt.config.ts:11` `permissions: ['sidePanel', 'activeTab', 'debugger', 'storage']`, `tabs`·`windows` 권한 없음
- 참조: `view-state.ts:9-18` DEFAULT_3D_VIEW_STATE explodeGap 24, containerMode 'sidepanel'
- 참조: `lib/overlay/overlay-stage.ts:67` createOverlayStage Shadow DOM vanilla 박스 렌더, `:339-340` `position: fixed`+`inset: 0`; `App.tsx:1009` handleOpenOverlay, `App.tsx:1034` TOGGLE_OVERLAY_MODE; `lib/messages/install-content.ts:633-660`
- 참조: `packages/extension/entrypoints/background.ts:28-30` `browser.tabs.captureVisibleTab(..., {format:'png'})` 캡처 1곳, 중계 `lib/background/message-router.ts:144`
- 참조: react-anatomy 형태 — DevTools 패널 "Anatomy" + 툴바 버튼으로 별도 inspector 창; 트리 접근은 React DevTools hook 또는 DOM/Fiber 연관(`inspectedWindow.eval` 또는 main world `chrome.scripting`), 권한 `activeTab`·`scripting`만
- 범위 밖·전제: intent A(INT-20261206-005146, 실제 컴포넌트 층)와 독립 배포 가능.
- 환경·재현: macOS(zsh), 저장소 /Users/dev-juhee/dev-Joy/CSSPicker, Chrome MV3(WXT), 3D 뷰 위치 packages/extension/components/layer-3d/Scene3DStage.tsx·entrypoints/sidepanel/App.tsx:1210, react-anatomy 요구 환경 Chrome/Firefox 140+·React DOM 18.2~19.3 (공통 — INT-20261206-005146)
- 인계 지시: 미해결 질문 확정 완료(Chrome 확장 popup 창, D-03) — `z_skill_intent_to_specplan`으로 spec.md·plan.md 산출 후 구현, Tier 산정은 `zAgent-code-planner`.
- 관련 intent: INT-20261206-005146, INT-20261206-011009, INT-20261204-014557, INT-20261204-014558

## 미해결 질문 (Open questions)
- [x] '별도 데스크탑 앱/창'을 Chrome 확장 popup 창(권장)으로 충족할지, Electron 등 독립 네이티브 앱이 필요한지? → 답변: Chrome 확장 popup 창(chrome.windows.create({type:'popup'})) (2026-12-06)

## 작업 (Tasks)
- [x] T-01 [P3] 선행 계약 문서(`INT-20261204-014556` spec §6.1.7) 및 `@csspicker/shared` `ViewerContainerModeSchema`에 `'window'` 추가·스키마 테스트 (plan Step 1) (2026-12-09)
- [x] T-02 [P3] 창 경계 클램핑 유틸(`window-bounds.ts`)·창 레지스트리(`detached-window-registry.ts`)·뷰 상태 `'window'` 컨테이너 모드 일반화 (plan Step 2) (depends: T-01) (2026-12-09)
- [x] T-03 [P3] Background 라우팅·`sender.id` 검증·캡처 활성 탭 가드(`TARGET_TAB_NOT_ACTIVE`)·`activeTab` 소멸 분류(`ACTIVE_TAB_PERMISSION_EXPIRED`)·창/탭 이벤트 등록 (plan Step 3) (depends: T-02) (2026-12-09)
- [x] T-04 [P3] Content Script 직접 Port 통신(`csspicker-layer3d:`) 및 표시 중인 뷰 단독 스냅샷 구독 제어 (plan Step 4) (depends: T-03) (2026-12-09)
- [x] T-05 [P3] WXT 별도 창 진입점 `entrypoints/layer-3d-window/` 구현(안내 배너·메모리 폐기·위치/크기 저장) (plan Step 5) (depends: T-03, T-04) (2026-12-09)
- [x] T-06 [P3] SidePanel 연동(별도 창 버튼·플레이스홀더·Overlay 상호 배타) 및 `activeTabId`·Pick 가드 보호 (plan Step 6) (depends: T-05) (2026-12-09)
- [x] T-07 [P3] 전체 정적 분석·빌드·테스트·권한 무변경 확인 및 E2E/브라우저 검증 (plan Step 7) (depends: T-01, T-02, T-03, T-04, T-05, T-06) (2026-12-09)

## 결과
- 3D 레이어 뷰 별도 창(`chrome.windows.create` popup) 모드 구현 완료 — shared `ViewerContainerModeSchema` `'window'`·background 창 레지스트리/캡처 가드·`entrypoints/layer-3d-window`·SidePanel 연동(커밋 `d19919d`, 52 files, +4160/−102, main 미머지).
- Tier 3 전수 검증 exit 0(E2E core 31/31·Playwright S1~S5 콘솔 에러 0)·게이트 `필수(하드)` 2-pass → 수정 1회 → 재판정 PASS_WITH_NOTES. 완료일: 2026-12-09.
- 상세: [result.md](result.md)
