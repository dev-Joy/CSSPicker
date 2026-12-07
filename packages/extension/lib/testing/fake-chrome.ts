import type { ChromeTabInfo, ChromeTabsApi } from '../chrome/api';

// 테스트 전용 chrome.* 대역(entrypoints 에서 import 금지).
// 탭 조회·메시지 전송·활성화/종료/debugger detach 이벤트를 수동으로 발화한다.

export type FakeSentMessage = {
  readonly tabId: number;
  readonly message: unknown;
  readonly options?: { readonly frameId?: number };
};

export type FakeChrome = {
  readonly tabs: ChromeTabsApi & {
    readonly sent: FakeSentMessage[];
    setTabs(tabs: ChromeTabInfo[]): void;
    activate(tabId: number): void;
    remove(tabId: number): void;
  };
  readonly runtime: {
    sendMessage(message: unknown): Promise<unknown>;
    readonly sent: unknown[];
  };
  readonly debugger: {
    attach(target: { readonly tabId: number }, version: string): Promise<void>;
    detach(target: { readonly tabId: number }): Promise<void>;
    sendCommand(
      target: { readonly tabId: number },
      method: string,
      params?: unknown,
    ): Promise<unknown>;
    readonly attached: Array<{ readonly tabId: number; readonly version: string }>;
    readonly detached: number[];
    readonly commands: Array<{ readonly tabId: number; readonly method: string }>;
    onDetach: {
      addListener(listener: (source: { readonly tabId?: number }, reason: string) => void): void;
      removeListener(listener: (source: { readonly tabId?: number }, reason: string) => void): void;
    };
    emitDetach(tabId: number | undefined, reason: string): void;
  };
  readonly sidePanel?: { open(options: { readonly tabId?: number }): Promise<void> };
};

export type FakeChromeOptions = {
  readonly tabs?: ChromeTabInfo[];
  readonly withSidePanel?: boolean;
};

export const createFakeChrome = (options: FakeChromeOptions = {}): FakeChrome => {
  let tabs = options.tabs ?? [];
  const sent: FakeSentMessage[] = [];
  const activated = new Set<(info: { readonly tabId: number }) => void>();
  const removed = new Set<(tabId: number) => void>();
  const detachListeners = new Set<(source: { readonly tabId?: number }, reason: string) => void>();
  const runtimeMessages: unknown[] = [];
  const attached: Array<{ readonly tabId: number; readonly version: string }> = [];
  const detached: number[] = [];
  const commands: Array<{ readonly tabId: number; readonly method: string }> = [];

  return {
    tabs: {
      query: async (queryInfo) =>
        tabs.filter((tab) => {
          if (queryInfo.active === true && (tab as { active?: boolean }).active === false) {
            return false;
          }
          return true;
        }),
      sendMessage: async (tabId, message, sendOptions) => {
        sent.push({
          tabId,
          message,
          ...(sendOptions === undefined ? {} : { options: sendOptions }),
        });
        return { ok: true };
      },
      onActivated: {
        addListener: (listener) => {
          activated.add(listener);
        },
        removeListener: (listener) => {
          activated.delete(listener);
        },
      },
      onRemoved: {
        addListener: (listener) => {
          removed.add(listener);
        },
        removeListener: (listener) => {
          removed.delete(listener);
        },
      },
      sent,
      setTabs(next) {
        tabs = next;
      },
      activate(tabId) {
        for (const listener of activated) {
          listener({ tabId });
        }
      },
      remove(tabId) {
        for (const listener of removed) {
          listener(tabId);
        }
      },
    },
    runtime: {
      sendMessage: async (message) => {
        runtimeMessages.push(message);
        return undefined;
      },
      sent: runtimeMessages,
    },
    debugger: {
      attach: async (target, version) => {
        attached.push({ tabId: target.tabId, version });
      },
      detach: async (target) => {
        detached.push(target.tabId);
      },
      sendCommand: async (target, method) => {
        commands.push({ tabId: target.tabId, method });
        return undefined;
      },
      attached,
      detached,
      commands,
      onDetach: {
        addListener: (listener) => {
          detachListeners.add(listener);
        },
        removeListener: (listener) => {
          detachListeners.delete(listener);
        },
      },
      emitDetach(tabId, reason) {
        for (const listener of detachListeners) {
          listener(tabId === undefined ? {} : { tabId }, reason);
        }
      },
    },
    ...(options.withSidePanel === true ? { sidePanel: { open: async () => undefined } } : {}),
  };
};
