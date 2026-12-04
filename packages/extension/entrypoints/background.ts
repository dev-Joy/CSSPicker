import {
  createTabSessionRegistry,
  handleRuntimeMessage,
  handleTabRemoved,
  type BackgroundDeps,
} from '../lib/background/message-router';
import type { FetchLike } from '../lib/daemon-client/daemon-fetch';

// spec §6.7·FR-07 — 단발 HTTP(토큰 첨부)·captureVisibleTab 라우팅·tab:removed. 장수명 연결은 SidePanel 이 호스트한다.
// 이 파일은 chrome.* 를 lib 의 주입식 라우터에 연결하는 얇은 어댑터다.
export default defineBackground(() => {
  const deps: BackgroundDeps = {
    storage: {
      get: (key) => browser.storage.local.get(key),
      set: (items) => browser.storage.local.set(items),
      remove: (key) => browser.storage.local.remove(key),
    },
    fetchFn: ((url, init) => fetch(url, init)) as FetchLike,
    captureVisibleTab: (windowId) =>
      browser.tabs.captureVisibleTab(windowId ?? browser.windows.WINDOW_ID_CURRENT, {
        format: 'png',
      }),
    broadcast: async (message) => {
      await browser.runtime.sendMessage(message);
    },
    sessions: createTabSessionRegistry(),
  };

  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id) {
      return false;
    }
    const pending = handleRuntimeMessage(message, sender, deps);
    if (pending === null) {
      return false;
    }
    pending.then(sendResponse, () => sendResponse({ kind: 'error', status: 0 }));
    return true; // 비동기 sendResponse
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    void handleTabRemoved(tabId, deps);
  });
});
