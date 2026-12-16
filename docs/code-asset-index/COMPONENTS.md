# Project Code Asset Index: csspicker-monorepo

- 생성일시: 2026-12-16 15:19:32
- 감지된 환경: JavaScript
- 스캔 대상 디렉터리: `examples/monorepo-pnpm-app/apps/web/src/components`, `examples/monorepo-pnpm-app/packages/ui/src`, `examples/monorepo-pnpm-app/packages/ui/src/components`, `examples/tanstack-start-react19-vite8/src/components`, `examples/vite-react18-mui-v5/src/components`, `examples/vite-react19-shadcn-tw4/src/components`, `examples/vite-react19-shadcn-tw4/src/components/ui`, `examples/vite-react19-shadcn-tw4/src/lib`, `packages/extension/components`, `packages/extension/components/ui`, `packages/extension/lib`, `packages/extension/lib/agent-preview`, `packages/extension/lib/agent-run`, `packages/extension/lib/background`, `packages/extension/lib/bridge`, `packages/extension/lib/chrome`, `packages/extension/lib/daemon-client`, `packages/extension/lib/debugger`, `packages/extension/lib/diff`, `packages/extension/lib/document-target`, `packages/extension/lib/edit-store`, `packages/extension/lib/fiber`, `packages/extension/lib/fingerprint`, `packages/extension/lib/hover-pin`, `packages/extension/lib/ids`, `packages/extension/lib/main-world`, `packages/extension/lib/messages`, `packages/extension/lib/overlay`, `packages/extension/lib/pairing`, `packages/extension/lib/pick`, `packages/extension/lib/plain-controls`, `packages/extension/lib/playground`, `packages/extension/lib/preview`, `packages/extension/lib/selector`, `packages/extension/lib/style`, `packages/extension/lib/testing`, `packages/shared`, `packages/shared/src`, `packages/shared/src/normalize`, `packages/shared/src/queue`, `packages/shared/src/schemas`, `packages/shared/src/testing`
- 총 인덱싱 자산: 831 건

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
| `TokenButton` | [`examples/vite-react19-shadcn-tw4/src/components/TokenButton.tsx`](../../examples/vite-react19-shadcn-tw4/src/components/TokenButton.tsx) | TokenButton() - UI 컴포넌트 |
| `UpgradeButton` | [`examples/vite-react19-shadcn-tw4/src/components/UpgradeButton.tsx`](../../examples/vite-react19-shadcn-tw4/src/components/UpgradeButton.tsx) | UpgradeButton() - UI 컴포넌트 |
| `Button` | [`examples/vite-react19-shadcn-tw4/src/components/ui/Button.tsx`](../../examples/vite-react19-shadcn-tw4/src/components/ui/Button.tsx) | Button({ className, variant = 'default', type = 'button', ...props }: ButtonProps) - UI 컴포넌트 |
| `Popover` | [`examples/vite-react19-shadcn-tw4/src/components/ui/Popover.tsx`](../../examples/vite-react19-shadcn-tw4/src/components/ui/Popover.tsx) | Popover({ trigger, children }: PopoverProps) - UI 컴포넌트 |
| `AdvancedOptions` | [`packages/extension/components/AdvancedOptions.tsx`](../../packages/extension/components/AdvancedOptions.tsx) | AdvancedOptions({ open, onOpenChange, badges, children }: AdvancedOptionsProps) - UI 컴포넌트 |
| `AgentPreviewPanel` | [`packages/extension/components/AgentPreviewPanel.tsx`](../../packages/extension/components/AgentPreviewPanel.tsx) | AgentPreviewPanel(...) - UI 컴포넌트 |
| `AgentRunStatus` | [`packages/extension/components/AgentRunStatus.tsx`](../../packages/extension/components/AgentRunStatus.tsx) | AgentRunStatus({ state, onSelectMode, onCancel, onRefresh }: AgentRunStatusProps) - UI 컴포넌트 |
| `BatchQueue` | [`packages/extension/components/BatchQueue.tsx`](../../packages/extension/components/BatchQueue.tsx) | BatchQueue(...) - UI 컴포넌트 |
| `Breadcrumb` | [`packages/extension/components/Breadcrumb.tsx`](../../packages/extension/components/Breadcrumb.tsx) | Breadcrumb(...) - UI 컴포넌트 |
| `ConnectionStatus` | [`packages/extension/components/ConnectionStatus.tsx`](../../packages/extension/components/ConnectionStatus.tsx) | ConnectionStatus({ state }: ConnectionStatusProps) - UI 컴포넌트 |
| `DeclarationRow` | [`packages/extension/components/DeclarationRow.tsx`](../../packages/extension/components/DeclarationRow.tsx) | DeclarationRow(...) - UI 컴포넌트 |
| `EditPanel` | [`packages/extension/components/EditPanel.tsx`](../../packages/extension/components/EditPanel.tsx) | EditPanel(...) - UI 컴포넌트 |
| `EditPromptPreview` | [`packages/extension/components/EditPromptPreview.tsx`](../../packages/extension/components/EditPromptPreview.tsx) | EditPromptPreview({ value, onNotice }: EditPromptPreviewProps) - UI 컴포넌트 |
| `HoverPinToggle` | [`packages/extension/components/HoverPinToggle.tsx`](../../packages/extension/components/HoverPinToggle.tsx) | HoverPinToggle(...) - UI 컴포넌트 |
| `InstanceImpactBadge` | [`packages/extension/components/InstanceImpactBadge.tsx`](../../packages/extension/components/InstanceImpactBadge.tsx) | InstanceImpactBadge(...) - UI 컴포넌트 |
| `KeywordSegment` | [`packages/extension/components/KeywordSegment.tsx`](../../packages/extension/components/KeywordSegment.tsx) | KeywordSegment({ property, options, value, onSelect }: KeywordSegmentProps) - UI 컴포넌트 |
| `NoteInput` | [`packages/extension/components/NoteInput.tsx`](../../packages/extension/components/NoteInput.tsx) | NoteInput({ value, onChange }: NoteInputProps) - UI 컴포넌트 |
| `PairingBanner` | [`packages/extension/components/PairingBanner.tsx`](../../packages/extension/components/PairingBanner.tsx) | PairingBanner({ autoStatus, onCopyFallback }: PairingBannerProps) - UI 컴포넌트 |
| `PickToolbar` | [`packages/extension/components/PickToolbar.tsx`](../../packages/extension/components/PickToolbar.tsx) | PickToolbar(...) - UI 컴포넌트 |
| `PlainControlsSection` | [`packages/extension/components/PlainControlsSection.tsx`](../../packages/extension/components/PlainControlsSection.tsx) | PlainControlsSection({ item, onChange }: PlainControlsSectionProps) - UI 컴포넌트 |
| `PlaygroundNumberField` | [`packages/extension/components/PlaygroundNumberField.tsx`](../../packages/extension/components/PlaygroundNumberField.tsx) | PlaygroundNumberField(...) - UI 컴포넌트 |
| `PreviewEmulationToggle` | [`packages/extension/components/PreviewEmulationToggle.tsx`](../../packages/extension/components/PreviewEmulationToggle.tsx) | PreviewEmulationToggle(...) - UI 컴포넌트 |
| `QueueItemRow` | [`packages/extension/components/QueueItemRow.tsx`](../../packages/extension/components/QueueItemRow.tsx) | QueueItemRow(...) - UI 컴포넌트 |
| `RangeInput` | [`packages/extension/components/RangeInput.tsx`](../../packages/extension/components/RangeInput.tsx) | RangeInput(...) - UI 컴포넌트 |
| `RawCssInput` | [`packages/extension/components/RawCssInput.tsx`](../../packages/extension/components/RawCssInput.tsx) | RawCssInput({ value, onChange }: RawCssInputProps) - UI 컴포넌트 |
| `ScopeSelector` | [`packages/extension/components/ScopeSelector.tsx`](../../packages/extension/components/ScopeSelector.tsx) | ScopeSelector(...) - UI 컴포넌트 |
| `StatusBadge` | [`packages/extension/components/StatusBadge.tsx`](../../packages/extension/components/StatusBadge.tsx) | StatusBadge(...) - UI 컴포넌트 |
| `StyleRequestInput` | [`packages/extension/components/StyleRequestInput.tsx`](../../packages/extension/components/StyleRequestInput.tsx) | StyleRequestInput({ value, onChange }: StyleRequestInputProps) - UI 컴포넌트 |
| `UnitSelect` | [`packages/extension/components/UnitSelect.tsx`](../../packages/extension/components/UnitSelect.tsx) | UnitSelect({ value, onChange, label = '단위' }: UnitSelectProps) - UI 컴포넌트 |
| `ValueSlider` | [`packages/extension/components/ValueSlider.tsx`](../../packages/extension/components/ValueSlider.tsx) | ValueSlider({ property, value, unit, onChange }: ValueSliderProps) - UI 컴포넌트 |
| `SCOPE_LABELS` | [`packages/extension/components/scope-labels.ts`](../../packages/extension/components/scope-labels.ts) | SCOPE_LABELS: React.FC - FR-1·FR-5 — scope 3종을 CSS 비전문가용 쉬운 말로 표시한다(ScopeSelector·QueueItemRow 공유). |
| `Badge` | [`packages/extension/components/ui/Badge.tsx`](../../packages/extension/components/ui/Badge.tsx) | Badge({ tone = 'neutral', size = 'xs', className, ...props }: BadgeProps) - UI 컴포넌트 |
| `Banner` | [`packages/extension/components/ui/Banner.tsx`](../../packages/extension/components/ui/Banner.tsx) | Banner<T extends BannerElement = 'div'>(...) - UI 컴포넌트 |
| `Button` | [`packages/extension/components/ui/Button.tsx`](../../packages/extension/components/ui/Button.tsx) | Button(...) - UI 컴포넌트 |
| `Input` | [`packages/extension/components/ui/Input.tsx`](../../packages/extension/components/ui/Input.tsx) | Input({ size = 'sm', mono = false, className, ...props }: InputProps) - UI 컴포넌트 |
| `Panel` | [`packages/extension/components/ui/Panel.tsx`](../../packages/extension/components/ui/Panel.tsx) | Panel<T extends PanelElement = 'div'>(...) - UI 컴포넌트 |
| `Select` | [`packages/extension/components/ui/Select.tsx`](../../packages/extension/components/ui/Select.tsx) | Select({ size = 'sm', className, ...props }: SelectProps) - UI 컴포넌트 |
| `Textarea` | [`packages/extension/components/ui/Textarea.tsx`](../../packages/extension/components/ui/Textarea.tsx) | Textarea({ size = 'md', mono = false, className, ...props }: TextareaProps) - UI 컴포넌트 |
| `ToggleButton` | [`packages/extension/components/ui/ToggleButton.tsx`](../../packages/extension/components/ui/ToggleButton.tsx) | ToggleButton({ pressed, tone = 'slate', ...props }: ToggleButtonProps) - UI 컴포넌트 |
| `EditStoreProvider` | [`packages/extension/lib/edit-store/provider.tsx`](../../packages/extension/lib/edit-store/provider.tsx) | EditStoreProvider({ children, runtime, batch, tabs }: EditStoreProviderProps) - UI 컴포넌트 |

## 2. Custom Hooks

| 훅 명칭 | 정의 파일 | 시그니처 / 반환 요약 |
| :--- | :--- | :--- |
| `useClipboardCopy` | [`packages/extension/components/use-clipboard-copy.ts`](../../packages/extension/components/use-clipboard-copy.ts) | useClipboardCopy(...) - 커스텀 훅 |
| `useAgentPreviews` | [`packages/extension/lib/agent-preview/use-agent-previews.ts`](../../packages/extension/lib/agent-preview/use-agent-previews.ts) | useAgentPreviews(...) - 커스텀 훅 |
| `useAgentRun` | [`packages/extension/lib/agent-run/use-agent-run.ts`](../../packages/extension/lib/agent-run/use-agent-run.ts) | useAgentRun(...) - 커스텀 훅 |
| `useEditStore` | [`packages/extension/lib/edit-store/use-edit-store.ts`](../../packages/extension/lib/edit-store/use-edit-store.ts) | useEditStore(...) - 커스텀 훅 |

## 3. Utilities & Helpers

| 함수 / 심볼 | 정의 파일 | 시그니처 / 요약 |
| :--- | :--- | :--- |
| `cn` | [`examples/vite-react19-shadcn-tw4/src/lib/cn.ts`](../../examples/vite-react19-shadcn-tw4/src/lib/cn.ts) | cn(...inputs: ClassValue[]) - 공통 함수/유틸리티 |
| `cn` | [`packages/extension/components/ui/cn.ts`](../../packages/extension/components/ui/cn.ts) | cn(...values: ReadonlyArray<ClassValue>) - 공통 함수/유틸리티 |
| `actionOfWsEvent` | [`packages/extension/lib/agent-run/agent-run-state.ts`](../../packages/extension/lib/agent-run/agent-run-state.ts) | actionOfWsEvent(...) - run:* WS 이벤트 → 리듀서 액션(그 외 이벤트는 null). |
| `canRunHeadless` | [`packages/extension/lib/agent-run/agent-run-state.ts`](../../packages/extension/lib/agent-run/agent-run-state.ts) | canRunHeadless(...) - Headless 실행 가능 여부 — 목록 수신 완료 + 활성 에이전트 존재 + MCP 큐 모드 아님. |
| `isRunActive` | [`packages/extension/lib/agent-run/agent-run-state.ts`](../../packages/extension/lib/agent-run/agent-run-state.ts) | isRunActive(...) - 유틸리티 함수 |
| `modeOf` | [`packages/extension/lib/agent-run/agent-run-state.ts`](../../packages/extension/lib/agent-run/agent-run-state.ts) | modeOf(...) - 유틸리티 함수 |
| `reduceAgentRun` | [`packages/extension/lib/agent-run/agent-run-state.ts`](../../packages/extension/lib/agent-run/agent-run-state.ts) | reduceAgentRun(...) - 유틸리티 함수 |
| `createBackgroundFeatureRouter` | [`packages/extension/lib/background/feature-router.ts`](../../packages/extension/lib/background/feature-router.ts) | createBackgroundFeatureRouter(...) - 유틸리티 함수 |
| `createTabSessionRegistry` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | createTabSessionRegistry(...) - ① 소유 탭 상태(프레임별 세션 nonce). 탭 종료 시 정리한다. |
| `handleRuntimeMessage` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | handleRuntimeMessage(...) - 처리 대상이 아니면 null(다른 리스너·SidePanel 이 처리). |
| `handleTabRemoved` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | handleTabRemoved(...) - chrome.tabs.onRemoved → 탭 세션 정리 + `tab:removed { tabId }` 발행(② 드래프트·debugger 정리 트리거). |
| `hardenPairingStorage` | [`packages/extension/lib/background/pairing-storage-init.ts`](../../packages/extension/lib/background/pairing-storage-init.ts) | hardenPairingStorage(...) - Service Worker 기동 시 페어링 저장소를 강화한다. - `storage.session` 접근 레벨을 신뢰된 확장 컨텍스트(`TRUSTED_CONTEXTS`)로 고정한다. |
| `createNonce` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | createNonce(...) - CSPRNG 16바이트(32자 hex) 세션 nonce. |
| `isSameWindowEnvelope` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | isSameWindowEnvelope(...) - envelope 형식만 검사(ns·스키마). nonce 미확정 상태의 핸드셰이크 수신에 사용한다. |
| `isTrustedMessage` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | isTrustedMessage(...) - 수신 검증: event.source === window AND event.origin === window.location.origin AND ns·nonce 일치. 하나라도 불일치하면 false(폐기). |
| `postEnvelope` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | postEnvelope(...) - 동일 출처로만 전달(targetOrigin = 현재 문서 origin, '*' 금지). |
| `createIsolatedBridge` | [`packages/extension/lib/bridge/isolated-bridge.ts`](../../packages/extension/lib/bridge/isolated-bridge.ts) | createIsolatedBridge(...) - 유틸리티 함수 |
| `createMainWorldBridge` | [`packages/extension/lib/bridge/main-world-bridge.ts`](../../packages/extension/lib/bridge/main-world-bridge.ts) | createMainWorldBridge(...) - 유틸리티 함수 |
| `createPairingAutoWatch` | [`packages/extension/lib/chrome/pairing-auto.ts`](../../packages/extension/lib/chrome/pairing-auto.ts) | createPairingAutoWatch(...) - 유틸리티 함수 |
| `enableActionOpensSidePanel` | [`packages/extension/lib/chrome/sidepanel-action.ts`](../../packages/extension/lib/chrome/sidepanel-action.ts) | enableActionOpensSidePanel(...) - 툴바 action 클릭 시 SidePanel 을 열도록 동작을 설정한다. action 미선언·API 미지원 환경에서는 실패하며, 이는 best-effort 로 삼켜 Service Worker 기동을 막지 않는다. |
| `activeTabIdOf` | [`packages/extension/lib/chrome/tabs-activity.ts`](../../packages/extension/lib/chrome/tabs-activity.ts) | activeTabIdOf(...) - 유틸리티 함수 |
| `computeBackoffDelay` | [`packages/extension/lib/daemon-client/backoff.ts`](../../packages/extension/lib/daemon-client/backoff.ts) | computeBackoffDelay(...) - attempt(0부터) 번째 재연결 지연(ms). rand 는 [0, 1) 난수원(테스트 주입). |
| `createDaemonConnection` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | createDaemonConnection(...) - 유틸리티 함수 |
| `wsProtocols` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | wsProtocols(...) - 유틸리티 함수 |
| `wsUrl` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | wsUrl(...) - 유틸리티 함수 |
| `daemonUrl` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | daemonUrl(...) - 유틸리티 함수 |
| `isSafeDaemonPath` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | isSafeDaemonPath(...) - `/`로 시작하는 절대 경로만 허용(`//host`·`@host` 등 authority 주입 차단). |
| `clearPairing` | [`packages/extension/lib/daemon-client/pairing-store.ts`](../../packages/extension/lib/daemon-client/pairing-store.ts) | clearPairing(...) - 유틸리티 함수 |
| `isPairing` | [`packages/extension/lib/daemon-client/pairing-store.ts`](../../packages/extension/lib/daemon-client/pairing-store.ts) | isPairing(...) - 유틸리티 함수 |
| `loadPairing` | [`packages/extension/lib/daemon-client/pairing-store.ts`](../../packages/extension/lib/daemon-client/pairing-store.ts) | loadPairing(...) - 유틸리티 함수 |
| `savePairing` | [`packages/extension/lib/daemon-client/pairing-store.ts`](../../packages/extension/lib/daemon-client/pairing-store.ts) | savePairing(...) - 유틸리티 함수 |
| `probeDaemon` | [`packages/extension/lib/daemon-client/probe.ts`](../../packages/extension/lib/daemon-client/probe.ts) | probeDaemon(...) - 유틸리티 함수 |
| `probePorts` | [`packages/extension/lib/daemon-client/probe.ts`](../../packages/extension/lib/daemon-client/probe.ts) | probePorts(...) - 마지막 성공 포트(유효할 때) → 49152~49161(중복 제외) 순서. |
| `computeSyncResolved` | [`packages/extension/lib/daemon-client/resync.ts`](../../packages/extension/lib/daemon-client/resync.ts) | computeSyncResolved(...) - 유틸리티 함수 |
| `missingFromPending` | [`packages/extension/lib/daemon-client/resync.ts`](../../packages/extension/lib/daemon-client/resync.ts) | missingFromPending(...) - pending/claimed 응답에 없는(=종결 후보) 로컬 ID 목록. |
| `createDebuggerAttachmentManager` | [`packages/extension/lib/debugger/attachment-manager.ts`](../../packages/extension/lib/debugger/attachment-manager.ts) | createDebuggerAttachmentManager(...) - 유틸리티 함수 |
| `reasonOfAttachError` | [`packages/extension/lib/debugger/chrome-api.ts`](../../packages/extension/lib/debugger/chrome-api.ts) | reasonOfAttachError(...) - DevTools·다른 디버거·Playwright CDP 점유는 충돌로 분류해 폴백 안내를 구분한다(E-05). |
| `createPreviewEmulationService` | [`packages/extension/lib/debugger/preview-emulation.ts`](../../packages/extension/lib/debugger/preview-emulation.ts) | createPreviewEmulationService(...) - 유틸리티 함수 |
| `collectChanges` | [`packages/extension/lib/diff/baseline.ts`](../../packages/extension/lib/diff/baseline.ts) | collectChanges(...) - edited(속성 → 사용자 입력값)에서 기준선과 다른 값만 CssDeclarationDiff 로 만든다. - 값이 비어 있으면 변경으로 보지 않는다. |
| `createBaseline` | [`packages/extension/lib/diff/baseline.ts`](../../packages/extension/lib/diff/baseline.ts) | createBaseline(...) - authored(before)가 있으면 그것을, 없으면 computed 값을 기준선으로 쓴다. |
| `buildDraft` | [`packages/extension/lib/diff/draft.ts`](../../packages/extension/lib/diff/draft.ts) | buildDraft(...) - 유틸리티 함수 |
| `keywordOptionsOf` | [`packages/extension/lib/diff/keyword-options.ts`](../../packages/extension/lib/diff/keyword-options.ts) | keywordOptionsOf(...) - 유틸리티 함수 |
| `parseRawDeclarations` | [`packages/extension/lib/diff/raw-css.ts`](../../packages/extension/lib/diff/raw-css.ts) | parseRawDeclarations(...) - `prop: value` 선언만 파싱한다. at-rule(`@…`)·선언 0건은 버린다. |
| `validateRawCss` | [`packages/extension/lib/diff/raw-css.ts`](../../packages/extension/lib/diff/raw-css.ts) | validateRawCss(...) - 단일 경계 판정. 선언 0건·at-rule 여부는 여기서 판단하지 않는다(전송 가능성은 draft 에서). |
| `sliderRangeOf` | [`packages/extension/lib/diff/slider-range.ts`](../../packages/extension/lib/diff/slider-range.ts) | sliderRangeOf(...) - 유틸리티 함수 |
| `tokenHintOf` | [`packages/extension/lib/diff/token-hint.ts`](../../packages/extension/lib/diff/token-hint.ts) | tokenHintOf(...) - 유틸리티 함수 |
| `applyUnit` | [`packages/extension/lib/diff/units.ts`](../../packages/extension/lib/diff/units.ts) | applyUnit(...) - 사용자 입력을 선택 단위의 최종 `after` 문자열로 만든다. px↔rem 은 입력에 붙은 단위를 근거로 환산하고, % 는 숫자 그대로 `%` 를 붙인다. |
| `parseNumeric` | [`packages/extension/lib/diff/units.ts`](../../packages/extension/lib/diff/units.ts) | parseNumeric(...) - 숫자(단위 접미 허용)를 파싱한다. 숫자가 아니면 null. |
| `parseNumericWithUnit` | [`packages/extension/lib/diff/units.ts`](../../packages/extension/lib/diff/units.ts) | parseNumericWithUnit(...) - 유틸리티 함수 |
| `pxToRem` | [`packages/extension/lib/diff/units.ts`](../../packages/extension/lib/diff/units.ts) | pxToRem(...) - root font-size 가 0 이하이면 환산하지 않고 원값을 유지한다(0 나눗셈 방지). |
| `remToPx` | [`packages/extension/lib/diff/units.ts`](../../packages/extension/lib/diff/units.ts) | remToPx(...) - 유틸리티 함수 |
| `buildUniqueSelector` | [`packages/extension/lib/document-target/build-unique-selector.ts`](../../packages/extension/lib/document-target/build-unique-selector.ts) | buildUniqueSelector(...) - 유틸리티 함수 |
| `collectDocumentTarget` | [`packages/extension/lib/document-target/collect-document-target.ts`](../../packages/extension/lib/document-target/collect-document-target.ts) | collectDocumentTarget(...) - 유틸리티 함수 |
| `collectStyleRules` | [`packages/extension/lib/document-target/collect-style-rules.ts`](../../packages/extension/lib/document-target/collect-style-rules.ts) | collectStyleRules(...) - 선택 요소에 매칭되는 원본 <style> 규칙(최대 DOCUMENT_TARGET_LIMITS.styleRules). `:hover` 등 상태 규칙은 미수집. |
| `isRuntimeInjectedStyle` | [`packages/extension/lib/document-target/collect-style-rules.ts`](../../packages/extension/lib/document-target/collect-style-rules.ts) | isRuntimeInjectedStyle(...) - 원본 HTML 에 없는 런타임 주입 <style>(자기 프리뷰·Shadow DOM·Tailwind CDN)이면 true. |
| `sourceStyleElements` | [`packages/extension/lib/document-target/collect-style-rules.ts`](../../packages/extension/lib/document-target/collect-style-rules.ts) | sourceStyleElements(...) - styleIndex 기준 목록 — 런타임 주입분을 제외한 문서 순서의 <style>. |
| `definitionLocationTextOf` | [`packages/extension/lib/edit-store/batch.ts`](../../packages/extension/lib/edit-store/batch.ts) | definitionLocationTextOf(...) - 유틸리티 함수 |
| `deleteChange` | [`packages/extension/lib/edit-store/batch.ts`](../../packages/extension/lib/edit-store/batch.ts) | deleteChange(...) - 유틸리티 함수 |
| `forceRelease` | [`packages/extension/lib/edit-store/batch.ts`](../../packages/extension/lib/edit-store/batch.ts) | forceRelease(...) - D-22 강제 해제 — 사용자 확인 1회 후 기존 POST /changes/release 를 호출한다. |
| `releaseChanges` | [`packages/extension/lib/edit-store/batch.ts`](../../packages/extension/lib/edit-store/batch.ts) | releaseChanges(...) - 유틸리티 함수 |
| `sendDrafts` | [`packages/extension/lib/edit-store/batch.ts`](../../packages/extension/lib/edit-store/batch.ts) | sendDrafts(...) - 현재 탭 draft 를 한 번에 전송하고, 응답을 clientChangeId → 데몬 id 로 재키잉한다. |
| `undoItem` | [`packages/extension/lib/edit-store/batch.ts`](../../packages/extension/lib/edit-store/batch.ts) | undoItem(...) - draft 는 로컬 삭제, pending 은 DELETE /changes/:id. claimed 는 잠금(E-10). |
| `createDaemonAdapter` | [`packages/extension/lib/edit-store/daemon-adapter.ts`](../../packages/extension/lib/edit-store/daemon-adapter.ts) | createDaemonAdapter(...) - 유틸리티 함수 |
| `domMoveEditItemOf` | [`packages/extension/lib/edit-store/dom-move.ts`](../../packages/extension/lib/edit-store/dom-move.ts) | domMoveEditItemOf(...) - content 의 DOM_MOVE_COMMITTED 를 큐 항목으로 변환한다. `hiddenByUndo` 가 true 면 커밋 확정 전 Undo 된 이동으로, 숨김 항목(Redo 대상)으로만 기록한다(FR-09.4). |
| `domMoveShortcutOf` | [`packages/extension/lib/edit-store/dom-move.ts`](../../packages/extension/lib/edit-store/dom-move.ts) | domMoveShortcutOf(...) - 키 입력을 이동 Undo/Redo 단축키로 판정한다. 전송 중(FR-09.2)이거나 해당 카운트가 0 이면 null. 편집 가능한 포커스 대상 여부는 호출부가 먼저 거른다. |
| `originOfUrl` | [`packages/extension/lib/edit-store/dom-move.ts`](../../packages/extension/lib/edit-store/dom-move.ts) | originOfUrl(...) - 유틸리티 함수 |
| `draftFromContext` | [`packages/extension/lib/edit-store/draft-from-context.ts`](../../packages/extension/lib/edit-store/draft-from-context.ts) | draftFromContext(...) - 유틸리티 함수 |
| `createEditEffects` | [`packages/extension/lib/edit-store/effects.ts`](../../packages/extension/lib/edit-store/effects.ts) | createEditEffects(...) - 유틸리티 함수 |
| `editReducer` | [`packages/extension/lib/edit-store/reducer.ts`](../../packages/extension/lib/edit-store/reducer.ts) | editReducer(...) - 유틸리티 함수 |
| `canResetTab` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | canResetTab(...) - Reset 은 현재 탭 draft 만 정리한다(§6.6). |
| `canUndoItem` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | canUndoItem(...) - claimed 는 Undo 잠금. draft(로컬 삭제)·pending(DELETE)만 가능. |
| `hasDomMoveHistory` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | hasDomMoveHistory(...) - Reset 대상 탭에 content 측 DOM 이동 히스토리가 남아 있을 수 있는지 판정한다. Undo 로 숨겨진 dom_move draft 도 Redo 대상이므로 포함하고, 탭별 카운트도 함께 본다. |
| `idOf` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | idOf(...) - 서버 id 가 있으면 그것을, 없으면 로컬 changeId 를 항목 식별자로 쓴다. |
| `matches` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | matches(...) - 식별자 일치 + (tabId 지정 시) 같은 탭 항목인지 판정한다. |
| `selectDraftsOfTab` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | selectDraftsOfTab(...) - 유틸리티 함수 |
| `selectImpact` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | selectImpact(...) - `함께 바뀌는 요소: N개` / 상한 초과 시 `N개 이상`. 영향이 1개 이하면 null. |
| `selectMoveEditLocked` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | selectMoveEditLocked(...) - FR-09.2 — 전송 중에는 dom_move Undo·Redo·개별 삭제·Reset 을 잠근다. |
| `selectMoveHistory` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | selectMoveHistory(...) - FR-09.3 — 탭별 이동 히스토리 카운트(기본: 활성 탭, 기록 없으면 0). |
| `selectPseudoState` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | selectPseudoState(...) - 유틸리티 함수 |
| `selectSendBlockReason` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | selectSendBlockReason(...) - 메모 단독(changes·rawCss·styleRequest 모두 없음)·rawCss 거부·instanceCount >= 2 미확인 항목은 전송 불가(E-09·E-08·FR-05). |
| `selectSendable` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | selectSendable(...) - 유틸리티 함수 |
| `selectVisibleItems` | [`packages/extension/lib/edit-store/selectors.ts`](../../packages/extension/lib/edit-store/selectors.ts) | selectVisibleItems(...) - 유틸리티 함수 |
| `draftInputOf` | [`packages/extension/lib/edit-store/types.ts`](../../packages/extension/lib/edit-store/types.ts) | draftInputOf(...) - EditItem → POST /changes 요청 항목. clientChangeId 는 로컬 changeId 를 그대로 싣는다. |
| `parseStack` | [`packages/extension/lib/fiber/debug-stack-parser.ts`](../../packages/extension/lib/fiber/debug-stack-parser.ts) | parseStack(...) - 유틸리티 함수 |
| `pickClientUserFrame` | [`packages/extension/lib/fiber/debug-stack-parser.ts`](../../packages/extension/lib/fiber/debug-stack-parser.ts) | pickClientUserFrame(...) - react-dom·jsx-dev-runtime·node_modules·프레임워크 청크·RSC 서버 프레임을 제외한 첫 클라이언트 사용자 프레임. |
| `pickUserFrame` | [`packages/extension/lib/fiber/debug-stack-parser.ts`](../../packages/extension/lib/fiber/debug-stack-parser.ts) | pickUserFrame(...) - 첫 사용자 프레임 — 클라이언트 사용자 프레임 우선(E-07), 없으면 래퍼 내부가 라이브러리가 아닌 첫 RSC 서버 프레임(FR-03). 서버 프레임의 url 은 원문(`about://React/Server/...`) 그대로 반환한다(데몬 역매핑 입력). |
| `stackTextOf` | [`packages/extension/lib/fiber/debug-stack-parser.ts`](../../packages/extension/lib/fiber/debug-stack-parser.ts) | stackTextOf(...) - Error 객체 또는 스택 문자열에서 스택 텍스트를 얻는다. |
| `stripServerFrameWrapper` | [`packages/extension/lib/fiber/debug-stack-parser.ts`](../../packages/extension/lib/fiber/debug-stack-parser.ts) | stripServerFrameWrapper(...) - RSC 서버 프레임 래퍼를 벗긴 내부 URL(라이브러리 판정용). 래퍼가 없으면 그대로. |
| `findFiber` | [`packages/extension/lib/fiber/find-fiber.ts`](../../packages/extension/lib/fiber/find-fiber.ts) | findFiber(...) - 클릭 요소에서 parentElement 로 상승하며 첫 Fiber 키를 찾는다. 없으면 null(E-01). |
| `firstHostElementOf` | [`packages/extension/lib/fiber/find-host-element.ts`](../../packages/extension/lib/fiber/find-host-element.ts) | firstHostElementOf(...) - composite Fiber 아래 첫 호스트 DOM 요소(컴포넌트 루트). 읽기 전용 DFS. |
| `isElementLike` | [`packages/extension/lib/fiber/find-host-element.ts`](../../packages/extension/lib/fiber/find-host-element.ts) | isElementLike(...) - 유틸리티 함수 |
| `componentNameOf` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | componentNameOf(...) - 컴포넌트(composite) 이름. 호스트 요소(type 이 문자열)는 null. |
| `defaultDevtoolsHook` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | defaultDevtoolsHook(...) - 유틸리티 함수 |
| `locationOfFiber` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | locationOfFiber(...) - 한 Fiber(=JSX 요소 생성 지점)의 소스 위치. |
| `ownerOf` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | ownerOf(...) - 렌더링한 owner. _debugOwner 가 없으면 return 경로의 가장 가까운 composite 로 근사한다. |
| `reactVersionOf` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | reactVersionOf(...) - `__REACT_DEVTOOLS_GLOBAL_HOOK__.renderers` 가 있을 때만 버전을 얻는다. |
| `resolveReactTarget` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | resolveReactTarget(...) - 유틸리티 함수 |
| `isLibraryPath` | [`packages/extension/lib/fiber/user-code-heuristic.ts`](../../packages/extension/lib/fiber/user-code-heuristic.ts) | isLibraryPath(...) - 번들·소스 경로가 서드파티 라이브러리(node_modules·프레임워크 청크) 경로이면 true. 빈 문자열은 false. |
| `collectFingerprint` | [`packages/extension/lib/fingerprint/collect-fingerprint.ts`](../../packages/extension/lib/fingerprint/collect-fingerprint.ts) | collectFingerprint(...) - 유틸리티 함수 |
| `isHashedClassToken` | [`packages/extension/lib/fingerprint/collect-fingerprint.ts`](../../packages/extension/lib/fingerprint/collect-fingerprint.ts) | isHashedClassToken(...) - 빌드·런타임이 생성한 해시 클래스이면 true(소스에 문자 그대로 존재하지 않음). |
| `staticClassTokensOf` | [`packages/extension/lib/fingerprint/collect-fingerprint.ts`](../../packages/extension/lib/fingerprint/collect-fingerprint.ts) | staticClassTokensOf(...) - 유틸리티 함수 |
| `textSnippetOf` | [`packages/extension/lib/fingerprint/collect-fingerprint.ts`](../../packages/extension/lib/fingerprint/collect-fingerprint.ts) | textSnippetOf(...) - 유틸리티 함수 |
| `createForceHoverSession` | [`packages/extension/lib/hover-pin/chrome-debugger.ts`](../../packages/extension/lib/hover-pin/chrome-debugger.ts) | createForceHoverSession(...) - 유틸리티 함수 |
| `decideHoverPinMode` | [`packages/extension/lib/hover-pin/mode.ts`](../../packages/extension/lib/hover-pin/mode.ts) | decideHoverPinMode(...) - 유틸리티 함수 |
| `fallbackBadgeText` | [`packages/extension/lib/hover-pin/mode.ts`](../../packages/extension/lib/hover-pin/mode.ts) | fallbackBadgeText(...) - E-05 — 폴백 사유를 사용자 안내 배지 문구로 변환한다(토큰·URL 등 민감 정보 없음). |
| `fallbackReasonFromDetach` | [`packages/extension/lib/hover-pin/mode.ts`](../../packages/extension/lib/hover-pin/mode.ts) | fallbackReasonFromDetach(...) - chrome.debugger.onDetach reason → 폴백 사유. 사용자 취소도 조용히 폴백한다(E-05). |
| `applyForceHover` | [`packages/extension/lib/hover-pin/stylesheet-clone.ts`](../../packages/extension/lib/hover-pin/stylesheet-clone.ts) | applyForceHover(...) - 대상 요소에 `data-cp-force-hover` 를 부여/제거한다(NFR-04). |
| `clearForceHovers` | [`packages/extension/lib/hover-pin/stylesheet-clone.ts`](../../packages/extension/lib/hover-pin/stylesheet-clone.ts) | clearForceHovers(...) - 이전 토글의 강제 hover 속성을 모두 제거한다(한 번에 한 대상만 고정). |
| `cloneHoverRules` | [`packages/extension/lib/hover-pin/stylesheet-clone.ts`](../../packages/extension/lib/hover-pin/stylesheet-clone.ts) | cloneHoverRules(...) - `:hover` 규칙을 `[data-cp-force-hover="true"]` 로 치환 복제한다. - 자기 프리뷰 `<style>`·Shadow DOM 시트는 제외한다(NFR-04). |
| `newChangeId` | [`packages/extension/lib/ids/uuid.ts`](../../packages/extension/lib/ids/uuid.ts) | newChangeId(...) - 로컬 changeId 생성. 서버 재키잉 전 프리뷰 Map 키로 쓰인다(B-01). clientChangeId 로도 쓰여 UUID v4 를 보장한다. |
| `newId` | [`packages/extension/lib/ids/uuid.ts`](../../packages/extension/lib/ids/uuid.ts) | newId(...) - crypto.randomUUID 우선 id 생성. 미지원 환경은 `${prefix}-${시간36진}-${suffix}` 폴백. `fallbackSuffix` 를 생략하면 8자리 16진 난수를 쓴다. |
| `uuidV4` | [`packages/extension/lib/ids/uuid.ts`](../../packages/extension/lib/ids/uuid.ts) | uuidV4(...) - FR-09.5 — 항상 RFC 4122 UUID v4 형식을 반환한다. crypto.randomUUID → crypto.getRandomValues → Math.random 순으로 폴백한다(비보안 컨텍스트 대응). |
| `isFiniteNumber` | [`packages/extension/lib/is-record.ts`](../../packages/extension/lib/is-record.ts) | isFiniteNumber(...) - 유틸리티 함수 |
| `isInteger` | [`packages/extension/lib/is-record.ts`](../../packages/extension/lib/is-record.ts) | isInteger(...) - 유틸리티 함수 |
| `isNonEmptyString` | [`packages/extension/lib/is-record.ts`](../../packages/extension/lib/is-record.ts) | isNonEmptyString(...) - 유틸리티 함수 |
| `isRecord` | [`packages/extension/lib/is-record.ts`](../../packages/extension/lib/is-record.ts) | isRecord(...) - non-null object 판정(배열 포함). 배열 제외가 필요하면 호출처에서 `Array.isArray`로 거른다. |
| `authoredTokenOf` | [`packages/extension/lib/main-world/css-variables.ts`](../../packages/extension/lib/main-world/css-variables.ts) | authoredTokenOf(...) - authored 선언 원문이 `var(--x)` 참조일 때만 토큰을 부착한다(리터럴 동등성은 힌트 전용). |
| `collectCssVariables` | [`packages/extension/lib/main-world/css-variables.ts`](../../packages/extension/lib/main-world/css-variables.ts) | collectCssVariables(...) - 유틸리티 함수 |
| `matchDesignToken` | [`packages/extension/lib/main-world/css-variables.ts`](../../packages/extension/lib/main-world/css-variables.ts) | matchDesignToken(...) - 선언 값이 기존 토큰(`var(--x)`) 또는 토큰 값과 일치하면 힌트를 만든다. |
| `readStyleDeclarations` | [`packages/extension/lib/main-world/css-variables.ts`](../../packages/extension/lib/main-world/css-variables.ts) | readStyleDeclarations(...) - CSSRuleLike 의 선언 목록. CSSStyleDeclaration 을 우선 사용하고 실패 시 cssText 를 파싱한다. |
| `tokenHintOf` | [`packages/extension/lib/main-world/css-variables.ts`](../../packages/extension/lib/main-world/css-variables.ts) | tokenHintOf(...) - 편집 패널 토큰 사용 힌트(없으면 null). |
| `collectAuthoredDeclarations` | [`packages/extension/lib/main-world/edit-context.ts`](../../packages/extension/lib/main-world/edit-context.ts) | collectAuthoredDeclarations(...) - 대상 요소에 선언된 authored 값(원문). 선언이 없으면 빈 배열 — before 는 호출부에서 null 로 해석한다. |
| `collectEditContext` | [`packages/extension/lib/main-world/edit-context.ts`](../../packages/extension/lib/main-world/edit-context.ts) | collectEditContext(...) - 유틸리티 함수 |
| `detectColorScheme` | [`packages/extension/lib/main-world/edit-context.ts`](../../packages/extension/lib/main-world/edit-context.ts) | detectColorScheme(...) - 4단 판정: html.dark → [data-theme="dark"] → color-scheme → prefers-color-scheme. |
| `rootFontSizeOf` | [`packages/extension/lib/main-world/edit-context.ts`](../../packages/extension/lib/main-world/edit-context.ts) | rootFontSizeOf(...) - E-12 — root font-size(px). strip 단위 파싱 실패·0 이하면 16px 로 폴백한다. |
| `ascendHostRoot` | [`packages/extension/lib/main-world/fiber-tree.ts`](../../packages/extension/lib/main-world/fiber-tree.ts) | ascendHostRoot(...) - Fiber 에서 HostRoot(tag 3)까지 상승. |
| `collectMountedInstances` | [`packages/extension/lib/main-world/fiber-tree.ts`](../../packages/extension/lib/main-world/fiber-tree.ts) | collectMountedInstances(...) - HostRoot 하위 전체를 순회해 (sourceKey, typeKey) 를 함께 가진 컴포넌트 Fiber 를 수집한다. |
| `collectMountedInstancesFromRoots` | [`packages/extension/lib/main-world/fiber-tree.ts`](../../packages/extension/lib/main-world/fiber-tree.ts) | collectMountedInstancesFromRoots(...) - NFR-02 — 여러 React 루트(HostRoot)를 하나의 방문 예산(기본 20000)으로 합산 순회한다. 루트별 상한을 따로 주면 전체 비용이 루트 수만큼 늘어나므로 방문 수를 공유한다. |
| `countInstancesBySourceKey` | [`packages/extension/lib/main-world/fiber-tree.ts`](../../packages/extension/lib/main-world/fiber-tree.ts) | countInstancesBySourceKey(...) - 유틸리티 함수 |
| `hostRootsOf` | [`packages/extension/lib/main-world/fiber-tree.ts`](../../packages/extension/lib/main-world/fiber-tree.ts) | hostRootsOf(...) - 문서 내 활성 React 루트(다중 루트 포함). DOM 스캔은 요소 수 상한으로 제한한다. |
| `instancesOfType` | [`packages/extension/lib/main-world/fiber-tree.ts`](../../packages/extension/lib/main-world/fiber-tree.ts) | instancesOfType(...) - 유틸리티 함수 |
| `nearestComponentOf` | [`packages/extension/lib/main-world/fiber-tree.ts`](../../packages/extension/lib/main-world/fiber-tree.ts) | nearestComponentOf(...) - 클릭 요소에서 가장 가까운 composite 컴포넌트(사용자 코드 스냅 대상). |
| `firstPageElementOf` | [`packages/extension/lib/main-world/install.ts`](../../packages/extension/lib/main-world/install.ts) | firstPageElementOf(...) - hit-test 후보 중 자기 요소를 제외한 첫 페이지 요소. |
| `installMainWorldCollector` | [`packages/extension/lib/main-world/install.ts`](../../packages/extension/lib/main-world/install.ts) | installMainWorldCollector(...) - 유틸리티 함수 |
| `isOwnCollectorElement` | [`packages/extension/lib/main-world/install.ts`](../../packages/extension/lib/main-world/install.ts) | isOwnCollectorElement(...) - Overlay host·프리뷰 style 등 자기 요소인지 판정한다(FR-15 — Overlay 열림 중 자기 적중 방지). |
| `layerElementOf` | [`packages/extension/lib/main-world/layer-target.ts`](../../packages/extension/lib/main-world/layer-target.ts) | layerElementOf(...) - layerIndex 컴포넌트가 렌더링한 첫 호스트 요소. 없으면 null. |
| `ownerAtLayer` | [`packages/extension/lib/main-world/layer-target.ts`](../../packages/extension/lib/main-world/layer-target.ts) | ownerAtLayer(...) - Pick Fiber 에서 owner 체인을 layerIndex 만큼 상승한다(0 = 가장 가까운 owner). |
| `collectPortalBoundaries` | [`packages/extension/lib/main-world/portal.ts`](../../packages/extension/lib/main-world/portal.ts) | collectPortalBoundaries(...) - 유틸리티 함수 |
| `componentTokenOf` | [`packages/extension/lib/main-world/source-key.ts`](../../packages/extension/lib/main-world/source-key.ts) | componentTokenOf(...) - component 토큰: 동일 Fiber type 1개. |
| `hash12` | [`packages/extension/lib/main-world/source-key.ts`](../../packages/extension/lib/main-world/source-key.ts) | hash12(...) - FNV-1a 변형 2회 → 12자 hex. 토큰 충돌 확률을 낮추면서 결정적이다. |
| `mountTokenOf` | [`packages/extension/lib/main-world/source-key.ts`](../../packages/extension/lib/main-world/source-key.ts) | mountTokenOf(...) - instance 토큰: 동일 소스 키의 ordinal 번째 마운트 인스턴스. |
| `sourceKeyOfFiber` | [`packages/extension/lib/main-world/source-key.ts`](../../packages/extension/lib/main-world/source-key.ts) | sourceKeyOfFiber(...) - 한 Fiber 의 원시 소스 키. `_debugSource` → `_debugStack` 순. |
| `typeKeyOf` | [`packages/extension/lib/main-world/source-key.ts`](../../packages/extension/lib/main-world/source-key.ts) | typeKeyOf(...) - component scope 타깃팅용 type 키. 함수/객체 type 이 아니면 null. |
| `clearMountStamps` | [`packages/extension/lib/main-world/stamp.ts`](../../packages/extension/lib/main-world/stamp.ts) | clearMountStamps(...) - 이전 Pick 이 남긴 스탬프 제거(NFR-04 — 해제 시 data-cp-* 제거). |
| `stampTargetKeys` | [`packages/extension/lib/main-world/stamp.ts`](../../packages/extension/lib/main-world/stamp.ts) | stampTargetKeys(...) - instance: 동일 호출부(sourceKey) 마운트 인스턴스 전부에 순번 토큰. component: 동일 Fiber type 인스턴스 전부에 단일 토큰. |
| `collectStyleProps` | [`packages/extension/lib/main-world/style-props.ts`](../../packages/extension/lib/main-world/style-props.ts) | collectStyleProps(...) - 유틸리티 함수 |
| `createFeatureListener` | [`packages/extension/lib/messages/background-router.ts`](../../packages/extension/lib/messages/background-router.ts) | createFeatureListener(...) - chrome.runtime.onMessage 리스너 어댑터. 항상 false 를 반환해 sendResponse 채널을 잡지 않는다 (① 리스너가 응답을 소유하는 메시지를 방해하지 않기 위함). |
| `createFeatureRouter` | [`packages/extension/lib/messages/background-router.ts`](../../packages/extension/lib/messages/background-router.ts) | createFeatureRouter(...) - 유틸리티 함수 |
| `isExtensionPageSender` | [`packages/extension/lib/messages/background-router.ts`](../../packages/extension/lib/messages/background-router.ts) | isExtensionPageSender(...) - INT-20261206-005147 FR-08·E-08 — 확장 페이지 발신 판정. SidePanel 은 sender.tab 이 없고, sender.tab 이 있는 확장 페이지는 sender.url 이 확장 origin 이다. |
| `onDebuggerDetach` | [`packages/extension/lib/messages/background-router.ts`](../../packages/extension/lib/messages/background-router.ts) | onDebuggerDetach(...) - chrome.debugger.onDetach → ② 폴백 정리. |
| `onTabRemoved` | [`packages/extension/lib/messages/background-router.ts`](../../packages/extension/lib/messages/background-router.ts) | onTabRemoved(...) - chrome.tabs.onRemoved → ② 탭 상태 정리. |
| `onTabUpdated` | [`packages/extension/lib/messages/background-router.ts`](../../packages/extension/lib/messages/background-router.ts) | onTabUpdated(...) - chrome.tabs.onUpdated — status 'loading' 또는 url 변경(문서 이동) 시 네비게이션 정리를 트리거한다. |
| `createBridgeChannel` | [`packages/extension/lib/messages/bridge.ts`](../../packages/extension/lib/messages/bridge.ts) | createBridgeChannel(...) - 유틸리티 함수 |
| `postBridgeMessage` | [`packages/extension/lib/messages/bridge.ts`](../../packages/extension/lib/messages/bridge.ts) | postBridgeMessage(...) - nonce 가 확정된 뒤에만 전송한다(확정 전 메시지는 폐기). |
| `createContentRouter` | [`packages/extension/lib/messages/content-router.ts`](../../packages/extension/lib/messages/content-router.ts) | createContentRouter(...) - 유틸리티 함수 |
| `installContentFeatures` | [`packages/extension/lib/messages/install-content.ts`](../../packages/extension/lib/messages/install-content.ts) | installContentFeatures(...) - 유틸리티 함수 |
| `fireAndForget` | [`packages/extension/lib/messages/runtime.ts`](../../packages/extension/lib/messages/runtime.ts) | fireAndForget(...) - 동기 throw(확장 컨텍스트 종료 등)와 비동기 거부를 모두 삼키는 fire-and-forget 호출. |
| `swallow` | [`packages/extension/lib/messages/runtime.ts`](../../packages/extension/lib/messages/runtime.ts) | swallow(...) - fire-and-forget 포워딩용 — 실패해도 다음 메시지 처리에 영향을 주지 않는다. |
| `parseAgentPreviewClear` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseAgentPreviewClear(...) - 유틸리티 함수 |
| `parseAgentPreviewResult` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseAgentPreviewResult(...) - 유틸리티 함수 |
| `parseAgentPreviewSet` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseAgentPreviewSet(...) - 유틸리티 함수 |
| `parseDomMoveClearHistory` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseDomMoveClearHistory(...) - 유틸리티 함수 |
| `parseDomMoveCommitted` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseDomMoveCommitted(...) - 유틸리티 함수 |
| `parseDomMoveHistoryUpdated` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseDomMoveHistoryUpdated(...) - 유틸리티 함수 |
| `parseDomMoveModeSet` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseDomMoveModeSet(...) - 유틸리티 함수 |
| `parseDomMoveModeState` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseDomMoveModeState(...) - 유틸리티 함수 |
| `parseDomMoveRedo` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseDomMoveRedo(...) - 유틸리티 함수 |
| `parseDomMoveResolveRequest` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseDomMoveResolveRequest(...) - 유틸리티 함수 |
| `parseDomMoveResolveResult` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseDomMoveResolveResult(...) - 유틸리티 함수 |
| `parseDomMoveRevertItem` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseDomMoveRevertItem(...) - 유틸리티 함수 |
| `parseDomMoveUndo` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseDomMoveUndo(...) - 유틸리티 함수 |
| `parseEditContextBridgeRequest` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseEditContextBridgeRequest(...) - 유틸리티 함수 |
| `parseEditContextErrorResult` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseEditContextErrorResult(...) - 유틸리티 함수 |
| `parseEditContextRequest` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseEditContextRequest(...) - 유틸리티 함수 |
| `parseEditContextResult` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseEditContextResult(...) - 유틸리티 함수 |
| `parseHighlight2DNode` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseHighlight2DNode(...) - 유틸리티 함수 |
| `parseLayerStackRequest` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseLayerStackRequest(...) - 유틸리티 함수 |
| `parseLayerStackResult` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseLayerStackResult(...) - 유틸리티 함수 |
| `parseOverlayPickMode` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseOverlayPickMode(...) - 유틸리티 함수 |
| `parsePickState` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parsePickState(...) - 유틸리티 함수 |
| `parsePreviewEmulationResult` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parsePreviewEmulationResult(...) - 유틸리티 함수 |
| `parsePreviewRekey` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parsePreviewRekey(...) - 유틸리티 함수 |
| `parsePreviewRemoveItem` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parsePreviewRemoveItem(...) - 유틸리티 함수 |
| `parsePreviewResetTab` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parsePreviewResetTab(...) - 유틸리티 함수 |
| `parsePreviewSet` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parsePreviewSet(...) - 유틸리티 함수 |
| `parsePreviewSetResult` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parsePreviewSetResult(...) - 유틸리티 함수 |
| `parsePreviewToggleItem` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parsePreviewToggleItem(...) - 유틸리티 함수 |
| `parseSetHoverPin` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseSetHoverPin(...) - 유틸리티 함수 |
| `parseSetHoverPinResult` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseSetHoverPinResult(...) - 유틸리티 함수 |
| `parseSetPreviewEmulation` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | parseSetPreviewEmulation(...) - 유틸리티 함수 |
| `createPickController` | [`packages/extension/lib/overlay/controller.ts`](../../packages/extension/lib/overlay/controller.ts) | createPickController(...) - 유틸리티 함수 |
| `createDomMoveController` | [`packages/extension/lib/overlay/dom-move-controller.ts`](../../packages/extension/lib/overlay/dom-move-controller.ts) | createDomMoveController(...) - 유틸리티 함수 |
| `createDomMoveHistory` | [`packages/extension/lib/overlay/dom-move-history.ts`](../../packages/extension/lib/overlay/dom-move-history.ts) | createDomMoveHistory(...) - 유틸리티 함수 |
| `createDropIndicator` | [`packages/extension/lib/overlay/drop-indicator.ts`](../../packages/extension/lib/overlay/drop-indicator.ts) | createDropIndicator(...) - 유틸리티 함수 |
| `createHighlight` | [`packages/extension/lib/overlay/highlight.ts`](../../packages/extension/lib/overlay/highlight.ts) | createHighlight(...) - 유틸리티 함수 |
| `createOverlayHost` | [`packages/extension/lib/overlay/host.ts`](../../packages/extension/lib/overlay/host.ts) | createOverlayHost(...) - 유틸리티 함수 |
| `createLayerMenu` | [`packages/extension/lib/overlay/layer-menu.ts`](../../packages/extension/lib/overlay/layer-menu.ts) | createLayerMenu(...) - 유틸리티 함수 |
| `isOwnOverlayElement` | [`packages/extension/lib/overlay/pick-guard.ts`](../../packages/extension/lib/overlay/pick-guard.ts) | isOwnOverlayElement(...) - 유틸리티 함수 |
| `readPairToken` | [`packages/extension/lib/pairing/read-pair-token.ts`](../../packages/extension/lib/pairing/read-pair-token.ts) | readPairToken(...) - 유틸리티 함수 |
| `isLayerSelection` | [`packages/extension/lib/pick/layer-selection.ts`](../../packages/extension/lib/pick/layer-selection.ts) | isLayerSelection(...) - 유틸리티 함수 |
| `resolveLayerTarget` | [`packages/extension/lib/pick/layer-selection.ts`](../../packages/extension/lib/pick/layer-selection.ts) | resolveLayerTarget(...) - 유틸리티 함수 |
| `isPickRequestPayload` | [`packages/extension/lib/pick/run-pick.ts`](../../packages/extension/lib/pick/run-pick.ts) | isPickRequestPayload(...) - 유틸리티 함수 |
| `isPickResultPayload` | [`packages/extension/lib/pick/run-pick.ts`](../../packages/extension/lib/pick/run-pick.ts) | isPickResultPayload(...) - ISOLATED 수신 측 검증(MAIN world 는 페이지와 같은 신뢰 수준이므로 스키마로 재검증한다). |
| `runPick` | [`packages/extension/lib/pick/run-pick.ts`](../../packages/extension/lib/pick/run-pick.ts) | runPick(...) - 유틸리티 함수 |
| `numberRangeOf` | [`packages/extension/lib/plain-controls/catalog.ts`](../../packages/extension/lib/plain-controls/catalog.ts) | numberRangeOf(...) - 수치 컨트롤의 입력 범위·단위(그림자·토글은 null). |
| `activeGroupOf` | [`packages/extension/lib/plain-controls/derive.ts`](../../packages/extension/lib/plain-controls/derive.ts) | activeGroupOf(...) - 매칭 최다 그룹(동률은 PLAYGROUND_TARGET_GROUPS 순서), 전부 0이면 null. |
| `groupMatchCountsOf` | [`packages/extension/lib/plain-controls/derive.ts`](../../packages/extension/lib/plain-controls/derive.ts) | groupMatchCountsOf(...) - 그룹별로 baseline 에 매칭된 컨트롤 수. |
| `isPlainControlMatched` | [`packages/extension/lib/plain-controls/derive.ts`](../../packages/extension/lib/plain-controls/derive.ts) | isPlainControlMatched(...) - authored 선언이 하나라도 있는 컨트롤만 노출한다(D-02). |
| `matchedGroupsOf` | [`packages/extension/lib/plain-controls/derive.ts`](../../packages/extension/lib/plain-controls/derive.ts) | matchedGroupsOf(...) - 매칭 ≥1 그룹만 고정 순서(card → field → action)로 돌려준다. |
| `plainPropertyOf` | [`packages/extension/lib/plain-controls/derive.ts`](../../packages/extension/lib/plain-controls/derive.ts) | plainPropertyOf(...) - 쓰기 대상 속성 — baseline 에 있는 첫 후보, 없으면 1순위(신규 추가). |
| `plainRawValueOf` | [`packages/extension/lib/plain-controls/derive.ts`](../../packages/extension/lib/plain-controls/derive.ts) | plainRawValueOf(...) - 대상 속성의 원문 값(편집값 우선, 빈 편집값은 미편집으로 본다). |
| `plainValuesOf` | [`packages/extension/lib/plain-controls/derive.ts`](../../packages/extension/lib/plain-controls/derive.ts) | plainValuesOf(...) - 그룹에 노출할 컨트롤의 유효값(미매칭 컨트롤은 제외 — D-02). |
| `borderEditValueOf` | [`packages/extension/lib/plain-controls/draft-patch.ts`](../../packages/extension/lib/plain-controls/draft-patch.ts) | borderEditValueOf(...) - 테두리 표시 값 — 쓰기 대상이 `border-width` longhand 면 유효한 숫자(1px/0)를 쓴다 (`border-width: none` 은 무효 선언이라 프리뷰·데몬에 반영되지 않는다). |
| `fullWidthEditValueOf` | [`packages/extension/lib/plain-controls/draft-patch.ts`](../../packages/extension/lib/plain-controls/draft-patch.ts) | fullWidthEditValueOf(...) - 버튼 전체 폭 값. |
| `patchOfPlainChange` | [`packages/extension/lib/plain-controls/draft-patch.ts`](../../packages/extension/lib/plain-controls/draft-patch.ts) | patchOfPlainChange(...) - 유틸리티 함수 |
| `editPromptGroupsOf` | [`packages/extension/lib/plain-controls/generate-edit-prompt.ts`](../../packages/extension/lib/plain-controls/generate-edit-prompt.ts) | editPromptGroupsOf(...) - 변경된(changedProperties 에 속한) 컨트롤의 유효값을 카드 → 필드 → 버튼·링크 순으로 모은다. 미변경·원복 컨트롤은 제외한다. 같은 CSS 속성은 앞 그룹 1회만 남기고(border-radius·width 중복 해소), 값 도출 불가 라인은 뺀다. |
| `editPromptOf` | [`packages/extension/lib/plain-controls/generate-edit-prompt.ts`](../../packages/extension/lib/plain-controls/generate-edit-prompt.ts) | editPromptOf(...) - baseline(+편집값)에서 바로 프롬프트를 만든다 — 변경 0건·요청 없음이면 빈 문자열. |
| `generateEditPrompt` | [`packages/extension/lib/plain-controls/generate-edit-prompt.ts`](../../packages/extension/lib/plain-controls/generate-edit-prompt.ts) | generateEditPrompt(...) - 유틸리티 함수 |
| `isLabelModeLabel` | [`packages/extension/lib/playground/catalog.ts`](../../packages/extension/lib/playground/catalog.ts) | isLabelModeLabel(...) - 유틸리티 함수 |
| `isLinkLayoutLabel` | [`packages/extension/lib/playground/catalog.ts`](../../packages/extension/lib/playground/catalog.ts) | isLinkLayoutLabel(...) - 유틸리티 함수 |
| `isShadowLabel` | [`packages/extension/lib/playground/catalog.ts`](../../packages/extension/lib/playground/catalog.ts) | isShadowLabel(...) - 유틸리티 함수 |
| `labelModeOfLabel` | [`packages/extension/lib/playground/catalog.ts`](../../packages/extension/lib/playground/catalog.ts) | labelModeOfLabel(...) - 유틸리티 함수 |
| `linkLayoutOfLabel` | [`packages/extension/lib/playground/catalog.ts`](../../packages/extension/lib/playground/catalog.ts) | linkLayoutOfLabel(...) - 유틸리티 함수 |
| `shadowLevelOf` | [`packages/extension/lib/playground/catalog.ts`](../../packages/extension/lib/playground/catalog.ts) | shadowLevelOf(...) - computed box-shadow 문자열을 그림자 단계로 역산한다(값 순서·색상 표기 차이 허용). 알려진 단계와 일치하지 않으면 null(호출부에서 기본값 폴백 + "기본값" 표시). |
| `shadowLevelOfLabel` | [`packages/extension/lib/playground/catalog.ts`](../../packages/extension/lib/playground/catalog.ts) | shadowLevelOfLabel(...) - 유틸리티 함수 |
| `sanitizeSegment` | [`packages/extension/lib/playground/generate-prompt.ts`](../../packages/extension/lib/playground/generate-prompt.ts) | sanitizeSegment(...) - FR-9 — 제어문자·개행을 공백으로 치환하고 공백을 접은 뒤 120자로 말줄임한다. |
| `hexToHue` | [`packages/extension/lib/playground/hue-to-hex.ts`](../../packages/extension/lib/playground/hue-to-hex.ts) | hexToHue(...) - '#rgb'/'#rrggbb' → hue(0~360, 소수 반올림). 형식이 아니면 null. |
| `hueToHex` | [`packages/extension/lib/playground/hue-to-hex.ts`](../../packages/extension/lib/playground/hue-to-hex.ts) | hueToHex(...) - HSL(hue, saturation%, lightness%) → '#rrggbb'(소문자). |
| `normalizeHue` | [`packages/extension/lib/playground/hue-to-hex.ts`](../../packages/extension/lib/playground/hue-to-hex.ts) | normalizeHue(...) - hue 를 0~360 미만으로 정규화한다(360 → 0, 음수 → +360 순환, NaN → 0). |
| `createPreviewController` | [`packages/extension/lib/preview/controller.ts`](../../packages/extension/lib/preview/controller.ts) | createPreviewController(...) - 유틸리티 함수 |
| `createPreviewEngine` | [`packages/extension/lib/preview/engine.ts`](../../packages/extension/lib/preview/engine.ts) | createPreviewEngine(...) - 유틸리티 함수 |
| `buildAgentPreviewRule` | [`packages/extension/lib/preview/rule.ts`](../../packages/extension/lib/preview/rule.ts) | buildAgentPreviewRule(...) - FR-08 — 에이전트 프리뷰 규칙 직렬화. `@csspicker/shared`의 `validateSafePreviewDeclaration`·`validateSafePreviewCss`로 이중 검증하며, |
| `buildPreviewRule` | [`packages/extension/lib/preview/rule.ts`](../../packages/extension/lib/preview/rule.ts) | buildPreviewRule(...) - `changes` 선언 + rawCss 파싱 선언만 직렬화한다. at-rule·선언이 아닌 토큰은 parseRawDeclarations 단계에서 제외된다. |
| `rekeyPreviewRule` | [`packages/extension/lib/preview/rule.ts`](../../packages/extension/lib/preview/rule.ts) | rekeyPreviewRule(...) - PREVIEW_REKEY — 규칙 문자열의 `[data-cp-preview~="<from>"]` 셀렉터를 `toId` 로 치환한다. hover 병기(`[data-cp-force-hover="true"]`)는 같은 베이스 셀렉터를 공유하므로 함께 치환된다. |
| `withImportant` | [`packages/extension/lib/preview/rule.ts`](../../packages/extension/lib/preview/rule.ts) | withImportant(...) - 값 끝의 `!important` 를 정확히 1회만 남긴다. |
| `clearAgentPreviewMarks` | [`packages/extension/lib/preview/targets.ts`](../../packages/extension/lib/preview/targets.ts) | clearAgentPreviewMarks(...) - FR-03 — 지정 prefix(기본 `__agent-preview__:`)의 에이전트 마크만 제거하고 사용자 마크는 보존한다. |
| `clearAllPreviewMarks` | [`packages/extension/lib/preview/targets.ts`](../../packages/extension/lib/preview/targets.ts) | clearAllPreviewMarks(...) - 유틸리티 함수 |
| `clearPreviewMarks` | [`packages/extension/lib/preview/targets.ts`](../../packages/extension/lib/preview/targets.ts) | clearPreviewMarks(...) - 유틸리티 함수 |
| `clearUserPreviewMarks` | [`packages/extension/lib/preview/targets.ts`](../../packages/extension/lib/preview/targets.ts) | clearUserPreviewMarks(...) - FR-03 — 사용자 draft 마크만 제거하고 에이전트 프리뷰 마크(`__agent-preview__:`)는 보존한다. |
| `hasPreviewMark` | [`packages/extension/lib/preview/targets.ts`](../../packages/extension/lib/preview/targets.ts) | hasPreviewMark(...) - 유틸리티 함수 |
| `markPreviewElements` | [`packages/extension/lib/preview/targets.ts`](../../packages/extension/lib/preview/targets.ts) | markPreviewElements(...) - 대상 요소에 `data-cp-preview~="changeId"` 토큰을 부여하고 부여된 요소 수를 반환한다. |
| `rekeyPreviewMarks` | [`packages/extension/lib/preview/targets.ts`](../../packages/extension/lib/preview/targets.ts) | rekeyPreviewMarks(...) - PREVIEW_REKEY — DOM 토큰을 fromId → toId 로 교체한다(중복 토큰 제거). |
| `resolveSafeSelectorElements` | [`packages/extension/lib/preview/targets.ts`](../../packages/extension/lib/preview/targets.ts) | resolveSafeSelectorElements(...) - FR-02·E-02 — 에이전트 프리뷰용 cssSelector 안전 해석. 루트·위험 태그 단독 셀렉터(`html`/`body`/`head`/`script`/`style`/`*`)를 차단하고, |
| `resolveTargetElements` | [`packages/extension/lib/preview/targets.ts`](../../packages/extension/lib/preview/targets.ts) | resolveTargetElements(...) - instance: mountTokens 중 i- 토큰을 공유하는 요소 전부(호출부 전체). component: c- 토큰을 공유하는 요소 전부(동일 Fiber type). |
| `buildSlotSelector` | [`packages/extension/lib/selector/slot-selector.ts`](../../packages/extension/lib/selector/slot-selector.ts) | buildSlotSelector(...) - hostEl 을 가리키는 셀렉터. root 가 주어지고 hostEl 의 조상(또는 자신)이면 `:scope` 기준 상대 셀렉터, 아니면 body/html 직전까지 최대 6단계 경로. |
| `collectCssLayers` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | collectCssLayers(...) - 유틸리티 함수 |
| `detectStyleContext` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | detectStyleContext(...) - 유틸리티 함수 |
| `isOwnInjectedSheet` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | isOwnInjectedSheet(...) - 자기 주입 프리뷰 스타일·Shadow DOM(Overlay) 내부 시트는 제외한다. |
| `sheetsOf` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | sheetsOf(...) - 주입된 시트 목록이 있으면 그것을, 없으면 document.styleSheets 를 배열로 반환한다(접근 실패 시 빈 배열). |
| `createEditItem` | [`packages/extension/lib/testing/edit-item.ts`](../../packages/extension/lib/testing/edit-item.ts) | createEditItem(...) - 유틸리티 함수 |
| `createPendingChange` | [`packages/extension/lib/testing/edit-item.ts`](../../packages/extension/lib/testing/edit-item.ts) | createPendingChange(...) - 유틸리티 함수 |
| `createLayerChainScenario` | [`packages/extension/lib/testing/layer-chain-scenario.ts`](../../packages/extension/lib/testing/layer-chain-scenario.ts) | createLayerChainScenario(...) - 유틸리티 함수 |
| `createMemoryStorage` | [`packages/extension/lib/testing/memory-storage.ts`](../../packages/extension/lib/testing/memory-storage.ts) | createMemoryStorage(...) - 테스트 전용 chrome.storage.session 대역. entrypoints 에서 import 금지. |
| `installManualRaf` | [`packages/extension/lib/testing/raf.ts`](../../packages/extension/lib/testing/raf.ts) | installManualRaf(...) - 유틸리티 함수 |
| `cleanupDom` | [`packages/extension/lib/testing/render.tsx`](../../packages/extension/lib/testing/render.tsx) | cleanupDom(...) - 공통 정리: 컴포넌트 트리 해제 후 body 비우기. |
| `render` | [`packages/extension/lib/testing/render.tsx`](../../packages/extension/lib/testing/render.tsx) | render(...) - 유틸리티 함수 |
| `attachFiber` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | attachFiber(...) - 유틸리티 함수 |
| `createComponentFiber` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createComponentFiber(...) - 유틸리티 함수 |
| `createHostFiber` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createHostFiber(...) - 유틸리티 함수 |
| `createLibraryOwnerScenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createLibraryOwnerScenario(...) - node_modules 라이브러리(MUI 유사) 내부 요소 → 사용자 컴포넌트(Toolbar)로 스냅. |
| `createNonReactScenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createNonReactScenario(...) - Fiber 키가 없는 DOM(Non-React, E-01). |
| `createReact16Scenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createReact16Scenario(...) - React 16.x: `__reactInternalInstance$` + _debugSource. |
| `createReact18Scenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createReact18Scenario(...) - React 17~18: `__reactFiber$` + _debugSource. 클릭 요소(span)에는 키가 없어 상위로 상승한다. |
| `createReact19DebugInfoScenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createReact19DebugInfoScenario(...) - React 19 RSC: _debugSource·_debugStack 없이 _debugInfo(ReactComponentInfo.debugStack)만 존재. |
| `createReact19ServerDebugInfoScenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createReact19ServerDebugInfoScenario(...) - React 19 RSC: _debugInfo 에 `about://React/Server/` 서버 프레임만 존재. |
| `createReact19StackScenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | createReact19StackScenario(...) - React 19+: `__reactFiber$` + _debugStack(Vite). |
| `linkOwners` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | linkOwners(...) - owners: 가까운 owner → 먼 owner 순. host._debugOwner = owners[0], owners[i]._debugOwner = owners[i+1]. withDebugOwner=false 면 return 링크만 설정(owner 근사 경로 검증용). |
| `reactDevStack` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | reactDevStack(...) - React 19 dev 스택(V8): jsxDEV 라이브러리 프레임 → 사용자 컴포넌트 프레임. |
| `createMountTree` | [`packages/extension/lib/testing/synthetic-mount-tree.ts`](../../packages/extension/lib/testing/synthetic-mount-tree.ts) | createMountTree(...) - 유틸리티 함수 |
| `detachMountTree` | [`packages/extension/lib/testing/synthetic-mount-tree.ts`](../../packages/extension/lib/testing/synthetic-mount-tree.ts) | detachMountTree(...) - Fiber 키를 모두 제거해 비-React 상태로 되돌린다(테스트 정리용). |
| `createPortalTree` | [`packages/extension/lib/testing/synthetic-portal.ts`](../../packages/extension/lib/testing/synthetic-portal.ts) | createPortalTree(...) - 유틸리티 함수 |
| `crossOriginSheet` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | crossOriginSheet(...) - 교차 출처 시트: cssRules 접근 시 SecurityError. |
| `layerBlock` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | layerBlock(...) - 유틸리티 함수 |
| `layerStatement` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | layerStatement(...) - 유틸리티 함수 |
| `mediaRule` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | mediaRule(...) - 유틸리티 함수 |
| `ownerNode` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | ownerNode(...) - 유틸리티 함수 |
| `previewSheet` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | previewSheet(...) - 자기 주입 프리뷰 스타일(<style id="__csspicker_preview__">) — 감지에서 제외되어야 한다. |
| `shadowOverlaySheet` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | shadowOverlaySheet(...) - Shadow DOM Overlay 내부 시트 — 제외 대상. |
| `sheet` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | sheet(...) - 유틸리티 함수 |
| `styleRule` | [`packages/extension/lib/testing/synthetic-style-sheets.ts`](../../packages/extension/lib/testing/synthetic-style-sheets.ts) | styleRule(...) - 유틸리티 함수 |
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
| `AdvancedOptionsProps` | [`packages/extension/components/AdvancedOptions.tsx`](../../packages/extension/components/AdvancedOptions.tsx) | type AdvancedOptionsProps - 타입 별칭 정의 |
| `AgentPreviewPanelProps` | [`packages/extension/components/AgentPreviewPanel.tsx`](../../packages/extension/components/AgentPreviewPanel.tsx) | type AgentPreviewPanelProps - 타입 별칭 정의 |
| `AgentRunStatusProps` | [`packages/extension/components/AgentRunStatus.tsx`](../../packages/extension/components/AgentRunStatus.tsx) | type AgentRunStatusProps - 타입 별칭 정의 |
| `BatchQueueProps` | [`packages/extension/components/BatchQueue.tsx`](../../packages/extension/components/BatchQueue.tsx) | type BatchQueueProps - 타입 별칭 정의 |
| `BreadcrumbProps` | [`packages/extension/components/Breadcrumb.tsx`](../../packages/extension/components/Breadcrumb.tsx) | type BreadcrumbProps - 타입 별칭 정의 |
| `ConnectionStatusProps` | [`packages/extension/components/ConnectionStatus.tsx`](../../packages/extension/components/ConnectionStatus.tsx) | type ConnectionStatusProps - 타입 별칭 정의 |
| `DeclarationRowProps` | [`packages/extension/components/DeclarationRow.tsx`](../../packages/extension/components/DeclarationRow.tsx) | type DeclarationRowProps - 타입 별칭 정의 |
| `EditPanelProps` | [`packages/extension/components/EditPanel.tsx`](../../packages/extension/components/EditPanel.tsx) | type EditPanelProps - 타입 별칭 정의 |
| `EditPromptPreviewProps` | [`packages/extension/components/EditPromptPreview.tsx`](../../packages/extension/components/EditPromptPreview.tsx) | type EditPromptPreviewProps - 타입 별칭 정의 |
| `HoverPinToggleProps` | [`packages/extension/components/HoverPinToggle.tsx`](../../packages/extension/components/HoverPinToggle.tsx) | type HoverPinToggleProps - 타입 별칭 정의 |
| `InstanceImpactBadgeProps` | [`packages/extension/components/InstanceImpactBadge.tsx`](../../packages/extension/components/InstanceImpactBadge.tsx) | type InstanceImpactBadgeProps - 타입 별칭 정의 |
| `KeywordSegmentProps` | [`packages/extension/components/KeywordSegment.tsx`](../../packages/extension/components/KeywordSegment.tsx) | type KeywordSegmentProps - 타입 별칭 정의 |
| `NoteInputProps` | [`packages/extension/components/NoteInput.tsx`](../../packages/extension/components/NoteInput.tsx) | type NoteInputProps - 타입 별칭 정의 |
| `PairingBannerProps` | [`packages/extension/components/PairingBanner.tsx`](../../packages/extension/components/PairingBanner.tsx) | type PairingBannerProps - 타입 별칭 정의 |
| `PickToolbarProps` | [`packages/extension/components/PickToolbar.tsx`](../../packages/extension/components/PickToolbar.tsx) | type PickToolbarProps - 타입 별칭 정의 |
| `PlainControlsSectionProps` | [`packages/extension/components/PlainControlsSection.tsx`](../../packages/extension/components/PlainControlsSection.tsx) | type PlainControlsSectionProps - 타입 별칭 정의 |
| `PlaygroundNumberFieldProps` | [`packages/extension/components/PlaygroundNumberField.tsx`](../../packages/extension/components/PlaygroundNumberField.tsx) | type PlaygroundNumberFieldProps - 타입 별칭 정의 |
| `PreviewEmulationToggleProps` | [`packages/extension/components/PreviewEmulationToggle.tsx`](../../packages/extension/components/PreviewEmulationToggle.tsx) | type PreviewEmulationToggleProps - 타입 별칭 정의 |
| `QueueItemRowProps` | [`packages/extension/components/QueueItemRow.tsx`](../../packages/extension/components/QueueItemRow.tsx) | type QueueItemRowProps - 타입 별칭 정의 |
| `RangeInputProps` | [`packages/extension/components/RangeInput.tsx`](../../packages/extension/components/RangeInput.tsx) | type RangeInputProps - 타입 별칭 정의 |
| `RawCssInputProps` | [`packages/extension/components/RawCssInput.tsx`](../../packages/extension/components/RawCssInput.tsx) | type RawCssInputProps - 타입 별칭 정의 |
| `ScopeSelectorProps` | [`packages/extension/components/ScopeSelector.tsx`](../../packages/extension/components/ScopeSelector.tsx) | type ScopeSelectorProps - 타입 별칭 정의 |
| `StatusBadgeProps` | [`packages/extension/components/StatusBadge.tsx`](../../packages/extension/components/StatusBadge.tsx) | type StatusBadgeProps - 타입 별칭 정의 |
| `StyleRequestInputProps` | [`packages/extension/components/StyleRequestInput.tsx`](../../packages/extension/components/StyleRequestInput.tsx) | type StyleRequestInputProps - 타입 별칭 정의 |
| `UnitSelectProps` | [`packages/extension/components/UnitSelect.tsx`](../../packages/extension/components/UnitSelect.tsx) | type UnitSelectProps - 타입 별칭 정의 |
| `ValueSliderProps` | [`packages/extension/components/ValueSlider.tsx`](../../packages/extension/components/ValueSlider.tsx) | type ValueSliderProps - 타입 별칭 정의 |
| `BadgeProps` | [`packages/extension/components/ui/Badge.tsx`](../../packages/extension/components/ui/Badge.tsx) | type BadgeProps - 타입 별칭 정의 |
| `BadgeSize` | [`packages/extension/components/ui/Badge.tsx`](../../packages/extension/components/ui/Badge.tsx) | type BadgeSize - 타입 별칭 정의 |
| `BadgeTone` | [`packages/extension/components/ui/Badge.tsx`](../../packages/extension/components/ui/Badge.tsx) | type BadgeTone - 타입 별칭 정의 |
| `BannerDensity` | [`packages/extension/components/ui/Banner.tsx`](../../packages/extension/components/ui/Banner.tsx) | type BannerDensity - 타입 별칭 정의 |
| `BannerElement` | [`packages/extension/components/ui/Banner.tsx`](../../packages/extension/components/ui/Banner.tsx) | type BannerElement - 타입 별칭 정의 |
| `BannerProps` | [`packages/extension/components/ui/Banner.tsx`](../../packages/extension/components/ui/Banner.tsx) | type BannerProps - 타입 별칭 정의 |
| `BannerTone` | [`packages/extension/components/ui/Banner.tsx`](../../packages/extension/components/ui/Banner.tsx) | type BannerTone - 타입 별칭 정의 |
| `ButtonProps` | [`packages/extension/components/ui/Button.tsx`](../../packages/extension/components/ui/Button.tsx) | type ButtonProps - 타입 별칭 정의 |
| `ButtonSize` | [`packages/extension/components/ui/Button.tsx`](../../packages/extension/components/ui/Button.tsx) | type ButtonSize - 타입 별칭 정의 |
| `ButtonVariant` | [`packages/extension/components/ui/Button.tsx`](../../packages/extension/components/ui/Button.tsx) | type ButtonVariant - 타입 별칭 정의 |
| `InputProps` | [`packages/extension/components/ui/Input.tsx`](../../packages/extension/components/ui/Input.tsx) | type InputProps - 타입 별칭 정의 |
| `InputSize` | [`packages/extension/components/ui/Input.tsx`](../../packages/extension/components/ui/Input.tsx) | type InputSize - 타입 별칭 정의 |
| `PanelElement` | [`packages/extension/components/ui/Panel.tsx`](../../packages/extension/components/ui/Panel.tsx) | type PanelElement - 타입 별칭 정의 |
| `PanelPadding` | [`packages/extension/components/ui/Panel.tsx`](../../packages/extension/components/ui/Panel.tsx) | type PanelPadding - 타입 별칭 정의 |
| `PanelProps` | [`packages/extension/components/ui/Panel.tsx`](../../packages/extension/components/ui/Panel.tsx) | type PanelProps - 타입 별칭 정의 |
| `PanelTone` | [`packages/extension/components/ui/Panel.tsx`](../../packages/extension/components/ui/Panel.tsx) | type PanelTone - 타입 별칭 정의 |
| `SelectProps` | [`packages/extension/components/ui/Select.tsx`](../../packages/extension/components/ui/Select.tsx) | type SelectProps - 타입 별칭 정의 |
| `SelectSize` | [`packages/extension/components/ui/Select.tsx`](../../packages/extension/components/ui/Select.tsx) | type SelectSize - 타입 별칭 정의 |
| `TextareaProps` | [`packages/extension/components/ui/Textarea.tsx`](../../packages/extension/components/ui/Textarea.tsx) | type TextareaProps - 타입 별칭 정의 |
| `TextareaSize` | [`packages/extension/components/ui/Textarea.tsx`](../../packages/extension/components/ui/Textarea.tsx) | type TextareaSize - 타입 별칭 정의 |
| `ToggleButtonProps` | [`packages/extension/components/ui/ToggleButton.tsx`](../../packages/extension/components/ui/ToggleButton.tsx) | type ToggleButtonProps - 타입 별칭 정의 |
| `ToggleTone` | [`packages/extension/components/ui/ToggleButton.tsx`](../../packages/extension/components/ui/ToggleButton.tsx) | type ToggleTone - 타입 별칭 정의 |
| `ClassValue` | [`packages/extension/components/ui/cn.ts`](../../packages/extension/components/ui/cn.ts) | type ClassValue - 타입 별칭 정의 |
| `UseClipboardCopyOptions` | [`packages/extension/components/use-clipboard-copy.ts`](../../packages/extension/components/use-clipboard-copy.ts) | type UseClipboardCopyOptions - 타입 별칭 정의 |
| `AgentPreviewsController` | [`packages/extension/lib/agent-preview/use-agent-previews.ts`](../../packages/extension/lib/agent-preview/use-agent-previews.ts) | type AgentPreviewsController - 타입 별칭 정의 |
| `PreviewDaemonClient` | [`packages/extension/lib/agent-preview/use-agent-previews.ts`](../../packages/extension/lib/agent-preview/use-agent-previews.ts) | type PreviewDaemonClient - 타입 별칭 정의 |
| `ReviseNotice` | [`packages/extension/lib/agent-preview/use-agent-previews.ts`](../../packages/extension/lib/agent-preview/use-agent-previews.ts) | type ReviseNotice - 타입 별칭 정의 |
| `UseAgentPreviewsOptions` | [`packages/extension/lib/agent-preview/use-agent-previews.ts`](../../packages/extension/lib/agent-preview/use-agent-previews.ts) | type UseAgentPreviewsOptions - 타입 별칭 정의 |
| `AgentRunAction` | [`packages/extension/lib/agent-run/agent-run-state.ts`](../../packages/extension/lib/agent-run/agent-run-state.ts) | type AgentRunAction - 타입 별칭 정의 |
| `AgentRunMode` | [`packages/extension/lib/agent-run/agent-run-state.ts`](../../packages/extension/lib/agent-run/agent-run-state.ts) | type AgentRunMode - 타입 별칭 정의 |
| `AgentRunState` | [`packages/extension/lib/agent-run/agent-run-state.ts`](../../packages/extension/lib/agent-run/agent-run-state.ts) | type AgentRunState - 타입 별칭 정의 |
| `AgentRunController` | [`packages/extension/lib/agent-run/use-agent-run.ts`](../../packages/extension/lib/agent-run/use-agent-run.ts) | type AgentRunController - 타입 별칭 정의 |
| `AgentRunDaemonClient` | [`packages/extension/lib/agent-run/use-agent-run.ts`](../../packages/extension/lib/agent-run/use-agent-run.ts) | type AgentRunDaemonClient - 타입 별칭 정의 |
| `StartRunResult` | [`packages/extension/lib/agent-run/use-agent-run.ts`](../../packages/extension/lib/agent-run/use-agent-run.ts) | type StartRunResult - 타입 별칭 정의 |
| `UseAgentRunOptions` | [`packages/extension/lib/agent-run/use-agent-run.ts`](../../packages/extension/lib/agent-run/use-agent-run.ts) | type UseAgentRunOptions - 타입 별칭 정의 |
| `BackgroundFeatureRouterDeps` | [`packages/extension/lib/background/feature-router.ts`](../../packages/extension/lib/background/feature-router.ts) | type BackgroundFeatureRouterDeps - 타입 별칭 정의 |
| `BackgroundDeps` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | type BackgroundDeps - 타입 별칭 정의 |
| `MessageSenderLike` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | type MessageSenderLike - 타입 별칭 정의 |
| `TabSessionRegistry` | [`packages/extension/lib/background/message-router.ts`](../../packages/extension/lib/background/message-router.ts) | type TabSessionRegistry - 타입 별칭 정의 |
| `LegacyLocalStorage` | [`packages/extension/lib/background/pairing-storage-init.ts`](../../packages/extension/lib/background/pairing-storage-init.ts) | type LegacyLocalStorage - 타입 별칭 정의 |
| `SessionAccessLevelStorage` | [`packages/extension/lib/background/pairing-storage-init.ts`](../../packages/extension/lib/background/pairing-storage-init.ts) | type SessionAccessLevelStorage - 타입 별칭 정의 |
| `BridgeMessageEventLike` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | type BridgeMessageEventLike - 타입 별칭 정의 |
| `BridgeWindow` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | type BridgeWindow - 타입 별칭 정의 |
| `RandomSource` | [`packages/extension/lib/bridge/envelope.ts`](../../packages/extension/lib/bridge/envelope.ts) | type RandomSource - 타입 별칭 정의 |
| `IsolatedBridge` | [`packages/extension/lib/bridge/isolated-bridge.ts`](../../packages/extension/lib/bridge/isolated-bridge.ts) | type IsolatedBridge - 타입 별칭 정의 |
| `IsolatedBridgeOptions` | [`packages/extension/lib/bridge/isolated-bridge.ts`](../../packages/extension/lib/bridge/isolated-bridge.ts) | type IsolatedBridgeOptions - 타입 별칭 정의 |
| `IsolatedWindow` | [`packages/extension/lib/bridge/isolated-bridge.ts`](../../packages/extension/lib/bridge/isolated-bridge.ts) | type IsolatedWindow - 타입 별칭 정의 |
| `MainWorldBridge` | [`packages/extension/lib/bridge/main-world-bridge.ts`](../../packages/extension/lib/bridge/main-world-bridge.ts) | type MainWorldBridge - 타입 별칭 정의 |
| `MainWorldBridgeHandlers` | [`packages/extension/lib/bridge/main-world-bridge.ts`](../../packages/extension/lib/bridge/main-world-bridge.ts) | type MainWorldBridgeHandlers - 타입 별칭 정의 |
| `MainWorldWindow` | [`packages/extension/lib/bridge/main-world-bridge.ts`](../../packages/extension/lib/bridge/main-world-bridge.ts) | type MainWorldWindow - 타입 별칭 정의 |
| `ChromeDebuggerApi` | [`packages/extension/lib/chrome/api.ts`](../../packages/extension/lib/chrome/api.ts) | type ChromeDebuggerApi - 타입 별칭 정의 |
| `ChromeLike` | [`packages/extension/lib/chrome/api.ts`](../../packages/extension/lib/chrome/api.ts) | type ChromeLike - 타입 별칭 정의 |
| `ChromeRuntimeApi` | [`packages/extension/lib/chrome/api.ts`](../../packages/extension/lib/chrome/api.ts) | type ChromeRuntimeApi - 타입 별칭 정의 |
| `ChromeSidePanelApi` | [`packages/extension/lib/chrome/api.ts`](../../packages/extension/lib/chrome/api.ts) | type ChromeSidePanelApi - 타입 별칭 정의 |
| `ChromeTabInfo` | [`packages/extension/lib/chrome/api.ts`](../../packages/extension/lib/chrome/api.ts) | type ChromeTabInfo - 타입 별칭 정의 |
| `ChromeTabsApi` | [`packages/extension/lib/chrome/api.ts`](../../packages/extension/lib/chrome/api.ts) | type ChromeTabsApi - 타입 별칭 정의 |
| `Debuggee` | [`packages/extension/lib/chrome/api.ts`](../../packages/extension/lib/chrome/api.ts) | type Debuggee - 타입 별칭 정의 |
| `PairingAutoStatus` | [`packages/extension/lib/chrome/pairing-auto.ts`](../../packages/extension/lib/chrome/pairing-auto.ts) | type PairingAutoStatus - 타입 별칭 정의 |
| `PairingAutoWatch` | [`packages/extension/lib/chrome/pairing-auto.ts`](../../packages/extension/lib/chrome/pairing-auto.ts) | type PairingAutoWatch - 타입 별칭 정의 |
| `PairingAutoWatchOptions` | [`packages/extension/lib/chrome/pairing-auto.ts`](../../packages/extension/lib/chrome/pairing-auto.ts) | type PairingAutoWatchOptions - 타입 별칭 정의 |
| `DaemonConnection` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type DaemonConnection - 타입 별칭 정의 |
| `DaemonConnectionOptions` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type DaemonConnectionOptions - 타입 별칭 정의 |
| `DaemonConnectionState` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type DaemonConnectionState - 타입 별칭 정의 |
| `PairingState` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type PairingState - 타입 별칭 정의 |
| `TimersLike` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type TimersLike - 타입 별칭 정의 |
| `WsConnectionState` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type WsConnectionState - 타입 별칭 정의 |
| `WsFactory` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type WsFactory - 타입 별칭 정의 |
| `WsLike` | [`packages/extension/lib/daemon-client/connection.ts`](../../packages/extension/lib/daemon-client/connection.ts) | type WsLike - 핸들러 인자는 never: 브라우저 WebSocket(Event/MessageEvent/CloseEvent)과 테스트 더블을 모두 수용한다. |
| `DaemonFetchDeps` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | type DaemonFetchDeps - 타입 별칭 정의 |
| `DaemonFetchResult` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | type DaemonFetchResult - 타입 별칭 정의 |
| `DaemonRequestInit` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | type DaemonRequestInit - 타입 별칭 정의 |
| `FetchLike` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | type FetchLike - 타입 별칭 정의 |
| `SchemaLike` | [`packages/extension/lib/daemon-client/daemon-fetch.ts`](../../packages/extension/lib/daemon-client/daemon-fetch.ts) | type SchemaLike - 타입 별칭 정의 |
| `Pairing` | [`packages/extension/lib/daemon-client/pairing-store.ts`](../../packages/extension/lib/daemon-client/pairing-store.ts) | type Pairing - 타입 별칭 정의 |
| `StorageLike` | [`packages/extension/lib/daemon-client/pairing-store.ts`](../../packages/extension/lib/daemon-client/pairing-store.ts) | type StorageLike - 타입 별칭 정의 |
| `ProbeOptions` | [`packages/extension/lib/daemon-client/probe.ts`](../../packages/extension/lib/daemon-client/probe.ts) | type ProbeOptions - 타입 별칭 정의 |
| `ProbeResult` | [`packages/extension/lib/daemon-client/probe.ts`](../../packages/extension/lib/daemon-client/probe.ts) | type ProbeResult - 타입 별칭 정의 |
| `SyncResolved` | [`packages/extension/lib/daemon-client/resync.ts`](../../packages/extension/lib/daemon-client/resync.ts) | type SyncResolved - 타입 별칭 정의 |
| `DebuggerAttachmentManager` | [`packages/extension/lib/debugger/attachment-manager.ts`](../../packages/extension/lib/debugger/attachment-manager.ts) | type DebuggerAttachmentManager - 타입 별칭 정의 |
| `DebuggerAttachmentManagerOptions` | [`packages/extension/lib/debugger/attachment-manager.ts`](../../packages/extension/lib/debugger/attachment-manager.ts) | type DebuggerAttachmentManagerOptions - 타입 별칭 정의 |
| `DebuggerAttachmentResult` | [`packages/extension/lib/debugger/attachment-manager.ts`](../../packages/extension/lib/debugger/attachment-manager.ts) | type DebuggerAttachmentResult - 타입 별칭 정의 |
| `DebuggerClient` | [`packages/extension/lib/debugger/attachment-manager.ts`](../../packages/extension/lib/debugger/attachment-manager.ts) | type DebuggerClient - 타입 별칭 정의 |
| `DebuggerDetachListener` | [`packages/extension/lib/debugger/attachment-manager.ts`](../../packages/extension/lib/debugger/attachment-manager.ts) | type DebuggerDetachListener - 타입 별칭 정의 |
| `DebuggerAttachFailureReason` | [`packages/extension/lib/debugger/chrome-api.ts`](../../packages/extension/lib/debugger/chrome-api.ts) | type DebuggerAttachFailureReason - 타입 별칭 정의 |
| `DebuggerLike` | [`packages/extension/lib/debugger/chrome-api.ts`](../../packages/extension/lib/debugger/chrome-api.ts) | type DebuggerLike - 타입 별칭 정의 |
| `DebuggerOnDetach` | [`packages/extension/lib/debugger/chrome-api.ts`](../../packages/extension/lib/debugger/chrome-api.ts) | type DebuggerOnDetach - 타입 별칭 정의 |
| `DebuggerTarget` | [`packages/extension/lib/debugger/chrome-api.ts`](../../packages/extension/lib/debugger/chrome-api.ts) | type DebuggerTarget - 타입 별칭 정의 |
| `PreviewEmulationDeps` | [`packages/extension/lib/debugger/preview-emulation.ts`](../../packages/extension/lib/debugger/preview-emulation.ts) | type PreviewEmulationDeps - 타입 별칭 정의 |
| `PreviewEmulationService` | [`packages/extension/lib/debugger/preview-emulation.ts`](../../packages/extension/lib/debugger/preview-emulation.ts) | type PreviewEmulationService - 타입 별칭 정의 |
| `PreviewEmulationState` | [`packages/extension/lib/debugger/preview-emulation.ts`](../../packages/extension/lib/debugger/preview-emulation.ts) | type PreviewEmulationState - 타입 별칭 정의 |
| `Baseline` | [`packages/extension/lib/diff/baseline.ts`](../../packages/extension/lib/diff/baseline.ts) | type Baseline - 타입 별칭 정의 |
| `BaselineEntry` | [`packages/extension/lib/diff/baseline.ts`](../../packages/extension/lib/diff/baseline.ts) | type BaselineEntry - 타입 별칭 정의 |
| `ComputedDeclaration` | [`packages/extension/lib/diff/baseline.ts`](../../packages/extension/lib/diff/baseline.ts) | type ComputedDeclaration - 타입 별칭 정의 |
| `BuildDraftResult` | [`packages/extension/lib/diff/draft.ts`](../../packages/extension/lib/diff/draft.ts) | type BuildDraftResult - 타입 별칭 정의 |
| `KeywordProperty` | [`packages/extension/lib/diff/keyword-options.ts`](../../packages/extension/lib/diff/keyword-options.ts) | type KeywordProperty - 타입 별칭 정의 |
| `ParsedRawDeclaration` | [`packages/extension/lib/diff/raw-css.ts`](../../packages/extension/lib/diff/raw-css.ts) | type ParsedRawDeclaration - 타입 별칭 정의 |
| `RawCssIssue` | [`packages/extension/lib/diff/raw-css.ts`](../../packages/extension/lib/diff/raw-css.ts) | type RawCssIssue - 타입 별칭 정의 |
| `RawCssValidation` | [`packages/extension/lib/diff/raw-css.ts`](../../packages/extension/lib/diff/raw-css.ts) | type RawCssValidation - 타입 별칭 정의 |
| `SliderRange` | [`packages/extension/lib/diff/slider-range.ts`](../../packages/extension/lib/diff/slider-range.ts) | type SliderRange - 타입 별칭 정의 |
| `ParsedNumeric` | [`packages/extension/lib/diff/units.ts`](../../packages/extension/lib/diff/units.ts) | type ParsedNumeric - 타입 별칭 정의 |
| `BuildUniqueSelectorOptions` | [`packages/extension/lib/document-target/build-unique-selector.ts`](../../packages/extension/lib/document-target/build-unique-selector.ts) | type BuildUniqueSelectorOptions - 타입 별칭 정의 |
| `UniqueSelectorResult` | [`packages/extension/lib/document-target/build-unique-selector.ts`](../../packages/extension/lib/document-target/build-unique-selector.ts) | type UniqueSelectorResult - 타입 별칭 정의 |
| `BatchDeps` | [`packages/extension/lib/edit-store/batch.ts`](../../packages/extension/lib/edit-store/batch.ts) | type BatchDeps - 타입 별칭 정의 |
| `DeleteOutcome` | [`packages/extension/lib/edit-store/batch.ts`](../../packages/extension/lib/edit-store/batch.ts) | type DeleteOutcome - 타입 별칭 정의 |
| `PostOutcome` | [`packages/extension/lib/edit-store/batch.ts`](../../packages/extension/lib/edit-store/batch.ts) | type PostOutcome - 타입 별칭 정의 |
| `ReleaseOutcome` | [`packages/extension/lib/edit-store/batch.ts`](../../packages/extension/lib/edit-store/batch.ts) | type ReleaseOutcome - 타입 별칭 정의 |
| `SendDraftsResult` | [`packages/extension/lib/edit-store/batch.ts`](../../packages/extension/lib/edit-store/batch.ts) | type SendDraftsResult - 타입 별칭 정의 |
| `UndoOutcome` | [`packages/extension/lib/edit-store/batch.ts`](../../packages/extension/lib/edit-store/batch.ts) | type UndoOutcome - 타입 별칭 정의 |
| `AgentConfigOutcome` | [`packages/extension/lib/edit-store/daemon-adapter.ts`](../../packages/extension/lib/edit-store/daemon-adapter.ts) | type AgentConfigOutcome - 타입 별칭 정의 |
| `CancelRunOutcome` | [`packages/extension/lib/edit-store/daemon-adapter.ts`](../../packages/extension/lib/edit-store/daemon-adapter.ts) | type CancelRunOutcome - 타입 별칭 정의 |
| `ClearPreviewsOutcome` | [`packages/extension/lib/edit-store/daemon-adapter.ts`](../../packages/extension/lib/edit-store/daemon-adapter.ts) | type ClearPreviewsOutcome - 타입 별칭 정의 |
| `DaemonAdapter` | [`packages/extension/lib/edit-store/daemon-adapter.ts`](../../packages/extension/lib/edit-store/daemon-adapter.ts) | type DaemonAdapter - 타입 별칭 정의 |
| `DecidePreviewOutcome` | [`packages/extension/lib/edit-store/daemon-adapter.ts`](../../packages/extension/lib/edit-store/daemon-adapter.ts) | type DecidePreviewOutcome - 타입 별칭 정의 |
| `GetAgentsOutcome` | [`packages/extension/lib/edit-store/daemon-adapter.ts`](../../packages/extension/lib/edit-store/daemon-adapter.ts) | type GetAgentsOutcome - 타입 별칭 정의 |
| `GetPreviewsOutcome` | [`packages/extension/lib/edit-store/daemon-adapter.ts`](../../packages/extension/lib/edit-store/daemon-adapter.ts) | type GetPreviewsOutcome - 타입 별칭 정의 |
| `GetRunOutcome` | [`packages/extension/lib/edit-store/daemon-adapter.ts`](../../packages/extension/lib/edit-store/daemon-adapter.ts) | type GetRunOutcome - 타입 별칭 정의 |
| `RunRouteOutcome` | [`packages/extension/lib/edit-store/daemon-adapter.ts`](../../packages/extension/lib/edit-store/daemon-adapter.ts) | type RunRouteOutcome - INT-20261215-140846 — Headless 실행기 라우트 공통 결과. 데몬 `RunErrorSchema` 본문은 `run-error` 로, 400 `invalid-request` 는 `invalid`, 403(MCP 전용 차단 등)·스키마 불일치는 `network` 로 수렴한다. |
| `StartRunOutcome` | [`packages/extension/lib/edit-store/daemon-adapter.ts`](../../packages/extension/lib/edit-store/daemon-adapter.ts) | type StartRunOutcome - 타입 별칭 정의 |
| `MoveShortcutKey` | [`packages/extension/lib/edit-store/dom-move.ts`](../../packages/extension/lib/edit-store/dom-move.ts) | type MoveShortcutKey - 타입 별칭 정의 |
| `Selection` | [`packages/extension/lib/edit-store/draft-from-context.ts`](../../packages/extension/lib/edit-store/draft-from-context.ts) | type Selection - 타입 별칭 정의 |
| `EditEffects` | [`packages/extension/lib/edit-store/effects.ts`](../../packages/extension/lib/edit-store/effects.ts) | type EditEffects - 타입 별칭 정의 |
| `EditEffectsDeps` | [`packages/extension/lib/edit-store/effects.ts`](../../packages/extension/lib/edit-store/effects.ts) | type EditEffectsDeps - 타입 별칭 정의 |
| `EditStoreProviderProps` | [`packages/extension/lib/edit-store/provider.tsx`](../../packages/extension/lib/edit-store/provider.tsx) | type EditStoreProviderProps - 타입 별칭 정의 |
| `EditStore` | [`packages/extension/lib/edit-store/store-context.ts`](../../packages/extension/lib/edit-store/store-context.ts) | type EditStore - 타입 별칭 정의 |
| `DraftPatch` | [`packages/extension/lib/edit-store/types.ts`](../../packages/extension/lib/edit-store/types.ts) | type DraftPatch - 편집 패널 입력 변경 patch. edits/units 가 있으면 changes 를 기준선과 대조해 재계산한다. |
| `EditAction` | [`packages/extension/lib/edit-store/types.ts`](../../packages/extension/lib/edit-store/types.ts) | type EditAction - 타입 별칭 정의 |
| `EditItem` | [`packages/extension/lib/edit-store/types.ts`](../../packages/extension/lib/edit-store/types.ts) | type EditItem - 타입 별칭 정의 |
| `EditState` | [`packages/extension/lib/edit-store/types.ts`](../../packages/extension/lib/edit-store/types.ts) | type EditState - 타입 별칭 정의 |
| `MoveCounts` | [`packages/extension/lib/edit-store/types.ts`](../../packages/extension/lib/edit-store/types.ts) | type MoveCounts - INT-20261215-140844 — content 측 DOM 이동 Undo/Redo 카운트. |
| `SendPair` | [`packages/extension/lib/edit-store/types.ts`](../../packages/extension/lib/edit-store/types.ts) | type SendPair - POST /changes 응답의 clientChangeId 짝짓기 결과(B-01 — 응답 순서 비의존). |
| `StackFrame` | [`packages/extension/lib/fiber/debug-stack-parser.ts`](../../packages/extension/lib/fiber/debug-stack-parser.ts) | type StackFrame - 타입 별칭 정의 |
| `DebugSourceLike` | [`packages/extension/lib/fiber/find-fiber.ts`](../../packages/extension/lib/fiber/find-fiber.ts) | type DebugSourceLike - 타입 별칭 정의 |
| `FiberLike` | [`packages/extension/lib/fiber/find-fiber.ts`](../../packages/extension/lib/fiber/find-fiber.ts) | type FiberLike - React 내부 Fiber 의 duck type(버전 간 공통 필드만). |
| `FoundFiber` | [`packages/extension/lib/fiber/find-fiber.ts`](../../packages/extension/lib/fiber/find-fiber.ts) | type FoundFiber - 타입 별칭 정의 |
| `ResolveReactTargetOptions` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | type ResolveReactTargetOptions - 타입 별칭 정의 |
| `ResolveReactTargetResult` | [`packages/extension/lib/fiber/resolve-react-target.ts`](../../packages/extension/lib/fiber/resolve-react-target.ts) | type ResolveReactTargetResult - 타입 별칭 정의 |
| `ForceHoverSession` | [`packages/extension/lib/hover-pin/chrome-debugger.ts`](../../packages/extension/lib/hover-pin/chrome-debugger.ts) | type ForceHoverSession - 타입 별칭 정의 |
| `ForceHoverSessionOptions` | [`packages/extension/lib/hover-pin/chrome-debugger.ts`](../../packages/extension/lib/hover-pin/chrome-debugger.ts) | type ForceHoverSessionOptions - 타입 별칭 정의 |
| `HoverPinAttachResult` | [`packages/extension/lib/hover-pin/chrome-debugger.ts`](../../packages/extension/lib/hover-pin/chrome-debugger.ts) | type HoverPinAttachResult - 타입 별칭 정의 |
| `HoverPinFallbackReason` | [`packages/extension/lib/hover-pin/chrome-debugger.ts`](../../packages/extension/lib/hover-pin/chrome-debugger.ts) | type HoverPinFallbackReason - 타입 별칭 정의 |
| `HoverPinAvailability` | [`packages/extension/lib/hover-pin/mode.ts`](../../packages/extension/lib/hover-pin/mode.ts) | type HoverPinAvailability - 타입 별칭 정의 |
| `HoverCloneResult` | [`packages/extension/lib/hover-pin/stylesheet-clone.ts`](../../packages/extension/lib/hover-pin/stylesheet-clone.ts) | type HoverCloneResult - 타입 별칭 정의 |
| `CollectCssVariablesDeps` | [`packages/extension/lib/main-world/css-variables.ts`](../../packages/extension/lib/main-world/css-variables.ts) | type CollectCssVariablesDeps - 타입 별칭 정의 |
| `DeclarationPair` | [`packages/extension/lib/main-world/css-variables.ts`](../../packages/extension/lib/main-world/css-variables.ts) | type DeclarationPair - 타입 별칭 정의 |
| `TokenMatch` | [`packages/extension/lib/main-world/css-variables.ts`](../../packages/extension/lib/main-world/css-variables.ts) | type TokenMatch - 타입 별칭 정의 |
| `CollectAuthoredDeps` | [`packages/extension/lib/main-world/edit-context.ts`](../../packages/extension/lib/main-world/edit-context.ts) | type CollectAuthoredDeps - 타입 별칭 정의 |
| `CollectEditContextDeps` | [`packages/extension/lib/main-world/edit-context.ts`](../../packages/extension/lib/main-world/edit-context.ts) | type CollectEditContextDeps - 타입 별칭 정의 |
| `ColorSchemeWindow` | [`packages/extension/lib/main-world/edit-context.ts`](../../packages/extension/lib/main-world/edit-context.ts) | type ColorSchemeWindow - 타입 별칭 정의 |
| `MountedInstance` | [`packages/extension/lib/main-world/fiber-tree.ts`](../../packages/extension/lib/main-world/fiber-tree.ts) | type MountedInstance - 타입 별칭 정의 |
| `MountedInstanceScan` | [`packages/extension/lib/main-world/fiber-tree.ts`](../../packages/extension/lib/main-world/fiber-tree.ts) | type MountedInstanceScan - 타입 별칭 정의 |
| `MainWorldCollectorDeps` | [`packages/extension/lib/main-world/install.ts`](../../packages/extension/lib/main-world/install.ts) | type MainWorldCollectorDeps - 타입 별칭 정의 |
| `MainWorldCollectorWindow` | [`packages/extension/lib/main-world/install.ts`](../../packages/extension/lib/main-world/install.ts) | type MainWorldCollectorWindow - 타입 별칭 정의 |
| `PickBinding` | [`packages/extension/lib/main-world/install.ts`](../../packages/extension/lib/main-world/install.ts) | type PickBinding - 타입 별칭 정의 |
| `PortalBoundary` | [`packages/extension/lib/main-world/portal.ts`](../../packages/extension/lib/main-world/portal.ts) | type PortalBoundary - 타입 별칭 정의 |
| `PortalScan` | [`packages/extension/lib/main-world/portal.ts`](../../packages/extension/lib/main-world/portal.ts) | type PortalScan - 타입 별칭 정의 |
| `StampOptions` | [`packages/extension/lib/main-world/stamp.ts`](../../packages/extension/lib/main-world/stamp.ts) | type StampOptions - 타입 별칭 정의 |
| `StampResult` | [`packages/extension/lib/main-world/stamp.ts`](../../packages/extension/lib/main-world/stamp.ts) | type StampResult - 타입 별칭 정의 |
| `FeatureMessageSender` | [`packages/extension/lib/messages/background-router.ts`](../../packages/extension/lib/messages/background-router.ts) | type FeatureMessageSender - 타입 별칭 정의 |
| `FeatureRouter` | [`packages/extension/lib/messages/background-router.ts`](../../packages/extension/lib/messages/background-router.ts) | type FeatureRouter - 타입 별칭 정의 |
| `FeatureRouterDeps` | [`packages/extension/lib/messages/background-router.ts`](../../packages/extension/lib/messages/background-router.ts) | type FeatureRouterDeps - 타입 별칭 정의 |
| `TabUpdatedInfo` | [`packages/extension/lib/messages/background-router.ts`](../../packages/extension/lib/messages/background-router.ts) | type TabUpdatedInfo - 타입 별칭 정의 |
| `BridgeChannel` | [`packages/extension/lib/messages/bridge.ts`](../../packages/extension/lib/messages/bridge.ts) | type BridgeChannel - 타입 별칭 정의 |
| `BridgeChannelOptions` | [`packages/extension/lib/messages/bridge.ts`](../../packages/extension/lib/messages/bridge.ts) | type BridgeChannelOptions - 타입 별칭 정의 |
| `BridgeWindowWithEvents` | [`packages/extension/lib/messages/bridge.ts`](../../packages/extension/lib/messages/bridge.ts) | type BridgeWindowWithEvents - 타입 별칭 정의 |
| `ContentMessageHandler` | [`packages/extension/lib/messages/content-router.ts`](../../packages/extension/lib/messages/content-router.ts) | type ContentMessageHandler - 타입 별칭 정의 |
| `ContentRouter` | [`packages/extension/lib/messages/content-router.ts`](../../packages/extension/lib/messages/content-router.ts) | type ContentRouter - 타입 별칭 정의 |
| `ContentFeatures` | [`packages/extension/lib/messages/install-content.ts`](../../packages/extension/lib/messages/install-content.ts) | type ContentFeatures - 타입 별칭 정의 |
| `InstallContentDeps` | [`packages/extension/lib/messages/install-content.ts`](../../packages/extension/lib/messages/install-content.ts) | type InstallContentDeps - 타입 별칭 정의 |
| `RuntimeSend` | [`packages/extension/lib/messages/runtime.ts`](../../packages/extension/lib/messages/runtime.ts) | type RuntimeSend - 타입 별칭 정의 |
| `SendOutcome` | [`packages/extension/lib/messages/runtime.ts`](../../packages/extension/lib/messages/runtime.ts) | type SendOutcome - 타입 별칭 정의 |
| `TabsSend` | [`packages/extension/lib/messages/runtime.ts`](../../packages/extension/lib/messages/runtime.ts) | type TabsSend - 타입 별칭 정의 |
| `TimerApi` | [`packages/extension/lib/messages/runtime.ts`](../../packages/extension/lib/messages/runtime.ts) | type TimerApi - 타입 별칭 정의 |
| `ParseResult` | [`packages/extension/lib/messages/schemas.ts`](../../packages/extension/lib/messages/schemas.ts) | type ParseResult - 타입 별칭 정의 |
| `AgentPreviewClearPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type AgentPreviewClearPayload - INT-20261215-143721 §6.7 — SidePanel/SW→content 에이전트 프리뷰 정리 명령. |
| `AgentPreviewPatch` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type AgentPreviewPatch - INT-20261215-143721 — SidePanel→content 에이전트 프리뷰 패치(change 타깃용 resolvedTargets 선택 첨부). |
| `AgentPreviewResultPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type AgentPreviewResultPayload - INT-20261215-143721 §6.7 — content→SW→SidePanel 에이전트 프리뷰 매칭 결과 회신. |
| `AgentPreviewSetPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type AgentPreviewSetPayload - INT-20261215-143721 §6.7 — SidePanel→SW→content 에이전트 프리뷰 적용 명령. |
| `AuthoredDeclaration` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type AuthoredDeclaration - authored `before` 한 건(B-02 — ② MAIN 수집기 산출). beforeComputed 는 같은 속성의 computed 값. |
| `DomMoveClearHistoryPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type DomMoveClearHistoryPayload - INT-20261215-140844 — SidePanel → SW → content 히스토리 스택 초기화 명령. `revert: true` 면 LIFO Undo 로 DOM 을 원복한 뒤 비운다(FR-09.1 Reset). |
| `DomMoveCommittedPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type DomMoveCommittedPayload - INT-20261215-140844 — content → SW → SidePanel 드롭 커밋 보고. |
| `DomMoveHistoryUpdatedPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type DomMoveHistoryUpdatedPayload - INT-20261215-140844 — content → SW → SidePanel Undo/Redo/원복 결과 동기화. |
| `DomMoveModeSetPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type DomMoveModeSetPayload - INT-20261215-140844 — SidePanel → SW → content 이동 모드 활성/비활성 전환. |
| `DomMoveModeStatePayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type DomMoveModeStatePayload - INT-20261215-140844 — content → SW → SidePanel 이동 모드 상태 통지(reason 은 SW 전용). |
| `DomMoveRedoPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type DomMoveRedoPayload - INT-20261215-140844 — SidePanel → SW → content 이동 Redo 명령. |
| `DomMoveResolveRequestPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type DomMoveResolveRequestPayload - INT-20261215-140844 — ISOLATED → MAIN 이동·기준 요소 React Fiber 좌표 조회 요청. |
| `DomMoveResolveResultPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type DomMoveResolveResultPayload - INT-20261215-140844 — MAIN → ISOLATED 이동·기준 요소 React Fiber 좌표 조회 결과. |
| `DomMoveRevertItemPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type DomMoveRevertItemPayload - INT-20261215-140844 — SidePanel → SW → content 특정 dom_move 항목 DOM 원복 명령. |
| `DomMoveUndoPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type DomMoveUndoPayload - INT-20261215-140844 — SidePanel → SW → content 이동 Undo 명령. |
| `EditContextBridgeRequest` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type EditContextBridgeRequest - ISOLATED → MAIN 브리지 요청: Pick 좌표 + ① 결과(선택) + 층 재선택 인덱스(선택). |
| `EditContextErrorCode` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type EditContextErrorCode - 타입 별칭 정의 |
| `EditContextErrorResult` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type EditContextErrorResult - FR-3 — Pick 바인딩 만료(LRU 축출) 시 MAIN 이 회신하는 오류 payload(좌표 폴백 금지). |
| `EditContextRequestPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type EditContextRequestPayload - ISOLATED → MAIN 편집 컨텍스트 수집 지시(envelope.payload). |
| `EditContextResult` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type EditContextResult - MAIN → ISOLATED → SW → SidePanel 편집 컨텍스트 결과. |
| `Highlight2DNodePayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type Highlight2DNodePayload - 타입 별칭 정의 |
| `LayerStackItem` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type LayerStackItem - MAIN → ISOLATED — 좌표 스택 각 인덱스의 컴포넌트 이름 항목. |
| `LayerStackRequestPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type LayerStackRequestPayload - ISOLATED → MAIN — 우클릭 층 목록 팝업용 좌표 스택 컴포넌트 이름 조회 요청(1회 왕복). |
| `LayerStackResultPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type LayerStackResultPayload - MAIN → ISOLATED — 우클릭 층 목록 팝업용 컴포넌트 이름 조회 결과. |
| `OverlayPickModePayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type OverlayPickModePayload - 타입 별칭 정의 |
| `PickStatePayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PickStatePayload - FR-02 — content 가 Pick 종료/취소를 SidePanel 에 알린다(tabId 는 SW 가 보강). |
| `PickStateReason` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PickStateReason - 타입 별칭 정의 |
| `PreviewClearPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PreviewClearPayload - NFR-05 — SW→content. 탭 이동 시 이전 라우트 프리뷰·마킹·hover 강제 상태 전체 해제. |
| `PreviewEmulationError` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PreviewEmulationError - 타입 별칭 정의 |
| `PreviewEmulationResult` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PreviewEmulationResult - 타입 별칭 정의 |
| `PreviewRekeyPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PreviewRekeyPayload - 타입 별칭 정의 |
| `PreviewRemoveItemPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PreviewRemoveItemPayload - 타입 별칭 정의 |
| `PreviewResetTabPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PreviewResetTabPayload - 타입 별칭 정의 |
| `PreviewSetPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PreviewSetPayload - 타입 별칭 정의 |
| `PreviewSetResultPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PreviewSetResultPayload - E-14 — content 가 PREVIEW_SET 직후 top frame 에서 올리는 타깃 마킹 결과. |
| `PreviewTargets` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PreviewTargets - 타입 별칭 정의 |
| `PreviewToggleItemPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PreviewToggleItemPayload - 타입 별칭 정의 |
| `PreviewViewport` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type PreviewViewport - 타입 별칭 정의 |
| `SetHoverPinPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type SetHoverPinPayload - 타입 별칭 정의 |
| `SetHoverPinResult` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type SetHoverPinResult - 타입 별칭 정의 |
| `SetPreviewEmulationPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type SetPreviewEmulationPayload - 타입 별칭 정의 |
| `TabNavigatedPayload` | [`packages/extension/lib/messages/types.ts`](../../packages/extension/lib/messages/types.ts) | type TabNavigatedPayload - NFR-05 — SW→SidePanel. 탭 이동으로 서버 미전송 draft 목록을 무효화한다(tabId 는 SW 생성). |
| `PickController` | [`packages/extension/lib/overlay/controller.ts`](../../packages/extension/lib/overlay/controller.ts) | type PickController - 타입 별칭 정의 |
| `PickControllerDeps` | [`packages/extension/lib/overlay/controller.ts`](../../packages/extension/lib/overlay/controller.ts) | type PickControllerDeps - 타입 별칭 정의 |
| `PickPoint` | [`packages/extension/lib/overlay/controller.ts`](../../packages/extension/lib/overlay/controller.ts) | type PickPoint - 타입 별칭 정의 |
| `DomMoveCommitEvent` | [`packages/extension/lib/overlay/dom-move-controller.ts`](../../packages/extension/lib/overlay/dom-move-controller.ts) | type DomMoveCommitEvent - 타입 별칭 정의 |
| `DomMoveController` | [`packages/extension/lib/overlay/dom-move-controller.ts`](../../packages/extension/lib/overlay/dom-move-controller.ts) | type DomMoveController - 타입 별칭 정의 |
| `DomMoveControllerDeps` | [`packages/extension/lib/overlay/dom-move-controller.ts`](../../packages/extension/lib/overlay/dom-move-controller.ts) | type DomMoveControllerDeps - 타입 별칭 정의 |
| `DomMoveResolvedSources` | [`packages/extension/lib/overlay/dom-move-controller.ts`](../../packages/extension/lib/overlay/dom-move-controller.ts) | type DomMoveResolvedSources - 타입 별칭 정의 |
| `DomMoveHistory` | [`packages/extension/lib/overlay/dom-move-history.ts`](../../packages/extension/lib/overlay/dom-move-history.ts) | type DomMoveHistory - 타입 별칭 정의 |
| `DomMoveHistoryDeps` | [`packages/extension/lib/overlay/dom-move-history.ts`](../../packages/extension/lib/overlay/dom-move-history.ts) | type DomMoveHistoryDeps - 타입 별칭 정의 |
| `MoveEntryState` | [`packages/extension/lib/overlay/dom-move-history.ts`](../../packages/extension/lib/overlay/dom-move-history.ts) | type MoveEntryState - FR-09.4 — 커밋 확정 전 이동의 현재 상태. 'absent' 는 clear·FIFO 로 기록이 사라진 경우다. |
| `MoveHistoryCounts` | [`packages/extension/lib/overlay/dom-move-history.ts`](../../packages/extension/lib/overlay/dom-move-history.ts) | type MoveHistoryCounts - 타입 별칭 정의 |
| `MoveHistoryEntry` | [`packages/extension/lib/overlay/dom-move-history.ts`](../../packages/extension/lib/overlay/dom-move-history.ts) | type MoveHistoryEntry - 타입 별칭 정의 |
| `MoveHistoryOutcome` | [`packages/extension/lib/overlay/dom-move-history.ts`](../../packages/extension/lib/overlay/dom-move-history.ts) | type MoveHistoryOutcome - 타입 별칭 정의 |
| `MoveHistoryResetOutcome` | [`packages/extension/lib/overlay/dom-move-history.ts`](../../packages/extension/lib/overlay/dom-move-history.ts) | type MoveHistoryResetOutcome - FR-09.1 — Reset(탭 일괄 초기화) 결과. 원복 실패·기록 누락 시 새로고침 안내 경고를 담는다. |
| `DropIndicator` | [`packages/extension/lib/overlay/drop-indicator.ts`](../../packages/extension/lib/overlay/drop-indicator.ts) | type DropIndicator - 타입 별칭 정의 |
| `DropIndicatorLine` | [`packages/extension/lib/overlay/drop-indicator.ts`](../../packages/extension/lib/overlay/drop-indicator.ts) | type DropIndicatorLine - 타입 별칭 정의 |
| `DropIndicatorOrientation` | [`packages/extension/lib/overlay/drop-indicator.ts`](../../packages/extension/lib/overlay/drop-indicator.ts) | type DropIndicatorOrientation - 타입 별칭 정의 |
| `Highlight` | [`packages/extension/lib/overlay/highlight.ts`](../../packages/extension/lib/overlay/highlight.ts) | type Highlight - 타입 별칭 정의 |
| `HighlightRect` | [`packages/extension/lib/overlay/highlight.ts`](../../packages/extension/lib/overlay/highlight.ts) | type HighlightRect - 타입 별칭 정의 |
| `OverlayHost` | [`packages/extension/lib/overlay/host.ts`](../../packages/extension/lib/overlay/host.ts) | type OverlayHost - 타입 별칭 정의 |
| `LayerMenu` | [`packages/extension/lib/overlay/layer-menu.ts`](../../packages/extension/lib/overlay/layer-menu.ts) | type LayerMenu - 타입 별칭 정의 |
| `LayerMenuDeps` | [`packages/extension/lib/overlay/layer-menu.ts`](../../packages/extension/lib/overlay/layer-menu.ts) | type LayerMenuDeps - 타입 별칭 정의 |
| `LayerMenuItem` | [`packages/extension/lib/overlay/layer-menu.ts`](../../packages/extension/lib/overlay/layer-menu.ts) | type LayerMenuItem - 타입 별칭 정의 |
| `PickExclusion` | [`packages/extension/lib/overlay/pick-guard.ts`](../../packages/extension/lib/overlay/pick-guard.ts) | type PickExclusion - 컨트롤러가 주입 가능한 형태(테스트에서 자기 요소 판정을 단순화). |
| `PairLocation` | [`packages/extension/lib/pairing/read-pair-token.ts`](../../packages/extension/lib/pairing/read-pair-token.ts) | type PairLocation - 타입 별칭 정의 |
| `PairTokenMessage` | [`packages/extension/lib/pairing/read-pair-token.ts`](../../packages/extension/lib/pairing/read-pair-token.ts) | type PairTokenMessage - 타입 별칭 정의 |
| `LayerSelection` | [`packages/extension/lib/pick/layer-selection.ts`](../../packages/extension/lib/pick/layer-selection.ts) | type LayerSelection - 층 식별자 판별 유니언(D-02 · D-06). - 'chain': 확정 좌표 기준 요소에서 parentElement 를 index 회 상향 탐색한 조상 요소 |
| `ResolveLayerTargetDeps` | [`packages/extension/lib/pick/layer-selection.ts`](../../packages/extension/lib/pick/layer-selection.ts) | type ResolveLayerTargetDeps - 타입 별칭 정의 |
| `ResolveLayerTargetInput` | [`packages/extension/lib/pick/layer-selection.ts`](../../packages/extension/lib/pick/layer-selection.ts) | type ResolveLayerTargetInput - 타입 별칭 정의 |
| `ResolveLayerTargetResult` | [`packages/extension/lib/pick/layer-selection.ts`](../../packages/extension/lib/pick/layer-selection.ts) | type ResolveLayerTargetResult - 타입 별칭 정의 |
| `LruMap` | [`packages/extension/lib/pick/lru-map.ts`](../../packages/extension/lib/pick/lru-map.ts) | type LruMap - 타입 별칭 정의 |
| `PickRequestPayload` | [`packages/extension/lib/pick/run-pick.ts`](../../packages/extension/lib/pick/run-pick.ts) | type PickRequestPayload - 타입 별칭 정의 |
| `PickResultPayload` | [`packages/extension/lib/pick/run-pick.ts`](../../packages/extension/lib/pick/run-pick.ts) | type PickResultPayload - 타입 별칭 정의 |
| `RunPickDeps` | [`packages/extension/lib/pick/run-pick.ts`](../../packages/extension/lib/pick/run-pick.ts) | type RunPickDeps - 타입 별칭 정의 |
| `PlainControlKey` | [`packages/extension/lib/plain-controls/catalog.ts`](../../packages/extension/lib/plain-controls/catalog.ts) | type PlainControlKey - 타입 별칭 정의 |
| `PlainControlKind` | [`packages/extension/lib/plain-controls/catalog.ts`](../../packages/extension/lib/plain-controls/catalog.ts) | type PlainControlKind - 타입 별칭 정의 |
| `PlainControlSpec` | [`packages/extension/lib/plain-controls/catalog.ts`](../../packages/extension/lib/plain-controls/catalog.ts) | type PlainControlSpec - 타입 별칭 정의 |
| `PlainControlValue` | [`packages/extension/lib/plain-controls/derive.ts`](../../packages/extension/lib/plain-controls/derive.ts) | type PlainControlValue - 타입 별칭 정의 |
| `EditPromptExtra` | [`packages/extension/lib/plain-controls/generate-edit-prompt.ts`](../../packages/extension/lib/plain-controls/generate-edit-prompt.ts) | type EditPromptExtra - 타입 별칭 정의 |
| `EditPromptGroup` | [`packages/extension/lib/plain-controls/generate-edit-prompt.ts`](../../packages/extension/lib/plain-controls/generate-edit-prompt.ts) | type EditPromptGroup - 타입 별칭 정의 |
| `EditPromptInput` | [`packages/extension/lib/plain-controls/generate-edit-prompt.ts`](../../packages/extension/lib/plain-controls/generate-edit-prompt.ts) | type EditPromptInput - 타입 별칭 정의 |
| `EditPromptLine` | [`packages/extension/lib/plain-controls/generate-edit-prompt.ts`](../../packages/extension/lib/plain-controls/generate-edit-prompt.ts) | type EditPromptLine - 타입 별칭 정의 |
| `EditPromptTarget` | [`packages/extension/lib/plain-controls/generate-edit-prompt.ts`](../../packages/extension/lib/plain-controls/generate-edit-prompt.ts) | type EditPromptTarget - 타입 별칭 정의 |
| `LabelModeLabel` | [`packages/extension/lib/playground/catalog.ts`](../../packages/extension/lib/playground/catalog.ts) | type LabelModeLabel - 타입 별칭 정의 |
| `LinkLayoutLabel` | [`packages/extension/lib/playground/catalog.ts`](../../packages/extension/lib/playground/catalog.ts) | type LinkLayoutLabel - 타입 별칭 정의 |
| `NumberControlSpec` | [`packages/extension/lib/playground/catalog.ts`](../../packages/extension/lib/playground/catalog.ts) | type NumberControlSpec - 타입 별칭 정의 |
| `PlaygroundNumberControlKey` | [`packages/extension/lib/playground/catalog.ts`](../../packages/extension/lib/playground/catalog.ts) | type PlaygroundNumberControlKey - 타입 별칭 정의 |
| `ShadowLabel` | [`packages/extension/lib/playground/catalog.ts`](../../packages/extension/lib/playground/catalog.ts) | type ShadowLabel - 타입 별칭 정의 |
| `LabelMode` | [`packages/extension/lib/playground/types.ts`](../../packages/extension/lib/playground/types.ts) | type LabelMode - 타입 별칭 정의 |
| `LinkLayout` | [`packages/extension/lib/playground/types.ts`](../../packages/extension/lib/playground/types.ts) | type LinkLayout - 타입 별칭 정의 |
| `PlaygroundControlKey` | [`packages/extension/lib/playground/types.ts`](../../packages/extension/lib/playground/types.ts) | type PlaygroundControlKey - 타입 별칭 정의 |
| `PlaygroundGroup` | [`packages/extension/lib/playground/types.ts`](../../packages/extension/lib/playground/types.ts) | type PlaygroundGroup - 타입 별칭 정의 |
| `PlaygroundGroupTarget` | [`packages/extension/lib/playground/types.ts`](../../packages/extension/lib/playground/types.ts) | type PlaygroundGroupTarget - FR-4·Q5=B — 그룹별 대상 컴포넌트 명칭·파일. |
| `PlaygroundGroupTargets` | [`packages/extension/lib/playground/types.ts`](../../packages/extension/lib/playground/types.ts) | type PlaygroundGroupTargets - 타입 별칭 정의 |
| `PlaygroundTarget` | [`packages/extension/lib/playground/types.ts`](../../packages/extension/lib/playground/types.ts) | type PlaygroundTarget - FR-5 — 프롬프트 생성 입력(대상 화면·파일·CSS 변수·그룹 지정·폴백 키). |
| `PlaygroundTargetGroup` | [`packages/extension/lib/playground/types.ts`](../../packages/extension/lib/playground/types.ts) | type PlaygroundTargetGroup - 타입 별칭 정의 |
| `PlaygroundValues` | [`packages/extension/lib/playground/types.ts`](../../packages/extension/lib/playground/types.ts) | type PlaygroundValues - 타입 별칭 정의 |
| `PresetId` | [`packages/extension/lib/playground/types.ts`](../../packages/extension/lib/playground/types.ts) | type PresetId - 타입 별칭 정의 |
| `PresetSelection` | [`packages/extension/lib/playground/types.ts`](../../packages/extension/lib/playground/types.ts) | type PresetSelection - FR-3 — 개별 컨트롤을 수정하면 프리셋 선택은 "사용자 지정"으로 전환된다. |
| `ShadowLevel` | [`packages/extension/lib/playground/types.ts`](../../packages/extension/lib/playground/types.ts) | type ShadowLevel - 타입 별칭 정의 |
| `AgentPreviewApplyInput` | [`packages/extension/lib/preview/controller.ts`](../../packages/extension/lib/preview/controller.ts) | type AgentPreviewApplyInput - 타입 별칭 정의 |
| `AgentPreviewApplyResult` | [`packages/extension/lib/preview/controller.ts`](../../packages/extension/lib/preview/controller.ts) | type AgentPreviewApplyResult - 타입 별칭 정의 |
| `PreviewContext` | [`packages/extension/lib/preview/controller.ts`](../../packages/extension/lib/preview/controller.ts) | type PreviewContext - 타입 별칭 정의 |
| `PreviewController` | [`packages/extension/lib/preview/controller.ts`](../../packages/extension/lib/preview/controller.ts) | type PreviewController - 타입 별칭 정의 |
| `PreviewControllerOptions` | [`packages/extension/lib/preview/controller.ts`](../../packages/extension/lib/preview/controller.ts) | type PreviewControllerOptions - 타입 별칭 정의 |
| `PreviewSetInput` | [`packages/extension/lib/preview/controller.ts`](../../packages/extension/lib/preview/controller.ts) | type PreviewSetInput - 타입 별칭 정의 |
| `PreviewSetResult` | [`packages/extension/lib/preview/controller.ts`](../../packages/extension/lib/preview/controller.ts) | type PreviewSetResult - 타입 별칭 정의 |
| `MutationObserverFactory` | [`packages/extension/lib/preview/engine.ts`](../../packages/extension/lib/preview/engine.ts) | type MutationObserverFactory - 타입 별칭 정의 |
| `MutationObserverLike` | [`packages/extension/lib/preview/engine.ts`](../../packages/extension/lib/preview/engine.ts) | type MutationObserverLike - 타입 별칭 정의 |
| `PreviewEngine` | [`packages/extension/lib/preview/engine.ts`](../../packages/extension/lib/preview/engine.ts) | type PreviewEngine - 타입 별칭 정의 |
| `PreviewEngineOptions` | [`packages/extension/lib/preview/engine.ts`](../../packages/extension/lib/preview/engine.ts) | type PreviewEngineOptions - 타입 별칭 정의 |
| `PreviewEntry` | [`packages/extension/lib/preview/engine.ts`](../../packages/extension/lib/preview/engine.ts) | type PreviewEntry - 타입 별칭 정의 |
| `AgentPreviewRuleInput` | [`packages/extension/lib/preview/rule.ts`](../../packages/extension/lib/preview/rule.ts) | type AgentPreviewRuleInput - 타입 별칭 정의 |
| `PreviewRuleChange` | [`packages/extension/lib/preview/rule.ts`](../../packages/extension/lib/preview/rule.ts) | type PreviewRuleChange - 타입 별칭 정의 |
| `PreviewRuleInput` | [`packages/extension/lib/preview/rule.ts`](../../packages/extension/lib/preview/rule.ts) | type PreviewRuleInput - 타입 별칭 정의 |
| `SafeSelectorResult` | [`packages/extension/lib/preview/targets.ts`](../../packages/extension/lib/preview/targets.ts) | type SafeSelectorResult - 타입 별칭 정의 |
| `TargetOptions` | [`packages/extension/lib/preview/targets.ts`](../../packages/extension/lib/preview/targets.ts) | type TargetOptions - 타입 별칭 정의 |
| `CssLayerScan` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | type CssLayerScan - 타입 별칭 정의 |
| `CssRuleLike` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | type CssRuleLike - 타입 별칭 정의 |
| `DetectStyleContextOptions` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | type DetectStyleContextOptions - 타입 별칭 정의 |
| `OwnerNodeLike` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | type OwnerNodeLike - 타입 별칭 정의 |
| `StyleSheetLike` | [`packages/extension/lib/style/detect-style-system.ts`](../../packages/extension/lib/style/detect-style-system.ts) | type StyleSheetLike - 타입 별칭 정의 |
| `LayerChainScenario` | [`packages/extension/lib/testing/layer-chain-scenario.ts`](../../packages/extension/lib/testing/layer-chain-scenario.ts) | type LayerChainScenario - 타입 별칭 정의 |
| `ManualRaf` | [`packages/extension/lib/testing/raf.ts`](../../packages/extension/lib/testing/raf.ts) | type ManualRaf - 타입 별칭 정의 |
| `RenderResult` | [`packages/extension/lib/testing/render.tsx`](../../packages/extension/lib/testing/render.tsx) | type RenderResult - 타입 별칭 정의 |
| `FiberSpec` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | type FiberSpec - 타입 별칭 정의 |
| `MutableFiber` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | type MutableFiber - 타입 별칭 정의 |
| `Scenario` | [`packages/extension/lib/testing/synthetic-fiber.ts`](../../packages/extension/lib/testing/synthetic-fiber.ts) | type Scenario - 타입 별칭 정의 |
| `SyntheticMountTree` | [`packages/extension/lib/testing/synthetic-mount-tree.ts`](../../packages/extension/lib/testing/synthetic-mount-tree.ts) | type SyntheticMountTree - 타입 별칭 정의 |
| `SyntheticMountTreeOptions` | [`packages/extension/lib/testing/synthetic-mount-tree.ts`](../../packages/extension/lib/testing/synthetic-mount-tree.ts) | type SyntheticMountTreeOptions - 타입 별칭 정의 |
| `SyntheticPortalTree` | [`packages/extension/lib/testing/synthetic-portal.ts`](../../packages/extension/lib/testing/synthetic-portal.ts) | type SyntheticPortalTree - 타입 별칭 정의 |
| `SyntheticPortalTreeOptions` | [`packages/extension/lib/testing/synthetic-portal.ts`](../../packages/extension/lib/testing/synthetic-portal.ts) | type SyntheticPortalTreeOptions - 타입 별칭 정의 |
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
| `StyleProps` | [`packages/shared/src/schemas/style-props.ts`](../../packages/shared/src/schemas/style-props.ts) | type StyleProps - 타입 별칭 정의 |
| `StylePropsAllowedKey` | [`packages/shared/src/schemas/style-props.ts`](../../packages/shared/src/schemas/style-props.ts) | type StylePropsAllowedKey - 타입 별칭 정의 |
| `ProjectRootBinding` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type ProjectRootBinding - 타입 별칭 정의 |
| `ProjectRootResolutionSource` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type ProjectRootResolutionSource - 타입 별칭 정의 |
| `SourceAnchorVerification` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type SourceAnchorVerification - 타입 별칭 정의 |
| `SourceConfidence` | [`packages/shared/src/schemas/verification.ts`](../../packages/shared/src/schemas/verification.ts) | type SourceConfidence - 타입 별칭 정의 |
| `WsServerEvent` | [`packages/shared/src/schemas/ws-events.ts`](../../packages/shared/src/schemas/ws-events.ts) | type WsServerEvent - 타입 별칭 정의 |
| `WsServerEventType` | [`packages/shared/src/schemas/ws-events.ts`](../../packages/shared/src/schemas/ws-events.ts) | type WsServerEventType - 타입 별칭 정의 |
| `FuzzConfig` | [`packages/shared/src/testing/fuzz.ts`](../../packages/shared/src/testing/fuzz.ts) | type FuzzConfig - 타입 별칭 정의 |

