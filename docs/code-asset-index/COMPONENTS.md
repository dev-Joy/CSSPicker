# Project Code Asset Index: csspicker-monorepo

- 생성일시: 2026-12-24 16:58:40
- 감지된 환경: JavaScript
- 스캔 대상 디렉터리: `examples/monorepo-pnpm-app/apps/web/src/components`, `examples/monorepo-pnpm-app/packages/ui/src/components`, `examples/tanstack-start-react19-vite8/src/components`, `examples/vite-react18-mui-v5/src/components`, `examples/vite-react19-shadcn-tw4/src/components`, `examples/vite-react19-shadcn-tw4/src/components/ui`, `examples/vite-react19-shadcn-tw4/src/lib`, `packages/embed/components`, `packages/embed/components/ui`, `packages/embed/lib`, `packages/embed/lib/agent-preview`, `packages/embed/lib/agent-run`, `packages/embed/lib/background`, `packages/embed/lib/bridge`, `packages/embed/lib/chrome`, `packages/embed/lib/contrast`, `packages/embed/lib/daemon-client`, `packages/embed/lib/debugger`, `packages/embed/lib/diff`, `packages/embed/lib/document-target`, `packages/embed/lib/edit-store`, `packages/embed/lib/fiber`, `packages/embed/lib/fingerprint`, `packages/embed/lib/hover-pin`, `packages/embed/lib/ids`, `packages/embed/lib/layout`, `packages/embed/lib/main-world`, `packages/embed/lib/messages`, `packages/embed/lib/overlay`, `packages/embed/lib/pairing`, `packages/embed/lib/pick`, `packages/embed/lib/plain-controls`, `packages/embed/lib/playground`, `packages/embed/lib/preview`, `packages/embed/lib/selector`, `packages/embed/lib/style`, `packages/embed/lib/style-request`, `packages/embed/lib/testing`, `packages/embed/lib/text-request`, `packages/shared`, `packages/shared/src`, `packages/shared/src/normalize`, `packages/shared/src/queue`, `packages/shared/src/schemas`, `packages/shared/src/testing`
- 총 인덱싱 자산: 959 건

> 이 카탈로그는 AI 에이전트와 개발자가 기존 공통 자산을 재사용하고 중복 구현을 방지하기 위한 인덱스입니다.
> 신규 컴포넌트/함수/훅 작성 전 반드시 아래 목록을 대조하고 적극 재사용하십시오.

---

## 1. UI Components

| 컴포넌트명 | 정의 파일 | 시그니처 / 주요 설명 |
| :--- | :--- | :--- |
| `Button` | [`examples/monorepo-pnpm-app/apps/web/src/components/Button.tsx`](../../examples/monorepo-pnpm-app/apps/web/src/components/Button.tsx) | Button() - UI 컴포넌트 |
| `Button` | [`examples/monorepo-pnpm-app/packages/ui/src/components/Button.tsx`](../../examples/monorepo-pnpm-app/packages/ui/src/components/Button.tsx) | Button() - UI 컴포넌트 |
| `HydrationMarker` | [`examples/tanstack-start-react19-vite8/src/components/HydrationMarker.tsx`](../../examples/tanstack-start-react19-vite8/src/components/HydrationMarker.tsx) | HydrationMarker: React.FC - 수화 완료 마커는 클라이언트에서 1회만 설정한다(SSR HTML 위조 금지 — spec E-03). |
| `SubscribeButton` | [`examples/tanstack-start-react19-vite8/src/components/SubscribeButton.tsx`](../../examples/tanstack-start-react19-vite8/src/components/SubscribeButton.tsx) | SubscribeButton: React.FC - UI 컴포넌트 |
| `CartCta` | [`examples/vite-react18-mui-v5/src/components/CartCta.tsx`](../../examples/vite-react18-mui-v5/src/components/CartCta.tsx) | CartCta() - UI 컴포넌트 |
| `CheckoutDialog` | [`examples/vite-react18-mui-v5/src/components/CheckoutDialog.tsx`](../../examples/vite-react18-mui-v5/src/components/CheckoutDialog.tsx) | CheckoutDialog() - UI 컴포넌트 |
| `AmbiguousPair` | [`examples/vite-react19-shadcn-tw4/src/components/AmbiguousPair.tsx`](../../examples/vite-react19-shadcn-tw4/src/components/AmbiguousPair.tsx) | AmbiguousPair() - UI 컴포넌트 |
| `TextCases` | [`examples/vite-react19-shadcn-tw4/src/components/TextCases.tsx`](../../examples/vite-react19-shadcn-tw4/src/components/TextCases.tsx) | TextCases() - 글자 내용 변경 E2E 테스트 케이스 모음 컴포넌트 |
| `TokenButton` | [`examples/vite-react19-shadcn-tw4/src/components/TokenButton.tsx`](../../examples/vite-react19-shadcn-tw4/src/components/TokenButton.tsx) | TokenButton() - UI 컴포넌트 |
| `UpgradeButton` | [`examples/vite-react19-shadcn-tw4/src/components/UpgradeButton.tsx`](../../examples/vite-react19-shadcn-tw4/src/components/UpgradeButton.tsx) | UpgradeButton() - UI 컴포넌트 |
| `Button` | [`examples/vite-react19-shadcn-tw4/src/components/ui/Button.tsx`](../../examples/vite-react19-shadcn-tw4/src/components/ui/Button.tsx) | Button({ className, variant = 'default', type = 'button', ...props }: ButtonProps) - UI 컴포넌트 |
| `Popover` | [`examples/vite-react19-shadcn-tw4/src/components/ui/Popover.tsx`](../../examples/vite-react19-shadcn-tw4/src/components/ui/Popover.tsx) | Popover({ trigger, children }: PopoverProps) - UI 컴포넌트 |
| `AdvancedOptions` | [`packages/embed/components/AdvancedOptions.tsx`](../../packages/embed/components/AdvancedOptions.tsx) | AdvancedOptions({ open, onOpenChange, badges, children }: AdvancedOptionsProps) - UI 컴포넌트 |
| `AgentPreviewPanel` | [`packages/embed/components/AgentPreviewPanel.tsx`](../../packages/embed/components/AgentPreviewPanel.tsx) | AgentPreviewPanel(...) - UI 컴포넌트 |
| `AgentRunStatus` | [`packages/embed/components/AgentRunStatus.tsx`](../../packages/embed/components/AgentRunStatus.tsx) | AgentRunStatus({ state, onSelectMode, onCancel, onRefresh }: AgentRunStatusProps) - UI 컴포넌트 |
| `BatchQueue` | [`packages/embed/components/BatchQueue.tsx`](../../packages/embed/components/BatchQueue.tsx) | BatchQueue(...) - UI 컴포넌트 |
| `Breadcrumb` | [`packages/embed/components/Breadcrumb.tsx`](../../packages/embed/components/Breadcrumb.tsx) | Breadcrumb(...) - UI 컴포넌트 |
| `ConnectionStatus` | [`packages/embed/components/ConnectionStatus.tsx`](../../packages/embed/components/ConnectionStatus.tsx) | ConnectionStatus({ state }: ConnectionStatusProps) - UI 컴포넌트 |
| `ContrastWarning` | [`packages/embed/components/ContrastWarning.tsx`](../../packages/embed/components/ContrastWarning.tsx) | ContrastWarning({ warning }: ContrastWarningProps) - 글자와 배경의 대비 경고를 보이고 스크린리더에 한 번 읽어 준다 |
| `DeclarationRow` | [`packages/embed/components/DeclarationRow.tsx`](../../packages/embed/components/DeclarationRow.tsx) | DeclarationRow(...) - UI 컴포넌트 |
| `EditPanel` | [`packages/embed/components/EditPanel.tsx`](../../packages/embed/components/EditPanel.tsx) | EditPanel(...) - UI 컴포넌트 |
| `EditPromptPreview` | [`packages/embed/components/EditPromptPreview.tsx`](../../packages/embed/components/EditPromptPreview.tsx) | EditPromptPreview({ value, onNotice }: EditPromptPreviewProps) - UI 컴포넌트 |
| `HoverPinToggle` | [`packages/embed/components/HoverPinToggle.tsx`](../../packages/embed/components/HoverPinToggle.tsx) | HoverPinToggle(...) - UI 컴포넌트 |
| `InstanceImpactBadge` | [`packages/embed/components/InstanceImpactBadge.tsx`](../../packages/embed/components/InstanceImpactBadge.tsx) | InstanceImpactBadge(...) - UI 컴포넌트 |
| `KeywordSegment` | [`packages/embed/components/KeywordSegment.tsx`](../../packages/embed/components/KeywordSegment.tsx) | KeywordSegment({ property, options, value, onSelect }: KeywordSegmentProps) - UI 컴포넌트 |
| `LayoutControls` | [`packages/embed/components/LayoutControls.tsx`](../../packages/embed/components/LayoutControls.tsx) | LayoutControls({ blocked, onApply, onReset }: LayoutControlsProps) - UI 컴포넌트 |
| `NoteInput` | [`packages/embed/components/NoteInput.tsx`](../../packages/embed/components/NoteInput.tsx) | NoteInput({ value, onChange }: NoteInputProps) - UI 컴포넌트 |
| `PairingBanner` | [`packages/embed/components/PairingBanner.tsx`](../../packages/embed/components/PairingBanner.tsx) | PairingBanner({ autoStatus, onCopyFallback }: PairingBannerProps) - UI 컴포넌트 |
| `PickToolbar` | [`packages/embed/components/PickToolbar.tsx`](../../packages/embed/components/PickToolbar.tsx) | PickToolbar(...) - UI 컴포넌트 |
| `PlainControlsSection` | [`packages/embed/components/PlainControlsSection.tsx`](../../packages/embed/components/PlainControlsSection.tsx) | PlainControlsSection({ item, onChange }: PlainControlsSectionProps) - UI 컴포넌트 |
| `PlaygroundNumberField` | [`packages/embed/components/PlaygroundNumberField.tsx`](../../packages/embed/components/PlaygroundNumberField.tsx) | PlaygroundNumberField(...) - UI 컴포넌트 |
| `PreviewEmulationToggle` | [`packages/embed/components/PreviewEmulationToggle.tsx`](../../packages/embed/components/PreviewEmulationToggle.tsx) | PreviewEmulationToggle(...) - UI 컴포넌트 |
| `QueueItemRow` | [`packages/embed/components/QueueItemRow.tsx`](../../packages/embed/components/QueueItemRow.tsx) | QueueItemRow(...) - UI 컴포넌트 |
| `RangeInput` | [`packages/embed/components/RangeInput.tsx`](../../packages/embed/components/RangeInput.tsx) | RangeInput(...) - UI 컴포넌트 |
| `RawCssInput` | [`packages/embed/components/RawCssInput.tsx`](../../packages/embed/components/RawCssInput.tsx) | RawCssInput({ value, onChange }: RawCssInputProps) - UI 컴포넌트 |
| `ScopeSelector` | [`packages/embed/components/ScopeSelector.tsx`](../../packages/embed/components/ScopeSelector.tsx) | ScopeSelector(...) - UI 컴포넌트 |
| `StatusBadge` | [`packages/embed/components/StatusBadge.tsx`](../../packages/embed/components/StatusBadge.tsx) | StatusBadge(...) - UI 컴포넌트 |
| `StyleRequestChoices` | [`packages/embed/components/StyleRequestChoices.tsx`](../../packages/embed/components/StyleRequestChoices.tsx) | StyleRequestChoices({ choices, onChoose }: StyleRequestChoicesProps) - UI 컴포넌트 |
| `StyleLevelChoices` | [`packages/embed/components/StyleRequestChoices.tsx`](../../packages/embed/components/StyleRequestChoices.tsx) | StyleLevelChoices({ choice, pick, onPick }: StyleLevelChoicesProps) - UI 컴포넌트 |
| `StyleRequestInput` | [`packages/embed/components/StyleRequestInput.tsx`](../../packages/embed/components/StyleRequestInput.tsx) | StyleRequestInput(...) - UI 컴포넌트 |
| `UnitSelect` | [`packages/embed/components/UnitSelect.tsx`](../../packages/embed/components/UnitSelect.tsx) | UnitSelect({ value, onChange, label = '단위' }: UnitSelectProps) - UI 컴포넌트 |
| `ValueSlider` | [`packages/embed/components/ValueSlider.tsx`](../../packages/embed/components/ValueSlider.tsx) | ValueSlider({ property, value, unit, onChange }: ValueSliderProps) - UI 컴포넌트 |
| `SCOPE_LABELS` | [`packages/embed/components/scope-labels.ts`](../../packages/embed/components/scope-labels.ts) | SCOPE_LABELS: React.FC - FR-1·FR-5 — scope 3종을 CSS 비전문가용 쉬운 말로 표시한다(ScopeSelector·QueueItemRow 공유). |
| `Badge` | [`packages/embed/components/ui/Badge.tsx`](../../packages/embed/components/ui/Badge.tsx) | Badge({ tone = 'neutral', size = 'xs', className, ...props }: BadgeProps) - UI 컴포넌트 |
| `Banner` | [`packages/embed/components/ui/Banner.tsx`](../../packages/embed/components/ui/Banner.tsx) | Banner<T extends BannerElement = 'div'>(...) - UI 컴포넌트 |
| `Button` | [`packages/embed/components/ui/Button.tsx`](../../packages/embed/components/ui/Button.tsx) | Button(...) - UI 컴포넌트 |
| `Input` | [`packages/embed/components/ui/Input.tsx`](../../packages/embed/components/ui/Input.tsx) | Input({ size = 'sm', mono = false, className, ...props }: InputProps) - UI 컴포넌트 |
| `Panel` | [`packages/embed/components/ui/Panel.tsx`](../../packages/embed/components/ui/Panel.tsx) | Panel<T extends PanelElement = 'div'>(...) - UI 컴포넌트 |
| `Select` | [`packages/embed/components/ui/Select.tsx`](../../packages/embed/components/ui/Select.tsx) | Select({ size = 'sm', className, ...props }: SelectProps) - UI 컴포넌트 |
| `Textarea` | [`packages/embed/components/ui/Textarea.tsx`](../../packages/embed/components/ui/Textarea.tsx) | Textarea({ size = 'md', mono = false, className, ...props }: TextareaProps) - UI 컴포넌트 |
| `ToggleButton` | [`packages/embed/components/ui/ToggleButton.tsx`](../../packages/embed/components/ui/ToggleButton.tsx) | ToggleButton({ pressed, tone = 'slate', ...props }: ToggleButtonProps) - UI 컴포넌트 |
| `EditStoreProvider` | [`packages/embed/lib/edit-store/provider.tsx`](../../packages/embed/lib/edit-store/provider.tsx) | EditStoreProvider({ children, runtime, batch, tabs }: EditStoreProviderProps) - UI 컴포넌트 |

## 2. Custom Hooks

| 훅 명칭 | 정의 파일 | 시그니처 / 반환 요약 |
| :--- | :--- | :--- |
| `useClipboardCopy` | [`packages/embed/components/use-clipboard-copy.ts`](../../packages/embed/components/use-clipboard-copy.ts) | useClipboardCopy(...) - 커스텀 훅 |
| `useAgentPreviews` | [`packages/embed/lib/agent-preview/use-agent-previews.ts`](../../packages/embed/lib/agent-preview/use-agent-previews.ts) | useAgentPreviews(...) - 커스텀 훅 |
| `useAgentRun` | [`packages/embed/lib/agent-run/use-agent-run.ts`](../../packages/embed/lib/agent-run/use-agent-run.ts) | useAgentRun(...) - 커스텀 훅 |
| `useEditStore` | [`packages/embed/lib/edit-store/use-edit-store.ts`](../../packages/embed/lib/edit-store/use-edit-store.ts) | useEditStore(...) - 커스텀 훅 |
| `useStyleRequestPreview` | [`packages/embed/lib/style-request/use-style-request-preview.ts`](../../packages/embed/lib/style-request/use-style-request-preview.ts) | useStyleRequestPreview(...) - 커스텀 훅 |
| `useTextRequest` | [`packages/embed/lib/text-request/use-text-request.ts`](../../packages/embed/lib/text-request/use-text-request.ts) | useTextRequest(options) - 따옴표 글자 변경 미리보기·확정·취소·AI 차단 래퍼 훅 |
| `useContrastWarning` | [`packages/embed/lib/contrast/use-contrast-warning.ts`](../../packages/embed/lib/contrast/use-contrast-warning.ts) | useContrastWarning(options) - 화면이 바뀔 때마다 고른 요소의 대비를 다시 잰다 |

## 3. Utilities & Helpers

| 함수 / 심볼 | 정의 파일 | 시그니처 / 요약 |
| :--- | :--- | :--- |
| `cn` | [`examples/vite-react19-shadcn-tw4/src/lib/cn.ts`](../../examples/vite-react19-shadcn-tw4/src/lib/cn.ts) | cn(...inputs: ClassValue[]) - 공통 함수/유틸리티 |
| `cn` | [`packages/embed/components/ui/cn.ts`](../../packages/embed/components/ui/cn.ts) | cn(...values: ReadonlyArray<ClassValue>) - 공통 함수/유틸리티 |
| `actionOfWsEvent` | [`packages/embed/lib/agent-run/agent-run-state.ts`](../../packages/embed/lib/agent-run/agent-run-state.ts) | actionOfWsEvent(...) - run:* WS 이벤트 → 리듀서 액션(그 외 이벤트는 null). |
| `canRunHeadless` | [`packages/embed/lib/agent-run/agent-run-state.ts`](../../packages/embed/lib/agent-run/agent-run-state.ts) | canRunHeadless(...) - Headless 실행 가능 여부 — 목록 수신 완료 + 활성 에이전트 존재 + MCP 큐 모드 아님. |
| `isRunActive` | [`packages/embed/lib/agent-run/agent-run-state.ts`](../../packages/embed/lib/agent-run/agent-run-state.ts) | isRunActive(...) - 유틸리티 함수 |
| `modeOf` | [`packages/embed/lib/agent-run/agent-run-state.ts`](../../packages/embed/lib/agent-run/agent-run-state.ts) | modeOf(...) - 유틸리티 함수 |
| `reduceAgentRun` | [`packages/embed/lib/agent-run/agent-run-state.ts`](../../packages/embed/lib/agent-run/agent-run-state.ts) | reduceAgentRun(...) - 유틸리티 함수 |
| `createBackgroundFeatureRouter` | [`packages/embed/lib/background/feature-router.ts`](../../packages/embed/lib/background/feature-router.ts) | createBackgroundFeatureRouter(...) - 유틸리티 함수 |
| `createTabSessionRegistry` | [`packages/embed/lib/background/message-router.ts`](../../packages/embed/lib/background/message-router.ts) | createTabSessionRegistry(...) - ① 소유 탭 상태(프레임별 세션 nonce). 탭 종료 시 정리한다. |
| `handleRuntimeMessage` | [`packages/embed/lib/background/message-router.ts`](../../packages/embed/lib/background/message-router.ts) | handleRuntimeMessage(...) - 처리 대상이 아니면 null(다른 리스너·SidePanel 이 처리). |
| `handleTabRemoved` | [`packages/embed/lib/background/message-router.ts`](../../packages/embed/lib/background/message-router.ts) | handleTabRemoved(...) - chrome.tabs.onRemoved → 탭 세션 정리 + `tab:removed { tabId }` 발행(② 드래프트·debugger 정리 트리거). |
| `hardenPairingStorage` | [`packages/embed/lib/background/pairing-storage-init.ts`](../../packages/embed/lib/background/pairing-storage-init.ts) | hardenPairingStorage(...) - Service Worker 기동 시 페어링 저장소를 강화한다. - `storage.session` 접근 레벨을 신뢰된 확장 컨텍스트(`TRUSTED_CONTEXTS`)로 고정한다. |
| `createNonce` | [`packages/embed/lib/bridge/envelope.ts`](../../packages/embed/lib/bridge/envelope.ts) | createNonce(...) - CSPRNG 16바이트(32자 hex) 세션 nonce. |
| `isSameWindowEnvelope` | [`packages/embed/lib/bridge/envelope.ts`](../../packages/embed/lib/bridge/envelope.ts) | isSameWindowEnvelope(...) - envelope 형식만 검사(ns·스키마). nonce 미확정 상태의 핸드셰이크 수신에 사용한다. |
| `isTrustedMessage` | [`packages/embed/lib/bridge/envelope.ts`](../../packages/embed/lib/bridge/envelope.ts) | isTrustedMessage(...) - 수신 검증: event.source === window AND event.origin === window.location.origin AND ns·nonce 일치. 하나라도 불일치하면 false(폐기). |
| `postEnvelope` | [`packages/embed/lib/bridge/envelope.ts`](../../packages/embed/lib/bridge/envelope.ts) | postEnvelope(...) - 동일 출처로만 전달(targetOrigin = 현재 문서 origin, '*' 금지). |
| `createIsolatedBridge` | [`packages/embed/lib/bridge/isolated-bridge.ts`](../../packages/embed/lib/bridge/isolated-bridge.ts) | createIsolatedBridge(...) - 유틸리티 함수 |
| `createMainWorldBridge` | [`packages/embed/lib/bridge/main-world-bridge.ts`](../../packages/embed/lib/bridge/main-world-bridge.ts) | createMainWorldBridge(...) - 유틸리티 함수 |
| `createPairingAutoWatch` | [`packages/embed/lib/chrome/pairing-auto.ts`](../../packages/embed/lib/chrome/pairing-auto.ts) | createPairingAutoWatch(...) - 유틸리티 함수 |
| `enableActionOpensSidePanel` | [`packages/embed/lib/chrome/sidepanel-action.ts`](../../packages/embed/lib/chrome/sidepanel-action.ts) | enableActionOpensSidePanel(...) - 툴바 action 클릭 시 SidePanel 을 열도록 동작을 설정한다. action 미선언·API 미지원 환경에서는 실패하며, 이는 best-effort 로 삼켜 Service Worker 기동을 막지 않는다. |
| `activeTabIdOf` | [`packages/embed/lib/chrome/tabs-activity.ts`](../../packages/embed/lib/chrome/tabs-activity.ts) | activeTabIdOf(...) - 유틸리티 함수 |
| `computeBackoffDelay` | [`packages/embed/lib/daemon-client/backoff.ts`](../../packages/embed/lib/daemon-client/backoff.ts) | computeBackoffDelay(...) - attempt(0부터) 번째 재연결 지연(ms). rand 는 [0, 1) 난수원(테스트 주입). |
| `createDaemonConnection` | [`packages/embed/lib/daemon-client/connection.ts`](../../packages/embed/lib/daemon-client/connection.ts) | createDaemonConnection(...) - 유틸리티 함수 |
| `wsProtocols` | [`packages/embed/lib/daemon-client/connection.ts`](../../packages/embed/lib/daemon-client/connection.ts) | wsProtocols(...) - 유틸리티 함수 |
| `wsUrl` | [`packages/embed/lib/daemon-client/connection.ts`](../../packages/embed/lib/daemon-client/connection.ts) | wsUrl(...) - 유틸리티 함수 |
| `daemonUrl` | [`packages/embed/lib/daemon-client/daemon-fetch.ts`](../../packages/embed/lib/daemon-client/daemon-fetch.ts) | daemonUrl(...) - 유틸리티 함수 |
| `isSafeDaemonPath` | [`packages/embed/lib/daemon-client/daemon-fetch.ts`](../../packages/embed/lib/daemon-client/daemon-fetch.ts) | isSafeDaemonPath(...) - `/`로 시작하는 절대 경로만 허용(`//host`·`@host` 등 authority 주입 차단). |
| `clearPairing` | [`packages/embed/lib/daemon-client/pairing-store.ts`](../../packages/embed/lib/daemon-client/pairing-store.ts) | clearPairing(...) - 유틸리티 함수 |
| `isPairing` | [`packages/embed/lib/daemon-client/pairing-store.ts`](../../packages/embed/lib/daemon-client/pairing-store.ts) | isPairing(...) - 유틸리티 함수 |
| `loadPairing` | [`packages/embed/lib/daemon-client/pairing-store.ts`](../../packages/embed/lib/daemon-client/pairing-store.ts) | loadPairing(...) - 유틸리티 함수 |
| `savePairing` | [`packages/embed/lib/daemon-client/pairing-store.ts`](../../packages/embed/lib/daemon-client/pairing-store.ts) | savePairing(...) - 유틸리티 함수 |
| `probeDaemon` | [`packages/embed/lib/daemon-client/probe.ts`](../../packages/embed/lib/daemon-client/probe.ts) | probeDaemon(...) - 유틸리티 함수 |
| `probePorts` | [`packages/embed/lib/daemon-client/probe.ts`](../../packages/embed/lib/daemon-client/probe.ts) | probePorts(...) - 마지막 성공 포트(유효할 때) → 49152~49161(중복 제외) 순서. |
| `computeSyncResolved` | [`packages/embed/lib/daemon-client/resync.ts`](../../packages/embed/lib/daemon-client/resync.ts) | computeSyncResolved(...) - 유틸리티 함수 |
| `missingFromPending` | [`packages/embed/lib/daemon-client/resync.ts`](../../packages/embed/lib/daemon-client/resync.ts) | missingFromPending(...) - pending/claimed 응답에 없는(=종결 후보) 로컬 ID 목록. |
| `createDebuggerAttachmentManager` | [`packages/embed/lib/debugger/attachment-manager.ts`](../../packages/embed/lib/debugger/attachment-manager.ts) | createDebuggerAttachmentManager(...) - 유틸리티 함수 |
| `reasonOfAttachError` | [`packages/embed/lib/debugger/chrome-api.ts`](../../packages/embed/lib/debugger/chrome-api.ts) | reasonOfAttachError(...) - DevTools·다른 디버거·Playwright CDP 점유는 충돌로 분류해 폴백 안내를 구분한다(E-05). |
| `createPreviewEmulationService` | [`packages/embed/lib/debugger/preview-emulation.ts`](../../packages/embed/lib/debugger/preview-emulation.ts) | createPreviewEmulationService(...) - 유틸리티 함수 |
| `collectChanges` | [`packages/embed/lib/diff/baseline.ts`](../../packages/embed/lib/diff/baseline.ts) | collectChanges(...) - edited(속성 → 사용자 입력값)에서 기준선과 다른 값만 CssDeclarationDiff 로 만든다. - 값이 비어 있으면 변경으로 보지 않는다. |
| `createBaseline` | [`packages/embed/lib/diff/baseline.ts`](../../packages/embed/lib/diff/baseline.ts) | createBaseline(...) - authored(before)가 있으면 그것을, 없으면 computed 값을 기준선으로 쓴다. |
| `buildDraft` | [`packages/embed/lib/diff/draft.ts`](../../packages/embed/lib/diff/draft.ts) | buildDraft(...) - 유틸리티 함수 |
| `keywordOptionsOf` | [`packages/embed/lib/diff/keyword-options.ts`](../../packages/embed/lib/diff/keyword-options.ts) | keywordOptionsOf(...) - 유틸리티 함수 |
| `parseRawDeclarations` | [`packages/embed/lib/diff/raw-css.ts`](../../packages/embed/lib/diff/raw-css.ts) | parseRawDeclarations(...) - `prop: value` 선언만 파싱한다. at-rule(`@…`)·선언 0건은 버린다. |
| `validateRawCss` | [`packages/embed/lib/diff/raw-css.ts`](../../packages/embed/lib/diff/raw-css.ts) | validateRawCss(...) - 단일 경계 판정. 선언 0건·at-rule 여부는 여기서 판단하지 않는다(전송 가능성은 draft 에서). |
| `sliderRangeOf` | [`packages/embed/lib/diff/slider-range.ts`](../../packages/embed/lib/diff/slider-range.ts) | sliderRangeOf(...) - 유틸리티 함수 |
| `tokenHintOf` | [`packages/embed/lib/diff/token-hint.ts`](../../packages/embed/lib/diff/token-hint.ts) | tokenHintOf(...) - 유틸리티 함수 |
| `applyUnit` | [`packages/embed/lib/diff/units.ts`](../../packages/embed/lib/diff/units.ts) | applyUnit(...) - 사용자 입력을 선택 단위의 최종 `after` 문자열로 만든다. px↔rem 은 입력에 붙은 단위를 근거로 환산하고, % 는 숫자 그대로 `%` 를 붙인다. |
| `parseNumeric` | [`packages/embed/lib/diff/units.ts`](../../packages/embed/lib/diff/units.ts) | parseNumeric(...) - 숫자(단위 접미 허용)를 파싱한다. 숫자가 아니면 null. |
| `parseNumericWithUnit` | [`packages/embed/lib/diff/units.ts`](../../packages/embed/lib/diff/units.ts) | parseNumericWithUnit(...) - 유틸리티 함수 |
| `pxToRem` | [`packages/embed/lib/diff/units.ts`](../../packages/embed/lib/diff/units.ts) | pxToRem(...) - root font-size 가 0 이하이면 환산하지 않고 원값을 유지한다(0 나눗셈 방지). |
| `remToPx` | [`packages/embed/lib/diff/units.ts`](../../packages/embed/lib/diff/units.ts) | remToPx(...) - 유틸리티 함수 |
| `buildUniqueSelector` | [`packages/embed/lib/document-target/build-unique-selector.ts`](../../packages/embed/lib/document-target/build-unique-selector.ts) | buildUniqueSelector(...) - 유틸리티 함수 |
| `collectDocumentTarget` | [`packages/embed/lib/document-target/collect-document-target.ts`](../../packages/embed/lib/document-target/collect-document-target.ts) | collectDocumentTarget(...) - 유틸리티 함수 |
| `collectStyleRules` | [`packages/embed/lib/document-target/collect-style-rules.ts`](../../packages/embed/lib/document-target/collect-style-rules.ts) | collectStyleRules(...) - 선택 요소에 매칭되는 원본 <style> 규칙(최대 DOCUMENT_TARGET_LIMITS.styleRules). `:hover` 등 상태 규칙은 미수집. |
| `isRuntimeInjectedStyle` | [`packages/embed/lib/document-target/collect-style-rules.ts`](../../packages/embed/lib/document-target/collect-style-rules.ts) | isRuntimeInjectedStyle(...) - 원본 HTML 에 없는 런타임 주입 <style>(자기 프리뷰·Shadow DOM·Tailwind CDN)이면 true. |
| `sourceStyleElements` | [`packages/embed/lib/document-target/collect-style-rules.ts`](../../packages/embed/lib/document-target/collect-style-rules.ts) | sourceStyleElements(...) - styleIndex 기준 목록 — 런타임 주입분을 제외한 문서 순서의 <style>. |
| `definitionLocationTextOf` | [`packages/embed/lib/edit-store/batch.ts`](../../packages/embed/lib/edit-store/batch.ts) | definitionLocationTextOf(...) - 유틸리티 함수 |
| `deleteChange` | [`packages/embed/lib/edit-store/batch.ts`](../../packages/embed/lib/edit-store/batch.ts) | deleteChange(...) - 유틸리티 함수 |
| `forceRelease` | [`packages/embed/lib/edit-store/batch.ts`](../../packages/embed/lib/edit-store/batch.ts) | forceRelease(...) - D-22 강제 해제 — 사용자 확인 1회 후 기존 POST /changes/release 를 호출한다. |
| `releaseChanges` | [`packages/embed/lib/edit-store/batch.ts`](../../packages/embed/lib/edit-store/batch.ts) | releaseChanges(...) - 유틸리티 함수 |
| `sendDrafts` | [`packages/embed/lib/edit-store/batch.ts`](../../packages/embed/lib/edit-store/batch.ts) | sendDrafts(...) - 현재 탭 draft 를 한 번에 전송하고, 응답을 clientChangeId → 데몬 id 로 재키잉한다. |
| `undoItem` | [`packages/embed/lib/edit-store/batch.ts`](../../packages/embed/lib/edit-store/batch.ts) | undoItem(...) - draft 는 로컬 삭제, pending 은 DELETE /changes/:id. claimed 는 잠금(E-10). |
| `createDaemonAdapter` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | createDaemonAdapter(...) - 유틸리티 함수 |
| `domMoveEditItemOf` | [`packages/embed/lib/edit-store/dom-move.ts`](../../packages/embed/lib/edit-store/dom-move.ts) | domMoveEditItemOf(...) - content 의 DOM_MOVE_COMMITTED 를 큐 항목으로 변환한다. `hiddenByUndo` 가 true 면 커밋 확정 전 Undo 된 이동으로, 숨김 항목(Redo 대상)으로만 기록한다(FR-09.4). |
| `domMoveShortcutOf` | [`packages/embed/lib/edit-store/dom-move.ts`](../../packages/embed/lib/edit-store/dom-move.ts) | domMoveShortcutOf(...) - 키 입력을 이동 Undo/Redo 단축키로 판정한다. 전송 중(FR-09.2)이거나 해당 카운트가 0 이면 null. 편집 가능한 포커스 대상 여부는 호출부가 먼저 거른다. |
| `originOfUrl` | [`packages/embed/lib/edit-store/dom-move.ts`](../../packages/embed/lib/edit-store/dom-move.ts) | originOfUrl(...) - 유틸리티 함수 |
| `draftFromContext` | [`packages/embed/lib/edit-store/draft-from-context.ts`](../../packages/embed/lib/edit-store/draft-from-context.ts) | draftFromContext(...) - 유틸리티 함수 |
| `createEditEffects` | [`packages/embed/lib/edit-store/effects.ts`](../../packages/embed/lib/edit-store/effects.ts) | createEditEffects(...) - 유틸리티 함수 |
| `editReducer` | [`packages/embed/lib/edit-store/reducer.ts`](../../packages/embed/lib/edit-store/reducer.ts) | editReducer(...) - 유틸리티 함수 |
| `resendOf` | [`packages/embed/lib/edit-store/resend-item.ts`](../../packages/embed/lib/edit-store/resend-item.ts) | resendOf(item) - unknownAfterSync 항목을 새 draft 로 복제(textChange 보존, textPhrase 제외) |
| `deriveTextItem` | [`packages/embed/lib/edit-store/state-items.ts`](../../packages/embed/lib/edit-store/state-items.ts) | deriveTextItem(item, textChange, changeId) - 대상 요소에서 text_change 초안 파생 |
| `savedTextItemOf` | [`packages/embed/lib/edit-store/state-items.ts`](../../packages/embed/lib/edit-store/state-items.ts) | savedTextItemOf(items, target, originalText?) - 같은 요소의 저장된 text_change 초안 조회 |
| `inspectTextTarget` | [`packages/embed/lib/preview/text-preview.ts`](../../packages/embed/lib/preview/text-preview.ts) | inspectTextTarget(element, options?) - 단일 텍스트 노드 검사·입력란/SVG/길이 검증·출처(list-data/unknown) 판정 |
| `applyTextPreview` | [`packages/embed/lib/preview/text-preview.ts`](../../packages/embed/lib/preview/text-preview.ts) | applyTextPreview(doc, options) - 텍스트 노드 data 미리보기 적용 및 외부 재렌더 감지 |
| `showSavedTextPreview` | [`packages/embed/lib/preview/text-preview.ts`](../../packages/embed/lib/preview/text-preview.ts) | showSavedTextPreview(doc, options) - 저장된 글자 변경을 화면에 표시 |
| `revertTextPreview` | [`packages/embed/lib/preview/text-preview.ts`](../../packages/embed/lib/preview/text-preview.ts) | revertTextPreview(doc, mode) - 조건부 글자 미리보기 복원(cancel/original) |
| `isTextPreviewActive` | [`packages/embed/lib/preview/text-preview.ts`](../../packages/embed/lib/preview/text-preview.ts) | isTextPreviewActive(doc) - 문서에 활성 글자 미리보기가 존재하는지 여부 반환 |
| `isTextPreviewIntact` | [`packages/embed/lib/preview/text-preview.ts`](../../packages/embed/lib/preview/text-preview.ts) | isTextPreviewIntact(doc, element?) - 활성 글자 미리보기의 DOM 연결·previewData 일치 여부 동기 판정 |
| `clearSavedTextPreview` | [`packages/embed/lib/preview/text-preview.ts`](../../packages/embed/lib/preview/text-preview.ts) | clearSavedTextPreview(doc) - 활성 글자 미리보기의 저장 기준선(savedData) 해제 |
| `readOriginalCoreText` | [`packages/embed/lib/preview/text-preview.ts`](../../packages/embed/lib/preview/text-preview.ts) | readOriginalCoreText(doc, element) - 미리보기 중에도 요소의 원래 핵심 글자 반환 |
| `parseTextRequest` | [`packages/embed/lib/text-request/parse-text-request.ts`](../../packages/embed/lib/text-request/parse-text-request.ts) | parseTextRequest(input) - 따옴표 글자 변경 구절 분리·조건/안전/길이 검증 순수 파서 |
| `textPhraseOf` | [`packages/embed/lib/text-request/parse-text-request.ts`](../../packages/embed/lib/text-request/parse-text-request.ts) | textPhraseOf(input) - 입력란 미확정 글자 구절 추출(전송 차단용) |
| `matchesCurrentText` | [`packages/embed/lib/text-request/parse-text-request.ts`](../../packages/embed/lib/text-request/parse-text-request.ts) | matchesCurrentText(expected, current, quoted) - 대소문자 구분·공백 정규화 현재 글자 비교 |
| `canResetTab` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | canResetTab(...) - Reset 은 현재 탭 draft 만 정리한다(§6.6). |
| `canUndoItem` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | canUndoItem(...) - claimed 는 Undo 잠금. draft(로컬 삭제)·pending(DELETE)만 가능. |
| `hasDomMoveHistory` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | hasDomMoveHistory(...) - Reset 대상 탭에 content 측 DOM 이동 히스토리가 남아 있을 수 있는지 판정한다. Undo 로 숨겨진 dom_move draft 도 Redo 대상이므로 포함하고, 탭별 카운트도 함께 본다. |
| `idOf` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | idOf(...) - 서버 id 가 있으면 그것을, 없으면 로컬 changeId 를 항목 식별자로 쓴다. |
| `matches` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | matches(...) - 식별자 일치 + (tabId 지정 시) 같은 탭 항목인지 판정한다. |
| `selectDraftsOfTab` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | selectDraftsOfTab(...) - 유틸리티 함수 |
| `selectImpact` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | selectImpact(...) - `함께 바뀌는 요소: N개` / 상한 초과 시 `N개 이상`. 영향이 1개 이하면 null. |
| `selectMoveEditLocked` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | selectMoveEditLocked(...) - FR-09.2 — 전송 중에는 dom_move Undo·Redo·개별 삭제·Reset 을 잠근다. |
| `selectMoveHistory` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | selectMoveHistory(...) - FR-09.3 — 탭별 이동 히스토리 카운트(기본: 활성 탭, 기록 없으면 0). |
| `selectPseudoState` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | selectPseudoState(...) - 유틸리티 함수 |
| `selectSendBlockReason` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | selectSendBlockReason(...) - 메모 단독(changes·rawCss·styleRequest 모두 없음)·rawCss 거부·instanceCount >= 2 미확인 항목은 전송 불가(E-09·E-08·FR-05). |
| `selectSendable` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | selectSendable(...) - 유틸리티 함수 |
| `selectVisibleItems` | [`packages/embed/lib/edit-store/selectors.ts`](../../packages/embed/lib/edit-store/selectors.ts) | selectVisibleItems(...) - 유틸리티 함수 |
| `draftInputOf` | [`packages/embed/lib/edit-store/types.ts`](../../packages/embed/lib/edit-store/types.ts) | draftInputOf(...) - EditItem → POST /changes 요청 항목. clientChangeId 는 로컬 changeId 를 그대로 싣는다. |
| `AUTH_FAILED_MESSAGE` | [`packages/embed/lib/error-messages.ts`](../../packages/embed/lib/error-messages.ts) | AUTH_FAILED_MESSAGE - 데몬 인증 실패 안내 문장(다음 행동·초안 손실 포함). |
| `CHECK_CONNECTION` | [`packages/embed/lib/error-messages.ts`](../../packages/embed/lib/error-messages.ts) | CHECK_CONNECTION - "패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤". 다시 할 행동 앞에 붙인다. |
| `RELOAD_LOSES_DRAFTS` | [`packages/embed/lib/error-messages.ts`](../../packages/embed/lib/error-messages.ts) | RELOAD_LOSES_DRAFTS - 새로고침을 권하는 문구에 붙이는 초안 손실 안내. |
| `parseStack` | [`packages/embed/lib/fiber/debug-stack-parser.ts`](../../packages/embed/lib/fiber/debug-stack-parser.ts) | parseStack(...) - 유틸리티 함수 |
| `pickClientUserFrame` | [`packages/embed/lib/fiber/debug-stack-parser.ts`](../../packages/embed/lib/fiber/debug-stack-parser.ts) | pickClientUserFrame(...) - react-dom·jsx-dev-runtime·node_modules·프레임워크 청크·RSC 서버 프레임을 제외한 첫 클라이언트 사용자 프레임. |
| `pickUserFrame` | [`packages/embed/lib/fiber/debug-stack-parser.ts`](../../packages/embed/lib/fiber/debug-stack-parser.ts) | pickUserFrame(...) - 첫 사용자 프레임 — 클라이언트 사용자 프레임 우선(E-07), 없으면 래퍼 내부가 라이브러리가 아닌 첫 RSC 서버 프레임(FR-03). 서버 프레임의 url 은 원문(`about://React/Server/...`) 그대로 반환한다(데몬 역매핑 입력). |
| `stackTextOf` | [`packages/embed/lib/fiber/debug-stack-parser.ts`](../../packages/embed/lib/fiber/debug-stack-parser.ts) | stackTextOf(...) - Error 객체 또는 스택 문자열에서 스택 텍스트를 얻는다. |
| `stripServerFrameWrapper` | [`packages/embed/lib/fiber/debug-stack-parser.ts`](../../packages/embed/lib/fiber/debug-stack-parser.ts) | stripServerFrameWrapper(...) - RSC 서버 프레임 래퍼를 벗긴 내부 URL(라이브러리 판정용). 래퍼가 없으면 그대로. |
| `findFiber` | [`packages/embed/lib/fiber/find-fiber.ts`](../../packages/embed/lib/fiber/find-fiber.ts) | findFiber(...) - 클릭 요소에서 parentElement 로 상승하며 첫 Fiber 키를 찾는다. 없으면 null(E-01). |
| `firstHostElementOf` | [`packages/embed/lib/fiber/find-host-element.ts`](../../packages/embed/lib/fiber/find-host-element.ts) | firstHostElementOf(...) - composite Fiber 아래 첫 호스트 DOM 요소(컴포넌트 루트). 읽기 전용 DFS. |
| `isElementLike` | [`packages/embed/lib/fiber/find-host-element.ts`](../../packages/embed/lib/fiber/find-host-element.ts) | isElementLike(...) - 유틸리티 함수 |
| `componentNameOf` | [`packages/embed/lib/fiber/resolve-react-target.ts`](../../packages/embed/lib/fiber/resolve-react-target.ts) | componentNameOf(...) - 컴포넌트(composite) 이름. 호스트 요소(type 이 문자열)는 null. |
| `defaultDevtoolsHook` | [`packages/embed/lib/fiber/resolve-react-target.ts`](../../packages/embed/lib/fiber/resolve-react-target.ts) | defaultDevtoolsHook(...) - 유틸리티 함수 |
| `locationOfFiber` | [`packages/embed/lib/fiber/resolve-react-target.ts`](../../packages/embed/lib/fiber/resolve-react-target.ts) | locationOfFiber(...) - 한 Fiber(=JSX 요소 생성 지점)의 소스 위치. |
| `ownerOf` | [`packages/embed/lib/fiber/resolve-react-target.ts`](../../packages/embed/lib/fiber/resolve-react-target.ts) | ownerOf(...) - 렌더링한 owner. _debugOwner 가 없으면 return 경로의 가장 가까운 composite 로 근사한다. |
| `reactVersionOf` | [`packages/embed/lib/fiber/resolve-react-target.ts`](../../packages/embed/lib/fiber/resolve-react-target.ts) | reactVersionOf(...) - `__REACT_DEVTOOLS_GLOBAL_HOOK__.renderers` 가 있을 때만 버전을 얻는다. |
| `resolveReactTarget` | [`packages/embed/lib/fiber/resolve-react-target.ts`](../../packages/embed/lib/fiber/resolve-react-target.ts) | resolveReactTarget(...) - 유틸리티 함수 |
| `isLibraryPath` | [`packages/embed/lib/fiber/user-code-heuristic.ts`](../../packages/embed/lib/fiber/user-code-heuristic.ts) | isLibraryPath(...) - 번들·소스 경로가 서드파티 라이브러리(node_modules·프레임워크 청크) 경로이면 true. 빈 문자열은 false. |
| `collectFingerprint` | [`packages/embed/lib/fingerprint/collect-fingerprint.ts`](../../packages/embed/lib/fingerprint/collect-fingerprint.ts) | collectFingerprint(...) - 유틸리티 함수 |
| `isHashedClassToken` | [`packages/embed/lib/fingerprint/collect-fingerprint.ts`](../../packages/embed/lib/fingerprint/collect-fingerprint.ts) | isHashedClassToken(...) - 빌드·런타임이 생성한 해시 클래스이면 true(소스에 문자 그대로 존재하지 않음). |
| `staticClassTokensOf` | [`packages/embed/lib/fingerprint/collect-fingerprint.ts`](../../packages/embed/lib/fingerprint/collect-fingerprint.ts) | staticClassTokensOf(...) - 유틸리티 함수 |
| `textSnippetOf` | [`packages/embed/lib/fingerprint/collect-fingerprint.ts`](../../packages/embed/lib/fingerprint/collect-fingerprint.ts) | textSnippetOf(...) - 유틸리티 함수 |
| `createForceHoverSession` | [`packages/embed/lib/hover-pin/chrome-debugger.ts`](../../packages/embed/lib/hover-pin/chrome-debugger.ts) | createForceHoverSession(...) - 유틸리티 함수 |
| `decideHoverPinMode` | [`packages/embed/lib/hover-pin/mode.ts`](../../packages/embed/lib/hover-pin/mode.ts) | decideHoverPinMode(...) - 유틸리티 함수 |
| `fallbackBadgeText` | [`packages/embed/lib/hover-pin/mode.ts`](../../packages/embed/lib/hover-pin/mode.ts) | fallbackBadgeText(...) - E-05 — 폴백 사유를 사용자 안내 배지 문구로 변환한다(토큰·URL 등 민감 정보 없음). |
| `fallbackReasonFromDetach` | [`packages/embed/lib/hover-pin/mode.ts`](../../packages/embed/lib/hover-pin/mode.ts) | fallbackReasonFromDetach(...) - chrome.debugger.onDetach reason → 폴백 사유. 사용자 취소도 조용히 폴백한다(E-05). |
| `applyForceHover` | [`packages/embed/lib/hover-pin/stylesheet-clone.ts`](../../packages/embed/lib/hover-pin/stylesheet-clone.ts) | applyForceHover(...) - 대상 요소에 `data-cp-force-hover` 를 부여/제거한다(NFR-04). |
| `clearForceHovers` | [`packages/embed/lib/hover-pin/stylesheet-clone.ts`](../../packages/embed/lib/hover-pin/stylesheet-clone.ts) | clearForceHovers(...) - 이전 토글의 강제 hover 속성을 모두 제거한다(한 번에 한 대상만 고정). |
| `cloneHoverRules` | [`packages/embed/lib/hover-pin/stylesheet-clone.ts`](../../packages/embed/lib/hover-pin/stylesheet-clone.ts) | cloneHoverRules(...) - `:hover` 규칙을 `[data-cp-force-hover="true"]` 로 치환 복제한다. - 자기 프리뷰 `<style>`·Shadow DOM 시트는 제외한다(NFR-04). |
| `newChangeId` | [`packages/embed/lib/ids/uuid.ts`](../../packages/embed/lib/ids/uuid.ts) | newChangeId(...) - 로컬 changeId 생성. 서버 재키잉 전 프리뷰 Map 키로 쓰인다(B-01). clientChangeId 로도 쓰여 UUID v4 를 보장한다. |
| `newId` | [`packages/embed/lib/ids/uuid.ts`](../../packages/embed/lib/ids/uuid.ts) | newId(...) - crypto.randomUUID 우선 id 생성. 미지원 환경은 `${prefix}-${시간36진}-${suffix}` 폴백. `fallbackSuffix` 를 생략하면 8자리 16진 난수를 쓴다. |
| `uuidV4` | [`packages/embed/lib/ids/uuid.ts`](../../packages/embed/lib/ids/uuid.ts) | uuidV4(...) - FR-09.5 — 항상 RFC 4122 UUID v4 형식을 반환한다. crypto.randomUUID → crypto.getRandomValues → Math.random 순으로 폴백한다(비보안 컨텍스트 대응). |
| `isFiniteNumber` | [`packages/embed/lib/is-record.ts`](../../packages/embed/lib/is-record.ts) | isFiniteNumber(...) - 유틸리티 함수 |
| `isInteger` | [`packages/embed/lib/is-record.ts`](../../packages/embed/lib/is-record.ts) | isInteger(...) - 유틸리티 함수 |
| `isNonEmptyString` | [`packages/embed/lib/is-record.ts`](../../packages/embed/lib/is-record.ts) | isNonEmptyString(...) - 유틸리티 함수 |
| `isRecord` | [`packages/embed/lib/is-record.ts`](../../packages/embed/lib/is-record.ts) | isRecord(...) - non-null object 판정(배열 포함). 배열 제외가 필요하면 호출처에서 `Array.isArray`로 거른다. |
| `authoredTokenOf` | [`packages/embed/lib/main-world/css-variables.ts`](../../packages/embed/lib/main-world/css-variables.ts) | authoredTokenOf(...) - authored 선언 원문이 `var(--x)` 참조일 때만 토큰을 부착한다(리터럴 동등성은 힌트 전용). |
| `collectCssVariables` | [`packages/embed/lib/main-world/css-variables.ts`](../../packages/embed/lib/main-world/css-variables.ts) | collectCssVariables(...) - 유틸리티 함수 |
| `matchDesignToken` | [`packages/embed/lib/main-world/css-variables.ts`](../../packages/embed/lib/main-world/css-variables.ts) | matchDesignToken(...) - 선언 값이 기존 토큰(`var(--x)`) 또는 토큰 값과 일치하면 힌트를 만든다. |
| `readStyleDeclarations` | [`packages/embed/lib/main-world/css-variables.ts`](../../packages/embed/lib/main-world/css-variables.ts) | readStyleDeclarations(...) - CSSRuleLike 의 선언 목록. CSSStyleDeclaration 을 우선 사용하고 실패 시 cssText 를 파싱한다. |
| `tokenHintOf` | [`packages/embed/lib/main-world/css-variables.ts`](../../packages/embed/lib/main-world/css-variables.ts) | tokenHintOf(...) - 편집 패널 토큰 사용 힌트(없으면 null). |
| `collectAuthoredDeclarations` | [`packages/embed/lib/main-world/edit-context.ts`](../../packages/embed/lib/main-world/edit-context.ts) | collectAuthoredDeclarations(...) - 대상 요소에 선언된 authored 값(원문). 선언이 없으면 빈 배열 — before 는 호출부에서 null 로 해석한다. |
| `collectEditContext` | [`packages/embed/lib/main-world/edit-context.ts`](../../packages/embed/lib/main-world/edit-context.ts) | collectEditContext(...) - 유틸리티 함수 |
| `detectColorScheme` | [`packages/embed/lib/main-world/edit-context.ts`](../../packages/embed/lib/main-world/edit-context.ts) | detectColorScheme(...) - 4단 판정: html.dark → [data-theme="dark"] → color-scheme → prefers-color-scheme. |
| `rootFontSizeOf` | [`packages/embed/lib/main-world/edit-context.ts`](../../packages/embed/lib/main-world/edit-context.ts) | rootFontSizeOf(...) - E-12 — root font-size(px). strip 단위 파싱 실패·0 이하면 16px 로 폴백한다. |
| `ascendHostRoot` | [`packages/embed/lib/main-world/fiber-tree.ts`](../../packages/embed/lib/main-world/fiber-tree.ts) | ascendHostRoot(...) - Fiber 에서 HostRoot(tag 3)까지 상승. |
| `collectMountedInstances` | [`packages/embed/lib/main-world/fiber-tree.ts`](../../packages/embed/lib/main-world/fiber-tree.ts) | collectMountedInstances(...) - HostRoot 하위 전체를 순회해 (sourceKey, typeKey) 를 함께 가진 컴포넌트 Fiber 를 수집한다. |
| `collectMountedInstancesFromRoots` | [`packages/embed/lib/main-world/fiber-tree.ts`](../../packages/embed/lib/main-world/fiber-tree.ts) | collectMountedInstancesFromRoots(...) - NFR-02 — 여러 React 루트(HostRoot)를 하나의 방문 예산(기본 20000)으로 합산 순회한다. 루트별 상한을 따로 주면 전체 비용이 루트 수만큼 늘어나므로 방문 수를 공유한다. |
| `countInstancesBySourceKey` | [`packages/embed/lib/main-world/fiber-tree.ts`](../../packages/embed/lib/main-world/fiber-tree.ts) | countInstancesBySourceKey(...) - 유틸리티 함수 |
| `hostRootsOf` | [`packages/embed/lib/main-world/fiber-tree.ts`](../../packages/embed/lib/main-world/fiber-tree.ts) | hostRootsOf(...) - 문서 내 활성 React 루트(다중 루트 포함). DOM 스캔은 요소 수 상한으로 제한한다. |
| `instancesOfType` | [`packages/embed/lib/main-world/fiber-tree.ts`](../../packages/embed/lib/main-world/fiber-tree.ts) | instancesOfType(...) - 유틸리티 함수 |
| `nearestComponentOf` | [`packages/embed/lib/main-world/fiber-tree.ts`](../../packages/embed/lib/main-world/fiber-tree.ts) | nearestComponentOf(...) - 클릭 요소에서 가장 가까운 composite 컴포넌트(사용자 코드 스냅 대상). |
| `firstPageElementOf` | [`packages/embed/lib/main-world/install.ts`](../../packages/embed/lib/main-world/install.ts) | firstPageElementOf(...) - hit-test 후보 중 자기 요소를 제외한 첫 페이지 요소. |
| `installMainWorldCollector` | [`packages/embed/lib/main-world/install.ts`](../../packages/embed/lib/main-world/install.ts) | installMainWorldCollector(...) - 유틸리티 함수 |
| `isOwnCollectorElement` | [`packages/embed/lib/main-world/install.ts`](../../packages/embed/lib/main-world/install.ts) | isOwnCollectorElement(...) - Overlay host·프리뷰 style 등 자기 요소인지 판정한다(FR-15 — Overlay 열림 중 자기 적중 방지). |
| `layerElementOf` | [`packages/embed/lib/main-world/layer-target.ts`](../../packages/embed/lib/main-world/layer-target.ts) | layerElementOf(...) - layerIndex 컴포넌트가 렌더링한 첫 호스트 요소. 없으면 null. |
| `ownerAtLayer` | [`packages/embed/lib/main-world/layer-target.ts`](../../packages/embed/lib/main-world/layer-target.ts) | ownerAtLayer(...) - Pick Fiber 에서 owner 체인을 layerIndex 만큼 상승한다(0 = 가장 가까운 owner). |
| `collectPortalBoundaries` | [`packages/embed/lib/main-world/portal.ts`](../../packages/embed/lib/main-world/portal.ts) | collectPortalBoundaries(...) - 유틸리티 함수 |
| `componentTokenOf` | [`packages/embed/lib/main-world/source-key.ts`](../../packages/embed/lib/main-world/source-key.ts) | componentTokenOf(...) - component 토큰: 동일 Fiber type 1개. |
| `hash12` | [`packages/embed/lib/main-world/source-key.ts`](../../packages/embed/lib/main-world/source-key.ts) | hash12(...) - FNV-1a 변형 2회 → 12자 hex. 토큰 충돌 확률을 낮추면서 결정적이다. |
| `mountTokenOf` | [`packages/embed/lib/main-world/source-key.ts`](../../packages/embed/lib/main-world/source-key.ts) | mountTokenOf(...) - instance 토큰: 동일 소스 키의 ordinal 번째 마운트 인스턴스. |
| `sourceKeyOfFiber` | [`packages/embed/lib/main-world/source-key.ts`](../../packages/embed/lib/main-world/source-key.ts) | sourceKeyOfFiber(...) - 한 Fiber 의 원시 소스 키. `_debugSource` → `_debugStack` 순. |
| `typeKeyOf` | [`packages/embed/lib/main-world/source-key.ts`](../../packages/embed/lib/main-world/source-key.ts) | typeKeyOf(...) - component scope 타깃팅용 type 키. 함수/객체 type 이 아니면 null. |
| `clearMountStamps` | [`packages/embed/lib/main-world/stamp.ts`](../../packages/embed/lib/main-world/stamp.ts) | clearMountStamps(...) - 이전 Pick 이 남긴 스탬프 제거(NFR-04 — 해제 시 data-cp-* 제거). |
| `stampTargetKeys` | [`packages/embed/lib/main-world/stamp.ts`](../../packages/embed/lib/main-world/stamp.ts) | stampTargetKeys(...) - instance: 동일 호출부(sourceKey) 마운트 인스턴스 전부에 순번 토큰. component: 동일 Fiber type 인스턴스 전부에 단일 토큰. |
| `collectStyleProps` | [`packages/embed/lib/main-world/style-props.ts`](../../packages/embed/lib/main-world/style-props.ts) | collectStyleProps(...) - 유틸리티 함수 |
| `createFeatureListener` | [`packages/embed/lib/messages/background-router.ts`](../../packages/embed/lib/messages/background-router.ts) | createFeatureListener(...) - chrome.runtime.onMessage 리스너 어댑터. 항상 false 를 반환해 sendResponse 채널을 잡지 않는다 (① 리스너가 응답을 소유하는 메시지를 방해하지 않기 위함). |
| `createFeatureRouter` | [`packages/embed/lib/messages/background-router.ts`](../../packages/embed/lib/messages/background-router.ts) | createFeatureRouter(...) - 유틸리티 함수 |
| `isExtensionPageSender` | [`packages/embed/lib/messages/background-router.ts`](../../packages/embed/lib/messages/background-router.ts) | isExtensionPageSender(...) - INT-20261206-005147 FR-08·E-08 — 확장 페이지 발신 판정. SidePanel 은 sender.tab 이 없고, sender.tab 이 있는 확장 페이지는 sender.url 이 확장 origin 이다. |
| `onDebuggerDetach` | [`packages/embed/lib/messages/background-router.ts`](../../packages/embed/lib/messages/background-router.ts) | onDebuggerDetach(...) - chrome.debugger.onDetach → ② 폴백 정리. |
| `onTabRemoved` | [`packages/embed/lib/messages/background-router.ts`](../../packages/embed/lib/messages/background-router.ts) | onTabRemoved(...) - chrome.tabs.onRemoved → ② 탭 상태 정리. |
| `onTabUpdated` | [`packages/embed/lib/messages/background-router.ts`](../../packages/embed/lib/messages/background-router.ts) | onTabUpdated(...) - chrome.tabs.onUpdated — status 'loading' 또는 url 변경(문서 이동) 시 네비게이션 정리를 트리거한다. |
| `createBridgeChannel` | [`packages/embed/lib/messages/bridge.ts`](../../packages/embed/lib/messages/bridge.ts) | createBridgeChannel(...) - 유틸리티 함수 |
| `postBridgeMessage` | [`packages/embed/lib/messages/bridge.ts`](../../packages/embed/lib/messages/bridge.ts) | postBridgeMessage(...) - nonce 가 확정된 뒤에만 전송한다(확정 전 메시지는 폐기). |
| `createContentRouter` | [`packages/embed/lib/messages/content-router.ts`](../../packages/embed/lib/messages/content-router.ts) | createContentRouter(...) - 유틸리티 함수 |
| `installContentFeatures` | [`packages/embed/lib/messages/install-content.ts`](../../packages/embed/lib/messages/install-content.ts) | installContentFeatures(...) - 유틸리티 함수 |
| `fireAndForget` | [`packages/embed/lib/messages/runtime.ts`](../../packages/embed/lib/messages/runtime.ts) | fireAndForget(...) - 동기 throw(확장 컨텍스트 종료 등)와 비동기 거부를 모두 삼키는 fire-and-forget 호출. |
| `swallow` | [`packages/embed/lib/messages/runtime.ts`](../../packages/embed/lib/messages/runtime.ts) | swallow(...) - fire-and-forget 포워딩용 — 실패해도 다음 메시지 처리에 영향을 주지 않는다. |
| `parseAgentPreviewClear` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseAgentPreviewClear(...) - 유틸리티 함수 |
| `parseAgentPreviewResult` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseAgentPreviewResult(...) - 유틸리티 함수 |
| `parseAgentPreviewSet` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseAgentPreviewSet(...) - 유틸리티 함수 |
| `parseDomMoveClearHistory` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseDomMoveClearHistory(...) - 유틸리티 함수 |
| `parseDomMoveCommitted` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseDomMoveCommitted(...) - 유틸리티 함수 |
| `parseDomMoveHistoryUpdated` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseDomMoveHistoryUpdated(...) - 유틸리티 함수 |
| `parseDomMoveModeSet` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseDomMoveModeSet(...) - 유틸리티 함수 |
| `parseDomMoveModeState` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseDomMoveModeState(...) - 유틸리티 함수 |
| `parseDomMoveRedo` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseDomMoveRedo(...) - 유틸리티 함수 |
| `parseDomMoveResolveRequest` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseDomMoveResolveRequest(...) - 유틸리티 함수 |
| `parseDomMoveResolveResult` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseDomMoveResolveResult(...) - 유틸리티 함수 |
| `parseDomMoveRevertItem` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseDomMoveRevertItem(...) - 유틸리티 함수 |
| `parseDomMoveUndo` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseDomMoveUndo(...) - 유틸리티 함수 |
| `parseEditContextBridgeRequest` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseEditContextBridgeRequest(...) - 유틸리티 함수 |
| `parseEditContextErrorResult` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseEditContextErrorResult(...) - 유틸리티 함수 |
| `parseEditContextRequest` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseEditContextRequest(...) - 유틸리티 함수 |
| `parseEditContextResult` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseEditContextResult(...) - 유틸리티 함수 |
| `parseHighlight2DNode` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseHighlight2DNode(...) - 유틸리티 함수 |
| `parseInlineStylePreviewClear` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseInlineStylePreviewClear(...) - 유틸리티 함수 |
| `parseInlineStylePreviewResult` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseInlineStylePreviewResult(...) - 유틸리티 함수 |
| `parseInlineStylePreviewSet` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseInlineStylePreviewSet(...) - 유틸리티 함수 |
| `parseLayerStackRequest` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseLayerStackRequest(...) - 유틸리티 함수 |
| `parseLayerStackResult` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseLayerStackResult(...) - 유틸리티 함수 |
| `parseOverlayPickMode` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseOverlayPickMode(...) - 유틸리티 함수 |
| `parsePickState` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parsePickState(...) - 유틸리티 함수 |
| `parsePreviewEmulationResult` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parsePreviewEmulationResult(...) - 유틸리티 함수 |
| `parsePreviewRekey` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parsePreviewRekey(...) - 유틸리티 함수 |
| `parsePreviewRemoveItem` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parsePreviewRemoveItem(...) - 유틸리티 함수 |
| `parsePreviewResetTab` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parsePreviewResetTab(...) - 유틸리티 함수 |
| `parsePreviewSet` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parsePreviewSet(...) - 유틸리티 함수 |
| `parsePreviewSetResult` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parsePreviewSetResult(...) - 유틸리티 함수 |
| `parsePreviewToggleItem` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parsePreviewToggleItem(...) - 유틸리티 함수 |
| `parseSetHoverPin` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseSetHoverPin(...) - 유틸리티 함수 |
| `parseSetHoverPinResult` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseSetHoverPinResult(...) - 유틸리티 함수 |
| `parseSetPreviewEmulation` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseSetPreviewEmulation(...) - 유틸리티 함수 |
| `parseStylePreviewContextRequest` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseStylePreviewContextRequest(...) - 유틸리티 함수 |
| `parseStylePreviewContextResult` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | parseStylePreviewContextResult(...) - 컨텍스트 본문은 같은 창의 수집기가 만들고 데몬이 스키마로 검증하므로 여기서는 형태만 확인한다. |
| `createPickController` | [`packages/embed/lib/overlay/controller.ts`](../../packages/embed/lib/overlay/controller.ts) | createPickController(...) - 유틸리티 함수 |
| `createDomMoveController` | [`packages/embed/lib/overlay/dom-move-controller.ts`](../../packages/embed/lib/overlay/dom-move-controller.ts) | createDomMoveController(...) - 유틸리티 함수 |
| `createDomMoveHistory` | [`packages/embed/lib/overlay/dom-move-history.ts`](../../packages/embed/lib/overlay/dom-move-history.ts) | createDomMoveHistory(...) - 유틸리티 함수 |
| `createDropIndicator` | [`packages/embed/lib/overlay/drop-indicator.ts`](../../packages/embed/lib/overlay/drop-indicator.ts) | createDropIndicator(...) - 유틸리티 함수 |
| `createHighlight` | [`packages/embed/lib/overlay/highlight.ts`](../../packages/embed/lib/overlay/highlight.ts) | createHighlight(...) - 유틸리티 함수 |
| `createOverlayHost` | [`packages/embed/lib/overlay/host.ts`](../../packages/embed/lib/overlay/host.ts) | createOverlayHost(...) - 유틸리티 함수 |
| `createLayerMenu` | [`packages/embed/lib/overlay/layer-menu.ts`](../../packages/embed/lib/overlay/layer-menu.ts) | createLayerMenu(...) - 유틸리티 함수 |
| `isOwnOverlayElement` | [`packages/embed/lib/overlay/pick-guard.ts`](../../packages/embed/lib/overlay/pick-guard.ts) | isOwnOverlayElement(...) - 유틸리티 함수 |
| `readPairToken` | [`packages/embed/lib/pairing/read-pair-token.ts`](../../packages/embed/lib/pairing/read-pair-token.ts) | readPairToken(...) - 유틸리티 함수 |
| `isLayerSelection` | [`packages/embed/lib/pick/layer-selection.ts`](../../packages/embed/lib/pick/layer-selection.ts) | isLayerSelection(...) - 유틸리티 함수 |
| `resolveLayerTarget` | [`packages/embed/lib/pick/layer-selection.ts`](../../packages/embed/lib/pick/layer-selection.ts) | resolveLayerTarget(...) - 유틸리티 함수 |
| `isPickRequestPayload` | [`packages/embed/lib/pick/run-pick.ts`](../../packages/embed/lib/pick/run-pick.ts) | isPickRequestPayload(...) - 유틸리티 함수 |
| `isPickResultPayload` | [`packages/embed/lib/pick/run-pick.ts`](../../packages/embed/lib/pick/run-pick.ts) | isPickResultPayload(...) - ISOLATED 수신 측 검증(MAIN world 는 페이지와 같은 신뢰 수준이므로 스키마로 재검증한다). |
| `pickedElementOf` | [`packages/embed/lib/pick/picked-element.ts`](../../packages/embed/lib/pick/picked-element.ts) | pickedElementOf(doc, pickId) - 문서당 마지막으로 기록한 선택 요소를 pickId 일치 시 반환한다 |
| `rememberPickedElement` | [`packages/embed/lib/pick/picked-element.ts`](../../packages/embed/lib/pick/picked-element.ts) | rememberPickedElement(doc, picked) - 편집 정보 요청에서 정한 선택 요소를 문서당 마지막 1건만 WeakMap에 기록한다 |
| `runPick` | [`packages/embed/lib/pick/run-pick.ts`](../../packages/embed/lib/pick/run-pick.ts) | runPick(...) - 유틸리티 함수 |
| `numberRangeOf` | [`packages/embed/lib/plain-controls/catalog.ts`](../../packages/embed/lib/plain-controls/catalog.ts) | numberRangeOf(...) - 수치 컨트롤의 입력 범위·단위(그림자·토글은 null). |
| `activeGroupOf` | [`packages/embed/lib/plain-controls/derive.ts`](../../packages/embed/lib/plain-controls/derive.ts) | activeGroupOf(...) - 매칭 최다 그룹(동률은 PLAYGROUND_TARGET_GROUPS 순서), 전부 0이면 null. |
| `groupMatchCountsOf` | [`packages/embed/lib/plain-controls/derive.ts`](../../packages/embed/lib/plain-controls/derive.ts) | groupMatchCountsOf(...) - 그룹별로 baseline 에 매칭된 컨트롤 수. |
| `isPlainControlMatched` | [`packages/embed/lib/plain-controls/derive.ts`](../../packages/embed/lib/plain-controls/derive.ts) | isPlainControlMatched(...) - authored 선언이 하나라도 있는 컨트롤만 노출한다(D-02). |
| `matchedGroupsOf` | [`packages/embed/lib/plain-controls/derive.ts`](../../packages/embed/lib/plain-controls/derive.ts) | matchedGroupsOf(...) - 매칭 ≥1 그룹만 고정 순서(card → field → action)로 돌려준다. |
| `plainPropertyOf` | [`packages/embed/lib/plain-controls/derive.ts`](../../packages/embed/lib/plain-controls/derive.ts) | plainPropertyOf(...) - 쓰기 대상 속성 — baseline 에 있는 첫 후보, 없으면 1순위(신규 추가). |
| `plainRawValueOf` | [`packages/embed/lib/plain-controls/derive.ts`](../../packages/embed/lib/plain-controls/derive.ts) | plainRawValueOf(...) - 대상 속성의 원문 값(편집값 우선, 빈 편집값은 미편집으로 본다). |
| `plainValuesOf` | [`packages/embed/lib/plain-controls/derive.ts`](../../packages/embed/lib/plain-controls/derive.ts) | plainValuesOf(...) - 그룹에 노출할 컨트롤의 유효값(미매칭 컨트롤은 제외 — D-02). |
| `borderEditValueOf` | [`packages/embed/lib/plain-controls/draft-patch.ts`](../../packages/embed/lib/plain-controls/draft-patch.ts) | borderEditValueOf(...) - 테두리 표시 값 — 쓰기 대상이 `border-width` longhand 면 유효한 숫자(1px/0)를 쓴다 (`border-width: none` 은 무효 선언이라 프리뷰·데몬에 반영되지 않는다). |
| `fullWidthEditValueOf` | [`packages/embed/lib/plain-controls/draft-patch.ts`](../../packages/embed/lib/plain-controls/draft-patch.ts) | fullWidthEditValueOf(...) - 버튼 전체 폭 값. |
| `patchOfPlainChange` | [`packages/embed/lib/plain-controls/draft-patch.ts`](../../packages/embed/lib/plain-controls/draft-patch.ts) | patchOfPlainChange(...) - 유틸리티 함수 |
| `editPromptGroupsOf` | [`packages/embed/lib/plain-controls/generate-edit-prompt.ts`](../../packages/embed/lib/plain-controls/generate-edit-prompt.ts) | editPromptGroupsOf(...) - 변경된(changedProperties 에 속한) 컨트롤의 유효값을 카드 → 필드 → 버튼·링크 순으로 모은다. 미변경·원복 컨트롤은 제외한다. 같은 CSS 속성은 앞 그룹 1회만 남기고(border-radius·width 중복 해소), 값 도출 불가 라인은 뺀다. |
| `editPromptOf` | [`packages/embed/lib/plain-controls/generate-edit-prompt.ts`](../../packages/embed/lib/plain-controls/generate-edit-prompt.ts) | editPromptOf(...) - baseline(+편집값)에서 바로 프롬프트를 만든다 — 변경 0건·요청 없음이면 빈 문자열. |
| `generateEditPrompt` | [`packages/embed/lib/plain-controls/generate-edit-prompt.ts`](../../packages/embed/lib/plain-controls/generate-edit-prompt.ts) | generateEditPrompt(...) - 유틸리티 함수 |
| `isLabelModeLabel` | [`packages/embed/lib/playground/catalog.ts`](../../packages/embed/lib/playground/catalog.ts) | isLabelModeLabel(...) - 유틸리티 함수 |
| `isLinkLayoutLabel` | [`packages/embed/lib/playground/catalog.ts`](../../packages/embed/lib/playground/catalog.ts) | isLinkLayoutLabel(...) - 유틸리티 함수 |
| `isShadowLabel` | [`packages/embed/lib/playground/catalog.ts`](../../packages/embed/lib/playground/catalog.ts) | isShadowLabel(...) - 유틸리티 함수 |
| `labelModeOfLabel` | [`packages/embed/lib/playground/catalog.ts`](../../packages/embed/lib/playground/catalog.ts) | labelModeOfLabel(...) - 유틸리티 함수 |
| `linkLayoutOfLabel` | [`packages/embed/lib/playground/catalog.ts`](../../packages/embed/lib/playground/catalog.ts) | linkLayoutOfLabel(...) - 유틸리티 함수 |
| `shadowLevelOf` | [`packages/embed/lib/playground/catalog.ts`](../../packages/embed/lib/playground/catalog.ts) | shadowLevelOf(...) - computed box-shadow 문자열을 그림자 단계로 역산한다(값 순서·색상 표기 차이 허용). 알려진 단계와 일치하지 않으면 null(호출부에서 기본값 폴백 + "기본값" 표시). |
| `shadowLevelOfLabel` | [`packages/embed/lib/playground/catalog.ts`](../../packages/embed/lib/playground/catalog.ts) | shadowLevelOfLabel(...) - 유틸리티 함수 |
| `sanitizeSegment` | [`packages/embed/lib/playground/generate-prompt.ts`](../../packages/embed/lib/playground/generate-prompt.ts) | sanitizeSegment(...) - FR-9 — 제어문자·개행을 공백으로 치환하고 공백을 접은 뒤 120자로 말줄임한다. |
| `hexToHue` | [`packages/embed/lib/playground/hue-to-hex.ts`](../../packages/embed/lib/playground/hue-to-hex.ts) | hexToHue(...) - '#rgb'/'#rrggbb' → hue(0~360, 소수 반올림). 형식이 아니면 null. |
| `hueToHex` | [`packages/embed/lib/playground/hue-to-hex.ts`](../../packages/embed/lib/playground/hue-to-hex.ts) | hueToHex(...) - HSL(hue, saturation%, lightness%) → '#rrggbb'(소문자). |
| `normalizeHue` | [`packages/embed/lib/playground/hue-to-hex.ts`](../../packages/embed/lib/playground/hue-to-hex.ts) | normalizeHue(...) - hue 를 0~360 미만으로 정규화한다(360 → 0, 음수 → +360 순환, NaN → 0). |
| `createPreviewController` | [`packages/embed/lib/preview/controller.ts`](../../packages/embed/lib/preview/controller.ts) | createPreviewController(...) - 유틸리티 함수 |
| `createPreviewEngine` | [`packages/embed/lib/preview/engine.ts`](../../packages/embed/lib/preview/engine.ts) | createPreviewEngine(...) - 유틸리티 함수 |
| `applyInlineStylePreview` | [`packages/embed/lib/preview/inline-style.ts`](../../packages/embed/lib/preview/inline-style.ts) | applyInlineStylePreview(...) - 공통 함수/유틸리티 |
| `clearInlineStylePreview` | [`packages/embed/lib/preview/inline-style.ts`](../../packages/embed/lib/preview/inline-style.ts) | clearInlineStylePreview(doc: Document, changeId?: string) - 공통 함수/유틸리티 |
| `resolveRelatedTargets` | [`packages/embed/lib/preview/inline-style.ts`](../../packages/embed/lib/preview/inline-style.ts) | resolveRelatedTargets(...) - FR-16 — 직계 부모와 직계 자식만 대상으로 한다(자식은 앞에서부터 최대 50개). |
| `resolveSingleTarget` | [`packages/embed/lib/preview/inline-style.ts`](../../packages/embed/lib/preview/inline-style.ts) | resolveSingleTarget(...) - 유틸리티 함수 |
| `styleOf` | [`packages/embed/lib/preview/inline-style.ts`](../../packages/embed/lib/preview/inline-style.ts) | styleOf(...) - 유틸리티 함수 |
| `mergeLayoutIntents` | [`packages/embed/lib/layout/layout-intent.ts`](../../packages/embed/lib/layout/layout-intent.ts) | mergeLayoutIntents(earlier, later) - 배치 의도를 합친다. 같은 종류·축은 나중 것이 이긴다 |
| `chooseLayoutTarget` | [`packages/embed/lib/layout/layout-target.ts`](../../packages/embed/lib/layout/layout-target.ts) | chooseLayoutTarget(...) - 부모와 선택 요소 중 배치를 바꿀 대상을 정한다 |
| `parseLayoutPhrase` | [`packages/embed/lib/layout/parse-layout.ts`](../../packages/embed/lib/layout/parse-layout.ts) | parseLayoutPhrase(phrase) - 구절을 배치 의도로 해석한다 |
| `resolveLayout` | [`packages/embed/lib/layout/resolve-layout.ts`](../../packages/embed/lib/layout/resolve-layout.ts) | resolveLayout(box, intents) - 현재 배치 값과 의도로 CSS 선언을 계산한다 |
| `resolveSelfLayout` | [`packages/embed/lib/layout/resolve-self-layout.ts`](../../packages/embed/lib/layout/resolve-self-layout.ts) | resolveSelfLayout(box, self, intents) - 부모 배치 안에서 선택 요소 하나를 밀기·채우기·칸 병합하는 선언을 계산한다 |
| `readLayoutState` | [`packages/embed/lib/preview/inline-style.ts`](../../packages/embed/lib/preview/inline-style.ts) | readLayoutState(self, answers) - 지금 배치에서 쓸 수 없는 컨트롤과 이유를 읽는다 |
| `isAllowedLocalValue` | [`packages/embed/lib/style-request/dictionary.ts`](../../packages/embed/lib/style-request/dictionary.ts) | isAllowedLocalValue(property, value) - 로컬 전용 속성이 정해진 값인지 확인한다 |
| `parseCommonPhrase` | [`packages/embed/lib/style-request/parse-common.ts`](../../packages/embed/lib/style-request/parse-common.ts) | parseCommonPhrase(phrase, valueOf, colorOf) - 여러 선언이 되거나 값을 고르게 할 구절을 해석한다 |
| `resolveChoice` | [`packages/embed/lib/style-request/style-choice.ts`](../../packages/embed/lib/style-request/style-choice.ts) | resolveChoice(choice, pick) - 고른 답이 모두 모이면 CSS 선언을 만든다 |
| `suggestionsFor` | [`packages/embed/lib/style-request/suggestions.ts`](../../packages/embed/lib/style-request/suggestions.ts) | suggestionsFor(value) - 마지막 구절로 시작하는 추천을 최대 5개 돌려준다 |
| `acceptSuggestion` | [`packages/embed/lib/style-request/suggestions.ts`](../../packages/embed/lib/style-request/suggestions.ts) | acceptSuggestion(value, suggestion) - 마지막 구절을 추천으로 바꾼 문장을 만든다 |
| `replaceTextareaText` | [`packages/embed/lib/style-request/replace-textarea-text.ts`](../../packages/embed/lib/style-request/replace-textarea-text.ts) | replaceTextareaText(textarea, next) - 실행 취소 기록을 지키며 입력란의 글자를 바꾼다. false면 부른 쪽이 값을 바꾼다 |
| `parseScopedRequest` | [`packages/embed/lib/style-request/parse-scoped-request.ts`](../../packages/embed/lib/style-request/parse-scoped-request.ts) | parseScopedRequest(...) - 상태·화면 크기·위치를 말한 문장을 표시별로 나눠 해석한다 |
| `buildStructuredRequests` | [`packages/embed/lib/style-request/structured-requests.ts`](../../packages/embed/lib/style-request/structured-requests.ts) | buildStructuredRequests(structured, layouts) - 미리보지 않고 저장할 화면 크기·위치 요청을 만든다 |
| `resolveTokenName` | [`packages/embed/lib/style-request/token-names.ts`](../../packages/embed/lib/style-request/token-names.ts) | resolveTokenName(value, variables) - 말한 색 이름과 이름이 같은 CSS 변수를 찾는다 |
| `tokenNameOf` | [`packages/embed/lib/style-request/token-names.ts`](../../packages/embed/lib/style-request/token-names.ts) | tokenNameOf(value) - `var(--x)`·`hsl(var(--x))`의 변수 이름을 돌려준다 |
| `readToken` | [`packages/embed/lib/preview/token-color.ts`](../../packages/embed/lib/preview/token-color.ts) | readToken(element, name) - 요소에서 변수를 읽어 색으로 쓸 수 있는 값인지 확인한다 |
| `colorAt` | [`packages/embed/lib/preview/token-color.ts`](../../packages/embed/lib/preview/token-color.ts) | colorAt(element, property, values) - 페이지 요소를 바꾸지 않고 그 자리에 쓰면 계산될 색을 구한다 |
| `contrastRatio` | [`packages/embed/lib/contrast/contrast.ts`](../../packages/embed/lib/contrast/contrast.ts) | contrastRatio(one, other) - WCAG 2.2 밝기 대비를 계산한다 |
| `readContrast` | [`packages/embed/lib/contrast/read-contrast.ts`](../../packages/embed/lib/contrast/read-contrast.ts) | readContrast(element, tokenValues?) - 조상 배경을 겹쳐 요소의 실제 대비를 읽는다 |
| `measureContrast` | [`packages/embed/lib/contrast/measure-contrast.ts`](../../packages/embed/lib/contrast/measure-contrast.ts) | measureContrast(element, entries) - 화면의 대비를 판정하고 미달일 때만 변경 전 값을 읽는다 |
| `readSettled` | [`packages/embed/lib/preview/inline-style.ts`](../../packages/embed/lib/preview/inline-style.ts) | readSettled(elements, read) - 전환 효과를 끝으로 옮겨 값을 읽고 제자리로 돌린다 |
| `planStates` | [`packages/embed/lib/edit-store/state-items.ts`](../../packages/embed/lib/edit-store/state-items.ts) | planStates(item, declarations) - 확정한 값을 현재 항목과 상태별 항목으로 나눈다 |
| `buildAgentPreviewRule` | [`packages/embed/lib/preview/rule.ts`](../../packages/embed/lib/preview/rule.ts) | buildAgentPreviewRule(...) - FR-08 — 에이전트 프리뷰 규칙 직렬화. `@csspicker/shared`의 `validateSafePreviewDeclaration`·`validateSafePreviewCss`로 이중 검증하며, |
| `buildPreviewRule` | [`packages/embed/lib/preview/rule.ts`](../../packages/embed/lib/preview/rule.ts) | buildPreviewRule(...) - `changes` 선언 + rawCss 파싱 선언만 직렬화한다. at-rule·선언이 아닌 토큰은 parseRawDeclarations 단계에서 제외된다. |
| `rekeyPreviewRule` | [`packages/embed/lib/preview/rule.ts`](../../packages/embed/lib/preview/rule.ts) | rekeyPreviewRule(...) - PREVIEW_REKEY — 규칙 문자열의 `[data-cp-preview~="<from>"]` 셀렉터를 `toId` 로 치환한다. hover 병기(`[data-cp-force-hover="true"]`)는 같은 베이스 셀렉터를 공유하므로 함께 치환된다. |
| `withImportant` | [`packages/embed/lib/preview/rule.ts`](../../packages/embed/lib/preview/rule.ts) | withImportant(...) - 값 끝의 `!important` 를 정확히 1회만 남긴다. |
| `clearAgentPreviewMarks` | [`packages/embed/lib/preview/targets.ts`](../../packages/embed/lib/preview/targets.ts) | clearAgentPreviewMarks(...) - FR-03 — 지정 prefix(기본 `__agent-preview__:`)의 에이전트 마크만 제거하고 사용자 마크는 보존한다. |
| `clearAllPreviewMarks` | [`packages/embed/lib/preview/targets.ts`](../../packages/embed/lib/preview/targets.ts) | clearAllPreviewMarks(...) - 유틸리티 함수 |
| `clearPreviewMarks` | [`packages/embed/lib/preview/targets.ts`](../../packages/embed/lib/preview/targets.ts) | clearPreviewMarks(...) - 유틸리티 함수 |
| `clearUserPreviewMarks` | [`packages/embed/lib/preview/targets.ts`](../../packages/embed/lib/preview/targets.ts) | clearUserPreviewMarks(...) - FR-03 — 사용자 draft 마크만 제거하고 에이전트 프리뷰 마크(`__agent-preview__:`)는 보존한다. |
| `hasPreviewMark` | [`packages/embed/lib/preview/targets.ts`](../../packages/embed/lib/preview/targets.ts) | hasPreviewMark(...) - 유틸리티 함수 |
| `markPreviewElements` | [`packages/embed/lib/preview/targets.ts`](../../packages/embed/lib/preview/targets.ts) | markPreviewElements(...) - 대상 요소에 `data-cp-preview~="changeId"` 토큰을 부여하고 부여된 요소 수를 반환한다. |
| `rekeyPreviewMarks` | [`packages/embed/lib/preview/targets.ts`](../../packages/embed/lib/preview/targets.ts) | rekeyPreviewMarks(...) - PREVIEW_REKEY — DOM 토큰을 fromId → toId 로 교체한다(중복 토큰 제거). |
| `resolveSafeSelectorElements` | [`packages/embed/lib/preview/targets.ts`](../../packages/embed/lib/preview/targets.ts) | resolveSafeSelectorElements(...) - FR-02·E-02 — 에이전트 프리뷰용 cssSelector 안전 해석. 루트·위험 태그 단독 셀렉터(`html`/`body`/`head`/`script`/`style`/`*`)를 차단하고, |
| `resolveTargetElements` | [`packages/embed/lib/preview/targets.ts`](../../packages/embed/lib/preview/targets.ts) | resolveTargetElements(...) - instance: mountTokens 중 i- 토큰을 공유하는 요소 전부(호출부 전체). component: c- 토큰을 공유하는 요소 전부(동일 Fiber type). |
| `buildSlotSelector` | [`packages/embed/lib/selector/slot-selector.ts`](../../packages/embed/lib/selector/slot-selector.ts) | buildSlotSelector(...) - hostEl 을 가리키는 셀렉터. root 가 주어지고 hostEl 의 조상(또는 자신)이면 `:scope` 기준 상대 셀렉터, 아니면 body/html 직전까지 최대 6단계 경로. |
| `collectPreviewContext` | [`packages/embed/lib/style-request/collect-preview-context.ts`](../../packages/embed/lib/style-request/collect-preview-context.ts) | collectPreviewContext(...) - 유틸리티 함수 |
| `sanitizeLlmDeclarations` | [`packages/embed/lib/style-request/llm-declarations.ts`](../../packages/embed/lib/style-request/llm-declarations.ts) | sanitizeLlmDeclarations(...) - 안전 규칙을 어기거나 브라우저가 모르는 선언만 버린다. 같은 속성은 마지막 값을 쓴다. |
| `withoutLocallyCovered` | [`packages/embed/lib/style-request/llm-declarations.ts`](../../packages/embed/lib/style-request/llm-declarations.ts) | withoutLocallyCovered(...) - 로컬 선언이 덮는 LLM 선언을 제거한다. 확정한 `edits`와 전송되는 변경에 로컬 값에 가려질 선언을 남기지 않는다(AC-12). |
| `hasStateModifier` | [`packages/embed/lib/style-request/parse-style-request.ts`](../../packages/embed/lib/style-request/parse-style-request.ts) | hasStateModifier(...) - 호버·포커스 등 의사 상태 표현이 든 구절인지 판정한다(LLM 미리보기 대상에서 제외, FR-12). |
| `parseStyleRequest` | [`packages/embed/lib/style-request/parse-style-request.ts`](../../packages/embed/lib/style-request/parse-style-request.ts) | parseStyleRequest(input, { cssVariables }?) - 공통 함수/유틸리티 |
| `collectCssLayers` | [`packages/embed/lib/style/detect-style-system.ts`](../../packages/embed/lib/style/detect-style-system.ts) | collectCssLayers(...) - 유틸리티 함수 |
| `detectStyleContext` | [`packages/embed/lib/style/detect-style-system.ts`](../../packages/embed/lib/style/detect-style-system.ts) | detectStyleContext(...) - 유틸리티 함수 |
| `isOwnInjectedSheet` | [`packages/embed/lib/style/detect-style-system.ts`](../../packages/embed/lib/style/detect-style-system.ts) | isOwnInjectedSheet(...) - 자기 주입 프리뷰 스타일·Shadow DOM(Overlay) 내부 시트는 제외한다. |
| `sheetsOf` | [`packages/embed/lib/style/detect-style-system.ts`](../../packages/embed/lib/style/detect-style-system.ts) | sheetsOf(...) - 주입된 시트 목록이 있으면 그것을, 없으면 document.styleSheets 를 배열로 반환한다(접근 실패 시 빈 배열). |
| `createEditItem` | [`packages/embed/lib/testing/edit-item.ts`](../../packages/embed/lib/testing/edit-item.ts) | createEditItem(...) - 유틸리티 함수 |
| `createPendingChange` | [`packages/embed/lib/testing/edit-item.ts`](../../packages/embed/lib/testing/edit-item.ts) | createPendingChange(...) - 유틸리티 함수 |
| `createLayerChainScenario` | [`packages/embed/lib/testing/layer-chain-scenario.ts`](../../packages/embed/lib/testing/layer-chain-scenario.ts) | createLayerChainScenario(...) - 유틸리티 함수 |
| `createMemoryStorage` | [`packages/embed/lib/testing/memory-storage.ts`](../../packages/embed/lib/testing/memory-storage.ts) | createMemoryStorage(...) - 테스트 전용 chrome.storage.session 대역. entrypoints 에서 import 금지. |
| `installManualRaf` | [`packages/embed/lib/testing/raf.ts`](../../packages/embed/lib/testing/raf.ts) | installManualRaf(...) - 유틸리티 함수 |
| `cleanupDom` | [`packages/embed/lib/testing/render.tsx`](../../packages/embed/lib/testing/render.tsx) | cleanupDom(...) - 공통 정리: 컴포넌트 트리 해제 후 body 비우기. |
| `render` | [`packages/embed/lib/testing/render.tsx`](../../packages/embed/lib/testing/render.tsx) | render(...) - 유틸리티 함수 |
| `attachFiber` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | attachFiber(...) - 유틸리티 함수 |
| `createComponentFiber` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | createComponentFiber(...) - 유틸리티 함수 |
| `createHostFiber` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | createHostFiber(...) - 유틸리티 함수 |
| `createLibraryOwnerScenario` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | createLibraryOwnerScenario(...) - node_modules 라이브러리(MUI 유사) 내부 요소 → 사용자 컴포넌트(Toolbar)로 스냅. |
| `createNonReactScenario` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | createNonReactScenario(...) - Fiber 키가 없는 DOM(Non-React, E-01). |
| `createReact16Scenario` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | createReact16Scenario(...) - React 16.x: `__reactInternalInstance$` + _debugSource. |
| `createReact18Scenario` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | createReact18Scenario(...) - React 17~18: `__reactFiber$` + _debugSource. 클릭 요소(span)에는 키가 없어 상위로 상승한다. |
| `createReact19DebugInfoScenario` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | createReact19DebugInfoScenario(...) - React 19 RSC: _debugSource·_debugStack 없이 _debugInfo(ReactComponentInfo.debugStack)만 존재. |
| `createReact19ServerDebugInfoScenario` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | createReact19ServerDebugInfoScenario(...) - React 19 RSC: _debugInfo 에 `about://React/Server/` 서버 프레임만 존재. |
| `createReact19StackScenario` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | createReact19StackScenario(...) - React 19+: `__reactFiber$` + _debugStack(Vite). |
| `linkOwners` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | linkOwners(...) - owners: 가까운 owner → 먼 owner 순. host._debugOwner = owners[0], owners[i]._debugOwner = owners[i+1]. withDebugOwner=false 면 return 링크만 설정(owner 근사 경로 검증용). |
| `reactDevStack` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | reactDevStack(...) - React 19 dev 스택(V8): jsxDEV 라이브러리 프레임 → 사용자 컴포넌트 프레임. |
| `createMountTree` | [`packages/embed/lib/testing/synthetic-mount-tree.ts`](../../packages/embed/lib/testing/synthetic-mount-tree.ts) | createMountTree(...) - 유틸리티 함수 |
| `detachMountTree` | [`packages/embed/lib/testing/synthetic-mount-tree.ts`](../../packages/embed/lib/testing/synthetic-mount-tree.ts) | detachMountTree(...) - Fiber 키를 모두 제거해 비-React 상태로 되돌린다(테스트 정리용). |
| `createPortalTree` | [`packages/embed/lib/testing/synthetic-portal.ts`](../../packages/embed/lib/testing/synthetic-portal.ts) | createPortalTree(...) - 유틸리티 함수 |
| `crossOriginSheet` | [`packages/embed/lib/testing/synthetic-style-sheets.ts`](../../packages/embed/lib/testing/synthetic-style-sheets.ts) | crossOriginSheet(...) - 교차 출처 시트: cssRules 접근 시 SecurityError. |
| `layerBlock` | [`packages/embed/lib/testing/synthetic-style-sheets.ts`](../../packages/embed/lib/testing/synthetic-style-sheets.ts) | layerBlock(...) - 유틸리티 함수 |
| `layerStatement` | [`packages/embed/lib/testing/synthetic-style-sheets.ts`](../../packages/embed/lib/testing/synthetic-style-sheets.ts) | layerStatement(...) - 유틸리티 함수 |
| `mediaRule` | [`packages/embed/lib/testing/synthetic-style-sheets.ts`](../../packages/embed/lib/testing/synthetic-style-sheets.ts) | mediaRule(...) - 유틸리티 함수 |
| `ownerNode` | [`packages/embed/lib/testing/synthetic-style-sheets.ts`](../../packages/embed/lib/testing/synthetic-style-sheets.ts) | ownerNode(...) - 유틸리티 함수 |
| `previewSheet` | [`packages/embed/lib/testing/synthetic-style-sheets.ts`](../../packages/embed/lib/testing/synthetic-style-sheets.ts) | previewSheet(...) - 자기 주입 프리뷰 스타일(<style id="__csspicker_preview__">) — 감지에서 제외되어야 한다. |
| `shadowOverlaySheet` | [`packages/embed/lib/testing/synthetic-style-sheets.ts`](../../packages/embed/lib/testing/synthetic-style-sheets.ts) | shadowOverlaySheet(...) - Shadow DOM Overlay 내부 시트 — 제외 대상. |
| `sheet` | [`packages/embed/lib/testing/synthetic-style-sheets.ts`](../../packages/embed/lib/testing/synthetic-style-sheets.ts) | sheet(...) - 유틸리티 함수 |
| `styleRule` | [`packages/embed/lib/testing/synthetic-style-sheets.ts`](../../packages/embed/lib/testing/synthetic-style-sheets.ts) | styleRule(...) - 유틸리티 함수 |
| `UI_TERMS` | [`packages/embed/lib/ui-terms.ts`](../../packages/embed/lib/ui-terms.ts) | UI_TERMS - 화면 문구에 쓰는 공용 용어. 프로토콜 값·프롬프트 본문에는 쓰지 않는다. |
| `validateSafePreviewCss` | [`packages/shared/src/css-safety.ts`](../../packages/shared/src/css-safety.ts) | validateSafePreviewCss(...) - 에이전트 프리뷰용 CSS 텍스트(선언 블록·rawCss)의 안전성을 검증한다. |
| `validateSafePreviewDeclaration` | [`packages/shared/src/css-safety.ts`](../../packages/shared/src/css-safety.ts) | validateSafePreviewDeclaration(...) - 단일 CSS 선언(property + value)의 속성명과 값 안전성을 검증한다. |
| `isLoopbackReferer` | [`packages/shared/src/normalize/loopback.ts`](../../packages/shared/src/normalize/loopback.ts) | isLoopbackReferer(...) - 루프백 웹 페이지의 Referer(http/https + 루프백 호스트). |
| `isLoopbackWebOrigin` | [`packages/shared/src/normalize/loopback.ts`](../../packages/shared/src/normalize/loopback.ts) | isLoopbackWebOrigin(...) - 루프백 웹 Origin(`http(s)://localhost\|127.0.0.1\|[::1][:port]`) — 경로·쿼리·해시·자격증명 없음. |
| `isLoopbackHost` | [`packages/shared/src/normalize/origin-key.ts`](../../packages/shared/src/normalize/origin-key.ts) | isLoopbackHost(...) - localhost / 127.0.0.1 / [::1] 여부(대소문자 무시). |
| `normalizeOriginKey` | [`packages/shared/src/normalize/origin-key.ts`](../../packages/shared/src/normalize/origin-key.ts) | normalizeOriginKey(...) - http(s) Origin/URL 을 바인딩 키로 정규화한다. - 루프백(localhost·127.0.0.1·[::1]) → `http://127.0.0.1:<port>` (포트 생략 시 스킴 기본 포트) |
| `isProtectedArea` | [`packages/shared/src/normalize/protected-area.ts`](../../packages/shared/src/normalize/protected-area.ts) | isProtectedArea(...) - realPath 가 projectRoot 외부이거나, projectRoot 기준 상대 세그먼트에 `node_modules` 가 있으면 true. pnpm 워크스페이스 symlink(`node_modules/@scope/ui` → `packages/ui`)는 realpath 가 내부·node_modules 없음이므로 false. |
| `formatSourceLocation` | [`packages/shared/src/normalize/source-location-format.ts`](../../packages/shared/src/normalize/source-location-format.ts) | formatSourceLocation(...) - `file:line:column` 으로 포맷한다. column 미상 시 1. |
| `isSafeRelativeSourcePath` | [`packages/shared/src/normalize/source-location-format.ts`](../../packages/shared/src/normalize/source-location-format.ts) | isSafeRelativeSourcePath(...) - `data-source` 등에서 전달된 상대 소스 경로가 프로젝트 루트 탈출/절대/NUL 없이 안전한지 검사한다. |
| `parseSourceLocation` | [`packages/shared/src/normalize/source-location-format.ts`](../../packages/shared/src/normalize/source-location-format.ts) | parseSourceLocation(...) - `file:line:column` 을 해석한다. 2항 표기(`file:line`)·0 이하 값은 null. |
| `normalizeStyleRequest` | [`packages/shared/src/normalize/style-request.ts`](../../packages/shared/src/normalize/style-request.ts) | normalizeStyleRequest(...) - sanitize 후 trim. 결과가 비면 undefined(미입력 취급) — 전송 불변식·저장 정규화의 단일 기준. |
| `sanitizeStyleRequest` | [`packages/shared/src/normalize/style-request.ts`](../../packages/shared/src/normalize/style-request.ts) | sanitizeStyleRequest(...) - 유틸리티 함수 |
| `canDelete` | [`packages/shared/src/queue/transitions.ts`](../../packages/shared/src/queue/transitions.ts) | canDelete(...) - DELETE /changes/:id 는 pending 만 허용(claimed 는 409). |
| `canTransition` | [`packages/shared/src/queue/transitions.ts`](../../packages/shared/src/queue/transitions.ts) | canTransition(...) - §6.3 표에 있는 전이만 true. 종결 상태 재전이·역방향·자기 전이는 false. |
| `isTerminal` | [`packages/shared/src/queue/transitions.ts`](../../packages/shared/src/queue/transitions.ts) | isTerminal(...) - 유틸리티 함수 |
| `isDomMovePendingChangeDraftInput` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | isDomMovePendingChangeDraftInput(...) - 유틸리티 함수 |
| `refineDomMoveOrder` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | refineDomMoveOrder(...) - mutation.fromIndex !== mutation.toIndex — dom_move 공용 refine(spec §6.1.13). |
| `refineSkipReason` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | refineSkipReason(...) - status === 'skipped' ⇔ skipReason 존재 — PendingChangeSchema·McpPendingChangeSchema 공용 refine. |
| `isStyleSxWithinLimits` | [`packages/shared/src/schemas/style-props.ts`](../../packages/shared/src/schemas/style-props.ts) | isStyleSxWithinLimits(...) - sx 깊이 ≤ 4 && JSON.stringify UTF-8 바이트 ≤ 4_096 이면 true. stringify 예외(순환 등)는 false. |
| `validateStylePreviewDeclaration` | [`packages/shared/src/style-preview-safety.ts`](../../packages/shared/src/style-preview-safety.ts) | validateStylePreviewDeclaration(...) - LLM 선언 1건을 검증한다. 통과 시 반환된 정규화 값(소문자 속성명·trim 값)을 사용해야 한다. |
| `sampleDiff` | [`packages/shared/src/testing/fixtures.ts`](../../packages/shared/src/testing/fixtures.ts) | sampleDiff(...) - 유틸리티 함수 |
| `sampleDraftInput` | [`packages/shared/src/testing/fixtures.ts`](../../packages/shared/src/testing/fixtures.ts) | sampleDraftInput(...) - 유틸리티 함수 |
| `samplePendingChange` | [`packages/shared/src/testing/fixtures.ts`](../../packages/shared/src/testing/fixtures.ts) | samplePendingChange(...) - 유틸리티 함수 |
| `sampleReactTarget` | [`packages/shared/src/testing/fixtures.ts`](../../packages/shared/src/testing/fixtures.ts) | sampleReactTarget(...) - 유틸리티 함수 |
| `sampleStyleContext` | [`packages/shared/src/testing/fixtures.ts`](../../packages/shared/src/testing/fixtures.ts) | sampleStyleContext(...) - 유틸리티 함수 |
| `readFuzzConfig` | [`packages/shared/src/testing/fuzz.ts`](../../packages/shared/src/testing/fuzz.ts) | readFuzzConfig(...) - 유틸리티 함수 |
| `readPerfBudgetScale` | [`packages/shared/src/testing/fuzz.ts`](../../packages/shared/src/testing/fuzz.ts) | readPerfBudgetScale(...) - CSSPICKER_PERF_BUDGET_SCALE(양의 유한수, 기본 1) — 성능 예산 배율. |

## 4. Shared Services & Clients

_등록된 자산이 없습니다._

## 5. Types & Interfaces

| 타입 / 인터페이스 | 정의 파일 | 정의 요약 |
| :--- | :--- | :--- |
| `ButtonVariant` | [`examples/vite-react19-shadcn-tw4/src/components/ui/Button.tsx`](../../examples/vite-react19-shadcn-tw4/src/components/ui/Button.tsx) | type ButtonVariant - 타입 별칭 정의 |
| `AdvancedOptionsProps` | [`packages/embed/components/AdvancedOptions.tsx`](../../packages/embed/components/AdvancedOptions.tsx) | type AdvancedOptionsProps - 타입 별칭 정의 |
| `AgentPreviewPanelProps` | [`packages/embed/components/AgentPreviewPanel.tsx`](../../packages/embed/components/AgentPreviewPanel.tsx) | type AgentPreviewPanelProps - 타입 별칭 정의 |
| `AgentRunStatusProps` | [`packages/embed/components/AgentRunStatus.tsx`](../../packages/embed/components/AgentRunStatus.tsx) | type AgentRunStatusProps - 타입 별칭 정의 |
| `BatchQueueProps` | [`packages/embed/components/BatchQueue.tsx`](../../packages/embed/components/BatchQueue.tsx) | type BatchQueueProps - 타입 별칭 정의 |
| `BreadcrumbProps` | [`packages/embed/components/Breadcrumb.tsx`](../../packages/embed/components/Breadcrumb.tsx) | type BreadcrumbProps - 타입 별칭 정의 |
| `ConnectionStatusProps` | [`packages/embed/components/ConnectionStatus.tsx`](../../packages/embed/components/ConnectionStatus.tsx) | type ConnectionStatusProps - 타입 별칭 정의 |
| `DeclarationRowProps` | [`packages/embed/components/DeclarationRow.tsx`](../../packages/embed/components/DeclarationRow.tsx) | type DeclarationRowProps - 타입 별칭 정의 |
| `EditPanelProps` | [`packages/embed/components/EditPanel.tsx`](../../packages/embed/components/EditPanel.tsx) | type EditPanelProps - 타입 별칭 정의 |
| `EditPromptPreviewProps` | [`packages/embed/components/EditPromptPreview.tsx`](../../packages/embed/components/EditPromptPreview.tsx) | type EditPromptPreviewProps - 타입 별칭 정의 |
| `HoverPinToggleProps` | [`packages/embed/components/HoverPinToggle.tsx`](../../packages/embed/components/HoverPinToggle.tsx) | type HoverPinToggleProps - 타입 별칭 정의 |
| `InstanceImpactBadgeProps` | [`packages/embed/components/InstanceImpactBadge.tsx`](../../packages/embed/components/InstanceImpactBadge.tsx) | type InstanceImpactBadgeProps - 타입 별칭 정의 |
| `KeywordSegmentProps` | [`packages/embed/components/KeywordSegment.tsx`](../../packages/embed/components/KeywordSegment.tsx) | type KeywordSegmentProps - 타입 별칭 정의 |
| `NoteInputProps` | [`packages/embed/components/NoteInput.tsx`](../../packages/embed/components/NoteInput.tsx) | type NoteInputProps - 타입 별칭 정의 |
| `PairingBannerProps` | [`packages/embed/components/PairingBanner.tsx`](../../packages/embed/components/PairingBanner.tsx) | type PairingBannerProps - 타입 별칭 정의 |
| `PickToolbarProps` | [`packages/embed/components/PickToolbar.tsx`](../../packages/embed/components/PickToolbar.tsx) | type PickToolbarProps - 타입 별칭 정의 |
| `PlainControlsSectionProps` | [`packages/embed/components/PlainControlsSection.tsx`](../../packages/embed/components/PlainControlsSection.tsx) | type PlainControlsSectionProps - 타입 별칭 정의 |
| `PlaygroundNumberFieldProps` | [`packages/embed/components/PlaygroundNumberField.tsx`](../../packages/embed/components/PlaygroundNumberField.tsx) | type PlaygroundNumberFieldProps - 타입 별칭 정의 |
| `PreviewEmulationToggleProps` | [`packages/embed/components/PreviewEmulationToggle.tsx`](../../packages/embed/components/PreviewEmulationToggle.tsx) | type PreviewEmulationToggleProps - 타입 별칭 정의 |
| `QueueItemRowProps` | [`packages/embed/components/QueueItemRow.tsx`](../../packages/embed/components/QueueItemRow.tsx) | type QueueItemRowProps - 타입 별칭 정의 |
| `RangeInputProps` | [`packages/embed/components/RangeInput.tsx`](../../packages/embed/components/RangeInput.tsx) | type RangeInputProps - 타입 별칭 정의 |
| `RawCssInputProps` | [`packages/embed/components/RawCssInput.tsx`](../../packages/embed/components/RawCssInput.tsx) | type RawCssInputProps - 타입 별칭 정의 |
| `ScopeSelectorProps` | [`packages/embed/components/ScopeSelector.tsx`](../../packages/embed/components/ScopeSelector.tsx) | type ScopeSelectorProps - 타입 별칭 정의 |
| `StatusBadgeProps` | [`packages/embed/components/StatusBadge.tsx`](../../packages/embed/components/StatusBadge.tsx) | type StatusBadgeProps - 타입 별칭 정의 |
| `StyleRequestInputProps` | [`packages/embed/components/StyleRequestInput.tsx`](../../packages/embed/components/StyleRequestInput.tsx) | type StyleRequestInputProps - 타입 별칭 정의 |
| `UnitSelectProps` | [`packages/embed/components/UnitSelect.tsx`](../../packages/embed/components/UnitSelect.tsx) | type UnitSelectProps - 타입 별칭 정의 |
| `ValueSliderProps` | [`packages/embed/components/ValueSlider.tsx`](../../packages/embed/components/ValueSlider.tsx) | type ValueSliderProps - 타입 별칭 정의 |
| `BadgeProps` | [`packages/embed/components/ui/Badge.tsx`](../../packages/embed/components/ui/Badge.tsx) | type BadgeProps - 타입 별칭 정의 |
| `BadgeSize` | [`packages/embed/components/ui/Badge.tsx`](../../packages/embed/components/ui/Badge.tsx) | type BadgeSize - 타입 별칭 정의 |
| `BadgeTone` | [`packages/embed/components/ui/Badge.tsx`](../../packages/embed/components/ui/Badge.tsx) | type BadgeTone - 타입 별칭 정의 |
| `BannerDensity` | [`packages/embed/components/ui/Banner.tsx`](../../packages/embed/components/ui/Banner.tsx) | type BannerDensity - 타입 별칭 정의 |
| `BannerElement` | [`packages/embed/components/ui/Banner.tsx`](../../packages/embed/components/ui/Banner.tsx) | type BannerElement - 타입 별칭 정의 |
| `BannerProps` | [`packages/embed/components/ui/Banner.tsx`](../../packages/embed/components/ui/Banner.tsx) | type BannerProps - 타입 별칭 정의 |
| `BannerTone` | [`packages/embed/components/ui/Banner.tsx`](../../packages/embed/components/ui/Banner.tsx) | type BannerTone - 타입 별칭 정의 |
| `ButtonProps` | [`packages/embed/components/ui/Button.tsx`](../../packages/embed/components/ui/Button.tsx) | type ButtonProps - 타입 별칭 정의 |
| `ButtonSize` | [`packages/embed/components/ui/Button.tsx`](../../packages/embed/components/ui/Button.tsx) | type ButtonSize - 타입 별칭 정의 |
| `ButtonVariant` | [`packages/embed/components/ui/Button.tsx`](../../packages/embed/components/ui/Button.tsx) | type ButtonVariant - 타입 별칭 정의 |
| `InputProps` | [`packages/embed/components/ui/Input.tsx`](../../packages/embed/components/ui/Input.tsx) | type InputProps - 타입 별칭 정의 |
| `InputSize` | [`packages/embed/components/ui/Input.tsx`](../../packages/embed/components/ui/Input.tsx) | type InputSize - 타입 별칭 정의 |
| `PanelElement` | [`packages/embed/components/ui/Panel.tsx`](../../packages/embed/components/ui/Panel.tsx) | type PanelElement - 타입 별칭 정의 |
| `PanelPadding` | [`packages/embed/components/ui/Panel.tsx`](../../packages/embed/components/ui/Panel.tsx) | type PanelPadding - 타입 별칭 정의 |
| `PanelProps` | [`packages/embed/components/ui/Panel.tsx`](../../packages/embed/components/ui/Panel.tsx) | type PanelProps - 타입 별칭 정의 |
| `PanelTone` | [`packages/embed/components/ui/Panel.tsx`](../../packages/embed/components/ui/Panel.tsx) | type PanelTone - 타입 별칭 정의 |
| `SelectProps` | [`packages/embed/components/ui/Select.tsx`](../../packages/embed/components/ui/Select.tsx) | type SelectProps - 타입 별칭 정의 |
| `SelectSize` | [`packages/embed/components/ui/Select.tsx`](../../packages/embed/components/ui/Select.tsx) | type SelectSize - 타입 별칭 정의 |
| `TextareaProps` | [`packages/embed/components/ui/Textarea.tsx`](../../packages/embed/components/ui/Textarea.tsx) | type TextareaProps - 타입 별칭 정의 |
| `TextareaSize` | [`packages/embed/components/ui/Textarea.tsx`](../../packages/embed/components/ui/Textarea.tsx) | type TextareaSize - 타입 별칭 정의 |
| `ToggleButtonProps` | [`packages/embed/components/ui/ToggleButton.tsx`](../../packages/embed/components/ui/ToggleButton.tsx) | type ToggleButtonProps - 타입 별칭 정의 |
| `ToggleTone` | [`packages/embed/components/ui/ToggleButton.tsx`](../../packages/embed/components/ui/ToggleButton.tsx) | type ToggleTone - 타입 별칭 정의 |
| `ClassValue` | [`packages/embed/components/ui/cn.ts`](../../packages/embed/components/ui/cn.ts) | type ClassValue - 타입 별칭 정의 |
| `UseClipboardCopyOptions` | [`packages/embed/components/use-clipboard-copy.ts`](../../packages/embed/components/use-clipboard-copy.ts) | type UseClipboardCopyOptions - 타입 별칭 정의 |
| `AgentPreviewsController` | [`packages/embed/lib/agent-preview/use-agent-previews.ts`](../../packages/embed/lib/agent-preview/use-agent-previews.ts) | type AgentPreviewsController - 타입 별칭 정의 |
| `PreviewDaemonClient` | [`packages/embed/lib/agent-preview/use-agent-previews.ts`](../../packages/embed/lib/agent-preview/use-agent-previews.ts) | type PreviewDaemonClient - 타입 별칭 정의 |
| `ReviseNotice` | [`packages/embed/lib/agent-preview/use-agent-previews.ts`](../../packages/embed/lib/agent-preview/use-agent-previews.ts) | type ReviseNotice - 타입 별칭 정의 |
| `UseAgentPreviewsOptions` | [`packages/embed/lib/agent-preview/use-agent-previews.ts`](../../packages/embed/lib/agent-preview/use-agent-previews.ts) | type UseAgentPreviewsOptions - 타입 별칭 정의 |
| `AgentRunAction` | [`packages/embed/lib/agent-run/agent-run-state.ts`](../../packages/embed/lib/agent-run/agent-run-state.ts) | type AgentRunAction - 타입 별칭 정의 |
| `AgentRunMode` | [`packages/embed/lib/agent-run/agent-run-state.ts`](../../packages/embed/lib/agent-run/agent-run-state.ts) | type AgentRunMode - 타입 별칭 정의 |
| `AgentRunState` | [`packages/embed/lib/agent-run/agent-run-state.ts`](../../packages/embed/lib/agent-run/agent-run-state.ts) | type AgentRunState - 타입 별칭 정의 |
| `AgentRunController` | [`packages/embed/lib/agent-run/use-agent-run.ts`](../../packages/embed/lib/agent-run/use-agent-run.ts) | type AgentRunController - 타입 별칭 정의 |
| `AgentRunDaemonClient` | [`packages/embed/lib/agent-run/use-agent-run.ts`](../../packages/embed/lib/agent-run/use-agent-run.ts) | type AgentRunDaemonClient - 타입 별칭 정의 |
| `StartRunResult` | [`packages/embed/lib/agent-run/use-agent-run.ts`](../../packages/embed/lib/agent-run/use-agent-run.ts) | type StartRunResult - 타입 별칭 정의 |
| `UseAgentRunOptions` | [`packages/embed/lib/agent-run/use-agent-run.ts`](../../packages/embed/lib/agent-run/use-agent-run.ts) | type UseAgentRunOptions - 타입 별칭 정의 |
| `BackgroundFeatureRouterDeps` | [`packages/embed/lib/background/feature-router.ts`](../../packages/embed/lib/background/feature-router.ts) | type BackgroundFeatureRouterDeps - 타입 별칭 정의 |
| `BackgroundDeps` | [`packages/embed/lib/background/message-router.ts`](../../packages/embed/lib/background/message-router.ts) | type BackgroundDeps - 타입 별칭 정의 |
| `MessageSenderLike` | [`packages/embed/lib/background/message-router.ts`](../../packages/embed/lib/background/message-router.ts) | type MessageSenderLike - 타입 별칭 정의 |
| `TabSessionRegistry` | [`packages/embed/lib/background/message-router.ts`](../../packages/embed/lib/background/message-router.ts) | type TabSessionRegistry - 타입 별칭 정의 |
| `LegacyLocalStorage` | [`packages/embed/lib/background/pairing-storage-init.ts`](../../packages/embed/lib/background/pairing-storage-init.ts) | type LegacyLocalStorage - 타입 별칭 정의 |
| `SessionAccessLevelStorage` | [`packages/embed/lib/background/pairing-storage-init.ts`](../../packages/embed/lib/background/pairing-storage-init.ts) | type SessionAccessLevelStorage - 타입 별칭 정의 |
| `BridgeMessageEventLike` | [`packages/embed/lib/bridge/envelope.ts`](../../packages/embed/lib/bridge/envelope.ts) | type BridgeMessageEventLike - 타입 별칭 정의 |
| `BridgeWindow` | [`packages/embed/lib/bridge/envelope.ts`](../../packages/embed/lib/bridge/envelope.ts) | type BridgeWindow - 타입 별칭 정의 |
| `RandomSource` | [`packages/embed/lib/bridge/envelope.ts`](../../packages/embed/lib/bridge/envelope.ts) | type RandomSource - 타입 별칭 정의 |
| `IsolatedBridge` | [`packages/embed/lib/bridge/isolated-bridge.ts`](../../packages/embed/lib/bridge/isolated-bridge.ts) | type IsolatedBridge - 타입 별칭 정의 |
| `IsolatedBridgeOptions` | [`packages/embed/lib/bridge/isolated-bridge.ts`](../../packages/embed/lib/bridge/isolated-bridge.ts) | type IsolatedBridgeOptions - 타입 별칭 정의 |
| `IsolatedWindow` | [`packages/embed/lib/bridge/isolated-bridge.ts`](../../packages/embed/lib/bridge/isolated-bridge.ts) | type IsolatedWindow - 타입 별칭 정의 |
| `MainWorldBridge` | [`packages/embed/lib/bridge/main-world-bridge.ts`](../../packages/embed/lib/bridge/main-world-bridge.ts) | type MainWorldBridge - 타입 별칭 정의 |
| `MainWorldBridgeHandlers` | [`packages/embed/lib/bridge/main-world-bridge.ts`](../../packages/embed/lib/bridge/main-world-bridge.ts) | type MainWorldBridgeHandlers - 타입 별칭 정의 |
| `MainWorldWindow` | [`packages/embed/lib/bridge/main-world-bridge.ts`](../../packages/embed/lib/bridge/main-world-bridge.ts) | type MainWorldWindow - 타입 별칭 정의 |
| `ChromeDebuggerApi` | [`packages/embed/lib/chrome/api.ts`](../../packages/embed/lib/chrome/api.ts) | type ChromeDebuggerApi - 타입 별칭 정의 |
| `ChromeLike` | [`packages/embed/lib/chrome/api.ts`](../../packages/embed/lib/chrome/api.ts) | type ChromeLike - 타입 별칭 정의 |
| `ChromeRuntimeApi` | [`packages/embed/lib/chrome/api.ts`](../../packages/embed/lib/chrome/api.ts) | type ChromeRuntimeApi - 타입 별칭 정의 |
| `ChromeSidePanelApi` | [`packages/embed/lib/chrome/api.ts`](../../packages/embed/lib/chrome/api.ts) | type ChromeSidePanelApi - 타입 별칭 정의 |
| `ChromeTabInfo` | [`packages/embed/lib/chrome/api.ts`](../../packages/embed/lib/chrome/api.ts) | type ChromeTabInfo - 타입 별칭 정의 |
| `ChromeTabsApi` | [`packages/embed/lib/chrome/api.ts`](../../packages/embed/lib/chrome/api.ts) | type ChromeTabsApi - 타입 별칭 정의 |
| `Debuggee` | [`packages/embed/lib/chrome/api.ts`](../../packages/embed/lib/chrome/api.ts) | type Debuggee - 타입 별칭 정의 |
| `PairingAutoStatus` | [`packages/embed/lib/chrome/pairing-auto.ts`](../../packages/embed/lib/chrome/pairing-auto.ts) | type PairingAutoStatus - 타입 별칭 정의 |
| `PairingAutoWatch` | [`packages/embed/lib/chrome/pairing-auto.ts`](../../packages/embed/lib/chrome/pairing-auto.ts) | type PairingAutoWatch - 타입 별칭 정의 |
| `PairingAutoWatchOptions` | [`packages/embed/lib/chrome/pairing-auto.ts`](../../packages/embed/lib/chrome/pairing-auto.ts) | type PairingAutoWatchOptions - 타입 별칭 정의 |
| `DaemonConnection` | [`packages/embed/lib/daemon-client/connection.ts`](../../packages/embed/lib/daemon-client/connection.ts) | type DaemonConnection - 타입 별칭 정의 |
| `DaemonConnectionOptions` | [`packages/embed/lib/daemon-client/connection.ts`](../../packages/embed/lib/daemon-client/connection.ts) | type DaemonConnectionOptions - 타입 별칭 정의 |
| `DaemonConnectionState` | [`packages/embed/lib/daemon-client/connection.ts`](../../packages/embed/lib/daemon-client/connection.ts) | type DaemonConnectionState - 타입 별칭 정의 |
| `PairingState` | [`packages/embed/lib/daemon-client/connection.ts`](../../packages/embed/lib/daemon-client/connection.ts) | type PairingState - 타입 별칭 정의 |
| `TimersLike` | [`packages/embed/lib/daemon-client/connection.ts`](../../packages/embed/lib/daemon-client/connection.ts) | type TimersLike - 타입 별칭 정의 |
| `WsConnectionState` | [`packages/embed/lib/daemon-client/connection.ts`](../../packages/embed/lib/daemon-client/connection.ts) | type WsConnectionState - 타입 별칭 정의 |
| `WsFactory` | [`packages/embed/lib/daemon-client/connection.ts`](../../packages/embed/lib/daemon-client/connection.ts) | type WsFactory - 타입 별칭 정의 |
| `WsLike` | [`packages/embed/lib/daemon-client/connection.ts`](../../packages/embed/lib/daemon-client/connection.ts) | type WsLike - 핸들러 인자는 never: 브라우저 WebSocket(Event/MessageEvent/CloseEvent)과 테스트 더블을 모두 수용한다. |
| `DaemonFetchDeps` | [`packages/embed/lib/daemon-client/daemon-fetch.ts`](../../packages/embed/lib/daemon-client/daemon-fetch.ts) | type DaemonFetchDeps - 타입 별칭 정의 |
| `DaemonFetchResult` | [`packages/embed/lib/daemon-client/daemon-fetch.ts`](../../packages/embed/lib/daemon-client/daemon-fetch.ts) | type DaemonFetchResult - 타입 별칭 정의 |
| `DaemonRequestInit` | [`packages/embed/lib/daemon-client/daemon-fetch.ts`](../../packages/embed/lib/daemon-client/daemon-fetch.ts) | type DaemonRequestInit - 타입 별칭 정의 |
| `FetchLike` | [`packages/embed/lib/daemon-client/daemon-fetch.ts`](../../packages/embed/lib/daemon-client/daemon-fetch.ts) | type FetchLike - 타입 별칭 정의 |
| `SchemaLike` | [`packages/embed/lib/daemon-client/daemon-fetch.ts`](../../packages/embed/lib/daemon-client/daemon-fetch.ts) | type SchemaLike - 타입 별칭 정의 |
| `Pairing` | [`packages/embed/lib/daemon-client/pairing-store.ts`](../../packages/embed/lib/daemon-client/pairing-store.ts) | type Pairing - 타입 별칭 정의 |
| `StorageLike` | [`packages/embed/lib/daemon-client/pairing-store.ts`](../../packages/embed/lib/daemon-client/pairing-store.ts) | type StorageLike - 타입 별칭 정의 |
| `ProbeOptions` | [`packages/embed/lib/daemon-client/probe.ts`](../../packages/embed/lib/daemon-client/probe.ts) | type ProbeOptions - 타입 별칭 정의 |
| `ProbeResult` | [`packages/embed/lib/daemon-client/probe.ts`](../../packages/embed/lib/daemon-client/probe.ts) | type ProbeResult - 타입 별칭 정의 |
| `SyncResolved` | [`packages/embed/lib/daemon-client/resync.ts`](../../packages/embed/lib/daemon-client/resync.ts) | type SyncResolved - 타입 별칭 정의 |
| `DebuggerAttachmentManager` | [`packages/embed/lib/debugger/attachment-manager.ts`](../../packages/embed/lib/debugger/attachment-manager.ts) | type DebuggerAttachmentManager - 타입 별칭 정의 |
| `DebuggerAttachmentManagerOptions` | [`packages/embed/lib/debugger/attachment-manager.ts`](../../packages/embed/lib/debugger/attachment-manager.ts) | type DebuggerAttachmentManagerOptions - 타입 별칭 정의 |
| `DebuggerAttachmentResult` | [`packages/embed/lib/debugger/attachment-manager.ts`](../../packages/embed/lib/debugger/attachment-manager.ts) | type DebuggerAttachmentResult - 타입 별칭 정의 |
| `DebuggerClient` | [`packages/embed/lib/debugger/attachment-manager.ts`](../../packages/embed/lib/debugger/attachment-manager.ts) | type DebuggerClient - 타입 별칭 정의 |
| `DebuggerDetachListener` | [`packages/embed/lib/debugger/attachment-manager.ts`](../../packages/embed/lib/debugger/attachment-manager.ts) | type DebuggerDetachListener - 타입 별칭 정의 |
| `DebuggerAttachFailureReason` | [`packages/embed/lib/debugger/chrome-api.ts`](../../packages/embed/lib/debugger/chrome-api.ts) | type DebuggerAttachFailureReason - 타입 별칭 정의 |
| `DebuggerLike` | [`packages/embed/lib/debugger/chrome-api.ts`](../../packages/embed/lib/debugger/chrome-api.ts) | type DebuggerLike - 타입 별칭 정의 |
| `DebuggerOnDetach` | [`packages/embed/lib/debugger/chrome-api.ts`](../../packages/embed/lib/debugger/chrome-api.ts) | type DebuggerOnDetach - 타입 별칭 정의 |
| `DebuggerTarget` | [`packages/embed/lib/debugger/chrome-api.ts`](../../packages/embed/lib/debugger/chrome-api.ts) | type DebuggerTarget - 타입 별칭 정의 |
| `PreviewEmulationDeps` | [`packages/embed/lib/debugger/preview-emulation.ts`](../../packages/embed/lib/debugger/preview-emulation.ts) | type PreviewEmulationDeps - 타입 별칭 정의 |
| `PreviewEmulationService` | [`packages/embed/lib/debugger/preview-emulation.ts`](../../packages/embed/lib/debugger/preview-emulation.ts) | type PreviewEmulationService - 타입 별칭 정의 |
| `PreviewEmulationState` | [`packages/embed/lib/debugger/preview-emulation.ts`](../../packages/embed/lib/debugger/preview-emulation.ts) | type PreviewEmulationState - 타입 별칭 정의 |
| `Baseline` | [`packages/embed/lib/diff/baseline.ts`](../../packages/embed/lib/diff/baseline.ts) | type Baseline - 타입 별칭 정의 |
| `BaselineEntry` | [`packages/embed/lib/diff/baseline.ts`](../../packages/embed/lib/diff/baseline.ts) | type BaselineEntry - 타입 별칭 정의 |
| `ComputedDeclaration` | [`packages/embed/lib/diff/baseline.ts`](../../packages/embed/lib/diff/baseline.ts) | type ComputedDeclaration - 타입 별칭 정의 |
| `BuildDraftResult` | [`packages/embed/lib/diff/draft.ts`](../../packages/embed/lib/diff/draft.ts) | type BuildDraftResult - 타입 별칭 정의 |
| `KeywordProperty` | [`packages/embed/lib/diff/keyword-options.ts`](../../packages/embed/lib/diff/keyword-options.ts) | type KeywordProperty - 타입 별칭 정의 |
| `ParsedRawDeclaration` | [`packages/embed/lib/diff/raw-css.ts`](../../packages/embed/lib/diff/raw-css.ts) | type ParsedRawDeclaration - 타입 별칭 정의 |
| `RawCssIssue` | [`packages/embed/lib/diff/raw-css.ts`](../../packages/embed/lib/diff/raw-css.ts) | type RawCssIssue - 타입 별칭 정의 |
| `RawCssValidation` | [`packages/embed/lib/diff/raw-css.ts`](../../packages/embed/lib/diff/raw-css.ts) | type RawCssValidation - 타입 별칭 정의 |
| `SliderRange` | [`packages/embed/lib/diff/slider-range.ts`](../../packages/embed/lib/diff/slider-range.ts) | type SliderRange - 타입 별칭 정의 |
| `ParsedNumeric` | [`packages/embed/lib/diff/units.ts`](../../packages/embed/lib/diff/units.ts) | type ParsedNumeric - 타입 별칭 정의 |
| `BuildUniqueSelectorOptions` | [`packages/embed/lib/document-target/build-unique-selector.ts`](../../packages/embed/lib/document-target/build-unique-selector.ts) | type BuildUniqueSelectorOptions - 타입 별칭 정의 |
| `UniqueSelectorResult` | [`packages/embed/lib/document-target/build-unique-selector.ts`](../../packages/embed/lib/document-target/build-unique-selector.ts) | type UniqueSelectorResult - 타입 별칭 정의 |
| `BatchDeps` | [`packages/embed/lib/edit-store/batch.ts`](../../packages/embed/lib/edit-store/batch.ts) | type BatchDeps - 타입 별칭 정의 |
| `DeleteOutcome` | [`packages/embed/lib/edit-store/batch.ts`](../../packages/embed/lib/edit-store/batch.ts) | type DeleteOutcome - 타입 별칭 정의 |
| `PostOutcome` | [`packages/embed/lib/edit-store/batch.ts`](../../packages/embed/lib/edit-store/batch.ts) | type PostOutcome - 타입 별칭 정의 |
| `ReleaseOutcome` | [`packages/embed/lib/edit-store/batch.ts`](../../packages/embed/lib/edit-store/batch.ts) | type ReleaseOutcome - 타입 별칭 정의 |
| `SendDraftsResult` | [`packages/embed/lib/edit-store/batch.ts`](../../packages/embed/lib/edit-store/batch.ts) | type SendDraftsResult - 타입 별칭 정의 |
| `UndoOutcome` | [`packages/embed/lib/edit-store/batch.ts`](../../packages/embed/lib/edit-store/batch.ts) | type UndoOutcome - 타입 별칭 정의 |
| `AgentConfigOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type AgentConfigOutcome - 타입 별칭 정의 |
| `BindProjectRootOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type BindProjectRootOutcome - 타입 별칭 정의 |
| `CancelRunOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type CancelRunOutcome - 타입 별칭 정의 |
| `ClearPreviewsOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type ClearPreviewsOutcome - 타입 별칭 정의 |
| `DaemonAdapter` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type DaemonAdapter - 타입 별칭 정의 |
| `DecidePreviewOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type DecidePreviewOutcome - 타입 별칭 정의 |
| `DeleteProjectRootOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type DeleteProjectRootOutcome - 타입 별칭 정의 |
| `GenerateStylePreviewOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type GenerateStylePreviewOutcome - 타입 별칭 정의 |
| `GetAgentsOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type GetAgentsOutcome - 타입 별칭 정의 |
| `GetPreviewsOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type GetPreviewsOutcome - 타입 별칭 정의 |
| `GetRunOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type GetRunOutcome - 타입 별칭 정의 |
| `ProjectRootCandidatesOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type ProjectRootCandidatesOutcome - 타입 별칭 정의 |
| `ProjectRootDeps` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type ProjectRootDeps - 타입 별칭 정의 |
| `ProjectRootRequestOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type ProjectRootRequestOutcome - 타입 별칭 정의 |
| `ProjectRootsOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type ProjectRootsOutcome - 타입 별칭 정의 |
| `RunRouteOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type RunRouteOutcome - INT-20261215-140846 — Headless 실행기 라우트 공통 결과. 데몬 `RunErrorSchema` 본문은 `run-error` 로, 400 `invalid-request` 는 `invalid`, 403(MCP 전용 차단 등)·스키마 불일치는 `network` 로 수렴한다. |
| `StartRunOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type StartRunOutcome - 타입 별칭 정의 |
| `StylePreviewConfigOutcome` | [`packages/embed/lib/edit-store/daemon-adapter.ts`](../../packages/embed/lib/edit-store/daemon-adapter.ts) | type StylePreviewConfigOutcome - INT-20261224-123630 FR-14·FR-18 — 사용자 중단(aborted)은 네트워크 오류와 구분해 문구 없이 끝낸다. |
| `MoveShortcutKey` | [`packages/embed/lib/edit-store/dom-move.ts`](../../packages/embed/lib/edit-store/dom-move.ts) | type MoveShortcutKey - 타입 별칭 정의 |
| `Selection` | [`packages/embed/lib/edit-store/draft-from-context.ts`](../../packages/embed/lib/edit-store/draft-from-context.ts) | type Selection - 타입 별칭 정의 |
| `EditEffects` | [`packages/embed/lib/edit-store/effects.ts`](../../packages/embed/lib/edit-store/effects.ts) | type EditEffects - 타입 별칭 정의 |
| `EditEffectsDeps` | [`packages/embed/lib/edit-store/effects.ts`](../../packages/embed/lib/edit-store/effects.ts) | type EditEffectsDeps - 타입 별칭 정의 |
| `EditStoreProviderProps` | [`packages/embed/lib/edit-store/provider.tsx`](../../packages/embed/lib/edit-store/provider.tsx) | type EditStoreProviderProps - 타입 별칭 정의 |
| `EditStore` | [`packages/embed/lib/edit-store/store-context.ts`](../../packages/embed/lib/edit-store/store-context.ts) | type EditStore - 타입 별칭 정의 |
| `ProjectRootActionOutcome` | [`packages/embed/lib/edit-store/store-context.ts`](../../packages/embed/lib/edit-store/store-context.ts) | type ProjectRootActionOutcome - 타입 별칭 정의 |
| `DraftPatch` | [`packages/embed/lib/edit-store/types.ts`](../../packages/embed/lib/edit-store/types.ts) | type DraftPatch - 편집 패널 입력 변경 patch. edits/units 가 있으면 changes 를 기준선과 대조해 재계산한다. |
| `EditAction` | [`packages/embed/lib/edit-store/types.ts`](../../packages/embed/lib/edit-store/types.ts) | type EditAction - 타입 별칭 정의 |
| `EditItem` | [`packages/embed/lib/edit-store/types.ts`](../../packages/embed/lib/edit-store/types.ts) | type EditItem - 타입 별칭 정의 |
| `EditState` | [`packages/embed/lib/edit-store/types.ts`](../../packages/embed/lib/edit-store/types.ts) | type EditState - 타입 별칭 정의 |
| `MoveCounts` | [`packages/embed/lib/edit-store/types.ts`](../../packages/embed/lib/edit-store/types.ts) | type MoveCounts - INT-20261215-140844 — content 측 DOM 이동 Undo/Redo 카운트. |
| `ProjectRootCandidatesState` | [`packages/embed/lib/edit-store/types.ts`](../../packages/embed/lib/edit-store/types.ts) | type ProjectRootCandidatesState - INT-20261217-182318 — Origin별 루트 후보 조회 상태. |
| `ProjectRootsState` | [`packages/embed/lib/edit-store/types.ts`](../../packages/embed/lib/edit-store/types.ts) | type ProjectRootsState - INT-20261217-182318 — 프로젝트 루트 바인딩·후보 상태. |
| `SendPair` | [`packages/embed/lib/edit-store/types.ts`](../../packages/embed/lib/edit-store/types.ts) | type SendPair - POST /changes 응답의 clientChangeId 짝짓기 결과(B-01 — 응답 순서 비의존). |
| `StackFrame` | [`packages/embed/lib/fiber/debug-stack-parser.ts`](../../packages/embed/lib/fiber/debug-stack-parser.ts) | type StackFrame - 타입 별칭 정의 |
| `DebugSourceLike` | [`packages/embed/lib/fiber/find-fiber.ts`](../../packages/embed/lib/fiber/find-fiber.ts) | type DebugSourceLike - 타입 별칭 정의 |
| `FiberLike` | [`packages/embed/lib/fiber/find-fiber.ts`](../../packages/embed/lib/fiber/find-fiber.ts) | type FiberLike - React 내부 Fiber 의 duck type(버전 간 공통 필드만). |
| `FoundFiber` | [`packages/embed/lib/fiber/find-fiber.ts`](../../packages/embed/lib/fiber/find-fiber.ts) | type FoundFiber - 타입 별칭 정의 |
| `ResolveReactTargetOptions` | [`packages/embed/lib/fiber/resolve-react-target.ts`](../../packages/embed/lib/fiber/resolve-react-target.ts) | type ResolveReactTargetOptions - 타입 별칭 정의 |
| `ResolveReactTargetResult` | [`packages/embed/lib/fiber/resolve-react-target.ts`](../../packages/embed/lib/fiber/resolve-react-target.ts) | type ResolveReactTargetResult - 타입 별칭 정의 |
| `ForceHoverSession` | [`packages/embed/lib/hover-pin/chrome-debugger.ts`](../../packages/embed/lib/hover-pin/chrome-debugger.ts) | type ForceHoverSession - 타입 별칭 정의 |
| `ForceHoverSessionOptions` | [`packages/embed/lib/hover-pin/chrome-debugger.ts`](../../packages/embed/lib/hover-pin/chrome-debugger.ts) | type ForceHoverSessionOptions - 타입 별칭 정의 |
| `HoverPinAttachResult` | [`packages/embed/lib/hover-pin/chrome-debugger.ts`](../../packages/embed/lib/hover-pin/chrome-debugger.ts) | type HoverPinAttachResult - 타입 별칭 정의 |
| `HoverPinFallbackReason` | [`packages/embed/lib/hover-pin/chrome-debugger.ts`](../../packages/embed/lib/hover-pin/chrome-debugger.ts) | type HoverPinFallbackReason - 타입 별칭 정의 |
| `HoverPinAvailability` | [`packages/embed/lib/hover-pin/mode.ts`](../../packages/embed/lib/hover-pin/mode.ts) | type HoverPinAvailability - 타입 별칭 정의 |
| `HoverCloneResult` | [`packages/embed/lib/hover-pin/stylesheet-clone.ts`](../../packages/embed/lib/hover-pin/stylesheet-clone.ts) | type HoverCloneResult - 타입 별칭 정의 |
| `CollectCssVariablesDeps` | [`packages/embed/lib/main-world/css-variables.ts`](../../packages/embed/lib/main-world/css-variables.ts) | type CollectCssVariablesDeps - 타입 별칭 정의 |
| `DeclarationPair` | [`packages/embed/lib/main-world/css-variables.ts`](../../packages/embed/lib/main-world/css-variables.ts) | type DeclarationPair - 타입 별칭 정의 |
| `TokenMatch` | [`packages/embed/lib/main-world/css-variables.ts`](../../packages/embed/lib/main-world/css-variables.ts) | type TokenMatch - 타입 별칭 정의 |
| `CollectAuthoredDeps` | [`packages/embed/lib/main-world/edit-context.ts`](../../packages/embed/lib/main-world/edit-context.ts) | type CollectAuthoredDeps - 타입 별칭 정의 |
| `CollectEditContextDeps` | [`packages/embed/lib/main-world/edit-context.ts`](../../packages/embed/lib/main-world/edit-context.ts) | type CollectEditContextDeps - 타입 별칭 정의 |
| `ColorSchemeWindow` | [`packages/embed/lib/main-world/edit-context.ts`](../../packages/embed/lib/main-world/edit-context.ts) | type ColorSchemeWindow - 타입 별칭 정의 |
| `MountedInstance` | [`packages/embed/lib/main-world/fiber-tree.ts`](../../packages/embed/lib/main-world/fiber-tree.ts) | type MountedInstance - 타입 별칭 정의 |
| `MountedInstanceScan` | [`packages/embed/lib/main-world/fiber-tree.ts`](../../packages/embed/lib/main-world/fiber-tree.ts) | type MountedInstanceScan - 타입 별칭 정의 |
| `MainWorldCollectorDeps` | [`packages/embed/lib/main-world/install.ts`](../../packages/embed/lib/main-world/install.ts) | type MainWorldCollectorDeps - 타입 별칭 정의 |
| `MainWorldCollectorWindow` | [`packages/embed/lib/main-world/install.ts`](../../packages/embed/lib/main-world/install.ts) | type MainWorldCollectorWindow - 타입 별칭 정의 |
| `PickBinding` | [`packages/embed/lib/main-world/install.ts`](../../packages/embed/lib/main-world/install.ts) | type PickBinding - 타입 별칭 정의 |
| `PortalBoundary` | [`packages/embed/lib/main-world/portal.ts`](../../packages/embed/lib/main-world/portal.ts) | type PortalBoundary - 타입 별칭 정의 |
| `PortalScan` | [`packages/embed/lib/main-world/portal.ts`](../../packages/embed/lib/main-world/portal.ts) | type PortalScan - 타입 별칭 정의 |
| `StampOptions` | [`packages/embed/lib/main-world/stamp.ts`](../../packages/embed/lib/main-world/stamp.ts) | type StampOptions - 타입 별칭 정의 |
| `StampResult` | [`packages/embed/lib/main-world/stamp.ts`](../../packages/embed/lib/main-world/stamp.ts) | type StampResult - 타입 별칭 정의 |
| `FeatureMessageSender` | [`packages/embed/lib/messages/background-router.ts`](../../packages/embed/lib/messages/background-router.ts) | type FeatureMessageSender - 타입 별칭 정의 |
| `FeatureRouter` | [`packages/embed/lib/messages/background-router.ts`](../../packages/embed/lib/messages/background-router.ts) | type FeatureRouter - 타입 별칭 정의 |
| `FeatureRouterDeps` | [`packages/embed/lib/messages/background-router.ts`](../../packages/embed/lib/messages/background-router.ts) | type FeatureRouterDeps - 타입 별칭 정의 |
| `TabUpdatedInfo` | [`packages/embed/lib/messages/background-router.ts`](../../packages/embed/lib/messages/background-router.ts) | type TabUpdatedInfo - 타입 별칭 정의 |
| `BridgeChannel` | [`packages/embed/lib/messages/bridge.ts`](../../packages/embed/lib/messages/bridge.ts) | type BridgeChannel - 타입 별칭 정의 |
| `BridgeChannelOptions` | [`packages/embed/lib/messages/bridge.ts`](../../packages/embed/lib/messages/bridge.ts) | type BridgeChannelOptions - 타입 별칭 정의 |
| `BridgeWindowWithEvents` | [`packages/embed/lib/messages/bridge.ts`](../../packages/embed/lib/messages/bridge.ts) | type BridgeWindowWithEvents - 타입 별칭 정의 |
| `ContentMessageHandler` | [`packages/embed/lib/messages/content-router.ts`](../../packages/embed/lib/messages/content-router.ts) | type ContentMessageHandler - 타입 별칭 정의 |
| `ContentRouter` | [`packages/embed/lib/messages/content-router.ts`](../../packages/embed/lib/messages/content-router.ts) | type ContentRouter - 타입 별칭 정의 |
| `ContentFeatures` | [`packages/embed/lib/messages/install-content.ts`](../../packages/embed/lib/messages/install-content.ts) | type ContentFeatures - 타입 별칭 정의 |
| `InstallContentDeps` | [`packages/embed/lib/messages/install-content.ts`](../../packages/embed/lib/messages/install-content.ts) | type InstallContentDeps - 타입 별칭 정의 |
| `RuntimeSend` | [`packages/embed/lib/messages/runtime.ts`](../../packages/embed/lib/messages/runtime.ts) | type RuntimeSend - 타입 별칭 정의 |
| `SendOutcome` | [`packages/embed/lib/messages/runtime.ts`](../../packages/embed/lib/messages/runtime.ts) | type SendOutcome - 타입 별칭 정의 |
| `TabsSend` | [`packages/embed/lib/messages/runtime.ts`](../../packages/embed/lib/messages/runtime.ts) | type TabsSend - 타입 별칭 정의 |
| `TimerApi` | [`packages/embed/lib/messages/runtime.ts`](../../packages/embed/lib/messages/runtime.ts) | type TimerApi - 타입 별칭 정의 |
| `ParseResult` | [`packages/embed/lib/messages/schemas.ts`](../../packages/embed/lib/messages/schemas.ts) | type ParseResult - 타입 별칭 정의 |
| `AgentPreviewClearPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type AgentPreviewClearPayload - INT-20261215-143721 §6.7 — SidePanel/SW→content 에이전트 프리뷰 정리 명령. |
| `AgentPreviewPatch` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type AgentPreviewPatch - INT-20261215-143721 — SidePanel→content 에이전트 프리뷰 패치(change 타깃용 resolvedTargets 선택 첨부). |
| `AgentPreviewResultPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type AgentPreviewResultPayload - INT-20261215-143721 §6.7 — content→SW→SidePanel 에이전트 프리뷰 매칭 결과 회신. |
| `AgentPreviewSetPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type AgentPreviewSetPayload - INT-20261215-143721 §6.7 — SidePanel→SW→content 에이전트 프리뷰 적용 명령. |
| `AuthoredDeclaration` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type AuthoredDeclaration - authored `before` 한 건(B-02 — ② MAIN 수집기 산출). beforeComputed 는 같은 속성의 computed 값. |
| `DomMoveClearHistoryPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type DomMoveClearHistoryPayload - INT-20261215-140844 — SidePanel → SW → content 히스토리 스택 초기화 명령. `revert: true` 면 LIFO Undo 로 DOM 을 원복한 뒤 비운다(FR-09.1 Reset). |
| `DomMoveCommittedPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type DomMoveCommittedPayload - INT-20261215-140844 — content → SW → SidePanel 드롭 커밋 보고. |
| `DomMoveHistoryUpdatedPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type DomMoveHistoryUpdatedPayload - INT-20261215-140844 — content → SW → SidePanel Undo/Redo/원복 결과 동기화. |
| `DomMoveModeSetPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type DomMoveModeSetPayload - INT-20261215-140844 — SidePanel → SW → content 이동 모드 활성/비활성 전환. |
| `DomMoveModeStatePayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type DomMoveModeStatePayload - INT-20261215-140844 — content → SW → SidePanel 이동 모드 상태 통지(reason 은 SW 전용). |
| `DomMoveRedoPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type DomMoveRedoPayload - INT-20261215-140844 — SidePanel → SW → content 이동 Redo 명령. |
| `DomMoveResolveRequestPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type DomMoveResolveRequestPayload - INT-20261215-140844 — ISOLATED → MAIN 이동·기준 요소 React Fiber 좌표 조회 요청. |
| `DomMoveResolveResultPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type DomMoveResolveResultPayload - INT-20261215-140844 — MAIN → ISOLATED 이동·기준 요소 React Fiber 좌표 조회 결과. |
| `DomMoveRevertItemPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type DomMoveRevertItemPayload - INT-20261215-140844 — SidePanel → SW → content 특정 dom_move 항목 DOM 원복 명령. |
| `DomMoveUndoPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type DomMoveUndoPayload - INT-20261215-140844 — SidePanel → SW → content 이동 Undo 명령. |
| `EditContextBridgeRequest` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type EditContextBridgeRequest - ISOLATED → MAIN 브리지 요청: Pick 좌표 + ① 결과(선택) + 층 재선택 인덱스(선택). |
| `EditContextErrorCode` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type EditContextErrorCode - 타입 별칭 정의 |
| `EditContextErrorResult` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type EditContextErrorResult - FR-3 — Pick 바인딩 만료(LRU 축출) 시 MAIN 이 회신하는 오류 payload(좌표 폴백 금지). |
| `EditContextRequestPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type EditContextRequestPayload - ISOLATED → MAIN 편집 컨텍스트 수집 지시(envelope.payload). |
| `EditContextResult` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type EditContextResult - MAIN → ISOLATED → SW → SidePanel 편집 컨텍스트 결과. |
| `Highlight2DNodePayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type Highlight2DNodePayload - 타입 별칭 정의 |
| `InlineStyleLlmResult` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type InlineStyleLlmResult - LLM 패치 적용 결과. self·parent 는 선언 수, children 은 요소 수다. |
| `InlineStylePreviewClearPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type InlineStylePreviewClearPayload - 타입 별칭 정의 |
| `InlineStylePreviewDeclaration` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type InlineStylePreviewDeclaration - 타입 별칭 정의 |
| `InlineStylePreviewReason` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type InlineStylePreviewReason - 타입 별칭 정의 |
| `InlineStylePreviewResultPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type InlineStylePreviewResultPayload - 타입 별칭 정의 |
| `InlineStylePreviewSetPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type InlineStylePreviewSetPayload - 타입 별칭 정의 |
| `LayerStackItem` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type LayerStackItem - MAIN → ISOLATED — 좌표 스택 각 인덱스의 컴포넌트 이름 항목. |
| `LayerStackRequestPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type LayerStackRequestPayload - ISOLATED → MAIN — 우클릭 층 목록 팝업용 좌표 스택 컴포넌트 이름 조회 요청(1회 왕복). |
| `LayerStackResultPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type LayerStackResultPayload - MAIN → ISOLATED — 우클릭 층 목록 팝업용 컴포넌트 이름 조회 결과. |
| `OverlayPickModePayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type OverlayPickModePayload - 타입 별칭 정의 |
| `PickStatePayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PickStatePayload - FR-02 — content 가 Pick 종료/취소를 SidePanel 에 알린다(tabId 는 SW 가 보강). |
| `PickStateReason` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PickStateReason - 타입 별칭 정의 |
| `PreviewClearPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PreviewClearPayload - NFR-05 — SW→content. 탭 이동 시 이전 라우트 프리뷰·마킹·hover 강제 상태 전체 해제. |
| `PreviewEmulationError` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PreviewEmulationError - 타입 별칭 정의 |
| `PreviewEmulationResult` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PreviewEmulationResult - 타입 별칭 정의 |
| `PreviewRekeyPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PreviewRekeyPayload - 타입 별칭 정의 |
| `PreviewRemoveItemPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PreviewRemoveItemPayload - 타입 별칭 정의 |
| `PreviewResetTabPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PreviewResetTabPayload - 타입 별칭 정의 |
| `PreviewSetPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PreviewSetPayload - 타입 별칭 정의 |
| `PreviewSetResultPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PreviewSetResultPayload - E-14 — content 가 PREVIEW_SET 직후 top frame 에서 올리는 타깃 마킹 결과. |
| `PreviewTargets` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PreviewTargets - 타입 별칭 정의 |
| `PreviewToggleItemPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PreviewToggleItemPayload - 타입 별칭 정의 |
| `PreviewViewport` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type PreviewViewport - 타입 별칭 정의 |
| `SetHoverPinPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type SetHoverPinPayload - 타입 별칭 정의 |
| `SetHoverPinResult` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type SetHoverPinResult - 타입 별칭 정의 |
| `SetPreviewEmulationPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type SetPreviewEmulationPayload - 타입 별칭 정의 |
| `StylePreviewContextRequestPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type StylePreviewContextRequestPayload - 타입 별칭 정의 |
| `StylePreviewContextResultPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type StylePreviewContextResultPayload - 타입 별칭 정의 |
| `TabNavigatedPayload` | [`packages/embed/lib/messages/types.ts`](../../packages/embed/lib/messages/types.ts) | type TabNavigatedPayload - NFR-05 — SW→SidePanel. 탭 이동으로 서버 미전송 draft 목록을 무효화한다(tabId 는 SW 생성). |
| `PickController` | [`packages/embed/lib/overlay/controller.ts`](../../packages/embed/lib/overlay/controller.ts) | type PickController - 타입 별칭 정의 |
| `PickControllerDeps` | [`packages/embed/lib/overlay/controller.ts`](../../packages/embed/lib/overlay/controller.ts) | type PickControllerDeps - 타입 별칭 정의 |
| `PickPoint` | [`packages/embed/lib/overlay/controller.ts`](../../packages/embed/lib/overlay/controller.ts) | type PickPoint - 타입 별칭 정의 |
| `DomMoveCommitEvent` | [`packages/embed/lib/overlay/dom-move-controller.ts`](../../packages/embed/lib/overlay/dom-move-controller.ts) | type DomMoveCommitEvent - 타입 별칭 정의 |
| `DomMoveController` | [`packages/embed/lib/overlay/dom-move-controller.ts`](../../packages/embed/lib/overlay/dom-move-controller.ts) | type DomMoveController - 타입 별칭 정의 |
| `DomMoveControllerDeps` | [`packages/embed/lib/overlay/dom-move-controller.ts`](../../packages/embed/lib/overlay/dom-move-controller.ts) | type DomMoveControllerDeps - 타입 별칭 정의 |
| `DomMoveResolvedSources` | [`packages/embed/lib/overlay/dom-move-controller.ts`](../../packages/embed/lib/overlay/dom-move-controller.ts) | type DomMoveResolvedSources - 타입 별칭 정의 |
| `DomMoveHistory` | [`packages/embed/lib/overlay/dom-move-history.ts`](../../packages/embed/lib/overlay/dom-move-history.ts) | type DomMoveHistory - 타입 별칭 정의 |
| `DomMoveHistoryDeps` | [`packages/embed/lib/overlay/dom-move-history.ts`](../../packages/embed/lib/overlay/dom-move-history.ts) | type DomMoveHistoryDeps - 타입 별칭 정의 |
| `MoveEntryState` | [`packages/embed/lib/overlay/dom-move-history.ts`](../../packages/embed/lib/overlay/dom-move-history.ts) | type MoveEntryState - FR-09.4 — 커밋 확정 전 이동의 현재 상태. 'evicted' 는 FIFO 상한 초과로 밀려난 경우, 'absent' 는 clear·revert 등으로 기록이 사라진 경우다. |
| `MoveHistoryCounts` | [`packages/embed/lib/overlay/dom-move-history.ts`](../../packages/embed/lib/overlay/dom-move-history.ts) | type MoveHistoryCounts - 타입 별칭 정의 |
| `MoveHistoryEntry` | [`packages/embed/lib/overlay/dom-move-history.ts`](../../packages/embed/lib/overlay/dom-move-history.ts) | type MoveHistoryEntry - 타입 별칭 정의 |
| `MoveHistoryOutcome` | [`packages/embed/lib/overlay/dom-move-history.ts`](../../packages/embed/lib/overlay/dom-move-history.ts) | type MoveHistoryOutcome - 타입 별칭 정의 |
| `MoveHistoryResetOutcome` | [`packages/embed/lib/overlay/dom-move-history.ts`](../../packages/embed/lib/overlay/dom-move-history.ts) | type MoveHistoryResetOutcome - FR-09.1 — Reset(탭 일괄 초기화) 결과. 원복 실패·기록 누락 시 새로고침 안내 경고를 담는다. |
| `DropIndicator` | [`packages/embed/lib/overlay/drop-indicator.ts`](../../packages/embed/lib/overlay/drop-indicator.ts) | type DropIndicator - 타입 별칭 정의 |
| `DropIndicatorLine` | [`packages/embed/lib/overlay/drop-indicator.ts`](../../packages/embed/lib/overlay/drop-indicator.ts) | type DropIndicatorLine - 타입 별칭 정의 |
| `DropIndicatorOrientation` | [`packages/embed/lib/overlay/drop-indicator.ts`](../../packages/embed/lib/overlay/drop-indicator.ts) | type DropIndicatorOrientation - 타입 별칭 정의 |
| `Highlight` | [`packages/embed/lib/overlay/highlight.ts`](../../packages/embed/lib/overlay/highlight.ts) | type Highlight - 타입 별칭 정의 |
| `HighlightRect` | [`packages/embed/lib/overlay/highlight.ts`](../../packages/embed/lib/overlay/highlight.ts) | type HighlightRect - 타입 별칭 정의 |
| `OverlayHost` | [`packages/embed/lib/overlay/host.ts`](../../packages/embed/lib/overlay/host.ts) | type OverlayHost - 타입 별칭 정의 |
| `LayerMenu` | [`packages/embed/lib/overlay/layer-menu.ts`](../../packages/embed/lib/overlay/layer-menu.ts) | type LayerMenu - 타입 별칭 정의 |
| `LayerMenuDeps` | [`packages/embed/lib/overlay/layer-menu.ts`](../../packages/embed/lib/overlay/layer-menu.ts) | type LayerMenuDeps - 타입 별칭 정의 |
| `LayerMenuItem` | [`packages/embed/lib/overlay/layer-menu.ts`](../../packages/embed/lib/overlay/layer-menu.ts) | type LayerMenuItem - 타입 별칭 정의 |
| `PickExclusion` | [`packages/embed/lib/overlay/pick-guard.ts`](../../packages/embed/lib/overlay/pick-guard.ts) | type PickExclusion - 컨트롤러가 주입 가능한 형태(테스트에서 자기 요소 판정을 단순화). |
| `PairLocation` | [`packages/embed/lib/pairing/read-pair-token.ts`](../../packages/embed/lib/pairing/read-pair-token.ts) | type PairLocation - 타입 별칭 정의 |
| `PairTokenMessage` | [`packages/embed/lib/pairing/read-pair-token.ts`](../../packages/embed/lib/pairing/read-pair-token.ts) | type PairTokenMessage - 타입 별칭 정의 |
| `LayerSelection` | [`packages/embed/lib/pick/layer-selection.ts`](../../packages/embed/lib/pick/layer-selection.ts) | type LayerSelection - 층 식별자 판별 유니언(D-02 · D-06). - 'chain': 확정 좌표 기준 요소에서 parentElement 를 index 회 상향 탐색한 조상 요소 |
| `ResolveLayerTargetDeps` | [`packages/embed/lib/pick/layer-selection.ts`](../../packages/embed/lib/pick/layer-selection.ts) | type ResolveLayerTargetDeps - 타입 별칭 정의 |
| `ResolveLayerTargetInput` | [`packages/embed/lib/pick/layer-selection.ts`](../../packages/embed/lib/pick/layer-selection.ts) | type ResolveLayerTargetInput - 타입 별칭 정의 |
| `ResolveLayerTargetResult` | [`packages/embed/lib/pick/layer-selection.ts`](../../packages/embed/lib/pick/layer-selection.ts) | type ResolveLayerTargetResult - 타입 별칭 정의 |
| `LruMap` | [`packages/embed/lib/pick/lru-map.ts`](../../packages/embed/lib/pick/lru-map.ts) | type LruMap - 타입 별칭 정의 |
| `PickRequestPayload` | [`packages/embed/lib/pick/run-pick.ts`](../../packages/embed/lib/pick/run-pick.ts) | type PickRequestPayload - 타입 별칭 정의 |
| `PickResultPayload` | [`packages/embed/lib/pick/run-pick.ts`](../../packages/embed/lib/pick/run-pick.ts) | type PickResultPayload - 타입 별칭 정의 |
| `RunPickDeps` | [`packages/embed/lib/pick/run-pick.ts`](../../packages/embed/lib/pick/run-pick.ts) | type RunPickDeps - 타입 별칭 정의 |
| `PlainControlKey` | [`packages/embed/lib/plain-controls/catalog.ts`](../../packages/embed/lib/plain-controls/catalog.ts) | type PlainControlKey - 타입 별칭 정의 |
| `PlainControlKind` | [`packages/embed/lib/plain-controls/catalog.ts`](../../packages/embed/lib/plain-controls/catalog.ts) | type PlainControlKind - 타입 별칭 정의 |
| `PlainControlSpec` | [`packages/embed/lib/plain-controls/catalog.ts`](../../packages/embed/lib/plain-controls/catalog.ts) | type PlainControlSpec - 타입 별칭 정의 |
| `PlainControlValue` | [`packages/embed/lib/plain-controls/derive.ts`](../../packages/embed/lib/plain-controls/derive.ts) | type PlainControlValue - 타입 별칭 정의 |
| `EditPromptExtra` | [`packages/embed/lib/plain-controls/generate-edit-prompt.ts`](../../packages/embed/lib/plain-controls/generate-edit-prompt.ts) | type EditPromptExtra - 타입 별칭 정의 |
| `EditPromptGroup` | [`packages/embed/lib/plain-controls/generate-edit-prompt.ts`](../../packages/embed/lib/plain-controls/generate-edit-prompt.ts) | type EditPromptGroup - 타입 별칭 정의 |
| `EditPromptInput` | [`packages/embed/lib/plain-controls/generate-edit-prompt.ts`](../../packages/embed/lib/plain-controls/generate-edit-prompt.ts) | type EditPromptInput - 타입 별칭 정의 |
| `EditPromptLine` | [`packages/embed/lib/plain-controls/generate-edit-prompt.ts`](../../packages/embed/lib/plain-controls/generate-edit-prompt.ts) | type EditPromptLine - 타입 별칭 정의 |
| `EditPromptTarget` | [`packages/embed/lib/plain-controls/generate-edit-prompt.ts`](../../packages/embed/lib/plain-controls/generate-edit-prompt.ts) | type EditPromptTarget - 타입 별칭 정의 |
| `LabelModeLabel` | [`packages/embed/lib/playground/catalog.ts`](../../packages/embed/lib/playground/catalog.ts) | type LabelModeLabel - 타입 별칭 정의 |
| `LinkLayoutLabel` | [`packages/embed/lib/playground/catalog.ts`](../../packages/embed/lib/playground/catalog.ts) | type LinkLayoutLabel - 타입 별칭 정의 |
| `NumberControlSpec` | [`packages/embed/lib/playground/catalog.ts`](../../packages/embed/lib/playground/catalog.ts) | type NumberControlSpec - 타입 별칭 정의 |
| `PlaygroundNumberControlKey` | [`packages/embed/lib/playground/catalog.ts`](../../packages/embed/lib/playground/catalog.ts) | type PlaygroundNumberControlKey - 타입 별칭 정의 |
| `ShadowLabel` | [`packages/embed/lib/playground/catalog.ts`](../../packages/embed/lib/playground/catalog.ts) | type ShadowLabel - 타입 별칭 정의 |
| `LabelMode` | [`packages/embed/lib/playground/types.ts`](../../packages/embed/lib/playground/types.ts) | type LabelMode - 타입 별칭 정의 |
| `LinkLayout` | [`packages/embed/lib/playground/types.ts`](../../packages/embed/lib/playground/types.ts) | type LinkLayout - 타입 별칭 정의 |
| `PlaygroundControlKey` | [`packages/embed/lib/playground/types.ts`](../../packages/embed/lib/playground/types.ts) | type PlaygroundControlKey - 타입 별칭 정의 |
| `PlaygroundGroup` | [`packages/embed/lib/playground/types.ts`](../../packages/embed/lib/playground/types.ts) | type PlaygroundGroup - 타입 별칭 정의 |
| `PlaygroundGroupTarget` | [`packages/embed/lib/playground/types.ts`](../../packages/embed/lib/playground/types.ts) | type PlaygroundGroupTarget - FR-4·Q5=B — 그룹별 대상 컴포넌트 명칭·파일. |
| `PlaygroundGroupTargets` | [`packages/embed/lib/playground/types.ts`](../../packages/embed/lib/playground/types.ts) | type PlaygroundGroupTargets - 타입 별칭 정의 |
| `PlaygroundTarget` | [`packages/embed/lib/playground/types.ts`](../../packages/embed/lib/playground/types.ts) | type PlaygroundTarget - FR-5 — 프롬프트 생성 입력(대상 화면·파일·CSS 변수·그룹 지정·폴백 키). |
| `PlaygroundTargetGroup` | [`packages/embed/lib/playground/types.ts`](../../packages/embed/lib/playground/types.ts) | type PlaygroundTargetGroup - 타입 별칭 정의 |
| `PlaygroundValues` | [`packages/embed/lib/playground/types.ts`](../../packages/embed/lib/playground/types.ts) | type PlaygroundValues - 타입 별칭 정의 |
| `PresetId` | [`packages/embed/lib/playground/types.ts`](../../packages/embed/lib/playground/types.ts) | type PresetId - 타입 별칭 정의 |
| `PresetSelection` | [`packages/embed/lib/playground/types.ts`](../../packages/embed/lib/playground/types.ts) | type PresetSelection - FR-3 — 개별 컨트롤을 수정하면 프리셋 선택은 "사용자 지정"으로 전환된다. |
| `ShadowLevel` | [`packages/embed/lib/playground/types.ts`](../../packages/embed/lib/playground/types.ts) | type ShadowLevel - 타입 별칭 정의 |
| `AgentPreviewApplyInput` | [`packages/embed/lib/preview/controller.ts`](../../packages/embed/lib/preview/controller.ts) | type AgentPreviewApplyInput - 타입 별칭 정의 |
| `AgentPreviewApplyResult` | [`packages/embed/lib/preview/controller.ts`](../../packages/embed/lib/preview/controller.ts) | type AgentPreviewApplyResult - 타입 별칭 정의 |
| `PreviewContext` | [`packages/embed/lib/preview/controller.ts`](../../packages/embed/lib/preview/controller.ts) | type PreviewContext - 타입 별칭 정의 |
| `PreviewController` | [`packages/embed/lib/preview/controller.ts`](../../packages/embed/lib/preview/controller.ts) | type PreviewController - 타입 별칭 정의 |
| `PreviewControllerOptions` | [`packages/embed/lib/preview/controller.ts`](../../packages/embed/lib/preview/controller.ts) | type PreviewControllerOptions - 타입 별칭 정의 |
| `PreviewSetInput` | [`packages/embed/lib/preview/controller.ts`](../../packages/embed/lib/preview/controller.ts) | type PreviewSetInput - 타입 별칭 정의 |
| `PreviewSetResult` | [`packages/embed/lib/preview/controller.ts`](../../packages/embed/lib/preview/controller.ts) | type PreviewSetResult - 타입 별칭 정의 |
| `MutationObserverFactory` | [`packages/embed/lib/preview/engine.ts`](../../packages/embed/lib/preview/engine.ts) | type MutationObserverFactory - 타입 별칭 정의 |
| `MutationObserverLike` | [`packages/embed/lib/preview/engine.ts`](../../packages/embed/lib/preview/engine.ts) | type MutationObserverLike - 타입 별칭 정의 |
| `PreviewEngine` | [`packages/embed/lib/preview/engine.ts`](../../packages/embed/lib/preview/engine.ts) | type PreviewEngine - 타입 별칭 정의 |
| `PreviewEngineOptions` | [`packages/embed/lib/preview/engine.ts`](../../packages/embed/lib/preview/engine.ts) | type PreviewEngineOptions - 타입 별칭 정의 |
| `PreviewEntry` | [`packages/embed/lib/preview/engine.ts`](../../packages/embed/lib/preview/engine.ts) | type PreviewEntry - 타입 별칭 정의 |
| `InlineStyleApplyInput` | [`packages/embed/lib/preview/inline-style.ts`](../../packages/embed/lib/preview/inline-style.ts) | type InlineStyleApplyInput - 타입 별칭 정의 |
| `InlineStyleApplyResult` | [`packages/embed/lib/preview/inline-style.ts`](../../packages/embed/lib/preview/inline-style.ts) | type InlineStyleApplyResult - 타입 별칭 정의 |
| `InlineStyleDeclarationInput` | [`packages/embed/lib/preview/inline-style.ts`](../../packages/embed/lib/preview/inline-style.ts) | type InlineStyleDeclarationInput - 타입 별칭 정의 |
| `InlineStylePreviewTarget` | [`packages/embed/lib/preview/inline-style.ts`](../../packages/embed/lib/preview/inline-style.ts) | type InlineStylePreviewTarget - 타입 별칭 정의 |
| `LayoutIntent` | [`packages/embed/lib/layout/layout-intent.ts`](../../packages/embed/lib/layout/layout-intent.ts) | type LayoutIntent - 배치 컨트롤과 문장 해석이 함께 쓰는 의도 타입 |
| `StyleRequestChoice` | [`packages/embed/lib/style-request/style-choice.ts`](../../packages/embed/lib/style-request/style-choice.ts) | type StyleRequestChoice - 버튼으로 고르게 할 정도·여백·맞춤·그라데이션 |
| `RelatedTargets` | [`packages/embed/lib/preview/inline-style.ts`](../../packages/embed/lib/preview/inline-style.ts) | type RelatedTargets - 타입 별칭 정의 |
| `AgentPreviewRuleInput` | [`packages/embed/lib/preview/rule.ts`](../../packages/embed/lib/preview/rule.ts) | type AgentPreviewRuleInput - 타입 별칭 정의 |
| `PreviewRuleChange` | [`packages/embed/lib/preview/rule.ts`](../../packages/embed/lib/preview/rule.ts) | type PreviewRuleChange - 타입 별칭 정의 |
| `PreviewRuleInput` | [`packages/embed/lib/preview/rule.ts`](../../packages/embed/lib/preview/rule.ts) | type PreviewRuleInput - 타입 별칭 정의 |
| `SafeSelectorResult` | [`packages/embed/lib/preview/targets.ts`](../../packages/embed/lib/preview/targets.ts) | type SafeSelectorResult - 타입 별칭 정의 |
| `TargetOptions` | [`packages/embed/lib/preview/targets.ts`](../../packages/embed/lib/preview/targets.ts) | type TargetOptions - 타입 별칭 정의 |
| `InlinePreviewProperty` | [`packages/embed/lib/style-request/dictionary.ts`](../../packages/embed/lib/style-request/dictionary.ts) | type InlinePreviewProperty - 타입 별칭 정의 |
| `PropertyKeywordEntry` | [`packages/embed/lib/style-request/dictionary.ts`](../../packages/embed/lib/style-request/dictionary.ts) | type PropertyKeywordEntry - 타입 별칭 정의 |
| `SanitizedLlmDeclarations` | [`packages/embed/lib/style-request/llm-declarations.ts`](../../packages/embed/lib/style-request/llm-declarations.ts) | type SanitizedLlmDeclarations - 타입 별칭 정의 |
| `StyleDeclarationLike` | [`packages/embed/lib/style-request/llm-declarations.ts`](../../packages/embed/lib/style-request/llm-declarations.ts) | type StyleDeclarationLike - 타입 별칭 정의 |
| `ParsedStyleDeclaration` | [`packages/embed/lib/style-request/parse-style-request.ts`](../../packages/embed/lib/style-request/parse-style-request.ts) | type ParsedStyleDeclaration - 타입 별칭 정의 |
| `StyleRequestFailure` | [`packages/embed/lib/style-request/parse-style-request.ts`](../../packages/embed/lib/style-request/parse-style-request.ts) | type StyleRequestFailure - 타입 별칭 정의 |
| `StyleRequestFailureReason` | [`packages/embed/lib/style-request/parse-style-request.ts`](../../packages/embed/lib/style-request/parse-style-request.ts) | type StyleRequestFailureReason - 타입 별칭 정의 |
| `StyleRequestLlmFailureReason` | [`packages/embed/lib/style-request/parse-style-request.ts`](../../packages/embed/lib/style-request/parse-style-request.ts) | type StyleRequestLlmFailureReason - INT-20261224-123630 FR-18 — LLM 2단계 진행 상태(로컬 결과 status 와 별개). |
| `StyleRequestLlmState` | [`packages/embed/lib/style-request/parse-style-request.ts`](../../packages/embed/lib/style-request/parse-style-request.ts) | type StyleRequestLlmState - 타입 별칭 정의 |
| `StyleRequestParseResult` | [`packages/embed/lib/style-request/parse-style-request.ts`](../../packages/embed/lib/style-request/parse-style-request.ts) | type StyleRequestParseResult - 타입 별칭 정의 |
| `StyleRequestPreviewState` | [`packages/embed/lib/style-request/parse-style-request.ts`](../../packages/embed/lib/style-request/parse-style-request.ts) | type StyleRequestPreviewState - 타입 별칭 정의 |
| `StyleRequestPreviewStatus` | [`packages/embed/lib/style-request/parse-style-request.ts`](../../packages/embed/lib/style-request/parse-style-request.ts) | type StyleRequestPreviewStatus - 타입 별칭 정의 |
| `StyleRequestPreviewController` | [`packages/embed/lib/style-request/use-style-request-preview.ts`](../../packages/embed/lib/style-request/use-style-request-preview.ts) | type StyleRequestPreviewController - 타입 별칭 정의 |
| `StyleRequestPreviewMessage` | [`packages/embed/lib/style-request/use-style-request-preview.ts`](../../packages/embed/lib/style-request/use-style-request-preview.ts) | type StyleRequestPreviewMessage - 타입 별칭 정의 |
| `StyleRequestPreviewSendMessage` | [`packages/embed/lib/style-request/use-style-request-preview.ts`](../../packages/embed/lib/style-request/use-style-request-preview.ts) | type StyleRequestPreviewSendMessage - 타입 별칭 정의 |
| `StyleRequestPreviewSubscribe` | [`packages/embed/lib/style-request/use-style-request-preview.ts`](../../packages/embed/lib/style-request/use-style-request-preview.ts) | type StyleRequestPreviewSubscribe - 타입 별칭 정의 |
| `UseStyleRequestPreviewOptions` | [`packages/embed/lib/style-request/use-style-request-preview.ts`](../../packages/embed/lib/style-request/use-style-request-preview.ts) | type UseStyleRequestPreviewOptions - 타입 별칭 정의 |
| `CssLayerScan` | [`packages/embed/lib/style/detect-style-system.ts`](../../packages/embed/lib/style/detect-style-system.ts) | type CssLayerScan - 타입 별칭 정의 |
| `CssRuleLike` | [`packages/embed/lib/style/detect-style-system.ts`](../../packages/embed/lib/style/detect-style-system.ts) | type CssRuleLike - 타입 별칭 정의 |
| `DetectStyleContextOptions` | [`packages/embed/lib/style/detect-style-system.ts`](../../packages/embed/lib/style/detect-style-system.ts) | type DetectStyleContextOptions - 타입 별칭 정의 |
| `OwnerNodeLike` | [`packages/embed/lib/style/detect-style-system.ts`](../../packages/embed/lib/style/detect-style-system.ts) | type OwnerNodeLike - 타입 별칭 정의 |
| `StyleSheetLike` | [`packages/embed/lib/style/detect-style-system.ts`](../../packages/embed/lib/style/detect-style-system.ts) | type StyleSheetLike - 타입 별칭 정의 |
| `LayerChainScenario` | [`packages/embed/lib/testing/layer-chain-scenario.ts`](../../packages/embed/lib/testing/layer-chain-scenario.ts) | type LayerChainScenario - 타입 별칭 정의 |
| `ManualRaf` | [`packages/embed/lib/testing/raf.ts`](../../packages/embed/lib/testing/raf.ts) | type ManualRaf - 타입 별칭 정의 |
| `RenderResult` | [`packages/embed/lib/testing/render.tsx`](../../packages/embed/lib/testing/render.tsx) | type RenderResult - 타입 별칭 정의 |
| `FiberSpec` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | type FiberSpec - 타입 별칭 정의 |
| `MutableFiber` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | type MutableFiber - 타입 별칭 정의 |
| `Scenario` | [`packages/embed/lib/testing/synthetic-fiber.ts`](../../packages/embed/lib/testing/synthetic-fiber.ts) | type Scenario - 타입 별칭 정의 |
| `SyntheticMountTree` | [`packages/embed/lib/testing/synthetic-mount-tree.ts`](../../packages/embed/lib/testing/synthetic-mount-tree.ts) | type SyntheticMountTree - 타입 별칭 정의 |
| `SyntheticMountTreeOptions` | [`packages/embed/lib/testing/synthetic-mount-tree.ts`](../../packages/embed/lib/testing/synthetic-mount-tree.ts) | type SyntheticMountTreeOptions - 타입 별칭 정의 |
| `SyntheticPortalTree` | [`packages/embed/lib/testing/synthetic-portal.ts`](../../packages/embed/lib/testing/synthetic-portal.ts) | type SyntheticPortalTree - 타입 별칭 정의 |
| `SyntheticPortalTreeOptions` | [`packages/embed/lib/testing/synthetic-portal.ts`](../../packages/embed/lib/testing/synthetic-portal.ts) | type SyntheticPortalTreeOptions - 타입 별칭 정의 |
| `CssSafetyResult` | [`packages/shared/src/css-safety.ts`](../../packages/shared/src/css-safety.ts) | type CssSafetyResult - 타입 별칭 정의 |
| `CssSafetyViolation` | [`packages/shared/src/css-safety.ts`](../../packages/shared/src/css-safety.ts) | type CssSafetyViolation - 타입 별칭 정의 |
| `ParsedSourceLocation` | [`packages/shared/src/normalize/source-location-format.ts`](../../packages/shared/src/normalize/source-location-format.ts) | type ParsedSourceLocation - 해석 결과: SourceLocation 의 file·line·column. |
| `SourceLocationText` | [`packages/shared/src/normalize/source-location-format.ts`](../../packages/shared/src/normalize/source-location-format.ts) | type SourceLocationText - 포맷 입력: SourceLocation 의 file·line 필수, column 선택(미상 시 1). |
| `TerminalStatus` | [`packages/shared/src/queue/transitions.ts`](../../packages/shared/src/queue/transitions.ts) | type TerminalStatus - 타입 별칭 정의 |
| `BootstrapTokenResponse` | [`packages/shared/src/schemas/auth-bootstrap.ts`](../../packages/shared/src/schemas/auth-bootstrap.ts) | type BootstrapTokenResponse - 타입 별칭 정의 |
| `BridgeEnvelope` | [`packages/shared/src/schemas/bridge.ts`](../../packages/shared/src/schemas/bridge.ts) | type BridgeEnvelope - 타입 별칭 정의 |
| `CoreBridgeMessageType` | [`packages/shared/src/schemas/bridge.ts`](../../packages/shared/src/schemas/bridge.ts) | type CoreBridgeMessageType - 타입 별칭 정의 |
| `VerificationReason` | [`packages/shared/src/schemas/codes.ts`](../../packages/shared/src/schemas/codes.ts) | type VerificationReason - 타입 별칭 정의 |
| `WarningCode` | [`packages/shared/src/schemas/codes.ts`](../../packages/shared/src/schemas/codes.ts) | type WarningCode - 타입 별칭 정의 |
| `CssDeclarationDiff` | [`packages/shared/src/schemas/css-declaration-diff.ts`](../../packages/shared/src/schemas/css-declaration-diff.ts) | type CssDeclarationDiff - 타입 별칭 정의 |
| `CssValueUnit` | [`packages/shared/src/schemas/css-declaration-diff.ts`](../../packages/shared/src/schemas/css-declaration-diff.ts) | type CssValueUnit - 타입 별칭 정의 |
| `DocumentStyleRule` | [`packages/shared/src/schemas/document-target.ts`](../../packages/shared/src/schemas/document-target.ts) | type DocumentStyleRule - 타입 별칭 정의 |
| `DocumentTarget` | [`packages/shared/src/schemas/document-target.ts`](../../packages/shared/src/schemas/document-target.ts) | type DocumentTarget - 타입 별칭 정의 |
| `DocumentTargetKind` | [`packages/shared/src/schemas/document-target.ts`](../../packages/shared/src/schemas/document-target.ts) | type DocumentTargetKind - 타입 별칭 정의 |
| `ChangeMutation` | [`packages/shared/src/schemas/dom-move.ts`](../../packages/shared/src/schemas/dom-move.ts) | type ChangeMutation - 타입 별칭 정의 |
| `DomMoveAction` | [`packages/shared/src/schemas/dom-move.ts`](../../packages/shared/src/schemas/dom-move.ts) | type DomMoveAction - 타입 별칭 정의 |
| `DomMoveMutation` | [`packages/shared/src/schemas/dom-move.ts`](../../packages/shared/src/schemas/dom-move.ts) | type DomMoveMutation - 타입 별칭 정의 |
| `DomMovePosition` | [`packages/shared/src/schemas/dom-move.ts`](../../packages/shared/src/schemas/dom-move.ts) | type DomMovePosition - 타입 별칭 정의 |
| `StyleMutation` | [`packages/shared/src/schemas/dom-move.ts`](../../packages/shared/src/schemas/dom-move.ts) | type StyleMutation - 타입 별칭 정의 |
| `AppliedRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type AppliedRequest - 타입 별칭 정의 |
| `AppliedResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type AppliedResponse - 타입 별칭 정의 |
| `BindProjectRootRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type BindProjectRootRequest - 타입 별칭 정의 |
| `BindProjectRootResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type BindProjectRootResponse - 타입 별칭 정의 |
| `ClaimRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ClaimRequest - 타입 별칭 정의 |
| `ClaimResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ClaimResponse - 타입 별칭 정의 |
| `ClaimTokenMismatchError` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ClaimTokenMismatchError - 타입 별칭 정의 |
| `ConflictError` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ConflictError - 타입 별칭 정의 |
| `DeleteChangeResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type DeleteChangeResponse - 타입 별칭 정의 |
| `DeleteProjectRootQuery` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type DeleteProjectRootQuery - 타입 별칭 정의 |
| `DeleteProjectRootResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type DeleteProjectRootResponse - 타입 별칭 정의 |
| `ForbiddenError` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ForbiddenError - 타입 별칭 정의 |
| `GetChangesQuery` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type GetChangesQuery - 타입 별칭 정의 |
| `GetChangesResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type GetChangesResponse - 타입 별칭 정의 |
| `GetPreviewResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type GetPreviewResponse - 타입 별칭 정의 |
| `GetPreviewsQuery` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type GetPreviewsQuery - 타입 별칭 정의 |
| `GetPreviewsResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type GetPreviewsResponse - 타입 별칭 정의 |
| `HealthResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type HealthResponse - 타입 별칭 정의 |
| `InvalidRequestError` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type InvalidRequestError - 타입 별칭 정의 |
| `NotFoundError` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type NotFoundError - 타입 별칭 정의 |
| `PairCodeResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PairCodeResponse - 타입 별칭 정의 |
| `PendingQuery` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PendingQuery - 타입 별칭 정의 |
| `PendingResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PendingResponse - 타입 별칭 정의 |
| `PostChangesRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PostChangesRequest - 타입 별칭 정의 |
| `PostChangesResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PostChangesResponse - 타입 별칭 정의 |
| `PostPreviewDecisionRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PostPreviewDecisionRequest - 타입 별칭 정의 |
| `PostPreviewDecisionResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PostPreviewDecisionResponse - 타입 별칭 정의 |
| `PostPreviewRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PostPreviewRequest - 타입 별칭 정의 |
| `PostPreviewRequestInput` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PostPreviewRequestInput - 타입 별칭 정의 |
| `PostPreviewResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PostPreviewResponse - 타입 별칭 정의 |
| `PostPreviewsClearRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PostPreviewsClearRequest - 타입 별칭 정의 |
| `PostPreviewsClearResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PostPreviewsClearResponse - 타입 별칭 정의 |
| `ProjectRootCandidatesQuery` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ProjectRootCandidatesQuery - 타입 별칭 정의 |
| `ProjectRootCandidatesResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ProjectRootCandidatesResponse - 타입 별칭 정의 |
| `ProjectRootsResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ProjectRootsResponse - 타입 별칭 정의 |
| `PutProjectRootRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PutProjectRootRequest - 타입 별칭 정의 |
| `PutProjectRootResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type PutProjectRootResponse - 타입 별칭 정의 |
| `ReleaseRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ReleaseRequest - 타입 별칭 정의 |
| `ReleaseResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ReleaseResponse - 타입 별칭 정의 |
| `RenewRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type RenewRequest - 타입 별칭 정의 |
| `RenewResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type RenewResponse - 타입 별칭 정의 |
| `ScreenshotUploadRequest` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ScreenshotUploadRequest - 타입 별칭 정의 |
| `ScreenshotUploadResponse` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type ScreenshotUploadResponse - 타입 별칭 정의 |
| `SkippedItem` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type SkippedItem - 타입 별칭 정의 |
| `TooManyRequestsError` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type TooManyRequestsError - 타입 별칭 정의 |
| `TooManyRequestsReason` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type TooManyRequestsReason - 타입 별칭 정의 |
| `UnauthorizedError` | [`packages/shared/src/schemas/http.ts`](../../packages/shared/src/schemas/http.ts) | type UnauthorizedError - 타입 별칭 정의 |
| `LayerRect` | [`packages/shared/src/schemas/layer-3d.ts`](../../packages/shared/src/schemas/layer-3d.ts) | type LayerRect - 타입 별칭 정의 |
| `ClearPreviewArgs` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type ClearPreviewArgs - 타입 별칭 정의 |
| `GetPreviewStatusArgs` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type GetPreviewStatusArgs - 타입 별칭 정의 |
| `GetScreenshotArgs` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type GetScreenshotArgs - 타입 별칭 정의 |
| `ListPendingChangesArgs` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type ListPendingChangesArgs - 타입 별칭 정의 |
| `MarkChangesAppliedArgs` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type MarkChangesAppliedArgs - 타입 별칭 정의 |
| `McpDomMovePendingChange` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type McpDomMovePendingChange - 타입 별칭 정의 |
| `McpErrorCode` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type McpErrorCode - 타입 별칭 정의 |
| `McpListPendingResult` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type McpListPendingResult - 타입 별칭 정의 |
| `McpPendingChange` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type McpPendingChange - 타입 별칭 정의 |
| `McpStylePendingChange` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type McpStylePendingChange - 타입 별칭 정의 |
| `McpToolError` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type McpToolError - 타입 별칭 정의 |
| `PreviewStylesArgs` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type PreviewStylesArgs - 타입 별칭 정의 |
| `PreviewStylesArgsInput` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type PreviewStylesArgsInput - 타입 별칭 정의 |
| `ReleaseChangesArgs` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type ReleaseChangesArgs - 타입 별칭 정의 |
| `RenewChangesArgs` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type RenewChangesArgs - 타입 별칭 정의 |
| `UserDesiredVisualResult` | [`packages/shared/src/schemas/mcp.ts`](../../packages/shared/src/schemas/mcp.ts) | type UserDesiredVisualResult - 타입 별칭 정의 |
| `ChangeWarning` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | type ChangeWarning - 타입 별칭 정의 |
| `DomMovePendingChange` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | type DomMovePendingChange - 타입 별칭 정의 |
| `DomMovePendingChangeDraftInput` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | type DomMovePendingChangeDraftInput - 타입 별칭 정의 |
| `PendingChange` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | type PendingChange - 타입 별칭 정의 |
| `PendingChangeDraftInput` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | type PendingChangeDraftInput - 타입 별칭 정의 |
| `StylePendingChange` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | type StylePendingChange - 타입 별칭 정의 |
| `StylePendingChangeDraftInput` | [`packages/shared/src/schemas/pending-change.ts`](../../packages/shared/src/schemas/pending-change.ts) | type StylePendingChangeDraftInput - 타입 별칭 정의 |
| `PreviewDecisionAction` | [`packages/shared/src/schemas/preview.ts`](../../packages/shared/src/schemas/preview.ts) | type PreviewDecisionAction - 타입 별칭 정의 |
| `PreviewDeclaration` | [`packages/shared/src/schemas/preview.ts`](../../packages/shared/src/schemas/preview.ts) | type PreviewDeclaration - 타입 별칭 정의 |
| `PreviewPatch` | [`packages/shared/src/schemas/preview.ts`](../../packages/shared/src/schemas/preview.ts) | type PreviewPatch - 타입 별칭 정의 |
| `PreviewPatchInput` | [`packages/shared/src/schemas/preview.ts`](../../packages/shared/src/schemas/preview.ts) | type PreviewPatchInput - 타입 별칭 정의 |
| `PreviewPseudo` | [`packages/shared/src/schemas/preview.ts`](../../packages/shared/src/schemas/preview.ts) | type PreviewPseudo - 타입 별칭 정의 |
| `PreviewSession` | [`packages/shared/src/schemas/preview.ts`](../../packages/shared/src/schemas/preview.ts) | type PreviewSession - 타입 별칭 정의 |
| `PreviewStatus` | [`packages/shared/src/schemas/preview.ts`](../../packages/shared/src/schemas/preview.ts) | type PreviewStatus - 타입 별칭 정의 |
| `PreviewTarget` | [`packages/shared/src/schemas/preview.ts`](../../packages/shared/src/schemas/preview.ts) | type PreviewTarget - 타입 별칭 정의 |
| `PreviewVariant` | [`packages/shared/src/schemas/preview.ts`](../../packages/shared/src/schemas/preview.ts) | type PreviewVariant - 타입 별칭 정의 |
| `PreviewVariantInput` | [`packages/shared/src/schemas/preview.ts`](../../packages/shared/src/schemas/preview.ts) | type PreviewVariantInput - 타입 별칭 정의 |
| `CodeFingerprint` | [`packages/shared/src/schemas/react-target.ts`](../../packages/shared/src/schemas/react-target.ts) | type CodeFingerprint - 타입 별칭 정의 |
| `ComponentNode` | [`packages/shared/src/schemas/react-target.ts`](../../packages/shared/src/schemas/react-target.ts) | type ComponentNode - 타입 별칭 정의 |
| `ReactTarget` | [`packages/shared/src/schemas/react-target.ts`](../../packages/shared/src/schemas/react-target.ts) | type ReactTarget - 타입 별칭 정의 |
| `AgentAdapterId` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type AgentAdapterId - 타입 별칭 정의 |
| `AgentConfigFile` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type AgentConfigFile - 타입 별칭 정의 |
| `AgentPreference` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type AgentPreference - 타입 별칭 정의 |
| `CancelRunResponse` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type CancelRunResponse - 타입 별칭 정의 |
| `DetectedAgent` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type DetectedAgent - 타입 별칭 정의 |
| `GetAgentsQuery` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type GetAgentsQuery - 타입 별칭 정의 |
| `GetAgentsResponse` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type GetAgentsResponse - 타입 별칭 정의 |
| `GetRunResponse` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type GetRunResponse - 타입 별칭 정의 |
| `PostRunRequest` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type PostRunRequest - 타입 별칭 정의 |
| `PostRunResponse` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type PostRunResponse - 타입 별칭 정의 |
| `PutAgentConfigRequest` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type PutAgentConfigRequest - 타입 별칭 정의 |
| `PutAgentConfigResponse` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type PutAgentConfigResponse - 타입 별칭 정의 |
| `RunError` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type RunError - 타입 별칭 정의 |
| `RunErrorCode` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type RunErrorCode - 타입 별칭 정의 |
| `RunLogEntry` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type RunLogEntry - 타입 별칭 정의 |
| `RunLogStreamName` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type RunLogStreamName - 타입 별칭 정의 |
| `RunStatus` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type RunStatus - 타입 별칭 정의 |
| `RunSummary` | [`packages/shared/src/schemas/runner.ts`](../../packages/shared/src/schemas/runner.ts) | type RunSummary - 타입 별칭 정의 |
| `RuntimeFile` | [`packages/shared/src/schemas/runtime-file.ts`](../../packages/shared/src/schemas/runtime-file.ts) | type RuntimeFile - 타입 별칭 정의 |
| `ChangeScope` | [`packages/shared/src/schemas/source-location.ts`](../../packages/shared/src/schemas/source-location.ts) | type ChangeScope - 타입 별칭 정의 |
| `ChangeStatus` | [`packages/shared/src/schemas/source-location.ts`](../../packages/shared/src/schemas/source-location.ts) | type ChangeStatus - 타입 별칭 정의 |
| `FiberKey` | [`packages/shared/src/schemas/source-location.ts`](../../packages/shared/src/schemas/source-location.ts) | type FiberKey - 타입 별칭 정의 |
| `SourceLocation` | [`packages/shared/src/schemas/source-location.ts`](../../packages/shared/src/schemas/source-location.ts) | type SourceLocation - 타입 별칭 정의 |
| `SourceResolution` | [`packages/shared/src/schemas/source-location.ts`](../../packages/shared/src/schemas/source-location.ts) | type SourceResolution - 타입 별칭 정의 |
| `ColorScheme` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type ColorScheme - 타입 별칭 정의 |
| `CssVariableEntry` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type CssVariableEntry - 타입 별칭 정의 |
| `DetectedStyleSystem` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type DetectedStyleSystem - 타입 별칭 정의 |
| `HoverPinMode` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type HoverPinMode - 타입 별칭 정의 |
| `PseudoState` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type PseudoState - 타입 별칭 정의 |
| `RecommendedEditStrategy` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type RecommendedEditStrategy - 타입 별칭 정의 |
| `StyleContext` | [`packages/shared/src/schemas/style-context.ts`](../../packages/shared/src/schemas/style-context.ts) | type StyleContext - 타입 별칭 정의 |
| `GetStylePreviewConfigResponse` | [`packages/shared/src/schemas/style-preview.ts`](../../packages/shared/src/schemas/style-preview.ts) | type GetStylePreviewConfigResponse - 타입 별칭 정의 |
| `LlmProviderId` | [`packages/shared/src/schemas/style-preview.ts`](../../packages/shared/src/schemas/style-preview.ts) | type LlmProviderId - 타입 별칭 정의 |
| `PostStylePreviewGenerateRequest` | [`packages/shared/src/schemas/style-preview.ts`](../../packages/shared/src/schemas/style-preview.ts) | type PostStylePreviewGenerateRequest - 타입 별칭 정의 |
| `PostStylePreviewGenerateResponse` | [`packages/shared/src/schemas/style-preview.ts`](../../packages/shared/src/schemas/style-preview.ts) | type PostStylePreviewGenerateResponse - 타입 별칭 정의 |
| `StylePreviewContext` | [`packages/shared/src/schemas/style-preview.ts`](../../packages/shared/src/schemas/style-preview.ts) | type StylePreviewContext - 타입 별칭 정의 |
| `StylePreviewElementContext` | [`packages/shared/src/schemas/style-preview.ts`](../../packages/shared/src/schemas/style-preview.ts) | type StylePreviewElementContext - 타입 별칭 정의 |
| `StylePreviewErrorCode` | [`packages/shared/src/schemas/style-preview.ts`](../../packages/shared/src/schemas/style-preview.ts) | type StylePreviewErrorCode - 타입 별칭 정의 |
| `StylePreviewPatch` | [`packages/shared/src/schemas/style-preview.ts`](../../packages/shared/src/schemas/style-preview.ts) | type StylePreviewPatch - 타입 별칭 정의 |
| `StylePreviewPatchTarget` | [`packages/shared/src/schemas/style-preview.ts`](../../packages/shared/src/schemas/style-preview.ts) | type StylePreviewPatchTarget - 타입 별칭 정의 |
| `StyleProps` | [`packages/shared/src/schemas/style-props.ts`](../../packages/shared/src/schemas/style-props.ts) | type StyleProps - 타입 별칭 정의 |
| `StylePropsAllowedKey` | [`packages/shared/src/schemas/style-props.ts`](../../packages/shared/src/schemas/style-props.ts) | type StylePropsAllowedKey - 타입 별칭 정의 |
| `ProjectRootBinding` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type ProjectRootBinding - 타입 별칭 정의 |
| `ProjectRootCandidate` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type ProjectRootCandidate - 타입 별칭 정의 |
| `ProjectRootResolutionSource` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type ProjectRootResolutionSource - 타입 별칭 정의 |
| `ProjectRootResolutionSummary` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type ProjectRootResolutionSummary - 타입 별칭 정의 |
| `SourceAnchorVerification` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type SourceAnchorVerification - 타입 별칭 정의 |
| `SourceConfidence` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type SourceConfidence - 타입 별칭 정의 |
| `ChangeRevalidatedItem` | [`packages/shared/src/schemas/ws-events.ts`](../../packages/shared/src/schemas/ws-events.ts) | type ChangeRevalidatedItem - 타입 별칭 정의 |
| `ChangeRevalidatedPayload` | [`packages/shared/src/schemas/ws-events.ts`](../../packages/shared/src/schemas/ws-events.ts) | type ChangeRevalidatedPayload - 타입 별칭 정의 |
| `WsServerEvent` | [`packages/shared/src/schemas/ws-events.ts`](../../packages/shared/src/schemas/ws-events.ts) | type WsServerEvent - 타입 별칭 정의 |
| `WsServerEventType` | [`packages/shared/src/schemas/ws-events.ts`](../../packages/shared/src/schemas/ws-events.ts) | type WsServerEventType - 타입 별칭 정의 |
| `StylePreviewDeclarationResult` | [`packages/shared/src/style-preview-safety.ts`](../../packages/shared/src/style-preview-safety.ts) | type StylePreviewDeclarationResult - 타입 별칭 정의 |
| `FuzzConfig` | [`packages/shared/src/testing/fuzz.ts`](../../packages/shared/src/testing/fuzz.ts) | type FuzzConfig - 타입 별칭 정의 |

