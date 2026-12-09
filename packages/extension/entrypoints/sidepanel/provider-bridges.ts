import type { ChromeTabsApi } from '../../lib/chrome/api';
import type { RuntimeSend } from '../../lib/messages/runtime';

// B1 — SidePanel 엔트리에서 WXT auto-import `browser` 를 EditStoreProvider 에 명시 주입한다.
// Provider 가 `globalThis.browser` 를 읽지 않도록 브라우저 의존은 이 어댑터 한 곳에만 둔다.

export type ProviderTabs = Pick<ChromeTabsApi, 'onActivated' | 'onRemoved'>;

export type BrowserBridgeSource = {
  readonly runtime: { sendMessage(message: unknown): Promise<unknown> };
  readonly tabs: ProviderTabs;
  /** INT-20261206-005147 — SidePanel 호스트 창 식별(별도 3D 창 탭 활성화 무시용). */
  readonly windows?: { getCurrent(): Promise<{ readonly id?: number }> };
};

export type EditStoreProviderBridges = {
  readonly runtime: RuntimeSend;
  readonly tabs: ProviderTabs;
};

type ActivatedListener = Parameters<ProviderTabs['onActivated']['addListener']>[0];

/**
 * INT-20261206-005147 E-07 — SidePanel 호스트 창(windowId) 밖의 탭 활성화(별도 3D popup 창 포커스 등)를
 * 무시해 activeTabId·Pick 가드 오염을 막는다. 호스트 창 확인 전이거나 windowId 가 없으면 그대로 통과한다.
 */
export const filterActivatedByHostWindow = (
  onActivated: ProviderTabs['onActivated'],
  getHostWindowId: () => number | null,
): ProviderTabs['onActivated'] => {
  const wrapped = new Map<ActivatedListener, ActivatedListener>();
  return {
    addListener(listener) {
      const filtered: ActivatedListener = (info) => {
        const hostWindowId = getHostWindowId();
        if (
          hostWindowId !== null &&
          info.windowId !== undefined &&
          info.windowId !== hostWindowId
        ) {
          return;
        }
        listener(info);
      };
      wrapped.set(listener, filtered);
      onActivated.addListener(filtered);
    },
    removeListener(listener) {
      const filtered = wrapped.get(listener);
      if (filtered === undefined) {
        return;
      }
      wrapped.delete(listener);
      onActivated.removeListener?.(filtered);
    },
  };
};

export const createEditStoreProviderBridges = (
  source: BrowserBridgeSource,
): EditStoreProviderBridges => {
  const runtime = { sendMessage: (message: unknown) => source.runtime.sendMessage(message) };
  if (source.windows === undefined) {
    return {
      runtime,
      tabs: { onActivated: source.tabs.onActivated, onRemoved: source.tabs.onRemoved },
    };
  }
  let hostWindowId: number | null = null;
  void Promise.resolve()
    .then(() => source.windows?.getCurrent())
    .then(
      (current) => {
        hostWindowId = typeof current?.id === 'number' ? current.id : null;
      },
      () => undefined,
    );
  return {
    runtime,
    tabs: {
      onActivated: filterActivatedByHostWindow(source.tabs.onActivated, () => hostWindowId),
      onRemoved: source.tabs.onRemoved,
    },
  };
};
