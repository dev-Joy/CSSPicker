// chrome.* 의 최소 duck type. 일부 확장 런타임은 `browser`(webextension-polyfill)를 제공하지만,
// 테스트·폴백 판정에서 주입 가능하도록 chrome 형태만 선언한다.

export type ChromeTabInfo = {
  readonly id?: number;
  readonly url?: string;
  readonly windowId?: number;
};

export type ChromeTabsApi = {
  query(queryInfo: {
    readonly active?: boolean;
    readonly currentWindow?: boolean;
    readonly lastFocusedWindow?: boolean;
  }): Promise<ChromeTabInfo[]>;
  sendMessage(
    tabId: number,
    message: unknown,
    options?: { readonly frameId?: number },
  ): Promise<unknown>;
  onActivated: {
    addListener(
      listener: (info: { readonly tabId: number; readonly windowId?: number }) => void,
    ): void;
    removeListener?(
      listener: (info: { readonly tabId: number; readonly windowId?: number }) => void,
    ): void;
  };
  onRemoved: {
    addListener(listener: (tabId: number) => void): void;
    removeListener?(listener: (tabId: number) => void): void;
  };
};

export type ChromeRuntimeApi = {
  sendMessage(message: unknown): Promise<unknown>;
};

export type Debuggee = {
  readonly tabId?: number;
};

export type ChromeDebuggerApi = {
  attach(target: { readonly tabId: number }, version: string): Promise<void>;
  detach(target: { readonly tabId: number }): Promise<void>;
  sendCommand(
    target: { readonly tabId: number },
    method: string,
    params?: unknown,
  ): Promise<unknown>;
  onDetach: {
    addListener(listener: (source: Debuggee, reason: string) => void): void;
    removeListener?(listener: (source: Debuggee, reason: string) => void): void;
  };
};

export type ChromeSidePanelApi = {
  open(options: { readonly tabId?: number; readonly windowId?: number }): Promise<void>;
  setPanelBehavior(behavior: { openPanelOnActionClick: boolean }): Promise<void>;
};

export type ChromeLike = {
  readonly tabs: ChromeTabsApi;
  readonly runtime?: ChromeRuntimeApi;
  readonly debugger?: ChromeDebuggerApi;
  readonly sidePanel?: ChromeSidePanelApi;
};
