import {
  createTabSessionRegistry,
  handleRuntimeMessage,
  handleTabRemoved,
  type BackgroundDeps,
} from '../lib/background/message-router';
import type { FetchLike } from '../lib/daemon-client/daemon-fetch';
import { createForceHoverSession } from '../lib/hover-pin/chrome-debugger';
import { createDebuggerAttachmentManager } from '../lib/debugger/attachment-manager';
import { createPreviewEmulationService } from '../lib/debugger/preview-emulation';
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
import { createDetachedWindowRegistry } from '../lib/background/detached-window-registry';
import {
  handleDetachedWindowMessage,
  onPopupBoundsChanged,
  onPopupWindowRemoved,
  onTabAttached,
  onTargetTabRemoved,
  onTargetTabUpdated,
  type DetachedWindowDeps,
} from '../lib/background/detached-window';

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
    // INT-20261206-005147 FR-04 — 캡처 직전 대상 탭 활성 여부·최신 windowId 확인.
    getTab: (tabId) => browser.tabs.get(tabId),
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
  // INT-20261210-222227 FR-04 — 탭별 debugger attach 는 관리자가 공유 소유한다(hover-pin·preview-emulation).
  const attachments = createDebuggerAttachmentManager({ debugger: browser.debugger });
  const hover = createForceHoverSession({
    attachments,
    onDetach: (tabId, reason) => {
      if (routerRef.current !== null) {
        onDebuggerDetach(tabId, reason, routerRef.current);
      }
    },
  });
  const previewEmulation = createPreviewEmulationService({
    attachments,
    broadcast: (message) => browser.runtime.sendMessage(message),
  });
  const extensionOrigin = browser.runtime.getURL('/');
  const featureRouter = createBackgroundFeatureRouter({
    tabs: {
      sendMessage: (tabId, message, options) => browser.tabs.sendMessage(tabId, message, options),
    },
    broadcast: (message) => browser.runtime.sendMessage(message),
    hover,
    previewEmulation,
    runtimeId: browser.runtime.id,
    extensionOrigin,
  });
  routerRef.current = featureRouter;
  browser.runtime.onMessage.addListener(createFeatureListener(featureRouter, browser.runtime.id));
  browser.tabs.onRemoved.addListener((tabId) => {
    onTabRemoved(tabId, featureRouter);
  });
  // NFR-05 — 탭 네비게이션(status 'loading'·url 변경)에서 debugger 세션·탭 상태를 정리한다.
  browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
    onTabUpdated(tabId, changeInfo, featureRouter);
  });

  // INT-20261206-005147 — 별도 3D 창(popup) 수명주기. windows.* 는 별도 권한 없이 동작한다.
  // 레지스트리는 메모리 전용이므로 SW 재기동 시 열린 확장 페이지 컨텍스트에서 복구한다(FR-02).
  const detachedRegistry = createDetachedWindowRegistry();
  const detachedDeps: DetachedWindowDeps = {
    windows: {
      create: async (options) => (await browser.windows.create({ ...options })) ?? {},
      update: (windowId, options) => browser.windows.update(windowId, { ...options }),
      remove: (windowId) => browser.windows.remove(windowId),
      getLastFocused: () => browser.windows.getLastFocused(),
      get: (windowId) => browser.windows.get(windowId),
    },
    tabs: { get: (tabId) => browser.tabs.get(tabId) },
    storage: {
      get: (key) => browser.storage.local.get(key),
      set: (items) => browser.storage.local.set(items),
      remove: (key) => browser.storage.local.remove(key),
    },
    broadcast: async (message) => {
      await browser.runtime.sendMessage(message);
    },
    getURL: (path) => browser.runtime.getURL(path as Parameters<typeof browser.runtime.getURL>[0]),
    registry: detachedRegistry,
    runtimeId: browser.runtime.id,
    extensionOrigin,
    ready: detachedRegistry.recover({
      extensionOrigin,
      getContexts: () =>
        browser.runtime.getContexts({ contextTypes: [browser.runtime.ContextType.TAB] }),
      getPopupWindows: () =>
        browser.windows.getAll({
          populate: true,
          windowTypes: [browser.windows.WindowType.POPUP],
        }),
    }),
  };
  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id) {
      return false;
    }
    const pending = handleDetachedWindowMessage(message, sender, detachedDeps);
    if (pending === null) {
      return false;
    }
    pending.then(sendResponse, () => sendResponse({ kind: 'error', code: 'WINDOW_CREATE_FAILED' }));
    return true; // 비동기 sendResponse
  });
  browser.tabs.onRemoved.addListener((tabId) => {
    void onTargetTabRemoved(tabId, detachedDeps);
  });
  browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
    void onTargetTabUpdated(tabId, changeInfo, detachedDeps);
  });
  browser.tabs.onAttached.addListener((tabId, attachInfo) => {
    void onTabAttached(tabId, attachInfo, detachedDeps);
  });
  browser.windows.onRemoved.addListener((windowId) => {
    void onPopupWindowRemoved(windowId, detachedDeps);
  });
  browser.windows.onBoundsChanged.addListener((window) => {
    void onPopupBoundsChanged(window, detachedDeps);
  });
});
