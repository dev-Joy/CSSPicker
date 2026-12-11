# Spec: 사이드패널 미리보기 Light/Dark 배경·Desktop/Mobile 390 뷰포트 토글
- Intent: [INT-20261210-222227](intent.md) | Status: planned | 작성일: 2026-12-10
- Intent updated_at: 2026-12-10T22:24:43+09:00

## 1. 개요
- 사이드패널 상단(모드 전환 버튼 인근)에 **배경 Light/Dark** 토글과 **뷰포트 Desktop/Mobile 390** 토글을 추가하고, 누르면 검사 대상 탭 페이지 자체가 다크 모드·폭 390px로 렌더되도록 한다(참고 이미지 (C) 상단 구성).
- 전환 방식은 intent 답변에 따라 `chrome.debugger` CDP 에뮬레이션으로 확정한다 — Light/Dark는 `Emulation.setEmulatedMedia`(`prefers-color-scheme`), Mobile 390은 `Emulation.setDeviceMetricsOverride`(폭 390px). 두 기능은 같은 `debugger` 권한·같은 탭 attach를 공유하고, Chrome "디버깅 중" 배너는 감수한다(intent 답변).
- 원 요구: "익스텐션.png 참고해서 저렇게 구성되어야지.. border-radius 이런거 알겠냐고 모를거아니야 일반인들 사용할때" — 비개발자가 다크/모바일에서 결과를 확인할 수단이 없다는 문제를 해결한다(쉬운말 컨트롤은 INT-20261210-222226 소관).
- **전제 정정 (intent.md 본문은 미변경)**:
  - 정정 1 — `debugger` 권한은 **이미 필수 권한으로 선언**되어 있다: `packages/extension/wxt.config.ts:13` `permissions: ['sidePanel', 'activeTab', 'debugger', 'storage'],`, `:5` 주석 `debugger 는 필수 permissions(Chrome 은 optional 선언 불가)`. `packages/extension/scripts/verify-manifest.mjs:7` `REQUIRED_PERMISSIONS = ['sidePanel', 'activeTab', 'debugger', 'storage']`가 정확히 4개만 허용(`:81-86`)·`optional_permissions`에 debugger 금지(`:87-89`)를 `packages/extension/package.json:8` `build`에서 검사한다. 따라서 intent 제약 "새 권한(예: debugger) 추가 시 manifest 변경·스토어 심사 영향"은 **발생하지 않으며**, 본 작업은 manifest·권한 변경 0건이다(4개 권한 유지 결정: `docs/intent/done/INT-20261209-165954-detached-window-multi-monitor-bounds-restore/intent.md`, 문서화: `README.md:149`).
  - 정정 2 — intent의 좌표 드리프트: `PANEL_MODES`는 `App.tsx:61`이 아닌 `packages/extension/entrypoints/sidepanel/App.tsx:65`, 기본 모드 `'edit'`는 `:304`가 아닌 `:308`, 모드 버튼 영역은 `:1186-1205`가 아닌 `:1193-1209`(그룹 `:1193`)이다. `lib/messages/types.ts:24-30` PREVIEW_* 인용은 일치한다.
  - 정정 3 — 기존 `chrome.debugger` 세션(hover-pin)이 이미 탭별 attach를 소유하므로, 같은 탭에 두 번째 attach는 충돌하고 hover 해제가 에뮬레이션까지 끊는다 → **탭별 debugger attach 공유 소유자**가 필요하다(§3.2, §10 Q-01).
- 인계 지시(intent): "미해결 질문 확정 후 z_skill_intent_to_specplan" — intent 미해결 질문 2건은 `[x]` 확정 상태이며, 본 spec은 설계 수준 미확정 사항을 §10에 새로 정리한다. 다음 단계는 §10 HITL 확인 후 구현 착수(사용자 명시 지시)다.

## 2. 범위 (In-scope / Out-of-scope)
### In-scope
- 사이드패널 헤더 영역에 Light/Dark·Desktop/Mobile 390 토글 UI 추가(`aria-pressed` 버튼 그룹, 한글/영문 라벨 inline JSX — 프로젝트에 i18n 없음).
- 탭별 `chrome.debugger` attach 공유 관리자 신설 및 hover-pin(`chrome-debugger.ts`)의 attach/detach 경로를 이 관리자 경유로 전환.
- 에뮬레이션 서비스: `Emulation.setEmulatedMedia`(`features: [{ name: 'prefers-color-scheme', value: 'light'|'dark' }]`)·`Emulation.setDeviceMetricsOverride`(폭 390)·해제(`Emulation.clearDeviceMetricsOverride`, `setEmulatedMedia` 빈 features).
- 신규 메시지 타입 2종(사이드패널→SW 설정 요청, SW→사이드패널 결과 브로드캐스트)과 extension-local 파서.
- SW 라우팅: `SET_HOVER_PIN` 선례(`background-router.ts:259-266`)처럼 SW가 직접 처리, 탭 제거·외부 detach 시 상태 정리.
- 단위 테스트 보강(관리자·hover 회귀·에뮬레이션·파서·라우터·UI).

### Out-of-scope
- manifest·권한 변경(`debugger` 이미 선언 — §1 정정 1), `scripts/verify-manifest.mjs` 수정.
- 프리뷰 엔진(`lib/preview/engine.ts`·`rule.ts`)·`content-router.ts` 변경 — 에뮬레이션은 CDP 계층에서 페이지 전체에 적용되므로 엔진 수정이 필요 없다(필요성이 구현 중 드러나면 Tier 재산정).
- 페이지 배경색 덮어쓰기·사이드패널 내 별도 축소 미리보기·`chrome.windows.update` 창 크기 조절(intent 답변에서 기각).
- 쉬운말 컨트롤·원시 CSS 속성명 행 제거(INT-20261210-222226 소관).
- `packages/shared` 계약 변경 — `ColorSchemeSchema`는 기존 export를 import만 하고, 뷰포트 enum은 extension-local로 둔다.
- 터치 에뮬레이션(`Emulation.setTouchEmulationEnabled`)·User-Agent 변경·기기 프리셋 다종(390 외) — 후속 후보.
- Playwright E2E로 에뮬레이션 자동 검증(Playwright CDP 점유가 충돌로 분류됨 — §9 R-05).

## 3. 영향 시스템 · 모듈 · 데이터
> 모든 `경로:라인`은 2026-12-10 작성 시 ±0행 재확인. `E` = `packages/extension`.

### 3.1 권한·빌드 검증 (변경 없음 — 근거만)
- `E/wxt.config.ts:5`·`:13` — debugger 필수 권한 선언(§1 정정 1).
- `E/scripts/verify-manifest.mjs:7`·`:81-86`·`:87-89`, `E/package.json:8` `"build": "wxt build && node scripts/verify-manifest.mjs",` — 빌드 시 권한 4개 고정 검사(회귀 확인용으로만 실행).

### 3.2 기존 debugger 세션 (리팩터 대상)
- `E/lib/hover-pin/chrome-debugger.ts:7` `DEBUGGER_PROTOCOL_VERSION = '1.3' as const`.
- `:27-32` `DebuggerLike`(attach/detach/sendCommand/onDetach) — 신규 관리자도 이 타입을 주입받는다.
- `:72-84` `reasonOfAttachError` — `'already attached'`·`'another debugger'`·`'devtools'`·`'debugger is already'` 메시지를 `'cdp-conflict'`로 분류(그 외 `'attach-failed'`).
- `:94` `createForceHoverSession`, `:96` 탭별 `sessions` Map, `:97` `expectedDetaches` Set.
- `:99-103` `detachSafely`, `:118-132` `releaseOne` → 세션 유무와 무관하게 `detachSafely` 호출(무조건 detach) — 에뮬레이션 공존 시 반드시 바뀌어야 하는 지점.
- 저장소 전체에서 `Emulation.` 사용 0건(`grep -rn "Emulation\." E` 확인).

### 3.3 Service Worker 라우팅
- `E/entrypoints/background.ts:75-82` `createForceHoverSession({ debugger: browser.debugger, onDetach })` 배선, `:84-92` `createBackgroundFeatureRouter`, `:94` `onMessage` 리스너, `:95-101` `tabs.onRemoved`·`tabs.onUpdated`.
- `E/lib/messages/background-router.ts`(396행): `:31` `isExtensionPageSender`, `:63` `CORE_OWNED_TYPES`, `:73` `TO_CONTENT_TYPES`, `:88` `TO_SIDEPANEL_TYPES`, `:99` `TAB_ID_ENRICHED_TYPES`, `:110` `tabIdOf`, `:147` `broadcastHoverResult`, `:189` `handleHoverPin`, `:235` `isTabAllowedForSender`, `:259-266` `SET_HOVER_PIN` SW 직접 처리(선례), `:302-306` `onTabRemoved`(hover release), `:307-330` `onTabNavigated`(PREVIEW_CLEAR·TAB_NAVIGATED 브로드캐스트 후 `:328` hover release), `:331-342` `onDebuggerDetach`, `:354` `createFeatureListener`.
- `E/lib/background/feature-router.ts:21-32` `createBackgroundFeatureRouter` → `clearTabState`에서 `deps.hover?.release(tabId)`.
- 주의: 현재 네비게이션마다 hover release → detach가 호출된다. 관리자 도입 후 hover release는 **hover 몫의 참조만 해제**해야 에뮬레이션이 네비게이션에서 끊기지 않는다(§10 Q-03).

### 3.4 메시지 계약 (extension 소유)
- `E/lib/messages/types.ts:19` `FEATURE_MESSAGE_TYPES`, `:24-30` `PREVIEW_*`, `:31` `SET_HOVER_PIN`, `:198-204` `SetHoverPinPayload`, `:206-212` `SetHoverPinResult`, `:98` `viewportWidth`, `:100` `colorScheme`(EditContextResult).
- `E/lib/messages/schemas.ts:418` `parseSetHoverPin`, `:449` `parseSetHoverPinResult`, `:225-239`·`:282-284` viewport/colorScheme 파싱(수기 `ok()`/`fail()` 가드 + enum은 zod `safeParse`).
- `packages/shared/src/schemas/style-context.ts:27` `ColorSchemeSchema = z.enum(['light', 'dark'])`, `:29` `HoverPinModeSchema`, `packages/shared/src/index.ts:205-215` 재export — import 재사용만, 수정 없음.

### 3.5 사이드패널
- `E/entrypoints/sidepanel/App.tsx`(1343행): `:65` `PANEL_MODES = ['edit', 'playground'] as const`, `:308` 기본 모드 `'edit'`, `:1186` `<main>`, `:1187-1190` 헤더(`ConnectionStatus`), `:1193-1209` 모드 전환 그룹(`:1193` `<div role="group" aria-label="모드 전환" className="flex items-center gap-1">`, `:1198` `aria-pressed`, `:1206` 라벨), `:1224` playground 분기.
- 버튼 클래스 원문: 선택 `'bg-slate-900 px-2 py-0.5 text-xs text-white'` / 비선택 `'border border-slate-300 px-2 py-0.5 text-xs text-slate-700'`.
- 탭 추적: `:163-175` `resolveActiveTab`(`tabs.query({ active: true, currentWindow: true })` → `E/lib/chrome/tabs-activity.ts:6` `activeTabIdOf`), `:567-573`·`:633`·`:957` `setActiveTab`, `:385-386` `currentTabId`, `:431-441` 탭 전환 시 선택 초기화, `:921-935` `TAB_NAVIGATED` 수신. 사이드패널에 `tabs.onActivated` 리스너 없음.
- 송신 패턴: `:106-125` `sendSetHoverPin` — `{ type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN, tabId, payload: {...} }`를 `fireAndForget`로 전송.
- 재사용 후보 컴포넌트: `E/components/KeywordSegment.tsx:10`(aria-pressed `:23`, 단 `property` 기반 aria-label), `E/components/PickToolbar.tsx:14`, `E/components/HoverPinToggle.tsx:52`(aria-pressed)·`:72` `chrome-debugger (고급)` — `docs/code-asset-index/COMPONENTS.md` 등재.

### 3.6 간접 영향
- `E/lib/main-world/edit-context.ts:111-130` `detectColorScheme`, `:124` `win.matchMedia?.('(prefers-color-scheme: dark)')` — 에뮬레이션 활성 시 EditContext의 `colorScheme`·`viewportWidth`가 에뮬레이션 값을 반영한다(§7 E-06).
- 프리뷰 엔진 `E/lib/preview/engine.ts:55` `createPreviewEngine`, `:3`·`:48` 탭당 단일 `<style id="__csspicker_preview__">`, `rule.ts:55`·`:86` — `@media` 처리 없음, 변경 없음.

### 3.7 테스트 자산
- `E/lib/hover-pin/chrome-debugger.test.ts`, `E/lib/messages/background-router.test.ts`, `E/lib/messages/schemas.test.ts`, `E/lib/background/feature-router.test.ts`, `E/lib/background/message-router.test.ts`, `E/entrypoints/sidepanel/App.test.tsx`, `E/components/HoverPinToggle.test.tsx`.
- E2E: `e2e/fixtures/browser.ts:39-51` headed persistent context, chrome.debugger 시나리오 0건.

## 4. 기능 요구사항 (FR-n)
- **FR-01 토글 UI**: 사이드패널 헤더 영역(모드 전환 그룹 `App.tsx:1193` 인근)에 `role="group"` 버튼 그룹 2개 — 배경 `Light`/`Dark`, 뷰포트 `Desktop`/`Mobile 390` — 을 표시하고, 현재 활성 탭의 상태를 `aria-pressed`로 반영한다. Edit·Playground 두 모드 모두에서 보인다.
- **FR-02 다크/라이트 에뮬레이션**: Light/Dark 선택 시 SW가 활성 탭에 `Emulation.setEmulatedMedia { features: [{ name: 'prefers-color-scheme', value }] }`를 보내고, 해제 시 빈 `features`로 원복한다(상태 표현은 §10 Q-04).
- **FR-03 Mobile 390 에뮬레이션**: Mobile 390 선택 시 `Emulation.setDeviceMetricsOverride`로 폭 390px를 적용하고, Desktop 선택 시 `Emulation.clearDeviceMetricsOverride`로 원복한다(세부 파라미터 §6.2 초안·§10 Q-05).
- **FR-04 탭별 debugger attach 공유**: 탭별 attach 소유자(관리자)를 신설해 hover-pin과 에뮬레이션이 같은 attach를 공유한다. 한 기능의 해제가 다른 기능의 attach를 끊지 않으며, 마지막 사용자가 해제할 때만 detach한다.
- **FR-05 상태 동기화·결과 통지**: SW는 적용 결과(성공/실패 사유)를 사이드패널에 브로드캐스트하고, 사이드패널은 결과 기준으로 토글 표시를 확정한다(낙관적 표시 후 실패 시 원복).
- **FR-06 충돌·실패 처리**: attach가 `'cdp-conflict'`(DevTools 등)·`'attach-failed'`이면 토글을 꺼진 상태로 유지하고 한글 인라인 오류 1줄을 표시한다(§10 Q-02).
- **FR-07 수명주기 정리**: 탭 제거 시 해당 탭 에뮬레이션 상태를 폐기하고 attach 참조를 해제한다. 외부 detach(사용자가 배너 "취소" 클릭·DevTools 점유·탭 닫힘)는 에뮬레이션 상태를 해제로 동기화하고 사이드패널에 통지한다.
- **FR-08 네비게이션·탭 전환**: 같은 탭 네비게이션 시 hover 정리는 기존대로 수행하되 에뮬레이션 참조는 유지한다. 사이드패널은 활성 탭 전환 시 해당 탭의 에뮬레이션 상태를 표시한다(§10 Q-03).
- **FR-09 hover-pin 회귀 0**: 관리자 경유 전환 후에도 기존 hover-pin 동작(`'cdp-conflict'` 분류, 외부 detach 시 stylesheet-clone 폴백, 탭 제거·네비게이션 정리)이 동일하다.

## 5. 비기능 요구사항 (NFR-n)
- **NFR-01 권한 불변**: manifest 권한 `['sidePanel', 'activeTab', 'debugger', 'storage']` 4개 유지, `optional_permissions` 없음 — `pnpm --filter @csspicker/extension build`(verify-manifest) 통과.
- **NFR-02 패키지 경계**: extension은 Node 내장 모듈 import 금지(intent 제약·AGENTS.md §4-1). 계약 타입은 `@csspicker/shared`에서 import하고 재정의하지 않는다. `packages/shared` 수정 0건.
- **NFR-03 TS 문법**: `enum`·`namespace` 금지, `as const` 유니언 사용, 타입 전용 import는 `import type`, named export(AGENTS.md §4-3·§4-4). 신규 파일명 kebab-case(`.ts`)·PascalCase(`.tsx`), 테스트는 대상 옆 `*.test.ts(x)`.
- **NFR-04 응답성**: 토글 클릭→페이지 반영은 CDP 왕복 1~2회 이내로 체감 지연 없이 반영하고, 실패가 편집 흐름을 막지 않는다(`fireAndForget` 패턴).
- **NFR-05 보안**: 페어링 토큰 미노출 규칙 유지, 에뮬레이션 명령은 확장 페이지 발신자(`isExtensionPageSender`)·허용 탭(`isTabAllowedForSender`) 검증 후에만 실행.
- **NFR-06 인코딩**: 신규·수정 파일 UTF-8 No BOM·순수 LF·파일 끝 개행·2-space(`.editorconfig`).
- **NFR-07 검증 환경**: pnpm 모노레포 `packages/extension`(WXT·React 사이드패널). 검증 명령 `pnpm --filter @csspicker/extension test`, `pnpm --filter @csspicker/extension typecheck`, `pnpm --filter @csspicker/extension build`(packages/shared 수정 시 `pnpm test`·`pnpm typecheck` — 본 범위에서는 해당 없음 예정).

## 6. 인터페이스 · 데이터 스키마
### 6.1 확정
- debugger 프로토콜 버전은 기존 `DEBUGGER_PROTOCOL_VERSION = '1.3'`을 재사용한다.
- `ColorScheme`(`'light' | 'dark'`)는 `@csspicker/shared`의 `ColorSchemeSchema`를 import해 파싱한다.
- 신규 메시지는 `FEATURE_MESSAGE_TYPES`(`types.ts:19`)에 추가하고, SW 직접 처리 타입으로 `SET_HOVER_PIN`과 같은 분기(`background-router.ts:259-266`)에 둔다. 결과 타입은 `TO_SIDEPANEL_TYPES`(`:88`)로 브로드캐스트한다.

### 6.2 초안 (구현 시 확정, §10 답변 반영)
```ts
// lib/messages/types.ts (추가 초안)
SET_PREVIEW_EMULATION: 'SET_PREVIEW_EMULATION',
PREVIEW_EMULATION_RESULT: 'PREVIEW_EMULATION_RESULT',

export const PREVIEW_VIEWPORTS = ['desktop', 'mobile-390'] as const;
export type PreviewViewport = (typeof PREVIEW_VIEWPORTS)[number];

export type SetPreviewEmulationPayload = {
  readonly tabId: number;
  readonly colorScheme: ColorScheme | null; // null = 페이지 기본(에뮬레이션 없음) — Q-04
  readonly viewport: PreviewViewport;       // 'desktop' = override 해제
};

export type PreviewEmulationResult = {
  readonly tabId: number;
  readonly colorScheme: ColorScheme | null;
  readonly viewport: PreviewViewport;
  readonly error?: 'cdp-conflict' | 'attach-failed' | 'command-failed' | 'detached';
};
```
```ts
// 탭별 attach 관리자 초안 (위치 후보: lib/debugger/attachment-manager.ts) — Q-01
export type DebuggerClient = 'hover-pin' | 'preview-emulation';
export type DebuggerAttachmentManager = {
  acquire(tabId: number, client: DebuggerClient): Promise<void>;   // 첫 acquire 시에만 attach
  release(tabId: number, client: DebuggerClient): Promise<void>;   // 마지막 release 시에만 detach
  holds(tabId: number, client: DebuggerClient): boolean;
  sendCommand(tabId: number, method: string, params?: unknown): Promise<unknown>;
};
```
- CDP 명령 초안: `Emulation.setEmulatedMedia { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }` / 해제 `{ features: [] }`; `Emulation.setDeviceMetricsOverride { width: 390, height: 0, deviceScaleFactor: 0, mobile: true }` / 해제 `Emulation.clearDeviceMetricsOverride`(height·mobile·DPR은 Q-05).
- 모든 에뮬레이션이 해제(`colorScheme: null` + `viewport: 'desktop'`)되면 `preview-emulation` 참조를 release한다.

## 7. 예외 · 엣지 케이스
- **E-01 DevTools 열림·다른 디버거**: attach가 `'cdp-conflict'` → 토글 off 유지 + "개발자 도구가 열려 있어 미리보기를 바꿀 수 없어요" 류 인라인 오류(Q-02). hover-pin의 기존 `'cdp-conflict'` 폴백 문구와 충돌하지 않게 분리 표시.
- **E-02 사용자가 디버깅 배너 "취소"**: `onDetach`(`canceled_by_user`) → 에뮬레이션·hover 모두 해제 상태로 동기화, 사이드패널 토글 off 표시(FR-07). 배너 노출 자체는 intent 답변으로 감수.
- **E-03 hover-pin과 동시 사용**: 한쪽 해제가 다른 쪽 attach를 끊지 않는다(FR-04). hover-pin `releaseOne`의 무조건 detach(`chrome-debugger.ts:118-132`)는 관리자 release로 대체.
- **E-04 네비게이션**: `onTabNavigated`(`background-router.ts:307-330`)의 hover release는 hover 참조만 해제한다. CDP 에뮬레이션은 같은 세션 attach가 유지되는 한 같은 탭 네비게이션 후에도 지속되는 것으로 가정(§9 A-02, 구현 시 실측).
- **E-05 탭 전환**: 에뮬레이션은 탭 단위 — 비활성 탭에 남은 에뮬레이션은 유지되며 사이드패널은 활성 탭 상태만 표시(Q-03).
- **E-06 EditContext 값 변화**: 에뮬레이션 활성 시 `detectColorScheme`(`edit-context.ts:124` matchMedia)과 `viewportWidth`가 에뮬레이션 값을 보고한다 — 다크/모바일 맥락 편집이 되는 의도된 동작으로 취급하되 테스트에서 명시.
- **E-07 Mobile 390 + 넓은 창**: 폭 390 override 시 페이지가 창 좌측 390px 영역에만 렌더되고 나머지는 빈 영역으로 보일 수 있음 — 정상 동작으로 안내.
- **E-08 chrome:// 등 attach 불가 페이지**: `'attach-failed'` → E-01과 같은 UI 처리.
- **E-09 SW 재시작**: SW 메모리 상태(관리자 Map) 소실 시 Chrome이 attach를 끊으므로(onDetach) 사이드패널은 결과 미수신 상태를 off로 간주 — 재적용은 사용자 재클릭.
- **E-10 빠른 연타**: 연속 토글 시 마지막 요청 상태로 수렴(탭별 직렬화 또는 최신 요청만 반영).

## 8. 수용 기준 (AC-n)
- **AC-01** (FR-01): `App.test.tsx`에서 헤더에 `Light`·`Dark`·`Desktop`·`Mobile 390` 버튼이 렌더되고 Edit·Playground 양 모드에서 존재하며 선택 상태가 `aria-pressed`로 노출된다.
- **AC-02** (FR-02): 에뮬레이션 서비스 테스트에서 Dark 선택 시 `sendCommand(tabId, 'Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] })`가 1회 호출되고, 해제 시 `features: []`가 호출된다.
- **AC-03** (FR-03): Mobile 390 선택 시 `Emulation.setDeviceMetricsOverride`가 `width: 390`으로 호출되고, Desktop 선택 시 `Emulation.clearDeviceMetricsOverride`가 호출된다.
- **AC-04** (FR-04·FR-09): 관리자 테스트에서 hover-pin과 에뮬레이션이 같은 탭을 acquire하면 `attach` 1회, 한쪽 release 후 `detach` 0회, 양쪽 release 후 `detach` 1회다. 기존 `chrome-debugger.test.ts` 전 케이스가 통과한다.
- **AC-05** (FR-05): 라우터 테스트에서 `SET_PREVIEW_EMULATION` 처리 후 `PREVIEW_EMULATION_RESULT`가 해당 `tabId`로 브로드캐스트되고, 비확장 발신자·비허용 탭 요청은 무시된다.
- **AC-06** (FR-06): attach가 `'already attached'` 오류로 실패하면 결과 `error: 'cdp-conflict'`가 브로드캐스트되고 사이드패널 토글은 off·인라인 오류 1줄이 표시된다.
- **AC-07** (FR-07): `onTabRemoved` 시 해당 탭 에뮬레이션 상태가 제거되고 관리자 참조가 해제된다. 외부 `onDetach` 시 `error: 'detached'` 결과가 브로드캐스트된다.
- **AC-08** (FR-08): 에뮬레이션 활성 탭에서 `onTabNavigated`가 호출돼도 `detach`가 호출되지 않는다(hover 참조만 해제).
- **AC-09** (NFR-01·NFR-02): `pnpm --filter @csspicker/extension build` 성공(verify-manifest 통과, 권한 4개), `git diff --stat packages/shared packages/extension/wxt.config.ts packages/extension/scripts` 변경 0건.
- **AC-10** (NFR-03·NFR-07): `pnpm --filter @csspicker/extension test`·`pnpm --filter @csspicker/extension typecheck` 종료 코드 0.
- **AC-11** (수동 브라우저): 실제 Chrome에서 확장 로드 후 Dark 클릭 시 `prefers-color-scheme` 대응 페이지가 다크로, Mobile 390 클릭 시 레이아웃 폭이 390px로 바뀌고 해제 시 원복된다(Playwright 자동화 불가 — 수동 확인 기록).

## 9. 가정과 리스크
- **A-01**: `debugger` 권한은 이미 선언되어 추가 심사 영향 없음(§1 정정 1). intent 제약 줄은 사실상 무효지만 intent.md는 수정하지 않는다.
- **A-02**: `chrome.debugger` attach가 유지되는 동안 `Emulation.setEmulatedMedia`·`setDeviceMetricsOverride`는 같은 탭 네비게이션 후에도 유지된다(CDP 세션 단위 상태) — 구현 Step에서 수동 실측으로 확인, 불일치 시 `TAB_NAVIGATED` 후 재적용으로 보완.
- **A-03**: Chrome "디버깅 중" 배너 노출은 수용(intent 답변 2건).
- **R-01 attach 공유 리팩터 회귀**: hover-pin attach/detach 경로 변경으로 기존 폴백·정리 동작이 깨질 수 있음 → 관리자 도입을 별도 Step으로 분리하고 기존 테스트 전부 통과 후 에뮬레이션 추가.
- **R-02 detach 원인 귀속**: 외부 detach 1건이 hover·에뮬레이션 양쪽에 통지되어야 함 → 관리자가 `onDetach`를 단일 수신 후 클라이언트별 콜백으로 분배, `expectedDetaches`(의도적 detach) 구분 유지.
- **R-03 병행 intent 충돌**: INT-20261210-222226(active, 쉬운말 Edit 컨트롤, 다른 세션)이 `App.tsx` 헤더 인근을 수정할 수 있음 → 토글을 별도 컴포넌트로 분리해 `App.tsx` 변경을 삽입 1곳+상태 배선으로 최소화.
- **R-04 공용 모듈 계약 변경**: `createForceHoverSession` 의존(`background.ts:75-82`) 변경은 본 spec 범위 내 변경이므로 실행 규칙 4 ④ 추가 승인 대상이 아님(범위 밖 확장 시 재승인).
- **R-05 자동 브라우저 검증 한계**: Playwright가 CDP를 점유하면 `chrome-debugger.ts:72` 주석대로 충돌로 분류 → 에뮬레이션 E2E 자동화 불가, AC-11은 수동 확인.
- **R-06 EditContext 해석 변화**: 에뮬레이션 중 수집된 `colorScheme`·`viewportWidth`가 원래 환경과 달라 프롬프트/편집 맥락에 반영됨(E-06) — 의도된 동작으로 문서화.
- 환경·재현(intent 원문): pnpm 모노레포 `packages/extension`(WXT·React 사이드패널). 사이드패널 모드 `PANEL_MODES = ['edit','playground']` (`packages/extension/entrypoints/sidepanel/App.tsx:61`), 기본 `'edit'` (`App.tsx:304`). 검증: `pnpm --filter @csspicker/extension test` (packages/shared 수정 시 `pnpm test`·`pnpm typecheck`). → 현행 좌표는 `:65`·`:308`(§1 정정 2).
- 결정 계승: D-01(공통 — INT-20261210-222226, 미리보기 Light/Dark·Desktop/Mobile 390 토글 포함), D-04(그룹 2/2 C 단독 분해, 폐기 대안: intent 1과 병합). 기각 접근: 페이지 배경색 덮어쓰기·사이드패널 별도 미리보기·`chrome.windows.update`.

### 9.1 인계 충실성 — 11범주 대조표
| 범주 | intent 기록 위치 | spec 반영 | plan 반영 | 판정 |
| :--- | :--- | :--- | :--- | :--- |
| ① 원 요구·출처 | `- 원 요구:`(대화 요청, 공통) | §1 | §2 Step 1 | 반영 |
| ② 문제·영향 | `## 문제` 2줄 | §1, §2 | §5 | 반영 |
| ③ 제안 결과 | `## 제안 결과` (C) 토글 | §4 FR-01~03, §8 AC-01~03·AC-11 | §3 T-01 | 반영 |
| ④ 영향 시스템·`경로:라인` | `## 영향`·`- 참조:` 2줄 | §3.1~§3.7 | §2 Step별 대상 | 반영(좌표 정정 — §1 정정 2) |
| ⑤ 제약·금지·불변 계약 | `## 제약` 3줄 | §5 NFR-01~03, §7 | §5 | 반영(권한 제약 전제 정정 — §1 정정 1) |
| ⑥ 결정 `D-n`·근거·폐기 대안 | D-01(공통)·D-04 | §9 결정 계승 | §5 | 반영 |
| ⑦ 범위 밖·전제 | `- 범위 밖·전제:` 쉬운말 컨트롤 | §2 Out-of-scope | §5 R-04 | 반영 |
| ⑧ 용어·표기·선호·기각 접근 | 미해결 질문 답변의 기각안·D-01 폐기 대안 | §2 Out-of-scope, §6 | §5 | 반영 |
| ⑨ 환경·재현 | `- 환경·재현:` | §5 NFR-07, §9 원문 | §2, §4 | 반영(원문 보존 + 정정 병기) |
| ⑩ 미확정·가정 | `## 미해결 질문` 2건 `[x]`·`## 제약` "미확정" | §9 A-01~03, §10 Q-01~05 | §5 | 반영 |
| ⑪ 다음 단계·인계 지시 | `- 인계 지시:` | §1, §9.1 모의 독해 | §3, §6 | 반영 |

- 모의 독해: 새 세션이 spec §3 좌표·§6.2 초안·plan §2 Step 1~8만으로 관리자 도입→hover 전환→에뮬레이션→메시지→SW→UI 순서로 착수 가능하며, 남은 판단은 §10 Q-01~Q-05(권장안 기재)의 HITL 확정뿐임을 식별한다 — 판정: **통과**.

## 10. 미해결 질문 (Open questions)
- [x] Q-01 debugger attach 공유 방식 — 선택지: (A) 탭별 attach 관리자를 신설해 hover-pin·에뮬레이션이 참조 카운트로 공유(마지막 release 시 detach) / (B) 기존 `createForceHoverSession`을 확장해 에뮬레이션 명령까지 단일 세션이 소유 / (C) 에뮬레이션 활성 중 hover-pin chrome-debugger 모드 비활성. 권장: (A) — 책임 분리·회귀 범위 명확, `DebuggerLike`(`chrome-debugger.ts:27-32`) 주입 재사용. 영향: (A)는 hover-pin 리팩터 1 Step 추가. → 답변: (A) 탭별 attach 관리자 신설·참조 카운트 공유 (2026-12-10)
- [x] Q-02 attach 실패(`'cdp-conflict'`·DevTools 열림 등) 시 동작 — 선택지: (A) 토글 off 유지 + 인라인 한글 오류 1줄 / (B) 토스트만 / (C) 재시도 버튼 제공. 권장: (A) — 기존 hover-pin 폴백 안내 패턴과 일관, 추가 UI 최소. → 답변: (A) 토글 off 유지 + 인라인 한글 오류 1줄 (2026-12-10)
- [x] Q-03 에뮬레이션 지속 범위 — 선택지: (A) 탭별 상태, 같은 탭 네비게이션에서도 유지(attach 유지 시 CDP 상태 지속), 탭 제거·외부 detach 시 해제, 사이드패널은 활성 탭 상태 표시 / (B) 네비게이션마다 자동 해제 / (C) 전역 상태로 활성 탭 전환 시 자동 적용. 권장: (A) — 사용자가 페이지 이동 중에도 다크/모바일 확인 유지, 재적용 로직 불필요. → 답변: (A) 탭별 상태·같은 탭 네비게이션 유지, 탭 제거·외부 detach 시 해제 (2026-12-10)
- [x] Q-04 Light 버튼 의미 — 선택지: (A) 상태 `null`(페이지 기본)/`'light'`/`'dark'` 3값, 선택된 버튼 재클릭 시 `null` 복귀(Light는 OS가 다크여도 강제 라이트) / (B) Light=에뮬레이션 해제(페이지 기본) 2값. 권장: (A) — OS 다크 사용자도 라이트 확인 가능, 기본 상태에서 debugger attach·배너 없음. → 답변: (A) null/'light'/'dark' 3값, 선택 버튼 재클릭 시 null 복귀 (2026-12-10)
- [x] Q-05 Mobile 390 파라미터 — 선택지: (A) `width: 390, height: 0(창 높이 유지), deviceScaleFactor: 0, mobile: true` / (B) `width: 390, height: 844, deviceScaleFactor: 3, mobile: true`(iPhone 계열 고정) / (C) (A)+터치 에뮬레이션. 권장: (A) — 최소 파라미터로 반응형 레이아웃 확인 목적 충족, 높이는 사이드패널 옆 실제 창에 맞춤. → 답변: (A) width: 390, height: 0, deviceScaleFactor: 0, mobile: true (2026-12-10)
