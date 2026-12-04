import type { ChromeTabInfo, ChromeTabsApi } from './api';

// FR-01 — 활성 탭 추적(chrome.tabs.onActivated) + 현재 활성 탭 조회.
// SidePanel 은 활성 탭 기준으로 Pick·프리뷰·목록을 필터링한다.

export type TabsActivity = {
  start(): () => void;
  /** 마지막으로 확인된 활성 탭 id(미확인 시 null). */
  currentTabId(): number | null;
  /** 활성 탭을 즉시 조회해 갱신한다(실패 시 null). */
  refresh(): Promise<number | null>;
};

export type TabsActivityDeps = {
  readonly tabs: Pick<ChromeTabsApi, 'query' | 'onActivated'>;
  readonly onActivated?: (tabId: number) => void;
};

export const activeTabIdOf = (tabs: readonly ChromeTabInfo[]): number | null => {
  for (const tab of tabs) {
    if (typeof tab.id === 'number') {
      return tab.id;
    }
  }
  return null;
};

export const createTabsActivity = (deps: TabsActivityDeps): TabsActivity => {
  let tabId: number | null = null;
  let started = false;

  const listener = (info: { readonly tabId: number }): void => {
    tabId = info.tabId;
    deps.onActivated?.(info.tabId);
  };

  const refresh = async (): Promise<number | null> => {
    try {
      const tabs = await deps.tabs.query({ active: true, currentWindow: true });
      tabId = activeTabIdOf(tabs);
    } catch {
      tabId = null;
    }
    return tabId;
  };

  return {
    start() {
      if (!started) {
        deps.tabs.onActivated.addListener(listener);
        started = true;
      }
      return () => {
        if (started) {
          deps.tabs.onActivated.removeListener?.(listener);
          started = false;
        }
      };
    },
    currentTabId: () => tabId,
    refresh,
  };
};
