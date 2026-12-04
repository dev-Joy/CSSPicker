import type { ChromeTabsApi } from '../../lib/chrome/api';
import type { RuntimeSend } from '../../lib/messages/runtime';

// B1 — SidePanel 엔트리에서 WXT auto-import `browser` 를 EditStoreProvider 에 명시 주입한다.
// Provider 가 `globalThis.browser` 를 읽지 않도록 브라우저 의존은 이 어댑터 한 곳에만 둔다.

export type ProviderTabs = Pick<ChromeTabsApi, 'onActivated' | 'onRemoved'>;

export type BrowserBridgeSource = {
  readonly runtime: { sendMessage(message: unknown): Promise<unknown> };
  readonly tabs: ProviderTabs;
};

export type EditStoreProviderBridges = {
  readonly runtime: RuntimeSend;
  readonly tabs: ProviderTabs;
};

export const createEditStoreProviderBridges = (
  source: BrowserBridgeSource,
): EditStoreProviderBridges => ({
  runtime: { sendMessage: (message) => source.runtime.sendMessage(message) },
  tabs: { onActivated: source.tabs.onActivated, onRemoved: source.tabs.onRemoved },
});
