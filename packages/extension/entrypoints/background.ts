import {
  createTabSessionRegistry,
  handleRuntimeMessage,
  handleTabRemoved,
  type BackgroundDeps,
} from '../lib/background/message-router';
import type { FetchLike } from '../lib/daemon-client/daemon-fetch';
import { createForceHoverSession } from '../lib/hover-pin/chrome-debugger';
import {
  createFeatureListener,
  onDebuggerDetach,
  onTabRemoved,
  onTabUpdated,
  type FeatureRouter,
} from '../lib/messages/background-router';
import { createBackgroundFeatureRouter } from '../lib/background/feature-router';
import { hardenPairingStorage } from '../lib/background/pairing-storage-init';
import { enableActionOpensSidePanel } from '../lib/chrome/sidepanel-action';

// spec §6.7·FR-07 — 단발 HTTP(토큰 첨부)·captureVisibleTab 라우팅·tab:removed. 장수명 연결은 SidePanel 이 호스트한다.
// 이 파일은 chrome.* 를 lib 의 주입식 라우터에 연결하는 얇은 어댑터다.
export default defineBackground(() => {
  void hardenPairingStorage(browser.storage.session, browser.storage.local);
  void enableActionOpensSidePanel(browser.sidePanel);

  const deps: BackgroundDeps = {
    storage: {
      get: (key) => browser.storage.session.get(key),
      set: (items) => browser.storage.session.set(items),
      remove: (key) => browser.storage.session.remove(key),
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

  // ② 기능 라우터(Overlay Pick·preview·hover·3D). ① 메시지는 건드리지 않고 false 를 반환한다.
  // FR-09 — hover: debugger 세션은 detach 시 라우터로 reason 을 전달해 clone 폴백을 트리거한다.
  // 필수 debugger 권한은 설치 시 부여되므로 런타임 권한 요청 코드는 두지 않는다.
  const routerRef: { current: FeatureRouter | null } = { current: null };
  const hover = createForceHoverSession({
    debugger: browser.debugger,
    onDetach: (tabId, reason) => {
      if (routerRef.current !== null) {
        onDebuggerDetach(tabId, reason, routerRef.current);
      }
    },
  });
  const featureRouter = createBackgroundFeatureRouter({
    tabs: {
      sendMessage: (tabId, message, options) => browser.tabs.sendMessage(tabId, message, options),
    },
    broadcast: (message) => browser.runtime.sendMessage(message),
    hover,
  });
  routerRef.current = featureRouter;
  browser.runtime.onMessage.addListener(createFeatureListener(featureRouter));
  browser.tabs.onRemoved.addListener((tabId) => {
    onTabRemoved(tabId, featureRouter);
  });
  // NFR-05 — 탭 네비게이션(status 'loading'·url 변경)에서 debugger 세션·탭 상태를 정리한다.
  browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
    onTabUpdated(tabId, changeInfo, featureRouter);
  });
});
